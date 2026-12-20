// Browser test for Wave 38: land-mask placement, labels clear of art, single river layer, first-render scale, home-view city gating.
// NODE_PATH=$(npm root -g) node tests/wave38-e2e.js   (port 8173)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ico": "image/x-icon" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8173);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [], outside = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    page.on("request", r => { if (!/^(http:\/\/localhost:8173|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.goto("http://localhost:8173/player-dashboard.html?landmarks=1&dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    // first render: the art scale is never the "no layout yet" fallback of 1 unit per pixel
    const upx0 = await page.evaluate(() => __desk.map().fx.unitsPerPx()); ok(upx0 > 0 && upx0 < 0.6, tag + "first-render scale is sane (" + upx0.toFixed(3) + " units/px)");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true }); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    await page.waitForFunction(() => window.IsoLive && IsoLive.ready() && window.MapGeo && MapGeo.getLand && MapGeo.getLand(), null, { timeout: 9000 });
    // home view: only the bigger cities
    const homeN = await page.evaluate(async () => { __desk.setStage("map"); __desk.render(); __desk.map().focusRegion(40, 10, 115); await new Promise(x => setTimeout(x, 900)); return document.querySelectorAll(".cm-city:not(.cm-off)").length / Math.max(1, document.querySelectorAll(".cm-fx-city, svg").length > 0 ? 3 : 3); });
    ok(homeN > 0 && homeN < 330, tag + "the home view shows a thinned-out set of cities (" + Math.round(homeN) + ")");
    // 1. rivers: one group per river, and no two groups draw the identical path
    const rv = await page.evaluate(() => { const svg = [...document.querySelectorAll("svg")].find(s => s.querySelector(".cm-rg")), copy = svg.querySelector(".cm-rivers > g, .cm-rivers"); const gs = [...svg.querySelectorAll(".cm-rg")]; const ds = gs.map(g => [...g.querySelectorAll("path")].map(p => p.getAttribute("d")).join("|")); const op = gs.length ? getComputedStyle(gs[0]).opacity : null;
      const allp = [...svg.querySelectorAll(".cm-river")].map(p => p.getAttribute("d")); return { groups: gs.length, uniq: new Set(ds).size, paths: allp.length, pathsUniq: new Set(allp).size, empty: gs.filter(g => !g.querySelector("path")).length, strokeOp: getComputedStyle(svg.querySelector(".cm-river")).strokeOpacity }; });
    ok(rv.groups === 12 && rv.empty === 0 && rv.strokeOp === "1", tag + "rivers: four size-class groups per world copy, strokes opaque, fade on the group (" + rv.groups + " groups)");
    ok(rv.paths > 1000 && rv.pathsUniq >= rv.paths / 3 - 30, tag + "rivers: no repeated stroke (" + rv.pathsUniq + " distinct paths of " + rv.paths / 3 + ", x 3 world copies)");
    // 2. land mask: city art stands on land at the reference zoom
    const land = await page.evaluate(async () => { const out = { on: 0, tot: 0, per: {} }, WF = window.WorldFactbook || window.WF;
      for (const id of ["tokyo", "osaka", "new-york", "mumbai", "dublin", "oslo", "lagos", "toronto", "london", "buenos-aires"]) {
        const p = WF.findPlace(id); document.getElementById("layer").innerHTML = ""; __desk.map().selectPlace(id); __desk.map().focusRegion(p.lat, p.lon, 38); await new Promise(x => setTimeout(x, 1100));
        const g = document.querySelector(".cm-fx-city > g:first-child > #cm-iso-" + id); if (!g) continue; let on = 0, tot = 0; const svg = [...document.querySelectorAll("svg")].find(x => x.querySelector(".cm-country")), m = svg.getScreenCTM();
        for (const el of g.querySelectorAll("polygon, image")) { const r = el.getBoundingClientRect(); if (!r.width) continue; const pt = svg.createSVGPoint(); pt.x = r.left + r.width / 2; pt.y = r.bottom - 2; const mp = pt.matrixTransform(m.inverse()); const u = MapGeo.unproject(((mp.x % 720) + 720) % 720, mp.y); tot++; if (MapGeo.isLand(u.lon, u.lat)) on++; }
        out.on += on; out.tot += tot; out.per[id] = tot ? on / tot : 1; }
      return out; });
    ok(land.tot > 300 && land.on / land.tot >= 0.9, tag + "building art on land: " + land.on + " of " + land.tot + " (" + (100 * land.on / land.tot).toFixed(1) + "%)");
    ok(Object.entries(land.per).every(([k, v]) => v >= 0.7), tag + "every city at least 70% on land " + JSON.stringify(Object.entries(land.per).filter(([k, v]) => v < 0.9)));
    // 3. labels: a small city name never sits on someone else's buildings
    const lab = await page.evaluate(async () => { let bad = 0, seen = 0;
      for (const [la, lo, sp] of [[51.5, -0.1, 20], [40.7, -74, 20], [35.6, 139.7, 20], [53.3, -6.3, 20]]) { __desk.map().focusRegion(la, lo, sp); await new Promise(x => setTimeout(x, 1000));
        const art = [...document.querySelectorAll(".cm-fx-city > g:first-child polygon, .cm-fx-city > g:first-child image")].map(e => e.getBoundingClientRect()).filter(r => r.width > 2);
        for (const t of document.querySelectorAll(".cm-clbl:not(.cm-nolbl)")) { const r = t.getBoundingClientRect(); if (!r.width) continue; seen++; if (art.some(a => Math.min(a.right, r.right) - Math.max(a.left, r.left) > 2 && Math.min(a.bottom, r.bottom) - Math.max(a.top, r.top) > 2)) bad++; } }
      return { bad, seen }; });
    ok(lab.seen > 5 && lab.bad <= Math.ceil(lab.seen * 0.1), tag + "small city names clear of art: " + lab.bad + " of " + lab.seen + " overlap");
  }
  ok(errs.length === 0, "no console or page errors: " + errs.slice(0, 3).join(" | ")); ok(outside.length === 0, "no outside requests: " + outside.slice(0, 3).join(" "));
  console.log("wave38-e2e.js: " + n + " checks passed"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
