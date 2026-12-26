// Browser: add a player in the Script Editor, sign in with the code, hear the name.
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
let n = 0; const ok = (v, m) => { assert(v, m); n++; };
const root = path.join(__dirname, "..");
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split("?")[0]); fs.readFile(path.join(root, u), (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[path.extname(u)] || "application/octet-stream"); r.end(d); }); }).listen(8154);
(async () => {
  const b = await chromium.launch(), c = await b.newContext({ serviceWorkers: "block" }), p = await c.newPage(), errs = [];
  p.on("pageerror", e => errs.push(e.message)); await p.route(/fonts\.|meteo/, r => r.abort());
  await p.goto("http://localhost:8154/gm-suite/midnight-agency-backend.html"); await p.waitForSelector("#scriptEditMount .se-row", { state: "attached" });
  await p.evaluate(() => { document.getElementById("scriptPanel").classList.remove("gm-secret"); document.getElementById("scriptPlayers").open = true; });
  const row = p.locator('.se-player[data-code="new"]');
  await row.locator('[data-player="code"]').fill("4321"); await row.locator('[data-player="name"]').fill("Maya");
  await row.locator('[data-player="values"]').fill("petName = Biscuit"); await row.locator('[data-act="save-player"]').click();
  ok(await p.locator('.se-player[data-code="4321"]').count() === 1, "player saved");
  ok(await p.locator('#scriptGlossary tr[data-var="petName"]').count() === 1 && await p.locator('#scriptConditions tr[data-cond="hasPetName"]').count() === 1, "value is in the glossary");
  // editing a line keeps the player
  await p.evaluate(() => document.querySelectorAll("#scriptEditMount details").forEach(d => d.open = true));
  await p.locator('[data-key="sofiaWhatNext"]').fill("[if hasName] What next, {playerName}? [else] What next? [end]");
  ok(await p.evaluate(() => MAPlayers.find("4321").name === "Maya"), "editing lines keeps players");
  // the code opens the game on a device that already has a different passcode
  await p.evaluate(() => MidnightAgencyConfig.writePlayer({ passCode: "1111" }));
  await p.goto("http://localhost:8154/midnight-agency-passcode.html");
  for (const d of "4321") await p.click(`#lkeys button:text-is("${d}")`);
  await p.click("#submitCodeBtn"); await p.waitForURL(/player-dashboard/); await p.waitForFunction(() => window.Dialogue && window.MAPlayers);
  const said = await p.evaluate(() => Dialogue.line("sofiaWhatNext")); ok(said === "What next, Maya?", "the game uses the name: " + said + " " + await p.evaluate(() => JSON.stringify([MidnightAgencyConfig.read().player, localStorage.getItem("midnight_agency_dialogue_v1")])));
  ok(await p.evaluate(() => MidnightAgencyConfig.read().player.passCode) === "1111", "the device passcode is unchanged");
  ok(!errs.length, errs.join("|"));
  console.log("wave54 e2e OK - " + n + " checks"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
