"""Build index.html, routes/*.gpx and sw.js from tools/index.src.html and tools/data/*.json.
Run from the repository root:  python3 tools/build.py   (needs pyproj)"""
import json, os, glob, html, hashlib
from pyproj import Transformer

D = "tools/data/"
load = lambda f: json.load(open(D + f, encoding="utf-8"))
EX, CAT, R, TR, MAPS, UP = load("exercises.json"), load("categories.json"), load("routes.json"), load("tracks.json"), load("maps.json"), load("climb.json")
PODS = load("podcasts.json") if os.path.exists(D + "podcasts.json") else []
VID = load("videos.json") if os.path.exists(D + "videos.json") else {}
AREA = {"Brecon Beacons": "brecon", "Dartmoor": "dartmoor", "Lake District": "lakes"}
LL = Transformer.from_crs(27700, 4326, always_xy=True)
LLIE = Transformer.from_crs(29903, 4326, always_xy=True)  # Irish Grid, for routes in Northern Ireland

for k, v in VID.items():
    if k in EX: EX[k]["video"] = v

def gpx(r):
    e = lambda s: html.escape(str(s), quote=True)
    pt = lambda tag, c, ind: (f'{ind}<{tag} lat="{c["lat"]}" lon="{c["lon"]}">' + (f'<ele>{c["h"]}</ele>' if c.get("h") else "")
                              + f'<name>{e(c["name"])}</name><desc>{"Irish grid" if c.get("grid") == "ie" else "OS grid"} {e(c["gr"])}</desc></{tag}>')
    cp = {c["name"]: c for c in r["cps"]}
    trk = "".join(f'<trkpt lat="{la:.6f}" lon="{lo:.6f}"/>' for lo, la in ((LLIE if r.get("grid") == "ie" else LL).transform(x, y) for x, y in r["track"]))
    return "\n".join([
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<gpx version="1.1" creator="Bergen: TAB Prep" xmlns="http://www.topografix.com/GPX/1/1">',
        f'  <metadata><name>{e(r["name"])} ({e(r["area"])})</name><desc>Checkpoints, a checkpoint-to-checkpoint route, and a track that follows mapped paths where they exist '
        f'(straight lines where the ground is pathless). Navigate with {e(r["map"])} and a compass.</desc></metadata>',
        *[pt("wpt", c, "  ") for c in r["cps"]],
        f'  <rte><name>{e(r["name"])} checkpoints</name>', *[pt("rtept", cp[n], "    ") for n in r["pts"]], "  </rte>",
        f'  <trk><name>{e(r["name"])} track</name><trkseg>{trk}</trkseg></trk>',
        "</gpx>"])

os.makedirs("routes", exist_ok=True)
for r in R:
    r.pop("gpx", None)
    t = TR[r["id"]]
    r["track"], r["track_km"], r["leg_kinds"] = t["track"], t["track_km"], t["legs"]
    r["climb"] = UP[r["id"]]  # metres up on each leg, from tools/maps/climb.py
    assert len(r["climb"]) == len(r["legs"]), r["id"] + ": run tools/maps/climb.py"
    r["mapid"] = r.get("mapid") or AREA.get(r["area"])  # None: no offline map for this route
    g = gpx(r)
    open(f"routes/{r['id']}.gpx", "w", encoding="utf-8").write(g)
    r["gpx"] = g

# A short hash of each map area's tiles and heights, so the app can tell when a map saved on a phone is out of date
for a, m in MAPS.items():
    h = hashlib.sha1()
    for f in sorted(p for p in glob.glob(f"maps/{a}/**/*", recursive=True) if os.path.isfile(p)):
        h.update(f.encode()); h.update(open(f, "rb").read())
    m["v"] = h.hexdigest()[:8]

data = ("const EX=" + json.dumps(EX, ensure_ascii=False) + ";\nconst EXCAT=" + json.dumps(CAT) + ";\nconst ROUTES="
        + json.dumps(R, ensure_ascii=False, separators=(",", ":")) + ";\nconst MAPS=" + json.dumps(MAPS, separators=(",", ":")) + ";\nconst PODS=" + json.dumps(PODS, ensure_ascii=False, separators=(",", ":")) + ";\n")
src = open("tools/index.src.html", encoding="utf-8").read()
src = src.replace("/*__UNITS_JS__*/", open("tools/units.js", encoding="utf-8").read())
for mark, f in (("/*__POSES_JS__*/", "poses.js"), ("/*__FITNESS_JS__*/", "fitness.js"), ("/*__COACH_JS__*/", "coach.js"), ("/*__MAPVIEW_JS__*/", "mapview.js"), ("/*__HILL_JS__*/", "hill.js"), ("/*__SAVER_JS__*/", "saver.js"), ("/*__QUIZ_JS__*/", "quiz.js"), ("/*__DAYEND_JS__*/", "dayend.js"), ("/*__LOG_JS__*/", "log.js"), ("/*__PLATFORM_JS__*/", "platform.js"), ("<!--__PLATFORM_HTML__-->", "platform.html")):
    src = src.replace(mark, open("tools/" + f, encoding="utf-8").read())
src = src.replace("/*__FEATURES_JS__*/", open("tools/features.js", encoding="utf-8").read() + open("tools/rehab.js", encoding="utf-8").read() + open("tools/robust.js", encoding="utf-8").read() + open("tools/adapt.js", encoding="utf-8").read()).replace("<!--__FEATURES_HTML__-->", open("tools/features.html", encoding="utf-8").read())

# Content Security Policy: only Bergen's own files and inline scripts whose exact text is hashed below can run,
# and the only outside connections allowed are the MET Norway forecast and Spotify podcast embeds.
import re, base64
CSP_RE = re.compile(r'\n?<meta (http-equiv="Content-Security-Policy"|name="referrer")[^>]*>')
def with_csp(page, connect="", frame="'none'"):
    page = CSP_RE.sub("", page)
    hashes = " ".join("'sha256-" + base64.b64encode(hashlib.sha256(m.encode()).digest()).decode() + "'"
                      for m in re.findall(r"<script>(.*?)</script>", page, re.S))
    csp = ("default-src 'self'; script-src 'self' " + hashes + "; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
           "media-src 'self' blob:; font-src 'self'; connect-src 'self'" + connect + "; frame-src " + frame + "; "
           "worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'")
    return page.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="' + csp + '">\n<meta name="referrer" content="no-referrer">', 1)
open("index.html", "w", encoding="utf-8").write(with_csp(src.replace("/*__DATA__*/", data), " https://api.met.no", "https://open.spotify.com"))
dl = open("download.html", encoding="utf-8").read()
open("download.html", "w", encoding="utf-8").write(with_csp(dl))

core = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "lib/leaflet.js", "lib/leaflet.css", "download.html", "qr.svg", "qr.png"]
shell = core + sorted(glob.glob("fonts/*.woff2")) + sorted(glob.glob("img/bg/*.jpg")) + sorted(glob.glob("routes/*.gpx"))
media = sorted(glob.glob("img/*.jpg")) + sorted(glob.glob("img/heritage/*.jpg")) + sorted(glob.glob("video/*.mp4")) + sorted(glob.glob("video/*.jpg"))
files = shell + media
def digest(fs):
    h = hashlib.sha1()
    for f in fs:
        h.update(f.encode()); h.update(open(f, "rb").read())
    return h.hexdigest()[:10]
ver, mver = digest(shell[1:]), digest(media)
sw = (open("tools/sw.src.js", encoding="utf-8").read().replace("/*__FILES__*/[]", json.dumps(shell))
      .replace("/*__MEDIA__*/{}", json.dumps({f: hashlib.sha1(open(f, "rb").read()).hexdigest() for f in media})).replace("__VER__", ver).replace("__MVER__", mver))
open("sw.js", "w", encoding="utf-8").write(sw)
print(f"version {ver}, index.html {os.path.getsize('index.html')//1024} KB, {len(R)} routes, {sum(1 for e in EX.values() if 'video' in e)} videos, sw caches {len(shell)} shell + {len(media)} media files ({sum(os.path.getsize(f) for f in files)//1024} KB), media {mver}")
