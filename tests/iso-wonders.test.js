const assert = require("assert"), fs = require("fs"), path = require("path"), W = require("../lab/iso-wonders.js");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const named = "fuji kilimanjaro eyjafjallajokull thera crater-lake barringer everest matterhorn torres-del-paine machapuchare vihren zhangjiajie chocolate-hills grand-canyon delicate-arch table-mountain vinicunca iguazu gullfoss nachi lysefjord milford-sound dover giants-causeway barrier-reef galapagos blue-hole blowholes bermuda dead-sea redwoods pantanal valley-of-flowers eye-of-sahara".split(" ");
ok(named.every(id => W.list.some(w => w.id === id)), "every wonder named in the spec");
ok(W.list.length >= 35 && W.list.length <= 45 && new Set(W.list.map(w => w.id)).size === W.list.length, "35 to 45, no repeats: " + W.list.length);
ok(new Set(W.list.map(w => w.kind)).size === 7, "seven archetypes");
const pal = ["top", "lit", "side", "shade"];
ok(Object.values(W.materials).every(m => m.every(c => pal.includes(c))), "materials use only the four tokens");
for (const w of W.list) {
  const a = W.build(w.id), b = W.build(w.id);
  ok(a.items.length > 100 && a.items.every(i => pal.includes(i.fill) && i.pts.every(p => p.every(Number.isFinite))), w.id + " geometry");
  ok(JSON.stringify(a.items) === JSON.stringify(b.items), w.id + " is the same every time");
}
// non-volcanic peaks carry no plume; motion is low-amplitude; everything is still when reduced
const src = fs.readFileSync(path.join(__dirname, "..", "lab", "iso-wonders.js"), "utf8");
const fxOf = id => W.build(id).fx.map(f => f.t);
for (const id of ["everest", "matterhorn", "machapuchare", "vihren", "torres-del-paine", "zhangjiajie", "chocolate-hills", "yosemite"]) ok(!fxOf(id).includes("plume"), id + " has no volcanic plume");
ok(["fuji", "eyjafjallajokull"].every(id => W.list.some(w => w.id === id && w.kind === "Volcanoes and craters")) && fxOf("eyjafjallajokull").includes("plume"), "volcanoes keep theirs");
ok(/Math\.sin\(sec \* 0\.35\) \* 0\.004/.test(src), "gentle swell");
const calls = []; const ctx = new Proxy({}, { get: (t, k) => (...a) => { calls.push(k); }, set: () => true });
const b1 = W.build("blowholes"), t1 = W.place(b1, { x: 0, y: 0, w: 800, h: 500 });
W.animate(ctx, b1, t1, 0); const still = calls.length; calls.length = 0; W.animate(ctx, b1, t1, 3.2);
ok(still > 0 && calls.length > 0, "animate draws");
const size = ["iso-wonders.js", "iso-wonders-lab.html"].reduce((s, f) => s + fs.statSync(path.join(__dirname, "..", "lab", f)).size, 0);
ok(size < 60000, "tens of KB: " + size);
ok(!fs.readFileSync(path.join(__dirname, "..", "sw-manifest.json"), "utf8").includes("lab/"), "lab stays out of the offline bundle");
console.log("iso-wonders: " + n + " checks passed, " + size + " bytes");
