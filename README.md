# NYC Transit Gaps

**Can ridership at existing subway stations tell us where new stations would be used, and where does that break down?**

NYU Machine Learning final project. We describe every part of New York City (1,402 hexagons, 500 m radius) by who lives, works and studies there, its land use, bus and rail service, walking network and position in the subway network; learn weekday ridership at the 424 existing station complexes; and use that model to score 1,080 places without a station, at night and in the weekday daytime. The repo also contains the interactive 3D map used to explore the data and the results.

## Results at a glance

All numbers are on stations the model never saw (whole neighborhoods held out, averaged over 3 shuffles), from `data/model/results/`.

| Finding | Evidence |
|---|---|
| Area features alone reach R² 0.57; adding **where a station sits in the network** lifts a 10-term direct ridership model to **0.74** (0.71 on unseen boroughs) and removes most of the under-prediction of transfer hubs | `summary.md`, `fig_model_ladder`, `fig_hub_bias` |
| But **service level** (routes, trains/hour) **follows demand** and is unknown for a new station: models that use it miss the Second Avenue Subway back-test by about 65% | `backtests.csv`, `fig_backtests` |
| Candidates are scored with an access-only model (forest + ridge average) that also counts people, jobs and floor area within an 800 m walk exactly from Census blocks and tax lots: R² 0.65 (0.55 on unseen boroughs), Second Avenue Subway −15%, Hudson Yards −25% | `summary.md`, `backtests.csv` |
| Candidate sites are **unlike** training stations (a classifier tells them apart with AUC 0.97); error grows with novelty; plain 90% intervals cover only 79% of the most novel stations, **novelty-scaled conformal intervals** cover 92% | `rigor_summary.md`, `fig_shift` |
| AM-peak ridership is much harder to predict (R² 0.38) than PM peak (0.77) | `gap_summary.md`, `fig_time_windows` |
| The top sites match known transit deserts (Marine Park, Co-op City, Corona, East Elmhurst, Starrett City, the Utica Ave corridor), and the top 20 are **3.1× more likely than chance to lie on a planned line** (Interborough Express, Second Ave Phase 2, Utica Ave; p = 0.016) | `gap_summary.md`, `external_summary.md` |
| Against the MTA's own 2045 forecasts our scores rank projects differently: we only value *new walking access*, the MTA's network model also values new connections and time savings (e.g. the 125th St crosstown extension) | `external_summary.md`, `published/mta_2045_projects.csv` |
| Ridership-maximizing sites are somewhat better off (median income $72k, 21% poverty) than the highest-need ones ($66k, 25%) | `rigor_equity.csv` |
| Things that did not help: gradient boosting, tuning, student counts, night-light trends, 800 m walk-area features for the forest (smoothed or exact) | `experiments.csv`, `ablation.csv` |

## Reproduce the main experiments

```bash
python -m venv .venv && .venv/Scripts/activate      # Windows; source .venv/bin/activate elsewhere
pip install -r requirements.txt
python scripts/run_experiments.py                   # about 15-20 minutes the first time
```

This rebuilds the walk-area (smoothed and exact) and network features, runs every model experiment, the gap score, the rigor checks, the external checks and the figures from the data committed in the repo (it downloads the NYC OpenStreetMap extract ~150 MB, the MTA GTFS, the Census blocks / LODES / PLUTO ~250 MB and the MTA appendix PDF ~48 MB once). Outputs land in `data/model/results/`: start with `summary.md` (models, back-tests, ablation, failure analysis), `gap_summary.md` (gap score, time windows, station picks), `rigor_summary.md` (distribution shift, intervals, robustness, equity) and `external_summary.md` (planned lines, MTA forecasts). The hexagon-size experiment is separate (`run_grid.py` + `compare_grids.py`, below; about an hour). `experiments.csv` logs every experiment with the commit it ran on. Rebuilding the per-hexagon feature tables themselves from raw sources is described under [Per-hexagon features](#per-hexagon-features).

## Run the map

The page loads local files with `fetch`, so it has to be served over HTTP (opening `index.html` from disk won't work):

```bash
python -m http.server 8000
```

Then open http://localhost:8000. No API keys are needed. **View** switches between the 3D city, night lights, the hex grid, station and walk distance, people, ridership by hour, **Transit gaps** (need at night / by day, and the new riders a station would add per time window, with the stations picked one at a time; a 250 m / 500 m / 1 km switch to see the results on each cell size from the hexagon-size experiment, and optional overlays of the planned lines and the MTA's 2045 expansion candidates, whose popups put the MTA's forecast next to our scores) and **Model error** (each station's held-out prediction against its real ridership).

## Stack

| Piece | What |
|---|---|
| Rendering | [MapLibre GL JS](https://maplibre.org/) 4.7.1 (WebGL, open source) |
| Basemap + 3D buildings | [OpenFreeMap](https://openfreemap.org/) "dark" style, OpenStreetMap building heights |
| Subway lines | MTA static GTFS `shapes.txt` + `routes.txt` (official colors) |
| Stations | MTA Subway Stations, data.ny.gov (`39hk-dx4f`) |

## Live trains

`realtime.js` pulls the 8 MTA GTFS-realtime feeds straight from the browser every 30 seconds (they're free, keyless and CORS-enabled) and decodes the protobuf with a small built-in reader.

The feeds don't include GPS. They give each train's upcoming stops and predicted arrival times. Each train is placed between its previous and next station by time, along the real track geometry in `data/network.json`, and animated smoothly between refreshes. Positions are estimates: a train held between stations will keep moving on the map until the next feed update corrects it.

## Hex grid and night-time light

The map opens on the live city with the question, then tells the story in seven chapters (the strip along the top): **1 The city, live**, **2 Where people are** (3D columns), **3 Who is far** (walking distance along streets to the nearest entrance, from `data/features/walk.csv`, or straight-line distance to the nearest station), **4 Ridership** by hour, **5 Transit need**, **6 Where to build** and **7 Where it breaks** (model error), plus the input data **Night lights** and **Hex grid** under *Map*. Each chapter has its own camera, colour and callouts on the map; the card on the left explains it, and *How this is made* holds the method and sources. **Play the tour** (or Space) flies through all seven chapters by itself in about 90 seconds, for screen recording; ← → step chapters, **H** hides everything but the map, and each chapter has its own link (for example `#build`). *Map* holds the 3D and callout switches, line toggles, layers and fly-to presets.

- **People**: hexagons colored by people per km² of land, with a switch between **Residents** (2020 Census blocks), **Workers** (LODES jobs), **Students** (`data/features/students.csv`; zoom in to see each school: white dots for schools, rings for colleges) and **Daytime**, the weekday daytime population `Pop_day = W + S + a·R` from the proposal, with a slider for `a` (the share of residents assumed to stay near home, an assumption, default 0.5). All four share one color scale so they can be compared.
- **Ridership by hour**: a circle at each station complex whose area is its mean entries in the selected clock hour over the last 6 months (`data/ridership/hourly_web.json`). Switch weekday / Saturday / Sunday, drag the hour slider, click a bar in the citywide chart, or press **Play** to step through the day. Hover a station for its 24-hour profile. Ridership is drawn at stations rather than on hexagons because that is where it is counted (only 322 of the 1,402 hexagons have a station).

**Hex grid** (`scripts/build_hexgrid.py`): 1,402 pointy-top hexagons with a 500 m circumradius (0.65 km² each), laid out in UTM 18N so all cells are the same true size. Cells are cut to the shoreline (NYC's shoreline-clipped borough boundaries) and cells that are 90%+ water are dropped, so the grid traces the five boroughs. Each records its borough, land area, the subway stations inside it (each station counted in exactly one cell) and the distance from its center to the nearest station. 322 hexagons contain a station; 1,080 don't. With ~464 m satellite pixels, each cell covers about 4 pixels, so neighbouring cells' night-light values are partly shared.

**Night-time light** (`scripts/gee_ntl.py`, Google Earth Engine project `ml-ntl-dataset`):

- Satellite: VIIRS Day/Night Band, ~464 m pixels, radiance in nW/cm²/sr
- Main: annual composite V2.2, latest year (2025), band `average_masked`
- Cross-check: median of the latest 12 monthly composites (Sep 2025 – Aug 2026); correlates 0.97 with the annual values

Per hexagon (land part only): mean, median and max radiance; sum of lights (radiance summed over pixels, weighted by the share of each pixel inside the hexagon); pixel count; lit pixels (> 1); bright pixels (> 50).

Outputs in `data/ntl/`:

- `hex_ntl.csv`: one row per hexagon with all the values above
- `viirs_annual_2025_nyc.tif`, `viirs_recent12_nyc.tif`: GeoTIFF rasters for use in QGIS or Python
- `ntl_web.png` + `ntl_web.json`: colored image for the website

To rerun: `earthengine authenticate` once, then `python scripts/gee_ntl.py --project ml-ntl-dataset`.

## Per-hexagon features

Each `scripts/features_*.py` writes one table to `data/features/`, one row per hexagon, keyed by `hex_id`. Every file starts with `#` comment lines listing its sources (with links), what each column means, and caveats. Read them with:

```python
pd.read_csv("data/features/hex_features.csv", comment="#")
```

| Table | Script | What it has | Sources |
|---|---|---|---|
| `neighborhoods.csv` | `features_neighborhoods.py` | 2020 NTA and CDTA of each hexagon, flag for non-residential NTAs (parks, airports, cemeteries) | NYC DCP NTAs |
| `landuse.csv` | `features_landuse.py` | Share of land by use, including land nobody lives on (parks, cemeteries, airports, rail yards); housing units; residential, office, retail and industrial floor area; built density | PLUTO 26v2 + MapPLUTO outlines for large lots |
| `destinations.csv` | `features_destinations.py` | Hospitals, clinics, colleges, museums, libraries, courthouses, government offices, ferry landings, shopping centers, major stadiums and arenas; distance to nearest hospital and college | NYC Facilities Database, PLUTO |
| `ntl_trend.csv` | `features_ntl_trend.py` | Mean night light for every year 2014–2025, change and growth per year | VIIRS annual V2.1 + V2.2 (Earth Engine) |
| `walk.csv` | `features_walk.py` | Walking distance along streets to the nearest subway entrance, detour ratio, area and stations reachable in an 800 m walk, intersection density | OpenStreetMap (BBBike extract), MTA subway entrances |
| `demographics.csv` | `features_demographics.py` | Population (2020 Census blocks) and jobs (LODES 2021), totals and per km² | Census 2020, LEHD LODES8 |
| `rail.csv` | `features_rail.py` | Walking distance to LIRR, Metro-North and PATH, nearest station and its weekday trains, stations within an 800 m walk, walk to any rail including the subway | MTA LIRR + Metro-North GTFS, PATH GTFS, OSM walking network |
| `bus.csv` | `features_bus.py` | Bus stops, routes (local, SBS, express) and weekday and 7-10 am buses per hexagon; distance to nearest stop | MTA bus GTFS (5 boroughs + MTA Bus) |
| `acs.csv` | `features_acs.py` | Income, rent, poverty, unemployment, car-free households, renters, age, how people commute and commute length (tracts spread to hexagons via 2020 block population and housing) | ACS 2020-2024 5-year summary files, 2020 Census blocks |
| `ridership.csv` | `features_ridership.py` | Weekday, Saturday and Sunday subway entries (2025) and the 2019 weekday baseline, summed per hexagon. **The model's target, not an input.** Per-station values are in `data/ridership/station_complexes.csv` | MTA Subway Hourly Ridership (data.ny.gov) |
| `students.csv` | `features_students.py` | Students enrolled in public/charter K-12 (CCD 2023-24), private K-12 (PSS 2021-22) and college (IPEDS fall 2023, excluding online-only) per hexagon, school and campus counts, students per km². Counted where the school is. Every school with its enrollment: `data/students/schools.csv` | NCES CCD, PSS, IPEDS |
| `midtown.csv` | `features_midtown.py` | Door-to-door subway time to Midtown (Times Sq / Grand Central) and Lower Manhattan (Fulton St): walk + wait + scheduled ride with transfers; straight-line distance to each. Ride time per station complex in `data/ridership/station_travel_time.csv` | MTA subway GTFS (`data/network.json`), Staten Island Ferry, OSM walking network |
| `proposals.csv` | `features_proposals.py` | Distance to the Interborough Express, Second Avenue Subway Phase 2 and Utica Avenue alignments. **For validation only, not a model input** | OpenStreetMap; line geometry in `data/proposals.geojson` |
| `hex_features.csv` | `features_merge.py` | All of the above plus the base grid columns (163 columns) | All of the above |

Rebuild everything (raw downloads go to `data/raw/`, which is git-ignored, about 350 MB):

```bash
pip install geopandas osmium scipy earthengine-api
curl -o data/raw/NewYork.osm.pbf https://download.bbbike.org/osm/bbbike/NewYork/NewYork.osm.pbf
python scripts/features_neighborhoods.py
python scripts/features_landuse.py        # before destinations (downloads PLUTO)
python scripts/features_destinations.py
python scripts/features_ntl_trend.py --project ml-ntl-dataset
python scripts/features_proposals.py
python scripts/features_walk.py           # ~2 minutes
python scripts/features_rail.py           # after walk (reuses its network)
python scripts/features_bus.py
python scripts/features_acs.py
python scripts/features_ridership.py      # ~15 minutes the first time (one request per day)
python scripts/features_ridership_hourly.py  # last 6 months by hour of day, ~2 minutes (not a feature table)
python scripts/features_students.py
python scripts/features_midtown.py        # after walk and ridership
python scripts/features_merge.py
```

Teammates adding a dataset: write `scripts/features_<name>.py` that calls `write_features()` from `scripts/features_common.py` (it enforces the header and a description for every column), then rerun `features_merge.py`.

## Model tables

`python scripts/build_training_table.py` (after the feature scripts) writes `data/model/`:

| File | Rows | What |
|---|---|---|
| `training.csv` | 424 subway station complexes | Target `weekday_riders` (train on `log_weekday_riders`), the features of the station's hexagon, and competition columns (other stations within 1 km, nearest other station) |
| `candidates.csv` | 1,080 hexagons with no station | The same features for a new station at the hexagon center, plus `uncovered_share_any_rail`: share of its 800 m walk area not already near the subway, LIRR, Metro-North or PATH |
| `feature_columns.csv` | one per column | Role of every column (`feature`, `target`, `group`, `info`, `ranking`, `excluded`) and why. Use the `feature` rows as model inputs |

Columns measuring distance to the existing subway are excluded: they are about zero for every station and large for every candidate, so they can't be learned from. Neighborhood (`nta2020`) is the grouping for holdout cross-validation. Staten Island has no training stations (the Railway collects fares at only 2 stations), so predictions there are extrapolation.

```python
import pandas as pd
cols = pd.read_csv("data/model/feature_columns.csv")
features = cols[cols.role == "feature"].column.tolist()
train = pd.read_csv("data/model/training.csv", comment="#")
X, y, groups = train[features], train.log_weekday_riders, train.nta2020
```

## Ridership model

All modelling goes through `scripts/modeling.py`, the shared library (data loading, the evaluation protocol, model builders, ablation, failure analysis, back-tests, candidate scoring), so scripts and notebooks score models the same way.

**Protocol (every experiment):** target log(1 + mean weekday entries, 2025) per station complex; whole neighborhoods held out (5-fold by 2020 NTA, repeated over 3 shuffles and averaged, `r2_log_sd` = spread) and whole boroughs held out; linear models log-transform features first; every run is appended to `data/model/results/experiments.csv`.

Feature builders (run after the feature scripts above and `build_training_table.py`):

- `python scripts/features_catchment.py` (after `features_walk.py`, which leaves the walking network in `data/raw/walk_graph.npz`): what is within an 800 m walk of each station and candidate (`ws_*`): hexagon counts carried over by land share, rates averaged by overlap, students counted exactly from school points.
- `python scripts/features_catchment_exact.py`: the same 800 m walking catchments, but residents and jobs counted from 2020 Census blocks and LODES (each block split by its area inside) and floor area and housing from every PLUTO tax lot inside (`ex_*`; downloads ~250 MB once).
- `python scripts/features_network.py`: where each station sits in the subway network (`net_*`): routes, transfer, weekday peak and daily trains (MTA GTFS), station complexes and jobs reachable within a 30-minute ride. Candidates get assumed service in two scenarios: `local` (one route, typical frequency; default) and `extend` (the nearest station's routes and frequency).

`python scripts/model_ridership.py [--ablation]` (needs `pip install scikit-learn tabulate`) runs every experiment and writes `data/model/results/`:

| File | What |
|---|---|
| `summary.md` | All results on one page |
| `experiments.csv` | Running log of every experiment (date, commit, metrics), the record of what changed at each step |
| `cv_metrics.csv` | This run's metrics per model and holdout scheme |
| `backtests.csv` | Second Avenue Subway (2017) and 34 St-Hudson Yards (2015) held out and predicted as if new, per model |
| `failure_analysis.csv` | Bias by station size, lines served, borough and closure; worst misses |
| `oof_predictions.csv`, `importance.csv`, `ablation.csv` | Held-out predictions, permutation importance, feature-group ablation |
| `candidate_predictions.csv` | Every hexagon without a station: predicted riders (10-90% spread across trees), new riders, eligibility, rank |

Experiments, each adding one thing: baselines (mean, people, ridge), Random Forest, 800 m walk area, the proposal's floor-area baseline, gradient boosting, network features, a direct ridership model (the standard log-linear form from transport planning, 10 terms), access-only network features, and closures (the 11 Rockaway stations open < 300 days in 2025).

**Two models, on purpose.** Service level (routes, trains/hour, transfer) explains existing ridership best (direct ridership model, held-out R² about 0.74), but it follows demand and is unknown for a new station, and models that use it under-predict the Second Avenue Subway by about 65%. Candidates are therefore scored with `avg_access_exact`: the average of a Random Forest and a ridge model on hexagon features, where the station sits in the network (what can be reached in 30 minutes) and exact counts of residents, jobs and floor area within an 800 m walk, without service level. The average beats either alone, and the exact counts improve every held-out measure and both back-tests. `scripts/model_ridership_gbm.py` compares boosting with the forest in detail (hub vs non-hub bias).

### External checks and the hexagon-size experiment

- `python scripts/validate_external.py`: (A) are our top sites, picks and highest-need cells closer than chance to the planned Interborough Express, Second Avenue Subway Phase 2 and Utica Avenue alignments (20,000 random draws)? (B) the MTA 2025-2044 20-Year Needs Assessment, Comparative Evaluation: every 2045 project metric is parsed from the PDF (`data/model/published/mta_2045_projects.csv`, with page numbers), each NYC project that adds stations is located in OpenStreetMap, and our need and opportunity scores for its area are compared with the MTA's forecasts. Writes `external_*.csv` and `external_summary.md`.
- `python scripts/run_grid.py 250 500 1000`, then `python scripts/compare_grids.py 250 500 1000`: the whole pipeline rebuilt on hexagons of each radius (`NYC_GRID=r250` etc. sends every grid-dependent script to `data/grids/r250/`; night light is computed locally from the VIIRS image, and the 500 m grid is rebuilt the same way as a control). Compares accuracy, where the top sites land, the need map and predicted riders across sizes (`grid_comparison.csv`, `grid_agreement.csv`, `grid_summary.md`, `fig_grid_size`). Rebuilding the three grids takes about 25 minutes (longer the first time, for the raw downloads); their outputs are committed in `data/grids/` (see `data/grids/README.md`). Finding: models built on cell features get worse as cells get coarser (Random Forest R² 0.60 at 250 m, 0.58 at 500 m, 0.48 at 1 km), while models built on each station's own 800 m walk area barely change (direct ridership model 0.74-0.75 on every size); the 250 m and 500 m results agree well, the 1 km grid does not.

### Gap score, rigor checks, map data and figures

- `python scripts/gap_score.py`: the **Transit Gap Score** from the proposal. *Need* (every hexagon): people beyond a comfortable walk to a subway entrance (0 within 400 m, full weight from 1,200 m), at night (residents) and by day (workers + students + a × residents, a = 0.5), per km². *Opportunity* (candidates): the scoring model retrained on weekday time-window targets from the hourly data (AM peak, midday, PM peak, night, day) and the 2025 daily target; new riders = predicted × share of the 800 m walk area not already near rail. Then stations are **picked one at a time**: each pick counts its walk area as served and becomes competition for its neighbours, who are re-predicted. Writes `gap_hexes.csv`, `gap_picks.csv`, `gap_summary.md`.
- `python scripts/analysis_rigor.py`: how far the scoring model can be trusted. Distribution shift (adversarial validation; novelty = distance to similar training stations; error vs novelty; out-of-range flag), split-conformal 90% intervals checked on unseen neighborhoods (plain and novelty-scaled), Moran's I of held-out errors, learning curve, partial dependence, stability of the top 20 sites (model, 2019 vs 2025 target, coverage definition, cautious lower-bound ranking) and of the need map (a, walk thresholds, straight-line distance), and an equity comparison. Writes `rigor_*.csv`, `rigor_summary.md`, and adds novelty, out-of-range and 90% intervals to `candidate_predictions.csv`.
- `python scripts/export_web.py`: `gap_web.json` for the map's Transit need, Where to build and Model error views.
- `python scripts/make_figures.py`: report figures in `data/model/results/figures/` (PNG + PDF), drawn only from the results files.

## Files

- `index.html`, `style.css`, `app.js`: the frontend (page shell, styles, map setup and network)
- `ui.js`: shared colour ramps, chapter-card builders and the map's single hover popup
- `story.js`: the opening, chapters, cameras, callouts and the tour
- `realtime.js`: live train feed parsing, positioning and animation
- `views.js`: view switching and the 3D city / people / distance / night lights / hex grid layers and cards
- `ridership.js`: the ridership-by-hour view and its controls
- `scripts/features_catchment.py`: 800 m walking-catchment features for stations and candidates (`data/model/catchment_*.csv`)
- `scripts/features_network.py`: subway network position and service per station, assumed service for candidates (`data/model/network_*.csv`)
- `scripts/modeling.py`: shared modelling library (protocol, models, analyses)
- `scripts/model_ridership.py`: runs every experiment, back-tests, scores candidates (`data/model/results/`)
- `scripts/model_ridership_gbm.py`: gradient boosting vs Random Forest, hub vs non-hub
- `scripts/gap_score.py`, `scripts/analysis_rigor.py`, `scripts/export_web.py`, `scripts/make_figures.py`: gap score, rigor checks, map data, figures
- `scripts/run_experiments.py`: runs all of the above in order
- `gaps.js`: the Transit need, Where to build and Model error map views
- `data/ridership/station_hourly.csv`: entries per station complex per hour (weekday / Saturday / Sunday), last 6 months; `hourly_web.json` is the same for the map
- `scripts/build_hexgrid.py`, `scripts/gee_ntl.py`: hexagon grid and Earth Engine night-light statistics
- `data/hexgrid.geojson` (with night-light values), `data/hexgrid_land.geojson` (land-clipped, for statistics)
- `data/network.json`: station-to-station track segments + scheduled travel times
- `data/subway-lines.geojson`: one MultiLineString per route
- `data/subway-stations.geojson`: 496 stations with routes, borough, ADA status
- `scripts/build_data.py`: regenerates both GeoJSON files from the MTA sources

## Refresh the data

```bash
python scripts/build_data.py
```

## Features

- Live trains: hover a dot for its route, destination and next stop
- Toggle individual lines with the colored route bullets
- Hover a line for its name; click a station for its routes and accessibility
- 3D buildings and station layers can be switched on and off
- Camera presets (Midtown, Lower Manhattan, Brooklyn, Queens/LIC, Bronx) and auto-rotate
- Right-click and drag (or Ctrl + drag) to tilt and rotate the view

## Adding analysis layers later

Add a GeoJSON source and a `fill-extrusion` or `fill` layer in `app.js` for things like census-tract density or the High/Medium/Low classification. Extruding polygons by population density works well in 3D.
