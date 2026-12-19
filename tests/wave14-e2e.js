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
    // ================= rookie: 3-4 candidate pins as soon as the clues are in
    { const { ctx, page } = await fresh(vp, "&pins=rookie&counter=0", true); await toLead(page);
      await page.waitForFunction(() => new Set([...document.querySelectorAll(".cm-alert")].map(a => a.getAttribute("data-alert"))).size >= 3, null, { timeout: 6000 });
      await page.waitForFunction(() => __spoken.some(x => /figure this out|flagged/.test(x)), null, { timeout: 15000 }).catch(() => {});
      const r = await page.evaluate(() => { const c = __desk.state().cases[0], act = c.pins.filter(p => p.state === "hot"); return { n: new Set([...document.querySelectorAll(".cm-alert")].map(a => a.getAttribute("data-alert"))).size, truth: act.filter(p => p.isTrue).length, ids: new Set(act.map(p => p.placeId)).size, tot: act.length, hasTrue: act.some(p => p.placeId === c.route[1]), spoke: (window.__spoken || []).join(" | ") }; });
      ok(r.n >= 3 && r.n <= 4 && r.truth === 1 && r.ids === r.tot && r.hasTrue, tag + "rookie: " + r.n + " distinct flagged leads, exactly one is the real destination");
      ok(/figure this out|Factbook|flagged/.test(r.spoke) && !/ping|drop zone|tap the pin/i.test(r.spoke), tag + "Sofia reasons the clues out loud, in-world: " + r.spoke.slice(0, 90));
      ok(await noOverflow(page), tag + "no overflow"); await ctx.close(); }
    // ================= standard: pins are held back, then lock on partway through the ring once the clues connect
    { const { ctx, page } = await fresh(vp, "&pins=standard&counter=0", true); await toLead(page); await page.waitForTimeout(1500);
      const h = await page.evaluate(() => { const c = __desk.state().cases[0], act = c.pins.filter(p => p.state === "hot"); return { shown: document.querySelectorAll(".cm-alert").length, n: act.length, hidden: act.filter(p => p.hidden).length }; });
      ok(h.shown === 0 && h.n >= 3 && h.hidden === h.n, tag + "standard: " + h.n + " leads are held back (0 on the map) while the ring runs");
      await page.evaluate(() => { const c = __desk.state().cases[0]; c.pins.forEach(p => { if (p.state === "hot") p.elapsedMs = 0.4 * p.durationMs; }); const st = c.stops[1]; st.candidateIds.forEach(id => { if (id !== c.route[1]) c.ruledOut[id] = true; }); __desk.render(); });
      await page.waitForFunction(() => document.querySelectorAll(".cm-alert").length >= 3, null, { timeout: 6000 });
      const rv = await page.evaluate(() => { const rs = [...document.querySelectorAll(".cm-alert")].map(a => Number(a.getAttribute("data-frac"))); return { n: new Set([...document.querySelectorAll(".cm-alert")].map(a => a.getAttribute("data-alert"))).size, max: Math.max.apply(null, rs.length ? rs : [1]), spoke: (window.__spoken || []).join(" | ") }; });
      ok(rv.n >= 2 && rv.max < 0.7, tag + "once the clues connect the pins lock on already partway through their ring (" + rv.n + " pins, " + rv.max.toFixed(2) + " left)");
      await page.waitForFunction(() => __spoken.some(x => /Factbook|figure this out|flagged/.test(x)), null, { timeout: 15000 }).catch(() => {}); rv.spoke = await page.evaluate(() => __spoken.join(" | "));
      ok(/Factbook|figure this out|flagged/.test(rv.spoke), tag + "and Sofia talks it through");
      await ctx.close(); }
    // ================= decoy: Sofia checks it, reports a false lead, small time cost, case carries on
    { const { ctx, page } = await fresh(vp, "&pins=rookie&counter=0", true); await toLead(page);
      await page.waitForFunction(() => new Set([...document.querySelectorAll(".cm-alert")].map(a => a.getAttribute("data-alert"))).size >= 3, null, { timeout: 6000 });
      const d = await page.evaluate(() => { const c = __desk.state().cases[0], dp = c.pins.filter(p => p.state === "hot" && !p.isTrue)[0], tp = c.pins.filter(p => p.isTrue)[0]; window.__before = tp.elapsedMs; return { id: dp.placeId }; });
      await sendSofia(page, d.id).catch(() => {});
      await page.waitForFunction(() => { const a = Object.values(__desk.state().agents)[0]; return a.status === "idle"; }, null, { timeout: 60000 });
      const f = await page.evaluate(id => { const c = __desk.state().cases[0], dp = c.pins.filter(p => p.placeId === id)[0], tp = c.pins.filter(p => p.isTrue)[0]; return { status: c.status, decoy: dp.state, truthAlive: tp.state === "hot", cost: tp.elapsedMs - window.__before, dead: c.board.some(e => e.type === "deadend"), onMap: !!document.querySelector('.cm-alert[data-alert="' + id + '"]'), spoke: (window.__spoken || []).join(" | ") }; }, d.id);
      ok(f.status === "active" && f.decoy === "false" && f.truthAlive && f.cost > 0 && f.dead, tag + "a decoy is a false lead: pin spent, a little ring lost, case still open");
      ok(/false lead/i.test(f.spoke), tag + "Sofia reports it: " + f.spoke.slice(-80));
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
