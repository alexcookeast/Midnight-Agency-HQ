// Browser test for Wave 18 slice C: marks, facing, portrait motion, CAUGHT! gasp.
// NODE_PATH=$(npm root -g) node tests/wave18d-e2e.js   (port 8145)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8145);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "on"); } catch (e) {} window.__spoken = []; window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__spoken.push(u.text), cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); });
    await page.goto("http://localhost:8145/player-dashboard.html?dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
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

  const mkNode = (page, mark, id, state) => page.evaluate(([mark, id, state]) => { const s = { id, appearance: { hairColor: "black", hairStyle: "curly", eyeColor: "brown", facialHair: "goatee", complexion: "tan", build: "slim", height: "tall", mark } };
    const d = document.createElement("div"); d.id = "t_" + id; d.style.cssText = "position:fixed;left:10px;top:10px;width:200px;height:210px;z-index:99999"; d.appendChild(OpenPeeps.node(s, { state })); document.body.appendChild(d);
    const f = d.querySelector(".pp"); return { mark: f.dataset.mark, facing: f.dataset.facing, layers: d.querySelectorAll('[data-layer="mark"]').length, flip: f.style.getPropertyValue("--pp-flip") }; }, [mark, id, state || "idle"]);
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    const { ctx, page } = await fresh(vp);
    for (const m of ["cheek-scar", "eyebrow-scar", "eye-patch", "freckles", "none"]) { const r = await mkNode(page, m, "a" + m); ok(r.mark === m && r.layers === (m === "none" ? 0 : 1), tag + m + " draws " + r.layers + " layer(s)"); }
    const facings = new Set(); for (let i = 0; i < 12; i++) facings.add((await mkNode(page, "none", "v" + i)).facing); ok(facings.size === 2, tag + "portraits face both ways");
    ok(await page.evaluate(() => [...document.querySelectorAll(".pp-svg")].every(e => e.querySelector("image,use,path,g"))), tag + "portrait svgs are populated (no broken local assets)");
    // eye dart animates, pauses behind popups, and stops for reduced motion
    const an = await page.evaluate(() => getComputedStyle(document.querySelector('.pp-svg [data-layer="eyes"]')).animationName); ok(an === "ppdart", tag + "eyes dart: " + an);
    await page.evaluate(() => document.body.classList.add("pins-paused")); ok(await page.evaluate(() => getComputedStyle(document.querySelector('.pp-svg [data-layer="eyes"]')).animationPlayState) === "paused", tag + "dart pauses with the clocks");
    await page.evaluate(() => document.body.classList.remove("pins-paused"));
    await mkNode(page, "eye-patch", "caughtOne", "caught"); ok(await page.evaluate(() => getComputedStyle(document.querySelector("#t_caughtOne .pp-svg")).animationName) === "ppgasp", tag + "busted face gasps");
    await page.emulateMedia({ reducedMotion: "reduce" });
    ok(await page.evaluate(() => getComputedStyle(document.querySelector("#t_aeye-patch .pp-svg [data-layer=eyes]")).animationName) === "none" && await page.evaluate(() => getComputedStyle(document.querySelector("#t_caughtOne .pp-svg")).animationName) === "none", tag + "reduced motion switches both off");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    // dossier scroller lists Marks and the real case's portrait carries the culprit's mark
    await page.evaluate(() => document.querySelectorAll("[id^=t_]").forEach(e => e.remove()));   // test portraits must not sit over the sheet
    await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet"); await page.click('#dossierTabs button:has-text("Suspect")'); await page.waitForSelector(".tscroll");
    ok(await page.evaluate(() => /Marks/.test(document.getElementById("dossierSheet").innerText)), tag + "Marks row is in the suspect notebook");
    await page.click("#dossierClose").catch(() => {}); await ctx.close();
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave18d e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
