/* Field flow (HQ layout): the location card, Sofia's choices beside her panel, "what next?", and picking where to go.
 * The player works out the next city from the clue and the Factbook; nothing here names or flags the answer.
 * init(api) is called by command-desk.js with the few things this needs from it. */
(function (global) {
  "use strict";
  var api = null, picking = null;

  function wording(key, vars) { return global.Dialogue.line(key, vars); }
  var ASK = [
    { focus: "locals", only: "suspect", icon: "talk", label: "btnAskSuspect" },
    { focus: "transit", only: "trail", icon: "train", label: "btnAskTrail" },
    { focus: "records", only: null, icon: "search", label: "btnAskPlace" }
  ];

  function init(a) { api = a; }
  function el() { return api.el.apply(null, arguments); }
  function first() { return api.partnerFirst(); }
  function sofia() { var c = api.curCase(), s = api.state(), id = api.CE.partnerIds(s)[0]; return id ? { id: id, a: s.agents[id], c: c } : null; }
  // What she says appears as a subtitle along the bottom; panels hold only things to look at and choices to make.
  function subtitle(id, text) { return el("div", { class: "sf-sub sc-say", id: id, role: "status", "aria-live": "polite" }, text); }
  function choice(id, icon, label, fn, more) {
    var attrs = { class: "sf-choice" + (more && more.cls || ""), on: { click: fn } };
    if (id) attrs.id = id; if (more && more.focus) attrs["data-focus"] = more.focus; if (more && more.off) attrs.disabled = true;
    return el("button", attrs, [el("span", { class: "sc-ico", "aria-hidden": "true" }, icon ? api.ico(icon, 20) : null), el("span", { class: "sf-label" }, label), el("span", { class: "sf-arrow", "aria-hidden": "true" }, "\u203a")]);
  }
  function money(code, name) {
    var sym = ""; try { sym = new Intl.NumberFormat("en", { style: "currency", currency: code, currencyDisplay: "narrowSymbol" }).formatToParts(1).filter(function (x) { return x.type === "currency"; })[0].value; } catch (e) {}
    return { kind: "Money they swapped", big: sym || code, name: String(name || "").replace(/ \(.*\)$/, "") };
  }
  function globe() {
    var box = el("span", { class: "sf-badge", "aria-hidden": "true" });
    box.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><ellipse cx="12" cy="12" rx="3.6" ry="8.5"/><path d="M3.5 12h17M5 7.6h14M5 16.4h14"/></svg>';
    return box;
  }
  // A flag clue or a country-code clue is printed on the stub of a ticket from the city where it was found.
  // A code ticket also carries its sorting clue (money, language, coast or driving side).
  function axes(parts) {
    var out = [];
    (parts || []).forEach(function (p) {
      if (p.key === "currency") { var f = api.countries(), hit = Object.keys(f).map(function (k) { return f[k]; }).filter(function (c) { return c.currencyCode === p.value; })[0]; var m = money(p.value, hit && hit.currency); out.push({ label: "Money", value: m.name || p.value }); }
      else if (p.key === "language") out.push({ label: "Language", value: p.value });
      else if (p.key === "geography") out.push({ label: "Coast", value: p.value === "island" ? "Island" : p.value === "landlocked" ? "No sea" : "Sea coast" });
      else if (p.key === "drive") out.push({ label: "Drive on", value: p.value });
    });
    return out;
  }
  function ticket(c, idx, parts) {
    var from = api.place(c.route[idx - 1]);
    var flag = parts.filter(function (p) { return p.flagSrc; })[0], code = parts.filter(function (p) { return p.key === "code"; })[0];
    if (!global.TicketStub || !from || !(flag || code)) return null;
    return global.TicketStub.render({ stubMode: flag ? "fragment" : "code", seed: c.id + ":" + idx, origin: from, flagSrc: flag && flag.flagSrc,
      code: code && code.value, extras: code ? axes(parts) : [], vehicle: global.TicketStub.vehicleFor(from.id, c.route[idx]) });
  }
  // Returns { ticket, panel }: the wide ticket has its own place; small things stay in the narrow Evidence column.
  // The thing itself, on its own card: a ticket, a banknote, a phrasebook... The sentence about it is spoken, not printed here.
  function evidence(parts, c, idx) {
    // only things you could hold up and look at; anything merely overheard, Sofia just tells us
    var stub = ticket(c, idx, parts || []), onStub = stub && stub.querySelector(".tk-extras");
    var tiles = (parts || []).filter(function (p) { return p.flagSrc || /^(currency|language|geography|code|drive)$/.test(p.key); }).map(function (p) {
      var f = api.countries(), x = null;
      if (stub && (p.flagSrc || p.key === "code" || onStub)) return null;   // already printed on the ticket
      if (p.flagSrc) x = { kind: "Ticket stub", img: p.flagSrc };
      else if (p.key === "code") x = { kind: "Torn ticket", big: p.value + "?", name: "Country code" };
      else if (p.key === "drive") x = { kind: "Their map", big: p.value === "left" ? "\u2190" : "\u2192", name: "Drive on the " + p.value };
      else if (p.key === "currency") { var hit = Object.keys(f).map(function (k) { return f[k]; }).filter(function (c) { return c.currencyCode === p.value; })[0]; x = money(p.value, hit && hit.currency); }
      else if (p.key === "language") x = { kind: "Phrasebook", big: "Aa", name: p.value };
      else if (p.key === "geography") x = { kind: "In their bag", big: "\u2708", name: p.value === "island" ? "Island ferry pass" : p.value === "landlocked" ? "No beach gear" : "Coast ferry pass" };
      else x = { kind: "Clue", big: "?", name: "" };
      return el("div", { class: "sf-item" }, [el("small", null, x.kind), x.img ? el("img", { class: "sf-flag", src: x.img, alt: "Flag on the ticket stub" }) : el("b", null, x.big), x.name ? el("span", null, x.name) : null]);
    });
    tiles = tiles.filter(Boolean);
    return {
      ticket: stub ? el("div", { class: "sf-ticket", id: "ticketEvidence" }, [stub]) : null,
      panel: tiles.length ? el("div", { class: "sf-evidence", id: "evidencePanel" }, [el("div", { class: "sf-evhead" }, "Evidence"), el("div", { class: "sf-items" }, tiles)]) : null
    };
  }

  // What has been said in one city of one case is kept, so closing and reopening never rolls new answers.
  function memo(c, placeId) { c.talk = c.talk || {}; return c.talk[placeId] || (c.talk[placeId] = { asked: {}, hello: null, said: false, last: null }); }
  function canAsk(c, a) { var here = a && a.status === "onScene" && a.assignment && c && a.assignment.caseId === c.id; return !!(c && a && a.status !== "traveling" && c.route.indexOf(a.stationPlaceId) >= 0 && (here || (c.visited && c.visited[a.stationPlaceId]))); }

  function factLine(pl) {
    var f = api.countries()[pl.iso2] || {}, bits = [];
    var marks = (f.landmarks || []).map(function (x) { return x.name; }).slice(0, 2);
    var the = /^(United |Netherlands|Philippines|Bahamas|Dominican|Czech)/.test(pl.country) ? "The " : "";
    if (marks.length) bits.push(the + pl.country + " is famous for " + marks.join(" and ") + ".");
    if (f.currency) bits.push("People pay with the " + f.currency.replace(/ \(.*\)$/, "") + ".");
    if (f.languages && f.languages.length) bits.push("You will hear " + f.languages.slice(0, 2).join(" and ") + ".");
    return bits.join(" ") || "I love it here, but I could not find much about it yet.";
  }

  function helloLine(c, a) {
    var pl = api.place(a.stationPlaceId), m = memo(c, pl.id);
    if (!m.hello) {
      var b = api.view.banter && api.view.banter[a.id];
      var chat = b && b.placeId === pl.id ? b.text : "";
      m.hello = chat.indexOf(pl.city) >= 0 ? chat : wording("sofiaArrive", { city: pl.city, chat: chat || wording("sofiaNoChat") });
    }
    return m.hello;
  }

  // what a witness said, in the Script Editor's wording
  function report(c, s, e, pl) {
    var say = e.say || {};
    if (e.type === "trail" && c.stops[e.stopIdx]) return wording("sofiaReportTrail", { clue: c.stops[e.stopIdx].parts.map(function (p) { return p.text; }).join(" and ") });
    if (e.type === "suspect" && say.detail) return wording("sofiaReportSuspect", { detail: say.detail, source: say.prov || "" });
    if (e.type === "located") return wording("sofiaReportLocated", { city: pl.city });
    return api.firstPerson(e.text, s.id);
  }

  function ask(q) {
    var s = sofia(); if (!s || !canAsk(s.c, s.a)) return;
    var c = s.c, pl = api.place(s.a.stationPlaceId), m = memo(c, pl.id), line = m.asked[q.focus];
    var facts = !q.only && global.CityTrivia ? global.CityTrivia.get(pl.id) : [];
    if (facts.length) {   // trivia moves on to the next fact each time; what witnesses said stays the same
      line = facts[(m.fact || 0) % facts.length]; m.fact = (m.fact || 0) + 1; m.asked[q.focus] = line;
    } else if (!line) {
      if (!q.only) line = factLine(pl);
      else {
        var r = api.giveOrders(c.id, s.id, q.focus, q.only); if (!r.ok) { api.toast("Sofia cannot ask that right now."); return; }
        var want = q.only === "trail" ? /^(trail|located)$/ : /^(suspect|located)$/;
        var hit = r.entries.filter(function (e) { return want.test(e.type); })[0];
        line = hit ? report(c, s, hit, pl) : q.only === "trail" ? (c.route.indexOf(pl.id) === api.CE.finalIdx(c) ? wording("sofiaStillHere", { city: pl.city }) : wording("sofiaAlreadyToldTrail")) : wording("sofiaAlreadyTold");
      }
      m.asked[q.focus] = line;
    }
    m.last = line; api.save(); api.speak(s.id, line); api.render();
  }

  // ---- the location card plus Sofia's choices (drawn into #scene)
  function scene(sc) {
    var c = api.curCase(), s = sofia(); if (!s) { sc.innerHTML = ""; return; }
    var a = s.a, trav = a.status === "traveling" && a.assignment, here = trav ? a.assignment.fromPlaceId : a.stationPlaceId, pl = api.place(here); if (!pl) return;
    var t = api.localTime(pl.tz), ok = canAsk(c, a), m = ok ? memo(c, pl.id) : null;
    var wx = el("span", { id: "sceneWx" }, ""); api.wxFor(pl).then(function (txt) { wx.textContent = txt; });
    sc.innerHTML = "";
    sc.appendChild(el("div", { class: "sf-card" }, [
      el("div", { class: "sf-photo sc-hero" }, [
        api.sceneHero(pl, t.isDay),
        el("div", { class: "sf-info" }, [el("b", { "data-sceneclock": pl.id }, t.text), el("span", null, t.isDay ? "Daytime" : "Night time"), wx])
      ]),
      el("div", { class: "sf-title" }, [
        el("div", null, [el("div", { class: "sc-city", id: "sceneCity" }, pl.city), el("div", { class: "sc-sub" }, pl.country)]),
        el("button", { class: "btn", id: "sceneFactbook", on: { click: function () { api.openFactbook(pl.iso2); } } }, "About " + pl.country),
        el("button", { class: "btn", id: "sceneClose", "aria-label": "Close location", on: { click: api.closeScene } }, "Close")
      ])
    ]));
    var said = ok ? (m.last || helloLine(c, a)) : trav ? wording("sofiaOnWay", { city: api.cityName(a.assignment.toPlaceId) }) : a.status === "idle" && c.route.indexOf(here) < 0 ? wording("sofiaNobodyHere") : wording("sofiaSendMe");
    var spotted = api.apprehendReady(c), idx = ok ? c.route.indexOf(pl.id) : -1, lead = ok && m.asked.transit && c.stops[idx + 1] && c.stops[idx + 1].delivered ? c.stops[idx + 1] : null;
    var proof = lead ? evidence(lead.parts, c, idx + 1) : {}; if (proof.panel) sc.appendChild(proof.panel); if (proof.ticket) sc.appendChild(proof.ticket);
    sc.appendChild(el("div", { class: "sofia-fly", id: "sceneActions" }, [
      spotted ? api.spottedCard(c, a, first()) : null,
      el("div", { class: "sf-menu" }, ok ? ASK.map(function (q) {
        return choice(null, q.icon, wording(!q.only && m.asked[q.focus] ? "btnAskMore" : q.label), function () { ask(q); }, { cls: " sc-act" + (m.asked[q.focus] ? " asked" : ""), focus: q.focus });
      }) : [choice("scenePlot", "train", wording(trav ? "btnOnWay" : "btnTravel"), function () { choose(); }, { off: !!trav })])
    ]));
    sc.querySelector("#sceneActions").appendChild(el("div", { id: "sceneDialog" }, subtitle("sofiaSaid", said)));
    if (ok && !m.said) { m.said = true; api.save(); api.speak(a.id, said); }
  }

  // ---- "what next?" beside her panel while the map is showing
  function nextState() {
    var s = sofia(); if (!api || !s || !s.c || s.c.status === "solved" || !api.idleOnMap()) return null;
    var c = s.c, a = s.a; if (a.status === "traveling") return null;
    var here = api.place(a.stationPlaceId), m = c.talk && c.talk[a.stationPlaceId];
    if (c.progress < 0 && !canAsk(c, a)) return { say: wording("sofiaCrimeScene", { city: api.cityName(c.route[0]) }), here: null, start: true };
    var wrong = c.progress >= 0 && c.route.indexOf(a.stationPlaceId) < 0;
    return { say: m && m.note ? m.note : wrong ? wording("sofiaWrongCity", { city: here.city }) : wording("sofiaWhatNext"), here: canAsk(c, a) ? here : null };
  }
  function next() {
    var box = document.getElementById("sofiaNext"), n = api && nextState();
    if (!n) { if (box) box.remove(); return; }
    var sig = n.say + "|" + (n.here ? n.here.id : "") + "|" + !!n.start;
    if (box && box.getAttribute("data-sig") === sig) return;
    if (box) box.remove();
    var btn = function (id, icon, label, fn) { return choice(id, icon, label, function () { api.sfx("click"); fn(); }); };
    document.body.appendChild(el("div", { id: "sofiaNext", "data-sig": sig }, [
      el("div", { class: "sofia-fly" }, el("div", { class: "sf-menu" }, [
        n.here ? btn("nextLook", "talk", wording("btnAskAround", { city: n.here.city }), api.openScene) : null,
        btn("nextTravel", "train", wording(n.start ? "btnCrimeScene" : "btnTravel"), choose),
        n.start ? null : btn("nextWarrant", "folder", wording("btnWarrant"), warrant),
        n.start ? null : btn("nextTip", "radio", wording("btnTip"), tip)
      ]), subtitle("sofiaNextSay", n.say))
    ]));
  }
  function note(text) { var s = sofia(), c = s.c, m = memo(c, s.a.stationPlaceId); m.note = text; api.save(); api.speak(s.id, text); next(); }

  function warrant() {
    var c = api.curCase(), w = api.warrantSteps(c);
    if (c.warrant) { note(wording("sofiaHaveWarrant", { suspect: c.warrant.name })); return; }
    if (!w.pinned) { note(wording("sofiaNeedLooks")); return; }
    if (w.matches !== 1) { note(wording("sofiaTooMany", { count: w.matches })); return; }
    api.openDossier("suspect");
  }
  // One tip per stop: it crosses one wrong city off the list, never the right one.
  function tip() {
    var c = api.curCase(), cand = c.progress >= 0 ? api.CE.currentCandidates(c) : null;
    if (!cand || !c.stops[c.lead] || !c.stops[c.lead].delivered) { note(wording("sofiaTipNeedsClue")); return; }
    c.tips = c.tips || {};
    var wrong = cand.candidateIds.filter(function (id) { return id !== c.route[c.lead] && !c.ruledOut[id]; });
    if (c.tips[c.lead]) { note(wording("sofiaTipRepeat", { city: c.tips[c.lead] })); return; }
    if (!wrong.length) { note(wording("sofiaTipNothing")); return; }
    var id = wrong[0]; c.ruledOut[id] = true; c.tips[c.lead] = api.cityName(id);
    note(wording("sofiaTipNew", { city: api.cityName(id) }));
  }

  // ---- her walkthrough along the foot of the picker (js/sofia-walkthrough.js decides the lines)
  function coachStrip(c, a, stop, say) {
    var W = global.SofiaWalkthrough, text = el("span", { class: "sf-coach-text" }), buttons = el("span", { class: "sf-coach-btns" });
    var node = el("div", { class: "sf-sub sc-say sf-coach", id: "destClue" }, [el("span", { role: "status", "aria-live": "polite" }, text), buttons]);
    var deps = { place: api.place, facts: function (p) { return api.countries()[p.iso2] || null; }, line: wording };
    var cash = (stop.parts || []).filter(function (p) { return p.key === "currency"; })[0];
    var hit = cash && Object.keys(api.countries()).map(function (k) { return api.countries()[k]; }).filter(function (f) { return f.currencyCode === cash.value; })[0];
    var list = W ? W.steps(stop, deps, { money: hit && money(cash.value, hit.currency).name }) : [];
    var torn = (stop.parts || []).some(function (p) { return p.key === "code"; });
    var cold = W && W.isCold(c) ? wording("coachCold") : "";
    function button(id, label, fn) { return el("button", { class: "btn sf-coach-btn", id: id, on: { click: function () { api.sfx("click"); fn(); } } }, label); }
    function tell(line) { text.textContent = line; api.speak(a.id, line); }
    function show(i, speak) {
      var s = list[i];
      W.go(c, c.lead, i); api.save();
      text.textContent = (i === 0 && cold ? cold + " " : "") + s.text;
      buttons.innerHTML = "";
      if (s.factbook) buttons.appendChild(button("coachBook", "Factbook", function () { W.go(c, c.lead, i + 1); api.save(); api.openFactbook(null, choose); }));
      if (i < list.length - 1) buttons.appendChild(button("coachNext", "Next", function () { show(i + 1, true); }));
      else if (list.length > 1) buttons.appendChild(button("coachAgain", "Start over", function () { show(0, true); }));
      if (speak) api.speak(a.id, s.text);
    }
    if (torn && list.length) show(W.index(c, c.lead, list.length), picking === c.id + c.lead);
    else {   // flag and witness clues keep her usual recap; a flag ticket offers one extra pointer
      text.textContent = (cold ? cold + " " : "") + say;
      if (list.length) buttons.appendChild(button("coachAsk", "Ask Sofia", function () { tell(list[0].text); buttons.innerHTML = ""; }));
    }
    return { node: node, tell: tell, first: text.textContent };
  }

  // ---- pick where to go
  function choose() {
    var s = sofia(); if (!s) return;
    var c = s.c, a = s.a;
    if (a.status === "traveling") { api.toast("Sofia is already on the way."); return; }
    if (c.progress < 0) { api.startPlot(a.id, c.route[0]); return; }
    var cand = api.CE.currentCandidates(c), stop = c.stops[c.lead];
    if (!cand || !stop || !stop.delivered) { note(wording("sofiaNotSure")); return; }
    var ids = cand.candidateIds.filter(function (id) { return !c.ruledOut[id] && id !== a.stationPlaceId; });
    var clue = stop.parts.map(function (p) { return p.text; }).join(" and ");
    var say = wording("sofiaPick", { clue: clue });
    var coach = coachStrip(c, a, stop, say);
    var cards = ids.map(function (id) {
      var pl = api.place(id), pic = el("div", { class: "sf-pic" });
      if (global.ImageAssets) global.ImageAssets.mountCity(pic, pl, { isDay: true });
      // the whole picture is the "go here" button; the round Factbook badge sits on top of it as its own button
      return el("div", { class: "sf-dest", "data-dest": id }, [
        el("button", { class: "sf-go", "aria-label": "Go to " + pl.city + ", " + pl.country, on: { click: function () {
          api.sfx("click");
          if (global.SofiaWalkthrough && global.SofiaWalkthrough.isDistractor(c, id)) { coach.tell(wording("coachNoLead", { city: pl.city })); return; }   // she stays put
          api.closeLayer(); api.startPlot(a.id, id);
        } } }, [
          pic, el("span", { class: "sf-dname" }, [el("b", null, pl.city), el("small", null, pl.country)])
        ]),
        el("button", { class: "sf-i", title: "World Factbook", "aria-label": "World Factbook: " + pl.country, on: { click: function () { api.sfx("click"); api.openFactbook(pl.iso2, choose); } } }, globe())
      ]);
    });
    var proof = evidence(stop.parts, c, c.lead);
    api.openLayer(el("div", { class: "sf-picker", id: "destPanel", role: "dialog", "aria-label": "Where did they go?" }, [
      proof.panel,
      el("div", { class: "sheet sf-pick" }, [
        el("div", { class: "sf-pickhead" }, [el("h1", null, "Where did they go?"), el("button", { class: "btn", id: "destBack", on: { click: api.closeLayer } }, "Not yet")]),
        proof.ticket,
        el("div", { class: "sf-grid" }, cards)
      ]),
      coach.node
    ]));
    if (picking !== c.id + c.lead) { picking = c.id + c.lead; api.speak(a.id, coach.first); }
  }

  global.FieldFlow = { init: init, scene: scene, next: next, choose: choose };
})(typeof window !== "undefined" ? window : globalThis);
