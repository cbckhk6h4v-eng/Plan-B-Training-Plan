"""Write tools/data/climb.json: metres of climb on each leg of every route, so start times and "expected back" times count it all.
Run from the repository root after changing a route:  python3 tools/maps/climb.py   (needs numpy, pillow, pyproj)

Heights are read every 50 m along the route's track from Terrain Tiles at zoom 13, the same source as maps/<area>/heights.bin.
They flatten summits, so a checkpoint's known height is blended in over the 300 m around it, and rises under 10 m are ignored
(the same rule as hgtClimb in tools/hill.js). Where the route's own note gives more ascent, the legs are scaled up to it:
a start time that's too early is safe, and one that's too late isn't."""
import json, io, math, re, urllib.request
import numpy as np
from PIL import Image
from pyproj import Transformer

Z = 13
# The track cuts straight across hillsides here, but you walk the valley trail, so only the net rise of a straight leg counts.
VALLEY = {"elan-reservoirs"}
load = lambda f: json.load(open("tools/data/" + f, encoding="utf-8"))
tiles = {}

def tile(x, y):
    if (x, y) not in tiles:
        raw = urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png", timeout=60).read()
        im = np.asarray(Image.open(io.BytesIO(raw)).convert("RGB")).astype(np.float64)
        tiles[x, y] = im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768
    return tiles[x, y]

def height(T, e, n):
    lon, lat = T.transform(e, n)
    r = math.radians(lat)
    px, py = (lon + 180) / 360 * 2**Z * 256 - .5, (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * 2**Z * 256 - .5
    i, j = math.floor(px), math.floor(py)
    u, v = px - i, py - j
    h = lambda a, b: tile(a // 256, b // 256)[b % 256, a % 256]
    return h(i, j) * (1 - u) * (1 - v) + h(i + 1, j) * u * (1 - v) + h(i, j + 1) * (1 - u) * v + h(i + 1, j + 1) * u * v

def match(line, cps):
    """Which point of the line is each checkpoint, in order (hillIndex in tools/hill.js)."""
    cost = lambda i, j: (line[j][0] - cps[i]["E"]) ** 2 + (line[j][1] - cps[i]["N"]) ** 2
    best, back = [cost(0, 0)] + [math.inf] * (len(line) - 1), []
    for i in range(1, len(cps)):
        nb, fr, b, bj = [math.inf] * len(line), [0] * len(line), math.inf, 0
        for j in range(1, len(line)):
            if best[j - 1] < b: b, bj = best[j - 1], j - 1
            nb[j], fr[j] = b + cost(i, j), bj
        best = nb; back.append(fr)
    ix = [len(line) - 1]
    for fr in reversed(back): ix.insert(0, fr[ix[0]])
    return ix

def climb(T, line, h0, h1, net):
    H, D, s = [height(T, *line[0])], [0], 0
    for p, q in zip(line, line[1:]):
        d = math.dist(p, q); n = max(1, math.ceil(d / 50))
        for k in range(1, n + 1):
            H.append(height(T, p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)); D.append(s + d * k / n)
        s += d
    w, o0, o1 = min(300, s / 2 or 1), (h0 - H[0] if h0 else 0), (h1 - H[-1] if h1 else 0)
    H = [h + o0 * max(0, 1 - d / w) + o1 * max(0, 1 - (s - d) / w) for h, d in zip(H, D)]
    if net: return max(0, H[-1] - H[0])
    ref, up = H[0], 0
    for i, h in enumerate(H):
        if abs(h - ref) >= 10 or i == len(H) - 1: up += max(0, h - ref); ref = h
    return up

out, tracks = {}, load("tracks.json")
for r in load("routes.json"):
    T = Transformer.from_crs(29903 if r.get("grid") == "ie" else 27700, 4326, always_xy=True)
    t, at = tracks[r["id"]], {c["name"]: c for c in r["cps"]}
    cps = [at[n] for n in r["pts"]]; ix = match(t["track"], cps)
    up = [climb(T, t["track"][a:b + 1], p.get("h"), q.get("h"), r["id"] in VALLEY and k == "straight")
          for a, b, p, q, k in zip(ix, ix[1:], cps, cps[1:], t["legs"])]
    m = re.search(r"(?:about|roughly) ([\d,]+) m of ascent", r["path_note"]); said = int(m[1].replace(",", "")) if m else 0
    f = max(1, said / sum(up))
    out[r["id"]] = [round(u * f) for u in up]
    print(f'{r["id"]:20}{sum(up):6.0f} m measured{said:6} m stated ->{sum(out[r["id"]]):6} m', out[r["id"]])
json.dump(out, open("tools/data/climb.json", "w", encoding="utf-8"), separators=(",", ":"))
