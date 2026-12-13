// Browser test for Wave 23: splash artwork slot + tripwire offload (mocked ESP32). NODE_PATH=$(npm root -g) node tests/wave23-e2e.js   (port 8155)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8155);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    // ---- splash slot: the image covers the screen and does not block taps
    { const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block" }); const page = await ctx.newPage();
      await page.route(/open-meteo|googleapis/, r => r.abort());
      await page.route("**/data/crime-rings.json", async r => { await new Promise(x => setTimeout(x, 1200)); r.continue(); });
      await page.goto("http://localhost:8155/player-dashboard.html?dev=1", { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => { const i = document.getElementById("splashImg"); return !i || i.complete; }, null, { timeout: 5000 });
      const sp = await page.evaluate(() => { const i = document.getElementById("splashImg"), s = document.getElementById("splash"); if (!i || !s) return null; const r = i.getBoundingClientRect(); return { loaded: i.naturalWidth === 1920, fit: getComputedStyle(i).objectFit, w: r.width, h: r.height, pe: getComputedStyle(s).pointerEvents }; });
      ok(sp && sp.loaded && sp.fit === "cover" && Math.abs(sp.w - vp.width) < 2 && Math.abs(sp.h - vp.height) < 2 && sp.pe === "none", tag + "the splash artwork fills the screen and never blocks taps " + JSON.stringify(sp));
      await page.waitForSelector(".cm-country"); await page.waitForTimeout(600); ok(await page.evaluate(() => !document.getElementById("splash")), tag + "the splash leaves once the game is ready");
      await ctx.close(); }
    // ---- missing artwork falls back to the built-in wordmark
    { const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block" }); const page = await ctx.newPage();
      await page.route(/open-meteo|googleapis/, r => r.abort()); await page.route("**/assets/splash/splash.jpg", r => r.fulfill({ status: 404, body: "" }));
      await page.route("**/data/crime-rings.json", async r => { await new Promise(x => setTimeout(x, 1500)); r.continue(); });
      await page.goto("http://localhost:8155/player-dashboard.html?dev=1", { waitUntil: "domcontentloaded" }); await page.waitForTimeout(300);
      ok(await page.evaluate(() => !document.getElementById("splashImg") && !!document.querySelector("#splash .splash-fallback")), tag + "no artwork file: the wordmark fallback shows");
      await ctx.close(); }
    // ---- tripwire: saved, acked once, no UI
    { const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block" }); const page = await ctx.newPage(); let acks = [], gets = 0;
      page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource|ERR_/.test(m.text())) errs.push(m.text()); });
      await page.route(/open-meteo|googleapis/, r => r.abort());
      const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
      await page.route("http://192.168.4.77/**", async r => { const q = r.request(), u = q.url();
        if (q.method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
        if (/\/api\/events\/ack$/.test(u)) { acks.push(JSON.parse(q.postData() || "{}")); return r.fulfill({ status: 200, headers: cors, contentType: "application/json", body: '{"ok":true}' }); }
        gets++; return r.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ device: "MIDNIGHT-HQ-TRIPWIRE", armed: true, count: 2, events: [{ id: 5, event: "INTRUDER_ALERT", detail: "AM312_PIR_WAKE", armed: true, timestamp: "2026-12-13T02:10:00Z" }, { id: 6, event: "INTRUDER_ALERT", detail: "AM312_PIR_LIVE", armed: true, timestamp: "2026-12-13T05:40:00Z" }] }) }); });
      await page.goto("http://localhost:8155/player-dashboard.html?dev=1&tripwire=http://192.168.4.77"); await page.waitForSelector(".cm-country");
      await page.waitForFunction(() => window.Tripwire && Tripwire.events().length === 2, null, { timeout: 8000 });
      ok(await page.evaluate(() => Tripwire.events().map(e => e.id).join()) === "5,6", tag + "both buffered alerts are saved in the browser");
      await page.waitForTimeout(400); ok(acks.length === 1 && acks[0].ids.join() === "5,6", tag + "and acked once by id");
      ok(await page.evaluate(() => localStorage.getItem("ma_tripwire_url")) === "http://192.168.4.77", tag + "the device address is remembered");
      await page.reload(); await page.waitForSelector(".cm-country"); await page.waitForTimeout(3500);
      ok(await page.evaluate(() => Tripwire.events().length) === 2, tag + "opening the game again adds no duplicates");
      ok(await page.evaluate(() => (__desk.state().hqMail || []).length) === 2, tag + "one HQ email per alert, none repeated after a reload");
      ok(await page.locator("#layer .veil").count() === 0 || !/tripwire/i.test(await page.locator("#layer").innerText()), tag + "no pop-up about it");
      await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; __desk.openDrawer(); });
      ok(/Motion in HQ/.test(await page.locator("#drawer").innerText()), tag + "the alert shows in Comms");
      await ctx.close(); }
    // ---- device off: the game opens normally, quietly
    { const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block" }); const page = await ctx.newPage();
      page.on("pageerror", e => errs.push(e.message));
      await page.route(/open-meteo|googleapis/, r => r.abort()); await page.route("http://192.168.4.88/**", r => r.abort());
      await page.goto("http://localhost:8155/player-dashboard.html?dev=1&tripwire=http://192.168.4.88"); await page.waitForSelector(".cm-country"); await page.waitForTimeout(3600);
      ok(await page.evaluate(() => Tripwire.status().ok === false && Tripwire.events().length === 0 && !!document.querySelector(".cm-country")), tag + "device offline: the game is unaffected");
      await ctx.close(); }
  }
  const m = JSON.parse(fs.readFileSync(path.join(root, "sw-manifest.json"), "utf8")); ok((m.files || []).some(f => /js\/tripwire\.js/.test(f.url || f.path || f)) || /tripwire/.test(JSON.stringify(m)), "tripwire.js is in the offline manifest"); ok(/splash\/splash\.jpg/.test(JSON.stringify(m)), "splash artwork is in the offline manifest");
  ok(!errs.length, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave23 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
