/* Isometric city cluster engine (lab). Pure maths plus a canvas painter; no DOM of its own.
   Ground frame: x east, y south, z up. Buildings rotate on the GROUND (yaw) before projection, never in screen space. */
(function (g) {
  "use strict";
  var ISO_X = Math.cos(Math.PI / 6), ISO_Y = 0.5, GAP = 4;
  // one frosted palette for every landmark and building; five steps: top, lit, mid-lit, mid, shade
  var TONES = { slate: ["#9AA9C4", "#8293B1", "#6B7C9C", "#52617F", "#3A4761"], parch: ["#F4EFE2", "#E2DCCD", "#CEC8B9", "#B1AC9F", "#938E86"] };
  // which step a face takes, from its outward normal: light comes from the upper left
  function shade(n) {
    var len = Math.hypot(n[0], n[1], n[2]) || 1, up = n[2] / len; if (up > 0.92) return 0;
    var a = Math.atan2(n[0], n[1]) * 180 / Math.PI, i = 1 + Math.max(0, Math.min(3, Math.round((a + 30) / 40)));
    return up > 0.45 ? Math.max(1, i - 1) : i;
  }
  var STROKE = "#0F172A";
  function mulberry32(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function project3D(lx, ly, z, yaw, originX, originY) {
    var c = Math.cos(yaw), s = Math.sin(yaw), rx = lx * c - ly * s, ry = lx * s + ly * c;
    return [originX + (rx - ry) * ISO_X, originY + (rx + ry) * ISO_Y - z];
  }
  function normal(f) { var a = f[0], n = [0, 0, 0]; for (var i = 1; i + 1 < f.length; i++) { var u = [f[i][0] - a[0], f[i][1] - a[1], f[i][2] - a[2]], v = [f[i + 1][0] - a[0], f[i + 1][1] - a[1], f[i + 1][2] - a[2]]; n[0] += u[1] * v[2] - u[2] * v[1]; n[1] += u[2] * v[0] - u[0] * v[2]; n[2] += u[0] * v[1] - u[1] * v[0]; } return n; }
  // Painter's order for boxes {lo:[x,y,z], hi:[x,y,z]}: "a before b" if b is above it or nearer along x or y.
  function behind(a, b) {
    var e = 0.01, ox = a.lo[0] < b.hi[0] - e && b.lo[0] < a.hi[0] - e, oy = a.lo[1] < b.hi[1] - e && b.lo[1] < a.hi[1] - e;
    if (ox && oy) return a.lo[2] + a.hi[2] < b.lo[2] + b.hi[2];
    if (a.hi[0] <= b.lo[0] + e && !(b.hi[1] <= a.lo[1] + e)) return true;
    if (a.hi[1] <= b.lo[1] + e && !(b.hi[0] <= a.lo[0] + e)) return true;
    return false;
  }
  function depthOf(s) { return s.lo[0] + s.hi[0] + s.lo[1] + s.hi[1] + (s.lo[2] + s.hi[2]); }
  function depthSort(list) {
    var left = list.slice().sort(function (a, b) { return depthOf(a) - depthOf(b); }), out = [];
    var waits = left.map(function (b) { return left.filter(function (a) { return a !== b && behind(a, b) && !behind(b, a); }); }), done = new Set(), src = left.slice();
    while (out.length < src.length) {
      var pick = -1;
      for (var i = 0; i < src.length; i++) if (!done.has(src[i]) && waits[i].every(function (a) { return done.has(a); })) { pick = i; break; }
      if (pick < 0) pick = src.findIndex(function (s) { return !done.has(s); });   // a cycle: take the farthest
      done.add(src[pick]); out.push(src[pick]);
    }
    return out;
  }
  // distance from a ground point to a rectangle of size w x d turned by yaw, centred on 0,0
  function rectDistance(x, y, w, d, yaw) {
    var c = Math.cos(yaw), s = Math.sin(yaw), lx = x * c + y * s, ly = -x * s + y * c;
    return Math.hypot(Math.max(0, Math.abs(lx) - w / 2), Math.max(0, Math.abs(ly) - d / 2));
  }
  function radius(b) { return Math.hypot(b.w, b.d) / 2; }
  var TIERS = { 1: { name: "Town", count: 5 }, 2: { name: "City", count: 7 }, 3: { name: "Hub", count: 10 } };
  function lod(zoom) { return zoom < 2 ? "none" : zoom < 4 ? "hero" : "full"; }

  // does a building in front of the landmark hide more than its very foot?
  function covers(b, hero) {
    if (!isFront(b, hero)) return false;
    var p = project3D(b.x, b.y, 0, 0, 0, 0), half = (b.w + b.d) * ISO_X / 2, B = hero.bounds, inset = (B.x1 - B.x0) * 0.08, foot = (B.y1 - B.y0) * 0.18;
    var top = p[1] - b.h - b.elev - (b.crown === "flat" ? 3 : 16) - (b.w + b.d) / 4, bottom = p[1] + (b.w + b.d) / 4;
    return p[0] + half > B.x0 + inset && p[0] - half < B.x1 - inset && top < B.y1 - foot && bottom > B.y0;
  }
  function isFront(b, hero) {
    var c = Math.cos(hero.yaw), s = Math.sin(hero.yaw), hw = hero.footprint.w / 2, hd = hero.footprint.d / 2;
    var lx = b.x * c + b.y * s, ly = -b.x * s + b.y * c, px = Math.max(-hw, Math.min(hw, lx)), py = Math.max(-hd, Math.min(hd, ly));
    return !(b.x + b.y < (px * c - py * s) + (px * s + py * c));
  }
  // Push buildings apart and off the landmark until nothing overlaps.
  function relax(list, hero) {
    for (var it = 0; it < 400; it++) {
      var moved = false;
      for (var i = 0; i < list.length; i++) {
        var a = list[i], ra = radius(a);
        if (hero && rectDistance(a.x, a.y, hero.footprint.w, hero.footprint.d, hero.yaw) < ra + GAP - 0.01) { var m = Math.hypot(a.x, a.y) || 1; a.x += (a.x / m || 0.7) * 3; a.y += (a.y / m || 0.7) * 3; moved = true; }
        for (var j = i + 1; j < list.length; j++) {
          var b = list[j], dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), need = ra + radius(b) + GAP;
          if (dist < need - 0.01) { var ux = dist ? dx / dist : 1, uy = dist ? dy / dist : 0, push = (need - dist) / 2 + 0.05; a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push; moved = true; }
        }
      }
      if (!moved) return true;
    }
    return false;
  }
  // { seed, tier, hero } -> { buildings:[{x,y,w,d,h,elev,yaw,core,crown,anchor}], tier }. Same seed, same city.
  function cluster(opts) {
    var rnd = mulberry32(opts.seed), tier = TIERS[opts.tier] ? opts.tier : 2, count = TIERS[tier].count, hero = opts.hero || null;
    function range(a, b) { return a + rnd() * (b - a); }
    var anchors = hero ? ["left", "right", "rear", "front", "approach"].map(function (k) { return { k: k, x: hero.anchors[k].x, y: hero.anchors[k].y }; }) : [{ k: "centre", x: 0, y: 0 }];
    for (var i = anchors.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), t = anchors[i]; anchors[i] = anchors[j]; anchors[j] = t; }
    var out = [], step = 34, used = {}, coreCount = Math.ceil(count * 0.6);
    for (var n = 0; n < count; n++) {
      var core = n < coreCount, a = anchors[n % anchors.length];
      var b = { w: Math.round(range(12, 24)), d: Math.round(range(12, 24)), h: Math.round(range(12, 26) + (core ? range(0, 6 * tier) : 0)),
        elev: rnd() < 0.35 ? Math.round(range(5, 16)) : 0, yaw: core ? 0 : +range(-1.4, 1.4).toFixed(3), core: core,
        crown: ["flat", "setback", "roof", "mast"][Math.floor(rnd() * 4)], tone: rnd() < 0.7 ? "slate" : "parch", anchor: a.k };
      // core: snap to a grid around the socket. outskirts: further out, free.
      var away = Math.hypot(a.x, a.y) || 1, ux = a.x / away, uy = a.y / away, reach = core ? 0 : range(30, 62), x, y, tries = 0;
      do { x = a.x + ux * reach + (core ? Math.round(range(-2, 2)) * step : range(-45, 45)); y = a.y + uy * reach + (core ? Math.round(range(-2, 2)) * step : range(-45, 45)); tries++; } while (core && used[x + "," + y] && tries < 8);
      used[x + "," + y] = true; b.x = x; b.y = y; out.push(b);
    }
    var clean = relax(out, hero);
    // Keep the landmark readable: whatever stands in front of it is low, and steps aside until it no longer covers it.
    if (hero) {
      for (var pass = 0; pass < 60; pass++) {
        var blocking = out.filter(function (b) { return covers(b, hero); });
        if (!blocking.length) break;
        blocking.forEach(function (b) { b.h = Math.min(b.h, 14); b.elev = 0; b.crown = "flat"; var m = Math.hypot(b.x, b.y) || 1; b.x += (b.x / m || 0.7) * 6; b.y += (b.y / m || 0.7) * 6; });
        clean = relax(out, hero);
      }
    }
    return { buildings: out, tier: tier, clean: clean };
  }
  // one building as solids in its own yaw: plinth riser (if raised), body, crown
  function solids(b) {
    var out = [];
    function box(w, d, z0, z1, tone, tw, td) {
      var c = Math.cos(b.yaw), s = Math.sin(b.yaw);
      function ring(W, D, z) { return [[-W / 2, -D / 2], [W / 2, -D / 2], [W / 2, D / 2], [-W / 2, D / 2]].map(function (p) { return [b.x + p[0] * c - p[1] * s, b.y + p[0] * s + p[1] * c, z]; }); }
      var lo = ring(w, d, z0), hi = ring(tw == null ? w : tw, td == null ? d : td, z1), faces = [hi];
      for (var i = 0; i < 4; i++) faces.push([lo[i], lo[(i + 1) % 4], hi[(i + 1) % 4], hi[i]]);
      out.push({ faces: faces, tone: tone, mid: [b.x, b.y, (z0 + z1) / 2] });
    }
    var z = b.elev, top = z + b.h;
    if (b.elev) box(b.w, b.d, 0, b.elev, "slate");
    box(b.w - (b.elev ? 3 : 0), b.d - (b.elev ? 3 : 0), z, top, b.tone);
    if (b.crown === "flat") box(b.w * 0.8, b.d * 0.8, top, top + 2.5, "parch");
    else if (b.crown === "setback") box(b.w * 0.55, b.d * 0.55, top, top + 9, b.tone);
    else if (b.crown === "roof") box(b.w - 2, b.d - 2, top, top + 10, "slate", b.w - 2, 1);
    else { box(b.w * 0.5, b.d * 0.5, top, top + 4, "parch"); box(2, 2, top + 4, top + 16, "parch"); }
    return out;
  }
  function path(ctx, pts) { ctx.beginPath(); pts.forEach(function (p, i) { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); }); }
  function drawBuilding(ctx, b, ox, oy) {
    solids(b).forEach(function (s) {
      s.faces.forEach(function (f) {
        var n = normal(f), fc = [0, 1, 2].map(function (k) { return f.reduce(function (a, p) { return a + p[k]; }, 0) / f.length; });
        if (n[0] * (fc[0] - s.mid[0]) + n[1] * (fc[1] - s.mid[1]) + n[2] * (fc[2] - s.mid[2]) < 0) n = [-n[0], -n[1], -n[2]];
        if (n[0] + n[1] + n[2] <= 1e-6) return;
        path(ctx, f.map(function (p) { return project3D(p[0], p[1], p[2], 0, ox, oy); })); ctx.closePath(); ctx.fillStyle = TONES[s.tone][shade(n)]; ctx.fill(); ctx.stroke();
      });
    });
  }
  function drawHero(ctx, snap, ox, oy) {
    snap.faces.forEach(function (f) {
      path(ctx, f.v.map(function (i) { return [ox + snap.vertices[i][0], oy + snap.vertices[i][1]]; }));
      if (f.l) { ctx.save(); ctx.strokeStyle = TONES[f.t][f.s || 1]; ctx.lineWidth = f.l; ctx.stroke(); ctx.restore(); return; }
      ctx.closePath(); ctx.fillStyle = TONES[f.t][f.s]; ctx.fill();
      if (f.x) { ctx.save(); ctx.strokeStyle = TONES[f.t][f.s]; ctx.lineWidth = 0.6; ctx.stroke(); ctx.restore(); } else ctx.stroke();   // curved surfaces hide their facet seams
    });
  }
  // Paint order: buildings behind the landmark's footprint, the landmark, then buildings in front.
  function order(buildings, hero) {
    var items = buildings.map(function (b) { var r = radius(b); return { b: b, lo: [b.x - r, b.y - r, 0], hi: [b.x + r, b.y + r, 1] }; });
    var list = depthSort(items).map(function (i) { return i.b; });
    if (!hero) return list;
    return list.filter(function (b) { return !isFront(b, hero); }).concat([null], list.filter(function (b) { return isFront(b, hero); }));
  }
  function extent(buildings, hero) {
    var e = hero ? { x0: hero.bounds.x0, y0: hero.bounds.y0, x1: hero.bounds.x1, y1: hero.bounds.y1 } : { x0: 0, y0: 0, x1: 0, y1: 0 };
    buildings.forEach(function (b) { solids(b).forEach(function (s) { s.faces.forEach(function (f) { f.forEach(function (p) { var q = project3D(p[0], p[1], p[2], 0, 0, 0); e.x0 = Math.min(e.x0, q[0]); e.x1 = Math.max(e.x1, q[0]); e.y0 = Math.min(e.y0, q[1]); e.y1 = Math.max(e.y1, q[1]); }); }); }); });
    return e;
  }
  // Draw a whole cluster centred in the box {x,y,w,h}; returns the scale used.
  function render(ctx, o) {
    var level = o.zoom == null ? "full" : lod(o.zoom); if (level === "none") return 0;
    var list = level === "full" ? o.buildings : [], e = extent(list, o.hero), k = Math.min(o.box.w / (e.x1 - e.x0), o.box.h / (e.y1 - e.y0), o.maxScale || 2);
    var ox = -(e.x0 + e.x1) / 2, oy = -(e.y0 + e.y1) / 2;
    ctx.save(); ctx.translate(o.box.x + o.box.w / 2, o.box.y + o.box.h / 2); ctx.scale(k, k);
    ctx.lineJoin = "round"; ctx.strokeStyle = STROKE; ctx.lineWidth = 0.9 / Math.max(0.6, Math.min(k, 1.6));   // outlines stay crisp at any size
    order(list, o.hero).forEach(function (b) { if (b) drawBuilding(ctx, b, ox, oy); else drawHero(ctx, o.hero, ox, oy); });
    if (o.anchors && o.hero) Object.keys(o.hero.anchors).forEach(function (name) { var a = o.hero.anchors[name], p = project3D(a.x, a.y, 0, 0, ox, oy); ctx.fillStyle = "#2DD4BF"; ctx.fillRect(p[0] - 2, p[1] - 2, 4, 4); ctx.font = "7px system-ui"; ctx.fillText(name, p[0] + 3, p[1]); });
    ctx.restore(); return k;
  }
  var api = { shade: shade, ISO_X: ISO_X, ISO_Y: ISO_Y, GAP: GAP, TONES: TONES, TIERS: TIERS, mulberry32: mulberry32, project3D: project3D, normal: normal, depthSort: depthSort, rectDistance: rectDistance, covers: covers, radius: radius, lod: lod, cluster: cluster, solids: solids, order: order, extent: extent, render: render };
  if (typeof module === "object" && module.exports) module.exports = api; else g.IsoCity = api;
})(typeof window !== "undefined" ? window : globalThis);
