// node tests/wave18e.test.js (repo root): Wave 18 slice D - Chief dialogue order, welcome + send-off, Sofia coach, editable scripts
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/dialogue-data.js", "js/minigame-slots.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/call-script.js", "js/sofia-coach.js", "js/cipher-lab.js", "js/clue-quiz.js", "js/alert-pins.js", "js/counter-attack.js", "js/local-geo.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const CE = CaseEngine, AP = AlertPins; CE.setStarterScope(null);
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const T0 = 1_800_000_000_000, S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const mk = (seed, extra) => { const ctx = Object.assign({ now: T0, rng: seeded(seed), rankLevel: 5, roster, facts, timeMode: "mission", timeScale: 1, counterOdds: 1 }, extra), st = CE.newState(ctx), c = CE.createCase(st, ctx, {}); return { ctx, st, c }; };
const D = Dialogue, CC = ChiefCalls;
const idx = (txt, re) => txt.search(re);
// ---- 1. wrap-up reads in order: result, recap (earliest first), milestone, promotion, crew. No stale "print the warrant".
{
  const { ctx, st, c } = mk(41, { timeMode: "mission" });
  CC.award(st, c, Object.assign({}, ctx, { now: 1000 }), "located"); CC.award(st, c, Object.assign({}, ctx, { now: 2000 }), "warrant"); CC.award(st, c, Object.assign({}, ctx, { now: 500 }), "firstTrail");
  const m = CC.wrapUp(st, c, ctx, { rankBefore: "Recruit", rankAfter: "Rookie", falseArrests: 0, wrongTrips: 0, unlockedAgents: ["kofi"], agents: [] }, 1), b = m.body;
  ok(!/Print the warrant|Warrant is on file|Make the arrest/i.test(b), "no stale present-tense orders at wrap-up: " + b);
  const order = [/no wrong turns/i, /lead on the board/i, /tracked the suspect/i, /warrant was on file before the arrest/i, /first case solved/i, /Promotion approved/, /Kofi is joining/];
  const pos = order.map(r => idx(b, r)); ok(pos.every(p => p >= 0), "every part is present: " + pos);
  ok(pos.every((p, i) => !i || p > pos[i - 1]), "result, recap (by time), milestone, promotion, crew in that order: " + pos);
}
// ---- 2. real time: located never says "print the warrant" once it is printed; the warrant call comes with the arrest to do
{
  const { ctx, st, c } = mk(42, { timeMode: "real" });
  const a = CC.award(st, c, ctx, "located"); ok(/Print the warrant/.test(a.body), "no warrant yet -> warrant first: " + a.body);
  const m2 = mk(43, { timeMode: "real" }); m2.c.warrant = { suspectId: "x" };
  const b = CC.award(m2.st, m2.c, m2.ctx, "located"); ok(!/Print the warrant/.test(b.body) && /warrant is ready/.test(b.body), "warrant ready -> move in: " + b.body);
  const w = CC.award(m2.st, m2.c, m2.ctx, "warrant"); ok(/arrest/.test(w.body) && !/promot/i.test(w.body), "warrant call points to the arrest");
  const { ctx: cx, st: sx, c: cc } = mk(44, { timeMode: "mission" }); ok(/Debrief: a few wrong turns/.test(CC.wrapUp(sx, cc, cx, { falseArrests: 1, rankBefore: "A", rankAfter: "A" }, 2).body), "messy result wording");
}
// ---- 3. welcome call: warm, wishes a career, hands over to Sofia; promotions are not promised before a case is played
{
  for (const pl of [{ kind: "general" }, { kind: "premade", name: "Maya" }]) {
    const s = CallScript.welcome(pl), yes = s.nodes.yes.say, open = s.nodes.open.say;
    ok(/career/i.test(yes) && /good luck/i.test(yes) && /Sofia Reyes/.test(yes) && /Welcome/i.test(yes), pl.kind + ": the send-off wishes them well and names Sofia: " + yes);
    ok(!/promot|warrant/i.test(open + yes + s.nodes.what.say), pl.kind + ": the welcome does not mention warrants or promotions");
    ok(s.nodes.yes.end === true, "the send-off ends the call");
  }
  ok(/Maya/.test(CallScript.welcome({ kind: "premade", name: "Maya" }).nodes.yes.say), "named send-off uses the recruit's name");
}
// ---- 4. every script has a label, a clean default, and no name spoilers or typos in placeholders
{
  const keys = Object.keys(D.SCRIPTS); ok(keys.length >= 30, "catalog has " + keys.length + " scripts");
  keys.forEach(k => { ok(D.SCRIPT_LABELS[k] && D.SCRIPT_LABELS[k][0], "label for " + k); ok(D.SCRIPTS[k] === D.DEFAULT_SCRIPTS[k], "defaults are loaded: " + k); ok(!/\{\s|\{\}/.test(D.SCRIPTS[k]), "placeholders well formed: " + k); ok(!/promot/i.test(D.SCRIPTS[k]) || /^chief(Promotion)$/.test(k), "only the promotion line talks about promotion: " + k); });
  ok(Object.keys(D.SCRIPT_LABELS).every(k => k in D.SCRIPTS), "no label without a script");
  // the training teaches warrant THEN arrest
  const t7 = D.SCRIPTS.sofiaTutorial7, t8 = D.SCRIPTS.sofiaTutorial8; ok(/warrant first, then the arrest/i.test(t7) && /arrest/.test(t8), "Sofia teaches warrant before arrest");
}
// ---- 5. overrides: edited lines win, blank restores, pools can be edited, bad data is ignored
{
  D.saveOverrides({ scripts: { chiefPromotion: "Well done, {rank}!", chiefLucky: "   " }, pools: { "CHIEF.caseOpen": ["Line A", "", "Line B"], "SOFIA.spotted": [] } });
  ok(D.line("chiefPromotion", { rank: "Rookie" }) === "Well done, Rookie!", "edited script is used");
  ok(D.SCRIPTS.chiefLucky === D.DEFAULT_SCRIPTS.chiefLucky, "blank restores the original");
  ok(D.CHIEF.caseOpen.join("|") === "Line A|Line B" && D.SOFIA.spotted.length >= 1, "pools: blank lines dropped, empty pool restored");
  const m = CC.wrapUp(...(() => { const { ctx, st, c } = mk(45); return [st, c, ctx, { rankBefore: "Recruit", rankAfter: "Rookie" }, 0]; })()); ok(/Well done, Rookie!/.test(m.body), "the wrap-up call uses the edited promotion line");
  global.localStorage.setItem(D.OVERRIDE_KEY, "not json"); D.applyOverrides(); ok(D.line("chiefPromotion", { rank: "X" }) === "Promotion approved. You are now X.", "corrupt storage falls back to the defaults");
  D.saveOverrides({ scripts: {}, pools: {} });
}
// ---- 6. Sofia's coach: steps advance on real actions, never backwards, never skip the last
{
  const SC = SofiaCoach, base = { briefSeen: false, briefOpen: true, cityTapped: false, status: "idle", sceneSeen: false, traits: 0, warrant: false, busy: false, elapsed: 0 };
  ok(SC.advance(0, base) === 0, "waits on the briefing");
  const s1 = Object.assign({}, base, { briefSeen: true, briefOpen: false }); ok(SC.advance(0, s1) === 1, "briefing read -> tap a city");
  const s2 = Object.assign({}, s1, { cityTapped: true }); ok(SC.advance(0, s2) === 2, "city tapped -> send Sofia");
  const s3 = Object.assign({}, s2, { status: "traveling" }); ok(SC.advance(0, s3) === 3, "travelling -> wait");
  const s4 = Object.assign({}, s2, { status: "onScene", busy: true, sceneSeen: true }); ok(SC.advance(0, s4) === 4, "arrived, scene still open -> read the clue");
  const s5 = Object.assign({}, s4, { busy: false }); ok(SC.advance(0, s5) === 5, "scene closed -> note a trait");
  const s6 = Object.assign({}, s5, { traits: 1 }); ok(SC.advance(0, s6) === 6, "trait noted -> warrant");
  const s7 = Object.assign({}, s6, { warrant: true }); ok(SC.advance(0, s7) === 7 && SC.advance(7, base) === 7, "warrant printed -> send-off, and it never goes back");
  ok(SC.advance(3, s3) === 3 && SC.advance(4, s3) >= 4, "never earlier than the current step");
  ok(SC.advance(0, { briefSeen: false, briefOpen: true, elapsed: 30000 }) === 1, "a briefing that never shows does not trap the recruit");
  ok(SC.count() === 7 && SC.text(0) === D.SCRIPTS.sofiaTutorial1 && SC.STEPS.every(s => D.SCRIPTS[s.key]), "all steps read from the editable catalog");
}
// ---- 7. wiring: the editor, the desk and the generator use the catalog
{
  const gm = fs.readFileSync("gm-suite/midnight-agency-backend.html", "utf8"), gen = fs.readFileSync("scripts/generate-voice-clips.mjs", "utf8"), deskSrc = fs.readFileSync("js/command-desk.js", "utf8"), html = fs.readFileSync("player-dashboard.html", "utf8");
  ok(/script-editor\.js/.test(gm) && /dialogue-data\.js/.test(gm) && /id="scriptEditMount"/.test(gm), "the GM Suite loads the Script Editor");
  ok(/Dialogue\.SCRIPTS/.test(gen), "the clip generator bakes the scripts too");
  ok(/sofia-coach\.js/.test(html) && /startCoach\(c\)/.test(deskSrc) && !/tutorialSlide\(0\)/.test(deskSrc), "the desk starts Sofia's coach instead of the slides");
}
console.log("wave18e.test.js: " + n + " checks passed");
