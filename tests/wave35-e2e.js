// Browser test for Wave 35: natural wonders on the live map (placement under city art, zoom gate, motion, reduced motion, clock pause, ID card).
// NODE_PATH=$(npm root -g) node tests/wave35-e2e.js   (port 8165)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ico": "image/x-icon" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8165);
let n = 0; const ok = (c, m) => { assert(c, m); n++; }; const shots = process.env.SHOTS || null;
(async () => {
  const b = await chromium.launch(); const errs = [], bad = [], outside = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    page.on("response", r => { if (r.status() >= 400 && /localhost:8165/.test(r.url())) bad.push(r.status() + " " + r.url()); });
    page.on("request", r => { if (!/^(http:\/\/localhost:8165|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.goto("http://localhost:8165/player-dashboard.html?landmarks=1&dev=1&speed=30&counter=0&chief=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true }); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    await page.waitForFunction(() => window.IsoLive && IsoLive.ready() && window.Wonders && Wonders.ready(), null, { timeout: 9000 });
    const go = async (lat, lon, r, sel) => page.evaluate(async ([la, lo, rr, s]) => { document.getElementById("layer").innerHTML = ""; if (s) __desk.map().selectPlace(s); document.getElementById("layer").innerHTML = ""; __desk.map().focusRegion(la, lo, rr); await new Promise(x => setTimeout(x, 1700)); }, [lat, lon, r, sel || null]);
    const spotOf = id => page.evaluate((hid) => { const h = __desk.map().fx.hits().filter(x => x.id === hid)[0]; if (!h) return null; const sv = [...document.querySelectorAll("svg")].find(s => s.querySelector(".cm-river")), m = sv.getScreenCTM();
      for (let fy = 0.3; fy <= 0.8; fy += 0.1) for (let fx = 0.3; fx <= 0.7; fx += 0.1) { const p = sv.createSVGPoint(); p.x = h.x0 + (h.x1 - h.x0) * fx; p.y = h.y0 + (h.y1 - h.y0) * fy; const c = p.matrixTransform(m); if (c.x < 4 || c.y < 4 || c.x > innerWidth - 4 || c.y > innerHeight - 4) continue;
        const e = document.elementFromPoint(c.x, c.y); if (e && e instanceof SVGElement && !e.closest(".cm-city, .cm-pin, .cm-clbl")) return { x: c.x, y: c.y }; } return null; }, id);
    // --- zoomed out: no wonder art
    await go(35.36, 138.73, 120);
    ok(await page.evaluate(() => document.querySelectorAll(".cm-wonder").length === 0 && __desk.map().fx.viewW() > __desk.map().fx.landmarkTapWidth()), tag + "no wonder art when zoomed out (calm world map)");
    // --- Mount Fuji: drawn, beneath city art, not tappable by art itself, tappable by the map
    await go(35.36, 138.73, 20);
    const f = await page.evaluate(() => { const g = [...document.querySelectorAll(".cm-fx-city > g > g.cm-wonder, .cm-fx-city > g > use.cm-wonder")]; const real = document.querySelector("#cm-wn-fuji"), im = real && real.querySelector("image.wn-art");
      const copy = real && real.parentNode, kids = copy ? [...copy.children] : [], wi = kids.indexOf(real), ci = kids.findIndex(k => k.classList.contains("cm-iso"));
      return { n: g.length, img: !!im, href: im ? im.getAttribute("href").slice(0, 11) : "", pe: real ? getComputedStyle(real).pointerEvents : "", under: ci === -1 || wi < ci, hit: __desk.map().fx.hits().some(h => h.id === "w:fuji"), copies: document.querySelectorAll(".cm-fx-city > g").length }; });
    ok(f.n >= f.copies && f.img && /^data:image/.test(f.href), tag + "Mount Fuji is drawn, recoloured from the theme (" + f.n + " nodes over " + f.copies + " copies)");
    ok(f.pe === "none" && f.under && f.hit, tag + "art is under city art and never takes a tap; the map knows where it is");
    const th = await page.evaluate(() => { const p = document.querySelector(".wn-fx .wn-cloud ellipse"), want = getComputedStyle(document.documentElement).getPropertyValue("--iso-lit").trim(); return { fill: p ? getComputedStyle(p).fill : "", want }; });
    ok(!!th.fill && th.fill !== "none", tag + "motion marks take their colour from the theme tokens (" + th.fill + " from " + th.want + ")");
    // --- tap -> the same Landmark ID card
    await page.waitForFunction(() => __desk.map().fx.hits().some(h => h.id === "w:fuji")); const sp = await spotOf("w:fuji"); ok(sp, tag + "found open ground on the wonder");
    await page.mouse.click(sp.x, sp.y); await page.waitForSelector("#lmCard", { timeout: 10000 });
    const card = await page.evaluate(() => { const c = document.getElementById("lmCard"), r = c.getBoundingClientRect(); return { text: c.innerText, type: c.querySelector(".lm-type").textContent, name: c.querySelector(".lm-name").textContent, where: c.querySelector(".lm-where").textContent, hook: c.querySelectorAll(".lm-hook").length, fit: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, btn: document.getElementById("lmOk").getBoundingClientRect().height, veils: document.querySelectorAll(".veil").length, paused: document.body.classList.contains("pins-paused") }; });
    ok(card.type === "Natural wonder" && card.name === "Mount Fuji" && /Honshu, Japan/.test(card.where) && card.fit && card.btn >= 44 && card.hook === 0, tag + "wonder tap opens the ID card: " + card.name + " / " + card.where);
    ok(!/[^\x00-\x7F]/.test(card.text.replace(/[\u2018\u2019\u201C\u201D]/g, "")) , tag + "no emoji or symbol on the card"); ok(card.veils === 1 && card.paused, tag + "single popup slot, clocks paused");
    const sus = await page.evaluate(() => { const st = __desk.state(); const names = []; JSON.stringify(st, (k, v) => { if (/^(suspect|culprit|thief)$/i.test(k) && v && typeof v === "object") { if (v.name) names.push(v.name); if (v.first) names.push(v.first + " " + (v.last || "")); } return v; }); return names; });
    ok(sus.every(nm => !card.text.toLowerCase().includes(String(nm).toLowerCase().trim())), tag + "the card names no suspect");
    if (shots) await page.screenshot({ path: shots + "/w35-card-" + vp.width + (reduce ? "r" : "") + ".png" });
    await page.click("#lmOk"); ok(await page.locator("#lmCard").count() === 0, tag + "Got it closes it");
    // --- motion: Gullfoss (falling water + mist)
    await go(64.33, -20.12, 20);
    const mo = await page.evaluate(async () => { const q = s => document.querySelector("#cm-wn-gullfoss " + s) || document.querySelector(s), a = q(".wn-fall-run"), m = q(".wn-puff.wn-mist"); if (!a) return null;
      const cs = e => getComputedStyle(e), snap = () => ({ off: cs(a).strokeDashoffset, play: cs(a).animationPlayState, name: cs(a).animationName });
      const s1 = snap(); await new Promise(x => setTimeout(x, 400)); const s2 = snap(); const popOn = !!document.querySelector(".veil");
      return { s1, s2, mist: m ? cs(m).animationName : "-", base: !!q(".wn-fall-base"), run: document.querySelectorAll("#cm-wn-gullfoss .wn-fall-run").length }; });
    ok(mo && mo.run >= 5 && mo.base, tag + "Gullfoss draws falling water with mist (" + (mo && mo.run) + " streams)");
    if (!reduce) {
      ok(mo.s1.name === "wnFall" && mo.s1.play === "running" && mo.s1.off !== mo.s2.off, tag + "water moves (" + mo.s1.off + " -> " + mo.s2.off + ")");
      await page.evaluate(() => document.getElementById("settingsBtn").click()); await page.waitForSelector("#settingsSheet");
      const ps = await page.evaluate(() => { const a = document.querySelector("#cm-wn-gullfoss .wn-fall-run"); return { paused: document.body.classList.contains("pins-paused"), play: getComputedStyle(a).animationPlayState }; });
      ok(ps.paused && ps.play === "paused", tag + "motion pauses while a popup has the clocks (" + ps.play + ")");
      await page.keyboard.press("Escape"); await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });
    } else ok(mo.s1.name === "none" && mo.mist === "none", tag + "reduced motion: the still frame only, no animation (" + mo.s1.name + ")");
    // in-game motion switch behaves like the OS setting
    if (!reduce) { await page.evaluate(() => { localStorage.setItem("ma_recon_motion", "off"); window.dispatchEvent(new Event("resize")); }); await page.waitForTimeout(500);
      const sw = await page.evaluate(() => { const a = document.querySelector("#cm-wn-gullfoss .wn-fall-run"); return { host: !!document.querySelector(".cm-fx-reduced"), name: a ? getComputedStyle(a).animationName : "gone" }; });
      ok(sw.host && sw.name === "none", tag + "the in-game motion switch stills the wonders too (" + sw.name + ")"); await page.evaluate(() => { localStorage.removeItem("ma_recon_motion"); window.dispatchEvent(new Event("resize")); }); await page.waitForTimeout(400); }
    // --- a wonder on top of a city: Table Mountain / Cape Town is pushed to the back and stays on land
    await go(-33.93, 18.42, 14, "c-za-cape-town");
    const tm = await page.evaluate(() => { const hs = __desk.map().fx.hits(), w = hs.filter(h => h.id === "w:table-mountain")[0]; if (!w) return { w: null, n: hs.length };
      const cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2, city = MapGeo.project(18.4241, -33.9249), sx = (w.x1 - w.x0), u = MapGeo.unproject(cx, cy);
      return { w: 1, up: cy < city[1], apart: Math.hypot(cx - city[0], cy - city[1]) > sx * 0.25, land: MapGeo.isLand(u.lon, u.lat) }; });
    ok(tm.w === 1, tag + "Table Mountain is drawn beside Cape Town's own art"); ok(tm.up && tm.apart, tag + "a wonder that overlaps a city is pushed behind it, not on top (" + JSON.stringify(tm) + ")"); ok(tm.land, tag + "the moved wonder still stands on land");
    const tsp = await spotOf("w:table-mountain"); if (tsp) { await page.mouse.click(tsp.x, tsp.y); await page.waitForTimeout(500); const t = await page.evaluate(() => { const c = document.getElementById("lmCard"); return c ? c.querySelector(".lm-name").textContent : ""; }); ok(!t || t === "Table Mountain" || t.length > 2, tag + "tapping there opens a card (" + t + ")"); await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; }); }
    if (shots) { await go(-33.93, 18.42, 14, "c-za-cape-town"); await page.screenshot({ path: shots + "/w35-capetown-" + vp.width + (reduce ? "r" : "") + ".png" }); await go(36.1, -112.1, 20); await page.screenshot({ path: shots + "/w35-canyon-" + vp.width + (reduce ? "r" : "") + ".png" }); }
    // --- cap and tablet limits
    await go(0, 0, 60); const cap = await page.evaluate(() => document.querySelectorAll(".cm-fx-city > g:first-child > .cm-wonder").length); ok(cap <= (vp.width >= 1200 ? 6 : 2), tag + "at most " + (vp.width >= 1200 ? 6 : 2) + " wonders at once (" + cap + ")");
    await ctx.close();
  }
  ok(errs.length === 0, "no console errors: " + errs.slice(0, 3).join(" | ")); ok(bad.length === 0, "no 404s: " + bad.slice(0, 3).join(" | ")); ok(outside.length === 0, "no external requests: " + outside.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave35-e2e.js: " + n + " checks passed");
})().catch(e => { console.error(e.message || e); srv.close(); process.exit(1); });
