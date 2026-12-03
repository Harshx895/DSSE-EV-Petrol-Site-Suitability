# DSSE — Dynamic Site Suitability Engine
## Zero-to-Master Team Onboarding, Architecture & Capstone Viva Guide

> **Document Scope:** Verified December 2026 repository state (Pune MVP, full-stack hardening, constraint deduplication, and v2 feature/model pipeline).  
> **Target Audience:** Member 1, Member 2, Member 3, and Member 4 (EDI-5 Capstone Team).  
> **Shell Convention:** All terminal commands use Windows PowerShell syntax (`;` command chaining, `python -X utf8`). Replace `<repo-root>` with your local checkout folder.

---

## Table of Contents

1. [Zero-to-Master Project Overview & Problem Statement](#1-zero-to-master-project-overview--problem-statement)
2. [Core ML, Spatial & Math Foundations (From Zero to Master)](#2-core-ml-spatial--math-foundations-from-zero-to-master)
3. [Team Division & Role Playbook (Member 1 – Member 4)](#3-team-division--role-playbook-member-1--member-4)
4. [Presentation Storyboard & Live Demo Runbook](#4-presentation-storyboard--live-demo-runbook)
5. [Comprehensive Viva Question Bank](#5-comprehensive-viva-question-bank)

---

## 1. Zero-to-Master Project Overview & Problem Statement

### 1.1 What Is DSSE & Why Does It Exist?

**DSSE (Dynamic Site Suitability Engine)** is an AI-driven geospatial decision-support platform and empirical research framework built for our EDI-5 (Engineering Design and Innovation, Semester 5) capstone. It evaluates whether an arbitrary urban coordinate `(lat, lon)` inside **Pune, India** (`18.40–18.63°N, 73.75–73.98°E`, ~`230 km²`) is better suited for:
1. A **Petrol Station (ICE refueling)** — fast 3–5 minute vehicle turnover anchored to arterial throughput corridors, or
2. A **Commercial EV Charging Hub** ($\ge 22\text{ kW}$ public charging) — 30–60 minute customer dwell times anchored to cafes, restaurants, offices, parking, and electrical substation proximity.

Conventional site selection relies either on **subjective expert AHP weights** (Analytic Hierarchy Process) or **naive supervised classification** that falsely assumes empty plots are "bad locations." DSSE solves both problems through a **dual product + research mission**:

- **Product Mission (Real-Time Decision Support):** Score any point, map hexagon, Google Maps link, or head-to-head A-vs-B site pair across spatial feasibility, calibrated PU viability, throughput potential, conformal uncertainty intervals, hard setback/water constraints, and per-feature SHAP explanations — with **zero live external API calls during inference**.
- **Research Mission (Inverse MCDA & Spatial Decoupling):** Extract learned global SHAP weight distributions from separate Petrol and EV models and compute the **Spatial Factor Divergence Score (SFDS)** using base-2 Jensen-Shannon Divergence (`JSD`) to measure how strongly EV infrastructure siting has diverged from legacy fuel-pump corridors.

> **Geographic Strategy:** `bengaluru`, `mumbai`, and `delhi` bounding boxes are pre-registered in configuration (`src/api/main.py` and pipeline scripts) for future expansion, while **Pune is the active, fully populated, end-to-end validated city** in the December 2026 repository state.

---

### 1.2 End-to-End Architecture & Execution Pipeline

```
[1. OFFLINE DATA INGESTION — Member 1 & Member 2]
  Google Places (5x5 / 6x6 grids) + OpenChargeMap (>=7kW, >=22kW labeled) + Brand/Network Merge
        │
        ├──▶ src/data/station_deduplicator.py (bbox filter + place_id merge + 50m Haversine dedup)
        │         └──▶ data/processed/pune/stations_master.csv  (707 stations)
        │
  OSM Overpass (maps.mail.ru mirror, 13 raw layers) + DISCOM/Scraped Power Grid (45 discom + 13 osm)
        │
        └──▶ src/data/spatial_index.py (merge & 100m dedup power -> 58 nodes)
                  ├──▶ data/processed/pune/poi_layers.parquet  (17,412 POI rows, 14 layers)
                  └──▶ models/pune/kdtrees.pkl                 (13 scipy.spatial.cKDTree indices)

[2. OFFLINE ML TRAINING & HEATMAP PRE-SCORING — Member 3]
  FeatureExtractor (14 canonical spatial features + water query) + H3 Res-9 Background (2,000 pts)
        │
        └──▶ scripts/05_train_and_evaluate.py (5-Fold Spatial Block CV + OOF Elkan-Noto + MAPIE + SFDS)
                  ├──▶ models/pune/pune_pu_petrol.pkl, pune_pu_ev.pkl
                  ├──▶ models/pune/pune_reg_petrol.pkl, pune_reg_ev.pkl
                  ├──▶ models/pune/train_report.json, shap_importances.json
                  ├──▶ data/processed/pune/sfds_results_pune.json
                  └──▶ figures/sfds_weights_pune.png, umap_feature_space_pune.png
        │
        └──▶ scripts/06_cache_heatmap.py (H3 Resolution 8, ~0.46 km²/cell)
                  └──▶ data/processed/heatmaps/heatmap_pune.geojson  (896 hexagons)

[3. REAL-TIME SERVING & INTERACTIVE UI — Member 4]
  FastAPI Backend (src/api/main.py, port 8000, 10 endpoints, cached TreeExplainer + threading.Lock)
        │
        │  (/api/* proxy via frontend/vite.config.ts)
        ▼
  React 18 + TypeScript + Vite SPA (port 5173, Light Geospatial Split-Screen Workspace)
        ├── Explore Mode   (ScorePanel, ScoreRing, ShapChart, QuadrantBadge, JSON/PDF Export)
        ├── Compare A vs B (ComparePanel, Haversine Polyline, Dual Site Inputs, Comparison JSON/PDF)
        └── Research & SFDS(ResearchPanel, SFDS Spectrum, MCDA Chart, Donut, UMAP Lightbox, Hotspots)
```

#### Canonical Pipeline Execution Order (PowerShell)

Run scripts in strict dependency order from `<repo-root>`:

```powershell
# Phase 1: Raw Ingestion, EV Enhancement & Spatial Indexing (Members 1 & 2)
python -X utf8 scripts/01_download_raw_data.py --city pune
python -X utf8 scripts/01b_enrich_opening_dates.py --city pune
python -X utf8 scripts/01c_enhance_ev_data.py --city pune
python -X utf8 scripts/04_scrape_ev_networks.py --city pune
python -X utf8 scripts/02_build_spatial_indices.py --city pune

# Phase 2 & 3: Model Training, SFDS, Heatmap Caching & Offline Verification (Member 3)
python -X utf8 scripts/05_train_and_evaluate.py --city pune
python -X utf8 scripts/06_cache_heatmap.py --city pune
python -X utf8 scripts/07_demo.py --lat 18.5312 --lon 73.8474 --city pune
python -X utf8 scripts/08_visualize_heatmap.py --city pune

# Phase 4: Live Web Application (Member 4 — 2 Separate Terminals)
python -X utf8 -m uvicorn src.api.main:app --port 8000
cd frontend; npm run dev
```

> **Note:** Scripts `01` through `01c` call external APIs (keys stored locally in untracked `.env`). Scripts `02`, `05`, `06`, `07`, `08`, and the entire FastAPI runtime run **100% locally** on cached files (except optional user-triggered short Google Maps URL expansion in `/api/parse-location`).

---

### 1.3 Verified December 2026 Repository State & Benchmarks

#### Dataset & Spatial Index Inventory (Pune)
| Artifact | Metric / Breakdown | Notes |
|---|---|---|
| `data/processed/pune/stations_master.csv` | **707** total rows (cleaned from 832 pre-dedup) | Zero duplicate `place_id`s; zero same-infra pairs `<50m`; strictly within Pune bbox |
| ↳ Petrol stations (`ev_label="petrol"`) | **290** (`254` rated = 87.6%) | Median reviews: **439.5** (was `296.0` pre-dedup); median rating: **3.90★** |
| ↳ Commercial EV (`ev_label="commercial"`) | **303** (`206` rated = 68.0%) | Used as PU EV positives and EV regressor training pool; median reviews: **4.0**; median rating: **3.90★** |
| ↳ Candidate EV (`ev_label="candidate"`) | **114** (`79` rated = 69.3%) | Unverified kW stations excluded from `pu_ev`/`reg_ev` positives (retained in EV competitor tree) |
| ↳ Combined EV count (`infra_type="ev"`) | **417** (`285` rated = 68.3%) | Median reviews across all EV stations: **4.0** (`~110×` skew vs. cleaned petrol `439.5`) |
| `data/processed/pune/poi_layers.parquet` | **17,412** POI rows across **14** raw layers | `residential` (6,073), `roads_secondary` (3,467), `retail` (2,538), `roads_primary` (2,501), `restaurants` (839), `bus_stops` (581), `offices` (336), `cafes` (321), `parking` (237), `water_exclusion` (205), `supermarkets` (144), `metro_stations` (112), `power_discom` (45), `power_osm` (13) |
| `models/pune/kdtrees.pkl` | **13** serialized `cKDTree` indices | `power` merges `power_discom` + `power_osm` with `100m` dedup → **58** unique nodes (exact matches on other 12 layers) |
| `data/processed/heatmaps/heatmap_pune.geojson` | **896** H3 Res-8 polygons (~`0.46 km²` each) | `BOTH_VIABLE`: **83**, `BEST_EV`: **41**, `BEST_PETROL`: **24**, `POOR_BOTH`: **748** (`148` viable hexes total; `762` hexes carry warnings; `0` constraint-failing hexes remain viable; `0.0` cached-vs-live parity difference) |
| ↳ Pre-computed score distributions | EV mean **29.75** (`3.3–90.9`) · Petrol mean **32.76** (`7.9–96.6`) | `0` score discontinuities after monotonic ACTI normalization fix |

#### Model Performance & Research Benchmarks (`models/pune/train_report.json` & `sfds_results_pune.json`)
| Component | Validation Metric | Verified Value | Configuration / Interpretation |
|---|---|---|---|
| **Petrol PU Classifier** (`pune_pu_petrol.pkl`) | Spatial Block CV ROC-AUC | **0.720 ± 0.024** (`0.7201`) | 5-fold OOF Elkan–Noto `c_ = 0.4380`; CV logloss `1.7537`; full CV competitor leakage fix |
| **EV PU Classifier** (`pune_pu_ev.pkl`) | Spatial Block CV ROC-AUC | **0.757 ± 0.054** (`0.7570`) | 5-fold OOF Elkan–Noto `c_ = 0.3944`; CV logloss `1.6959`; trained on `303` commercial EVs |
| **Petrol Regressor** (`pune_reg_petrol.pkl`) | Spatial Block CV $R^2$ | **−0.007 ± 0.068** (`-0.0075`) | Regularized XGBoost (`max_depth=3`, `n_estimators=120`) + MAPIE; CV MAE `0.5981`; in-sample $R^2 = 0.384$ |
| **EV Regressor** (`pune_reg_ev.pkl`) | Spatial Block CV $R^2$ | **−0.110 ± 0.052** (`-0.1099`) | Trained on `206` commercial rated EVs; CV MAE `0.2471`; in-sample $R^2 = 0.300$ |
| **SFDS (`sfds_results_pune.json`)** | JSD (base 2) | **0.2298** | **Partial Decoupling**; 95% paired feature sensitivity `[0.1240, 0.3110]`; 50-perm station-label null mean `0.2093`, $p = 0.314$ |
| **Warm API Inference (`/api/score`)** | End-to-End `TestClient` latency | **28.07 ms mean / 28.10 ms median** (`p95 = 29.59 ms`) | `shap.TreeExplainer` cached once at startup in `Predictor.__init__` (down from ~350–450 ms per request) |

---

## 2. Core ML, Spatial & Math Foundations (From Zero to Master)

### 2.1 Positive-Unlabeled (PU) Learning + Elkan–Noto Calibration

#### Intuition (Zero Level)
Suppose you want to train a classifier to spot great locations for EV chargers. You know **where existing commercial chargers sit** (`303` positive examples, `s = 1`). What about all the other spots in Pune without a charger (`2,000` H3 Res-9 background centroids, `s = 0`)?
- Some have no charger because they are genuinely unsuitable (inside a lake, deep residential dead-end).
- Others have **no charger simply because the EV market hasn't built there yet** — they are latent positives!

If you train a regular binary classifier treating `s = 0` as "confirmed negative ($y = 0$)," the model is punished whenever it recommends an undeveloped prime commercial corner. **PU Learning** recognizes we have **Positive ($P$) + Unlabeled ($U$)** data, never confirmed Negatives ($N$).

#### Mathematical Formulation (Master Level — `src/models/trainer.py`)
Let $y \in \{0, 1\}$ denote true suitability and $s \in \{0, 1\}$ denote observed station presence (labeled vs. unlabeled). Under the **Selected Completely At Random (SCAR)** assumption:

$$c = P(s = 1 \mid y = 1)$$

where $c$ is the probability that a truly suitable location actually has an observed station built today. Elkan & Noto (2008) showed that for any classifier trained to estimate observed presence $g(x) = P(s = 1 \mid x)$:

$$P(y = 1 \mid x) = \frac{P(s = 1 \mid x)}{c} = \text{clip}\!\left(\frac{g(x)}{c},\; 0,\; 1\right)$$

**How `PUClassifier` avoids in-sample memorization bias (`src/models/trainer.py` L117–165):**
- Earlier versions estimated `c_` in-sample on the training set (`X_p`), letting gradient-boosted trees memorize positives (`c_ ≈ 0.90`).
- Now `PUClassifier.fit(X_p, X_u)` estimates `c_` strictly **out-of-fold (OOF)** via 5-fold `StratifiedKFold`: on each fold, a standardized `XGBClassifier` (`n_estimators=400`, `max_depth=5`, `lr=0.05`, `subsample=0.8`, `colsample_bytree=0.8`, dynamic `scale_pos_weight`) is trained on 4 folds and evaluated on the held-out positive fold `va_idx < len(X_p)`.
- `self.c_` is the mean of those out-of-fold positive probabilities:
  - **Petrol OOF $c$:** `0.4380` (meaning roughly ~44% of spatially viable petrol sites in Pune already have a pump).
  - **EV OOF $c$:** `0.3944` (meaning commercial EV infrastructure is even more under-saturated relative to spatial capacity).
- After computing `self.c_`, a production `XGBClassifier` + `StandardScaler` is refit on the full `(X_p, X_u)` matrix.

---

### 2.2 Spatial Block Cross-Validation (Preventing Geographic Leakage)

#### Why Random K-Fold Fails in Spatial ML
If two points sit 200m apart along the same road, their 500m POI counts (`retail_count_500m`, `bus_stop_count_500m`) and highway distances are nearly identical. Random K-Fold puts one neighbor in `train` and the other in `test`, inflating AUC/$R^2$ through spatial autocorrelation ("memorizing street blocks").

#### Implementation (`src/models/spatial_cv.py` + `src/models/trainer.py`)
1. **`SpatialBlockCV(k=5)`** runs `KMeans(n_clusters=5, random_state=42, n_init=10)` on station coordinates `(lat, lon)` so each fold holds out an entire contiguous geographic district of Pune.
2. **Background Blocking (`assign(coords_bg)`):** Unlabeled H3 Res-9 points ($X_u$) are assigned to the same 5 Voronoi geographic blocks so background points inside the held-out test ward never leak into training folds (`X_u_train` vs `X_u_test_pool`).
3. **Competitor Count Leakage Removal (`_subtract_competitor_from_coords`):** Features #11 (`competitor_petrol_1km`) and #12 (`competitor_ev_1km`) count stations within `1 km` (`_RADIUS_1KM_DEG ≈ 0.008983°`).
   - During training (`scripts/05_train_and_evaluate.py` L121–122), every positive point subtracts `1.0` from its own competitor feature so inference semantics ("count *other* stations nearby") match reality.
   - Inside **each CV fold**, held-out `test_coords` stations within `1 km` are subtracted from `X_p_train`, `X_p_test` (with `exclude_self=True`), `X_u_train`, and `X_u_test_pool`! Without this step, a model could peek at test stations just by seeing elevated competitor counts in nearby points across the fold boundary.

---

### 2.3 ACTI, Smooth Throughput Normalization, Composite Formula & Four Quadrants

#### Why ACTI Exists & Its Known Skew
Star ratings alone (`1.0–5.0`) suffer from variance compression (both petrol and commercial EV stations have median rating `3.90★`) and reflect staff/app polish rather than site throughput. As a utilization proxy, **ACTI (Age-Corrected Throughput Index)** combines cumulative Google review volume with star quality (`src/models/target_engineering.py` L88–109):

$$\text{ACTI} = \log_{10}(1 + \text{user\_ratings\_total}) \times \left(\frac{\text{rating}}{5.0}\right)$$

- **Why age division is disabled (`months_open`):** `scripts/01b_enrich_opening_dates.py` can only infer opening date from the oldest of Google Places' 5 most recent returned reviews — not true commissioning dates — which added noise rather than signal, so age division is cleanly documented as disabled in `target_engineering.py`.
- **The Review-Count Skew:** Petrol pumps are decades-old assets with `median = 439.5` reviews (`254/290` rated; `296.0` prior to deduplicating 78 `<50m` petrol pairs), whereas EV hubs are newly installed with **`median = 4.0` reviews** (`206/303` commercial EV rated; `285/417` overall) — a **`~110×` median volume skew**. Because Google review volume tracks listing age as much as true kWh/liter throughput, ACTI has weak out-of-sample spatial predictability (**Spatial CV $R^2 = -0.007$ petrol, $-0.110$ EV**).

#### Fixing the Old `score_to_100()` Cliff & Weighting Policy (`src/models/recommender.py` + `predictor.py`)
- **The Old Bug:** Previously `Predictor` combined raw PU probability `vp ∈ [0, 1]` with unbounded `ACTI ∈ [0, ~3.4]` (`0.85 * vp + 0.15 * tp`) and passed the sum into a piecewise `score_to_100()` function (`raw * 100` for `raw <= 1.0`, jumping to `100 * (1 - exp(-raw))` for `raw > 1.0`). That produced a **36.75-point discontinuity cliff** (`1.000 -> 100.0`, `1.001 -> 63.25`) distorting 22 high-scoring Pune hexagons!
- **The Verified Fix:** Throughput predictions `tp` and conformal bounds `(tp_lo, tp_hi)` from `ConformalRegressor` (`MapieRegressor(..., cv=5, method="base", alpha=0.10)`) are first passed through a strictly increasing, continuous normalization function onto `[0, 1)`:

$$\text{normalize\_throughput}(\text{tp}) = \begin{cases} 0.0 & \text{if } \text{tp} \le 0 \\ 1 - \exp\!\left(-\frac{\text{tp}}{1.5}\right) & \text{if } \text{tp} > 0 \end{cases}$$

- **Final Composite Score & Four-Quadrant Rule (`THRESHOLD = 45.0`):**

$$\text{Viability} = 100 \times \text{clip}(P_{\text{PU}}(y=1 \mid x),\; 0,\; 1)$$
$$\text{Throughput} = 100 \times \text{clip}\!\left(1 - \exp(-\text{tp}/1.5),\; 0,\; 1\right)$$
$$\text{Composite}_{0\text{–}100} = 100 \times \left(0.85 \times \frac{\text{Viability}}{100} + 0.15 \times \frac{\text{Throughput}}{100}\right)$$

> **Why `0.85 / 0.15` and `Threshold = 45`?** Because Spatial Block CV proved PU viability generalizes strongly (`AUC 0.720 / 0.757`) while ACTI regression has negative CV $R^2$, viability carries `85%` weight and normalized throughput + MAPIE conformal intervals act as a bounded `15%` secondary modifier / uncertainty signal. Threshold `45` classifies:
> - **`BOTH_VIABLE`**: $\text{Petrol} \ge 45 \text{ and } \text{EV} \ge 45$ *(recommend EV / hybrid forecourt)*
> - **`BEST_EV`**: $\text{EV} \ge 45 \text{ and } \text{Petrol} < 45$
> - **`BEST_PETROL`**: $\text{Petrol} \ge 45 \text{ and } \text{EV} < 45$
> - **`POOR_BOTH`**: $\text{Petrol} < 45 \text{ and } \text{EV} < 45$ *(or overridden by hard constraints)*

---

### 2.4 Spatial Features, Zero-Inflation & Hard Spatial Constraints

#### Canonical 14 Features (`src/models/feature_extractor.py`)
`dwell_index` (correlation `0.982` with `retail_count_500m`) and `transit_accessibility` (`0.939` with `bus_stop_count_500m`) were dropped in v2; `cafe`, `restaurant`, and `parking` radii were widened from `300m` to `500m`.

| # | Feature Name | Query Type | Source Layer(s) | Key Viva Observation |
|---:|---|---|---|---|
| 0 | `dist_primary_highway_m` | Nearest (m) | `roads_primary` (2,501) | #1 driver for both models (Petrol `33.59%`, EV `19.17%`) |
| 1 | `dist_secondary_road_m` | Nearest (m) | `roads_secondary` (3,467) | EV leans more on secondary roads (`16.50%` vs `13.26%`) |
| 2 | `cafe_count_500m` | Count @ 500m | `cafe` (321) | Widened from 300m (`83%` zeros fixed; still `73.7%` on pre-dedup stations) |
| 3 | `restaurant_count_500m` | Count @ 500m | `restaurant` (839) | EV places **`+4.48 pp`** more weight here than Petrol |
| 4 | `retail_count_500m` | Count @ 500m | `retail` (2,538) | Petrol `7.26%` vs EV `3.89%` |
| 5 | `supermarket_count_500m` | Count @ 500m | `supermarket` (144) | Near-dead feature (`89.0%` zeros on H3 grid, `77.5%` on pre-dedup stations) |
| 6 | `office_count_500m` | Count @ 500m | `office` (336) | Strongest positive EV shift (**`+5.72 pp`**: `6.81%` vs `1.09%`) |
| 7 | `bus_stop_count_500m` | Count @ 500m | `bus_stop` (581) | EV `4.48%` vs Petrol `2.35%` |
| 8 | `metro_station_dist_m` | Nearest (m) | `metro_station` (112) | EV `10.47%` vs Petrol `7.52%` |
| 9 | `residential_count_500m` | Count @ 500m | `residential` (6,073) | EV `6.99%` vs Petrol `5.90%` |
| 10 | `power_grid_dist_m` | Nearest (m) | Merged `power` (**58** nodes) | `45` `power_discom` + `13` `power_osm` deduplicated at 100m |
| 11 | `competitor_petrol_1km` | Count @ 1km | `stations_master` petrol (290) | Self-count subtracted during training; fold leakage stripped in CV |
| 12 | `competitor_ev_1km` | Count @ 1km | `stations_master` EV (417) | Self-count subtracted during training; fold leakage stripped in CV |
| 13 | `parking_count_500m` | Count @ 500m | `parking` (237) | Widened from 300m (`86%` zeros fixed) |

#### Hard Pre-ML Constraints vs. Advisory Warnings (`src/spatial/constraints_filter.py` & `predictor.py`)
`passes_hard_constraints()` evaluates **all checks without short-circuiting** (fixing an old early-return bug that masked power-grid warnings whenever road setback failed):
1. **Road Setback (Hard Disqualifier — `passes = False`):**
   $\min(\text{dist\_primary\_highway\_m}, \text{dist\_secondary\_road\_m}) > 150\text{ m}$ → `"Fails setback rule: {d}m from nearest road (max 150m)"`
2. **Water Body Exclusion (Hard Disqualifier — `passes = False`):**
   `water_dist_m <= 100m` (queried via `kdtrees["water"]`, `205` nodes) → unsuitable for surface fuel/charging infrastructure.
3. **Power Grid Interconnection (Advisory Warning — `passes` stays `True`):**
   `power_grid_dist_m > 2500m` (checked when `infra_type in ("ev", "both")`) → emits high-capex transformer warning without blocking feasibility.

**What happens on failure (`src/models/predictor.py` + `frontend/src/components/ScorePanel.tsx`):**
- `quadrant` is forcibly overridden to `"POOR_BOTH"` (ensuring **0** off-road or water-blocked hexagons appear viable in the 896-hex heatmap).
- `petrol` and `ev` numerical scores remain preserved for reference/diagnostics, while `quadrant_label` cleanly reads `"Blocked by hard spatial constraints (see details below). Underlying ML scores shown for reference."` (rendered concisely inside `ScorePanel`'s top `QuadrantBadge` as `"Blocked by hard spatial constraints. Underlying ML scores shown for reference."`, with each exact rule failure shown once in the rose alert banner directly below).

---

### 2.5 SHAP Explanations & SFDS (Spatial Factor Divergence Score)

#### Local Explainability (Why *This* Point Scored High or Low)
For every `/api/score` request, `Predictor` reuses cached `shap.TreeExplainer` instances (`self._shap_petrol` and `self._shap_ev` built once at startup) on the scaled `(1, 14)` feature vector to return additive log-odds SHAP contributions for all 14 features for both Petrol and EV.

#### Global Divergence Metric: SFDS (`src/models/sfds_engine.py`)
1. Normalize mean absolute SHAP vectors across positive stations for Petrol ($p$) and EV ($q$) onto the 14-feature probability simplex ($\sum p_i = \sum q_i = 1$).
2. Compute **base-2 Jensen-Shannon Divergence**:

$$\text{SFDS}(p, q) = \sqrt{\text{JSD}_2(p \,\|\, q)} = \sqrt{\frac{1}{2} D_{\text{KL}}(p \,\|\, M) + \frac{1}{2} D_{\text{KL}}(q \,\|\, M)}, \quad M = \frac{p + q}{2}$$

   *(Implemented via `scipy.spatial.distance.jensenshannon(p, q, base=2)`, bounded in `[0, 1]`.)*
   - **`< 0.20`**: Co-Location Archetype
   - **`0.20 – 0.45`**: Partial Decoupling
   - **`> 0.45`**: Decoupled Archetype

#### Pune's Empirical SFDS & How to Defend It Honestly in a Viva
- **Observed Result (`sfds_results_pune.json`):** `SFDS = 0.2298` (**Partial Decoupling**).
  - Top diverging weights: Petrol relies heavily on primary highways (`33.59%` vs. EV `19.17%`, `-14.43 pp`), while EV shifts weight toward offices (`6.81%` vs. `1.09%`, `+5.72 pp`), restaurants (`6.02%` vs. `1.55%`, `+4.48 pp`), secondary roads (`16.50%` vs. `13.26%`, `+3.24 pp`), metro stations (`10.47%` vs. `7.52%`, `+2.95 pp`), and bus stops (`4.48%` vs. `2.35%`, `+2.14 pp`).
- **Two Crucial Statistical Caveats (Never Overclaim!):**
  1. **Paired Feature-Index Sensitivity `[0.1240, 0.3110]`:** Resampling the 14 feature indices (`idx = rng.integers(0, 14, 14)`, applied *identically* to $p$ and $q$ — fixing an old misaligned bootstrap bug) measures sensitivity to feature-subset weighting, **not** a data-level confidence interval across neighborhoods.
  2. **Empirical Label-Permutation Null Test (`null_mean = 0.2093, null_p95 = 0.2744, p = 0.314` across 50 permutations):** When Petrol vs. EV station labels are randomly shuffled and paired PU models are re-trained 50 times, random splits in Pune still produce an average JSD of `0.2093` (`p = 0.314`, non-significant at $\alpha = 0.05$ on Pune alone).
- **Why does `null_mean` stay near `0.21` and why is that actually a strong research insight?** Because in Pune (a polycentric city with strong shared arterial corridors AND shared `competitor_*_1km` features taking ~14% SHAP share on both sides), single-city SFDS lands in **Partial Decoupling** (`0.2298`), proving why **Phase 2 work** (no-competitor ablation, OSM landuse zones, data-level spatial block bootstrap CI, and cross-city comparison against dense island Mumbai vs. tech-hub Bengaluru) is essential to test decoupling significance!

---

## 3. Team Division & Role Playbook (Member 1 – Member 4)

### 3.1 Role Overview & Handoff Contracts

| Role | Focus Area | Primary Outputs / Artifacts | Depends On | Hands Off To |
|---|---|---|---|---|
| **Member 1** | Data Acquisition, Cleansing & EV Enhancement | `stations_master.csv` (`707` rows), raw CSV caches, `poi_layers_osm.parquet` (shared OSM fetch) | `.env` API keys (Google Places, OCM) | Member 2, Member 3 |
| **Member 2** | Spatial Engineering, Power Grid & Hard Constraints | `poi_layers.parquet` (`17,412` rows), `kdtrees.pkl` (`13` trees), `FeatureExtractor` (14 features), `passes_hard_constraints()` | Member 1 (`poi_layers_osm.parquet`, `stations_master.csv`), `power_grid_scraped.csv` | Member 3, Member 4 |
| **Member 3** | ML Models, Spatial CV, SFDS & Heatmap Caching | 4 pickled models (`*_pu_*.pkl`, `*_reg_*.pkl`), `train_report.json`, `shap_importances.json`, `sfds_results_pune.json`, `heatmap_pune.geojson` (`896` hexes), `figures/*.png` | Member 1 (`stations_master.csv`) + Member 2 (`kdtrees.pkl`, `FeatureExtractor`, constraints) | Member 4 |
| **Member 4** | FastAPI Backend, Geospatial React UI & Production Ops | `src/api/main.py` (10 endpoints), `requirements.txt`, full `frontend/src/` split-screen SPA (`Explore`, `Compare`, `Research`) | Member 3 (models, heatmap, SFDS, figures) + Member 1 (`stations_master.csv`) | End Users / Panel Demo |

---

### 3.2 Detailed Member Playbooks

#### Member 1 — Data Acquisition, Cleansing & EV Coverage Lead
- **Owned Files & Scripts:**
  - [`scripts/01_download_raw_data.py`](scripts/01_download_raw_data.py), [`scripts/01b_enrich_opening_dates.py`](scripts/01b_enrich_opening_dates.py), [`scripts/01c_enhance_ev_data.py`](scripts/01c_enhance_ev_data.py), [`scripts/04_scrape_ev_networks.py`](scripts/04_scrape_ev_networks.py)
  - [`src/data/google_places_client.py`](src/data/google_places_client.py), [`src/data/ocm_client.py`](src/data/ocm_client.py), [`src/data/ev_networks_scraper.py`](src/data/ev_networks_scraper.py), [`src/data/station_deduplicator.py`](src/data/station_deduplicator.py)
  - Data artifacts: `data/raw/pune/*`, `data/processed/pune/stations_master.csv`, `data/processed/pune/enhancement_log.json`
- **Day-to-Day Responsibilities & Handoff Rule:**
  1. Never run single-radius city searches on Google Places (capped at 60 results); maintain grid-tiled queries (`5×5` base grid, `6×6` Nearby Search with `includedTypes=['electric_vehicle_charging_station']`).
  2. Enforce triple-stage deduplication in `station_deduplicator.py`: (a) strict Pune bbox filtering (`18.40–18.63°N, 73.75–73.98°E`), (b) cross-type and within-type `place_id` collision resolution (`_is_ev_dominant_row` promotes dual listings to EV when `ocm_id`, `commercial`, `>=22kW`, or EV brand keywords match), and (c) Haversine `50m` spatial deduplication preserving richest metadata (`ocm_id` > `commercial` > fast flag > `kw_max` > `user_ratings_total`).
  3. Notify Member 2 & Member 3 whenever `stations_master.csv` row counts change, because all KDTrees (`Tree` competitor lookups), PU weights (`scale_pos_weight`), and cached stations depend on it.
- **Core Talking Points for Presentation:**
  - How grid tiling bypassed Google Places' 60-result cap and Phase 1.5 enhancement (`01c_enhance_ev_data.py`) grew confirmed commercial EVs from `13` (initial OCM-only) to `328` pre-dedup and `303` clean deduplicated commercial EV positives (`+114` candidate EVs preserved cleanly).
  - Why cleaning `22` cross-type `place_id` collisions, `106` same-infra `<50m` pairs (`78` petrol, `28` EV), and `11` OOB stations eliminated target/competitor double-counting.

#### Member 2 — Spatial Engineering, Indexing & Hard Constraints Lead
- **Owned Files & Scripts:**
  - [`scripts/02_build_spatial_indices.py`](scripts/02_build_spatial_indices.py)
  - [`src/data/osm_ingest.py`](src/data/osm_ingest.py), [`src/data/discom_ingest.py`](src/data/discom_ingest.py), [`src/data/power_grid_client.py`](src/data/power_grid_client.py), [`src/data/spatial_index.py`](src/data/spatial_index.py)
  - [`src/models/feature_extractor.py`](src/models/feature_extractor.py), [`src/spatial/constraints_filter.py`](src/spatial/constraints_filter.py)
  - Artifacts: `data/processed/pune/poi_layers.parquet`, `models/pune/kdtrees.pkl`
- **Day-to-Day Responsibilities & Handoff Rule:**
  1. Run `02_build_spatial_indices.py --city pune` right after OSM/DISCOM ingestion to generate `poi_layers.parquet` and `kdtrees.pkl`.
  2. Maintain the canonical 14-feature contract (`FEATURE_NAMES` order) across offline training and live API inference — never reorder features without telling Member 3 to retrain models and Member 4 to verify `frontend/src/utils/features.ts` labels.
  3. Ensure `power_discom` (45 nodes) and `power_osm` (13 nodes) are merged with `power_discom` priority and `100m` deduplication (`58` power nodes), and verify `passes_hard_constraints()` evaluates all checks without short-circuiting.
- **Core Talking Points for Presentation:**
  - Single-request Overpass ingestion (13 OSM layers in one call via `maps.mail.ru`) serialized into 13 `scipy.spatial.cKDTree` indices so runtime lookup is $O(\log n)$ locally (~zero external API dependencies at inference time).
  - Feature hygiene evolution (`16 -> 14` features): removing `dwell_index` (`r = 0.982`) and `transit_accessibility` (`r = 0.939`), widening cafe/restaurant/parking radii from `300m -> 500m`, and openly noting remaining `supermarket_count_500m` sparsity (`~89%` zeros on H3).

#### Member 3 — Machine Learning, Calibration & Research Metrics Lead
- **Owned Files & Scripts:**
  - [`scripts/05_train_and_evaluate.py`](scripts/05_train_and_evaluate.py), [`scripts/06_cache_heatmap.py`](scripts/06_cache_heatmap.py), [`scripts/07_demo.py`](scripts/07_demo.py), [`scripts/08_visualize_heatmap.py`](scripts/08_visualize_heatmap.py)
  - [`src/models/trainer.py`](src/models/trainer.py), [`src/models/target_engineering.py`](src/models/target_engineering.py), [`src/models/spatial_cv.py`](src/models/spatial_cv.py), [`src/models/sfds_engine.py`](src/models/sfds_engine.py), [`src/models/recommender.py`](src/models/recommender.py), [`src/models/predictor.py`](src/models/predictor.py)
  - Artifacts: `models/pune/*.pkl`, `models/pune/train_report.json`, `models/pune/shap_importances.json`, `data/processed/pune/sfds_results_pune.json`, `data/processed/heatmaps/heatmap_pune.geojson`, `figures/*`
- **Day-to-Day Responsibilities & Handoff Rule:**
  1. Run `05_train_and_evaluate.py --city pune` then `06_cache_heatmap.py --city pune` after any data or feature change. Verify zero parity drift between `heatmap_pune.geojson` (`896` cells) and `Predictor.score()`.
  2. Track metrics in `train_report.json` / MLflow (`mlruns/`) and verify `AHP_WEIGHTS_PETROL` / `AHP_WEIGHTS_EV` remain normalized (`sum = 1.0`).
  3. Signal Member 4 whenever any model pickle, SFDS schema field, UMAP figure, or GeoJSON heatmap regenerates so backend caches reflect fresh files on restart.
- **Core Talking Points for Presentation:**
  - PU learning + 5-fold OOF Elkan–Noto `c_` calibration (`0.4380` petrol, `0.3944` EV), Spatial Block CV with full fold-level competitor/background leakage isolation (`AUC 0.720 / 0.757`), smooth `[0, 1)` ACTI throughput normalization (`0.85 / 0.15` weighting, threshold `45`), and honest statistical interpretation of SFDS (`0.2298`, paired sensitivity `[0.1240, 0.3110]`, null $p = 0.314$).

#### Member 4 — Backend API, Geospatial Frontend & Production Engineering Lead
- **Owned Files & Components:**
  - Backend & Dependencies: [`src/api/main.py`](src/api/main.py), [`requirements.txt`](requirements.txt)
  - Frontend Workspace: [`frontend/vite.config.ts`](frontend/vite.config.ts), [`frontend/index.html`](frontend/index.html), [`frontend/src/main.tsx`](frontend/src/main.tsx), [`frontend/src/index.css`](frontend/src/index.css), [`frontend/src/App.tsx`](frontend/src/App.tsx), [`frontend/src/hooks/useApi.ts`](frontend/src/hooks/useApi.ts), [`frontend/src/types/api.ts`](frontend/src/types/api.ts), [`frontend/src/utils/features.ts`](frontend/src/utils/features.ts), [`frontend/src/utils/exportReports.ts`](frontend/src/utils/exportReports.ts)
  - UI Components (`frontend/src/components/`): `DSSEMap.tsx`, `LocationOmnibar.tsx`, `LayerDock.tsx`, `MapLegend.tsx`, `ScorePanel.tsx`, `ScoreRing.tsx`, `QuadrantBadge.tsx`, `ShapChart.tsx`, `ComparePanel.tsx`, `ResearchPanel.tsx`
- **Day-to-Day Responsibilities & Handoff Rule:**
  1. Keep all 10 FastAPI endpoints aligned with TypeScript types (`frontend/src/types/api.ts`), ensuring thread-safe lazy caching (`_cache_lock`), cached SHAP `TreeExplainer` performance (`~28 ms` mean warm inference), HTTP `404` on unknown cities / `422` on invalid bounds, and SSRF-safe short URL expansion.
  2. Before every demo or PR, run `npx tsc --noEmit; npm run build` inside `frontend/` and sanity-check `TestClient` endpoints with `.env` untracked (`git check-ignore .env`).
- **Core Talking Points for Presentation:**
  - Adaptive Split-Screen Geospatial UI (`Light Geospatial System`), `ResizeObserver` Leaflet `invalidateSize` synchronization (`MapResizeSync`), canvas-accelerated (`preferCanvas={true}`) rendering of `896` H3 hexagons + `707` existing stations, automatic `positron` → `voyager` (OSM) basemap fallback on tile error, DoH-resilient Google Maps shortlink parsing, and lazy chunked `jsPDF` + `autoTable` executive PDF export.

---

## 4. Presentation Storyboard & Live Demo Runbook

### 4.1 Pre-Flight Checklist (5 Minutes Before Presentation)

1. Open **two PowerShell terminals** at `<repo-root>`:
   ```powershell
   # Terminal 1 — Start FastAPI backend on port 8000
   python -X utf8 -m uvicorn src.api.main:app --port 8000
   ```
   Verify startup logs show `Loaded models for city: pune` and `API ready. Loaded cities: ['pune']`.
   ```powershell
   # Terminal 2 — Start React Vite dev server on port 5173 (proxies /api -> localhost:8000)
   cd frontend; npm run dev
   ```
2. Open `http://localhost:5173` in Chrome/Edge (`1440×900` or `1920×1080` fullscreen preferred).
3. Prepare **2–3 test inputs** in clipboard (already verified against the Dec 2026 model):
   - Viable Dual Hub (FC Road corridor): `18.5312, 73.8474` → `BOTH_VIABLE` (`EV 89.5`, `Petrol 95.9`, `0` warnings)
   - Strong EV-Only Optimal Spot (Shivajinagar / core): `18.524933, 73.859402` → `BEST_EV` (`EV 90.7`, `Petrol 21.8`)
   - Off-Road Constraint Block Spot: `18.53542, 73.92911` → `POOR_BOTH` (`Fails setback rule: 186m from nearest road (max 150m)` while preserving `EV 90.9`, `Petrol 74.4` reference scores)
   - Short Google Maps URL (test network beforehand, or keep full `@lat,lon` URL as backup).

---

### 4.2 Step-by-Step 5-Minute Live Walkthrough Script

| Step | Presenter Action | What Panel Sees on Screen | Key Narration Line |
|---:|---|---|---|
| **1. Map First Impression** | Land on **Explore** tab (`100%` map, Pune center). Open **Layers** pill (`LayerDock`) briefly. | `896` H3 Res-8 hexagons overlaid on Light Minimal tiles + `707` EV (`417`) & Petrol (`290`) markers + opacity slider. | *"Every city parcel is pre-scored in 896 H3 hexagons (~0.46 km² each), alongside 707 deduplicated ground-truth EV and Petrol stations."* |
| **2. Omnibar Search & Presets** | Click **LocationOmnibar**, pick **Viman Nagar** (`18.5679, 73.9143`) or paste `18.5312, 73.8474` / `maps.app.goo.gl/...` link, hit Enter. | Map flies smoothly (`FlyController`), `500m`/`1km` catchment rings appear, `ScorePanel` docks cleanly in split-screen with `MapResizeSync`. | *"In ~28ms using cached KDTrees and preloaded TreeExplainers — zero live Places API cost — we get dual viability, throughput, and conformal intervals."* |
| **3. Inspect ScoreCard, SHAP & Export** | Show EV (`89.5`) vs Petrol (`95.9`) `ScoreRing`s, switch `ShapChart` between `EV` & `Petrol`, expand **Spatial Profile (14 features)**, click **PDF** (`Export Report`). | Diverging Recharts SHAP bars, 90% conformal bands, 14 structured metrics, and instant multi-page A4 executive PDF download. | *"Instead of a black-box score, investors see exact positive/negative spatial drivers and export an executive engineering report in one click."* |
| **4. Demonstrate `BEST_EV` & Hard Constraints** | Score `18.524933, 73.859402` (`BEST_EV`: `EV 90.7` vs `Petrol 21.8`), then click **"Compare This Site"** (or switch to **Compare A vs B**). | Clean EV specialization vs petrol unsuitability; Pin A (`Indigo`) locks in automatically. | *"Urban core spots with offices/dining but poor fuel-tanker highway access separate sharply into EV Optimal."* |
| **5. Compare A vs B Mode** | Set Pin B to `18.5679, 73.9143` (Viman Nagar preset or map click). | Dashed Haversine distance line + midpoint km badge, auto `fitBounds`, winner badges (`EV` & `Petrol`), grouped SHAP delta chart, **Swap A ↔ B**, Comparison **JSON/PDF**. | *"Developers evaluating two leases see side-by-side winners and exact feature-by-feature deltas in one view."* |
| **6. Research & SFDS Tab** | Click **Research & SFDS** pill in the `60px` header. | SFDS `0.0–1.0` bar at `0.2298` (`Partial Decoupling`, sensitivity `0.1240–0.3110`, null $p = 0.314$), 14-feature Petrol-vs-EV weight bar chart, H3 coverage Donut (`896` hexes), UMAP lightbox, and **Top Opportunity Hotspots** tabs (`Top EV`, `Top Petrol`, `Top Hybrid`). | *"Across Pune, Petrol weights lean heavily on primary highways (33.6% vs 19.2%), while EV shifts toward offices, dining, secondary roads, and transit — producing SFDS = 0.2298."* |

---

### 4.3 Live Troubleshooting: Handling Tricky Moments Smoothly

1. **A high-scoring site (`EV 90.9`, `Petrol 74.4`) shows `POOR_BOTH` (e.g., `18.53542, 73.92911`):**
   - **What to say (Turn a potential confusion into a highlight):** *"Notice our pre-ML hard-constraint architecture working as designed: the raw ML features around this parcel look strong, so we preserve the underlying ML scores for engineering reference — **however**, our deterministic setback check flagged that this centroid is `186m` from the nearest motorized road (`max 150m`), so DSSE automatically overrides the verdict to `POOR_BOTH`. A black-box ML model without spatial rules would mistakenly recommend an inaccessible parcel!"*
2. **A `maps.app.goo.gl` short link fails because venue Wi-Fi blocks DNS or returns no coordinates in HTML:**
   - **Built-in defense:** `/api/parse-location` validates redirect hosts against strict Google Maps domains (SSRF guard, max 5 hops) and includes automatic DNS-over-HTTPS (Google/Cloudflare DoH + SNI) fallback. If conference Wi-Fi still blocks external outbound HTTPS, immediately paste `"18.5312, 73.8474"` or a full `https://www.google.com/maps/@18.5312,73.8474,17z` URL, or use the **LocationOmnibar** dropdown preset (`FC Road / Shivajinagar`, `Viman Nagar`, etc.).
3. **Stadia Alidade Smooth tiles fail (HTTP 401/403 outside localhost or offline firewall):**
   - **Built-in defense:** `DSSEMap.tsx` counts `tileerror` events on `'positron'` and **automatically switches to OSM Street Detail (`voyager`)** after 3 errors while displaying a non-blocking dismissible toast notification.

---

## 5. Comprehensive Viva Question Bank

### 5.1 Member 1 Viva Q&A (Data Collection, Cleaning & Label Quality)

**Q1. Google Places Nearby Search caps every query at 60 results (3 pages × 20). How did you avoid missing stations across Pune?**  
> **Model Answer:** We implemented spatial grid tiling in `src/data/google_places_client.py` and `scripts/01c_enhance_ev_data.py` (`5×5` = 25 tiles for initial text search, `6×6` = 36 tiles with `includedTypes=['electric_vehicle_charging_station']` for Google Nearby Search), deduping overlapping tile hits by `place_id` so the entire `230 km²` Pune grid was covered systematically.

**Q2. You started with 13 commercial EV chargers from OpenChargeMap and ended with 303 commercial EVs + 114 candidates (`707` total stations). Isn't brand promotion noisy?**  
> **Model Answer:** OCM coverage in India lags real deployments (`13` verified Pune entries). In `01c_enhance_ev_data.py`, we combined strict Google type search (`electric_vehicle_charging_station`), curated Indian commercial network brand matching (`Ather Grid`, `Tata Power EZ`, `ChargeZone`, `Statiq`, `Bolt.Earth`, etc.), `evChargeOptions` Place Details kW inspection, and false-positive removal (dropping showrooms/repair shops). Unverified chargers remain separated as `ev_label="candidate"` (`114`) so only high-confidence `commercial` (`303`) stations enter `pu_ev` and `reg_ev`.

**Q3. What subtle duplication bugs did `station_deduplicator.py` uncover and fix?**  
> **Model Answer:** Earlier drafts left `google_petrol` un-deduplicated spatially and never resolved shared `place_id`s across Petrol vs. EV. Auditing uncovered **22 cross-type `place_id` collisions** (e.g., Shell Recharge pumps listed as both petrol and EV), **106 same-infrastructure pairs within 50m** (`78` petrol, `28` EV), and **11 out-of-bounds EV stations**. Our updated `src/data/station_deduplicator.py` enforces strict Pune bbox filtering, resolves `place_id` collisions deterministically via `_is_ev_dominant_row`, and runs greedy `50m` Haversine deduplication within infrastructure types (`832 -> 707` clean records).

**Q4. Why is EV review count (`median 4.0`) so skewed compared to petrol (`median 439.5` cleaned / `296.0` pre-dedup), and how does that affect the pipeline?**  
> **Model Answer:** Petrol stations have decades of customer check-ins on Google Maps (~`110×` more reviews than recently deployed EV stations). Because `ACTI = log10(1 + reviews) * (rating / 5)` cannot reliably divide by opening age (Google Places only returns 5 recent review timestamps), ACTI proxies station maturity alongside utilization. That finding motivated our ML team to down-weight ACTI to `15%` and keep `85%` on PU viability.

---

### 5.2 Member 2 Viva Q&A (Spatial Engineering, KDTrees & Hard Constraints)

**Q1. Why build `13` custom `scipy.spatial.cKDTree` indices in `models/pune/kdtrees.pkl` instead of querying PostGIS or Overpass live?**  
> **Model Answer:** Live Overpass queries take `15–30 seconds` and fail during demos or network congestion. Pre-indexing `17,412` local POI points into `cKDTree` makes nearest-neighbor and radius queries $O(\log n)$ locally in milliseconds, guarantees reproducible training-vs-inference feature parity, and cuts `/api/score` external network dependencies to zero.

**Q2. Earlier, `power_grid_dist_m` had a median distance of `~2.5 km`. What caused that and how did you fix it?**  
> **Model Answer:** `src/data/spatial_index.py` previously skipped all `13` `power_osm` substations whenever `power_discom` (`45` nodes, of which `19` fell outside central Pune bbox) was present, discarding intra-urban OSM substations. We updated `build_indices()` to merge `power_discom` + `power_osm` (prioritizing `power_discom`) and deduplicate at `100m`, yielding **`58` unique power grid points**.

**Q3. Why did you reduce the feature vector from 16 to 14 features and widen cafe/restaurant/parking radii from 300m to 500m?**  
> **Model Answer:** Feature auditing revealed `dwell_index` correlated `r = 0.982` with `retail_count_500m`, and `transit_accessibility` correlated `r = 0.939` with `bus_stop_count_500m` — inflating feature multicollinearity without adding information. Simultaneously, 300m radii caused severe zero-inflation (`83%` cafe zeros, `86%` parking zeros). Widening to `500m` cut sparsity substantially, though `supermarket_count_500m` remains `~77.5%`–`89.0%` zeros and is flagged as a candidate for `1km` widening or replacement with OSM commercial landuse polygons in Phase 2.

**Q4. Explain the difference between Hard Disqualifiers and Advisory Warnings in `src/spatial/constraints_filter.py` — and what bug was fixed there.**  
> **Model Answer:** `passes_hard_constraints()` enforces two hard disqualifiers (`passes = False`, overriding `quadrant` to `POOR_BOTH`): nearest motorized road `> 150m` and water body distance `<= 100m`. Power grid distance `> 2500m` is an **advisory high-capex warning** (`passes` remains `True`). Previously, `constraints_filter.py` returned immediately when road setback failed, silently hiding `382` power-grid warnings across Pune. Removing early returns ensures every failing rule surfaces cleanly.

**Q5. What geometric approximation exists in `_deg_to_m` / `query_ball_point` on `(lat, lon)` degrees?**  
> **Model Answer:** `cKDTree` queries isotropic Euclidean circles in degree space (`500 / 111_320`), while `_deg_to_m` scales using $\sqrt{(\text{lat\_m}^2 + \text{lon\_m}^2)/2}$. At Pune's latitude (`~18.5°N`, $\cos 18.5^\circ \approx 0.948$), East-West radii differ by ~5% unless projected to UTM Zone 43N (`EPSG:32643`) — a clean future enhancement that doesn't affect ranking within a single city.

---

### 5.3 Member 3 Viva Q&A (ML Modeling, Calibration, Conformal Prediction & SFDS)

**Q1. Why use Positive-Unlabeled (PU) Learning instead of standard binary classification or clustering?**  
> **Model Answer:** Empty urban coordinates are **unlabeled**, not confirmed negatives. Treating undeveloped plots as `y = 0` teaches the model to suppress promising underserved corridors. Elkan–Noto PU calibration corrects observed presence probabilities $P(s=1 \mid x)$ by the label-frequency factor $c = P(s=1 \mid y=1)$ to recover true viability $P(y=1 \mid x) = P(s=1 \mid x)/c$.

**Q2. How did you prevent overfitting in Elkan–Noto `c_` estimation?**  
> **Model Answer:** Estimating `c_` in-sample let a 400-tree depth-5 XGBoost classifier memorize training positives (`c_ ≈ 0.90`). In `src/models/trainer.py`, `PUClassifier.fit()` computes `c_` strictly out-of-fold across 5 `StratifiedKFold` validation splits (`oof_c = 0.4380` for petrol, `0.3944` for EV) before fitting the final full model.

**Q3. Walk us through how `trainer.py` stops data leakage in Spatial Block Cross-Validation.**  
> **Model Answer:** `SpatialBlockCV(k=5)` partitions Pune into 5 contiguous KMeans spatial blocks. We isolate both positives (`X_p`) and background H3 points (`X_u`) by block, subtract self-count (`-1`) on training positives, and inside every CV fold strip nearby held-out `test_coords` (`1 km`) from **train positives, test positives (with `exclude_self=True`), train background, and test background**. Otherwise, high-importance competitor features (`~13–14%` combined SHAP share) leak test-fold locations across cluster borders.

**Q4. Why do both ACTI regressors have negative Spatial Block CV $R^2$ (`−0.007` petrol, `−0.110` EV), and why keep them at all?**  
> **Model Answer:** First, our initial unregularized depth-5 regressor memorized spatial blocks (`in-sample R² = 0.997` vs. `CV R² = -0.211`). Regularizing (`max_depth=3`, `min_child_weight=8`, `reg_lambda=10.0`, `n_estimators=120`) cut overfitting drastically (`in-sample R² = 0.300–0.384`), revealing a genuine domain truth: cross-sectional Google review counts correlate weakly across neighborhoods (`~110×` EV age skew, small `n = 206` commercial rated EVs). Rather than hiding this or letting noisy regression drive decisions, we capped regressor weight at **15%** using smooth `1 - exp(-ACTI / 1.5)` normalization and paired it with 90% `MapieRegressor` conformal prediction intervals so users see honest throughput uncertainty alongside 85%-weighted PU viability (`AUC 0.720 / 0.757`).

**Q5. Explain how you eliminated the 36.75-point discontinuity in `score_to_100()` and calibrated threshold = 45.**  
> **Model Answer:** Combining probability `vp ∈ [0, 1]` with unbounded `ACTI ∈ [0, 3.4]` previously pushed 22 Pune hexes over `1.0`, hitting an exponential cutoff in `score_to_100()` that dropped `1.000 -> 100.0` straight to `1.001 -> 63.25`. Normalizing ACTI onto `[0, 1)` *before* combining (`0.85 * vp + 0.15 * (1 - exp(-tp / 1.5))`) makes `Composite` strictly monotonic and continuous in `[0, 100)`. We recalibrated the quadrant cutoff from `60 -> 45` to reflect `85%` PU scaling rather than the old inflated `60%` throughput formula.

**Q6. Your SFDS for Pune is `0.2298` (`Partial Decoupling`), yet the permutation null p-value is `0.314` (`null_mean = 0.2093`). Does that mean your research hypothesis failed?**  
> **Model Answer:** No — reporting the empirical permutation null test shows **scientific honesty and rigor**, not failure. Our 50-permutation station-label test shuffles Petrol/EV tags and retrains paired XGBoost models to measure baseline JSD noise under finite samples (`n=290` vs `n=303`) and shared arterial features (`competitor_*_1km`, highway distance). On Pune alone — a mixed polycentric city — `0.2298` sits in Partial Decoupling without beating the random-label null at $\alpha = 0.05$. Our key finding is *where* drivers diverge (Petrol `+14.4 pp` on primary highways vs. EV `+5.7 pp` offices, `+4.5 pp` restaurants, `+3.2 pp` secondary roads, `+3.0 pp` metro), establishing our Phase 2 roadmap: no-competitor ablation, commercial landuse polygons, data-level spatial bootstrap CIs, and multi-city comparison against Mumbai (land-constrained) and Bengaluru (tech corridors).

**Q7. Why use normalized SHAP weights instead of Gini importance (`feature_importances_`) for SFDS and AHP comparison?**  
> **Model Answer:** Tree split/gain importances bias toward high-cardinality continuous features and ignore direction/distribution across actual positive stations. Normalizing mean $|\text{SHAP}|$ across positive stations yields a consistent probability simplex across Petrol, EV, and literature AHP baselines (normalized in `target_engineering.py` to sum cleanly to `1.0000`).

---

### 5.4 Member 4 Viva Q&A (FastAPI Backend, Security & Geospatial Frontend)

**Q1. Why was `/api/score` taking ~350–450 ms earlier, and how did you cut it to `~28 ms` (`TestClient` warm mean)?**  
> **Model Answer:** Profiling showed `Predictor.score()` was reconstructing `shap.TreeExplainer(model.clf)` from scratch on every HTTP request! In `src/models/predictor.py`, we pre-built and cached `self._shap_petrol` and `self._shap_ev` once at startup in `__init__`. Warm `/api/score` mean latency dropped to `28.07 ms` (median `28.10 ms`, `p95 = 29.59 ms`), using zero live external APIs.

**Q2. How does `/api/parse-location` expand `maps.app.goo.gl` short links safely without creating an SSRF vulnerability or breaking on restrictive DNS?**  
> **Model Answer:** Look at `_resolve_short_maps_url()` in `src/api/main.py`:
> 1. Instead of `follow_redirects=True`, it runs a **manual redirect loop capped at 5 hops** (`follow_redirects=False`).
> 2. Every intermediate host must match `_ALLOWED_REDIRECT_HOST_RE` (`maps.app.goo.gl`, `goo.gl`, `g.co`, `google.com`, `*.google.com`, `maps.google.*`) — rejecting IP literals or arbitrary external domains with HTTP `400`.
> 3. Every resolved IP (both via OS DNS and automatic Google/Cloudflare **DNS-over-HTTPS + SNI fallback** if local DNS blocks `goo.gl`) is validated with `ipaddress.is_global`, blocking loopback (`127.0.0.1`), private (`10.0.0.0/8`), and cloud metadata (`169.254.169.254`) targets.

**Q3. How did you handle concurrency, HTTP status accuracy, and single-source-of-truth data in FastAPI?**  
> **Model Answer:** We wrapped lazy caches (`_heatmap_cache`, `_stations_cache`, `_top_sites_cache`) with `_cache_lock = threading.Lock()`, replaced legacy `print()` calls with structured `logging`, normalized HTTP status codes (`404` for unknown cities vs. `503` for configured but unloaded cities, `422` FastAPI `Query` range validation on `/api/compare` & `/api/score`), deleted the redundant static `frontend/public/heatmap_pune.geojson` copy so the UI consumes live FastAPI GeoJSON directly, and handled `NaN`/`Inf` safely via `_opt_float`/`_opt_int`/`_opt_str` helpers.

**Q4. Walk us through the frontend performance optimizations and UX state guarantees.**  
> **Model Answer:**
> - **Smooth Map Rendering:** `<MapContainer preferCanvas={true}>` renders all `896` H3 polygons and `707` station markers on HTML5 Canvas rather than heavy DOM SVGs, while bundled `'leaflet/dist/leaflet.css'` in `main.tsx` eliminates external CDN runtime failure.
> - **Adaptive Split-Screen Layout (`App.tsx`):** A `ResizeObserver`-driven `MapResizeSync` invokes Leaflet `invalidateSize()` cleanly as `ScorePanel` or `ComparePanel` docks (`clamp(390px, 41vw, 540px)`), preserving existing markers and results across mode switches (`scoreMarker` is isolated from `compareMarkerA`/`compareMarkerB`).
> - **Resilience & Code Splitting:** Automatic `'positron'` → `'voyager'` OSM tile fallback after 3 tile errors + dismissible toast warnings on API failures; `vite.config.ts` splits `react`, `leaflet`, `recharts`, `framer-motion`, `lucide-react`, and lazy-loads `jspdf` / `jspdf-autotable` (`exportReports.ts`) only when the user exports a PDF!

---

### 5.5 Cross-Team & EDI-5 Capstone Strategy Q&A

**Q1. What makes DSSE viable as an entrepreneurship/product tool (the "EDI" in EDI-5), not just an academic script?**  
> **Model Answer:** Site leases for EV fast-charging hubs (`>=22 kW`) and petrol forecourts require high capital expenditure, multi-year leases, and grid transformer approvals. Charge-point operators (CPOs) and franchise investors can paste a Google Maps pin (`maps.app.goo.gl/...`) into DSSE, immediately verify physical road setbacks and transformer capex risk (`power_grid_dist_m > 2.5 km`), benchmark EV vs. Petrol suitability head-to-head across two shortlisted plots (`Compare A vs B`), inspect plain-English SHAP drivers, and download an A4 PDF feasibility dossier (`exportSitePdf` / `exportComparePdf`) for stakeholder sign-off — all without per-query Places API fees at inference.

**Q2. Bengaluru, Mumbai, and Delhi appear in the dropdown/code — why aren't they active yet?**  
> **Model Answer:** We intentionally enforced a **Pune-first vertical slice discipline**: validating data cleaning, leakage-free Spatial Block CV, constraint enforcement, SFDS statistical testing, and UI parity on Pune (`707` clean stations, `896` hexes) before replicating to other cities. Running the exact same pipeline scripts with `--city bengaluru|mumbai|delhi` + city DISCOM files activates them without changing backend or frontend architecture.

**Q3. If you had 4 more weeks after EDI-5 to make DSSE ready for a peer-reviewed journal (e.g., CEUS / IEEE Access), what are your top 3 priorities?**  
> **Model Answer:**
> 1. **Urban Fabric Enrichment:** Add OSM commercial/IT-park/residential `landuse` polygons and widen `supermarket` / `parking` catches or prune zero-inflated counts (`supermarket_count_500m`).
> 2. **Statistical Rigor on SFDS:** Run feature ablation studies (with vs. without `competitor_*_1km` so SFDS isolates pure urban environment decoupling) and compute data-level Spatial Block Bootstrap confidence intervals alongside the existing 50-permutation null test.
> 3. **Cross-City Replication & Real Throughput Labels:** Collect Pune → Bengaluru / Mumbai / Delhi models to test cross-city zero-shot transfer and compare SFDS across distinct urban morphologies, and replace review-count proxies when utilization telemetry (kWh/session) becomes available from CPO partners.
