/* Midnight Agency - gang flavour, personal quirks and CAUGHT! quips (Wave 16).
 * Gang M.O. + Calling Card come from the suspect's crime ring; the quirk and the quip are picked deterministically from the suspect id.
 * Every line is kid-friendly and spoiler-free: no names, no destinations, nothing that matches a filterable Dossier trait. Pure and Node-testable. */
(function (global) {
  "use strict";
  var GANGS = {
    hosers:        { mo: "Snowy-town capers: swipes landmark souvenirs, then slips away on night trains.", card: "One lonely mitten, left behind." },
    "night-shift": { mo: "Works after midnight: museums, timetables and coded payphone calls.", card: "A paper clock stopped at 12:00." }
  };
  var QUIRKS = [
    "Hums the same three notes when thinking.", "Can never walk past a vending machine without checking the coin slot.", "Straightens every picture frame in the room.",
    "Taps the table twice before saying goodbye.", "Collects tiny paper umbrellas from fancy drinks.", "Counts every staircase step out loud.",
    "Whistles when nervous, always off-key.", "Refuses to sit with their back to a door.", "Writes every note in purple ink.", "Keeps a snack in every pocket.",
    "Says \"splendid\" about almost everything.", "Rings every bell they walk past.", "Folds old receipts into paper boats.", "Politely winks at statues.",
    "Claps once whenever a plan works.", "Gives a tiny bow before opening any door.", "Carries a shiny bottle cap everywhere.", "Cannot resist a really good pun.",
    "Stirs tea exactly seven times.", "Waves at passing trains, even when hiding."
  ];
  var QUIPS = [
    "Ha! A perfect plan... and a terrible map.", "Okay, okay, you got me. Fair and square!", "Next time I'm taking the long way round.",
    "Who knew detectives could be this speedy?", "Mind if I finish my snack before the paperwork?", "That plan looked so good on paper...",
    "Well played! I did NOT see that coming.", "Curses! Foiled by a very clever agent.", "I'd have gotten away with it, if it weren't for you two!",
    "Fine, you win this round. I'm keeping my shiny bottle cap, though.", "Tell the others I was brilliant until the very end.", "Oh dear. I left the getaway plan at home.",
    "You're good. Really good. Can I have your autograph?", "Is it too late to say it was all a misunderstanding?", "My best escape yet... for about five minutes.",
    "Great teamwork. Terrible for me, though!"
  ];
  function hash(s) { var h = 2166136261 >>> 0; s = String(s); for (var i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function gangFor(ring) {
    if (!ring) return null; var g = GANGS[ring.id] || {};
    return { id: ring.id, name: ring.name, motto: ring.motto || "", mo: g.mo || (ring.specialty ? "Known for: " + ring.specialty + "." : ""), card: g.card || "A tiny paper star, left on the scene." };
  }
  // suspect + (optional) ring object -> everything the Dossier and the CAUGHT! beat need
  function forSuspect(s, ring) {
    var id = (s && s.id) || "", h = hash(id);
    return { gang: gangFor(ring), quirk: QUIRKS[h % QUIRKS.length], quip: QUIPS[(h >>> 7) % QUIPS.length] };
  }
  global.SuspectHooks = { forSuspect: forSuspect, gangFor: gangFor, GANGS: GANGS, QUIRKS: QUIRKS, QUIPS: QUIPS };
})(typeof window !== "undefined" ? window : globalThis);
