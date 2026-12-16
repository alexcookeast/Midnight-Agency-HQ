/* Rive hook (Wave 33): the one place the game learns about Rive rigs. Nothing here costs anything until a rig is registered.
   - register({ sofia: "./assets/rive/sofia.riv" })  local files only (relative paths or blob: URLs; never another site)
   - load()    resolves the Rive runtime, or null. With no rigs registered it does not fetch anything. Failure is silent.
   - The runtime (rive.js + rive.wasm, MIT, ~0.8 MB) is NOT in the offline bundle yet: put the two files in assets/rive/ when the first .riv ships
     (or call setDir("./lab/vendor/rive/") in the lab harness). It loads from there only, never from a CDN.
   - Rigs are driven by CharacterRig (js/character-rig.js): state machine "Character", number input "state" 0 idle, 1 walk, 2 scan, 3 caught. */
(function (g) {
  "use strict";
  var regs = {}, dir = "./assets/rive/", pending = null, done = false;
  function localOnly(u) { u = String(u || ""); return /^blob:/.test(u) || (/^(\.{0,2}\/)?[\w\-./]+$/.test(u) && !/^[a-z][a-z0-9+.-]*:/i.test(u) && u.indexOf("//") !== 0); }
  function register(map) { Object.keys(map || {}).forEach(function (k) { if (localOnly(map[k]) && /(\.riv$|^blob:)/.test(map[k])) regs[k] = map[k]; }); return api; }
  function unregister(k) { delete regs[k]; }
  function url(k) { return regs[k] || null; }
  function setDir(d) { if (localOnly(d) && /\/$/.test(d)) { dir = d; pending = null; done = false; } return api; }
  function has() { return Object.keys(regs).length > 0; }
  function ready(RV) { try { if (RV && RV.RuntimeLoader && RV.RuntimeLoader.setWasmUrl) RV.RuntimeLoader.setWasmUrl(dir + "rive.wasm"); } catch (e) {} return RV || null; }
  function load() {
    if (g.rive) return Promise.resolve(ready(g.rive));
    if (!has() || !g.document) return Promise.resolve(null);                    // nothing registered: no request is made
    if (pending) return pending;
    pending = new Promise(function (resolve) {
      var s = g.document.createElement("script"); s.async = true; s.src = dir + "rive.js";
      s.onload = function () { done = true; resolve(ready(g.rive)); };
      s.onerror = function () { resolve(null); };
      g.document.head.appendChild(s);
    });
    return pending;
  }
  var api = { register: register, unregister: unregister, url: url, has: has, load: load, setDir: setDir, dir: function () { return dir; }, loaded: function () { return !!g.rive; }, STATES: ["idle", "walk", "scan", "caught"] };
  if (typeof module === "object" && module.exports) module.exports = api; else g.RiveHook = api;
})(typeof window !== "undefined" ? window : globalThis);
