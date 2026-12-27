/* Midnight Agency - recorded ambience when the map is zoomed right in (Wave 61). Credits: assets/audio/ambient/LICENSES.md.
 * Each loop is its own <audio> element, so it can never stop or replace a voice line or the music; it only turns itself down
 * while somebody is speaking. Heard when the map is zoomed in on a city, or while a location picture is open. */
(function (global) {
  "use strict";
  var BASE = "assets/audio/ambient/", KINDS = ["city", "harbour", "ocean", "forest", "jungle", "tundra"];
  var KEY = "ma_soundscape", ZOOM_W = 120, MAX = 0.5, UNDER_SPEECH = 0.2, TICK = 150, STEP = 0.04;   // map width 720 = whole world, so 120 = 6x
  var DESERT = /desert|arid/i, TROPIC = /tropic|rainforest|monsoon|equator/i;

  // Which recording suits a city. c: {la, lo, t (1 = major), k ("cap")}, geo: {coast, climate}
  function kindFor(c, geo) {
    if (!c) return null;
    geo = geo || {};
    var lat = Math.abs(c.la), big = c.t === 1 || c.k === "cap", coast = geo.coast;
    if (lat >= 60) return "tundra";
    if (coast === "riverport" || coast === "lakeport") return "harbour";
    if (coast === "coastal" || coast === "island") return big ? "harbour" : "ocean";
    if (big || DESERT.test(geo.climate || "")) return "city";
    return lat < 15 || (lat < 24 && TROPIC.test(geo.climate || "")) ? "jungle" : "forest";
  }
  // the city nearest a point, if one is within `reach` degrees
  function nearest(cities, lat, lon, reach) {
    var best = null, bd = reach;
    (cities || []).forEach(function (c) {
      var dx = Math.abs(c.lo - lon); if (dx > 180) dx = 360 - dx;
      var d = Math.hypot(dx * Math.cos(lat * Math.PI / 180), c.la - lat); if (d < bd) { bd = d; best = c; }
    });
    return best;
  }

  var cities = null, players = {}, on = read(), current = null, timer = null;
  function read() { try { return global.localStorage.getItem(KEY) !== "off"; } catch (e) { return true; } }
  function setOn(v) { on = !!v; try { global.localStorage.setItem(KEY, on ? "on" : "off"); } catch (e) {} tick(); return on; }

  // what the player is looking at right now
  function looking() {
    var desk = global.__desk, map = desk && desk.map && desk.map();
    if (!map || !cities) return null;
    var v = desk.view && desk.view();
    if (v && v.stage === "scene") {                                              // a location picture is open
      var ag = desk.state().agents[v.sceneAgent], pl = ag && global.WorldFactbook.findPlace(ag.stationPlaceId);
      if (pl) return nearest(cities, pl.lat, pl.lon, 0.6) || { id: pl.id, la: pl.lat, lo: pl.lon };
    }
    var b = map.view(); if (b.w > ZOOM_W) return null;
    var cx = ((b.x + b.w / 2) % 720 + 720) % 720, cy = b.y + b.h / 2;
    return nearest(cities, 90 - cy / 2, cx / 2 - 180, b.w * 0.2);
  }
  function allowed() {
    var A = global.Ambience, s = A && A.state ? A.state() : null;
    return on && !global.document.hidden && (!s || s.enabled);                    // the Sound switch in Settings silences this too
  }
  function loudness() {
    var A = global.Ambience, v = A && A.volumes ? A.volumes() : { master: 0.9, ambience: 0.6 };
    var talking = (A && A.state && A.state().speaking) || (global.VoicePlayer && global.VoicePlayer.speaking && global.VoicePlayer.speaking());
    return MAX * v.master * v.ambience * (talking ? UNDER_SPEECH : 1);
  }
  function player(kind) {
    if (!players[kind]) { var a = new global.Audio(); a.loop = true; a.preload = "auto"; a.volume = 0; a.src = BASE + kind + ".ogg"; players[kind] = a; }
    return players[kind];
  }
  // one step of the slow crossfade
  function tick() {
    var c = allowed() ? looking() : null, L = global.LocalGeo;
    current = c ? kindFor(c, L && L.of ? L.of({ id: c.id }) : null) : null;
    if (current) player(current);
    var top = loudness();
    Object.keys(players).forEach(function (kind) {
      var a = players[kind], goal = kind === current ? top : 0;
      var next = a.volume < goal ? Math.min(goal, a.volume + STEP) : Math.max(goal, a.volume - STEP);
      try {
        a.volume = Math.max(0, Math.min(1, next));
        if (next > 0 && a.paused) { var p = a.play(); if (p && p.catch) p.catch(function () {}); }   // tried again next tick if the browser wants a tap first
        else if (next <= 0 && !a.paused) a.pause();
      } catch (e) {}
    });
  }
  function start(list) {
    cities = list || cities; if (timer || typeof global.setInterval !== "function") return;
    timer = global.setInterval(tick, TICK);
  }

  global.Soundscape = { KINDS: KINDS, kindFor: kindFor, nearest: nearest, start: start, setOn: setOn, isOn: function () { return on; }, current: function () { return current; },
    levels: function () { var o = {}; Object.keys(players).forEach(function (k) { o[k] = players[k].paused ? 0 : players[k].volume; }); return o; } };
  if (typeof global.document !== "undefined" && typeof global.fetch === "function") {
    global.fetch("data/map-cities.json").then(function (r) { return r.json(); }).then(function (j) { start(j.cities); }).catch(function () {});
  }
})(typeof window !== "undefined" ? window : globalThis);
