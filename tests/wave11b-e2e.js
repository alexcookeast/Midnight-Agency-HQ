// Browser test for Wave 11 slice 1: one partner, tap-a-city travel dock, one-focus dedupe, INTERCEPT SUSPECT.
// NODE_PATH=$(npm root -g) node tests/wave11b-e2e.js   (port 8142)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8142);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort()); await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "off"); } catch (e) {} });
    await page.goto("http://localhost:8142/player-dashboard.html?dev=1&speed=30"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => MidnightAgencyConfig.writePlayer({ onboarded: true })); await page.click("text=Take a new case"); await page.waitForSelector("#nextBar");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; const r = document.querySelector(".ring"); if (r) r.remove(); }); await page.waitForTimeout(1200);
    return { ctx, page };
  }
  const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1);

  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const { ctx, page } = await fresh(vp), tag = vp.width + "px: ";
    // ---- one partner
    const crew = await page.evaluate(() => ({ ids: Object.keys(__desk.state().agents), partner: AgentRoster.PARTNER_ID, cards: document.querySelectorAll(".rcard").length }));
    ok(crew.ids.length === 1 && crew.ids[0] === crew.partner && crew.cards === 1, tag + "a new game has exactly one partner (" + crew.partner + ") and one roster card");
    await page.evaluate(() => { const st = __desk.state(), def = AgentRoster.byId("mika"); st.agents.mika = AgentRoster.unlockAgent(def, WorldFactbook.PLACES, Math.random, null); __desk.render(); });
    ok(await page.locator(".rcard").count() === 1, tag + "an older save with extra agents keeps them but only the partner shows");
    await page.evaluate(() => { delete __desk.state().agents.mika; __desk.render(); });
    ok(await page.locator("#choices .choice").count() === 0, tag + "one partner means no duplicate 'Send <name>' choice beside the big button");
    ok(await page.locator(".area-side .cand:has-text('Crime scene')").count() === 0, tag + "the side panel no longer repeats 'Plot route'");
    ok(await page.locator(".drawer.open").count() === 0, tag + "Comms stays closed until opened");

    // ---- tap-a-city travel dock
    await page.click("#nextBtn"); await page.waitForSelector("#travelDock:not([hidden])");
    const geo = await page.evaluate(() => { const m = document.getElementById("map").getBoundingClientRect(), d = document.getElementById("travelDock").getBoundingClientRect(); return { mapBottom: m.bottom, dockTop: d.top, dockH: d.height, mapH: m.height, mapW: m.width }; });
    ok(geo.dockTop >= geo.mapBottom - 1 && geo.mapH > 150, tag + "the dock sits under the map and covers none of it (map " + Math.round(geo.mapH) + "px tall)");
    ok(await page.locator("#routeBar, #nodeHud").count() === 0, tag + "no route bar or timetable pop-up over the map");
    const txt = await page.locator("#travelDock").innerText(); ok(/SEND SOFIA/i.test(txt) && /Direct|stop/.test(txt) && /About/.test(txt) && /Lands \d{1,2}:\d{2} (AM|PM)/.test(txt), tag + "dock shows who, where, hops, time and arrival: " + txt.replace(/\n/g, " | ").slice(0, 120));
    const sb = await page.locator("#sendBtn").boundingBox(); ok(sb.height >= 44 && sb.width >= 100 && !(await page.locator("#sendBtn").isDisabled()), tag + "SEND is big and ready");
    ok(await page.locator(".cm-card").count() === 0, tag + "no floating place card while travelling");
    ok(await noOverflow(page), tag + "no horizontal overflow with the dock open");
    // a real tap on a city chooses it
    const tap = await page.evaluate(() => {
      const m = __desk.map(), r = document.getElementById("map").getBoundingClientRect(), dest = __desk.travel().destId, home = Object.values(__desk.state().agents)[0].stationPlaceId;
      const pool = WorldFactbook.PLACES.concat(WorldFactbook.extraPlaces ? WorldFactbook.extraPlaces() : []);
      for (const p of pool) {
        if (p.id === dest || p.id === home) continue; const sp = m.screenPos(p.id); if (!sp || sp.x < 40 || sp.y < 40 || sp.x > r.width - 90 || sp.y > r.height - 40) continue;
        const el = document.elementFromPoint(r.left + sp.x, r.top + sp.y); if (el && el.closest(".cm-hit") && !el.closest(".cm-agent")) return { x: r.left + sp.x, y: r.top + sp.y, id: p.id, city: p.city };
      } return null;
    });
    ok(!!tap, tag + "a second city is tappable on the map");
    const before = await page.evaluate(() => __desk.travel().destId);
    await page.mouse.click(tap.x, tap.y); await page.waitForTimeout(250);
    const picked = await page.evaluate(() => { const d = __desk.travel() && __desk.travel().destId; return d ? { id: d, city: WorldFactbook.findPlace(d).city } : null; });
    ok(picked && picked.id !== before, tag + "tapping a city on the map changes the destination (aimed at " + tap.city + ", got " + (picked && picked.city) + ")");
    ok((await page.locator("#tdDest").innerText()).startsWith(picked.city), tag + "the dock names the tapped city");
    await page.evaluate(() => { const c = __desk.state().cases[0]; __desk.pickDest(c.route[0]); }); await page.waitForTimeout(150);
    await page.click("#sendBtn"); await page.waitForTimeout(500);
    const sent = await page.evaluate(() => ({ st: Object.values(__desk.state().agents)[0].status, dock: document.getElementById("travelDock").hidden, legs: (Object.values(__desk.state().agents)[0].assignment || {}).legs }));
    ok(sent.dock && (sent.st === "traveling" || sent.st === "onScene"), tag + "SEND dispatches the partner and closes the dock (" + sent.st + ")");

    // ---- custom route is still one tap away
    await page.evaluate(() => { const st = __desk.state(), a = Object.values(st.agents)[0]; a.status = "idle"; a.assignment = null; __desk.render(); __desk.startPlot(a.id, null); });
    await page.waitForSelector("#travelDock:not([hidden])");
    ok((await page.locator("#sendBtn").isDisabled()) && /Tap a city/.test(await page.locator("#travelDock").innerText()), tag + "with no city chosen yet SEND waits and the dock says what to do");
    await page.click("#dockCustom"); await page.waitForSelector("#routeBar"); ok(await page.locator("#travelDock").isHidden(), tag + "'Custom route' opens the leg-by-leg plotter and puts the dock away");
    await page.click("#rbCancel"); await page.waitForTimeout(200);
    await page.evaluate(() => { const a = Object.values(__desk.state().agents)[0]; __desk.startPlot(a.id, null); }); await page.waitForSelector("#travelDock:not([hidden])"); await page.click("#dockCancel");
    ok(await page.locator("#travelDock").isHidden() && await page.locator(".cm-travel").count() === 0, tag + "Cancel puts the dock away");

    // ---- one focus on scene: orders live in the scene, not duplicated in the What-next bar
    await page.evaluate(() => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0]; a.stationPlaceId = c.route[0]; a.status = "onScene"; a.assignment = { caseId: c.id, toPlaceId: c.route[0], arrived: true, legs: [] }; if (c.pings.indexOf(a.id) === -1) c.pings.push(a.id); c.holdSince = Date.now(); __desk.setStage("scene"); __desk.render(); });
    await page.waitForSelector("#sceneActions .sc-act");
    ok(await page.locator("#sceneActions .sc-act").count() === 3 && await page.locator(".nextbar .choices").isHidden(), tag + "the three orders show once, in the City Scene (not again in the What-next bar)");

    // ---- intercept: early nudge, then warrant, then the capture beat
    ok(await page.locator("#interceptBtn").count() === 1 && /INTERCEPT SUSPECT/.test(await page.locator("#interceptBtn").innerText()), tag + "INTERCEPT SUSPECT is on the City Scene");
    const ib = await page.locator("#interceptBtn").boundingBox(); ok(ib.height >= 44 && ib.width >= 160, tag + "intercept button is finger-sized");
    ok(/Clues/.test(await page.locator(".sc-steps").innerText()) && await page.locator(".sc-pip").count() === 3, tag + "warrant progress (Clues, Match, Warrant) is visible");
    await page.click("#interceptBtn"); await page.waitForSelector("#interceptNudge");
    ok(/warrant/i.test(await page.locator("#interceptNudge").innerText()) && await page.locator("#nudgeDossier").count() === 1, tag + "pressing intercept early gets a friendly nudge toward the Dossier");
    await page.click("#nudgeBack"); ok(await page.locator("#interceptNudge").count() === 0, tag + "'Keep looking' closes the nudge");
    // warrant printed, but the partner is in the WRONG city: a friendly miss, never a dead end
    await page.evaluate(() => { const st = __desk.state(), c = st.cases[0]; CaseEngine.pinTruth(c); WarrantEngine.printWarrant(st, __desk.ctx(), c.id, c.suspect.id); __desk.render(); });
    ok(await page.locator("#interceptBtn.ready").count() === 1 && /Warrant ready/.test(await page.locator("#warrantLine").innerText()), tag + "with a warrant the button lights up and says so");
    await page.click("#interceptBtn"); await page.waitForSelector("#interceptMiss");
    ok(/Keep going/.test(await page.locator("#interceptMiss").innerText()) && /still open/.test(await page.locator("#interceptMiss").innerText()), tag + "a miss is encouraging and says the trail is still open");
    await page.click("#missOk");
    // now in the right city
    await page.evaluate(() => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0], fi = CaseEngine.finalIdx(c); c.progress = fi; a.stationPlaceId = c.route[fi]; a.status = "onScene"; __desk.render(); });
    await page.waitForSelector("#interceptBtn"); await page.click("#interceptBtn"); await page.waitForSelector("#captureBeat");
    ok(/CAUGHT!/.test(await page.locator("#captureBeat").innerText()), tag + "the capture beat stamps CAUGHT before the report");
    await page.click("#captureNext"); await page.waitForTimeout(300);
    ok(/★/.test(await page.locator(".sheet").last().innerText()) && await page.evaluate(() => __desk.state().cases[0].status === "solved"), tag + "then the star summary, and the case is solved");
    ok(await noOverflow(page), tag + "no horizontal overflow at the end");
    await ctx.close();
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave11b e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
