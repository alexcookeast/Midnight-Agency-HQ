# Tripwire relay (Wave 25)

Flow: ESP32 -> Apps Script `/exec` relay -> `js/tripwire.js` -> Comms. The relay link holds a key and this repo is public: never commit it.

## Setup
1. Add `RemoteConfig.gs` to the Apps Script project and follow the steps at the top of the file.
2. Once per device: open `tripwire-lab.html?tripwire=<URL-encoded /exec?key=... link>`, or paste the link under "Grown-up setup". `?tripwire=off` forgets it. The game and the test page on the same site share it.
3. Only devices meant to receive alerts should be set up: the game removes alerts from the relay after saving them. The test page only looks.

## Behaviour
- Save first, then `POST {ackIds}` (as text/plain). Polls on boot, focus, return and reconnect, at most once a minute.
- Alerts within 15 minutes of each other are one Comms email (`incident.firstSeen/lastSeen/hitCount`). Check-ins and arm/disarm are not emails.

## Firmware work still needed (needs the 1.1.2 source)
- Apply `armed` and `cooldownSec` from the POST reply.
- Check in regularly while awake. In 1.1.0 an awake board only posts on events, and a disarmed one ignores motion without posting, so it could not be re-armed remotely.
- `TAMPER_ALERT` only for an unauthorized computer while armed or a real host anomaly; never for plain USB power-up.
- NFC badge arm/disarm should post `MOTION_ARMED` / `MOTION_DISARMED`.

## Not done
- Player Dashboard "Security" tab: waits for the test page to work against the real relay.
- Nothing here has run against the real relay or device; tests use mocks.
