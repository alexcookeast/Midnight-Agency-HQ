/* The Chief's commendation calls. Voice matches the Chief in index.html (pitch 0.95, rate 0.97, calm and
   short, chime). Timing follows the travel-time mode:
     real time    -> every achievement rings through right away, as its own call
     mission time -> in-mission milestones are held and folded into ONE call at mission wrap-up
   Wrap-up achievements (case closed, promotion, new agent, level-up, ring leader, solved-case milestones)
   always arrive at wrap-up, which is also "right away" because that is when they happen. */
(function (global) {
  "use strict";
  var CHIEF = { id: "chief", name: "The Chief", voice: { pitch: 0.95, rate: 0.97, gender: "m" }, foley: "chime", prefer: ["ryan", "guy", "daniel", "arthur", "david", "uk english"] };
  // All wording lives in js/dialogue-data.js (SCRIPTS) so the GM Suite Script Editor can change it. These keep the line / recap pairing and the order.
  var MID = {
    firstTrail: { once: true, order: 1, live: "chiefFirstTrail", recap: "chiefRecapFirstTrail" },
    lucky: { order: 2, live: "chiefLucky", recap: "chiefRecapLucky" },
    located: { order: 3, live: "chiefLocated", liveWarrant: "chiefLocatedWarrant", recap: "chiefRecapLocated" },
    warrant: { order: 4, live: "chiefWarrant", recap: "chiefRecapWarrant" }
  };
  var MILESTONES = { 1: "chiefMilestone1", 3: "chiefMilestone3", 5: "chiefMilestone5", 10: "chiefMilestone10", 15: "chiefMilestone15" };
  function say(key, vars) { var D = global.Dialogue; return D ? D.line(key, vars) : ""; }

  function ensure(state) { if (!state.chief) state.chief = { given: {}, queue: [] }; return state.chief; }
  function addCall(c, ctx, text, key) {
    var CE = global.CaseEngine;
    return CE.addComm(c, ctx, { id: "chief-" + key + "-" + ctx.now, type: "hq", text: text, channel: "call", chief: true });
  }

  // Mid-mission achievement. In real time the call rings now and must be true now (so "print the warrant" is never said once it is printed).
  // In mission time it is held and, at wrap-up, replayed as a past-tense recap in the order things happened. Returns the comm when a call went out now.
  function award(state, c, ctx, key, data) {
    var def = MID[key], ch = ensure(state); if (!def) return null;
    var id = def.once ? key : key + ":" + c.id;
    if (ch.given[id]) return null;
    ch.given[id] = true;
    var liveKey = key === "located" && c.warrant && def.liveWarrant ? def.liveWarrant : def.live;
    if (ctx.timeMode === "real") return addCall(c, ctx, say(liveKey), key);
    ch.queue.push({ caseId: c.id, key: key, at: ctx.now || 0, order: def.order });
    return null;
  }

  // Mission wrap-up, one call, always in the order it makes sense to hear it:
  // 1 result  2 recap of what happened (earliest first)  3 case milestone  4 ring leader  5 promotion  6 new crew and level-ups
  function wrapUp(state, c, ctx, summary, solvedCount) {
    var ch = ensure(state), held = [], kept = [], lines = [];
    ch.queue.forEach(function (q) { if (q.caseId === c.id) held.push(q); else kept.push(q); });
    ch.queue = kept;
    held.sort(function (a, b) { return (a.at - b.at) || (a.order - b.order); });
    if (summary) lines.push(say(summary.falseArrests || summary.wrongTrips ? "chiefClosedMessy" : "chiefClosedClean"));
    held.forEach(function (q) { var d = MID[q.key]; if (d) lines.push(say(d.recap)); });
    if (summary) {
      if (MILESTONES[solvedCount] && !ch.given["m" + solvedCount]) { ch.given["m" + solvedCount] = true; lines.push(say(MILESTONES[solvedCount])); }
      if (summary.ring && summary.ring.leaderExposed) lines.push(say("chiefRingExposed"));
      if (summary.ring && summary.ring.leaderCaught) lines.push(say("chiefRingCaught"));
      if (summary.rankAfter && summary.rankBefore !== summary.rankAfter) lines.push(say("chiefPromotion", { rank: summary.rankAfter }));
      (summary.unlockedAgents || []).forEach(function (id) { var d = global.AgentRoster && global.AgentRoster.byId(id); if (d) lines.push(say("chiefJoined", { first: d.name.split(" ")[0] })); });
      (summary.agents || []).filter(function (a) { return a && a.leveledUp; }).forEach(function (a) { var d = global.AgentRoster && global.AgentRoster.byId(a.id); if (d) lines.push(say("chiefLeveled", { first: d.name.split(" ")[0] })); });
    }
    if (!lines.length) return null;
    return addCall(c, ctx, lines.join(" "), "wrap");
  }

  global.ChiefCalls = { CHIEF: CHIEF, MID: MID, MILESTONES: MILESTONES, award: award, wrapUp: wrapUp, ensure: ensure };
})(typeof window !== "undefined" ? window : globalThis);
