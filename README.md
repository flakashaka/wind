# Swiss wind live

Live wind of more than 600 stations in Switzerland, a corrected forecast for lake stations, and the Swiss wind model: https://flakashaka.github.io/wind/

- `app/site`: the page
- `app/collect.mjs`: collects the readings of all stations; GitHub runs it about every 10 to 30 minutes
- Local stations that show their wind on their own page are read in `app/site/sources.js` (`PRIV`, `CLUB`, one short reader each in `LOCAL`); Lake Constance and the Rhine come from the open data of DWD (through Bright Sky) and GeoSphere Austria. A page that changes its layout is skipped and named in `problems.json` or the log, never guessed.
- `app/score.mjs`: writes down the forecasts of the page, waits for the measurements and compares them (`scores.json` in the branch `data`)
- `app/extra.mjs`: about every three hours, loads values the station models need: mountains, inner valleys and places abroad from the Swiss 2 km model, and the wind of ICON-EU, ICON-D2, ECMWF, the AI model AIFS and GFS (`extra.json`, all through Open-Meteo.com, CC BY 4.0). Once a day it also keeps the wind and temperature at 1500, 3000 and 5500 m, snow and soil in the folder `upper`, to test them later.
- `app/stations.mjs`: collected the past readings of lake stations of other networks (OpenWindMap, Zurich lake police, Agrometeo, OASI, ARPA Lombardia) and the old forecasts, to train and test own models. Runs only when started by hand or changed.
- `app/days3.mjs` with `app/models.json`: calculates the five days of every place, with a separate model for each of 29 stations, a corrected wind direction where it was proven to be better, and a general one for the rest. The result is `fc.json`, which the page draws. If the extra values are missing, the older models (`days.json`, `station.json`) step in.
- branch `data`, folder `past`: one file per lake station with everything kept so far, for its chart (every reading for 60 days, then hourly values).
- Strong wind means more than 14 knots (26 km/h) everywhere.
- `app/site/factors.json`: every factor with its meaning, source and test result, and the waiting list.
- `app/field.py`, run by `.github/workflows/map.yml`: reads the wind 10 m above ground directly from the open model files of MeteoSwiss (CC BY, source: MeteoSwiss), ICON-CH1 (1 km) for 33 hours, then ICON-CH2 (2 km) up to five days, for Switzerland and the area around it. The result is the branch `field`, which the tab "Surface wind" shows.
- `app/far.mjs` with `app/far_fit.json`: the days after the Swiss models, about every six hours (`far.json` in the branch `data`). For every station the world model that fitted best in 2026, and for the stations where it follows the real wind well enough a mix of ECMWF IFS, the AI model ECMWF AIFS, GFS, GEM and the usual daily pattern. `far.json` also holds the hours before that and what the same model had said one day before, for the comparison plot; `site/check.json` holds its errors in 2026 (`w`, `wm`) next to those of the Swiss model and ours. `app/further.mjs` collected the old forecasts for that test (5, 6 and 7 days ahead, branch `further`). All through Open-Meteo.com, CC BY 4.0.
- `.github/workflows/clock.yml`: has no timer. A clock outside GitHub can start it, for example every 10 minutes, with a POST to `https://api.github.com/repos/flakashaka/wind/actions/workflows/clock.yml/dispatches` and the body `{"ref":"main"}`.
- When the corrected forecast is shown (`verdict()` in `app/score.mjs`): at least 30 days checked, average error at least 5 % smaller and smaller in at least 95 % of 2000 random redraws, and on strong days hits minus false alarms better in at least 90 % of them, and it follows the real ups and downs (correlation of at least 0.5 and higher than the Swiss model, swings at least two thirds as large as the real ones). `app/follow.json` holds the sums for that. Days 1 to 2 and days 3 to 5 are judged separately, at every run.
- branch `data`, folder `forecasts`: measurement, Swiss model and corrected forecast side by side, hour by hour.
- branch `archive`, written by `app/archive.mjs` and `app/archive.sh`: the permanent record for training again later. Nothing in it is ever overwritten. `measurements/YYYY/`: every reading GitHub saw, of all networks except MeteoSwiss (which has its own open archive), one file per day. `forecasts/YYYY/`: one full set of forecasts per day. The files are compressed with xz. It grows by roughly 175 MB a year.
- `.github/workflows/wind.yml`: the schedule
- branch `data`: the saved readings. The folder `stations` keeps every reading of the places with a corrected forecast that share no past, for later training. `problems.json` says why a station is missing.

All loads from Open-Meteo.com together stay below its free limit of 10,000 places a day and 600 a minute.

Readings are unchecked raw data: do not rely on them alone for flying or going out on the water. The credits of all sources are at the bottom of the page.
