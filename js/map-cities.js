/* Map cities: every country's capital plus major cities (data/map-cities.json), shown by zoom level, and registered as
   "waypoint" places so any of them can be tapped, stationed at, or travelled to. Pure data helpers + loader; the map draws them. */
(function (global) {
  "use strict";
  var list = null;
  // Zoom factor k (1 = whole world, smaller = closer) -> the highest tier shown.
  // 1 = whole world, 2 = other capitals, 3 = more cities, 4 = small cities (zoomed in close).
  // Wave 38: later than before, so the home view (k about 0.32) shows the 207 biggest cities rather than 368, and the 375 small towns wait until about 120 map units across.
  function tierForZoom(k) { return k > 0.55 ? 1 : k > 0.30 ? 2 : k > 0.17 ? 3 : 4; }
  function landmassFor(c, region, subregion) {
    var iso = c;
    var ISLAND = { GB: "uk-ireland", IE: "uk-ireland", IS: "iceland", JP: "japan", AU: "australia" };
    if (ISLAND[iso]) return ISLAND[iso];
    var islands = { CU: 1, JM: 1, HT: 1, DO: 1, BS: 1, BB: 1, AG: 1, DM: 1, GD: 1, KN: 1, LC: 1, VC: 1, TT: 1, MT: 1, CY: 1, PH: 1, ID: 1, LK: 1, MV: 1, SG: 1, BN: 0, TL: 0,
      MG: 1, MU: 1, SC: 1, KM: 1, CV: 1, ST: 1, NZ: 1, FJ: 1, PG: 1, SB: 1, VU: 1, WS: 1, TO: 1, KI: 1, FM: 1, MH: 1, NR: 1, PW: 1, TV: 1 };
    if (islands[iso]) return "island-" + iso.toLowerCase();
    if (region === "Americas") return /South/.test(subregion || "") ? "south-america" : "north-america";
    if (region === "Europe") return "europe-mainland";
    if (region === "Africa") return "africa-mainland";
    if (region === "Asia") return /Western/.test(subregion || "") ? "middle-east" : /Southern/.test(subregion || "") ? "south-asia" : "asia-mainland";
    return "oceania-" + iso.toLowerCase();
  }
  // Turn raw rows into place objects the travel code understands.
  function toPlaces(rows, countries, TZ, existing) {
    var out = [];
    rows.forEach(function (r) {
      // a playable city already sits here: use that one
      if ((existing || []).some(function (p) { return Math.abs(p.lat - r.la) < 0.35 && Math.abs(p.lon - r.lo) < 0.35; })) return;
      var ci = countries[r.c] || {};
      var hub = r.t <= 2;
      out.push({
        id: r.id, city: r.n, country: ci.name || r.c, iso2: r.c, lat: r.la, lon: r.lo, region: ci.region || "Americas",
        tz: (TZ && TZ.zoneFor(r.c, r.la, r.lo)) || "UTC",
        landmass: landmassFor(r.c, ci.region, ci.subregion), isHub: hub,
        modes: hub ? ["transit", "road", "rail", "flight"] : ["transit", "road"],
        map: { x: (r.lo + 180) / 3.6, y: (90 - r.la) / 1.8 }, tier: r.t, capital: r.k === "cap", isl: !!r.i, waypoint: true,
        caseEligible: !!(global.CityTrivia && global.CityTrivia.get(r.id).length)   // map-only until it has facts
      });
    });
    return out;
  }
  function load(url) {
    if (list) return Promise.resolve(list);
    return fetch(url || "data/map-cities.json").then(function (r) { if (!r.ok) throw new Error("map-cities"); return r.json(); }).then(function (j) { list = j.cities || []; return list; });
  }
  // Two records on (nearly) the same spot are one place: keep the better one - a capital first, then the lower tier, then the first listed - so each spot gets ONE pin and ONE label.
  // The hidden twin stays a real place (travel and cases still know it); it just is not drawn on top of its neighbour. Works for every pair in the data, never for a named city.
  var MIN_SEP_DEG = 0.13;
  function rank(r) { return (r.k === "cap" ? 0 : 1) * 10 + (r.t || 2); }
  function dedupe(rows, minDeg) {
    var lim = minDeg == null ? MIN_SEP_DEG : minDeg, order = rows.map(function (r, i) { return i; }).sort(function (a, b) { return rank(rows[a]) - rank(rows[b]) || a - b; }), kept = [], out = [];
    order.forEach(function (i) {
      var r = rows[i], c = Math.cos(r.la * Math.PI / 180);
      for (var n = 0; n < kept.length; n += 1) { var k = kept[n]; if (Math.abs(k.la - r.la) < lim && Math.hypot((k.lo - r.lo) * c, k.la - r.la) < lim) return; }
      kept.push(r); out[i] = r;
    });
    return out.filter(Boolean);
  }
  // The small islands of the eastern Caribbean sit almost on top of each other, so they wait for a closer zoom. Display only: travel still uses the data's tier.
  function showTier(r) { return r.i && r.la > 10 && r.la < 18 && r.lo > -63.5 && r.lo < -59 ? 3 : r.t || 2; }
  global.MapCities = { showTier: showTier, load: load, dedupe: dedupe, MIN_SEP_DEG: MIN_SEP_DEG, rows: function () { return list || []; }, tierForZoom: tierForZoom, landmassFor: landmassFor, toPlaces: toPlaces, setRows: function (r) { list = r; } };
})(typeof window !== "undefined" ? window : globalThis);
