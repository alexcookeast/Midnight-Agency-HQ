/* Plot Engine (Wave 19 slice A). Declarative plot threads and syndicate arcs.
 *
 * A plot is plain JSON, so Node can test it and the GM Suite can show it:
 *   { id, title, targetAccountId, syndicateId, plothookArtId,
 *     when:    { event, placeId?, region?, country?, clueKind?, ringId?, syndicateRank?,
 *                gates?: { minRank?, minStars?, minSolved?, minCities?, minArrests?, minLab?, maxRank? } },
 *     payload: { speaker: "chief"|"sofia"|"syndicate", title?, text, art? }, once?: true }
 *
 * `event` is one of: caseStart | arrive | clue | coldTrail | cipher | arrest | caseClose.
 * `targetAccountId`: null or "*" = everyone, "random" = every random/test account, otherwise one account id.
 * Everything here is pure; the desk builds a snapshot and shows the popups (single-popup queue, clocks paused).
 * Store: localStorage "midnight_agency_plots_v1" = { plots:[], syndicates:[], accounts:[], fired:{ [accountId]:{ [plotId]:ts } } }.
 */
(function (global) {
  "use strict";
  var KEY = "midnight_agency_plots_v1";
  var EVENTS = ["caseStart", "arrive", "clue", "coldTrail", "cipher", "arrest", "caseClose"];
  var SPEAKERS = ["chief", "sofia", "syndicate"];
  // syndicate ladder, lowest first. captures = member arrests needed before this title is "earned"; the Boss is the ring leader case.
  var LADDER = [
    { id: "operative", title: "Operative", captures: 0 },
    { id: "enforcer", title: "Enforcer", captures: 2 },
    { id: "lieutenant", title: "Lieutenant", captures: 4 },
    { id: "boss", title: "Boss", captures: Infinity }
  ];
  var JARGON = /\b(ui|hud|popup|menu|button|click|tap the|filter|eliminator|json|api|xp|rng|debug)\b/i;

  function store(ls) { return ls || global.localStorage; }
  function blank() { return { plots: [], syndicates: [], accounts: [], fired: {} }; }
  function load(ls) {
    try { var o = JSON.parse(store(ls).getItem(KEY) || "null"); if (o && typeof o === "object") return Object.assign(blank(), o, { plots: Array.isArray(o.plots) ? o.plots : [], syndicates: Array.isArray(o.syndicates) ? o.syndicates : [], accounts: Array.isArray(o.accounts) ? o.accounts : [], fired: o.fired && typeof o.fired === "object" ? o.fired : {} }); } catch (e) {}
    return blank();
  }
  function save(s, ls) { try { store(ls).setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } }

  // ---- accounts: "random" (sandbox/test) vs "tailored" (a named, pinned player such as a niece). The device's own account id lives in the player config.
  function accountClass(s, id) {
    var a = (s.accounts || []).filter(function (x) { return x.id === id; })[0];
    return a ? a.class : "random";
  }
  function targets(plot, accountId, cls) {
    var t = plot.targetAccountId;
    if (t == null || t === "" || t === "*") return true;
    if (t === "random") return cls === "random";
    if (t === "tailored") return cls === "tailored";
    return t === accountId;
  }

  // ---- syndicates: built-in rings come from crime-rings.json; the GM can add more. Ladder progress comes from the game state.
  function syndicates(s, roster) {
    var out = {}, rings = (roster && roster.crimeRings) || {};
    Object.keys(rings).forEach(function (id) { var r = rings[id]; out[id] = { id: id, name: r.name, motto: r.motto || "", accent: r.accent || "#F59E0B", emblem: r.emblem || "", builtIn: true }; });
    (s.syndicates || []).forEach(function (x) { if (x && x.id) out[x.id] = Object.assign({ motto: "", accent: "#F59E0B", emblem: "" }, out[x.id] || {}, x); });
    return out;
  }
  // { tier, title, captured, toNext, bossExposed, bossCaught }
  function ladder(state, ringId) {
    var r = (state && state.rings && state.rings[ringId]) || {}, n = (r.capturedMemberIds || []).length, tier = 0;
    for (var i = 0; i < LADDER.length - 1; i++) if (n >= LADDER[i].captures) tier = i;
    if (n >= LADDER[LADDER.length - 2].captures && r.leaderExposed) tier = LADDER.length - 1;
    if (r.leadersCaught > 0) tier = LADDER.length - 1;
    var nxt = LADDER[Math.min(tier + 1, LADDER.length - 1)];
    return { tier: tier, id: LADDER[tier].id, title: LADDER[tier].title, captured: n, toNext: tier >= LADDER.length - 1 ? 0 : Math.max(0, (nxt.captures === Infinity ? LADDER[tier].captures : nxt.captures) - n), bossExposed: !!r.leaderExposed, bossCaught: (r.leadersCaught || 0) > 0 };
  }
  function rankOfSuspect(suspect) { var t = String(suspect && (suspect.rankTitle || suspect.rank) || "").toLowerCase(); var hit = LADDER.filter(function (l) { return t.indexOf(l.id) >= 0; })[0]; return hit ? hit.id : (suspect && suspect.isLeader ? "boss" : "operative"); }

  // ---- snapshot of the game for evaluation. Only plain values, so tests can build one by hand.
  function snapshot(state, c, player, extra) {
    player = player || {}; var prof = (state && state.profile) || {}, MA = global.MidnightAgencyConfig, lvl = MA && MA.rankLevel ? MA.rankLevel(player.rank) : 1;
    var snap = {
      accountId: player.accountId || "local", rank: player.rank || "Recruit", rankLevel: lvl, stars: Number(player.stars) || 0, solved: Number(player.solved) || 0,
      cities: Object.keys(prof.cities || {}).length, arrests: prof.arrests || (state && state.stats && state.stats.solved) || 0, labScore: prof.labScore || 0,
      caseId: c ? c.id : null, ringId: c ? (c.ringId || (c.suspect && c.suspect.ringId) || null) : null, syndicateRank: c ? rankOfSuspect(c.suspect) : null,
      placeId: null, region: null, country: null, clueKind: null
    };
    return Object.assign(snap, extra || {});
  }

  function rankLevelOf(v) {
    if (typeof v === "number") return v;
    var MA = global.MidnightAgencyConfig; return MA && MA.rankLevel ? MA.rankLevel(v) : 1;
  }
  function gatesOk(g, snap) {
    if (!g) return true;
    if (g.minRank != null && snap.rankLevel < rankLevelOf(g.minRank)) return false;
    if (g.maxRank != null && snap.rankLevel > rankLevelOf(g.maxRank)) return false;
    if (g.minStars != null && snap.stars < g.minStars) return false;
    if (g.minSolved != null && snap.solved < g.minSolved) return false;
    if (g.minCities != null && snap.cities < g.minCities) return false;
    if (g.minArrests != null && snap.arrests < g.minArrests) return false;
    if (g.minLab != null && snap.labScore < g.minLab) return false;
    return true;
  }
  function matches(plot, event, snap) {
    var w = plot && plot.when; if (!w || w.event !== event.type) return false;
    var d = event.data || {};
    if (w.placeId && w.placeId !== (d.placeId || snap.placeId)) return false;
    if (w.region && w.region !== (d.region || snap.region)) return false;
    if (w.country && w.country !== (d.country || snap.country)) return false;
    if (w.clueKind && w.clueKind !== (d.clueKind || snap.clueKind)) return false;
    if (w.ringId && w.ringId !== (d.ringId || snap.ringId)) return false;
    if (plot.syndicateId && plot.syndicateId !== (d.ringId || snap.ringId)) return false;
    if (w.syndicateRank && w.syndicateRank !== (d.syndicateRank || snap.syndicateRank)) return false;
    return gatesOk(w.gates, snap);
  }
  // Returns the plots that fire now (in list order) and records them, so a "once" plot never fires twice for the same account.
  function evaluate(s, event, snap) {
    var cls = accountClass(s, snap.accountId), fired = (s.fired[snap.accountId] = s.fired[snap.accountId] || {}), out = [];
    (s.plots || []).forEach(function (p) {
      if (!p || p.enabled === false || !targets(p, snap.accountId, cls)) return;
      var key = p.once === false ? p.id + "@" + (snap.caseId || "") : p.id;
      if (fired[key]) return;
      if (!matches(p, event, snap)) return;
      fired[key] = Date.now(); out.push(p);
    });
    return out;
  }

  // ---- authoring checks (shared by the GM Suite and the tests): shape, spoilers, and 7-year-old readability
  function wordCount(t) { return String(t || "").trim().split(/\s+/).filter(Boolean).length; }
  function validate(plot, opts) {
    opts = opts || {}; var errs = [], warns = [];
    if (!plot || typeof plot !== "object") return { ok: false, errors: ["not a plot"], warnings: [] };
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(String(plot.id || ""))) errs.push("id must be lowercase letters, digits and dashes");
    if (!plot.when || EVENTS.indexOf(plot.when.event) < 0) errs.push("when.event must be one of " + EVENTS.join(", "));
    if (!plot.payload || !String(plot.payload.text || "").trim()) errs.push("payload.text is empty");
    else {
      var text = String(plot.payload.text), sp = plot.payload.speaker;
      if (SPEAKERS.indexOf(sp) < 0) errs.push("payload.speaker must be chief, sofia or syndicate");
      var names = (opts.forbiddenNames || []).filter(function (n) { return n && String(n).length > 2; });
      names.forEach(function (n) { if (text.toLowerCase().indexOf(String(n).toLowerCase()) >= 0) errs.push("spoils a suspect name: " + n); });
      var words = wordCount(text), limit = sp === "chief" ? 28 : 40;
      if (words > limit) warns.push("long for a 7-year-old (" + words + " words, aim for under " + limit + ")");
      if ((text.match(/[.!?]+(\s|$)/g) || []).length > (sp === "chief" ? 2 : 3)) warns.push("too many sentences");
      if (JARGON.test(text)) warns.push("avoid game-interface words");
      var long = text.split(/\s+/).filter(function (w) { return w.replace(/[^a-z]/gi, "").length > 11; });
      if (long.length) warns.push("hard words: " + long.slice(0, 3).join(", "));
    }
    if (plot.when && plot.when.gates) {
      ["minStars", "minSolved", "minCities", "minArrests", "minLab"].forEach(function (k) { if (plot.when.gates[k] != null && !(Number(plot.when.gates[k]) >= 0)) errs.push("gates." + k + " must be a number"); });
    }
    return { ok: !errs.length, errors: errs, warnings: warns };
  }
  // all names a plot must never contain: every suspect name in the roster
  function suspectNames(roster) {
    var out = []; try { Object.keys(roster || {}).forEach(function (k) { var v = roster[k]; if (Array.isArray(v)) v.forEach(function (s) { if (s && s.name) out.push(s.name); }); }); } catch (e) {}
    return out;
  }

  function upsertPlot(s, plot) { var i = (s.plots || []).findIndex(function (p) { return p.id === plot.id; }); if (i >= 0) s.plots[i] = plot; else s.plots.push(plot); return s; }
  function removePlot(s, id) { s.plots = (s.plots || []).filter(function (p) { return p.id !== id; }); Object.keys(s.fired || {}).forEach(function (a) { delete s.fired[a][id]; }); return s; }
  function resetFired(s, accountId) { if (accountId) delete s.fired[accountId]; else s.fired = {}; return s; }
  // A bundle is what the GM hands a tailored account's device: plots aimed at it, plus the syndicates they mention.
  function bundleFor(s, accountId) {
    var cls = accountClass(s, accountId), ps = (s.plots || []).filter(function (p) { return targets(p, accountId, cls); }), ids = {};
    ps.forEach(function (p) { if (p.syndicateId) ids[p.syndicateId] = 1; });
    return { version: 1, accountId: accountId, plots: ps, syndicates: (s.syndicates || []).filter(function (x) { return ids[x.id]; }) };
  }
  function importBundle(s, b) {
    if (!b || !Array.isArray(b.plots)) return { ok: false, count: 0 };
    var n = 0; b.plots.forEach(function (p) { if (validate(p).ok) { upsertPlot(s, p); n++; } });
    (b.syndicates || []).forEach(function (x) { if (x && x.id) { var i = s.syndicates.findIndex(function (y) { return y.id === x.id; }); if (i >= 0) s.syndicates[i] = x; else s.syndicates.push(x); } });
    return { ok: n > 0, count: n };
  }

  global.PlotEngine = { KEY: KEY, EVENTS: EVENTS, SPEAKERS: SPEAKERS, LADDER: LADDER, load: load, save: save, blank: blank, accountClass: accountClass, targets: targets, syndicates: syndicates, ladder: ladder, rankOfSuspect: rankOfSuspect, snapshot: snapshot, gatesOk: gatesOk, matches: matches, evaluate: evaluate, validate: validate, suspectNames: suspectNames, upsertPlot: upsertPlot, removePlot: removePlot, resetFired: resetFired, bundleFor: bundleFor, importBundle: importBundle };
})(typeof window !== "undefined" ? window : globalThis);
