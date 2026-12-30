/* Ticket stub evidence: a boarding pass whose right-hand stub holds ONE clue, worn by 1-2 seeded grunge overlays.
 * render({ stubMode: "stamp"|"landmark"|"fragment"|"code", seed, origin: { city }, vehicle, operator, date, flagSrc, code, extras, stamp, partial })
 * Nothing is taken from the suspect, and the destination's name is never put on the ticket (not even hidden under the wear).
 * The same seed always gives the same wear. */
(function (global) {
  "use strict";
  var OVERLAYS = ["coffee-ring", "ink-smudge", "water-bleed", "paper-crease"];
  // how strong each may be, and how big across the ticket (px), so a ring is cup-sized and a wash is a spill
  var STRENGTH = { "coffee-ring": .6, "ink-smudge": .24, "water-bleed": .42, "paper-crease": .75 };
  var SIZE = { "coffee-ring": [120, 160], "ink-smudge": [180, 230], "water-bleed": [200, 260], "paper-crease": [250, 320] };
  var MODES = ["stamp", "landmark", "fragment", "code"];
  // the printed words for each way of travelling: title, then the labels for number, berth and seat/gate
  var KINDS = {
    flight: { title: "Boarding pass", labels: ["Flight", "Gate", "Seat"] },
    rail: { title: "Rail ticket", labels: ["Train", "Car", "Seat"] },
    ferry: { title: "Boarding stub", labels: ["Vessel", "Deck", "Gate"] },
    bus: { title: "Ticket stub", labels: ["Coach", "Bay", "Seat"] }
  };

  function hash(s) { var h = 2166136261, i; s = String(s); for (i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
  function rng(seed) { var a = hash(seed); return function () { a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // x, y are the centre of the mark as % of the ticket: around the perforation (66%), high or low, never boxed in the stub
  function wear(seed) {
    var r = rng(seed), left = OVERLAYS.slice(), out = [], n = r() < .5 ? 1 : 2;
    while (out.length < n) {
      var name = left.splice(Math.floor(r() * left.length), 1)[0], s = SIZE[name], top = r() < .5;
      out.push({ name: name, rotate: Math.round(r() * 60 - 30), x: Math.round(58 + r() * 20), y: Math.round(top ? 4 + r() * 28 : 68 + r() * 28), size: Math.round(s[0] + r() * (s[1] - s[0])), opacity: STRENGTH[name] });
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
    var mode = best && KINDS[best.mode] ? best.mode : "flight";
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
  // the third letter is lost under soaked ink; it is never drawn, so it cannot be read or found in the page
  function blot(seed) {
    var r = rng(seed + "blot"), layers = [], i, b = el("span", "tk-blot");
    var soak = function (w, h, x, y, alpha, core) { layers.push("radial-gradient(ellipse " + w + "% " + h + "% at " + x + "% " + y + "%, rgba(15,23,42," + alpha.toFixed(2) + ") " + core + "%, rgba(15,23,42,0) 100%)"); };
    for (i = 0; i < 7; i++) soak(Math.round(12 + r() * 20), Math.round(10 + r() * 18), Math.round(18 + r() * 64), Math.round(22 + r() * 56), .35 + r() * .4, 35);
    soak(52, 14, 56, Math.round(40 + r() * 24), .5, 20);        // the drag of a wet thumb
    soak(40, 38, 44, 50, .72, 25);                              // where most of the ink pooled
    b.style.backgroundImage = layers.join(","); b.style.transform = "rotate(" + Math.round(r() * 30 - 15) + "deg)";
    b.setAttribute("aria-hidden", "true");
    return b;
  }
  // the everyday small print, made up from the seed (the operator's name comes from js/airlines.js)
  function details(seed, vehicle, date) {
    var r = rng(seed + "print"), words = KINDS[vehicle].labels;
    var day = date ? new Date(date) : new Date(Date.UTC(2026, 11, 1 + Math.floor(r() * 28), 12));
    var number = String(100 + Math.floor(r() * 900)), berth = String(1 + Math.floor(r() * 12)), seat = (1 + Math.floor(r() * 30)) + "ABCDEF".charAt(Math.floor(r() * 6));
    return [[words[0], number], ["Date", day.toLocaleDateString("en-GB", { day: "numeric", month: "short" })], [words[1], berth], [words[2], words[2] === "Gate" ? String(1 + Math.floor(r() * 24)) : seat]];
  }
  // [symbol that cannot be mistaken for another country's, units per US dollar]
  var MONEY = { CAD: ["C$", 1.4], USD: ["US$", 1], MXN: ["Mex$", 18], CLP: ["CLP$", 950], ISK: ["ISK ", 138], EUR: ["\u20ac", .92], GBP: ["\u00a3", .79], NOK: ["NOK ", 11], SEK: ["SEK ", 10.5], PLN: ["z\u0142 ", 4], XOF: ["CFA ", 600], XAF: ["FCFA ", 600], NGN: ["\u20a6", 1500], JPY: ["\u00a5", 150], INR: ["\u20b9", 84], LBP: ["LBP ", 89500], ARS: ["AR$", 1000], ZAR: ["R ", 18], KES: ["KSh ", 129], MAD: ["MAD ", 10], AUD: ["A$", 1.55], NZD: ["NZ$", 1.7], AED: ["AED ", 3.67], AMD: ["AMD ", 390], CHF: ["CHF ", .88], CNY: ["CN\u00a5", 7.2], ILS: ["\u20aa", 3.7], IQD: ["IQD ", 1310], IRR: ["IRR ", 420000], LRD: ["L$", 190], LYD: ["LYD ", 4.8], SZL: ["E ", 18] };
  function fare(currencyCode, seed) {
    var m = MONEY[currencyCode] || [currencyCode + " ", 1], raw = (350 + rng(seed + "fare")() * 1150) * m[1];
    var step = Math.pow(10, Math.max(1, Math.floor(Math.log10(raw)) - 2));
    return m[0] + (Math.round(raw / step) * step).toLocaleString("en-US");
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
    var vehicle = KINDS[o.vehicle] ? o.vehicle : "flight", title = KINDS[vehicle].title;
    if (global.RoutePlotter) glyph.innerHTML = global.RoutePlotter.icon(vehicle);
    var print = details(o.seed, vehicle, o.date), operator = o.operator || "Local Airways";
    var main = el("div", "tk-main", [
      el("div", "tk-head", [glyph, el("b", null, operator), el("span", null, title)]),
      el("div", "tk-body", [
        el("div", "tk-from", [el("small", null, "From"), el("b", null, code(o.origin.city)), el("span", null, o.origin.city)]),
        el("div", "tk-meta", print.map(function (x) { return el("div", null, [el("small", null, x[0]), el("b", null, x[1])]); }))
      ]),
      barcode(o.seed)
    ]);
    var stub = el("div", "tk-stub", [el("small", null, "To"), clue(o)]);
    var t = el("div", "tk", [main, stub]);
    marks.forEach(function (m) {
      var i = el("img", "tk-grunge"); i.src = "assets/grunge/" + m.name + ".webp"; i.alt = ""; i.setAttribute("aria-hidden", "true");
      i.style.opacity = m.opacity; i.style.width = i.style.height = m.size + "px"; i.style.left = m.x + "%"; i.style.top = m.y + "%";
      i.style.transform = "translate(-50%,-50%) rotate(" + m.rotate + "deg)";
      t.appendChild(i);
    });
    t.setAttribute("role", "group"); t.setAttribute("aria-label", title + " from " + o.origin.city + ". Where it goes is smudged.");
    t.setAttribute("data-mode", mode); t.setAttribute("data-vehicle", vehicle);
    return el("div", "tk-wrap", t);
  }

  var api = { render: render, wear: wear, code: code, partial: partial, vehicleFor: vehicleFor, KINDS: KINDS, fare: fare, MONEY: MONEY, stampCues: stampCues, OVERLAYS: OVERLAYS, MODES: MODES };
  global.TicketStub = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
