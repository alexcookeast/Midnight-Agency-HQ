// Post-processes data/geo/land.json (run after scripts/build-map.mjs, safe to run twice):
//  1. Western Sahara: the source draws Morocco over Western Sahara's western half and leaves the rest unnamed. This gives
//     Western Sahara (EH) one whole shape with its real borders, and trims Morocco (MA) back to its own land.
//  2. Shared borders: independent simplification left neighbours with slightly different border points (hairline gaps).
//     Border points that nearly touch a neighbour's border are snapped onto it, and the neighbour gets the same point, so both
//     countries share it exactly. Only countries that already share a border are touched, so straits never get closed.
// Usage: node scripts/fix-land.mjs
import fs from "node:fs";
const file = "data/geo/land.json";
const land = JSON.parse(fs.readFileSync(file, "utf8"));
const by = iso => land.countries.find(c => c.iso2 === iso);

// ---- 1. Western Sahara
if (!by("EH")) {
  const unnamed = land.countries.find(c => c.name === "Western Sahara"), ma = by("MA");
  if (unnamed && ma) {
    const EH = [-8.7, 27.7, -8.7, 25.9, -12, 25.9, -11.9, 23.4, -12.9, 23.3, -13.1, 22.8, -12.9, 21.3, -16.8, 21.3, -17.1, 21, -16.9, 21.5, -16, 23.7, -14.5, 26.1, -13.4, 27.1, -13.2, 27.7];
    const MA = [-5.2, 35.8, -4.6, 35.3, -2.2, 35.2, -1.3, 32.3, -3.6, 31.6, -3.7, 30.9, -5.2, 30, -8.7, 28.8, -8.7, 27.7, -13.2, 27.7, -12.6, 28, -11.7, 28.1, -9.6, 29.9, -9.8, 31.2, -9.3, 32.6, -6.9, 34.1, -5.9, 35.8];
    unnamed.iso2 = "EH"; delete unnamed.name; unnamed.rings = [EH]; ma.rings = [MA];
    const mr = by("MR"), dz = by("DZ");   // the neighbours meet Western Sahara at the same points
    if (dz) dz.rings.forEach(r => { for (let i = 0; i < r.length; i += 2) if (r[i] === -8.7 && r[i + 1] === 27.4) { r.splice(i + 2, 0, -8.7, 27.7); break; } });
    void mr;
  }
}

// ---- 2. snap near-miss border points
const key = (x, y) => x + "," + y;
function sharedMap() { const m = new Map(); land.countries.forEach((c, ci) => c.rings.forEach(r => { for (let i = 0; i < r.length; i += 2) { const k = key(r[i], r[i + 1]); if (!m.has(k)) m.set(k, new Set()); m.get(k).add(ci); } })); return m; }
function neighbours() { const m = sharedMap(), cnt = new Map(); for (const s of m.values()) { const a = [...s]; for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) { const k = a[i] + "-" + a[j]; cnt.set(k, (cnt.get(k) || 0) + 1); } } const nb = land.countries.map(() => new Set()); for (const [k, n] of cnt) if (n >= 2) { const [a, b] = k.split("-").map(Number); nb[a].add(b); nb[b].add(a); } return nb; }
const EPS = 0.5, NEAR = 0.9, r2 = v => Math.round(v * 100) / 100;
function nearestOnRing(px, py, ring) {   // closest point on a ring's edges: { d, x, y, edge }
  let best = { d: Infinity }; const n = ring.length / 2;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, ax = ring[2 * i], ay = ring[2 * i + 1], bx = ring[2 * j], by_ = ring[2 * j + 1], dx = bx - ax, dy = by_ - ay, l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2)) : 0, x = ax + t * dx, y = ay + t * dy, d = Math.hypot(px - x, py - y);
    if (d < best.d) best = { d, x, y, edge: i, t };
  }
  return best;
}
let moved = 0, inserted = 0;
for (let pass = 0; pass < 2; pass++) {
  const nb = neighbours(), shared = sharedMap();
  land.countries.forEach((A, ai) => A.rings.forEach(ring => {
    for (let i = 0; i < ring.length; i += 2) {
      const x = ring[i], y = ring[i + 1], k = key(x, y); const sh = shared.get(k); if (!sh || sh.size > 1) continue;   // already shared
      let best = null;
      for (const bi of nb[ai]) {
        // only near the stretch of border these two actually share
        let near = false; for (const [sk, set] of shared) { if (set.has(ai) && set.has(bi)) { const [sx, sy] = sk.split(",").map(Number); if (Math.hypot(sx - x, sy - y) <= NEAR) { near = true; break; } } }
        if (!near) continue;
        land.countries[bi].rings.forEach(br => { const h = nearestOnRing(x, y, br); if (h.d <= EPS && (!best || h.d < best.d)) best = Object.assign(h, { ring: br }); });
      }
      if (!best || best.d === 0) continue;
      const n = best.ring.length / 2, e = best.edge, a = [best.ring[2 * e], best.ring[2 * e + 1]], b = [best.ring[2 * ((e + 1) % n)], best.ring[2 * ((e + 1) % n) + 1]];
      const da = Math.hypot(best.x - a[0], best.y - a[1]), db = Math.hypot(best.x - b[0], best.y - b[1]);
      let px, py;
      if (da <= 0.2) { px = a[0]; py = a[1]; } else if (db <= 0.2) { px = b[0]; py = b[1]; }
      else { px = r2(best.x); py = r2(best.y); best.ring.splice(2 * (e + 1), 0, px, py); inserted++; }   // the neighbour gets the point too
      ring[i] = px; ring[i + 1] = py; moved++;
    }
  }));
}
// drop repeated points a snap may have created
land.countries.forEach(c => { c.rings = c.rings.map(r => { const o = []; for (let i = 0; i < r.length; i += 2) if (!o.length || o[o.length - 2] !== r[i] || o[o.length - 1] !== r[i + 1]) o.push(r[i], r[i + 1]); return o; }).filter(r => r.length >= 6); });
fs.writeFileSync(file, JSON.stringify(land));
console.log("land.json: " + land.countries.length + " shapes, " + moved + " border points snapped, " + inserted + " added to neighbours, " + fs.statSync(file).size + " bytes");
