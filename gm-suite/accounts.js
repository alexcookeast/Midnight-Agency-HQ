/* Account helpers shared by the GM Suite (browser) and the companion server (Node). Wave 19 slice B.
 * Two classes: "random" (sandbox / test: quick to make, quick to wipe) and "tailored" (a named, pinned player with her own plots).
 * Account = { id, name, class, rank, stars, solved, passport:{cities,arrests,labScore}, injectedPlots:[plotId], syncCode, createdAt, updatedAt } */
(function (global) {
  "use strict";
  var RANKS = ["Recruit", "Rookie", "Junior Analyst", "Operative", "Specialist", "Agent", "Spymaster"];
  var STARS = { "Recruit": 0, "Rookie": 2, "Junior Analyst": 5, "Operative": 9, "Specialist": 14, "Agent": 20, "Spymaster": 27 };
  var SOLVED = { "Recruit": 0, "Rookie": 1, "Junior Analyst": 3, "Operative": 5, "Specialist": 8, "Agent": 12, "Spymaster": 16 };
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30); }
  function code(rng) { var c = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", o = ""; for (var i = 0; i < 6; i++) o += c[Math.floor(rng() * c.length)]; return o; }
  function num(v, lo, hi, d) { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : d; }
  function normalize(a, rng, now) {
    rng = rng || Math.random; now = now || Date.now(); a = a || {};
    var rank = RANKS.indexOf(a.rank) >= 0 ? a.rank : "Recruit", p = a.passport || {};
    var cls = a.class === "tailored" ? "tailored" : "random";
    var id = slug(a.id || a.name) || (cls === "random" ? "test-" + Math.floor(rng() * 1e6).toString(36) : "account-" + Math.floor(rng() * 1e6).toString(36));
    return { id: id, name: String(a.name || id).slice(0, 30), class: cls, rank: rank, stars: num(a.stars, 0, 999, STARS[rank]), solved: num(a.solved, 0, 999, SOLVED[rank]),
      passport: { cities: num(p.cities, 0, 999, 0), arrests: num(p.arrests, 0, 999, 0), labScore: num(p.labScore, 0, 99999, 0) },
      injectedPlots: Array.isArray(a.injectedPlots) ? a.injectedPlots.filter(function (x) { return typeof x === "string"; }) : [],
      syncCode: /^[A-Z0-9]{6}$/.test(a.syncCode || "") ? a.syncCode : code(rng), createdAt: a.createdAt || now, updatedAt: now };
  }
  function newRandom(rng, now) {
    rng = rng || Math.random; var rank = RANKS[Math.floor(rng() * 4)];     // test profiles stay in the early ranks
    var cities = Math.floor(rng() * 12), arrests = Math.floor(rng() * (SOLVED[rank] + 2));
    return normalize({ class: "random", name: "Test " + rank, rank: rank, passport: { cities: cities, arrests: arrests, labScore: Math.floor(rng() * 60) } }, rng, now);
  }
  function newTailored(o, rng, now) { return normalize(Object.assign({}, o, { class: "tailored" }), rng, now); }
  // what the device needs: the player config patch and the passport the plot gates read
  function playerPatch(a) { return { player: { accountId: a.id, rank: a.rank, stars: a.stars, solved: a.solved }, passport: a.passport }; }
  function inject(a, plotId) { if (a.injectedPlots.indexOf(plotId) < 0) a.injectedPlots.push(plotId); a.updatedAt = Date.now(); return a; }
  function toPlotAccounts(list) { return (list || []).map(function (a) { return { id: a.id, class: a.class, name: a.name }; }); }
  // the plots a device should hold: everything targeted at the account (by id, class or everyone) plus the ones the GM injected by hand
  function bundle(a, plots, syndicates, PE) {
    var s = { plots: plots || [], syndicates: syndicates || [], accounts: toPlotAccounts([a]), fired: {} }, b = PE.bundleFor(s, a.id), have = {};
    b.plots.forEach(function (p) { have[p.id] = 1; });
    (plots || []).forEach(function (p) { if (!have[p.id] && a.injectedPlots.indexOf(p.id) >= 0) { b.plots.push(Object.assign({}, p, { targetAccountId: a.id })); have[p.id] = 1; } });
    var syn = {}; b.plots.forEach(function (p) { if (p.syndicateId) syn[p.syndicateId] = 1; });
    b.syndicates = (syndicates || []).filter(function (x) { return syn[x.id]; });
    b.account = { id: a.id, name: a.name, class: a.class, rank: a.rank, stars: a.stars, solved: a.solved, passport: a.passport };
    return b;
  }
  var api = { RANKS: RANKS, slug: slug, normalize: normalize, newRandom: newRandom, newTailored: newTailored, playerPatch: playerPatch, inject: inject, toPlotAccounts: toPlotAccounts, bundle: bundle };
  global.GMAccounts = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
