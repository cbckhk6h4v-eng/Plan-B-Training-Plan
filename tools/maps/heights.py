"""Write maps/<area>/heights.bin: ground heights on a 50 m grid, so the route card can work out climb with no signal.
Run from the repository root:  python3 tools/maps/heights.py [AREA...]   (needs numpy, pillow, pyproj)

Format: little-endian uint16, (height in metres + 100) x 10, rows from south to north, columns from west to east.
The first value sits on the south-west corner (x0, y0) of the area in tools/data/maps.json, on that area's own grid.
Elevation is Terrain Tiles at zoom 13, the same source as the contours."""
import sys, os, io, json, math, urllib.request
import numpy as np
from PIL import Image
from pyproj import Transformer

Z, STEP = 13, 50
P = "tools/data/maps.json"
MAPS = json.load(open(P, encoding="utf-8"))
tiles = {}

def tile(x, y):
    if (x, y) not in tiles:
        raw = urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png", timeout=60).read()
        im = np.asarray(Image.open(io.BytesIO(raw)).convert("RGB")).astype(np.float64)
        tiles[x, y] = im[..., 0] * 256 + im[..., 1] + im[..., 2] / 256 - 32768
    return tiles[x, y]

for a in sys.argv[1:] or MAPS:
    m = MAPS[a]
    T = Transformer.from_crs(29903 if m.get("grid") == "ie" else 27700, 4326, always_xy=True)
    E, N = np.meshgrid(np.arange(m["x0"], m["x1"] + 1, STEP), np.arange(m["y0"], m["y1"] + 1, STEP))
    lon, lat = T.transform(E, N)
    r = np.radians(lat)
    px = (lon + 180) / 360 * 2**Z * 256 - .5
    py = (1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * 2**Z * 256 - .5
    x0, y0 = int(px.min() // 256), int(py.min() // 256)
    x1, y1 = int((px.max() + 1) // 256), int((py.max() + 1) // 256)
    big = np.block([[tile(x, y) for x in range(x0, x1 + 1)] for y in range(y0, y1 + 1)])
    px, py = px - x0 * 256, py - y0 * 256
    i, j = np.floor(px).astype(int), np.floor(py).astype(int)
    u, v = px - i, py - j
    h = big[j, i] * (1 - u) * (1 - v) + big[j, i + 1] * u * (1 - v) + big[j + 1, i] * (1 - u) * v + big[j + 1, i + 1] * u * v
    np.round((np.clip(h, -90, 6000) + 100) * 10).astype("<u2").tofile(f"maps/{a}/heights.bin")
    size = lambda skip: sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(f"maps/{a}") for f in fs if f != skip)
    print(a, h.shape, f"{h.min():.0f} to {h.max():.0f} m", os.path.getsize(f"maps/{a}/heights.bin"), "bytes; tiles", size("heights.bin"), "listed", m["bytes"])
    m["bytes"] = size(None)
json.dump(MAPS, open(P, "w", encoding="utf-8"), indent=1)
