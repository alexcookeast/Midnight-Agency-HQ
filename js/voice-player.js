/* Midnight Agency - voice player (Wave 17).
 * say({role, agentId, text, lang, suspectId}): plays a pre-baked clip from assets/audio/voices (index.json) when one exists,
 * ducking the ambience while it plays. If the clip is missing or fails it falls back to speechSynthesis, framed in-world as field
 * interference: a short comm-static cue plus a "COMMS DEGRADED" flag (see onDegraded). cancel() flushes anything stale at once. */
(function (global) {
  "use strict";
  var BASE = "assets/audio/voices/", INDEX = null, cur = null, token = 0, degraded = false, degTimer = null, listeners = [], speaking = false, spkListeners = [], last = { source: null, key: null, text: null };
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function norm(t) { return String(t || "").replace(/\s+/g, " ").trim(); }
  // stable lookup key: the generator script computes the same one
  function clipKey(role, lang, text) { return role + "-" + hash(role + "|" + String(lang || "en") + "|" + norm(text)).toString(36); }
  function setIndex(idx) { INDEX = idx && idx.clips ? idx.clips : (idx || {}); }
  function loadIndex() {
    if (INDEX || typeof fetch !== "function") return Promise.resolve(INDEX || {});
    return fetch(BASE + "index.json").then(function (r) { if (!r.ok) throw new Error("no index"); return r.json(); }).then(function (j) { setIndex(j); return INDEX; }).catch(function () { INDEX = INDEX || {}; return INDEX; });
  }
  function duck(on) { try { if (global.Ambience && global.Ambience.setSpeaking) global.Ambience.setSpeaking(!!on); } catch (e) {} }
  function setDegraded(on, holdMs) {
    clearTimeout(degTimer);
    if (on && holdMs) degTimer = setTimeout(function () { setDegraded(false); }, holdMs);
    if (on === degraded) return; degraded = on;
    listeners.forEach(function (f) { try { f(on); } catch (e) {} });
  }
  // Wave 39.1: "speaking" is true from the moment a line starts until it ends or is cut; Sofia's window draws her waveform from it.
  function setSpeaking(on) { on = !!on; if (on === speaking) return; speaking = on; spkListeners.forEach(function (f) { try { f(on); } catch (e) {} }); }
  function cancel() {
    token += 1;
    if (cur) { try { cur.pause(); cur.removeAttribute && cur.removeAttribute("src"); } catch (e) {} cur = null; }
    try { if (global.speechSynthesis) global.speechSynthesis.cancel(); } catch (e) {}
    duck(false); setDegraded(false); setSpeaking(false); last.source = null;
  }
  function pickVoice(opts, profile) {
    var CA = global.CommsAudio, synth = global.speechSynthesis, voices = (synth && synth.getVoices && synth.getVoices()) || [], sp = profile.speech || {}, out = { voice: null, pitch: sp.pitch || 1, rate: sp.rate || 1, lang: sp.lang || "en-US" };
    if (profile.role === "suspect") {
      var pre = String(sp.lang || "en").toLowerCase().split("-")[0], v = profile.native ? voices.filter(function (x) { return String(x.lang || "").toLowerCase().indexOf(pre) === 0; })[0] : null;
      if (v) { out.voice = v; out.lang = v.lang; out.matched = true; return out; }
      // no installed voice for that language: speak the English subtitle in a clean English voice instead of mangling the native words
      var en = voices.filter(function (x) { return /^en/i.test(x.lang || ""); })[0]; out.lang = "en-US"; if (en) { out.voice = en; out.lang = en.lang; }
      return out;
    }
    if (CA && CA.voiceFor) {
      var plan = CA.voiceFor(opts.agentId || profile.role, voices, opts.prefer || sp.prefer || [], null), t = CA.tuneFor ? CA.tuneFor({ pitch: sp.pitch || 1, rate: sp.rate || 1 }, plan) : { pitch: sp.pitch, rate: sp.rate };
      out.voice = plan && plan.voice || null; out.pitch = t.pitch; out.rate = t.rate; out.lang = (out.voice && out.voice.lang) || "en-US";
    }
    return out;
  }
  function speechFallback(t, opts, profile, why) {
    if (t !== token) return;
    var synth = global.speechSynthesis; last.source = "speech"; last.why = why || "no-clip";
    try { if (global.CommsAudio && global.CommsAudio.staticBurst) global.CommsAudio.staticBurst(); } catch (e) {}
    var hold = 2800 + norm(opts.text).length * 75; setDegraded(true, hold); setSpeaking(true);
    if (!synth) return;
    try {
      var p = pickVoice(opts, profile), say = profile.role === "suspect" && !p.matched && opts.altText ? opts.altText : opts.text, u = new global.SpeechSynthesisUtterance(say);
      if (p.voice) u.voice = p.voice; u.pitch = p.pitch; u.rate = p.rate; u.lang = p.lang;
      u.onend = u.onerror = function () { if (t === token) { setDegraded(true, 1800); setSpeaking(false); } };
      synth.speak(u);
    } catch (e) {}
  }
  function say(opts) {
    if (!opts || !opts.text) return 0;
    cancel(); var t = token, lang = opts.lang || "en", profile = global.VoiceCast ? global.VoiceCast.profileFor(opts.role || "sofia", lang, opts.suspectId) : { role: opts.role, speech: {}, native: true };
    var bakedText = profile.role === "suspect" && !profile.native && opts.altText ? opts.altText : opts.text, bakedLang = profile.role === "suspect" && !profile.native ? "en" : lang;
    var k = clipKey(opts.role || "sofia", bakedLang, bakedText), file = INDEX && INDEX[k]; last.key = k; last.text = opts.text; last.role = opts.role || "sofia";
    if (!file) { speechFallback(t, opts, profile, "no-clip"); return t; }
    try {
      var a = new global.Audio(BASE + (typeof file === "string" ? file : file.file)); cur = a; last.source = "clip"; a.volume = 1;
      var done = function () { if (t !== token) return; cur = null; duck(false); setSpeaking(false); last.source = "clip-done"; };
      a.onended = done;
      a.onerror = function () { if (t !== token) return; cur = null; duck(false); speechFallback(t, opts, profile, "load-error"); };
      duck(true); setSpeaking(true);
      var pr = a.play(); if (pr && pr.catch) pr.catch(function () { if (t !== token) return; cur = null; duck(false); speechFallback(t, opts, profile, "play-blocked"); });
    } catch (e) { duck(false); speechFallback(t, opts, profile, "exception"); }
    return t;
  }
  global.VoicePlayer = { say: say, cancel: cancel, clipKey: clipKey, setIndex: setIndex, loadIndex: loadIndex, degraded: function () { return degraded; }, speaking: function () { return speaking; }, current: function () { return { speaking: speaking, role: last.role || null, text: speaking ? last.text : null }; }, onSpeaking: function (f) { spkListeners.push(f); }, onDegraded: function (f) { listeners.push(f); }, state: function () { return { source: last.source, key: last.key, text: last.text, why: last.why, degraded: degraded, playing: !!cur, indexed: INDEX ? Object.keys(INDEX).length : 0 }; }, BASE: BASE };
  if (typeof module !== "undefined" && module.exports) module.exports = global.VoicePlayer;
  if (typeof window !== "undefined" && typeof document !== "undefined") loadIndex();
})(typeof window !== "undefined" ? window : globalThis);
