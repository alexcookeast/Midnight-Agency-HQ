// node tests/map-smooth.test.js  (from the repo root): rounded-vector map geometry (js/map-smooth.js) and how MapGeo uses it
const fs = require("fs"), vm = require("vm"), assert = require("assert"); global.window = global; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const MS = require("../js/map-smooth.js");

// ---- ringArea
ok(MS.ringArea([[0, 0], [4, 0], [4, 3], [0, 3]]) === 12, "ringArea of a 4x3 box");
ok(MS.ringArea([[0, 0], [0, 3], [4, 3], [4, 0]]) === 12, "ringArea ignores winding");

// ---- denoise: a straight edge with sawtooth wiggles collapses, the big corners stay
const saw = []; for (let i = 0; i <= 40; i++) saw.push([i, i % 2 ? 0.05 : 0]);          // 41 points along y = 0, teeth 0.05 tall
const box = saw.concat([[40, 20], [0, 20]]);
const d1 = MS.denoise(box, 0.5);
ok(d1.length < box.length / 4, "sawtooth vertices are removed (" + box.length + " -> " + d1.length + ")");
ok([[0, 0], [40, 0], [40, 20], [0, 20]].every(c => d1.some(p => Math.hypot(p[0] - c[0], p[1] - c[1]) < 0.06)), "the four big corners survive");
ok(Math.abs(MS.ringArea(d1) - 800) < 5, "area is preserved to a few percent (" + MS.ringArea(d1).toFixed(1) + ")");
ok(MS.denoise(box, 0).length === box.length, "a zero threshold changes nothing");
const tri = [[0, 0], [10, 0], [5, 8]]; ok(MS.denoise(tri, 1e9).length === 3, "a tiny ring is never cut below its own vertices");
const sq = [[0, 0], [10, 0], [10, 10], [0, 10]]; ok(MS.denoise(sq, 1e9).length === 4, "never fewer than 4 vertices");
ok(MS.denoise(box, 0.5).every(p => box.includes(p)), "denoise only drops vertices, it never invents new ones");

// ---- roundedPath: closed, curved at corners, long straight edges stay straight
const rp = MS.roundedPath([[0, 0], [100, 0], [100, 100], [0, 100]], 5, 1);
ok(/^M[\d. ]+L/.test(rp) && /Z$/.test(rp), "starts with M and closes with Z");
ok((rp.match(/Q/g) || []).length === 4, "one quadratic fillet per corner");
ok(/L95\.0 0\.0Q100\.0 0\.0 100\.0 5\.0/.test(rp), "the fillet starts r before the corner and ends r after it");
const rs = MS.roundedPath([[0, 0], [1, 0], [1, 1], [0, 1]], 5, 2);
ok(/Q1\.00 0\.00 1\.00 0\.50/.test(rs), "on a short edge the fillet shrinks to half the segment");
ok(MS.roundedPath([[0, 0], [1, 1]], 1) === "", "fewer than 3 vertices gives an empty path");
ok(!/NaN|Infinity/.test(MS.roundedPath([[0, 0], [0, 0], [3, 0], [3, 3]], 1, 1)), "a repeated vertex never produces NaN");
// no point of the rounded path leaves the polygon's bounding box
const nums = rp.match(/-?\d+\.\d+/g).map(Number); ok(Math.min(...nums) >= 0 && Math.max(...nums) <= 100, "rounding stays inside the box");

// ---- MapGeo: the live outlines
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
vm.runInThisContext(fs.readFileSync("js/map-smooth.js", "utf8"), { filename: "js/map-smooth.js" });
vm.runInThisContext(fs.readFileSync("js/map-geo.js", "utf8"), { filename: "js/map-geo.js" });
global.fetch = u => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(fs.readFileSync(String(u), "utf8"))) });
(async () => {
  const land = await MapGeo.load(); const by = {}; land.forEach(c => { by[c.key] = c; });
  ok(land.length >= 230 && land.every(c => /^M/.test(c.d) && /Z$/.test(c.d)), "every country has a path (" + land.length + ")");
  ok(land.every(c => !/NaN|Infinity/.test(c.d)), "no NaN in any path");
  ok(by.FR.d.includes("Q") && by.US.d.includes("Q"), "outlines are curved");
  // tiny islands: left out at world zoom, but a country that is only tiny islands keeps its biggest one so it can still be tapped
  const rings = c => (c.d.match(/M/g) || []).length;
  ok(rings(by.GB) < by.GB.rings.length, "the world path leaves out tiny islands (GB " + rings(by.GB) + " of " + by.GB.rings.length + " rings)");
  ok(rings(by.GB) >= 1 && by.GB.rings.length > 1, "the main island stays");
  ["MT", "SG", "BH", "MV"].forEach(k => { if (by[k]) ok(rings(by[k]) >= 1, k + " keeps one ring so it can be tapped"); });
  const totalQ = land.reduce((a, c) => a + (c.d.match(/Q/g) || []).length, 0), totalPts = land.reduce((a, c) => a + c.rings.reduce((b, r) => b + r.length / 2, 0), 0);
  ok(totalQ < totalPts * 0.7, "the world path has fewer vertices than the source (" + totalQ + " of " + totalPts + ")");
  ok(by.FR.rings.length && by.FR.bb && by.FR.rbb.length === by.FR.rings.length, "the land mask data (rings, boxes) is untouched");
  // neighbour tones
  ok(land.every(c => [0, 1, 2, 3].includes(c.tone)), "every country has a tone 0-3");
  const pairs = [["FR", "DE"], ["FR", "ES"], ["DE", "PL"], ["DE", "AT"], ["US", "CA"], ["US", "MX"], ["BR", "AR"], ["CN", "IN"], ["CN", "RU"], ["RU", "KZ"], ["SA", "IQ"], ["EG", "LY"], ["NG", "NE"], ["TR", "GR"]];
  pairs.forEach(([a, b]) => { if (by[a] && by[b]) ok(by[a].tone !== by[b].tone, a + " and " + b + " are neighbours and get different fills"); });
  const warm = land.filter(c => c.tone % 2 === 0).length; ok(warm > land.length * 0.3 && warm < land.length * 0.7, "warm and cool fills are both common (" + warm + " warm of " + land.length + ")");
  console.log("map-smooth.test.js: " + n + " assertions passed");
})().catch(e => { console.error(e); process.exit(1); });
