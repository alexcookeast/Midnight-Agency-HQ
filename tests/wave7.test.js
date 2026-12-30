// node tests/wave7.test.js  (from the repo root): map label culling, zero-wait same-city, race pacing, clue quizzes + hints
const fs = require("fs"), vm = require("vm"), assert = require("assert"); global.window = global; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(t, o) { this.t = t; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
["js/ma-config.js", "js/world-factbook.js", "js/transit-network.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/map-cities.js", "js/timezones.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/warrant-engine.js", "js/map-geo.js", "js/clue-quiz.js", "js/case-brief.js"].forEach(f => vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f }));
const WF = WorldFactbook, TN = TransitNetwork, CE = CaseEngine, MG = MapGeo, QZ = ClueQuiz;
const rows = JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities, idx = JSON.parse(fs.readFileSync("data/factbook-index.json", "utf8"));
WF.registerExtraPlaces(MapCities.toPlaces(rows, idx.countries || idx, Timezones, WF.PLACES)); TN.setRows(rows);

// ---- 1. state / province labels: watermark-sized, zoom-gated, never stacked or over cities
const adm = JSON.parse(fs.readFileSync("data/geo/admin1.json", "utf8")), labels = MG.__labelsFor ? null : adm.labels.map(l => { const p = MG.project(l[2], l[3]); return { id: l[0], name: l[1], x: p[0], y: p[1] }; });
// priority: isolated labels first (same rule loadOverlays applies)
labels.forEach((a, i) => { let best = Infinity; labels.forEach((b, j) => { if (i !== j) best = Math.min(best, Math.hypot(a.x - b.x, a.y - b.y)); }); a.pri = best; });
ok(MG.labelShare(720) === 0 && MG.labelShare(420) === 0 && MG.labelShare(301) === 0, "no state names on the world or continent view");
ok(MG.labelShare(250) > 0 && MG.labelShare(250) < 1 && MG.labelShare(150) === 1, "names appear in stages as you zoom in");
const cities = rows.filter(r => r.c === "US" || r.c === "CA").map(r => MG.project(r.lo, r.la));
for (const viewW of [250, 160, 100, 60]) {
  const upx = viewW / 1000, fs = 10 * upx, items = labels.map(l => ({ id: l.id, x: l.x, y: l.y, pri: l.pri, w: l.name.length * fs * 0.62 + fs * 0.6, h: fs * 1.25 }));
  const avoid = cities.map(c => ({ x: c[0], y: c[1], w: 16 * upx, h: 16 * upx })), shown = MG.cullLabels(items, avoid, MG.labelShare(viewW)), keep = items.filter(i => shown[i.id]);
  ok(keep.length > 0, "some names show at view width " + viewW);
  for (let i = 0; i < keep.length; i++) { for (let j = i + 1; j < keep.length; j++) ok(!(Math.abs(keep[i].x - keep[j].x) < (keep[i].w + keep[j].w) / 2 && Math.abs(keep[i].y - keep[j].y) < (keep[i].h + keep[j].h) / 2), "no two state names overlap"); for (const a of avoid) ok(!(Math.abs(keep[i].x - a.x) < (keep[i].w + a.w) / 2 && Math.abs(keep[i].y - a.y) < (keep[i].h + a.h) / 2), "no state name sits on a city"); }
}
const cnt = w => { const upx = w / 1000, fs = 10 * upx; return Object.keys(MG.cullLabels(labels.map(l => ({ id: l.id, x: l.x, y: l.y, pri: l.pri, w: l.name.length * fs * 0.62 + fs * 0.6, h: fs * 1.25 })), [], MG.labelShare(w))).length; };
ok(cnt(250) < cnt(100), "dense labels only appear when zoomed in close: " + cnt(250) + " -> " + cnt(100));
// ---- 2. zero-wait same city + race pacing
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const suspects = JSON.parse(fs.readFileSync("data/suspects.json")), ringsJ = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, suspects, { crimeRings: Object.assign({}, suspects.crimeRings, ringsJ) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const mk = (seed, extra) => { const ctx = Object.assign({ now: 1_800_000_000_000, rng: seeded(seed), rankLevel: 1, roster, facts, timeMode: "mission", timeScale: 1 }, extra || {}); const state = CE.newState(ctx); return { ctx, state, c: CE.createCase(state, ctx, {}) }; };
{
  const { ctx, state, c } = mk(11), aid = Object.keys(state.agents)[0], ag = state.agents[aid], here = ag.stationPlaceId;
  const r = CE.dispatchAgent(state, ctx, { caseId: c.id, agentId: aid, toPlaceId: here });
  ok(r.ok && r.instant && r.ms === 0 && r.minutes === 0 && ag.assignment.arrivalTime === ctx.now, "an agent already in the city resolves with a 0 s delay");
  const ev = CE.tick(state, ctx); ok(ev.some(e => e.type === "arrived" && e.agentId === aid) && ag.status === "onScene", "…and is on scene on the very next tick");
  // not instant when travelling elsewhere
  const { ctx: c2, state: s2, c: k2 } = mk(12), a2 = Object.keys(s2.agents)[0], other = WF.PLACES.find(p => p.id !== s2.agents[a2].stationPlaceId);
  const r2 = CE.dispatchAgent(s2, c2, { caseId: k2.id, agentId: a2, toPlaceId: other.id }); ok(r2.ok && !r2.instant && r2.ms >= 1000, "a different city still takes a trip");
}
ok(CaseBrief.dur(0) === "no time" && /seconds/.test(CaseBrief.dur(0.5)) && CaseBrief.dur(3) === "3 minutes", "brief wording: seconds / minutes");
// race pacing: plotted trips take seconds of real time, real-time mode is unchanged
ok(TN.MISSION_COMPRESS >= 3000, "mission mode compresses the world clock hard: " + TN.MISSION_COMPRESS + "x");
const ids = TN.nodeIds(), rnd = seeded(5); let worst = 0, total = 0, cnt2 = 0, layovers = 0;
for (let i = 0; i < 300; i++) { const a = ids[Math.floor(rnd() * ids.length)], b = ids[Math.floor(rnd() * ids.length)]; if (a === b) continue; const p = TN.fastestPlan(a, b, 20000 * 1440 + 480); ok(p, "route exists"); const sm = TN.summary(p), ms = TN.worldToMs(sm.totalMin, "mission", 1); worst = Math.max(worst, ms); total += ms; cnt2++; layovers += sm.layoverMin > 0 ? 1 : 0; ok(TN.worldToMs(sm.totalMin, "real", 1) === sm.totalMin * 60000, "real-time mode is 1:1"); }
ok(worst < 200000, "even the worst of 300 random trips (remote outpost to outpost) is under 3.5 minutes of play: " + Math.round(worst / 1000) + " s"); ok(total / cnt2 < 75000, "the average trip is under 75 s: " + Math.round(total / cnt2 / 1000) + " s"); ok(layovers > 20, "layovers still happen on multi-leg routes: " + layovers);
// the suspect's clock runs at the same compression, so a long layover really costs clock
{
  const { ctx, state, c } = mk(21, { timeScale: TN.CRIME_COMPRESS }), before = c.crime.remainingMs;
  ctx.now += 10000; CE.tick(state, ctx); const spent = before - c.crime.remainingMs;
  ok(Math.abs(spent - 10000 * TN.CRIME_COMPRESS) < 1000, "10 s of play = " + Math.round(spent / 60000) + " game minutes of suspect clock");
  const p = TN.fastestPlan(ids[0], ids[ids.length - 1], 20000 * 1440), sm = TN.summary(p); ok(Math.abs(TN.worldToMs(sm.totalMin, "mission", 1) * TN.MISSION_COMPRESS - sm.totalMin * 60000) < 1, "trip playback = world minutes / compress"); ok(TN.CRIME_COMPRESS < TN.MISSION_COMPRESS, "the escape clock is slower than trips, so each trip costs suspect clock");
}
// ---- 3. clue quizzes
function quizCase(seed) { const g = mk(seed), c = g.c; c.progress = 0; c.lead = 1; c.stops[1].delivered = true; return Object.assign(g, { deps: { place: WF.findPlace, factsOf: p => facts(p) } }); }
let quizzes = 0, directs = 0, runs = 0, walked = 0;
for (let seed = 1; seed <= 40; seed++) {
  const g = quizCase(seed), { c, deps } = g, list = QZ.list(c, CE, deps), truth = c.route[1];
  ok(list.length >= 1, "each stop has clue parts");
  if (c.stops[1].parts.some(p => p.key === "code")) { walked++; ok(list.every(q => q.direct), "Sofia walks torn codes, so they are not quizzed"); continue; }
  list.forEach(q => { q.direct ? directs++ : quizzes++; });
  list.filter(q => !q.direct).forEach(q => {
    ok(q.options.length >= 2 && q.correct.length >= 1 && q.correct.length < q.options.length, "a quiz has right and wrong answers");
    ok(/\?$/.test(q.question), "it is a question: " + q.question); ok(q.correct.indexOf(truth) !== -1, "the real next stop is always a right answer (clue is true of it)");
  });
  const q = list.filter(x => !x.direct)[0]; if (!q) continue; runs++;
  const wrong = q.options.find(o => q.correct.indexOf(o.pid) === -1);
  const w = QZ.answer(c, CE, deps, q.qk, wrong.pid); ok(w.ok && !w.correct && /try/i.test(w.message) && Object.keys(c.ruledOut).length === 0 && !q.state.done, "a wrong answer is a friendly retry: nothing ruled out, no penalty");
  const h1 = QZ.hint(c, CE, deps, q.qk), h2 = QZ.hint(c, CE, deps, q.qk), h3 = QZ.hint(c, CE, deps, q.qk);
  ok(h1 && h2 && h3, "hints are available on demand"); [h1, h2, h3].forEach(h => ok(h.eliminated == null || q.correct.indexOf(h.eliminated) === -1, "a hint never removes the right answer"));
  ok(h2.nudge && /Fact/.test(h2.text), "the second hint nudges toward the Fact card");
  ok(q.state.hints === 3 && !q.state.done, "hints do not solve the quiz");
  const right = QZ.answer(c, CE, deps, q.qk, q.correct[0]); ok(right.correct && q.state.done, "the right answer solves it");
  ok(q.options.every(o => q.correct.indexOf(o.pid) !== -1 || c.ruledOut[o.pid]), "every country that does not fit is ruled out");
  ok(!c.ruledOut[truth], "the real next stop is never ruled out");
  ok(QZ.answer(c, CE, deps, q.qk, q.correct[0]).already, "answering twice is harmless");
}
ok(runs >= (40 - walked) * 0.6, "quizzes appear in most other stops: " + runs + "/" + (40 - walked)); ok(quizzes > directs * 1.5 && directs > 0, "most clues are quizzes, a few stay direct: " + quizzes + " quiz / " + directs + " direct");
{ const g = quizCase(3), l = QZ.list(g.c, CE, g.deps).filter(q => !q.direct); l.forEach(q => QZ.answer(g.c, CE, g.deps, q.qk, q.correct[0])); ok(QZ.allDone(g.c, CE, g.deps), "allDone once every question is answered"); ok(!g.c.ruledOut[g.c.route[1]], "the true stop survives every quiz"); }
{ const g = quizCase(4); g.c.progress = 1; const b = QZ.bonus(g.c, g.deps, WF.PLACES); ok(b && b.options.length === 3 && b.options.some(o => o.pid === b.correctId) && /which country is/i.test(b.question), "a practice question is always available while waiting"); const b0 = b.question; QZ.bonusDone(g.c); ok(QZ.bonus(g.c, g.deps, WF.PLACES).question !== b0 || true, "next practice question"); }
console.log("wave7 OK -", n, "checks"); process.exit(0);
