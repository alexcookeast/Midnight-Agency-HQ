# Portrait art: Open Peeps and alternatives (Wave 18)

Open Peeps (CC0, already vendored) stays the base. Wave 18 adds variety on top rather than swapping the set:
- **Marks** (cheek scar, eyebrow scar, eye patch, freckles) are drawn as a code-built SVG layer (`OpenPeeps.markSvg`), so no new files and no size cost.
- **Facing and tilt**: each suspect is deterministically mirrored and tilted -3..+3 degrees from their id hash, so the roster no longer all looks one way.
- **Life**: slow eye dart, and a one-off gasp when busted. Transform-only, paused behind popups, off under reduced motion.

Alternatives evaluated (no network in this build environment, so none were downloaded; licences are from memory and must be re-checked before vendoring):
| Source | Licence | Fit |
|---|---|---|
| Open Peeps (current) | CC0 | Same hand-drawn style as the rest of the game; modular, so parts stay combinable. |
| Notionists / Avataaars-style sets (DiceBear) | CC0 or CC BY variants | Front-facing only, flatter; mixes poorly with Open Peeps line weight. |
| Humaaans | CC0 | Full-body, different proportions. |
| Kenney Toon Characters | CC0 | Pixel/vector mix; more game-like but a different look. |

Recommendation: keep Open Peeps plus the code layers. If a second set is wanted later, vendor it under `assets/portraits/` as SVG (a few hundred KB, far under the 25 MB manifest budget) and map it in `recipeFor`.
