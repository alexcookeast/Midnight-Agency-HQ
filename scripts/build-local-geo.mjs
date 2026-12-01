// Build data/local-geo.json: per-city coast class + nearest major river, from data/geo/land.json and data/geo/rivers.json.
//   node scripts/build-local-geo.mjs
// "c" = coastal (open water within RADIUS km), "i" = inland, "s" = island (almost all surrounding samples are water).
import fs from "node:fs"; import vm from "node:vm";
const RADIUS = 60, BEARINGS = 16, RIVER_KM = 35, D2R = Math.PI / 180;
const land = JSON.parse(fs.readFileSync("data/geo/land.json", "utf8")).countries.flatMap(c => c.rings.map(r => { const xs = [], ys = []; for (let i = 0; i < r.length; i += 2) { xs.push(r[i]); ys.push(r[i + 1]); } return { xs, ys, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) }; }));
const rivers = JSON.parse(fs.readFileSync("data/geo/rivers.json", "utf8")).rivers;
function inRing(R, x, y) { if (x < R.minX || x > R.maxX || y < R.minY || y > R.maxY) return false; let c = false; for (let i = 0, j = R.xs.length - 1; i < R.xs.length; j = i++) if ((R.ys[i] > y) !== (R.ys[j] > y) && x < (R.xs[j] - R.xs[i]) * (y - R.ys[i]) / (R.ys[j] - R.ys[i]) + R.xs[i]) c = !c; return c; }
const isLand = (x, y) => { for (const R of land) if (inRing(R, x, y)) return true; return false; };
const km = (la1, lo1, la2, lo2) => { const a = Math.sin((la2 - la1) * D2R / 2) ** 2 + Math.cos(la1 * D2R) * Math.cos(la2 * D2R) * Math.sin((lo2 - lo1) * D2R / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(a))); };
function riverNear(la, lo) { let best = null, bd = Infinity; for (const rv of rivers) for (let i = 0; i < rv.r.length; i += 2) { const d = km(la, lo, rv.r[i + 1], rv.r[i]); if (d < bd) { bd = d; best = rv.n; } // also test midpoints so long straight segments are not missed
    if (i + 2 < rv.r.length) { const d2 = km(la, lo, (rv.r[i + 1] + rv.r[i + 3]) / 2, (rv.r[i] + rv.r[i + 2]) / 2); if (d2 < bd) { bd = d2; best = rv.n; } } } return bd <= RIVER_KM ? best : null; }
function classify(la, lo) {
  let water = 0; const dLat = RADIUS / 111.2;
  for (let b = 0; b < BEARINGS; b++) { const a = b * 2 * Math.PI / BEARINGS, y = la + dLat * Math.cos(a), x = lo + dLat * Math.sin(a) / Math.max(0.2, Math.cos(la * D2R)); if (!isLand(x, y)) water++; }
  if (water >= BEARINGS - 2) return "s"; return water >= 1 ? "c" : "i";
}
const ctx = { window: {}, globalThis: null }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ["js/ma-config.js", "js/world-factbook.js"]) vm.runInContext(fs.readFileSync(f, "utf8"), ctx);
const g = {}, place = (id, la, lo, forced) => { if (la == null || lo == null) return; const c = forced || classify(la, lo); g[id] = [c, riverNear(la, lo)]; };
for (const p of ctx.WorldFactbook.PLACES) place(p.id, p.lat, p.lon, p.sceneType === "harbor" ? "c" : null);
for (const c of JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities) place(c.id, c.la, c.lo, c.isl ? "s" : null);
const out = { v: 1, radiusKm: RADIUS, g }; fs.writeFileSync("data/local-geo.json", JSON.stringify(out));
const n = { c: 0, i: 0, s: 0 }; Object.values(g).forEach(r => n[r[0]]++);
console.log("local-geo.json", fs.statSync("data/local-geo.json").size, "bytes;", Object.keys(g).length, "places:", JSON.stringify(n), "| with river:", Object.values(g).filter(r => r[1]).length);
for (const id of ["kansas-city", "c-us-kansas-city", "new-york", "winnipeg", "toronto", "mexico-city", "c-us-san-diego", "anchorage"]) if (g[id]) console.log(" ", id, JSON.stringify(g[id]));
