// node tests/wave18d.test.js (repo root): Wave 18 slice C - marks, trait alignment, no spoilers
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class {}; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/minigame-slots.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/open-peeps.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const CE = CaseEngine; CE.setStarterScope(null);
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const mk = seed => { const ctx = { now: 1.8e12, rng: seeded(seed), rankLevel: 5, roster, facts, timeMode: "mission", timeScale: 1, counterOdds: 1 }, st = CE.newState(ctx); return { ctx, st, c: CE.createCase(st, ctx, {}) }; };
// 1. data + trait keys
const cats = S.stylePools.marks.map(m => m.category);
ok(["none", "cheek-scar", "eyebrow-scar", "eye-patch", "freckles"].every(x => cats.includes(x)), "marks pool has none, scars, patch, freckles");
for (const k of ["hairColor", "hairStyle", "eyeColor", "build", "height", "facialHair", "complexion", "mark"]) ok(CE.TRAIT_KEYS.includes(k), "trait key " + k);
// 2. across many cases: every trait has options, the culprit's value is among them, nobody is named in a report
let withMark = 0;
for (let seed = 1; seed <= 40; seed++) {
  const { c } = mk(seed);
  ok(c.suspect && c.suspect.traits && c.suspect.traits.mark, "culprit has a mark value (seed " + seed + ")");
  if ((c.suspect.traits.mark.category || c.suspect.traits.mark) !== "none") withMark++;
  for (const k of CE.TRAIT_KEYS) {
    const o = CE.traitOptions(c, k); ok(o.length >= 1, "options for " + k);
    const say = CE.traitSay(k, "a thin scar on one cheek"); ok(typeof say === "string" && say.length, "traitSay " + k);
  }
  const names = [c.suspect.name, c.suspect.firstName, c.suspect.lastName].filter(x => x && x.length > 2);
  const clueText = JSON.stringify(c.clueBank || c.clues || {});
  for (const nm of names) ok(!clueText.includes(nm), "no name spoiler in clues (seed " + seed + ")");
}
ok(withMark > 0 && withMark < 40, "marks vary across the roster: " + withMark + "/40");
ok(CE.traitSay("mark", "an eye patch") === "wears an eye patch", "patch wording");
ok(/^has a thin scar/.test(CE.traitSay("mark", "thin scar on one cheek")) || /^has /.test(CE.traitSay("mark", "a thin scar on one cheek")), "scar wording");
// 3. old saves: a suspect with no mark still gets a sane value and the portrait recipe tolerates it
{
  const old = { id: "old", appearance: { hairColor: "black", hairStyle: "curly", eyeColor: "brown", facialHair: "goatee", complexion: "fair", build: "slim", height: "tall" } };
  const r = OpenPeeps.recipeFor(old, { state: "idle" }); ok(r.mark === "none", "missing mark falls back to none");
  ok(OpenPeeps.markSvg(r, [[98, 113], [209, 113], 11]) === "", "no mark layer for none");
}
// 4. portrait recipe: marks map, facing and tilt are deterministic and varied
{
  const faces = new Set(), tilts = new Set();
  for (let i = 0; i < 40; i++) { const r = OpenPeeps.recipeFor({ id: "s" + i, appearance: { mark: "eye-patch" } }, { state: "idle" }), r2 = OpenPeeps.recipeFor({ id: "s" + i, appearance: { mark: "eye-patch" } }, { state: "idle" });
    ok(r.facing === r2.facing && r.tilt === r2.tilt, "facing is stable per suspect"); faces.add(r.facing); tilts.add(r.tilt); ok(Math.abs(r.tilt) <= 3, "tilt is slight"); }
  ok(faces.size === 2 && tilts.size > 2, "roster mixes facings and tilts");
  for (const m of ["cheek-scar", "eyebrow-scar", "eye-patch", "freckles"]) ok(OpenPeeps.markSvg({ mark: m }, [[98, 113], [209, 113], 11]).includes('data-mark="' + m + '"'), "svg for " + m);
}
// 5. CSS/UI guards
const css = fs.readFileSync("css/command-desk.css", "utf8"), desk = fs.readFileSync("js/command-desk.js", "utf8");
ok(/ppgasp/.test(css) && /ppdart/.test(css) && /prefers-reduced-motion:reduce\) \{ \.pp-svg \[data-layer="eyes"\]/.test(css), "gasp and eye-dart exist with a reduced-motion off switch");
ok(/pins-paused \.pp-svg/.test(css), "eye dart pauses behind popups");
ok(/mark: "Marks"/.test(desk) && /traitOptions\(c, k\)\.length\) return/.test(desk), "scroller labels marks and skips empty rows");
console.log("wave18d: " + n + " checks passed");
