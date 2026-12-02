// Run from the repo root:  node tests/transit.test.js   (tiers, timetables, layovers, Charter Tokens, itinerary dispatch)
const fs = require("fs"), vm = require("vm"), assert = require("assert"); global.window = global; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(t, o) { this.t = t; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
["js/ma-config.js", "js/world-factbook.js", "js/transit-network.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/map-cities.js", "js/timezones.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/warrant-engine.js"].forEach(f => vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f }));
const WF = WorldFactbook, TN = TransitNetwork, MA = MidnightAgencyConfig, CE = CaseEngine;
const rows = JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities, idx = JSON.parse(fs.readFileSync("data/factbook-index.json", "utf8"));
WF.registerExtraPlaces(MapCities.toPlaces(rows, idx.countries || idx, Timezones, WF.PLACES)); TN.setRows(rows);
const all = WF.PLACES.concat(WF.extraPlaces()), by = c => all.find(p => p.city === c), name = id => WF.findPlace(id).city;
const RE12 = /^\d{1,2}:\d{2} (AM|PM)( \(\+\d+ days?\))?$/;

// ---- tiers and caps
ok(rows.length === 743 && TN.nodeIds().length >= 743 - 5, "network covers the whole city dataset: " + TN.nodeIds().length);
const st = TN.stats(); ok(TN.isConnected(), "every city can reach every other (no isolated nodes or islands)");
const CAP = { 1: 8, 2: 6, 3: 4, 4: 3 }, MIN = { 1: 3, 2: 4, 3: 2, 4: 1 };
for (const id of TN.nodeIds()) { const t = TN.tierOf(id), d = TN.connections(id).length; ok(t >= 1 && t <= 4, id + " has a tier"); ok(d >= MIN[t] && d <= CAP[t], `${id} tier ${t} has ${d} departures`); }
for (const r of rows) ok(all.some(p => Math.abs(p.lat - r.la) < 0.36 && Math.abs(p.lon - r.lo) < 0.36), "dataset city " + r.n + " is in the network");
for (const c of ["New York", "Toronto", "London", "Paris", "Tokyo", "Frankfurt"]) ok(TN.tierOf(by(c).id) === 1, c + " is a Tier 1 mega-hub");
for (const c of ["Halifax", "Montreal", "Ottawa", "Winnipeg", "Denver", "Seattle"]) ok(TN.tierOf(by(c).id) === 2, c + " is a Tier 2 regional hub");
for (const c of ["Saint John", "Digby", "Yellowknife", "Fairbanks"]) ok(TN.tierOf(by(c).id) === 4, c + " is a Tier 4 outpost");
ok(st.tiers[1].count >= 6 && st.tiers[2].count > 100 && st.tiers[3].count > 50 && st.tiers[4].count > 200, "all four tiers are populated: " + JSON.stringify(st.tiers));
// Tier 1: direct intercontinental flights to other Tier 1 hubs, flights to Tier 2, express rail
const ny = TN.connections(by("New York").id);
ok(ny.some(c => TN.tierOf(c.toId) === 1 && c.mode === "flight" && c.km > 3500), "New York flies direct to an overseas Tier 1 hub");
ok(ny.some(c => TN.tierOf(c.toId) === 2 && c.mode === "flight"), "New York has flights to Tier 2 hubs");
ok(TN.connections(by("Paris").id).some(c => c.mode === "rail") && TN.connections(by("London").id).some(c => c.toId === by("Paris").id && c.mode === "rail"), "express rail links London and Paris");
// Tier 2: frequent Tier 1, long-haul Montreal/Halifax -> Paris, neighbouring Tier 2
for (const c of ["Montreal", "Halifax"]) ok(TN.connections(by(c).id).some(x => x.toId === by("Paris").id && x.mode === "flight"), c + " has an occasional long-haul flight to Paris");
ok(TN.connections(by("Montreal").id).some(x => TN.tierOf(x.toId) === 1) && TN.connections(by("Montreal").id).some(x => TN.tierOf(x.toId) === 2), "Montreal links Tier 1 and Tier 2");
// Tier 4: Saint John is an outpost with 1-3 local links, never a direct international hub
const sj = TN.connections(by("Saint John").id), sjn = sj.map(c => name(c.toId));
ok(sj.length >= 1 && sj.length <= 3, "Saint John has 1-3 connections: " + sjn.join(", "));
ok(sjn.includes("Moncton") && sj.find(c => name(c.toId) === "Moncton").mode === "bus", "Maritime bus to Moncton");
ok(sj.find(c => name(c.toId) === "Digby").mode === "ferry", "Bay of Fundy ferry to Digby");
ok(sj.every(c => WF.findPlace(c.toId).iso2 === "CA" && c.km < 2500), "Saint John has no international or long-haul links");
const sjf = sj.find(c => c.mode === "flight"); ok(sjf && sjf.dayMod === 2 && ["Toronto", "Ottawa"].includes(name(sjf.toId)), "an every-other-day commuter flight to Toronto/Ottawa");
// ---- departure / arrival / duration, 12-hour clock
const T0 = 20000 * 1440 + 8 * 60;                     // 8:00 AM on some day
ok(TN.clock12(T0) === "8:00 AM" && TN.clock12(T0 + 12 * 60) === "8:00 PM" && TN.clock12(T0 + 4 * 60 + 5) === "12:05 PM" && TN.clock12(T0 - 8 * 60) === "12:00 AM", "clock12");
for (const id of [by("New York").id, by("Halifax").id, by("Saint John").id]) for (const r of TN.board(id, T0)) {
  ok(RE12.test(TN.clockDay(r.departMin, T0)) && RE12.test(TN.clockDay(r.arriveMin, T0)), "12-hour times on the board: " + TN.clockDay(r.departMin, T0));
  ok(r.departMin >= T0 && r.arriveMin - r.departMin === r.durMin && r.durMin > 0 && ["flight", "rail", "bus", "ferry"].includes(r.mode), "board row is consistent");
}
// every-other-day service really skips days
const c2 = sjf, d1 = TN.departureAtOrAfter(c2, T0), d2 = TN.departureAtOrAfter(c2, d1 + 1); ok(Math.round((d2 - d1) / 1440) === 2, "commuter flight runs every other day: " + (d2 - d1) / 60 + " h apart");
// ---- layover maths when chaining
const plan = TN.fastestPlan(by("Saint John").id, by("Paris").id, T0);
ok(plan && plan.atId === by("Paris").id && plan.legs.length >= 2, "multi-hop chain Saint John -> Paris: " + plan.legs.map(l => name(l.fromId) + ">" + name(l.toId) + "(" + l.mode + ")").join(" "));
plan.legs.forEach((l, i) => { ok(l.fromId === (i ? plan.legs[i - 1].toId : plan.startId), "legs chain end to start"); ok(l.arriveMin - l.departMin === l.durMin, "leg duration"); if (i) { const prev = plan.legs[i - 1]; ok(l.departMin >= prev.arriveMin, "next leg never leaves before the last one lands"); ok(l.waitMin === l.departMin - prev.arriveMin, "layover = next departure - previous arrival"); } });
const sm = TN.summary(plan); ok(sm.totalMin === plan.atMin - plan.startMin, "total = arrival - start"); ok(sm.totalMin === sm.travelMin + sm.layoverMin + sm.departureWaitMin, "total = travel + layovers + first departure wait: " + JSON.stringify(sm));
ok(sm.layoverMin > 0, "a long chain really has layover time: " + TN.fmtDur(sm.layoverMin));
// a hand-built chain: leg 1 lands after leg 2's earlier departures, so leg 2 waits for the next one
let hand = null;
for (const c of TN.connections(by("Halifax").id)) { let p = TN.addLeg(TN.newPlan(by("Halifax").id, T0), c.toId); if (!p) continue; const o = TN.options(p).filter(x => x.scheduled.waitMin > 0)[0]; if (o) { hand = { p, o }; break; } }
ok(hand && hand.o.scheduled.waitMin === hand.o.scheduled.departMin - hand.p.atMin, "chained leg waits for its next departure");
// ---- Charter: 1 token skips the layover and flies direct, now
const waitOp = hand.o, ch = waitOp.charter;
ok(ch.charter && ch.mode === "charter" && ch.waitMin === 0 && ch.departMin === hand.p.atMin, "charter leaves immediately: no layover");
ok(ch.durMin < 900 && ch.fromId === waitOp.scheduled.fromId && ch.toId === waitOp.scheduled.toId, "charter flies straight to the target hub");
const slow = TN.addLeg(hand.p, waitOp.toId, {}), fast = TN.addLeg(hand.p, waitOp.toId, { charter: true });
ok(TN.summary(slow).layoverMin > 0 && TN.summary(fast).layoverMin === 0 && TN.summary(fast).charters === 1 && TN.summary(slow).charters === 0, "the charter removes the layover from the itinerary and costs one token");
ok(fast.atMin <= slow.atMin || ch.durMin >= waitOp.scheduled.durMin, "charter timing is sane");
ok(TN.addLeg(slow, hand.p.startId) === null, "a route never loops back to a city it has left");
// ---- Charter Tokens in the profile
ok(MA.charterTokens() === 1, "a fresh profile starts with 1 Charter Token");
ok(MA.spendCharter(2) === false && MA.charterTokens() === 1, "cannot spend more than you have");
ok(MA.spendCharter(1) === true && MA.charterTokens() === 0 && MA.spendCharter(1) === false, "spending removes the token");
MA.write({ player: { charterTokens: 0, stars: 0, solved: 0 } }); const r2 = MA.RANKS[1];
MA.write({ player: { stars: r2.minStars, solved: r2.minSolved } }); ok(MA.read().player.rank === r2.name && MA.charterTokens() === 1, "ranking up awards a Charter Token");
MA.addStars(0); ok(MA.charterTokens() === 1, "no extra token without a promotion");
MA.grantCharter(2); ok(MA.charterTokens() === 3, "grantCharter adds tokens");
// ---- dispatch an agent along a plotted itinerary
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const suspects = JSON.parse(fs.readFileSync("data/suspects.json")), ringsJ = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, suspects, { crimeRings: Object.assign({}, suspects.crimeRings, ringsJ) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const ctx = { now: 1_800_000_000_000, rng: seeded(7), rankLevel: 1, roster, facts, timeMode: "mission", timeScale: 1 };
const state = CE.newState(ctx), c = CE.createCase(state, ctx, {}), aid = Object.keys(state.agents)[0], ag = state.agents[aid];
const startP = WF.findPlace(ag.stationPlaceId), tgt = TN.connections(startP.id)[0];
let p1 = TN.addLeg(TN.newPlan(startP.id, T0), tgt.toId), p2 = TN.options(p1)[0] && TN.addLeg(p1, TN.options(p1)[0].toId, { charter: true });
MA.write({ player: { charterTokens: 0 } });
let bad = CE.dispatchAgent(state, ctx, { caseId: c.id, agentId: aid, toPlaceId: p2.atId, itinerary: p2 }); ok(!bad.ok && bad.reason === "no-tokens" && ag.status !== "traveling", "a charter leg needs a token");
ok(!CE.dispatchAgent(state, ctx, { caseId: c.id, agentId: aid, toPlaceId: startP.id, itinerary: p2 }).ok, "itinerary must end where the dispatch says");
MA.write({ player: { charterTokens: 1 } });
const good = CE.dispatchAgent(state, ctx, { caseId: c.id, agentId: aid, toPlaceId: p2.atId, itinerary: p2 });
ok(good.ok && good.chartersSpent === 1 && MA.charterTokens() === 0, "dispatch along the plotted route spends the charter token");
ok(ag.status === "traveling" && ag.assignment.legs.length === 2 && ag.assignment.legs[1].modeId === "charter" && ag.assignment.legs[1].kind === "flight", "the assignment carries the plotted legs");
ok(ag.assignment.legs[0].toPlaceId === ag.assignment.legs[1].fromPlaceId && ag.assignment.toPlaceId === p2.atId && ag.assignment.arrivalTime === ag.assignment.legs[1].arrivalTime, "legs chain and finish at the destination");
ok(ag.assignment.itinerary.charters === 1 && ag.assignment.legs.every(l => l.arrivalTime > l.departureTime), "itinerary summary is stored with positive leg times");
// mission mode plays the world clock faster than real-time mode
const fastMs = TN.worldToMs(600, "mission", 1), realMs = TN.worldToMs(600, "real", 1); ok(realMs === fastMs * TN.MISSION_COMPRESS && TN.worldToMs(600, "mission", 30) < fastMs, "mission time is compressed; ?speed divides further");
// legacy dispatch (no itinerary) still works for old callers
{ const s2 = CE.newState(ctx), c2 = CE.createCase(s2, ctx, {}), a2 = Object.keys(s2.agents)[0]; ok(CE.dispatchAgent(s2, ctx, { caseId: c2.id, agentId: a2, toPlaceId: c2.route[0] }).ok, "dispatch without an itinerary uses the automatic route"); }
console.log("transit OK -", n, "checks;", JSON.stringify(st.tiers));
process.exit(0);
