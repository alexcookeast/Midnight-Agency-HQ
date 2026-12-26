# Handoff: Wave 54 (25 Dec 2026)

Repo: `alexcookeast/Midnight-Agency-HQ` (**public**). Everything through Wave 54 is in `main`. Read this first; it replaces `handoff-wave44.md`.

## What the game does now
- Flow: entry code → Chief's call → Sofia coaches in 3 steps → visit a location → ask questions → pick the next city from picture cards using the clue → warrant → arrest finale.
- Clues about sights match the destination city. Travel is a glowing dot with no timers. Recorded music per mood.
- "Tell me about this place": several facts for every city a case can use.

## Since Wave 49
| Wave | Change |
|---|---|
| 50 | Removed the dashed outline shown while planning a trip |
| 51 | City facts (`js/city-trivia.js`) |
| 52 | Script Editor publishes to the site; variable glossary |
| 53 | `[if …] [else] [end]` and `[or]` in lines (`js/dialogue-template.js`); reports, clues, finale, calls, hints and city words editable |
| 54 | Name and extra values per entry code (`js/players.js`) |

## Editing dialogue
- Open `player-dashboard.html?dev=1` → Settings → GM Suite. Default user `GM`; passcode and clearance key `MIDNIGHT-GM` unless changed.
- Typing saves a draft in that browser. **Publish to the site** commits `js/dialogue-published.js` to `main` using a fine-grained GitHub key (Contents: read and write, this repo only). So pull before merging anything.
- Syntax, variables and limits: `docs/DIALOGUE.md`.
- Players: stored in the browser unless "Also publish these to the site" is ticked. The repo is public: first names or nicknames only.

## Not verified
- A real publish with a real key (tests simulate GitHub).
- Anything on the Fire tablet itself. She mostly plays on desktop.
- That the public game link still works: GitHub reports the repo moved to the capitalised name `Midnight-Agency-HQ`.
- The facts for the 23 treasure-case cities (written from general knowledge).

## Tests
- Unit: `node tests/<name>.test.js`. Run `node scripts/build-sw-manifest.mjs` first after any change. `wave7.test.js` is random and fails now and then.
- Browser: `NODE_PATH=$(npm root -g) node tests/<name>-e2e.js`. Run them one at a time (some share ports). They rewrite `assets/audio/voices/index.json`: restore it before committing.
- Last full browser run: Wave 53. Failing there and also without that change: `wave17`, `wave19c`, `wave3a`, `wave7`; flaky: `wave18c`. Wave 54 ran the unit tests and related browser tests only.

## Still not editable
Mission briefing, Case File labels, reply buttons on calls, pop-up notices, story messages, names of sights.

## Next
1. **Priority (owner, 25 Dec):** bring the rest of the map's 743 cities to life. Only about 44 can be in a case or have facts. To settle first: which can join cases, and whether they open as her rank rises (idea, not agreed).
2. Rive characters for Sofia and the Chief replace the "video offline" silhouettes.
3. Whatever she trips over while playing.
