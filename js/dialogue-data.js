/* Midnight Agency - editable dialogue catalog (Wave 17).
 * Sofia's main scripts, the Chief's command lines and Sofia's per-city banter all live here so writers can edit lines without touching UI/audio code.
 * Placeholders: {city} {food} {memory} {sight} {first}. Banter describes the city she is standing in; it never names the suspect's next stop. */
(function (global) {
  "use strict";
  var SOFIA = {
    spotted: ["Suspect spotted. Your warrant matches! Ready to move in?"],
    caught: ["Got them! {name} is under arrest!"],
    arrived: ["I'm in {city}. Where should I look?"]       // short fallback, used only if the banter pool is empty
  };
  var CHIEF = {
    caseOpen: ["Agent, a new case just landed on my desk. Eyes sharp, the trail is already warming up.", "Midnight Agency, listen up. Someone has struck, and you're the one to catch them."],
    warrant: ["Warrant approved! Go and bring them in.", "The warrant is signed and sealed. Make it count, Agent."],
    bust: ["Case closed, Agent. Outstanding work, the Agency is proud!", "Another one behind bars. That's how the Midnight Agency does it."],
    caught: ["CAUGHT! Textbook detective work, Agent."]
  };
  // Wave 18: every longer script the Chief and Sofia speak. One flat map of plain strings so the GM Suite Script Editor can list and edit them.
  // Placeholders: {name} the recruit, {rank} new rank, {first} an agent's first name. Order matters: the Chief's wrap-up reads result, recap, milestone, promotion, crew.
  var SCRIPTS = {
    chiefWelcomeGeneral: "Welcome, recruit. This is the Chief of the Midnight Agency. We are always looking for sharp eyes and curious minds. I would like you to prove yourself as a recruit. Do you accept?",
    chiefWelcomePremade: "Hello, {name}. This is the Chief of the Midnight Agency. I have been watching how you think, and I like what I see. You notice things other people miss. I would like you to prove yourself as a recruit. Do you accept?",
    chiefWelcomeWhat: "You will sit at a command desk and never leave your chair. Agents around the world follow clues for you, and you choose where they go. Ready to try?",
    chiefSendoffGeneral: "Excellent! Welcome to the Midnight Agency. I wish you a long and brilliant career, and every success on your first case. Your partner, Sofia Reyes, will train you at your desk. Good luck, recruit.",
    chiefSendoffPremade: "Excellent, {name}! Welcome to the Midnight Agency. I wish you a long and brilliant career, and every success on your first case. Your partner, Sofia Reyes, will train you at your desk. Good luck.",
    chiefWelcomeLater: "No problem. Call me back whenever you are ready. The desk will be waiting.",
    chiefFirstTrail: "First lead on the board. Good. Keep your agents moving.",
    chiefLucky: "I heard about that break. Lucky, maybe. Sharp agents make their own luck.",
    chiefLocated: "Your agent says the suspect is close. Print the warrant before anyone moves.",
    chiefLocatedWarrant: "Your agent says the suspect is close, and your warrant is ready. Move in.",
    chiefWarrant: "Warrant is on file. Now make the arrest in the right city.",
    chiefRecapFirstTrail: "You had a lead on the board early.",
    chiefRecapLucky: "A lucky break helped, and your orders made the most of it.",
    chiefRecapLocated: "Your agent tracked the suspect down.",
    chiefRecapWarrant: "The warrant was on file before the arrest. That is the right order.",
    chiefClosedClean: "Debrief: no wrong turns on that one. That is how it is done.",
    chiefClosedMessy: "Debrief: a few wrong turns on that one. Tidy it up next time.",
    chiefMilestone1: "That is your first case solved.",
    chiefMilestone3: "Three cases closed. The agency is taking notice.",
    chiefMilestone5: "Five cases closed. That is a real record.",
    chiefMilestone10: "Ten cases closed. Few reach that.",
    chiefMilestone15: "Fifteen cases closed. Legend material.",
    chiefRingExposed: "The ring leader has shown their face. Expect a big case.",
    chiefRingCaught: "The ring leader is behind bars. Outstanding.",
    chiefPromotion: "Promotion approved. You are now {rank}.",
    chiefJoined: "{first} is joining your crew. Show them the ropes.",
    chiefLeveled: "{first} stepped up a level. Your orders did that.",
    sofiaHandoff: "Hi! I'm Sofia Reyes, your partner. The Chief asked me to train you on a real case. I'll guide you step by step, and nothing you try can go wrong. Ready?",
    sofiaTutorial1: "Hi, I'm Sofia Reyes, your partner in the field. Let's do this together. First, read your mission briefing. Tap Next until it is done.",
    sofiaTutorial2: "Nice. Now tap any city on the map to see what is there.",
    sofiaTutorial3: "Good! Now tap my card, pick a city, and press Send. Start with the city where the trail begins.",
    sofiaTutorial4: "I'm on my way! Trips take time, so watch the clock on my card. I'll tell you when I arrive.",
    sofiaTutorial5: "I'm here! Read the clue I found, then close the scene. It tells us about the suspect or the next stop.",
    sofiaTutorial6: "Open the Dossier, tap Suspect, and tap a trait to note it down. Every clue you trust shrinks the list.",
    sofiaTutorial7: "When the list is short, pick a suspect and print the warrant first. Warrant first, then the arrest.",
    sofiaTutorial8: "Warrant printed! Now send me to the right city to make the arrest. You've got this, partner. I'll chat along the way.",
    sofiaTutorialSkip: "No problem. I'll be right here whenever you want a refresher."
  };
  var SCRIPT_LABELS = {
    chiefWelcomeGeneral: ["Chief: welcome call", "Opening line for every new recruit"], chiefWelcomePremade: ["Chief: welcome call (named)", "Used when the GM set the recruit's real name. {name}"],
    chiefWelcomeWhat: ["Chief: what would I do?", "Reply to the 'What would I do?' button"], chiefSendoffGeneral: ["Chief: send-off", "After the recruit accepts: wishes them well and hands over to Sofia"],
    chiefSendoffPremade: ["Chief: send-off (named)", "Same, with {name}"], chiefWelcomeLater: ["Chief: not yet", "When the recruit says 'Not yet'"],
    chiefFirstTrail: ["Chief: first lead", "Live call"], chiefLucky: ["Chief: lucky break", "Live call"], chiefLocated: ["Chief: suspect located (no warrant yet)", "Live call: warrant comes first"],
    chiefLocatedWarrant: ["Chief: suspect located (warrant ready)", "Live call"], chiefWarrant: ["Chief: warrant filed", "Live call"],
    chiefRecapFirstTrail: ["Wrap-up: first lead", "Past tense, read after the arrest"], chiefRecapLucky: ["Wrap-up: lucky break", "Past tense"], chiefRecapLocated: ["Wrap-up: suspect located", "Past tense"], chiefRecapWarrant: ["Wrap-up: warrant", "Past tense"],
    chiefClosedClean: ["Wrap-up: result (clean)", "Opens the debrief"], chiefClosedMessy: ["Wrap-up: result (wrong turns)", "Opens the debrief"],
    chiefMilestone1: ["Wrap-up: 1 case solved", ""], chiefMilestone3: ["Wrap-up: 3 cases solved", ""], chiefMilestone5: ["Wrap-up: 5 cases solved", ""], chiefMilestone10: ["Wrap-up: 10 cases solved", ""], chiefMilestone15: ["Wrap-up: 15 cases solved", ""],
    chiefRingExposed: ["Wrap-up: ring leader exposed", ""], chiefRingCaught: ["Wrap-up: ring leader caught", ""], chiefPromotion: ["Wrap-up: promotion", "Read after the milestone. {rank}"], chiefJoined: ["Wrap-up: new agent", "{first}"], chiefLeveled: ["Wrap-up: agent levelled up", "{first}"],
    sofiaHandoff: ["Sofia: hand-over", "Shown after the Chief's call, before training starts"], sofiaTutorial1: ["Sofia tutorial 1: briefing", "Done when the briefing closes"], sofiaTutorial2: ["Sofia tutorial 2: tap a city", "Done when a map city is tapped"], sofiaTutorial3: ["Sofia tutorial 3: send Sofia", "Done when she sets off"],
    sofiaTutorial4: ["Sofia tutorial 4: travelling", "Done when she arrives"], sofiaTutorial5: ["Sofia tutorial 5: read the clue", "Done when the clue is on the board"], sofiaTutorial6: ["Sofia tutorial 6: Dossier notebook", "Done when one trait is noted"],
    sofiaTutorial7: ["Sofia tutorial 7: warrant", "Done when a warrant is printed"], sofiaTutorial8: ["Sofia tutorial 8: finish", "Last line"], sofiaTutorialSkip: ["Sofia tutorial: skipped", "When the recruit skips training"]
  };
  // editable pools (one line per variant) shown beside the scripts in the Script Editor
  var POOL_LABELS = { "CHIEF.caseOpen": "Chief: case opens", "CHIEF.warrant": "Chief: warrant printed (toast)", "CHIEF.bust": "Chief: bust", "CHIEF.caught": "Chief: caught", "SOFIA.spotted": "Sofia: suspect spotted", "SOFIA.caught": "Sofia: caught ({name})", "SOFIA.arrived": "Sofia: arrived ({city})" };
  var OVERRIDE_KEY = "midnight_agency_dialogue_v1";
  var DEFAULT_SCRIPTS = JSON.parse(JSON.stringify(SCRIPTS)), DEFAULT_POOLS = {};
  Object.keys(POOL_LABELS).forEach(function (k) { var p = k.split("."), src = p[0] === "CHIEF" ? CHIEF : SOFIA; DEFAULT_POOLS[k] = src[p[1]].slice(); });
  function readOverrides() { try { var o = JSON.parse(global.localStorage.getItem(OVERRIDE_KEY) || "null"); return o && typeof o === "object" ? o : { scripts: {}, pools: {} }; } catch (e) { return { scripts: {}, pools: {} }; } }
  function applyOverrides() {
    var o = readOverrides(); o.scripts = o.scripts || {}; o.pools = o.pools || {};
    Object.keys(DEFAULT_SCRIPTS).forEach(function (k) { SCRIPTS[k] = typeof o.scripts[k] === "string" && o.scripts[k].trim() ? o.scripts[k].trim() : DEFAULT_SCRIPTS[k]; });
    Object.keys(DEFAULT_POOLS).forEach(function (k) { var p = k.split("."), dst = p[0] === "CHIEF" ? CHIEF : SOFIA, v = o.pools[k], list = Array.isArray(v) ? v.map(function (t) { return String(t).trim(); }).filter(Boolean) : null; dst[p[1]] = list && list.length ? list : DEFAULT_POOLS[k].slice(); });
  }
  function saveOverrides(o) { try { global.localStorage.setItem(OVERRIDE_KEY, JSON.stringify(o)); } catch (e) { return false; } applyOverrides(); return true; }
  function line(key, vars) { return String(SCRIPTS[key] != null ? SCRIPTS[key] : (DEFAULT_SCRIPTS[key] || "")).replace(/\{(\w+)\}/g, function (m, k) { return vars && vars[k] != null ? vars[k] : ""; }); }
  // per-city flavour used to build varied stop banter
  var CITIES = {
    "winnipeg":     { food: "pierogi", sight: "the glowing river forks", memory: "a bison wearing a scarf" },
    "thunder-bay":  { food: "pink-iced Persians", sight: "the sleeping giant island", memory: "a sled dog snoozing outside" },
    "toronto":      { food: "peameal bacon sandwiches", sight: "that tall needle tower", memory: "a squirrel stealing a pretzel" },
    "new-york":     { food: "warm soft pretzels", sight: "the zooming yellow taxis", memory: "a drummer using buckets" },
    "mexico-city":  { food: "tacos al pastor", sight: "the colourful canal boats", memory: "dancing papier-mâché creatures" },
    "santiago":     { food: "empanadas de pino", sight: "the snowy mountains above", memory: "a dog guiding tourists" },
    "reykjavik":    { food: "underground-baked rye bread", sight: "the steaming hot springs", memory: "a giant puffin poster" },
    "dublin":       { food: "soda bread and butter", sight: "the bright painted doors", memory: "a fiddler playing in rain" },
    "london":       { food: "scones with jam", sight: "the big golden clock", memory: "a guard who never blinked" },
    "oslo":         { food: "cinnamon buns", sight: "the little white sailboats", memory: "a ski jump above town" },
    "gothenburg":   { food: "cardamom buns", sight: "the little harbour ferries", memory: "a seagull stealing lunch" },
    "warsaw":       { food: "warm dumplings", sight: "the sunset old town", memory: "a mermaid holding a sword" },
    "dakar":        { food: "thieboudienne rice", sight: "the rainbow fishing boats", memory: "a beach drum band" },
    "lagos":        { food: "jollof rice", sight: "the busy fabric markets", memory: "a bus with a giant smile" },
    "osaka":        { food: "takoyaki octopus balls", sight: "that giant glowing crab", memory: "a vending machine selling soup" },
    "tokyo":        { food: "melon bread", sight: "the candy-bright neon signs", memory: "a conductor saluting perfectly" },
    "mumbai":       { food: "vada pav", sight: "the curve of bay lights", memory: "a speedy lunchbox bike" },
    "beirut":       { food: "warm manakish flatbread", sight: "the sparkling sea rocks", memory: "a cat napping on oranges" },
    "buenos-aires": { food: "caramel alfajores", sight: "the twirling tango dancers", memory: "a theatre bookshop" },
    "duluth":       { food: "fresh smoked fish", sight: "the big lift bridge", memory: "a sleepy-giant foghorn" },
    "anchorage":    { food: "reindeer sausage", sight: "the pink snowy peaks", memory: "a bus-stop moose" }
  };
  var GENERIC = {
    atmosphere: ["{city} feels alive tonight! I love {sight}. Stay sharp!", "Wow, {sight}! {city} is lovely, but stay sharp.", "I could stare at {sight} all day. Let's keep looking, partner!"],
    nudge: ["Every clue is a tiny puzzle piece. Which one should we check first?", "Flags, money, language: any one of those can shrink our list.", "Something feels off here. Let's ask around and see what turns up.", "Detective tip: one weird little detail can crack the whole case!"],
    memory: ["Remember the last time we were here? I saw {memory}!", "Back in {city}! Last time I spotted {memory}."],
    first: ["First time in {city}! I'll take {sight} as a good sign.", "So this is {city}! Everyone says to look out for {sight}.", "{city} at last! New place, fresh eyes. Where should we begin?"],
    again: ["Back in {city} again! I'm starting to know my way around.", "{city} again. I remember the streets now, which helps.", "Familiar faces, familiar streets. Let's find something new in {city}."],
    delicacy: ["{city}! Their {food} is so good, I'd eat it all day!", "Not to be hungry, but {food} in {city} is amazing, right?", "If we solve this fast, we're having {food} here. Deal?"]
  };
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function fill(t, v) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); }
  // pick the n-th banter line for a stop. kinds rotate (atmosphere, memory, delicacy, nudge...) so back-to-back stops differ; deterministic per (seed, n)
  var ORDER = ["delicacy", "atmosphere", "memory", "nudge", "delicacy", "memory", "atmosphere", "nudge"];
  // cities outside the catalog (capitals and extra map cities) only get lines that need no local detail
  var ORDER_GENERIC = ["atmosphere", "nudge", "atmosphere", "nudge"];
  // Wave 38: `visits` = how many times she has been here before (0 = first arrival). First arrivals never "remember" the place; returning ones do. Pure flavour, never a clue.
  var ORDER_FIRST = ["first", "atmosphere", "delicacy", "nudge"], ORDER_AGAIN = ["again", "memory", "delicacy", "again", "atmosphere"], ORDER_AGAIN_GENERIC = ["again", "atmosphere", "again", "nudge"];
  function banter(placeId, cityName, seed, n, visits) {
    var known = CITIES[placeId], info = known || { food: "", sight: "the glowing skyline", memory: "" }, h = hash(String(seed) + ":" + placeId), order = known ? ORDER : ORDER_GENERIC;
    if (visits != null) order = visits > 0 ? (known ? ORDER_AGAIN : ORDER_AGAIN_GENERIC) : (known ? ORDER_FIRST : ["first", "atmosphere", "nudge"]);
    var kind = order[((h % order.length) + (n || 0)) % order.length], pool = GENERIC[kind], t = pool[(h >>> 3) % pool.length];
    return { kind: kind, text: fill(t, { city: cityName, food: info.food, sight: info.sight, memory: info.memory }) };
  }
  function pick(list, seed) { return list[hash(seed) % list.length]; }
  applyOverrides();
  global.Dialogue = { SCRIPTS: SCRIPTS, SCRIPT_LABELS: SCRIPT_LABELS, POOL_LABELS: POOL_LABELS, DEFAULT_SCRIPTS: DEFAULT_SCRIPTS, DEFAULT_POOLS: DEFAULT_POOLS, OVERRIDE_KEY: OVERRIDE_KEY, readOverrides: readOverrides, saveOverrides: saveOverrides, applyOverrides: applyOverrides, line: line, SOFIA: SOFIA, CHIEF: CHIEF, CITIES: CITIES, GENERIC: GENERIC, banter: banter, fill: fill, pick: pick, hash: hash };
  if (typeof module !== "undefined" && module.exports) module.exports = global.Dialogue;
})(typeof window !== "undefined" ? window : globalThis);
