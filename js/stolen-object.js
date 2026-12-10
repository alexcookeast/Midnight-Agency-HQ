/* Midnight Agency - the STOLEN OBJECT of a case (Wave 5): a name, a drawn illustration and a physical first clue.
 * Pure data; pictures are real image assets (assets/treasures/) with a placeholder fallback. forCrime(crime) picks the object from the crime's own text, so the picture always
 * matches what the brief says was taken / is about to be taken. */
(function (global) {
  "use strict";
  var KINDS = {
    "record-book": { name: "Record book", noun: "a record book", look: "thick cloth cover, brass corners, a ribbon bookmark",
      lead: "A fake copy was left on the shelf, but its pages smell of fresh glue." },
    "key-switch": { name: "Key switch", noun: "a key switch", look: "heavy metal lever with a red handle and a brass key",
      lead: "Oily fingerprints on the empty control panel, and a tiny brass key shaving on the floor." },
    "secret-boxes": { name: "Secret boxes", noun: "a stack of sealed boxes", look: "plain wooden crates tied with rope and a wax seal",
      lead: "Frosty rope fibres and a wax-seal smudge near the loading gate." },
    "brass-bell": { name: "Shiny brass bell", noun: "a shiny brass bell", look: "polished brass, a curly handle and a deep ring",
      lead: "A faint ringing was heard in the crowd, and one handle-shaped smudge was left on the stage." },
    "mystery-crate": { name: "Mystery crate", noun: "something valuable", look: "a plain crate with a missing label",
      lead: "An empty spot where something heavy sat, and a trail of scuff marks leading outside." }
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
    var recovery = !crime || crime.mode !== "thwart", T = global.Treasures && crime && crime.treasure ? global.Treasures.byId(crime.treasure) : null;
    if (T) return { id: T.id, name: T.name, noun: T.noun, look: T.look, lead: T.lead, venue: T.venue, fun: T.fun, placeId: T.placeId, treasure: true, status: recovery ? "STOLEN" : "TARGETED", image: T.image, svg: "" };
    var id = kindFor(crime), k = KINDS[id];
    return { id: id, name: k.name, noun: k.noun, look: k.look, lead: k.lead, venue: null, treasure: false, status: recovery ? "STOLEN" : "TARGETED", image: "assets/treasures/" + id + ".jpg", svg: "" };   // generic stand-in: no drawn art, a photo can still be dropped in
  }
  // Wave 9: no drawn art any more. Photos live in assets/treasures/<id>.jpg (see js/image-assets.js); svg() is kept as an empty shim.
  function svg() { return ""; }
  global.StolenObject = { KINDS: KINDS, kindFor: kindFor, forCrime: forCrime, svg: svg };
})(typeof window !== "undefined" ? window : globalThis);
