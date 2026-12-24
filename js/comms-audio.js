/* Calls and voicemails: chunked speech + a live, synced waveform + radio squelch. Self-contained.
   - Voice: speechSynthesis, short clause chunks with brief pauses, per-speaker pitch/rate, best English voice.
   - Waveform: SYNTHETIC. Browsers do not expose speechSynthesis audio to Web Audio, so the envelope is built
     from the transcript (chunk length, punctuation, seeded jitter) and timed from the chunk start/end events.
   - Web Audio only makes the squelch clicks and a faint noise bed (bandpass). The voice itself is not filtered.
   - If the tablet has no speech voices the call still "plays" silently with the waveform and live transcript. */
(function (global) {
  "use strict";
  var MS_PER_CHAR = 62, PAUSE_MS = 220, SLOT_MS = 60;
  function mulberry(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function chunk(text) {
    var parts = String(text || "").replace(/\s+/g, " ").match(/[^.!?]+[.!?]*["”']?/g) || [];
    var out = [];
    parts.forEach(function (p) {
      p = p.trim(); if (!p) return;
      while (p.length > 180) { var cut = p.lastIndexOf(", ", 170) + 1; if (cut < 40) cut = p.lastIndexOf(" ", 170); if (cut < 40) cut = 170; out.push(p.slice(0, cut).trim()); p = p.slice(cut).trim(); }
      if (p) out.push(p);
    });
    return out;
  }

  // Pure and testable: {chunks:[{text,startMs,durMs,amps:[0..1 per 60ms]}], totalMs}
  function envelope(text, seed, rate) {
    var rng = mulberry(typeof seed === "number" ? seed : 1), r = Math.max(0.5, Number(rate) || 1), t = 0, chunks = [];
    chunk(text).forEach(function (txt) {
      var dur = Math.max(400, Math.round(txt.length * MS_PER_CHAR / r)), n = Math.ceil(dur / SLOT_MS), amps = [], ph = rng() * 6;
      for (var i = 0; i < n; i += 1) {
        var syll = 0.5 + 0.5 * Math.sin(ph + i * 0.9 + Math.sin(i * 0.37) * 1.4);          // syllable-ish rhythm
        var edge = Math.min(1, i / 3, (n - 1 - i) / 3);                                       // soft start and end
        amps.push(Math.max(0.05, Math.min(1, (0.25 + 0.75 * syll) * (0.6 + 0.4 * rng()) * Math.max(0.2, edge))));
      }
      chunks.push({ text: txt, startMs: t, durMs: dur, amps: amps });
      t += dur + PAUSE_MS;
    });
    return { chunks: chunks, totalMs: t };
  }

  // ---- Voice choice. Browsers list many voices of very different quality. Every speaker gets the best ones available,
  // never an old robotic or novelty voice, and different speakers are spread across the good voices.
  var NOVELTY = /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|grandma|grandpa|rocko|shelley|flo|eddy|reed|sandy)\b/i;
  var ROBOTIC = /espeak|festival|flite|pico|mbrola|microsoft (david|zira|mark|hazel|george|susan|james|richard|linda|catherine) (desktop|mobile)?\b(?!.*(online|natural))/i;
  var GOOD_APPLE = /\b(samantha|daniel|karen|moira|tessa|serena|ava|allison|susan|oliver|stephanie|nicky|evan|zoe)\b/i;
  // Which gender does this installed voice sound like? "f", "m" or null (unknown). Names are the only hint the speech API gives us.
  var FEMALE_V = /\b(zira|hazel|susan|samantha|victoria|karen|moira|tessa|fiona|allison|ava|emma|joanna|salli|kendra|kimberly|ivy|amy|aria|jenny|libby|sonia|michelle|ana|clara|natasha|catherine|heather|linda|sara|nicole|olivia|serena|veena|kate|female|woman|girl)\b|#female_|-sfg\b|en-us-x-(tpf|sfg|iob)/i;
  var MALE_V = /\b(david|mark|guy|ryan|daniel|alex|fred|tom|oliver|george|james|matthew|joey|justin|brian|arthur|aaron|christopher|eric|roger|russell|thomas|rishi|male|man|boy)\b|#male_|-iom\b|en-us-x-(iol|tpd)/i;
  function genderOf(v) { var n = String((v && v.name) || ""); if (FEMALE_V.test(n)) return "f"; if (MALE_V.test(n)) return "m"; return null; }
  function genderAdj(v, gender) { if (!gender) return 0; var g = genderOf(v); return !g ? 0 : g === gender ? 40 : -60; }
  // A number for how natural a voice is likely to sound (higher is better). Pure, so it can be tested.
  function voiceScore(v, lang) {
    var n = String((v && v.name) || ""), l = String((v && v.lang) || "").toLowerCase().replace("_", "-"), sc = 0, want = String(lang || "en-US").toLowerCase();
    if (NOVELTY.test(n)) return -500;
    if (/espeak|festival|flite|pico\b|mbrola/i.test(n)) return -300;
    if (/natural|neural|online/i.test(n)) sc += 60;                         // Microsoft Natural / Edge online voices
    if (/premium|enhanced|siri/i.test(n)) sc += 50;                         // Apple downloaded voices
    if (/^google\b/i.test(n)) sc += 32;                                     // Chrome / Android Google voices
    if (GOOD_APPLE.test(n)) sc += 22;
    if (/x-[a-z]{3,4}.*(network|local)|#(male|female)_/i.test(n)) sc += 12;   // Android / Fire TTS engine voices
    if (/^microsoft .*(desktop)/i.test(n) || /^microsoft (david|zira|mark|hazel)\b/i.test(n)) sc -= 28;   // legacy Windows voices
    if (l === want) sc += 14; else if (l.slice(0, 2) === want.slice(0, 2)) sc += 6;
    if (/^en-(us|gb)$/.test(l)) sc += 4;
    if (v && v.localService) sc += 6;                                       // works offline
    return sc;
  }
  function seedOf(x) { var h = 7, t = String(x == null ? "" : x); for (var i = 0; i < t.length; i += 1) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h; }
  // lang (optional, e.g. "fr-CA"): voices matching it win; with none installed, fall back to English, then to anything.
  // prefer: a gentle nudge by name. seed (optional, e.g. the caller id): picks among the equally good top voices so speakers differ.
  function pickVoice(voices, prefer, lang, seed, gender) {
    var primary = String(lang || "en").split("-")[0].toLowerCase();
    var want = (voices || []).filter(function (v) { return (v.lang || "").toLowerCase().replace("_", "-").indexOf(primary) === 0; });
    var en = (voices || []).filter(function (v) { return /^en/i.test(v.lang || ""); });
    var pool = want.length ? want : en.length ? en : (voices || []);
    if (!pool.length) return null;
    var scored = pool.map(function (v, i) {
      var sc = voiceScore(v, lang) + genderAdj(v, gender), nm = (v.name || "").toLowerCase();
      for (var j = 0; j < (prefer || []).length; j += 1) if (nm.indexOf(prefer[j]) !== -1) { sc += 8; break; }
      if (v["default"]) sc += 2;
      return { v: v, sc: sc, i: i };
    }).sort(function (a, b) { return b.sc - a.sc || a.i - b.i; });
    var best = scored[0].sc, top = scored.filter(function (x) { return x.sc >= best - 6 && x.sc > -100; });
    if (!top.length) top = scored.filter(function (x) { return x.sc > -100; });
    if (!top.length) return scored[0].v;
    return (seed == null ? top[0] : top[seedOf(seed) % Math.min(top.length, 3)]).v;
  }
  // Rate and pitch for one speaker on one voice. Characters differ only a little (big pitch swings are what make speech sound robotic),
  // and a voice judged lower quality gets an even smaller difference.
  function tune(voice, v) {
    var q = voiceScore(v, v && v.lang), spread = q >= 40 ? 0.6 : q >= 15 ? 0.4 : 0.2;
    var pitch = Number(voice && voice.pitch), rate = Number(voice && voice.rate);
    if (!isFinite(pitch) || pitch <= 0) pitch = 1; if (!isFinite(rate) || rate <= 0) rate = 1;
    return { pitch: Math.max(0.8, Math.min(1.2, 1 + (pitch - 1) * spread)), rate: Math.max(0.88, Math.min(1.08, 0.97 + (rate - 1) * spread)) };
  }

  // ---- cast-level voice assignment (Wave 4) -------------------------------------------------------
  // Every speaker in the active cast gets their OWN voice when the device has enough decent ones: voices are
  // scored, then handed out best-first so nobody collapses onto the same voice. Only when the device has fewer
  // usable voices than speakers do two characters share one, and then a pitch/rate offset keeps them apart.
  var PITCH_SHIFTS = [0, 0.14, -0.14, 0.24, -0.24], RATE_SHIFTS = [0, 0.04, -0.04, 0.07, -0.07];
  var castList = [], castCache = null;
  function usableVoices(voices, lang) {
    var primary = String(lang || "en").split("-")[0].toLowerCase(), all = voices || [];
    var want = all.filter(function (v) { return (v.lang || "").toLowerCase().replace("_", "-").indexOf(primary) === 0; });
    var en = all.filter(function (v) { return /^en/i.test(v.lang || ""); });
    var pool = want.length ? want : en.length ? en : all;
    return pool.filter(function (v) { return voiceScore(v, lang) > -100; });
  }
  // list: [{id, prefer?}] in a stable order. Returns { id: {voice|null, pitchShift, rateShift, shared} } (never throws; empty voices -> voice null).
  function assignCast(voices, list, lang) {
    var out = {}, pool = usableVoices(voices, lang), uses = {};
    var ranked = pool.map(function (v, i) { return { v: v, sc: voiceScore(v, lang) + (v["default"] ? 2 : 0), i: i }; }).sort(function (a, b) { return b.sc - a.sc || a.i - b.i; });
    var floor = ranked.length ? ranked[0].sc - 30 : 0, good = ranked.filter(function (x) { return x.sc >= floor; });
    if (good.length < Math.min(ranked.length, (list || []).length)) good = ranked;        // not enough good ones: dip lower before sharing
    (list || []).forEach(function (m) {
      if (!ranked.length) { out[m.id] = { voice: null, pitchShift: 0, rateShift: 0, shared: false }; return; }
      var best = null, bestSc = -Infinity;
      good.forEach(function (x) {
        var nm = String(x.v.name || "").toLowerCase(), u = uses[x.i] || 0, sc = x.sc - u * 1000 + genderAdj(x.v, m.gender);     // unused voices always beat used ones; a voice that sounds like the character wins
        for (var j = 0; j < (m.prefer || []).length; j += 1) if (nm.indexOf(m.prefer[j]) !== -1) { sc += 8; break; }
        if (sc > bestSc) { bestSc = sc; best = x; }
      });
      var k = uses[best.i] || 0; uses[best.i] = k + 1;
      var gv = genderOf(best.v), mismatch = m.gender && gv && gv !== m.gender, nudge = m.gender && !gv ? (m.gender === "f" ? 0.1 : -0.1) : 0;   // unknown voice: lean the pitch toward the character
      out[m.id] = { voice: best.v, pitchShift: PITCH_SHIFTS[Math.min(k, PITCH_SHIFTS.length - 1)] + nudge + (mismatch ? (m.gender === "f" ? 0.12 : -0.12) : 0), rateShift: RATE_SHIFTS[Math.min(k, RATE_SHIFTS.length - 1)], shared: k > 0, gender: m.gender || null, voiceGender: gv };
    });
    return out;
  }
  function setCast(list) { castList = (list || []).map(function (m) { return { id: m.id, prefer: m.prefer || [], gender: m.gender || null }; }); castCache = null; }
  function castVoices() { try { return (global.speechSynthesis && global.speechSynthesis.getVoices && global.speechSynthesis.getVoices()) || []; } catch (e) { return []; } }
  // The voice for one speaker: from the cast plan when they are in it, otherwise the old seeded pick.
  function voiceFor(id, voices, prefer, lang, gender) {
    voices = voices || castVoices();
    var inCast = castList.some(function (m) { return String(m.id) === String(id); });
    if (!inCast) {
      var v = pickVoice(voices, prefer, lang, id, gender);
      return { voice: v, pitchShift: gender && !genderOf(v) ? (gender === "f" ? 0.1 : -0.1) : 0, rateShift: 0, shared: false };
    }
    if (!castCache || castCache.n !== voices.length) castCache = { n: voices.length, map: assignCast(voices, castList, lang) };
    return castCache.map[id] || { voice: null, pitchShift: 0, rateShift: 0, shared: false };
  }
  // tune() plus the sharing offsets.
  function tuneFor(voiceDef, plan) {
    var t = tune(voiceDef, plan && plan.voice);
    return { pitch: Math.max(0.7, Math.min(1.35, t.pitch + (plan ? plan.pitchShift : 0))), rate: Math.max(0.85, Math.min(1.12, t.rate + (plan ? plan.rateShift : 0))) };
  }

  var ac = null, bed = null, session = 0, raf = 0, timers = [];
  function audio() {
    if (ac) return ac;
    var C = global.AudioContext || global.webkitAudioContext; if (!C) return null;
    try { ac = new C(); } catch (e) { ac = null; } return ac;
  }
  var sfxVol = 1;                                   // desk Settings: effects volume (chimes, squelch)
  function setSfxVolume(v) { v = Number(v); sfxVol = isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; return sfxVol; }
  function burst(ms, freq, gain) {
    var a = audio(); if (!a) return;
    try {
      if (a.state === "suspended" && a.resume) a.resume();
      var len = Math.max(1, Math.floor(a.sampleRate * ms / 1000)), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i += 1) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      var src = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain();
      src.buffer = buf; bp.type = "bandpass"; bp.frequency.value = freq || 1800; bp.Q.value = 0.9; g.gain.value = (gain || 0.25) * sfxVol;
      src.connect(bp); bp.connect(g); g.connect(a.destination); src.start();
    } catch (e) {}
  }
  function startBed() {
    var a = audio(); if (!a) return;
    try {
      var len = a.sampleRate * 2, buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i += 1) d[i] = Math.random() * 2 - 1;
      var src = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain();
      src.buffer = buf; src.loop = true; bp.type = "bandpass"; bp.frequency.value = 1500; bp.Q.value = 0.7; g.gain.value = 0.012;
      src.connect(bp); bp.connect(g); g.connect(a.destination); src.start(); bed = { src: src };
    } catch (e) {}
  }
  function stopBed() { try { if (bed) bed.src.stop(); } catch (e) {} bed = null; }

  function draw(canvas, env, startAt, activeIdx) {
    var g = canvas.getContext && canvas.getContext("2d"); if (!g) return;
    var w = canvas.width = canvas.clientWidth || 300, h = canvas.height = canvas.clientHeight || 60, mid = h / 2;
    g.clearRect(0, 0, w, h);
    var total = Math.max(1, env.totalMs), now = performance.now() - startAt;
    var bars = Math.floor(w / 5);
    for (var i = 0; i < bars; i += 1) {
      var t = (i / bars) * total, c = null;
      for (var k = 0; k < env.chunks.length; k += 1) if (t >= env.chunks[k].startMs && t < env.chunks[k].startMs + env.chunks[k].durMs) { c = env.chunks[k]; break; }
      var amp = c ? c.amps[Math.min(c.amps.length - 1, Math.floor((t - c.startMs) / SLOT_MS))] : 0.04;
      var played = t <= now, live = Math.abs(t - now) < 260;
      g.fillStyle = live ? "#FFD76B" : played ? "#6FE3B0" : "#4A4380";
      var bh = Math.max(3, amp * (h - 8) * (live ? 1 + 0.15 * Math.sin(now / 40) : 1));
      g.fillRect(i * 5, mid - bh / 2, 3, bh);
    }
  }

  // Live calls: a flat idle line that only moves while someone is actually speaking, scrolling left like a real line meter.
  function drawLive(canvas, hist) {
    var g = canvas.getContext && canvas.getContext("2d"); if (!g) return;
    var w = canvas.width = canvas.clientWidth || 300, h = canvas.height = canvas.clientHeight || 60, mid = h / 2, bars = Math.floor(w / 5);
    g.clearRect(0, 0, w, h);
    for (var i = 0; i < bars; i += 1) {
      var a = hist[hist.length - bars + i], amp = a == null ? 0 : a, hot = i > bars - 4 && amp > 0.1;
      g.fillStyle = hot ? "#FFD76B" : amp > 0.1 ? "#6FE3B0" : "#4A4380";
      var bh = amp > 0.1 ? Math.max(3, amp * (h - 8)) : 2;
      g.fillRect(i * 5, mid - bh / 2, 3, bh);
    }
  }

  // item: {transcript|body, voice:{pitch,rate}, id}. ui: {canvas, mode:"live"|"recorded", onChunk(i, text), onEnd(), prefer, silent}
  // mode "live" (phone calls): the waveform stays flat until speech really starts. "recorded" (default: voicemail, answering machine,
  // audio puzzles): the whole message waveform is shown up front with a playhead.
  function play(item, ui) {
    stop(); ui = ui || {};
    var me = ++session, text = (item.transcript && item.transcript.join(" ")) || item.body || "";
    var env = envelope(text, global.CrumpledNotes ? global.CrumpledNotes.hash(String(item.id || "x")) : 7, item.voice && item.voice.rate);
    var synth = global.speechSynthesis, voices = synth && synth.getVoices ? synth.getVoices() : [], voice = pickVoice(voices, ui.prefer, item.voice && item.voice.lang, null, item.voice && item.voice.gender);
    var start = performance.now(), idx = -1, live = ui.mode === "live", speaking = false, spkAt = 0, hist = [], lastSample = 0;
    var seed = item.voiceSeed != null ? item.voiceSeed : (item.from && item.from.id != null ? item.from.id : item.id);   // one voice per SPEAKER, not per message
    var plan = voiceFor(seed, voices, ui.prefer, item.voice && item.voice.lang, item.voice && item.voice.gender);
    voice = plan.voice || voice; var tuned = tuneFor(item.voice, plan);
    burst(110, 2200, 0.28); startBed();
    function ampNow() {
      if (!speaking) return 0; var t = performance.now() - spkAt, c = env.chunks[idx]; if (!c) return 0;   // time since this chunk really began to sound
      var a = c.amps[Math.min(c.amps.length - 1, Math.max(0, Math.floor(t / SLOT_MS)))] || 0.3; return Math.max(0.12, a);
    }
    function frame() {
      if (me !== session) return;
      if (live) { var now = performance.now(); while (now - lastSample >= 50) { hist.push(ampNow()); lastSample += 50; if (!lastSample || now - lastSample > 500) lastSample = now; } if (hist.length > 400) hist.splice(0, hist.length - 400); drawLive(ui.canvas, hist); }
      else draw(ui.canvas, env, start, idx);
      raf = requestAnimationFrame(frame);
    }
    if (ui.canvas) { lastSample = performance.now(); frame(); }
    function finish() { if (me !== session) return; burst(140, 1500, 0.3); stopBed(); cancelAnimationFrame(raf); speaking = false; if (ui.canvas) { if (live) { hist.push(0); drawLive(ui.canvas, hist); } else draw(ui.canvas, env, start - env.totalMs - 1000, idx); } if (ui.onEnd) ui.onEnd(); }
    var useVoice = !!(synth && voices.length && !ui.silent && global.SpeechSynthesisUtterance);
    function next(i) {
      if (me !== session) return;
      if (i >= env.chunks.length) { finish(); return; }
      idx = i; start = performance.now() - env.chunks[i].startMs;         // keep the playhead locked to the chunk being spoken
      if (ui.onChunk) ui.onChunk(i, env.chunks[i].text);
      speaking = !useVoice; spkAt = performance.now(); var done = false, after = function () { if (done || me !== session) return; done = true; speaking = false; timers.push(setTimeout(function () { next(i + 1); }, PAUSE_MS)); };
      if (useVoice) {
        try {
          var u = new global.SpeechSynthesisUtterance(env.chunks[i].text);
          u.pitch = tuned.pitch; u.rate = tuned.rate; if (voice) u.voice = voice; u.lang = (item.voice && item.voice.lang) || "en-US"; u.volume = item.voice && typeof item.voice.volume === "number" ? Math.max(0, Math.min(1, item.voice.volume)) : 1; if (voice) u.voice = voice;
          u.onstart = function () { if (me === session && !done) { speaking = true; spkAt = performance.now(); } }; u.onend = after; u.onerror = after; synth.speak(u);
          timers.push(setTimeout(function () { if (me === session && !done && !speaking) { speaking = true; spkAt = performance.now(); } }, 1800));   // some tablets never fire onstart (a slow voice load can take a second)
          timers.push(setTimeout(after, env.chunks[i].durMs * 2 + 1500));   // some tablets never fire onend
          return;
        } catch (e) {}
      }
      timers.push(setTimeout(after, env.chunks[i].durMs));
    }
    try { if (synth) synth.cancel(); } catch (e) {}
    next(0);
    return { env: env, voiced: useVoice };
  }
  function stop() {
    session += 1; cancelAnimationFrame(raf); timers.forEach(clearTimeout); timers = []; stopBed();
    try { if (global.speechSynthesis) global.speechSynthesis.cancel(); } catch (e) {}
  }

  // Two-note ring / chime for an incoming call (Web Audio oscillators, no files).
  function chime(kind) {
    var a = audio(); if (!a) return;
    try {
      if (a.state === "suspended" && a.resume) a.resume();
      var notes = kind === "chief" ? [660, 880] : [880, 660, 880];
      notes.forEach(function (f, i) {
        var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.22;
        o.type = "sine"; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.18 * sfxVol), t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
        o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.22);
      });
    } catch (e) {}
  }

  // Tiny interface sounds (Web Audio, no files): a soft tick on hover, a click on tap, a two-note ping for new messages.
  var lastTick = 0;
  function sfx(kind) {
    var a = audio(); if (!a) return;
    try {
      var now = Date.now();
      if (kind === "tick") { if (now - lastTick < 90) return; lastTick = now; }
      if (a.state === "suspended" && a.resume) a.resume();
      var spec = kind === "tick" ? [[1900, 0, 0.03, 0.04]] : kind === "click" ? [[760, 0, 0.06, 0.09], [1140, 0.03, 0.05, 0.05]]
        : kind === "radio" ? [[1320, 0, 0.08, 0.1], [1760, 0.11, 0.08, 0.1], [1320, 0.24, 0.16, 0.09]]                     // Wave 38: crisp two-tone walkie alert for new Comms
        : kind === "text" ? [[1568, 0, 0.07, 0.09], [1568, 0.1, 0.07, 0.09], [2093, 0.2, 0.1, 0.08]]          // quick triple blip = SMS
        : kind === "typing" ? [[440, 0, 0.05, 0.035], [494, 0.16, 0.05, 0.035], [554, 0.32, 0.06, 0.035]]                // three soft bubble pops while a text is being typed
        : kind === "lock" ? [[1318, 0, 0.16, 0.08], [1976, 0.14, 0.3, 0.085], [1976, 0.52, 0.24, 0.03]]            // radar ping + soft echo = candidate pins locked on
        : kind === "email" ? [[523, 0, 0.3, 0.08], [659, 0.12, 0.3, 0.07], [784, 0.24, 0.45, 0.07]]              // soft rising chord = mail
        : [[988, 0, 0.14, 0.1], [1319, 0.13, 0.22, 0.1]];
      spec.forEach(function (n) {
        var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + n[1];
        o.type = kind === "notify" || kind === "email" || kind === "typing" || kind === "lock" ? "sine" : kind === "text" ? "square" : "triangle"; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, n[3] * sfxVol), t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + n[2]);
        o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + n[2] + 0.02);
      });
    } catch (e) {}
  }

  // Wave 17: "Comms Down" cue - a short burst of filtered radio static (Web Audio noise, no file) played before a fallback voice line.
  function staticBurst() {
    var a = audio(); if (!a) return;
    try {
      if (a.state === "suspended" && a.resume) a.resume();
      var dur = 0.42, n = Math.floor(a.sampleRate * dur), buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < n; i += 1) d[i] = (Math.random() * 2 - 1) * (Math.random() < 0.08 ? 1 : 0.55);
      var src = a.createBufferSource(), bp = a.createBiquadFilter(), g = a.createGain(), t = a.currentTime;
      src.buffer = buf; bp.type = "bandpass"; bp.frequency.value = 2400; bp.Q.value = 0.8;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.05 * sfxVol), t + 0.03); g.gain.setValueAtTime(Math.max(0.0002, 0.035 * sfxVol), t + 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp); bp.connect(g); g.connect(a.destination); src.start(t); src.stop(t + dur + 0.02);
      statics += 1;
    } catch (e) {}
  }
  var statics = 0;

  global.CommsAudio = { staticBurst: staticBurst, staticCount: function () { return statics; }, setSfxVolume: setSfxVolume, audioContext: audio, sfx: sfx, chime: chime, chunk: chunk, envelope: envelope, pickVoice: pickVoice, genderOf: genderOf, assignCast: assignCast, setCast: setCast, voiceFor: voiceFor, tuneFor: tuneFor, voiceScore: voiceScore, tune: tune, play: play, stop: stop, SLOT_MS: SLOT_MS, PAUSE_MS: PAUSE_MS };
})(typeof window !== "undefined" ? window : globalThis);
