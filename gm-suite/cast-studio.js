/* Cast Studio (Wave 19 slice D). Mounts into #castMount. One tab per character: The Chief, Sofia Reyes and any field agents made in the Character Generator.
 *   Pictures  - idle / briefing / cold trail / caught, attached through GMArt (processed, size-checked)        -> CastStore (midnight_agency_cast_v1)
 *   Voice     - Kokoro voice + speed for baked clips, pitch + rate for the device-voice fallback, with a preview
 *   Lines     - the character's scripts with live checks (placeholders, length, 7-year-old words) and a baked / device-voice badge
 *   Triggers  - plot threads this character speaks
 *   Baking    - asks the companion server to run Kokoro for changed lines. Without Kokoro the lines stay pending and the game speaks them with
 *               the device voice and the "Comms Down" cue. Everything here saves as you go. */
(function () {
  "use strict";
  var D = window.Dialogue, CS = window.CastStore, PE = window.PlotEngine, VP = window.VoicePlayer, VC = window.VoiceCast, S = window.GMServer, mount = document.getElementById("castMount");
  if (!D || !CS || !mount) return;
  var cur = "chief", msg, voiceInfo = { clips: {}, pending: {}, known: false, kokoro: false, baking: false };
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v == null || v === false) return; if (k === "on") Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); }); else if (k === "text") e.textContent = v; else e.setAttribute(k, v === true ? "" : v); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function say(t) { if (msg) msg.textContent = t; }
  function roster() {
    var r = [{ id: "chief", name: "The Chief", kind: "chief" }, { id: "sofia", name: "Sofia Reyes", kind: "sofia" }];
    try { (window.CharacterStore ? window.CharacterStore.all() : []).forEach(function (c) { if (c.role === "agent" && c.id && /^[a-z0-9][a-z0-9_-]*$/.test(c.id) && c.id !== "sofia") r.push({ id: c.id, name: c.displayName || c.id, kind: "agent" }); }); } catch (e) {}
    return r;
  }
  // ---- which lines are baked? server when it is running, otherwise the index file shipped with the game
  function loadVoices() {
    var done = function (idx, kokoro, baking) { voiceInfo = { clips: {}, pending: {}, known: !!idx, kokoro: !!kokoro, baking: !!baking }; if (idx) { (idx.clips || []).forEach(function (k) { voiceInfo.clips[k] = 1; }); (idx.pending || []).forEach(function (k) { voiceInfo.pending[k] = 1; }); } };
    if (S && S.state.online && S.state.authed) return S.call("GET", "/api/voices").then(function (r) { if (r.status === 200 && r.json.ok) done({ clips: r.json.clips, pending: r.json.pending }, r.json.kokoro, r.json.baking); });
    if (!/^https?:$/.test(location.protocol)) return Promise.resolve();
    return fetch("../assets/audio/voices/index.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) done({ clips: Object.keys(j.clips || {}), pending: Object.keys(j.pending || {}) }, j.kokoro, false); }).catch(function () {});
  }
  function badge(role, text) {
    if (/\{\w+\}/.test(text)) return { t: "Device voice (this line has a name gap)", c: "#F59E0B" };
    var k = VP && VP.clipKey ? VP.clipKey(role, "en", text) : ""; if (!voiceInfo.known) return { t: "Baking status unknown", c: "" };
    if (voiceInfo.clips[k]) return { t: "Recorded voice", c: "#2DD4BF" };
    return { t: "Not recorded yet: device voice with Comms Down static", c: "#F59E0B" };
  }
  // ---- live checks for a spoken line: placeholders, length, and 7-year-old readability (the same rules the plot builder uses)
  function holders(t) { return (String(t).match(/\{\w+\}/g) || []).sort().join(","); }
  function checks(role, text, def) {
    var out = [], plain = String(text).replace(/\{\w+\}/g, "friend"), words = plain.trim().split(/\s+/).filter(Boolean).length;
    if (holders(text) !== holders(def)) out.push("keep the " + (holders(def) || "no") + " placeholder(s) from the original");
    if (words > 45) out.push("long for a spoken line (" + words + " words, aim for under 45)");
    if (PE) { var v = PE.validate({ id: "line-check", when: { event: "caseStart" }, payload: { speaker: role === "chief" ? "chief" : "sofia", text: plain } }, {}); v.errors.concat(v.warnings).forEach(function (w) { if (!/^long for a 7-year-old/.test(w) && !/placeholder/i.test(w)) out.push(w); }); }
    return out;
  }
  function lineRow(role, key, label, hint) {
    var def = D.DEFAULT_SCRIPTS[key], box = h("textarea", { rows: "3", "data-key": key, "aria-label": label, style: "width:100%;box-sizing:border-box;font:inherit" }), warn = h("small", { role: "status" }), tag = h("small", { "data-badge": key });
    box.value = D.SCRIPTS[key];
    function paint() { var c = checks(role, box.value, def), b = badge(role, box.value); warn.textContent = c.length ? "Check: " + c.join("; ") : "Reads well for a 7-year-old."; warn.style.color = c.length ? "#EF4444" : ""; tag.textContent = b.t; tag.style.color = b.c; }
    box.addEventListener("input", function () {
      var o = D.readOverrides(); o.scripts = o.scripts || {}; var v = box.value.trim(); if (v && v !== def) o.scripts[key] = v; else delete o.scripts[key]; D.saveOverrides(o); paint(); say("Saved.");
    });
    var reset = h("button", { type: "button", class: "btn", text: "Restore original", on: { click: function () { box.value = def; box.dispatchEvent(new Event("input")); } } });
    var hear = h("button", { type: "button", class: "btn", "data-act": "hear", text: "▶ Hear it (device voice)", on: { click: function () { preview(role, box.value.replace(/\{\w+\}/g, "friend")); } } });
    paint();
    return h("div", { class: "cs-line", "data-row": key, style: "margin:10px 0" }, [h("label", null, [h("b", { text: label }), hint ? h("span", { text: "  " + hint, style: "opacity:.7" }) : null, box]), warn, h("div", null, [tag]), h("div", { style: "display:flex;gap:8px;flex-wrap:wrap" }, [hear, reset])]);
  }
  function preview(role, text) {
    var syn = window.speechSynthesis; if (!syn || !text) { say("This browser has no device voice to preview with."); return; }
    var v = CS.voice(role), base = (VC && VC.CAST[role] && VC.CAST[role].speech) || {}, u = new SpeechSynthesisUtterance(text);
    u.pitch = v.pitch || base.pitch || 1; u.rate = v.rate || base.rate || 1; u.lang = base.lang || "en-US"; syn.cancel(); syn.speak(u); say("Playing with the device voice. Recorded clips sound different from this preview.");
  }
  function setRole(id, fn) { var o = CS.read(); o.roles[id] = o.roles[id] || { portraits: {}, voice: {} }; fn(o.roles[id]); CS.write(o); }

  // ---- sections
  function pictures(r) {
    var cur0 = CS.role(r.id), grid = h("div", { style: "display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px" });
    CS.MOODS.forEach(function (m) {
      var pick = window.GMArt ? window.GMArt.picker("portrait", { name: r.id + "-" + m, value: cur0.portraits[m] || "", label: r.name + " - " + CS.MOOD_LABELS[m], onChange: function (ref) { setRole(r.id, function (x) { if (ref) x.portraits[m] = ref; else delete x.portraits[m]; }); say(ref ? "Saved the " + m + " picture." : "Removed the " + m + " picture."); } }) : h("div", { text: "Picture tools did not load." });
      grid.appendChild(h("div", { "data-mood": m, style: "border:1px solid var(--border);border-radius:8px;padding:8px" }, [h("b", { text: CS.MOOD_LABELS[m] }), pick]));
    });
    return h("details", { open: "" }, [h("summary", { text: "Pictures (" + CS.MOODS.length + " moods)" }), h("div", { class: "hint-note", text: "Leave a mood empty and the game keeps the drawn face. A missing mood uses the Idle picture." }), grid]);
  }
  function voice(r) {
    var base = (VC && VC.CAST[r.id]) || null, v = CS.voice(r.id), kv = base ? base.kokoro : { voice: "af_heart", speed: 1 }, sp = base ? base.speech : { pitch: 1, rate: 1 };
    function range(id, label, lo, hi, val, key) {
      var out = h("output", { text: String(val) }), i = h("input", { type: "range", id: id, min: lo, max: hi, step: "0.01", value: val, "aria-label": label });
      i.addEventListener("input", function () { out.textContent = i.value; setRole(r.id, function (x) { x.voice[key] = Number(i.value); }); say("Saved."); });
      return h("label", { style: "display:block;margin:6px 0" }, [h("span", { text: label + " " }), i, " ", out]);
    }
    var sel = h("select", { id: "csKokoro" }, CS.KOKORO_VOICES.map(function (x) { return h("option", { value: x, text: x }); })); sel.value = v.kokoro || kv.voice;
    sel.addEventListener("change", function () { setRole(r.id, function (x) { x.voice.kokoro = sel.value; }); say("Saved. Press 'Re-record all' to bake the new voice."); });
    var reset = h("button", { type: "button", class: "btn", id: "csVoiceReset", text: "Restore voice", on: { click: function () { setRole(r.id, function (x) { x.voice = {}; }); render(); say("Voice restored."); } } });
    return h("details", null, [h("summary", { text: "Voice" }), h("div", { class: "hint-note", text: "Kokoro voice and speed are used when clips are baked. Pitch and rate are used by the device voice for any line that is not recorded yet." }),
      h("label", { style: "display:block;margin:6px 0" }, [h("span", { text: "Kokoro voice " }), sel]), range("csSpeed", "Speed", 0.7, 1.3, v.speed || kv.speed, "speed"), range("csPitch", "Device pitch", 0.6, 1.4, v.pitch || sp.pitch, "pitch"), range("csRate", "Device rate", 0.7, 1.3, v.rate || sp.rate, "rate"),
      h("div", { style: "display:flex;gap:8px;flex-wrap:wrap" }, [h("button", { type: "button", class: "btn", id: "csPreview", text: "▶ Preview", on: { click: function () { preview(r.id, r.id === "chief" ? "Welcome to the Midnight Agency, Agent." : "Hi, I'm Sofia. Let's solve this together!"); } } }), reset])]);
  }
  function lines(r) {
    var re = r.id === "chief" ? /^chief/ : /^sofia/, keys = Object.keys(D.SCRIPT_LABELS).filter(function (k) { return re.test(k); });
    return h("details", null, [h("summary", { text: "Lines (" + keys.length + ")" }), h("div", { class: "hint-note", text: "Each box says when the line is used. Edits save at once and are checked for placeholders, length and hard words." })].concat(keys.map(function (k) { return lineRow(r.id, k, D.SCRIPT_LABELS[k][0], D.SCRIPT_LABELS[k][1]); })));
  }
  function triggers(r) {
    var plots = PE ? PE.load().plots.filter(function (p) { return (p.payload || {}).speaker === r.id; }) : [], EV = {}; (PE ? PE.EVENTS : []).forEach(function (e) { EV[e] = e; });
    var list = plots.length ? plots.map(function (p) { return h("li", { "data-plot": p.id, text: (p.title || p.id) + " - when: " + p.when.event + (p.when.placeId ? " at " + p.when.placeId : "") }); }) : [h("li", { text: "No plot threads use this character yet." })];
    return h("details", null, [h("summary", { text: "Triggers (" + plots.length + " plot thread" + (plots.length === 1 ? "" : "s") + ")" }), h("ul", { id: "csTriggers" }, list),
      h("button", { type: "button", class: "btn", id: "csGoPlots", text: "Open Plot threads", on: { click: function () { if (window.PlotBuilder) window.PlotBuilder.showTab("plots"); var p = document.getElementById("plotPanel"); if (p && p.scrollIntoView) p.scrollIntoView(); } } })]);
  }
  function baking(r) {
    var online = S && S.state.online && S.state.authed, log = h("pre", { id: "csBakeLog", style: "white-space:pre-wrap;font-size:12px" });
    var role = r.id === "chief" || r.id === "sofia" ? r.id : null;
    function go(force) {
      if (!online) { log.textContent = "The companion server is not running (or you are not logged in to it), so nothing can be baked from here.\nOn a computer with Kokoro: node scripts/generate-voice-clips.mjs" + (role ? " --only " + role : "") + (force ? " --force" : "") + "\nYour edited lines and voice settings are used by the game's device voice until then."; return; }
      log.textContent = "Baking... this can take a few minutes."; var b = [].slice.call(box.querySelectorAll("button")); b.forEach(function (x) { x.disabled = true; });
      S.call("POST", "/api/voices/bake", { overrides: D.readOverrides(), cast: CS.read(), only: role, force: !!force }, 10 * 60 * 1000).then(function (res) {
        b.forEach(function (x) { x.disabled = false; });
        if (res.status === 200) { log.textContent = (res.json.ok ? "Done. " : "Finished with a problem. ") + res.json.clipCount + " recorded, " + res.json.pendingCount + " still pending." + (res.json.kokoro ? "" : "\nKokoro is not installed on the server's computer, so no audio was recorded. The game will use the device voice with the Comms Down cue.") + "\nNext: node scripts/build-sw-manifest.mjs so new clips are cached offline.\n" + (res.json.log || ""); loadVoices().then(render); }
        else log.textContent = res.json && res.json.reason ? "Could not bake: " + res.json.reason : "Could not bake right now.";
      });
    }
    var box = h("div", { id: "csBake" }, [h("div", { class: "hint-note", text: online ? "Server connected" + (voiceInfo.kokoro ? ": Kokoro is ready." : ": Kokoro is not installed there, lines will stay on the device voice.") : "Local mode: no server. Use the command shown after pressing a button." }),
      h("div", { style: "display:flex;gap:8px;flex-wrap:wrap" }, [h("button", { type: "button", class: "mint", id: "csBakeNew", text: "Bake new and changed lines", on: { click: function () { go(false); } } }), h("button", { type: "button", class: "btn", id: "csBakeAll", text: "Re-record all (after a voice change)", on: { click: function () { go(true); } } })]), log]);
    return h("details", null, [h("summary", { text: "Recorded voice (Kokoro)" }), box]);
  }
  function render() {
    mount.innerHTML = ""; msg = h("div", { class: "hint-note", role: "status", "aria-live": "polite", id: "csMsg" });
    var r0 = roster(); if (!r0.some(function (x) { return x.id === cur; })) cur = "chief"; var r = r0.filter(function (x) { return x.id === cur; })[0];
    mount.appendChild(h("div", { role: "tablist", style: "display:flex;gap:8px;flex-wrap:wrap;margin:6px 0" }, r0.map(function (x) { return h("button", { type: "button", class: x.id === cur ? "mint" : "sec", role: "tab", "data-cast": x.id, "aria-selected": String(x.id === cur), text: x.name, on: { click: function () { cur = x.id; render(); } } }); })));
    mount.appendChild(pictures(r)); mount.appendChild(voice(r));
    if (r.kind === "agent") mount.appendChild(h("div", { class: "hint-note", text: "This agent's own lines are edited in the Character Generator (Plot Threads & Syndicates, Crew tab). Their pictures and voice are set here." }));
    else mount.appendChild(lines(r));
    mount.appendChild(triggers(r)); mount.appendChild(baking(r)); mount.appendChild(msg);
  }
  loadVoices().then(render, render); render();
  window.CastStudio = { show: function (id) { cur = id; render(); }, refresh: function () { cur = "chief"; loadVoices().then(render, render); render(); }, reset: function () { cur = "chief"; mount.innerHTML = ""; } };
})();
