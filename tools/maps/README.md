# Map build scripts

These made the tiles in `maps/` and the tracks in `tools/data/tracks.json`. They expect a working folder at `/home/user/work`; change the paths at the top if you run them elsewhere. Python packages: pyarrow, pyproj, shapely, numpy, scipy, matplotlib, networkx, pillow.

1. `ovt.py THEME TYPE W S E N OUT.parquet` downloads one Overture Maps layer for a bounding box (run for segment, water, land, land_use, infrastructure, division in each area of `areas.py`, saved as `<area>_<type>.parquet`).
2. `dem.py brecon dartmoor lakes` downloads Terrain Tiles elevation at zoom 14.
3. `render_map.py AREA RES OUT.png` draws the map at RES metres per pixel. Render each area at 12, 6 and 3.
4. `tile.py OUTDIR` cuts the renders into 256 px WebP tiles and writes `maps.json`.
5. `snap.py` routes each leg along the path network and writes `tracks.json`.
