/* Map cities: every country's capital plus major cities (data/map-cities.json), shown by zoom level, and registered as
   "waypoint" places so any of them can be tapped, stationed at, or travelled to. Pure data helpers + loader; the map draws them. */
(function (global) {
  "use strict";
  var list = null;
  // Zoom factor k (1 = whole world, smaller = closer) -> the highest tier shown.
  // 1 = whole world, 2 = other capitals, 3 = more cities, 4 = small cities (zoomed in close).
  function tierForZoom(k) { return k > 0.62 ? 1 : k > 0.42 ? 2 : k > 0.26 ? 3 : 4; }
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
        map: { x: (r.lo + 180) / 3.6, y: (90 - r.la) / 1.8 }, tier: r.t, capital: r.k === "cap", isl: !!r.i, waypoint: true
      });
    });
    return out;
  }
  function load(url) {
    if (list) return Promise.resolve(list);
    return fetch(url || "data/map-cities.json").then(function (r) { if (!r.ok) throw new Error("map-cities"); return r.json(); }).then(function (j) { list = j.cities || []; return list; });
  }
  global.MapCities = { load: load, rows: function () { return list || []; }, tierForZoom: tierForZoom, landmassFor: landmassFor, toPlaces: toPlaces, setRows: function (r) { list = r; } };
})(typeof window !== "undefined" ? window : globalThis);
