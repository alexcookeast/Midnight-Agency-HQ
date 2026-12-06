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
  function active(c) { return pins(c).filter(function (p) { return p.state === "hot" || p.state === "cold"; })[0] || null; }
  function keyOf(c, placeId) { return placeId + ":" + Math.max(-1, c.progress == null ? -1 : c.progress); }

  // Open a pin on a city. One at a time; the same lead is never pinned twice. opts: { durationMs | etaMs, label, kind }
  function spawn(c, placeId, now, opts) {
    opts = opts || {}; var k = keyOf(c, placeId);
    if (!placeId || log(c).indexOf(k) !== -1) return null;
    var cur = active(c); if (cur && cur.placeId === placeId) return null;
    if (cur) { cur.state = "retired"; }
    var dur = Number(opts.durationMs) || durationFor(opts.etaMs);
    var p = { id: "pin" + (log(c).length + 1), placeId: placeId, kind: opts.kind || "lead", label: opts.label || "New lead", state: "hot", durationMs: dur, elapsedMs: 0, lastAt: now, at: now };
    pins(c).push(p); log(c).push(k); if (pins(c).length > 12) c.pins = pins(c).slice(-12);
    return p;
  }
  // Advance the ring. Paused = no time passes (a popup is open). Returns the pin when it has just gone cold.
  function tick(c, now, paused) {
    var p = active(c); if (!p) return null;
    var dt = Math.max(0, now - (p.lastAt || now)); p.lastAt = now;
    if (paused || p.state !== "hot") return null;
    p.elapsedMs += dt;
    if (p.elapsedMs >= p.durationMs) { p.elapsedMs = p.durationMs; p.state = "cold"; return p; }
    return null;
  }
  function frac(p) { return p ? Math.max(0, Math.min(1, 1 - p.elapsedMs / p.durationMs)) : 0; }
  function view(c) { var p = active(c); return p ? [{ id: p.id, placeId: p.placeId, frac: frac(p), state: p.state, label: p.label, kind: p.kind }] : []; }
  // The partner has arrived at placeId. The result is fixed now (the ring stops mattering once she is there).
  function arrive(c, placeId, now) {
    var p = pins(c).filter(function (x) { return x.placeId === placeId && (x.state === "hot" || x.state === "cold"); })[0];
    var hot = p ? p.state === "hot" : true;            // no pin here: nothing was racing, so treat it as a normal visit
    if (p) p.state = hot ? "reached" : "missed";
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
  global.AlertPins = { spawn: spawn, tick: tick, frac: frac, view: view, arrive: arrive, active: active, leadPlace: leadPlace, relocate: relocate, durationFor: durationFor,
    BASE_MS: BASE_MS, MIN_MS: MIN_MS, MAX_MS: MAX_MS };
})(typeof window !== "undefined" ? window : globalThis);
