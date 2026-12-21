"""Build index.html, routes/*.gpx and sw.js from tools/index.src.html and tools/data/*.json.
Run from the repository root:  python3 tools/build.py   (needs pyproj)"""
import json, os, glob, html
from pyproj import Transformer

D = "tools/data/"
load = lambda f: json.load(open(D + f, encoding="utf-8"))
EX, CAT, R, TR, MAPS = load("exercises.json"), load("categories.json"), load("routes.json"), load("tracks.json"), load("maps.json")
PODS = load("podcasts.json") if os.path.exists(D + "podcasts.json") else []
VID = load("videos.json") if os.path.exists(D + "videos.json") else {}
AREA = {"Brecon Beacons": "brecon", "Dartmoor": "dartmoor", "Lake District": "lakes"}
LL = Transformer.from_crs(27700, 4326, always_xy=True)

for k, v in VID.items():
    if k in EX: EX[k]["video"] = v

def gpx(r):
    e = lambda s: html.escape(str(s), quote=True)
    pt = lambda tag, c, ind: (f'{ind}<{tag} lat="{c["lat"]}" lon="{c["lon"]}">' + (f'<ele>{c["h"]}</ele>' if c.get("h") else "")
                              + f'<name>{e(c["name"])}</name><desc>OS grid {e(c["gr"])}</desc></{tag}>')
    cp = {c["name"]: c for c in r["cps"]}
    trk = "".join(f'<trkpt lat="{la:.6f}" lon="{lo:.6f}"/>' for lo, la in (LL.transform(x, y) for x, y in r["track"]))
    return "\n".join([
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<gpx version="1.1" creator="Bergen: Hills &amp; BACs prep" xmlns="http://www.topografix.com/GPX/1/1">',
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
    r["track"], r["track_km"], r["leg_kinds"], r["mapid"] = t["track"], t["track_km"], t["legs"], AREA[r["area"]]
    g = gpx(r)
    open(f"routes/{r['id']}.gpx", "w", encoding="utf-8").write(g)
    r["gpx"] = g

data = ("const EX=" + json.dumps(EX, ensure_ascii=False) + ";\nconst EXCAT=" + json.dumps(CAT) + ";\nconst ROUTES="
        + json.dumps(R, ensure_ascii=False, separators=(",", ":")) + ";\nconst MAPS=" + json.dumps(MAPS, separators=(",", ":")) + ";\nconst PODS=" + json.dumps(PODS, ensure_ascii=False, separators=(",", ":")) + ";\n")
src = open("tools/index.src.html", encoding="utf-8").read()
src = src.replace("/*__FEATURES_JS__*/", open("tools/features.js", encoding="utf-8").read()).replace("<!--__FEATURES_HTML__-->", open("tools/features.html", encoding="utf-8").read())
open("index.html", "w", encoding="utf-8").write(src.replace("/*__DATA__*/", data))

core = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "lib/leaflet.js", "lib/leaflet.css", "download.html", "qr.svg", "qr.png"]
shell = core + sorted(glob.glob("fonts/*.woff2")) + sorted(glob.glob("img/bg/*.jpg")) + sorted(glob.glob("routes/*.gpx"))
media = sorted(glob.glob("img/*.jpg")) + sorted(glob.glob("img/heritage/*.jpg")) + sorted(glob.glob("video/*.mp4")) + sorted(glob.glob("video/*.jpg"))
files = shell + media
import hashlib
def digest(fs):
    h = hashlib.sha1()
    for f in fs:
        h.update(f.encode()); h.update(open(f, "rb").read())
    return h.hexdigest()[:10]
ver, mver = digest(shell[1:]), digest(media)
sw = (open("tools/sw.src.js", encoding="utf-8").read().replace("/*__FILES__*/[]", json.dumps(shell))
      .replace("/*__MEDIA__*/[]", json.dumps(media)).replace("__VER__", ver).replace("__MVER__", mver))
open("sw.js", "w", encoding="utf-8").write(sw)
print(f"version {ver}, index.html {os.path.getsize('index.html')//1024} KB, {len(R)} routes, {sum(1 for e in EX.values() if 'video' in e)} videos, sw caches {len(shell)} shell + {len(media)} media files ({sum(os.path.getsize(f) for f in files)//1024} KB), media {mver}")
