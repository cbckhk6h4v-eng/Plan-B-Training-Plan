# Map build scripts

These made the tiles in `maps/` and the tracks in `tools/data/tracks.json`. They expect a working folder at `/home/user/work`; change the paths at the top if you run them elsewhere. Python packages: pyarrow, pyproj, shapely, numpy, scipy, matplotlib, networkx, pillow.

1. `ovt.py THEME TYPE W S E N OUT.parquet` downloads one Overture Maps layer for a bounding box (run for segment, water, land, land_use, infrastructure, division in each area of `areas.py`, saved as `<area>_<type>.parquet`).
2. `dem.py AREA...` downloads Terrain Tiles elevation at zoom 14.
3. `render_map.py AREA RES OUT.png` draws the map at RES metres per pixel. Render each area at 12, 6 and 3.
4. `tile.py OUTDIR [AREA...]` cuts the renders into 256 px WebP tiles and writes `maps.json` for those areas (all of them if you name none). To add an area, add it to `areas.py`, name only that area here, then copy its tiles to `maps/` and its entry to `tools/data/maps.json`.
5. `snap.py` routes each leg along the path network and writes `tracks.json`.

## Routes added in December 2026 (`routes2/`)

`routes2/pts.py` holds each checkpoint's grid reference (British National Grid, or Irish Grid for the Mournes), and `routes2/routes_new.py` holds the routes. `check.py` compares each summit with Terrain Tiles heights. `gen.py` downloads the Overture path network around each route, adds the routes to `tools/data/routes.json`, and writes path-following tracks to `tracks.json`. Routes with `"mapid": None` have no offline map. Routes with `"grid": "ie"` store E/N and their track on the Irish Grid (EPSG:29903).

## Irish Grid areas

An area listed in `GRID` in `areas.py` (only `mourne`, EPSG:29903) is downloaded, rendered and tiled on the Irish Grid, and `tile.py` marks it `"grid": "ie"` in `maps.json`. The app then gives Irish grid references for taps and your location on that map, and draws imported GPX files and recorded tabs with their Irish Grid points. `render_map.py` treats heights below 0 as sea level, since the Mournes map reaches the coast.

## Heights for the route card

`python3 tools/maps/heights.py [AREA...]`, run from the repository root, writes `maps/<area>/heights.bin`: ground heights on a 50 m grid, which the route card uses to work out climb with no signal. It also updates each area's download size in `tools/data/maps.json`. Run it for any new area after its tiles are in `maps/`. The file format is described at the top of the script.

## Climb for route times

`python3 tools/maps/climb.py`, run from the repository root, writes `tools/data/climb.json`: the metres of climb on each leg of every route. The route times, "set off by" times and "expected back" times use it. Run it whenever a route or its track changes; the build stops if a route's legs don't match.
