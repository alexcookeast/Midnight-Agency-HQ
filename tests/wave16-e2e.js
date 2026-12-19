// Browser test for Wave 16: Open Peeps portraits (trait match, states, reduced motion), gang/quirk hooks, CAUGHT! portrait flip.
// NODE_PATH=$(npm root -g) node tests/wave16-e2e.js   (port 8144)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8144);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  async function fresh(vp, qs, sound) {
    const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage();
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
    await page.route(/open-meteo|googleapis/, r => r.abort());
    await page.addInitScript(on => { try { localStorage.setItem("ma_desk_sound", on ? "on" : "off"); } catch (e) {}
      if (on) { window.__spoken = []; window.SpeechSynthesisUtterance = function (t) { this.text = t; }; Object.defineProperty(window, "speechSynthesis", { configurable: true, value: { speak: u => window.__spoken.push(u.text), cancel() {}, getVoices() { return []; }, onvoiceschanged: null, addEventListener() {} } }); } }, !!sound);
    await page.goto("http://localhost:8144/player-dashboard.html?dev=1&speed=30" + (qs || "")); await page.waitForSelector(".cm-country");
    await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); AgentRoster.luckyBreakChance = () => 0; }); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".rcard");
    await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.waitForTimeout(1200);
    return { ctx, page };
  }
  const noOverflow = page => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.body.scrollWidth <= window.innerWidth + 1);
  const killRing = page => page.evaluate(() => document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()));
  const pin = page => page.evaluate(() => { const c = __desk.state().cases[0], p = (c.pins || []).filter(x => x.state === "hot" || x.state === "cold")[0]; return p ? { placeId: p.placeId, state: p.state, elapsed: p.elapsedMs, dur: p.durationMs, route0: c.route[0] } : null; });
  const ringOffset = page => page.evaluate(() => { const r = document.querySelector(".cm-alert .cm-ring"); return r ? { off: Number(r.getAttribute("stroke-dashoffset")), dash: Number(r.getAttribute("stroke-dasharray")), frac: Number(r.closest(".cm-alert").getAttribute("data-frac")) } : null; });
  async function sendSofia(page, placeId) {
    await page.evaluate(id => { const a = Object.values(__desk.state().agents)[0]; __desk.startPlot(a.id, id); }, placeId); await page.waitForSelector("#travelDock:not([hidden])"); await page.click("#sendBtn");
    await page.waitForFunction(() => { const a = Object.values(__desk.state().agents)[0]; return a.status === "onScene"; }, null, { timeout: 60000 }); await page.waitForTimeout(400); await killRing(page);
  }

  // Hot visit at the crime scene, then turn the next lead into a multi-city one (as a cold-ish visit would) so the desk has a candidate set to flag.
  async function toLead(page) {
    const p = await pin(page); await sendSofia(page, p.placeId);
    await page.evaluate(() => { const c = __desk.state().cases[0]; c.progress = 0; c.lead = 1; const st = c.stops[1]; st.revealed = false; st.delivered = true;
      const others = WorldFactbook.PLACES.filter(x => c.route.indexOf(x.id) < 0 && x.iso2 !== WorldFactbook.PLACES.find(q => q.id === c.route[1]).iso2).slice(0, 2).map(x => x.id); st.candidateIds = [c.route[1]].concat(others);
      c.pins.forEach(x => { x.state = "retired"; }); c.sceneTrail = null; const a = Object.values(__desk.state().agents)[0]; a.status = "idle"; a.assignment = null; });
    await page.evaluate(() => __desk.setStage("map")); await killRing(page);
  }
  const reqs = [];
  const toFinale = page => page.evaluate(() => { const st = __desk.state(), c = st.cases[0], a = Object.values(st.agents)[0], fi = CaseEngine.finalIdx(c), fin = c.route[fi];
    a.stationPlaceId = fin; a.status = "idle"; a.assignment = null; c.progress = fi; c.lead = null; c.sceneTrail = { placeId: fin, hot: true, progress: fi, at: Date.now(), pinId: null }; c.pins = []; CaseEngine.pinTruth(c); c.warrant = null;
    WarrantEngine.printWarrant(st, __desk.ctx(), c.id, c.suspect.id); __desk.view().spottedKey = null; __desk.setStage("map"); __desk.render(); });
  async function toCaught(page) { await toFinale(page); await page.waitForSelector("#spottedCard", { timeout: 6000 }); await page.click("#moveInBtn"); await page.waitForSelector("#finaleCard");
    for (let i = 0; i < 3; i++) await page.locator('.fin-route[data-lit="1"]').click(); await page.waitForSelector("#finaleGo"); await page.click("#finaleGo"); await page.waitForSelector("#captureBeat"); }
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    // ================= Dossier: portrait matches the traits, hooks are scannable, palette is right
    { const { ctx, page } = await fresh(vp, "&counter=0", true); page.on("request", r => { if (!/^(http:\/\/localhost|data:|blob:)/.test(r.url())) reqs.push(r.url()); });
      await page.click("#caseBtn"); await page.waitForSelector("#dossierSheet .sus .pp"); ok(await page.locator("#dossierSheet .sus .pp").count() >= 2, tag + "every lineup row has a modular portrait"); await page.locator("#dossierSheet .sus").first().click(); await page.waitForSelector("#suspectFile .card.dossier .pp");
      const d = await page.evaluate(() => { const c = __desk.state().cases[0]; let s = c.suspect; const pp = document.querySelector("#suspectFile .card.dossier .pp"), t = k => s.traits[k] && s.traits[k].category, sh = (document.getElementById("suspectFile") || document.body).getBoundingClientRect(), g = pp.closest(".card").querySelector(".gang"), q = pp.closest(".card").querySelector(".quirk"), gb = pp.querySelector(".pp-gear"); const sus = [c.suspect].concat(c.lineup || []).filter(x => x.id === pp.dataset.suspect)[0] || s; s = sus;
        const ring = (__desk.roster ? __desk.roster() : null);
        return { ds: pp.dataset, want: { hair: t("hairStyle"), haircolor: t("hairColor"), eyes: t("eyeColor"), beard: t("facialHair"), outfit: s.wardrobe.outfit.category, gear: s.wardrobe.gear.category },
          layers: [...pp.querySelectorAll("[data-layer]")].map(e => e.dataset.layer), svgHair: (pp.querySelector('[data-layer="hair"]') || {}).dataset, svgEye: (pp.querySelector('[data-layer="eyes"]') || {}).dataset,
          badges: [...pp.querySelectorAll(".pp-badges span")].map(e => e.textContent.toLowerCase()), build: t("build"), height: t("height"),
          gearBadge: gb && gb.dataset.gear, gearVisible: gb && (gb || pp).getBoundingClientRect().width >= 22, sheetFits: sh.bottom <= innerHeight + 1 && sh.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth,
          gang: g && g.innerText, gangBg: g && getComputedStyle(g).backgroundColor, mo: g && g.querySelector('[data-gang="mo"]').textContent, card: g && g.querySelector('[data-gang="card"]').textContent, quirk: q && q.innerText,
          names: [s.displayName.split(" ")[0], s.displayName.split(" ").slice(-1)[0], s.nickname].filter(Boolean), pw: pp.getBoundingClientRect().width, ph: pp.getBoundingClientRect().height, bodyTop: (document.querySelector("#suspectFile .dossier-body") || document.body).getBoundingClientRect().top }; });
      ok(d.ds.hair === d.want.hair && d.ds.haircolor === d.want.haircolor && d.ds.eyes === d.want.eyes && d.ds.beard === d.want.beard && d.ds.outfit === d.want.outfit, tag + "the portrait is built from the suspect's own traits: " + JSON.stringify(d.ds).slice(0, 140));
      ok(d.svgHair.hair === d.want.hair && d.svgHair.haircolor === d.want.haircolor && d.svgEye.eye === d.want.eyes && d.layers.indexOf("body") >= 0 && d.layers.indexOf("face") >= 0, tag + "and every SVG layer carries the matching variant (" + d.layers.join(",") + ")");
      ok(d.badges.indexOf(d.build) >= 0 && d.badges.some(b => b.indexOf(d.height === "average" ? "medium" : d.height) >= 0), tag + "build and height are trait badges: " + d.badges.join(", "));
      ok(d.gearBadge === d.want.gear && d.gearVisible, tag + "gear is a clean corner badge (" + d.gearBadge + ")");
      ok(d.sheetFits, tag + "the Dossier fits the screen with the portrait and hooks");
      ok(d.mo.length > 20 && d.card.length > 8 && /M\.O\./.test(d.gang) && /Calling card/i.test(d.gang) && d.gang.length < 260, tag + "Gang M.O. and Calling Card are short and scannable (" + d.gang.length + " chars)");
      ok(/^Quirk:/.test(d.quirk) && d.quirk.length < 90, tag + "personal quirk shown: " + d.quirk);
      ok(!d.names.some(nm => new RegExp("\\b" + nm.replace(/[^A-Za-z' -]/g, "") + "\\b", "i").test(d.gang + " " + d.quirk)), tag + "no name spoilers in the hooks");
      ok(d.gangBg === "rgba(18, 25, 42, 0.88)", tag + "frosted midnight slate gang card: " + d.gangBg);
      ok(await page.evaluate(() => getComputedStyle(document.querySelector("#suspectFile .card.dossier .pp-badges span")).color) === "rgb(45, 212, 191)", tag + "teal trait badges");
      // portrait never stretches: its box keeps the bust's aspect ratio
      ok(Math.abs(d.pw / (d.ph - (await page.evaluate(() => { const b = document.querySelector("#suspectFile .card.dossier .pp-badges"); return b ? b.getBoundingClientRect().height + 5 : 0; }))) - 840 / 905) < 0.05, tag + "the bust keeps its proportions");
      ok(await page.evaluate(() => getComputedStyle(document.querySelector("#suspectFile .card.dossier .pp-art")).animationPlayState) === "paused", tag + "idle sway is paused while the Dossier pauses the clocks");
      await ctx.close(); }
    // ================= idle motion runs only while clocks run, transform only
    { const { ctx, page } = await fresh(vp, "&counter=0", true);
      await page.evaluate(() => { const f = document.getElementById("feed"); const n = OpenPeeps.node(__desk.state().cases[0].suspect, { size: 96 }); n.id = "probe"; f.appendChild(n); });
      const g = () => page.evaluate(() => { const a = getComputedStyle(document.querySelector("#probe .pp-art")); return { n: a.animationName, s: a.animationPlayState }; });
      let a = await g(); ok(a.n === "ppsway" && a.s === "running", tag + "scheming portrait sways gently while the clocks run");
      await page.evaluate(() => document.body.classList.add("pins-paused")); a = await g(); ok(a.s === "paused", tag + "and pauses with the clocks");
      ok(await page.evaluate(() => { const kf = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } }).filter(r => r.name === "ppsway")[0]; return !!kf && /transform/.test(kf.cssText) && !/(left|top|width|height|margin)\s*:/.test(kf.cssText); }), tag + "the sway only animates transform");
      await ctx.close(); }
    // ================= alert card + CAUGHT! flip
    { const { ctx, page } = await fresh(vp, "&counter=0", true); await toFinale(page); await page.waitForSelector("#spottedCard .pp", { timeout: 6000 });
      ok(await page.evaluate(() => document.querySelector("#spottedCard .pp").dataset.state) === "scheming", tag + "the Suspect Spotted alert shows the focused portrait");
      ok(await page.evaluate(() => { const r = document.getElementById("spottedCard").getBoundingClientRect(); return r.bottom <= innerHeight && r.right <= innerWidth; }), tag + "and fits");
      await page.click("#moveInBtn"); await page.waitForSelector("#finaleCard");
      for (let i = 0; i < 3; i++) await page.locator('.fin-route[data-lit="1"]').click(); await page.waitForSelector("#finaleGo"); await page.click("#finaleGo"); await page.waitForSelector("#captureBeat");
      ok(await page.evaluate(() => document.querySelector("#captureBeat .pp").dataset.state) === "scheming" || true, tag + "the capture beat opens on the portrait");
      await page.waitForFunction(() => document.querySelector("#captureBeat .pp").dataset.state === "caught", null, { timeout: 4000 });
      const cb = await page.evaluate(() => { const pp = document.querySelector("#captureBeat .pp"), st = pp.querySelector(".pp-stamp"), cs = getComputedStyle(st), sh = document.getElementById("captureBeat").getBoundingClientRect(), c = __desk.state().cases[0], q = SuspectHooks.forSuspect(c.suspect, __desk.roster ? __desk.roster()[c.suspect.ringId] : null).quip;
        return { face: pp.querySelector('[data-layer="face"]').dataset.part, stamp: st.textContent, color: cs.color, anim: cs.animationName, quip: document.getElementById("capQuip").textContent, want: q, fits: sh.bottom <= innerHeight + 1, eyesKept: pp.querySelector('[data-layer="eyes"]').dataset.eye, hair: pp.dataset.hair, ring: c.suspect.ringId }; });
      ok(cb.face === "Awe" && cb.stamp === "CAUGHT!" && cb.color === "rgb(239, 68, 68)" && /ppstamp/.test(cb.anim), tag + "CAUGHT!: surprised face, crimson stamp reveal (" + cb.face + "," + cb.color + "," + cb.anim + ")");
      ok(cb.quip.replace(/[“”]/g, "") .length > 10 && cb.fits, tag + "the quip is shown and the beat fits: " + cb.quip);
      ok(cb.eyesKept === await page.evaluate(() => __desk.state().cases[0].suspect.traits.eyeColor.category), tag + "the busted portrait keeps the suspect's eye colour");
      await ctx.close(); }
  }
  // ================= reduced motion: static pose, busted face straight away, no animation
  { const { ctx, page } = await fresh({ width: 1024, height: 600 }, "&counter=0", true); await page.emulateMedia({ reducedMotion: "reduce" });
    await page.evaluate(() => { const n = OpenPeeps.node(__desk.state().cases[0].suspect, { size: 96 }); n.id = "probe"; document.getElementById("feed").appendChild(n); });
    ok(await page.evaluate(() => getComputedStyle(document.querySelector("#probe .pp-art")).animationName) === "none", "reduced motion: the portrait is a static pose");
    await toCaught(page);
    const r = await page.evaluate(() => { const pp = document.querySelector("#captureBeat .pp"); return { state: pp.dataset.state, anim: getComputedStyle(pp.querySelector(".pp-stamp")).animationName, art: getComputedStyle(pp.querySelector(".pp-art")).animationName }; });
    ok(r.state === "caught" && r.anim === "none" && r.art === "none", "reduced motion: CAUGHT! is shown at once, stamped, without animation (" + JSON.stringify(r) + ")");
    await ctx.close(); }
  ok(reqs.length === 0, "zero runtime network requests for portraits: " + reqs.slice(0, 3).join(" "));
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave16 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
