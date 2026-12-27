// Wave 55: rank-gated regions. Case cities, decoys and escalation stay inside the open, case-eligible set.
const assert = require("assert"), fs = require("fs"), vm = require("vm");
const store = {};
const ctx = { console, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } } };
ctx.window = ctx; ctx.location = { search: "" }; ctx.URLSearchParams = URLSearchParams; ctx.addEventListener = () => {}; ctx.dispatchEvent = () => {}; ctx.CustomEvent = function () {};
vm.createContext(ctx);
for (const f of ["ma-config", "region-unlocks", "players", "city-trivia", "world-factbook", "map-cities", "treasures", "crime-generator", "suspect-generator", "agent-roster", "reliability", "crumpled-notes", "familiarity", "landmarks", "case-engine"])
  vm.runInContext(fs.readFileSync("js/" + f + ".js", "utf8"), ctx);
const R = ctx.RegionUnlocks, P = ctx.MAPlayers, MA = ctx.MidnightAgencyConfig, WF = ctx.WorldFactbook, CE = ctx.CaseEngine;
const list = v => Array.from(v);

// the table
assert.deepStrictEqual(list(R.forLevel(1)), ["Americas"]);
assert.deepStrictEqual(list(R.forLevel(3)), ["Americas", "Europe", "Asia"]);
assert.deepStrictEqual(list(R.forLevel(7)), list(R.ALL));

// eligibility: written cities yes, bare map cities no
assert(WF.PLACES.every(p => p.caseEligible === true && p.region), "case cities are tagged");
const cities = JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities;
const countries = JSON.parse(fs.readFileSync("data/factbook-index.json", "utf8")).countries;
const extra = ctx.MapCities.toPlaces(cities, countries, null, WF.PLACES);
WF.registerExtraPlaces(extra);
assert(extra.every(p => p.region && typeof p.caseEligible === "boolean"), "map cities are tagged");
assert(extra.every(p => p.caseEligible === (ctx.CityTrivia.get(p.id).length > 0)), "eligible only with facts");
assert(extra.filter(p => p.caseEligible).length < 30 && extra.filter(p => !p.caseEligible).length > 600);

// unlock state is kept with the player and never closes by itself; previews are not saved
assert.deepStrictEqual(list(P.unlocks(MA)), ["Americas"]);
MA.writePlayer({ stars: 5, solved: 3 });
assert.deepStrictEqual(list(P.unlocks(MA)), ["Americas", "Europe", "Asia"]);
MA.writePlayer({ stars: 0, solved: 0 });
assert.deepStrictEqual(list(P.unlocks(MA)), ["Americas", "Europe", "Asia"], "kept");
MA.gmSetRank("Recruit");
assert.deepStrictEqual(list(P.unlocks(MA)), ["Americas"], "the GM setting a rank re-reads the table");
MA.write({ regionPreview: "Africa" });
assert.deepStrictEqual(list(P.unlocks(MA)), ["Africa"]);
assert.deepStrictEqual(list(MA.read().player.unlockedRegions), ["Americas"], "preview not saved");
MA.write({ regionPreview: "" });
ctx.location.search = "?regions=all"; assert.deepStrictEqual(list(P.unlocks(MA)), ["Americas"], "URL preview needs dev=1");
ctx.location.search = "?dev=1&regions=europe,asia"; assert.deepStrictEqual(list(P.unlocks(MA)), ["Europe", "Asia"]);
ctx.location.search = "";

// many cases at each rank: nothing from a closed or unwritten city anywhere in them
const roster = Object.assign({}, JSON.parse(fs.readFileSync("data/suspects.json", "utf8")));
roster.crimeRings = Object.assign({}, roster.crimeRings, JSON.parse(fs.readFileSync("data/crime-rings.json", "utf8")).crimeRings);
const facts = {}; for (const iso of new Set(WF.PLACES.map(p => p.iso2))) facts[iso] = CE.factsFromCountry(JSON.parse(fs.readFileSync("data/countries/" + iso.toLowerCase() + ".json", "utf8")), { iso2: iso });
let seed = 7; const rng = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
CE.setPartnerLimit(1);
for (const [level, tier] of [[1, 1], [2, 1], [3, 2], [4, 2], [7, 3]]) {
  const regions = list(R.forLevel(level)), seen = new Set();
  for (let i = 0; i < 120; i++) {
    const c2 = { now: 1e12 + i, rng, roster, rankLevel: level, rankTier: tier, regions, facts: p => facts[p.iso2] || null, recentPlaceIds: [],
      placeOk: p => ctx.Familiarity.level(p.iso2) <= (level >= 5 ? 3 : level >= 3 ? 2 : 1), noClueKinds: ["climate", "terrain"], phrasebook: true, decoys: { 1: 2, 2: 3, 3: 4 } };
    const state = CE.newState(c2), made = CE.createCase(state, c2, {}), c = made.case || made;
    assert(c && c.route, "a case was made");
    const ids = c.route.concat(...Object.values(c.stops).filter(Boolean).map(s => s.candidateIds || []));
    for (const id of ids) { const p = WF.findPlace(id); assert(p && R.allows(p, regions), "rank " + level + " used a closed city: " + id); seen.add(p.region); }
    assert(Object.values(c.stops).filter(s => s && s.candidateIds).length >= 2, "stops were checked");
    assert.strictEqual(new Set(c.route).size, c.route.length, "no repeated city");
    for (const s of Object.values(c.stops).filter(s => s && s.candidateIds && s.candidateIds.length)) assert(s.candidateIds.length >= 3, "rank " + level + " has too few picture choices: " + JSON.stringify(s.candidateIds));
  }
  assert.deepStrictEqual(regions.filter(r => !seen.has(r)), [], "every open region gets used at rank " + level);
}
// Wave 58: a small region previewed alone is topped up
for (const r of R.ALL) {
  const got = list(R.topUp([r], WF.PLACES));
  assert(got.includes(r) && WF.PLACES.filter(p => R.allows(p, got)).length >= R.MIN_POOL, "pool big enough for " + r);
}
assert.deepStrictEqual(list(R.topUp(["Europe"], WF.PLACES)), ["Europe"]);
assert.deepStrictEqual(list(R.topUp(["Oceania"], WF.PLACES)), ["Americas", "Oceania"]);
console.log("wave55: all checks passed");
