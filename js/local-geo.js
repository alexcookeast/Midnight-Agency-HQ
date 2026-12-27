/* Midnight Agency - local geography (Wave 5).
 * Keeps CITY-level geography apart from COUNTRY-level facts: a country can have an ocean coastline while one of its cities
 * (Kansas City) is hundreds of kilometres inland. data/local-geo.json is built by scripts/build-local-geo.mjs from the land
 * outline and the river lines; [coastClass, riverName] per place id:  "c" coastal (<= ~60 km from open sea), "i" inland, "s" island,
 * "p" port on a river, "l" port on a great lake.
 * Anything missing falls back to the place's own flags (island / harbor scene) and otherwise says nothing rather than guess. */
(function (global) {
  "use strict";
  var data = null, loading = null;
  function load(url) {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    loading = fetch(url || "data/local-geo.json").then(function (r) { if (!r.ok) throw new Error("local-geo " + r.status); return r.json(); })
      .then(function (j) { data = j; return j; }).catch(function () { data = { v: 1, g: {} }; return data; });
    return loading;
  }
  function set(j) { data = j; }
  // -> { coast: "coastal"|"inland"|"island"|null, river: name|null, climate: string|null, known: bool }
  function of(place) {
    var out = { coast: null, river: null, climate: null, known: false };
    if (!place) return out;
    var row = data && data.g && data.g[place.id];
    if (row) { out.coast = { c: "coastal", s: "island", p: "riverport", l: "lakeport" }[row[0]] || "inland"; out.river = row[1] || null; out.known = true; }
    else if (place.isl) { out.coast = "island"; out.known = true; }
    else if (place.sceneType === "harbor") { out.coast = "coastal"; out.known = true; }
    if (global.CityHero && place.lat != null) { try { out.climate = global.CityHero.bandName(place.lat, place.iso2); } catch (e) {} }
    return out;
  }
  // One readable sentence for the city: only what is locally true.
  function describe(place) {
    var g = of(place), bits = [];
    if (g.coast === "island") bits.push("on an island");
    else if (g.coast === "coastal") bits.push("on the coast");
    else if (g.coast === "inland") bits.push("inland, away from the sea");
    else if (g.coast === "riverport") bits.push("a port that ships sail into from the sea");
    else if (g.coast === "lakeport") bits.push("a port on a huge lake, far from the ocean");
    if (g.river) bits.push("near the " + g.river);
    return bits.length ? place.city + " is " + bits.join(" and ") + "." : "";
  }
  // Panel rows, split into the two groups the player sees: Local geography (this city) and National facts (the country).
  function rows(place, facts, extras) {
    var g = of(place), local = [], national = [];
    if (g.coast === "island") local.push(["Coast", "Island city, surrounded by sea"]);
    else if (g.coast === "coastal") local.push(["Coast", "Coastal city"]);
    else if (g.coast === "inland") local.push(["Coast", "Inland city - no ocean coast here"]);
    else if (g.coast === "riverport") local.push(["Coast", "River port - ships sail in from the sea"]);
    else if (g.coast === "lakeport") local.push(["Coast", "Lake port - big ships, but no ocean coast here"]);
    if (g.river) local.push(["Rivers", "Near the " + g.river]);
    if (g.climate) local.push(["Climate", g.climate]);
    if (place && place.city) national.push(["Country", place.country]);
    if (facts) {
      if (facts.currency) national.push(["Money", facts.currency]);
      if (facts.languages && facts.languages.length) national.push(["Languages", facts.languages.slice(0, 3).join(", ")]);
      if (facts.capital) national.push(["Capital", facts.capital]);
      if (facts.geography) national.push(["Country coast", facts.geography === "island" ? "The whole country is islands" : facts.geography === "landlocked" ? "Landlocked country - no ocean coast" : (g.coast === "inland" || g.coast === "lakeport" ? "Has ocean coasts elsewhere, but this city is inland" : "The country has an ocean coastline")]);
      if (facts.region) national.push(["Continent", facts.region]);
    }
    return { local: local, national: national };
  }
  // Wave 18: one sentence about the country's coast that stays true for THIS city (an inland target never hears "ocean coastline" as if it were by the sea).
  function coastLine(place, facts) {
    if (!facts || !facts.geography) return null; var g = of(place).coast;
    if (facts.geography === "island") return "An island nation"; if (facts.geography === "landlocked") return "Landlocked country - no ocean coast";
    return g === "inland" || g === "lakeport" ? "Has ocean coasts elsewhere, but this city is inland" : "The country has an ocean coastline";
  }
  global.LocalGeo = { coastLine: coastLine, load: load, set: set, of: of, describe: describe, rows: rows };
})(typeof window !== "undefined" ? window : globalThis);
