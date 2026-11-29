/* Factbook cross-links: countries that share a language, a currency, a region or a subregion.
   Data comes from data/factbook-links.json (built by scripts/build-factbook-links.mjs), so it works offline and instantly.
   Pure logic: FactbookLinks.fromData(json) works in Node. In the browser, FactbookLinks.load() fetches it once.
   Kinds: "language" | "currency" | "region" | "subregion". A currency value is its code (EUR); the other values are names. */
(function (global) {
  "use strict";
  var KINDS = ["language", "currency", "region", "subregion"];
  var ICONS = { language: "🗣️", currency: "💰", region: "🌍", subregion: "🧭" };
  var LABELS = { language: "Languages", currency: "Money", region: "Region", subregion: "Part of the world" };
  var data = null, idx = null;

  function build(json) {
    var out = { countries: {}, by: { language: {}, currency: {}, region: {}, subregion: {} }, currencyNames: {} };
    var cs = (json && json.countries) || {};
    Object.keys(cs).forEach(function (iso) {
      var c = cs[iso]; if (!c || !c.n) return; iso = String(iso).toUpperCase();
      out.countries[iso] = c;
      function add(kind, v) { if (!v) return; (out.by[kind][v] = out.by[kind][v] || []).indexOf(iso) < 0 && out.by[kind][v].push(iso); }
      (c.l || []).forEach(function (l) { add("language", l); });
      add("currency", c.c); if (c.c) out.currencyNames[c.c] = { name: c.cn || c.c, symbol: c.cs || "" };
      add("region", c.r); add("subregion", c.sr);
    });
    Object.keys(out.by).forEach(function (k) { Object.keys(out.by[k]).forEach(function (v) { out.by[k][v].sort(function (a, b) { return out.countries[a].n.localeCompare(out.countries[b].n); }); }); });
    return out;
  }
  function fromData(json) { data = json; idx = build(json); return api; }
  function ready() { return !!idx; }
  function valuesOf(iso, kind) {
    var c = idx && idx.countries[String(iso).toUpperCase()]; if (!c) return [];
    return kind === "language" ? (c.l || []).slice() : kind === "currency" ? (c.c ? [c.c] : []) : kind === "region" ? (c.r ? [c.r] : []) : (c.sr ? [c.sr] : []);
  }
  // Countries that share (kind, value), sorted by name. opts.exclude removes one country (the one being viewed).
  function matching(kind, value, opts) {
    if (!idx || !idx.by[kind]) return [];
    var ex = opts && opts.exclude ? String(opts.exclude).toUpperCase() : null;
    return (idx.by[kind][value] || []).filter(function (i) { return i !== ex; }).map(function (i) { return { iso2: i, name: idx.countries[i].n }; });
  }
  function labelFor(kind, value) {
    if (kind === "currency") { var n = idx && idx.currencyNames[value]; return n ? n.name + (n.symbol ? " (" + n.symbol + ")" : "") : value; }
    return value;
  }
  // Plain sentence for the results header, e.g. "Countries where people speak French".
  function headline(kind, value) {
    var v = labelFor(kind, value);
    return kind === "language" ? "Countries where people speak " + v : kind === "currency" ? "Countries that use the " + v : kind === "region" ? "Countries in " + v : "Countries in " + v;
  }
  // Everything one country links to: [{ kind, value, label, others:n }], languages first. Values nobody else shares are kept, with others:0.
  function linksFor(iso) {
    var out = [];
    KINDS.forEach(function (k) { valuesOf(iso, k).forEach(function (v) { out.push({ kind: k, value: v, label: labelFor(k, v), others: matching(k, v, { exclude: iso }).length }); }); });
    return out;
  }
  // The few strongest relatives: countries sharing the most links with this one (ties by name).
  function related(iso, limit) {
    var score = {}; iso = String(iso).toUpperCase();
    KINDS.forEach(function (k) { valuesOf(iso, k).forEach(function (v) { matching(k, v, { exclude: iso }).forEach(function (m) { var w = k === "subregion" ? 1 : k === "region" ? 0.5 : 2; (score[m.iso2] = score[m.iso2] || { iso2: m.iso2, name: m.name, score: 0, via: [] }); score[m.iso2].score += w; score[m.iso2].via.push(k); }); }); });
    return Object.keys(score).map(function (k) { return score[k]; }).sort(function (a, b) { return b.score - a.score || a.name.localeCompare(b.name); }).slice(0, limit || 5);
  }
  function load(url) {
    if (idx) return Promise.resolve(api);
    if (typeof fetch !== "function") return Promise.reject(new Error("no fetch"));
    return fetch(url || "data/factbook-links.json").then(function (r) { if (!r.ok) throw new Error("links"); return r.json(); }).then(fromData);
  }
  var api = { KINDS: KINDS, ICONS: ICONS, LABELS: LABELS, fromData: fromData, load: load, ready: ready, valuesOf: valuesOf, matching: matching, linksFor: linksFor, related: related, headline: headline, labelFor: labelFor };
  global.FactbookLinks = api;
})(typeof window !== "undefined" ? window : globalThis);
