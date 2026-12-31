// Browser test: map zoom tiers + island rings, Time Zones layer, Western Sahara tap, and the Pizza Parlour phone microphone.
// NODE_PATH=$(npm root -g) node tests/map-parlour-e2e.js   (serves :8139)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const T = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8139);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const U = "http://localhost:8139/", KEY = "midnight_agency_config_v1";
// a stand-in for the browser's speech engine: says whatever window.__say is, or fails with window.__fail
const FAKE_REC = `delete window.SpeechRecognition; window.__recStarts = 0; window.__recAborts = 0;
  window.webkitSpeechRecognition = function () { var s = this; s.start = function () { window.__recStarts++; setTimeout(function () {
    if (window.__fail) { s.onerror && s.onerror({ error: window.__fail }); return; }
    if (window.__say == null) { s.onend && s.onend(); return; }
    var alt = [{ transcript: window.__say }]; s.onresult && s.onresult({ resultIndex: 0, results: [Object.assign([alt[0]], { isFinal: true })] }); setTimeout(function () { s.onend && s.onend(); }, 30); }, 60); }; s.abort = function () { window.__recAborts++; }; s.stop = s.abort; };`;
(async () => {
  const b = await chromium.launch();
  const mk = async (vp, init) => { const ctx = await b.newContext({ viewport: vp, hasTouch: true }); const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); await page.route(/open-meteo|fonts\.g/, r => r.abort()); if (init) await page.addInitScript(init); return { ctx, page, errs }; };
  const desk = async vp => { const c = await mk(vp); await c.page.goto(U + "midnight-agency-passcode.html"); await c.page.evaluate(k => localStorage.setItem(k, JSON.stringify({ player: { passCode: "4321", onboarded: true, stars: 3, trust: 3 } })), KEY); await c.page.goto(U + "player-dashboard.html?dev=1&layout=classic&speed=30"); await c.page.waitForSelector(".seg button"); await c.page.waitForFunction(() => window.__desk && __desk.map() && document.querySelectorAll(".cm-city").length > 10 && document.querySelectorAll(".cm-country").length > 100, null, { timeout: 15000 }); return c; };

  // ---------- 1. zoom tiers: small cities only appear when zoomed in, and only then get SVG nodes
  let { ctx, page, errs } = await desk({ width: 1280, height: 800 });
  await page.evaluate(() => { CaseEngine.setScope(__desk.state(), null); __desk.map().home(); }); await page.waitForTimeout(250);
  const count = () => page.evaluate(() => ({ dom: document.querySelectorAll(".cm-cities .cm-city").length / 3, shown: [...document.querySelectorAll(".cm-cities > g:nth-child(2) .cm-city:not(.cm-off)")].length }));
  const world = await count(); const rows = await page.evaluate(() => MapCities.rows().length);
  ok(rows >= 500 && world.shown <= 60, "world view shows only the big picture: " + world.shown + " of " + rows); ok(world.dom < rows * 0.6, "small cities have no nodes yet (lean on a tablet): " + world.dom + " nodes for " + rows + " cities");
  await page.evaluate(() => __desk.map().focusPlace(__desk.state ? "c-ma-fes" : "")); await page.evaluate(() => { const m = __desk.map(); for (let i = 0; i < 8; i++) m.zoomBy(0.6); });
  await page.waitForFunction(() => __desk.map().view().w <= 100, null, { timeout: 5000 });
  await page.waitForFunction(n => document.querySelectorAll(".cm-cities .cm-city").length / 3 >= n * 0.9, rows, { timeout: 10000 }); const close = await count(); ok(close.dom > world.dom && close.dom >= rows * 0.9, "zooming in builds the small-city nodes: " + world.dom + " -> " + close.dom);
  ok(await page.evaluate(() => document.querySelectorAll(".cm-city:not(.cm-off)").length) > 0, "some cities are shown at close zoom");
  const tier4 = await page.evaluate(() => { const rowsT4 = MapCities.rows().filter(r => r.t === 4).map(r => r.id); return rowsT4.length; }); ok(tier4 > 250, "tier 4 data present: " + tier4);
  await page.evaluate(() => __desk.map().home()); await page.waitForTimeout(250); ok((await count()).shown <= 60, "zooming back out hides them again");
  // ---------- 2. small island and microstate capitals are ringed
  await page.evaluate(() => { const m = __desk.map(); for (let i = 0; i < 3; i++) m.zoomBy(0.75); }); await page.waitForTimeout(250);
  const isl = await page.evaluate(() => { const g = document.querySelector(".cm-cities > g:nth-child(2)"); const all = [...g.querySelectorAll(".cm-city.cm-isl")], vis = all.filter(x => !x.classList.contains("cm-off")); const h = vis[0] && vis[0].querySelector(".cm-halo"), d = vis[0] && vis[0].querySelector(".cm-cdot"); const cs = h && getComputedStyle(h), ds = d && getComputedStyle(d); return { built: all.length, vis: vis.length, halo: !!h, hr: h && +h.getAttribute("r"), dr: d && +d.getAttribute("r"), stroke: cs && cs.stroke, sw: cs && parseFloat(cs.strokeWidth), dstroke: ds && ds.stroke, dsw: ds && parseFloat(ds.strokeWidth), pe: cs && cs.pointerEvents, label: vis[0] && vis[0].textContent }; });
  ok(isl.built >= 20, "island capitals have markers: " + isl.built); ok(isl.vis >= 1 && isl.halo, "some ringed island capitals show at mid zoom: " + isl.vis); ok(isl.hr > isl.dr && isl.hr < 7, "the ring is only a little bigger than the dot, and thinner than before: " + isl.hr + " vs " + isl.dr); ok(isl.sw >= 1 && isl.stroke !== "none", "ring has a visible stroke: " + isl.sw + " " + isl.stroke); ok(isl.dsw >= 0.8 && /255, 255, 255/.test(isl.dstroke), "island dot has a white outline: " + isl.dstroke); ok(isl.pe === "none", "the ring never blocks a tap");
  ok(await page.evaluate(() => document.querySelectorAll(".cm-cities .cm-city:not(.cm-isl) .cm-halo").length) === 0, "ordinary cities have no ring");
  // marker sizes follow zoom: pins shrink as you zoom in (they scale with the view)
  const sc = async () => page.evaluate(() => { const t = document.querySelector(".cm-cities > g:nth-child(2) .cm-city > g").getAttribute("transform"); return +/scale\(([\d.]+)\)/.exec(t)[1]; });
  await page.evaluate(() => __desk.map().home()); await page.waitForTimeout(100); const s1 = await sc(); await page.evaluate(() => __desk.map().zoomBy(0.4)); await page.waitForTimeout(100); const s2 = await sc(); ok(s1 > s2 && s2 >= 0.3, "markers scale with zoom: " + s1 + " -> " + s2);
  ok(errs.length === 0, "no errors: " + errs.join("|"));

  // ---------- 3. Western Sahara is its own tappable country
  await page.evaluate(() => __desk.map().home()); await page.waitForTimeout(100);
  const eh = await page.evaluate(() => { const svg = document.querySelector(".cmap svg"), m = __desk.map(); const p = MapGeo.project(-13, 25), el = document.querySelector('.cm-land > g:nth-child(2) .cm-country[data-iso="EH"]'); return { has: !!el, svgPt: p }; });
  ok(eh.has, "Western Sahara has its own country shape on the map");
  await page.evaluate(() => { const m = __desk.map(); m.focusPlace("c-eh-laayoune"); m.zoomBy(0.35); }); await page.waitForTimeout(400);
  const pt = await page.evaluate(() => { const svg = document.querySelector(".cmap svg"), r = svg.getBoundingClientRect(), v = __desk.map().view(), sc = Math.min(r.width / v.w, r.height / v.h), ox = (r.width - v.w * sc) / 2, oy = (r.height - v.h * sc) / 2, seen = {}; let found = null;
    for (let lon = -14; lon <= -9.4; lon += 0.4) for (let lat = 24; lat <= 27.4; lat += 0.4) { if (lon > -12 && lat < 26.2) continue; if (lon < -13.4 && lat > 25.4) continue; const P = MapGeo.project(lon, lat); let x = P[0]; while (x < v.x) x += 720; while (x > v.x + 720) x -= 720; const px = r.left + ox + (x - v.x) * sc, py = r.top + oy + (P[1] - v.y) * sc; if (px < r.left || px > r.right || py < r.top || py > r.bottom) continue; const t = document.elementFromPoint(px, py), iso = t && t.getAttribute("data-iso"); if (iso) seen[iso] = (seen[iso] || 0) + 1; else { const w = t ? t.tagName + "." + (t.getAttribute("class") || "") + "@" + (t.closest("[data-place]") ? t.closest("[data-place]").getAttribute("data-place") + ":" + t.closest("g[transform]").getAttribute("transform") + "/" + t.parentNode.getAttribute("transform") : "") : "none"; seen["~" + w] = (seen["~" + w] || 0) + 1; } if (iso === "EH" && !found) found = { px, py }; }
    return { px: found && found.px, py: found && found.py, seen }; });
  ok(pt.px && pt.seen.EH >= 5 && !pt.seen.MA && !pt.seen.MR, "taps inside Western Sahara land on EH, never on Morocco: " + JSON.stringify(pt.seen));
  await page.mouse.click(pt.px, pt.py); await page.waitForSelector(".sheet", { timeout: 5000 }).catch(() => {}); ok(/Western Sahara/.test(await page.evaluate(() => document.body.innerText)), "tapping it opens the Western Sahara Factbook entry");
  ok(errs.length === 0, "no errors after tapping EH: " + errs.join("|")); await ctx.close();

  // ---------- 4. Time Zones layer (large map)
  ({ ctx, page, errs } = await desk({ width: 1280, height: 800 }));
  await page.evaluate(() => { CaseEngine.setScope(__desk.state(), null); __desk.map().home(); }); await page.waitForTimeout(250);
  const tzSel = ".cm-tz > g:nth-child(2)";
  ok(await page.locator(".cm-tzbtn").count() === 1 && (await page.locator(".cm-tzbtn").getAttribute("aria-pressed")) === "false", "a Time Zones button exists, off by default");
  const bb = await page.locator(".cm-tzbtn").boundingBox(); ok(bb.width >= 44 && bb.height >= 44, "button is 44px+: " + bb.width + "x" + bb.height);
  ok(await page.evaluate(s => document.querySelector(s).children.length, tzSel) === 0, "default map is clean: nothing drawn for time zones");
  await page.waitForFunction(() => Timezones.loaded()); await page.locator(".cm-tzbtn").tap(); await page.waitForSelector(tzSel + " .cm-tzlbl");
  ok((await page.locator(".cm-tzbtn").getAttribute("aria-pressed")) === "true", "button shows it is on");
  const tz = await page.evaluate(s => { const g = document.querySelector(s), labels = [...g.querySelectorAll(".cm-tzlbl")].map(x => x.querySelector("text").textContent); return { n: labels.length, labels, bands: g.querySelectorAll(".cm-tzband").length, lines: g.querySelectorAll(".cm-tzline").length, odd: g.querySelectorAll(".cm-tzoddl").length }; }, tzSel);
  ok(tz.bands === 24 && tz.lines >= 24, "24 hour bands with lines: " + tz.bands + "/" + tz.lines); ok(["UTC+0", "UTC+1", "UTC-5", "UTC+9"].every(l => tz.labels.includes(l)), "hour labels present"); ok(tz.labels.includes("UTC+5:30") && tz.labels.includes("UTC+5:45"), "odd offsets from the time zone data (India, Nepal) get their own labels"); ok(tz.odd >= 4, "odd offsets are marked: " + tz.odd);
  const top = await page.evaluate(() => { const host = document.querySelector(".cmap").getBoundingClientRect(); const l = [...document.querySelectorAll(".cm-tz > g:nth-child(2) .cm-tzlbl:not(.cm-tzoddl)")].map(x => x.getBoundingClientRect()); const vis = l.filter(r => r.left >= host.left && r.right <= host.right); return { n: vis.length, maxTop: Math.max.apply(null, vis.map(r => r.top - host.top)), minTop: Math.min.apply(null, vis.map(r => r.top - host.top)) }; });
  ok(top.n >= 20 && top.minTop >= -2 && top.maxTop - top.minTop <= 4 && top.maxTop < 40, "labels sit along the top edge of the map: " + top.minTop.toFixed(0) + ".." + top.maxTop.toFixed(0));
  await page.evaluate(() => { const m = __desk.map(); m.zoomBy(0.4); }); await page.waitForTimeout(150);
  const top2 = await page.evaluate(() => { const host = document.querySelector(".cmap").getBoundingClientRect(); const l = [...document.querySelectorAll(".cm-tz > g .cm-tzlbl:not(.cm-tzoddl)")].map(x => x.getBoundingClientRect()).filter(r => r.left >= host.left && r.right <= host.right); return { n: l.length, maxTop: Math.max.apply(null, l.map(r => r.top - host.top)) }; });
  ok(top2.n >= 2 && top2.maxTop < 40, "after zooming in the labels stay on the top edge: " + top2.n + " / " + top2.maxTop.toFixed(0));
  ok(await page.evaluate(() => { const l = document.querySelector(".cm-tz .cm-tzlbl text"); return getComputedStyle(l).pointerEvents === "none" && getComputedStyle(document.querySelector(".cm-tz")).pointerEvents === "none"; }), "the layer never takes a tap");
  await page.evaluate(() => __desk.map().home()); await page.waitForTimeout(100);
  const clock = await page.evaluate(() => { const g = [...document.querySelectorAll(".cm-tz > g:nth-child(2) .cm-tzlbl")].find(x => x.querySelector("text").textContent === "UTC+0"); return g.querySelector(".cm-tzclock").textContent; }); const utc = await page.evaluate(() => { const d = new Date(); return ("0" + d.getUTCHours()).slice(-2) + ":" + ("0" + d.getUTCMinutes()).slice(-2); }); const h12 = (parseInt(clock) % 12) + (/PM$/.test(clock) ? 12 : 0); ok(/^\d{1,2}:\d\d (AM|PM)$/.test(clock) && Math.min(Math.abs(h12 - parseInt(utc)), 24 - Math.abs(h12 - parseInt(utc))) <= 1, "each label shows the clock for that zone: " + clock + " vs " + utc);
  await page.locator(".cm-tzbtn").tap(); await page.waitForTimeout(100); ok(await page.evaluate(s => document.querySelector(s).children.length, tzSel) === 0 && (await page.locator(".cm-tzbtn").getAttribute("aria-pressed")) === "false", "turning it off clears the layer");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();
  // time zone data missing: the layer still draws the plain hour bands
  ({ ctx, page, errs } = await mk({ width: 1280, height: 800 })); await page.route(/timezones\.json/, r => r.abort()); await page.goto(U + "midnight-agency-passcode.html"); await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ player: { passCode: "4321", onboarded: true, stars: 3, trust: 3 } })), KEY); await page.goto(U + "player-dashboard.html?dev=1&layout=classic&speed=30"); await page.waitForSelector(".cm-tzbtn", { timeout: 15000 });
  await page.locator(".cm-tzbtn").tap(); await page.waitForSelector(tzSel + " .cm-tzlbl"); ok(await page.evaluate(s => document.querySelector(s).querySelectorAll(".cm-tzband").length, tzSel) === 24, "without the time zone file the layer still shows the 24 hour bands"); ok(errs.length === 0, "no errors without the file: " + errs.join("|")); await ctx.close();

  // ---------- 5. Pizza Parlour phone: microphone
  const parlour = async (init, vp) => { const c = await mk(vp || { width: 1280, height: 800 }, "window.speechSynthesis && Object.defineProperty(window,'speechSynthesis',{value:undefined,configurable:true});" + (init || "")); await c.page.goto(U + "index.html"); await c.page.waitForSelector("#callBtn"); return c; };
  const openCall = async page => { await page.evaluate(() => AgencyVoice.openPhoneModal("waitress", "normal")); await page.waitForSelector("#avPhoneModal.open"); };
  // 5a. supported: a big Speak button, listens after the greeting, and the order lands in the cart
  ({ ctx, page, errs } = await parlour(FAKE_REC + "window.__say='a large pepperoni and a pop';"));
  await page.locator("#callBtn").tap(); await page.waitForSelector("#avPhoneModal.open"); const mic = page.locator("#phMic"); ok(await mic.isVisible(), "Speak button is on the phone"); ok(await mic.isDisabled(), "it waits until a call is connected");
  let mb = await mic.boundingBox(); ok(mb.width >= 44 && mb.height >= 44, "Speak is 44px+: " + Math.round(mb.width) + "x" + Math.round(mb.height)); ok(/Speak/.test(await mic.innerText()), "it says Speak in words");
  await page.evaluate(() => AgencyVoice.closePhoneModal(false)); await openCall(page);
  await page.waitForFunction(() => window.__recStarts >= 1, null, { timeout: 15000 }); ok(true, "after the greeting the phone starts listening on its own");
  await page.waitForFunction(() => /Added/.test(document.getElementById("phHeard").textContent), null, { timeout: 8000 });
  const heard = await page.locator("#phHeard").innerText(); ok(/You said: "a large pepperoni and a pop"/.test(heard) && /Pepperoni Classic/.test(heard) && /Pop/.test(heard), "phone shows what it heard and what it added: " + heard);
  ok((await page.locator("#q_pep").innerText()) === "1" && (await page.locator("#q_pop").innerText()) === "1", "the order is in the cart"); ok((await page.locator("#p_pep").innerText()) === "$18.99", "'large' picked the large size");
  ok(!(await page.locator("#phMic").isDisabled()) && !/Listening/.test(await mic.innerText()), "Speak is ready again for more");
  await page.evaluate(() => { window.__say = "and wings and olives please"; }); await mic.tap(); await page.waitForFunction(() => /Chicken Wings/.test(document.getElementById("phHeard").textContent), null, { timeout: 8000 });
  ok((await page.locator("#q_wg").innerText()) === "1" && (await page.locator("#t_top_olives").getAttribute("aria-pressed")) === "true", "tapping Speak adds more: wings and an olive topping");
  await page.evaluate(() => { window.__say = "blah blah"; }); await mic.tap(); await page.waitForFunction(() => /did not catch/.test(document.getElementById("phHeard").textContent), null, { timeout: 8000 }); ok(/You said: "blah blah"/.test(await page.locator("#phHeard").innerText()), "unrecognised words get a plain 'try again'");
  await page.evaluate(() => { window.__say = "goodbye"; }); await mic.tap(); await page.waitForFunction(() => !document.getElementById("avPhoneModal").classList.contains("open"), null, { timeout: 8000 }); ok(true, "saying goodbye hangs up");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();
  // 5b. microphone blocked
  ({ ctx, page, errs } = await parlour(FAKE_REC + "window.__fail='not-allowed';")); await openCall(page); await page.waitForFunction(() => /microphone is blocked/.test(document.getElementById("phHeard").textContent), null, { timeout: 15000 });
  ok(/hang up and tap the menu/.test(await page.locator("#phHeard").innerText()), "blocked microphone: plain message pointing to the menu"); ok(!(await page.locator("#phMic").isDisabled()), "Speak stays tappable to try again"); await ctx.close();
  // 5c. not supported at all
  ({ ctx, page, errs } = await parlour("delete window.webkitSpeechRecognition; delete window.SpeechRecognition;")); await openCall(page);
  await page.waitForFunction(() => /not on this tablet/.test(document.getElementById("phHeard").textContent), null, { timeout: 15000 }); ok(true, "unsupported: says so in #phHeard");
  await page.locator("#phMic").tap(); ok(/not on this tablet/.test(await page.locator("#phHeard").innerText()), "tapping Speak explains again instead of doing nothing");
  await page.locator("#phHangup").tap(); ok(await page.locator("#phMic").isDisabled(), "hanging up switches the mic off"); ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();
  // 5d. hang up while listening stops the recogniser; and the real dial path ends up listening too
  ({ ctx, page, errs } = await parlour(FAKE_REC.replace("}, 60);", "}, 6000);") + "window.__say='pepperoni'; Math.random=function(){return 0.5};")); await openCall(page); await page.waitForFunction(() => window.__recStarts >= 1, null, { timeout: 15000 });
  ok(/Listening/.test(await page.locator("#phMic").innerText()) && (await page.locator("#phMic").getAttribute("class")).includes("listening"), "while listening the button says so"); await page.locator("#phHangup").tap(); await page.waitForTimeout(150);
  ok((await page.evaluate(() => window.__recAborts)) >= 1, "hanging up stops the microphone"); ok(await page.locator("#phMic").isDisabled(), "mic is off after hang-up"); await ctx.close();
  ({ ctx, page, errs } = await parlour(FAKE_REC + "window.__say='margherita'; Math.random=function(){return 0.99};")); await page.locator("#callBtn").tap(); await page.locator("#phCall").tap();
  await page.waitForFunction(() => /Added/.test(document.getElementById("phHeard").textContent), null, { timeout: 60000 }); ok((await page.locator("#q_marg").innerText()) === "1", "dial the number for real: greeting, then it listens, then the order is taken"); ok(errs.length === 0, "no errors on the full call: " + errs.join("|")); await ctx.close();
  // 5e. short screen: Speak reachable and not covered
  ({ ctx, page, errs } = await parlour(FAKE_REC + "window.__say=null;", { width: 1024, height: 520 })); await openCall(page); await page.locator("#phMic").scrollIntoViewIfNeeded();
  const m5 = await page.evaluate(() => { const e = document.getElementById("phMic"), r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { ok: e === t || e.contains(t), h: r.height, top: r.top, bottom: r.bottom, vh: innerHeight, sw: document.documentElement.scrollWidth, w: innerWidth }; });
  ok(m5.ok && m5.h >= 44 && m5.top >= 0 && m5.bottom <= m5.vh + 1 && m5.sw <= m5.w + 1, "1024x520: Speak is whole, uncovered and 44px+"); await ctx.close();

  await b.close(); srv.close(); console.log("map + parlour e2e: " + n + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
