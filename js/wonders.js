/* Natural wonders on the live map (Wave 35). Data: data/wonders.json (built by scripts/bake-wonders.js) + assets/wonders/*.webp (tone-level sprites,
 * recoloured from the theme by IsoLive.sprite exactly like the landmark sprites).
 *   load() / ready() / set(raw)    the data, offline (it ships in data/)
 *   list()                          [{id, name, kind, lat, lon, cc, setting, ...}]
 *   get(id) / card(id, regionName)  card = { id, name, type, place, note, hook } for the landmark ID card. Notes and hooks are written without suspect names.
 *   isTapId(s) / tapId(id)          hit ids on the map are "w:<id>" so they can never collide with a landmark id
 *   separate(xy, anchors, sep, flip) where to draw a wonder that sits on top of a city cluster: pushed away, and toward the back (up the screen), by at most sep; flip = the other side (the map tries both and keeps the one with more land under it)
 *   paint(group, w, s)              draws the sprite + its motion marks into an SVG group. The ground anchor is the group origin. Motion is CSS (css/command-desk.css, .wn-fx)
 * The still frame is the sprite. Motion stops under prefers-reduced-motion and while a popup pauses the clocks (body.pins-paused). */
(function (g) {
  "use strict";
  var node = typeof module === "object" && module.exports, raw = null, promise = null, IL = node ? null : g.IsoLive;
  var SETTING = { i: "inland", c: "coast", r: "river", l: "lake", m: "open water" };
  var SCALE = 0.7;                                   // a landform drawn a little smaller than a hero landmark box, so it reads as one more piece of the same miniature world
  function set(r) { raw = r; return api; }
  function load() {
    if (raw) return Promise.resolve(true); if (promise) return promise; if (typeof fetch !== "function") return Promise.resolve(false);
    promise = fetch("./data/wonders.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j && j.w) raw = j; return !!raw; }).catch(function () { return false; }); return promise;
  }
  function ready() { return !!raw; }
  function get(id) { var w = raw && raw.w[id]; return w ? { id: id, name: w.n, kind: w.k, lat: w.la, lon: w.lo, cc: w.cc, setting: w.s, region: w.region, note: w.note, hook: w.hook, sea: !!w.sea, file: id, w: w.w, h: w.h, ax: w.ax, ay: w.ay, fx: w.fx } : null; }
  function list() { return raw ? Object.keys(raw.w).map(get) : []; }
  function tapId(id) { return "w:" + id; }
  function isTapId(s) { return typeof s === "string" && s.indexOf("w:") === 0 && !!(raw && raw.w[s.slice(2)]); }
  function card(id, regionName) {
    var w = get(id.indexOf("w:") === 0 ? id.slice(2) : id); if (!w) return null;
    return { id: "w:" + w.id, name: w.name, type: "Natural wonder", place: (w.region ? w.region + ", " : "") + (regionName || w.cc), note: w.note + " It lies " + (w.setting === "m" ? "out in open water" : w.setting === "c" ? "right on a coast" : w.setting === "r" ? "along a river" : w.setting === "l" ? "beside a lake" : "inland") + ".",
      hook: w.hook + " Check the climate, coast and landforms against the Factbook to narrow down where a clue was seen." };
  }
  // Pure placement rule (unit tested): anchors are other art on the map, in map units; sep is the least centre-to-centre gap. A wonder that is too close is moved
  // away from the nearest anchor, mostly sideways (pins and labels sit above and below) and never toward the viewer.
  function separate(xy, anchors, sep, flip) {
    var x = xy[0], y = xy[1], moved = false, first = null;
    for (var pass = 0; pass < 3; pass += 1) {
      var best = null, bd = 1e9; anchors.forEach(function (a) { var d = Math.hypot(x - a[0], y - a[1]); if (d < bd) { bd = d; best = a; } });
      if (!best || bd >= sep - 1e-9) break; moved = true;
      var dx = x - best[0], dy = y - best[1]; if (bd < 1e-6) { dx = 1; dy = 0; }
      /* the side is chosen once, so a second pass cannot swing it back */ if (first === null) first = dx < 0 ? -1 : 1; var side = first * (flip ? -1 : 1); dx = side * Math.max(Math.abs(dx), Math.abs(dy) * 1.7); dy = -Math.min(Math.abs(dy), Math.abs(dx) * 0.58);   // mostly sideways (pins and labels sit above and below), a little toward the back, never toward the viewer
      var m = Math.hypot(dx, dy); x = best[0] + dx / m * sep; y = best[1] + dy / m * sep;
    }
    return { x: x, y: y, moved: moved };
  }
  // ---- drawing
  function f1(n) { return Number(n).toFixed(1); }
  function paint(group, w, s) {
    var url = IL ? IL.sprite(w.file, "wonders") : null; if (!url) return url === null ? { missing: 1 } : null;
    s("image", { href: url, x: f1(-w.ax), y: f1(-w.ay), width: f1(w.w), height: f1(w.h), preserveAspectRatio: "none", "class": "iso-mark wn-art" }, group);
    var fx = s("g", { "class": "wn-fx", transform: "translate(" + f1(-w.ax) + " " + f1(-w.ay) + ")" }, group), n = 0;
    (w.fx || []).forEach(function (f, fi) {
      function puff(cls, x, y, r, dx, dy, i, of, still) { var c = s("circle", { cx: f1(x), cy: f1(y), r: f1(r), "class": cls, opacity: still }, fx); c.style.setProperty("--dx", dx + "px"); c.style.setProperty("--dy", dy + "px"); c.style.animationDelay = (-i / of * 9).toFixed(2) + "s"; }
      if (f.t === "plume") for (var i = 0; i < 5; i += 1) puff("wn-puff", f.x, f.y, (f.thin ? 3 : 5) + i * (f.thin ? 1.4 : 2.2), f.thin ? 62 : 26, f.thin ? -10 : -46, i, 5, (0.5 - i * 0.08).toFixed(2));
      else if (f.t === "mist") for (var j = 0; j < 5; j += 1) puff("wn-puff wn-mist", f.x + (j - 2) * f.spread / 5, f.y + (j % 2) * 3, 4 + (j % 3) * 2, 0, -12, j, 5, (0.32 - j * 0.03).toFixed(2));
      else if (f.t === "cloud") { var c = s("g", { "class": "wn-cloud", opacity: "0.3", transform: "translate(" + f1(f.x) + " " + f1(f.y) + ")" }, fx), d = s("g", { "class": "wn-drift" }, c); d.style.animationDelay = (-fi * 5) + "s";[[-12, 0, 11], [0, -3, 14], [13, 1, 10]].forEach(function (p) { s("ellipse", { cx: p[0], cy: p[1], rx: p[2], ry: f1(p[2] * 0.6) }, d); }); }
      else if (f.t === "fall") (f.lines || []).forEach(function (l, k) { s("line", { x1: f1(l[0]), y1: f1(l[1]), x2: f1(l[2]), y2: f1(l[3]), "stroke-width": f1(f.lw), "class": "wn-fall-base", opacity: "0.55" }, fx); var d = s("line", { x1: f1(l[0]), y1: f1(l[1]), x2: f1(l[2]), y2: f1(l[3]), "stroke-width": f1(f.lw * 0.7), "class": "wn-fall-run", opacity: "0.7" }, fx); d.style.animationDelay = (-k * 0.23).toFixed(2) + "s"; });
      else if (f.t === "spout") { var sp = s("g", { "class": "wn-spout", transform: "translate(" + f1(f.x) + " " + f1(f.y) + ")" }, fx), jet = s("g", { "class": "wn-jet", opacity: "0.45" }, sp); jet.style.animationDelay = (-(f.ph || 0) * 6).toFixed(2) + "s"; s("line", { x1: 0, y1: 0, x2: 0, y2: -30, "stroke-width": 2.5 }, jet); s("circle", { cx: 0, cy: -32, r: 5 }, jet); }
      else if (f.t === "ripple") for (var r = 0; r < 3; r += 1) { var e = s("ellipse", { cx: f1(f.x), cy: f1(f.y), rx: f1(f.rx), ry: f1(f.ry), "class": "wn-ring", opacity: (f.soft ? 0.14 : 0.25) - r * 0.04 }, fx); e.style.animationDelay = (-r * 4).toFixed(2) + "s"; }
      else if (f.t === "surf") (f.lines || []).forEach(function (l, k) { var e = s("line", { x1: f1(l[0]), y1: f1(l[1]), x2: f1(l[2]), y2: f1(l[3]), "class": "wn-surf", opacity: "0.35" }, fx); e.style.animationDelay = (-(k % 5) * 1.2).toFixed(2) + "s"; });
      n += 1;
    });
    return { missing: 0, marks: n };
  }
  var api = { set: set, load: load, ready: ready, get: get, list: list, card: card, tapId: tapId, isTapId: isTapId, separate: separate, paint: paint, SCALE: SCALE, SETTING: SETTING };
  if (node) module.exports = api; else g.Wonders = api;
})(typeof window !== "undefined" ? window : globalThis);
