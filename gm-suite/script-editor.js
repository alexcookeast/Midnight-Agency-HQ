/* GM Suite: Chief & Sofia script editor (Wave 18). Mounts into #scriptEditMount. Uses Dialogue (js/dialogue-data.js).
   Edits save at once to this browser (key midnight_agency_dialogue_v1); the game reads the same key. A blank box restores the built-in line. */
(function () {
  "use strict";
  var D = window.Dialogue, mount = document.getElementById("scriptEditMount");
  if (!D || !mount) return;
  var GROUPS = [
    ["Chief: welcome call and send-off", /^chiefWelcome|^chiefSendoff/],
    ["Chief: calls during a case", /^chief(FirstTrail|Lucky|Located|LocatedWarrant|Warrant)$/],
    ["Chief: wrap-up debrief (read in this order: result, recap, milestone, ring, promotion, crew)", /^chief(Recap|Closed|Milestone|Ring|Promotion|Joined|Leveled)/],
    ["Sofia: hands-on training", /^sofia/]
  ];
  var msg;
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v == null) return; if (k === "on") Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); }); else if (k === "text") e.textContent = v; else e.setAttribute(k, v); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function holders(t) { return (String(t).match(/\{\w+\}/g) || []).sort().join(","); }
  function save(kind, key, value) {
    var o = D.readOverrides(); o.scripts = o.scripts || {}; o.pools = o.pools || {};
    if (kind === "script") { if (value.trim() && value.trim() !== D.DEFAULT_SCRIPTS[key]) o.scripts[key] = value.trim(); else delete o.scripts[key]; }
    else { var list = value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean); if (list.length && list.join("\n") !== D.DEFAULT_POOLS[key].join("\n")) o.pools[key] = list; else delete o.pools[key]; }
    var ok = D.saveOverrides(o); msg.textContent = ok ? "Saved." : "Could not save in this browser."; return ok;
  }
  function row(kind, key, label, hint, value, def) {
    var box = h("textarea", { rows: kind === "pool" ? "3" : "3", "data-key": key, "aria-label": label, style: "width:100%;box-sizing:border-box;font:inherit" });
    box.value = value;
    var warn = h("small", { class: "se-warn", role: "status" });
    function check() {
      var words = box.value.trim().split(/\s+/).filter(Boolean).length, bad = [];
      if (kind === "script" && holders(box.value) !== holders(def)) bad.push("keep the " + (holders(def) || "no") + " placeholder(s) from the original");
      if (kind === "pool" && box.value.split("\n").some(function (l) { return l.trim().split(/\s+/).length > 18; })) bad.push("keep each line short (under 18 words) so it fits on screen");
      if (kind === "script" && words > 70) bad.push("long for a spoken line (" + words + " words)");
      warn.textContent = bad.join("; "); warn.style.color = bad.length ? "#EF4444" : "";
    }
    box.addEventListener("input", function () { check(); save(kind, key, box.value); });
    var reset = h("button", { type: "button", class: "btn", text: "Restore original", on: { click: function () { box.value = def; check(); save(kind, key, def); } } });
    check();
    return h("div", { class: "se-row", "data-row": key, style: "margin:10px 0" }, [h("label", null, [h("b", { text: label }), hint ? h("span", { text: "  " + hint, style: "opacity:.7" }) : null, box]), warn, reset]);
  }
  function build() {
    mount.innerHTML = "";
    msg = h("div", { class: "hint-note", role: "status", "aria-live": "polite", id: "scriptMsg" });
    GROUPS.forEach(function (g) {
      var keys = Object.keys(D.SCRIPT_LABELS).filter(function (k) { return g[1].test(k); }); if (!keys.length) return;
      mount.appendChild(h("details", { open: g[0].indexOf("welcome") >= 0 ? "" : null }, [h("summary", { text: g[0] + " (" + keys.length + ")" })].concat(keys.map(function (k) { return row("script", k, D.SCRIPT_LABELS[k][0], D.SCRIPT_LABELS[k][1], D.SCRIPTS[k], D.DEFAULT_SCRIPTS[k]); }))));
    });
    var pools = Object.keys(D.POOL_LABELS);
    mount.appendChild(h("details", null, [h("summary", { text: "Quick lines (one per line; the game picks one) (" + pools.length + ")" })].concat(pools.map(function (k) { var p = k.split("."); return row("pool", k, D.POOL_LABELS[k], "", (p[0] === "CHIEF" ? D.CHIEF : D.SOFIA)[p[1]].join("\n"), D.DEFAULT_POOLS[k].join("\n")); }))));
    mount.appendChild(h("div", { style: "margin-top:12px" }, [h("button", { type: "button", class: "btn", id: "scriptResetAll", text: "Restore every line", on: { click: function () { if (!confirm("Restore all Chief and Sofia lines to the built-in wording?")) return; D.saveOverrides({ scripts: {}, pools: {} }); build(); msg.textContent = "All lines restored."; } } }), msg]));
  }
  build();
})();
