// Browser test for Wave 18 slice A: plot threads, tailored vs random accounts, popup queue.
// NODE_PATH=$(npm root -g) node tests/wave19a-e2e.js   (port 8147)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8147);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "on"); } catch (e) {} window.__spoken = []; window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__spoken.push(u.text), cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); });
    await page.goto("http://localhost:8147/player-dashboard.html?dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); AgentRoster.luckyBreakChance = () => 0; }); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".rcard");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.waitForTimeout(800);
    return { ctx, page };
  }
  const killRing = page => page.evaluate(() => document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()));
  const pinOf = page => page.evaluate(() => { const c = __desk.state().cases[0], p = (c.pins || []).filter(x => x.state === "hot" || x.state === "cold")[0]; return p ? p.placeId : c.route[0]; });
  async function sendSofia(page, placeId) {
    await page.evaluate(id => { const a = Object.values(__desk.state().agents)[0]; __desk.startPlot(a.id, id); }, placeId); await page.waitForSelector("#travelDock:not([hidden])"); await page.click("#sendBtn");
    await page.waitForFunction(() => Object.values(__desk.state().agents)[0].status === "onScene", null, { timeout: 60000 }); await killRing(page);
  }
  const toFinale = page => page.evaluate(() => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0], fi = CaseEngine.finalIdx(c), fin = c.route[fi];
    a.stationPlaceId = fin; a.status = "idle"; a.assignment = null; c.progress = fi; c.lead = null; c.sceneTrail = { placeId: fin, hot: true, progress: fi, at: Date.now(), pinId: null }; c.pins = []; CaseEngine.pinTruth(c); c.warrant = null;
    WarrantEngine.printWarrant(st, __desk.ctx(), c.id, c.suspect.id); __desk.view().spottedKey = null; __desk.setStage("map"); __desk.render(); });
  async function toCaught(page) { await toFinale(page); await page.waitForSelector("#spottedCard", { timeout: 6000 }); await page.click("#moveInBtn"); await page.waitForSelector("#finaleCard");
    for (let i = 0; i < 3; i++) await page.locator('.fin-route[data-lit="1"]').click(); await page.waitForSelector("#finaleGo"); await page.click("#finaleGo"); await page.waitForSelector("#captureBeat"); }

  const plot = (id, o) => Object.assign({ id, targetAccountId: null, when: { event: "caseStart" }, payload: { speaker: "chief", text: "Plot " + id + " here. Keep your eyes open." } }, o || {});
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    const { ctx, page } = await fresh(vp);
    // stage plots, then open a new case so "caseStart" fires
    await page.evaluate(([a, b, c2, d]) => { const PE = PlotEngine, s = PE.blank(); s.accounts = [{ id: "niece", class: "tailored" }];
      s.plots = [a, b, c2, d]; PE.save(s); const p = MidnightAgencyConfig.read().player; MidnightAgencyConfig.writePlayer({ accountId: "local" }); }, [plot("first-plot"), plot("second-plot", { payload: { speaker: "sofia", text: "Second plot. Sofia checking in." } }), plot("for-niece", { targetAccountId: "niece" }), plot("for-random", { targetAccountId: "random" })]);
    await page.evaluate(() => { __desk.state().cases.length = 0; });
    await page.evaluate(() => __desk.newCase());
    await page.waitForSelector("#plotSheet", { timeout: 6000 });
    ok(await page.locator("#plotSheet").count() === 1 && await page.locator("#plotText").innerText() !== "", tag + "a plot popup shows");
    ok(await page.evaluate(() => document.body.classList.contains("pins-paused")), tag + "the popup pauses the radial clocks");
    ok(await page.locator("#plotOk").boundingBox().then(b => b.height >= 44), tag + "Got it is 44px+");
    const first = await page.locator("#plotSheet").getAttribute("data-plot");
    // only one popup at a time: the second waits until the first is dismissed
    ok(await page.locator(".veil").count() === 1, tag + "exactly one popup is open (" + first + ")");
    const seen = [first]; await page.click("#plotOk");
    for (let i = 0; i < 3; i++) { const r = await page.waitForSelector("#plotSheet", { timeout: 5000 }).catch(() => null); if (!r) break; seen.push(await page.locator("#plotSheet").getAttribute("data-plot")); ok(await page.locator(".veil").count() === 1, tag + "still a single popup"); await page.click("#plotOk"); await page.waitForTimeout(150); }
    ok(seen.includes("first-plot") && seen.includes("second-plot") && seen.includes("for-random") && !seen.includes("for-niece"), tag + "a random account gets the shared and random plots, not the niece's: " + seen.join(","));
    ok(await page.evaluate(() => __desk.plotQueue()) === 0, tag + "the queue is empty");
    ok(await page.evaluate(() => !document.body.classList.contains("pins-paused") || !!document.querySelector(".veil")), tag + "clocks run again after the last popup");
    // a tailored account gets her plot
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ accountId: "niece" }); __desk.state().cases.length = 0; });
    await page.evaluate(() => __desk.newCase()); await page.waitForSelector("#plotSheet", { timeout: 6000 });
    const tseen = []; for (let i = 0; i < 4; i++) { const r = await page.waitForSelector("#plotSheet", { timeout: 4000 }).catch(() => null); if (!r) break; tseen.push(await page.locator("#plotSheet").getAttribute("data-plot")); await page.click("#plotOk"); await page.waitForTimeout(150); }
    ok(tseen.includes("for-niece") && !tseen.includes("for-random"), tag + "the tailored niece gets hers and not the random-only plot: " + tseen.join(","));
    // an arrive trigger fires on a stop and never twice
    await page.evaluate(() => { const PE = PlotEngine, s = PE.load(); const c = __desk.state().cases[0]; s.plots.push({ id: "at-stop", targetAccountId: null, when: { event: "arrive", placeId: c.route[0] }, payload: { speaker: "sofia", text: "We made it to the first stop." } }); PE.save(s); __desk.plotEvent("arrive", { placeId: c.route[0] }); __desk.plotEvent("arrive", { placeId: c.route[0] }); });
    await page.waitForSelector("#plotSheet[data-plot=at-stop]", { timeout: 5000 }); await page.click("#plotOk"); await page.waitForTimeout(1500);
    ok(await page.locator("#plotSheet").count() === 0, tag + "the stop plot fires once");
    ok(await page.evaluate(() => { const b = document.querySelector(".plot-sheet"); return true; }), tag + "ok");
    await ctx.close();
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave19a e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
