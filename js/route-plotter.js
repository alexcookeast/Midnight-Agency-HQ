/* Midnight Agency - Route Plotting (Wave 6).
 * Dispatch is always started FROM an agent (a call, a text chip, the Agents roster or the agent's map token).
 * Route Plotting Mode anchors on the agent's city, lights up every onward connection on the map and lets the player chain legs:
 *   - tap (touch) or hover (mouse) a lit node  -> a floating Node HUD opens beside it, listing that city's onward departures
 *   - "End Route Here" (or double-tap the node) -> commit the itinerary up to that city
 *   - tap a departure row in the HUD            -> lock in that leg AND the next, cursor moves on, keep chaining
 *   - "Charter" (1 token)                       -> skip the layover and fly that leg direct, right now
 * A compact route bar shows the chain with cumulative travel + layover time. Icons are inline monochrome SVG (currentColor).
 * Needs TransitNetwork, WorldFactbook and a CommandMap with setPlot(). */
(function (global) {
  "use strict";
  var TN = global.TransitNetwork;
  // 24x24 monochrome icons: they take the colour of the text around them.
  var PATHS = {
    flight: '<path fill="currentColor" d="M21 15.5v-1.8l-8-4.7V3.5a1.5 1.5 0 0 0-3 0V9l-8 4.7v1.8l8-2.4v4.4l-2 1.5V20l3.5-1 3.5 1v-1.5l-2-1.5v-4.4z"/>',
    rail: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l2-4M16 21l-2-4"/></g><circle cx="9" cy="14" r="1.1" fill="currentColor"/><circle cx="15" cy="14" r="1.1" fill="currentColor"/>',
    bus: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="2.5"/><path d="M3 11h18M6 20v-3M18 20v-3"/></g><circle cx="7.5" cy="14" r="1.1" fill="currentColor"/><circle cx="16.5" cy="14" r="1.1" fill="currentColor"/>',
    ferry: '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 15l2 5h14l2-5zM6 15v-5h12v5M9 10V6h6v4M12 6V3"/></g>'
  };
  var ALIAS = { train: "rail", charter: "flight" };
  function iconSvg(mode) {
    var m = ALIAS[mode] || mode; if (!PATHS[m]) m = "flight";
    return '<svg class="tx-ico tx-' + m + '" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' + PATHS[m] + "</svg>";
  }
  function label(mode) { return mode === "rail" ? "Train" : (TN.MODE_LABEL[mode] || mode); }
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] == null || attrs[k] === false) return; if (k === "class") n.className = attrs[k]; else if (k === "html") n.innerHTML = attrs[k]; else if (k === "on") Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); }); else n.setAttribute(k, attrs[k]); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function modeTag(mode) { return h("span", { class: "tx-tag", html: iconSvg(mode) + '<span class="tx-lbl">' + label(mode) + "</span>" }); }

  // start({ map, host, agent:{id,name,badge}, fromId, caseId, tokens(), startMin, onCommit(plan), onCancel(), cityName(id) })
  function start(o) {
    var map = o.map, host = o.host || map.host, from = o.fromId, startMin = o.startMin != null ? o.startMin : TN.nowMin();
    var name = o.cityName || function (id) { var p = global.WorldFactbook.findPlace(id); return p ? p.city : id; };
    var plan = TN.newPlan(from, startMin), preview = null, previewCharter = false, lastTap = { id: null, at: 0 }, closed = false;
    var bar = h("div", { class: "route-bar", id: "routeBar", role: "region", "aria-label": "Route plotter" });
    var hud = null;
    host.appendChild(bar);
    function tokensLeft() { return Math.max(0, (o.tokens ? o.tokens() : 0) - TN.summary(plan).charters - (previewCharter ? 1 : 0)); }
    function tokensFree() { return Math.max(0, (o.tokens ? o.tokens() : 0) - TN.summary(plan).charters); }

    function planWithPreview() { return preview ? TN.addLeg(plan, preview, { charter: previewCharter }) : null; }
    function drawBar() {
      var sm = TN.summary(plan), stops = [h("span", { class: "rb-stop" }, name(plan.startId))];
      plan.legs.forEach(function (l) { stops.push(h("span", { class: "rb-leg" + (l.charter ? " rb-charter" : ""), html: iconSvg(l.mode) + (l.waitMin > 0 ? '<span class="rb-wait">' + TN.fmtDur(l.waitMin) + "</span>" : "") }), h("span", { class: "rb-stop" }, name(l.toId))); });
      bar.innerHTML = "";
      bar.appendChild(h("div", { class: "rb-top" }, [
        h("b", { class: "rb-who" }, "Plot route · " + (o.agent.badge ? o.agent.badge + " " : "") + o.agent.name),
        h("span", { class: "rb-tok", id: "rbTokens", title: "Agency Charter tokens" }, "Charter tokens: " + tokensFree())
      ]));
      bar.appendChild(h("div", { class: "rb-chain" }, stops));
      bar.appendChild(h("div", { class: "rb-sum", id: "rbSum" }, plan.legs.length
        ? "Travel " + TN.fmtDur(sm.travelMin) + " · Layover " + TN.fmtDur(sm.layoverMin + sm.departureWaitMin) + " · Total " + TN.fmtDur(sm.totalMin) + " · Arrive " + TN.clockDay(sm.arriveMin, plan.startMin)
        : "Tap a lit city to see its departures. You can chain several legs."));
      if (plan.legs.length && sm.layoverMin + sm.departureWaitMin > 0) bar.appendChild(h("div", { class: "rb-note mute" }, "Waiting time counts against the suspect's clock."));
      bar.appendChild(h("div", { class: "rb-ctl" }, [
        h("button", { class: "btn pink", id: "rbGo", disabled: plan.legs.length ? null : "", on: { click: function () { commit(plan); } } }, "Send " + o.agent.name.split(" ")[0] + (plan.legs.length ? " to " + name(plan.atId) : "")),
        o.targetId && o.targetId !== plan.atId ? h("button", { class: "btn", id: "rbFast", on: { click: fastest } }, "Fastest to " + name(o.targetId)) : null,
        h("button", { class: "btn", id: "rbUndo", disabled: plan.legs.length ? null : "", on: { click: undo } }, "Undo leg"),
        h("button", { class: "btn", id: "rbCancel", on: { click: cancel } }, "Cancel")
      ]));
    }
    function nodesNow() {
      var opts = TN.options(plan);
      return opts.map(function (op) { return { id: op.toId, mode: op.mode, tier: op.toTier }; });
    }
    function refreshMap() {
      var path = plan.legs.map(function (l) { return { fromId: l.fromId, toId: l.toId, mode: l.mode, charter: l.charter }; });
      map.setPlot({ originId: plan.startId, cursorId: plan.atId, path: path, nodes: nodesNow(), activeId: preview });
      var ids = [plan.atId].concat(nodesNow().map(function (n) { return n.id; })); if (map.fitPlaces) map.fitPlaces(ids, Math.max(150, bar.offsetHeight + 24));
      placeBar(ids);
    }
    // The bar sits along the top; if a lit node would hide under it (world view, far north), it moves to the bottom edge instead.
    function placeBar(ids) {
      bar.classList.remove("rb-bottom"); if (!map.screenPos) return;
      var bh = bar.offsetHeight + 12, hh = host.clientHeight, under = false, underBottom = false;
      ids.forEach(function (id) { var pt = map.screenPos(id); if (!pt) return; if (pt.y < bh + 14) under = true; if (pt.y > hh - bh - 14) underBottom = true; });
      if (under && !underBottom) bar.classList.add("rb-bottom");
    }
    function closeHud() { if (hud) { hud.remove(); hud = null; } preview = null; previewCharter = false; map.setPlot && map.setPlot({ activeId: null, keep: true }); }
    function placeHud() {
      if (!hud || !preview || !map.screenPos) return;
      var pt = map.screenPos(preview); if (!pt) return;
      var hw = host.clientWidth, hhh = host.clientHeight, w = hud.offsetWidth || 300, ht = hud.offsetHeight || 220;
      var left = pt.x + 24 + w > hw - 8 ? pt.x - 24 - w : pt.x + 24;
      var top = Math.max(60, Math.min(hhh - ht - 8, pt.y - ht / 2));
      hud.style.left = Math.max(8, left) + "px"; hud.style.top = top + "px";
    }
    function fmtLeg(l) { return TN.clockDay(l.departMin, plan.startMin) + " → " + TN.clockDay(l.arriveMin, plan.startMin) + " · " + TN.fmtDur(l.durMin); }
    function openHud(id) {
      var base = plan, toLeg = TN.options(base).filter(function (x) { return x.toId === id; })[0];
      if (!toLeg) return;
      if (preview !== id) previewCharter = false;
      preview = id;
      map.setPlot({ activeId: id, keep: true });
      var leg = previewCharter ? toLeg.charter : toLeg.scheduled, after = TN.addLeg(base, id, { charter: previewCharter });
      if (hud) hud.remove();
      hud = h("div", { class: "node-hud", id: "nodeHud", role: "dialog", "aria-label": "Departures from " + name(id) });
      hud.appendChild(h("div", { class: "nh-head" }, [h("b", { class: "nh-name" }, name(id)), h("span", { class: "mute" }, "Tier " + TN.tierOf(id) + " · " + TN.TIER_NAME[TN.tierOf(id)])]));
      hud.appendChild(h("div", { class: "nh-arrive", id: "nhArrive" }, [modeTag(leg.mode), h("span", null, " " + fmtLeg(leg)),
        leg.waitMin > 0 ? h("div", { class: "nh-wait", id: "nhWait" }, "Layover: wait " + TN.fmtDur(leg.waitMin) + " for this departure") : h("div", { class: "nh-wait ok" }, leg.charter ? "Charter: leaves right now, no layover" : "No layover: leaves right away")]));
      var chBtn = h("button", { class: "btn nh-charter" + (previewCharter ? " on" : ""), id: "nhCharter", "aria-pressed": previewCharter ? "true" : "false", disabled: (previewCharter || tokensFree() > 0) ? null : "",
        on: { click: function () { previewCharter = !previewCharter; openHud(id); } } }, previewCharter ? "Charter on (1 token)" : "Charter flight (1 token)");
      hud.appendChild(chBtn);
      hud.appendChild(h("button", { class: "btn pink nh-end", id: "nhEnd", on: { click: function () { commit(after); } } }, "End Route Here"));
      var outs = after ? TN.options(after) : [];
      hud.appendChild(h("div", { class: "nh-h" }, outs.length ? "Keep going from " + name(id) : "No onward departures"));
      var list = h("div", { class: "nh-list", id: "nhList" });
      outs.forEach(function (op) {
        var l = op.scheduled;
        list.appendChild(h("div", { class: "nh-rowwrap" }, [
          h("button", { class: "nh-row", "data-to": op.toId, on: { click: function () { lock(id, op.toId, false); } } }, [
            h("span", { class: "nh-rt" }, [modeTag(op.mode), h("b", null, " " + name(op.toId))]),
            h("span", { class: "nh-rd mute" }, fmtLeg(l) + (l.waitMin > 0 ? " · wait " + TN.fmtDur(l.waitMin) : ""))
          ]),
          h("button", { class: "nh-rc", "data-charter-to": op.toId, "aria-label": "Charter to " + name(op.toId), disabled: tokensLeft() > 0 ? null : "", on: { click: function () { lock(id, op.toId, true); } } }, "Charter")
        ]));
      });
      hud.appendChild(list);
      hud.appendChild(h("button", { class: "nh-x", id: "nhClose", "aria-label": "Close departures", on: { click: closeHud } }, "×"));
      host.appendChild(hud); placeHud();
    }
    // lock the leg to `id` (with its current charter choice) and the leg id -> next, cursor moves to next
    function lock(id, next, charterNext) {
      var a = TN.addLeg(plan, id, { charter: previewCharter }); if (!a) return;
      var b = TN.addLeg(a, next, { charter: charterNext }); if (!b) return;
      closeHud(); plan = b; drawBar(); refreshMap();
    }
    function undo() { if (!plan.legs.length) return; closeHud(); var legs = plan.legs.slice(0, -1), np = TN.newPlan(plan.startId, plan.startMin); legs.forEach(function (l) { np = TN.addLeg(np, l.toId, { charter: l.charter }); }); plan = np; drawBar(); refreshMap(); }
    function fastest() {
      var p = o.targetId ? TN.fastestPlan(plan.atId, o.targetId, plan.atMin) : null; if (!p) return;
      closeHud(); var np = plan; p.legs.forEach(function (l) { np = TN.addLeg(np, l.toId, { charter: false }) || np; }); plan = np; drawBar(); refreshMap();
    }
    function commit(p) {
      if (closed || !p || !p.legs.length) return;
      closed = true; teardown(); o.onCommit(p);
    }
    function cancel() { if (closed) return; closed = true; teardown(); if (o.onCancel) o.onCancel(); }
    function teardown() { if (hud) hud.remove(); hud = null; bar.remove(); map.setPlot(null); if (map.onView) map.onView(null); }
    // node events from the map: single tap or hover -> HUD; second quick tap on the same node -> commit up to it
    function onNode(id, ev) {
      if (closed) return;
      if (ev && ev.hover) { if (preview !== id) openHud(id); return; }
      var now = Date.now();
      if (lastTap.id === id && now - lastTap.at < 500 && hud && preview === id) { var after = TN.addLeg(plan, id, { charter: previewCharter }); lastTap = { id: null, at: 0 }; if (after) commit(after); return; }
      lastTap = { id: id, at: now };
      openHud(id);
    }
    function onBlank() { if (hud) closeHud(); }
    map.onView(placeHud);
    map.setPlotHandlers({ onNode: onNode, onBlank: onBlank });
    drawBar(); refreshMap();
    if (o.targetId) { /* the case target is only a suggestion: "Fastest to ..." is one tap away */ }
    return { cancel: cancel, plan: function () { return plan; }, bar: bar, hud: function () { return hud; }, openHud: openHud, onNode: onNode };
  }
  global.RoutePlotter = { start: start, icon: iconSvg, label: label, modeTag: modeTag };
})(typeof window !== "undefined" ? window : globalThis);
