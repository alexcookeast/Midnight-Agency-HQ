# Midnight Agency Handoff (updated Thu 2026-11-26, after Wave 2; deadline Dec 25, 2026)

Repo: `alexcookeast/midnight-agency-hq`. This file replaces the older Spy App project handoff
(dated 2026-11-23), which described a single-file v6 `index.html` and a separate "Track B" landscape
OSINT desk. Neither matches the repo.

## 1. Active track (decided)

The **modular multi-page app** is the active and only track:

```
index.html  (pizza parlour cover)
  -> secret order (pickles + olives + mushrooms, or the voice/phone order)
  -> midnight-agency-passcode.html  (agent passcode gate, codename claim)
  -> player-dashboard.html          (player HQ)
       -> case-desk.html            (the game: cases, agents, warrants)
gm-suite/midnight-agency-backend.html  (GM settings; reached directly, not via the gate)
```

No build step. Plain `<script src>` files, no ES modules except `js/factbook-loader.js` / `js/factbook-ui.js`.
Works from a local server or a static host.

Retired and **not** in the repo: the v6 single-file game (save key `midnightAgency1`) and the Track B
"OSINT Analyst Desk" prototypes (`News.html`, `VoiceSynthesizer.html`, `Factbook.json`). They still sit in the
Spy App project for reference. Their ideas (radio voices, newspaper clipping, scene photos) are optional, not planned.

## 2. Files

| Path | Role |
|---|---|
| `index.html` | Pizza cover, cart, `AgencyVoice` voice/phone order, holiday overlay hook. Reads config only. |
| `midnight-agency-passcode.html` | Passcode gate + codename claim. Sets the gate-passed marker, then opens the dashboard. |
| `player-dashboard.html` | Player HQ: rank/stars/trust header, HQ world map (16 countries), phrasebook, news ticker. The mission card and Cases tab open the Case Desk. Requires the gate. |
| `case-desk.html` | **The game (Wave 2).** Landscape desk: HQ feed, Country board (Fact / Rule Out / Send), Agents, Warrant, case summary, Passport. System fonts, no external requests. Requires the gate. `?speed=N` speeds up real-time clocks for testing. |
| `gm-suite/midnight-agency-backend.html` | GM credentials, player rank/codename/passcode, holiday overlay settings. |
| `js/ma-config.js` | **Single source of truth** for config, rank rules and the gate check. Loaded by all four pages above and used by `world-factbook.js`. |
| `js/holiday-overlay.js` | Light snow dots only (no sleigh, no sound, never takes a tap). Scoped to `index.html` (`#pizza`) only. |
| `js/world-factbook.js` | `PLACES` (21 cities), `TRAVEL_MODES`, `findPlace`, `pickPlace`, `planRoute`. |
| `js/factbook-loader.js`, `js/factbook-ui.js` | Country data loader (lite/standard modes) and UI; test page `factboot-test.html`. |
| `js/suspect-generator.js` | `SuspectEngine`, `createFreshSuspect`, tiers, escape/promotion, cooldowns. |
| `js/crime-generator.js` | `CrimeEngine`: crime creation, lifecycle, heist stages. |
| `js/agent-roster.js` | `AgentRoster`: 8 named agents (2 per continent), starter crew of 3 on different continents, XP/levels, rapport, travel-time tiers, lucky-break odds. |
| `js/case-engine.js` | `CaseEngine`: one incident = one case arc; real-timestamp travel; clock held while an agent waits on scene; soft escalation; on-scene focus (Transit / Locals / Records); clue parts, decoys, lineup; persistence. |
| `js/warrant-engine.js` | `WarrantEngine`: warrant terminal, bust outcomes, stars / trust / agent XP, passport stamps, ring leader exposure. |
| `tests/wave2-sim.js` | `node tests/wave2-sim.js`: 6,600+ assertion simulation of whole cases against the real data. |
| `js/suspect-ui.js` | Drives `suspect-test.html` (the engine test bench). |
| `data/*.json` | `suspects.json`, `crime-rings.json`, `recurring-suspects.json`, `world-factbook.min.json`, `factbook-index.json`, `countries/<iso2>.json` (194). |
| `scripts/build-factbook.mjs` + `factbook-overrides.json` | Generate the factbook data. |
| `docs/place-schema.md` | Proposed canonical place ID/join schema (needs sign-off). |
| `suspect-test.html`, `factboot-test.html`, `tablet-test.html`, `tablet-test2.html`, `sw.js` | Test pages. `sw.js` only caches `tablet-test.html`; it is **not** an offline cache for the game. |

## 3. Storage

| Key | Where | Owner / contents |
|---|---|---|
| `midnight_agency_config_v1` | localStorage | `js/ma-config.js`. `gm{userName,passCode,clearanceKey}`, `player{rank,userName,passCode,stars,trust}`, `passcodeToppings`, `secretPhrase`, `gateUrl`, `npcs`, `christmasEnabled`, `snowDensity`, `snowSpeed`. |
| `midnight_agency_settings_v1` | localStorage | `js/factbook-loader.js`. `performanceMode` = `lite` or `standard`. |
| `midnight_agency_gate_v1` | sessionStorage | "Passcode gate passed" marker. Set by the gate; read by the dashboard and Case Desk. |
| `midnight_agency_cases_v1` | localStorage | `js/case-engine.js`. Whole game state: cases, agents, rings, passport, stats. Resetting it (`CaseEngine.reset()`) starts a fresh run; stars and trust live in the config key and are not reset. |
| `ma_desk_sound` | localStorage | Case Desk sound on/off. |

Rules (all in `js/ma-config.js`; do not reimplement them in a page):
- **Rank comes from stars:** `>= 5` Field Agent (level 3), `>= 2` Operative (level 2), else Rookie (level 1). The stored `player.rank` is only a cached copy.
- `WorldFactbook.TRAVEL_MODES[*].minRank` uses those levels: transit/road/ferry/rail = 1, flight = 2, charter = 3.
- Always write through `MidnightAgencyConfig.write / writePlayer / addStars / addTrust`. They re-read storage first, so a stale tab cannot overwrite a GM edit. Never keep your own star counter.
- Codename is only available past Rookie.
- The old `dashboardUrl` key was really the gate URL. It is migrated to `gateUrl` on read and dropped on the next write.
- **Gate:** `player-dashboard.html` and `case-desk.html` redirect to the gate unless the gate was passed this session. Testing bypass: add `?dev=1` (or `?bypass=1`) to the URL.

## 4. Current state

Working (verified in Node and in a landscape browser):
- Cover to gate to dashboard to Case Desk flow, GM settings, holiday overlay, shared rank/config contract.
- Suspect, crime and place wiring from Wave 1 (name pools, recruiting roots, hubs, lifecycle: open / escalated / cold / resolved).
- **Cases:** every stolen good is its own case with its own win screen, stars, XP/rapport and summary. A case is a route of 3 / 4 / 5 cities by rank (+1 for ring-leader cases). A clue about the next city comes with a Guess Who? board (3 / 4 / 5 decoys), each decoy provably contradicting the clue.
- **Clocks:** all real timestamps, so cases keep moving while the tablet is off. When an agent arrives and checks in, the case clock is held until the player gives orders. If the 12 h clock runs out the suspect slips one stop further and HQ sends a fresh clue (soft escalation); a case never disappears and stays solvable.
- **Agents:** 8 named agents. Each new run deals 3 starters on 3 different continents; Priya and Kofi unlock at Operative, Elsa at Field Agent, Diego after 3 solved cases. Travel: same landmass 15-45 min, same continent across water 60-120 min, other continent 2-6 h.
- **On scene:** Transit & Ports (best for trails), Locals & Shops (best for suspect details), Scene & Records (both, never empty). 10-20% lucky break (named city or a decisive suspect trait), with a distinct callout and agent voice.
- **Warrant and bust:** prints only with 1+ matches (gamble allowed with several). Clean bust = 1 star, +1 for no wrong turns, +2 for a ring leader; also +1 trust for a clean case, XP, rapport and passport stamps. Warrantless bust, wrong city and wrong person each cost trust and rapport.
- **Ring leaders:** each ring tracks `capturedMemberIds`, `intelFragments`, `leaderExposed`. Odds 18% / 50% / 55% / 95% / 100% on the 1st / 2nd / 3rd / 4th / 5th+ capture; an exposed leader appears as a new high-stakes case.
- Stars come only from solving cases and GM edits. The old tap-for-a-star placeholders on the dashboard were removed.

Not built:
- GM editors (case creator, dossier/ring editor, synth/passcode bench), and nothing in the GM suite shows case or agent state yet.
- **Offline.** Everything in the Case Desk is local files, but `sw.js` caches only `tablet-test.html`. The game needs a service worker (or similar) listing the pages, `js/`, `data/` (including the 21 playable countries) and the 21 flag SVGs before it can be trusted offline. The Dashboard still loads Google Fonts and Open-Meteo.
- The Case Desk needs a web server (it `fetch`es JSON). It will not run from a `file://` path.
- Voices use `speechSynthesis` with per-agent pitch/rate only. The radio filter and squelch from the original spec are not built.
- Tuning not validated with the real player: one sharp case promotes Rookie to Operative (2 stars); 12 h thwart clock; lucky-break odds.
- Known Factbook data errors: `drivingSide` always "right", capitals are centroids, Zimbabwe currency is BWP, Vatican population "Unknown", diacritic-broken tag slugs. The country data's flag text is "Official national flag of X" for every country, so clues use the flag SVG instead.
- The GM unlock compares against plaintext defaults (`GM` / `MIDNIGHT-GM`). Fine for a family game; do not reuse real passwords.

## 5. Audience and standing constraints (unchanged)

- 7-year-old niece (grade 2 French immersion; Ghostbusters, K-pop Demon Hunters, cat Samhain, Guess Who?). The giver is a relative with near-zero electronics skill, in Canada (Atlantic time).
- Spy themed, NOT Christmas themed (the holiday overlay is a small cover-page extra only). Hidden-in-play education, geography emphasis, French only sprinkled, other languages fine.
- Carmen Sandiego '98 style; "World Police Bureau" (invented, not Interpol); no franchise characters.
- Never requires the giver to physically deliver things. Weekly printed coded messages (code word unlocks a special case).
- ESP32 motion detector is a stretch goal and must never sound an alarm.
- Keep user-facing messages plain; no internal tool names.

## 6. Owner decisions (signed off 2026-11-26)

1. Place IDs: kebab-case city slug, joined to country data by `iso2`. No migration.
2. Beirut stays `region: "Asia"` + `subregion: "Mediterranean"`. Matching uses the five main regions and `iso2` only.
3. `Factbook.json` is retired reference material. Dashboard `COUNTRIES` keep working via `iso2`; add a city to `PLACES` only when it belongs on the playable map/travel graph.
4. Gate: `sessionStorage` marker plus `?dev=1` / `?bypass=1`. No passcode on every cold start.
5. Escape: linked crimes close as `resolved` with `outcome: "escaped"`.
6. Recovery-mode crimes start at the Escape stage (done), not Planning.

Still open: tablet logistics (App Store vs Google Play, Amazon Kids profile, GitHub account for hosting, printer model, her codename).

## 7. Remaining checklist (before Dec 25)

1. Offline: service worker + asset list, then test with the tablet in airplane mode. Replace Google Fonts / Open-Meteo on the dashboard with local fallbacks.
2. Host (GitHub Pages) or otherwise install; test on the actual tablet: touch targets 44px+, landscape, `speechSynthesis` voices, sound.
3. Play-test one real case with the niece and tune: promotion speed, clock lengths, clue difficulty (currency names like "Chilean peso" and the flag picture make Rookie clues fairly direct).
4. GM suite: show/reset case state; optional case creator.
5. Printable weekly coded-message sheet.
6. Post-Christmas: Alexa integration; ESP32 motion detector (silent).

## 8. Testing

`node tests/wave2-sim.js` (from the repo root; no dependencies) loads the real scripts and data and checks: route length, lineup and decoy rules (every decoy contradicts the clue, no clue names its own destination), starter crew continents, travel tiers, full clean playthroughs at all ranks, no-match / warrantless / false-arrest / wrong-city outcomes, lucky-break odds range, clock hold, soft escalation, persistence, ring-leader odds, and rank-based agent unlocks.

Browser checks done with Playwright at 1280x800: every page loads without errors; the gate redirects `case-desk.html` and the dashboard; the dashboard card and Cases tab open the desk; a scripted player completed a whole case through the UI (send, orders, clues, warrant, arrest, summary, reload). Not done: a real Fire tablet.

## Wave 4 (regional start, reset, clue cleanup, flights, city visuals, voices, ambience)
- **Starter scope:** `CaseEngine.newState` = North America, 2 agents (`SCOPES`, `STARTER_CREW`); widens to the world after `WIDEN_AT` (3) solved cases. `CaseEngine.setStarterScope(null)` restores the old world start (legacy tests). Saves without `scope` play the whole world.
- **Reset:** `js/progress-reset.js` (`ProgressReset.reset`) - desk "↺ New game" button (two-step) and a GM Suite "Reset Progress" panel. Keeps passcode, GM settings, characters.
- **Clues:** 12-hour AM/PM everywhere (`CrumpledNotes.clock12`, city clocks, time-zone labels); `coherentKeys` stops mashups like "bedtime helpers".
- **Flights:** `AgentRoster.MAX_HOP_KM` (4500); `planTrip` splits longer flights over hub/capital waypoints.
- **City visuals:** `js/city-visual.js` - hub hero vs biome dossier card, "Intercepted Postcard" (trail + trivia items), recon motion (toggle + prefers-reduced-motion). Same drawn art (`CityHero`), no new image files.
- **Voices:** `CommsAudio.assignCast / setCast / voiceFor / tuneFor` - distinct voice per speaker; pitch/rate offsets only when voices run out; voice keyed by speaker, not message.
- **Audio:** `js/ambience.js` - synthesized crossfading biome beds + noir music loop, auto-ducking under any speechSynthesis utterance; no audio files, manifest stays ~4.2 MB.
- Tests: `tests/wave4.test.js`, `tests/wave4-e2e.js`.

## Wave 5 (playtest of b119951)
- **Routing:** `WorldFactbook.planRoute` flies direct when 600 ≤ dist ≤ 4500 km; otherwise picks the hub pair minimising total distance with forward progress (Mexico City → San Diego is direct, never via Winnipeg).
- **Local vs national facts:** `js/local-geo.js` + `data/local-geo.json` (coast / river / climate per city); city panel shows "Local geography" separately from "National facts" (Kansas City is inland).
- **Audio:** music loop has its own persistent gain chain (never muted by city selection); quieter wind, richer birds / harbour horns+water (ports only) / city murmur; ⚙ Settings modal holds master/music/ambience volumes, motion, reset.
- **Briefing:** `js/dossier-brief.js` + `js/stolen-object.js` - 4 paced beats (scene, stolen object, gang or UNIDENTIFIED CREW, dispatch) with spoken primer + Replay/Mute/Next; "Dossier Brief" button in the case bar.
- **Comms:** call / text / email each have their own layout and notification cue; Intercepted Postcards now live only under Comms → Evidence.
- **Map overlays:** `data/geo/admin1.json` + `rivers.json` (+labels on zoom). The shipped set is hand-simplified (~9 KB, 37 rivers, US states + Canadian provinces). For full-accuracy Natural Earth lines run `node scripts/build-overlays.mjs --admin1 ne_10m_admin_1_states_provinces_lines.geojson --rivers ne_10m_rivers_lake_centerlines.geojson` (the build sandbox could not download them), then rebuild the manifest.

## Wave 6 (tiered transit network, diegetic dispatch, route plotting, Agency Charter)
- **Network:** `js/transit-network.js` (`TransitNetwork`). Every city gets a tier (1 mega-hub, 2 regional hub, 3 feeder, 4 outpost) from the map-city size tier, capital/hub status and named overrides (`OVERRIDE`); links are two-way, hand-authored first (`AUTHORED`: London-Paris rail, Saint John-Digby ferry, Saint John-Moncton bus, Montreal/Halifax-Paris, ...), then a distance-weighted spanning tree (guarantees every city reaches every other), then fill-in links. Departures per city: T1 3-8, T2 4-6, T3 2-4, T4 1-3 (`CAP`/`MINDEG`). Built lazily (~250 ms desktop) and warmed when the browser is idle. Digby was added to the dataset (`scripts/extra-cities-2.txt`, now 743 cities; `data/map-cities.json` and `data/local-geo.json` regenerated).
- **Timetables:** each connection has a fixed daily timetable (first/last/headway; T4 flights run every other day; long-haul once an evening). Times are "world minutes" on one agency clock, shown 12-hour AM/PM (`clock12`, `clockDay`). Mission mode plays them `MISSION_COMPRESS` (6x) faster than real time (`worldToMs`); `?speed=N` divides further. `addLeg` waits for the next departure after the previous arrival (+30/10 min minimum connection): that wait is the layover. `summary(plan)` = travel + layovers (+ first departure wait). `fastestPlan` is an earliest-arrival search (the "Fastest to ..." button).
- **Agency Charter:** `MidnightAgencyConfig.charterTokens / grantCharter / spendCharter`; a profile starts with 1 and `write()` adds 1 per rank level gained (any source). A charter leg (`addLeg(..., {charter:true})`) leaves immediately with no layover, flies direct. Tokens are spent by `CaseEngine.dispatchAgent` when it receives `req.itinerary` (a plan); without an itinerary the old automatic `planTrip` route is used (old callers and sims unchanged).
- **Diegetic dispatch:** the city card no longer has Send. It shows a tier chip and a departure board (`#depBoard`). Dispatch starts from an agent: Agents roster "Plot Route", the agent's map token (-> `#agentSheet`), an agent text thread chip (`#chipPlot`), or the "Plot a route" reply in the agent call (`addRouteReply`). The case-board and briefing buttons now say "Plot route": they pick an agent, then open the plotter.
- **Route plotting:** `js/route-plotter.js` (`RoutePlotter.start`) + `CommandMap.setPlot/setPlotHandlers/fitPlaces/screenPos/onView`. Lit nodes = onward connections of the cursor; tap or hover opens `#nodeHud` (departures, layover, Charter toggle, "End Route Here", branching rows); double-tap commits; `#routeBar` shows the chain, travel + layover totals and arrival. Icons are inline SVG with `currentColor` (`RoutePlotter.icon`), no emoji.
- **Tests:** `tests/transit.test.js` (tiers, caps, connectivity, timetables, layovers, charter, tokens, itinerary dispatch), `tests/transit-e2e.js` (no Send on city panel, dispatch from text/call/token/roster, HUD, branching, charter, double-tap). Updated: `desk-e2e` (roster route plotter), `wave3a-e2e`, `wave3b-e2e` (extra "Plot a route" reply).
- **Caveat:** the old travel-time quote in the agent chooser still uses `AgentRoster.planTrip` (an estimate); the plotted itinerary is what is actually flown.

## Wave 7 — Visual cleanup, strategic-race pacing, interactive clue quizzes

**Map & cards**
- State/province names are muted watermarks (~10px, 50% opacity). `MapGeo.labelShare(viewW)` gates them by zoom (none on the world/continent view, a share at mid zoom, all when close) and `MapGeo.cullLabels(items, avoid, share)` drops any label overlapping another label or a city dot/label/pin (isolated states win via `labelPriority`). Applied by `CommandMap.applyAdminLabels` from `applyCityVisibility`.
- City card is compact (80px hero, one meta row, grid-based departure board `.db-row/.db-t/.db-time/.db-more`) so "Quebec City"/"Philadelphia" no longer overprint.

**Pacing**
- Trips: `TransitNetwork.MISSION_COMPRESS = 6000` (1 world minute = 10 ms; 14 h flight ≈ 8 s, random remote-to-remote trip median ≈ 1 min). Real-time mode stays 1:1; `?speed=N` divides further.
- Suspect escape clock: `TransitNetwork.CRIME_COMPRESS = 240` (the 12 h clock ≈ 3 real minutes) via `ctx.timeScale` in command-desk (mission mode, SPEED 1 only). Dev `?speed=N` keeps 1:1 so e2e clocks do not expire.
- Same-city dispatch is instant (`dispatchAgent` returns `ms:0, instant:true`, arrives next tick). Charter Tokens and layovers unchanged.

**Quizzes** (`js/clue-quiz.js`)
- ~75% of clue parts (deterministic hash) become multiple-choice deductions; the rest stay direct. Wrong answers get a friendly retry (no penalty); a right answer rules out non-matching countries (never the truth). "Need a Hint?" gives escalating nudges (never reveals/removes the right answer). A "While you wait" practice question shows when all agents are travelling.

**Tests**: `tests/wave7.test.js`, `tests/wave7-e2e.js`; `desk-e2e`/`wave3a-e2e` adjusted. Manifest rebuilt. Overlay path (`scripts/build-overlays.mjs`, `data/geo/*`) untouched: `node scripts/build-overlays.mjs --admin1 <geojson> --rivers <geojson>` then `node scripts/build-sw-manifest.mjs`.

## Wave 8 — Streamlined hierarchy, focused deduction, copy integrity

**Layout (`css/command-desk.css`, `js/command-desk.js`)**
- Grid is now `map | side` over `feed | side`: the map takes ~65% of the width and most of the height. The big city-intel panel (`#intel`) is tucked away; open it with "ⓘ City details" on the map's city card (`view.intelOpen`, slides in from the right).
- Left-bottom is a **mission strip**: case title + suspect clock pill, one **"What next?"** bar (`nextAction(c)` → `#nextBar[data-next]` = orders | clue | plot | wait | narrow, with a single big pink button `#nextBtn`), the newest report, and **History (N)** (`#histBtn` → `#histPop`). No tall log.
- Right side is the Carmen-style deduction card: `#focusCard` shows ONE open quiz at a time (dots show progress, solved ones collapse to a line, "Need a Hint?" + friendly retry unchanged). Candidate countries are compact chips (`.cchip`); tapping one shows Fact / Rule Out / Plot route for just that country.
- Agents tab: locked agents collapse into one "N more agents to meet" row. Incoming-call toast moved onto the map (top-left), under modals (z-index 15), so it never covers the top-bar buttons. Case tab title clips later (max 360px).
- Slim dark scrollbars everywhere (`scrollbar-width: thin` + `::-webkit-scrollbar` for Edge/Silk).
- tz labels now sit on the visible top edge when the map is letterboxed (`placeTzLabels`).

**Copy**
- `CE.traitSay(key, clue)` builds suspect-trait sentences ("the suspect is quite short", "is of medium height", "has a full beard") — fixes "the suspect has quite short!". Used by board text, ring/HQ/lab tips, lucky break, anonymous tips and spoken text/voicemail/call bodies.
- "they was overheard" → "were overheard"; "somewhere in Americas" → "the Americas" (`CE.regionName`, also in quiz questions); 3+ clue parts join with commas (`CE.joinAnd`).

**Pacing** unchanged from Wave 7 (trips `MISSION_COMPRESS` 6000, suspect clock `CRIME_COMPRESS` 240, same-city = 0 s).

**Tests**: `tests/wave8.test.js` (copy scan of ~40 seeded cases through every channel + quiz questions/hints + grammar table + agent perk lines), `tests/wave8-e2e.js` (1280×800 and 1024×600: layout, What-next, one open clue, chips, history, details toggle, scrollbars, agents, toast, waiting state). Adjusted `wave4-e2e` (opens the details panel first).

## Wave 9 — Great Lakes water, aligned first step, landmark clues, real treasures + photo slots

**Water** — `land.json` fills the Great Lakes as land, so a new `data/geo/lakes.json` (built by `scripts/build-overlays.mjs` from `scripts/geo-src/lakes-src.mjs`) is painted over it: 7 lake polygons (Superior, Michigan, Huron, Erie, Ontario, St. Clair, the St. Lawrence estuary) + 7 thick-line channels (St. Lawrence River, Niagara, Detroit, St. Clair, St. Marys, Mackinac, Ottawa). `MapGeo.loadOverlays` returns `lakes`/`channels`; `CommandMap.drawOverlays` draws `.cm-lakes` between land+admin and rivers (sea fill + shoreline stroke, `pointer-events:none`). Real data: `node scripts/build-overlays.mjs --admin1 <geojson> --rivers <geojson> --lakes ne_50m_lakes.geojson` (keeps scalerank<=3 lakes plus every Great Lakes-region lake; channels stay hand-drawn), then `node scripts/build-sw-manifest.mjs`.

**Brief = What next?** — `nextAction` now sends `fastest(target)[0]` (same `tripFor` ranking as the brief). Brief/dossier/desk all say "Send NAME to CITY. … Press Plot route" (no more "Call first / then Send" for the removed blind Send button).

**Clues** — `region` (continent giveaway) is no longer generated (kept only so old saves still read). New `js/landmarks.js`: 90 kid-friendly sights / foods / animals / traditions across 65 countries → clue kind `landmark` ("were overheard saying they were looking forward to seeing the Golden Gate Bridge"; value = country, `part.say/part.ask` hold the words). Quiz question: "Which country is home to / famous for …?". The Fact card gets a **Famous for** line (that is the deduction source). Add entries by appending to `DATA` in `js/landmarks.js`; `tests/wave8.test.js` checks grammar and that no entry names a continent.

**Treasures** — `js/treasures.js`: 33 real artifacts tied to real museums/cities (Mona Lisa/Paris, Crown Jewels/London, Liberty Bell/Philadelphia, Rosetta Stone, Terracotta Warriors, King Tut's mask…). `createCase` picks a treasure first and the crime scene becomes its city (`crime.treasure`, venue as target name, "Treasure Heist"); `StolenObject.forCrime` returns the real treasure (old generic kinds remain only as a fallback, no inline SVG art any more).

**Photos** — `js/image-assets.js`: `ImageAssets.mountTreasure/mountCity`. Drop `assets/treasures/<id>.jpg|webp|png` and `assets/cities/<placeId>.jpg|webp|png`, run `node scripts/build-sw-manifest.mjs` (it runs `scripts/build-asset-index.mjs`, refreshing each folder's `index.json`; only listed files are requested, so no 404 noise). Until then: clean placeholders (treasure name + museum; city name + flag, day/night tint). City cards/intel hero use this instead of `CityHero` SVG (module kept, unused by UI).

**Also fixed**: "Washington D.C.." double periods (`CE.tidy` on board text and message bodies).
**Tests**: `tests/wave9.test.js` (lake geometry vs real city coordinates, `--lakes` ingest in a temp dir, image-asset rules), `tests/wave9-e2e.js` (water layers, brief = What next, photo drop-in simulation, landmark question + Famous for), `tests/wave8.test.js` extended (treasure catalog, landmark data and generated clues, no continent giveaways). Adjusted `wave4`, `wave4-e2e`, `playtest-pass-e2e`.

## Wave 10 (gameplay feel, deduction, comms, voices, images, music, map)
- **Choices:** the What-next bar shows 2–3 big buttons in the flow (give orders: Ask around/…; clue: "Need a hint?"; plot: "Send <agent>"). Trip labels are race-pace (`TN.raceTime`: "8 sec", never "+1 day"/hours); node HUD shows plain 12-hour clock times.
- **Provenance:** every suspect trait clue has `rep.how` (strand on the vault latch, lobby camera frame, witness, lab match, unverified tip) + `rep.trust` (confirmed / partial witness / rumour), appended to board text, calls/texts and shown in the Dossier; each pinned trait also says how many suspects it rules out (`whyLine`).
- **Comms:** emails and texts are chains (`CE.chains`, `dismissChain`, `m.dismissed`; nothing deleted). New texts (`shown:false`) show an animated `...` bubble + soft "typing" sfx, then reveal; timers cleared on close/re-render; reduced motion/mute respected. User-started check-ins connect straight to the call view (`ring:false`); agents have `gender` (Sofia = female voice/pitch), Chief male.
- **Images:** placeholders are monogram badges (no emoji/flags/SVG). **Real photos still need to be dropped in** `assets/treasures/` and `assets/cities/` (then `node scripts/build-sw-manifest.mjs`); they could not be downloaded in the build sandbox.
- **Music:** 124 BPM synth loop (kick/clap/hats/bass/lead); optional bundled tracks in `assets/audio/` (listed by `index.json`); top-bar 🎵 toggle (tap = audio unlock).
- **Map:** Chesapeake/Delmarva coast spike removed from `land.json`. Note: committed Natural Earth `admin1.json` has no border lines (labels only), and river/lake names changed; tests adjusted.
- Tests: `tests/wave10.test.js`, `tests/wave10-e2e.js` (port 8140).
