# Rank-gated regions (Wave 55)

The table is in `js/region-unlocks.js`: rank level → regions that open. It is the one place to edit.

| Rank | Solved cases needed | Opens |
|---|---|---|
| Recruit | 0 | Americas |
| Rookie | 1 (and 2 stars) | Europe |
| Junior Analyst | 3 | Asia |
| Operative | 5 | Africa |
| Specialist | 8 | Oceania |

* **Gated:** crime scene, route, picture-card choices, extra sightings, quiz options. Sights and facts follow, because they belong to those cities.
* **Not gated:** looking at the map, travelling, and the Factbook. Closed cities are only drawn faintly.
* **Case-eligible:** `caseEligible` is true for the cities in `world-factbook.js` and for map cities that have facts in `city-trivia.js`. Every other map city is false until facts exist. Route stops still come from `world-factbook.js`; map cities with facts can only be crime scenes (treasure cases).
* **Saved:** `player.unlockedRegions` (`MAPlayers.unlocks`). Regions stay open. Reset Progress, or setting a rank in the GM Suite, recalculates them.
* **Preview:** GM Suite → Player Dashboard Rules → Regions, or `player-dashboard.html?dev=1&regions=europe,asia` (or `all`). Previews are not saved to the player.
* This replaces the old "North America for the first three cases" scope in the main game. A case already open keeps its cities.

## Africa and Oceania (Wave 57)

Cape Town, Nairobi, Marrakesh, Sydney, Auckland and Wellington are now full case cities (6 facts and travel details). Africa has 6 eligible cities (with Dakar, Lagos, Cairo) and Oceania 3.

Still candidates, `caseEligible: false`: Johannesburg, Accra, Addis Ababa, Arusha, Dar es Salaam, Zanzibar, Tunis, Antananarivo, Alexandria, Luxor, Mombasa, Rabat, Casablanca, Melbourne, Canberra, Perth, Brisbane, Cairns, Christchurch, Queenstown, Rotorua, Suva.

**To make one a crime scene (treasure cases):** add 3 or more verified facts under its `c-..` id in `js/city-trivia.js`.

**To make one a destination:** add a `js/world-factbook.js` PLACES entry (position, time zone, landmass, travel modes, note), 6 facts, its words in `js/dialogue-data.js` and coast/river in `data/local-geo.json`.

## Treasure-city fact audit (Wave 56)

Six lines in `js/city-trivia.js` were corrected or tightened (Rome, Berlin, Xi'an, Lima, Seoul, Tehran). None of the 23 cities is promoted to destination: each has 3 facts and no PLACES entry.

## Minimum pool (Wave 58)

A case needs at least 6 written destination cities (`RegionUnlocks.MIN_POOL`). If the open regions have fewer (a GM preview of Asia, Africa or Oceania alone), `topUp` adds earlier regions from the table, starting with the Americas, and the preview button says so. Real ranks never need this.
