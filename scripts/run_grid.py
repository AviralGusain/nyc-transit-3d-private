"""Hexagon-size experiment: rebuild the whole pipeline on another grid.

For each size (circumradius in meters, e.g. 250, 500, 1000) this runs, with NYC_GRID=r<size>, every
step that depends on the grid, writing to data/grids/r<size>/ (hexgrid, features/, model/):

  build_hexgrid (night light computed locally from the VIIRS GeoTIFF), the per-hexagon feature
  scripts, features_merge, build_training_table, the 800 m walk-area and exact counts (their
  candidates are the grid's cells), the network features, model_ridership, gap_score and
  export_web (the map's Transit gaps view can switch to this grid size).

Skipped on every size, so all sizes are built the same way: features_ntl_trend.py (needs a Google
Earth Engine login; the ablation shows the trend adds nothing) and features_ridership.py (per-hexagon
ridership is not a model input). r500 is the control: the same 1,402 cells as the main grid, rebuilt
through this pipeline, so differences between sizes are not differences in how they were built.

A few feature scripts also rewrite grid-independent files (data/proposals.geojson, the student
points, station travel times, data/features/walk.csv); those are restored from git afterwards, so
the main grid's committed data never changes.

Usage:   python scripts/run_grid.py 250 500 1000   [--from model_ridership.py  to resume at a step]
Then:    python scripts/compare_grids.py 250 500 1000
"""

import os
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
STEPS = ["build_hexgrid.py", "features_neighborhoods.py", "features_landuse.py", "features_destinations.py",
         "features_proposals.py", "features_walk.py", "features_rail.py", "features_bus.py", "features_acs.py",
         "features_demographics.py", "features_students.py", "features_midtown.py", "features_merge.py",
         "build_training_table.py", "features_catchment.py", "features_network.py", "features_catchment_exact.py",
         "model_ridership.py", "gap_score.py", "export_web.py"]
SHARED = ["data/proposals.geojson", "data/students", "data/ridership/station_travel_time.csv",
          "data/features/walk.csv"]


def main():
    args = sys.argv[1:]
    start = None
    if "--from" in args:   # resume: skip the steps before this one (on every size given)
        i = args.index("--from")
        start, args = args[i + 1], args[:i] + args[i + 2:]
    sizes = args or ["250", "500", "1000"]
    for size in sizes:
        grid = f"r{int(size)}"
        env = os.environ | {"NYC_GRID": grid, "PYTHONUNBUFFERED": "1"}
        print(f"\n######## grid {grid}", flush=True)
        t0 = time.time()
        try:
            for step in (STEPS[STEPS.index(start):] if start else STEPS):
                t = time.time()
                print(f"=== {grid} {step}", flush=True)
                subprocess.run([sys.executable, str(HERE / step)], check=True, cwd=ROOT, env=env)
                print(f"=== {grid} {step}: {time.time() - t:.0f} s", flush=True)
        finally:
            subprocess.run(["git", "checkout", "--", *SHARED], cwd=ROOT, check=False)
        print(f"######## grid {grid} done in {(time.time() - t0) / 60:.1f} min", flush=True)


if __name__ == "__main__":
    main()
