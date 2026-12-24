/* Phone-call screen for CallScript. Ring cue, line hum, a talking caller (CommsAudio speech + live captions, pulsing
   sketch avatar), then big reply buttons AND a voice button. Voice is optional; buttons always work.
   If no one answers within the listening window the call waits (it never hangs up on a child).
   open({ script, ring, sound, onEnd(session, effectsText[]), deps, host }) -> { close(), session, el } */
(function (global) {
  "use strict";
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "class") n.className = attrs[k]; else if (k === "on") Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); }); else n.setAttribute(k, attrs[k]); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  // The Chief and Sofia are drawn in the same style as the suspects (Open Peeps), not the old flat sketch.
  var STAFF = {
    chief: { seed: "chief", appearance: { hairStyle: "short-cropped", hairColor: "silver-gray", complexion: "tan", eyeColor: "gray", facialHair: "walrus-mustache" }, wardrobe: { outfit: "tailored-suit" }, expression: "Serious" },
    sofia: { seed: "sofia", appearance: { hairStyle: "ponytail-bun", hairColor: "dark-brown", complexion: "olive", eyeColor: "brown" }, wardrobe: { outfit: "field-vest" }, expression: "Driven" }
  };
  function staffFace(who, size) {
    var look = STAFF[String(who || "").toLowerCase()], OP = global.OpenPeeps; if (!look || !OP || !OP.available()) return null;
    var r = OP.recipeFor({ id: look.seed, appearance: look.appearance, wardrobe: look.wardrobe }); r.expression = look.expression; r.facing = 1; r.tilt = 0;
    var box = h("span", { class: "staff-face", "data-who": look.seed }); box.innerHTML = OP.compose(r);
    if (size) { box.style.width = box.style.height = size + "px"; }
    return box;
  }
  global.StaffFace = staffFace;
  function open(o) {
    var CS = global.CallScript, CA = global.CommsAudio, VI = global.VoiceInput, SO = global.SketchOverlay;
    var s = CS.start(o.script), caller = o.script.caller, sound = o.sound !== false, closed = false, listening = false, ringTimer = null;
    var veil = h("div", { class: "veil callveil", id: "callVeil", role: "dialog", "aria-label": "Phone call with " + caller.name });
    (o.host || document.body).appendChild(veil);

    function close(finished) {
      if (closed) return; closed = true; clearTimeout(ringTimer);
      try { if (CA) CA.stop(); if (VI) VI.cancel(); } catch (e) {}
      veil.remove();
      if (o.onEnd) o.onEnd(s, finished ? s.fx || [] : []);
    }
    function castVoice() { var v = window.CastStore ? window.CastStore.voice(String(caller.portrait || "").toLowerCase()) : null, r = {}; if (v && v.pitch) r.pitch = v.pitch; if (v && v.rate) r.rate = v.rate; return r; }
    function avatar(speaking) {
      var CS0 = window.CastStore, pic = CS0 && CS0.portrait(String(caller.portrait || "").toLowerCase(), caller.mood || "briefing");
      if (pic) { var im = h("img", { class: "cast-face call", src: pic, alt: caller.name || "" }); im.addEventListener("error", function () { im.replaceWith(h("span", { class: "mug" }, caller.badge || "HQ")); }); return im; }
      var drawn = staffFace(caller.portrait);
      if (drawn) return drawn;
      var node = SO && SO.node ? SO.node(caller.profile || { portrait: caller.portrait || caller.name, displayName: caller.name }, { size: 96, frame: caller.frame || "call", label: caller.name, layers: caller.layers || [], breathe: true }) : h("span", { class: "mug" }, caller.badge || "HQ");
      if (speaking && node.setSpeaking) node.setSpeaking(true);
      return node;
    }
    function ring() {
      var n = 0;
      function once() { if (closed) return; if (sound && CA) CA.chime(caller.voice && caller.voice.ring); if (++n < 3) ringTimer = setTimeout(once, 1700); }
      veil.innerHTML = "";
      veil.appendChild(h("div", { class: "sheet callsheet" }, [
        h("div", { class: "mute" }, "Incoming call"), h("h1", null, caller.name), h("div", { class: "callbadge" }, caller.badge || "HQ"),
        h("div", { class: "row", style: "justify-content:center;gap:12px" }, [
          h("button", { class: "btn pink", id: "callAnswer", on: { click: function () { clearTimeout(ringTimer); talk(); } } }, "Answer"),
          h("button", { class: "btn", id: "callLater", on: { click: function () { close(false); } } }, "Later")])]));
      once();
    }
    function talk() {
      if (closed) return;
      var n = s.script.nodes[s.at], text = CS.say(s), cap = h("div", { class: "callcap", id: "callCap", "aria-live": "polite" }, text);
      var av = avatar(true), wave = h("canvas", { class: "callwave", width: "420", height: "60" });
      veil.innerHTML = "";
      var sheet = h("div", { class: "sheet callsheet", id: o.sheetId || "callSheet" }, [
        h("div", { class: "row", style: "gap:14px;align-items:center" }, [av, h("div", null, [h("div", { class: "mute" }, o.outgoing ? "You called · connected" : "On the line"), h("h1", { style: "margin:0" }, caller.name)])]),
        wave, cap, h("div", { id: "callReplies" })]);
      veil.appendChild(sheet); showReplies();   // answers are tappable straight away; a child never has to wait out the speech
      var ended = function () { if (closed) return; if (av.setSpeaking) av.setSpeaking(false); if (s.ended) setTimeout(finish, 500); };   // last line done: hang up by itself
      var guard = setTimeout(ended, 600 + text.length * 90);                                   // never hang if audio does not call back
      if (sound && CA) { try { CA.play({ id: o.script.id + ":" + s.at, body: text, voice: Object.assign({}, caller.voice, castVoice(), o.gender ? { gender: o.gender } : {}), voiceSeed: o.voiceId || caller.voiceId || caller.characterId || caller.portrait || caller.name }, { canvas: wave, mode: "live", onEnd: function () { clearTimeout(guard); ended(); } }); } catch (e) { clearTimeout(guard); ended(); } }
      else { clearTimeout(guard); setTimeout(ended, 250); }
    }
    function showReplies() {
      var box = veil.querySelector("#callReplies"); if (!box || closed) return;
      if (s.ended) { box.innerHTML = ""; box.appendChild(h("button", { class: "btn pink", id: "callEnd", on: { click: function () { finish(); } } }, "Hang up")); return; }
      var status = h("div", { class: "mute", id: "callVoiceMsg", "aria-live": "polite" }, "Tap an answer" + (Features.on("mic") && VI && VI.supported() ? " or press Speak." : "."));
      var btns = CS.replies(s).map(function (r) { return h("button", { class: "btn callreply", "data-reply": r.id, id: (o.idPrefix || "call") + r.id.charAt(0).toUpperCase() + r.id.slice(1), on: { click: function () { pick(r.id, "tap"); } } }, r.label); });
      var mic = h("button", { class: "btn gold", id: "callMic", "aria-label": "Answer by voice", on: { click: function () { listen(status, mic); } } }, "Speak");
      if (!VI || !VI.supported()) { mic.setAttribute("disabled", ""); mic.title = VI ? VI.reasonText("unsupported") : ""; }
      box.innerHTML = ""; [].concat(btns, Features.on("mic") ? [mic, status] : [status]).forEach(function (b) { box.appendChild(b); });
    }
    function listen(status, mic) {
      if (listening || closed) return; listening = true; mic.textContent = "Listening…"; mic.classList.add("on");
      VI.listen(CS.intents(s), { ms: (s.script.nodes[s.at].listenMs) || 7000, onHeard: function (t) { status.textContent = "I heard: " + t; } }).then(function (r) {
        listening = false; if (closed) return; mic.textContent = "Speak"; mic.classList.remove("on");
        if (r.ok) pick(r.id, "voice"); else status.textContent = VI.reasonText(r.reason);   // the buttons are still right there
      });
    }
    function pick(id, via) {
      if (closed) return; var r = CS.choose(s, id); if (!r.ok) return;
      s.lastVia = via; s.fx = (s.fx || []); if (CA && sound) CA.sfx("click");
      if (!r.reply.next) finish(); else talk();
    }
    function finish() { close(true); }
    if (o.ring) ring(); else talk();
    return { close: function () { close(false); }, session: s, el: veil };
  }
  global.CallUI = { open: open };
})(typeof window !== "undefined" ? window : globalThis);
