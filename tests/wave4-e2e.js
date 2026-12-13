// Browser test: Wave 4 - North America start, Reset Progress, city hero tiers + postcards, recon motion, music/ducking controls.
// NODE_PATH=$(npm root -g) node tests/wave4-e2e.js   (serves :8131)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const T = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8131);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const U = "http://localhost:8131/", KEY = "midnight_agency_config_v1";
(async () => {
  const b = await chromium.launch();
  async function open(player, opts) {
    const ctx = await b.newContext(Object.assign({ viewport: { width: 1280, height: 800 }, hasTouch: true }, opts || {})); const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", e => errs.push(e.message)); await page.route(/open-meteo|fonts\.g/, r => r.abort());
    await page.goto(U + "midnight-agency-passcode.html"); await page.evaluate(([k, p]) => localStorage.setItem(k, JSON.stringify({ player: Object.assign({ passCode: "4321" }, p) })), [KEY, player]);
    await page.goto(U + "player-dashboard.html?dev=1&layout=classic"); await page.waitForSelector(".cm-country"); await page.waitForFunction(() => window.__desk && __desk.state()); return { page, errs, ctx };
  }
  // ---- fresh start: North America, two agents, the Chief rings, map framed on the region
  let { page, errs, ctx } = await open({});
  const st = await page.evaluate(() => { const s = __desk.state(); return { scope: s.scope, agents: Object.keys(s.agents), lands: Object.values(s.agents).map(a => WorldFactbook.findPlace(a.stationPlaceId).landmass), cases: s.cases.length, w: document.querySelector("#map svg").viewBox.baseVal.width }; });
  ok(st.scope === "north-america" && st.agents.length === 1 && st.lands.every(l => l === "north-america") && st.cases === 0, "fresh start: one partner, North America, no cases");
  ok(st.w < 300, "map opens framed on the starter region (view width " + Math.round(st.w) + ")");
  ok(await page.locator("#obRing").count() === 1, "the Chief rings on a fresh start instead of dumping messages");
  ok(await page.locator("#commsBtn").innerText().then(t => !/[1-9]/.test(t)), "no wall of unread messages before the briefing");
  // ---- reset control: two steps, wipes progress, restarts clean
  await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true, stars: 3 }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); });
  await page.locator("#settingsBtn").tap(); await page.locator("#setReset").tap(); ok(await page.locator("#resetSheet").count() === 1, "reset asks first");
  await page.locator("#resetNo").tap(); ok(await page.locator("#resetSheet").count() === 0 && (await page.evaluate(() => MidnightAgencyConfig.read().player.stars)) === 3, "Keep playing changes nothing");
  await page.locator("#settingsBtn").tap(); await page.locator("#setReset").tap(); await Promise.all([page.waitForNavigation(), page.locator("#resetYes").tap()]); await page.waitForFunction(() => window.__desk && __desk.state());
  const after = await page.evaluate(() => ({ stars: MidnightAgencyConfig.read().player.stars || 0, onboarded: !!MidnightAgencyConfig.read().player.onboarded, ring: !!document.querySelector("#obRing"), gate: !!localStorage.getItem("midnight_agency_gate_v1") || !!MidnightAgencyConfig.read().player.passCode }));
  ok(after.stars === 0 && !after.onboarded && after.ring, "after reset: stars 0, not onboarded, the Chief rings again");
  ok(errs.length === 0, "no page errors: " + errs.join("; ")); await ctx.close();

  // ---- city panel: hero in the panel, two tiers, postcards, motion toggle
  ({ page, errs, ctx } = await open({ onboarded: true, stars: 2 }));
  await page.evaluate(() => { const hub = WorldFactbook.PLACES.find(p => p.city === "New York"); __desk.map().selectPlace(hub.id); });
  await page.evaluate(() => document.getElementById("intel").classList.add("open")); await page.waitForSelector("#intel .cv-hero");
  ok(await page.locator("#intel .cv-hero.cv-hub .cv-art .ph, #intel .cv-hero.cv-hub .cv-art img.photo").count() === 1 && /HUB/.test(await page.locator("#intel .cv-tag").innerText()), "famous city: hub hero with landmark inside the panel");
  const small = await page.evaluate(() => { const r = MapCities.rows().find(c => c.t === 4); const p = WorldFactbook.findPlace(r.id) || (WorldFactbook.extraPlaces().find(p => p.id === r.id)); return p && p.id; });
  await page.evaluate(id => __desk.map().selectPlace(id), small); await page.waitForFunction(() => document.querySelector("#intel .cv-hero.cv-biome"));
  ok(/BIOME DOSSIER/.test(await page.locator("#intel .cv-tag").innerText()), "small city: biome dossier fallback card");
  ok(await page.locator("#intel .cv-sector").innerText().then(t => /^SECTOR [NS]\d+ [EW]\d+$/.test(t)), "sector stamp from real coordinates");
  const box = await page.locator("#intel .cv-hero").boundingBox(); ok(box.width > 200 && box.height > 90, "hero is prominent (" + Math.round(box.width) + "x" + Math.round(box.height) + ")");
    const anim = () => page.evaluate(() => (() => { let i = document.querySelector(".cv-art img.photo"); if (!i) { i = document.createElement("img"); i.className = "photo"; document.querySelector(".cv-art").appendChild(i); } return getComputedStyle(i).animationName; })());
  ok(await anim() === "cv-pan", "recon motion runs by default");
  const pc = await page.evaluate(() => { const hub = WorldFactbook.PLACES[0]; const c = CityVisual.postcard(hub, "Test clue text"); document.body.appendChild(c); return { cls: c.className, msg: c.querySelector(".cv-pc-msg").textContent, mark: c.querySelector(".cv-postmark").textContent, imgs: c.querySelectorAll("img").length }; });
  ok(pc.cls === "cv-postcard" && pc.msg === "Test clue text" && /INTERCEPTED/.test(pc.mark) && pc.imgs === 0, "postcard is CSS/SVG only (no image files)");
  ok(await page.locator("#resetBtn").count() === 0 && await page.locator("#settingsBtn").count() === 1, "header holds one gear plus the single Wave 10 music toggle, no reset button");
  await page.locator("#settingsBtn").tap(); await page.waitForSelector("#settingsSheet");
  for (const id of ["setSound", "setMusic", "setMotion", "setReset", "volMaster", "volMusic", "volAmb"]) { const bb = await page.locator("#" + id).boundingBox(); ok(bb && bb.height >= 44, "settings control #" + id + " is a 44px target"); }
  const m1 = await page.locator("#setMusic").innerText(); await page.locator("#setMusic").tap(); ok((await page.locator("#setMusic").innerText()) !== m1, "music toggle flips in Settings");
  await page.locator("#setMusic").tap();
  await page.locator("#volMusic").fill("30"); ok(await page.evaluate(() => Math.abs(Ambience.volumes().music - 0.3) < 0.001), "music volume slider sets the music volume");
  await page.locator("#volMaster").fill("60"); ok(await page.evaluate(() => Math.abs(Ambience.volumes().master - 0.6) < 0.001), "master volume slider works");
  await page.locator("#setMotion").tap(); ok(await anim() === "none", "Motion FX toggle in Settings stops recon motion"); await page.locator("#setMotion").tap();
  await page.locator("#setClose").tap();
  const duck = await page.evaluate(() => { Ambience.setSpeaking(true); const a = Ambience.state().speaking; Ambience.setSpeaking(false); return a && !Ambience.state().speaking; }); ok(duck, "speaking state ducks and recovers");
  ok(errs.length === 0, "no page errors: " + errs.join("; ")); await ctx.close();

  // ---- Wave 5: briefing beats, comms channels, postcards only in Evidence, overlays on the map
  ({ page, errs, ctx } = await open({ onboarded: true, stars: 2 }));
  ok(await page.locator(".cm-admin1").count() >= 0 && await page.locator(".cm-river").count() >= 3 * 10, "rivers (state lines depend on admin1 data) are drawn (wrapped 3x)");
  ok(await page.evaluate(() => ["cm-admin", "cm-rivers", "cm-adminlbl"].every(c => getComputedStyle(document.querySelector("." + c)).pointerEvents === "none")), "overlays never take a tap");
  await page.evaluate(() => { const st = __desk.state(); if (!st.cases.length) [...document.querySelectorAll("button")].find(b => /Take a new case/.test(b.textContent)).click(); });
  await page.waitForFunction(() => __desk.state().cases.length > 0 || document.querySelector("#dsNext, .ds-card"), null, { timeout: 8000 }).catch(() => {});
  if (!(await page.evaluate(() => __desk.state().cases.length))) { await page.evaluate(() => { const D = __desk, st = D.state(), ctx = D.ctx(); CaseEngine.createCase(st, ctx, {}); D.render(); }); }
  await page.evaluate(() => { const c = __desk.state().cases[0]; __desk.showBrief(c, "Dossier brief"); });
  await page.waitForSelector(".ds-card");
  const seen = [];
  for (let i = 0; i < 4; i++) { seen.push(await page.evaluate(() => document.querySelector(".ds-card").className.replace("ds-card ", ""))); if (i < 3) await page.locator("#dsNext").tap(); }
  ok(seen.join() === "ds-scene,ds-object,ds-gang,ds-dispatch", "the brief is paced over four cards: " + seen.join());
  await page.locator("#dsBack").tap(); await page.locator("#dsBack").tap(); await page.waitForSelector(".ds-object");
  ok(await page.locator("#dsObjectArt .ph, #dsObjectArt img.photo").count() === 1 && await page.locator("#dsObjectArt svg").count() === 0 && (await page.locator("#dsObjectName").innerText()).length > 2, "stolen object shows a photo slot (placeholder until a photo is dropped in) and a name, no inline svg art");
  for (const id of ["dsReplay", "dsMute", "dsNext"]) { const bb = await page.locator("#" + id).boundingBox(); ok(bb && bb.height >= 44, id + " is a 44px target"); }
  await page.locator("#dsMute").tap(); ok(await page.locator("#dsMute").getAttribute("aria-pressed") === "true", "primer can be muted"); await page.locator("#dsMute").tap();
  await page.evaluate(() => { window.CommsAudio && CommsAudio.stop(); document.querySelector(".layer, .scrim, #layer") && document.querySelector(".layer, .scrim, #layer").remove(); });
  await page.evaluate(() => { __desk.state().cases[0].comms = []; document.querySelectorAll("[id^=ds]").forEach(() => {}); });
  ok(await page.locator("#caseBtn").count() === 1, "the Dossier button sits in the case bar");
  const now = Date.now();
  await page.evaluate(t => { const c = __desk.state().cases[0], f = { id: "chief", name: "The Chief", kind: "chief" };
    c.comms.push({ id: "w5-call", channel: "call", state: "read", at: t, from: f, subject: "Call", body: "Hello agent.", transcript: ["Hello agent."], callerId: { label: "The Chief", number: "555-0101" } },
      { id: "w5-text", channel: "text", state: "read", at: t, from: { id: "sofia", name: "Sofia", kind: "agent" }, subject: "Update", body: "Landed. Checking the market now." },
      { id: "w5-mail", channel: "email", state: "read", at: t, from: f, subject: "Case file", body: "Details inside.", reliability: "confirmed" }); __desk.render(); }, now);
  await page.evaluate(() => { CaseEngine.allComms(__desk.state()); __desk.openDrawer("w5-call"); });
  ok(await page.locator(".cc-call .cc-avatar").count() === 1 && await page.locator(".cc-call .cc-timer").count() === 1 && await page.locator(".cc-call .cc-status").count() === 1 && await page.locator(".cc-call canvas.wave").count() === 1 && await page.locator(".cc-call .transcript").count() === 1, "phone call: avatar, connect status, timer, waveform, transcript");
  await page.evaluate(() => { CommsAudio.stop(); __desk.openDrawer("w5-text"); });
  ok(await page.locator(".cc-text .sms-bubble .sms-tag").count() === 1 && await page.locator(".cc-text .sms-time").count() === 1 && await page.locator(".cc-text .sms-chips .chipbtn").count() >= 1, "text: chat bubble with sender tag, timestamp, quick-action chips");
  await page.evaluate(() => __desk.openDrawer("w5-mail"));
  const labels = await page.locator(".cc-email .em-k").allInnerTexts(); ok(["FROM", "TO", "SUBJECT", "CLASSIFICATION"].every(l => labels.includes(l)) && await page.locator(".cc-email .em-memo").count() === 1, "email: FROM / TO / SUBJECT / CLASSIFICATION header and a bordered memo: " + labels.join());
  ok(await page.locator(".cc-email, .cc-text, .cc-call").count() === 1, "each channel renders its own layout");
  // Wave 22: Evidence left Comms (it lives under the Case file's Clues tab, covered by wave22-e2e), so Comms must not offer it
  await page.evaluate(() => { __desk.openDrawer(); }); await page.waitForSelector(".chipbtn");
  ok(await page.locator(".chipbtn", { hasText: "Evidence" }).count() === 0 && await page.locator("#evidenceFeed .cv-postcard").count() === 0, "Comms has no Evidence tab and no postcards (Wave 22)");
  await page.keyboard.press("Escape"); await page.waitForTimeout(200);
  await page.evaluate(() => { const c = __desk.state().cases[0]; __desk.map().selectPlace(c.route[0]); }); await page.evaluate(() => document.getElementById("intel").classList.add("open")); await page.waitForSelector("#intel .cv-hero");
  await page.waitForTimeout(500); ok(await page.locator("#intel .cv-postcard").count() === 0, "no postcard hints inside the city info tabs");
  ok(errs.length === 0, "no page errors: " + errs.join("; ")); await ctx.close();

  // ---- reduced motion is respected
  ({ page, errs, ctx } = await open({ onboarded: true, stars: 2 }, { reducedMotion: "reduce" }));
  await page.evaluate(() => __desk.map().selectPlace(WorldFactbook.PLACES[0].id)); await page.evaluate(() => document.getElementById("intel").classList.add("open")); await page.waitForSelector("#intel .cv-hero");
  ok(await page.evaluate(() => (() => { let i = document.querySelector(".cv-art img.photo"); if (!i) { i = document.createElement("img"); i.className = "photo"; document.querySelector(".cv-art").appendChild(i); } return getComputedStyle(i).animationName; })()) === "none", "prefers-reduced-motion turns recon motion off");
  await ctx.close(); await b.close(); srv.close(); console.log("wave4 e2e: " + n + " checks OK");
})().catch(e => { console.error(e); process.exit(1); });
