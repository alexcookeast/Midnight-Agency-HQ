// node tests/wave19a.test.js (repo root): Wave 19 slice A - plot engine, syndicate ladder, tailored vs random accounts, trigger rules
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
for (const f of ["js/ma-config.js", "js/plot-engine.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const PE = PlotEngine, snap = (o) => PE.snapshot({ profile: { cities: { a: 1, b: 1, c: 1 }, arrests: 4, labScore: 30 }, rings: {} }, { id: "c1", ringId: "hosers", suspect: { rankTitle: "Enforcer", ringId: "hosers" } }, Object.assign({ accountId: "niece", rank: "Rookie", stars: 3, solved: 2 }, o || {}));
const plot = (o) => Object.assign({ id: "p1", targetAccountId: null, when: { event: "arrive", placeId: "paris" }, payload: { speaker: "chief", text: "Sofia is in Paris. Keep your eyes open." } }, o || {});
const ev = (type, data) => ({ type, data: data || {} });
// 1. shape + readability checks
ok(PE.validate(plot()).ok, "a good plot validates");
ok(!PE.validate(plot({ id: "Bad Id" })).ok, "bad id rejected");
ok(!PE.validate(plot({ when: { event: "nope" } })).ok, "unknown event rejected");
ok(!PE.validate(plot({ payload: { speaker: "chief", text: "" } })).ok, "empty text rejected");
ok(!PE.validate(plot({ payload: { speaker: "boss", text: "Hi." } })).ok, "unknown speaker rejected");
ok(!PE.validate(plot({ payload: { speaker: "chief", text: "Watch out for Viktor Crane." } }), { forbiddenNames: ["Viktor Crane"] }).ok, "suspect name spoilers rejected");
ok(PE.validate(plot({ payload: { speaker: "sofia", text: "A very long sentence that keeps going and going with many many words so that a seven year old would certainly lose track of what it was trying to say by the time it ends here at last today and then it goes on for a good while longer than anybody could ever need." } })).warnings.some(w => /long/.test(w)), "long text warns");
ok(PE.validate(plot({ payload: { speaker: "sofia", text: "Tap the menu button to open the HUD." } })).warnings.some(w => /interface/.test(w)), "UI jargon warns");
ok(!PE.validate(plot({ when: { event: "arrest", gates: { minStars: "x" } } })).ok, "bad gate number rejected");
// 2. account targeting: everyone, random, tailored, one account
{
  const s = PE.blank(); s.accounts = [{ id: "niece", class: "tailored", name: "Niece" }, { id: "test-1", class: "random" }];
  s.plots = [plot({ id: "all" }), plot({ id: "rnd", targetAccountId: "random" }), plot({ id: "tail", targetAccountId: "tailored" }), plot({ id: "only", targetAccountId: "niece" })];
  const ids = (a) => PE.evaluate(JSON.parse(JSON.stringify(s)), ev("arrive", { placeId: "paris" }), snap({ accountId: a })).map(p => p.id).join(",");
  ok(ids("niece") === "all,tail,only", "tailored niece gets everyone, tailored and her own plots: " + ids("niece"));
  ok(ids("test-1") === "all,rnd", "random test account gets everyone and random plots: " + ids("test-1"));
  ok(ids("stranger") === "all,rnd", "an unknown account counts as random: " + ids("stranger"));
}
// 3. fire once, per account; reset; repeatable plots fire once per case
{
  const s = PE.blank(); s.plots = [plot()];
  ok(PE.evaluate(s, ev("arrive", { placeId: "paris" }), snap()).length === 1, "fires");
  ok(PE.evaluate(s, ev("arrive", { placeId: "paris" }), snap()).length === 0, "does not fire twice");
  ok(PE.evaluate(s, ev("arrive", { placeId: "paris" }), snap({ accountId: "other" })).length === 1, "fires separately for another account");
  PE.resetFired(s, "niece"); ok(PE.evaluate(s, ev("arrive", { placeId: "paris" }), snap()).length === 1, "reset lets it fire again");
  const r = PE.blank(); r.plots = [plot({ once: false })];
  ok(PE.evaluate(r, ev("arrive", { placeId: "paris" }), snap()).length === 1 && PE.evaluate(r, ev("arrive", { placeId: "paris" }), snap()).length === 0, "a repeatable plot fires once per case");
  ok(PE.evaluate(r, ev("arrive", { placeId: "paris" }), Object.assign(snap(), { caseId: "c2" })).length === 1, "...and again in the next case");
}
// 4. trigger rules: location, clue kind, cold trail, cipher, arrest + syndicate rank, gates
{
  const one = (w, e, o) => { const s = PE.blank(); s.plots = [plot({ when: w, syndicateId: o && o.syn })]; return PE.evaluate(s, e, snap(o && o.snap)).length === 1; };
  ok(one({ event: "arrive", placeId: "paris" }, ev("arrive", { placeId: "paris" })) && !one({ event: "arrive", placeId: "paris" }, ev("arrive", { placeId: "rome" })), "location trigger");
  ok(one({ event: "arrive", region: "Europe" }, ev("arrive", { placeId: "x", region: "Europe" })) && !one({ event: "arrive", region: "Europe" }, ev("arrive", { region: "Asia" })), "region trigger");
  ok(one({ event: "clue", clueKind: "travel" }, ev("clue", { clueKind: "travel" })) && !one({ event: "clue", clueKind: "travel" }, ev("clue", { clueKind: "trait" })), "clue-kind trigger");
  ok(one({ event: "coldTrail" }, ev("coldTrail")) && !one({ event: "coldTrail" }, ev("cipher")), "cold-trail trigger");
  ok(one({ event: "cipher" }, ev("cipher")), "cipher trigger");
  ok(one({ event: "arrest", syndicateRank: "enforcer" }, ev("arrest", { syndicateRank: "enforcer" })) && !one({ event: "arrest", syndicateRank: "boss" }, ev("arrest", { syndicateRank: "enforcer" })), "arrest by syndicate rank");
  ok(one({ event: "arrest" }, ev("arrest", { ringId: "hosers" }), { syn: "hosers" }), "syndicate-bound plot fires for its own ring");
  const s2 = PE.blank(); s2.plots = [plot({ when: { event: "caseStart" }, syndicateId: "night-shift" })];
  ok(PE.evaluate(s2, ev("caseStart"), PE.snapshot({}, { id: "c", ringId: "hosers", suspect: {} }, { accountId: "a" })).length === 0, "a plot for one syndicate does not fire on another's case");
  ok(PE.evaluate(s2, ev("caseStart"), PE.snapshot({}, { id: "c", ringId: "night-shift", suspect: {} }, { accountId: "a" })).length === 1, "...but does on its own");
  const g = (gates, o) => one({ event: "arrive", placeId: "paris", gates }, ev("arrive", { placeId: "paris" }), { snap: o });
  ok(g({ minRank: "Rookie" }) && !g({ minRank: "Operative" }), "minRank by rank name");
  ok(g({ maxRank: "Rookie" }) && !g({ maxRank: "Recruit" }), "maxRank");
  ok(g({ minStars: 3 }) && !g({ minStars: 4 }), "minStars");
  ok(g({ minSolved: 2 }) && !g({ minSolved: 3 }), "minSolved");
  ok(g({ minCities: 3 }) && !g({ minCities: 4 }), "passport cities");
  ok(g({ minArrests: 4 }) && !g({ minArrests: 5 }), "passport arrests");
  ok(g({ minLab: 30 }) && !g({ minLab: 31 }), "lab score");
  ok(g({ minRank: "Rookie", minStars: 3, minSolved: 2 }) && !g({ minRank: "Rookie", minStars: 9 }), "all gates must pass");
  ok(one({ event: "arrive", placeId: "paris" }, ev("arrive", { placeId: "paris" })) && !PE.evaluate(Object.assign(PE.blank(), { plots: [plot({ enabled: false })] }), ev("arrive", { placeId: "paris" }), snap()).length, "disabled plots never fire");
}
// 5. syndicate ladder from game state
{
  const st = (cap, o) => ({ rings: { hosers: Object.assign({ capturedMemberIds: new Array(cap).fill("x"), leaderExposed: false, leadersCaught: 0 }, o || {}) } });
  ok(PE.ladder(st(0), "hosers").title === "Operative" && PE.ladder(st(0), "hosers").toNext === 2, "starts as Operative, 2 to go");
  ok(PE.ladder(st(2), "hosers").title === "Enforcer" && PE.ladder(st(3), "hosers").toNext === 1, "two captures reach Enforcer");
  ok(PE.ladder(st(4), "hosers").title === "Lieutenant", "four captures reach Lieutenant");
  ok(PE.ladder(st(4, { leaderExposed: true }), "hosers").title === "Boss" && !PE.ladder(st(4, { leaderExposed: true }), "hosers").bossCaught, "boss exposed");
  ok(PE.ladder(st(5, { leadersCaught: 1 }), "hosers").bossCaught && PE.ladder({}, "none").title === "Operative", "boss caught; unknown ring is safe");
  ok(PE.rankOfSuspect({ rankTitle: "Syndicate Lieutenant" }) === "lieutenant" && PE.rankOfSuspect({ isLeader: true }) === "boss" && PE.rankOfSuspect(null) === "operative", "suspect rank titles map to ladder steps");
  const roster = { crimeRings: { hosers: { name: "The Hosers", motto: "Eh?" } } }, s = PE.blank(); s.syndicates = [{ id: "moon", name: "Moon Gang", accent: "#2DD4BF" }];
  const sy = PE.syndicates(s, roster); ok(sy.hosers.name === "The Hosers" && sy.hosers.builtIn && sy.moon.name === "Moon Gang" && sy.moon.accent === "#2DD4BF", "built-in and custom syndicates merge");
}
// 6. store round-trip, bundles for tailored accounts, bad data
{
  const s = PE.blank(); s.accounts = [{ id: "niece", class: "tailored" }]; s.syndicates = [{ id: "moon", name: "Moon Gang" }, { id: "unused", name: "X" }];
  PE.upsertPlot(s, plot({ id: "plot-a", targetAccountId: "niece", syndicateId: "moon" })); PE.upsertPlot(s, plot({ id: "plot-b", targetAccountId: "someone" })); PE.upsertPlot(s, plot({ id: "plot-a", targetAccountId: "niece", syndicateId: "moon", title: "Edited" }));
  ok(s.plots.length === 2 && s.plots[0].title === "Edited", "upsert replaces by id");
  const b = PE.bundleFor(s, "niece"); ok(b.plots.length === 1 && b.plots[0].id === "plot-a" && b.syndicates.length === 1 && b.syndicates[0].id === "moon", "bundle holds only her plots and the syndicates they use");
  const t = PE.blank(); const r = PE.importBundle(t, JSON.parse(JSON.stringify(b))); ok(r.ok && r.count === 1 && t.plots.length === 1 && t.syndicates.length === 1, "bundle imports");
  ok(!PE.importBundle(PE.blank(), { plots: [{ id: "BAD" }] }).ok && !PE.importBundle(PE.blank(), null).ok, "bad bundles import nothing");
  PE.save(s); ok(PE.load().plots.length === 2, "saves and loads"); store[PE.KEY] = "garbage"; ok(PE.load().plots.length === 0, "corrupt storage gives an empty store");
  PE.removePlot(s, "plot-a"); ok(s.plots.length === 1, "remove");
}
// 7. wiring
{
  const d = fs.readFileSync("js/command-desk.js", "utf8"), h = fs.readFileSync("player-dashboard.html", "utf8");
  ok(/plot-engine\.js/.test(h), "game loads the plot engine");
  for (const e of ["caseStart", "arrive", "coldTrail", "cipher", "arrest", "caseClose", "clue"]) ok(d.includes('plotEvent("' + e + '"'), "desk fires " + e);
  ok(/popupBusy\(\)[^;]*readingNow/.test(d), "plot popups wait for any open popup");
  ok(JSON.parse(JSON.stringify(MidnightAgencyConfig.read().player)).accountId === "local", "player config carries an accountId");
}
console.log("wave19a.test.js: " + n + " checks passed");
