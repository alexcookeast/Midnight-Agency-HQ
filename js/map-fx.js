/* Midnight Agency - Map FX (Wave 20): tactical CRT overlay, ambient map life and exaggerated city landmarks on the Command Desk map.
 * One engine, two looks, picked by screen size (the "tier"):
 *   tablet (Fire, 1024x600 and smaller) - streamlined: no CRT, no scan bar, two faint still clouds, no boats,
 *                                          landmark silhouettes only on the tapped city and the active case's route (max 4, zoomed in).
 *   desk   (1280x800 and bigger)        - full tactical desk: curved-glass vignette + soft edge blur, faint scanlines and a slow
 *                                          scan bar, drifting clouds, boats on real sea lanes when zoomed in, landmark silhouettes on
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
    if (tier === "off") return { tier: "off", crt: false, scanlines: false, scanBar: false, clouds: 0, cloudsMove: false, boats: false, cityArt: "none" };
    if (tier === "desk") return { tier: "desk", crt: true, scanlines: true, scanBar: !still, clouds: 5, cloudsMove: !still, boats: !still, cityArt: "zoom" };
    return { tier: "tablet", crt: false, scanlines: false, scanBar: false, clouds: 2, cloudsMove: false, boats: false, cityArt: "active" };
  }

  // ---- zoom gates (pure). viewW = map units across the screen (720 = whole world, 260 = a continent, 130 = a region).
  var BOAT_MAX_VIEW_W = 140;      // boats only at regional zoom or closer: never at world or continent zoom
  var CITY_ART_MAX_VIEW_W = 260;  // landmark silhouettes from continent zoom inwards
  function boatsVisible(viewW) { return Number(viewW) <= BOAT_MAX_VIEW_W; }
  function cityArtVisible(viewW) { return Number(viewW) <= CITY_ART_MAX_VIEW_W; }

  // Which cities get a landmark silhouette, most important first: the tapped city, then the active case's route, then (desk only) every
  // case pin. mode "zoom" = all three (desk); "active" = tapped + route (tablet). Capped so a view never turns into a pile of towers.
  function cityArtIds(mode, viewW, selected, pinIds, cap, routeIds) {
    if (mode === "none" || !cityArtVisible(viewW)) return [];
    var out = [];
    function add(id) { if (id && out.indexOf(id) === -1) out.push(id); }
    add(selected);
    (routeIds || []).forEach(add);
    if (mode === "zoom") (pinIds || []).forEach(add);
    return out.slice(0, cap || 24);
  }

  // ---- sea lanes: [lon, lat] points, all well offshore (tests/wave20.test.js checks every step against data/geo/land.json).
  // Lanes never cross the antimeridian; the Pacific is two lanes that meet at the date line.
  var LANES = [
    { id: "n-atlantic", pts: [[-69, 40.2], [-60, 41.5], [-50, 43], [-40, 45], [-30, 46.5], [-20, 47.5], [-11, 48]] },
    { id: "us-east", pts: [[-79.2, 28.5], [-78.5, 31], [-76, 33.6], [-74.2, 36.5], [-73.6, 38.8], [-71, 40]] },
    { id: "us-west", pts: [[-126, 47.5], [-126, 44], [-125.5, 41], [-124, 37.5], [-121.5, 34], [-119.5, 32.5]] },
    { id: "caribbean", pts: [[-60, 14.2], [-66, 14.5], [-72, 14.5], [-78, 14], [-82, 13.5]] },
    { id: "gulf", pts: [[-85, 25.5], [-88, 26], [-91, 26.3], [-94, 26.6]] },
    { id: "mediterranean", pts: [[-1, 36.5], [2, 37.4], [6, 37.9], [9.5, 38.2], [11.6, 38], [12.1, 36.7], [14.5, 35.7], [18, 34.6], [22, 34.2], [26, 34], [30, 33.4]] },
    { id: "w-africa", pts: [[-18.8, 12], [-19.5, 17], [-19.8, 22], [-19.6, 27], [-14.8, 31.8], [-12, 35]] },
    { id: "s-atlantic", pts: [[-37, -24], [-28, -27], [-18, -30], [-8, -32.5], [2, -35], [12, -37], [20, -38.5], [28, -36.5], [36, -33]] },
    { id: "brazil", pts: [[-41.5, -25.5], [-38.5, -19], [-36.5, -13], [-34.2, -9.5], [-33.2, -6.5]] },
    { id: "indian", pts: [[50, 12.6], [56, 13], [62, 11.5], [68, 9], [74, 6.5], [79, 4.5], [86, 5], [92, 5.6]] },
    { id: "arabian", pts: [[59.5, 21], [63, 20.3], [66.5, 19.2], [70, 17.5]] },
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

  function attach(map, opts) {
    opts = opts || {};
    if (!map || !map.fx || !map.host) return null;
    var host = map.host, fx = map.fx, G = global.MapGeo, WF = global.WorldFactbook, CH = global.CityHero;
    var cur = null, overlay = null, boatNodes = {}, raf = 0, lastTick = 0, artKey = "";

    function build() {
      var tier = tierFor(global.innerWidth, global.innerHeight, readOverride());
      var set = settingsFor(tier, reducedMotion());
      cur = set;
      host.setAttribute("data-fx-tier", set.tier);
      host.classList.toggle("cm-fx-still", !set.cloudsMove);
      if (overlay) overlay.remove();
      overlay = el("div", "cm-fx", null);
      overlay.setAttribute("aria-hidden", "true");
      // clouds first (under the glass), then the CRT glass on top
      var sky = el("div", "cm-fx-sky", overlay);
      for (var i = 0; i < set.clouds; i += 1) {
        var c = el("div", "cm-cloud" + (set.cloudsMove ? " drift" : ""), sky);
        c.style.top = (8 + ((i * 37) % 70)) + "%";
        c.style.left = set.cloudsMove ? "0" : (10 + i * 55) + "%";
        c.style.opacity = (0.08 + ((i * 0.03) % 0.08)).toFixed(2);       // 0.08 - 0.16
        c.style.setProperty("--cw", (140 + (i * 53) % 120) + "px");
        if (set.cloudsMove) { c.style.animationDuration = (140 + i * 37) + "s"; c.style.animationDelay = (-i * 41) + "s"; }
      }
      if (set.crt) { el("div", "cm-crt-edge", overlay); el("div", "cm-crt-glass", overlay); }
      if (set.scanlines) el("div", "cm-scanlines", overlay);
      if (set.scanBar) el("div", "cm-scanbar", overlay);
      // overlay sits above the map picture but below the zoom buttons and the city card
      var zoom = host.querySelector(".cm-zoom");
      host.insertBefore(overlay, zoom || null);
      clearBoats(); artKey = ""; drawCityArt(); tick(true);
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

    // ---- exaggerated landmark silhouettes over cities (CityHero shapes, drawn tall and simple, never tappable)
    function drawCityArt() {
      if (!cur || !CH || !CH.landmarkPath || !WF) return;
      var route = fx.routeIds(), sel = fx.selectedPlace(), v = map.view();
      var ids = cityArtIds(cur.cityArt, v.w, sel, fx.pinIds(), cur.tier === "desk" ? 24 : 4, route);
      var upx = fx.unitsPerPx(), key = ids.join(",") + "|" + (sel || "") + "|" + route.join(",") + "|" + upx.toFixed(4) + "|" + cur.tier;
      if (key === artKey) return; artKey = key;
      fx.city.copies.forEach(function (c) { c.innerHTML = ""; });
      var px = cur.tier === "desk" ? 30 : 34;                          // on-screen height of a silhouette, in css px
      ids.forEach(function (id) {
        var p = WF.findPlace(id); if (!p) return;
        var xy = G.project(p.lon, p.lat), d = CH.landmarkPath(CH.landmarkFor(p)); if (!d) return;
        var sc = (upx * px / 74).toFixed(4);                             // CityHero shapes are ~74 units tall
        var lift = (upx * 19).toFixed(3);                               // stand above the pin label
        fx.city.copies.forEach(function (copy) {
          var g = s("g", { "class": "cm-lm" + (id === sel ? " sel" : route.indexOf(id) !== -1 ? " route" : ""), transform: "translate(" + xy[0].toFixed(2) + " " + (xy[1] - lift).toFixed(2) + ") scale(" + sc + ")" }, copy);
          s("path", { d: d, "class": "cm-lm-shape" }, g);
          s("path", { d: "M-34 0 H34", "class": "cm-lm-ground" }, g);
        });
      });
    }

    // Only the desk tier animates boats; ~12 fps is plenty for ships and keeps a laptop cool. Paused when the tab is hidden.
    function tick(force) {
      var now = Date.now();
      if (force || now - lastTick > 80) { lastTick = now; drawBoats(now); }
      if (raf || !cur || !cur.boats) return;
      raf = (global.requestAnimationFrame || function (f) { return setTimeout(f, 80); })(function () { raf = 0; if (!document.hidden) tick(false); else setTimeout(function () { tick(false); }, 1000); });
    }

    fx.listen(function (kind) { if (kind === "view") drawBoats(Date.now()); drawCityArt(); });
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
    KEY: KEY, LANES: LANES, BOAT_MAX_VIEW_W: BOAT_MAX_VIEW_W, CITY_ART_MAX_VIEW_W: CITY_ART_MAX_VIEW_W,
    tierFor: tierFor, settingsFor: settingsFor, boatsVisible: boatsVisible, cityArtVisible: cityArtVisible, cityArtIds: cityArtIds,
    lanePoint: lanePoint, isWater: isWater, boatsAt: boatsAt, attach: attach
  };
})(typeof window !== "undefined" ? window : globalThis);
