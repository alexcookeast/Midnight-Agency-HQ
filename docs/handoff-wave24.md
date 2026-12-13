# Wave 24 handoff: open items from the next-session note

Branch `claude/wave24-open-items` (not merged into `main`, so the live site is unchanged).

## Done
- **Browser suites:** `desk-e2e`, `wave8-e2e`, `lab-e2e` pass. All three were stale or racy tests, not game bugs. Every unit and browser suite passed on this branch.
- **Departure board layout:** the Case Debrief styles (`.db-row`, `.db-h`, ...) also hit the departure board, pushing the city card off the map at 1024x600. They are now scoped to `.debrief`.
- **Skylines:** brighter building fill (`#4A6491`).
- **Tripwire:** each new motion alert becomes an HQ email (`CaseEngine.addHqMail`, `state.hqMail`), newest ten per batch. `?tripwire=` setup is unchanged.
- **Firmware 1.2.0** (not compiled or flashed): the cooldown uses the system clock so it holds across deep sleep; `CONFIG` no longer prints the Wi-Fi password.

## Checked in an emulated 1024x600 browser
Start, case, city card, Comms, Case file and Labs screens showed no tap target under 44px. The splash art is not cropped. This is not a test on the Fire tablet.

## Still open
- Real Fire tablet check: skylines, Sofia card, touch, speechSynthesis voices.
- Tripwire route: the https site still cannot call the http ESP32, so no emails arrive from GitHub Pages yet (owner's decision).
- Recording the 250 Kokoro voice lines (Kokoro is not available in the cloud workspace).
- Owner's choice: avatars, calls as open comms, extra map water/transit detail.
