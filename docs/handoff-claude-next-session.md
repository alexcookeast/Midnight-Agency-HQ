# Handoff to the next Claude session: Midnight Agency HQ

Repo `alexcookeast/Midnight-Agency-HQ` (old name `midnight-agency-hq` still redirects), branch `main` @ `d6cb757` (Wave 23), served by GitHub Pages. Game page: `player-dashboard.html`. The player is the owner's 7-year-old niece on an Amazon Fire tablet (1024x600 landscape); desktop is 1280x800+. Must be ready before Christmas.

## Working rules
- Guardrails: 44px+ hit targets, high contrast, short kid-friendly copy, zero clutter; palette slate `rgba(18,25,42,.88)`, parchment `#F4EFE2`, teal `#2DD4BF`, amber `#F59E0B`, crimson `#EF4444` (genuine alerts only). `sw-manifest.json` under 25 MB (now 23.0 MB; rebuild with `node scripts/build-sw-manifest.mjs`). No login walls. `speechSynthesis` + "Comms Down" fallback. Single-popup queue pauses the radial clocks. No suspect-name spoilers in clues. Sofia reasons with the player.
- Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01WUphg8DB1nhrEZsDVoCBEX`.
- Bash has no network (no installs). A one-line `// comment` at the end of a statement swallows the rest of the line; put comments on their own line.
- Unit tests: `node tests/X.test.js` (exit code). E2E: `NODE_PATH=$(npm root -g) node tests/X-e2e.js`, **one at a time** (shared ports; running them in parallel causes false failures). Some e2e runs rewrite `assets/audio/voices/index.json`: `git checkout` it before committing. Tests use `?dev=1`, which also skips the passcode gate (standard mode: set `sessionStorage.midnight_agency_gate_v1="dev"`, see `tests/wave22-e2e.js`).
- The owner sends specs as attached files; each wave has a `docs/handoff-waveNN.md`. Read `docs/handoff-wave22.md` and `docs/handoff-wave23.md` first.

## State
- Waves 1-23 pushed. Wave 22: HUD/Comms/Case-file cleanup, `?dev=1` gate, case-tied 4-city counter-attacks, full notebook trait pools, Sofia open-comms card (`#sofiaDock`), unboxed population-scaled skylines, desk-only lens, splash, 1:50m + lazy 1:10m basemap. Wave 23: `js/tripwire.js` (ESP32 offload, silent, saves to `localStorage["ma_tripwire_events"]`) and the splash artwork slot (`assets/splash/splash.jpg`).
- Unit suite green (`wave7.test.js` is randomised and occasionally flakes; rerun). Browser suites green except `desk-e2e` (notebook trait-picker step), `wave8-e2e` (intel backdrop covers the Agents tab), `lab-e2e` (flaky Flag Unblur round). `transit-e2e` and `wave9-e2e` only fail on a busy machine.

> Wave 24 (branch `claude/wave24-open-items`) covers items 2 (partly), 4 and part of 1. Read `docs/handoff-wave24.md` for what is left.

## Open items, most useful first
1. **Check the live site on the real Fire tablet**: skyline legibility (they read small at tablet size; consider a brighter building fill), Sofia card position, touch targets, splash crop, speechSynthesis voices.
2. **Tripwire**: https (GitHub Pages) cannot call the http ESP32 (mixed content), so it is blocked by default. Decide the route (browser insecure-content setting, local http hosting, or https for the device). Also decide how saved alerts appear in the game (suggested: one HQ email per alert). Firmware (`docs/MidnightAgencyTripwire.ino`) quirks: cooldown uses `millis()` which resets after deep sleep; `CONFIG` prints the Wi-Fi password.
3. **Record the 250 Kokoro voice lines** (needs a machine with Kokoro and ffmpeg); until then the game uses the browser voice.
4. Fix the three failing browser suites above.
5. Avatars: Open Peeps (CC0, bundled) still draws suspects, the Chief and Sofia. DiceBear was considered but not vendored (no network beyond GitHub).
6. Sofia open comms is a card, not a replacement for incoming call rings; the owner may want calls to become open comms too.
7. Not built from earlier specs: extra subtle water/transit details on the map.

## Where things live
`js/command-desk.js` (main UI: bar, Comms drawer, Case file, Labs, scenes, `renderSofiaDock`, `hideSplash`), `js/case-engine.js` (cases, comms, `traitOptions`/`setTraitSchema`), `js/counter-attack.js` + `js/counter-ui.js`, `js/command-map.js` + `js/map-geo.js` + `js/map-fx.js` (map, LOD basemap, skylines, lens, clouds, boats), `js/tripwire.js`, `data/geo/` (land.json 1:50m, land-detail.json 1:10m, rivers, lakes), build scripts in `scripts/` (`build-land-ne.mjs`, `build-overlays.mjs`, `build-sw-manifest.mjs`). Natural Earth sources were in the old scratchpad and are gone; re-clone `nvkelso/natural-earth-vector` (sparse) to rebuild the basemap.
