# Handoff: Wave 20 - Map FX (CRT overlay, ambient map life, landmark silhouettes, viewport tiers)

Branch `main` (wave1-stabilize merged in `ad0a756`). New module `js/map-fx.js`, loaded by `player-dashboard.html` after `city-hero.js`, attached in `initMap()` in `js/command-desk.js`.

## Tiers
- `tablet` (anything under 1200x720, so the 1024x600 Fire): no CRT/scanlines/scan bar, 2 faint still clouds, no boats, landmark silhouettes only on the tapped city and the active case route (max 4), from continent zoom in.
- `desk` (1280x800 and up): curved-glass vignette + rim-only backdrop blur, faint scanlines, slow scan bar, 5 drifting clouds (0.08-0.16 opacity), boats on 15 sea lanes at regional zoom (view width <= 140 units), landmarks on tapped city + route + case pins (max 24).
- Override for testing: `?mapfx=tablet|desk|off` or `localStorage.ma_mapfx`.
- `prefers-reduced-motion` or `ma_recon_motion=off`: no scan bar, clouds still, boats hidden. Still CRT glass stays on desk.

## How it hooks in
- `command-map.js` exposes `map.fx` (two SVG layers `cm-fx-sea` / `cm-fx-city` that pan with the map, `listen()`, `unitsPerPx()`, `selectedPlace()`, `routeIds()`, `pinIds()`). Everything is `pointer-events:none`.
- Landmark shapes reuse `CityHero.landmarkPath(name)` (new export); no image files. Manifest 20.2 MB.
- Sea lanes are lon/lat polylines in `MapFx.LANES`; `tests/wave20.test.js` checks every step (plus a 0.6 degree buffer) is water on `data/geo/land.json`. If you add a lane, run it.

## Tests
`node tests/wave20.test.js` (73), `NODE_PATH=$(npm root -g) node tests/wave20-e2e.js` (42, port 8152; `SHOTS=dir` saves screenshots).
`desk-e2e.js` fails at "Comms button shows an unread count" both before and after this wave (existing).

## Ideas not done
- Clouds drift in screen space, not map space (fine at a glance; map-space clouds would need an SVG layer).
- A Settings toggle for the tier (only URL/localStorage today).
