// Browser test for Wave 12 slice 2: suspect counter-attacks (scrambled radio = cipher-lab round, fake tip = clue-quiz question).
// NODE_PATH=$(npm root -g) node tests/wave12-e2e.js   (port 8143)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8143);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp, qs) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort()); await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "off"); } catch (e) {} });
    await page.goto("http://localhost:8143/player-dashboard.html?dev=1&speed=30" + (qs || "")); await page.waitForSelector(".cm-country");
    await page.evaluate(() => MidnightAgencyConfig.writePlayer({ onboarded: true })); await page.click("text=Take a new case"); await page.waitForSelector("#nextBar");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; const r = document.querySelector(".ring"); if (r) r.remove(); }); await page.waitForTimeout(800);
    return { ctx, page };
  }
  const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1);
  // partner on scene at stop 0 with enough clues, ready for orders
  const onScene = page => page.evaluate(() => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0]; a.stationPlaceId = c.route[0]; a.status = "onScene"; a.assignment = { caseId: c.id, toPlaceId: c.route[0], arrived: true, legs: [] }; if (!c.pings.includes(a.id)) c.pings.push(a.id); c.holdSince = Date.now(); c.progress = 0; while (c.board.length < 3) CaseEngine.addBoard(c, { type: "hq", text: "note " + c.board.length }); __desk.setStage("scene"); __desk.render(); });
  const killRing = page => page.evaluate(() => { document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });

  // ---- default under automation: no surprise counter-attacks
  { const { ctx, page } = await fresh({ width: 1280, height: 800 }); await onScene(page); await page.waitForSelector("#sceneActions .sc-act"); await page.click("#sceneActions .sc-act");
    await page.waitForTimeout(400); ok(await page.evaluate(() => __desk.view().stage !== "counter" && !__desk.state().cases[0].counter), "automation default: orders never trigger a counter-attack unless asked"); await ctx.close(); }

  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    // ---- real trigger: orders -> scramble
    { const { ctx, page } = await fresh(vp, "&counter=always"); await onScene(page); await page.waitForSelector("#sceneActions .sc-act"); await page.evaluate((w) => { const c = __desk.state().cases[0]; c.counterLog = [{ kind: w === 1280 ? "decoy" : "scramble", status: "skipped", stopIdx: -9 }]; }, vp.width); await page.click("#sceneActions .sc-act"); await page.waitForSelector("#counterCard"); await page.evaluate(() => { const c = __desk.state().cases[0]; c.counterLog = c.counterLog.filter(x => x.stopIdx !== -9); });
      ok(await page.evaluate(() => __desk.view().stage === "counter" && __desk.state().cases[0].counter.status === "open"), tag + "giving orders can trigger a counter-attack and the stage turns to it");
      ok(await page.locator("#counterSay").count() === 1 && /Sofia/.test(await page.locator("#counterSay").innerText()), tag + "Sofia introduces it in one short line");
      ok(await page.locator(".drawer.open").count() === 0 && await page.locator(".nextbar").isHidden(), tag + "Comms stays closed and the What-next bar does not repeat the prompt");
      ok(await page.locator("#choices .choice").count() === 0 && await page.locator("#sideBody").isHidden() && !(await page.locator(".desk.side-open").count()), tag + "no duplicate prompts on screen (side panel collapsed)");
      // ---- map-first layout: the World Map stays the full-width canvas under a centered, dimmed modal
      const lay = await page.evaluate(() => { const m = document.getElementById("map").getBoundingClientRect(), cc = document.getElementById("counterCard").getBoundingClientRect(), dk = document.querySelector(".desk"), bd = getComputedStyle(dk, "::before"), w = window.innerWidth;
        return { mapW: m.width, mapCx: (m.left + m.right) / 2, mapH: m.height, w: w, cardCx: (cc.left + cc.right) / 2, cardTop: cc.top, cardBottom: cc.bottom, h: window.innerHeight, bg: bd.backgroundColor, content: bd.content, vis: getComputedStyle(document.getElementById("map")).visibility, disp: getComputedStyle(document.getElementById("map")).display }; });
      ok(lay.mapW >= lay.w * 0.9 && Math.abs(lay.mapCx - lay.w / 2) < lay.w * 0.06 && lay.disp !== "none" && lay.vis !== "hidden" && lay.mapH > 200, tag + "the World Map is full-width and centered behind the popup (" + Math.round(lay.mapW) + "x" + Math.round(lay.mapH) + ")");
      ok(Math.abs(lay.cardCx - lay.w / 2) < lay.w * 0.04 && lay.cardTop >= 0 && lay.cardBottom <= lay.h, tag + "the counter-attack is a centered popup");
      ok(/rgba\(8, 6, 24, 0\.55\)/.test(lay.bg) && lay.content !== "none", tag + "the map behind is softly dimmed (" + lay.bg + ")");
      // ---- contrast of the scrambled message pill (scramble) : WCAG ratio >= 7
      if (await page.evaluate(() => __desk.state().cases[0].counter.kind) === "scramble") {
        const ratio = await page.evaluate(() => { const lum = c => { const m = c.match(/[\d.]+/g).map(Number); const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(m[0]) + .7152 * f(m[1]) + .0722 * f(m[2]); };
          return ["csCipher", "csOut"].map(id => { const e = document.getElementById(id), cs = getComputedStyle(e), a = lum(cs.color), b = lum(cs.backgroundColor); return (Math.max(a, b) + .05) / (Math.min(a, b) + .05); }); });
        ok(ratio[0] >= 7 && ratio[1] >= 7, tag + "the scrambled message and read-out are high-contrast (" + ratio.map(r => r.toFixed(1)).join(" / ") + ":1)");
        ok(!/shift/i.test(await page.locator("#counterCard").innerText()) && !/shift is/i.test(await page.locator("#counterSay").innerText()), tag + "the card never says the shift");
        const wd = await page.evaluate(() => { const k = __desk.state().cases[0].counter.round; return { shift: k.shift, len: k.plain.length, first: k.plain[0] }; });
        ok(wd.shift >= 1 && wd.shift <= 5 && wd.len >= 4 && wd.len <= 5, tag + "kid-friendly round: " + wd.len + " letters, " + wd.shift + " steps");
      }
      const st = await page.evaluate(() => { const k = __desk.state().cases[0].counter; return { kind: k.kind, status: document.querySelector('.rcard').getAttribute("data-status") }; });
      ok(st.status === "alert" && /DECODE THIS/.test(await page.locator(".rcard").first().innerText()) || st.kind === "decoy", tag + "partner card shows the alert status");
      // clock fairness: parked while the card is open
      await killRing(page);
      const r0 = await page.evaluate(() => __desk.state().cases[0].crime.remainingMs); await page.waitForTimeout(3000);
      const r1 = await page.evaluate(() => __desk.state().cases[0].crime.remainingMs);
      ok(Math.abs(r1 - r0) < 200, tag + "mission clock is parked while the counter-attack is open (drift " + (r0 - r1) + "ms at 30x)");
      ok(await page.locator("#trailGauge").getAttribute("data-paused") === "1" && /PAUSED/.test(await page.locator("#trailGauge").innerText()), tag + "the Trail gauge says PAUSED");
      // layout
      ok(await noOverflow(page), tag + "no horizontal overflow");
      const geo = await page.evaluate(() => { const r = document.getElementById("counterCard").getBoundingClientRect(), ro = document.getElementById("roster").getBoundingClientRect(); return { top: r.top, bottom: r.bottom, rosterTop: ro.top, right: r.right, w: window.innerWidth }; });
      ok(geo.bottom <= geo.rosterTop + 1 && geo.right <= geo.w, tag + "the card sits above the roster and inside the screen");
      const small = await page.evaluate(() => [...document.querySelectorAll("#counterCard button")].filter(b => { const r = b.getBoundingClientRect(); return r.height > 0 && (r.height < 44 || r.width < 44); }).map(b => b.id || b.textContent));
      ok(small.length === 0, tag + "every button is at least 44px: " + small.join(","));
      // the game: take the real answer from state
      if (await page.evaluate(() => __desk.state().cases[0].counter.kind) === "scramble") {
        await page.click("#csCheck"); ok(/Not a real word|Hint|Keep/.test(await page.locator("#csNote").innerText()) && await page.evaluate(() => __desk.state().cases[0].counter.status === "open"), tag + "a wrong dial is a friendly nudge, never a penalty");
        await page.click("#csHint"); ok(/nudged/.test(await page.locator("#csNote").innerText()) && /Dial: 1/.test(await page.locator("#csDial").innerText()) && await page.evaluate(() => __desk.state().cases[0].counter.hints === 1), tag + "first Hint nudges the dial one step closer");
        await page.click("#csHint"); const fl = await page.evaluate(() => __desk.state().cases[0].counter.round.plain[0]); ok(new RegExp("first letter is " + fl).test(await page.locator("#csNote").innerText()), tag + "second Hint shows the first letter");
        const shift = await page.evaluate(() => __desk.state().cases[0].counter.round.shift), cur = Number((await page.locator("#csDial").innerText()).replace(/\D/g, ""));
        for (let i = 0; i < shift - cur; i++) await page.click("#csUp"); // dial = shift decodes a +shift Caesar
        const before = await page.evaluate(() => ({ board: __desk.state().cases[0].board.length, trust: MidnightAgencyConfig.read().player.trust }));
        await page.click("#csCheck");
      } else {
        const bad = await page.evaluate(() => { const k = __desk.state().cases[0].counter; return k.round.options.filter(o => o.pid !== k.round.correctId)[0].pid; });
        await page.click('.ca-opt[data-pid="' + bad + '"]'); ok(await page.evaluate(() => __desk.state().cases[0].counter.status === "open"), tag + "a wrong answer is free");
        await page.click("#counterHint"); const good = await page.evaluate(() => __desk.state().cases[0].counter.round.correctId); await page.click('.ca-opt[data-pid="' + good + '"]');
      }
      await page.waitForSelector("#counterResult");
      ok(await page.evaluate(() => { const c = __desk.state().cases[0]; return c.counter.status === "solved" && c.counterLog.length === 1; }), tag + "solving marks it solved and logs it");
      ok(/Clue unlocked/.test(await page.locator("#counterResult").innerText()), tag + "the reward card says Clue unlocked");
      await page.click("#counterContinue"); await page.waitForTimeout(300);
      ok(await page.evaluate(() => __desk.view().stage !== "counter") && await page.locator("#counterCard").count() === 0, tag + "Continue goes back to the trail");
      await ctx.close(); }

    // ---- skip is free + decoy path + transit trigger
    { const { ctx, page } = await fresh(vp, "&counter=always"); await onScene(page);
      const k = await page.evaluate(() => { const r = __desk.forceCounter("decoy"); return r && r.kind; }); await page.waitForSelector("#counterCard");
      ok(k === "decoy" && await page.locator(".ca-opt").count() >= 2, tag + "decoy shows big answer buttons");
      ok(await page.locator("#counterBook").count() === 1 && await page.locator("#counterSkip").count() === 1, tag + "Factbook and Ask HQ are both on the card");
      // ---- one popup at a time: an incoming call waits behind the counter-attack, then rings once it is closed
      await page.evaluate(() => { const c = __desk.state().cases[0]; c.comms = c.comms || []; c.comms.push({ id: "e2e-call", channel: "call", state: "new", at: Date.now(), caseId: c.id, from: { id: "chief", name: "The Chief", badge: "🎖️" }, subject: "Check in", body: "Call me." }); document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
      ok(await page.evaluate(() => CaseEngine.allComms(__desk.state()).some(m => m.channel === "call" && m.state === "new")), tag + "a call is waiting to ring");
      await page.waitForTimeout(2600);
      ok(await page.locator(".ring, #callVeil").count() === 0 && await page.evaluate(() => __desk.popupBusy()), tag + "no call rings over the open counter-attack");
      ok(await page.locator("#counterSay").isVisible() && await page.locator("#counterHear").isVisible(), tag + "Sofia's line and Hear it stay uncovered");
      await page.click("#counterBook"); await page.waitForSelector(".sheet.fb");
      ok(await page.locator("#counterCard").isHidden() || await page.evaluate(() => document.getElementById("scene").style.visibility === "hidden"), tag + "opening the Factbook tucks the counter-attack away (single popup)"); ok(await page.locator(".sheet.fb").count() === 1, tag + "the Factbook opens from the card");
      await page.mouse.click(3, vp.height / 2); await page.waitForTimeout(200); ok(await page.locator("#layer .sheet").count() === 0 && await page.locator("#counterCard").isVisible(), tag + "closing the Factbook brings the counter-attack back");
      const pre = await page.evaluate(() => ({ trust: MidnightAgencyConfig.read().player.trust, board: __desk.state().cases[0].board.length }));
      await page.click("#counterSkip"); await page.waitForSelector("#counterResult");
      const post = await page.evaluate(() => ({ trust: MidnightAgencyConfig.read().player.trust, board: __desk.state().cases[0].board.length, st: __desk.state().cases[0].counter.status }));
      ok(post.st === "skipped" && post.trust === pre.trust && post.board === pre.board, tag + "Ask HQ costs nothing: no trust or clues lost");
      await page.click("#counterContinue"); await page.waitForTimeout(200);
      ok(await page.locator(".ring, #callVeil").count() === 0, tag + "still queued while the City Scene popup is up");
      await page.evaluate(() => __desk.setStage("map")); await page.waitForSelector(".ring, #callVeil", { timeout: 4000 });
      ok(await page.locator(".ring, #callVeil").count() >= 1 && await page.locator("#counterCard").count() === 0, tag + "the queued call rings once the popups are closed");
      await page.evaluate(() => document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()));
      // transit trigger: next stop (one per stop) -> advance, then send the partner
      await page.evaluate(() => { const c = __desk.state().cases[0]; c.progress = 1; const a = Object.values(__desk.state().agents)[0]; a.status = "idle"; a.assignment = null; a.stationPlaceId = c.route[1]; __desk.render(); __desk.startPlot(a.id, null); });
      await page.waitForSelector("#travelDock:not([hidden])"); await page.evaluate(() => { const c = __desk.state().cases[0]; __desk.pickDest(c.route[0]); }); await page.waitForTimeout(200); await page.click("#sendBtn");
      await page.waitForSelector("#counterCard"); ok(await page.evaluate(() => __desk.state().cases[0].counter.trigger === "transit"), tag + "setting off can trigger a counter-attack too");
      ok(await noOverflow(page), tag + "no overflow on the second card");
      await page.reload(); await page.waitForSelector(".cm-country"); await page.waitForTimeout(600);
      ok(await page.evaluate(() => { const c = __desk.state().cases[0]; return c.counterLog.length >= 1; }), tag + "counter-attack history survives a reload");
      await ctx.close(); }
  }
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ", { ctx, page } = await fresh(vp); await onScene(page); await page.waitForSelector("#sceneActions .sc-act");
    // City Scene = centered popup over the dimmed map
    const g = await page.evaluate(() => { const sc = document.getElementById("scene").getBoundingClientRect(), m = document.getElementById("map").getBoundingClientRect(), bd = getComputedStyle(document.querySelector(".desk"), "::before"); return { cx: (sc.left + sc.right) / 2, w: window.innerWidth, top: sc.top, bottom: sc.bottom, h: window.innerHeight, mapW: m.width, mapH: m.height, bg: bd.backgroundColor }; });
    ok(Math.abs(g.cx - g.w / 2) < g.w * 0.04 && g.bottom <= g.h && g.mapW >= g.w * 0.9 && g.mapH > 150 && /0\.55/.test(g.bg), tag + "City Scene is a centered popup over the full-width, dimmed map");
    const cb = await page.locator("#sceneClose").boundingBox(); ok(cb.width >= 44 && cb.height >= 44, tag + "the popup has a finger-sized close button");
    await page.click("#sceneClose"); await page.waitForTimeout(200); ok(await page.evaluate(() => __desk.view().stage === "map") && await page.locator("#scene").isHidden(), tag + "closing it leaves the map alone on screen");
    // side panel: collapsed toolbar over the map, board as a popup on demand
    ok(await page.locator("#sideTabs").isVisible() && await page.locator("#sideBody").isHidden() && await page.locator(".area-side .cand:visible").count() === 0, tag + "idle side-panel clutter is collapsed to a small toolbar");
    const tb = await page.evaluate(() => { const t = document.getElementById("sideTabs").getBoundingClientRect(); return { right: t.right, w: window.innerWidth, h: t.height }; }); ok(tb.right <= tb.w && tb.h < 80, tag + "the toolbar is compact (" + Math.round(tb.h) + "px) and on screen");
    await page.click('[data-tab="board"]'); await page.waitForSelector(".desk.side-open #sideBody");
    const sp = await page.evaluate(() => { const r = document.getElementById("sidePanel").getBoundingClientRect(); return { cx: (r.left + r.right) / 2, w: window.innerWidth, b: r.bottom, h: window.innerHeight }; });
    ok(Math.abs(sp.cx - sp.w / 2) < sp.w * 0.04 && sp.b <= sp.h && await page.locator("#sideBody").isVisible(), tag + "Clues opens as a centered popup " + JSON.stringify(sp));
    ok(await page.locator("#sideClose").isVisible(), tag + "with a Close button");
    await page.evaluate(() => { document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.click("#sideClose"); ok(await page.locator(".desk.side-open").count() === 0, tag + "Close puts it away");
    // opening the side panel while a scene is up replaces the scene (one popup at a time)
    await page.evaluate(() => __desk.setStage("scene")); await page.click('[data-tab="agents"]', { force: true }).catch(() => {}); await page.evaluate(() => { __desk.openSide("agents"); });
    ok(await page.evaluate(() => __desk.view().stage !== "scene" && document.querySelector(".desk").classList.contains("side-open")), tag + "popups never stack");
    await ctx.close();
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave12 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
