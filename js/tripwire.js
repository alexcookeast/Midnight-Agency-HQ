/* Midnight Agency - HQ tripwire relay client.
   The real-room ESP32 posts its events to a Google Apps Script relay. This helper fetches them, saves them in this browser
   FIRST, then tells the relay to drop them ({ackIds}). If a fetch or ack fails, nothing is lost: the relay keeps the events and
   they are deduplicated next time. Offline or unreachable is silent: no popup, no game clock touched.
   Setup (once per device): open the game with ?tripwire=<the relay /exec?key=... link>. It is remembered and removed from the
   address bar. ?tripwire=off forgets it. The link holds a key: never commit it to this repo.
   Motion alerts are rolled into incidents (firstSeen, lastSeen, hitCount) so Comms is not flooded. */
(function (global) {
  "use strict";
  var URL_KEY = "ma_tripwire_url", EVENTS_KEY = "ma_tripwire_events", MAX_SAVED = 200, MIN_GAP_MS = 60000, TIMEOUT_MS = 10000, ROLLUP_MS = 900000, FRESH_MS = 600000;
  var ALERTS = { INTRUDER_ALERT: "motion", TAMPER_ALERT: "tamper" };   // check-ins and arm/disarm are status, not alerts

  function cleanUrl(u) {
    u = String(u || "").trim();
    return /^https:\/\/[^\s]+$/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/[^\s]*$/i.test(u) ? u : "";
  }
  function keyOf(e) { return String(e.id) + "@" + String(e.timestamp || ""); }
  // The same hit can come back under a new id (a relay restart reuses ids, or a re-post): a real device timestamp + device + kind is the same event.
  function altKeyOf(e) { var t = Date.parse(e.timestamp); return t > 946684800000 ? "t:" + e.device + "|" + e.event + "|" + t : ""; }
  // The relay is on the open internet, so never trust the reply's shape.
  function normalize(reply) {
    var list = Array.isArray(reply) ? reply : reply && (reply.events || reply.data), out = [];
    if (!Array.isArray(list)) return out;
    list.forEach(function (e) {
      if (!e || typeof e !== "object" || (typeof e.id !== "number" && typeof e.id !== "string") || e.id === "") return;
      out.push({ id: e.id, device: String(e.device || "").slice(0, 40), event: String(e.event || "").slice(0, 24), detail: String(e.detail || "").slice(0, 40), armed: e.armed === true || e.armed === "true", timestamp: String(e.timestamp || "").slice(0, 32) });
    });
    return out;
  }
  function merge(saved, incoming, now) {
    var list = Array.isArray(saved) ? saved.slice() : [], seen = {}, added = [], ackIds = [];
    list.forEach(function (e) { seen[e.key] = true; var a = altKeyOf(e); if (a) seen[a] = true; });
    incoming.forEach(function (e) {
      var k = keyOf(e), a = altKeyOf(e); ackIds.push(e.id);
      if (seen[k] || (a && seen[a])) return; seen[k] = true; if (a) seen[a] = true;
      var rec = { key: k, id: e.id, device: e.device, event: e.event, detail: e.detail, armed: e.armed, timestamp: e.timestamp, seenAt: now || 0 };
      list.push(rec); added.push(rec);
    });
    // Over the cap: forget the oldest events that are already mailed and warned about, never an alert still waiting to be shown.
    if (list.length > MAX_SAVED) { var extra = list.length - MAX_SAVED; list = list.filter(function (e) { if (extra > 0 && (!ALERTS[e.event] || (e.mailed && e.warned))) { extra -= 1; return false; } return true; }); if (list.length > MAX_SAVED + 100) list = list.slice(list.length - (MAX_SAVED + 100)); }
    return { list: list, added: added, ackIds: ackIds };
  }
  // A device that never reached a time server reports 1970: fall back to when we fetched it.
  function timeOf(e) { var t = Date.parse(e.timestamp); return t > 946684800000 ? { at: t, known: true } : { at: e.seenAt || 0, known: false }; }

  // Fold alert events into incidents: same kind within 15 minutes of each other is one incident. Mutates and returns `incidents`.
  function rollUp(incidents, events) {
    var touched = [];
    events.slice().sort(function (a, b) { return timeOf(a).at - timeOf(b).at; }).forEach(function (e) {
      var kind = ALERTS[e.event]; if (!kind) return;
      var t = timeOf(e), inc = incidents.filter(function (i) { return i.kind === kind && t.at >= i.firstSeen - ROLLUP_MS && t.at <= i.lastSeen + ROLLUP_MS; })[0];
      if (!inc) { inc = { kind: kind, firstSeen: t.at, lastSeen: t.at, hitCount: 0, timeKnown: t.known }; incidents.push(inc); }
      inc.firstSeen = Math.min(inc.firstSeen, t.at); inc.lastSeen = Math.max(inc.lastSeen, t.at); inc.hitCount += 1; inc.timeKnown = inc.timeKnown && t.known;
      if (touched.indexOf(inc) === -1) touched.push(inc);
    });
    return touched;
  }
  function day(ms) { return new Date(ms).toLocaleDateString("en-US", { weekday: "long" }); }
  function clock(ms) { return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }); }
  // Kid-friendly wording with local times.
  function mailFor(i) {
    var when = "";
    if (i.timeKnown) when = " on " + day(i.firstSeen) + (clock(i.firstSeen) === clock(i.lastSeen) ? " at " + clock(i.firstSeen) : " from " + clock(i.firstSeen) + " to " + clock(i.lastSeen));
    var many = i.hitCount > 1 ? " " + i.hitCount + " times" : "";
    if (i.kind === "tamper") return { subject: "Check the HQ gadget", body: "Someone new may have plugged into your HQ tripwire" + many + when + ". Go and check it." };
    return { subject: "Motion in HQ", body: "Your HQ tripwire noticed something move" + many + when + ". Add it to your agent notebook!" };
  }

  function createTripwireRelayClient(opts) {
    opts = opts || {};
    var minGap = opts.minGapMs == null ? MIN_GAP_MS : opts.minGapMs, busy = false, lastRun = 0, started = false;
    var last = { ok: false, added: 0, at: 0, reason: "not run" };
    function now() { return opts.now ? opts.now() : Date.now(); }
    function store() { if (opts.storage) return opts.storage; try { return global.localStorage || null; } catch (e) { return null; } }
    function getUrl() { try { return cleanUrl(opts.url || (store() && store().getItem(URL_KEY)) || ""); } catch (e) { return ""; } }
    function setUrl(u) { try { var c = cleanUrl(u); if (c) store().setItem(URL_KEY, c); else store().removeItem(URL_KEY); return !!c; } catch (e) { return false; } }
    function events() { try { var v = JSON.parse(store().getItem(EVENTS_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
    function saveEvents(list) { try { store().setItem(EVENTS_KEY, JSON.stringify(list)); return true; } catch (e) { return false; } }
    // Alerts not yet shown in Comms. The flag lives with the saved event, so a progress reset never re-sends old ones.
    function unmailed() { return events().filter(function (e) { return ALERTS[e.event] && !e.mailed; }); }
    // Alerts the full-screen warning has not shown yet. Only a fresh one (heard within FRESH_MS) is shown; older ones are marked warned silently.
    function unwarned() { return events().filter(function (e) { return ALERTS[e.event] && !e.warned; }); }
    function markWarned(keys) { var list = events(); list.forEach(function (e) { if (keys.indexOf(e.key) !== -1) e.warned = true; }); return saveEvents(list); }
    // Everything saved, rolled into incidents - the one count that Comms, the warning and the terminal all agree on.
    function incidents() { var inc = []; rollUp(inc, events()); return inc; }
    function markMailed(keys) { var list = events(); list.forEach(function (e) { if (keys.indexOf(e.key) !== -1) e.mailed = true; }); return saveEvents(list); }
    function emit(name) { try { global.dispatchEvent(new global.Event(name)); } catch (e) {} }

    function request(init) {
      var fetcher = opts.fetch || global.fetch, ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
      var timer = ctl ? setTimeout(function () { ctl.abort(); }, TIMEOUT_MS) : 0;
      init = Object.assign({ cache: "no-store", redirect: "follow" }, init || {}); if (ctl) init.signal = ctl.signal;
      return fetcher(getUrl(), init).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (j) { clearTimeout(timer); if (j && j.ok === false) throw new Error("relay said no"); return j; }, function (e) { clearTimeout(timer); throw e; });
    }
    // text/plain keeps this a "simple" request: Apps Script cannot answer a CORS preflight.
    function post(body) { return request({ method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(body) }); }

    // Never rejects. opts2: { force: skip the throttle, ack: false to look without removing }.
    function sync(o) {
      o = o || {};
      var t = now();
      if (!getUrl()) return Promise.resolve((last = { ok: false, added: 0, at: t, reason: "no relay set" }));
      if (busy || (!o.force && t - lastRun < minGap)) return Promise.resolve({ ok: false, added: 0, at: t, reason: "skipped" });
      busy = true; lastRun = t;
      return request().then(function (reply) {
        var res = merge(events(), normalize(reply), t);
        if (!res.ackIds.length) return { ok: true, added: 0, at: t, reason: "nothing waiting" };
        if (res.added.length && !saveEvents(res.list)) return { ok: false, added: 0, at: t, reason: "could not save" };   // never ack what we failed to keep
        if (res.added.length) emit("ma-tripwire");
        if (o.ack === false) return { ok: true, added: res.added.length, at: t, reason: "saved, left on relay" };
        return post({ ackIds: res.ackIds }).then(function () { return { ok: true, added: res.added.length, at: t, reason: "saved" }; },
          function () { return { ok: true, added: res.added.length, at: t, reason: "saved, ack pending" }; });
      }).catch(function (e) { return { ok: false, added: 0, at: t, reason: String((e && e.message) || e).slice(0, 80) }; })
        .then(function (r) { busy = false; last = r; return r; });
    }
    // Arm / disarm / cooldown orders. Resolves null unless the relay (with RemoteConfig.gs) confirms.
    function order(body) {
      if (!getUrl()) return Promise.resolve(null);
      return post(body).then(function (j) { return j && j.ok === true && j.orders === true ? j : null; }, function () { return null; });
    }

    // ?tripwire=<link> remembers the relay and scrubs it from the address bar. Then poll on boot, focus, return and reconnect.
    function start() {
      try {
        var u = new global.URL(global.location.href), q = u.searchParams.get("tripwire");
        if (q != null) { setUrl(q === "off" ? "" : q); u.searchParams.delete("tripwire"); global.history.replaceState(null, "", u.toString()); }
      } catch (e) {}
      if (started) return; started = true;
      var go = function () { if (!global.document || !global.document.hidden) sync(); };
      setTimeout(go, 2500);
      try { global.document.addEventListener("visibilitychange", go); global.addEventListener("focus", go); global.addEventListener("online", go); } catch (e) {}
    }

    return { sync: sync, start: start, getUrl: getUrl, setUrl: setUrl, events: events, unmailed: unmailed, markMailed: markMailed,
      getConfig: function () { return order({ getConfig: true }); }, setConfig: function (c) { return order({ setConfig: c }); },
      incidents: incidents, unwarned: unwarned, markWarned: markWarned, status: function () { return Object.assign({}, last); } };
  }

  var api = createTripwireRelayClient();
  api.createTripwireRelayClient = createTripwireRelayClient;
  api.keyOf = keyOf; api.altKeyOf = altKeyOf; api.timeOf = timeOf; api.FRESH_MS = FRESH_MS; api.ALERTS = ALERTS; api.normalize = normalize; api.merge = merge; api.rollUp = rollUp; api.mailFor = mailFor; api.MAX_SAVED = MAX_SAVED; api.ROLLUP_MS = ROLLUP_MS;
  global.Tripwire = api;
  global.createTripwireRelayClient = createTripwireRelayClient;
})(typeof window !== "undefined" ? window : globalThis);
