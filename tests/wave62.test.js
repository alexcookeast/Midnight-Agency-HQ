// Run from the repo root:  node tests/wave62.test.js   (ticket stub evidence: seeded wear, codes, stamp cues, assets)
const assert = require("assert"), fs = require("fs");
const T = require("../js/ticket-stub.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const seen = {};
for (let i = 0; i < 400; i++) {
  const w = T.wear("case-" + i + ":1");
  ok(JSON.stringify(w) === JSON.stringify(T.wear("case-" + i + ":1")), "same seed, same wear");
  ok(w.length >= 1 && w.length <= 2 && new Set(w.map(m => m.name)).size === w.length, "one or two different overlays");
  ok(w.every(m => Math.abs(m.rotate) <= 30 && m.x >= 58 && m.x <= 78 && (m.y <= 32 || m.y >= 68) && m.size >= 120), "large marks, off centre, around the perforation");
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
ok(["flight", "rail", "ferry", "bus"].map(k => T.KINDS[k].title).join("|") === "Boarding pass|Rail ticket|Boarding stub|Ticket stub", "a title for each way of travelling");
const A = require("../js/airlines.js"), at = (id, iso2) => ({ id, iso2 });
ok(A.forLeg(at("london", "GB"), at("sydney", "AU")) === "British Airways", "never the destination's own carrier");
ok(A.forLeg(at("sydney", "AU"), at("london", "GB")) === "Qantas", "a listed leg, either direction");
Object.keys(A.ROUTES).forEach(k => {
  const P = require("../js/world-factbook.js") && global.WorldFactbook || require("../js/world-factbook.js"), pair = k.split(" ").map(id => P.findPlace(id));
  [[pair[0], pair[1]], [pair[1], pair[0]]].forEach(([f, t]) => ok(f.iso2 === t.iso2 || A.forLeg(f, t) !== A.HOME[t.iso2], "no give-away carrier: " + k));
});
ok(A.forLeg(at("c-pe-lima", "PE"), at("sydney", "AU")) === "LATAM Airlines" && A.forLeg(at("x", "ZZ"), at("y", "ZY")) === "Local Airways", "unlisted legs use an airline from where it starts");
ok(A.forLeg(at("london", "GB"), at("x", "FR"), "bus") === "National Express" && A.forLeg(at("x", "ZZ"), at("y", "ZY"), "rail") === "Regional Rail" && A.forLeg(at("x", "ZZ"), at("y", "ZY"), "ferry") === "Coastal Ferries", "trains, coaches and boats");
ok(T.fare("AUD", "s") === T.fare("AUD", "s") && /^A\$[\d,]+$/.test(T.fare("AUD", "s")) && /^CHF /.test(T.fare("CHF", "s")), "seeded fares with their own symbols");
ok(new Set(Object.values(T.MONEY).map(m => m[0])).size === Object.keys(T.MONEY).length, "no two currencies share a symbol");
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
  let codes = 0, twins = 0, stops = 0;
  for (let i = 0; i < 150; i++) {
    for (const k in store) delete store[k];
    const rank = 1 + (i % 5), ctx = { now: 1800000000000, rng, rankLevel: rank, roster, facts, timeMode: "mission", timeScale: 1, noClueKinds: ["climate", "terrain"], phrasebook: true };
    const st = CaseEngine.newState(ctx), c = CaseEngine.createCase(st, ctx, {});
    Object.values(c.stops).forEach(s => {
      stops++;
      const keys = s.parts.map(p => p.key), truth = facts(WorldFactbook.findPlace(s.placeId));
      
      ok(!keys.includes("flag"), "no flag faces on new stops");
      ok(keys.includes("code") || !(keys.includes("money") || keys.includes("greeting")), "coins and thank-you notes only sort a code");
      if (!keys.includes("code")) return;
      codes++;
      const code = s.parts.find(p => p.key === "code");
      ok(keys.length >= 2 && keys.every(k => ["code", "money", "greeting"].includes(k)) && code.value === truth.iso3.slice(0, 2), "a code is sorted by money and language only");
      s.candidateIds.filter(id => id !== s.placeId).forEach(id => {
        const f = facts(WorldFactbook.findPlace(id));
        ok(s.parts.some(p => !CaseEngine.clueFits(p, f)), "every wrong choice can be ruled out");
        if (CaseEngine.clueValue("code", f) === code.value) twins++;
      });
      const said = s.parts.map(p => p.text).join(" ");
      ok(!(truth.language && said.includes(truth.language)) && !(truth.currency && truth.currency.includes(" ") && said.includes(truth.currency)), "the answer is not spelled out: " + said);
      ok(!said.includes(WorldFactbook.findPlace(s.placeId).city) && !said.includes(truth.iso3), "the clue never gives the city or the whole code");
      ok(!said.includes(c.suspect.displayName), "no suspect name");
    });
  }
  const codesOf = fs.readdirSync("data/countries").filter(f => f.length === 7).map(f => json("data/countries/" + f));
  const used = new Set(WorldFactbook.PLACES.map(p => p.iso2).concat(CaseEngine.CODE_TWINS));
  codesOf.filter(x => used.has(x.iso2)).forEach(x => ok(T.MONEY[x.culture.currency.code], "a symbol for " + x.culture.currency.code));
  Object.keys(A.ROUTES).forEach(k => k.split(" ").forEach(id => ok(WorldFactbook.PLACES.some(p => p.id === id), "route city exists: " + id)));
  {
    const saved = { cases: [{ coach: { 1: 2 }, stops: { 1: { placeId: "sydney", candidateIds: ["sydney", "tokyo"], delivered: true, parts: [{ key: "flag", value: "f", flagSrc: "x.svg", text: "flag" }, { key: "language", value: "English", text: "l" }] } } }] };
    ok(CaseEngine.retireFlags(saved, { facts, rng: () => .5 }) === 1, "a saved flag ticket is converted");
    const s = saved.cases[0].stops[1];
    ok(s.parts.map(p => p.key).join() === "code,money,greeting" && s.parts[0].value === "AU" && s.delivered && s.candidateIds.join() === "sydney,tokyo" && !saved.cases[0].coach[1], "same destination and choices, now a torn code");
    ok(CaseEngine.retireFlags(saved, { facts }) === 0, "once only");
  }
  console.log("stops", stops, "code tickets", codes, "look-alike wrong choices", twins);
  ok(codes > 0 && twins > 0, "code tickets and look-alikes do happen");
}
// ---- Sofia's walkthrough over the same kind of cases
{
  const W = require("../js/sofia-walkthrough.js");
  ["js/dialogue-template.js", "js/dialogue-data.js"].forEach(f => require("vm").runInThisContext(fs.readFileSync(f, "utf8"), { filename: f }));
  const json = f => JSON.parse(fs.readFileSync(f, "utf8")), cache = {};
  const facts = p => CaseEngine.factsFromCountry(cache[p.iso2] || (cache[p.iso2] = json("data/countries/" + p.iso2.toLowerCase() + ".json")), p);
  const deps = { place: id => WorldFactbook.findPlace(id), facts, line: (k, v) => Dialogue.line(k, v), money: code => CaseEngine.moneyPlural(Object.values(cache).map(x => CaseEngine.factsFromCountry(x, { iso2: x.iso2 })).find(f => f.currencyCode === code).currency) };
  const sus = json("data/suspects.json"), roster = Object.assign({}, sus, { crimeRings: Object.assign({}, sus.crimeRings, json("data/crime-rings.json").crimeRings) });
  const words = t => t.split(/\s+/).length, lengths = [];
  let a = 11; const rng = () => (a = (a * 16807) % 2147483647) / 2147483647;
  let pairs = 0, guarded = 0, refused = 0;
  for (let i = 0; i < 150; i++) {
    const ctx = { now: 1800000000000, rng, rankLevel: 1 + (i % 5), roster, facts, timeMode: "mission", timeScale: 1, noClueKinds: ["climate", "terrain"], phrasebook: true };
    const st = CaseEngine.newState(ctx), c = CaseEngine.createCase(st, ctx, {}), agent = Object.values(st.agents)[0];
    Object.keys(c.stops).forEach(k => {
      const s = c.stops[k], truth = deps.place(s.placeId), steps = W.steps(s, deps, {});
      const code = s.parts.find(p => p.key === "code");
      if (!code) { ok(steps.length === 0, "only torn codes are walked through"); return; }
      ok(steps.length === 3 && steps[1].factbook && !steps[0].factbook && !steps[2].factbook, "three steps, Factbook in the middle: " + steps.map(x => x.text).join(" | "));
      steps.forEach(x => {
        lengths.push(words(x.text));
        ok(words(x.text) >= 8 && words(x.text) <= 14, "short line: " + x.text);
        ok(!x.text.includes("{") && !x.text.includes(truth.city) && !x.text.includes(c.suspect.displayName), "no city, suspect or unfilled slot: " + x.text);
        Object.values(c.suspect.traits).forEach(t => ok(!x.text.toLowerCase().includes(t.clueText.toLowerCase()), "no Dossier trait"));
      });
      const pair = W.lookalikes(s, deps);
      if (pair.length > 1) { pairs++; ok(pair.includes(truth.country) && pair.every(n => steps[0].text.includes(n)), "the pair is named without picking one"); }
      else ok(!steps[0].text.includes(truth.country), "a lone match is never named");
      // moving through the steps
      c.coach = null; ok(W.index(c, Number(k), 3) === 0, "starts at step one");
      W.go(c, Number(k), 2); ok(W.index(c, Number(k), 3) === 2, "remembers the step");
      ok(W.index(c, Number(k) + 1, 3) === 0, "a new stop starts again");
      W.go(c, Number(k), 9); ok(W.index(c, Number(k), 3) === 2, "never past the end");
      // look-alike capitals
      c.lead = Number(k); s.delivered = true;
      ok(!W.isDistractor(c, s.placeId), "the answer is always travelable");
      s.candidateIds.forEach(id => {
        const extra = !WorldFactbook.PLACES.some(p => p.id === id);
        ok(W.isDistractor(c, id) === extra, "only non-case capitals are blocked");
        if (extra) {
          guarded++; const before = agent.status;
          const r = CaseEngine.dispatchAgent(st, ctx, { caseId: c.id, agentId: agent.id, toPlaceId: id });
          if (!r.ok && r.reason === "no-lead" && agent.status === before) refused++;
        }
      });
    });
  }
  ok(W.isCold({ progress: 1, coldPaid: { 1: true } }) && W.isCold({ pins: [{ state: "cold" }] }) && !W.isCold({ progress: 1, pins: [{ state: "hot" }] }), "cold trail detection");
  ok(words(Dialogue.line("coachCold")) <= 14 && /pick a city/i.test(Dialogue.line("coachCold")), "the cold line says what to do");
  ok(pairs > 0 && guarded > 0 && refused === guarded, "look-alikes happen and the engine refuses every one");
  console.log("walkthrough: line lengths", Math.min(...lengths), "-", Math.max(...lengths), "words; pairs", pairs, "; blocked capitals", guarded);
}
console.log("wave62 all OK -", n, "checks");
