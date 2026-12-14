# Wave 26 handoff: HQ desktop redesign

Branch `claude/hq-redesign`, built on top of `claude/relay-firmware` (neither is merged).

## Built
- Full-screen World Map with an inset teal lens line and edge telemetry (`js/hq-shell.js`).
- Top-left logo, Agent Name and Rank.
- Top-center dock (Case, Comms, Factbook, Labs, Settings), hidden until hovered, with magnification falloff. On touch, the first tap reveals it.
- Bottom-left Sofia window with expression, typing dots and pop-out options.
- Frosted-glass panels, including `tripwire-lab.html`.
- `?layout=classic` keeps the old layout.

## Departures and open items
- A small teal dot pulses at top center when there is unread news, even with the dock hidden.
- The splash page is unchanged.
- Firmware 1.2.0 is checked only against a stub simulation. It has not been compiled for ESP32 or flashed.
- The relay is tested only against mocks. Deploy the new `Code.gs` before using the Guard buttons.
- Badge reader code is not in the sketch (reader model and wiring needed).
- `TAMPER_ALERT` is not emitted: "authorized host" is undefined.

## Tests
All suites passed except `wave9-e2e`, which is intermittent (timing, and one random-case check); it passed three reruns in a row and also fails at times on `main`. `wave7-e2e` failed once and then passed.

## Follow-up: desktop refinements
- One Sofia window: portrait opens her City Scene (Plot route lives there), text opens Comms or whatever she is waiting on. The send card and options pop-out are gone.
- Comms is a centred frosted pop-up (click outside to close).
- Dock icons are bare and swell in a wave.
- Symbol characters replaced with words or drawn icons.
- No NFC badge reader exists yet.
