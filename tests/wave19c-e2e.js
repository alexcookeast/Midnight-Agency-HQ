// Browser test for Wave 19 slice C: Plot Threads & Syndicates, art attach.   NODE_PATH=$(npm root -g) node tests/wave19c-e2e.js   (port 8150)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8150);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block" }), page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    await page.goto("http://localhost:8150/gm-suite/midnight-agency-backend.html");
    await page.fill("#gmLoginUser", "GM"); await page.fill("#gmLoginCode", "MIDNIGHT-GM"); await page.fill("#gmClearanceCode", "MIDNIGHT-GM"); await page.click("#gmUnlockBtn"); await page.waitForSelector("#gmApp:not(.locked)");
    // tabs: character generator lives inside the Crew tab
    ok(await page.locator("#plotPanel #charGenMount").count() === 1, tag + "Character Generator is inside Plot Threads & Syndicates");
    ok(await page.locator("#ptSyn").isVisible() && await page.locator("#charGenPanel").isHidden(), tag + "opens on Syndicates");
    await page.click("#tabCrew"); await page.waitForSelector("#charGenPanel", { state: "visible" });
    ok(await page.locator("#ptSyn").isHidden(), tag + "crew tab hides syndicates");
    await page.click("#cgNew"); await page.waitForSelector('#charGenPanel [data-f=syndicateId]');
    ok(await page.locator('#charGenPanel [data-f=syndicateRank]').count() === 1 && await page.locator("#charGenPanel .art-picker").count() >= 1, tag + "generator has the syndicate, rank and picture-attach fields");
    // syndicate create
    await page.click("#tabSyn"); await page.waitForSelector("#synNew"); await page.click("#synNew"); await page.fill("#synName", "The Midnight Magpies"); await page.fill("#synMotto", "Shiny things belong to us."); await page.fill("#synTraits", "red scarves, round glasses"); await page.click("#synSave");
    await page.waitForSelector('[data-syn="the-midnight-magpies"]');
    ok(await page.evaluate(() => JSON.parse(localStorage.getItem("midnight_agency_plots_v1")).syndicates.some(s => s.id === "the-midnight-magpies" && s.crewTraits.length === 2)), tag + "syndicate saved with crew traits");
    // plot with live checks
    await page.click("#tabPlots"); await page.click("#plotNew"); await page.waitForSelector("#plotText");
    await page.fill("#plotTitle", "The Missing Clock"); await page.selectOption("#plotSyn", "the-midnight-magpies");
    await page.fill("#plotText", "Press the red button now. ".repeat(20));
    ok(await page.locator('#plotChecks li[data-level=warn], #plotChecks li').count() >= 2 && /long for a 7-year-old/.test(await page.locator("#plotChecks").innerText()) && /interface words/.test(await page.locator("#plotChecks").innerText()), tag + "too-long and jargon text show readability warnings");
    await page.fill("#plotText", "The Magpies took the town clock. Follow the shiny trail.");
    await page.waitForTimeout(300); ok(await page.locator("#plotSave").isEnabled() && /Looks good/.test(await page.locator("#plotChecks").innerText()), tag + "clean text shows Looks good and allows saving");
    ok(/words/.test(await page.locator("#plotStats").innerText()), tag + "word count and read-aloud time shown");
    ok(await page.evaluate(() => { const f = document.getElementById("plotPreview"); return f && f.style.width === "1024px" && f.style.height === "600px"; }) && /Magpies/.test(await page.locator("#plotPreview").innerText()), tag + "preview is a 1024x600 frame showing the text and syndicate");
    // art attach (static mode: inline webp)
    const png = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 1600; c.height = 900; const x = c.getContext("2d"); const g = x.createLinearGradient(0, 0, 1600, 900); g.addColorStop(0, "#2DD4BF"); g.addColorStop(1, "#F59E0B"); x.fillStyle = g; x.fillRect(0, 0, 1600, 900); return c.toDataURL("image/png").split(",")[1]; });
    await page.locator("#plotForm input[type=file]").first().setInputFiles({ name: "clock.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    await page.waitForFunction(() => /KB/.test(document.querySelector("#plotForm .art-picker [role=status]").textContent));
    const info = await page.locator("#plotForm .art-picker [role=status]").innerText();
    ok(/800x400/.test(info) && /WEBP|PNG/.test(info), tag + "picture processed to 800x400: " + info.slice(0, 60));
    const kb = Number(/(\d+) KB/.exec(info)[1]); ok(kb <= 110, tag + "plothook art is within its 110 KB cap");
    // save, then dry run
    await page.click("#plotSave"); await page.waitForSelector('[data-plot="the-missing-clock"]');
    ok(await page.evaluate(() => { const p = JSON.parse(localStorage.getItem("midnight_agency_plots_v1")).plots[0]; return p.id === "the-missing-clock" && /^(data:image|assets\/)/.test(p.payload.art || "") && p.syndicateId === "the-midnight-magpies"; }), tag + "plot saved with its art");
    await page.click('[data-plot="the-missing-clock"] [data-act=edit-plot]'); await page.waitForSelector("#dryRun");
    await page.selectOption("#dryEvent", "caseStart"); await page.click("#dryRun");
    ok(/Yes: this plot would show/.test(await page.locator("#plotForm").innerText()), tag + "dry run says it would show");
    await page.selectOption("#dryEvent", "arrest"); await page.click("#dryRun");
    ok(/No: this plot would stay quiet/.test(await page.locator("#plotForm").innerText()), tag + "dry run says quiet for another event");
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), tag + "no horizontal scroll");
    // lock resets the builder
    await page.evaluate(() => window.scrollTo(0, 0)); await page.click("#lockGmBtn");
    await page.waitForSelector("#gmApp.locked");
    ok(await page.locator("#plotForm").count() === 0 || (await page.locator("#plotForm").innerText()) === "" || await page.locator("#plotForm").isHidden(), tag + "locking clears the open plot form");
    await ctx.close();
  }
  ok(errs.length === 0, "no console or page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave19c-e2e.js: " + n + " checks passed");
})().catch(e => { console.error(e.message.slice(0, 600)); process.exit(1); });
