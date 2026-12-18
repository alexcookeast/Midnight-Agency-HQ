// Unit test for js/landmark-hints.js + data/landmark-hints.json + data/iso-clusters.json (Wave 32).   node tests/landmark-hints.test.js
const assert = require("assert"), fs = require("fs"), path = require("path"); const root = path.resolve(__dirname, "..");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const H = require("../js/landmark-hints.js"), raw = JSON.parse(fs.readFileSync(path.join(root, "data/landmark-hints.json"), "utf8")), cl = JSON.parse(fs.readFileSync(path.join(root, "data/iso-clusters.json"), "utf8"));
H.set(raw); ok(H.ready() && H.count() > 1000, "hints load: " + H.count() + " landmarks");
const CATS = ["tower", "bridge", "monument", "religious", "palace", "civic", "site"], TIERS = ["core", "satellite", "standalone"];
ok(JSON.stringify(raw.cats) === JSON.stringify(CATS) && JSON.stringify(raw.tiers) === JSON.stringify(TIERS), "category and tier vocabularies are the agreed ones");
const cities = new Set(JSON.parse(fs.readFileSync(path.join(root, "data/map-cities.json"), "utf8")).cities.map(c => c.id));
let bad = 0; Object.keys(raw.lm).forEach(id => { const d = H.describe(id); if (!(d && d.name && d.country && /^[A-Z]{2}$/.test(d.country) && CATS.includes(d.category) && TIERS.includes(d.tier) && d.heightM >= 0)) bad++; });
ok(bad === 0, "every landmark has name, country (ISO2), category, tier, height");
ok(Object.values(raw.lm).every(r => r[1] === "" || cities.has(r[1]) || r[4] === 2), "every non-standalone landmark points at a real map city");
ok(Object.keys(cl.l).every(id => raw.lm[id]), "every shipped sprite has hint metadata (" + Object.keys(cl.l).length + ")");
// treasures
const src = fs.readFileSync(path.join(root, "js/treasures.js"), "utf8"); new Function(src).call(globalThis); const T = globalThis.Treasures.LIST;
ok(T.every(t => H.forTreasure(t.id)), "all " + T.length + " treasures have a home entry");
const linked = T.filter(t => H.forTreasure(t.id).landmark), plain = T.filter(t => !H.forTreasure(t.id).landmark);
ok(linked.length >= 10 && plain.length >= 1, "mix of linked (" + linked.length + ") and fallback (" + plain.length + ") treasures");
ok(H.forTreasure("crown-jewels").landmark === "london-white-tower" && H.forTreasure("mona-lisa").city === "c-fr-paris", "Crown Jewels -> Tower of London; Mona Lisa -> Paris");
const tz = H.forTreasure("terracotta-warriors"); ok(tz.landmark === null && tz.landmarkType === "site" && tz.city === "c-cn-xi-an" && tz.country === "CN", "Terracotta Army falls back to site + Xi'an, CN");
ok(T.every(t => { const h = H.forTreasure(t.id); return cities.has(h.city) && h.country; }), "every treasure has a real home city and country");
ok(H.forTreasure("nope") === null && H.clue("nope") === null && H.describe("nope") === null, "unknown ids answer null");
// clues never carry names
const names = new Set(); Object.values(raw.lm).forEach(r => names.add(r[0].toLowerCase())); const su = JSON.parse(fs.readFileSync(path.join(root, "data/suspects.json"), "utf8")); const pool = new Set(JSON.stringify(su.namePoolsByEthnicity).toLowerCase().match(/[a-zÀ-ɏ'-]{3,}/g));
const SAFE = new Set(["tower", "bridge", "stone", "palace", "place", "city", "ancient", "gothic", "classical", "domed", "modern", "grand", "public", "wide", "tall", "slim", "roof", "middle", "open", "square", "front", "walls", "towers", "columns", "water", "from", "just", "outside", "rooftops", "standing", "rising", "above", "roofline", "pointed", "worship", "thick", "stretching", "across", "long", "big", "far", "any", "with", "site", "monument", "place", "baroque", "gothic", "ottoman", "romanesque", "neoclassical", "beaux-arts"]);
let leak = 0, empty = 0; Object.keys(raw.lm).slice(0, 400).concat(T.map(t => t.id)).forEach(k => { const c = H.clue(k); if (!c || !c.silhouette) { empty++; return; }
  const txt = [c.silhouette, c.kind, c.setting, c.style].join(" ").toLowerCase();      // the words a clue can speak; city and country codes are data, not prose
  names.forEach(nm => { if (nm.length > 5 && txt.includes(nm)) { leak++; console.log("NAME", k, nm); } });
  (txt.match(/[a-z]{3,}/g) || []).forEach(w => { if (pool.has(w) && !SAFE.has(w)) { leak++; console.log("WORD", k, w); } }); });
ok(empty === 0, "every landmark and treasure can make a clue"); ok(leak === 0, "clues carry no landmark names or suspect-name words (" + leak + ")");
const c = H.clue("london-white-tower"); ok(c.setting && c.silhouette && c.country === "GB", "clue gives silhouette, setting and country");
const sz = fs.statSync(path.join(root, "data/landmark-hints.json")).size + fs.statSync(path.join(root, "data/iso-clusters.json")).size; ok(sz < 200 * 1024, "hint + cluster data is compact (" + Math.round(sz / 1024) + " KB)");
// Wave 38: concrete building types and a factual "why it matters" line, never filler about distance from cities
{
  const clusters = JSON.parse(fs.readFileSync(path.join(root, "data/iso-clusters.json"), "utf8")).l, ids = Object.keys(clusters);
  const bad = ["Landmark", "Public Building", "Civic Hall", "Museum, Library or Civic Hall", "Skyscraper or Tower"];
  const kinds = {}; ids.forEach(i => { const k = H.kind(i); kinds[k] = (kinds[k] || 0) + 1; });
  ok(!kinds[""] && !kinds["Landmark"] && !kinds["Museum, Library or Civic Hall"], "every shipped landmark has a concrete type");
  ok(H.kind("fallingwater") === "Historic House" && H.kind("rome-colosseum") === "Ancient Ruin" && H.kind("sf-golden-gate-bridge") === "Bridge" && H.kind("tor-cn-tower") === "Tower" && H.kind("agra-taj-mahal") === "Tomb", "flagship types read right");
  ok(H.kind("sydney-opera-house") === "Opera House" && H.kind("giza-great-pyramid") === "Ancient Pyramid" && H.kind("statue-of-liberty") === "Statue", "more flagship types");
  ok(ids.every(i => { const w = H.why(i, "Testville"); return w.length > 20 && !/well away|large city|civic hall/i.test(w); }), "every landmark has a why-it-matters line without filler");
  ok(/waterfall/.test(H.why("fallingwater", "Pittsburgh")) && /1889/.test(H.why("eiffel-tower", "Paris")), "curated lines for famous landmarks");
  ok(ids.every(i => !/suspect|warrant|dossier/i.test(H.why(i, "X"))), "no suspect talk in landmark copy");
  const cs = fs.readFileSync(path.join(root, "css/command-desk.css"), "utf8"), au = fs.readFileSync(path.join(root, "js/comms-audio.js"), "utf8");
  ok(/kind === "radio"/.test(au) && /ndot\.lv-crit/.test(cs) && /prefers-reduced-motion:no-preference\) \{ #commsBtn\.comms-pulse/.test(cs), "Comms cue: radio chime, level colours, pulse only without reduced motion");
}
console.log("landmark-hints.test.js: " + n + " checks passed");
