/* Landmark hints (Wave 32): a compact, name-free layer for the natural clue pass.
 * Data: data/landmark-hints.json  { cats, tiers, styles, cues, setting, lm: {id: [name, cityId, iso2, catIdx, tierIdx, heightM, styleIdx]}, treasures: {tid: {lm, city, co, cat}} }
 * describe(id)      -> { id, name, city, country, category, tier, heightM, style }   (name is for the Factbook / reveal screens, never for a clue)
 * forTreasure(tid)  -> { landmark: id|null, landmarkType, city, country, name }       falls back to type + home city when the landmark is not in the roster
 * clue(idOrTid)     -> { silhouette, kind, setting, style, heightM, city, country }   NO names: Sofia and witnesses build sentences from these
 * Never contains a suspect name. Works in Node (tests) and the browser (offline: the file ships in data/). */
(function (g) {
  "use strict";
  var raw = null, promise = null;
  function set(r) { raw = r; return api; }
  function load() {
    if (raw) return Promise.resolve(true);
    if (promise) return promise;
    if (typeof fetch !== "function") return Promise.resolve(false);
    promise = fetch("./data/landmark-hints.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) raw = j; return !!j; }).catch(function () { return false; });
    return promise;
  }
  function ready() { return !!raw; }
  // a country's landmarks for the Factbook: the ones with their own "why" line first, then the main city ones
  function list(iso2) {
    if (!raw) return [];
    var why = raw.why || {};
    return Object.keys(raw.lm).filter(function (id) { return raw.lm[id][2] === iso2; }).sort(function (a, b) {
      return (why[b] ? 1 : 0) - (why[a] ? 1 : 0) || raw.lm[a][4] - raw.lm[b][4] || raw.lm[a][0].localeCompare(raw.lm[b][0]);
    });
  }
  function describe(id) {
    var r = raw && raw.lm[id]; if (!r) return null;
    return { id: id, name: r[0], city: r[1], country: r[2], category: raw.cats[r[3]], tier: raw.tiers[r[4]], heightM: r[5], style: raw.styles[r[6]] || "" };
  }
  // Wave 38: a tight building type from the name (first match wins), falling back to a plain word per category. Never a vague "museum, library or civic hall".
  var KINDS = [
    [/opera house|\bopera\b/i, "Opera House"], [/parliament|capitol|statehouse|state house|legislative|congress|beehive/i, "Government Building"],
    [/maracan|narodowy|stadium|stadio|estadio|estádio|\barena\b|cricket ground|bombonera|anfield|old trafford|croke park|mestalla|signal iduna|allianz|olympic stadium|bird's nest/i, "Stadium"],
    [/colosseum|amphitheat|roman theatre|stonehenge|el castillo|pyramid of the sun|acropolis|ad deir|al-khazneh|qasr al-farid|atomic bomb dome/i, "Ancient Ruin"],
    [/pyramid of|great pyramid/i, "Ancient Pyramid"], [/madrasa/i, "Madrasa"], [/mosque|masjid|al-haram|hagia sophia/i, "Mosque"], [/dome of the rock|shrine/i, "Shrine"],
    [/cathedral|catedral|notre-dame de paris|sagrada|mosque–cathedral/i, "Cathedral"], [/basilica|basílica/i, "Basilica"], [/abbey/i, "Abbey"],
    [/frauenkirche|kirche|christuskirche|hallgrims|église|church|bete giyorgis|notre-dame de la garde/i, "Church"],
    [/wat |angkor|borobudur|pagoda|kinkaku|temple|shwedagon/i, "Temple"], [/taj mahal|mausoleum|tomb/i, "Tomb"],
    [/castle|château|chateau|schloss|neuschwanstein|alhambra|himeji|white tower/i, "Castle"], [/fortress|citadel|fort\b|castillo|castel |masmak|narikala|armoury/i, "Fortress"],
    [/palace|qasr|doge/i, "Palace"], [/museum|gallery|guggenheim|louvre|museu|glass/i, "Museum"], [/library|bibliotheca/i, "Library"],
    [/statue|christ the redeemer|mother armenia|virgen|monument to/i, "Statue"], [/arc de|arch of|gate|siegestor|arch\b/i, "Arch or Gate"], [/fountain|fontaine/i, "Fountain"],
    [/memorial|war memorial|shrine of remembrance|genocide|punchbowl|natatorium/i, "Memorial"], [/monument|obelisk|column|atomium|friedensengel|cascade/i, "Monument"],
    [/casino/i, "Casino"], [/conservatory/i, "Conservatory"], [/convention/i, "Convention Centre"],
    [/bridge|viaduct|pont |gate bridge/i, "Bridge"], [/city hall|town hall|rathaus/i, "City Hall"], [/liberty bell/i, "Historic Site"], [/tower|toren|torre |spire|turm|\btour\b/i, "Tower"]
  ];
  var CAT_KIND = { tower: "Skyscraper", bridge: "Bridge", monument: "Monument", religious: "Place of Worship", palace: "Castle or Palace", civic: "Public Building", site: "Historic Site", wonder: "Natural Wonder" };
  function kindFor(name, cat) {
    name = String(name || ""); if (cat === "bridge") return "Bridge";
    if (/fallingwater|pittock|mansion|bishop's palace/i.test(name)) return "Historic House";
    for (var i = 0; i < KINDS.length; i++) if (KINDS[i][0].test(name)) return KINDS[i][1];
    return CAT_KIND[cat] || "Landmark";
  }
  function kind(id) { var d = describe(id); return d ? kindFor(d.name, d.category) : ""; }
  var PLURAL_NOTE = { "Tower": "tower", "Skyscraper": "skyscraper", "Stadium": "sports venue", "Cathedral": "cathedral", "Basilica": "basilica", "Abbey": "abbey", "Church": "church", "Mosque": "mosque", "Shrine": "shrine", "Temple": "temple", "Fountain": "fountain", "Casino": "casino", "Conservatory": "conservatory", "Convention Centre": "convention centre", "Madrasa": "centre of learning", "Castle": "castle", "Fortress": "fortress", "Palace": "palace", "Museum": "museum", "Library": "library", "Government Building": "government building", "Bridge": "bridge", "Statue": "statue", "Monument": "monument", "Memorial": "memorial", "Arch or Gate": "arch", "Tomb": "tomb", "Historic House": "historic house", "Ancient Ruin": "ancient site", "Ancient Pyramid": "ancient pyramid", "Opera House": "performing-arts venue" };
  // One factual "why it matters" sentence: a curated one for the best-known landmarks, otherwise a plain one built from what the data really knows.
  function why(id, cityName) {
    var d = describe(id); if (!d) return "";
    if (raw.why && raw.why[id]) return raw.why[id];
    var k = kindFor(d.name, d.category), noun = PLURAL_NOTE[k] || k.toLowerCase(), where = cityName || "", a = /^[aeiou]/i.test(noun) ? "an " : "a ";
    var bits = d.style ? d.style + " " : "";
    if (k === "Tower" || k === "Skyscraper") return "A " + (d.heightM >= 150 ? "very tall " : "") + noun + (where ? " that shapes the skyline of " + where : "") + (d.heightM ? ", about " + d.heightM + " m high." : ".");
    return a.charAt(0).toUpperCase() + a.slice(1) + bits + noun + (where ? " and one of the best-known landmarks of " + where + "." : " and a well-known landmark of its region.");
  }
  function forTreasure(tid) {
    var t = raw && raw.treasures[tid]; if (!t) return null;
    var d = t.lm ? describe(t.lm) : null;                                      // a link to a landmark outside the shipped roster falls through to the type + city
    return { landmark: d ? d.id : null, landmarkType: raw.cats[t.cat], city: t.city, country: t.co, name: d ? d.name : null };
  }
  function clue(key) {
    if (!raw) return null;
    var d = describe(key), cat, city, co, tier = "", style = "", h = 0;
    if (d) { cat = d.category; city = d.city; co = d.country; tier = d.tier; style = d.style; h = d.heightM; }
    else { var t = forTreasure(key); if (!t) return null; cat = t.landmarkType; city = t.city; co = t.country; if (t.landmark) { var l = describe(t.landmark); tier = l.tier; style = l.style; h = l.heightM; } }
    var cue = raw.cues[cat] || {};
    return { silhouette: cue.sil || "", kind: cue.kind || "", setting: tier ? raw.setting[tier] : "", style: style, heightM: h, city: city, country: co };
  }
  function count() { return raw ? Object.keys(raw.lm).length : 0; }
  var api = { list: list, kind: kind, kindFor: kindFor, why: why, set: set, load: load, ready: ready, describe: describe, forTreasure: forTreasure, clue: clue, count: count };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.LandmarkHints = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
