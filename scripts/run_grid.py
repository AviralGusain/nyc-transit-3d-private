"""Rebuilds the grid-dependent part of the pipeline for other hexagon sizes into data/grids/r<size>/.

features_ntl_trend.py (needs Earth Engine) and features_ridership.py are skipped for every size.
Files that are shared between grids are restored from git afterwards.

usage: python scripts/run_grid.py 250 500 1000 [--from <script> to resume]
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
         "model_ridership.py", "gap_score.py"]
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
