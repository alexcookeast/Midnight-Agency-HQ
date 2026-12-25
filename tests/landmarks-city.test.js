// node tests/landmarks-city.test.js : a sight clue must be true of the destination city
const assert = require("assert"); global.window = global;
require("../js/world-factbook.js"); require("../js/landmarks.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const names = (iso, city) => Landmarks.forPlace(iso, city).map(e => e.name);
ok(!names("US", "New York").includes("the Grand Canyon") && !names("US", "New York").includes("the Golden Gate Bridge"), "New York gets no far-off sights");
ok(names("US", "New York").includes("the Statue of Liberty"), "New York keeps its own sight");
ok(!names("US", "Duluth").length && !names("US", "Anchorage").length, "no US sight is true of Duluth or Anchorage");
ok(!names("IN", "Mumbai").includes("the Taj Mahal") && names("IN", "Mumbai").length, "Mumbai: customs only");
for (const p of WorldFactbook.PLACES) for (let r = 0; r < 1; r += 0.05) {
  const e = Landmarks.pick(p.iso2, () => r, p.city);
  ok(!e || !e.near || e.near.includes(p.city), p.city + " got " + (e && e.name));
}
console.log("landmarks-city.test.js: " + n + " assertions passed");
