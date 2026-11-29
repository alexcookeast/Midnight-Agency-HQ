# Sketch parts (drop-in artwork)

Every face in the game is a **recipe** of parts stacked in a fixed order. The game already draws every part itself
(pencil-style vectors in `js/sketch-overlay.js`). Anything you add here **replaces the built-in drawing with the same
id**, or adds a new id. No code changes needed. If a file is missing or will not load, the game quietly falls back to
the built-in part, and if there is none it leaves the slot empty. The game never breaks on a bad file.

## The one rule: a 100 x 100 box
Draw every part on the same square canvas, **transparent background**, so parts line up with each other.

| Landmark | Position (in a 100 x 100 box) |
|---|---|
| Head centre | x 50, y 55 (head spans about y 26 to 86) |
| Eyes | y 52, left x 42, right x 58 |
| Brows | y 46 |
| Nose tip | y 63 |
| Mouth | y 71 |
| Chin | y 82 to 88 |
| Ears | x 28 and 72, y 58 |
| Neck | x 43 to 57, y 76 to 86 |
| Shoulders | y 80 to 100 |

Open `_template.svg` for a ready-made guide you can draw over (delete the guide layer before saving).

## Slots (bottom to top)
| Slot | Folder | What it is | How many |
|---|---|---|---|
| `base` | `heads/` | Whole head, neck and shoulders. Needs a complete picture. | exactly 1 |
| `hair` | `hair/` | Hair, drawn over the head. | 0 or 1 |
| `facial` | `facial/` | Moustache, beard. | 0 or 1 |
| `eyewear` | `eyewear/` | Glasses. | 0 or 1 |
| `headwear` | `headwear/` | Hats. | 0 or 1 |
| `neckwear` | `neckwear/` | Scarf, tie. | 0 or 1 |
| `prop` | `props/` | Held items (magnifier, briefcase...). | any number |

Stamps (WANTED, IDENTIFIED, CAUGHT) and the call / case-file frames are drawn by the game so their text stays sharp
and the snap-in animation works. Hair behind the head (ponytails) is not supported by outside files yet: draw the hair
in one piece over the head.

## Files
SVG is best. PNG or WebP (transparent, 400 x 400 is plenty) also work. Keep each file under 60 KB so the tablet
loads it fast offline. Use relative paths only (no web addresses).

## Adding a part
1. Save the file, e.g. `heads/round-01.svg`.
2. Add one line to `manifest.json`:

```json
{ "version": 1, "parts": [
  { "id": "head-round", "slot": "base", "src": "heads/round-01.svg", "label": "Round face (new art)" },
  { "id": "hat-bowler", "slot": "headwear", "src": "headwear/bowler.svg", "label": "Bowler hat" }
] }
```

* Re-using a built-in id (`head-round`, `hair-short`, `glasses-round`, `hat-fedora`, `scarf`, ...) swaps that part
  everywhere. A new id (like `hat-bowler`) makes a new part that suspects and agents can be given.
* Built-in ids: heads `head-round head-square head-long head-heart head-jowly`; hair `hair-short hair-long hair-curly
  hair-bun hair-ponytail hair-bald wig-red`; facial `mustache beard goatee mustache-fake`; eyewear `glasses-round
  glasses-square glasses-dark`; headwear `hat-fedora hat-cap hat-beanie`; neckwear `scarf tie`; props
  `prop-magnifier prop-briefcase prop-balloon prop-coffee`.
* Outside parts are not tinted. Hair, skin and eye colours only change the built-in drawings, so for outside art
  draw in neutral grey line work if you want it to suit every suspect.

## Portraits
`SketchOverlay.PORTRAITS.chief` is a fixed recipe (square head, silver hair, round glasses, tie), so the Chief always
looks the same. Agents get a stable look from their name. To give someone a fixed face, add a recipe to `PORTRAITS`.
