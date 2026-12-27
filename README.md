# Swiss wind live

Live wind of more than 600 stations in Switzerland, a corrected forecast for lake stations, and the Swiss wind model: https://flakashaka.github.io/wind/

- `app/site`: the page
- `app/collect.mjs`: collects the readings of all stations; GitHub runs it about every 10 to 30 minutes
- `app/score.mjs`: writes down the forecasts of the page, waits for the measurements and compares them (`scores.json` in the branch `data`)
- `app/app.mjs`: loads the open forecast behind the MeteoSwiss app (CC BY, source: MeteoSwiss) and keeps the points at the lake stations (`app.json`). The folder `forecasts` in the branch `data` keeps measurement, Swiss model, MeteoSwiss app and corrected forecast side by side, for later training.
- `.github/workflows/wind.yml`: the schedule
- branch `data`: the saved readings. The folder `stations` keeps every reading of the places with a corrected forecast that share no past, for later training. `problems.json` says why a station is missing.

Readings are unchecked raw data: do not rely on them alone for flying or going out on the water. The credits of all sources are at the bottom of the page.
