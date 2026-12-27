// Browser test for Wave 44: recorded music per mood (crossfade, resume, fallback, credit, offline).
// NODE_PATH=$(npm root -g) node tests/wave44-e2e.js   (port 8198)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg" };
const srv = http.createServer((q, r) => { const u = q.url.split("?")[0], f = path.join(root, decodeURIComponent(u)); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8198);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const URL0 = "http://localhost:8198/player-dashboard.html?speed=30&counter=0";
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function open(opts, block, watch) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 1280, height: 800 } }, opts)); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message));
    if (watch) await spy(page);
    if (block) await page.route(block, r => r.fulfill({ status: 404, body: "" }));
    await page.addInitScript(() => sessionStorage.setItem("midnight_agency_gate_v1", "dev"));
    await page.goto(URL0); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true, stars: 1, solved: 1 }); document.getElementById("layer").innerHTML = ""; });
    await page.mouse.click(640, 700);
    return { ctx, page };
  }
  // the desk picks the mood from the game, so hold it still while each mood is tried
  const force = (page, m) => page.evaluate(m => { window.__set = window.__set || Ambience.setMood; Ambience.setMood = () => Ambience.mood(); window.__set(m, { force: true }); }, m);
  const playing = page => page.evaluate(() => { const seen = []; Object.keys(Ambience.tracks).forEach(k => Ambience.tracks[k].forEach(t => seen.push(t[0]))); return window.__audio.filter(a => !a.paused).map(a => a.src.split("/").pop()); });
  const spy = page => page.addInitScript(() => { window.__audio = []; const A = window.Audio; window.Audio = function () { const a = new A(); window.__audio.push(a); return a; }; });

  const c0 = await b.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: "block" }); const page = await c0.newPage(); page.on("pageerror", e => errs.push(e.message));
  await spy(page); await page.addInitScript(() => sessionStorage.setItem("midnight_agency_gate_v1", "dev"));
  await page.goto(URL0); await page.waitForSelector(".cm-country");
  await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true, stars: 1, solved: 1 }); document.getElementById("layer").innerHTML = ""; });
  await page.mouse.click(640, 700);
  const want = { investigate: "Corporate-Espionage_Looping.mp3", pursuit: "Retro-80s-Technology.mp3", cold: "Digital-Sunset_Looping.mp3", solved: "Young-Visionaries_Looping.mp3" };
  for (const m of ["investigate", "pursuit", "cold", "solved"]) {
    await force(page, m); await page.waitForTimeout(2200);
    const p = await playing(page);
    ok(p.length === 1 && p[0] === want[m], m + " plays only its own track: " + p);
    ok(await page.evaluate(() => Ambience.recorded() && window.__audio.find(a => !a.paused).currentTime > 0.5), m + ": the track is really running");
  }
  const t0 = await page.evaluate(() => window.__audio[0].currentTime);
  await force(page, "investigate"); await page.waitForTimeout(1800);
  ok(await page.evaluate(t => window.__audio[0].currentTime > t, t0), "investigating carries on where it left off");
  await page.evaluate(() => { window.__audio[0].playbackRate = 16; }); await page.waitForFunction(() => /Technoscape/.test(window.__audio[0].src) && !window.__audio[0].paused, null, { timeout: 30000 }); await page.waitForTimeout(500);
  ok((await playing(page)).includes("Technoscape.mp3"), "investigating moves on to its next track: " + await playing(page));
  await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; }); await page.click("#dock #settingsBtn"); await page.waitForSelector("#setMusic");
  ok(await page.locator("#musicCredit").count() === 0 && (await page.locator("#setCredits").boundingBox()).height >= 44, "Settings shows only a Credits link at its foot");
  await page.click("#setCredits"); await page.waitForSelector("#creditsSheet");
  ok(/Eric Matyas[\s\S]*www\.soundimage\.org/.test(await page.textContent("#creditsSheet")), "the Credits pop-up names the composer and his site");
  await page.click("#creditsBack"); await page.waitForSelector("#setMusic");
  await page.click("#setMusic"); await page.waitForTimeout(400); ok((await playing(page)).length === 0, "music off stops every track");
  await page.click("#setMusic"); await page.waitForTimeout(800); ok((await playing(page)).length === 1, "music on starts it again");
  await c0.close();

  // a missing file must not break anything, and nothing is synthesised in its place
  const x = await open({ serviceWorkers: "block" }, "**/Retro-80s-Technology.mp3");
  await force(x.page, "pursuit"); await x.page.waitForTimeout(1500);
  ok(await x.page.evaluate(() => !Ambience.recorded() && Ambience.state().musicRunning), "a missing track just leaves that mood quiet");
  await x.ctx.close();

  // offline: the tracks come from the tablet's cache
  const o = await open({}, null, true);
  await o.page.evaluate(() => navigator.serviceWorker.register("sw.js"));
  let saved = false;
  for (let i = 0; i < 90 && !saved; i++) { await o.page.waitForTimeout(1000); saved = await o.page.evaluate(async () => !!navigator.serviceWorker.controller && !!(await caches.match("player-dashboard.html")) && (await Promise.all(Object.values(Ambience.tracks).flat().map(t => caches.match("assets/audio/music/" + t[0] + ".mp3")))).every(Boolean)); }
  ok(saved, "the game and all six tracks are saved for offline play");
  srv.close(); srv.closeAllConnections(); await o.page.reload();   // the server is gone: everything must come from the cache
  await o.page.waitForSelector(".cm-country"); await o.page.evaluate(() => { document.getElementById("layer").innerHTML = ""; }); await o.page.mouse.click(640, 700);
  for (const m of ["pursuit", "cold", "solved", "investigate"]) { await force(o.page, m); await o.page.waitForTimeout(2000); ok(await o.page.evaluate(() => Ambience.recorded()), "offline: " + m + " plays its recorded track"); }
  await force(o.page, "solved"); await o.page.waitForTimeout(1500);
  await o.page.evaluate(() => { window.__audio.find(a => /Young/.test(a.src)).playbackRate = 16; window.__high = 0; });
  await o.page.waitForFunction(() => { const a = window.__audio.find(x => /Young/.test(x.src)); const wrapped = window.__high > 40 && a.currentTime < 20; window.__high = Math.max(window.__high, a.currentTime); return wrapped && !a.paused; }, null, { timeout: 40000, polling: 100 });
  ok(true, "offline: a track loops round to its start and keeps playing");
  await o.ctx.close();

  await b.close();
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  console.log("wave44-e2e.js: " + n + " assertions passed");
})().catch(e => { console.error(e); process.exit(1); });
