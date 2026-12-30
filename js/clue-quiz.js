/* Midnight Agency - clue quizzes (Wave 7). Pure logic (no DOM) so it can be tested.
 * Most clue parts of the current stop become a tap-the-country question ("Which country uses the Chilean peso?") instead of
 * a statement; a few stay as direct field clues for variety. A right answer rules out every candidate that does not fit,
 * a wrong one is a friendly "try again" (no penalty), and "Need a Hint?" nudges only when tapped.
 * deps: { place(id), factsOf(place) -> country facts or null }.  Quiz progress lives on the case (c.quiz) so it survives reloads. */
(function (global) {
  "use strict";
  var KIND_LABEL = { currency: "Money", language: "Languages", geography: "Country coast", region: "Continent", flag: "Flag", landmark: "Famous for", climate: "Weather", terrain: "Land", code: "Country code", money: "Money", greeting: "Languages" };
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function partValue(CE, key, facts) { return CE && CE.clueValue ? CE.clueValue(key, facts) : null; }
  function stateOf(c, qk) { c.quiz = c.quiz || {}; return c.quiz[qk] || (c.quiz[qk] = { tried: [], elim: [], hints: 0, done: false }); }

  // Which parts of this stop are questions? About three in four: the rest stay as direct clues.
  function isQuiz(c, stopIdx, part) { return hash(c.id + ":" + stopIdx + ":" + part.key) % 4 !== 0; }
  function question(part) {
    var v = part.value;
    if (part.key === "currency") return "Which country uses " + (part.text || "").replace(/^.* (?:with|for) /, "") + "?";
    if (part.key === "language") return "Which country speaks " + (part.text || "").replace(/^.* in /, "") + "?";
    if (part.key === "geography") return v === "island" ? "Which country is made of islands?" : v === "landlocked" ? "Which country has no sea coast at all?" : "Which country has a long ocean coastline?";
    if (part.key === "region") return "Which of these is somewhere in " + (global.CaseEngine && global.CaseEngine.regionName ? global.CaseEngine.regionName(v) : v) + "?";
    if (part.key === "landmark") return part.ask || "Which country is this famous for?";
    if (part.key === "flag") return "Which country has the flag in the picture?";
    if (part.key === "climate") return "Where would you pack for this weather?";
    if (part.key === "terrain") return "Which country has this kind of land?";
    if (part.key === "code") return "Which country's code starts with " + v + "?";
    return "Which country fits this clue?";
  }
  function qkey(stopIdx, key) { return stopIdx + ":" + key; }

  // quizzes for the case's current lead: [{ key, qk, direct, text, question, flagSrc, options, correct, state }]
  function list(c, CE, deps) {
    var cand = CE.currentCandidates(c); if (!cand || cand.revealed) return cand ? [] : [];
    return cand.parts.map(function (part) {
      var qk = qkey(cand.stopIdx, part.key), correct = [];
      var options = cand.candidateIds.map(function (pid) {
        var p = deps.place(pid), f = deps.factsOf(p);
        if (f && partValue(CE, part.key, f) === part.value) correct.push(pid);
        return { pid: pid, label: p.city + ", " + p.country };
      });
      var torn = cand.parts.some(function (x) { return x.key === "code"; });   // Sofia walks her through torn codes instead
      var direct = torn || !isQuiz(c, cand.stopIdx, part) || !correct.length || correct.length === options.length || options.length < 2;
      return { key: part.key, qk: qk, direct: direct, text: part.text, question: question(part), flagSrc: part.flagSrc || null, options: options, correct: correct, state: stateOf(c, qk) };
    });
  }
  function find(c, CE, deps, qk) { return list(c, CE, deps).filter(function (q) { return q.qk === qk; })[0] || null; }

  // Tap an answer. Right: the quiz is done and every candidate that does not fit is ruled out. Wrong: gentle retry.
  function answer(c, CE, deps, qk, pid) {
    var q = find(c, CE, deps, qk); if (!q || q.direct) return { ok: false };
    var st = q.state; if (st.done) return { ok: true, correct: true, already: true, ruledOut: [] };
    if (q.correct.indexOf(pid) !== -1) {
      st.done = true; st.answer = pid;
      var out = [];
      q.options.forEach(function (o) { if (q.correct.indexOf(o.pid) === -1 && !c.ruledOut[o.pid]) { c.ruledOut[o.pid] = true; out.push(o.pid); } });
      q.correct.forEach(function (id) { delete c.ruledOut[id]; });
      return { ok: true, correct: true, ruledOut: out, message: out.length ? "Yes! That rules out " + out.length + (out.length === 1 ? " country." : " countries.") : "Yes, that's right!" };
    }
    if (st.tried.indexOf(pid) === -1) st.tried.push(pid);
    return { ok: true, correct: false, message: "Not quite. Try another one, or tap Need a Hint?" };
  }
  // Hints alternate: take away a wrong answer, then a nudge about where to look. Never gives the answer outright.
  function hint(c, CE, deps, qk) {
    var q = find(c, CE, deps, qk); if (!q || q.direct || q.state.done) return null;
    var st = q.state, n = st.hints, wrong = q.options.filter(function (o) { return q.correct.indexOf(o.pid) === -1 && st.elim.indexOf(o.pid) === -1 && st.tried.indexOf(o.pid) === -1; });
    st.hints += 1;
    if (n % 2 === 1 || !wrong.length) {
      var label = KIND_LABEL[q.key] || "facts";
      return { text: "Tap Fact on a country card and look at its " + label + " line. Does it match the clue?", eliminated: null, nudge: true };
    }
    var pick = wrong[hash(c.id + qk + n) % wrong.length]; st.elim.push(pick.pid);
    return { text: "One down: " + pick.label.split(", ").pop() + " is not the answer.", eliminated: pick.pid, nudge: false };
  }
  function allDone(c, CE, deps) { var qs = list(c, CE, deps).filter(function (q) { return !q.direct; }); return qs.every(function (q) { return q.state.done; }); }

  // "While you wait": an easy practice question so the desk is never dead air. { question, options:[{pid,label}], correctId }
  function bonus(c, deps, pool) {
    c.bonusN = c.bonusN || 0;
    var ids = (c.route || []).slice(0, Math.max(1, (c.progress || 0) + 1)), pid = deps.focusPlaceId && deps.place(deps.focusPlaceId) ? deps.focusPlaceId : ids[hash(c.id + ":b" + c.bonusN) % ids.length], p = deps.place(pid); if (!p) return null;
    var others = (pool || []).filter(function (x) { return x.iso2 !== p.iso2; }), countries = {}, opts = [{ id: p.id, name: p.country }];
    for (var i = 0; i < others.length && opts.length < 3; i += 1) { var o = others[(hash(c.id + ":b" + c.bonusN + ":" + i) + i * 7) % others.length]; if (!countries[o.country] && o.country !== p.country) { countries[o.country] = 1; opts.push({ id: o.id, name: o.country }); } }
    opts.sort(function (a, b) { return hash(a.id + c.bonusN) - hash(b.id + c.bonusN); });
    return { question: deps.focusPlaceId ? "Quick quiz: this run is headed for " + p.city + ". Which country is " + p.city + " in?" : "Quick quiz: which country is " + p.city + " in?", options: opts.map(function (o) { return { pid: o.id, label: o.name }; }), correctId: p.id, bonus: true };
  }
  function bonusDone(c) { c.bonusN = (c.bonusN || 0) + 1; }

  global.ClueQuiz = { list: list, answer: answer, hint: hint, allDone: allDone, bonus: bonus, bonusDone: bonusDone, isQuiz: isQuiz, question: question };
})(typeof window !== "undefined" ? window : globalThis);
