// Browser test for Wave 19 slice B: GM gate, lock, accounts, companion server.   NODE_PATH=$(npm root -g) node tests/wave19b-e2e.js   (ports 8148, 8149)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const os = require("os"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8148);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  const open = async (url, vp) => { const ctx = await b.newContext({ viewport: vp, serviceWorkers: "block" }), page = await ctx.newPage(); page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); page.on("dialog", d => { page.__dialog = d.message(); d.dismiss(); }); await page.goto(url); await page.waitForFunction(() => window.GMGate && GMGate.mode() !== "checking" && document.getElementById("gmMode").textContent !== "Checking..."); return { ctx, page }; };
  const login = async (page, u, p, k) => { await page.fill("#gmLoginUser", u); await page.fill("#gmLoginCode", p); await page.fill("#gmClearanceCode", k); await page.click("#gmUnlockBtn"); };
  const noScroll = async (page, tag) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), tag + "no horizontal scroll");
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px local: ";
    const { ctx, page } = await open("http://localhost:8148/gm-suite/midnight-agency-backend.html", vp);
    ok(/Local Offline Mode \(Unverified\)/.test(await page.locator("#gmMode").innerText()), tag + "static page is labelled Local Offline Mode (Unverified)");
    ok(!/MIDNIGHT-GM/.test(await page.locator(".gate-banner").innerText()), tag + "the clearance key is not in the banner");
    ok(await page.locator(".gm-secret").first().isHidden(), tag + "locked: the tools are hidden");
    await noScroll(page, tag);
    // wrong logins -> cooldown after 3
    for (let i = 0; i < 3; i++) { await login(page, "GM", "wrong" + i, "nope"); await page.waitForTimeout(250); }
    ok(await page.locator("#gmUnlockBtn").isDisabled() && /Wait/.test(await page.locator("#gmUnlockBtn").innerText()), tag + "three misses start a visible cooldown");
    ok(/Try again in/.test(await page.locator("#gmStatus").innerText()) && !/wrong|passCode was|clearance key was/i.test(await page.locator("#gmStatus").innerText().then(t => t.replace(/Wait.*/, ""))), tag + "the message never says which field was wrong");
    ok(await page.evaluate(() => document.getElementById("gmLoginCode").value === "" && document.getElementById("gmClearanceCode").value === ""), tag + "secret boxes are emptied after every try");
    // clear the cooldown (as time passing would) and log in with the starting credentials
    await page.evaluate(() => { const k = "ma_gm_auth_v1", o = JSON.parse(localStorage.getItem(k)); o.until = 0; o.fails = 0; localStorage.setItem(k, JSON.stringify(o)); });
    await page.evaluate(() => { document.getElementById("gmUnlockBtn").disabled = false; });
    await login(page, "GM", "MIDNIGHT-GM", "MIDNIGHT-GM"); await page.waitForSelector("#gmApp:not(.locked)");
    ok(/Unlocked/.test(await page.locator("#gmSessionState").innerText()) && await page.locator("#gmDefaultsWarn").isVisible(), tag + "unlocks, and warns that the starting credentials are still in use");
    const stored = await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)));
    ok(!/MIDNIGHT-GM/.test(stored.replace(/"ma_gm_auth_v1"[^}]*}/, "")) , tag + "no plain-text passCode or key is left in saved config");
    ok(await page.evaluate(() => ["gmPassCode", "gmKeyCode", "gmCurPass", "gmCurKey"].every(id => document.getElementById(id).value === "")), tag + "credential boxes never show saved secrets");
    // change credentials: needs the current ones
    await page.fill("#gmCurPass", "MIDNIGHT-GM"); await page.fill("#gmCurKey", "MIDNIGHT-GM"); await page.fill("#gmPassCode", "short"); await page.fill("#gmKeyCode", "k"); await page.click("#saveGmCredsBtn");
    ok(/6\+ characters/.test(await page.locator("#gmStatus").innerText()), tag + "weak new credentials are refused");
    await page.fill("#gmCurPass", "MIDNIGHT-GM"); await page.fill("#gmCurKey", "MIDNIGHT-GM"); await page.fill("#gmPassCode", "my-new-pass"); await page.fill("#gmKeyCode", "KEY-77"); await page.click("#saveGmCredsBtn");
    await page.waitForFunction(() => /Saved GM credentials/.test(document.getElementById("gmStatus").innerText));
    ok(await page.evaluate(() => !/my-new-pass|KEY-77/.test(JSON.stringify(Object.assign({}, localStorage)))) && await page.locator("#gmDefaultsWarn").isHidden(), tag + "new secrets are stored hashed, and the warning goes");
    // accounts panel: random + tailored
    await page.click("#acctAddRandom"); await page.waitForSelector('[data-acct^="test-"]');
    await page.fill("#acctName", "Niece Mia"); await page.selectOption("#acctRank", "Rookie"); await page.click("#acctAddTailored"); await page.waitForSelector('[data-acct="niece-mia"]');
    ok(await page.locator(".acct-row").count() === 2 && /tailored · Rookie · 2★/.test(await page.locator('[data-acct="niece-mia"]').innerText()), tag + "random and tailored accounts are listed");
    await page.click('[data-acct="niece-mia"] [data-act=code]'); ok(/Sync code: [A-Z0-9]{6}/.test(await page.locator('[data-acct="niece-mia"]').innerText()), tag + "a tailored account shows a sync code on request");
    await page.click('[data-acct="niece-mia"] [data-act=use]'); ok(await page.evaluate(() => MidnightAgencyConfig.read().player.accountId === "niece-mia" && MidnightAgencyConfig.read().player.stars === 2), tag + "Use on this device switches the player account");
    await noScroll(page, tag + "unlocked: ");
    // Script Editor edits are autosaved: they survive Lock
    await page.evaluate(() => document.querySelectorAll("#scriptEditMount details").forEach(d => d.open = true)); await page.fill("#scriptEditMount [data-key=chiefWelcomeLater]", "Call me when you are ready, recruit.");
    // lock with an unsaved edit: asks first
    await page.fill("#playerRealName", "Unsaved Name"); await page.click("#lockGmBtn");
    ok(/unsaved changes in: player rules/i.test(page.__dialog || "") && await page.locator("#gmApp:not(.locked)").count() === 1, tag + "Lock asks before dropping unsaved edits (and stays unlocked when you cancel)");
    page.removeAllListeners("dialog"); page.on("dialog", d => d.accept());
    await page.fill("#gmCurPass", "typed"); await page.fill("#gmPassCode", "typed too"); await page.click("#lockGmBtn"); await page.waitForSelector("#gmApp.locked");
    ok(await page.evaluate(() => ["gmLoginCode", "gmClearanceCode", "gmCurPass", "gmCurKey", "gmPassCode", "gmKeyCode", "playerPassCode", "acctName"].every(id => document.getElementById(id).value === "") && document.getElementById("playerRealName").value !== "Unsaved Name" && document.getElementById("acctList").children.length === 0), tag + "Lock clears every secret, resets edits and empties the account list");
    ok(await page.evaluate(() => JSON.parse(localStorage.getItem("midnight_agency_dialogue_v1")).scripts.chiefWelcomeLater.startsWith("Call me when")), tag + "Script Editor work is already saved, so Lock loses nothing");
    ok(/Locked/.test(await page.locator("#gmSessionState").innerText()), tag + "locked again");
    await login(page, "GM", "MIDNIGHT-GM", "MIDNIGHT-GM"); await page.waitForFunction(() => /failed/.test(document.getElementById("gmStatus").innerText)); ok(await page.locator("#gmApp.locked").count() === 1, tag + "old credentials no longer work");
    await page.waitForFunction(() => !document.getElementById("gmUnlockBtn").disabled); await login(page, "GM", "my-new-pass", "KEY-77"); await page.waitForSelector("#gmApp:not(.locked)"); ok(true, tag + "new credentials work");
    await ctx.close();
  }
  // ---- with the companion server
  const { createServer } = await import("../gm-suite/server.mjs"); const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ma-gm-e2e-"));
  const cs = createServer({ dataDir: dir, credentials: { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" } }); await new Promise(r => cs.server.listen(8149, "127.0.0.1", r));
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px server: ";
    const { ctx, page } = await open("http://127.0.0.1:8149/gm-suite/midnight-agency-backend.html", vp);
    ok(/Companion server \(verified session\)/.test(await page.locator("#gmMode").innerText()), tag + "labelled as a verified companion session");
    await login(page, "GM", "MIDNIGHT-GM", "MIDNIGHT-GM"); await page.waitForTimeout(400); ok(await page.locator("#gmApp.locked").count() === 1, tag + "the browser's old default credentials do not work on the server");
    await login(page, "GM", "server-secret", "SRV-KEY"); await page.waitForSelector("#gmApp:not(.locked)");
    ok((await ctx.cookies()).some(c => c.name === "ma_gm" && c.httpOnly && c.sameSite === "Strict"), tag + "session is an HttpOnly, SameSite=Strict cookie");
    ok(!await page.evaluate(() => /server-secret|SRV-KEY/.test(JSON.stringify(Object.assign({}, localStorage)) + document.documentElement.innerHTML)), tag + "the secrets are nowhere in the page or storage");
    await page.click("#acctAddRandom"); await page.waitForSelector('[data-acct^="test-"]'); await page.fill("#acctName", "Mia " + vp.width); await page.click("#acctAddTailored"); await page.waitForSelector('[data-acct="mia-' + vp.width + '"]');
    const onServer = JSON.parse(fs.readFileSync(path.join(dir, "accounts.json"), "utf8")); ok(onServer.some(a => a.id === "mia-" + vp.width && a.class === "tailored") && onServer.some(a => a.class === "random"), tag + "accounts live on the server, not just in the browser");
    await noScroll(page, tag);
    await page.click("#lockGmBtn"); await page.waitForSelector("#gmApp.locked");
    const after = await page.evaluate(() => fetch("/api/accounts", { credentials: "same-origin" }).then(r => r.status)); ok(after === 401, tag + "Lock ends the server session");
    await ctx.close();
  }
  // the game never needs the server: no /api calls, no login wall
  { const ctx = await b.newContext({ viewport: { width: 1024, height: 600 }, serviceWorkers: "block" }), page = await ctx.newPage(), api = []; page.on("request", r => { if (/\/api\//.test(r.url())) api.push(r.url()); }); page.on("pageerror", e => errs.push(e.message));
    await page.goto("http://localhost:8148/player-dashboard.html?wip=all&dev=1"); await page.waitForSelector(".cm-country");
    ok(api.length === 0 && await page.locator("input[type=password]").count() === 0, "the player desk makes no server calls and shows no login");
    await page.evaluate(() => (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })())); await page.click("#settingsBtn"); await page.waitForSelector("#storyText");
    const bundle = { version: 1, plots: [{ id: "tablet-plot", targetAccountId: null, when: { event: "caseStart" }, payload: { speaker: "chief", text: "A story for the tablet." } }], syndicates: [], account: { id: "niece-mia", class: "tailored", name: "Niece Mia" } };
    await page.fill("#storyText", "garbage"); await page.click("#storyAdd"); ok(/not a story file/i.test(await page.locator("#storyMsg").innerText()), "Settings: a bad file is explained kindly");
    await page.fill("#storyText", JSON.stringify(bundle)); await page.click("#storyAdd"); ok(/Added 1 story part/.test(await page.locator("#storyMsg").innerText()), "Settings: a story file is added");
    ok(await page.evaluate(() => PlotEngine.load().plots.some(p => p.id === "tablet-plot") && MidnightAgencyConfig.read().player.accountId === "niece-mia"), "the plot is stored and the account is set");
    ok(await page.locator("#storyText").boundingBox().then(b => b.width > 100) && await page.locator("#storyAdd").boundingBox().then(b => b.height >= 44), "the story controls are usable on a tablet");
    ok(api.length === 0, "still no server calls"); await ctx.close(); }
  cs.server.close(); fs.rmSync(dir, { recursive: true, force: true });
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave19b e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
