/* Isometric city engine (lab): city layout and canvas painting. Needs iso-theme.js.
   Ground frame: x east, y south, z up. Things turn on the GROUND (yaw) before projection, never in screen space. */
(function (g) {
  "use strict";
  var Th = typeof module === "object" && module.exports ? require("./iso-theme.js") : g.IsoTheme, T = Th.tokens;
  var ISO_X = Math.cos(Math.PI / 6), ISO_Y = 0.5, GAP = 4;
  // token name per light step (top, lit, mid-lit, mid, shade) for light and dark materials
  var TONES = { parch: ["top", "top", "lit", "side", "shade"], slate: ["lit", "side", "side", "shade", "shade"] };
  function shade(n) {
    var len = Math.hypot(n[0], n[1], n[2]) || 1, up = n[2] / len; if (up > 0.92) return 0;
    var a = Math.atan2(n[0], n[1]) * 180 / Math.PI, i = 1 + Math.max(0, Math.min(3, Math.round((a + 30) / 40)));
    return up > 0.45 ? Math.max(1, i - 1) : i;
  }
  function mulberry32(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function project3D(lx, ly, z, yaw, originX, originY) {
    var c = Math.cos(yaw), s = Math.sin(yaw), rx = lx * c - ly * s, ry = lx * s + ly * c;
    return [originX + (rx - ry) * ISO_X, originY + (rx + ry) * ISO_Y - z];
  }
  function ground(sx, sy) { return [sx / (2 * ISO_X) + sy, sy - sx / (2 * ISO_X)]; }   // screen point on the ground back to x, y
  function normal(f) { var a = f[0], n = [0, 0, 0]; for (var i = 1; i + 1 < f.length; i++) { var u = [f[i][0] - a[0], f[i][1] - a[1], f[i][2] - a[2]], v = [f[i + 1][0] - a[0], f[i + 1][1] - a[1], f[i + 1][2] - a[2]]; n[0] += u[1] * v[2] - u[2] * v[1]; n[1] += u[2] * v[0] - u[0] * v[2]; n[2] += u[0] * v[1] - u[1] * v[0]; } return n; }
  function rectDistance(x, y, w, d, yaw) {
    var c = Math.cos(yaw), s = Math.sin(yaw), lx = x * c + y * s, ly = -x * s + y * c;
    return Math.hypot(Math.max(0, Math.abs(lx) - w / 2), Math.max(0, Math.abs(ly) - d / 2));
  }
  function radius(b) { return Math.hypot(b.w, b.d) / 2; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hits(a, b, pad) { return a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad; }

  // ---- landmarks ----
  var FAMOUS = ("eiffel-tower base:Elizabeth_Tower_(Big_Ben) statue-of-liberty rome-colosseum sydney-opera-house agra-taj-mahal giza-great-pyramid sf-golden-gate-bridge london-tower-bridge " +
    "base:Notre-Dame_de_Paris base:Arc_de_Triomphe empire-state-building chrysler-building one-world-trade-center nyc-brooklyn-bridge flatiron-building london-st-pauls-cathedral london-westminster-abbey london-eye " +
    "vatican-st-peters-basilica istanbul-hagia-sophia base:Saint_Basil's_Cathedral barcelona-sagrada-familia berlin-brandenburg-gate athens-acropolis tokyo-tower tokyo-skytree tor-cn-tower dubai-burj-khalifa " +
    "chi-willis-tower dc-us-capitol dc-washington-monument dc-lincoln-memorial sea-space-needle base:Louvre_Pyramid base:Sacré-Cœur versailles-palace sydney-harbour-bridge taipei-101 pisa-leaning-tower")
    .split(" ").map(function (s) { return s.replace(/_/g, " "); });
  var ICON = { landmark: 80, monument: 70, tower: 60, bridge: 20 };
  function prominence(id, r) { var f = FAMOUS.indexOf(id); return f >= 0 ? 10000 - f : Math.min(r.h, 400) + (ICON[r.type] || 0); }
  function rank(data, cityId) {
    return Object.keys(data.landmarks).filter(function (id) { var r = data.landmarks[id]; return r.city === cityId && r.mode !== "standalone"; })
      .sort(function (a, b) { return prominence(b, data.landmarks[b]) - prominence(a, data.landmarks[a]) || (a < b ? -1 : 1); });
  }
  // on-screen height from real height: a log scale, so towers stand tall without flattening everything else
  function shownHeight(h) { return clamp(24 + 20 * Math.log2(Math.max(h, 15) / 15), 24, 132); }
  // One size rule for every landmark - in a cluster, alone in a city, or standalone out in the countryside. No boost for being alone (Wave 33).
  function sizeOf(r) {
    var w = r.bounds.x1 - r.bounds.x0, h = r.bounds.y1 - r.bounds.y0;
    return Math.min(1, Math.max(Math.min(shownHeight(r.h) / h, 120 / w), Math.min(44 / w, 150 / h)));
  }
  function screenRect(r, x, y, f) { var p = project3D(x, y, 0, 0, 0, 0), b = r.bounds; return { x0: p[0] + b.x0 * f, y0: p[1] + b.y0 * f, x1: p[0] + b.x1 * f, y1: p[1] + b.y1 * f }; }
  // real offsets, core at true scale and the satellite ring drawn in closer; then nudged, in order of prominence, until none overlap
  function placeLandmarks(data, ids, land) {
    var placed = [];
    ids.forEach(function (id) {
      var r = data.landmarks[id], f = sizeOf(r);
      var km = Math.hypot(r.e, r.n), reach = km < 6 ? km * 45 : 270 + (km - 6) * 6, k = km ? reach / km : 0;
      var want = project3D(r.e * k, -r.n * k, 0, 0, 0, 0), at, rect, dry = !!land && r.type !== "bridge";
      // Wave 37: a landmark whose real bearing points out to sea is pulled back toward the city centre until it stands on land. Bridges keep their real offset: they cross water.
      if (dry && !land(want[0], want[1])) for (var q = 0, fs = [0.85, 0.7, 0.55, 0.4, 0.25, 0]; q < fs.length; q++) { var w2 = project3D(r.e * k * fs[q], -r.n * k * fs[q], 0, 0, 0, 0); if (land(w2[0], w2[1]) || q === fs.length - 1) { want = w2; break; } }
      for (var ring = 0; ; ring++) {
        for (var a = 0, n = ring ? Math.min(64, 8 + ring * 4) : 1; a < n; a++) {
          var t = a * 2 * Math.PI / n, sx = want[0] + Math.cos(t) * ring * 10, sy = want[1] + Math.sin(t) * ring * 7, gp = ground(sx, sy);
          if (dry && ring < 14 && !land(sx, sy)) continue;
          rect = screenRect(r, gp[0], gp[1], f);
          if (!placed.some(function (p) { return hits(rect, p.rect, GAP); })) { at = gp; break; }
        }
        if (at) break;
      }
      placed.push({ id: id, rec: r, x: at[0], y: at[1], f: f, rect: rect, satellite: r.mode === "satellite" });
    });
    return placed;
  }

  // ---- filler blocks ----
  var TIER = { 1: { count: 22, h: [16, 52], w: [11, 21], step: 32 }, 2: { count: 16, h: [13, 38], w: [12, 22], step: 34 }, 3: { count: 11, h: [11, 28], w: [13, 23], step: 36 }, 4: { count: 8, h: [8, 18], w: [13, 21], step: 40 } };
  var SKY = { "high-rise": { h: [24, 0], w: [10, 17], crowns: ["setback", "mast", "flat", "setback"] }, mixed: { h: [14, 40], w: [12, 22], crowns: ["flat", "setback", "roof", "mansard"] },
    "low-rise": { h: [9, 19], w: [17, 27], crowns: ["mansard", "roof", "courtyard", "courtyard"] } };
  // what a city's filler should be: from its landmarks where it has them, else from its size tier alone
  function profile(data, cityId) {
    var city = data.cities[cityId], tier = TIER[city.t] || TIER[3];
    var core = rank(data, cityId).filter(function (id) { return data.landmarks[id].mode === "core"; }).length;
    var sky = core ? SKY[city.skyline] : null;
    if (!sky) return { source: "population", tier: city.t, skyline: null, count: tier.count, h: tier.h.slice(), w: tier.w, step: tier.step, crowns: ["flat", "setback", "roof", "mast"], yaw: 0, core: core };
    var h = sky.h.slice(); if (!h[1]) h[1] = Math.round(clamp(shownHeight(city.med || 100) * 1.1, 44, 90));
    return { source: "landmarks", tier: city.t, skyline: city.skyline, count: Math.min(36, 6 + 2 * core), h: h, w: sky.w, step: city.skyline === "low-rise" ? 34 : 30, crowns: sky.crowns, yaw: city.yaw * Math.PI / 180, core: core };
  }
  function blockRect(b) {
    var p = project3D(b.x, b.y, 0, 0, 0, 0), half = (b.w + b.d) * ISO_X / 2, deep = (b.w + b.d) / 4;
    return { x0: p[0] - half, x1: p[0] + half, y0: p[1] - b.h - b.elev - (b.crown === "mast" ? 16 : 11) - deep, y1: p[1] + deep };
  }
  function blocks(pro, seed, marks, count, land) {
    var rnd = mulberry32(seed), out = [], cells = [], step = pro.step, c = Math.cos(pro.yaw), s = Math.sin(pro.yaw), reach = 18;
    function range(a, b) { return a + rnd() * (b - a); }
    for (var i = -reach; i <= reach; i++) for (var j = -reach; j <= reach; j++) cells.push({ i: i, j: j, k: Math.hypot(i, j) + rnd() * 1.6 });
    cells.sort(function (a, b) { return a.k - b.k; });
    var coreCount = Math.ceil(count * 0.6), far = Math.sqrt(count) * 1.4 + 2;
    for (var n = 0; n < cells.length && out.length < count; n++) {
      var cell = cells[n], core = out.length < coreCount, spread = core ? 0 : clamp(Math.hypot(cell.i, cell.j) / far, 0.25, 1);
      if (!core && rnd() < 0.35) continue;                               // the outskirts are thinner
      var gx = cell.i * step + (core ? 0 : range(-9, 9)), gy = cell.j * step + (core ? 0 : range(-9, 9));
      var w = Math.round(range(pro.w[0], pro.w[1]) * (core ? 1 : 1.1)), d = Math.round(range(pro.w[0], pro.w[1]));
      var h = Math.round(range(pro.h[0], pro.h[1]) * (core ? 1 : 0.65));
      var b = { x: gx * c - gy * s, y: gx * s + gy * c, w: w, d: d, h: Math.max(7, h), elev: rnd() < 0.18 ? Math.round(range(3, 8)) : 0,
        yaw: +(pro.yaw + (core ? 0 : range(-0.9, 0.9) * spread)).toFixed(4), core: core, crown: pro.crowns[Math.floor(rnd() * pro.crowns.length)], tone: rnd() < 0.55 ? "parch" : "slate" };
      var rb = radius(b), rect = blockRect(b);
      if (land) { var bp = project3D(b.x, b.y, 0, 0, 0, 0); if (!land(bp[0], bp[1])) continue; }        // Wave 37: filler never stands in the sea
      if (out.some(function (o) { return Math.hypot(o.x - b.x, o.y - b.y) < rb + radius(o) + GAP; })) continue;
      if (marks.some(function (m) {
        if (m.satellite && Math.hypot(m.x - b.x, m.y - b.y) < 90) return true;                          // nothing dense around a satellite
        var fp = m.rec.footprint, yaw = m.rec.yaw;
        if (rectDistance(b.x - m.x, b.y - m.y, fp.w * m.f, fp.d * m.f, yaw) < rb + GAP) return true;    // never on its footprint
        return b.x + b.y >= m.x + m.y - rb && hits(rect, m.rect, 2);                                     // never in front of it on screen
      })) continue;
      out.push(b);
    }
    if (land && out.length < Math.min(count, 6)) return blocks(pro, seed, marks, count, null);   // an island or a thin coast: keep the starter set rather than leave a city empty
    // importance: tall and wide first, the core ahead of the outskirts; the order never changes once the layout exists
    out.map(function (b, i) { return { b: b, i: i, v: b.h + 0.6 * (b.w + b.d) / 2 + (b.core ? 15 : 0) }; }).sort(function (p, q) { return q.v - p.v || p.i - q.i; }).forEach(function (e, r) { e.b.rank = r; e.b.step = blockStep(r, out.length); });
    return out;
  }
  // how much of a city's filler shows at a zoom step: nothing below 3, then 35%, 60%, 85%, all. A narrow screen shows about two thirds of each step.
  var FRAC = { 3: 0.35, 4: 0.6, 5: 0.85, 6: 1 }, FLOOR = 4;   // Wave 37: every town and city shows at least 4 buildings from zoom 3 (8 at full detail for the smallest tier)
  function blockCount(zoom, n, narrow) { if (zoom < 3 || !n) return 0; return Math.max(Math.min(FLOOR, n), Math.ceil(n * FRAC[Math.min(6, zoom)] * (narrow ? 0.65 : 1))); }
  function blockStep(rank, n) { for (var z = 3; z <= 6; z += 1) if (rank < Math.max(Math.min(FLOOR, n), Math.ceil(n * FRAC[z]))) return z; return 6; }
  // how many landmarks show at a zoom step (1..6); a narrow screen shows about two thirds. Everything shows at 6.
  function shown(zoom, total, narrow) {
    if (zoom < 2) return 0; if (zoom < 3) return Math.min(1, total); if (zoom >= 6) return total;
    var n = zoom < 4 ? 4 : zoom < 5 ? 12 : 28; return Math.min(total, narrow ? Math.ceil(n * 2 / 3) : n);
  }
  // { data, city | solo, seed, zoom, narrow } -> the scene. Landmarks sit at their real places; the seed only moves filler.
  function scene(o) {
    var data = o.data, zoom = o.zoom == null ? 4 : o.zoom;
    if (o.solo) {
      var r = data.landmarks[o.solo];
      return { kind: "standalone", marks: zoom < 2 ? [] : [{ id: o.solo, rec: r, x: 0, y: 0, f: sizeOf(r), rect: screenRect(r, 0, 0, sizeOf(r)) }], blocks: [], total: 1, profile: null, plinth: zoom >= 2 };
    }
    var ids = rank(data, o.city), all = placeLandmarks(data, ids, o.land), marks = all.slice(0, shown(zoom, all.length, o.narrow)), pro = profile(data, o.city);
    // Wave 36: ONE layout per city. Every landmark slot and every filler slot is fixed by the city and its seed alone, never by the zoom, the screen or which landmarks happen to
    // be showing. Zooming only decides how many of those slots are shown: the biggest buildings first, the small infill later, each in the slot it already owned.
    var full = blocks(pro, o.seed == null ? 1 : o.seed, all, pro.count, o.land), n = full.length, shownN = blockCount(zoom, n, o.narrow);
    return { kind: ids.length ? "city" : "plain", marks: marks, blocks: full.filter(function (b) { return b.rank < shownN; }), total: ids.length, profile: pro, plinth: false, slots: n };
  }

  // ---- painting ----
  function solids(b) {
    var out = [], c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    function box(w, d, z0, z1, tone, tw, td, ox, oy) {
      function ring(W, D, z) { return [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]].map(function (p) { var x = p[0] + (ox || 0), y = p[1] + (oy || 0); return [b.x + x * c - y * s, b.y + x * s + y * c, z]; }); }
      var lo = ring(w, d, z0), hi = ring(tw == null ? w : tw, td == null ? d : td, z1), faces = [hi];
      for (var i = 0; i < 4; i++) faces.push([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]]);
      var mid = [0, 1].map(function (k) { return lo.concat(hi).reduce(function (a, p) { return a + p[k]; }, 0) / 8; });
      out.push({ faces: faces, tone: tone, mid: [mid[0], mid[1], (z0 + z1) / 2] });
    }
    var z = b.elev, top = z + b.h;
    if (b.elev) box(b.w, b.d, 0, b.elev, "slate");
    var w = b.w - (b.elev ? 3 : 0), d = b.d - (b.elev ? 3 : 0);
    if (b.crown === "courtyard") {   // a perimeter block: four wings around an open middle
      var t = Math.min(w, d) * 0.28;
      var wings = [[w, t, 0, -(d - t) / 2], [t, d - 2 * t, -(w - t) / 2, 0], [t, d - 2 * t, (w - t) / 2, 0], [w, t, 0, (d - t) / 2]];
      wings.sort(function (p, q) { return (p[2] * (c + s) + p[3] * (c - s)) - (q[2] * (c + s) + q[3] * (c - s)); });
      wings.forEach(function (g2) { box(g2[0], g2[1], z, top, b.tone, null, null, g2[2], g2[3]); });
      return out;
    }
    box(w, d, z, top, b.tone);
    if (b.crown === "flat") box(b.w * 0.8, b.d * 0.8, top, top + 2.5, "parch");
    else if (b.crown === "setback") box(b.w * 0.55, b.d * 0.55, top, top + 9, b.tone);
    else if (b.crown === "roof") box(b.w - 2, b.d - 2, top, top + 9, "slate", b.w - 2, 1);
    else if (b.crown === "mansard") { box(w, d, top, top + 6, "slate", w * 0.72, d * 0.72); box(w * 0.72, d * 0.72, top + 6, top + 8, "parch", w * 0.4, d * 0.4); }
    else { box(b.w * 0.5, b.d * 0.5, top, top + 4, "parch"); box(2, 2, top + 4, top + 16, "parch"); }
    return out;
  }
  function path(ctx, pts) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); }
  // a block's visible faces, back to front, as screen polygons with the theme token each one is painted with
  function buildingFaces(b) {
    var out = [];
    solids(b).forEach(function (sol) {
      sol.faces.forEach(function (f) {
        var n = normal(f), fc = [0, 1, 2].map(function (k) { return f.reduce(function (a, p) { return a + p[k]; }, 0) / f.length; });
        if (n[0] * (fc[0] - sol.mid[0]) + n[1] * (fc[1] - sol.mid[1]) + n[2] * (fc[2] - sol.mid[2]) < 0) n = [-n[0], -n[1], -n[2]];
        if (n[0] + n[1] + n[2] <= 1e-6) return;
        out.push({ pts: f.map(function (p) { return project3D(p[0], p[1], p[2], 0, 0, 0); }), tok: TONES[sol.tone][shade(n)] });
      });
    });
    return out;
  }
  function drawBuilding(ctx, b) {
    buildingFaces(b).forEach(function (f) { path(ctx, f.pts); ctx.closePath(); ctx.fillStyle = T[f.tok]; ctx.fill(); ctx.stroke(); });
  }
  // The scene as one back-to-front list, for painters that are not canvas (the live map draws SVG): { box, items }
  //   { k: "poly", pts: [[x, y]...], tok }   a block face, in the same coordinates as a landmark's rect
  //   { k: "mark", m, x, y }                 a landmark: m.rec.img / m.f give its sprite box relative to (x, y)
  function display(sc) {
    var items = sc.blocks.map(function (b) { return { d: b.x + b.y, b: b }; }).concat(sc.marks.map(function (m) { return { d: m.x + m.y, m: m }; })), out = [];
    items.sort(function (a, b) { return a.d - b.d; }).forEach(function (it) {
      if (it.b) buildingFaces(it.b).forEach(function (f) { out.push({ k: "poly", pts: f.pts, tok: f.tok, step: it.b.step }); });
      else { var p = project3D(it.m.x, it.m.y, 0, 0, 0, 0); out.push({ k: "mark", m: it.m, x: p[0], y: p[1] }); }
    });
    return { box: extent(sc), items: out };
  }
  function drawVector(ctx, snap, x, y, f) {
    ctx.save(); ctx.translate(x, y); ctx.scale(f, f); ctx.lineWidth = 0.9 / Math.max(0.5, f);
    snap.faces.forEach(function (face) {
      var col = T[TONES[face.t][face.s || 0]];
      path(ctx, face.v.map(function (i) { return snap.vertices[i]; }));
      if (face.l) { ctx.save(); ctx.strokeStyle = T[TONES[face.t][face.s || 1]]; ctx.lineWidth = face.l; ctx.stroke(); ctx.restore(); return; }
      ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      if (face.x) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = 0.6; ctx.stroke(); ctx.restore(); } else ctx.stroke();
    });
    ctx.restore();
  }
  function extent(sc) {
    var e = null;
    function add(r) { e = e ? { x0: Math.min(e.x0, r.x0), y0: Math.min(e.y0, r.y0), x1: Math.max(e.x1, r.x1), y1: Math.max(e.y1, r.y1) } : { x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 }; }
    sc.marks.forEach(function (m) { add(m.rect); }); sc.blocks.forEach(function (b) { add(blockRect(b)); });
    return e;
  }
  // Paint a scene into box {x,y,w,h}. assets(mark, sc) returns {image} | {vector} | null. Returns the transform.
  function draw(ctx, sc, box, assets, maxScale) {
    var e = extent(sc); if (!e) return null;
    var k = Math.min(box.w / (e.x1 - e.x0), box.h / (e.y1 - e.y0), maxScale || 2.4), tx = box.x + box.w / 2 - (e.x0 + e.x1) / 2 * k, ty = box.y + box.h / 2 - (e.y0 + e.y1) / 2 * k;
    ctx.save(); ctx.translate(tx, ty); ctx.scale(k, k); ctx.lineJoin = "round"; ctx.strokeStyle = T.ink; ctx.lineWidth = 0.9 / Math.max(0.6, Math.min(k, 1.6));
    if (sc.plinth) sc.marks.forEach(function (m) {   // a soft patch of ground that fades out: no ring, no hard edge
      var b = m.rec.bounds, rx = (b.x1 - b.x0) * m.f * 0.72, col = Th.rgb(T.side).join(",");
      ctx.save(); ctx.translate((m.rect.x0 + m.rect.x1) / 2, m.rect.y1 - rx * 0.36); ctx.scale(rx, rx * 0.56);
      var gr = ctx.createRadialGradient(0, 0, 0.3, 0, 0, 1); gr.addColorStop(0, "rgba(" + col + ",1)"); gr.addColorStop(1, "rgba(" + col + ",0)"); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 1, 0, 7); ctx.fill(); ctx.restore();
    });
    var items = sc.blocks.map(function (b) { return { d: b.x + b.y, b: b }; }).concat(sc.marks.map(function (m) { return { d: m.x + m.y, m: m }; }));
    items.sort(function (a, b) { return a.d - b.d; }).forEach(function (it) {
      if (it.b) return drawBuilding(ctx, it.b);
      var m = it.m, p = project3D(m.x, m.y, 0, 0, 0, 0), a = assets && assets(m);
      if (!a) return;
      if (a.vector) drawVector(ctx, a.vector, p[0], p[1], m.f);
      else { var i = m.rec.img; ctx.drawImage(a.image, p[0] + i.x * m.f, p[1] + i.y * m.f, i.w * m.f, i.h * m.f); }
    });
    ctx.restore(); return { k: k, x: tx, y: ty };
  }
  var api = { ISO_X: ISO_X, ISO_Y: ISO_Y, GAP: GAP, TONES: TONES, shade: shade, mulberry32: mulberry32, project3D: project3D, ground: ground, normal: normal, rectDistance: rectDistance, radius: radius, hits: hits,
    rank: rank, display: display, buildingFaces: buildingFaces, profile: profile, placeLandmarks: placeLandmarks, blocks: blocks, blockRect: blockRect, shown: shown, blockCount: blockCount, isFamous: function (id) { return FAMOUS.indexOf(id) >= 0; }, FLOOR: FLOOR, shownHeight: shownHeight, scene: scene, solids: solids, extent: extent, draw: draw };
  if (typeof module === "object" && module.exports) module.exports = api; else g.IsoCity = api;
})(typeof window !== "undefined" ? window : globalThis);
