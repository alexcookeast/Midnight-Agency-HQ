/* Accurate time zones for the whole world. data/timezones.json lists every country's IANA zone(s); big countries
   (US, Canada, Brazil, Russia, Australia, Mexico, Indonesia...) list several zones with an anchor point each, and the
   nearest anchor wins, so Vancouver and Halifax never share a clock. Needs no network (Intl only). */
(function (global) {
  "use strict";
  var data = null;
  var D2R = Math.PI / 180;
  function km(a, b, c, d) {
    var dl = (c - a) * D2R, dn = (d - b) * D2R;
    var h = Math.sin(dl / 2) * Math.sin(dl / 2) + Math.cos(a * D2R) * Math.cos(c * D2R) * Math.sin(dn / 2) * Math.sin(dn / 2);
    return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function set(j) { data = j && j.zones ? j.zones : j; return data; }
  function load(url) {
    if (data) return Promise.resolve(data);
    return fetch(url || "data/timezones.json").then(function (r) { if (!r.ok) throw new Error("timezones"); return r.json(); }).then(set);
  }
  function zonesFor(iso2) { var z = data && data[String(iso2).toUpperCase()]; return z ? z.map(function (a) { return a[0]; }) : []; }
  // The zone for a point inside a country. Single-zone countries answer immediately.
  function zoneFor(iso2, lat, lon) {
    var z = data && data[String(iso2).toUpperCase()]; if (!z || !z.length) return null;
    if (z.length === 1 || lat == null || lon == null) return z[0][0];
    var best = z[0], bd = Infinity;
    z.forEach(function (a) { var d = km(lat, lon, a[1], a[2]); if (d < bd) { bd = d; best = a; } });
    return best[0];
  }
  function clock(zone, now) {
    try {
      var d = new Date(now || Date.now());
      var t24 = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);
      var t = new Intl.DateTimeFormat("en-US", { timeZone: zone, hour: "numeric", minute: "2-digit", hour12: true }).format(d).replace(/\u202f/g, " ");
      var day = new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short" }).format(d);
      var off = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(d).filter(function (p) { return p.type === "timeZoneName"; })[0];
      return { zone: zone, text: t, day: day, offset: off ? off.value : "", isDay: Number(t24.slice(0, 2)) >= 7 && Number(t24.slice(0, 2)) < 19 };
    } catch (e) { return { zone: zone, text: "-- --", day: "", offset: "", isDay: true }; }
  }
  function zoneLabel(zone) { return String(zone).split("/").pop().replace(/_/g, " "); }
  // Every clock a country has (one row per zone), for the Factbook.
  function clocks(iso2, now) { return zonesFor(iso2).map(function (z) { var c = clock(z, now); c.label = zoneLabel(z); return c; }); }

  // Current UTC offset of a zone in minutes (daylight saving included), or null.
  function offsetMinutes(zone, now) {
    try {
      var p = new Intl.DateTimeFormat("en-US", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(new Date(now || Date.now())).filter(function (x) { return x.type === "timeZoneName"; })[0];
      if (!p) return null; if (/^(GMT|UTC)$/.test(p.value)) return 0;
      var m = /^(?:GMT|UTC)([+\u2212-])(\d{1,2})(?::(\d{2}))?$/.exec(p.value); if (!m) return null;
      return (m[1] === "+" ? 1 : -1) * (Number(m[2]) * 60 + Number(m[3] || 0));
    } catch (e) { return null; }
  }
  // Every distinct UTC offset the world uses right now, in minutes, sorted: [{ min, zones:n }]. Drives the map's Time Zones layer.
  function offsets(now) {
    var seen = {}, out = [];
    Object.keys(data || {}).forEach(function (iso) { data[iso].forEach(function (a) { var m = offsetMinutes(a[0], now); if (m == null) return; if (!seen[m]) { seen[m] = { min: m, zones: 0 }; out.push(seen[m]); } seen[m].zones += 1; }); });
    return out.sort(function (a, b) { return a.min - b.min; });
  }
  function offsetLabel(min) { var s = min < 0 ? "-" : "+", a = Math.abs(min), h = Math.floor(a / 60), m = a % 60; return "UTC" + s + h + (m ? ":" + (m < 10 ? "0" : "") + m : ""); }
  global.Timezones = { offsetMinutes: offsetMinutes, offsets: offsets, offsetLabel: offsetLabel, load: load, set: set, zonesFor: zonesFor, zoneFor: zoneFor, clock: clock, clocks: clocks, zoneLabel: zoneLabel, loaded: function () { return !!data; } };
})(typeof window !== "undefined" ? window : globalThis);
