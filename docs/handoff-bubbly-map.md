# Bubbly rounded-vector map pass (branch `claude/bubbly-map`, from `main` at Wave 38)

The live map is now a clean, high-contrast tactical board: smooth chunky coastlines, bold ink borders, alternating parchment and slate countries, teal beacons and routes. Nothing here changes game rules, clue text or the land mask.

## What changed

| Area | Change | Where |
| --- | --- | --- |
| Geometry | `denoise()` (Visvalingam-Whyatt) drops sawtooth vertices, `roundedPath()` fillets every corner with a quadratic curve. Long straight borders stay straight. | `js/map-smooth.js` (new, about 3 KB) |
| World outline | Smoothed at load: VW area 0.3 map units squared, fillet radius 1.3. Rings under 1.6 map units squared are left out, so tiny island clutter is gone at world zoom. A country made only of tiny islands (Malta, Singapore, Bahrain, Maldives) keeps its biggest ring and stays tappable. | `js/map-geo.js` `worldPath` |
| Zoomed outline | The 1:10m detail layer is smoothed with VW 0.01 and radius 0.3. Every island is still there. | `js/map-geo.js` `smoothRing` |
| Neighbour tones | Countries that share an outline vertex are neighbours. Greedy colouring, most-bordered first, over 4 tones. Tone 0/2 are warm parchment, 1/3 cool slate. Stored as `data-tone` on each country path. | `js/map-geo.js` `assignTones`, `js/command-map.js` `drawLand` |
| Palette | `--sea #090D16`, `--land-p1 #F4EFE2`, `--land-p2 #E6DEC8`, `--land-s1 #334155`, `--land-s2 #475569`. Borders and coast are `#0F172A`, 1.1 px, round joins and caps. The underlay is ink, so gaps between countries read as border. | `css/iso-theme.css`, `css/command-desk.css` |
| Water | Lakes, channels and state lines are drawn in ink so they read on both parchment and slate. | `css/command-desk.css` |
| Graticule | A faint teal graticule every 30 degrees and radar ticks every 10 degrees on the equator and prime meridian. They sit under the land, take no taps and do not move. | `js/command-map.js`, `.cm-grat*` |
| Pins | Two teal beacon rings (`.cm-beacon`, not `.cm-halo`, which the island dots already use) under each place pin. Twin-city merge is untouched. | `js/command-map.js`, `.cm-beacon*` |
| Routes | All arcs are `#2DD4BF` dashed. Flights get the longer dash. The live leg still animates and freezes under reduced motion. A travelling agent shows a small vector plane (flight) or tram body (rail, road). | `.cm-track*`, `.cm-mode*` |
| Selected country | Unchanged: slate fill, ink border, inward teal wash that ignores taps. Specificity raised so the tone fills do not override it. | `.cm-country.cm-sel[data-tone]` |
| Sofia window | 2 px teal rim with a 2 px `#0F172A` ring, matching the map linework. | `css/command-desk.css` |

## Decisions to know about

- **Smoothing runs at load, not by rewriting `land.json`.** `data/geo/land.json` is also the land mask that keeps city art on shore (`MapGeo.isLand`, `landFor`). Pruning or rounding it in place would move that mask and drop small islands the art logic relies on. Doing it in the path builder keeps the data and the bundle identical. Cost is a few milliseconds for the world layer and one pass over the detail layer.
- **Parchment land is bright.** City art is parchment and slate with ink outlines, so on a parchment country the buildings read by their outlines rather than by contrast. The five test cities all read. If it looks washed out on the real tablet, the simplest fix is a one-step darker `--land-p1` or a soft slate apron under city clusters.
- **Existing extras left alone.** The day/night shading, drifting clouds and the inset teal frame come from earlier waves. This pass adds nothing in those families. Clouds on parchment land are the least harmonious part of the new look. Removing them is a one-line decision for you.

## Tuning

`SMOOTH` at the top of the smoothing block in `js/map-geo.js` has every knob: `vw` (higher means fewer vertices), `r` (fillet radius in map units, 2 per degree) and `prune` (smallest ring kept at world zoom).

## Checks

- `tests/map-smooth.test.js` (43): VW and fillet maths, tiny-island rule, land-mask data untouched, 14 neighbour pairs get different tones.
- `tests/bubbly-map-e2e.js` (47, port 8182): 1280x800, 1024x600 and 1280x800 reduced motion. Curved outlines, tones, ink borders, navy ocean, graticule, beacons, routes, reduced-motion freeze, selected country, no console errors, no outside requests.
- Offline bundle: 1814 files, 26.2 MB (was 1813, 26.2 MB). The practical budget is about 25 MB and the test limit is 27 MB.
- Before and after screenshots are in the session scratchpad (`shots/before-*` and `shots/after-*`).
