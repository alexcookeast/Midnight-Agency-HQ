# Wave 41 handoff: dock backing, portrait-first Sofia card, Subtitles

Branch: `claude/wave41-ui`, built on `claude/wave40-maxzoom` (`6a72e7d`). `origin/main` was still at `041700a` when this was written, so Wave 40 and Wave 41 both wait on a merge go-ahead.

## What changed
- **Dock backing.** The bezel fill is now the frosted slate token (`rgba(18, 25, 42, 0.88)`, 14px blur) instead of an opaque fill, still chamfered with the teal rim, so icons stay legible over bright coast and water.
- **Dock hover.** Buttons and icons keep one fixed size. The old icon scale-up is gone; hover only changes colour, glow, opacity and a 1px lift (no lift under reduced motion). No ring or border (keeps the earlier no-circles rule). Unread cue is still the single crimson dot.
- **Sofia card.** Portrait first (4:5) with a two-line footer: `Sofia Reyes - Field Agent` and her city (`HQ` if she has no station). No dialogue, banter or typing dots on the card. Status is carried by the dot, the crimson rim for alerts, and her footer button's aria-label (for example "Talk with Sofia, tap the alert pin!"). The comms-degraded banner is now a small amber radio mark in the corner, not a band over her face. Card is 208px wide (184px under 1100px); `--sofia-r` and the City Scene / counter-attack clearances were updated for the taller card.
- **Subtitles.** Settings > Display > "Subtitles while Sofia speaks" (off by default, `ma_subtitles`). While she speaks, her words show in a bubble above the card (decoration, no taps, up to 4 lines). The bubble is a sibling of the card, so the portrait frame never moves. Chief and suspect lines never use it. `VoicePlayer.current()` now reports `{speaking, role, text}`.

## Tests
- New `tests/wave41-e2e.js` (port 8195): 65 assertions at 1280x800, 1024x600 and 1280x800 reduced motion (frosted backing, fixed button rects and icon scale during a pointer sweep, footer text, no dialogue, Subtitles toggle and persistence, frame unchanged, Chief toast clear of card and bubble).
- Updated for the new design: wave12, wave13, wave17, wave22, wave26, wave39-1.
- Passing this pass: unit tests (offline 1997 checks after the manifest rebuild), wave11b, 12, 13, 17, 20, 21, 22, 26, 28, 32, 33, 34, 35, 36, 38, 39, 39-1, 40, 41, bubbly-map. Landmark suites (20, 21, 32, 34, 35, 36, 38) ran with `&landmarks=1` after the final `toPx` change.
- `wave40` failed once under load ("overview: no buildings shown", the visibility transition) and passes alone. `wave18c` fails the same way on the Wave 40 baseline: the Chief's new-case call lands on its `#agentChip` click. Both are timing races, not from this pass.
- Left untouched as requested: `map-parlour`, `wave3a`, `wave19c`, `wave7`.
- Secret scan clean. Manifest 1814 files, 26.3 MB (unchanged).

## Notes
- Subtitles only appear when Sofia actually speaks, so with Sound or Voices off there are none.
- The old status wording on the card (for example "Tap the alert pin!") is no longer printed there; say if you want a one-word status chip back.
