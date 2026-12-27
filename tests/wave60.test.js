// Wave 60: sights only ever belong to the clue city, major ports are not "inland", and no sound is generated.
const assert = require("assert"), fs = require("fs"), vm = require("vm");
global.window = global;
for (const f of ["js/ma-config.js", "js/world-factbook.js", "js/landmarks.js", "js/local-geo.js", "js/case-engine.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n += 1; };
LocalGeo.set(JSON.parse(fs.readFileSync("data/local-geo.json", "utf8")));
const coast = id => LocalGeo.of({ id }).coast;
ok(coast("tokyo") === "coastal" && coast("c-jp-tokyo") === "coastal", "Tokyo is on the coast");
ok(coast("london") === "riverport" && coast("toronto") === "lakeport", "river and lake ports are named as ports");
const us = JSON.parse(fs.readFileSync("data/countries/us.json", "utf8"));
const facts = p => CaseEngine.factsFromCountry(us, p);
const famous = city => (CaseEngine.factSummary(Object.assign(facts({ iso2: "US" }), { landmarks: Landmarks.forPlace("US", city) })).filter(r => r.label === "Famous for")[0] || {}).text || "";
ok(famous("Anchorage") === "" && famous("New York") === "the Statue of Liberty", "a city only lists its own sights");
ok(Landmarks.sights("US").length === 3 && Landmarks.sights("US").every(s => s.name && s.where && s.about), "the Factbook has an entry for each famous sight");
ok(Landmarks.ENTRIES.filter(e => e.kind === "L").every(e => Landmarks.sights(e.iso2).some(s => s.name.toLowerCase() === e.name.toLowerCase())), "every landmark a clue can name is in the Factbook");
ok(!/createOscillator|createBufferSource/.test(fs.readFileSync("js/ambience.js", "utf8")), "nothing is synthesised");
console.log("wave60 OK - " + n + " checks");
