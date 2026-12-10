/* GM Suite local auth (Wave 19 slice B). Used only in Local Offline Mode, i.e. when no companion server answers.
 * The browser cannot truly protect a static page, so this mode is labelled "Local Offline Mode (Unverified)". What it does do:
 *  - never keep the passCode or clearance key in plain text (salted PBKDF2-SHA256 record under ma_gm_auth_v1)
 *  - never write them back into form fields or the page banner
 *  - slow guessing with a growing cooldown after 3 wrong tries
 * With the companion server (gm-suite/server.mjs) the same checks run server-side and a session cookie replaces all of this. */
(function (global) {
  "use strict";
  var KEY = "ma_gm_auth_v1", ITER = 60000, FREE_TRIES = 3, BASE_COOLDOWN = 15000, MAX_COOLDOWN = 15 * 60000;
  var DEFAULTS = { userName: "GM", passCode: "MIDNIGHT-GM", clearanceKey: "MIDNIGHT-GM" };   // first run only; the GM is told to change them

  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function rnd(n) { var a = new Uint8Array(n); (global.crypto || {}).getRandomValues ? global.crypto.getRandomValues(a) : a.forEach(function (_, i) { a[i] = Math.floor(Math.random() * 256); }); return hex(a); }
  function joined(c) { return [c.userName, c.passCode, c.clearanceKey].map(function (x) { return String(x == null ? "" : x).trim(); }).join("\u0000"); }
  function hash(secret, salt, iter) {
    var subtle = global.crypto && global.crypto.subtle, enc = new TextEncoder();
    if (!subtle) return Promise.resolve("weak:" + simple(salt + secret));
    return subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]).then(function (k) { return subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: iter || ITER }, k, 256); }).then(hex);
  }
  function simple(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }
  function same(a, b) { if (a.length !== b.length) return false; var d = 0; for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

  function read(ls) { try { var o = JSON.parse((ls || global.localStorage).getItem(KEY) || "null"); return o && typeof o === "object" ? o : {}; } catch (e) { return {}; } }
  function write(o, ls) { try { (ls || global.localStorage).setItem(KEY, JSON.stringify(o)); return true; } catch (e) { return false; } }
  function makeRecord(creds) { var salt = rnd(16); return hash(joined(creds), salt, ITER).then(function (h) { return { v: 1, salt: salt, iter: ITER, hash: h, user: String(creds.userName || "").trim() }; }); }
  function hasRecord(ls) { return !!read(ls).record; }
  // first run: seed the record from the public defaults (or an older plain-text config, which is then scrubbed by the caller)
  function ensure(seed, ls) {
    var s = read(ls); if (s.record) return Promise.resolve(false);
    return makeRecord(Object.assign({}, DEFAULTS, seed || {})).then(function (r) { s.record = r; s.usingDefaults = !seed || (seed.passCode === DEFAULTS.passCode); write(s, ls); return true; });
  }
  function usingDefaults(ls) { return !!read(ls).usingDefaults; }

  // ---- cooldown (pure, so Node can test it) ----
  function remaining(state, now) { return Math.max(0, ((state && state.until) || 0) - now); }
  function failed(state, now) {
    var n = ((state && state.fails) || 0) + 1, until = 0;
    if (n >= FREE_TRIES) until = now + Math.min(MAX_COOLDOWN, BASE_COOLDOWN * Math.pow(2, n - FREE_TRIES));
    return { fails: n, until: until };
  }
  function secondsText(ms) { var s = Math.ceil(ms / 1000); return s >= 60 ? Math.ceil(s / 60) + " min" : s + " s"; }

  // resolves { ok, wait, reason }: wait is ms left in a cooldown. Never says which field was wrong.
  function verify(creds, ls, now) {
    now = now == null ? Date.now() : now; var s = read(ls), left = remaining(s, now);
    if (left > 0) return Promise.resolve({ ok: false, wait: left, reason: "cooldown" });
    if (!s.record) return Promise.resolve({ ok: false, wait: 0, reason: "not-set-up" });
    return hash(joined(creds), s.record.salt, s.record.iter).then(function (h) {
      if (same(h, s.record.hash)) { s.fails = 0; s.until = 0; write(s, ls); return { ok: true, wait: 0, usingDefaults: !!s.usingDefaults }; }
      var f = failed(s, now); s.fails = f.fails; s.until = f.until; write(s, ls);
      return { ok: false, wait: remaining(s, now), reason: "denied" };
    });
  }
  // change credentials (caller has already verified a live session); blank fields keep the current value, which therefore must be supplied
  function change(creds, ls) {
    return makeRecord(creds).then(function (r) { var s = read(ls); s.record = r; s.usingDefaults = false; s.fails = 0; s.until = 0; write(s, ls); return true; });
  }
  function clear(ls) { try { (ls || global.localStorage).removeItem(KEY); } catch (e) {} }

  global.GMAuth = { KEY: KEY, DEFAULTS: DEFAULTS, FREE_TRIES: FREE_TRIES, hash: hash, makeRecord: makeRecord, hasRecord: hasRecord, ensure: ensure, usingDefaults: usingDefaults, remaining: remaining, failed: failed, secondsText: secondsText, verify: verify, change: change, clear: clear, read: read };
})(typeof window !== "undefined" ? window : globalThis);
