/* Sofia's clue walkthrough for the destination picker. Pure logic (no DOM): which lines she says, in what order, and which
 * wrong choices are look-alikes that nobody can travel to. Lines are keys in the Script Editor (js/dialogue-data.js).
 *   torn-code ticket: 1 name the look-alikes -> 2 check one clue in the Factbook -> 3 pick a city
 *   flag ticket:      one line, only when she taps Ask Sofia
 * deps: { place(id), facts(place) -> country facts, line(key, vars) }.  Progress is kept on the case (c.coach). */
(function (global) {
  "use strict";
  var SORT_KEYS = ["currency", "language", "geography", "drive"];
  var LINE = { currency: "coachMoney", language: "coachLanguage", geography: "coachCoast", drive: "coachDrive" };

  function codePart(stop) { return stop && (stop.parts || []).filter(function (p) { return p.key === "code"; })[0]; }
  function list(names) { return names.length < 3 ? names.join(" or ") : names.slice(0, -1).join(", ") + " or " + names[names.length - 1]; }
  function candidates(stop, deps) {
    return stop.candidateIds.map(function (id) { var p = deps.place(id); return { id: id, place: p, facts: p && deps.facts(p) }; }).filter(function (x) { return x.place && x.facts; });
  }
  // countries among the choices whose code starts the same way, in alphabetical order so the order gives nothing away
  function lookalikes(stop, deps) {
    var code = codePart(stop); if (!code) return [];
    var seen = {};
    candidates(stop, deps).forEach(function (x) { if (String(x.facts.iso3 || "").indexOf(code.value) === 0) seen[x.place.country] = 1; });
    return Object.keys(seen).sort();
  }
  // the clue worth checking: one that tells a look-alike apart from the others, else the first
  function checkPart(stop, deps) {
    var code = codePart(stop), sorts = (stop.parts || []).filter(function (p) { return SORT_KEYS.indexOf(p.key) >= 0; });
    var twins = candidates(stop, deps).filter(function (x) { return code && String(x.facts.iso3 || "").indexOf(code.value) === 0; });
    return sorts.filter(function (p) { var seen = {}; twins.forEach(function (x) { seen[global.CaseEngine.clueValue(p.key, x.facts)] = 1; }); return Object.keys(seen).length > 1; })[0] || sorts[0] || null;
  }
  function shown(part) {
    if (part.key === "geography") return part.value === "island" ? "island" : part.value === "landlocked" ? "no sea" : "sea coast";
    return part.value;
  }

  // steps for this stop: [{ text, factbook }]. names: { currency code -> money name }
  function steps(stop, deps, opts) {
    var o = opts || {}, code = codePart(stop);
    if (!code) return (stop.parts || []).some(function (p) { return p.key === "flag"; }) ? [{ text: deps.line("coachFlag") }] : [];
    var pair = lookalikes(stop, deps), part = checkPart(stop, deps), out = [];
    out.push({ text: pair.length > 1 ? deps.line("coachPair", { code: code.value, countries: list(pair) }) : deps.line("coachTorn", { code: code.value }) });
    if (part) out.push({ text: deps.line(LINE[part.key], { value: part.key === "currency" ? (o.money || part.value) : shown(part) }), factbook: true, key: part.key });
    out.push({ text: deps.line("coachPick") });
    return out;
  }
  function index(c, leadIdx, count) {
    var s = c.coach && c.coach.lead === leadIdx ? c.coach.step : 0;
    return Math.max(0, Math.min(count - 1, s));
  }
  function go(c, leadIdx, step) { c.coach = { lead: leadIdx, step: Math.max(0, step) }; return c.coach; }

  // A trail is cold when its ring ran out, or she arrived after it had.
  function isCold(c) {
    return !!(c && (c.coldFinal || (c.coldPaid && c.coldPaid[c.progress]) || (c.pins || []).some(function (p) { return p.state === "cold"; })));
  }

  // A look-alike capital on the board that is not one of the agency's case cities: shown, never travelled to.
  function isDistractor(c, placeId) {
    var stop = c && c.lead != null && c.stops ? c.stops[c.lead] : null, WF = global.WorldFactbook;
    if (!codePart(stop) || !stop.delivered || placeId === stop.placeId || stop.candidateIds.indexOf(placeId) < 0) return false;
    return !WF.PLACES.some(function (p) { return p.id === placeId; });
  }

  var api = { steps: steps, index: index, go: go, lookalikes: lookalikes, checkPart: checkPart, isCold: isCold, isDistractor: isDistractor };
  global.SofiaWalkthrough = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
