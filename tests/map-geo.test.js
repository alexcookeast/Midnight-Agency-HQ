// Run from the repo root:  node tests/map-geo.test.js   (land shapes, Western Sahara, cities, zoom tiers, time-zone offsets)
const fs = require("fs"), vm = require("vm"), assert = require("assert"); global.window = global; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const J = f => JSON.parse(fs.readFileSync(f, "utf8"));
for (const f of ["js/map-cities.js", "js/timezones.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
const land = J("data/geo/land.json").countries, by = i => land.find(c => c.iso2 === i);
const inRing = (x, y, r) => { let o = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) o = !o; } return o; };
const inC = (i, x, y) => (by(i) ? by(i).rings : []).some(r => inRing(x, y, r));

// ---- land shapes are sound
for (const c of land) for (const r of c.rings) { ok(r.length >= 6 && r.length % 2 === 0, (c.iso2 || c.name) + ": ring has 3+ points"); for (let i = 0; i < r.length; i += 2) ok(r[i] >= -180 && r[i] <= 180 && r[i + 1] >= -90 && r[i + 1] <= 90, "coordinates on the globe"); }
ok(!land.some(c => c.name === "Western Sahara"), "Western Sahara is no longer an unnamed shape");
ok(land.every(c => c.iso2 || c.name), "every shape is tagged or named");
const isos = land.filter(c => c.iso2).map(c => c.iso2); ok(new Set(isos).size === isos.length, "one shape per country code");
// ---- Western Sahara / Morocco / Mauritania
ok(by("EH") && by("MA") && by("MR") && by("DZ"), "EH, MA, MR, DZ all drawn");
ok(inC("EH", -13, 25) && inC("EH", -14.5, 23.5) && inC("EH", -10, 26.5) && inC("EH", -14, 25.5), "Western Sahara covers the Sahrawi land, east and west of the berm");
ok(!inC("MA", -13, 25) && !inC("MA", -14.5, 23.5) && inC("MA", -9, 31) && inC("MA", -7, 33.5) && inC("MA", -10, 28.5), "Morocco keeps its own land but not Western Sahara's");
ok(inC("MR", -12, 20) && !inC("MR", -13, 25) && !inC("EH", -12, 20), "Mauritania is south of Western Sahara");
let overlap = 0; for (let x = -18; x <= -1; x += 0.25) for (let y = 20; y <= 36; y += 0.25) { const a = ["EH", "MA", "MR"].filter(i => inC(i, x, y)); if (a.length > 1) overlap++; } ok(overlap === 0, "no point is claimed by two of EH/MA/MR: " + overlap);
const vs = i => new Set(by(i).rings.flatMap(r => r.map((v, k) => k % 2 ? null : v + "," + r[k + 1]).filter(Boolean)));
const shared = (a, b) => [...vs(a)].filter(v => vs(b).has(v)).length;
ok(shared("EH", "MA") >= 2 && shared("EH", "MR") >= 4 && shared("EH", "DZ") >= 1, "the three borders share exact points (no gap): " + [shared("EH", "MA"), shared("EH", "MR"), shared("EH", "DZ")]);
// ---- neighbours that touch share their border points (no hairline gaps)
const all = new Map(); land.forEach((c, ci) => c.rings.forEach(r => { for (let i = 0; i < r.length; i += 2) { const k = r[i] + "," + r[i + 1]; if (!all.has(k)) all.set(k, new Set()); all.get(k).add(ci); } }));
const cnt = {}; for (const s of all.values()) { const a = [...s]; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) { const k = a[i] + "-" + a[j]; cnt[k] = (cnt[k] || 0) + 1; } }
const pairs = Object.keys(cnt).filter(k => cnt[k] >= 2); ok(pairs.length > 150, "plenty of land borders are shared exactly: " + pairs.length);
let loose = 0; for (const k of pairs) { const [a, b] = k.split("-").map(Number); for (const r of land[a].rings) for (let i = 0; i < r.length; i += 2) { const key = r[i] + "," + r[i + 1]; if (all.get(key).size > 1) continue; for (const [sk, set] of all) { if (set.has(b) && !set.has(a)) { const [x, y] = sk.split(",").map(Number); if (Math.hypot(x - r[i], y - r[i + 1]) < 0.12 && Math.hypot(x - r[i], y - r[i + 1]) > 0) loose++; } } } }
ok(loose < 40, "almost no border point sits just beside a neighbour's point: " + loose);
// ---- Western Sahara has a full entry everywhere
const idx = J("data/factbook-index.json").countries, full = J("data/world-factbook.min.json").countries, tz = J("data/timezones.json").zones, links = J("data/factbook-links.json").countries, eh = J("data/countries/eh.json");
ok(idx.EH && full.EH && tz.EH && links.EH && eh.iso2 === "EH" && eh.name === "Western Sahara", "EH in index, factbook, time zones, links, country file");
ok(fs.existsSync("assets/flags/eh.svg") && /<svg/.test(fs.readFileSync("assets/flags/eh.svg", "utf8")), "flag file");
ok(tz.EH[0][0] === "Africa/El_Aaiun" && (() => { try { new Intl.DateTimeFormat("en", { timeZone: tz.EH[0][0] }); return true; } catch (e) { return false; } })(), "time zone is a real IANA zone");
ok(eh.borders.join() === "MAR,DZA,MRT" && J("data/countries/ma.json").borders.includes("ESH") && J("data/countries/mr.json").borders.includes("ESH"), "neighbours list it");
const cities = J("data/map-cities.json").cities; ok(cities.some(c => c.c === "EH" && c.k === "cap" && c.n === "Laayoune"), "Laayoune is on the map");
// ---- cities: lean, tiered, unique
ok(cities.length >= 500 && cities.length <= 1500, "city count in range: " + cities.length);
ok(fs.statSync("data/map-cities.json").size < 120000, "payload stays small: " + fs.statSync("data/map-cities.json").size);
const keys = new Set(["id", "n", "c", "la", "lo", "t", "k", "i"]); ok(cities.every(c => Object.keys(c).every(k => keys.has(k))), "only essential fields");
ok(new Set(cities.map(c => c.id)).size === cities.length, "ids unique");
const tiers = [1, 2, 3, 4].map(t => cities.filter(c => c.t === t).length); ok(tiers.every(x => x > 20) && tiers[3] > tiers[0] * 4, "four tiers, smaller cities are the most numerous: " + tiers); ok(tiers[0] <= 70, "world view stays uncluttered: " + tiers[0]);
ok(cities.every(c => c.k === "cap" || c.t >= 3 || c.t === 1), "non-capitals are tier 1 (world cities) or 3-4");
const small = cities.filter(c => c.t === 4); ok(small.length > 250 && small.every(c => c.k === "city"), "tier 4 holds small cities, never capitals");
ok(cities.filter(c => c.k === "cap").every(c => c.t <= 2), "capitals show by mid zoom");
const dist = (a, b) => Math.hypot(a.la - b.la, a.lo - b.lo); let crowd = 0; for (let a = 0; a < cities.length; a++) for (let b = a + 1; b < cities.length; b++) if (cities[a].c === cities[b].c && dist(cities[a], cities[b]) < 0.05) crowd++; ok(crowd === 0, "no duplicate places");
// ---- small island nations / microstates
const isl = cities.filter(c => c.i); const islIso = new Set(isl.map(c => c.c));
for (const i of ["MV", "SC", "MT", "SG", "BH", "KM", "CV", "ST", "MU", "BB", "AG", "DM", "GD", "KN", "LC", "VC", "FJ", "WS", "TO", "KI", "FM", "MH", "NR", "PW", "TV", "SB", "VU", "AD", "LI", "MC", "SM", "VA"]) ok(islIso.has(i), i + " capital is ringed");
ok(isl.every(c => c.k === "cap" && c.t <= 2), "ringed places are capitals shown by mid zoom"); ok(!islIso.has("US") && !islIso.has("FR") && !islIso.has("JP"), "big countries are not ringed");
// ---- zoom tiers
const T = MapCities.tierForZoom; ok(T(1) === 1 && T(0.7) === 1 && T(0.5) === 2 && T(0.32) === 2 && T(0.3) === 3 && T(0.2) === 3 && T(0.15) === 4 && T(0.125) === 4, "zoom tiers (Wave 38: home view shows tiers 1-2 only)");
let prev = 0; for (let k = 1; k >= 0.1; k -= 0.01) { const t = T(k); ok(t >= prev, "tiers never go back when zooming in"); prev = t; }
const places = MapCities.toPlaces(cities.filter(c => c.i).slice(0, 3), idx, null, []); ok(places.every(p => p.isl === true && p.tier <= 2), "island flag travels to the places the game uses");
// ---- time zone offsets for the map layer
Timezones.set(J("data/timezones.json")); const jun = Timezones.offsets(Date.UTC(2026, 5, 1)), mins = jun.map(o => o.min);
ok(mins.every((m, i) => i === 0 || m > mins[i - 1]), "offsets sorted and distinct"); ok([0, 60, 120, 330, 345, 540, -300].every(m => mins.includes(m)), "includes UTC, +1, +2, India, Nepal, Japan, US Eastern(DST -4 is -240): " + mins.slice(0, 12));
ok(Timezones.offsetMinutes("Asia/Kolkata") === 330 && Timezones.offsetMinutes("America/Halifax", Date.UTC(2026, 6, 1)) === -180 && Timezones.offsetMinutes("America/Halifax", Date.UTC(2026, 0, 15)) === -240 && Timezones.offsetMinutes("UTC") === 0 && Timezones.offsetMinutes("Not/AZone") === null, "offsetMinutes incl. daylight saving and bad zones");
ok(Timezones.offsetLabel(330) === "UTC+5:30" && Timezones.offsetLabel(-210) === "UTC-3:30" && Timezones.offsetLabel(0) === "UTC+0" && Timezones.offsetLabel(60) === "UTC+1" && Timezones.offsetLabel(765) === "UTC+12:45", "labels");
Timezones.set({}); ok(Timezones.offsets().length === 0, "no data, no offsets, no crash");
console.log("map-geo: " + n + " checks passed");
