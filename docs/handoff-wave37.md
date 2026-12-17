# Wave 37 handoff: building floor, land-aware art, flagships, bridges

Branch `claude/wave37-flagships` (on top of Wave 36 `main`).

- **Floor:** smallest city tier now 8 buildings at full detail; every city shows at least 4 from zoom 3 (`IsoCity.FLOOR`).
- **Land-aware, fixed placement:** `IsoCity.scene({land})`. Landmarks whose bearing points to sea are pulled toward the city centre; filler skips sea cells (falls back to the starter set if a coast leaves fewer than 6). Bridges keep their real offset. The land test is memoised in `js/map-fx.js` (`landFor`) at the fixed reference scale, so layouts still never change with zoom. Checked visually around Osaka/western Honshu; the old offshore tower is gone. Not every landmark can be kept on land in very dense cities; the rule falls back rather than dropping any.
- **Flagships:** `IsoLive.flagCities()` (FAMOUS list). Pinned flagship cities draw from view width 180 (other pins 130); on desk, up to 6 flagship map cities that are not pins (Rome, Berlin, Vatican ...) also draw their hero. The home view (about 230) stays clean.
- **Bridges:** baker snaps bridge spans to a screen diagonal and thickens cables/towers; Brooklyn Bridge now ships (`FORCE` list in `scripts/build-live-map.py`, with Golden Gate, Colosseum, CN Tower). Four bridge sprites changed; lab sprites re-baked.
- **Tests:** all unit suites pass (iso-city 413, wave20 79, offline 1638). Browser suites wave21, 32, 33, 34, 35, 36 pass (1280x800, 1024x600, reduced motion where each suite covers them). Manifest 24.9 MB.
- **Not done / caveats:** wonders at deep zoom were not re-inspected by eye beyond the existing Wave 35/36 checks; art still draws only for place pins, selected/route cities and the flagship rule above.
