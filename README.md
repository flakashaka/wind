# Swiss wind live

Live wind of more than 600 stations in Switzerland, a corrected forecast for lake stations, and the Swiss wind model: https://flakashaka.github.io/wind/

- `app/site`: the page
- `app/collect.mjs`: collects the readings of all stations; GitHub runs it about every 10 to 30 minutes
- `app/score.mjs`: writes down the forecasts of the page, waits for the measurements and compares them (`scores.json` in the branch `data`)
- `app/extra.mjs`: about every three hours, loads values the station models need: mountains, inner valleys and places abroad from the Swiss 2 km model, and the wind of ICON-EU, ICON-D2, ECMWF, the AI model AIFS and GFS (`extra.json`, all through Open-Meteo.com, CC BY 4.0). Once a day it also keeps the wind and temperature at 1500, 3000 and 5500 m, snow and soil in the folder `upper`, to test them later.
- `app/days3.mjs` with `app/models.json`: calculates the five days of every place, with a separate model for each of 22 stations and a general one for the rest. The result is `fc.json`, which the page draws. If the extra values are missing, the older models (`days.json`, `station.json`) step in.
- branch `data`, folder `past`: one file per lake station with everything kept so far, for its chart (every reading for 60 days, then hourly values).
- Strong wind means more than 14 knots (26 km/h) everywhere.
- `app/site/factors.json`: every factor with its meaning, source and test result, and the waiting list.
- `app/app.mjs`: loads the open forecast behind the MeteoSwiss app (CC BY, source: MeteoSwiss) and keeps the points at the lake stations (`app.json`). The folder `forecasts` in the branch `data` keeps measurement, Swiss model, MeteoSwiss app and corrected forecast side by side, for later training.
- `.github/workflows/wind.yml`: the schedule
- branch `data`: the saved readings. The folder `stations` keeps every reading of the places with a corrected forecast that share no past, for later training. `problems.json` says why a station is missing.

Readings are unchecked raw data: do not rely on them alone for flying or going out on the water. The credits of all sources are at the bottom of the page.
