// Browser test for Wave 18 slice D: Sofia hands-on coach, Chief scripts, GM Suite Script Editor.
// NODE_PATH=$(npm root -g) node tests/wave18e-e2e.js   (port 8146)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8146);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "on"); } catch (e) {} window.__spoken = []; window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__spoken.push(u.text), cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); });
    await page.goto("http://localhost:8146/player-dashboard.html?dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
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

  const close = page => page.evaluate(() => { document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    const { ctx, page } = await fresh(vp);
    await page.evaluate(() => __desk.startCoach(__desk.state().cases[0]));
    await page.waitForSelector("#sofiaCoach");
    const cs = () => page.evaluate(() => ({ idx: __desk.coachState() && __desk.coachState().idx, txt: (document.getElementById("coachText") || {}).textContent || "" }));
    let s = await cs(); ok(s.idx === 0 && /crime scene/.test(s.txt), tag + "step 1 sends her to the crime scene: " + s.txt);
    const box = await page.locator("#sofiaCoach").boundingBox(); ok(box.y >= 0 && box.x >= 0 && box.x + box.width <= vp.width && box.y + box.height < vp.height / 2, tag + "the card sits at the top and fits");
    ok((await page.locator("#coachSkip").boundingBox()).height >= 44, tag + "skip is 44px+");
    await page.waitForSelector("#nextTravel.coach-glow", { timeout: 4000 });
    await page.click("#nextTravel"); await page.waitForSelector("#travelDock:not([hidden])"); await page.click("#sendBtn");
    await page.waitForFunction(() => __desk.coachState().idx >= 1, null, { timeout: 5000 }); s = await cs(); ok(/get there/.test(s.txt), tag + "travelling -> look around: " + s.txt);
    await page.waitForFunction(() => Object.values(__desk.state().agents)[0].status === "onScene", null, { timeout: 60000 }); await close(page);
    await page.waitForSelector("#sceneClose"); await page.waitForTimeout(600);
    await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; }); await page.locator("#sceneClose").click();
    await page.waitForFunction(() => __desk.coachState().idx >= 2, null, { timeout: 8000 }); s = await cs(); ok(/Case file/.test(s.txt) && /warrant first/i.test(s.txt), tag + "location closed -> warrant: " + s.txt);
    await page.waitForSelector("#caseBtn.coach-glow", { timeout: 4000 });
    await page.evaluate(() => { const c = __desk.state().cases[0]; c.warrant = { suspectId: c.suspect.id, name: "Test" }; __desk.render(); });
    await page.waitForFunction(() => __desk.coachState().idx >= 3, null, { timeout: 5000 }); s = await cs(); ok(/Warrant printed/.test(s.txt) && /training complete/i.test(await page.locator("#sofiaCoach").innerText()), tag + "warrant printed -> send-off: " + s.txt);
    await page.click("#coachSkip"); ok(await page.locator("#sofiaCoach").count() === 0 && (await page.locator(".coach-glow").count()) === 0, tag + "Got it dismisses the card and the glow");
    // reduced motion turns the pulse off
    await page.evaluate(() => document.body.insertAdjacentHTML("beforeend", '<i id="gl" class="coach-glow"></i>')); await page.emulateMedia({ reducedMotion: "reduce" });
    ok(await page.evaluate(() => getComputedStyle(document.getElementById("gl")).animationName) === "none", tag + "reduced motion: no pulse");
    await ctx.close();
  }
  // ---- GM Suite Script Editor: edit, the game reads it, restore
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }), page = await ctx.newPage(); page.on("pageerror", e => errs.push(e.message));
    await page.goto("http://localhost:8146/gm-suite/midnight-agency-backend.html"); await page.waitForSelector("#scriptEditMount .se-row", { state: "attached" });
    ok(await page.locator("#scriptEditMount [data-key=chiefSendoffGeneral]").count() === 1 && await page.locator("#scriptEditMount [data-key=sofiaTutorial3]").count() === 1 && await page.locator('#scriptEditMount [data-key="CHIEF.caseOpen"]').count() === 1, "editor lists the Chief send-off, Sofia's training and the quick lines");
    await page.evaluate(() => { document.querySelectorAll("#scriptEditMount details").forEach(d => d.open = true); document.getElementById("scriptPanel").classList.remove("gm-secret"); });
    await page.fill("#scriptEditMount [data-key=chiefSendoffGeneral]", "Welcome aboard, recruit. Go well, and have a wonderful career.");
    await page.fill("#scriptEditMount [data-key=chiefPromotion]", "Promoted to {rank}!");
    ok(/saved in this browser/.test(await page.locator("#scriptMsg").innerText()), "editing saves at once");
    await page.fill("#scriptEditMount [data-key=chiefPromotion]", "Promoted!"); ok(/placeholder/.test(await page.locator('[data-row=chiefPromotion] .se-warn').innerText()), "dropping {rank} warns");
    await page.fill("#scriptEditMount [data-key=chiefPromotion]", "Promoted to {rank}!");
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("midnight_agency_dialogue_v1")));
    ok(stored.scripts.chiefSendoffGeneral.startsWith("Welcome aboard") && stored.scripts.chiefPromotion === "Promoted to {rank}!", "saved under the game's key");
    // the game uses the edited line in the Chief's call and the wrap-up
    const g = await ctx.newPage(); g.on("pageerror", e => errs.push(e.message));
    await g.goto("http://localhost:8146/player-dashboard.html?dev=1"); await g.waitForSelector(".cm-country");
    const got = await g.evaluate(() => ({ send: CallScript.welcome({ kind: "general" }).nodes.yes.say, promo: Dialogue.line("chiefPromotion", { rank: "Rookie" }) }));
    ok(/^Welcome aboard/.test(got.send) && got.promo === "Promoted to Rookie!", "the game speaks the edited lines");
    await g.close();
    await page.click("#scriptResetAll", { noWaitAfter: true }).catch(() => {}); 
    await ctx.close();
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave18e e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
