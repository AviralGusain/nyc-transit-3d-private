# Ridership model results (2026-11-29)

424 subway station complexes, target log(1 + mean weekday entries, 2025). Feature sets: `hex` (110), `hex_no_students` (103), `walk` (118), `hex+walk` (222), `hex+net` (117), `walk+net` (125), `walk_exact` (118), `hex+access+exact` (127). Scores are on stations the model did not train on. Every run is also logged in `experiments.csv`.

**Best held-out model: drm_exact** (explains existing ridership). **Scoring model for candidate sites: avg_access_exact**: it uses where a station sits in the network (what can be reached in 30 minutes) but not its service level (routes, trains/hour, transfer). Service follows demand (the MTA runs more trains where riders are) and is unknown for a new station, so models that use it explain existing stations well but under-predict new one-line stations; see the back-tests.

## Whole neighborhoods held out (5 folds by NTA, mean of 3 shuffles; r2_log_sd = spread)

| model             |   r2_log |   mae_log |   rmse_log |   mae_riders |   rmse_riders |   median_abs_pct_err |   spearman |   r2_log_sd |
|:------------------|---------:|----------:|-----------:|-------------:|--------------:|---------------------:|-----------:|------------:|
| mean              |   -0.015 |     0.767 |      0.985 |      6592.1  |      14257.2  |               58.444 |     -0.135 |       0.008 |
| people            |    0.378 |     0.6   |      0.771 |      5420.75 |      11965.1  |               47.162 |      0.606 |       0.014 |
| linear            |    0.55  |     0.494 |      0.655 |      4981.52 |      11662.4  |               37.054 |      0.757 |       0.018 |
| rf_no_stud        |    0.574 |     0.487 |      0.638 |      4874.45 |      11798.6  |               35.591 |      0.745 |       0.01  |
| rf                |    0.576 |     0.487 |      0.636 |      4873.26 |      11793.2  |               35.485 |      0.748 |       0.01  |
| people_walk       |    0.445 |     0.573 |      0.728 |      5284.97 |      11585.1  |               46.569 |      0.633 |       0.011 |
| linear_walk       |    0.593 |     0.486 |      0.623 |      4937.24 |      11611.9  |               38.579 |      0.763 |       0.012 |
| rf_walk           |    0.552 |     0.502 |      0.654 |      4929.94 |      11633.5  |               39.657 |      0.733 |       0.009 |
| rf_both           |    0.565 |     0.495 |      0.644 |      4881.78 |      11567.3  |               37.901 |      0.741 |       0.007 |
| floor_area_walk   |    0.471 |     0.559 |      0.711 |      5180.84 |      11613.1  |               45.465 |      0.653 |       0.01  |
| gbm               |    0.543 |     0.505 |      0.66  |      5039.89 |      12102.1  |               37.113 |      0.737 |       0.019 |
| gbm_walk          |    0.536 |     0.514 |      0.665 |      4920.94 |      11532    |               38.587 |      0.728 |       0.02  |
| linear_net        |    0.725 |     0.396 |      0.512 |      3506.53 |       7138.23 |               30.387 |      0.831 |       0.007 |
| rf_net            |    0.726 |     0.398 |      0.512 |      3624.37 |       9114.02 |               30.939 |      0.826 |       0.011 |
| linear_walk_net   |    0.692 |     0.393 |      0.54  |      6230.87 |      65299.5  |               30.436 |      0.829 |       0.072 |
| rf_walk_net       |    0.717 |     0.408 |      0.52  |      3675.76 |       9200.36 |               31.481 |      0.821 |       0.008 |
| drm               |    0.742 |     0.394 |      0.496 |      3160.42 |       5716.31 |               31.513 |      0.828 |       0.003 |
| rf_access         |    0.622 |     0.463 |      0.601 |      4464.78 |      10792    |               34.809 |      0.762 |       0.01  |
| linear_access     |    0.59  |     0.481 |      0.626 |      4806.69 |      11443.9  |               36.084 |      0.771 |       0.012 |
| drm_access        |    0.608 |     0.481 |      0.612 |      4657.81 |      10666.8  |               37.129 |      0.763 |       0.01  |
| avg_access        |    0.631 |     0.455 |      0.593 |      4496.93 |      11011.5  |               33.945 |      0.782 |       0.012 |
| people_walk_exact |    0.439 |     0.577 |      0.732 |      5297.64 |      11663.3  |               46.418 |      0.641 |       0.017 |
| linear_walk_exact |    0.593 |     0.486 |      0.623 |      4920.99 |      11542.1  |               37.734 |      0.766 |       0.005 |
| rf_walk_exact     |    0.558 |     0.497 |      0.65  |      4923.09 |      11660.5  |               37.723 |      0.741 |       0.011 |
| avg_access_exact  |    0.643 |     0.441 |      0.584 |      4407.61 |      10913.5  |               32.405 |      0.793 |       0.014 |
| drm_exact         |    0.742 |     0.39  |      0.496 |      3141.51 |       5873.85 |               30.842 |      0.835 |       0.004 |
| drm_access_exact  |    0.604 |     0.476 |      0.615 |      4622.32 |      10793.9  |               36.061 |      0.772 |       0.013 |

## Whole boroughs held out

| model             |   r2_log |   mae_log |   rmse_log |   mae_riders |   rmse_riders |   median_abs_pct_err |   spearman |
|:------------------|---------:|----------:|-----------:|-------------:|--------------:|---------------------:|-----------:|
| mean              |   -0.225 |     0.852 |      1.081 |      7047.74 |      14633.6  |               65.695 |     -0.408 |
| people            |    0.363 |     0.612 |      0.78  |      5497.65 |      12417.8  |               48.655 |      0.59  |
| linear            |    0.374 |     0.594 |      0.773 |      5815.74 |      11317.6  |               44.599 |      0.668 |
| rf_no_stud        |    0.466 |     0.536 |      0.714 |      5121.81 |      12607.7  |               38.803 |      0.702 |
| rf                |    0.469 |     0.536 |      0.712 |      5116.44 |      12578    |               38.707 |      0.701 |
| people_walk       |    0.448 |     0.575 |      0.726 |      5261.84 |      11724.7  |               46.253 |      0.627 |
| linear_walk       |    0.525 |     0.534 |      0.673 |      4914.45 |      10780.9  |               42.427 |      0.707 |
| rf_walk           |    0.447 |     0.554 |      0.727 |      5306.87 |      12738.3  |               39.246 |      0.69  |
| rf_both           |    0.46  |     0.543 |      0.718 |      5226.6  |      12637.9  |               38.162 |      0.698 |
| floor_area_walk   |    0.479 |     0.558 |      0.706 |      5144.58 |      11602.6  |               45.27  |      0.65  |
| gbm               |    0.463 |     0.543 |      0.716 |      5148.38 |      12651.5  |               40.21  |      0.688 |
| gbm_walk          |    0.421 |     0.564 |      0.744 |      5349.89 |      12844.7  |               39.391 |      0.677 |
| linear_net        |    0.501 |     0.528 |      0.691 |      6044.41 |      13494.9  |               40.009 |      0.76  |
| rf_net            |    0.564 |     0.498 |      0.645 |      4720.89 |      11572    |               37.829 |      0.774 |
| linear_walk_net   |    0.608 |     0.476 |      0.612 |      3910.4  |       7479.16 |               35.516 |      0.761 |
| rf_walk_net       |    0.566 |     0.504 |      0.644 |      4788.8  |      11620.9  |               38.77  |      0.784 |
| drm               |    0.702 |     0.428 |      0.533 |      3774.32 |       8073.31 |               34.192 |      0.811 |
| rf_access         |    0.491 |     0.526 |      0.697 |      4987.28 |      12243.3  |               36.619 |      0.716 |
| linear_access     |    0.417 |     0.575 |      0.746 |      5932.07 |      11507.9  |               43.118 |      0.699 |
| drm_access        |    0.563 |     0.511 |      0.646 |      4874    |      11335.9  |               39.661 |      0.74  |
| avg_access        |    0.519 |     0.523 |      0.678 |      5000.25 |      10993.5  |               39.339 |      0.721 |
| people_walk_exact |    0.434 |     0.584 |      0.735 |      5330.29 |      12011.2  |               46.385 |      0.633 |
| linear_walk_exact |    0.499 |     0.545 |      0.692 |      5038.6  |      11732.2  |               42.179 |      0.702 |
| rf_walk_exact     |    0.464 |     0.55  |      0.716 |      5290.22 |      12732    |               38.854 |      0.702 |
| avg_access_exact  |    0.548 |     0.505 |      0.657 |      4825.55 |      11166.9  |               37.979 |      0.744 |
| drm_exact         |    0.697 |     0.431 |      0.538 |      3900.66 |       8662.04 |               34.222 |      0.817 |
| drm_access_exact  |    0.561 |     0.507 |      0.648 |      4901.62 |      11682.3  |               37.702 |      0.752 |

`r2_log`, `mae_log`, `rmse_log` are on the log scale the model trains on; `mae_riders` is in weekday entries; `median_abs_pct_err` is the typical miss in percent; `spearman` is rank agreement (what matters for ranking sites).

## Where avg_access_exact goes wrong (held-out predictions; bias in log units, + = over-predicted)

|                             |   stations |   bias_log |   mean_abs_error_log |
|:----------------------------|-----------:|-----------:|---------------------:|
| ('size', 'quietest 25%')    |        106 |      0.451 |                0.513 |
| ('size', '25-50%')          |        106 |      0.099 |                0.354 |
| ('size', '50-75%')          |        106 |     -0.081 |                0.292 |
| ('size', 'busiest 25%')     |        106 |     -0.485 |                0.583 |
| ('lines', '1 line')         |        237 |      0.069 |                0.377 |
| ('lines', '2 lines')        |        130 |      0.138 |                0.432 |
| ('lines', '3-4 lines')      |         38 |     -0.474 |                0.555 |
| ('lines', '5+ lines')       |         19 |     -0.947 |                0.947 |
| ('borough', 'Bronx')        |         68 |      0.009 |                0.317 |
| ('borough', 'Brooklyn')     |        155 |      0.017 |                0.391 |
| ('borough', 'Manhattan')    |        121 |     -0.023 |                0.469 |
| ('borough', 'Queens')       |         80 |     -0.028 |                0.571 |
| ('year', 'open < 300 days') |         11 |      0.54  |                0.705 |
| ('year', 'open all year')   |        413 |     -0.019 |                0.428 |

Worst misses:

| station_complex                                                      | kind            | borough   |   weekday_riders |   predicted |   log_error |
|:---------------------------------------------------------------------|:----------------|:----------|-----------------:|------------:|------------:|
| Times Sq-42 St/Port Authority Bus Terminal (1,2,3,7,A,C,E,N,Q,R,W,S) | under-predicted | Manhattan |           147887 |       22435 |      -1.886 |
| Jackson Hts-Roosevelt Av/74 St-Broadway (7,E,F,M,R)                  | under-predicted | Queens    |            45235 |        6966 |      -1.871 |
| Bedford Av (L)                                                       | under-predicted | Brooklyn  |            26849 |        6748 |      -1.381 |
| 34 St-Herald Sq (B,D,F,M,N,Q,R,W)                                    | under-predicted | Manhattan |            80826 |       20403 |      -1.377 |
| Grand Central-42 St (4,5,6,7,S)                                      | under-predicted | Manhattan |           119396 |       30287 |      -1.372 |
| Junction Blvd (7)                                                    | under-predicted | Queens    |            20537 |        5230 |      -1.368 |
| 14 St-Union Sq (4,5,6,L,N,Q,R,W)                                     | under-predicted | Manhattan |            74263 |       19872 |      -1.318 |
| Sutphin Blvd-Archer Av-JFK Airport (E,J,Z)                           | under-predicted | Queens    |            22859 |        6281 |      -1.292 |
| Crown Hts-Utica Av (3,4)                                             | under-predicted | Brooklyn  |            17720 |        4941 |      -1.277 |
| Jamaica Center-Parsons/Archer (E,J,Z)                                | under-predicted | Queens    |            23189 |        6704 |      -1.241 |
| Broad Channel (A,S)                                                  | over-predicted  | Queens    |              207 |        1120 |       1.685 |
| Park Pl (S)                                                          | over-predicted  | Brooklyn  |             1324 |        6530 |       1.595 |
| 21 St (G)                                                            | over-predicted  | Queens    |             1494 |        6958 |       1.538 |
| Beach 105 St (A,S)                                                   | over-predicted  | Queens    |              215 |         988 |       1.522 |
| Bowery (J,Z)                                                         | over-predicted  | Manhattan |             2875 |       11460 |       1.383 |
| Broad St (J,Z)                                                       | over-predicted  | Manhattan |             4736 |       18630 |       1.369 |
| Rector St (R,W)                                                      | over-predicted  | Manhattan |             4117 |       14242 |       1.241 |
| 3 Av (L)                                                             | over-predicted  | Manhattan |             5320 |       17837 |       1.21  |
| City Hall (R,W)                                                      | over-predicted  | Manhattan |             4045 |       12316 |       1.113 |
| Hoyt St (2,3)                                                        | over-predicted  | Brooklyn  |             4250 |       12840 |       1.105 |

## Most important features (avg_access_exact, permutation on held-out neighborhoods)

| feature                   |   rmse_increase_log |
|:--------------------------|--------------------:|
| nearest_other_station_m   |               0.044 |
| ex_retail_floor_m2        |               0.033 |
| net_jobs_30min            |               0.03  |
| net_reach_30min           |               0.019 |
| other_stations_1km        |               0.018 |
| share_commute_drive_alone |               0.015 |
| retail_floor_m2           |               0.011 |
| ex_floor_area_ratio       |               0.01  |
| ex_floor_area_m2          |               0.008 |
| km_to_midtown             |               0.006 |
| share_under18             |               0.006 |
| bus_routes                |               0.005 |
| ex_com_floor_m2           |               0.005 |
| share_no_vehicle          |               0.004 |
| com_floor_m2              |               0.004 |

## Back-tests: recent stations held out and predicted as if new

Total weekday riders of the held-out stations; error = predicted / actual - 1.

| model            |   34 St-Hudson Yards (2015) |   Second Avenue Subway (2017) |
|:-----------------|----------------------------:|------------------------------:|
| avg_access       |                         -43 |                           -22 |
| avg_access_exact |                         -30 |                           -15 |
| drm              |                          25 |                           -67 |
| drm_access       |                          45 |                           -40 |
| drm_access_exact |                          28 |                           -39 |
| drm_exact        |                          25 |                           -66 |
| linear_access    |                         -26 |                           -21 |
| rf               |                         -53 |                             2 |
| rf_access        |                         -56 |                           -23 |
| rf_net           |                         -51 |                           -63 |

Second Avenue Subway station by station (avg_access_exact):

| station_complex   |   weekday_riders |   predicted |
|:------------------|-----------------:|------------:|
| 72 St (Q)         |            24817 |       17616 |
| 86 St (Q)         |            19537 |       19427 |
| 96 St (Q)         |            14176 |       12966 |

## Closures (11 stations open fewer than 300 days in 2025)

| model                              |   r2_log |   rmse_log |   median_abs_pct_err |   spearman |
|:-----------------------------------|---------:|-----------:|---------------------:|-----------:|
| avg_access_exact_scored_full_year  |    0.6   |      0.574 |               31.926 |      0.778 |
| avg_access_exact_trained_full_year |    0.627 |      0.555 |               30.632 |      0.788 |

## Top 15 candidate hexagons by new riders

Eligible = not a park/airport/cemetery neighborhood, at most half unbuildable land, not Staten Island (no training stations there). New riders = predicted riders x share of the 800 m walk area not already within 800 m of the subway, LIRR, Metro-North or PATH.

| hex_id   | borough   | ntaname                             |   predicted_riders |   uncovered_share_any_rail |   new_riders |   near_any_proposal |
|:---------|:----------|:------------------------------------|-------------------:|---------------------------:|-------------:|--------------------:|
| r018c033 | Brooklyn  | Marine Park-Mill Basin-Bergen Beach |              10022 |                      1     |        10022 |                   1 |
| r056c042 | Bronx     | Co-op City                          |               9955 |                      1     |         9955 |                   0 |
| r037c027 | Manhattan | Murray Hill-Kips Bay                |              21922 |                      0.354 |         7760 |                   0 |
| r037c039 | Queens    | Corona                              |               7713 |                      0.997 |         7690 |                   0 |
| r024c038 | Brooklyn  | Spring Creek-Starrett City          |               7224 |                      1     |         7224 |                   0 |
| r041c025 | Manhattan | Hell's Kitchen                      |               7919 |                      0.865 |         6850 |                   0 |
| r041c036 | Queens    | East Elmhurst                       |               6155 |                      1     |         6155 |                   0 |
| r039c042 | Queens    | Flushing-Willets Point              |               6814 |                      0.87  |         5928 |                   0 |
| r040c037 | Queens    | Jackson Heights                     |               6312 |                      0.915 |         5775 |                   0 |
| r042c032 | Queens    | Old Astoria-Hallets Point           |               7532 |                      0.765 |         5762 |                   0 |
| r024c032 | Brooklyn  | East Flatbush-Rugby                 |               5768 |                      0.983 |         5670 |                   1 |
| r024c033 | Brooklyn  | East Flatbush-Rugby                 |               5654 |                      0.975 |         5513 |                   1 |
| r033c039 | Queens    | Forest Hills                        |               5696 |                      0.966 |         5502 |                   0 |
| r040c038 | Queens    | East Elmhurst                       |               6185 |                      0.889 |         5498 |                   0 |
| r054c036 | Bronx     | Belmont                             |               7516 |                      0.721 |         5419 |                   0 |
