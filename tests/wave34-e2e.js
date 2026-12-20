// Browser test for Wave 34: basemap cleanup (no underlines, one pin per place, frosted-teal selected country, Natural Earth rivers by scalerank),
// land-anchored city art, and the zoomed-in landmark ID card.   NODE_PATH=$(npm root -g) node tests/wave34-e2e.js   (port 8164)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ico": "image/x-icon" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8164);
let n = 0; const ok = (c, m) => { assert(c, m); n++; }; const shots = process.env.SHOTS || null;
(async () => {
  const b = await chromium.launch(); const errs = [], bad = [], outside = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    page.on("response", r => { if (r.status() >= 400 && /localhost:8164/.test(r.url())) bad.push(r.status() + " " + r.url()); });
    page.on("request", r => { if (!/^(http:\/\/localhost:8164|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.goto("http://localhost:8164/player-dashboard.html?landmarks=1&dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true }); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); __desk.setStage("map"); __desk.render(); });
    await page.waitForFunction(() => window.IsoLive && IsoLive.ready() && LandmarkHints.ready(), null, { timeout: 9000 });
    // --- one pin per place
    const dd = await page.evaluate(() => { const ids = [...document.querySelectorAll("g.cm-city")].map(g => g.getAttribute("data-place")), set = new Set(ids); return { hasVatican: set.has("c-va-vatican-city"), hasRome: set.has("c-it-rome"), total: MapCities.rows().length, drawn: set.size }; });
    ok(!dd.hasVatican && dd.hasRome && dd.drawn < dd.total, tag + "coincident cities draw once (" + (dd.total - dd.drawn) + " twins hidden; Rome kept, Vatican City folded in)");
    // --- selected country: frosted teal wash, not purple
    await page.evaluate(() => __desk.map().selectCountry("FR"));
    const sc = await page.evaluate(() => { const c = document.querySelector(".cm-country.cm-sel"), w = document.querySelector(".cm-selwash"), cs = getComputedStyle(c); return { fill: cs.fill, stroke: cs.stroke, wash: !!w, paths: w ? w.querySelectorAll("path").length : 0, clip: w && w.getAttribute("clip-path"), pe: w && getComputedStyle(w).pointerEvents, wcol: w && getComputedStyle(w.querySelector("path")).stroke, one: document.querySelectorAll(".cm-selwash").length, clips: document.querySelectorAll(".cm-selclip").length }; });
    { const m = sc.fill.match(/\d+/g).map(Number); ok(m[2] > m[0] && m[2] - m[0] < 80 && m[1] > m[0] && !/90, 58, 120/.test(sc.fill), tag + "selected country is slate-blue (the land family, one step up), not purple (" + sc.fill + ")"); }
    ok(sc.stroke === "rgb(15, 23, 42)", tag + "ink border (" + sc.stroke + ")"); ok(sc.wash && sc.paths === 5 && /url\(#/.test(sc.clip) && sc.pe === "none" && sc.wcol === "rgb(45, 212, 191)", tag + "teal wash clipped inside the country, taps pass through");
    ok(sc.one >= 1 && sc.clips === sc.one, tag + "one wash per drawn copy (" + sc.one + ")");
    await page.evaluate(() => __desk.map().selectCountry("DE")); ok(await page.evaluate(() => document.querySelectorAll(".cm-selwash").length === document.querySelectorAll(".cm-country.cm-sel").length), tag + "selecting another country moves the wash, no leftovers");
    // --- rivers: Natural Earth ranks, gated by zoom
    const rv = await page.evaluate(async () => { const m = __desk.map(), svg = document.querySelector("svg.cm-svg, svg"); const q = c => document.querySelectorAll(".cm-river" + c).length;
      for (let i = 0; i < 9 && /cm-z1/.test([...document.querySelectorAll("svg")].find(s => s.querySelector(".cm-river")).getAttribute("class")); i++) { document.querySelector('[data-z="out"]').click(); await new Promise(x => setTimeout(x, 120)); }
      await new Promise(x => setTimeout(x, 500));
      const rk = { r1: q(".cm-river.cm-rk1"), r4: q(".cm-river.cm-rk4"), taper: q(".cm-t2") }; const op = (c) => { const e = document.querySelector(".cm-river" + c); return e ? +getComputedStyle(e.parentNode).opacity : -1; };   // Wave 38: the fade lives on each river's group
      const out = { rk, world: [op(".cm-rk1"), op(".cm-rk4")], wcls: [...document.querySelectorAll("svg")].find(s => s.querySelector(".cm-river")).getAttribute("class") + " w=" + Math.round(__desk.map().view().w), cap: getComputedStyle(document.querySelector(".cm-river")).strokeLinecap, join: getComputedStyle(document.querySelector(".cm-river")).strokeLinejoin, col: getComputedStyle(document.querySelector(".cm-river.cm-rk1")).stroke };
      const root = document.querySelector("svg.cm-z1, svg"); const sv = [...document.querySelectorAll("svg")].find(s => s.querySelector(".cm-river"));
      const set = async (r, cls) => { m.focusRegion(48.85, 2.35, r); await new Promise(x => setTimeout(x, 1500)); return { cls: sv.getAttribute("class") + " w=" + Math.round(m.view().w), a: op(".cm-rk1"), b: op(".cm-rk2"), c: op(".cm-rk3"), d: op(".cm-rk4") }; };
      out.far = await set(120); out.mid = await set(40); out.near = await set(12); out.w1 = +getComputedStyle(document.querySelector(".cm-river.cm-rk1.cm-t2")).strokeWidth.replace("px", ""); out.w0 = +getComputedStyle(document.querySelector(".cm-river.cm-rk1.cm-t0")).strokeWidth.replace("px", ""); return out; });
    ok(rv.rk.r1 >= 3 * 5 && rv.rk.r4 >= 3 * 50 && rv.rk.taper >= 3 * 5, tag + "rivers carry scalerank classes and the big ones taper (" + rv.rk.r1 + " great, " + rv.rk.r4 + " small)");
    ok(rv.world[0] === 0 && rv.world[1] === 0, tag + "world overview shows no rivers (calm) " + JSON.stringify(rv.world) + rv.wcls); ok(rv.cap === "round" && rv.join === "round" && rv.col === "rgb(45, 212, 191)", tag + "round caps and joins, slate-teal from the theme token");
    ok(rv.mid.a > 0 && rv.mid.d === 0 && rv.near.d > 0 && rv.near.c > 0, tag + "smaller rivers appear as you zoom in (" + rv.mid.cls + " / " + rv.near.cls + " mid " + [rv.mid.a, rv.mid.b, rv.mid.c, rv.mid.d].join("/") + ", near " + [rv.near.a, rv.near.b, rv.near.c, rv.near.d].join("/") + ")");
    ok(rv.w1 > rv.w0, tag + "stroke widens towards the mouth (" + rv.w0 + " -> " + rv.w1 + ")");
    // --- no label underlines, no ground lines
    await page.evaluate(async () => { __desk.map().focusRegion(48.85, 2.35, 20); await new Promise(r => setTimeout(r, 1300)); });
    const ul = await page.evaluate(() => { const t = [...document.querySelectorAll(".cm-clbl, .cm-pin text, .cm-city text, .cm-fx-city text")], bad = t.filter(e => getComputedStyle(e).textDecorationLine !== "none"); return { n: t.length, bad: bad.length, ground: document.querySelectorAll(".cm-iso-ground").length, lines: document.querySelectorAll(".cm-fx-city > g > g.cm-iso > path").length }; });
    ok(ul.n > 10 && ul.bad === 0, tag + "no map label is underlined (" + ul.n + " checked)"); ok(ul.ground === 0 && ul.lines === 0, tag + "no ground line under any city art");
    // --- art stays on land
    const land = await page.evaluate(() => { const G = MapGeo, out = []; document.querySelectorAll(".cm-fx-city > g > g.cm-iso, .cm-fx-city > g > use.cm-iso").forEach(g => { const b = g.getBoundingClientRect(); if (b.right < 0 || b.left > innerWidth || b.bottom < 0 || b.top > innerHeight || !b.width) return; const sv = g.ownerSVGElement, m = sv.getScreenCTM().inverse(); const pt = (x, y) => { const p = sv.createSVGPoint(); p.x = x; p.y = y; const q = p.matrixTransform(m), u = G.unproject(q.x, q.y); return G.isLand(u.lon, u.lat); };
        const pts = [[.5, .95], [.25, .8], [.75, .8], [.5, .6]].map(a => pt(b.left + b.width * a[0], b.top + b.height * a[1])); out.push(pts.filter(Boolean).length / pts.length); }); return out; });
    ok(land.length >= 1 && land.filter(v => v >= 0.5).length / land.length >= 0.8, tag + "city art stands on land (" + land.map(v => v.toFixed(2)).join(" ") + ")");
    // --- zoom-gated landmark ID card
    await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });          // selecting countries above opened the Factbook sheet: start clean
    await page.evaluate(async () => { __desk.map().selectPlace("c-gb-london"); document.getElementById("layer").innerHTML = ""; __desk.map().focusRegion(51.5, -0.1, 20); await new Promise(r => setTimeout(r, 1500)); document.getElementById("layer").innerHTML = ""; });     // the tablet draws art for the selected city; the desk draws it for all
    const tp = await page.evaluate(() => { const h = __desk.map().fx.hits(); const sv = [...document.querySelectorAll("svg")].find(s => s.querySelector(".cm-river")), m = sv.getScreenCTM(); const r = h.map(x => { const p = sv.createSVGPoint(); p.x = (x.x0 + x.x1) / 2; p.y = (x.y0 + x.y1) / 2; const c = p.matrixTransform(m); return { id: x.id, x: c.x, y: c.y }; }).filter(x => x.x > 60 && x.x < innerWidth - 60 && x.y > 90 && x.y < innerHeight - 90); return { n: h.length, r, w: __desk.map().fx.viewW(), tw: __desk.map().fx.landmarkTapWidth() }; });
    ok(tp.n >= 2 && tp.r.length >= 1 && tp.w <= tp.tw, tag + "landmarks are tappable at this zoom (" + tp.r.length + " in view, view " + Math.round(tp.w) + " <= " + tp.tw + ")");
    // pick a tap spot not covered by a pin or label
    const spot = await page.evaluate((r) => { for (const c of r) { const e = document.elementFromPoint(c.x, c.y); if (e && e instanceof SVGElement && !e.closest(".cm-city, .cm-pin, .cm-clbl")) return c; } return null; }, tp.r); ok(spot, tag + "found a landmark with open ground around it");
    if (process.env.DBG) console.log("DBG", JSON.stringify(spot), await page.evaluate(() => [__desk.popupBusy(), document.getElementById("layer").innerHTML.length, __desk.map().fx.viewW(), __desk.map().fx.hits().length, !!document.querySelector(".cm-card, #mapCard")]));
    await page.mouse.click(spot.x, spot.y); await page.waitForSelector("#lmCard", { timeout: 3000 });
    const card = await page.evaluate(() => { const c = document.getElementById("lmCard"), r = c.getBoundingClientRect(); return { text: c.innerText, role: c.getAttribute("role"), fit: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, btn: document.getElementById("lmOk").getBoundingClientRect().height, veil: !!document.querySelector("#layer .veil"), name: c.querySelector(".lm-name").textContent, type: c.querySelector(".lm-type").textContent, hook: !!c.querySelector(".lm-hook"), note: c.querySelector(".lm-note").textContent }; });
    ok(card.name.length > 2 && card.type.length > 3 && card.note.length > 5 && card.role === "dialog" && card.fit && card.btn >= 44, tag + "ID card: " + card.name + " / " + card.type);
    ok(!/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(card.text), tag + "no emoji on the card");
    const sus = await page.evaluate(() => { const st = __desk.state(); const names = []; JSON.stringify(st, (k, v) => { if (/^(suspect|culprit|thief)$/i.test(k) && v && typeof v === "object") { if (v.name) names.push(v.name); if (v.first) names.push(v.first + " " + (v.last || "")); } return v; }); return names; });
    const lc = card.text.toLowerCase(); ok(sus.every(nm => !lc.includes(String(nm).toLowerCase().trim())), tag + "the card names no suspect");
    ok(card.veil && await page.evaluate(() => document.querySelectorAll(".veil").length === 1), tag + "it takes the single popup slot, so the clocks pause");
    if (shots) await page.screenshot({ path: shots + "/w34-card-" + vp.width + (reduce ? "r" : "") + ".png" });
    await page.click("#lmOk"); ok(await page.locator("#lmCard").count() === 0, tag + "Got it closes it");
    // popup queue: with Settings open, a landmark tap opens nothing on top
    await page.evaluate(() => document.getElementById("settingsBtn").click()); await page.waitForSelector("#settingsSheet"); await page.evaluate(() => { document.querySelector("#settingsSheet").closest(".veil").style.pointerEvents = "none"; });
    await page.mouse.click(spot.x, spot.y); await page.waitForTimeout(300); ok(await page.locator("#lmCard").count() === 0, tag + "no landmark card over another popup"); await page.evaluate(() => closeLayerForTest && 0).catch(() => {}); await page.keyboard.press("Escape"); await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });
    // a pin always beats art, and zoomed out nothing opens
    const pinTap = await page.evaluate(() => { const c = document.querySelector("g.cm-city:not(.cm-off) .cm-hit"); if (!c) return null; const b = c.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    if (pinTap) { await page.mouse.click(pinTap.x, pinTap.y); await page.waitForTimeout(250); ok(await page.locator("#lmCard").count() === 0, tag + "tapping a city pin never opens a landmark card"); }
    await page.evaluate(async () => { __desk.map().focusRegion(48.85, 2.35, 120); await new Promise(r => setTimeout(r, 900)); });
    const far = await page.evaluate(() => ({ w: __desk.map().fx.viewW(), tw: __desk.map().fx.landmarkTapWidth() })); ok(far.w > far.tw, tag + "zoomed out is past the tap threshold (" + Math.round(far.w) + " > " + far.tw + ")");
    // fade follows reduced motion
    const fa = await page.evaluate(() => { const r = document.querySelector(".cm-fx-city"), i = document.querySelector(".cm-fx-city .cm-iso"); return { fade: r.getAttribute("data-fade"), anim: i ? getComputedStyle(i).animationName : "none" }; });
    if (reduce) ok(fa.anim === "none", tag + "no fade animation under reduced motion");
    await ctx.close();
  }
  ok(errs.length === 0, "no console errors: " + errs.slice(0, 3).join(" | ")); ok(bad.length === 0, "no 404s: " + bad.slice(0, 3).join(" | ")); ok(outside.length === 0, "no external requests: " + outside.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave34-e2e.js: " + n + " checks passed"); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
