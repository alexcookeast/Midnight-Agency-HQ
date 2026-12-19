# Wave 39 handoff — combined HUD / Sofia / travel-rig pass

Branch `claude/wave39-hud` (from `claude/bubbly-map`). Two commits.

## Pass 1
- No open case (HQ layout): the Chief's call popup (`#chiefOffer`) with Answer / Later. Later files the case in Comms and Case with the single unread dot. Classic layout keeps the old card.
- The call ignores outside clicks and Esc. A security warning, or the codename sheet after a promotion, outranks it; it rings again afterwards (`chiefOfferWatch`).
- Drifting clouds: fewer and fainter, with a Settings > Display switch (`ma_clouds`).
- Alert reds unified to `#EF4444`. Comms pulse is an icon glow, not a ring. "Grown-up setup" is now "Station setup".
- Dev button was already behind `?dev=1`. Dock is borderless with a wave; it has six icons (Security was added at the owner's earlier request).

## Pass 2
- Sofia's window winks out while she travels and returns on landing; her audio is untouched.
- Five SVG travel rigs (bus, boat, train, plane, jet) follow the route arcs, mirrored when heading west, ink outline, teal accent.

## Tests
- New `tests/wave39-e2e.js` (159 checks). New test switch `chief=0` (like `counter=0`) keeps the Chief's call off for map tests.
- Known failing before this wave (also fail on Wave 38 `5d6ad4c` and bubbly-map): `map-parlour`, `wave3a`, `wave19c`. Not touched here.
- Manifest 1814 files, 26.3 MB (practical budget 25, test limit 27).
