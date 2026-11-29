# Hexagon-size experiment: per-grid outputs

The whole pipeline rebuilt on hexagons of three sizes (circumradius), so the results can be compared across cell sizes. The cross-size comparison is in `data/model/results/grid_summary.md` (plus `grid_comparison.csv`, `grid_agreement.csv`, `figures/fig_grid_size`).

| Folder | Hexagon radius | Cells | Candidate cells (eligible) |
|---|---|---|---|
| `r250/` | 250 m | 5,281 | 4,847 (2,730) |
| `r500/` | 500 m (control: the main grid's cells, rebuilt the same way) | 1,402 | 1,080 (545) |
| `r1000/` | 1 km | 383 | 231 (106) |

Each folder has the same layout as the main grid: `hexgrid.geojson`, `features/` (one table per source, plus `hex_features.csv`), `model/` (training and candidate tables, walk-area and network features) and `model/results/` (model metrics, back-tests, candidate scores, gap score). These are committed so they can be inspected without rerunning, and `model/results/gap_web.json` feeds the 250 m / 1 km switch in the map's Transit gaps view.

## Rebuilding them takes a while

```bash
python scripts/run_grid.py 250 500 1000      # about 25 minutes on a laptop; longer the first time
python scripts/compare_grids.py 250 500 1000 # a few seconds
```

Measured on a laptop: about 10 minutes for the 500 m grid, 4 minutes for 1 km and 11 minutes for 250 m (the finest grid has ~4x the cells, so the walking-distance, catchment and gap-score steps take longest). The first run also downloads the raw sources into `data/raw/` (OpenStreetMap extract, GTFS feeds, Census blocks, PLUTO, ACS and others, several hundred MB). A run that stops part-way can be resumed at a step, e.g. `python scripts/run_grid.py 250 --from model_ridership.py`.

## Differences from the main grid

- Night light is computed locally from `data/ntl/viirs_annual_2025_nyc.tif` (correlation 0.96 to 1.00 with the Earth Engine values on the 500 m grid). The night-light trend (2014-2025) needs a Google Earth Engine login, so it is left out on every size; the ablation shows it adds nothing.
- Per-hexagon ridership is not rebuilt (it is not a model input).
- Rail and bus timetables are read for the nearest normal Wednesday inside each feed's current calendar.

That is why the r500 numbers differ slightly from the main grid's (for example the scoring model's held-out R² is 0.643 here vs 0.647 on the main grid).
