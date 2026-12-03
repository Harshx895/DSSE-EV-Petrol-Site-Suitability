"""
src/models/trainer.py
-----------------------
Trains city-specific expert models for Formulations 1 & 2:

  Formulation 1 — PU Viability Classifier
    Model:    XGBoostClassifier wrapped with Elkan-Noto PU calibration
    Protocol: Spatial Block CV (k=5)
    Output:   {city}_pu_{type}.pkl

  Formulation 2 — Footfall Intensity Regressor
    Model:    XGBoostRegressor wrapped with MAPIE conformal prediction
    Protocol: Spatial Block CV (k=5)
    Metrics:  R², MAE, RMSE
    Output:   {city}_reg_{type}.pkl
    
Saves:
  models/{city}/pune_pu_petrol.pkl
  models/{city}/pune_pu_ev.pkl
  models/{city}/pune_reg_petrol.pkl
  models/{city}/pune_reg_ev.pkl
  models/{city}/train_report.json
"""

from __future__ import annotations

import json
import pickle
import warnings
from pathlib import Path
from typing import Literal

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from sklearn.metrics import (
    log_loss,
    roc_auc_score,
    mean_absolute_error,
    r2_score,
)
from sklearn.model_selection import KFold, StratifiedKFold
from sklearn.preprocessing import StandardScaler
import xgboost as xgb
from mapie.regression import MapieRegressor

from src.models.feature_extractor import FEATURE_NAMES
from src.models.spatial_cv import SpatialBlockCV

warnings.filterwarnings("ignore", category=UserWarning)

InfraType = Literal["petrol", "ev"]


# ──────────────────────────────────────────────────────────────────────────────
# Elkan-Noto PU Calibration & Shared Model Builders
# ──────────────────────────────────────────────────────────────────────────────

# Feature indices for competitor counts (per FEATURE_NAMES order)
_FEAT_COMPETITOR_PETROL = 11
_FEAT_COMPETITOR_EV     = 12
_RADIUS_1KM_DEG         = 1000 / 111_320.0  # ~0.008983°


def _make_xgb_classifier(scale_pos_weight: float, random_state: int = 42) -> xgb.XGBClassifier:
    return xgb.XGBClassifier(
        n_estimators=400,
        max_depth=5,
        learning_rate=0.05,
        subsample=0.8,
        colsample_bytree=0.8,
        scale_pos_weight=round(scale_pos_weight, 2),
        use_label_encoder=False,
        eval_metric="logloss",
        random_state=random_state,
        n_jobs=4,
        verbosity=0,
    )


def _make_xgb_regressor(random_state: int = 42) -> xgb.XGBRegressor:
    """Regularized XGBRegressor shared identically by ConformalRegressor & Spatial CV."""
    return xgb.XGBRegressor(
        n_estimators=120,
        max_depth=3,
        learning_rate=0.04,
        min_child_weight=8,
        reg_lambda=10.0,
        reg_alpha=1.0,
        subsample=0.75,
        colsample_bytree=0.75,
        random_state=random_state,
        n_jobs=4,
        verbosity=0,
    )


class PUClassifier:
    """
    XGBoost classifier with Elkan-Noto PU calibration.

    Training:  P (label=1) vs U (label=0, unlabeled)
    Inference: s(x) / c  where c = P(s=1 | y=1) estimated strictly out-of-fold
               via 5-fold StratifiedKFold (preventing in-sample overfitting of c_).

    References:
      Elkan & Noto (2008) "Learning Classifiers from Only Positive and Unlabeled Data"
    """

    def __init__(self, random_state: int = 42):
        # scale_pos_weight set dynamically in fit()
        self.clf = _make_xgb_classifier(scale_pos_weight=1.0, random_state=random_state)
        self.c_: float | None = None
        self.scaler_ = StandardScaler()
        self._random_state = random_state

    def fit(self, X_p: np.ndarray, X_u: np.ndarray) -> "PUClassifier":
        """
        X_p: feature matrix for POSITIVE set (label=1)
        X_u: feature matrix for UNLABELED/BACKGROUND set (label=0)
        """
        spw = max(1.0, len(X_u) / max(len(X_p), 1))

        X = np.vstack([X_p, X_u])
        y = np.concatenate([np.ones(len(X_p)), np.zeros(len(X_u))])

        # ── Out-of-fold estimation of c = P(s=1 | y=1) ────────────────────────
        n_splits = min(5, max(2, len(X_p)))
        skf = StratifiedKFold(
            n_splits=n_splits, shuffle=True, random_state=self._random_state
        )
        oof_pos_scores: list[float] = []
        n_pos = len(X_p)

        for fold_idx, (tr_idx, va_idx) in enumerate(skf.split(X, y)):
            scaler_f = StandardScaler()
            X_tr_s = scaler_f.fit_transform(X[tr_idx])
            X_va_s = scaler_f.transform(X[va_idx])
            y_tr = y[tr_idx]
            spw_f = max(1.0, float((y_tr == 0).sum()) / max(float((y_tr == 1).sum()), 1.0))

            clf_f = _make_xgb_classifier(spw_f, random_state=self._random_state + fold_idx)
            clf_f.fit(X_tr_s, y_tr)

            pos_val_mask = va_idx < n_pos
            if np.any(pos_val_mask):
                va_probs = clf_f.predict_proba(X_va_s[pos_val_mask])[:, 1]
                oof_pos_scores.extend(va_probs.tolist())

        self.c_ = max(float(np.mean(oof_pos_scores)) if oof_pos_scores else 0.5, 1e-6)

        # ── Fit final production model on full (X_p, X_u) ─────────────────────
        self.clf = _make_xgb_classifier(spw, random_state=self._random_state)
        X_scaled = self.scaler_.fit_transform(X)
        self.clf.fit(X_scaled, y)
        return self

    def predict_proba(self, X: np.ndarray) -> np.ndarray:
        """
        Returns calibrated P(y=1 | x) = P(s=1 | x) / c, clipped to [0, 1].
        """
        X_scaled = self.scaler_.transform(X)
        raw = self.clf.predict_proba(X_scaled)[:, 1]
        calibrated = np.clip(raw / self.c_, 0.0, 1.0)
        return calibrated

    def feature_importances(self) -> np.ndarray:
        return self.clf.feature_importances_


# ──────────────────────────────────────────────────────────────────────────────
# Conformal Regressor
# ──────────────────────────────────────────────────────────────────────────────

class ConformalRegressor:
    """
    Regularized XGBoost regressor wrapped with deterministic MAPIE conformal prediction.
    Produces calibrated prediction intervals at 90% coverage.
    """

    def __init__(self, random_state: int = 42):
        self._random_state = random_state
        base = _make_xgb_regressor(random_state=random_state)
        cv_splitter = KFold(n_splits=5, shuffle=True, random_state=random_state)
        self.mapie = MapieRegressor(base, method="base", cv=cv_splitter)
        self.scaler_ = StandardScaler()
        self._base_xgb = base
        self._fitted_xgb: xgb.XGBRegressor | None = None

    def fit(self, X: np.ndarray, y: np.ndarray) -> "ConformalRegressor":
        X_scaled = self.scaler_.fit_transform(X)
        self._fitted_xgb = _make_xgb_regressor(random_state=self._random_state)
        self._fitted_xgb.fit(X_scaled, y)
        self.mapie.fit(X_scaled, y)
        return self

    def predict(self, X: np.ndarray, alpha: float = 0.10):
        """
        Returns (y_pred, y_lower, y_upper) at (1-alpha)=90% coverage.
        """
        X_scaled = self.scaler_.transform(X)
        y_pred, intervals = self.mapie.predict(X_scaled, alpha=alpha)
        return y_pred, intervals[:, 0, 0], intervals[:, 1, 0]

    def feature_importances(self) -> np.ndarray:
        if self._fitted_xgb is not None:
            return self._fitted_xgb.feature_importances_
        return np.zeros(len(FEATURE_NAMES))


# ──────────────────────────────────────────────────────────────────────────────
# Training orchestrator & Spatial CV leakage remediation
# ──────────────────────────────────────────────────────────────────────────────

def _subtract_competitor_from_coords(
    X_target: np.ndarray,
    target_coords: np.ndarray,
    excluded_coords: np.ndarray,
    feat_idx: int,
    exclude_self: bool = False,
) -> np.ndarray:
    """
    Subtract counts of `excluded_coords` stations lying within 1km of each row
    in `target_coords` from column `feat_idx`.
    When `target_coords` is the exact same array as `excluded_coords` (self-test),
    set `exclude_self=True` to avoid subtracting the point itself.
    """
    X = X_target.copy()
    if len(target_coords) == 0 or len(excluded_coords) == 0:
        return X
    if exclude_self and len(excluded_coords) < 2:
        return X

    tree = cKDTree(excluded_coords)
    for i, coord in enumerate(target_coords):
        nearby = tree.query_ball_point(coord, r=_RADIUS_1KM_DEG)
        correction = len(nearby) - (1 if exclude_self else 0)
        if correction > 0:
            X[i, feat_idx] = max(0.0, float(X[i, feat_idx]) - correction)
    return X


def _fix_competitor_leakage(
    X_test: np.ndarray,
    test_coords: np.ndarray,
    feat_idx: int,
) -> np.ndarray:
    """Backwards-compatible self-fold subtraction helper."""
    return _subtract_competitor_from_coords(
        X_test, test_coords, test_coords, feat_idx=feat_idx, exclude_self=True
    )


def _spatial_block_cv_pu(
    X_p: np.ndarray,
    X_u: np.ndarray,
    coords_p: np.ndarray,
    coords_bg: np.ndarray | None = None,
    k: int = 5,
    competitor_feat_idx: int = _FEAT_COMPETITOR_PETROL,
    random_state: int = 42,
) -> dict:
    """
    Run Spatial Block CV on PU classifier with full train/test/background
    competitor leakage correction and spatial background fold isolation.
    """
    cv = SpatialBlockCV(k=k, random_state=random_state)
    rng = np.random.default_rng(random_state)
    aucs, loglosses = [], []

    splits = list(cv.split(coords_p))
    bg_blocks = cv.assign(coords_bg) if coords_bg is not None and len(coords_bg) == len(X_u) else None

    for fold, (train_idx, test_idx) in enumerate(splits):
        if len(test_idx) == 0 or len(train_idx) == 0:
            continue
        test_coords = coords_p[test_idx]
        train_coords = coords_p[train_idx]

        # Subtract held-out test stations from BOTH train and test positives
        X_p_train = _subtract_competitor_from_coords(
            X_p[train_idx], train_coords, test_coords, feat_idx=competitor_feat_idx, exclude_self=False
        )
        X_p_test = _subtract_competitor_from_coords(
            X_p[test_idx], test_coords, test_coords, feat_idx=competitor_feat_idx, exclude_self=True
        )

        # Spatially block X_u by the same Voronoi clusters and strip test-station counts
        if bg_blocks is not None and coords_bg is not None:
            u_test_mask = bg_blocks == fold
            u_train_mask = ~u_test_mask
            X_u_train = _subtract_competitor_from_coords(
                X_u[u_train_mask], coords_bg[u_train_mask], test_coords,
                feat_idx=competitor_feat_idx, exclude_self=False
            )
            X_u_test_pool = _subtract_competitor_from_coords(
                X_u[u_test_mask], coords_bg[u_test_mask], test_coords,
                feat_idx=competitor_feat_idx, exclude_self=False
            )
            if len(X_u_test_pool) == 0:
                X_u_test_pool = X_u_train
        else:
            X_u_train = X_u.copy()
            X_u_test_pool = X_u.copy()

        clf = PUClassifier(random_state=random_state + fold)
        clf.fit(X_p_train, X_u_train)

        n_bg_eval = min(len(X_u_test_pool), len(X_p_test) * 3)
        if n_bg_eval == 0:
            continue
        sample_idx = rng.choice(len(X_u_test_pool), n_bg_eval, replace=False)
        bg_sample = X_u_test_pool[sample_idx]
        X_test = np.vstack([X_p_test, bg_sample])
        y_test = np.concatenate([np.ones(len(X_p_test)), np.zeros(len(bg_sample))])
        probs  = clf.predict_proba(X_test)

        try:
            aucs.append(roc_auc_score(y_test, probs))
            loglosses.append(log_loss(y_test, probs))
        except Exception:
            pass

    return {
        "auc_mean":     float(np.mean(aucs))     if aucs else 0.0,
        "auc_std":      float(np.std(aucs))      if aucs else 0.0,
        "logloss_mean": float(np.mean(loglosses)) if loglosses else 0.0,
    }


def _spatial_block_cv_reg(
    X: np.ndarray,
    y: np.ndarray,
    coords: np.ndarray,
    competitor_feat_idx: int | None = None,
    k: int = 5,
    random_state: int = 42,
) -> dict:
    """
    Run Spatial Block CV on regressor using identical regularized hyperparameters
    and competitor leakage removal across train and test sets.
    """
    cv = SpatialBlockCV(k=k, random_state=random_state)
    r2s, maes = [], []

    for fold, (train_idx, test_idx) in enumerate(cv.split(coords)):
        if len(test_idx) < 2 or len(train_idx) < 4:
            continue
        X_tr = X[train_idx].copy()
        X_te = X[test_idx].copy()
        if competitor_feat_idx is not None:
            X_tr = _subtract_competitor_from_coords(
                X_tr, coords[train_idx], coords[test_idx],
                feat_idx=competitor_feat_idx, exclude_self=False
            )
            X_te = _subtract_competitor_from_coords(
                X_te, coords[test_idx], coords[test_idx],
                feat_idx=competitor_feat_idx, exclude_self=True
            )
        y_tr, y_te = y[train_idx], y[test_idx]

        scaler = StandardScaler()
        X_tr_s = scaler.fit_transform(X_tr)
        X_te_s = scaler.transform(X_te)

        reg = _make_xgb_regressor(random_state=random_state + fold)
        reg.fit(X_tr_s, y_tr)
        preds = reg.predict(X_te_s)

        r2s.append(r2_score(y_te, preds))
        maes.append(mean_absolute_error(y_te, preds))

    return {
        "r2_mean":  float(np.mean(r2s))  if r2s else 0.0,
        "r2_std":   float(np.std(r2s))   if r2s else 0.0,
        "mae_mean": float(np.mean(maes)) if maes else 0.0,
    }


def train_city(
    city: str,
    X_petrol: np.ndarray,
    X_ev: np.ndarray,
    X_ev_reg: np.ndarray,
    X_bg: np.ndarray,
    coords_petrol: np.ndarray,
    coords_ev: np.ndarray,
    coords_ev_reg: np.ndarray,
    acti_petrol: np.ndarray,
    acti_ev: np.ndarray,
    out_dir: Path,
    coords_bg: np.ndarray | None = None,
    random_state: int = 42,
) -> dict:
    """
    Train all 4 models for one city. Returns metrics dict.

    Parameters:
      X_petrol / X_ev     : (N, 14) feature matrices for PU positive sets
      X_ev_reg            : (M, 14) features for rated commercial EV stations
      X_bg                : (K, 14) features for background/unlabeled set
      coords_*            : (N, 2) [lat, lon] for spatial CV block assignment
      acti_*              : (N,) ACTI target (NaN rows excluded from regressor)
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    report: dict = {"city": city}

    # ── 1. PU Classifier — Petrol ─────────────────────────────────────────────
    print(f"  [Petrol PU]  Positives={len(X_petrol)}, Background={len(X_bg)}")
    cv_pu_p = _spatial_block_cv_pu(
        X_petrol, X_bg, coords_petrol, coords_bg=coords_bg,
        competitor_feat_idx=_FEAT_COMPETITOR_PETROL, random_state=random_state
    )
    report["petrol_pu_cv"] = cv_pu_p

    pu_petrol = PUClassifier(random_state=random_state)
    pu_petrol.fit(X_petrol, X_bg)
    report["petrol_pu_c"] = round(float(pu_petrol.c_), 6)
    with open(out_dir / f"{city}_pu_petrol.pkl", "wb") as f:
        pickle.dump(pu_petrol, f)
    print(f"    CV AUC: {cv_pu_p['auc_mean']:.3f} ± {cv_pu_p['auc_std']:.3f}  "
          f"(spw={pu_petrol.clf.get_params()['scale_pos_weight']}, oof_c={pu_petrol.c_:.4f})")

    # ── 2. PU Classifier — EV ────────────────────────────────────────────────
    print(f"  [EV PU]      Positives={len(X_ev)}, Background={len(X_bg)}")
    cv_pu_e = _spatial_block_cv_pu(
        X_ev, X_bg, coords_ev, coords_bg=coords_bg,
        competitor_feat_idx=_FEAT_COMPETITOR_EV, random_state=random_state
    )
    report["ev_pu_cv"] = cv_pu_e

    pu_ev = PUClassifier(random_state=random_state)
    pu_ev.fit(X_ev, X_bg)
    report["ev_pu_c"] = round(float(pu_ev.c_), 6)
    with open(out_dir / f"{city}_pu_ev.pkl", "wb") as f:
        pickle.dump(pu_ev, f)
    print(f"    CV AUC: {cv_pu_e['auc_mean']:.3f} ± {cv_pu_e['auc_std']:.3f}  "
          f"(spw={pu_ev.clf.get_params()['scale_pos_weight']}, oof_c={pu_ev.c_:.4f})")

    # ── 3. Regressor — Petrol ────────────────────────────────────────────────
    mask_p = ~np.isnan(acti_petrol)
    if mask_p.sum() >= 10:
        X_p_reg = X_petrol[mask_p]
        y_p_reg = acti_petrol[mask_p]
        cv_reg_p = _spatial_block_cv_reg(
            X_p_reg, y_p_reg, coords_petrol[mask_p],
            competitor_feat_idx=_FEAT_COMPETITOR_PETROL, random_state=random_state
        )

        reg_petrol = ConformalRegressor(random_state=random_state)
        reg_petrol.fit(X_p_reg, y_p_reg)
        yp_in, _, _ = reg_petrol.predict(X_p_reg)
        in_r2_p = float(r2_score(y_p_reg, yp_in))
        cv_reg_p["in_sample_r2"] = in_r2_p
        report["petrol_reg_cv"] = cv_reg_p

        with open(out_dir / f"{city}_reg_petrol.pkl", "wb") as f:
            pickle.dump(reg_petrol, f)
        print(f"  [Petrol Reg] n={mask_p.sum()}  CV R²: {cv_reg_p['r2_mean']:.3f} ± {cv_reg_p['r2_std']:.3f}  "
              f"(in-sample R²={in_r2_p:.3f})")
    else:
        print(f"  [Petrol Reg] Insufficient rated stations ({mask_p.sum()}), skipping.")
        report["petrol_reg_cv"] = {"note": "insufficient_data"}

    # ── 4. Regressor — EV ────────────────────────────────────────────────────
    mask_e = ~np.isnan(acti_ev)
    if mask_e.sum() >= 5:
        X_e_reg = X_ev_reg[mask_e]
        y_e_reg = acti_ev[mask_e]
        coords_e_reg_masked = coords_ev_reg[mask_e]
        cv_reg_e = _spatial_block_cv_reg(
            X_e_reg, y_e_reg, coords_e_reg_masked,
            competitor_feat_idx=_FEAT_COMPETITOR_EV, random_state=random_state
        )

        reg_ev = ConformalRegressor(random_state=random_state)
        reg_ev.fit(X_e_reg, y_e_reg)
        ye_in, _, _ = reg_ev.predict(X_e_reg)
        in_r2_e = float(r2_score(y_e_reg, ye_in))
        cv_reg_e["in_sample_r2"] = in_r2_e
        report["ev_reg_cv"] = cv_reg_e

        with open(out_dir / f"{city}_reg_ev.pkl", "wb") as f:
            pickle.dump(reg_ev, f)
        print(f"  [EV Reg]     n={mask_e.sum()}  CV R²: {cv_reg_e['r2_mean']:.3f} ± {cv_reg_e['r2_std']:.3f}  "
              f"(in-sample R²={in_r2_e:.3f})")
    else:
        print(f"  [EV Reg]     Insufficient rated EV stations ({mask_e.sum()}), skipping.")
        report["ev_reg_cv"] = {"note": "insufficient_data"}

    # Save report
    with open(out_dir / "train_report.json", "w") as f:
        json.dump(report, f, indent=2)

    return report
