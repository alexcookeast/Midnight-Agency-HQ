/* Wave 54: who is behind each 4-digit entry code.
 * Records come from the published wording file and, on top, from the Script Editor draft in this browser:
 *   players: { "1234": { name: "Maya", values: { petName: "Biscuit" } } }   (a draft value of null removes one) */
(function (global) {
  "use strict";
  var DRAFT = "midnight_agency_dialogue_v1";
  function draft() { try { return (JSON.parse(global.localStorage.getItem(DRAFT) || "null") || {}).players || {}; } catch (e) { return {}; } }
  function all() {
    var out = {};
    [(global.MA_PUBLISHED || {}).players || {}, draft()].forEach(function (src) { Object.keys(src).forEach(function (c) { if (src[c]) out[c] = src[c]; else delete out[c]; }); });
    return out;
  }
  function find(code) { var list = all(); return Object.prototype.hasOwnProperty.call(list, String(code)) ? list[String(code)] : null; }
  function valueNames() { var seen = []; var list = all(); Object.keys(list).forEach(function (c) { Object.keys(list[c].values || {}).forEach(function (k) { if (seen.indexOf(k) < 0) seen.push(k); }); }); return seen; }
  // remember which code was used; a name that came from a code never carries over to another code
  function signIn(code, MA) {
    var rec = find(code), had = (MA.read().player || {}).nameFromCode, patch = { entryCode: code };
    if (rec && rec.name) { patch.realName = rec.name; patch.nameFromCode = true; }
    else if (had) { patch.realName = ""; patch.nameFromCode = false; }
    MA.writePlayer(patch);
  }
  // Wave 55: the regions this player has opened, kept in the player record so they never close again (Reset Progress clears them).
  // A GM preview (GM Suite) or ?dev=1&regions=... shows other regions without saving anything.
  function unlocks(MA) {
    var R = global.RegionUnlocks, cfg = MA.read(), player = cfg.player || {}, url = null;
    try { var q = new URLSearchParams(global.location.search); if (q.get("dev") === "1") url = R.parsePreview(q.get("regions")); } catch (e) {}
    var preview = url || R.parsePreview(cfg.regionPreview); if (preview) return preview;
    var had = R.known(player.unlockedRegions), now = R.known(had.concat(R.forLevel(MA.rankLevel(cfg))));
    if (now.length !== had.length) MA.writePlayer({ unlockedRegions: now });
    return now;
  }
  global.MAPlayers = { unlocks: unlocks, all: all, find: find, valueNames: valueNames, signIn: signIn };
  if (typeof module !== "undefined" && module.exports) module.exports = global.MAPlayers;
})(typeof window !== "undefined" ? window : globalThis);
