# Plan B: BACs & Hills Training Plan

An offline-first web app for the BACs and Hills phase of selection. You can install it on your phone, and once it's loaded it works without signal.

- **Plan:** six 8-week phases (BACs GPP, BACs SPP, Maintenance, Hills GPP, Hills SPP 1 and 2), dated backwards from your BACs and Selection start dates. Each week is laid out day by day, with working weights worked out from your 5-rep maxes.
- **Exercise demos:** start and finish photos that loop like a short clip, with step-by-step coaching, for every lift in the plan.
- **Hill routes:** seven checkpoint routes in the Brecon Beacons, Dartmoor and the Lake District. Each has OS grid references, grid bearings for every leg and a GPX file in `routes/`.
- **Progress:** log your top sets and your tabs to chart your estimated 1-rep maxes and your tab pace. Your data stays on your device, and you can back it up by copying it out.

## Use it

Turn on **GitHub Pages** (Settings → Pages → Deploy from a branch → `main` / root). Open the address it gives you on your phone and choose **Add to Home Screen**. The service worker (`sw.js`) caches the whole app for offline use.

To run it on your computer, run `python3 -m http.server` in this folder and open http://localhost:8000.

## Files

| Path | What it is |
|---|---|
| `index.html` | The app: page, styles, script and data in one file |
| `img/` | Exercise photos |
| `routes/*.gpx` | Checkpoint routes for a watch or phone |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | What makes it installable and work offline |
| `tools/` | Source and build scripts (see below) |

## Rebuild

`tools/index.src.html` is the app source. `tools/build_data.py` makes `data.js` from the exercise database and the route data (`tools/routes.py`), and that data is pasted in where the source has the `/*__DATA__*/` placeholder. The scripts use paths from the original build machine, so change the paths at the top before you run them.

## Sources and credits

- The program content comes from the *Pre-BACs and Pre-Hills Physical Prep* spreadsheet. Typos corrected along the way are listed in the app's footer.
- Exercise photos and steps are from [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), which is public domain (Unlicense).
- Checkpoint grid references come from published sources named on each checkpoint, and were converted to latitude and longitude with pyproj (OSGB36 to WGS84).

## Safety

The plan is advisory. The routes join checkpoints with straight lines and do not follow paths, so carry the OS Explorer map and a compass. Check the [Dartmoor firing programme](https://www.gov.uk/government/publications/dartmoor-firing-programme) and the mountain weather forecast before you go out. In an emergency, call 999 and ask for Police, then Mountain Rescue. This app isn't affiliated with or endorsed by the MOD.
