/* Midnight Agency - isometric city clusters on the live map (Wave 32). Needs iso-theme.js and iso-city.js; map-fx.js calls it.
 * Data: data/iso-clusters.json (geometry for the landmarks the map draws) + assets/landmarks/*.webp (tone-level sprites, recoloured here from
 * the theme tokens, so a palette change needs no new art). Everything is local; if anything fails to load the map keeps its flat skylines.
 * Pure helpers (expand, zoomStep, cityIdFor, build, unitScale) work in Node for tests. */
(function (g) {
  "use strict";
  var node = typeof module === "object" && module.exports, I = node ? require("./iso-city.js") : g.IsoCity, Th = node ? require("./iso-theme.js") : g.IsoTheme;
  var TIERS = ["core", "satellite", "standalone"], TYPES = ["building", "tower", "monument", "bridge", "landmark", "stadium", "sculpture", "fountain", "landscape"], SKY = ["high-rise", "mixed", "low-rise"];
  var state = { raw: null, data: null, rows: null, promise: null, failed: false }, sprites = {}, waiting = [];

  // a compact cluster row -> the record the engine reads
  function expand(id, r) {
    return { name: "", city: r[0], mode: TIERS[r[1]], km: 0, e: r[2], n: r[3], h: r[4], type: TYPES[r[5]] || "building", footprint: { w: r[6], d: r[7] }, yaw: r[8],
      bounds: { x0: r[9], y0: r[10], x1: r[11], y1: r[12] }, img: { x: r[13], y: r[14], w: r[15], h: r[16] }, file: r[17] || id };
  }
  // the engine's data object: the landmarks that ship, and every map city with the street grid and skyline we measured for it
  function build(raw, rows) {
    var lm = {}, cities = {};
    Object.keys(raw.l).forEach(function (id) { lm[id] = expand(id, raw.l[id]); });
    (rows || []).forEach(function (c) { var sk = raw.sky[c.id]; cities[c.id] = { n: c.n, c: c.c, t: c.t || 2, yaw: raw.yaw[c.id] || 0, skyline: sk ? SKY[sk[0]] : null, med: sk ? sk[1] : null }; });
    return { landmarks: lm, cities: cities };
  }
  // map zoom (view width in map units: 720 = whole world) -> detail step 1..6 for IsoCity.scene
  function zoomStep(viewW) { var w = Number(viewW); return w <= 24 ? 6 : w <= 48 ? 5 : w <= 90 ? 4 : w <= 160 ? 3 : w <= 260 ? 2 : 1; }
  // a playable place and a map-city row can be the same city under two ids: match by id, else by position
  function cityIdFor(place, rows, data) {
    if (!place) return null;
    if (data && data.cities[place.id]) return place.id;
    var best = null, bd = 0.4;
    (rows || []).forEach(function (c) { var d = Math.max(Math.abs(c.la - place.lat), Math.abs(c.lo - place.lon)); if (d < bd) { bd = d; best = c.id; } });
    return best;
  }
  // Wave 37: the data-city ids that have a flagship landmark (the FAMOUS list: Colosseum, CN Tower, Eiffel ...). Their art shows from continent zoom, not only up close.
  var flags = null;
  function flagCities(d) {
    d = d || data(); if (!d) return {};
    if (flags && flags.d === d) return flags.set;
    var set = {}; Object.keys(d.landmarks).forEach(function (id) { var r = d.landmarks[id]; if (r.mode !== "standalone" && I.isFamous(id)) set[r.city] = true; });
    flags = { d: d, set: set }; return set;
  }
  // how wide a cluster is drawn on screen, in css px
  // Wave 33: ONE world scale. Every cluster and every standalone site is painted at the same css-px-per-engine-unit, so a landmark is the same size
  // next to its neighbouring blocks wherever it stands. Only a gentle zoom damp (0.9 zoomed out .. 1.1 zoomed right in) varies it - never per-cluster fitting.
  function zoomDamp(viewW) { var w = Math.max(10, Math.min(260, Number(viewW) || 130)); return 0.9 + 0.2 * (1 - Math.log(w / 10) / Math.log(26)); }
  function unitScale(tier, viewW) { return (tier === "desk" ? 0.4 : 0.32) * zoomDamp(viewW == null ? 60 : viewW); }
  function hash32(str) { var h = 2166136261; str = String(str); for (var i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---- loading (all optional: failure leaves the old flat skylines in place)
  function load(rows) {
    if (rows) state.rows = rows;
    if (state.promise) return state.promise;
    state.promise = (typeof fetch === "function" ? fetch("data/iso-clusters.json") : Promise.reject(new Error("no fetch")))
      .then(function (r) { if (!r.ok) throw new Error("iso-clusters"); return r.json(); })
      .then(function (raw) { state.raw = raw; state.data = null; return true; })
      .catch(function () { state.failed = true; return false; });
    return state.promise;
  }
  function data() { if (!state.raw) return null; if (!state.data) state.data = build(state.raw, state.rows || (g.MapCities && g.MapCities.rows())); return state.data; }
  function ready() { var d = data(); return !!(d && Object.keys(d.cities).length); }
  function standalones() { return state.raw ? Object.keys(state.raw.s).map(function (id) { return { id: id, lat: state.raw.s[id][0], lon: state.raw.s[id][1] }; }) : []; }

  // ---- sprites: grey tone levels on disk, coloured from the theme once, kept as data URLs so they cost no more requests
  function onSprite(fn) { waiting.push(fn); }
  function sprite(file, dir) {
    var folder = dir || "landmarks", key = folder + "/" + file + "|" + Th.signature(), c = sprites[key];
    if (c) return c.url || null;
    c = sprites[key] = { url: null };
    var img = new g.Image();
    img.onload = function () {
      try {
        var cv = g.document.createElement("canvas"); cv.width = img.width; cv.height = img.height; var x = cv.getContext("2d"); x.drawImage(img, 0, 0);
        var d = x.getImageData(0, 0, cv.width, cv.height), p = d.data, ramp = Th.ramp();
        for (var i = 0; i < p.length; i += 4) { var t = ramp[p[i]]; p[i] = t[0]; p[i + 1] = t[1]; p[i + 2] = t[2]; }
        x.putImageData(d, 0, 0); c.url = cv.toDataURL("image/png");
      } catch (e) { c.url = img.src; }                 // a browser that will not read pixels shows the grey levels rather than nothing
      waiting.forEach(function (fn) { try { fn(file); } catch (e) { /* the map must never stop for art */ } });
    };
    img.onerror = function () { c.url = ""; };
    img.src = "assets/" + folder + "/" + encodeURIComponent(file) + ".webp";
    return null;
  }
  function retheme() { Th.read(); sprites = {}; waiting.forEach(function (fn) { try { fn(null); } catch (e) {} }); }

  // ---- one city (or one standalone landmark) as an engine scene
  function scene(opts) {
    var d = data(); if (!d) return null;
    if (opts.solo) return d.landmarks[opts.solo] ? I.scene({ data: d, solo: opts.solo, zoom: Math.max(2, opts.zoom) }) : null;
    var cid = opts.cityId; if (!cid || !d.cities[cid]) return null;
    return I.scene({ data: d, city: cid, seed: hash32(cid) & 0x7fffffff, zoom: opts.zoom, narrow: !!opts.narrow, land: opts.land || null });
  }
  // Wave 40: the landmarks are shelved for now. The city's own buildings (grid core, outskirts, skyline by population) are laid out ONCE, at the top detail step, from fixed anchors: the
  // layout is a pure function of the city id, so it never depends on zoom. No monument sprite is ever asked for.
  var bare = null;
  function buildings(opts) {
    var d = data(); if (!d) return null; var cid = opts.cityId; if (!cid || !d.cities[cid]) return null;
    if (!bare || bare.src !== d) bare = { src: d, d: { landmarks: {}, cities: d.cities } };
    return I.scene({ data: bare.d, city: cid, seed: hash32(cid) & 0x7fffffff, zoom: 6, narrow: !!opts.narrow, land: opts.land || null });
  }
  // Paint a scene into an SVG group. s(tag, attrs, parent) makes nodes. Units are engine units; the caller scales the group.
  // Returns { w, h, missing } - missing counts sprites still loading, so the caller can redraw when they arrive.
  // Wave 36: the ground origin of the city (engine 0,0) is the group's origin and is lifted by one fixed amount, so what is drawn never depends on how much is showing.
  // fadeFrom: filler slots whose zoom step is above it are new this redraw and fade in (in the slot they already had).
  var LIFT = 52;
  function paint(group, sc, s, fadeFrom, age) {
    var disp = I.display(sc), b = disp.box; if (!b) return null; var missing = 0, hits = [];
    var inner = s("g", { transform: "translate(0 " + (-LIFT) + ")" }, group);
    disp.items.forEach(function (it) {
      if (it.k === "poly") { var fresh = fadeFrom && it.step > fadeFrom, pg = s("polygon", { points: it.pts.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" "), "class": "iso-" + it.tok + (fresh ? " iso-new" : "") }, inner); if (fresh && age) pg.style.animationDelay = (-age).toFixed(2) + "s"; return; }
      var m = it.m, url = sprite(m.rec.file), im = m.rec.img;
      if (!url) { if (url === null) missing += 1; return; }
      hits.push({ id: m.id, x: it.x + im.x * m.f, y: it.y + im.y * m.f - LIFT, w: im.w * m.f, h: im.h * m.f });   // where the sprite sits, so a tap can find it without any art taking a tap
      s("image", { href: url, x: (it.x + im.x * m.f).toFixed(2), y: (it.y + im.y * m.f).toFixed(2), width: (im.w * m.f).toFixed(2), height: (im.h * m.f).toFixed(2), preserveAspectRatio: "none", "class": "iso-mark" }, inner);
    });
    return { w: 2 * Math.max(Math.abs(b.x0), Math.abs(b.x1)), h: b.y1 - b.y0, missing: missing, hits: hits, lift: LIFT, box: { x0: b.x0, y0: b.y0 - LIFT, x1: b.x1, y1: b.y1 - LIFT } };
  }
  var api = { flagCities: flagCities, LIFT: LIFT, expand: expand, build: build, zoomStep: zoomStep, cityIdFor: cityIdFor, unitScale: unitScale, zoomDamp: zoomDamp, hash32: hash32, load: load, ready: ready, data: data, rows: function () { return state.rows; }, standalones: standalones,
    scene: scene, buildings: buildings, paint: paint, sprite: sprite, onSprite: onSprite, retheme: retheme, failed: function () { return state.failed; }, _set: function (raw, rows) { state.raw = raw; state.rows = rows; state.data = null; } };
  if (node) module.exports = api; else g.IsoLive = api;
})(typeof window !== "undefined" ? window : globalThis);
