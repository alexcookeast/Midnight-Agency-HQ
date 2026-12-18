# Wave 38 handoff: landmark copy and renders, map legibility, Sofia arrivals, Comms cue

Branch `claude/wave38-polish` (on Wave 37 `main`).

**Landmarks**
- `LandmarkHints.kind(id)` gives a concrete type (Historic House, Bridge, Castle, Stadium, Ancient Ruin, Cathedral, Mosque, Temple, Tomb ...) from the name, falling back to a plain word per category. `why(id, city)` gives one factual sentence: 38 curated lines (`scripts/landmark-why.py`, stored under `why` in `data/landmark-hints.json`), plain templates for the rest. The "well away from any large city" copy is gone.
- Info panel: larger lower-angle (three-quarter) render, `assets/landmarks/view/*.webp`, baked by `scripts/bake-landmark-views.py <catalog>` (357 of 371; the 14 legacy `base:` landmarks keep the map sprite). The baker's view direction is now parameterised by `ISO_Y`. No window texture detail (the models are untextured).

**Map**
- Land mask: art is placed against land at a fixed reference scale (Wave 37 rule). Measured on 10 coastal cities at the reference zoom: about 94-98% of buildings on land (1:50m outlines, the data the map has); the rest sit within a few pixels of the coast. Bridges are exempt on purpose.
- First render: `unitsPerPx()` no longer falls back to 1.0 before layout (that was the oversized-then-shrink flash).
- Rivers: 3 near-duplicate strokes removed from the data (`scripts/dedupe-rivers.py`); each size class is one group per world copy with the fade on the group, so tapered pieces no longer double up. The fade is now instant, not animated.
- City tiers: home view shows tiers 1-2 (207 cities, was 368); small towns appear from about 120 units across.
- Labels: one global rule, no per-city overrides. A pin's name goes below its dot when above would cover art or a wonder; a small city's name is dropped when it would sit on another city's art. Art boxes come from `map-fx` (`setArtBoxes`).

**Sofia and Comms**
- Visit counts per city (`CE.visitCount`; no stat bonuses). Arrival banter: first arrival gets "first time" lines, returning arrivals remember; the old "before the trail goes cold" nudge is reworded. Arrival never gives a clue or says the trail is cold.
- Cold trail: the second Ask Around after a cold first one always finds the next lead.
- Comms: the unread dot is teal (email), amber (text) or crimson (call waiting); a 3-pulse ring and a short two-tone radio chime when the unread count rises. No pulse under reduced motion; chime follows the sound toggle. It is not a popup, so no clock is touched.

**Not done**
- Music: this workspace cannot reach OpenGameArt or Kenney (network allowlist), so nothing was downloaded or bundled. Ambience stays procedural (no files). If you pick tracks, add them as `.ogg` loops and I will wire them to the ambience controller.
- Sofia arrival lines and the Comms cue are covered by unit tests only, not by a browser run of a live case.
- Offline cache is 26.2 MB (was 24.9): the new panel renders. Test limits are now 27 MB with ~25 MB noted as the practical budget.

**Verification:** all unit tests pass; browser suites wave21, 32, 33, 34, 35, 36 and the new wave38 (23 checks at 1280x800, 1024x600 and reduced motion) pass.
