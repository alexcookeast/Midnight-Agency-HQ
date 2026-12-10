// node tests/wave8.test.js (repo root): copy integrity (suspect-trait grammar, board/spoken text), next-action sentences, race pacing still snappy
const fs = require("fs"), vm = require("vm"), assert = require("assert"); global.window = global; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(t, o) { this.t = t; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
["js/ma-config.js", "js/world-factbook.js", "js/transit-network.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/map-cities.js", "js/timezones.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/warrant-engine.js", "js/landmarks.js", "js/treasures.js", "js/stolen-object.js", "js/image-assets.js", "js/clue-quiz.js", "js/case-brief.js"].forEach(f => vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f }));
const CE = CaseEngine, TN = TransitNetwork, WF = WorldFactbook, AR = AgentRoster;
const rows = JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities, idx = JSON.parse(fs.readFileSync("data/factbook-index.json", "utf8"));
WF.registerExtraPlaces(MapCities.toPlaces(rows, idx.countries || idx, Timezones, WF.PLACES)); TN.setRows(rows);
const S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };

// ---- 1. suspect-trait grammar: every phrase in the data reads as a whole sentence
const BAD_TAIL = /(\bhas (quite|very|medium|average|slim|heavy|wiry|athletic|stocky|long-limbed)\b|\bis (hair|eyes|a? ?complexion|a? ?beard)\b|\bis of (quite|very|slim|heavy)\b)/;
let phrases = 0;
for (const key of Object.keys(S.appearancePools)) for (const e of S.appearancePools[key]) {
  const say = CE.traitSay(key, e.clueText), sentence = "The suspect " + say + ".";
  ok(/^(is|has) \S/.test(say), key + ": starts with is/has: " + say); ok(!BAD_TAIL.test(sentence), "reads naturally: " + sentence); ok(/[a-z]$/.test(e.clueText), "clue text is a finished phrase: " + e.clueText); phrases++;
}
for (const [k, clue, want] of [["height", "quite short", "is quite short"], ["height", "medium height", "is of medium height"], ["weight", "average weight", "is of average weight"], ["build", "stocky and sturdy", "is stocky and sturdy"], ["facialHair", "full beard", "has a full beard"], ["facialHair", "no facial hair", "has no facial hair"], ["complexion", "fair complexion", "has a fair complexion"], ["hairColor", "blonde hair", "has blonde hair"], ["eyeColor", "green eyes", "has green eyes"]]) ok(CE.traitSay(k, clue) === want, k + ": " + CE.traitSay(k, clue));
ok(CE.traitSay("height", "") === "has a secret" || /^(is|has)/.test(CE.traitSay("height", "")), "empty clue never produces a dangling phrase");

// ---- 2. every generated line (board, spoken text, texts, calls) is a complete sentence
const BROKEN = /\bthey (was|has|is)\b|\b(in|of) (Americas)\b|\bsays they (was|were was)\b|and [^.]* and [^.]* and |undefined|null\b|NaN|\[object|\{\{|\}\}|\s{2,}|\s[,.!?]|[,;:]\s*$|\b(has|is|the|a|an|of|and|to)\s*[.!?]$|!\.|\.\.(?!\.)/;
const ENDS = /([.!?"”)…]|\p{Extended_Pictographic}\uFE0F?)$/u;
let lines = 0, kinds = {};
CE.setStarterScope && CE.setStarterScope(null);
for (let seed = 1; seed <= 40; seed++) {
  const ctx = { now: 1_800_000_000_000, rng: seeded(seed), rankLevel: 1 + (seed % 5), roster, facts, timeMode: "mission", timeScale: 1 }, st = CE.newState(ctx), c = CE.createCase(st, ctx, {});
  const aid = Object.keys(st.agents)[0];
  for (const focus of ["locals", "transit", "records", "locals", "transit"]) {
    const here = c.route[Math.max(0, c.progress)];
    const r = CE.dispatchAgent(st, ctx, { caseId: c.id, agentId: aid, toPlaceId: here }); if (!r.ok) continue;
    ctx.now += (r.ms || 0) + 2000; CE.tick(st, ctx);
    if (st.agents[aid].status === "onScene") CE.giveOrders(st, ctx, { caseId: c.id, agentId: aid, focus });
  }
  c.board.forEach(b => {
    const def = b.agentId ? AR.byId(b.agentId) : null; kinds[b.type] = 1;
    ok(!BROKEN.test(b.text), "board text is clean: " + b.text); ok(ENDS.test(b.text.trim()), "board text ends like a sentence: " + b.text); lines++;
    for (const ch of ["text", "voicemail", "call"]) { const body = CE.bodyFor(ch, b, def, seeded(seed + 7), c); if (body == null) continue; ok(!BROKEN.test(body), ch + " body is clean: " + body); ok(ENDS.test(String(body).trim()), ch + " body ends like a sentence: " + body); lines++; }
  });
}
ok(lines > 150, "scanned a healthy sample of generated lines: " + lines); ok(kinds.suspect || kinds.trail, "suspect/trail lines were generated: " + Object.keys(kinds).join(","));
// the original bug can never come back
{ const ctx = { now: 1_800_000_000_000, rng: seeded(3), rankLevel: 1, roster, facts, timeMode: "mission", timeScale: 1 }, st = CE.newState(ctx), c = CE.createCase(st, ctx, {}); c.board.push({ type: "suspect", text: "x" });
  const t = CE.bodyFor("text", { type: "suspect", say: { city: "Rome", clue: "quite short", key: "height" }, text: "x" }, AR.byId(Object.keys(st.agents)[0]), seeded(1), c); ok(/the suspect is quite short/.test(t) && !/has quite/.test(t), "spoken: " + t); }
// quiz questions and hints read as whole sentences too
{ let qs = 0; for (let seed = 1; seed <= 30; seed++) { const ctx = { now: 1_800_000_000_000, rng: seeded(seed), rankLevel: 1 + (seed % 6), roster, facts, timeMode: "mission", timeScale: 1 }, st = CE.newState(ctx), c = CE.createCase(st, ctx, {}); c.progress = 0;
  for (const k of Object.keys(c.stops).map(Number).filter(i => i > 0)) { c.lead = k; const deps = { place: WF.findPlace, factsOf: p => facts(p) }; for (const q of ClueQuiz.list(c, CE, deps)) { qs++; if (q.direct) continue; ok(/\?$/.test(q.question) && !BROKEN.test(q.question), "quiz question: " + q.question); for (let i = 0; i < 3; i++) { const h = ClueQuiz.hint(c, CE, deps, q.qk); if (h) ok(/[.!?]$/.test(h.text.trim()) && !BROKEN.test(h.text), "hint is a full sentence: " + h.text); } } } }
  ok(qs > 40, "scanned quiz questions: " + qs); }
// ---- 2b. Wave 9: real treasures and landmark clues are complete, kid-friendly sentences with no continent giveaways
const CONT = /\b(Americas|America|Europe|European|Asia|Asian|Africa|African|Oceania|continent)\b/;
{ ok(Treasures.LIST.length >= 25, "a real treasure catalog: " + Treasures.LIST.length); const ids = {};
  for (const t of Treasures.LIST) { ok(!ids[t.id] && /^[a-z-]+$/.test(t.id), "unique file-friendly id: " + t.id); ids[t.id] = 1;
    ok(rows.some(r => r.id === t.placeId), t.id + " lives in a real map city: " + t.placeId); ok(t.image === "assets/treasures/" + t.id + ".jpg", "image path convention: " + t.image);
    for (const f of ["name", "noun", "venue", "look", "lead", "fun"]) ok(t[f] && t[f].length > 4 && !BROKEN.test(t[f]), t.id + "." + f + " is clean: " + t[f]);
    ok(/[.!?]$/.test(t.lead) && /[.!?]$/.test(t.fun), t.id + ": lead and fun fact are whole sentences"); ok(!/blood|kill|dead body|murder|gun/i.test(t.lead + t.look + t.fun), t.id + " stays kid-friendly"); }
  for (const must of ["mona-lisa", "crown-jewels", "liberty-bell", "rosetta-stone", "terracotta-warriors", "tutankhamun-mask"]) ok(Treasures.byId(must), "catalog has " + must);
  ok(Treasures.byId("mona-lisa").placeId === "c-fr-paris" && Treasures.byId("liberty-bell").placeId === "c-us-philadelphia", "treasures sit in their real cities");
  let seen = {};
  for (let seed = 1; seed <= 60; seed++) { const ctx = { now: 1_800_000_000_000, rng: seeded(seed), rankLevel: 1 + (seed % 6), roster, facts, timeMode: "mission", timeScale: 1 }, st = CE.newState(ctx), c = CE.createCase(st, ctx, {}), T = Treasures.byId(c.crime.treasure);
    ok(T, "every new case is built around a real treasure"); ok(c.route[0] === T.placeId && c.crime.target.city === WF.findPlace(T.placeId).city, "the crime scene is the treasure's city: " + T.name + " / " + c.crime.target.city); seen[T.id] = 1;
    const o = StolenObject.forCrime(c.crime); ok(o.treasure && o.venue === T.venue && o.image === T.image && !o.svg, "the dossier object is the real treasure, with an image path and no inline art");
    const text = c.board.map(b => b.text).join(" "); ok(text.indexOf(T.noun) !== -1 || text.indexOf(T.venue) !== -1, "the brief names the treasure or its museum: " + text.slice(0, 90)); ok(!BROKEN.test(c.crime.summaryAction) && /[a-z]$/.test(c.crime.summaryAction), "summary action is complete: " + c.crime.summaryAction); }
  ok(Object.keys(seen).length >= 15, "variety across cases: " + Object.keys(seen).length + " different treasures in 60 cases"); }
{ const LM = Landmarks; ok(LM.ENTRIES.length >= 80 && LM.countries().length >= 60, "landmark data covers " + LM.countries().length + " countries");
  for (const e of LM.ENTRIES) { ok(rows.some(r => r.c === e.iso2), e.id + ": " + e.iso2 + " has map cities"); ok(fs.existsSync("data/countries/" + e.iso2.toLowerCase() + ".json"), e.iso2 + " has a Factbook file");
    for (const t of [e.name, e.pred, e.ask]) ok(t && !BROKEN.test(t) && !CONT.test(t), "landmark text is clean and gives no continent away: " + t); ok(/\?$/.test(e.ask) && /^[a-z]+ [a-z]/.test(e.pred) && !/[.!?]$/.test(e.pred), "question and clue grammar: " + e.ask + " / they " + e.pred); ok(WF.PLACES.length > 0 && e.name.length > 3, "named: " + e.name); }
  let lmParts = 0, parts = 0, qLm = 0;
  for (let seed = 1; seed <= 60; seed++) { const ctx = { now: 1_800_000_000_000, rng: seeded(seed), rankLevel: 1 + (seed % 6), roster, facts, timeMode: "mission", timeScale: 1 }, st = CE.newState(ctx), c = CE.createCase(st, ctx, {}); c.progress = 0;
    for (const k of Object.keys(c.stops).map(Number).filter(i => i > 0)) { const stop = c.stops[k], truth = WF.findPlace(c.route[k]); stop.parts.forEach(p => { parts++; ok(p.key !== "region" && (p.key === "currency" || p.key === "language" || !CONT.test(p.text)), "no continent giveaway in clue text: " + p.text); if (p.key === "landmark") { lmParts++; ok(p.say && p.ask && p.value === truth.iso2, "landmark clue points at the right country: " + p.text); } });
      c.lead = k; const deps = { place: WF.findPlace, factsOf: p => facts(p) }; for (const q of ClueQuiz.list(c, CE, deps)) { ok(q.key === "currency" || q.key === "language" || !CONT.test(q.question), "no continent in question: " + q.question); if (q.key === "landmark") { qLm++; ok(/\?$/.test(q.question) && q.correct.indexOf(c.route[k]) !== -1, "landmark question is answerable: " + q.question); ok(CE.factSummary(facts(truth), truth).some(r => r.label === "Famous for"), "the Fact card has a Famous for line"); } } }
    const sent = c.board.map(b => b.text).join(" "); ok(!/somewhere in (the )?(Americas|Europe|Asia|Africa|Oceania)/.test(sent), "board text never says the next stop is somewhere in a continent: " + sent.slice(0, 80)); }
  ok(lmParts > 20 && qLm > 10, "landmark clues are common: " + lmParts + "/" + parts + " parts, " + qLm + " questions"); }
// ---- 3. static copy: agent quirks, call/brief wording
for (const a of AR.AGENTS) { ok(/[.!?]$/.test(a.quirk) && a.quirk.length > 15, "agent perk line is complete: " + a.quirk); for (const f of Object.values(AR.FOCUS)) ok(/[.?!]$/.test(f.hint) && f.label.length > 3, "focus hint is complete: " + f.hint); }
ok(CaseBrief.dur(0) === "no time" && /seconds/.test(CaseBrief.dur(0.5)), "brief wording is complete for instant and seconds");
// ---- 4. race pacing stays snappy
ok(TN.MISSION_COMPRESS >= 3000 && TN.CRIME_COMPRESS >= 120 && TN.CRIME_COMPRESS < TN.MISSION_COMPRESS, "trips in seconds, escape clock tight but readable: " + TN.MISSION_COMPRESS + "/" + TN.CRIME_COMPRESS);
ok(12 * 3600 * 1000 / TN.CRIME_COMPRESS <= 6 * 60 * 1000, "the 12 h suspect clock lasts at most 6 real minutes");
console.log("wave8 OK -", n, "checks"); process.exit(0);
