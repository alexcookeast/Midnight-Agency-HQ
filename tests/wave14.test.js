// node tests/wave13.test.js (repo root): Wave 14 - candidate pin sets, decoys, anti-repetition, layered clues, profile clues
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/minigame-slots.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/cipher-lab.js", "js/clue-quiz.js", "js/alert-pins.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const CE = CaseEngine, AP = AlertPins; CE.setStarterScope(null);
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const T0 = 1_800_000_000_000, S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const mk = (seed, extra) => { const ctx = Object.assign({ now: T0, rng: seeded(seed), rankLevel: 5, roster, facts, timeMode: "mission", timeScale: 1, counterOdds: 1 }, extra), st = CE.newState(ctx), c = CE.createCase(st, ctx, {}); return { ctx, st, c }; };
// ---- 1. candidate set: one true destination plus decoys, hidden then revealed
{
  const { c } = mk(11); c.progress = 0; c.lead = 1; const truth = c.route[1], P = WorldFactbook.PLACES;
  for (let sd = 1; sd <= 40; sd++) {
    const d = AP.pickDecoys({ trueId: truth, nearIds: c.stops[1].candidateIds.filter(i => i !== truth), routeIds: c.route, recentIds: [], pool: P, total: 3 + (sd % 2), rng: seeded(sd) });
    const ids = d.map(x => x.id);
    ok(d.length >= 2 && d.length <= 3 && ids.indexOf(truth) < 0 && new Set(ids).size === ids.length && ids.every(i => c.route.indexOf(i) < 0), "decoys are 2-3 distinct cities, never the truth or the route");
  }
  const decoys = AP.pickDecoys({ trueId: truth, nearIds: [], routeIds: c.route, recentIds: [], pool: P, total: 4, rng: seeded(5) });
  const set = AP.spawnSet(c, { trueId: truth, decoys }, T0, { durationMs: 100000, hidden: true });
  ok(set.length === decoys.length + 1 && AP.hasSet(c) && AP.hiddenSet(c) && AP.view(c).length === 0, "a standard set is spawned hidden: the map shows nothing yet");
  AP.tick(c, T0 + 40000, false); ok(AP.reveal(c) && AP.view(c).length === set.length && AP.view(c).every(v => Math.abs(v.frac - 0.6) < 1e-9), "revealed pins are already partway through the ring (0.60 left)");
  ok(AP.spawnSet(c, { trueId: truth, decoys }, T0 + 1) === null, "the same set is never spawned twice");
  const dp = decoys[0].id, before = set[0].elapsedMs; const r = AP.checkDecoy(c, dp);
  ok(r && r.decoy && !AP.view(c).some(v => v.placeId === dp) && set[0].elapsedMs > before && c.status === "active", "a decoy check costs a little ring and removes that pin; the case carries on");
  ok(AP.checkDecoy(c, truth) === null, "the true destination is never treated as a decoy");
  const t = AP.arrive(c, truth, T0 + 50000); ok(t.hot === true && AP.activeAll(c).length === 0, "arriving at the truth counts and retires the whole set");
  const rk = mk(12).c; rk.progress = 0; rk.lead = 1; AP.spawnSet(rk, { trueId: rk.route[1], decoys }, T0, { durationMs: 1000 });
  ok(AP.view(rk).length === decoys.length + 1, "a rookie set is visible at once");
}
// ---- 2. anti-repetition: the true destination avoids recent cities
{
  // the unit-test world only has ~21 cities, so compare against the same seeds with no recents list
  const run = useRecents => { let hits = 0, total = 0; const recent = []; for (let sd = 1; sd <= 60; sd++) { const rec = recent.slice(-8), c = mk(100 + sd, useRecents ? { recentPlaceIds: rec } : {}).c; c.route.slice(1).forEach(id => { if (rec.indexOf(id) >= 0) hits++; total++; }); c.route.forEach(id => recent.push(id)); } return hits / total; };
  const withR = run(true), without = run(false);
  ok(withR < without * 0.75, "a recents list steers routes away from recent cities (" + withR.toFixed(2) + " vs " + without.toFixed(2) + ")");
  const regs = new Set(); for (let sd = 1; sd <= 40; sd++) { const c = mk(300 + sd).c; regs.add(WorldFactbook.PLACES.find(p => p.id === c.route[c.route.length - 1]).region); }
  ok(regs.size >= 4, "final destinations come from many regions (" + regs.size + ")");
}
// ---- 3. layered clues and no raw seconds
{
  const kinds = new Set(); let all = [];
  for (let sd = 1; sd <= 25; sd++) { const { c, st } = mk(500 + sd); Object.keys(c.stops).forEach(i => { const s = c.stops[i]; if (!s || !s.parts) return; (s.parts || []).forEach(p => { all.push(p.text || ""); kinds.add(p.kind || p.key); }); }); }
  ok(kinds.size >= 4, "clues use several layered kinds: " + [...kinds].join(","));
  ok(!all.some(t => /crossword|in pen\b/i.test(t)), "no hyper-specific throwaway clues");
  ok(!all.some(t => /\b\d+\s*(s|sec|seconds)\b|~\d+s/i.test(t)), "clue text carries no raw second counts");
}
// ---- 4. profile clues map to Dossier fields, never names
{
  const U = SuspectGeneratorUtils; let bad = 0, silly = 0;
  for (let sd = 1; sd <= 150; sd++) { const s = U.createFreshSuspect(roster, { rng: seeded(700 + sd), tier: 1 }), f = U.createIdentityClueFragment(s, seeded(sd)).toLowerCase();
    [s.firstName, s.lastName, s.nickName].filter(x => x && x.length > 2).forEach(nm => { if (new RegExp('\\b' + String(nm).toLowerCase().replace(/[^a-z]/g, '') + '\\b').test(f)) bad++; });
    if (/crossword|pigeon|peppermint|octopus|astronomy/.test(f)) silly++; }
  ok(bad === 0 && silly === 0, "150 profile clues: no names, no throwaway quirks (" + bad + "," + silly + ")");
  const s = U.createFreshSuspect(roster, { rng: seeded(9), tier: 1 }); let hit = 0; for (let sd = 1; sd <= 60; sd++) { const f = U.createIdentityClueFragment(s, seeded(sd)); const bits = [s.appearance.hairColor, s.appearance.hairStyle, s.appearance.eyeColor, s.appearance.facialHair, s.appearance.build, s.appearance.height, s.appearance.complexion, s.appearance.mark].map(x => x && x.clueText).filter(Boolean); if (bits.some(b => f.indexOf(b) >= 0) || /carrying|wearing/.test(f)) hit++; }
  ok(hit === 60, "every profile clue repeats a filterable Dossier trait, outfit or gear");
}
console.log("wave14 OK - " + n + " checks");
