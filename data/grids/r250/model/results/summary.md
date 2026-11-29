# Ridership model results (2026-11-29)

424 subway station complexes, target log(1 + mean weekday entries, 2025). Feature sets: `hex` (110), `hex_no_students` (103), `walk` (118), `hex+walk` (222), `hex+net` (117), `walk+net` (125), `walk_exact` (118), `hex+access+exact` (127). Scores are on stations the model did not train on. Every run is also logged in `experiments.csv`.

**Best held-out model: drm** (explains existing ridership). **Scoring model for candidate sites: avg_access_exact**: it uses where a station sits in the network (what can be reached in 30 minutes) but not its service level (routes, trains/hour, transfer). Service follows demand (the MTA runs more trains where riders are) and is unknown for a new station, so models that use it explain existing stations well but under-predict new one-line stations; see the back-tests.

## Whole neighborhoods held out (5 folds by NTA, mean of 3 shuffles; r2_log_sd = spread)

| model             |   r2_log |   mae_log |   rmse_log |   mae_riders |   rmse_riders |   median_abs_pct_err |   spearman |   r2_log_sd |
|:------------------|---------:|----------:|-----------:|-------------:|--------------:|---------------------:|-----------:|------------:|
| mean              |   -0.011 |     0.765 |      0.982 |      6581.5  |      14224.2  |               57.164 |     -0.101 |       0.009 |
| people            |    0.375 |     0.596 |      0.772 |      5387.47 |      11985.9  |               48.275 |      0.588 |       0.005 |
| linear            |    0.595 |     0.48  |      0.622 |      4629.16 |      10093.1  |               37.569 |      0.764 |       0.011 |
| rf_no_stud        |    0.596 |     0.472 |      0.621 |      4658.16 |      10748    |               35.681 |      0.769 |       0.017 |
| rf                |    0.596 |     0.474 |      0.621 |      4679.84 |      10808.1  |               35.686 |      0.768 |       0.015 |
| people_walk       |    0.455 |     0.571 |      0.721 |      5234.38 |      11332.1  |               46.875 |      0.643 |       0.005 |
| linear_walk       |    0.63  |     0.465 |      0.594 |      4672.99 |      10550.5  |               36.222 |      0.784 |       0.019 |
| rf_walk           |    0.578 |     0.489 |      0.635 |      4765.31 |      10761.5  |               39.031 |      0.76  |       0.018 |
| rf_both           |    0.599 |     0.471 |      0.618 |      4659.77 |      10695.6  |               36.445 |      0.778 |       0.014 |
| floor_area_walk   |    0.482 |     0.554 |      0.703 |      5150.5  |      11434.3  |               44.814 |      0.663 |       0.003 |
| gbm               |    0.552 |     0.499 |      0.654 |      4941.03 |      11379.1  |               38.16  |      0.752 |       0.015 |
| gbm_walk          |    0.548 |     0.506 |      0.657 |      4951.15 |      11333.8  |               38.133 |      0.749 |       0.021 |
| linear_net        |    0.733 |     0.382 |      0.505 |      3112.56 |       5886.04 |               29.413 |      0.839 |       0.015 |
| rf_net            |    0.725 |     0.393 |      0.512 |      3573.91 |       8334.64 |               30.526 |      0.833 |       0.007 |
| linear_walk_net   |    0.737 |     0.38  |      0.501 |      3183.68 |       7793.28 |               28.824 |      0.846 |       0.019 |
| rf_walk_net       |    0.72  |     0.401 |      0.517 |      3587.67 |       8291.97 |               30.821 |      0.83  |       0.011 |
| drm               |    0.746 |     0.392 |      0.492 |      3201.03 |       5873.45 |               31.278 |      0.834 |       0.009 |
| rf_access         |    0.626 |     0.457 |      0.597 |      4381.96 |       9980.4  |               34.648 |      0.784 |       0.017 |
| linear_access     |    0.618 |     0.468 |      0.604 |      4519.37 |      10024.4  |               36.092 |      0.778 |       0.014 |
| drm_access        |    0.618 |     0.47  |      0.604 |      4567.51 |      10457.8  |               36.084 |      0.777 |       0.011 |
| avg_access        |    0.646 |     0.448 |      0.581 |      4344.98 |       9898.31 |               34.246 |      0.793 |       0.013 |
| people_walk_exact |    0.444 |     0.576 |      0.728 |      5253.92 |      11425.6  |               46.24  |      0.642 |       0.007 |
| linear_walk_exact |    0.618 |     0.467 |      0.604 |      4870.07 |      12984.1  |               35.865 |      0.784 |       0.039 |
| rf_walk_exact     |    0.578 |     0.49  |      0.635 |      4740.26 |      10710    |               39.07  |      0.758 |       0.016 |
| avg_access_exact  |    0.662 |     0.439 |      0.568 |      4281.84 |       9815.83 |               33.868 |      0.804 |       0.013 |
| drm_exact         |    0.744 |     0.391 |      0.495 |      3183.37 |       5843.6  |               30.942 |      0.836 |       0.008 |
| drm_access_exact  |    0.61  |     0.473 |      0.61  |      4571.88 |      10521.1  |               35.771 |      0.774 |       0.011 |

## Whole boroughs held out

| model             |   r2_log |   mae_log |   rmse_log |   mae_riders |   rmse_riders |   median_abs_pct_err |   spearman |
|:------------------|---------:|----------:|-----------:|-------------:|--------------:|---------------------:|-----------:|
| mean              |   -0.225 |     0.853 |      1.082 |      7050.23 |      14634.1  |               66.366 |     -0.407 |
| people            |    0.329 |     0.624 |      0.801 |      5664.46 |      12815.4  |               48.455 |      0.562 |
| linear            |    0.48  |     0.54  |      0.705 |      4777.51 |      10694    |               41.529 |      0.693 |
| rf_no_stud        |    0.497 |     0.523 |      0.693 |      5056.66 |      12375.7  |               37.211 |      0.733 |
| rf                |    0.492 |     0.528 |      0.697 |      5073.88 |      12357.3  |               38.563 |      0.725 |
| people_walk       |    0.447 |     0.578 |      0.726 |      5278.24 |      11818.7  |               47.745 |      0.634 |
| linear_walk       |    0.436 |     0.573 |      0.734 |      5671.82 |      12249.2  |               43.315 |      0.67  |
| rf_walk           |    0.456 |     0.556 |      0.721 |      5306.08 |      12709.8  |               40.992 |      0.696 |
| rf_both           |    0.484 |     0.54  |      0.702 |      5167.53 |      12393.4  |               39.233 |      0.717 |
| floor_area_walk   |    0.484 |     0.556 |      0.702 |      5138.71 |      11639    |               45.657 |      0.662 |
| gbm               |    0.434 |     0.562 |      0.735 |      5254.67 |      12721.9  |               41.195 |      0.687 |
| gbm_walk          |    0.395 |     0.581 |      0.76  |      5466.25 |      13036.2  |               42.418 |      0.662 |
| linear_net        |    0.646 |     0.437 |      0.581 |      3723.84 |       7737.95 |               32.581 |      0.79  |
| rf_net            |    0.57  |     0.494 |      0.641 |      4789.76 |      11674.6  |               37.462 |      0.79  |
| linear_walk_net   |    0.581 |     0.498 |      0.632 |      5366.28 |      12007.5  |               39.868 |      0.761 |
| rf_walk_net       |    0.558 |     0.506 |      0.649 |      4802.23 |      11659.4  |               37.929 |      0.778 |
| drm               |    0.696 |     0.434 |      0.539 |      3957.26 |       8793.96 |               34.657 |      0.813 |
| rf_access         |    0.503 |     0.523 |      0.689 |      5015.16 |      12222    |               37.821 |      0.732 |
| linear_access     |    0.528 |     0.519 |      0.672 |      4713.92 |      10279.6  |               40.825 |      0.716 |
| drm_access        |    0.559 |     0.512 |      0.649 |      4940.62 |      11684    |               38.282 |      0.748 |
| avg_access        |    0.557 |     0.497 |      0.65  |      4670.34 |      11178.7  |               38.493 |      0.74  |
| people_walk_exact |    0.43  |     0.586 |      0.738 |      5345.42 |      12043.5  |               47.666 |      0.631 |
| linear_walk_exact |    0.256 |     0.638 |      0.843 |      9351.62 |      27213.6  |               44.875 |      0.646 |
| rf_walk_exact     |    0.454 |     0.556 |      0.722 |      5322.93 |      12781    |               40.756 |      0.701 |
| avg_access_exact  |    0.587 |     0.484 |      0.628 |      4606.6  |      11173.1  |               38.703 |      0.766 |
| drm_exact         |    0.693 |     0.435 |      0.542 |      3986.73 |       8856.65 |               34.115 |      0.816 |
| drm_access_exact  |    0.554 |     0.513 |      0.652 |      4951.38 |      11742.5  |               38.515 |      0.749 |

`r2_log`, `mae_log`, `rmse_log` are on the log scale the model trains on; `mae_riders` is in weekday entries; `median_abs_pct_err` is the typical miss in percent; `spearman` is rank agreement (what matters for ranking sites).

## Where avg_access_exact goes wrong (held-out predictions; bias in log units, + = over-predicted)

|                             |   stations |   bias_log |   mean_abs_error_log |
|:----------------------------|-----------:|-----------:|---------------------:|
| ('size', 'quietest 25%')    |        106 |      0.489 |                0.575 |
| ('size', '25-50%')          |        106 |      0.094 |                0.354 |
| ('size', '50-75%')          |        106 |     -0.128 |                0.303 |
| ('size', 'busiest 25%')     |        106 |     -0.438 |                0.554 |
| ('lines', '1 line')         |        237 |      0.05  |                0.401 |
| ('lines', '2 lines')        |        130 |      0.172 |                0.449 |
| ('lines', '3-4 lines')      |         38 |     -0.474 |                0.559 |
| ('lines', '5+ lines')       |         19 |     -0.77  |                0.77  |
| ('borough', 'Bronx')        |         68 |      0.007 |                0.307 |
| ('borough', 'Brooklyn')     |        156 |      0.015 |                0.415 |
| ('borough', 'Manhattan')    |        121 |     -0.023 |                0.458 |
| ('borough', 'Queens')       |         79 |      0.022 |                0.613 |
| ('year', 'open < 300 days') |         11 |      0.882 |                1.063 |
| ('year', 'open all year')   |        413 |     -0.019 |                0.43  |

Worst misses:

| station_complex                                                      | kind            | borough   |   weekday_riders |   predicted |   log_error |
|:---------------------------------------------------------------------|:----------------|:----------|-----------------:|------------:|------------:|
| Sutphin Blvd-Archer Av-JFK Airport (E,J,Z)                           | under-predicted | Queens    |            22859 |        3219 |      -1.96  |
| Howard Beach-JFK Airport (A)                                         | under-predicted | Queens    |             4672 |        1021 |      -1.52  |
| Jackson Hts-Roosevelt Av/74 St-Broadway (7,E,F,M,R)                  | under-predicted | Queens    |            45235 |       10163 |      -1.493 |
| Times Sq-42 St/Port Authority Bus Terminal (1,2,3,7,A,C,E,N,Q,R,W,S) | under-predicted | Manhattan |           147887 |       36187 |      -1.408 |
| Wilson Av (L)                                                        | under-predicted | Brooklyn  |             3521 |         925 |      -1.336 |
| Whitehall St-South Ferry (1,R,W)                                     | under-predicted | Manhattan |            21721 |        6175 |      -1.258 |
| 161 St-Yankee Stadium (4,B,D)                                        | under-predicted | Bronx     |            19167 |        5780 |      -1.199 |
| Bedford Av (L)                                                       | under-predicted | Brooklyn  |            26849 |        8139 |      -1.193 |
| 103 St-Corona Plaza (7)                                              | under-predicted | Queens    |            17494 |        5473 |      -1.162 |
| Jamaica-179 St (F)                                                   | under-predicted | Queens    |            13845 |        4425 |      -1.141 |
| Beach 105 St (A,S)                                                   | over-predicted  | Queens    |              215 |        1852 |       2.149 |
| Beach 98 St (A,S)                                                    | over-predicted  | Queens    |              312 |        1920 |       1.815 |
| Broad Channel (A,S)                                                  | over-predicted  | Queens    |              207 |        1095 |       1.662 |
| 21 St (G)                                                            | over-predicted  | Queens    |             1494 |        7018 |       1.546 |
| Rockaway Park-Beach 116 St (A,S)                                     | over-predicted  | Queens    |              581 |        2647 |       1.515 |
| Beach 90 St (A,S)                                                    | over-predicted  | Queens    |              543 |        2173 |       1.385 |
| Bowery (J,Z)                                                         | over-predicted  | Manhattan |             2875 |       11492 |       1.385 |
| Broad St (J,Z)                                                       | over-predicted  | Manhattan |             4736 |       18796 |       1.378 |
| City Hall (R,W)                                                      | over-predicted  | Manhattan |             4045 |       16026 |       1.377 |
| Park Pl (S)                                                          | over-predicted  | Brooklyn  |             1324 |        5122 |       1.352 |

## Most important features (avg_access_exact, permutation on held-out neighborhoods)

| feature                   |   rmse_increase_log |
|:--------------------------|--------------------:|
| nearest_other_station_m   |               0.034 |
| ex_retail_floor_m2        |               0.028 |
| net_jobs_30min            |               0.026 |
| net_reach_30min           |               0.014 |
| share_commute_drive_alone |               0.012 |
| retail_floor_m2           |               0.011 |
| other_stations_1km        |               0.011 |
| sbs_routes                |               0.01  |
| ex_floor_area_ratio       |               0.008 |
| km_to_midtown             |               0.006 |
| ex_floor_area_m2          |               0.005 |
| share_under18             |               0.004 |
| com_floor_m2              |               0.004 |
| ex_com_floor_m2           |               0.004 |
| nearest_hospital_m        |               0.003 |

## Back-tests: recent stations held out and predicted as if new

Total weekday riders of the held-out stations; error = predicted / actual - 1.

| model            |   34 St-Hudson Yards (2015) |   Second Avenue Subway (2017) |
|:-----------------|----------------------------:|------------------------------:|
| avg_access       |                         -77 |                           -42 |
| avg_access_exact |                         -59 |                           -29 |
| drm              |                          28 |                           -66 |
| drm_access       |                          40 |                           -40 |
| drm_access_exact |                          28 |                           -39 |
| drm_exact        |                          24 |                           -66 |
| linear_access    |                         -82 |                           -38 |
| rf               |                         -74 |                           -44 |
| rf_access        |                         -70 |                           -45 |
| rf_net           |                         -62 |                           -66 |

Second Avenue Subway station by station (avg_access_exact):

| station_complex   |   weekday_riders |   predicted |
|:------------------|-----------------:|------------:|
| 72 St (Q)         |            24817 |       15667 |
| 86 St (Q)         |            19537 |       16829 |
| 96 St (Q)         |            14176 |        8772 |

## Closures (11 stations open fewer than 300 days in 2025)

| model                              |   r2_log |   rmse_log |   median_abs_pct_err |   spearman |
|:-----------------------------------|---------:|-----------:|---------------------:|-----------:|
| avg_access_exact_scored_full_year  |    0.633 |      0.551 |               33.408 |      0.791 |
| avg_access_exact_trained_full_year |    0.635 |      0.549 |               32.819 |      0.79  |

## Top 15 candidate hexagons by new riders

Eligible = not a park/airport/cemetery neighborhood, at most half unbuildable land, not Staten Island (no training stations there). New riders = predicted riders x share of the 800 m walk area not already within 800 m of the subway, LIRR, Metro-North or PATH.

| hex_id   | borough   | ntaname                                |   predicted_riders |   uncovered_share_any_rail |   new_riders |   near_any_proposal |
|:---------|:----------|:---------------------------------------|-------------------:|---------------------------:|-------------:|--------------------:|
| r082c051 | Manhattan | Hell's Kitchen                         |              18135 |                      0.728 |        13202 |                   0 |
| r051c093 | Queens    | Springfield Gardens (South)-Brookville |              13136 |                      1     |        13136 |                   0 |
| r035c065 | Brooklyn  | Marine Park-Mill Basin-Bergen Beach    |              11771 |                      1     |        11771 |                   1 |
| r081c050 | Manhattan | Hell's Kitchen                         |              12842 |                      0.842 |        10813 |                   0 |
| r050c095 | Queens    | Springfield Gardens (South)-Brookville |              10217 |                      1     |        10217 |                   0 |
| r052c092 | Queens    | Springfield Gardens (South)-Brookville |               9959 |                      1     |         9959 |                   0 |
| r081c071 | Queens    | Jackson Heights                        |               8936 |                      1     |         8936 |                   0 |
| r112c083 | Bronx     | Co-op City                             |               8818 |                      1     |         8818 |                   0 |
| r074c055 | Manhattan | Murray Hill-Kips Bay                   |              16098 |                      0.535 |         8612 |                   0 |
| r048c064 | Brooklyn  | East Flatbush-Rugby                    |               8041 |                      1     |         8041 |                   1 |
| r080c050 | Manhattan | Hell's Kitchen                         |              14524 |                      0.512 |         7436 |                   0 |
| r111c083 | Bronx     | Co-op City                             |               7216 |                      1     |         7216 |                   0 |
| r112c084 | Bronx     | Co-op City                             |               7198 |                      1     |         7198 |                   0 |
| r083c074 | Queens    | East Elmhurst                          |               7042 |                      1     |         7042 |                   0 |
| r049c063 | Brooklyn  | East Flatbush-Rugby                    |               7387 |                      0.941 |         6951 |                   1 |
