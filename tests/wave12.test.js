// node tests/wave12.test.js (repo root): Wave 12 - counter-attacks (scramble + decoy), forgiving rules, clock fairness
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/minigame-slots.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/cipher-lab.js", "js/clue-quiz.js", "js/counter-attack.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const CE = CaseEngine, CA = CounterAttack, CL = CipherLab.core; CE.setStarterScope(null);
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const T0 = 1_800_000_000_000, S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const mk = (seed, extra) => { const ctx = Object.assign({ now: T0, rng: seeded(seed), rankLevel: 5, roster, facts, timeMode: "mission", timeScale: 1, counterOdds: 1 }, extra), st = CE.newState(ctx), c = CE.createCase(st, ctx, {}); c.progress = 1; while (c.board.length < CA.MIN_BOARD) c.board.push({ type: "hq", text: "filler " + c.board.length }); return { ctx, st, c }; };
const deps = { place: WorldFactbook.findPlace, factsOf: p => facts(p), pool: WorldFactbook.PLACES };

// ---- 1. when it may happen
{
  const { ctx, c } = mk(1);
  ok(!CA.isOpen(c) && CA.allowed(c, "orders"), "a mid-case stop with a few clues may get a counter-attack");
  c.board.length = 1; ok(!CA.allowed(c, "orders"), "not before the player has a few clues");
  while (c.board.length < CA.MIN_BOARD) c.board.push({ type: "hq", text: "x" });
  c.progress = c.route.length - 1; ok(!CA.allowed(c, "orders") && !CA.allowed(c, "transit"), "never on the final stop (that is for the arrest)");
  c.progress = 1; c.status = "solved"; ok(!CA.allowed(c, "orders"), "never on a solved case"); c.status = "active";
  ok(CA.oddsFor({}, "orders") === CA.ODDS.orders && CA.oddsFor({ counterOdds: 0 }, "transit") === 0 && CA.oddsFor({ counterOdds: 1 }, "transit") === 1 && CA.oddsFor({ counterOdds: { orders: 0.5 } }, "transit") === 0, "odds default, off, always, and per-trigger overrides");
  ok(CA.roll(c, Object.assign({}, ctx, { counterOdds: 0 }), "orders") === null && !c.counter, "odds 0 means never");
  ok(CA.roll(c, Object.assign({}, ctx, { rng: () => 0.99, counterOdds: undefined }), "orders") === null, "a high dice roll at default odds does nothing");
}
// ---- 2. opening one: scramble and decoy, alternating, one at a time, one per stop, capped
{
  const { ctx, c } = mk(2);
  const a = CA.roll(c, ctx, "orders", deps); ok(a && a.status === "open" && CA.isOpen(c) && c.counter === a, "a counter-attack opens on the case");
  ok(CA.roll(c, ctx, "transit", deps) === null, "never two at once");
  const kinds = [a.kind]; CA.skip(c); ok(CA.roll(c, ctx, "orders", deps) === null, "only one per stop");
  c.progress = 2; const b = CA.roll(c, ctx, "transit", deps); kinds.push(b.kind); CA.skip(c);
  c.progress = 3; const d = CA.roll(c, ctx, "orders", deps); kinds.push(d.kind); CA.skip(c);
  ok(kinds[0] !== kinds[1] && kinds[1] !== kinds[2], "the kinds alternate so it never feels repetitive: " + kinds.join(","));
  c.progress = 4; ok(CA.roll(c, ctx, "orders", deps) === null && c.counterLog.length === CA.MAX_PER_CASE, "at most " + CA.MAX_PER_CASE + " a case");
}
// ---- 3. scramble: one cipher round, shift NOT told (small shift, short word), hint, wrong costs nothing, solve pays out
{
  let found = null; for (let sd = 1; sd < 40 && !found; sd++) { const m = mk(sd); const k = CA.roll(m.c, m.ctx, "orders", deps); if (k && k.kind === "scramble") found = { m, k }; }
  ok(found, "a scramble can be rolled"); const { m, k } = found, c = m.c, r = k.round;
  ok(r.mode === "caesar-hidden" && r.shift >= 1 && r.shift <= 5 && /^[A-Z]{4,5}$/.test(r.plain) && r.cipher !== r.plain && CL.decodeWith(r, 0, false) === r.cipher, "scramble is one Caesar round: 4-5 letter word, shift 1-5");
  ok(!/shift/i.test(CA.lines("Sofia", "scramble").intro) && !/\d/.test(CA.lines("Sofia", "scramble").intro), "Sofia's line does not give the shift away");
  ok(!/shift|\d/i.test(CA.hint(c).text) && c.counter.hints === 1, "the hint never says the shift");
  for (let sd = 1; sd <= 60; sd++) { const q = CL.makeSimple(() => ((sd * 9301 + 49297) % 233280) / 233280 + 0.0001 * sd % 1, []); if (!(q.shift >= 1 && q.shift <= 5 && /^[A-Z]{4,5}$/.test(q.plain))) throw new Error("bad simple round " + JSON.stringify(q)); } ok(true, "60 random rounds all stay 4-5 letters with a shift of 1-5");
  const miss = CA.checkScramble(c, (r.shift + 1) % 26, false); ok(miss.ok && !miss.correct && /Keep turning/.test(miss.message) && c.counter.tries === 1 && c.counter.status === "open", "a wrong dial is a friendly miss, nothing lost");
  const rem = c.crime.remainingMs, lt = c.lastTickAt, trust0 = MidnightAgencyConfig.read().player.trust, bd = c.board.length;
  ok(CA.checkScramble(c, r.shift, false).correct, "the right dial is correct");
  const res = CA.solve(c, m.ctx); ok(res.ok && c.counter.status === "solved" && c.counterLog.length === 1, "solving closes it and logs it");
  ok(res.entry ? c.board.length === bd + 1 && /Lab tip/.test(res.entry.text) : /great job/.test(res.text), "solving gives a bonus clue on the board (or a cheerful note if none is left)");
  ok(MidnightAgencyConfig.read().player.trust >= trust0, "solving earns trust (never loses it)");
  ok(c.crime.remainingMs === rem && c.lastTickAt === lt, "a counter-attack never touches the case clock");
  ok(!CA.solve(c, m.ctx).ok && !CA.skip(c).ok, "a closed counter-attack cannot be solved twice");
}
// ---- 4. decoy: a fake-tip check built on the clue quiz; hints remove wrong answers; skip is free
{
  let found = null; for (let sd = 1; sd < 60 && !found; sd++) { const m = mk(sd); const k = CA.roll(m.c, m.ctx, "transit", deps); if (k && k.kind === "decoy") found = { m, k }; else if (k) CA.skip(m.c); }
  if (!found) { const m = mk(77); m.c.counterLog = [{ kind: "scramble", stopIdx: 0 }]; const k = CA.roll(m.c, m.ctx, "transit", deps); found = { m, k }; }
  const { m, k } = found, c = m.c, r = k.round;
  ok(k.kind === "decoy" && r.options.length >= 2 && r.options.some(o => o.pid === r.correctId) && !/^Quick quiz/.test(r.question), "a decoy is a clean question with the right answer among the options: " + r.question);
  const wrongId = r.options.filter(o => o.pid !== r.correctId)[0].pid;
  const w = CA.answerDecoy(c, wrongId); ok(w.ok && !w.correct && c.counter.tries === 1 && c.counter.status === "open", "a wrong answer is a friendly try-again");
  const h1 = CA.hint(c); ok(h1.eliminated && h1.eliminated !== r.correctId && r.elim.length === 1, "a hint removes a wrong answer, never the right one");
  for (let i = 0; i < 6; i++) CA.hint(c); ok(r.elim.indexOf(r.correctId) === -1, "hints never remove the right answer, however many are used");
  ok(CA.answerDecoy(c, r.correctId).correct, "the right answer is correct");
  const skipC = mk(3).c; skipC.counterLog = [{ kind: "decoy", stopIdx: 0 }]; const sk = CA.roll(skipC, { now: T0, rng: seeded(3), rankLevel: 2, roster, facts, counterOdds: 1 }, "orders", deps);
  ok(CA.skip(skipC).ok && skipC.counter.status === "skipped" && skipC.counter.reward === null && skipC.counterLog.length === 2, "the skip logic still works (kept for the cipher-load fallback): no clue, no penalty");
}
// ---- 5. saves
{
  const { ctx, c } = mk(9); CA.roll(c, ctx, "orders", deps);
  const copy = JSON.parse(JSON.stringify(c)); ok(CA.isOpen(copy) && CA.solve(copy, ctx).ok, "an open counter-attack survives a save / reload and can still be solved");
  const old = mk(10).c; delete old.counter; delete old.counterLog; ok(!CA.isOpen(old) && CA.allowed(old, "orders"), "an older save with no counter fields works unchanged");
  ok(Object.keys(MinigameSlots.SLOTS).indexOf("cipher") !== -1 && MinigameSlots.has("cipher"), "the existing 'cipher' slot is registered for the counter-attack to use");
  ok(CA.lines("Sofia", "scramble").intro.indexOf("Sofia") === 0 && CA.lines("Sofia", "decoy").win.indexOf("Sofia") === 0, "the partner introduces and reacts in her own name");
}
console.log("wave12 OK - " + n + " checks");
