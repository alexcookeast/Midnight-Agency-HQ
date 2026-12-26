(function (global) {
  "use strict";

  var HOUR_MS = 60 * 60 * 1000;

  // Numeric rank levels come from js/ma-config.js (single source of truth).
  // Fallback matches it so standalone test pages that skip that script keep working.
  var RL = (global.MidnightAgencyConfig && global.MidnightAgencyConfig.RANK_LEVELS) ||
    { RECRUIT: 1, ROOKIE: 2, JUNIOR_ANALYST: 3, OPERATIVE: 4, SPECIALIST: 5, AGENT: 6, SPYMASTER: 7 };

  var TRAVEL_MODES = {
    transit: {
      id: "transit",
      label: "Local Bus / Ferry",
      minRank: RL.RECRUIT,
      speedKmh: 45,
      costPerHour: 15,
      requiresHub: false,
      summary: "Local buses and coastal/harbor ferries. Cheap and easy nearby, slow over big distances."
    },
    road: {
      id: "road",
      label: "Car / Road Trip",
      minRank: RL.RECRUIT,
      speedKmh: 75,
      costPerHour: 25,
      requiresHub: false,
      summary: "Flexible on connected land and great for reaching stations or hubs—never crosses oceans."
    },
    ferry: {
      id: "ferry",
      label: "Ferry",
      minRank: RL.RECRUIT,
      speedKmh: 35,
      costPerHour: 20,
      requiresHub: false,
      summary: "Harbor and strait ferries between port cities. Slow and scenic."
    },
    rail: {
      id: "rail",
      label: "Passenger Train",
      minRank: RL.RECRUIT,
      speedKmh: 115,
      costPerHour: 30,
      requiresHub: false,
      summary: "Steady train lines between connected stations on land."
    },
    flight: {
      id: "flight",
      label: "Commercial Flight",
      minRank: RL.JUNIOR_ANALYST,
      speedKmh: 640,
      costPerHour: 95,
      requiresHub: true,
      summary: "Fast across oceans and continents, flying between major airport hubs."
    },
    charter: {
      id: "charter",
      label: "Charter / Covert Hop",
      minRank: RL.SPECIALIST,
      speedKmh: 500,
      costPerHour: 175,
      requiresHub: false,
      summary: "High-rank splurge: faster, more direct hops when time is tight."
    }
  };

  var PLACES = [
    {
      id: "winnipeg",
      lat: 49.9,
      lon: -97.14,
      tz: "America/Winnipeg",
      city: "Winnipeg",
      country: "Canada",
      iso2: "CA",
      region: "Americas",
      landmass: "north-america",
      isHub: true,
      modes: ["transit", "road", "rail", "flight", "charter"],
      map: { x: 20, y: 31 },
      note: "Prairie rail and road junction with big skies and busy train yards."
    },
    {
      id: "thunder-bay",
      lat: 48.38,
      lon: -89.25,
      tz: "America/Toronto",
      city: "Thunder Bay",
      country: "Canada",
      iso2: "CA",
      region: "Americas",
      landmass: "north-america",
      isHub: false,
      modes: ["transit", "road", "rail", "charter"],
      map: { x: 23, y: 31 },
      note: "Lake Superior port and rail stop—great for overland trips or charter splurges."
    },
    {
      id: "toronto",
      lat: 43.65,
      lon: -79.38,
      tz: "America/Toronto",
      city: "Toronto",
      country: "Canada",
      iso2: "CA",
      region: "Americas",
      landmass: "north-america",
      isHub: true,
      modes: ["transit", "road", "rail", "flight", "charter"],
      map: { x: 26, y: 34 },
      note: "Major Canadian rail and flight hub linking North America with overseas routes."
    },
    {
      id: "new-york",
      lat: 40.71,
      lon: -74.01,
      tz: "America/New_York",
      city: "New York",
      country: "United States",
      iso2: "US",
      region: "Americas",
      landmass: "north-america",
      isHub: true,
      modes: ["transit", "road", "rail", "flight", "charter"],
      map: { x: 28, y: 36 },
      note: "Bustling coastal hub with heavy rail, harbor ferries, and international flights."
    },
    {
      id: "mexico-city",
      lat: 19.43,
      lon: -99.13,
      tz: "America/Mexico_City",
      city: "Mexico City",
      country: "Mexico",
      iso2: "MX",
      region: "Americas",
      landmass: "north-america",
      isHub: true,
      modes: ["transit", "road", "rail", "flight", "charter"],
      map: { x: 21, y: 47 },
      note: "High-altitude capital and major Americas transit hub."
    },
    {
      id: "santiago",
      lat: -33.45,
      lon: -70.67,
      tz: "America/Santiago",
      city: "Santiago",
      country: "Chile",
      iso2: "CL",
      region: "Americas",
      landmass: "south-america",
      isHub: true,
      modes: ["transit", "road", "rail", "flight", "charter"],
      map: { x: 29, y: 74 },
      note: "Nestled near the Andes in South America—requires flights or charters to cross from North America."
    },
    {
      id: "reykjavik",
      lat: 64.15,
      lon: -21.94,
      tz: "Atlantic/Reykjavik",
      city: "Reykjavik",
      country: "Iceland",
      iso2: "IS",
      region: "Europe",
      landmass: "iceland",
      isHub: true,
      modes: ["transit", "road", "flight", "charter"],
      map: { x: 44, y: 22 },
      note: "North Atlantic island city—no outside roads or trains, so air routes are essential."
    },
    {
      id: "dublin",
      lat: 53.35,
      lon: -6.26,
      tz: "Europe/Dublin",
      city: "Dublin",
      country: "Ireland",
      iso2: "IE",
      region: "Europe",
      landmass: "uk-ireland",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 48, y: 29 },
      note: "Harbor and rail city on the Irish coast with ferry and flight links."
    },
    {
      id: "london",
      lat: 51.51,
      lon: -0.13,
      tz: "Europe/London",
      city: "London",
      country: "United Kingdom",
      iso2: "GB",
      region: "Europe",
      landmass: "uk-ireland",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 50, y: 30 },
      note: "Major European hub with rail, ferry crossings, and worldwide flights."
    },
    {
      id: "oslo",
      lat: 59.91,
      lon: 10.75,
      tz: "Europe/Oslo",
      city: "Oslo",
      country: "Norway",
      iso2: "NO",
      region: "Europe",
      landmass: "europe-mainland",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 53, y: 24 },
      note: "Fjord-side Scandinavian hub with rail, ferry, and flight connections."
    },
    {
      id: "gothenburg",
      lat: 57.71,
      lon: 11.97,
      tz: "Europe/Stockholm",
      city: "Gothenburg",
      country: "Sweden",
      iso2: "SE",
      region: "Europe",
      landmass: "europe-mainland",
      isHub: false,
      modes: ["transit", "road", "rail", "ferry", "charter"],
      map: { x: 54, y: 26 },
      note: "West-coast Swedish port and rail stop—easy by train or car from Oslo, or fly via a major hub."
    },
    {
      id: "warsaw",
      lat: 52.23,
      lon: 21.01,
      tz: "Europe/Warsaw",
      city: "Warsaw",
      country: "Poland",
      iso2: "PL",
      region: "Europe",
      landmass: "europe-mainland",
      isHub: true,
      modes: ["transit", "road", "rail", "flight", "charter"],
      map: { x: 56, y: 30 },
      note: "Central European rail and flight crossroads."
    },
    {
      id: "dakar",
      lat: 14.72,
      lon: -17.47,
      tz: "Africa/Dakar",
      city: "Dakar",
      country: "Senegal",
      iso2: "SN",
      region: "Africa",
      landmass: "africa-mainland",
      isHub: true,
      modes: ["transit", "road", "ferry", "flight", "charter"],
      map: { x: 44, y: 51 },
      note: "Westernmost coastal city on mainland Africa with port and flight links."
    },
    {
      id: "lagos",
      lat: 6.52,
      lon: 3.38,
      tz: "Africa/Lagos",
      city: "Lagos",
      country: "Nigeria",
      iso2: "NG",
      region: "Africa",
      landmass: "africa-mainland",
      isHub: true,
      modes: ["transit", "road", "ferry", "flight", "charter"],
      map: { x: 51, y: 54 },
      note: "Busy West African port and air hub with lively docks and markets."
    },
    {
      id: "osaka",
      lat: 34.69,
      lon: 135.5,
      tz: "Asia/Tokyo",
      city: "Osaka",
      country: "Japan",
      iso2: "JP",
      region: "Asia",
      landmass: "japan",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 83, y: 40 },
      note: "Japanese bay city famous for fast trains, canals, and busy hubs—separated by sea from the mainland."
    },
    {
      id: "tokyo",
      lat: 35.68,
      lon: 139.69,
      tz: "Asia/Tokyo",
      city: "Tokyo",
      country: "Japan",
      iso2: "JP",
      region: "Asia",
      landmass: "japan",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 85, y: 39 },
      note: "Giant bay city where sleek trains, neon signs and tiny quiet shrines all share the same blocks."
    },
    {
      id: "mumbai",
      lat: 19.08,
      lon: 72.88,
      tz: "Asia/Kolkata",
      city: "Mumbai",
      country: "India",
      iso2: "IN",
      region: "Asia",
      landmass: "south-asia",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 68, y: 47 },
      note: "Busy Arabian Sea port with commuter trains, harbor ferries and markets that never really close."
    },
    {
      id: "beirut",
      lat: 33.89,
      lon: 35.5,
      tz: "Asia/Beirut",
      city: "Beirut",
      country: "Lebanon",
      iso2: "LB",
      region: "Asia",
      subregion: "Mediterranean",
      landmass: "middle-east",
      isHub: true,
      modes: ["transit", "road", "ferry", "flight", "charter"],
      map: { x: 59, y: 40 },
      note: "Mediterranean harbor city backed by mountains, with old seaside promenades and late-night cafes."
    },
    {
      id: "buenos-aires",
      lat: -34.6,
      lon: -58.38,
      tz: "America/Argentina/Buenos_Aires",
      city: "Buenos Aires",
      country: "Argentina",
      iso2: "AR",
      region: "Americas",
      landmass: "south-america",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 32, y: 75 },
      note: "Wide-avenue port city on a huge muddy river, famous for tango, trains and big bookshops."
    },
    {
      id: "duluth",
      lat: 46.79,
      lon: -92.1,
      tz: "America/Chicago",
      city: "Duluth",
      country: "United States",
      iso2: "US",
      region: "Americas",
      landmass: "north-america",
      isHub: false,
      modes: ["transit", "road", "rail", "charter"],
      map: { x: 22, y: 33 },
      note: "Hilly lake-harbor town on Lake Superior where giant ore ships slide under a lift bridge."
    },
    {
      id: "anchorage",
      lat: 61.22,
      lon: -149.9,
      tz: "America/Anchorage",
      city: "Anchorage",
      country: "United States",
      iso2: "US",
      region: "Americas",
      landmass: "north-america",
      isHub: true,
      modes: ["transit", "road", "flight", "charter"],
      map: { x: 12, y: 21 },
      note: "Far-north city ringed by snowy peaks, where bush planes are as common as pickup trucks."
    },
    {
      id: "cape-town",
      lat: -33.92,
      lon: 18.42,
      tz: "Africa/Johannesburg",
      city: "Cape Town",
      country: "South Africa",
      iso2: "ZA",
      region: "Africa",
      landmass: "africa-mainland",
      isHub: true,
      modes: ["transit", "road", "rail", "flight", "charter"],
      map: { x: 55, y: 69 },
      note: "Harbour city under flat-topped Table Mountain."
    },
    {
      id: "nairobi",
      lat: -1.29,
      lon: 36.82,
      tz: "Africa/Nairobi",
      city: "Nairobi",
      country: "Kenya",
      iso2: "KE",
      region: "Africa",
      landmass: "africa-mainland",
      isHub: true,
      modes: ["transit", "road", "rail", "flight", "charter"],
      map: { x: 60, y: 51 },
      note: "Highland capital with a wildlife park on its doorstep."
    },
    {
      id: "marrakesh",
      lat: 31.63,
      lon: -7.99,
      tz: "Africa/Casablanca",
      city: "Marrakesh",
      country: "Morocco",
      iso2: "MA",
      region: "Africa",
      landmass: "africa-mainland",
      isHub: true,
      modes: ["transit", "road", "rail", "flight", "charter"],
      map: { x: 48, y: 32 },
      note: "Red-walled city near the Atlas Mountains."
    },
    {
      id: "sydney",
      lat: -33.87,
      lon: 151.21,
      tz: "Australia/Sydney",
      city: "Sydney",
      country: "Australia",
      iso2: "AU",
      region: "Oceania",
      landmass: "australia",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 92, y: 69 },
      note: "Sunny harbour city with ferries and beaches."
    },
    {
      id: "auckland",
      lat: -36.85,
      lon: 174.76,
      tz: "Pacific/Auckland",
      city: "Auckland",
      country: "New Zealand",
      iso2: "NZ",
      region: "Oceania",
      landmass: "island-nz",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 99, y: 70 },
      note: "Sailing city built among volcanoes."
    },
    {
      id: "wellington",
      lat: -41.29,
      lon: 174.78,
      tz: "Pacific/Auckland",
      city: "Wellington",
      country: "New Zealand",
      iso2: "NZ",
      region: "Oceania",
      landmass: "island-nz",
      isHub: true,
      modes: ["transit", "road", "rail", "ferry", "flight", "charter"],
      map: { x: 99, y: 73 },
      note: "Windy capital between green hills and a harbour."
    }
  ];
  PLACES.forEach(function (p) { p.caseEligible = true; });   // every one of these has clues and facts


  function stripDiacritics(str) {
    var s = String(str);
    return s.normalize ? s.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : s;
  }

  // Canonical place id: lowercase ascii kebab-case city slug ("Buenos Aires" -> "buenos-aires").
  function slugifyPlace(str) {
    return stripDiacritics(str).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  // Extra "waypoint" cities (every capital + major cities on the map). Agents can be sent or stationed here, but they are
  // never picked as case scenes or route stops: PLACES stays the only list the case generator draws from.
  var EXTRA = {};
  function registerExtraPlaces(list) {
    (list || []).forEach(function (p) { if (p && p.id && !PLACES.some(function (q) { return q.id === p.id; })) EXTRA[p.id] = p; });
    return Object.keys(EXTRA).length;
  }
  function extraPlaces() { return Object.keys(EXTRA).map(function (k) { return EXTRA[k]; }); }

  function findPlace(query) {
    if (!query) return null;
    if (typeof query === "object") {
      query = query.placeId || query.id || query.city;
      if (!query) return null;
    }
    var q = String(query).trim().toLowerCase();
    var slug = slugifyPlace(q);
    return PLACES.find(function (p) {
      return p.id === q || p.id === slug || p.city.toLowerCase() === q || slugifyPlace(p.city) === slug;
    }) || EXTRA[q] || null;
  }

  // Country-level join (data/countries/<iso2 lowercase>.json, factbook-index.json, dashboard `code`).
  function placesByIso2(iso2) {
    var code = String(iso2 || "").toUpperCase();
    return PLACES.filter(function (p) { return p.iso2 === code; });
  }

  function countryFileUrl(placeOrIso2) {
    var code = typeof placeOrIso2 === "object" && placeOrIso2
      ? placeOrIso2.iso2
      : placeOrIso2;
    return code ? "data/countries/" + String(code).toLowerCase() + ".json" : null;
  }

  function pickPlace(opts, rng) {
    var random = typeof rng === "function" ? rng : Math.random;
    var options = opts || {};
    var pool = PLACES.slice();
    if (options.allow) pool = pool.filter(options.allow);   // a hard limit: none of the fallbacks below can widen it

    if (options.region) {
      var byRegion = pool.filter(function (p) { return p.region === options.region; });
      if (byRegion.length) pool = byRegion;
    }
    if (options.landmasses && options.landmasses.length) {
      var byLands = pool.filter(function (p) { return options.landmasses.indexOf(p.landmass) !== -1; });
      if (byLands.length) pool = byLands;
    }
    if (options.landmass) {
      var byLand = pool.filter(function (p) { return p.landmass === options.landmass; });
      if (byLand.length) pool = byLand;
    }
    if (options.excludeIds && Array.isArray(options.excludeIds)) {
      var filtered = pool.filter(function (p) { return options.excludeIds.indexOf(p.id) === -1; });
      if (filtered.length) pool = filtered;
    }

    return pool[Math.floor(random() * pool.length)] || (options.allow ? null : PLACES[0]);
  }

  function formatDurationMs(ms) {
    var safeMs = Math.max(0, Number(ms) || 0);
    var totalMinutes = Math.round(safeMs / (60 * 1000));
    if (totalMinutes <= 0) return "0m";
    var days = Math.floor(totalMinutes / (24 * 60));
    var remAfterDays = totalMinutes % (24 * 60);
    var hours = Math.floor(remAfterDays / 60);
    var mins = remAfterDays % 60;

    var parts = [];
    if (days > 0) parts.push(days + "d");
    if (hours > 0) parts.push(hours + "h");
    if (mins > 0 && days === 0) parts.push(mins + "m");
    return parts.join(" ") || "0m";
  }

  function estimateHours(fromPlace, toPlace, modeId) {
    var mode = TRAVEL_MODES[modeId] || TRAVEL_MODES.road;
    var dx = (toPlace.map.x - fromPlace.map.x) * 1.35;
    var dy = (toPlace.map.y - fromPlace.map.y) * 1.45;
    var units = Math.sqrt(dx * dx + dy * dy);
    var scale = modeId === "flight" ? 0.14 : modeId === "charter" ? 0.16 : 0.36;
    var boardingHours = modeId === "flight" ? 2 : modeId === "charter" ? 1 : 0.5;
    var raw = units * scale + boardingHours;
    return Math.max(1, Math.round(raw * 2) / 2);
  }

  function makeLeg(fromPlace, toPlace, modeId, rank) {
    var mode = TRAVEL_MODES[modeId];
    var hours = estimateHours(fromPlace, toPlace, modeId);
    var cost = Math.round((hours * mode.costPerHour) / 5) * 5;
    return {
      fromId: fromPlace.id,
      toId: toPlace.id,
      fromCity: fromPlace.city,
      toCity: toPlace.city,
      modeId: mode.id,
      modeLabel: mode.label,
      hours: hours,
      durationMs: Math.round(hours * HOUR_MS),
      cost: cost,
      unlocked: rank >= mode.minRank,
      requiredRank: mode.minRank
    };
  }

  // ---- route geometry (Wave 5) ----
  var MAX_HOP_KM = 4500, MIN_FLIGHT_KM = 600;
  function geoKm(a, b) {
    if (!a || !b || a.lat == null || b.lat == null) return 0;
    var R = Math.PI / 180, dLat = (b.lat - a.lat) * R, dLon = (b.lon - a.lon) * R;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * R) * Math.cos(b.lat * R) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function flightHubs() {
    return PLACES.concat(extraPlaces()).filter(function (p) { return p.isHub && p.modes && p.modes.indexOf("flight") !== -1 && p.lat != null; });
  }

  function planRoute(fromQuery, toQuery, options) {
    var opts = options || {};
    // opts.rank may be a numeric level (1-3) or a rank name ("Operative"); names go through the
    // shared helper so a string can never silently fall back to Rookie.
    var MAC = global.MidnightAgencyConfig;
    var rank = typeof opts.rank === "string" && MAC && MAC.rankLevel
      ? MAC.rankLevel(opts.rank)
      : (Number(opts.rank) || RL.RECRUIT);
    var fromPlace = findPlace(fromQuery);
    var toPlace = findPlace(toQuery);

    if (!fromPlace || !toPlace) {
      return { error: "Unknown city", routes: [] };
    }

    if (fromPlace.id === toPlace.id) {
      return {
        from: fromPlace,
        to: toPlace,
        routes: [{
          id: "local",
          label: "Already Here",
          legs: [],
          totalHours: 0,
          totalDurationMs: 0,
          totalCost: 0,
          unlocked: true,
          requiresHubTransfer: false
        }]
      };
    }

    var sameLandmass = fromPlace.landmass === toPlace.landmass;
    var routes = [];

    if (sameLandmass) {
      ["rail", "road", "transit", "ferry"].forEach(function (modeId) {
        if (fromPlace.modes.indexOf(modeId) !== -1 && toPlace.modes.indexOf(modeId) !== -1) {
          var leg = makeLeg(fromPlace, toPlace, modeId, rank);
          routes.push({
            id: "direct-" + modeId,
            label: leg.modeLabel + " (Direct)",
            legs: [leg],
            totalHours: leg.hours,
            totalDurationMs: leg.durationMs,
            totalCost: leg.cost,
            unlocked: leg.unlocked,
            requiresHubTransfer: false
          });
        }
      });
    }

    // Flight planning (Wave 5): never detour. A direct flight is offered whenever the great-circle distance is a
    // realistic single hop (MIN_FLIGHT_KM..MAX_HOP_KM) and one end is a hub. Otherwise the departure/arrival hubs are the
    // pair that minimises dist(from,depHub) + dist(depHub,arrHub) + dist(arrHub,to) - so a hub is only used when it is
    // genuinely on the way (strict forward progress), instead of "the first hub on the landmass".
    var directKm = geoKm(fromPlace, toPlace);
    var hubs = flightHubs(), depHub = null, arrHub = null;
    var canFly = function (p) { return p.isHub && p.modes.indexOf("flight") !== -1; };
    if (directKm >= MIN_FLIGHT_KM && directKm <= MAX_HOP_KM && (canFly(fromPlace) || canFly(toPlace))) {
      var dl = makeLeg(fromPlace, toPlace, "flight", rank);
      routes.push({ id: "flight-direct", label: "Commercial Flight (Direct)", legs: [dl], totalHours: dl.hours, totalDurationMs: dl.durationMs,
        totalCost: dl.cost, unlocked: dl.unlocked, requiresHubTransfer: false });
    } else {
      var bestTotal = Infinity;
      var deps = (fromPlace.isHub && fromPlace.modes.indexOf("flight") !== -1) ? [fromPlace] : hubs;
      var arrs = (toPlace.isHub && toPlace.modes.indexOf("flight") !== -1) ? [toPlace] : hubs;
      deps.forEach(function (d) {
        var dFrom = geoKm(fromPlace, d);
        if (dFrom > directKm) return;                                   // the departure hub must not be farther away than the destination
        arrs.forEach(function (a2) {
          if (a2.id === d.id) return;
          var dHub = geoKm(d, a2); if (dHub > MAX_HOP_KM) return;
          var total = dFrom + dHub + geoKm(a2, toPlace);
          if (total < bestTotal) { bestTotal = total; depHub = d; arrHub = a2; }
        });
      });
    }

    if (depHub && arrHub && depHub.id !== arrHub.id) {
      var legs = [];
      if (fromPlace.id !== depHub.id) {
        var preMode = (fromPlace.modes.indexOf("rail") !== -1 && depHub.modes.indexOf("rail") !== -1)
          ? "rail"
          : "road";
        legs.push(makeLeg(fromPlace, depHub, preMode, rank));
      }
      legs.push(makeLeg(depHub, arrHub, "flight", rank));
      if (arrHub.id !== toPlace.id) {
        var postMode = (arrHub.modes.indexOf("rail") !== -1 && toPlace.modes.indexOf("rail") !== -1)
          ? "rail"
          : "road";
        legs.push(makeLeg(arrHub, toPlace, postMode, rank));
      }

      var totalHours = legs.reduce(function (sum, l) { return sum + l.hours; }, 0);
      routes.push({
        id: "flight-" + depHub.id + "-" + arrHub.id,
        label: legs.length > 1
          ? "Flight (" + depHub.city + " -> " + arrHub.city + ", " + legs.length + " legs)"
          : "Commercial Flight (Direct Hub)",
        legs: legs,
        totalHours: totalHours,
        totalDurationMs: Math.round(totalHours * HOUR_MS),
        totalCost: legs.reduce(function (sum, l) { return sum + l.cost; }, 0),
        unlocked: legs.every(function (l) { return l.unlocked; }),
        requiresHubTransfer: legs.length > 1
      });
    }

    if (fromPlace.modes.indexOf("charter") !== -1 && toPlace.modes.indexOf("charter") !== -1) {
      var charterLeg = makeLeg(fromPlace, toPlace, "charter", rank);
      routes.push({
        id: "charter-direct",
        label: "Charter Hop (Direct Splurge)",
        legs: [charterLeg],
        totalHours: charterLeg.hours,
        totalDurationMs: charterLeg.durationMs,
        totalCost: charterLeg.cost,
        unlocked: charterLeg.unlocked,
        requiresHubTransfer: false
      });
    }

    routes.sort(function (a, b) {
      if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1;
      return a.totalHours - b.totalHours;
    });

    return {
      from: fromPlace,
      to: toPlace,
      routes: routes
    };
  }

  global.WorldFactbook = {
    HOUR_MS: HOUR_MS,
    TRAVEL_MODES: TRAVEL_MODES,
    PLACES: PLACES,
    findPlace: findPlace,
    registerExtraPlaces: registerExtraPlaces,
    extraPlaces: extraPlaces,
    slugifyPlace: slugifyPlace,
    placesByIso2: placesByIso2,
    countryFileUrl: countryFileUrl,
    pickPlace: pickPlace,
    formatDurationMs: formatDurationMs,
    planRoute: planRoute,
    geoKm: geoKm,
    MAX_HOP_KM: MAX_HOP_KM
  };
})(typeof window !== "undefined" ? window : globalThis);