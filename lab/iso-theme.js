/* Theme tokens for the isometric lab. Values come from the --iso-* custom properties; these defaults match iso-theme.css. */
(function (g) {
  "use strict";
  var T = { top: "#F4EFE2", lit: "#E6DEC8", side: "#334155", shade: "#1E293B", ink: "#0F172A", bg: "#090D16", teal: "#2DD4BF", amber: "#F59E0B", alert: "#EF4444" };
  function set(values) { Object.keys(T).forEach(function (k) { if (values[k]) T[k] = String(values[k]).trim(); }); }
  function read(el) { var s = getComputedStyle(el || document.documentElement), v = {}; Object.keys(T).forEach(function (k) { v[k] = s.getPropertyValue("--iso-" + k).trim(); }); set(v); return T; }
  function rgb(hex) { var h = hex.replace("#", ""); if (h.length === 3) h = h.replace(/./g, "$&$&"); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
  // 256-step ramp for the landmark sprites: ink 0, shade 64, side 128, lit 192, top 255
  function ramp() {
    var stops = [[0, T.ink], [64, T.shade], [128, T.side], [192, T.lit], [255, T.top]].map(function (s) { return [s[0], rgb(s[1])]; }), out = [];
    for (var i = 0, j = 0; i < 256; i++) { while (i > stops[j + 1][0]) j++; var a = stops[j], b = stops[j + 1], t = (i - a[0]) / (b[0] - a[0]); out.push([0, 1, 2].map(function (c) { return Math.round(a[1][c] + (b[1][c] - a[1][c]) * t); })); }
    return out;
  }
  var api = { tokens: T, set: set, read: read, rgb: rgb, ramp: ramp, signature: function () { return [T.ink, T.shade, T.side, T.lit, T.top].join(); } };
  if (typeof module === "object" && module.exports) module.exports = api; else g.IsoTheme = api;
})(typeof window !== "undefined" ? window : globalThis);
