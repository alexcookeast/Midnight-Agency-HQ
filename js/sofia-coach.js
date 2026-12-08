/* Sofia's hands-on training (Wave 18). After the Chief's welcome, Sofia coaches a real first case: each step waits for the recruit to DO the thing
 * (read the briefing, tap a city, send her, read a clue, note a trait, print a warrant). Pure helpers here (Node-testable); the desk draws the card.
 * Wording lives in Dialogue.SCRIPTS (sofiaTutorial1..8) so the GM Suite Script Editor can change it. Steps never go backwards. */
(function (global) {
  "use strict";
  // done(snap): snap = { briefSeen, briefOpen, cityTapped, status, sceneSeen, traits, warrant, busy, elapsed }
  var STEPS = [
    { id: "brief",   key: "sofiaTutorial1", glow: null,         done: function (s) { return (s.briefSeen && !s.briefOpen) || s.elapsed > 25000; } },
    { id: "city",    key: "sofiaTutorial2", glow: null,         done: function (s) { return !!s.cityTapped || s.status === "traveling" || s.status === "onScene"; } },
    { id: "send",    key: "sofiaTutorial3", glow: "roster",     done: function (s) { return s.status === "traveling" || s.status === "onScene"; } },
    { id: "travel",  key: "sofiaTutorial4", glow: null,         done: function (s) { return s.status !== "traveling"; } },
    { id: "clue",    key: "sofiaTutorial5", glow: null,         done: function (s) { return !!s.sceneSeen && !s.busy; } },
    { id: "note",    key: "sofiaTutorial6", glow: "dossier",    done: function (s) { return s.traits > 0 || s.warrant; } },
    { id: "warrant", key: "sofiaTutorial7", glow: "dossier",    done: function (s) { return !!s.warrant; } },
    { id: "finish",  key: "sofiaTutorial8", glow: null,         done: function () { return false; } }
  ];
  function steps() { return STEPS.slice(); }
  function count() { return STEPS.length - 1; }          // the last step is the send-off, not a task
  // first step whose task is not done yet, never earlier than `idx`
  function advance(idx, snap) {
    var i = Math.max(0, idx | 0);
    while (i < STEPS.length - 1 && STEPS[i].done(snap || {})) i++;
    return i;
  }
  function text(i) { var D = global.Dialogue, st = STEPS[i]; return st ? (D ? D.line(st.key) : "") : ""; }
  global.SofiaCoach = { STEPS: STEPS, steps: steps, count: count, advance: advance, text: text };
})(typeof window !== "undefined" ? window : globalThis);
