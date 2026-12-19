// Browser test for Wave 39. Pass 1: the Chief's call replaces "No open cases", clouds switch, Dev gate, dock. Pass 2: Sofia wink-out, vehicle rigs.
// NODE_PATH=$(npm root -g) node tests/wave39-e2e.js   (port 8183)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".webmanifest": "application/manifest+json" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8183);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const URL0 = "http://localhost:8183/player-dashboard.html";
(async () => {
  const b = await chromium.launch(); const errs = [], outside = [];
  for (const [vp, reduce] of [[{ width: 1280, height: 800 }, false], [{ width: 1024, height: 600 }, false], [{ width: 1280, height: 800 }, true]]) {
    const tag = vp.width + "x" + vp.height + (reduce ? " reduced-motion" : "") + ": ";
    const boot = async (query, player) => {
      const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block", reducedMotion: reduce ? "reduce" : "no-preference" }); const page = await ctx.newPage();
      page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
      page.on("request", r => { if (!/^(http:\/\/localhost:8183|data:|blob:)/.test(r.url()) && !/open-meteo|googleapis|gstatic/.test(r.url())) outside.push(r.url()); });
      await page.route(/open-meteo|googleapis/, r => r.abort());
      await page.addInitScript(() => { try { sessionStorage.setItem("midnight_agency_gate_v1", "dev"); } catch (e) {} });   // pass the passcode gate without ?dev=1
      await page.goto(URL0 + query); await page.waitForSelector(".cm-country");
      await page.evaluate(p => { MidnightAgencyConfig.writePlayer(p); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(n => n.remove()); }, player || { onboarded: true, stars: 1, solved: 1 });
      await page.waitForFunction(() => window.IsoLive && IsoLive.ready() && MapGeo.getLand && MapGeo.getLand(), null, { timeout: 15000 });
      return { ctx, page };
    };

    // ---------- Pass 1
    { const { ctx, page } = await boot("?speed=30&counter=0");
      await page.evaluate(() => { __desk.setStage("map"); __desk.render(); });
      await page.waitForSelector("#chiefOffer", { timeout: 8000 });
      const o = await page.evaluate(() => ({ text: document.body.innerText.includes("No open cases"), dev: !!document.getElementById("devBtn"), btns: [...document.querySelectorAll("#chiefOffer .btn")].map(x => x.textContent.trim()), busy: __desk.popupBusy(), setup: /Grown-up/i.test(document.body.innerText) }));
      ok(!o.text && o.btns.join() === "Answer,Later" && o.busy, tag + "the Chief's call replaces the No open cases card (" + o.btns.join("/") + ")");
      ok(!o.dev && !o.setup, tag + "no Dev button and no grown-up label in the default HUD");
      // Later: the case is filed into Case, Comms has one unread, no popup left behind
      await page.click("#chiefOfferLater"); await page.waitForTimeout(400);
      const l = await page.evaluate(() => { const nd = document.querySelector("#commsBtn .ndot"); return { offer: !!document.getElementById("chiefOffer"), cases: document.querySelectorAll("#caseBtn").length, unread: nd ? nd.textContent.trim() : "0", dots: document.querySelectorAll("#dock .ndot").length, busy: __desk.popupBusy() }; });
      ok(!l.offer && l.cases === 1 && l.unread === "1" && !l.busy, tag + "Later files the case under Case and leaves exactly one unread in Comms (" + JSON.stringify(l) + ")");
      await page.click("#commsBtn"); await page.waitForTimeout(300);
      const mail = await page.evaluate(() => { const t = document.getElementById("drawer") ? document.getElementById("drawer").innerText : document.body.innerText; return /New case file/.test(t); });
      ok(mail, tag + "the Chief's note is in Comms");
      await ctx.close(); }
    { const { ctx, page } = await boot("?speed=30&counter=0");
      await page.waitForSelector("#chiefOffer", { timeout: 8000 }); await page.click("#chiefOfferAnswer"); await page.waitForTimeout(600);
      ok(await page.evaluate(() => !!document.getElementById("caseBtn") && !document.getElementById("chiefOffer")), tag + "Answer opens the case the usual way");
      await ctx.close(); }
    { const { ctx, page } = await boot("?dev=1&speed=30&counter=0", { onboarded: true, stars: 1, solved: 1 });
      ok(await page.evaluate(() => !!document.getElementById("devBtn")), tag + "?dev=1 brings the Dev button back"); await ctx.close(); }

    // clouds: fewer and fainter, and the Settings switch turns them off and back on
    { const { ctx, page } = await boot("?speed=30&counter=0&layout=classic");
      const c0 = await page.evaluate(() => ({ n: __desk.mapFx().settings().clouds, op: MapFx.cloudOpacity(500), still: MapFx.cloudsOn() }));
      ok(c0.n <= 8 && c0.n >= 3 && c0.op <= 0.08 && c0.still, tag + "clouds are fewer and fainter (" + c0.n + " clouds, max opacity " + c0.op + ")");
      await page.evaluate(() => { document.getElementById("settingsBtn").click(); }); await page.waitForSelector("#setClouds");
      await page.click("#setClouds"); await page.waitForTimeout(300);
      const off = await page.evaluate(() => ({ n: __desk.mapFx().settings().clouds, drawn: document.querySelectorAll(".cm-cloud").length, pressed: document.getElementById("setClouds").getAttribute("aria-pressed") }));
      ok(off.n === 0 && off.drawn === 0 && off.pressed === "false", tag + "the Settings switch turns the clouds off (" + JSON.stringify(off) + ")");
      await page.click("#setClouds"); await page.waitForTimeout(300);
      ok(await page.evaluate(() => __desk.mapFx().settings().clouds > 0), tag + "and back on");
      await ctx.close(); }

    // ---------- Pass 2
    { const { ctx, page } = await boot("?speed=30&counter=0&layout=hq");
      await page.addInitScript(() => {});
      await page.waitForSelector("#chiefOffer", { timeout: 8000 }); await page.click("#chiefOfferLater"); await page.waitForTimeout(500);
      await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; __desk.setStage("map"); __desk.render();
        window.__cancels = 0; const wrap = (o, k) => { if (o && o[k]) { const f = o[k].bind(o); o[k] = function () { window.__cancels++; return f.apply(null, arguments); }; } }; wrap(window.VoicePlayer, "cancel"); wrap(window.speechSynthesis, "cancel"); });
      // Sofia's card frame: 4:5 portrait, teal rim, ink ring, and the window stays clear of the zoom controls
      const fr = await page.evaluate(() => { const w = document.getElementById("sofiaWin"), p = w.querySelector(".sofia-port"), card = w.querySelector(".hqsofia"), z = document.querySelector(".cm-zoom"), cs = getComputedStyle, r = e => e.getBoundingClientRect();
        return { hidden: w.hidden, ratio: r(p).width / r(p).height, rim: cs(card, "::before").backgroundColor, rimW: "2px", ring: cs(card).filter, chamfer: /polygon/.test(cs(card, "::after").clipPath), wr: r(w), zr: r(z), vw: innerWidth }; });
      ok(!fr.hidden && Math.abs(fr.ratio - 0.8) < 0.03, tag + "Sofia's portrait is 4:5 (" + fr.ratio.toFixed(2) + ")");
      ok(fr.rim === "rgb(45, 212, 191)" && fr.chamfer && /drop-shadow/.test(fr.ring), tag + "Sofia's card is a chamfered glass card with a teal rim (Wave 39.1)");
      ok(fr.wr.right < fr.zr.left - 8 && fr.wr.left >= 0, tag + "Sofia's window is clear of the right-hand controls (window right " + Math.round(fr.wr.right) + ", controls left " + Math.round(fr.zr.left) + ")");
      // the degraded tag never sits on her portrait
      const dg = await page.evaluate(() => { document.getElementById("roster").classList.add("comms-degraded"); const t = document.querySelector("#sofiaWin .r-comms"), p = document.querySelector("#sofiaWin .sofia-port"), a = t.getBoundingClientRect(), b = p.getBoundingClientRect(); const over = !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom); document.getElementById("roster").classList.remove("comms-degraded"); return { shown: a.width > 0, over }; });
      ok(dg.shown && !dg.over, tag + "the Comms degraded tag sits beside her portrait, not over it");
      // wink-out while she travels, voice untouched, back when she lands
      const c0 = await page.evaluate(() => window.__cancels);
      await page.evaluate(() => { const st = __desk.state(), ag = st.agents.sofia, c = st.cases.filter(x => x.status !== "solved")[0], now = Date.now(); ag.status = "traveling"; ag.assignment = { caseId: c.id, fromPlaceId: ag.stationPlaceId, toPlaceId: "tokyo", departureTime: now, arrivalTime: now + 600000, arrived: false, legs: [] }; __desk.render(); });
      const w1 = await page.evaluate(() => { const w = document.getElementById("sofiaWin"); return { wink: w.classList.contains("sofia-wink"), hidden: w.hidden }; });
      if (reduce) ok(w1.hidden && !w1.wink, tag + "reduced motion: her panel is simply gone while she travels"); else ok(w1.wink && !w1.hidden, tag + "her panel starts to wink out");
      await page.waitForTimeout(700);
      const w2 = await page.evaluate(() => { const w = document.getElementById("sofiaWin"); return { hidden: w.hidden, wink: w.classList.contains("sofia-wink"), disp: getComputedStyle(w).display }; });
      ok(w2.hidden && !w2.wink && w2.disp === "none", tag + "and is gone while she is in transit");
      await page.evaluate(() => { __desk.render(); __desk.render(); }); ok(await page.evaluate(() => document.getElementById("sofiaWin").hidden), tag + "re-renders do not bring her back mid-trip");
      ok((await page.evaluate(() => window.__cancels)) === c0, tag + "no voice or speech was cancelled by the wink-out");
      await page.evaluate(() => { const ag = __desk.state().agents.sofia; ag.status = "onScene"; ag.assignment.arrived = true; __desk.render(); });
      ok(await page.evaluate(() => !document.getElementById("sofiaWin").hidden), tag + "she is back when she lands");
      await ctx.close(); }

    // vehicle rigs: five of them, oriented along the arc, mirrored heading west, ink outlines and teal accents
    { const { ctx, page } = await boot("?speed=30&counter=0&layout=hq");
      await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });
      const rigs = [["bus", "bus"], ["ferry", "boat"], ["rail", "train"], ["flight", "plane"], ["charter", "jet"]];
      for (const [mode, name] of rigs) for (const dir of ["west", "east"]) {
        const r = await page.evaluate(([mode, name, dir]) => { const WF = WorldFactbook, AR = AgentRoster, from = dir === "west" ? "london" : "new-york", to = dir === "west" ? "new-york" : "london", fp = WF.findPlace(from), tp = WF.findPlace(to), q = AR.interpolate(fp, tp, 0.4);
          const kind = mode === "flight" || mode === "charter" ? "flight" : mode === "rail" ? "rail" : "ground";
          __desk.map().update({ agents: [{ id: "rigtest", lon: q.lon, lat: q.lat, status: "traveling", badge: "R", legIndex: 0, __legs: [{ fromPlaceId: from, toPlaceId: to, kind, modeId: mode }] }] });
          const g = document.querySelector('.cm-agent[data-agent="rigtest"] .cm-rig'), inn = g.firstChild, cs = getComputedStyle, body = inn.querySelector(".rig-body"), acc = inn.querySelector(".rig-accent, .rig-wave");
          return { on: g.getAttribute("class"), shapes: inn.children.length, tr: inn.getAttribute("transform") || "", bodyStroke: cs(body).stroke, bodyFill: cs(body).fill, acc: acc ? (cs(acc).fill !== "none" ? cs(acc).fill : cs(acc).stroke) : "", pe: cs(g).pointerEvents, shown: cs(g).display }; }, [mode, name, dir]);
        ok(/ on /.test(r.on) && r.on.includes("cm-rig-" + name) && r.shapes >= 3 && r.shown === "block", tag + name + " rig is drawn for a " + mode + " leg (" + dir + ")");
        ok(/^rotate\(-?[\d.]+\)/.test(r.tr) && (dir === "west") === /scale\(-1 1\)/.test(r.tr), tag + name + " heads " + dir + ": " + r.tr + (dir === "west" ? " is mirrored" : " is not mirrored"));
        ok(r.bodyStroke === "rgb(15, 23, 42)" && r.bodyFill === "rgb(244, 239, 226)" && r.acc === "rgb(45, 212, 191)" && r.pe === "none", tag + name + " has the #0F172A ink outline, parchment body, #2DD4BF accent and ignores taps");
      }
      // no leg, no rig
      const gone = await page.evaluate(() => { __desk.map().update({ agents: [{ id: "rigtest", lon: 0, lat: 51, status: "idle", badge: "R" }] }); return getComputedStyle(document.querySelector('.cm-agent[data-agent="rigtest"] .cm-rig')).display; });
      ok(gone === "none", tag + "an agent who is not travelling shows no rig");
      await ctx.close(); }

    // dock: five-plus-Security icons, no tray, no rings, one unread dot, static under reduced motion
    { const { ctx, page } = await boot("?speed=30&counter=0&layout=hq");
      await page.waitForSelector("#chiefOffer", { timeout: 8000 }); await page.click("#chiefOfferLater"); await page.waitForTimeout(300);
      await page.mouse.move(vp.width / 2, 8); await page.waitForTimeout(600);
      const d = await page.evaluate(() => { const dock = document.getElementById("dock"), bs = [...dock.querySelectorAll(".btn")], cs = getComputedStyle; return { ids: bs.map(x => x.id).join(), trayBg: cs(dock).backgroundColor, trayBorder: cs(dock).borderTopWidth, ring: bs.every(x => cs(x).borderTopWidth === "0px" && cs(x).backgroundColor === "rgba(0, 0, 0, 0)" && cs(x).boxShadow === "none"), dots: dock.querySelectorAll(".ndot").length, still: bs.map(x => cs(x.firstElementChild).transitionDuration) }; });
      ok(/caseBtn/.test(d.ids) && /commsBtn/.test(d.ids) && /factbookBtn/.test(d.ids) && /labsBtn/.test(d.ids) && /settingsBtn/.test(d.ids), tag + "the dock has Case, Comms, Factbook, Labs and Settings (" + d.ids + ")");
      ok(d.ring && d.trayBg === "rgba(0, 0, 0, 0)" && d.trayBorder === "0px", tag + "no tray and no ring around any dock icon");
      ok(d.dots === 1, tag + "one unread dot in the dock (" + d.dots + ")");
      if (reduce) ok(d.still.every(t => /^0s/.test(t) || t === "0s"), tag + "reduced motion: dock icons do not animate (" + d.still.join(" ") + ")");
      await ctx.close(); }
  }
  ok(errs.length === 0, "no console or page errors: " + errs.slice(0, 3).join(" | "));
  ok(outside.length === 0, "no requests leave the page: " + outside.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave39-e2e.js: " + n + " assertions passed");
})().catch(e => { console.error(e); process.exit(1); });
