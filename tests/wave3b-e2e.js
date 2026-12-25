// Browser test for Wave 3B: voice answers (with fakes + every fallback), branching calls, sketch overlays, lab reward hook.
// NODE_PATH=$(npm root -g) node tests/wave3b-e2e.js   (serves :8128)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const T = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8128);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const U = "http://localhost:8128/", KEY = "midnight_agency_config_v1";
// A fake SpeechRecognition the test controls: window.__says = what the "child" says next, window.__err = an error to raise.
const FAKE = `window.SpeechRecognition = function () { var me = this; this.start = function () { window.__listens = (window.__listens || 0) + 1; setTimeout(function () {
  if (window.__err) return me.onerror({ error: window.__err });
  me.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: window.__says || "" }], { isFinal: true })] }); }, 30); }; this.abort = function () {}; };`;
(async () => {
  const b = await chromium.launch();
  async function open(player, fake) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true }); const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|fonts\.g/, r => r.abort());
    await page.addInitScript(fake ? FAKE : "delete window.SpeechRecognition; delete window.webkitSpeechRecognition;");   // Chromium ships its own; drop it to act like Silk
    await page.goto(U + "midnight-agency-passcode.html"); await page.evaluate(([k, p]) => { if (p) localStorage.setItem(k, JSON.stringify({ player: p })); }, [KEY, player]);
    await page.goto(U + "player-dashboard.html?wip=all&dev=1&portraits=sketch&layout=classic&speed=30"); await page.waitForSelector(".seg button"); return { page, errs, ctx };
  }
  const big = async (page, sel) => { for (const el of await page.locator(sel).all()) { const bx = await el.boundingBox(); if (bx) ok(bx.height >= 44 && bx.width >= 44, sel + " 44px+ (" + Math.round(bx.width) + "x" + Math.round(bx.height) + ")"); } };

  // ---------- A. welcome call answered by VOICE (premade account), with a child's wording
  let { page, errs, ctx } = await open({ passCode: "4321", realName: "Maya Chen" }, true);
  await page.waitForSelector("#obRing"); await page.locator("#obAnswer").tap(); await page.waitForSelector("#obWelcome");
  ok(/Hello, Maya\./.test(await page.locator("#callCap").innerText()), "chief greets by name in the call");
  ok(await page.locator("#obWelcome .callreply").count() === 3, "three tap replies are shown straight away");
  await big(page, "#obWelcome .callreply"); await big(page, "#callMic");
  ok(!(await page.locator("#callMic").isDisabled()), "mic button enabled when SpeechRecognition exists");
  ok(await page.locator("#obWelcome .staff-face svg").count() >= 1, "caller has the video-offline silhouette");
  await page.evaluate(() => { window.__says = "yeah okay"; }); await page.locator("#callMic").tap();
  await page.waitForSelector("#sofiaCoach", { timeout: 30000 }); ok((await page.evaluate(() => window.__listens)) === 1, "voice 'yeah okay' accepted the call and opened the tutorial");
  await ctx.close();

  // ---------- B. every voice failure leaves the buttons working
  for (const [err, re] of [["not-allowed", /microphone is off/i], ["network", /No internet/i], ["no-speech", /didn.t hear/i]]) {
    ({ page, errs, ctx } = await open({ passCode: "4321", realName: "Maya Chen" }, true));
    await page.waitForSelector("#obRing"); await page.locator("#obAnswer").tap(); await page.waitForSelector("#obWelcome");
    await page.evaluate(e => { window.__err = e; }, err); await page.locator("#callMic").tap();
    await page.waitForFunction(r => new RegExp(r, "i").test(document.querySelector("#callVoiceMsg").textContent), re.source);
    ok(await page.locator("#obWelcome .callreply").count() === 3 && !(await page.locator("#callMic").isDisabled()), "after '" + err + "' replies are still there and mic can retry");
    await page.evaluate(() => { window.__err = null; window.__says = "purple"; }); await page.locator("#callMic").tap();
    await page.waitForFunction(() => /catch that/i.test(document.querySelector("#callVoiceMsg").textContent)); ok(true, "gibberish gets a friendly retry");
    await page.locator("#obWelcome [data-reply=what]").tap(); await page.waitForFunction(() => /command desk/i.test(document.querySelector("#callCap").textContent)); ok(true, "tapping a reply branches to the 'what would I do' line");
    await page.locator("#obWelcome [data-reply=yes]").tap(); await page.waitForSelector("#sofiaCoach", { timeout: 30000 }); ok(true, "branch -> accept -> tutorial by tapping only");
    ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();
  }

  // ---------- C. no speech support at all (Silk-like): mic disabled, taps work; 'Not yet' ends gracefully and the call can be retaken
  ({ page, errs, ctx } = await open({ passCode: "4321", realName: "Maya Chen" }, false));
  await page.waitForSelector("#obRing"); await page.locator("#obAnswer").tap(); await page.waitForSelector("#obWelcome");
  ok(await page.locator("#callMic").isDisabled(), "mic disabled without SpeechRecognition");
  ok(/Tap an answer/.test(await page.locator("#callVoiceMsg").innerText()) && !/speak/i.test(await page.locator("#callVoiceMsg").innerText()), "message just says tap an answer");
  await page.locator("#obWelcome [data-reply=later]").tap(); await page.waitForFunction(() => !document.querySelector("#callVeil"), null, { timeout: 30000 });
  ok(await page.locator("#sofiaCoach").count() === 0, "'Not yet' ends the call, no tutorial");
  let cfg = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY); ok(!cfg.player.onboarded, "not marked onboarded after 'Not yet'");
  await ctx.close();

  // ---------- D. field check-in from the Agents tab (existing player), voice + tap, reward through the contract
  ({ page, errs, ctx } = await open({ passCode: "4321", onboarded: true, stars: 3, trust: 2 }, true));
  await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForTimeout(150); await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; }); await page.waitForSelector(".cm-country");
  await page.locator('.seg button:has-text("Agents")').tap(); await page.waitForSelector("[data-call]");
  await big(page, "[data-call]");
  const feedBefore = await page.evaluate(() => window.__desk.state().cases.slice(-1)[0].board.length);
  await page.locator("[data-call]").first().tap(); await page.waitForSelector("#callReplies .callreply"); ok(await page.locator("#callAnswer").count() === 0, "user-started check-in connects directly (no Incoming call)");

  ok(/Where should I look first/.test(await page.locator("#callCap").innerText()), "agent asks where to look");
  const labels = await page.locator("#callReplies .callreply").allInnerTexts(); ok(labels.length === 5 && labels.includes("Plot a route"), "three places + Plot a route + goodbye: " + labels.join("|"));
  await page.evaluate(() => { window.__says = "check the market"; }); await page.locator("#callMic").tap();
  await page.waitForFunction(() => /Good call|quiet corner/.test(document.querySelector("#callCap").textContent), null, { timeout: 15000 }); ok(true, "voice picks a place");
  await page.locator('#callReplies .callreply').first().tap(); await page.waitForFunction(() => !document.querySelector("#callVeil"), null, { timeout: 30000 }); ok(true, "call ends by itself after the sign-off");
  ok(errs.length === 0, "no errors in check-in: " + errs.join("|")); await ctx.close();

  // ---------- E. sketch overlays in the dossier + animation classes + reduced motion
  ({ page, errs, ctx } = await open({ passCode: "4321", onboarded: true, stars: 3, trust: 2 }, false));
  await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForTimeout(150); await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; }); await page.waitForSelector(".cm-country");
  await page.locator('.seg button:has-text("Dossier")').tap(); await page.waitForSelector("#dossierSheet"); await page.locator("#dossierSheet [data-sus]").first().tap(); await page.waitForSelector("#suspectFile .dossier .sk");
  ok(await page.locator("#suspectFile .sk svg").count() >= 1, "dossier shows the composite sketch");
  ok(await page.locator("#suspectFile .sk .sk-stamp").count() >= 1, "WANTED / IDENTIFIED stamp on the dossier sketch");
  const anim = await page.locator("#suspectFile .sk-stamp").first().evaluate(e => getComputedStyle(e).animationName); ok(/skstamp/.test(anim), "stamp has the snap-in animation: " + anim);
  const br = await page.locator("#suspectFile .dossier .sk").first().evaluate(e => e.classList.contains("sk-breathe")); ok(br, "sketch breathes");
  const api = await page.evaluate(() => { const m = { displayName: "T", traits: { hairColor: { category: "black" }, complexion: { category: "tan" } } }; const nd = SketchOverlay.node(m, { size: 80, layers: ["hat-fedora"] }); document.body.appendChild(nd);
    nd.stamp("CAUGHT"); const a = nd.querySelectorAll(".sk-stamp").length; nd.highlight("eyeColor"); const c = nd.querySelectorAll(".sk-clue").length; nd.setSpeaking(true); const sp = nd.classList.contains("sk-speaking");
    nd.setLayers(["bogus"]); const b = nd.getAttribute("data-base"); const miss = SketchOverlay.node({}, { size: 60 }); return { a, c, sp, b, miss: miss.getAttribute("data-base"), txt: /FILE MISSING/.test(miss.innerHTML) }; });
  ok(api.a === 1 && api.c === 1 && api.sp && api.b === "sketch" && api.miss === "missing" && api.txt, "stamp, clue ring, speaking pulse, bad layer ignored, File Missing fallback: " + JSON.stringify(api));
  // an AI picture that 404s falls back to the drawn sketch
  const fb = await page.evaluate(() => new Promise(res => { const nd = SketchOverlay.node({ baseImage: "assets/sketches/does-not-exist.webp", traits: { hairColor: { category: "blonde" } } }, { size: 80 }); document.body.appendChild(nd); setTimeout(() => res(nd.getAttribute("data-base")), 600); }));
  ok(fb === "sketch", "missing AI picture falls back to the drawn sketch: " + fb);
  await page.emulateMedia({ reducedMotion: "reduce" }); const rm = await page.locator("#suspectFile .sk-stamp").first().evaluate(e => getComputedStyle(e).animationName); ok(rm === "none", "reduced-motion turns animation off");
  ok(errs.length === 0, "no errors in sketches: " + errs.join("|")); await ctx.close();

  // ---------- F. Flag Unblur reward hook + 44px targets on a real touch viewport
  ({ page, errs, ctx } = await open({ passCode: "4321", onboarded: true, stars: 0, trust: 2 }, false));
  await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForTimeout(150); await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; }); await page.waitForSelector(".cm-country");
  const rig = () => page.evaluate(() => { const d = window.__desk; return { board: d.state().cases.slice(-1)[0].board.length, stars: MidnightAgencyConfig.read().player.stars, trust: MidnightAgencyConfig.read().player.trust, tip: !!d.state().cases.slice(-1)[0].labTipGiven }; });
  async function play(perfect) {
    await page.click("#labsBtn"); await page.waitForSelector("#labsSheet"); await page.locator(".cand", { hasText: "Flag Unblur" }).locator("button").tap(); await page.waitForSelector("#ubCanvas");
    await big(page, ".ub-opt");
    for (let r = 1; r <= 5; r++) {
      await page.waitForSelector("#ubCanvas"); const isos = await page.locator(".ub-opt").evaluateAll(a => a.map(x => x.dataset.iso));
      if (!perfect) { await page.waitForTimeout(100); }
      for (const iso of isos) { await page.locator('.ub-opt[data-iso="' + iso + '"]').tap(); if (await page.locator(".ub-opt.yes").count()) break; }
      await page.locator("#ubNext").tap();
    }
    await page.waitForSelector("#ubResult");
  }
  const before = await rig(); await play(true);
  const res = await page.locator(".sheet, .ub-sheet, .veil").last().innerText(); const after = await rig();
  ok(after.stars > before.stars, "good game awards stars: " + before.stars + " -> " + after.stars);
  ok(after.board === before.board + 1 && after.tip, "good game adds exactly one agency tip clue to the case feed");
  ok(/Agency tip sent/.test(res), "result screen tells the player about the tip");
  ok(after.trust >= before.trust, "trust never goes down");
  await page.locator("#ubAgain").tap(); for (let r = 1; r <= 5; r++) { await page.waitForSelector("#ubCanvas"); for (const iso of await page.locator(".ub-opt").evaluateAll(a => a.map(x => x.dataset.iso))) { await page.locator('.ub-opt[data-iso="' + iso + '"]').tap(); if (await page.locator(".ub-opt.yes").count()) break; } await page.locator("#ubNext").tap(); }
  await page.waitForSelector("#ubResult"); const again = await rig(); ok(again.board === after.board, "second good game on the same case adds no second tip");
  ok(/already sent a tip/.test(await page.locator(".ub-note").first().innerText()), "and says so kindly");
  await big(page, "#ubDone"); await page.locator("#ubDone").tap();
  ok(errs.length === 0, "no errors in lab reward: " + errs.join("|")); await ctx.close();

  console.log("wave3b e2e: " + n + " checks OK"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
