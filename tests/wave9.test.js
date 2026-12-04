// node tests/wave9.test.js (repo root): Great Lakes / St. Lawrence water, build-overlays --lakes, image asset fallback logic
const fs = require("fs"), vm = require("vm"), assert = require("assert"), cp = require("child_process"), os = require("os"), path = require("path"); global.window = global; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
vm.runInThisContext(fs.readFileSync("js/map-geo.js", "utf8"), { filename: "js/map-geo.js" }); vm.runInThisContext(fs.readFileSync("js/image-assets.js", "utf8"), { filename: "js/image-assets.js" });
const water = JSON.parse(fs.readFileSync("data/geo/lakes.json", "utf8")), rows = JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities, land = JSON.parse(fs.readFileSync("data/geo/land.json", "utf8"));
const pts = r => { const o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); return o; };
const inside = (poly, x, y) => { let c = false; for (let i = 0, k = poly.length - 1; i < poly.length; k = i++) { const [xi, yi] = poly[i], [xk, yk] = poly[k]; if ((yi > y) !== (yk > y) && x < (xk - xi) * (y - yi) / (yk - yi) + xi) c = !c; } return c; };
const segDist = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0; return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy); };
const edgeDist = (poly, p) => Math.min(...poly.map((a, i) => segDist(p, a, poly[(i + 1) % poly.length])));
const lakes = Object.fromEntries(water.lakes.map(l => [l.n, pts(l.r)])), chans = Object.fromEntries(water.channels.map(c => [c.n, pts(c.r)]));
// ---- the five Great Lakes are water, and the Seaway / Gulf corridor exists
for (const [name, centre] of [["Lake Superior", [-87.5, 47.7]], ["Lake Michigan", [-87.0, 44.0]], ["Lake Huron", [-82.3, 44.8]], ["Lake Erie", [-81.2, 42.2]], ["Lake Ontario", [-77.9, 43.7]]]) ok(lakes[name] && inside(lakes[name], centre[0], centre[1]), name + " is a water polygon that holds its own middle");
// the land fill really does cover them (so painting water on top is what makes them read as lakes)
const inLand = (x, y) => land.countries.some(c => c.rings.some(r => inside(pts(r), x, y)));
ok([[-87.5, 47.7], [-87, 44], [-82.3, 44.8]].every(p => inLand(p[0], p[1])), "land.json fills the lakes, so the water layer is required");
ok(chans["St. Lawrence River"] && chans["St. Lawrence River"].length >= 8, "the St. Lawrence Seaway corridor is drawn (Natural Earth river channel)");
const sl = chans["St. Lawrence River"]; ok(Math.abs(sl[0][0] + 76.4) < 0.6 && sl[0][1] > 44 && Math.abs(sl[sl.length - 1][0] + 71.25) < 0.4, "the river runs from Lake Ontario toward Quebec City");
ok(Math.abs(lakes["Lake Ontario"].reduce((a, p) => Math.max(a, p[0]), -999) - sl[0][0]) < 1, "the river leaves Lake Ontario's east end");
// every shore city is on the water's edge, not buried in it and not stranded inland
const extra = { "c-us-duluth": { lo: -92.1, la: 46.79 } }, city = id => rows.find(r => r.id === id) || extra[id], at = id => [city(id).lo, city(id).la], allWater = ["Lake Superior", "Lake Michigan", "Lake Huron", "Lake Erie", "Lake Ontario"].map(n => lakes[n]);
for (const [id, lake, max] of [["c-us-duluth", "Lake Superior", 0.6], ["c-ca-thunder-bay", "Lake Superior", 0.6], ["c-us-chicago", "Lake Michigan", 0.6], ["c-ca-toronto", "Lake Ontario", 0.6]]) { const p = at(id); ok(city(id), id + " exists"); ok(allWater.filter(w => inside(w, p[0], p[1])).length <= 1, id + " is at most on the lake shore"); ok(edgeDist(lakes[lake], p) < Math.max(max, 1.0), id + " sits on the " + lake + " shore (" + edgeDist(lakes[lake], p).toFixed(2) + " deg)"); }
const near = (id, chain, max) => Math.min(...chain.slice(1).map((b, i) => segDist(at(id), chain[i], b))) < max;
ok(near("c-us-detroit", chans["Detroit River"], 0.5) || edgeDist(lakes["Lake St. Clair"], at("c-us-detroit")) < 0.5, "Detroit is by the Detroit River / Lake St. Clair");
ok(near("c-ca-quebec-city", sl, 0.35), "Quebec City sits on the St. Lawrence"); ok(near("c-ca-ottawa", chans["Ottawa River"], 0.35), "Ottawa sits on the Ottawa River");
ok(allWater.concat(Object.values(chans)).every(p => p.every(q => q[0] > -95 && q[0] < -60 && q[1] > 41 && q[1] < 50)), "water data stays inside the Great Lakes region");
// ---- MapGeo ships the water to the renderer
global.fetch = f => Promise.resolve({ ok: true, json: () => Promise.resolve(JSON.parse(fs.readFileSync(f, "utf8"))) });
(async () => {
  const o = await MapGeo.loadOverlays("data/geo/"); ok(o.lakes.length >= 7 && o.lakes.every(l => /^M/.test(l.d) && /Z$/.test(l.d)), "overlays expose closed lake paths: " + o.lakes.length); ok(o.channels.length >= 6 && o.channels.every(c => c.w > 0 && /^M/.test(c.d)), "overlays expose thick channel paths");
  // ---- build-overlays.mjs --lakes ingests Natural Earth 1:50m lake polygons
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ma-lakes-")), repo = process.cwd(); fs.mkdirSync(path.join(tmp, "data/geo"), { recursive: true });
  const ring = [[-92, 46.7], [-84.5, 46.5], [-84.8, 48], [-89, 48.6], [-92, 46.7]];
  fs.writeFileSync(path.join(tmp, "lakes.geojson"), JSON.stringify({ type: "FeatureCollection", features: [
    { type: "Feature", properties: { name: "Lake Superior", scalerank: 0 }, geometry: { type: "Polygon", coordinates: [ring] } },
    { type: "Feature", properties: { name: "Tiny pond", scalerank: 9 }, geometry: { type: "Polygon", coordinates: [[[10, 10], [10.1, 10], [10.1, 10.1], [10, 10]]] } },
    { type: "Feature", properties: { name: "Lake Michigan", scalerank: 0 }, geometry: { type: "MultiPolygon", coordinates: [[[[-87.5, 41.7], [-86.3, 43], [-87.6, 45.7], [-88, 43], [-87.5, 41.7]]]] } }] }));
  const out = cp.execFileSync(process.execPath, [path.join(repo, "scripts/build-overlays.mjs"), "--lakes", "lakes.geojson"], { cwd: tmp }).toString(); ok(/lakes\.json/.test(out), "build-overlays reports the water layer");
  const w2 = JSON.parse(fs.readFileSync(path.join(tmp, "data/geo/lakes.json"), "utf8")); ok(w2.lakes.length === 2 && w2.lakes.map(l => l.n).sort().join() === "Lake Michigan,Lake Superior", "Natural Earth lakes replace the hand-drawn set; tiny far-away ponds are dropped"); ok(w2.channels.length >= 6, "the St. Lawrence and connecting channels are kept alongside real lake polygons");
  ok(fs.existsSync(path.join(tmp, "data/geo/admin1.json")) && fs.existsSync(path.join(tmp, "data/geo/rivers.json")), "admin1 and rivers are still written beside lakes");
  // ---- image assets: file names and the no-file fallback
  const IA = ImageAssets; ok(IA.candidates("assets/treasures", "Mona-Lisa", ["mona-lisa.jpg", "other.png"]).join() === "assets/treasures/mona-lisa.jpg", "only files listed in index.json are requested"); ok(IA.candidates("assets/cities", "c-fr-paris", []).length === 0, "an empty index means no requests at all (no 404 noise)");
  ok(IA.candidates("assets/cities", "c-fr-paris", null).length === 4, "without an index.json it probes webp/jpg/jpeg/png");
  ok(/Louvre/.test(IA.treasurePlaceholder({ name: "Mona Lisa", venue: "the Louvre Museum" })) && !/<svg/.test(IA.treasurePlaceholder({ name: "Mona Lisa" })), "treasure placeholder is plain markup, not drawn art");
  const cph = IA.cityPlaceholder({ city: 'Pa<ris>', country: "France", iso2: "FR" }, { isDay: false }); ok(/night/.test(cph) && !/assets\/flags/.test(cph) && !/<ris>/.test(cph), "city placeholder is night/day aware, has no flag (Wave 10 monogram) and escapes names");
  for (const d of ["assets/treasures", "assets/cities"]) { ok(fs.existsSync(d + "/README.md") && fs.existsSync(d + "/index.json"), d + " has a README and an index"); const j = JSON.parse(fs.readFileSync(d + "/index.json", "utf8")); ok(Array.isArray(j.files), d + "/index.json lists files"); }
  console.log("wave9 OK -", n, "checks"); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
