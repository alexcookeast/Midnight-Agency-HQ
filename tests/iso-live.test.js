// Unit test for the live-map scale rules (Wave 33): ONE world scale for clusters, lone landmarks and standalone sites.   node tests/iso-live.test.js
const assert = require("assert"), fs = require("fs"), path = require("path"); require("../js/iso-theme.js"); const I = require("../js/iso-city.js"); const L = require("../js/iso-live.js"); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
ok(L.targetWidth === undefined && L.maxHeight === undefined, "no per-cluster fitting or boosted solo sizing is exported");
for (const tier of ["desk", "tablet"]) ok(L.unitScale(tier, 40) > 0 && L.unitScale(tier, 40) < 0.5, tier + ": one scale, " + L.unitScale(tier, 40).toFixed(3) + " px per engine unit");
ok(L.unitScale("desk", 40) > L.unitScale("tablet", 40), "desk draws a touch larger than the tablet");
ok(L.zoomDamp(260) >= 0.899 && L.zoomDamp(10) <= 1.101 && L.zoomDamp(260) < L.zoomDamp(40) && L.zoomDamp(40) < L.zoomDamp(10), "zoom damp stays within 0.9..1.1");
ok(L.unitScale("desk", 10) / L.unitScale("desk", 260) < 1.25, "zooming right in grows the art by less than 25%");
// the same landmark has the same size alone, in a cluster and standalone
const root = path.resolve(__dirname, ".."), raw = JSON.parse(fs.readFileSync(path.join(root, "data/iso-clusters.json"), "utf8")), rows = JSON.parse(fs.readFileSync(path.join(root, "data/map-cities.json"), "utf8")); L._set(raw, rows.cities || rows);
const sid = Object.keys(raw.s)[0], solo = L.scene({ solo: sid, zoom: 5 }).marks[0];
const rec = solo.rec, w = rec.bounds.x1 - rec.bounds.x0, h = rec.bounds.y1 - rec.bounds.y0;
ok(solo.f <= 1 && solo.f > 0, "standalone landmark scale is the shared rule (" + solo.f.toFixed(2) + ")");
const cities = Object.keys(L.data().cities); let compared = 0, same = 0;
cities.forEach(cid => { const sc = L.scene({ cityId: cid, zoom: 5 }); sc.marks.forEach(m => { if (m.rec.mode === "standalone") return; const alone = I.scene({ data: L.data(), solo: m.id, zoom: 5 }); if (!alone || !alone.marks[0]) return; compared++; if (Math.abs(alone.marks[0].f - m.f) < 1e-9) same++; }); });
ok(compared > 100 && same === compared, "every landmark has the same scale alone as inside its city cluster (" + same + "/" + compared + ")");
console.log("iso-live.test.js: " + n + " checks passed");
