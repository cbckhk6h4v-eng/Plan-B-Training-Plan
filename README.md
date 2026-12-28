# Bergen: TAB Prep

An offline-first training app for loaded marching (TAB'ing, from Tactical Advance to Battle), from your first TAB to selection courses. You install it on your phone from the web, and once it's loaded it works without signal. There's no account: everything you log stays on your phone.

## What's in it

- **Pathway:** five tiers from Foundation to course level, each ending in a test TAB. Tier 4 covers the Ranger, STA, Parachute Regiment recruit, All Arms P Company, Pathfinder Selection Cadre, Royal Marines recruit and All Arms Commando courses; Tier 5 is UKSF Selection (BACs, then the Hills).
- **Army fitness scores:** in Foundation and Intermediate, three-step scores for the Role Fitness Test and Soldier Conditioning Review tests, with the published pass mark or its source on each one.
- **Plans:** day-by-day plans for each tier, 16-week course prep plans, and for UKSF Selection six 8-week blocks dated back from your BACs and Selection dates, with working weights from your 5-rep maxes. Each plan works with a full gym, minimal kit (dumbbells or a kettlebell, a pull-up bar, a band) or just a bergen. Every exercise in a strength session has a tickbox, and ticking the last one marks the day done.
- **Today:** that day's sessions, with arrows to step to any other day in the plan, and a log for extra activity (runs, swims, gym, extra TABs).
- **Day complete:** a short screen when you finish today's plan, with the day's numbers, how far you are towards test day and what's next. Rest days, days you back off and rehab days earn it too.
- **TAB recorder:** GPS distance, pace against target and cut-off, ascent and mile splits, with spoken updates every mile, half mile or kilometre, warnings when you drop behind target, glove mode, a near-black battery screen, and GPX import and export.
- **Routes and maps:** 18 checkpoint routes in the Brecon Beacons, Black Mountain, Dartmoor, the Lake District, Eryri, the Dark Peak, the Elan Valley, the Yorkshire Dales, the Mournes (Irish Grid), the South Downs and the Ridgeway, with grid references, bearings, path-following tracks and GPX files. Offline contour maps of ten areas on the 1 km grid (National Grid, or the Irish Grid for the Mournes).
- **Miles or kilometres:** one setting changes every distance and pace in the app.
- **Exercise demos:** videos and photo clips with coaching steps for every lift, plus stretches, mobility and foam rolling.
- **Look after yourself:** morning readiness check, load and injury warnings, foot log, recovery and injury guidance, training guidance for women, heat and cold first aid, and an emergency screen with your grid reference.
- **Injury prevention:** a 10-minute warm-up for knees, hips and ankles on every strength day, foot care on every TAB day, extra moves for places you've hurt before, and a checklist for getting a whole Cambrian Patrol team to the finish. No week in a tier or course plan jumps more than 40% above the heaviest of the four before it.
- **Rehab:** a four-stage return from seven common training injuries, with a safety check first, pain limits, a walk-to-jog build and graded steps back under the bergen. A torn ACL gets recovery advice to use alongside a clinician's plan. Stress fractures and hip pain are sent to a clinician instead. The plan is on hold until you finish.
- **Learn:** TAB'ing and packing tips, navigation drills, a map reading quiz (grid references, contours and bearings) that shows your weak spots, mental skills, course admin lists and the history of UK Special Forces in photos.
- **Coach & buddies:** choose who can open your week. Each person gets a locked link and their own code, and links stop opening after 14 days (nothing goes through a server), and compare in a weekly challenge. A fuller one-page weekly summary can be shared or printed.
- **Settings:** dates, colours, text size, calendar reminders, privacy, and backup with a regular reminder (the log is only on the phone).
- **Health, terms and privacy:** a health warning and terms everyone accepts once, and a plain-English privacy notice.
- **Feedback:** a screen to report bugs or ask for features.

## Use it

Turn on **GitHub Pages** (Settings → Pages → Deploy from a branch → `main` / root). Open the address it gives you on your phone and choose **Add to Home Screen**. The service worker (`sw.js`) caches the whole app for offline use.

To run it on your computer, run `python3 -m http.server` in this folder and open http://localhost:8000.

New to the app? Tap **?** at the top for a guided tour of every screen. The short tour shows the main screens and can go on to every other one. It's also in Settings and at `index.html#tour`.

In anything users read, write TAB, TABs, TAB'ing and TAB'd with TAB in capitals; screen tabs such as "the Plan tab" stay lower case.

Related screens share a row of tabs at the top (`HUBS` in `tools/index.src.html`). A new screen needs an entry in `VIEWS`, a hub or a More item, a banner in `BG`, and a tour step.

## Files

| Path | What it is |
|---|---|
| `index.html` | The app: page, styles, script and data in one file |
| `img/` | Exercise photos, banners, and `shots/` (screenshots for the download page, not saved for offline use) |
| `video/` | Exercise demonstration videos (MP4) and their poster frames |
| `maps/<area>/<zoom>/<x>_<y>.webp` | Map tiles on the British National Grid: zoom 0 = 24 m per pixel, zoom 3 = 3 m per pixel |
| `lib/` | [Leaflet](https://leafletjs.com) 1.9.4, the map viewer (BSD 2-clause) |
| `routes/*.gpx` | Checkpoint routes for a watch or phone |
| `sw.js`, `manifest.webmanifest`, `icon-*.png` | What makes it installable and work offline. Map tiles are saved on demand from the Maps tab, not on install |
| `tools/` | Source, data and build script (see below) |

## Rebuild

Every pull request and push to `main` runs `.github/workflows/check.yml`: it rebuilds the app, fails if the committed `index.html`, `sw.js` or `routes/` don't match the source, checks the script parses, and opens every screen in a headless phone browser (`node tools/smoke.js`, which needs Playwright). That also runs `tools/loadcheck.js`, which fails if a plan's load jumps too fast or a tier has no lighter week before its test.


`tools/index.src.html` is the app source, with `units.js` (miles or km), `poses.js` (the right and wrong drawings in the demos), `fitness.js` (Army fitness scores), `features.js`, `rehab.js`, `robust.js` (injury prevention), `adapt.js` (adjusts every plan when TABs or days are missed; checked by `adaptcheck.js`), `coach.js` (locked links), `mapview.js` (map options), `quiz.js` (map reading quiz), `dayend.js` (the Day complete screen) and `log.js` (one training log for every plan, and what happens after a course) built into it. Distances are stored in miles; write plan text in either unit and `units.js` converts it on screen. `tools/sw.src.js` is the service worker source. The content lives in `tools/data/`: `exercises.json`, `categories.json`, `videos.json`, `routes.json`, `tracks.json` (path-following route tracks in National Grid metres) and `maps.json` (map extents and tile counts). Run `python3 tools/build.py` from the repository root (it needs `pyproj`) to rebuild `index.html`, the GPX files and `sw.js`. `platform.html` and `platform.js` hold what differs between iPhone and Android; see STYLE.md.

## Sources and credits

- The programme content comes from the *Pre-BACs and Pre-Hills Physical Prep* spreadsheet.
- Exercise photos and some of the steps are from [Free Exercise DB](https://github.com/yuhonas/free-exercise-db), which is public domain (Unlicense). Faces in the photos are blurred.
- Exercise videos are from [DVIDS](https://www.dvidshub.net), the US military's media library (public domain), and [Wikimedia Commons](https://commons.wikimedia.org). Each one's title, author and licence (public domain, CC BY 3.0 or CC BY-SA 4.0) is in `tools/data/videos.json` and shown under the video in the app. They were trimmed, had faces and most military shirt markings blurred, had their sound removed, and were re-encoded to H.264. The clips of packs and marching come from US Marine Corps, US Army and Army National Guard films. Videos under CC BY-SA 4.0 are shared under the same licence. The appearance of U.S. Department of War (DoW) visual information does not imply or constitute DoW endorsement.
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL), taken from the [Overture Maps](https://overturemaps.org) December 2026 release. Contours and hill shading are from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS (Mapzen; SRTM and other open elevation data), about 30 m resolution. The map tiles are a produced work under the ODbL.
- Route tracks follow OpenStreetMap paths between checkpoints. Where the ground between two checkpoints is pathless, or the nearest path is a long detour, the track runs straight.
- Checkpoint grid references come from published sources named on each checkpoint, and were converted to latitude and longitude with pyproj (OSGB36 to WGS84).

## Safety

The plan is advisory. The maps come from open data at about 30 m elevation resolution and don't replace the OS Explorer map, and some route sections run straight over pathless ground, so carry the OS Explorer map and a compass. Check the [Dartmoor firing programme](https://www.gov.uk/government/publications/dartmoor-firing-programme) and the mountain weather forecast before you go out. In an emergency, call 999 and ask for Police, then Mountain Rescue. This app isn't affiliated with or endorsed by the MOD.
