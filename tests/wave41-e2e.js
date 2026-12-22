// Browser test for Wave 41: frosted dock backing with no hover shrink/grow, Sofia's portrait-first card (two-line footer, no dialogue), Settings > Subtitles.
// NODE_PATH=$(npm root -g) node tests/wave41-e2e.js   (port 8195)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8195);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const URL0 = "http://localhost:8195/player-dashboard.html";
(async () => {
  const b = await chromium.launch(); const errs = [], outside = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    page.on("request", r => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
    await page.addInitScript(() => { sessionStorage.setItem("midnight_agency_gate_v1", "dev"); });
    await page.goto(URL0 + "?speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true, stars: 1, solved: 1 }); document.getElementById("layer").innerHTML = ""; });
    await page.waitForSelector("#chiefOffer", { timeout: 9000 }); await page.click("#chiefOfferAnswer"); await page.waitForSelector(".rcard", { timeout: 9000 }); await page.waitForTimeout(300);

    // ---- dock: one frosted slate backing, fixed button size, no scaling on hover
    const rects = () => page.evaluate(() => [...document.querySelectorAll("#dock .btn")].map(x => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(v => Math.round(v * 10) / 10); }));
    const d0 = await page.evaluate(() => { const dock = document.getElementById("dock"), cs = getComputedStyle; return { fill: cs(dock, "::after").backgroundColor, blur: cs(dock, "::after").backdropFilter || cs(dock, "::after").webkitBackdropFilter, clip: cs(dock, "::after").clipPath }; });
    ok(d0.fill === "rgba(18, 25, 42, 0.88)" && /blur/.test(d0.blur) && /polygon/.test(d0.clip), tag + "the dock has one frosted slate backing: " + d0.fill);
    const before = await rects(); const bb = await page.evaluate(() => { const r = document.getElementById("dock").getBoundingClientRect(); return [r.left, r.width]; });
    const seen = [];
    for (const f of [0.15, 0.4, 0.65, 0.9]) {
      await page.mouse.move(bb[0] + bb[1] * f, 30); await page.waitForTimeout(350);
      seen.push(await page.evaluate(() => [...document.querySelectorAll("#dock .btn")].map(x => { const ic = x.firstElementChild, cs = getComputedStyle(ic), m = new DOMMatrix(cs.transform === "none" ? undefined : cs.transform), r = ic.getBoundingClientRect(); return { sx: Math.round(m.a * 1000) / 1000, sy: Math.round(m.d * 1000) / 1000, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, border: getComputedStyle(x).borderTopWidth, lift: Math.abs(m.f) }; })));
    }
    const after = await rects();
    ok(JSON.stringify(before) === JSON.stringify(after), tag + "buttons keep fixed positions and sizes while the pointer sweeps the dock");
    ok(seen.every(row => row.every(i => i.sx === 1 && i.sy === 1)) && seen[0].every((_, k) => new Set(seen.map(row => row[k].w + "x" + row[k].h)).size === 1), tag + "no icon shrinks or grows on hover (scale 1, each icon keeps one rendered size)");
    ok(seen.flat().every(i => i.border === "0px" && i.lift <= 2.01 && (!reduce || i.lift === 0)), tag + "no ring, at most a 2px lift" + (reduce ? " (none under reduced motion)" : ""));
    ok(before.every(r => r[2] >= 44 && r[3] >= 44), tag + "tap targets stay 44px or larger");
    await page.mouse.move(vp.width / 2, vp.height - 40); await page.waitForTimeout(600);
    // Wave 43: a tick on hover, a click on press, and a squash that survives the menu being redrawn
    await page.evaluate(() => { window.__snd = []; const real = CommsAudio.sfx; CommsAudio.sfx = k => { window.__snd.push(k); real(k); }; });
    await page.hover("#dock #settingsBtn"); await page.mouse.down(); await page.waitForTimeout(40);
    const anim = await page.evaluate(() => getComputedStyle(document.querySelector("#settingsBtn"), "::before").animationName);
    await page.mouse.up(); await page.waitForSelector("#setSubtitles");
    const snd = await page.evaluate(() => window.__snd);
    ok(snd.filter(k => k === "tick").length === 1 && snd.filter(k => k === "click").length === 1, tag + "one tick on hover and one click on press: " + snd);
    ok(reduce ? anim === "none" : anim === "dockPress", tag + "press animation (none under reduced motion): " + anim);
    await page.click("#setClose"); await page.mouse.move(vp.width / 2, vp.height - 40); await page.waitForTimeout(400);

    // ---- Sofia's card: portrait first, no dialogue at rest, two-line footer
    const c = await page.evaluate(() => { const card = document.querySelector("#sofiaWin .hqsofia"), cr = card.getBoundingClientRect(), p = card.querySelector(".sofia-port").getBoundingClientRect(), t = card.querySelector(".sofia-txt"), who = card.querySelector(".sofia-who"), loc = card.querySelector(".sofia-loc");
      return { who: who.textContent, loc: loc.textContent, lines: [...t.children].length, say: card.querySelectorAll(".sofia-say, .r-banter, .sofia-dots").length, upper: getComputedStyle(who).textTransform, portAbove: Math.abs(card.querySelector(".sofia-comm__viewport").getBoundingClientRect().bottom - t.getBoundingClientRect().top) <= 1, inCard: p.left >= cr.left && p.right <= cr.right && t.getBoundingClientRect().right <= cr.right + 1, cw: cr.width, ch: cr.height, pw: p.width, ph: p.height, ar: p.width / p.height, h: loc.getBoundingClientRect().height, wh: who.scrollWidth <= who.clientWidth + 1, text: card.innerText.replace(/\s+/g, " ").trim() }; });
    ok(c.who === "Sofia Reyes - Field Agent" && c.upper === "none", tag + "footer line 1 reads exactly: " + c.who);
    ok(c.loc.length > 1 && c.loc !== "undefined" && c.lines === 2, tag + "footer line 2 is her location: " + c.loc);
    ok(c.say === 0 && c.text.replace(/^Video offline\s*/i, "") === "Sofia Reyes - Field Agent " + c.loc, tag + "no dialogue on the card at rest: \"" + c.text + "\"");
    ok(c.portAbove && c.inCard && c.wh && Math.abs(c.ar - 1) < 0.02, tag + "the footer is joined under the square portrait window, inside the card, name not clipped");

    // ---- Subtitles: Settings toggle, off by default, transient, never moves the portrait frame
    ok(await page.evaluate(() => localStorage.getItem("ma_subtitles") !== "on"), tag + "subtitles are off by default");
    await page.evaluate(() => { window.speechSynthesis.speak = () => {}; });
    const frame = () => page.evaluate(() => { const r = document.querySelector("#sofiaWin .sofia-port").getBoundingClientRect(), k = document.querySelector("#sofiaWin .hqsofia").getBoundingClientRect(); return [r.left, r.top, r.width, r.height, k.left, k.top, k.width, k.height].map(v => Math.round(v * 10) / 10); });
    const f0 = await frame();
    await page.evaluate(() => VoicePlayer.say({ role: "sofia", agentId: "sofia", text: "I found a ferry ticket stub near the lake." })); await page.waitForTimeout(300);
    ok(await page.evaluate(() => { const s = document.getElementById("sofiaSub"); return !s || s.hidden; }), tag + "with Subtitles off nothing is shown while she speaks");
    await page.evaluate(() => VoicePlayer.cancel());
    await page.click("#dock #settingsBtn"); await page.waitForSelector("#setSubtitles");
    const lbl = await page.evaluate(() => document.querySelector("#setSubtitles").closest(".set-row").innerText.replace(/\s+/g, " "));
    ok(/Subtitles/i.test(lbl) && await page.getAttribute("#setSubtitles", "aria-pressed") === "false", tag + "Settings has a Subtitles toggle, off: " + lbl);
    await page.click("#setSubtitles"); ok(await page.getAttribute("#setSubtitles", "aria-pressed") === "true" && await page.evaluate(() => localStorage.getItem("ma_subtitles") === "on"), tag + "turning it on is remembered");
    await page.click("#setClose"); await page.waitForTimeout(300);
    ok(await page.evaluate(() => { const s = document.getElementById("sofiaSub"); return !s || s.hidden; }), tag + "no subtitle while she is silent");
    await page.evaluate(() => VoicePlayer.say({ role: "sofia", agentId: "sofia", text: "I found a ferry ticket stub near the lake." })); await page.waitForTimeout(350);
    const sb = await page.evaluate(() => { const s = document.getElementById("sofiaSub"), r = s.getBoundingClientRect(), k = document.querySelector("#sofiaWin .hqsofia").getBoundingClientRect(); return { vis: !s.hidden, t: s.textContent, pe: getComputedStyle(s).pointerEvents, anim: getComputedStyle(s).animationName, above: r.bottom <= k.top, onScreen: r.left >= 0 && r.right <= innerWidth && r.top >= 0, w: r.width }; });
    ok(sb.vis && sb.t === "I found a ferry ticket stub near the lake." && sb.pe === "none", tag + "the subtitle shows her words while she speaks and takes no taps");
    ok(sb.above && sb.onScreen, tag + "the subtitle sits above her card, on screen");
    ok(!reduce || sb.anim === "none", tag + "no subtitle animation under reduced motion");
    ok(JSON.stringify(await frame()) === JSON.stringify(f0), tag + "the portrait frame and card do not move or grow while subtitles show");
    await page.evaluate(() => VoicePlayer.cancel()); await page.waitForTimeout(250);
    ok(await page.evaluate(() => document.getElementById("sofiaSub").hidden), tag + "the subtitle goes away when she stops");
    await page.evaluate(() => VoicePlayer.say({ role: "chief", agentId: "chief", text: "Listen up, Agent." })); await page.waitForTimeout(250);
    ok(await page.evaluate(() => document.getElementById("sofiaSub").hidden), tag + "the Chief's lines never appear as Sofia's subtitles");
    await page.evaluate(() => VoicePlayer.cancel());

    // ---- Chief's toast stays clear of the card and of a visible subtitle
    await page.evaluate(() => VoicePlayer.say({ role: "sofia", agentId: "sofia", text: "I found a ferry ticket stub near the lake and a bakery receipt. The prices are in dollars." })); await page.waitForTimeout(300);
    const t = await page.evaluate(() => { const old = document.getElementById("toast"); if (old) old.remove(); const el = document.createElement("div"); el.className = "toast"; el.id = "toast"; el.textContent = "The Chief: Agent, a new case just landed on my desk. Eyes sharp, the trail is already warming up."; document.body.appendChild(el); const t = el.getBoundingClientRect(), c = document.querySelector("#sofiaWin .hqsofia").getBoundingClientRect(), s = document.getElementById("sofiaSub").getBoundingClientRect(); el.remove(); const hit = (a, z) => !(a.right <= z.left || a.left >= z.right || a.bottom <= z.top || a.top >= z.bottom); return { gap: t.left - c.right, tr: t.right, w: innerWidth, tb: t.bottom, h: innerHeight, subHit: hit(t, s), cardHit: hit(t, c) }; });
    ok(t.gap >= 8 && t.tr <= t.w - 8 && t.tb <= t.h && !t.cardHit && !t.subHit, tag + "the Chief's call does not overlap or clip against Sofia's card or subtitle (gap " + Math.round(t.gap) + "px)");
    await page.evaluate(() => VoicePlayer.cancel());
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "w41-" + vp.width + (reduce ? "-rm" : "") + ".png") });
    await ctx.close();
  }
  await b.close(); srv.close();
  ok(errs.length === 0, "no console or page errors: " + errs.slice(0, 3).join(" | ")); ok(outside.length === 0, "zero external runtime requests: " + outside.slice(0, 3).join(" "));
  console.log("wave41-e2e.js: " + n + " assertions passed");
})().catch(e => { console.error(e); process.exit(1); });
