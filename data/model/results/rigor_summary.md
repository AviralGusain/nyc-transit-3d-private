# How far can the scoring model be trusted? (2026-11-29)

Scoring model: **avg_access** (129 features). Held-out = whole neighborhoods (5 folds by NTA). Each section answers one question.

## 1. Distribution shift: are candidate sites like the stations the model learned from?

A classifier separates stations from candidate hexagons with **AUC 0.964** (all candidates) and **0.942** (eligible candidates only); 0.5 would mean indistinguishable. Most telling features (impurity importance):

|                         |   importance |
|:------------------------|-------------:|
| nearest_other_station_m |        0.101 |
| other_stations_1km      |        0.073 |
| no_vehicle_households   |        0.052 |
| floor_area_m2           |        0.048 |
| share_mixed             |        0.045 |
| transit_commuters       |        0.043 |
| res_units               |        0.036 |
| workers                 |        0.034 |

Novelty = mean distance to the 10 most similar training stations from other neighborhoods (log-standardized features). Held-out error grows with novelty (Spearman 0.28):

| quintile   |   stations |   novelty_mean |   mean_abs_error_log |
|:-----------|-----------:|---------------:|---------------------:|
| Q1         |         85 |          5.962 |                0.324 |
| Q2         |         85 |          7.059 |                0.394 |
| Q3         |         84 |          8.268 |                0.401 |
| Q4         |         85 |          9.634 |                0.494 |
| Q5         |         85 |         13.156 |                0.632 |

Candidates beyond the 95th percentile of station novelty (13.34) are flagged **out of range**: 644 of 1080 (159 of 545 eligible).

## 2. Are the prediction intervals honest? (split-conformal, 90%)

Calibrated on held-out residuals of the training neighborhoods only, then checked on the held-out neighborhood (nested), so coverage is measured on stations the calibration never saw.

| interval       |   target_coverage |   coverage |   coverage_most_novel_20pct |   median_width_log |   median_ratio_hi_lo |
|:---------------|------------------:|-----------:|----------------------------:|-------------------:|---------------------:|
| plain          |               0.9 |      0.892 |                       0.776 |              2.005 |                7.422 |
| novelty-scaled |               0.9 |      0.906 |                       0.918 |              1.857 |                6.407 |

Novelty-scaled intervals are wider where the model is extrapolating; candidate intervals (`riders_lo90`, `riders_hi90` in candidate_predictions.csv) use them.

## 3. Do held-out errors cluster in space? (Moran's I, 8 nearest stations)

| model      |   morans_I |   p_value |
|:-----------|-----------:|----------:|
| avg_access |      0.095 |     0.001 |
| drm        |      0.14  |     0.001 |
| rf         |      0.129 |     0.001 |
| mean       |      0.592 |     0.001 |

I near 0 = errors are spatially random; positive and significant = neighbouring stations are mis-predicted together, i.e. something spatial is missing from the features.

## 4. Would more stations help? (held-out R² vs training size, whole neighborhoods subsampled)

|   train_fraction |   train_stations |   mean |   std |
|-----------------:|-----------------:|-------:|------:|
|             0.25 |               85 |  0.513 | 0.017 |
|             0.5  |              170 |  0.555 | 0.025 |
|             0.75 |              254 |  0.601 | 0.006 |
|             1    |              339 |  0.642 | 0     |

## 5. Partial dependence: rigor_partial_dependence.csv (net_jobs_30min, nearest_other_station_m, retail_floor_m2, net_reach_30min, share_commute_drive_alone, other_stations_1km)

## 6. How stable are the top 20 sites? (shared with the scoring model's top 20)

| variant                                                |   top20_shared |   spearman_all_eligible |
|:-------------------------------------------------------|---------------:|------------------------:|
| model: rf_access                                       |             14 |                   0.94  |
| model: linear_access                                   |             15 |                   0.975 |
| model: drm_access                                      |              9 |                   0.869 |
| model: rf                                              |             12 |                   0.925 |
| model: linear_walk                                     |             10 |                   0.88  |
| model: drm                                             |              7 |                   0.836 |
| target: 2019 ridership (pre-COVID)                     |             15 |                   0.991 |
| new riders = predicted only (ignore existing coverage) |              5 |                   0.464 |
| coverage: subway only (ignore LIRR/MNR/PATH)           |             17 |                   0.899 |
| cautious: 90% lower bound x coverage                   |             11 |                   0.882 |

## 7. How stable is the need map? (top 20 hexagons shared with the default: walk, 400-1,200 m, a = 0.5)

|                                      |   top20_shared |   spearman |
|:-------------------------------------|---------------:|-----------:|
| ('night', 'walk 800 m cutoff (0/1)') |             14 |      0.786 |
| ('night', 'walk 400-800 m')          |             12 |      0.982 |
| ('night', 'walk 800-1600 m')         |             10 |      0.748 |
| ('night', 'straight-line distance')  |             14 |      0.932 |
| ('day', 'walk 800 m cutoff (0/1)')   |             14 |      0.768 |
| ('day', 'walk 400-800 m')            |             14 |      0.981 |
| ('day', 'walk 800-1600 m')           |             10 |      0.721 |
| ('day', 'straight-line distance')    |             14 |      0.927 |
| ('day', 'a = 0.25')                  |             15 |      0.993 |
| ('day', 'a = 0.75')                  |             17 |      0.997 |

## 8. Who lives where the model points? (population-weighted, ACS)

| group                         |   median_hh_income |   share_no_vehicle |   share_below_poverty |
|:------------------------------|-------------------:|-------------------:|----------------------:|
| top 20 by new riders          |            86921.5 |              0.555 |                 0.158 |
| stations picked one at a time |            88295   |              0.632 |                 0.166 |
| top 20 by night need          |            66414.6 |              0.641 |                 0.249 |
| all eligible candidates       |            85543   |              0.449 |                 0.171 |

Ridership-maximizing sites and high-need sites need not be the same places; comparing the rows shows whether optimizing riders favours better-off or car-free neighbourhoods. (Median over station hexagons: income 80,850, no-vehicle share 0.67.)
