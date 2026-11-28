/* Voice input with a safety net. Web Speech API (SpeechRecognition / webkitSpeechRecognition) where it exists,
   tolerant matching so a 7-year-old's wording or pronunciation still counts, and a clear reason code when voice
   cannot be used so the caller shows its tap buttons. Nothing here is ever required to progress.
   Pure parts (normalize, match) are testable in Node. */
(function (global) {
  "use strict";
  var FILLER = { the: 1, a: 1, an: 1, um: 1, uh: 1, er: 1, like: 1, please: 1, so: 1, well: 1, and: 1, to: 1, i: 1, it: 1, is: 1, my: 1, me: 1 };
  // Common kid phrasings and mishearings folded into one word.
  var SYN = { yeah: "yes", yep: "yes", yup: "yes", yas: "yes", ok: "yes", okay: "yes", sure: "yes", accept: "yes", accepted: "yes", definitely: "yes", absolutely: "yes",
    nope: "no", nah: "no", never: "no", later: "later", wait: "later", "not yet": "later", maybe: "later", busy: "later",
    whats: "what", wut: "what", huh: "what", why: "what", explain: "what", more: "what", tell: "what",
    france: "france", parus: "paris" };

  function normalize(s) {
    return String(s == null ? "" : s).toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  }
  var SYNKEYS = Object.keys(SYN).filter(function (k) { return k.length >= 5 && k.indexOf(" ") < 0; });
  function fold(t) {
    if (SYN[t]) return SYN[t];
    if (t.length >= 5) for (var i = 0; i < SYNKEYS.length; i++) if (close(t, SYNKEYS[i])) return SYN[SYNKEYS[i]];   // "acsept" -> accept -> yes
    return t;
  }
  function tokens(s) {
    return normalize(s).split(" ").filter(Boolean).map(fold).filter(function (t) { return !FILLER[t] || t === "yes" || t === "no"; });
  }
  function lev(a, b) {
    if (a === b) return 0; var m = a.length, n = b.length; if (!m) return n; if (!n) return m;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) { cur[0] = i; for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur.slice(); }
    return prev[n];
  }
  // Words match if equal, or close enough: 1 slip for 4-6 letter words, 2 for 7+, none for short words.
  function close(a, b) {
    if (a === b) return true; var L = Math.max(a.length, b.length);
    if (L <= 3) return false;
    return lev(a, b) <= (L >= 7 ? 2 : 1);
  }
  // intents: [{ id, words: ["yes","accept"] }]  -> { id, score, heard } | null. Best score wins; ties favour the earlier intent.
  function match(heard, intents) {
    var toks = tokens(heard), best = null;
    if (!toks.length) return null;
    var joined = " " + toks.join(" ") + " ";
    (intents || []).forEach(function (it, idx) {
      var score = 0;
      (it.words || []).forEach(function (w) {
        var ws = tokens(w); if (!ws.length) return;
        var phrase = ws.join(" ");
        if (joined.indexOf(" " + phrase + " ") >= 0) { score = Math.max(score, 3 + ws.length); return; }
        var hit = ws.filter(function (x) { return toks.some(function (t) { return close(t, x); }); }).length;
        if (hit === ws.length) score = Math.max(score, 2 + ws.length);
      });
      if (score && (!best || score > best.score)) best = { id: it.id, score: score, idx: idx };
    });
    return best ? { id: best.id, score: best.score, heard: normalize(heard) } : null;
  }

  function Ctor() { return global.SpeechRecognition || global.webkitSpeechRecognition || null; }
  function supported() { return !!Ctor(); }
  function online() { return typeof navigator === "undefined" || navigator.onLine !== false; }   // most engines need the network
  var active = null;
  function cancel() { if (active) { try { active.abort(); } catch (e) {} active = null; } }

  // listen(intents, { ms: 7000, lang: "en-US" }) -> Promise<{ ok, via, id, heard, reason }>
  // reason: "unsupported" | "offline" | "denied" | "silent" | "nomatch" | "error". Never rejects.
  function listen(intents, opts) {
    opts = opts || {};
    var C = Ctor();
    if (!C) return Promise.resolve({ ok: false, reason: "unsupported" });
    if (!online()) return Promise.resolve({ ok: false, reason: "offline" });
    cancel();
    return new Promise(function (resolve) {
      var rec, done = false, heard = "", timer;
      function end(r) { if (done) return; done = true; clearTimeout(timer); active = null; try { rec.abort(); } catch (e) {} resolve(r); }
      try {
        rec = new C(); rec.lang = opts.lang || "en-US"; rec.interimResults = true; rec.maxAlternatives = 3; rec.continuous = false;
      } catch (e) { resolve({ ok: false, reason: "error" }); return; }
      active = rec;
      rec.onresult = function (ev) {
        var alts = [];
        for (var i = ev.resultIndex || 0; i < ev.results.length; i++) for (var j = 0; j < ev.results[i].length; j++) alts.push(ev.results[i][j].transcript);
        heard = alts[0] || heard;
        if (opts.onHeard) { try { opts.onHeard(heard); } catch (e) {} }
        var final = ev.results[ev.results.length - 1].isFinal, m = null;
        for (var k = 0; k < alts.length && !m; k++) m = match(alts[k], intents);
        if (m && (final || m.score >= 4)) end({ ok: true, via: "voice", id: m.id, heard: heard });
      };
      rec.onerror = function (ev) { var e = ev && ev.error; end({ ok: false, reason: e === "not-allowed" || e === "service-not-allowed" ? "denied" : e === "no-speech" ? "silent" : e === "network" ? "offline" : "error", heard: heard }); };
      rec.onend = function () { end({ ok: false, reason: heard ? "nomatch" : "silent", heard: heard }); };
      timer = setTimeout(function () { end({ ok: false, reason: heard ? "nomatch" : "silent", heard: heard }); }, opts.ms || 7000);
      try { rec.start(); } catch (e) { end({ ok: false, reason: "error" }); }
    });
  }
  // Plain words for each reason, shown next to the buttons.
  function reasonText(r) {
    return r === "unsupported" ? "Voice isn't available on this tablet. Tap an answer instead."
      : r === "offline" ? "No internet, so voice is off. Tap an answer instead."
      : r === "denied" ? "The microphone is off. Tap an answer instead."
      : r === "nomatch" ? "I didn't catch that. Try again or tap an answer."
      : r === "silent" ? "I didn't hear anything. Try again or tap an answer."
      : "Voice didn't work. Tap an answer instead.";
  }

  global.VoiceInput = { normalize: normalize, tokens: tokens, lev: lev, match: match, supported: supported, listen: listen, cancel: cancel, reasonText: reasonText };
})(typeof window !== "undefined" ? window : globalThis);
