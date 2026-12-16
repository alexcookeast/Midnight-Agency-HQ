# Wave 33 handoff: one world scale, merge, Sofia portrait, intruder warning, Rive prep

## Scale (merged to `main` first, commit a570ab5)
- Every landmark now uses ONE size rule (`sizeOf` in `js/iso-city.js`), alone in a city, in a cluster, or standalone. The old "alone" boost and the solo `f: 1` are gone.
- The live map paints every cluster and standalone site at the same px-per-engine-unit (`IsoLive.unitScale`: desk 0.40, tablet 0.32, times a 0.9..1.1 zoom damp). No per-cluster fitting. `targetWidth`/`maxHeight` no longer exist.
- Tests: `iso-live.test.js` (a landmark has the same scale alone and inside its city), `wave32-e2e` (all clusters and standalone sites share one `scale()`).

## Intruder warning, logging, Sofia
- `js/command-desk.js`: full-screen `#intruderSheet` (alertdialog) on a fresh alert. Goes through `openLayer`, so clocks pause like any sheet; waits behind any other popup (checked each second); only for alerts heard in the last 10 minutes (older ones are logged, not flashed). Settings > Alerts has a toggle (`ma_intruder_warning`); off = still logged to Comms. The red pulse behind it is decoration, `pointer-events: none`, static under reduced motion.
- `js/tripwire.js` logging: duplicates are caught by device + kind + real timestamp as well as id; a full store drops mailed-and-warned status events first, never an unshown alert; events carry `mailed` and `warned` flags; `incidents()` is the one roll-up the terminal, Comms and the warning share (the Security terminal now lists incidents with hit counts, not raw hits).
- Sofia: portrait is 4:5 with rounded corners (`aspect-ratio`); it pops up when her window appears; instant under reduced motion.
- Tests: `tripwire.test.js` (new), `wave33-e2e.js` (new: 1280x800, 1024x600, 1280x800 reduced motion).

## Rive prep (no runtime in the offline bundle)
- `js/rive-hook.js`: `register({key: "./assets/rive/x.riv"})` (local paths and blob: only), `load()` (no request at all until a rig is registered; failure is silent), `setDir()`.
- `js/character-rig.js` (moved from `lab/`): `create(canvas, {rig: "sofia"})` draws the stand-in at once and swaps in Rive when the runtime and file are there. Needs state machine `Character`, number input `state` 0 idle / 1 walk / 2 scan / 3 caught. Colours come from `IsoTheme`.
- `lab/rive-lab.html`: pick a `.riv` from your computer, try states, facing, reduced motion. The runtime for it is vendored in `lab/vendor/rive/` (canvas-lite 2.26.7, MIT, ~0.8 MB), which is NOT in `sw-manifest.json`.
- To ship rigs: copy `rive.js` and `rive.wasm` to `assets/rive/` (+0.8 MB; the bundle is 24.2 MiB of 25, so check the budget) and call `RiveHook.register({ sofia: "./assets/rive/sofia.riv" })`.
- Not done: nothing in the game calls `CharacterRig` yet; the Sofia window still uses her drawn face.
- `tests/rive-hook.test.js` uses a mock runtime (23 checks). Real `.riv` playback is untested: I have no `.riv` file.
