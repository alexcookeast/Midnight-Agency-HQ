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
    nudge: ["Every clue is a tiny puzzle piece. Which one should we check first?", "Flags, money, language: any one of those can shrink our list.", "Something feels off here. Let's ask around before the trail goes cold.", "Detective tip: one weird little detail can crack the whole case!"],
    memory: ["Remember the last time we were here? I saw {memory}!", "Back in {city}! Last time I spotted {memory}."],
    delicacy: ["{city}! Their {food} is so good, I'd eat it all day!", "Not to be hungry, but {food} in {city} is amazing, right?", "If we solve this fast, we're having {food} here. Deal?"]
  };
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function fill(t, v) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : ""; }); }
  // pick the n-th banter line for a stop. kinds rotate (atmosphere, memory, delicacy, nudge...) so back-to-back stops differ; deterministic per (seed, n)
  var ORDER = ["delicacy", "atmosphere", "memory", "nudge", "delicacy", "memory", "atmosphere", "nudge"];
  // cities outside the catalog (capitals and extra map cities) only get lines that need no local detail
  var ORDER_GENERIC = ["atmosphere", "nudge", "atmosphere", "nudge"];
  function banter(placeId, cityName, seed, n) {
    var known = CITIES[placeId], info = known || { food: "", sight: "the glowing skyline", memory: "" }, h = hash(String(seed) + ":" + placeId), order = known ? ORDER : ORDER_GENERIC;
    var kind = order[((h % order.length) + (n || 0)) % order.length], pool = GENERIC[kind], t = pool[(h >>> 3) % pool.length];
    return { kind: kind, text: fill(t, { city: cityName, food: info.food, sight: info.sight, memory: info.memory }) };
  }
  function pick(list, seed) { return list[hash(seed) % list.length]; }
  global.Dialogue = { SOFIA: SOFIA, CHIEF: CHIEF, CITIES: CITIES, GENERIC: GENERIC, banter: banter, fill: fill, pick: pick, hash: hash };
  if (typeof module !== "undefined" && module.exports) module.exports = global.Dialogue;
})(typeof window !== "undefined" ? window : globalThis);
