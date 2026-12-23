/* Side systems that are switched off for the Christmas build (Wave 45). The code is all still here: see docs/ARCHIVE.md.
 * Try one with ?wip=labs (or security, counter, mic, story), or everything with ?wip=all. */
(function (global) {
  "use strict";
  var q = "";
  try { q = new URLSearchParams(global.location.search).get("wip") || ""; } catch (e) {}
  var list = q.split(",");
  global.Features = { on: function (name) { return list.indexOf("all") >= 0 || list.indexOf(name) >= 0; } };
})(typeof window !== "undefined" ? window : globalThis);
