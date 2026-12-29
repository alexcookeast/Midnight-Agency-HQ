// Run from the repo root:  node tests/wave62.test.js   (ticket stub evidence: seeded wear, codes, stamp cues, assets)
const assert = require("assert"), fs = require("fs");
const T = require("../js/ticket-stub.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const seen = {};
for (let i = 0; i < 400; i++) {
  const w = T.wear("case-" + i + ":1");
  ok(JSON.stringify(w) === JSON.stringify(T.wear("case-" + i + ":1")), "same seed, same wear");
  ok(w.length >= 1 && w.length <= 2 && new Set(w.map(m => m.name)).size === w.length, "one or two different overlays");
  ok(w.every(m => Math.abs(m.rotate) <= 18 && Math.abs(m.x) <= 15 && Math.abs(m.y) <= 15), "small offsets");
  w.forEach(m => seen[m.name] = true);
}
ok(T.OVERLAYS.every(o => seen[o] && fs.existsSync("assets/grunge/" + o + ".webp")), "all four overlays exist and get used");
ok(T.code("Lima") === "LIM" && T.code("St. John's") === "STJ" && T.code("Bogotá") === "BOG", "origin codes");
ok(T.partial("Montreal") === "M _ _", "partial code");
ok(T.stampCues("America/Lima", "America/New_York", { currencyCode: "USD", language: "English" }, Date.UTC(2026, 11, 28)).join("|") === "USD|English|EST|+0 HRS", "stamp cues");
ok(T.stampCues("America/Lima", "Asia/Kolkata", null, Date.UTC(2026, 11, 28)).pop() === "+10.5 HRS", "half-hour zones");
const fake = legs => ({ fastestPlan: () => ({ legs }) });
ok(T.vehicleFor("a", "b", fake([{ mode: "bus", km: 40 }, { mode: "rail", km: 300 }])) === "rail", "the longest leg names the ticket");
ok(T.vehicleFor("a", "b", fake([{ mode: "ferry", km: 90 }])) === "ferry", "ferry");
ok(T.vehicleFor("a", "b", { fastestPlan: () => null }) === "flight", "no route known: plane");
console.log("wave62 OK -", n, "checks");
// ---- country-code tickets: real cases, built the way the game builds them
{
  const vm = require("vm"); global.window = global; const store = {};
  global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
  global.CustomEvent = class { constructor(t, o) { this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
  ["js/ma-config.js", "js/world-factbook.js", "js/transit-network.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/map-cities.js", "js/timezones.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js"].forEach(f => vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f }));
  const json = f => JSON.parse(fs.readFileSync(f, "utf8"));
  const sus = json("data/suspects.json"), roster = Object.assign({}, sus, { crimeRings: Object.assign({}, sus.crimeRings, json("data/crime-rings.json").crimeRings) });
  const cache = {}, facts = p => CaseEngine.factsFromCountry(cache[p.iso2] || (cache[p.iso2] = json("data/countries/" + p.iso2.toLowerCase() + ".json")), p);
  const idx = json("data/factbook-index.json");
  WorldFactbook.registerExtraPlaces(MapCities.toPlaces(json("data/map-cities.json").cities, idx.countries, Timezones, WorldFactbook.PLACES));
  const iso3 = f => json("data/countries/" + f).iso3, all = fs.readdirSync("data/countries").filter(f => f.length === 7);
  const mine = new Set(WorldFactbook.PLACES.map(p => iso3(p.iso2.toLowerCase() + ".json").slice(0, 2)));
  all.forEach(f => { const c = json("data/countries/" + f); if (mine.has(c.iso3.slice(0, 2)) && !WorldFactbook.PLACES.some(p => p.iso2 === c.iso2)) ok(CaseEngine.CODE_TWINS.includes(c.iso2), "look-alike listed: " + c.name); });
  let a = 11; const rng = () => (a = (a * 16807) % 2147483647) / 2147483647;
  let codes = 0, twins = 0, stops = 0, flags = 0;
  for (let i = 0; i < 150; i++) {
    for (const k in store) delete store[k];
    const rank = 1 + (i % 5), ctx = { now: 1800000000000, rng, rankLevel: rank, roster, facts, timeMode: "mission", timeScale: 1, noClueKinds: ["climate", "terrain"], phrasebook: true };
    const st = CaseEngine.newState(ctx), c = CaseEngine.createCase(st, ctx, {});
    Object.values(c.stops).forEach(s => {
      stops++;
      const keys = s.parts.map(p => p.key), truth = facts(WorldFactbook.findPlace(s.placeId));
      if (keys.includes("flag")) flags++;
      ok(!(keys.includes("flag") && keys.includes("code")), "one kind of ticket per stop");
      ok(!keys.includes("drive") || keys.includes("code"), "driving side only sorts a code");
      if (!keys.includes("code")) return;
      codes++;
      const code = s.parts.find(p => p.key === "code");
      ok(keys.length === 2 && code.value === truth.iso3.slice(0, 2), "a code brings exactly one sorting clue");
      s.candidateIds.filter(id => id !== s.placeId).forEach(id => {
        const f = facts(WorldFactbook.findPlace(id));
        ok(s.parts.some(p => CaseEngine.clueValue(p.key, f) !== p.value), "every wrong choice can be ruled out");
        if (CaseEngine.clueValue("code", f) === code.value) twins++;
      });
      const said = s.parts.map(p => p.text).join(" ");
      ok(!said.includes(WorldFactbook.findPlace(s.placeId).city) && !said.includes(truth.iso3), "the clue never gives the city or the whole code");
      ok(!said.includes(c.suspect.displayName), "no suspect name");
    });
  }
  console.log("stops", stops, "flag tickets", flags, "code tickets", codes, "look-alike wrong choices", twins);
  ok(codes > 0 && twins > 0, "code tickets and look-alikes do happen");
}
console.log("wave62 all OK -", n, "checks");
