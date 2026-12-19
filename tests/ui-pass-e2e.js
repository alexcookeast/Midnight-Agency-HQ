// Browser test for the UI pass: calm parlour (no sleigh) + modular composite portraits.
// NODE_PATH=$(npm root -g) node tests/ui-pass-e2e.js   (serves :8134)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const T = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8134);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const U = "http://localhost:8134/", KEY = "midnight_agency_config_v1";
(async () => {
  const b = await chromium.launch();
  const mk = async (vp, cfg) => { const c = await b.newContext({ viewport: vp, hasTouch: true }); const p = await c.newPage(); const errs = [];
    p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); await p.route(/open-meteo|fonts\.g/, r => r.abort());
    if (cfg) { await p.goto(U + "midnight-agency-passcode.html"); await p.evaluate(([k, v]) => localStorage.setItem(k, JSON.stringify(v)), [KEY, cfg]); }
    return { c, p, errs }; };

  // ---- parlour: no sleigh anywhere, snow is faint and never takes a tap
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const { c, p, errs } = await mk(vp); await p.goto(U + "index.html"); await p.waitForTimeout(1200);
    ok(await p.locator("#maHolidaySleigh, .ma-sleigh, #maHolidayBubble").count() === 0, "no sleigh or Santa bubble in the page");
    const html = await p.content(); ok(!/sleigh|Ho ho ho/i.test(html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "")), "no sleigh wording left in the page");
    const snow = await p.evaluate(() => { const l = document.getElementById("maHolidayLayer"), f = [...document.querySelectorAll(".ma-flake")]; return { layerEvents: getComputedStyle(l).pointerEvents, count: f.length, maxSize: Math.max(...f.map(x => x.offsetWidth)), maxOpacity: Math.max(...f.map(x => +x.style.opacity)), flakeEvents: f.every(x => getComputedStyle(x).pointerEvents === "none") }; });
    ok(snow.layerEvents === "none" && snow.flakeEvents, "snow never takes a tap"); ok(snow.count > 0 && snow.count <= 28, "snow is a light dusting: " + snow.count); ok(snow.maxSize <= 4 && snow.maxOpacity <= 0.65, "flakes are tiny and faint");
    ok(await p.locator(".pz-xmas").isVisible(), "quiet holiday greeting shows");
    // taps reach the page: sample points across the page, nothing from the holiday layer is ever on top
    const covered = await p.evaluate(() => { let bad = 0; for (let x = 20; x < innerWidth; x += 60) for (let y = 20; y < innerHeight; y += 60) { const t = document.elementFromPoint(x, y); if (t && t.closest && t.closest("#maHolidayLayer")) bad++; } return bad; }); ok(covered === 0, "holiday layer never sits on top of anything tappable");
    // a menu + button actually adds an item through the snow
    await p.locator("#pizza button[aria-label*='Add'], #pizza .pz-plus, #pizza button:has-text('+')").first().tap(); await p.waitForTimeout(150);
    ok(/1 item/.test(await p.locator("#pizza").innerText()), "tapping + works with snow on");
    await p.locator("#callBtn").tap(); await p.waitForTimeout(400); ok(await p.locator("#avPhoneModal").isVisible(), "Call Now still opens the dialer");
    ok(errs.length === 0, "no page errors: " + errs.join("|")); await c.close();
  }
  // GM switch off = no snow, no greeting
  { const { c, p, errs } = await mk({ width: 1280, height: 800 }, { christmasEnabled: false, snowDensity: 80 }); await p.goto(U + "index.html"); await p.waitForTimeout(600);
    ok(await p.locator(".ma-flake").count() === 0 && !(await p.locator(".pz-xmas").isVisible()), "Christmas off: no snow and no greeting"); ok(errs.length === 0, "no errors when off"); await c.close(); }
  // GM maximum density is still capped
  { const { c, p } = await mk({ width: 1280, height: 800 }, { christmasEnabled: true, snowDensity: 100, snowSpeed: 4 }); await p.goto(U + "index.html"); await p.waitForTimeout(500);
    ok(await p.locator(".ma-flake").count() <= 28, "100% density still capped at 28 flakes"); await c.close(); }
  // reduced motion: flakes do not animate
  { const c = await b.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" }); const p = await c.newPage(); await p.route(/open-meteo|fonts\.g/, r => r.abort()); await p.goto(U + "index.html"); await p.waitForTimeout(500);
    ok(await p.evaluate(() => [...document.querySelectorAll(".ma-flake")].every(f => getComputedStyle(f).animationName === "none")), "reduced motion: snow is still"); await c.close(); }
  // other pages stay free of the overlay
  { const { c, p } = await mk({ width: 1280, height: 800 }, { passCode: "4321", onboarded: true }); await p.goto(U + "player-dashboard.html?dev=1&portraits=sketch&layout=classic"); await p.waitForTimeout(500); ok(await p.locator("#maHolidayLayer").count() === 0, "no overlay on the desk"); await c.close(); }

  // ---- portraits in the real game
  { const { c, p, errs } = await mk({ width: 1280, height: 800 }, { passCode: "4321", realName: "Maya Chen" });
    await p.goto(U + "player-dashboard.html?dev=1&portraits=sketch&layout=classic&speed=30"); await p.waitForSelector("#obRing"); await p.locator("#obAnswer").tap(); await p.waitForSelector("#obWelcome");
    const ch = await p.evaluate(() => { const sk = document.querySelector("#obWelcome .sk"); return { base: sk.getAttribute("data-base"), layers: [...sk.querySelectorAll("[data-layer]")].map(x => x.getAttribute("data-layer")), oval: !!sk.querySelector("ellipse[rx='19']"), frame: !!sk.querySelector(".sk-frame") }; });
    ok(ch.base === "sketch" && ch.layers.includes("head-square") && ch.layers.includes("glasses-round") && ch.layers.includes("hair-short") && ch.layers.includes("tie"), "the Chief is the designed portrait: " + ch.layers.join(","));
    ok(!ch.oval && ch.frame, "no basic oval, call frame on");
    await p.locator("#obWelcome [data-reply=yes]").tap(); await p.waitForSelector("#obTutorial", { timeout: 30000 }); ok(errs.length === 0, "no errors in the welcome call: " + errs.join("|")); await c.close(); }
  { const { c, p, errs } = await mk({ width: 1280, height: 800 }, { passCode: "4321", onboarded: true, stars: 3 });
    await p.goto(U + "player-dashboard.html?dev=1&portraits=sketch&layout=classic&speed=30"); await p.waitForSelector(".cm-country"); await p.evaluate(() => (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })())); await p.click(".empty .btn.pink, #chiefOfferAnswer"); await p.waitForTimeout(150); await p.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; }); await p.waitForSelector(".cm-country");
    await p.locator('.seg button:has-text("Agents")').tap(); await p.waitForSelector("[data-call]"); const name = await p.locator("[data-call]").first().getAttribute("aria-label");
    await p.locator("[data-call]").first().tap(); await p.waitForSelector("#callReplies .callreply");
    const ag = await p.evaluate(() => { const sk = document.querySelector(".callveil .sk"); return [...sk.querySelectorAll("[data-layer]")].map(x => x.getAttribute("data-layer")); });
    ok(ag.some(x => x.startsWith("head-")) && ag.some(x => x.startsWith("hair-")), "agent has a stable composite face: " + ag.join(","));
    // dossier lineup + selected suspect still use the sketch system (recipe from traits)
    await p.keyboard.press("Escape"); await p.evaluate(() => document.querySelector("#callVeil")?.remove());
    await p.locator('.seg button:has-text("Dossier")').tap(); await p.waitForSelector("#dossierSheet"); ok(await p.locator("#dossierSheet .sus .sk[data-base='sketch']").count() >= 3, "lineup faces are composite sketches");
    await p.locator("#dossierSheet [data-sus]").first().tap(); await p.waitForSelector("#suspectFile .dossier .sk"); ok(await p.locator("#suspectFile .dossier .sk .sk-stamp").count() >= 1, "dossier face has its stamp");
    const sizes = await p.evaluate(() => [...document.querySelectorAll("#dossierSheet .sus .sk")].map(x => x.querySelector("svg").getAttribute("viewBox"))); ok(sizes.every(v => v === "0 0 100 100"), "faces share the 100x100 box");
    ok(errs.length === 0, "no errors in dossier: " + errs.join("|")); await c.close(); }

  // ---- drop-in artwork end to end: an outside file is used, a missing one falls back
  { const { c, p, errs } = await mk({ width: 1280, height: 800 }, { passCode: "4321", onboarded: true });
    await p.route(/assets\/sketch-parts\/manifest\.json/, r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ version: 1, parts: [{ id: "hat-bowler", slot: "headwear", src: "headwear/bowler.svg", label: "Bowler" }, { id: "glasses-round", slot: "eyewear", src: "eyewear/missing-file.svg" }] }) }));
    await p.route(/assets\/sketch-parts\/headwear\/bowler\.svg/, r => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M30 34Q50 6 70 34Z" fill="#222"/></svg>' }));
    await p.goto(U + "player-dashboard.html?dev=1&portraits=sketch&layout=classic&speed=30"); await p.waitForSelector(".cm-country"); await p.waitForTimeout(500);
    const res = await p.evaluate(async () => { await SketchOverlay.loadManifest(); const a = SketchOverlay.node({ portrait: "chief" }, { size: 100, layers: ["hat-bowler"] }); document.body.appendChild(a); await new Promise(r => setTimeout(r, 700));
      return { parts: SketchOverlay.parts().filter(x => x.external).map(x => x.id), hat: !!a.querySelector('[data-ext="hat-bowler"]'), glassesBuiltIn: !!a.querySelector('[data-layer="glasses-round"] circle'), ext: !!a.querySelector('[data-ext="glasses-round"]') }; });
    ok(res.parts.includes("hat-bowler"), "manifest part registered"); ok(res.hat, "outside hat is drawn on the Chief"); ok(res.glassesBuiltIn && !res.ext, "outside glasses file is missing, so the built-in glasses are used");
    ok(errs.length === 0, "no errors with outside art: " + errs.join("|")); await c.close(); }
  console.log("ui-pass e2e: " + n + " checks OK"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
