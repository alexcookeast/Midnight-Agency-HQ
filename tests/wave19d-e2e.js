// Browser test for Wave 19 slice D: Cast Studio in the GM Suite, and custom portraits / voice in the game.
// NODE_PATH=$(npm root -g) node tests/wave19d-e2e.js   (port 8151)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8151);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const PIC = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEElEQVR4nGP4z8DwHwyBNABKvAv5wTXUVQAAAABJRU5ErkJggg==";
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    // ---------- GM Suite ----------
    let ctx = await b.newContext({ viewport: vp, serviceWorkers: "block" }), page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + e.message)); page.on("console", m => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errs.push(tag + m.text()); });
    await page.goto("http://localhost:8151/gm-suite/midnight-agency-backend.html");
    await page.fill("#gmLoginUser", "GM"); await page.fill("#gmLoginCode", "MIDNIGHT-GM"); await page.fill("#gmClearanceCode", "MIDNIGHT-GM"); await page.click("#gmUnlockBtn"); await page.waitForSelector("#gmApp:not(.locked)");
    ok(await page.locator("#castPanel").isVisible() && await page.locator('[data-cast=chief]').count() === 1 && await page.locator('[data-cast=sofia]').count() === 1, tag + "Cast Studio has Chief and Sofia tabs");
    ok(await page.locator("#castMount [data-mood]").count() === 4, tag + "four portrait moods (idle, briefing, urgent, caught)");
    // voice
    await page.locator("#castMount summary", { hasText: /^Voice$/ }).click(); await page.selectOption("#csKokoro", "bm_daniel"); await page.fill("#csPitch", "1.2"); await page.fill("#csSpeed", "1.1");
    ok(await page.evaluate(() => { const v = CastStore.voice("chief"); return v.kokoro === "bm_daniel" && v.pitch === 1.2 && v.speed === 1.1; }), tag + "voice settings save at once");
    // lines: edit, checks, restore
    await page.locator("#castMount summary", { hasText: "Lines" }).click();
    const box = page.locator('#castMount [data-row=chiefWelcomeWhat] textarea'); const orig = await box.inputValue();
    await box.fill("Welcome, Agent. Please press the interface button."); ok(/Check:/.test(await page.locator('#castMount [data-row=chiefWelcomeWhat] small[role=status]').innerText()), tag + "jargon is flagged live");
    await box.fill("Welcome aboard, Agent. Good luck out there."); ok(/Reads well/.test(await page.locator('#castMount [data-row=chiefWelcomeWhat] small[role=status]').innerText()) && await page.evaluate(() => Dialogue.SCRIPTS.chiefWelcomeWhat.indexOf("Welcome aboard") === 0 || JSON.parse(localStorage.getItem("midnight_agency_dialogue_v1")).scripts.chiefWelcomeWhat.indexOf("Welcome aboard") === 0), tag + "clean line saves");
    ok(/Not recorded yet|Baking status/.test(await page.locator('#castMount [data-row=chiefWelcomeWhat] [data-badge]').innerText()), tag + "unbaked line says device voice with Comms Down");
    await box.fill(orig + " {rank}"); ok(/placeholder/.test(await page.locator('#castMount [data-row=chiefWelcomeWhat] small[role=status]').innerText()), tag + "an added placeholder is flagged");
    await page.locator('#castMount [data-row=chiefWelcomeWhat] button', { hasText: "Restore original" }).click(); ok(await box.inputValue() === orig, tag + "restore original");
    // baking in local mode explains itself
    await page.locator("#castMount summary", { hasText: "Recorded voice" }).click(); await page.click("#csBakeNew"); ok(/node scripts\/generate-voice-clips\.mjs --only chief/.test(await page.locator("#csBakeLog").innerText()), tag + "no server: shows the command and says the device voice covers it");
    // agent tab picks up field agents; Sofia has lines, triggers
    await page.click('[data-cast=sofia]'); ok(await page.locator('#castMount [data-row=sofiaTutorial1] textarea').count() === 1 && await page.locator("#csTriggers").count() === 1, tag + "Sofia tab has her lines and trigger list");
    // a plot spoken by the chief appears under his triggers
    await page.evaluate(() => { const s = PlotEngine.load(); s.plots.push(Object.assign(PlotEngine.blank(), { id: "chief-call", title: "Chief calls", when: { event: "caseStart" }, payload: { speaker: "chief", text: "Big case today." } })); PlotEngine.save(s); });
    await page.click('[data-cast=chief]'); await page.locator("#castMount summary", { hasText: "Triggers" }).click(); ok(await page.locator('#csTriggers [data-plot=chief-call]').count() === 1, tag + "plots spoken by the Chief are listed");
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), tag + "no horizontal scroll");
    // lock resets
    await page.click("#lockGmBtn"); await page.waitForSelector("#gmApp.locked"); ok(await page.locator("#castMount [data-cast]").count() === 0 || await page.locator("#castPanel").isHidden(), tag + "locked: studio is hidden or cleared");
    await ctx.close();
    // ---------- the game ----------
    ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); page = await ctx.newPage();
    page.on("pageerror", e => errs.push(tag + "game " + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(tag + "game " + m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(([pic]) => { try { localStorage.setItem("ma_desk_sound", "on"); localStorage.setItem("midnight_agency_cast_v1", JSON.stringify({ version: 1, roles: { sofia: { portraits: { idle: pic, caught: pic }, voice: {} }, chief: { portraits: { briefing: pic, caught: pic }, voice: { pitch: 1.2, rate: 1.1 } } } })); } catch (e) {} window.__utt = []; window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__utt.push({ t: u.text, p: u.pitch, r: u.rate }), cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); }, [PIC]);
    await page.goto("http://localhost:8151/player-dashboard.html?dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); AgentRoster.luckyBreakChance = () => 0; }); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".rcard");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.waitForTimeout(600);
    await page.evaluate(() => { const c = __desk.state().cases[0]; __desk.showBrief(c, "Your first mission"); }); await page.waitForSelector("#briefSheet");
    await page.evaluate(() => __desk.startCoach(__desk.state().cases[0])); await page.waitForSelector("#sofiaCoach");
    ok(await page.locator("#sofiaCoach .coach-badge img.cast-face").count() === 1, tag + "Sofia's coach card uses her custom picture");
    const bb = await page.locator("#sofiaCoach .coach-badge").boundingBox(); ok(bb.width >= 44 && bb.height >= 44, tag + "the picture badge is a 44px+ target");
    await page.evaluate(() => { document.getElementById("coachSkip").click(); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; });
    await page.evaluate(() => { const cs = CallScript.welcome({ name: "Tester", rank: "Rookie" }); window.__callScript = cs; CallUI.open({ script: cs, sound: false, onClose() {} }); });
    await page.waitForSelector("#callVeil"); ok(await page.locator("#callVeil img.cast-face.call").count() === 1, tag + "the Chief's call screen uses his briefing picture");
    ok(await page.evaluate(() => !!document.querySelector("#callVeil") && __desk.popupBusy()), tag + "the call still counts as a popup (clocks pause)");
    await page.evaluate(() => { document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    // a broken picture falls back to the drawn face, not a broken image
    await page.evaluate(() => { const o = JSON.parse(localStorage.getItem("midnight_agency_cast_v1")); o.roles.sofia.portraits.idle = "assets/portraits/missing-file.webp"; localStorage.setItem("midnight_agency_cast_v1", JSON.stringify(o)); __desk.startCoach(__desk.state().cases[0]); });
    await page.waitForSelector("#sofiaCoach"); await page.waitForTimeout(600);
    ok(await page.locator("#sofiaCoach .coach-badge img.cast-face").count() === 0 && (await page.locator("#sofiaCoach .coach-badge").innerText()).length >= 0, tag + "a missing picture drops out instead of showing a broken image");
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), tag + "game: no horizontal scroll");
    await ctx.close();
  }
  ok(errs.length === 0, "no console or page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave19d-e2e.js: " + n + " checks passed");
})().catch(e => { console.error(e.message.slice(0, 700)); process.exit(1); });
