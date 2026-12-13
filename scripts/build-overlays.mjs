// Build data/geo/admin1.json (state/province lines + labels) and data/geo/rivers.json for the Command Desk map.
//   node scripts/build-overlays.mjs                       -> uses the hand-authored simplified set in scripts/geo-src/overlays-src.mjs
//   node scripts/build-overlays.mjs --admin1 ne_10m_admin_1_states_provinces_lines.geojson --rivers ne_10m_rivers_lake_centerlines.geojson [--tol 0.12]
//     -> converts real Natural Earth GeoJSON (public domain) to the same compact format, simplified with Douglas-Peucker.
//   add --lakes ne_50m_lakes.geojson (1:50m lake polygons, e.g. the Great Lakes) to replace the hand-authored water bodies in data/geo/lakes.json.
//      Lakes are painted over the land fill as water with a shoreline; thin connecting rivers (St. Lawrence, Niagara, Detroit...) stay as drawn channels.
import fs from "node:fs";
import { ADMIN1_LINES, ADMIN1_LABELS, RIVERS } from "./geo-src/overlays-src.mjs";
import { LAKES, CHANNELS } from "./geo-src/lakes-src.mjs";
const arg = n => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : null; };
const TOL = Number(arg("tol") || 0.12);
const flat = pts => pts.flatMap(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]);
function dp(pts, tol) {
  if (pts.length < 3) return pts; const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
  while (st.length) { const [a, b] = st.pop(); let m = 0, mi = -1; const [ax, ay] = pts[a], [bx, by] = pts[b], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) { const [px, py] = pts[i]; const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0; const d = Math.hypot(px - ax - t * dx, py - ay - t * dy); if (d > m) { m = d; mi = i; } }
    if (m > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
  return pts.filter((_, i) => keep[i]);
}
function lines(geo, filter) {
  const out = [];
  for (const f of geo.features || []) {
    if (filter && !filter(f.properties || {})) continue; const g = f.geometry; if (!g) continue;
    const parts = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
    for (const p of parts) { const s = dp(p, TOL); if (s.length > 1) out.push({ n: (f.properties && (f.properties.name || f.properties.NAME)) || "", pts: s }); }
  }
  return out;
}
let admin = { v: 1, lines: ADMIN1_LINES.map(flat), labels: ADMIN1_LABELS }, rivers = { v: 1, rivers: RIVERS.map(([n, p]) => ({ n, r: flat(p) })) };
if (arg("admin1")) { const keep = new Set(["US", "CA"]); admin.lines = lines(JSON.parse(fs.readFileSync(arg("admin1"), "utf8")), p => keep.has(p.adm0_a3 === "USA" ? "US" : p.adm0_a3 === "CAN" ? "CA" : p.iso_a2)).map(l => flat(l.pts)); }
if (arg("rivers")) { const named = new Set(RIVERS.map(r => r[0].toLowerCase())); rivers.rivers = lines(JSON.parse(fs.readFileSync(arg("rivers"), "utf8")), p => (p.scalerank == null || p.scalerank <= Number(process.env.RIVER_RANK || 5)) || named.has(String(p.name || "").toLowerCase())).map(l => ({ n: l.n, r: flat(l.pts) })); }
const ring = pts => { const o = dp(pts, TOL / 2); return flat(o); };
let water = { v: 1, lakes: LAKES.map(([n, p]) => ({ n, r: flat(p) })), channels: CHANNELS.map(([n, w, p]) => ({ n, w, r: flat(p) })) };
if (arg("lakes")) { // Natural Earth lakes: polygons / multipolygons; keep big lakes (scalerank <= 3) anywhere, and every lake in North America's Great Lakes region
  const geo = JSON.parse(fs.readFileSync(arg("lakes"), "utf8")), out = [];
  for (const f of geo.features || []) { const p = f.properties || {}, g = f.geometry; if (!g) continue; const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const poly of polys) { const outer = poly[0], lon = outer[0][0], lat = outer[0][1], great = lon > -93 && lon < -75 && lat > 41 && lat < 49.5; if ((p.scalerank != null && p.scalerank > 3) && !great) continue; const r = ring(outer); if (r.length >= 8) out.push({ n: p.name || p.NAME || "", r }); } }
  water.lakes = out; }
fs.writeFileSync("data/geo/lakes.json", JSON.stringify(water));
fs.writeFileSync("data/geo/admin1.json", JSON.stringify(admin)); fs.writeFileSync("data/geo/rivers.json", JSON.stringify(rivers));
console.log("lakes.json", fs.statSync("data/geo/lakes.json").size, "bytes;", water.lakes.length, "lakes,", water.channels.length, "channels |", "admin1.json", fs.statSync("data/geo/admin1.json").size, "bytes;", admin.lines.length, "lines |", "rivers.json", fs.statSync("data/geo/rivers.json").size, "bytes;", rivers.rivers.length, "rivers");
