/* Who runs the leg, for the name printed on the ticket. Curated from long-running services, not a live timetable.
 * Names only, no logos or codes. The destination's own carrier is never printed beside a torn country code (it would
 * answer the puzzle), so a pair lists every carrier we know and the ticket takes the first that is not from there;
 * with none left, or for an unlisted pair, it is a carrier based where the journey starts. */
(function (global) {
  "use strict";
  // "cityA cityB" (either direction): airlines flying it
  var ROUTES = {
    "toronto winnipeg": ["Air Canada"], "toronto thunder-bay": ["Porter Airlines"], "toronto new-york": ["Air Canada", "United Airlines"], "toronto mexico-city": ["Aeroméxico", "Air Canada"],
    "toronto london": ["Air Canada", "British Airways"], "toronto dublin": ["Aer Lingus", "Air Canada"], "toronto tokyo": ["Air Canada", "ANA"], "toronto santiago": ["Air Canada"], "toronto reykjavik": ["Icelandair", "Air Canada"], "toronto warsaw": ["LOT Polish Airlines", "Air Canada"],
    "new-york london": ["British Airways", "United Airlines"], "new-york dublin": ["Aer Lingus", "United Airlines"], "new-york reykjavik": ["Icelandair", "United Airlines"], "new-york mexico-city": ["Aeroméxico", "United Airlines"], "new-york santiago": ["LATAM Airlines"],
    "new-york buenos-aires": ["Aerolíneas Argentinas", "United Airlines"], "new-york tokyo": ["Japan Airlines", "United Airlines"], "new-york warsaw": ["LOT Polish Airlines"], "new-york lagos": ["Delta Air Lines", "United Airlines"], "new-york dakar": ["Delta Air Lines"],
    "new-york nairobi": ["Kenya Airways"], "new-york cape-town": ["United Airlines"], "new-york mumbai": ["Air India", "United Airlines"], "new-york auckland": ["Air New Zealand", "United Airlines"],
    "london dublin": ["Aer Lingus", "British Airways"], "london oslo": ["Norwegian", "British Airways"], "london gothenburg": ["British Airways", "SAS"], "london warsaw": ["LOT Polish Airlines", "British Airways"], "london reykjavik": ["Icelandair", "British Airways"],
    "london tokyo": ["Japan Airlines", "British Airways"], "london mumbai": ["British Airways", "Air India"], "london beirut": ["Middle East Airlines", "British Airways"], "london nairobi": ["Kenya Airways", "British Airways"], "london cape-town": ["British Airways"],
    "london lagos": ["British Airways", "Air Peace"], "london marrakesh": ["British Airways", "Royal Air Maroc"], "london mexico-city": ["British Airways", "Aeroméxico"], "london santiago": ["British Airways"], "london buenos-aires": ["British Airways"], "london sydney": ["Qantas", "British Airways"],
    "santiago buenos-aires": ["LATAM Airlines", "Aerolíneas Argentinas"], "santiago mexico-city": ["LATAM Airlines", "Aeroméxico"], "santiago sydney": ["Qantas", "LATAM Airlines"],
    "sydney auckland": ["Qantas", "Air New Zealand"], "sydney wellington": ["Qantas", "Air New Zealand"], "sydney tokyo": ["Qantas", "Japan Airlines"], "auckland wellington": ["Air New Zealand"], "auckland tokyo": ["Air New Zealand", "ANA"],
    "tokyo osaka": ["ANA"], "mumbai nairobi": ["Kenya Airways", "Air India"], "lagos nairobi": ["Kenya Airways"]
  };
  var HOME = { CA: "Air Canada", US: "United Airlines", MX: "Aeroméxico", CL: "LATAM Airlines", PE: "LATAM Airlines", IS: "Icelandair", IE: "Aer Lingus", GB: "British Airways", NO: "Norwegian", SE: "SAS",
    PL: "LOT Polish Airlines", SN: "Air Sénégal", NG: "Air Peace", JP: "ANA", IN: "Air India", LB: "Middle East Airlines", AR: "Aerolíneas Argentinas", KE: "Kenya Airways", ZA: "South African Airways",
    MA: "Royal Air Maroc", AU: "Qantas", NZ: "Air New Zealand" };
  // trains, coaches and boats are named for where they set out from
  var LOCAL = {
    rail: { CA: "VIA Rail", US: "Amtrak", GB: "National Rail", IE: "Irish Rail", NO: "Vy", SE: "SJ", PL: "PKP Intercity", JP: "JR", IN: "Indian Railways", AU: "NSW TrainLink", NZ: "KiwiRail", MA: "ONCF", AR: "Trenes Argentinos", KE: "Kenya Railways" },
    bus: { CA: "Ontario Northland", US: "Greyhound", GB: "National Express", IE: "Bus Éireann", MX: "ADO", CL: "Turbus", AR: "Flecha Bus", PL: "FlixBus", JP: "JR Bus", AU: "Greyhound Australia", NZ: "InterCity", MA: "CTM" },
    ferry: { GB: "Stena Line", IE: "Irish Ferries", NO: "Color Line", SE: "Stena Line", NZ: "Interislander", AU: "Spirit of Tasmania" }
  };
  var ANY = { rail: "Regional Rail", bus: "Regional Coach", ferry: "Coastal Ferries" };
  function forLeg(from, to, mode) {
    from = from || {}; to = to || {};
    if (LOCAL[mode]) return LOCAL[mode][from.iso2] || ANY[mode];
    var own = to.iso2 !== from.iso2 ? HOME[to.iso2] : null;
    var list = ROUTES[from.id + " " + to.id] || ROUTES[to.id + " " + from.id] || [];
    return list.filter(function (a) { return a !== own; })[0] || HOME[from.iso2] || "Local Airways";
  }
  var api = { forLeg: forLeg, ROUTES: ROUTES, HOME: HOME, LOCAL: LOCAL };
  global.Airlines = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
