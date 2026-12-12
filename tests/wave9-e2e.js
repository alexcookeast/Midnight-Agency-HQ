// Browser test for Wave 9: Great Lakes water, brief/What-next agreement, landmark clues, real treasures and photo-slot fallback (NODE_PATH=$(npm root -g) node tests/wave9-e2e.js). Port 8139.
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8139);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true, serviceWorkers: "block" }); const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const photoReqs = []; page.on("request", r => { if (/assets\/(treasures|cities)\/[^/]+\.(jpe?g|png|webp)$/.test(r.url())) photoReqs.push(r.url()); });
  await page.route(/open-meteo|googleapis/, r => r.abort()); await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "off"); } catch (e) {} });
  await page.goto("http://localhost:8139/player-dashboard.html?dev=1&layout=classic&speed=30"); await page.waitForSelector(".cm-country");
  await page.evaluate(() => (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })())); await page.click("text=Take a new case"); await page.waitForSelector("#nextBar");
  // ---- 2. the opening brief and "What next?" give the same first step (agent and place)
  const briefTxt = await page.evaluate(() => document.querySelector(".card.brief").innerText), nextTxt = await page.locator("#nextBar .nx-s").innerText();
  const who = /Send (.+?) to (.+?)\./.exec(nextTxt); ok(who, "What next? names an agent and a city: " + nextTxt);
  ok(briefTxt.indexOf("Send " + who[1] + " to " + who[2]) !== -1, "the mission brief recommends the same agent and place: [" + briefTxt.replace(/\n/g, " | ") + "] vs [" + nextTxt + "]");
  ok(!/Call first|then Send|Tap Dispatch/.test(briefTxt), "the brief never mentions the removed blind Send button");
  // ---- 4. a real treasure drives the case; the dossier shows it with a placeholder photo slot (no inline svg art)
  const t = await page.evaluate(() => { const c = __desk.state().cases[0], T = Treasures.byId(c.crime.treasure); return { id: T.id, name: T.name, venue: T.venue, city: T.placeId }; });
  ok(t.id && t.venue, "the case is about a real treasure: " + t.name + " at " + t.venue); ok((await page.locator(".card.brief, #nextBar").first().innerText()).length > 0, "desk rendered");
  ok(new RegExp(t.name.replace(/^The /, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(await page.evaluate(() => document.body.innerText + " " + __desk.state().cases[0].board.map(b => b.text).join(" "))), "the treasure's name appears in the case text");
  await page.click("#caseBtn").catch(() => {}); await page.waitForTimeout(300);
  for (let i = 0; i < 4 && !(await page.locator("#dsObjectArt").count()); i++) { const nx = page.locator("#layer .btn.pink, #layer button:has-text('Next')").first(); if (await nx.count()) await nx.click(); await page.waitForTimeout(200); }
  if (await page.locator("#dsObjectArt").count()) {
    ok(await page.locator("#dsObjectArt .ph").count() === 1 && await page.locator("#dsObjectArt svg").count() === 0, "no photo yet: a plain placeholder shows, not drawn svg art"); ok((await page.locator("#dsObjectName").innerText()) === t.name, "the dossier names the real treasure"); ok(new RegExp(t.venue).test(await page.locator("#layer").innerText()), "the dossier says where it is kept");
    ok(await page.locator("#dsObjectArt").getAttribute("data-photo") === "none", "slot is marked as having no photo (nothing requested: index.json is empty)");
  }
  { const have = new Set(["treasures", "cities"].flatMap(d => JSON.parse(fs.readFileSync(path.join(root, "assets", d, "index.json"), "utf8")).files.map(f => d + "/" + f)));
    const stray = photoReqs.filter(u => !have.has(u.split("/assets/")[1])); ok(stray.length === 0, "only photo files listed in index.json are requested (no 404 noise): " + stray.join(",")); }
  await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; });
  // ---- dropping a photo in just works: serve an index.json that lists it and the file itself
  const page2 = await ctx.newPage(); await page2.route(/open-meteo|googleapis/, r => r.abort()); await page2.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "off"); } catch (e) {} });
  await page2.route("**/assets/treasures/index.json", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ files: [t.id + ".jpg"] }) })); await page2.route("**/assets/treasures/" + t.id + ".jpg", r => r.fulfill({ contentType: "image/png", body: PNG }));
  await page2.route("**/assets/cities/index.json", r => r.fulfill({ contentType: "application/json", body: JSON.stringify({ files: ["c-fr-paris.webp"] }) })); await page2.route("**/assets/cities/c-fr-paris.webp", r => r.fulfill({ contentType: "image/png", body: PNG }));
  await page2.goto("http://localhost:8139/player-dashboard.html?dev=1&layout=classic&speed=30"); await page2.waitForFunction(() => window.ImageAssets && window.Treasures);
  const slots = await page2.evaluate(async t => { const a = document.createElement("div"), c = document.createElement("div"), d = document.createElement("div"); document.body.append(a, c, d);
    ImageAssets.mountTreasure(a, { id: t.id, name: t.name, venue: t.venue }); ImageAssets.mountCity(c, { id: "c-fr-paris", city: "Paris", country: "France", iso2: "FR" }, { isDay: true }); ImageAssets.mountCity(d, { id: "c-it-rome", city: "Rome", country: "Italy", iso2: "IT" }, { isDay: false });
    const before = [a, c, d].map(x => x.querySelector(".ph") ? "ph" : "?"); await new Promise(r => setTimeout(r, 700)); return { before, a: a.getAttribute("data-photo"), c: c.getAttribute("data-photo"), d: d.getAttribute("data-photo"), ai: !!a.querySelector("img.photo"), ci: !!c.querySelector("img.photo"), dph: !!d.querySelector(".ph-city.night"), alt: a.querySelector("img") && a.querySelector("img").alt }; }, t);
  ok(slots.before.every(x => x === "ph"), "the placeholder is there instantly while the photo loads"); ok(slots.a === "real" && slots.ai && slots.alt === t.name, "a dropped-in treasure photo replaces the placeholder"); ok(slots.c === "real" && slots.ci, "a dropped-in city photo replaces the placeholder"); ok(slots.d === "none" && slots.dph, "a city with no photo keeps its clean night placeholder");
  await page2.close();
  // ---- 1. lakes and the Seaway render as water with a shoreline
  await page.evaluate(() => { const m = __desk.map(); m.fitPlaces(["c-us-chicago", "c-ca-quebec-city", "c-ca-thunder-bay"], 0); }); await page.waitForTimeout(500);
  const w = await page.evaluate(() => { const sea = getComputedStyle(document.documentElement).getPropertyValue("--sea").trim().toLowerCase(), lakes = [...document.querySelectorAll(".cm-lake")], ch = [...document.querySelectorAll(".cm-channel")], sh = [...document.querySelectorAll(".cm-chshore")];
    const big = lakes.filter(l => l.getBoundingClientRect().width > 0).filter(l => l.getAttribute("data-lake") && /Superior|Michigan|Huron|Erie|Ontario/.test(l.getAttribute("data-lake"))).map(l => { const b = l.getBoundingClientRect(); return { n: l.getAttribute("data-lake"), w: b.width, h: b.height, fill: getComputedStyle(l).fill, stroke: getComputedStyle(l).stroke, sw: parseFloat(getComputedStyle(l).strokeWidth) }; });
    const rgb = c => { const m = /(\d+), (\d+), (\d+)/.exec(c); return m ? "#" + [1, 2, 3].map(i => (+m[i]).toString(16).padStart(2, "0")).join("") : c; };
    const names = ch.map(c => c.getAttribute("data-lake")); const seen = {}, uniq = big.filter(l => !seen[l.n] && (seen[l.n] = 1)); return { sea, big: uniq.map(l => Object.assign(l, { fill: rgb(l.fill) })), names, shores: sh.length, order: [...document.querySelectorAll(".cm-land, .cm-lakes, .cm-rivers")].map(e => e.getAttribute("class")).join(">") }; });
  ok(w.big.length === 5, "all five Great Lakes are drawn: " + w.big.map(l => l.n).join(", ")); ok(w.big.every(l => l.fill === w.sea && l.sw >= 0.5 && l.stroke !== "none"), "lakes are filled with the sea colour and have a visible shoreline"); ok(w.big.every(l => l.w > 15 && l.h > 8), "lakes are big enough to read on screen: " + w.big.map(l => l.n.replace("Lake ", "") + " " + Math.round(l.w) + "x" + Math.round(l.h)).join(", "));
  ok(w.names.indexOf("St. Lawrence River") !== -1 && w.shores >= 6, "the St. Lawrence Seaway has a channel with shoreline"); ok(/cm-land.*cm-lakes.*cm-rivers/.test(w.order), "water is painted over the land and under the rivers: " + w.order);
  ok(await page.evaluate(() => { const l = document.querySelector(".cm-lake"); return getComputedStyle(l).pointerEvents === "none"; }), "tapping a lake still reaches the country beneath");
  // ---- 3. clues: landmark/cultural, never a continent giveaway; the quiz can be answered from the Fact card's "Famous for" line
  const stats = await page.evaluate(async () => { let lm = 0, parts = 0, cont = 0, sample = []; const CE = CaseEngine;
    for (let i = 0; i < 12; i++) { const s = __desk.state(), c = CE.createCase(s, __desk.ctx(), {}); Object.keys(c.stops).forEach(k => c.stops[k].parts.forEach(p => { parts++; if (p.key === "landmark") { lm++; if (sample.length < 4) sample.push(p.text); } if (/somewhere in|continent/.test(p.text) || p.key === "region") cont++; })); s.cases.pop(); }
    return { lm, parts, cont, sample }; });
  ok(stats.cont === 0, "no clue ever says the next stop is somewhere in a continent"); ok(stats.lm >= 6, "landmark / cultural clues are common: " + stats.lm + "/" + stats.parts + " e.g. " + stats.sample[0]);
  await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; const c = __desk.state().cases[0]; c.progress = 0; Object.keys(c.stops).forEach(k => { c.stops[k].delivered = true; }); window.__setLead = i => { c.lead = i; __desk.view().caseId = c.id; __desk.render(); }; });
  let found = false; for (const i of await page.evaluate(() => Object.keys(__desk.state().cases[0].stops).map(Number).filter(x => x > 0))) { await page.evaluate(k => window.__setLead(k), i); if (await page.locator('#focusCard .quiz[data-qk$=":landmark"]:not(.done)').count()) { found = true; break; } }
  if (!found) { for (let tries = 0; tries < 30 && !found; tries++) { await page.evaluate(() => { const s = __desk.state(), c = CaseEngine.createCase(s, __desk.ctx(), {}); c.progress = 0; Object.keys(c.stops).forEach(k => { c.stops[k].delivered = true; }); s.cases.splice(0, 0, s.cases.pop()); window.__setLead = i => { c.lead = i; __desk.view().caseId = c.id; __desk.render(); }; window.__keys = Object.keys(c.stops).map(Number).filter(x => x > 0); }); for (const i of await page.evaluate(() => window.__keys)) { await page.evaluate(k => window.__setLead(k), i); if (await page.locator('#focusCard .quiz[data-qk$=":landmark"]:not(.done)').count()) { found = true; break; } } } }
  ok(found, "a landmark question shows up in the focused clue card"); const q = page.locator('#focusCard .quiz[data-qk$=":landmark"]').first(); const qt = await q.innerText();
  ok(/^Which country is (home to|famous for) /i.test(qt) && !/Americas|Europe\b|Asia\b|Africa\b|Oceania/.test(qt.split("\n")[0]), "the question is a landmark/culture question, not a continent: " + qt.split("\n")[0]);
  const qk = await q.getAttribute("data-qk"); await q.locator(".q-hint").click(); ok((await page.locator(`.quiz[data-qk="${qk}"] .q-msg`).innerText()).trim().length > 8, "Need a Hint? still works for landmark questions");
  await page.locator(".cchip").first().click(); await page.locator(".cand.open .btn", { hasText: "Fact" }).click(); ok(/Famous for/.test(await page.locator(".cand.open .facts").innerText()), "the Fact card has a 'Famous for' line to deduce from");
  ok(errs.length === 0, "no page errors: " + errs.join(" | "));
  console.log("wave9 e2e OK -", n, "checks"); await b.close(); srv.close(); process.exit(0);
})().catch(e => { console.error(e); srv.close(); process.exit(1); });
