# Wave 28: isometric city lab, character controller, Security tab

Branch `claude/iso-city`.

## Lab only (`lab/iso-city-lab.html`, code in `lab/`, not cached offline, map untouched)
- `scripts/bake-landmarks.mjs` bakes 15 landmarks to `lab/landmarks-iso.js`. Proportions from ysimonx/3dmr-landmarks (CC0); shapes simplified. The Golden Gate is squeezed to 45% length. Eiffel Tower is not in that set.
- `lab/iso-city.js`: ground-rotated projection, mulberry32 seeds, spacing guard, town/city/hub tiers (5/7/10), zoom gate.
- `lab/character-rig.js`: idle/walk/scan/caught, flip, reduced motion. Drawn stand-in figure. No `.riv` files or Rive runtime are in the repo; the Rive path is untested.

## In the game
- Security tab in the top dock, sharing `js/security-terminal.js` with `tripwire-lab.html`.

## Next
Integrate clusters into the map once the look is approved; supply `.riv` rigs (state machine `Character`, number input `state`).

## Follow-up: full roster, one palette
- 57 landmarks: 34 world and 22 French from 3dmr-landmarks (`scripts/landmark-roster.mjs`), plus the Eiffel Tower from published proportions (no `Eiffel_tower.svg` was found).
- Only slate and parchment tones; five-step face shading; arches and lattice drawn on walls.
- Neighbouring buildings step aside until they no longer cover the landmark.
- True headings are kept, so the Brooklyn Bridge is seen nearly end-on.
- Landmarks outside the game's cities have `city: null` and a `near` label. Where a city has several (Paris, New York), map integration needs to pick one.
