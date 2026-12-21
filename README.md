# Bergen: Hills & BACs prep

An offline-first web app for the BACs and Hills phase of selection. You can install it on your phone, and once it's loaded it works without signal.

- **Plan:** six 8-week phases (BACs GPP, BACs SPP, Maintenance, Hills GPP, Hills SPP 1 and 2), dated backwards from your BACs and Selection start dates. Each week is laid out day by day, with working weights worked out from your 5-rep maxes.
- **Exercise demos:** demonstration videos (saved in the app, with a slow-motion option) for the main lifts, and start and finish photos that loop like a short clip for the rest, with step-by-step coaching for every lift in the plan.
- **Hill routes:** seven checkpoint routes in the Brecon Beacons, Dartmoor and the Lake District. Each has OS grid references, grid bearings for every leg, a track that follows mapped paths where they exist, and a GPX file in `routes/`.
- **Offline maps:** contour maps of all three areas on the 1 km National Grid, with paths, streams, crags, summit heights and the Dartmoor firing range boundaries. Save an area once and it works with no signal. Tap for an 8-figure grid reference, or show your GPS position as a 10-figure grid reference.
- **Progress:** log your top sets and your tabs to chart your estimated 1-rep maxes and your tab pace. Your data stays on your device, and you can back it up by copying it out.

## Use it

Turn on **GitHub Pages** (Settings → Pages → Deploy from a branch → `main` / root). Open the address it gives you on your phone and choose **Add to Home Screen**. The service worker (`sw.js`) caches the whole app for offline use.

To run it on your computer, run `python3 -m http.server` in this folder and open http://localhost:8000.

New to the app? Tap **?** at the top for a guided tour of every screen. It's also under More → Learn → Take the tour, in the settings card, and at `index.html#tour`.

## Files

| Path | What it is |
|---|---|
| `index.html` | The app: page, styles, script and data in one file |
| `img/` | Exercise photos |
| `video/` | Exercise demonstration videos (MP4) and their poster frames |
| `maps/<area>/<zoom>/<x>_<y>.webp` | Map tiles on the British National Grid: zoom 0 = 24 m per pixel, zoom 3 = 3 m per pixel |
| `lib/` | [Leaflet](https://leafletjs.com) 1.9.4, the map viewer (BSD 2-clause) |
| `routes/*.gpx` | Checkpoint routes for a watch or phone |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | What makes it installable and work offline. Map tiles are saved on demand from the Maps tab, not on install |
| `tools/` | Source, data and build script (see below) |

## Rebuild

`tools/index.src.html` is the app source and `tools/sw.src.js` is the service worker source. The content lives in `tools/data/`: `exercises.json`, `categories.json`, `videos.json`, `routes.json`, `tracks.json` (path-following route tracks in National Grid metres) and `maps.json` (map extents and tile counts). Run `python3 tools/build.py` from the repository root (it needs `pyproj`) to rebuild `index.html`, the GPX files and `sw.js`.

## Sources and credits

- The program content comes from the *Pre-BACs and Pre-Hills Physical Prep* spreadsheet. Typos corrected along the way are listed in the app's footer.
- Exercise photos and steps are from [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), which is public domain (Unlicense).
- Exercise videos are from [Wikimedia Commons](https://commons.wikimedia.org). Each one's title, author and licence (public domain, CC BY 3.0 or CC BY-SA 4.0) is in `tools/data/videos.json` and shown under the video in the app. They were trimmed, had their sound removed and were re-encoded to H.264. Videos under CC BY-SA 4.0 are shared under the same licence.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), taken from the [Overture Maps](https://overturemaps.org) December 2026 release. Contours and hill shading are from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS (Mapzen; SRTM and other open elevation data), about 30 m resolution. The map tiles are a produced work under the ODbL.
- Route tracks follow OpenStreetMap paths between checkpoints. Where the ground between two checkpoints is pathless, or the nearest path is a long detour, the track runs straight.
- Checkpoint grid references come from published sources named on each checkpoint, and were converted to latitude and longitude with pyproj (OSGB36 to WGS84).

## Safety

The plan is advisory. The maps come from open data at about 30 m elevation resolution and don't replace the OS Explorer map, and some route sections run straight over pathless ground, so carry the OS Explorer map and a compass. Check the [Dartmoor firing programme](https://www.gov.uk/government/publications/dartmoor-firing-programme) and the mountain weather forecast before you go out. In an emergency, call 999 and ask for Police, then Mountain Rescue. This app isn't affiliated with or endorsed by the MOD.
