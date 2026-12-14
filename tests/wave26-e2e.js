// Browser test for the desktop HQ shell: full-screen map, lens line + telemetry, hover dock, Sofia window. (NODE_PATH=$(npm root -g) node tests/wave26-e2e.js, port 8156)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8156);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }), page = await ctx.newPage(); page.on("pageerror", e => errs.push(e.message));
    await page.route(/open-meteo|googleapis/, r => r.abort()); await page.addInitScript(() => sessionStorage.setItem("midnight_agency_gate_v1", "dev"));
    const clear = () => page.evaluate(() => { document.getElementById("layer").innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    await page.goto("http://localhost:8156/player-dashboard.html?speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => MidnightAgencyConfig.writePlayer({ onboarded: true })); await clear(); await page.click("text=Take a new case"); await page.waitForTimeout(1500); await clear(); await page.mouse.move(vp.width / 2, vp.height / 2); await page.waitForTimeout(600);
    const lv = () => page.locator("#dock .btn").evaluateAll(a => a.map(x => Number(x.style.getPropertyValue("--lv"))));
    const op = () => page.locator("#dock .btn").evaluateAll(a => a.map(x => Number(getComputedStyle(x).opacity)));
    const map = await page.locator("#map").boundingBox(); ok(map.x <= 1 && map.y <= 1 && map.width >= vp.width - 2 && map.height >= vp.height - 2, tag + "the map fills the screen");
    ok((await page.locator("#dock .btn").evaluateAll(a => a.map(x => x.id))).join() === "caseBtn,commsBtn,factbookBtn,labsBtn,settingsBtn", tag + "dock order");
    ok((await op()).every(v => v === 0), tag + "dock is invisible at rest");
    for (const el of await page.locator("#dock .btn").all()) { const bx = await el.boundingBox(); ok(bx.width >= 56 && bx.height >= 56, tag + "full tap target even when hidden"); }
    const centre = async i => { const bx = await page.locator("#dock .btn").nth(i).boundingBox(); await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await page.waitForTimeout(250); };
    await centre(4); ok((await lv()).join() === "0,0,0.25,0.5,1", tag + "falloff from the end: " + await lv());
    await centre(1); ok((await lv()).join() === "0.5,1,0.5,0.25,0", tag + "falloff around an inner icon: " + await lv());
    await page.mouse.move(vp.width / 2, vp.height / 2); await page.waitForTimeout(900); ok((await op()).every(v => v === 0), tag + "it hides again");
    await page.locator("#dock .btn").nth(1).tap(); await page.waitForTimeout(250); ok(await page.locator(".drawer.open").count() === 0 && (await lv()).every(v => v > 0.5), tag + "first touch only reveals every icon");
    await page.locator("#dock .btn").nth(1).tap(); await page.waitForSelector(".drawer.open"); ok(true, tag + "second touch presses"); await page.waitForTimeout(400);
    const dr = await page.locator("#drawer").boundingBox(), st = await page.locator("#settingsBtn").boundingBox(); ok(st.x + st.width <= dr.x, tag + "the dock stays clear of the Comms drawer");
    await page.evaluate(() => [...document.querySelectorAll("#drawer .btn")].find(x => /Close/.test(x.textContent)).click());
    ok(await page.locator("#hqFrame path.hq-line").count() === 1 && /ZOOM [\d.]+x/.test(await page.locator("#hqTele").innerText()) && /LINK/.test(await page.locator("#hqTele").innerText()), tag + "lens line and telemetry");
    const sw = await page.locator("#sofiaWin").boundingBox(); ok(sw.x < 40 && sw.y + sw.height <= vp.height - 10, tag + "Sofia sits bottom left");
    ok(await page.locator("#sofiaDock .sofia-bust").count() === 1 && await page.locator("#sofiaPop .pop-opt").count() >= 1, tag + "her face and her options");
    for (const el of await page.locator("#sofiaPop .pop-opt").all()) ok((await el.boundingBox()).height >= 44, tag + "option target");
    await page.locator("#sofiaPop .pop-opt.main").click(); await page.waitForSelector("#travelDock:not([hidden])"); ok(true, tag + "an option opens the route plotter");
    await page.evaluate(() => { __desk.view().sceneAgent = Object.keys(__desk.state().agents)[0]; __desk.setStage("scene"); }); await page.waitForTimeout(500);
    await page.evaluate(() => __desk.render()); await page.waitForTimeout(300);
    const sc = await page.locator(".cityscene").boundingBox(), ro = await page.locator("#roster").boundingBox();
    ok(sc.y + sc.height <= ro.y + 1 && await page.locator("#sofiaPop").isHidden(), tag + "over a City Scene only her card stays, below the panel");
    await ctx.close();
  }
  ok(!errs.length, "no page errors: " + errs.join(" | "));
  await b.close(); srv.close(); console.log("wave26 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
