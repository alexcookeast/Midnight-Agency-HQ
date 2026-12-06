// Browser test: briefing gate, live vs recorded waveform, deep zoom + island markers, city hero card.
// NODE_PATH=$(npm root -g) node tests/playtest-pass-e2e.js   (serves :8139)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const T = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8139);
let n = 0; const ok = (c, m) => { assert(c, m); n++; }; const U = "http://localhost:8139/", KEY = "midnight_agency_config_v1";
const NOREC = "delete window.SpeechRecognition; delete window.webkitSpeechRecognition;";
(async () => {
  const b = await chromium.launch();
  const mk = async (init, vp) => { const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 800 }, hasTouch: true }); const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); await page.route(/open-meteo|fonts\.g/, r => r.abort()); if (init) await page.addInitScript(init); return { ctx, page, errs }; };
  const open = async (player, init, vp) => { const c = await mk(init, vp); await c.page.goto(U + "midnight-agency-passcode.html"); await c.page.evaluate(([k, p]) => localStorage.setItem(k, JSON.stringify({ player: p })), [KEY, player]); await c.page.goto(U + "player-dashboard.html?dev=1&layout=classic&speed=30"); await c.page.waitForSelector(".seg button"); return c; };

  // ---------- 1. the briefing gate
  let { ctx, page, errs } = await open({ passCode: "4321", realName: "Maya Chen" }, NOREC);
  await page.waitForSelector("#obRing"); await page.locator("#obRing button").last().tap().catch(() => {}); await page.evaluate(() => document.getElementById("obRing") && document.getElementById("obRing").remove());   // dismiss the ring without answering
  const cases0 = () => page.evaluate(() => window.__desk.state().cases.length);
  await page.click("text=Take a new case"); await page.waitForSelector("#obGate"); ok(/Chief is waiting/.test(await page.locator("#obGate").innerText()) && (await cases0()) === 0, "dismissing the call does not let you take a case: the gate asks first");
  for (const sel of ["#gateCall", "#gateSkip"]) { const bx = await page.locator(sel).boundingBox(); ok(bx.height >= 43.5, sel + " is 44px+"); }
  await page.locator("#gateSkip").tap(); await page.waitForSelector("#gateSkipYes"); ok(/Skip the briefing\?/.test(await page.locator("#obGate").innerText()) && (await cases0()) === 0, "skipping asks you to confirm"); ok(!(await page.evaluate(() => MidnightAgencyConfig.read().player.onboarded)), "still not onboarded after one tap");
  await page.locator("#gateBack").tap(); await page.waitForSelector("#gateCall"); ok(true, "Go back returns to the choice");
  await page.locator("#gateCall").tap(); await page.waitForSelector("#obWelcome, #obRing, .callveil", { timeout: 8000 }); ok((await cases0()) === 0, "'Take the Chief's call' starts the briefing, no case yet"); await ctx.close();
  ({ ctx, page, errs } = await open({ passCode: "4321", realName: "Maya Chen" }, NOREC));
  await page.waitForSelector("#obRing"); await page.evaluate(() => document.getElementById("obRing").remove()); await page.click("text=Take a new case"); await page.waitForSelector("#gateSkip"); await page.locator("#gateSkip").tap(); await page.locator("#gateSkipYes").tap();
  await page.waitForFunction(() => window.__desk.state().cases.length === 1); ok(await page.evaluate(() => MidnightAgencyConfig.read().player.onboarded === true), "explicit skip marks you onboarded and the case starts"); ok(!(await page.locator("#obGate").count()), "gate closes");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();
  // someone who finished the briefing is never gated
  ({ ctx, page, errs } = await open({ passCode: "4321", onboarded: true, stars: 2 }, NOREC)); await page.click("text=Take a new case"); await page.waitForSelector(".cm-country"); ok(!(await page.locator("#obGate").count()), "no gate after the briefing"); await ctx.close();

  // ---------- 2. waveform: flat until speech starts for live calls; recorded ones are drawn up front
  const FAKE = `window.__t0=0; window.SpeechSynthesisUtterance=function(t){this.text=t}; Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{cancel(){},getVoices(){return [{name:"Google US English",lang:"en-US"}]},speak(u){ setTimeout(()=>u.onstart&&u.onstart(),2600); setTimeout(()=>u.onend&&u.onend(),5200); }}});`;
  ({ ctx, page, errs } = await open({ passCode: "4321", onboarded: true, stars: 2 }, FAKE + NOREC));
  await page.evaluate(() => { for (const id of ["wLive", "wRec"]) { const c = document.createElement("canvas"); c.id = id; c.style.cssText = "position:fixed;left:10px;width:300px;height:60px;z-index:99999;" + (id === "wLive" ? "top:10px" : "top:90px"); document.body.appendChild(c); } });
  const stats = id => page.evaluate(id => { const c = document.getElementById(id), g = c.getContext("2d"), d = g.getImageData(0, 0, c.width, c.height).data, cols = Math.floor(c.width / 5); let heights = new Set(), lit = 0; for (let i = 0; i < cols; i++) { let h = 0, hot = false; for (let y = 0; y < c.height; y++) { const o = (y * c.width + i * 5 + 1) * 4; if (d[o + 3] > 0) { h++; if (d[o + 1] > 200) hot = true; } } heights.add(h); if (hot) lit++; } return { distinct: heights.size, lit }; }, id);
  await page.evaluate(() => { CommsAudio.play({ id: "live1", body: "Agent reporting in. All quiet at the station, and the market opens soon." }, { canvas: document.getElementById("wLive"), mode: "live" }); });
  await page.waitForTimeout(1200); let live = await stats("wLive"); ok(live.distinct === 1 && live.lit === 0, "live call before any speech: a flat idle line (" + live.distinct + " heights, " + live.lit + " lit)");
  await page.waitForTimeout(2600); live = await stats("wLive"); ok(live.distinct > 2 && live.lit > 0, "once speech starts the waveform moves (" + live.distinct + " heights)");
  await page.evaluate(() => CommsAudio.stop());
  await page.evaluate(() => { CommsAudio.play({ id: "vm1", body: "Hi, you have reached the Chief's voicemail. Please leave a message after the tone." }, { canvas: document.getElementById("wRec") }); });
  await page.waitForTimeout(500); const rec = await stats("wRec"); ok(rec.distinct > 4, "a recorded message shows its whole waveform up front (" + rec.distinct + " heights)");
  await page.evaluate(() => CommsAudio.stop()); ok(errs.length === 0, "no errors: " + errs.join("|"));
  // in the real call sheet the canvas is live
  await page.evaluate(() => { const c = [...document.querySelectorAll("canvas")]; c.forEach(x => x.remove()); });
  const src = fs.readFileSync(path.join(root, "js/call-ui.js"), "utf8"); ok(/mode: "live"/.test(src), "phone calls ask for the live waveform");
  const dsrc = fs.readFileSync(path.join(root, "js/command-desk.js"), "utf8"); ok(!/mode: "live"/.test(dsrc), "voicemail keeps the recorded waveform"); await ctx.close();

  // ---------- 3. deeper zoom, smaller island markers
  ({ ctx, page, errs } = await open({ passCode: "4321", onboarded: true, stars: 2 }, NOREC)); await page.waitForSelector(".cm-country"); await page.waitForFunction(() => document.querySelectorAll(".cm-city").length > 100);
  await page.evaluate(() => { CaseEngine.setScope(__desk.state(), null); __desk.map().home(); }); await page.waitForTimeout(250);
  const vw = () => page.evaluate(() => { const s = document.querySelector("#map svg"); return s.viewBox.baseVal.width; });
  const w0 = await vw(); const ringAt = () => page.evaluate(() => { const g = document.querySelector(".cm-cities > g:nth-child(2)"), v = [...g.querySelectorAll(".cm-city.cm-isl")].filter(x => !x.classList.contains("cm-off"))[0]; return v ? { h: +v.querySelector(".cm-halo").getAttribute("r"), d: +v.querySelector(".cm-cdot").getAttribute("r"), tf: v.querySelector("g") ? v.querySelector("g").getAttribute("transform") : "" } : null; });
  await page.evaluate(() => { for (let i = 0; i < 4; i++) __desk.map().zoomBy(0.7); }); await page.waitForTimeout(300); const mid = await ringAt(), wm = await vw();
  await page.evaluate(() => { for (let i = 0; i < 12; i++) __desk.map().zoomBy(0.7); }); await page.waitForTimeout(300); const wd = await vw();
  ok(wd < 30 && w0 / wd > 25, "much deeper zoom than before: view width " + Math.round(w0) + " -> " + wd.toFixed(1) + " (was limited to about 90)");
  const deepIsl = await page.evaluate(() => { const all = [...document.querySelectorAll(".cm-cities > g:nth-child(2) .cm-city.cm-isl")].filter(x => !x.classList.contains("cm-off")); return all.length ? { h: +all[0].querySelector(".cm-halo").getAttribute("r"), d: +all[0].querySelector(".cm-cdot").getAttribute("r"), n: all.length } : null; });
  ok(mid && mid.h < 6.01 && (!deepIsl || deepIsl.h < mid.h), "island ring shrinks as you zoom in: mid " + (mid && mid.h) + " -> deep " + (deepIsl && deepIsl.h)); ok(!deepIsl || deepIsl.h <= 2.2 && deepIsl.d < 3, "at the deepest zoom the ring and dot are small: " + JSON.stringify(deepIsl));
  const tap = await page.evaluate(() => { const hit = [...document.querySelectorAll(".cm-cities > g:nth-child(2) .cm-city:not(.cm-off) .cm-hit")][0]; if (!hit) return null; return +hit.getAttribute("r"); }); ok(tap === null || tap >= 14, "the tap area stays big while the drawn marker shrinks: " + tap);
  await page.evaluate(() => __desk.map().home()); await page.waitForTimeout(300); ok(Math.abs((await vw()) - w0) < 1, "Home still resets the view");
  // ---------- 4. city hero on the place card
  await page.evaluate(() => { const p = WorldFactbook.findPlace("london"); __desk.map().focusPlace(p.id); __desk.map().selectPlace(p.id); }); await page.waitForSelector(".cc-hero .ph-city, .cc-hero img.photo");
  const hero = await page.locator(".cc-hero").innerHTML(); ok(/London/.test(hero) && hero.length < 9000 && !/NaN/.test(hero), "the place card shows a city picture slot (photo or clean placeholder) (" + hero.length + " bytes)");
  const hb = await page.locator(".cc-hero").boundingBox(); ok(hb.height > 40 && hb.height <= 125, "hero height is modest: " + Math.round(hb.height));
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();
  await b.close(); srv.close(); console.log("playtest-pass e2e: " + n + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
