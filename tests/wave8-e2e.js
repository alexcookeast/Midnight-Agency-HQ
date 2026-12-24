// Browser test for Wave 8: streamlined layout, What-next bar, focused clue card, slim scrollbars (NODE_PATH=$(npm root -g) node tests/wave8-e2e.js). Serves the repo on :8138.
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8138);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const hit = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
(async () => {
  const b = await chromium.launch(); const sizes = [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]; // Fire HD-ish landscape + a small one
  for (const vp of sizes) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true }); const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort()); await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "off"); } catch (e) {} });
    await page.goto("http://localhost:8138/player-dashboard.html?dev=1&layout=classic&speed=30"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })())); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector("#nextBar"); await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; }); await page.waitForTimeout(250);
    const tag = vp.width + "px: ";
    // ---- hierarchy: the map is front and centre; the details panel is tucked away; one history-free strip
    const L = await page.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height, vis: getComputedStyle(e).visibility !== "hidden" && b.width > 0 }; }; return { map: r("#map"), intel: r("#intel"), side: r("#side"), feed: r("#feed"), vw: innerWidth, vh: innerHeight, entries: document.querySelectorAll("#feed .entry").length, histPop: !!document.getElementById("histPop") }; });
    ok(L.map.width >= L.vw * 0.55 && L.map.height >= L.vh * 0.5, tag + "the map takes most of the screen: " + Math.round(L.map.width) + "x" + Math.round(L.map.height));
    ok(!L.intel.vis, tag + "the city-details panel is tucked away until asked for");
    ok(L.entries <= 1 && !L.histPop, tag + "no tall log: " + L.entries + " newest report, history closed");
    ok(L.feed.y + L.feed.height <= L.vh && L.side.y + L.side.height <= L.vh + 1, tag + "nothing runs off the screen");
    // ---- one obvious next action
    const next = await page.evaluate(() => ({ kind: document.getElementById("nextBar").dataset.next, txt: document.getElementById("nextBar").innerText, btns: [...document.querySelectorAll("#nextBar .btn")].map(e => { const b = e.getBoundingClientRect(); return { w: b.width, h: b.height, t: e.innerText }; }) }));
    ok(/What next\?/i.test(next.txt) && next.btns.length >= 1 && next.btns.length <= 4 && next.btns.every(b => b.h >= 44 && b.w >= 44), tag + "'What next?' shows one primary button plus up to 3 big choices (Wave 10): " + JSON.stringify(next.btns));
    // ---- the focused clue: one unanswered question at a time
    await page.evaluate(() => { const c = __desk.state().cases[0]; c.progress = 0; Object.keys(c.stops).forEach(k => { c.stops[k].delivered = true; }); window.__setLead = i => { c.lead = i; __desk.render(); }; });
    for (const i of await page.evaluate(() => Object.keys(__desk.state().cases[0].stops).map(Number).filter(x => x > 0))) { await page.evaluate(k => window.__setLead(k), i); if (await page.locator("#focusCard .quiz:not(.done)").count()) break; }
    ok(await page.locator("#focusCard .quiz:not(.done)").count() === 1, tag + "exactly one open clue question is on screen");
    ok(await page.locator("#side .entry, #side .logline").count() === 0, tag + "no passive text log in the side panel");
    ok(await page.evaluate(() => document.getElementById("nextBar").dataset.next) === "clue", tag + "'What next?' points at the clue");
    ok(await page.locator("#nextBtn").innerText().then(t => /Show the clue/.test(t)), tag + "button says Show the clue");
    // countries: compact chips, details only for the tapped one
    const chips = await page.locator(".cchip").count(); ok(chips >= 2, tag + "candidate countries are compact chips: " + chips);
    ok(await page.locator(".cand.open").count() === 0, tag + "no stacked per-country button rows until a chip is tapped");
    await page.locator(".cchip").first().click(); await page.waitForTimeout(100);
    ok(await page.locator(".cand.open .btn").count() === 3, tag + "tapping a chip shows Fact / Rule Out / Plot route");
    await page.locator(".cand.open .btn", { hasText: "Rule Out" }).click(); await page.waitForTimeout(100);
    ok(await page.locator(".cchip.out").count() === 1, tag + "Rule Out crosses the chip out");
    // quiz: wrong tap friendly, hint on demand, right tap solves
    const q = page.locator("#focusCard .quiz:not(.done)").first(), qk = await q.getAttribute("data-qk");
    ok((await page.locator(`.quiz[data-qk="${qk}"] .q-msg`).innerText()).trim() === "", tag + "no hint until asked");
    await q.locator(".q-hint").click(); ok((await page.locator(`.quiz[data-qk="${qk}"] .q-msg`).innerText()).trim().length > 8, tag + "Need a Hint? gives a nudge");
    for (const pid of await q.locator(".q-opt").evaluateAll(els => els.map(e => e.dataset.pid))) { const bt = page.locator(`.quiz[data-qk="${qk}"] .q-opt[data-pid="${pid}"]`); if (!(await bt.count()) || await bt.isDisabled()) continue; await bt.click(); await page.waitForTimeout(120); if (await page.locator(`.quiz.done[data-qk="${qk}"]`).count()) break; }
    ok(await page.locator(`.quiz.done[data-qk="${qk}"]`).count() === 1, tag + "the question gets solved without lockouts");
    // ---- history is one tap away, not stacked
    await page.locator("#histBtn").click(); ok(await page.locator("#histPop .entry").count() >= 1, tag + "History opens the full log"); await page.locator("#histPop .btn", { hasText: "Close" }).click(); ok(await page.locator("#histPop").count() === 0, tag + "History closes");
    // ---- details panel toggles from the city card
    await page.evaluate(() => { __desk.map().selectPlace(__desk.state().cases[0].route[0]); }); await page.waitForSelector("#detailBtn");
    await page.locator("#detailBtn").click(); await page.waitForFunction(() => { const i = document.getElementById("intel"), b = i.getBoundingClientRect(); return getComputedStyle(i).visibility === "visible" && b.x >= 0 && b.right <= innerWidth; }, null, { timeout: 5000 }).catch(() => {}); ok(await page.evaluate(() => { const b = document.getElementById("intel").getBoundingClientRect(); return b.x < innerWidth && b.x >= 0 && getComputedStyle(document.getElementById("intel")).visibility === "visible"; }), tag + "ⓘ City details slides the panel in");
    await page.locator("#intelClose").click(); ok(await page.locator("#intelBackdrop.on").count() === 0, tag + "closing City details lifts the backdrop");
    // ---- slim dark scrollbars on every scroller
    const sb = await page.evaluate(() => [...document.querySelectorAll("*")].filter(e => { const cs = getComputedStyle(e); return /(auto|scroll)/.test(cs.overflowY) && e.scrollHeight > e.clientHeight + 2; }).map(e => ({ c: e.className || e.id || e.tagName, w: getComputedStyle(e).scrollbarWidth })));
    ok(sb.every(x => x.w === "thin" || x.w === "none"), tag + "every scrolling area uses the slim scrollbar: " + JSON.stringify(sb));
    ok((await page.evaluate(() => [...document.styleSheets].map(s => { try { return [...s.cssRules].map(r => r.cssText).join(""); } catch (e) { return ""; } }).join(""))).includes("::-webkit-scrollbar-thumb"), tag + "WebKit/Edge scrollbar thumb is styled");
    // ---- agents: ready state is unmistakable, locked agents are one tidy line
    await page.click("[data-tab=agents]"); await page.waitForSelector(".agent");
    ok(await page.locator(".agent button[data-plot]").count() >= 1, tag + "the ready partner has a Plot Route button"); ok(await page.locator(".agent.locked").count() <= 1, tag + "locked agents are summarised in one row");
    for (const bx of await page.locator(".agent button").all()) { const bb = await bx.boundingBox(); if (bb) ok(bb.height >= 40, tag + "agent buttons are finger-sized"); }
    await page.click("[data-tab=agents]");
    // ---- the incoming-call toast never covers the top-bar buttons
    const ring = await page.evaluate(() => { const r = document.querySelector(".ring"); if (!r) return null; const b = r.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; }), comms = await page.locator("#commsBtn").boundingBox();
    if (ring) ok(!hit(ring, comms), tag + "the incoming call does not cover Comms");
    // ---- all agents travelling: What next? says so, offers no dead-end button, and a practice question keeps the desk busy
    await page.evaluate(() => { const s = __desk.state(), c = s.cases[0]; for (const a of Object.values(s.agents)) { a.status = "traveling"; a.assignment = { caseId: c.id, toPlaceId: a.stationPlaceId, arrivalTime: Date.now() + 8000, departTime: Date.now() }; } Object.keys(c.stops).forEach(k => { const st = c.stops[k]; }); c.lead = null; __desk.render(); });
    ok(await page.evaluate(() => document.getElementById("nextBar").dataset.next) === "wait" && /is on the way/.test(await page.locator("#nextBar").innerText()), tag + "waiting state says she is on the way, with no countdown");
    ok(await page.locator("#nextBar .btn").count() === 0, tag + "no button while waiting");
    ok(errs.length === 0, tag + "no page errors: " + errs.join(" | "));
    await ctx.close();
  }
  console.log("wave8 e2e OK -", n, "checks"); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
