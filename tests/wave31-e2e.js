// Wave 31: the city lab with the full landmark roster, theme tokens, and wonders motion, at both target sizes.
const assert = require("assert"), http = require("http"), fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const root = path.join(__dirname, ".."), PORT = 8158; let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".json": "application/json" }[path.extname(f)] || "application/octet-stream" }); r.end(b); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r)); const browser = await chromium.launch(), base = "http://localhost:" + PORT;
  for (const [w, h] of [[1280, 800], [1024, 600]]) {
    const tag = w + ": ", ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" }), page = await ctx.newPage(), errors = [], outside = [];
    page.on("pageerror", e => errors.push(e.message)); page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    page.on("request", r => { if (!r.url().startsWith(base) && !/^data:/.test(r.url())) outside.push(r.url()); });
    const settle = () => page.waitForFunction("__lab.pending()===0", null, { timeout: 20000 }).then(() => page.waitForTimeout(150));
    await page.goto(base + "/lab/iso-city-lab.html?place=c-fr-paris"); await settle();
    const scene = () => page.evaluate(() => { const s = __lab.last(); return { kind: s.kind, marks: s.marks.length, total: s.total, blocks: s.blocks.length, src: s.profile && s.profile.source }; });
    let s = await scene(); ok(s.kind === "city" && s.marks > 0 && s.blocks > 0, tag + "Paris draws");
    const wide = w > 1100; const paris = s;
    await page.selectOption("#place", "c-us-new-york-city"); await settle(); s = await scene(); ok(s.total > 60 && s.marks < s.total, tag + "New York shows its best known first: " + s.marks + " of " + s.total);
    await page.locator("#zoom").fill("6"); await settle(); s = await scene(); ok(s.marks === s.total, tag + "full zoom shows all " + s.total);
    await page.selectOption("#place", "c-in-mumbai"); await settle(); s = await scene(); ok(s.kind === "plain" && s.marks === 0 && s.src === "population" && s.blocks > 5, tag + "a city with no landmark gets size and sprawl only");
    await page.selectOption("#place", "solo:agra-taj-mahal"); await settle(); s = await scene(); ok(s.kind === "standalone" && s.blocks === 0, tag + "Taj Mahal stands alone");
    const px = () => page.evaluate(() => { const c = document.getElementById("city"), x = c.getContext("2d"); return Array.from(x.getImageData(0, 0, c.width, c.height).data).filter((v, i) => i % 4 === 0).reduce((a, v) => a + v, 0); });
    const before = await px(); await page.evaluate(() => { document.documentElement.style.setProperty("--iso-top", "#2DD4BF"); __lab.retheme(); }); await settle();
    ok(await px() !== before, tag + "a theme token recolours blocks and landmarks");
    await page.evaluate(() => { document.documentElement.style.removeProperty("--iso-top"); __lab.retheme(); });
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), tag + "no sideways scroll");
    for (const b of await page.locator("header button:visible, header select:visible").all()) ok((await b.boundingBox()).height >= 44, tag + "tap target");
    await page.click("#all"); await settle(); ok(await page.locator("#grid button").count() === 48, tag + "landmark sheet pages by 48");
    await page.fill("#find", "eiffel"); await page.waitForTimeout(400); ok(await page.locator("#grid button").count() >= 1, tag + "find works");
    await page.click("#grid button >> nth=0"); await settle(); ok((await page.textContent("#info")).length > 0, tag + "opening one from the sheet");
    if (process.env.SHOTS) { await page.selectOption("#place", "c-us-new-york-city"); await settle(); await page.screenshot({ path: process.env.SHOTS + "/city-nyc-" + w + ".png" }); }
    // wonders: Everest has no plume; reduced motion freezes everything
    await page.goto(base + "/lab/iso-wonders-lab.html?wonder=everest"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => IsoWonders.build("everest").fx.every(f => f.t !== "plume")), tag + "Everest is not smoking");
    await page.emulateMedia({ reducedMotion: "reduce" }); await page.selectOption("#pick", "blowholes");
    const a = await page.evaluate(() => document.getElementById("motion").toDataURL()); await page.waitForTimeout(500);
    ok(a === await page.evaluate(() => document.getElementById("motion").toDataURL()), tag + "waves freeze under reduced motion");
    ok(!errors.length, tag + "no script or console errors: " + errors.join(" | ")); ok(!outside.length, tag + "no external requests: " + outside.join(", "));
    await ctx.close();
  }
  await browser.close(); srv.close(); console.log("wave31 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
