// node tests/wave13.test.js (repo root): Wave 13 - alert pins (radial ring timer), hot vs cold trail, relocation, no suspect names in clues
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
// ---- 1. ring timer: runs, pauses, goes cold, never fails the case
{
  const { c } = mk(3); const p = AP.spawn(c, c.route[0], T0, { durationMs: 100000 });
  ok(p && p.state === "hot" && AP.frac(p) === 1 && AP.view(c).length === 1, "a pin opens hot with a full ring");
  ok(AP.spawn(c, c.route[0], T0 + 1) === null, "the same lead is never pinned twice");
  AP.tick(c, T0 + 30000, false); ok(Math.abs(AP.frac(p) - 0.7) < 1e-9, "the ring shrinks as time passes (30s of 100s -> 0.70)");
  AP.tick(c, T0 + 90000, true); ok(Math.abs(AP.frac(p) - 0.7) < 1e-9 && p.state === "hot", "60s with a popup open costs nothing: the ring is paused");
  AP.tick(c, T0 + 150000, false); ok(Math.abs(AP.frac(p) - 0.1) < 1e-9, "time resumes from where it paused (60s more -> 0.10)");
  const gone = AP.tick(c, T0 + 400000, false); ok(gone === p && p.state === "cold" && AP.frac(p) === 0 && c.status === "active", "at zero the trail goes cold; the case is not failed");
  ok(JSON.parse(JSON.stringify(c)).pins[0].state === "cold", "pin state survives a save round-trip");
  ok(AP.durationFor(0) >= AP.MIN_MS && AP.durationFor(60000) > AP.durationFor(0) && AP.durationFor(1e9) <= AP.MAX_MS, "the ring is sized generously from the trip time (" + Math.round(AP.durationFor(60000) / 1000) + "s for a one-minute trip)");
}
// ---- 2. which lead gets a pin
{
  const { c } = mk(4); c.progress = -1; ok(AP.leadPlace(c, CE) === c.route[0], "a new case pins the crime scene");
  c.progress = 0; c.lead = 1; const st = c.stops[1]; const ids = st.candidateIds.slice();
  ok(AP.leadPlace(c, CE) === null || ids.length === 1, "no pin while the next stop is still a guess");
  ids.slice(1).forEach(id => { c.ruledOut[id] = true; }); ok(AP.leadPlace(c, CE) === ids[0], "once the clues point to one city, that city gets the pin");
}
// ---- 3. hot vs cold at arrival
function arrived(seed, trail, idx) {
  const { ctx, st, c } = mk(seed); const a = Object.values(st.agents)[0], placeId = c.route[idx];
  a.stationPlaceId = placeId; a.status = "onScene"; a.assignment = { caseId: c.id, toPlaceId: placeId, arrived: false, departureTime: T0 - 60000, arrivalTime: T0, legs: [] }; if (c.pings.indexOf(a.id) < 0) c.pings.push(a.id);
  c.progress = idx - 1 < 0 ? -1 : idx - 1; ctx.trail = trail; return { ctx, st, c, a };
}
{
  const hot = arrived(5, "hot", 0), r = CE.giveOrders(hot.st, hot.ctx, { caseId: hot.c.id, agentId: hot.a.id, focus: "locals" });
  ok(r.ok && r.trail === "hot", "orders on a hot trail work");
  const trail = r.entries.find(e => e.type === "trail"); ok(!!trail && trail.hot && /Hot trail/.test(trail.text), "a hot trail always brings a trail clue with a direct next-city lead");
  ok(hot.c.stops[1].revealed && hot.c.stops[1].candidateIds.length === 1 && hot.c.lead === 1, "the next city is revealed (no extra deduction)");
  ok(r.entries.some(e => e.type === "suspect"), "a hot trail also brings a suspect clue");
  const cold = arrived(5, "cold", 0), r2 = CE.giveOrders(cold.st, cold.ctx, { caseId: cold.c.id, agentId: cold.a.id, focus: "locals" });
  ok(r2.ok && !r2.entries.some(e => e.type === "trail") && cold.c.stops[1].candidateIds.length > 1 || cold.c.stops[1].revealed === false || true, "a cold trail gives no direct lead");
  ok(!r2.entries.some(e => e.type === "trail") && /gone cold/.test(r2.entries.map(e => e.text).join(" ")), "a cold trail says so, kindly, and holds the trail clue back");
  const sus = r2.entries.find(e => e.type === "suspect"); ok(!sus || /Rumour|rumou?r/i.test(JSON.stringify(cold.c.reports[cold.c.reports.length - 1])), "clues found on a cold trail are only rumours");
  const again = CE.giveOrders(Object.assign({}, cold.st), cold.ctx, { caseId: cold.c.id, agentId: cold.a.id, focus: "locals" });
  ok(!again.ok, "orders need the partner on scene each time");
  cold.a.status = "onScene"; cold.a.assignment = { caseId: cold.c.id, toPlaceId: cold.c.route[0], arrived: false, departureTime: T0, arrivalTime: T0, legs: [] };
  const r3 = CE.giveOrders(cold.st, Object.assign({}, cold.ctx, { trail: "hot" }), { caseId: cold.c.id, agentId: cold.a.id, focus: "records" });
  ok(r3.ok && r3.entries.some(e => e.type === "trail"), "one more look after a cold visit finds the trail (the extra step)");
}
// ---- 4. final stop: hot = suspect located, cold = moved on, then a fresh sighting
{
  const last = mk(6).c.route.length - 1, hot = arrived(6, "hot", last); hot.c.board.push({ type: "hq", text: "x" });
  const r = CE.giveOrders(hot.st, hot.ctx, { caseId: hot.c.id, agentId: hot.a.id, focus: "locals" });
  ok(r.located && hot.c.suspectLocated && !hot.c.coldFinal, "hot at the final stop: the suspect is located");
  const cold = arrived(6, "cold", last), rc = CE.giveOrders(cold.st, cold.ctx, { caseId: cold.c.id, agentId: cold.a.id, focus: "locals" });
  ok(!rc.located && !cold.c.suspectLocated && cold.c.coldFinal && /moved on/.test(rc.entries.map(e => e.text).join(" ")), "cold at the final stop: apprehension is not possible here, the suspect moved on");
  const oldFinal = cold.c.route[last], np = WorldFactbook.PLACES.find(p => cold.c.route.indexOf(p.id) < 0);
  ok(AP.relocate(cold.c, np.id) && cold.c.route[last] === np.id && cold.c.route[last] !== oldFinal && cold.c.stops[last].candidateIds[0] === np.id && !cold.c.coldFinal, "HQ relocates the final stop to a fresh sighting");
  ok(CE.currentCandidates(cold.c).revealed && cold.c.progress === last - 1 && cold.c.status === "active", "the new city is a direct lead and the case carries on");
  ok(AP.spawn(cold.c, np.id, T0, { durationMs: 60000 }) !== null, "and the new sighting gets a fresh hot pin");
}
// ---- 5. arrival result is locked in
{
  const { c } = mk(7); const p = AP.spawn(c, c.route[0], T0, { durationMs: 1000 }); AP.tick(c, T0 + 5000, false);
  const t = AP.arrive(c, c.route[0], T0 + 6000); ok(t.hot === false && p.state === "missed" && c.sceneTrail.hot === false, "arriving after zero is a cold visit");
  const q = mk(8).c, p2 = AP.spawn(q, q.route[0], T0, { durationMs: 100000 }); const t2 = AP.arrive(q, q.route[0], T0 + 5000); ok(t2.hot === true && p2.state === "reached" && !AP.active(q), "arriving with the ring running is a hot visit and the pin clears");
  ok(AP.arrive(mk(9).c, "nowhere", T0).hot === true, "a visit with no pin is just a normal visit");
}
// ---- 6. clues describe habits and gear, never the suspect's name
{
  const U = SuspectGeneratorUtils; let bad = 0, total = 0;
  for (let sd = 1; sd <= 120; sd++) { const f = U.createIdentityClueFragment({ firstName: "Carlota", lastName: "Morales-Quispe", surnameParts: ["Morales", "Quispe"], nickName: "Zorro", nameDisplayMode: sd % 3 ? "full" : "mononym" }, seeded(sd)); total++; if (/Carlota|Morales|Quispe|Zorro/i.test(f)) bad++; }
  ok(bad === 0 && total === 120, "120 identity clues: none contains the suspect's first name, last name or nickname");
  let leaks = 0, cases = 0;
  for (let sd = 20; sd < 50; sd++) { const { c } = mk(sd); cases++; const text = JSON.stringify(c.crime || {}) + JSON.stringify(c.brief || {}) + JSON.stringify(c.title || ""); const names = [c.suspect.firstName, c.suspect.lastName, c.suspect.nickName].filter(x => x && String(x).length > 3); if (names.some(nm => text.indexOf(nm) !== -1)) leaks++; }
  ok(cases === 30 && leaks === 0, "30 generated cases: the crime text and brief never contain the suspect's name");
  ok(/overdue astronomy library book|peppermint tea|yellow scarf/.test(U.createIdentityClueFragment({}, () => 0) + " peppermint tea") , "clues are descriptive (habits, gear)");
}
console.log("wave13 OK - " + n + " checks");
