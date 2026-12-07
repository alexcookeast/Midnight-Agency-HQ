// node tests/wave18.test.js (repo root): Wave 18 P1 - wind gating + ambient toggle, clue copy
const fs = require("fs"), assert = require("assert");
global.window = global; const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
require("../js/ambience.js"); const A = Ambience;
ok(A.WINDY && A.WINDY.polar && A.WINDY.desert && A.WINDY.sea && !A.WINDY.city && !A.WINDY.forest && !A.WINDY.tropic, "the wind/surf bed belongs only to polar, desert and harbour places");
ok(A.levels({ enabled: true, music: true, bed: true, ambient: true, speaking: false }).bed > 0, "ambient noise on: the bed plays");
ok(A.levels({ enabled: true, music: true, bed: true, ambient: false, speaking: false }).bed === 0, "ambient noise off: the bed is silent");
ok(A.levels({ enabled: true, music: true, bed: true, ambient: false, speaking: false }).music > 0, "...but the music is untouched");
ok(A.setAmbient(false) === false && A.ambientOn() === false && store.ma_ambient_noise === "off", "the ambient toggle is remembered");
ok(A.setAmbient(true) === true && A.ambientOn(), "and turns back on");
const src = fs.readFileSync("js/crime-generator.js", "utf8");
ok(!/sneaky stuff/.test(src) && !/scribbled note with night train times/.test(src), "the two awkward clues are rewritten");
ok(/building log says it happened long after closing time/.test(src) && /crumpled timetable with one late-night train circled/.test(src), "and read as grounded deduction leads");
const html = fs.readFileSync("js/command-desk.js", "utf8");
ok(!/"✕ Map"|"✕ Close"/.test(html), "mixed close labels (X map / X Close) are gone");
ok(/"Close"\)/.test(html) && !/id: "dossierBtn"/.test(html), "panels say Close and the duplicate Dossier Brief button is merged away");
console.log("wave18.test.js: " + n + " assertions passed");
