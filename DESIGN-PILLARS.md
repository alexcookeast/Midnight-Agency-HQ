# Midnight Agency HQ: design pillars

The player is a 7-year-old. When a choice is unclear, pick what is easiest for her to play.

## Play
- Choosing where to go is the game. Clues never give the answer away, and never name the suspect.
- Encourage looking things up in the Factbook.
- Short, kind, plain wording. No literal travel-duration text.
- Nothing covers Sofia's comm panel.
- Sofia and the Chief show "video offline" silhouettes until their Rive characters exist.

## Screen
- Desktop 1280x800 and up is primary. Fire tablet 1024x600 is the fallback.
- Touch targets 44px or larger. Honour `prefers-reduced-motion`.
- Palette: frosted slate, parchment, teal, amber, crimson.

## Size and network (as of Wave 57)
- The offline download is about 41 MB, mostly music and art. `tests/offline.test.js` fails above 45 MB.
- The game must start and play offline. The only outside requests are:

| Request | Where | If it fails |
|---|---|---|
| Open-Meteo weather | `js/intel-card.js` | Weather is left out, silently |
| Google Fonts | `midnight-agency-passcode.html` | System fonts are used |
| GitHub API | GM Suite Script Editor, only when an adult presses Publish | The draft stays in the browser |

## Content and privacy
- City facts are checked against a source before a city is promoted. See `docs/REGIONS.md`.
- The repository is public: first names or nicknames only in committed player data.
