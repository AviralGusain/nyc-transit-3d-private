"""Hexagon-size experiment: how much do the results depend on the size of the cells?

Compares the pipeline rebuilt on several grids (scripts/run_grid.py; data/grids/r<size>/) and asks:

  1. accuracy    Does the cell size change how well ridership is predicted (held-out R², rank
                 agreement, back-tests)? Station rows are the same on every grid; only the cell-based
                 features (and the cells used as candidates) change.
  2. top sites   Do the top 20 sites land in the same places? Share of one grid's top 20 within 1 km
                 of another grid's top 20 (averaged both ways), and the same for the stations picked
                 one at a time.
  3. need map    Does the need map (Transit Gap Score) keep its shape? Every grid's need is read at
                 the same points (the centers of the finest grid's cells) and rank-correlated.
  4. riders      Do predicted riders at the same place agree? Candidate centers of the finest grid,
                 each matched to the nearest candidate of the other grid (within half a cell).

Writes:  data/model/results/grid_comparison.csv, grid_summary.md, figures/fig_grid_size.(png|pdf)
Usage:   python scripts/compare_grids.py 250 500 1000   (after run_grid.py for those sizes)
"""

import itertools
import json
import sys
from datetime import date

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from pyproj import Transformer  # noqa: E402
from scipy.spatial import cKDTree  # noqa: E402
from scipy.stats import spearmanr  # noqa: E402

from features_common import DATA  # noqa: E402

OUT = DATA / "model" / "results"
to_utm = Transformer.from_crs("EPSG:4326", "EPSG:32618", always_xy=True).transform
MODELS = ["linear", "rf", "avg_access", "avg_access_exact", "drm", "drm_exact"]
TOP = 20
NEAR_M = 1000


def grid(size):
    d = DATA / "grids" / f"r{size}"
    res = d / "model" / "results"
    hexes = pd.DataFrame([f["properties"] for f in json.loads((d / "hexgrid.geojson").read_text())["features"]])
    x, y = to_utm(hexes.center.str[0].to_numpy(), hexes.center.str[1].to_numpy())
    hexes["x"], hexes["y"] = x, y
    return {"size": size, "hexes": hexes.set_index("hex_id"), "cv": pd.read_csv(res / "cv_metrics.csv"),
            "bt": pd.read_csv(res / "backtests.csv"), "cand": pd.read_csv(res / "candidate_predictions.csv"),
            "gap": pd.read_csv(res / "gap_hexes.csv").set_index("hex_id"), "picks": pd.read_csv(res / "gap_picks.csv"),
            "summary": (res / "summary.md").read_text(encoding="utf-8")}


def xy(g, ids):
    h = g["hexes"].loc[ids]
    return np.column_stack([h.x, h.y])


def near_share(a, b):
    """Share of points a within NEAR_M of any point b, averaged both ways."""
    if not len(a) or not len(b):
        return np.nan
    d_ab = cKDTree(b).query(a)[0]
    d_ba = cKDTree(a).query(b)[0]
    return ((d_ab <= NEAR_M).mean() + (d_ba <= NEAR_M).mean()) / 2


def main():
    sizes = [int(s) for s in sys.argv[1:]] or [250, 500, 1000]
    G = {s: grid(s) for s in sizes}
    finest = G[min(sizes)]

    # 1. accuracy
    acc = []
    for s, g in G.items():
        cv = g["cv"]
        scoring = "avg_access_exact" if "avg_access_exact" in set(cv.model) else "avg_access"
        bt = g["bt"][g["bt"].model == scoring].set_index("event").error_pct
        el = g["cand"][g["cand"].eligible == 1]
        for m in MODELS:
            nb = cv[(cv.scheme == "neighborhood_5fold") & (cv.model == m)]
            lb = cv[(cv.scheme == "leave_one_borough_out") & (cv.model == m)]
            if nb.empty:
                continue
            acc.append({"radius_m": s, "cells": len(g["hexes"]), "candidates": len(g["cand"]), "eligible": len(el),
                        "model": m, "r2_neighborhoods": nb.r2_log.iloc[0], "r2_sd": nb.r2_log_sd.iloc[0],
                        "r2_boroughs": lb.r2_log.iloc[0], "spearman": nb.spearman.iloc[0],
                        "median_abs_pct_err": nb.median_abs_pct_err.iloc[0],
                        **({f"backtest_{k}": v for k, v in bt.items()} if m == scoring else {})})
    acc = pd.DataFrame(acc)

    # 2-4. pairwise agreement
    pts = finest["hexes"][["x", "y"]].to_numpy()                       # need read at the finest centers
    cand_f = finest["cand"].set_index("hex_id")
    cand_pts = xy(finest, cand_f.index)
    pair = []
    for a, b in itertools.combinations(sizes, 2):
        A, B = G[a], G[b]
        ta = A["cand"][A["cand"].eligible == 1].nlargest(TOP, "new_riders").hex_id
        tb = B["cand"][B["cand"].eligible == 1].nlargest(TOP, "new_riders").hex_id
        row = {"grid_a": f"{a} m", "grid_b": f"{b} m",
               f"top{TOP}_within_1km": near_share(xy(A, ta), xy(B, tb)),
               "picks_within_1km": near_share(xy(A, A["picks"].hex_id), xy(B, B["picks"].hex_id))}
        for w in ("night", "day"):
            va = []
            for G_ in (A, B):
                h = G_["hexes"]
                _, i = cKDTree(h[["x", "y"]].to_numpy()).query(pts)
                va.append(G_["gap"][f"gap_need_{w}"].reindex(h.index[i]).fillna(0).to_numpy())
            row[f"need_{w}_spearman"] = spearmanr(*va).statistic
            ka, kb = (np.argsort(-v)[: len(v) // 10] for v in va)
            row[f"need_{w}_top10pct_overlap"] = len(set(ka) & set(kb)) / len(ka)
        # predicted riders at the same places (finest grid's candidate centers)
        vals = []
        for G_ in (A, B):
            c = G_["cand"].set_index("hex_id")
            d, i = cKDTree(xy(G_, c.index)).query(cand_pts)
            v = c.predicted_riders.to_numpy()[i]
            vals.append(np.where(d <= G_["size"] * 0.9, v, np.nan))
        ok = ~np.isnan(vals[0]) & ~np.isnan(vals[1])
        row["predicted_riders_spearman"] = spearmanr(vals[0][ok], vals[1][ok]).statistic if ok.sum() > 10 else np.nan
        pair.append(row)
    pair = pd.DataFrame(pair)

    out = acc.merge(pd.DataFrame({"radius_m": sizes}), on="radius_m")
    out.round(4).to_csv(OUT / "grid_comparison.csv", index=False)
    pair.round(4).to_csv(OUT / "grid_agreement.csv", index=False)

    # figure
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(6.5, 2.6))
    for m, c in [("rf", "#4C78A8"), ("avg_access_exact", "#F58518"), ("drm_exact", "#B279A2"), ("linear", "#72B7B2")]:
        s = acc[acc.model == m].sort_values("radius_m")
        if len(s):
            a1.errorbar(s.radius_m, s.r2_neighborhoods, yerr=s.r2_sd, fmt="o-", color=c, label=m, capsize=2)
    a1.set_xscale("log")
    a1.xaxis.set_minor_locator(matplotlib.ticker.NullLocator())
    a1.set_xticks(sizes, [f"{s} m" for s in sizes])
    a1.set_xlabel("hexagon radius")
    a1.set_ylabel("held-out R²")
    a1.set_title("Accuracy vs cell size")
    a1.legend(frameon=False, fontsize=6, loc="lower left")
    lab = [f"{r.grid_a}\nvs {r.grid_b}" for r in pair.itertuples()]
    x = np.arange(len(pair))
    for k, (col, name, c) in enumerate([(f"top{TOP}_within_1km", f"top {TOP} sites within 1 km", "#F58518"),
                                         ("need_night_spearman", "need map (night), Spearman", "#4C78A8"),
                                         ("predicted_riders_spearman", "riders at the same place", "#54A24B")]):
        a2.bar(x + (k - 1) * 0.27, pair[col], 0.27, label=name, color=c)
    a2.set_xticks(x, lab, fontsize=7)
    a2.set_ylim(0, 1)
    a2.set_title("Agreement between grid sizes")
    a2.legend(frameon=False, fontsize=6, loc="upper center", bbox_to_anchor=(0.5, -0.25), ncol=1)
    fig.tight_layout()
    (OUT / "figures").mkdir(exist_ok=True)
    for ext in ("png", "pdf"):
        fig.savefig(OUT / "figures" / f"fig_grid_size.{ext}", bbox_inches="tight")

    fmt = lambda df: df.round(3).to_markdown(index=False)
    md = [f"# Hexagon-size experiment ({date.today().isoformat()})", "",
          f"The whole pipeline rebuilt on hexagons of {', '.join(f'{s} m' for s in sizes)} radius "
          "(scripts/run_grid.py; r500 = the main grid's cells rebuilt the same way, as a control). The 424 "
          "training stations are the same on every grid; what changes is the cell each station's area features "
          "come from, and the cells used as candidate sites. Night light is computed locally from the VIIRS "
          "image on every grid and the night-light trend (Earth Engine) is left out of all of them.", "",
          "## 1. Accuracy (held-out)", "", fmt(acc), "",
          f"## 2-4. Agreement between sizes", "",
          f"Top sites: share of one grid's top {TOP} (and its 10 one-at-a-time picks) within {NEAR_M} m of the "
          "other's, averaged both ways. Need map: rank correlation and top-10% overlap of need read at the "
          f"centers of the {min(sizes)} m cells. Riders: rank correlation of predicted riders at the same places.",
          "", fmt(pair), ""]
    (OUT / "grid_summary.md").write_text("\n".join(md), encoding="utf-8")
    print(acc.round(3).to_string(index=False))
    print(pair.round(3).to_string(index=False))


if __name__ == "__main__":
    main()
