# Tripwire relay (Wave 25)

Flow: ESP32 -> Apps Script `/exec` relay -> `js/tripwire.js` -> Comms. The relay link holds a key and this repo is public: never commit it.

## Setup
1. Apps Script: paste `Code.gs` (put your secret back in `SHARED_SECRET`) and add `RemoteConfig.gs` as a second file, then Deploy > Manage deployments > edit > New version.
2. Flash `../MidnightAgencyTripwire.ino` (1.2.0). Over serial: `ENDPOINT <the /exec?key=... link>`.
3. Once per device: paste the same link under "Grown-up setup" on `tripwire-lab.html`. `?tripwire=off` forgets it.
4. Only set up devices meant to receive alerts: the game removes alerts from the relay after saving them. The test page only looks.

## Behaviour
- Save first, then `POST {ackIds}` (as text/plain). Polls on boot, focus, return and reconnect, at most once a minute.
- Alerts within 15 minutes of each other are one Comms email (`incident.firstSeen/lastSeen/hitCount`). Check-ins and arm/disarm are not emails.

## Firmware 1.2.0 (from 1.1.2)
- Wall power: stays awake (`ALLOW_DEEP_SLEEP = false`), checks in every 30 s, 30 s default cooldown, motion latched by interrupt.
- Unsent events stay buffered and are resent; a pending badge or serial arm/disarm blocks older orders.
- Simulated with stand-in libraries only; not built for ESP32 or flashed.

## Open
- Badge reader code (reader model and wiring unknown). It should call `setArmedState(..., "BADGE")`.
- `TAMPER_ALERT`: needs a definition of an authorized host.
- Player Dashboard "Security" tab, after the test page works against the real relay.
