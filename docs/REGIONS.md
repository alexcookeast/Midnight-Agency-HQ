# Rank-gated regions (Wave 55)

The table is in `js/region-unlocks.js`: rank level → regions that open. It is the one place to edit.

| Rank | Solved cases needed | Opens |
|---|---|---|
| Recruit | 0 | Americas |
| Rookie | 1 (and 2 stars) | Europe |
| Junior Analyst | 3 | Asia |
| Operative | 5 | Africa |
| Specialist | 8 | Oceania (no case cities yet) |

* **Gated:** crime scene, route, picture-card choices, extra sightings, quiz options. Sights and facts follow, because they belong to those cities.
* **Not gated:** looking at the map, travelling, and the Factbook. Closed cities are only drawn faintly.
* **Case-eligible:** `caseEligible` is true for the cities in `world-factbook.js` and for map cities that have facts in `city-trivia.js`. Every other map city is false until facts exist. Route stops still come from `world-factbook.js`; map cities with facts can only be crime scenes (treasure cases).
* **Saved:** `player.unlockedRegions` (`MAPlayers.unlocks`). Regions stay open. Reset Progress, or setting a rank in the GM Suite, recalculates them.
* **Preview:** GM Suite → Player Dashboard Rules → Regions, or `player-dashboard.html?dev=1&regions=europe,asia` (or `all`). Previews are not saved to the player.
* This replaces the old "North America for the first three cases" scope in the main game. A case already open keeps its cities.
