/* Midnight Agency - Location ambience + noir music with auto-ducking (Wave 4, reworked in Wave 5).
 * Music is recorded tracks per mood (assets/audio/music/, cached for offline play) with a synth loop as the backup. City sounds are synthesised.
 *
 * Graph (every stage is its own persistent GainNode, so one never mutes another):
 *   music loop  -> musicTrim (user music volume) -> musicDuck (automatic ducking) -> master
 *   city layers -> bedTrim   (ambience volume)   -> bedDuck   (automatic ducking) -> master
 *   master (master volume) -> destination
 * Opening, switching or closing a city panel only touches the city layers. The music scheduler is never stopped by a city
 * change and its gain is only lowered for speech (ducking), then restored.
 *
 * City soundscape (quiet by design): a very soft noise bed; songbirds where the biome/daylight suits; lapping water + the odd boat
 * horn ONLY for coastal or river ports; light traffic and a distant crowd murmur for big urban centres.
 * Respects the desk's Sound switch (setEnabled). Every entry point is safe with no AudioContext (headless). */
(function (global) {
  "use strict";
  var MUSIC_KEY = "ma_music", VOL_KEY = "ma_volumes";
  // Automatic ducking multipliers (1 = untouched).
  var DUCK = { musicSpeech: 0.28, bedSpeech: 0.35, musicBed: 1 };
  var DEFAULT_VOL = { master: 0.9, music: 0.55, ambience: 0.6 };
  var LEVEL = { music: 0.12, bed: 0.05 };           // full-scale gains behind the trims (the bed is deliberately faint)

  // ---- pure helpers (unit-tested) -----------------------------------------------------------------
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function rngFrom(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // Bed noise: how much low rumble / high hiss each biome has. Wind is only a real feature of polar and desert places.
  var BIOMES = {
    sea:    { label: "Harbour",     noise: { lp: 600,  hp: 80,  swell: 0.10, gain: 0.5 } },
    forest: { label: "Forest",      noise: { lp: 1400, hp: 250, swell: 0.05, gain: 0.35 } },
    city:   { label: "City",        noise: { lp: 420,  hp: 60,  swell: 0.02, gain: 0.45 } },
    desert: { label: "Desert wind", noise: { lp: 1100, hp: 200, swell: 0.14, gain: 0.55 } },
    polar:  { label: "Polar wind",  noise: { lp: 900,  hp: 120, swell: 0.16, gain: 0.6 } },
    tropic: { label: "Tropics",     noise: { lp: 2200, hp: 400, swell: 0.04, gain: 0.3 } }
  };
  var WINDY = { polar: true, desert: true, sea: true };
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
  // Which sound layers a place gets. coast/river come from LocalGeo (so Kansas City never gets gulls or a harbour horn).
  // `major` = a big urban centre. isDay silences songbirds at night.
  function layersFor(place, ctx) {
    ctx = ctx || {}; var biome = biomeFor(place), geo = ctx.geo || {}, coastal = geo.coast === "coastal" || geo.coast === "island" || biome === "sea";
    var river = !!geo.river, major = !!ctx.major, day = ctx.isDay !== false;
    var wild = biome === "forest" || biome === "tropic";
    return {
      biome: biome,
      birds: (wild || (biome === "city" && !!major) || (biome === "city" && !coastal)) && day && biome !== "polar" && biome !== "desert" ? (wild ? "dense" : "soft") : null,
      gulls: coastal && day,
      water: coastal || river,
      horn: (coastal || river) && !!major,
      traffic: major && biome !== "polar" && biome !== "desert" && biome !== "forest",
      crowd: major && biome !== "forest"
    };
  }
  // A noise loop whose last `fade` samples are crossfaded (equal power) into its first `fade` samples, so
  // buffer[last] flows straight into buffer[0] with no click. Returns a Float32Array of length n (the loop).
  function makeLoop(n, rng, fade) {
    fade = Math.min(fade || Math.floor(n / 4), Math.floor(n / 2)); var total = n + fade, raw = new Float32Array(total), i;
    var b0 = 0, b1 = 0, b2 = 0;
    for (i = 0; i < total; i += 1) { var w = rng() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; raw[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
    var out = new Float32Array(n);
    for (i = 0; i < n; i += 1) out[i] = raw[i];
    for (i = 0; i < fade; i += 1) { var t = i / fade; out[i] = raw[i] * Math.sin(t * Math.PI / 2) + raw[n + i] * Math.cos(t * Math.PI / 2); }
    return out;
  }
  // Target gains of the two DUCK stages. Music is only ever lowered for speech and never silenced by a city; the city bed is
  // faint and also ducks for speech. Volumes (user trims) are separate nodes, so these are pure multipliers.
  function levels(st) {
    var on = st.enabled !== false;
    return {
      music: on && st.music ? (st.speaking ? DUCK.musicSpeech : DUCK.musicBed) : 0,
      bed: on && st.bed && st.ambient !== false ? (st.speaking ? DUCK.bedSpeech : 1) : 0
    };
  }
  function xfade(t) { t = Math.max(0, Math.min(1, t)); return { out: Math.cos(t * Math.PI / 2), "in": Math.sin(t * Math.PI / 2) }; }
  function clamp01(v, d) { v = Number(v); return isFinite(v) ? Math.max(0, Math.min(1, v)) : d; }
  // D-minor noir walk: bass notes (MIDI), 4 beats a bar, stabs on beats 2 and 6 of each 8.
  var BASS = [38, 41, 45, 43, 38, 41, 45, 46, 43, 46, 50, 48, 43, 41, 40, 37, 38, 41, 45, 43, 36, 40, 43, 40, 38, 41, 40, 37, 38, 45, 41, 38];
  var STABS = [[62, 65, 69, 72], [58, 62, 65, 69], [60, 64, 67, 70], [62, 65, 69, 72]];
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  // ---- audio graph -----------------------------------------------------------------------------------
  var ctx = null, master = null, musicTrim = null, musicDuck = null, bedTrim = null, bedDuck = null;
  var cur = null, prevLayers = [], musicTimer = 0, nextBeat = 0, beatIx = 0;
  var vol = readVol();
  var st = { enabled: true, music: readMusic(), ambient: readAmb(), speaking: false, bed: false };
  var speakWatch = 0, patched = false, lastTargets = { music: null, bed: null };
  var AMB_KEY = "ma_ambient_noise";
  function readAmb() { try { return global.localStorage.getItem(AMB_KEY) !== "off"; } catch (e) { return true; } }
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
      bedTrim = node(ctx.createGain(), vol.ambience); bedDuck = node(ctx.createGain(), 0); bedTrim.connect(bedDuck); bedDuck.connect(master);
    } catch (e) { ctx = null; }
    return ctx;
  }
  function resume() { try { if (ctx && ctx.state === "suspended" && ctx.resume) ctx.resume(); } catch (e) {} }
  function ramp(param, v, tc) { try { param.cancelScheduledValues(ctx.currentTime); param.setTargetAtTime(v, ctx.currentTime, tc); } catch (e) {} }
  // Duck quickly under speech, recover slowly afterwards. Never touches the music scheduler.
  function apply(tc) {
    if (!ctx) return; var L = levels(st);
    lastTargets = { music: L.music, bed: L.bed };
    ramp(musicDuck.gain, L.music, tc || (st.speaking ? 0.1 : 0.7));
    ramp(bedDuck.gain, L.bed, tc || (st.speaking ? 0.1 : 0.9));
  }

  // ---- city layers -------------------------------------------------------------------------------------
  function noiseSource(r, secs, lpHz, hpHz) {
    var a = ctx, n = Math.floor(a.sampleRate * secs), data = makeLoop(n, r, Math.floor(a.sampleRate * 0.8));
    var buf = a.createBuffer(1, n, a.sampleRate); buf.getChannelData(0).set(data);
    var src = a.createBufferSource(), lp = a.createBiquadFilter(), hp = a.createBiquadFilter();
    src.buffer = buf; src.loop = true; lp.type = "lowpass"; lp.frequency.value = lpHz; hp.type = "highpass"; hp.frequency.value = hpHz;
    src.connect(hp); hp.connect(lp);
    return { src: src, out: lp, lp: lp };
  }
  // One city "layer set": a soft bed + optional water/traffic/crowd loops + scheduled birds, gulls, horns, passing cars.
  function buildLayers(plan, place) {
    var a = getCtx(); if (!a) return null; var def = BIOMES[plan.biome], r = rngFrom(hash((place && place.id) || plan.biome));
    var out = a.createGain(); out.gain.value = 0; out.connect(bedTrim);
    var stops = [], timers = [];
    function add(g, nz, lfoHz, lfoDepth) {
      nz.out.connect(g); g.connect(out); nz.src.start(); stops.push(function () { try { nz.src.stop(); } catch (e) {} });
      if (lfoHz) { var l = a.createOscillator(), lg = a.createGain(); l.frequency.value = lfoHz; lg.gain.value = lfoDepth; l.connect(lg); lg.connect(g.gain); l.start(); stops.push(function () { try { l.stop(); } catch (e) {} }); }
    }
    // soft bed: wind/surf rumble only where it belongs (polar, desert, harbour). Cities, forests and the tropics rely on their own layers, so nothing drones all day.
    if (WINDY[plan.biome]) { var bed = noiseSource(r, 4, def.noise.lp, def.noise.hp), bg = a.createGain(); bg.gain.value = def.noise.gain; add(bg, bed, 0.07 + r() * 0.08, def.noise.gain * def.noise.swell * 3); }
    if (plan.water) { var w = noiseSource(r, 5, 700, 120), wg = a.createGain(); wg.gain.value = 0.28; add(wg, w, 0.22 + r() * 0.1, 0.2); }          // lapping water: slow swell
    if (plan.traffic) { var t = noiseSource(r, 6, 260, 40), tg = a.createGain(); tg.gain.value = 0.32; add(tg, t, 0.05, 0.08); }                       // distant road hum
    if (plan.crowd) { var c = noiseSource(r, 5, 1500, 420), cg = a.createGain(); cg.gain.value = 0.1; add(cg, c, 0.9 + r() * 0.6, 0.06); }            // murmur: flutters
    function every(lo, hi, fn) { (function next() { var id = setTimeout(function () { if (cur && cur.out === out) { fn(); next(); } }, (lo + r() * (hi - lo)) * 1000); timers.push(id); })(); }
    if (plan.birds) every(plan.birds === "dense" ? 1.5 : 4, plan.birds === "dense" ? 4 : 11, function () { songbird(r, out, plan.birds === "dense"); });
    if (plan.gulls) every(8, 18, function () { gull(r, out); });
    if (plan.horn) every(28, 55, function () { horn(r, out); });
    if (plan.traffic) every(6, 14, function () { carPass(r, out); });
    return { name: plan.biome, plan: plan, out: out, g: out,
      stop: function () { timers.forEach(clearTimeout); stops.forEach(function (f) { f(); }); try { out.disconnect(); } catch (e) {} } };
  }
  function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
  // Songbird: a short phrase of rising/falling whistles, with three "species" patterns for variety.
  function songbird(r, dest, dense) {
    if (!ctx || st.speaking) return;
    try {
      var t0 = ctx.currentTime + 0.05, species = Math.floor(r() * 3), base = 2300 + r() * 1700, notes = species === 0 ? 4 : species === 1 ? 6 : 3;
      var o = ctx.createOscillator(), g = ctx.createGain(), pan = ctx.createGain(); o.type = "sine"; o.connect(g); g.connect(pan); pan.gain.value = dense ? 0.5 : 0.32; pan.connect(dest);
      g.gain.setValueAtTime(0, t0);
      for (var i = 0; i < notes; i += 1) {
        var s0 = t0 + i * (species === 1 ? 0.075 : 0.13), f = base * (species === 2 ? (i % 2 ? 0.85 : 1.1) : 1 + i * 0.07 * (species === 0 ? 1 : -1));
        o.frequency.setValueAtTime(f, s0); o.frequency.exponentialRampToValueAtTime(f * (species === 0 ? 1.25 : 0.82), s0 + 0.06);
        g.gain.setValueAtTime(0.0001, s0); g.gain.linearRampToValueAtTime(0.4, s0 + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, s0 + 0.07);
      }
      o.start(t0); o.stop(t0 + notes * 0.14 + 0.1);
    } catch (e) {}
  }
  function gull(r, dest) {
    if (!ctx || st.speaking) return;
    try {
      var t0 = ctx.currentTime + 0.05, o = ctx.createOscillator(), g = ctx.createGain(); o.type = "triangle"; o.connect(g); g.connect(dest);
      var f0 = 850 + r() * 250; g.gain.setValueAtTime(0, t0);
      for (var i = 0; i < 3; i += 1) { var s0 = t0 + i * 0.34; o.frequency.setValueAtTime(f0, s0); o.frequency.exponentialRampToValueAtTime(f0 * 0.68, s0 + 0.3); g.gain.setValueAtTime(0.0001, s0); g.gain.linearRampToValueAtTime(0.22, s0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, s0 + 0.32); }
      o.start(t0); o.stop(t0 + 1.2);
    } catch (e) {}
  }
  // Boat horn: two low sine/saw tones a fourth apart, long swell. Quiet and far away.
  function horn(r, dest) {
    if (!ctx || st.speaking) return;
    try {
      var t0 = ctx.currentTime + 0.05, f = 110 + r() * 30, lp = ctx.createBiquadFilter(), g = ctx.createGain(); lp.type = "lowpass"; lp.frequency.value = 600; lp.connect(g); g.connect(dest);
      [f, f * 1.335].forEach(function (hz) { var o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = hz; o.connect(lp); o.start(t0); o.stop(t0 + 2.4); });
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.16, t0 + 0.35); g.gain.setValueAtTime(0.16, t0 + 1.4); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.3);
    } catch (e) {}
  }
  // A car passing: a band of noise that rises and falls with a gentle pan-like sweep.
  function carPass(r, dest) {
    if (!ctx || st.speaking) return;
    try {
      var t0 = ctx.currentTime + 0.05, nz = noiseSource(r, 2, 900, 120), g = ctx.createGain(); nz.out.connect(g); g.connect(dest);
      nz.lp.frequency.setValueAtTime(350, t0); nz.lp.frequency.linearRampToValueAtTime(1100, t0 + 1.0); nz.lp.frequency.linearRampToValueAtTime(300, t0 + 2.2);
      g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(0.22, t0 + 1.0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.3);
      nz.src.start(t0); nz.src.stop(t0 + 2.4);
    } catch (e) {}
  }

  // Enter a city: crossfade the city layers (equal-power-ish linear ramps) - the MUSIC is never touched.
  function enter(place, opts) {
    var a = getCtx(); if (!a) return null; opts = opts || {};
    var geo = global.LocalGeo ? global.LocalGeo.of(place) : {};
    var major = opts.major != null ? opts.major : !!(place && (place.isHub || place.capital || place.tier === 1 || (global.CityVisual && global.CityVisual.tier(place) === "hub")));
    var plan = layersFor(place, { geo: geo, major: major, isDay: opts.isDay });
    var key = (place && place.id) || plan.biome;
    if (cur && cur.key === key && st.bed) return plan.biome;
    resume();
    var layer = buildLayers(plan, place); if (!layer) return null;
    layer.key = key; var old = cur; cur = layer; st.bed = true;
    var t = a.currentTime, fade = 1.8;
    try { layer.out.gain.setValueAtTime(0, t); layer.out.gain.linearRampToValueAtTime(1, t + fade); } catch (e) {}
    if (old) { try { old.out.gain.cancelScheduledValues(t); old.out.gain.setValueAtTime(old.out.gain.value, t); old.out.gain.linearRampToValueAtTime(0, t + fade); } catch (e) {} prevLayers.push(old); setTimeout(function () { old.stop(); prevLayers = prevLayers.filter(function (x) { return x !== old; }); }, fade * 1000 + 250); }
    apply(); return plan.biome;
  }
  function leave() {
    if (!ctx || !cur) { st.bed = false; return; }
    var old = cur; cur = null; st.bed = false;
    try { var t = ctx.currentTime; old.out.gain.cancelScheduledValues(t); old.out.gain.setValueAtTime(old.out.gain.value, t); old.out.gain.linearRampToValueAtTime(0, t + 1.2); } catch (e) {}
    setTimeout(function () { old.stop(); }, 1500);
    apply();
  }

  // ---- upbeat spy-adventure music (Wave 10) ----------------------------------------------------------------
  // 124 BPM, eighth-note grid, 4 bars (Am - F - C - G): four-on-the-floor kick, clap on 2 and 4, off-beat hats, octave-pulse bass,
  // syncopated chord plucks and a catchy square-wave lead. Everything is synthesised, so it works offline with no files.
  var BPM = 124, BEAT = 60 / BPM, STEP = BEAT / 2;
  // ---- Wave 15 mood shifts. Five layer buses (drums, bass, chords, lead, pad) each have their own gain, so a mood change is a slow
  // crossfade of layer levels (about 1.6 s) plus a tempo glide, never a cut. All synthesised: still zero audio files.
  var MOODS = {
    investigate: { label: "Investigation", bpm: 98,  layers: { drums: 0.32, bass: 0.85, chords: 0.45, lead: 0,    pad: 0.25 }, hats: 0.5, level: 0.8 },
    pursuit:     { label: "Pursuit",       bpm: 132, layers: { drums: 1,    bass: 1,    chords: 0.8,  lead: 0.65, pad: 0    }, hats: 1,   level: 1 },
    cold:        { label: "Cold trail",    bpm: 72,  layers: { drums: 0,    bass: 0.3,  chords: 0,    lead: 0,    pad: 0.9  }, hats: 0,   level: 0.7 },
    solved:      { label: "Case solved",   bpm: 104, layers: { drums: 0.2,  bass: 0.55, chords: 0.5,  lead: 0.35, pad: 1    }, hats: 0,   level: 0.9 }
  };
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
  function moodPlan(name) { var m = MOODS[name] || MOODS.investigate; return { name: MOODS[name] ? name : "investigate", bpm: m.bpm, layers: m.layers, hats: m.hats, level: m.level, label: m.label }; }
  var mood = "investigate", curBpm = MOODS.investigate.bpm, layerBus = null, moodStart = 0;
  function bus(name) { return (layerBus && layerBus[name]) || musicTrim; }
  function buildMoodBus() {
    if (layerBus || !ctx || !musicTrim) return; layerBus = {};
    ["drums", "bass", "chords", "lead", "pad"].forEach(function (n) { var g = ctx.createGain(); g.gain.value = MOODS[mood].layers[n] * MOODS[mood].level; g.connect(musicTrim); layerBus[n] = g; });
  }
  function applyMood(fast) {
    if (!layerBus || !ctx) return; var m = MOODS[mood], t = ctx.currentTime, tc = fast ? 0.05 : XFADE_S / 3;
    Object.keys(layerBus).forEach(function (n) { try { layerBus[n].gain.cancelScheduledValues(t); layerBus[n].gain.setTargetAtTime(m.layers[n] * m.level, t, tc); } catch (e) {} });
  }
  function setMood(name, opts) {
    if (!MOODS[name]) return mood; if (name === mood && !(opts && opts.force)) return mood;
    mood = name; moodStart = Date.now(); applyMood(opts && opts.fast); if (musicTimer) playMood(); if (name === "solved") sting();
    return mood;
  }
  // The "CAUGHT!" sting: a quick rising spy arpeggio into a warm held C major chord (pad bus, so it follows the music volume and ducking).
  function sting() {
    if (!ctx || !st.music || !st.enabled) return; buildMoodBus(); var t = ctx.currentTime + 0.05;
    [60, 64, 67, 72, 76].forEach(function (m2, i) { note(mtof(m2 + 12), t + i * 0.09, 0.5, "triangle", 0.55, bus("lead")); note(mtof(m2), t + i * 0.09, 0.45, "square", 0.12, bus("chords")); });
    [48, 55, 60, 64, 67].forEach(function (m2) { note(mtof(m2), t + 0.5, 3.2, "sine", 0.45, bus("pad")); });
  }
  var ROOTS = [45, 41, 48, 43], CHORDS = [[69, 72, 76], [65, 69, 72], [67, 72, 76], [67, 71, 74]];
  var LEAD = [[76, 0, 79, 81, 0, 79, 76, 72], [77, 0, 81, 84, 0, 81, 77, 72], [79, 0, 76, 79, 84, 0, 79, 76], [79, 0, 74, 79, 83, 0, 86, 83]];
  var PULSE = [0, 0, 12, 0, 0, 12, 7, 12];                         // bass: root, root, octave, root, root, octave, fifth, octave
  function note(freq, t, dur, type, vol2, dest) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; o.connect(g); g.connect(dest || bus("chords"));
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol2 * LEVEL.music / 0.12, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.start(t); o.stop(t + dur + 0.05);
  }
  function burst(t, secs, type, hz, vol2, dest) {
    var len = Math.floor(ctx.sampleRate * secs), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = buf; f.type = type; f.frequency.value = hz; g.gain.value = vol2 * LEVEL.music / 0.12;
    src.connect(f); f.connect(g); g.connect(dest || bus("drums")); src.start(t);
  }
  function kick(t) {
    var o = ctx.createOscillator(), g = ctx.createGain(); o.type = "sine"; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.12);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(1.0 * LEVEL.music / 0.12, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2); o.connect(g); g.connect(bus("drums")); o.start(t); o.stop(t + 0.25);
  }
  function tick(t) { burst(t, 0.04, "highpass", 6500, 0.16); }
  function clap(t) { burst(t, 0.12, "bandpass", 1800, 0.35); }
  // Mood-aware sequencer: the same 4-bar progression for investigate / pursuit; cold and solved lean on the pad. Tempo glides toward the mood's BPM.
  var COLD_PADS = [[57, 60, 64, 71], [53, 57, 60, 64], [52, 59, 64, 67], [57, 60, 64, 71]], SOLVED_PADS = [[48, 55, 64, 67], [53, 57, 65, 69], [55, 59, 62, 67], [48, 55, 64, 72]];
  function scheduleMusic() {
    if (!ctx || !st.music || !st.enabled) return;
    var own = tracks.players[mood]; if (own && !own.failed) return;                  // the recorded track has this mood buildMoodBus();
    var horizon = ctx.currentTime + 1.4;
    if (nextBeat < ctx.currentTime) nextBeat = ctx.currentTime + 0.05;
    while (nextBeat < horizon) {
      var M = MOODS[mood], tgt = M.bpm; curBpm += (tgt - curBpm) * 0.08; if (Math.abs(tgt - curBpm) < 0.5) curBpm = tgt;
      var STP = 60 / curBpm / 2, stp = beatIx % 8, bar = Math.floor(beatIx / 8) % 4, t = nextBeat;
      var calm = mood === "cold" || mood === "solved";
      if (mood === "pursuit" || mood === "investigate") {
        if (stp % 2 === 0 && (mood === "pursuit" || stp % 4 === 0)) kick(t);
        if ((stp === 2 || stp === 6) && mood === "pursuit") clap(t);
        if (stp % 2 === 1 && M.hats) tick(t);
      } else if (mood === "solved" && stp === 0 && bar % 2 === 0) kick(t);
      if (mood !== "cold" || stp === 0) note(mtof(ROOTS[bar] - 12 + (calm ? 0 : PULSE[stp])), t, STP * (calm ? 3.5 : 0.85), "triangle", 0.8, bus("bass"));
      if (!calm && (stp === 0 || stp === 3 || stp === 5 || stp === 7)) CHORDS[bar].forEach(function (m, i) { note(mtof(m), t + i * 0.008, STP * 1.4, "square", 0.07, bus("chords")); });
      if (mood === "solved" && stp === 0) SOLVED_PADS[bar].forEach(function (m) { note(mtof(m), t, STP * 8, "sine", 0.22, bus("pad")); });
      else if (mood === "cold" && stp === 0 && bar % 2 === 0) COLD_PADS[bar].forEach(function (m, i) { note(mtof(m), t + i * 0.03, STP * 14, "sine", 0.3, bus("pad")); });
      else if (mood === "investigate" && stp === 0 && bar % 2 === 0) CHORDS[bar].forEach(function (m) { note(mtof(m - 12), t, STP * 14, "sine", 0.16, bus("pad")); });
      var ld = LEAD[bar][stp]; if (ld && (mood === "pursuit" || (mood === "solved" && stp % 2 === 0))) note(mtof(mood === "solved" ? ld + 3 : ld), t, STP * 1.5, mood === "solved" ? "triangle" : "square", mood === "solved" ? 0.1 : 0.1, bus("lead"));
      nextBeat += STP; beatIx += 1;
    }
  }
  // ---- Wave 44: recorded music, one set of tracks per mood. Music by Eric Matyas (www.soundimage.org); credited in Settings.
  // Each mood keeps its own player, so a return to a mood carries on where it left off (a solved case always starts from the top),
  // and a mood change is a short crossfade. The gains even out the tracks' loudness. If a file cannot load, that mood falls back to the synth loop.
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
      p = tracks.players[name] = { el: el, gain: g, ix: 0, failed: false, stopTimer: 0 };
      ctx.createMediaElementSource(el).connect(g); g.gain.value = 0; g.connect(musicTrim);
      el.preload = "auto"; el.loop = list.length === 1;
      el.addEventListener("ended", function () { p.ix = (p.ix + 1) % list.length; load(name); if (tracks.current === name) play(name); });
      el.addEventListener("error", function () { p.failed = true; });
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
  // True while a recorded track is carrying the current mood (the synth loop then stays quiet).
  function recorded() { var p = tracks.players[mood]; return !!(p && !p.failed && p.el && !p.el.paused); }
  function startMusic() {
    var a = getCtx(); if (!a) return;
    resume();                                                       // a gesture may arrive after the loop was created: always try to wake the context
    playMood();
    if (!musicTimer) { nextBeat = a.currentTime + 0.1; scheduleMusic(); musicTimer = setInterval(scheduleMusic, 400); }
    apply();
  }
  function stopMusic() { clearInterval(musicTimer); musicTimer = 0; Object.keys(tracks.players).forEach(function (n) { var p = tracks.players[n]; if (p.el) { clearTimeout(p.stopTimer); p.el.pause(); } }); apply(); }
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
  // Volumes: master / music / ambience, each 0..1, remembered. They set the trim nodes, so ducking keeps working on top.
  function setVolume(which, v) {
    if (!(which in vol)) return null; vol[which] = clamp01(v, vol[which]); saveVol();
    if (ctx) { var node2 = which === "master" ? master : which === "music" ? musicTrim : bedTrim; try { node2.gain.cancelScheduledValues(ctx.currentTime); node2.gain.setTargetAtTime(vol[which], ctx.currentTime, 0.05); } catch (e) {} }
    return vol[which];
  }
  function setAmbient(on) { st.ambient = !!on; try { global.localStorage.setItem(AMB_KEY, on ? "on" : "off"); } catch (e) {} apply(0.3); return st.ambient; }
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
    BIOMES: BIOMES, DUCK: DUCK, LEVEL: LEVEL, DEFAULT_VOL: DEFAULT_VOL, biomeFor: biomeFor, layersFor: layersFor, makeLoop: makeLoop, levels: levels, xfade: xfade, BASS: ROOTS, BPM: BPM,
    init: init, unlock: unlock, enter: enter, leave: leave, setMusic: setMusic, musicOn: function () { return st.music; }, setEnabled: setEnabled, setSpeaking: setSpeaking,
    setAmbient: setAmbient, ambientOn: function () { return st.ambient !== false; }, WINDY: WINDY, setVolume: setVolume, volumes: function () { return { master: vol.master, music: vol.music, ambience: vol.ambience }; },
    state: function () { return { mood: mood, moodBpm: Math.round(curBpm), enabled: st.enabled, music: st.music, ambient: st.ambient, speaking: st.speaking, bed: st.bed, biome: cur ? cur.name : null, musicRunning: !!musicTimer, bundled: tracks.on }; },
    debug: function () { return { musicTarget: lastTargets.music, bedTarget: lastTargets.bed, musicTimer: !!musicTimer, layers: cur ? cur.plan : null }; },
    MOODS: MOODS, MOOD_NAMES: MOOD_NAMES, moodFor: moodFor, moodPlan: moodPlan, setMood: setMood, mood: function () { return mood; }, sting: sting, tracks: MOOD_TRACKS, recorded: recorded,
    hasAudio: function () { return !!getCtx(); }
  };
})(typeof window !== "undefined" ? window : globalThis);
