# Transit gaps (2026-11-29)

Need = people more than a comfortable walk from the subway (0 within 400 m, full at 1200 m+), per km²; night = residents, day = workers + students + 0.5 x residents. Opportunity = new riders a station would add (avg_access_exact, one model per time window).

## Time-window models (held-out scores)

| window     |   share_of_weekday_entries |   r2_neighborhoods |   r2_boroughs |   spearman |   median_abs_pct_err |
|:-----------|---------------------------:|-------------------:|--------------:|-----------:|---------------------:|
| daily_2025 |                    nan     |              0.662 |         0.587 |      0.804 |               33.868 |
| am_peak    |                      0.26  |              0.436 |         0.303 |      0.661 |               34.212 |
| midday     |                      0.29  |              0.676 |         0.616 |      0.82  |               33.389 |
| pm_peak    |                      0.306 |              0.784 |         0.735 |      0.882 |               34.118 |
| night      |                      0.144 |              0.637 |         0.592 |      0.784 |               34.788 |
| day        |                      0.856 |              0.671 |         0.592 |      0.814 |               32.589 |

The daily_2025 target is the 2025 mean; the windows use the last 6 months of hourly data (data/ridership/station_hourly.csv).

## Highest need (underserved people)

Night (residents):

| hex_id   | borough   |   population |   walk_to_entrance_m |   underserved_night |   gap_need_night |
|:---------|:----------|-------------:|---------------------:|--------------------:|-----------------:|
| r114c083 | Bronx     |         8193 |                 1382 |                8193 |            50574 |
| r102c068 | Bronx     |         7816 |                 1207 |                7816 |            48247 |
| r073c077 | Queens    |         7453 |                 1179 |                7259 |            44809 |
| r078c084 | Queens    |        10751 |                  915 |                6924 |            42741 |
| r106c065 | Bronx     |         6708 |                 1273 |                6708 |            41407 |
| r083c059 | Manhattan |        13396 |                  767 |                6149 |            37957 |
| r074c078 | Queens    |         5942 |                 1406 |                5942 |            36679 |
| r108c072 | Bronx     |         5715 |                 1279 |                5715 |            35278 |
| r100c068 | Bronx     |         5613 |                 1269 |                5613 |            34648 |
| r073c076 | Queens    |         9788 |                  837 |                5344 |            32988 |

Day (workers + students + a x residents):

| hex_id   | borough       |   jobs |   students |   walk_to_entrance_m |   underserved_day |   gap_need_day |
|:---------|:--------------|-------:|-----------:|---------------------:|------------------:|---------------:|
| r074c055 | Manhattan     |  27482 |          0 |                 1249 |             29164 |         201131 |
| r069c089 | Queens        |    521 |      18767 |                 1791 |             19832 |         122420 |
| r073c085 | Queens        |    286 |      15455 |                 3224 |             15906 |          98185 |
| r109c072 | Bronx         |    288 |      14685 |                 1428 |             15324 |          94593 |
| r026c063 | Brooklyn      |    260 |      11926 |                 2105 |             12377 |          77843 |
| r083c082 | Queens        |   8834 |        287 |                 1473 |             10095 |          62315 |
| r032c021 | Staten Island |     74 |       9715 |                 5000 |              9894 |          61074 |
| r079c097 | Queens        |    126 |       9557 |                 5000 |              9826 |          60654 |
| r032c099 | Queens        |   1108 |       6943 |                 1080 |              7781 |          48031 |
| r062c048 | Manhattan     |  16210 |          0 |                  764 |              7438 |          80848 |

## Highest opportunity by window (eligible candidates)

Top 20 sites shared between the night and day windows: **16 of 20**.

|    | daily_2025   | am_peak   | midday   | pm_peak   | night    | day      |
|---:|:-------------|:----------|:---------|:----------|:---------|:---------|
|  0 | r082c051     | r035c065  | r082c051 | r082c051  | r051c093 | r082c051 |
|  1 | r051c093     | r048c064  | r081c050 | r081c050  | r050c095 | r035c065 |
|  2 | r035c065     | r047c063  | r035c065 | r074c055  | r052c092 | r081c050 |
|  3 | r081c050     | r112c083  | r074c055 | r080c050  | r035c065 | r112c083 |
|  4 | r050c095     | r039c062  | r051c093 | r051c093  | r082c051 | r074c055 |
|  5 | r052c092     | r036c065  | r112c083 | r073c054  | r081c050 | r048c064 |
|  6 | r081c071     | r049c063  | r080c050 | r075c048  | r112c083 | r080c050 |
|  7 | r112c083     | r040c064  | r048c064 | r050c095  | r081c071 | r111c083 |
|  8 | r074c055     | r082c051  | r081c071 | r083c051  | r111c083 | r112c084 |
|  9 | r048c064     | r048c065  | r050c095 | r076c049  | r080c050 | r036c065 |

## Stations picked one at a time (daily, avg_access_exact)

Each pick counts its 800 m walk area as served and becomes competition for its neighbours, so later picks are spread out instead of clustering.

|   pick | hex_id   | borough   | ntaname                                |   new_riders_when_picked |   new_riders_alone |
|-------:|:---------|:----------|:---------------------------------------|-------------------------:|-------------------:|
|      1 | r082c051 | Manhattan | Hell's Kitchen                         |                    13203 |              13203 |
|      2 | r051c093 | Queens    | Springfield Gardens (South)-Brookville |                    13136 |              13136 |
|      3 | r035c065 | Brooklyn  | Marine Park-Mill Basin-Bergen Beach    |                    11771 |              11771 |
|      4 | r081c071 | Queens    | Jackson Heights                        |                     8936 |               8936 |
|      5 | r112c083 | Bronx     | Co-op City                             |                     8818 |               8818 |
|      6 | r074c055 | Manhattan | Murray Hill-Kips Bay                   |                     8612 |               8612 |
|      7 | r048c064 | Brooklyn  | East Flatbush-Rugby                    |                     8041 |               8041 |
|      8 | r052c092 | Queens    | Springfield Gardens (South)-Brookville |                     6499 |               9959 |
|      9 | r083c074 | Queens    | East Elmhurst                          |                     6327 |               7042 |
|     10 | r075c048 | Manhattan | Chelsea-Hudson Yards                   |                     6039 |               6039 |
