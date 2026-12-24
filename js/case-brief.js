/* Case brief: who is doing what, where, and who to contact first. Pure logic (no DOM) so it can be tested.
   build(c, deps) -> { headline, who, what, where, contact, steps[], text }
   deps: place(id) -> {city,country}, ringName(ringId), agents [{id,name,stationPlaceId,status}], minutes(agent, placeId) -> number */
(function (global) {
  "use strict";
  function dur(min) { if (min <= 0) return "no time"; if (min < 1.5) return Math.max(5, Math.round(min * 60 / 5) * 5) + " seconds"; return min >= 90 ? Math.floor(min / 60) + (min < 120 ? " hour " : " hours ") + Math.round(min % 60) + " min" : Math.max(1, Math.round(min)) + " minutes"; }
  function lc(s) { return String(s || "").charAt(0).toLowerCase() + String(s || "").slice(1); }

  function build(c, deps) {
    var crime = c.crime || {}, t = crime.target || {}, scene = deps.place(c.route[0]) || { city: t.city, country: t.country };
    var ring = deps.ringName ? deps.ringName(c.ringId) : null;
    var idle = (deps.agents || []).filter(function (a) { return a.status !== "traveling"; });
    var best = null;
    idle.forEach(function (a) {
      var m = deps.minutes(a, c.route[0]);
      if (!best || m < best.minutes) best = { agentId: a.id, name: a.name, city: (deps.place(a.stationPlaceId) || {}).city || "HQ", minutes: m };
    });
    var rankTitle = c.suspect && c.suspect.rankTitle;
    var who = (ring ? "A crew called " + ring : "A gang") + (rankTitle ? ", with a " + lc(rankTitle) + " in charge on the ground" : "") + ".";
    var what = "A " + String(crime.typeLabel || "crime").toLowerCase() + " at " + (t.name || "a secret spot") + ": the suspect " + (crime.summaryAction || "caused a stir nearby") + ".";
    var where = (scene.city || "?") + ", " + (scene.country || "") + ".";
    var contact = best ? {
      agentId: best.agentId, name: best.name, city: best.city, minutes: best.minutes,
      text: "Send " + best.name + " to " + scene.city.replace(/\.$/, "") + ". " + best.name + " is your closest agent, based in " + best.city + ", about " + dur(best.minutes) + " away."
    } : { text: "All your agents are busy travelling. Wait for one to land, then send them." };
    var steps = [
      "Start with " + (best ? best.name : "an agent") + ": press the pink Plot route button under What next? and send them to " + scene.city + ".",
      "When your agent lands, give orders. The case clock pauses while you decide.",
      "Read the clues, use Fact and Rule Out on the Country board, and follow the trail city by city."
    ];
    return { headline: (c.title || "New case"), who: who, what: what, where: where, contact: contact, steps: steps,
      text: [who, what, "Where: " + where, contact.text].join(" ") };
  }
  global.CaseBrief = { build: build, dur: dur };
})(typeof window !== "undefined" ? window : globalThis);
