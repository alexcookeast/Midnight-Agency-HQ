/* Companion-server client for the GM Suite (Wave 19 slice B). Everything resolves; nothing throws.
 * detect() says whether a companion server is answering on this origin. If not, the GM Suite stays in Local Offline Mode (Unverified). */
(function (global) {
  "use strict";
  var state = { online: false, authed: false, user: null };
  function call(method, path, body, ms) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null, t = ctl && setTimeout(function () { ctl.abort(); }, ms || 3000);
    var opts = { method: method, credentials: "same-origin", headers: { "X-MA-GM": "1" }, signal: ctl ? ctl.signal : undefined };
    if (body != null) { opts.headers["Content-Type"] = "application/json"; opts.body = JSON.stringify(body); }
    return fetch(path, opts).then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { clearTimeout(t); return { status: r.status, json: j || {} }; }); }).catch(function () { clearTimeout(t); return { status: 0, json: {} }; });
  }
  function detect() {
    if (!/^https?:$/.test(location.protocol)) { state.online = false; return Promise.resolve(state); }
    return call("GET", "/api/health", null, 1500).then(function (r) { state.online = r.status === 200 && r.json.name === "midnight-agency-companion"; state.authed = !!(state.online && r.json.authed); return state; });
  }
  function login(c) { return call("POST", "/api/session/login", c).then(function (r) { state.authed = r.status === 200 && r.json.ok; state.user = state.authed ? r.json.user : null; return { ok: state.authed, wait: r.json.wait || 0, offline: r.status === 0, status: r.status }; }); }
  function logout() { state.authed = false; state.user = null; return state.online ? call("POST", "/api/session/logout") : Promise.resolve(); }
  global.GMServer = { state: state, call: call, detect: detect, login: login, logout: logout };
})(window);
