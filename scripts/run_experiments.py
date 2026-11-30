"""Runs the main pipeline end to end: walk network, catchments, network features, models,
gap score, robustness checks, external validation and figures (~10-15 min).

The grid-size experiment is separate (run_grid.py, then compare_grids.py).

usage: python scripts/run_experiments.py [--skip-features] [--no-ablation]
"""

import argparse
import subprocess
import sys
import time
from pathlib import Path

from features_common import RAW, fetch

HERE = Path(__file__).resolve().parent
PBF_URL = "https://download.bbbike.org/osm/bbbike/NewYork/NewYork.osm.pbf"


def run(script, *args):
    t = time.time()
    print(f"\n=== {script} {' '.join(args)}", flush=True)
    subprocess.run([sys.executable, str(HERE / script), *args], check=True, cwd=HERE.parent)
    print(f"=== {script}: {time.time() - t:.0f} s", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-features", action="store_true", help="reuse the committed catchment/network tables")
    ap.add_argument("--no-ablation", action="store_true", help="skip the feature-group ablation (saves ~3 min)")
    args = ap.parse_args()

    if not args.skip_features:
        if not (RAW / "walk_graph.npz").exists():
            if not (RAW / "NewYork.osm.pbf").exists():
                print("downloading the NYC OpenStreetMap extract (~150 MB)...", flush=True)
                fetch(PBF_URL, RAW / "NewYork.osm.pbf")
            run("features_walk.py")
            # features_walk.py rewrites walk.csv from the newer extract; restore the committed one
            subprocess.run(["git", "checkout", "--", "data/features/walk.csv"], cwd=HERE.parent, check=False)
        run("features_catchment.py")
        run("features_network.py")
        run("features_catchment_exact.py")
    run("model_ridership.py", *([] if args.no_ablation else ["--ablation"]))
    if not (RAW / "walk_graph.npz").exists():
        sys.exit("gap_score.py needs data/raw/walk_graph.npz: run without --skip-features once")
    run("gap_score.py")
    run("analysis_rigor.py")
    run("validate_external.py")
    run("make_figures.py")
    print("\ndone: see data/model/results/summary.md, gap_summary.md, rigor_summary.md and external_summary.md")


if __name__ == "__main__":
    main()
