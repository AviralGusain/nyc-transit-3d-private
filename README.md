# NYC Transit Gaps

NYU Machine Learning final project. Question: can ridership at existing subway stations predict demand at places
that don't have a station yet, and where does that break?

We split NYC into 1,402 hexagons (500 m radius), build features for each one (population, jobs, students, land
use, income, bus and rail service, walking network, position in the subway network), train on weekday ridership at
the 424 station complexes, and score the 1,080 hexagons without a station.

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

This rebuilds the walk-area and network features and reruns the models, gap score, robustness checks, external
validation and figures from the committed data. The first run downloads ~450 MB of raw data into `data/raw/`
(OpenStreetMap extract, MTA GTFS, Census blocks / LODES / PLUTO, MTA appendix PDF).

Start with `summary.md`, `gap_summary.md`, `rigor_summary.md` and `external_summary.md` in `data/model/results/`.
Every run is logged in `experiments.csv`.

Grid-size experiment (about 25 min, outputs already committed in `data/grids/`):

```bash
python scripts/run_grid.py 250 500 1000
python scripts/compare_grids.py 250 500 1000
```

## Scripts

| Step | Scripts |
|---|---|
| Grid and base data | `build_data.py`, `build_hexgrid.py`, `gee_ntl.py` (Earth Engine) |
| Hexagon features | `features_*.py` → `data/features/*.csv`, merged by `features_merge.py` |
| Model tables | `build_training_table.py`, `features_catchment.py`, `features_catchment_exact.py`, `features_network.py` |
| Models | `modeling.py` (shared protocol and models), `model_ridership.py` |
| Results | `gap_score.py`, `analysis_rigor.py`, `validate_external.py`, `make_figures.py` |
| Pipeline | `run_experiments.py`, `run_grid.py`, `compare_grids.py` |

Evaluation protocol: target is log(1 + mean weekday entries, 2025); 5-fold GroupKFold by 2020 NTA repeated 3 times,
plus leave-one-borough-out; back-tests on the Second Avenue Subway (2017) and 34 St-Hudson Yards (2015).

Rebuilding the hexagon feature tables from scratch (not needed to reproduce the results):

```bash
python scripts/features_neighborhoods.py
python scripts/features_landuse.py
python scripts/features_destinations.py
python scripts/features_ntl_trend.py --project <earth engine project>
python scripts/features_proposals.py
python scripts/features_walk.py
python scripts/features_rail.py
python scripts/features_bus.py
python scripts/features_acs.py
python scripts/features_ridership.py           # ~15 min, one request per day
python scripts/features_ridership_hourly.py
python scripts/features_students.py
python scripts/features_midtown.py
python scripts/features_merge.py
python scripts/build_training_table.py
```

## Data

- `data/features/`: one table per source, one row per hexagon (`#` comment header with sources and column notes;
  read with `pd.read_csv(path, comment="#")`)
- `data/model/`: training and candidate tables, catchment and network features, `results/`
- `data/ridership/`, `data/students/`, `data/ntl/`: station ridership, school points, night-light rasters
- `data/grids/`: the grid-size experiment
- `data/hexgrid.geojson`, `data/subway-*.geojson`, `data/network.json`, `data/proposals.geojson`: grid, subway and
  planned lines
