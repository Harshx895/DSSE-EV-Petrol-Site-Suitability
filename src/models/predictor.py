"""
src/models/predictor.py
-------------------------
Real-time inference engine: given (lat, lon, city), returns full scoring
response in <15ms using pre-loaded KDTrees + trained models.

Includes SHAP local explanation (waterfall attribution per feature).
"""

from __future__ import annotations

import pickle
from pathlib import Path
from typing import Any

import numpy as np
import shap

from src.models.feature_extractor import FeatureExtractor, FEATURE_NAMES, _deg_to_m
from src.models.recommender import (
    QUADRANT_LABELS,
    decide_quadrant,
    normalize_throughput,
)
from src.spatial.constraints_filter import passes_hard_constraints

_WEIGHT_VIABILITY = 0.85
_WEIGHT_THROUGHPUT = 0.15


class Predictor:
    """
    Loads all city models once and serves sub-15ms inference.
    """

    def __init__(self, city: str,
                 models_dir: Path = Path("models"),
                 processed_dir: Path | None = None):
        if processed_dir is None:
            resolved_processed = Path("data/processed") / city
        elif not (processed_dir / "stations_master.csv").exists() and (processed_dir / city / "stations_master.csv").exists():
            resolved_processed = processed_dir / city
        else:
            resolved_processed = processed_dir

        self.city = city
        self.extractor = FeatureExtractor(city, models_dir, resolved_processed)

        self.pu_petrol  = self._load(models_dir / city / f"{city}_pu_petrol.pkl")
        self.pu_ev      = self._load(models_dir / city / f"{city}_pu_ev.pkl")
        self.reg_petrol = self._load(models_dir / city / f"{city}_reg_petrol.pkl")
        self.reg_ev     = self._load(models_dir / city / f"{city}_reg_ev.pkl")

        # SHAP explainers (built once and cached across all inference calls)
        self._shap_petrol: shap.TreeExplainer | None = self._build_shap_explainer(self.pu_petrol)
        self._shap_ev:     shap.TreeExplainer | None = self._build_shap_explainer(self.pu_ev)

    @staticmethod
    def _load(path: Path) -> Any | None:
        if path.exists():
            with open(path, "rb") as f:
                return pickle.load(f)
        return None

    @staticmethod
    def _build_shap_explainer(model) -> shap.TreeExplainer | None:
        """Build SHAP TreeExplainer for a PUClassifier."""
        if model is None:
            return None
        try:
            return shap.TreeExplainer(model.clf)
        except Exception:
            return None

    def _get_shap_explainer(self, model, name: str) -> shap.TreeExplainer | None:
        """Return cached SHAP TreeExplainer for the requested model tag."""
        if name == "petrol":
            if self._shap_petrol is None:
                self._shap_petrol = self._build_shap_explainer(model)
            return self._shap_petrol
        if name == "ev":
            if self._shap_ev is None:
                self._shap_ev = self._build_shap_explainer(model)
            return self._shap_ev
        return self._build_shap_explainer(model)

    def score(self, lat: float, lon: float) -> dict:
        """
        Full scoring response for one location.

        viability       = 100 * clip(vp, 0, 1)
        throughput_norm = normalize_throughput(tp) in [0, 1)
        composite       = 100 * (0.85 * clip(vp, 0, 1) + 0.15 * throughput_norm)

        Hard constraints (road setback >150m or water <=100m) override quadrant to
        'POOR_BOTH' while retaining raw diagnostic scores in petrol/ev sub-dicts.
        """
        feats = self.extractor.extract(lat, lon)
        X     = np.array([list(feats.values())], dtype=np.float32)

        # ── Water distance & Hard constraints (all checks evaluated) ──────────
        water_dist_m: float | None = None
        if self.extractor.trees.get("water") is not None:
            dist_water, _ = self.extractor.trees["water"].query([[lat, lon]])
            water_dist_m = float(_deg_to_m(float(dist_water[0]), lat))

        passes, warnings = passes_hard_constraints(
            feats, infra_type="both", water_dist_m=water_dist_m
        )

        # ── Viability (PU classifier in [0, 1]) ───────────────────────────────
        vp = float(np.clip(self.pu_petrol.predict_proba(X)[0], 0.0, 1.0)) if self.pu_petrol else 0.5
        ve = float(np.clip(self.pu_ev.predict_proba(X)[0], 0.0, 1.0))     if self.pu_ev     else 0.5

        # ── Throughput (regressor, smoothly normalized to [0, 1)) ──────────────
        if self.reg_petrol:
            tp_arr, tp_lo, tp_hi = self.reg_petrol.predict(X)
            tp, tp_lo, tp_hi = float(tp_arr[0]), float(tp_lo[0]), float(tp_hi[0])
        else:
            tp, tp_lo, tp_hi = 0.5, 0.3, 0.7

        if self.reg_ev:
            te_arr, te_lo, te_hi = self.reg_ev.predict(X)
            te, te_lo, te_hi = float(te_arr[0]), float(te_lo[0]), float(te_hi[0])
        else:
            te, te_lo, te_hi = 0.5, 0.3, 0.7

        tp_norm    = float(np.clip(normalize_throughput(tp),    0.0, 1.0))
        tp_lo_norm = float(np.clip(normalize_throughput(tp_lo), 0.0, 1.0))
        tp_hi_norm = float(np.clip(normalize_throughput(tp_hi), 0.0, 1.0))

        te_norm    = float(np.clip(normalize_throughput(te),    0.0, 1.0))
        te_lo_norm = float(np.clip(normalize_throughput(te_lo), 0.0, 1.0))
        te_hi_norm = float(np.clip(normalize_throughput(te_hi), 0.0, 1.0))

        cp = 100.0 * (_WEIGHT_VIABILITY * vp + _WEIGHT_THROUGHPUT * tp_norm)
        ce = 100.0 * (_WEIGHT_VIABILITY * ve + _WEIGHT_THROUGHPUT * te_norm)

        quadrant = decide_quadrant(cp, ce)
        quadrant_label = QUADRANT_LABELS.get(quadrant, "")
        if not passes:
            quadrant = "POOR_BOTH"
            quadrant_label = (
                "Blocked by hard spatial constraints (see details below). "
                "Underlying ML scores shown for reference."
            )

        # ── SHAP local explanation ────────────────────────────────────────────
        shap_petrol = self._shap_values(self.pu_petrol, X, "petrol")
        shap_ev     = self._shap_values(self.pu_ev,     X, "ev")

        return {
            "lat":      lat,
            "lon":      lon,
            "city":     self.city,
            "features": feats,
            "petrol": {
                "viability":  round(100.0 * vp, 1),
                "throughput": round(100.0 * tp_norm, 1),
                "composite":  round(cp, 1),
                "interval":   [round(100.0 * tp_lo_norm, 1),
                               round(100.0 * tp_hi_norm, 1)],
            },
            "ev": {
                "viability":  round(100.0 * ve, 1),
                "throughput": round(100.0 * te_norm, 1),
                "composite":  round(ce, 1),
                "interval":   [round(100.0 * te_lo_norm, 1),
                               round(100.0 * te_hi_norm, 1)],
            },
            "quadrant":             quadrant,
            "quadrant_label":       quadrant_label,
            "constraints_passed":   passes,
            "shap": {
                "petrol": shap_petrol,
                "ev":     shap_ev,
            },
            "warnings": warnings,
        }

    def _shap_values(self, model, X: np.ndarray, tag: str) -> list[dict]:
        """Extract SHAP values for the positive class using the cached explainer."""
        if model is None:
            return []
        try:
            explainer = self._get_shap_explainer(model, tag)
            if explainer is None:
                return []
            X_scaled  = model.scaler_.transform(X)
            sv        = explainer.shap_values(X_scaled)
            # For binary XGBoost: sv is (N, F) for the positive class
            vals = sv[0] if sv.ndim == 2 else sv[1][0]
            return [
                {"feature": name, "shap_value": round(float(v), 5)}
                for name, v in zip(FEATURE_NAMES, vals)
            ]
        except Exception:
            return []
