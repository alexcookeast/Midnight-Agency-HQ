# Wave 42 handoff: Sofia comm panel (merged into `main`, 2026-12-22)

Where "Follow-ups from the playthrough" at the end differs from "What changed", the follow-ups are current.

## What changed
- Sofia's HQ comm panel is now a card-less layout: one square portrait window (z 2) with two bevelled teal brackets tucked behind it (top-left and bottom-right, z 1), a status dot and an 8-bar waveform inside the window, a "Video offline" badge, and the two footer lines on the map (`Sofia Reyes - Field Agent` / location).
- No frosted card, no `.r-comms` amber band on the card, no 4:5 frame. Alert state turns the window rim and brackets crimson.
- Placeholder silhouette: round head on a domed shoulder shape (avatar style), one connected outline.
- The Subtitles bubble (Wave 41) sits above the window; the Chief toast offset uses `--sofia-r`.
- Window is 228px at 1280 wide, 184px under 1100px, 176px under 700px tall.

## Tests
- Updated for the new layout: wave11, wave13, wave17, wave22, wave26, wave33, wave39, wave39-1, wave41.
- Full sweep on this branch: all pass except the known baselines (`map-parlour`, `wave3a`, `wave19c`, `wave7`, plus `wave18c`), which were skipped, and `wave14`, which is timing-flaky under load (passes alone, 3 of 4 runs).
- `offline.test.js` needed the manifest rebuilt (1814 files, 26.3 MB).
- Screenshots were checked by eye at 1280x800 and 1024x600. Reduced-motion is covered by the suites' existing runs.

## Not done
- The waveform is CSS-animated only. A real Web Audio level tap (clips only; `speechSynthesis` has no audio tap) was parked.

## Follow-ups from the playthrough
- Panel restyled to the owner's reference on `claude/wave42-panel` (lighter, slightly see-through window, inward edge glow, slim pixel-sized brackets, silhouette kept).
- Sofia's name and location are now a left-aligned tab joined under the window; the lower bracket wraps both.
- Later: a Rive character replaces the silhouette. It goes in `.sofia-comm__viewport` (see `sofiaFrame` in `js/command-desk.js`); the rim and edge glow are drawn over it.
