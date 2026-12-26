// node tests/wave18c.test.js (repo root): Wave 18 P2-B - agent profile stats, Chief wrap-up call, trait scroller cycling, suspect-file wiring
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/players.js", "js/dialogue-template.js", "js/dialogue-data.js", "js/minigame-slots.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/cipher-lab.js", "js/clue-quiz.js", "js/alert-pins.js", "js/counter-attack.js", "js/local-geo.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const CE = CaseEngine, AP = AlertPins; CE.setStarterScope(null);
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const T0 = 1_800_000_000_000, S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const mk = (seed, extra) => { const ctx = Object.assign({ now: T0, rng: seeded(seed), rankLevel: 5, roster, facts, timeMode: "mission", timeScale: 1, counterOdds: 1 }, extra), st = CE.newState(ctx), c = CE.createCase(st, ctx, {}); return { ctx, st, c }; };
const CN = CrumpledNotes, CA = CounterAttack;
const fs2 = require("fs"), desk = fs2.readFileSync("js/command-desk.js", "utf8");
// ---- 1. profile stats
{
  const { ctx, st, c } = mk(31);
  const p0 = CE.profileStats(st); ok(p0.cities === 0 && p0.arrests === 0 && p0.labScore === 0, "a fresh save starts at zero");
  CE.noteVisit(st, "tokyo"); CE.noteVisit(st, "tokyo"); CE.noteVisit(st, "osaka"); ok(CE.profileStats(st).cities === 2, "cities are counted once each");
  CE.noteArrest(st); CE.noteArrest(st); ok(CE.profileStats(st).arrests === 2, "arrests count up");
  CE.noteLab(st, 7); CE.noteLab(st, 3.4); CE.noteLab(st, -5); CE.noteLab(st, "x"); ok(CE.profileStats(st).labScore === 10, "lab score adds whole non-negative points");
  const old = { passport: [{ iso2: "JP" }, { iso2: "FR" }], stats: { solved: 4 }, cases: [{ visited: { tokyo: true, paris: true, rome: false } }] };
  const s2 = CE.profileStats(old); ok(s2.cities === 2 && s2.arrests === 4 && s2.countries === 2 && s2.labScore === 0, "an old save is backfilled from its cases, solved count and passport");
  ok(JSON.parse(JSON.stringify(st)).profile.cities.tokyo === 2, "profile survives a save/load round trip (Wave 38: it now counts visits)");
  ok(CE.visitCount(st, "tokyo") === 2 && CE.visitCount(st, "osaka") === 1 && CE.visitCount(st, "paris") === 0 && CE.visitCount(null, "x") === 0, "Wave 38: visit counts per city, 0 before the first arrival");
}
// ---- 2. the Chief's wrap-up call can be found and carries the debrief
{
  const { ctx, st, c } = mk(32), sum = { rankBefore: "Recruit", rankAfter: "Junior Analyst", falseArrests: 0, wrongTrips: 0, agents: [], unlockedAgents: [] };
  const m = ChiefCalls.wrapUp(st, c, ctx, sum, 1);
  ok(m && m.channel === "call" && m.from.id === "chief" && /^chief-wrap-/.test(m.boardId) && /Promotion approved/.test(m.body) && /first case solved/.test(m.body), "the wrap-up is one Chief call with the debrief: " + m.body);
  ok(/wrapCallFor/.test(desk) && /holdWrapCall\(caseId\)/.test(desk) && /chiefCallPopup\(c\)/.test(desk), "the desk shows it as a popup after the report and suppresses the ring");
}
// ---- 3. the trait scroller cycles through the lineup's real options and back to '?'
{
  const { c } = mk(33), k = "hairColor", opts = CE.traitOptions(c, k);
  ok(opts.length >= 2, "the lineup offers several hair colours: " + opts.length);
  const nb = () => (c.notebook && c.notebook.traits) || {};
  ok(!nb()[k], "nothing is pre-selected");
  const n = opts.length + 1; let idx = -1, seen = [];
  const step = d => { const cur = (((idx + 1 + d) % n) + n) % n; if (cur === 0) CE.unpin(c, k); else CE.pinManual(c, k, opts[cur - 1].category); idx = cur - 1; return cur; };
  for (let i = 0; i < n; i++) { step(1); seen.push(nb()[k] ? nb()[k].category : "?"); }
  ok(seen[n - 1] === "?" && new Set(seen.slice(0, n - 1)).size === opts.length, "turning forward visits every option then returns to '?': " + seen.join(","));
  step(1); const first = nb()[k].category; step(-1); ok(!nb()[k], "turning back from the first option clears it"); step(-1); ok(nb()[k] && nb()[k].category === opts[opts.length - 1].category, "and wraps to the last");
  ok(c.lineup.length >= 2, "the lineup is real");
}
// ---- 4. wiring
ok(/class: "tscroll/.test(desk) && /ts-prev/.test(desk) && /ts-next/.test(desk) && !/openSuspectFile\(c, m\.id\)[\s\S]{0,0}view\.selected = m\.id; render\(\);/.test(desk), "scrollers exist and the lineup row opens a file");
ok(/id: "suspectFile"/.test(desk) && /#suspectFile, #chiefCall, #profileSheet/.test(desk), "the file, Chief call and profile are 'reading' popups that pause the clocks");
ok(/pfCities/.test(desk) && /pfArrests/.test(desk) && /pfLab/.test(desk), "the profile shows cities visited, arrests made and lab score");
console.log("wave18c.test.js: " + n + " assertions passed");
