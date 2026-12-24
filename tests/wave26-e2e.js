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
    await page.goto("http://localhost:8156/player-dashboard.html?wip=all&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => MidnightAgencyConfig.writePlayer({ onboarded: true })); await clear(); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForTimeout(1500); await clear(); await page.mouse.move(vp.width / 2, vp.height / 2); await page.waitForTimeout(600);
    const lv = () => page.locator("#dock .btn").evaluateAll(a => a.map(x => Number(x.style.getPropertyValue("--lv"))));
    const op = () => page.locator("#dock .btn").evaluateAll(a => a.map(x => Number(getComputedStyle(x).opacity)));
    const map = await page.locator("#map").boundingBox(); ok(map.x <= 1 && map.y <= 1 && map.width >= vp.width - 2 && map.height >= vp.height - 2, tag + "the map fills the screen");
    ok((await page.locator("#dock .btn").evaluateAll(a => a.map(x => x.id))).join() === "caseBtn,commsBtn,factbookBtn,labsBtn,securityBtn,settingsBtn", tag + "dock order");
    ok((await op()).every(v => Math.abs(v - 1) < 0.01), tag + "the bezel is in view at rest, buttons fully shown: " + await op());
    const bz = await page.evaluate(() => { const d = document.getElementById("dock"), r = d.getBoundingClientRect(), a = getComputedStyle(d, "::after"); return { top: r.top, mid: r.left + r.width / 2, w: innerWidth, clip: a.clipPath, bg: a.backgroundColor, h: r.height }; });
    ok(bz.top === 0 && Math.abs(bz.mid - bz.w / 2) < 1.5 && /polygon/.test(bz.clip) && bz.bg === "rgba(18, 25, 42, 0.88)" && bz.h <= 64, tag + "the bezel is centred, flush with the top edge, chamfered slate: " + JSON.stringify(bz));
    for (const el of await page.locator("#dock .btn").all()) { const bx = await el.boundingBox(); ok(bx.width >= 56 && bx.height >= 56, tag + "full tap target even when hidden"); }
    const centre = async i => { const bx = await page.locator("#dock .btn").nth(i).boundingBox(); await page.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); await page.waitForTimeout(250); };
    await centre(5); ok((await lv()).join() === "0,0,0,0.25,0.5,1", tag + "falloff from the end: " + await lv());
    await centre(1); ok((await lv()).join() === "0.5,1,0.5,0.25,0,0", tag + "falloff around an inner icon: " + await lv());
    await page.waitForTimeout(700);
    const wd = await page.locator("#dock .btn").evaluateAll(a => a.map(x => Number((new DOMMatrixReadOnly(getComputedStyle(x.firstElementChild).transform).a).toFixed(3))));          // the icon's scale (glyphs differ in size, so compare scales)
    ok(wd.every(v => v === 1), tag + "Wave 41: the icons no longer shrink or grow on hover (scale stays 1): " + wd);
    await page.mouse.move(vp.width / 2, vp.height / 2); await page.waitForTimeout(1800); ok((await op()).every(v => Math.abs(v - 1) < 0.01), tag + "the icons settle again: " + await op() + ' | ' + await page.evaluate(() => document.getElementById('dock').className + ' ' + document.activeElement.id));
    await page.locator("#dock .btn").nth(1).tap(); await page.waitForSelector(".drawer.open"); ok(true, tag + "one touch presses (the bezel is always in view)"); await page.waitForTimeout(400);
    const dr = await page.locator("#drawer").boundingBox(), st = await page.locator("#settingsBtn").boundingBox(); ok(dr.y >= st.y + st.height - 4 && dr.x > 40 && dr.x + dr.width < vp.width - 40 && Math.abs(dr.x + dr.width / 2 - vp.width / 2) < 2 && dr.y + dr.height <= vp.height - 20, tag + "Comms is a centred pop-up below the dock");
    ok(await page.locator("#dock .btn").first().evaluate(e => { const t = getComputedStyle(e, "::before"), r = parseFloat(t.borderTopLeftRadius); return t.content !== "none" && t.width === t.height && r >= 8 && r < parseFloat(t.width) / 3; }), tag + "Wave 43: each button sits on a rounded square tile, not a circle");
    await page.evaluate(() => [...document.querySelectorAll("#drawer .btn")].find(x => /Close/.test(x.textContent)).click());
    ok(await page.locator("#hqFrame path.hq-line").count() === 1 && /ZOOM [\d.]+x/.test(await page.locator("#hqTele").innerText()) && /LINK/.test(await page.locator("#hqTele").innerText()), tag + "lens line and telemetry");
    const sw = await page.locator("#sofiaWin").boundingBox(); ok(sw.x < 40 && sw.y + sw.height <= vp.height - 10, tag + "Sofia sits bottom left");
    await clear();
    ok(await page.locator("#sofiaWin button").count() === 2 && await page.locator("#sofiaPop, .pop-opt, .r-spec").count() === 0, tag + "one Sofia window, no extra send card");
    ok(await page.locator("#roster .sofia-comm__silhouette").count() === 1, tag + "her placeholder silhouette");
    for (const el of await page.locator("#sofiaWin button").all()) ok((await el.boundingBox()).height >= 44, tag + "tap target");
    await page.locator("#roster .sofia-port").click(); await page.waitForSelector("#scene:not([hidden])"); await page.waitForTimeout(500);
    const sc = await page.locator(".sf-card").boundingBox(), ro = await page.locator("#roster").boundingBox();
    ok(sc.x >= ro.x + ro.width || sc.y + sc.height <= ro.y, tag + "the location card does not cover her window");
    await page.click("#scenePlot"); await page.waitForSelector("#travelDock:not([hidden])"); ok(true, tag + "her City Scene still opens the route plotter");
    ok(!/[\u2190-\u21ff\u25a0-\u27bf\u2b00-\u2bff]/.test(await page.locator("body").innerText()), tag + "no symbol glyphs on screen");
    await ctx.close();
  }
  ok(!errs.length, "no page errors: " + errs.join(" | "));
  await b.close(); srv.close(); console.log("wave26 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
