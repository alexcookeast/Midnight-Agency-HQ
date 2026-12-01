/* Midnight Agency - Location ambience + noir music with auto-ducking (Wave 4).
 * 100% synthesised with Web Audio (no audio files): nothing to download or cache, works offline.
 *  - enter(place): a biome bed (sea / forest / city / desert / polar / tropic) fades in; a new city CROSSFADES from the old bed
 *    with equal-power gain ramps. Beds are looping noise buffers whose tail is baked into their head, so the loop point never clicks.
 *    Bird / insect / gull calls are scheduled on top where the biome has them.
 *  - leave(): fades the bed out cleanly.
 *  - Music: a toggleable generative noir loop (walking bass, brushed ticks, sparse minor-key stabs) scheduled ahead of the clock.
 *  - Ducking: any SpeechSynthesis utterance (agent calls, the Chief, field check-ins) drops the music and the bed smoothly and
 *    recovers afterwards; the bed also sits the music down a little while it plays.
 * Respects the desk's Sound switch (setEnabled). Every entry point is safe with no AudioContext (headless). */
(function (global) {
  "use strict";
  var MUSIC_KEY = "ma_music";
  // Levels (linear gain). Music is deliberately quiet.
  var LEVEL = { music: 0.09, musicWithBed: 0.06, musicDucked: 0.018, bed: 0.16, bedDucked: 0.05 };

  // ---- pure helpers (unit-tested) -----------------------------------------------------------------
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function rngFrom(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var BIOMES = {
    sea:    { label: "Harbour", noise: { lp: 900, hp: 60, swell: 0.12 }, calls: "gull", every: [5, 11] },
    forest: { label: "Forest", noise: { lp: 2400, hp: 300, swell: 0.07 }, calls: "bird", every: [1.2, 3.5] },
    city:   { label: "City", noise: { lp: 700, hp: 50, swell: 0.03 }, calls: "none", every: [0, 0] },
    desert: { label: "Desert wind", noise: { lp: 1600, hp: 200, swell: 0.18 }, calls: "none", every: [0, 0] },
    polar:  { label: "Polar wind", noise: { lp: 1200, hp: 120, swell: 0.22 }, calls: "none", every: [0, 0] },
    tropic: { label: "Tropics", noise: { lp: 3200, hp: 500, swell: 0.05 }, calls: "bird", every: [0.7, 2.2] }
  };
  function biomeFor(place) {
    if (!place) return "city";
    var lat = Math.abs(Number(place.lat)), sc = place.sceneType;
    if (place.isl || sc === "harbor") return "sea";
    if (lat > 62) return "polar";
    if (sc === "trail") return lat < 23 ? "tropic" : "forest";
    if (lat < 17) return "tropic";
    if (sc === "market" && lat < 36 && lat > 17) return "desert";
    return "city";
  }
  // A noise loop whose last `fade` samples are crossfaded (equal power) into its first `fade` samples, so
  // buffer[last] flows straight into buffer[0] with no click. Returns a Float32Array of length n (the loop).
  function makeLoop(n, rng, fade) {
    fade = Math.min(fade || Math.floor(n / 4), Math.floor(n / 2)); var total = n + fade, raw = new Float32Array(total), i;
    var b0 = 0, b1 = 0, b2 = 0;                                  // pink-ish noise (Paul Kellet) - softer than white
    for (i = 0; i < total; i += 1) { var w = rng() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    var out = new Float32Array(n);
    for (i = 0; i < n; i += 1) out[i] = raw[i];
    for (i = 0; i < fade; i += 1) { var t = i / fade; out[i] = raw[i] * Math.sin(t * Math.PI / 2) + raw[n + i] * Math.cos(t * Math.PI / 2); }
    return out;
  }
  // Target gains for the current situation. speaking -> everything ducks; a bed in progress sits the music down a bit.
  function levels(st) {
    var music = st.music && st.enabled ? (st.speaking ? LEVEL.musicDucked : st.bed ? LEVEL.musicWithBed : LEVEL.music) : 0;
    var bed = st.bed && st.enabled ? (st.speaking ? LEVEL.bedDucked : LEVEL.bed) : 0;
    return { music: music, bed: bed };
  }
  // Equal-power crossfade gains at progress t in 0..1.
  function xfade(t) { t = Math.max(0, Math.min(1, t)); return { out: Math.cos(t * Math.PI / 2), "in": Math.sin(t * Math.PI / 2) }; }
  // D-minor noir walk: bass notes (MIDI) for 8 bars of 4 beats; stabs on beats 1 and 3 of every other bar.
  var BASS = [38, 41, 45, 43, 38, 41, 45, 46, 43, 46, 50, 48, 43, 41, 40, 37, 38, 41, 45, 43, 36, 40, 43, 40, 38, 41, 40, 37, 38, 45, 41, 38];
  var STABS = [[62, 65, 69, 72], [58, 62, 65, 69], [60, 64, 67, 70], [62, 65, 69, 72]];
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // ---- audio graph -----------------------------------------------------------------------------------
  var ctx = null, master = null, musicGain = null, bedBus = null, cur = null, prevLayers = [], timer = 0, musicTimer = 0, nextBeat = 0, beatIx = 0;
  var st = { enabled: true, music: readMusic(), speaking: false, bed: false };
  var speakWatch = 0, patched = false, warned = false;
  function readMusic() { try { return global.localStorage.getItem(MUSIC_KEY) !== "off"; } catch (e) { return true; } }
  function getCtx() {
    if (ctx) return ctx;
    try {
      var C = global.AudioContext || global.webkitAudioContext; if (!C) return null;
      ctx = (global.CommsAudio && global.CommsAudio.audioContext && global.CommsAudio.audioContext()) || new C();
      if (!ctx) return null;
      master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
      musicGain = ctx.createGain(); musicGain.gain.value = 0; musicGain.connect(master);
      bedBus = ctx.createGain(); bedBus.gain.value = 0; bedBus.connect(master);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function resume() { try { if (ctx && ctx.state === "suspended" && ctx.resume) ctx.resume(); } catch (e) {} }
  function ramp(param, v, tc) { try { param.cancelScheduledValues(ctx.currentTime); param.setTargetAtTime(v, ctx.currentTime, tc); } catch (e) {} }
  function apply(tc) {
    if (!ctx) return; var L = levels(st);
    ramp(musicGain.gain, L.music, tc || (st.speaking ? 0.12 : 0.6));        // duck quickly, recover slowly
    ramp(bedBus.gain, L.bed, tc || (st.speaking ? 0.12 : 0.6));
  }

  function buildBed(name, place) {
    var a = getCtx(); if (!a) return null; var def = BIOMES[name], r = rngFrom(hash((place && place.id) || name));
    var n = Math.floor(a.sampleRate * 4), data = makeLoop(n, r, Math.floor(a.sampleRate * 1));
    var buf = a.createBuffer(1, n, a.sampleRate); buf.getChannelData(0).set(data);
    var src = a.createBufferSource(), lp = a.createBiquadFilter(), hp = a.createBiquadFilter(), g = a.createGain(), lfo = a.createOscillator(), lg = a.createGain();
    src.buffer = buf; src.loop = true; lp.type = "lowpass"; lp.frequency.value = def.noise.lp; hp.type = "highpass"; hp.frequency.value = def.noise.hp;
    g.gain.value = 0;                                                                  // layer gain: crossfade handle
    lfo.frequency.value = 0.08 + r() * 0.1; lg.gain.value = def.noise.swell * 600;     // slow swell (waves / wind gusts)
    lfo.connect(lg); lg.connect(lp.frequency);
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(bedBus);
    src.start(); lfo.start();
    return { name: name, g: g, stop: function () { try { src.stop(); lfo.stop(); } catch (e) {} try { g.disconnect(); } catch (e) {} }, calls: def.calls, every: def.every, rng: r };
  }
  function chirp(kind, r) {
    var a = ctx; if (!a || st.speaking) return; var t = a.currentTime + 0.02;
    try {
      var o = a.createOscillator(), g = a.createGain(), n = kind === "gull" ? 2 : 2 + Math.floor(r() * 3), f0 = kind === "gull" ? 900 + r() * 300 : 2200 + r() * 1800;
      o.type = "sine"; o.connect(g); g.connect(bedBus); g.gain.setValueAtTime(0, t);
      for (var i = 0; i < n; i += 1) {
        var s0 = t + i * (kind === "gull" ? 0.28 : 0.09), f = f0 * (1 + (r() - 0.5) * 0.3);
        o.frequency.setValueAtTime(f, s0); o.frequency.exponentialRampToValueAtTime(f * (kind === "gull" ? 0.7 : 1.35), s0 + (kind === "gull" ? 0.24 : 0.07));
        g.gain.setValueAtTime(0.0001, s0); g.gain.linearRampToValueAtTime(kind === "gull" ? 0.5 : 0.35, s0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, s0 + (kind === "gull" ? 0.26 : 0.08));
      }
      o.start(t); o.stop(t + n * 0.3 + 0.1);
    } catch (e) {}
  }
  function scheduleCalls(layer) {
    clearTimeout(timer);
    if (!layer || layer.calls === "none") return;
    (function next() {
      var gap = layer.every[0] + layer.rng() * (layer.every[1] - layer.every[0]);
      timer = setTimeout(function () { if (cur === layer) { chirp(layer.calls, layer.rng); next(); } }, gap * 1000);
    })();
  }

  function enter(place) {
    var a = getCtx(); if (!a) return null;
    var name = biomeFor(place);
    if (cur && cur.name === name && st.bed) return name;
    resume();
    var layer = buildBed(name, place); if (!layer) return null;
    var old = cur; cur = layer; st.bed = true;
    var t = a.currentTime, fade = 1.6;
    try { layer.g.gain.setValueAtTime(0, t); layer.g.gain.linearRampToValueAtTime(1, t + fade); } catch (e) {}   // new layer in...
    if (old) { try { old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + fade); } catch (e) {} prevLayers.push(old); setTimeout(function () { old.stop(); prevLayers = prevLayers.filter(function (x) { return x !== old; }); }, fade * 1000 + 200); }   // ...old layer out
    apply(); scheduleCalls(layer);
    return name;
  }
  function leave() {
    if (!ctx || !cur) { st.bed = false; return; }
    var old = cur; cur = null; st.bed = false; clearTimeout(timer);
    try { var t = ctx.currentTime; old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + 1.2); } catch (e) {}
    setTimeout(function () { old.stop(); }, 1500);
    apply();
  }

  // ---- noir music --------------------------------------------------------------------------------------
  var BPM = 84, BEAT = 60 / BPM;
  function note(freq, t, dur, type, vol, dest) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; o.connect(g); g.connect(dest || musicGain);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.05);
  }
  function tick(t) {
    var len = Math.floor(ctx.sampleRate * 0.04), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    var s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; hp.type = "highpass"; hp.frequency.value = 5000; g.gain.value = 0.18;
    s.connect(hp); hp.connect(g); g.connect(musicGain); s.start(t);
  }
  function scheduleMusic() {
    if (!ctx || !st.music || !st.enabled) return;
    var horizon = ctx.currentTime + 1.2;
    if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.05;
    while (nextBeat < horizon) {
      var b = beatIx % BASS.length, bar = Math.floor(beatIx / 4) % STABS.length;
      note(mtof(BASS[b]), nextBeat, BEAT * 0.9, "triangle", 0.9);
      if (beatIx % 2 === 1) tick(nextBeat);
      if (beatIx % 8 === 2 || beatIx % 8 === 6) STABS[bar].forEach(function (m, i) { note(mtof(m), nextBeat + i * 0.012, BEAT * 1.6, "sine", 0.16); });
      nextBeat += BEAT; beatIx += 1;
    }
  }
  function startMusic() {
    var a = getCtx(); if (!a || musicTimer) return;
    resume(); nextBeat = a.currentTime + 0.1; scheduleMusic();
    musicTimer = setInterval(scheduleMusic, 400); apply();
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = 0; apply(); }
  function setMusic(on) {
    st.music = !!on; try { global.localStorage.setItem(MUSIC_KEY, st.music ? "on" : "off"); } catch (e) {}
    if (st.music && st.enabled) startMusic(); else stopMusic();
    return st.music;
  }
  // The desk's Sound switch: off silences everything.
  function setEnabled(on) {
    st.enabled = !!on;
    if (!st.enabled) { stopMusic(); if (ctx) apply(0.1); } else if (st.music) startMusic(); else apply();
    return st.enabled;
  }
  // First user gesture on the page: browsers only allow audio after a tap, so music begins here.
  function unlock() { if (st.enabled && st.music) startMusic(); }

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
        clearTimeout(speakWatch); speakWatch = setTimeout(function () { active = 0; setSpeaking(false); }, Math.min(30000, 2500 + String((u && u.text) || "").length * 90));   // some tablets never fire end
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
    BIOMES: BIOMES, LEVEL: LEVEL, biomeFor: biomeFor, makeLoop: makeLoop, levels: levels, xfade: xfade, BASS: BASS,
    init: init, enter: enter, leave: leave, setMusic: setMusic, musicOn: function () { return st.music; }, setEnabled: setEnabled, setSpeaking: setSpeaking,
    state: function () { return { enabled: st.enabled, music: st.music, speaking: st.speaking, bed: st.bed, biome: cur ? cur.name : null }; }, hasAudio: function () { return !!getCtx(); }
  };
})(typeof window !== "undefined" ? window : globalThis);
