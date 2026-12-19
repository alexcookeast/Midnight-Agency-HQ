// Browser test for Wave 15: music mood shifts, radar-ping chime when candidate pins lock on, urgent crimson flash in the final 25%.
// NODE_PATH=$(npm root -g) node tests/wave15-e2e.js   (port 8144)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8144);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp, qs, sound) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(on => { try { localStorage.setItem("ma_desk_sound", on ? "on" : "off"); } catch (e) {}
      if (on) { window.__spoken = []; window.SpeechSynthesisUtterance = function (t) { this.text = t; }; Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__spoken.push(u.text), cancel() {}, getVoices() { return []; }, onvoiceschanged: null, addEventListener() {} } }); } }, !!sound);
    await page.goto("http://localhost:8144/player-dashboard.html?dev=1&speed=30" + (qs || "")); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); AgentRoster.luckyBreakChance = () => 0; }); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".rcard");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.waitForTimeout(1200);
    return { ctx, page };
  }
  const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1);
  const killRing = page => page.evaluate(() => document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()));
  const pin = page => page.evaluate(() => { const c = __desk.state().cases[0], p = (c.pins || []).filter(x => x.state === "hot" || x.state === "cold")[0]; return p ? { placeId: p.placeId, state: p.state, elapsed: p.elapsedMs, dur: p.durationMs, route0: c.route[0] } : null; });
  const ringOffset = page => page.evaluate(() => { const r = document.querySelector(".cm-alert .cm-ring"); return r ? { off: Number(r.getAttribute("stroke-dashoffset")), dash: Number(r.getAttribute("stroke-dasharray")), frac: Number(r.closest(".cm-alert").getAttribute("data-frac")) } : null; });
  async function sendSofia(page, placeId) {
    await page.evaluate(id => { const a = Object.values(__desk.state().agents)[0]; __desk.startPlot(a.id, id); }, placeId); await page.waitForSelector("#travelDock:not([hidden])"); await page.click("#sendBtn");
    await page.waitForFunction(() => { const a = Object.values(__desk.state().agents)[0]; return a.status === "onScene"; }, null, { timeout: 60000 }); await page.waitForTimeout(400); await killRing(page);
  }

  // Hot visit at the crime scene, then turn the next lead into a multi-city one (as a cold-ish visit would) so the desk has a candidate set to flag.
  async function toLead(page) {
    const p = await pin(page); await sendSofia(page, p.placeId);
    await page.evaluate(() => { const c = __desk.state().cases[0]; c.progress = 0; c.lead = 1; const st = c.stops[1]; st.revealed = false; st.delivered = true;
      const others = WorldFactbook.PLACES.filter(x => c.route.indexOf(x.id) < 0 && x.iso2 !== WorldFactbook.PLACES.find(q => q.id === c.route[1]).iso2).slice(0, 2).map(x => x.id); st.candidateIds = [c.route[1]].concat(others);
      c.pins.forEach(x => { x.state = "retired"; }); c.sceneTrail = null; const a = Object.values(__desk.state().agents)[0]; a.status = "idle"; a.assignment = null; });
    await page.evaluate(() => __desk.setStage("map")); await killRing(page);
  }
  const spy = page => page.evaluate(() => { window.__sfx = []; const o = CommsAudio.sfx; CommsAudio.sfx = k => { window.__sfx.push(k); return o(k); }; });
  const mood = page => page.evaluate(() => Ambience.state().mood);
  const waitMood = (page, m) => page.waitForFunction(m => Ambience.state().mood === m, m, { timeout: 6000 });
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    // ================= mood shifts
    { const { ctx, page } = await fresh(vp, "&pins=rookie&counter=0", true); await spy(page);
      ok(await mood(page) === "investigate", tag + "a fresh case opens in investigation mood (the crime-scene pin is not a chase yet)");
      ok(await page.evaluate(() => Ambience.state().enabled && typeof Ambience.setMood === "function" && Ambience.MOOD_NAMES.length === 4), tag + "four moods are wired in");
      await toLead(page); await waitMood(page, "pursuit"); ok(true, tag + "candidate pins counting down on a hot trail: pursuit mood");
      await page.click("#caseBtn"); await waitMood(page, "investigate"); ok(true, tag + "opening the Dossier eases back to investigation");
      await page.click("#dossierClose"); await waitMood(page, "pursuit"); ok(true, tag + "and closing it returns to pursuit");
      await page.evaluate(() => { __desk.state().cases[0].pins.forEach(p => { if (p.state === "hot") p.state = "cold"; }); __desk.render(); });
      await waitMood(page, "cold"); ok(true, tag + "a cold trail drops to the subdued cold mood");
      await page.evaluate(() => __desk.forceCounter("decoy")); await waitMood(page, "pursuit"); ok(true, tag + "a counter-attack is pursuit");
      await page.evaluate(() => { const r = __desk.state().cases[0].counter.round, b = r && document.querySelector('.ca-opt[data-pid="' + r.correctId + '"]'); if (b) b.click(); }); await page.waitForTimeout(400);
      ok(await page.evaluate(() => Ambience.state().moodBpm) > 0, tag + "the tempo glides (bpm " + await page.evaluate(() => Ambience.state().moodBpm) + ")");
      ok(await noOverflow(page), tag + "no overflow"); await ctx.close(); }
    // ================= the finale and CAUGHT
    { const { ctx, page } = await fresh(vp, "", true);
      await page.evaluate(() => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0], fi = CaseEngine.finalIdx(c), fin = c.route[fi];
        a.stationPlaceId = fin; a.status = "idle"; a.assignment = null; c.progress = fi; c.lead = null; c.sceneTrail = { placeId: fin, hot: true, progress: fi, at: Date.now(), pinId: null }; c.pins = []; CaseEngine.pinTruth(c); c.warrant = null;
        WarrantEngine.printWarrant(st, __desk.ctx(), c.id, c.suspect.id); __desk.view().spottedKey = null; __desk.setStage("map"); __desk.render(); });
      await page.waitForSelector("#spottedCard", { timeout: 6000 }); await page.click("#moveInBtn"); await page.waitForSelector("#finaleCard"); await waitMood(page, "pursuit"); ok(true, tag + "the Move In finale is pursuit");
      for (let i = 0; i < 3; i++) await page.locator('.fin-route[data-lit="1"]').click();
      await page.waitForSelector("#finaleGo"); await page.click("#finaleGo"); await page.waitForSelector("#captureBeat"); await waitMood(page, "solved"); ok(true, tag + "CAUGHT! brings the triumphant solved mood and sting");
      await ctx.close(); }
    // ================= radar-ping chime: rookie
    { const { ctx, page } = await fresh(vp, "&pins=rookie&counter=0", true); await spy(page); await toLead(page);
      await page.waitForFunction(() => window.__sfx.indexOf("lock") >= 0, null, { timeout: 8000 });
      const r = await page.evaluate(() => ({ n: window.__sfx.filter(k => k === "lock").length })); ok(r.n === 1, tag + "rookie: one radar ping when the candidate pins lock on");
      await page.waitForFunction(() => __spoken.some(t => /figure this out|flagged/.test(t)), null, { timeout: 5000 }); ok(true, tag + "Sofia speaks right after the ping, not over it");
      await ctx.close(); }
    // ================= radar-ping chime: standard (silent while held back, ping at reveal)
    { const { ctx, page } = await fresh(vp, "&pins=standard&counter=0", true); await spy(page); await toLead(page); await page.waitForTimeout(1500);
      ok(await page.evaluate(() => window.__sfx.indexOf("lock") < 0), tag + "standard: no ping while the pins are held back");
      await page.evaluate(() => { const c = __desk.state().cases[0]; c.stops[1].candidateIds.forEach(id => { if (id !== c.route[1]) c.ruledOut[id] = true; }); __desk.render(); });
      await page.waitForFunction(() => window.__sfx.indexOf("lock") >= 0, null, { timeout: 8000 }); ok(true, tag + "standard: the ping sounds when two clues connect and the pins lock on"); await ctx.close(); }
    // ================= the ping waits for Sofia to finish talking
    { const { ctx, page } = await fresh(vp, "&pins=rookie&counter=0", true); await spy(page);
      await page.evaluate(() => { speechSynthesis.speaking = true; }); await toLead(page); await page.waitForTimeout(900);
      ok(await page.evaluate(() => window.__sfx.indexOf("lock") < 0), tag + "while Sofia is mid-sentence the chime is held");
      await page.evaluate(() => { speechSynthesis.speaking = false; }); await page.waitForFunction(() => window.__sfx.indexOf("lock") >= 0, null, { timeout: 4000 }); ok(true, tag + "then it plays cleanly once she stops"); await ctx.close(); }
    // ================= mute respected
    { const { ctx, page } = await fresh(vp, "&pins=rookie&counter=0", false); await spy(page); await toLead(page); await page.waitForTimeout(2500);
      const m = await page.evaluate(() => ({ lock: window.__sfx.indexOf("lock") >= 0, en: Ambience.state().enabled, run: Ambience.state().musicRunning }));
      ok(!m.lock && m.en, tag + "sound off: no chime, and Sound no longer switches the music engine off (" + JSON.stringify(m) + ")"); await ctx.close(); }
    // ================= urgent flash in the final 25%
    { const { ctx, page } = await fresh(vp, "&pins=rookie&counter=0", true); await toLead(page);
      await page.waitForFunction(() => document.querySelectorAll(".cm-alert").length >= 3, null, { timeout: 6000 });
      const setFrac = f => page.evaluate(f => { __desk.state().cases[0].pins.forEach(p => { if (p.state === "hot") { p.durationMs = 600000; p.elapsedMs = (1 - f) * 600000; p.lastAt = Date.now(); } }); __desk.render(); }, f);
      const info = () => page.evaluate(() => { const g = document.querySelector(".cm-alert"), bg = g.querySelector(".cm-alert-bg"), cs = getComputedStyle(bg); return { urgent: g.classList.contains("cm-urgent"), name: cs.animationName, state: cs.animationPlayState, badge: getComputedStyle(g.querySelector(".cm-urgent-badge")).display, sw: parseFloat(cs.strokeWidth) }; });
      await setFrac(0.5); await page.waitForTimeout(1300); let i = await info(); ok(!i.urgent && i.name === "none", tag + "50% left: calm pin, no flash");
      await setFrac(0.2); await page.waitForTimeout(1300); i = await info(); ok(i.urgent && /pinflash/.test(i.name) && i.state === "running", tag + "20% left: the pin flashes crimson (" + i.name + "/" + i.state + ")");
      await page.click("#caseBtn"); await page.waitForTimeout(150); i = await info(); ok(i.state === "paused" && await page.evaluate(() => document.querySelector(".desk").classList.contains("pins-paused")), tag + "the flash pauses the moment a modal opens");
      await page.click("#dossierClose"); await page.waitForTimeout(400); i = await info(); ok(i.state === "running", tag + "and resumes when it closes");
      await ctx.close(); }
  }
  { const { ctx, page } = await fresh({ width: 1024, height: 600 }, "&pins=rookie&counter=0", true); await page.emulateMedia({ reducedMotion: "reduce" }); await toLead(page);
    await page.waitForFunction(() => document.querySelectorAll(".cm-alert").length >= 3, null, { timeout: 6000 });
    await page.evaluate(() => { __desk.state().cases[0].pins.forEach(p => { if (p.state === "hot") { p.durationMs = 600000; p.elapsedMs = 0.8 * 600000; p.lastAt = Date.now(); } }); __desk.render(); }); await page.waitForTimeout(1300);
    const i = await page.evaluate(() => { const g = document.querySelector(".cm-alert"), bg = g.querySelector(".cm-alert-bg"), cs = getComputedStyle(bg); return { urgent: g.classList.contains("cm-urgent"), name: cs.animationName, badge: getComputedStyle(g.querySelector(".cm-urgent-badge")).display, sw: parseFloat(cs.strokeWidth) }; });
    ok(i.urgent && i.name === "none" && i.badge !== "none" && i.sw >= 4, "reduced motion: a steady high-contrast urgent border and a ! badge instead of flashing (" + JSON.stringify(i) + ")");
    await ctx.close(); }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave15 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
