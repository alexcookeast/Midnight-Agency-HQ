/* First-time flow: the Chief rings, welcome, a short tutorial, then the first mission.
   Pure helpers (plan / welcomeText / slides / codename offers) are testable in Node; the UI only runs in a browser.
   Config contract: player.realName (set by the GM for premade accounts), player.onboarded (true once finished).
   Premade account = a GM-set real name AND a preset passcode. Everyone else gets the general welcome. */
(function (global) {
  "use strict";
  var CODENAMES = ["Nightfox", "Silver Owl", "Quiet Comet", "Velvet Raven", "Paper Tiger", "Midnight Lark", "Copper Lynx", "Shadow Finch", "Ghost Orchid",
    "Swift Heron", "Moonlit Fox", "Stormy Otter", "Clever Magpie", "Frosty Badger", "Neon Panda", "Echo Wolf", "Ember Sparrow", "Cobalt Gecko"];

  function firstName(n) { return String(n || "").trim().split(/\s+/)[0] || ""; }
  // -> { kind: "premade" | "general" | null, name }
  function plan(cfg) {
    var p = (cfg && cfg.player) || {};
    if (p.onboarded) return { kind: null, name: "" };
    var name = firstName(p.realName);
    return { kind: name ? "premade" : "general", name: name };
  }
  function welcomeText(pl) {
    if (pl.kind === "premade") {
      return "Hello, " + pl.name + ". This is the Chief of the Midnight Agency. I have been watching how you think, and I like what I see. " +
        "You notice things other people miss. That is exactly what we need. I would like you to prove yourself as a recruit. Do you accept?";
    }
    return "Welcome, recruit. This is the Chief of the Midnight Agency. We are always looking for sharp eyes and curious minds. " +
      "I would like you to prove yourself as a recruit. First, a quick look around headquarters. Do you accept?";
  }
  var SLIDES = [
    { title: "Life at the Agency", body: "You work from a command desk at headquarters. You never leave your chair. Your agents are out in the world, and you tell them where to go and what to look for." },
    { title: "The map and your agents", body: "Each agent stands in a city. Tap a city, then Send to choose who travels there. Trips take time, so pick the closest agent." },
    { title: "Clues and the Country board", body: "Agents bring back clues about the next stop. Use Fact to learn about a country, and Rule Out the ones that do not fit. Whatever is left is where to go." },
    { title: "Catch the suspect", body: "Keep following the trail. When you know who it is, open the Dossier, pick the matching traits, and ask an agent in the right city to make the arrest." },
    { title: "Your rank", body: "Solve cases to earn stars. Stars lift you from Recruit to Rookie and beyond. When you rise high enough, you will choose a codename." }
  ];
  function slides() { return SLIDES.slice(); }

  // Codename offer: `n` random names the player has not been offered the same way twice in a row.
  function offerCodenames(rng, n, exclude) {
    rng = rng || Math.random; var taken = (exclude || []).map(function (x) { return String(x).toLowerCase(); });
    var pool = CODENAMES.filter(function (c) { return taken.indexOf(c.toLowerCase()) < 0; });
    for (var i = pool.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = pool[i]; pool[i] = pool[j]; pool[j] = t; }
    return pool.slice(0, Math.max(1, n || 3));
  }
  // Codename choice is offered once a rank that unlocks codenames is reached and none is chosen yet.
  function needsCodename(cfg, MA) {
    var p = (cfg && cfg.player) || {};
    return !!(MA && MA.canClaimCodename(cfg) && !String(p.userName || "").trim());
  }

  var api = { CODENAMES: CODENAMES, plan: plan, welcomeText: welcomeText, slides: slides, offerCodenames: offerCodenames, needsCodename: needsCodename, firstName: firstName };
  global.Onboarding = api;
})(typeof window !== "undefined" ? window : globalThis);
