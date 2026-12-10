// Browser test: passcode screen + first-time Chief call + tutorial + first mission brief.
// NODE_PATH=$(npm root -g) node tests/onboarding-e2e.js   (serves :8127)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const T = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8127);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const U = "http://localhost:8127/", KEY = "midnight_agency_config_v1";
(async () => {
  const b = await chromium.launch();
  async function fresh(player) {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true }); const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", e => errs.push(e.message)); await page.route(/open-meteo|fonts\.g/, r => r.abort());
    await page.goto(U + "midnight-agency-passcode.html"); await page.evaluate(([k, p]) => { if (p) localStorage.setItem(k, JSON.stringify({ player: p })); }, [KEY, player]);
    await page.goto(U + "midnight-agency-passcode.html"); return { page, errs, ctx };
  }
  const code = async (page, d) => { for (const k of d) await page.locator(".key", { hasText: new RegExp("^" + k + "$") }).first().tap(); await page.locator("#submitCodeBtn").tap(); };

  // ---- passcode screen: only the passcode prompt, nothing about identity or rank
  let { page, errs, ctx } = await fresh(null);
  const txt = await page.locator("body").innerText();
  ok(/Enter your 4-digit passcode to proceed\./.test(txt), "passcode prompt text");
  ok(!/AGENT IDENTITY|Rookie|Recruit|codename|Unassigned/i.test(txt), "no identity, rank or codename on the passcode screen: " + txt.replace(/\n+/g, " | ").slice(0, 160));
  ok(await page.locator("#detourScreen").count() === 0, "detour screen gone");
  await code(page, "1234"); await page.waitForURL(/player-dashboard/); ok(true, "enters the dashboard directly");
  let cfg = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
  ok(cfg.player.passCode === "1234" && !cfg.player.userName, "first entry saves the passcode and assigns no codename");
  // ---- general (non-premade) welcome
  await page.waitForSelector("#obRing"); ok(/The Chief/.test(await page.locator("#obRing").innerText()), "Chief is calling");
  const ring = await page.locator("#obAnswer").boundingBox(); ok(ring.height >= 44 && ring.width >= 44, "Answer is 44px+");
  await page.locator("#obAnswer").tap(); await page.waitForSelector("#obWelcome");
  let w = await page.locator("#obWelcome").innerText();
  ok(/Welcome, recruit/.test(w) && /prove yourself as a recruit/.test(w), "general welcome, not personalised");
  await page.locator("#obWelcome [data-reply=yes]").tap();
  await page.waitForSelector("#obTutorial"); const hand = await page.locator("#obTutorial").innerText(); ok(/Sofia Reyes/.test(hand) && /Start training/.test(hand), "Sofia takes over for hands-on training after the Chief");
  await page.locator("#obNext").tap(); await page.waitForSelector(".ds-card.ds-scene"); await page.waitForSelector("#sofiaCoach"); ok(/step 1 of/i.test(await page.locator("#sofiaCoach").innerText()) && /Sofia Reyes/.test(await page.locator("#coachText").innerText()), "Sofia's coach card starts at step 1 beside the briefing");
  let br = await page.locator(".ds-card").innerText(); ok(/Where:/.test(br) && /What:/.test(br), "beat 1 names where and what");
  await page.locator("#dsNext").tap(); await page.waitForSelector(".ds-card.ds-object"); br = await page.locator(".ds-card").innerText(); ok(/First lead:/.test(br), "beat 2 shows the stolen object and the first lead");
  await page.locator("#dsNext").tap(); await page.waitForSelector(".ds-card.ds-gang"); await page.locator("#dsNext").tap(); await page.waitForSelector(".ds-card.ds-dispatch");
  br = await page.locator(".ds-card").innerText(); ok(/Contact first/.test(br) && await page.locator("#dsDispatch").count() === 1, "beat 4 says who to contact first and offers the dispatch");
  await page.locator("#dsClose, #briefGo").first().tap(); ok(await page.locator(".ds-card").count() === 0, "brief closes");
  ok(await page.locator(".card.brief").count() === 1, "brief also stays on the board");
  cfg = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY); ok(cfg.player.onboarded === true, "onboarded flag saved");
  await page.reload(); await page.waitForTimeout(900); ok(await page.locator("#obRing").count() === 0, "no second welcome");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();

  // ---- premade: greeted by real name
  ({ page, errs, ctx } = await fresh({ passCode: "4321", realName: "Maya Chen" }));
  await code(page, "4321"); await page.waitForURL(/player-dashboard/); await page.waitForSelector("#obRing"); await page.locator("#obAnswer").tap();
  w = await page.locator("#obWelcome").innerText(); ok(/Hello, Maya\./.test(w) && /prove yourself as a recruit/.test(w), "premade account greeted by real name: " + w.slice(0, 60));
  ok(!/Chen/.test(w), "first name only");
  await page.locator("button:has-text('Not yet')").tap(); cfg = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY); ok(!cfg.player.onboarded, "Not yet leaves the welcome for next time");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();

  // ---- wrong passcode
  ({ page, errs, ctx } = await fresh({ passCode: "4321" })); await code(page, "9999"); ok(/did not match/.test(await page.locator("#lMsg").innerText()) && /passcode/.test(page.url()), "wrong code stays put"); await ctx.close();

  // ---- codename only after promotion, random choices
  ({ page, errs, ctx } = await fresh({ passCode: "1111", onboarded: true, stars: 5, solved: 3 }));
  await code(page, "1111"); await page.waitForURL(/player-dashboard/); await page.waitForSelector("#codenameSheet", { timeout: 6000 });
  ok(await page.locator("#codenameSheet .focusbtn").count() === 3, "three random codenames offered");
  await page.locator("#codenameSheet .focusbtn").first().tap(); cfg = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY); ok(cfg.player.userName.length > 2, "chosen codename saved: " + cfg.player.userName);
  await ctx.close();
  ({ page, errs, ctx } = await fresh({ passCode: "1111", onboarded: true, stars: 0 })); await code(page, "1111"); await page.waitForURL(/player-dashboard/); await page.waitForTimeout(2500);
  ok(await page.locator("#codenameSheet").count() === 0, "no codename offer at Recruit"); await ctx.close();
  console.log("onboarding e2e: " + n + " checks OK"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
