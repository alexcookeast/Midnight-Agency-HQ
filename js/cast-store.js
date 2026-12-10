/* Midnight Agency - cast settings (Wave 19 slice D). One small record per character (The Chief, Sofia Reyes, field agents):
 *   portraits: { idle, briefing, urgent, caught }  a picture reference each (assets/portraits/... or a small data: URL) - blank = use the drawn face
 *   voice:     { kokoro, speed, pitch, rate }       Kokoro voice id + speed for baked clips; pitch/rate for the speechSynthesis fallback
 * The GM Suite Cast Studio writes it (key midnight_agency_cast_v1); the game only reads it, and every field is optional. */
(function (global) {
  "use strict";
  var KEY = "midnight_agency_cast_v1", MOODS = ["idle", "briefing", "urgent", "caught"];
  var MOOD_LABELS = { idle: "Idle (waiting)", briefing: "Briefing (talking)", urgent: "Cold trail / urgent", caught: "Caught it / celebration" };
  var KOKORO_VOICES = ["af_heart", "af_bella", "af_nicole", "af_sarah", "af_sky", "am_adam", "am_michael", "bf_emma", "bf_isabella", "bm_george", "bm_lewis", "bm_daniel"];
  var ID_RE = /^[a-z0-9][a-z0-9_-]{0,40}$/, REF_RE = /^(assets\/(portraits|plothooks)\/[a-z0-9_-]+\.(webp|png)|data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+\/=]+)$/;
  var DATA_MAX = 95 * 1024;
  function num(v, lo, hi, d) { v = Number(v); return isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; }
  function refOk(r) { return typeof r === "string" && REF_RE.test(r) && (r.slice(0, 5) !== "data:" || r.length * 0.75 <= DATA_MAX); }
  function normaliseRole(o) {
    o = o && typeof o === "object" ? o : {}; var out = { portraits: {}, voice: {} };
    MOODS.forEach(function (m) { var r = o.portraits && o.portraits[m]; if (refOk(r)) out.portraits[m] = r; });
    var v = o.voice || {};
    if (typeof v.kokoro === "string" && KOKORO_VOICES.indexOf(v.kokoro) >= 0) out.voice.kokoro = v.kokoro;
    if (v.speed !== "" && v.speed != null && isFinite(Number(v.speed))) out.voice.speed = num(v.speed, 0.7, 1.3, 1);
    if (v.pitch !== "" && v.pitch != null && isFinite(Number(v.pitch))) out.voice.pitch = num(v.pitch, 0.6, 1.4, 1);
    if (v.rate !== "" && v.rate != null && isFinite(Number(v.rate))) out.voice.rate = num(v.rate, 0.7, 1.3, 1);
    return out;
  }
  function normalise(o) { var res = { version: 1, roles: {} }; var r = (o && o.roles) || {}; Object.keys(r).forEach(function (id) { if (ID_RE.test(id)) res.roles[id] = normaliseRole(r[id]); }); return res; }
  function read() { try { return normalise(JSON.parse(global.localStorage.getItem(KEY) || "null")); } catch (e) { return { version: 1, roles: {} }; } }
  function write(o) { try { global.localStorage.setItem(KEY, JSON.stringify(normalise(o))); return true; } catch (e) { return false; } }
  function role(id) { return read().roles[id] || { portraits: {}, voice: {} }; }
  // picture for a role and mood. Falls back to the idle picture, then "" (the game then keeps its drawn face).
  function portrait(id, mood) { var p = role(id).portraits; return p[mood] || p.idle || ""; }
  function voice(id) { return role(id).voice; }
  global.CastStore = { KEY: KEY, MOODS: MOODS, MOOD_LABELS: MOOD_LABELS, KOKORO_VOICES: KOKORO_VOICES, normalise: normalise, normaliseRole: normaliseRole, refOk: refOk, read: read, write: write, role: role, portrait: portrait, voice: voice };
  if (typeof module !== "undefined" && module.exports) module.exports = global.CastStore;
})(typeof window !== "undefined" ? window : globalThis);
