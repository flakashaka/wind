"""Wind 10 m above ground of the Swiss weather models for the tab "Surface wind", also outside Switzerland.

Reads the open files of MeteoSwiss directly: ICON-CH1 (1 km) hour by hour for 33 hours, then ICON-CH2 (2 km)
every three hours up to five days. Usage: field.py <folder>. In the folder:
  latest.json      runs, times, number of ICON-CH1 hours, box
  h/<hour>.json    the map of one hour (hours since 1970), east and north part of the wind in one byte each
  s/<i>-<j>.json   wind speed of all hours for a small tile, for the bars of a chosen place
  all.json         everything at once, coarse: shown until the fine map is there
Nothing is done when the newest run is already there. Source: MeteoSwiss, CC BY.
"""
import base64, datetime as dt, gzip, json, math, os, shutil, subprocess, sys, tempfile, time, urllib.request
from concurrent.futures import ThreadPoolExecutor


def tools():
    """only loaded when there is a new run, in a separate place, so that nothing collides with the tools of the computer"""
    global ec, np, cKDTree
    if not os.environ.get("FIELD_TOOLS"):
        v = tempfile.mkdtemp()
        subprocess.run([sys.executable, "-m", "venv", v], check=True)
        subprocess.run([v + "/bin/pip", "install", "-q", "numpy", "scipy", "eccodes", "eccodeslib"], check=True)
        sys.stdout.flush()
        os.execve(v + "/bin/python", [v + "/bin/python", os.path.abspath(__file__), *sys.argv[1:]], {**os.environ, "FIELD_TOOLS": "1"})
    import eccodes as ec
    import numpy as np
    from scipy.spatial import cKDTree


W, S, E, N = 4.9, 45.2, 11.5, 48.3
OUT = sys.argv[1]
API = "https://data.geo.admin.ch/api/stac/v1/"
CID = "ch.meteoschweiz.ogd-forecasting-icon-ch%d"
FINE, FAR, ALL, TILE, KX = 400, 200, 100, 20, 111.2 * math.cos(math.radians(46.8))
UTC = dt.timezone.utc


def get(url, body=None, tries=4):
    for i in range(tries):
        try:
            r = urllib.request.Request(url, json.dumps(body).encode() if body else None, {"User-Agent": "swiss-wind-live", **({"Content-Type": "application/json"} if body else {})})
            with urllib.request.urlopen(r, timeout=120) as f:
                return f.read()
        except Exception as e:
            if i == tries - 1:
                raise RuntimeError(f"{url.split('?')[0]}: {type(e).__name__} {e}")
            time.sleep(8 * (i + 1))


def items(m, var, hours, since):
    """run -> link of the file with the given forecast hour"""
    d = json.loads(get(API + "search", {"collections": [CID % m], "forecast:reference_datetime": since + "/..", "forecast:variable": var,
                                        "forecast:perturbed": False, "forecast:horizon": f"P{hours // 24}DT{hours % 24:02d}H00M00S", "limit": 100}))
    return {f["properties"]["forecast:reference_datetime"]: next(iter(f["assets"].values()))["href"] for f in d["features"]}


def fields(raw):
    """(WMO code, values) of every message of a GRIB file"""
    with tempfile.NamedTemporaryFile() as t:
        t.write(raw); t.flush()
        with open(t.name, "rb") as f:
            while (h := ec.codes_grib_new_from_file(f)) is not None:
                yield tuple(ec.codes_get_long(h, k) for k in ("discipline", "parameterCategory", "parameterNumber")), ec.codes_get_values(h)
                ec.codes_release(h)


merc = lambda la: np.log(np.tan(np.pi / 4 + np.radians(la) / 2))


def grid(nx):
    """even columns, rows even on a web map, the first row is the northern one"""
    ny = round(nx * float(merc(N) - merc(S)) / math.radians(E - W))
    y = merc(N) - (np.arange(ny) + .5) / ny * (merc(N) - merc(S))
    return W + (np.arange(nx) + .5) / nx * (E - W), np.degrees(2 * np.arctan(np.exp(y)) - np.pi / 2), ny


def finder(m):
    """for a number of columns: which model cells make each square, and their weights"""
    a = json.loads(get(API + "collections/" + CID % m))["assets"]
    c = dict(fields(get(next(v["href"] for k, v in a.items() if k.startswith("horizontal_constants")))))
    lat, lon = c[(0, 191, 1)], c[(0, 191, 2)]
    if np.nanmax(np.abs(lat)) < 2:
        lat, lon = np.degrees(lat), np.degrees(lon)
    near = np.where((lon > W - .1) & (lon < E + .1) & (lat > S - .1) & (lat < N + .1))[0]
    if len(near) < 20000:
        raise RuntimeError(f"only {len(near)} cells of ICON-CH{m} in the box")
    tree, done = cKDTree(np.c_[lon[near] * KX, lat[near] * 111.2]), {}

    def at(v, nx):
        if nx not in done:
            lo, la, ny = grid(nx)
            X, Y = np.meshgrid(lo * KX, la * 111.2)
            d, i = tree.query(np.c_[X.ravel(), Y.ravel()], k=3)
            w = 1 / (d + .05) ** 2
            done[nx] = near[i], w / w.sum(1, keepdims=True), ny
        i, w, ny = done[nx]
        return (v[i] * w).sum(1).reshape(ny, nx) * 3.6
    return at


def pack(a):
    """ten times the root of the km/h in one byte (fine steps in light wind, up to 161 km/h), as differences along a row, gzip, base64"""
    q = np.clip(np.round(np.sign(a) * np.sqrt(np.abs(a)) * 10), -127, 127).astype(np.int16)
    return base64.b64encode(gzip.compress((np.diff(q, axis=-1, prepend=0) & 255).astype(np.uint8).tobytes(), 9, mtime=0)).decode()


def write(name, o):
    p = os.path.join(OUT, name)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as f:
        json.dump(o, f, separators=(",", ":"))


def main():
    now = dt.datetime.now(UTC)
    since = (now - dt.timedelta(hours=20)).strftime("%Y-%m-%dT%H:00:00Z")
    try:
        old = json.load(open(os.path.join(OUT, "latest.json")))
    except Exception:
        old = {}
    # the newest run is complete when the last hour of the last variable is there
    run = {m: max(items(m, "V_10M", last, since), default=None) for m, last in ((1, 33), (2, 120))}
    if not run[1] or not run[2]:
        raise RuntimeError(f"no complete run in the last 20 hours: {run}")
    if old.get("v") == 1 and old["run"] == [run[1], run[2]]:
        print("nothing new,", run)
        return False
    tools()
    hour = lambda t: int(t.timestamp()) // 3600
    t0 = {m: hour(dt.datetime.fromisoformat(run[m].replace("Z", "+00:00"))) for m in run}
    first, end1 = hour(now) - 1, t0[1] + 33
    want = {1: [h for h in range(max(first, t0[1]), end1 + 1)], 2: [h for h in range(t0[2], t0[2] + 121) if h > end1 and h % 3 == 0]}
    fine, small = {}, {}
    for m in (1, 2):
        at = finder(m)

        def one(h, m=m):
            uv = []
            for var in ("U_10M", "V_10M"):
                url = items(m, var, h - t0[m], run[m]).get(run[m])
                if not url:
                    raise RuntimeError(f"ICON-CH{m} {var} +{h - t0[m]} h of {run[m]} is missing")
                uv.append(next(fields(get(url)))[1])
            return h, uv
        with ThreadPoolExecutor(3) as pool:
            for h, uv in pool.map(one, want[m]):
                if m == 1:
                    fine[h] = [at(v, FINE) for v in uv]
                small[h] = [at(v, FAR) for v in uv]
                if m == 2:
                    fine[h] = small[h]
        print(f"ICON-CH{m} {run[m]}: {len(want[m])} hours", flush=True)
    ts = sorted(fine)
    speed = max(float(np.hypot(*fine[h]).max()) for h in ts)
    if not 5 < speed < 300 or any(np.isnan(x).any() for h in ts for x in fine[h]):
        raise RuntimeError(f"values look wrong, highest {speed}")
    shutil.rmtree(os.path.join(OUT, "h"), ignore_errors=True); shutil.rmtree(os.path.join(OUT, "s"), ignore_errors=True)
    for h in ts:
        u, v = fine[h]
        write(f"h/{h}.json", {"nx": u.shape[1], "ny": u.shape[0], "u": pack(u), "v": pack(v)})
    sp = np.array([np.hypot(*small[h]) for h in ts])
    ny = sp.shape[1]
    for j in range(0, ny, TILE):
        for i in range(0, FAR, TILE):
            a = sp[:, j:j + TILE, i:i + TILE]
            write(f"s/{i // TILE}-{j // TILE}.json", {"nx": a.shape[2], "ny": a.shape[1], "a": pack(np.moveaxis(a, 0, 2))})
    meta = {"v": 1, "at": int(time.time() * 1000), "run": [run[1], run[2]], "t": ts, "n": len(want[1]), "box": [W, S, E, N], "far": [FAR, ny], "tile": TILE}
    ca = grid(ALL)[2]
    at = [np.minimum(np.arange(ny) * ca // ny, ca - 1), np.arange(FAR) * ALL // FAR]
    cnt = np.zeros((ca, ALL)); np.add.at(cnt, (at[0][:, None], at[1][None]), 1)

    def coarse(x):
        o = np.zeros((ca, ALL)); np.add.at(o, (at[0][:, None], at[1][None]), x)
        return o / cnt
    write("all.json", {**meta, "nx": ALL, "ny": ca, "u": pack(np.array([coarse(small[h][0]) for h in ts])), "w": pack(np.array([coarse(small[h][1]) for h in ts]))})
    write("latest.json", meta)
    print("highest wind", round(speed), "km/h,", len(ts), "hours, all.json", os.path.getsize(os.path.join(OUT, "all.json")) // 1024, "KB, map of one hour", os.path.getsize(os.path.join(OUT, f"h/{ts[0]}.json")) // 1024, "KB")
    return True


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    log = os.path.join(OUT, "problem.json")
    try:
        new = main()
        if os.path.exists(log):
            os.unlink(log); new = True
    except Exception as e:
        # the last good maps stay; the reason is written down
        why = str(e)[:300]; print("::warning::" + why)
        try: same = json.load(open(log))["why"] == why
        except Exception: same = False
        new = not same
        write("problem.json", {"at": int(time.time() * 1000), "why": why})
    if os.environ.get("GITHUB_OUTPUT"):
        open(os.environ["GITHUB_OUTPUT"], "a").write(f"new={int(new)}\n")
