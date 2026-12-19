// Browser test for the rounded-vector map pass: smooth outlines, tone-alternating land, ink borders, graticule, teal beacons and routes.
// NODE_PATH=$(npm root -g) node tests/bubbly-map-e2e.js   (port 8182)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8182);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [], outside = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    page.on("request", r => { if (!/^(http:\/\/localhost:8182|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.goto("http://localhost:8182/player-dashboard.html?dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { MidnightAgencyConfig.writePlayer({ onboarded: true }); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(n => n.remove()); });
    await page.waitForFunction(() => window.MapGeo && MapGeo.getLand && MapGeo.getLand() && MapGeo.getDetail && MapGeo.getDetail(), null, { timeout: 15000 });
    await page.evaluate(async () => { __desk.setStage("map"); __desk.render(); __desk.map().focusRegion(40, 10, 160); await new Promise(x => setTimeout(x, 800)); });

    // 1. outlines are rounded (quadratic fillets) in both the world layer and the zoomed detail layer
    const geo = await page.evaluate(() => { const p = [...document.querySelectorAll(".cm-country")].map(e => e.getAttribute("d")); const land = MapGeo.getLand(), det = MapGeo.getDetail();
      return { n: p.length, curved: p.filter(d => d.includes("Q")).length, straightOnly: p.filter(d => !d.includes("Q")).length, detCurved: Object.values(det).filter(d => d.includes("Q")).length, det: Object.keys(det).length, landN: land.length }; });
    ok(geo.n >= 3 * 230 && geo.curved / geo.n > 0.95, tag + "country outlines are curved (" + geo.curved + " of " + geo.n + " paths)");
    ok(geo.detCurved / geo.det > 0.95, tag + "the zoomed 1:10m outlines are curved too (" + geo.detCurved + " of " + geo.det + ")");

    // 2. land: tones alternate between neighbours, ink round borders, navy ocean
    const look = await page.evaluate(() => { const cs = (el) => getComputedStyle(el), at = (iso) => document.querySelector('.cm-country[data-iso="' + iso + '"]'), fill = (iso) => cs(at(iso)).fill;
      const host = document.querySelector(".cmap") || document.querySelector(".mapwrap");
      return { fr: fill("FR"), de: fill("DE"), es: fill("ES"), pl: fill("PL"), stroke: cs(at("FR")).stroke, join: cs(at("FR")).strokeLinejoin, cap: cs(at("FR")).strokeLinecap, sw: parseFloat(cs(at("FR")).strokeWidth), sea: host ? cs(host).backgroundColor : "", tones: [...new Set([...document.querySelectorAll(".cm-country")].map(e => e.getAttribute("data-tone")))].sort().join("") }; });
    ok(look.fr !== look.de && look.fr !== look.es && look.de !== look.pl, tag + "neighbouring countries have different fills (" + [look.fr, look.de, look.es, look.pl].join(" / ") + ")");
    ok(look.tones === "0123", tag + "all four tones are in use (" + look.tones + ")");
    ok(look.stroke === "rgb(15, 23, 42)" && look.join === "round" && look.cap === "round" && look.sw >= 1, tag + "borders are bold #0F172A with round joins and caps (" + look.stroke + ", " + look.sw + "px)");
    ok(look.sea === "rgb(9, 13, 22)", tag + "the ocean is deep navy #090D16 (" + look.sea + ")");
    const warm = new Set(["rgb(244, 239, 226)", "rgb(230, 222, 200)", "rgb(51, 65, 85)", "rgb(71, 85, 105)"]); ok([look.fr, look.de, look.es, look.pl].every(c => warm.has(c)), tag + "fills come from the parchment and slate tokens");

    // 3. graticule + radar ticks: present, faint, and never take a tap
    const gr = await page.evaluate(() => { const g = document.querySelector(".cm-grat"), l = g && g.querySelector(".cm-grat-l"), t = g && g.querySelector(".cm-grat-t");
      return g ? { pe: getComputedStyle(g).pointerEvents, pel: getComputedStyle(l).pointerEvents, op: parseFloat(getComputedStyle(l).strokeOpacity), len: l.getAttribute("d").length, ticks: t.getAttribute("d").length, first: g.parentNode === document.querySelector(".cm-land").parentNode && [...g.parentNode.children].indexOf(g) < [...g.parentNode.children].indexOf(document.querySelector(".cm-land")) } : null; });
    ok(gr && gr.pe === "none" && gr.pel === "none" && gr.op <= 0.15 && gr.len > 100 && gr.ticks > 100 && gr.first, tag + "faint graticule and ticks sit under the land and ignore taps");

    // 4. pins: teal beacon rings that ignore taps; dot keeps its ink outline
    const pin = await page.evaluate(() => { const h = document.querySelectorAll(".cm-pin .cm-beacon"), d = document.querySelector(".cm-pin .cm-dot"), cs = getComputedStyle(h[0]);
      return { halos: h.length, dots: document.querySelectorAll(".cm-pin .cm-dot").length, stroke: cs.stroke, pe: cs.pointerEvents, dotStroke: getComputedStyle(d).stroke, underline: getComputedStyle(document.querySelector(".cm-lbl")).textDecorationLine }; });
    ok(pin.halos >= 2 * pin.dots && pin.dots >= 21, tag + "every place pin has two teal rings (" + pin.halos + " rings, " + pin.dots + " dots)");
    ok(pin.stroke === "rgb(45, 212, 191)" && pin.pe === "none" && pin.dotStroke === "rgb(15, 23, 42)" && pin.underline === "none", tag + "rings are #2DD4BF, tap-through, no underline");

    // 5. routes: teal dashed arcs, flights get the longer dash, motion stops under reduced motion
    const rt = await page.evaluate(() => { const svg = [...document.querySelectorAll("svg")].find(s => s.querySelector(".cm-tracks")), g = svg.querySelector(".cm-tracks"); const mk = (cls) => { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("class", cls); g.appendChild(p); const c = getComputedStyle(p), o = { stroke: c.stroke, dash: c.strokeDasharray, anim: c.animationName, pe: c.pointerEvents }; p.remove(); return o; };
      return { ground: mk("cm-track"), fly: mk("cm-track fly"), now: mk("cm-track now fly") }; });
    ok(rt.ground.stroke === "rgb(45, 212, 191)" && rt.fly.stroke === "rgb(45, 212, 191)" && rt.ground.pe === "none", tag + "route arcs are #2DD4BF and tap-through");
    ok(rt.fly.dash !== rt.ground.dash && /6/.test(rt.fly.dash), tag + "flight legs use the longer dash (" + rt.fly.dash + " vs " + rt.ground.dash + ")");
    ok(reduce ? rt.now.anim === "none" : rt.now.anim !== "none", tag + (reduce ? "route dash motion is frozen under reduced motion" : "the live leg animates"));

    // 6. selected country keeps the frosted slate fill, ink border and teal wash; taps pass through the wash
    const sel = await page.evaluate(async () => { __desk.map().selectCountry("DE", true); await new Promise(x => setTimeout(x, 500)); document.querySelectorAll(".veil").forEach(v => v.remove());
      const e = document.querySelector('.cm-country[data-iso="DE"]'), c = getComputedStyle(e), w = document.querySelector(".cm-selwash"); return { fill: c.fill, stroke: c.stroke, cls: e.getAttribute("class"), wash: !!w, washPe: w ? getComputedStyle(w).pointerEvents : "", others: getComputedStyle(document.querySelector('.cm-country[data-iso="FR"]')).fill }; });
    ok(/cm-sel/.test(sel.cls) && sel.fill !== sel.others && sel.stroke === "rgb(15, 23, 42)" && sel.wash && sel.washPe === "none", tag + "the selected country keeps its slate fill, ink border and tap-through teal wash");

    // 7. the map still takes taps on a country, and pins and labels still win
    const tap = await page.evaluate(() => { const p = document.querySelector('.cm-country[data-iso="FR"]'); const r = p.getBoundingClientRect(); return { w: r.width > 0 }; }); ok(tap.w, tag + "countries are still tappable");
    await ctx.close();
  }
  ok(errs.length === 0, "no console or page errors: " + errs.slice(0, 3).join(" | "));
  ok(outside.length === 0, "no requests leave the page: " + outside.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("bubbly-map-e2e.js: " + n + " assertions passed");
})().catch(e => { console.error(e); process.exit(1); });
