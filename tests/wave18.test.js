// node tests/wave18.test.js (repo root): Wave 18 P1 - wind gating + ambient toggle, clue copy
const fs = require("fs"), assert = require("assert");
global.window = global; const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
require("../js/ambience.js"); const A = Ambience;
ok(!A.enter && !A.setAmbient && !A.layersFor, "no generated city sounds remain");
const src = fs.readFileSync("js/crime-generator.js", "utf8");
ok(!/sneaky stuff/.test(src) && !/scribbled note with night train times/.test(src), "the two awkward clues are rewritten");
ok(/building log says it happened long after closing time/.test(src) && /crumpled timetable with one late-night train circled/.test(src), "and read as grounded deduction leads");
const html = fs.readFileSync("js/command-desk.js", "utf8");
ok(!/"✕ Map"|"✕ Close"/.test(html), "mixed close labels (X map / X Close) are gone");
ok(/"Close"\)/.test(html) && !/id: "dossierBtn"/.test(html), "panels say Close and the duplicate Dossier Brief button is merged away");
console.log("wave18.test.js: " + n + " assertions passed");
