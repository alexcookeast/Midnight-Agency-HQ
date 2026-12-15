# Wave 32 handoff: city clusters on the live map + landmark hint metadata

Branch `claude/iso-city` (not merged to `main`).

## What changed
- `js/map-fx.js` `drawCityArt()` now paints isometric clusters (`IsoLive`) for the cities it already chose (`cityArtIds`), with the flat Wave 22 badge as a silent fallback (data not loaded, or a city IsoLive cannot draw). Clusters are drawn once and repeated by `<use>` in the other two world copies, so `.cm-fx-city > g > .cm-lm` still counts 3 per city.
- Standalone landmarks (40) draw on their own when zoomed in (desk: view width <= 130, up to 8; tablet: <= 90, up to 2).
- Engine moved out of `lab/`: `js/iso-city.js`, `js/iso-theme.js`, `js/iso-live.js`, `css/iso-theme.css`. The lab pages and tests point at the new paths. `lab/` is still not in the offline manifest.
- No colour literals in drawing code; map faces use `.iso-top/.iso-lit/.iso-side/.iso-shade` classes from `css/iso-theme.css`; landmark sprites are grey tone-level WebPs recoloured at runtime from the same tokens. Everything is `pointer-events: none`.
- Data (offline, ~145 KB): `data/iso-clusters.json` (370 shipped landmarks, street yaw, skyline per city, standalone positions) and `data/landmark-hints.json`. Sprites: `assets/landmarks/*.webp` (1.07 MB). Manifest 24.2 MiB (budget 25).
- Rebuild both data files and the sprites with `python3 -I scripts/build-live-map.py <path to alexwohlbruck/landmarks checkout>` (about 50 s).

## Hint metadata (for the natural clue pass)
`js/landmark-hints.js` (`LandmarkHints`): `describe(id)`, `forTreasure(tid)`, `clue(idOrTid)`.
- Each landmark: city, country (ISO2), category (tower, bridge, monument, religious, palace, civic, site), tier (core, satellite, standalone), height, style.
- Treasures: 14 of 33 link to a landmark (Crown Jewels -> White Tower, Mona Lisa -> Louvre Pyramid, Rosetta Stone -> British Museum ...). The rest fall back to category + home city + country (Terracotta Army -> site, Xi'an, CN, because the catalog has no Mausoleum Site Museum).
- `clue()` returns silhouette, kind, setting, style, height, city, country: no names. Unit-tested against landmark names and the suspect name pools.

## Tests
`tests/landmark-hints.test.js` (new), `tests/wave32-e2e.js` (new, 1280x800 and 1024x600: clusters, `<use>` copies, token colours, pointer-events, caps, fallback, standalones, no external requests, manifest budget), `wave21-e2e` updated for iso clusters. All unit tests, offline (1591), wave20/21/22/28/30/31 e2e pass.

## Known gaps
- Tablet (`active` mode) shows clusters only for the selected, pinned and route cities.
- Standalone sprites can look large (Stonehenge); tune `targetWidth` in `js/iso-live.js`.
- Not checked on a real tablet; full e2e suite not rerun since Wave 28.
