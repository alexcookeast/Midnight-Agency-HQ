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
    sofiaTutorial1: "Hi, I'm Sofia, your partner! There's been a crime in {city}. Tap Go to the crime scene, then press Send.",
    sofiaTutorial2: "When we get there, tell me what to find out. Close the picture when you're done.",
    sofiaTutorial3: "Now open the Case file, the star at the top. Tap Suspect, then tap what we heard. Print the warrant when one is left. Warrant first, then the arrest!",
    sofiaTutorial4: "Warrant printed! Tap Let's travel and follow the clues to catch them. You've got this, partner.",
    sofiaTutorialSkip: "No problem. I'll be right here whenever you want a refresher."
  };
  // Wave 52: the rest of what is said and tapped during a case. [key, label, when it is used, wording]
  var MORE = [["btnAskSuspect","Button: ask about the suspect","At a location","Ask who saw the suspect"],
    ["btnAskTrail","Button: ask where they went","At a location","Find out where they went"],
    ["btnAskPlace","Button: ask about the place","At a location","Tell me about this place"],
    ["btnAskMore","Button: another fact","After the first fact","Tell me something else"],
    ["btnAskAround","Button: ask around","On the map","Ask around in {city}"],
    ["btnCrimeScene","Button: go to the crime scene","Start of a case","Go to the crime scene"],
    ["btnTravel","Button: travel","On the map","Let's travel somewhere new"],
    ["btnOnWay","Button: travelling","While she travels","On the way…"],
    ["btnWarrant","Button: warrant","On the map","Call HQ for a warrant"],
    ["btnTip","Button: tip line","On the map","Call the tip line"],
    ["sofiaArrive","Sofia: arrival","First words at a location. {chat} is a line from the banter lists","I made it to {city}! {chat}"],
    ["sofiaNoChat","Sofia: arrival without banter","Fills {chat} when there is no banter","Let's see what people know."],
    ["sofiaOnWay","Sofia: on the way","While travelling","I'm on my way to {city}. Hang tight!"],
    ["sofiaNobodyHere","Sofia: wrong city (location card)","Nobody has seen the suspect","Nobody here has seen anyone like that. Let's think about the clue again."],
    ["sofiaSendMe","Sofia: waiting","Nothing to do yet","Send me somewhere and I'll ask around."],
    ["sofiaStillHere","Sofia: still here","Last city of a case","Nobody saw them leave. I think they are still here in {city}!"],
    ["sofiaAlreadyToldTrail","Sofia: already told (where they went)","","I already told you everything I heard about where they went."],
    ["sofiaAlreadyTold","Sofia: already told (suspect)","","Nobody else here remembers anything about them."],
    ["sofiaCrimeScene","Sofia: start of a case","On the map","The crime scene is {city}. Let's go and look!"],
    ["sofiaWrongCity","Sofia: wrong city","After arriving in the wrong place","Nobody in {city} has seen anyone like that. Let's think about the clue again."],
    ["sofiaWhatNext","Sofia: what next","On the map","What should we do next?"],
    ["sofiaPick","Sofia: choosing where to go","Over the city pictures. {clue} is written by the game","Here is what we know. Someone who met the suspect says they {clue}. Where do you think they went? Tap a little globe to check the Factbook."],
    ["sofiaNotSure","Sofia: no lead yet","Travel before asking","I don't know where they went yet. Let's ask around first."],
    ["sofiaHaveWarrant","Sofia: warrant already sent","Call HQ","HQ already sent us a warrant for {suspect}."],
    ["sofiaNeedLooks","Sofia: no description yet","Call HQ","HQ will laugh at us! We don't know what the suspect looks like yet. Let's ask some people."],
    ["sofiaTooMany","Sofia: too many suspects","Call HQ","Hmm, {count} people still fit our notes. One more clue would help."],
    ["sofiaTipNeedsClue","Sofia: tip line, too early","Tip line","The tip line needs something to go on. Ask where they were heading first."],
    ["sofiaTipRepeat","Sofia: tip line, repeated","Tip line","The tip line already told us: not {city}."],
    ["sofiaTipNothing","Sofia: tip line, nothing new","Tip line","The tip line has nothing new."],
    ["sofiaTipNew","Sofia: tip line","Tip line","A caller says the suspect did not go to {city}. One less to worry about!"],
    ["sofiaFalseLead","Sofia: false lead","Checking a city that was a decoy","I checked {city}. Nothing there, that one was a false lead. Let's look at the others."],
    ["sofiaLucky","Sofia: lucky break","{news} is written by the game","Lucky break! {news}"]];
  MORE.forEach(function (m) { SCRIPTS[m[0]] = m[3]; });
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
    sofiaTutorial1: ["Sofia tutorial 1: go", "Says hello; done when she sets off. {city} is the crime city"], sofiaTutorial2: ["Sofia tutorial 2: look around", "Done when the location is closed"], sofiaTutorial3: ["Sofia tutorial 3: warrant", "Done when a warrant is printed"], sofiaTutorial4: ["Sofia tutorial 4: finish", "Last line"], sofiaTutorialSkip: ["Sofia tutorial: skipped", "When the recruit skips training"]
  };
  MORE.forEach(function (m) { SCRIPT_LABELS[m[0]] = [m[1], m[2]]; });
  // editable pools (one line per variant) shown beside the scripts in the Script Editor
  var POOL_LABELS = { "BANTER.first": "Sofia: first time in a city", "BANTER.again": "Sofia: back in a city", "BANTER.atmosphere": "Sofia: the sights", "BANTER.delicacy": "Sofia: the food", "BANTER.memory": "Sofia: a memory", "BANTER.nudge": "Sofia: detective nudge", "CHIEF.caseOpen": "Chief: case opens", "CHIEF.warrant": "Chief: warrant printed (toast)", "CHIEF.bust": "Chief: bust", "CHIEF.caught": "Chief: caught", "SOFIA.spotted": "Sofia: suspect spotted", "SOFIA.caught": "Sofia: caught ({name})", "SOFIA.arrived": "Sofia: arrived ({city})" };
  var OVERRIDE_KEY = "midnight_agency_dialogue_v1";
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
  // ---- variables. Each is written {likeThis} in a line and swapped for the real word while the game runs.
  var GLOSSARY = {
    city: ["The city this line is about", "Oslo"], chat: ["One of Sofia's banter lines for the city", "Oslo at last! Where should we begin?"],
    clue: ["What a witness said, written by the game", "paid with euros"], count: ["How many suspects still fit the notes", "3"],
    suspect: ["The suspect on the warrant", "Vera Vale"], news: ["The lucky news, written by the game", "I found their ticket stub."],
    name: ["The recruit's name in the Chief's lines; the suspect's name in 'caught' lines", "Maya"], rank: ["The recruit's new rank", "Detective"],
    first: ["A new or promoted agent's first name", "Sofia"], food: ["A food the city is known for", "cinnamon buns"],
    sight: ["Something to see in the city", "the little white sailboats"], memory: ["Something Sofia saw there before", "a ski jump above town"],
    partner: ["Your partner's first name. Works in every line", "Sofia"], recruit: ["The player's name. Works in every line", "Maya"]
  };
  var EVERYWHERE = ["partner", "recruit"];
  function varsIn(t) { return (String(t).match(/\{(\w+)\}/g) || []).map(function (x) { return x.slice(1, -1); }); }
  var BANTER_VARS = { atmosphere: ["city", "sight"], nudge: ["city"], memory: ["city", "memory"], first: ["city", "sight"], again: ["city"], delicacy: ["city", "food"] };
  // the variables one line or list can use
  function varsFor(key) {
    var p = String(key).split("."), own = p[0] === "BANTER" ? BANTER_VARS[p[1]] : p[0] === "FACTS" ? [] : key === "SOFIA.caught" ? ["name"] : key === "SOFIA.arrived" ? ["city"] : p.length > 1 ? [] : varsIn(DEFAULT_SCRIPTS[key] || "");
    var out = []; (own || []).concat(EVERYWHERE).forEach(function (v) { if (out.indexOf(v) < 0) out.push(v); });
    return out;
  }
  function globals() {
    var v = { partner: "Sofia", recruit: "recruit" };
    try { var p = global.MidnightAgencyConfig && global.MidnightAgencyConfig.readPlayer(); if (p && (p.name || p.realName)) v.recruit = String(p.name || p.realName); } catch (e) {}
    return v;
  }
  function fill(t, v) { var g = globals(); return String(t).replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] != null ? v[k] : g[k] != null ? g[k] : ""; }); }

  // ---- three layers: built-in wording, then what was published to the site, then unpublished edits in this browser
  function poolSource(key) { var p = key.split("."); return p[0] === "CHIEF" ? CHIEF : p[0] === "BANTER" ? GENERIC : SOFIA; }
  var DEFAULT_SCRIPTS = JSON.parse(JSON.stringify(SCRIPTS)), DEFAULT_POOLS = {};
  Object.keys(POOL_LABELS).forEach(function (k) { DEFAULT_POOLS[k] = poolSource(k)[k.split(".")[1]].slice(); });
  function shape(o) { o = o && typeof o === "object" ? o : {}; return { scripts: o.scripts || {}, pools: o.pools || {}, facts: o.facts || {} }; }
  function readPublished() { return shape(global.MA_PUBLISHED); }
  function readOverrides() { try { return shape(JSON.parse(global.localStorage.getItem(OVERRIDE_KEY) || "null")); } catch (e) { return shape(null); } }
  function effective() {
    var a = readPublished(), b = readOverrides(), o = shape(null);
    ["scripts", "pools", "facts"].forEach(function (part) { [a, b].forEach(function (src) { Object.keys(src[part]).forEach(function (k) { o[part][k] = src[part][k]; }); }); });
    return o;
  }
  function cleanList(v) { var list = Array.isArray(v) ? v.map(function (t) { return String(t).trim(); }).filter(Boolean) : []; return list.length ? list : null; }
  function applyOverrides() {
    var o = effective();
    Object.keys(DEFAULT_SCRIPTS).forEach(function (k) { SCRIPTS[k] = typeof o.scripts[k] === "string" && o.scripts[k].trim() ? o.scripts[k].trim() : DEFAULT_SCRIPTS[k]; });
    Object.keys(DEFAULT_POOLS).forEach(function (k) { var dst = poolSource(k), n = k.split(".")[1], list = cleanList(o.pools[k]); dst[n] = list || DEFAULT_POOLS[k].slice(); });
  }
  function facts(id) { return cleanList(effective().facts[id]); }
  function saveOverrides(o) { try { global.localStorage.setItem(OVERRIDE_KEY, JSON.stringify(o)); } catch (e) { return false; } applyOverrides(); return true; }
  function line(key, vars) { return fill(SCRIPTS[key] != null ? SCRIPTS[key] : (DEFAULT_SCRIPTS[key] || ""), vars); }
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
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
  global.Dialogue = { GLOSSARY: GLOSSARY, varsFor: varsFor, varsIn: varsIn, fill: fill, facts: facts, readPublished: readPublished, SCRIPTS: SCRIPTS, SCRIPT_LABELS: SCRIPT_LABELS, POOL_LABELS: POOL_LABELS, DEFAULT_SCRIPTS: DEFAULT_SCRIPTS, DEFAULT_POOLS: DEFAULT_POOLS, OVERRIDE_KEY: OVERRIDE_KEY, readOverrides: readOverrides, saveOverrides: saveOverrides, applyOverrides: applyOverrides, line: line, SOFIA: SOFIA, CHIEF: CHIEF, CITIES: CITIES, GENERIC: GENERIC, banter: banter, fill: fill, pick: pick, hash: hash };
  if (typeof module !== "undefined" && module.exports) module.exports = global.Dialogue;
})(typeof window !== "undefined" ? window : globalThis);
