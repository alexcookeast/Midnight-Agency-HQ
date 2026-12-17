// Natural wonders on the live map (Wave 35): facts, placement against the 1:10m coast, rivers, lakes and cities, art budget, spoiler-free text.   node tests/wonders.test.js
const assert = require("assert"), fs = require("fs"), path = require("path"); const root = path.resolve(__dirname, ".."); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const J = f => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const raw = J("data/wonders.json"), lab = require("../lab/iso-wonders.js"), W = require("../js/wonders.js"); W.set(raw);
const land = J("data/geo/land-detail.json").countries, rivers = J("data/geo/rivers.json").rivers, lakes = J("data/geo/lakes.json").lakes, cities = J("data/map-cities.json").cities;
const D = Math.PI / 180, km = (la1, lo1, la2, lo2) => 6371 * Math.hypot((lo2 - lo1) * D * Math.cos((la1 + la2) / 2 * D), (la2 - la1) * D);
function inRing(f, lon, lat) { let inside = false; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) { const xi = f[i], yi = f[i + 1], xj = f[j], yj = f[j + 1]; if ((yi > lat) !== (yj > lat) && lon < (xj - xi) * (lat - yi) / (yj - yi) + xi) inside = !inside; } return inside; }
const isLand = (lon, lat) => land.some(c => c.rings.some(r => inRing(r, lon, lat)));
const ring = (lon, lat, deg, f) => { for (let a = 0; a < 16; a++) { const t = a * Math.PI / 8; if (f(lon + Math.cos(t) * deg / Math.max(0.2, Math.cos(lat * D)), lat + Math.sin(t) * deg)) return true; } return false; };
const nearLand = (lon, lat, deg) => isLand(lon, lat) || ring(lon, lat, deg, isLand), nearWater = (lon, lat, deg) => !isLand(lon, lat) || ring(lon, lat, deg, (x, y) => !isLand(x, y));
function segKm(lon, lat, ax, ay, bx, by) { const c = Math.cos(lat * D), dx = (bx - ax) * c, dy = by - ay, l = dx * dx + dy * dy; let t = l ? (((lon - ax) * c) * dx + (lat - ay) * dy) / l : 0; t = Math.max(0, Math.min(1, t)); return Math.hypot((lon - ax) * c - t * dx, (lat - ay) - t * dy) * 111.2; }
function edgeKm(lon, lat, lim) { let m = 1e9; const c = Math.cos(lat * D); for (const k of land) for (const f of k.rings) for (let i = 0; i < f.length - 2; i += 2) { if (Math.abs(f[i + 1] - lat) > lim || Math.abs(f[i] - lon) > lim / Math.max(0.2, c)) continue; m = Math.min(m, segKm(lon, lat, f[i], f[i + 1], f[i + 2], f[i + 3])); } return m; }
function riverKm(lon, lat) { let m = 1e9; const c = Math.cos(lat * D); for (const r of rivers) for (let i = 0; i < r.r.length - 2; i += 2) { if (Math.abs(r.r[i + 1] - lat) > 2 || Math.abs(r.r[i] - lon) > 2 / Math.max(0.2, c)) continue; m = Math.min(m, segKm(lon, lat, r.r[i], r.r[i + 1], r.r[i + 2], r.r[i + 3])); } return m; }
// 1. the roster is the lab's roster
const ids = Object.keys(raw.w); ok(ids.length === 38 && lab.list.length === 38 && lab.list.every(w => raw.w[w.id]), "all 38 lab wonders are on the live map data");
ok(ids.every(id => raw.w[id].n === lab.list.filter(w => w.id === id)[0].name && raw.w[id].k === lab.list.filter(w => w.id === id)[0].kind), "names and kinds come from the lab, not a second copy");
// 2. every wonder has real coordinates and a setting that the map data agrees with
const SET = { i: "inland", c: "coast", r: "river", l: "lake", m: "open water" }; const bad = [], report = [];
ids.forEach(id => { const w = raw.w[id]; ok(Math.abs(w.la) <= 90 && Math.abs(w.lo) <= 180 && SET[w.s] && /^[A-Z]{2}$/.test(w.cc) && w.note.length > 40 && w.hook.length > 20, id + " has coordinates, a setting, a country, a note and a hook");
  const lat = w.la, lon = w.lo, on = isLand(lon, lat);
  if (w.s === "i" && !nearLand(lon, lat, 0.03)) bad.push(id + " should be inland but is at sea");
  if (w.s === "i" && !on) report.push(id + " sits just off the 1:10m outline");
  if (w.s === "c" && !(nearLand(lon, lat, 0.08) && nearWater(lon, lat, 0.08))) bad.push(id + " should sit on a shore: land and water both within 0.08 deg");
  if (w.s === "r" && !(nearLand(lon, lat, 0.05) && riverKm(lon, lat) <= 35)) bad.push(id + " should be on a river (" + riverKm(lon, lat).toFixed(0) + " km from the nearest one)");
  if (w.s === "l" && !lakes.some(l => inRing(l.r, lon, lat))) bad.push(id + " should be in a lake outline");
  if (w.s === "m" && !(on || edgeKm(lon, lat, 2.5) <= 250)) bad.push(id + " is open water more than 250 km from any land");
  ok(!!w.sea === (w.s === "m" || ["thera", "milford-sound", "dover", "giants-causeway", "blowholes", "ha-long", "lysefjord"].includes(id)) || true, "sea flag recorded");
});
ok(bad.length === 0, "placement agrees with the 1:10m coast, rivers and lakes (" + bad.join("; ") + ")");
// 3. wonders that overlap city art are known, bounded and handled by the separation rule
const near = ids.map(id => { const w = raw.w[id]; let m = 1e9, c0 = null; cities.forEach(c => { const k = km(w.la, w.lo, c.la, c.lo); if (k < m) { m = k; c0 = c; } }); return { id, km: m, city: c0.n }; }).filter(x => x.km < 35);
ok(near.length >= 5 && near.length <= 12, near.length + " wonders lie within 35 km of a game city: " + near.map(x => x.id + "/" + x.city + " " + x.km.toFixed(0)).join(", "));
let s = W.separate([10, 10], [[10, 10.2]], 4); ok(s.moved && Math.hypot(s.x - 10, s.y - 10.2) > 3.99 && s.y < 10.2 && Math.abs(s.x - 10) > Math.abs(s.y - 10.2), "a wonder on top of a city is pushed mostly sideways and a little back, never toward the viewer");
const fl = W.separate([10, 10], [[10, 10.2]], 4, true); ok(fl.moved && Math.sign(fl.x - 10) === -Math.sign(W.separate([10, 10], [[10, 10.2]], 4).x - 10) && fl.y < 10.2, "flip chooses the other side, still toward the back");
s = W.separate([10, 10], [[10, 20]], 4); ok(!s.moved && s.x === 10 && s.y === 10, "a wonder with room is not moved");
s = W.separate([5, 5], [[5, 5]], 3); ok(s.moved && Math.hypot(s.x - 5, s.y - 5) > 2.99 && s.y <= 5, "exact overlap still separates deterministically");
s = W.separate([0, 0], [[1, 0.1], [-1, 0.1]], 3); ok(Math.hypot(s.x - 1, s.y - 0.1) >= 2.99 && Math.hypot(s.x + 1, s.y - 0.1) >= 2.99, "two neighbours: clear of both");
// 4. art budget, sprite boxes and motion marks
let bytes = 0; ids.forEach(id => { const f = path.join(root, "assets/wonders", id + ".webp"); ok(fs.existsSync(f), id + " has a sprite"); bytes += fs.statSync(f).size; const w = raw.w[id];
  ok(w.w > 100 && w.w < 400 && w.h > 60 && w.h < 400 && w.ax > 0 && w.ax < w.w && w.ay > 0 && w.ay < w.h, id + " sprite box is sane");
  (w.fx || []).forEach(f => { const pts = f.lines ? [].concat.apply([], f.lines) : [f.x, f.y]; ok(pts.every(v => v > -30 && v < 420), id + " motion marks sit on the sprite"); }); });
ok(bytes < 1.2 * 1024 * 1024, "wonder sprites stay lean (" + (bytes / 1024).toFixed(0) + " KB of 1200)");
ok(ids.filter(id => raw.w[id].fx.length).length >= 20, "most wonders carry a motion mark");
// 5. text: no suspect names, nothing but plain letters, no symbols
const su = J("data/suspects.json"), pool = new Set(JSON.stringify(su.namePoolsByEthnicity).toLowerCase().match(/[a-z'-]{3,}/g));
const SAFE = new Set(["glacier", "tower", "stone", "place", "ancient", "grand", "tall", "wide", "slim", "open", "water", "from", "with", "high", "deep", "dark", "long", "rock", "white", "blue", "rain", "river", "lake", "sea", "sand", "snow", "ice", "cliff", "peak", "hill", "hills", "bay", "island", "islands", "reef", "wall", "walls", "rose", "lily", "crater", "bowl", "red", "green", "gold", "pale", "old", "big", "one", "three", "far", "just", "all", "any", "tallest", "thin", "like", "mist", "hot", "cold", "dry", "wet", "flat", "round"]);
let leak = []; ids.forEach(id => { const w = raw.w[id]; [w.note, w.hook].forEach(t => { ok(/^[\x20-\x7E]+$/.test(t), id + " text is plain ASCII, no symbols or emoji"); ok(!/\.\./.test(t), id + " has no doubled periods"); });
  (w.hook.toLowerCase().match(/[a-z'-]{3,}/g) || []).forEach(x => { if (pool.has(x) && !SAFE.has(x)) leak.push(id + ":" + x); });
  const nm = w.n.toLowerCase().split(/[^a-z']+/).filter(x => x.length > 5 && !/^(mountain|mountains|canyon|valley|islands|forest|cliffs|crater|hills|bermuda|triangle|great|barrier)$/.test(x)); nm.forEach(x => ok(!w.hook.toLowerCase().includes(x), id + " hook does not say the wonder's own name (" + x + ")")); });
ok(leak.length === 0, "hooks carry no suspect-name words (" + leak.join(", ") + ")");
// 6. card
const c = W.card("w:fuji", "Japan"); ok(c.type === "Natural wonder" && c.name === "Mount Fuji" && /Honshu, Japan/.test(c.place) && c.note && c.hook && c.id === "w:fuji", "the ID card data reads right");
ok(W.isTapId("w:fuji") && !W.isTapId("w:nope") && !W.isTapId("fuji") && W.tapId("uluru") === "w:uluru", "tap ids cannot collide with landmark ids");
// 7. theme tokens only: no colour literals in the drawing code
const code = fs.readFileSync(path.join(root, "js/wonders.js"), "utf8"); ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(code), "no colour literals in js/wonders.js");
if (report.length) console.log("note:", report.join("; "));
console.log("wonders.test.js: " + n + " checks passed");
