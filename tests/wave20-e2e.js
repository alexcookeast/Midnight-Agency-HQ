// Browser test for Wave 20: Map FX tiers (Fire 1024x600 vs desk 1280x800), CRT overlay never steals taps, zoom-gated boats,
// landmark silhouettes, prefers-reduced-motion, ?mapfx override, zero console / asset errors.
// NODE_PATH=$(npm root -g) node tests/wave20-e2e.js   (port 8152)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ico": "image/x-icon" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8152);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const shots = process.env.SHOTS || null;
(async () => {
  const b = await chromium.launch(); const errs = [], bad = [];
  async function fresh(vp, extra, query) {
    const ctx = await b.newContext(Object.assign({ viewport: vp, hasTouch: true, serviceWorkers: "block" }, extra || {})); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(vp.width + ": " + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(vp.width + ": " + m.text()); });
    page.on("response", r => { if (r.status() >= 400 && /localhost:8152/.test(r.url())) bad.push(r.status() + " " + r.url()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak() {}, cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); });
    await page.goto("http://localhost:8152/player-dashboard.html?landmarks=1&dev=1&counter=0" + (query || "")); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    await page.waitForFunction(() => window.__desk && __desk.mapFx && __desk.mapFx());
    return { ctx, page };
  }
  const fxState = page => page.evaluate(() => ({ tier: document.querySelector(".cmap").getAttribute("data-fx-tier"), crt: !!document.querySelector(".cm-crt-glass"), scan: !!document.querySelector(".cm-scanlines"), bar: !!document.querySelector(".cm-scanbar"),
    clouds: __desk.mapFx().settings().clouds * (document.querySelectorAll(".cm-cloud").length > 0 ? 1 : 0), drifting: __desk.mapFx().settings().cloudsMove ? __desk.mapFx().settings().clouds : 0, set: __desk.mapFx().settings() }));
  // an Atlantic / Caribbean regional view: several lanes in frame
  const zoomSea = page => page.evaluate(() => { const m = __desk.map(); m.focusRegion(30, -70, 50); return m.view().w; });
  const boatsShown = page => page.evaluate(() => { const g = document.querySelector(".cm-fx-sea"); return !g.classList.contains("off") && document.querySelectorAll(".cm-fx-sea .cm-boat").length; });

  for (const vp of [{ width: 1024, height: 600 }, { width: 1280, height: 800 }]) {
    const tag = vp.width + "x" + vp.height + ": ", desk = vp.width >= 1280;
    const { ctx, page } = await fresh(vp);
    const st = await fxState(page);
    ok(st.tier === (desk ? "desk" : "tablet"), tag + "tier is " + st.tier);
    if (desk) { ok(st.crt && st.scan && st.bar, tag + "CRT glass, scanlines and scan bar"); ok(st.clouds >= 3 && st.drifting === st.clouds, tag + "drifting clouds"); }
    else { ok(!st.crt && !st.scan && !st.bar, tag + "no CRT on the Fire tablet"); ok(st.clouds > 0 && st.clouds <= 8 && st.drifting === 0, tag + "a few parked clouds on the map"); }
    // the overlay never takes taps
    const pe = await page.evaluate(() => [...document.querySelectorAll(".cm-fx, .cm-fx *")].every(e => getComputedStyle(e).pointerEvents === "none"));
    ok(pe, tag + "every overlay layer is pointer-events:none");
    const hit = await page.evaluate(() => { const pins = [...document.querySelectorAll(".cm-pin[data-place] .cm-dot")]; let good = 0, tried = 0, fxBlock = 0;
      pins.forEach(d => { const r = d.getBoundingClientRect(); if (r.width < 1 || r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) return; tried++;
        const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (e && e.closest && e.closest(".cm-pin[data-place]")) good++; else if (e && e.closest && e.closest(".cm-fx, .cm-fx-city, .cm-fx-sea")) fxBlock++; });
      return { good, tried, fxBlock }; });
    ok(hit.tried > 0, tag + "pins on screen (" + hit.tried + ")");
    ok(hit.fxBlock === 0 && hit.good > 0, tag + "no effects layer ever covers a pin (" + hit.good + "/" + hit.tried + " hit; the rest sit under the roster or agent markers, same with FX off)");
    // a real tap opens a city card
    const pid = await page.evaluate(() => { const d = [...document.querySelectorAll(".cm-pin[data-place] .cm-dot")].find(x => { const r = x.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e && e.closest(".cm-pin[data-place]"); }); const r = d.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, id: d.closest(".cm-pin").getAttribute("data-place") }; });
    await page.mouse.click(pid.x, pid.y); await page.waitForTimeout(300);
    ok(await page.evaluate(() => __desk.map().fx.selectedPlace()), tag + "tapping a pin through the overlay selects it");
    // world zoom: no boats, no landmarks
    await page.evaluate(() => { __desk.map().closeCard(); __desk.map().home(); }); await page.waitForTimeout(150);
    ok(!(await boatsShown(page)), tag + "no boats at world zoom");
    ok(await page.evaluate(() => document.querySelectorAll(".cm-fx-city .cm-lm").length) === 0, tag + "no landmarks at world zoom");
    // regional zoom over the sea
    const w = await zoomSea(page); await page.waitForTimeout(300);
    ok(w <= 140, tag + "regional zoom (" + w.toFixed(0) + " units)");
    if (desk) {
      const nb = await boatsShown(page); ok(nb > 0, tag + "boats appear at regional zoom (" + nb + ")");
      const p1 = await page.evaluate(() => document.querySelector(".cm-fx-sea .cm-boat").getAttribute("transform")); await page.waitForTimeout(1500);
      const p2 = await page.evaluate(() => document.querySelector(".cm-fx-sea .cm-boat").getAttribute("transform"));
      ok(p1 !== p2, tag + "boats move");
    } else ok(!(await boatsShown(page)), tag + "no boats on the tablet");
    // landmarks: focus a case city
    await page.evaluate(id => { const m = __desk.map(); m.focusPlace(id); m.selectPlace(id); }, pid.id); await page.waitForTimeout(300);
    const lm = await page.evaluate(() => ({ n: document.querySelectorAll(".cm-fx-city > g > .cm-lm").length / 3, sel: document.querySelectorAll(".cm-fx-city .cm-lm.sel").length }));
    ok(lm.sel >= 1, tag + "the tapped city gets a landmark silhouette");
    if (desk) ok(lm.n >= 1, tag + "case cities show landmarks (" + lm.n + ")"); else ok(lm.n === 1, tag + "tablet with no case shows only the tapped city's landmark");
    const lmPe = await page.evaluate(() => getComputedStyle(document.querySelector(".cm-fx-city")).pointerEvents);
    ok(lmPe === "none", tag + "landmarks never take taps");
    if (shots) { await page.evaluate(() => { const m = __desk.map(); m.closeCard(); m.focusRegion(40, -40, 60); }); await page.waitForTimeout(400); await page.screenshot({ path: path.join(shots, "fx-" + vp.width + "-sea.png") });
      await page.evaluate(id => { const m = __desk.map(); m.focusPlace(id); m.selectPlace(id); }, pid.id); await page.waitForTimeout(400); await page.screenshot({ path: path.join(shots, "fx-" + vp.width + "-city.png") });
      await page.evaluate(() => { __desk.map().closeCard(); __desk.map().home(); }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, "fx-" + vp.width + "-world.png") }); }
    await ctx.close();

    // prefers-reduced-motion: nothing moves
    const rm = await fresh(vp, { reducedMotion: "reduce" });
    const rs = await fxState(rm.page);
    ok(!rs.bar && rs.drifting === 0 && !rs.set.boats, tag + "reduced motion: no scan bar, still clouds, no boats");
    ok(!rs.set.cloudsMove, tag + "reduced motion: clouds parked");
    await zoomSea(rm.page); await rm.page.waitForTimeout(200);
    ok(!(await boatsShown(rm.page)), tag + "reduced motion: boats hidden when zoomed in");
    if (desk) ok(rs.crt, tag + "reduced motion keeps the still CRT glass");
    await rm.ctx.close();
  }
  // tablet during a real case: the route cities get landmarks (the tapped one alone is usually under its card)
  const cs = await fresh({ width: 1024, height: 600 });
  await cs.page.click(".empty .btn.pink, #chiefOfferAnswer"); await cs.page.waitForSelector(".rcard"); await cs.page.waitForTimeout(500);
  await cs.page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
  const rt = await cs.page.evaluate(() => { const m = __desk.map(), r = m.fx.routeIds(); m.closeCard(); if (r[0]) m.focusPlace(r[0]); return { r: r.length, w: m.view().w, lm: document.querySelectorAll(".cm-fx-city > g > .cm-lm.route").length / 3, all: document.querySelectorAll(".cm-fx-city > g > .cm-lm").length / 3 }; });
  ok(rt.r > 0, "case route is known to the map (" + rt.r + " stops)");
  ok(rt.lm >= 1 && rt.all <= 4, "1024x600 case: route cities show landmarks (" + rt.lm + ", max 4)");
  if (shots) await cs.page.screenshot({ path: path.join(shots, "fx-1024-case.png") });
  await cs.ctx.close();
  // testing override: the full desk look on a Fire-sized screen, and off
  const ov = await fresh({ width: 1024, height: 600 }, null, "&mapfx=desk");
  ok((await fxState(ov.page)).tier === "desk", "?mapfx=desk forces the desk tier on 1024x600");
  await ov.ctx.close();
  const of = await fresh({ width: 1280, height: 800 }, null, "&mapfx=off");
  const os = await fxState(of.page); ok(os.tier === "off" && !os.crt && os.clouds === 0, "?mapfx=off turns it all off");
  await of.ctx.close();

  ok(errs.length === 0, "no console errors: " + errs.join(" | "));
  ok(bad.length === 0, "no missing local assets: " + bad.join(" | "));
  await b.close(); srv.close();
  console.log("wave20 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
