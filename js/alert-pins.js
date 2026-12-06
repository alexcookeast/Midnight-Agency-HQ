/* Midnight Agency - city alert pins (Wave 13). Pure logic, no DOM.
   A pin marks a city with a live lead and a radial countdown ring. Get there while the ring is still going and the trail is HOT
   (fresh clues, a direct next-city lead, and a chance to move in on the suspect). Let it run out and the trail goes COLD:
   clues are vaguer and the suspect has moved on, but the mission never fails and a fresh sighting always follows.
   The ring only runs while nothing is open: tick(c, now, paused) adds no time while any popup is up.
   State is on the case (c.pins, c.pinLog, c.sceneTrail) so it survives reloads; old saves simply have none. */
(function (global) {
  "use strict";
  var BASE_MS = 300000, ETA_FACTOR = 3, MIN_MS = 180000, MAX_MS = 1200000;
  function pins(c) { c.pins = c.pins || []; return c.pins; }
  function log(c) { c.pinLog = c.pinLog || []; return c.pinLog; }
  function durationFor(etaMs) { return Math.max(MIN_MS, Math.min(MAX_MS, BASE_MS + ETA_FACTOR * (Number(etaMs) || 0))); }
  function activeAll(c) { return pins(c).filter(function (p) { return p.state === "hot" || p.state === "cold"; }); }
  function active(c) { var all = activeAll(c); return all.filter(function (p) { return !p.hidden; })[0] || all[0] || null; }
  function keyOf(c, placeId) { return placeId + ":" + Math.max(-1, c.progress == null ? -1 : c.progress); }

  // Open a pin on a city. One at a time; the same lead is never pinned twice. opts: { durationMs | etaMs, label, kind }
  function spawn(c, placeId, now, opts) {
    opts = opts || {}; var k = keyOf(c, placeId);
    if (!placeId || log(c).indexOf(k) !== -1) return null;
    var cur = active(c); if (cur && cur.placeId === placeId) return null;
    activeAll(c).forEach(function (q) { q.state = "retired"; });
    var dur = Number(opts.durationMs) || durationFor(opts.etaMs);
    var p = { id: "pin" + (log(c).length + 1), placeId: placeId, kind: opts.kind || "lead", label: opts.label || "New lead", state: "hot", durationMs: dur, elapsedMs: 0, lastAt: now, at: now };
    pins(c).push(p); log(c).push(k); if (pins(c).length > 12) c.pins = pins(c).slice(-12);
    return p;
  }
  // Advance the ring. Paused = no time passes (a popup is open). Returns the pin when it has just gone cold.
  function tick(c, now, paused) {
    var gone = null;
    activeAll(c).forEach(function (p) {
      var dt = Math.max(0, now - (p.lastAt || now)); p.lastAt = now;
      if (paused || p.state !== "hot") return;
      p.elapsedMs += dt;
      if (p.elapsedMs >= p.durationMs) { p.elapsedMs = p.durationMs; p.state = "cold"; gone = gone || p; }
    });
    return gone;
  }
  function frac(p) { return p ? Math.max(0, Math.min(1, 1 - p.elapsedMs / p.durationMs)) : 0; }
  // What the map draws: every visible active pin (never says which candidate is the real one). Candidates the player has ruled out disappear.
  function view(c) {
    return activeAll(c).filter(function (p) { return !p.hidden && !(c.ruledOut && c.ruledOut[p.placeId] && !p.isTrue); })
      .map(function (p) { return { id: p.id, placeId: p.placeId, frac: frac(p), state: p.state, label: p.label, kind: p.kind === "candidate" ? "lead" : p.kind }; });
  }
  // ---- Wave 14: candidate pins. One shared ring over several flagged leads; exactly one is the real destination.
  var FALSE_LEAD_COST = 0.12;                 // checking a decoy costs a little trail time (12% of the ring), never the case
  function spawnSet(c, spec, now, opts) {
    opts = opts || {};
    var key = "set:" + spec.trueId + ":" + Math.max(-1, c.progress == null ? -1 : c.progress);
    if (!spec.trueId || log(c).indexOf(key) !== -1) return null;
    activeAll(c).forEach(function (p) { p.state = "retired"; });
    var dur = Number(opts.durationMs) || durationFor(opts.etaMs), start = Math.max(0, Math.min(0.9, Number(opts.startFrac) || 0)) * dur, out = [];
    var ids = [{ id: spec.trueId, isTrue: true }].concat((spec.decoys || []).map(function (d) { return { id: d.id, isTrue: false, near: d.kind === "near" }; }));
    ids.forEach(function (d, i) {
      var p = { id: "pin" + (log(c).length + 1) + "-" + i, placeId: d.id, kind: "candidate", label: "Active lead", state: "hot", durationMs: dur, elapsedMs: start, lastAt: now, at: now, isTrue: d.isTrue, hidden: !!opts.hidden, setKey: key };
      pins(c).push(p); out.push(p);
    });
    log(c).push(key); if (pins(c).length > 24) c.pins = pins(c).slice(-24);
    return out;
  }
  function hasSet(c) { return activeAll(c).some(function (p) { return p.kind === "candidate"; }); }
  function hiddenSet(c) { return activeAll(c).some(function (p) { return p.hidden; }); }
  function reveal(c) { var any = false; activeAll(c).forEach(function (p) { if (p.hidden) { p.hidden = false; any = true; } }); return any; }
  // Sofia checked a decoy and found nothing. The pin is spent and a little ring is lost.
  function checkDecoy(c, placeId) {
    var p = activeAll(c).filter(function (x) { return x.placeId === placeId && x.kind === "candidate" && !x.isTrue; })[0];
    if (!p) return null;
    p.state = "false";
    activeAll(c).forEach(function (q) { if (q.state === "hot") { q.elapsedMs = Math.min(q.durationMs, q.elapsedMs + FALSE_LEAD_COST * q.durationMs); if (q.elapsedMs >= q.durationMs) q.state = "cold"; } });
    return { decoy: true, placeId: placeId };
  }
  // Which cities get flagged. True destination first; then 1-2 plausible near-misses (cities that also fit the clues), then distinct far-away cities from other regions,
  // weighted away from anywhere played recently so every region stays in rotation. Pure: rng and the place pool are passed in.
  function pickDecoys(o) {
    var rng = o.rng || Math.random, total = Math.max(3, Math.min(5, o.total || 4)), recent = o.recentIds || [], taken = {}; taken[o.trueId] = true; (o.routeIds || []).forEach(function (id) { taken[id] = true; });
    var out = [], near = (o.nearIds || []).filter(function (id) { return !taken[id]; }), want = 1 + Math.floor(rng() * 2);
    while (near.length && want > 0 && out.length < total - 2) { var i = Math.floor(rng() * near.length), id = near.splice(i, 1)[0]; out.push({ id: id, kind: "near" }); taken[id] = true; want -= 1; }
    var pool = (o.pool || []).filter(function (p) { return !taken[p.id]; }), usedRegion = {}, trueP = (o.pool || []).filter(function (p) { return p.id === o.trueId; })[0];
    if (trueP) usedRegion[trueP.region] = 1;
    out.forEach(function (d) { var q = (o.pool || []).filter(function (p) { return p.id === d.id; })[0]; if (q) usedRegion[q.region] = (usedRegion[q.region] || 0) + 1; });
    while (out.length < total - 1 && pool.length) {
      var w = pool.map(function (p) { return (recent.indexOf(p.id) === -1 ? 1 : 0.15) * (usedRegion[p.region] ? 0.25 : 1); }), sum = w.reduce(function (a, b) { return a + b; }, 0), r = rng() * sum, k = 0;
      while (k < w.length - 1 && r >= w[k]) { r -= w[k]; k += 1; }
      var pk = pool.splice(k, 1)[0]; out.push({ id: pk.id, kind: "far" }); usedRegion[pk.region] = (usedRegion[pk.region] || 0) + 1;
    }
    return out;
  }
  // The partner has arrived at placeId. The result is fixed now (the ring stops mattering once she is there).
  function arrive(c, placeId, now) {
    var p = activeAll(c).filter(function (x) { return x.placeId === placeId && (x.kind !== "candidate" || x.isTrue); })[0];
    var hot = p ? p.state === "hot" : true;            // no pin here: nothing was racing, so treat it as a normal visit
    if (p) { p.state = hot ? "reached" : "missed"; if (p.setKey) activeAll(c).forEach(function (q) { if (q.setKey === p.setKey) q.state = "retired"; }); }
    c.sceneTrail = { placeId: placeId, hot: hot, progress: c.progress, at: now, pinId: p ? p.id : null };
    return c.sceneTrail;
  }
  // The lead worth a pin right now: the crime scene at the start, then the one country/city the clues point to.
  function leadPlace(c, CE) {
    if (!c || c.status === "solved" || c.status === "failed") return null;
    if (c.progress < 0) return c.route[0] || null;
    var cand = CE && CE.currentCandidates ? CE.currentCandidates(c) : null; if (!cand) return null;
    var left = cand.candidateIds.filter(function (id) { return !(c.ruledOut || {})[id]; });
    return left.length === 1 ? left[0] : null;
  }
  // Cold at the final stop: the suspect has moved. Point the final stop at a new city and let the lead pin there. Never a dead end.
  function relocate(c, newPlaceId) {
    var last = (c.route || []).length - 1; if (last < 1 || !newPlaceId) return false;
    c.route[last] = newPlaceId;
    var st = c.stops && c.stops[last]; if (st) { st.placeId = newPlaceId; st.candidateIds = [newPlaceId]; st.revealed = true; st.delivered = true; }
    c.progress = last - 1; c.lead = last; c.suspectLocated = false; c.relocations = (c.relocations || 0) + 1; c.coldFinal = false;
    return true;
  }
  global.AlertPins = { spawnSet: spawnSet, hasSet: hasSet, hiddenSet: hiddenSet, reveal: reveal, checkDecoy: checkDecoy, pickDecoys: pickDecoys, activeAll: activeAll, FALSE_LEAD_COST: FALSE_LEAD_COST, spawn: spawn, tick: tick, frac: frac, view: view, arrive: arrive, active: active, leadPlace: leadPlace, relocate: relocate, durationFor: durationFor,
    BASE_MS: BASE_MS, MIN_MS: MIN_MS, MAX_MS: MAX_MS };
})(typeof window !== "undefined" ? window : globalThis);
