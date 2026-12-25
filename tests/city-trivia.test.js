// node tests/city-trivia.test.js : every case city has its own facts
const assert = require("assert"); global.window = global;
require("../js/world-factbook.js"); require("../js/city-trivia.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
for (const p of WorldFactbook.PLACES) { const f = CityTrivia.get(p.id); ok(f.length >= 6 && new Set(f).size === f.length && f.every(s => s.length <= 120), p.id + " has six short, different facts"); }
require("../js/treasures.js");
for (const x of Treasures.LIST) ok(CityTrivia.get(x.placeId || x[4]).length >= 3, (x.placeId || x[4]) + " has facts");
console.log("city-trivia.test.js: " + n + " assertions passed");
