// Build data/map-cities.json: every country's capital plus curated major cities, with a zoom tier.
// Usage (repo root): node scripts/build-map-cities.mjs
// Tier 1 = shown on the fully zoomed-out world map, 2 = other capitals (mid zoom), 3 = more cities (zoomed in), 4 = small cities (zoomed in close).
// Rows: { id, n(ame), c(ountry), la, lo, t(ier), k: "cap"|"city", i?: 1 }  i = small island nation or microstate capital (the map ringsit so it is never hidden).
import fs from "node:fs";
// Real capital coordinates (the country files only hold rough centroids for most capitals).
const CAPITALS = JSON.parse(fs.readFileSync("scripts/capitals.json", "utf8"));
const extra = JSON.parse(fs.readFileSync("scripts/extra-cities.json", "utf8"));
const ISLANDS = new Set("MV SC MT SG BH KM CV ST MU BB AG DM GD KN LC VC FJ WS TO KI FM MH NR PW TV SB VU AD LI MC SM VA CY BN TT".split(" "));
const known = new Set(fs.readdirSync("data/countries").map(f => f.slice(0, 2).toUpperCase()));
const slug = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const out = [], byIso = {};
function add(c) {
  const list = byIso[c.c] || (byIso[c.c] = []);
  const dup = list.find(o => Math.abs(o.la - c.la) < 0.3 && Math.abs(o.lo - c.lo) < 0.3);
  if (dup) { dup.t = Math.min(dup.t, c.t); if (c.k === "cap") dup.k = "cap"; if (c.k === "cap") dup.n = c.n; return; }
  list.push(c); out.push(c);
}
for (const f of fs.readdirSync("data/countries").sort()) {
  const j = JSON.parse(fs.readFileSync("data/countries/" + f, "utf8"));
  const iso = j.iso2, capName = j.capital.name;
  let la = j.capital.lat, lo = j.capital.lng;
  if (CAPITALS[iso]) [la, lo] = CAPITALS[iso];
  else console.warn("no real capital coordinates for " + iso);
  const big = (j.population && j.population.exact) >= 60e6;
  add({ id: "c-" + iso.toLowerCase() + "-" + slug(capName), n: capName, c: iso, la: +la.toFixed(3), lo: +lo.toFixed(3), t: big ? 1 : 2, k: "cap" });
  for (const m of (j.majorCities || [])) if (m.name !== capName && !(m.lat === j.capital.lat && m.lng === j.capital.lng)) add({ id: "c-" + iso.toLowerCase() + "-" + slug(m.name), n: m.name, c: iso, la: +m.lat.toFixed(3), lo: +m.lng.toFixed(3), t: 3, k: "city" });
}
const more = fs.readFileSync("scripts/extra-cities-2.txt", "utf8").split("\n").filter(l => l && l[0] !== "#").map(l => { const [c, n, la, lo, t] = l.split("|"); return [n, c, +la, +lo, +t]; });
for (const [n, c, la, lo, t] of extra.concat(more)) { if (!known.has(c)) { console.warn("skipping " + n + ": no country " + c); continue; } }
for (const [n, c, la, lo, t] of extra.concat(more)) if (known.has(c)) add({ id: "c-" + c.toLowerCase() + "-" + slug(n), n, c, la, lo, t, k: "city" });
for (const o of out) if (o.k === "cap" && ISLANDS.has(o.c)) o.i = 1;
out.sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
const countries = new Set(out.map(o => o.c));
fs.writeFileSync("data/map-cities.json", JSON.stringify({ v: 1, cities: out }));
console.log(out.length + " cities, " + countries.size + " countries; tier1=" + out.filter(o => o.t === 1).length + " tier2=" + out.filter(o => o.t === 2).length + " tier3=" + out.filter(o => o.t === 3).length + " tier4=" + out.filter(o => o.t === 4).length + " islands=" + out.filter(o => o.i).length);
