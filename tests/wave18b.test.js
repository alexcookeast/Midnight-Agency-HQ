// node tests/wave18b.test.js (repo root): Wave 18 P2-A - crumpled note coherence, cipher payoffs, counter-attack relevance, coast + travel clue logic
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/minigame-slots.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/cipher-lab.js", "js/clue-quiz.js", "js/alert-pins.js", "js/counter-attack.js", "js/local-geo.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const CE = CaseEngine, AP = AlertPins; CE.setStarterScope(null);
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const T0 = 1_800_000_000_000, S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const mk = (seed, extra) => { const ctx = Object.assign({ now: T0, rng: seeded(seed), rankLevel: 5, roster, facts, timeMode: "mission", timeScale: 1, counterOdds: 1 }, extra), st = CE.newState(ctx), c = CE.createCase(st, ctx, {}); return { ctx, st, c }; };
const CN = CrumpledNotes, CA = CounterAttack;
// ---- 1. crumpled notes always read as a coherent note
const clues = ["Footsteps were heard near the old bridge.", "The building log says it happened long after closing time, in the dark hours.", "A crumpled timetable with one late-night train circled was found beside the tracks.", "Someone saw a person with a red umbrella.", "Nothing was smashed or broken—whoever opened it knew a gentle trick."];
ok(CN.KINDS.every(k => !/ticket|receipt/.test(k)), "no ticket or receipt notes (they cannot make sense for an arbitrary clue word)");
const places = WorldFactbook.PLACES.flatMap(p => [p.city, p.country]).map(x => x.toLowerCase());
for (let i = 0; i < 800; i++) {
  const note = CN.generate("n" + i, clues[i % clues.length]), p = CN.plain(note), low = p.toLowerCase();
  ok(!/QTY|TOTAL|ADMIT|THANK|SEAT|GATE|\d+\.\d/.test(p), "no receipt/ticket tokens: " + p);
  ok(note.keys.length >= 1 && note.keys.every(k => clues[i % clues.length].toLowerCase().includes(k.toLowerCase())), "keys come from the clue");
  ok(note.lines.some(l => l.some(w => w.key && !w.smudged)) && note.lines.every(l => l.every(w => !(w.key && w.smudged))), "a key word is always readable");
  ok(/(noted:|remember:|overheard:|saw:)/.test(low) || /\d:\d\d [ap]m/.test(low), "keys are framed as something noted: " + p);
  ok(!places.some(x => low.includes(x)), "no place names");
}
ok(CN.FLAVOUR.every(f => !/\d/.test(f)), "margin scraps carry no numbers");
// ---- 2. cipher leads and counter-attacks belong to the case
{
  const { ctx, c } = mk(21);
  ok(!CipherLab.core.WORDS.includes("CLUE") && !CipherLab.core.WORDS.includes("AGENT"), "the stock words CLUE/AGENT are gone from the Lab");
  c.progress = 0; c.lead = 1;
  const leads = CE.cipherLeads(c, ctx); ok(leads.length >= 3, "a case has several real leads: " + leads.length);
  ok(leads.every(l => /^[A-Z]{4,14}$/.test(l.word) && l.text), "each is one decodable word plus a sentence");
  const names = c.suspect.displayName.toLowerCase().split(/\s+/).concat([(c.suspect.nickname || "").toLowerCase()]).filter(x => x.length > 2);
  ok(leads.every(l => names.every(nm => !l.word.toLowerCase().includes(nm) && !l.text.toLowerCase().includes(nm))), "zero name spoilers in leads");
  const tl = leads.find(l => l.kind === "trait"); ok(tl && tl.word === String(c.suspect.traits[tl.key].category).replace(/[^A-Za-z]/g, "").toUpperCase(), "a trait lead is the suspect's real trait");
  const r = CipherLab.core.makeRound(2, seeded(1), [], [tl]); ok(r.plain === tl.word && r.lead === tl && r.cipher !== r.plain, "a lead round decodes to the lead word, not a generic one");
  const before = c.board.length, e = CE.deliverCipherLead(c, ctx, tl);
  ok(e && c.board.length === before + 1 && /Cipher Lab/.test(e.text) && e.traitKey === tl.key, "cracking it puts the lead on the board as a trait report");
  const again = CE.cipherLeads(c, ctx); ok(again.every(l => l.kind !== "trait" || l.word.length > 0) && again.length <= leads.length, "leads never grow after delivery");
  // counter-attack: scramble word and decoy question come from the run in progress
  const mex = WorldFactbook.PLACES.find(p => p.id === "mexico-city"), deps = { place: id => WorldFactbook.PLACES.find(p => p.id === id), pool: WorldFactbook.PLACES, focusPlaceId: "mexico-city", factsOf: p => facts(p) };
  ok(CA.caseWords(c, deps).includes("MEXICO"), "the scramble word is the country of the run");
  const sr = CipherLab.core.makeSimple(seeded(3), [], CA.caseWords(c, deps)); ok(sr.plain === "MEXICO", "makeSimple prefers case words");
  ok(CipherLab.core.makeSimple(seeded(3), []).plain.length >= 3, "and still works without any");
  const q = ClueQuiz.bonus(c, deps, WorldFactbook.PLACES); ok(q && /Mexico City/.test(q.question) && q.options.some(o => o.label === "Mexico") && q.correctId === "mexico-city", "the decoy question is about Mexico City, not a random old city: " + q.question);
  const q2 = ClueQuiz.bonus(c, { place: deps.place, factsOf: deps.factsOf }, WorldFactbook.PLACES); ok(q2 && !/headed for/.test(q2.question), "without a run in progress it falls back to the old question");
  // rolling a counter with deps honours the focus place
  c.progress = 1; c.board.push({ id: "x1", type: "trail", text: "a" }, { id: "x2", type: "trail", text: "b" }, { id: "x3", type: "trail", text: "c" });
  let hit = null; for (let sd = 1; sd < 60 && !hit; sd++) { const c2 = JSON.parse(JSON.stringify(c)); c2.counter = null; c2.counterLog = []; const k = CA.roll(c2, Object.assign({}, ctx, { rng: seeded(sd), counterOdds: 1 }), "transit", deps); if (k) hit = k; }
  ok(hit && ((hit.kind === "scramble" && hit.round.plain === "MEXICO") || (hit.kind === "decoy" && /Mexico City/.test(hit.round.question))), "a rolled counter-attack is about the Mexico City run: " + (hit && (hit.round.plain || hit.round.question)));
}
// ---- 3. coast wording + travel clues
{
  const LG = LocalGeo, kansas = { id: "kc", city: "Kansas City", country: "United States", iso2: "US", lat: 39, lon: -94 };
  LG.set({ v: 1, g: { kc: ["i", null], tk: ["c", null] } });
  const f = { geography: "coastal" };
  ok(/inland/.test(LG.coastLine(kansas, f)) && !/somewhere/.test(LG.coastLine(kansas, f)), "an inland target never hears a bare 'ocean coastline'");
  ok(LG.coastLine({ id: "tk", city: "Tokyo" }, f) === "The country has an ocean coastline", "a coastal city keeps the plain line");
  ok(LG.coastLine(kansas, { geography: "landlocked" }) === "Landlocked country - no ocean coast" && LG.coastLine(kansas, { geography: "island" }) === "An island nation", "landlocked and island wording is unchanged");
  ok(!LG.rows(kansas, f).national.some(r => /somewhere/.test(r[1])), "the city panel never says 'somewhere' either");
  const gtext = (place) => { const s = { geography: "coastal" }; return CE.factSummary(s, place).find(r => r.label === "Country coast").text; };
  ok(/inland/.test(gtext(kansas)) && gtext({ id: "tk", city: "Tokyo", country: "Japan" }) === "The country has an ocean coastline", "the Fact card follows the city's own coast");
  const { c } = mk(5);
  c.progress = 0; c.lead = 1; c.stops[1].parts = []; c.board = c.board.filter(b => b.type !== "trail");
  ok(CE.hasTravelClue(c) === false, "no travel clue on file with only appearance reports");
  c.board.push({ id: "t1", type: "suspect", traitKey: "hairStyle", text: "curly hair" }); ok(!CE.hasTravelClue(c) && !CE.isTravelClue(c.board[c.board.length - 1]), "a curly-hair report is not a travel clue");
  c.stops[1].parts = [{ key: "currency", value: "JPY", text: "paid with yen" }]; ok(CE.hasTravelClue(c), "a trail clue about the next stop is");
}
console.log("wave18b.test.js: " + n + " assertions passed");
