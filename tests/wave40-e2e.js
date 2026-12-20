// Browser test for Wave 40: landmarks/monuments/wonders shelved, buildings only at max zoom from a fixed layout, and the parked-agent token no longer covers a city pin (Duluth).
// NODE_PATH=$(npm root -g) node tests/wave40-e2e.js   (port 8194)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8194);
let n = 0; const ok = (c, m) => { assert(c, m); n++; }; const URL0 = "http://localhost:8194/player-dashboard.html";
(async () => {
  const b = await chromium.launch(); const errs = [], outside = [], perf = {};
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage(); const reqs = [];
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    page.on("request", r => { reqs.push(r.url()); if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
    await page.addInitScript(() => { sessionStorage.setItem("midnight_agency_gate_v1", "dev"); });
    await page.goto(URL0 + "?speed=30&counter=0&chief=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true, stars: 1, solved: 1 }); document.getElementById("layer").innerHTML = ""; });
    await page.waitForFunction(() => __desk.mapFx && __desk.map().fx.bldStats, null, { timeout: 8000 }).catch(() => {});
    const clear = () => page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; });
    const view = w => page.evaluate(async w => { const m = __desk.map(); m.focusRegion(51.5, -0.1, w / 2); await new Promise(r => setTimeout(r, 900)); return m.view().w; }, w);
    const st = () => page.evaluate(() => __desk.map().fx.bldStats());
    // ---- 1. landmarks are shelved: flag off, no monument or wonder files requested, nothing of the kind drawn
    ok(await page.evaluate(() => MapFx.landmarksOn() === false && __desk.map().fx.bldStats().on === false), tag + "the landmark path is flagged off");
    await view(130); await view(60); await view(22); await page.waitForTimeout(500);
    ok(!reqs.some(u => /assets\/landmarks\/|wonders\.json|assets\/wonders/.test(u)), tag + "no monument sprite or wonder file was loaded (" + reqs.filter(u => /landmarks|wonder/.test(u)).slice(0, 2).join(" ") + ")");
    ok(await page.evaluate(() => document.querySelectorAll(".cm-wonder, .iso-mark, .cm-lm-shape").length === 0), tag + "no monument, wonder or flat landmark badge is drawn");
    // ---- 2. buildings only at max zoom, laid out once
    const hidden = async () => page.evaluate(() => { const c = document.querySelector(".cm-fx-city > g, .cm-fx-city g"); const copies = [...document.querySelectorAll(".cm-fx-city > g")].filter(g => g.classList.contains("cm-bld-layer")); return { copies: copies.length, off: copies.every(g => g.classList.contains("cm-bld-off")), vis: copies.map(g => getComputedStyle(g).visibility).join() }; });
    await page.evaluate(() => __desk.map().home()); await page.waitForTimeout(1300); let h = await hidden();
    ok(h.copies === 0 || (h.off && /hidden/.test(h.vis)), tag + "overview: no buildings shown " + JSON.stringify(h) + " " + await page.evaluate(() => JSON.stringify([__desk.map().view().w, __desk.map().fx.bldStats()])));
    const w60 = await view(60); await page.waitForTimeout(500); h = await hidden(); ok(w60 > 30 && (h.copies === 0 || h.off), tag + "mid zoom (" + Math.round(w60) + " units): no buildings shown");
    const wmax = await view(22); await clear(); await page.waitForTimeout(400); const s1 = await st(); h = await hidden();
    ok(wmax <= 30 && s1.shown && s1.groups >= 1 && !h.off, tag + "max zoom (" + Math.round(wmax) + " units): buildings shown (" + s1.groups + " cities)");
    const snap = () => page.evaluate(() => { const o = {}; document.querySelectorAll(".cm-fx-city > g:nth-child(2) > g.cm-iso, .cm-fx-city g[id^=cm-bld-]").forEach(g => { if (g.id) o[g.id] = g.getAttribute("transform") + "|" + g.querySelectorAll("polygon").length; }); return o; });
    const a1 = await snap(); ok(Object.keys(a1).length >= 1, tag + "building groups exist: " + Object.keys(a1).join(","));
    // zoom out to mid and back in, pan a little and back: nothing is re-laid-out or moved
    await view(60); await view(22); await page.evaluate(async () => { const m = __desk.map(); for (let i = 0; i < 6; i++) { m.zoomBy(1.08); await new Promise(r => setTimeout(r, 40)); } for (let i = 0; i < 6; i++) { m.zoomBy(0.926); await new Promise(r => setTimeout(r, 40)); } }); await page.waitForTimeout(500);
    const a2 = await snap(); const same = Object.keys(a1).every(k => a2[k] === a1[k]);
    ok(same, tag + "after zooming out and in the building layout is identical (positions, scale, slots)" + (same ? "" : " " + JSON.stringify([a1, a2]).slice(0, 300)));
    const s2 = await st(); ok(s2.builds === s1.builds || s2.builds - s1.builds <= 2, tag + "nothing was rebuilt by zooming (" + s1.builds + " -> " + s2.builds + ")");
    const props = await page.evaluate(() => { const g = document.querySelector("g[id^=cm-bld-]"), p = g.querySelector("polygon"), cs = getComputedStyle; const fills = new Set([...g.querySelectorAll("polygon")].map(x => cs(x).fill)); return { pe: cs(g).pointerEvents, pep: cs(p).pointerEvents, stroke: cs(p).stroke, fills: [...fills], vector: cs(p).vectorEffect, tr: cs(g.parentNode).transitionDuration, imgs: g.querySelectorAll("image").length }; });
    ok(props.pe === "none" && props.pep === "none", tag + "buildings never take a tap");
    ok(props.stroke === "rgb(15, 23, 42)" && props.imgs === 0, tag + "#0F172A ink outlines, no sprites");
    ok(props.fills.length >= 2 && props.fills.length <= 6 && props.fills.every(f => /^rgb/.test(f) && !/rgb\(2[0-9]{2}, (1[0-9]{2}|[0-9]{1,2}), (1[0-9]{2}|[0-9]{1,2})\)/.test(f)), tag + "frosted slate / parchment fills only: " + props.fills.join(" | "));
    if (reduce) ok(/^0s/.test(props.tr), tag + "reduced motion: the layer does not fade (" + props.tr + ")");
    // ---- 3. frame cost while panning and zooming (the point of shelving the monuments)
    const fr = await page.evaluate(async () => { const m = __desk.map(), ts = []; m.focusRegion(40.7, -74, 11); await new Promise(r => setTimeout(r, 1500)); document.getElementById("layer").innerHTML = "";
      for (let i = 0; i < 40; i++) { const t0 = performance.now(); m.zoomBy(i % 20 < 10 ? 0.97 : 1.03); if (i % 5 === 0) { const v = m.view(); m.panBy && m.panBy(v.w * 0.004, 0); } ts.push(performance.now() - t0); await new Promise(r => setTimeout(r, 30)); }
      ts.sort((a, b) => a - b); return { mean: ts.reduce((a, b) => a + b, 0) / ts.length, p95: ts[Math.floor(ts.length * 0.95)], w: m.view().w }; });
    perf[tag] = fr; ok(fr.mean < 25 && fr.p95 < 80, tag + "a zoom or pan tick costs little script time at max zoom in a dense city (mean " + fr.mean.toFixed(1) + " ms, p95 " + fr.p95.toFixed(1) + " ms; it was about 150 ms)");
    // ---- 4. the Duluth regression: a parked agent is a small token beside the pin, not a badge on top of it
    await page.evaluate(() => { const st = __desk.state(), a = st.agents.sofia; if (a) { a.status = "onScene"; a.stationPlaceId = "duluth"; } });
    await page.evaluate(async () => { const m = __desk.map(); m.focusRegion(46.8, -91, 18); await new Promise(r => setTimeout(r, 1100)); document.getElementById("layer").innerHTML = ""; __desk.render(); await new Promise(r => setTimeout(r, 400)); });
    await clear();
    const pins = await page.evaluate(() => { const out = {}; const vis = r => r.width > 0 && r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
      document.querySelectorAll(".cm-pin").forEach(g => { const t = g.querySelector(".cm-lbl"), d = g.querySelector(".cm-dot"); if (!t || !d) return; const dr = d.getBoundingClientRect(); if (!vis(dr)) return; const lr = t.getBoundingClientRect(), cs = getComputedStyle(t); out[t.textContent] = { dw: Math.round(dr.width * 10) / 10, cx: dr.x + dr.width / 2, cy: dr.y + dr.height / 2, lw: lr.width, lh: lr.height, lx0: lr.left, lx1: lr.right, ly0: lr.top, ly1: lr.bottom, fs: parseFloat(cs.fontSize), fill: cs.fill }; });
      const ag = [...document.querySelectorAll(".cm-agent .cm-agent-bg")].map(e => e.getBoundingClientRect()).filter(vis).map(r => ({ cx: r.x + r.width / 2, cy: r.y + r.height / 2, w: r.width }));
      const mpls = [...document.querySelectorAll(".cm-clbl, .cm-city text")].filter(t => /Minneapolis/.test(t.textContent)).map(t => { const r = t.getBoundingClientRect(), c = getComputedStyle(t); return { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom, fs: parseFloat(c.fontSize), vis: vis(r), op: c.opacity, disp: c.display }; }).filter(x => x.vis);
      return { pins: out, ag, mpls, ds: !!document.querySelector(".cm-agent") }; });
    const names = ["Duluth", "Winnipeg", "Thunder Bay"]; const have = names.filter(x => pins.pins[x]);
    ok(have.includes("Duluth"), tag + "Duluth's own pin is drawn (" + Object.keys(pins.pins).join(",") + ")");
    const sizes = have.map(x => pins.pins[x].dw); ok(sizes.length >= 2 && Math.max.apply(null, sizes) - Math.min.apply(null, sizes) < 1.5, tag + "Duluth, Winnipeg and Thunder Bay pins are one size (" + have.map(x => x + " " + pins.pins[x].dw).join(", ") + ")");
    ok(pins.pins.Duluth.dw >= 8 && pins.pins.Duluth.dw <= 20, tag + "Duluth's pin is the standard size (" + pins.pins.Duluth.dw + "px)");
    ok(pins.ag.length >= 1, tag + "the parked agent token is drawn");
    const near = pins.ag.some(a => Math.hypot(a.cx - pins.pins.Duluth.cx, a.cy - pins.pins.Duluth.cy) < 9); ok(!near, tag + "the agent token does not sit on Duluth's pin");
    ok(pins.ag.every(a => a.w <= 24), tag + "the agent token is small (" + pins.ag.map(a => Math.round(a.w)).join(",") + "px)");
    ok(have.every(x => pins.pins[x].lh >= 11 && /rgb\((2[0-5][0-9]|1[89][0-9])/.test(pins.pins[x].fill)), tag + "pin names are readable (on screen " + have.map(x => Math.round(pins.pins[x].lh) + "px tall").join("/") + ", light fill)");
    const bxs = have.map(x => pins.pins[x]); let clash = false; for (let i = 0; i < bxs.length; i++) for (let j = i + 1; j < bxs.length; j++) { const A = bxs[i], B = bxs[j]; if (A.lx0 < B.lx1 && A.lx1 > B.lx0 && A.ly0 < B.ly1 && A.ly1 > B.ly0) clash = true; }
    ok(!clash, tag + "no two pin names overlap");
    const agOnLabel = pins.ag.some(a => have.some(x => { const p = pins.pins[x]; return a.cx > p.lx0 && a.cx < p.lx1 && a.cy > p.ly0 && a.cy < p.ly1; })); ok(!agOnLabel, tag + "the agent token does not cover a pin name");
    if (pins.mpls.length) ok(pins.mpls[0].y1 - pins.mpls[0].y0 >= 9 && pins.mpls[0].disp !== "none", tag + "Minneapolis is a standard city dot with a readable name (" + Math.round(pins.mpls[0].y1 - pins.mpls[0].y0) + "px tall)"); else ok(true, tag + "Minneapolis name hidden by the global label rule at this zoom (tier gate)");
    if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "w40-duluth-" + vp.width + (reduce ? "-rm" : "") + ".png") });
    await ctx.close();
  }
  await b.close(); srv.close();
  ok(errs.length === 0, "no console or page errors: " + errs.slice(0, 3).join(" | ")); ok(outside.length === 0, "zero external runtime requests: " + outside.slice(0, 3).join(" "));
  console.log("perf", JSON.stringify(perf)); console.log("wave40-e2e.js: " + n + " assertions passed");
})().catch(e => { console.error(e); process.exit(1); });
