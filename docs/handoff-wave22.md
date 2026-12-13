# Wave 22 handoff

Baseline `main@77ff212` (Wave 21). Wave 22 is pushed in two parts: `e01c0c5` (HUD, Comms, Case file, counter-attacks, trait pools) and the follow-up commit (map, Sofia card, splash, tests).

## What changed
- **Basemap:** `data/geo/land.json` is Natural Earth 1:50m (world view). `data/geo/land-detail.json` is 1:10m and is fetched lazily; `command-map.js` swaps it in when the view is 180 units wide or tighter (`lodUpdate`). Rivers and lakes are 1:10m. Rebuild with `scripts/build-land-ne.mjs` and `scripts/build-overlays.mjs` (env `RIVER_RANK`).
- **City skylines:** no circle. `MapFx.badgeBuildings(id, tier, size)` returns buildings by size (`MapFx.sizeTier`): small 2-3, mid 5-6, metro 8-10; tablet 2 / 4 / 6. Tapped city and case route show from continent zoom; other pins only when zoomed close (view width 130 or less).
- **Lens:** desk tier only. A cubic displacement filter (`#cmLens`, `?lens=0` turns it off) bends about 3-6 px at the edges. The map host carries `data-lens`. Tablet stays flat.
- **Splash:** `#splash` in `player-dashboard.html`, hidden by `hideSplash()` after boot (instantly under automation or reduced motion). Never blocks taps.
- **HUD:** Trail Warm/Quiet meter removed. Sound toggle no longer switches Music.
- **Comms:** no Evidence tab, voicemails or anonymous tips (`CaseEngine.allComms` filters old saves too). Evidence lives under the Case file Clues tab.
- **Case file:** the Case Debrief (`#caseDebrief`) is on top.
- **Dev gate:** GM Suite row and the Real-time chip only with `?dev=1`. Note: `?dev=1` also skips the passcode gate; to test standard mode, set `sessionStorage.midnight_agency_gate_v1 = "dev"` instead (see `tests/wave22-e2e.js`).
- **Counter-attacks:** the decoy kind is now a case-tied "intercepted dispatch / rerouted alert": the crew's fake alert gives a lead about the real city, and the player picks one of four cities (decoys differ on that lead, so the Factbook decides). Card is dark slate with crimson framing. No NO TIMER pill, no Hear it, no Ask HQ (Sofia's intro is spoken automatically). `CounterAttack.skip` remains only as a fallback if the cipher minigame cannot load.
- **Sofia open comms:** `#sofiaDock`, a small floating card at the top-left of the map (portrait + latest line, tap opens Comms). Hidden on the City Scene, counter-attacks and with no case.
- **Suspect Eliminator (notebook picker):** `CaseEngine.setTraitSchema(roster)` merges every `data/suspects.json` pool option into `traitOptions`, so options missing from the lineup are still selectable.

## Avatars
Not changed. Open Peeps (CC0, already bundled in `assets/portraits/open-peeps`) already draws suspects, the Chief and Sofia offline. DiceBear was evaluated but not vendored: this workspace can only reach GitHub, and its styles would need a build step. A swap would go through `js/open-peeps.js` / `js/cast-store.js`.

## Tests
- New: `tests/wave22.test.js`, `tests/wave22-e2e.js`.
- Updated for removed UI: wave11/12/13/15 e2e, wave3-step3/step4, wave20/21 unit.
- Run e2e suites one at a time (shared ports). Running some rewrites `assets/audio/voices/index.json`; `git checkout` it before committing.
- Manifest: `node scripts/build-sw-manifest.mjs` (22.7 MB, limit 25 MB).

## Browser suite status (run one at a time)
Passing: all except the three below. Stabilised this wave: gm-characters, ui-pass, wave3a, wave3b, wave16 (suspect card now lives in `#suspectFile`, not `#dossierSheet`), plus wave4/7/21 and the Comms/anonymous-tip checks in desk.
Still failing, all older than Wave 22:
- `desk-e2e`: the notebook trait picker step (`[data-trait=build]` then `.picker .pickbtn.alt`) never opens in the classic layout.
- `wave8-e2e`: the intel backdrop covers the Agents tab.
- `lab-e2e`: flaky timed-out round in the Flag Unblur game ("praise on a right answer").
transit-e2e and wave9-e2e fail only when the machine is busy; they pass alone.

## Open items
- Check the live site on the Fire tablet: skyline legibility, Sofia card position, touch targets.
- Skylines read small at tablet size; consider a brighter building fill.
- Sofia open comms is a card, not a full call replacement: incoming calls still ring.
- Avatars (above).
