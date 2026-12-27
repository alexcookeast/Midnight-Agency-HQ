/* Wave 55: which parts of the world a case may use, by rank. The one place to edit the unlock table.
 * Only case selection is gated: she can still look at and travel to any city on the map. */
(function (global) {
  "use strict";
  // rank level (1 Recruit ... 7 Spymaster, see ma-config.js) -> regions that open at that level. Regions are never lost by moving up.
  var TABLE = [
    { level: 1, regions: ["Americas"] },   // Recruit
    { level: 2, regions: ["Europe"] },     // Rookie (1 solved case)
    { level: 3, regions: ["Asia"] },       // Junior Analyst (3)
    { level: 4, regions: ["Africa"] },     // Operative (5)
    { level: 5, regions: ["Oceania"] }     // Specialist (8)
  ];
  var ALL = TABLE.reduce(function (a, t) { return a.concat(t.regions); }, []);
  function known(list) { return ALL.filter(function (r) { return (list || []).indexOf(r) >= 0; }); }
  function forLevel(level) { return known(TABLE.filter(function (t) { return t.level <= (Number(level) || 1); }).reduce(function (a, t) { return a.concat(t.regions); }, [])); }
  // GM / dev preview: "all", a region, or a comma list. "" means follow the rank.
  function parsePreview(value) {
    var v = String(value == null ? "" : value).trim().toLowerCase(); if (!v) return null;
    if (v === "all") return ALL.slice();
    var picked = ALL.filter(function (r) { return v.split(",").indexOf(r.toLowerCase()) >= 0; });
    return picked.length ? picked : null;
  }
  // A city can be in a case only when there are clues or facts for it. Map-only cities stay false until written.
  function caseEligible(place) {
    if (!place) return false;
    if (place.caseEligible != null) return !!place.caseEligible;
    return !!(global.CityTrivia && global.CityTrivia.get(place.id).length);
  }
  function allows(place, regions) { return caseEligible(place) && (regions || []).indexOf(place.region) >= 0; }
  // Wave 58: fewer than MIN_POOL written cities can't fill a route and its picture choices (a GM preview of one small
  // region), so earlier regions in the table are added until there are enough. Real ranks never need it.
  var MIN_POOL = 6;
  function topUp(regions, places) {
    var out = known(regions);
    function size() { return (places || []).filter(function (p) { return allows(p, out); }).length; }
    for (var i = 0; i < ALL.length && size() < MIN_POOL; i++) if (out.indexOf(ALL[i]) < 0) out.push(ALL[i]);
    return known(out);
  }
  var api = { MIN_POOL: MIN_POOL, topUp: topUp, TABLE: TABLE, ALL: ALL, known: known, forLevel: forLevel, parsePreview: parsePreview, caseEligible: caseEligible, allows: allows };
  global.RegionUnlocks = api; if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
