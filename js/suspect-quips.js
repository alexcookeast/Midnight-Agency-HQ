/* Midnight Agency - multilingual CAUGHT! quips (Wave 17). Edit freely: one array of { lang, native, en } per heritage.
 * Rules (enforced by tests/wave17.test.js): native is 1-3 words, en is a short snappy subtitle, kid-friendly, and neither
 * names a person, a country/language or any Dossier trait. The language itself is flavour, not a clue. */
(function (global) {
  "use strict";
  var Q = {
    english:  [{ lang: "en", native: "Blimey!", en: "Well, that's torn it!" }, { lang: "en", native: "Cheerio, chap!", en: "Oh well, bye for now!" }, { lang: "en", native: "Good show!", en: "Nicely done, detective!" }],
    french:   [{ lang: "fr", native: "Zut alors!", en: "Oh, rats!" }, { lang: "fr", native: "Sacré bleu!", en: "Goodness me!" }, { lang: "fr", native: "Oh là là!", en: "Oh my!" }],
    german:   [{ lang: "de", native: "Donnerwetter!", en: "Well, I'll be!" }, { lang: "de", native: "Ach du Schreck!", en: "Oh my goodness!" }, { lang: "de", native: "Gut gemacht!", en: "Well done!" }],
    irish:    [{ lang: "ga", native: "Maith thú!", en: "Good for you!" }, { lang: "en", native: "Begorrah!", en: "Well, I never!" }, { lang: "en", native: "Ah, sure!", en: "Ah, you got me!" }],
    "west-african": [{ lang: "en", native: "Wahala!", en: "Trouble!" }, { lang: "en", native: "Oya, bravo!", en: "Okay, you win!" }, { lang: "en", native: "Chai!", en: "Oh dear!" }],
    japanese: [{ lang: "ja", native: "やられた！", en: "You got me!" }, { lang: "ja", native: "まいった！", en: "I give up!" }, { lang: "ja", native: "すごい！", en: "Wow, impressive!" }],
    "mexican-central-american": [{ lang: "es", native: "¡Ay, caramba!", en: "Oh my gosh!" }, { lang: "es", native: "¡Órale!", en: "Wow, nice one!" }, { lang: "es", native: "¡Me atraparon!", en: "You caught me!" }],
    scandinavian: [{ lang: "no", native: "Huff da!", en: "Oh dear!" }, { lang: "no", native: "Så flott!", en: "Well done!" }, { lang: "no", native: "Uff!", en: "Oof!" }],
    "south-asian": [{ lang: "hi", native: "अरे बाप रे!", en: "Oh my goodness!" }, { lang: "hi", native: "वाह!", en: "Wow!" }, { lang: "hi", native: "बहुत बढ़िया!", en: "Very well done!" }],
    "eastern-european": [{ lang: "pl", native: "O rany!", en: "Oh boy!" }, { lang: "pl", native: "Brawo!", en: "Bravo!" }, { lang: "pl", native: "Ojej!", en: "Oh dear!" }],
    "mediterranean-levant": [{ lang: "it", native: "Mamma mia!", en: "Oh my!" }, { lang: "it", native: "Che sorpresa!", en: "What a surprise!" }, { lang: "ar", native: "يا سلام!", en: "Wow, amazing!" }],
    "south-american": [{ lang: "es", native: "¡Qué barbaridad!", en: "How outrageous!" }, { lang: "es", native: "¡Ché, qué bueno!", en: "Hey, nicely done!" }, { lang: "pt", native: "Caramba!", en: "Wow!" }],
    "east-asian": [{ lang: "zh", native: "糟糕！", en: "Oh no!" }, { lang: "zh", native: "厉害！", en: "Impressive!" }, { lang: "zh", native: "哎呀！", en: "Oops!" }],
    "default":  [{ lang: "it", native: "Mamma mia!", en: "Oh my!" }, { lang: "es", native: "¡Caramba!", en: "Wow!" }, { lang: "fr", native: "Zut alors!", en: "Oh, rats!" }, { lang: "zh", native: "糟糕！", en: "Oh no!" }]
  };
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h; }
  // suspect { id, ethnicity } -> { lang, native, en, heritage }
  function forSuspect(s) {
    var key = s && s.ethnicity && Q[s.ethnicity] ? s.ethnicity : "default", pool = Q[key], q = pool[(hash((s && s.id) || "") >>> 5) % pool.length];
    return { lang: q.lang, native: q.native, en: q.en, heritage: key };
  }
  global.SuspectQuips = { QUIPS: Q, forSuspect: forSuspect };
  if (typeof module !== "undefined" && module.exports) module.exports = global.SuspectQuips;
})(typeof window !== "undefined" ? window : globalThis);
