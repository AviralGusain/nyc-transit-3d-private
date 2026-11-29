# Transit gaps (2026-11-29)

Need = people more than a comfortable walk from the subway (0 within 400 m, full at 1200 m+), per km²; night = residents, day = workers + students + 0.5 x residents. Opportunity = new riders a station would add (avg_access, one model per time window).

## Time-window models (held-out scores)

| window     |   share_of_weekday_entries |   r2_neighborhoods |   r2_boroughs |   spearman |   median_abs_pct_err |
|:-----------|---------------------------:|-------------------:|--------------:|-----------:|---------------------:|
| daily_2025 |                    nan     |              0.633 |         0.523 |      0.781 |               33.593 |
| am_peak    |                      0.26  |              0.354 |         0.185 |      0.601 |               35.397 |
| midday     |                      0.29  |              0.655 |         0.557 |      0.802 |               35.182 |
| pm_peak    |                      0.306 |              0.766 |         0.717 |      0.872 |               35.128 |
| night      |                      0.144 |              0.598 |         0.515 |      0.751 |               38.085 |
| day        |                      0.856 |              0.641 |         0.535 |      0.792 |               33.041 |

The daily_2025 target is the 2025 mean; the windows use the last 6 months of hourly data (data/ridership/station_hourly.csv).

## Highest need (underserved people)

Night (residents):

| hex_id   | borough   |   population |   walk_to_entrance_m |   underserved_night |   gap_need_night |
|:---------|:----------|-------------:|---------------------:|--------------------:|-----------------:|
| r051c034 | Bronx     |        23050 |                 1282 |               23050 |            35462 |
| r054c036 | Bronx     |        21259 |                 1408 |               21259 |            32706 |
| r039c042 | Queens    |        20905 |                 1292 |               20905 |            32162 |
| r037c038 | Queens    |        25132 |                 1054 |               20558 |            31628 |
| r037c039 | Queens    |        18656 |                 1523 |               18656 |            28702 |
| r040c043 | Queens    |        17201 |                 1218 |               17201 |            26463 |
| r041c042 | Queens    |        20490 |                 1049 |               16617 |            25565 |
| r057c041 | Bronx     |        16308 |                 1448 |               16308 |            25089 |
| r050c034 | Bronx     |        16273 |                 1230 |               16273 |            25035 |
| r040c037 | Queens    |        16252 |                 1214 |               16252 |            25003 |

Day (workers + students + a x residents):

| hex_id   | borough   |   jobs |   students |   walk_to_entrance_m |   underserved_day |   gap_need_day |
|:---------|:----------|-------:|-----------:|---------------------:|------------------:|---------------:|
| r037c042 | Queens    |   1298 |      20691 |                 2594 |             23922 |          36803 |
| r037c027 | Manhattan |  37134 |        995 |                  774 |             23627 |          38231 |
| r035c045 | Queens    |   2014 |      18767 |                 1778 |             22579 |          34737 |
| r055c036 | Bronx     |   3898 |      15630 |                 1447 |             21672 |          33342 |
| r051c034 | Bronx     |   4330 |       4994 |                 1282 |             20849 |          32075 |
| r037c038 | Queens    |   5902 |       4444 |                 1054 |             18742 |          28834 |
| r038c028 | Manhattan |  20604 |        512 |                  805 |             16697 |          35004 |
| r054c036 | Bronx     |   4636 |       1172 |                 1408 |             16438 |          25289 |
| r039c042 | Queens    |   2180 |       3750 |                 1292 |             16382 |          25203 |
| r050c034 | Bronx     |   3166 |       4522 |                 1230 |             15824 |          24345 |

## Highest opportunity by window (eligible candidates)

Top 20 sites shared between the night and day windows: **13 of 20**.

|    | daily_2025   | am_peak   | midday   | pm_peak   | night    | day      |
|---:|:-------------|:----------|:---------|:----------|:---------|:---------|
|  0 | r018c033     | r037c039  | r037c027 | r037c027  | r018c033 | r018c033 |
|  1 | r056c042     | r056c042  | r018c033 | r041c025  | r024c038 | r056c042 |
|  2 | r037c039     | r040c037  | r056c042 | r036c028  | r056c042 | r037c039 |
|  3 | r037c027     | r024c032  | r037c039 | r042c026  | r037c027 | r037c027 |
|  4 | r041c036     | r018c033  | r036c028 | r038c024  | r041c025 | r036c028 |
|  5 | r036c028     | r039c042  | r041c025 | r038c028  | r036c028 | r041c025 |
|  6 | r024c038     | r024c033  | r033c027 | r041c030  | r041c036 | r041c030 |
|  7 | r024c032     | r040c038  | r041c030 | r033c027  | r048c037 | r033c039 |
|  8 | r033c027     | r042c032  | r042c026 | r018c033  | r037c039 | r041c036 |
|  9 | r040c037     | r040c036  | r041c036 | r056c042  | r047c036 | r024c038 |

## Stations picked one at a time (daily, avg_access)

Each pick counts its 800 m walk area as served and becomes competition for its neighbours, so later picks are spread out instead of clustering.

|   pick | hex_id   | borough   | ntaname                             |   new_riders_when_picked |   new_riders_alone |
|-------:|:---------|:----------|:------------------------------------|-------------------------:|-------------------:|
|      1 | r018c033 | Brooklyn  | Marine Park-Mill Basin-Bergen Beach |                     9493 |               9493 |
|      2 | r056c042 | Bronx     | Co-op City                          |                     8625 |               8625 |
|      3 | r037c039 | Queens    | Corona                              |                     8112 |               8112 |
|      4 | r037c027 | Manhattan | Murray Hill-Kips Bay                |                     7932 |               7932 |
|      5 | r041c036 | Queens    | East Elmhurst                       |                     7171 |               7171 |
|      6 | r024c038 | Brooklyn  | Spring Creek-Starrett City          |                     6802 |               6802 |
|      7 | r024c032 | Brooklyn  | East Flatbush-Rugby                 |                     6217 |               6217 |
|      8 | r033c027 | Manhattan | Lower East Side                     |                     6199 |               6199 |
|      9 | r042c032 | Queens    | Old Astoria-Hallets Point           |                     6050 |               6050 |
|     10 | r041c025 | Manhattan | Hell's Kitchen                      |                     6048 |               6048 |
