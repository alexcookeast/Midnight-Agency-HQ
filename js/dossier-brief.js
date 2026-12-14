/* Midnight Agency - paced visual case briefing (Wave 5). Pure logic (no DOM): beats(c, deps) -> 4 beats, each with a card model
 * and a short spoken primer. The desk renders the cards and speaks the primers.
 *   1 scene     - the crime scene / location + weather/time + mission hook
 *   2 object    - the stolen object and the opening physical clue
 *   3 gang      - the known syndicate, or "UNIDENTIFIED CREW - Trail Open"
 *   4 dispatch  - the assigned regional agent and the dispatch action
 * deps: place(id), ringInfo(ringId) -> {name, motto, specialty} | null, agent: {id,name,city,minutes} | null, clue: first physical clue text | null */
(function (global) {
  "use strict";
  function dur(m) { return global.CaseBrief ? global.CaseBrief.dur(m) : Math.round(m) + " minutes"; }
  function sentence(s) { s = String(s || "").trim().replace(/\.\.(?!\.)/g, "."); return s && !/[.!?]$/.test(s) ? s + "." : s; }
  function beats(c, deps) {
    var crime = c.crime || {}, t = crime.target || {}, scene = deps.place(c.route[0]) || { city: t.city, country: t.country };
    var obj = global.StolenObject ? global.StolenObject.forCrime(crime) : { name: "Something valuable", noun: "something valuable", look: "", lead: "", status: "STOLEN", svg: "" };
    var ring = deps.ringInfo && c.ringId ? deps.ringInfo(c.ringId) : null, rank = c.rankLevel || c.rank || 1;
    var known = !!(ring && ring.name && crime.isSyndicate !== false && !(rank >= 3 && !c.ringRevealed));
    var who = deps.agent;
    var hook = "A " + String(crime.typeLabel || "crime").toLowerCase() + " at " + (t.name || "a secret spot") + " in " + scene.city + ": the suspect " + (crime.summaryAction || "caused a stir nearby") + ".";
    var clue = deps.clue || obj.lead;
    return [
      { id: "scene", title: "The crime scene", place: scene, placeId: c.route[0], hook: hook, siteName: t.name || "a secret spot",
        primer: "Agent, listen up. Trouble in " + scene.city + ", " + scene.country + ". " + sentence(hook) },
      { id: "object", title: obj.status === "STOLEN" ? "The stolen object" : "The target", object: obj, clue: clue,
        primer: "Here is what is at stake: " + obj.noun + (obj.venue ? ", kept at " + obj.venue : "") + ". It has " + (obj.look || "a very distinct look") + ". Your first lead: " + sentence(clue) },
      known
        ? { id: "gang", title: "Known syndicate", known: true, ring: ring, who: "A crew called " + ring.name,
            primer: "We think this is the work of " + ring.name + ". " + (ring.specialty ? "They are known for " + String(ring.specialty).charAt(0).toLowerCase() + String(ring.specialty).slice(1) + ". " : "") + "Stay sharp." }
        : { id: "gang", title: "Unidentified crew", known: false, ring: null, who: "UNIDENTIFIED CREW", subtitle: "Trail Open",
            primer: "We do not know who is behind this yet. The crew is unidentified, so the trail is wide open. Follow the clues." },
      { id: "dispatch", title: "Dispatch an agent", agent: who, target: scene, placeId: c.route[0],
        primer: who ? "Send " + who.name + " to " + scene.city.replace(/\.$/, "") + ". " + who.name + " is your closest agent, based in " + who.city + ", about " + dur(who.minutes) + " away. Press Plot route when you are ready."
                    : "All your agents are travelling. Wait for one to land, then send them in." }
    ];
  }
  global.DossierBrief = { beats: beats };
})(typeof window !== "undefined" ? window : globalThis);
