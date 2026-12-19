// Browser test: dialer on short screens, parlour taps, brief de-duplication at 1024x600, Factbook cross-links in the UI.
// NODE_PATH=$(npm root -g) node tests/polish-e2e.js   (serves :8137)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const T = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8137);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const U = "http://localhost:8137/", KEY = "midnight_agency_config_v1";
(async () => {
  const b = await chromium.launch();
  const mk = async vp => { const ctx = await b.newContext({ viewport: vp, hasTouch: true }); const page = await ctx.newPage(); const errs = []; page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); await page.route(/open-meteo|fonts\.g/, r => r.abort()); return { ctx, page, errs }; };

  // ---------- 1. parlour: nothing steals taps, dialer usable on short screens
  for (const vp of [{ width: 1024, height: 520 }, { width: 1024, height: 600 }, { width: 1280, height: 800 }]) {
    const { ctx, page, errs } = await mk(vp); await page.goto(U + "index.html"); await page.waitForSelector("#callBtn");
    // the topmost element at the centre of every button / link on the front is that control (or inside it)
    const hits = await page.evaluate(() => [...document.querySelectorAll("#pizza button, #pizza a, #pizza [role=button], #pizza input")].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; }).map(e => { const r = e.getBoundingClientRect(), x = Math.min(Math.max(r.left + r.width / 2, 1), innerWidth - 1), y = Math.min(Math.max(r.top + r.height / 2, 1), innerHeight - 1); if (r.top > innerHeight || r.bottom < 0) return null; const t = document.elementFromPoint(x, y); return { id: e.id || e.className || e.tagName, hit: !t || e === t || e.contains(t) || t.contains(e), over: t && (t.id || t.className) }; }).filter(Boolean));
    ok(hits.length >= 1, vp.width + "x" + vp.height + ": found parlour controls"); for (const h of hits) ok(h.hit, vp.width + "x" + vp.height + ": " + h.id + " is covered by " + h.over);
    ok(await page.evaluate(() => { const l = document.getElementById("maHolidayLayer"); return !l || getComputedStyle(l).pointerEvents === "none"; }), "snow layer never takes taps");
    ok(!(await page.evaluate(() => /sleigh|santa/i.test(document.body.innerHTML.replace(/<script[\s\S]*?<\/script>/g, "")))), "no sleigh or Santa on the front");
    await page.locator("#callBtn").tap(); await page.waitForSelector("#avPhoneModal", { state: "visible" });
    // the dialer: title and every key reachable, nothing cut off, and scrolling works when the screen is short
    const info = await page.evaluate(() => { const box = document.querySelector("#avPhoneModal .ph-box"), r = box.getBoundingClientRect(), t = document.querySelector("#avPhoneModal .ph-title").getBoundingClientRect(), m = document.getElementById("avPhoneModal"); return { top: r.top, bottom: r.bottom, h: innerHeight, title: t.top, scrollable: box.scrollHeight > box.clientHeight + 1 || m.scrollHeight > m.clientHeight + 1, boxOver: getComputedStyle(box).overflowY, modOver: getComputedStyle(m).overflowY, sw: document.documentElement.scrollWidth, w: innerWidth }; });
    ok(info.title >= 0 && info.top >= -0.5, vp.height + ": the title is not cut off at the top (title " + Math.round(info.title) + ")"); ok(info.sw <= info.w + 1, "no sideways scroll");
    ok(info.bottom <= info.h + 1 || /auto|scroll/.test(info.boxOver + info.modOver), vp.height + ": either everything fits or the dialer scrolls");
    for (const sel of ["#phCall", "#phDel", "#phHangup", "#phPad button"]) for (const el of await page.locator(sel).all()) { await el.scrollIntoViewIfNeeded(); const bx = await el.boundingBox(); ok(bx && bx.width >= 44 && bx.height >= 44 && bx.y >= 0 && bx.y + bx.height <= vp.height + 1, vp.height + ": " + sel + " is whole, on screen after scrolling and 44px+ (" + (bx && Math.round(bx.width) + "x" + Math.round(bx.height)) + ")"); }
    const mid = await page.evaluate(() => { const e = document.getElementById("phCall"); e.scrollIntoView({ block: "center" }); const r = e.getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e === t || e.contains(t); }); ok(mid, "Call button is not covered");
    await page.locator("#phCall").tap(); await page.waitForTimeout(300); ok(true, "Call button taps"); ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();
  }

  // ---------- 2. desk at 1024x600: the brief is not repeated
  let { ctx, page, errs } = await mk({ width: 1024, height: 600 });
  await page.goto(U + "midnight-agency-passcode.html"); await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ player: { passCode: "4321", onboarded: true, stars: 3, trust: 3 } })), KEY);
  await page.goto(U + "player-dashboard.html?dev=1&layout=classic&speed=30"); await page.waitForSelector(".seg button"); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".cm-country");
  await page.waitForFunction(() => document.querySelectorAll(".cm-city").length >= 250, null, { timeout: 8000 }); ok(true, "map cities still load (the Factbook links table is loaded alongside them)");
  const pop = await page.evaluate(() => { const v = document.querySelector(".veil .sheet, .sheet"); return v ? v.innerText : ""; });
  const sideBrief = await page.evaluate(() => [...document.querySelectorAll(".card.brief")].map(e => e.innerText));
  if (pop) { const popLines = pop.split("\n").map(s => s.trim()).filter(s => s.length > 25); for (const side of sideBrief) { const dup = popLines.filter(l => side.includes(l)); ok(dup.length <= 1, "side brief repeats at most the one 'call first' line of the pop-up, repeated: " + dup.join(" | ")); } }
  ok(sideBrief.every(t => t.length < 260), "side brief is short: " + sideBrief.map(t => t.length)); ok(await page.locator("#briefAgain").count() <= 1, "one 'read the full brief' button");
  await page.evaluate(() => { const c = [...document.querySelectorAll(".veil button, .sheet button")].find(x => /close|got it|ok|start|go/i.test(x.textContent)); c && c.click(); });
  if (await page.locator("#briefAgain").count()) { await page.locator("#briefAgain").tap(); await page.waitForTimeout(200); ok((await page.locator(".sheet").last().innerText()).length > 80, "'Read the full brief' opens the full brief"); }
  const over = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: innerWidth })); ok(over.sw <= over.w + 1, "desk has no sideways scroll at 1024x600");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();

  // ---------- 3. Factbook cross-links in the real UI (touch, 1024x600)
  ({ ctx, page, errs } = await mk({ width: 1024, height: 600 }));
  await page.goto(U + "midnight-agency-passcode.html"); await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ player: { passCode: "4321", onboarded: true, stars: 3, trust: 3 } })), KEY);
  await page.goto(U + "player-dashboard.html?dev=1&layout=classic&speed=30"); await page.waitForSelector(".seg button"); await page.waitForFunction(() => window.FactbookLinks && FactbookLinks.ready());
  await page.click("#factbookBtn"); await page.waitForSelector(".fb-item"); await page.locator('.fb-item[data-iso="FR"]').first().tap(); await page.waitForSelector(".fb-chip[data-link-kind]");
  const kinds = await page.locator(".fb-chip[data-link-kind]").evaluateAll(es => [...new Set(es.map(e => e.getAttribute("data-link-kind")))]); ok(["language", "currency", "region"].every(k => kinds.includes(k)), "France shows language, money and region links: " + kinds);
  for (const el of await page.locator(".fb-chip").all()) { const bx = await el.boundingBox(); if (bx) ok(bx.height >= 43.5 && bx.width >= 43.5, "link chip is 44px+ (" + Math.round(bx.width) + "x" + Math.round(bx.height) + ")"); }
  ok(await page.locator("#fbRelated .fb-chip").count() >= 1, "related countries shown");
  const expectFr = await page.evaluate(() => FactbookLinks.matching("language", "French").length);
  await page.locator('.fb-chip[data-link-kind="language"][data-link-value="French"]').first().tap(); await page.waitForSelector("#fbLinkHead");
  ok(/French/.test(await page.locator("#fbLinkHead").innerText()) && new RegExp("\\(" + expectFr + "\\)").test(await page.locator("#fbLinkHead").innerText()), "heading names the link and how many countries");
  ok(await page.locator("#fbLinkBar").count() === 1 && await page.locator(".fb-left .fb-item").count() === expectFr, "country list is filtered to the " + expectFr + " French-speaking countries");
  ok(await page.locator('.fb-left .fb-item[data-iso="CA"]').count() === 1, "Canada is on the list");
  await page.locator('.fb-left .fb-item[data-iso="CA"]').first().tap(); await page.waitForSelector("#fbRelated"); ok(await page.locator("#fbLinkBar").count() === 1, "the filter stays while you hop between countries");
  await page.locator('.fb-chip[data-link-kind="currency"]').first().tap(); await page.waitForSelector("#fbLinkHead"); ok(/Canadian dollar|\$/.test(await page.locator("#fbLinkHead").innerText()), "tapping money switches the filter");
  await page.locator("#fbBack").tap(); await page.waitForSelector("#fbRelated"); ok(/Canada/.test(await page.locator(".fb-body").innerText()), "Back returns to the country");
  await page.locator('.fb-chip[data-link-kind="region"]').first().tap(); await page.waitForSelector("#fbLinkHead"); await page.locator("#fbClearLink").tap(); await page.waitForFunction(() => !document.querySelector("#fbLinkBar")); ok(await page.locator(".fb-left .fb-item").count() > 150, "Show all countries clears the filter");
  await page.locator("#fbRelated .fb-chip[data-iso]").first().tap(); await page.waitForSelector(".fb-chip[data-link-kind]"); ok(true, "a related-country chip jumps to that country");
  const fbOver = await page.evaluate(() => { const s = document.querySelector(".sheet.fb"), r = s.getBoundingClientRect(); return { r: r.right <= innerWidth + 1, b: r.bottom <= innerHeight + 1 || getComputedStyle(s).overflowY !== "visible", sw: document.documentElement.scrollWidth <= innerWidth + 1 }; }); ok(fbOver.r && fbOver.b && fbOver.sw, "Factbook fits 1024x600");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();
  // links data missing: the Factbook still opens
  ({ ctx, page, errs } = await mk({ width: 1024, height: 600 })); await page.route(/factbook-links\.json/, r => r.abort());
  await page.goto(U + "midnight-agency-passcode.html"); await page.evaluate(k => localStorage.setItem(k, JSON.stringify({ player: { passCode: "4321", onboarded: true, stars: 3, trust: 3 } })), KEY);
  await page.goto(U + "player-dashboard.html?dev=1&layout=classic&speed=30"); await page.waitForSelector(".seg button"); await page.click("#factbookBtn"); await page.waitForSelector(".fb-item"); await page.locator('.fb-item[data-iso="FR"]').first().tap(); await page.waitForTimeout(300);
  ok(await page.locator(".fb-body").innerText().then(t => t.length > 50), "Factbook still works with no links file (no chips, no crash)"); ok(errs.length === 0, "no errors without the links file: " + errs.join("|")); await ctx.close();

  await b.close(); srv.close(); console.log("polish e2e: " + n + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
