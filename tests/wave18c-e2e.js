// Browser test for Wave 18 slice B: trait scrollers, suspect file popup, Chief debrief popup, agent profile.
// NODE_PATH=$(npm root -g) node tests/wave18c-e2e.js   (port 8144)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8144);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "on"); } catch (e) {} window.__spoken = []; window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__spoken.push(u.text), cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); });
    await page.goto("http://localhost:8144/player-dashboard.html?dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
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

  const fits = (page, sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return r.top >= -1 && r.left >= -1 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1; }, sel);
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    const { ctx, page } = await fresh(vp);
    // ---- scrollers
    await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet"); await page.click('#dossierTabs button:has-text("Suspect")'); await page.waitForSelector(".tscroll");
    const g0 = await page.evaluate(() => ({ rows: document.querySelectorAll(".tscroll").length, vals: [...document.querySelectorAll(".ts-val")].map(e => e.firstChild.textContent), sus: document.querySelectorAll(".sus").length, known: document.querySelectorAll(".tscroll.known").length }));
    ok(g0.rows >= 6 && g0.vals.every(v => v === "?") && g0.known === 0, tag + "every trait is a ◀ ▶ scroller and nothing is pre-selected: " + g0.vals.join(" "));
    const bt = await page.evaluate(() => { const r = document.querySelector('.tscroll[data-trait="hairColor"] .ts-next').getBoundingClientRect(); return [r.width, r.height]; }); ok(bt[0] >= 44 && bt[1] >= 44, tag + "the arrows are 44px targets");
    await page.click('.tscroll[data-trait="hairColor"] .ts-next');
    const g1 = await page.evaluate(() => ({ v: document.querySelector('.tscroll[data-trait="hairColor"] .ts-val').firstChild.textContent, known: !!document.querySelector('.tscroll[data-trait="hairColor"].known'), sus: document.querySelectorAll(".sus").length, why: !!document.querySelector('[data-why="hairColor"]') }));
    ok(g1.v !== "?" && g1.known && g1.why && g1.sus <= g0.sus, tag + "turning it picks an option and narrows the lineup (" + g0.sus + " -> " + g1.sus + "): " + g1.v);
    await page.click('.tscroll[data-trait="hairColor"] .ts-prev'); ok(await page.evaluate(() => document.querySelector('.tscroll[data-trait="hairColor"] .ts-val').firstChild.textContent) === "?", tag + "turning back returns to '?'");
    ok(await page.evaluate(() => { const d = document.querySelector("#dossierSheet").getBoundingClientRect(); return d.bottom <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth; }), tag + "the Dossier still fits with the scrollers");
    // ---- full-file popup
    await page.locator(".sus").first().click(); await page.waitForSelector("#suspectFile");
    const f = await page.evaluate(() => ({ dossierGone: !document.getElementById("dossierSheet"), busy: __desk.popupBusy(), paused: document.body.classList.contains("pins-paused"), grid: !!document.querySelector("#suspectFile #traitGrid"), pp: !!document.querySelector("#suspectFile .pp, #suspectFile svg"), inline: document.querySelectorAll(".card.dossier").length }));
    ok(f.dossierGone && f.busy && f.grid && f.inline === 1, tag + "selecting a suspect opens a dedicated full-file popup (single popup, clocks paused)");
    await page.waitForTimeout(150); ok(await page.evaluate(() => document.body.classList.contains("pins-paused")), tag + "the radial clocks are paused behind it");
    ok(await fits(page, "#suspectFile"), tag + "the file fits the screen without clipping");
    ok(await page.evaluate(() => [...document.querySelectorAll("#suspectFile button")].every(x => x.getBoundingClientRect().height >= 40)), tag + "its buttons are easy to hit");
    await page.click("#filePick"); await page.waitForSelector("#dossierSheet"); ok(await page.locator("#selectedNote").count() === 1, tag + "choosing from the file returns to the dossier with the suspect selected");
    await page.locator(".sus").first().click(); await page.waitForSelector("#suspectFile"); await page.click("#fileBack"); await page.waitForSelector("#dossierSheet"); await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });
    // ---- profile (before the arrest)
    await page.click("#agentChip"); await page.waitForSelector("#passportPop");
    const p0 = await page.evaluate(() => ({ name: document.querySelector("#agentChip .who-name").textContent + " " + document.querySelector("#agentChip .who-rank").textContent, c: document.getElementById("pfCities").innerText, a: document.getElementById("pfArrests").innerText, l: document.getElementById("pfLab").innerText }));
    ok(/recruit|agent/i.test(p0.name) && /Cities visited/.test(p0.c) && /Arrests made/.test(p0.a) && /Lab score/.test(p0.l), tag + "the Agent Profile shows cities visited, arrests made and lab score");
    ok(await fits(page, "#passportPop"), tag + "the passport fits the screen"); await page.click("#ppClose");
    // ---- arrest -> report -> the Chief's call is a popup
    await toCaught(page); await page.click("#captureNext"); await page.waitForSelector("text=Back to the desk");
    await page.evaluate(() => { document.querySelectorAll(".ring").forEach(e => e.remove()); });
    await page.click("text=Back to the desk"); await page.waitForSelector("#chiefCall", { timeout: 5000 });
    const cc = await page.evaluate(() => { const r = document.getElementById("chiefCall").getBoundingClientRect(), cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2; return { body: document.getElementById("chiefCallBody").textContent, centred: Math.abs(cx - innerWidth / 2) < 40 && Math.abs(cy - innerHeight / 2) < innerHeight * 0.3, fits: r.top >= 0 && r.bottom <= innerHeight + 1 && r.right <= innerWidth + 1, busy: __desk.popupBusy(), ring: document.querySelectorAll(".ring").length, spoke: window.__spoken.some(t => t.length > 10), unread: __desk.state().cases[0].comms.filter(m => /^chief-wrap-/.test(m.boardId) && m.state === "new").length }; });
    ok(cc.body.length > 10 && cc.centred && cc.fits && cc.busy, tag + "the Chief's debrief is a front-and-centre popup: " + cc.body);
    ok(cc.ring === 0 && cc.unread === 0, tag + "no ring banner, and the call is already marked read");
    await page.click("#chiefCallOk"); await page.waitForTimeout(250); ok(await page.locator("#chiefCall").count() === 0 && !(await page.evaluate(() => __desk.popupBusy() && !document.querySelector("#chiefOffer"))), tag + "it closes cleanly and the clocks are free again (the next case offer may ring)");
    await page.addLocatorHandler(page.locator("#chiefOfferLater"), l => l.click());   // the next case offer may ring at any moment
    await page.click("#agentChip"); await page.waitForSelector("#pfArrests");
    ok(await page.evaluate(() => /^1\b/.test(document.querySelector("#pfArrests .pf-n").textContent.trim())), tag + "the arrest shows up in the profile"); await ctx.close();
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave18c e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
