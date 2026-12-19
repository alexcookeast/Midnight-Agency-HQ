/* Rounded-vector outlines for the Command Desk map. Pure geometry, no DOM, works in the browser and in node (tests/map-smooth.test.js).
   - denoise(): Visvalingam-Whyatt. Drops the vertices that add the least area, so sawtooth bits and micro-peninsulas vanish and the big shapes stay.
   - roundedPath(): a closed SVG path whose corners are filleted with a quadratic curve. Long straight borders stay straight; only the corners round.
   Rings stay closed, keep at least 4 vertices, and the rounding never leaves the polygon's own bounding box by more than r. */
(function (root) {
  "use strict";

  function ringArea(p) {                      // absolute shoelace area of [[x,y],...]
    var a = 0; for (var i = 0, n = p.length; i < n; i++) { var q = p[(i + 1) % n]; a += p[i][0] * q[1] - q[0] * p[i][1]; }
    return Math.abs(a) / 2;
  }
  function tri(a, b, c) { return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2; }

  // Visvalingam-Whyatt on a closed ring with a binary min-heap over triangle areas. Stops at minArea or at 4 vertices.
  function denoise(pts, minArea) {
    var n = pts.length; if (n <= 4 || !(minArea > 0)) return pts.slice();
    var prev = new Int32Array(n), next = new Int32Array(n), area = new Float64Array(n), alive = new Uint8Array(n).fill(1), ver = new Int32Array(n);
    for (var i = 0; i < n; i++) { prev[i] = (i + n - 1) % n; next[i] = (i + 1) % n; area[i] = tri(pts[prev[i]], pts[i], pts[next[i]]); }
    var heap = [];                            // entries [area, index, version]
    function push(e) { heap.push(e); var c = heap.length - 1; while (c > 0) { var p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; var t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; } }
    function pop() { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; var c = 0; for (;;) { var l = 2 * c + 1, r = l + 1, m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; var t = heap[m]; heap[m] = heap[c]; heap[c] = t; c = m; } } return top; }
    for (i = 0; i < n; i++) push([area[i], i, 0]);
    var left = n;
    while (heap.length && left > 4) {
      var e = pop(), v = e[1]; if (!alive[v] || e[2] !== ver[v]) continue;
      if (e[0] >= minArea) break;
      alive[v] = 0; left--;
      var a = prev[v], b = next[v]; next[a] = b; prev[b] = a;
      area[a] = tri(pts[prev[a]], pts[a], pts[b]); ver[a]++; push([area[a], a, ver[a]]);
      area[b] = tri(pts[a], pts[b], pts[next[b]]); ver[b]++; push([area[b], b, ver[b]]);
    }
    var out = []; for (i = 0; i < n; i++) if (alive[i]) out.push(pts[i]);
    return out;
  }

  // Closed path with every corner filleted. r is the largest fillet in the same units as pts; it shrinks to half a segment where segments are short.
  function roundedPath(pts, r, nd) {
    nd = nd == null ? 1 : nd; var n = pts.length; if (n < 3) return "";
    function f(v) { return v.toFixed(nd); }
    var ins = [], outs = [], i;
    for (i = 0; i < n; i++) {
      var p = pts[(i + n - 1) % n], v = pts[i], q = pts[(i + 1) % n];
      var d1 = Math.hypot(v[0] - p[0], v[1] - p[1]), d2 = Math.hypot(q[0] - v[0], q[1] - v[1]);
      var rr = Math.min(r, d1 / 2, d2 / 2);
      if (!(rr > 0)) { ins.push(v); outs.push(v); continue; }
      ins.push([v[0] + (p[0] - v[0]) * rr / d1, v[1] + (p[1] - v[1]) * rr / d1]);
      outs.push([v[0] + (q[0] - v[0]) * rr / d2, v[1] + (q[1] - v[1]) * rr / d2]);
    }
    var d = "M" + f(outs[0][0]) + " " + f(outs[0][1]);
    for (i = 1; i <= n; i++) {
      var k = i % n, a = ins[k], v2 = pts[k], b = outs[k];
      d += "L" + f(a[0]) + " " + f(a[1]);
      if (a !== v2 || b !== v2) d += "Q" + f(v2[0]) + " " + f(v2[1]) + " " + f(b[0]) + " " + f(b[1]);
    }
    return d + "Z";
  }

  // ---- open polylines (rivers, channels): same two steps, but both end points are pinned so a river still meets its lake or the sea exactly.
  function denoiseOpen(pts, minArea) {
    var n = pts.length; if (n <= 3 || !(minArea > 0)) return pts.slice();
    var prev = new Int32Array(n), next = new Int32Array(n), alive = new Uint8Array(n).fill(1), area = new Float64Array(n).fill(Infinity), ver = new Int32Array(n), heap = [], i;
    function push(e) { heap.push(e); var c = heap.length - 1; while (c > 0) { var p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; var t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p; } }
    function pop() { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; var c = 0; for (;;) { var l = 2 * c + 1, r = l + 1, m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; var t = heap[m]; heap[m] = heap[c]; heap[c] = t; c = m; } } return top; }
    for (i = 0; i < n; i++) { prev[i] = i - 1; next[i] = i + 1; }
    for (i = 1; i < n - 1; i++) { area[i] = tri(pts[i - 1], pts[i], pts[i + 1]); push([area[i], i, 0]); }
    var left = n;
    while (heap.length && left > 3) {
      var e = pop(), v = e[1]; if (!alive[v] || e[2] !== ver[v]) continue;
      if (e[0] >= minArea) break;
      alive[v] = 0; left--;
      var a = prev[v], b = next[v]; next[a] = b; prev[b] = a;
      if (a > 0) { area[a] = tri(pts[prev[a]], pts[a], pts[b]); ver[a]++; push([area[a], a, ver[a]]); }
      if (b < n - 1) { area[b] = tri(pts[a], pts[b], pts[next[b]]); ver[b]++; push([area[b], b, ver[b]]); }
    }
    var out = []; for (i = 0; i < n; i++) if (alive[i]) out.push(pts[i]);
    return out;
  }
  function roundedOpen(pts, r, nd) {
    nd = nd == null ? 1 : nd; var n = pts.length; if (n < 2) return ""; function f(v) { return v.toFixed(nd); }
    var d = "M" + f(pts[0][0]) + " " + f(pts[0][1]);
    for (var i = 1; i < n - 1; i++) {
      var p = pts[i - 1], v = pts[i], q = pts[i + 1], d1 = Math.hypot(v[0] - p[0], v[1] - p[1]), d2 = Math.hypot(q[0] - v[0], q[1] - v[1]), rr = Math.min(r, d1 / 2, d2 / 2);
      if (!(rr > 0)) { d += "L" + f(v[0]) + " " + f(v[1]); continue; }
      d += "L" + f(v[0] + (p[0] - v[0]) * rr / d1) + " " + f(v[1] + (p[1] - v[1]) * rr / d1) + "Q" + f(v[0]) + " " + f(v[1]) + " " + f(v[0] + (q[0] - v[0]) * rr / d2) + " " + f(v[1] + (q[1] - v[1]) * rr / d2);
    }
    return d + "L" + f(pts[n - 1][0]) + " " + f(pts[n - 1][1]);
  }

  var api = { ringArea: ringArea, denoise: denoise, roundedPath: roundedPath, denoiseOpen: denoiseOpen, roundedOpen: roundedOpen };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.MapSmooth = api;
})(typeof window !== "undefined" ? window : this);
