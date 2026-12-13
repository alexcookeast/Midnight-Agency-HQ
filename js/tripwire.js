/* Midnight Agency - HQ tripwire offload (Wave 23).
   A small ESP32 (MidnightAgencyTripwire.ino) sits in the real room, watching a motion sensor, and keeps the last few alerts in its own memory while the
   tablet is off. When the game opens it asks the device for them (GET /api/events), saves any new ones here in the browser (localStorage), and tells
   the device it can forget them (POST /api/events/ack). No server, no account, no popup and no game clock is touched: if the device is
   off, on another network, or blocked (an https page cannot call an http device), the helper just does nothing.
   New alerts fire a "ma-tripwire" event; the desk turns each into an HQ email.
   Setup: open the game once with ?tripwire=http://<device-ip> (it is remembered), or Tripwire.setUrl("http://192.168.1.50"). Tripwire.setUrl("") turns it off.
   Pure helpers (merge, keyOf, normalize) work in Node for tests. */
(function (global) {
  "use strict";
  var URL_KEY = "ma_tripwire_url", EVENTS_KEY = "ma_tripwire_events", MAX_SAVED = 200, MIN_GAP_MS = 60000, TIMEOUT_MS = 3000;

  function keyOf(device, e) { return String(device || "") + "#" + String(e.id) + "@" + String(e.timestamp || ""); }
  // Keep only well-formed events from the device's reply (it is a gadget on the local network, so never trust its shape).
  function normalize(reply) {
    var out = [];
    if (!reply || typeof reply !== "object" || !Array.isArray(reply.events)) return out;
    reply.events.forEach(function (e) {
      if (!e || typeof e !== "object" || !isFinite(Number(e.id)) || Number(e.id) <= 0) return;
      out.push({ id: Math.floor(Number(e.id)), event: String(e.event || "").slice(0, 24), detail: String(e.detail || "").slice(0, 24), armed: !!e.armed, timestamp: String(e.timestamp || "").slice(0, 28) });
    });
    return out;
  }
  // Add the new ones to what is already saved (deduplicated, newest last, capped). Returns { list, added: [events], ackIds: [ids] }.
  // ackIds covers every valid incoming id, including ones we already had (a previous ack may have been lost), so the device never keeps repeating them.
  function merge(saved, incoming, device, now) {
    var list = Array.isArray(saved) ? saved.slice() : [], seen = {}, added = [], ackIds = [];
    list.forEach(function (e) { seen[e.key] = true; });
    incoming.forEach(function (e) {
      var k = keyOf(device, e); ackIds.push(e.id);
      if (seen[k]) return; seen[k] = true;
      var rec = { key: k, device: String(device || ""), id: e.id, event: e.event, detail: e.detail, armed: e.armed, timestamp: e.timestamp, seenAt: now || 0 };
      list.push(rec); added.push(rec);
    });
    if (list.length > MAX_SAVED) list = list.slice(list.length - MAX_SAVED);
    return { list: list, added: added, ackIds: ackIds };
  }

  function store() { try { return global.localStorage || null; } catch (e) { return null; } }
  function getUrl() { var s = store(); try { return (s && s.getItem(URL_KEY)) || ""; } catch (e) { return ""; } }
  function cleanUrl(u) { u = String(u || "").trim().replace(/\/+$/, ""); return /^https?:\/\/[^\s\/]+$/i.test(u) ? u : ""; }
  function setUrl(u) { var s = store(); if (!s) return false; try { var c = cleanUrl(u); if (c) s.setItem(URL_KEY, c); else s.removeItem(URL_KEY); return true; } catch (e) { return false; } }
  function events() { var s = store(); try { var v = s && JSON.parse(s.getItem(EVENTS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
  function saveEvents(list) { var s = store(); if (!s) return false; try { s.setItem(EVENTS_KEY, JSON.stringify(list)); return true; } catch (e) { return false; } }

  // Alerts not yet turned into an HQ email. The flag lives with the saved event, so a progress reset never re-sends old ones.
  function unmailed() { return events().filter(function (e) { return e.event === "INTRUDER_ALERT" && !e.mailed; }); }
  function markMailed(keys) { var list = events(); list.forEach(function (e) { if (keys.indexOf(e.key) !== -1) e.mailed = true; }); return saveEvents(list); }
  // Kid-friendly wording. A device that never reached a time server reports 1970, so leave the time out then.
  function mailFor(e) {
    var d = new Date(e.timestamp || ""), when = "";
    if (!isNaN(d.getTime()) && d.getFullYear() > 2000) when = " on " + d.toLocaleDateString("en-US", { weekday: "long" }) + " at " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
    return { subject: "Motion in HQ", body: "Your HQ tripwire noticed something move" + when + ". Add it to your agent notebook!" };
  }

  var busy = false, lastRun = 0, last = { ok: false, added: 0, at: 0, reason: "not run" };
  function timed(url, init) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null, timer = ctl ? setTimeout(function () { ctl.abort(); }, TIMEOUT_MS) : 0;
    init = Object.assign({ cache: "no-store" }, init || {}); if (ctl) init.signal = ctl.signal;
    return global.fetch(url, init).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  }
  // Never rejects, never throws, never touches the page. Resolves with a small status object (handy for tests).
  function sync(opts) {
    opts = opts || {};
    var base = cleanUrl(opts.url || getUrl()), now = Date.now();
    if (!base) return Promise.resolve((last = { ok: false, added: 0, at: now, reason: "no device set" }));
    if (global.location && global.location.protocol === "https:" && /^http:/i.test(base)) return Promise.resolve((last = { ok: false, added: 0, at: now, reason: "blocked: https page cannot call an http device" }));
    if (busy || (!opts.force && now - lastRun < MIN_GAP_MS)) return Promise.resolve({ ok: false, added: 0, at: now, reason: "skipped" });
    if (typeof global.fetch !== "function") return Promise.resolve((last = { ok: false, added: 0, at: now, reason: "no fetch" }));
    busy = true; lastRun = now;
    return timed(base + "/api/events").then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }).then(function (reply) {
      var res = merge(events(), normalize(reply), reply && reply.device, now);
      if (!res.ackIds.length) return { ok: true, added: 0, at: now, reason: "nothing waiting" };
      if (res.added.length && !saveEvents(res.list)) return { ok: false, added: 0, at: now, reason: "could not save" };      // never ack what we failed to keep
      if (res.added.length && global.dispatchEvent && global.Event) global.dispatchEvent(new global.Event("ma-tripwire"));
      return timed(base + "/api/events/ack", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids: res.ackIds }) })
        .then(function () { return { ok: true, added: res.added.length, at: now, reason: "saved" }; }, function () { return { ok: true, added: res.added.length, at: now, reason: "saved, ack pending" }; });
    }).catch(function (e) { return { ok: false, added: 0, at: now, reason: String((e && e.message) || e).slice(0, 80) }; })
      .then(function (r) { busy = false; last = r; return r; });
  }

  // ?tripwire=http://ip remembers the device; the game calls start() once after boot.
  function start() {
    try { var q = new global.URLSearchParams(global.location.search).get("tripwire"); if (q != null) setUrl(q === "off" ? "" : q); } catch (e) {}
    if (!getUrl()) return;
    setTimeout(function () { sync(); }, 2500);
    try { global.document.addEventListener("visibilitychange", function () { if (!global.document.hidden) sync(); }); } catch (e) {}
  }

  global.Tripwire = { keyOf: keyOf, normalize: normalize, merge: merge, getUrl: getUrl, setUrl: setUrl, events: events, unmailed: unmailed, markMailed: markMailed, mailFor: mailFor, sync: sync, start: start, status: function () { return Object.assign({}, last); }, MAX_SAVED: MAX_SAVED };
})(typeof window !== "undefined" ? window : globalThis);
