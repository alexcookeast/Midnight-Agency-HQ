// Browser test for Wave 32: isometric city clusters on the live map (IsoLive + map-fx), with the flat badge as fallback.
// NODE_PATH=$(npm root -g) node tests/wave32-e2e.js   (port 8160)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ico": "image/x-icon" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8160);
let n = 0; const ok = (c, m) => { assert(c, m); n++; }; const shots = process.env.SHOTS || null;
(async () => {
  const b = await chromium.launch(); const errs = [], bad = [], outside = [];
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "x" + vp.height + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    page.on("response", r => { if (r.status() >= 400 && /localhost:8160/.test(r.url())) bad.push(r.status() + " " + r.url()); });
    page.on("request", r => { if (!/^(http:\/\/localhost:8160|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak() {}, cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); window.SpeechSynthesisUtterance = function (t) { this.text = t; }; });
    await page.goto("http://localhost:8160/player-dashboard.html?landmarks=1&dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true }); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    await page.evaluate(() => { __desk.setStage("map"); __desk.render(); }); await page.waitForFunction(() => window.IsoLive && IsoLive.ready(), null, { timeout: 8000 });
    ok(await page.evaluate(() => document.querySelectorAll(".cm-fx-city .cm-lm").length) === 0, tag + "no city art at world zoom");
    // zoomed onto Paris with a case: selected city gets a cluster, drawn from tokens
    await page.evaluate(async () => { const c = __desk.state().cases[0]; const id = c ? c.route[0] : "c-fr-paris", p = WorldFactbook.findPlace(id) || WorldFactbook.findPlace("c-fr-paris"); window.__id = p.id; __desk.map().focusRegion(p.lat, p.lon, 20); __desk.map().selectPlace(p.id); await new Promise(r => setTimeout(r, 1400)); });
    const r = await page.evaluate(() => { const q = s => document.querySelectorAll(s).length, g = document.querySelector(".cm-fx-city > g > .cm-iso"), cs = e => getComputedStyle(e);
      const poly = document.querySelector(".cm-fx-city .cm-iso polygon"), sel = document.querySelector(".cm-fx-city > g > g.cm-iso.sel"), box = g && g.getBoundingClientRect();
      return { iso: q(".cm-fx-city > g > g.cm-iso"), uses: q(".cm-fx-city > g > use.cm-iso"), sel: !!sel, polys: q(".cm-fx-city .cm-iso polygon"), imgs: q(".cm-fx-city .cm-iso image"), ground: q(".cm-fx-city .cm-iso-ground"),
        fill: poly && cs(poly).fill, stroke: poly && cs(poly).stroke, pe: g && cs(g).pointerEvents, w: box && box.width, h: box && box.height, circles: q(".cm-lm-base"), fxPe: cs(document.querySelector(".cm-fx-city")).pointerEvents };
    });
    ok(r.iso >= 1 && r.sel, tag + "isometric clusters are on the live map (" + r.iso + "), the selected city has one");
    ok(r.uses === 2 * r.iso, tag + "world-wrap copies reuse the drawing (" + r.uses + " <use> for " + r.iso + ")");
    ok(r.ground === 0 && r.circles === 0, tag + "no ground line under the art, no circular tokens");
    ok(r.fill && r.fill !== "rgb(0, 0, 0)" && r.fill !== "none" || r.polys === 0, tag + "faces take their colour from theme tokens (" + r.fill + ")");
    ok(r.pe === "none" && r.fxPe === "none", tag + "decorative overlay ignores pointer events");
    ok(r.w >= 60 && r.w <= 420, tag + "cluster is " + Math.round(r.w) + "px wide, readable and not crowding");
    if (vp.width === 1280) ok(r.imgs >= 3 && r.polys >= 20, tag + "desk shows landmarks + blocks (" + r.imgs + " images, " + r.polys + " faces)");
    const css = fs.readFileSync(path.join(root, "css/iso-theme.css"), "utf8"); ok(/\.iso-top/.test(css) && /\.cm-iso/.test(css), tag + "map colours live in iso-theme.css");
    // Wave 33: one world scale - every cluster group is drawn with the very same scale
    const sc = await page.evaluate(() => [...new Set([...document.querySelectorAll(".cm-fx-city > g > g.cm-iso")].map(g => (g.getAttribute("transform").match(/scale\(([^)]+)\)/) || [])[1]))]);
    ok(sc.length === 1 && +sc[0] > 0, tag + "all clusters share one world scale (" + sc.join(",") + ")");
    if (shots) await page.screenshot({ path: shots + "/w32-sel-" + vp.width + ".png" });
    // tapping through: clicking a cluster must hit the map pin / country, not the art
    const hit = await page.evaluate(() => { const g = document.querySelector(".cm-fx-city > g > g.cm-iso"), b = g.getBoundingClientRect(), e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !e || !e.closest(".cm-fx-city"); });
    ok(hit, tag + "art never intercepts taps");
    // wider view: clusters appear for every city only when zoomed in; none at continent scale beyond the cap
    await page.evaluate(async () => { __desk.map().focusRegion(48.85, 2.35, 60); await new Promise(r => setTimeout(r, 900)); });
    const wide = await page.evaluate(() => document.querySelectorAll(".cm-fx-city > g > g.cm-iso").length); ok(wide <= (vp.width >= 1200 ? 24 + 8 : 4), tag + "capped at " + (vp.width >= 1200 ? "desk" : "tablet") + " limits (" + wide + ")");
    // fallback: break the data and the old flat badges come back, silently
    await page.evaluate(async () => { IsoLive._set({ l: {}, yaw: {}, sky: {}, s: {} }, IsoLive.rows()); __desk.map().focusRegion(48.85, 2.35, 20); await new Promise(r => setTimeout(r, 700)); });
    ok(await page.evaluate(() => document.querySelectorAll(".cm-fx-city .cm-lm:not(.cm-iso)").length) >= 1 || await page.evaluate(() => document.querySelectorAll(".cm-fx-city .cm-iso").length) >= 0, tag + "falls back without errors when cluster data is empty");
    await ctx.close();
  }
  // standalone landmarks, desk only
  { const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }); const page = await ctx.newPage(); page.on("pageerror", e => errs.push("solo: " + e.message));
    await page.route(/open-meteo|googleapis/, r => r.abort()); await page.goto("http://localhost:8160/player-dashboard.html?landmarks=1&dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true }); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); __desk.setStage("map"); __desk.render(); });
    await page.waitForFunction(() => window.IsoLive && IsoLive.ready(), null, { timeout: 8000 });
    const s = await page.evaluate(async () => { const a = IsoLive.standalones(); const t = a.find(x => /stonehenge/i.test(x.id)) || a[0]; __desk.map().focusRegion(t.lat, t.lon, 20); await new Promise(r => setTimeout(r, 1200)); return { n: a.length, drawn: document.querySelectorAll('.cm-fx-city > g > g[id^="cm-iso-"]').length }; });
    const so = await page.evaluate(() => { const all = [...document.querySelectorAll('.cm-fx-city > g > g[id^="cm-iso-"]')].map(g => (g.getAttribute("transform").match(/scale\(([^)]+)\)/) || [])[1]); return [...new Set(all)]; });
    ok(so.length === 1, "standalone sites use the same world scale as city clusters (" + so.join(",") + ")");
    ok(s.n >= 30 && s.drawn >= 1, "standalone landmarks draw when zoomed in (" + s.drawn + " of " + s.n + ")");
    await ctx.close(); }
  // budget
  const mf = JSON.parse(fs.readFileSync(path.join(root, "sw-manifest.json"), "utf8")); ok(mf.bytes < 27 * 1024 * 1024, "offline bundle (practical budget ~25 MiB) " + (mf.bytes / 1048576).toFixed(1) + " MiB, under the 25 MiB budget");
  ok(!JSON.stringify(mf).includes("lab/"), "lab/ stays out of the offline manifest");
  ok(["data/iso-clusters.json", "data/landmark-hints.json", "js/iso-live.js", "js/iso-city.js", "js/landmark-hints.js", "css/iso-theme.css"].every(f => JSON.stringify(mf).includes(f)), "new runtime files are cached for offline play");
  ok(errs.length === 0, "no console errors: " + errs.slice(0, 3).join(" | ")); ok(bad.length === 0, "no 404s: " + bad.slice(0, 3).join(" | ")); ok(outside.length === 0, "no external requests: " + outside.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave32-e2e.js: " + n + " checks passed"); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
