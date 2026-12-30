/*
 * Midnight Agency - Case engine (Wave 2, slice 1).
 *
 * One stolen good / incident = one complete case arc (own win screen, stars, XP, summary).
 * Everything runs on REAL timestamps (ctx.now, in ms) so a case keeps moving while the tablet
 * is off, but never silently kills a case: escalation is soft (the suspect moves one stop
 * further along the escape route and HQ sends a fresh clue), and a case that goes cold stays
 * open and solvable.
 *
 * Depends on (loaded earlier, plain <script src>): WorldFactbook, CrimeEngine,
 * SuspectGeneratorUtils, AgentRoster. Pure data in/out: no DOM. State is plain JSON.
 *
 * ctx = {
 *   now:       ms timestamp
 *   rng:       () => [0,1)
 *   rankLevel: 1..7  (MidnightAgencyConfig.rankLevel; rule tables bucket it to tiers 1..3)
 *   roster:    suspects.json merged with crime-rings.json ({ ...suspects, crimeRings })
 *   facts:     (place) => facts|null   (see factsFromCountry)
 *   timeScale: optional dev speed-up (travel is divided by it, crime clock multiplied by it)
 * }
 *
 * Case lifecycle
 *   status "active" -> "cold" (crime clock ran out; still solvable) -> "solved" (WarrantEngine)
 *   The case clock is HELD while any agent is waiting on scene for orders (case.holdSince).
 */
(function (global) {
  "use strict";

  var STORAGE_KEY = "midnight_agency_cases_v1";
  var STATE_VERSION = 1;
  var HOUR_MS = 60 * 60 * 1000;

  var RULES = {
    thwartHours: 12,                     // real-time hours of un-held clock before first escalation
    routeLengthByRank: { 1: 3, 2: 4, 3: 5 },
    cluePartsByRank: { 1: 1, 2: 1, 3: 2 },
    decoysByRank: { 1: 3, 2: 4, 3: 5 },
    lineupByRank: { 1: 5, 2: 6, 3: 8 },
    maxActiveCases: 3,
    // chance of each clue kind per focus (the first trail clue at a stop is never withheld twice)
    focusOdds: {
      transit: { trail: 1.0, suspect: 0.25 },
      locals: { trail: 0.5, suspect: 1.0 },
      records: { trail: 0.75, suspect: 0.75 }
    }
  };

  // "the suspect " + traitSay(key, clue): grammar for every suspect-trait sentence ("is quite short", "has a full beard")
  function traitSay(key, clue) {
    clue = String(clue || "").trim(); if (!clue) return "has a secret";
    if (key === "height") return /height$/.test(clue) ? "is of " + clue : "is " + clue;
    if (key === "weight") return /weight$/.test(clue) ? "is of " + clue : "is " + clue;
    if (key === "build") return "is " + clue;
    if (key === "mark") return /patch/i.test(clue) ? "wears " + clue : "has " + (/^(no|a|an|the)\s/i.test(clue) ? "" : "a ") + clue;
    if (key === "complexion" || key === "facialHair") return "has " + (/^(no|a|an|the)\s/i.test(clue) ? "" : "a ") + clue;
    return "has " + clue;
  }
  var TRAIT_KEYS = ["hairColor", "hairStyle", "build", "height", "complexion", "eyeColor", "facialHair", "mark"];
  var TRAIT_LABELS = {
    hairColor: "Hair colour", hairStyle: "Hair style", build: "Build", height: "Height",
    complexion: "Complexion", eyeColor: "Eyes", facialHair: "Facial hair", mark: "Marks"
  };

  var DEAD_END_LINES = [
    "found a very friendly pigeon, but no trail.",
    "asked around, and everyone just shrugged.",
    "checked every corner. Nothing here but a lost mitten.",
    "waited at the station, but the suspect never showed.",
    "followed a false lead that ended at an ice cream cart."
  ];

  // ------------------------------------------------------------------ utilities

  function rngOf(ctx) { return ctx && typeof ctx.rng === "function" ? ctx.rng : Math.random; }
  function pickOne(list, rng) { return list.length ? list[Math.floor(rng() * list.length)] : null; }
  function shuffle(list, rng) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function placeById(id) { return global.WorldFactbook.findPlace(id); }
  // ctx.rankLevel is the full 1..7 ladder (MidnightAgencyConfig.rankLevel). Rule tables use the
  // 1..3 tier bucket (Recruit/Rookie=1, Junior Analyst/Operative=2, Specialist+=3); unlocks use the level.
  function rankLevelOf(ctx) { return Math.min(7, Math.max(1, Math.floor(Number(ctx && ctx.rankLevel) || 1))); }
  function rankKey(ctx) {
    if (ctx && ctx.rankTier) return Math.min(3, Math.max(1, Math.floor(Number(ctx.rankTier))));
    var l = rankLevelOf(ctx);
    return l <= 2 ? 1 : (l <= 4 ? 2 : 3);
  }
  var MIN_MS_CE = 60000;
  function uid(prefix, rng) { return prefix + "-" + Date.now().toString(36) + "-" + Math.floor(rng() * 100000).toString(36); }

  // ------------------------------------------------------------------ place facts for clues

  // Boil a data/countries/<iso2>.json record down to what clues need.
  function factsFromCountry(c, place) {
    if (!c) return null;
    var geo = c.geography || {};
    var culture = c.culture || {};
    var cur = culture.currency || {};
    return {
      iso2: c.iso2 || (place && place.iso2) || null,
      iso3: c.iso3 || null,
      landmarks: global.Landmarks ? global.Landmarks.forCountry(c.iso2 || (place && place.iso2)) : [],
      currency: cur.name || null,
      currencyCode: cur.code || null,
      language: (culture.languages && culture.languages[0]) || null,
      languages: culture.languages || [],
      geography: geo.isIsland ? "island" : (geo.isLandlocked ? "landlocked" : "coastal"),
      region: c.region || (place && place.region) || null,
      flag: (culture.flag && culture.flag.svgPath) || null,   // image path; the description text names the country, so never shown as a clue
      flagSrc: (culture.flag && culture.flag.svgPath) || null,
      capital: (c.capital && c.capital.name) || null,
      climate: geo.climate || null,
      terrain: geo.terrain || null
    };
  }

  function factsOf(ctx, place) {
    var f = ctx && typeof ctx.facts === "function" ? ctx.facts(place) : null;
    // Wave 60: a sight belongs to its city, so the facts for a city only carry what is true there (never the country's other landmarks).
    if (f && place && place.city && global.Landmarks) f = Object.assign({}, f, { landmarks: global.Landmarks.forPlace(f.iso2 || place.iso2, place.city) });
    return f || { iso2: place.iso2, region: place.region, geography: null, currency: null, currencyCode: null, language: null, languages: [], flag: null, capital: null, climate: null };
  }

  // Readable facts for the "Fact" lookup on a candidate card.
  function factSummary(facts, place) {
    var rows = [];
    if (place) rows.push({ label: "Where", text: place.city + ", " + place.country });
    if (facts) {
      if (facts.currency) rows.push({ label: "Money", text: facts.currency });
      if (facts.languages && facts.languages.length) rows.push({ label: "Languages", text: facts.languages.slice(0, 3).join(", ") });
      if (facts.geography) rows.push({ label: "Country coast", text: global.LocalGeo && global.LocalGeo.coastLine ? global.LocalGeo.coastLine(place, facts) : facts.geography === "island" ? "An island nation" : facts.geography === "landlocked" ? "Landlocked country - no ocean coast" : "The country has an ocean coastline" });
      if (facts.landmarks && facts.landmarks.length) rows.push({ label: "Famous for", text: facts.landmarks.map(function (e) { return e.name; }).join("; ") });
      if (facts.region) rows.push({ label: "Continent", text: facts.region });
      if (facts.iso3) rows.push({ label: "Country code", text: facts.iso3 });
      if (facts.flagSrc) rows.push({ label: "Flag", text: "Official flag", flagSrc: facts.flagSrc });
    }
    return rows;
  }

  function regionName(r) { r = String(r || ""); return r === "Americas" ? "the Americas" : r; }
  function joinAnd(list) { return list.length < 3 ? list.join(" and ") : list.slice(0, -1).join(", ") + ", and " + list[list.length - 1]; }
  var CLIMATE_TEXT = { desert: "packed a sun hat and extra water bottles for hot, dry country", tropical: "packed sandals and a rain poncho for warm, steamy weather", cold: "bought a heavy parka and snow boots", warm: "packed sunglasses and light clothes for sunny, warm weather", temperate: "packed a raincoat and a light jacket for four-season weather" };
  var TERRAIN_TEXT = { mountain: "packed hiking boots and mountain gear", volcanic: "had volcanic ash on their boots" };
  function climateBucket(t) { t = String(t || ""); if (!t) return null; return /desert|arid|very little rain/i.test(t) ? "desert" : /subarctic|arctic|polar|snowy|cold/i.test(t) && !/warm|tropical/i.test(t.split(",")[0]) ? "cold" : /tropical/i.test(t) ? "tropical" : /mediterranean|subtropical|sunny|warm/i.test(t) && !/four-season|temperate/i.test(t) ? "warm" : "temperate"; }
  function terrainBucket(t) { t = String(t || ""); return /volcan/i.test(t) ? "volcanic" : /mountain|alps|andes|himalaya|highland|peaks/i.test(t) ? "mountain" : null; }
  // "Canadian dollar" -> "Canadian dollars", for sentences about handling money.
  var MONEY_SAME = /^(yen|yuan|won|rand|baht|ringgit|rupiah|dong|đồng|vatu|kip|birr|kina|tenge|manat|lari|som|soʻm|somoni|dalasi|ouguiya|rufiyaa|ariary|kwacha|paʻanga|tālā|tögrög|gold)$/i;
  var MONEY_ODD = { leu: "lei", lev: "leva", krona: "kronor", "króna": "krónur", krone: "kroner", sol: "soles", quetzal: "quetzales", "colón": "colones", "guaraní": "guaraníes", "złoty": "złotys", loti: "maloti", lilangeni: "emalangeni", soberano: "soberanos" };
  function moneyPlural(name) {
    var n = String(name || "").replace(/ \(.*\)$/, "").trim(); if (!n) return "";
    if (/^local currency$/i.test(n)) return "the local money";
    if (n === "Euro") return "euros";
    var i = n.lastIndexOf(" ") + 1, head = n.slice(0, i), last = n.slice(i);
    if (MONEY_SAME.test(last)) return n;
    return head + (MONEY_ODD[last.toLowerCase()] || last + "s");
  }
  // the wording of a clue comes from the Script Editor when it is loaded
  function say(key, vars, fallback) { var D = global.Dialogue; return D && D.DEFAULT_SCRIPTS[key] ? D.line(key, vars) : fallback; }
  function moneyUnit(name) {
    var n = String(name || "").replace(/ \(.*\)$/, "").trim();
    if (!n || /^local currency$/i.test(n)) return null;
    if (/pound/i.test(n)) return "pound";
    return n.split(" ").pop().toLowerCase();
  }
  var THANKS = { English: "Thank you", Spanish: "Gracias", French: "Merci", German: "Danke", Icelandic: "Takk fyrir", Norwegian: "Tusen takk", Swedish: "Tack", Polish: "Dzi\u0119kuj\u0119", Japanese: "\u3042\u308a\u304c\u3068\u3046", Arabic: "\u0634\u0643\u0631\u0627", Chinese: "\u8c22\u8c22", Armenian: "\u0547\u0576\u0578\u0580\u0570\u0561\u056f\u0561\u056c\u0578\u0582\u0569\u0575\u0578\u0582\u0576", Persian: "\u0645\u0645\u0646\u0648\u0646" };
  function plainLanguage(l) { var s = String(l || ""); return /Norwegian/.test(s) ? "Norwegian" : /German/.test(s) ? "German" : s.replace(/ \(.*\)$/, ""); }
  function languagesOf(f) { return (f && f.languages || []).map(plainLanguage); }
  function greetingLanguage(f) {
    var all = languagesOf(f);
    if (all.indexOf("Spanish") !== -1) return "Spanish";   // the everyday language where it is listed second
    return THANKS[all[0]] ? all[0] : null;
  }
  // Could this country be the one the clue describes? A thank-you fits every country that speaks the language.
  function clueFits(part, facts) {
    if (part.key === "greeting") return languagesOf(facts).indexOf(part.value) !== -1;
    return clueValue(part.key, facts) === part.value;
  }

  // Countries whose code shares its first two letters with a case country (AT beside AU). Their capitals may appear as
  // wrong choices on a code ticket; they are never case scenes. tests/wave62.test.js keeps this list complete.
  var CODE_TWINS = ["AE", "AM", "AT", "CF", "CH", "CN", "IL", "IQ", "IR", "LR", "LY", "SZ"];
  var CLUE_KINDS = {
    currency: {
      value: function (f) { return f.currencyCode; },
      text: function (f, rng) { var m = moneyPlural(f.currency); return rng && rng() < 0.5 ? say("clueMoneyA", { money: m }, "exchanged cash for " + m) : say("clueMoneyB", { money: m }, "paid for a snack with " + m); }
    },
    // Wave 14 layered clues: what a traveller would pack or ask about. Each is a coarse bucket from the country facts, so two clues together narrow the list.
    climate: {
      value: function (f) { return climateBucket(f.climate); },
      text: function (f) { var k = climateBucket(f.climate); return say("clue" + k.charAt(0).toUpperCase() + k.slice(1), null, CLIMATE_TEXT[k]); }
    },
    terrain: {
      value: function (f) { return terrainBucket(f.terrain); },
      text: function (f) { var k = terrainBucket(f.terrain); return say("clue" + k.charAt(0).toUpperCase() + k.slice(1), null, TERRAIN_TEXT[k]); }
    },
    language: {
      value: function (f) { return f.language; },
      text: function (f) { return say("clueLanguage", { language: f.language }, "chatted with the ticket clerk in " + f.language); }
    },
    geography: {
      value: function (f) { return f.geography; },
      text: function (f, rng, place) {
        var inland = place && global.LocalGeo && /^(inland|lakeport)$/.test(global.LocalGeo.of(place).coast);       // Wave 18: never hint at the sea for a city that is nowhere near it
        var k = f.geography === "island" ? "clueIsland" : f.geography === "landlocked" ? "clueLandlocked" : inland ? "clueInland" : "clueCoast";
        return say(k, null, { clueIsland: "booked a ferry pass for hopping between islands", clueLandlocked: "packed no beach gear, since the country ahead has no sea coast at all", clueInland: "heard the country ahead has ocean coasts, but the next stop is far from any sea", clueCoast: "packed a coastal ferry pass, since the country ahead has a long ocean coastline" }[k]);
      }
    },
    region: {
      value: function (f) { return f.region; },
      text: function (f) { return say("clueRegion", { region: regionName(f.region) }, "were overheard saying the next stop is somewhere in " + regionName(f.region)); }
    },
    // Carmen-style clue: a sight, food, animal or tradition. The value is the country (so Fact -> "Famous for" lets you check it); the words come from the picked entry.
    landmark: {
      value: function (f) { return f.landmarks && f.landmarks.length ? f.iso2 : null; },
      text: function (f) { var all = f.landmarks || [], own = all.filter(function (e) { return e.near; }), l = own.length ? own : all; return l.length ? say("clueDeed", { deed: l[0].pred }, "were overheard saying they " + l[0].pred) : "were looking for a famous sight"; },
      entry: function (f, rng, place) { return global.Landmarks ? global.Landmarks.pick(f.iso2, rng, place && place.city) : null; }
    },
    // A torn ticket: only the first two letters of the three-letter country code survive, so look-alikes (AUS, AUT) need a second clue.
    code: {
      value: function (f) { return f.iso3 ? f.iso3.slice(0, 2) : null; },
      text: function (f) { var k = f.iso3.slice(0, 2); return say("clueCode", { code: k }, "dropped a torn ticket with a country code starting " + k); }
    },
    // Only ever beside a code, and worded so they do not name the country: "dollars", not "Australian dollars".
    money: {
      value: function (f) { return f.currencyCode; },     // the ticket shows the exact currency (A$, C$); her recap only says "dollars"
      text: function (f) { return say("clueCoins", { money: moneyPlural(moneyUnit(f.currency)) }, "paid with " + moneyPlural(moneyUnit(f.currency))); }
    },
    greeting: {   // "thank you" in the local language; she works out who speaks it
      value: function (f) { return greetingLanguage(f); },
      text: function (f) { var w = THANKS[greetingLanguage(f)]; return say("clueThanks", { word: w }, "left a note that said " + w); }
    },
    flag: {   // legacy, like "region": a bare flag did not narrow the city. retireFlags turns old saves into code tickets
      value: function (f) { return f.flag; },
      text: function () { return say("clueFlag", null, "dropped a ticket stub showing the flag in the picture"); }
    }
  };

  function clueValue(key, facts) {
    var kind = CLUE_KINDS[key];
    if (!kind || !facts) return null;
    var v = kind.value(facts);
    return v ? String(v) : null;
  }

  // A stop's clue parts must differ from every decoy in at least one part, so the clue can always
  // eliminate each wrong candidate with the Fact lookup.
  function buildStop(c, idx, ctx, extraPartCount) {
    var rng = rngOf(ctx);
    var rank = rankKey(ctx);
    var truth = placeById(c.route[idx]);
    var truthFacts = factsOf(ctx, truth);
    var keys = Object.keys(CLUE_KINDS).filter(function (k) { return k !== "region" && k !== "flag" && k !== "money" && k !== "greeting" && (k !== "landmark" || !global.Landmarks || global.Landmarks.forPlace(truthFacts.iso2 || truth.iso2, truth.city).length > 0) && (ctx.noClueKinds || []).indexOf(k) === -1 && clueValue(k, truthFacts) && !(ctx.phrasebook && k === "language" && truthFacts.language === "English"); });   // an English phrasebook would tell her nothing   // "region" (a continent giveaway) is legacy: old saves still read it, new cases never use it
    var wantParts = Math.min(keys.length, extraPartCount || RULES.cluePartsByRank[rank]);

    var pool = global.WorldFactbook.PLACES.filter(function (p) {
      return p.iso2 !== truth.iso2 && c.route.indexOf(p.id) === -1;
    });
    var open = allowIn(c.regions); if (open) pool = pool.filter(open);
    if (ctx.placeOk) { var known = pool.filter(ctx.placeOk); if (known.length >= 8) pool = known; }
    var nDecoys = (ctx.decoys && ctx.decoys[rank]) || RULES.decoysByRank[rank];
    if (rank >= 2) {
      var near = pool.filter(function (p) { return p.region === truth.region; });
      if (near.length >= nDecoys) pool = near;
    }

    var COMPANIONS = ["money", "greeting"].filter(function (k) { return (ctx.noClueKinds || []).indexOf(k) === -1 && clueValue(k, truthFacts); });
    var codeOf = function (p) { return clueValue("code", factsOf(ctx, p)); };
    // look-alike codes come from every playable country, not just the neighbours
    var lookalikes = global.WorldFactbook.PLACES.concat((global.WorldFactbook.extraPlaces ? global.WorldFactbook.extraPlaces() : []).filter(function (p) { return p.capital && CODE_TWINS.indexOf(p.iso2) !== -1; }));
    var twins = keys.indexOf("code") === -1 ? [] : lookalikes.filter(function (p) {
      return p.iso2 !== truth.iso2 && c.route.indexOf(p.id) === -1 && (!open || open(p)) && (!ctx.placeOk || ctx.placeOk(p)) && codeOf(p) === clueValue("code", truthFacts);
    });
    if (twins.length) pool = pool.concat(twins.filter(function (p) { return pool.indexOf(p) === -1; }));

    var best = null;
    for (var attempt = 0; attempt < 14; attempt += 1) {
      var chosen = shuffle(keys, rng).slice(0, wantParts);
      if (keys.indexOf("landmark") !== -1 && chosen.indexOf("landmark") === -1 && chosen.length && rng() < 0.3) chosen[chosen.length - 1] = "landmark";   // landmark / culture clues are the main flavour
      // one kind of ticket per stop: a code never travels with a flag, and always brings one sorting clue
      if (chosen.indexOf("code") !== -1) {
        if (!COMPANIONS.length) chosen = chosen.filter(function (k) { return k !== "code"; });
        else chosen = ["code"].concat(shuffle(COMPANIONS, rng).slice(0, 2));
      }
      var eligible = pool.filter(function (p) {
        var pf = factsOf(ctx, p);
        return chosen.some(function (k) { return !clueFits({ key: k, value: clueValue(k, truthFacts) }, pf); });
      });
      if (chosen[0] === "code" && eligible.length < nDecoys && attempt < 13) continue;   // too few wrong choices for a code here
      if (!best || eligible.length > best.eligible.length) best = { chosen: chosen, eligible: eligible };
      if (eligible.length >= nDecoys + 2) break;
    }
    var chosenKeys = best ? best.chosen : [];
    var eligibleDecoys = best ? best.eligible : pool;
    var decoys = shuffle(eligibleDecoys, rng);
    if (chosenKeys.indexOf("code") !== -1) {   // the confusing ones first: same two letters, then same first letter
      var want = clueValue("code", truthFacts), near3 = function (p) { var k = codeOf(p) || ""; return k === want ? 0 : k.charAt(0) === want.charAt(0) ? 1 : 2; };
      decoys = decoys.map(function (p, i) { return [near3(p), i, p]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; });
    }
    if (chosenKeys.indexOf("code") !== -1) {   // different countries first; a second city of one only to fill the board
      var seenCountry = {}, first = [], again = [];
      decoys.forEach(function (p) { (seenCountry[p.iso2] ? again : first).push(p); seenCountry[p.iso2] = true; });
      decoys = first.concat(again);
    }
    decoys = decoys.slice(0, nDecoys);

    var parts = chosenKeys.map(function (k) {
      var part = { key: k, value: clueValue(k, truthFacts), text: CLUE_KINDS[k].text(truthFacts, rng, truth) };
      if (k === "landmark") { var ent = CLUE_KINDS.landmark.entry(truthFacts, rng, truth); if (ent) { part.text = ctx.phrasebook ? ent.pred : say("clueDeed", { deed: ent.pred }, "were overheard saying they " + ent.pred); part.say = ent.name; part.ask = ent.ask; } }
      if (ctx.phrasebook && k === "language") part.text = "left behind a phrasebook for learning " + truthFacts.language;
      if (ctx.phrasebook && k === "currency") part.text = "swapped their cash for " + moneyPlural(truthFacts.currency);
      return part;
    });

    c.stops[idx] = {
      placeId: truth.id,
      parts: parts,
      candidateIds: shuffle([truth.id].concat(decoys.map(function (p) { return p.id; })), rng),
      revealed: false,        // true after a lucky break names the city outright
      delivered: false        // true once a trail clue for this stop has reached HQ
    };
    return c.stops[idx];
  }

  // Saved cases from before: a flag ticket becomes a torn-code ticket for the same destination and the same choices.
  function retireFlags(state, ctx) {
    var changed = 0;
    ((state && state.cases) || []).forEach(function (c) {
      Object.keys(c.stops || {}).forEach(function (i) {
        var stop = c.stops[i];
        if (!stop || !(stop.parts || []).some(function (p) { return p.key === "flag"; })) return;
        var truth = placeById(stop.placeId), facts = factsOf(ctx, truth);
        if (!clueValue("code", facts) || !clueValue("money", facts)) return;     // facts not loaded: leave it alone
        stop.parts = ["code", "money", "greeting"].filter(function (k) { return clueValue(k, facts); }).map(function (k) {
          return { key: k, value: clueValue(k, facts), text: CLUE_KINDS[k].text(facts, rngOf(ctx), truth) };
        });
        if (c.coach) delete c.coach[i];
        changed += 1;
      });
    });
    return changed;
  }

  function clueSentence(stop) {
    return "Someone who met the suspect says they " + joinAnd(stop.parts.map(function (p) { return p.text; })) + ".";
  }

  // ------------------------------------------------------------------ suspects and traits

  function traitsOf(suspect) {
    var out = {};
    var a = (suspect && suspect.appearance) || {};
    TRAIT_KEYS.forEach(function (k) {
      var t = a[k];
      if (t && (t.category || t.clueText)) out[k] = { category: t.category || String(t.clueText), clueText: t.clueText || String(t.category) };
    });
    return out;
  }

  function wardrobeOf(s) {
    var w = (s && s.wardrobe) || {}, out = {}, gear = Array.isArray(w.accoutrements) ? w.accoutrements[0] : (w.accoutrements || w.accoutrement);
    if (w.outfit && w.outfit.category) out.outfit = { category: w.outfit.category };
    if (gear && gear.category) out.gear = { category: gear.category };
    return out;
  }
  function lightSuspect(s) {
    return {
      id: s.id,
      displayName: s.displayName || ((s.firstName || "") + " " + (s.lastName || "")).trim(),
      nickname: s.nickname || s.nickName || null,
      tier: s.tier || 1,
      rankTitle: s.rankTitle || null,
      ringId: s.ringId || null,
      ethnicity: s.ethnicity || null,   // Wave 17: heritage picks the native-language CAUGHT! quip and voice (never shown as a clue)
      traits: traitsOf(s),
      wardrobe: wardrobeOf(s)          // Wave 16: outfit + gear, for the portrait only (never a filterable clue field)
    };
  }

  function traitDiffCount(a, b) {
    return TRAIT_KEYS.filter(function (k) {
      return a.traits[k] && b.traits[k] && a.traits[k].category !== b.traits[k].category;
    }).length;
  }

  function buildLineup(c, truth, ctx) {
    var rng = rngOf(ctx);
    var rank = rankKey(ctx);
    var rings = Object.keys((ctx.roster && ctx.roster.crimeRings) || {});
    var lineup = [truth];
    var tries = 0;
    while (lineup.length < RULES.lineupByRank[rank] && tries < 80) {
      tries += 1;
      var fake = lightSuspect(global.SuspectGeneratorUtils.createFreshSuspect(ctx.roster, {
        rng: rng,
        ringId: pickOne(rings, rng) || undefined,
        tier: truth.tier
      }));
      var unique = lineup.every(function (s) { return s.id !== fake.id && s.displayName !== fake.displayName; });
      if (unique && traitDiffCount(truth, fake) >= 2) lineup.push(fake);
    }
    return shuffle(lineup, rng);
  }

  // Reveal one more trait of the real suspect. When `decisive`, pick the trait that leaves the
  // fewest lineup candidates standing.
  // A trait is worth asking about again when every report on it so far was wrong (so the player can spot the conflict).
  function needsSecondOpinion(c, k) {
    var rs = (c.reports || []).filter(function (r) { return r.traitKey === k; });
    return rs.length > 0 && rs.every(function (r) { return !r.truth; });
  }

  // One trait claim from a source. Wrong claims only happen from Junior Analyst up, only for shaky sources
  // (Reliability.WRONG_RATE), and show a different value that a lineup member really has. Uses its own RNG stream.
  // WHY we know it: a concrete observation (by trait and kind of source) plus how far to trust it, in kid words.
  var PROV_OBS = {
    lab: { hairColor: "a hair strand on the vault latch", hairStyle: "a cut hair clipping in the lobby bin", build: "a coat sleeve snagged on the door", height: "the smudge marks on the vault door", complexion: "a skin-tone match on a glove print", eyeColor: "a close-up lobby camera still", facialHair: "a whisker sample on the counter", mark: "a bandage wrapper in the lobby bin" },
    cam: { hairColor: "a lobby camera frame", hairStyle: "a lobby camera frame", build: "a lobby camera frame at the door", height: "a camera frame beside the door marks", complexion: "a lobby camera frame", eyeColor: "a close-up camera still", facialHair: "a lobby camera frame", mark: "a close-up camera still" },
    witness: { hairColor: "a witness who saw them up close", hairStyle: "a witness at the counter", build: "a witness who saw them walk away", height: "a witness who stood next to them", complexion: "a witness who saw their face", eyeColor: "a witness who looked them in the eye", facialHair: "a witness at the counter", mark: "a witness who saw their face up close" },
    tip: {}
  };
  var PROV_TRUST = { confirmed: "Confirmed evidence, safe to trust.", witness: "Worth double-checking.", rumour: "Just a rumour, so don't trust it alone." };
  function provenance(key, kindOfSource, tag, rng) {
    var grp = PROV_OBS[kindOfSource] || PROV_OBS.cam, obs = grp[key] || "what the field team saw";
    var how = kindOfSource === "tip" ? "from an unverified phone tip" : kindOfSource === "lab" ? "from " + obs + " (lab match)" : "from " + obs;
    return { how: how, trust: PROV_TRUST[tag] || PROV_TRUST.confirmed };
  }
  function provLine() { return ""; }   // Wave 59: how we know lives in the Case file, not on the end of what people say
  // Wave 59: Sofia only remarks on a tip when the source showed a tell (Reliability.HINTS). It is a nudge, never proof.
  var FISHY = { witness: "Hmm, something about that one bothered me. They kept changing their mind.", rumour: "I am not sure about that one. It sounded like gossip to me." };
  function fishyLine(rep) {
    var RL = global.Reliability; if (!RL || !rep || !rep.hint || (RL.HINTS[rep.tag] || []).indexOf(rep.hint) < 0) return "";
    return say(rep.tag === "rumour" ? "sofiaFishyRumour" : "sofiaFishyWitness", {}, FISHY[rep.tag]);
  }
  function makeReport(c, ctx, key, o) {
    o = o || {}; c.reports = c.reports || [];
    var RL = global.Reliability, level = Math.max(1, Math.floor(Number(ctx.rankLevel) || 1)), truth = c.suspect.traits[key];
    var side = sideRng(hashStr(c.id + ":rep:" + c.reports.length + ":" + key));
    var tag = o.confirmed ? "confirmed" : (o.tag || (RL ? RL.sourceFor(o.focus || "locals", side) : "confirmed"));
    var roll = RL ? RL.roll(side, level, tag) : { wrong: false, hint: null };
    var claim = truth, wrong = false;
    if (roll.wrong) {
      var seen = {}, alts = [];
      c.lineup.forEach(function (sx) { var t = sx.traits[key]; if (t && t.category !== truth.category && !seen[t.category]) { seen[t.category] = true; alts.push(t); } });
      if (alts.length) { claim = alts[Math.floor(side() * alts.length)]; wrong = true; }
    }
    var shown = !!RL && level >= RL.MIN_LEVEL;
    var rep = { id: "r" + (c.reports.length + 1), traitKey: key, category: claim.category, clueText: claim.clueText, tag: tag, hint: shown ? roll.hint : null, shown: shown, truth: !wrong, at: ctx.now };
    var pv = provenance(key, o.src || (tag === "confirmed" ? "cam" : tag === "rumour" ? "tip" : "witness"), tag, side); rep.how = pv.how; rep.trust = pv.trust;
    c.reports.push(rep);
    return rep;
  }

  // ---- the player's notebook (manual deduction: nothing is filled in for her)
  function reportsFor(c, key) { return (c.reports || []).filter(function (r) { return r.traitKey === key; }); }
  function pinReport(c, reportId) {
    var r = (c.reports || []).filter(function (x) { return x.id === reportId; })[0]; if (!r) return false;
    c.notebook = c.notebook || { traits: {} };
    c.notebook.traits[r.traitKey] = { category: r.category, clueText: r.clueText, reportId: r.id, tag: r.shown ? r.tag : null, manual: false };
    return true;
  }
  // Wave 22: the picker offers EVERY valid option for a trait (the full generator pools), not only the ones this lineup happens to contain.
  // setTraitSchema(roster) is called once by the desk with data/suspects.json; without it (old tests, Node) the lineup alone decides.
  var TRAIT_SCHEMA = null, STYLE_KEY = { facialHair: "facialHair", mark: "marks" };
  function setTraitSchema(roster) {
    TRAIT_SCHEMA = {}; var ap = (roster && roster.appearancePools) || {}, sp = (roster && roster.stylePools) || {};
    TRAIT_KEYS.forEach(function (k) { var pool = STYLE_KEY[k] ? sp[STYLE_KEY[k]] : ap[k]; if (Array.isArray(pool) && pool.length) TRAIT_SCHEMA[k] = pool.filter(function (o) { return o && o.category; }); });
    return TRAIT_SCHEMA;
  }
  function traitOptions(c, key) {
    var seen = {}, out = [];
    function add(t) { if (t && t.category && !seen[t.category]) { seen[t.category] = true; out.push({ category: t.category, clueText: t.clueText || String(t.category) }); } }
    c.lineup.forEach(function (sx) { add(sx.traits[key]); });
    if (TRAIT_SCHEMA && TRAIT_SCHEMA[key]) TRAIT_SCHEMA[key].forEach(add);
    return out.sort(function (a, b) { return a.clueText < b.clueText ? -1 : 1; });
  }
  function pinManual(c, key, category) {
    var o = traitOptions(c, key).filter(function (x) { return x.category === category; })[0]; if (!o) return false;
    c.notebook = c.notebook || { traits: {} };
    c.notebook.traits[key] = { category: o.category, clueText: o.clueText, reportId: null, tag: null, manual: true };
    return true;
  }
  function unpin(c, key) { if (c.notebook) delete c.notebook.traits[key]; }
  // Dev/test helper ("perfect notes"): pins every truthful trait. Never called by the game UI.
  function pinTruth(c) {
    c.notebook = c.notebook || { traits: {} };
    Object.keys(c.uncovered).forEach(function (k) { c.notebook.traits[k] = { category: c.uncovered[k].category, clueText: c.uncovered[k].clueText, reportId: null, tag: null, manual: false }; });
  }

  function uncoverTrait(c, ctx, decisive) {
    var rng = rngOf(ctx);
    var open = TRAIT_KEYS.filter(function (k) { return c.suspect.traits[k] && !c.uncovered[k]; });
    if (!open.length) open = TRAIT_KEYS.filter(function (k) { return c.suspect.traits[k] && needsSecondOpinion(c, k); });
    if (!open.length) return null;
    var key;
    if (decisive) {
      var scored = open.map(function (k) {
        var cat = c.suspect.traits[k].category;
        var remaining = c.lineup.filter(function (s) { return s.traits[k] && s.traits[k].category === cat; }).length;
        return { k: k, remaining: remaining, jitter: rng() };
      }).sort(function (a, b) { return a.remaining - b.remaining || a.jitter - b.jitter; });
      key = scored[0].k;
    } else {
      key = pickOne(open, rng);
    }
    c.uncovered[key] = c.suspect.traits[key];
    return key;
  }

  // ------------------------------------------------------------------ state

  // Regional progression: a fresh run starts in North America with two field agents. The full 742-city
  // map and the whole roster stay in the game; the scope widens to the world after WIDEN_AT solved cases
  // (or on request via setScope). Saves without a scope (older runs) play the whole world.
  var SCOPES = { "north-america": { id: "north-america", label: "North America", landmasses: ["north-america"], focus: { lat: 42, lon: -100, span: 115 } } };
  var STARTER_SCOPE = "north-america", STARTER_CREW = 2, WIDEN_AT = 3;
  // Wave 11: 0 = the classic multi-agent crew (engine default, used by the unit tests); the Command Desk sets 1 so the game centres on one partner.
  var PARTNER_LIMIT = 0;
  function setPartnerLimit(n) { PARTNER_LIMIT = Math.max(0, Math.floor(Number(n) || 0)); return PARTNER_LIMIT; }
  function partnerIds(state) { return global.AgentRoster.crewIds(state && state.agents, PARTNER_LIMIT); }
  // Tests and the GM can change what a brand-new run starts with (null = the whole world).
  function setStarterScope(id) { STARTER_SCOPE = id && SCOPES[id] ? id : null; return STARTER_SCOPE; }
  function scopeOf(state) { return state && state.scope && SCOPES[state.scope] ? SCOPES[state.scope] : null; }
  function scopeLands(state) { var sc = scopeOf(state); return sc ? sc.landmasses : null; }
  function setScope(state, id) { state.scope = id && SCOPES[id] ? id : null; return state; }
  function widenScope(state) {
    if (state.scope && state.stats && state.stats.solved >= WIDEN_AT) { state.scope = null; return true; }
    return false;
  }

  function newState(ctx, opts) {
    var rng = rngOf(ctx);
    var scope = opts && opts.scope !== undefined ? opts.scope : STARTER_SCOPE;
    var sc = scope && SCOPES[scope] ? SCOPES[scope] : null;
    return {
      version: STATE_VERSION,
      caseCounter: 0,
      cases: [],
      scope: sc ? sc.id : null,
      agents: PARTNER_LIMIT === 1 ? global.AgentRoster.dealPartner(global.WorldFactbook.PLACES, rng, sc ? { landmasses: sc.landmasses } : null)
            : sc ? global.AgentRoster.dealStarterCrew(global.WorldFactbook.PLACES, rng, STARTER_CREW, { landmasses: sc.landmasses })
                 : global.AgentRoster.dealStarterCrew(global.WorldFactbook.PLACES, rng, 3),
      rings: {},
      stats: { solved: 0, falseArrests: 0 },
      passport: [],
      pings: []
    };
  }

  function load(ctx) {
    try {
      var raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.version === STATE_VERSION && parsed.agents && Array.isArray(parsed.cases)) return parsed;
      }
    } catch (e) {}
    return newState(ctx);
  }

  function save(state) {
    try { global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
    return state;
  }

  function reset() {
    try { global.localStorage.removeItem(STORAGE_KEY); } catch (e) {}
  }

  // Cities the player has reason to care about on the map: the scene plus every stop reached so far.
  function currentRouteIds(c) {
    return c.route.filter(function (id, i) { return i === 0 || i <= c.progress || c.visited[id]; });
  }

  function activeCases(state) {
    return state.cases.filter(function (c) { return c.status !== "solved"; });
  }

  function getCase(state, id) {
    for (var i = 0; i < state.cases.length; i += 1) if (state.cases[i].id === id) return state.cases[i];
    return null;
  }

  // Unlock roster agents that rank / solved count now allow. Returns the defs unlocked.
  function syncRoster(state, ctx) {
    var ids = Object.keys(state.agents);
    widenScope(state);
    if (PARTNER_LIMIT > 0 && ids.length >= PARTNER_LIMIT) return [];   // one partner for now: nobody else joins yet
    var fresh = global.AgentRoster.newlyUnlockable(ids, rankLevelOf(ctx), state.stats.solved);
    fresh.forEach(function (def) {
      state.agents[def.id] = global.AgentRoster.unlockAgent(def, global.WorldFactbook.PLACES, rngOf(ctx), { landmasses: scopeLands(state) });
    });
    return fresh;
  }

  // ------------------------------------------------------------------ case creation

  // Wave 55: with a list of open regions, only case-eligible cities inside them may be used. null = no limit (classic play, old saves).
  function allowIn(regions) { var R = global.RegionUnlocks; return regions && R ? function (p) { return R.allows(p, regions); } : null; }

  function buildRoute(first, length, rng, lands, recent, placeOk, allow) {
    var unknown = placeOk ? global.WorldFactbook.PLACES.filter(function (p) { return !placeOk(p); }).map(function (p) { return p.id; }) : [];
    // familiarity is only a preference: drop it rather than run out of open cities
    if (allow && global.WorldFactbook.PLACES.filter(function (p) { return allow(p) && unknown.indexOf(p.id) === -1; }).length < length + 2) unknown = [];
    var route = [first.id];
    var prev = first;
    while (route.length < length) {
      var wantNewRegion = rng() < 0.6;
      var next = global.WorldFactbook.pickPlace({ excludeIds: route.concat(unknown), landmasses: lands, allow: allow }, rng);
      var tries = 0;
      // anti-repetition: cities played recently are usually passed over (weighted, not banned, so a small region never runs dry)
      while (tries < 40 && (route.indexOf(next.id) !== -1 || (tries < 20 && (wantNewRegion ? next.region === prev.region : next.region !== prev.region)) || (recent && recent.indexOf(next.id) !== -1 && rng() < 0.85))) {
        next = global.WorldFactbook.pickPlace({ excludeIds: route.concat(unknown), landmasses: lands, allow: allow }, rng);
        tries += 1;
      }
      route.push(next.id);
      prev = next;
    }
    return route;
  }

  // "Washington D.C." + "." must not become "D.C.."
  function tidy(t) { return typeof t === "string" ? t.replace(/\.\.(?!\.)/g, ".").replace(/ {2,}/g, " ") : t; }
  function addBoard(c, ctx, entry) {
    var e = Object.assign({ id: uid("b", rngOf(ctx)), at: ctx.now }, entry); e.text = tidy(e.text);
    c.board.push(e);
    if (!e.noComm) addComm(c, ctx, e);          // the inbox is the same events, as emails / texts / calls / voicemails
    return e;
  }

  // ------------------------------------------------------------------ comms inbox (Wave 3)
  // Channel voice: TEXTS are quick chatty messages from a known contact (a field agent on her roster);
  // EMAILS are structured dispatches / case notes from HQ; CALLS and VOICEMAILS are spoken; anonymous tips are calls.
  var CHANNEL_BY_TYPE = { brief: "email", hq: "email", scene: "email", trail: "text", suspect: "text", deadend: "text", located: "text", lucky: "call" };
  var SUBJECT_BY_TYPE = { brief: "New case file", hq: "HQ update", scene: "Scene notes", trail: "Trail clue", suspect: "Suspect detail", deadend: "Dead end", located: "Suspect located", lucky: "Lucky break" };
  var STYLE = {
    mika: { open: ["Boss!", "Heads up!"], close: ["On it.", "Want me to keep going?"] },
    priya: { open: ["Hi!", "Quick update:"], close: ["Checking details.", "Tell me what next?"] },
    amara: { open: ["Hey hey!", "Okay okay,"], close: ["Big cat energy.", "Say the word!"] },
    kofi: { open: ["Slow and steady:", "Hello!"], close: ["No rush.", "Your call, boss."] },
    luca: { open: ["Ciao!", "Listen,"], close: ["Wolf on the trail.", "What do we do?"] },
    elsa: { open: ["Brr, it's cold here.", "Hi!"], close: ["Staying frosty.", "Orders?"] },
    sofia: { open: ["Hola!", "Oh! One sec:"], close: ["Flutter flutter.", "Where to next?"] },
    diego: { open: ["Eyes up!", "Report:"], close: ["Watching from above.", "Ready when you are."] }
  };
  function hashStr(s) { var h = 2166136261; for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function sideRng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function chunkText(text) {
    var parts = String(text).replace(/\s+/g, " ").match(/[^.!?;:]+[.!?;:]*/g) || [String(text)];
    return parts.map(function (p) { return p.trim(); }).filter(Boolean);
  }
  // Agents speak as "I", never by their own name. Rewrites "Mika Tanaka found..." / "Mika has..." into first person.
  function firstPerson(text, def) {
    var t = String(text || ""); if (!def) return t;
    var full = def.name, first = full.split(" ")[0], verbs = { has: "have", is: "am", reports: "report" };
    [full, first].forEach(function (nm) {
      t = t.replace(new RegExp("\\b" + nm + "\\b(?: (has|is|reports))?", "g"), function (m, v) { return v ? "I " + verbs[v] : "I"; });
    });
    return t.replace(/\bI (reports)\b/g, "I report");
  }
  function lowerFirst(t) { t = String(t || ""); return t.charAt(0).toLowerCase() + t.slice(1); }

  function bodyFor(channel, board, def, side, c) {
    var say = board.say || {}, st = def && STYLE[def.id] || { open: ["Hi!"], close: ["Over to you."] };
    var open = st.open[Math.floor(side() * st.open.length)], close = st.close[Math.floor(side() * st.close.length)];
    var first = def ? def.name.split(" ")[0] : "HQ";
    if (board.chief) return board.text;
    if (board.anonymous) return "Psst. You did not hear this from me. " + lowerFirst(board.text.replace(/^An anonymous tip came in from [^:]+: /, "")).replace(/^the suspect (has|is)/, "The one you want $1") + " Be careful out there.";
    if (def && channel === "text") {
      if (board.type === "trail") return open + " Just got to " + say.city + ". " + say.clue + " " + close;
      if (board.type === "suspect") return open + " Asked around in " + say.city + ". Word is the suspect " + traitSay(say.key, say.clue) + ". " + (say.prov ? say.prov + " " : "") + close;
      if (board.type === "located") return open + " I think they're hiding right here in " + say.city + "! Should I stay put? " + close;
      if (board.type === "deadend") return open + " " + firstPerson(board.text, def).replace(/^I reached/, "Made it to").replace(/ and /, " but ") + " " + close;
      if (say.nothing) return open + " Looked around " + say.city + " and found nothing new yet. Ask me again? " + close;
      return open + " " + firstPerson(board.text, def) + " " + close;
    }
    if (def && channel === "voicemail") {
      var core = board.type === "trail" ? say.clue : board.type === "suspect" ? "Word is the suspect " + traitSay(say.key, say.clue) + "." + (say.prov ? " " + say.prov : "") : firstPerson(board.text, def);
      return "Hi boss, it's " + first + ". Sorry I missed you. I made it to " + (say.city || "the next stop") + ". " + core + " Talk soon.";
    }
    if (def && channel === "call") return first + " here! Big news. " + firstPerson(board.text.replace(/^LUCKY BREAK! /, ""), def);
    // emails: structured dispatches / case notes
    var head = (SUBJECT_BY_TYPE[board.type] || "Update").toUpperCase();
    var num = c && c.number ? "Case #" + c.number : "Case file";
    if (board.type === "brief") return head + "\n" + num + "\nSummary: " + board.text + (board.details && board.details.length ? "\nWhat we know so far:\n- " + board.details.join("\n- ") : "") + "\nNext step: Send an agent to the scene.";
    if (board.type === "scene") return head + "\n" + num + "\nObservation: " + board.text + "\nNext step: Ask an agent to look around.";
    if (board.type === "trail") return head + " (HQ intercept)\n" + num + "\nDetails: " + board.text.replace(/^HQ intercept: /, "") + "\nNext step: Check the Country board.";
    if (board.type === "suspect") return head + " (HQ intercept)\n" + num + "\nDetails: " + board.text.replace(/^(HQ intercept|Ring intel): /, "") + "\nNext step: Pin it in the Dossier if you believe it.";
    return head + "\n" + num + "\nDetails: " + board.text;
  }

  function phoneNumber(id) { return "555-01" + ("0" + (hashStr(String(id)) % 100)).slice(-2); }

  // One creation point for the inbox. board = the c.board entry (or a Chief call descriptor).
  function addComm(c, ctx, board) {
    c.comms = c.comms || [];
    var AR = global.AgentRoster, def = board.agentId && AR ? AR.byId(board.agentId) : null;
    var chief = !!board.chief, anon = !!board.anonymous;
    var channel = board.channel || (anon ? "call" : CHANNEL_BY_TYPE[board.type]) || "text";
    if (channel === "voicemail") channel = "text";   // voicemails are gone from the game
    if (channel === "text" && !def) channel = "email";                       // texts only come from known contacts
    var CC = global.ChiefCalls, side = sideRng(hashStr(String(board.id || c.id) + ":voice"));
    var from = chief ? { kind: "hq", id: "chief", name: "The Chief" } : anon ? { kind: "informant", name: "Anonymous tip" } : def ? { kind: "agent", id: def.id, name: def.name, badge: def.badge } : { kind: "hq", name: "HQ" };
    var voice = chief && CC ? CC.CHIEF.voice : anon ? { pitch: 0.7, rate: 0.88 } : def ? { pitch: def.voice.pitch, rate: def.voice.rate, gender: def.gender || def.voice.gender } : { pitch: 1, rate: 1 };
    var callerId = chief ? { label: "The Chief", sub: "HQ line", anonymous: false, number: "555-0100" }
      : anon ? { label: "Unknown caller", sub: "Anonymous tip", anonymous: true, number: null }
      : def ? { label: def.name, sub: "Field agent", anonymous: false, number: phoneNumber(def.id) } : { label: "HQ", sub: "Midnight Agency", anonymous: false, number: "555-0100" };
    var body = tidy(bodyFor(channel, board, def, side, c));
    var m = {
      id: "m-" + c.id + "-" + (c.commSeq = (c.commSeq || 0) + 1), boardId: board.id, caseId: c.id, at: ctx.now, channel: channel, from: from, callerId: callerId,
      subject: chief ? "Message from the Chief" : anon ? "Anonymous tip" : (SUBJECT_BY_TYPE[board.type] || "Report"),
      body: body, voice: voice, state: "new", shown: channel === "text" ? false : true, lock: null,
      clueRef: { type: board.type === "trail" ? "trail" : board.traitKey ? "suspect" : "flavor", stopIdx: board.stopIdx, traitKey: board.traitKey },
      reliability: null, hint: null, visual: null
    };
    if (channel === "call" || channel === "voicemail") m.transcript = chunkText(body);
    // reliability tag + subtle hint ride on the trait report (Junior Analyst and up); a wrong claim is real, not decoration
    if (board.reportId) {
      var rep = (c.reports || []).filter(function (r) { return r.id === board.reportId; })[0];
      if (rep && rep.shown) { m.reliability = rep.tag; m.hint = rep.hint; }
      m.reportId = board.reportId;
    }
    // found physical scraps: the first scene detail, and some trail clues (never a word-for-word echo of the message)
    var CN = global.CrumpledNotes;
    if (CN && !chief && ((board.type === "scene" && !c.noteMade) || (board.type === "trail" && def && (hashStr(String(board.id)) % 10) < 3))) {
      if (board.type === "scene") c.noteMade = true;
      var clue = board.type === "trail" && board.stopIdx != null && c.stops[board.stopIdx] ? clueSentence(c.stops[board.stopIdx]) : board.text;
      m.visual = { kind: "note", note: CN.generate(c.id + ":" + board.id, clue) };
    }
    if (board.type === "brief" && CN && board.details && board.details.length && !c.noteMade) {   // the found scrap rides on the case-file email
      c.noteMade = true; m.visual = { kind: "note", note: CN.generate(c.id + ":" + board.id, board.details[0]) };
    }
    c.comms.push(m);
    if (c.comms.length > 60) c.comms.splice(0, c.comms.length - 60);
    return m;
  }

  // Messages from HQ that belong to no case: one per real-room tripwire incident, updated in place as it grows. Newest 20 kept.
  // state.hqMail[].incident = { kind, firstSeen, lastSeen, hitCount }. mailFor(incident) gives { subject, body }.
  function hqIncidents(state) { return (state.hqMail || []).map(function (m) { return m.incident; }).filter(Boolean); }
  function upsertHqMail(state, incident, now, mailFor) {
    state.hqMail = state.hqMail || [];
    var m = state.hqMail.filter(function (x) { return x.incident === incident; })[0], text = mailFor(incident);
    if (!m) {
      m = { id: "m-hq-" + (state.hqSeq = (state.hqSeq || 0) + 1), caseId: null, channel: "email", from: { kind: "hq", name: "HQ" },
        callerId: { label: "HQ", sub: "Midnight Agency", anonymous: false, number: "555-0100" }, shown: true, incident: incident };
      state.hqMail.push(m);
      if (state.hqMail.length > 20) state.hqMail.splice(0, state.hqMail.length - 20);
    }
    m.at = now; m.subject = text.subject; m.body = text.body; m.state = "new"; m.dismissed = false;
    return m;
  }

  // Dismissed (archived) messages stay in the save but drop out of every list and unread count; allComms(state, true) returns them too.
  function allComms(state, withDismissed) {
    var out = (state.hqMail || []).filter(function (m) { return withDismissed || !m.dismissed; });
    // no voicemails and no anonymous tips ever reach Comms (old saves included)
    state.cases.forEach(function (c) { (c.comms || []).forEach(function (m) { if (m.channel === "voicemail" || (m.callerId && m.callerId.anonymous) || (m.from && m.from.kind === "informant")) return; if (withDismissed || !m.dismissed) out.push(m); }); });
    return out.sort(function (a, b) { return b.at - a.at; });
  }
  // Emails and texts are threads: one chain per case + sender, so a whole back-and-forth is one row you can clear in one tap.
  function chainKey(m) { return (m.channel === "text" ? "t:" : "e:") + (m.caseId || "") + ":" + ((m.from && (m.from.id || m.from.kind)) || "hq"); }
  function chains(state, channel) {
    var map = {}, order = [];
    allComms(state).filter(function (m) { return m.channel === channel; }).forEach(function (m) { var k = chainKey(m); if (!map[k]) { map[k] = { key: k, channel: channel, from: m.from, caseId: m.caseId, msgs: [] }; order.push(k); } map[k].msgs.push(m); });
    return order.map(function (k) { var ch = map[k]; ch.msgs.sort(function (a, b) { return a.at - b.at; }); ch.latest = ch.msgs[ch.msgs.length - 1]; ch.unread = ch.msgs.filter(function (x) { return x.state === "new"; }).length; return ch; });
  }
  function dismissChain(state, key) { var n = 0; allComms(state).forEach(function (m) { if ((m.channel === "email" || m.channel === "text") && chainKey(m) === key) { m.dismissed = true; m.state = m.state === "new" ? "read" : m.state; n += 1; } }); return n; }
  // Wave 59: the Comms panel is one conversation per person, whatever the case or channel.
  function threadKey(m) { return (m.from && (m.from.id || m.from.kind)) || "hq"; }
  function threads(state) {
    var map = {}, order = [];
    allComms(state).forEach(function (m) { var k = threadKey(m); if (!map[k]) { map[k] = { key: k, from: m.from, msgs: [] }; order.push(k); } map[k].msgs.unshift(m); });   // allComms is newest first
    return order.map(function (k) { var t = map[k]; t.latest = t.msgs[t.msgs.length - 1]; t.unread = t.msgs.filter(function (x) { return x.state === "new"; }).length; return t; });
  }
  function dismissThread(state, key) { var n = 0; allComms(state).forEach(function (m) { if (threadKey(m) === key) { m.dismissed = true; if (m.state === "new") m.state = "read"; n += 1; } }); return n; }
  function unreadCounts(state) {
    var n = { all: 0, call: 0, email: 0, text: 0 };
    allComms(state).forEach(function (m) { if (m.state === "new") { n.all += 1; n[m.channel] += 1; } });
    return n;
  }

  // opts: { ringId, tier, isLeaderCase, intelFragments, suspect (light), rankLevel override }
  function createCase(state, ctx, opts) {
    var o = opts || {};
    var rng = rngOf(ctx);
    var rings = Object.keys((ctx.roster && ctx.roster.crimeRings) || {});
    var ringId = o.ringId || pickOne(rings, rng);
    var tier = o.isLeaderCase ? 4 : (o.tier || 1);

    var fullSuspect = global.SuspectGeneratorUtils.createFreshSuspect(ctx.roster, { rng: rng, ringId: ringId, tier: tier });
    var crime = global.CrimeEngine.createCrime({
      suspect: fullSuspect,
      crimeRings: ctx.roster.crimeRings,
      rng: rng,
      forceNonSyndicate: false,
      mode: "thwart",
      hours: RULES.thwartHours,
      caseNumber: state.caseCounter + 1
    });

    // A real national treasure decides the crime scene: the Mona Lisa means Paris, the Liberty Bell means Philadelphia.
    var regions = ctx.regions && global.RegionUnlocks ? ctx.regions.slice() : null, allow = allowIn(regions);   // open regions replace the old North America scope
    var lands0 = regions ? null : scopeLands(state), treasure = global.Treasures ? global.Treasures.pick(rng, function (pid) { var pl = placeById(pid); return !!pl && (!lands0 || lands0.indexOf(pl.landmass) !== -1) && (!allow || allow(pl)); }) : null;
    if (treasure) {
      var tp = placeById(treasure.placeId);
      Object.assign(crime.target, { placeId: tp.id, city: tp.city, country: tp.country, region: tp.region, landmass: tp.landmass, isHub: !!tp.isHub, modes: (tp.modes || []).slice(), map: tp.map ? { x: tp.map.x, y: tp.map.y } : crime.target.map, placeNote: tp.note || "", name: treasure.venue });
      crime.treasure = treasure.id; crime.typeLabel = "Treasure Heist"; crime.summaryAction = "is about to steal " + treasure.noun;
    }
    var scene = placeById(crime.target.placeId || crime.target.city) || global.WorldFactbook.pickPlace({}, rng);
    var lands = regions ? null : scopeLands(state);
    if ((lands && lands.indexOf(scene.landmass) === -1) || (allow && !allow(scene))) {      // keep a regional case inside its region
      var skip = (ctx.recentPlaceIds || []).concat(ctx.placeOk ? global.WorldFactbook.PLACES.filter(function (p) { return !ctx.placeOk(p); }).map(function (p) { return p.id; }) : []);
      scene = global.WorldFactbook.pickPlace({ landmasses: lands, allow: allow, excludeIds: allow ? skip : undefined }, rng);
      Object.assign(crime.target, { placeId: scene.id, city: scene.city, country: scene.country, region: scene.region, landmass: scene.landmass,
        isHub: !!scene.isHub, modes: (scene.modes || []).slice(), map: scene.map ? { x: scene.map.x, y: scene.map.y } : crime.target.map, placeNote: scene.note || "" });
    }
    var rank = rankKey(ctx);
    var route = buildRoute(scene, RULES.routeLengthByRank[rank] + (o.isLeaderCase ? 1 : 0), rng, lands, ctx && ctx.recentPlaceIds, ctx && ctx.placeOk, allow);

    state.caseCounter += 1;
    var suspect = lightSuspect(fullSuspect);
    var c = {
      id: uid("case", rng),
      number: state.caseCounter,
      status: "active",
      createdAt: ctx.now,
      lastTickAt: ctx.now,
      holdSince: null,
      pings: [],
      isLeaderCase: !!o.isLeaderCase,
      ringId: ringId,
      rankAtStart: rank,
      title: crime.typeLabel + " at " + crime.target.name,
      crime: crime,
      scopeLands: regions ? null : scopeLands(state),
      regions: regions,
      suspect: suspect,
      route: route,
      stops: {},
      progress: -1,            // highest route index an agent has checked in at
      lead: null,              // route index of the current trail clue (next destination), or null
      stuck: {},               // stop index -> true when its first orders produced no trail clue
      visited: {},             // placeId -> true for route stops an agent reached
      contributors: {},        // agentId -> true for agents who gave useful on-scene reports
      ruledOut: {},            // placeId -> true (Guess Who? elimination)
      uncovered: {},           // TRUTH ONLY (engine bookkeeping). The player's own notes live in c.notebook.
      notebook: { traits: {} },// what the player has pinned: traitKey -> {category, clueText, reportId|null, tag, manual}
      reports: [],             // every trait claim a source made: {id, traitKey, category, clueText, tag, hint, shown, truth}
      lineup: [],
      board: [],
      wrongTrips: 0,
      falseArrests: 0,
      extensions: 0,
      warrant: null,
      summary: null
    };

    for (var i = 1; i < route.length; i += 1) buildStop(c, i, ctx);
    c.lineup = buildLineup(c, suspect, ctx);

    var intel = Math.min(3, Number(o.intelFragments) || 0);
    for (var n = 0; n < intel; n += 1) uncoverTrait(c, ctx, false);

    // ONE "New case file" email per case: the first scene details and any ring intel ride inside it instead of arriving as separate alerts.
    var briefEntry = addBoard(c, ctx, {
      type: "brief", noComm: true,
      text: (o.isLeaderCase ? "BIG CASE: the ring leader has been exposed! " : "") +
        "A " + crime.typeLabel.toLowerCase() + " at " + crime.target.name + " in " + scene.city + ". The suspect " + crime.summaryAction + "."
    });
    var details = [];
    (crime.observableClues || []).forEach(function (cl) {
      if (cl.tag !== "escalated" && cl.tag !== "cold") { addBoard(c, ctx, { type: "scene", text: cl.text, noComm: true }); details.push(cl.text); }
    });
    Object.keys(c.uncovered).forEach(function (k) {
      var rep = makeReport(c, ctx, k, { confirmed: true, src: "cam" });
      var sb = addBoard(c, ctx, { type: "suspect", text: "Ring intel: the suspect " + traitSay(k, rep.clueText) + "." + provLine(rep), traitKey: k, reportId: rep.id, noComm: true });
      details.push(sb.text.replace(/^Ring intel: /, ""));
    });
    briefEntry.details = details;
    addComm(c, ctx, briefEntry);

    state.cases.push(c);
    addPing(state, { kind: "case", placeId: c.route[0], caseId: c.id, at: ctx.now });
    return c;
  }

  // ------------------------------------------------------------------ travel and the clock

  function suspectPlaceId(c) { return c.route[c.route.length - 1]; }
  function finalIdx(c) { return c.route.length - 1; }

  function dispatchAgent(state, ctx, req) {
    var c = getCase(state, req.caseId);
    var a = state.agents[req.agentId];
    if (!c || c.status === "solved") return { ok: false, reason: "no-case" };
    if (!a) return { ok: false, reason: "no-agent" };
    if (a.status === "traveling") return { ok: false, reason: "already-traveling" };
    if (global.SofiaWalkthrough && global.SofiaWalkthrough.isDistractor(c, req.toPlaceId)) return { ok: false, reason: "no-lead" };
    var to = placeById(req.toPlaceId);
    if (!to) return { ok: false, reason: "no-place" };

    // A plotted itinerary (TransitNetwork plan) replaces the automatic route: scheduled legs, layovers and any Charter Tokens.
    var plan = req.itinerary || null, TN = global.TransitNetwork, MAC = global.MidnightAgencyConfig, spent = 0;
    if (plan) {
      if (!TN || !plan.legs || !plan.legs.length || plan.startId !== a.stationPlaceId || plan.atId !== to.id) return { ok: false, reason: "bad-itinerary" };
      spent = TN.summary(plan).charters;
      if (spent && (!MAC || !MAC.spendCharter || !MAC.spendCharter(spent))) return { ok: false, reason: "no-tokens" };
    }

    // leaving without orders drops this agent's check-in hold
    releasePing(c, a.id, ctx);
    if (a.assignment && a.assignment.caseId) {
      var prevCase = getCase(state, a.assignment.caseId);
      if (prevCase && prevCase.id !== c.id) releasePing(prevCase, a.id, ctx);
    }

    var from = placeById(a.stationPlaceId);
    // multi-leg trip: dev speed (?speed=N) divides travel time; ctx.timeMode 'real' uses true travel times
    var speed = Math.max(1, Number(ctx.travelScale || ctx.timeScale) || 1);
    var trip = plan ? { legs: [], mode: ctx.timeMode === "real" ? "real" : "mission" } : global.AgentRoster.planTrip(from, to, ctx.timeMode);
    var t = ctx.now, legs = [];
    trip.legs.forEach(function (l) {
      var dur = Math.max(500, Math.round(l.minutes * 60000 / speed));
      legs.push({ fromPlaceId: l.fromId, toPlaceId: l.toId, kind: l.kind, modeId: l.modeId, departureTime: t, arrivalTime: t + dur });
      t += dur;
    });
    if (plan) {
      plan.legs.forEach(function (l) {
        var dep = ctx.now + Math.round(TN.worldToMs(l.departMin - plan.startMin, ctx.timeMode, speed)), arr = Math.max(dep + 500, ctx.now + Math.round(TN.worldToMs(l.arriveMin - plan.startMin, ctx.timeMode, speed)));
        legs.push({ fromPlaceId: l.fromId, toPlaceId: l.toId, kind: l.mode === "flight" || l.mode === "charter" ? "flight" : l.mode === "rail" ? "rail" : "ground", modeId: l.mode, charter: !!l.charter, departureTime: dep, arrivalTime: arr });
        t = arr;
      });
    }
    var ms = Math.max(1000, t - ctx.now), instant = false;
    if (!legs.length) { ms = Math.max(1000, Math.round(global.AgentRoster.travelMs(from, to) / speed)); }
    // Already in that city: there is nothing to travel, so the agent is on scene right away (no phantom timer).
    if (!plan && from.id === to.id) { legs = []; ms = 0; instant = true; }
    a.status = "traveling";
    a.assignment = {
      caseId: c.id,
      fromPlaceId: from.id,
      toPlaceId: to.id,
      departureTime: ctx.now,
      arrivalTime: ctx.now + ms,
      arrived: false,
      legs: legs,
      timeMode: trip.mode,
      itinerary: plan ? TN.summary(plan) : null
    };
    return { ok: true, arrivalTime: a.assignment.arrivalTime, ms: ms, instant: instant, minutes: Math.round(ms / 60000), legs: legs, timeMode: trip.mode, chartersSpent: spent, itinerary: a.assignment.itinerary };
  }

  function releasePing(c, agentId, ctx) {
    var i = c.pings.indexOf(agentId);
    if (i !== -1) c.pings.splice(i, 1);
    if (!c.pings.length && c.holdSince != null) {
      c.holdSince = null;
      c.lastTickAt = ctx.now;   // the clock resumes from the moment orders were given
    }
  }

  function nextArrival(state, c, now) {
    var best = null;
    Object.keys(state.agents).forEach(function (id) {
      var a = state.agents[id];
      var asg = a.assignment;
      if (a.status === "traveling" && asg && asg.caseId === c.id && !asg.arrived && asg.arrivalTime <= now) {
        if (!best || asg.arrivalTime < best.assignment.arrivalTime) best = a;
      }
    });
    return best;
  }

  // Soft escalation: the suspect slips one stop further along the escape route; HQ gets a fresh,
  // helpful clue instead of the case dying.
  function softEscalate(c, ctx, events) {
    var rng = rngOf(ctx);
    var last = placeById(suspectPlaceId(c));
    var next = global.WorldFactbook.pickPlace({ excludeIds: c.route, region: rng() < 0.5 ? last.region : undefined, landmasses: c.scopeLands || undefined, allow: allowIn(c.regions) }, rng);
    if (!next) return;
    c.route.push(next.id);
    c.extensions += 1;
    buildStop(c, c.route.length - 1, ctx);

    var text = "Too late to stop it. The suspect slipped away and the trail now runs one stop further.";
    addBoard(c, ctx, { type: "hq", text: text });

    // fresh clue: more detail on the current lead if there is one, else a suspect detail
    var lead = c.lead != null ? c.stops[c.lead] : null;
    var fresh = null;
    if (lead && !lead.revealed) {
      var truth = placeById(lead.placeId);
      var facts = factsOf(ctx, truth);
      var have = lead.parts.map(function (p) { return p.key; });
      var more = Object.keys(CLUE_KINDS).filter(function (k) { return have.indexOf("code") === -1 && k !== "flag" && k !== "code" && k !== "money" && k !== "greeting" && have.indexOf(k) === -1 && clueValue(k, facts); });
      var k2 = pickOne(more, rng);
      if (k2) {
        var np = { key: k2, value: clueValue(k2, facts), text: CLUE_KINDS[k2].text(facts) };
        lead.parts.push(np);
        fresh = addBoard(c, ctx, { type: "trail", stopIdx: c.lead, text: "HQ intercept: someone who met the suspect also " + CLUE_KINDS[k2].text(facts) + "." });
      }
    }
    if (!fresh) {
      var key = uncoverTrait(c, ctx, false);
      if (key) { var hrep = makeReport(c, ctx, key, { confirmed: true, src: "cam" }); fresh = addBoard(c, ctx, { type: "suspect", traitKey: key, reportId: hrep.id, text: "HQ intercept: the suspect " + traitSay(key, hrep.clueText) + "." + provLine(hrep) }); }
    }
    events.push({ type: "escalated", caseId: c.id, text: "HQ intercept on \"" + c.title + "\": the suspect moved on, but a fresh clue came in." });
  }

  // Small reward from a lab game: one extra clue for the current case, never the answer itself.
  // Prefers one more detail about the current lead; falls back to a confirmed suspect trait. Returns the board entry or null.
  function bonusClue(c, ctx) {
    if (!c || c.status === "solved" || c.status === "failed") return null;
    var rng = ctx.rng || Math.random, lead = c.lead != null ? c.stops[c.lead] : null, fresh = null;
    if (lead && !lead.revealed) {
      var facts = factsOf(ctx, placeById(lead.placeId));
      var have = lead.parts.map(function (p) { return p.key; });
      var more = Object.keys(CLUE_KINDS).filter(function (k) { return have.indexOf("code") === -1 && k !== "flag" && k !== "code" && k !== "money" && k !== "greeting" && have.indexOf(k) === -1 && clueValue(k, facts); });
      var k2 = pickOne(more, rng);
      if (k2) {
        var np = { key: k2, value: clueValue(k2, facts), text: CLUE_KINDS[k2].text(facts) };
        lead.parts.push(np);
        fresh = addBoard(c, ctx, { type: "trail", stopIdx: c.lead, text: "Lab tip: someone who met the suspect also " + CLUE_KINDS[k2].text(facts) + "." });
      }
    }
    if (!fresh) {
      var key = uncoverTrait(c, ctx, false);
      if (key) { var rep = makeReport(c, ctx, key, { confirmed: true, src: "lab" }); fresh = addBoard(c, ctx, { type: "suspect", traitKey: key, reportId: rep.id, text: "Lab tip: the suspect " + traitSay(key, rep.clueText) + "." + provLine(rep) }); }
    }
    return fresh || null;
  }

  // Wave 18: Cipher Lab payoffs. A cracked message is a real lead for THIS case (a trait the player has not pinned yet, or the region the trail is heading to),
  // never a stock word. The word is the category squashed into one decodable token; the text is what goes on the board.
  var CIPHER_REGION = { Americas: "the Americas", Europe: "Europe", Africa: "Africa", Asia: "Asia", Oceania: "Oceania" };
  function cipherLeads(c, ctx) {
    if (!c || c.status === "solved" || c.status === "failed" || !c.suspect) return [];
    var nb = (c.notebook && c.notebook.traits) || {}, out = [], rng = (ctx && ctx.rng) || Math.random;
    TRAIT_KEYS.forEach(function (k) {
      var t = c.suspect.traits && c.suspect.traits[k]; if (!t || !t.category || nb[k]) return;
      var word = String(t.category).replace(/[^A-Za-z]/g, "").toUpperCase(); if (word.length < 4 || word.length > 14) return;
      out.push({ kind: "trait", key: k, word: word, text: "the suspect " + traitSay(k, t.clueText) + "." });
    });
    var lead = c.lead != null ? c.stops[c.lead] : null, pl = lead && !lead.revealed ? placeById(lead.placeId) : null;
    if (pl && CIPHER_REGION[pl.region]) out.push({ kind: "region", word: String(pl.region).toUpperCase(), text: "the trail is heading toward " + CIPHER_REGION[pl.region] + "." });
    return out.sort(function () { return rng() - 0.5; });
  }
  function deliverCipherLead(c, ctx, lead) {
    if (!c || !lead || c.status === "solved" || c.status === "failed") return null;
    if (lead.kind === "trait") { var rep = makeReport(c, ctx, lead.key, { confirmed: true, src: "lab" }); return addBoard(c, ctx, { type: "suspect", traitKey: lead.key, reportId: rep.id, text: "Cipher Lab: you cracked it! Word is " + lead.text }); }
    return addBoard(c, ctx, { type: "trail", stopIdx: c.lead, text: "Cipher Lab: you cracked it! Word is " + lead.text });
  }

  // Wave 18: does the board hold a clue that really points somewhere (a trail clue about the next stop)? Appearance reports ("curly hair") never do.
  function isTravelClue(b) { return !!(b && b.type === "trail" && !b.traitKey); }
  function hasTravelClue(c) {
    var cand = c && c.lead != null && c.stops ? c.stops[c.lead] : null;
    if (cand && cand.parts && cand.parts.length) return true;
    return (c && c.board || []).some(function (b) { return isTravelClue(b) && (b.stopIdx == null || b.stopIdx === c.lead); });
  }
  // Wave 18: Agent Profile stats (cities visited, arrests made, lab score). Lives on the save state; old saves are backfilled from what they already hold.
  function profileOf(state) {
    if (!state) return { cities: {}, arrests: 0, labScore: 0 };
    if (!state.profile) {
      var cities = {};
      (state.cases || []).forEach(function (c) { Object.keys(c.visited || {}).forEach(function (id) { if (c.visited[id]) cities[id] = 1; }); });
      state.profile = { cities: cities, arrests: (state.stats && state.stats.solved) || 0, labScore: 0 };
    }
    return state.profile;
  }
  // Wave 38: how many times Sofia has arrived in a city (older saves held 1 for 'been there'). Drives first-visit vs returning arrival lines; no stat bonus of any kind.
  function visitCount(state, placeId) { var n = state && placeId && profileOf(state).cities[placeId]; return typeof n === "number" ? n : 0; }
  function noteVisit(state, placeId) { if (state && placeId) { var cs = profileOf(state).cities; cs[placeId] = visitCount(state, placeId) + 1; } }
  function noteArrest(state) { if (state) profileOf(state).arrests += 1; }
  function noteLab(state, points) { points = Math.max(0, Math.round(Number(points) || 0)); if (state && points) profileOf(state).labScore += points; }
  function profileStats(state) { var p = profileOf(state); return { cities: Object.keys(p.cities).length, countries: (state.passport || []).length, arrests: p.arrests, labScore: p.labScore }; }

  function advanceClock(c, toTs, ctx, events) {
    var dt = Math.max(0, toTs - c.lastTickAt) * Math.max(1, Number(ctx.timeScale) || 1);
    c.lastTickAt = Math.max(c.lastTickAt, toTs);
    if (dt <= 0 || c.status === "solved") return;
    var crime = c.crime;
    if (crime.status !== "open" && crime.status !== "escalated") return;
    var before = crime.status;
    global.CrimeEngine.advanceCrime(crime, dt, rngOf(ctx));
    if (before === "open" && (crime.status === "escalated" || crime.status === "cold") && !ctx.noEscalate) softEscalate(c, ctx, events);
    if (crime.status === "cold" && c.status === "active") {
      c.status = "cold";
      addBoard(c, ctx, { type: "hq", text: "The trail has gone quiet, but the suspect is still out there. Keep going, no rush!" });
      events.push({ type: "cold", caseId: c.id, text: "\"" + c.title + "\" has gone quiet, but it is still open." });
    }
  }

  function processArrival(state, c, a, ctx, events) {
    var asg = a.assignment;
    var def = global.AgentRoster.byId(a.id);
    var place = placeById(asg.toPlaceId);
    var idx = c.route.indexOf(place.id);
    asg.arrived = true;
    a.stationPlaceId = place.id;

    if (idx === -1) {
      var rng = rngOf(ctx);
      a.status = "idle";
      a.assignment = null;
      c.wrongTrips += 1;
      addBoard(c, ctx, { type: "deadend", agentId: a.id, text: def.name + " reached " + place.city + " and " + pickOne(DEAD_END_LINES, rng) });
      events.push({ type: "deadend", caseId: c.id, agentId: a.id, placeId: place.id, text: def.name + " found nothing in " + place.city + "." });
      return;
    }

    a.status = "onScene";
    c.visited[place.id] = true;
    if (c.holdSince == null) c.holdSince = asg.arrivalTime;
    if (c.pings.indexOf(a.id) === -1) c.pings.push(a.id);
    addPing(state, { kind: "arrived", placeId: place.id, caseId: c.id, agentId: a.id, at: asg.arrivalTime });
    events.push({
      type: "arrived", caseId: c.id, agentId: a.id, placeId: place.id,
      text: def.name + " has arrived in " + place.city + " and is waiting for orders. The case clock is on hold."
    });
  }

  // ------------------------------------------------------------------ live map data

  // Where every agent is right now: stationed at a city, or somewhere along the current leg.
  function agentPositions(state, now) {
    var WF = global.WorldFactbook, AR = global.AgentRoster;
    return Object.keys(state.agents).map(function (id) {
      var a = state.agents[id];
      var def = AR.byId(id) || {};
      var base = { id: id, name: def.name || id, badge: def.badge || "", status: a.status };
      var home = WF.findPlace(a.stationPlaceId);
      var asg = a.assignment;
      if (a.status === "traveling" && asg && asg.legs && asg.legs.length) {
        for (var i = 0; i < asg.legs.length; i += 1) {
          var l = asg.legs[i];
          if (now <= l.arrivalTime || i === asg.legs.length - 1) {
            var fp = WF.findPlace(l.fromPlaceId), tp = WF.findPlace(l.toPlaceId);
            var span = Math.max(1, l.arrivalTime - l.departureTime);
            var f = Math.max(0, Math.min(1, (now - l.departureTime) / span));
            var pos = AR.interpolate(fp, tp, f), ahead = AR.interpolate(fp, tp, Math.min(1, f + 0.02));
            base.lat = pos.lat; base.lon = pos.lon; base.fromPlaceId = fp.id; base.toPlaceId = tp.id; base.kind = l.kind;
            base.heading = { lat: ahead.lat, lon: ahead.lon };
            base.legIndex = i; base.legCount = asg.legs.length;
            base.etaAt = asg.arrivalTime; base.etaMs = Math.max(0, asg.arrivalTime - now);
            base.finalPlaceId = asg.toPlaceId; base.caseId = asg.caseId;
            return base;
          }
        }
      }
      base.lat = home ? home.lat : 0; base.lon = home ? home.lon : 0; base.placeId = home && home.id;
      if (asg && asg.caseId) base.caseId = asg.caseId;
      return base;
    });
  }

  // Short-lived events for the map (pulsing pings). Kept in state so a reload still shows recent ones.
  function addPing(state, ping) {
    state.pings = state.pings || [];
    state.pings.push(Object.assign({ id: "p" + Date.now().toString(36) + state.pings.length, at: Date.now() }, ping));
    if (state.pings.length > 30) state.pings.splice(0, state.pings.length - 30);
  }

  // Bring everything up to ctx.now, in time order. Returns events for toasts / HQ voice.
  function tick(state, ctx) {
    var events = [];
    state.cases.forEach(function (c) {
      if (c.status === "solved") return;
      for (var guard = 0; guard < 60; guard += 1) {
        var arriving = nextArrival(state, c, ctx.now);
        if (c.holdSince != null) {
          if (!arriving) break;
          processArrival(state, c, arriving, ctx, events);
          continue;
        }
        advanceClock(c, arriving ? arriving.assignment.arrivalTime : ctx.now, ctx, events);
        if (!arriving) break;
        processArrival(state, c, arriving, ctx, events);
      }
    });

    // agents still heading to a case that has since been solved just finish their trip
    Object.keys(state.agents).forEach(function (id) {
      var a = state.agents[id];
      if (a.status !== "traveling" || !a.assignment) return;
      var c = getCase(state, a.assignment.caseId);
      if ((!c || c.status === "solved") && a.assignment.arrivalTime <= ctx.now) {
        a.stationPlaceId = a.assignment.toPlaceId;
        a.status = "idle";
        a.assignment = null;
      }
    });
    return events;
  }

  // Reading is never a cost: while the player is in the Factbook, a dossier or a brief, every running case clock stays parked at "now".
  // Call it each second while a reference sheet is open (before tick). Cases held for an on-scene agent are already paused. Returns how many clocks were parked.
  function pauseClock(state, now) {
    var n = 0;
    (state.cases || []).forEach(function (c) {
      if (c.status === "solved" || c.holdSince != null) return;
      if (now > c.lastTickAt) { c.lastTickAt = now; n += 1; }
    });
    return n;
  }

  // ------------------------------------------------------------------ on-scene orders and clues

  function giveOrders(state, ctx, req) {
    var c = getCase(state, req.caseId);
    var a = state.agents[req.agentId];
    var focus = global.AgentRoster.FOCUS[req.focus];
    if (!c || !a || !focus) return { ok: false, reason: "bad-request" };
    var only = req.only || null;
    var inTown = only && a.status === "idle" && c.route.indexOf(a.stationPlaceId) !== -1 && c.visited[a.stationPlaceId];
    if (!inTown && (a.status !== "onScene" || !a.assignment || a.assignment.caseId !== c.id)) return { ok: false, reason: "not-on-scene" };

    var rng = rngOf(ctx);
    var def = global.AgentRoster.byId(a.id);
    var place = placeById(a.stationPlaceId);
    var idx = c.route.indexOf(place.id);
    var isFinal = idx === finalIdx(c);
    var odds = RULES.focusOdds[focus.id];
    var entries = [];
    var lucky = false;

    c.progress = Math.max(c.progress, idx);
    c.contributors[a.id] = true;

    var longTrip = !!(a.assignment && (a.assignment.arrivalTime - a.assignment.departureTime) * (Number(ctx.timeScale) || 1) >= 60 * MIN_MS_CE);
    var wantTrail = !isFinal && (rng() < odds.trail || c.stuck[idx]);
    var wantSuspect = rng() < (isFinal ? Math.max(odds.suspect, 0.75) : odds.suspect);
    if (focus.id === "records" && !isFinal && !wantTrail && !wantSuspect) wantTrail = true; // never an empty report

    // Wave 13 alert pins: ctx.trail "hot" (arrived with the ring still running) = fresh clues and a direct next-city lead; "cold" = vaguer clues, an extra step, and no suspect to catch here.
    var trailQ = ctx && ctx.trail, coldVague = false;
    if (trailQ === "hot" && !isFinal) { wantTrail = true; wantSuspect = true; }
    if (only) { wantTrail = only === "trail" && !isFinal; wantSuspect = only === "suspect"; }
    if (trailQ === "cold" && !only) { c.coldPaid = c.coldPaid || {}; if (!c.coldPaid[idx]) { c.coldPaid[idx] = true; coldVague = true; wantTrail = false; wantSuspect = !isFinal; } else if (!isFinal) wantTrail = true; }   // Wave 38: the second Ask Around after a cold first one always finds the next lead, so a cold trail is never a dead end

    var luckyChance = global.AgentRoster.luckyBreakChance(a, def, focus.id);
    if (!only && rng() < luckyChance) {
      lucky = true;
      if (!isFinal && rng() < 0.5) {
        var nextStop = c.stops[idx + 1];
        nextStop.revealed = true;
        nextStop.delivered = true;
        nextStop.candidateIds = [nextStop.placeId];
        c.lead = idx + 1;
        wantTrail = false;
        entries.push(addBoard(c, ctx, {
          type: "lucky", special: true, agentId: a.id, stopIdx: idx + 1,
          text: "LUCKY BREAK! " + def.name + " found a ticket stub that says: next stop " + placeById(nextStop.placeId).city + "!"
        }));
      } else {
        var lkey = uncoverTrait(c, ctx, true);
        if (lkey) {
          wantSuspect = false;
          var lrep = makeReport(c, ctx, lkey, { confirmed: true, src: "witness" });
          entries.push(addBoard(c, ctx, {
            type: "lucky", special: true, agentId: a.id, traitKey: lkey, reportId: lrep.id,
            text: "LUCKY BREAK! " + def.name + " spotted the one detail that matters: the suspect " + traitSay(lkey, lrep.clueText) + "!" + provLine(lrep)
          }));
        } else {
          lucky = false;
        }
      }
    }

    if (wantTrail) {
      var stop = c.stops[idx + 1];
      stop.delivered = true;
      c.lead = idx + 1;
      c.stuck[idx] = false;
      if (trailQ === "hot" && !only) { stop.revealed = true; stop.candidateIds = [stop.placeId]; }
      entries.push(addBoard(c, ctx, { type: "trail", agentId: a.id, stopIdx: idx + 1, focus: focus.id, long: longTrip, say: { city: place.city, clue: clueSentence(stop) }, text: def.name + " reports from " + place.city + ": " + clueSentence(stop) }));
    } else if (!isFinal && !c.stuck[idx] && !(c.lead != null && c.lead > idx)) {
      c.stuck[idx] = true; // no trail clue yet: the next orders here are guaranteed to get one
    }

    if (wantSuspect) {
      var key = uncoverTrait(c, ctx, false);
      if (key) {
        {
          var rep = makeReport(c, ctx, key, coldVague ? { focus: focus.id, tag: "rumour" } : { focus: focus.id });
          entries.push(addBoard(c, ctx, { type: "suspect", agentId: a.id, traitKey: key, reportId: rep.id, focus: focus.id, long: longTrip, say: { city: place.city, clue: rep.clueText, detail: traitSay(key, rep.clueText), key: key, prov: fishyLine(rep) }, text: def.name + " asked around in " + place.city + ": the suspect " + traitSay(key, rep.clueText) + "." + provLine(rep) }));
        }
      }
    }

    if (isFinal && trailQ === "cold") {
      c.coldFinal = true;
      entries.push(addBoard(c, ctx, { type: "hq", agentId: a.id, say: { city: place.city, nothing: true }, text: def.name + " got to " + place.city + " too late: the suspect already moved on! HQ is checking for a new sighting." }));
    } else if (isFinal) {
      c.suspectLocated = true;
      entries.push(addBoard(c, ctx, { type: "located", agentId: a.id, say: { city: place.city }, text: def.name + " has a strong feeling the suspect is hiding right here in " + place.city + "!" }));
    } else if (!entries.length) {
      entries.push(addBoard(c, ctx, { type: "hq", agentId: a.id, say: { city: place.city, nothing: true }, text: def.name + " looked around " + place.city + " but nothing new yet. Try asking again." }));
    }

    var CC = global.ChiefCalls;
    if (CC) {
      if (entries.some(function (e) { return e.type === "trail"; })) CC.award(state, c, ctx, "firstTrail");
      if (entries.some(function (e) { return e.type === "lucky"; })) CC.award(state, c, ctx, "lucky");
      if (isFinal && !c.coldFinal) CC.award(state, c, ctx, "located");
    }
    if (a.assignment) a.assignment.arrived = true;
    a.status = "idle";       // free to move; still stationed at this city
    a.assignment = null;
    releasePing(c, a.id, ctx);

    if (trailQ === "hot" && !isFinal) { var te = entries.filter(function (e) { return e.type === "trail"; })[0]; if (te) { te.hot = true; te.text += " Hot trail! " + def.name + " heard the suspect is headed to " + placeById(c.stops[idx + 1].placeId).city + "!"; } }
    if (coldVague && !isFinal) entries.push(addBoard(c, ctx, { type: "hq", agentId: a.id, say: { city: place.city, nothing: true }, text: "The trail here has gone cold, so the clues are fuzzy. Ask around once more to find the next lead." }));
    return { ok: true, entries: entries, lucky: lucky, located: isFinal && !c.coldFinal, trail: trailQ || null };
  }

  // Guess Who? elimination, per case.
  function toggleRuledOut(c, placeId) {
    if (c.ruledOut[placeId]) delete c.ruledOut[placeId]; else c.ruledOut[placeId] = true;
    return !!c.ruledOut[placeId];
  }

  // Candidate cities for the case's current lead (or null when the next step is just the scene).
  function currentCandidates(c) {
    if (c.lead == null || c.lead <= c.progress) return null;
    var stop = c.stops[c.lead];
    return stop ? { stopIdx: c.lead, candidateIds: stop.candidateIds, parts: stop.parts, revealed: stop.revealed } : null;
  }

  global.CaseEngine = {
    retireFlags: retireFlags, threads: threads, threadKey: threadKey, dismissThread: dismissThread, fishyLine: fishyLine, CLUE_KINDS: CLUE_KINDS, CODE_TWINS: CODE_TWINS, clueValue: clueValue, clueFits: clueFits, moneyPlural: moneyPlural, THANKS: THANKS, traitSay: traitSay, provenance: provenance, provLine: provLine, chainKey: chainKey, chains: chains, dismissChain: dismissChain, tidy: tidy, regionName: regionName, joinAnd: joinAnd,
    SCOPES: SCOPES, STARTER_CREW: STARTER_CREW, WIDEN_AT: WIDEN_AT, scopeOf: scopeOf, setScope: setScope, setStarterScope: setStarterScope, widenScope: widenScope,
    firstPerson: firstPerson,
    bodyFor: function () { return tidy(bodyFor.apply(this, arguments)); },
    STORAGE_KEY: STORAGE_KEY,
    RULES: RULES,
    TRAIT_KEYS: TRAIT_KEYS,
    TRAIT_LABELS: TRAIT_LABELS,
    HOUR_MS: HOUR_MS,
    moneyPlural: moneyPlural, factsFromCountry: factsFromCountry,
    factSummary: factSummary,
    newState: newState,
    load: load,
    save: save,
    reset: reset,
    getCase: getCase,
    activeCases: activeCases,
    makeReport: makeReport,
    reportsFor: reportsFor,
    pinReport: pinReport,
    pinManual: pinManual,
    unpin: unpin,
    pinTruth: pinTruth,
    traitOptions: traitOptions, setTraitSchema: setTraitSchema,
    addComm: addComm,
    allComms: allComms,
    hqIncidents: hqIncidents,
    upsertHqMail: upsertHqMail,
    unreadCounts: unreadCounts,
    currentRouteIds: currentRouteIds,
    syncRoster: syncRoster,
    createCase: createCase,
    dispatchAgent: dispatchAgent,
    giveOrders: giveOrders,
    tick: tick,
    pauseClock: pauseClock,
    setPartnerLimit: setPartnerLimit,
    partnerIds: partnerIds,
    agentPositions: agentPositions,
    addPing: addPing,
    toggleRuledOut: toggleRuledOut,
    bonusClue: bonusClue, cipherLeads: cipherLeads, profileOf: profileOf, noteVisit: noteVisit, visitCount: visitCount, noteArrest: noteArrest, noteLab: noteLab, profileStats: profileStats, isTravelClue: isTravelClue, hasTravelClue: hasTravelClue, deliverCipherLead: deliverCipherLead,
    currentCandidates: currentCandidates,
    uncoverTrait: uncoverTrait,
    softEscalate: softEscalate,
    addBoard: addBoard,
    releasePing: releasePing,
    suspectPlaceId: suspectPlaceId,
    finalIdx: finalIdx,
    lightSuspect: lightSuspect
  };
})(typeof window !== "undefined" ? window : globalThis);
