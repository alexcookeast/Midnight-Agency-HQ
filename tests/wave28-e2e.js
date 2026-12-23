// Wave 28: the isometric city lab, its character controller, and the dock's Security tab.
const assert = require("assert"), http = require("http"), fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const root = path.join(__dirname, ".."), PORT = 8157; let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" }[path.extname(f)] || "application/octet-stream" }); r.end(b); }); });
(async () => {
  await new Promise(r => srv.listen(PORT, r)); const browser = await chromium.launch(), base = "http://localhost:" + PORT;
  for (const [w, h] of [[1280, 800], [1024, 600]]) {
    const tag = w + ": ", ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" }), page = await ctx.newPage(), errors = [];
    page.on("pageerror", e => errors.push(e.message));
    // lab
    await page.goto(base + "/lab/iso-city-lab.html?place=c-gb-london&seed=3&zoom=5");
    const sig = () => page.evaluate(() => JSON.stringify(__lab.last()));
    const a = await sig(); await page.click("#roll"); ok(a !== await sig(), tag + "Randomize makes a new layout");
    await page.fill("#seed", "3"); await page.dispatchEvent("#seed", "input"); ok(a === await sig(), tag + "a seed brings its layout back");
    await page.locator("#zoom").fill("1"); ok((await page.textContent("#info")).includes("Hidden"), tag + "zoom gate");
    await page.click("#cast summary");
    for (const s of ["walk", "scan", "caught", "idle"]) { await page.click(`[data-state=${s}]`); ok((await page.evaluate(() => __lab.rig())).state === s, tag + s); }
    await page.click("#flip"); ok((await page.evaluate(() => __lab.rig())).facing === -1, tag + "facing flips");
    await page.emulateMedia({ reducedMotion: "reduce" }); await page.click("[data-state=walk]");
    const still = () => page.evaluate(() => document.getElementById("rig").toDataURL());
    const one = await still(); await page.waitForTimeout(400); ok(one === await still() && !(await page.evaluate(() => __lab.rig())).animating, tag + "reduced motion holds still");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    // Security tab
    await page.addInitScript(() => sessionStorage.setItem("midnight_agency_gate_v1", "dev"));
    await page.goto(base + "/player-dashboard.html?wip=all"); await page.waitForSelector("#securityBtn", { state: "attached", timeout: 20000 });
    await page.waitForTimeout(3500);
    for (let i = 0; i < 4 && await page.locator("#layer button[aria-label=Close], #layer .btn.primary").count(); i++) { await page.locator("#layer button[aria-label=Close], #layer .btn.primary").first().click(); await page.waitForTimeout(300); }
    ok((await page.locator("#dock .btn").evaluateAll(l => l.map(x => x.id))).indexOf("securityBtn") >= 0, tag + "Security is in the dock");
    await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });
    await page.locator("#securityBtn").focus(); await page.keyboard.press("Enter"); await page.waitForSelector("#securitySheet");
    await page.click("#securitySheet [data-cmd=STATUS]");
    ok((await page.textContent("#securitySheet .sec-out")).includes("No relay saved yet"), tag + "no relay is one calm line");
    for (const b of await page.locator("#securitySheet .sec-btn:visible").all()) ok((await b.boundingBox()).height >= 44, tag + "tap target");
    const bb = await page.locator("#securitySheet").boundingBox(); ok(bb.x >= 0 && bb.y >= 0 && bb.x + bb.width <= w && bb.y + bb.height <= h, tag + "terminal fits");
    if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + "/security-" + w + ".png" });
    ok(!errors.length, tag + "no script errors: " + errors.join(" | "));
    await ctx.close();
  }
  await browser.close(); srv.close(); console.log("wave28 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
