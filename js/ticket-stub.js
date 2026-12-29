/* Ticket stub evidence: a boarding pass whose right-hand stub holds ONE clue, worn by 1-2 seeded grunge overlays.
 * render({ stubMode: "stamp"|"landmark"|"fragment", seed, origin: { city }, vehicle, flagSrc, stamp: [..], partial, icon })
 * Nothing is taken from the suspect, and the destination's name is never put on the ticket (not even hidden under the wear).
 * The same seed always gives the same wear. */
(function (global) {
  "use strict";
  var OVERLAYS = ["coffee-ring", "ink-smudge", "water-bleed", "paper-crease"];
  // how strong each may be: low enough that the clue underneath still reads
  var STRENGTH = { "coffee-ring": .7, "ink-smudge": .34, "water-bleed": .5, "paper-crease": .8 };
  var MODES = ["stamp", "landmark", "fragment", "code"];
  var NAMES = { flight: "Boarding pass", rail: "Train ticket", bus: "Bus ticket", ferry: "Ferry ticket" };

  function hash(s) { var h = 2166136261, i; s = String(s); for (i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
  function rng(seed) { var a = hash(seed); return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function wear(seed) {
    var r = rng(seed), left = OVERLAYS.slice(), out = [], n = r() < .5 ? 1 : 2;
    while (out.length < n) {
      var name = left.splice(Math.floor(r() * left.length), 1)[0];
      out.push({ name: name, rotate: Math.round(r() * 36 - 18), x: Math.round(r() * 16 - 8), y: Math.round(r() * 16 - 8), scale: Math.round(140 + r() * 45) / 100, opacity: STRENGTH[name] });
    }
    return out;
  }
  function letters(city) { return String(city || "").normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase(); }
  function code(city) { return letters(city).slice(0, 3); }                     // game code from the city name, not a real airport code
  function partial(city) { return letters(city).charAt(0) + " _ _"; }

  // How you would really get there: the mode that covers the most ground on the fastest chain. Looked up from a fixed
  // hour of the day, so reopening the ticket never changes it.
  var found = {};                                  // the search is slow on a small tablet and the city card redraws often
  function vehicleFor(fromId, toId, TN) {
    var key = TN ? null : fromId + ">" + toId;
    if (key && found[key]) return found[key];
    TN = TN || global.TransitNetwork;
    var best = null;
    try {
      var plan = TN.fastestPlan(fromId, toId, 9 * 60);
      plan.legs.forEach(function (l) { if (!best || l.km > best.km) best = l; });
    } catch (e) {}
    var mode = best && NAMES[best.mode] ? best.mode : "flight";
    if (key && best) found[key] = mode;
    return mode;
  }

  function zone(tz, at) {
    var p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", timeZoneName: "short" }).formatToParts(at), v = {};
    p.forEach(function (x) { v[x.type] = x.value; });
    return { name: v.timeZoneName, offset: (Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute) - Math.floor(at / 60000) * 60000) / 3600000 };
  }
  // currency, language, time zone and hours ahead or behind: never a flag, never a name of a place
  function stampCues(originTz, destTz, facts, at) {
    var out = [];
    if (facts && facts.currencyCode) out.push(facts.currencyCode);
    if (facts && facts.language) out.push(facts.language);
    try {
      var t = at == null ? Date.now() : +at, a = zone(originTz, t), b = zone(destTz, t), d = b.offset - a.offset;
      out.push(b.name, (d < 0 ? "-" : "+") + Math.abs(d) + " HRS");
    } catch (e) {}
    return out;
  }

  function el(tag, cls, kids) {
    var n = document.createElement(tag); if (cls) n.className = cls;
    [].concat(kids == null ? [] : kids).forEach(function (k) { if (k != null) n.appendChild(typeof k === "string" ? document.createTextNode(k) : k); });
    return n;
  }
  function barcode(seed) {
    var r = rng(seed + "bars"), box = el("div", "tk-bars"), i;
    box.setAttribute("aria-hidden", "true");
    for (i = 0; i < 34; i++) { var b = el("i"); b.style.flexGrow = 1 + Math.floor(r() * 3); box.appendChild(b); }
    return box;
  }
  // the third letter is lost under an ink blot; it is never drawn, so it cannot be read or found in the page
  function blot(seed) {
    var r = rng(seed + "blot"), pts = [], i, b = el("span", "tk-blot");
    for (i = 0; i < 16; i++) { var a = i / 16 * Math.PI * 2, d = 36 + r() * 14; pts.push((50 + Math.cos(a) * d).toFixed(1) + "% " + (50 + Math.sin(a) * d).toFixed(1) + "%"); }
    b.style.clipPath = "polygon(" + pts.join(",") + ")"; b.style.transform = "rotate(" + Math.round(r() * 30 - 15) + "deg)";
    b.setAttribute("aria-hidden", "true");
    return b;
  }
  // the everyday small print of a boarding pass, made up from the seed: none of it says where the journey goes
  var CARRIER = { flight: ["Midnight Air", "MA", "Flight", "Gate"], rail: ["Midnight Rail", "MR", "Train", "Platform"], bus: ["Midnight Coach", "MC", "Bus", "Bay"], ferry: ["Midnight Ferries", "MF", "Sailing", "Dock"] };
  function details(seed, vehicle, date) {
    var r = rng(seed + "print"), c = CARRIER[vehicle] || CARRIER.flight;
    var day = date ? new Date(date) : new Date(Date.UTC(2026, 11, 1 + Math.floor(r() * 28), 12));
    return { carrier: c[0], rows: [[c[2], c[1] + " " + (100 + Math.floor(r() * 900))], ["Date", day.toLocaleDateString("en-GB", { day: "numeric", month: "short" })], [c[3], String(1 + Math.floor(r() * 24))], ["Seat", (1 + Math.floor(r() * 30)) + "ABCDEF".charAt(Math.floor(r() * 6))]] };
  }
  function clue(o) {
    if (o.stubMode === "stamp") return el("div", "tk-seal", (o.stamp || []).map(function (s) { return el("span", null, s); }));
    if (o.stubMode === "code") return el("div", "tk-clue", [
      el("div", "tk-code", [String(o.code || ""), blot(o.seed)]),
      el("div", "tk-extras", (o.extras || []).map(function (x) { return el("div", null, [el("small", null, x.label), el("b", null, x.value)]); }))
    ]);
    if (o.stubMode === "landmark") return el("div", "tk-partial", o.partial);
    var img = el("img", "tk-flag"); img.src = o.flagSrc; img.alt = "Flag of the next stop";
    return img;
  }
  function render(o) {
    var mode = MODES.indexOf(o.stubMode) >= 0 ? o.stubMode : "fragment", marks = wear(o.seed);
    o = Object.assign({}, o, { stubMode: mode });
    var glyph = el("span", "tk-vehicle");
    glyph.setAttribute("aria-hidden", "true");
    var vehicle = NAMES[o.vehicle] ? o.vehicle : "flight";
    if (global.RoutePlotter) glyph.innerHTML = global.RoutePlotter.icon(vehicle);
    var print = details(o.seed, vehicle, o.date);
    var main = el("div", "tk-main", [
      el("div", "tk-head", [glyph, el("b", null, print.carrier), el("span", null, NAMES[vehicle])]),
      el("div", "tk-body", [
        el("div", "tk-from", [el("small", null, "From"), el("b", null, code(o.origin.city)), el("span", null, o.origin.city)]),
        el("div", "tk-meta", print.rows.map(function (x) { return el("div", null, [el("small", null, x[0]), el("b", null, x[1])]); }))
      ]),
      barcode(o.seed)
    ]);
    var stub = el("div", "tk-stub", [el("small", null, "To"), clue(o)]);
    marks.forEach(function (m) {
      var i = el("img", "tk-grunge"); i.src = "assets/grunge/" + m.name + ".webp"; i.alt = ""; i.setAttribute("aria-hidden", "true");
      i.style.opacity = o.stubMode === "code" ? Math.min(1, m.opacity * 1.5) : m.opacity;   // a code survives heavier wear than a flag i.style.transform = "translate(" + m.x + "%," + m.y + "%) rotate(" + m.rotate + "deg) scale(" + m.scale + ")";
      stub.appendChild(i);
    });
    var t = el("div", "tk", [main, stub]);
    t.setAttribute("role", "group"); t.setAttribute("aria-label", NAMES[vehicle] + " from " + o.origin.city + ". Where it goes is smudged.");
    t.setAttribute("data-mode", mode); t.setAttribute("data-vehicle", vehicle);
    return el("div", "tk-wrap", t);
  }

  var api = { render: render, wear: wear, code: code, partial: partial, vehicleFor: vehicleFor, stampCues: stampCues, OVERLAYS: OVERLAYS, MODES: MODES };
  global.TicketStub = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
