"""Compact model results for the map's Gap and Model-error views.

Reads data/model/results/ (gap_hexes.csv, candidate_predictions.csv, oof_predictions.csv)
and writes data/model/results/gap_web.json:

  hexes[hex_id] = {
    nn, nd     need per km², night / day (people beyond a comfortable walk)
    un, ud     underserved people, night / day
    el         1 if an eligible candidate site
    o_<w>      new riders a station would add, per window (daily_2025, am_peak, ..., day)
    p_<w>      predicted riders, per window
    lo, hi     90% interval of predicted daily riders (novelty-scaled conformal)
    oor        1 if the site is outside the range of the training stations
    pk         pick order when stations are picked one at a time
  }
  stations = [[name, lon, lat, actual weekday riders, held-out prediction], ...]

Usage:   python scripts/export_web.py   (after gap_score.py and analysis_rigor.py)
"""

import json

import pandas as pd

from features_common import DATA
from model_ridership import FALLBACK_SCORING_MODEL, SCORING_MODEL
from modeling import OUT
from gap_score import FAR_M, NEAR_M


def num(v):
    return None if pd.isna(v) else int(round(v))


def main():
    gh = pd.read_csv(OUT / "gap_hexes.csv")
    cp = pd.read_csv(OUT / "candidate_predictions.csv")
    extra = [c for c in ["riders_lo90", "riders_hi90", "out_of_range"] if c in cp]
    gh = gh.merge(cp[["hex_id", *extra]], on="hex_id", how="left")
    windows = [c[4:] for c in gh.columns if c.startswith("new_")]
    a = round(((gh.pop_day - gh.jobs - gh.students) / gh.population).dropna().median(), 2)

    oof = pd.read_csv(OUT / "oof_predictions.csv", dtype={"station_complex_id": str})
    model = SCORING_MODEL if f"pred_{SCORING_MODEL}" in oof else FALLBACK_SCORING_MODEL
    web = {"a": a, "near_m": NEAR_M, "far_m": FAR_M, "model": model, "windows": windows, "hexes": {}}
    for r in gh.to_dict("records"):
        v = {"nn": num(r["gap_need_night"]), "nd": num(r["gap_need_day"]),
             "un": num(r["underserved_night"]), "ud": num(r["underserved_day"])}
        if pd.notna(r.get("eligible")):
            v["el"] = int(r["eligible"])
            v |= {f"o_{w}": num(r[f"new_{w}"]) for w in windows}
            v |= {f"p_{w}": num(r[f"pred_{w}"]) for w in windows}
            if "riders_lo90" in r:
                v |= {"lo": num(r["riders_lo90"]), "hi": num(r["riders_hi90"]), "oor": num(r["out_of_range"])}
            if pd.notna(r.get("pick")):
                v["pk"] = int(r["pick"])
        web["hexes"][r["hex_id"]] = v

    sc = pd.read_csv(DATA / "ridership" / "station_complexes.csv", comment="#", dtype={"station_complex_id": str})
    col = f"pred_{model}"
    if col in oof:
        st = oof.merge(sc[["station_complex_id", "longitude", "latitude"]], on="station_complex_id")
        web["stations"] = [[r.station_complex, round(r.longitude, 5), round(r.latitude, 5), int(r.weekday_riders),
                            int(getattr(r, col))] for r in st.itertuples()]
    # MTA 2045 expansion projects (scripts/validate_external.py): the MTA's forecast next to our scores, for the
    # map's overlay. Geometry is in data/model/published/mta_2045_projects.geojson, joined by project name.
    ext = OUT / "external_mta_projects.csv"
    if ext.exists():
        p = pd.read_csv(ext)
        web["mta_projects"] = {r["project"]: {
            "page": int(r["pdf_page"]), "riders": num(r["daily_ridership_2045"]), "new": num(r["new_daily_riders_2045"]),
            "equity": None if pd.isna(r["share_riders_equity_areas"]) else round(float(r["share_riders_equity_areas"]), 2),
            "need": None if pd.isna(r["need_night_pctile"]) else round(float(r["need_night_pctile"]), 2),
            "opp": None if pd.isna(r["our_opportunity_pctile"]) else round(float(r["our_opportunity_pctile"]), 2),
            "best": num(r["our_best_new_riders"]), "top50": num(r["in_our_top50"])} for r in p.to_dict("records")}
    (OUT / "gap_web.json").write_text(json.dumps(web, separators=(",", ":")))
    print(f"wrote gap_web.json: {len(web['hexes'])} hexagons, {len(web.get('stations', []))} stations")


if __name__ == "__main__":
    main()
