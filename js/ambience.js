/* Midnight Agency - background music with auto-ducking (Wave 4; the generated city sounds and synth loop were removed in Wave 60).
 * The only audio here is the recorded tracks, one set per mood (assets/audio/music/, cached for offline play). Nothing is synthesised:
 * if a track cannot load, the next one for that mood is tried, and otherwise that mood is simply quiet.
 *
 * Graph: track -> player gain -> musicTrim (user music volume) -> musicDuck (ducking for speech) -> master -> destination
 * Respects the desk's Sound switch (setEnabled). Every entry point is safe with no AudioContext (headless). */
(function (global) {
  "use strict";
  var MUSIC_KEY = "ma_music", VOL_KEY = "ma_volumes";
  // Automatic ducking multipliers (1 = untouched).
  var DUCK = { musicSpeech: 0.28, music: 1 };
  var DEFAULT_VOL = { master: 0.9, music: 0.55, ambience: 0.6 };   // "ambience" is the saved key for the effects volume

  // ---- pure helpers (unit-tested) -----------------------------------------------------------------
  // Target gain of the ducking stage: music is only ever lowered for speech. Volumes (user trims) are a separate node.
  function levels(st) {
    var on = st.enabled !== false;
    return { music: on && st.music ? (st.speaking ? DUCK.musicSpeech : DUCK.music) : 0 };
  }
  function clamp01(v, d) { v = Number(v); return isFinite(v) ? Math.max(0, Math.min(1, v)) : d; }

  // ---- audio graph -----------------------------------------------------------------------------------
  var ctx = null, master = null, musicTrim = null, musicDuck = null, musicRunning = false;
  var vol = readVol();
  var st = { enabled: true, music: readMusic(), speaking: false };
  var speakWatch = 0, patched = false, lastTarget = null;
  function readMusic() { try { return global.localStorage.getItem(MUSIC_KEY) !== "off"; } catch (e) { return true; } }
  function readVol() {
    var v = { master: DEFAULT_VOL.master, music: DEFAULT_VOL.music, ambience: DEFAULT_VOL.ambience };
    try { var j = JSON.parse(global.localStorage.getItem(VOL_KEY) || "null"); if (j) { v.master = clamp01(j.master, v.master); v.music = clamp01(j.music, v.music); v.ambience = clamp01(j.ambience, v.ambience); } } catch (e) {}
    return v;
  }
  function saveVol() { try { global.localStorage.setItem(VOL_KEY, JSON.stringify(vol)); } catch (e) {} }
  function node(g, v) { g.gain.value = v; return g; }
  function getCtx() {
    if (ctx) return ctx;
    try {
      var C = global.AudioContext || global.webkitAudioContext; if (!C) return null;
      ctx = (global.CommsAudio && global.CommsAudio.audioContext && global.CommsAudio.audioContext()) || new C();
      if (!ctx) return null;
      master = node(ctx.createGain(), vol.master); master.connect(ctx.destination);
      musicTrim = node(ctx.createGain(), vol.music); musicDuck = node(ctx.createGain(), 0); musicTrim.connect(musicDuck); musicDuck.connect(master);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function resume() { try { if (ctx && ctx.state === "suspended" && ctx.resume) ctx.resume(); } catch (e) {} }
  function ramp(param, v, tc) { try { param.cancelScheduledValues(ctx.currentTime); param.setTargetAtTime(v, ctx.currentTime, tc); } catch (e) {} }
  // Duck quickly under speech, recover slowly afterwards.
  function apply(tc) {
    if (!ctx) return; var L = levels(st); lastTarget = L.music;
    ramp(musicDuck.gain, L.music, tc || (st.speaking ? 0.1 : 0.7));
  }

  // ---- moods: which recorded set plays
  var MOODS = { investigate: { label: "Investigation" }, pursuit: { label: "Pursuit" }, cold: { label: "Cold trail" }, solved: { label: "Case solved" } };
  var MOOD_NAMES = Object.keys(MOODS), XFADE_S = 1.6;
  // What the desk is doing -> which mood plays. Pure, so it is unit-tested.
  function moodFor(sit) {
    sit = sit || {};
    if (sit.solved) return "solved";
    if (sit.counter || sit.finale) return "pursuit";
    if (sit.reading) return "investigate";                // Factbook / Dossier / brief open: calm, thinking music
    if (sit.hot) return "pursuit";
    if (sit.cold) return "cold";
    return "investigate";
  }
  function moodPlan(name) { var n = MOODS[name] ? name : "investigate"; return { name: n, label: MOODS[n].label, tracks: MOOD_TRACKS[n] }; }
  var mood = "investigate";
  function setMood(name, opts) {
    if (!MOODS[name]) return mood; if (name === mood && !(opts && opts.force)) return mood;
    mood = name; if (musicRunning) playMood();
    return mood;
  }

  // ---- Wave 44: recorded music, one set of tracks per mood. Music by Eric Matyas (www.soundimage.org); credited in Settings.
  // Each mood keeps its own player, so a return to a mood carries on where it left off (a solved case always starts from the top),
  // and a mood change is a short crossfade. The gains even out the tracks' loudness. If a file cannot load, the next one in the set is tried.
  var MOOD_TRACKS = {
    investigate: [["Corporate-Espionage_Looping", 0.42], ["Technoscape", 0.87], ["City-of-Tomorrow", 0.38]],
    pursuit:     [["Retro-80s-Technology", 1.13]],
    cold:        [["Digital-Sunset_Looping", 0.46]],
    solved:      [["Young-Visionaries_Looping", 0.44]]
  };
  var tracks = { players: {}, current: null };
  function player(name) {
    var p = tracks.players[name]; if (p) return p;
    if (!ctx || !global.Audio || !ctx.createMediaElementSource) return null;
    try {
      var list = MOOD_TRACKS[name], el = new global.Audio(), g = ctx.createGain();
      p = tracks.players[name] = { el: el, gain: g, ix: 0, failed: false, errors: 0, stopTimer: 0 };
      ctx.createMediaElementSource(el).connect(g); g.gain.value = 0; g.connect(musicTrim);
      el.preload = "auto"; el.loop = list.length === 1;
      el.addEventListener("ended", function () { p.ix = (p.ix + 1) % list.length; load(name); if (tracks.current === name) play(name); });
      el.addEventListener("error", function () {
        p.errors += 1; if (p.errors >= list.length) { p.failed = true; return; }
        p.ix = (p.ix + 1) % list.length; load(name); if (tracks.current === name) play(name);
      });
      load(name);
    } catch (e) { p = tracks.players[name] = { el: null, failed: true }; }
    return p;
  }
  function load(name) { tracks.players[name].el.src = "assets/audio/music/" + MOOD_TRACKS[name][tracks.players[name].ix][0] + ".mp3"; }
  function play(name) {
    var p = tracks.players[name]; if (!p || p.failed) return;
    var pr = p.el.play(); if (pr && pr.catch) pr.catch(function () {});       // blocked until the first tap: unlock() tries again
  }
  function fade(p, to) { var t = ctx.currentTime; try { p.gain.gain.cancelScheduledValues(t); p.gain.gain.setTargetAtTime(to, t, XFADE_S / 4); } catch (e) {} }
  function rest(p) { fade(p, 0); clearTimeout(p.stopTimer); p.stopTimer = setTimeout(function () { p.el.pause(); }, XFADE_S * 1000); }
  function playMood() {
    var p = player(mood);
    Object.keys(tracks.players).forEach(function (n) { var other = tracks.players[n]; if (n !== mood && other.el) rest(other); });
    tracks.current = mood; if (!p || p.failed) return;
    clearTimeout(p.stopTimer); if (mood === "solved" && p.el.paused) { try { p.el.currentTime = 0; } catch (e) {} }
    fade(p, MOOD_TRACKS[mood][p.ix][1]); play(mood);
  }
  // True while a recorded track is carrying the current mood.
  function recorded() { var p = tracks.players[mood]; return !!(p && !p.failed && p.el && !p.el.paused); }
  function startMusic() {
    if (!getCtx()) return;
    resume();                                                       // a gesture may arrive after the context was created: always try to wake it
    musicRunning = true; playMood(); apply();
  }
  function stopMusic() { musicRunning = false; Object.keys(tracks.players).forEach(function (n) { var p = tracks.players[n]; if (p.el) { clearTimeout(p.stopTimer); p.el.pause(); } }); apply(); }
  function setMusic(on) {
    st.music = !!on; try { global.localStorage.setItem(MUSIC_KEY, st.music ? "on" : "off"); } catch (e) {}
    if (st.music && st.enabled) startMusic(); else stopMusic();
    return st.music;
  }
  function setEnabled(on) {
    st.enabled = !!on;
    if (!st.enabled) { stopMusic(); if (ctx) apply(0.1); } else if (st.music) startMusic(); else apply();
    return st.enabled;
  }
  // Volumes: master / music / ambience (effects, applied by CommsAudio), each 0..1, remembered. Ducking keeps working on top.
  function setVolume(which, v) {
    if (!(which in vol)) return null; vol[which] = clamp01(v, vol[which]); saveVol();
    var g = which === "master" ? master : which === "music" ? musicTrim : null;
    if (ctx && g) ramp(g.gain, vol[which], 0.05);
    return vol[which];
  }
  function unlock() { if (st.enabled && st.music) startMusic(); else if (ctx) resume(); }

  // ---- auto-ducking: watch every SpeechSynthesis utterance ----------------------------------------------
  function setSpeaking(on) { clearTimeout(speakWatch); if (on === st.speaking) return; st.speaking = on; apply(); }
  function watchSpeech() {
    var synth = global.speechSynthesis; if (patched || !synth || typeof synth.speak !== "function") return; patched = true;
    var speak = synth.speak.bind(synth), cancel = synth.cancel ? synth.cancel.bind(synth) : null, active = 0;
    synth.speak = function (u) {
      try {
        active += 1; setSpeaking(true);
        var done = false, fin = function () { if (done) return; done = true; active = Math.max(0, active - 1); if (!active) setSpeaking(false); };
        if (u && u.addEventListener) { u.addEventListener("end", fin); u.addEventListener("error", fin); }
        clearTimeout(speakWatch); speakWatch = setTimeout(function () { active = 0; setSpeaking(false); }, Math.min(30000, 2500 + String((u && u.text) || "").length * 90));
      } catch (e) {}
      return speak(u);
    };
    if (cancel) synth.cancel = function () { active = 0; setSpeaking(false); return cancel(); };
  }
  function init() {
    watchSpeech();
    var once = function () { global.removeEventListener("pointerdown", once, true); unlock(); };
    if (global.addEventListener) global.addEventListener("pointerdown", once, true);
  }

  global.Ambience = {
    DUCK: DUCK, DEFAULT_VOL: DEFAULT_VOL, levels: levels,
    init: init, unlock: unlock, setMusic: setMusic, musicOn: function () { return st.music; }, setEnabled: setEnabled, setSpeaking: setSpeaking,
    setVolume: setVolume, volumes: function () { return { master: vol.master, music: vol.music, ambience: vol.ambience }; },
    state: function () { return { mood: mood, enabled: st.enabled, music: st.music, speaking: st.speaking, musicRunning: musicRunning }; },
    debug: function () { return { musicTarget: lastTarget, musicRunning: musicRunning }; },
    MOODS: MOODS, MOOD_NAMES: MOOD_NAMES, moodFor: moodFor, moodPlan: moodPlan, setMood: setMood, mood: function () { return mood; }, tracks: MOOD_TRACKS, recorded: recorded,
    hasAudio: function () { return !!getCtx(); }
  };
})(typeof window !== "undefined" ? window : globalThis);
