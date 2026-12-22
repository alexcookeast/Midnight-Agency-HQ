// Wave 21 unit checks: city badge geometry, removed field notes, one case-file email, emoji-free UI source.
const assert = require("assert"); const fs = require("fs"); const path = require("path"); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
global.window = global; global.self = global; const root = path.resolve(__dirname, "..");
const FX = require(path.join(root, "js/map-fx.js")); const M = global.MapFx || FX;
// Wave 22: skylines have no circle; the building count follows the city tier (small 2-3, mid 5-6, metro 8-10; tablet 2 / 4 / 6)
const RANGE = { desk: { small: [2, 3], mid: [5, 6], metro: [8, 10] }, tablet: { small: [2, 2], mid: [4, 4], metro: [6, 6] } };
for (const tier of ["tablet", "desk"]) for (const size of ["small", "mid", "metro"]) for (const id of ["tokyo", "paris", "cairo", "ottawa", "lima", "oslo", "perth"]) {
  const b = M.badgeBuildings(id, tier, size), r = RANGE[tier][size]; ok(b.length >= r[0] && b.length <= r[1], tier + " " + size + " " + id + " has " + r.join("-") + " buildings (" + b.length + ")");
  ok(b.every(x => x.height > 0 && x.top < x.bottom), "every building stands on the ground line"); ok(JSON.stringify(b) === JSON.stringify(M.badgeBuildings(id, tier, size)), "deterministic");
}
ok(M.sizeTier({ tier: 1 }) === "metro" && M.sizeTier({ tier: 2 }) === "mid" && M.sizeTier({ tier: 4 }) === "small" && M.sizeTier({ isHub: true }) === "metro" && M.sizeTier({}) === "mid", "city size tiers come from the map-city tier or the hub flag");
require(path.join(root, "js/spycraft-factbook.js")); const SF = global.SpycraftFactbook;
ok(SF.ENTRIES.length >= 5 && !SF.ENTRIES.some(e => /corroborat|syndicate/i.test(e.id + e.title)), "Corroborating Clues and Syndicate Rings notes are gone");
ok(SF.getEntries("ciphers").length >= 5, "cipher notes remain for the Labs ? help");
const strip = s => s.replace(/\/\/.*$/gm, "");
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{2604}\u{260E}\u{2614}\u{2615}\u{2693}\u{26A0}-\u{26FF}\u{2702}-\u{2705}\u{2708}-\u{270D}\u{270F}\u{2728}\u{2744}\u{2747}\u{274C}\u{274E}\u{2753}-\u{2757}\u{2764}\u{2B50}\u{FE0F}]/u;
for (const f of ["command-desk", "call-ui", "command-map", "intel-card", "counter-ui", "finale-ui", "local-news", "agent-roster"]) ok(!EMO.test(strip(fs.readFileSync(path.join(root, "js", f + ".js"), "utf8"))), f + ".js has no emoji");
const man = JSON.parse(fs.readFileSync(path.join(root, "sw-manifest.json"), "utf8")); ok(man.bytes < 45 * 1024 * 1024, "sw-manifest under 45 MB (raised for the Wave 44 music)");
console.log("wave21.test.js: " + n + " checks OK");
