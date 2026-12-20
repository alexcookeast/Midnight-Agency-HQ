// Browser test for Wave 13: alert pins with radial countdown rings, hot/cold trail, map-first layout, Sofia's Move In finale, palette.
// NODE_PATH=$(npm root -g) node tests/wave13-e2e.js   (port 8144)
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
    await page.goto("http://localhost:8144/player-dashboard.html?dev=1&speed=30" + (qs || "")); await page.waitForSelector(".cm-country"); await page.waitForTimeout(700); await page.evaluate(() => { const l = document.getElementById("obLater"); if (l) l.click(); }); 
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

  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    // ================= layout: map edge to edge, no strips, no toolbar
    { const { ctx, page } = await fresh(vp);
      const lay = await page.evaluate(() => { const m = document.getElementById("map").getBoundingClientRect(), bar = document.querySelector(".bar").getBoundingClientRect(), ro = document.getElementById("roster").getBoundingClientRect(), vis = s => { const e = document.querySelector(s); return !!e && e.getBoundingClientRect().height > 0 && getComputedStyle(e).display !== "none"; };
        return { mapL: m.left, mapW: m.width, mapT: m.top, mapB: m.bottom, barB: bar.bottom, roT: ro.top, w: innerWidth, nextbar: vis("#nextBar"), title: vis(".strip-title"), latest: vis(".latest"), feed: vis(".area-feed"), side: vis(".area-side"), tabs: vis("#sideTabs") || vis('[data-tab="agents"]') || vis('[data-tab="board"]') }; });
      ok(lay.mapL <= 1 && Math.abs(lay.mapW - lay.w) <= 2, tag + "the World Map is edge to edge (" + Math.round(lay.mapW) + "px of " + lay.w + ")");
      ok(lay.mapT <= 1 && Math.abs(lay.mapB - vp.height) <= 2, tag + "and fills the whole screen (map " + Math.round(lay.mapT) + "-" + Math.round(lay.mapB) + ")");
      ok(!lay.nextbar && !lay.title && !lay.latest && !lay.feed && !lay.side && !lay.tabs, tag + "no title strip, What-next banner, clue ticker, side column or Clues/Agents tabs");
      ok(await page.locator("#caseBtn").count() === 1 && await noOverflow(page), tag + "a single Case button in the header opens the dossier; no overflow");
      // palette tokens + frosted glass
      const pal = await page.evaluate(() => { const cs = getComputedStyle(document.documentElement), bar = getComputedStyle(document.querySelector("#roster .rcard"), "::after"); return { pink: cs.getPropertyValue("--pink").trim().toLowerCase(), red: cs.getPropertyValue("--red").trim().toLowerCase(), cream: cs.getPropertyValue("--cream").trim().toLowerCase(), barBg: bar.backgroundColor, blur: bar.backdropFilter || bar.webkitBackdropFilter }; });
      ok(pal.pink === "#2dd4bf" && pal.red === "#ef4444" && pal.cream === "#f4efe2", tag + "palette: teal accent, crimson alerts, parchment (" + pal.pink + " " + pal.red + " " + pal.cream + ")");
      ok(/rgba\(18, 25, 42, 0\.88\)/.test(pal.barBg) && /blur\(10px\)/.test(pal.blur), tag + "header is frosted slate (" + pal.barBg + ", " + pal.blur + ")");
      // ================= pin: badge + radial ring on the crime-scene city
      const p0 = await pin(page); ok(p0 && p0.state === "hot" && p0.placeId === p0.route0 && p0.dur >= 180000, tag + "a new case opens a hot alert pin on the crime scene with a generous ring (" + Math.round(p0.dur / 1000) + "s)");
      const r0 = await ringOffset(page); ok(r0 && r0.frac > 0.97 && r0.off >= 0 && r0.off < 5 && r0.dash > 100, tag + "the SVG ring starts full (dasharray " + r0.dash.toFixed(0) + ", offset " + r0.off + ")");
      const lbl = await page.locator(".rcard").first().innerText(), al = await page.getAttribute("#sofiaDock", "aria-label"); ok(/TAP THE ALERT PIN/i.test(al) && /^Sofia Reyes - Field Agent/.test(lbl), tag + "Sofia's card points at the pin (Wave 41: her button's label, no status text on the card): " + al);
      // ring shrinks over time
      await page.evaluate(() => { const c = __desk.state().cases[0], p = c.pins[0]; p.durationMs = 20000; p.elapsedMs = 0; p.lastAt = Date.now(); }); await page.waitForTimeout(3200);
      const r1 = await ringOffset(page); ok(r1.frac < 0.95 && r1.frac > 0.5 && r1.off > 5, tag + "the ring shrinks as time passes (frac " + r1.frac + ", offset " + r1.off.toFixed(1) + ")");
      // tapping the pin starts the dispatch
      const tp = await page.evaluate(() => { const m = __desk.map(), r = document.getElementById("map").getBoundingClientRect(), id = __desk.state().cases[0].pins[0].placeId, sp = m.screenPos(id); const el = document.elementFromPoint(r.left + sp.x, r.top + sp.y); return { x: r.left + sp.x, y: r.top + sp.y, hit: !!(el && el.closest(".cm-alert")), id }; });
      ok(tp.hit, tag + "the pin sits on top of its city and is tappable");
      await page.mouse.click(tp.x, tp.y); await page.waitForSelector("#travelDock:not([hidden])");
      ok(await page.evaluate(id => __desk.travel().destId === id, tp.id), tag + "tapping the pin aims the travel dock at that city"); await page.click("#dockCancel");
      // ================= pause under every popup
      async function pausedUnder(open, close, what) {
        await page.evaluate(() => { const p = __desk.state().cases[0].pins[0]; p.durationMs = 600000; p.elapsedMs = 100000; p.lastAt = Date.now(); }); await page.waitForTimeout(300);
        await open(); await killRing(page); await page.waitForTimeout(1300); const fr = () => page.evaluate(() => { const p = __desk.state().cases[0].pins[0]; return 1 - p.elapsedMs / p.durationMs; }); const a = await fr(); await page.waitForTimeout(2600); const bb = await fr();
        ok(Math.abs(a - bb) < 0.0015, tag + "the ring is paused while " + what + " is open (" + a.toFixed(4) + " -> " + bb.toFixed(4) + ")"); await close(); await page.waitForTimeout(2200);
        ok((await fr()) < bb - 0.0001, tag + "and runs again once it is closed"); }
      await pausedUnder(() => page.click("#caseBtn"), () => page.click("#dossierClose"), "the Dossier");
      await pausedUnder(async () => { await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet"); await page.click('#dossierTabs button:has-text("Clues")'); await page.click("#dossierBriefBtn"); }, () => page.evaluate(() => document.getElementById("layer").innerHTML = ""), "the Briefing");
      await pausedUnder(() => page.locator("#roster .sofia-port").click(), () => page.click("#sceneClose"), "the City Scene");
      await pausedUnder(() => page.evaluate(() => { const st = __desk.state(), c = st.cases[0]; while (c.board.length < 3) CaseEngine.addBoard(c, {}, { type: "hq", text: "x" + c.board.length }); c.progress = 0; return __desk.forceCounter("decoy"); }), () => page.evaluate(() => { const r = __desk.state().cases[0].counter.round; const b = document.querySelector('.ca-opt[data-pid="' + r.correctId + '"]'); if (b) b.click(); }).then(() => page.waitForSelector("#counterContinue")).then(() => page.click("#counterContinue")), "a Counter-Attack");
      ok(await noOverflow(page), tag + "no horizontal overflow");
      await ctx.close(); }

    // ================= dossier: Clues / Labs / History live inside it
    { const { ctx, page } = await fresh(vp); await page.click("#caseBtn"); await page.waitForSelector("#dossierTabs");
      const names = await page.locator("#dossierTabs button").allInnerTexts(); ok(names.map(x => x.trim()).join("|").replace(/\s+/g, " ").startsWith("Suspect|Clues|History"), tag + "the Dossier holds Suspect / Clues / History (Labs has its own button): " + names.join(" | "));
      for (const t of ["clues", "history", "suspect"]) { await page.click('[data-dtab="' + t + '"]'); await page.waitForTimeout(150); ok(await page.locator('[data-dtab="' + t + '"].on').count() === 1 && (await page.locator("#dossierSheet .dossier-body").innerText()).length > 5, tag + "the " + t + " tab shows content"); }
      const small = await page.evaluate(() => [...document.querySelectorAll("#dossierTabs button")].filter(b => b.getBoundingClientRect().height < 44).length); ok(small === 0, tag + "dossier tabs are finger-sized");
      await ctx.close(); }

    // ================= hot trail: arrive before zero
    { const { ctx, page } = await fresh(vp); const p = await pin(page);
      await sendSofia(page, p.placeId);
      const st = await page.evaluate(() => { const c = __desk.state().cases[0]; return { tr: c.sceneTrail, pin: c.pins[0].state }; });
      ok(st.tr && st.tr.hot === true && st.pin === "reached", tag + "arriving while the ring is running is a HOT trail");
      ok(await page.locator("#sceneHear").count() === 0 && await page.locator("#interceptBtn").count() === 0, tag + "no Hear it button and no INTERCEPT button in the City Scene");
      ok(await page.locator("#sceneActions .sc-act").count() === 3 && await page.locator("#warrantPill").count() === 1, tag + "the scene is the three choices plus one warrant pill");
      await page.click('#sceneActions .sc-act[data-focus="locals"]'); await page.waitForTimeout(500);
      const ent = await page.evaluate(() => { const c = __desk.state().cases[0]; return { hot: c.board.some(e => e.type === "trail" && e.hot), revealed: c.stops[1].revealed, lead: c.lead, text: c.board.map(e => e.text).join(" ") }; });
      ok(ent.hot && ent.revealed && ent.lead === 1 && /Hot trail/.test(ent.text), tag + "a hot trail brings a direct next-city lead");
      await page.waitForFunction(() => { const c = __desk.state().cases[0]; const p = (c.pins || []).filter(x => x.state === "hot")[0]; return !!p && p.placeId === c.route[1]; }, null, { timeout: 5000 });
      ok(true, tag + "and the next city gets its own fresh alert pin");
      ok(await noOverflow(page), tag + "no overflow"); await ctx.close(); }

    // ================= cold trail: the ring reached zero
    { const { ctx, page } = await fresh(vp); const p = await pin(page);
      await page.evaluate(() => { const pn = __desk.state().cases[0].pins[0]; pn.durationMs = 30000; pn.elapsedMs = 29500; pn.lastAt = Date.now(); });
      await page.waitForFunction(() => __desk.state().cases[0].pins[0].state === "cold", null, { timeout: 8000 });
      await page.waitForTimeout(1200); ok(await page.locator(".cm-alert.cm-cold").count() >= 1 && await page.evaluate(() => __desk.state().cases[0].status === "active"), tag + "at zero the pin goes grey and cold, and the case carries on (no game over)");
      await sendSofia(page, p.placeId);
      ok(await page.evaluate(() => __desk.state().cases[0].sceneTrail.hot === false), tag + "arriving after zero is a COLD trail");
      await page.click('#sceneActions .sc-act[data-focus="locals"]'); await page.waitForTimeout(500);
      let ct = await page.evaluate(() => { const c = __desk.state().cases[0]; return { trail: c.board.some(e => e.type === "trail"), cold: /gone cold/.test(c.board.map(e => e.text).join(" ")), lead: c.lead }; });
      ok(!ct.trail && ct.cold && ct.lead !== 1, tag + "cold clues are vaguer: no direct lead, and Sofia says the trail went cold");
      await page.evaluate(() => { const st = __desk.state(), a = Object.values(st.agents)[0], c = st.cases[0]; a.status = "onScene"; a.assignment = { caseId: c.id, toPlaceId: a.stationPlaceId, arrived: true, legs: [] }; if (!c.pings.includes(a.id)) c.pings.push(a.id); __desk.setStage("scene"); __desk.render(); });
      await page.waitForSelector('#sceneActions .sc-act[data-focus="records"]:not([disabled])'); await page.click('#sceneActions .sc-act[data-focus="records"]'); await page.waitForTimeout(500);
      ok(await page.evaluate(() => __desk.state().cases[0].board.some(e => e.type === "trail")), tag + "one more look finds the trail (the extra step)");
      await ctx.close(); }

    // ================= earned apprehension: Sofia calls it in, Move In, finale, CAUGHT
    { const { ctx, page } = await fresh(vp, "", true);
      const setup = (hot, warrant) => page.evaluate(([hot, warrant]) => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0], fi = CaseEngine.finalIdx(c), fin = c.route[fi];
        a.stationPlaceId = fin; a.status = "idle"; a.assignment = null; c.progress = fi; c.lead = null; c.sceneTrail = { placeId: fin, hot: hot, progress: fi, at: Date.now(), pinId: null }; c.pins = []; CaseEngine.pinTruth(c); c.warrant = null;
        if (warrant) WarrantEngine.printWarrant(st, __desk.ctx(), c.id, c.suspect.id); __desk.view().spottedKey = null; __desk.setStage("map"); __desk.render(); }, [hot, warrant]);
      // not ready: cold, or no warrant
      await setup(false, true); await page.waitForTimeout(1500); ok(await page.locator("#spottedCard").count() === 0 && await page.evaluate(() => __desk.view().stage !== "scene"), tag + "cold trail: Sofia does not call a catch, even with a warrant");
      await setup(true, false); await page.waitForTimeout(1500); ok(await page.locator("#spottedCard").count() === 0, tag + "hot trail but no warrant: no catch");
      // ready: hot + valid warrant + in the suspect's city
      await setup(true, true); await page.waitForSelector("#spottedCard", { timeout: 6000 });
      ok(/Suspect spotted/i.test(await page.locator("#spottedCard").innerText()) && /warrant matches/i.test(await page.locator("#spottedCard").innerText()), tag + "Sofia alerts: suspect spotted, your warrant matches, ready to move in?");
      const sp = await page.evaluate(() => __spoken.slice()); ok(sp.some(t => /Suspect spotted/.test(t)), tag + "Sofia says it out loud: " + JSON.stringify(sp).slice(0, 200));
      ok(/SUSPECT SPOTTED/i.test(await page.getAttribute("#sofiaDock", "aria-label")) && await page.evaluate(() => document.querySelector(".rcard").classList.contains("r-alert")), tag + "her card shows the crimson rim and SUSPECT SPOTTED! in her button label (Wave 41: no status text on the card)");
      const mb = await page.locator("#moveInBtn").boundingBox(); ok(mb.height >= 44 && mb.width >= 100, tag + "Move In is finger-sized");
      ok(await page.locator("#interceptBtn").count() === 0, tag + "there is no permanent INTERCEPT SUSPECT button");
      await page.click("#moveInBtn"); await page.waitForSelector("#finaleCard");
      ok(await page.evaluate(() => __desk.view().stage === "finale") && await page.locator(".fin-route.lit").count() === 1, tag + "Move In opens the finale: one exit glows");
      const clock0 = await page.evaluate(() => __desk.state().cases[0].crime.remainingMs); await page.waitForTimeout(2200); const clock1 = await page.evaluate(() => __desk.state().cases[0].crime.remainingMs);
      ok(Math.abs(clock0 - clock1) < 200, tag + "the clock is parked during the finale");
      const wrong = await page.locator('.fin-route[data-lit="0"]').first(); await wrong.click(); ok(/glowing/i.test(await page.locator("#finaleSay").innerText()) && await page.locator("#finaleGo").count() === 0, tag + "a wrong tap just says tap the glowing exit");
      for (let i = 0; i < 3; i++) { await page.locator('.fin-route[data-lit="1"]').click(); }
      await page.waitForSelector("#finaleGo"); await page.click("#finaleGo"); await page.waitForSelector("#captureBeat"); await page.waitForFunction(() => /CAUGHT!/.test(document.getElementById("captureBeat").innerText), null, { timeout: 4000 });
      ok(/CAUGHT!/.test(await page.locator("#captureBeat").innerText()), tag + "then CAUGHT! is stamped"); await page.click("#captureNext"); await page.waitForTimeout(300);
      ok(await page.evaluate(() => __desk.state().cases[0].status === "solved"), tag + "and the case is solved");
      ok(await noOverflow(page), tag + "no overflow at the end"); await ctx.close(); }

    // ================= cold at the final stop: suspect moved on, fresh sighting
    { const { ctx, page } = await fresh(vp);
      await page.evaluate(() => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0], fi = CaseEngine.finalIdx(c), fin = c.route[fi]; a.stationPlaceId = fin; a.status = "onScene"; a.assignment = { caseId: c.id, toPlaceId: fin, arrived: true, legs: [], departureTime: Date.now() - 1000, arrivalTime: Date.now() }; if (!c.pings.includes(a.id)) c.pings.push(a.id); c.progress = fi; c.pins = []; c.sceneTrail = { placeId: fin, hot: false, progress: fi, at: Date.now() }; window.__oldFinal = fin; __desk.setStage("scene"); __desk.render(); });
      await page.waitForSelector('#sceneActions .sc-act[data-focus="locals"]:not([disabled])'); await page.click('#sceneActions .sc-act[data-focus="locals"]'); await page.waitForTimeout(600);
      const rl = await page.evaluate(() => { const c = __desk.state().cases[0], p = (c.pins || []).filter(x => x.state === "hot")[0]; return { moved: c.route[c.route.length - 1] !== window.__oldFinal, rel: c.relocations, status: c.status, pin: p && p.placeId === c.route[c.route.length - 1], located: !!c.suspectLocated }; });
      ok(rl.moved && rl.rel === 1 && rl.status === "active" && rl.pin && !rl.located, tag + "cold at the final city: no arrest possible there, HQ finds a fresh sighting with a new hot pin");
      await ctx.close(); }
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave13 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
