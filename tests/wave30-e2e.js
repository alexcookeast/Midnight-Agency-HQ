// Wave 30: the natural wonders lab at both target sizes.
const assert = require("assert"), path = require("path"), { chromium } = require("playwright");
const url = "file://" + path.join(__dirname, "..", "lab", "iso-wonders-lab.html"); let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };
(async () => {
  const browser = await chromium.launch();
  for (const [w, h] of [[1280, 800], [1024, 600]]) {
    const tag = w + ": ", ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage(), errors = [], outside = [];
    page.on("pageerror", e => errors.push(e.message)); page.on("request", r => { if (!/^(file|data):/.test(r.url())) outside.push(r.url()); });
    const state = () => page.evaluate(() => __lab.state());
    await page.goto(url); ok((await state()).id === "fuji", tag + "opens on Fuji");
    await page.waitForTimeout(300); ok((await state()).animating && (await state()).frames > 2, tag + "moves");
    ok(await page.evaluate(() => getComputedStyle(document.getElementById("motion")).pointerEvents) === "none", tag + "motion layer takes no clicks");
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight), tag + "fits without scrolling");
    await page.click("#next"); ok((await state()).id === "kilimanjaro", tag + "next");
    await page.emulateMedia({ reducedMotion: "reduce" }); await page.selectOption("#pick", "iguazu");
    const shot = () => page.evaluate(() => document.getElementById("motion").toDataURL());
    const a = await shot(); await page.waitForTimeout(400); ok(a === await shot() && !(await state()).animating, tag + "reduced motion is a still frame");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    if (process.env.SHOTS) for (const id of ["fuji", "iguazu", "grand-canyon"]) { await page.selectOption("#pick", id); await page.waitForTimeout(600); await page.screenshot({ path: process.env.SHOTS + "/wonder-" + id + "-" + w + ".png" }); }
    await page.click("#all"); ok(await page.locator("#sheet button").count() === 38 && !(await state()).animating, tag + "all 38, and nothing animates behind the sheet");
    await page.click("#sheet button[data-id=dover]"); ok((await state()).id === "dover", tag + "picking from the sheet");
    ok(!errors.length, tag + "no script errors: " + errors.join(" | ")); ok(!outside.length, tag + "no network");
    await ctx.close();
  }
  await browser.close(); console.log("wave30 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
