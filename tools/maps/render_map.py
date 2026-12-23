"""Render an offline topographic map for one area on the British National Grid (or the Irish Grid for areas in areas.GRID).
Data: Overture Maps (OpenStreetMap-derived, ODbL) + Mapzen/AWS Terrain Tiles (elevation).
Usage: python3 render_map.py AREA RES_M OUT.png [labels_scale]
"""
import sys, math, numpy as np, pyarrow.parquet as pq, shapely, warnings
sys.path.insert(0, '/home/user/scripts')
from areas import AREAS, epsg
from pyproj import Transformer
from scipy.ndimage import map_coordinates, gaussian_filter
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patheffects as pe
from matplotlib.collections import LineCollection, PatchCollection
from matplotlib.path import Path
from matplotlib.patches import PathPatch
warnings.filterwarnings("ignore")

area, RES, OUT = sys.argv[1], float(sys.argv[2]), sys.argv[3]
LS = 1.0
OV = RES >= 10   # overview render: fewer contours and labels
W = "/home/user/work/"
_, X0, X1, Y0, Y1 = AREAS[area]
TO = Transformer.from_crs(4326, epsg(area), always_xy=True)
FROM = Transformer.from_crs(epsg(area), 4326, always_xy=True)
PX_W, PX_H = int((X1 - X0) / RES), int((Y1 - Y0) / RES)
DPI = 100
PT = 72 / DPI   # 1 px in points
lw = lambda px: px * PT * LS  # line widths given in output px at base res

fig = plt.figure(figsize=(PX_W / DPI, PX_H / DPI), dpi=DPI)
ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(X0, X1); ax.set_ylim(Y0, Y1); ax.axis("off")
fig.patch.set_facecolor("#f6f3e8")

def proj(g):
    return shapely.transform(g, lambda c: np.column_stack(TO.transform(c[:, 0], c[:, 1])))

def load(t, cols=None):
    tb = pq.read_table(W + f"{area}_{t}.parquet").to_pandas()
    tb["g"] = [proj(shapely.from_wkb(b)) for b in tb.geometry]
    return tb

def name(r):
    n = r.get("names")
    return n["primary"] if isinstance(n, dict) and n.get("primary") else None

def polys(g):
    if g.geom_type == "Polygon": return [g]
    if g.geom_type == "MultiPolygon": return list(g.geoms)
    return []

def lines(g):
    if g.geom_type == "LineString": return [np.asarray(g.coords)]
    if g.geom_type == "MultiLineString": return [np.asarray(x.coords) for x in g.geoms]
    if g.geom_type in ("Polygon", "MultiPolygon"):
        return [np.asarray(p.exterior.coords) for p in polys(g)]
    return []

def fill(geoms, fc, ec="none", lwpx=0, z=1, alpha=1, hatch=None):
    paths = []
    for g in geoms:
        for p in polys(g):
            verts = [np.asarray(p.exterior.coords)] + [np.asarray(i.coords) for i in p.interiors]
            codes = []
            for v in verts:
                c = np.full(len(v), Path.LINETO); c[0] = Path.MOVETO; codes.append(c)
            paths.append(Path(np.concatenate(verts), np.concatenate(codes)))
    if not paths: return
    from matplotlib.path import Path as P
    big = P.make_compound_path(*paths)
    ax.add_patch(PathPatch(big, fc=fc, ec=ec, lw=lw(lwpx), zorder=z, alpha=alpha, hatch=hatch))

def stroke(geoms, color, lwpx, z, dash=None, alpha=1, cap="round"):
    segs = [l for g in geoms for l in lines(g)]
    if not segs: return
    lc = LineCollection(segs, colors=color, linewidths=lw(lwpx), zorder=z, alpha=alpha, capstyle=cap, joinstyle="round")
    if dash: lc.set_linestyle((0, tuple(d * LS for d in dash)))
    ax.add_collection(lc)

HALO = [pe.withStroke(linewidth=2.6 * PT * 2, foreground="#fbf9f1")]
def label(x, y, s, size, color="#222", weight="normal", style="normal", ha="center", va="center", z=40, rot=0):
    if not (X0 < x < X1 and Y0 < y < Y1): return
    ax.text(x, y, s, fontsize=size * LS * PT * 1.0, color=color, weight=weight, style=style, ha=ha, va=va,
            zorder=z, rotation=rot, path_effects=HALO, family="DejaVu Sans")

# ---------- relief ----------
d = np.load(W + f"dem/{area}.npz"); M, tx0, ty0, Z = d["M"], int(d["x0"]), int(d["y0"]), int(d["z"])
STEP = 10.0
ex = np.arange(X0, X1 + STEP, STEP); ny = np.arange(Y0, Y1 + STEP, STEP)
EE, NN = np.meshgrid(ex, ny)
lon, lat = FROM.transform(EE.ravel(), NN.ravel())
px = ((np.array(lon) + 180) / 360 * 2 ** Z - tx0) * 256
r = np.radians(np.array(lat))
py = ((1 - np.log(np.tan(r) + 1 / np.cos(r)) / math.pi) / 2 * 2 ** Z - ty0) * 256
H = map_coordinates(M, [py - 0.5, px - 0.5], order=3, mode="nearest").reshape(EE.shape)
H = gaussian_filter(np.maximum(H, 0), 2.0)  # sea and DEM voids read below 0
# hillshade (sun from NW)
gy, gx = np.gradient(H, STEP)
slope = np.arctan(np.hypot(gx, gy) * 1.4); aspect = np.arctan2(-gx, gy)
az, alt = math.radians(315), math.radians(45)
hs = np.sin(alt) * np.cos(slope) + np.cos(alt) * np.sin(slope) * np.cos(az - aspect - math.pi / 2)
shade = np.clip(1 - hs, 0, 1)
rgba = np.zeros(H.shape + (4,)); rgba[..., :3] = [0.30, 0.26, 0.20]; rgba[..., 3] = np.clip((shade - 0.25) * 0.55, 0, 0.35)
ax.imshow(rgba, extent=(X0 - STEP / 2, X1 + STEP / 2, Y0 - STEP / 2, Y1 + STEP / 2), origin="lower", zorder=2, interpolation="bilinear")

# ---------- land ----------
plt.rcParams["hatch.color"] = "#8fbbe0"; plt.rcParams["hatch.linewidth"] = 0.5 * LS
land = load("land"); lu = load("land_use")
cls = land["class"]
fill(land[cls.isin(["wood", "forest"])].g, "#c9e0b0", "#9cc283", 0.6, z=3)
fill(land[cls.isin(["heath", "scrub"])].g, "#e9e4c6", z=3, alpha=.8)
fill(land[cls == "wetland"].g, "none", "#7fb0d8", 0, z=4, hatch="--", alpha=.45)
fill(land[cls.isin(["scree", "shingle"])].g, "#e3e0da", z=3)
fill(land[cls.isin(["bare_rock", "rock"])].g, "#d9d5cf", z=3)
fill(lu[lu["class"].isin(["residential", "farmyard"])].g, "#e4ded6", z=3)

# ---------- contours ----------
lo, hi = math.floor(H.min() / 10) * 10, math.ceil(H.max() / 10) * 10
minor = [v for v in range(int(lo), int(hi) + 1, 10) if v % 50]
major = [v for v in range(int(lo), int(hi) + 1, 10) if v % 50 == 0]
if OV:   # overview: 50 m only + 250 index
    minor = [v for v in major if v % 250]; major = [v for v in major if v % 250 == 0]
ax.contour(EE, NN, H, levels=minor, colors="#c79a62", linewidths=lw(0.55), zorder=5, alpha=.85)
cs = ax.contour(EE, NN, H, levels=major, colors="#b07a3c", linewidths=lw(1.1), zorder=5)
ax.clabel(cs, fmt="%d", fontsize=7 * LS * PT * 1.3, inline=True, inline_spacing=2, colors="#9a6a32")

# ---------- water ----------
wat = load("water"); wc = wat["class"]
gt = wat.g.apply(lambda g: g.geom_type)
fill(wat[gt.isin(["Polygon", "MultiPolygon"])].g, "#b5d9f2", "#4f97cf", 0.8, z=8)
stroke(wat[(gt == "LineString") & wc.isin(["stream", "ditch", "drain"])].g, "#4f97cf", 0.9, 8)
stroke(wat[(gt == "LineString") & wc.isin(["river", "canal"])].g, "#4f97cf", 2.2, 8)

# ---------- cliffs, barriers ----------
stroke(land[cls == "cliff"].g, "#5d5248", 1.6, 9)
inf = load("infrastructure"); ic = inf["class"]
stroke(inf[ic.isin(["wall", "fence", "hedge"]) & inf.g.apply(lambda g: g.geom_type == "LineString")].g, "#8c8579", 0.6, 9, alpha=.7)
stroke(inf[ic.isin(["minor_line", "power_line", "line"])].g, "#6d6d6d", 0.7, 9, dash=(6, 3), alpha=.6)

# ---------- roads and paths ----------
seg = load("segment"); sc = seg["class"]; st = seg["subtype"]
roads_major = sc.isin(["motorway", "trunk", "primary"]); roads_sec = sc.isin(["secondary", "tertiary"])
roads_min = sc.isin(["unclassified", "residential", "living_street"]); serv = sc.isin(["service"])
stroke(seg[roads_major].g, "#7a5a3a", 5.2, 11); stroke(seg[roads_major].g, "#f2a65a", 3.8, 12)
stroke(seg[roads_sec].g, "#7a6a4a", 4.2, 11); stroke(seg[roads_sec].g, "#fbd77b", 2.9, 12)
stroke(seg[roads_min | serv].g, "#857a66", 3.0, 11); stroke(seg[roads_min | serv].g, "#ffffff", 1.9, 12)
stroke(seg[sc == "track"].g, "#7a5a2e", 1.5, 13, dash=(5, 2.5))
stroke(seg[sc == "bridleway"].g, "#2f8a3a", 1.4, 13, dash=(4, 2.5))
stroke(seg[sc.isin(["path", "footway", "steps", "cycleway", "pedestrian", "unknown"]) & (st == "road")].g, "#c0392b", 1.3, 13, dash=(3.5, 2.2))
stroke(seg[st == "rail"].g, "#333", 1.6, 13)


# ---------- firing ranges ----------
rng = lu[(lu["subtype"] == "military") & lu["class"].isin(["training_area", "range", "danger_area"])]
fill(rng.g, "#d23c3c", z=6, alpha=.06)
stroke(rng.g, "#d23c3c", 2.4, 19, dash=(8, 4), alpha=.8)
for _, p in rng.iterrows():
    nm = name(p)
    if nm and p["class"] == "training_area" and p.g.area > 1e6:
        c = p.g.representative_point(); label(c.x, c.y, nm.upper() + "\n(live firing – check times)", 9, "#b02a2a", weight="bold")

# ---------- 1 km grid ----------
for e in range(math.ceil(X0 / 1000) * 1000, X1 + 1, 1000):
    ax.axvline(e, color="#2f6fd0", lw=lw(0.7), alpha=.55, zorder=20)
for n in range(math.ceil(Y0 / 1000) * 1000, Y1 + 1, 1000):
    ax.axhline(n, color="#2f6fd0", lw=lw(0.7), alpha=.55, zorder=20)
gstep = 1000 if not OV else 2000
for e in range(math.ceil(X0 / gstep) * gstep, X1, gstep):
    for n in range(math.ceil(Y0 / 5000) * 5000 - 2500, Y1, 5000 if not OV else 10000):
        label(e + 40 * RES / 3, n, f"{(e // 1000) % 100:02d}", 8, "#2f6fd0", ha="left", z=21)
for n in range(math.ceil(Y0 / gstep) * gstep, Y1, gstep):
    for e in range(math.ceil(X0 / 5000) * 5000 - 2500, X1, 5000 if not OV else 10000):
        label(e, n + 30 * RES / 3, f"{(n // 1000) % 100:02d}", 8, "#2f6fd0", va="bottom", z=21)

# ---------- labels ----------
peaks = land[land["class"] == "peak"]
for _, p in peaks.iterrows():
    g = p.g; nm = name(p); el = p.get("elevation")
    if g.geom_type != "Point": continue
    if OV and not nm: continue
    ax.plot([g.x], [g.y], marker="^", ms=5 * LS * PT * 1.4, color="#3a2f25", zorder=30)
    txt = (nm or "") + (f" {int(el)}" if el == el and el else "")
    if txt.strip(): label(g.x + 25 * RES / 3 * LS, g.y, txt.strip(), 8.5 if nm else 7, "#3a2f25", weight="bold" if nm else "normal", ha="left")
for _, p in land[land["class"].isin(["saddle", "valley", "ridge"])].iterrows():
    nm = name(p)
    if nm and not OV:
        c = p.g.representative_point() if p.g.geom_type != "Point" else p.g
        label(c.x, c.y, nm, 7.5, "#4a4036", style="italic")
for _, w in wat[wc.isin(["reservoir", "lake", "water", "pond", "river"])].iterrows():
    nm = name(w)
    if nm and w.g.geom_type in ("Polygon", "MultiPolygon") and w.g.area > 4000:
        c = w.g.representative_point(); label(c.x, c.y, nm, 8, "#1f5f99", style="italic")
div = load("division")
for _, dv in div.iterrows():
    nm = name(dv)
    if nm and dv.g.geom_type == "Point":
        big = dv["class"] in ("town", "village")
        if OV and not big: continue
        label(dv.g.x, dv.g.y, nm, 10 if big else 8.5, "#111", weight="bold" if big else "normal")
for _, p in inf[(ic == "parking") & inf.g.apply(lambda g: g.geom_type in ("Point", "Polygon", "MultiPolygon"))].iterrows():
    if OV: break
    c = p.g if p.g.geom_type == "Point" else p.g.representative_point()
    ax.text(c.x, c.y, "P", fontsize=7 * PT * 1.3, color="white", weight="bold", ha="center", va="center", zorder=31,
            bbox=dict(boxstyle="square,pad=0.15", fc="#2f6fd0", ec="none"))

fig.savefig(OUT, dpi=DPI, facecolor=fig.get_facecolor())
print(OUT, PX_W, PX_H)
