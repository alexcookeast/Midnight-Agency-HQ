// Build data/local-geo.json: per-city coast class + nearest major river, from data/geo/land.json and data/geo/rivers.json.
//   node scripts/build-local-geo.mjs
// "c" = coastal (open water within RADIUS km), "i" = inland, "s" = island (almost all surrounding samples are water),
// "p" = port on a river (ships sail in from the sea), "l" = port on a great lake (no ocean coast).
// The outline is coarse (it misses Tokyo Bay, and counts some lakes and gaps as sea), so the OVERRIDES below, keyed
// "City|ISO2", are applied last to every place of that name.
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
const BY_NAME = {
  c: "Tokyo|JP Nagoya|JP Tianjin|CN Houston|US Saint_Petersburg|RU Murmansk|RU Patras|GR Trondheim|NO Puerto_Montt|CL Ushuaia|AR",
  p: "London|GB Antwerp|BE Hamburg|DE Bremen|DE Nantes|FR Bristol|GB Bordeaux|FR Glasgow|GB Guangzhou|CN Ho_Chi_Minh_City|VN Phnom_Penh|KH Kolkata|IN Yangon|MM Palembang|ID Basra|IQ Montreal|CA Quebec_City|CA Philadelphia|US Portland|US Manaus|BR Iquitos|PE Belém|BR Porto_Alegre|BR Rosario|AR Rostov-on-Don|RU",
  l: "Toronto|CA Chicago|US Detroit|US Duluth|US Thunder_Bay|CA Buffalo|US",
  i: "Vienna|AT Zurich|CH Vilnius|LT Tashkent|UZ Ashgabat|TM N'Djamena|TD Bangui|CF Kara|TG Lviv|UA Skopje|MK City_of_San_Marino|SM Vaduz|LI Podgorica|ME Nicosia|CY Luxembourg|LU Belmopan|BZ Ciudad_del_Este|PY Constantine|DZ Ganja|AZ Baguio|PH Gisenyi|RW Livingstone|ZM Victoria_Falls|ZW Tartu|EE Managua|NI Kuala_Lumpur|MY Ciudad_de_la_Paz|GQ Damascus|SY Bandung|ID Kyoto|JP San_José|CR San_Salvador|SV San_Pedro_Sula|HN Santa_Clara|CU Santiago|DO Santiago_de_Compostela|ES Caracas|VE León|NI Valencia|VE Mérida|MX Rome|IT Vatican_City|VA Seoul|KR Tirana|AL Bhubaneswar|IN Hat_Yai|TH Groningen|NL"
};
const OVERRIDES = {}; for (const [k, list] of Object.entries(BY_NAME)) for (const n of list.split(" ")) OVERRIDES[n.replace(/_/g, " ")] = k;
const used = new Set();
const ctx = { window: {}, globalThis: null }; ctx.window = ctx; ctx.globalThis = ctx; vm.createContext(ctx);
for (const f of ["js/ma-config.js", "js/world-factbook.js"]) vm.runInContext(fs.readFileSync(f, "utf8"), ctx);
const g = {}, place = (id, name, iso, la, lo, forced) => { if (la == null || lo == null) return; const key = name + "|" + iso; if (OVERRIDES[key]) used.add(key); g[id] = [OVERRIDES[key] || forced || classify(la, lo), riverNear(la, lo)]; };
for (const p of ctx.WorldFactbook.PLACES) place(p.id, p.city, p.iso2, p.lat, p.lon, p.sceneType === "harbor" ? "c" : null);
for (const c of JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities) place(c.id, c.n, c.c, c.la, c.lo, c.isl ? "s" : null);
const unused = Object.keys(OVERRIDES).filter(k => !used.has(k)); if (unused.length) console.log("overrides that matched no city:", unused.join(", "));
const out = { v: 1, radiusKm: RADIUS, g }; fs.writeFileSync("data/local-geo.json", JSON.stringify(out));
const n = { c: 0, i: 0, s: 0, p: 0, l: 0 }; Object.values(g).forEach(r => n[r[0]]++);
console.log("local-geo.json", fs.statSync("data/local-geo.json").size, "bytes;", Object.keys(g).length, "places:", JSON.stringify(n), "| with river:", Object.values(g).filter(r => r[1]).length);
for (const id of ["kansas-city", "c-us-kansas-city", "new-york", "winnipeg", "toronto", "mexico-city", "c-us-san-diego", "anchorage"]) if (g[id]) console.log(" ", id, JSON.stringify(g[id]));
