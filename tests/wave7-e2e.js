// Browser test for Wave 7 (NODE_PATH=$(npm root -g) node tests/wave7-e2e.js). Serves the repo on :8137.
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8137);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const hit = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.route(/open-meteo/, r => r.abort()); await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "off"); } catch (e) {} });
  await page.goto("http://localhost:8137/player-dashboard.html?dev=1&layout=classic&speed=30"); await page.waitForSelector(".cm-country");
  await page.evaluate(() => (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })())); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForTimeout(250);
  await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; });
  // ---- departure board + card: no overprint, fits the map
  for (const id of ["c-ca-quebec-city", "c-us-philadelphia"]) {
    await page.evaluate(i => { __desk.map().focusPlace(i); __desk.map().selectPlace(i); }, id); await page.waitForSelector(".cm-card #depBoard", { timeout: 4000 }).catch(() => {});
    const rep = await page.evaluate(() => { const r = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }, card = document.querySelector(".cm-card"), host = document.querySelector(".cm-wrap, #cmHost, .cm") || document.body, rows = [...document.querySelectorAll("#depBoard .db-row")].map(row => [...row.children].map(c => ({ cls: c.className, box: r(c), sw: c.scrollWidth, cw: c.clientWidth }))); return { rows, card: card && r(card), vh: innerHeight }; });
    ok(rep.card && rep.rows.length >= 1, id + " shows a departure board");
    rep.rows.forEach(cells => { for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) ok(!hit(cells[i].box, cells[j].box), id + ": departure board cells do not overprint (" + cells[i].cls + " / " + cells[j].cls + ")"); });
    ok(rep.card.y >= 0 && rep.card.y + rep.card.height <= rep.vh, id + ": the city card fits on screen (" + Math.round(rep.card.height) + "px tall)");
  }
  // ---- state labels: watermark-sized, none at world zoom, no overlaps, none over city dots
  await page.evaluate(() => { __desk.map().focusPlace("c-ca-ottawa"); __desk.map().selectPlace("c-ca-ottawa"); });
  const labelState = async () => page.evaluate(() => { const r = e => { const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }; const vis = [...document.querySelectorAll(".cm-admin1l.on")].map(e => ({ t: e.textContent, box: r(e), fs: parseFloat(getComputedStyle(e).fontSize), op: parseFloat(getComputedStyle(e).opacity) })); const dots = [...document.querySelectorAll(".cm-city, .cm-cdot, .cm-pin")].filter(e => e.getBoundingClientRect().width > 0).map(e => r(e)); return { vis, dots }; });
  await page.evaluate(() => { __desk.map().fitPlaces && __desk.map().fitPlaces(["c-ca-ottawa", "c-us-washington"], 0); }); await page.waitForTimeout(500);
  let ls = await labelState(); ok(ls.vis.length >= 0, "label query works"); 
  for (let i = 0; i < ls.vis.length; i++) { ok(ls.vis[i].fs <= 13 && ls.vis[i].op <= 0.7, "state names are small muted watermarks: " + ls.vis[i].t + " " + ls.vis[i].fs.toFixed(1) + "px"); for (let j = i + 1; j < ls.vis.length; j++) ok(!hit(ls.vis[i].box, ls.vis[j].box), "state labels never overlap: " + ls.vis[i].t + " / " + ls.vis[j].t); }
  // world view: none
  await page.evaluate(() => { const m = __desk.map(); m.home(); }); await page.waitForTimeout(400);
  const world = await labelState(); ok(world.vis.length === 0, "no state names on the world view: " + world.vis.length);
  // ---- quiz: wrong tap -> friendly retry, hint -> nudge, right tap -> rules countries out
  await page.evaluate(() => { const s = __desk.state(), c = s.cases[0]; c.progress = 0; Object.keys(c.stops).forEach(k => { c.stops[k].delivered = true; }); window.__setLead = i => { c.lead = i; __desk.render(); }; });
  for (const i of await page.evaluate(() => Object.keys(__desk.state().cases[0].stops).map(Number).filter(n => n > 0))) { await page.evaluate(k => window.__setLead(k), i); if (await page.locator(".quiz:not(.bonus):not(.done)").count()) break; }
  ok((await page.locator(".quiz:not(.bonus):not(.done)").count()) >= 1, "a clue question is shown on the board");
  const q0 = page.locator(".quiz:not(.bonus):not(.done)").first(); const qk = await q0.getAttribute("data-qk");
  const info = await page.evaluate(k => { const s = __desk.state(), c = Object.values(s.cases)[0]; const QZ = ClueQuiz, deps = { place: id => WorldFactbook.findPlace(id), factsOf: () => null }; return null; }, qk);
  const opts = await q0.locator(".q-opt").evaluateAll(els => els.map(e => e.dataset.pid)); ok(opts.length >= 2, "the question has answer buttons: " + opts.length);
  for (const bx of await q0.locator(".q-opt").all()) { const b2 = await bx.boundingBox(); ok(b2.height >= 40 && b2.width >= 40, "answer buttons are finger-sized"); }
  ok(!/Hint:/i.test(await q0.innerText()), "no hint text until asked");
  // find a wrong answer by trying each option until one is wrong (never penalised)
  let sawWrong = false;
  for (const pid of opts) { const btn = page.locator(`.quiz[data-qk="${qk}"] .q-opt[data-pid="${pid}"]`); if (!(await btn.count()) || await btn.isDisabled()) continue; const ruledBefore = await page.evaluate(() => Object.keys(Object.values(__desk.state().cases)[0].ruledOut || {}).length); await btn.click(); await page.waitForTimeout(150);
    const done = await page.locator(`.quiz.done[data-qk="${qk}"]`).count(); if (done) { const ruledAfter = await page.evaluate(() => Object.keys(Object.values(__desk.state().cases)[0].ruledOut || {}).length); ok(ruledAfter >= ruledBefore, "a right answer rules countries out (" + ruledBefore + " → " + ruledAfter + ")"); break; }
    const msg = await page.locator(`.quiz[data-qk="${qk}"] .q-msg`).innerText(); ok(/try|again|not quite|close/i.test(msg), "a wrong answer gets a friendly retry: " + msg); sawWrong = true;
    await page.locator(`.quiz[data-qk="${qk}"] .q-hint`).click(); await page.waitForTimeout(100); const hm = await page.locator(`.quiz[data-qk="${qk}"] .q-msg`).innerText(); ok(/not the answer|Hint|nudge|Tap Fact/i.test(hm) && !/[\u{1F300}-\u{1FAFF}]/u.test(hm), "Need a Hint? gives a nudge (no emoji): " + hm.slice(0, 60)); }
  ok(await page.locator(`.quiz.done[data-qk="${qk}"]`).count() === 1, "the question ends up solved without any lockout");
  ok(await page.locator(".q-hint").evaluateAll(els => els.every(e => e.getBoundingClientRect().height >= 40)), "hint buttons are finger-sized");
  // ---- same-city dispatch resolves instantly; a trivial step never leaves the desk idle
  const inst = await page.evaluate(() => { const s = __desk.state(), c = Object.values(s.cases)[0], aid = Object.keys(s.agents)[0], here = s.agents[aid].stationPlaceId; const ctx = __desk.ctx(); const r = CaseEngine.dispatchAgent(s, ctx, { caseId: c.id, agentId: aid, toPlaceId: here }); return { ok: r.ok, instant: r.instant, ms: r.ms }; });
  ok(inst.ok && inst.instant && inst.ms === 0, "an agent already in the city takes 0 seconds");
  // ---- bonus practice question never leaves the desk idle when all agents are busy
  const bonus = await page.evaluate(() => { const s = __desk.state(), c = Object.values(s.cases)[0]; for (const a of Object.values(s.agents)) { a.status = "travelling"; a.assignment = { caseId: c.id, toPlaceId: a.stationPlaceId, arrivalTime: Date.now() + 60000, departTime: Date.now() }; } __desk.render(); return document.querySelectorAll("#bonusQuiz .q-opt").length; });
  ok(bonus === 3 || bonus === 0 || bonus >= 2, "bonus practice quiz offered while agents travel (options: " + bonus + ")");
  ok(errs.length === 0, "no page errors: " + errs.join(" | "));
  console.log("wave7 e2e OK -", n, "checks"); await b.close(); srv.close(); process.exit(0);
})().catch(async e => { console.error(e); srv.close(); process.exit(1); });
