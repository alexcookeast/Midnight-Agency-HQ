/* Command Desk map: land shapes (tap a country -> Factbook), city pins (tap -> inline card),
   live agent markers + multi-leg tracks, pulsing event pings. Pan by drag, zoom with +/- or wheel.
   Pure SVG, no libraries. Needs MapGeo + WorldFactbook. */
(function (global) {
  "use strict";
  var NS = "http://www.w3.org/2000/svg";
  var G = global.MapGeo;
  function s(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }

  function create(host, opts) {
    opts = opts || {};
    var WF = global.WorldFactbook;
    var home = { x: 0, y: 12, w: 720, h: 290 };          // default crop: skips most of Antarctica
    var view = { x: home.x, y: home.y, w: home.w, h: home.h };
    var minW = 22, state = { selectedIso: null, selectedPlace: null, agents: [], pings: [], caseRoute: [] };
    var markers = {}, card = null, viewHook = null, fxHooks = [], plotMode = false, plotNodes = {}, plotState = null, plotHandlers = null;

    host.classList.add("cmap");
    host.innerHTML = "";
    var svg = s("svg", { "class": "cm-far", viewBox: view.x + " " + view.y + " " + view.w + " " + view.h, role: "img", "aria-label": "World map. Tap a country for its Factbook entry, or a city to send an agent.", preserveAspectRatio: "xMidYMid meet" });
    svg.style.touchAction = "none";
    host.appendChild(svg);
    // The world is drawn three times side by side (-720, 0, +720) so panning wraps around the globe without a seam.
    var OFFS = [-720, 0, 720], W = 720;
    function mk(cls) { var g = s("g", { "class": cls }, svg); g.copies = OFFS.map(function (o) { return s("g", { transform: "translate(" + o + " 0)" }, g); }); return g; }
    function clear(layer) { layer.copies.forEach(function (c) { c.innerHTML = ""; }); }
    function mod(x) { return ((x % W) + W) % W; }
    var gGrat = mk("cm-grat"), gLand = mk("cm-land"), gAdmin = mk("cm-admin"), gLakes = mk("cm-lakes"), gRivers = mk("cm-rivers"), gFxSea = mk("cm-fx-sea"), gFxCity = mk("cm-fx-city"), gFxSky = mk("cm-fx-sky"), gAdminLbl = mk("cm-adminlbl"), gTz = mk("cm-tz"), gTracks = mk("cm-tracks"), gCities = mk("cm-cities"), gPins = mk("cm-pins"), gPings = mk("cm-pings"), gPlot = mk("cm-plot"), gAgents = mk("cm-agents"), gAlerts = mk("cm-alerts"), alertMarkers = {};
    // faint graticule + radar ticks on the ocean (the land is opaque and covers them). Decorative: pointer-events none in CSS, no motion.
    (function () {
      var g = "", t = "", x, y;
      for (x = 60; x < W; x += 60) g += "M" + x + " 0V360"; for (y = 60; y < 360; y += 60) g += "M0 " + y + "H" + W;
      for (x = 0; x <= W; x += 20) t += "M" + x + " 178.4V181.6"; for (y = 0; y <= 360; y += 20) t += "M358.4 " + y + "H361.6";   // every 10 degrees along the equator and the prime meridian
      gGrat.copies.forEach(function (copy) { s("path", { d: g, "class": "cm-grat-l" }, copy); s("path", { d: t, "class": "cm-grat-t" }, copy); });
    })();
    function nearestOff(x) { var cx = view.x + view.w / 2, best = 0, bd = Infinity; OFFS.forEach(function (o) { var d = Math.abs(x + o - cx); if (d < bd) { bd = d; best = o; } }); return best; }

    var zoomBox = document.createElement("div");
    zoomBox.className = "cm-zoom";
    zoomBox.innerHTML = '<button type="button" data-z="in" aria-label="Zoom in">+</button><button type="button" data-z="out" aria-label="Zoom out">&minus;</button><button type="button" data-z="tz" class="cm-tzbtn" aria-pressed="false" aria-label="Time zones" title="Time zones"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg></button><button type="button" data-z="home" aria-label="Whole world"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M4 11l8-7 8 7M6 10v10h12V10"/></svg></button>';
    host.appendChild(zoomBox);

    function k() { return view.w / home.w; }          // current zoom factor (1 = whole world)
    function setView(v) {
      var w = Math.max(minW, Math.min(home.w, v.w)), h = w * (home.h / home.w);
      var x = mod(v.x), y = Math.max(0, Math.min(360 - h, v.y));      // x wraps all the way round; y stays on the map
      view = { x: x, y: y, w: w, h: h };
      svg.setAttribute("viewBox", x + " " + y + " " + w + " " + h);
      // zoom classes drive which detail layers show: states/provinces and rivers fade in as you zoom, labels last
      svg.setAttribute("class", (k() > 0.55 ? "cm-far" : "") + (view.w <= 420 ? " cm-z1" : "") + (view.w <= 260 ? " cm-z2" : "") + (view.w <= 130 ? " cm-z3" : "") + (view.w <= 60 ? " cm-z4" : ""));
      lodSoon(); scalePins(); cityVisibility(); if (tzOn) placeTzLabels(); if (card) placeCard(); if (viewHook) { try { viewHook(); } catch (e) {} } fxEmit("view");
    }
    function fxEmit(kind) { fxHooks.forEach(function (fn) { try { fn(kind); } catch (e) {} }); }
    function zoomBy(f, cx, cy) {
      var px = cx == null ? view.x + view.w / 2 : cx, py = cy == null ? view.y + view.h / 2 : cy;
      var w = view.w * f, h = view.h * f;
      setView({ x: px - (px - view.x) * f, y: py - (py - view.y) * f, w: w, h: h });
    }
    zoomBox.addEventListener("click", function (e) {
      var tb = e.target && e.target.closest ? e.target.closest("[data-z]") : null, z = tb && tb.getAttribute("data-z");   // icons inside the button are SVG: find the button
      if (z === "in") zoomBy(0.6); else if (z === "out") zoomBy(1 / 0.6); else if (z === "home") setView(home); else if (z === "tz") api.setTimeZones(!tzOn);
    });
    svg.addEventListener("wheel", function (e) { e.preventDefault(); var p = toSvg(e); zoomBy(e.deltaY < 0 ? 0.8 : 1.25, p[0], p[1]); }, { passive: false });

    // Wave 40: the map's pixel size only changes when the window or its box is resized, never on a zoom or pan. Reading it with getBoundingClientRect() on every tick forced a full layout of
    // the whole map each time (about 85% of a zoom tick), so the size is cached and refreshed by a ResizeObserver. Taps and screen-position lookups still read the live rect (they need it exact, the instant a panel opens or closes).
    var boxCache = null;
    function svgBox() { return boxCache || svg.getBoundingClientRect(); }
    (function watchBox() { function drop() { boxCache = null; } try { if (global.ResizeObserver) new global.ResizeObserver(function () { var r = svg.getBoundingClientRect(); boxCache = r.width ? { width: r.width, height: r.height } : null; }).observe(svg); } catch (e) {} global.addEventListener("resize", drop); })();
    function toSvg(e) {
      var r = svg.getBoundingClientRect(), sc = Math.min(r.width / view.w, r.height / view.h);
      // preserveAspectRatio meet: the view is centred inside the box
      var ox = (r.width - view.w * sc) / 2, oy = (r.height - view.h * sc) / 2;
      return [view.x + (e.clientX - r.left - ox) / sc, view.y + (e.clientY - r.top - oy) / sc];
    }
    function toPx(x, y) {
      var r = svg.getBoundingClientRect(), sc = Math.min(r.width / view.w, r.height / view.h);
      var ox = (r.width - view.w * sc) / 2, oy = (r.height - view.h * sc) / 2;
      return [ox + (x - view.x) * sc, oy + (y - view.y) * sc];
    }

    // drag to pan; a press that barely moves is a tap
    var drag = null, pointers = {}, pinch = null;
    svg.addEventListener("pointerdown", function (e) {
      pointers[e.pointerId] = e;
      try { svg.setPointerCapture(e.pointerId); } catch (x) {}
      if (Object.keys(pointers).length === 2) { var ps = Object.keys(pointers).map(function (i) { return pointers[i]; }); pinch = { d: Math.hypot(ps[0].clientX - ps[1].clientX, ps[0].clientY - ps[1].clientY), w: view.w }; drag = null; }
      else drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false, target: e.target };
    });
    svg.addEventListener("pointermove", function (e) {
      if (pointers[e.pointerId]) pointers[e.pointerId] = e;
      if (hoverHook && !pinch && !drag && e.pointerType !== "touch") hoverHook(e);                // hover is a mouse/pen thing; a finger has no hover
      if (pinch && Object.keys(pointers).length === 2) {
        var ps = Object.keys(pointers).map(function (i) { return pointers[i]; });
        var d = Math.hypot(ps[0].clientX - ps[1].clientX, ps[0].clientY - ps[1].clientY);
        if (pinch.d > 0) { var f = (pinch.w * (pinch.d / d)) / view.w; zoomBy(f); }
        return;
      }
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 8) return;
      drag.moved = true;
      var r = svgBox(), sc = Math.min(r.width / view.w, r.height / view.h);
      setView({ x: drag.vx - dx / sc, y: drag.vy - dy / sc, w: view.w, h: view.h });
    });
    function up(e) {
      delete pointers[e.pointerId];
      if (pinch) { if (Object.keys(pointers).length < 2) pinch = null; drag = null; return; }
      if (drag && !drag.moved) activate(drag.target, e);
      drag = null;
    }
    svg.addEventListener("pointerup", up);
    svg.addEventListener("pointercancel", function (e) { delete pointers[e.pointerId]; drag = null; pinch = null; });

    var tapHook = null, hoverHook = null;
    svg.addEventListener("pointerleave", function () { if (hoverHook) hoverHook(null); });
    function mapPoint(e) { try { var m = svg.getScreenCTM(); if (!m) return null; var p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; p = p.matrixTransform(m.inverse()); return { x: p.x, y: p.y }; } catch (x) { return null; } }
    function activate(t, e) {
      var n = t;
      if (plotMode) {          // Route Plotting Mode: only lit nodes respond; any other tap just closes the HUD
        while (n && n !== svg) { var pid = n.getAttribute && n.getAttribute("data-plot"); if (pid) { if (plotHandlers && plotHandlers.onNode) plotHandlers.onNode(pid, { tap: true }); return; } n = n.parentNode; }
        if (plotHandlers && plotHandlers.onBlank) plotHandlers.onBlank();
        return;
      }
      while (n && n !== svg) {
        if (n.getAttribute && n.getAttribute("data-alert") && opts.onAlert) { closeCard(); opts.onAlert(n.getAttribute("data-alert")); return; }
        if (n.getAttribute && n.getAttribute("data-agent") && opts.onAgent) { closeCard(); opts.onAgent(n.getAttribute("data-agent")); return; }
        if (n.getAttribute && n.getAttribute("data-place")) { api.selectPlace(n.getAttribute("data-place")); return; }
        if (n.getAttribute && n.getAttribute("data-iso")) { if (tapHook && e && tapHook(e)) return; api.selectCountry(n.getAttribute("data-iso")); return; }   // a pin or label above always wins; then a landmark; then the country
        n = n.parentNode;
      }
      if (tapHook && e && tapHook(e)) return;                      // a landmark over open sea or a lake
      closeCard();
    }

    // ---- land
    // ---- level of detail: sharp 1:10m outlines for the countries on screen once zoomed in (see MapGeo.loadDetail)
    var LOD_W = 180, lodRefs = [], lodUnder = [], lodTimer = 0, lodList = null;
    function lodUpdate() {
      lodTimer = 0; var det = G.getDetail && G.getDetail(); if (!det || !lodRefs.length) return;
      var on = view.w <= LOD_W; lodUnder.forEach(function (u) { u.style.display = on ? "none" : ""; });   // the coarse underlay would peek out past the sharp coastline
      var x0 = view.x - view.w * 0.15, x1 = view.x + view.w * 1.15, y0 = view.y - view.h * 0.15, y1 = view.y + view.h * 1.15;
      lodRefs.forEach(function (r) {
        var bb = r.c.bb, want = false;
        if (on && bb && det[r.c.key]) want = bb[2] + r.off >= x0 && bb[0] + r.off <= x1 && bb[3] >= y0 && bb[1] <= y1;
        if (want !== r.sharp) { r.el.setAttribute("d", want ? det[r.c.key] : r.c.d); r.sharp = want; }
      });
    }
    function lodSoon() { if (!lodTimer) lodTimer = setTimeout(lodUpdate, 90); }
    function drawLand(list) {
      lodList = list; lodRefs = []; lodUnder = [];
      if (G.loadDetail) G.loadDetail().then(function () { lodUpdate(); });
      clear(gLand);
      var under = list.map(function (c) { return c.d; }).join("");
      gLand.copies.forEach(function (copy, ci) {
        // one filled underlay with a land-coloured edge hides the hairline gaps between neighbouring countries
        lodUnder.push(s("path", { d: under, "class": "cm-underlay" }, copy));
        list.forEach(function (c) {
          var p = s("path", { d: c.d, "class": "cm-country" + (c.iso2 ? "" : " cm-static"), "data-iso": c.iso2 || "" }, copy);
          if (!c.iso2) p.removeAttribute("data-iso");
          if (c.iso2) p.setAttribute("aria-label", c.iso2);
          p.setAttribute("data-tone", c.tone == null ? 0 : c.tone);
          lodRefs.push({ c: c, el: p, off: OFFS[ci], sharp: false });
        });
      });
      refreshSelection();
    }
    // ---- state/province borders, rivers and labels (never take a tap)
    function drawOverlays(o) {
      clear(gAdmin); clear(gLakes); clear(gRivers); clear(gAdminLbl); if (!o) return;
      // water over the land fill: shoreline first, then the water itself, so the lakes and the Seaway read as water with a clear edge
      gLakes.copies.forEach(function (copy) { (o.channels || []).forEach(function (c) { var k = c.w * 2; s("path", { d: c.d, "class": "cm-chshore", "stroke-width": (k + 0.16).toFixed(2) }, copy); }); (o.lakes || []).forEach(function (l) { var p = s("path", { d: l.d, "class": "cm-lake" }, copy); p.setAttribute("data-lake", l.name); }); (o.channels || []).forEach(function (c) { var q = s("path", { d: c.d, "class": "cm-channel", "stroke-width": (c.w * 2).toFixed(2) }, copy); q.setAttribute("data-lake", c.name); }); });
      gAdmin.copies.forEach(function (copy) { if (o.admin) s("path", { d: o.admin, "class": "cm-admin1" }, copy); });
      // Wave 38: one group per size class (4 per world copy, not one per river): the fade is applied to the group, so a river's tapered pieces and its tributaries never double up
      // where they meet, and the browser composites four layers instead of thousands.
      gRivers.copies.forEach(function (copy) {
        var groups = [1, 2, 3, 4].map(function (k) { return s("g", { "class": "cm-rg cm-rk" + k }, copy); });
        o.rivers.forEach(function (r) {
          var rk = r.rank <= 2 ? 1 : r.rank <= 4 ? 2 : r.rank <= 6 ? 3 : 4, rg = groups[rk - 1];          // width / zoom class: 1 = the great rivers, 4 = small ones (CSS gates each by zoom)
          (r.parts || [r.d]).forEach(function (d, i, all) { var p = s("path", { d: d, "class": "cm-river cm-rk" + rk + (all.length > 1 ? " cm-t" + i : "") }, rg); p.setAttribute("data-river", r.name); });
        });
      });
      adminLbls = o.labels.map(function (l) { return { id: l.abbr, name: l.name, x: l.x, y: l.y, pri: l.pri, els: [] }; });
      gAdminLbl.copies.forEach(function (copy) { adminLbls.forEach(function (l) { var t = s("text", { x: l.x, y: l.y, "class": "cm-admin1l", "text-anchor": "middle" }, copy); t.textContent = l.name; t.setAttribute("data-abbr", l.id); l.els.push(t); }); });
      cityVisibility();
    }
    // State / province names: small muted watermark (about 10px on screen), only when zoomed in, never over a city or pin or each other.
    function applyAdminLabels(avoidBoxes) {
      if (!adminLbls.length) return;
      var upx = view.w / Math.max(300, host.clientWidth || 800), fs = 10 * upx, share = global.MapGeo.labelShare(view.w), items = [];
      adminLbls.forEach(function (l) {
        var off = nearestOff(l.x); l.off = off;
        var w = l.name.length * fs * 0.62 + fs * 0.6, h = fs * 1.25;
        if (share > 0 && l.x + off > view.x - w && l.x + off < view.x + view.w + w && l.y > view.y - h && l.y < view.y + view.h + h) items.push({ id: l.id, x: l.x + off, y: l.y, w: w, h: h, pri: l.pri });
      });
      var shown = share > 0 ? global.MapGeo.cullLabels(items, avoidBoxes, share) : {};
      adminLbls.forEach(function (l) { l.els.forEach(function (t) { t.style.fontSize = fs.toFixed(2) + "px"; t.style.strokeWidth = (fs * 0.22).toFixed(2); t.setAttribute("class", "cm-admin1l" + (shown[l.id] ? " on" : "")); }); });
    }
    var hoverIso = null;
    svg.addEventListener("pointerover", function (e) {
      if (plotMode && e.pointerType !== "touch" && plotHandlers && plotHandlers.onNode) {
        for (var q = e.target; q && q !== svg; q = q.parentNode) { var pid = q.getAttribute && q.getAttribute("data-plot"); if (pid) { plotHandlers.onNode(pid, { hover: true }); return; } }
      }
      if (e.pointerType === "touch" || !opts.onHover) return;
      var t = e.target, iso = t && t.getAttribute && t.getAttribute("data-iso");
      if (iso && iso !== hoverIso) { hoverIso = iso; opts.onHover("country", iso); } else if (!iso) hoverIso = null;
    });
    var washN = 0;
    function refreshSelection() {
      var paths = svg.querySelectorAll(".cm-country");
      for (var i = 0; i < paths.length; i += 1) {
        var on = state.selectedIso && paths[i].getAttribute("data-iso") === state.selectedIso;
        if (on) paths[i].setAttribute("class", "cm-country cm-sel"); else if (paths[i].getAttribute("class") === "cm-country cm-sel") paths[i].setAttribute("class", "cm-country");
      }
      // Frosted teal wash INSIDE the selected country: stacked teal strokes clipped to the country's own outline fade from the edge inward. Decoration only (never takes a tap).
      var old = svg.querySelectorAll(".cm-selwash, .cm-selclip"); for (var o = 0; o < old.length; o += 1) old[o].parentNode.removeChild(old[o]);
      var sel = svg.querySelectorAll(".cm-country.cm-sel");
      for (var j = 0; j < sel.length; j += 1) {
        var par = sel[j].parentNode, d = sel[j].getAttribute("d"), id = "cm-selclip-" + j + "-" + (++washN);
        var cp = s("clipPath", { id: id, "class": "cm-selclip" }, par); s("path", { d: d }, cp);
        var wg = s("g", { "class": "cm-selwash", "clip-path": "url(#" + id + ")" }, par); for (var w = 0; w < 5; w += 1) s("path", { d: d }, wg);                                  // five stacked strokes: a smooth glow at the edge that fades inward, not three visible bands
        par.insertBefore(wg, sel[j].nextSibling);
      }
    }

    // ---- pins
    var pinNodes = {};
    function drawPins() {
      clear(gPins); pinNodes = {};
      var list = WF.PLACES.map(function (p) { return { id: p.id, label: p.city, xy: G.project(p.lon, p.lat), hq: false }; });
      if (opts.hq) list.push({ id: "__hq", label: "HQ", xy: G.project(opts.hq.lon, opts.hq.lat), hq: true });
      list.forEach(function (p) {
        var gs = [], inners = [];
        gPins.copies.forEach(function (copy) {
          var g = s("g", { "class": "cm-pin" + (p.hq ? " cm-hq" : ""), transform: "translate(" + p.xy[0] + " " + p.xy[1] + ")" }, copy);
          if (!p.hq) g.setAttribute("data-place", p.id);
          var inner = s("g", { "class": "cm-pin-in" }, g);
          if (p.hq) {
            s("rect", { x: -4, y: -4, width: 8, height: 8, transform: "rotate(45)", "class": "cm-hqdot" }, inner);
            s("text", { y: 14, "text-anchor": "middle", "class": "cm-lbl cm-hqlbl" }, inner).textContent = "HQ";
          } else {
            s("circle", { r: 22, "class": "cm-hit" }, inner);              // 44px-class tap target at default zoom
            s("circle", { r: 9.4, "class": "cm-beacon cm-beacon2" }, inner); s("circle", { r: 6.6, "class": "cm-beacon" }, inner);   // agency-teal beacon rings
            s("circle", { r: 4.2, "class": "cm-dot" }, inner);
            s("text", { y: -8, "text-anchor": "middle", "class": "cm-lbl" }, inner).textContent = p.label;
          }
          gs.push(g); inners.push(inner);
        });
        pinNodes[p.id] = { gs: gs, inners: inners, xy: p.xy, label: p.label, below: false };
      });
      scalePins();
      markRoute();
    }
    // Wave 40: an agent that is parked in a city (on scene, waiting, or just landed) is a small token beside that city's pin (to its right, level with the dot), so the standard pin, its ring and its label
    // always stay visible and tappable. Only a travelling agent sits on its own spot, out on the route.
    var AGENT_OFF = " translate(16 4)";
    function agentTf(tf, m) { return m.parked ? tf + AGENT_OFF : tf; }
    function scalePins() {
      var kk = Math.max(0.05, k());                                   // markers keep one on-screen size as you zoom (so they stay tappable and tidy)
      var tf = "scale(" + kk.toFixed(3) + ")";
      // Island markers shrink further as you zoom in, so a tiny island can be seen under its own dot: ring and dot get smaller, the tap area does not.
      var fi = Math.max(0.28, Math.min(1, kk / 0.3)), fd = Math.max(0.5, Math.min(1, kk / 0.3 + 0.35));
      Object.keys(pinNodes).forEach(function (id) { pinNodes[id].inners.forEach(function (n) { n.setAttribute("transform", tf); }); });
      cityNodes.forEach(function (c) {
        c.inners.forEach(function (n) { n.setAttribute("transform", tf); });
        if (c.isl) { c.halos.forEach(function (h) { h.setAttribute("r", (6 * fi).toFixed(2)); }); c.dots.forEach(function (d) { d.el.setAttribute("r", (d.r * fd).toFixed(2)); }); }
      });
      Object.keys(plotNodes).forEach(function (id) { plotNodes[id].inners.forEach(function (n) { n.setAttribute("transform", tf); }); });
      Object.keys(markers).forEach(function (id) { var m = markers[id]; m.inners.forEach(function (n) { n.setAttribute("transform", agentTf(tf, m)); }); });
      Object.keys(alertMarkers).forEach(function (id) { alertMarkers[id].inners.forEach(function (n) { n.setAttribute("transform", tf); }); });
      gPings.setAttribute("data-k", kk.toFixed(2));
    }
    function markRoute() {
      Object.keys(pinNodes).forEach(function (id) {
        var on = state.caseRoute.indexOf(id) !== -1;
        var cls = "cm-pin" + (id === "__hq" ? " cm-hq" : "") + (on ? " cm-onroute" : "") + (id === state.selectedPlace ? " cm-chosen" : "");
        pinNodes[id].gs.forEach(function (g) { g.setAttribute("class", cls); });
      });
      cityNodes.forEach(function (c) { var on = c.id === state.selectedPlace; c.gs.forEach(function (g) { g.setAttribute("class", "cm-city" + (c.isl ? " cm-isl" : "") + (on ? " cm-chosen" : "") + (c.hidden ? " cm-off" : "")); }); });
      fxEmit("select");
    }

    // ---- cities: every capital + major cities. Tier 1 shows on the whole-world view, more appear as you zoom in.
    var cityNodes = [], cityIndex = {}, cityRaf = 0, cityRows = [], adminLbls = [];
    // Rows are kept as data; only the tiers needed for the current zoom get SVG nodes (a few hundred small cities would slow a tablet).
    function drawCities(rows) {
      clear(gCities); cityNodes = []; cityIndex = {}; cityRows = (global.MapCities && global.MapCities.dedupe ? global.MapCities.dedupe(rows || []) : (rows || [])).slice().sort(function (a, b) { return (a.t || 2) - (b.t || 2); });
      buildCities(global.MapCities ? global.MapCities.tierForZoom(k()) : 1);
      scalePins(); cityVisibility();
    }
    function buildCities(maxTier) {
      for (var n = 0; n < cityRows.length; n += 1) {
        var r = cityRows[n]; if ((r.t || 2) > maxTier || cityIndex[r.id]) continue;
        var xy = G.project(r.lo, r.la), gs = [], inners = [], labels = [], halos = [], dots = [], isl = !!r.i, cap = r.k === "cap", tier = r.t || 2;
        var rad = cap ? 3.2 : tier <= 2 ? 2.8 : tier === 3 ? 2.4 : 1.9;
        gCities.copies.forEach(function (copy) {
          var g = s("g", { "class": "cm-city cm-off" + (isl ? " cm-isl" : ""), "data-place": r.id, transform: "translate(" + xy[0] + " " + xy[1] + ")" }, copy);
          var inner = s("g", {}, g);
          s("circle", { r: 20, "class": "cm-hit" }, inner);
          var halo = isl ? s("circle", { r: 6, "class": "cm-halo" }, inner) : null;          // thin ring so a tiny island or microstate is never lost under its own dot
          var dot = s("circle", { r: rad, "class": "cm-cdot" + (cap ? " cm-cap" : "") }, inner);
          if (halo) halos.push(halo); dots.push({ el: dot, r: rad, isl: isl });
          var t = s("text", { y: isl ? -11 : -6, "text-anchor": "middle", "class": "cm-clbl" }, inner); t.textContent = r.n;
          gs.push(g); inners.push(inner); labels.push(t);
        });
        var node = { id: r.id, tier: tier, xy: xy, gs: gs, inners: inners, labels: labels, halos: halos, dots: dots, name: r.n, hidden: true, isl: isl, w: r.n.length * 4.4 + 8 };
        cityNodes.push(node); cityIndex[r.id] = node;
      }
    }
    // Which cities show right now: by tier for the zoom, labels thinned out so they never overlap.
    function cityVisibility() {
      if (!cityNodes.length) return;
      if (cityRaf) return;
      cityRaf = (global.requestAnimationFrame || function (f) { return setTimeout(f, 16); })(function () { cityRaf = 0; applyCityVisibility(); });
    }
    // Wave 38: one global rule for every label, no per-city overrides. A pin's name sits above its dot, unless that would cover city art or a wonder and the spot below the dot is clearer;
    // a city dot's small name is dropped when it would sit on someone else's art. Names always have a dark halo (css).
    var artBoxes = [];
    function overlapArea(a, b) { var w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return w > 0 && h > 0 ? w * h : 0; }
    function labelBox(xy, kk, len, below, font) { var w = len * (font || 4.6) * kk, cy = xy[1] + (below ? 18 : -8) * kk; return { x0: xy[0] - w / 2, x1: xy[0] + w / 2, y0: cy - 8 * kk, y1: cy + 2 * kk }; }
    function artHit(box, skip) { var t = 0; for (var i = 0; i < artBoxes.length; i += 1) { if (skip && skip(artBoxes[i])) continue; t += overlapArea(box, artBoxes[i]); } return t; }
    function placePinLabels(kk) {
      Object.keys(pinNodes).forEach(function (id) {
        if (id === "__hq") return; var n = pinNodes[id], len = (n.label || "").length || 6;
        var up = artHit(labelBox(n.xy, kk, len, false)), dn = up ? artHit(labelBox(n.xy, kk, len, true)) : 0, below = up > 0 && dn < up * 0.6;
        if (n.below === below) return; n.below = below;
        n.inners.forEach(function (inner) { var t = inner.querySelector(".cm-lbl"); if (t) t.setAttribute("y", below ? 18 : -8); });
      });
    }
    function setArtBoxes(list) { artBoxes = list || []; cityVisibility(); }
    function applyCityVisibility() {
      var maxTier = global.MapCities ? global.MapCities.tierForZoom(k()) : 1, kk = Math.max(0.05, k());
      var before = cityNodes.length; buildCities(maxTier); if (cityNodes.length !== before) scalePins();
      var cx = view.x + view.w / 2, placed = [];
      Object.keys(pinNodes).forEach(function (id) { if (id !== "__hq") { var xy = pinNodes[id].xy; placed.push([xy[0], xy[1], 36 * kk, 9 * kk]); } });
      cityNodes.forEach(function (c) {
        var hide = c.tier > maxTier;
        if (hide !== c.hidden) { c.hidden = hide; c.gs.forEach(function (g) { g.setAttribute("class", "cm-city" + (c.isl ? " cm-isl" : "") + (c.id === state.selectedPlace ? " cm-chosen" : "") + (hide ? " cm-off" : "")); }); }
      });
      // labels: tier order, skip any whose box would overlap an earlier one (positions in the copy nearest the view centre)
      cityNodes.forEach(function (c) {
        if (c.hidden) { c.labels.forEach(function (t) { t.setAttribute("class", "cm-clbl cm-nolbl"); }); return; }
        var off = nearestOff(c.xy[0]), x = c.xy[0] + off, w = c.w * kk, h = 8 * kk, ok = true;
        for (var i = 0; i < placed.length; i += 1) { var p = placed[i]; if (Math.abs(p[0] + off * 0 - c.xy[0]) < (p[2] + w) / 2 && Math.abs(p[1] - (c.xy[1] - 6 * kk)) < (p[3] + h)) { ok = false; break; } }
        if (ok && artBoxes.length && artHit({ x0: c.xy[0] - w / 2, x1: c.xy[0] + w / 2, y0: c.xy[1] - 6 * kk - h / 2, y1: c.xy[1] - 6 * kk + h / 2 }, function (b) { return b.id === "cm-iso-" + c.id; }) > 0) ok = false;   // never on someone else's buildings or a wonder
        if (ok) placed.push([c.xy[0], c.xy[1] - 6 * kk, w, h]);
        c.labels.forEach(function (t) { t.setAttribute("class", "cm-clbl" + (ok ? "" : " cm-nolbl")); });
      });
      placePinLabels(kk);
      // boxes the state names must stay clear of: every visible city dot + its label, every case pin
      var upx = view.w / Math.max(300, host.clientWidth || 800), avoid = [];
      cityNodes.forEach(function (c) { if (c.hidden) return; var off = nearestOff(c.xy[0]); avoid.push({ x: c.xy[0] + off, y: c.xy[1], w: 16 * upx, h: 16 * upx }); if (c.labels[0] && !/cm-nolbl/.test(c.labels[0].getAttribute("class") || "")) avoid.push({ x: c.xy[0] + off, y: c.xy[1] - 6 * kk, w: c.w * kk, h: 8 * kk }); });
      Object.keys(pinNodes).forEach(function (id) { var xy = pinNodes[id].xy; if (xy) avoid.push({ x: xy[0] + nearestOff(xy[0]), y: xy[1], w: 40 * upx, h: 30 * upx }); });
      applyAdminLabels(avoid);
    }

    // ---- time zones layer (off by default): hour bands + lines, UTC labels along the top edge, odd offsets (+5:30, +5:45...) from data/timezones.json
    var tzOn = false, tzLabels = [], tzMinute = -1;
    function tzClock(min) { var d = new Date(Date.now() + min * 60000), h = d.getUTCHours(); return (h % 12 || 12) + ":" + ("0" + d.getUTCMinutes()).slice(-2) + (h < 12 ? " AM" : " PM"); }
    function drawTz() {
      clear(gTz); tzLabels = []; if (!tzOn) return;
      var TZ = global.Timezones, odd = [];
      if (TZ && TZ.loaded && TZ.loaded() && TZ.offsets) TZ.offsets().forEach(function (o) { if (o.min % 60 !== 0 || o.min < -660 || o.min > 720) odd.push(o.min); });
      var rows = [];
      for (var h = -11; h <= 12; h += 1) rows.push({ min: h * 60, row: 0, odd: false });
      odd.forEach(function (m, i) { rows.push({ min: m, row: 1 + (i % 2), odd: true }); });
      gTz.copies.forEach(function (copy) {
        for (var h = -11; h <= 12; h += 1) {
          var left = (h * 15 - 7.5 + 180) * 2;
          s("rect", { x: left, y: 0, width: 30, height: 360, "class": "cm-tzband " + (h % 2 ? "a" : "b") }, copy);
          s("line", { x1: left, y1: 0, x2: left, y2: 360, "class": "cm-tzline" }, copy);
        }
        rows.forEach(function (r) {
          var x = (r.min / 60 * 15 + 180) * 2; if (r.odd) s("line", { x1: x, y1: 0, x2: x, y2: 360, "class": "cm-tzline cm-tzodd" }, copy);
          var g = s("g", { "class": "cm-tzlbl" + (r.odd ? " cm-tzoddl" : "") }, copy), t = s("text", { "text-anchor": "middle" }, g), c = s("text", { "text-anchor": "middle", y: 7, "class": "cm-tzclock" }, g);
          t.textContent = (TZ && TZ.offsetLabel ? TZ.offsetLabel(r.min) : "UTC" + (r.min / 60 >= 0 ? "+" : "") + r.min / 60); c.textContent = tzClock(r.min);
          tzLabels.push({ g: g, x: x, row: r.row, min: r.min, clock: c });
        });
      });
      placeTzLabels();
    }
    function placeTzLabels() {
      var kk = Math.max(0.05, k()), r = svgBox(), sc = Math.min(r.width / view.w, r.height / view.h) || 1, gap = Math.max(0, (r.height - view.h * sc) / 2) / sc, y = view.y - gap + 7 * kk;   // sit on the visible top edge even when the map is letterboxed
      tzLabels.forEach(function (l) { l.g.setAttribute("transform", "translate(" + l.x.toFixed(1) + " " + (y + l.row * 15 * kk).toFixed(1) + ") scale(" + kk.toFixed(3) + ")"); });
    }
    function tickTz() { if (!tzOn) return; var m = Math.floor(Date.now() / 60000); if (m === tzMinute) return; tzMinute = m; tzLabels.forEach(function (l) { l.clock.textContent = tzClock(l.min); }); }

    // ---- Wave 13 alert pins: an icon badge on a city with a radial countdown ring (SVG stroke-dashoffset). list: [{ id, placeId, frac 0..1, state "hot"|"cold", icon }]
    var RING_R = 17, RING_C = 2 * Math.PI * RING_R;
    function updateAlerts(list) {
      var seen = {}, kk = Math.max(0.05, k());
      (list || []).forEach(function (a) {
        var p = WF.findPlace(a.placeId); if (!p) return; seen[a.id] = true;
        var xy = G.project(p.lon, p.lat), m = alertMarkers[a.id];
        if (!m) {
          m = alertMarkers[a.id] = { gs: [], inners: [], rings: [], icos: [] };
          gAlerts.copies.forEach(function (copy) {
            var g = s("g", { "class": "cm-alert", "data-alert": a.placeId, role: "button", "aria-label": "Alert in " + p.city + ". Tap to send your partner." }, copy), inner = s("g", {}, g);
            s("circle", { r: 21, "class": "cm-hit" }, inner);
            s("circle", { r: 13, "class": "cm-alert-bg" }, inner);
            s("circle", { r: RING_R, "class": "cm-ring-track" }, inner);
            var ring = s("circle", { r: RING_R, "class": "cm-ring", transform: "rotate(-90)", "stroke-dasharray": RING_C.toFixed(2) }, inner);
            var tx = s("text", { y: 5, "text-anchor": "middle", "class": "cm-alert-ico" }, inner); tx.textContent = a.icon || "!";
            var bd = s("g", { "class": "cm-urgent-badge", transform: "translate(13 -13)" }, inner); s("circle", { r: 7 }, bd); var bt = s("text", { y: 4, "text-anchor": "middle" }, bd); bt.textContent = "!";
            m.gs.push(g); m.inners.push(inner); m.rings.push(ring); m.icos.push(tx);
            inner.setAttribute("transform", "scale(" + kk.toFixed(3) + ")");
          });
        }
        m.gs.forEach(function (g) { g.setAttribute("transform", "translate(" + xy[0].toFixed(2) + " " + xy[1].toFixed(2) + ")"); g.setAttribute("class", "cm-alert cm-" + a.state + (a.state === "hot" && (a.urgent || a.frac <= 0.25) ? " cm-urgent cm-low" : "")); g.setAttribute("data-frac", a.frac.toFixed(3)); });
        m.rings.forEach(function (r) { r.setAttribute("stroke-dashoffset", (RING_C * (1 - a.frac)).toFixed(2)); });
      });
      Object.keys(alertMarkers).forEach(function (id) { if (!seen[id]) { alertMarkers[id].gs.forEach(function (g) { g.remove(); }); delete alertMarkers[id]; } });
    }

    // ---- agents + tracks + pings (called every second)
    // Wave 39: five little vehicle rigs (about 22 x 12 units, drawn facing right and centred on 0,0): bus, boat, train, plane (airliner) and jet (charter).
    // Shape tags: b body (parchment, ink outline), g glass, a accent (agency teal), w wheel or engine pod, v wave line.
    var RIGS = {
      bus:   [["b", "M-8.5 -3.6H7Q9.2 -3.6 9.2 -1.6V2.4Q9.2 3.2 8.4 3.2H-8.5Q-9.3 3.2 -9.3 2.4V-2.8Q-9.3 -3.6 -8.5 -3.6Z"], ["g", "M-7.2 -2.4h3v2.2h-3ZM-3.5 -2.4h3v2.2h-3ZM.2 -2.4h3v2.2h-3ZM3.9 -2.4h3.2v2.2H3.9Z"], ["a", "M-9.3 .9H9.2V1.9H-9.3Z"], ["w", "M-5.2 3.3m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0ZM5 3.3m-1.5 0a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0Z"]],
      boat:  [["b", "M-10 0H10L7 4.2H-7.6Z"], ["g", "M-3.2 0V-3.4H3.4L5 0Z"], ["a", "M-.4 -3.4V-5.8H1.8V-3.4Z"], ["v", "M-9 6.2q1.5 -1.3 3 0t3 0t3 0t3 0t3 0"]],
      train: [["b", "M-12 -2.7H8Q12 -2.7 12 0Q12 2.7 8 2.7H-12Z"], ["g", "M-10 -1.7h2.4v1.9h-2.4ZM-6.6 -1.7h2.4v1.9h-2.4ZM-3.2 -1.7h2.4v1.9h-2.4ZM.2 -1.7h2.4v1.9H.2ZM4.6 -1.7h4v1.9h-4Z"], ["a", "M-12 1.1H12V1.9H-12Z"], ["w", "M-8 3.1m-1.1 0a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0ZM-1 3.1m-1.1 0a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0ZM6 3.1m-1.1 0a1.1 1.1 0 1 0 2.2 0a1.1 1.1 0 1 0 -2.2 0Z"]],
      plane: [["b", "M11 0Q10 -1 6 -1L1.2 -7.6H-.9L1.6 -1H-5L-7.2 -3.6H-8.8L-7.6 0L-8.8 3.6H-7.2L-5 1H1.6L-.9 7.6H1.2L6 1Q10 1 11 0Z"], ["a", "M-1 -4.6m-.9 0a.9 .9 0 1 0 1.8 0a.9 .9 0 1 0 -1.8 0ZM-1 4.6m-.9 0a.9 .9 0 1 0 1.8 0a.9 .9 0 1 0 -1.8 0Z"], ["g", "M8.2 -.5H9.6L10 0L9.6 .5H8.2Z"]],
      jet:   [["b", "M12.5 0Q11.5 -.9 8 -.9L2.6 -6.6H.8L3 -.9H-5.4L-7.2 -2.6H-8.8L-7.8 0L-8.8 2.6H-7.2L-5.4 .9H3L.8 6.6H2.6L8 .9Q11.5 .9 12.5 0Z"], ["a", "M-6.6 -2.6h4v1.3h-4ZM-6.6 1.3h4v1.3h-4Z"], ["g", "M9 -.5H10.6L11 0L10.6 .5H9Z"]]
    };
    var RIG_CLS = { b: "rig-body", g: "rig-glass", a: "rig-accent", w: "rig-wheel", v: "rig-wave" };
    // which rig for which leg: by transit mode, falling back to the leg kind
    function rigFor(leg) {
      if (!leg) return "";
      var m = { bus: "bus", ferry: "boat", rail: "train", flight: "plane", charter: "jet" }[leg.modeId];
      return m || (leg.kind === "flight" ? "plane" : leg.kind === "rail" ? "train" : "bus");
    }
    function drawRig(g, name) { g.innerHTML = ""; (RIGS[name] || []).forEach(function (t) { s("path", { "class": RIG_CLS[t[0]], d: t[1] }, g); }); }
    // heading along the leg's arc at the agent's spot, in degrees for rotate(); west-bound rigs are mirrored (scaleX(-1)) so nothing rides upside down
    function legHeading(leg, xy) {
      var fp = WF.findPlace(leg.fromPlaceId), tp = WF.findPlace(leg.toPlaceId); if (!fp || !tp) return { rot: 0, flip: false };
      var segs = G.arcSegments(fp, tp, 24), best = Infinity, bs = null, bi = 0;
      segs.forEach(function (sg) { sg.forEach(function (p, i) { var d = Math.hypot(p[0] - xy[0], p[1] - xy[1]); if (d < best) { best = d; bs = sg; bi = i; } }); });
      if (!bs || bs.length < 2) return { rot: 0, flip: false };
      var a = bs[Math.max(0, bi - 1)], b = bs[Math.min(bs.length - 1, bi + 1)], dx = b[0] - a[0], dy = b[1] - a[1];
      if (dx < 0) return { rot: Math.atan2(-dy, -dx) * 180 / Math.PI, flip: true };
      return { rot: Math.atan2(dy, dx) * 180 / Math.PI, flip: false };
    }
    function badgeOf(a) { return a.badge || ""; }
    function update(data) {
      if (data.agents) state.agents = data.agents;
      if (data.pings) state.pings = data.pings;
      if (data.caseRoute) { state.caseRoute = data.caseRoute; markRoute(); }
      if (data.alerts) updateAlerts(data.alerts);
      var seen = {}, kk = Math.max(0.05, k());
      clear(gTracks);
      state.agents.forEach(function (a) {
        seen[a.id] = true;
        var xy = G.project(a.lon, a.lat);
        var m = markers[a.id];
        if (!m) {
          m = markers[a.id] = { gs: [], inners: [], icos: [], etas: [], modes: [], hits: [], parked: null };
          gAgents.copies.forEach(function (copy) {
            var g = s("g", { "class": "cm-agent", "data-agent": a.id }, copy), inner = s("g", {}, g);
            m.hits.push(s("circle", { r: 16, "class": "cm-hit" }, inner));
            s("circle", { r: 6, "class": "cm-agent-bg" }, inner);
            var tx = s("text", { y: 4, "text-anchor": "middle", "class": "cm-agent-ico" }, inner);
            var md = s("g", { "class": "cm-rig", transform: "translate(0 -20) scale(1.35)" }, inner); s("g", { "class": "cm-rig-in" }, md); m.modes.push(md);
            var eta = s("text", { y: -12, "text-anchor": "middle", "class": "cm-eta" }, inner);
            m.gs.push(g); m.inners.push(inner); m.icos.push(tx); m.etas.push(eta);
            inner.setAttribute("transform", "scale(" + kk.toFixed(3) + ")");
          });
        }
        m.icos.forEach(function (n) { n.textContent = badgeOf(a); });
        var parked = a.status !== "traveling"; if (m.parked !== parked) { m.parked = parked; var tfNow = "scale(" + Math.max(0.05, k()).toFixed(3) + ")"; m.inners.forEach(function (n) { n.setAttribute("transform", agentTf(tfNow, m)); }); m.hits.forEach(function (h) { h.setAttribute("r", parked ? 8 : 16); }); }
        var leg = a.status === "traveling" && a.__legs ? a.__legs[a.legIndex] : null, rig = rigFor(leg), hd = leg ? legHeading(leg, xy) : null;
        m.modes.forEach(function (g) {
          var ing = g.firstChild; g.setAttribute("class", "cm-rig" + (rig ? " on cm-rig-" + rig : "")); g.setAttribute("data-rig", rig);
          if (rig !== ing.getAttribute("data-rig")) { ing.setAttribute("data-rig", rig); drawRig(ing, rig); }
          if (hd) { ing.setAttribute("transform", "rotate(" + hd.rot.toFixed(1) + ")" + (hd.flip ? " scale(-1 1)" : "")); g.setAttribute("data-flip", hd.flip ? "1" : "0"); }
        });
        m.gs.forEach(function (g) { g.setAttribute("transform", "translate(" + xy[0].toFixed(2) + " " + xy[1].toFixed(2) + ")"); g.setAttribute("class", "cm-agent cm-" + a.status); });
        m.etas.forEach(function (n) { n.textContent = ""; });   // no numeric countdown: the animated flight arc shows the trip
        // multi-leg track: full path of the trip, completed legs dim, current leg bright
        if (a.status === "traveling" && a.__legs) {
          a.__legs.forEach(function (l, i) {
            var fp = WF.findPlace(l.fromPlaceId), tp = WF.findPlace(l.toPlaceId);
            if (!fp || !tp) return;
            var d = G.segsToPath(G.arcSegments(fp, tp, 24));
            gTracks.copies.forEach(function (copy) { s("path", { d: d, "class": "cm-track" + (i < a.legIndex ? " done" : i === a.legIndex ? " now" : "") + (l.kind === "flight" ? " fly" : "") }, copy); });
          });
        }
      });
      tickTz();
      Object.keys(markers).forEach(function (id) { if (!seen[id]) { markers[id].gs.forEach(function (g) { g.remove(); }); delete markers[id]; } });
      drawPings(Date.now());
    }
    function fmtEta(ms) {
      var m = Math.ceil(ms / 60000);
      if (m >= 90) return Math.floor(m / 60) + "h " + ("0" + (m % 60)).slice(-2) + "m";
      return m + "m";
    }
    function drawPings(now) {
      clear(gPings);
      state.pings.forEach(function (p) {
        if (now - p.at > 45000 || now < p.at - 5000) return;          // pulse for 45 s after the event
        var pl = WF.findPlace(p.placeId); if (!pl) return;
        var xy = G.project(pl.lon, pl.lat);
        var dl = "-" + ((now - p.at) % 2000) + "ms";
        gPings.copies.forEach(function (copy) {
          var g = s("g", { "class": "cm-ping cm-ping-" + p.kind, transform: "translate(" + xy[0] + " " + xy[1] + ") scale(" + gPings.getAttribute("data-k") + ")" }, copy);
          s("circle", { r: 8, "class": "r1", style: "animation-delay:" + dl }, g); s("circle", { r: 8, "class": "r2", style: "animation-delay:calc(" + dl + " - 1s)" }, g);
        });
      });
    }

    // ---- Route Plotting Mode: lit connection nodes, candidate lines, the locked path (never drawn outside the mode)
    function drawPlot() {
      clear(gPlot); plotNodes = {}; if (!plotMode || !plotState) return;
      var ps = plotState, cur = WF.findPlace(ps.cursorId), dash = {};
      function arc(fp, tp, cls) { var d = G.segsToPath(G.arcSegments(fp, tp, 24)); gPlot.copies.forEach(function (copy) { s("path", { d: d, "class": cls }, copy); }); }
      (ps.path || []).forEach(function (l) { var fp = WF.findPlace(l.fromId), tp = WF.findPlace(l.toId); if (fp && tp) arc(fp, tp, "cm-plot-lock cm-pl-" + (l.charter ? "charter" : l.mode)); });
      (ps.nodes || []).forEach(function (n) { var tp = WF.findPlace(n.id); if (cur && tp) arc(cur, tp, "cm-plot-opt" + (n.id === ps.activeId ? " on" : "")); });
      var all = (ps.nodes || []).map(function (n) { return { id: n.id, mode: n.mode, kind: "opt" }; });
      (ps.path || []).forEach(function (l) { all.push({ id: l.toId, mode: l.mode, kind: "done" }); });
      all.push({ id: ps.originId, kind: "origin" });
      all.forEach(function (n) {
        var p = WF.findPlace(n.id); if (!p || plotNodes[n.id]) return;
        var xy = G.project(p.lon, p.lat), gs = [], inners = [];
        gPlot.copies.forEach(function (copy) {
          var g = s("g", { "class": "cm-plotnode cm-pn-" + n.kind + (n.id === ps.activeId ? " on" : ""), transform: "translate(" + xy[0] + " " + xy[1] + ")" }, copy);
          if (n.kind === "opt") g.setAttribute("data-plot", n.id);
          var inner = s("g", {}, g);
          if (n.kind === "opt") s("circle", { r: 22, "class": "cm-hit" }, inner);
          s("circle", { r: n.kind === "opt" ? 7 : 5, "class": "cm-pdot" }, inner);
          var t = s("text", { y: -12, "text-anchor": "middle", "class": "cm-plbl" }, inner); t.textContent = p.city;
          gs.push(g); inners.push(inner);
        });
        plotNodes[n.id] = { gs: gs, inners: inners, xy: xy };
      });
      scalePins();
    }
    // ---- inline card anchored to a pin
    function placeCard() {
      var node = state.selectedPlace && (pinNodes[state.selectedPlace] || cityIndex[state.selectedPlace]);
      if (!card || !node) return;
      var xy = node.xy, px = toPx(xy[0] + nearestOff(xy[0]), xy[1]), hw = host.clientWidth, hh = host.clientHeight;
      var cw = card.offsetWidth || 280, ch = card.offsetHeight || 200;
      var left = Math.max(8, Math.min(hw - cw - 8, px[0] - cw / 2));
      var top = px[1] + 20 + ch > hh ? Math.max(8, px[1] - ch - 22) : px[1] + 20;
      card.style.left = left + "px"; card.style.top = top + "px";
    }
    function closeCard() {
      if (card) { card.remove(); card = null; }
      state.selectedPlace = null; markRoute();
    }

    var api = {
      svg: svg, host: host, home: function () { setView(home); },
      setLand: drawLand, setCities: drawCities, drawPins: drawPins, update: update, closeCard: closeCard, zoomBy: zoomBy,
      selectCountry: function (iso2, silent) {
        state.selectedIso = iso2 || null; refreshSelection();
        if (!silent && opts.onCountry) opts.onCountry(iso2);
      },
      selectPlace: function (id) {
        var p = WF.findPlace(id); if (!p) return;
        closeCard(); state.selectedPlace = p.id; markRoute();
        state.selectedIso = p.iso2; refreshSelection();
        var node = opts.cardFor ? opts.cardFor(p) : null;
        if (node) {
          card = document.createElement("div"); card.className = "cm-card"; card.appendChild(node); host.appendChild(card);
          placeCard();
        }
        if (opts.onPlace) opts.onPlace(p);
      },
      refreshCard: function () { if (card && state.selectedPlace && opts.cardFor) { var p = WF.findPlace(state.selectedPlace); card.innerHTML = ""; card.appendChild(opts.cardFor(p)); placeCard(); } },
      focusPlace: function (id) {
        var p = WF.findPlace(id); if (!p) return; var xy = G.project(p.lon, p.lat);
        var w = Math.max(minW, Math.min(view.w, 260)), h = w * (home.h / home.w);
        setView({ x: xy[0] - w / 2, y: xy[1] - h / 2, w: w, h: h });
      },
      // Frame a region (e.g. the North America starter): centre lat/lon, `spanLon` degrees of longitude visible.
      focusRegion: function (lat, lon, spanLon) {
        var xy = G.project(lon, lat), w = Math.max(minW, Math.min(home.w, (spanLon || 110) * (home.w / 360))), h = w * (home.h / home.w);
        setView({ x: xy[0] - w / 2, y: xy[1] - h / 2, w: w, h: h });
      },
      // Route Plotting Mode (see route-plotter.js)
      setPlot: function (ps) {
        if (!ps) { plotMode = false; plotState = null; plotHandlers = null; host.classList.remove("cm-plotting"); drawPlot(); return; }
        if (!plotMode) { closeCard(); plotMode = true; host.classList.add("cm-plotting"); }
        if (ps.keep) { plotState = Object.assign({}, plotState, { activeId: ps.activeId }); } else plotState = ps;
        drawPlot();
      },
      setPlotHandlers: function (h) { plotHandlers = h; },
      plotting: function () { return plotMode; },
      onView: function (fn) { viewHook = fn; },
      // pixel position of a place inside the map host (nearest world copy), or null
      screenPos: function (id) { var p = WF.findPlace(id); if (!p) return null; var xy = G.project(p.lon, p.lat), px = toPx(xy[0] + nearestOff(xy[0]), xy[1]); return { x: px[0], y: px[1] }; },
      // frame a list of places (skips when they span more than half the globe: the world view already shows them)
      fitPlaces: function (ids, inset) {
        var xs = [], ys = [];
        ids.forEach(function (id) { var p = WF.findPlace(id); if (p) { var xy = G.project(p.lon, p.lat); xs.push(xy[0]); ys.push(xy[1]); } });
        if (!xs.length) return;
        var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs), minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys);
        var top = Math.max(0, Math.min(0.6, (inset || 0) / Math.max(200, host.clientHeight || 600)));   // keep the nodes clear of the route bar along the top
        if (maxX - minX > W / 2) { setView(home); return; }
        var w = Math.max(minW, Math.min(home.w, (maxX - minX) * 1.5 + 40)), hgt = w * (home.h / home.w);
        if (maxY - minY > hgt * 0.8) { w = Math.min(home.w, (maxY - minY) * 1.3 * (home.w / home.h)); hgt = w * (home.h / home.w); }
        var h2 = hgt / (1 - top), w2 = h2 * (home.w / home.h), cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
        setView({ x: cx - w2 / 2, y: cy - h2 * (1 + top) / 2, w: w2, h: h2 });
      },
      setOverlays: drawOverlays,
      view: function () { return Object.assign({}, view); },
      setTimeZones: function (on) { tzOn = !!on; var b = zoomBox.querySelector(".cm-tzbtn"); if (b) { b.setAttribute("aria-pressed", tzOn ? "true" : "false"); b.className = "cm-tzbtn" + (tzOn ? " on" : ""); } host.classList.toggle("cm-tzon", tzOn); tzMinute = -1; drawTz(); },
      timeZonesOn: function () { return tzOn; }, redrawTimeZones: drawTz,
      tickPings: function () { drawPings(Date.now()); },
      // ---- hooks for MapFx (js/map-fx.js): decorative layers that pan/zoom with the map but never take taps
      fx: {
        sea: gFxSea, city: gFxCity, sky: gFxSky, offsets: OFFS,
        listen: function (fn) { fxHooks.push(fn); },
        onLandmark: opts.onLandmark, onHover: opts.onHover, setTapHook: function (fn) { tapHook = fn; }, setHoverHook: function (fn) { hoverHook = fn; }, setArtBoxes: setArtBoxes, mapPoint: mapPoint, viewW: function () { return view.w; },
        zoomK: function () { return k(); },
        unitsPerPx: function () {
          // Wave 38: never 1.0 before the first layout (that drew every building about five times too big for a frame, then shrank them): fall back to the host or window size
          var r = svgBox(), W = r.width || host.clientWidth || global.innerWidth || 1280, H = r.height || host.clientHeight || global.innerHeight || 800;
          return Math.max(view.w / W, view.h / H);
        },
        selectedPlace: function () { return state.selectedPlace; },
        routeIds: function () { return (state.caseRoute || []).slice(); },
        pinIds: function () { return Object.keys(pinNodes).filter(function (id) { return id !== "__hq"; }); }
      }
    };
    return api;
  }

  global.CommandMap = { create: create };
})(typeof window !== "undefined" ? window : globalThis);
