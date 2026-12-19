# Claude Self-Handoff — Wave 39 merge and visual verification

## Merged into `main`
- `d8334d9` Wave 39 pass 1, `8ebee63` Wave 39 pass 2, fast-forwarded from `5aad086`. `main` = `8ebee63` (plus this doc's commit).
- Only unintended diff: the `generatedAt` timestamp in `assets/audio/voices/index.json` (browser tests rewrite it). Harmless; always `git checkout` that file before committing.
- Kept: six-icon dock (Security included), `#EF4444` alerts, "Station setup", fainter clouds plus the Settings switch, Chief's call (Answer / Later, no Esc or outside-click dismissal), `chief=0` test switch, priority order (security warning, then post-promotion codename sheet, then the Chief's call). `land.json` untouched, `Dev` only behind `?dev=1`, no external fetches.

## Bundle
`sw-manifest.json`: 1814 files, 26.3 MB (version f40a85ac942c). The practical budget is 25 MB; the test limit is 27 MB. Headroom to the test limit is about 0.7 MB. Most growth since Wave 38 is the landmark panel renders (+1.3 MB).

## Results
- Unit tests: all pass.
- Wave 39 browser suite: 159 checks pass (1280×800 and 1024×600; reduced-motion included).
- Full sweep of 49 browser suites: 46 pass. After fixing the Chief's-call interactions, `onboarding`, `wave18c`, `wave35`, `wave36` were re-run and pass. Three still fail (below).
- Looked at by eye (screenshots): Sofia's frame and rim at 1280 and 1024; the wink-out frames at 1280, 1024 and reduced motion (mid-wink at about 120 ms, gone after; reduced motion hides at once; audio untouched); bus, boat, train, plane and jet each at least once, with plane, jet and boat in both directions and under reduced motion (clear shapes, ink outline, teal accents, mirrored when heading west).
- Automated only: exact transforms for all 5 rigs in both directions; the rigs' pointer-events; no cancel calls on speech during wink-out.

## Known issues
- `map-parlour`, `wave3a`, `wave19c` fail on Wave 38 (`5d6ad4c`), bubbly-map (`5aad086`) and Wave 39 alike, so they are not from this work.
  - `map-parlour`: times out waiting for `view().w <= 100` after eight `zoomBy(0.6)`. A direct probe reaches w=22, so zoom works; the test's timing is stale.
  - `wave3a`: asserts "hovering a country makes a tick". The hover sound assertion no longer holds.
  - `wave19c`: waits for the Plot form's art picker to show "KB" and times out after 30 s.
- At 1024×600 the Chief's call bubble sits over the right edge of Sofia's card and clips its text. Sofia's card is clear of the zoom and clock controls as asked, but the two overlap each other.
- Ground rigs on short steep arcs (a bus near Oslo) rotate to about 60 degrees and look tilted. Correct by the arc rule; a cap on ground rig rotation is a taste decision.
- Test harness note: the live 1 s tick can replace test agents, so rig screenshot scripts must re-place them.

## Recommended next step
Triage the three stale suites first (each probably a one-line test update), then queue the Pizza Parlour to Passcode Gate Transformer transition. Decide whether to tidy the Chief bubble / Sofia card overlap at 1024×600 in the same pass.

---

# Wave 39.1 — water smoothing, top bezel dock, Sofia's card (branch `claude/wave39-1`, from `main` at `1e3439c`)

## What changed
- **Water:** `js/map-smooth.js` gained `denoiseOpen` and `roundedOpen` (open lines, both end points pinned). `js/map-geo.js` runs lakes (closed rings), rivers and the Seaway/Great Lakes channels through them. Tuning is in `WATER` (`lake` vw 0.03 r 0.45, `river` vw 0.006 r 0.3, `channel` vw 0.004 r 0.12). Taper steps are cut from the smoothed line so they still meet end to end. Round caps and joins, scalerank widths and zoom gating are unchanged. `land.json` is untouched.
- **Dock:** now a centred, chamfered slate bezel flush with the top edge (rim and fill are two pseudo-layers, so hover labels are not clipped), always in view. Six icons (Security kept), evenly spaced, a gentle pointer wave, one crimson `#EF4444` unread dot, no rings. A touch now presses at once (the old "first tap only reveals" is gone).
- **Sofia:** chamfered translucent card with a teal rim, status dot top right (moved out of the portrait button), a teal waveform along the bottom edge while she speaks (`VoicePlayer.onSpeaking`; the phase comes from the clock so it does not restart when the card is rebuilt). Wink-out, 4:5 portrait and audio continuity unchanged.
- **Chief's lines vs Sofia:** the toast is now centred in the space to the right of her card (`--sofia-r`), so there is no overlap at 1024×600 or 1280×800. City Scene clearance raised to suit the taller card.

## Checks
- Unit tests: all pass; `map-smooth.test.js` 55 assertions (12 new for open lines, lakes, rivers, channels, end-point pinning).
- New `tests/wave39-1-e2e.js`: 47 assertions across 1280×800, 1024×600 and reduced motion (water, bezel, card, waveform, toast clearance, no console errors, no external requests other than the optional weather tick and fonts).
- Browser sweep: everything passes except the four listed below. Earlier tests updated for the new look: `wave13` (reads the card's glass layer), `wave22` (card height bound 130), `wave26` (bezel visible at rest, icon scales, one touch presses), `wave39` (frame check).
- Viewed by eye: old vs new Great Lakes and St. Lawrence close-ups (rivers and lakes smoother, the Seaway still runs unbroken from Lake Ontario to the sea), the bezel and Sofia's card at 1280, 1024 and reduced motion, and Sofia speaking with the Chief's toast beside her at 1024. Automated only: waveform animation names and static bars under reduced motion.
- `sw-manifest.json`: 1814 files, 26.3 MB (budget 25 MB, test limit 27 MB).
- Secret scan clean.

## Still failing, same as before this wave
`map-parlour`, `wave3a`, `wave19c` (see above) and `wave7` (the Quebec City card is 412 px tall and does not fit; also fails on `1e3439c`). `wave16` passed on re-run; it showed a random-quip flake once ("Uff!" is shorter than the test's 10-character check).

## Notes
- The optional weather tick (`api.open-meteo.com`) is the one runtime request that leaves the page; it fails silently offline. Say if you want it removed.
- Not merged: this branch is pushed but `main` is unchanged.
