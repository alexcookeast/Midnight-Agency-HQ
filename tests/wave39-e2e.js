// Browser test for Wave 39. Pass 1: the Chief's call replaces "No open cases", clouds switch, Dev gate, dock. Pass 2: Sofia wink-out, vehicle rigs.
// NODE_PATH=$(npm root -g) node tests/wave39-e2e.js   (port 8183)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8183);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const URL0 = "http://localhost:8183/player-dashboard.html";
(async () => {
  const b = await chromium.launch(); const errs = [], outside = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const boot = async (query, player) => {
      const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
      page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
      page.on("request", r => { if (!/^(http:\/\/localhost:8183|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
      await page.route(/open-meteo|googleapis/, r => r.abort());
      await page.addInitScript(() => { try { sessionStorage.setItem("midnight_agency_gate_v1", "dev"); } catch (e) {} });   // pass the passcode gate without ?dev=1
      await page.goto(URL0 + query); await page.waitForSelector(".cm-country");
      await page.evaluate(p => { MidnightAgencyConfig.writePlayer(p); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(n => n.remove()); }, player || { onboarded: true, stars: 1, solved: 1 });
      await page.waitForFunction(() => window.IsoLive && IsoLive.ready() && MapGeo.getLand && MapGeo.getLand(), null, { timeout: 15000 });
      return { ctx, page };
    };

    // ---------- Pass 1
    { const { ctx, page } = await boot("?speed=30&counter=0");
      await page.evaluate(() => { __desk.setStage("map"); __desk.render(); });
      await page.waitForSelector("#chiefOffer", { timeout: 8000 });
      const o = await page.evaluate(() => ({ text: document.body.innerText.includes("No open cases"), dev: !!document.getElementById("devBtn"), btns: [...document.querySelectorAll("#chiefOffer .btn")].map(x => x.textContent.trim()), busy: __desk.popupBusy(), setup: /Grown-up/i.test(document.body.innerText) }));
      ok(!o.text && o.btns.join() === "Answer,Later" && o.busy, tag + "the Chief's call replaces the No open cases card (" + o.btns.join("/") + ")");
      ok(!o.dev && !o.setup, tag + "no Dev button and no grown-up label in the default HUD");
      // Later: the case is filed into Case, Comms has one unread, no popup left behind
      await page.click("#chiefOfferLater"); await page.waitForTimeout(400);
      const l = await page.evaluate(() => { const nd = document.querySelector("#commsBtn .ndot"); return { offer: !!document.getElementById("chiefOffer"), cases: document.querySelectorAll("#caseBtn").length, unread: nd ? nd.textContent.trim() : "0", dots: document.querySelectorAll("#dock .ndot").length, busy: __desk.popupBusy() }; });
      ok(!l.offer && l.cases === 1 && l.unread === "1" && !l.busy, tag + "Later files the case under Case and leaves exactly one unread in Comms (" + JSON.stringify(l) + ")");
      await page.click("#commsBtn"); await page.waitForTimeout(300);
      const mail = await page.evaluate(() => { const t = document.getElementById("drawer") ? document.getElementById("drawer").innerText : document.body.innerText; return /New case file/.test(t); });
      ok(mail, tag + "the Chief's note is in Comms");
      await ctx.close(); }
    { const { ctx, page } = await boot("?speed=30&counter=0");
      await page.waitForSelector("#chiefOffer", { timeout: 8000 }); await page.click("#chiefOfferAnswer"); await page.waitForTimeout(600);
      ok(await page.evaluate(() => !!document.getElementById("caseBtn") && !document.getElementById("chiefOffer")), tag + "Answer opens the case the usual way");
      await ctx.close(); }
    { const { ctx, page } = await boot("?dev=1&speed=30&counter=0", { onboarded: true, stars: 1, solved: 1 });
      ok(await page.evaluate(() => !!document.getElementById("devBtn")), tag + "?dev=1 brings the Dev button back"); await ctx.close(); }

    // clouds: fewer and fainter, and the Settings switch turns them off and back on
    { const { ctx, page } = await boot("?speed=30&counter=0&layout=classic");
      const c0 = await page.evaluate(() => ({ n: __desk.mapFx().settings().clouds, op: MapFx.cloudOpacity(500), still: MapFx.cloudsOn() }));
      ok(c0.n <= 8 && c0.n >= 3 && c0.op <= 0.08 && c0.still, tag + "clouds are fewer and fainter (" + c0.n + " clouds, max opacity " + c0.op + ")");
      await page.evaluate(() => { document.getElementById("settingsBtn").click(); }); await page.waitForSelector("#setClouds");
      await page.click("#setClouds"); await page.waitForTimeout(300);
      const off = await page.evaluate(() => ({ n: __desk.mapFx().settings().clouds, drawn: document.querySelectorAll(".cm-cloud").length, pressed: document.getElementById("setClouds").getAttribute("aria-pressed") }));
      ok(off.n === 0 && off.drawn === 0 && off.pressed === "false", tag + "the Settings switch turns the clouds off (" + JSON.stringify(off) + ")");
      await page.click("#setClouds"); await page.waitForTimeout(300);
      ok(await page.evaluate(() => __desk.mapFx().settings().clouds > 0), tag + "and back on");
      await ctx.close(); }

    // dock: five-plus-Security icons, no tray, no rings, one unread dot, static under reduced motion
    { const { ctx, page } = await boot("?speed=30&counter=0&layout=hq");
      await page.waitForSelector("#chiefOffer", { timeout: 8000 }); await page.click("#chiefOfferLater"); await page.waitForTimeout(300);
      await page.mouse.move(vp.width / 2, 8); await page.waitForTimeout(600);
      const d = await page.evaluate(() => { const dock = document.getElementById("dock"), bs = [...dock.querySelectorAll(".btn")], cs = getComputedStyle; return { ids: bs.map(x => x.id).join(), trayBg: cs(dock).backgroundColor, trayBorder: cs(dock).borderTopWidth, ring: bs.every(x => cs(x).borderTopWidth === "0px" && cs(x).backgroundColor === "rgba(0, 0, 0, 0)" && cs(x).boxShadow === "none"), dots: dock.querySelectorAll(".ndot").length, still: bs.map(x => cs(x.firstElementChild).transitionDuration) }; });
      ok(/caseBtn/.test(d.ids) && /commsBtn/.test(d.ids) && /factbookBtn/.test(d.ids) && /labsBtn/.test(d.ids) && /settingsBtn/.test(d.ids), tag + "the dock has Case, Comms, Factbook, Labs and Settings (" + d.ids + ")");
      ok(d.ring && d.trayBg === "rgba(0, 0, 0, 0)" && d.trayBorder === "0px", tag + "no tray and no ring around any dock icon");
      ok(d.dots === 1, tag + "one unread dot in the dock (" + d.dots + ")");
      if (reduce) ok(d.still.every(t => /^0s/.test(t) || t === "0s"), tag + "reduced motion: dock icons do not animate (" + d.still.join(" ") + ")");
      await ctx.close(); }
  }
  ok(errs.length === 0, "no console or page errors: " + errs.slice(0, 3).join(" | "));
  ok(outside.length === 0, "no requests leave the page: " + outside.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave39-e2e.js: " + n + " assertions passed");
})().catch(e => { console.error(e); process.exit(1); });
