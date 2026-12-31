/* Midnight Agency - Command Desk (unified player dashboard + case desk).
   Layout (landscape): top-left live map (~2/3), top-right Location Intel & Forecast (~1/3),
   bottom-left case feed, bottom-right Country board / Agents / Warrant / Labs.
   Needs: ma-config, world-factbook, crime-generator, suspect-generator, agent-roster, case-engine,
   warrant-engine, spycraft-factbook, map-geo, command-map, intel-card, minigame-slots. */
(function () {
  "use strict";
  var MA = window.MidnightAgencyConfig, CE = window.CaseEngine, WE = window.WarrantEngine, AR = window.AgentRoster, WF = window.WorldFactbook;
  var SF = window.SpycraftFactbook, CM = window.CommandMap, IC = window.IntelCard, MG = window.MapGeo, SLOTS = window.MinigameSlots;
  if (!MA.requireGate()) return;

  var query = new URLSearchParams(location.search);
  var SPEED = Math.max(1, Number(query.get("speed")) || 1);   // dev: divides travel time and speeds the case clock
  var HQ = { lat: 45.27, lon: -66.06, city: "Saint John" };    // player's home base, map pin only

  var roster = null, countries = {}, state = null, map = null, intel = null, intelKey = null;
  var view = { caseId: null, tab: "board", selected: null, facts: {}, dismissed: {}, mapPlace: null, ringed: {}, drawer: false, openThread: null, pick: null, stage: "map", sceneAgent: null, autoScene: {}, wx: {}, heroes: {} };
  var CA = window.CommsAudio, CN = window.CrumpledNotes;
  var soundOn = readSound();

  // ------------------------------------------------------------------ helpers
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") n.className = attrs[k];
      else if (k === "on") Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); });
      else if (k === "disabled") { if (attrs[k]) n.setAttribute("disabled", ""); }
      else n.setAttribute(k, attrs[k]);
    });
    (function add(list) {
      [].concat(list == null ? [] : list).forEach(function (c) {
        if (c == null || c === false) return;
        if (Array.isArray(c)) { add(c); return; }
        n.appendChild(typeof c === "string" || typeof c === "number" ? document.createTextNode(String(c)) : c);
      });
    })(kids);
    return n;
  }
  function $(id) { return document.getElementById(id); }
  function sfx(kind) { if (soundOn && window.CommsAudio && window.CommsAudio.sfx) window.CommsAudio.sfx(kind); }
  function place(id) { return WF.findPlace(id); }
  function cityName(id) { var p = place(id); return p ? p.city : id; }
  // Wave 14: remember the cities of recent cases so new cases rotate through the whole world.
  function recentIds() { try { return JSON.parse(localStorage.getItem("ma.recentPlaces") || "[]"); } catch (e) { return []; } }
  function noteRecent(ids) { try { localStorage.setItem("ma.recentPlaces", JSON.stringify(recentIds().concat(ids || []).slice(-30))); } catch (e) {} }
  // Wave 55: parts of the world the rank has opened (js/region-unlocks.js). null = no limit.
  function openRegions() { return CLASSIC || !window.MAPlayers || !window.RegionUnlocks ? null : window.RegionUnlocks.topUp(window.MAPlayers.unlocks(MA), WF.PLACES); }
  function openPlaces() { var open = openRegions(); return open ? WF.PLACES.filter(function (p) { return window.RegionUnlocks.allows(p, open); }) : WF.PLACES; }
  // Wave 57: say so on screen while a GM / dev region preview is on, with one tap back to her rank.
  function showPreviewBadge() {
    var R = window.RegionUnlocks; if (!R || CLASSIC) return;
    var q = new URLSearchParams(location.search), url = q.get("dev") === "1" ? R.parsePreview(q.get("regions")) : null, list = url || R.parsePreview(MA.read().regionPreview);
    if (!list) return;
    var b = document.createElement("button"); b.type = "button"; b.id = "regionPreviewBadge";
    b.textContent = "Testing: " + (list.length === R.ALL.length ? "every region" : list.join(", ")) + (R.topUp(list, WF.PLACES).length > list.length ? " (plus " + R.topUp(list, WF.PLACES).filter(function (r) { return list.indexOf(r) < 0; }).join(", ") + ": too few cities alone)" : "") + " · Follow her rank";
    b.style.cssText = "position:fixed;top:4px;left:50%;transform:translateX(-50%);z-index:9999;min-height:44px;padding:6px 14px;border-radius:12px;border:2px solid #f59e0b;background:#12192a;color:#f4efe2;font:700 14px system-ui,sans-serif;cursor:pointer";
    b.onclick = function () { MA.write({ regionPreview: "" }); q.delete("regions"); var s = q.toString(); location.replace(location.pathname + (s ? "?" + s : "")); };
    document.body.appendChild(b);
  }
  showPreviewBadge();
  // cities in closed regions are only drawn faintly: no lock icons, names or messages
  var lockKey = null;
  function markLocked() {
    if (!map || !map.setLocked) return;
    var open = openRegions(); if (!open) return;
    if (lockKey === open.join()) return; lockKey = open.join();
    map.setLocked(WF.PLACES.concat(WF.extraPlaces ? WF.extraPlaces() : []).filter(function (p) { return open.indexOf(p.region) < 0; }).map(function (p) { return p.id; }));
  }
  function ctx() {
    return {
      now: Date.now(), rng: Math.random, rankLevel: MA.rankLevel(MA.read()), roster: roster, recentPlaceIds: recentIds(),
      // Race pacing: in mission mode the suspect's clock runs as fast as the world-clock travel is compressed, so a route
      // choice really costs clock. (?speed=N dev mode and real-time mode keep the old 1:1 clock.)
      timeScale: SPEED * (SPEED === 1 && MA.timeMode() !== "real" && window.TransitNetwork ? window.TransitNetwork.CRIME_COMPRESS : 1), travelScale: SPEED, timeMode: MA.timeMode(),
      facts: function (p) { return countries[p.iso2] || null; },
      // the field flow: clues that can be checked in the Factbook, familiar countries first, and a short list to choose from at low rank
      noClueKinds: CLASSIC ? null : ["climate", "terrain"],
      noEscalate: !CLASSIC,
      phrasebook: !CLASSIC,   // no race against the clock: the suspect does not slip away while she reads
      placeOk: CLASSIC || !window.Familiarity ? null : function (p) { var l = MA.rankLevel(MA.read()); return window.Familiarity.level(p.iso2) <= (l >= 5 ? 3 : l >= 3 ? 2 : 1); },
      decoys: CLASSIC ? null : { 1: 2, 2: 3, 3: 4 },
      regions: openRegions()
    };
  }
  function readSound() { try { return localStorage.getItem("ma_desk_sound") !== "off"; } catch (e) { return true; } }
  function writeSound(v) { try { localStorage.setItem("ma_desk_sound", v ? "on" : "off"); } catch (e) {} }
  function save() { CE.save(state); }
  function curCase() { return state && CE.getCase(state, view.caseId); }
  function mmss(ms) {
    var s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
    return h ? h + "h " + m + "m" : m + "m " + ("0" + (s % 60)).slice(-2) + "s";
  }
  // Wave 14: distance is told, not timed. Never a raw seconds or minutes count in a prompt; the animated arc on the map and Sofia's words carry it.
  function kmBetween(a, b) { var R = 6371, rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad, h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) * Math.sin(dLon / 2); return 2 * R * Math.asin(Math.sqrt(h)); }
  function tripKm(fromId, plan) { var km = 0, prev = place(fromId); (plan && plan.legs || []).forEach(function (l) { var t = place(l.toId); if (prev && t) km += kmBetween(prev, t); prev = t; }); return km; }
  // no doubled full stops after "Washington D.C." or after a line that already ends in "!"
  function headingLine(who, city, word) { return who + " is heading to " + city.replace(/\.$/, "") + ". " + word + (/[.!?]$/.test(word) ? "" : "."); }
  function flightWord(km, short) {
    if (km <= 0) return short ? "Right here" : "Sofia is already here";
    if (km < 1800) return short ? "Short hop" : "Short hop from here";
    if (km < 6000) return short ? "Medium flight" : "A solid flight ahead";
    return short ? "Long haul" : "Long-haul flight: wheels up!";
  }
  function dur(min) { if (min <= 0) return "no time"; if (min < 1.5) return Math.max(5, Math.round(min * 60 / 5) * 5) + " sec"; return min >= 90 ? Math.floor(min / 60) + "h " + ("0" + Math.round(min % 60)).slice(-2) + "m" : Math.max(1, Math.round(min)) + " min"; }

  // Wave 17: all voice goes through VoicePlayer (pre-baked clip first, "Comms Down" speechSynthesis fallback). Old direct path kept as a safety net.
  var voicesOn = (function () { try { return localStorage.getItem("ma_voices") !== "off"; } catch (e) { return true; } })();
  var lastSaid = { text: "", at: 0 };
  function speak(agentId, text) {
    if (!soundOn || !voicesOn) return;
    if (lastSaid.text === text && Date.now() - lastSaid.at < 3000) return;   // the same line twice in a row is an echo
    lastSaid = { text: text, at: Date.now() };
    var VP = window.VoicePlayer; if (VP) { var def0 = AR.byId(agentId) || {}; VP.say({ role: "sofia", agentId: agentId, text: text, prefer: def0.prefer }); return; }
    if (!window.speechSynthesis) return;
    try { var u = new SpeechSynthesisUtterance(text); u.lang = "en-US"; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch (e) {}
  }
  // Wave 59: new messages from Sofia are read out in her comm panel. Lines she has just said on screen are not repeated.
  var voiced = null;
  function sofiaMsgs() { return CE.allComms(state).filter(function (m) { return m.from && m.from.id === PARTNER_ID; }); }
  function markVoiced() { if (voiced) sofiaMsgs().forEach(function (m) { voiced[m.id] = true; }); }
  function spoken(m) { var lines = String(m.body || "").split("\n"), pick = lines.filter(function (l) { return /^(Details|Observation):/.test(l); }); return (pick.length ? pick : lines).join(" ").replace(/(Details|Observation):\s*/g, ""); }
  function voiceSofiaComms() {
    if (!voiced) { voiced = {}; markVoiced(); return; }   // old messages wait quietly in Comms
    var fresh = sofiaMsgs().filter(function (m) { return m.state === "new" && m.channel !== "call" && !voiced[m.id]; });
    if (!fresh.length || !soundOn || !voicesOn || popupBusy() || document.querySelector("#layer .veil")) return;
    var now = window.VoicePlayer && window.VoicePlayer.current ? window.VoicePlayer.current() : null;
    if (now && now.speaking) return;
    markVoiced(); speak(PARTNER_ID, spoken(fresh[0]));   // newest first
  }
  var toastTimer = null;
  function toast(text) {
    var old = $("toast"); if (old) old.remove();
    var t = el("div", { class: "toast", id: "toast", role: "status" }, text);
    document.body.appendChild(t);
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.remove(); }, 4200);
  }
  function getJSON(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url); return r.json(); }); }

  function load() {
    var isos = {}; WF.PLACES.forEach(function (p) { isos[p.iso2] = true; }); (CE.CODE_TWINS || []).forEach(function (iso) { isos[iso] = true; });
    return Promise.all([
      getJSON("data/suspects.json"), getJSON("data/crime-rings.json"),
      Promise.all(Object.keys(isos).map(function (iso) {
        return getJSON("data/countries/" + iso.toLowerCase() + ".json").then(function (c) { countries[iso] = CE.factsFromCountry(c, { iso2: iso }); }).catch(function () {});
      })),
      getJSON("data/factbook-index.json").then(function (i) { SF.registerCountryIndex(i); return i; }).catch(function () { return null; }),
      window.Timezones ? window.Timezones.load().catch(function () {}) : null,
      window.FactbookLinks ? window.FactbookLinks.load().catch(function () { return null; }) : null,
      window.MapCities ? window.MapCities.load().catch(function () { return []; }) : [],
      MG.load("data/geo/land.json").catch(function () { return null; }),
      MG.loadOverlays ? MG.loadOverlays().catch(function () { return null; }) : null,
      window.LocalGeo ? window.LocalGeo.load().catch(function () { return null; }) : null
    ]).then(function (r) {
      // every capital + major city becomes a place agents can be sent to (never a case scene)
      try {
        var idx = r[3] && r[3].countries, rows = r[6] || [];   // r[5] is the Factbook links table
        if (idx && rows.length && WF.registerExtraPlaces) WF.registerExtraPlaces(window.MapCities.toPlaces(rows, idx, window.Timezones, WF.PLACES));
        // transit tiers use the map-city sizes; the network itself is built once, when the browser is idle
        if (window.TransitNetwork) { window.TransitNetwork.setRows(rows); (window.requestIdleCallback || function (f) { return setTimeout(f, 600); })(function () { try { window.TransitNetwork.ensure(); } catch (e) {} }); }
      } catch (e) {}
      if (CE.setTraitSchema) CE.setTraitSchema(r[0]);
      roster = Object.assign({}, r[0], { crimeRings: Object.assign({}, r[0].crimeRings, r[1].crimeRings) });
    });
  }

  // ------------------------------------------------------------------ actions
  // Wave 17: Sofia's stop banter. It lives on her bottom status card (view.banter), never opens a popup and never pauses the clocks.
  // It describes the city she is standing in, so it cannot point at the suspect's next stop.
  var BANTER_MS = 14000, banterTimer = null;
  function stopBanter(agentId, placeId, visits) {
    var D = window.Dialogue; if (!D) { speak(agentId, "I'm in " + cityName(placeId) + ". Where should I look?"); return; }
    if (!view.banter) view.banter = {}; view.bn = (view.bn || 0) + 1;
    var b = D.banter(placeId, cityName(placeId), agentId + ":" + (view.caseId || ""), view.bn, visits);
    view.banter[agentId] = { text: b.text, kind: b.kind, placeId: placeId, at: Date.now() };
    // chatter yields to a fresh clue line: if the City Scene is about to read one out, the banter stays on the card as text only
    var at = view.banter[agentId].at; setTimeout(function () { if (!(view.sceneSpokeAt && view.sceneSpokeAt >= at)) speak(agentId, b.text); }, 80);
    renderRoster(); clearTimeout(banterTimer); banterTimer = setTimeout(function () { if (state) renderRoster(); }, BANTER_MS + 50);
  }
  function runTick(quiet) {
    if (!state) return;
    var evs = CE.tick(state, ctx());
    if (evs.length) {
      save();
      evs.forEach(function (e) {
        if (e.type === "deadend" && AP && e.placeId) { var cc = CE.getCase(state, e.caseId); if (cc && AP.checkDecoy(cc, e.placeId)) { var df = AR.byId(e.agentId); speak(e.agentId, window.Dialogue.line("sofiaFalseLead", { city: cityName(e.placeId) })); e.text = (df ? df.name.split(" ")[0] : "Sofia") + " checked " + cityName(e.placeId) + ": a false lead."; } }
        if (e.type === "deadend" && !CLASSIC && e.placeId) { var wc = CE.getCase(state, e.caseId); if (wc && wc.progress >= 0) { wc.ruledOut[e.placeId] = true; save(); speak(e.agentId, window.Dialogue.line("sofiaWrongCity", { city: cityName(e.placeId) })); view.wrongCity = e.placeId; } }
        if (e.type === "arrived") { var priorVisits = CE.visitCount ? CE.visitCount(state, e.placeId) : null; CE.noteVisit(state, e.placeId); arrivalFor(e.placeId); stopBanter(e.agentId, e.placeId, priorVisits); plotEvent("arrive", { placeId: e.placeId }); }
        if (!quiet && !(!CLASSIC && (e.type === "arrived" || e.type === "deadend"))) toast(e.text);   // Sofia tells us herself
      });
      var here = !CLASSIC && evs.filter(function (e) { return (e.type === "arrived" || (e.type === "deadend" && view.wrongCity)) && e.caseId === view.caseId; })[0];
      view.wrongCity = null;
      if (here && view.stage === "map" && !$("layer").firstChild && !travel && !plotter && !view.drawer) { view.sceneAgent = here.agentId; view.stage = "scene"; }
      render();
    }
  }
  // The Chief's briefing comes first: until it has been heard (or skipped on purpose) no mission can be taken.
  function briefingPending() {
    var m = MA.read(), p = m.player || {};
    return !!(window.Onboarding && Onboarding.plan(m).kind && !p.onboarded && !CE.activeCases(state).length && !p.stars && !p.solved);
  }
  function briefingGate() {
    var box = el("div", null);
    function ask() {
      box.innerHTML = ""; box.appendChild(el("div", null, [
        el("h1", null, "The Chief is waiting"), el("div", { style: "font-size:17px;line-height:1.5" }, "You have not heard the Chief's briefing yet. It only takes a minute and it shows you how to catch a suspect."),
        el("div", { style: "display:flex;gap:8px;margin-top:14px;flex-wrap:wrap" }, [
          el("button", { class: "btn pink", id: "gateCall", style: "flex:1", on: { click: function () { closeLayer(); startOnboarding(true); } } }, "Take the Chief's call"),
          el("button", { class: "btn", id: "gateSkip", on: { click: confirmSkip } }, "Skip briefing")])]));
    }
    function confirmSkip() {
      box.innerHTML = ""; box.appendChild(el("div", null, [
        el("h1", null, "Skip the briefing?"), el("div", { style: "font-size:17px;line-height:1.5" }, "You will go straight to your first case without the training."),
        el("div", { style: "display:flex;gap:8px;margin-top:14px;flex-wrap:wrap" }, [
          el("button", { class: "btn", id: "gateBack", style: "flex:1", on: { click: ask } }, "Go back"),
          el("button", { class: "btn gold", id: "gateSkipYes", on: { click: function () { MA.writePlayer({ onboarded: true }); closeLayer(); newCase(); } } }, "Yes, skip it")])]));
    }
    ask(); openLayer(el("div", { class: "sheet", id: "obGate" }, box));
  }
  // Wave 39: with no open case the Chief rings with a new file instead of an empty "No open cases" card. Answer opens the case the usual way
  // (briefing, voice, first lead). Later files the case straight into Case and drops the Chief's note in Comms with one unread dot.
  // It is a normal popup: it waits for any other popup, takes the single slot and pauses the clocks.
  function scheduleChiefOffer() {
    if (view.chiefOffered || view.chiefOfferTimer || CLASSIC || query.get("chief") === "0") return;        // chief=0: test switch, like counter=0
    view.chiefOfferTimer = setTimeout(function () {
      view.chiefOfferTimer = 0;
      if (curCase() || view.chiefOffered) return;
      if (popupBusy() || document.querySelector("#layer .veil")) { scheduleChiefOffer(); return; }
      view.chiefOffered = true; view.chiefOfferAt = Date.now(); chiefOfferPopup();
    }, 900);
  }
  // safety net: if the call was cleared some other way (a layer wipe), ring again after a few seconds so there is always a way to start a case
  function chiefOfferWatch() {
    if (CLASSIC || !view.chiefOffered || curCase() || $("chiefOffer") || view.chiefOfferTimer) return;
    if (Date.now() - (view.chiefOfferAt || 0) > 8000) { view.chiefOffered = false; scheduleChiefOffer(); }
  }
  function chiefOfferPopup() {
    var line = "A new case just came in. Do you have a minute?";
    openLayer(el("div", { class: "sheet", id: "chiefOffer", role: "alertdialog", "aria-label": "Call from the Chief" }, [
      el("div", { class: "cc-top" }, [el("span", { class: "cc-ico", "aria-hidden": "true" }, castFace("chief", "idle") || ico("phone", 22)), el("div", null, [el("b", null, "The Chief"), el("div", { class: "mute" }, "Incoming call")])]),
      el("div", { class: "cc-body", id: "chiefOfferBody" }, line),
      el("div", { style: "display:flex;gap:8px;margin-top:12px" }, [
        el("button", { class: "btn pink big", id: "chiefOfferAnswer", style: "flex:1", on: { click: function () { closeLayer(); newCase(); } } }, "Answer"),
        el("button", { class: "btn big", id: "chiefOfferLater", style: "flex:1", on: { click: function () { closeLayer(); fileCaseForLater(); } } }, "Later")
      ])
    ]));
    chiefSpeak(line);
    var v = document.querySelector("#layer .veil"); if (v) v.addEventListener("click", function (e) { if (e.target === v) e.stopImmediatePropagation(); }, true);   // a stray tap outside must not strand the player with no way to start a case
    var a = $("chiefOfferAnswer"); if (a) a.focus();
  }
  function fileCaseForLater() {
    if (briefingPending() || CE.activeCases(state).length >= CE.RULES.maxActiveCases) { setTimeout(function () { view.chiefOffered = false; if (!curCase()) scheduleChiefOffer(); }, 45000); return; }   // first-time players still owe the briefing: the Chief calls again in a minute
    var created = CE.createCase(state, ctx(), {});
    view.caseId = created.id; view.tab = "board"; view.selected = null; noteRecent(created.route);
    // createCase already files the Chief's "New case file" email in Comms, unread: that is the one dot
    save(); render();
  }
  function newCase() {
    if (briefingPending()) { if (obRing) { closeLayer(); obRing = null; } briefingGate(); return; }
    if (CE.activeCases(state).length >= CE.RULES.maxActiveCases) { toast("Three open cases is plenty. Solve one first!"); return; }
    var created = CE.createCase(state, ctx(), {});
    view.caseId = created.id; view.tab = "board"; view.selected = null; noteRecent(created.route);
    save(); render();
    if (map) map.focusPlace(created.route[0]);
    plotEvent("caseStart", {});
    var pp = MA.read().player || {};
    if (window.DossierBrief && !(pp.stars > 0 || pp.solved > 0) && !view.firstBriefed) { view.firstBriefed = true; showBrief(created, "Your first mission"); } else if (!view.training) chiefBeat("caseOpen", created.id);   // new players get the paced briefing automatically
  }
  // Estimate for the chooser / brief: the fastest scheduled chain in race time (minutes before the ?speed divider).
  function tripFor(agent, target) {
    var from = place(agent.stationPlaceId), t = AR.planTrip(from, target, MA.timeMode()), TN = window.TransitNetwork;
    if (from && target && from.id === target.id) return { legs: [], totalMinutes: 0, mode: t.mode };
    if (TN) { try { var p = TN.fastestPlan(from.id, target.id, TN.nowMin()); if (p) return { legs: t.legs, totalMinutes: TN.worldToMs(TN.summary(p).totalMin, MA.timeMode(), 1) / 60000, mode: t.mode }; } catch (e) {} }
    return t;
  }
  // Wave 11: the game centres on one partner (CE.partnerIds). Extra agents in an older save stay in the save but sit out.
  function crew() { return CE.partnerIds(state).map(function (k) { return state.agents[k]; }).filter(Boolean); }
  function idleAgents() { return crew().filter(function (a) { return a.status !== "traveling"; }); }
  function fastest(target) {
    var idle = idleAgents();
    idle.sort(function (a, b) { return tripFor(a, target).totalMinutes - tripFor(b, target).totalMinutes; });
    return idle;
  }
  function legsText(trip) {
    if (!trip.legs.length) return "a quick look around";
    var names = [cityName(trip.legs[0].fromId)].concat(trip.legs.map(function (l) { return cityName(l.toId); }));
    return names.join(" to ");
  }
  // Plot Route always starts from an agent. send() is used by the case board: pick the agent, then plot (the place is only a suggestion).
  var plotter = null;
  function send(caseId, placeId) {
    var c = CE.getCase(state, caseId);
    if (!c) { toast("Take a case first, then plot a route."); return; }
    var target = place(placeId), idle = fastest(target);
    if (!idle.length) { toast("All your agents are busy travelling."); return; }
    function go(agent) {
      if (agent.stationPlaceId === placeId) { dispatchHere(c, agent); return; }      // already there: no route to plot, no waiting
      startPlot(agent.id, placeId);
    }
    if (idle.length === 1) go(idle[0]); else chooseAgent(idle, target, go);
  }
  // Agent is already in the destination city: resolve at once.
  function dispatchHere(c, agent) {
    var r = CE.dispatchAgent(state, ctx(), { caseId: c.id, agentId: agent.id, toPlaceId: agent.stationPlaceId });
    if (!r.ok) { toast("Could not send " + AR.byId(agent.id).name + "."); return; }
    save(); runTick(true); render(); toast(AR.byId(agent.id).name.split(" ")[0] + " is already here. Take a look around!");
  }
  function startPlotAdvanced(agentId, targetId) {
    var c = curCase(), a = state && state.agents[agentId], d = AR.byId(agentId);
    if (!a || !d) return;
    closeSide(); cancelTravel();
    if (!c) { toast("Take a case first, then plot a route."); return; }
    if (a.status === "traveling") { toast(d.name + " is already on the way."); return; }
    if (!window.RoutePlotter || !window.TransitNetwork || !map) { toast("The route map is not ready yet."); return; }
    closeLayer(); if (view.drawer) closeDrawer();
    setStage("map");
    if (plotter) plotter.cancel();
    map.closeCard(); map.focusPlace(a.stationPlaceId);
    plotter = window.RoutePlotter.start({
      map: map, host: $("map"), agent: { id: agentId, name: d.name, badge: d.badge }, fromId: a.stationPlaceId, caseId: c.id, targetId: targetId || null,
      tokens: function () { return MA.charterTokens(); }, cityName: cityName,
      onCancel: function () { plotter = null; },
      onCommit: function (plan) {
        plotter = null;
        var r = CE.dispatchAgent(state, ctx(), { caseId: c.id, agentId: agentId, toPlaceId: plan.atId, itinerary: plan });
        if (!r.ok) { toast(r.reason === "no-lead" ? noLead(plan.atId) : r.reason === "no-tokens" ? "Not enough Charter tokens for that route." : "Could not send " + d.name + "."); render(); return; }
        save();
        toast(headingLine(d.name.split(" ")[0], cityName(plan.atId), flightWord(tripKm(a.stationPlaceId, plan)) + (r.chartersSpent ? " (charter used)" : "")));
        render(); maybeCounter("transit");
      }
    });
  }
  // ---- Wave 11: tap-a-city travel. Tap a city on the map (or arrive here with a suggested one), check the docked card, press SEND.
  // Routing is automatic: the fastest scheduled chain from TransitNetwork, however many hops. "Custom route" opens the old leg-by-leg plotter.
  var travel = null;   // { agentId, destId, plan }
  function autoPlan(fromId, toId) {
    var TN = window.TransitNetwork; if (!TN || !fromId || !toId || fromId === toId) return null;
    try {
      var t0 = TN.nowMin(), p = TN.fastestPlan(fromId, toId, t0); if (!p || !p.legs || !p.legs.length) return null;
      var np = TN.newPlan(fromId, t0);
      p.legs.forEach(function (l) { if (np) np = TN.addLeg(np, l.toId, { charter: false }) || np; });
      return np && np.atId === toId ? np : null;
    } catch (e) { return null; }
  }
  function startPlot(agentId, targetId, opts) {
    if (opts && opts.advanced) { startPlotAdvanced(agentId, targetId); return; }
    var c = curCase(), a = state && state.agents[agentId], d = AR.byId(agentId);
    if (!a || !d) return;
    if (!c) { toast("Take a case first, then choose where to go."); return; }
    if (a.status === "traveling") { toast(d.name + " is already on the way."); return; }
    if (!window.TransitNetwork || !map) { toast("The map is not ready yet."); return; }
    closeLayer(); if (view.drawer) closeDrawer();
    if (plotter) plotter.cancel();
    map.closeCard(); map.focusPlace(a.stationPlaceId);
    closeSide(); view.stage = "map"; travel = { agentId: agentId, destId: null, plan: null };
    renderStage();
    if (targetId) pickDest(targetId); else renderTravelDock();
  }
  function pickDest(id) {
    if (!travel || !state.agents[travel.agentId]) return;
    var a = state.agents[travel.agentId];
    travel.destId = id; travel.plan = id === a.stationPlaceId ? null : autoPlan(a.stationPlaceId, id);
    if (map && map.fitPlaces && id !== a.stationPlaceId) map.fitPlaces([a.stationPlaceId, id], 70);
    renderTravelDock();
  }
  function cancelTravel() { if (!travel) return; travel = null; renderTravelDock(); }
  function sendTravel() {
    var c = curCase(); if (!travel || !c) return;
    var a = state.agents[travel.agentId], d = AR.byId(travel.agentId), first = d.name.split(" ")[0], destId = travel.destId, plan = travel.plan;
    if (!destId) return;
    if (a.status === "traveling") { toast(d.name + " is already on the way."); cancelTravel(); return; }
    if (destId === a.stationPlaceId) { cancelTravel(); dispatchHere(c, a); return; }
    if (!plan) { toast("No route found yet. Try another city."); return; }
    var r = CE.dispatchAgent(state, ctx(), { caseId: c.id, agentId: a.id, toPlaceId: plan.atId, itinerary: plan });
    if (!r.ok) { toast(r.reason === "no-lead" ? noLead(plan.atId) : "Could not send " + d.name + "."); return; }
    travel = null; save(); sfx("click");
    toast(headingLine(first, cityName(plan.atId), flightWord(tripKm(a.stationPlaceId, plan))));
    view.stage = "map"; render();
    maybeCounter("transit");
  }
  function noLead(placeId) { return window.Dialogue.line("coachNoLead", { city: cityName(placeId) }); }
  function renderTravelDock() {
    var dock = $("travelDock"); if (!dock) return;
    var mh = map && map.host; if (mh) mh.classList.toggle("cm-travel", !!travel);
    var dk = document.querySelector(".desk"); if (dk) dk.classList.toggle("travelling", !!travel);   // one focus: while choosing a destination the map gets the room
    dock.innerHTML = "";
    if (!travel || !state) { dock.hidden = true; return; }
    var a = state.agents[travel.agentId], d = AR.byId(travel.agentId); if (!a || !d) { travel = null; dock.hidden = true; return; }
    var first = d.name.split(" ")[0], dest = travel.destId ? place(travel.destId) : null, TN = window.TransitNetwork, RP = window.RoutePlotter, plan = travel.plan, canSend = false, info;
    if (!dest) info = el("div", { class: "td-hint", id: "tdHint" }, "Tap a city on the map to choose where " + first + " goes.");
    else if (dest.id === a.stationPlaceId) { canSend = true; info = el("div", { class: "td-hint", id: "tdHint" }, first + " is already in " + dest.city + ". Press SEND to look around."); }
    else if (!plan) info = el("div", { class: "td-hint", id: "tdHint" }, "No route to " + dest.city + " yet. Try another city.");
    else {
      canSend = true;
      var sm = TN.summary(plan), seen = {}, modes = plan.legs.map(function (l) { return l.mode; }).filter(function (m) { var k = RP.label(m); if (seen[k]) return false; seen[k] = 1; return true; });
      var via = plan.legs.slice(0, -1).map(function (l) { return cityName(l.toId); });
      info = el("div", { class: "td-info", id: "tdInfo" }, [
        modes.map(function (m) { return RP.modeTag(m); }),
        el("span", { id: "tdHops" }, plan.legs.length === 1 ? "Direct" : via.length + (via.length === 1 ? " stop" : " stops") + " on the way: " + via.join(", ")),
        el("span", { id: "tdTime" }, flightWord(tripKm(a.stationPlaceId, plan))),
        el("span", { id: "tdLand" }, "Lands " + TN.clock12(sm.arriveMin))
      ]);
    }
    dock.hidden = false;
    dock.appendChild(el("div", { class: "td-main" }, [
      el("div", { class: "td-kick" }, "SEND " + first.toUpperCase() + " FROM " + cityName(a.stationPlaceId).toUpperCase()),
      el("div", { class: "td-dest", id: "tdDest" }, dest ? dest.city + ", " + dest.country : "Where to?"),
      info
    ]));
    dock.appendChild(el("button", { class: "btn pink big", id: "sendBtn", disabled: !canSend, on: { click: sendTravel } }, "SEND " + first.toUpperCase()));
    dock.appendChild(el("button", { class: "btn", id: "dockCustom", on: { click: function () { var ag = travel && travel.agentId, ds = travel && travel.destId; startPlotAdvanced(ag, ds); } } }, "Custom route"));
    dock.appendChild(el("button", { class: "btn", id: "dockCancel", "aria-label": "Cancel travel", on: { click: cancelTravel } }, "Cancel"));
  }
  // Agent sheet from the roster / map token: the home of "Plot Route" and "Call".
  function agentSheet(id) {
    var a = state.agents[id], d = AR.byId(id), c = curCase(); if (!a || !d) return;
    openLayer(el("div", { class: "sheet", id: "agentSheet", role: "dialog", "aria-label": d.name }, [
      el("h1", null, d.badge + " " + d.name),
      el("div", { class: "mute" }, (a.status === "onScene" ? "Waiting for orders in " : "Ready in ") + cityName(a.stationPlaceId) + " · " + d.quirk),
      el("div", { class: "row", style: "margin-top:12px;gap:8px;flex-wrap:wrap" }, [
        el("button", { class: "btn pink", id: "agentPlot", on: { click: function () { startPlot(id, null); } } }, "Plot Route"),
        c ? el("button", { class: "btn", id: "agentCall", on: { click: function () { closeLayer(); agentCheckin(id); } } }, [ico("phone", 18), " Call"]) : null,
        el("button", { "aria-label": "Close", class: "btn x-close", on: { click: closeLayer } }, "Close")
      ])
    ]));
  }
  function orders(caseId, agentId, focus) {
    var cx = ctx(), c0 = CE.getCase(state, caseId), st0 = c0 && c0.sceneTrail, a0 = state.agents[agentId];
    cx.trail = st0 && a0 && st0.placeId === a0.stationPlaceId ? (st0.hot ? "hot" : "cold") : null;
    var r = CE.giveOrders(state, cx, { caseId: caseId, agentId: agentId, focus: focus });
    if (!r.ok) { toast("That agent is not waiting for orders."); return; }
    relocateIfCold(c0, agentId);
    save(); closeLayer();
    var lucky = r.entries.filter(function (e) { return e.type === "lucky"; })[0];
    if (lucky) { speak(agentId, window.Dialogue.line("sofiaLucky", { news: CE.firstPerson(lucky.text.replace("LUCKY BREAK! ", ""), AR.byId(agentId)) })); toast("LUCKY BREAK from " + AR.byId(agentId).name + "!"); }
    render();
    maybeCounter("orders");
  }
  function arrest(caseId, agentId) {
    var r = WE.attemptBust(state, ctx(), { caseId: caseId, agentId: agentId });
    if (r.outcome === "clean") holdWrapCall(caseId);          // the Chief's wrap-up arrives as a popup after the report, not as a ring
    save();
    render();
    if (r.outcome === "clean") { CE.noteArrest(state); save(); captureBeat(CE.getCase(state, caseId), agentId); var ac = CE.getCase(state, caseId); if (ac) { var pd = { ringId: ac.ringId || (ac.suspect && ac.suspect.ringId) || null, syndicateRank: window.PlotEngine ? window.PlotEngine.rankOfSuspect(ac.suspect) : null }; plotEvent("arrest", pd); plotEvent("caseClose", pd); } }
    else interceptMiss(r);
  }

  // ------------------------------------------------------------------ sheets
  function stopVoice() { if (window.VoicePlayer) window.VoicePlayer.cancel(); }
  function closeLayer() { var back = view.fbBack; view.fbBack = null; if (back) setTimeout(back, 0); stopVoice(); parkClock(); $("layer").innerHTML = ""; setTimeout(syncPaused, 0); var sc0 = $("scene"); if (sc0) sc0.style.visibility = ""; updateGauge(); }
  // Settings: every audio / display control and Reset Progress live here, not in the header.
  function applyAudioPrefs() {
    if (!window.Ambience) return;
    window.Ambience.setEnabled(true);   // Sound switch = effects + voices only; Music has its own switch in Settings
    var v = readVols(); window.Ambience.setVolume("master", v.master); window.Ambience.setVolume("music", v.music); window.Ambience.setVolume("ambience", v.ambience);
    if (window.CommsAudio && window.CommsAudio.setSfxVolume) window.CommsAudio.setSfxVolume(v.ambience);
  }
  function readVols() { return window.Ambience ? window.Ambience.volumes() : { master: 0.9, music: 0.55, ambience: 0.6 }; }
  function settingsSheet() {
    var A = window.Ambience, CV = window.CityVisual;
    function row(label, ctrl) { return el("div", { class: "set-row" }, [el("span", { class: "set-lbl" }, label), ctrl]); }
    function slider(id, which, label) {
      var cur = Math.round(readVols()[which] * 100), out = el("span", { class: "set-val" }, cur + "%");
      var inp = el("input", { type: "range", id: id, min: "0", max: "100", step: "5", value: String(cur), "aria-label": label, class: "set-range" });
      inp.addEventListener("input", function () { out.textContent = inp.value + "%"; A.setVolume(which, Number(inp.value) / 100); if (which === "ambience" && window.CommsAudio && window.CommsAudio.setSfxVolume) window.CommsAudio.setSfxVolume(Number(inp.value) / 100); });
      return el("div", { class: "set-slider" }, [inp, out]);
    }
    function toggle(id, label, isOn, fn) {
      var b = el("button", { class: "btn set-toggle", id: id, "aria-pressed": isOn() ? "true" : "false", on: { click: function () { fn(); b.setAttribute("aria-pressed", isOn() ? "true" : "false"); b.textContent = isOn() ? "On" : "Off"; } } }, isOn() ? "On" : "Off");
      return row(label, b);
    }
    openLayer(el("div", { class: "sheet", id: "settingsSheet", role: "dialog", "aria-label": "Settings" }, [
      el("h1", null, [ico("gear", 22), " Settings"]),
      el("h2", { class: "set-h" }, "Sound"),
      toggle("setSound", "Sound effects and voices", function () { return soundOn; }, function () {
        soundOn = !soundOn; writeSound(soundOn);
        if (!soundOn && window.speechSynthesis) window.speechSynthesis.cancel();
        if (A) A.setEnabled(true);
        render();
      }),
      toggle("setVoices", "Voices (Sofia, the Chief, suspects)", function () { return voicesOn; }, function () {
        voicesOn = !voicesOn; try { localStorage.setItem("ma_voices", voicesOn ? "on" : "off"); } catch (e) {}
        if (!voicesOn) { if (window.VoicePlayer) window.VoicePlayer.cancel(); else if (window.speechSynthesis) window.speechSynthesis.cancel(); }
      }),
      A ? row("Master volume", slider("volMaster", "master", "Master volume")) : null,
      A ? toggle("setMusic", "Background music", function () { return A.musicOn(); }, function () { A.setMusic(!A.musicOn()); }) : null,
      A ? row("Music volume", slider("volMusic", "music", "Music volume")) : null,
      window.Soundscape ? toggle("setScape", "Nature and city sounds when zoomed in", function () { return window.Soundscape.isOn(); }, function () { window.Soundscape.setOn(!window.Soundscape.isOn()); }) : null,
      A ? row("Effects and ambience volume", slider("volAmb", "ambience", "Effects and ambience volume")) : null,
      el("h2", { class: "set-h" }, "Display"),
      CV ? toggle("setMotion", "Motion effects (recon pan, scanlines)", function () { return CV.motionOn(); }, function () { CV.setMotion(!CV.motionOn()); }) : null,
      window.MapFx && window.MapFx.setClouds ? toggle("setClouds", "Drifting clouds over the map", function () { return window.MapFx.cloudsOn(); }, function () { window.MapFx.setClouds(!window.MapFx.cloudsOn()); if (mapFx) mapFx.rebuild(); }) : null,
      toggle("setSubtitles", "Subtitles while Sofia speaks", subtitlesOn, function () { writeSubtitles(!subtitlesOn()); }),
      Features.on("security") ? el("h2", { class: "set-h" }, "Alerts") : null,
      !Features.on("security") ? null : toggle("setIntruder", "Full-screen warning when the HQ tripwire spots something", intruderOn, function () { writeIntruder(!intruderOn()); }),
      Features.on("story") ? el("h2", { class: "set-h" }, "Story updates") : null,
      Features.on("story") && window.PlotSync ? storyRow() : null,
      el("h2", { class: "set-h" }, "Game"),
      row("Start over", el("button", { class: "btn pink", id: "setReset", on: { click: resetSheet } }, "Reset Progress / New Game")),
      el("div", { style: "margin-top:14px" }, el("button", { class: "btn", id: "setClose", style: "width:100%", on: { click: closeLayer } }, "Done")),
      el("button", { class: "set-credits", id: "setCredits", type: "button", on: { click: creditsSheet } }, "Credits")
    ]));
  }
  // Credits pop-up, reached from the foot of Settings. The music licence asks for this credit inside the game.
  function creditsSheet() {
    sfx("click");
    openLayer(el("div", { class: "sheet", id: "creditsSheet", role: "dialog", "aria-label": "Credits" }, [
      el("h1", null, "Credits"),
      el("h2", { class: "set-h" }, "Music"),
      el("div", { id: "musicCredit" }, "Music by Eric Matyas"),
      el("div", { class: "mute" }, "www.soundimage.org"),
      el("h2", { class: "set-h" }, "Ambient sounds"),
      el("div", { id: "ambientCredit" }, "City by gezortenplotz and ocean waves by Luftrum (CC BY), edited into loops. Others: Falcet, kvgarlic, felix.blume and Lisa Redfern."),
      el("div", { class: "mute" }, "freesound.org and soundbible.com, via the Blanket app"),
      el("div", { style: "margin-top:14px" }, el("button", { class: "btn", id: "creditsBack", style: "width:100%", on: { click: settingsSheet } }, "Back to Settings"))
    ]));
  }
  // Story updates: a story file from the GM (pasted) or a pull from the companion server. Both are optional; the game never waits on them.
  function storyRow() {
    var PS = window.PlotSync, ta = el("textarea", { id: "storyText", rows: "2", placeholder: "Paste a story file here", "aria-label": "Story file", style: "width:100%;box-sizing:border-box" }), msg = el("div", { id: "storyMsg", class: "mute", role: "status" });
    return el("div", null, [ta,
      el("div", { style: "display:flex;gap:8px;margin-top:6px;flex-wrap:wrap" }, [
        el("button", { class: "btn", id: "storyAdd", on: { click: function () { var r = PS.importText(ta.value); msg.textContent = r.ok ? "Added " + r.count + " story part" + (r.count === 1 ? "" : "s") + "." : r.reason || "Nothing to add."; if (r.ok) ta.value = ""; } } }, "Add story"),
        PS.cfg() ? el("button", { class: "btn", id: "storyPull", on: { click: function () { msg.textContent = "Checking..."; PS.pull().then(function (r) { msg.textContent = r.ok ? "Up to date (" + r.count + " story parts)." : "Could not reach HQ. Your stories are still here."; }); } } }, "Check for updates") : null]), msg]);
  }
  // Reset Progress / New Game: simple two-step confirmation, then a clean reload into a fresh North America start.
  function resetSheet() {
    openLayer(el("div", { class: "sheet", id: "resetSheet", role: "dialog" }, [
      el("h1", null, "Start a brand-new game?"),
      el("div", { style: "font-size:17px;line-height:1.5" }, "This erases your cases, stars, rank and passport on this tablet. The Chief will call again like it's day one."),
      el("div", { style: "display:flex;gap:8px;margin-top:14px" }, [
        el("button", { class: "btn", id: "resetNo", style: "flex:1", on: { click: closeLayer } }, "Keep playing"),
        el("button", { class: "btn pink", id: "resetYes", style: "flex:1", on: { click: function () {
          if (window.ProgressReset) window.ProgressReset.reset(); else CE.reset();
          if (window.speechSynthesis) try { window.speechSynthesis.cancel(); } catch (e) {}
          window.location.reload();
        } } }, "Yes, start fresh")
      ])
    ]));
  }
  // The dock's Security tab: the same terminal as tripwire-lab.html, in a frosted pop-up (clocks pause like any sheet).
  function securitySheet() {
    var sheet = el("div", { class: "sheet", id: "securitySheet", role: "dialog", "aria-label": "Security Terminal" }, [
      el("div", { class: "row", style: "justify-content:space-between" }, [el("h1", { style: "margin:0" }, "HQ Security"), el("button", { class: "btn x-close", "aria-label": "Close", on: { click: closeLayer } }, "Close")])
    ]);
    window.SecurityTerminal.mount(sheet);
    openLayer(sheet);
  }
  function openLayer(sheet, wide) {
    var v = el("div", { class: "veil", on: { click: function (e) { if (e.target === v) closeLayer(); } } }, sheet);
    stopVoice(); var l = $("layer"); l.innerHTML = ""; l.appendChild(v); parkClock(); updateGauge(); syncPaused();
  }
  // ---- Landmark ID card (Wave 34): tap a landmark on the map once zoomed in. A normal sheet, so it takes the single popup slot and pauses the clocks.
  // Only landmark facts: name, type, a short note, and a clue hook built from what you can SEE. Never a suspect, never an answer.
  var LM_TYPES = { tower: "Tower or skyscraper", bridge: "Bridge or viaduct", monument: "Monument, arch or obelisk", religious: "Cathedral, mosque or temple", palace: "Palace, castle or tomb", civic: "Museum, library or civic hall", site: "Ancient or standalone site", wonder: "Natural wonder" };
  function landmarkCardData(id) {
    if (window.Wonders && Wonders.isTapId(id)) {                              // Wave 35: a natural wonder uses the same card
      var wd = Wonders.get(id.slice(2)), rn = ""; if (!wd) return null; try { rn = new Intl.DisplayNames(["en"], { type: "region" }).of(wd.cc); } catch (e) { rn = wd.cc; }
      return Wonders.card(id, rn);
    }
    var H = window.LandmarkHints; if (!H || !H.ready()) return null; var d = H.describe(id), c = d && H.clue(id); if (!d) return null;
    var rows = (window.MapCities && MapCities.rows()) || [], city = rows.filter(function (r) { return r.id === d.city; })[0], where = "";
    try { where = new Intl.DisplayNames(["en"], { type: "region" }).of(d.country); } catch (e) { where = d.country; }
    var cityName = city ? city.n : "";
    // Wave 38: a concrete type ("Historic House", "Bridge", "Castle" ...) and one factual "why it matters" sentence; no filler about distance from cities
    var why = H.why(id, cityName), isTall = d.category === "tower" && d.heightM, note = [why, d.heightM && !isTall && !/m high|m tall|metre/.test(why) ? "About " + d.heightM + " m tall." : ""].filter(Boolean).join(" ");
    return { id: id, name: d.name, type: H.kind(id) || LM_TYPES[d.category] || "Landmark", place: (cityName && d.tier !== "standalone" ? cityName + ", " : "") + where, note: note || "A landmark you can spot from the air.",
      hook: c ? "Look for " + c.silhouette + ". Check its style and setting against the Factbook: climate, region and building traditions all narrow down where a clue was seen." : "" };
  }
  // ---- landmark and wonder info (Wave 36): hover shows only the name; a tap opens a panel with a larger render and plain facts. No clue hooks here.
  function landmarkName(id) {
    if (window.Wonders && Wonders.isTapId(id)) { var w = Wonders.get(id.slice(2)); return w ? w.name : ""; }
    var H = window.LandmarkHints, d = H && H.ready() && H.describe(id); return d ? d.name : "";
  }
  var tipEl = null;
  function hoverTip(id, e) {
    var wrap = document.querySelector(".mapwrap"), name = id && !popupBusy() && e ? landmarkName(id) : "";
    if (!name) { if (tipEl) tipEl.hidden = true; if (wrap) wrap.classList.remove("lm-hot"); return; }
    if (!tipEl) { tipEl = el("div", { class: "lm-tip", "aria-hidden": "true" }); document.body.appendChild(tipEl); }
    tipEl.textContent = name; tipEl.hidden = false; tipEl.style.left = e.clientX + "px"; tipEl.style.top = (e.clientY - 12) + "px"; if (wrap) wrap.classList.add("lm-hot");
  }
  function motionStill() { var r = false; try { r = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) {} try { if (localStorage.getItem("ma_recon_motion") === "off") r = true; } catch (e) {} return r; }
  function svgNode(tag, attrs, parent) { var n = document.createElementNS("http://www.w3.org/2000/svg", tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); if (parent) parent.appendChild(n); return n; }
  // the same recoloured sprite the map uses, drawn large; a wonder keeps its gentle motion unless motion is off
  function landmarkRender(id) {
    var box = el("div", { class: "lm-render" + (motionStill() ? " still" : ""), "aria-hidden": "true" }), tries = 0;
    function fill() {
      var svg = null;
      if (window.Wonders && Wonders.isTapId(id)) {
        var w = Wonders.get(id.slice(2)); if (!w) return; svg = svgNode("svg", { viewBox: (-w.ax) + " " + (-w.ay) + " " + w.w + " " + w.h, preserveAspectRatio: "xMidYMid meet" });
        var res = Wonders.paint(svgNode("g", {}, svg), w, svgNode); if (!res || res.missing) svg = null;
      } else if (window.IsoLive && IsoLive.ready()) {
        // Wave 38: a larger, lower-angle (front / three-quarter) render of the model; the few landmarks without one fall back to the map sprite after a moment
        var rec = IsoLive.data().landmarks[id]; if (!rec) return;
        var big = /^base:/.test(id) ? null : IsoLive.sprite(rec.file, "landmarks/view");   // the 14 older "base:" landmarks have no model to render larger: they use the map sprite
        if (big) { box.innerHTML = ""; box.appendChild(el("img", { class: "lm-view", src: big, alt: "" })); return; }
        var url = (tries >= 4 || /^base:/.test(id)) && IsoLive.sprite(rec.file);
        if (url) { var im = rec.img; svg = svgNode("svg", { viewBox: im.x + " " + im.y + " " + im.w + " " + im.h, preserveAspectRatio: "xMidYMid meet" }); svgNode("image", { href: url, x: im.x, y: im.y, width: im.w, height: im.h }, svg); }
      }
      if (svg) { box.innerHTML = ""; box.appendChild(svg); } else if (tries++ < 20) setTimeout(fill, 250);   // the box may not be on screen yet on the first try
    }
    fill(); return box;
  }
  function openLandmark(id) {
    if (popupBusy()) return;                                                // single-popup queue: nothing stacks on top of another popup
    hoverTip(null);
    var go = function () {
      var c = landmarkCardData(id); if (!c) return; sfx("click");
      openLayer(el("div", { class: "sheet lm-card", id: "lmCard", role: "dialog", "aria-modal": "true", "aria-label": c.name }, [
        el("div", { class: "lm-type" }, c.type), el("h1", { class: "lm-name" }, c.name), el("div", { class: "lm-where" }, c.place),
        landmarkRender(id), el("p", { class: "lm-note" }, c.note),
        el("div", { class: "lm-actions" }, el("button", { class: "btn gold", id: "lmOk", on: { click: closeLayer } }, "Got it"))]));
      var ok = $("lmOk"); if (ok) ok.focus();
    };
    if (window.Wonders && Wonders.isTapId(id)) { go(); return; }
    if (window.LandmarkHints && LandmarkHints.ready()) go(); else if (window.LandmarkHints) LandmarkHints.load().then(go);
  }
  function chooseAgent(list, target, done) {
    openLayer(el("div", { class: "sheet" }, [
      heroFor(target, 90),
      el("h1", null, "Who should head for " + target.city + "?"),
      el("div", { class: "mute" }, "Pick an agent, then plot their route on the map."),
      list.map(function (a) {
        var d = AR.byId(a.id), trip = tripFor(a, target), mins = trip.totalMinutes / SPEED;
        return el("button", { class: "focusbtn", on: { click: function () { done(a); } } }, [
          el("b", null, d.badge + " " + d.name),
          el("div", { class: "mute" }, (mins <= 0 ? "already here" : flightWord(kmBetween(place(a.stationPlaceId), target), true)) + (trip.legs.length > 1 ? " · " + trip.legs.length + " legs" : "")),
          el("div", { class: "mute" }, legsText(trip))
        ]);
      }),
      el("button", { class: "btn", style: "margin-top:12px", on: { click: closeLayer } }, "Cancel")
    ]));
  }
  function focusSheet(c, a) {
    var d = AR.byId(a.id);
    openLayer(el("div", { class: "sheet" }, [
      el("h1", null, d.badge + " " + d.name + " is in " + cityName(a.stationPlaceId)),
      el("div", { class: "mute" }, "Waiting for your orders. The case clock is paused. Where should they look?"),
      Object.keys(AR.FOCUS).map(function (k) {
        var f = AR.FOCUS[k];
        return el("button", { class: "focusbtn" + (d.specialty === k ? " fav" : ""), on: { click: function () { orders(c.id, a.id, k); } } }, [
          el("b", null, f.label + (d.specialty === k ? "  (her specialty)" : "")), el("div", { class: "mute" }, f.hint)
        ]);
      }),
      el("button", { class: "btn pink", id: "focusPlot", style: "margin-top:12px;margin-right:8px", on: { click: function () { startPlot(a.id, null); } } }, "Plot Route"),
      el("button", { class: "btn", style: "margin-top:12px", on: { click: function () { view.dismissed[a.id] = Date.now(); closeLayer(); } } }, "Not yet")
    ]));
  }
  // Wave 18: the Chief's post-case call is a front-and-center popup (single queue, clocks paused), not a silent entry in the Comms feed.
  function wrapCallFor(caseId) { return CE.allComms(state).filter(function (m) { return m.caseId === caseId && m.from && m.from.id === "chief" && /^chief-wrap-/.test(String(m.boardId || "")); }).slice(-1)[0] || null; }
  function holdWrapCall(caseId) { var m = wrapCallFor(caseId); if (m) view.ringed[m.id] = true; }
  function chiefCallPopup(c, then) {
    var m = wrapCallFor(c.id);
    if (!m) { if (then) then(); return; }
    markRead(m);
    function done() { stopVoice(); closeLayer(); if (then) then(); }
    openLayer(el("div", { class: "sheet", id: "chiefCall", role: "dialog", "aria-label": "Call from the Chief" }, [
      el("div", { class: "cc-top" }, [el("span", { class: "cc-ico", "aria-hidden": "true" }, castFace("chief", "caught") || (window.StaffFace && window.StaffFace("chief", 48)) || ico("phone", 22)), el("div", null, [el("b", null, "The Chief"), el("div", { class: "mute" }, "Midnight Agency HQ · case #" + c.number + " debrief")]), el("button", { class: "btn x-close", id: "chiefCallClose", "aria-label": "Close", on: { click: done } }, "Close")]),
      el("div", { class: "cc-body", id: "chiefCallBody" }, m.body),
      el("button", { class: "btn pink big", id: "chiefCallOk", style: "width:100%;margin-top:12px", on: { click: done } }, "Thanks, Chief")
    ]));
    chiefSpeak(m.body);
  }
  function showSummary(c) {
    var s = c.summary; if (!s) return;
    openLayer(el("div", { class: "sheet" }, [
      el("div", { class: "big" }, s.totalStars + (s.totalStars === 1 ? " star" : " stars")),
      el("h1", null, s.headline),
      (window.OpenPeeps || window.SketchOverlay) && c.suspect ? suspectNode(c.suspect, { size: 96, layers: ["stamp:CAUGHT"] }) : null,
      el("div", { class: "mute" }, s.suspect.name + (s.suspect.rankTitle ? " (" + s.suspect.rankTitle + ")" : "") + " is caught! Stolen: " + s.stolenGood + "."),
      el("h2", { style: "margin-top:14px" }, "Stars"),
      s.stars.map(function (x) { return el("div", null, x.stars + (x.stars === 1 ? " star: " : " stars: ") + x.label); }),
      s.rankBefore !== s.rankAfter ? el("div", { class: "pill hold", style: "display:inline-block;margin-top:8px" }, "Promoted: " + s.rankBefore + " to " + s.rankAfter + "!") : null,
      el("h2", { style: "margin-top:14px" }, "The trail"),
      el("div", null, s.route.map(function (r) { return r.city + " (" + r.country + ")"; }).join(", then ")),
      s.newStamps.length ? el("div", { style: "margin-top:8px" }, s.newStamps.map(function (st) { return el("span", { class: "stamp" }, st.city + " " + st.iso2); })) : null,
      el("h2", { style: "margin-top:14px" }, "Your agents"),
      s.agents.filter(Boolean).map(function (a) { var d = AR.byId(a.id); return el("div", null, d.badge + " " + d.name + ": +" + a.xp + " XP" + (a.leveledUp ? "  LEVEL UP!" : "")); }),
      s.unlockedAgents.length ? el("div", { class: "pill hold", style: "display:inline-block;margin-top:8px" }, "New agent joins: " + s.unlockedAgents.map(function (id) { return AR.byId(id).name; }).join(", ")) : null,
      s.ring && s.ring.leaderExposed && s.newLeaderCaseId ? el("div", { class: "pill warn", style: "display:block;margin-top:10px" }, "BIG NEWS: the ring leader has been exposed! A new high-stakes case is open.") : null,
      s.ring && s.ring.leaderCaught ? el("div", { class: "pill hold", style: "display:block;margin-top:10px" }, "The ring leader is behind bars!") : null,
      el("button", { class: "btn pink", style: "margin-top:16px;width:100%", on: { click: function () { closeLayer(); view.caseId = (CE.activeCases(state)[0] || {}).id || null; render(); chiefCallPopup(c); } } }, "Back to the desk")
    ]));
  }
  // Wave 18: Agent Profile / Passport: who you are, your numbers, and the stamps you have collected.
  function passport() { openPassportPop(); }

  // ------------------------------------------------------------------ Factbook overlay (countries + field notes)
  var fbState = { lm: null, tab: "countries", iso2: null, q: "", region: "All", note: null, link: null, linkView: false };
  var fbCache = {};
  function openFactbook(iso2) {
    if (iso2) { fbState.tab = "countries"; fbState.iso2 = String(iso2).toUpperCase(); fbState.linkView = false; }
    renderFactbook();
  }
  function fbEntries() {
    var q = fbState.q.trim().toLowerCase();
    var FL = window.FactbookLinks, linked = fbState.link && FL && FL.ready() ? FL.matching(fbState.link.kind, fbState.link.value).map(function (m) { return m.iso2; }) : null;
    return SF.getCountries().filter(function (c) {
      var hit = !q || c.title.toLowerCase().indexOf(q) !== -1 || (q.length > 3 && window.Landmarks && window.Landmarks.sights && window.Landmarks.sights(c.iso2).some(function (s) { return s.name.toLowerCase().indexOf(q) !== -1; }));
      return (fbState.region === "All" || c.region === fbState.region) && hit && (!linked || linked.indexOf(c.iso2) !== -1);
    });
  }
  function loadCountry(iso2) {
    if (fbCache[iso2]) return Promise.resolve(fbCache[iso2]);
    return getJSON("data/countries/" + iso2.toLowerCase() + ".json").then(function (c) { fbCache[iso2] = c; return c; });
  }
  function row(label, value) { return value ? el("div", { class: "fb-row" }, [el("b", null, label + ": "), Array.isArray(value) ? value.join(", ") : String(value)]) : null; }
  // Shared-attribute links: tapping a language, currency or region lists every country that shares it.
  function setLink(kind, value) { fbState.link = { kind: kind, value: value }; fbState.linkView = true; fbState.tab = "countries"; renderFactbook(); }
  function clearLink() { fbState.link = null; fbState.linkView = false; renderFactbook(); }
  function linkChips(label, kind, values, iso) {
    var FL = window.FactbookLinks; if (!values || !values.length) return null;
    if (!FL || !FL.ready()) return row(label, values);
    return el("div", { class: "fb-row" }, [el("b", null, label + ": ")].concat(values.map(function (v) {
      var n = FL.matching(kind, v, { exclude: iso }).length, on = fbState.link && fbState.link.kind === kind && fbState.link.value === v;
      return el("button", { class: "fb-chip" + (on ? " on" : ""), "data-link-kind": kind, "data-link-value": v, title: n ? "Also: " + n + " other countries" : "No other country shares this", on: { click: function () { setLink(kind, v); } } },
        [FL.labelFor(kind, v), n ? el("span", { class: "fb-chip-n" }, String(n)) : null]);
    })));
  }
  function linkDetail(box) {
    var FL = window.FactbookLinks, L = fbState.link; box.innerHTML = "";
    if (!L || !FL || !FL.ready()) { box.appendChild(el("div", { class: "mute" }, "Pick a country, or tap one on the map.")); return; }
    var list = FL.matching(L.kind, L.value);
    box.appendChild(el("h1", { style: "margin:0" }, FL.labelFor(L.kind, L.value)));
    box.appendChild(el("div", { class: "mute", id: "fbLinkHead" }, FL.headline(L.kind, L.value) + " (" + list.length + ")"));
    box.appendChild(el("div", { class: "row", style: "margin:8px 0" }, [
      fbState.iso2 ? el("button", { class: "btn", id: "fbBack", on: { click: function () { fbState.linkView = false; renderFactbook(); } } }, "Back to " + ((SF.findCountry(fbState.iso2) || {}).title || "country")) : null,
      el("button", { class: "btn", id: "fbClearLink", on: { click: clearLink } }, "Show all countries")]));
    var grid = el("div", { class: "fb-linkgrid" });
    list.forEach(function (m) {
      var e = SF.findCountry(m.iso2);
      grid.appendChild(el("button", { class: "fb-item" + (m.iso2 === fbState.iso2 ? " on" : ""), "data-iso": m.iso2, on: { click: function () { fbState.iso2 = m.iso2; fbState.linkView = false; renderFactbook(); } } }, [e && e.flagPath ? el("img", { src: e.flagPath, alt: "", width: 28 }) : null, el("span", null, m.name)]));
    });
    box.appendChild(grid);
  }
  function countryDetail(box, iso2) {
    var entry = SF.findCountry(iso2);
    box.innerHTML = "";
    if (!entry) { box.appendChild(el("div", { class: "mute" }, "No Factbook entry for that country yet.")); return; }
    box.appendChild(el("div", { class: "mute" }, "Opening " + entry.title + "…"));
    loadCountry(iso2).then(function (c) {
      if (fbState.iso2 !== iso2) return;
      box.innerHTML = "";
      var cult = c.culture || {}, geo = c.geography || {}, ex = c.exploration || {}, eco = c.economy || {};
      box.appendChild(el("div", { class: "fb-head" }, [
        cult.flag && cult.flag.svgPath ? el("img", { class: "fb-flag", src: cult.flag.svgPath, alt: "Flag of " + c.name }) : null,
        el("div", null, [el("h1", { style: "margin:0" }, c.name), el("div", { class: "mute" }, [c.subregion || c.region, c.capital ? " · Capital: " + c.capital.name : ""].join(""))])
      ]));
      var here = WF.placesByIso2 ? WF.placesByIso2(iso2) : [];
      if (here.length) box.appendChild(el("div", { class: "row", style: "margin:8px 0" }, [el("span", { class: "mute" }, "Agency cities:")].concat(here.map(function (p) {
        return el("button", { class: "btn", on: { click: function () { closeLayer(); view.mapPlace = p.id; if (map) { map.focusPlace(p.id); map.selectPlace(p.id); } } } }, [ico("map", 16), " " + p.city]);
      }))));
      [row("Population", c.population && c.population.display), linkChips("Languages", "language", cult.languages, iso2), linkChips("Money", "currency", cult.currency && cult.currency.code ? [cult.currency.code] : null, iso2) || row("Money", cult.currency && (cult.currency.name + " (" + cult.currency.symbol + ")")),
        linkChips("Region", "region", c.region ? [c.region] : null, iso2), linkChips("Part of the world", "subregion", c.subregion ? [c.subregion] : null, iso2),
        row("Climate", geo.climate), row("Land", geo.terrain), row("Coast", geo.isIsland ? "Island" : geo.isLandlocked ? "No sea" : "Sea coast"), row("Drives on the", cult.drivingSide), row("Country code", c.iso3), row("Wildlife", ex.wildlife),
        row("Sells abroad", eco.exports), row("Calling code", c.callingCode), row("Clocks", window.Timezones && window.Timezones.loaded() ? window.Timezones.clocks(iso2).map(function (k) { return k.label + " " + k.text; }) : null), row("Anthem", cult.anthem && cult.anthem.title),
        ex.didYouKnow ? el("div", { class: "fb-fun" }, "Did you know? " + ex.didYouKnow) : null].forEach(function (n) { if (n) box.appendChild(n); });
      box.appendChild(landmarkSection(iso2, ex.landmarks));
      if (window.FactbookLinks && window.FactbookLinks.ready()) {
        var rel = window.FactbookLinks.related(iso2, 5);
        if (rel.length) box.appendChild(el("div", { class: "fb-row", id: "fbRelated" }, [el("b", null, "Related countries: ")].concat(rel.map(function (r) { return el("button", { class: "fb-chip", "data-iso": r.iso2, on: { click: function () { fbState.iso2 = r.iso2; fbState.linkView = false; renderFactbook(); } } }, r.name); }))));
      }
    }).catch(function () { box.innerHTML = ""; box.appendChild(el("div", { class: "mute" }, "Can't load this entry offline yet. Open the game once online and it will be saved.")); });
  }
  // Wave 60: landmarks in the Factbook. Famous sights (the ones clues mention) come with where they are; the rest of the country's
  // map landmarks open in place for a picture and a line about them.
  function landmarkSection(iso2, names) {
    var sec = el("div", { class: "fb-lm", id: "fbLandmarks" }), sights = window.Landmarks && window.Landmarks.sights ? window.Landmarks.sights(iso2) : [];
    function fill() {
      sec.innerHTML = "";
      var H = window.LandmarkHints, plain = function (t) { return String(t).toLowerCase().replace(/^the /, ""); };
      var shown = sights.map(function (s) { return plain(s.name); });   // a famous sight above is not listed a second time
      var ids = H && H.ready() ? H.list(iso2).filter(function (id) { var n = plain(H.describe(id).name); return !shown.some(function (x) { return x.indexOf(n) !== -1; }); }).slice(0, 8) : [];
      if (!sights.length && !ids.length && !(names && names.length)) return;
      sec.appendChild(el("h2", { class: "fb-lm-h" }, "Landmarks"));
      sights.forEach(function (s) {
        sec.appendChild(el("div", { class: "fb-lm-sight" }, [el("b", null, s.name), el("div", { class: "fb-lm-where" }, s.where), el("div", null, s.about)]));
      });
      if (!ids.length) { if (!sights.length) sec.appendChild(row("Known for", names)); return; }
      var more = el("div", { class: "fb-lm-list" });
      ids.forEach(function (id) {
        var d = landmarkCardData(id); if (!d) return;
        var body = el("div", { class: "fb-lm-body", hidden: "hidden" });
        var head = el("button", { class: "fb-lm-btn", "data-lm": id, "aria-expanded": "false", on: { click: function () {
          var open = body.hidden; body.hidden = !open; head.setAttribute("aria-expanded", open ? "true" : "false");
          if (open && !body.firstChild) { body.appendChild(landmarkRender(id)); body.appendChild(el("p", { class: "fb-lm-note" }, d.note)); }
        } } }, [el("b", null, d.name), el("span", null, d.type + " · " + d.place)]);
        more.appendChild(el("div", { class: "fb-lm-item" }, [head, body]));
      });
      if (sights.length) sec.appendChild(el("div", { class: "fb-lm-sub" }, "More to see (tap for a picture)"));
      sec.appendChild(more);
    }
    fill();
    if (window.LandmarkHints && !window.LandmarkHints.ready()) window.LandmarkHints.load().then(fill);
    return sec;
  }
  // The Landmarks tab. Two-tier rule: a city's one or two best landmarks (a lone one is always in), plus the natural wonders.
  function fbLandmarkRows() {
    var H = window.LandmarkHints, W = window.Wonders, out = [], perCity = {};
    function region(iso) { var e = SF.findCountry(iso); return e ? e.region : null; }
    function country(iso) { var e = SF.findCountry(iso); return e ? e.title : iso; }
    if (H && H.ready()) SF.getCountries().forEach(function (co) {
      H.list(co.iso2).forEach(function (id) {
        var d = H.describe(id); perCity[d.city] = (perCity[d.city] || 0) + 1;
        if (perCity[d.city] <= 2) out.push({ id: id, name: d.name, iso2: d.country, country: country(d.country), region: region(d.country) });
      });
    });
    if (W && W.ready()) W.list().forEach(function (w) { out.push({ id: "w:" + w.id, name: w.name, iso2: w.cc, country: country(w.cc), region: region(w.cc), wonder: true }); });
    var q = fbState.q.trim().toLowerCase();
    return out.filter(function (r) { return (fbState.region === "All" || r.region === fbState.region) && (!q || (r.name + " " + r.country).toLowerCase().indexOf(q) !== -1); })
      .sort(function (a, b) { return a.name.localeCompare(b.name); });
  }
  function landmarkDetail(box, id) {
    box.innerHTML = "";
    var d = id ? landmarkCardData(id) : null;
    if (!d) { box.appendChild(el("div", { class: "mute" }, "Pick a landmark to see a picture of it.")); return; }
    var iso = id.indexOf("w:") === 0 ? window.Wonders.get(id.slice(2)).cc : window.LandmarkHints.describe(id).country, co = SF.findCountry(iso);
    box.appendChild(el("h1", { style: "margin:0" }, d.name));
    box.appendChild(el("div", { class: "mute" }, d.type + " · " + d.place));
    box.appendChild(el("div", { class: "fb-lm-body" }, [landmarkRender(id), el("p", { class: "fb-lm-note" }, d.note)]));
    if (co) box.appendChild(el("button", { class: "btn", id: "fbLmCountry", on: { click: function () { fbState.tab = "countries"; fbState.iso2 = iso; fbState.linkView = false; fbState.region = "All"; fbState.q = ""; renderFactbook(); } } }, "Open " + co.title));
  }
  function historyDetail(box) {
    box.innerHTML = "";
    box.appendChild(el("h1", { style: "margin:0 0 4px" }, "History of secret codes"));
    box.appendChild(el("div", { class: "mute" }, "How people have hidden messages, and how others worked them out."));
    SF.HISTORY.forEach(function (h) {
      box.appendChild(el("div", { class: "fb-lm-sight fb-hist" }, [el("div", { class: "fb-lm-where" }, h.when), el("b", null, h.title), el("div", null, h.text)]));
    });
  }
  function noteDetail(box, id) {
    if (id === "history") { historyDetail(box); return; }
    var n = SF.findEntry(id); box.innerHTML = "";
    if (!n) { box.appendChild(el("div", { class: "mute" }, "Pick a field note.")); return; }
    box.appendChild(el("h1", { style: "margin:0 0 4px" }, n.title));
    box.appendChild(el("div", { class: "mute" }, n.summary));
    if (n.howItWorks) box.appendChild(el("p", null, n.howItWorks));
    if (n.steps) box.appendChild(el("ol", null, n.steps.map(function (s) { return el("li", null, s); })));
    if (n.example) box.appendChild(el("div", { class: "fb-fun" }, "Example: " + n.example.plain + " becomes " + n.example.cipher + " (" + n.example.key + ")"));
    if (n.tip) box.appendChild(el("p", { class: "mute" }, "Tip: " + n.tip));
    if (n.origin) box.appendChild(el("div", { class: "fb-lm-sight fb-hist" }, [el("b", null, "History"), el("div", null, n.origin)]));
    if (n.labHook && Features.on("labs") && SLOTS.has(n.labHook)) box.appendChild(el("button", { class: "btn pink", on: { click: function () { closeLayer(); SLOTS.open(n.labHook, {}); } } }, "Try it in the lab"));
  }
  function renderFactbook() {
    var regions = ["All"]; SF.getCountries().forEach(function (c) { if (c.region && regions.indexOf(c.region) === -1) regions.push(c.region); });
    var detail = el("div", { class: "fb-detail scroll" });
    var list = el("div", { class: "fb-list scroll" });
    function fillList() {
      list.innerHTML = "";
      if (fbState.tab === "countries") {
        fbEntries().forEach(function (c) {
          list.appendChild(el("button", { class: "fb-item" + (fbState.iso2 === c.iso2 ? " on" : ""), "data-iso": c.iso2, on: { click: function () { fbState.iso2 = c.iso2; fbState.linkView = false; fillList(); countryDetail(detail, c.iso2); } } }, [
            c.flagPath ? el("img", { src: c.flagPath, alt: "", width: 28 }) : null, el("span", null, c.title)
          ]));
        });
        if (!list.firstChild) list.appendChild(el("div", { class: "mute", style: "padding:10px" }, "Nothing matches. Try another search."));
      } else if (fbState.tab === "landmarks") {
        fbLandmarkRows().forEach(function (r) {
          list.appendChild(el("button", { class: "fb-item" + (fbState.lm === r.id ? " on" : ""), "data-lm": r.id, on: { click: function () { fbState.lm = r.id; fillList(); landmarkDetail(detail, r.id); var s = list.querySelector(".fb-item.on"); if (s) s.scrollIntoView({ block: "nearest" }); } } },
            el("span", null, [el("b", null, r.name), el("span", { class: "fb-lm-where" }, (r.wonder ? "Natural wonder · " : "") + r.country)])));
        });
        if (!list.firstChild) list.appendChild(el("div", { class: "mute", style: "padding:10px" }, "Nothing matches. Try another search."));
      } else {
        list.appendChild(el("button", { class: "fb-item" + (fbState.note === "history" ? " on" : ""), "data-note": "history", on: { click: function () { fbState.note = "history"; fillList(); noteDetail(detail, "history"); } } }, el("span", null, "History of secret codes")));
        SF.getEntries("all").forEach(function (n) {
          list.appendChild(el("button", { class: "fb-item" + (fbState.note === n.id ? " on" : ""), on: { click: function () { fbState.note = n.id; fillList(); noteDetail(detail, n.id); } } }, el("span", null, n.title)));
        });
      }
    }
    var search = el("input", { class: "fb-search", type: "search", placeholder: fbState.tab === "landmarks" ? "Search landmarks" : "Search countries or landmarks", value: fbState.q, "aria-label": fbState.tab === "landmarks" ? "Search landmarks" : "Search countries or landmarks" });
    search.addEventListener("input", function () { fbState.q = search.value; fillList(); });
    var tabs = el("div", { class: "seg" }, [["countries", "Countries"], ["landmarks", "Landmarks"], ["notes", "Field notes"]].map(function (t) {
      return el("button", { class: fbState.tab === t[0] ? "on" : "", on: { click: function () { fbState.tab = t[0]; renderFactbook(); } } }, t[1]);
    }));
    var regionRow = el("div", { class: "row", style: "margin:6px 0" }, regions.map(function (r) {
      return el("button", { class: "chipbtn" + (fbState.region === r ? " on" : ""), on: { click: function () { fbState.region = r; renderFactbook(); } } }, r);
    }));
    var FL = window.FactbookLinks;
    var linkBar = fbState.link && FL && FL.ready() ? el("div", { class: "fb-linkbar", id: "fbLinkBar" }, [el("span", null, FL.labelFor(fbState.link.kind, fbState.link.value)), el("button", { class: "fb-chip", "aria-label": "Clear filter", on: { click: clearLink } }, "Clear")]) : null;
    var left = el("div", { class: "fb-left" }, [tabs, fbState.tab === "countries" ? [search, linkBar, regionRow] : fbState.tab === "landmarks" ? [search, regionRow] : null, list]);
    openLayer(el("div", { class: "sheet fb" }, [
      el("div", { class: "row", style: "justify-content:space-between" }, [el("h1", { style: "margin:0;display:flex;align-items:center;gap:8px" }, [fbIcon(28), "World Factbook"]), el("button", { "aria-label": "Close", class: "btn x-close", on: { click: closeLayer } }, "Close")]),
      el("div", { class: "fb-body" }, [left, detail])
    ]));
    fillList();
    if (fbState.tab === "countries") { if (fbState.linkView && fbState.link) linkDetail(detail); else if (fbState.iso2) countryDetail(detail, fbState.iso2); else detail.appendChild(el("div", { class: "mute" }, "Pick a country, or tap one on the map.")); }
    else if (fbState.tab === "landmarks") {
      landmarkDetail(detail, fbState.lm);
      var loading = [window.LandmarkHints, window.Wonders].filter(function (m) { return m && !m.ready(); });
      if (loading.length) Promise.all(loading.map(function (m) { return m.load(); })).then(function () { if (list.isConnected) { fillList(); landmarkDetail(detail, fbState.lm); } });
    }
    else noteDetail(detail, fbState.note);
    var sel = list.querySelector(".fb-item.on"); if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: "center" });
  }

  // ------------------------------------------------------------------ map + intel
  // City details panel: always has a Close control, and tapping outside it dismisses it.
  function closeIntel() { view.intelOpen = false; ensureIntelClose(); var b = $("detailBtn"); if (b) b.setAttribute("aria-expanded", "false"); }
  function ensureIntelClose() {
    var i = $("intel"); if (!i) return;
    if (!i.querySelector(".intel-x")) i.insertBefore(el("button", { class: "btn intel-x x-close", id: "intelClose", "aria-label": "Close city details", on: { click: closeIntel } }, "Close"), i.firstChild);
    var bd = $("intelBackdrop"); if (!bd) { bd = el("div", { id: "intelBackdrop", class: "intel-backdrop", on: { click: closeIntel } }); document.body.appendChild(bd); }
    i.classList.toggle("open", !!view.intelOpen); bd.classList.toggle("on", !!view.intelOpen);
  }
  function setIntel(p) {
    var key = p ? p.id : "none";
    if (key === intelKey) return;
    intelKey = key;
    if (intel) intel.stop();
    setTimeout(ensureIntelClose, 0);
    intel = IC.render($("intel"), p, {
      onFactbook: function (iso2) { openFactbook(iso2); },
      countryName: function (iso2) { var e = SF.findCountry(iso2); return e ? e.title : null; },
      hero: window.CityVisual ? function (pl) {
        var t = IC.localTime(pl.tz), box = window.CityVisual.hero(pl, { isDay: t.isDay });
        // a bundled photo (assets/heroes) still wins over the drawn art when the manifest lists one
        if (window.LocalNews) window.LocalNews.loadManifest().then(function (m) {
          var f = window.LocalNews.heroFile(pl, m); if (!f || !box.isConnected) return;
          var img = new Image(); img.alt = "Picture of " + pl.city; img.className = "cv-photo";
          img.onload = function () { var a = box.querySelector(".cv-art"); if (a) { a.innerHTML = ""; a.appendChild(img); box.setAttribute("data-photo", "1"); } };
          img.src = f;
        });
        return box;
      } : (window.LocalNews ? function (pl) { return window.LocalNews.heroNode(pl); } : null),
      news: window.LocalNews ? function (pl, box) {
        box.appendChild(el("div", { class: "ic-newshead" }, "Local news"));
        loadCountry(pl.iso2).catch(function () { return null; }).then(function (ct) {
          if (!box.isConnected) return;
          var lg = window.LocalGeo && window.LocalGeo.describe(pl);
        if (lg) box.appendChild(el("div", { class: "ic-news-item ic-geo" }, [el("span", { class: "ic-news-ico" }, ico("map", 16)), el("span", null, "Local geography: " + lg)]));
        window.LocalNews.build({ place: pl, country: ct, cases: state ? state.cases : [], activeCase: curCase() }).forEach(function (it) {
            box.appendChild(el("div", { class: "ic-news-item ic-" + it.kind }, [el("span", { class: "ic-news-ico" }, ico(it.icon, 16)), el("span", null, it.text)]));
          });
        });
      } : null,
      rows: function (pl) {
        // Two groups: what is true of THIS city, and what is true of the whole COUNTRY (Kansas City is inland even though the USA has coasts).
        var facts = countries[pl.iso2] || null;
        if (!window.LocalGeo) return (CE.factSummary(facts, pl) || []).filter(function (r) { return !r.flagSrc; }).map(function (r) { return [r.label, r.text]; });
        var g = window.LocalGeo.rows(pl, facts), out = [];
        if (g.local.length) out.push(["§", "Local geography"]), g.local.forEach(function (r) { out.push(r); });
        if (g.national.length) out.push(["§", "National facts"]), g.national.forEach(function (r) { out.push(r); });
        return out;
      }
    });
  }
  // A small drawn picture of the city (day or night where it is now). Never blocks the card if the picture code is missing.
  function heroFor(p, h) {
    if (!window.ImageAssets || !p) return null;
    var box = el("div", { class: "cc-hero", "aria-hidden": "false" }), day = true;
    try { day = IC.localTime(p.tz).isDay; } catch (e) {}
    window.ImageAssets.mountCity(box, p, { isDay: day });
    return box;
  }
  // Tapping a city only INSPECTS it: intel, local time and its departure board. Dispatch always starts from an agent (call, text, roster, map token).
  function boardNode(p) {
    var TN = window.TransitNetwork, RP = window.RoutePlotter; if (!TN || !RP || p.lat == null) return null;
    var start = TN.nowMin(), rows = [];
    try { rows = TN.board(p.id, start); } catch (e) { return null; }
    var shown = rows.slice(0, 4);
    return el("div", { class: "dep-board", id: "depBoard", "data-tier": String(TN.tierOf(p.id)) }, [
      el("div", { class: "db-h" }, "Next departures"),
      shown.map(function (r) {
        var row = el("div", { class: "db-row", "data-mode": r.mode, title: RP.label(r.mode) + " to " + cityName(r.toId) });
        var ic = el("span", { class: "db-i", "aria-label": RP.label(r.mode) }); ic.innerHTML = RP.icon(r.mode); row.appendChild(ic);
        row.appendChild(el("span", { class: "db-t" }, cityName(r.toId)));
        row.appendChild(el("span", { class: "db-time" }, TN.clock12(r.departMin)));
        return row;
      }),
      rows.length > shown.length ? el("div", { class: "db-more mute" }, "+" + (rows.length - shown.length) + " more in Route Plotting") : null
    ]);
  }
  function pinCard(p) {
    if (travel) return null;      // travelling: the docked card does the talking, nothing floats over the map
    var t = IC.localTime(p.tz), TN = window.TransitNetwork, tier = TN && p.lat != null ? TN.tierOf(p.id) : 0;
    return el("div", null, [
      heroFor(p, 80),
      el("div", { class: "cc-title" }, p.city + ", " + p.country),
      el("div", { class: "cc-meta mute" }, [
        el("span", null, t.text + (t.isDay ? " · Day" : " · Night")),
        tier ? el("span", { class: "tier-chip", id: "tierChip" }, "Tier " + tier + " · " + TN.TIER_NAME[tier]) : null
      ]),
      boardNode(p),
      el("button", { class: "btn detailbtn", id: "detailBtn", "aria-expanded": view.intelOpen ? "true" : "false", on: { click: function () { if (view.intelOpen) closeIntel(); else { if (view.drawer) closeDrawer(); view.intelOpen = true; ensureIntelClose(); this.setAttribute("aria-expanded", "true"); } } } }, "City details"),
      el("div", { class: "cc-hint mute" }, CLASSIC ? "To send someone, ask an agent to plot a route." : "To send Sofia here, tap her picture, then Plot route."),
      el("div", { class: "cc-btns" }, [
        el("button", { class: "btn", on: { click: function () { openFactbook(p.iso2); } } }, [fbIcon(20), " Factbook"]),
        el("button", { class: "btn x-close", "aria-label": "Close", on: { click: function () { map.closeCard(); } } }, "Close")
      ])
    ]);
  }
  // Agency Factbook icon: a dossier cover with a teal globe (inline SVG, no image file)
  function fbIcon(size) {
    var d = document.createElement("span"); d.className = "fb-ico"; d.setAttribute("aria-hidden", "true");
    d.innerHTML = '<svg viewBox="0 0 24 24" width="' + (size || 22) + '" height="' + (size || 22) + '"><rect x="4" y="2.5" width="16" height="19" rx="2.5" fill="#12192A" stroke="#F4EFE2" stroke-width="1.6"/><circle cx="12" cy="11" r="5" fill="none" stroke="#2DD4BF" stroke-width="1.5"/><ellipse cx="12" cy="11" rx="2.2" ry="5" fill="none" stroke="#2DD4BF" stroke-width="1.2"/><path d="M7 11h10" stroke="#2DD4BF" stroke-width="1.2"/><path d="M8 18h8" stroke="#F4EFE2" stroke-width="1.6" stroke-linecap="round"/></svg>';
    return d;
  }
  // ---- vector icons (no emoji in the chrome)
  function svgIcon(path, size, cls) { var d = document.createElement("span"); d.className = "ui-ico" + (cls ? " " + cls : ""); d.setAttribute("aria-hidden", "true"); d.innerHTML = '<svg viewBox="0 0 24 24" width="' + (size || 22) + '" height="' + (size || 22) + '" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>'; return d; }
  var ICONS = {
    shield: '<path d="M12 3l8 3v5c0 5-3.5 8.5-8 10-4.5-1.5-8-5-8-10V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    inbox: '<path d="M3 13l2.5-7h13L21 13v6H3z"/><path d="M3 13h5l1.5 2.5h5L16 13h5"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>',
    city: '<path d="M4 21V9l5-3v15M9 21V4l6 3v14M15 21v-8l5 2v6M3 21h18"/>',
    cuffs: '<circle cx="8" cy="14" r="4"/><circle cx="16" cy="14" r="4"/><path d="M10.5 11l3-4M13.5 11l-3-4"/>',
    flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 15h9"/>',
    stamp: '<path d="M9 14h6l1 3H8zM8 17h8v3H8z"/><path d="M10 14c-1-3 0-7 2-7s3 4 2 7"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.2a2.6 2.6 0 1 1 3.6 2.4c-.8.4-1.1.9-1.1 1.7M12 17h.01"/>',
    phone: '<path d="M6.5 3.5h3l1.5 4-2 1.3a11 11 0 0 0 5.2 5.2l1.3-2 4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 5.7 2 2 0 0 1 6.5 3.5z"/>',
    folder: '<path d="M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
    talk: '<path d="M4 5h16v11H9l-5 4z"/>',
    train: '<rect x="6" y="3" width="12" height="14" rx="3"/><path d="M6 11h12M9 21l2-4M15 21l-2-4M9 14h.01M15 14h.01"/>',
    map: '<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14"/>',
    scroll: '<path d="M6 4h11a2 2 0 0 1 2 2v12H8a2 2 0 0 1-2-2zM6 4a2 2 0 0 0-2 2v1h2"/><path d="M10 9h6M10 13h6"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    clip: '<path d="M16 7l-7 7a2 2 0 0 0 3 3l7-8a4 4 0 0 0-6-5L6 12a6 6 0 0 0 9 8"/>',
    alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    radio: '<circle cx="12" cy="12" r="2"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.5 4.5a10.6 10.6 0 0 0 0 15M19.5 4.5a10.6 10.6 0 0 1 0 15"/>',
    badge: '<path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',
    wrench: '<path d="M14.5 6.5a4 4 0 0 0 5 5L10 21l-4-4 9.5-9.5z"/>',
    mask: '<path d="M3 8h18v3c0 4-3 6-5 6-1.5 0-2-1-4-1s-2.5 1-4 1c-2 0-5-2-5-6z"/><path d="M8 11h.01M16 11h.01"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    news: '<path d="M5 4h12a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2zM9 8h6M9 12h6M9 16h4"/>',
    idea: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5L12 13l8.5-6.5"/>'
  };
  function ico(name, size, cls) { return svgIcon(ICONS[name] || "", size, cls); }
  // Wave 43: solid menu icons. --cut is the tile colour showing through the details.
  var DOCK_ICONS = {
    badge: '<path d="M12 2.2l2.9 5h5.8l-2.9 4.8 2.9 4.8h-5.8l-2.9 5-2.9-5H3.3L6.2 12 3.3 7.2h5.8z"/><circle cx="12" cy="12" r="4.3" fill="var(--cut)"/><path d="M12 9.2l2.4 1v1.9c0 1.4-1 2.3-2.4 2.9-1.4-.6-2.4-1.5-2.4-2.9v-1.9z"/>',
    dish: '<path d="M3.6 8.4c-1.3 6.9 4.9 13 11.8 11.8z"/><path d="M7.2 18.2L4.6 22h7.6l-1.6-2.6z"/><g fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M9.5 14.5l3.6-3.6M14.2 6.2a4 4 0 0 1 3.6 3.6M14.6 2.6a8 8 0 0 1 6.8 6.8"/></g><circle cx="13.4" cy="10.6" r="1.8"/>',
    passport: '<rect x="4.5" y="2" width="15" height="20" rx="2.4"/><g fill="none" stroke="var(--cut)" stroke-width="1.3" stroke-linecap="round"><circle cx="12" cy="10" r="4.6"/><ellipse cx="12" cy="10" rx="2" ry="4.6"/><path d="M7.4 10h9.2M8.5 18h7"/></g>',
    lens: '<g fill="none" stroke="currentColor" stroke-linecap="round"><circle cx="10.3" cy="10.3" r="6.4" stroke-width="2.8"/><path d="M15.2 15.2l5 5" stroke-width="3.8"/></g>',
    shield: '<path d="M12 2l8.5 3.2v5.3c0 5.4-3.6 9.3-8.5 11.5-4.9-2.2-8.5-6.1-8.5-11.5V5.2z"/><path d="M8 11.8l2.8 2.8 5.2-5.4" fill="none" stroke="var(--cut)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>',
    gear: '<path fill-rule="evenodd" d="M19.3 10.0L21.9 10.3L21.9 13.7L19.3 14.0L18.6 15.7L20.2 17.8L17.8 20.2L15.7 18.6L14.0 19.3L13.7 21.9L10.3 21.9L10.0 19.3L8.3 18.6L6.2 20.2L3.8 17.8L5.4 15.7L4.7 14.0L2.1 13.7L2.1 10.3L4.7 10.0L5.4 8.3L3.8 6.2L6.2 3.8L8.3 5.4L10.0 4.7L10.3 2.1L13.7 2.1L14.0 4.7L15.7 5.4L17.8 3.8L20.2 6.2L18.6 8.3ZM15.4 12a3.4 3.4 0 1 0-6.8 0 3.4 3.4 0 1 0 6.8 0Z"/>'
  };
  function dockIco(name) { var d = document.createElement("span"); d.className = "ui-ico dk-ico"; d.setAttribute("aria-hidden", "true"); d.innerHTML = '<svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor">' + DOCK_ICONS[name] + "</svg>"; return d; }
  // Menu sounds: a tick as the mouse reaches a button, a click when it is pressed. Both follow the Sound setting.
  (function () {
    var nav = $("dock"); if (!nav) return;
    var over = null;
    function btn(e) { return e.target.closest ? e.target.closest("button") : null; }
    nav.addEventListener("pointerover", function (e) { var b = btn(e), id = b && b.id; if (e.pointerType !== "touch" && id && id !== over) sfx("tick"); over = id || over; });
    nav.addEventListener("pointerleave", function () { over = null; });
    nav.addEventListener("click", function (e) { if (btn(e)) sfx("click"); }, true);
  })();
  // ---- Passport popover: stats live right under the agent name/rank
  function closePassportPop() { view.passportPop = false; var n = document.getElementById("passportPop"); if (n) n.remove(); var b = $("agentChip"); if (b) b.setAttribute("aria-expanded", "false"); }
  function openPassportPop() {
    closePassportPop(); view.passportPop = true;
    var pl = MA.read().player, st = CE.profileStats(state), next = MA.nextRankInfo(pl.stars, pl.solved);
    function tile(id, ic, n, lbl) { return el("div", { class: "pf-tile", id: id }, [ico(ic, 22, "pf-ico"), el("b", { class: "pf-n" }, String(n)), el("span", { class: "pf-l" }, lbl)]); }
    var node = el("div", { class: "passpop", id: "passportPop", role: "dialog", "aria-label": "Passport" }, [
      el("div", { class: "ph-row" }, [el("b", null, "Passport"), el("button", { class: "btn x-close", id: "ppClose", "aria-label": "Close", on: { click: closePassportPop } }, "Close")]),
      el("div", { class: "pf-tiles" }, [tile("pfCities", "city", st.cities, "Cities visited"), tile("pfArrests", "cuffs", st.arrests, "Arrests made"), tile("pfLab", "flask", st.labScore, "Lab score")]),
      next ? el("div", { class: "mute pf-next" }, "Next rank: " + next.name + (next.starsRemaining ? " (" + next.starsRemaining + " more stars)" : "")) : el("div", { class: "mute pf-next" }, "Top rank!"),
      el("div", { class: "pass-st" }, [ico("stamp", 18), el("b", null, " Stamps · " + state.passport.length)]),
      el("div", { class: "pf-stamps", id: "pfStamps" }, state.passport.length ? state.passport.map(function (s2) { return el("span", { class: "stamp" }, s2.city + ", " + s2.country); }) : el("div", { class: "mute" }, "No stamps yet. Solve a case to get one."))
    ]);
    document.body.appendChild(node); var b = $("agentChip"); if (b) b.setAttribute("aria-expanded", "true");
  }
  // ---- Escape closes the top-most thing: Passport pop-over, side panel, comms drawer, any sheet
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || e.defaultPrevented) return;
    var tag = (e.target && e.target.tagName || "").toLowerCase(); if (tag === "input" || tag === "textarea") { if (e.target.blur) e.target.blur(); }
    if (view.passportPop) { closePassportPop(); e.preventDefault(); return; }
    var l = $("layer");
    if (l && l.children.length) { if (l.querySelector("#callVeil, #obWelcome, #chiefOffer")) return; closeLayer(); if (view.dossier) view.dossier = false; e.preventDefault(); return; }   // a live call is ended with its own button
    if (view.intelOpen) { closeIntel(); e.preventDefault(); return; }
    if (view.drawer) { closeDrawer(); e.preventDefault(); return; }
    if (typeof sideShown === "function" && sideShown()) { closeSide(); render(); e.preventDefault(); return; }
    if (map && view.selected) { try { map.closeCard(); } catch (er) {} e.preventDefault(); }
  });
  var mapFx = null;
  function initMap() {
    map = CM.create($("map"), {
      hq: HQ,
      cardFor: pinCard,
      onPlace: function (p) { sfx("click"); view.mapPlace = p.id; setIntel(p); if (travel) pickDest(p.id); },
      onLandmark: function (id) { openLandmark(id); },
      onHover: function (id, e) { if (id === "country") sfx("tick"); else hoverTip(id, e); },   // a country ticks; a landmark shows its name
      onAgent: function (id) { sfx("click"); agentTapped(id); },
      onAlert: function (placeId) { var a = crew()[0]; sfx("click"); if (a && !popupBusy()) startPlot(a.id, placeId); },
      onCountry: function (iso2) {
        var here = WF.placesByIso2 ? WF.placesByIso2(iso2) : [];
        if (here.length) setIntel(here[0]);
        openFactbook(iso2);
      }
    });
    if (window.LandmarkHints) LandmarkHints.load();                          // offline file, tiny: ready before the first landmark tap

    var land = MG.getLand();
    if (land) map.setLand(land);
    if (MG.getOverlays && MG.getOverlays()) map.setOverlays(MG.getOverlays());
    else $("map").appendChild(el("div", { class: "mapnote" }, "Map shapes are missing, but the city pins still work."));
    map.drawPins();
    if (window.MapFx) { try { mapFx = window.MapFx.attach(map); } catch (e) { mapFx = null; } }   // CRT glass, clouds, boats, landmark silhouettes (decorative)
    if (WF.extraPlaces) map.setCities(WF.extraPlaces().map(function (p) { return { id: p.id, n: p.city, la: p.lat, lo: p.lon, t: p.tier || 2, k: p.capital ? "cap" : "city", i: p.isl ? 1 : 0 }; }));
  }
  // Tap a stationed agent on the map: give orders if they are waiting at a scene, otherwise show where they are.
  function agentTapped(id) {
    var a = state && state.agents[id], c = curCase(); if (!a) return;
    var d = AR.byId(id);
    if (plotter || travel) return;
    if (a.status === "traveling") { toast(d.name + " is on the way. Hang tight!"); return; }
    if (a.status === "onScene" && a.assignment && c && a.assignment.caseId === c.id) { delete view.dismissed[id]; selectAgent(id); return; }
    agentSheet(id);
  }
  // Tell the voice system who is in the cast right now (chief + every agent on the roster) so each gets a distinct voice.
  function syncCast() {
    if (!window.CommsAudio || !CA.setCast || !state) return;
    CA.setCast([{ id: "chief", prefer: ["daniel", "david", "mark", "guy"], gender: "m" }].concat(Object.keys(state.agents).sort().map(function (id) { var d = AR.byId(id); return { id: id, prefer: (d && d.prefer) || [], gender: d && d.gender || null }; })));
  }
  function pushMap() {
    if (!map || !state) return;
    var now = Date.now();
    var pos = CE.agentPositions(state, now);
    pos.forEach(function (p) { var a = state.agents[p.id]; if (a && a.assignment && a.assignment.legs && p.status === "traveling") p.__legs = a.assignment.legs; });
    var c = curCase();
    markLocked();
    map.update({ agents: pos, pings: state.pings || [], caseRoute: c ? CE.currentRouteIds(c) : [], alerts: alertList(c) });
  }

  // ------------------------------------------------------------------ Wave 11: center stage (City Scene / World Map) + agent roster
  // The three scene actions are the three existing on-scene orders (AR.FOCUS), so they reuse CE.giveOrders and its clue generation unchanged.
  var SCENE_ACTS = [
    { focus: "locals", label: "Question Local Witness", hint: "Ask around. What did the suspect look like?", icon: "talk" },
    { focus: "records", label: "Search the Scene", hint: "Look over the scene and the records.", icon: "search" },
    { focus: "transit", label: "Check Transit Hub", hint: "Tickets and stations. Where did they go?", icon: "train" }
  ];
  var SPEC_ICON = { transit: "train", locals: "talk", records: "search" };
  function setStage(s) { stopVoice(); view.stage = s === "scene" || s === "counter" || s === "finale" ? s : "map"; renderStage(); syncPaused(); }
  // ---- Wave 12: suspect counter-attacks (scrambled radio / fake tip). Logic in counter-attack.js, card in counter-ui.js.
  function counterOdds() {
    var q = query.get("counter");
    if (q === "0" || q === "off") return 0;
    if (q === "1" || q === "always") return 1;
    if (q != null && isFinite(Number(q))) return Math.max(0, Math.min(1, Number(q)));
    return navigator.webdriver || !Features.on("counter") ? 0 : null;           // null = CounterAttack.ODDS; automated tests stay deterministic unless they ask
  }
  // ---- Wave 13: city alert pins (radial countdown ring). Logic in alert-pins.js; the map draws them.
  var AP = window.AlertPins;
  function etaFor(placeId) { var a = crew()[0], t = a && place(placeId) ? tripFor(a, place(placeId)) : null; return t ? t.totalMinutes * 60000 : 0; }
  // Rookie cases show the flagged leads as soon as the clues are in; standard cases keep them back while the ring runs, then reveal them once two clues are connected.
  function rookiePins() { var q = query.get("pins"); if (q === "rookie") return true; if (q === "standard") return false; return MA.rankLevel(MA.read()) <= 2; }
  function cluesConnected(c, left) {
    var QZ = window.ClueQuiz; if (left <= 1) return true; if (!QZ) return true;
    var qs = QZ.list(c, CE, quizDeps()).filter(function (q) { return !q.direct; }), done = qs.filter(function (q) { return q.state.done; }).length;
    if (qs.length === 0) { var hp = AP.activeAll(c).filter(function (v) { return v.state === "hot"; })[0]; return !hp || AP.frac(hp) <= (CE.hasTravelClue(c) ? 0.85 : 0.4); }   // Wave 18: with only appearance clues on file, the flags wait much longer (never a dead end, but no free direction either)   // nothing to connect: the trail itself brings the leads in shortly
    return done >= Math.min(2, qs.length);
  }
  // ---- Wave 15: music mood follows the situation; the radar chime announces new candidate pins -------------------------------------
  var moodHold = null;
  function moodSituation() {
    var c = state && curCase(), pins = c && AP ? AP.view(c) : [];
    var hot = !!(c && c.progress >= 0) && pins.some(function (p) { return p.state === "hot"; }), cold = !hot && pins.some(function (p) { return p.state === "cold"; });
    return { solved: !!(moodHold && moodHold.until > Date.now()), counter: view.stage === "counter", finale: view.stage === "finale", reading: referenceOpen(), hot: hot, cold: cold || !!(c && c.sceneTrail && c.sceneTrail.hot === false && !hot) };
  }
  function syncMood() { if (!window.Ambience || !state) return; var m = window.Ambience.moodFor(moodSituation()); if (m !== window.Ambience.mood()) window.Ambience.setMood(m); }
  function pinChime(after) {
    var tries = 0;
    (function go() {
      var syn = window.speechSynthesis;
      if (soundOn && syn && syn.speaking && tries++ < 12) return setTimeout(go, 250);   // never talk over Sofia: wait for her to finish, then ping
      sfx("lock"); if (after) setTimeout(after, soundOn ? 900 : 0);
    })();
  }
  // Sofia thinks the clues through out loud, like a former desk analyst: natural, in-world, never a UI manual. The pins are only the leads HQ has flagged so far.
  function sofiaReasons(c, stage) {
    var id = CE.partnerIds(state)[0], st = c.stops[c.lead], part = st && st.parts && st.parts[0], clue = part && part.text ? part.text.replace(/\.$/, "") : "", names = AP.view(c).map(function (v) { return cityName(v.placeId); });
    var list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0] || "";
    var D = window.Dialogue, line = stage === "hold" ? D.line("sofiaHintHold") : clue ? D.line("sofiaHintClue", { clue: clue, list: list }) : D.line("sofiaHintPlain", { list: list });
    toast(line); if (stage === "hold") speak(id, line); else pinChime(function () { speak(id, line); });
  }
  function syncPins() {
    var c = state && curCase(); if (!c || !AP || c.status === "solved") return;
    if (!CLASSIC && c.progress >= 0) return;
    var a = crew()[0], lead = AP.leadPlace(c, CE), cand = c.progress < 0 ? null : CE.currentCandidates(c);
    if (cand && !cand.revealed && cand.candidateIds.length > 1) {
      var truth = c.route[c.lead], left = cand.candidateIds.filter(function (id) { return !c.ruledOut[id]; });
      if (a && a.status === "onScene" && a.stationPlaceId === truth) return;
      if (!AP.hasSet(c)) {
        var decoys = AP.pickDecoys({ trueId: truth, nearIds: cand.candidateIds.filter(function (id) { return id !== truth && !(window.SofiaWalkthrough && window.SofiaWalkthrough.isDistractor(c, id)); }), routeIds: c.route, recentIds: recentIds(), pool: openPlaces(), total: 3 + Math.floor(Math.random() * 2), rng: Math.random });
        if (AP.spawnSet(c, { trueId: truth, decoys: decoys }, Date.now(), { etaMs: etaFor(truth), hidden: !rookiePins() })) { save(); if (rookiePins()) sofiaReasons(c, "show"); else sofiaReasons(c, "hold", true); }
      }
      if (AP.hiddenSet(c) && cluesConnected(c, left.length)) { AP.reveal(c); save(); sofiaReasons(c, "show"); }
      return;
    }
    if (!lead) return;
    if (a && a.status === "onScene" && a.stationPlaceId === lead) return;
    if (AP.spawn(c, lead, Date.now(), { etaMs: etaFor(lead), label: c.progress < 0 ? "Crime scene" : "New lead" })) save();
  }
  function pinsPaused() { return popupBusy() || readingNow(); }
  // Wave 15: while any popup is open the ring is paused, and so is the urgent flash (CSS reads .pins-paused on the desk).
  function syncPaused() { var on = !!(state && pinsPaused()), dk = document.querySelector(".desk"); if (dk) dk.classList.toggle("pins-paused", on); document.body.classList.toggle("pins-paused", on); }   // body too: popups live outside .desk
  var URGENT_FRAC = 0.25;
  function alertList(c) {
    return !c || !AP ? [] : AP.view(c).map(function (v) { return { id: v.id, placeId: v.placeId, frac: v.frac, state: v.state, urgent: v.state === "hot" && v.frac > 0 && v.frac <= URGENT_FRAC, icon: v.state === "cold" ? "…" : v.kind === "lead" && c.progress < 0 ? "?" : "!" }; });
  }
  function pinTick() {
    var c = state && curCase(); if (!c || !AP) return;
    var went = AP.tick(c, Date.now(), pinsPaused()); syncPaused(); syncMood();
    if (went) { save(); toast("The trail in " + cityName(went.placeId) + " has gone cold. Sofia can still go and look."); plotEvent("coldTrail", { placeId: went.placeId }); }
    plotScan();
    renderNextHint();
  }
  function arrivalFor(placeId) { var c = state && curCase(); if (!c || !AP) return; AP.arrive(c, placeId, Date.now()); save(); }
  // Cold at the final stop: the suspect has moved. HQ points the final stop at a fresh sighting (a new hot pin), so there is never a dead end.
  function relocateIfCold(c, agentId) {
    if (!c || !c.coldFinal || !AP) return false;
    var inRoute = {}; c.route.forEach(function (id) { inRoute[id] = true; });
    var here = place(c.route[c.route.length - 1]), pool = openPlaces().filter(function (p) { return !inRoute[p.id] && (!here || p.iso2 !== here.iso2); });
    if (!pool.length) pool = openPlaces().filter(function (p) { return !inRoute[p.id]; }); if (!pool.length) return false;
    var np = pool[Math.floor(Math.random() * pool.length)]; AP.relocate(c, np.id); c.sceneTrail = null;
    CE.addBoard(c, ctx(), { type: "hq", text: "HQ has a new sighting: the suspect was seen in " + np.city + "! Send " + partnerFirst() + " fast." });
    AP.spawn(c, np.id, Date.now(), { etaMs: etaFor(np.id), label: "New sighting" }); save();
    toast("New sighting in " + np.city + "! Tap the alert pin.");
    return true;
  }
  // ---- Wave 12b: map-first layout. The map is the canvas; the side panel, City Scene, counter-attacks and call rings are popups over a dimmed map, one at a time.
  var CLASSIC = query.get("layout") === "classic";               // dev/tests: the old always-visible right column
  function sideShown() { return !CLASSIC && !!view.sideOpen; }
  function pendingQuiz(c) { var QZ = window.ClueQuiz, cand = c && CE.currentCandidates(c); return cand && QZ ? QZ.list(c, CE, quizDeps()).filter(function (q) { return !q.direct && !q.state.done; }).length : 0; }
  function layerBusy() { var l = $("layer"); return !!(l && l.children.length) || !!document.querySelector(".ring, #callVeil"); }
  // Is any popup up that an incoming call (or a counter-attack) must wait behind?
  function popupBusy() { return layerBusy() || sideShown() || !!view.drawer || view.stage === "scene" || view.stage === "counter" || view.stage === "finale"; }
  function closeSide() { view.sideOpen = false; var dk = document.querySelector(".desk"); if (dk) dk.classList.remove("side-open"); }
  function counterOpen(c) { return !!(c && window.CounterAttack && window.CounterAttack.isOpen(c)); }
  function partnerFirst() { var id = CE.partnerIds(state)[0], d = id && AR.byId(id); return d ? d.name.split(" ")[0] : "Sofia"; }
  function maybeCounter(trigger) {
    var c = curCase(), CA = window.CounterAttack; if (!c || !CA || !window.CounterUI) return false;
    if (layerBusy() || sideShown() || view.drawer) { view.pendingCounter = trigger; return false; }       // one popup at a time: it waits its turn
    view.pendingCounter = null; closeSide();
    var cx = ctx(); cx.counterOdds = counterOdds();
    var deps = quizDeps(); deps.pool = openPlaces();
    var pa = state.agents[CE.partnerIds(state)[0]]; deps.focusPlaceId = pa ? (pa.status === "traveling" && pa.assignment ? pa.assignment.toPlaceId : pa.stationPlaceId) : null;   // counter-attacks are about the run in progress
    var k = CA.roll(c, cx, trigger, deps); if (!k) return false;
    save(); if (plotter) plotter.cancel(); cancelTravel();
    view.stage = "counter"; sfx("click"); render();
    speak(CE.partnerIds(state)[0], CA.lines(partnerFirst(), k.kind).intro.replace(/^[^:]+: /, ""));
    return true;
  }
  function renderCounter(c) {
    var sc = $("scene"); if (!sc) return;
    var id = CE.partnerIds(state)[0];
    window.CounterUI.render(sc, c, { name: AR.byId(id).name, ctx: ctx(), deps: quizDeps(), fileTab: fileTab, speak: function (t) { speak(id, t.replace(/^[^:]+: /, "")); },
      openFactbook: function () { var a = state.agents[id]; var p = a && place(a.stationPlaceId); $("scene").style.visibility = "hidden"; openFactbook(p && p.iso2); },
      onChange: function () { save(); renderRoster(); updateGauge(); },
      onClose: function () { save(); $("scene").innerHTML = ""; view.stage = defaultSceneAgent(c) && state.agents[defaultSceneAgent(c)].status === "onScene" ? "scene" : "map"; render(); } });
  }
  function defaultSceneAgent(c) {
    var ids = CE.partnerIds(state);
    var on = ids.filter(function (id) { var a = state.agents[id]; return a.status === "onScene" && a.assignment && c && a.assignment.caseId === c.id; })[0];
    return on || ids[0] || null;
  }
  // Tap an agent card (or a waiting agent's map token): the stage turns to the city they are in.
  function selectAgent(id) {
    var c = curCase();
    if (!c) { toast("Take a case first, then choose an agent."); return; }
    if (!id || !state.agents[id]) return;
    if (plotter) plotter.cancel();
    cancelTravel(); closeSide();
    view.sceneAgent = id; view.stage = counterOpen(c) ? "counter" : "scene"; sfx("click"); render();
  }
  function agentStatus(c, id) {
    var a = state.agents[id], b = c && c.board.length ? c.board[c.board.length - 1] : null;
    if (counterOpen(c) && a.status !== "traveling") return { key: "alert", text: "DECODE THIS!" };
    if (apprehendReady(c)) return { key: "alert", text: "SUSPECT SPOTTED!" };
    if (a.status === "traveling" && a.assignment) return { key: "enroute", text: "EN ROUTE TO " + cityName(a.assignment.toPlaceId).toUpperCase() };
    if (a.status === "onScene" && a.assignment && c && a.assignment.caseId === c.id) return { key: "waiting", text: "NEEDS ORDERS" };
    if (b && b.agentId === id && /^(trail|suspect|lucky|located)$/.test(b.type)) return { key: "clue", text: "CLUE FOUND" };
    if (c && AP && AP.active(c) && AP.active(c).state === "hot" && a.status !== "onScene") return { key: "go", text: "TAP THE ALERT PIN!" };
    if (c && pendingQuiz(c)) return { key: "clue", text: "CLUE TO SOLVE: OPEN CASE" };
    return { key: "ready", text: "READY IN " + cityName(a.stationPlaceId).toUpperCase() };
  }
  function renderRoster() {
    var box = $("roster"); if (!box || !state) return;
    var c = curCase(); box.innerHTML = "";
    if (!CLASSIC) { renderSofiaWindow(box, c); return; }
    CE.partnerIds(state).forEach(function (id) {
      var a = state.agents[id], d = AR.byId(id); if (!d) return;
      var st = agentStatus(c, id), sel = view.stage === "scene" && view.sceneAgent === id, bn = view.banter && view.banter[id] && a.status === "onScene" && view.banter[id].placeId === a.stationPlaceId && Date.now() - view.banter[id].at < BANTER_MS ? view.banter[id] : null;
      var trust = "Trust " + a.rapport + "/5", spec = d.specialty ? d.specialty.toUpperCase() : "";
      box.appendChild(el("button", { class: "rcard r-" + st.key + (sel ? " on" : ""), "data-rid": id, "data-status": st.key, "aria-pressed": sel ? "true" : "false", "aria-label": d.name + ", " + st.text.toLowerCase(), on: { click: function () { selectAgent(id); } } }, [
        el("span", { class: "r-badge" }, a.status === "traveling" ? el("span", { "data-reta": id }, st.text) : st.text),
        el("span", { class: "r-comms", "aria-hidden": "true", title: "Voice link is fuzzy: speaking over a backup channel" }, [ico("radio", 16), " COMMS DEGRADED"]),
        el("span", { class: "r-row" }, [
          el("span", { class: "r-port", "aria-hidden": "true" }, d.badge || d.name.charAt(0)),
          el("span", { class: "r-main" }, [
            el("b", { class: "r-name" }, d.name.split(" ")[0]),
            el("span", { class: "r-meta" }, [el("span", { class: "r-lv" }, "LV " + a.level), el("span", { class: "r-hearts" }, trust)])
          ]),
          el("span", { class: "r-spec", title: "Best at " + AR.FOCUS[d.specialty].label }, [el("span", { class: "r-spec-ico", "aria-hidden": "true" }, SPEC_ICON[d.specialty] ? ico(SPEC_ICON[d.specialty], 16) : null), el("small", null, spec)])
        ]),
        bn ? el("span", { class: "r-banter", "data-kind": bn.kind, title: bn.text }, "“" + bn.text + "”") : null
      ]));
    });
  }
  function wxFor(pl) {
    if (!view.wx[pl.id]) view.wx[pl.id] = IC.fetchWeather(pl).then(function (w) { var cu = w.current, d = IC.wx(cu.code); return (w.estimate ? "≈ " : "") + cu.temp + "°C · " + d[0]; }).catch(function () { return ""; });
    return view.wx[pl.id];
  }
  function sceneHero(pl, isDay) {
    var key = pl.id + (isDay ? "d" : "n");
    if (view.heroes.key !== key) {
      var box = el("div", { class: "sc-hero-img" });
      if (window.ImageAssets) window.ImageAssets.mountCity(box, pl, { isDay: isDay }); else if (window.CityVisual) box.appendChild(window.CityVisual.hero(pl, { isDay: isDay }));
      view.heroes = { key: key, node: box };
    }
    return view.heroes.node;
  }
  // The newest thing this agent (or HQ) has said on the case, shown as a speech card rather than an inbox row.
  function sceneLine(c, ag) {
    var board = c.board || [], b = board.slice().reverse().filter(function (x) { return x.agentId === ag.id; })[0] || board[board.length - 1];
    if (!b) return null;
    var def = b.agentId ? AR.byId(b.agentId) : (AR.byId("sofia") || null), text = b.text;   // on-scene findings come from Sofia, never an anonymous "HQ"
    if (def) { try { text = CE.firstPerson(b.text, def); } catch (e) {} }
    return { b: b, def: def, name: def ? def.name : "HQ", badge: def ? def.badge : "HQ", text: text, label: b.type === "scene" ? "On the scene" : (ENTRY_LABEL[b.type] || "Report") };
  }
  // ---- Wave 11: warrant progress + INTERCEPT SUSPECT. The button is always there while the partner is on scene; pressing it early gets a friendly nudge, never a dead end.
  function warrantSteps(c) {
    var nb = (c.notebook && c.notebook.traits) || {}, pinned = Object.keys(nb).length, m = WE.matchingLineup(c), total = (c.lineup || []).length;
    return { pinned: pinned, matches: m.length, total: total, warrant: !!c.warrant, name: c.warrant && c.warrant.name };
  }
  // The City Scene keeps to three investigation choices plus one compact Dossier / Warrant pill. Catching the suspect is Sofia's call (see apprehendReady).
  function warrantPill(c) {
    var w = warrantSteps(c), valid = !!(c.warrant && c.suspect && c.warrant.suspectId === c.suspect.id), step = w.warrant ? 3 : w.matches === 1 ? 2 : w.pinned ? 1 : 0;
    var line = w.warrant ? "Warrant ready for " + w.name : !w.pinned ? "Warrant: add clues in the Case" : w.matches === 1 ? "One match! Print the warrant" : "Warrant: " + w.matches + " match your notes";
    return el("button", { class: "sc-wpill" + (w.warrant ? " ready" : ""), id: "warrantPill", "data-step": String(step), "aria-label": line + ". Open the dossier.", on: { click: function () { openDossier("suspect"); } } },
      [el("span", { class: "sc-wico", "aria-hidden": "true" }, ico("folder", 18)), el("span", { id: "warrantLine" }, line), el("span", { class: "sc-wsteps", "aria-hidden": "true" }, [1, 2, 3].map(function (n) { return el("i", { class: step >= n ? "on" : "" }); }))]);
  }
  // Sofia calls it in only when ALL are true: the trail was still hot when she arrived, she is in the suspect's current city, and the warrant in the Dossier is for the right person.
  function apprehendReady(c) {
    var a = c && crew()[0]; if (!c || !a || !AP || c.status === "solved" || c.coldFinal || a.status === "traveling") return false;
    var st = c.sceneTrail, fin = c.route[CE.finalIdx(c)];
    return !!(st && st.hot && st.placeId === fin && a.stationPlaceId === fin && c.warrant && c.suspect && c.warrant.suspectId === c.suspect.id);
  }
  function spottedCard(c, ag, first) {
    return el("div", { class: "sc-spotted", id: "spottedCard", role: "alert" }, [
      el("div", { class: "sc-sp-h" }, [ico("alert", 22), " SUSPECT SPOTTED!"]),
      window.OpenPeeps && c.suspect ? el("div", { class: "sc-sp-p" }, window.OpenPeeps.node(c.suspect, { size: 84, state: "scheming", badges: false })) : null,
      el("div", { class: "sc-sp-t" }, first + ": Suspect spotted. Your warrant matches! Ready to move in?"),
      el("button", { class: "btn pink big", id: "moveInBtn", on: { click: function () { view.stage = "finale"; render(); } } }, "Move In")]);
  }
  function renderFinale(c) {
    var sc = $("scene"), id = CE.partnerIds(state)[0];
    window.FinaleUI.render(sc, { name: AR.byId(id).name, fileTab: fileTab, sfx: sfx, speak: function (t) { speak(id, t.replace(/^[^:]+: /, "")); }, onDone: function () { sc.innerHTML = ""; view.stage = "map"; arrest(c.id, id); } });
  }
  // Once per arrival-and-warrant: bring Sofia's alert up (the City Scene popup) as soon as nothing else is open.
  function maybeSpotted() {
    var c = state && curCase(); if (!c || !apprehendReady(c) || view.stage === "finale") return;
    var key = c.id + ":" + (c.sceneTrail.at || 0) + ":" + c.warrant.issuedAt;
    if (view.spottedKey === key || layerBusy() || view.drawer || view.stage === "counter") return;
    view.spottedKey = key; view.sceneAgent = CE.partnerIds(state)[0]; view.stage = "scene";
    speak(view.sceneAgent, quick("spotted", c.id)); render();
  }
  // one of Sofia's quick lines, as worded in the Script Editor
  function quick(kind, seed, vars) { return window.Dialogue.quick("sofia", kind, String(seed) + kind, vars); }
  // so a line can know things about the city it names: first visit, famous sight, daytime
  function placeInfo(name) {
    var WF = window.WorldFactbook, pl = WF && WF.PLACES.filter(function (p) { return p.city === name || p.city.replace(/\.$/, "") === name; })[0]; if (!pl || !state) return null;
    var a = state.agents[CE.partnerIds(state)[0]], here = a && a.status !== "traveling" && a.stationPlaceId === pl.id;
    return { id: pl.id, iso2: pl.iso2, city: pl.city, visits: Math.max(0, CE.visitCount(state, pl.id) - (here ? 1 : 0)), isDay: IC.localTime(pl.tz).isDay };
  }
  if (window.Dialogue) window.Dialogue.setPlaceLookup(placeInfo);
  // Caught: a short stamp beat (sting + voice) before the star summary.
  function captureBeat(c, agentId) {
    var s = c.summary, d = AR.byId(agentId); if (!s) return;
    var hooks = window.SuspectHooks && c.suspect ? window.SuspectHooks.forSuspect(c.suspect, (roster.crimeRings || {})[c.suspect.ringId]) : null;
    moodHold = { until: Date.now() + 30000 }; syncMood(); sfx("notify");
    var SQ = window.SuspectQuips, nq = SQ && c.suspect ? SQ.forSuspect(c.suspect) : null, DL = window.Dialogue;
    // the voices take turns on one channel: the suspect's native quip as CAUGHT! lands, then the Chief confirms the bust
    if (nq && window.VoicePlayer && soundOn) setTimeout(function () { if ($("captureBeat")) window.VoicePlayer.say({ role: "suspect", lang: nq.lang, text: nq.native, altText: nq.en, suspectId: c.suspect.id }); }, 500);
    else setTimeout(function () { speak(agentId, quick("caught", c.id, { name: s.suspect.name })); }, 300);
    setTimeout(function () { if ($("captureBeat")) chiefBeat("bust", c.id); }, 2600);
    // the portrait starts focused and scheming, then flips to the busted face as CAUGHT! is stamped
    var OPN = window.OpenPeeps && window.OpenPeeps.available(), still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var pn = OPN && c.suspect ? window.OpenPeeps.node(c.suspect, { size: 150, state: "scheming" }) : (window.SketchOverlay && c.suspect ? suspectNode(c.suspect, { size: 120, layers: ["stamp:CAUGHT"] }) : null);
    if (OPN && pn) { if (still) window.OpenPeeps.setState(pn, "caught"); else setTimeout(function () { window.OpenPeeps.setState(pn, "caught"); sfx("click"); }, 450); }
    openLayer(el("div", { class: "sheet capture", id: "captureBeat", role: "dialog", "aria-label": "Suspect caught" }, [
      OPN ? null : el("div", { class: "cap-stamp" }, "CAUGHT!"),
      pn,
      el("h1", null, s.suspect.name + " is under arrest!"),
      nq ? el("div", { class: "cap-quip", id: "capQuip", "data-lang": nq.lang }, [el("span", { class: "cap-native", lang: nq.lang }, "“" + nq.native + "”"), el("span", { class: "cap-sub", id: "capQuipEn" }, nq.en)]) : hooks ? el("div", { class: "cap-quip", id: "capQuip" }, "“" + hooks.quip + "”") : null,
      el("div", { class: "mute" }, d.name + " made the intercept. Great teamwork!"),
      el("button", { class: "btn pink", id: "captureNext", style: "margin-top:14px;width:100%", on: { click: function () { showSummary(c); } } }, "See the report")
    ]));
  }
  // An arrest that did not work: always friendly, always says what to do next.
  function interceptMiss(r) {
    openLayer(el("div", { class: "sheet", id: "interceptMiss", role: "dialog", "aria-label": "Intercept result" }, [
      el("h1", null, r.outcome === "false-arrest" ? "Wrong person!" : "Not this time!"),
      el("div", { style: "font-size:17px;line-height:1.5" }, r.text || "Nothing happened."),
      el("div", { class: "mute", style: "margin-top:8px" }, "No problem. Keep following the clues. The trail is still open!"),
      el("button", { class: "btn pink", id: "missOk", style: "margin-top:14px;width:100%", on: { click: closeLayer } }, "Keep going")
    ]));
  }
  // A "file tab" header strip (agency > file > place), the manila-folder feel shared by the City Scene, Dossier and Brief.
  function fileTab(crumbs, right) {
    return el("div", { class: "ftab", "aria-hidden": "true" }, [el("span", { class: "ftab-ico" }), el("span", { class: "ftab-t" }, crumbs.join("  ›  ")), right ? el("span", { class: "ftab-r" }, right) : null]);
  }
  function renderScene(c) {
    var sc = $("scene"); if (!sc) return;
    var ag = state.agents[view.sceneAgent] || state.agents[defaultSceneAgent(c)]; if (!ag) { sc.innerHTML = ""; return; }
    view.sceneAgent = ag.id;
    var d = AR.byId(ag.id), trav = ag.status === "traveling" && ag.assignment, here = trav ? (ag.assignment.fromPlaceId || ag.stationPlaceId) : ag.stationPlaceId, pl = place(here); if (!pl) return;
    var onScene = ag.status === "onScene" && ag.assignment && ag.assignment.caseId === c.id, t = IC.localTime(pl.tz), st = agentStatus(c, ag.id), line = sceneLine(c, ag);
    if (line && c.board.length) { var sk = c.id + ":" + c.board.length + ":" + ag.id; if (!view.spoke) view.spoke = {}; if (!view.spoke[sk]) { view.spoke[sk] = true; view.sceneSpokeAt = Date.now(); if (line.def) speak(line.b.agentId || line.def.id, line.text); else chiefSpeak(line.text); } }   // Sofia reports what she found out loud: no "Hear it" button
    var wx = el("span", { class: "sc-wx", id: "sceneWx" }, ""); wxFor(pl).then(function (txt) { wx.textContent = txt; });
    var flavor = (CE.factSummary(countries[pl.iso2] || null, pl) || []).filter(function (r) { return !r.flagSrc && r.text && !/^where/i.test(r.label); })[0];
    var first = d.name.split(" ")[0];
    var acts = SCENE_ACTS.map(function (x) {
      return el("button", { class: "sc-act" + (d.specialty === x.focus ? " fav" : ""), "data-focus": x.focus, disabled: !onScene, on: { click: function () { orders(c.id, ag.id, x.focus); } } }, [
        el("span", { class: "sc-ico", "aria-hidden": "true" }, ico(x.icon, 22)),
        el("span", { class: "sc-at" }, [el("b", null, x.label), el("small", null, x.hint)]),
        d.specialty === x.focus ? el("span", { class: "sc-star", title: first + "'s specialty" }, "Best") : null
      ]);
    });
    var tip = onScene ? first + " is here and waiting. Pick one!" : trav ? first + " is on the way to " + cityName(ag.assignment.toPlaceId) + ". Hang tight!" : first + " is ready. Send them to a city to start looking.";
    sc.innerHTML = "";
    sc.appendChild(el("button", { class: "btn sc-close x-close", id: "sceneClose", "aria-label": "Close City Scene", on: { click: function () { setStage("map"); renderRoster(); } } }, "Close"));
    sc.appendChild(el("div", { class: "sc-hero" }, [
      sceneHero(pl, t.isDay),
      el("div", { class: "sc-cap" }, [
        el("div", { class: "sc-city", id: "sceneCity" }, pl.city),
        el("div", { class: "sc-sub" }, [pl.country, " · ", el("span", { "data-sceneclock": pl.id }, t.text), ico(t.isDay ? "sun" : "moon", 16), " · ", wx])
      ]),
      el("div", { class: "sc-stamp sc-" + st.key }, st.key === "waiting" ? "ON SCENE" : st.key === "enroute" ? "EN ROUTE" : st.key === "clue" ? "CLUE FOUND" : "READY")
    ]));
    sc.appendChild(el("div", { class: "sc-body" }, [
      line ? el("div", { class: "sc-card sc-dialog", id: "sceneDialog" }, [
        el("div", { class: "sc-who" }, [el("span", { class: "sc-port", "aria-hidden": "true" }, line.badge), el("div", null, [el("b", null, line.name), el("div", { class: "sc-label" }, line.label)])]),
        el("div", { class: "sc-say" }, line.text)
      ]) : el("div", { class: "sc-card sc-dialog" }, el("div", { class: "sc-say" }, "Nothing to report yet.")),
      el("div", { class: "sc-card sc-actions", id: "sceneActions" }, [
        apprehendReady(c) ? spottedCard(c, ag, first) : null,
        el("div", { class: "sc-tip" }, tip),
        acts,
        onScene ? null : el("button", { class: "btn pink sc-go", id: "scenePlot", disabled: !!trav, on: { click: function () { startPlot(ag.id, null); } } }, trav ? "On the way…" : "Plot route for " + first)
      ])
    ]));
    sc.appendChild(el("div", { class: "sc-warrant", id: "sceneWarrant" }, [warrantPill(c)]));
    sc.appendChild(el("div", { class: "sc-foot" }, [
      el("button", { class: "btn", id: "sceneMapBtn", on: { click: function () { setStage("map"); render(); } } }, [ico("map", 18), " World Map"]),
      el("button", { class: "btn", id: "sceneFactbook", on: { click: function () { openFactbook(pl.iso2); } } }, [fbIcon(20), " About " + pl.country]),
      flavor ? el("span", { class: "sc-flavor mute" }, flavor.label + ": " + flavor.text) : null
    ]));
  }
  function renderStage() {
    var sc = $("scene"), c = state && curCase(); if (!sc) return;
    if (view.stage === "counter" && !(counterOpen(c) || (c && c.counter && $("counterResult")))) view.stage = "map";
    if (!c || !defaultSceneAgent(c)) view.stage = "map";
    var cnt = view.stage === "counter" || view.stage === "finale", on = view.stage === "scene" || cnt;
    if (on && view.sideOpen) { closeSide(); }
    sc.hidden = !on;
    var am = document.querySelector(".area-map"); if (am) am.classList.toggle("stage-scene", on);
    var dk = document.querySelector(".desk"); if (dk) { dk.classList.toggle("on-scene", on); dk.classList.toggle("on-counter", cnt); }
    [["stageScene", view.stage === "scene"], ["stageMap", !on]].forEach(function (x) { var b = $(x[0]); if (b) { b.classList.toggle("on", x[1]); b.setAttribute("aria-pressed", x[1] ? "true" : "false"); } });
    if (view.stage === "finale") renderFinale(c); else if (cnt) renderCounter(c); else if (on) { var F = fieldFlow(); if (F) F.scene(sc); else renderScene(c); }
  }

  // ------------------------------------------------------------------ render
  function render() {
    syncCast(); syncPaused(); syncMood();
    if (travel && (!curCase() || !state.agents[travel.agentId] || state.agents[travel.agentId].status === "traveling")) travel = null;
    var c = curCase();
    var active = CE.activeCases(state);
    if (!c || c.status === "solved") { view.caseId = active.length ? active[0].id : null; c = curCase(); }   // pick the case before the bar, so it gets its Case file button
    renderBar();
    syncPins();
    var dk1 = document.querySelector(".desk"); if (dk1) dk1.classList.toggle("no-case", !c);
    if (c) view.chiefOffered = false;
    var feed = $("feed"), side = $("side"); feed.innerHTML = ""; side.innerHTML = "";
    if (!c) {
      if (CLASSIC) feed.appendChild(el("div", { class: "empty" }, [          // the classic layout keeps its plain card; the HQ layout gets the Chief's call instead
        el("div", { class: "big" }, ico("badge", 56, "empty-ico")), el("h2", { style: "font-size:22px" }, "No open cases"),
        el("div", { class: "mute", style: "margin-bottom:12px" }, "Something sneaky is always going on somewhere. Ready?"),
        el("button", { class: "btn pink", on: { click: newCase } }, "Take a new case")
      ]));
      side.appendChild(renderSide(null));
      scheduleChiefOffer();
    } else {
      feed.appendChild(renderLeft(c)); side.appendChild(renderSide(c));
      // an agent who has just landed pulls the stage to their City Scene (once per arrival), where the three orders live
      var waiting = c.pings.map(function (id) { return state.agents[id]; }).filter(function (a) { return a && a.status === "onScene" && !view.dismissed[a.id]; })[0];
      if (waiting) { var ak = waiting.id + ":" + ((waiting.assignment && waiting.assignment.arrivalTime) || 0); if (!view.autoScene[ak] && !plotter && !travel) { view.autoScene[ak] = true; view.sceneAgent = waiting.id; if (!counterOpen(c)) view.stage = "scene"; } }
    }
    ensureIntelClose();
    if (!view.mapPlace && c) { var sp = place(c.route[Math.max(0, c.progress)]); if (sp) setIntel(sp); }
    if (!view.mapPlace && !c) setIntel(null);
    pushMap();
    renderStage(); renderRoster(); renderTravelDock(); renderSofiaDock(c);
    if (view.fileOf) { if ($("layer").querySelector("#suspectFile")) drawSuspectFile(); else view.fileOf = null; }
    else if (view.dossier) { if ($("layer").querySelector("#dossierSheet")) drawDossier(); else view.dossier = false; }
    if (state) checkIncoming(false);
    if (view.drawer) renderDrawer();
    renderNextHint();
  }
  var fieldReady = false;
  function fieldFlow() {
    var F = window.FieldFlow; if (CLASSIC || !F) return null;
    if (!fieldReady) {
      fieldReady = true;
      F.init({ el: el, ico: ico, view: view, CE: CE, state: function () { return state; }, curCase: curCase, partnerFirst: partnerFirst, place: place, cityName: cityName, countries: function () { return countries; },
        speak: speak, toast: toast, sfx: sfx, save: save, render: render, openLayer: openLayer, closeLayer: closeLayer, openDossier: openDossier, startPlot: startPlot,
        openFactbook: function (iso2, back) { openFactbook(iso2); view.fbBack = back || null; },
        localTime: function (tz) { return IC.localTime(tz); }, wxFor: wxFor, sceneHero: sceneHero, apprehendReady: apprehendReady, spottedCard: spottedCard, warrantSteps: warrantSteps,
        firstPerson: function (t, id) { try { return CE.firstPerson(t, AR.byId(id)); } catch (e) { return t; } },
        giveOrders: function (caseId, agentId, focus, only) { var r = CE.giveOrders(state, ctx(), { caseId: caseId, agentId: agentId, focus: focus, only: only }); if (r.ok) { markVoiced(); save(); setTimeout(function () { maybeCounter("orders"); }, 0); } return r; },
        openScene: function () { selectAgent(CE.partnerIds(state)[0]); }, closeScene: function () { setStage("map"); render(); },
        idleOnMap: function () { var c = curCase(); return !travel && !plotter && view.stage === "map" && !$("layer").firstChild && !view.drawer && !view.sideOpen && !!c && !counterOpen(c); } });
    }
    return F;
  }
  function renderNextHint() { var F = fieldFlow(); if (F) F.next(); }
  // One-tap music toggle in the top bar. The tap itself is the user gesture that unlocks audio (works offline: the music is synthesised or bundled).
  // Dev tools live behind ?dev=1: the old "+ Case" shortcut sits here instead of in the player's header.
  function devPanel() {
    openLayer(el("div", { class: "sheet", id: "devPanel", role: "dialog", "aria-label": "Dev tools" }, [
      el("div", { class: "row", style: "justify-content:space-between" }, [el("h1", { style: "margin:0" }, "Dev tools"), el("button", { class: "btn x-close", "aria-label": "Close", on: { click: closeLayer } }, "Close")]),
      el("div", { class: "mute", style: "margin:8px 0" }, "For testing the game."),
      el("button", { class: "btn gold", id: "devNewCase", style: "width:100%", on: { click: function () { closeLayer(); newCase(); } } }, "+ Case")
    ]));
  }
  function renderBar() {
    var p = MA.read().player;
    var next = MA.nextRankInfo(p.stars, p.solved);
    var tabs = el("div", { class: "tabs" }, CE.activeCases(state).map(function (c) {
      return el("button", { class: "casetab" + (c.id === view.caseId ? " on" : ""), on: { click: function () { view.caseId = c.id; view.selected = null; render(); if (map) map.focusPlace(c.route[Math.max(0, c.progress)]); } } }, "Case #" + c.number);
    }));
    if (CE.activeCases(state).length < 2) tabs = el("div", { class: "tabs" });
    var unread = CE.unreadCounts(state).all, cur = curCase();
    function lbl(t) { return el("span", { class: "lbl" }, t); }
    var bar = $("bar"); bar.innerHTML = "";
    var dock = CLASSIC ? bar : $("dock"); if (!CLASSIC) dock.innerHTML = "";
    var tools = {
      comms: el("button", { class: "btn iconbtn" + (unread ? " gold has-new" : ""), id: "commsBtn", title: "Comms", "aria-label": "Comms" + (unread ? ", " + unread + " unread" : ""), on: { click: function () { view.drawer ? closeDrawer() : openDrawer(); } } }, [dockIco("dish"), lbl(" Comms"), unread ? el("i", { class: "ndot" }, String(unread)) : null]),
      factbook: el("button", { class: "btn iconbtn", id: "factbookBtn", title: "World Factbook", "aria-label": "World Factbook", on: { click: function () { openFactbook(null); } } }, [dockIco("passport"), lbl(" Factbook")]),
      labs: !Features.on("labs") ? null : el("button", { class: "btn", id: "labsBtn", "aria-label": "Labs", on: { click: openLabs } }, [dockIco("lens"), lbl(" Labs")]),
      file: cur ? el("button", { class: "btn", id: "caseBtn", "aria-label": "Open the suspect dossier: notebook, clues, labs and history" + (pendingQuiz(cur) ? ". A clue question is waiting" : ""), on: { click: function () { if (!$("layer").querySelector("#dossierSheet")) view.dossier = false; if (!view.dossier) { closeSide(); openDossier(); } } } }, [dockIco("badge"), lbl(" Case file"), pendingQuiz(cur) ? el("i", { class: "dot", "aria-hidden": "true" }) : null]) : null,
      security: CLASSIC || !Features.on("security") ? null : el("button", { class: "btn", id: "securityBtn", "aria-label": "Security", on: { click: securitySheet } }, [dockIco("shield"), lbl(" Security")]),
      settings: el("button", { class: "btn", id: "settingsBtn", "aria-label": "Settings", on: { click: settingsSheet } }, [dockIco("gear"), lbl(" Settings")])
    };
    [
      el("button", { class: "brandcluster", id: "agentChip", "aria-haspopup": "true", "aria-expanded": view.passportPop ? "true" : "false", title: next ? "Next: " + next.name + (next.starsRemaining ? " (" + next.starsRemaining + " more stars)" : "") : "Top rank", on: { click: function () { view.passportPop ? closePassportPop() : openPassportPop(); } } }, [
        el("img", { class: "brand", id: "brandLogo", src: "./assets/midnight-agency-logo.svg", alt: "" }),
        el("span", { class: "who" }, [el("b", { class: "who-name" }, p.userName || p.realName || "New recruit"), el("span", { class: "who-rank" }, p.rank + " · " + p.stars + (p.stars === 1 ? " star" : " stars"))])
      ]),
      tabs,
      (query.get("dev") && MA.timeMode() === "real") ? el("span", { class: "chip", title: "GM Suite: real travel times" }, "Real time") : null,
      query.get("dev") ? el("button", { class: "btn", id: "devBtn", "aria-label": "Dev tools", title: "Dev tools", on: { click: devPanel } }, "Dev") : null,
    ].forEach(function (n) { if (n) bar.appendChild(n); });
    // Wave 38: new Comms are unmistakable: a count badge (teal = email, amber = text, crimson = a call waiting), a short pulse and a walkie chime when the count goes up.
    // The pulse is skipped under reduced motion (the badge itself stays); the chime follows the sound toggle. It is not a popup, so no clock is touched.
    var ucs = CE.unreadCounts(state), lvl = ucs.call ? "crit" : ucs.text ? "warn" : "info";
    var nd = tools.comms.querySelector(".ndot"); if (nd) nd.classList.add("lv-" + lvl);
    if (typeof view.lastUnread === "number" && unread > view.lastUnread) { if (!motionStill()) { tools.comms.classList.add("comms-pulse"); setTimeout(function () { tools.comms.classList.remove("comms-pulse"); }, 3600); } sfx("radio"); }
    view.lastUnread = unread;
    [tools.file, tools.comms, tools.factbook, tools.labs, tools.security, tools.settings].forEach(function (n) { if (n) dock.appendChild(n); });
    if (!CLASSIC) dock.classList.toggle("has-news", !!(unread || (cur && pendingQuiz(cur))));
  }

  // Reference reading (Factbook, dossier, brief) never costs clock: the gauge shows PAUSED and CE.pauseClock parks every case clock.
  function readingNow() { var c = state && curCase(); return referenceOpen() || view.stage === "finale" || (view.stage === "counter" && counterOpen(c)); }
  function referenceOpen() { var l = $("layer"); return !!(l && l.querySelector(".sheet.fb, #dossierSheet, #briefSheet, #suspectFile, #chiefCall, #profileSheet")); }
  function paceChip(c) {
    var g = window.TrailGauge.read(c, { now: Date.now(), speed: ctx().timeScale, reading: readingNow() });
    if (!g) return el("span", { class: "trail", "data-pace": c.id });
    var segs = []; for (var i = 0; i < g.segments; i += 1) segs.push(el("i", { class: i < g.filled ? "on" : "" }));
    var why = g.paused ? (g.pauseReason === "reading" ? "Paused while you read. Take your time!" : "Paused while an agent waits for orders.") : g.note;
    return el("span", { class: "trail tg-" + g.level + (g.paused ? " paused" : ""), id: "trailGauge", "data-pace": c.id, "data-level": g.level, "data-paused": g.paused ? "1" : "0", role: "img", "aria-label": "Trail heat: " + g.label + (g.paused ? ", paused" : ""), title: why }, [
      el("span", { class: "tg-h" }, "TRAIL"), el("span", { class: "tg-seg" }, segs), el("b", { class: "tg-l" }, g.label), g.paused ? el("span", { class: "tg-pause" }, "PAUSED") : null
    ]);
  }
  // Reading is free: park every case clock at this very moment (the 1-second loop keeps parking it while the sheet stays open).
  function parkClock() { if (state && readingNow()) CE.pauseClock(state, Date.now()); }
  function updateGauge() { var c = curCase(), old = document.querySelector("[data-pace]"); if (c && old) old.replaceWith(paceChip(c)); }
  // ---- mission strip: one big "What next?" action, the newest report, and the history one tap away (no tall log)
  var ENTRY_LABEL = { brief: "Case file", scene: "Scene report", trail: "Trail clue", suspect: "Suspect clue", hq: "HQ", deadend: "Dead end", located: "Suspect located", lucky: "Lucky break" };
  function entryNode(c, b) {
    var a = b.agentId ? AR.byId(b.agentId) : null;
    var stop = b.type === "trail" && b.stopIdx != null ? c.stops[b.stopIdx] : null;
    var flags = stop ? stop.parts.filter(function (x) { return x.flagSrc; }) : [];
    return el("div", { class: "entry " + b.type }, [el("div", { class: "meta" }, (a ? a.badge + " " + a.name + " · " : "") + (ENTRY_LABEL[b.type] || "Report")), b.text,
      flags.map(function (x) { return el("img", { class: "flagimg", src: x.flagSrc, alt: "A flag from the clue" }); })]);
  }
  // What should the player do right now? Returns { kind, text, btn, run, tone }.
  function nextAction(c) {
    var QZ = window.ClueQuiz, cand = CE.currentCandidates(c), agents = crew();
    var waiting = agents.filter(function (a) { return a.status === "onScene" && a.assignment && a.assignment.caseId === c.id; })[0];
    var idle = idleAgents(), trav = agents.filter(function (a) { return a.status === "traveling"; });
    var pendingQ = cand && QZ ? QZ.list(c, CE, quizDeps()).filter(function (q) { return !q.direct && !q.state.done; }).length : 0;
    var left = cand ? cand.candidateIds.filter(function (id) { return !c.ruledOut[id]; }) : [];
    if (counterOpen(c)) return { kind: "counter", tone: "go", text: partnerFirst() + " needs your help with a message.", btn: "Help " + partnerFirst(), run: function () { setStage("counter"); renderRoster(); } };
    if (waiting) { var wd = AR.byId(waiting.id); return { kind: "orders", tone: "go", text: wd.name + " is ready in " + cityName(waiting.stationPlaceId) + ". What should they do?", btn: "More options", choices: Object.keys(AR.FOCUS).map(function (k) { return { id: "ord-" + k, label: AR.FOCUS[k].label, run: function () { orders(c.id, waiting.id, k); } }; }), run: function () { delete view.dismissed[waiting.id]; focusSheet(c, waiting); } }; }
    if (pendingQ) return { kind: "clue", tone: "think", text: "Answer the clue question to rule countries out.", btn: "Show the clue", choices: [{ id: "clue-hint", label: "Need a hint?", run: function () { var q1 = QZ.list(c, CE, quizDeps()).filter(function (q) { return !q.direct && !q.state.done; })[0]; var h = q1 && QZ.hint(c, CE, quizDeps(), q1.qk); if (h) { quizMsg(c, q1.qk, "" + h.text); save(); } view.tab = "board"; view.sideOpen = true; render(); } }], run: function () { view.tab = "board"; view.sideOpen = true; render(); var q = document.querySelector(".quiz:not(.done)"); if (q && q.scrollIntoView) q.scrollIntoView({ block: "center" }); } };
    if (c.progress < 0 || (cand && left.length === 1) || (!cand && idle.length)) {
      var tgt = c.progress < 0 ? place(c.route[0]) : left.length === 1 ? place(left[0]) : null, who = tgt ? fastest(tgt)[0] : idle[0], wn = who ? AR.byId(who.id).name : "";
      if (who) return { kind: "plot", tone: "go", text: tgt ? "Send " + wn + " to " + tgt.city.replace(/\.$/, "") + "." : "Pick an agent and plot a route.", btn: "Plot route", choices: (tgt ? fastest(tgt).slice(0, 3) : idle.slice(0, 3)).length < 2 ? [] : (tgt ? fastest(tgt).slice(0, 3) : idle.slice(0, 3)).map(function (ag) { return { id: "send-" + ag.id, label: "Send " + AR.byId(ag.id).name.split(" ")[0], run: function () { startPlot(ag.id, tgt ? tgt.id : null); } }; }), run: function () { startPlot(who.id, tgt ? tgt.id : null); } };
    }
    if (trav.length && !idle.length) { var t0 = trav.slice().sort(function (x, y) { return (x.assignment.arrivalTime || 0) - (y.assignment.arrivalTime || 0); })[0]; return { kind: "wait", tone: "wait", text: AR.byId(t0.id).name + " is on the way. Try a quick practice question!", btn: null }; }
    if (cand && left.length > 1) return { kind: "narrow", tone: "think", text: left.length + " countries left. Use a Fact card, then Rule Out the ones that do not fit.", btn: null };
    if (idle.length) return { kind: "plot", tone: "go", text: "Ask an agent to look around again.", btn: "Plot route", run: function () { startPlot(idle[0].id, null); } };
    return { kind: "wait", tone: "wait", text: "Hang tight. Your agents are on it.", btn: null };
  }
  // Sofia is on open comms. The classic layout floats a small card over the map; the HQ layout has one comms window (below).
  function renderSofiaDock(c) {
    if (!CLASSIC) { renderRoster(); return; }
    var host = document.querySelector(".area-map"); if (!host) return;
    var dock = $("sofiaDock"), latest = c && c.board && c.board.length ? c.board[c.board.length - 1] : null;
    if (!latest) { if (dock) dock.remove(); return; }
    if (!dock) { dock = el("button", { id: "sofiaDock", class: "sofia-dock", type: "button" }); host.appendChild(dock); }
    var who = latest.agentId && AR.byId(latest.agentId) ? latest.agentId : PARTNER_ID, d = AR.byId(who) || {};
    dock.setAttribute("aria-label", "Open comms with " + (d.name || "Sofia"));
    dock.onclick = function () { sfx("click"); openDrawer(); };
    dock.innerHTML = "";
    dock.appendChild(el("span", { class: "sofia-port", "aria-hidden": "true" }, [castFace(who, sofiaMood(c, latest)) || d.badge || "S", el("i", { class: "sofia-live" })]));
    dock.appendChild(el("span", { class: "sofia-txt" }, [el("span", { class: "sofia-who" }, (d.name ? d.name.split(" ")[0] : "Sofia") + " · open comms"), el("span", { class: "sofia-say" }, sofiaText(latest))]));
  }
  function sofiaMood(c, latest) { return counterOpen(c) || apprehendReady(c) ? "urgent" : latest && /^(trail|suspect|scene)$/.test(latest.type) ? "briefing" : "idle"; }
  function sofiaText(b) { return String((b && b.text) || "").replace(/^[^:]{1,24}: /, ""); }
  // The one Sofia control: her picture opens her City Scene, her words open Comms (or whatever she is waiting on).
  // The card is rebuilt every tick, so each bar's animation starts at a phase taken from the clock: the waveform never restarts or flickers.
  function sofiaWaveNode() {
    var ph = (Date.now() % 900) / 1000, bars = [], i;
    for (i = 0; i < 8; i++) bars.push(el("i", { style: "animation-delay:-" + (ph + ((i * 5) % 8) * 0.11).toFixed(3) + "s" }));
    return el("span", { class: "sofia-wave", "aria-hidden": "true" }, bars);
  }
  function renderSofiaWindow(box, c) {
    var win = $("sofiaWin"), a = state.agents[PARTNER_ID], d = AR.byId(PARTNER_ID);
    // Wave 39: while Sofia is dispatched or in transit her panel winks out (a quick CRT-style squash; simply gone under reduced motion). Only the picture goes:
    // her voice is on the audio channel, not in this panel, so a line she is saying keeps playing. She pops back in when she lands.
    var away = !!a && a.status === "traveling";
    if (!away) view.sofiaGone = false;
    var winking = win.classList.contains("sofia-wink");
    var wasHidden = win.hidden; win.hidden = !c || !a || view.stage === "finale" || (away && !!view.sofiaGone && !winking);
    if (away && !view.sofiaGone && !win.hidden) {
      view.sofiaGone = true;
      if (reducedMotion()) win.hidden = true;
      else { win.classList.add("sofia-wink"); setTimeout(function () { win.classList.remove("sofia-wink"); if (view.sofiaGone) win.hidden = true; }, 420); }
    }
    if (wasHidden && !win.hidden && !reducedMotion()) { win.classList.remove("sofia-pop"); void win.offsetWidth; win.classList.add("sofia-pop"); setTimeout(function () { win.classList.remove("sofia-pop"); }, 800); }   // portrait pops up; instant under reduced motion
    document.body.classList.toggle("sofia-compact", !!c && (view.stage === "scene" || view.stage === "counter"));
    if (win.hidden) return;
    var st = agentStatus(c, PARTNER_ID), latest = c.board && c.board.length ? c.board[c.board.length - 1] : null, first = d.name.split(" ")[0];
    function talk() {
      sfx("click");
      if (st.key === "alert" || st.key === "waiting") selectAgent(PARTNER_ID);
      else if (st.key === "clue" && pendingQuiz(c)) openDossier("clues");
      else openDrawer();
    }
    var sel = view.stage === "scene" && view.sceneAgent === PARTNER_ID;
    // Wave 41: portrait first. No dialogue sits on the card at rest; the footer is two quiet lines (name and role, then where she is).
    // Her words show only as a transient subtitle while she speaks, and only if Settings > Subtitles is on (see sofiaSubtitle).
    var loc = a.stationPlaceId ? cityName(a.stationPlaceId) : "HQ";
    var card = el("div", { class: "rcard hqsofia r-" + st.key + (sel ? " on" : ""), "data-rid": PARTNER_ID, "data-status": st.key }, [
      sofiaFrame(sofiaMood(c, latest), first),
      el("button", { id: "sofiaDock", class: "sofia-txt", type: "button", "aria-label": "Talk with " + first + ", " + st.text.toLowerCase(), on: { click: talk } }, [
        el("span", { class: "sofia-who" }, (d.name || "Sofia Reyes") + " - Field Agent"),
        el("span", { class: "sofia-loc", "data-loc": PARTNER_ID }, loc)
      ])
    ]);
    box.appendChild(card);
  }
  // Wave 42: the portrait is one chamfered window on the card. A single ring of the same thickness on every side (z-index 1) sits behind the viewport (z-index 2);
  // inside is a supplied picture if there is one, otherwise a tactical bust drawn as layered shapes that overlap, so neck, collar and shoulders stay connected. Teal marks only the headset and collar.
  // Placeholder silhouette until the Rive character arrives: one connected outline (head, jaw, neck, shoulders), no face, hair or gear. Ink outline with a thin parchment rim light.
  var BUST_PATH = "M35.4 70.8A30.1 30.1 0 1 1 64.6 70.8C76 76 87 84 92.4 97Q93.6 99.8 92 101C80 111 65 116.8 50 116.8C35 116.8 20 111 8 101Q6.4 99.8 7.6 97C13 84 24 76 35.4 70.8Z";
  var BUST = '<svg class="sofia-comm__silhouette" viewBox="0 0 100 125" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">'
    + '<path d="' + BUST_PATH + '" fill="#F4EFE2" fill-opacity=".3" stroke="#0F172A" stroke-width="3.5" stroke-linejoin="round"/>'
    + '<path d="' + BUST_PATH + '" fill="none" stroke="#F4EFE2" stroke-opacity=".45" stroke-width="1.1" stroke-linejoin="round"/></svg>';
  window.SilhouetteSvg = BUST;   // also used for the Chief's and Sofia's call screens
  // Two perimeter accents (top-left and bottom-right, with ticks and a faint reticle) sit at z-index 1 behind the square viewport (z-index 2). Inside the viewport: the status dot (top right),
  // the bust or a supplied picture, a "Video offline" badge (placeholder only) and the 8-bar meter (bottom right).
  // The two bracket pieces are drawn in real pixels and pinned to the corners, so their width and curve match the window at every size. The second is the first turned half round.
  var BRACKET = "M0 82V34A34 34 0 0 1 34 0H78L92 8H34A26 26 0 0 0 8 34V96Z";
  var BRACKETS = '<svg class="reticle-box" viewBox="0 0 260 260" aria-hidden="true" focusable="false"><g class="reticle"><line x1="0" y1="130" x2="260" y2="130"/><line x1="130" y1="0" x2="130" y2="260"/></g></svg>'
    + '<svg class="brk tl" width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" focusable="false"><path class="bracket-arc" d="' + BRACKET + '"/><line class="bracket-tick" x1="40" y1="0" x2="40" y2="-5"/></svg>'
    + '<svg class="brk br" width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" focusable="false"><path class="bracket-arc" d="' + BRACKET + '"/></svg>';
  function sofiaFrame(mood, first) {
    var pic = castFace("sofia", mood), br = el("span", { class: "sofia-comm__brackets", "aria-hidden": "true" }), vp = el("span", { class: "sofia-comm__viewport", "data-mood": mood }, [el("i", { class: "sofia-live", "aria-hidden": "true" })]);
    br.innerHTML = BRACKETS;
    if (pic) vp.appendChild(pic); else { var bust = el("span", { class: "sofia-comm__bust" }); bust.innerHTML = BUST; vp.appendChild(bust); vp.appendChild(el("span", { class: "sofia-comm__badge" }, "Video offline")); }
    vp.appendChild(sofiaWaveNode());
    return el("button", { class: "sofia-port sofia-comm__frame", type: "button", "aria-label": "Visit " + first + (pic ? "" : ". Video feed offline, audio relay only"), on: { click: function () { selectAgent(PARTNER_ID); } } }, [br, vp]);
  }
  // Subtitles (Settings > Display). Off by default. The bubble is a sibling of the card, positioned above it, so showing or hiding it never moves the portrait frame.
  function subtitlesOn() { try { return localStorage.getItem("ma_subtitles") === "on"; } catch (e) { return false; } }
  function writeSubtitles(v) { try { localStorage.setItem("ma_subtitles", v ? "on" : "off"); } catch (e) {} if (!v) sofiaSubtitle(false); }
  function sofiaSubtitle(on) {
    var w = $("sofiaWin"); if (!w) return;
    var sub = $("sofiaSub");
    if (!sub) { sub = el("div", { id: "sofiaSub", class: "sofia-sub", "aria-hidden": "true" }); sub.hidden = true; w.appendChild(sub); }
    var cur = on && subtitlesOn() && window.VoicePlayer && window.VoicePlayer.current ? window.VoicePlayer.current() : null;
    if (cur && cur.speaking && cur.role === "sofia" && cur.text) { sub.textContent = cur.text; sub.hidden = false; } else { sub.hidden = true; sub.textContent = ""; }
  }
  function renderLeft(c) {
    var na = nextAction(c), latest = c.board.length ? c.board[c.board.length - 1] : null;
    return el("div", { class: "strip" }, [
      el("div", { class: "strip-top" }, [el("div", { class: "strip-title" }, (c.isLeaderCase ? "Leader: " : "") + c.title), el("div", { class: "stagesw", role: "group", "aria-label": "Center stage" }, [
        el("button", { class: "chipbtn" + (view.stage === "scene" ? " on" : ""), id: "stageScene", "aria-pressed": view.stage === "scene" ? "true" : "false", on: { click: function () { selectAgent(view.sceneAgent || defaultSceneAgent(c)); } } }, [ico("city", 18), " City Scene"]),
        el("button", { class: "chipbtn" + (view.stage === "map" ? " on" : ""), id: "stageMap", "aria-pressed": view.stage === "map" ? "true" : "false", on: { click: function () { setStage("map"); renderStage(); renderRoster(); } } }, [ico("map", 18), " World Map"]),
        c.board.length ? el("button", { class: "chipbtn", id: "histBtn", on: { click: function () { view.history = !view.history; render(); } } }, [ico("scroll", 18), " History (" + c.board.length + ")"]) : null])]),
      el("div", { class: "nextbar " + na.tone, id: "nextBar", "data-next": na.kind }, [
        el("div", { class: "nx-t" }, [el("div", { class: "nx-h" }, "What next?"), el("div", { class: "nx-s" }, na.text)]),
        na.choices && na.choices.length ? el("div", { class: "choices", id: "choices" }, na.choices.slice(0, 3).map(function (ch) { return el("button", { class: "btn choice", "data-choice": ch.id, on: { click: ch.run } }, ch.label); })) : null,
        na.btn ? el("button", { class: "btn pink big", id: "nextBtn", on: { click: na.run } }, na.btn) : null
      ]),
      latest ? el("div", { class: "latest" }, entryNode(c, latest)) : null,
      view.history ? el("div", { class: "histpop", id: "histPop", role: "dialog", "aria-label": "Case history" }, [
        el("div", { class: "histhead" }, [el("b", null, "Case history"), el("button", { "aria-label": "Close", class: "btn x-close", on: { click: function () { view.history = false; render(); } } }, "Close")]),
        el("div", { class: "scroll histlist" }, c.board.slice().reverse().map(function (b) { return entryNode(c, b); }))
      ]) : null
    ]);
  }
  function renderSide(c) {
    // The country board is the home view. Agents and Labs switch to their own view; tap again to go back. Dossier is a pop-up.
    var list = CLASSIC ? [["agents", "Agents"], ["dossier", "Dossier"]] : [["board", "Clues"], ["agents", "Agents"], ["dossier", "Dossier"]];
    var tabs = el("div", { class: "seg", id: "sideTabs" }, list.map(function (t) {
      return el("button", { class: (view.tab === t[0] && (CLASSIC || view.sideOpen)) ? "on" : "", "data-tab": t[0], on: { click: function () {
        if (t[0] === "dossier") { if (curCase()) { closeSide(); openDossier(); render(); } else toast("Take a case first."); return; }
        if (CLASSIC) { view.tab = view.tab === t[0] ? "board" : t[0]; render(); return; }
        if (view.sideOpen && view.tab === t[0]) { view.sideOpen = false; render(); return; }
        view.tab = t[0]; view.sideOpen = true; if (view.stage === "scene" || view.stage === "counter") view.stage = "map"; render();
      } } }, t[1]);
    }));
    if (!CLASSIC) tabs.appendChild(el("button", { class: "sidex x-close", id: "sideClose", "aria-label": "Close panel", on: { click: function () { view.sideOpen = false; render(); } } }, "Close"));
    var dk0 = document.querySelector(".desk"); if (dk0) { dk0.classList.toggle("classic", CLASSIC); dk0.classList.toggle("side-open", sideShown()); }
    var body = !c ? el("div", { class: "mute", style: "padding:10px" }, "Take a case to use the country board, agents and dossier.") :
      view.tab === "agents" ? renderAgents(c) : renderBoard(c);
    return el("div", { class: "colfill", id: "sidePanel" }, [tabs, el("div", { class: "scroll", id: "sideBody", style: "flex:1" }, body)]);
  }
  // ------------------------------------------------------------------ comms inbox
  var REL_LABEL = { confirmed: "Confirmed", witness: "Witness", rumour: "Rumour" };
  function ago(at) { var m = Math.max(0, Math.round((Date.now() - at) / 60000)); return m < 1 ? "now" : m < 60 ? m + " min" : Math.round(m / 60) + " h"; }
  function snippet(t) { t = String(t || ""); return t.length > 70 ? t.slice(0, 67) + "…" : t; }
  function who(m) { return m.from.name; }
  function clearTyping() { (view.typingTimers || []).forEach(function (t) { clearTimeout(t); }); view.typingTimers = []; }
  function reducedMotion() { try { return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); } catch (e) { return false; } }
  function closeCityPanels() { if (map) map.closeCard(); view.intelOpen = false; var ie = $("intel"); if (ie) ie.classList.remove("open"); var bd = $("intelBackdrop"); if (bd) bd.classList.remove("on"); if (view.sideOpen) { view.sideOpen = false; render(); } }
  function openDrawer(msgId) {
    closeCityPanels(); view.drawer = true;
    var m = msgId ? CE.allComms(state).filter(function (x) { return x.id === msgId; })[0] : null;
    view.openThread = m ? CE.threadKey(m) : null; if (m) markThread(view.openThread);
    renderDrawer(); renderBar();
  }
  function markThread(key) { CE.allComms(state).forEach(function (m) { if (CE.threadKey(m) === key) markRead(m); }); }
  function closeDrawer() { CA.stop(); clearTyping(); view.openThread = null; view.drawer = false; view.autoplay = null; renderDrawer(); renderBar(); }
  function renderDrawer() {
    document.body.classList.toggle("drawer-open", !!view.drawer);
    var d = $("drawer"); if (!d) { d = el("aside", { id: "drawer", "aria-label": "Comms" }); document.body.appendChild(d); }
    var scrim = $("commsScrim");
    if (view.drawer && !scrim) document.body.appendChild(el("div", { id: "commsScrim", on: { click: closeDrawer } }));
    else if (!view.drawer && scrim) scrim.remove();
    clearTyping();
    var was = d.querySelector(".drawer-b"), keepAt = was ? { key: d.getAttribute("data-open"), top: was.scrollTop, end: was.scrollHeight - was.scrollTop - was.clientHeight < 40 } : null;
    d.innerHTML = ""; d.className = "drawer" + (view.drawer ? " open" : "");
    if (!view.drawer) return;
    var t = view.openThread ? CE.threads(state).filter(function (x) { return x.key === view.openThread; })[0] : null;
    if (!t) view.openThread = null;
    d.appendChild(el("div", { class: "drawer-h" }, [
      t ? el("button", { class: "btn", on: { click: function () { CA.stop(); clearTyping(); view.openThread = null; renderDrawer(); renderBar(); } } }, "Back") : null,
      el("h2", null, t ? who(t.latest) : [ico("inbox", 24), " Comms"]),
      el("button", { class: "btn x-close", "aria-label": "Close comms", on: { click: closeDrawer } }, "Close")
    ]));
    var body = el("div", { class: "drawer-b" }, t ? threadDetail(t) : threadList());
    d.appendChild(body);
    var openKey = t ? t.key : "";
    d.setAttribute("data-open", openKey);
    if (keepAt && keepAt.key === openKey && !(t && keepAt.end)) body.scrollTop = keepAt.top; else if (t) body.scrollTop = body.scrollHeight;   // don't yank her place while she reads
  }
  function threadList() {
    var rows = CE.threads(state).map(function (t) {
      return el("button", { class: "mrow" + (t.unread ? " unread" : ""), "data-thread": t.key, on: { click: function () { view.openThread = t.key; markThread(t.key); renderDrawer(); renderBar(); } } }, [
        el("span", { class: "mico", "aria-hidden": "true" }, String(who(t.latest)).replace(/^The /, "").charAt(0)),
        el("span", { class: "mbody" }, [el("b", null, who(t.latest)), el("span", { class: "mute" }, snippet(spoken(t.latest)))]),
        el("span", { class: "mmeta" }, [ago(t.latest.at), t.unread ? el("span", { class: "badge-n" }, t.unread) : null])
      ]);
    });
    return rows.length ? rows : el("div", { class: "mute", style: "padding:10px" }, "No messages yet. Reports from your agents and the Chief land here.");
  }
  // A text bubble that first shows an animated "..." typing indicator, then reveals the message. Timers are tracked so closing/re-rendering never leaves one running.
  function textBubble(m, whenTxt, stamp, onShown) {
    function real() { return el("div", { class: "sms-row" }, [el("div", { class: "sms-avatar", "aria-hidden": "true" }, String(who(m)).charAt(0)), el("div", { class: "sms-bubble" }, [el("div", { class: "sms-tag" }, who(m)), el("div", { class: "sms-body" }, m.body), el("div", { class: "sms-time" }, whenTxt + " · " + stamp)])]); }
    if (m.shown !== false) return real();          // only brand-new texts (shown:false) get the typing bubble; older saves show at once
    var typing = el("div", { class: "sms-row sms-typing", "aria-label": "Typing", role: "status" }, [el("div", { class: "sms-avatar", "aria-hidden": "true" }, String(who(m)).charAt(0)), el("div", { class: "sms-bubble dots" }, [el("span", { class: "dot" }), el("span", { class: "dot" }), el("span", { class: "dot" })])]);
    if (soundOn) sfx("typing");
    view.typingTimers = view.typingTimers || [];
    view.typingTimers.push(setTimeout(function () {
      m.shown = true; save();
      if (typing.parentNode) { var r = real(); typing.parentNode.replaceChild(r, typing); if (soundOn) sfx("text"); }
      if (onShown) onShown();
    }, reducedMotion() ? 300 : 1400));
    return typing;
  }
  // Sofia is heard through her own panel; anyone else through the comms radio voice.
  function hearMessage(m) {
    if (m.from && m.from.id === PARTNER_ID) { if (voiced) voiced[m.id] = true; lastSaid.text = ""; speak(PARTNER_ID, spoken(m)); return; }
    CA.play(Object.assign({}, m, { voiceSeed: m.from && m.from.id }), { prefer: m.from && m.from.id === "chief" ? window.ChiefCalls.CHIEF.prefer : (AR.byId(m.from && m.from.id) || {}).prefer, silent: !soundOn });
  }
  var MSG_KIND = { call: ["phone", "Call"], email: ["mail", "Report"], text: ["talk", "Text"] };
  function msgNode(m) {
    var at = new Date(m.at).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }), kind = MSG_KIND[m.channel] || MSG_KIND.text;
    var mine = m.from && m.from.id === PARTNER_ID, voice = mine || m.channel === "call" || (m.from && m.from.id === "chief");
    var note = m.visual && m.visual.kind === "note" ? el("div", { class: "notewrap" }, [el("div", { class: "mute" }, "Found with it:"), CN.render(m.visual.note)]) : null;
    var bubble = m.channel === "text" && m.shown === false ? textBubble(m, at, "just now", function () { setTimeout(renderDrawer, 0); }) : el("div", { class: "msg-bubble" }, [
      el("div", { class: "msg-meta" }, [ico(kind[0], 14), " " + kind[1] + " · " + at]),
      el("div", { class: "msg-body" }, m.body),
      voice ? el("button", { class: "chipbtn hear", on: { click: function () {
        hearMessage(m);
      } } }, [ico("phone", 16), " Hear it"]) : null
    ]);
    return el("div", { class: "msg ch-" + m.channel, "data-msg": m.id }, [bubble, note]);
  }
  function threadDetail(t) {
    var kase = curCase(), agent = t.from && t.from.kind === "agent" && state.agents[t.from.id];
    return [el("div", { class: "thread" }, t.msgs.map(msgNode)),
      el("div", { class: "sms-chips" }, [
        agent ? el("button", { class: "chipbtn", id: "chipPlot", "data-plot": t.from.id, on: { click: function () { closeDrawer(); startPlot(t.from.id, null); } } }, "Plot Route") : null,
        kase ? el("button", { class: "chipbtn", on: { click: function () { showBrief(kase, "Dossier brief"); } } }, [ico("folder", 18), " Dossier brief"]) : null,
        el("button", { class: "btn dismiss", id: "threadClear", on: { click: function () { CE.dismissThread(state, t.key); save(); view.openThread = null; renderDrawer(); renderBar(); } } }, "Clear messages")
      ])];
  }
  function markRead(m) { if (m.state === "new") { m.state = "read"; save(); } }
  var ringEl = null;
  function checkIncoming(first) {
    CE.allComms(state).forEach(function (m) {
      if (m.channel !== "call" && m.state === "new" && !view.ringed[m.id]) { view.ringed[m.id] = true; if (!first) sfx(m.channel === "text" ? "text" : m.channel === "email" ? "email" : "notify"); return; }
      if (m.channel !== "call" || m.state !== "new" || view.ringed[m.id]) return;
      if (!first && popupBusy()) return;                  // calls queue behind any open popup and ring once it is closed
      view.ringed[m.id] = true;
      if (first) return;                                  // calls already waiting at start-up just sit in the inbox
      if (soundOn) CA.chime(m.from.id === "chief" ? "chief" : "agent");
      showRing(m);
    });
  }
  function showRing(m) {
    if (ringEl) ringEl.remove();
    var cid = m.callerId || { label: m.from.name }, anon = !!cid.anonymous;
    var node = el("div", { class: "ring" + (anon ? " anon" : ""), role: "alert" }, [
      el("div", { class: "ring-t" }, [[ico(anon ? "mask" : "phone", 18), anon ? " Incoming call · anonymous tip" : " Incoming call"], el("b", null, anon ? "Unknown caller" : who(m)), el("span", null, anon ? "Number withheld" : [cid.sub, cid.number].filter(Boolean).join(" · "))]),
      el("button", { class: "btn pink", on: { click: function () { node.remove(); ringEl = null; markRead(m); openDrawer(m.id); hearMessage(m); } } }, "Answer"),
      el("button", { class: "btn", on: { click: function () { node.remove(); ringEl = null; render(); } } }, "Later")
    ]);
    ringEl = node; document.body.appendChild(node);
    setTimeout(function () { if (node.parentNode) { node.remove(); if (ringEl === node) ringEl = null; } }, 20000);
  }

  function cipherHelp() {
    var notes = SF.getEntries("ciphers"), box = el("div", { class: "fb-detail scroll", id: "cipherHelpBody" });
    var list = el("div", { class: "fb-list scroll" }, notes.map(function (n) { return el("button", { class: "focusbtn", "data-note": n.id, on: { click: function () { noteDetail(box, n.id); } } }, n.title); }));
    openLayer(el("div", { class: "sheet wide", id: "cipherHelp" }, [
      el("div", { class: "ph-row" }, [el("h1", { style: "margin:0" }, "Ciphers: how they work"), el("button", { "aria-label": "Close", class: "btn x-close", id: "cipherHelpClose", on: { click: closeLayer } }, "Close")]),
      el("div", { class: "fb-split" }, [list, box])
    ]));
    if (notes[0]) noteDetail(box, notes[0].id);
  }
  // Labs is its own pop-up: it opens the same way with or without a case, and Esc / Close dismiss it.
  function openLabs() {
    closeSide(); if (view.drawer) closeDrawer(); closeCityPanels();
    openLayer(el("div", { class: "sheet wide", id: "labsSheet", role: "dialog", "aria-label": "Labs" }, renderLabs(true)));
  }
  function renderLabs(withClose) {
    var helpBtn = el("button", { class: "btn q-help", id: "labsHelp", "aria-label": "Help with ciphers", title: "Ciphers help", on: { click: cipherHelp } }, [ico("help", 22), " Ciphers"]);
    var helpRow = el("div", { class: "labs-head" }, [el("b", null, "Labs"), el("span", { class: "labs-acts" }, [helpBtn, withClose ? el("button", { "aria-label": "Close", class: "btn x-close", id: "labsClose", on: { click: closeLayer } }, "Close") : null])]);
    var out = [helpRow].concat(SLOTS.list().map(function (s) {
      return el("div", { class: "cand" }, [
        el("div", null, [el("div", { class: "nm" }, s.title), el("div", { class: "mute" }, s.ready ? s.blurb : s.blurb + " Coming soon.")]),
        el("div", { class: "acts" }, [el("button", { class: "btn pink", disabled: !s.ready, on: { click: function () { SLOTS.open(s.kind, { state: state, caseId: view.caseId, onScore: function (pts) { CE.noteLab(state, pts); save(); if (s.kind === "cipher") plotEvent("cipher", {}); }, onFinish: s.kind === "unblur" ? labReward : null, leads: s.kind === "cipher" && curCase() ? CE.cipherLeads(curCase(), ctx()).slice(0, 2) : null, onLead: s.kind === "cipher" ? function (lead) { var cc = curCase(); if (cc && CE.deliverCipherLead(cc, ctx(), lead)) { save(); render(); } } : null }); } } }, s.ready ? "Open" : "Soon")])
      ]);
    }));
    // back-end entry points only exist behind ?dev=1
    if (query.get("dev")) out.push(el("div", { class: "cand" }, [el("div", null, [el("div", { class: "nm" }, "GM Suite"), el("div", { class: "mute" }, "Grown-ups only.")]), el("div", { class: "acts" }, [el("a", { class: "btn", href: "./gm-suite/midnight-agency-backend.html" }, "Open")])]));
    return out;
  }

  // ---- clue quizzes (see js/clue-quiz.js)
  function quizDeps() { return { place: place, factsOf: function (p) { return countries[p.iso2] || null; } }; }
  function quizMsg(c, qk, text) { view.quizMsg = view.quizMsg || {}; view.quizMsg[c.id + qk] = text; }
  function quizBlock(c, q) {
    var st = q.state, msg = (view.quizMsg || {})[c.id + q.qk];
    if (st.done) {
      var ans = q.options.filter(function (o) { return o.pid === st.answer; })[0];
      return el("div", { class: "quiz done", "data-qk": q.qk }, "Solved: " + q.question + " " + (ans ? ans.label : "solved"));
    }
    return el("div", { class: "quiz", "data-qk": q.qk }, [
      el("div", { class: "q-q" }, q.question),
      q.flagSrc ? el("img", { class: "flagimg", src: q.flagSrc, alt: "A flag from the clue" }) : null,
      el("div", { class: "q-opts" }, q.options.map(function (o) {
        var gone = st.elim.indexOf(o.pid) !== -1, tried = st.tried.indexOf(o.pid) !== -1;
        return el("button", { class: "btn q-opt" + (gone ? " gone" : "") + (tried ? " tried" : ""), "data-pid": o.pid, disabled: gone || tried ? "" : null,
          on: { click: function () {
            var r = window.ClueQuiz.answer(c, CE, quizDeps(), q.qk, o.pid);
            if (r.correct) { quizMsg(c, q.qk, ""); sfx("click"); save(); render(); toast("" + r.message + (window.ClueQuiz.allDone(c, CE, quizDeps()) ? " All clue questions solved! Plot a route to the country that's left." : "")); }
            else { quizMsg(c, q.qk, r.message); render(); }
          } } }, o.label);
      })),
      el("div", { class: "q-msg", "aria-live": "polite" }, msg || ""),
      el("button", { class: "btn q-hint", "data-hint": q.qk, on: { click: function () { var h = window.ClueQuiz.hint(c, CE, quizDeps(), q.qk); if (h) { quizMsg(c, q.qk, "" + h.text); save(); render(); } } } }, "Need a Hint?")
    ]);
  }
  // While every agent is travelling and nothing is left to deduce, a quick practice question keeps the desk busy.
  function bonusBlock(c) {
    var QZ = window.ClueQuiz; if (!QZ) return null;
    view.bonus = view.bonus || {};
    var b = view.bonus[c.id + ":" + (c.bonusN || 0)] || (view.bonus[c.id + ":" + (c.bonusN || 0)] = QZ.bonus(c, quizDeps(), openPlaces())); if (!b) return null;
    var msg = (view.quizMsg || {})["bonus" + c.id];
    return el("div", { class: "card quiz bonus", id: "bonusQuiz" }, [
      el("h2", null, "While you wait"), el("div", { class: "q-q" }, b.question),
      el("div", { class: "q-opts" }, b.options.map(function (o) {
        return el("button", { class: "btn q-opt", "data-pid": o.pid, on: { click: function () {
          if (o.pid === b.correctId) { QZ.bonusDone(c); view.quizMsg["bonus" + c.id] = ""; save(); render(); toast("Yes! " + o.label + "!"); }
          else { view.quizMsg["bonus" + c.id] = "Not quite. Have another go!"; render(); }
        } } }, o.label);
      })),
      el("div", { class: "q-msg", "aria-live": "polite" }, msg || "")
    ]);
  }
  function renderBoard(c) {
    var out = [];
    var cand = CE.currentCandidates(c);
    var atScene = c.progress < 0;
    if (atScene) {
      out.push(briefCard(c));
    }
    if (cand) {
      var QZ = window.ClueQuiz, quizzes = QZ ? QZ.list(c, CE, quizDeps()) : [], byKey = {};
      quizzes.forEach(function (q) { byKey[q.key] = q; });
      var qOnly = quizzes.filter(function (q) { return !q.direct; }), nextQ = qOnly.filter(function (q) { return !q.state.done; })[0];
      var dots = qOnly.length > 1 ? el("div", { class: "qdots", "aria-label": "Clue questions" }, qOnly.map(function (q) { return el("i", { class: q.state.done ? "on" : (q === nextQ ? "cur" : "") }); })) : null;
      // one focused clue at a time: the next unanswered question, then any plain clues, then the solved ones as a single line
      var focus = [];
      cand.parts.forEach(function (p) {
        var q = byKey[p.key];
        if (q && !q.direct) { if (q === nextQ || q.state.done) focus.push({ q: q, node: quizBlock(c, q) }); return; }
        focus.push({ node: el("div", { class: "direct" }, [el("div", null, [ico("talk", 18), " Someone says they " + p.text + "."]), p.flagSrc ? el("img", { class: "flagimg", src: p.flagSrc, alt: "A flag from the clue" }) : null]) });
      });
      var solved = focus.filter(function (f) { return f.q && f.q.state.done; }), live = focus.filter(function (f) { return !(f.q && f.q.state.done); });
      out.push(el("div", { class: "card focuscard", id: "focusCard" }, [
        el("div", { class: "fc-head" }, [el("h2", null, cand.revealed ? "Lucky break: the next stop is known!" : "Where did the suspect go next?"), dots]),
        live.map(function (f) { return f.node; }),
        solved.map(function (f) { return f.node; }),
        el("div", { class: "mute fc-tip" }, nextQ ? "Tap the answer. A wrong guess is fine, try again!" : qOnly.length ? "All questions done! Check the countries below." : "Tap a country below, check its Fact card, and Rule Out the ones that do not fit.")
      ]));
      var open = view.selCand && cand.candidateIds.indexOf(view.selCand) !== -1 ? view.selCand : null;
      var left = cand.candidateIds.filter(function (id) { return !c.ruledOut[id]; }).length;
      out.push(el("div", { class: "card candcard" }, [
        el("div", { class: "fc-head" }, [el("h2", null, "Suspect countries"), el("span", { class: "pill" }, left + " left")]),
        el("div", { class: "chips" }, cand.candidateIds.map(function (pid) {
          var p = place(pid), outd = !!c.ruledOut[pid];
          return el("button", { class: "cchip" + (outd ? " out" : "") + (open === pid ? " sel" : ""), "data-pid": pid, "aria-pressed": open === pid ? "true" : "false", on: { click: function () { view.selCand = open === pid ? null : pid; if (map) { map.focusPlace(pid); map.selectPlace(pid); } render(); } } }, p.city);
        })),
        open ? (function () {
          var p = place(open), outd = !!c.ruledOut[open], showFacts = view.facts[c.id + open];
          return el("div", { class: "cand open" + (outd ? " out" : "") }, [
            el("div", { class: "nm" }, p.city + ", " + p.country),
            el("div", { class: "acts" }, [
              el("button", { class: "btn", on: { click: function () { view.facts[c.id + open] = !showFacts; render(); } } }, "Fact"),
              el("button", { class: "btn", on: { click: function () { CE.toggleRuledOut(c, open); save(); render(); } } }, outd ? "Undo" : "Rule Out"),
              el("button", { class: "btn pink", disabled: outd, on: { click: function () { send(c.id, open); } } }, "Plot route")
            ]),
            showFacts ? el("div", { class: "facts" }, CE.factSummary(countries[p.iso2] || null, p).map(function (r) { return el("div", null, [el("b", null, r.label + ": "), r.flagSrc ? el("img", { class: "flagimg", src: r.flagSrc, alt: "Flag of " + p.country }) : null, r.text]); })) : null
          ]);
        })() : el("div", { class: "mute fc-tip" }, "Tap a country for Fact, Rule Out and Plot route.")
      ]));
    } else if (!atScene) {
      var last = place(c.route[Math.max(0, c.progress)]);
      var final = c.progress === CE.finalIdx(c);
      out.push(el("div", { class: "card" }, [
        el("h2", null, final ? "The suspect is here in " + last.city + "!" : "No new destination yet"),
        el("div", { class: "mute" }, final ? "Open the Dossier tab, then arrest with an agent who is in " + last.city + "." : "Ask the agent in " + last.city + " again. Try a different focus (Transit & Ports finds trails fastest).")
      ]));
    }
    if (!atScene) {
      var again = place(c.route[c.progress]);
      out.push(el("div", { class: "cand" }, [
        el("div", null, [el("div", { class: "nm" }, "Look around " + again.city + " again"), el("div", { class: "mute" }, "A quick second look can turn up more clues.")]),
        el("div", { class: "acts" }, [el("button", { class: "btn", on: { click: function () { send(c.id, again.id); } } }, "Plot route")])
      ]));
    }
    var idleNow = idleAgents().length > 0, QZb = window.ClueQuiz, pending = cand && QZb ? QZb.list(c, CE, quizDeps()).some(function (q) { return !q.direct && !q.state.done; }) : false;
    if (!idleNow && !pending) { var bb = bonusBlock(c); if (bb) out.push(bb); }
    return out;
  }

  function renderAgents(c) {
    var out = CE.partnerIds(state).map(function (id) {
      var a = state.agents[id], d = AR.byId(id);
      var need = a.level < 3 ? AR.XP_FOR_LEVEL[a.level + 1] : AR.XP_FOR_LEVEL[3], prev = AR.XP_FOR_LEVEL[a.level];
      var pct = a.level >= 3 ? 100 : Math.round(100 * (a.xp - prev) / Math.max(1, need - prev));
      var status = a.status === "traveling" ? el("span", { "data-eta": id }, "On the way to " + cityName(a.assignment.toPlaceId))
        : a.status === "onScene" ? "Waiting for orders in " + cityName(a.stationPlaceId) : "Ready in " + cityName(a.stationPlaceId);
      return el("div", { class: "agent" }, [
        el("div", { class: "badge" }, d.badge),
        el("div", null, [
          el("div", { style: "font-weight:800" }, d.name + "  · Lv " + a.level),
          el("div", { class: "mute" }, status), el("div", { class: "mute" }, "Best at " + AR.FOCUS[d.specialty].label + " · " + d.quirk),
          el("div", { class: "row" }, [el("span", { class: "hearts" }, "Trust " + a.rapport + " of 5"), el("span", { class: "mute" }, "rapport")]),
          el("div", { class: "bar2" }, el("i", { style: "width:" + pct + "%" }))
        ]),
        el("div", { class: "acts" }, [
          a.status === "onScene" && a.assignment && a.assignment.caseId === c.id ? el("button", { class: "btn pink", on: { click: function () { delete view.dismissed[id]; focusSheet(c, a); } } }, "Orders") : null,
          a.status !== "traveling" ? el("button", { class: "btn pink", "data-plot": id, "aria-label": "Plot route for " + d.name, on: { click: function () { startPlot(id, null); } } }, "Plot Route") : null,
          c ? el("button", { class: "btn", "data-call": id, "aria-label": "Call " + d.name, on: { click: function () { agentCheckin(id); } } }, [ico("phone", 18), " Call"]) : null
        ])
      ]);
    });
    var lockedAgents = AR.AGENTS.filter(function (d) { return !state.agents[d.id]; });
    if (lockedAgents.length) {
      var d0 = lockedAgents[0], rk0 = d0.unlock.rank && MA.RANKS[d0.unlock.rank - 1];
      var why0 = d0.unlock.solved ? "Next agent joins after " + d0.unlock.solved + " solved cases." : rk0 ? "Next agent joins at " + rk0.name + " rank." : "Next agent joins when a base opens in " + d0.homeRegion + ".";
      out.push(el("div", { class: "agent locked", id: "lockedAgents" }, [el("div", { class: "badge" }, ico("help", 22)), el("div", null, [el("div", { style: "font-weight:800" }, lockedAgents.length + " more agent" + (lockedAgents.length === 1 ? "" : "s") + " to meet"), el("div", { class: "mute" }, why0)]), null]));
    }
    return out;
  }

  var TRAIT_NAMES = { hairColor: "Hair colour", hairStyle: "Hair style", build: "Build", height: "Height", complexion: "Skin", eyeColor: "Eyes", facialHair: "Facial hair", mark: "Marks" };
  var SKIN = { fair: "#F3D2B8", olive: "#D9B48C", tan: "#C99366", "deep-brown": "#6B4429", "warm-brown": "#9A6A45" };
  var HAIR = { black: "#1b1b1f", "dark-brown": "#3a2518", "light-brown": "#7a5232", blonde: "#E3C36A", "red-auburn": "#A5461F", "silver-gray": "#BFC3CC" };
  var EYE = { brown: "#4a2a12", hazel: "#8a6a2a", green: "#2f7a4a", blue: "#2f6fb0", gray: "#7b8794" };
  function cat(m, k) { return m && m.traits && m.traits[k] ? m.traits[k].category : ""; }
  function mugshot(m, size) {
    var ns = "http://www.w3.org/2000/svg", h = HAIR[cat(m, "hairColor")] || "#333", sk = SKIN[cat(m, "complexion")] || "#C99366", ey = EYE[cat(m, "eyeColor")] || "#333";
    var style = cat(m, "hairStyle"), build = cat(m, "build"), fh = cat(m, "facialHair"), ht = cat(m, "height");
    var sw = /stocky|athletic/.test(build) ? 46 : /lanky|wiry/.test(build) ? 30 : 38, top = ht === "tall" ? 84 : ht === "short" ? 94 : 89;
    var g = '<rect width="100" height="100" fill="#2a2450"/><rect x="0" y="' + (ht === "tall" ? 12 : 22) + '" width="100" height="2" fill="#6f66b0"/>' +
      '<path d="M' + (50 - sw) + ' 100 Q50 ' + (top - 6) + ' ' + (50 + sw) + ' 100Z" fill="#3b3470"/>';
    var back = /ponytail|braids/.test(style) ? '<circle cx="50" cy="22" r="9" fill="' + h + '"/>' : "";
    var cap = style === "curly" ? '<circle cx="34" cy="38" r="9" fill="' + h + '"/><circle cx="50" cy="32" r="11" fill="' + h + '"/><circle cx="66" cy="38" r="9" fill="' + h + '"/>' : style === "braids" ? '<path d="M32 44Q32 22 50 22Q68 22 68 44L62 40Q50 30 38 40Z" fill="' + h + '"/><rect x="29" y="44" width="5" height="26" rx="2.5" fill="' + h + '"/><rect x="66" y="44" width="5" height="26" rx="2.5" fill="' + h + '"/>' : style === "wavy-swept" ? '<path d="M30 46Q28 20 52 22Q74 22 70 46Q60 32 40 36Q34 38 30 46Z" fill="' + h + '"/>' : style === "tousled" ? '<path d="M30 46L34 26L42 32L48 20L56 31L66 24L70 46Q50 30 30 46Z" fill="' + h + '"/>' : '<path d="M31 46Q30 24 50 24Q70 24 69 46Q50 34 31 46Z" fill="' + h + '"/>';
    var face = '<ellipse cx="50" cy="52" rx="19" ry="23" fill="' + sk + '"/><circle cx="43" cy="50" r="3" fill="' + ey + '"/><circle cx="57" cy="50" r="3" fill="' + ey + '"/><path d="M44 62Q50 66 56 62" stroke="#00000066" stroke-width="2" fill="none"/>';
    var hair = /beard/.test(fh) ? '<path d="M33 56Q50 86 67 56Q60 70 50 70Q40 70 33 56Z" fill="' + h + '"/>' : /mustache|moustache/.test(fh) ? '<path d="M42 59Q50 55 58 59Q50 62 42 59Z" fill="' + h + '"/>' : /stub/.test(fh) ? '<path d="M34 58Q50 80 66 58Q60 72 50 72Q40 72 34 58Z" fill="' + h + '" opacity=".35"/>' : "";
    var d = document.createElement("span"); d.className = "mug"; d.style.width = d.style.height = (size || 64) + "px";
    d.innerHTML = '<svg xmlns="' + ns + '" viewBox="0 0 100 100" role="img" aria-label="Suspect photo">' + g + back + face + cap + hair + "</svg>";
    return d;
  }
  // A suspect the GM made in the Character Generator (same id) is drawn from that record; every other suspect is drawn as before.
  function usesPeeps() { return !!(window.OpenPeeps && window.OpenPeeps.available() && query.get("portraits") !== "sketch"); }
  function suspectNode(m, opts) {
    var CH = window.CharacterStore, ch = CH && m ? CH.findFor("suspect", m.id) : null;
    if (!ch && window.OpenPeeps && window.OpenPeeps.available() && query.get("portraits") !== "sketch") return window.OpenPeeps.node(m, opts);   // Wave 16: modular Open Peeps portrait from the suspect's own traits
    if (!ch) return window.SketchOverlay.node(m, opts);
    var pf = CH.portraitFor(ch), o = Object.assign({}, opts); o.layers = (opts.layers || []).length ? opts.layers : pf.opts.layers;   // the game's own stamp wins; else the character's default stamp
    if (!o.frame && ch.portrait.frame) o.frame = ch.portrait.frame;
    return window.SketchOverlay.node(pf.profile, o);
  }
  function tagChip(t) { return t && t !== "confirmed" ? el("span", { class: "rel rel-" + t }, REL_LABEL[t]) : null; }
  // Wave 18: each trait is a side scroller (? > option > option ...). Turning it narrows the lineup live; nothing is filled in until the player turns it.
  function traitScroller(c, k) {
    var nb = (c.notebook && c.notebook.traits) || {}, t = nb[k], opts = CE.traitOptions(c, k), idx = -1;
    if (t) opts.forEach(function (o, i) { if (o.category === t.category) idx = i; });
    function step(d) {
      var n = opts.length + 1, cur = (((idx + 1 + d) % n) + n) % n;
      if (cur === 0) CE.unpin(c, k); else CE.pinManual(c, k, opts[cur - 1].category);
      sfx("click"); save(); render();
    }
    return el("div", { class: "tscroll" + (t ? " known" : ""), "data-trait": k, role: "group", "aria-label": TRAIT_NAMES[k] }, [
      el("span", { class: "ts-k" }, TRAIT_NAMES[k]),
      el("button", { class: "btn ts-prev chev l", "aria-label": "Previous " + TRAIT_NAMES[k], on: { click: function () { step(-1); } } }),
      el("span", { class: "ts-val", "aria-live": "polite" }, [t ? t.clueText : "?", t && t.tag ? tagChip(t.tag) : null, el("small", { class: "ts-n" }, (idx + 1) + "/" + opts.length)]),
      el("button", { class: "btn ts-next chev r", "aria-label": "Next " + TRAIT_NAMES[k], on: { click: function () { step(1); } } }),
      t ? el("button", { class: "btn ts-clear x-close", "aria-label": "Clear " + TRAIT_NAMES[k], on: { click: function () { CE.unpin(c, k); save(); render(); } } }, "Close") : el("span", { class: "ts-clear-pad" })
    ]);
  }
  function traitPicker(c, k) {
    var reps = CE.reportsFor(c, k).filter(function (r) { return true; }), opts = CE.traitOptions(c, k);
    var out = [];
    if (reps.length) out.push(el("div", { class: "mute" }, "From your reports:"));
    reps.forEach(function (r) {
      out.push(el("button", { class: "pickbtn", on: { click: function () { CE.pinReport(c, r.id); view.pick = null; save(); render(); } } }, [el("span", null, r.clueText), r.shown ? tagChip(r.tag) : null, r.shown && r.hint ? el("span", { class: "hintline" }, r.hint) : null, r.how ? el("span", { class: "prov" }, "How we know: " + r.how + ". " + r.trust) : null]));
    });
    out.push(el("div", { class: "mute", style: "margin-top:6px" }, "Or write down what you think:"));
    opts.forEach(function (o) { out.push(el("button", { class: "pickbtn alt", on: { click: function () { CE.pinManual(c, k, o.category); view.pick = null; save(); render(); } } }, o.clueText)); });
    return el("div", { class: "picker" }, out);
  }
  // One consistent "Label: Value" format for every Dossier trait (no mixed chips and prose).
  function niceCat(v) { v = String(v || "").replace(/-/g, " ").toLowerCase(); return v.charAt(0).toUpperCase() + v.slice(1); }
  function traitGrid(m) {
    return el("div", { class: "traitgrid", id: "traitGrid" }, CE.TRAIT_KEYS.filter(function (k) { return cat(m, k); }).map(function (k) {
      return el("div", { class: "tg-row", "data-trait": k }, [el("span", { class: "tg-k" }, TRAIT_NAMES[k] || k), el("span", { class: "tg-v" }, niceCat(cat(m, k)))]);
    }));
  }
  function suspectCard(c, m) {
    var ring = (roster.crimeRings || {})[m.ringId], haunts = ring && ring.homeHubs ? ring.homeHubs.map(function (h) { return h.city; }) : [], hk = window.SuspectHooks ? window.SuspectHooks.forSuspect(m, ring) : null;
    var prior = (state.caught || {})[m.id];
    return el("div", { class: "card dossier" }, [
      el("div", { class: "row" }, [(window.OpenPeeps || window.SketchOverlay) ? suspectNode(m, { size: usesPeeps() ? 104 : 84, frame: "dossier", label: "Case file", layers: prior ? ["stamp:IDENTIFIED"] : (usesPeeps() ? [] : ["stamp:WANTED"]) }) : mugshot(m, 84), el("div", null, [
        el("h2", { style: "margin:0" }, m.displayName), m.nickname ? el("div", { class: "mute" }, "“" + m.nickname + "”") : null,
        m.rankTitle ? el("div", { class: "tiny" }, m.rankTitle) : null,
        traitGrid(m)])]),
      hk && hk.gang ? el("div", { class: "gang" }, [
        el("div", { class: "gang-h" }, [el("b", null, hk.gang.name), hk.gang.motto ? el("span", { class: "gang-m" }, " " + hk.gang.motto) : null]),
        el("div", { class: "gang-r" }, [el("span", { class: "gang-k" }, "M.O."), el("span", { "data-gang": "mo" }, hk.gang.mo)]),
        el("div", { class: "gang-r" }, [el("span", { class: "gang-k" }, "Calling card"), el("span", { "data-gang": "card" }, hk.gang.card)])
      ]) : (ring ? el("div", { class: "fb-row" }, [el("b", null, "Gang: "), ring.name + (ring.motto ? " — " + ring.motto : "")]) : null),
      hk ? el("div", { class: "fb-row quirk" }, [el("b", null, "Quirk: "), hk.quirk]) : null,
      haunts.length ? el("div", { class: "fb-row" }, [el("b", null, "Known haunts: "), haunts.join(", ")]) : null,
      el("div", { class: "fb-row" }, [el("b", null, "Record: "), prior ? "Caught before " + prior + (prior === 1 ? " time" : " times") + " · fingerprints on file" : "No arrests yet · no fingerprints on file"])
    ]);
  }
  // Dossier pop-up: re-drawn by render() while it is open so pins and reports stay current.
  // Wave 18: a suspect opens as a full-file popup (single-popup queue, so the clocks pause) instead of an inline drop-down.
  function openSuspectFile(c, suspectId) { view.fileOf = suspectId; view.dossier = false; drawSuspectFile(); }
  function closeSuspectFile(back) { view.fileOf = null; if (back) { view.dossier = true; drawDossier(); } else { closeLayer(); render(); } }
  function drawSuspectFile() {
    var c = curCase(), m = c && (c.lineup || []).filter(function (x) { return x.id === view.fileOf; })[0]; if (!m) { view.fileOf = null; return; }
    var picked = view.selected === m.id;
    openLayer(el("div", { class: "sheet", id: "suspectFile", role: "dialog", "aria-label": "Suspect file: " + m.displayName, style: "width:min(640px,100%)" }, [
      fileTab(["MIDNIGHT AGENCY", "CASE #" + c.number, "FULL FILE"]),
      el("div", { class: "row", style: "justify-content:space-between;margin-bottom:6px" }, [el("h1", { style: "margin:0" }, m.displayName), el("button", { class: "btn x-close", id: "fileClose", "aria-label": "Close", on: { click: function () { closeSuspectFile(false); } } }, "Close")]),
      el("div", { class: "file-body" }, suspectCard(c, m)),
      el("div", { class: "file-acts" }, [
        el("button", { class: "btn", id: "fileBack", on: { click: function () { closeSuspectFile(true); } } }, "Back to dossier"),
        el("button", { class: "btn gold", id: "filePick", on: { click: function () { view.selected = picked ? null : m.id; closeSuspectFile(true); } } }, picked ? "Remove from warrant" : "Choose for warrant")
      ])
    ]));
  }
  function openDossier(tab) { view.dossier = true; view.dtab = tab || (view.dtab === "labs" ? "suspect" : view.dtab) || "suspect"; drawDossier(); }
  function closeDossier() { view.dossier = false; closeLayer(); render(); }
  // Case debrief: the first thing in the Case file. What happened, what we know, warrant status and the next step, in plain words.
  function debriefCard(c) {
    var w = warrantSteps(c);
    var known = Object.keys(c.uncovered || {}).map(function (k) { return CE.TRAIT_LABELS[k]; }).filter(Boolean);
    var warrantLine = w.warrant ? "Warrant ready for " + w.name : !w.pinned ? "No warrant yet. Pin clues in the notebook." : w.matches === 1 ? "One suspect matches! Print the warrant." : w.matches + " suspects still match your notes.";
    var next = c.status === "solved" ? "Case solved. Well done, Agent!"
      : w.warrant ? "Warrant ready. Keep following the trail so Sofia can make the arrest."
      : w.matches === 1 ? "Print the warrant in the Suspect tab."
      : w.pinned ? "Keep finding clues to rule out more suspects."
      : "Send Sofia to a city, then pin what she finds in the notebook.";
    function row(label, node) { return el("div", { class: "db-row" }, [el("b", { class: "db-k" }, label), el("div", { class: "db-v" }, node)]); }
    return el("section", { class: "debrief", id: "caseDebrief", "aria-label": "Case summary" }, [
      row("Clues so far", known.length ? el("span", { class: "db-chips" }, known.map(function (k) { return el("span", { class: "db-chip" }, k); })) : "None yet."),
      row("Warrant", el("span", { class: "db-warrant" + (w.warrant ? " ready" : "") }, warrantLine)),
      row("Next step", el("b", { class: "db-next" }, next))
    ]);
  }
  function drawDossier() {
    var c = curCase(); if (!c) { view.dossier = false; closeLayer(); return; }
    var old = document.querySelector("#dossierSheet .dossier-body"), keep = old ? old.scrollTop : 0;
    openLayer(el("div", { class: "sheet", id: "dossierSheet", style: "width:min(760px,100%)" }, [
      el("div", { class: "dz-head" }, [el("div", null, [el("div", { class: "mute", id: "dossierKicker" }, "Case #" + c.number + " · Case file"), el("h1", { id: "dossierTitle" }, c.title)]), el("span", { class: "db-tag" + (c.status === "solved" ? " ok" : "") }, c.status === "solved" ? "SOLVED" : "OPEN"), el("button", { "aria-label": "Close", class: "btn x-close", id: "dossierClose", on: { click: closeDossier } }, "Close")]),
      debriefCard(c),
      el("div", { class: "dtabrow" }, [el("div", { class: "seg dtabs", id: "dossierTabs", role: "tablist" }, [["suspect", "Suspect"], ["clues", "Clues"], ["history", "History"]].map(function (t) {
        return el("button", { class: view.dtab === t[0] ? "on" : "", role: "tab", "aria-selected": view.dtab === t[0] ? "true" : "false", "data-dtab": t[0], on: { click: function () { view.dtab = t[0]; drawDossier(); } } }, [t[1], t[0] === "clues" && pendingQuiz(c) ? el("i", { class: "dot", "aria-hidden": "true" }) : null]);
      })), el("button", { class: "btn briefbtn", id: "dossierBriefBtn", on: { click: function () { showBrief(curCase(), "Dossier brief"); } } }, [ico("folder", 18), " Case briefing"])]),
      el("div", { class: "dossier-body" }, view.dtab === "clues" ? renderBoard(c) : view.dtab === "history" ? c.board.length ? c.board.slice().reverse().map(function (b) { return entryNode(c, b); }) : el("div", { class: "mute" }, "Nothing in the case history yet.") : renderWarrant(c))
    ]));
    var nb = document.querySelector("#dossierSheet .dossier-body"); if (nb) nb.scrollTop = keep;
  }
  // Under each pinned clue: how we know it, and how many suspects it rules out (so the player sees why the detail matters).
  function whyLine(c, k, t) {
    var rep = (c.reports || []).filter(function (r) { return r.id === t.reportId; })[0], lineup = c.lineup || [];
    var out = lineup.filter(function (sx) { return sx.traits[k] && sx.traits[k].category !== t.category; }).length;
    var parts = [];
    if (rep && rep.how) parts.push("How we know: " + rep.how + ". " + rep.trust); else if (t.manual) parts.push("Your own guess, not checked yet.");
    parts.push(out ? "It rules out " + out + " of " + lineup.length + " suspects." : "It does not rule anyone out yet.");
    return el("div", { class: "prov why", "data-why": k }, parts.join(" "));
  }
  function renderWarrant(c) {
    var out = [];
    var nb = (c.notebook && c.notebook.traits) || {};
    out.push(el("div", { class: "mute", style: "margin-bottom:6px" }, "Your notebook. Turn each arrow to try a trait and watch the lineup shrink. Nothing is filled in for you."));
    CE.TRAIT_KEYS.forEach(function (k) {
      if (!CE.traitOptions(c, k).length) return;          // older saves have no mark on their suspects: no empty row
      var t = nb[k], reps = CE.reportsFor(c, k);
      out.push(el("div", { class: "trow" }, [
        traitScroller(c, k),
        t ? whyLine(c, k, t) : null,
        reps.length ? el("div", { class: "ts-reports" }, [el("span", { class: "mute" }, "Reports: ")].concat(reps.map(function (r) { return el("button", { class: "pickbtn alt ts-rep", "data-report": r.id, on: { click: function () { CE.pinReport(c, r.id); save(); render(); } } }, [el("span", null, r.clueText), r.shown ? tagChip(r.tag) : null]); }))) : null
      ]));
    });
    var matches = WE.matchingLineup(c);
    var sel = view.selected && matches.some(function (m) { return m.id === view.selected; }) ? view.selected : null;
    if (!matches.length) out.push(el("div", { class: "card mute" }, "Nobody matches your notes. One of your clues may be wrong. Check the shaky sources (Rumour or Witness) and ask again."));
    else out.push(el("div", { class: "mute", style: "margin:8px 0 6px" }, matches.length === 1 ? "One match. Print the warrant!" : matches.length + " people match. Gather more clues, or gamble and pick one!"));
    matches.forEach(function (m) {
      var extra = CE.TRAIT_KEYS.filter(function (k) { return !nb[k] && m.traits[k]; }).map(function (k) { return (TRAIT_NAMES[k] || k) + ": " + niceCat(m.traits[k].category); });
      out.push(el("button", { class: "sus" + (sel === m.id ? " sel" : ""), "data-sus": m.id, on: { click: function () { openSuspectFile(c, m.id); } } }, [
        window.SketchOverlay ? suspectNode(m, { size: 56, breathe: false }) : mugshot(m, 56), el("div", null, [el("div", { style: "font-weight:800" }, m.displayName), el("div", { class: "tiny" }, extra.length ? "Also: " + extra.join(", ") : "")])
      ]));
    });
    var top = [];   // the warrant actions sit above the notebook, so they are seen without scrolling
    var chosen = sel ? matches.filter(function (m) { return m.id === sel; })[0] : null;
    if (chosen) top.push(el("div", { class: "card mute", id: "selectedNote" }, "Selected for the warrant: " + chosen.displayName + ". Tap a name to open the full file."));
    if (matches.length) {
      top.push(el("button", { class: "btn gold", style: "width:100%;margin-bottom:10px", disabled: !sel, on: { click: function () { var r = WE.printWarrant(state, ctx(), c.id, sel); save(); toast(r.ok ? (r.gamble ? "Warrant printed. A gamble!" : "Warrant printed.") : "Pick a suspect first."); if (r.ok) chiefBeat("warrant", c.id); render(); } } }, sel ? "Print warrant" : "Pick a suspect below"));
    }
    if (c.warrant) {
      top.push(el("div", { class: "card" }, [
        el("h2", null, "Warrant ready: " + c.warrant.name),
        el("div", { class: "mute" }, "Pick an agent. They must be in the right city to make the arrest."),
        idleAgents().map(function (a) {
          var d = AR.byId(a.id);
    return el("button", { class: "focusbtn", on: { click: function () { arrest(c.id, a.id); } } }, [el("b", null, d.badge + " " + d.name + " arrests in " + cityName(a.stationPlaceId)), el("div", { class: "mute" }, "Wrong city or wrong person costs trust.")]);
        })
      ]));
    } else if (matches.length) {
      out.push(el("div", { class: "mute" }, "No warrant yet. An arrest without a warrant spooks the suspect and costs trust."));
    }
    return top.concat(out);
  }

  // ------------------------------------------------------------------ first-time flow, mission brief, codename
  var OB = window.Onboarding, CB = window.CaseBrief;
  var obRing = null;
  function chiefSpeak(text) {
    if (!soundOn || !voicesOn) return;
    if (window.VoicePlayer) { window.VoicePlayer.say({ role: "chief", agentId: "chief", text: text, prefer: ["daniel", "david", "mark", "guy", "ryan"] }); return; }
    if (!window.speechSynthesis) return;
    try { var u = new SpeechSynthesisUtterance(text); u.lang = "en-US"; window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch (e) {}
  }
  // Wave 17: the Chief's short theatrical beats (case opening, warrant, bust). One toast-sized line, never a popup, so the map and clocks stay clear.
  function chiefBeat(kind, seed) {
    var D = window.Dialogue; if (!D) return null;
    var line = D.quick("chief", kind, String(seed) + kind); if (!line) return null;
    view.chiefLine = { kind: kind, text: line, at: Date.now() }; chiefSpeak(line); toast("The Chief: " + line); return line;
  }
  function briefFor(c) {
    return CB.build(c, {
      place: place,
      ringName: function (id) { var r = roster && roster.crimeRings && roster.crimeRings[id]; return r && r.name; },
      agents: Object.keys(state.agents).map(function (k) { var a = state.agents[k], d = AR.byId(k); return { id: k, name: d.name, stationPlaceId: a.stationPlaceId, status: a.status }; }),
      minutes: function (a, placeId) { return tripFor(state.agents[a.id], place(placeId)).totalMinutes / SPEED; }
    });
  }
  // Side-panel brief is a short reminder: the full who / what / where / plan lives in the pop-up, so nothing is repeated.
  function briefCard(c) {
    var b = briefFor(c);
    return el("div", { class: "card brief", style: "margin-bottom:8px" }, [
      el("h2", null, "Mission brief"),
      el("div", null, [el("b", null, "Start here: "), b.contact.text]),
      el("button", { class: "btn", id: "briefAgain", style: "margin-top:8px", on: { click: function () { showBrief(c, "Mission brief"); } } }, "Read the full brief")
    ]);
  }
  // ---- paced visual dossier briefing: scene -> stolen object -> gang -> dispatch, each with a spoken primer ----
  var primerMuted = (function () { try { return localStorage.getItem("ma_primer_mute") === "on"; } catch (e) { return false; } })();
  function dossierBeats(c) {
    var b = briefFor(c), rid = c.ringId, r = roster && roster.crimeRings && rid ? roster.crimeRings[rid] : null;
    return window.DossierBrief.beats(c, {
      place: place,
      ringInfo: function () { return r ? { name: r.name, motto: r.motto, specialty: r.specialty } : null; },
      agent: b.contact && b.contact.agentId ? { id: b.contact.agentId, name: b.contact.name, city: b.contact.city, minutes: b.contact.minutes } : null
    });
  }
  function dossierCard(beat, c) {
    var card = el("div", { class: "ds-card ds-" + beat.id });
    if (beat.id === "scene") {
      var pl = beat.place, t = IC.localTime(pl.tz), wx = el("span", { class: "ds-wx" }, "Checking the weather...");
      if (window.CityVisual) card.appendChild(window.CityVisual.hero(pl, { isDay: t.isDay }));
      card.appendChild(el("h2", { class: "ds-h" }, pl.city + ", " + pl.country));
      card.appendChild(el("div", { class: "ds-meta" }, [el("span", null, t.text + (t.isDay ? " · daytime" : " · night")), wx]));
      card.appendChild(el("div", null, [el("b", null, "Where: "), pl.city + ", " + pl.country + " (" + beat.siteName + ")"]));
      card.appendChild(el("div", { class: "ds-hook" }, [el("b", null, "What: "), beat.hook]));
      IC.fetchWeather(pl).then(function (w) { var cu = w.current, d = IC.wx(cu.code); wx.textContent = (w.estimate ? "≈ " : "") + cu.temp + "°C" + (w.estimate ? "" : " · " + d[0]); }).catch(function () { wx.textContent = ""; });
    } else if (beat.id === "object") {
      var o = beat.object;
      card.appendChild(el("div", { class: "ds-obj" }, [el("div", { class: "ds-art", id: "dsObjectArt", "aria-hidden": "false" }), el("div", { class: "ds-stamp" }, o.status)]));
      if (window.ImageAssets) window.ImageAssets.mountTreasure(card.querySelector(".ds-art"), o); else card.querySelector(".ds-art").textContent = o.name;
      card.appendChild(el("h2", { class: "ds-h", id: "dsObjectName" }, o.name));
      if (o.venue) card.appendChild(el("div", null, [el("b", null, "Kept at: "), o.venue]));
      card.appendChild(el("div", null, [el("b", null, "Looks like: "), o.look]));
      if (o.fun) card.appendChild(el("div", { class: "mute" }, "Fun fact: " + o.fun));
      card.appendChild(el("div", { class: "ds-lead" }, [el("b", null, "First lead: "), beat.clue]));
    } else if (beat.id === "gang") {
      card.appendChild(el("div", { class: "ds-gang " + (beat.known ? "known" : "unknown") }, [
        el("div", { class: "ds-stamp" }, beat.known ? "KNOWN SYNDICATE" : "TRAIL OPEN"),
        el("div", { class: "ds-crest", "aria-hidden": "true" }, ico(beat.known ? "mask" : "help", 40)),
        el("h2", { class: "ds-h", id: "dsGangName" }, beat.known ? beat.ring.name : "UNIDENTIFIED CREW"),
        beat.known ? el("div", { class: "ds-motto" }, "“" + (beat.ring.motto || "") + "”") : el("div", { class: "ds-motto" }, "Nobody has claimed this one. Follow the clues and the crew will show itself."),
        beat.known && beat.ring.specialty ? el("div", null, [el("b", null, "Known for: "), beat.ring.specialty]) : null
      ]));
    } else {
      var ag = beat.agent, d = ag && AR.byId(ag.id);
      card.appendChild(ag ? el("div", { class: "ds-agent" }, [
        el("div", { class: "ds-avatar", "aria-hidden": "true" }, ag.name.charAt(0)),
        el("div", null, [el("h2", { class: "ds-h" }, ag.name), el("div", null, "Based in " + ag.city), el("div", { class: "mute" }, "Closest to " + beat.target.city)])
      ]) : el("div", { class: "ds-agent" }, "All your agents are travelling. Wait for one to land."));
      card.appendChild(el("div", { class: "card", style: "margin-top:10px" }, [el("b", null, "Contact first"), el("div", null, ag ? "Start with " + ag.name + ", your closest agent. Press Plot route to send them to " + beat.target.city + "." : "Wait for an agent to land, then send them.")]));
    }
    return card;
  }
  function showBrief(c, title, startAt) {
    var beats = dossierBeats(c), ix = Math.max(0, Math.min(beats.length - 1, startAt || 0)), body = el("div", null), dots = el("div", { class: "ds-dots", role: "tablist" });
    function speakBeat() { if (soundOn && !primerMuted) chiefSpeak(beats[ix].primer); }
    function stopSpeech() { if (window.speechSynthesis) try { window.speechSynthesis.cancel(); } catch (e) {} }
    function close() { stopSpeech(); closeLayer(); }
    function draw(say) {
      var beat = beats[ix], last = ix === beats.length - 1;
      body.innerHTML = ""; dots.innerHTML = "";
      beats.forEach(function (b, i) { dots.appendChild(el("button", { class: "ds-dot" + (i === ix ? " on" : ""), "aria-label": "Step " + (i + 1) + ": " + b.title, "aria-selected": i === ix ? "true" : "false", on: { click: function () { ix = i; draw(true); } } }, String(i + 1))); });
      body.appendChild(el("div", { class: "ds-step mute" }, "Step " + (ix + 1) + " of " + beats.length + " · " + beat.title));
      body.appendChild(dossierCard(beat, c));
      if (beat.id !== "scene") body.appendChild(el("div", { class: "ds-primer" }, beat.primer));
      body.appendChild(el("div", { class: "ds-ctl" }, [
        el("button", { class: "btn", id: "dsBack", disabled: ix === 0, on: { click: function () { ix = Math.max(0, ix - 1); draw(true); } } }, "Back"),
        el("button", { class: "btn", id: "dsReplay", on: { click: function () { primerMuted ? (primerMuted = false, savePrimerMute(), draw(false), speakBeat()) : speakBeat(); } } }, "Replay"),
        el("button", { class: "btn", id: "dsMute", "aria-pressed": primerMuted ? "true" : "false", on: { click: function () { primerMuted = !primerMuted; savePrimerMute(); if (primerMuted) stopSpeech(); else speakBeat(); draw(false); } } }, primerMuted ? "Voice off" : "Voice on"),
        last ? el("button", { class: "btn pink", id: "dsDispatch", disabled: !beat.agent, on: { click: function () { close(); send(c.id, beat.placeId); } } }, "Plot route")
             : el("button", { class: "btn pink", id: "dsNext", on: { click: function () { ix += 1; draw(true); } } }, "Next")
      ]));
      if (last) body.appendChild(el("button", { class: "btn gold", id: "briefGo", style: "width:100%;margin-top:8px", on: { click: function () { close(); if (map) map.focusPlace(c.route[0]); } } }, "Got it, to the map"));
      if (say) speakBeat();
    }
    function savePrimerMute() { try { localStorage.setItem("ma_primer_mute", primerMuted ? "on" : "off"); } catch (e) {} }
    openLayer(el("div", { class: "sheet dossier", id: "briefSheet", role: "dialog", "aria-label": "Case dossier" }, [
      fileTab(["MIDNIGHT AGENCY", "CASE #" + c.number, "MISSION BRIEF"]),
      el("div", { class: "ds-top" }, [el("h1", null, title || "New mission"), el("button", { class: "btn x-close", id: "dsClose", "aria-label": "Close briefing", on: { click: close } }, "Close")]),
      dots, body
    ]));
    draw(true);
  }
  function startOnboarding(force) {
    var pl = OB.plan(MA.read());
    if (!pl.kind) return;
    var p = MA.read().player;
    if (CE.activeCases(state).length || p.stars > 0 || p.solved > 0) { MA.writePlayer({ onboarded: true }); return; }   // existing save: skip
    if (p.onboarded && !force) return;
    if (obRing) obRing.remove();
    var node = el("div", { class: "sheet chiefsheet", id: "obRing", role: "alertdialog", "aria-label": "Incoming call from The Chief" }, [
      el("div", { class: "chief-ring" }, [ico("phone", 40, "chief-ico")]),
      el("div", { class: "mute" }, "Incoming call"),
      el("h1", { style: "margin:2px 0" }, "The Chief"),
      el("div", { class: "mute" }, "Midnight Agency HQ"),
      el("div", { class: "chief-acts" }, [
        el("button", { class: "btn pink", id: "obAnswer", on: { click: function () { closeLayer(); obRing = null; welcomeSheet(pl); } } }, "Answer"),
        el("button", { class: "btn", id: "obLater", on: { click: function () { closeLayer(); obRing = null; } } }, "Later")
      ])
    ]);
    obRing = node; openLayer(node);
  }
  // Lab reward: a good Flag Unblur game earns agency trust and ONE extra clue for the current case (never twice per case).
  function labReward(sum) {
    var out = [], c = curCase();
    if (!sum || !sum.stars) return out;
    if (c && !c.labTipGiven) {
      var b = CE.bonusClue(c, ctx());
      if (b) { c.labTipGiven = true; var tb = MA.read().player.trust; MA.addTrust(1); save(); render(); out.push("Agency tip sent to your case feed: " + b.text.replace(/^Lab tip: /, "")); if (MA.read().player.trust > tb) out.push("Agency trust +1"); }
    } else if (c) out.push("The agency already sent a tip for this case.");
    else out.push("Take a case and your next good game can earn an agency tip.");
    return out;
  }
  // The welcome is a scripted two-way call: tap a reply or press the mic. Accepting leads to the tutorial.
  function welcomeSheet(pl) {
    var CH = window.CharacterStore, chief = CH ? CH.findFor("chief") : null;
    var custom = chief ? CH.scriptFor(chief, "welcome", { name: pl && pl.kind === "premade" ? pl.name : "" }) : null;   // a GM-made Chief; otherwise the built-in call
    var script = custom || window.CallScript.welcome(pl);
    window.CallUI.open({ script: script, sound: soundOn, sheetId: "obWelcome", idPrefix: "ob", onEnd: function (s) {
      if (custom) { window.CallScript.apply(s, { MA: MA }); applyCharacterFlags(s); }
      if (custom || window.CallScript.accepted(s)) finishOnboarding();
    } });
  }
  function applyCharacterFlags(s) { if (window.CharacterStore) (s.effects || []).forEach(function (e) { if (e && e.flag) window.CharacterStore.setFlag(e.flag); }); }
  function playerLabel() { try { var pl = MA.read().player; return (pl && (pl.userName || pl.realName)) || ""; } catch (e) { return ""; } }
  // Field check-in: an agent rings from their city; the right reply earns trust and a lab tip for the current case.
  function agentCheckin(agentId) {
    var c = curCase(), a = state.agents[agentId], d = AR.byId(agentId); if (!a || !d) return;
    var cityId = a.status === "traveling" ? a.assignment.toPlaceId : a.stationPlaceId, p = place(cityId);
    var trail = c && CE.currentCandidates(c) ? CE.currentCandidates(c).parts.slice(0, 1).map(function (x) { return "Someone here says they " + x.text + "."; }) : [];
    var CH = window.CharacterStore, ch = CH ? (CH.findFor("agent", agentId) || CH.findFor("agent", d.name)) : null;
    var custom = ch ? CH.scriptFor(ch, "fieldCheckIn", { name: playerLabel(), city: p ? p.city : "the city", agent: d.name }) : null;
    var script = custom || window.CallScript.checkin({ agent: { id: agentId, name: d.name, badge: d.badge, voice: { pitch: d.voice.pitch, rate: d.voice.rate, gender: d.gender, ring: "agent" } }, city: p ? p.city : "the city", trail: trail });
    addRouteReply(script);
    window.CallUI.open({ script: script, ring: false, outgoing: true, voiceId: agentId, gender: d.gender, sound: soundOn, idPrefix: "ck", onEnd: function (s) {
      var out = window.CallScript.apply(s, { MA: MA, CE: CE, c: c, ctx: ctx() });
      if (custom) applyCharacterFlags(s);
      if (out.length) { save(); render(); toast(out.join(" · ")); }
      if ((s.effects || []).some(function (e) { return e && e.plotRoute; })) startPlot(agentId, null);   // the agent asked for orders: open the route map
    } });
  }
  // Every agent call can end in "Plot a route": the call hands over to Route Plotting Mode for that agent.
  function addRouteReply(script) {
    var open = script && script.nodes && script.nodes[script.start];
    if (!open || !open.replies || open.replies.some(function (r) { return r.id === "route"; })) return script;
    var rep = { id: "route", label: "Plot a route", words: ["route", "plot", "travel", "move", "send", "go"], next: "routeAck", effects: [{ plotRoute: true }] };
    if (open.replies.length > 1) open.replies.splice(open.replies.length - 1, 0, rep); else open.replies.push(rep);
    script.nodes.routeAck = { say: "Understood, boss. Opening the route map. Show me where to go.", end: true, replies: [] };
    return script;
  }
  // ---- Wave 19: plot threads. A plot (js/plot-engine.js) fires on an event, is queued, and shows as ONE popup at a time once nothing else is open (so the clocks are already paused by openLayer).
  var plotQueue = [], plotTimer = null;
  function plotEvent(type, data) {
    var PE = window.PlotEngine; if (!PE || !state) return;
    try {
      var c = curCase(), p = (MA.read().player || {}), pl = data && data.placeId ? place(data.placeId) : null;
      var snap = PE.snapshot(state, c, p, { placeId: data && data.placeId || null, region: pl ? pl.region : null, country: pl ? pl.country : null, clueKind: data && data.clueKind || null });
      var store = PE.load(), fired = PE.evaluate(store, { type: type, data: data || {} }, snap);
      if (!fired.length) return;
      PE.save(store); fired.forEach(function (f) { plotQueue.push(f); }); plotPump();
    } catch (e) { if (window.console) console.warn("plot", e); }
  }
  function plotScan() {                                   // new clue-board entries become "clue" events (kind: travel / trait / other)
    var c = state && curCase(), PE = window.PlotEngine; if (!c || !PE) return;
    view.plotSeen = view.plotSeen || {}; var seen = view.plotSeen[c.id];
    if (seen == null) { view.plotSeen[c.id] = (c.board || []).length; return; }
    for (var i = seen; i < (c.board || []).length; i++) { var b = c.board[i]; plotEvent("clue", { clueKind: CE.isTravelClue(b) ? "travel" : b.traitKey ? "trait" : (b.type || "other"), placeId: b.placeId || null }); }
    view.plotSeen[c.id] = (c.board || []).length;
  }
  function plotPump() {
    if (plotTimer || !plotQueue.length) return;
    plotTimer = setTimeout(function () {
      plotTimer = null;
      if (!plotQueue.length) return;
      if (popupBusy() || (typeof readingNow === "function" && readingNow()) || view.stage === "finale") { plotPump(); return; }
      plotShow(plotQueue.shift());
      if (plotQueue.length) plotPump();
    }, 700);
  }
  function plotShow(p) {
    var pl = p.payload || {}, who = pl.speaker === "chief" ? "The Chief" : pl.speaker === "sofia" ? "Sofia Reyes" : "The Syndicate";
    var syn = p.syndicateId && window.PlotEngine ? (window.PlotEngine.syndicates(window.PlotEngine.load(), ctx().roster)[p.syndicateId] || null) : null;
    var art = pl.art || p.plothookArtId;
    openLayer(el("div", { class: "sheet plot-sheet", id: "plotSheet", "data-plot": p.id, style: syn ? "border-color:" + syn.accent : "" }, [
      art ? el("img", { class: "plot-art", alt: "", src: /^(https?:|data:|\.?\/|assets\/)/.test(art) ? art : "assets/plothooks/" + art + ".webp", onerror: "this.remove()" }) : null,
      el("div", { class: "mute" }, [who, syn ? " · " + syn.name : ""].join("")),
      pl.title || p.title ? el("h1", { style: "margin:4px 0" }, pl.title || p.title) : null,
      el("div", { id: "plotText", style: "font-size:17px;line-height:1.5" }, pl.text || ""),
      el("button", { class: "btn pink big", id: "plotOk", style: "margin-top:12px", on: { click: function () { closeLayer(); } } }, "Got it")
    ]));
    if (pl.speaker === "chief") { if (soundOn && voicesOn && window.VoicePlayer) window.VoicePlayer.say({ role: "chief", text: pl.text || "" }); } else speak(PARTNER_ID, pl.text || "");
  }
  var PARTNER_ID = "sofia";   // the permanent partner
  // Wave 49: the Chief's call leads straight into the first case. Sofia says hello and coaches from her card; there is no
  // extra welcome screen or briefing to tap through (the briefing stays in the Case file).
  function finishOnboarding() {
    MA.writePlayer({ onboarded: true });
    closeLayer();
    view.firstBriefed = true; view.training = true;
    newCase();
    view.training = false;
    var c = curCase(); if (c) startCoach(c);
  }
  // ---- Sofia's coach card: a small non-blocking card that follows the recruit's real actions. It never opens a popup and never pauses the clocks.
  var coach = null, coachTimer = null;
  function coachSnap() {
    var c = curCase(), a = state && state.agents[PARTNER_ID];
    if (!c || !a) return null;
    if (view.stage === "scene") coach.sceneSeen = true;
    return { status: a.status, sceneSeen: coach.sceneSeen, warrant: !!c.warrant, busy: view.stage === "scene" || view.stage === "counter" };
  }
  function startCoach(c) {
    if (!window.SofiaCoach || !c) return;
    stopCoach();
    coach = { idx: -1, caseId: c.id, t0: Date.now(), vars: { city: ((place(c.route[0]) || {}).city || "the city").replace(/\.$/, "") }, doneAt: 0 };
    coachTimer = setInterval(coachTick, 450); coachTick();
  }
  function stopCoach() { clearInterval(coachTimer); coachTimer = null; coach = null; var n = $("sofiaCoach"); if (n) n.remove(); document.querySelectorAll(".coach-glow").forEach(function (e) { e.classList.remove("coach-glow"); }); }
  function coachTick() {
    if (!coach || !state) return;
    var snap = coachSnap(); if (!snap || curCase().id !== coach.caseId) { stopCoach(); return; }
    var SC = window.SofiaCoach, next = SC.advance(Math.max(coach.idx, 0), snap);
    if (next !== coach.idx) { coach.idx = next; coachDraw(); coachSay(); if (next === SC.STEPS.length - 1) coach.doneAt = Date.now(); }
    if (coach.doneAt && Date.now() - coach.doneAt > 14000) { stopCoach(); return; }
    var card = $("sofiaCoach"); if (card) card.hidden = view.stage === "scene";   // never sits on top of the location picture
    coachGlow();
  }
  function coachSay() { speak(PARTNER_ID, window.SofiaCoach.text(coach.idx, coach.vars)); }
  function coachGlow() {
    var st = window.SofiaCoach.STEPS[coach.idx], want = st && st.glow === "roster" ? ($("nextTravel") ? "#nextTravel" : ".rcard[data-rid=\"" + PARTNER_ID + "\"]") : st && st.glow === "dossier" ? "#caseBtn" : null;
    document.querySelectorAll(".coach-glow").forEach(function (e) { if (!want || !e.matches(want)) e.classList.remove("coach-glow"); });
    if (want && !popupBusy()) { var t = document.querySelector(want); if (t) t.classList.add("coach-glow"); }
  }
  // Cast Studio pictures (Wave 19 slice D): a custom portrait for a role and mood, or null so the drawn badge stays
  function castFace(role, mood) { var CS = window.CastStore, src = CS ? CS.portrait(role, mood) : ""; if (!src) return null; var i = el("img", { class: "cast-face", src: src, alt: "" }); i.addEventListener("error", function () { i.remove(); }); return i; }
  // Sofia's face in her window: the GM's portrait if there is one, otherwise a drawn bust whose expression follows the moment.
  var SOFIA_LOOK = { id: "sofia", appearance: { hairStyle: "ponytail-bun", hairColor: "dark-brown", complexion: "olive", eyeColor: "brown" }, wardrobe: { outfit: "field-vest" } };
  function sofiaFace(mood) {
    var custom = castFace("sofia", mood); if (custom) return custom;
    var OP = window.OpenPeeps; if (!OP || !OP.available()) return null;
    var r = OP.recipeFor(SOFIA_LOOK); r.expression = mood === "urgent" ? "Awe" : mood === "briefing" ? "Driven" : "Serious"; r.facing = 1;
    var box = el("span", { class: "sofia-bust", "data-expression": r.expression }); box.innerHTML = OP.compose(r); return box;
  }
  function coachDraw() {
    var SC = window.SofiaCoach, i = coach.idx, last = i === SC.STEPS.length - 1, old = $("sofiaCoach"); if (old) old.remove();
    var card = el("div", { id: "sofiaCoach", class: "coach", role: "status", "aria-live": "polite" }, [
      el("span", { class: "coach-badge", "aria-hidden": "true" }, castFace("sofia", last ? "caught" : "idle") || (AR.byId(PARTNER_ID) || {}).badge || "S"),
      el("div", { class: "coach-body" }, [el("div", { class: "coach-step" }, last ? "Training complete" : "Training · step " + (i + 1) + " of " + SC.count()), el("div", { class: "coach-text", id: "coachText" }, SC.text(i, coach.vars))]),
      el("button", { class: "btn coach-x", id: "coachSkip", "aria-label": "Skip training", on: { click: function () { var D = window.Dialogue; stopCoach(); if (D) speak(PARTNER_ID, D.line("sofiaTutorialSkip")); } } }, last ? "Got it" : "Skip")
    ]);
    document.body.appendChild(card);
  }
  var codenameLater = false;
  function maybeOfferCodename() {
    if (codenameLater || !OB.needsCodename(MA.read(), MA)) return;
    if (document.querySelector("#chiefOffer")) { closeLayer(); view.chiefOffered = false; }          // a promotion outranks the Chief's call, which rings again afterwards
    if (document.querySelector(".veil")) return;
    var shown = [];
    function roll() {
      shown = OB.offerCodenames(Math.random, 3, shown);
      openLayer(el("div", { class: "sheet", id: "codenameSheet" }, [
        el("h1", null, "You earned a codename!"), el("div", { class: "mute" }, "Agents past Rookie get a secret name. Pick one:"),
        shown.map(function (n) { return el("button", { class: "focusbtn", on: { click: function () { MA.writePlayer({ userName: n }); closeLayer(); toast("Welcome, Agent " + n + "!"); renderBar(); if (!curCase()) scheduleChiefOffer(); } } }, el("b", null, n)); }),
        el("button", { class: "btn", style: "margin-top:8px", on: { click: roll } }, "Show other names"),
        el("button", { class: "btn", style: "margin-top:8px", on: { click: function () { codenameLater = true; closeLayer(); if (!curCase()) scheduleChiefOffer(); } } }, "Later")
      ]));
    }
    roll();
  }

  // ------------------------------------------------------------------ live loop
  function liveUpdate() {
    if (readingNow()) CE.pauseClock(state, Date.now());
    runTick(false);
    pinTick(); syncPins(); maybeSpotted();
    if (view.pendingCounter && !layerBusy() && !sideShown() && !view.drawer) maybeCounter(view.pendingCounter);
    checkIncoming(false);
    updateGauge();
    document.querySelectorAll("[data-reta]").forEach(function (n) { var a = state.agents[n.getAttribute("data-reta")]; if (a && a.assignment && a.status === "traveling") n.textContent = "EN ROUTE TO " + cityName(a.assignment.toPlaceId).toUpperCase(); });
    var sc = document.querySelector("[data-sceneclock]"); if (sc) { var sp = place(sc.getAttribute("data-sceneclock")); if (sp) sc.textContent = IC.localTime(sp.tz).text; }
    document.querySelectorAll("[data-eta]").forEach(function (n) {
      var a = state.agents[n.getAttribute("data-eta")];
      if (a && a.assignment) n.textContent = "On the way to " + cityName(a.assignment.toPlaceId);
    });
    pushMap();
  }
  // Wave 22: boot splash (markup lives in player-dashboard.html). Never blocks taps; leaves at once under automation, after a short beat for players.
  function hideSplash() {
    var sp = document.getElementById("splash"); if (!sp) return;
    var quick = navigator.webdriver || (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    function gone() { if (sp.parentNode) sp.parentNode.removeChild(sp); }
    if (quick) { gone(); return; }
    setTimeout(function () { sp.classList.add("out"); setTimeout(gone, 450); }, 700);
  }
  // ---- Full-screen intruder warning (Wave 33). Alerts are ALWAYS logged to Comms; this only controls the big warning.
  // It waits behind any other popup (same rule as incoming calls), pauses the clocks like any sheet, and only shows for a fresh alert.
  function intruderOn() { try { return localStorage.getItem("ma_intruder_warning") !== "off"; } catch (e) { return true; } }
  function writeIntruder(v) { try { localStorage.setItem("ma_intruder_warning", v ? "on" : "off"); } catch (e) {} }
  function intruderCheck() {
    var T = window.Tripwire; if (!T || !state || !T.unwarned) return;
    var list = T.unwarned(); if (!list.length) return;
    var now = Date.now(), live = [], old = [];
    list.forEach(function (e) { var t = T.timeOf(e); (now - (t.known ? t.at : (e.seenAt || now)) <= T.FRESH_MS ? live : old).push(e); });
    function keys(a) { return a.map(function (e) { return e.key; }); }
    if (old.length) T.markWarned(keys(old));
    if (!live.length) return;
    if (!intruderOn()) { T.markWarned(keys(live)); return; }                      // switched off: logged, not shown
    if ($("chiefOffer")) { closeLayer(); view.chiefOffered = false; scheduleChiefOffer(); }   // a security warning outranks the Chief's new-case call, which rings again afterwards
    if (popupBusy() || document.querySelector(".intruder-veil")) return;          // single-popup queue: try again next second
    T.markWarned(keys(live));
    var inc = T.rollUp([], live).sort(function (a, b) { return (a.kind === "tamper" ? 0 : 1) - (b.kind === "tamper" ? 0 : 1); })[0]; if (!inc) return;
    var m = T.mailFor(inc), tamper = inc.kind === "tamper";
    sfx("text");
    openLayer(el("div", { class: "sheet intruder-sheet" + (tamper ? " tamper" : ""), id: "intruderSheet", role: "alertdialog", "aria-modal": "true", "aria-label": m.subject }, [
      el("div", { class: "intr-ico", "aria-hidden": "true" }, ico("alert", 64)),
      el("h1", { class: "intr-h" }, tamper ? "Check the HQ gadget" : "Motion in HQ"),
      el("p", { class: "intr-p" }, m.body),
      el("div", { class: "intr-actions" }, [
        el("button", { class: "btn gold", id: "intruderOk", on: { click: closeLayer } }, "Got it"),
        el("button", { class: "btn", id: "intruderComms", on: { click: function () { closeLayer(); openDrawer(); } } }, "Open Comms")])
    ]));
    var v = document.querySelector("#layer .veil"); if (v) { v.classList.add("intruder-veil"); v.insertBefore(el("div", { class: "intr-pulse", "aria-hidden": "true" }), v.firstChild); }   // decorative; pointer-events none in CSS
    var ok = $("intruderOk"); if (ok) ok.focus();
  }
  // Real-room tripwire alerts show in Comms, one HQ email per incident (repeat hits update it).
  function tripwireMail() {
    var T = window.Tripwire; if (!T || !state) return;
    var list = T.unmailed(); if (!list.length) return;
    var now = Date.now();
    T.rollUp(CE.hqIncidents(state), list).forEach(function (inc, i) { CE.upsertHqMail(state, inc, now + i, T.mailFor); });
    save(); T.markMailed(list.map(function (e) { return e.key; }));
    checkIncoming(false); renderBar(); if (view.drawer) renderDrawer(); intruderCheck();
  }
  function boot() {
    if (!CLASSIC) { document.body.classList.add("hq"); if (window.HqShell) window.HqShell.start(); }
    CE.setPartnerLimit(query.get("crew") === "all" ? 0 : 1);     // one field partner (AgentRoster.PARTNER_ID); ?crew=all (dev/tests) brings the whole crew back. Older saves keep their extra agents but they sit out
    initMap();
    state = CE.load(ctx());
    if (CE.retireFlags(state, ctx())) CE.save(state);
    CE.syncRoster(state, ctx());
    if (window.Ambience) { window.Ambience.init(); applyAudioPrefs(); }
    syncCast();
    if (window.speechSynthesis && "onvoiceschanged" in window.speechSynthesis) window.speechSynthesis.addEventListener("voiceschanged", syncCast);
    checkIncoming(true);
    runTick(true); save(); render();
    var sc = CE.scopeOf(state); if (sc && map && map.focusRegion && !CE.activeCases(state).length) map.focusRegion(sc.focus.lat, sc.focus.lon, sc.focus.span);
    startOnboarding();
    window.addEventListener("ma-tripwire", tripwireMail); tripwireMail();
    setInterval(function () { liveUpdate(); maybeOfferCodename(); intruderCheck(); chiefOfferWatch(); voiceSofiaComms(); }, 1000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) runTick(false); });
    window.addEventListener("storage", function (e) { if (e.key === MA.STORAGE_KEY) renderBar(); });
    if (window.VoicePlayer) window.VoicePlayer.onDegraded(function (on) { var r = $("roster"); if (r) r.classList.toggle("comms-degraded", !!on); });
    if (window.VoicePlayer && window.VoicePlayer.onSpeaking) window.VoicePlayer.onSpeaking(function (on) { var w = $("sofiaWin"); if (w) w.classList.toggle("sofia-speaking", !!on); sofiaSubtitle(!!on); });
  window.__desk = { mapFx: function () { return mapFx; }, roster: function () { return (roster && roster.crimeRings) || {}; }, popupBusy: popupBusy, openSide: function (t) { view.tab = t || "board"; view.sideOpen = true; if (view.stage === "scene" || view.stage === "counter") view.stage = "map"; render(); }, closeSide: function () { view.sideOpen = false; render(); }, newCase: newCase, plotEvent: plotEvent, plotQueue: function () { return plotQueue.length; }, startOnboarding: startOnboarding, startCoach: startCoach, coachState: function () { return coach && { idx: coach.idx, snap: coachSnap() }; }, showBrief: showBrief, state: function () { return state; }, ctx: ctx, render: render, map: function () { return map; }, openFactbook: openFactbook, openDrawer: openDrawer, startPlot: startPlot, startPlotAdvanced: startPlotAdvanced, travel: function () { return travel; }, pickDest: pickDest, agentSheet: agentSheet, plotter: function () { return plotter; }, agentCheckin: agentCheckin, setStage: function (s) { setStage(s); renderStage(); renderRoster(); }, selectAgent: selectAgent, maybeCounter: maybeCounter, forceCounter: function (kind) { var c = curCase(), CA = window.CounterAttack; if (!c || !CA) return null; if (c.counter && c.counter.status === "open") { setStage("counter"); return c.counter; } var k = CA.KINDS; var save0 = c.counterLog; c.counterLog = kind ? [{ kind: k.filter(function (x) { return x !== kind; })[0], stopIdx: -9 }] : (c.counterLog || []); var cx = ctx(); cx.counterOdds = 1; var deps = quizDeps(); deps.pool = openPlaces(); var r = CA.roll(c, cx, "orders", deps); if (kind && c.counterLog.length && c.counterLog[0].stopIdx === -9) c.counterLog.shift(); if (r) { save(); view.stage = "counter"; render(); } return r; }, view: function () { return view; } };
  }
  load().then(boot).then(function () { try { if (window.Tripwire && Features.on("security")) window.Tripwire.start(); } catch (e) {} }).then(hideSplash, hideSplash).catch(function (e) {
    hideSplash();
    $("feed").innerHTML = "";
    $("feed").appendChild(el("div", { class: "empty" }, [
      el("h2", null, "Can't open the case files"),
      el("div", { class: "mute" }, "Open this page from the game's web link (not straight from a file) so the data can load. " + (e && e.message ? "(" + e.message + ")" : ""))
    ]));
  });
})();
