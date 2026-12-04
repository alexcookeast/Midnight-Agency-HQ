/* Scripted two-way phone calls (no real speech AI): the caller says a line, the player picks a reply by tapping or
   by voice, and the call branches. Everything is deterministic: same script + same choices = same effects.
   Engine is pure (Node-testable). Effects go through MidnightAgencyConfig / CaseEngine only when apply() is called.
   Script shape: { id, caller:{name,badge,voice:{pitch,rate,tone}}, start, nodes:{ id:{ say, replies:[{id,label,words,next,effects}], listenMs, end } } }
   Reply with no `next` ends the call. Effects: {stars:n} {trust:n} {flag:"x"} {tip:true} {onboardingAccepted:true}. */
(function (global) {
  "use strict";
  var VOICES = {
    chief: { pitch: 0.9, rate: 0.95, gender: "m", tone: "calm", ring: "chief" },
    agent: { pitch: 1.1, rate: 1.05, tone: "brisk", ring: "agent" },
    scout: { pitch: 1.25, rate: 1.1, tone: "bright", ring: "agent" }
  };
  var YES = ["yes", "accept", "i accept", "ready", "lets go"], NO = ["later", "not yet", "no"], WHAT = ["what", "tell me more", "how"];

  function welcome(pl) {
    var premade = pl && pl.kind === "premade", name = pl && pl.name;
    var open = premade
      ? "Hello, " + name + ". This is the Chief of the Midnight Agency. I have been watching how you think, and I like what I see. You notice things other people miss. I would like you to prove yourself as a recruit. Do you accept?"
      : "Welcome, recruit. This is the Chief of the Midnight Agency. We are always looking for sharp eyes and curious minds. I would like you to prove yourself as a recruit. Do you accept?";
    return {
      id: premade ? "welcome-premade" : "welcome-general", caller: { name: "The Chief", badge: "🕶️", portrait: "chief", voice: VOICES.chief }, start: "open",
      nodes: {
        open: { say: open, listenMs: 8000, replies: [
          { id: "yes", label: "I accept!", words: YES, next: "yes", effects: [{ onboardingAccepted: true }, { flag: "accepted-recruit" }] },
          { id: "what", label: "What would I do?", words: WHAT, next: "what" },
          { id: "later", label: "Not yet", words: NO, next: "later" }] },
        what: { say: "You will sit at a command desk and never leave your chair. Agents around the world follow clues for you. You choose where they go. Ready to try?", listenMs: 8000, replies: [
          { id: "yes", label: "Yes, let's go", words: YES, next: "yes", effects: [{ onboardingAccepted: true }, { flag: "accepted-recruit" }] },
          { id: "later", label: "Not yet", words: NO, next: "later" }] },
        yes: { say: premade ? "Excellent, " + name + ". Your first training starts right now." : "Excellent. Your first training starts right now.", end: true, replies: [] },
        later: { say: "No problem. Call me back whenever you are ready. The desk will be waiting.", end: true, replies: [] }
      }
    };
  }

  // Field check-in: an agent in a city reports and asks which way to look. `facts` come from the current case:
  // { agent:{name,badge}, city, country, trail:[text], rightId, choices:[{id,label,words}] } -> all optional with safe defaults.
  function checkin(o) {
    o = o || {}; var agent = o.agent || { name: "Agent", badge: "🕵️" }, city = o.city || "the city";
    var choices = (o.choices && o.choices.length ? o.choices : [
      { id: "market", label: "Check the market", words: ["market", "shops", "stalls"] },
      { id: "station", label: "Watch the station", words: ["station", "train", "trains"] },
      { id: "harbor", label: "Ask at the harbor", words: ["harbor", "harbour", "port", "boats"] }]);
    var right = o.rightId || choices[0].id, replies = choices.map(function (c) {
      return { id: c.id, label: c.label, words: c.words || [c.id], next: c.id === right ? "good" : "meh", effects: c.id === right ? [{ trust: 1 }, { flag: "checkin-good" }] : [{ flag: "checkin-meh" }] };
    });
    replies.push({ id: "end", label: "Stay safe, bye", words: ["bye", "goodbye", "safe"], next: "bye" });
    return {
      id: "checkin", caller: { name: agent.name, badge: agent.badge, portrait: agent.id || agent.name, voice: agent.voice || VOICES.agent }, start: "open",
      nodes: {
        open: { say: "Hi boss, it's " + agent.name + " in " + city + ". " + (o.trail && o.trail[0] ? o.trail[0] + " " : "Nothing solid yet. ") + "Where should I look first?", listenMs: 9000, replies: replies },
        good: { say: "Good call. I'm on it. I'll message you the moment I spot something.", replies: [{ id: "tip", label: "Thanks!", words: ["thanks", "thank you"], next: "bye", effects: [{ tip: true }] }] },
        meh: { say: "Okay, I'll look there, but it might be a quiet corner. I'll keep my eyes open.", replies: [{ id: "ok", label: "Sounds good", words: ["okay", "good"], next: "bye" }] },
        bye: { say: "Talk soon. Over and out.", end: true, replies: [] }
      }
    };
  }

  function start(script) { return { script: script, at: script.start, log: [], effects: [], ended: false, spoken: [] }; }
  function node(s) { return s.script.nodes[s.at]; }
  function say(s) { var n = node(s); if (n) s.spoken.push(n.say); return n ? n.say : ""; }
  function replies(s) { var n = node(s); return n && !s.ended ? n.replies.slice() : []; }
  // choose by reply id OR by heard words. Returns { ok, reply, effects, ended } ; never throws, unknown input = { ok:false }.
  function choose(s, pick) {
    var n = node(s); if (!n || s.ended) return { ok: false, reason: "ended" };
    var rep = null;
    if (typeof pick === "string") {
      rep = n.replies.filter(function (r) { return r.id === pick; })[0] || null;
      if (!rep && global.VoiceInput) { var m = global.VoiceInput.match(pick, n.replies.map(function (r) { return { id: r.id, words: r.words || [r.label] }; })); if (m) rep = n.replies.filter(function (r) { return r.id === m.id; })[0]; }
    }
    if (!rep) return { ok: false, reason: "nomatch" };
    s.log.push({ node: s.at, reply: rep.id });
    var fx = (rep.effects || []).slice(); fx.forEach(function (e) { s.effects.push(e); });
    if (!rep.next) { s.ended = true; return { ok: true, reply: rep, effects: fx, ended: true }; }
    s.at = rep.next; var nn = node(s); if (nn && nn.end) s.ended = true;
    return { ok: true, reply: rep, effects: fx, ended: s.ended };
  }
  // A call where the listening window passes with no answer takes the first reply path only if `defaultReply` is set; else waits.
  function intents(s) { return replies(s).map(function (r) { return { id: r.id, words: r.words && r.words.length ? r.words : [r.label] }; }); }

  // Apply collected effects once. deps: { MA, CE, c, ctx }. Returns a short list of plain-language results for the UI.
  function apply(s, deps) {
    deps = deps || {}; var MA = deps.MA || global.MidnightAgencyConfig, out = [], seen = {};
    if (s.applied) return out; s.applied = true;
    s.effects.forEach(function (e) {
      if (e.stars && MA) { MA.addStars(e.stars); out.push("+" + e.stars + " ⭐"); }
      if (e.trust && MA) { var tb = MA.read().player.trust; MA.addTrust(e.trust); if (MA.read().player.trust > tb) out.push("Agency trust up"); }   // trust is capped at 5 dots
      if (e.tip && deps.CE && deps.c) { var b = deps.CE.bonusClue(deps.c, deps.ctx || {}); if (b) out.push("The agent sent a tip. Check the case feed."); }
      if (e.flag && !seen[e.flag]) { seen[e.flag] = 1; }
    });
    s.flags = Object.keys(seen);
    return out;
  }
  function accepted(s) { return s.effects.some(function (e) { return e.onboardingAccepted; }); }

  global.CallScript = { VOICES: VOICES, welcome: welcome, checkin: checkin, start: start, say: say, replies: replies, choose: choose, intents: intents, apply: apply, accepted: accepted };
})(typeof window !== "undefined" ? window : globalThis);
