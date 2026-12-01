/* Midnight Agency - the STOLEN OBJECT of a case (Wave 5): a name, a drawn illustration and a physical first clue.
 * Pure data + inline SVG (no image files). forCrime(crime) picks the object from the crime's own text, so the picture always
 * matches what the brief says was taken / is about to be taken. */
(function (global) {
  "use strict";
  var P = 'fill="none" stroke="#2a1f12" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
  var KINDS = {
    "record-book": { name: "Record book", noun: "a record book", look: "thick cloth cover, brass corners, a ribbon bookmark",
      lead: "A fake copy was left on the shelf, but its pages smell of fresh glue.",
      svg: '<rect x="30" y="22" width="100" height="76" rx="6" fill="#8b3a2b" ' + P + '/><rect x="40" y="30" width="80" height="60" rx="3" fill="#f3e4c0" ' + P + '/><path d="M50 48h60M50 58h60M50 68h46" ' + P + '/><path d="M96 22v34l8-7 8 7V22" fill="#d9a441" ' + P + '/><path d="M30 34h8M30 86h8" ' + P + '/>' },
    "key-switch": { name: "Key switch", noun: "a key switch", look: "heavy metal lever with a red handle and a brass key",
      lead: "Oily fingerprints on the empty control panel, and a tiny brass key shaving on the floor.",
      svg: '<rect x="34" y="28" width="92" height="64" rx="8" fill="#6c7380" ' + P + '/><circle cx="80" cy="60" r="20" fill="#3b4150" ' + P + '/><path d="M80 60L98 40" stroke="#c0392b" stroke-width="9" stroke-linecap="round"/><circle cx="98" cy="40" r="7" fill="#e74c3c" ' + P + '/><circle cx="46" cy="40" r="3" fill="#d9a441"/><circle cx="114" cy="80" r="3" fill="#d9a441"/>' },
    "secret-boxes": { name: "Secret boxes", noun: "a stack of sealed boxes", look: "plain wooden crates tied with rope and a wax seal",
      lead: "Frosty rope fibres and a wax-seal smudge near the loading gate.",
      svg: '<rect x="28" y="56" width="58" height="42" ' + P + ' fill="#c9965a"/><rect x="74" y="36" width="56" height="62" ' + P + ' fill="#b9854a"/><path d="M28 70h58M74 54h56M57 56v42M102 36v62" ' + P + '/><circle cx="102" cy="68" r="8" fill="#c0392b" ' + P + '/>' },
    "brass-bell": { name: "Shiny brass bell", noun: "a shiny brass bell", look: "polished brass, a curly handle and a deep ring",
      lead: "A faint ringing was heard in the crowd, and one handle-shaped smudge was left on the stage.",
      svg: '<path d="M50 88c0-24 4-46 30-46s30 22 30 46z" fill="#e0b043" ' + P + '/><path d="M44 88h72" ' + P + '/><circle cx="80" cy="96" r="7" fill="#b8862b" ' + P + '/><path d="M72 42c0-12 16-12 16 0" ' + P + '/><path d="M62 58c2-8 6-12 12-14" stroke="#fff6cf" stroke-width="3" fill="none" stroke-linecap="round"/>' },
    "mystery-crate": { name: "Mystery crate", noun: "something valuable", look: "a plain crate with a missing label",
      lead: "An empty spot where something heavy sat, and a trail of scuff marks leading outside.",
      svg: '<rect x="36" y="34" width="88" height="62" ' + P + ' fill="#c9965a"/><path d="M36 34l88 62M124 34L36 96" ' + P + '/><text x="80" y="72" text-anchor="middle" font-family="Georgia,serif" font-size="30" font-weight="700" fill="#2a1f12">?</text>' }
  };
  var BY_TYPE = { heist: "record-book", sabotage: "key-switch", smuggling: "secret-boxes", caper: "brass-bell" };
  function kindFor(crime) {
    crime = crime || {}; var t = (String(crime.summaryAction || "") + " " + String(crime.typeId || "")).toLowerCase();
    if (/record book|book/.test(t)) return "record-book";
    if (/switch|control box|signal/.test(t)) return "key-switch";
    if (/boxes|handoff|delivery|smuggl/.test(t)) return "secret-boxes";
    if (/bell|caper|trick/.test(t)) return "brass-bell";
    return BY_TYPE[crime.typeId] || "mystery-crate";
  }
  function forCrime(crime) {
    var id = kindFor(crime), k = KINDS[id], recovery = !crime || crime.mode !== "thwart";
    return { id: id, name: k.name, noun: k.noun, look: k.look, lead: k.lead, status: recovery ? "STOLEN" : "TARGETED", svg: svg(id) };
  }
  // 160x120 illustration on a soft evidence-bag backdrop.
  function svg(id) {
    var k = KINDS[id] || KINDS["mystery-crate"];
    return '<svg viewBox="0 0 160 120" role="img" aria-label="' + k.name + '" xmlns="http://www.w3.org/2000/svg"><rect width="160" height="120" rx="10" fill="#f6ecd6"/><rect x="6" y="6" width="148" height="108" rx="7" fill="none" stroke="#b9a67f" stroke-dasharray="5 4"/>' + k.svg + '</svg>';
  }
  global.StolenObject = { KINDS: KINDS, kindFor: kindFor, forCrime: forCrime, svg: svg };
})(typeof window !== "undefined" ? window : globalThis);
