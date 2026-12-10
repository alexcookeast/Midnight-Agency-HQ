// Run from the repo root:  node tests/cipher-lab.test.js   (Cipher Lab logic only)
const fs = require("fs"), vm = require("vm"), assert = require("assert");
global.window = global;
for (const f of ["js/minigame-slots.js", "js/cipher-lab.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
const C = CipherLab.core; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
ok(MinigameSlots.has("cipher") && MinigameSlots.list().find(s => s.kind === "cipher").ready, "cipher slot registered and ready");
// the Spycraft Factbook's own worked example must agree with the lab's maths
const sf = fs.readFileSync("js/spycraft-factbook.js", "utf8"); ok(/Caesar Shift Cipher/.test(sf) && /labHook: "cipher"/.test(sf), "Spycraft entry hooks into the cipher lab");
ok(C.caesarEncode("ABC XYZ", 3) === "DEF ABC" && C.caesarDecode("DEF ABC", 3) === "ABC XYZ", "caesar wraps and keeps spaces");
ok(C.caesarDecode(C.caesarEncode("Hello, World", 7), 7) === "HELLO, WORLD", "punctuation untouched, case folded");
ok(C.atbash("ABC") === "ZYX" && C.atbash(C.atbash("SECRET MAP")) === "SECRET MAP", "atbash is its own inverse");
ok(C.WORDS.every(w => /^[A-Z]+$/.test(w)) && C.PHRASES.every(w => /^[A-Z ]+$/.test(w)), "word lists are plain capital letters");
ok(C.WORDS.length >= 30 && new Set(C.WORDS).size === C.WORDS.length, "enough unique words");
for (let l = 1; l <= 7; l++) {
  const s = C.settings(l); ok(["caesar-known", "caesar-unknown", "atbash"].includes(s.mode), "mode L" + l);
  for (let seed = 1; seed <= 120; seed++) {
    const r = C.makeRound(l, seeded(seed * 5 + l)); const flip = r.mode === "atbash";
    ok(r.cipher !== r.plain, "cipher differs from plain: " + r.plain);
    ok(r.mode === s.mode, "round mode follows rank");
    if (!flip) { ok(r.shift >= 1 && r.shift <= s.maxShift, "shift in range"); ok(C.isCorrect(r, r.shift, false), "right dial solves"); ok(!C.isCorrect(r, (r.shift + 1) % 26, false), "wrong dial does not solve"); ok(C.decodeWith(r, 0, false) === r.cipher, "dial 0 shows the cipher"); }
    else { ok(r.shift === null && C.isCorrect(r, 0, true) && !C.isCorrect(r, 0, false), "atbash solved only when flipped"); }
    if (l <= 5) ok(!/ /.test(r.plain), "single words below rank 6");
  }
}
ok(C.settings(1).maxShift < C.settings(3).maxShift, "easy ranks use small shifts");
{ const seen = []; const rng = seeded(9); for (let i = 0; i < C.ROUNDS; i++) { const r = C.makeRound(2, rng, seen); ok(!seen.includes(r.plain), "no repeats in one game"); seen.push(r.plain); } }
ok(C.hint(C.makeRound(1, seeded(1))).indexOf("shift") >= 0 && /first letter/.test(C.hint(C.makeRound(3, seeded(1)))) && /Flip/.test(C.hint(C.makeRound(5, seeded(1)))), "hints per mode");
ok(C.pointsFor(0, false) === 3 && C.pointsFor(1, false) === 2 && C.pointsFor(5, false) === 1 && C.pointsFor(0, true) === 2 && C.pointsFor(9, true) === 1, "points never below 1");
ok(C.starsFor(5, 5) === 2 && C.starsFor(4, 5) === 1 && C.starsFor(3, 5) === 0, "stars");
ok(C.dialRow(0) === "ABCDEFGHIJKLMNOPQRSTUVWXYZ" && C.dialRow(3)[3] === "A" && C.dialRow(3).length === 26, "dial row lines up with the decode");
console.log("cipher-lab: " + n + " checks passed");
