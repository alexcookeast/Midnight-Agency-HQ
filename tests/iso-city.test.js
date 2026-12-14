const assert = require("assert"), I = require("../lab/iso-city.js"), H = require("../lab/landmarks-iso.js");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
// ground rotation: turning a footprint keeps it a rotated rectangle on the ground, never a screen-space shear
const p = I.project3D(10, 0, 5, Math.PI / 2, 100, 200);
ok(Math.abs(p[0] - (100 - 10 * I.ISO_X)) < 1e-9 && Math.abs(p[1] - (200 + 5 - 5)) < 1e-9, "project3D rotates in ground space");
ok(I.mulberry32(7)() === I.mulberry32(7)(), "seeded");
ok(Object.keys(H).length === 57, "57 heroes: 34 world, 22 French, and the Eiffel Tower");
ok(Object.values(H).every(h => h.faces.every(f => f.t === "slate" || f.t === "parch")) && Object.keys(I.TONES).join() === "slate,parch", "one palette");
for (const [id, h] of Object.entries(H)) {
  ok(h.faces.length && h.faces.every(f => f.v.every(i => h.vertices[i])), id + " faces point at vertices");
  ok(["front", "rear", "left", "right", "approach"].every(k => h.anchors[k]), id + " anchors");
  for (const tier of [1, 2, 3]) for (let seed = 1; seed <= 60; seed++) {
    const c = I.cluster({ seed, tier, hero: h }), b = c.buildings;
    assert.ok(c.clean && b.length === I.TIERS[tier].count && b.length >= 5 && b.length <= 10, id + " count " + seed);
    b.forEach((x, i) => {
      assert.ok(I.rectDistance(x.x, x.y, h.footprint.w, h.footprint.d, h.yaw) >= I.radius(x) + I.GAP - 0.02, id + " hero overlap " + seed);
      b.slice(i + 1).forEach(y => assert.ok(Math.hypot(x.x - y.x, x.y - y.y) >= I.radius(x) + I.radius(y) + I.GAP - 0.02, id + " overlap " + seed));
      assert.ok(!I.covers(x, h), id + " a building hides the landmark " + seed);
      assert.ok(x.core ? x.yaw === 0 : Math.abs(x.yaw) <= 1.4, "yaw " + seed);
    });
    n++;
  }
}
const sig = s => JSON.stringify(I.cluster({ seed: s, tier: 3, hero: H["big-ben"] }));
ok(sig(5) === sig(5) && new Set(Array.from({ length: 50 }, (_, i) => sig(i))).size === 50, "repeatable, and every re-roll differs");
ok(I.lod(1) === "none" && I.lod(3) === "hero" && I.lod(5) === "full", "zoom gating");
console.log("iso-city: " + n + " checks passed");
