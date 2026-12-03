"""
src/data/station_deduplicator.py
──────────────────────────────────
Deduplicates EV charging station records collected from three sources:
  1. Google Places API
  2. OpenChargeMap (OCM)
  3. PlugShare API (future)

Rule: two records within 50 metres of each other = same physical station.
Priority for canonical record: OCM > Google Places > PlugShare
(OCM has richer technical specs like kw_max, connector_types)

Input:  DataFrames from google_places_client, ocm_client
Output: A single deduplicated stations_master.csv with columns:
  canonical_id, name, lat, lon, rating, user_ratings_total,
  opening_date_est, kw_max, connector_types, is_fast_charge,
  infra_type, city, sources (pipe-separated list of contributing APIs)
"""

from __future__ import annotations

from pathlib import Path

import math
import re
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

# Two same-type stations within 50 metres = same physical station
DEDUP_RADIUS_M = 50.0
DEDUP_THRESHOLD_DEG = 0.00045   # legacy fallback (~50m latitude)

CITY_BBOXES: dict[str, dict[str, float]] = {
    "pune":      {"south": 18.40, "west": 73.75, "north": 18.63, "east": 73.98},
    "bengaluru": {"south": 12.83, "west": 77.48, "north": 13.14, "east": 77.78},
    "mumbai":    {"south": 18.89, "west": 72.77, "north": 19.27, "east": 73.01},
    "delhi":     {"south": 28.40, "west": 76.84, "north": 28.88, "east": 77.35},
}

_EV_DOMINANT_NAME_RE = re.compile(
    r"\b(ev|charging|charger|recharge|supercharger|pulse|ather|tata\s*power|"
    r"zeon|statiq|bolt\.earth|chargezone|ev\s*dock|plug)\b",
    re.IGNORECASE,
)


def _has_value(val) -> bool:
    if val is None or pd.isna(val):
        return False
    return str(val).strip().lower() not in ("", "nan", "none")


def _haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance in metres between two WGS84 coordinates."""
    earth_r = 6_371_000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * earth_r * math.asin(math.sqrt(min(1.0, a)))


def _merge_sources(s1, s2) -> str:
    tokens: list[str] = []
    for raw in (s1, s2):
        if not _has_value(raw):
            continue
        for part in str(raw).split("|"):
            tok = part.strip()
            if tok and tok not in tokens:
                tokens.append(tok)
    return "|".join(tokens)


def _station_richness_key(row: pd.Series) -> tuple:
    """Priority score for retaining the richest canonical record during deduplication."""
    is_comm = str(row.get("ev_label", "")).strip().lower() == "commercial"
    fast_flag = row.get("is_fast_charge") is True or str(row.get("is_fast_charge", "")).strip().lower() == "true"
    kw = float(row["kw_max"]) if _has_value(row.get("kw_max")) else -1.0
    reviews = float(row["user_ratings_total"]) if _has_value(row.get("user_ratings_total")) else -1.0
    return (
        1 if _has_value(row.get("ocm_id")) else 0,
        1 if is_comm else 0,
        1 if fast_flag else 0,
        kw,
        reviews,
        1 if _has_value(row.get("rating")) else 0,
        1 if _has_value(row.get("place_id")) else 0,
    )


def _is_ev_dominant_row(row: pd.Series) -> bool:
    """Decide whether a cross-type Google place_id collision represents an EV charging hub."""
    if _has_value(row.get("ocm_id")):
        return True
    if str(row.get("ev_label", "")).strip().lower() == "commercial":
        return True
    if _has_value(row.get("kw_max")) and float(row["kw_max"]) >= 22.0:
        return True
    return bool(_EV_DOMINANT_NAME_RE.search(str(row.get("name", ""))))


def _filter_city_bbox(df: pd.DataFrame, bbox: dict[str, float]) -> pd.DataFrame:
    """Keep only rows strictly within the configured city bounding box."""
    lat_num = pd.to_numeric(df["lat"], errors="coerce")
    lon_num = pd.to_numeric(df["lon"], errors="coerce")
    mask = (
        lat_num.notna()
        & lon_num.notna()
        & (lat_num >= bbox["south"])
        & (lat_num <= bbox["north"])
        & (lon_num >= bbox["west"])
        & (lon_num <= bbox["east"])
    )
    dropped = int((~mask).sum())
    if dropped:
        print(f"[Deduplicator] Filtered {dropped} out-of-bounds station(s).")
    return df.loc[mask].copy().reset_index(drop=True)


def _deduplicate_place_ids(df: pd.DataFrame) -> pd.DataFrame:
    """Resolve duplicate place_id collisions both within and across infra_type."""
    if df.empty or "place_id" not in df.columns:
        return df

    df = df.copy().reset_index(drop=True)
    has_pid = df["place_id"].apply(_has_value)
    keep_indices: list[int] = list(df.index[~has_pid])

    with_pid = df.loc[has_pid]
    dropped_cross = 0
    dropped_within = 0

    for _, grp in with_pid.groupby("place_id", sort=False):
        if len(grp) == 1:
            keep_indices.append(int(grp.index[0]))
            continue

        infra_types = set(grp["infra_type"].astype(str).str.lower())
        if len(infra_types) > 1 and "ev" in infra_types and "petrol" in infra_types:
            ev_rows = grp[grp["infra_type"].astype(str).str.lower() == "ev"]
            pet_rows = grp[grp["infra_type"].astype(str).str.lower() == "petrol"]
            ev_wins = any(_is_ev_dominant_row(r) for _, r in ev_rows.iterrows())
            pool = ev_rows if ev_wins else pet_rows
            dropped_cross += len(grp) - len(pool)
        else:
            pool = grp
            dropped_within += len(grp) - 1

        best_idx = int(max(pool.index, key=lambda idx: _station_richness_key(df.loc[idx])))
        winner = df.loc[best_idx].copy()

        for oidx in grp.index:
            if int(oidx) == best_idx:
                continue
            other = df.loc[oidx]
            winner["sources"] = _merge_sources(winner.get("sources"), other.get("sources"))
            for col in ("rating", "opening_date_est"):
                if col in df.columns and not _has_value(winner.get(col)) and _has_value(other.get(col)):
                    winner[col] = other[col]
            if "user_ratings_total" in df.columns and _has_value(other.get("user_ratings_total")):
                cur = float(winner["user_ratings_total"]) if _has_value(winner.get("user_ratings_total")) else -1.0
                if float(other["user_ratings_total"]) > cur:
                    winner["user_ratings_total"] = other["user_ratings_total"]

        df.loc[best_idx] = winner
        keep_indices.append(best_idx)

    if dropped_cross or dropped_within:
        print(
            f"[Deduplicator] Resolved duplicate place_ids: "
            f"{dropped_cross} cross-type, {dropped_within} within-type dropped."
        )
    return df.loc[sorted(keep_indices)].copy().reset_index(drop=True)


def _deduplicate_within_infra_spatial(df: pd.DataFrame, radius_m: float = DEDUP_RADIUS_M) -> pd.DataFrame:
    """Use cKDTree per infra_type to collapse same-type stations within `radius_m` metres."""
    if df.empty:
        return df

    kept_frames: list[pd.DataFrame] = []
    for infra_t, sub in df.groupby("infra_type", sort=False):
        if len(sub) <= 1:
            kept_frames.append(sub.copy())
            continue

        work = sub.copy()
        work["_prio"] = [_station_richness_key(r) for _, r in work.iterrows()]
        work = work.sort_values("_prio", ascending=False).drop(columns=["_prio"]).reset_index(drop=True)

        mean_lat = float(work["lat"].mean())
        lat_scale = 111_320.0
        lon_scale = 111_320.0 * math.cos(math.radians(mean_lat))
        xy = np.column_stack([work["lat"].to_numpy() * lat_scale, work["lon"].to_numpy() * lon_scale])

        tree = cKDTree(xy)
        suppressed: set[int] = set()
        kept_rows: list[pd.Series] = []
        dropped = 0

        for idx in range(len(work)):
            if idx in suppressed:
                continue
            winner = work.iloc[idx].copy()
            # Query slightly wider in Euclidean projection, then confirm with metric projection or Haversine
            candidates = tree.query_ball_point(xy[idx], r=radius_m + 2.0)
            for nb in sorted(candidates):
                if nb <= idx or nb in suppressed:
                    continue
                proj_d = math.hypot(xy[idx, 0] - xy[nb, 0], xy[idx, 1] - xy[nb, 1])
                hav_d = _haversine_m(
                    float(winner["lat"]),
                    float(winner["lon"]),
                    float(work.iloc[nb]["lat"]),
                    float(work.iloc[nb]["lon"]),
                )
                if proj_d < radius_m or hav_d < radius_m:
                    suppressed.add(nb)
                    dropped += 1
                    other = work.iloc[nb]
                    if "sources" in work.columns:
                        winner["sources"] = _merge_sources(winner.get("sources"), other.get("sources"))
                    for col in (
                        "rating",
                        "user_ratings_total",
                        "opening_date_est",
                        "ocm_id",
                        "kw_max",
                        "connector_types",
                        "is_fast_charge",
                    ):
                        if col in work.columns and not _has_value(winner.get(col)) and _has_value(other.get(col)):
                            winner[col] = other[col]

            kept_rows.append(winner)

        if dropped:
            print(f"[Deduplicator] Spatial dedup ({infra_t}, <{radius_m:.0f}m): dropped {dropped}, kept {len(kept_rows)}")
        kept_frames.append(pd.DataFrame(kept_rows))

    return pd.concat(kept_frames, ignore_index=True)


def clean_stations_df(
    df: pd.DataFrame,
    city: str | None = None,
    bbox: dict[str, float] | None = None,
    radius_m: float = DEDUP_RADIUS_M,
    reset_canonical_ids: bool = True,
) -> pd.DataFrame:
    """
    Apply full station integrity pipeline:
      1. City bounding box filter
      2. Cross-type & within-type place_id deduplication
      3. Within-infra_type cKDTree (<50m) spatial deduplication
    """
    if df.empty:
        return df.copy()

    out = df.copy()
    resolved_bbox = bbox
    if resolved_bbox is None:
        inferred_city = (city or "").strip().lower()
        if not inferred_city and "city" in out.columns and out["city"].dropna().any():
            inferred_city = str(out["city"].dropna().iloc[0]).strip().lower()
        resolved_bbox = CITY_BBOXES.get(inferred_city)

    if resolved_bbox is not None:
        out = _filter_city_bbox(out, resolved_bbox)

    out = _deduplicate_place_ids(out)
    out = _deduplicate_within_infra_spatial(out, radius_m=radius_m)

    if reset_canonical_ids:
        if "canonical_id" in out.columns:
            out["canonical_id"] = [f"DSSE_{i:05d}" for i in range(len(out))]
        else:
            out.insert(0, "canonical_id", [f"DSSE_{i:05d}" for i in range(len(out))])

    return out


def deduplicate(
    google_df: pd.DataFrame,
    ocm_df: pd.DataFrame,
    plugshare_df: pd.DataFrame | None = None,
    city: str | None = None,
    bbox: dict[str, float] | None = None,
) -> pd.DataFrame:
    """
    Merge and deduplicate stations from all sources:
      1. Match Google EV records against OCM records within 50m (OCM > Google).
      2. Combine petrol + EV + PlugShare records.
      3. Enforce city bbox bounds, cross/within-type place_id uniqueness,
         and metric <50m cKDTree spatial dedup per infra_type.
    """
    # ── Split Google records by type ─────────────────────────────────────────
    google_ev     = google_df[google_df["infra_type"] == "ev"].copy()
    google_petrol = google_df[google_df["infra_type"] == "petrol"].copy()

    # ── Prepare OCM base ─────────────────────────────────────────────────────
    ocm_df = ocm_df.copy()
    ocm_df["rating"]             = None
    ocm_df["user_ratings_total"] = None
    ocm_df["opening_date_est"]   = None
    ocm_df["sources"]            = "ocm"

    # ── Match Google EV → OCM ────────────────────────────────────────────────
    enriched_ocm = ocm_df.copy()
    google_ev_unmatched = []

    if not ocm_df.empty and not google_ev.empty:
        mean_lat = float(ocm_df["lat"].mean())
        lat_scale = 111_320.0
        lon_scale = 111_320.0 * math.cos(math.radians(mean_lat))
        ocm_xy = np.column_stack([ocm_df["lat"].to_numpy() * lat_scale, ocm_df["lon"].to_numpy() * lon_scale])
        tree = cKDTree(ocm_xy)

        for _, g_row in google_ev.iterrows():
            g_xy = np.array([float(g_row["lat"]) * lat_scale, float(g_row["lon"]) * lon_scale])
            dist_m, ocm_idx = tree.query(g_xy, k=1)

            if dist_m < DEDUP_RADIUS_M:
                enriched_ocm.at[ocm_idx, "rating"]             = g_row.get("rating")
                enriched_ocm.at[ocm_idx, "user_ratings_total"] = g_row.get("user_ratings_total")
                enriched_ocm.at[ocm_idx, "opening_date_est"]   = g_row.get("opening_date_est")
                if "place_id" in g_row and not _has_value(enriched_ocm.at[ocm_idx, "place_id"] if "place_id" in enriched_ocm.columns else None):
                    enriched_ocm.at[ocm_idx, "place_id"] = g_row.get("place_id")
                existing_sources = enriched_ocm.at[ocm_idx, "sources"] or "ocm"
                enriched_ocm.at[ocm_idx, "sources"] = _merge_sources(existing_sources, "google")
            else:
                new_row = g_row.to_dict()
                new_row["ocm_id"]          = None
                new_row["kw_max"]          = None
                new_row["connector_types"] = None
                new_row["is_fast_charge"]  = None
                new_row["sources"]         = "google"
                google_ev_unmatched.append(new_row)
    else:
        for _, g_row in google_ev.iterrows():
            new_row = g_row.to_dict()
            new_row.update({"ocm_id": None, "kw_max": None,
                            "connector_types": None, "is_fast_charge": None,
                            "sources": "google"})
            google_ev_unmatched.append(new_row)

    # ── Petrol stations (Google only) ────────────────────────────────────────
    google_petrol = google_petrol.copy()
    google_petrol["ocm_id"]          = None
    google_petrol["kw_max"]          = None
    google_petrol["connector_types"] = None
    google_petrol["is_fast_charge"]  = False
    google_petrol["sources"]         = "google"

    # ── Assemble final dataset ───────────────────────────────────────────────
    parts = [enriched_ocm]
    if google_ev_unmatched:
        parts.append(pd.DataFrame(google_ev_unmatched))
    parts.append(google_petrol)
    if plugshare_df is not None and not plugshare_df.empty:
        plugshare_df = plugshare_df.copy()
        plugshare_df["sources"] = "plugshare"
        parts.append(plugshare_df)

    parts_clean = [p.dropna(axis=1, how="all") for p in parts if not p.empty]
    if not parts_clean:
        cols = [
            "canonical_id", "ocm_id", "name", "lat", "lon", "kw_max",
            "connector_types", "is_fast_charge", "infra_type", "city",
            "rating", "user_ratings_total", "sources", "place_id",
            "ev_label", "opening_date_est",
        ]
        return pd.DataFrame(columns=cols)

    master = pd.concat(parts_clean, ignore_index=True)

    # ── Add ev_label for PU Learning ─────────────────────────────────────────
    def _label(row):
        if row["infra_type"] == "petrol":
            return "petrol"
        if row.get("is_fast_charge") is True:
            return "commercial"
        return "candidate"

    master["ev_label"] = master.apply(_label, axis=1)

    # ── Enforce bbox, place_id & within-infra spatial dedup ──────────────────
    master = clean_stations_df(master, city=city, bbox=bbox, reset_canonical_ids=True)

    n_commercial = (master["ev_label"] == "commercial").sum()
    n_candidate  = (master["ev_label"] == "candidate").sum()
    n_petrol     = (master["ev_label"] == "petrol").sum()
    print(f"[Deduplicator] Final: {len(master)} stations")
    print(f"  commercial EV (OCM-verified >=22kW): {n_commercial}")
    print(f"  candidate EV  (Google, kW unknown):  {n_candidate}")
    print(f"  petrol stations:                     {n_petrol}")
    return master


def save_master(df: pd.DataFrame, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / "stations_master.csv"
    df.to_csv(path, index=False)
    print(f"[Deduplicator] Saved → {path}")
    return path


if __name__ == "__main__":
    # Quick test with empty DataFrames
    g = pd.DataFrame(columns=["place_id", "name", "lat", "lon", "rating",
                               "user_ratings_total", "opening_date_est",
                               "infra_type", "city"])
    o = pd.DataFrame(columns=["ocm_id", "name", "lat", "lon", "kw_max",
                               "connector_types", "is_fast_charge",
                               "infra_type", "city"])
    result = deduplicate(g, o)
    print(result)
