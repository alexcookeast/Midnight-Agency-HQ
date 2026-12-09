/* Story updates (Wave 19 slice B). A tailored account's plots reach her tablet two ways, neither of which is needed to play:
 *  1) paste or load the story file the GM saved (works fully offline), or
 *  2) if that file carries a sync link, "Check for updates" pulls the newest bundle from the companion server (short timeout, silent on failure).
 * Imported plots are validated by PlotEngine, so a bad file can add nothing. The player's account id is set from the bundle.
 */
(function (global) {
  "use strict";
  var KEY = "ma_plot_sync_v1";
  function cfg() { try { return JSON.parse(global.localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function saveCfg(c) { try { global.localStorage.setItem(KEY, JSON.stringify(c)); } catch (e) {} }
  function apply(b) {
    var PE = global.PlotEngine, MA = global.MidnightAgencyConfig; if (!PE || !b || !Array.isArray(b.plots)) return { ok: false, count: 0 };
    var s = PE.load(), r = PE.importBundle(s, b);
    if (b.account && b.account.id) {
      var i = s.accounts.findIndex(function (a) { return a.id === b.account.id; }), rec = { id: b.account.id, class: b.account.class === "tailored" ? "tailored" : "random", name: b.account.name || b.account.id };
      if (i >= 0) s.accounts[i] = rec; else s.accounts.push(rec);
      if (MA) MA.write({ player: { accountId: b.account.id } });
    }
    PE.save(s); return r;
  }
  function importText(text) {
    var b; try { b = JSON.parse(String(text || "")); } catch (e) { return { ok: false, count: 0, reason: "That is not a story file." }; }
    var r = apply(b); if (!r.ok) return { ok: false, count: 0, reason: "No story in that file." };
    if (b.sync && b.sync.url && b.sync.account && b.sync.code) saveCfg({ url: String(b.sync.url), account: String(b.sync.account), code: String(b.sync.code) });
    return r;
  }
  function pull(ms) {
    var c = cfg(); if (!c || typeof fetch !== "function") return Promise.resolve({ ok: false, count: 0 });
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, ms || 2500);
    return fetch(c.url.replace(/\/$/, "") + "/api/bundle?account=" + encodeURIComponent(c.account) + "&code=" + encodeURIComponent(c.code), { signal: ctl ? ctl.signal : undefined })
      .then(function (r) { clearTimeout(t); return r.ok ? r.json() : null; }).then(function (j) { return j && j.ok ? apply(j.bundle) : { ok: false, count: 0 }; }).catch(function () { clearTimeout(t); return { ok: false, count: 0 }; });
  }
  global.PlotSync = { KEY: KEY, cfg: cfg, apply: apply, importText: importText, pull: pull };
})(typeof window !== "undefined" ? window : globalThis);
