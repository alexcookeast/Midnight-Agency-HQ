/* Midnight Agency - desktop HQ shell: the inset teal lens line with telemetry, and the hover-reveal dock at the top centre.
   Presentation only. Runs when the desk sets body.hq (the normal full-screen map layout). */
(function (global) {
  "use strict";
  // Level of an icon `d` icon-widths from the pointer: 100 - 50 - 25 - 0.
  function levelFor(d) {
    var stops = [1, 0.5, 0.25, 0], a = Math.abs(d), i = Math.floor(a);
    return i >= 3 ? 0 : stops[i] + (stops[i + 1] - stops[i]) * (a - i);
  }
  // Barrel-curved frame: the sides bow outward toward the screen edge, like the map lens.
  function framePath(w, h, inset, bow) {
    var a = inset + bow, r = w - a, b = h - a, c = 22;
    return "M" + (a + c) + " " + a + " Q" + (w / 2) + " " + (inset - bow) + " " + (r - c) + " " + a + " Q" + r + " " + a + " " + r + " " + (a + c) +
      " Q" + (w - inset + bow) + " " + (h / 2) + " " + r + " " + (b - c) + " Q" + r + " " + b + " " + (r - c) + " " + b +
      " Q" + (w / 2) + " " + (h - inset + bow) + " " + (a + c) + " " + b + " Q" + a + " " + b + " " + a + " " + (b - c) +
      " Q" + (inset - bow) + " " + (h / 2) + " " + a + " " + (a + c) + " Q" + a + " " + a + " " + (a + c) + " " + a + "Z";
  }
  var api = { levelFor: levelFor, framePath: framePath, start: null };
  global.HqShell = api;
  if (typeof document === "undefined") return;

  function initDock(dock) {
    var x = null, hideT = 0, touched = false, byTouch = false, pressed = null;
    // Wave 43: a short squash on press. The desk redraws the buttons on a press, so the new one picks the animation up where the old one was.
    function playPress() {
      if (!pressed) return;
      var gone = Date.now() - pressed.at, b = pressed.id && dock.querySelector("#" + pressed.id);
      if (!b || gone > 260) return;
      b.style.setProperty("--press-delay", -gone + "ms"); b.classList.add("press");
      setTimeout(function () { b.classList.remove("press"); }, 260 - gone);
    }
    function press(e) { var b = e.target.closest ? e.target.closest("button") : null; if (!b) return; b.classList.remove("press"); void b.offsetWidth; pressed = { id: b.id, at: Date.now() }; playPress(); }
    dock.addEventListener("pointerdown", press);
    dock.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && !e.repeat) press(e); });
    function buttons() { return Array.prototype.slice.call(dock.querySelectorAll("button")); }
    function paint() {
      var list = buttons(); if (!list.length) return;
      var open = dock.classList.contains("open"), focus = list.indexOf(document.activeElement);
      var first = list[0].getBoundingClientRect(), step = list.length > 1 ? list[1].getBoundingClientRect().left - first.left : list[0].offsetWidth + 6;
      var at = x != null ? (x - (first.left + first.width / 2)) / step : focus >= 0 ? focus : null;
      list.forEach(function (b, i) { // a touch screen has no pointer to follow, so every icon shows
        b.style.setProperty("--lv", !open ? 0 : byTouch ? 0.85 : at == null ? 0.5 : levelFor(i - at).toFixed(3)); });
    }
    function show() { clearTimeout(hideT); dock.classList.add("open"); paint(); }
    function hide(ms) { clearTimeout(hideT); hideT = setTimeout(function () { dock.classList.remove("open"); x = null; touched = false; byTouch = false; paint(); }, ms); }
    dock.addEventListener("pointermove", function (e) { if (e.pointerType !== "touch") { byTouch = false; x = e.clientX; show(); } });
    dock.addEventListener("pointerleave", function (e) { if (e.pointerType !== "touch") hide(350); });   // a short grace period stops jitter
    dock.addEventListener("focusin", function (e) { if (e.target.matches(":focus-visible")) show(); });
    dock.addEventListener("focusout", function () { hide(350); });
    // Touch: a tap presses at once and lets the icons swell briefly.
    dock.addEventListener("pointerdown", function (e) { if (e.pointerType === "touch") { byTouch = true; show(); hide(2500); } });          // the bezel is always in view, so a tap presses at once
    // the desk rebuilds these buttons on every redraw: size the new ones at once instead of replaying the swell from small
    new MutationObserver(function () { dock.classList.add("snap"); paint(); playPress(); void dock.offsetWidth; dock.classList.remove("snap"); }).observe(dock, { childList: true });
  }

  function initFrame() {
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), path = document.createElementNS(NS, "path"), tele = document.createElement("div");
    svg.id = "hqFrame"; svg.setAttribute("aria-hidden", "true"); path.setAttribute("class", "hq-line"); svg.appendChild(path);
    tele.id = "hqTele"; tele.setAttribute("aria-hidden", "true");
    document.body.appendChild(svg); document.body.appendChild(tele);
    function size() { var w = global.innerWidth, h = global.innerHeight; svg.setAttribute("viewBox", "0 0 " + w + " " + h); path.setAttribute("d", framePath(w, h, 9, 5)); }
    global.addEventListener("resize", size); size();

    var latency = null;
    // HEAD is never answered from the offline cache, so this measures the real connection. Failure just shows dashes.
    function ping() {
      if (document.hidden || !global.fetch) return;
      var t = performance.now();
      global.fetch("./sw-manifest.json", { method: "HEAD", cache: "no-store" }).then(function (r) { latency = r.ok ? Math.max(1, Math.round(performance.now() - t)) : null; }, function () { latency = null; });
    }
    function tick() {
      var map = document.querySelector("#map svg"), zoom = "--";
      if (map && map.viewBox && map.viewBox.baseVal && map.viewBox.baseVal.width) zoom = (720 / map.viewBox.baseVal.width).toFixed(1) + "x";
      tele.textContent = new Date().toLocaleTimeString("en-GB") + "  ·  LINK " + (latency == null ? "--" : latency + " ms") + "  ·  ZOOM " + zoom;
    }
    ping(); tick(); setInterval(tick, 500); setInterval(ping, 20000);
  }

  var started = false;
  api.start = function () {
    if (started) return; started = true;
    var dock = document.getElementById("dock"); if (dock) initDock(dock);
    initFrame();
  };
})(typeof window !== "undefined" ? window : globalThis);
