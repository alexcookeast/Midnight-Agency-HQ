/* Field flow (HQ layout): the location card, Sofia's choices beside her panel, "what next?", and picking where to go.
 * The player works out the next city from the clue and the Factbook; nothing here names or flags the answer.
 * init(api) is called by command-desk.js with the few things this needs from it. */
(function (global) {
  "use strict";
  var api = null, picking = null;

  var ASK = [
    { focus: "locals", only: "suspect", icon: "talk", label: "Have you seen anyone suspicious?" },
    { focus: "transit", only: "trail", icon: "train", label: "Do you know where they were heading?" },
    { focus: "records", only: null, icon: "search", label: "Tell me about this place!" }
  ];

  function init(a) { api = a; }
  function el() { return api.el.apply(null, arguments); }
  function first() { return api.partnerFirst(); }
  function sofia() { var c = api.curCase(), s = api.state(), id = api.CE.partnerIds(s)[0]; return id ? { id: id, a: s.agents[id], c: c } : null; }
  function bubble(id, text) { return el("div", { class: "sf-bubble sc-say", id: id }, text); }

  // What has been said in one city of one case is kept, so closing and reopening never rolls new answers.
  function memo(c, placeId) { c.talk = c.talk || {}; return c.talk[placeId] || (c.talk[placeId] = { asked: {}, hello: null, said: false, last: null }); }
  function canAsk(c, a) { return !!(c && a && a.status !== "traveling" && c.visited && c.visited[a.stationPlaceId] && c.route.indexOf(a.stationPlaceId) >= 0); }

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
      m.hello = chat.indexOf(pl.city) >= 0 ? chat : "I made it to " + pl.city + "! " + (chat || "Let's see what people know.");
    }
    return m.hello;
  }

  function ask(q) {
    var s = sofia(); if (!s || !canAsk(s.c, s.a)) return;
    var c = s.c, pl = api.place(s.a.stationPlaceId), m = memo(c, pl.id), line = m.asked[q.focus];
    if (!line) {
      if (!q.only) line = factLine(pl);
      else {
        var r = api.giveOrders(c.id, s.id, q.focus, q.only); if (!r.ok) { api.toast("Sofia cannot ask that right now."); return; }
        var want = q.only === "trail" ? /^(trail|located)$/ : /^(suspect|located)$/;
        var hit = r.entries.filter(function (e) { return want.test(e.type); })[0];
        line = hit ? api.firstPerson(hit.text, s.id).replace(/^I (report|reports) from [^:]+: /, "").replace(/^I asked around in [^:]+: /, "I asked around: ") : q.only === "trail" ? (c.route.indexOf(pl.id) === api.CE.finalIdx(c) ? "Nobody saw them leave. I think they are still here in " + pl.city + "!" : "I already told you everything I heard about where they went.") : "Nobody else here remembers anything about them.";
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
    var said = ok ? (m.last || helloLine(c, a)) : trav ? "I'm on my way to " + api.cityName(a.assignment.toPlaceId) + ". Hang tight!" : a.status === "idle" && c.route.indexOf(here) < 0 ? "Nobody here has seen anyone like that. Let's think about the clue again." : "Send me somewhere and I'll ask around.";
    var spotted = api.apprehendReady(c);
    sc.appendChild(el("div", { class: "sofia-fly", id: "sceneActions" }, [
      spotted ? api.spottedCard(c, a, first()) : null,
      el("div", { id: "sceneDialog" }, bubble("sofiaSaid", said)),
      ok ? ASK.map(function (q) {
        return el("button", { class: "sc-act sf-choice" + (m.asked[q.focus] ? " asked" : ""), "data-focus": q.focus, on: { click: function () { ask(q); } } }, [el("span", { class: "sc-ico", "aria-hidden": "true" }, api.ico(q.icon, 20)), el("span", null, q.label)]);
      }) : el("button", { class: "btn pink sf-choice", id: "scenePlot", disabled: !!trav, on: { click: function () { choose(); } } }, trav ? "On the way…" : "Let's travel somewhere new")
    ]));
    if (ok && !m.said) { m.said = true; api.save(); api.speak(a.id, said); }
  }

  // ---- "what next?" beside her panel while the map is showing
  function nextState() {
    var s = sofia(); if (!api || !s || !s.c || s.c.status === "solved" || !api.idleOnMap()) return null;
    var c = s.c, a = s.a; if (a.status === "traveling") return null;
    var here = api.place(a.stationPlaceId), m = c.talk && c.talk[a.stationPlaceId];
    if (c.progress < 0 && !canAsk(c, a)) return { say: "The crime scene is " + api.cityName(c.route[0]) + ". Let's go and look!", here: null, start: true };
    var wrong = c.progress >= 0 && c.route.indexOf(a.stationPlaceId) < 0;
    return { say: m && m.note ? m.note : wrong ? "Nobody in " + here.city + " has seen anyone like that. Let's think about the clue again." : "What should we do next?", here: canAsk(c, a) ? here : null };
  }
  function next() {
    var box = document.getElementById("sofiaNext"), n = api && nextState();
    if (!n) { if (box) box.remove(); return; }
    var sig = n.say + "|" + (n.here ? n.here.id : "") + "|" + !!n.start;
    if (box && box.getAttribute("data-sig") === sig) return;
    if (box) box.remove();
    var btn = function (id, label, fn, cls) { return el("button", { class: "sf-choice" + (cls || ""), id: id, on: { click: function () { api.sfx("click"); fn(); } } }, label); };
    document.body.appendChild(el("div", { class: "sofia-fly", id: "sofiaNext", "data-sig": sig }, [
      bubble("sofiaNextSay", n.say),
      n.here ? btn("nextLook", "Ask around in " + n.here.city, api.openScene) : null,
      btn("nextTravel", n.start ? "Go to the crime scene" : "Let's travel somewhere new", choose),
      n.start ? null : btn("nextWarrant", "Call HQ for a warrant", warrant),
      n.start ? null : btn("nextTip", "Call the tip line", tip)
    ]));
  }
  function note(text) { var s = sofia(), c = s.c, m = memo(c, s.a.stationPlaceId); m.note = text; api.save(); api.speak(s.id, text); next(); }

  function warrant() {
    var c = api.curCase(), w = api.warrantSteps(c);
    if (c.warrant) { note("HQ already sent us a warrant for " + c.warrant.name + "."); return; }
    if (!w.pinned) { note("HQ will laugh at us! We don't know what the suspect looks like yet. Let's ask some people."); return; }
    if (w.matches !== 1) { note("Hmm, " + w.matches + " people still fit our notes. One more clue would help."); return; }
    api.openDossier("suspect");
  }
  // One tip per stop: it crosses one wrong city off the list, never the right one.
  function tip() {
    var c = api.curCase(), cand = c.progress >= 0 ? api.CE.currentCandidates(c) : null;
    if (!cand || !c.stops[c.lead] || !c.stops[c.lead].delivered) { note("The tip line needs something to go on. Ask where they were heading first."); return; }
    c.tips = c.tips || {};
    var wrong = cand.candidateIds.filter(function (id) { return id !== c.route[c.lead] && !c.ruledOut[id]; });
    if (c.tips[c.lead]) { note("The tip line already told us: not " + c.tips[c.lead] + "."); return; }
    if (!wrong.length) { note("The tip line has nothing new."); return; }
    var id = wrong[0]; c.ruledOut[id] = true; c.tips[c.lead] = api.cityName(id);
    note("A caller says the suspect did not go to " + api.cityName(id) + ". One less to worry about!");
  }

  // ---- pick where to go
  function choose() {
    var s = sofia(); if (!s) return;
    var c = s.c, a = s.a;
    if (a.status === "traveling") { api.toast("Sofia is already on the way."); return; }
    if (c.progress < 0) { api.startPlot(a.id, c.route[0]); return; }
    var cand = api.CE.currentCandidates(c), stop = c.stops[c.lead];
    if (!cand || !stop || !stop.delivered) { note("I don't know where they went yet. Let's ask around first."); return; }
    var ids = cand.candidateIds.filter(function (id) { return !c.ruledOut[id] && id !== a.stationPlaceId; });
    var clue = "Someone who met the suspect says they " + stop.parts.map(function (p) { return p.text; }).join(" and ") + ".";
    var say = "Here is what we know. " + clue + " Where do you think they went? Tap the i button to check the Factbook.";
    var flag = stop.parts.filter(function (p) { return p.flagSrc; })[0];
    var cards = ids.map(function (id) {
      var pl = api.place(id), pic = el("div", { class: "sf-pic" });
      if (global.ImageAssets) global.ImageAssets.mountCity(pic, pl, { isDay: true });
      return el("div", { class: "sf-dest", "data-dest": id }, [
        pic,
        el("div", { class: "sf-dname" }, [el("span", null, [el("b", null, pl.city), el("small", null, pl.country)]),
          el("button", { class: "sf-i", "aria-label": "About " + pl.country, on: { click: function () { api.openFactbook(pl.iso2, choose); } } }, "i")]),
        el("button", { class: "btn pink sf-go", on: { click: function () { api.closeLayer(); api.startPlot(a.id, id); } } }, "Go here")
      ]);
    });
    api.openLayer(el("div", { class: "sheet sf-pick", id: "destPanel", role: "dialog", "aria-label": "Where did they go?" }, [
      el("div", { class: "sf-pickhead" }, [el("div", null, [el("h1", null, "Where did they go?"), el("div", { class: "sf-clue", id: "destClue" }, clue), flag ? el("img", { class: "sf-flag", src: flag.flagSrc, alt: "Flag on the ticket" }) : null]),
        el("button", { class: "btn", id: "destBack", on: { click: api.closeLayer } }, "Not yet")]),
      el("div", { class: "sf-grid" }, cards)
    ]));
    if (picking !== c.id + c.lead) { picking = c.id + c.lead; api.speak(a.id, say); }
  }

  global.FieldFlow = { init: init, scene: scene, next: next, choose: choose };
})(typeof window !== "undefined" ? window : globalThis);
