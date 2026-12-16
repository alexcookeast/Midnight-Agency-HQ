# Wave 34 handoff: basemap cleanup, Natural Earth rivers, land-anchored art, landmark ID card

Branch `claude/wave34-map` (not merged to `main`).

## Done
- **Underlines:** the "underlines" under city labels were the teal ground line each city cluster drew. Removed (`cm-iso-ground` no longer exists). Map labels also carry an explicit `text-decoration: none`.
- **One pin per place:** `MapCities.dedupe(rows)` (js/map-cities.js) folds records within 0.13 degrees (about 14 km) into the better one (capital first, then lower tier). The hidden twin stays a real place for travel and cases. Rule-based, no city names in code. 9 pairs in the data are affected (Rome/Vatican City, Goma/Gisenyi, Eilat/Aqaba, Livingstone/Victoria Falls, Monaco/Nice ...).
- **Selected country:** dark frosted slate (`rgba(18,25,42,.88)`), `#0F172A` border, and a teal wash inside the outline (three stacked teal strokes clipped to the country, so it glows at the edge and fades inward). Decoration only; taps pass through.
- **Rivers:** `data/geo/rivers.json` v2 is rebuilt from Natural Earth 1:10m `rivers_lake_centerlines` (public domain) by `scripts/build-rivers.py`: real rivers only, scalerank 1-8, simplified, 329 KB. Each river carries its scalerank. Drawn muted slate-teal with round caps/joins; width by rank; the 4 biggest ranks taper head to mouth in three stroke steps; ranks fade in with zoom (great rivers first, small ones at close zoom; none on the world overview). Used `cm-z4` (view <= 60 units) for the smallest.
- **Land-anchored art:** `MapGeo.isLand()` (1:50m outlines). A cluster whose footprint is mostly sea is slid onto the land side, bounded to 60% of its half-width. `tests/anchors.test.js` audits the data against the 1:10m coast: every shipped landmark and standalone site is on land or on a shore, core offsets <= 6.5 km, satellites 5.5-36 km, standalone sites 30+ km from any game city.
- **Art never takes a tap, but landmarks can be tapped:** there are no hit shapes. The map asks `fx.landmarkAt()` where a tap landed; pins and labels are checked first by the map, then landmarks, then the country. Only past a clear zoom (desk: view <= 130 units, tablet: <= 90).
- **Landmark ID card:** `openLandmark()` in js/command-desk.js. Name, type, place, a short note (style, height, setting) and a spoiler-free clue hook built from what you can see. A normal sheet: single popup slot, clocks pause, waits behind other popups. No suspect names (tested against the case).
- Art fades in only when the set of cities changes (not on every zoom tick); static under reduced motion.

## Tests
`anchors.test.js` (new), `wave34-e2e.js` (new, 76 checks: 1280x800, 1024x600, 1280x800 reduced motion), `wave32-e2e` and `wave4.test.js` updated. Unit suite, offline (1595), and wave4/9/20/21/22/23/26/28/30/31/32/33/34 e2e pass. Manifest 24.3 MiB.

## Not done (needs a decision)
- **Isometric world plane:** the basemap (land, borders, rivers, routes, pins) is still flat equirectangular, with isometric art on top. Tilting the whole map into the same ground-plane projection changes every hit test, label and route, and the pan/zoom maths. I did not start it.
- **Natural wonders on the live map:** the 38 wonders still live only in `lab/iso-wonders-lab.html`; they have no real coordinates yet, so they are not on the map.
- **Rivers are compact JSON, not TopoJSON** (same Natural Earth source, quantized by rounding to 0.01 degree). Lakes and land were already Natural Earth, unchanged.
- The flat Wave 22 badge still exists as the fallback when the cluster data cannot load.
