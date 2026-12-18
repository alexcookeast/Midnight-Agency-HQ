// Run from the repo root:  node tests/wave3a.test.js   (Wave 3A data + logic: cities, timezones, first-person voices)
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class {}; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/timezones.js", "js/map-cities.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const idx = JSON.parse(fs.readFileSync("data/factbook-index.json")).countries, rows = JSON.parse(fs.readFileSync("data/map-cities.json")).cities, tzj = JSON.parse(fs.readFileSync("data/timezones.json"));
Timezones.set(tzj); MapCities.setRows(rows);

// every country has at least its capital, plus majors for the big ones
const isos = Object.keys(idx); ok(isos.length === 195, "195 countries (194 plus Western Sahara)");
for (const iso of isos) { const mine = rows.filter(r => r.c === iso); ok(mine.some(r => r.k === "cap"), iso + " has a capital on the map"); ok(mine.every(r => r.la >= -90 && r.la <= 90 && r.lo >= -180 && r.lo <= 180), iso + " coordinates valid"); }
ok(new Set(rows.map(r => r.id)).size === rows.length, "city ids unique");
ok(rows.every(r => r.n && [1, 2, 3, 4].includes(r.t)), "names and tiers present");
for (const big of ["US", "CA", "BR", "RU", "CN", "IN", "AU", "MX", "ID"]) ok(rows.filter(r => r.c === big).length >= 4, big + " has major cities beyond the capital");
const t1 = rows.filter(r => r.t === 1).length; ok(t1 >= 30 && t1 <= 70, "world view shows a modest set: " + t1);
ok(MapCities.tierForZoom(1) === 1 && MapCities.tierForZoom(0.5) === 2 && MapCities.tierForZoom(0.3) === 3 && MapCities.tierForZoom(0.1) === 4, "zoom reveals more tiers");
// timezones: the Americas are not one clock
const Z = (c, la, lo) => Timezones.zoneFor(c, la, lo);
ok(Z("US", 34, -118) === "America/Los_Angeles" && Z("US", 40.7, -74) === "America/New_York" && Z("US", 41.9, -87.6) === "America/Chicago" && Z("US", 39.7, -105) === "America/Denver", "US zones");
ok(Z("CA", 49.2, -123.1) !== Z("CA", 44.6, -63.6) && Z("CA", 44.6, -63.6) === "America/Halifax", "Vancouver and Halifax differ");
ok(Z("BR", -23.5, -46.6) !== Z("BR", -3.1, -60), "Brazil has more than one clock");
ok(Z("MX", 19.4, -99.1) === "America/Mexico_City" && Z("AR", -34.6, -58.4).startsWith("America/Argentina"), "Mexico and Argentina");
ok(Z("RU", 55.7, 37.6) !== Z("RU", 43.1, 131.9) && Z("AU", -33.9, 151.2) !== Z("AU", -31.9, 115.9), "Russia and Australia");
ok(isos.every(i => Timezones.zonesFor(i).length >= 1), "every country has a zone");
for (const i of isos) for (const z of Timezones.zonesFor(i)) { try { new Intl.DateTimeFormat("en", { timeZone: z }); } catch (e) { ok(false, "bad IANA zone " + z); } n++; }
const c = Timezones.clock("America/Halifax", Date.UTC(2026, 6, 1, 12)); ok(c.text === "9:00 AM", "Halifax summer clock is UTC-3: " + c.text);
const p = MapCities.toPlaces(rows, idx, Timezones, WorldFactbook.PLACES);
ok(p.length > 200 && p.every(x => x.waypoint && x.tz && x.iso2 && x.id), "waypoint places built with a zone");
ok(p.find(x => x.city === "Vancouver").tz !== p.find(x => x.city === "Halifax").tz, "Vancouver and Halifax waypoints differ");
WorldFactbook.registerExtraPlaces(p); ok(WorldFactbook.extraPlaces().length === p.length && WorldFactbook.findPlace(p[0].id).id === p[0].id, "waypoints are findable");
ok(!WorldFactbook.PLACES.some(x => x.waypoint), "waypoints never become case scenes");

// agents speak as "I"
const d = { name: "Mika Tanaka" }, F = CaseEngine.firstPerson;
ok(F("Mika Tanaka found a ticket stub!", d) === "I found a ticket stub!", "found");
ok(F("Mika Tanaka has a strong feeling.", d) === "I have a strong feeling.", "has -> have");
ok(F("Mika Tanaka reports from Rome: x", d) === "I report from Rome: x", "reports -> report");
ok(F("LUCKY BREAK! Mika Tanaka spotted it. Mika is sure.", d) === "LUCKY BREAK! I spotted it. I am sure.", "full + first name, is -> am");
ok(F("Nothing to change here", d) === "Nothing to change here" && F("x", null) === "x", "untouched when no name");
// no agent-voiced channel keeps the agent's name in third person
const S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
CaseEngine.setStarterScope(null);
const facts = pl => { const k = pl.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CaseEngine.factsFromCountry(cc[k], pl); };
let spoken = 0;
for (let seed = 1; seed <= 25; seed++) {
  const ctx = { now: 1_800_000_000_000, rng: seeded(seed), rankLevel: 4, roster, facts, timeMode: "mission", timeScale: 1 };
  const st = CaseEngine.newState(ctx), cs = CaseEngine.createCase(st, ctx, {}); const a = Object.keys(st.agents)[0];
  for (const kind of ["trail", "suspect", "deadend", "hq", "located", "lucky"]) {
    const def = AgentRoster.byId(a), board = { type: kind, agentId: a, special: kind === "lucky", text: (kind === "lucky" ? "LUCKY BREAK! " : "") + def.name + " found nothing in Rome and has a feeling. " + def.name.split(" ")[0] + " is sure.", say: { city: "Rome", clue: "x", nothing: kind === "hq" } };
    for (const ch of ["text", "voicemail", "call"]) { const body = CaseEngine.bodyFor ? CaseEngine.bodyFor(ch, board, def, seeded(seed), cs) : null; if (body == null) continue; spoken++; ok(!body.includes(def.name) && !/\bMika (has|is|found)/.test(body), ch + " " + kind + " is first person: " + body); }
  }
}
console.log("wave3a: " + n + " checks passed (" + spoken + " spoken bodies inspected)");
// Wave 38: visit-aware arrival banter (first arrival never "remembers" the city; returning arrivals do; neither is a clue)
{
  const D = require("../js/dialogue-data.js"), L = (typeof globalThis.Dialogue !== "undefined" ? globalThis.Dialogue : D);
  const first = [], again = [];
  for (let i = 0; i < 12; i++) { first.push(L.banter("london", "London", "s" + i, i, 0).text); again.push(L.banter("london", "London", "s" + i, i, 2).text); }
  ok(first.every(t => !/last time|remember|back in|again/i.test(t)), "first arrival: no memory lines");
  ok(again.some(t => /last time|remember|back in|again|familiar/i.test(t)) && again.every(t => !/first time/i.test(t)), "returning arrival: remembers, never 'first time'");
  ok(first.concat(again).every(t => !/trail goes cold|gone cold|suspect/i.test(t)), "arrival chatter never says the trail is cold or names a suspect");
  const gen = [L.banter("oslo-extra", "Springfield", "a", 0, 0).text, L.banter("oslo-extra", "Springfield", "a", 0, 1).text]; ok(gen.every(t => t.length > 10), "a city with no local detail still gets a line");
}
