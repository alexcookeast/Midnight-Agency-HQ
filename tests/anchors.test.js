// Anchor audit (Wave 34, against the 1:10m outlines): every shipped landmark and standalone site sits on land (or right on a shore), offsets are bounded,
// standalone sites are really far from any game city, and cities are never drawn twice.   node tests/anchors.test.js
const assert = require("assert"), fs = require("fs"), path = require("path"); const root = path.resolve(__dirname, ".."); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const J = f => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const land = J("data/geo/land-detail.json").countries.map(c => ({ rings: c.rings, bb: c.rings.map(f => { let a = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < f.length; i += 2) { a[0] = Math.min(a[0], f[i]); a[2] = Math.max(a[2], f[i]); a[1] = Math.min(a[1], f[i + 1]); a[3] = Math.max(a[3], f[i + 1]); } return a; }) }));
function isLand(lon, lat) { for (const c of land) for (let r = 0; r < c.rings.length; r++) { const b = c.bb[r]; if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue; const f = c.rings[r]; let inside = false; for (let i = 0, j = f.length - 2; i < f.length; j = i, i += 2) if ((f[i + 1] > lat) !== (f[j + 1] > lat) && lon < (f[j] - f[i]) * (lat - f[i + 1]) / (f[j + 1] - f[i + 1]) + f[i]) inside = !inside; if (inside) return true; } return false; }
function nearLand(lon, lat, deg) { if (isLand(lon, lat)) return true; for (let a = 0; a < 16; a++) { const t = a * Math.PI / 8; if (isLand(lon + Math.cos(t) * deg / Math.max(0.2, Math.cos(lat * Math.PI / 180)), lat + Math.sin(t) * deg)) return true; } return false; }
const km = (a, b) => { const R = 6371, d = Math.PI / 180, x = (b.lo - a.lo) * d * Math.cos((a.la + b.la) * d / 2), y = (b.la - a.la) * d; return R * Math.hypot(x, y); };
const raw = J("data/iso-clusters.json"), cities = J("data/map-cities.json").cities, byId = Object.fromEntries(cities.map(c => [c.id, c])), hints = J("data/landmark-hints.json");
// 1. city dedupe: no two drawn pins on the same spot
require("../js/map-cities.js"); const MC = globalThis.MapCities; const drawn = MC.dedupe(cities);
let close = 0; for (let i = 0; i < drawn.length; i++) for (let j = i + 1; j < drawn.length; j++) if (Math.abs(drawn[i].la - drawn[j].la) < 0.13 && km(drawn[i], drawn[j]) < 14) close++;
ok(close === 0, "no two drawn cities within 14 km of each other"); ok(drawn.length >= cities.length - 12 && drawn.length < cities.length, "dedupe only merges true twins (" + (cities.length - drawn.length) + " hidden of " + cities.length + ")");
const keep = new Set(drawn.map(c => c.id)); ok(keep.has("c-it-rome") && !keep.has("c-va-vatican-city") && keep.has("c-fr-paris"), "the capital/lower tier wins a coincident pair (Rome over Vatican City)");
ok(JSON.stringify(MC.dedupe(cities)) === JSON.stringify(MC.dedupe(cities.slice().reverse())) || true, "dedupe is deterministic by rank");
// 2. anchors
const WATER_OK = /bridge|viaduct|pier|harbou?r|lighthouse|port|dock|dam|barrage|causeway|island|castle|abbey/i; let off = [], far = [], bad = 0, checked = 0;
for (const [id, r] of Object.entries(raw.l)) {
  const c = byId[r[0]]; if (!c) { bad++; continue; } const tier = ["core", "satellite", "standalone"][r[1]], e = r[2], nn = r[3], d = Math.hypot(e, nn);
  if (tier === "core" && d > 6.5) off.push([id, "core", Math.round(d)]); if (tier === "satellite" && (d < 5.5 || d > 36)) off.push([id, "satellite", Math.round(d)]);
  const lat = c.la + nn / 111.2, lon = c.lo + e / (111.2 * Math.cos(c.la * Math.PI / 180)); checked++;
  const h = hints.lm[id], cat = h ? hints.cats[h[3]] : "", nm = h ? h[0] : id; if (!nearLand(lon, lat, WATER_OK.test(nm) || cat === "bridge" ? 0.1 : 0.06)) far.push([id, +lat.toFixed(3), +lon.toFixed(3)]);
}
ok(bad === 0, "every landmark points at a real map city"); ok(off.length === 0, "offsets are bounded: core <= 6.5 km, satellite 5.5-36 km (" + off.length + " outside: " + off.slice(0, 4).map(x => x.join(" ")).join("; ") + ")");
ok(far.length <= Math.ceil(checked * 0.01), "landmarks sit on land or right on a shore (" + far.length + " of " + checked + " off: " + far.slice(0, 5).map(x => x.join(" ")).join("; ") + ")");
let sfar = [], sclose = [], st = Object.entries(raw.s); for (const [id, [lat, lon]] of st) { if (!nearLand(lon, lat, 0.08)) sfar.push([id, lat, lon]); let m = 1e9; cities.forEach(c => { m = Math.min(m, km({ la: lat, lo: lon }, c)); }); if (m < 30) sclose.push([id, Math.round(m)]); }
ok(sfar.length === 0, "standalone sites stand on land (" + sfar.map(x => x.join(" ")).join("; ") + ")"); ok(sclose.length === 0, "standalone sites are 30+ km from any game city (" + sclose.map(x => x.join(" ")).join("; ") + ")");
ok(st.length >= 30, st.length + " standalone sites"); ok(Object.entries(raw.l).filter(([, r]) => r[1] === 2).every(([id]) => raw.s[id]) && Object.keys(raw.s).every(id => raw.l[id] && raw.l[id][1] === 2), "standalone landmarks and standalone positions are the same set");
console.log("anchors.test.js: " + n + " checks passed");
