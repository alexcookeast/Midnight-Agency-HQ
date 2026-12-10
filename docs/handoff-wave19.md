# Handoff: Midnight Agency HQ after Wave 19 (slices A-D)

Repo `alexcookeast/Midnight-Agency-HQ` (moved from `midnight-agency-hq`; pushes still work), branch `wave1-stabilize`, local clone `/home/claude/midnight-agency-hq`.
Last commits: `1962bb7` A, `54962a6` B, `69274bf` C, `a8c2a0a` D, then a timestamp/manifest refresh.

## Project rules (do not break)
Offline PWA, vanilla JS, for a 7-year-old on 1024x600 (Fire tablet) and 1280x800. Touch targets >= 44px, `prefers-reduced-motion`, single-popup queue pauses clocks (`popupBusy()` / `readingNow()`), `sw-manifest.json` well under 25 MB (now 20.1 MB), no login wall in normal play, zero name spoilers in clues, Sofia is the one partner. Palette: slate `rgba(18,25,42,.88)`, parchment `#F4EFE2`, teal `#2DD4BF`, amber, crimson `#EF4444` for alerts only. Leave `_city-batches.html`, `_portrait-quarantine/`, `prototypes/` alone.
Commit trailers: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_01WUphg8KQZ9PiSe9biVeNXd`.

## Where things live
- Plot engine: `js/plot-engine.js` (trigger schema, gates, syndicate ladder, `validate`). Store key `midnight_agency_plots_v1`. Desk hooks `plotEvent/plotScan/plotPump/plotShow` in `js/command-desk.js`.
- Accounts: `gm-suite/accounts.js`; game side `accountId` in `js/ma-config.js`; story import `js/plot-sync.js`.
- GM gate/server: `gm-suite/gm-auth.js`, `gm-gate.js`, `gm-server.js`, `server.mjs` (Node built-ins, scrypt, `ma_gm` cookie, `X-MA-GM: 1`, data in gitignored `gm-data/`).
- Builder/art: `gm-suite/plot-builder.js`, `art-attach.js`, `image-processor.js`; `/api/assets` -> `assets/plothooks|portraits/` + `assets/asset-index.json`.
- Cast: `js/cast-store.js` (`midnight_agency_cast_v1`), `gm-suite/cast-studio.js`, voice overrides in `js/voice-cast.js`, faces via `castFace()` in command-desk and `avatar()` in `js/call-ui.js`. Bake: `/api/voices`, `/api/voices/bake`, `scripts/generate-voice-clips.mjs --overrides --cast`.
- Dialogue: `js/dialogue-data.js` (37 scripts), `js/chief-calls.js`, `js/sofia-coach.js`, `gm-suite/script-editor.js`.

## Tests (run one e2e at a time, `export NODE_PATH=$(npm root -g)`)
Unit: `node tests/wave19a.test.js` ... `wave19d.test.js`, `offline.test.js` (needs `node scripts/build-sw-manifest.mjs` after adding files).
E2E: `wave19a/b/c/d-e2e.js`, `wave18e-e2e.js`, `onboarding-e2e.js`. Ports 8146-8151.
Known flaky once: `wave7` unit and `wave9` e2e (random counts); re-run.
Known stale (fail at HEAD before my work, old `#dossierSheet .dossier .sk` selector): `gm-characters-e2e`, `ui-pass`, `wave3b`.

## Open items
1. Bake the ~250 pending Kokoro lines on a machine with Kokoro + ffmpeg: `node scripts/generate-voice-clips.mjs`, then rebuild the manifest. Or run `node gm-suite/server.mjs` there and use the Cast Studio bake buttons. Never run here: no network, no Kokoro.
2. Server-mode browser tests (asset upload, bake via UI) are untested in a browser; only Node-tested. The server writes into the repo's `assets/`, so test in a temp copy.
3. Cast Studio line editor duplicates the older Script Editor; editing one leaves the other stale until reload. Consider sharing one row component.
4. Update the three stale e2e suites to the new Dossier/Clues selectors.
5. Chief call voice pitch/rate use CastStore; Kokoro voice only applies after a bake (clips are keyed by text, not voice, so use "Re-record all" after a voice change).
6. GM first-run static credentials are GM / MIDNIGHT-GM (page warns); server first run prints credentials once or use `MA_GM_USER`, `MA_GM_PASS`, `MA_GM_KEY`.
