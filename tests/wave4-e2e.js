// Browser test: Wave 4 - North America start, Reset Progress, city hero tiers + postcards, recon motion, music/ducking controls.
// NODE_PATH=$(npm root -g) node tests/wave4-e2e.js   (serves :8131)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const T = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8131);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const U = "http://localhost:8131/", KEY = "midnight_agency_config_v1";
(async () => {
  const b = await chromium.launch();
  async function open(player, opts) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 1280, height: 800 }, hasTouch: true }, opts || {})); const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", e => errs.push(e.message)); await page.route(/open-meteo|fonts\.g/, r => r.abort());
    await page.goto(U + "midnight-agency-passcode.html"); await page.evaluate(([k, p]) => localStorage.setItem(k, JSON.stringify({ player: Object.assign({ passCode: "4321" }, p) })), [KEY, player]);
    await page.goto(U + "player-dashboard.html?dev=1"); await page.waitForSelector(".cm-country"); await page.waitForFunction(() => window.__desk && __desk.state()); return { page, errs, ctx };
  }
  // ---- fresh start: North America, two agents, the Chief rings, map framed on the region
  let { page, errs, ctx } = await open({});
  const st = await page.evaluate(() => { const s = __desk.state(); return { scope: s.scope, agents: Object.keys(s.agents), lands: Object.values(s.agents).map(a => WorldFactbook.findPlace(a.stationPlaceId).landmass), cases: s.cases.length, w: document.querySelector("#map svg").viewBox.baseVal.width }; });
  ok(st.scope === "north-america" && st.agents.length === 2 && st.lands.every(l => l === "north-america") && st.cases === 0, "fresh start: 2 agents, North America, no cases");
  ok(st.w < 300, "map opens framed on the starter region (view width " + Math.round(st.w) + ")");
  ok(await page.locator("#obRing").count() === 1, "the Chief rings on a fresh start instead of dumping messages");
  ok(await page.locator("#commsBtn").innerText().then(t => !/[1-9]/.test(t)), "no wall of unread messages before the briefing");
  // ---- reset control: two steps, wipes progress, restarts clean
  await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true, stars: 3 }); });
  await page.locator("#resetBtn").tap(); ok(await page.locator("#resetSheet").count() === 1, "reset asks first");
  await page.locator("#resetNo").tap(); ok(await page.locator("#resetSheet").count() === 0 && (await page.evaluate(() => MidnightAgencyConfig.read().player.stars)) === 3, "Keep playing changes nothing");
  await page.locator("#resetBtn").tap(); await Promise.all([page.waitForNavigation(), page.locator("#resetYes").tap()]); await page.waitForFunction(() => window.__desk && __desk.state());
  const after = await page.evaluate(() => ({ stars: MidnightAgencyConfig.read().player.stars || 0, onboarded: !!MidnightAgencyConfig.read().player.onboarded, ring: !!document.querySelector("#obRing"), gate: !!localStorage.getItem("midnight_agency_gate_v1") || !!MidnightAgencyConfig.read().player.passCode }));
  ok(after.stars === 0 && !after.onboarded && after.ring, "after reset: stars 0, not onboarded, the Chief rings again");
  ok(errs.length === 0, "no page errors: " + errs.join("; ")); await ctx.close();

  // ---- city panel: hero in the panel, two tiers, postcards, motion toggle
  ({ page, errs, ctx } = await open({ onboarded: true, stars: 2 }));
  await page.evaluate(() => { const hub = WorldFactbook.PLACES.find(p => p.city === "New York"); __desk.map().selectPlace(hub.id); });
  await page.waitForSelector("#intel .cv-hero");
  ok(await page.locator("#intel .cv-hero.cv-hub svg").count() === 1 && /HUB/.test(await page.locator("#intel .cv-tag").innerText()), "famous city: hub hero with landmark inside the panel");
  const small = await page.evaluate(() => { const r = MapCities.rows().find(c => c.t === 4); const p = WorldFactbook.findPlace(r.id) || (WorldFactbook.extraPlaces().find(p => p.id === r.id)); return p && p.id; });
  await page.evaluate(id => __desk.map().selectPlace(id), small); await page.waitForFunction(() => document.querySelector("#intel .cv-hero.cv-biome"));
  ok(/BIOME DOSSIER/.test(await page.locator("#intel .cv-tag").innerText()), "small city: biome dossier fallback card");
  ok(await page.locator("#intel .cv-sector").innerText().then(t => /^SECTOR [NS]\d+ [EW]\d+$/.test(t)), "sector stamp from real coordinates");
  const box = await page.locator("#intel .cv-hero").boundingBox(); ok(box.width > 200 && box.height > 90, "hero is prominent (" + Math.round(box.width) + "x" + Math.round(box.height) + ")");
  const mb = await page.locator(".cv-motion").boundingBox(); ok(mb.height >= 44 && mb.width >= 44, "motion toggle is a 44px target");
  const anim = () => page.evaluate(() => getComputedStyle(document.querySelector(".cv-art svg")).animationName);
  ok(await anim() === "cv-pan", "recon motion runs by default");
  await page.locator(".cv-motion").tap(); ok(await anim() === "none", "toggle stops the motion");
  await page.locator(".cv-motion").tap(); ok(await anim() === "cv-pan", "toggle starts it again");
  const pc = await page.evaluate(() => { const hub = WorldFactbook.PLACES[0]; const c = CityVisual.postcard(hub, "Test clue text"); document.body.appendChild(c); return { cls: c.className, msg: c.querySelector(".cv-pc-msg").textContent, mark: c.querySelector(".cv-postmark").textContent, imgs: c.querySelectorAll("img").length }; });
  ok(pc.cls === "cv-postcard" && pc.msg === "Test clue text" && /INTERCEPTED/.test(pc.mark) && pc.imgs === 0, "postcard is CSS/SVG only (no image files)");
  ok(await page.locator("#musicBtn").count() === 1 && (await page.locator("#musicBtn").boundingBox()).height >= 44, "music toggle in the header, 44px tall");
  const m1 = await page.locator("#musicBtn").innerText(); await page.locator("#musicBtn").tap(); ok((await page.locator("#musicBtn").innerText()) !== m1, "music toggle flips");
  const duck = await page.evaluate(() => { Ambience.setSpeaking(true); const a = Ambience.state().speaking; Ambience.setSpeaking(false); return a && !Ambience.state().speaking; }); ok(duck, "speaking state ducks and recovers");
  ok(errs.length === 0, "no page errors: " + errs.join("; ")); await ctx.close();

  // ---- reduced motion is respected
  ({ page, errs, ctx } = await open({ onboarded: true, stars: 2 }, { reducedMotion: "reduce" }));
  await page.evaluate(() => __desk.map().selectPlace(WorldFactbook.PLACES[0].id)); await page.waitForSelector("#intel .cv-hero");
  ok(await page.evaluate(() => getComputedStyle(document.querySelector(".cv-art svg")).animationName) === "none", "prefers-reduced-motion turns recon motion off");
  await ctx.close(); await b.close(); srv.close(); console.log("wave4 e2e: " + n + " checks OK");
})().catch(e => { console.error(e); process.exit(1); });
