/* Sofia's hands-on training. After the Chief's call, Sofia coaches a real first case in three short steps, and each one waits for
 * the recruit to DO the thing (travel to the crime scene, look around, print a warrant). Pure helpers here (Node-testable); the desk
 * draws the card. Wording lives in Dialogue.SCRIPTS (sofiaTutorial1..4) so the GM Suite Script Editor can change it. Steps never go backwards. */
(function (global) {
  "use strict";
  // done(snap): snap = { status, sceneSeen, warrant, busy }
  var STEPS = [
    { id: "go",      key: "sofiaTutorial1", glow: "roster",  done: function (s) { return s.status === "traveling" || s.status === "onScene" || !!s.sceneSeen; } },
    { id: "look",    key: "sofiaTutorial2", glow: null,      done: function (s) { return (!!s.sceneSeen && !s.busy) || !!s.warrant; } },
    { id: "warrant", key: "sofiaTutorial3", glow: "dossier", done: function (s) { return !!s.warrant; } },
    { id: "finish",  key: "sofiaTutorial4", glow: null,      done: function () { return false; } }
  ];
  function steps() { return STEPS.slice(); }
  function count() { return STEPS.length - 1; }          // the last step is the send-off, not a task
  // first step whose task is not done yet, never earlier than `idx`
  function advance(idx, snap) {
    var i = Math.max(0, idx | 0);
    while (i < STEPS.length - 1 && STEPS[i].done(snap || {})) i++;
    return i;
  }
  function text(i, vars) { var D = global.Dialogue, st = STEPS[i]; return st ? (D ? D.line(st.key, vars) : "") : ""; }
  global.SofiaCoach = { STEPS: STEPS, steps: steps, count: count, advance: advance, text: text };
})(typeof window !== "undefined" ? window : globalThis);
