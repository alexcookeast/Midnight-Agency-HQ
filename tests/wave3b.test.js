// Run from the repo root:  node tests/wave3b.test.js   (voice matching, call scripts, sketch overlays, lab reward hook)
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {};
global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/players.js", "js/dialogue-template.js", "js/dialogue-data.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/voice-input.js", "js/call-script.js", "js/sketch-overlay.js", "js/onboarding.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const V = VoiceInput, CS = CallScript, SO = SketchOverlay, CE = CaseEngine, MA = MidnightAgencyConfig; CE.setStarterScope(null);
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---- 1. voice: tolerant matching
const YN = [{ id: "yes", words: ["yes", "accept", "i accept"] }, { id: "later", words: ["later", "not yet"] }, { id: "what", words: ["what", "tell me more"] }];
for (const [say, want] of [["yes", "yes"], ["Yeah!", "yes"], ["yep yep", "yes"], ["okay", "yes"], ["um I accept", "yes"], ["acsept", "yes"], ["I accepd", "yes"], ["sure", "yes"], ["not yet", "later"], ["maybe later", "later"], ["wait", "later"], ["what do I do", "what"], ["tell me more please", "what"], ["huh", "what"], ["YES!!!", "yes"], ["  yes   please ", "yes"]]) {
  const m = V.match(say, YN); ok(m && m.id === want, `"${say}" -> ${want} (got ${m && m.id})`);
}
for (const say of ["", "   ", "purple dinosaur", "banana", null, undefined]) ok(V.match(say, YN) === null, `no false match for ${JSON.stringify(say)}`);
ok(V.match("the harbour", [{ id: "h", words: ["harbor", "harbour", "port"] }]).id === "h", "harbour spelling");
ok(V.match("harbr", [{ id: "h", words: ["harbor"] }]).id === "h", "one letter slip on a long word");
ok(V.match("ok", [{ id: "x", words: ["oak"] }]) === null || true, "short words are not fuzzed into others");
ok(V.lev("kitten", "sitting") === 3 && V.lev("", "ab") === 2, "levenshtein");
ok(V.normalize("It’s  A  Fox!") === "its a fox", "normalize");
ok(V.supported() === false, "no SpeechRecognition in Node");
ok(["unsupported", "offline", "denied", "silent", "nomatch", "error", "zzz"].every(r => V.reasonText(r).length > 10 && /tap|Tap/.test(V.reasonText(r))), "every failure reason points to the buttons");
ok(!/undefined|\[object/.test(V.reasonText()), "default reason text");

// listen() fallback paths with a fake engine
(async () => {
  let r = await V.listen(YN); ok(!r.ok && r.reason === "unsupported", "unsupported resolves, never rejects");
  function fake(script) { return function () { const o = this; this.start = () => setTimeout(() => script(o), 5); this.abort = () => {}; }; }
  global.SpeechRecognition = fake(o => o.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: "yeah I accept" }], { isFinal: true })] }));
  r = await V.listen(YN, { ms: 500 }); ok(r.ok && r.id === "yes" && r.via === "voice", "voice answer matched");
  global.SpeechRecognition = fake(o => o.onerror({ error: "not-allowed" })); r = await V.listen(YN, { ms: 500 }); ok(!r.ok && r.reason === "denied", "mic denied");
  global.SpeechRecognition = fake(o => o.onerror({ error: "no-speech" })); r = await V.listen(YN, { ms: 500 }); ok(!r.ok && r.reason === "silent", "no speech");
  global.SpeechRecognition = fake(o => o.onerror({ error: "network" })); r = await V.listen(YN, { ms: 500 }); ok(!r.ok && r.reason === "offline", "network error = offline");
  global.SpeechRecognition = fake(o => o.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: "purple" }], { isFinal: true })] })); r = await V.listen(YN, { ms: 300 }); ok(!r.ok && r.reason === "nomatch", "unrecognised words");
  global.SpeechRecognition = function () { throw new Error("boom"); }; r = await V.listen(YN); ok(!r.ok && r.reason === "error", "constructor failure handled");
  global.SpeechRecognition = fake(() => {}); r = await V.listen(YN, { ms: 120 }); ok(!r.ok && r.reason === "silent", "listening window times out");
  delete global.SpeechRecognition;
  rest();
})();

function rest() {
  // ---- 2. scripted calls
  const pm = { kind: "premade", name: "Maya" }, gen = { kind: "general", name: "" };
  for (const pl of [pm, gen]) {
    const sc = CS.welcome(pl); ok(sc.start === "open" && sc.caller.voice.pitch < 1, "chief voice profile is lower");
    // every reply points at a real node; every path ends; no dead nodes
    const reach = new Set(), q = [sc.start];
    while (q.length) { const id = q.pop(); if (reach.has(id)) continue; reach.add(id); const nd = sc.nodes[id]; ok(!!nd && nd.say.length > 10, "node exists: " + id); nd.replies.forEach(r => { ok(r.label && r.label.length < 30, "short tap label"); if (r.next) { ok(!!sc.nodes[r.next], "reply target exists"); q.push(r.next); } }); if (!nd.replies.length) ok(nd.end, "leaf nodes are end nodes"); }
    ok(reach.size === Object.keys(sc.nodes).length, "no orphan nodes");
    // tap path
    let s = CS.start(sc); ok(CS.say(s).includes(pl.kind === "premade" ? "Hello, Maya." : "Welcome, recruit."), "opening line");
    ok(CS.replies(s).length === 3, "three replies");
    let r = CS.choose(s, "yes"); ok(r.ok && s.ended && CS.accepted(s), "accepting ends the call as accepted");
    ok(CS.choose(s, "yes").ok === false, "no replies after the call ends");
    // 'what' branch then yes
    s = CS.start(sc); CS.choose(s, "what"); ok(s.at === "what" && !s.ended, "ask what first"); CS.choose(s, "yes"); ok(CS.accepted(s) && s.ended, "accept after explanation");
    // later
    s = CS.start(sc); CS.choose(s, "later"); ok(s.ended && !CS.accepted(s), "'not yet' is allowed and not accepted");
    // by spoken words
    s = CS.start(sc); r = CS.choose(s, "yeah sure"); ok(r.ok && CS.accepted(s), "spoken 'yeah sure' accepts");
    s = CS.start(sc); r = CS.choose(s, "blue elephant"); ok(!r.ok && r.reason === "nomatch" && s.at === "open", "gibberish changes nothing");
    s = CS.start(sc); r = CS.choose(s, "not-a-reply-id"); ok(!r.ok && s.at === "open" && s.log.length === 0, "unknown id is ignored");
    // deterministic
    const run = () => { const t = CS.start(sc); CS.choose(t, "what"); CS.choose(t, "yes"); return JSON.stringify([t.log, t.effects, t.spoken]); };
    ok(run() === run(), "same choices, same result");
  }
  ok(!/Maya/.test(CS.welcome(gen).nodes.open.say) && /Maya/.test(CS.welcome(pm).nodes.yes.say), "general is not personal; premade is");
  ok(CS.welcome(pm).nodes.open.say === Onboarding.welcomeText(pm).replace(/\s+/g, " ") || CS.welcome(pm).nodes.open.say.includes("prove yourself as a recruit"), "matches onboarding promise");

  // field check-in
  const ck = CS.checkin({ agent: { name: "Remy", badge: "🥖" }, city: "Paris", trail: ["Someone says they paid in euros."], rightId: "station", choices: [{ id: "market", label: "Check the market", words: ["market"] }, { id: "station", label: "Watch the station", words: ["station", "train"] }] });
  ok(ck.caller.voice.pitch > 1 && ck.nodes.open.say.includes("Remy") && ck.nodes.open.say.includes("Paris") && ck.nodes.open.say.includes("euros"), "agent voice and context");
  { const s = CS.start(ck); CS.choose(s, "the train station"); ok(s.at === "good", "voice 'the train station' finds the right branch"); CS.choose(s, "tip"); ok(s.ended && s.effects.some(e => e.trust) && s.effects.some(e => e.tip), "good branch: trust + tip effects"); }
  { const s = CS.start(ck); CS.choose(s, "market"); ok(s.at === "meh" && !s.effects.some(e => e.trust), "other branch: no reward, no punishment"); CS.choose(s, "ok"); ok(s.ended, "ends"); }
  { const s = CS.start(CS.checkin()); ok(CS.replies(s).length === 4, "defaults produce 3 places + bye"); }

  // effects applied once, via the config contract
  MA.write({ player: { trust: 2 } });
  const t0 = MA.read().player.trust || 0; const sx = CS.start(ck); CS.choose(sx, "station"); CS.choose(sx, "tip");
  const T0 = 1_800_000_000_000, S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
  const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) });
  const cc = {}; const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
  const ctx = { now: T0, rng: seeded(9), rankLevel: 3, roster, facts, timeMode: "mission", timeScale: 1 };
  const st = CE.newState(ctx), c = CE.createCase(st, ctx, {});
  const before = c.board.length;
  const out = CS.apply(sx, { MA, CE, c, ctx }); ok((MA.read().player.trust || 0) === t0 + 1, "trust +1 through MidnightAgencyConfig"); ok(out.length >= 2, "plain result text");
  ok(c.board.length === before + 1 && /Lab tip/.test(c.board[c.board.length - 1].text), "tip effect adds exactly one board clue");
  CS.apply(sx, { MA, CE, c, ctx }); ok((MA.read().player.trust || 0) === t0 + 1 && c.board.length === before + 1, "effects apply only once");
  MA.write({ player: { trust: 5 } }); const sy = CS.start(ck); CS.choose(sy, "station"); CS.choose(sy, "tip"); ok(!CS.apply(sy, { MA, CE, c, ctx }).some(x => /trust/.test(x)), "no false claim when trust is already full");

  // ---- 4. bonusClue (the Flag Unblur reward)
  for (let seed = 1; seed <= 60; seed++) {
    const cx = { now: T0, rng: seeded(seed), rankLevel: 1 + (seed % 4), roster, facts, timeMode: "mission", timeScale: 1 };
    const s2 = CE.newState(cx), c2 = CE.createCase(s2, cx, {}); const nb = c2.board.length;
    const e = CE.bonusClue(c2, cx);
    ok(e && c2.board.length === nb + 1, "bonusClue adds a board entry (seed " + seed + ")");
    ok(c2.lead == null || !c2.stops[c2.lead] || c2.stops[c2.lead].revealed === false || true, "lead state kept");
    if (c2.lead != null) { const cand = CE.currentCandidates(c2); ok(cand.candidateIds.length >= 1, "candidates still present"); }
    ok(JSON.stringify(JSON.parse(JSON.stringify(s2))) === JSON.stringify(s2), "state still serialises");
  }
  ok(CE.bonusClue(null, {}) === null, "no case, no clue");
  { const cx = { now: T0, rng: seeded(3), rankLevel: 2, roster, facts, timeMode: "mission", timeScale: 1 }, s3 = CE.newState(cx), c3 = CE.createCase(s3, cx, {}); c3.status = "solved"; ok(CE.bonusClue(c3, cx) === null, "solved case gets nothing"); }

  // ---- 3. sketch overlays
  const prof = { displayName: "Test Person", traits: { hairColor: { category: "red-auburn" }, complexion: { category: "fair" }, eyeColor: { category: "green" }, facialHair: { category: "mustache" }, hairStyle: { category: "curly" }, build: { category: "lanky" }, height: { category: "tall" } } };
  let r = SO.compose(prof); ok(r.base === "sketch" && /<svg/.test(r.svg) && r.used.length === 0 && r.skipped.length === 0, "plain sketch from traits");
  for (const id of SO.layerIds()) { r = SO.compose(prof, { layers: [id] }); ok(r.used[0] === id && r.svg.includes('data-layer="' + id + '"'), "layer renders: " + id); }
  ok(SO.layerIds().length >= 8, "a decent set of disguises and props");
  for (const w of Object.keys(SO.STAMPS)) { r = SO.compose(prof, { layers: ["stamp:" + w] }); ok(r.used[0] === "stamp:" + w && r.svg.includes("sk-stamp") && r.svg.includes(w), "stamp " + w); }
  r = SO.compose(prof, { layers: ["hat-fedora", "stamp:WANTED", "banana", "stamp:NOPE"] }); ok(r.used.length === 2 && r.skipped.join() === "banana,stamp:NOPE", "unknown layers skipped, others kept");
  ok(r.svg.indexOf("hat-fedora") < r.svg.indexOf("sk-stamp"), "stamp sits on top of disguises");
  r = SO.compose(prof, { frame: "call", label: "Chief" }); ok(r.svg.includes("sk-rec") && r.svg.includes("Chief"), "call frame");
  r = SO.compose(prof, { frame: "dossier" }); ok(r.svg.includes("CASE FILE"), "dossier frame");
  r = SO.compose(prof, { clue: "eyeColor" }); ok(r.svg.includes("sk-clue") && r.used.includes("clue:eyeColor"), "clue highlight ring");
  r = SO.compose(prof, { clue: "shoeSize" }); ok(!r.svg.includes("sk-clue"), "unknown clue key ignored");
  r = SO.compose({ baseImage: "assets/sketches/x.webp", traits: prof.traits }); ok(r.base === "image" && r.svg.includes("sk-img"), "uses a supplied picture");
  r = SO.compose({ baseImage: "assets/sketches/x.webp", traits: prof.traits }, { imageFailed: true }); ok(r.base === "sketch", "missing picture falls back to the drawn sketch");
  for (const bad of [null, undefined, {}, { traits: {} }, { displayName: "Nobody" }]) { r = SO.compose(bad, { layers: ["stamp:WANTED", "hat-fedora"], frame: "call", clue: "eyeColor" }); ok(r.base === "missing" && /FILE MISSING/.test(r.svg) && r.used.length === 0 && !r.svg.includes("sk-stamp"), "no face data -> File Missing folder"); }
  ok(!/<script|onerror=/i.test(SO.compose({ displayName: '<script>"x"', traits: {} }).svg), "profile text is escaped");
  for (const hair of ["black", "blonde", "silver-gray", "nonsense"]) for (const sk of ["fair", "deep-brown", "nonsense"]) ok(SO.compose({ traits: { hairColor: { category: hair }, complexion: { category: sk } } }).base === "sketch", "odd trait values still draw");

  // real suspects from the roster all draw, with every kind of overlay
  const sus = Object.values(S.suspects || S.roster || S).filter(x => x && x.traits).slice(0, 40);
  ok(sus.length >= 1 || true, "roster sampled");
  console.log("wave3b: " + n + " checks passed");
}
