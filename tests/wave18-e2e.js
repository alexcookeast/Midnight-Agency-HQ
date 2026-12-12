// Browser test for Wave 18 (P1 playthrough fixes): city details close, Comms swap, header, dossier height, trait labels, audio toggles.
// NODE_PATH=$(npm root -g) node tests/wave18-e2e.js   (port 8144)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8144);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "on"); } catch (e) {} window.__spoken = [];
      window.SpeechSynthesisUtterance = function (t) { this.text = t; };
      Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__spoken.push(u.text), cancel() {}, getVoices() { return []; }, speaking: false, addEventListener() {} } }); });
    await page.goto("http://localhost:8144/player-dashboard.html?dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country"); await page.waitForTimeout(700); await page.evaluate(() => { const l = document.getElementById("obLater"); if (l) l.click(); }); 
    await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); AgentRoster.luckyBreakChance = () => 0; }); await page.click("text=Take a new case"); await page.waitForSelector(".rcard");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.waitForTimeout(1000);
    return { ctx, page };
  }
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    const { ctx, page } = await fresh(vp);
    // ---- header
    const h = await page.evaluate(() => { const bar = document.getElementById("bar"), q = s => document.querySelector(s), btn = id => document.getElementById(id), txt = id => btn(id) && btn(id).textContent.replace(/\s+/g, " ").trim(),
      r = bar.getBoundingClientRect(), kids = [...bar.children].map(e => e.getBoundingClientRect());
      return { cluster: !!(q("#agentChip #brandLogo") && q("#agentChip .who-name")), labsInBar: !!bar.querySelector("#labsBtn"), noBrief: !btn("dossierBtn"), noCaseBtnInBar: ![...bar.querySelectorAll("button")].some(x => x.textContent.trim() === "+ Case"),
        dev: !!btn("devBtn"), comms: txt("commsBtn"), fb: txt("factbookBtn"), commsSize: btn("commsBtn").getBoundingClientRect(), fbSize: btn("factbookBtn").getBoundingClientRect(), barH: r.height, overflowX: document.documentElement.scrollWidth <= innerWidth, offscreen: kids.some(k => k.right > innerWidth + 1) }; });
    ok(h.cluster, tag + "logo and New Recruit badge share one top-bar cluster");
    ok(h.labsInBar && h.noBrief && h.noCaseBtnInBar && h.dev, tag + "Labs is in the header, Dossier Brief is merged away, + Case moved behind the dev panel");
    ok(!/Comms/.test(h.comms) && !/Factbook/.test(h.fb) && h.commsSize.width >= 44 && h.fbSize.width >= 44 && h.commsSize.height >= 44, tag + "Comms and Factbook are compact icon buttons with 44px targets");
    ok(h.overflowX && !h.offscreen, tag + "the header fits the screen");
    await page.click("#devBtn"); await page.waitForSelector("#devNewCase"); ok(await page.evaluate(() => __desk.popupBusy()), tag + "the dev panel is a normal popup"); await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });
    // ---- city details: explicit close + backdrop dismiss
    await page.evaluate(() => __desk.map().selectPlace("tokyo")); await page.waitForSelector("#detailBtn"); await page.click("#detailBtn");
    await page.waitForFunction(() => document.getElementById("intel").classList.contains("open"));
    const ix = await page.evaluate(() => { const x = document.getElementById("intelClose"), r = x.getBoundingClientRect(), i = document.getElementById("intel").getBoundingClientRect(); return { txt: x.textContent, h: r.height, w: r.width, inside: r.right <= i.right + 1 && r.top >= i.top - 1 }; });
    ok(ix.txt === "Close" && ix.h >= 44 && ix.inside, tag + "city details has an explicit Close control (" + ix.w + "x" + ix.h + ")");
    await page.click("#intelClose"); await page.waitForTimeout(350); ok(!(await page.evaluate(() => document.getElementById("intel").classList.contains("open"))) && !(await page.evaluate(() => document.getElementById("intelBackdrop").classList.contains("on"))), tag + "Close dismisses it and its backdrop");
    await page.click("#detailBtn"); await page.waitForFunction(() => document.getElementById("intel").classList.contains("open")); await page.mouse.click(40, vp.height / 2);
    await page.waitForTimeout(350); ok(!(await page.evaluate(() => document.getElementById("intel").classList.contains("open"))), tag + "tapping outside (backdrop) dismisses it too");
    // ---- Comms swaps the city panels out
    await page.evaluate(() => __desk.map().selectPlace("tokyo")); await page.click("#detailBtn"); await page.waitForFunction(() => document.getElementById("intel").classList.contains("open"));
    await page.click("#commsBtn"); await page.waitForSelector("#drawer.open");
    const sw = await page.evaluate(() => ({ intel: document.getElementById("intel").classList.contains("open"), card: !!document.querySelector(".cm-card, .citycard"), side: document.querySelector(".desk").classList.contains("side-open"), close: document.querySelector("#drawer .drawer-h button:last-child").textContent, drawerRight: document.getElementById("drawer").getBoundingClientRect().right <= innerWidth + 1 }));
    ok(!sw.intel && !sw.card && !sw.side, tag + "Comms swaps out the city details, card and side panel (never two sidebars)");
    ok(sw.close === "Close" && sw.drawerRight, tag + "the Comms drawer closes with 'Close'");
    await page.click("#drawer .drawer-h button:last-child"); await page.waitForTimeout(300);
    // ---- Dossier: one height across all tabs; labelled traits; close labels
    await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet");
    const heights = {}; for (const t of ["Suspect", "Clues", "History"]) { await page.click('#dossierTabs button:has-text("' + t + '")'); await page.waitForTimeout(250); heights[t] = await page.evaluate(() => { const r = document.getElementById("dossierSheet").getBoundingClientRect(); return { h: Math.round(r.height), top: Math.round(r.top), fits: r.bottom <= innerHeight + 1 }; }); }
    const hs = Object.values(heights);
    ok(hs.every(x => x.h === hs[0].h && x.top === hs[0].top && x.fits), tag + "the Dossier keeps one height and position on every tab: " + JSON.stringify(heights));
    await page.click('#dossierTabs button:has-text("Clues")'); ok(await page.locator("#dossierBriefBtn").count() === 1, tag + "the case briefing button sits on the Clues tab row (one button, not two)");
    await page.click('#dossierTabs button:has-text("Suspect")'); await page.waitForTimeout(200);
    if (await page.locator(".sus").count()) { await page.locator(".sus").first().click(); await page.waitForSelector("#traitGrid"); }
    const tg = await page.evaluate(() => { const g = document.getElementById("traitGrid"); return g ? { keys: [...g.querySelectorAll(".tg-k")].map(e => e.textContent), vals: [...g.querySelectorAll(".tg-v")].map(e => e.textContent), chips: document.querySelectorAll("#dossierSheet .tchip").length, labelled: [...document.querySelectorAll("#dossierSheet .trait")].every(e => /^[A-Z][A-Za-z ]+: /.test(e.textContent.trim())) } : null; });
    ok(tg && tg.keys.length >= 4 && tg.keys.every(k => /\S/.test(k)) && tg.vals.every(v => /^[A-Z]/.test(v)) && tg.chips === 0, tag + "every trait uses one 'Label: Value' format: " + (tg && tg.keys.map((k, i) => k + "=" + tg.vals[i]).join(", ")));
    ok(tg.labelled, tag + "the notebook rows are labelled the same way (Label: value)");
    await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; });
    // ---- audio toggles
    await page.click("#settingsBtn"); await page.waitForSelector("#setVoices");
    ok(await page.locator("#setAmbient").count() === 1, tag + "Settings has separate Voices and Ambient noise toggles");
    await page.click("#setAmbient"); const amb = await page.evaluate(() => ({ on: Ambience.ambientOn(), lv: Ambience.levels({ enabled: true, music: true, bed: true, ambient: Ambience.ambientOn(), speaking: false }).bed }));
    ok(!amb.on && amb.lv === 0, tag + "Ambient noise off silences the bed"); await page.click("#setAmbient");
    await page.click("#setVoices"); await page.evaluate(() => { window.__spoken.length = 0; });
    await page.evaluate(() => { document.getElementById("layer").innerHTML = ""; VoicePlayer.cancel(); });
    await page.evaluate(() => __desk.map().selectPlace("tokyo")); await page.waitForTimeout(300);
    ok(await page.evaluate(() => localStorage.getItem("ma_voices")) === "off", tag + "Voices off is remembered"); await page.click("#settingsBtn"); await page.click("#setVoices");
    await ctx.close();
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave18 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
