"""
src/spatial/constraints_filter.py
------------------------------------
Hard pre-ML feasibility filter (CONTEXT §5):

  1. Setback Rule: must be within ≤150m of motorized road
  2. Exclusion Mask: cannot be inside water body
  3. Power Grid Warning (EV only): >2500m triggers warning badge

These checks run BEFORE the ML models to eliminate clearly infeasible sites.
Zero live API calls — uses local KDTrees only.
"""

from __future__ import annotations

MAX_ROAD_DIST_M   = 150.0
MAX_WATER_EXCL_M  = 100.0
MAX_POWER_WARN_M  = 2500.0


def passes_hard_constraints(
    features: dict,
    infra_type: str = "both",
    water_dist_m: float | None = None,
) -> tuple[bool, list[str]]:
    """
    Evaluate all spatial constraints and advisory warnings without short-circuiting.

    Hard disqualifiers (sets passes=False):
      - Nearest motorized road > 150m
      - Nearest water body <= 100m (when water_dist_m is provided)

    Advisory warnings (keeps passes=True):
      - Power grid distance > 2500m (EV / both)
    """
    passes = True
    warnings: list[str] = []

    # 1. Road setback — hard disqualifier
    road_dist = min(
        features.get("dist_primary_highway_m", 9999.0),
        features.get("dist_secondary_road_m",  9999.0),
    )
    if road_dist > MAX_ROAD_DIST_M:
        passes = False
        warnings.append(
            f"Fails setback rule: {road_dist:.0f}m from nearest road (max {MAX_ROAD_DIST_M:.0f}m)"
        )

    # 2. Water body exclusion — hard disqualifier
    if water_dist_m is not None and water_dist_m <= MAX_WATER_EXCL_M:
        passes = False
        warnings.append(
            f"Location is within ~{water_dist_m:.0f}m of a water body — "
            f"unsuitable for surface infrastructure (min {MAX_WATER_EXCL_M:.0f}m setback)"
        )

    # 3. Power grid warning (EV only — advisory, non-blocking)
    if infra_type in ("ev", "both"):
        pg_dist = features.get("power_grid_dist_m", 0.0)
        if pg_dist > MAX_POWER_WARN_M:
            warnings.append(
                f"High Grid Interconnection Cost: power grid {pg_dist:.0f}m away "
                f"(>{MAX_POWER_WARN_M:.0f}m threshold)"
            )

    return passes, warnings
