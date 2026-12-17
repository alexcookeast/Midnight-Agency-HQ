# Wave 36 handoff: fixed building positions, selected-country contrast, hover name and info panel

Branch `claude/wave36-info`, built on `claude/wave35-wonders` (neither merged; `main` is Wave 34, `4792f58`).

## 1. Fixed building positions
- `IsoCity.scene()` now lays a city out **once**: every landmark slot and every filler slot depends only on the city and its seed. Before, the filler was re-packed around whichever
  landmarks were showing, so buildings moved when you zoomed. Each filler slot gets a `rank` (tall and wide first, core before outskirts) and a `step` (zoom step 3..6).
  Zoom only chooses how many slots show: 35% at step 3, 60%, 85%, all at step 6; the 1024x600 tier shows two thirds of each step. `IsoCity.blockCount` is the rule.
- `IsoLive.paint` anchors the city's ground origin to the place with one fixed lift (`LIFT` = 52 engine units), instead of the bottom edge of whatever is showing. Before, the whole
  cluster slid when the extent changed.
- The coast nudge (`fixedNudge` in `js/map-fx.js`) and each wonder's spot (`wonderSpot`) are worked out once, at one reference scale (`REF_UPX` = 0.06), against all pins, and
  cached. Wonders are now separated from every city pin and standalone site, not just the ones in view.
- Slots that just unlocked fade in (`.iso-new`, 0.45 s) in the slot they already had. No fade under reduced motion or the in-game motion switch.
- Still scales with zoom: the whole cluster is drawn at one screen size with a gentle damp (0.9 to 1.1), as in Wave 33. That is a uniform scale about the anchor; no slot moves relative to another.

## 2. Selected country
Fill is `--land-sel` (#3D5073), one step up from `--land` (#26344D) and well clear of the sea (#0B1424). Border stays `--iso-ink`. The teal edge glow is five stacked strokes clipped
to the country (smooth, not three bands): strongest at the coast, fading inward, never taking a tap.

## 3. Hover and info panel
- Hover (mouse or pen, zoomed in past the landmark tap gate): `.lm-tip` shows only the name, near the pointer. Pins and labels win; touch has no hover; hidden while a popup is open.
- Tap: the info panel has type, name, place, a larger render of the model (the same recoloured sprite; wonders keep their gentle motion, still under reduced motion or the motion switch
  even though the panel pauses the clocks) and plain facts. **No clue hook is shown any more** (the hook text is still in the data for the clue pass). Single popup, clocks paused, as before.
- Standalone landmarks no longer say "far from any big city of <city>".

## Tests
`tests/iso-city.test.js` (400 checks, new fixed-layout checks), `tests/wave36-e2e.js` (123 checks, port 8167, 1280x800 / 1024x600 / reduced motion): slots locked across zoom steps for London and New York,
anchors fixed, zoom in and out identical, wonder spot fixed, selected-land contrast ratio, hover name, panel render size, no hook, no suspects, no console errors, no outside requests.
Wave 34 and 35 checks updated (selected fill, five wash layers, no hook). Offline bundle 24.9 MiB.

## Not done
- Isometric world-plane tilt (still its own step). Nothing checked on a real tablet. The wonders' own placement near pins now uses the fixed reference scale, so at very deep zoom a moved wonder sits further from its pin in pixels than before.
