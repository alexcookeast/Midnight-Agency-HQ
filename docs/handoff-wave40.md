# Wave 40 handoff: monuments shelved, static max-zoom buildings, Duluth marker

Branch: `claude/wave40-maxzoom` (from `main` at `041700a`). Not merged; waiting on an explicit go-ahead.

## What changed
- **Monuments shelved behind a flag.** Landmarks, wonders and the per-zoom re-projection only run with `?landmarks=1` (`MapFx.landmarksOn()`). By default no `assets/landmarks/` or wonder files are requested and no `.cm-wonder`, `.iso-mark` or `.cm-lm-shape` elements exist. Landmark data and sprites are untouched, so the manifest budget is unchanged.
- **Static buildings at max zoom only.** `IL.buildings()` (js/iso-live.js) lays each city out once, deterministically from the city id, with no landmarks. `drawBuildings()` (js/map-fx.js) shows them only when the view is 30 units wide or less, at one fixed scale, so nothing re-packs or shifts when zooming. A cap of 16 groups on desktop (8 on tablet) and a 48-group cache keep it light. Layers are `pointer-events: none`, use the slate/parchment fills with `#0F172A` outlines, and the fade is off under reduced motion.
- **Pan/zoom cost.** `svg.getBoundingClientRect()` forced layout on every tick. A cached `svgBox()` (ResizeObserver) now serves size lookups. Measured script cost per tick: mid zoom 133 ms to 3.2 ms, max zoom 150-170 ms to about 3-4 ms. The legacy `?landmarks=1` path is still 175-250 ms. `toPx` and taps deliberately keep the live rect (they need exact left/top the instant a panel opens), which is what fixed `wave11b`.
- **Duluth marker.** A parked agent drew a large ring with an "S" badge directly over the city pin, reading as a "5" and hiding the pin. Parked agents now sit in a small token offset beside the pin (r=6, light glyph, small hit area). Duluth, Winnipeg, Thunder Bay and Minneapolis render with the standard pin size and readable labels at 1280x800 and 1024x600. Note: the screenshot `image_0fd9c1.jpg` was never visible to me, so this is based on my own reproduction.

## Tests
- New `tests/wave40-e2e.js` (port 8194): 72 assertions at 1280x800, 1024x600 and 1280x800 reduced motion.
- Landmark-focused suites (wave20, 21, 32, 34, 35, 36, 38) now load with `&landmarks=1`.
- Passing: all unit tests (offline 1997 checks after the manifest rebuild), wave11b, wave18c, wave26, wave39, wave39-1, wave40.
- Eyeballed: NYC at max and mid zoom; Duluth at 1024 and 1280.
- Secret scan clean. Manifest: 1814 files, 26.3 MB (practical budget 25 MB, test limit 27 MB).

## Known issues (not from this work)
`map-parlour`, `wave3a`, `wave19c` and the `wave7` e2e (Quebec City card height) fail the same way on earlier commits. `wave18c` is a load-sensitive flake that passes alone.

## Next
Re-enabling monuments later means turning the flag on by default and giving them the same fixed-anchor, no-per-zoom-transform treatment the buildings now have.
