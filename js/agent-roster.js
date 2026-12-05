/*
 * Midnight Agency - Agent roster (Wave 2).
 *
 * Eight handcrafted field agents, two per continent that exists in WorldFactbook.PLACES
 * (Americas, Europe, Africa, Asia). Each new run deals a random 3-agent starter crew on three
 * DIFFERENT continents; the rest unlock with HQ rank or solved cases.
 *
 * Pure data + helpers: no DOM, no storage. State shape (one entry per unlocked agent):
 *   { id, stationPlaceId, level, xp, rapport, status, assignment }
 *   status: "idle" | "traveling" | "onScene"
 *   assignment (while traveling / onScene): { caseId, fromPlaceId, toPlaceId, departureTime, arrivalTime, arrived }
 *
 * Plain <script src>; exposes window.AgentRoster.
 */
(function (global) {
  "use strict";

  var MIN_MS = 60 * 1000;

  // focus ids match the on-scene direction choices in CaseEngine
  var FOCUS = {
    transit: { id: "transit", label: "Transit & Ports", hint: "Tickets, stations, harbours: where did they go next?" },
    locals: { id: "locals", label: "Locals & Shops", hint: "Ask around: what did the suspect look like?" },
    records: { id: "records", label: "Scene & Records", hint: "Check logs and the scene for both kinds of clue." }
  };

  var AGENTS = [
    { id: "mika", name: "Mika Tanaka", gender: "f", badge: "🦊", homeRegion: "Asia", specialty: "transit", unlock: { start: true },
      quirk: "Keeps every train ticket she has ever bought in a tin.", voice: { pitch: 1.2, rate: 1.05, gender: "f" } },
    { id: "priya", name: "Priya Nair", gender: "f", badge: "🦉", homeRegion: "Asia", specialty: "records", unlock: { rank: 2 },
      quirk: "Reads the small print on everything, even cereal boxes.", voice: { pitch: 1.15, rate: 0.97, gender: "f" } },
    { id: "amara", name: "Amara Diallo", gender: "f", badge: "🦁", homeRegion: "Africa", specialty: "locals", unlock: { start: true },
      quirk: "Can make friends with a market stall in under a minute.", voice: { pitch: 1.1, rate: 1.0, gender: "f" } },
    { id: "kofi", name: "Kofi Mensah", gender: "m", badge: "🐢", homeRegion: "Africa", specialty: "transit", unlock: { rank: 3 },
      quirk: "Always knows which bus is running late.", voice: { pitch: 0.85, rate: 0.95, gender: "m" } },
    { id: "luca", name: "Luca Ferrari", gender: "m", badge: "🐺", homeRegion: "Europe", specialty: "records", unlock: { start: true },
      quirk: "Sketches every suspect in the margin of his notebook.", voice: { pitch: 0.9, rate: 1.0, gender: "m" } },
    { id: "elsa", name: "Elsa Lindqvist", gender: "f", badge: "❄️", homeRegion: "Europe", specialty: "locals", unlock: { rank: 4 },
      quirk: "Never takes off her bright red scarf.", voice: { pitch: 1.18, rate: 0.93, gender: "f" } },
    { id: "sofia", name: "Sofia Reyes", gender: "f", badge: "🦋", homeRegion: "Americas", specialty: "locals", unlock: { start: true },
      quirk: "Hums a different song in every city.", voice: { pitch: 1.22, rate: 1.05, gender: "f" } },
    { id: "diego", name: "Diego Castillo", gender: "m", badge: "🦅", homeRegion: "Americas", specialty: "transit", unlock: { solved: 8 },
      quirk: "Packs one tiny umbrella for every kind of weather.", voice: { pitch: 0.82, rate: 1.0, gender: "m" } }
  ];

  var XP_FOR_LEVEL = [0, 0, 6, 15]; // index = level; level 2 at 6 xp, level 3 at 15 xp
  var MAX_LEVEL = 3;
  var RAPPORT_MIN = 1;
  var RAPPORT_MAX = 5;

  function byId(id) {
    for (var i = 0; i < AGENTS.length; i += 1) if (AGENTS[i].id === id) return AGENTS[i];
    return null;
  }

  function shuffle(list, rng) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rng() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function newAgentState(def, stationPlaceId) {
    return { id: def.id, stationPlaceId: stationPlaceId, level: 1, xp: 0, rapport: 3, status: "idle", assignment: null };
  }

  // Deal a random starter crew: `count` agents from DIFFERENT continents, each stationed in a
  // random city of their home continent. places = WorldFactbook.PLACES.
  // opts.landmasses (optional): a regional start. The crew is then `count` start agents (home-region agent first),
  // ALL stationed in that region's cities, instead of one per continent.
  function dealStarterCrew(places, rng, count, opts) {
    var random = typeof rng === "function" ? rng : Math.random;
    var want = count || 3;
    var lands = opts && opts.landmasses;
    var crew = {};
    if (lands && lands.length) {
      var local = places.filter(function (p) { return lands.indexOf(p.landmass) !== -1; });
      if (local.length) {
        var homeRegion = local[0].region;
        var starters = AGENTS.filter(function (a) { return a.unlock.start; });
        var ordered = starters.filter(function (a) { return a.homeRegion === homeRegion; }).concat(shuffle(starters.filter(function (a) { return a.homeRegion !== homeRegion; }), random));
        var used = {};
        ordered.slice(0, want).forEach(function (def) {
          var spots = local.filter(function (p) { return !used[p.id]; });
          var station = (spots.length ? spots : local)[Math.floor(random() * (spots.length ? spots : local).length)];
          used[station.id] = true;
          crew[def.id] = newAgentState(def, station.id);
        });
        return crew;
      }
    }
    var regionsWithCities = {};
    places.forEach(function (p) { (regionsWithCities[p.region] = regionsWithCities[p.region] || []).push(p); });

    var allStarters = AGENTS.filter(function (a) { return a.unlock.start && regionsWithCities[a.homeRegion]; });
    var usedRegions = {};
    shuffle(allStarters, random).forEach(function (def) {
      if (Object.keys(crew).length >= want || usedRegions[def.homeRegion]) return;
      var cities = regionsWithCities[def.homeRegion];
      var station = cities[Math.floor(random() * cities.length)];
      crew[def.id] = newAgentState(def, station.id);
      usedRegions[def.homeRegion] = true;
    });
    return crew;
  }

  // Which still-locked agents should unlock now? Returns agent defs (caller stations them).
  function newlyUnlockable(unlockedIds, rankLevel, solvedCount) {
    return AGENTS.filter(function (a) {
      if (unlockedIds.indexOf(a.id) !== -1 || a.unlock.start) return false;
      if (a.unlock.rank && rankLevel >= a.unlock.rank) return true;
      if (a.unlock.solved && solvedCount >= a.unlock.solved) return true;
      return false;
    });
  }

  function unlockAgent(def, places, rng, opts) {
    var random = typeof rng === "function" ? rng : Math.random;
    var lands = opts && opts.landmasses;
    var local = lands && lands.length
      ? places.filter(function (p) { return lands.indexOf(p.landmass) !== -1; })
      : places.filter(function (p) { return p.region === def.homeRegion; });
    var pool = local.length ? local : places;
    return newAgentState(def, pool[Math.floor(random() * pool.length)].id);
  }

  // How long a trip takes, in real minutes.
  //   same landmass         15-45 min    (quick hop)
  //   same continent        60-120 min   (different landmass, e.g. Toronto -> Santiago)
  //   different continents  120-360 min  (2-6 hours)
  function travelMinutes(fromPlace, toPlace) {
    if (!fromPlace || !toPlace || fromPlace.id === toPlace.id) return 2; // a quick look around
    var dx = toPlace.map.x - fromPlace.map.x;
    var dy = toPlace.map.y - fromPlace.map.y;
    var frac = Math.min(1, Math.sqrt(dx * dx + dy * dy) / 80);
    var lo; var hi;
    if (fromPlace.landmass && fromPlace.landmass === toPlace.landmass) { lo = 15; hi = 45; }
    else if (fromPlace.region === toPlace.region) { lo = 60; hi = 120; }
    else { lo = 120; hi = 360; }
    return Math.round(lo + (hi - lo) * frac);
  }

  function travelMs(fromPlace, toPlace) {
    return travelMinutes(fromPlace, toPlace) * MIN_MS;
  }

  // ---- geography + multi-leg trips (Wave 3) ----
  var D2R = Math.PI / 180;
  function distanceKm(a, b) {
    var dLat = (b.lat - a.lat) * D2R, dLon = (b.lon - a.lon) * D2R;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // Great-circle point at fraction t (0..1) between two {lat,lon}.
  function interpolate(a, b, t) {
    var f1 = a.lat * D2R, l1 = a.lon * D2R, f2 = b.lat * D2R, l2 = b.lon * D2R;
    var d = 2 * Math.asin(Math.sqrt(Math.pow(Math.sin((f2 - f1) / 2), 2) + Math.cos(f1) * Math.cos(f2) * Math.pow(Math.sin((l2 - l1) / 2), 2)));
    if (d < 1e-6) return { lat: a.lat, lon: a.lon };
    var A = Math.sin((1 - t) * d) / Math.sin(d), B = Math.sin(t * d) / Math.sin(d);
    var x = A * Math.cos(f1) * Math.cos(l1) + B * Math.cos(f2) * Math.cos(l2);
    var y = A * Math.cos(f1) * Math.sin(l1) + B * Math.cos(f2) * Math.sin(l2);
    var z = A * Math.sin(f1) + B * Math.sin(f2);
    return { lat: Math.atan2(z, Math.sqrt(x * x + y * y)) / D2R, lon: Math.atan2(y, x) / D2R };
  }

  // Real-world minutes for one leg. Flights: 800 km/h + 90 min airport/connection; rail 160; road 70; +15 boarding.
  function realLegMinutes(a, b, kind) {
    var km = distanceKm(a, b);
    if (kind === "flight") return Math.round(km / 800 * 60 + 90);
    if (kind === "rail") return Math.round(km * 1.15 / 160 * 60 + 15);
    return Math.round(km * 1.25 / 70 * 60 + 15);
  }

  // ---- realistic flight hops (Wave 4) ----
  // No single flight leg may exceed MAX_HOP_KM. Longer flights are routed through flight hubs
  // (shortest path over hub-to-hub hops that each fit the cap), e.g. Anchorage -> Seattle -> ... -> Santiago.
  var MAX_HOP_KM = 4500;

  function hubGraphPath(a, b, WF) {
    var nodes = [a, b];
    ((WF.PLACES || []).concat(WF.extraPlaces ? WF.extraPlaces() : [])).forEach(function (p) {
      if (p.isHub && p.modes && p.modes.indexOf("flight") !== -1 && p.id !== a.id && p.id !== b.id) nodes.push(p);
    });
    var n = nodes.length, dist = [], prev = [], done = [], i, j;
    for (i = 0; i < n; i += 1) { dist.push(Infinity); prev.push(-1); done.push(false); }
    dist[0] = 0;
    for (var iter = 0; iter < n; iter += 1) {
      var u = -1;
      for (i = 0; i < n; i += 1) if (!done[i] && (u === -1 || dist[i] < dist[u])) u = i;
      if (u === -1 || dist[u] === Infinity) break;
      done[u] = true;
      if (u === 1) break;
      for (j = 0; j < n; j += 1) {
        if (done[j] || j === u) continue;
        var d = distanceKm(nodes[u], nodes[j]);
        if (d > MAX_HOP_KM) continue;
        var cost = dist[u] + d + 400; // small per-hop penalty: prefer fewer hops
        if (cost < dist[j]) { dist[j] = cost; prev[j] = u; }
      }
    }
    if (dist[1] === Infinity) return null;
    var path = [], k = 1;
    while (k !== -1) { path.unshift(nodes[k]); k = prev[k]; }
    return path;
  }

  function splitLongFlights(legs, WF) {
    var out = [];
    legs.forEach(function (l) {
      var a = WF.findPlace(l.fromId), b = WF.findPlace(l.toId);
      if (l.kind !== "flight" || !a || !b || a.lat == null || b.lat == null || distanceKm(a, b) <= MAX_HOP_KM) { out.push(l); return; }
      var path = hubGraphPath(a, b, WF);
      if (!path || path.length < 3) { out.push(l); return; }
      for (var i = 0; i < path.length - 1; i += 1) out.push({ fromId: path[i].id, toId: path[i + 1].id, kind: "flight", modeId: "flight" });
    });
    return out;
  }

  // A trip is a list of legs [{fromId,toId,kind,minutes}]. Mission time keeps the tuned tier minutes
  // (travelMinutes) and splits them across legs in proportion to the real leg times; real time uses the real numbers.
  function planTrip(fromPlace, toPlace, timeMode) {
    var WF = global.WorldFactbook;
    var legs = [];
    if (!fromPlace || !toPlace || fromPlace.id === toPlace.id) {
      return { legs: [], totalMinutes: travelMinutes(fromPlace, toPlace), mode: timeMode === "real" ? "real" : "mission" };
    }
    var route = WF && WF.planRoute ? WF.planRoute(fromPlace.id, toPlace.id, { rank: 7 }) : null;
    var best = route && route.routes && route.routes.length ? route.routes[0] : null;
    if (best && best.legs.length) {
      legs = best.legs.map(function (l) {
        var kind = l.modeId === "flight" || l.modeId === "charter" ? "flight" : (l.modeId === "rail" ? "rail" : "ground");
        return { fromId: l.fromId, toId: l.toId, kind: kind, modeId: l.modeId };
      });
    } else {
      legs = [{ fromId: fromPlace.id, toId: toPlace.id, kind: fromPlace.landmass === toPlace.landmass ? "ground" : "flight" }];
    }
    legs = splitLongFlights(legs, WF);
    var realMin = legs.map(function (l) {
      return realLegMinutes(WF.findPlace(l.fromId), WF.findPlace(l.toId), l.kind);
    });
    var realTotal = realMin.reduce(function (x, y) { return x + y; }, 0) || 1;
    var real = timeMode === "real";
    var total = real ? realTotal : travelMinutes(fromPlace, toPlace);
    legs.forEach(function (l, i) { l.minutes = Math.max(1, Math.round(total * realMin[i] / realTotal)); });
    return { legs: legs, totalMinutes: legs.reduce(function (x, l) { return x + l.minutes; }, 0), mode: real ? "real" : "mission", realMinutes: realTotal };
  }

  // Returns true when the agent leveled up.
  function addXp(agentState, amount) {
    agentState.xp = Math.max(0, (agentState.xp || 0) + (Number(amount) || 0));
    var before = agentState.level || 1;
    var level = 1;
    for (var l = 2; l <= MAX_LEVEL; l += 1) if (agentState.xp >= XP_FOR_LEVEL[l]) level = l;
    agentState.level = Math.max(before, level);
    return agentState.level > before;
  }

  function adjustRapport(agentState, delta) {
    var before = agentState.rapport || 3;
    agentState.rapport = Math.max(RAPPORT_MIN, Math.min(RAPPORT_MAX, before + (Number(delta) || 0)));
    return agentState.rapport - before;
  }

  // 10-20% chance that an agent finds a COMPLETE clue on their own.
  // Nudged by level, a matching specialty and good rapport; never above 20%.
  function luckyBreakChance(agentState, def, focusId) {
    var chance = 0.10;
    chance += 0.025 * ((agentState.level || 1) - 1);
    if (def && def.specialty === focusId) chance += 0.04;
    if ((agentState.rapport || 3) >= 4) chance += 0.02;
    return Math.min(0.20, chance);
  }

  // Wave 11: the game centres on ONE field partner. Change this id to swap who it is; the roster code keeps working with any number of agents.
  var PARTNER_ID = "sofia";
  // The partner first, then anyone else in id order. A save with extra agents keeps them, they just sit out while the limit is smaller than the crew.
  function crewIds(agentsById, limit) {
    var ids = Object.keys(agentsById || {}).sort();
    if (ids.indexOf(PARTNER_ID) > 0) ids = [PARTNER_ID].concat(ids.filter(function (id) { return id !== PARTNER_ID; }));
    return limit > 0 ? ids.slice(0, limit) : ids;
  }
  // A one-agent crew: the partner, stationed in a home-region city (or inside the starter landmass).
  function dealPartner(places, rng, opts) {
    var def = byId(PARTNER_ID) || AGENTS.filter(function (a) { return a.unlock.start; })[0], crew = {};
    crew[def.id] = unlockAgent(def, places, rng, opts);
    return crew;
  }

  global.AgentRoster = {
    PARTNER_ID: PARTNER_ID,
    crewIds: crewIds,
    dealPartner: dealPartner,
    AGENTS: AGENTS,
    FOCUS: FOCUS,
    XP_FOR_LEVEL: XP_FOR_LEVEL,
    byId: byId,
    dealStarterCrew: dealStarterCrew,
    newlyUnlockable: newlyUnlockable,
    unlockAgent: unlockAgent,
    travelMinutes: travelMinutes,
    travelMs: travelMs,
    planTrip: planTrip,
    MAX_HOP_KM: MAX_HOP_KM,
    distanceKm: distanceKm,
    interpolate: interpolate,
    realLegMinutes: realLegMinutes,
    addXp: addXp,
    adjustRapport: adjustRapport,
    luckyBreakChance: luckyBreakChance
  };
})(typeof window !== "undefined" ? window : globalThis);
