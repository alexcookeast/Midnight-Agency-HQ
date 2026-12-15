# Wave 30: landmark audit and natural wonders lab (branch claude/iso-city, not merged)

## Done
- `scripts/audit-landmarks.py <alexwohlbruck/landmarks checkout>` writes `docs/landmark-audit.md` and `lab/landmark-roster.json`. Nothing is baked into the city lab yet.
- `lab/iso-wonders.js` + `lab/iso-wonders-lab.html`: 38 procedural wonders in 7 archetypes, four tones plus ink, gentle loops, still under reduced motion.
- Tests: `tests/iso-wonders.test.js`, `tests/wave30-e2e.js`.

## Waiting on the owner's review of the audit
1. `scripts/bake-landmarks.py` (GLB to isometric WebP) is written and tried on eight samples only. It needs the four-tone palette and the roster filter before a full run.
2. City lab: street-grid yaw, relative placement within 5 km, skyline envelope, satellite and standalone rules, 1024x600 thinning, four-tone palette.

## Later, at map integration
Snap coastal wonders to the shoreline and waterfalls to rivers. Keep the whole manifest under 25 MB (23.0 MB now, so about 2 MB of headroom).
