# NYC Transit Gaps

NYU Machine Learning final project. Question: can ridership at existing subway stations predict demand at places
that don't have a station yet, and where does that break?

We split NYC into 1,402 hexagons (500 m radius), build features for each one, train on weekday ridership at the 424
station complexes, and score the 1,080 hexagons without a station.

## Main results

All scores are on held-out stations (whole neighborhoods held out, 3 shuffles). Details in `data/model/results/`.

- Area features alone: R² 0.57. Adding network position (routes, transfers, 30-minute reach) gives a direct ridership
  model with R² 0.74 (0.71 on unseen boroughs) and mostly fixes the under-prediction of transfer hubs.
- Service level follows demand, so models that use it fail the back-tests: trained without the Second Avenue Subway
  (2017), the best model predicts it 66% too low.
- Candidates are scored with an access-only model (forest + ridge average with exact walk-area counts):
  R² 0.65, Second Ave back-test -15%, Hudson Yards -25%.
- Candidate sites are out of distribution (AUC 0.97). Plain 90% conformal intervals cover 79% of the most novel
  stations; scaling them by novelty brings that to 92%.
- The top 20 sites are 3.1x more likely than chance to be on a planned line (IBX, Second Ave Phase 2, Utica Ave;
  p = 0.016). We rank the MTA's 2045 candidates differently because we only count new walking access.
- Models on cell features get worse as cells get bigger (forest R² 0.60 / 0.58 / 0.48 at 250 m / 500 m / 1 km);
  models on walking catchments don't.
- Didn't help: gradient boosting, tuning, student counts, night-light trend.

## Reproduce

```bash
python -m venv .venv && .venv/Scripts/activate     # or source .venv/bin/activate
pip install -r requirements.txt
python scripts/run_experiments.py                  # 15-20 min the first time
```

This runs steps 4-6 below from the committed tables and writes everything in `data/model/results/`. The first run
downloads ~450 MB of raw data into `data/raw/` (git-ignored). The grid-size experiment (step 7) is separate.

## Data sources

| Source | Used for |
|---|---|
| MTA Subway Hourly Ridership, data.ny.gov `5wq4-mkjj` (2025), `t69i-h2me` (2017-19) | target: entries per station complex |
| MTA subway GTFS, MTA Subway Stations (`39hk-dx4f`), Subway Entrances (`i9wp-a4ja`) | stations, track network, schedules, entrances |
| MTA bus GTFS (5 boroughs + MTA Bus), LIRR / Metro-North GTFS, PATH GTFS | bus and other rail service |
| 2020 Census blocks (TIGER POP20), LODES8 WAC 2021 | residents and jobs |
| ACS 2020-2024 5-year tract summary files | income, rent, poverty, cars, commuting |
| NCES CCD 2023-24, PSS 2021-22, IPEDS fall 2023 | school and college enrollment |
| PLUTO / MapPLUTO 26v2, NYC Facilities Database, 2020 NTAs, borough shorelines (NYC Open Data) | land use, floor area, destinations, neighborhoods, grid boundary |
| VIIRS night lights (Google Earth Engine, annual V2.1 / V2.2) | night light 2025 and 2014-2025 trend |
| OpenStreetMap NYC extract (BBBike) | walking network, planned line alignments, locating MTA projects |
| MTA 20-Year Needs Assessment, Appendix 06 (PDF) | external check against the MTA's 2045 forecasts |

## Pipeline

Steps 1-3 build the tables that are committed in `data/` (re-running them needs the downloads and, for night light,
an Earth Engine login). Steps 4-6 are what `run_experiments.py` runs.

**1. Base data**
- `build_data.py`: subway lines and stations from GTFS and data.ny.gov, plus `data/network.json` (scheduled
  station-to-station times along the track).
- `build_hexgrid.py`: pointy-top hexagons, 500 m circumradius, laid out in UTM 18N so every cell is the same size,
  clipped to the shoreline; cells that are 90%+ water are dropped. Each subway station goes to exactly one cell.
- `gee_ntl.py`: VIIRS radiance per hexagon (land part only), added to `data/hexgrid.geojson`.

**2. Hexagon features** (`features_*.py` → `data/features/<name>.csv`, one row per hexagon)
- People and jobs (`demographics`): Census blocks and LODES; blocks crossing hexagon edges are split by area.
- ACS (`acs`): tract counts are spread to blocks by population or housing units, then summed per hexagon; medians
  are averaged, weighted by households.
- Land use (`landuse`): PLUTO lots by centroid; large lots (parks, airports, cemeteries, yards) split by area.
- Destinations, students, bus, other rail, night-light trend, neighborhoods (NTA), planned lines (`proposals`,
  validation only, not a model input).
- Walking (`walk`): OpenStreetMap walk network (OSMnx walk filter); walking distance to the nearest entrance,
  reachable area within 800 m. Saves the graph to `data/raw/walk_graph.npz` for later steps.
- Midtown (`midtown`): door-to-door subway time to Midtown and Lower Manhattan (walk + 5 min wait + scheduled ride).
- `features_merge.py` joins everything into `hex_features.csv`.

**3. Target and model tables**
- `features_ridership.py`: hourly entries summed per complex per day, averaged over 2025 weekdays (federal holidays
  dropped) and the same for 2019. `features_ridership_hourly.py`: mean entries per clock hour over the last 6 months.
- `build_training_table.py`: training rows = 424 station complexes with the features of their hexagon; candidate
  rows = 1,080 hexagons with no station. Columns that measure distance to the existing subway are dropped (≈0 for
  every station, large for every candidate) and replaced by competition columns (stations within 1 km, nearest
  station). Staten Island Railway is left out (fares at only 2 stations).

**4. Station-level features** (for both stations and candidates)
- `features_catchment.py`: the 800 m walking catchment of each point; hexagon values carried over by area overlap.
- `features_catchment_exact.py`: the same catchments counted exactly from Census blocks, LODES and PLUTO lots.
- `features_network.py`: routes, transfers, trains per hour, complexes and jobs reachable in a 30-minute ride.
  Candidates get assumed service (one route, typical frequency).

**5. Models** (`modeling.py` has the shared protocol, `model_ridership.py` runs the experiments)
- Target log(1 + mean weekday entries 2025). Evaluation: 5-fold GroupKFold by NTA repeated 3 times, and
  leave-one-borough-out. Back-tests: Second Avenue Subway (2017) and 34 St-Hudson Yards (2015) held out and
  predicted as if new. Every run is logged to `experiments.csv`.
- Experiments, one change at a time: mean, people, floor area, ridge, random forest, boosting, walk-area features,
  network features, a 10-term direct ridership model, access-only models, exact walk counts, closures, ablation.
- The scoring model for candidates is the best one without service features (`avg_access_exact`).

**6. Results**
- `gap_score.py`: need (people beyond an easy walk, night and day), opportunity (new riders per candidate and time
  window) and 10 stations picked one at a time.
- `analysis_rigor.py`: distribution shift, conformal intervals, Moran's I, learning curve, partial dependence,
  ranking and need-map robustness, equity.
- `validate_external.py`: top sites vs the planned lines (random draws), and our scores for the MTA's 2045 projects.
- `make_figures.py`: the report figures.

**7. Grid-size experiment** (about 25 min; results committed in `data/grids/`)

```bash
python scripts/run_grid.py 250 500 1000      # steps 1-6 again on 250 m, 500 m and 1 km grids
python scripts/compare_grids.py 250 500 1000 # grid_summary.md and fig_grid_size
```

## What feeds the report

| Report | File in `data/model/results/` |
|---|---|
| Model ladder, hub bias, back-tests | `fig_model_ladder`, `fig_hub_bias`, `fig_backtests`, `summary.md` |
| Distribution shift and intervals | `fig_shift`, `rigor_summary.md` |
| Need and opportunity maps, picks | `fig_need_maps`, `fig_opportunity_map`, `gap_summary.md` |
| Planned lines and MTA comparison | `external_summary.md` |
| Cell size | `fig_grid_size`, `grid_summary.md` |

Rebuilding the feature tables from scratch (not needed to reproduce the results):

```bash
python scripts/build_data.py
python scripts/build_hexgrid.py
python scripts/gee_ntl.py --project <earth engine project>
python scripts/features_neighborhoods.py
python scripts/features_landuse.py
python scripts/features_destinations.py
python scripts/features_ntl_trend.py --project <earth engine project>
python scripts/features_proposals.py
python scripts/features_walk.py
python scripts/features_rail.py
python scripts/features_bus.py
python scripts/features_acs.py
python scripts/features_demographics.py
python scripts/features_ridership.py           # ~15 min, one request per day
python scripts/features_ridership_hourly.py
python scripts/features_students.py
python scripts/features_midtown.py
python scripts/features_merge.py
python scripts/build_training_table.py
```
