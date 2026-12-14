// Bakes hero landmarks into small 2D snapshots: node scripts/bake-landmarks.mjs -> lab/landmarks-iso.js
// Proportions and facing are taken from the measurements in github.com/ysimonx/3dmr-landmarks (CC0 1.0, Yannick Simon).
// Shapes are simplified to flat solids; no CAD, point clouds or meshes are shipped. Ground frame: x = east, y = SOUTH, z = up.
import fs from "node:fs";
import { createRequire } from "node:module";
const Iso = createRequire(import.meta.url)("../lab/iso-city.js");

const TAU = Math.PI * 2;
// ---- solids (metres). A solid is { faces:[[[x,y,z],...]], tone, lines? }
const solid = (bottom, top, tone) => {
  const n = bottom.length, faces = [top.slice()];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; faces.push([bottom[i], bottom[j], top[j], top[i]]); }
  return { faces, tone, pts: bottom.concat(top) };
};
const ring = (cx, cy, rx, ry, z, n, turn = 0) => Array.from({ length: n }, (_, i) => { const a = turn + (i / n) * TAU; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a), z]; });
const box = (cx, cy, w, d, z0, z1, tone = "slate", tw = w, td = d, ox = 0, oy = 0) => {
  const r = (W, D, z, X, Y) => [[X - W / 2, Y - D / 2, z], [X + W / 2, Y - D / 2, z], [X + W / 2, Y + D / 2, z], [X - W / 2, Y + D / 2, z]];
  return solid(r(w, d, z0, cx, cy), r(tw, td, z1, cx + ox, cy + oy), tone);
};
const cyl = (cx, cy, r0, r1, z0, z1, tone = "parch", n = 12, ox = 0, oy = 0) => solid(ring(cx, cy, r0, r0, z0, n), ring(cx + ox, cy + oy, r1, r1, z1, n), tone);
const smooth = s => Object.assign(s, { smooth: true });
const dome = (cx, cy, r, z0, h, tone = "parch", bulge = 1) => { const N = 7, rad = i => r * Math.cos((i / N) * Math.PI / 2) * (1 + (bulge - 1) * Math.sin((i / N) * Math.PI)); return Array.from({ length: N }, (_, i) => smooth(cyl(cx, cy, rad(i), Math.max(r * 0.05, rad(i + 1)), z0 + h * Math.sin((i / N) * Math.PI / 2), z0 + h * Math.sin(((i + 1) / N) * Math.PI / 2), tone, 20))); };
const line = (pts, tone = "parch", width = 1) => ({ line: pts, tone, width, faces: [], pts });
const colonnade = (cx, cy, w, d, z0, z1, nx, ny, r, tone = "parch") => {
  const out = [];
  for (let i = 0; i < nx; i++) { const x = cx - w / 2 + (w * i) / (nx - 1); out.push(cyl(x, cy + d / 2, r, r * 0.85, z0, z1, tone, 6), cyl(x, cy - d / 2, r, r * 0.85, z0, z1, tone, 6)); }
  for (let j = 1; j < ny - 1; j++) { const y = cy - d / 2 + (d * j) / (ny - 1); out.push(cyl(cx + w / 2, y, r, r * 0.85, z0, z1, tone, 6), cyl(cx - w / 2, y, r, r * 0.85, z0, z1, tone, 6)); }
  return out;
};

// an arched opening drawn on a wall from a to b (ground points), between fractions u0..u1; n is the wall's outward direction
function archOn(a, b, u0, u1, z0, h, n, tone = "slate") {
  const p = (u, z) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, z], mid = (u0 + u1) / 2, half = (u1 - u0) / 2;
  const top = Array.from({ length: 7 }, (_, i) => { const t = Math.PI * (i / 6); return p(mid - half * Math.cos(t), z0 + h * 0.6 + h * 0.4 * Math.sin(t)); });
  return { pts: [p(u0, z0), ...top, p(u1, z0)], n, tone, s: 4 };
}
// ---- heroes. yaw = facing from true north (radians, in this frame); fw/fd = ground footprint; fit = max on-screen [width, height]
const H = {};
const hero = (id, name, city, o) => { H[id] = Object.assign({ name, city, yaw: 0, fit: [150, 170] }, o); };

hero("golden-gate", "Golden Gate Bridge", "c-us-san-francisco", { yaw: 5.3 * Math.PI / 180, fit: [330, 190], clear: 46, build() {
  // Length squeezed to 45% and the deck and towers thickened, or the bridge is a hairline at map size. Heights are true.
  const s = [], deck = 75, Y = 290, END = 450;
  s.push(box(0, 0, 58, END * 2, deck - 11, deck, "slate"));
  for (const y of [END - 12, 12 - END]) s.push(box(0, y, 72, 30, 0, deck, "slate"));
  for (const y of [Y, -Y]) {
    s.push(box(0, y, 96, 46, 0, 16, "slate"));
    for (const x of [-30, 30]) s.push(box(x, y, 19, 26, 16, 121, "parch"), box(x, y, 17, 23, 121, 192, "parch"), box(x, y, 14, 19, 192, 227, "parch"));
    for (const z of [116, 156, 188, 217]) s.push(box(0, y, 41, 11, z, z + 10, "parch"));
  }
  for (const x of [-30, 30]) {
    const c = []; for (let i = 0; i <= 24; i++) { const y = -Y + (2 * Y * i) / 24, t = y / Y; c.push([x, y, deck + 8 + (227 - deck - 8) * t * t]); }
    s.push(line(c, "parch", 1.8), line([[x, -END, deck], [x, -Y, 227]], "parch", 1.8), line([[x, Y, 227], [x, END, deck]], "parch", 1.8));
    for (let i = 2; i < 24; i += 2) s.push(line([c[i], [x, c[i][1], deck]], "parch", 0.6));
  }
  return s;
} });
hero("empire-state", "Empire State Building", "c-us-new-york-city", { yaw: 29.2 * Math.PI / 180, fit: [110, 190], build() {
  const t = [[129, 59, 0, 22], [100, 56, 22, 35], [86, 54, 35, 77], [76, 50, 77, 92], [66, 48, 92, 111], [56, 40, 111, 262], [46, 34, 262, 295], [40, 30, 295, 320], [26, 22, 320, 332]];
  return t.map(([w, d, z0, z1], i) => box(0, 0, w, d, z0, z1, i % 2 ? "parch" : "slate")).concat([cyl(0, 0, 9, 5, 332, 381, "parch", 8), cyl(0, 0, 2, 0.6, 381, 443, "parch", 6)]);
} });
hero("washington-monument", "Washington Monument", "c-us-washington-d-c", { fit: [100, 180], build: () => [box(0, 0, 40, 40, 0, 3, "slate"), box(0, 0, 16.8, 16.8, 3, 46, "slate", 15.2, 15.2), box(0, 0, 15.2, 15.2, 46, 152.4, "parch", 10.5, 10.5), box(0, 0, 10.5, 10.5, 152.4, 169.3, "parch", 0.4, 0.4)] });
hero("cn-tower", "CN Tower", "c-ca-toronto", { fit: [110, 195], build() {
  const s = [];
  for (const b of [52.3, 172.3, 292.3]) { const a = b * Math.PI / 180, ux = Math.sin(a), uy = -Math.cos(a), leg = (r, z, w) => [[ux * 7 - uy * w, uy * 7 + ux * w, z], [ux * r - uy * w, uy * r + ux * w, z], [ux * r + uy * w, uy * r - ux * w, z], [ux * 7 + uy * w, uy * 7 - ux * w, z]]; s.push(solid(leg(29, 0, 4.6), leg(9, 200, 3), "slate")); }
  s.push(cyl(0, 0, 9.5, 6, 0, 330, "parch", 6), cyl(0, 0, 21, 23, 330, 345, "parch"), cyl(0, 0, 23, 19, 345, 362, "parch"), cyl(0, 0, 19, 8, 362, 370, "slate"), cyl(0, 0, 6, 4.6, 370, 440, "parch", 6), cyl(0, 0, 12, 12, 440, 457, "slate"), cyl(0, 0, 3, 0.8, 457, 553, "parch", 6));
  return s;
} });
hero("space-needle", "Space Needle", "c-us-seattle", { fit: [110, 180], build() {
  const s = [], rz = [[0, 15.6], [36, 11.6], [87, 6.4], [112, 4], [141, 10]];
  for (const cap of [58, 178, 298]) { const a = cap * Math.PI / 180; for (let i = 0; i < 4; i++) { const [z0, r0] = rz[i], [z1, r1] = rz[i + 1]; s.push(cyl(r0 * Math.sin(a), -r0 * Math.cos(a), 2, 1.6, z0, z1, "parch", 4, (r1 - r0) * Math.sin(a), -(r1 - r0) * Math.cos(a))); } }
  s.push(cyl(0, 0, 3.2, 3.2, 0, 144, "slate", 8), cyl(0, 0, 15.9, 15.9, 29, 32, "parch"), cyl(0, 0, 9, 21.8, 144, 154, "slate"), cyl(0, 0, 21.8, 18, 154, 160, "parch"), cyl(0, 0, 13, 6, 160, 170, "parch"), cyl(0, 0, 1.4, 0.4, 170, 184.4, "parch", 6));
  return s;
} });
hero("big-ben", "Elizabeth Tower (Big Ben)", "c-gb-london", { yaw: 6.4 * Math.PI / 180, fit: [100, 180], build() {
  const s = [box(0, 0, 14.6, 14.6, 0, 8, "slate"), box(0, 0, 13.6, 13.6, 8, 48, "parch"), box(0, 0, 15, 15, 48, 62, "slate"), box(0, 0, 13, 13, 62, 68, "parch"), box(0, 0, 12, 12, 68, 82, "slate", 4, 4), box(0, 0, 4, 4, 82, 96, "parch", 0.4, 0.4)];
  const clock = axis => ({ faces: [Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU, u = 4.2 * Math.cos(a), v = 55 + 4.2 * Math.sin(a); return axis ? [7.6, u, v] : [u, 7.6, v]; })], tone: "parch", pts: [[axis ? 7.6 : 0, axis ? 0 : 7.6, 55]], flat: true });
  return s.concat([clock(0), clock(1)]);
} });
hero("colosseum", "Colosseum", "c-it-rome", { yaw: 18.3 * Math.PI / 180, fit: [220, 130], build() {
  const s = [], n = 48, at = (i, rx, ry, z) => { const a = (i / n) * TAU; return [rx * Math.cos(a), ry * Math.sin(a), z]; };
  const seg = (i, rx, ry, t, z, tone, tiers) => { const o = solid([at(i, rx - t, ry - t, 0), at(i, rx, ry, 0), at(i + 1, rx, ry, 0), at(i + 1, rx - t, ry - t, 0)], [at(i, rx - t, ry - t, z), at(i, rx, ry, z), at(i + 1, rx, ry, z), at(i + 1, rx - t, ry - t, z)], tone); o.smooth = true;
    const m = ((i + 0.5) / n) * TAU, out = [Math.cos(m) / rx, Math.sin(m) / ry, 0];
    o.decals = [];
    for (let k = 0; k < tiers; k++) { const z0 = 2 + k * 12; o.decals.push(archOn(at(i, rx, ry, 0), at(i + 1, rx, ry, 0), 0.22, 0.78, z0, 9, out), archOn(at(i, rx - t, ry - t, 0), at(i + 1, rx - t, ry - t, 0), 0.22, 0.78, z0, 9, out.map(v => -v))); }
    return o; };
  for (let i = 0; i < n; i++) {
    const outer = i >= 25 && i < 46;   // the surviving north arc of the outer wall (y is south, so north is the far half)
    s.push(seg(i, outer ? 94 : 82, outer ? 78 : 66, 7, outer ? 48.5 : 30, "parch", outer ? 3 : 2), seg(i, 66, 50, 12, 16, "slate", 0), seg(i, 48, 33, 6, 6, "slate", 0));
  }
  return s;
} });
hero("pisa", "Leaning Tower of Pisa", null, { near: "Pisa, Italy", fit: [100, 160], build() {
  const s = [], z = [0, 11.6, 18.65, 25.7, 32.75, 39.8, 46.85, 56], lean = h => h * Math.tan(3.97 * Math.PI / 180);
  for (let i = 0; i < 7; i++) { const r = i === 6 ? 6.2 : 7.2; s.push(cyl(0, lean(z[i]), r, r, z[i], z[i + 1] - 1.2, "parch", 14, 0, lean(z[i + 1] - 1.2) - lean(z[i])), cyl(0, lean(z[i + 1] - 1.2), r + 0.9, r + 0.9, z[i + 1] - 1.2, z[i + 1], "slate", 14, 0, lean(1.2))); }
  return s;
} });
hero("great-pyramid", "Great Pyramid of Giza", "c-eg-cairo", { fit: [210, 130], build: () => [box(0, 0, 227, 227, 0, 138.5, "slate", 10, 10), line([[0, 0, 138.5], [0, 0, 146.6]], "parch", 1.4)] });
hero("taj-mahal", "Taj Mahal", null, { near: "Agra, India", fit: [200, 150], build() {
  const s = [box(0, 0, 95, 95, 0, 6.6, "slate"), box(0, 0, 56.6, 56.6, 6.6, 36, "parch"), box(0, 28.5, 20, 2, 6.6, 39, "parch"), box(28.5, 0, 2, 20, 6.6, 39, "parch"), box(0, 29.6, 10.5, 0.6, 6.6, 31, "slate"), box(29.6, 0, 0.6, 10.5, 6.6, 31, "slate"), cyl(0, 0, 11, 11, 36, 43, "parch"), ...dome(0, 0, 11, 43, 22, "parch", 1.18), cyl(0, 0, 0.9, 0.2, 65, 73, "parch", 6)];
  for (const x of [-18, 18]) for (const y of [-18, 18]) s.push(cyl(x, y, 4, 4, 36, 38, "parch", 8), ...dome(x, y, 4.4, 38, 5, "parch"));
  for (const x of [-48, 48]) for (const y of [-48, 48]) s.push(cyl(x, y, 3.6, 2.4, 6.6, 46.6, "parch", 8), cyl(x, y, 4.4, 4.4, 33, 34.4, "slate", 8), ...dome(x, y, 3, 46.6, 4, "parch"));
  return s;
} });
hero("sydney-opera", "Sydney Opera House", "c-au-sydney", { fit: [220, 120], build() {
  const s = [box(0, 0, 90, 150, 0, 6.5, "slate")];
  // a sail: a curved ridge from the back of the hall up to the tip, with a face on each side down to its pedestal
  const shell = (x, y, w, len, h, dir) => {
    const back = [x, y - dir * len * 0.45, 6.5], ctl = [x, y - dir * len * 0.3, 6.5 + h * 1.05], tip = [x, y + dir * len * 0.55, 6.5 + h];
    const ridge = Array.from({ length: 8 }, (_, i) => { const t = i / 7; return [0, 1, 2].map(k => (1 - t) * (1 - t) * back[k] + 2 * t * (1 - t) * ctl[k] + t * t * tip[k]); });
    const l = [x - w / 2, y, 6.5], r = [x + w / 2, y, 6.5], faces = [];
    for (const foot of [l, r]) for (let i = 0; i < 7; i++) faces.push([foot, ridge[i], ridge[i + 1]]);
    return { faces, tone: "parch", pts: ridge.concat([l, r]), open: true, smooth: true, decals: [{ line: ridge, n: [1, 1, 1], tone: "slate", s: 3, width: 0.9 }] };
  };
  for (const [x, w, k] of [[-22, 38, 1], [24, 30, 0.8]]) s.push(shell(x, -44, w * k, 40 * k, 46 * k, -1), shell(x, -8, w, 46, 62 * k, 1), shell(x, 26, w * 0.82, 38, 46 * k, 1), shell(x, 56, w * 0.62, 30, 30 * k, 1));
  return s;
} });
hero("skytree", "Tokyo Skytree", "c-jp-tokyo", { fit: [100, 200], build() {
  const s = [], r = z => 14 + 10.5 * Math.pow(Math.max(0, 1 - z / 300), 1.6), zs = [0, 60, 130, 210, 290, 340];
  for (let i = 0; i < zs.length - 1; i++) s.push(cyl(0, 0, r(zs[i]), r(zs[i + 1]), zs[i], zs[i + 1], i % 2 ? "parch" : "slate", i < 2 ? 3 : 10));
  s.push(cyl(0, 0, 17.6, 19, 340, 356, "parch"), cyl(0, 0, 12.8, 11, 356, 445, "parch", 8), cyl(0, 0, 14, 13, 445, 456, "parch"), cyl(0, 0, 9, 7, 456, 497, "slate", 8), cyl(0, 0, 3.5, 2, 497, 634, "parch", 6));
  return s;
} });
hero("brandenburg-gate", "Brandenburg Gate", "c-de-berlin", { fit: [170, 120], build() {
  const s = [box(0, 0, 14, 66, 0, 1.2, "slate")];
  for (let i = 0; i < 6; i++) { const y = -27.5 + i * 11; s.push(cyl(4, y, 1.4, 1.1, 1.2, 15, "parch", 8), cyl(-4, y, 1.4, 1.1, 1.2, 15, "parch", 8)); }
  s.push(box(0, 0, 12, 62, 15, 20, "parch"), box(0, 0, 10, 26, 20, 23.5, "slate"), box(0, 0, 5, 9, 23.5, 26, "parch"), box(1.5, 0, 2, 3, 26, 29, "parch"));
  return s;
} });
hero("parthenon", "Parthenon", "c-gr-athens", { yaw: -12 * Math.PI / 180, fit: [200, 110], build: () => [box(0, 0, 74, 35, 0, 2, "slate"), box(0, 0, 70, 31, 2, 3.5, "slate"), box(0, 0, 50, 17, 3.5, 12, "slate"), ...colonnade(0, 0, 66, 28, 3.5, 13.9, 17, 8, 1.15), box(0, 0, 70, 31, 13.9, 16.9, "parch"), box(0, 0, 70, 31, 16.9, 21, "slate", 70, 1)] });
hero("burj-khalifa", "Burj Khalifa", "c-ae-dubai", { fit: [110, 210], build() {
  const s = [cyl(0, 0, 46, 46, 0, 8, "slate", 9)];
  const t = [[34, 180], [29, 300], [24, 420], [18, 520], [12, 600]];
  t.forEach(([r, top], i) => s.push(cyl(0, 0, r, r * 0.94, i ? t[i - 1][1] : 8, top, i % 2 ? "parch" : "slate", 6)));
  s.push(cyl(0, 0, 7, 3, 600, 720, "parch", 6), cyl(0, 0, 3, 0.5, 720, 828, "parch", 6));
  return s;
} });

(await import("./landmark-roster.mjs")).default({ hero, solid, ring, box, cyl, dome, line, colonnade, smooth, archOn, TAU });
// ---- bake: face the viewer (1,1,1), order back to front, project, round
function bake(id, h) {
  const solids = h.build(), c = Math.cos(h.yaw), sn = Math.sin(h.yaw);
  const turn = p => [p[0] * c - p[1] * sn, p[0] * sn + p[1] * c, p[2]];
  for (const s of solids) { s.faces = s.faces.map(f => f.map(turn)); if (s.line) s.line = s.line.map(turn); if (s.decals) s.decals = s.decals.map(d => ({ ...d, n: turn([d.n[0], d.n[1], d.n[2]]), pts: d.pts && d.pts.map(turn), line: d.line && d.line.map(turn) })); s.pts = s.pts.map(turn);
    const lo = [0, 1, 2].map(k => Math.min(...s.pts.map(p => p[k]))), hi = [0, 1, 2].map(k => Math.max(...s.pts.map(p => p[k]))); s.lo = lo; s.hi = hi; }
  const all = solids.flatMap(s => s.pts), pr = all.map(p => Iso.project3D(p[0], p[1], p[2], 0, 0, 0));
  const span = k => Math.max(...pr.map(p => p[k])) - Math.min(...pr.map(p => p[k]));
  const scale = Math.min(h.fit[0] / span(0), h.fit[1] / span(1));
  const verts = [], index = new Map(), faces = [];
  const vid = p => { const q = Iso.project3D(p[0] * scale, p[1] * scale, p[2] * scale, 0, 0, 0).map(v => Math.round(v * 10) / 10), k = q.join(); if (!index.has(k)) { index.set(k, verts.length); verts.push(q); } return index.get(k); };
  for (const s of Iso.depthSort(solids)) {
    if (s.line) { faces.push({ t: s.tone, s: 1, l: +Math.max(0.6, s.width).toFixed(1), v: s.line.map(vid) }); continue; }
    const mid = [0, 1, 2].map(k => (s.lo[k] + s.hi[k]) / 2), seen = [];
    for (const f of s.faces) {
      let n = Iso.normal(f); const fc = [0, 1, 2].map(k => f.reduce((a, p) => a + p[k], 0) / f.length);
      if (!s.flat && n[0] * (fc[0] - mid[0]) + n[1] * (fc[1] - mid[1]) + n[2] * (fc[2] - mid[2]) < 0) n = n.map(v => -v);
      if (!s.open && !s.flat && n[0] + n[1] + n[2] <= 1e-6) continue;
      if (s.open && n[0] + n[1] + n[2] < 0) n = n.map(v => -v);
      const out = { t: s.tone, s: s.flat ? 4 : Iso.shade(n), v: f.map(vid) }; if (s.smooth) out.x = 1;
      seen.push({ d: fc[0] + fc[1] + fc[2], f: out });
    }
    seen.sort((a, b) => a.d - b.d).forEach(x => faces.push(x.f));
    for (const d of s.decals || []) { if (d.n[0] + d.n[1] + d.n[2] <= 0) continue; faces.push(d.line ? { t: d.tone, s: d.s, l: d.width, v: d.line.map(vid) } : { t: d.tone, s: d.s, v: d.pts.map(vid) }); }
  }
  const xs = verts.map(v => v[0]), ys = verts.map(v => v[1]);
  const ground = solids.flatMap(s => s.pts).map(p => [p[0] * c + p[1] * sn, -p[0] * sn + p[1] * c]);   // back in the landmark's own frame
  // the footprint is centred on the landmark's anchor, so take the farthest reach on each side
  const fw = 2 * Math.max(...ground.map(p => Math.abs(p[0]))) * scale, fd = 2 * Math.max(...ground.map(p => Math.abs(p[1]))) * scale;
  const r1 = v => Math.round(v * 10) / 10, gap = 16;
  // sockets in the landmark's own frame, then turned with it. front = the south face, approach = further out that way (bridges: along the deck)
  const sock = (x, y) => ({ x: r1(x * c - y * sn), y: r1(x * sn + y * c) });
  return { name: h.name, city: h.city, near: h.near || undefined, yaw: r1(h.yaw * 1000) / 1000, footprint: { w: r1(Math.max(fw, h.clear || 8)), d: r1(Math.max(fd, 8)) },
    bounds: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) },
    anchors: { front: sock(0, fd / 2 + gap), rear: sock(0, -fd / 2 - gap), left: sock(-fw / 2 - gap, 0), right: sock(fw / 2 + gap, 0), approach: id === "golden-gate" ? sock(-fw / 2 - gap * 2, fd / 2) : sock(fw / 3, fd / 2 + gap * 2) },
    vertices: verts, faces };
}
const out = {};
for (const [id, h] of Object.entries(H)) out[id] = bake(id, h);
const js = "/* Generated by scripts/bake-landmarks.mjs. Proportions from ysimonx/3dmr-landmarks (CC0). Do not edit by hand. */\n(function (g) { var d = " + JSON.stringify(out) + ";\n  if (typeof module === \"object\" && module.exports) module.exports = d; else g.LANDMARKS_ISO = d; })(typeof window !== \"undefined\" ? window : globalThis);\n";
fs.writeFileSync(new URL("../lab/landmarks-iso.js", import.meta.url), js);
console.log(Object.keys(out).length, "heroes,", (js.length / 1024).toFixed(0), "KB");
