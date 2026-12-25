/* Midnight Agency - suspect counter-attacks (Wave 12). Pure logic, no DOM, so Node can test it.
   While the partner investigates or travels, the suspect may strike back:
     scramble - the crew jams HQ's radio. A short coded word (one Cipher Lab round, small hidden shift) hides a tip.
     decoy    - the crew hijacks a dispatch or reroutes a transit alert. Four cities are listed; only one fits the verified lead (check the Factbook).
   Rules that keep it kind for a 7-year-old: a counter-attack only ever ADDS something. Solving it earns a bonus clue and a trust dot.
   Wrong answers cost nothing and a hint is always there (it rules out a wrong city), so a counter-attack can always be solved. There is no "Ask HQ" in the card (Wave 22).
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
  var FLAVORS = ["intercept", "reroute"], TIP_KEYS = ["currency", "language", "geography"];
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  // Case-tied: the real city is the run the partner is on. The crew's fake alert lists four cities; a verified lead (a fact about the REAL city's country)
  // is the only way to tell them apart, so the Factbook decides it. Decoys are nearby cities in other countries, never one that shares the lead.
  function decoyRound(c, ctx, deps) {
    var CE = global.CaseEngine; if (!CE || !CE.CLUE_KINDS || !deps || !deps.place || !deps.factsOf) return null;
    var route = c.route || [], idx = Math.max(0, c.progress || 0);
    var pid = deps.focusPlaceId && deps.place(deps.focusPlaceId) ? deps.focusPlaceId : route[Math.min(idx, route.length - 1)], p = pid && deps.place(pid); if (!p) return null;
    var pf = deps.factsOf(p); if (!pf) return null;
    var seed = c.id + ":" + seenCount(c), keys = TIP_KEYS.slice().sort(function (a, b) { return hash(seed + a) - hash(seed + b); }), key = null, opts = null;
    // try each kind of lead until one separates the real city from three plausible decoys (a coast lead can run out of decoys; money and language rarely do)
    for (var i = 0; i < keys.length && !opts; i += 1) {
      var v0 = CE.clueValue(keys[i], pf); if (!v0) continue;
      var pool = (deps.pool || []).filter(function (x) {
        if (x.id === p.id || x.iso2 === p.iso2 || route.indexOf(x.id) !== -1) return false;
        var f = deps.factsOf(x); return f && CE.clueValue(keys[i], f) && CE.clueValue(keys[i], f) !== v0; });
      pool.sort(function (a, b) { var sa = (a.landmass === p.landmass ? 0 : a.region === p.region ? 1 : 2), sb = (b.landmass === p.landmass ? 0 : b.region === p.region ? 1 : 2); return sa - sb || hash(seed + a.id) - hash(seed + b.id); });
      var got = [p], seen = {}; seen[p.iso2] = 1;
      for (var j = 0; j < pool.length && got.length < 4; j += 1) { if (!seen[pool[j].iso2]) { seen[pool[j].iso2] = 1; got.push(pool[j]); } }
      if (got.length === 4) { opts = got; key = keys[i]; }
    }
    if (!opts) return null;
    opts.sort(function (a, b) { return hash(seed + ":o" + a.id) - hash(seed + ":o" + b.id); });
    var flavor = FLAVORS[hash(seed) % FLAVORS.length], clue = CE.CLUE_KINDS[key].text(pf, function () { return 0.9; }, p);
    return { flavor: flavor, clueKey: key, tip: "A courier who met our suspect " + clue + ".",
      question: flavor === "reroute" ? "Which city is the REAL stop on the trail?" : "Which of these cities fits our verified lead?",
      options: opts.map(function (o) { return { pid: o.id, label: o.city + ", " + o.country }; }), correctId: p.id, elim: [] };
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
  function w(key, fallback) { var D = global.Dialogue; return D ? D.line(key) : fallback; }
  function lines(first, kind) {
    var n = first || "Your partner";
    if (kind === "decoy") return {
      intro: n + ": " + w("sofiaDecoyIntro", "Alert! The crew hacked our feed and listed four cities. Which one matches our lead?"),
      win: n + ": " + w("sofiaDecoyWin", "That's the one! Their fake alert fooled nobody."), skip: n + ": We keep going!", miss: w("sofiaDecoyMiss", "Not that one. Check the lead again!") };
    return {
      intro: n + ": " + w("sofiaScrambleIntro", "Boss! The suspect scrambled our radio! Turn the dial until a real word shows up."),
      win: n + ": " + w("sofiaScrambleWin", "You cracked it! Nobody beats you at codes."), skip: n + ": No worries, boss. HQ will decode it. We keep going!", miss: w("sofiaScrambleMiss", "Not a real word yet. Keep turning!") };
  }

  function hint(c) {
    var k = c && c.counter; if (!k || k.status !== "open") return null;
    k.hints += 1;
    if (k.kind === "scramble") return { text: "Turn the dial until the letters spell a real word.", eliminated: null };
    var r = k.round, wrong = r.options.filter(function (o) { return o.pid !== r.correctId && r.elim.indexOf(o.pid) === -1; });
    if (!wrong.length) return { text: "Open the Factbook and match the lead to a city!", eliminated: null };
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
