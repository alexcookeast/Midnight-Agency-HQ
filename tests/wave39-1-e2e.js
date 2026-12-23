// Browser test for Wave 39.1: smoothed lakes and rivers, the chamfered top bezel dock, Sofia's chamfered card (status dot, waveform), the Chief's lines clear of her.
// NODE_PATH=$(npm root -g) node tests/wave39-1-e2e.js   (port 8190)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8190);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const URL0 = "http://localhost:8190/player-dashboard.html?wip=all";
(async () => {
  const b = await chromium.launch(); const errs = [], outside = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    // the optional weather tick and fonts are the known online extras; they fail silently offline
    page.on("request", r => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
    await page.addInitScript(() => { sessionStorage.setItem("midnight_agency_gate_v1", "dev"); });
    await page.goto(URL0 + "&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true, stars: 1, solved: 1 }); document.getElementById("layer").innerHTML = ""; });
    await page.waitForSelector("#chiefOffer", { timeout: 9000 }); await page.click("#chiefOfferAnswer"); await page.waitForSelector(".rcard", { timeout: 9000 });
    await page.waitForTimeout(300);                                       // the Chief's line arrives as a toast now: that is the overlap check below
    // ---- water: smoothed, round-capped, on the map
    const w = await page.evaluate(() => { const q = s => document.querySelectorAll(s), cs = getComputedStyle; const lake = q(".cm-lake")[0], river = q(".cm-river")[0], ch = q(".cm-chshore")[0];
      return { lakes: q(".cm-lake").length, rivers: q(".cm-river").length, ch: q(".cm-chshore").length, lakeQ: lake && /Q/.test(lake.getAttribute("d")), riverQ: [...q(".cm-river")].some(r => /Q/.test(r.getAttribute("d"))), riverCap: river && cs(river).strokeLinecap, riverJoin: river && cs(river).strokeLinejoin, chCap: ch && cs(ch).strokeLinecap }; });
    ok(w.lakes >= 100 && w.lakeQ, tag + "the lakes are drawn with rounded corners (" + w.lakes + ")");
    ok(w.rivers >= 1000 && w.riverQ && w.riverCap === "round" && w.riverJoin === "round", tag + "rivers are smoothed with round caps and joins (" + w.rivers + ")");
    ok(w.ch >= 5 && w.chCap === "round", tag + "the St. Lawrence and Great Lakes channels keep round caps (" + w.ch + ")");
    // ---- dock: chamfered bezel flush with the top, six icons evenly spaced, one crimson dot, no rings
    const d = await page.evaluate(() => { const dock = document.getElementById("dock"), r = dock.getBoundingClientRect(), bs = [...dock.querySelectorAll(".btn")].map(x => x.getBoundingClientRect()), cs = getComputedStyle, gaps = bs.slice(1).map((x, i) => Math.round(x.left - bs[i].left));
      const nd = [...dock.querySelectorAll(".ndot")]; return { top: r.top, mid: r.left + r.width / 2, w: innerWidth, n: bs.length, gaps, h: r.height, wid: r.width, rimBg: cs(dock, "::before").backgroundColor, fillBg: cs(dock, "::after").backgroundColor, clip: cs(dock, "::after").clipPath, dots: nd.length, dotBg: nd[0] && cs(nd[0]).backgroundColor, tray: cs(dock).backgroundColor, btnMin: Math.min.apply(null, bs.map(x => Math.min(x.width, x.height))) }; });
    ok(d.top === 0 && Math.abs(d.mid - d.w / 2) < 1.5 && d.h <= 64 && d.wid < d.w * 0.6, tag + "the bezel is centred and flush with the top edge: " + JSON.stringify([d.top, d.h, d.wid]));
    ok(/polygon/.test(d.clip) && d.fillBg === "rgba(18, 25, 42, 0.88)" && d.rimBg === "rgb(45, 212, 191)", tag + "chamfered slate fill with a teal rim");
    ok(d.n === 6 && new Set(d.gaps).size === 1 && d.btnMin >= 44, tag + "six icons, evenly spaced (" + d.gaps + "), tap targets " + d.btnMin + "px");
    ok(d.dots === 1 && d.dotBg === "rgb(239, 68, 68)", tag + "one crimson unread dot");
    // ---- Sofia's card (Wave 42): square portrait window, status dot inside it top right, waveform inside it bottom right, quiet but visible at rest
    const s = await page.evaluate(() => { const win = document.getElementById("sofiaWin"), card = win.querySelector(".hqsofia"), cr = card.getBoundingClientRect(), vp = card.querySelector(".sofia-comm__viewport").getBoundingClientRect(), dot = card.querySelector(".sofia-live").getBoundingClientRect(), wave = card.querySelector(".sofia-wave"), wr = wave.getBoundingClientRect(), port = card.querySelector(".sofia-port").getBoundingClientRect(), cs = getComputedStyle;
      return { dotTop: dot.top - vp.top, dotRight: vp.right - dot.right, waveIn: wr.bottom <= vp.bottom + 1 && wr.right <= vp.right + 1 && wr.left >= vp.left, bars: wave.children.length, waveOp: Number(cs(wave).opacity), ratio: port.width / port.height, tags: card.querySelectorAll(".r-comms").length, left: cr.left, bottom: innerHeight - cr.bottom }; });
    ok(s.dotTop >= 0 && s.dotTop < 24 && s.dotRight >= 0 && s.dotRight < 24, tag + "the status dot sits in the top-right corner of her window: " + s.dotTop + " / " + s.dotRight);
    ok(s.bars >= 6 && s.waveIn && s.waveOp < 0.7, tag + "the waveform sits inside her window, bottom right, and stays quiet while she is not talking");
    ok(s.tags === 0 && Math.abs(s.ratio - 1) < 0.03, tag + "no amber tag on the card; the portrait window is square");
    ok(s.left < 40 && s.bottom < 40, tag + "bottom-left corner");
    await page.evaluate(() => document.getElementById("sofiaWin").classList.add("sofia-speaking")); await page.waitForTimeout(250);
    const sp = await page.evaluate(() => { const bars = [...document.querySelectorAll("#sofiaWin .sofia-wave i")], cs = getComputedStyle; return { op: cs(document.querySelector("#sofiaWin .sofia-wave")).opacity, anim: bars.map(x => cs(x).animationName), tf: bars.map(x => cs(x).transform) }; });
    ok(Number(sp.op) > 0.8, tag + "the waveform brightens while she speaks: " + JSON.stringify(sp));
    if (reduce) ok(sp.anim.every(a => a === "none") && new Set(sp.tf).size > 1, tag + "reduced motion: static bars, no animation (" + sp.anim[0] + ")");
    else ok(sp.anim.every(a => a === "sofiaWave"), tag + "live waveform animates");
    await page.evaluate(() => document.getElementById("sofiaWin").classList.remove("sofia-speaking"));
    // ---- the hook behind it: VoicePlayer reports speaking
    const hook = await page.evaluate(() => { let seen = []; window.VoicePlayer.onSpeaking(v => seen.push(v)); window.VoicePlayer.say({ role: "sofia", agentId: "sofia", text: "Testing one two." }); const on = window.VoicePlayer.speaking(); window.VoicePlayer.cancel(); return { on, off: window.VoicePlayer.speaking(), seen }; });
    ok(hook.off === false && (hook.on === false || hook.seen.indexOf(true) >= 0), tag + "VoicePlayer.cancel() always ends the speaking state (" + JSON.stringify(hook) + ")");
    // ---- the Chief's line (toast) never lands on Sofia's card
    await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; window.__deskToast && 0; });
    const t = await page.evaluate(() => { const old = document.getElementById("toast"); if (old) old.remove(); const el = document.createElement("div"); el.className = "toast"; el.id = "toast"; el.textContent = "The Chief: Agent, a new case just landed on my desk. Eyes sharp, the trail is already warming up."; document.body.appendChild(el); const t = el.getBoundingClientRect(), c = document.querySelector("#sofiaWin .hqsofia").getBoundingClientRect(); el.remove(); return { gap: t.left - c.right, tr: t.right, w: innerWidth, left: t.left, cr: c.right }; });
    ok(t.gap >= 8 && t.tr <= t.w - 8, tag + "the Chief's toast is clear of Sofia's card (" + Math.round(t.gap) + "px) and on screen");
    await page.screenshot({ path: process.env.SHOTS ? path.join(process.env.SHOTS, "w391-" + vp.width + (reduce ? "-rm" : "") + ".png") : "/dev/null" }).catch(() => {});
    await ctx.close();
  }
  await b.close(); srv.close();
  ok(errs.length === 0, "no console or page errors: " + errs.slice(0, 3).join(" | ")); ok(outside.length === 0, "zero external runtime requests: " + outside.slice(0, 3).join(" "));
  console.log("wave39-1-e2e.js: " + n + " assertions passed");
})().catch(e => { console.error(e); process.exit(1); });
