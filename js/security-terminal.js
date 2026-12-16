/* HQ Security Terminal: arm / disarm / status / check, shared by the dock's Security tab and tripwire-lab.html.
   Everything goes through window.Tripwire; offline or with no relay it just says so in one line. */
(function (g) {
  "use strict";
  var WORDS = { INTRUDER_ALERT: "Motion spotted", TAMPER_ALERT: "Gadget needs a check", MOTION_ARMED: "Guard turned on", MOTION_DISARMED: "Guard turned off" };
  function when(v) { var d = new Date(v); return d.getFullYear() > 2000 ? d.toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" }) : "time unknown"; }
  function onOff(v) { return v ? "ON" : "OFF"; }
  function node(tag, attrs, kids) { var n = document.createElement(tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); (kids || []).forEach(function (c) { n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); }); return n; }
  function mount(root) {
    var T = g.Tripwire;
    var out = node("pre", { class: "sec-out", id: "readout", role: "log", "aria-live": "polite" });
    var buttons = [["ARM", "Guard ON", "arm"], ["DISARM", "Guard OFF", "off"], ["STATUS", "Status", ""], ["CHECK", "Check alerts", ""]].map(function (b) { var n = node("button", { type: "button", "data-cmd": b[0], class: "sec-btn " + b[2] }, [b[1]]); n.addEventListener("click", function () { run(b[0]); }); return n; });
    var cmd = node("input", { id: "cmd", placeholder: "Type ARM, DISARM or STATUS", autocomplete: "off", autocapitalize: "characters", "aria-label": "Command" });
    var form = node("form", { class: "sec-row", id: "cmdForm" }, [cmd, node("button", { type: "submit", class: "sec-btn go" }, ["Send"])]);
    var link = node("input", { id: "link", type: "password", placeholder: "Paste the relay link (…/exec?key=…)", autocomplete: "off", "aria-label": "Relay link" });
    var setup = node("form", { class: "sec-row", id: "setupForm" }, [link, node("button", { type: "submit", class: "sec-btn go" }, ["Save"])]);
    function say(t) { out.textContent += (out.textContent ? "\n" : "") + t; out.scrollTop = out.scrollHeight; }
    // Alerts are listed the way Comms counts them (one line per incident, with its hit count); guard changes stay one line each.
    function recent() {
      var rows = T.incidents().map(function (i) { return { at: i.lastSeen, known: i.timeKnown, text: (i.kind === "tamper" ? WORDS.TAMPER_ALERT : WORDS.INTRUDER_ALERT) + (i.hitCount > 1 ? " x" + i.hitCount : "") }; });
      T.events().forEach(function (e) { if (e.event === "MOTION_ARMED" || e.event === "MOTION_DISARMED") { var t = T.timeOf(e); rows.push({ at: t.at, known: t.known, text: WORDS[e.event] }); } });
      rows.sort(function (x, y) { return x.at - y.at; }); rows = rows.slice(-5);
      say(rows.length ? rows.map(function (r) { return "  " + (r.known ? when(r.at) : "time unknown") + " \u00b7 " + r.text; }).join("\n") : "  No alerts saved.");
    }
    function report(j, sent) {
      if (!j) { say("HQ can't send orders to the tripwire right now."); return; }
      if (sent) say("Order sent. The tripwire hears it the next time it checks in.");
      if (typeof j.armed === "boolean") say("HQ order: guard " + onOff(j.armed));
      if (typeof j.deviceArmed === "boolean") say("Tripwire says: guard " + onOff(j.deviceArmed));
      say(j.deviceSeenAt ? "Last check-in: " + when(j.deviceSeenAt) : "The tripwire has not checked in yet.");
    }
    function run(raw) {
      var c = String(raw || "").trim().toUpperCase(); if (!c) return;
      say("> " + c);
      if (!T || !T.getUrl()) { say("No relay saved yet. Open Grown-up setup."); return; }
      if (c === "ARM" || c === "DISARM") T.setConfig({ armed: c === "ARM" }).then(function (j) { report(j, true); });
      else if (c === "STATUS") T.getConfig().then(function (j) { report(j); });
      // ack:false: the terminal only looks, so Comms still gets every alert.
      else if (c === "CHECK") T.sync({ force: true, ack: false }).then(function (r) { if (!r.ok) say("HQ can't reach the tripwire right now."); else recent(); });
      else say("Try ARM, DISARM or STATUS.");
    }
    form.addEventListener("submit", function (e) { e.preventDefault(); run(cmd.value); cmd.value = ""; });
    setup.addEventListener("submit", function (e) { e.preventDefault(); say(T && T.setUrl(link.value) ? "Relay saved." : "That link doesn't look right."); link.value = ""; });
    var box = node("div", { class: "sec-term" }, [out, node("div", { class: "sec-row" }, buttons), form, node("details", {}, [node("summary", {}, ["Grown-up setup"]), setup])]);
    root.appendChild(box);
    say(T && T.getUrl() ? "HQ terminal ready." : "No relay saved yet. Open Grown-up setup.");
    return { run: run };
  }
  g.SecurityTerminal = { mount: mount };
})(window);
