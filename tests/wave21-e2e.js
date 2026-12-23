// Browser test for Wave 21 (playtest fixes): header + Passport pop-over, Esc, Chief pop-up, Labs + cipher help, one case-file email, city panel, city badges, no emoji.
// NODE_PATH=$(npm root -g) node tests/wave21-e2e.js   (port 8153)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".mp3": "audio/mpeg", ".ico": "image/x-icon" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8153);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const shots = process.env.SHOTS || null;
const EMO = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{2604}\u{260E}\u{2614}\u{2615}\u{2693}\u{26A0}-\u{26FF}\u{2702}-\u{2705}\u{2708}-\u{270D}\u{270F}\u{2728}\u{2744}\u{2747}\u{274C}\u{274E}\u{2753}-\u{2757}\u{2764}\u{2B50}\u{FE0F}]/u;
(async () => {
  const b = await chromium.launch(); const errs = [], bad = [];
  async function fresh(vp, o) {
    o = o || {};
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(vp.width + ": " + e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(vp.width + ": " + m.text()); });
    page.on("response", r => { if (r.status() >= 400 && /localhost:8153/.test(r.url())) bad.push(r.status() + " " + r.url()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak() {}, cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); });
    await page.goto("http://localhost:8153/player-dashboard.html?wip=all&landmarks=1&dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
    if (!o.keepOnboarding) await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
    return { ctx, page };
  }
  const clear = page => page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); });
  const bodyText = page => page.evaluate(() => document.body.innerText);

  // ---- the Chief's intro is a real pop-up (fresh save, onboarding on)
  { const { ctx, page } = await fresh({ width: 1024, height: 600 }, { keepOnboarding: true });
    await page.waitForSelector("#obRing", { timeout: 8000 });
    const ch = await page.evaluate(() => { const r = document.getElementById("obRing"), v = r.closest(".veil"), b = r.getBoundingClientRect(); return { veil: !!v, corner: document.querySelectorAll(".ring").length, cx: b.left + b.width / 2, cy: b.top + b.height / 2, w: innerWidth, h: innerHeight, ans: document.getElementById("obAnswer").getBoundingClientRect().height }; });
    ok(ch.veil && ch.corner === 0, "chief intro is a centred veil pop-up, not the corner banner");
    ok(Math.abs(ch.cx - ch.w / 2) < 40 && Math.abs(ch.cy - ch.h / 2) < 120 && ch.ans >= 44, "chief pop-up is centred and Answer is finger sized");
    ok(!EMO.test(await bodyText(page)), "no emoji on the Chief pop-up");
    if (shots) await page.screenshot({ path: shots + "/w21-chief.png" });
    await page.click("#obAnswer"); await page.waitForSelector("#obWelcome"); ok(true, "Answer opens the welcome call");
    await ctx.close(); }

  for (const vp of [{ width: 1024, height: 600 }, { width: 1280, height: 800 }]) {
    const tag = vp.width + "x" + vp.height + ": ";
    const { ctx, page } = await fresh(vp);
    // empty state: no emoji
    ok(!EMO.test(await bodyText(page)), tag + "no emoji in the empty / no-case chrome");
    await page.waitForSelector("#chiefOffer", { timeout: 8000 }); ok(/The Chief/.test(await bodyText(page)) && await page.locator("#chiefOffer .cc-ico svg, #chiefOffer .cc-ico img").count() >= 1 && !EMO.test(await page.locator("#chiefOffer").innerText()), tag + "the Chief's new-case call uses a vector icon or portrait and no emoji"); await page.click("#chiefOfferLater"); await page.waitForTimeout(300);
    // header
    const hd = await page.evaluate(() => { const c = document.getElementById("agentChip"), cs = getComputedStyle(c), logo = document.getElementById("brandLogo"), nm = c.querySelector(".who-name"), lr = logo.getBoundingClientRect(), nr = nm.getBoundingClientRect();
      return { tag: c.tagName, bg: cs.backgroundColor, bw: cs.borderTopWidth, logoIn: c.contains(logo), gap: nr.left - lr.right, h: c.getBoundingClientRect().height, passBtn: !!document.getElementById("passportBtn"), music: !!document.querySelector(".bar .lbl") && /Music/.test(document.querySelector(".bar").innerText), settings: !!document.getElementById("settingsBtn") }; });
    ok(hd.tag === "BUTTON" && hd.logoIn && hd.bg === "rgba(0, 0, 0, 0)" && hd.bw === "0px", tag + "logo + name/rank are ONE pill-free control");
    ok(hd.gap >= 0 && hd.gap < 24 && hd.h >= 44, tag + "logo sits directly beside the name, 44px+ tall");
    ok(!hd.passBtn && !hd.music && hd.settings, tag + "no standalone Passport or Music in the top bar; Settings stays");
    // passport pop-over under the control
    await page.click("#agentChip"); await page.waitForSelector("#passportPop");
    const pp = await page.evaluate(() => { const p = document.getElementById("passportPop").getBoundingClientRect(), c = document.getElementById("agentChip").getBoundingClientRect(); return { below: p.top >= c.bottom - 2, tiles: ["pfCities", "pfArrests", "pfLab"].every(i => !!document.getElementById(i)), fit: p.right <= innerWidth && p.bottom <= innerHeight, expanded: document.getElementById("agentChip").getAttribute("aria-expanded") }; });
    ok(pp.below && pp.tiles && pp.fit && pp.expanded === "true", tag + "Passport (cities, arrests, lab score) opens under the agent control");
    ok(!EMO.test(await bodyText(page)), tag + "no emoji in Passport");
    if (shots) await page.screenshot({ path: shots + "/w21-passport-" + vp.width + ".png" });
    await page.keyboard.press("Escape"); ok(await page.locator("#passportPop").count() === 0, tag + "Esc closes Passport");
    // Esc closes a sheet
    await page.click("#settingsBtn"); await page.waitForSelector("#layer .veil"); ok(!EMO.test(await page.evaluate(() => document.getElementById("layer").innerText)), tag + "no emoji in Settings");
    ok(/Music/i.test(await page.evaluate(() => document.getElementById("layer").innerText)), tag + "Music lives in Settings");
    await page.keyboard.press("Escape"); ok(await page.locator("#layer .veil").count() === 0, tag + "Esc closes Settings");
    // Labs without a case
    await page.click("#labsBtn"); await page.waitForSelector("#labsSheet #labsHelp"); ok(true, tag + "Labs opens with no case");
    await page.click("#labsHelp"); await page.waitForSelector("#cipherHelp");
    const notes = await page.locator("#cipherHelp [data-note]").count(); ok(notes >= 5, tag + "? Ciphers help lists " + notes + " cipher notes");
    ok(await page.locator("#cipherHelpBody h1").count() === 1, tag + "a cipher note is open in the help");
    await page.keyboard.press("Escape"); ok(await page.locator("#cipherHelp").count() === 0, tag + "Esc closes the cipher help");
    await page.evaluate(() => { const s = document.querySelector(".desk"); });
    const gone = await page.evaluate(() => { const t = JSON.stringify(SpycraftFactbook.ENTRIES.map(e => e.title + e.id)); return /Corroborating|Syndicate Rings|corroboration-routes|syndicate-tiers/i.test(t); });
    ok(!gone, tag + "Corroborating Clues & Syndicate Rings notes are gone");
    await clear(page);
    // new case: ONE case-file email
    if (await page.locator(".empty .btn.pink, #chiefOfferAnswer").count()) await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".rcard");   // (the Later at the top already filed a case) await clear(page); await page.waitForTimeout(600);
    const cm = await page.evaluate(() => { const c = __desk.state().cases[0]; return { n: c.comms.length, subj: c.comms.map(m => m.subject), inside: c.board.filter(x => x.type === "scene").every(x => c.comms[0].body.indexOf(x.text) !== -1), unread: CaseEngine.unreadCounts(__desk.state()).all, title: c.title, num: c.number }; });
    ok(cm.n === 1 && cm.subj[0] === "New case file" && cm.inside && cm.unread === 1, tag + "one 'New case file' email carries the scene details (" + cm.n + " comm)");
    const bar = await page.evaluate(() => { const bar = document.querySelector(".bar"); return { text: bar.innerText, caseBtn: !!document.getElementById("caseBtn"), labs: !!document.getElementById("labsBtn") }; });
    ok(!bar.text.includes(cm.title), tag + "full case title is not in the top bar");
    ok(!EMO.test(bar.text) && bar.caseBtn && bar.labs, tag + "top bar has Case file + Labs and no emoji");
    // case file shows the full title; Labs opens reliably inside a case
    await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet");
    ok((await page.evaluate(() => document.getElementById("dossierSheet").innerText)).includes(cm.title) || await page.evaluate(t => document.body.innerText.includes(t), cm.title), tag + "the full case title appears in the Case file");
    await page.keyboard.press("Escape"); ok(await page.locator("#dossierSheet").count() === 0, tag + "Esc closes the Case file");
    for (let i = 0; i < 3; i++) { await page.click("#labsBtn"); await page.waitForSelector("#labsHelp"); await page.keyboard.press("Escape"); await page.waitForTimeout(80); }
    ok(true, tag + "Labs opens reliably 3x inside a case");
    // comms drawer + Esc
    await page.click("#commsBtn"); await page.waitForTimeout(300); ok(!EMO.test(await bodyText(page)), tag + "no emoji in Comms");
    await page.keyboard.press("Escape"); await page.waitForTimeout(150); ok(await page.evaluate(() => !__desk.view().drawer), tag + "Esc closes Comms");
    // city panel
    await page.evaluate(() => { const c = __desk.state().cases[0]; __desk.setStage("scene"); __desk.render(); }); await page.waitForTimeout(300);
    const sp = await page.evaluate(() => { const sc = document.getElementById("scene"); if (!sc || sc.hidden) return null; const hero = sc.querySelector(".sc-hero").getBoundingClientRect(); return { ftab: !!sc.querySelector(".ftab"), who: (sc.querySelector("#sceneDialog .sc-who b") || {}).textContent, label: (sc.querySelector("#sceneDialog .sc-label") || {}).textContent, hero: hero.height, warrantRow: !!sc.querySelector("#sceneWarrant .sc-wpill"), warrantInActions: !!sc.querySelector("#sceneActions .sc-wpill"), emo: /[\u{1F300}-\u{1FAFF}\u{FE0F}]/u.test(sc.innerText), fits: sc.scrollHeight <= sc.clientHeight + 4 || getComputedStyle(sc).overflowY !== "visible" }; });
    ok(sp && !sp.ftab && /Sofia/.test(sp.who || "") && !/HQ/.test(sp.who || "") && sp.label === "On the scene", tag + "scene findings come from Sofia, 'On the scene' (" + (sp && sp.who) + ")");
    ok(sp && sp.hero >= 100 && sp.warrantRow && !sp.warrantInActions && !sp.emo, tag + "city image frame " + (sp && Math.round(sp.hero)) + "px; warrant status separate from actions");
    if (shots) await page.screenshot({ path: shots + "/w21-scene-" + vp.width + ".png" });
    // city badges on the map
    await page.evaluate(() => { __desk.setStage("map"); __desk.render(); }); await page.waitForTimeout(300);
    await page.evaluate(() => { const c = __desk.state().cases[0], p = WorldFactbook.findPlace(c.route[0]); __desk.map().focusRegion(p.lat, p.lon, 20); __desk.map().selectPlace(c.route[0]); }); await page.waitForTimeout(500);
    const bd = await page.evaluate(() => { const g = document.querySelector(".cm-fx-city .cm-lm"); if (!g) return null;
      if (g.classList.contains("cm-iso") || g.tagName === "use") { const iso = document.querySelector(".cm-fx-city > g > g.cm-iso"); return { iso: true, n: iso.querySelectorAll("polygon").length + iso.querySelectorAll("image").length, standing: 1, hero: iso.querySelectorAll("image").length > 0 || iso.querySelectorAll("polygon").length > 0, circle: !!iso.querySelector(".cm-lm-base"), w: iso.getBoundingClientRect().width }; }
      const blds = g.querySelectorAll(".cm-lm-bld"), ground = g.querySelector(".cm-lm-ground").getBoundingClientRect(); let standing = 0; blds.forEach(x => { if (x.getBoundingClientRect().bottom <= ground.bottom + 1.5) standing++; }); return { n: blds.length, standing, hero: !!g.querySelector(".cm-lm-shape"), circle: !!g.querySelector(".cm-lm-base"), w: g.getBoundingClientRect().width }; });
    ok(bd && bd.w >= 30, tag + "skyline is " + (bd && Math.round(bd.w)) + "px wide, readable");
    if (shots) await page.screenshot({ path: shots + "/w21-badge-" + vp.width + ".png" });
    // Natural Earth audit: Atlantic Canada / St. Lawrence
    const ne = await page.evaluate(async () => { const j = await (await fetch("./data/geo/land.json")).json(), d = await (await fetch("./data/geo/land-detail.json")).json(); const ca = j.countries.find(c => c.iso2 === "CA"); const pts = ca.rings.reduce((a, r) => a + r.length / 2, 0); return { src: j.src, countries: j.countries.length, caPts: pts, detail: d.src, detailCa: d.countries.find(c => c.iso2 === "CA").rings.reduce((a, r) => a + r.length / 2, 0) }; });
    ok(ne.src === "ne_50m" && ne.countries >= 230 && ne.caPts > 1500 && ne.detail === "ne_10m" && ne.detailCa > 10000, tag + "basemap is Natural Earth 1:50m world + 1:10m close-up detail (" + ne.countries + " shapes, Canada " + ne.caPts + " pts)");
    await page.evaluate(() => __desk.map().focusRegion(47.5, -63, 7)); await page.waitForTimeout(400);
    if (shots) await page.screenshot({ path: shots + "/w21-stlawrence-" + vp.width + ".png" });
    await ctx.close();
  }
  const man = JSON.parse(fs.readFileSync(path.join(root, "sw-manifest.json"), "utf8")); ok(man.bytes < 45 * 1024 * 1024, "sw-manifest (practical budget ~25 MB) under 45 MB (" + (man.bytes / 1048576).toFixed(1) + " MB)");
  await b.close(); srv.close();
  ok(errs.length === 0, "no console errors: " + errs.slice(0, 3).join(" | ")); ok(bad.length === 0, "no failed asset requests: " + bad.slice(0, 3).join(" | "));
  console.log("wave21-e2e: " + n + " checks OK");
})().catch(e => { console.error(e); process.exit(1); });
