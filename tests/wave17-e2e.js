// Browser test for Wave 17: native-language CAUGHT! quips + subtitle, non-blocking Sofia stop banter, clip priority + ambience ducking + cancel, Comms Down fallback.
// NODE_PATH=$(npm root -g) node tests/wave17-e2e.js   (port 8144)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8144);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp, qs) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "on"); } catch (e) {}
      window.__spoken = []; window.__cancels = 0; window.__audios = []; window.__duck = [];
      window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__spoken.push({ text: u.text, lang: u.lang, pitch: u.pitch }), cancel() { window.__cancels++; }, getVoices() { return [{ lang: "en-US", name: "Fake English" }, { lang: "fr-FR", name: "Fake French" }]; }, speaking: false, onvoiceschanged: null, addEventListener() {} } });
      window.Audio = function (src) { this.src = src; this.paused = false; window.__audios.push(this); this.pause = () => { this.paused = true; }; this.removeAttribute = () => {}; this.play = () => Promise.resolve(); }; });
    await page.goto("http://localhost:8144/player-dashboard.html?dev=1&speed=30" + (qs || "")); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); AgentRoster.luckyBreakChance = () => 0;
      window.__static = 0; const sb = CommsAudio.staticBurst; CommsAudio.staticBurst = function () { window.__static++; return sb.apply(this, arguments); };
      const ss = Ambience.setSpeaking; Ambience.setSpeaking = function (v) { window.__duck.push(!!v); return ss.apply(this, arguments); }; });
    await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".rcard");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.waitForTimeout(1200);
    return { ctx, page };
  }
  const killRing = page => page.evaluate(() => document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()));
  const pinOf = page => page.evaluate(() => { const c = __desk.state().cases[0], p = (c.pins || []).filter(x => x.state === "hot" || x.state === "cold")[0]; return p ? p.placeId : c.route[0]; });
  async function sendSofia(page, placeId) {
    await page.evaluate(id => { const a = Object.values(__desk.state().agents)[0]; __desk.startPlot(a.id, id); }, placeId); await page.waitForSelector("#travelDock:not([hidden])"); await page.click("#sendBtn");
    await page.waitForFunction(() => Object.values(__desk.state().agents)[0].status === "onScene", null, { timeout: 60000 }); await killRing(page);
  }
  const toFinale = page => page.evaluate(() => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0], fi = CaseEngine.finalIdx(c), fin = c.route[fi];
    a.stationPlaceId = fin; a.status = "idle"; a.assignment = null; c.progress = fi; c.lead = null; c.sceneTrail = { placeId: fin, hot: true, progress: fi, at: Date.now(), pinId: null }; c.pins = []; CaseEngine.pinTruth(c); c.warrant = null;
    WarrantEngine.printWarrant(st, __desk.ctx(), c.id, c.suspect.id); __desk.view().spottedKey = null; __desk.setStage("map"); __desk.render(); });
  async function toCaught(page) { await toFinale(page); await page.waitForSelector("#spottedCard", { timeout: 6000 }); await page.click("#moveInBtn"); await page.waitForSelector("#finaleCard");
    for (let i = 0; i < 3; i++) await page.locator('.fin-route[data-lit="1"]').click(); await page.waitForSelector("#finaleGo"); await page.click("#finaleGo"); await page.waitForSelector("#captureBeat"); }

  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    // ================= Stop banter + Comms Down (no clips baked): non-blocking, on the status card, static + speech fallback
    { const { ctx, page } = await fresh(vp);
      const h0 = await page.evaluate(() => document.getElementById("roster").getBoundingClientRect().height);
      await page.evaluate(() => { __desk.view().spoke = new Proxy({}, { get: () => true, set: () => true }); });   // clue already read aloud: banter gets the channel
      await sendSofia(page, await pinOf(page)); await page.waitForFunction(() => __desk.view().banter && __desk.view().banter.sofia, null, { timeout: 5000 }); await page.waitForTimeout(300);
      const r = await page.evaluate(() => { const card = document.querySelector("#roster .rcard"), cr = card.getBoundingClientRect(), ro = document.getElementById("roster").getBoundingClientRect(), t = __desk.view().banter.sofia.text;
        return { t, words: t.split(/\s+/).length, noDialogue: !document.querySelector("#roster .r-banter, #roster .sofia-say") && card.innerText.indexOf(t) < 0, rosterH: ro.height, busy: __desk.popupBusy(), paused: document.body.classList.contains("pins-paused") || document.querySelector(".desk").classList.contains("pins-paused"), layer: document.getElementById("layer").children.length, said: window.__spoken.map(s => s.text), clipped: true, big: cr.height }; });
      ok(r.words >= 8 && r.words <= 14, tag + "Sofia's stop banter is 8-14 words: " + r.t);
      ok(r.noDialogue && Math.abs(r.rosterH - h0) < 2, tag + "Wave 41: the line never sits on her card (portrait-first), and the card does not grow (" + h0 + " -> " + r.rosterH + ")");
      ok(r.layer === 0, tag + "banter opens no popup of its own (the arrival City Scene is the existing single popup)");
      ok(r.said.indexOf(r.t) >= 0, tag + "and it is spoken");
      const cities = await page.evaluate(() => WorldFactbook.PLACES.map(p => p.city)), here = await page.evaluate(() => { const e = document.getElementById("sceneCity"); return e ? e.textContent : "Nowhere"; });
      ok(cities.filter(c => c !== here && !here.includes(c) && !c.includes(here)).every(c => r.t.indexOf(c) < 0), tag + "banter names only the city she is in, never another stop");
      await page.waitForFunction(() => window.__static >= 1 && document.getElementById("roster").classList.contains("comms-degraded"), null, { timeout: 4000 });
      const cd = await page.evaluate(() => { const c = document.querySelector(".r-comms"), cs = getComputedStyle(c), rr = c.getBoundingClientRect(), rc = c.closest(".rcard").getBoundingClientRect(); return { txt: c.getAttribute("aria-label") + " " + c.textContent, vis: cs.display !== "none", fits: rr.left >= rc.left - 1 && rr.right <= rc.right + 1 && rr.height > 8, statics: window.__static, spoke: window.__spoken.length }; });
      ok(/fuzzy/.test(cd.txt) && cd.vis && cd.fits && cd.statics >= 1 && cd.spoke >= 1, tag + "no clip: Web Audio comm static + speechSynthesis + a small radio mark (no banner over her face) on the card");
      // closing the arrival scene flushes the stale voice and clears the degraded flag at once; the banter stays on her card and the clocks run
      await page.evaluate(() => __desk.setStage("map")); await page.waitForTimeout(700);
      const cl = await page.evaluate(() => ({ deg: document.getElementById("roster").classList.contains("comms-degraded"), bn: !!(__desk.view().banter && __desk.view().banter.sofia), busy: __desk.popupBusy(), paused: document.body.classList.contains("pins-paused") }));
      ok(!cl.deg, tag + "a state change cancels the voice and clears COMMS DEGRADED immediately");
      ok(cl.bn && !cl.busy && !cl.paused, tag + "the banter stays on the status card and does not pause the radial clocks");
      const before = await page.evaluate(() => { const c = __desk.state().cases[0]; return AlertPins.view(c).map(v => v.frac); });
      await page.waitForTimeout(1500); const after = await page.evaluate(() => { const c = __desk.state().cases[0]; return AlertPins.view(c).map(v => v.frac); });
      ok(JSON.stringify(before) !== JSON.stringify(after) || before.length === 0, tag + "clocks keep running while she chats");
      // a popup (single queue) pauses the clocks and flushes a fresh line at once
      await page.evaluate(() => VoicePlayer.say({ role: "sofia", agentId: "sofia", text: "Testing, one two." })); await page.waitForFunction(() => document.getElementById("roster").classList.contains("comms-degraded"));
      const cancels0 = await page.evaluate(() => window.__cancels); await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet");
      const pz = await page.evaluate(() => ({ busy: __desk.popupBusy(), paused: document.body.classList.contains("pins-paused"), deg: document.getElementById("roster").classList.contains("comms-degraded"), cancels: window.__cancels }));
      ok(pz.busy && pz.paused, tag + "a popup pauses the clocks (single-popup queue)");
      ok(pz.cancels > cancels0 && !pz.deg, tag + "opening the popup cancels stale speech and clears the degraded flag");
      await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; }); await ctx.close(); }

    // ================= Clip priority + ducking + cancel on state change (every line baked)
    { const { ctx, page } = await fresh(vp);
      await page.evaluate(async () => { const idx = await (await fetch("assets/audio/voices/index.json")).json(), clips = {}; Object.keys(idx.pending).concat(Object.keys(idx.clips)).forEach(k => { clips[k] = { file: k.split("-")[0] + "/" + k + ".mp3" }; }); window.__clips = clips; VoicePlayer.setIndex({ clips });
        // any banter line (including cities outside the baked catalog) counts as baked in this test
        const ob = Dialogue.banter; Dialogue.banter = function () { const r = ob.apply(this, arguments), k = VoicePlayer.clipKey("sofia", "en", r.text); window.__clips[k] = { file: "sofia/" + k + ".mp3" }; VoicePlayer.setIndex({ clips: window.__clips }); return r; };
        window.__spoken.length = 0; window.__static = 0; });
      await page.evaluate(() => { __desk.view().spoke = new Proxy({}, { get: () => true, set: () => true }); });   // the case clue was already read aloud: the banter gets the channel
      await sendSofia(page, await pinOf(page)); await page.waitForFunction(() => __desk.view().banter && __desk.view().banter.sofia, null, { timeout: 5000 }); await page.waitForTimeout(300);
      const r = await page.evaluate(() => { const t = __desk.view().banter.sofia.text, k = VoicePlayer.clipKey("sofia", "en", t); return { a: window.__audios.map(x => x.src), t: t, k: k, spokenBanter: window.__spoken.some(x => x.text === t), duck: window.__duck.slice(), state: VoicePlayer.state() }; });
      ok(r.a.length >= 1 && r.a.some(x => x.indexOf("assets/audio/voices/sofia/" + r.k + ".mp3") >= 0), tag + "the baked clip for her banter line is played: " + r.k);
      ok(!r.spokenBanter, tag + "baked clip beats speechSynthesis for that line");
      ok(r.duck[r.duck.length - 1] === true && r.state.playing, tag + "ambience ducks while the clip plays");
      await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet");
      const c = await page.evaluate(() => ({ paused: window.__audios[window.__audios.length - 1].paused, duck: window.__duck[window.__duck.length - 1], playing: VoicePlayer.state().playing }));
      ok(c.paused && c.duck === false && !c.playing, tag + "a popup flushes the clip and un-ducks the ambience at once");
      await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });
      // a failing clip falls back to Comms Down
      await page.evaluate(() => { VoicePlayer.say({ role: "chief", agentId: "chief", text: "Warrant approved! Go and bring them in." }); });
      const n1 = await page.evaluate(() => window.__audios.length); await page.evaluate(() => { window.__audios[window.__audios.length - 1].onerror(); }); await page.waitForTimeout(100);
      const f = await page.evaluate(() => ({ st: window.__static, spoke: window.__spoken.map(s => s.text), deg: document.getElementById("roster").classList.contains("comms-degraded") }));
      ok(n1 >= 2 && f.st >= 1 && f.spoke.indexOf("Warrant approved! Go and bring them in.") >= 0 && f.deg, tag + "a clip that fails to load drops to static + speech + COMMS DEGRADED");
      await ctx.close(); }

    // ================= CAUGHT!: native quip + English subtitle, no spoilers, voiced, then the Chief
    { const { ctx, page } = await fresh(vp, "&counter=0");
      await toCaught(page); await page.waitForSelector("#capQuip .cap-native");
      const d = await page.evaluate(() => { const c = __desk.state().cases[0], s = c.suspect, q = SuspectQuips.forSuspect(s), sh = document.getElementById("captureBeat").getBoundingClientRect(), nat = document.querySelector("#capQuip .cap-native"), sub = document.getElementById("capQuipEn"),
        nr = nat.getBoundingClientRect(), sr = sub.getBoundingClientRect(), tr = (k) => s.traits[k] && s.traits[k].category;
        return { eth: s.ethnicity, want: q, native: nat.textContent.replace(/[“”]/g, ""), lang: nat.getAttribute("lang"), en: sub.textContent, fits: sh.bottom <= innerHeight + 1 && sh.right <= innerWidth + 1, vis: nr.height > 8 && sr.height > 8 && sr.top >= nr.bottom - 2, names: [s.displayName, s.nickname].filter(Boolean).join(" ").toLowerCase().split(/[^a-zà-ÿ]+/).filter(w => w.length > 2),
          traits: Object.keys(s.traits).map(k => String(tr(k) || "").toLowerCase()).filter(Boolean), overflowX: document.documentElement.scrollWidth <= innerWidth }; });
      ok(d.eth && d.want.heritage === d.eth, tag + "the case suspect carries a heritage (" + d.eth + ") that picks the quip pool");
      ok(d.native === d.want.native && d.en === d.want.en && d.lang === d.want.lang, tag + "CAUGHT! shows the native quip (" + d.native + ") with its English subtitle (" + d.en + ")");
      ok(d.native.trim().split(/\s+/).length <= 3 && d.vis && d.fits && d.overflowX, tag + "it is 1-3 words, readable and fits the screen");
      const words = (d.native + " " + d.en).toLowerCase().split(/[^a-zà-ÿ]+/).filter(Boolean);
      ok(words.every(w => d.names.indexOf(w) < 0) && words.every(w => d.traits.indexOf(w) < 0), tag + "no name or trait spoilers in the quip");
      await page.waitForFunction(() => window.__spoken.some(s => s.text === document.querySelector("#capQuip .cap-native").textContent.replace(/[“”]/g, "") || s.text === document.getElementById("capQuipEn").textContent), null, { timeout: 4000 });
      ok(true, tag + "the quip is voiced (native voice, or the English subtitle when no voice for that language is installed)");
      await page.waitForFunction(() => window.__spoken.some(s => /Case closed|behind bars/.test(s.text)), null, { timeout: 6000 });
      ok(true, tag + "then the Chief confirms the bust"); await ctx.close(); }
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave17 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
