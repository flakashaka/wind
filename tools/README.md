# Daily readings from station charts

The stations of meteoBase (Ipsach, Twann) show their last 24 hours only as a chart, and they do not answer GitHub's computers. Once a day the public page is opened once, a picture of it is taken, and `read_chart.py` turns the curves into numbers (every 10 minutes, about 0.5 km/h exact). They go to `readings/YYYY-MM.csv`.
