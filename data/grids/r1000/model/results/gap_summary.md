# Transit gaps (2026-11-29)

Need = people more than a comfortable walk from the subway (0 within 400 m, full at 1200 m+), per km²; night = residents, day = workers + students + 0.5 x residents. Opportunity = new riders a station would add (avg_access_exact, one model per time window).

## Time-window models (held-out scores)

| window     |   share_of_weekday_entries |   r2_neighborhoods |   r2_boroughs |   spearman |   median_abs_pct_err |
|:-----------|---------------------------:|-------------------:|--------------:|-----------:|---------------------:|
| daily_2025 |                    nan     |              0.624 |         0.496 |      0.772 |               36.251 |
| am_peak    |                      0.26  |              0.329 |         0.188 |      0.594 |               39.343 |
| midday     |                      0.29  |              0.641 |         0.525 |      0.79  |               36.682 |
| pm_peak    |                      0.306 |              0.742 |         0.66  |      0.858 |               37.813 |
| night      |                      0.144 |              0.578 |         0.297 |      0.745 |               41.625 |
| day        |                      0.856 |              0.625 |         0.512 |      0.779 |               36.628 |

The daily_2025 target is the 2025 mean; the windows use the last 6 months of hourly data (data/ridership/station_hourly.csv).

## Highest need (underserved people)

Night (residents):

| hex_id   | borough   |   population |   walk_to_entrance_m |   underserved_night |   gap_need_night |
|:---------|:----------|-------------:|---------------------:|--------------------:|-----------------:|
| r019c019 | Queens    |        81307 |                 1198 |               81144 |            31233 |
| r027c016 | Bronx     |        72038 |                 1650 |               72038 |            30306 |
| r021c015 | Manhattan |        71027 |                 1283 |               71027 |            40083 |
| r021c021 | Queens    |        53748 |                 1239 |               53748 |            20688 |
| r027c018 | Bronx     |        54084 |                 1184 |               53002 |            20401 |
| r020c019 | Queens    |        87306 |                  838 |               47844 |            18416 |
| r020c022 | Queens    |        42081 |                 1733 |               42081 |            16197 |
| r025c019 | Bronx     |        41297 |                 1437 |               41297 |            15896 |
| r017c014 | Brooklyn  |        42886 |                 1157 |               40570 |            25808 |
| r012c016 | Brooklyn  |        40127 |                 1310 |               40127 |            15445 |

Day (workers + students + a x residents):

| hex_id   | borough   |   jobs |   students |   walk_to_entrance_m |   underserved_day |   gap_need_day |
|:---------|:----------|-------:|-----------:|---------------------:|------------------:|---------------:|
| r021c015 | Manhattan |  43536 |       6796 |                 1283 |             85846 |          48446 |
| r019c019 | Queens    |  13661 |      11822 |                 1198 |             66004 |          25406 |
| r019c014 | Manhattan |  41382 |       3260 |                 1538 |             60866 |          57584 |
| r027c016 | Bronx     |   9745 |      14443 |                 1650 |             60207 |          25329 |
| r021c021 | Queens    |  18946 |       3748 |                 1239 |             49568 |          19079 |
| r027c018 | Bronx     |   8716 |       8301 |                 1184 |             43178 |          16620 |
| r017c014 | Brooklyn  |  21989 |       1830 |                 1157 |             42818 |          27238 |
| r016c013 | Brooklyn  |  40366 |       1245 |                  972 |             39331 |          30047 |
| r016c015 | Brooklyn  |  29533 |      11058 |                  811 |             38969 |          15017 |
| r019c021 | Queens    |   6996 |      21457 |                 2399 |             37519 |          14441 |

## Highest opportunity by window (eligible candidates)

Top 20 sites shared between the night and day windows: **15 of 20**.

|    | daily_2025   | am_peak   | midday   | pm_peak   | night    | day      |
|---:|:-------------|:----------|:---------|:----------|:---------|:---------|
|  0 | r021c015     | r021c015  | r021c015 | r021c015  | r021c015 | r021c015 |
|  1 | r019c014     | r019c023  | r019c014 | r019c014  | r021c018 | r019c014 |
|  2 | r021c018     | r024c019  | r021c018 | r018c016  | r011c016 | r018c022 |
|  3 | r018c022     | r010c017  | r018c022 | r017c014  | r010c017 | r011c016 |
|  4 | r011c016     | r018c022  | r011c016 | r017c016  | r012c017 | r021c018 |
|  5 | r010c017     | r021c018  | r018c016 | r015c012  | r013c019 | r010c017 |
|  6 | r017c014     | r011c018  | r017c014 | r021c018  | r019c014 | r018c016 |
|  7 | r019c023     | r019c019  | r021c021 | r018c022  | r021c020 | r019c023 |
|  8 | r012c017     | r015c012  | r010c017 | r011c016  | r018c022 | r017c014 |
|  9 | r018c016     | r018c023  | r019c019 | r013c019  | r019c023 | r012c017 |

## Stations picked one at a time (daily, avg_access_exact)

Each pick counts its 800 m walk area as served and becomes competition for its neighbours, so later picks are spread out instead of clustering.

|   pick | hex_id   | borough   | ntaname                                     |   new_riders_when_picked |   new_riders_alone |
|-------:|:---------|:----------|:--------------------------------------------|-------------------------:|-------------------:|
|      1 | r021c015 | Manhattan | Upper East Side-Lenox Hill-Roosevelt Island |                     8056 |               8056 |
|      2 | r019c014 | Manhattan | Murray Hill-Kips Bay                        |                     6405 |               6405 |
|      3 | r021c018 | Queens    | East Elmhurst                               |                     5793 |               5793 |
|      4 | r018c022 | Queens    | Kew Gardens Hills                           |                     5298 |               5298 |
|      5 | r011c016 | Brooklyn  | Flatlands                                   |                     5159 |               5159 |
|      6 | r010c017 | Brooklyn  | Marine Park-Mill Basin-Bergen Beach         |                     4411 |               4920 |
|      7 | r017c014 | Brooklyn  | Williamsburg                                |                     4377 |               4377 |
|      8 | r019c023 | Queens    | Fresh Meadows-Utopia                        |                     4334 |               4343 |
|      9 | r012c017 | Brooklyn  | Canarsie                                    |                     4299 |               4299 |
|     10 | r018c016 | Brooklyn  | Greenpoint                                  |                     4276 |               4276 |
