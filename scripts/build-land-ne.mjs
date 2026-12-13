// Build data/geo/land.json from real Natural Earth 1:50m country polygons (public domain, naturalearthdata.com).
// Usage: node scripts/build-land-ne.mjs path/to/ne_110m_admin_0_countries.geojson [tolDegrees=0.05] [fill_50m_countries.geojson]
//   The scale (110m / 50m) is read from the file name and written to land.json as "src". 1:110m has no shapes for 29 small playable
//   countries (Malta, Singapore, Monaco, Maldives...), so pass the 50m file as the optional 3rd argument to fill ONLY those in.
//   Get the file: github.com/nvkelso/natural-earth-vector -> geojson/ne_50m_admin_0_countries.geojson
// Output: { v:1, src:"ne_50m", countries:[ { iso2, rings:[ [lon,lat,lon,lat,...] ] } ] }  (2-decimal degrees)
// Countries are matched by ISO_A2_EH (falls back to ISO_A2, then ADM0_A3 via data/countries). Tiny islands are dropped unless they
// are the only land a country has (so Malta, Singapore, Tuvalu... stay). Douglas-Peucker keeps coastlines crisp but compact.
import fs from "node:fs";
const src = process.argv[2];
if (!src) { console.error("usage: node scripts/build-land-ne.mjs ne_50m_admin_0_countries.geojson [tol]"); process.exit(1); }
const TOL = Number(process.argv[3] || 0.05);
const MIN_AREA = Number(process.env.MIN_AREA || 0.04);   // square degrees: smaller islands are dropped unless they are a country's biggest piece
const geo = JSON.parse(fs.readFileSync(src, "utf8"));
const SRC = (src.match(/ne_(\d+m)_/) || [])[1] ? "ne_" + src.match(/ne_(\d+m)_/)[1] : "ne";
const fillSrc = process.argv[4] || null, filled = [];
const iso3to2 = {}, known = new Set();
const isoOf = p => [p.ISO_A2_EH, p.ISO_A2].find(v => v && v !== "-99") || null;
for (const f of fs.readdirSync("data/countries")) {
  const c = JSON.parse(fs.readFileSync("data/countries/" + f, "utf8"));
  if (c.iso2) known.add(c.iso2);
  if (c.iso3 && c.iso2) iso3to2[c.iso3] = c.iso2;
}
if (fillSrc) {                                                  // small countries the coarse file does not have come from the finer one
  const have = new Set(geo.features.map(f => isoOf(f.properties || {}) || iso3to2[(f.properties || {}).ADM0_A3]).filter(Boolean));
  for (const f of JSON.parse(fs.readFileSync(fillSrc, "utf8")).features) {
    const iso = isoOf(f.properties || {}) || iso3to2[(f.properties || {}).ADM0_A3];
    if (iso && known.has(iso) && !have.has(iso)) { geo.features.push(f); filled.push(iso); have.add(iso); }
  }
}
function dp(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const st = [[0, pts.length - 1]];
  while (st.length) {
    const [a, b] = st.pop(); let m = 0, mi = -1;
    const [ax, ay] = pts[a], [bx, by] = pts[b]; const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = pts[i]; let d;
      if (!l2) d = Math.hypot(px - ax, py - ay);
      else { const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)); d = Math.hypot(px - ax - t * dx, py - ay - t * dy); }
      if (d > m) { m = d; mi = i; }
    }
    if (m > tol && mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(s / 2); };
const PREC = Math.pow(10, Number(process.env.PREC || 2)), OUT = process.env.OUT || "data/geo/land.json";
const r2 = v => Math.round(v * PREC) / PREC;

// ---- Western Sahara, UN view (as the game has always drawn it). Natural Earth's default draws Morocco down to the berm and only the
// eastern strip as "W. Sahara". Cut Morocco at the 27.667 N border line, then join the southern piece to W. Sahara along the berm they
// share (Natural Earth borders share exact vertices, so the shared edges cancel out and one clean outline is left).
const EH_LAT = 27.6667, WSD = Number(process.env.WS_DIG || 6);
function clipY(ring, keepNorth) {          // Sutherland-Hodgman against the line y = EH_LAT
  const inside = p => keepNorth ? p[1] >= EH_LAT : p[1] <= EH_LAT, out = [];
  const pts = ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? ring.slice(0, -1) : ring.slice();
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b);
    if (ia) out.push(a);
    if (ia !== ib) { const t = (EH_LAT - a[1]) / (b[1] - a[1]); out.push([a[0] + t * (b[0] - a[0]), EH_LAT]); }
  }
  out.push(out[0]); return out;
}
function unionShared(r1, r2) {             // merge two rings that share border edges: drop edges used by both, walk what is left
  const k = p => p[0].toFixed(WSD) + "," + p[1].toFixed(WSD), cnt = new Map(), pt = new Map();
  for (const r of [r1, r2]) for (let i = 0; i < r.length - 1; i++) {
    const a = k(r[i]), b = k(r[i + 1]); if (a === b) continue;
    pt.set(a, r[i]); pt.set(b, r[i + 1]);
    const e = a < b ? a + "|" + b : b + "|" + a; cnt.set(e, (cnt.get(e) || 0) + 1);
  }
  const adj = new Map(); let total = 0;
  for (const [e, c] of cnt) { if (c !== 1) continue; total++; const [a, b] = e.split("|"); (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); }
  const bad = [...adj.values()].some(l => l.length % 2);    // every corner must have an even number of edges for one closed outline
  // Hierholzer walk: uses every remaining edge exactly once, so pinch points (where the outline touches itself) are fine
  const usedE = new Set(), eid = (a, b) => a < b ? a + "|" + b : b + "|" + a, start = [...adj.keys()][0], stack = [start], path = [];
  while (stack.length) {
    const v = stack[stack.length - 1], nb = (adj.get(v) || []).find(x => !usedE.has(eid(v, x)));
    if (nb !== undefined) { usedE.add(eid(v, nb)); stack.push(nb); } else path.push(stack.pop());
  }
  const out = path.map(x => pt.get(x)), used = usedE.size, cur = path[path.length - 1];
  return { ring: out, closed: !bad && cur === start && path[0] === start, used, total };
}
{
  const ma = geo.features.find(f => (f.properties.ISO_A2_EH || f.properties.ISO_A2) === "MA");
  const eh = geo.features.find(f => (f.properties.ISO_A2_EH || f.properties.ISO_A2) === "EH");
  const big = f => { const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates; let bi = 0; polys.forEach((pg, k) => { if (area(pg[0]) > area(polys[bi][0])) bi = k; }); return { polys, bi }; };
  if (ma && eh && ["Polygon", "MultiPolygon"].includes(ma.geometry.type) && ["Polygon", "MultiPolygon"].includes(eh.geometry.type)) {
    const M = big(ma), E = big(eh), maRing = M.polys[M.bi][0], south = clipY(maRing, false);
    // the cut adds two new points on the 27.667 line; W. Sahara's own outline has its corner there too, so snap cut points onto it
    const ehRing = E.polys[E.bi][0].slice();
    south.forEach(p => { const m = ehRing.find(q => Math.abs(q[1] - p[1]) < 1e-3 && Math.abs(q[0] - p[0]) < 1e-3); if (m) { p[0] = m[0]; p[1] = m[1]; } });
    const u = unionShared(south, ehRing);
    if (u.closed && u.used === u.total) {
      M.polys[M.bi] = [clipY(maRing, true)]; E.polys[E.bi] = [u.ring];
      ma.geometry = { type: "MultiPolygon", coordinates: M.polys }; eh.geometry = { type: "MultiPolygon", coordinates: E.polys };
      console.log("Western Sahara: joined (" + u.used + " edges)");
    } else console.log("Western Sahara: could not join cleanly (" + u.used + "/" + u.total + "), left as Natural Earth draws it");
  }
}
// ---- topology-aware simplification. A "junction" is a corner where the set of countries using it changes (three countries meet,
// or a land border meets the coast). Junctions are always kept, and every stretch between two junctions is simplified on its own,
// so two neighbours simplify their shared border identically and still share exact points afterwards (no hairline gaps).
const VK = p => p[0].toFixed(7) + "," + p[1].toFixed(7);
const feats = [];
for (const f of geo.features) {
  const p = f.properties || {};
  let iso2 = [p.ISO_A2_EH, p.ISO_A2].find(v => v && v !== "-99") || iso3to2[p.ADM0_A3] || iso3to2[p.ISO_A3] || null;
  if (iso2 === "AQ") continue;                               // no Antarctica on the game map
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [];
  const outers = polys.map(pg => pg[0]).filter(r => r && r.length >= 4).map(r => ({ r, a: area(r) })).sort((x, y) => y.a - x.a);
  if (outers.length) feats.push({ p, iso2, key: iso2 && known.has(iso2) ? iso2 : "name:" + p.NAME, outers });
}
const users = new Map();                                       // vertex -> set of feature keys that use it
feats.forEach(f => f.outers.forEach(o => o.r.forEach(pt => { const k = VK(pt); (users.get(k) || users.set(k, new Set()).get(k)).add(f.key); })));
const sig = pt => [...(users.get(VK(pt)) || [])].sort().join("+");
function simplifyRing(r, tolCoast) {
  const pts = (r.length > 1 && VK(r[0]) === VK(r[r.length - 1])) ? r.slice(0, -1) : r.slice(), n = pts.length;
  const jun = []; for (let i = 0; i < n; i++) { const sp = sig(pts[(i - 1 + n) % n]), sc = sig(pts[i]), sn = sig(pts[(i + 1) % n]); if (sc.includes("+") && (sp !== sc || sn !== sc)) jun.push(i); }
  if (!jun.length) { const s = dp(r, tolCoast); return s.length >= 4 ? deneedle(s) : r; }
  const out = [];
  for (let j = 0; j < jun.length; j++) {
    const a = jun[j], b = jun[(j + 1) % jun.length], seg = [];
    for (let i = a; ; i = (i + 1) % n) { seg.push(pts[i]); if (i === b && seg.length > 1) break; if (seg.length > n + 1) break; }
    const shared = seg.slice(1, -1).every(q => sig(q).includes("+")) && seg.length > 2;
    const s = dp(seg, shared ? TOL / 2 : tolCoast);
    out.push(...s.slice(0, -1));
  }
  out.push(out[0]); return deneedle(out);
}
// Close needle-thin inlets and spits on the coast (river mouths like the Potomac or James render as slivers at game zoom).
// Only coast points are touched (never a point a neighbour shares), and only when the tip is sharp and the mouth is narrow.
function deneedle(ring) {
  let pts = ring.slice(0, -1), changed = true, guard = 0;
  while (changed && guard++ < 20 && pts.length > 6) {
    changed = false;
    for (let i = 0; i < pts.length && pts.length > 6; i++) {
      const a = pts[(i - 1 + pts.length) % pts.length], b = pts[i], d = pts[(i + 1) % pts.length];
      if (sig(b).includes("+")) continue;
      const v1 = [b[0] - a[0], b[1] - a[1]], v2 = [d[0] - b[0], d[1] - b[1]], l1 = Math.hypot(...v1), l2 = Math.hypot(...v2), mouth = Math.hypot(d[0] - a[0], d[1] - a[1]);
      if (!l1 || !l2) continue;
      const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2);
      if (cos < -0.9 && mouth < 0.3) { pts.splice(i, 1); i--; changed = true; }
    }
  }
  pts.push(pts[0]); return pts;
}
const byIso = new Map(), missing = [];
for (const f of feats) {
  const rings = [];
  f.outers.forEach((o, i) => {
    if (i > 0 && o.a < MIN_AREA) return;
    let s = simplifyRing(o.r, o.a < 1 ? TOL / 3 : TOL);      // small islands keep their shape
    if (s.length < 4) s = o.r;
    const flat = []; let px = null, py = null;
    for (const [x, y] of s) { const X = r2(x), Y = r2(y); if (X === px && Y === py) continue; flat.push(X, Y); px = X; py = Y; }
    if (flat.length >= 2 && flat[0] === flat[flat.length - 2] && flat[1] === flat[flat.length - 1]) flat.splice(-2);
    if (flat.length < 8 && i === 0) {                        // a micro-state or atoll: keep its main piece at finer precision
      flat.length = 0; px = py = null;
      for (const [x, y] of dp(o.r, 0.003)) { const X = Math.round(x * 1000) / 1000, Y = Math.round(y * 1000) / 1000; if (X === px && Y === py) continue; flat.push(X, Y); px = X; py = Y; }
      if (flat.length >= 2 && flat[0] === flat[flat.length - 2] && flat[1] === flat[flat.length - 1]) flat.splice(-2);
    }
    if (flat.length >= 6) rings.push(flat);
  });
  if (!rings.length) continue;
  if (!f.iso2 || !known.has(f.iso2)) missing.push((f.iso2 || "?") + " " + f.p.NAME);
  const cur = byIso.get(f.key);
  if (cur) cur.rings.push(...rings); else byIso.set(f.key, f.iso2 && known.has(f.iso2) ? { iso2: f.iso2, rings } : { iso2: null, name: f.p.NAME, rings });
}
const out = [...byIso.values()].map(c => c.iso2 ? { iso2: c.iso2, rings: c.rings } : { iso2: null, name: c.name, rings: c.rings });
fs.writeFileSync(OUT, JSON.stringify({ v: 1, src: SRC, filled: filled.length ? filled : undefined, countries: out }));
const pts = out.reduce((n, c) => n + c.rings.reduce((m, r) => m + r.length / 2, 0), 0);
console.log("scale", SRC, "filled from finer data:", filled.join(" ") || "none"); console.log("countries", out.length, "points", pts, "bytes", fs.statSync(OUT).size);
console.log("not in data/countries (kept as unnamed land):", missing.join("; "));
