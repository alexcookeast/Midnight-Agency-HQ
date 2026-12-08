/* Midnight Agency - suspect counter-attacks (Wave 12). Pure logic, no DOM, so Node can test it.
   While the partner investigates or travels, the suspect may strike back:
     scramble - the crew jams HQ's radio. A short coded word (one Cipher Lab round, small hidden shift) hides a tip.
     decoy    - a fake tip points the wrong way. Check the Factbook to see it is wrong (a clue-quiz question).
   Rules that keep it kind for a 7-year-old: a counter-attack only ever ADDS something. Solving it earns a bonus clue and a trust dot.
   Wrong answers cost nothing, a hint is always there, and "Ask HQ" skips it with no penalty (the trail is never blocked).
   It never appears on the final stop, never twice at once, at most MAX_PER_CASE times a case, and not before the player has a few clues.
   State lives on the case (c.counter + c.counterLog) so it survives reloads and old saves simply have none.
   roll(c, ctx, trigger) -> counter | null.   ctx: { now, rng, rankLevel, counterOdds? }  (counterOdds: 0 = off, 1 = always, or { orders, transit }) */
(function (global) {
  "use strict";
  var MAX_PER_CASE = 3, MIN_BOARD = 3, LEVEL_CAP = 2;
  var ODDS = { orders: 0.3, transit: 0.35 };
  var KINDS = ["scramble", "decoy"];

  function oddsFor(ctx, trigger) {
    var o = ctx && ctx.counterOdds;
    if (o == null) return ODDS[trigger] || 0;
    if (typeof o === "number") return Math.max(0, Math.min(1, o));
    return Math.max(0, Math.min(1, Number(o[trigger]) || 0));
  }
  function isOpen(c) { return !!(c && c.counter && c.counter.status === "open"); }
  function log(c) { c.counterLog = c.counterLog || []; return c.counterLog; }
  function seenCount(c) { return log(c).length; }
  function pickKind(c, rng) {
    var last = log(c).slice(-1)[0];
    var pool = last ? KINDS.filter(function (k) { return k !== last.kind; }) : KINDS;      // alternate so it never feels repetitive
    return pool[Math.floor(rng() * pool.length) % pool.length];
  }

  // May a counter-attack happen now? (Everything except the dice.)
  function allowed(c, trigger) {
    if (!c || c.status === "solved" || c.status === "failed" || c.status === "cold") return false;
    if (isOpen(c) || seenCount(c) >= MAX_PER_CASE) return false;
    if ((c.board || []).length < MIN_BOARD) return false;
    var idx = Math.max(0, c.progress || 0), last = (c.route || []).length - 1;
    if (idx >= last) return false;                                           // the final stop is for the arrest, not for puzzles
    var lastLog = log(c).slice(-1)[0];
    if (lastLog && lastLog.stopIdx === idx) return false;                   // one per stop
    return true;
  }

  // Case-relevant word: the country of the run the partner is on (single word, 4-8 letters), so the jammed radio is about THIS case.
  function caseWords(c, deps) {
    var out = [], p = deps && deps.place && deps.focusPlaceId ? deps.place(deps.focusPlaceId) : null;
    if (p && p.country) { var w = String(p.country).toUpperCase(); if (/^[A-Z]{4,8}$/.test(w)) out.push(w); }
    return out;
  }
  function scrambleRound(c, ctx, rng, deps) {
    var CL = global.CipherLab && global.CipherLab.core; if (!CL) return null;
    var avoid = log(c).filter(function (x) { return x.plain; }).map(function (x) { return x.plain; });
    return CL.makeSimple(rng, avoid, caseWords(c, deps));               // 4-8 letter word (this run's country first), shift 1-5, shift not told
  }
  function decoyRound(c, ctx, deps) {
    var CQ = global.ClueQuiz; if (!CQ || !deps || !deps.place) return null;
    var b = CQ.bonus(c, deps, deps.pool || []); if (!b || !b.options || b.options.length < 2) return null;
    return { question: b.question.replace(/^Quick quiz: /, ""), options: b.options, correctId: b.correctId, elim: [] };
  }

  // Roll the dice for a trigger ("orders" after on-scene orders, "transit" when the partner sets off). Opens c.counter on success.
  function roll(c, ctx, trigger, deps) {
    if (!allowed(c, trigger)) return null;
    var rng = (ctx && typeof ctx.rng === "function") ? ctx.rng : Math.random;
    if (rng() >= oddsFor(ctx, trigger)) return null;
    var kind = pickKind(c, rng), round = kind === "scramble" ? scrambleRound(c, ctx, rng, deps) : decoyRound(c, ctx, deps);
    if (!round && kind === "decoy") { kind = "scramble"; round = scrambleRound(c, ctx, rng, deps); }
    if (!round) return null;
    c.counter = { id: "ca" + (seenCount(c) + 1), kind: kind, trigger: trigger, stopIdx: Math.max(0, c.progress || 0), status: "open", tries: 0, hints: 0, at: (ctx && ctx.now) || Date.now(), round: round, reward: null };
    return c.counter;
  }

  // What Sofia (or whoever the partner is) says. Short, warm, no instructions longer than a sentence.
  function lines(first, kind) {
    var n = first || "Your partner";
    if (kind === "decoy") return {
      intro: n + ": Hmm, this tip smells fishy! Can you check it against the Factbook?",
      win: n + ": Good eye, boss! I knew you would spot the fake.", skip: n + ": No worries, boss. HQ will check it. We keep going!", miss: "Not quite. Have another look!" };
    return {
      intro: n + ": Boss! The suspect scrambled our radio! Turn the dial until a real word shows up.",
      win: n + ": You cracked it! Nobody beats you at codes.", skip: n + ": No worries, boss. HQ will decode it. We keep going!", miss: "Not a real word yet. Keep turning!" };
  }

  function hint(c) {
    var k = c && c.counter; if (!k || k.status !== "open") return null;
    k.hints += 1;
    if (k.kind === "scramble") return { text: "Turn the dial until the letters spell a real word.", eliminated: null };
    var r = k.round, wrong = r.options.filter(function (o) { return o.pid !== r.correctId && r.elim.indexOf(o.pid) === -1; });
    if (!wrong.length) return { text: "Tap Open Factbook and look the city up!", eliminated: null };
    var pick = wrong[(k.hints - 1) % wrong.length]; r.elim.push(pick.pid);
    return { text: "One down: " + pick.label + " is not the answer.", eliminated: pick.pid };
  }

  // Scramble check. dial / flipped come from the UI. Right: solved. Wrong: a friendly miss.
  function checkScramble(c, dial, flipped) {
    var k = c && c.counter; if (!k || k.status !== "open" || k.kind !== "scramble") return { ok: false };
    if (global.CipherLab.core.isCorrect(k.round, dial, flipped)) return { ok: true, correct: true };
    k.tries += 1; return { ok: true, correct: false, message: lines("", "scramble").miss };
  }
  function answerDecoy(c, pid) {
    var k = c && c.counter; if (!k || k.status !== "open" || k.kind !== "decoy") return { ok: false };
    if (pid === k.round.correctId) return { ok: true, correct: true };
    k.tries += 1; return { ok: true, correct: false, message: lines("", "decoy").miss };
  }

  // Solved: a bonus clue from the case (if one is left) and one trust dot. Never throws, never takes anything away.
  function solve(c, ctx) {
    var k = c && c.counter; if (!k || k.status !== "open") return { ok: false };
    var CE = global.CaseEngine, MA = global.MidnightAgencyConfig, entry = null, trust = 0;
    try { entry = CE && CE.bonusClue ? CE.bonusClue(c, ctx) : null; } catch (e) { entry = null; }
    try { if (MA && MA.addTrust) { var before = MA.read().player.trust; MA.addTrust(1); trust = MA.read().player.trust - before; } } catch (e) {}
    k.status = "solved"; k.reward = { text: entry ? entry.text : null, trust: trust };
    log(c).push({ id: k.id, kind: k.kind, status: "solved", stopIdx: k.stopIdx, plain: k.round && k.round.plain || null, tries: k.tries, hints: k.hints });
    return { ok: true, entry: entry, trust: trust, text: entry ? entry.text : "HQ already knew that one, but great job!" };
  }
  // "Ask HQ": the player skips it. No clue, no penalty, nothing lost.
  function skip(c) {
    var k = c && c.counter; if (!k || k.status !== "open") return { ok: false };
    k.status = "skipped"; k.reward = null;
    log(c).push({ id: k.id, kind: k.kind, status: "skipped", stopIdx: k.stopIdx, plain: k.round && k.round.plain || null, tries: k.tries, hints: k.hints });
    return { ok: true };
  }

  global.CounterAttack = { caseWords: caseWords, roll: roll, allowed: allowed, isOpen: isOpen, lines: lines, hint: hint, checkScramble: checkScramble, answerDecoy: answerDecoy, solve: solve, skip: skip,
    MAX_PER_CASE: MAX_PER_CASE, MIN_BOARD: MIN_BOARD, LEVEL_CAP: LEVEL_CAP, ODDS: ODDS, KINDS: KINDS, oddsFor: oddsFor };
})(typeof window !== "undefined" ? window : globalThis);
