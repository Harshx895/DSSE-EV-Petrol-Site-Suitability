"""
src/models/recommender.py
---------------------------
Four-quadrant decision logic (per CONTEXT §6).

Final Score = 0.85 × Viability_PU + 0.15 × Throughput_Regression

(Changed from 0.4/0.6: regressor R² < 0 on both models, so old 60% weight
was actively degrading composite scores. PU classifier now dominates.)

Quadrant thresholds (both normalized 0-100):
  BEST_PETROL  : petrol ≥ 45 AND ev < 45
  BEST_EV      : ev ≥ 45 AND petrol < 45
  BOTH_VIABLE  : petrol ≥ 45 AND ev ≥ 45  → recommend EV (future-proofing)
  POOR_BOTH    : petrol < 45 AND ev < 45

  Threshold recalibrated 60→45 to match 0.85×PU + 0.15×Reg formula.
  Old threshold was set for 0.6×Reg which inflated scores via ACTI sigmoid.
"""

from __future__ import annotations

import numpy as np

THRESHOLD = 45.0
ACTI_SCALE = 1.5


def normalize_throughput(raw_acti: float, scale: float = ACTI_SCALE) -> float:
    """
    Smoothly map a raw ACTI regressor output in [0, +inf) onto [0.0, 1.0).
    Uses strictly increasing exponential saturation 1 - exp(-raw / scale),
    eliminating piecewise discontinuities and scale mismatch with PU probabilities.
    """
    if raw_acti <= 0.0:
        return 0.0
    return float(1.0 - np.exp(-float(raw_acti) / scale))


def score_to_100(raw: float) -> float:
    """
    Smoothly and strictly monotonically map any positive scalar onto [0.0, 100.0)
    with zero piecewise discontinuities at 1.0.
    """
    if raw <= 0.0:
        return 0.0
    return float(100.0 * (1.0 - np.exp(-float(raw))))


def decide_quadrant(score_petrol: float, score_ev: float) -> str:
    """
    Returns one of: BEST_PETROL | BEST_EV | BOTH_VIABLE | POOR_BOTH.

    Parameters:
      score_petrol : composite petrol score [0–100]
      score_ev     : composite EV score [0–100]
    """
    p_ok = score_petrol >= THRESHOLD
    e_ok = score_ev     >= THRESHOLD

    if p_ok and e_ok:
        return "BOTH_VIABLE"
    if p_ok and not e_ok:
        return "BEST_PETROL"
    if e_ok and not p_ok:
        return "BEST_EV"
    return "POOR_BOTH"


QUADRANT_LABELS = {
    "BEST_PETROL": "High-Throughput Transit Node: Ideal for rapid fuel turnover.",
    "BEST_EV":     "High-Dwell Destination Hub: Strong EV siting; unsuitable for fuel tankers.",
    "BOTH_VIABLE": "Prime Multi-Modal Interchange: Viable for both — recommend EV/Hybrid.",
    "POOR_BOTH":   "Infrastructural Dead Zone: Unviable for either infrastructure type.",
}
