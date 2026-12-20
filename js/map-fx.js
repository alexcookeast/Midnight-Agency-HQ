/* Midnight Agency - Map FX (Wave 20): tactical CRT overlay, ambient map life and exaggerated city landmarks on the Command Desk map.
 * One engine, two looks, picked by screen size (the "tier"):
 *   tablet (Fire, 1024x600 and smaller) - streamlined: no CRT, no scan bar, a few faint parked clouds, no boats or planes,
 *                                          landmark silhouettes only on the tapped city and the active case's route (max 4, zoomed in).
 *   desk   (1280x800 and bigger)        - full tactical desk: curved-glass vignette + soft edge blur, faint scanlines and a slow
 *                                          scan bar, clouds that drift with real wind belts, boats on sea lanes and airliners on long-haul
 *                                          routes when zoomed in, landmark silhouettes on
 *                                          case cities when zoomed in.
 * Testing override: ?mapfx=tablet|desk|off in the URL, or localStorage "ma_mapfx" = auto|tablet|desk|off.
 * prefers-reduced-motion (or the Settings "recon motion" switch set to off) stops every moving part: no scan bar, clouds stand still,
 * boats are hidden. Everything here is decorative: pointer-events:none, so pins and countries tap exactly as before.
 * No image files: landmark shapes come from CityHero's existing SVG paths, so the offline bundle only grows by this script.
 * Pure helpers (tierFor, settingsFor, boatsVisible, lanePoint, isWater, cityArtIds) work in Node for tests. */
(function (global) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var KEY = "ma_mapfx";

  // ---- tier selection (pure)
  // Desk = a screen with room for the full tactical look: at least 1200 wide and 720 tall (1280x800 and up).
  // Anything smaller (the 1024x600 Fire tablet, phones) gets the streamlined look.
  function tierFor(w, h, override) {
    var o = String(override || "auto").toLowerCase();
    if (o === "tablet" || o === "desk" || o === "off") return o;
    return (Number(w) >= 1200 && Number(h) >= 720) ? "desk" : "tablet";
  }

  // What each tier shows. reduced = prefers-reduced-motion or motion switched off.
  function settingsFor(tier, reduced) {
    var still = !!reduced;
    if (tier === "off") return { tier: "off", crt: false, lens: false, scanlines: false, scanBar: false, clouds: 0, cloudsMove: false, boats: false, planes: false, cityArt: "none" };
    if (tier === "desk") return { tier: "desk", crt: true, lens: true, scanlines: true, scanBar: !still, clouds: 8, cloudsMove: !still, boats: !still, planes: !still, cityArt: "zoom" };
    return { tier: "tablet", crt: false, lens: false, scanlines: false, scanBar: false, clouds: 4, cloudsMove: false, boats: false, planes: false, cityArt: "active" };
  }

  // ---- zoom gates (pure). viewW = map units across the screen (720 = whole world, 260 = a continent, 130 = a region).
  var BOAT_MAX_VIEW_W = 140;      // boats only at regional zoom or closer: never at world or continent zoom
  var CITY_ART_MAX_VIEW_W = 260;  // the tapped city and the case route get their skyline from continent zoom inwards
  var CITY_ART_FLAG_VIEW_W = 180; // Wave 37: a flagship city (Colosseum, CN Tower ...) shows its hero a little before every other pin does; the home view (about 230) stays clean
  var CITY_ART_ALL_VIEW_W = 130;  // every other pinned city only once the player has zoomed in close (Wave 22: a clean world map)
  function boatsVisible(viewW) { return Number(viewW) <= BOAT_MAX_VIEW_W; }
  // City skyline geometry (unit space). Wave 22: no circle; a small skyline stands straight on the map, its building count scaled by city size
  // (small ~2-3, mid ~5-6, metropolis ~8-10; the tablet keeps fewer so they stay readable) with the hero landmark in front.
  var BADGE_R = 26, GROUND = 12;
  function hash32(str) { var h = 2166136261; str = String(str); for (var i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  // "metro" | "mid" | "small": map-city rows carry a tier (1 = biggest), the core travel cities are hubs or ordinary cities.
  function sizeTier(p) {
    if (!p) return "mid";
    if (p.tier != null) return p.tier <= 1 ? "metro" : p.tier === 2 ? "mid" : "small";
    return p.isHub ? "metro" : "mid";
  }
  var BUILD_N = { desk: { small: [2, 3], mid: [5, 6], metro: [8, 10] }, tablet: { small: [2, 2], mid: [4, 4], metro: [6, 6] } };
  var BUILD_H = { small: [6, 11], mid: [8, 17], metro: [10, 25] };
  function badgeBuildings(id, tier, size) {
    size = size || "mid"; var rng = BUILD_N[tier === "desk" ? "desk" : "tablet"][size] || BUILD_N.desk.mid, hr = BUILD_H[size] || BUILD_H.mid;
    var h = hash32(id), n = rng[0] + (rng[1] > rng[0] ? h % (rng[1] - rng[0] + 1) : 0), out = [], span = 44, w = span / n;
    for (var i = 0; i < n; i += 1) {
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      var mid = 1 - Math.abs((i + 0.5) / n - 0.5) * 1.1, ht = hr[0] + (h % (hr[1] - hr[0] + 1)) * mid;       // taller toward the middle, like a real skyline
      out.push({ x: +(-span / 2 + w * i).toFixed(2), w: +(w - 0.8).toFixed(2), top: +(GROUND - ht).toFixed(2), bottom: GROUND, height: +ht.toFixed(2) });
    }
    return out;
  }
  function cityArtVisible(viewW) { return Number(viewW) <= CITY_ART_MAX_VIEW_W; }

  // Which cities get a landmark silhouette, most important first: the tapped city, then the active case's route, then (desk only) every
  // case pin. mode "zoom" = all three (desk); "active" = tapped + route (tablet). Capped so a view never turns into a pile of towers.
  // Wave 37: flagIds = the pins of cities with a flagship landmark (Colosseum, CN Tower ...); on the desk they get their hero landmark from continent zoom inwards, ahead of ordinary pins.
  function cityArtIds(mode, viewW, selected, pinIds, cap, routeIds, flagIds) {
    if (mode === "none" || !cityArtVisible(viewW)) return [];
    var out = [];
    function add(id) { if (id && out.indexOf(id) === -1) out.push(id); }
    add(selected);
    (routeIds || []).forEach(add);
    if (mode === "zoom" && Number(viewW) <= CITY_ART_FLAG_VIEW_W) (flagIds || []).forEach(function (id) { if ((pinIds || []).indexOf(id) !== -1) add(id); });
    if (mode === "zoom" && Number(viewW) <= CITY_ART_ALL_VIEW_W) (pinIds || []).forEach(add);
    return out.slice(0, cap || 24);
  }

  // ---- sea lanes: [lon, lat] points, all well offshore (tests/wave20.test.js checks every step against data/geo/land.json).
  // Lanes never cross the antimeridian; the Pacific is two lanes that meet at the date line.
  var LANES = [
    { id: "n-atlantic", pts: [[-69, 40.2], [-60, 41.5], [-50, 43], [-40, 45], [-30, 46.5], [-20, 47.5], [-11, 48]] },
    { id: "us-east", pts: [[-79.2, 28.5], [-78.5, 31], [-76, 33.6], [-74.2, 36.5], [-73.6, 38.8], [-71, 40]] },
    { id: "us-west", pts: [[-126, 47.5], [-126, 44], [-125.5, 41], [-124, 37.5], [-121.5, 34], [-119.5, 32.5]] },
    { id: "caribbean", pts: [[-62.6, 14.3], [-66, 14.5], [-72, 14.5], [-78, 14], [-82, 13.5]] },
    { id: "gulf", pts: [[-85, 25.5], [-88, 26], [-91, 26.3], [-94, 26.6]] },
    { id: "mediterranean", pts: [[-1, 36.5], [2, 37.4], [6, 37.9], [9.5, 38.2], [11.6, 38], [12.1, 36.7], [14.5, 35.7], [18, 34.6], [22, 34.2], [26, 34], [30, 33.4]] },
    { id: "w-africa", pts: [[-18.8, 12], [-19.5, 17], [-19.8, 22], [-19.6, 27], [-19.4, 30], [-14.5, 32.4], [-12, 35]] },
    { id: "s-atlantic", pts: [[-37, -24], [-28, -27], [-18, -30], [-8, -32.5], [2, -35], [12, -37], [20, -38.5], [28, -36.5], [36, -33]] },
    { id: "brazil", pts: [[-41.5, -25.5], [-38.5, -19], [-36.5, -13], [-34.2, -9.5], [-33.2, -6.5]] },
    { id: "indian", pts: [[50, 12.6], [56, 13], [62, 11.5], [68, 9], [74, 6.5], [79, 4.5], [86, 5], [92, 5.6]] },
    { id: "arabian", pts: [[60.4, 21], [63, 20.3], [66.5, 19.2], [70, 17.5]] },
    { id: "s-china-sea", pts: [[105.5, 5.5], [108, 8.5], [111, 12], [113.5, 16], [115.5, 19.2]] },
    { id: "tasman", pts: [[155.5, -29], [156, -33], [158, -37], [162, -40], [167, -41]] },
    { id: "pacific-east", pts: [[-122, 31.5], [-132, 30.5], [-142, 28.5], [-152, 25.5], [-160, 24.5], [-170, 27], [-179.5, 29.5]] },
    { id: "pacific-west", pts: [[179.5, 29.5], [172, 31], [164, 32.5], [156, 33.2], [148, 33.6], [142, 33.4]] }
  ];

  // Point on a lane at t (0..1), measured by length, plus its heading in degrees (0 = east, screen-style y down).
  function lanePoint(lane, t) {
    var pts = lane.pts, segs = [], total = 0, i;
    for (i = 1; i < pts.length; i += 1) { var L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(L); total += L; }
    var want = Math.max(0, Math.min(1, t)) * total;
    for (i = 0; i < segs.length; i += 1) {
      if (want <= segs[i] || i === segs.length - 1) {
        var f = segs[i] ? Math.min(1, want / segs[i]) : 0, a = pts[i], b = pts[i + 1];
        return { lon: a[0] + (b[0] - a[0]) * f, lat: a[1] + (b[1] - a[1]) * f, heading: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180 / Math.PI };
      }
      want -= segs[i];
    }
    return { lon: pts[0][0], lat: pts[0][1], heading: 0 };
  }

  // Even-odd point-in-polygon against land.json countries ({rings:[[lon,lat,lon,lat,...], ...]}). True = open water.
  function isWater(lon, lat, countries) {
    for (var c = 0; c < countries.length; c += 1) {
      var rings = countries[c].rings || [];
      for (var r = 0; r < rings.length; r += 1) {
        var f = rings[r], inside = false;
        for (var i = 0, j = f.length - 2; i < f.length; j = i, i += 2) {
          var xi = f[i], yi = f[i + 1], xj = f[j], yj = f[j + 1];
          if (((yi > lat) !== (yj > lat)) && (lon < (xj - xi) * (lat - yi) / ((yj - yi) || 1e-12) + xi)) inside = !inside;
        }
        if (inside) return false;
      }
    }
    return true;
  }

  // Boats: one or two per lane, each a full loop every few minutes. Deterministic from the clock so nothing needs saving.
  function boatsAt(nowMs) {
    var out = [];
    LANES.forEach(function (lane, li) {
      var n = lane.pts.length > 6 ? 2 : 1;
      for (var b = 0; b < n; b += 1) {
        var period = 240000 + (li % 5) * 45000, phase = ((li * 0.37) + b / n) % 1;
        var t = ((nowMs / period) + phase) % 1, p = lanePoint(lane, t);
        out.push({ id: lane.id + "-" + b, lon: p.lon, lat: p.lat, heading: p.heading });
      }
    });
    return out;
  }

  // ---- weather: cloud systems that live on the map (lon/lat), drift with the prevailing wind for their latitude band and wrap round
  // the world. Wind is sped up ~2000x so it reads as movement (real clouds would look frozen): trade winds blow west near the equator,
  // westerlies blow east in the mid-latitudes, polar easterlies blow west near the poles.
  function windAt(lat) {                                   // degrees of longitude per second
    var a = Math.abs(lat);
    if (a < 28) return -0.07;
    if (a < 60) return 0.1;
    return -0.04;
  }
  function seeded(seed) { var x = seed >>> 0; return function () { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; }
  // Cloud systems: where weather really bunches up (storm tracks, the tropics, monsoon belts). Each gets a few puffs for its shape.
  var CLOUD_BANDS = [[-55, -40], [-40, -25], [-15, 5], [5, 18], [35, 50], [50, 62], [-8, 12], [42, 58]];
  function makeClouds(n) {
    var rnd = seeded(20251225), out = [];
    for (var i = 0; i < n; i += 1) {
      var band = CLOUD_BANDS[i % CLOUD_BANDS.length], lat = band[0] + rnd() * (band[1] - band[0]);
      var w = 7 + rnd() * 9, h = w * (0.32 + rnd() * 0.18), puffs = [], np = 4 + Math.floor(rnd() * 3);
      for (var j = 0; j < np; j += 1) {
        var f = np === 1 ? 0.5 : j / (np - 1), bump = Math.sin(f * Math.PI);
        puffs.push([(f - 0.5) * w, -bump * h * 0.35 + (rnd() - 0.5) * h * 0.2, (w / np) * (0.75 + rnd() * 0.5) + bump * w * 0.08, h * (0.35 + bump * 0.35)]);
      }
      out.push({ id: "c" + i, lon0: -180 + rnd() * 360, lat: lat, w: w, h: h, puffs: puffs });
    }
    return out;
  }
  var CLOUDS = makeClouds(18);
  function wrapLon(lon) { return ((lon + 180) % 360 + 360) % 360 - 180; }
  // Where every cloud is now. moving=false (tablet, reduced motion) keeps them parked where they start.
  function cloudsAt(nowMs, n, moving) {
    return CLOUDS.slice(0, n).map(function (c) { return { id: c.id, lat: c.lat, lon: moving ? wrapLon(c.lon0 + windAt(c.lat) * nowMs / 1000) : c.lon0, w: c.w, h: c.h, puffs: c.puffs }; });
  }
  // Clouds thin out as you zoom in, so the city you are looking at never sits under a white blob.
  // Bubbly map: the land is light parchment now, so clouds are fewer (8 on the desk, 4 on the tablet) and fainter, and the player can switch them off (Settings, Display).
  var CLOUDS_KEY = "ma_clouds";
  function cloudsOn() { try { return global.localStorage.getItem(CLOUDS_KEY) !== "off"; } catch (e) { return true; } }
  function setClouds(on) { try { global.localStorage.setItem(CLOUDS_KEY, on ? "on" : "off"); } catch (e) {} return cloudsOn(); }
  function cloudOpacity(viewW) { var w = Number(viewW); if (w >= 420) return 0.08; if (w <= 60) return 0.03; return 0.03 + (w - 60) / 360 * 0.05; }

  // ---- airliners on long-haul routes (desk only, continent zoom and closer): a tiny plane and a short contrail
  var PLANE_MAX_VIEW_W = 260;
  var ROUTES = [[-73.8, 40.6, -0.5, 51.5], [-118.4, 33.9, 139.8, 35.6], [2.5, 49, 55.4, 25.3], [-43.2, -22.8, -3.6, 40.5], [151.2, -33.9, 103.9, 1.4],
    [-79.6, 43.7, -0.5, 51.5], [28.8, 41.3, 116.6, 40.1], [-99.1, 19.4, -73.8, 40.6], [18.6, -33.9, 55.4, 25.3], [-122.4, 37.6, -157.9, 21.3]];
  function planesVisible(viewW) { return Number(viewW) <= PLANE_MAX_VIEW_W; }
  function planesAt(nowMs) {
    return ROUTES.map(function (r, i) {
      var period = 300000 + (i % 4) * 60000, t = ((nowMs / period) + i * 0.29) % 1, back = Math.floor((nowMs / period) + i * 0.29) % 2 === 1;
      var a = back ? [r[2], r[3]] : [r[0], r[1]], b = back ? [r[0], r[1]] : [r[2], r[3]];
      var dx = b[0] - a[0]; if (dx > 180) dx -= 360; if (dx < -180) dx += 360;      // the short way round
      var arc = Math.sin(t * Math.PI) * Math.min(12, Math.abs(dx) * 0.12) * (a[1] + b[1] >= 0 ? 1 : -1);   // bow toward the pole, like real routes
      return { id: "p" + i, lon: wrapLon(a[0] + dx * t), lat: a[1] + (b[1] - a[1]) * t + arc, heading: Math.atan2(-((b[1] - a[1]) + Math.cos(t * Math.PI) * Math.PI * Math.min(12, Math.abs(dx) * 0.12) * (a[1] + b[1] >= 0 ? 1 : -1)), dx) * 180 / Math.PI };
    });
  }

  // ---- browser side
  function readOverride() {
    try { var q = (global.location && global.location.search || "").match(/[?&]mapfx=(\w+)/); if (q) return q[1]; } catch (e) {}
    try { return global.localStorage.getItem(KEY) || "auto"; } catch (e) { return "auto"; }
  }
  function reducedMotion() {
    var r = false;
    try { r = !!(global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {}
    try { if (global.localStorage.getItem("ma_recon_motion") === "off") r = true; } catch (e) {}
    return r;
  }
  function el(tag, cls, parent) { var n = document.createElement(tag); if (cls) n.className = cls; if (parent) parent.appendChild(n); return n; }
  function s(tag, attrs, parent) { var n = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (parent) parent.appendChild(n); return n; }

  // ---- Wave 22: subtle barrel "curved glass" lens (desk tier only). A cubic displacement map bends only the outer edge (about 6 px at the corners,
  // nothing in the middle), so every pin stays well inside its 44 px tap target. The tablet stays flat and sharp. ?lens=0 turns it off.
  var LENS_SCALE = 12;
  function lensMapUri() {
    var stops = function (ch) { var out = []; for (var i = 0; i <= 10; i += 1) { var t = i / 5 - 1, v = Math.round(128 + 127 * Math.pow(Math.abs(t), 3) * (t < 0 ? -1 : 1)); out.push('<stop offset="' + i * 10 + '%" stop-color="rgb(' + (ch === "r" ? v + ",0,0" : "0," + v + ",0") + ')"/>'); } return out.join(""); };
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><defs><linearGradient id="x" x1="0" x2="1" y1="0" y2="0">' + stops("r") + '</linearGradient><linearGradient id="y" x1="0" x2="0" y1="0" y2="1">' + stops("g") + '</linearGradient></defs><rect width="256" height="256" fill="#000"/><rect width="256" height="256" fill="url(#x)"/><rect width="256" height="256" fill="url(#y)" style="mix-blend-mode:screen"/></svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  function lensWanted() { try { return new global.URLSearchParams(global.location.search).get("lens") !== "0"; } catch (e) { return true; } }

  function attach(map, opts) {
    opts = opts || {};
    if (!map || !map.fx || !map.host) return null;
    var host = map.host, fx = map.fx, G = global.MapGeo, WF = global.WorldFactbook, CH = global.CityHero;
    var cur = null, overlay = null, boatNodes = {}, cloudNodes = {}, planeNodes = {}, raf = 0, lastTick = 0, artKey = "";

    function build() {
      var tier = tierFor(global.innerWidth, global.innerHeight, readOverride());
      var set = settingsFor(tier, reducedMotion());
      if (!cloudsOn()) { set.clouds = 0; set.cloudsMove = false; }
      cur = set;
      host.setAttribute("data-fx-tier", set.tier);
      host.classList.toggle("cm-fx-still", !set.cloudsMove);
      host.classList.toggle("cm-fx-reduced", reducedMotion());                 // OS setting or the in-game motion switch: wonder motion stops
      var msvg = host.querySelector("svg"), lensOn = !!(set.lens && lensWanted() && msvg), old = host.querySelector("svg.cm-lens-defs"); if (old) old.remove();
      if (lensOn) {
        var defs = s("svg", { "class": "cm-lens-defs", width: 0, height: 0, "aria-hidden": "true", focusable: "false" }, host);
        var flt = s("filter", { id: "cmLens", "color-interpolation-filters": "sRGB", x: 0, y: 0, width: 1, height: 1 }, s("defs", {}, defs));
        s("feImage", { href: lensMapUri(), x: 0, y: 0, width: "100%", height: "100%", preserveAspectRatio: "none", result: "m" }, flt);
        s("feDisplacementMap", { "in": "SourceGraphic", in2: "m", scale: LENS_SCALE, xChannelSelector: "R", yChannelSelector: "G" }, flt);
      }
      if (msvg) msvg.style.filter = lensOn ? "url(#cmLens)" : "";
      host.setAttribute("data-lens", lensOn ? "1" : "0");
      if (overlay) overlay.remove();
      overlay = el("div", "cm-fx", null);
      overlay.setAttribute("aria-hidden", "true");
      // clouds and planes live inside the map (fx.sky); the overlay is only the CRT glass
      if (set.crt) { el("div", "cm-crt-edge", overlay); el("div", "cm-crt-glass", overlay); }
      if (set.scanlines) el("div", "cm-scanlines", overlay);
      if (set.scanBar) el("div", "cm-scanbar", overlay);
      // overlay sits above the map picture but below the zoom buttons and the city card
      var zoom = host.querySelector(".cm-zoom");
      host.insertBefore(overlay, zoom || null);
      clearBoats(); clearSky(); artKey = ""; drawCityArt(); tick(true);
    }

    // ---- boats (map units, inside the SVG so they pan and zoom with the sea)
    function clearBoats() { Object.keys(boatNodes).forEach(function (id) { boatNodes[id].forEach(function (g) { g.remove(); }); }); boatNodes = {}; fx.sea.copies.forEach(function (c) { c.innerHTML = ""; }); }
    function drawBoats(now) {
      var v = map.view(), show = cur && cur.boats && boatsVisible(v.w);
      fx.sea.setAttribute("class", "cm-fx-sea" + (show ? "" : " off"));
      if (!show) return;
      var upx = fx.unitsPerPx(), sc = (upx * 1).toFixed(4);           // boat drawn ~1 css px per unit of its glyph
      boatsAt(now).forEach(function (b) {
        var xy = G.project(b.lon, b.lat), gs = boatNodes[b.id];
        if (!gs) {
          gs = boatNodes[b.id] = fx.sea.copies.map(function (copy) {
            var g = s("g", { "class": "cm-boat" }, copy), r = s("g", {}, g);
            s("path", { d: "M-16 0 L-4 -1.4 L-4 1.4 Z", "class": "cm-wake" }, r);
            s("path", { d: "M-5 -2.2 H4 L7 0 L4 2.2 H-5 Z", "class": "cm-hull" }, r);
            s("rect", { x: -2.5, y: -1.2, width: 3.5, height: 2.4, "class": "cm-cabin" }, r);
            return g;
          });
        }
        gs.forEach(function (g) {
          g.setAttribute("transform", "translate(" + xy[0].toFixed(2) + " " + xy[1].toFixed(2) + ") scale(" + sc + ")");
          g.firstChild.setAttribute("transform", "rotate(" + b.heading.toFixed(1) + ")");
        });
      });
    }

    // ---- clouds + planes (map units in fx.sky: they pan and zoom with the world)
    function ensureDefs() {
      var svg = map.svg || host.querySelector("svg"); if (!svg || svg.querySelector("#cmCloudFill")) return;
      var defs = svg.querySelector("defs") || s("defs", {}, null); if (!defs.parentNode) svg.insertBefore(defs, svg.firstChild);
      var g = s("radialGradient", { id: "cmCloudFill", cx: "50%", cy: "50%", r: "50%" }, defs);
      s("stop", { offset: "0%", "stop-color": "#CBD5E1", "stop-opacity": "1" }, g); s("stop", { offset: "70%", "stop-color": "#CBD5E1", "stop-opacity": "1" }, g); s("stop", { offset: "100%", "stop-color": "#CBD5E1", "stop-opacity": "0" }, g);
    }
    function clearSky() { cloudNodes = {}; planeNodes = {}; fx.sky.copies.forEach(function (c) { c.innerHTML = ""; }); }
    function drawSky(now) {
      if (!cur) return;
      var v = map.view(), op = cloudOpacity(v.w).toFixed(3);
      fx.sky.setAttribute("style", "--cloud-op:" + op);
      cloudsAt(now, cur.clouds, cur.cloudsMove).forEach(function (c) {
        var xy = G.project(c.lon, c.lat), gs = cloudNodes[c.id];
        if (!gs) {
          var sx = G.project(c.w, 0)[0] - G.project(0, 0)[0], u = sx / c.w;            // degrees -> map units
          gs = cloudNodes[c.id] = fx.sky.copies.map(function (copy) {
            // abstract: one flat, soft-edged shape per weather system (no shading, no highlights), like a blob on a weather radar
            var g = s("g", { "class": "cm-cloud" }, copy);
            c.puffs.forEach(function (p) { s("ellipse", { cx: (p[0] * u).toFixed(2), cy: (p[1] * u).toFixed(2), rx: (p[2] * u * 1.1).toFixed(2), ry: (p[3] * u * 0.85).toFixed(2), fill: "url(#cmCloudFill)" }, g); });
            return g;
          });
        }
        gs.forEach(function (g) { g.setAttribute("transform", "translate(" + xy[0].toFixed(2) + " " + xy[1].toFixed(2) + ")"); });
      });
      var showP = cur.planes && planesVisible(v.w), upx = fx.unitsPerPx();
      Object.keys(planeNodes).forEach(function (id) { planeNodes[id].forEach(function (g) { g.style.display = showP ? "" : "none"; }); });
      if (!showP) return;
      planesAt(now).forEach(function (p) {
        var xy = G.project(p.lon, p.lat), gs = planeNodes[p.id];
        if (!gs) gs = planeNodes[p.id] = fx.sky.copies.map(function (copy) {
          var g = s("g", { "class": "cm-plane" }, copy), r = s("g", {}, g);
          s("path", { d: "M-34 0 L-6 -0.7 L-6 0.7 Z", "class": "cm-contrail" }, r);
          s("path", { d: "M6 0 L-5 -1 L-6 0 L-5 1 Z M1 0 L-2 -5 L-3.5 -5 L-2 0 L-3.5 5 L-2 5 Z M-4.5 0 L-6 -2.2 L-6.8 -2.2 L-6 0 L-6.8 2.2 L-6 2.2 Z", "class": "cm-jet" }, r);
          return g;
        });
        gs.forEach(function (g) { g.style.display = ""; g.setAttribute("transform", "translate(" + xy[0].toFixed(2) + " " + xy[1].toFixed(2) + ") scale(" + (upx * 1.1).toFixed(4) + ")"); g.firstChild.setAttribute("transform", "rotate(" + p.heading.toFixed(1) + ")"); });
      });
    }

    // ---- city clusters over the map (Wave 32): the isometric skyline from IsoLive, with the hero landmarks at their real places.
    // Falls back to the flat Wave 22 badge for any city IsoLive cannot draw (data still loading, or not available). Never tappable.
    var IL = global.IsoLive, WN = global.Wonders, spriteTick = 0, hereKey = "";
    function badge(id, p, xy, upx, px, sel, route) {
      var d = CH.landmarkPath(CH.landmarkFor(p)); if (!d) return;
      var sc = (upx * px / (BADGE_R * 2)).toFixed(4), lift = (upx * (px / 2 + 22)).toFixed(3), blds = badgeBuildings(id, cur.tier, sizeTier(p));   // sit above the pin and its label
      fx.city.copies.forEach(function (copy) {
        var g = s("g", { "class": "cm-lm" + (id === sel ? " sel" : route.indexOf(id) !== -1 ? " route" : ""), transform: "translate(" + xy[0].toFixed(2) + " " + (xy[1] - lift).toFixed(2) + ") scale(" + sc + ")" }, copy);
        blds.forEach(function (b) { s("rect", { x: b.x, y: b.top, width: b.w, height: b.bottom - b.top, rx: 1, "class": "cm-lm-bld" }, g); });
        var hg = s("g", { transform: "translate(0 12) scale(.6)" }, g);       // hero landmark: standing in front, taller than every building
        s("path", { d: d, "class": "cm-lm-shape" }, hg);
        s("path", { d: "M-26 0 H26", "class": "cm-lm-ground" }, hg);
        s("path", { d: "M-24 " + GROUND + " H24", "class": "cm-lm-ground" }, g);
      });
    }
    // Share of the cluster's footprint that is land, and the best bounded shift (at most 60% of its half-width) when much of it would sit in the sea.
    function landShare(x, y, hw, h) {
      var G2 = global.MapGeo; if (!G2 || !G2.isLand) return 1;
      var pts = [[0, 0], [-0.8, -0.1], [0.8, -0.1], [-0.4, -0.45], [0.4, -0.45], [0, -0.8]], n = 0;
      pts.forEach(function (p) { var u = G2.unproject(x + p[0] * hw, y + p[1] * h * 0.5); if (G2.isLand(u.lon, u.lat)) n += 1; });
      return n / pts.length;
    }
    function landNudge(xy, hw, h, upx) {
      var base = landShare(xy[0], xy[1], hw, h); if (base >= 0.67 || hw <= 0) return [0, 0];
      var best = [0, 0], bs = base, step = hw * 0.6;
      [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]].forEach(function (d) {
        for (var f = 0.5; f <= 1.001; f += 0.5) { var dx = d[0] * step * f, dy = d[1] * step * f * 0.6, sh = landShare(xy[0] + dx, xy[1] + dy, hw, h); if (sh > bs + 0.01) { bs = sh; best = [dx, dy]; } }
      });
      return best;
    }
    // One isometric cluster at map point xy. Drawn once, then repeated by reference in the other two world copies. Returns false if it could not be drawn.
    var artBoxes = [];                                  // Wave 38: where city art and wonders are drawn (map units), so labels can keep clear of them
    var hitList = [], lastIds = "", lastStep = 0, fadeFromStep = 0, fadeStamp = 0;
    // Wave 36: the nudge that slides coastal art onto land is worked out ONCE per place, at one fixed reference scale, and kept: art never re-clamps as the zoom changes.
    var REF_UPX = 0.06, nudges = {};
    function fixedNudge(gid, xy) {
      var key = gid + "|" + cur.tier; if (nudges[key]) return nudges[key];
      var k0 = IL.unitScale(cur.tier, 130); return (nudges[key] = landNudge(xy, 100 * k0 * REF_UPX, 110 * k0 * REF_UPX, REF_UPX));
    }
    // Wave 37: is an engine-space point of this city's art on land? Worked out at the same fixed reference scale as the nudge (so layouts never change with zoom) and remembered.
    var landMemo = {};
    function landFor(gid, xy) {
      var nd = fixedNudge(gid, xy), k0 = IL.unitScale(cur.tier, 130), sc = REF_UPX * k0, tx = xy[0] + nd[0], ty = xy[1] + nd[1], G2 = global.MapGeo, key = gid + "|" + cur.tier, memo = landMemo[key] || (landMemo[key] = {});
      if (!G2 || !G2.isLand) return null;
      return function (sx, sy) {
        var mk = Math.round(sx / 3) + "," + Math.round(sy / 3); if (mk in memo) return memo[mk];
        var u = G2.unproject(tx + sx * sc, ty + (sy - IL.LIFT) * sc); return (memo[mk] = !!G2.isLand(u.lon, u.lat));
      };
    }
    function cluster(gid, scn, xy, upx, cls, vw, fadeFrom, age) {
      var first = null, k = 1;
      var ok = fx.city.copies.every(function (copy, ci) {
        if (ci === 0) {
          var g = s("g", { id: gid, "class": "cm-lm cm-iso" + cls }, copy), res = IL.paint(g, scn, s, fadeFrom, age); if (!res) { g.remove(); return false; }
          k = IL.unitScale(cur.tier, vw); first = g;
          var nd = fixedNudge(gid, xy);                                              // coastal city: slide the art onto the land side (bounded), never out to sea, never re-clamped by zoom
          var tx = xy[0] + nd[0], ty = xy[1] + nd[1], sc2 = upx * k;                 // the city's ground origin sits on its place; the art is lifted inside the group by a fixed amount
          g.setAttribute("transform", "translate(" + tx.toFixed(2) + " " + ty.toFixed(2) + ") scale(" + sc2.toFixed(5) + ")");
          try { var bb = g.getBBox(); if (bb && bb.width) artBoxes.push({ id: gid, x0: tx + bb.x * sc2, y0: ty + bb.y * sc2, x1: tx + (bb.x + bb.width) * sc2, y1: ty + (bb.y + bb.height) * sc2 }); } catch (e) { /* no box, no label rule: the map never stops for art */ }
          (res.hits || []).forEach(function (h) { hitList.push({ id: h.id, x0: tx + h.x * sc2, y0: ty + h.y * sc2, x1: tx + (h.x + h.w) * sc2, y1: ty + (h.y + h.h) * sc2 }); });
        } else s("use", { href: "#" + gid, "class": "cm-lm cm-iso" + cls }, copy);
        return true;
      });
      return ok;
    }
    function inView(xy, v, margin) { return fx.offsets.some(function (o) { var x = xy[0] + o; return x >= v.x - margin && x <= v.x + v.w + margin; }) && xy[1] >= v.y - margin && xy[1] <= v.y + v.h + margin; }
    // ---- Wave 40: landmarks, monuments and natural wonders are shelved (LANDMARKS_ON, or ?landmarks=1 to bring the old path back for the lab). What stays is the city's own buildings:
    // laid out ONCE per city from fixed anchors (a pure function of the city id, at the top detail step), drawn at ONE fixed scale in map units, and shown only at max zoom.
    // Zooming never re-lays-out, re-scales or re-draws them; it only shows or hides the layer. No monument sprite or wonder file is loaded in this mode.
    var LANDMARKS_ON = (function () { try { return new URLSearchParams(global.location.search).get("landmarks") === "1"; } catch (e) { return false; } })();
    var BLD_VIEW_W = 30, BLD_REF_W = 24, BLD_CAP = 16, BLD_KEEP = 48, BLD_PER_CALL = 4;     // shown at or below 30 map units across (the map stops at 22)
    var bld = { groups: {}, proj: null, sc: 0, pxw: 0, shown: false, key: "", builds: 0 };
    function bldRows() { if (!bld.proj) bld.proj = IL.rows().map(function (r) { return { id: r.id, xy: G.project(r.lo, r.la) }; }); return bld.proj; }
    function bldSetShown(on) { if (bld.shown === on) return; bld.shown = on; fx.city.copies.forEach(function (c) { c.classList.add("cm-bld-layer"); c.classList.toggle("cm-bld-off", !on); }); if (!on) { bld.key = ""; if (fx.setArtBoxes) fx.setArtBoxes([]); } }
    // the one scale: what the old per-zoom art measured at 24 units across on THIS screen (so buildings are the size they always were at max zoom); only a window resize refreshes it
    function bldScale(v) { var pxw = v.w / fx.unitsPerPx(); if (!bld.sc || Math.abs(pxw - bld.pxw) / bld.pxw > 0.05) { bld.pxw = pxw; bld.sc = (BLD_REF_W / pxw) * IL.unitScale(cur.tier, BLD_REF_W); return true; } return false; }
    function bldPlace(gr) { var sc = bld.sc; gr.g.setAttribute("transform", "translate(" + (gr.xy[0] + gr.nd[0]).toFixed(3) + " " + (gr.xy[1] + gr.nd[1]).toFixed(3) + ") scale(" + sc.toFixed(6) + ")"); }
    function bldBuild(row) {
      var xy = row.xy, sc = bld.sc, G2 = global.MapGeo, nd = landNudge(xy, 100 * sc, 110 * sc, sc), tx = xy[0] + nd[0], ty = xy[1] + nd[1], memo = {};
      var land = G2 && G2.isLand ? function (sx, sy) { var mk = Math.round(sx / 3) + "," + Math.round(sy / 3); if (mk in memo) return memo[mk]; var u = G2.unproject(tx + sx * sc, ty + (sy - IL.LIFT) * sc); return (memo[mk] = !!G2.isLand(u.lon, u.lat)); } : null;
      var scn = IL.buildings({ cityId: row.id, narrow: cur.tier !== "desk", land: land }); if (!scn) return null;
      var gid = "cm-bld-" + row.id, g = s("g", { id: gid, "class": "cm-lm cm-iso" }, fx.city.copies[0]), res = IL.paint(g, scn, s, 0, 0); if (!res) { g.remove(); return null; }
      var gr = { id: row.id, gid: gid, g: g, xy: xy, nd: nd, uses: [], box: null }; bldPlace(gr);
      fx.city.copies.forEach(function (copy, ci) { if (ci) gr.uses.push(s("use", { href: "#" + gid, "class": "cm-lm cm-iso" }, copy)); });
      if (res.box) gr.box = { x: res.box.x0, y: res.box.y0, w: res.box.x1 - res.box.x0, h: res.box.y1 - res.box.y0 };          // from the scene itself: asking the DOM for a box would force a layout per city
      bld.builds += 1; return (bld.groups[row.id] = gr);
    }
    function bldDrop(id) { var gr = bld.groups[id]; if (!gr) return; gr.g.remove(); gr.uses.forEach(function (u) { u.remove(); }); delete bld.groups[id]; }
    function drawBuildings() {
      if (!cur || !IL || cur.cityArt === "none" || !IL.ready() || !G) { bldSetShown(false); return; }
      var v = map.view(); if (v.w > BLD_VIEW_W) { bldSetShown(false); return; }
      if (bldScale(v)) Object.keys(bld.groups).forEach(function (id) { bldPlace(bld.groups[id]); bld.key = ""; });
      var cx = v.x + v.w / 2, cy = v.y + v.h / 2, vis = bldRows().filter(function (r) { return inView(r.xy, v, v.w * 0.12); })
        .map(function (r) { return { r: r, d: Math.hypot(r.xy[0] - cx, r.xy[1] - cy) }; }).sort(function (a, b) { return a.d - b.d || (a.r.id < b.r.id ? -1 : 1); }).slice(0, cur.tier === "desk" ? BLD_CAP : Math.ceil(BLD_CAP / 2)).map(function (e) { return e.r; });
      var made = 0; vis.forEach(function (r) { var gr = bld.groups[r.id]; if (gr && gr.g.parentNode !== fx.city.copies[0]) { delete bld.groups[r.id]; gr = null; } if (!gr && made < BLD_PER_CALL) { if (bldBuild(r)) made += 1; } });
      var ids = Object.keys(bld.groups); if (ids.length > BLD_KEEP) { var inV = {}; vis.forEach(function (r) { inV[r.id] = 1; }); ids.filter(function (id) { return !inV[id]; }).sort(function (a, b) { var A = bld.groups[a].xy, B = bld.groups[b].xy; return Math.hypot(B[0] - cx, B[1] - cy) - Math.hypot(A[0] - cx, A[1] - cy); }).slice(0, ids.length - BLD_KEEP).forEach(bldDrop); }
      bldSetShown(true);
      var key = vis.map(function (r) { return r.id + (bld.groups[r.id] ? "+" : "-"); }).join(",") + "|" + bld.sc.toFixed(5); if (key === bld.key) return; bld.key = key;
      var boxes = []; vis.forEach(function (r) { var gr = bld.groups[r.id]; if (gr && gr.box) { var sc = bld.sc, tx = gr.xy[0] + gr.nd[0], ty = gr.xy[1] + gr.nd[1]; boxes.push({ id: gr.gid, x0: tx + gr.box.x * sc, y0: ty + gr.box.y * sc, x1: tx + (gr.box.x + gr.box.w) * sc, y1: ty + (gr.box.y + gr.box.h) * sc }); } });
      artBoxes = boxes; hitList = []; if (fx.setArtBoxes) fx.setArtBoxes(boxes.slice());
    }
    fx.bldStats = function () { return { on: LANDMARKS_ON, shown: bld.shown, groups: Object.keys(bld.groups).length, builds: bld.builds, scale: bld.sc }; };
    function drawCityArt() {
      if (!LANDMARKS_ON) { drawBuildings(); return; }
      if (!cur || !CH || !CH.landmarkPath || !WF) return;
      var route = fx.routeIds(), sel = fx.selectedPlace(), v = map.view(), iso = !!(IL && IL.ready());
      var flagSet = iso ? IL.flagCities() : {}, flagIds = iso && v.w <= CITY_ART_FLAG_VIEW_W ? fx.pinIds().filter(function (id) { var fp = WF.findPlace(id), fc = fp && IL.cityIdFor(fp, IL.rows(), IL.data()); return fc && flagSet[fc]; }) : [];
      var ids = cityArtIds(cur.cityArt, v.w, sel, fx.pinIds(), cur.tier === "desk" ? 24 : 4, route, flagIds);
      // Wave 37: a flagship city that is not a pin (Rome's Colosseum, Paris's Eiffel Tower ...) still shows its hero landmark from continent zoom on the desk; nearest the middle of the view first, at most 6.
      if (iso && cur.cityArt === "zoom" && cur.tier === "desk" && v.w <= CITY_ART_FLAG_VIEW_W) {
        var haveC = {}; ids.forEach(function (i) { var hp = WF.findPlace(i), hc = hp && IL.cityIdFor(hp, IL.rows(), IL.data()); if (hc) haveC[hc] = 1; });
        var vcx = v.x + v.w / 2, vcy = v.y + v.h / 2;
        IL.rows().filter(function (r) { return flagSet[r.id] && !haveC[r.id] && inView(G.project(r.lo, r.la), v, v.w * 0.05) && WF.findPlace(r.id); })
          .map(function (r) { var q = G.project(r.lo, r.la); return { id: r.id, d: Math.hypot(q[0] - vcx, q[1] - vcy) }; }).sort(function (x, y) { return x.d - y.d || (x.id < y.id ? -1 : 1); })
          .slice(0, Math.min(6, Math.max(0, 24 - ids.length))).forEach(function (r) { ids.push(r.id); });
      }
      var upx = fx.unitsPerPx(), solos = [];
      if (iso && cur.cityArt !== "none" && v.w <= (cur.tier === "desk" ? CITY_ART_ALL_VIEW_W : 90)) {
        solos = IL.standalones().filter(function (a) { return inView(G.project(a.lon, a.lat), v, v.w * 0.1); }).slice(0, cur.tier === "desk" ? 8 : 2);
      }
      var wons = iso && WN && WN.ready() && cur.cityArt !== "none" && v.w <= (cur.tier === "desk" ? CITY_ART_ALL_VIEW_W : 90) ? wonderList(v, cur.tier === "desk" ? 6 : 2) : [];
      var key = wons.map(function (w) { return w.id; }).join(",") + "|" + ids.join(",") + "|" + (sel || "") + "|" + route.join(",") + "|" + upx.toFixed(4) + "|" + cur.tier + "|" + (iso ? "iso" + IL.zoomStep(v.w) + "|" + solos.map(function (a) { return a.id; }).join(",") + "|" + spriteTick : "flat");
      if (key === artKey) return; artKey = key;
      var stepNow = iso ? IL.zoomStep(v.w) : 0;
      fx.city.copies.forEach(function (c) { c.innerHTML = ""; }); hitList = []; artBoxes = [];
      var idsNow = ids.join(",") + "|" + solos.map(function (a) { return a.id; }).join(","); var citiesChanged = idsNow !== lastIds; fxRoot().setAttribute("data-fade", citiesChanged ? "1" : "0"); lastIds = idsNow;
      if (citiesChanged) fadeFromStep = 0; else if (stepNow > lastStep && lastStep > 0) { fadeFromStep = lastStep; fadeStamp = Date.now(); }   // zooming in: only the slots that just unlocked fade in
      lastStep = stepNow; var age = (Date.now() - fadeStamp) / 1000, fadeFrom = fadeFromStep && age < 0.45 ? fadeFromStep : 0;   // art fades in only when the set of cities changes, not on every zoom tick
      wons.forEach(function (w) { wonder(w, upx, v.w); });
      var px = cur.tier === "desk" ? 56 : 60;                          // on-screen diameter of a flat badge, in css px (bigger on the tablet for small fingers and eyes)
      ids.forEach(function (id) {
        var p = WF.findPlace(id); if (!p) return;
        var xy = G.project(p.lon, p.lat), cls = id === sel ? " sel" : route.indexOf(id) !== -1 ? " route" : "", cid = iso ? IL.cityIdFor(p, IL.rows(), IL.data()) : null;
        var scn = cid && IL.scene({ cityId: cid, zoom: IL.zoomStep(v.w), narrow: cur.tier !== "desk", land: landFor("cm-iso-" + id, xy) });
        if (!scn || !cluster("cm-iso-" + id, scn, xy, upx, cls, v.w, fadeFrom, age)) { fx.city.copies.forEach(function (c) { var bad = c.querySelector("#cm-iso-" + id); if (bad) bad.remove(); }); badge(id, p, xy, upx, px, sel, route); }
      });
      solos.forEach(function (a) {
        var scn = IL.scene({ solo: a.id, zoom: Math.max(3, IL.zoomStep(v.w)) }); if (scn) cluster("cm-iso-" + a.id.replace(/[^A-Za-z0-9_-]/g, "_"), scn, G.project(a.lon, a.lat), upx, "", v.w, 0, 0);
      });
      if (fx.setArtBoxes) fx.setArtBoxes(artBoxes.slice());
    }
    // ---- natural wonders (Wave 35): drawn first, so city art always sits on top; the same world scale as every landmark, times a small landform factor
    function wonderList(v, cap) {
      var cx = v.x + v.w / 2, cy = v.y + v.h / 2;
      return WN.list().filter(function (w) { return inView(G.project(w.lon, w.lat), v, v.w * 0.1); }).map(function (w) { var p = G.project(w.lon, w.lat); w.d = Math.hypot(p[0] - cx, p[1] - cy); return w; })
        .sort(function (a, b) { return a.d - b.d; }).slice(0, cap);
    }
    // Wave 36: where a wonder stands is worked out once (at the fixed reference scale, against every city pin and standalone site, not just the ones in view) and kept.
    var wonderSpots = {}, allAnchors = null;
    function wonderSpot(w) {
      var key = w.id + "|" + cur.tier; if (wonderSpots[key]) return wonderSpots[key];
      var rows = (global.MapCities && global.MapCities.rows()) || []; if (!rows.length) return null;
      if (!allAnchors) allAnchors = rows.map(function (r) { return G.project(r.lo, r.la); }).concat(IL.standalones().map(function (a) { return G.project(a.lon, a.lat); }));
      var u0 = IL.unitScale(cur.tier, 130), sc0 = REF_UPX * u0 * WN.SCALE, hw = w.w / 2 * sc0, h = w.h * sc0, xy = G.project(w.lon, w.lat);
      var sep = hw + 45 * u0 * REF_UPX, mv = WN.separate(xy, allAnchors, sep);                              // too close to a pin or city art: moved to one side (a little toward the back), by at most sep
      if (mv.moved && w.setting !== "m") { var other = WN.separate(xy, allAnchors, sep, true); if (landShare(other.x, other.y, hw, h) > landShare(mv.x, mv.y, hw, h) + 0.15) mv = other; }   // the side with more land under it
      var x = mv.x, y = mv.y;
      if (mv.moved && w.setting !== "m") { var nd = landNudge([x, y], hw, h, REF_UPX); x += nd[0]; y += nd[1]; }          // a moved wonder never ends up out at sea
      return (wonderSpots[key] = { x: x, y: y });
    }
    function wonder(w, upx, vw) {
      var sc2 = upx * IL.unitScale(cur.tier, vw) * WN.SCALE, spot = wonderSpot(w); if (!spot) return;
      var x = spot.x, y = spot.y;
      var gid = "cm-wn-" + w.id, first = null;
      fx.city.copies.forEach(function (copy, ci) {
        if (ci === 0) {
          var g = s("g", { id: gid, "class": "cm-lm cm-wonder" }, copy), res = WN.paint(g, w, s);
          if (!res || res.missing) { g.remove(); return; }
          g.setAttribute("transform", "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ") scale(" + sc2.toFixed(5) + ")");
          var ix = w.w * 0.18, ty = y - w.ay * sc2;                                                                      // the tap area is the landform itself, not the faint apron around it
          artBoxes.push({ id: gid, x0: x - w.ax * sc2, x1: x + (w.w - w.ax) * sc2, y0: ty + w.h * 0.1 * sc2, y1: ty + w.h * 0.88 * sc2 });
          hitList.push({ id: WN.tapId(w.id), x0: x - (w.ax - ix) * sc2, x1: x + (w.w - w.ax - ix) * sc2, y0: ty + w.h * 0.1 * sc2, y1: ty + w.h * 0.88 * sc2 });
          first = g;
        } else if (first) s("use", { href: "#" + gid, "class": "cm-lm cm-wonder" }, copy);
      });
    }
    function fxRoot() { return fx.city.copies[0].parentNode; }
    // Landmark taps. The art never takes a tap itself (pointer-events none); the map asks us where a tap landed. Pins and labels are checked first by the map.
    // Only past a clear zoom-in (desk: view <= 130 units across, tablet: <= 90) so the world overview stays calm.
    function tapWidth() { return cur && cur.tier === "desk" ? CITY_ART_ALL_VIEW_W : 90; }
    function landmarkAt(x, y) {
      var best = null, bd = 1e9; for (var i = hitList.length - 1; i >= 0; i -= 1) { var h = hitList[i];
        [-720, 0, 720].forEach(function (o) { var px = x + o; if (px >= h.x0 && px <= h.x1 && y >= h.y0 && y <= h.y1) { var d = Math.hypot(px - (h.x0 + h.x1) / 2, y - (h.y0 + h.y1) / 2); if (d < bd) { bd = d; best = h.id; } } }); }
      return best;
    }
    fx.landmarkAt = landmarkAt; fx.landmarkTapWidth = tapWidth; fx.hits = function () { return hitList.slice(); };
    fx.setTapHook(function (e) {
      if (!fx.onLandmark || fx.viewW() > tapWidth()) return false; var p = fx.mapPoint(e); if (!p) return false;
      var id = landmarkAt(p.x, p.y); if (!id) return false; fx.onLandmark(id, e); return true;
    });
    // Hover (zoomed in, mouse or pen): the name of the landmark under the pointer, nothing else. Pins and labels above always win.
    fx.setHoverHook(function (e) {
      if (!fx.onHover) return;
      if (!e || fx.viewW() > tapWidth() || (e.target && e.target.closest && e.target.closest(".cm-city, .cm-pin, .cm-clbl"))) { fx.onHover(null); return; }
      var p = fx.mapPoint(e), id = p ? landmarkAt(p.x, p.y) : null; fx.onHover(id, e);
    });
    if (IL) {
      if (LANDMARKS_ON) IL.onSprite(function () { spriteTick += 1; artKey = ""; drawCityArt(); });
      var loadIso = function () { IL.load(global.MapCities && global.MapCities.rows()).then(function (ok) { if (ok) { artKey = ""; drawCityArt(); } }); };
      loadIso(); if (global.MapCities && !global.MapCities.rows().length) setTimeout(loadIso, 1500);
    }
    if (WN && LANDMARKS_ON) WN.load().then(function (ok) { if (ok) { artKey = ""; drawCityArt(); } });

    // Only the desk tier animates boats; ~12 fps is plenty for ships and keeps a laptop cool. Paused when the tab is hidden.
    function tick(force) {
      var now = Date.now();
      if (force || now - lastTick > 80) { lastTick = now; drawBoats(now); drawSky(now); }
      if (raf || !cur || !(cur.boats || cur.cloudsMove || cur.planes)) return;
      raf = (global.requestAnimationFrame || function (f) { return setTimeout(f, 80); })(function () { raf = 0; if (!document.hidden) tick(false); else setTimeout(function () { tick(false); }, 1000); });
    }

    fx.listen(function (kind) { if (kind === "view") { drawBoats(Date.now()); drawSky(Date.now()); } drawCityArt(); });
    ensureDefs();
    var rt = 0;
    global.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(build, 200); });
    try { var mq = global.matchMedia("(prefers-reduced-motion: reduce)"); (mq.addEventListener ? mq.addEventListener.bind(mq, "change") : mq.addListener.bind(mq))(build); } catch (e) {}
    build();
    return {
      settings: function () { return Object.assign({}, cur); },
      boatCount: function () { return Object.keys(boatNodes).length; },
      rebuild: build,
      setOverride: function (v) { try { global.localStorage.setItem(KEY, v || "auto"); } catch (e) {} build(); }
    };
  }

  global.MapFx = {
    KEY: KEY, LANES: LANES, BOAT_MAX_VIEW_W: BOAT_MAX_VIEW_W, CITY_ART_MAX_VIEW_W: CITY_ART_MAX_VIEW_W, CITY_ART_FLAG_VIEW_W: CITY_ART_FLAG_VIEW_W,
    badgeBuildings: badgeBuildings, sizeTier: sizeTier, BADGE_R: BADGE_R,
    tierFor: tierFor, settingsFor: settingsFor, boatsVisible: boatsVisible, cityArtVisible: cityArtVisible, cityArtIds: cityArtIds,
    lanePoint: lanePoint, isWater: isWater, boatsAt: boatsAt, attach: attach,
    landmarksOn: function () { try { return new URLSearchParams(global.location.search).get("landmarks") === "1"; } catch (e) { return false; } }, cloudsOn: cloudsOn, setClouds: setClouds, CLOUDS: CLOUDS, windAt: windAt, cloudsAt: cloudsAt, cloudOpacity: cloudOpacity, wrapLon: wrapLon,
    ROUTES: ROUTES, PLANE_MAX_VIEW_W: PLANE_MAX_VIEW_W, planesVisible: planesVisible, planesAt: planesAt
  };
})(typeof window !== "undefined" ? window : globalThis);
