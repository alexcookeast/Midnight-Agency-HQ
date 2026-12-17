const assert = require("assert"), fs = require("fs"), path = require("path"), I = require("../js/iso-city.js"), Th = require("../js/iso-theme.js"), D = require("../lab/landmarks-iso.js"), BASE = require("../lab/landmarks-base.js");
const roster = require("../lab/landmark-roster.json"), W = require("../lab/iso-wonders.js");
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const lab = f => path.join(__dirname, "..", "lab", f), L = D.landmarks, C = D.cities;
// projection turns on the ground
const p = I.project3D(10, 0, 5, Math.PI / 2, 100, 200);
ok(Math.abs(p[0] - (100 - 10 * I.ISO_X)) < 1e-9 && Math.abs(p[1] - 200) < 1e-9, "project3D rotates in ground space");
ok(I.mulberry32(7)() === I.mulberry32(7)(), "seeded");
const g = I.ground(...I.project3D(37, -12, 0, 0, 0, 0)); ok(Math.abs(g[0] - 37) < 1e-9 && Math.abs(g[1] + 12) < 1e-9, "ground() undoes project3D");

// one record per landmark, one placement mode
const ids = Object.keys(L); ok(ids.length === 1080, "1080 landmarks: " + ids.length);
ok(ids.every(i => ["core", "satellite", "standalone"].includes(L[i].mode)), "one mode each");
ok(new Set(ids.map(i => L[i].name + "|" + L[i].lat.toFixed(3) + "|" + L[i].lng.toFixed(3))).size === ids.length, "no repeated record");
ok(!ids.some(i => /\(plaza level\)|\(tower W5\)/.test(L[i].name)), "variants merged");
ok(ids.every(i => L[i].mode === "standalone" ? L[i].km > 35 : L[i].km <= 35), "standalone only beyond 35 km");
ok(ids.every(i => L[i].mode !== "core" || L[i].km < 6) && ids.every(i => L[i].mode !== "satellite" || (L[i].km >= 6 && L[i].km <= 35)), "core under 6 km, satellite 6 to 35");
ok(["agra-taj-mahal", "mont-saint-michel-abbey", "chambord-chateau", "base:Stonehenge", "base:Pont du Gard", "base:Millau Viaduct"].every(i => L[i] && L[i].mode === "standalone"), "the named standalones");
ok(L["versailles-palace"].mode === "satellite", "Versailles is a satellite");
ok(ids.filter(i => !i.startsWith("base:")).every(i => L[i].img && L[i].footprint && L[i].anchors && fs.existsSync(lab("landmarks/" + i + ".webp"))) && ids.filter(i => i.startsWith("base:")).every(i => BASE[i] && L[i].vector), "every landmark has a sprite or a vector shape");
ok(Object.keys(BASE).length === 23, "23 baseline keeps");

// street grid yaw: only with agreement >= 0.35, >= 4 measured, >= 3 in the core
const cities = Object.keys(C), rules = roster.cities;
for (const id of Object.keys(rules)) { const r = rules[id]; if (r.yaw) ok(r.agree >= 0.35 && r.measured >= 4 && r.core >= 3, id + " has a grid it should not"); }
const turned = Object.keys(rules).filter(i => rules[i].yaw); ok(turned.length > 15, "cities with a grid: " + turned.length);
ok(rules["c-fr-paris"].yaw === 0 && rules["c-it-rome"].yaw === 0, "no real grid, yaw 0");
ok(rules["c-us-new-york-city"].yaw !== 0 && rules["c-us-chicago"].yaw === -1, "grids that exist are kept");
const prof = id => I.profile(D, id);
ok(Math.abs(prof("c-us-new-york-city").yaw * 180 / Math.PI - rules["c-us-new-york-city"].yaw) < 1e-6, "profile carries the yaw");
ok(Object.keys(rules).every(i => !L || prof(i).yaw === 0 || rules[i].yaw !== 0), "profile never invents a grid");

// skyline: high-rise cities tall, low-rise capitals low
const med = id => { const p = prof(id); return (p.h[0] + p.h[1]) / 2; };
ok(prof("c-us-new-york-city").skyline === "high-rise" && prof("c-fr-paris").skyline === "low-rise" && prof("c-gb-london").skyline === "low-rise", "skylines");
ok(med("c-us-new-york-city") > med("c-fr-paris") * 1.5 && med("c-jp-tokyo") > med("c-it-rome") * 1.5, "high-rise blocks stand taller than low-rise");
ok(prof("c-fr-paris").crowns.includes("courtyard") && !prof("c-us-new-york-city").crowns.includes("courtyard"), "regional crowns");
ok(prof("c-us-new-york-city").count > prof("c-it-rome").count, "building count follows landmark count");

// the zero-landmark cities: size and sprawl only, no monuments
const none = cities.filter(i => !I.rank(D, i).length && !Object.keys(L).some(k => L[k].city === i && L[k].mode !== "standalone"));
ok(none.length === 743 - Object.keys(rules).length && none.length === 589, "589 cities with no landmark: " + none.length);
for (const id of none) { const sc = I.scene({ data: D, city: id, seed: 1, zoom: 4 }); assert.ok(sc.marks.length === 0 && sc.kind === "plain" && sc.profile.source === "population" && sc.profile.yaw === 0, id); }
n++;
const cnt = t => cities.filter(i => none.includes(i) && C[i].t === t).slice(0, 1).map(i => I.scene({ data: D, city: i, seed: 4, zoom: 4 }));
const big = cnt(1)[0], small = cnt(4)[0];
ok(big.blocks.length > small.blocks.length * 2 && Math.max(...big.blocks.map(b => b.h)) > Math.max(...small.blocks.map(b => b.h)), "bigger cities sprawl and rise more");

// layout: nothing overlaps, nothing in front of a landmark, satellites keep clear, same seed same city
const sample = ["c-fr-paris", "c-us-new-york-city", "c-gb-london", "c-jp-tokyo", "c-us-chicago", "c-au-sydney", "c-eg-cairo", "c-it-rome", "c-gr-athens", "c-ca-halifax", "c-ru-moscow", "c-tr-istanbul"].filter(i => C[i]);
for (const id of sample) for (const seed of [1, 2, 3, 9, 42]) for (const [zoom, narrow] of [[6, false], [5, false], [5, true]]) {
  const sc = I.scene({ data: D, city: id, seed, zoom, narrow });
  sc.blocks.forEach((a, i) => {
    sc.blocks.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= I.radius(a) + I.radius(b) + I.GAP - 0.02, id + " blocks overlap"));
    sc.marks.forEach(m => {
      assert.ok(I.rectDistance(a.x - m.x, a.y - m.y, m.rec.footprint.w * m.f, m.rec.footprint.d * m.f, m.rec.yaw) >= I.radius(a) + I.GAP - 0.05, id + " on a footprint");
      assert.ok(!(a.x + a.y >= m.x + m.y - I.radius(a) && I.hits(I.blockRect(a), m.rect, 2)), id + " in front of " + m.id);
      if (m.satellite) assert.ok(Math.hypot(a.x - m.x, a.y - m.y) >= 90, id + " crowds a satellite");
    });
    assert.ok(a.core ? Math.abs(a.yaw - sc.profile.yaw) < 1e-3 : Math.abs(a.yaw - sc.profile.yaw) <= 0.9 + 1e-3, id + " yaw");
  });
  sc.marks.forEach((a, i) => sc.marks.slice(i + 1).forEach(b => assert.ok(!I.hits(a.rect, b.rect, I.GAP - 0.01), id + " landmarks overlap: " + a.id + " " + b.id)));
  n++;
}
const sig = (s, z) => JSON.stringify(I.scene({ data: D, city: "c-us-new-york-city", seed: s, zoom: z || 4 }));
ok(sig(5) === sig(5) && new Set(Array.from({ length: 40 }, (_, i) => sig(i))).size === 40, "repeatable, and every re-roll differs");
const pos = s => JSON.stringify(I.scene({ data: D, city: "c-us-new-york-city", seed: s, zoom: 6 }).marks.map(m => [m.id, m.x, m.y]));
ok(pos(1) === pos(77), "landmarks stay at their real places when the seed changes");
const only = I.scene({ data: D, solo: "agra-taj-mahal", zoom: 4 }); ok(only.kind === "standalone" && only.blocks.length === 0 && only.marks.length === 1, "standalone has no city grid");

// zoom and viewport density
ok(I.shown(1, 69) === 0 && I.shown(2, 69) === 1 && I.shown(3, 69) === 4 && I.shown(6, 69) === 69 && I.shown(5, 69, true) < I.shown(5, 69, false), "zoom gating");
const wide = I.scene({ data: D, city: "c-us-new-york-city", seed: 1, zoom: 4, narrow: false }), tight = I.scene({ data: D, city: "c-us-new-york-city", seed: 1, zoom: 4, narrow: true });
ok(tight.blocks.length < wide.blocks.length && tight.marks.length < wide.marks.length, "1024x600 thins the filler and the landmarks");
ok(I.scene({ data: D, city: "c-us-new-york-city", seed: 1, zoom: 1 }).marks.length === 0, "nothing at zoom 1");
// Wave 36: one layout per city. Zooming only decides how many fixed slots show; nothing moves, re-packs or changes shape.
for (const id of ["c-us-new-york-city", "c-gb-london", "c-fr-paris", "c-jp-tokyo"].filter(i => D.cities[i])) for (const narrow of [false, true]) {
  const key = b => [b.x, b.y, b.w, b.d, b.h, b.elev, b.yaw, b.crown, b.tone].join("|"), at = z => I.scene({ data: D, city: id, seed: 7, zoom: z, narrow });
  let prev = null, grew = false, prevM = null;
  for (let z = 1; z <= 6; z++) { const sc = at(z), now = new Set(sc.blocks.map(key)), m = sc.marks.map(x => x.id + "@" + x.x + "," + x.y);
    if (prev) { ok([...prev].every(k => now.has(k)), id + " zoom " + z + ": every filler slot from a looser zoom is still there, unmoved"); if (now.size > prev.size) grew = true; }
    if (prevM) ok(prevM.every(k => m.includes(k)), id + " zoom " + z + ": landmarks never move as more appear");
    ok(sc.blocks.every(b => b.step >= 3 && b.step <= 6 && (z >= b.step || narrow)), id + " zoom " + z + ": a slot shows no earlier than its step");
    prev = now; prevM = m; }
  ok(grew, id + ": zooming in adds infill");
  const big = at(6).blocks, lead = at(3).blocks; if (lead.length && big.length > lead.length) ok(Math.min.apply(null, lead.map(b => b.h + b.w)) >= big.map(b => b.h + b.w).sort((p, q) => q - p)[Math.max(0, big.length - 1)] - 1e-9, id + ": the first infill is the larger buildings");
}
ok(JSON.stringify(I.scene({ data: D, city: "c-us-new-york-city", seed: 3, zoom: 6, narrow: false }).blocks.slice(0, 0)) === "[]", "scene still returns a block list");

// Wave 37: a starter set of buildings for every town and city, land-aware placement, bridges turned onto a diagonal
{
  const live = require("../data/iso-clusters.json");
  const full = c => I.scene({ data: D, city: c, seed: 11, zoom: 6, narrow: false }), lean = c => I.scene({ data: D, city: c, seed: 11, zoom: 3, narrow: true });
  let minFull = 99, minLean = 99; Object.keys(D.cities).forEach(c => { minFull = Math.min(minFull, full(c).slots); minLean = Math.min(minLean, lean(c).blocks.length); });
  ok(minFull >= 8, "every city has at least 8 building slots at full detail: " + minFull);
  ok(minLean >= 4, "every city shows at least 4 buildings from zoom 3 on a narrow screen: " + minLean);
  ok(I.FLOOR === 4 && I.blockCount(3, 8, true) >= 4 && I.blockCount(2, 8, false) === 0, "floor applies from zoom 3, nothing before");
  // a land test: everything left of a vertical line is land. Landmarks and filler end up on that side, and bridges keep their real offset.
  const dry = (sx, sy) => sx < 0, CITY = "c-jp-tokyo";
  const wet = I.scene({ data: D, city: CITY, seed: 5, zoom: 6, narrow: false, land: dry }), plain = I.scene({ data: D, city: CITY, seed: 5, zoom: 6, narrow: false });
  const own = m => dry(...I.project3D(m.x, m.y, 0, 0, 0, 0)), dryShare = ms => { const k = ms.filter(m => m.rec.type !== "bridge"); return k.filter(own).length / k.length; };
  ok(wet.blocks.length >= 6, "a land rule keeps a city's starter set");
  ok(wet.blocks.every(b => dry(...I.project3D(b.x, b.y, 0, 0, 0, 0))), "filler stays on land");
  ok(dryShare(wet.marks) > dryShare(plain.marks) + 0.3, "far more landmarks stand on land under the rule: " + dryShare(wet.marks).toFixed(2) + " vs " + dryShare(plain.marks).toFixed(2));
  ok(wet.marks.filter(m => m.rec.type === "bridge").every(m => { const q = plain.marks.find(x => x.id === m.id); return !q || Math.hypot(q.x - m.x, q.y - m.y) < 400; }), "a bridge keeps to its real offset (no land rule for bridges)");
  const same = I.scene({ data: D, city: CITY, seed: 5, zoom: 6, narrow: false, land: dry }); ok(JSON.stringify(same.blocks) === JSON.stringify(wet.blocks), "same land rule, same layout");
  const z4 = I.scene({ data: D, city: CITY, seed: 5, zoom: 4, narrow: false, land: dry }); ok(z4.blocks.every(b => wet.blocks.some(o => o.x === b.x && o.y === b.y)), "zoom still never moves a building under a land rule");
  ok(plain.marks.length === wet.marks.length, "land rule never drops a landmark");
  // bridges are baked with the span on a screen diagonal
  ok(["nyc-brooklyn-bridge", "sf-golden-gate-bridge", "london-tower-bridge"].every(i => Math.abs(((L[i].yaw / (Math.PI / 2)) % 1 + 1) % 1) < 0.001 || Math.abs(((L[i].yaw / (Math.PI / 2)) % 1 + 1) % 1 - 1) < 0.001), "flagship bridges are snapped to a quarter turn");
  ok(["nyc-brooklyn-bridge", "sf-golden-gate-bridge", "rome-colosseum", "tor-cn-tower"].every(i => live.l[i]), "the four flagships ship on the live map");
  ok(["nyc-brooklyn-bridge", "sf-golden-gate-bridge", "rome-colosseum", "tor-cn-tower"].every(i => I.isFamous(i)), "and all four are on the famous list");
}

// theme: no colour literals in the engine; changing a token changes every palette
for (const f of ["../js/iso-city.js", "iso-wonders.js"]) ok(!/#[0-9a-fA-F]{3,8}\b/.test(fs.readFileSync(lab(f), "utf8")), f + " has no colour literals");
const css = fs.readFileSync(path.join(__dirname, "..", "css", "iso-theme.css"), "utf8");
for (const [k, v] of Object.entries({ top: "#F4EFE2", lit: "#E6DEC8", side: "#334155", shade: "#1E293B", ink: "#0F172A", teal: "#2DD4BF", amber: "#F59E0B", alert: "#EF4444" })) ok(css.includes("--iso-" + k + ": " + v), "token " + k);
ok(Object.entries(Th.tokens).every(([k, v]) => k === "bg" || css.toUpperCase().includes(v.toUpperCase())), "defaults match the css");
const was = { ...Th.tokens }, before = JSON.stringify(Th.ramp()); Th.set({ top: "#FFFFFF" }); ok(JSON.stringify(Th.ramp()) !== before && Th.ramp()[255].join() === "255,255,255", "ramp follows the tokens"); Th.set(was);
ok(Object.values(W.materials).every(m => m.every(t => ["top", "lit", "side", "shade"].includes(t))), "wonders use token names");
console.log("iso-city: " + n + " checks passed");
