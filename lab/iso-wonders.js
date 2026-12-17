/* Procedural natural wonders (lab). Needs iso-city.js for the ground-plane projection, PRNG and face lighting.
   Each wonder is a small seeded height field plus a few solids, painted back to front. Ground: x east, y south, z up. */
(function (g) {
  "use strict";
  var node = typeof module === "object" && module.exports, I = node ? require("../js/iso-city.js") : g.IsoCity, Th = node ? require("../js/iso-theme.js") : g.IsoTheme, T = Th.tokens;
  // colours are theme token names (iso-theme.css); they are looked up when drawing, so a palette change needs no edits here
  var A = "top", B = "lit", C = "side", D = "shade";
  // material -> colour for each of the five light steps (top, lit, mid-lit, mid, shade)
  var MAT = { snow: [A, A, A, B, B], sand: [B, A, B, B, C], land: [C, A, B, C, D], rock: [B, B, C, C, D], dark: [C, C, C, D, D], water: [D, C, C, D, D] };
  var R = 100, N = 36;

  function noise(seed) {
    var rnd = I.mulberry32(seed), t = []; for (var i = 0; i < 256; i++) t.push(rnd() * 2 - 1);
    function at(x, y) { return t[(x * 37 + y * 101 & 255)]; }
    return function (x, y) { var xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
      return (at(xi, yi) * (1 - a) + at(xi + 1, yi) * a) * (1 - b) + (at(xi, yi + 1) * (1 - a) + at(xi + 1, yi + 1) * a) * b; };
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function ramp(a, b, v) { var t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
  function hyp(u, v) { return Math.hypot(u, v); }
  function cone(u, v, cu, cv, r, h, p) { return h * Math.pow(Math.max(0, 1 - hyp(u - cu, v - cv) / r), p || 1); }
  // distance to a polyline, for rivers, fjords and canyons
  function seg(u, v, line) { var best = 9; for (var i = 0; i + 1 < line.length; i++) { var ax = line[i][0], ay = line[i][1], dx = line[i + 1][0] - ax, dy = line[i + 1][1] - ay, t = clamp(((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy), 0, 1); best = Math.min(best, hyp(u - ax - dx * t, v - ay - dy * t)); } return best; }

  // ---- solids. Each returns items {key, pts:[[x,y,z]], fill, ink}
  function P(u, v, z) { return [u * R, v * R, z]; }
  function item(pts, fill, ink, lift) { var k = 0; pts.forEach(function (p) { k += p[0] + p[1] + p[2] * 0.02; }); return { pts: pts, fill: fill, ink: ink !== false, key: k / pts.length + (lift || 0) }; }
  function prism(out, u, v, r, sides, z0, z1, mat, turn, r1, cap) {
    var lo = [], hi = [], key = (u + v) * R + 0.5 + r * R * 0.5; r1 = r1 == null ? r : r1;
    for (var i = 0; i < sides; i++) { var a = (turn || 0) + i * 2 * Math.PI / sides; lo.push(P(u + Math.cos(a) * r, v + Math.sin(a) * r, z0)); hi.push(P(u + Math.cos(a) * r1, v + Math.sin(a) * r1, z1)); }
    for (var j = 0; j < sides; j++) {
      var m = (turn || 0) + (j + 0.5) * 2 * Math.PI / sides, n = [Math.cos(m), Math.sin(m), (r - r1) * R / Math.max(1, z1 - z0)];
      if (n[0] + n[1] + n[2] <= 0) continue;
      var f = item([lo[j], lo[(j + 1) % sides], hi[(j + 1) % sides], hi[j]], MAT[mat][I.shade(n)]); f.key = key + (n[0] + n[1]) * 0.01; out.push(f);
    }
    if (r1 > 0) { var top = item(hi, MAT[cap || mat][0]); top.key = key + 0.02; out.push(top); }
  }
  function tree(out, u, v, z, h, r) { prism(out, u, v, r, 6, z + h * 0.15, z + h, "land", 0.3, 0); }
  function column(out, u, v, r, z0, z1, mat) { prism(out, u, v, r, 6, z0, z1, mat || "rock", 0, r, "sand"); }
  // a free-standing arch in a vertical plane turned by yaw
  function arch(out, u, v, z, w, h, t, yaw) {
    var c = Math.cos(yaw), s = Math.sin(yaw), outer = [], inner = [], steps = 12;
    for (var i = 0; i <= steps; i++) { var a = Math.PI * i / steps; outer.push([-Math.cos(a) * w, Math.sin(a) * h]); inner.push([-Math.cos(a) * w * 0.55, Math.sin(a) * h * 0.66]); }
    function at(p, side) { return [u * R + p[0] * c - side * t * s, v * R + p[0] * s + side * t * c, z + p[1]]; }
    for (var k = 0; k < steps; k++) {
      var q = [outer[k], outer[k + 1], inner[k + 1], inner[k]];
      var top = item([at(outer[k], -0.5), at(outer[k + 1], -0.5), at(outer[k + 1], 0.5), at(outer[k], 0.5)], k < steps / 2 ? D : A); top.key += 1; out.push(top);
      var face = item(q.map(function (p) { return at(p, 0.5); }), k < steps / 2 ? B : A); face.key += 3; out.push(face);
    }
  }

  // ---- the wonders. h(u,v,n) = height, m(u,v,z,slope,n) = material, extra(out, rnd, hAt) = solids, fx = gentle motion
  var W = [];
  function add(id, name, kind, def) { def.id = id; def.name = name; def.kind = kind; W.push(def); }
  var VOL = "Volcanoes and craters", ALP = "Peaks and pillars", CAN = "Canyons, mesas and arches", FAL = "Waterfalls", FJ = "Fjords and sea cliffs", SEA = "Reefs and seas", ECO = "Forests, wetlands and deserts";
  function peakMat(line) { return function (u, v, z, s, n) { return z > line + n(u * 7, v * 7) * 7 ? "snow" : "dark"; }; }
  function volcano(o) {
    return function (u, v, n) { var r = hyp(u, v), z = o.h * Math.pow(Math.max(0, 1 - r / o.base), o.p); if (r < o.lip) z = o.h * Math.pow(1 - o.lip / o.base, o.p) - o.dip * (1 - Math.pow(r / o.lip, 2)); return z + (z > 2 ? n(u * 9, v * 9) * o.rough : 0); };
  }
  add("fuji", "Mount Fuji", VOL, { h: volcano({ h: 112, base: 0.92, p: 1.55, lip: 0.09, dip: 8, rough: 1.5 }), m: peakMat(44), fx: [{ t: "cloud", u: -0.35, v: 0.25, z: 36 }] });
  add("kilimanjaro", "Kilimanjaro", VOL, { h: volcano({ h: 88, base: 0.95, p: 1.05, lip: 0.24, dip: 7, rough: 4 }), m: peakMat(52), extra: function (o, rnd, at) { for (var i = 0; i < 26; i++) { var a = rnd() * 6.3, r = 0.62 + rnd() * 0.2, u = Math.cos(a) * r, v = Math.sin(a) * r; tree(o, u, v, at(u, v), 8, 0.025); } } });
  add("eyjafjallajokull", "Eyjafjallajökull", VOL, { h: volcano({ h: 56, base: 0.95, p: 0.9, lip: 0.16, dip: 10, rough: 5 }), m: peakMat(24), fx: [{ t: "plume", u: 0, v: 0, z: 46 }] });
  add("thera", "Thera (Santorini)", VOL, { sea: true, h: function (u, v, n) { var r = hyp(u, v), a = Math.atan2(v, u), gap = Math.abs(a - 2.4) < 0.55 ? 0 : 1; return gap * 34 * ramp(0.42, 0.52, r) * (1 - ramp(0.55, 0.85, r)) + cone(u, v, 0, 0, 0.17, 15) + (r > 0.45 && r < 0.8 ? n(u * 8, v * 8) * 3 * gap : 0); },
    m: function (u, v, z) { return z < 1.5 ? "water" : z > 24 ? "snow" : "rock"; }, fx: [{ t: "surf", r: 0.86 }] });
  add("crater-lake", "Crater Lake", VOL, { h: function (u, v, n) { var r = hyp(u, v), rim = 46 * ramp(0.34, 0.56, r) * (1 - ramp(0.58, 0.95, r)); return r < 0.46 ? Math.max(12 + cone(u, v, -0.17, 0.02, 0.13, 22), rim) : rim + n(u * 8, v * 8) * 3; },
    m: function (u, v, z) { return hyp(u, v) < 0.46 && z <= 12.1 ? "water" : z > 34 ? "snow" : "land"; }, fx: [{ t: "ripple", u: 0.08, v: 0.08, z: 12, r: 0.2 }] });
  add("barringer", "Barringer Crater", VOL, { h: function (u, v, n) { var r = hyp(u, v); return r < 0.55 ? -26 * (1 - Math.pow(r / 0.55, 2)) + 9 * ramp(0.36, 0.55, r) : 9 * (1 - ramp(0.55, 0.85, r)) + n(u * 9, v * 9) * 1.5; }, m: function (u, v, z) { return z > 5 ? "sand" : "land"; } });

  add("everest", "Mount Everest", ALP, { h: function (u, v, n) { var z = Math.max(cone(u, v, -0.05, -0.1, 0.85, 106, 1.15), cone(u, v, 0.38, 0.12, 0.5, 70, 1.1), cone(u, v, -0.45, 0.28, 0.45, 58, 1.1), 62 * (1 - seg(u, v, [[-0.45, 0.28], [-0.05, -0.1], [0.38, 0.12]]) * 3.2)); return z + (z > 3 ? n(u * 8, v * 8) * 7 : 0); }, m: peakMat(46) });
  add("matterhorn", "Matterhorn", ALP, { h: function (u, v, n) { var d = Math.abs(u * 0.95 + v * 0.3) + Math.abs(v * 0.95 - u * 0.3), z = 118 * Math.pow(Math.max(0, 1 - d / 0.95), 1.35); z += cone(u + 0.06, v, 0, 0, 0.2, 10); return z + (z > 3 ? n(u * 9, v * 9) * 3 : 0); }, m: peakMat(60) });
  add("torres-del-paine", "Torres del Paine", ALP, { h: function (u, v, n) { var z = cone(u, v, 0, -0.05, 0.9, 30, 1); return z + (z > 2 ? n(u * 7, v * 7) * 4 : 0) - (hyp(u - 0.3, v - 0.4) < 0.28 ? 6 : 0); }, m: function (u, v, z) { return hyp(u - 0.3, v - 0.4) < 0.28 ? "water" : "land"; },
    extra: function (o) { [[-0.24, 0.02, 0.1, 82], [0.02, -0.08, 0.115, 104], [0.27, -0.14, 0.095, 90]].forEach(function (t) { prism(o, t[0], t[1], t[2], 5, 18, t[3] * 0.86, "rock", 0.4, t[2] * 0.7); prism(o, t[0], t[1], t[2] * 0.7, 5, t[3] * 0.86, t[3], "rock", 0.4, 0.015, "snow"); }); } });
  add("machapuchare", "Machapuchare", ALP, { h: function (u, v, n) { var z = Math.max(cone(u, v, -0.13, 0.02, 0.72, 100, 1.4), cone(u, v, 0.17, -0.06, 0.72, 90, 1.4)); return z + (z > 3 ? n(u * 8, v * 8) * 4 : 0); }, m: peakMat(42), fx: [{ t: "cloud", u: 0.35, v: 0.25, z: 30 }] });
  add("vihren", "Vihren", ALP, { h: function (u, v, n) { var z = Math.max(cone(u, v, 0, 0, 0.85, 72, 1.2), cone(u, v, -0.42, -0.2, 0.45, 42)); return z + (z > 3 ? n(u * 7, v * 7) * 5 : 0); }, m: peakMat(46), extra: function (o, rnd, at) { for (var i = 0; i < 34; i++) { var a = rnd() * 6.3, r = 0.55 + rnd() * 0.25, u = Math.cos(a) * r, v = Math.sin(a) * r; tree(o, u, v, at(u, v), 9, 0.028); } } });
  add("zhangjiajie", "Zhangjiajie", ALP, { h: function (u, v, n) { return n(u * 5, v * 5) * 3; }, m: function () { return "dark"; },
    extra: function (o, rnd) { var spots = [[-0.5, -0.25], [-0.2, -0.45], [0.18, -0.38], [0.5, -0.18], [-0.35, 0.05], [0.02, -0.08], [0.33, 0.14], [-0.14, 0.3], [0.54, 0.34], [0.14, 0.52], [-0.52, 0.32]]; spots.forEach(function (s) { var h = 40 + rnd() * 52, r = 0.055 + rnd() * 0.04; prism(o, s[0], s[1], r, 6, 0, h * 0.55, "rock", rnd(), r * 0.8); prism(o, s[0], s[1], r * 0.8, 6, h * 0.55, h, "rock", rnd(), r, "dark"); tree(o, s[0], s[1], h - 2, 9, r * 0.7); }); }, fx: [{ t: "cloud", u: 0.1, v: 0.25, z: 22 }, { t: "cloud", u: -0.35, v: -0.1, z: 34 }] });
  add("chocolate-hills", "Chocolate Hills", ALP, { h: function (u, v, n) { var z = 0, rnd = I.mulberry32(11); for (var i = 0; i < 17; i++) { var cu = rnd() * 1.4 - 0.7, cv = rnd() * 1.4 - 0.7, r = 0.14 + rnd() * 0.12, d = hyp(u - cu, v - cv) / r; if (d < 1) z = Math.max(z, r * 130 * Math.pow(1 - d * d, 0.8)); } return z; }, m: function (u, v, z) { return z > 3 ? "sand" : "dark"; } });
  add("yosemite", "Yosemite (Half Dome)", ALP, { h: function (u, v, n) { var r = hyp(u + 0.05, v + 0.2), dome = 84 * Math.sqrt(Math.max(0, 1 - r * r / 0.2)); if (u * 0.6 + v > -0.14) dome *= 0.12; return Math.max(dome, cone(u, v, -0.1, -0.3, 0.75, 34)) + n(u * 7, v * 7) * 2; }, m: function (u, v, z) { return z > 40 ? "rock" : z > 4 ? "land" : "dark"; },
    extra: function (o, rnd, at) { for (var i = 0; i < 46; i++) { var u = rnd() * 1.4 - 0.7, v = 0.12 + rnd() * 0.55; if (hyp(u, v) < 0.75) tree(o, u, v, at(u, v), 11, 0.03); } } });

  var RIVER = [[-0.85, -0.25], [-0.35, -0.05], [-0.1, 0.22], [0.25, 0.1], [0.45, -0.18], [0.85, -0.05]];
  // the river runs toward the viewer so both walls show: two terrace steps each side, level tops
  var GORGE = [[-0.75, -0.66], [-0.4, -0.46], [-0.26, -0.08], [0.1, 0.06], [0.26, 0.4], [0.68, 0.74]];
  add("grand-canyon", "Grand Canyon", CAN, { h: function (u, v) { var d = seg(u, v, GORGE); return d < 0.1 ? -22 : d < 0.25 ? -4 : 20; }, m: function (u, v, z, slope) { return seg(u, v, GORGE) < 0.085 ? "water" : slope > 0.6 ? "land" : z > 12 ? "rock" : z > -12 ? "sand" : "dark"; }, fx: [{ t: "ripple", u: 0.1, v: 0.06, z: -22, r: 0.05 }] });
  add("delicate-arch", "Delicate Arch", CAN, { h: function (u, v, n) { return 14 * (1 - ramp(0.25, 0.8, hyp(u, v))) + n(u * 6, v * 6) * 3; }, m: function (u, v, z) { return z > 8 ? "sand" : "land"; }, extra: function (o, rnd, at) { arch(o, 0, 0, at(0, 0) - 3, 34, 68, 13, -Math.PI / 4); } });
  add("table-mountain", "Table Mountain (Hoerikwaggo)", CAN, { h: function (u, v, n) { var d = Math.max(Math.abs(u * 0.72 + v * 0.3) * 1.15, Math.abs(v - u * 0.35) * 2.2) + n(u * 6, v * 6) * 0.07; return 58 * (1 - ramp(0.48, 0.66, d)) + 14 * (1 - ramp(0.6, 0.95, d)) + cone(u, v, 0.62, -0.42, 0.28, 44); }, m: function (u, v, z) { return z > 64 ? "sand" : z > 16 ? "rock" : "land"; }, fx: [{ t: "cloud", u: -0.2, v: -0.05, z: 78 }] });
  add("vinicunca", "Vinicunca", CAN, { h: function (u, v, n) { return Math.max(0, 66 * (1 - seg(u, v, [[-0.65, 0.3], [-0.1, -0.05], [0.6, -0.35]]) / 0.55)) + n(u * 6, v * 6) * 3; }, m: function (u, v, z) { var band = Math.floor((v * 1.3 + u * 0.8 + 3) * 6.5) % 3; return z < 6 ? "dark" : band === 0 ? "snow" : band === 1 ? "rock" : "sand"; } });
  add("uluru", "Uluru", CAN, { h: function (u, v, n) { var d = hyp((u * 0.85 + v * 0.35) / 0.68, (v * 0.9 - u * 0.4) / 0.34) + n(u * 4, v * 4) * 0.06; return 44 * (1 - ramp(0.72, 1.04, d)) + (d < 0.9 ? Math.abs(n(u * 14, v * 3)) * 4 : 0); }, m: function (u, v, z) { return z > 5 ? "rock" : "land"; } });

  function cliffRiver(o) { return function (u, v, n) { var edge = o.edge(u), top = o.top, z = v < edge ? top + n(u * 8, v * 8) * 2.5 : o.foot + n(u * 9, v * 9) * 1.5; if (v < edge && seg(u, v, o.up) < o.w) z = top - 4; if (v >= edge && seg(u, v, o.down) < o.w) z = o.foot - 3; return z; }; }
  function fallMat(o) { return function (u, v) { var edge = o.edge(u); return (v < edge ? seg(u, v, o.up) < o.w : seg(u, v, o.down) < o.w) ? "water" : "land"; }; }
  function falls(defs) { return defs.map(function (f) { return { t: "fall", u: f[0], v: f[1], top: f[2], foot: f[3], w: f[4] }; }); }
  function woods(n, z) { return function (o, rnd, at) { for (var i = 0; i < n; i++) { var u = rnd() * 1.5 - 0.75, v = -rnd() * 0.65 - 0.08; if (hyp(u, v) < 0.76 && at(u, v) > z) tree(o, u, v, at(u, v), 9, 0.028); } }; }
  var IG = { edge: function (u) { return 0.05 - 0.34 * Math.max(0, 1 - Math.pow(u / 0.34, 2)); }, top: 40, foot: 4, w: 0.16, up: [[-0.1, -0.9], [0, -0.3]], down: [[0, -0.2], [0.05, 0.35], [0.3, 0.9]] };
  add("iguazu", "Iguazú Falls", FAL, { h: cliffRiver(IG), m: fallMat(IG), extra: woods(60, 30), fx: falls([[-0.55, 0.05, 40, 4, 0.05], [-0.42, 0.05, 40, 4, 0.03], [-0.2, -0.18, 40, 4, 0.07], [0, -0.29, 40, 2, 0.1], [0.2, -0.18, 40, 4, 0.06], [0.44, 0.05, 40, 4, 0.045]]).concat([{ t: "mist", u: 0, v: -0.12, z: 8 }]) });
  var GF = { edge: function (u) { return -0.05 + u * 0.35; }, top: 36, foot: 8, w: 0.2, up: [[-0.55, -0.9], [-0.05, -0.1]], down: [[-0.05, 0], [0.35, 0.25], [0.9, 0.3]] };
  add("gullfoss", "Gullfoss", FAL, { h: function (u, v, n) { var z = cliffRiver(GF)(u, v, n); if (z > 20 && v > GF.edge(u) - 0.3 && seg(u, v, GF.up) < GF.w) z = 24; return z; }, m: fallMat(GF), fx: falls([[-0.18, -0.11, 24, 6, 0.07], [-0.02, -0.06, 24, 6, 0.08], [0.13, -0.01, 24, 6, 0.05]]).concat([{ t: "mist", u: 0.05, v: 0.08, z: 10 }]) });
  var NC = { edge: function (u) { return -0.08 - 0.1 * Math.abs(u); }, top: 84, foot: 4, w: 0.1, up: [[0, -0.9], [0, -0.1]], down: [[0, 0], [0.15, 0.4], [0.3, 0.9]] };
  add("nachi", "Nachi Falls", FAL, { h: cliffRiver(NC), m: fallMat(NC), extra: woods(110, 60), fx: falls([[0, -0.08, 80, 2, 0.055]]).concat([{ t: "mist", u: 0.02, v: 0, z: 8 }]) });

  add("lysefjord", "Lysefjord", FJ, { sea: true, h: function (u, v, n) { var d = seg(u, v, [[-0.9, 0.55], [-0.2, 0.1], [0.3, 0.05], [0.9, -0.5]]) + n(u * 6, v * 6) * 0.04, z = 46 * ramp(0.15, 0.22, d); if (u < -0.15 && u > -0.38 && v < 0.2 && v > -0.2) z = Math.max(z, 46); return z ? z + n(u * 8, v * 8) * 3 : 0; }, m: function (u, v, z) { return z < 2 ? "water" : z > 40 ? "rock" : "dark"; }, extra: function (o) { prism(o, -0.2, 0.06, 0.085, 4, 44, 52, "sand", 0.2); }, fx: [{ t: "ripple", u: 0.2, v: 0.08, z: 0, r: 0.1 }] });
  add("milford-sound", "Piopiotahi (Milford Sound)", FJ, { sea: true, h: function (u, v, n) { var z = Math.max(cone(u, v, -0.34, 0.02, 0.4, 96, 1.5), cone(u, v, -0.58, -0.36, 0.46, 66), cone(u, v, 0.52, -0.22, 0.52, 70, 1.2), cone(u, v, 0.55, 0.36, 0.36, 44)); return z > 4 ? z + n(u * 8, v * 8) * 5 : 0; }, m: function (u, v, z) { return z < 2 ? "water" : z > 62 ? "snow" : "land"; }, fx: falls([[0.33, -0.05, 24, 1, 0.025]]).concat([{ t: "cloud", u: -0.05, v: -0.3, z: 46 }, { t: "ripple", u: 0.05, v: 0.3, z: 0, r: 0.14 }]) });
  add("dover", "Cliffs of Dover", FJ, { sea: true, h: function (u, v, n) { var edge = 0.08 + n(u * 7, 3) * 0.1; return v < edge ? 40 + n(u * 5, v * 5) * 6 - Math.max(0, -v - 0.4) * 30 : 0; }, m: function (u, v, z, s) { return z < 2 ? "water" : s > 1.2 ? "snow" : "land"; }, face: "snow", fx: [{ t: "surf", line: [[-0.7, 0.14], [0.7, 0.14]] }] });
  add("giants-causeway", "Giant's Causeway", FJ, { sea: true, h: function () { return 0; }, m: function () { return "water"; }, extra: function (o, rnd) { for (var row = -7; row <= 7; row++) for (var col = -7; col <= 7; col++) { var u = col * 0.105 + (row % 2) * 0.052, v = row * 0.091, d = u * 0.55 + v, r = hyp(u, v); if (r > 0.68 || d > 0.3) continue; column(o, u, v, 0.057, 0, Math.max(3, 6 + (0.3 - d) * 44 + rnd() * 9), rnd() < 0.5 ? "rock" : "dark"); } }, fx: [{ t: "surf", line: [[-0.35, 0.55], [0.65, 0.02]] }] });

  add("barrier-reef", "Great Barrier Reef", SEA, { sea: true, h: function (u, v, n) { var a = n(u * 4.2 + 5, v * 4.2) + n(u * 9, v * 9) * 0.4; return hyp(u, v) < 0.78 && a > 0.22 ? 4 + (a > 0.55 ? 5 : 0) : 0; }, m: function (u, v, z) { return z > 6 ? "snow" : z > 2 ? "sand" : "water"; }, fx: [{ t: "pulse", u: -0.15, v: 0.1, r: 0.3 }, { t: "pulse", u: 0.32, v: -0.2, r: 0.22 }] });
  add("galapagos", "Galápagos Islands", SEA, { sea: true, h: function (u, v, n) { var z = Math.max(cone(u, v, -0.28, -0.05, 0.4, 42), cone(u, v, 0.34, -0.3, 0.26, 26), cone(u, v, 0.22, 0.34, 0.3, 24), cone(u, v, -0.45, 0.46, 0.17, 14)); if (hyp(u + 0.28, v + 0.05) < 0.08) z -= 8; return z > 2 ? z + n(u * 9, v * 9) * 2 : 0; }, m: function (u, v, z) { return z < 1.5 ? "water" : z < 6 ? "sand" : "land"; }, fx: [{ t: "surf", r: 0.82 }] });
  add("blue-hole", "Great Blue Hole", SEA, { sea: true, h: function (u, v, n) { var r = hyp(u, v) + n(u * 6, v * 6) * 0.04; return r > 0.34 && r < 0.56 && !(Math.abs(Math.atan2(v, u) + 1.9) < 0.18) ? 4 : 0; }, m: function (u, v, z) { var r = hyp(u, v); return z > 2 ? "sand" : r < 0.34 ? "water" : "dark"; }, fx: [{ t: "pulse", u: 0, v: 0, r: 0.6 }] });
  add("blowholes", "Mapu 'a Vaea Blowholes", SEA, { sea: true, h: function (u, v, n) { var edge = 0.06 + n(u * 6, 1) * 0.12; return v < edge ? 11 + n(u * 8, v * 8) * 3 - Math.max(0, -v - 0.45) * 8 : 0; }, m: function (u, v, z) { return z < 2 ? "water" : "rock"; }, fx: [{ t: "spout", u: -0.34, v: -0.06, z: 11, ph: 0 }, { t: "spout", u: 0.02, v: -0.1, z: 11, ph: 0.4 }, { t: "spout", u: 0.36, v: -0.04, z: 11, ph: 0.7 }, { t: "surf", line: [[-0.65, 0.16], [0.65, 0.16]] }] });
  add("bermuda", "Bermuda Triangle", SEA, { sea: true, h: function (u, v) { var z = Math.max(cone(u, v, -0.52, 0.3, 0.14, 12), cone(u, v, 0.5, 0.28, 0.14, 12), cone(u, v, 0, -0.55, 0.14, 12)); return z > 2 ? z : 0; }, m: function (u, v, z) { return z > 1.5 ? "sand" : "water"; }, fx: [{ t: "cloud", u: 0, v: 0.02, z: 16 }, { t: "cloud", u: -0.18, v: -0.15, z: 26 }, { t: "ripple", u: 0.05, v: 0.18, z: 0, r: 0.18 }] });
  add("dead-sea", "Dead Sea", SEA, { h: function (u, v, n) { var d = hyp((u + v * 0.5) / 0.42, v / 0.78); return d < 1 ? -9 : -9 + 9 * ramp(1, 1.18, d) + ramp(1.15, 1.6, d) * (20 + n(u * 6, v * 6) * 12) * (u > 0 ? 1 : 0.35) * (1 - ramp(0.82, 0.98, hyp(u, v))); }, m: function (u, v, z) { return z <= -8.9 ? "water" : z < -1 ? "snow" : "sand"; }, extra: function (o, rnd) { for (var i = 0; i < 14; i++) { var u = -0.2 + rnd() * 0.3, v = 0.05 + rnd() * 0.45; prism(o, u, v, 0.02 + rnd() * 0.022, 6, -9, -5 + rnd() * 5, "snow", rnd()); } }, fx: [{ t: "ripple", u: 0.02, v: -0.25, z: -9, r: 0.12 }] });
  add("ha-long", "Ha Long Bay", SEA, { sea: true, h: function () { return 0; }, m: function () { return "water"; }, extra: function (o, rnd) { [[-0.48, -0.2], [-0.18, -0.42], [0.22, -0.3], [0.5, -0.05], [-0.3, 0.16], [0.08, 0.02], [0.34, 0.33], [-0.05, 0.47], [-0.55, 0.3]].forEach(function (s) { var h = 20 + rnd() * 44, r = 0.07 + rnd() * 0.05; prism(o, s[0], s[1], r, 7, 0, h * 0.6, "rock", rnd(), r * 0.95); prism(o, s[0], s[1], r * 0.95, 7, h * 0.6, h, "rock", rnd() * 0.2, r * 0.45, "dark"); tree(o, s[0], s[1], h - 3, 10, r * 0.55); }); }, fx: [{ t: "ripple", u: 0.1, v: 0.25, z: 0, r: 0.12 }] });

  add("redwoods", "Redwood Forest", ECO, { h: function (u, v, n) { return n(u * 3, v * 3) * 5; }, m: function () { return "dark"; }, extra: function (o, rnd, at) { for (var row = -5; row <= 5; row++) for (var col = -5; col <= 5; col++) { var u = col * 0.135 + (rnd() - 0.5) * 0.08, v = row * 0.135 + (rnd() - 0.5) * 0.08; if (hyp(u, v) > 0.68 || seg(u, v, [[-0.7, 0.5], [0.7, -0.4]]) < 0.07) continue; var h = 34 + rnd() * 34 * (1 - hyp(u, v)); prism(o, u, v, 0.014, 5, at(u, v), at(u, v) + h * 0.3, "sand"); prism(o, u, v, 0.052, 7, at(u, v) + h * 0.22, at(u, v) + h * 0.7, "land", rnd(), 0.012); prism(o, u, v, 0.038, 7, at(u, v) + h * 0.55, at(u, v) + h, "land", rnd(), 0); } }, fx: [{ t: "cloud", u: 0.2, v: 0.3, z: 14 }] });
  add("pantanal", "Pantanal", ECO, { h: function (u, v, n) { return n(u * 4.5, v * 4.5) + n(u * 10, v * 10) * 0.35 > 0.05 && seg(u, v, RIVER) > 0.08 ? 3 : 0; }, m: function (u, v, z) { return z > 1 ? "rock" : "water"; }, water: true, extra: function (o, rnd, at) { for (var i = 0; i < 90; i++) { var u = rnd() * 1.4 - 0.7, v = rnd() * 1.4 - 0.7; if (hyp(u, v) < 0.72 && at(u, v) > 2) tree(o, u, v, 3, 6 + rnd() * 8, 0.022 + rnd() * 0.015); } }, fx: [{ t: "ripple", u: -0.1, v: 0.22, z: 0, r: 0.07 }, { t: "ripple", u: 0.35, v: 0, z: 0, r: 0.06 }] });
  add("valley-of-flowers", "Valley of Flowers", ECO, { h: function (u, v, n) { var d = Math.abs(u * 0.7 - v * 0.7); return (ramp(0.18, 0.7, d) * 58 + n(u * 7, v * 7) * 4 * ramp(0.2, 0.5, d)) * (1 - ramp(0.8, 1, hyp(u, v))); }, m: function (u, v, z) { return z > 46 ? "snow" : z > 6 ? "land" : "dark"; }, extra: function (o, rnd, at) { for (var i = 0; i < 150; i++) { var t = rnd() * 1.1 - 0.55, s = (rnd() - 0.5) * 0.3, u = t + s, v = t - s; if (hyp(u, v) < 0.75) prism(o, u, v, 0.011, 4, at(u, v), at(u, v) + 3 + rnd() * 3, rnd() < 0.6 ? "snow" : "sand"); } } });
  add("eye-of-sahara", "Eye of the Sahara", ECO, { h: function (u, v, n) { var r = hyp(u, v * 1.08) + n(u * 5, v * 5) * 0.025; return r < 0.8 ? Math.max(0, Math.sin(r * 30)) * 9 * (1 - r * 0.6) : 0; }, m: function (u, v, z) { return z > 4 ? "sand" : z > 1 ? "rock" : "dark"; } });
  add("pamukkale", "Pamukkale", ECO, { h: function (u, v, n) { var t = clamp((0.45 - v - u * 0.3) / 0.9, 0, 1) + n(u * 5, v * 5) * 0.07; return Math.floor(clamp(t, 0, 0.999) * 7) * 8.5 * (1 - ramp(0.8, 0.98, hyp(u, v))); }, m: function (u, v, z) { return z < 3 ? "dark" : "snow"; }, extra: function (o, rnd, at) { for (var i = 0; i < 22; i++) { var u = rnd() * 1.1 - 0.55, v = rnd() * 0.8 - 0.45, z = at(u, v); if (z > 6 && Math.abs(at(u + 0.07, v) - z) < 1 && Math.abs(at(u, v + 0.07) - z) < 1) prism(o, u, v, 0.045 + rnd() * 0.025, 8, z, z + 0.6, "water", rnd()); } } });

  // ---- build one wonder into a painter's list
  function build(id) {
    var w = typeof id === "string" ? W.filter(function (x) { return x.id === id; })[0] : id; if (!w) throw new Error("no wonder " + id);
    var seed = 7; for (var c = 0; c < w.id.length; c++) seed = (seed * 31 + w.id.charCodeAt(c)) >>> 0;
    var n = noise(seed), rnd = I.mulberry32(seed + 1), items = [], grid = [], step = 2 / N, edge = w.sea || w.water ? 0.86 : 0.84;
    function hAt(u, v) { return w.h(u, v, n) * (1 - ramp(0.7, edge, hyp(u, v))); }   // every height eases out to the ground, so no skirt
    for (var j = 0; j <= N; j++) { grid.push([]); for (var i = 0; i <= N; i++) grid[j].push(hAt(-1 + i * step, -1 + j * step)); }
    for (var y = 0; y < N; y++) for (var x = 0; x < N; x++) {
      var u0 = -1 + x * step, v0 = -1 + y * step, q = [[u0, v0, grid[y][x]], [u0 + step, v0, grid[y][x + 1]], [u0 + step, v0 + step, grid[y + 1][x + 1]], [u0, v0 + step, grid[y + 1][x]]];
      var cu = u0 + step / 2, cv = v0 + step / 2; if (hyp(cu, cv) > edge) continue;
      var pts = q.map(function (p) { return P(p[0], p[1], p[2]); });
      var f = I.normal([pts[0], pts[1], pts[2]]), f2 = I.normal([pts[0], pts[2], pts[3]]); f = [f[0] + f2[0], f[1] + f2[1], f[2] + f2[2]]; if (f[2] < 0) f = [-f[0], -f[1], -f[2]];
      var z = (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4, slope = Math.hypot(f[0], f[1]) / (f[2] || 1);
      var mat = w.m(cu, cv, z, slope, n); if (w.face && slope > 1.2) mat = w.face;
      var it = item(pts, MAT[mat][I.shade(f)], slope > 0.12); it.key = (cu + cv) * R; it.mat = mat; items.push(it);
    }
    if (w.extra) w.extra(items, rnd, hAt);
    items.sort(function (a, b) { return a.key - b.key; });
    var b = { x0: 0, x1: 0, y0: 0, y1: 0 };
    items.forEach(function (it) { if (it.pts.every(function (p) { return p[2] === 0; })) return; it.pts.forEach(function (p) { var s = I.project3D(p[0], p[1], p[2], 0, 0, 0); b.x0 = Math.min(b.x0, s[0]); b.x1 = Math.max(b.x1, s[0]); b.y0 = Math.min(b.y0, s[1]); b.y1 = Math.max(b.y1, s[1]); }); });
    var rx = R * I.ISO_X * Math.SQRT2, ry = R * I.ISO_Y * Math.SQRT2;   // the ground apron, as it projects
    b.x0 = Math.min(b.x0, -rx * 0.86); b.x1 = Math.max(b.x1, rx * 0.86); b.y0 = Math.min(b.y0, -ry * 0.86); b.y1 = Math.max(b.y1, ry * 0.86);
    return { id: w.id, name: w.name, kind: w.kind, sea: !!(w.sea || w.water), items: items, bounds: b, fx: w.fx || [], rx: rx, ry: ry };
  }
  function place(built, box) {
    var b = built.bounds, k = Math.min(box.w / (b.x1 - b.x0), box.h / (b.y1 - b.y0));
    return { k: k, x: box.x + box.w / 2 - (b.x0 + b.x1) / 2 * k, y: box.y + box.h / 2 - (b.y0 + b.y1) / 2 * k };
  }
  function draw(ctx, built, box) {
    var t = place(built, box); ctx.save(); ctx.translate(t.x, t.y); ctx.scale(t.k, t.k);
    // apron: fades to nothing so the terrain sits in the basemap with no hard edge or ring
    ctx.save(); ctx.scale(built.rx, built.ry); var col = Th.rgb(built.sea ? T.shade : T.side).join(","), gr = ctx.createRadialGradient(0, 0, 0.55, 0, 0, 1.04);
    gr.addColorStop(0, "rgba(" + col + ",1)"); gr.addColorStop(0.45, "rgba(" + col + ",.85)"); gr.addColorStop(1, "rgba(" + col + ",0)"); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, 1.04, 0, 7); ctx.fill(); ctx.restore();
    ctx.lineJoin = "round";
    var rim = R * 0.62;
    built.items.forEach(function (it) {
      var flat = !it.ink && it.pts.every(function (p) { return p[2] === it.pts[0][2]; });
      if (flat && it.pts[0][2] === 0 && it.pts.some(function (p) { return Math.hypot(p[0], p[1]) > rim; })) return;   // let the apron do the edge
      ctx.beginPath(); it.pts.forEach(function (p, i) { var s = I.project3D(p[0], p[1], p[2], 0, 0, 0); if (i) ctx.lineTo(s[0], s[1]); else ctx.moveTo(s[0], s[1]); }); ctx.closePath();
      ctx.fillStyle = T[it.fill]; ctx.fill(); ctx.strokeStyle = T[it.fill]; ctx.lineWidth = 0.7 / t.k; ctx.stroke();
      if (it.ink) { ctx.save(); ctx.globalAlpha = 0.28; ctx.strokeStyle = T.ink; ctx.lineWidth = 0.8 / Math.max(0.8, Math.min(t.k, 2)); ctx.stroke(); ctx.restore(); }
    });
    ctx.restore(); return t;
  }
  // gentle looping motion, painted on its own layer over the still terrain. sec = 0 is the still frame.
  function animate(ctx, built, t, sec) {
    ctx.save(); ctx.translate(t.x, t.y); ctx.scale(t.k, t.k); ctx.lineCap = "round"; var A = T.top, B = T.lit;
    function at(u, v, z) { return I.project3D(u * R, v * R, z, 0, 0, 0); }
    function puff(p, r, a) { ctx.globalAlpha = a; ctx.fillStyle = B; ctx.beginPath(); ctx.ellipse(p[0], p[1], r, r * 0.6, 0, 0, 7); ctx.fill(); }
    function line(a, b, width, alpha, col) { ctx.globalAlpha = alpha; ctx.strokeStyle = col || A; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    built.fx.forEach(function (f, fi) {
      var i, p, q, s;
      if (f.t === "plume") for (i = 0; i < 7; i++) { s = (i / 7 + sec * 0.04) % 1; p = at(f.u, f.v, f.z); puff([p[0] + s * (f.thin ? 62 : 26) + Math.sin(s * 9) * 3, p[1] - s * (f.thin ? 10 : 46)], (f.thin ? 3 : 5) + s * (f.thin ? 7 : 13), (1 - s) * (f.thin ? 0.45 : 0.6)); }
      else if (f.t === "cloud") { p = at(f.u, f.v, f.z); var dx = Math.sin(sec * 0.12 + fi * 2) * 9; [[-12, 0, 11], [0, -3, 14], [13, 1, 10]].forEach(function (c) { puff([p[0] + c[0] + dx, p[1] + c[1]], c[2], 0.3); }); }
      else if (f.t === "fall") { var w = f.w * R; for (i = -2; i <= 2; i++) { var du = i * f.w / 5; p = at(f.u + du, f.v, f.top); q = at(f.u + du, f.v + 0.03, f.foot); line(p, q, w / 4.2, 0.55, B); for (var d = 0; d < 3; d++) { s = (d / 3 + sec * 0.28 + i * 0.17 + 1) % 1; var e = Math.min(1, s + 0.16); line([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s], [p[0] + (q[0] - p[0]) * e, p[1] + (q[1] - p[1]) * e], w / 5.5, 0.7); } } }
      else if (f.t === "mist") for (i = 0; i < 6; i++) { s = (i / 6 + sec * 0.14) % 1; p = at(f.u + (i - 3) * 0.06, f.v + 0.02 * (i % 2), f.z + s * 12); puff(p, 5 + s * 8, (1 - s) * 0.4); }
      else if (f.t === "spout") { s = (sec * 0.1 + f.ph) % 1; var up = 0.5 * Math.pow(Math.sin(s * Math.PI), 2); if (sec === 0) up = 0.3; p = at(f.u, f.v, f.z); if (up > 0.02) { line(p, [p[0], p[1] - 30 * up], 2.5, 0.6); puff([p[0], p[1] - 32 * up], 3 + 4 * up, 0.5 * up); } }
      else if (f.t === "ripple" || f.t === "pulse") for (i = 0; i < 3; i++) { s = (i / 3 + sec * 0.05) % 1; p = at(f.u, f.v, f.z || 0); var rr = f.r * R * (0.3 + s * 0.7); ctx.globalAlpha = (1 - s) * (f.t === "pulse" ? 0.22 : 0.4); ctx.strokeStyle = B; ctx.lineWidth = 0.9; ctx.beginPath(); ctx.ellipse(p[0], p[1], rr * 1.22, rr * 0.7, 0, 0.3, 2.4); ctx.stroke(); }
      else if (f.t === "surf") { var swell = Math.sin(sec * 0.35) * 0.004; if (f.line) for (i = 0; i < 10; i++) { var a = f.line[0], b = f.line[1], m = i / 10, m2 = m + 0.06; line(at(a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m + swell * (i % 2 ? 1 : -1) + 0.025, 0), at(a[0] + (b[0] - a[0]) * m2, a[1] + (b[1] - a[1]) * m2 + 0.025, 0), 1.1, 0.45); } else for (i = 0; i < 11; i++) { var an = -0.3 + i * 0.22, r0 = f.r + swell * 2; line(at(Math.cos(an) * r0, Math.sin(an) * r0, 0), at(Math.cos(an + 0.1) * r0, Math.sin(an + 0.1) * r0, 0), 1, 0.3, B); } }
    });
    ctx.restore();
  }
  var api = { list: W.map(function (w) { return { id: w.id, name: w.name, kind: w.kind }; }), build: build, place: place, draw: draw, animate: animate, tokens: ["top", "lit", "side", "shade"], materials: MAT, R: R };
  if (typeof module === "object" && module.exports) module.exports = api; else g.IsoWonders = api;
})(typeof window !== "undefined" ? window : globalThis);
