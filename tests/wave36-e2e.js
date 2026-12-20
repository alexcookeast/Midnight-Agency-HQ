// Browser test for Wave 36: fixed building positions across zoom, selected-country contrast, hover name + info panel (larger render, no clue hooks).
// NODE_PATH=$(npm root -g) node tests/wave36-e2e.js   (port 8167)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ico": "image/x-icon" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8167);
let n = 0; const ok = (c, m) => { assert(c, m); n++; }; const shots = process.env.SHOTS || null;
const lum = c => { const m = c.match(/[\d.]+/g).map(Number), f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
(async () => {
  const b = await chromium.launch(); const errs = [], bad = [], outside = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    page.on("response", r => { if (r.status() >= 400 && /localhost:8167/.test(r.url())) bad.push(r.status() + " " + r.url()); });
    page.on("request", r => { if (!/^(http:\/\/localhost:8167|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.goto("http://localhost:8167/player-dashboard.html?landmarks=1&dev=1&speed=30&counter=0&chief=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true }); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    await page.waitForFunction(() => window.IsoLive && IsoLive.ready() && window.Wonders && Wonders.ready(), null, { timeout: 9000 });
    const go = async (lat, lon, span, sel) => page.evaluate(async ([la, lo, sp, s]) => { document.getElementById("layer").innerHTML = ""; if (s) __desk.map().selectPlace(s); document.getElementById("layer").innerHTML = ""; __desk.map().focusRegion(la, lo, sp); await new Promise(x => setTimeout(x, 1600)); }, [lat, lon, span, sel || null]);
    // ---------- 1. fixed building positions across zoom steps
    const grab = gid => page.evaluate(g => { const el = document.querySelector(".cm-fx-city > g:first-child > #" + g); if (!el) return null; const t = el.getAttribute("transform").match(/translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)/);
      return { tx: +t[1], ty: +t[2], sc: +t[3], polys: [...el.querySelectorAll("polygon")].map(p => p.getAttribute("points")), imgs: [...el.querySelectorAll("image")].map(i => [i.getAttribute("x"), i.getAttribute("y"), i.getAttribute("width"), i.getAttribute("height")].join("|")), steps: window.IsoLive ? IsoLive.zoomStep(__desk.map().view().w) : 0 }; }, gid);
    for (const [city, id, lat, lon] of [["London", "london", 51.5, -0.1], ["New York", "new-york", 40.7, -74]]) {
      const seen = []; for (const span of [60, 40, 20, 10]) { await go(lat, lon, span, id); const g = await grab("cm-iso-" + id); if (g) seen.push(g); }
      ok(seen.length >= 3, tag + city + ": its art is drawn at " + seen.length + " zoom steps (" + seen.map(s => s.steps).join(",") + ")");
      let grew = false; for (let i = 1; i < seen.length; i++) { const p = seen[i - 1], q = seen[i], set = new Set(q.polys), im = new Set(q.imgs);
        ok(p.polys.every(x => set.has(x)) && p.imgs.every(x => im.has(x)), tag + city + ": step " + p.steps + " -> " + q.steps + ": every building keeps its exact slot");
        ok(Math.abs(p.tx - q.tx) < 1e-6 && Math.abs(p.ty - q.ty) < 1e-6, tag + city + ": the city's anchor does not move between zoom steps (" + p.tx.toFixed(3) + "," + p.ty.toFixed(3) + ")");
        if (q.polys.length > p.polys.length || q.imgs.length > p.imgs.length) grew = true; }
      ok(grew, tag + city + ": more infill appears as you zoom in");
    }
    // zooming back out never reshuffles either
    await go(51.5, -0.1, 40, "london"); const a1 = await grab("cm-iso-london"); await go(51.5, -0.1, 10, "london"); await go(51.5, -0.1, 40, "london"); const a2 = await grab("cm-iso-london");
    ok(a1 && a2 && JSON.stringify(a1.polys) === JSON.stringify(a2.polys) && a1.tx === a2.tx && a1.ty === a2.ty, tag + "zoom in and back out gives the identical drawing");
    // fade: slots that just unlocked carry the fade class; the ones already there do not
    await go(51.5, -0.1, 60, "london"); await page.evaluate(async () => { __desk.map().focusRegion(51.5, -0.1, 20); });
    const fade = await page.evaluate(() => { const el = document.querySelector(".cm-fx-city > g:first-child > #cm-iso-london"); return el ? { fresh: el.querySelectorAll("polygon.iso-new").length, all: el.querySelectorAll("polygon").length } : null; });
    ok(fade && fade.fresh >= 0 && fade.fresh < fade.all, tag + "only newly unlocked slots are marked to fade (" + (fade && fade.fresh) + " of " + (fade && fade.all) + ")");
    // wonders keep their spot too
    const spotAt = async span => { await go(-33.93, 18.42, span, "c-za-cape-town"); return page.evaluate(() => { const g = document.querySelector(".cm-fx-city > g:first-child > #cm-wn-table-mountain"); const t = g && g.getAttribute("transform").match(/translate\(([-\d.]+) ([-\d.]+)\)/); return t ? [+t[1], +t[2]] : null; }); };
    const w1 = await spotAt(30), w2 = await spotAt(12); ok(w1 && w2 && Math.abs(w1[0] - w2[0]) < 1e-6 && Math.abs(w1[1] - w2[1]) < 1e-6, tag + "a wonder keeps its place across zoom (" + JSON.stringify(w1) + ")");
    // ---------- 2. selected country reads as land against the water
    await go(36, 138, 120); await page.evaluate(() => { __desk.map().selectCountry("JP"); }); await page.waitForTimeout(600);
    const sel = await page.evaluate(() => { const q = s => document.querySelector(s), sc = q(".cm-country.cm-sel"), oc = [...document.querySelectorAll(".cm-country:not(.cm-sel)")][5], tones = [0, 1, 2, 3].map(t => getComputedStyle(document.querySelector(".cm-country[data-tone=\"" + t + "\"]:not(.cm-sel)")).fill), cs = getComputedStyle, sea = cs(q(".mapwrap")).backgroundColor, ws = [...document.querySelector(".cm-selwash").querySelectorAll("path")];
      return sc ? { fill: cs(sc).fill, other: cs(oc).fill, tones, sea, stroke: cs(sc).stroke, ink: cs(document.documentElement).getPropertyValue("--iso-ink").trim(), op: ws.map(p => +cs(p).strokeOpacity), pe: cs(q(".cm-selwash")).pointerEvents, teal: cs(ws[4]).stroke } : null; });
    // Bubbly map: other land is now four tones (two parchment, two slate), so the selected fill must stand apart from every one of them and sit well above the water
    ok(sel && sel.tones.length === 4 && sel.tones.every(t => t !== sel.fill) && lum(sel.fill) > lum(sel.sea) * 2 && sel.tones.every(t => lum(t) > lum(sel.sea)), tag + "selected land differs from all four land tones, and all land is clearly above the water (" + sel.fill + " vs " + sel.tones.join(" / ") + " on " + sel.sea + ")");
    ok((lum(sel.fill) + 0.05) / (lum(sel.sea) + 0.05) >= 1.8, tag + "selected land against the sea has a contrast ratio of " + ((lum(sel.fill) + 0.05) / (lum(sel.sea) + 0.05)).toFixed(2));
    ok(sel.op.length === 5 && sel.op[4] >= 0.5 && sel.op.slice(1).every((v, i) => v > sel.op[i]) && sel.op.reduce((a, v) => a + v, 0) >= 0.9, tag + "the inward teal edge is stronger and fades inward (" + sel.op.join(", ") + ")"); ok(sel.pe === "none", tag + "the wash never takes a tap");
    if (shots) await page.screenshot({ path: shots + "/w36-selected-" + vp.width + (reduce ? "r" : "") + ".png" });
    await page.evaluate(() => { __desk.map().selectCountry && __desk.map().selectCountry(null); });
    // ---------- 3. hover shows the name only; a tap opens the info panel
    const spotOf = id => page.evaluate((hid) => { const h = __desk.map().fx.hits().filter(x => x.id === hid)[0]; if (!h) return null; const sv = [...document.querySelectorAll("svg")].find(s => s.querySelector(".cm-river")), m = sv.getScreenCTM();
      for (let fy = 0.3; fy <= 0.8; fy += 0.1) for (let fx = 0.3; fx <= 0.7; fx += 0.1) { const p = sv.createSVGPoint(); p.x = h.x0 + (h.x1 - h.x0) * fx; p.y = h.y0 + (h.y1 - h.y0) * fy; const c = p.matrixTransform(m); if (c.x < 4 || c.y < 4 || c.x > innerWidth - 4 || c.y > innerHeight - 4) continue;
        const e = document.elementFromPoint(c.x, c.y); if (e && e instanceof SVGElement && !e.closest(".cm-city, .cm-pin, .cm-clbl")) return { x: c.x, y: c.y, w: (h.x1 - h.x0) * m.a }; } return null; }, id);
    await go(35.36, 138.73, 20);
    const fs = await spotOf("w:fuji"); ok(fs, tag + "open ground on Mount Fuji");
    await page.mouse.move(5, 300); await page.mouse.move(fs.x, fs.y); await page.waitForTimeout(250);
    let tip = await page.evaluate(() => { const t = document.querySelector(".lm-tip"); return t && !t.hidden ? { text: t.textContent, pe: getComputedStyle(t).pointerEvents, r: t.getBoundingClientRect().toJSON() } : null; });
    ok(tip && tip.text === "Mount Fuji" && tip.pe === "none", tag + "hover shows just the name: \"" + (tip && tip.text) + "\""); ok(tip.r.left >= 0 && tip.r.right <= vp.width, tag + "the label stays on screen");
    await page.mouse.move(vp.width - 120, 160); await page.waitForTimeout(200); ok(await page.evaluate(() => { const t = document.querySelector(".lm-tip"); return !t || t.hidden; }), tag + "moving off the landmark hides the label");
    await go(35.36, 138.73, 100); await page.mouse.move(fs.x - 40, fs.y); await page.mouse.move(fs.x, fs.y); await page.waitForTimeout(200);
    ok(await page.evaluate(() => { const t = document.querySelector(".lm-tip"); return !t || t.hidden; }), tag + "no hover label when zoomed out");
    // a landmark inside a city: name only too
    await go(51.5, -0.1, 12, "london");
    const lid = await page.evaluate(() => { const h = __desk.map().fx.hits().filter(x => x.id.indexOf("w:") !== 0); return h.length ? h.map(x => x.id) : []; });
    let lmSpot = null, lmId = null; for (const id of lid) { const sp = await spotOf(id); if (sp) { lmSpot = sp; lmId = id; break; } }
    ok(lmSpot, tag + "found a city landmark to hover (" + lmId + ")");
    await page.mouse.move(5, 300); await page.mouse.move(lmSpot.x, lmSpot.y); await page.waitForTimeout(250);
    const lt = await page.evaluate(id => { const t = document.querySelector(".lm-tip"), d = LandmarkHints.describe(id); return { shown: !!t && !t.hidden, text: t && t.textContent, name: d && d.name }; }, lmId);
    ok(lt.shown && lt.text === lt.name, tag + "a city landmark hover shows its name: " + lt.text);
    // click -> panel with a larger render, no clue hook
    await page.mouse.click(lmSpot.x, lmSpot.y); await page.waitForSelector("#lmCard", { timeout: 3000 });
    await page.waitForSelector("#lmCard .lm-render img.lm-view, #lmCard .lm-render svg", { timeout: 4000 });
    const pn = await page.evaluate(() => { const c = document.getElementById("lmCard"), r = c.getBoundingClientRect(), rd = c.querySelector(".lm-render img.lm-view, .lm-render svg"), im = rd && (rd.tagName === "IMG" ? rd : rd.querySelector("image")), rr = rd && rd.getBoundingClientRect();
      return { text: c.innerText, hooks: c.querySelectorAll(".lm-hook").length, fit: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, btn: document.getElementById("lmOk").getBoundingClientRect().height, img: im ? (im.getAttribute("href") || im.getAttribute("src") || "").slice(0, 10) : "", rw: rr ? rr.width : 0, rh: rr ? rr.height : 0,
        veils: document.querySelectorAll(".veil").length, paused: document.body.classList.contains("pins-paused"), type: c.querySelector(".lm-type").textContent, where: c.querySelector(".lm-where").textContent, name: c.querySelector(".lm-name").textContent }; });
    ok(/^data:image/.test(pn.img) && pn.rw >= 200 && pn.rh >= 100, tag + "the panel shows a larger render (" + Math.round(pn.rw) + "x" + Math.round(pn.rh) + " px)");
    ok(!/well away|museum, library or civic|large city/i.test(pn.text) && pn.type.length > 2, tag + "Wave 38: a concrete type and no filler copy (" + pn.type + ")");
    ok(pn.hooks === 0 && !/clue|look for|factbook/i.test(pn.text), tag + "no clue hook in the info panel"); ok(pn.fit && pn.btn >= 44 && pn.veils === 1 && pn.paused, tag + "fits the screen, 44px+ button, one popup, clocks paused");
    ok(pn.type.length > 3 && pn.where.length > 3 && pn.text.length > 80, tag + "facts present: " + pn.name + " / " + pn.type + " / " + pn.where);
    ok(!(await page.evaluate(() => { const t = document.querySelector(".lm-tip"); return !!t && !t.hidden; })), tag + "no hover label while the panel is open");
    const sus = await page.evaluate(() => { const st = __desk.state(), names = []; JSON.stringify(st, (k, v) => { if (/^(suspect|culprit|thief)$/i.test(k) && v && typeof v === "object") { if (v.name) names.push(v.name); } return v; }); return names; });
    ok(sus.every(nm => !pn.text.toLowerCase().includes(String(nm).toLowerCase().trim())), tag + "the panel names no suspect");
    if (shots) await page.screenshot({ path: shots + "/w36-panel-" + vp.width + (reduce ? "r" : "") + ".png" });
    await page.click("#lmOk");
    // wonder panel: larger render, motion unless reduced, even though the panel pauses the clocks
    await go(64.33, -20.12, 20); const gs = await spotOf("w:gullfoss"); ok(gs, tag + "open ground on Gullfoss");
    const mapW = gs.w; await page.mouse.click(gs.x, gs.y); await page.waitForSelector("#lmCard", { timeout: 3000 });
    const wp = await page.evaluate(() => { const c = document.getElementById("lmCard"), rd = c.querySelector(".lm-render svg"), a = c.querySelector(".lm-render .wn-fall-run"); const rr = rd.getBoundingClientRect(); return { rw: rr.width, name: c.querySelector(".lm-name").textContent, hooks: c.querySelectorAll(".lm-hook").length, anim: a ? getComputedStyle(a).animationName : "-", play: a ? getComputedStyle(a).animationPlayState : "-", still: c.querySelector(".lm-render").classList.contains("still"), text: c.innerText }; });
    ok(wp.name === "Gullfoss" && wp.hooks === 0 && !/look for/i.test(wp.text), tag + "wonder panel: " + wp.name + ", no clue hook"); ok(wp.rw > mapW * 1.8, tag + "the render is clearly larger than the art on the map (" + Math.round(wp.rw) + " px vs " + Math.round(mapW) + " px)");
    if (reduce) ok(wp.anim === "none" && wp.still, tag + "reduced motion: the panel render is a still frame"); else ok(wp.anim === "wnFall" && wp.play === "running", tag + "the panel render keeps its gentle motion (" + wp.anim + ", " + wp.play + ")");
    if (shots) await page.screenshot({ path: shots + "/w36-wonder-" + vp.width + (reduce ? "r" : "") + ".png" });
    await page.click("#lmOk"); await ctx.close();
  }
  ok(errs.length === 0, "no console errors: " + errs.slice(0, 3).join(" | ")); ok(bad.length === 0, "no 404s: " + bad.slice(0, 3).join(" | ")); ok(outside.length === 0, "no external requests: " + outside.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave36-e2e.js: " + n + " checks passed");
})().catch(e => { console.error(e.message || e); srv.close(); process.exit(1); });
