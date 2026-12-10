/* Plot Threads & Syndicates builder (Wave 19 slice C). Mounts into #ptSyn and #ptPlots; the Character Generator lives in the third tab.
 * Plots are the declarative JSON from js/plot-engine.js. Everything saves at once to this browser (key midnight_agency_plots_v1) and, when the
 * companion server is running and the GM is logged in, is pushed there too. Dry-run shows the popup at 1024x600 and which plots would fire. */
(function () {
  "use strict";
  var PE = window.PlotEngine, GA = window.GMAccounts, S = window.GMServer, P = window.GMPage, MA = window.MidnightAgencyConfig;
  var synMount = document.getElementById("ptSyn"), plotMount = document.getElementById("ptPlots");
  if (!PE || !synMount || !plotMount) return;
  var rings = [], suspectNames = [], curPlot = null, curSyn = null, msgEl;
  function $(id) { return document.getElementById(id); }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v == null || v === false) return; if (k === "on") Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); }); else if (k === "text") e.textContent = v; else e.setAttribute(k, v === true ? "" : v); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function say(t) { if (msgEl) msgEl.textContent = t; }
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40); }
  function push() { if (S && S.state.online && S.state.authed) { var s = PE.load(); S.call("PUT", "/api/plots", { plots: s.plots, syndicates: s.syndicates }); } }
  function field(label, input, hint) { return h("label", { class: "cg-f", style: "display:block;margin:6px 0" }, [h("span", { text: label, style: "display:block;font-size:12px;opacity:.8" }), input, hint ? h("small", { text: hint, style: "display:block;opacity:.65" }) : null]); }
  function opt(v, t) { return h("option", { value: v, text: t }); }

  // game data for names, rings: fetched when served over http; the builder still works without them
  function loadData() {
    if (!/^https?:$/.test(location.protocol)) return Promise.resolve();
    return Promise.all([fetch("../data/crime-rings.json").then(function (r) { return r.json(); }).catch(function () { return null; }), fetch("../data/suspects.json").then(function (r) { return r.json(); }).catch(function () { return null; })]).then(function (res) {
      var cr = res[0] && res[0].crimeRings || {}; rings = Object.keys(cr).map(function (id) { return { id: id, name: cr[id].name, motto: cr[id].motto || "", specialty: cr[id].specialty || "" }; }); window.__maRings = rings;
      suspectNames = PE.suspectNames(res[1] || {}); (res[1] && res[1].pools ? Object.keys(res[1].pools) : []).forEach(function () {});
      var all = []; try { var sd = res[1] || {}; Object.keys(sd).forEach(function (k) { var v = sd[k]; if (Array.isArray(v)) v.forEach(function (x) { if (x && (x.name || x.displayName)) all.push(x.name || x.displayName); }); }); } catch (e) {} suspectNames = suspectNames.concat(all).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    });
  }
  function allSyndicates() { var out = rings.map(function (r) { return { id: r.id, name: r.name, motto: r.motto, builtIn: true }; }); PE.load().syndicates.forEach(function (x) { var i = out.findIndex(function (y) { return y.id === x.id; }); if (i >= 0) out[i] = Object.assign({}, out[i], x); else out.push(x); }); return out; }
  function allAccounts() { var out = [{ id: "local", name: "This device (local)", class: "random" }]; PE.load().accounts.forEach(function (a) { out.push(a); }); try { var g = window.GMGate && window.GMGate.cachedAccounts ? window.GMGate.cachedAccounts() : []; g.forEach(function (a) { if (!out.some(function (o) { return o.id === a.id; })) out.push(a); }); } catch (e) {} return out; }

  // ================= Syndicates =================
  function renderSyn() {
    synMount.innerHTML = ""; var list = allSyndicates();
    synMount.appendChild(h("div", { class: "hint-note", text: "A syndicate is a gang with a name, a motto, a colour and an emblem. Catching its members climbs the ladder: Operatives (start), Enforcers (2 caught), Lieutenants (4 caught), then the Boss." }));
    var rows = h("div", { id: "synList", role: "list" });
    list.forEach(function (x) {
      rows.appendChild(h("div", { class: "syn-row", role: "listitem", "data-syn": x.id, style: "display:flex;gap:10px;align-items:center;border:1px solid var(--border);border-radius:8px;padding:6px 10px;margin:5px 0" }, [
        h("span", { "aria-hidden": "true", style: "width:14px;height:14px;border-radius:50%;background:" + (x.accent || "#F59E0B") }), h("b", { text: x.name }), h("span", { class: "hint-note", text: (x.builtIn && !PE.load().syndicates.some(function (y) { return y.id === x.id; }) ? "built in" : "yours") + (x.motto ? " · " + x.motto : "") }),
        h("button", { type: "button", class: "sec", "data-act": "edit-syn", text: "Edit", style: "margin-left:auto", on: { click: function () { curSyn = Object.assign({ id: x.id }, PE.load().syndicates.filter(function (y) { return y.id === x.id; })[0] || { name: x.name, motto: x.motto, accent: "#F59E0B", builtIn: true }); renderSynForm(); } } })]));
    });
    synMount.appendChild(rows);
    synMount.appendChild(h("div", { class: "btns" }, [h("button", { type: "button", class: "mint", id: "synNew", text: "+ New syndicate", on: { click: function () { curSyn = { id: "", name: "", motto: "", accent: "#F59E0B", emblem: "", theme: "", crewTraits: [] }; renderSynForm(); } } })]));
    synMount.appendChild(h("div", { id: "synForm" }));
    if (curSyn) renderSynForm();
  }
  function renderSynForm() {
    var box = $("synForm"); if (!box) return; box.innerHTML = ""; var c = curSyn, isNew = !c.id;
    var name = h("input", { type: "text", id: "synName", maxlength: "30", value: c.name || "", placeholder: "e.g. The Midnight Magpies" }), motto = h("input", { type: "text", id: "synMotto", maxlength: "80", value: c.motto || "", placeholder: "A short motto the kids can say" });
    var accent = h("input", { type: "color", id: "synAccent", value: /^#[0-9a-fA-F]{6}$/.test(c.accent || "") ? c.accent : "#F59E0B", "aria-label": "Syndicate colour" }), theme = h("input", { type: "text", id: "synTheme", maxlength: "60", value: c.theme || "", placeholder: "Caper theme, e.g. snatching clocks" });
    var traits = h("input", { type: "text", id: "synTraits", value: (c.crewTraits || []).join(", "), placeholder: "Crew look, e.g. red scarves, round glasses" });
    var picker = window.GMArt ? window.GMArt.picker("emblem", { name: "emblem-" + (c.id || "new"), value: c.emblem, label: "Syndicate emblem", onChange: function (ref) { c.emblem = ref; } }) : null;
    var save = h("button", { type: "button", class: "mint", id: "synSave", text: "Save syndicate", on: { click: function () {
      var nm = name.value.trim(); if (!nm) { say("Give the syndicate a name."); return; }
      var s = PE.load(), id = c.id || slug(nm); if (!/^[a-z0-9][a-z0-9-]{1,39}$/.test(id)) { say("That name makes an odd id. Use letters and numbers."); return; }
      var rec = { id: id, name: nm, motto: motto.value.trim(), accent: accent.value, emblem: c.emblem || "", theme: theme.value.trim(), crewTraits: traits.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 8) };
      var i = s.syndicates.findIndex(function (y) { return y.id === id; }); if (i >= 0) s.syndicates[i] = rec; else s.syndicates.push(rec); PE.save(s); push(); curSyn = null; say("Saved " + nm + "."); renderSyn(); renderPlotForm();
    } } });
    var del = !isNew && PE.load().syndicates.some(function (y) { return y.id === c.id; }) ? h("button", { type: "button", class: "sec", id: "synDelete", text: "Remove my changes", on: { click: function () { if (!window.confirm("Remove " + c.name + "? Plots that use it keep working but lose its colour.")) return; var s = PE.load(); s.syndicates = s.syndicates.filter(function (y) { return y.id !== c.id; }); PE.save(s); push(); curSyn = null; renderSyn(); } } }) : null;
    box.appendChild(h("fieldset", { style: "border:1px solid var(--border);border-radius:8px;margin-top:10px;padding:8px 12px" }, [h("legend", { text: isNew ? "New syndicate" : "Edit " + c.name }), field("Name", name), field("Motto", motto), field("Colour", accent), field("Caper theme", theme), field("Crew look", traits, "Shown to you here; suspects pick from their own traits."), picker, h("div", { class: "btns", style: "margin-top:8px" }, [save, del])]));
  }

  // ================= Plot threads =================
  var EVENTS = [["caseStart", "A new case opens"], ["arrive", "An agent arrives at a stop"], ["clue", "A clue is found"], ["coldTrail", "The trail goes cold"], ["cipher", "A cipher is solved"], ["arrest", "A suspect is arrested"], ["caseClose", "The case closes"]];
  function blankPlot() { return { id: "", title: "", targetAccountId: null, syndicateId: "", plothookArtId: "", enabled: true, once: true, when: { event: "caseStart", gates: {} }, payload: { speaker: "chief", text: "", art: "" } }; }
  function plotList() {
    var box = $("plotList"); if (!box) return; box.innerHTML = ""; var s = PE.load();
    if (!s.plots.length) box.appendChild(h("div", { class: "hint-note", text: "No plot threads yet. Press + New plot." }));
    s.plots.forEach(function (p) {
      box.appendChild(h("div", { class: "plot-row", role: "listitem", "data-plot": p.id, style: "display:flex;gap:8px;align-items:center;border:1px solid var(--border);border-radius:8px;padding:6px 10px;margin:5px 0" }, [
        h("b", { text: p.title || p.id }), h("span", { class: "hint-note", text: (EVENTS.filter(function (e) { return e[0] === p.when.event; })[0] || [0, p.when.event])[1] + " · " + (p.targetAccountId == null || p.targetAccountId === "*" ? "everyone" : p.targetAccountId) + (p.enabled === false ? " · off" : "") }),
        h("button", { type: "button", class: "sec", "data-act": "edit-plot", style: "margin-left:auto", text: "Edit", on: { click: function () { curPlot = JSON.parse(JSON.stringify(p)); curPlot.when = curPlot.when || { event: "caseStart" }; curPlot.when.gates = curPlot.when.gates || {}; curPlot.payload = curPlot.payload || { speaker: "chief", text: "" }; renderPlotForm(); } } })]));
    });
  }
  function renderPlots() {
    plotMount.innerHTML = ""; msgEl = h("div", { class: "hint-note", id: "ptMsg", role: "status", "aria-live": "polite" });
    plotMount.appendChild(h("div", { class: "hint-note", text: "A plot thread is a short story beat that pops up when something happens in a case. Pick WHEN it should show and WHO it is for." }));
    plotMount.appendChild(h("div", { id: "plotList", role: "list" }));
    plotMount.appendChild(h("div", { class: "btns" }, [h("button", { type: "button", class: "mint", id: "plotNew", text: "+ New plot", on: { click: function () { curPlot = blankPlot(); renderPlotForm(); } } })]));
    plotMount.appendChild(h("div", { id: "plotForm" })); plotMount.appendChild(msgEl); plotList(); if (curPlot) renderPlotForm();
  }
  function renderPlotForm() {
    var box = $("plotForm"); if (!box) return; box.innerHTML = ""; if (!curPlot) return; var p = curPlot, w = p.when, g = w.gates = w.gates || {}, pl = p.payload;
    var isEdit = PE.load().plots.some(function (x) { return x.id === p.id; });
    function txt(id, val, set, o) { o = o || {}; var i = h("input", { type: o.type || "text", id: id, value: val == null ? "" : val, placeholder: o.ph || "", maxlength: o.max || "", min: o.min }); i.addEventListener("input", function () { set(i.value); refresh(); }); return i; }
    function sel(id, items, val, set) { var s = h("select", { id: id }, items.map(function (x) { return opt(x[0], x[1]); })); s.value = val == null ? "" : val; s.addEventListener("change", function () { set(s.value); refresh(); }); return s; }
    var targetItems = [["*", "Everyone"], ["random", "Random / test accounts"], ["tailored", "Tailored accounts"]].concat(allAccounts().map(function (a) { return [a.id, a.name + " (" + a.id + ")"]; }));
    var tVal = p.targetAccountId == null ? "*" : p.targetAccountId; if (!targetItems.some(function (x) { return x[0] === tVal; })) targetItems.push([tVal, tVal]);
    var ranks = [["", "Any rank"]].concat((GA ? GA.RANKS : []).map(function (r) { return [r, r]; }));
    var text = h("textarea", { id: "plotText", rows: "3", maxlength: "260", "aria-label": "What is said" }); text.value = pl.text || ""; text.addEventListener("input", function () { pl.text = text.value; refresh(); });
    var stats = h("div", { class: "hint-note", id: "plotStats" }), checks = h("ul", { id: "plotChecks", style: "margin:6px 0;padding-left:18px;font-size:13px" });
    var art = window.GMArt ? window.GMArt.picker("plothook", { name: "plot-" + (p.id || "new"), value: pl.art || p.plothookArtId, label: "Plot art (stolen goods, place, calling card)", onChange: function (ref) { pl.art = ref; p.plothookArtId = ""; refresh(); } }) : null;
    var preview = h("div", { id: "plotPreviewWrap", style: "margin-top:10px" });
    function num(id, key, lbl) { return field(lbl, txt(id, g[key], function (v) { if (v === "") delete g[key]; else g[key] = Number(v); }, { type: "number", min: "0" })); }
    function refresh() {
      var rec = clean(p), v = PE.validate(rec, { forbiddenNames: suspectNames }), words = (pl.text || "").trim().split(/\s+/).filter(Boolean).length;
      stats.textContent = words + " words · about " + Math.max(1, Math.round(words / 2.5)) + " seconds to read aloud";
      checks.innerHTML = ""; v.errors.forEach(function (e) { checks.appendChild(h("li", { text: e, style: "color:#EF4444", "data-level": "error" })); }); v.warnings.forEach(function (e) { checks.appendChild(h("li", { text: e, style: "color:#F59E0B", "data-level": "warn" })); }); if (v.ok && !v.warnings.length) checks.appendChild(h("li", { text: "Looks good for a 7-year-old.", style: "color:#2DD4BF", "data-level": "ok" }));
      var sb = $("plotSave"); if (sb) sb.disabled = !v.ok; drawPreview(preview, rec);
    }
    var save = h("button", { type: "button", class: "mint", id: "plotSave", text: "Save plot", on: { click: function () {
      var rec = clean(p), v = PE.validate(rec, { forbiddenNames: suspectNames }); if (!v.ok) { say("Fix the red items first."); return; }
      var s = PE.load(); PE.upsertPlot(s, rec); PE.save(s); push(); curPlot = rec && JSON.parse(JSON.stringify(rec)); say("Saved " + (rec.title || rec.id) + ". " + (S && S.state.authed ? "Sent to the companion server." : "Saved in this browser.")); plotList(); renderPlotForm();
    } } });
    var dup = isEdit ? h("button", { type: "button", class: "sec", id: "plotDup", text: "Copy", on: { click: function () { curPlot = JSON.parse(JSON.stringify(p)); curPlot.id = (p.id + "-copy").slice(0, 40); curPlot.title = (p.title || p.id) + " (copy)"; renderPlotForm(); } } }) : null;
    var del = isEdit ? h("button", { type: "button", class: "sec", id: "plotDelete", text: "Delete", on: { click: function () { if (!window.confirm("Delete this plot?")) return; var s = PE.load(); PE.removePlot(s, p.id); PE.save(s); push(); curPlot = null; plotList(); renderPlotForm(); say("Deleted."); } } }) : null;
    box.appendChild(h("fieldset", { style: "border:1px solid var(--border);border-radius:8px;margin-top:10px;padding:8px 12px" }, [
      h("legend", { text: isEdit ? "Edit plot" : "New plot" }),
      field("Title (shown to the player)", txt("plotTitle", p.title, function (v) { p.title = v; if (!isEdit && !p.__idTouched) p.id = slug(v); var idb = $("plotId"); if (idb && !isEdit) idb.value = p.id; }, { max: 40, ph: "e.g. The Missing Clock" })),
      field("Id (letters, numbers, dashes)", txt("plotId", p.id, function (v) { p.id = v; p.__idTouched = true; }, { max: 40 })),
      h("div", { class: "cg-grid", style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px" }, [
        field("Who is it for?", sel("plotTarget", targetItems, tVal, function (v) { p.targetAccountId = v === "*" ? null : v; })),
        field("Syndicate (optional)", sel("plotSyn", [["", "Any / none"]].concat(allSyndicates().map(function (x) { return [x.id, x.name]; })), p.syndicateId || "", function (v) { p.syndicateId = v; })),
        field("WHEN: what happens", sel("plotEvent", EVENTS, w.event, function (v) { w.event = v; })),
        field("Speaker", sel("plotSpeaker", [["chief", "The Chief"], ["sofia", "Sofia Reyes"], ["syndicate", "The Syndicate"]], pl.speaker, function (v) { pl.speaker = v; }))]),
      h("details", null, [h("summary", { text: "Only when... (optional)" }), h("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px" }, [
        field("At this city id", txt("whenPlace", w.placeId, function (v) { if (v) w.placeId = v.trim(); else delete w.placeId; }, { ph: "e.g. paris" })),
        field("In this region", txt("whenRegion", w.region, function (v) { if (v) w.region = v.trim(); else delete w.region; }, { ph: "e.g. Europe" })),
        field("Clue kind", sel("whenClue", [["", "Any"], ["travel", "Travel / next stop"], ["trait", "Suspect trait"]], w.clueKind || "", function (v) { if (v) w.clueKind = v; else delete w.clueKind; })),
        field("Suspect's syndicate rank", sel("whenRank", [["", "Any"], ["operative", "Operative"], ["enforcer", "Enforcer"], ["lieutenant", "Lieutenant"], ["boss", "Boss"]], w.syndicateRank || "", function (v) { if (v) w.syndicateRank = v; else delete w.syndicateRank; })),
        field("Player has at least this rank", sel("gateRank", ranks, g.minRank || "", function (v) { if (v) g.minRank = v; else delete g.minRank; })), num("gateStars", "minStars", "Stars at least"), num("gateSolved", "minSolved", "Cases solved at least"), num("gateCities", "minCities", "Cities visited at least"), num("gateArrests", "minArrests", "Arrests at least"), num("gateLab", "minLab", "Lab score at least")])]),
      field("What is said (keep it short and kind)", text), stats, checks, art,
      h("label", { class: "check", style: "display:block;margin:6px 0" }, [h("input", { type: "checkbox", id: "plotOnce", checked: p.once !== false, on: { change: function (e) { p.once = e.target.checked; } } }), " Show once per account (off: once per case)"]),
      h("label", { class: "check", style: "display:block;margin:6px 0" }, [h("input", { type: "checkbox", id: "plotEnabled", checked: p.enabled !== false, on: { change: function (e) { p.enabled = e.target.checked; } } }), " On"]),
      h("div", { class: "btns" }, [save, dup, del]), preview, dryRun(p)]));
    refresh();
  }
  function clean(p) {
    var o = JSON.parse(JSON.stringify(p)); delete o.__idTouched; if (!o.syndicateId) delete o.syndicateId; if (!o.plothookArtId) delete o.plothookArtId; if (!o.title) delete o.title;
    var g = o.when.gates; Object.keys(g || {}).forEach(function (k) { if (g[k] === "" || g[k] == null || (typeof g[k] === "number" && isNaN(g[k]))) delete g[k]; }); if (!Object.keys(g || {}).length) delete o.when.gates;
    if (!o.payload.art) delete o.payload.art; return o;
  }
  // ---- preview: the popup exactly as a 1024x600 tablet shows it, scaled to fit
  function drawPreview(wrap, rec) {
    wrap.innerHTML = ""; var pl = rec.payload || {}, syn = allSyndicates().filter(function (x) { return x.id === rec.syndicateId; })[0], who = pl.speaker === "chief" ? "The Chief" : pl.speaker === "sofia" ? "Sofia Reyes" : "The Syndicate";
    var art = pl.art || (rec.plothookArtId ? "../assets/plothooks/" + rec.plothookArtId + ".webp" : ""), scale = 0.5;
    var frame = h("div", { id: "plotPreview", "aria-label": "Preview at 1024 by 600", style: "width:1024px;height:600px;transform:scale(" + scale + ");transform-origin:0 0;background:#0b1020;position:relative;font-family:system-ui,sans-serif;color:#F4EFE2" }, [
      h("div", { style: "position:absolute;inset:0;background:rgba(0,0,0,.55)" }),
      h("div", { style: "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:520px;max-width:92%;background:rgba(18,25,42,.88);border:2px solid " + ((syn && syn.accent) || "#2DD4BF") + ";border-radius:14px;padding:16px" }, [
        art ? h("img", { src: art, alt: "", style: "display:block;width:100%;max-height:200px;object-fit:cover;border-radius:10px;margin-bottom:8px", on: { error: function (e) { e.target.remove(); } } }) : null,
        h("div", { text: who + (syn ? " · " + syn.name : ""), style: "opacity:.7;font-size:13px" }), rec.title ? h("div", { text: rec.title, style: "font-size:26px;font-weight:800;margin:4px 0" }) : null,
        h("div", { text: pl.text || "(nothing said yet)", style: "font-size:17px;line-height:1.5" }), h("div", { text: "Got it", style: "margin-top:12px;background:#2DD4BF;color:#08121a;border-radius:10px;padding:12px;text-align:center;font-weight:800;min-height:44px;box-sizing:border-box" })])]);
    wrap.appendChild(h("div", { class: "hint-note", text: "Preview at 1024x600 (tablet)" })); wrap.appendChild(h("div", { style: "width:512px;max-width:100%;height:300px;overflow:hidden;border:1px solid var(--border);border-radius:8px" }, frame));
  }
  // ---- dry run: which plots would fire for this account at this moment?
  function dryRun(p) {
    var acct = h("select", { id: "dryAcct", "aria-label": "Pretend account" }, allAccounts().map(function (a) { return opt(a.id, a.name); })), ev = h("select", { id: "dryEvent", "aria-label": "Pretend event" }, EVENTS.map(function (e) { return opt(e[0], e[1]); })), rank = h("select", { id: "dryRank", "aria-label": "Pretend rank" }, (GA ? GA.RANKS : ["Recruit"]).map(function (r) { return opt(r, r); })), stars = h("input", { type: "number", id: "dryStars", value: "0", min: "0", "aria-label": "Pretend stars", style: "width:70px" }), place = h("input", { type: "text", id: "dryPlace", placeholder: "city id", "aria-label": "Pretend city id", style: "width:110px" }), out = h("div", { id: "dryOut", class: "hint-note", role: "status", "aria-live": "polite" });
    function snapFor() { var a = allAccounts().filter(function (x) { return x.id === acct.value; })[0] || {}; return { a: a, st: { profile: { cities: {}, arrests: 0, labScore: 0 }, rings: {} } }; }
    var run = h("button", { type: "button", class: "sec", id: "dryRun", text: "Test: would it show?", on: { click: function () {
      var s = PE.load(); s.fired = {}; s.plots = s.plots.filter(function (x) { return x.id !== p.id; }); var rec = clean(p); s.plots.push(rec);
      var a = snapFor().a, ring = rec.syndicateId || null; s.accounts = s.accounts.filter(function (x) { return x.id !== a.id; }); if (a.id && a.id !== "local") s.accounts.push({ id: a.id, class: a.class });
      var snap = PE.snapshot(snapFor().st, { id: "dry", ringId: ring, suspect: {} }, { accountId: acct.value, rank: rank.value, stars: Number(stars.value) || 0, solved: GA ? 0 : 0 }, { placeId: place.value.trim() || null });
      var fired = PE.evaluate(s, { type: ev.value, data: { placeId: place.value.trim() || undefined } }, snap).map(function (x) { return x.id; });
      out.textContent = fired.indexOf(rec.id) >= 0 ? "Yes: this plot would show for " + (a.name || acct.value) + "." : "No: this plot would stay quiet for " + (a.name || acct.value) + " in that moment.";
    } } });
    var stage = h("button", { type: "button", class: "sec", id: "dryStage", text: "Add to this account's story", on: { click: function () {
      var s = PE.load(); if (!s.plots.some(function (x) { return x.id === p.id; })) { out.textContent = "Save the plot first."; return; } var a = s.accounts.filter(function (x) { return x.id === acct.value; })[0]; if (!a) { out.textContent = "Pick a saved account (make one in Accounts)."; return; }
      a.injectedPlots = a.injectedPlots || []; if (a.injectedPlots.indexOf(p.id) < 0) a.injectedPlots.push(p.id); PE.save(s); out.textContent = "Added to " + a.name + "'s story file."; } } });
    return h("details", { open: "" }, [h("summary", { text: "Test before sending" }), h("div", { style: "display:flex;gap:6px;flex-wrap:wrap;align-items:center" }, [acct, ev, rank, stars, place, run, stage]), out]);
  }

  // ================= tabs =================
  function showTab(name) {
    [].forEach.call(document.querySelectorAll("#plotPanel [data-tab]"), function (b) { b.setAttribute("aria-selected", String(b.getAttribute("data-tab") === name)); b.style.outline = b.getAttribute("data-tab") === name ? "2px solid #2DD4BF" : ""; });
    [["syn", "ptSyn"], ["plots", "ptPlots"], ["crew", "charGenPanel"]].forEach(function (t) { var el = $(t[1]); if (el) el.hidden = t[0] !== name; });
    if (name === "plots") { renderPlots(); } if (name === "syn") renderSyn();
  }
  [].forEach.call(document.querySelectorAll("#plotPanel [data-tab]"), function (b) { b.addEventListener("click", function () { showTab(b.getAttribute("data-tab")); }); });
  loadData().then(function () { renderSyn(); renderPlots(); showTab("syn"); });
  window.PlotBuilder = { dirty: function () { if (!curPlot) return false; var sv = PE.load().plots.filter(function (x) { return x.id === curPlot.id; })[0], t = (curPlot.payload && curPlot.payload.text || "").trim(), ti = curPlot.title || ""; if (!sv) return !!(t || ti); return (sv.payload.text || "").trim() !== t || (sv.title || "") !== ti; }, showTab: showTab, reset: function () { curPlot = null; curSyn = null; synMount.innerHTML = ""; plotMount.innerHTML = ""; }, refresh: function () { renderSyn(); renderPlots(); showTab("syn"); } };
})();
