// node tests/wave11.test.js (repo root): Wave 11 - Trail Heat gauge, reading never costs clock
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/trail-gauge.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const CE = CaseEngine, TG = TrailGauge; CE.setStarterScope(null);
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const T0 = 1_800_000_000_000, HR = 3600000, S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const mk = seed => { const ctx = { now: T0, rng: seeded(seed), rankLevel: 2, roster, facts, timeMode: "mission", timeScale: 1 }, st = CE.newState(ctx), c = CE.createCase(st, ctx, {}); return { ctx, st, c }; };

// ---- 1. gauge reads existing case state only
{
  const { c } = mk(3), g0 = TG.read(c, { now: T0 });
  ok(g0 && g0.level === "fresh" && g0.label === "Fresh" && g0.filled === TG.SEGMENTS && !g0.paused, "a new case starts Fresh with a full gauge");
  c.crime.remainingMs = c.crime.durationMs * 0.4; ok(TG.read(c, { now: c.lastTickAt }).level === "warm", "under half the window left reads Warm");
  c.crime.remainingMs = c.crime.durationMs * 0.05; const lo = TG.read(c, { now: c.lastTickAt }); ok(lo.filled === 1 && lo.level === "warm", "the gauge never shows empty while the case is live (min 1 segment)");
  c.crime.status = "escalated"; c.crime.remainingMs = c.crime.durationMs; ok(TG.read(c, { now: c.lastTickAt }).level === "warm", "a recovery window is Warm, not Fresh");
  c.status = "cold"; c.crime.status = "cold"; const q = TG.read(c, { now: T0 }); ok(q.level === "quiet" && q.label === "Quiet" && q.filled === 0 && /still open/.test(q.note), "cold reads Quiet and says the case is still open (no game over)");
  c.status = "solved"; ok(TG.read(c, {}) === null, "a solved case has no gauge");
}
// ---- 2. gauge projects elapsed time but freezes while paused
{
  const { c } = mk(5); c.lastTickAt = T0;
  const run = TG.read(c, { now: T0 + 2 * HR, speed: 1 }), frozen = TG.read(c, { now: T0 + 2 * HR, speed: 1, reading: true });
  ok(run.msLeft < c.crime.remainingMs && frozen.msLeft === c.crime.remainingMs, "time left shrinks while running and holds while reading");
  ok(frozen.paused && frozen.pauseReason === "reading" && !run.paused, "reading shows PAUSED");
  c.holdSince = T0; const held = TG.read(c, { now: T0 + 2 * HR }); ok(held.paused && held.pauseReason === "orders", "an agent waiting for orders also pauses it");
}
// ---- 3. pauseClock: reading never costs clock, and travel still lands
{
  const { ctx, st, c } = mk(7), rem0 = c.crime.remainingMs;
  let now = T0;
  for (let i = 0; i < 90; i++) { now += 60000; CE.pauseClock(st, now); CE.tick(st, Object.assign({}, ctx, { now })); }   // 90 minutes of reading
  ok(c.crime.remainingMs === rem0, "90 minutes in the Factbook cost the case clock nothing");
  const before = c.crime.remainingMs; now += 3 * HR; CE.tick(st, Object.assign({}, ctx, { now }));
  ok(c.crime.remainingMs < before, "the clock runs again once the reference sheet closes");
  ok(CE.pauseClock(st, now - 10 * HR) === 0, "pausing never moves a clock backwards");
  c.holdSince = now; ok(CE.pauseClock(st, now + HR) === 0, "a case already held for an agent is left alone");
}
console.log("wave11 OK - " + n + " checks");
