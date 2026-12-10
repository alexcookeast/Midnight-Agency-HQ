// Run from the repo root:  node tests/factbook-links.test.js   (Factbook cross-links: logic + generated data)
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert"); const root = path.resolve(__dirname, "..");
global.window = global; vm.runInThisContext(fs.readFileSync(path.join(root, "js/factbook-links.js"), "utf8")); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const FL = FactbookLinks;
// ---- tiny fixture: exact answers
FL.fromData({ countries: { FR: { n: "France", r: "Europe", sr: "Western Europe", l: ["French"], c: "EUR", cn: "Euro", cs: "€" }, BE: { n: "Belgium", r: "Europe", sr: "Western Europe", l: ["Dutch", "French", "German"], c: "EUR", cn: "Euro", cs: "€" }, CA: { n: "Canada", r: "Americas", sr: "North America", l: ["English", "French"], c: "CAD", cn: "Canadian dollar", cs: "$" }, DE: { n: "Germany", r: "Europe", sr: "Western Europe", l: ["German"], c: "EUR", cn: "Euro", cs: "€" }, NZ: { n: "New Zealand", r: "Oceania", sr: "Australia and New Zealand", l: ["English"], c: "NZD", cn: "New Zealand dollar", cs: "$" }, XX: { r: "bad entry has no name" } } });
ok(FL.ready(), "ready after fromData");
ok(FL.matching("language", "French").map(m => m.iso2).join() === "BE,CA,FR", "French speakers sorted by name");
ok(FL.matching("language", "French", { exclude: "fr" }).map(m => m.iso2).join() === "BE,CA", "exclude is case-insensitive");
ok(FL.matching("currency", "EUR").length === 3 && FL.matching("region", "Oceania").length === 1 && FL.matching("subregion", "Western Europe").length === 3, "currency / region / subregion");
ok(FL.matching("language", "Klingon").length === 0 && FL.matching("nonsense", "x").length === 0, "unknown values give an empty list, never an error");
ok(!FL.matching("region", "bad entry has no name").length, "entries without a name are ignored");
ok(FL.valuesOf("be", "language").join() === "Dutch,French,German" && FL.valuesOf("zz", "language").length === 0, "valuesOf");
ok(FL.labelFor("currency", "EUR") === "Euro (€)" && FL.labelFor("language", "French") === "French", "labels");
ok(FL.headline("language", "French") === "Countries where people speak French" && FL.headline("currency", "EUR") === "Countries that use the Euro (€)" && FL.headline("region", "Europe") === "Countries in Europe", "plain headlines");
const lf = FL.linksFor("BE"); ok(lf[0].kind === "language" && lf.map(x => x.kind).join() === "language,language,language,currency,region,subregion", "links come in a steady order, languages first");
ok(lf.find(x => x.value === "French").others === 2 && FL.linksFor("NZ").find(x => x.kind === "region").others === 0, "others counts; unshared values kept with 0");
const rel = FL.related("FR", 5); ok(rel[0].iso2 === "BE" && rel.map(r => r.iso2).join() === "BE,DE,CA", "closest relatives first (Belgium shares French + euro + region): " + rel.map(r => r.iso2));
ok(FL.related("NZ").map(r => r.iso2).join() === "CA" && FL.related("ZZ").length === 0, "relatives via a shared language; unknown country is fine");
ok(FL.related("FR", 1).length === 1, "limit respected");
// ---- the real generated data
const real = JSON.parse(fs.readFileSync(path.join(root, "data/factbook-links.json"), "utf8")); FL.fromData(real);
const isos = Object.keys(real.countries); ok(isos.length >= 190, "covers the world: " + isos.length);
for (const i of isos) { const c = real.countries[i]; ok(/^[A-Z]{2}$/.test(i) && c.n && c.r && Array.isArray(c.l), "well formed: " + i); ok(fs.existsSync(path.join(root, "data/countries", i.toLowerCase() + ".json")), "has a country file: " + i); }
ok(FL.matching("language", "French").some(m => m.iso2 === "FR") && FL.matching("language", "French").some(m => m.iso2 === "CA") && FL.matching("language", "French").length > 15, "French is shared widely");
ok(FL.matching("currency", "EUR").some(m => m.iso2 === "DE") && FL.matching("currency", "EUR").length >= 18, "the euro is shared");
ok(real.countries.ZW.c === "ZWG", "Zimbabwe uses the Zimbabwe Gold");
for (const i of ["FR", "BR", "JP", "KE", "AU"]) ok(FL.linksFor(i).length >= 3 && FL.related(i, 5).length >= 1, "real country has links and relatives: " + i);
// every country's file agrees with the links table (so the two never drift apart)
for (const i of isos.slice(0, 250)) { const f = JSON.parse(fs.readFileSync(path.join(root, "data/countries", i.toLowerCase() + ".json"), "utf8")); const cur = f.currency || (f.currencies && f.currencies[0]); const code = cur && cur.code; if (code) ok(real.countries[i].c === code, i + " currency matches its country file (" + code + " vs " + real.countries[i].c + ")"); }
console.log("factbook-links: " + n + " checks passed");
