# Wave 31: full landmark roster, city rules, theme tokens, calmer wonders (branch claude/iso-city, not merged)

## Done
- **Roster:** `scripts/audit-landmarks.py <catalog checkout>` writes `docs/landmark-audit.md` and `lab/landmark-roster.json`: 1,077 landmarks (1,081 picked, 4 merged as repeats), each with one mode: core (< 6 km), satellite (6-35 km) or standalone (> 35 km). 23 keep their hand-built shapes (`lab/landmarks-base.js`) because the catalog has no model.
- **Sprites:** `scripts/bake-landmarks.py` bakes 1,054 catalog GLBs to isometric WebP (11 MB in `lab/landmarks/`, never in the offline bundle). Sprites hold tone levels only; the lab colours them from the theme at load, so a palette change needs no rebake.
- **Theme:** `lab/iso-theme.css` / `iso-theme.js` are the only place colours live. The engine and wonders hold token names, and a test fails if a colour literal appears in them.
- **City rules (`lab/iso-city.js`):** street-grid yaw only with agreement >= 0.35, >= 4 measured and >= 3 core models; landmarks at true offsets (core scaled up, satellites drawn closer), best known first, thinned by zoom and by 1024-wide screens; skyline height and crowns from the city's landmarks (low-rise capitals keep courtyard blocks and mansards); the 589 cities with no landmark use size tier only; standalones have no blocks.
- **Wonders:** Everest and other non-volcanic peaks have no plume; surf, falls, spouts, ripples and plumes are slower and fainter; all still under reduced motion.
- Tests: `iso-city` (255), `iso-wonders` (93), `wave28`, `wave30`, `wave31` e2e at 1280x800 and 1024x600; offline test passes; manifest 23.0 MB, no `lab/` entries.

## Not done
- Landmarks are not on the live map; the cluster is lab-only. Snapping wonders to coasts and rivers waits for the map.
- Satellites show at a compressed offset (6 km and beyond are drawn closer), not true scale.
- Not checked on a real tablet. Full e2e suite not rerun (only lab, test and docs files changed).
- Regenerate sprites: `python3 -I scripts/bake-landmarks.py <checkout>` (about 90 s).
