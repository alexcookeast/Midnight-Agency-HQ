/* Midnight Agency - locked voice cast (Wave 17).
 * One place to edit who sounds like what. Kokoro voice ids are used by scripts/generate-voice-clips.mjs to bake clips;
 * the "speech" block tells the speechSynthesis fallback which browser voice, pitch and rate to use for the same character.
 * Kokoro lang codes: a=US English, b=UK English, e=Spanish, f=French, h=Hindi, i=Italian, j=Japanese, p=Brazilian Portuguese, z=Mandarin.
 * Languages Kokoro has no voice for (German, Polish, Norwegian, Irish, Arabic...) set kokoro:null and fall back to a clean English voice. */
(function (global) {
  "use strict";
  var CAST = {
    sofia: { role: "sofia", name: "Sofia Reyes", kokoro: { voice: "af_heart", lang: "a", speed: 1.0 }, speech: { gender: "f", pitch: 1.05, rate: 1.0, lang: "en-US", prefer: ["jenny", "aria", "samantha", "zira", "female"] }, note: "warm, grounded, friendly partner" },
    chief: { role: "chief", name: "The Chief", kokoro: { voice: "bm_george", lang: "b", speed: 0.93 }, speech: { gender: "m", pitch: 0.9, rate: 0.95, lang: "en-GB", prefer: ["ryan", "daniel", "george", "guy", "male"] }, note: "crisp, authoritative, theatrical" }
  };
  // heritage language -> suspect voice. Two voices per locale (one each way); the suspect id picks one. fallback = clean English voice
  var LOCALES = {
    en: { speech: { lang: "en-GB", pitch: 1.0, rate: 1.0 }, voices: [{ voice: "bf_emma", lang: "b", g: "f" }, { voice: "bm_lewis", lang: "b", g: "m" }] },
    fr: { speech: { lang: "fr-FR", pitch: 1.0, rate: 1.0 }, voices: [{ voice: "ff_siwis", lang: "f", g: "f" }] },
    es: { speech: { lang: "es-ES", pitch: 1.0, rate: 1.0 }, voices: [{ voice: "ef_dora", lang: "e", g: "f" }, { voice: "em_alex", lang: "e", g: "m" }] },
    it: { speech: { lang: "it-IT", pitch: 1.0, rate: 1.0 }, voices: [{ voice: "if_sara", lang: "i", g: "f" }, { voice: "im_nicola", lang: "i", g: "m" }] },
    ja: { speech: { lang: "ja-JP", pitch: 1.05, rate: 1.0 }, voices: [{ voice: "jf_alpha", lang: "j", g: "f" }, { voice: "jm_kumo", lang: "j", g: "m" }] },
    zh: { speech: { lang: "zh-CN", pitch: 1.0, rate: 1.0 }, voices: [{ voice: "zf_xiaoxiao", lang: "z", g: "f" }, { voice: "zm_yunxi", lang: "z", g: "m" }] },
    hi: { speech: { lang: "hi-IN", pitch: 1.0, rate: 1.0 }, voices: [{ voice: "hf_alpha", lang: "h", g: "f" }, { voice: "hm_omega", lang: "h", g: "m" }] },
    pt: { speech: { lang: "pt-BR", pitch: 1.0, rate: 1.0 }, voices: [{ voice: "pf_dora", lang: "p", g: "f" }, { voice: "pm_alex", lang: "p", g: "m" }] },
    de: { speech: { lang: "de-DE", pitch: 1.0, rate: 1.0 }, voices: [], fallback: "en" },
    pl: { speech: { lang: "pl-PL", pitch: 1.0, rate: 1.0 }, voices: [], fallback: "en" },
    no: { speech: { lang: "nb-NO", pitch: 1.0, rate: 1.0 }, voices: [], fallback: "en" },
    ga: { speech: { lang: "en-IE", pitch: 1.0, rate: 1.0 }, voices: [], fallback: "en" },
    ar: { speech: { lang: "ar-SA", pitch: 1.0, rate: 1.0 }, voices: [], fallback: "en" }
  };
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  function localeOf(lang) { return String(lang || "en").toLowerCase().split("-")[0]; }
  // role + (optional) language + suspect id -> the locked profile used by both the generator and the runtime fallback
  function profileFor(role, lang, suspectId) {
    if (role === "sofia" || role === "chief") { var c = CAST[role], ov = (global.CastStore && global.CastStore.voice(role)) || {}, sp0 = c.speech, sp = { gender: sp0.gender, pitch: ov.pitch || sp0.pitch, rate: ov.rate || sp0.rate, lang: sp0.lang, prefer: sp0.prefer }; return { role: role, voice: ov.kokoro || c.kokoro.voice, kLang: ov.kokoro ? (ov.kokoro.charAt(0) === "a" ? "a" : "b") : c.kokoro.lang, speed: ov.speed || c.kokoro.speed, speech: sp, native: true, locale: "en" }; }
    var loc = localeOf(lang), L = LOCALES[loc] || LOCALES.en, native = L.voices.length > 0, use = native ? L : LOCALES[L.fallback || "en"], v = use.voices[hash(suspectId || "x") % use.voices.length];
    return { role: "suspect", voice: v.voice, kLang: v.lang, speed: 1.0, speech: { gender: v.g, pitch: L.speech.pitch, rate: L.speech.rate, lang: L.speech.lang, prefer: [] }, native: native, locale: loc, fallbackLocale: native ? null : (L.fallback || "en") };
  }
  global.VoiceCast = { CAST: CAST, LOCALES: LOCALES, profileFor: profileFor, localeOf: localeOf, hash: hash };
  if (typeof module !== "undefined" && module.exports) module.exports = global.VoiceCast;
})(typeof window !== "undefined" ? window : globalThis);
