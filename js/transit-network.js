/* Midnight Agency - Tiered Transit Network (Wave 6).
 * Every playable city and map city gets a transit TIER and a small set of scheduled connections:
 *   Tier 1  mega-hub        up to 8 departures  (direct intercontinental flights to other hubs, flights to regional hubs, express rail / ferry)
 *   Tier 2  regional hub    4-6                 (frequent Tier 1 links, neighbouring hubs, feeders, the odd long-haul)
 *   Tier 3  feeder          2-4                 (commuter flights to Tier 2, regional train / bus / ferry)
 *   Tier 4  outpost         1-3                 (maritime bus, ferry, an every-other-day commuter flight; no long-haul jets)
 * Tiers come from the map-city size tier, capital / hub status and a short list of named overrides.
 * Connections are two-way (so a city can always be left again), built from a distance-weighted spanning tree plus fill-in links,
 * so every city can be reached from every other through a multi-hop chain. Nothing here is random: same data, same network.
 *
 * Time: every leg has a fixed daily timetable (12-hour AM/PM on screen). Times are "world minutes" on one agency clock;
 * in mission mode the game plays them back MISSION_COMPRESS times faster, in real-time mode 1:1.
 * A chained leg waits for its next departure after the previous leg lands: that wait is the LAYOVER.
 * An Agency Charter (1 token) skips the wait and flies the leg direct and immediately.
 * Pure data + maths: needs WorldFactbook (and, optionally, MapCities rows for city sizes). */
(function (global) {
  "use strict";
  var CAP = { 1: 8, 2: 6, 3: 4, 4: 3 };          // most departures a city of each tier may have
  var MINDEG = { 1: 3, 2: 4, 3: 2, 4: 1 };       // fewest (so nothing is a dead end)
  var TARGET = { 1: 6, 2: 5, 3: 3, 4: 2 };       // what the fill-in pass aims for
  var TIER_NAME = { 1: "Mega-hub", 2: "Regional hub", 3: "Feeder", 4: "Outpost" };
  var MISSION_COMPRESS = 6000;                    // trip pacing: 1 world minute = 10 ms (a 14 h flight is ~8 s, a 2-day layover ~29 s); real-time mode is 1:1
  var CRIME_COMPRESS = 240;                       // suspect escape clock: the 12 h clock lasts ~3 real minutes in mission mode
  var MODES = ["flight", "rail", "bus", "ferry"];
  var MODE_LABEL = { flight: "Flight", rail: "Train", bus: "Bus", ferry: "Ferry", charter: "Charter flight" };

  function norm(s) { return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
  function key(name, iso) { return norm(name) + "|" + String(iso || "").toUpperCase(); }
  function list(str, tier, out) { str.split(";").forEach(function (s) { out[key(s.split(",")[0], s.split(",")[1])] = tier; }); return out; }
  // Named overrides (city,ISO). Everything else is classed by size / capital / hub status.
  var OVERRIDE = {};
  list("New York,US;Toronto,CA;London,GB;Paris,FR;Tokyo,JP;Frankfurt,DE;Los Angeles,US;Dubai,AE;Singapore,SG;Hong Kong,CN;Sydney,AU;Sao Paulo,BR;Johannesburg,ZA;Mexico City,MX", 1, OVERRIDE);
  list("Halifax,CA;Montreal,CA;Ottawa,CA;Winnipeg,CA;Denver,US;Seattle,US;Chicago,US;Atlanta,US;Dallas,US;Miami,US;San Francisco,US;Vancouver,CA;Boston,US;Houston,US", 2, OVERRIDE);
  list("Saint John,CA;Digby,CA;Yellowknife,CA;Fairbanks,US", 4, OVERRIDE);
  // Hand-authored links (city,ISO | city,ISO | mode). They are laid down first, so the named examples always exist.
  var AUTHORED = [
    ["Saint John,CA", "Moncton,CA", "bus"], ["Saint John,CA", "Digby,CA", "ferry"], ["Saint John,CA", "Toronto,CA", "flight"],
    ["New York,US", "Toronto,CA", "flight"], ["New York,US", "London,GB", "flight"], ["New York,US", "Paris,FR", "flight"], ["Toronto,CA", "London,GB", "flight"],
    ["London,GB", "Paris,FR", "rail"], ["Paris,FR", "Frankfurt,DE", "rail"], ["London,GB", "Frankfurt,DE", "flight"], ["Frankfurt,DE", "Dubai,AE", "flight"],
    ["Toronto,CA", "Tokyo,JP", "flight"], ["Tokyo,JP", "Los Angeles,US", "flight"], ["Tokyo,JP", "Singapore,SG", "flight"],
    ["Toronto,CA", "Montreal,CA", "flight"], ["Toronto,CA", "Ottawa,CA", "flight"], ["Montreal,CA", "Ottawa,CA", "rail"],
    ["Toronto,CA", "Halifax,CA", "flight"], ["Halifax,CA", "Montreal,CA", "flight"], ["Toronto,CA", "Winnipeg,CA", "flight"], ["New York,US", "Montreal,CA", "flight"],
    ["Montreal,CA", "Paris,FR", "flight"], ["Halifax,CA", "Paris,FR", "flight"],
    ["Denver,US", "Seattle,US", "flight"], ["Denver,US", "Chicago,US", "flight"], ["Denver,US", "Los Angeles,US", "flight"], ["Seattle,US", "Vancouver,CA", "rail"], ["Seattle,US", "Los Angeles,US", "flight"],
    ["Winnipeg,CA", "Seattle,US", "flight"], ["Chicago,US", "New York,US", "flight"],
    ["Halifax,CA", "Moncton,CA", "bus"], ["Digby,CA", "Halifax,CA", "bus"],
    ["Yellowknife,CA", "Edmonton,CA", "flight"], ["Yellowknife,CA", "Winnipeg,CA", "flight"],
    ["Fairbanks,US", "Anchorage,US", "flight"], ["Vancouver,CA", "Victoria,CA", "ferry"]
  ];

  var rows = null, net = null, netKey = "";
  function setRows(r) { rows = r || null; net = null; }
  function allPlaces() {
    var WF = global.WorldFactbook, seen = {}, out = [];
    ((WF && WF.PLACES) || []).concat(WF && WF.extraPlaces ? WF.extraPlaces() : []).forEach(function (p) {
      if (p && p.id && p.lat != null && p.lon != null && !seen[p.id]) { seen[p.id] = 1; out.push(p); }
    });
    return out;
  }

  // ---- geometry
  var D2R = Math.PI / 180;
  function km(a, b) {
    var dLat = (b.lat - a.lat) * D2R, dLon = (b.lon - a.lon) * D2R;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * D2R) * Math.cos(b.lat * D2R) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i += 1) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

  // ---- tiers
  function rowFor(p) {
    if (!rows) return null;
    var best = null, bd = 0.36;
    for (var i = 0; i < rows.length; i += 1) { var r = rows[i], d = Math.max(Math.abs(r.la - p.lat), Math.abs(r.lo - p.lon)); if (d < bd) { bd = d; best = r; } }
    return best;
  }
  function classify(p) {
    var o = OVERRIDE[key(p.city, p.iso2)]; if (o) return o;
    var row = p.tier ? null : rowFor(p);
    var t = p.tier || (row && row.t) || (p.isHub ? 2 : 3);
    var cap = p.capital || (row && row.k === "cap");
    if (t === 1) t = 2;                       // only the named mega-hubs are Tier 1
    if (cap && t > 2) t -= 1;                 // capitals sit one step higher
    if (p.isHub && t > 2) t = 2;
    return Math.max(2, Math.min(4, t));
  }

  // ---- modes, durations, timetables
  function isNL(p) { return p.iso2 === "CA" && p.lon > -59.5 && p.lat > 46.3; }      // Newfoundland: no road or rail link to the mainland
  function groundOk(a, b) { if (isNL(a) !== isNL(b)) return false; return a.landmass && a.landmass === b.landmass && !(a.landmass === "uk-ireland" && a.iso2 !== b.iso2); }
  function modeFor(a, b, d, ta, tb) {
    var tmax = Math.max(ta, tb);
    if (groundOk(a, b)) {
      if (tmax <= 3) { if (d <= 1000) return d >= 150 ? "rail" : "bus"; }
      else if (d <= 500) return "bus";
      return "flight";
    }
    return d <= 350 ? "ferry" : "flight";
  }
  function durationFor(mode, d) {
    if (mode === "flight") return Math.round(d / 800 * 60 + 55);
    if (mode === "rail") return Math.round(d * 1.15 / 150 * 60 + 10);
    if (mode === "bus") return Math.round(d * 1.25 / 65 * 60 + 10);
    if (mode === "ferry") return Math.round(d * 1.2 / 35 * 60 + 30);
    return Math.round(d / 900 * 60 + 25);                         // charter
  }
  function timetable(from, to, mode, d, ta, tb) {
    var h = hash(from + ">" + to), tmin = Math.min(ta, tb), tmax = Math.max(ta, tb), headway, dayMod = 1, first = 360 + (h % 120), last = 1320;
    if (mode === "flight") {
      if (tmax === 4) { headway = 1440; dayMod = 2; first = 420 + (h % 480); }                 // outpost commuter: every other day
      else if (d > 3500 && !(ta === 1 && tb === 1)) { headway = 1440; first = 1020 + (h % 240); }   // occasional long-haul: one evening departure a day
      else if (ta === 1 && tb === 1) headway = 360;
      else if (tmin === 1) headway = 300;
      else if (tmax === 3 && tmin === 3) headway = 720;
      else headway = 480;
    } else if (mode === "rail") headway = tmax <= 2 ? 90 : 150;
    else if (mode === "bus") headway = tmax === 4 ? 360 : 180;
    else { headway = tmax === 4 ? 720 : 360; }
    return { headway: headway, first: first, last: last, dayMod: dayMod, dayOff: dayMod > 1 ? h % dayMod : 0 };
  }
  // Next departure of a connection at or after absolute world minute t (day 0 = a local midnight).
  function departureAtOrAfter(c, t) {
    var day0 = Math.floor(t / 1440);
    for (var d = day0; d < day0 + 6; d += 1) {
      if (c.dayMod > 1 && (((d % c.dayMod) + c.dayMod) % c.dayMod) !== c.dayOff) continue;
      for (var dep = c.first; dep <= c.last; dep += c.headway) { var abs = d * 1440 + dep; if (abs >= t) return abs; }
    }
    return day0 * 1440 + c.first + 1440;
  }

  // ---- build
  function build(places) {
    var ids = places.map(function (p) { return p.id; }).sort(), n = ids.length, idx = {}, P = {}, i, j;
    ids.forEach(function (id, k) { idx[id] = k; });
    places.forEach(function (p) { P[p.id] = p; });
    var tier = {}, deg = {}, edges = {}, adjList = {}, uf = {};
    ids.forEach(function (id) { tier[id] = classify(P[id]); deg[id] = 0; adjList[id] = []; uf[id] = id; });
    var D = new Float32Array(n * n);
    for (i = 0; i < n; i += 1) for (j = i + 1; j < n; j += 1) { var d0 = km(P[ids[i]], P[ids[j]]); D[i * n + j] = d0; D[j * n + i] = d0; }
    function dist(a, b) { return D[idx[a] * n + idx[b]]; }
    function find(x) { while (uf[x] !== x) { uf[x] = uf[uf[x]]; x = uf[x]; } return x; }
    function ek(a, b) { return a < b ? a + "|" + b : b + "|" + a; }
    function linked(a, b) { return !!edges[ek(a, b)]; }
    function add(a, b, mode, authored) {
      if (a === b || linked(a, b)) return false;
      if (deg[a] >= CAP[tier[a]] || deg[b] >= CAP[tier[b]]) return false;
      var d = dist(a, b), m = mode || modeFor(P[a], P[b], d, tier[a], tier[b]);
      edges[ek(a, b)] = { a: a, b: b, mode: m, km: d, authored: !!authored };
      deg[a] += 1; deg[b] += 1; adjList[a].push(b); adjList[b].push(a);
      var ra = find(a), rb = find(b); if (ra !== rb) uf[ra] = rb;
      return true;
    }
    function strictOk(a, b) { var ta = tier[a], tb = tier[b]; return Math.abs(ta - tb) <= 1; }
    function relaxedOk(a, b) { var ta = tier[a], tb = tier[b]; return !((ta === 1 && tb >= 3) || (tb === 1 && ta >= 3)); }
    function cost(a, b) { var ta = tier[a], tb = tier[b], m = 1; if (ta === tb && ta >= 3) m = 1.5; else if (Math.abs(ta - tb) === 2) m = 1.8; return dist(a, b) * m; }

    // 1. hand-authored links
    var byKey = {};
    ids.forEach(function (id) { var k = key(P[id].city, P[id].iso2); if (!byKey[k]) byKey[k] = id; });
    AUTHORED.forEach(function (e) {
      var a = byKey[key(e[0].split(",")[0], e[0].split(",")[1])], b = byKey[key(e[1].split(",")[0], e[1].split(",")[1])];
      if (a && b) add(a, b, e[2], true);
    });

    // 2. Tier 1 backbone: each mega-hub reaches its two nearest mega-hubs plus one on another landmass
    var t1 = ids.filter(function (id) { return tier[id] === 1; });
    function t1deg(id) { return adjList[id].filter(function (o) { return tier[o] === 1; }).length; }
    t1.forEach(function (a) {
      var others = t1.filter(function (o) { return o !== a; }).sort(function (x, y) { return dist(a, x) - dist(a, y) || (x < y ? -1 : 1); }), made = 0;
      others.forEach(function (o) { if (made < 2 && !linked(a, o) && t1deg(a) < 4 && t1deg(o) < 4 && add(a, o, null)) made += 1; });
      var far = others.filter(function (o) { return P[o].landmass !== P[a].landmass && !linked(a, o); })[0];
      if (far && t1deg(a) < 4 && t1deg(far) < 4) add(a, far, null);
    });

    // 3. candidate links: each city's nearest ten cities of every tier
    var cand = {}, candList = [];
    var byTier = { 1: [], 2: [], 3: [], 4: [] };
    ids.forEach(function (id) { byTier[tier[id]].push(idx[id]); });
    ids.forEach(function (a) {
      var row = idx[a] * n;
      for (var t = 1; t <= 4; t += 1) {
        // nearest ten of this tier (partial selection: no full sort of 700 cities per city)
        var near = [];
        byTier[t].forEach(function (o) {
          if (o === idx[a]) return;
          var dd = D[row + o];
          if (near.length < 10 || dd < near[near.length - 1][0] || (dd === near[near.length - 1][0] && ids[o] < ids[near[near.length - 1][1]])) {
            near.push([dd, o]); near.sort(function (x, y) { return x[0] - y[0] || (ids[x[1]] < ids[y[1]] ? -1 : 1); }); if (near.length > 10) near.pop();
          }
        });
        near.forEach(function (pr) { var o = ids[pr[1]], k = ek(a, o); if (!cand[k]) { cand[k] = 1; candList.push([a < o ? a : o, a < o ? o : a]); } });
      }
    });
    var candBy = {}; ids.forEach(function (id) { candBy[id] = []; });
    candList.forEach(function (c) { candBy[c[0]].push(c[1]); candBy[c[1]].push(c[0]); });
    candList.sort(function (x, y) { return cost(x[0], x[1]) - cost(y[0], y[1]) || (x[0] + x[1] < y[0] + y[1] ? -1 : 1); });
    // spanning tree first (strict tier rules): this alone makes the network connected
    candList.forEach(function (c) { if (strictOk(c[0], c[1]) && find(c[0]) !== find(c[1])) add(c[0], c[1], null); });
    // anything still stranded (remote islands): relax the tier rule, then take any city with a free departure slot
    var guard = 0;
    while (guard++ < 5000) {
      var roots = {}, comps = 0; ids.forEach(function (id) { var r = find(id); if (!roots[r]) { roots[r] = 1; comps += 1; } });
      if (comps <= 1) break;
      var best = null, bc = Infinity;
      for (var pass = 0; pass < 2 && !best; pass += 1) {
        for (i = 0; i < n; i += 1) {
          var a = ids[i]; if (deg[a] >= CAP[tier[a]]) continue;
          for (j = i + 1; j < n; j += 1) {
            var b = ids[j]; if (deg[b] >= CAP[tier[b]] || find(a) === find(b)) continue;
            if (pass === 0 ? !relaxedOk(a, b) : false) continue;
            var c = cost(a, b); if (c < bc) { bc = c; best = [a, b]; }
          }
        }
      }
      if (!best || !add(best[0], best[1], null)) break;
    }
    // 4. fill-in links up to each city's target, nearest first
    function fill(target, ok) {
      for (var t = 1; t <= 4; t += 1) ids.forEach(function (a) {
        if (tier[a] !== t) return;
        var pool = candBy[a].slice();
        pool.sort(function (x, y) { return cost(a, x) - cost(a, y) || (x < y ? -1 : 1); });
        for (var m = 0; m < pool.length && deg[a] < target(a); m += 1) if (ok(a, pool[m]) && deg[pool[m]] < Math.min(CAP[tier[pool[m]]], TARGET[tier[pool[m]]] + 1)) add(a, pool[m], null);
      });
    }
    fill(function (a) { return TARGET[tier[a]]; }, strictOk);
    // 5. nobody is below the tier minimum: widen the search to every city
    [relaxedOk, function () { return true; }].forEach(function (ok) {
      ids.forEach(function (a) {
        if (deg[a] >= MINDEG[tier[a]]) return;
        var pool = ids.filter(function (o) { return o !== a && !linked(a, o) && ok(a, o) && deg[o] < CAP[tier[o]]; }).sort(function (x, y) { return cost(a, x) - cost(a, y) || (x < y ? -1 : 1); });
        for (var m = 0; m < pool.length && deg[a] < MINDEG[tier[a]]; m += 1) add(a, pool[m], null);
      });
    });

    // 6. directed connections with timetables
    var conns = {};
    ids.forEach(function (id) { conns[id] = []; });
    Object.keys(edges).forEach(function (k) {
      var e = edges[k];
      [[e.a, e.b], [e.b, e.a]].forEach(function (pr) {
        var tt = timetable(pr[0], pr[1], e.mode, e.km, tier[pr[0]], tier[pr[1]]);
        conns[pr[0]].push({ id: pr[0] + ">" + pr[1], fromId: pr[0], toId: pr[1], mode: e.mode, km: Math.round(e.km), durMin: durationFor(e.mode, e.km), headway: tt.headway, first: tt.first, last: tt.last, dayMod: tt.dayMod, dayOff: tt.dayOff, toTier: tier[pr[1]], authored: e.authored });
      });
    });
    ids.forEach(function (id) { conns[id].sort(function (x, y) { return x.km - y.km || (x.toId < y.toId ? -1 : 1); }); });
    return { ids: ids, places: P, tier: tier, conns: conns, edgeCount: Object.keys(edges).length };
  }
  function ensure() {
    var all = allPlaces(), k = all.length + ":" + (rows ? rows.length : 0);
    if (!net || netKey !== k) { net = build(all); netKey = k; }
    return net;
  }

  // ---- queries
  function tierOf(id) { var n = ensure(); return n.tier[id] || 0; }
  function connections(id) { var n = ensure(); return (n.conns[id] || []).slice(); }
  function reachableFrom(id) {
    var n = ensure(), seen = {}, q = [id]; seen[id] = 1;
    while (q.length) { var c = q.shift(); (n.conns[c] || []).forEach(function (e) { if (!seen[e.toId]) { seen[e.toId] = 1; q.push(e.toId); } }); }
    return Object.keys(seen);
  }
  function isConnected() { var n = ensure(); return n.ids.length > 0 && reachableFrom(n.ids[0]).length === n.ids.length; }
  function stats() {
    var n = ensure(), by = { 1: [], 2: [], 3: [], 4: [] };
    n.ids.forEach(function (id) { by[n.tier[id]].push(n.conns[id].length); });
    var out = { cities: n.ids.length, links: n.edgeCount, tiers: {} };
    [1, 2, 3, 4].forEach(function (t) { var a = by[t]; out.tiers[t] = { count: a.length, min: a.length ? Math.min.apply(null, a) : 0, max: a.length ? Math.max.apply(null, a) : 0 }; });
    return out;
  }

  // ---- clock helpers (absolute world minute: day 0 = a local midnight)
  function nowMin(ms) { var t = ms == null ? Date.now() : ms; return Math.floor(t / 60000) - new Date(t).getTimezoneOffset(); }
  function clock12(abs) { var m = ((Math.round(abs) % 1440) + 1440) % 1440, h = Math.floor(m / 60); return (h % 12 || 12) + ":" + ("0" + (m % 60)).slice(-2) + " " + (h < 12 ? "AM" : "PM"); }
  function dayOffset(abs, startAbs) { return Math.floor(abs / 1440) - Math.floor(startAbs / 1440); }
  function clockDay(abs, startAbs) { var d = dayOffset(abs, startAbs); return clock12(abs) + (d > 0 ? " (+" + d + (d === 1 ? " day)" : " days)") : ""); }
  function clockShort(abs, startAbs) { var d = dayOffset(abs, startAbs); return clock12(abs) + (d > 0 ? " +" + d : ""); }
  function fmtDur(min) { var m = Math.max(0, Math.round(min)), h = Math.floor(m / 60); return h ? h + "h" + (m % 60 ? " " + ("0" + (m % 60)).slice(-2) + "m" : "") : m + "m"; }
  // world minutes -> real milliseconds of play (mission mode is faster; ?speed=N divides further)
  // Race-pace label: what a trip really costs the player on the clock ("8 sec"), never "14h 20m" or "+1 day".
  function raceTime(worldMin, timeMode, speed) { var sec = Math.round(worldToMs(worldMin, timeMode, speed) / 1000); return sec < 1 ? "instant" : sec < 90 ? sec + " sec" : Math.round(sec / 60) + " min"; }
  function worldToMs(worldMin, timeMode, speed) { return worldMin * 60000 / ((timeMode === "real" ? 1 : MISSION_COMPRESS) * Math.max(1, Number(speed) || 1)); }

  // ---- itineraries (immutable plans)
  function minConnect(prevMode, nextMode) { return (prevMode === "flight" || prevMode === "ferry" || prevMode === "charter" || nextMode === "flight" || nextMode === "ferry") ? 30 : 10; }
  function newPlan(startId, startMin) { return { startId: startId, startMin: startMin, atId: startId, atMin: startMin, legs: [] }; }
  function legFor(plan, c, charter) {
    var prev = plan.legs.length ? plan.legs[plan.legs.length - 1] : null, ready = plan.atMin, dep, dur, mode = c.mode;
    if (charter) { dep = ready; dur = durationFor("charter", c.km); mode = "charter"; }
    else { dep = departureAtOrAfter(c, ready + (prev ? minConnect(prev.mode, c.mode) : 0)); dur = c.durMin; }
    return { fromId: c.fromId, toId: c.toId, mode: mode, charter: !!charter, km: c.km, departMin: dep, arriveMin: dep + dur, durMin: dur, waitMin: dep - ready, connId: c.id };
  }
  function addLeg(plan, toId, opts) {
    var n = ensure(), c = (n.conns[plan.atId] || []).filter(function (e) { return e.toId === toId; })[0];
    if (!c) return null;
    if (toId === plan.startId || plan.legs.some(function (l) { return l.toId === toId; })) return null;      // never loop back
    var leg = legFor(plan, c, opts && opts.charter);
    return { startId: plan.startId, startMin: plan.startMin, atId: toId, atMin: leg.arriveMin, legs: plan.legs.concat([leg]) };
  }
  // Every onward connection from the end of the plan, with its scheduled and its charter version.
  function options(plan) {
    var n = ensure(), seen = {}; plan.legs.forEach(function (l) { seen[l.toId] = 1; }); seen[plan.startId] = 1;
    return (n.conns[plan.atId] || []).filter(function (c) { return !seen[c.toId]; }).map(function (c) {
      return { connId: c.id, toId: c.toId, mode: c.mode, toTier: c.toTier, scheduled: legFor(plan, c, false), charter: legFor(plan, c, true) };
    });
  }
  function summary(plan) {
    var travel = 0, layover = 0, wait0 = 0, charters = 0;
    plan.legs.forEach(function (l, i) { travel += l.durMin; if (l.charter) charters += 1; if (i === 0) wait0 = l.waitMin; else layover += l.waitMin; });
    return { legs: plan.legs.length, travelMin: travel, layoverMin: layover, departureWaitMin: wait0, totalMin: plan.atMin - plan.startMin, charters: charters, arriveMin: plan.atMin, toId: plan.atId };
  }
  // Earliest-arrival chain between two cities (no charters), or null.
  function fastestPlan(fromId, toId, startMin) {
    var n = ensure(); if (!n.conns[fromId] || !n.conns[toId]) return null;
    var best = {}, done = {}, plans = {}; best[fromId] = startMin; plans[fromId] = newPlan(fromId, startMin);
    for (var iter = 0; iter < n.ids.length + 5; iter += 1) {
      var u = null; Object.keys(best).forEach(function (k) { if (!done[k] && (u === null || best[k] < best[u])) u = k; });
      if (u === null) break; done[u] = 1; if (u === toId) break;
      var pl = plans[u];
      n.conns[u].forEach(function (c) {
        if (done[c.toId] || c.toId === pl.startId) return;
        var leg = legFor(pl, c, false);
        if (best[c.toId] == null || leg.arriveMin < best[c.toId]) { best[c.toId] = leg.arriveMin; plans[c.toId] = { startId: pl.startId, startMin: pl.startMin, atId: c.toId, atMin: leg.arriveMin, legs: pl.legs.concat([leg]) }; }
      });
    }
    return plans[toId] || null;
  }
  // Departure board for a city: next departure of every outgoing connection from time t.
  function board(id, t) {
    var n = ensure(), start = t == null ? nowMin() : t, plan = newPlan(id, start);
    return (n.conns[id] || []).map(function (c) { var l = legFor(plan, c, false); return { toId: c.toId, mode: c.mode, departMin: l.departMin, arriveMin: l.arriveMin, durMin: l.durMin, toTier: c.toTier }; })
      .sort(function (a, b) { return a.departMin - b.departMin; });
  }

  global.TransitNetwork = {
    CAP: CAP, MINDEG: MINDEG, TIER_NAME: TIER_NAME, MODES: MODES, MODE_LABEL: MODE_LABEL, MISSION_COMPRESS: MISSION_COMPRESS, CRIME_COMPRESS: CRIME_COMPRESS,
    setRows: setRows, ensure: ensure, tierOf: tierOf, connections: connections, reachableFrom: reachableFrom, isConnected: isConnected, stats: stats,
    nodeIds: function () { return ensure().ids.slice(); },
    nowMin: nowMin, clock12: clock12, clockDay: clockDay, clockShort: clockShort, dayOffset: dayOffset, fmtDur: fmtDur, worldToMs: worldToMs, raceTime: raceTime,
    departureAtOrAfter: departureAtOrAfter, durationFor: durationFor,
    newPlan: newPlan, addLeg: addLeg, options: options, summary: summary, fastestPlan: fastestPlan, board: board
  };
})(typeof window !== "undefined" ? window : globalThis);
