// Browser test for Wave 14: header logo, no Call Sofia, candidate pin sets (rookie vs standard), decoy false leads, non-numeric travel wording, animated flight arc.
// NODE_PATH=$(npm root -g) node tests/wave14-e2e.js   (port 8144)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8144);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp, qs, sound) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(on => { try { localStorage.setItem("ma_desk_sound", on ? "on" : "off"); } catch (e) {}
      if (on) { window.__spoken = []; window.SpeechSynthesisUtterance = function (t) { this.text = t; }; Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__spoken.push(u.text), cancel() {}, getVoices() { return []; }, onvoiceschanged: null, addEventListener() {} } }); } }, !!sound);
    await page.goto("http://localhost:8144/player-dashboard.html?dev=1&speed=30" + (qs || "")); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); AgentRoster.luckyBreakChance = () => 0; }); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".rcard");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.waitForTimeout(1200);
    return { ctx, page };
  }
  const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1);
  const killRing = page => page.evaluate(() => document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()));
  const pin = page => page.evaluate(() => { const c = __desk.state().cases[0], p = (c.pins || []).filter(x => x.state === "hot" || x.state === "cold")[0]; return p ? { placeId: p.placeId, state: p.state, elapsed: p.elapsedMs, dur: p.durationMs, route0: c.route[0] } : null; });
  const ringOffset = page => page.evaluate(() => { const r = document.querySelector(".cm-alert .cm-ring"); return r ? { off: Number(r.getAttribute("stroke-dashoffset")), dash: Number(r.getAttribute("stroke-dasharray")), frac: Number(r.closest(".cm-alert").getAttribute("data-frac")) } : null; });
  async function sendSofia(page, placeId) {
    await page.evaluate(id => { const a = Object.values(__desk.state().agents)[0]; __desk.startPlot(a.id, id); }, placeId); await page.waitForSelector("#travelDock:not([hidden])"); await page.click("#sendBtn");
    await page.waitForFunction(() => { const a = Object.values(__desk.state().agents)[0]; return a.status === "onScene"; }, null, { timeout: 60000 }); await page.waitForTimeout(400); await killRing(page);
  }

  // Hot visit at the crime scene, then turn the next lead into a multi-city one (as a cold-ish visit would) so the desk has a candidate set to flag.
  async function toLead(page) {
    const p = await pin(page); await sendSofia(page, p.placeId);
    await page.evaluate(() => { const c = __desk.state().cases[0]; c.progress = 0; c.lead = 1; const st = c.stops[1]; st.revealed = false; st.delivered = true;
      const others = WorldFactbook.PLACES.filter(x => c.route.indexOf(x.id) < 0 && x.iso2 !== WorldFactbook.PLACES.find(q => q.id === c.route[1]).iso2).slice(0, 2).map(x => x.id); st.candidateIds = [c.route[1]].concat(others);
      c.pins.forEach(x => { x.state = "retired"; }); c.sceneTrail = null; const a = Object.values(__desk.state().agents)[0]; a.status = "idle"; a.assignment = null; });
    await page.evaluate(() => __desk.setStage("map")); await killRing(page);
  }
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    // ================= header logo + no Call Sofia
    { const { ctx, page } = await fresh(vp);
      const lg = await page.evaluate(() => { const i = document.getElementById("brandLogo"), r = i && i.getBoundingClientRect(), bar = document.querySelector(".bar").getBoundingClientRect(); return i ? { w: r.width, h: r.height, l: r.left, t: r.top, nat: i.naturalWidth, inBar: r.top >= bar.top - 1 && r.bottom <= bar.bottom + 1, vis: getComputedStyle(i).visibility !== "hidden" } : null; });
      ok(lg && lg.nat > 0 && lg.w >= 28 && lg.h >= 28 && lg.l < 220 && lg.inBar && lg.vis, tag + "the Midnight Agency logo sits in the top-left of the header: " + JSON.stringify(lg));
      ok(await page.locator("#sceneCall").count() === 0 && !(await page.evaluate(() => /Call Sofia/i.test(document.body.innerText))), tag + "no Call Sofia button anywhere");
      ok(await noOverflow(page), tag + "no overflow with the logo"); await ctx.close(); }
    // ================= Wave 46: no markers point at the possible cities; the player picks from the clue
    { const { ctx, page } = await fresh(vp, "&pins=rookie&counter=0", true); await toLead(page); await page.waitForTimeout(2500);
      ok(await page.evaluate(() => document.querySelectorAll(".cm-alert").length === 0 && !__desk.state().cases[0].pins.some(p => p.state === "hot")), tag + "no flagged leads on the map");
      ok(await noOverflow(page), tag + "no overflow"); await ctx.close(); }
    // ================= travel wording and the animated arc
    { const { ctx, page } = await fresh(vp, "&counter=0"); const p = await pin(page);
      await page.evaluate(id => { const a = Object.values(__desk.state().agents)[0]; __desk.startPlot(a.id, id); }, p.placeId); await page.waitForSelector("#travelDock:not([hidden])");
      const dock = await page.evaluate(() => document.getElementById("travelDock").innerText);
      ok(!/\b\d+\s?(s|sec|secs|seconds)\b|~\s?\d/i.test(dock) && /hop|flight|trip|away|here/i.test(dock), tag + "the dispatch card has no raw second counts: " + dock.replace(/\n+/g, " | ").slice(0, 110));
      await page.click("#sendBtn"); await page.waitForTimeout(500);
      const tt = await page.evaluate(() => ({ toast: [...document.querySelectorAll(".toast,#toast")].map(e => e.innerText).join(" "), arc: [...document.querySelectorAll(".cm-track.now")].map(e => getComputedStyle(e).animationName).join(","), body: document.body.innerText }));
      ok(!/\(about \d+ sec|\b\d+\s?sec\b|~\d+s\b/i.test(tt.toast + tt.body), tag + "no seconds in toasts or the board");
      ok(/flydash/.test(tt.arc), tag + "the flight arc animates while Sofia is in the air (" + tt.arc + ")");
      await ctx.close(); }
  }
  { const { ctx, page } = await fresh({ width: 1024, height: 600 }, "&counter=0"); await page.emulateMedia({ reducedMotion: "reduce" }); const p = await pin(page);
    await page.evaluate(id => { const a = Object.values(__desk.state().agents)[0]; __desk.startPlot(a.id, id); }, p.placeId); await page.waitForSelector("#travelDock:not([hidden])"); await page.click("#sendBtn"); await page.waitForTimeout(500);
    const an = await page.evaluate(() => [...document.querySelectorAll(".cm-track.now")].map(e => getComputedStyle(e).animationName).join(","));
    ok(!/flydash/.test(an), "reduced motion: the flight arc is drawn without animation (" + an + ")"); await ctx.close(); }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave14 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
