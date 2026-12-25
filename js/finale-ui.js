/* Midnight Agency - "Move In" finale (Wave 13). A short, forgiving, untimed mini-game before CAUGHT!:
   cut off the suspect's three escape routes by tapping the one that glows. A wrong tap just wiggles and says try the glowing one.
   render(host, o) o: { name, fileTab(crumbs,right), sfx(n), speak(text), onDone() } */
(function (global) {
  "use strict";
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "class") n.className = attrs[k]; else if (k === "on") Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); }); else n.setAttribute(k, attrs[k]); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function w(key, fallback, vars) { var D = global.Dialogue; return D ? D.line(key, vars) : fallback; }
  var ROUTES = [{ id: "door", label: "Back door" }, { id: "window", label: "Window" }, { id: "subway", label: "Subway stairs" }];
  function sequence(rng) { var out = [], last = null; rng = rng || Math.random; while (out.length < 3) { var r = ROUTES[Math.floor(rng() * ROUTES.length) % ROUTES.length]; if (r.id !== last) { out.push(r.id); last = r.id; } } return out; }
  function render(host, o) {
    host.innerHTML = ""; var first = (o.name || "Sofia").split(" ")[0], seq = sequence(o.rng), at = 0, done = false;
    var say = h("div", { class: "fin-say", id: "finaleSay", "aria-live": "polite" }, first + ": " + w("sofiaFinaleStart", "Block every exit! Tap the one that glows.")), pips = h("div", { class: "fin-pips", id: "finalePips", "aria-label": "Exits blocked" });
    var box = h("div", { class: "fin-routes", id: "finaleRoutes" }), body = h("div", { class: "fin-body" }, [pips, box]);
    function draw() {
      pips.innerHTML = ""; seq.forEach(function (_, i) { pips.appendChild(h("i", { class: i < at ? "on" : i === at ? "cur" : "" }, String(i + 1))); });
      box.innerHTML = "";
      ROUTES.forEach(function (r) {
        var lit = !done && r.id === seq[at];
        box.appendChild(h("button", { class: "btn fin-route" + (lit ? " lit" : ""), "data-route": r.id, "data-lit": lit ? "1" : "0", "aria-label": r.label + (lit ? ", glowing" : ""), on: { click: function (e) { tap(r, e.currentTarget); } } }, [h("span", { class: "fin-ico", "aria-hidden": "true" }, r.icon), h("span", null, r.label)]));
      });
    }
    function tap(r, node) {
      if (done) return;
      if (r.id !== seq[at]) { node.classList.add("wiggle"); say.textContent = first + ": " + w("sofiaFinaleWrong", "Not that one! Tap the glowing exit."); return; }
      at += 1; if (o.sfx) o.sfx("click");
      if (at >= seq.length) { done = true; say.textContent = first + ": " + w("sofiaFinaleDone", "Every exit is blocked. Move in!"); draw();
        body.appendChild(h("button", { class: "btn pink big", id: "finaleGo", on: { click: function () { if (o.onDone) o.onDone(); } } }, w("btnArrest", "Make the arrest"))); return; }
      say.textContent = first + ": " + w("sofiaFinaleNext", r.label + " covered! Next one!", { exit: r.label }); draw();
    }
    host.appendChild(h("div", { class: "fin-card", id: "finaleCard" }, [o.fileTab ? o.fileTab(["MOVE IN", "BLOCK THE EXITS"], "NO TIMER") : h("div", { class: "ftab" }, "MOVE IN"), h("div", { class: "ca-talk" }, [h("div", { class: "ca-av", "aria-hidden": "true" }, "A"), say]), body]));
    draw(); if (o.speak) o.speak(say.textContent);
  }
  global.FinaleUI = { render: render, sequence: sequence, ROUTES: ROUTES };
})(typeof window !== "undefined" ? window : globalThis);
