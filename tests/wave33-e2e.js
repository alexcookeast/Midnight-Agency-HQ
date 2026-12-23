// Browser test for Wave 33: full-screen intruder warning (+ Settings toggle, queue, logging) and Sofia's 4:5 portrait.
// NODE_PATH=$(npm root -g) node tests/wave33-e2e.js   (port 8161)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ico": "image/x-icon" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8161);
let n = 0; const ok = (c, m) => { assert(c, m); n++; }; const shots = process.env.SHOTS || null; const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{2B50}]/u;
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak() {}, cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); window.SpeechSynthesisUtterance = function (t) { this.text = t; }; });
    const ev = (id, ms, event) => ({ key: id + "@" + new Date(ms).toISOString(), id, device: "D", event: event || "INTRUDER_ALERT", detail: "", armed: true, timestamp: new Date(ms).toISOString(), seenAt: ms });
    await page.addInitScript(([e1, e2]) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("seeded", "1"); localStorage.setItem("ma_tripwire_events", JSON.stringify([e1, e2])); } }, [ev(1, Date.now() - 4000), ev(2, Date.now() - 3000)]);
    await page.goto("http://localhost:8161/player-dashboard.html?wip=all&dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true }); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    await page.waitForSelector("#intruderSheet", { timeout: 6000 });
    const o = await page.evaluate(() => { const v = document.querySelector(".veil.intruder-veil"), vr = v.getBoundingClientRect(), s = document.getElementById("intruderSheet"), sr = s.getBoundingClientRect(), p = v.querySelector(".intr-pulse"), btns = [...s.querySelectorAll("button")].map(x => x.getBoundingClientRect().height);
      return { full: vr.width === innerWidth && vr.height === innerHeight, role: s.getAttribute("role"), modal: s.getAttribute("aria-modal"), pe: getComputedStyle(p).pointerEvents, anim: getComputedStyle(p).animationName, fit: sr.left >= 0 && sr.right <= innerWidth && sr.top >= 0 && sr.bottom <= innerHeight, btns, text: s.innerText, one: document.querySelectorAll("#intruderSheet").length, focus: document.activeElement && document.activeElement.id };
    });
    ok(o.full && o.role === "alertdialog" && o.modal === "true" && o.one === 1, tag + "full-screen warning, one alert dialog for both hits");
    ok(o.pe === "none", tag + "the decorative pulse ignores taps"); ok(reduce ? o.anim === "none" : o.anim !== "none", tag + "pulse " + (reduce ? "is static under reduced motion" : "animates"));
    ok(o.fit && o.btns.length === 2 && o.btns.every(h => h >= 44), tag + "fits the screen, buttons " + o.btns.map(Math.round));
    ok(/Motion in HQ/.test(o.text) && /2 times/.test(o.text) && !EMO.test(o.text) && !new RegExp(["AKf" + "ycb", "MIDNIGHT" + "HQ"].join("|")).test(o.text), tag + "plain words, hit count rolled up, no emoji or technical noise");
    ok(o.focus === "intruderOk", tag + "focus lands on Got it");
    ok(await page.evaluate(() => document.body.classList.contains("pins-paused") || !!document.querySelector("#layer .veil")), tag + "a sheet is up, so the clocks pause like any popup");
    if (shots) await page.screenshot({ path: shots + "/w33-intruder-" + vp.width + (reduce ? "r" : "") + ".png" });
    await page.click("#intruderOk"); ok(await page.locator("#intruderSheet").count() === 0, tag + "Got it closes it");
    // Comms has exactly one HQ email for the incident
    const mails = await page.evaluate(() => JSON.stringify(__desk.state()).match(/Motion in HQ/g) || []); ok(mails.length === 1, tag + "one 'Motion in HQ' email for the two hits (" + mails.length + ")");
    // reload: already warned, no second warning
    await page.reload(); await page.waitForSelector(".cm-country"); await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.waitForTimeout(2500); ok(await page.locator("#intruderSheet").count() === 0, tag + "a reload does not warn again");
    // queue: Settings open, new alert waits, then shows when it closes
    await page.evaluate(() => { document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); document.getElementById("settingsBtn").click(); });
    await page.waitForSelector("#settingsSheet"); await page.evaluate(([e]) => { const l = JSON.parse(localStorage.getItem("ma_tripwire_events") || "[]"); l.push(e); localStorage.setItem("ma_tripwire_events", JSON.stringify(l)); window.dispatchEvent(new Event("ma-tripwire")); }, [ev(3, Date.now() - 1000)]);
    await page.waitForTimeout(1800); ok(await page.locator("#intruderSheet").count() === 0 && await page.locator("#settingsSheet").count() === 1, tag + "another popup is open, so the warning waits its turn");
    ok(await page.locator("#setIntruder").count() === 1 && await page.getAttribute("#setIntruder", "aria-pressed") === "true", tag + "Settings has the warning toggle, on by default");
    await page.click("#setClose"); await page.waitForSelector("#intruderSheet", { timeout: 4000 }); ok(true, tag + "the queued warning shows once Settings closes"); await page.click("#intruderOk");
    // toggle off: logged, not shown
    await page.evaluate(() => document.getElementById("settingsBtn").click()); await page.waitForSelector("#setIntruder"); await page.click("#setIntruder"); ok(await page.getAttribute("#setIntruder", "aria-pressed") === "false", tag + "toggle switches off"); await page.click("#setClose");
    await page.evaluate(([e]) => { const l = JSON.parse(localStorage.getItem("ma_tripwire_events")); l.push(e); localStorage.setItem("ma_tripwire_events", JSON.stringify(l)); window.dispatchEvent(new Event("ma-tripwire")); }, [ev(4, Date.now() - 500)]);
    await page.waitForTimeout(1800); ok(await page.locator("#intruderSheet").count() === 0, tag + "with the warning off, nothing covers the screen");
    ok(await page.evaluate(() => { const l = JSON.parse(localStorage.getItem("ma_tripwire_events")), m = JSON.stringify(__desk.state()).match(/(\d+) times/g) || []; return l.length >= 4 && l.every(e => e.mailed) && m.length >= 1; }), tag + "...but the alert is still logged to Comms, rolled into the same incident");
    // stale alert (an hour old) never pops up
    await page.evaluate(([e]) => { const l = JSON.parse(localStorage.getItem("ma_tripwire_events")); l.push(e); localStorage.setItem("ma_tripwire_events", JSON.stringify(l)); localStorage.setItem("ma_intruder_warning", "on"); window.dispatchEvent(new Event("ma-tripwire")); }, [ev(5, Date.now() - 3600e3)]);
    await page.waitForTimeout(1800); ok(await page.locator("#intruderSheet").count() === 0, tag + "an hour-old alert is logged, not flashed at you");
    // Sofia: 4:5 rounded portrait
    await page.evaluate(() => { document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForTimeout(1500); await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    await page.waitForSelector("#sofiaWin .sofia-port", { timeout: 5000 }); await page.waitForTimeout(900);
    const sp = await page.evaluate(() => { const p = document.querySelector("#sofiaWin .sofia-port"), r = p.getBoundingClientRect(), cs = getComputedStyle(p.querySelector(".sofia-comm__viewport") || p), w = document.getElementById("sofiaWin").getBoundingClientRect(); return { ratio: r.width / r.height, radius: parseFloat(cs.borderTopLeftRadius), round: cs.borderTopLeftRadius !== "50%", fit: w.bottom <= innerHeight && w.left >= 0, h: r.height, win: w.height }; });
    ok(Math.abs(sp.ratio - 1) < 0.02, tag + "Sofia's portrait window is square (" + sp.ratio.toFixed(3) + ")"); ok(sp.radius >= 10 && sp.radius < sp.h / 2 && sp.round, tag + "rounded edges, not a circle (" + sp.radius + "px)");
    ok(sp.fit && sp.h >= 44, tag + "window fits at this size (" + Math.round(sp.win) + "px tall)");
    // pop-up entrance: runs when the window appears, never under reduced motion
    const pop = await page.evaluate(async () => { const w = document.getElementById("sofiaWin"); w.hidden = true; await new Promise(r => setTimeout(r, 50)); __desk.render(); await new Promise(r => setTimeout(r, 120)); const p = document.querySelector("#sofiaWin .sofia-port"); return { cls: w.classList.contains("sofia-pop"), anim: p ? getComputedStyle(p).animationName : "" }; });
    ok(reduce ? (!pop.cls && pop.anim === "none") : (pop.cls && pop.anim === "sofiaPop"), tag + (reduce ? "no entrance animation under reduced motion" : "portrait pops up when her window appears"));
    if (shots) await page.screenshot({ path: shots + "/w33-sofia-" + vp.width + (reduce ? "r" : "") + ".png" });
    await ctx.close();
  }
  // Rive lab harness: stand-in without a .riv file, state/flip/reduced-motion controls, nothing fetched from outside
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = "rive-lab " + vp.width + "x" + vp.height + ": "; const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block" }); const page = await ctx.newPage(); const outside = [];
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error") errs.push(tag + m.text()); }); page.on("request", r => { if (!/^(http:\/\/localhost:8161|blob:|data:)/.test(r.url())) outside.push(r.url()); });
    await page.goto("http://localhost:8161/lab/rive-lab.html"); await page.waitForSelector("#states button");
    ok(await page.locator("#states button").count() === 4 && /stand-in/.test(await page.textContent("#out")), tag + "four states, stand-in shown with no file");
    const c1 = await page.evaluate(() => { const c = document.getElementById("rig"), r = c.getBoundingClientRect(); return { ratio: r.width / r.height, drawn: Array.from(c.getContext("2d").getImageData(0, 0, c.width, c.height).data).some((v, i) => i % 4 === 3 && v > 0) }; });
    ok(Math.abs(c1.ratio - 0.8) < 0.02 && c1.drawn, tag + "4:5 canvas with the stand-in drawn");
    await page.click('#states button:has-text("walk")'); ok(/state walk/.test(await page.textContent("#out")), tag + "state buttons work");
    await page.click("#flip"); ok(/facing left/.test(await page.textContent("#out")), tag + "facing flips");
    await page.click("#still"); ok(/motion held/.test(await page.textContent("#out")), tag + "reduced motion holds the pose");
    for (const el of await page.locator("button, label.file").all()) ok((await el.boundingBox()).height >= 44, tag + "tap target");
    await page.waitForTimeout(300); ok(outside.length === 0, tag + "nothing requested from outside: " + outside.slice(0, 2)); await ctx.close();
  }
  ok(errs.length === 0, "no console errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave33-e2e.js: " + n + " checks passed"); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
