// Run from the repo root:  node tests/wave62.test.js   (ticket stub evidence: seeded wear, codes, stamp cues, assets)
const assert = require("assert"), fs = require("fs");
const T = require("../js/ticket-stub.js");
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const seen = {};
for (let i = 0; i < 400; i++) {
  const w = T.wear("case-" + i + ":1");
  ok(JSON.stringify(w) === JSON.stringify(T.wear("case-" + i + ":1")), "same seed, same wear");
  ok(w.length >= 1 && w.length <= 2 && new Set(w.map(m => m.name)).size === w.length, "one or two different overlays");
  ok(w.every(m => Math.abs(m.rotate) <= 18 && Math.abs(m.x) <= 15 && Math.abs(m.y) <= 15), "small offsets");
  w.forEach(m => seen[m.name] = true);
}
ok(T.OVERLAYS.every(o => seen[o] && fs.existsSync("assets/grunge/" + o + ".webp")), "all four overlays exist and get used");
ok(T.code("Lima") === "LIM" && T.code("St. John's") === "STJ" && T.code("Bogotá") === "BOG", "origin codes");
ok(T.partial("Montreal") === "M _ _", "partial code");
ok(T.stampCues("America/Lima", "America/New_York", { currencyCode: "USD", language: "English" }, Date.UTC(2026, 11, 28)).join("|") === "USD|English|EST|+0 HRS", "stamp cues");
ok(T.stampCues("America/Lima", "Asia/Kolkata", null, Date.UTC(2026, 11, 28)).pop() === "+10.5 HRS", "half-hour zones");
const fake = legs => ({ fastestPlan: () => ({ legs }) });
ok(T.vehicleFor("a", "b", fake([{ mode: "bus", km: 40 }, { mode: "rail", km: 300 }])) === "rail", "the longest leg names the ticket");
ok(T.vehicleFor("a", "b", fake([{ mode: "ferry", km: 90 }])) === "ferry", "ferry");
ok(T.vehicleFor("a", "b", { fastestPlan: () => null }) === "flight", "no route known: plane");
console.log("wave62 OK -", n, "checks");
