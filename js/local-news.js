/* Local news + hero visuals for the intel panel. Everything is built from bundled data, so it works offline.
   - build(): 2-4 short local items per city per day (flavour, trivia, where to look, past cases, and a gentle trail breadcrumb).
     News never names a suspect or reveals a trait that the player has not already earned.
   - heroNode(): a bundled picture from assets/heroes/ when one is listed in assets/heroes/index.json, otherwise a
     coffee-stained folder stamped FILE MISSING (inline SVG, no network). Drop <place-id>.jpg or <ISO2>.jpg into assets/heroes/
     and list it in index.json to light a picture up. */
(function (global) {
  "use strict";
  function hash(str) { var h = 2166136261 >>> 0; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; }
  function rngFrom(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function pick(arr, r) { return arr[Math.floor(r() * arr.length) % arr.length]; }
  function lower(s) { s = String(s || ""); return s.charAt(0).toLowerCase() + s.slice(1); }
  function dayKey(now) { var d = new Date(now || Date.now()); return d.getUTCFullYear() + "-" + (d.getUTCMonth() + 1) + "-" + d.getUTCDate(); }

  // opts: { place, country (raw data/countries JSON or null), cases (state.cases), activeCase, now, max }
  function build(opts) {
    var place = opts.place, ct = opts.country || {}, r = rngFrom(hash(place.id + ":" + dayKey(opts.now)));
    var ex = ct.exploration || {}, eco = ct.economy || {}, cult = ct.culture || {}, geo = ct.geography || {};
    var lm = ex.landmarks || [], wl = ex.wildlife || [], xp = eco.exports || [], cur = cult.currency;
    var flavour = [], items = [];
    if (lm.length) {
      var L = pick(lm, r);
      flavour.push(pick(["Crowds queued early at the " + L + " today.", "Schoolchildren are visiting the " + L + " this morning.", "Street artists set up near the " + L + " as usual."], r));
    }
    if (wl.length) flavour.push("Rangers say " + lower(pick(wl, r)) + " have been spotted near " + place.city + " this week.");
    if (xp.length) flavour.push("Factories around " + place.city + " are shipping " + lower(pick(xp, r)) + " abroad.");
    if (cur && cur.name) flavour.push("Shops in " + place.city + " take " + cur.name + (cur.symbol ? " (" + cur.symbol + ")" : "") + ". Visitors keep some change handy.");
    if (geo.climate) flavour.push("Weather desk: " + lower(String(geo.climate).replace(/\.$/, "")) + ".");
    if (!flavour.length) flavour.push("A quiet day in " + place.city + ". The cafes are busy.");
    items.push({ kind: "flavour", icon: "news", text: flavour[Math.floor(r() * flavour.length) % flavour.length] });
    if (flavour.length > 1) { var second = flavour[Math.floor(r() * flavour.length) % flavour.length]; if (second !== items[0].text) items.push({ kind: "flavour", icon: "news", text: second }); }

    if (ex.didYouKnow) items.push({ kind: "trivia", icon: "idea", text: "Did you know? " + ex.didYouKnow });

    // where to look: a type of place to ask around, never a person or an answer
    var modes = place.modes || [], spot = [];
    if (modes.indexOf("ferry") >= 0) spot.push("Harbour workers see everyone who comes and goes. Ferries are the place to ask.");
    if (modes.indexOf("rail") >= 0) spot.push("The main station is packed. Ticket sellers remember faces.");
    if (modes.indexOf("flight") >= 0 || place.isHub) spot.push("The airport has been busy. Travellers talk while they wait.");
    spot.push(lm.length ? "Locals gather around the " + pick(lm, r) + ". Good for gossip." : "The market is where locals swap gossip.");
    items.push({ kind: "where", icon: "search", text: pick(spot, r) });

    // past cases here
    var past = (opts.cases || []).filter(function (c) { return c.status === "solved" && (c.route || []).indexOf(place.id) >= 0; })[0];
    if (past) items.push({ kind: "past", icon: "folder", text: "Locals still talk about Case #" + past.number + ": " + past.title + "." });

    // trail breadcrumb, only for stops the player has already reached
    var ac = opts.activeCase;
    if (ac && ac.route) { var at = ac.route.indexOf(place.id); if (at >= 0 && at <= ac.progress) items.push({ kind: "trail", icon: "map", text: "Someone left " + place.city + " in a hurry not long ago. Your trail goes on from here." }); }

    var max = opts.max || 4;
    var order = { trail: 0, past: 1, where: 2, flavour: 3, trivia: 4 };
    return items.slice().sort(function (a, b) { return order[a.kind] - order[b.kind]; }).slice(0, max);
  }

  // ---- hero picture
  var manifest = null, pending = null;
  function loadManifest() {
    if (manifest) return Promise.resolve(manifest);
    if (pending) return pending;
    pending = (typeof fetch === "function" ? fetch("assets/heroes/index.json") : Promise.reject(new Error("no fetch")))
      .then(function (r) { if (!r.ok) throw new Error("none"); return r.json(); })
      .then(function (j) { manifest = (j && j.heroes) || {}; return manifest; })
      .catch(function () { manifest = {}; return manifest; });
    return pending;
  }
  function heroFile(place, m) { m = m || manifest || {}; var f = m[place.id] || m[String(place.iso2 || "").toUpperCase()]; return f ? "assets/heroes/" + f : null; }

  function fileMissingSVG(place) {
    var city = String(place.city || "").replace(/[<&>"]/g, "");
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 150" role="img" aria-label="File missing: no photo on file for ' + city + '">' +
      '<rect width="320" height="150" rx="12" fill="#1d1740"/>' +
      '<path d="M40 40 h70 l14 -14 h156 a8 8 0 0 1 8 8 v92 a8 8 0 0 1 -8 8 h-232 a8 8 0 0 1 -8 -8 z" fill="#C9A66B"/>' +
      '<path d="M40 46 h240 a8 8 0 0 1 8 8 v78 a8 8 0 0 1 -8 8 h-232 a8 8 0 0 1 -8 -8 z" fill="#E3C690"/>' +
      '<rect x="64" y="66" width="120" height="8" rx="3" fill="#B08B50" opacity=".6"/><rect x="64" y="82" width="90" height="6" rx="3" fill="#B08B50" opacity=".45"/>' +
      '<g fill="none" stroke="#5B3A1E" stroke-linecap="round">' +
      '<circle cx="236" cy="106" r="26" stroke-width="5" opacity=".42" stroke-dasharray="120 18"/><circle cx="236" cy="106" r="22" stroke-width="2" opacity=".3"/>' +
      '<path d="M262 96 q10 6 4 18" stroke-width="3" opacity=".35"/></g>' +
      '<g transform="rotate(-9 160 100)"><rect x="82" y="84" width="150" height="34" rx="6" fill="none" stroke="#C4302B" stroke-width="3.5"/>' +
      '<text x="157" y="108" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="18" fill="#C4302B" letter-spacing="1.5">FILE MISSING</text></g>' +
      '<text x="64" y="58" font-family="Arial,sans-serif" font-size="11" font-weight="700" fill="#6b4a22">' + city.toUpperCase() + '</text></svg>';
  }

  // Returns a node right away (the folder); swaps in the real picture if the manifest lists one and it loads.
  function heroNode(place) {
    var box = document.createElement("div"); box.className = "ic-hero"; box.setAttribute("data-hero", "missing");
    box.innerHTML = fileMissingSVG(place);
    loadManifest().then(function (m) {
      var f = heroFile(place, m); if (!f) return;
      var img = new Image(); img.alt = "Picture of " + place.city; img.className = "ic-hero-img";
      img.onload = function () { box.innerHTML = ""; box.appendChild(img); box.setAttribute("data-hero", "photo"); };
      img.onerror = function () { /* keep the folder */ };
      img.src = f;
    });
    return box;
  }

  global.LocalNews = { build: build, heroNode: heroNode, fileMissingSVG: fileMissingSVG, heroFile: heroFile, loadManifest: loadManifest, _setManifest: function (m) { manifest = m; } };
})(typeof window !== "undefined" ? window : globalThis);
