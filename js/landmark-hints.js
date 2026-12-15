/* Landmark hints (Wave 32): a compact, name-free layer for the natural clue pass.
 * Data: data/landmark-hints.json  { cats, tiers, styles, cues, setting, lm: {id: [name, cityId, iso2, catIdx, tierIdx, heightM, styleIdx]}, treasures: {tid: {lm, city, co, cat}} }
 * describe(id)      -> { id, name, city, country, category, tier, heightM, style }   (name is for the Factbook / reveal screens, never for a clue)
 * forTreasure(tid)  -> { landmark: id|null, landmarkType, city, country, name }       falls back to type + home city when the landmark is not in the roster
 * clue(idOrTid)     -> { silhouette, kind, setting, style, heightM, city, country }   NO names: Sofia and witnesses build sentences from these
 * Never contains a suspect name. Works in Node (tests) and the browser (offline: the file ships in data/). */
(function (g) {
  "use strict";
  var raw = null, promise = null;
  function set(r) { raw = r; return api; }
  function load() {
    if (raw) return Promise.resolve(true);
    if (promise) return promise;
    if (typeof fetch !== "function") return Promise.resolve(false);
    promise = fetch("./data/landmark-hints.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (j) { if (j) raw = j; return !!j; }).catch(function () { return false; });
    return promise;
  }
  function ready() { return !!raw; }
  function describe(id) {
    var r = raw && raw.lm[id]; if (!r) return null;
    return { id: id, name: r[0], city: r[1], country: r[2], category: raw.cats[r[3]], tier: raw.tiers[r[4]], heightM: r[5], style: raw.styles[r[6]] || "" };
  }
  function forTreasure(tid) {
    var t = raw && raw.treasures[tid]; if (!t) return null;
    var d = t.lm ? describe(t.lm) : null;                                      // a link to a landmark outside the shipped roster falls through to the type + city
    return { landmark: d ? d.id : null, landmarkType: raw.cats[t.cat], city: t.city, country: t.co, name: d ? d.name : null };
  }
  function clue(key) {
    if (!raw) return null;
    var d = describe(key), cat, city, co, tier = "", style = "", h = 0;
    if (d) { cat = d.category; city = d.city; co = d.country; tier = d.tier; style = d.style; h = d.heightM; }
    else { var t = forTreasure(key); if (!t) return null; cat = t.landmarkType; city = t.city; co = t.country; if (t.landmark) { var l = describe(t.landmark); tier = l.tier; style = l.style; h = l.heightM; } }
    var cue = raw.cues[cat] || {};
    return { silhouette: cue.sil || "", kind: cue.kind || "", setting: tier ? raw.setting[tier] : "", style: style, heightM: h, city: city, country: co };
  }
  function count() { return raw ? Object.keys(raw.lm).length : 0; }
  var api = { set: set, load: load, ready: ready, describe: describe, forTreasure: forTreasure, clue: clue, count: count };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else g.LandmarkHints = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
