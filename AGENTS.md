# DSSE Project Context — Auto-Loaded Agent Reference

> **IMPORTANT:** This file is automatically loaded by every agent session working in this workspace.
> After making significant changes (new features, model retraining, data changes, bug fixes),
> UPDATE the relevant sections below so the next session doesn't have to re-analyze the codebase.
>
> Last updated: 2026-12-03 (Full-Stack Hardening, Frontend Polish & Docs Sync)

---

## Project Identity

- **Name:** DSSE — Dynamic Site Suitability Engine
- **Purpose:** AI-driven site suitability analysis for Petrol Stations vs EV Charging Stations
- **City:** Pune only (Bengaluru ruled out)
- **Course:** EDI-5 (Entrepreneurship Development Initiative, Semester 5)
- **Team:** 4 members (2 Data, 2 ML)
- **GitHub:** https://github.com/Harshx895/DSSE-EV-Petrol-Site-Suitability (user: Harshx895, email: harshx895@gmail.com, PAT stored in .env)

---

## Architecture Overview

```
User inputs (lat, lon) → FeatureExtractor (13 KDTrees) → 14 spatial features
  → PU Classifier (viability) + Conformal Regressor (throughput)
  → Composite Score 0-100 → Four-Quadrant Decision → SHAP explanation
```

### Key Design Decisions
- **PU Learning** (not standard classification) because we don't have negative labels — a location without a station might still be a great location
- **Elkan-Noto calibration**: P(y=1|x) = P(s=1|x) / c, where c = E[s|y=1]
- **Spatial Block CV** (not random CV) to prevent geographic leakage
- **SFDS metric** (novel): Jensen-Shannon Divergence on normalized SHAP weight vectors to quantify spatial divergence between petrol and EV siting patterns

---

## Current Data State (as of 2026-10-22)

### stations_master.csv (707 rows — cleaned & deduplicated)
| Type | Count | Source |
|---|---|---|
| Petrol | 290 | Google Places Text Search (spatially deduplicated <50m + OOB filtered) |
| EV Commercial | 303 | OCM + Brand promotion + Google Nearby Search + kW verification (bbox filtered, deduped) |
| EV Candidate | 114 | Remaining after promotion & cross-type `place_id` collision cleanup |

### Rating Coverage
- Petrol: 254/290 (88%) have ratings, median 439.5 reviews
- EV: 285/417 (68%) have ratings, **median 4 reviews** ← major issue for ACTI regressor

### POI Layers (17,412 features across 14 layers)
- residential: 6073, roads_secondary: 3467, retail: 2538, roads_primary: 2501
- restaurants: 839, bus_stops: 581, offices: 336, cafes: 321
- parking: 237, water: 205, supermarkets: 144, metro: 112
- power_discom: 45, power_osm: 13

### 13 KDTrees stored in `models/pune/kdtrees.pkl`
bus_stop, cafe, metro_station, office, parking, power, residential, restaurant, retail, roads_primary, roads_secondary, supermarket, water

---

## Current Model Performance (as of 2026-12-03)

| Model | Metric | Value | Notes |
|---|---|---|---|
| Petrol PU | AUC | **0.720 ± 0.024** | OOF `c_ = 0.4380`; self-count + full CV leakage fixed |
| EV PU | AUC | **0.757 ± 0.054** | OOF `c_ = 0.3944`; 303 cleaned commercial EV stations |
| Petrol Regressor | R² | **−0.007 ± 0.068** | Regularized (`max_depth=3`, in-sample R² `0.384`) |
| EV Regressor | R² | **−0.110 ± 0.052** | Commercial EV only (`n=206`, in-sample R² `0.300`) |
| SFDS | | **0.2298** | `[95% paired sensitivity: 0.1240–0.3110; null=0.2093, p=0.314]` |

### Composite Score Formula
```
viability = 100 × clip(PU_prob, 0, 1)
throughput_norm = 1 - exp(-ACTI / 1.5)  (in [0, 1))
Score = 100 × (0.85 × viability/100 + 0.15 × throughput_norm)
```
Viability threshold: **45** (strictly continuous & bounded `[0, 100]`; failing road >150m or water ≤100m overrides `quadrant = POOR_BOTH`)

### Heatmap (896 H3 hexagons) — as of 2026-12-03
- BOTH_VIABLE: **83**, BEST_EV: **41**, BEST_PETROL: **24**, POOR_BOTH: **748** (`0` failing-constraint hexes viable)
- EV score mean: **29.75** (`0.0` cached-vs-live parity diff)

---

## 14 Features (FEATURE_NAMES order) — v2 after Phase 1

| # | Feature | Type | Source | Notes |
|---|---|---|---|---|
| 0 | dist_primary_highway_m | distance | roads_primary KDTree | Top feature for both models |
| 1 | dist_secondary_road_m | distance | roads_secondary KDTree | |
| 2 | cafe_count_500m | count@500m | cafe KDTree | Was 300m (83% zeros fixed) |
| 3 | restaurant_count_500m | count@500m | restaurant KDTree | Was 300m (64% zeros fixed) |
| 4 | retail_count_500m | count@500m | retail KDTree | |
| 5 | supermarket_count_500m | count@500m | supermarket KDTree | 78% zeros — near-dead |
| 6 | office_count_500m | count@500m | office KDTree | |
| 7 | bus_stop_count_500m | count@500m | bus_stop KDTree | |
| 8 | metro_station_dist_m | distance | metro_station KDTree | |
| 9 | residential_count_500m | count@500m | residential KDTree | |
| 10 | power_grid_dist_m | distance | power KDTree | |
| 11 | competitor_petrol_1km | count@1km | stations_master petrol | CV leakage corrected |
| 12 | competitor_ev_1km | count@1km | stations_master EV | CV leakage corrected |
| 13 | parking_count_500m | count@500m | parking KDTree | Was 300m (86% zeros fixed) |

**Removed from v1:** `dwell_index` (corr=0.982 with retail), `transit_accessibility` (corr=0.939 with bus_stops)

---

## ACTI (Age-Corrected Throughput Index)

### Formula
```python
ACTI = log10(1 + user_ratings_total) × (rating / 5.0)
# Age correction disabled — opening dates unreliable
```

### Known Problems
1. EV stations have median 4 reviews vs petrol median 439.5 → ACTI proxies listing age/volume rather than real-time utilization
2. Spatial CV R² < 0 for both regressors (`-0.007` petrol, `-0.110` EV) → ACTI is weak spatial signal
3. Weighted at 15% via smooth monotonic `normalize_throughput(ACTI) = 1 - exp(-ACTI / 1.5)` so PU viability dominates (85%) without cliff artifacts

File: `src/models/target_engineering.py`

---

## SFDS (Spatial Factor Divergence Score)

### Formula
```
SFDS = JSD(normalize(SHAP_petrol), normalize(SHAP_ev))
```
where JSD = Jensen-Shannon Divergence (base 2), range [0, 1]

### Interpretation Thresholds
- < 0.20: Co-Location Archetype
- 0.20–0.45: Partial Decoupling
- > 0.45: Decoupled Archetype

### Statistical Notes
1. Paired feature-index bootstrap measures sensitivity to feature weighting (`[0.1240, 0.3110]`), not data-sampling variance
2. Empirical 50-permutation station-label null test yields `null_mean = 0.2093`, `p = 0.314` (`Partial Decoupling`, non-significant at α=0.05 on Pune alone)
3. Next: cross-city comparison + feature ablation + data-level spatial block bootstrap CI

File: `src/models/sfds_engine.py`

---

## File Structure

```
5_EDI/
├── .env                          # GOOGLE_PLACES_API_KEY, OCM_API_KEY
├── data/
│   ├── raw/pune/                 # Raw API responses (Google, OCM)
│   ├── processed/pune/           # stations_master.csv, poi_layers.parquet, sfds_results
│   ├── processed/heatmaps/       # heatmap_pune.geojson (896 hexagons)
│   └── external/pune/            # power_grid_scraped.csv, ev_browser_extracted.csv
├── models/pune/                  # kdtrees.pkl, *_pu_*.pkl, *_reg_*.pkl, shap_importances.json
├── figures/                      # sfds_weights_pune.png, umap_feature_space_pune.png
├── scripts/
│   ├── 01_download_raw_data.py   # Google Places + OCM data collection
│   ├── 01b_enrich_opening_dates.py # Opening date enrichment
│   ├── 01c_enhance_ev_data.py    # Brand promotion + Nearby Search + Place Details
│   ├── 02_build_spatial_indices.py # Build 13 KDTrees (merged power_discom + power_osm)
│   ├── 04_scrape_ev_networks.py    # Offline/supplementary EV network merge
│   ├── 05_train_and_evaluate.py  # Train PU + Regressor + SHAP + SFDS
│   ├── 06_cache_heatmap.py       # Score 896 H3 hexagons → GeoJSON
│   ├── 07_demo.py                # CLI demo (single point or interactive)
│   └── 08_visualize_heatmap.py   # Folium interactive map
├── src/
│   ├── api/main.py               # FastAPI backend (10 endpoints, cached GeoJSON/stations/top-sites)
│   ├── data/                     # google_places_client, ocm_client, station_deduplicator
│   ├── models/                   # trainer, predictor, feature_extractor, sfds_engine, recommender, target_engineering
│   └── spatial/                  # constraints_filter.py (road/water/power hard constraints)
├── frontend/                     # React 18 + TS + Vite + react-leaflet Adaptive Split-Screen UI (Light Geospatial System, Omnibar, LayerDock, Score/Compare/Research)
├── PROJECT_DOCUMENTATION.md      # Full A-to-Z explanation
├── DATA_TEAM_DOC.md              # Data team reference + Q&A
├── ML_TEAM_DOC.md                # ML team reference + Q&A
└── AGENTS.md                     # THIS FILE — auto-loaded agent context
```

---

## Frontend Dashboard (React 18 + TypeScript + Vite)

- **Design System:** Crisp Light Geospatial UI (`src/index.css` CSS tokens: `#F8FAFC` canvas, `rgba(255,255,255,0.92)` glass cards, `#0D9488` EV Teal, `#D97706` Petrol Amber, `#6366F1` Hybrid/Site-A Indigo, `#E11D48` Alert Rose; `Inter` + `JetBrains Mono` tabular numerals).
- **Architecture (`src/App.tsx`):** `60px` top workspace bar + `calc(100vh - 60px)` workspace supporting 3 modes:
  1. **Explore (`ScorePanel`):** Adaptive split-screen (100% map idle → docked `ScorePanel`, `clamp(390px, 41vw, 540px)`), `ResizeObserver` Leaflet `invalidateSize` sync, shimmer loader, threshold-45 radial gauges (`ScoreRing`), PU/ACTI bars, 90% conformal interval, Recharts diverging SHAP bars (`ShapChart`), 14-feature profile (`src/utils/features.ts`), site compare prefill, dual JSON & A4 PDF export (`src/utils/exportReports.ts`).
  2. **Compare A vs B (`ComparePanel`):** Adaptive split-screen, dual click/URL/coordinate selection (`#6366F1` Pin A vs `#0D9488` Pin B), dashed Haversine distance polyline + midpoint badge, auto `fitBounds`, dual winner callouts, grouped Recharts SHAP divergence chart, Swap `A ↔ B`, Clear, dual JSON & A4 PDF export.
  3. **Research & SFDS (`ResearchPanel`):** Full-width analytics dashboard with SFDS `0.0–1.0` spectrum + 95% sensitivity band, 14-feature inverse MCDA Recharts comparison, Pune H3 coverage KPIs + Recharts Donut chart (896 hexes), UMAP feature space plot (`/api/figures/umap_feature_space_pune.png`) with click-to-enlarge lightbox, and Top Opportunity Hotspots table (`Top EV` | `Top Petrol` | `Top Hybrid`) with click-to-explore.
- **Map & Controls (`DSSEMap`, `LocationOmnibar`, `LayerDock`, `MapLegend`):** `react-leaflet` (`preferCanvas={true}`, bundled `leaflet/dist/leaflet.css`) with basemap switcher (Stadia Alidade Smooth with automatic OSM Street Detail fallback on tile errors, OSM Street Detail, Esri Satellite), 3-mode H3 heatmap + opacity slider, existing EV/Petrol station overlays, 500m/1000m catchment rings, Google Maps URL/shortlink/coord omnibar + 8 Pune presets + GPS.
- **Dev Proxy & Chunks (`frontend/vite.config.ts`):** Proxies `/api/*` → `http://localhost:8000` with lazy `jspdf`/`jspdf-autotable` chunks (`pdf-vendor`, `pdf-table-vendor`) and vendor chunk splitting (`react-vendor`, `leaflet-vendor`, `recharts-vendor`, `motion-vendor`, `icons-vendor`).
- **Performance & Resilience:** `Predictor` caches `shap.TreeExplainer` instances once at startup; `/api/parse-location` includes Google/Cloudflare DoH + SNI + SSRF redirect-hop host/IP validation; lazy caches guarded by `threading.Lock`.

---

## API Endpoints (FastAPI on port 8000)

| Endpoint | Method | Purpose |
|---|---|---|
| `/api/health` | GET | Status check |
| `/api/cities` | GET | List available cities + readiness |
| `/api/score?lat=&lon=&city=` | GET | Full scoring with cached SHAP TreeExplainer attribution |
| `/api/divergence/{city}` | GET | SFDS results + archetype + sensitivity bounds |
| `/api/compare?lat1=&lon1=&lat2=&lon2=&city=` | GET | Compare two locations |
| `/api/heatmap/{city}` | GET | Pre-cached H3 GeoJSON layer with Cache-Control headers |
| `/api/stations/{city}` | GET | Cached lightweight stations list (`lat`, `lon`, `type`, `name`, `rating`, `user_ratings_total`) |
| `/api/parse-location?q=` | GET | Parse raw coords, full Google Maps URLs, or shortened links (with DoH fallback) + Pune bounds check |
| `/api/top-sites/{city}?category=ev\|petrol\|both&limit=10` | GET | Top ranked H3 hexagon centroids from cached GeoJSON |
| `/api/figures/{filename}` | GET | Serve allowlisted research figure PNGs (`umap_feature_space_pune.png`, `sfds_weights_pune.png`) |

---

## Known Bugs & Issues (as of 2026-12-03)

### Resolved
- ✅ Security & hygiene: placeholders in `.env.example`, 0 UTF-8 BOMs, 0 local user paths
- ✅ Station dedup & spatial index: 0 dup `place_id`s, 0 `<50m` same-infra pairs, `power_discom` + `power_osm` merged (`58` nodes)
- ✅ Score cliff & constraints: monotonic `normalize_throughput(ACTI)`, hard road/water checks override `quadrant = POOR_BOTH`
- ✅ OOF Elkan–Noto `c_`, full Spatial Block CV leakage removal, paired SFDS bootstrap + null test, AHP sums `= 1.0000`
- ✅ Backend API hardening: SSRF redirect host/IP guard, `404`/`422` validation, `threading.Lock`, `logging`, synced `requirements.txt`

### Open Issues
- ⚠️ No OSM landuse feature (commercial/residential zone) → future phase
- ⚠️ Supermarket zero-inflation (`77.5%` zeros on stations, `89.0%` on H3) → widen to 1km or drop
- ⚠️ Only Pune models active (`bengaluru`/`mumbai`/`delhi` unpopulated)

---

## Improvement Plan (prioritized)

### Phase 1 & Hardening ✅ COMPLETE (2026-12-03)
1. ✅ Composite scaling (`0.85×PU + 0.15×normalize_throughput`), threshold `45`, hard constraint blocking
2. ✅ Deduplicated `stations_master.csv` (`707` rows) + merged `power` KDTree (`58` nodes)
3. ✅ OOF PU `c_`, self-count & background Spatial CV leakage fix, regularized MAPIE regressor
4. ✅ Paired SFDS sensitivity + 50-permutation station-label null test
5. ✅ Full-stack security, SSRF redirect guard, & adaptive React UI polish

### Phase 2: Paper Extensions (NEXT)
1. Add OSM landuse zone feature (commercial/IT park/residential polygon)
2. SFDS with permutation importance & data-level spatial block bootstrap CI
3. Feature ablation study (train without each feature group & without competitors)

### Phase 3: Multi-City & Advanced (Optional)
1. Road network betweenness centrality (OSMnx)
2. NASA VIIRS night light intensity
3. Multi-city replication (`bengaluru`, `mumbai`, `delhi`)

---

## Running the App & Pipeline

```powershell
# Terminal 1 — FastAPI Backend (port 8000, from <repo-root>):
cd <repo-root>
python -X utf8 -m uvicorn src.api.main:app --port 8000

# Terminal 2 — React Frontend (port 5173, proxies /api -> localhost:8000):
cd frontend
npm run dev
```

```bash
# Full ML pipeline (in order):
python -X utf8 scripts/01_download_raw_data.py --city pune
python -X utf8 scripts/01b_enrich_opening_dates.py --city pune
python -X utf8 scripts/01c_enhance_ev_data.py --city pune
python -X utf8 scripts/04_scrape_ev_networks.py --city pune
python -X utf8 scripts/02_build_spatial_indices.py --city pune
python -X utf8 scripts/05_train_and_evaluate.py --city pune
python -X utf8 scripts/06_cache_heatmap.py --city pune
python -X utf8 scripts/07_demo.py --lat 18.5312 --lon 73.8474 --city pune
python -X utf8 scripts/08_visualize_heatmap.py --city pune
```

---

## Agent Instructions

1. **After every significant code change**, update this file's relevant section (data counts, model metrics, feature list, known issues).
2. **Don't re-analyze** the codebase from scratch — trust this file as the starting point, verify only what you need.
3. **All paths are relative** to `<repo-root>` (the workspace root).
4. **PowerShell quirks**: use semicolons not `&&`, quote paths with spaces, `python -X utf8` for encoding.
5. **Google API**: Key in `.env`, ~$195 of $200 free credit remaining.
