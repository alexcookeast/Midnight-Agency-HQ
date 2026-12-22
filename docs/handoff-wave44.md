# Wave 44 handoff: recorded music per mood (merged into `main`, 2026-12-22)

- Tracks are in `assets/audio/music/` (uploaded by the owner). `MOOD_TRACKS` in `js/ambience.js` maps them: investigating = Corporate Espionage, Technoscape, City of Tomorrow; chase = Retro 80s Technology; cold trail = Digital Sunset; solved = Young Visionaries. Choices were made from the titles.
- The second number on each track is its gain, set to even out loudness. The synth loop only plays if a file fails to load.
- Credit "Music by Eric Matyas · www.soundimage.org" is in a Credits pop-up, linked from the foot of Settings; the licence requires it.
- The offline bundle grew to 41 MB. The size limit in the tests went from 27 to 45 MB (owner: don't worry about size for now).
- Test: `tests/wave44-e2e.js`. Not yet tried on the tablet.
