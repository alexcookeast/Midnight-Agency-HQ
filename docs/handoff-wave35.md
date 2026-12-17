# Wave 35 handoff: natural wonders on the live map

Branch `claude/wave35-wonders` (not merged). `main` is Wave 34, `4792f58`.

## What is new
- **38 wonders on the live map.** The terrain is the lab's (`lab/iso-wonders.js`, which now also exports `R`). `scripts/bake-wonders.js` renders each one to a
  tone-level WebP in `assets/wonders/` (608 KB in all; recoloured from the theme tokens at run time by `IsoLive.sprite(file, "wonders")`, exactly like the landmark sprites)
  and writes `data/wonders.json` (18 KB): facts, sprite size, ground anchor and projected motion marks.
- **Facts are authored** in `scripts/wonders-src.py` (-> `wonders-src.json`): real coordinates, setting (inland, coast, river, lake, open water), region, a note and a clue hook.
  Hooks describe what a witness could see (silhouette, climate, setting). They never name the wonder, its country or a suspect.
- **`js/wonders.js`**: data loader, `card()` for the Landmark ID card, `separate()` (placement rule), `paint()` (sprite + CSS motion marks).
- **Live map** (`js/map-fx.js`): at the same zoom gate as landmark taps (view <= 130 desk, <= 90 tablet) up to 6 (desk) or 2 (tablet) wonders nearest the view centre are drawn
  first in the city layer, so city art always sits on top. They use the one world scale (`IsoLive.unitScale`) times a landform factor of 0.7.
- **Near a pin:** a wonder closer than `hw + 45 units` to any in-view pin or standalone site is moved sideways (a little toward the back), on the side with more land under it,
  then `landNudge` keeps it off the sea. 7 wonders are within 35 km of a game city (Table Mountain / Cape Town is 4 km). Open-water wonders are never nudged onto land.
- **Taps:** hit id `w:<id>`; the map's existing tap hook opens the same `#lmCard` (`Natural wonder`, region and country, note, clue hook). Single-popup rule and clock pause are unchanged.
- **Motion** is CSS only (`.wn-fx` in `css/command-desk.css`): plume, drifting cloud, falling water, mist, spout, ripple, surf. It stops under `prefers-reduced-motion`, under the in-game
  motion switch (`ma_recon_motion=off`, class `cm-fx-reduced`), and pauses while a popup holds the clocks (`body.pins-paused`). Decoration never takes a tap.

## Audit (`tests/wonders.test.js`, 390 checks)
Inland wonders are on land; coastal ones have land and water both within 0.08 deg of the 1:10m outline; river wonders are within 35 km of a Natural Earth river (the river file
only keeps scalerank <= 8, which is why Gullfoss gets the wide tolerance); the Dead Sea is inside its lake outline; open-water wonders are within 250 km of land. Plus: roster = lab roster,
sprite budget, motion marks on the sprite, no suspect-name words in hooks, ASCII only, no doubled periods, no colour literals in `js/wonders.js`, `separate()` rules.
Browser: `tests/wave35-e2e.js` (55 checks, port 8165) at 1280x800, 1024x600 and 1280x800 reduced motion.

## Numbers
Offline bundle 24.9 MiB (was 24.3). `lab/` still not shipped. No external requests.

## Not done / decisions for you
- The isometric world-plane tilt is still not built (it changes every tap, label and pan/zoom calculation). I would add it as an optional "tilt" view.
- Wonders have no map pins or labels of their own: you find them by zooming in. Say if you want a faint marker or a Factbook entry.
- Some wonders read small at world scale (about 55 px wide at 25x). It is one number, `SCALE` in `js/wonders.js`.
- Nothing checked on a real tablet. Re-bake with `NODE_PATH=$(npm root -g) node scripts/bake-wonders.js` after editing `scripts/wonders-src.py` (run it first).
