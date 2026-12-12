// Browser test for Wave 11 phase 1: Trail Heat gauge + reading pause, non-overlapping top bar / Comms, City Scene, agent roster.
// NODE_PATH=$(npm root -g) node tests/wave11-e2e.js   (port 8141)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8141);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const BAR_BTNS = ["factbookBtn", "agentChip", "caseBtn", "settingsBtn"];
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort()); await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "off"); } catch (e) {} });
    await page.goto("http://localhost:8141/player-dashboard.html?dev=1&speed=30"); await page.waitForSelector(".cm-country"); await page.waitForTimeout(700); await page.evaluate(() => { const l = document.getElementById("obLater"); if (l) l.click(); }); 
    await page.evaluate(() => (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })())); await page.click("text=Take a new case"); await page.waitForSelector(".rcard");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; const r = document.querySelector(".ring"); if (r) r.remove(); }); await page.waitForTimeout(1300);
    return { ctx, page };
  }
  const rem = page => page.evaluate(() => __desk.state().cases[0].crime.remainingMs);

  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const { ctx, page } = await fresh(vp), tag = vp.width + "px: ";
    // ---- compact top bar: nothing covered by Comms, nothing scrolls sideways, every button finger-sized
    await page.click("#commsBtn"); await page.waitForSelector(".drawer.open"); await page.waitForTimeout(250);
    const geo = await page.evaluate(ids => { const bar = document.getElementById("bar").getBoundingClientRect(), d = document.getElementById("drawer").getBoundingClientRect();
      const hits = ids.map(id => { const e = document.getElementById(id); if (!e) return { id, missing: true }; const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { id, covered: !(t && e.contains(t)), h: r.height, w: r.width }; });
      return { barBottom: bar.bottom, drawerTop: d.top, hits, sw: document.documentElement.scrollWidth, iw: innerWidth }; }, BAR_BTNS);
    ok(geo.drawerTop >= geo.barBottom - 1, tag + "the Comms drawer starts below the top bar: " + Math.round(geo.drawerTop) + " >= " + Math.round(geo.barBottom));
    ok(geo.hits.every(h => !h.missing && !h.covered), tag + "Agent / Case file / Factbook / Settings stay uncovered while Comms is open: " + JSON.stringify(geo.hits.filter(h => h.covered || h.missing)));
    ok(geo.hits.every(h => h.h >= 44 && h.w >= 44), tag + "top-bar buttons are 44px+");
    ok(geo.sw <= geo.iw + 1, tag + "no sideways scroll");
    await page.click("#commsBtn"); await page.waitForTimeout(150);

    // ---- roster strip
    const ro = await page.evaluate(() => { const cards = [...document.querySelectorAll("#roster .rcard")], r = document.getElementById("roster").getBoundingClientRect(); return { n: cards.length, agents: Object.keys(__desk.state().agents).length, h: cards.map(c => c.getBoundingClientRect().height), bottom: r.bottom, vh: innerHeight, txt: cards.map(c => c.innerText), status: cards.map(c => c.dataset.status) }; });
    ok(ro.n === ro.agents && ro.n >= 1, tag + "one roster card per partner: " + ro.n);
    ok(ro.h.every(h => h >= 44) && ro.bottom <= ro.vh + 1, tag + "roster cards are finger-sized and on screen");
    ok(ro.txt.every(t => /READY IN |TAP THE ALERT/.test(t)) && ro.status.every(s => s === "ready" || s === "go"), tag + "idle agents read READY IN <city>: " + ro.txt.join(" | ").replace(/\n/g, " "));

    // ---- one tap on an agent card turns the stage to their City Scene
    ok(await page.locator("#scene").isHidden(), tag + "the stage opens on the world map");
    await page.locator("#roster .rcard").first().tap(); await page.waitForSelector("#scene:not([hidden])"); await page.waitForTimeout(250);
    const sc = await page.evaluate(() => { const s = document.getElementById("scene").getBoundingClientRect(), m = document.getElementById("map").getBoundingClientRect(); const a = [...document.querySelectorAll("#sceneActions .sc-act")]; return { acts: a.map(x => x.dataset.focus), dis: a.map(x => x.disabled), labels: a.map(x => x.querySelector("b").innerText), city: document.getElementById("sceneCity").innerText, dlg: !!document.getElementById("sceneDialog"), within: s.right <= innerWidth + 1, sameBox: s.left >= m.left - 1 && s.right <= m.right + 1 && m.width > innerWidth * 0.9, plot: !!document.getElementById("scenePlot"), hint: a.map(x => x.getBoundingClientRect().height) }; });
    ok(sc.acts.join() === "locals,records,transit" && sc.labels.join("|") === "Question Local Witness|Search the Scene|Check Transit Hub", tag + "three investigation actions on the city card: " + sc.labels.join(" / "));
    ok(sc.dis.every(Boolean) && sc.plot, tag + "an idle agent can't investigate yet, so the card offers Plot route instead");
    ok(sc.city.length > 1 && sc.dlg && sc.within && sc.sameBox, tag + "scene shows the city, a dialogue card and sits as a popup within the full-width map pane (" + sc.city + ")");
    ok(sc.hint.every(h => h >= 44), tag + "scene actions are 44px+ tall");
    ok(await page.locator("#roster .rcard.on").count() === 1, tag + "the selected agent's card is highlighted");
    await page.click("#sceneClose"); ok(await page.locator("#scene").isHidden() && await page.locator("#map").isVisible(), tag + "the popup Close button returns to the unobstructed map");
    ok(await page.evaluate(() => { const m = document.getElementById("map").getBoundingClientRect(); return m.width >= innerWidth * 0.55 && m.height >= innerHeight * 0.5; }), tag + "map keeps most of the screen");
    await ctx.close();
  }

  // ---- 1280: gauge + reading pause (clock) + scene actions backed by the engine
  const { ctx, page } = await fresh({ width: 1280, height: 800 });
  let g = await page.evaluate(() => { const e = document.getElementById("trailGauge"); return { lvl: e.dataset.level, paused: e.dataset.paused, segs: e.querySelectorAll(".tg-seg i").length, on: e.querySelectorAll(".tg-seg i.on").length, txt: e.innerText }; });
  ok(g.lvl === "fresh" && g.paused === "0" && g.segs === 5 && g.on === 5 && !/PAUSED/.test(g.txt), "a new case shows a full Fresh gauge: " + g.txt.replace(/\n/g, " "));
  ok(!(await page.locator("body").innerText()).includes("Trail quiet"), "no text-only 'Trail quiet' pill");
  await page.click("#factbookBtn"); await page.waitForSelector(".sheet.fb"); await page.waitForTimeout(1400);
  ok(await page.evaluate(() => document.getElementById("trailGauge").dataset.paused) === "1" && /PAUSED/.test(await page.locator("#trailGauge").innerText()), "opening the Factbook shows PAUSED on the gauge");
  const r1 = await rem(page); await page.waitForTimeout(3000); const r2 = await rem(page);
  ok(r1 === r2, "three seconds (90 case-seconds at speed 30) in the Factbook cost no clock: " + r1 + " -> " + r2);
  await page.locator(".sheet.fb >> text=Close").first().click(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => document.getElementById("trailGauge").dataset.paused) === "0", "closing the Factbook resumes the gauge");
  const r3 = await rem(page); await page.waitForTimeout(3000); const r4 = await rem(page);
  ok(r4 < r3, "the clock runs again once reading is done: " + r3 + " -> " + r4);
  await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet"); await page.click('#dossierTabs button:has-text("Clues")'); await page.click("#dossierBriefBtn"); await page.waitForSelector("#briefSheet"); await page.waitForTimeout(1300);
  ok(await page.evaluate(() => document.getElementById("trailGauge").dataset.paused) === "1", "the dossier brief pauses it too");
  await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; }); await page.waitForTimeout(1300);
  // quiet is never a game over
  await page.evaluate(() => { const c = __desk.state().cases[0]; c.status = "cold"; c.crime.status = "cold"; c.crime.remainingMs = 0; __desk.render(); });
  g = await page.evaluate(() => { const e = document.getElementById("trailGauge"); return { lvl: e.dataset.level, txt: e.innerText, title: e.title }; });
  ok(g.lvl === "quiet" && /Quiet/.test(g.txt) && /still open/.test(g.title), "a cold trail reads Quiet and says the case is still open: " + g.title);
  await page.evaluate(() => { const c = __desk.state().cases[0]; c.status = "active"; c.crime.status = "open"; c.crime.remainingMs = c.crime.durationMs; __desk.render(); });

  // engine-backed scene actions: send an agent to the first stop, wait for arrival, then use a card action
  const sent = await page.evaluate(() => { const s = __desk.state(), c = s.cases[0], id = Object.keys(s.agents)[0]; s.agents[id].stationPlaceId = c.route[0]; const r = CaseEngine.dispatchAgent(s, __desk.ctx(), { caseId: c.id, agentId: id, toPlaceId: c.route[0] }); __desk.render(); return { ok: r.ok, id }; });
  ok(sent.ok, "an agent was dispatched to the crime scene");
  await page.waitForSelector("#sceneActions .sc-act:not([disabled])", { timeout: 30000 });
  ok(await page.locator("#scene").isVisible(), "the stage turns to the City Scene by itself when the agent lands");
  ok(await page.evaluate(id => document.querySelector('#roster .rcard[data-rid="' + id + '"]').dataset.status, sent.id) === "waiting", "the roster badge says the agent is waiting for orders");
  const before = await page.evaluate(() => __desk.state().cases[0].board.length);
  await page.locator('#sceneActions .sc-act[data-focus="transit"]').click(); await page.waitForTimeout(500);
  const after = await page.evaluate(id => ({ len: __desk.state().cases[0].board.length, st: __desk.state().agents[id].status, say: (document.querySelector("#sceneDialog .sc-say") || {}).innerText }), sent.id);
  ok(after.len > before && after.st !== "onScene", "Check Transit Hub runs the real on-scene orders: board " + before + " -> " + after.len);
  ok(after.say && after.say.length > 5, "the answer is shown on the dialogue card: " + String(after.say).slice(0, 60));
  ok(await page.locator("#sceneHear").count() === 0, "the dialogue card has no Hear it button: Sofia reports what she finds out loud");
  ok(errs.length === 0, "no page errors: " + errs.join(" | "));
  console.log("wave11 e2e OK -", n, "checks"); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
