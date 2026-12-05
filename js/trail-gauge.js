/* Midnight Agency - Trail Heat gauge (Wave 11).
   Turns the existing case clock (case.crime.remainingMs / durationMs / status, case.holdSince) into a friendly segmented gauge.
   No second timer: it only READS case state. Levels are Fresh -> Warm -> Quiet. Quiet is never a game over: the case stays solvable.
   read(c, { now, speed, reading }) -> { level, label, filled, segments, pct, msLeft, paused, pauseReason, note } | null */
(function (global) {
  "use strict";
  var SEGMENTS = 5;
  function read(c, o) {
    o = o || {};
    if (!c || c.status === "solved" || !c.crime) return null;
    var cr = c.crime, speed = Math.max(1, Number(o.speed) || 1), now = o.now == null ? Date.now() : o.now;
    var paused = !!o.reading || c.holdSince != null, reason = o.reading ? "reading" : c.holdSince != null ? "orders" : null;
    var out = { segments: SEGMENTS, paused: paused, pauseReason: reason, msLeft: 0, pct: 0, filled: 0, level: "fresh", label: "Fresh", note: "" };
    if (c.status === "cold" || cr.status === "cold") {
      out.level = "quiet"; out.label = "Quiet"; out.note = "The trail is quiet, but the case is still open. No rush!";
      return out;
    }
    var total = Math.max(1, Number(cr.durationMs) || 1), rem = Number(cr.remainingMs);
    if (!isFinite(rem)) rem = total;
    if (!paused) rem -= Math.max(0, now - (c.lastTickAt || now)) * speed;
    rem = Math.max(0, Math.min(total, rem));
    var ratio = rem / total;
    out.msLeft = rem; out.pct = Math.round(ratio * 100);
    out.filled = Math.max(1, Math.min(SEGMENTS, Math.ceil(ratio * SEGMENTS)));
    out.level = cr.status === "escalated" || ratio <= 0.5 ? "warm" : "fresh";
    out.label = out.level === "warm" ? "Warm" : "Fresh";
    out.note = out.level === "fresh" ? "The trail is fresh." : "The trail is getting warmer. Keep moving!";
    return out;
  }
  global.TrailGauge = { read: read, SEGMENTS: SEGMENTS };
})(typeof window !== "undefined" ? window : globalThis);
