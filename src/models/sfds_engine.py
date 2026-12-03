"""
src/models/sfds_engine.py
---------------------------
Spatial Factor Divergence Score (SFDS) — the core research contribution.

Quantifies how much the spatial success environments differ between
petrol stations and EV charging hubs using Jensen-Shannon Divergence
on the learned feature importance weight vectors.

Per CONTEXT §7:
  SFDS → 0: co-location archetype (same spatial drivers)
  SFDS → 1: decoupled archetype (EV migrated to dwell/commercial zones)

Outputs:
  - SFDS point estimate + 95% paired feature-resampling sensitivity range (n=1000)
  - Empirical label-permutation null test (null mean, p95, p-value)
  - UMAP 2D feature space scatter (figures/umap_feature_space_{city}.png)
  - sfds_results_{city}.json for MLflow / paper reporting
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
import shap
import xgboost as xgb
from scipy.spatial.distance import jensenshannon
from sklearn.preprocessing import StandardScaler

from src.models.feature_extractor import FEATURE_NAMES

_FEATURE_LABELS = {
    "dist_primary_highway_m":  "Primary Hwy Dist",
    "dist_secondary_road_m":   "Secondary Rd Dist",
    "cafe_count_500m":         "Cafes 500m",
    "restaurant_count_500m":   "Restaurants 500m",
    "retail_count_500m":       "Retail 500m",
    "supermarket_count_500m":  "Supermarket 500m",
    "office_count_500m":       "Offices 500m",
    "bus_stop_count_500m":     "Bus Stops 500m",
    "metro_station_dist_m":    "Metro Dist",
    "residential_count_500m":  "Residential 500m",
    "power_grid_dist_m":       "Power Grid Dist",
    "competitor_petrol_1km":   "Competitor Petrol 1km",
    "competitor_ev_1km":       "Competitor EV 1km",
    "parking_count_500m":      "Parking 500m",
}


def _null_label_permutation_sfds(
    X_petrol: np.ndarray,
    X_ev: np.ndarray,
    X_bg: np.ndarray,
    n_permutations: int,
    rng: np.random.Generator,
) -> list[float]:
    """
    Permute petrol vs EV labels across positive stations, fit paired PU models
    against background X_bg, and compute null JSD values from normalized |SHAP|.
    """
    X_pos_all = np.vstack([X_petrol, X_ev])
    n_p = len(X_petrol)
    n_e = len(X_ev)
    n_bg = len(X_bg)
    spw_p = max(1.0, round(n_bg / max(n_p, 1), 2))
    spw_e = max(1.0, round(n_bg / max(n_e, 1), 2))
    y_p = np.concatenate([np.ones(n_p), np.zeros(n_bg)])
    y_e = np.concatenate([np.ones(n_e), np.zeros(n_bg)])

    null_jsds: list[float] = []
    for i in range(n_permutations):
        perm = rng.permutation(len(X_pos_all))
        Xp_perm = X_pos_all[perm[:n_p]]
        Xe_perm = X_pos_all[perm[n_p:]]

        seed = int(rng.integers(0, 1_000_000))
        scaler_p = StandardScaler()
        Xp_full = scaler_p.fit_transform(np.vstack([Xp_perm, X_bg]))
        clf_p = xgb.XGBClassifier(
            n_estimators=80, max_depth=3, learning_rate=0.06,
            subsample=0.8, colsample_bytree=0.8, scale_pos_weight=spw_p,
            eval_metric="logloss", random_state=seed, n_jobs=-1, verbosity=0,
        )
        clf_p.fit(Xp_full, y_p)
        sv_p = shap.TreeExplainer(clf_p).shap_values(scaler_p.transform(Xp_perm))
        wp = np.abs(sv_p).mean(axis=0)
        wp /= (wp.sum() + 1e-12)

        scaler_e = StandardScaler()
        Xe_full = scaler_e.fit_transform(np.vstack([Xe_perm, X_bg]))
        clf_e = xgb.XGBClassifier(
            n_estimators=80, max_depth=3, learning_rate=0.06,
            subsample=0.8, colsample_bytree=0.8, scale_pos_weight=spw_e,
            eval_metric="logloss", random_state=seed + i + 1, n_jobs=-1, verbosity=0,
        )
        clf_e.fit(Xe_full, y_e)
        sv_e = shap.TreeExplainer(clf_e).shap_values(scaler_e.transform(Xe_perm))
        we = np.abs(sv_e).mean(axis=0)
        we /= (we.sum() + 1e-12)

        null_jsds.append(float(jensenshannon(wp, we, base=2)))

    return null_jsds


def compute_sfds(
    weights_petrol: np.ndarray,
    weights_ev: np.ndarray,
    n_bootstrap: int = 1000,
    random_state: int = 42,
    X_petrol: np.ndarray | None = None,
    X_ev: np.ndarray | None = None,
    X_bg: np.ndarray | None = None,
    n_permutations: int = 50,
) -> dict:
    """
    Compute SFDS point estimate, 95% paired feature-resampling sensitivity range,
    and an empirical permutation null distribution test.

    Note: Feature-index resampling measures sensitivity to feature subset weighting
    (not data-sampling confidence intervals). When X_petrol, X_ev, and X_bg are
    provided, an empirical station-label permutation null test is executed.

    Parameters:
      weights_petrol / weights_ev : feature importance arrays (sum need not = 1)
      n_bootstrap                 : number of paired feature-index resamples
      X_petrol, X_ev, X_bg        : optional feature matrices for station-label permutation null test
      n_permutations              : number of permutations for null p-value

    Returns dict with keys: sfds, ci_low, ci_high, report_str, null_mean, null_p95, p_value, ...
    """
    rng = np.random.default_rng(random_state)

    # Normalize to probability simplex
    p = np.asarray(weights_petrol, dtype=float)
    q = np.asarray(weights_ev, dtype=float)
    p = p / (p.sum() + 1e-12)
    q = q / (q.sum() + 1e-12)

    sfds_point = float(jensenshannon(p, q, base=2))

    # Paired feature-index sensitivity resampling (same sampled features for p and q)
    samples = []
    for _ in range(n_bootstrap):
        idx = rng.integers(0, len(p), len(p))
        p_b = p[idx]
        q_b = q[idx]
        p_sum = p_b.sum()
        q_sum = q_b.sum()
        if p_sum <= 1e-12 or q_sum <= 1e-12:
            continue
        samples.append(float(jensenshannon(p_b / p_sum, q_b / q_sum, base=2)))

    ci_low = float(np.percentile(samples, 2.5)) if samples else sfds_point
    ci_high = float(np.percentile(samples, 97.5)) if samples else sfds_point

    # Empirical null distribution test
    if X_petrol is not None and X_ev is not None and X_bg is not None:
        null_samples = _null_label_permutation_sfds(
            X_petrol, X_ev, X_bg, n_permutations=n_permutations, rng=rng
        )
        null_type = "station_label_permutation"
    else:
        null_samples = [
            float(jensenshannon(p, rng.permutation(q), base=2))
            for _ in range(max(n_permutations, 200))
        ]
        null_type = "feature_order_permutation"

    null_arr = np.asarray(null_samples, dtype=float)
    null_mean = float(np.mean(null_arr))
    null_p95 = float(np.percentile(null_arr, 95))
    p_value = float((np.sum(null_arr >= sfds_point) + 1) / (len(null_arr) + 1))

    # Interpretation
    if sfds_point < 0.20:
        interp = "Co-Location Archetype: EV and petrol share similar spatial drivers"
    elif sfds_point < 0.45:
        interp = "Partial Decoupling: EV shows measurable spatial differentiation"
    else:
        interp = "Decoupled Archetype: EV infrastructure has distinct spatial ecology"

    return {
        "sfds":           sfds_point,
        "ci_low":         ci_low,
        "ci_high":        ci_high,
        "ci_method":      "paired_feature_sensitivity",
        "null_type":      null_type,
        "null_mean":      null_mean,
        "null_p95":       null_p95,
        "p_value":        p_value,
        "n_permutations": int(len(null_arr)),
        "report_str": (
            f"SFDS = {sfds_point:.4f} [95% paired sensitivity: {ci_low:.4f}–{ci_high:.4f}; "
            f"null={null_mean:.4f}, p={p_value:.3f}]"
        ),
        "interpretation": interp,
        "weights_petrol": p.tolist(),
        "weights_ev":     q.tolist(),
        "feature_names":  FEATURE_NAMES,
    }


def plot_sfds_comparison(result: dict, city: str, out_dir: Path) -> Path:
    """
    Generate horizontal bar chart comparing petrol vs EV feature weights.
    Suitable as a paper figure.
    """
    out_dir.mkdir(parents=True, exist_ok=True)
    names = result["feature_names"]
    p     = np.array(result["weights_petrol"])
    q     = np.array(result["weights_ev"])

    labels = [_FEATURE_LABELS.get(n, n) for n in names]

    y_pos = np.arange(len(labels))
    fig, ax = plt.subplots(figsize=(10, 7))
    ax.barh(y_pos - 0.18, p, height=0.35, label="Petrol",
            color="#E8764B", alpha=0.85)
    ax.barh(y_pos + 0.18, q, height=0.35, label="EV Charging",
            color="#4B9FE8", alpha=0.85)
    ax.set_yticks(y_pos)
    ax.set_yticklabels(labels, fontsize=9)
    ax.set_xlabel("Normalized Feature Importance (SHAP)", fontsize=10)
    ax.set_title(
        f"Spatial Factor Divergence — {city.capitalize()}\n"
        f"{result['report_str']}", fontsize=11
    )
    ax.legend(fontsize=9)
    ax.axvline(0, color="black", linewidth=0.6)
    plt.tight_layout()

    out_path = out_dir / f"sfds_weights_{city}.png"
    fig.savefig(out_path, dpi=180, bbox_inches="tight")
    plt.close(fig)
    print(f"  [SFDS] Weights plot → {out_path}")
    return out_path


def plot_umap_scatter(
    X_petrol: np.ndarray,
    X_ev: np.ndarray,
    city: str,
    out_dir: Path,
    random_state: int = 42,
) -> Path:
    """
    UMAP 2D scatter of petrol vs EV feature spaces — paper figure.
    """
    try:
        import umap
    except ImportError:
        print("  [UMAP] umap-learn not installed. Skipping scatter.")
        return None

    out_dir.mkdir(parents=True, exist_ok=True)

    X_all  = np.vstack([X_petrol, X_ev])
    labels = (["Petrol"] * len(X_petrol)) + (["EV Charging"] * len(X_ev))
    colors = ["#E8764B"] * len(X_petrol) + ["#4B9FE8"] * len(X_ev)

    reducer   = umap.UMAP(n_components=2, random_state=random_state,
                          n_neighbors=min(15, len(X_all)-1), min_dist=0.1)
    embedding = reducer.fit_transform(X_all)

    fig, ax = plt.subplots(figsize=(8, 6))
    ax.scatter(embedding[:, 0], embedding[:, 1],
               c=colors, alpha=0.65, s=25, linewidths=0)
    p_patch = mpatches.Patch(color="#E8764B", label="Petrol Station")
    e_patch = mpatches.Patch(color="#4B9FE8", label="EV Charging Hub")
    ax.legend(handles=[p_patch, e_patch], fontsize=10)
    ax.set_title(f"UMAP Feature Space — {city.capitalize()}", fontsize=12)
    ax.set_xlabel("UMAP-1"); ax.set_ylabel("UMAP-2")
    plt.tight_layout()

    out_path = out_dir / f"umap_feature_space_{city}.png"
    fig.savefig(out_path, dpi=180, bbox_inches="tight")
    plt.close(fig)
    print(f"  [UMAP] Scatter plot → {out_path}")
    return out_path


def save_sfds_results(result: dict, city: str, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"sfds_results_{city}.json"
    with open(path, "w") as f:
        json.dump(result, f, indent=2)
    print(f"  [SFDS] Results → {path}")
