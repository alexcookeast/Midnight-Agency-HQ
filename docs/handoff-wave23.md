# Wave 23 handoff: tripwire offload + splash slot

## Splash slot
- Artwork: `assets/splash/splash.jpg` (your 1920x1080 art). Replace that one file to swap it; any 16:9 image works. It is `object-fit: cover`, so on 1024x600 and 1280x800 about the middle 85% shows: keep text away from the outer ~7% of each side.
- Markup: `#splash` in `player-dashboard.html` (comment above it explains the slot). If the file is missing the built-in wordmark SVG (`.splash-fallback`) shows instead. The splash never blocks taps and leaves after boot (instantly under automation or reduced motion).

## Tripwire offload (`js/tripwire.js`)
- On boot (only if a device address is saved) and when the tab becomes visible again (at most once a minute) it calls `GET <device>/api/events`, saves new events to `localStorage["ma_tripwire_events"]` (deduped by device + id + timestamp, capped at 200), then `POST /api/events/ack` with `{"ids":[...]}`. It never acks an event it failed to save. Every failure is silent; no UI, no clock effect.
- Set the device once: open the game with `?tripwire=http://<device-ip>` (remembered in `ma_tripwire_url`), or `Tripwire.setUrl(...)`. `?tripwire=off` clears it. `Tripwire.events()` reads what was saved; `Tripwire.status()` shows the last attempt.
- Nothing in the game reads the events yet. The next step is deciding how they appear (for example an HQ email: "Motion in HQ at 2:10 am").
- Firmware copy for reference: `docs/MidnightAgencyTripwire.ino`.

## Things to know
- **Browsers block this from the GitHub Pages site.** Pages is https; the ESP32 only speaks http, and an https page may not call an http address (mixed content). The helper detects that and skips quietly (`Tripwire.status().reason`). To make it work: allow "insecure content" for the site in the browser's site settings, serve the game from the same local network over http, or put the ESP32 behind an https address. Chrome may also ask permission for local-network access.
- Firmware notes (not changed): `rtcLastAlertMs` uses `millis()`, which restarts after deep sleep, so the 3-minute cooldown does not hold across sleeps; the `CONFIG` serial command prints the Wi-Fi password; the ack parser matches digits in the body, which works for `{"ids":[1,2]}` and `{"all":true}`.

## Tests
`tests/wave23.test.js` (18 checks) and `tests/wave23-e2e.js` (21 checks, mocked device, both viewports). Manifest 23.0 MB (limit 25).
