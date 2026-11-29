# Ridership model results (2026-11-29)

424 subway station complexes, target log(1 + mean weekday entries, 2025). Feature sets: `hex` (110), `hex_no_students` (103), `walk` (118), `hex+walk` (222), `hex+net` (117), `walk+net` (125), `walk_exact` (118), `hex+access+exact` (127). Scores are on stations the model did not train on. Every run is also logged in `experiments.csv`.

**Best held-out model: drm_exact** (explains existing ridership). **Scoring model for candidate sites: avg_access_exact**: it uses where a station sits in the network (what can be reached in 30 minutes) but not its service level (routes, trains/hour, transfer). Service follows demand (the MTA runs more trains where riders are) and is unknown for a new station, so models that use it explain existing stations well but under-predict new one-line stations; see the back-tests.

## Whole neighborhoods held out (5 folds by NTA, mean of 3 shuffles; r2_log_sd = spread)

| model             |   r2_log |   mae_log |   rmse_log |       mae_riders |     rmse_riders |   median_abs_pct_err |   spearman |   r2_log_sd |
|:------------------|---------:|----------:|-----------:|-----------------:|----------------:|---------------------:|-----------:|------------:|
| mean              |   -0.022 |     0.768 |      0.988 |   6600.77        | 14264.4         |               57.947 |     -0.16  |       0.02  |
| people            |    0.377 |     0.618 |      0.771 |   5522.84        | 11798.8         |               50.321 |      0.531 |       0.008 |
| linear            |    0.36  |     0.544 |      0.774 |      2.11135e+06 |     4.33742e+07 |               39.636 |      0.697 |       0.23  |
| rf_no_stud        |    0.487 |     0.546 |      0.7   |   5141.93        | 11792.3         |               45.146 |      0.696 |       0.027 |
| rf                |    0.484 |     0.547 |      0.702 |   5155.93        | 11821.3         |               44.825 |      0.697 |       0.026 |
| people_walk       |    0.42  |     0.595 |      0.744 |   5476.56        | 11923.2         |               50.017 |      0.59  |       0.01  |
| linear_walk       |    0.53  |     0.514 |      0.67  |   5052.81        | 11378           |               39.22  |      0.744 |       0.02  |
| rf_walk           |    0.519 |     0.526 |      0.678 |   5071.94        | 11808.7         |               41.727 |      0.716 |       0.023 |
| rf_both           |    0.517 |     0.53  |      0.679 |   5075.22        | 11709.6         |               41.93  |      0.713 |       0.027 |
| floor_area_walk   |    0.452 |     0.571 |      0.724 |   5265.1         | 11696.2         |               47.67  |      0.628 |       0.011 |
| gbm               |    0.443 |     0.571 |      0.73  |   5259.67        | 12035.5         |               45.367 |      0.662 |       0.02  |
| gbm_walk          |    0.462 |     0.553 |      0.716 |   5249.77        | 12116.6         |               42.777 |      0.677 |       0.021 |
| linear_net        |    0.376 |     0.496 |      0.741 |      5.09132e+06 |     1.04753e+08 |               36.645 |      0.766 |       0.45  |
| rf_net            |    0.683 |     0.427 |      0.55  |   3734.94        |  8670.9         |               33.555 |      0.813 |       0.023 |
| linear_walk_net   |    0.711 |     0.4   |      0.525 |   3164.88        |  5558.77        |               32.419 |      0.835 |       0.017 |
| rf_walk_net       |    0.706 |     0.414 |      0.53  |   3725.16        |  8926.83        |               31.854 |      0.82  |       0.018 |
| drm               |    0.721 |     0.409 |      0.516 |   3264.62        |  5715.12        |               32.838 |      0.817 |       0.005 |
| rf_access         |    0.543 |     0.517 |      0.66  |   4672.61        | 10428           |               41.768 |      0.717 |       0.028 |
| linear_access     |    0.402 |     0.534 |      0.75  | 611080           |     1.24837e+07 |               39.678 |      0.713 |       0.186 |
| drm_access        |    0.568 |     0.509 |      0.642 |   4873.65        | 10668           |               39.975 |      0.738 |       0.008 |
| avg_access        |    0.546 |     0.508 |      0.658 |   5369.07        | 20846.2         |               39.17  |      0.734 |       0.036 |
| people_walk_exact |    0.446 |     0.581 |      0.727 |   5342.6         | 11579.6         |               47.218 |      0.626 |       0.014 |
| linear_walk_exact |    0.588 |     0.485 |      0.627 |   4848.1         | 11065.8         |               37.545 |      0.766 |       0.014 |
| rf_walk_exact     |    0.567 |     0.494 |      0.643 |   4766.76        | 11299.4         |               37.933 |      0.748 |       0.027 |
| avg_access_exact  |    0.624 |     0.469 |      0.6   |   4485.21        | 10331.4         |               36.251 |      0.772 |       0.007 |
| drm_exact         |    0.746 |     0.387 |      0.493 |   3123.08        |  5719.21        |               30.256 |      0.839 |       0.007 |
| drm_access_exact  |    0.61  |     0.474 |      0.611 |   4570.79        | 10552           |               36.207 |      0.774 |       0.01  |

## Whole boroughs held out

| model             |   r2_log |   mae_log |   rmse_log |       mae_riders |      rmse_riders |   median_abs_pct_err |   spearman |
|:------------------|---------:|----------:|-----------:|-----------------:|-----------------:|---------------------:|-----------:|
| mean              |   -0.224 |     0.852 |      1.081 |   7044.19        |  14631.8         |               65.42  |     -0.407 |
| people            |    0.334 |     0.639 |      0.797 |   5719.7         |  12687.3         |               52.159 |      0.5   |
| linear            |    0.238 |     0.655 |      0.853 |   8830.39        |  20629.1         |               47.815 |      0.636 |
| rf_no_stud        |    0.309 |     0.624 |      0.812 |   5722.94        |  13312.9         |               47.424 |      0.629 |
| rf                |    0.311 |     0.621 |      0.811 |   5702.24        |  13283.3         |               46.545 |      0.627 |
| people_walk       |    0.414 |     0.599 |      0.748 |   5483.09        |  12175.1         |               50.942 |      0.578 |
| linear_walk       |   -0.099 |     0.593 |      1.025 |      3.42036e+07 |      7.04191e+08 |               42.709 |      0.671 |
| rf_walk           |    0.318 |     0.614 |      0.807 |   5693.97        |  13246.8         |               45.025 |      0.617 |
| rf_both           |    0.313 |     0.619 |      0.81  |   5716.53        |  13281           |               44.67  |      0.614 |
| floor_area_walk   |    0.45  |     0.572 |      0.724 |   5266.98        |  11923.3         |               45.914 |      0.622 |
| gbm               |    0.246 |     0.655 |      0.849 |   5988.37        |  13758.2         |               49.822 |      0.563 |
| gbm_walk          |    0.256 |     0.633 |      0.843 |   5785.13        |  13314.5         |               46.514 |      0.578 |
| linear_net        |   -0.085 |     0.725 |      1.018 |  30947.7         | 123114           |               45.973 |      0.738 |
| rf_net            |    0.509 |     0.534 |      0.685 |   4898.38        |  11399.2         |               40.766 |      0.737 |
| linear_walk_net   |    0.258 |     0.524 |      0.842 | 730850           |      1.49557e+07 |               38.792 |      0.763 |
| rf_walk_net       |    0.521 |     0.519 |      0.676 |   4880.86        |  11719.8         |               39.189 |      0.754 |
| drm               |    0.677 |     0.448 |      0.555 |   3921.83        |   8186.04        |               35.052 |      0.795 |
| rf_access         |    0.386 |     0.587 |      0.766 |   5329.91        |  12495.2         |               46.509 |      0.645 |
| linear_access     |   -0.029 |     0.729 |      0.991 |  17620.8         |  50934           |               49.625 |      0.652 |
| drm_access        |    0.514 |     0.541 |      0.681 |   5106.5         |  11689.3         |               42.883 |      0.71  |
| avg_access        |    0.385 |     0.6   |      0.767 |   6259.8         |  12543.8         |               45.068 |      0.669 |
| people_walk_exact |    0.445 |     0.584 |      0.728 |   5337.58        |  11765.8         |               46.403 |      0.621 |
| linear_walk_exact |    0.263 |     0.597 |      0.839 |  21997.1         | 314000           |               43.906 |      0.7   |
| rf_walk_exact     |    0.394 |     0.576 |      0.761 |   5461.4         |  13079.6         |               41.002 |      0.684 |
| avg_access_exact  |    0.496 |     0.534 |      0.694 |   5181.56        |  10748           |               41.419 |      0.736 |
| drm_exact         |    0.687 |     0.435 |      0.547 |   3995.83        |   8997.38        |               34.291 |      0.815 |
| drm_access_exact  |    0.551 |     0.513 |      0.655 |   4960.21        |  11876.8         |               37.754 |      0.751 |

`r2_log`, `mae_log`, `rmse_log` are on the log scale the model trains on; `mae_riders` is in weekday entries; `median_abs_pct_err` is the typical miss in percent; `spearman` is rank agreement (what matters for ranking sites).

## Where avg_access_exact goes wrong (held-out predictions; bias in log units, + = over-predicted)

|                             |   stations |   bias_log |   mean_abs_error_log |
|:----------------------------|-----------:|-----------:|---------------------:|
| ('size', 'quietest 25%')    |        106 |      0.544 |                0.601 |
| ('size', '25-50%')          |        106 |      0.135 |                0.381 |
| ('size', '50-75%')          |        106 |     -0.09  |                0.338 |
| ('size', 'busiest 25%')     |        106 |     -0.438 |                0.561 |
| ('lines', '1 line')         |        237 |      0.116 |                0.438 |
| ('lines', '2 lines')        |        130 |      0.154 |                0.464 |
| ('lines', '3-4 lines')      |         38 |     -0.45  |                0.551 |
| ('lines', '5+ lines')       |         19 |     -0.756 |                0.756 |
| ('borough', 'Bronx')        |         72 |      0.015 |                0.362 |
| ('borough', 'Brooklyn')     |        154 |      0.066 |                0.448 |
| ('borough', 'Manhattan')    |        117 |      0.038 |                0.464 |
| ('borough', 'Queens')       |         81 |      0.005 |                0.62  |
| ('year', 'open < 300 days') |         11 |      0.532 |                0.708 |
| ('year', 'open all year')   |        413 |      0.025 |                0.464 |

Worst misses:

| station_complex                                                      | kind            | borough   |   weekday_riders |   predicted |   log_error |
|:---------------------------------------------------------------------|:----------------|:----------|-----------------:|------------:|------------:|
| Jackson Hts-Roosevelt Av/74 St-Broadway (7,E,F,M,R)                  | under-predicted | Queens    |            45235 |        7848 |      -1.752 |
| Howard Beach-JFK Airport (A)                                         | under-predicted | Queens    |             4672 |        1107 |      -1.44  |
| Times Sq-42 St/Port Authority Bus Terminal (1,2,3,7,A,C,E,N,Q,R,W,S) | under-predicted | Manhattan |           147887 |       39825 |      -1.312 |
| Flushing-Main St (7)                                                 | under-predicted | Queens    |            46322 |       13014 |      -1.27  |
| Coney Island-Stillwell Av (D,F,N,Q)                                  | under-predicted | Brooklyn  |            10845 |        3081 |      -1.258 |
| Bedford Av (L)                                                       | under-predicted | Brooklyn  |            26849 |        7797 |      -1.236 |
| Jamaica Center-Parsons/Archer (E,J,Z)                                | under-predicted | Queens    |            23189 |        6891 |      -1.213 |
| Jamaica-179 St (F)                                                   | under-predicted | Queens    |            13845 |        4129 |      -1.21  |
| Sutphin Blvd-Archer Av-JFK Airport (E,J,Z)                           | under-predicted | Queens    |            22859 |        6923 |      -1.194 |
| Crown Hts-Utica Av (3,4)                                             | under-predicted | Brooklyn  |            17720 |        5368 |      -1.194 |
| Beach 105 St (A,S)                                                   | over-predicted  | Queens    |              215 |        1127 |       1.653 |
| 21 St (G)                                                            | over-predicted  | Queens    |             1494 |        7427 |       1.603 |
| Park Pl (S)                                                          | over-predicted  | Brooklyn  |             1324 |        6116 |       1.53  |
| Aqueduct Racetrack (A)                                               | over-predicted  | Queens    |              472 |        2062 |       1.473 |
| 18 St (1)                                                            | over-predicted  | Manhattan |             5822 |       24952 |       1.455 |
| Cypress Hills (J)                                                    | over-predicted  | Queens    |              581 |        2442 |       1.435 |
| City Hall (R,W)                                                      | over-predicted  | Manhattan |             4045 |       15443 |       1.339 |
| Bowery (J,Z)                                                         | over-predicted  | Manhattan |             2875 |       10309 |       1.277 |
| Canal St (1)                                                         | over-predicted  | Manhattan |             4108 |       14281 |       1.246 |
| Neptune Av (F)                                                       | over-predicted  | Brooklyn  |             1134 |        3902 |       1.235 |

## Most important features (avg_access_exact, permutation on held-out neighborhoods)

| feature                   |   rmse_increase_log |
|:--------------------------|--------------------:|
| ex_retail_floor_m2        |               0.047 |
| nearest_other_station_m   |               0.038 |
| net_jobs_30min            |               0.026 |
| other_stations_1km        |               0.017 |
| net_reach_30min           |               0.012 |
| ex_floor_area_ratio       |               0.01  |
| share_commute_drive_alone |               0.006 |
| ex_floor_area_m2          |               0.006 |
| ex_com_floor_m2           |               0.005 |
| venues                    |               0.004 |
| share_vacant              |               0.004 |
| ex_pop_density            |               0.004 |
| ex_jobs                   |               0.004 |
| share_transport_utility   |               0.003 |
| ex_job_density            |               0.003 |

## Back-tests: recent stations held out and predicted as if new

Total weekday riders of the held-out stations; error = predicted / actual - 1.

| model            |   34 St-Hudson Yards (2015) |   Second Avenue Subway (2017) |
|:-----------------|----------------------------:|------------------------------:|
| avg_access       |                          53 |                           -20 |
| avg_access_exact |                          51 |                            -9 |
| drm              |                          62 |                           -69 |
| drm_access       |                         112 |                           -43 |
| drm_access_exact |                          37 |                           -37 |
| drm_exact        |                          35 |                           -65 |
| linear_access    |                         140 |                           -14 |
| rf               |                         127 |                             3 |
| rf_access        |                          -2 |                           -26 |
| rf_net           |                         -26 |                           -58 |

Second Avenue Subway station by station (avg_access_exact):

| station_complex   |   weekday_riders |   predicted |
|:------------------|-----------------:|------------:|
| 72 St (Q)         |            24817 |       19787 |
| 86 St (Q)         |            19537 |       18545 |
| 96 St (Q)         |            14176 |       15155 |

## Closures (11 stations open fewer than 300 days in 2025)

| model                              |   r2_log |   rmse_log |   median_abs_pct_err |   spearman |
|:-----------------------------------|---------:|-----------:|---------------------:|-----------:|
| avg_access_exact_scored_full_year  |    0.584 |      0.586 |               35.5   |      0.756 |
| avg_access_exact_trained_full_year |    0.576 |      0.592 |               35.555 |      0.756 |

## Top 15 candidate hexagons by new riders

Eligible = not a park/airport/cemetery neighborhood, at most half unbuildable land, not Staten Island (no training stations there). New riders = predicted riders x share of the 800 m walk area not already within 800 m of the subway, LIRR, Metro-North or PATH.

| hex_id   | borough   | ntaname                                        |   predicted_riders |   uncovered_share_any_rail |   new_riders |   near_any_proposal |
|:---------|:----------|:-----------------------------------------------|-------------------:|---------------------------:|-------------:|--------------------:|
| r021c015 | Manhattan | Upper East Side-Lenox Hill-Roosevelt Island    |               8843 |                      0.911 |         8056 |                   0 |
| r019c014 | Manhattan | Murray Hill-Kips Bay                           |               6672 |                      0.96  |         6405 |                   0 |
| r021c018 | Queens    | East Elmhurst                                  |               5793 |                      1     |         5793 |                   0 |
| r018c022 | Queens    | Kew Gardens Hills                              |               5298 |                      1     |         5298 |                   0 |
| r011c016 | Brooklyn  | Flatlands                                      |               5159 |                      1     |         5159 |                   1 |
| r010c017 | Brooklyn  | Marine Park-Mill Basin-Bergen Beach            |               4920 |                      1     |         4920 |                   1 |
| r017c014 | Brooklyn  | Williamsburg                                   |              10322 |                      0.424 |         4377 |                   0 |
| r019c023 | Queens    | Fresh Meadows-Utopia                           |               4343 |                      1     |         4343 |                   0 |
| r012c017 | Brooklyn  | Canarsie                                       |               4299 |                      1     |         4299 |                   1 |
| r018c016 | Brooklyn  | Greenpoint                                     |               5103 |                      0.838 |         4276 |                   0 |
| r021c021 | Queens    | Murray Hill-Broadway Flushing                  |               7148 |                      0.59  |         4217 |                   0 |
| r010c016 | Brooklyn  | Flatlands                                      |               4204 |                      1     |         4204 |                   0 |
| r008c016 | Brooklyn  | Sheepshead Bay-Manhattan Beach-Gerritsen Beach |               4117 |                      1     |         4117 |                   0 |
| r019c019 | Queens    | Corona                                         |               6550 |                      0.627 |         4107 |                   0 |
| r025c019 | Bronx     | Soundview-Clason Point                         |               4097 |                      0.97  |         3974 |                   0 |
