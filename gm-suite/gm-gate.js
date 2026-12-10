/* GM Suite gate, lock and accounts panel (Wave 19 slice B).
 * Two modes, always labelled:
 *   Companion server (verified session): the login is checked by gm-suite/server.mjs, which sets an HttpOnly cookie.
 *   Local Offline Mode (Unverified): a static page cannot truly protect itself; the login is checked against a salted hash in this browser,
 *   with a cooldown after wrong tries. Fine for keeping a curious 7-year-old out, not for guarding a secret.
 * The passCode and clearance key are never written back into the page. Locking clears every secret field and asks before dropping unsaved edits. */
(function () {
  "use strict";
  var P = window.GMPage, A = window.GMAuth, S = window.GMServer, GA = window.GMAccounts, PE = window.PlotEngine, MA = window.MidnightAgencyConfig;
  if (!P || !A || !S) return;
  function $(id) { return document.getElementById(id); }
  var mode = "checking", coolTimer = null, acctCache = [], ready = Promise.resolve();

  function say(t, bad) { P.setStatus(t); }
  function setMode(m) {
    mode = m; var el = $("gmMode");
    if (m === "server") { el.textContent = "Companion server (verified session)"; el.title = "Logins are checked by the companion server."; el.style.color = "var(--mint, #2DD4BF)"; }
    else { el.textContent = "Local Offline Mode (Unverified)"; el.title = "No companion server found. The login is checked inside this browser only, so treat it as a lock on the door, not a vault."; el.style.color = "#F59E0B"; }
    $("acctMode").textContent = m === "server" ? "Accounts are kept by the companion server." : "No companion server: accounts are kept in this browser only.";
  }
  function clearSecrets() {
    ["gmLoginCode", "gmClearanceCode", "gmCurPass", "gmCurKey", "gmPassCode", "gmKeyCode"].forEach(function (id) { if ($(id)) $(id).value = ""; });
    if ($("playerPassCode")) $("playerPassCode").value = "";
  }
  function waitText(ms) { return " Try again in " + A.secondsText(ms) + "."; }
  function startCooldownLabel(ms) {
    var b = $("gmUnlockBtn"), until = Date.now() + ms; clearInterval(coolTimer); b.disabled = true;
    function tick() { var left = until - Date.now(); if (left <= 0) { clearInterval(coolTimer); b.disabled = false; b.textContent = "Verify Clearance"; } else b.textContent = "Wait " + A.secondsText(left); }
    tick(); coolTimer = setInterval(tick, 500);
  }

  // ---- what differs from what is saved (robust: compares fields to the stored config, not to "was it touched")
  function unsaved() {
    var out = [], cfg = P.readConfig(), rank = MA.effectiveRank(cfg);
    var gmEdited = ($("gmUserName").value.trim() !== (cfg.gm.userName || "")) || ["gmCurPass", "gmCurKey", "gmPassCode", "gmKeyCode"].some(function (id) { return $(id).value !== ""; });
    if (gmEdited) out.push("GM credentials");
    var pl = $("playerRank").value !== rank || $("playerUserName").value.trim() !== (!MA.canClaimCodename(rank) ? "" : (cfg.player.userName || "")) || $("playerPassCode").value !== (cfg.player.passCode || "") || $("playerRealName").value.trim() !== (cfg.player.realName || "") || $("timeMode").value !== (cfg.timeMode === "real" ? "real" : "mission") || $("playerReplayWelcome").checked;
    if (pl) out.push("player rules");
    var env = $("xmasEnabled").checked !== !!cfg.christmasEnabled || Number($("snowDensity").value) !== Number(cfg.snowDensity) || Number($("snowSpeed").value).toFixed(1) !== Number(cfg.snowSpeed).toFixed(1);
    if (env) out.push("holiday settings");
    if (window.PlotBuilder && window.PlotBuilder.dirty && window.PlotBuilder.dirty()) out.push("plot thread");
    return out;
  }
  function lock(opts) {
    opts = opts || {};
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();   // lets the generator and Script Editor commit what is being typed
    var left = P.isUnlocked() ? unsaved() : [];
    if (left.length && !opts.force && !window.confirm("You have unsaved changes in: " + left.join(", ") + ".\n\nLock anyway and lose them?")) return false;
    clearSecrets(); P.sync();                                  // resets fields to what is saved
    clearSecrets();
    $("acctList").innerHTML = ""; acctCache = []; $("acctMsg").textContent = ""; $("acctName").value = "";
    [].forEach.call(document.querySelectorAll("#scriptEditMount details, #charGenMount details"), function (d) { d.open = false; });
    $("gmDefaultsWarn").hidden = true;
    if (window.PlotBuilder) window.PlotBuilder.refresh();
    if (window.CastStudio) window.CastStudio.refresh();
    S.logout(); P.setUnlocked(false); say("GM session locked.");
    return true;
  }
  function unlocked(user, usingDefaults) {
    P.setUnlocked(true); clearSecrets();
    $("gmDefaultsWarn").hidden = !usingDefaults;
    say("Clearance verified" + (user ? " for <strong>" + String(user).replace(/[<>&]/g, "") + "</strong>" : "") + "." + (usingDefaults ? " These are the starting credentials. Please set your own." : ""));
    renderAccounts();
  }

  $("gmUnlockBtn").onclick = function () {
    var c = { userName: $("gmLoginUser").value.trim(), passCode: $("gmLoginCode").value.trim(), clearanceKey: $("gmClearanceCode").value.trim() };
    $("gmLoginCode").value = ""; $("gmClearanceCode").value = "";
    var done = function (r) {
      if (r.ok) { unlocked(c.userName, r.usingDefaults); return; }
      P.setUnlocked(false);
      if (r.offline) { say("The companion server did not answer. Switching to Local Offline Mode."); setMode("local"); return; }
      say("Clearance check failed." + (r.wait ? waitText(r.wait) : "")); if (r.wait) startCooldownLabel(r.wait);
    };
    ready.then(function () { return mode === "server" ? S.login(c) : A.verify(c); }).then(done);
  };
  $("lockGmBtn").onclick = function () { lock(); };

  $("saveGmCredsBtn").onclick = function () {
    if (!P.isUnlocked()) return;
    var cur = { userName: ($("gmLoginUser").value || P.readConfig().gm.userName || "").trim(), passCode: $("gmCurPass").value.trim(), clearanceKey: $("gmCurKey").value.trim() };
    var next = { userName: $("gmUserName").value.trim() || cur.userName, passCode: $("gmPassCode").value.trim(), clearanceKey: $("gmKeyCode").value.trim() };
    if (next.passCode.length < 6 || next.clearanceKey.length < 4) { say("New passCode needs 6+ characters and the clearance key 4+."); return; }
    var finish = function (ok, msg) { clearSecrets(); if (ok) { MA.write({ gm: { userName: next.userName, passCode: "", clearanceKey: "" } }); P.sync(); $("gmDefaultsWarn").hidden = true; } say(msg); };
    if (mode === "server") S.call("POST", "/api/session/credentials", { current: cur, next: next }).then(function (r) {
      if (r.json && r.json.ok) { finish(true, "Saved. Please verify clearance again with the new credentials."); S.state.authed = false; P.setUnlocked(false); } else finish(false, r.status === 401 ? "Current passCode or key did not match." : "Could not save credentials.");
    });
    else A.verify(cur).then(function (v) { if (!v.ok) { finish(false, "Current passCode or key did not match." + (v.wait ? waitText(v.wait) : "")); return; } return A.change(next).then(function () { finish(true, "Saved GM credentials. The new secrets are stored as a hash and never shown again."); }); });
  };

  // ---- accounts
  function src() {
    if (mode === "server") return {
      list: function () { return S.call("GET", "/api/accounts").then(function (r) { return r.json.accounts || []; }); },
      add: function (o) { return S.call("POST", "/api/accounts", o).then(function (r) { return r.json.account; }); },
      patch: function (id, o) { return S.call("PATCH", "/api/accounts/" + id, o); },
      del: function (id) { return S.call("DELETE", "/api/accounts/" + id); },
      reset: function (id) { return S.call("POST", "/api/accounts/" + id + "/reset", {}); },
      inject: function (id, plotId) { return S.call("POST", "/api/accounts/" + id + "/inject", { plotId: plotId }); },
      plots: function () { return S.call("GET", "/api/plots").then(function (r) { return r.json; }); },
      pushPlots: function () { var s = PE.load(); return S.call("PUT", "/api/plots", { plots: s.plots, syndicates: s.syndicates }); }
    };
    function st() { return PE.load(); }
    function upd(fn) { var s = st(); var r = fn(s); PE.save(s); return Promise.resolve(r); }
    return {
      list: function () { return Promise.resolve(st().accounts.map(function (a) { return GA.normalize(a); })); },
      add: function (o) { return upd(function (s) { var a = o.class === "random" ? GA.newRandom(Math.random) : GA.newTailored(o); if (s.accounts.some(function (x) { return x.id === a.id; })) a.id += "-" + Math.floor(Math.random() * 1000).toString(36); s.accounts.push(a); return a; }); },
      patch: function (id, o) { return upd(function (s) { var i = s.accounts.findIndex(function (x) { return x.id === id; }); if (i >= 0) s.accounts[i] = GA.normalize(Object.assign({}, s.accounts[i], o, { id: id, class: s.accounts[i].class, syncCode: s.accounts[i].syncCode, createdAt: s.accounts[i].createdAt })); return { json: { ok: i >= 0 } }; }); },
      del: function (id) { return upd(function (s) { s.accounts = s.accounts.filter(function (x) { return x.id !== id; }); PE.resetFired(s, id); return { json: { ok: true } }; }); },
      reset: function (id) { return upd(function (s) { var i = s.accounts.findIndex(function (x) { return x.id === id; }); if (i < 0) return { json: { ok: false } }; var o = s.accounts[i]; s.accounts[i] = GA.normalize({ id: id, name: o.name, class: o.class, rank: o.class === "random" ? "Recruit" : o.rank, syncCode: o.syncCode, createdAt: o.createdAt, injectedPlots: o.class === "tailored" ? o.injectedPlots : [] }); PE.resetFired(s, id); return { json: { ok: true } }; }); },
      inject: function (id, plotId) { return upd(function (s) { var a = s.accounts.find(function (x) { return x.id === id; }); if (!a || !s.plots.some(function (p) { return p.id === plotId; })) return { json: { ok: false } }; a.injectedPlots = a.injectedPlots || []; if (a.injectedPlots.indexOf(plotId) < 0) a.injectedPlots.push(plotId); return { json: { ok: true } }; }); },
      plots: function () { var s = st(); return Promise.resolve({ plots: s.plots, syndicates: s.syndicates }); },
      pushPlots: function () { return Promise.resolve({ status: 200, json: { ok: true } }); }
    };
  }
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v == null) return; if (k === "on") Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); }); else if (k === "text") e.textContent = v; else e.setAttribute(k, v); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function amsg(t) { $("acctMsg").textContent = t; }
  function download(name, text) { var a = h("a", { href: "data:application/json;charset=utf-8," + encodeURIComponent(text), download: name }); document.body.appendChild(a); a.click(); a.remove(); }
  function renderAccounts() {
    if (!P.isUnlocked()) return;
    var s = src();
    Promise.all([s.list(), s.plots()]).then(function (res) {
      if (!P.isUnlocked()) return;
      acctCache = res[0]; var plots = (res[1] && res[1].plots) || [], box = $("acctList"); box.innerHTML = "";
      if (!acctCache.length) box.appendChild(h("div", { class: "hint-note", text: "No accounts yet. Add a random test account or a tailored one below." }));
      acctCache.forEach(function (a) {
        var sel = h("select", { "aria-label": "Plot to add to " + a.name }, [h("option", { value: "", text: "Add a plot..." })].concat(plots.map(function (p) { return h("option", { value: p.id, text: p.title || p.id }); })));
        var codeEl = h("span", { class: "hint-note", text: "" });
        var row = h("div", { class: "acct-row", role: "listitem", "data-acct": a.id, style: "border:1px solid var(--border);border-radius:8px;padding:8px 10px;margin:6px 0" }, [
          h("div", { style: "display:flex;gap:8px;align-items:baseline;flex-wrap:wrap" }, [h("b", { text: a.name }), h("span", { class: "hint-note", text: (a.class === "tailored" ? "tailored" : "random test") + " · " + a.rank + " · " + a.stars + "★ · " + a.solved + " solved · " + a.passport.cities + " cities · " + a.passport.arrests + " arrests · lab " + a.passport.labScore }), h("span", { class: "hint-note", text: a.injectedPlots.length ? a.injectedPlots.length + " plot(s) staged" : "" })]),
          h("div", { class: "btns", style: "flex-wrap:wrap;margin-top:6px" }, [
            h("button", { type: "button", class: "mint", "data-act": "use", text: "Use on this device", on: { click: function () { var pp = GA.playerPatch(a); MA.write({ player: { accountId: pp.player.accountId } }); MA.gmSetRank(a.rank); MA.write({ player: { stars: a.stars, solved: a.solved } }); P.sync(); amsg("This device now plays as " + a.name + "."); } } }),
            sel, h("button", { type: "button", class: "sec", "data-act": "inject", text: "Add", on: { click: function () { if (!sel.value) return; s.inject(a.id, sel.value).then(function (r) { amsg(r.json && r.json.ok === false ? "Could not add that plot." : "Plot staged for " + a.name + "."); renderAccounts(); }); } } }),
            h("button", { type: "button", class: "sec", "data-act": "bundle", text: "Save story file", on: { click: function () { Promise.all([s.list(), s.plots()]).then(function (r2) { var b = GA.bundle(a, r2[1].plots || [], r2[1].syndicates || [], PE); if (mode === "server") b.sync = { url: location.origin, account: a.id, code: a.syncCode }; download("story-" + a.id + ".json", JSON.stringify(b, null, 1)); amsg("Saved. On the tablet, paste or load it in Settings, Story updates."); }); } } }),
            a.class === "tailored" ? h("button", { type: "button", class: "sec", "data-act": "code", text: "Show sync code", on: { click: function () { codeEl.textContent = codeEl.textContent ? "" : "Sync code: " + a.syncCode; } } }) : null,
            h("button", { type: "button", class: "sec", "data-act": "reset", text: a.class === "random" ? "Reset to Recruit" : "Replay her plots", on: { click: function () { s.reset(a.id).then(function () { amsg(a.name + " reset."); renderAccounts(); }); } } }),
            h("button", { type: "button", class: "sec", "data-act": "delete", text: "Delete", on: { click: function () { if (!window.confirm("Delete " + a.name + "?")) return; s.del(a.id).then(function () { renderAccounts(); }); } } })
          ]), codeEl]);
        box.appendChild(row);
      });
      if (mode === "server") box.appendChild(h("div", { class: "btns", style: "margin-top:6px" }, [h("button", { type: "button", class: "sec", id: "acctPushPlots", text: "Send this browser's plots to the server", on: { click: function () { s.pushPlots().then(function (r) { amsg(r.json && r.json.ok ? "Sent " + r.json.plots + " plot(s) (" + (r.json.rejected || 0) + " rejected)." : "Could not send."); renderAccounts(); }); } } })]));
    });
  }
  (function fillRanks() { var sel = $("acctRank"); GA.RANKS.forEach(function (r) { sel.appendChild(h("option", { value: r, text: r })); }); sel.value = "Recruit"; })();
  $("acctAddRandom").onclick = function () { if (!P.isUnlocked()) return; src().add({ class: "random" }).then(function (a) { amsg("Added " + (a && a.name) + "."); renderAccounts(); }); };
  $("acctAddTailored").onclick = function () {
    if (!P.isUnlocked()) return; var name = $("acctName").value.trim(); if (!name) { amsg("Give the account a name first."); return; }
    src().add({ class: "tailored", name: name, rank: $("acctRank").value }).then(function (a) { $("acctName").value = ""; amsg("Added " + (a && a.name) + ". Open Show sync code to link her tablet."); renderAccounts(); });
  };

  // ---- boot: find out which mode we are in, then (local mode) make sure there is a hashed record and scrub any older plain-text secrets
  ready = S.detect().then(function (st) {
    setMode(st.online ? "server" : "local");
    if (st.online) { if (st.authed) { S.call("GET", "/api/session").then(function (r) { if (r.json.ok) unlocked(r.json.user, false); }); } return; }
    var gm = P.readConfig().gm, custom = gm.passCode && gm.passCode !== A.DEFAULTS.passCode || gm.clearanceKey && gm.clearanceKey !== A.DEFAULTS.clearanceKey;
    return A.ensure(custom ? { userName: gm.userName || "GM", passCode: gm.passCode, clearanceKey: gm.clearanceKey } : null).then(function () { if (gm.passCode || gm.clearanceKey) { MA.write({ gm: { userName: gm.userName || "GM", passCode: "", clearanceKey: "" } }); P.sync(); } });
  });
  window.addEventListener("pagehide", function () { clearSecrets(); });
  window.GMGate = { cachedAccounts: function () { return acctCache; }, lock: lock, mode: function () { return mode; }, unsaved: unsaved, renderAccounts: renderAccounts };
})();
