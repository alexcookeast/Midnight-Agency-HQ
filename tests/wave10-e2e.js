// Browser test for Wave 10: choice buttons, clue provenance, comms chains + typing, placeholders, music toggle (NODE_PATH=$(npm root -g) node tests/wave9-e2e.js). Port 8140.
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8140);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true }); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.route(/open-meteo|googleapis/, r => r.abort()); await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "off"); } catch (e) {} });
  await page.goto("http://localhost:8140/player-dashboard.html?dev=1&layout=classic&speed=30"); await page.waitForSelector(".cm-country");
  await page.evaluate(() => (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })())); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector("#nextBar");
  // 1. 2-3 big choices in the What-next bar: with one partner the Send choice is gone (the big button does it), so the orders are the choices
  await page.evaluate(() => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0]; a.stationPlaceId = c.route[0]; a.status = "onScene"; a.assignment = { caseId: c.id, toPlaceId: c.route[0], arrived: true, legs: [] }; c.pings.push(a.id); c.holdSince = Date.now(); __desk.render(); __desk.setStage("map"); }); await page.waitForTimeout(200);
  const nChoices = await page.locator("#choices .choice").count(); ok(nChoices >= 2 && nChoices <= 3, "2-3 big choice buttons right in the flow: " + nChoices);
  const box = await page.locator("#choices .choice").first().boundingBox(); ok(box.height >= 44 && box.width >= 60, "choices are touch-sized: " + JSON.stringify(box));
  // 4. placeholders: monogram, no emoji
  await page.evaluate(() => { const d = document.createElement("div"); d.id = "phTest"; d.innerHTML = ImageAssets.treasurePlaceholder({ name: "Crown Jewels", venue: "Tower" }) + ImageAssets.cityPlaceholder({ city: "Lisbon", country: "Portugal", iso2: "PT" }); document.body.appendChild(d); });
  const phTxt = await page.locator("#phTest").innerText(); ok(!/[\u{1F300}-\u{1FAFF}]/u.test(phTxt) && await page.locator("#phTest img, #phTest svg").count() === 0, "placeholders have no emoji, flag or svg: " + phTxt.replace(/\n/g, "|"));
  await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; });
  // 5. music toggle
  await page.click("#settingsBtn"); await page.waitForSelector("#setMusic"); ok(await page.locator("#musicBtn").count() === 0, "music toggle lives in Settings, not the top bar");
  const musicOn = () => page.evaluate(() => Ambience.state().music), pressed = () => page.locator("#setMusic").getAttribute("aria-pressed");
  const m0 = await musicOn(); await page.click("#setMusic"); ok((await musicOn()) === !m0 && (await pressed()) === String(!m0), "tapping the Settings toggle flips music");
  await page.locator("#setMusic").click(); ok((await musicOn()) === m0 && (await pressed()) === String(m0), "tapping again flips it back");
  await page.keyboard.press("Escape");
  // 2/3. provenance + comms chains + typing indicator
  await page.evaluate(() => { const st = __desk.state(), c = st.cases[0], now = Date.now(); c.comms = c.comms || [];
    const f = { id: "sofia", kind: "agent", name: "Sofia Reyes" };
    c.comms.push({ id: "w10e1", channel: "email", caseId: c.id, from: f, subject: "Update", body: "Hello one", at: now - 2000, state: "new" }, { id: "w10e2", channel: "email", caseId: c.id, from: f, subject: "Update 2", body: "Hello two", at: now - 1000, state: "new" },
      { id: "w10t1", channel: "text", caseId: c.id, from: f, body: "Found a clue!", at: now, state: "new", shown: false }); __desk.render(); __desk.openDrawer(); });
  await page.waitForSelector(".drawer.open"); await page.locator(".chipbtn", { hasText: /Email/i }).first().click();
  ok(await page.locator("[data-chain$=':sofia'][data-chain^='e:']").count() === 1, "two emails from Sofia are ONE chain row");
  await page.locator("[data-dismiss$=':sofia'][data-dismiss^='e:']").click(); ok(await page.locator("[data-chain$=':sofia'][data-chain^='e:']").count() === 0, "Clear removes the whole email chain");
  await page.locator(".chipbtn", { hasText: /Text/i }).first().click();
  await page.locator("[data-chain$=':sofia'][data-chain^='t:'] .mrow").click(); ok(await page.locator(".sms-typing .dot").count() === 3, "an unseen text first shows the animated ... typing bubble");
  await page.waitForSelector(".sms-bubble .sms-body", { timeout: 4000 }); ok(/Found a clue/.test(await page.locator(".sms-body").first().innerText()), "message is revealed after typing");
  ok(await page.locator(".sms-typing").count() === 0, "typing bubble cleaned up"); await page.evaluate(() => document.querySelector(".drawer .btn[aria-label='Close comms']").click());
  ok(await page.evaluate(() => (document.querySelector(".sms-typing") === null)), "no typing bubble left after closing");
  ok(errs.length === 0, "no page errors: " + errs.join(" | "));
  console.log("wave10 e2e OK -", n, "checks"); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
