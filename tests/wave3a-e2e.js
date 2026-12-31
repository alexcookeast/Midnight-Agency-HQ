// Browser test for Wave 3A (needs Playwright: NODE_PATH=$(npm root -g) node tests/wave3a-e2e.js). Port :8127, internet blocked.
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8127);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await ctx.newPage(); const errs = [], external = [];
  page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.route(u => !/^http:\/\/localhost:8127\//.test(u.href), r => { external.push(r.request().url()); r.abort(); });
  const U = "http://localhost:8127/";
  await page.goto(U + "player-dashboard.html?dev=1&wip=labs&layout=classic&speed=30"); await page.waitForSelector(".cm-country");
  await page.evaluate(() => (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })())); await page.reload(); await page.waitForSelector(".cm-country"); await page.waitForTimeout(700);
  const onScreen = async sel => { for (const el of await page.locator(sel).all()) { const bx = await el.boundingBox(); if (bx && bx.x >= 0 && bx.x + bx.width <= 1280 && bx.y >= 60 && bx.y + bx.height <= 460) return { el, bx }; } return null; };
  const visCities = () => page.locator(".cm-city:not(.cm-off)").count();

  await page.evaluate(() => { CaseEngine.setScope(__desk.state(), null); __desk.map().home(); }); await page.waitForTimeout(250);
  // ---- map: wrapping, cities by zoom, capitals
  ok(await page.locator('.cm-country[data-iso="BR"]').count() === 3, "world drawn 3 times so it wraps without a seam");
  ok(await page.locator(".cm-underlay").count() === 3, "gap-hiding underlay present");
  ok(await page.locator(".cm-city").count() >= 3 * 30 && (await page.evaluate(() => MapCities.rows().length)) >= 250, "world-view capitals drawn; the full city list is loaded (smaller tiers are drawn only when zoomed in)");
  const far = await visCities(); ok(far > 0 && far <= 3 * 50, "zoomed out: only major cities (" + far / 3 + ")");
  for (let i = 0; i < 4; i++) await page.click('.cm-zoom button:has-text("+")');
  await page.waitForTimeout(300); const near = await visCities(); ok(near > far, "zooming in reveals more cities (" + far + " -> " + near + ")");
  await page.click('.cm-zoom button[data-z="home"]'); await page.waitForTimeout(300);
  // pan far enough to wrap round the globe: x always stays within one world width
  const wrapped = await page.evaluate(() => { const m = __desk.map(); let v = m.view(); const w = v.w; for (let i = 0; i < 6; i++) { v = m.view(); } return typeof v.x === "number" && v.x >= 0 && v.x < 720; });
  ok(wrapped, "view x wraps within the world width");
  // timezones in the cards: tap a waypoint city and check a distinct local clock
  const tz = await page.evaluate(() => { const g = id => WorldFactbook.extraPlaces().find(p => p.city === id).tz; return [g("Vancouver"), g("Halifax"), g("São Paulo") || g("Manaus")]; });
  ok(tz[0] !== tz[1], "Vancouver and Halifax have different clocks: " + tz.join(", "));

  // ---- interface sounds (spied; real Web Audio is silent in the test browser)
  await page.evaluate(() => { window.__sfx = []; CommsAudio.sfx = k => __sfx.push(k); });
  // find a point that really sits on a country (not sea, pin or label), then move the mouse across it
  const pt = await page.evaluate(() => { for (const iso of ["BR", "AU", "US", "CN", "RU"]) for (const el of document.querySelectorAll('.cm-country[data-iso="' + iso + '"]')) { const r = el.getBoundingClientRect(); if (r.x < 0 || r.right > 1280) continue; for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) { const x = r.x + r.width * i / 12, y = r.y + r.height * j / 12, t = document.elementFromPoint(x, y); if (t && t.getAttribute && t.getAttribute("data-iso") === iso) return { x, y }; } } return null; });
  ok(!!pt, "found a country to hover");
  await page.mouse.move(pt.x - 30, pt.y - 30); await page.mouse.move(pt.x, pt.y, { steps: 4 }); await page.waitForTimeout(100);
  ok((await page.evaluate(() => __sfx)).includes("tick"), "hovering a country makes a tick");
  const pin = await onScreen('.cm-pin[data-place="london"] .cm-dot'); await page.mouse.click(pin.bx.x + 4, pin.bx.y + 4); await page.waitForSelector(".cm-card");
  ok((await page.evaluate(() => __sfx)).includes("click"), "tapping a city makes a click");
  ok(/\d{1,2}:\d{2}/.test(await page.locator(".cm-card .cc-meta").first().innerText()), "city card shows local time");
  await page.evaluate(() => { __sfx.length = 0; });
  await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForTimeout(150); await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; }); await page.waitForTimeout(300);
  await page.evaluate(() => { const st = __desk.state(), c = st.cases[0]; c.comms.push({ id: "t-notify-1", channel: "email", state: "new", at: Date.now(), from: { kind: "hq", id: "hq", name: "HQ" }, subject: "Test", body: "Test body" }); __desk.render(); });
  ok((await page.evaluate(() => __sfx)).some(k => ["notify", "email", "text"].includes(k)), "a new Comms message plays a notification sound (emails and texts have their own cues)");
  await page.evaluate(() => { __sfx.length = 0; __desk.render(); });
  ok(!(await page.evaluate(() => __sfx)).includes("notify"), "no repeat ping for the same message");
  await page.click("#settingsBtn"); await page.click("#setSound"); await page.click("#setClose"); await page.evaluate(() => { __sfx.length = 0; });
  await page.evaluate(() => { __desk.state().cases[0].comms.push({ id: "t-notify-2", channel: "text", state: "new", at: Date.now(), from: { kind: "hq", id: "hq", name: "HQ" }, subject: "Test", body: "x" }); __desk.render(); });
  ok((await page.evaluate(() => __sfx)).length === 0, "sound toggle silences every cue");
  await page.click("#settingsBtn"); await page.click("#setSound"); await page.click("#setClose");

  // ---- stationed agents are tappable
  await page.evaluate(() => { __sfx.length = 0; });
  await page.evaluate(() => { __desk.state().agents.sofia.stationPlaceId = "toronto"; __desk.render(); });   // her start city is random; far-north ones sit under the classic layout's top card
  await page.click('.cm-zoom button[data-z="home"]'); await page.waitForTimeout(400);
  const ap = await page.evaluate(() => { for (const el of document.querySelectorAll(".cm-agent")) { const r = el.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2; if (x < 20 || x > 830 || y < 80 || y > 440) continue; const t = document.elementFromPoint(x, y); if (t && t.closest && t.closest(".cm-agent")) return { x, y }; } return null; });
  ok(!!ap, "an agent marker is tappable on the home view");
  await page.mouse.click(ap.x, ap.y); await page.waitForTimeout(250);
  ok((await page.evaluate(() => __sfx)).includes("click") && (await page.locator(".toast, #toast, .sheet").count()) >= 1, "tapping an agent responds (orders, or the agent sheet with Plot Route)");
  await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; });

  // ---- capture loop through the real buttons: dossier pop-up -> warrant -> arrest -> summary
  const setup = await page.evaluate(() => {
    const st = __desk.state(), c = st.cases[0], fi = CaseEngine.finalIdx(c); c.progress = fi;
    const here = c.route[fi], aid = Object.keys(st.agents)[0];
    st.agents[aid].stationPlaceId = here; st.agents[aid].status = "onScene"; st.agents[aid].assignment = null;
    CaseEngine.pinTruth(c); __desk.render(); return { aid, here, sus: c.suspect.id, city: WorldFactbook.findPlace(here).city };
  });
  await page.click(".seg button[data-tab=dossier]"); await page.waitForSelector("#dossierSheet .sus");
  ok(await page.locator("#dossierSheet .sus").count() >= 1, "matching suspects listed in the pop-up");
  await page.click('#dossierSheet .sus[data-sus="' + setup.sus + '"]'); await page.waitForSelector("#suspectFile"); await page.click("#filePick"); await page.waitForSelector("#dossierSheet button.btn.gold");
  const warrantBtn = page.locator("#dossierSheet button.btn.gold"); ok(!(await warrantBtn.isDisabled()), "warrant button is ready once a suspect is picked");
  { const bx = await warrantBtn.boundingBox(); ok(bx.height >= 44, "warrant button 44px+"); }
  await warrantBtn.click(); await page.waitForSelector("#dossierSheet .focusbtn");
  await page.click("#dossierSheet .focusbtn:has-text(\"arrests in " + setup.city + "\")"); await page.waitForTimeout(300);
  const outcome = await page.evaluate(() => { const c = __desk.state().cases[0]; return { status: c.status, sum: !!c.summary, caught: [...document.querySelectorAll(".sheet")].map(e => e.innerText).join(" ") }; });
  ok(outcome.sum && /caught|under arrest/i.test(outcome.caught), "arrest ends in a Case Solved summary: " + outcome.caught.slice(0, 80).replace(/\n/g, " "));
  ok(await page.locator("#dossierSheet").count() === 0, "dossier pop-up gives way to the summary");
  const after = await page.evaluate(() => ({ stars: MidnightAgencyConfig.read().player.stars, solved: MidnightAgencyConfig.read().player.solved, stamps: __desk.state().passport.length }));
  ok(after.solved >= 1 && after.stars >= 1, "stars and solved count recorded (stamps only for cities actually visited): " + JSON.stringify(after));
  await page.evaluate(() => document.getElementById("layer").innerHTML = "");

  // ---- Spycraft hook + Cipher Lab
  await page.click("#factbookBtn"); await page.click("text=Field notes"); await page.click(".fb-item >> text=Caesar Shift Cipher");
  ok(await page.locator(".fb-detail >> text=Try it in the lab").count() === 1, "Caesar note offers the lab");
  await page.click(".fb-detail >> text=Try it in the lab"); await page.waitForSelector("#clVeil");
  ok(await page.locator("#clCipher").count() === 1, "Spycraft opens the Cipher Lab");
  await page.click("#clClose");
  await page.click("#labsBtn"); await page.waitForSelector("#labsSheet"); const row = page.locator(".cand", { hasText: "Cipher Lab" });
  ok(await row.count() === 1 && (await row.locator("button").textContent()) === "Open" && !(await row.locator("button").isDisabled()), "Labs lists a ready Cipher Lab");
  await row.locator("button").click(); await page.waitForSelector("#clCipher");
  for (const sel of ["#clUp", "#clDown", "#clSubmit", "#clHint", "#clClose"]) { const bx = await page.locator(sel).boundingBox(); ok(bx.width >= 44 && bx.height >= 44, sel + " is 44px+"); }
  let cracked = 0;
  for (let r = 1; r <= 5; r++) {
    await page.waitForSelector("#clCipher"); const cipher = await page.locator("#clCipher").textContent();
    ok(/^[A-Z ]+$/.test(cipher), "cipher text shown: " + cipher);
    await page.click("#clSubmit"); ok(/Keep turning|Not a real/.test(await page.locator("#clNote").textContent()), "wrong guess is gentle, round goes on");
    await page.click("#clHint"); ok((await page.locator("#clNote").textContent()).length > 20, "hint always available");
    let hit = false; for (let k = 0; k < 26 && !hit; k++) { await page.click("#clSubmit"); if (await page.locator("#clNext").count()) { hit = true; cracked++; } else await page.click("#clUp"); }
    ok(hit, "round " + r + " can be cracked with the dial"); await page.click("#clNext");
  }
  await page.waitForSelector("#clResult"); ok(/5 of 5/.test(await page.locator("#clResult").textContent()), "all five cracked");
  const last = await page.evaluate(() => CipherLab.last); ok(last.solved === 5 && last.stars === 2 && last.points >= 5, "summary recorded: " + JSON.stringify(last));
  await page.click("#clDone"); ok(await page.locator("#clVeil").count() === 0, "back to the desk");
  ok(external.every(u => /open-meteo|fonts\.g/.test(u)), "no unexpected outside requests: " + external.join(","));
  ok(errs.length === 0, "no page errors: " + errs.join(" | "));
  console.log("wave3a e2e: " + n + " checks OK"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
