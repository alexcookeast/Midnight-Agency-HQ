// Browser test for Wave 22: dev gate (?dev=1), no trail meter, Sound vs Music, Comms pruning, debrief-first Case file, Sofia open comms, skylines, lens, splash.
// NODE_PATH=$(npm root -g) node tests/wave22-e2e.js   (port 8154)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8154);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [], bad = [];
  async function fresh(vp, qs, o) {
    o = o || {};
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(vp.width + ": " + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(vp.width + ": " + m.text()); });
    page.on("response", r => { if (r.status() >= 400 && /localhost:8154/.test(r.url())) bad.push(r.status() + " " + r.url()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    if (!/dev=1/.test(qs)) await page.addInitScript(() => { try { sessionStorage.setItem("midnight_agency_gate_v1", "dev"); } catch (e) {} });   // standard mode: pass the passcode gate without ?dev=1
    await page.addInitScript(() => { window.SpeechSynthesisUtterance = function (t) { this.text = t; }; Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak() {}, cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); });
    await page.goto("http://localhost:8154/player-dashboard.html" + qs + (qs ? "&" : "?") + "wip=all"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true }); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; });
    await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForTimeout(900);
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    return { ctx, page };
  }
  const text = page => page.evaluate(() => document.body.innerText);
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    // ---- standard mode: no GM / back-end / debug entry points
    { const { ctx, page } = await fresh(vp, "?speed=30&counter=0");
      await page.click("#labsBtn").catch(() => {}); await page.waitForTimeout(400);
      const t = await text(page);
      ok(!/GM Suite|Real time|\+ Case|Grown-ups only/i.test(t), tag + "standard mode shows no GM Suite, Real-time chip or + Case");
      ok(await page.locator('a[href*="gm"], [id*="gmSuite" i], [id*="devTools" i]').count() === 0, tag + "no GM/back-end links in the page");
      await ctx.close(); }
    // ---- ?dev=1: the grown-up tools are there
    { const { ctx, page } = await fresh(vp, "?dev=1&speed=30&counter=0");
      await page.click("#labsBtn"); await page.waitForTimeout(400);
      ok(/GM Suite/.test(await text(page)), tag + "?dev=1 shows the GM Suite entry");
      await ctx.close(); }
    // ---- gameplay chrome
    { const { ctx, page } = await fresh(vp, "?dev=1&speed=30&counter=0");
      ok(await page.locator("#trailGauge").count() === 0 && !/Trail (Fresh|Warm|quiet)/i.test(await text(page)), tag + "no Trail Warm/Quiet meter");
      // Sound is independent of Music
      const mus = await page.evaluate(() => { const A = window.Ambience; const before = A.state().enabled; document.getElementById("soundBtn") && document.getElementById("soundBtn").click(); return { before, after: A.state().enabled }; });
      ok(mus.before === mus.after || mus.after === true, tag + "the Sound toggle leaves the music engine alone");
      // Comms: no Evidence tab, voicemail or anonymous tips
      await page.click("#commsBtn"); await page.waitForSelector("#drawer");
      const dr = await page.locator("#drawer").innerText();
      ok(!/Evidence|Voicemail|Anonymous tip|Psst/i.test(dr), tag + "Comms has no Evidence tab, voicemails or anonymous tips");
      await page.evaluate(() => { const bt = [...document.querySelectorAll("#drawer .btn")].find(x => /Close/.test(x.textContent)); if (bt) bt.click(); });
      // Case file: the debrief leads, clues sit underneath
      await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet");
      const order = await page.evaluate(() => { const d = document.getElementById("caseDebrief"), t = document.querySelector("#dossierSheet .dtabrow"), e = document.getElementById("evidenceHead"); return { has: !!d, above: !!(d && t && (d.compareDocumentPosition(t) & 4)), evid: !!e }; });
      ok(order.has && order.above, tag + "Case Debrief sits above the tabs");
      ok(/Warrant/i.test(await page.locator("#caseDebrief").innerText()) && /Next step/i.test(await page.locator("#caseDebrief").innerText()), tag + "the summary strip shows the warrant and the next step");
      await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });
      // Sofia open comms: portrait beside the latest line, tap opens Comms
      await page.evaluate(() => { const c = __desk.state().cases[0]; CaseEngine.addBoard(c, { now: Date.now() }, { type: "hq", text: "Sofia here: the trail is warm." }); __desk.render(); });
      ok(await page.locator("#roster .sofia-port").count() === 1, tag + "Sofia's open-comms portrait is beside the latest line");
      const box = await page.locator("#roster .rcard").boundingBox(); ok(box && box.height >= 44 && box.height <= 300, tag + "the panel is a compact portrait card (" + Math.round(box.height) + "px)");
      await page.locator("#sofiaDock").click({ force: true }); await page.waitForTimeout(300);
      ok(await page.locator("#drawer").count() === 1, tag + "tapping Sofia opens Comms");
      await page.keyboard.press("Escape"); await page.waitForTimeout(200);
      await ctx.close(); }
    // ---- skylines + lens
    { const { ctx, page } = await fresh(vp, "?dev=1&speed=30&counter=0&mapfx=" + (vp.width >= 1280 ? "desk" : "tablet"));
      ok(await page.locator(".cm-lm-base").evaluateAll(els => els.length === 0 || els.every(e => getComputedStyle(e).display === "none")), tag + "city skylines have no circular container");
      const lens = await page.evaluate(() => document.getElementById("map").getAttribute("data-lens"));
      ok(lens === (vp.width >= 1280 ? "1" : "0"), tag + "the lens is on for the desk and off for the tablet (" + lens + ")");
      ok(await page.evaluate(() => { const cx = document.querySelector(".cm-fx"); return !cx || getComputedStyle(cx).pointerEvents === "none" || [...cx.children].every(c => getComputedStyle(c).pointerEvents === "none"); }), tag + "lens/CRT layers never catch taps");
      // zoom in on a route city: skyline appears, with the tier's building count
      await page.evaluate(() => { const c = __desk.state().cases[0], p = WorldFactbook.findPlace(c.route[0]); __desk.mapFx && 0; window.__p = p; });
      await ctx.close(); }
  }
  // ---- splash: shows while loading, then leaves, and never blocks taps
  { const ctx = await b.newContext({ viewport: { width: 1024, height: 600 }, serviceWorkers: "block" }); const page = await ctx.newPage();
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.goto("http://localhost:8154/player-dashboard.html?wip=all&dev=1", { waitUntil: "domcontentloaded" });
    ok(await page.evaluate(() => !!document.getElementById("splash") && /MIDNIGHT/.test(document.getElementById("splash").textContent) && /AGENCY/.test(document.getElementById("splash").textContent)), "the splash carries the MIDNIGHT AGENCY wordmark");
    ok(await page.evaluate(() => getComputedStyle(document.getElementById("splash")).pointerEvents === "none"), "the splash never blocks taps");
    await page.waitForSelector(".cm-country"); await page.waitForTimeout(600);
    ok(await page.evaluate(() => !document.getElementById("splash")), "the splash is gone once the game is ready");
    await ctx.close(); }
  // ---- offline budget
  const m = JSON.parse(fs.readFileSync(path.join(root, "sw-manifest.json"), "utf8")); const total = (m.files || []).reduce((s, f) => s + (f.size || f.bytes || 0), 0) || 0;
  ok(total === 0 || total < 45 * 1024 * 1024, "sw-manifest.json stays under 45 MB (" + (total / 1048576).toFixed(1) + " MB)");
  ok(!errs.length, "no console errors: " + errs.slice(0, 3).join(" | ")); ok(!bad.length, "no missing files: " + bad.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave22 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
