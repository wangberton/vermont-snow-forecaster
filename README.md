# Vermont Snow Forecaster

A private web page that answers two questions: **where should I ski in Vermont**, and (later) **which of my skis should I bring**.

This is version 1: a map of Vermont ski areas, colored good-to-bad for the kind of skiing you pick, using a blend of free weather models.

## What it does today

- **Pick a ski type** (all-mountain, carving, powder, trees) and the map recolors.
- **Pick a spine**: all of Vermont, the northern spine, or the southern spine.
- **Pick a day**: today through 7 days out. Each day shows a confidence level (High for the next ~2 days, Medium for days 3-4, Low after that).
- **Three design options** to compare (buttons in the top bar):
  - **A · Pin map**: one colored dot per mountain with its score.
  - **B · Spine grid**: mountains north to south, days across. The whole week at a glance.
  - **C · Heat field**: a smooth colored glow over the map.
- **Flip the map view** (buttons at the top right of the map): Driving, Topographic, Satellite, Hybrid (satellite with roads and names) or Simple. Works with designs A and C, and your choice is remembered.
- **Click a mountain** for its week at the summit (snow, rain, lows/highs, gusts), a surface-condition guess (powder, packed, granular, refrozen/icy, wet), an ice-risk flag, what each weather model predicts, and the National Weather Service text forecast.
- **Summary blurb** on open with "Let's do it" or ✕. Right now it's a fill-in-the-blanks template; it's the spot for your AI agent to write the real summary.

Screenshots (made with fake test data): see [`docs/screenshots/`](docs/screenshots/).

## How to open it

No install needed. Download or clone the repo and **double-click `index.html`**. It runs in your browser and fetches forecasts directly from the free APIs.

## Data sources (all free, no API keys)

| Source | What we use | Link |
|---|---|---|
| Open-Meteo | Daily snow, rain, temps, gusts at each summit's elevation, from 4 models: NOAA GFS+HRRR, ECMWF IFS, Canada GEM, DWD ICON | https://open-meteo.com |
| National Weather Service | Text forecast for each mountain | https://www.weather.gov/btv/ |
| Esri | Driving, Satellite, Hybrid and Simple map views | https://www.esri.com |
| USGS The National Map | Topographic map view | https://www.usgs.gov/programs/national-geospatial-program/national-map |

The models are blended with a **simple average**. Each one is fetched separately (`fetchModel` in `js/data.js`), which maps neatly onto the "one subagent per model" setup you want to build.

## What's a guess (please review)

- **Scores are placeholder rules** (`js/scoring.js`). Every threshold there is a guess. They only look at weather, not grooming reports, base depth, snowmaking, or open trails.
- **Mountain coordinates and elevations** (`js/mountains.js`) are approximate.
- **Killington, Pico and Middlebury Snow Bowl** are put on the southern spine. Some people call them "central". Easy to move.
- **Equal model weights.** A smarter blend would trust HRRR more for tomorrow and ECMWF more for days 3-7.
- **Confidence levels** are by day only, bumped down when the models disagree by more than 4".
- **Heat field fade radius** (design C) is about 11 miles, picked by eye.

## How hyperlocal can it get?

Mountain level works now: each forecast is pulled at the mountain's summit elevation. **Trail level** (e.g. Chin Clip vs Nosedive at Stowe) isn't possible from weather models alone, because their grid cells are 1.5 to 13 km wide, so both trails get the same numbers. Getting there would need, per trail: elevation range, which way it faces (sun and wind exposure), and whether it's groomed today (from Stowe's daily snow report). That's a good later project.

## Hosting for free

This repo is private, and **GitHub Pages only hosts private repos on a paid plan**. Free options:

1. **Cloudflare Pages** or **Netlify** (free tiers work with private GitHub repos). Connect the repo, no build command, output folder = repo root.
2. Make the repo public and turn on GitHub Pages.
3. Just open `index.html` locally.

## Not built yet (on purpose)

- Text messages (precipitation alerts, Stowe forecast summaries at ~7:30am and 3:30pm)
- Uploading your ski quiver and getting a ski recommendation
- The agent system (orchestrator + per-model subagents + summary writer). You're building this yourself; the code marks where each piece would plug in.

## For developers

Plain HTML/CSS/JS, no build step. Leaflet 1.9.4 is vendored in `vendor/leaflet/`.

```
js/mountains.js   mountain list
js/basemaps.js    map views (add or swap one here)
js/data.js        fetch + blend (Open-Meteo, NWS)
js/scoring.js     PLACEHOLDER conditions + score rules
js/app.js         UI, the three designs, summary, detail panel
scripts/smoke-test.js   headless browser test with fake data
```

Run the test: `npm install && npx playwright install chromium && npm test`.
