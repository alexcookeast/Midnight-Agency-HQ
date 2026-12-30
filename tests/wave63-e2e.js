// Browser test for Sofia's clue walkthrough: three steps on a torn-code ticket, the Factbook round trip, blocked look-alikes,
// and no overlapping boxes. NODE_PATH=$(npm root -g) node tests/wave63-e2e.js   (port 8263; SHOTS=dir saves screenshots)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8263);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(), errs = [];
  for (const [width, height, motion] of [[1280, 800, "no-preference"], [1024, 600, "no-preference"], [1280, 800, "reduce"], [1024, 600, "reduce"]]) {
    const tag = width + "x" + height + " " + motion + ": ";
    const ctx = await b.newContext({ viewport: { width, height }, serviceWorkers: "block", reducedMotion: motion }); const page = await ctx.newPage(); page.on("pageerror", e => errs.push(e.message));
    await page.route(/open-meteo/, r => r.fulfill({ status: 404, body: "" }));
    await page.addInitScript(() => sessionStorage.setItem("midnight_agency_gate_v1", "dev"));
    await page.goto("http://localhost:8263/player-dashboard.html?speed=30&counter=0"); await page.waitForSelector(".cm-country"); await page.waitForFunction(() => window.__desk);
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true, stars: 1, solved: 1 }); if (!__desk.state().cases.length) __desk.newCase(); });
    await page.waitForTimeout(500);
    await page.evaluate(() => {
      document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); document.getElementById("layer").innerHTML = "";
      const st = __desk.state(), c = st.cases[0], a = st.agents[CaseEngine.partnerIds(st)[0]], vienna = WorldFactbook.extraPlaces().find(p => p.capital && p.iso2 === "AT").id;
      const lima = "c-pe-lima"; c.route[0] = lima; c.route[1] = "sydney"; a.stationPlaceId = lima; a.status = "onScene"; a.assignment = { caseId: c.id, toPlaceId: lima, arrived: true, legs: [] };
      c.progress = 0; c.lead = 1; c.ruledOut = {}; c.coach = null; c.pins = [];
      Object.assign(c.stops[1], { placeId: "sydney", delivered: true, revealed: false, candidateIds: ["sydney", vienna, "tokyo"], parts: [{ key: "code", value: "AU", text: "dropped a torn ticket" }, { key: "money", value: "AUD", text: "paid with dollars" }, { key: "greeting", value: "English", text: "left a note that said Thank you" }] });
      __desk.setStage("scene"); __desk.render(); FieldFlow.choose();
    });
    // every pair of boxes that must stay apart, and everything must be on screen
    const layout = async step => {
      await page.waitForTimeout(motion === "reduce" ? 150 : 500);
      const bad = await page.evaluate(() => {
        const box = s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return r.width ? { s, l: r.left, t: r.top, r: r.right, b: r.bottom } : null; };
        const hit = (a, b) => a && b && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
        const sheet = box(".sf-pick"), coach = box("#destClue"), sofia = box("#sofiaWin"), tk = box(".sf-pick .tk"), grid = box(".sf-grid"), head = box(".sf-pickhead"), out = [];
        [[sheet, coach], [sheet, sofia], [coach, sofia], [tk, grid], [tk, head]].forEach(p => { if (hit(p[0], p[1])) out.push(p[0].s + " overlaps " + p[1].s); });
        [sheet, coach, tk].forEach(x => { if (x && (x.l < 0 || x.t < 0 || x.r > innerWidth || x.b > innerHeight)) out.push(x.s + " is off screen"); });
        document.querySelectorAll("#destClue button").forEach(e => { const r = e.getBoundingClientRect(); if (r.height < 44 || r.width < 44) out.push(e.id + " is under 44px"); });
        const s = document.querySelector(".sf-pick"); if (s.scrollHeight > s.clientHeight + 1) out.push("picker scrolls by " + (s.scrollHeight - s.clientHeight));
        const x = document.querySelector(".sf-pick .tk-stub"), ex = x.querySelector(".tk-extras"); if (ex && (ex.getBoundingClientRect().bottom > x.getBoundingClientRect().bottom + 1 || x.querySelector("small").getBoundingClientRect().top < x.getBoundingClientRect().top - 1)) out.push("stub text is clipped");
        return out;
      });
      ok(!bad.length, tag + step + ": " + bad.join("; "));
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "coach " + step + " " + width + "x" + height + (motion === "reduce" ? " still" : "") + ".png") });
    };
    const said = () => page.locator(".sf-coach-text").innerText();
    ok(await page.locator("#destPanel h1").innerText() === "Where is the suspect headed to next?", tag + "the heading");
    ok(await page.evaluate(() => ["#sceneActions", "#sofiaNext"].every(s => { const e = document.querySelector(s); return !e || e.getBoundingClientRect().width === 0; })), tag + "no city menu or old line behind the picker");
    ok(/A\$[\d,]+/.test(await page.locator(".sf-pick .tk-extras").innerText()), tag + "the fare carries its currency");
    ok(await page.locator(".sf-pick .tk-head b").evaluate(e => e.textContent === "LATAM Airlines" && e.scrollWidth <= e.clientWidth + 1), tag + "a real airline from Lima, not clipped");
    ok(await page.locator(".sf-pick .tk-code").innerText() === "AU" && await page.locator(".sf-pick .tk-blot").count() === 1, tag + "two letters and a blot, no question mark");
    ok(await page.locator("#destBack").evaluate(e => getComputedStyle(e, "::before").content === '"\u00d7"' && e.getAttribute("aria-label") === "Close"), tag + "the picker closes with a cross");
    ok(/AU could be Australia or Austria/.test(await said()), tag + "step one names the pair: " + await said()); await layout("step 1");
    await page.click("#coachNext"); ok(/purchased using Australian dollars|note says Thank you/.test(await said()), tag + "step two names a ticket clue: " + await said()); await layout("step 2");
    await page.click("#coachBook"); ok(await page.locator("#destPanel").count() === 0 && await page.locator("#layer > *").count() === 1, tag + "the Factbook is the only sheet open");
    await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    if (!(await page.locator("#destPanel").count())) await page.evaluate(() => FieldFlow.choose());
    ok(/Your turn/.test(await said()), tag + "back from the Factbook she is on step three"); await layout("step 3");
    await page.click('[data-dest^="c-at"] .sf-go');
    ok(/No case lead in Vienna/.test(await said()) && await page.locator("#destPanel").count() === 1 && await page.evaluate(() => Object.values(__desk.state().agents).every(a => a.status !== "traveling")), tag + "a look-alike capital keeps her where she is"); await layout("look-alike");
    ok(!(await page.locator("#destPanel").innerText()).includes(await page.evaluate(() => __desk.state().cases[0].suspect.displayName)), tag + "no suspect name in the picker");
    await page.click("#destBack"); ok(await page.locator("#destPanel").count() === 0, tag + "the cross closes the picker");
    await page.evaluate(() => FieldFlow.choose()); await page.keyboard.press("Escape"); ok(await page.locator("#destPanel").count() === 0, tag + "Escape closes it too");
    await page.evaluate(() => { const c = __desk.state().cases[0]; c.coach = null; c.pins = [{ id: "p", placeId: "sydney", state: "cold", durationMs: 1, elapsedMs: 1 }]; document.getElementById("layer").innerHTML = ""; FieldFlow.choose(); });
    ok(/Trail went cold, but pick a city/.test(await said()), tag + "a cold trail says what to do"); await layout("cold");
    // a case saved with a flag ticket comes back as a torn-code ticket
    await page.evaluate(() => { const c = __desk.state().cases[0]; c.pins = []; c.stops[1].parts = [{ key: "flag", value: "f", text: "dropped a ticket stub showing the flag", flagSrc: "assets/flags/au.svg" }]; CaseEngine.save(__desk.state()); });
    await page.reload(); await page.waitForFunction(() => window.__desk && __desk.state() && __desk.state().cases.length);
    ok(await page.evaluate(() => __desk.state().cases[0].stops[1].parts.map(p => p.key).join() === "code,money,greeting"), tag + "a saved flag ticket is converted");
    await ctx.close();
  }
  ok(!errs.length, "page errors: " + errs.join(" | ")); await b.close(); srv.close(); console.log("wave63 e2e OK -", n, "checks");
})().catch(e => { console.error(e.message || e); process.exit(1); });
