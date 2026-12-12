# Handoff: Wave 21 (playtest fixes)

Pushed on `main`. Offline bundle 20.4 MB (limit 25 MB). All unit tests pass; `wave20-e2e` and `wave21-e2e` (65 checks, 1024x600 and 1280x800) pass.

## What changed
- **Map:** real Natural Earth 1:50m basemap (`data/geo/land.json`, built by `scripts/build-land-ne.mjs`); abstract map-anchored clouds; CRT is an edge vignette only (no fisheye). Time Zones button uses an SVG clock (click handler now finds the button via `closest("[data-z]")`).
- **City badges (`js/map-fx.js`):** circle base, hero landmark, 5-10 buildings poking over the rim (`badgeBuildings`). Tablet always 5 buildings, shown only for the selected city and the case route.
- **Header:** logo + name/rank is one pill-free button (`#agentChip`). It opens the Passport pop-over (`#passportPop`: cities, arrests, lab score, stamps). No standalone Passport, Music or case-title items in the bar. Music lives in Settings.
- **Esc** closes the top-most thing: Passport, sheet/layer, intel panel, Comms drawer, side panel, city card. Live calls are ended with their own buttons.
- **Chief intro** is a centred pop-up (`#obRing` inside a veil, Answer/Later).
- **Labs** is its own pop-up (`#labsSheet`, `openLabs`) that opens with or without a case. The "Ciphers" help button opens `#cipherHelp`. Labs tabs were removed from the Dossier and the side panel. "Corroborating Clues & Reading Routes" and "How Syndicate Rings are Structured" notes are deleted.
- **Case file** shows the full case title; "Case briefing" sits on the tab row with Clues.
- **Comms:** a new case sends ONE "New case file" email; scene details and ring intel ride inside it (`noComm` board entries, `details`).
- **City panel:** no stacked header strip, warrant status in its own row, on-scene findings come from Sofia ("On the scene").
- **Emoji removed** from UI chrome and cards (vector `ico()` icons in `command-desk.js`, weather SVGs in `intel-card.js`, agent badges are initials).

## Known failing tests (all fail on the pre-change baseline too)
`desk-e2e` (Comms unread count), `gm-characters-e2e` (strict-mode `summary` selector), `ui-pass-e2e` and `wave3b-e2e` (stale `.dossier .sk`), `wave3a-e2e` and `wave16-e2e` (stale dossier selectors), `wave8-e2e` (intel backdrop covers the Agents tab), `lab-e2e` (flaky timed-out round).

## Not done / next
- Check the live site on the Fire tablet (badge size, touch targets).
- Sofia open-comms portrait panel (replacing call popups) was not built.
- Extra water/transit details were not added.
- Running e2e tests in parallel collides on ports; run them one at a time.
