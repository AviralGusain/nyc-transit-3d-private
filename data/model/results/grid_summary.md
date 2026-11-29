# Hexagon-size experiment (2026-11-29)

The whole pipeline rebuilt on hexagons of 250 m, 500 m, 1000 m radius (scripts/run_grid.py; r500 = the main grid's cells rebuilt the same way, as a control). The 424 training stations are the same on every grid; what changes is the cell each station's area features come from, and the cells used as candidate sites. Night light is computed locally from the VIIRS image on every grid and the night-light trend (Earth Engine) is left out of all of them.

## 1. Accuracy (held-out)

|   radius_m |   cells |   candidates |   eligible | model            |   r2_neighborhoods |   r2_sd |   r2_boroughs |   spearman |   median_abs_pct_err |   backtest_Second Avenue Subway (2017) |   backtest_34 St-Hudson Yards (2015) |
|-----------:|--------:|-------------:|-----------:|:-----------------|-------------------:|--------:|--------------:|-----------:|---------------------:|---------------------------------------:|-------------------------------------:|
|        250 |    5281 |         4847 |       2730 | linear           |              0.595 |   0.01  |         0.48  |      0.764 |               37.569 |                                    nan |                                  nan |
|        250 |    5281 |         4847 |       2730 | rf               |              0.596 |   0.015 |         0.492 |      0.768 |               35.686 |                                    nan |                                  nan |
|        250 |    5281 |         4847 |       2730 | avg_access       |              0.646 |   0.013 |         0.557 |      0.793 |               34.246 |                                    nan |                                  nan |
|        250 |    5281 |         4847 |       2730 | avg_access_exact |              0.662 |   0.013 |         0.587 |      0.804 |               33.868 |                                    -29 |                                  -59 |
|        250 |    5281 |         4847 |       2730 | drm              |              0.746 |   0.009 |         0.696 |      0.834 |               31.278 |                                    nan |                                  nan |
|        250 |    5281 |         4847 |       2730 | drm_exact        |              0.744 |   0.008 |         0.693 |      0.836 |               30.942 |                                    nan |                                  nan |
|        500 |    1402 |         1080 |        545 | linear           |              0.55  |   0.018 |         0.374 |      0.757 |               37.054 |                                    nan |                                  nan |
|        500 |    1402 |         1080 |        545 | rf               |              0.576 |   0.01  |         0.469 |      0.748 |               35.485 |                                    nan |                                  nan |
|        500 |    1402 |         1080 |        545 | avg_access       |              0.631 |   0.012 |         0.519 |      0.782 |               33.945 |                                    nan |                                  nan |
|        500 |    1402 |         1080 |        545 | avg_access_exact |              0.643 |   0.014 |         0.548 |      0.793 |               32.405 |                                    -15 |                                  -30 |
|        500 |    1402 |         1080 |        545 | drm              |              0.742 |   0.003 |         0.702 |      0.828 |               31.513 |                                    nan |                                  nan |
|        500 |    1402 |         1080 |        545 | drm_exact        |              0.742 |   0.004 |         0.697 |      0.835 |               30.842 |                                    nan |                                  nan |
|       1000 |     383 |          231 |        106 | linear           |              0.36  |   0.23  |         0.238 |      0.697 |               39.636 |                                    nan |                                  nan |
|       1000 |     383 |          231 |        106 | rf               |              0.484 |   0.026 |         0.311 |      0.696 |               44.825 |                                    nan |                                  nan |
|       1000 |     383 |          231 |        106 | avg_access       |              0.546 |   0.036 |         0.384 |      0.734 |               39.17  |                                    nan |                                  nan |
|       1000 |     383 |          231 |        106 | avg_access_exact |              0.624 |   0.007 |         0.496 |      0.772 |               36.251 |                                     -9 |                                   51 |
|       1000 |     383 |          231 |        106 | drm              |              0.721 |   0.005 |         0.677 |      0.817 |               32.838 |                                    nan |                                  nan |
|       1000 |     383 |          231 |        106 | drm_exact        |              0.746 |   0.007 |         0.687 |      0.839 |               30.256 |                                    nan |                                  nan |

## 2-4. Agreement between sizes

Top sites: share of one grid's top 20 (and its 10 one-at-a-time picks) within 1000 m of the other's, averaged both ways. Need map: rank correlation and top-10% overlap of need read at the centers of the 250 m cells. Riders: rank correlation of predicted riders at the same places.

| grid_a   | grid_b   |   top20_within_1km |   picks_within_1km |   need_night_spearman |   need_night_top10pct_overlap |   need_day_spearman |   need_day_top10pct_overlap |   predicted_riders_spearman |
|:---------|:---------|-------------------:|-------------------:|----------------------:|------------------------------:|--------------------:|----------------------------:|----------------------------:|
| 250 m    | 500 m    |              0.625 |                0.6 |                 0.709 |                         0.578 |               0.671 |                       0.498 |                       0.809 |
| 250 m    | 1000 m   |              0.2   |                0.2 |                 0.466 |                         0.375 |               0.406 |                       0.297 |                       0.637 |
| 500 m    | 1000 m   |              0.35  |                0.2 |                 0.483 |                         0.386 |               0.44  |                       0.348 |                       0.733 |
