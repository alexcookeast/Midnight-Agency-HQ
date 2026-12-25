// Browser test for Wave 52: Script Editor variables, glossary and publishing (GitHub is faked here).
// NODE_PATH=$(npm root -g) node tests/wave52-e2e.js   (port 8152)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."), types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css" };
let published = fs.readFileSync(path.join(root, "js/dialogue-published.js"), "utf8"), n = 0; const ok = (c, m) => { assert(c, m); n++; };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]);
  if (u === "/js/dialogue-published.js") { r.setHeader("content-type", "text/javascript"); return r.end(published); }
  fs.readFile(path.join(root, u), (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", types[path.extname(u)] || "application/octet-stream"); r.end(d); }); }).listen(8152);
(async () => {
  const b = await chromium.launch(), errs = [];
  const fresh = async () => { const ctx = await b.newContext({ serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message)); await p.route(/open-meteo|fonts\./, r => r.abort()); return p; };
  const p = await fresh(); let sent = null;
  await p.route("https://api.github.com/**", async route => {
    const req = route.request(), head = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,PUT" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: head });
    if (req.headers().authorization !== "Bearer good") return route.fulfill({ status: 401, headers: head, body: "{}" });
    if (req.method() === "GET") return route.fulfill({ headers: head, json: { sha: "abc", content: Buffer.from(published).toString("base64") } });
    sent = req.postDataJSON(); published = Buffer.from(sent.content, "base64").toString("utf8"); return route.fulfill({ headers: head, json: {} });
  });
  await p.goto("http://localhost:8152/gm-suite/midnight-agency-backend.html"); await p.waitForSelector("#scriptEditMount .se-row", { state: "attached" });
  await p.evaluate(() => { document.getElementById("scriptPanel").classList.remove("gm-secret"); document.querySelectorAll("#scriptEditMount details").forEach(d => d.open = true); });
  ok(await p.locator("#scriptGlossary tr[data-var=city]").count() === 1 && await p.locator("#scriptGlossary tr[data-var=partner]").count() === 1, "glossary lists the variables");
  const row = k => p.locator(`#scriptEditMount [data-row="${k}"]`), box = k => p.locator(`#scriptEditMount [data-key="${k}"]`);
  await box("sofiaWrongCity").fill("Hmm, {town} is quiet."); ok(/cannot use \{town\}/.test(await row("sofiaWrongCity").locator(".se-warn").innerText()), "unknown variable warns");
  await p.fill("#publishKey", "good"); await p.click("#publishBtn"); ok(/Fix the red notes/.test(await p.locator("#publishMsg").innerText()) && !sent, "a bad variable blocks publishing");
  await box("sofiaWrongCity").fill("{recruit}, nobody in {city} saw them."); ok(/Looks like: Maya, nobody in Oslo saw them\./.test(await row("sofiaWrongCity").locator(".se-preview").innerText()), "preview fills the variables");
  await box("btnTravel").fill("Off we go"); await box("BANTER.nudge").fill("Think, {partner}! {city} is waiting."); await box("london").fill("Ducks live in London.");
  // [if] statements in the editor: preview both ways, block what would break
  await box("sofiaArrive").fill("[if firstVisit] Wow! {city}! [else] {city} again. [end] {chat}");
  ok(/When yes: Wow! Oslo!.*When no: Oslo again\./.test(await row("sofiaArrive").locator(".se-preview").innerText()), "preview shows both branches");
  await box("sofiaPick").fill("Where to?"); ok(/needs \{clue\}/.test(await row("sofiaPick").locator(".se-warn").innerText()), "the clue cannot be removed");
  await row("sofiaPick").locator("button", { hasText: "Restore original" }).click();
  ok(await row("sofiaArrive").locator(".se-if").count() === 1 && await p.locator("#scriptConditions tr[data-cond=firstVisit]").count() === 1, "if button and conditions table");
  for (const k of ["sofiaReportTrail", "sofiaFinaleStart", "clueMoneyA", "sofiaCheckin", "sofiaDecoyIntro"]) ok(await box(k).count() === 1, k + " is editable");
  await row("sofiaWhatNext").locator(".se-var[data-var=partner]").click(); ok(/\{partner\}/.test(await box("sofiaWhatNext").inputValue()), "a variable button inserts it");
  await p.fill("#publishKey", "wrong"); await p.click("#publishBtn"); await p.waitForFunction(() => /not accepted/.test(document.getElementById("publishMsg").textContent)); ok(true, "a bad key is explained");
  await p.fill("#publishKey", "good"); await p.click("#publishBtn"); await p.waitForFunction(() => /^Published/.test(document.getElementById("publishMsg").textContent));
  ok(sent.branch === "main" && sent.sha === "abc" && /window\.MA_PUBLISHED = \{.*Off we go.*\};/.test(published), "published to main");
  ok(!(await p.evaluate(() => JSON.stringify(localStorage) + JSON.stringify(sessionStorage))).includes("good"), "the key is not stored");
  const g = await fresh(); await g.addInitScript(() => sessionStorage.setItem("midnight_agency_gate_v1", "dev"));
  await g.goto("http://localhost:8152/player-dashboard.html?dev=1"); await g.waitForFunction(() => window.Dialogue && window.CityTrivia);
  const got = await g.evaluate(() => [Dialogue.line("btnTravel"), Dialogue.line("sofiaWrongCity", { city: "Oslo" }), Dialogue.banter("oslo", "Oslo", "s", 1, 0).text.length > 0, CityTrivia.get("c-gb-london")[0], Dialogue.line("sofiaWhatNext")]);
  ok(got[0] === "Off we go" && /nobody in Oslo saw them/.test(got[1]) && got[2] && got[3] === "Ducks live in London." && /Sofia/.test(got[4]), "a new player gets the published wording: " + got.join(" | "));
  ok(errs.length === 0, "no page errors: " + errs.join(" | ")); await b.close(); srv.close(); console.log("wave52 e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
