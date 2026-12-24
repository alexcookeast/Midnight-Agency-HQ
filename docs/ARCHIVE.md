# Archive and switched-off systems

Updated 24 December 2026 (Wave 46). Purpose: find anything set aside without hunting.

**Full snapshot:** branch `archive/full-build-2026-12-22` (commit `4360a47`) holds the whole game as it was before this trim.

To bring one removed file back:

    git checkout archive/full-build-2026-12-22 -- path/to/file
    node scripts/build-sw-manifest.mjs

## Active (in the game)

Map, travel, City Scene, Case file (suspect notebook, clues, history, warrant), World Factbook, Sofia and her voice, Chief calls, Comms, music and sound, Settings, training, holiday overlay, Rive hook (for Sofia's character later).

## Works in progress (code stays, switched off)

Switch one on by adding `?wip=NAME` to the game's address. Several: `?wip=labs,security`. All: `?wip=all`. The switches are in `js/features.js`.

| System | Switch | What it does | Files | To finish / restore |
|---|---|---|---|---|
| Labs and minigames | `labs` | Labs menu button: photo unblur and code cracking; "Try it in the lab" buttons | `js/minigame-slots.js`, `js/unblur-lab.js`, `js/cipher-lab.js` | Needs a playtest |
| Surprise interruptions | `counter` | "Sofia needs help with a message" pop-ups during a case | `js/counter-attack.js`, `js/counter-ui.js` | Needs a playtest. `?counter=1` still forces one |
| Microphone replies | `mic` | "Speak" button on calls | `js/voice-input.js`, `js/call-ui.js` | Untested with a real microphone |
| Security tab and tripwire | `security` | Security menu button, motion-detector link, full-screen warning and its setting | `js/security-terminal.js`, `js/tripwire.js`, `tripwire-lab.html`, `MidnightAgencyTripwire.ino` (in `docs/`), `docs/tripwire-relay/` | Turn on when she is promoted and receives the detector. Today only the address switch exists; unlocking by rank still has to be built |
| Story updates | `story` | Settings box for pasting a story file | `js/plot-sync.js`, `js/plot-engine.js` | GM tool |
| GM Suite | `?dev=1` (as before) | Grown-ups' editor for characters, script and plot | `gm-suite/` | Work in progress |

## Left field (ideas parked, no plan yet)

| Item | State | Files |
|---|---|---|
| Landmarks and wonders | Off unless `?landmarks=1`. Still downloaded for offline use (about 4.5 MB) | `js/landmarks.js`, `js/wonders.js`, `js/landmark-hints.js`, `js/iso-*.js`, `assets/landmarks/`, `assets/wonders/` |
| Lab experiments | Never part of the game, not downloaded | `lab/` |
| Old two-panel layout | Only with `?layout=classic`. Many tests still use it, so it stays for now | inside `js/command-desk.js` |

## No longer used by the main layout (Wave 46, code stays)

She now works out the next city from the clue, so these only run with `?layout=classic`:

- Flashing markers on possible cities, decoy markers, and their radar chime (`js/alert-pins.js`).
- The countdown after the crime scene, and with it the "suspect moved on" new sighting at the last city.
- The warrant pill on the location card (the Case file has the warrant).
- Chase music during a hot trail. It now plays only in the arrest finale (and in surprise interruptions if switched on).

## Removed (restore from the archive branch)

| File | What it was | Why removed |
|---|---|---|
| `hq-classic.html` | Old "Phrasebook & News" page (language finder, world ticker), linked from inside the game | Superseded. Its language finder is a useful reference for country sorting |
| `case-desk.html` | Redirect stub for an old address | Nothing needs it |
| `factboot-test.html`, `js/factbook-ui.js`, `js/factbook-loader.js` | Developer test page for loading Factbook data, and its two scripts | The game never loaded them |
| `suspect-test.html`, `js/suspect-ui.js` | Developer test bench for generating suspects, and its script | The game never loaded them |

## Kept, although developer-only

`tablet-test.html` and `tablet-test2.html`: check pages for speech and screen on a real device.
