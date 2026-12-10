/* City hero cards: a small layered SVG picture for any city, made from code (no image files, a few KB of text each).
   CityHero.svg(place, { isDay, w, h }) -> SVG string. Same city, same picture, every time.
   Layers, back to front: sky colour (by climate band + day or night) -> sun or moon + stars -> far hills -> a landmark silhouette
   (a real one for ~40 famous cities, otherwise a tower, dome, spire or bridge chosen by the city) -> city skyline -> a foreground
   that matches the scene type (harbor, station, plaza, market, trail, terminal) -> a name plate.
   Pure string building, so it works in Node tests and on a low-power tablet. */
(function (global) {
  "use strict";
  function hash(s) { var h = 2166136261; s = String(s == null ? "" : s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  // Colour by climate band (latitude): [day sky top, day sky bottom, far hills, near hills, skyline]
  var BANDS = {
    polar:    { day: ["#8fb9d8", "#dcecf6"], hills: "#b9cfe0", near: "#8fa9bf", sky: "#5f7f98", name: "Polar" },
    cool:     { day: ["#6d9bd1", "#cfe0f1"], hills: "#7f9fc0", near: "#587a9c", sky: "#3f5878", name: "Cool" },
    temperate:{ day: ["#4f9ee6", "#d6ecff"], hills: "#7fb08f", near: "#4f8a6b", sky: "#3a5a73", name: "Temperate" },
    warm:     { day: ["#f0a35a", "#ffe3b0"], hills: "#c98f5a", near: "#a6683c", sky: "#6b4a3a", name: "Warm" },
    tropic:   { day: ["#2fc4c0", "#d8fff0"], hills: "#4fae7d", near: "#2f8a5f", sky: "#245a55", name: "Tropical" }
  };
  var NIGHT = ["#0e1330", "#2a2f66"];
  function bandFor(lat, iso) {
    var a = Math.abs(Number(lat)); if (!isFinite(a)) a = 35;
    return a > 58 ? "polar" : a > 46 ? "cool" : a > 31 ? "temperate" : a > 17 ? "warm" : "tropic";
  }

  // Landmark silhouettes, drawn at (0,0) = ground centre, about 70 units tall. Plain shapes, one path each.
  var LM = {
    tower:    "M-6 0 L-3 -50 L-1 -62 L0 -74 L1 -62 L3 -50 L6 0 Z M-9 -30 H9 V-27 H-9 Z",                 // lattice tower (Eiffel-like)
    clock:    "M-8 0 V-46 H8 V0 Z M-9 -46 H9 L0 -72 Z M-4 -38 a4 4 0 1 0 0.01 0 Z",                          // clock tower
    pyramid:  "M-38 0 L0 -52 L38 0 Z M-70 0 L-48 -26 L-26 0 Z",                                             // pyramids
    sails:    "M-34 0 Q-30 -34 -14 -44 Q-12 -20 -10 0 Z M-8 0 Q-6 -40 12 -52 Q14 -24 14 0 Z M18 0 Q20 -28 34 -36 Q34 -16 32 0 Z", // sails
    torii:    "M-24 0 V-40 H-18 V0 Z M18 0 V-40 H24 V0 Z M-30 -46 Q0 -38 30 -46 V-40 Q0 -32 -30 -40 Z M-22 -34 H22 V-30 H-22 Z", // torii gate
    liberty:  "M-10 0 V-18 H10 V0 Z M-5 -18 L-3 -44 H3 L5 -18 Z M0 -44 L-2 -52 L2 -52 Z M5 -40 L22 -58 L24 -55 L8 -37 Z", // statue + torch arm
    colosseum:"M-40 0 V-26 Q-30 -34 0 -34 Q30 -34 40 -26 V0 Z",                                             // arena
    taj:      "M-36 0 V-22 H36 V0 Z M-12 -22 V-34 Q0 -62 12 -34 V-22 Z M-30 -22 V-44 L-28 -48 L-26 -44 V-22 Z M26 -22 V-44 L28 -48 L30 -44 V-22 Z", // domed tomb + minarets
    christ:   "M-14 0 L0 -26 L14 0 Z M-3 -26 V-60 H3 V-26 Z M-30 -52 H30 V-47 H-30 Z",                       // statue on a peak
    cn:       "M-5 0 L-2 -60 H2 L5 0 Z M-9 -48 a9 6 0 1 0 18 0 a9 6 0 1 0 -18 0 Z M-1 -60 V-82 H1 V-60 Z",   // needle tower with pod
    burj:     "M-9 0 L-4 -48 L-2 -68 L0 -90 L2 -68 L4 -48 L9 0 Z",                                          // very tall spire
    onion:    "M-28 0 V-22 H28 V0 Z M-22 -22 Q-26 -40 -18 -46 Q-10 -40 -14 -22 Z M-4 -22 Q-8 -50 0 -62 Q8 -50 4 -22 Z M14 -22 Q10 -40 18 -46 Q26 -40 22 -22 Z", // domes
    gate:     "M-32 0 V-30 H32 V0 Z M-28 -30 H28 V-36 H-28 Z M-6 -36 L0 -46 L6 -36 Z M-24 0 V-24 H-16 V0 Z M-4 0 V-24 H4 V0 Z M16 0 V-24 H24 V0 Z", // columned gate
    windmill: "M-9 0 L-6 -30 H6 L9 0 Z M0 -30 L-26 -40 L-24 -43 L0 -33 Z M0 -30 L26 -20 L24 -17 L0 -27 Z M0 -30 L-10 -56 L-7 -57 L2 -32 Z M0 -30 L12 -4 L9 -3 L-2 -28 Z", // windmill
    pagoda:   "M-18 0 V-8 H18 V0 Z M-14 -8 H14 L10 -20 H-10 Z M-11 -20 H11 L8 -32 H-8 Z M-8 -32 H8 L5 -44 H-5 Z M-1 -44 V-60 H1 V-44 Z",   // tiered pagoda
    table:    "M-70 0 L-60 -34 H60 L70 0 Z",                                                                   // flat-topped mountain
    needle:   "M-3 0 L-1 -52 H1 L3 0 Z M-18 -52 Q0 -64 18 -52 Q0 -46 -18 -52 Z",                               // space-needle style
    spire:    "M-12 0 V-30 H12 V0 Z M-9 -30 L0 -50 L9 -30 Z M-1 -50 V-76 H1 V-50 Z",                           // church spire
    dome:     "M-30 0 V-18 H30 V0 Z M-24 -18 Q0 -58 24 -18 Z M-1 -46 V-58 H1 V-46 Z",                          // domed hall
    bridge:   "M-60 0 H60 V-4 H-60 Z M-40 0 V-40 H-36 V0 Z M36 0 V-40 H40 V0 Z M-38 -40 Q0 -4 38 -40 L38 -37 Q0 3 -38 -37 Z", // suspension bridge
    light:    "M-7 0 L-4 -46 H4 L7 0 Z M-6 -46 H6 V-52 H-6 Z M-4 -52 L0 -62 L4 -52 Z M-3 -42 H3 V-38 H-3 Z",    // lighthouse
    peak:     "M-50 0 L-14 -54 L0 -38 L16 -66 L50 0 Z"                                                          // mountain peak
  };
  var FAMOUS = { paris: "tower", london: "clock", cairo: "pyramid", giza: "pyramid", sydney: "sails", tokyo: "torii", kyoto: "torii", "new york": "liberty", rome: "colosseum", agra: "taj", "rio de janeiro": "christ", toronto: "cn", dubai: "burj", moscow: "onion", berlin: "gate", athens: "gate", amsterdam: "windmill", beijing: "pagoda", seoul: "pagoda", "cape town": "table", seattle: "needle", "san francisco": "bridge", lisbon: "bridge", istanbul: "dome", vienna: "spire", prague: "spire", reykjavik: "spire", cusco: "peak", "mexico city": "pyramid", lima: "peak", kathmandu: "peak", "la paz": "peak", quito: "peak", edinburgh: "spire", dublin: "spire", brussels: "spire", madrid: "gate", barcelona: "spire", "buenos aires": "needle", singapore: "tower", bangkok: "pagoda", hanoi: "pagoda", delhi: "taj", "new delhi": "taj", mumbai: "gate", jakarta: "tower", nairobi: "tower", "kuala lumpur": "tower", honolulu: "peak", havana: "dome", ottawa: "clock", washington: "dome" };
  var GENERIC = ["tower", "dome", "spire", "bridge", "clock", "needle"];
  function landmarkFor(place) {
    var c = String(place.city || "").toLowerCase();
    if (FAMOUS[c]) return FAMOUS[c];
    if (place.isl) return "light";
    var h = hash(place.id || c); if ((place.sceneType === "trail") ) return "peak";
    return GENERIC[h % GENERIC.length];
  }

  function skyline(r, x0, x1, base, hmax, fill, op) {
    var out = "", x = x0;
    while (x < x1) { var w = 8 + Math.floor(r() * 16), h = 10 + Math.floor(r() * hmax); out += '<rect x="' + x + '" y="' + (base - h) + '" width="' + w + '" height="' + h + '"/>'; x += w + (r() < 0.2 ? 3 : 0); }
    return '<g fill="' + fill + '" opacity="' + op + '">' + out + "</g>";
  }
  function windows(r, x0, x1, base, hmax, on) {
    if (!on) return ""; var out = "", n = 26;
    for (var i = 0; i < n; i += 1) out += '<rect x="' + Math.round(x0 + r() * (x1 - x0)) + '" y="' + Math.round(base - 6 - r() * hmax) + '" width="2" height="2"/>';
    return '<g fill="#ffd76b" opacity=".85">' + out + "</g>";
  }
  function foreground(scene, r, W, H, night) {
    var g = "", ground = night ? "#161a3a" : "#2b3f4d", dark = night ? "#0c1026" : "#1f2f3a";
    if (scene === "harbor") {
      var water = night ? "#1a2c5a" : "#2f7fb0"; g += '<rect y="' + (H - 22) + '" width="' + W + '" height="22" fill="' + water + '"/>';
      for (var i = 0; i < 7; i += 1) g += '<path d="M' + (i * 52 + (r() * 10 | 0)) + " " + (H - 12 - (i % 3) * 3) + ' q8 -5 16 0 q8 5 16 0" stroke="#fff" stroke-opacity=".45" fill="none" stroke-width="1.5"/>';
      var bx = 40 + (r() * (W - 140) | 0); g += '<path d="M' + bx + " " + (H - 20) + ' h46 l-8 10 h-30 Z" fill="' + dark + '"/><path d="M' + (bx + 23) + " " + (H - 20) + ' v-30 l16 26 Z" fill="#f4efe2"/>';
    } else if (scene === "station") {
      g += '<rect y="' + (H - 16) + '" width="' + W + '" height="16" fill="' + dark + '"/><path d="M0 ' + (H - 10) + " H" + W + " M0 " + (H - 5) + " H" + W + '" stroke="#8a93a6" stroke-width="1.5"/>';
      for (var j = 0; j < W; j += 14) g += '<rect x="' + j + '" y="' + (H - 12) + '" width="3" height="9" fill="#5b4a3a"/>';
      var cx = 30 + (r() * (W - 90) | 0); g += '<rect x="' + cx + '" y="' + (H - 54) + '" width="46" height="38" fill="' + ground + '"/><circle cx="' + (cx + 23) + '" cy="' + (H - 40) + '" r="8" fill="#f4efe2"/><path d="M' + (cx + 23) + " " + (H - 40) + " v-5 M" + (cx + 23) + " " + (H - 40) + ' h4" stroke="#222" stroke-width="1.5"/>';
    } else if (scene === "plaza") {
      g += '<rect y="' + (H - 18) + '" width="' + W + '" height="18" fill="' + (night ? "#2a2f55" : "#c9b99a") + '"/>';
      var fx = W / 2 + ((r() - 0.5) * 120 | 0); g += '<ellipse cx="' + fx + '" cy="' + (H - 12) + '" rx="26" ry="6" fill="' + (night ? "#2d6f9a" : "#6fb9e0") + '"/><path d="M' + fx + " " + (H - 14) + ' v-16 M' + fx + " " + (H - 30) + ' q-10 2 -12 12 M' + fx + " " + (H - 30) + ' q10 2 12 12" stroke="#cfeaf7" stroke-width="2" fill="none"/>';
    } else if (scene === "market") {
      g += '<rect y="' + (H - 14) + '" width="' + W + '" height="14" fill="' + ground + '"/>';
      var cols = ["#e85a4f", "#f2b134", "#4fa3a5", "#8e6bbf"], n = 4 + (r() * 2 | 0), stx = 24;
      for (var m = 0; m < n; m += 1) { var sw = 52, c = cols[(m + (r() * 4 | 0)) % 4]; g += '<path d="M' + stx + " " + (H - 38) + " h" + sw + " l-4 12 h-" + (sw - 8) + ' Z" fill="' + c + '"/><rect x="' + (stx + 4) + '" y="' + (H - 26) + '" width="3" height="14" fill="' + dark + '"/><rect x="' + (stx + sw - 7) + '" y="' + (H - 26) + '" width="3" height="14" fill="' + dark + '"/>'; stx += sw + 12 + (r() * 12 | 0); }
    } else if (scene === "trail") {
      g += '<path d="M0 ' + H + " V" + (H - 20) + " Q" + (W * 0.3) + " " + (H - 34) + " " + (W * 0.55) + " " + (H - 18) + " T" + W + " " + (H - 26) + " V" + H + ' Z" fill="' + ground + '"/><path d="M' + (W * 0.4) + " " + H + " Q" + (W * 0.5) + " " + (H - 18) + " " + (W * 0.62) + " " + (H - 22) + '" stroke="#d9c7a0" stroke-width="5" fill="none" stroke-linecap="round"/>';
      for (var t = 0; t < 6; t += 1) { var tx = (r() * W) | 0, th = 16 + (r() * 14 | 0); g += '<path d="M' + tx + " " + (H - 10) + " l-7 0 l7 -" + th + " l7 " + th + ' Z" fill="' + (night ? "#10331f" : "#2d6a3f") + '"/>'; }
    } else {   // terminal
      g += '<rect y="' + (H - 14) + '" width="' + W + '" height="14" fill="' + dark + '"/><path d="M0 ' + (H - 7) + " H" + W + '" stroke="#e8e2c6" stroke-width="1.5" stroke-dasharray="14 10"/>';
      var px = 40 + (r() * (W - 140) | 0); g += '<path d="M' + px + " " + (H - 24) + " h56 l8 -5 h-8 l-12 -12 h-6 l6 12 h-30 l-6 -8 h-5 l3 13 Z" + '" fill="#f4efe2"/><rect x="' + (px - 30) + '" y="' + (H - 30) + '" width="26" height="16" fill="' + ground + '"/>';
    }
    return g;
  }

  // place: { id, city, country, iso2, lat, lon, sceneType, isl, capital }. opts: { isDay (default true), w, h, label (default true) }
  function svg(place, opts) {
    place = place || {}; opts = opts || {};
    var W = opts.w || 360, H = opts.h || 120, night = opts.isDay === false, seed = hash((place.id || place.city || "x") + "|" + (place.iso2 || ""));
    var r = rng(seed), band = BANDS[bandFor(place.lat, place.iso2)], scene = place.sceneType || ["harbor", "station", "plaza", "market", "trail", "terminal"][seed % 6];
    if (place.isl && !place.sceneType) scene = "harbor";
    var top = night ? NIGHT[0] : band.day[0], bot = night ? NIGHT[1] : band.day[1], id = "ch" + seed.toString(36);
    var o = '<svg xmlns="http://www.w3.org/2000/svg" class="city-hero" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="' + esc((place.city || "City") + " skyline") + '" preserveAspectRatio="xMidYMid slice">';
    o += '<defs><linearGradient id="' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + top + '"/><stop offset="1" stop-color="' + bot + '"/></linearGradient></defs><rect width="' + W + '" height="' + H + '" fill="url(#' + id + ')"/>';
    if (night) { for (var i = 0; i < 24; i += 1) o += '<circle cx="' + ((r() * W) | 0) + '" cy="' + ((r() * H * 0.5) | 0) + '" r="' + (0.6 + r() * 0.9).toFixed(1) + '" fill="#fff" opacity="' + (0.4 + r() * 0.5).toFixed(2) + '"/>'; o += '<circle cx="' + ((W * (0.15 + r() * 0.2)) | 0) + '" cy="26" r="11" fill="#f4efd8"/>'; }
    else o += '<circle cx="' + ((W * (0.12 + r() * 0.25)) | 0) + '" cy="' + (22 + (r() * 14 | 0)) + '" r="13" fill="#fff6c8" opacity=".9"/>';
    var hy = H - 30, hills = "M0 " + H + " V" + (hy - 10) + " Q" + (W * 0.2) + " " + (hy - 40 - (r() * 20 | 0)) + " " + (W * 0.42) + " " + (hy - 14) + " T" + (W * 0.8) + " " + (hy - 24) + " T" + W + " " + (hy - 12) + " V" + H + " Z";
    o += '<path d="' + hills + '" fill="' + (night ? "#1c2350" : band.hills) + '"/>';
    var base = H - 18, lm = landmarkFor(place), lx = Math.round(W * (0.55 + r() * 0.25));
    o += skyline(r, 0, W, base - 6, 34, night ? "#222a5c" : band.near, 0.75);
    if (opts.landmark !== false) o += '<g transform="translate(' + lx + " " + base + ') scale(1.05)" fill="' + (night ? "#0d1230" : band.sky) + '"><path d="' + LM[lm] + '"/></g>';
    o += skyline(r, 0, W, base + 2, 24, night ? "#141a40" : band.sky, 1) + windows(r, 0, W, base, 26, night);
    o += foreground(scene, r, W, H, night);
    if (opts.label !== false && place.city) o += '<g><rect x="8" y="8" height="22" rx="11" width="' + Math.min(W - 16, 28 + String(place.city).length * 8) + '" fill="rgba(10,8,30,.66)"/><text x="19" y="23" font-size="13" font-weight="700" fill="#fff" font-family="system-ui,Segoe UI,sans-serif">' + esc(place.city) + "</text></g>";
    return o + "</svg>";
  }
  global.CityHero = { isFamous: function (place) { return !!FAMOUS[String((place && place.city) || "").toLowerCase()]; }, bandName: function (lat, iso) { return BANDS[bandFor(lat, iso)].name; }, svg: svg, landmarkFor: landmarkFor, landmarkPath: function (name) { return LM[name] || null; }, bandFor: bandFor, hash: hash, LANDMARKS: Object.keys(LM), FAMOUS: FAMOUS };
})(typeof window !== "undefined" ? window : globalThis);
