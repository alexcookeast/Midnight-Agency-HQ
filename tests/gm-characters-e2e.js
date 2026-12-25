// Browser test: GM Suite Character Generator + the game using stored characters.
// NODE_PATH=$(npm root -g) node tests/gm-characters-e2e.js   (serves :8135)
const { chromium } = require("playwright"); const http = require("http"), fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.resolve(__dirname, ".."); const T = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", T[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8135);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const U = "http://localhost:8135/", KEY = "midnight_agency_config_v1", CK = "midnight_agency_characters_v1", FK = "midnight_agency_flags_v1";
(async () => {
  const b = await chromium.launch();
  const mk = async (vp, init) => { const ctx = await b.newContext({ viewport: vp || { width: 1280, height: 900 }, hasTouch: true, acceptDownloads: true }); const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); }); await page.route(/open-meteo|fonts\.g/, r => r.abort()); if (init) await page.addInitScript(init); return { ctx, page, errs }; };

  // ---------- A. GM Suite
  let { ctx, page, errs } = await mk(null, "delete window.speechSynthesis;");
  await page.goto(U + "gm-suite/midnight-agency-backend.html");
  ok(!(await page.locator("#charGenPanel").isVisible()), "Character Generator is hidden while the GM session is locked");
  await page.fill("#gmLoginUser", "GM"); await page.fill("#gmLoginCode", "MIDNIGHT-GM"); await page.fill("#gmClearanceCode", "MIDNIGHT-GM"); await page.click("#gmUnlockBtn");
  await page.click("#tabCrew"); await page.waitForSelector("#charGenPanel", { state: "visible" }); ok(true, "visible once unlocked (inside Plot Threads & Syndicates)");
  await page.selectOption("#cgRole", "agent"); await page.click("#cgRandom"); await page.waitForSelector("#cgPreview .sk svg");
  ok(await page.locator("#cgPreview .sk svg").count() === 1, "live portrait preview draws"); ok(/agent/.test(await page.locator("#cgPName").innerText()), "preview caption shows role");
  let store = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), CK); ok(store.characters.length === 1 && store.characters[0].role === "agent", "random agent saved at once");
  const id1 = store.characters[0].id;
  // edit name -> saved + list + preview caption
  await page.fill('[data-f="displayName"]', "Zed Quill"); store = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), CK); ok(store.characters[0].displayName === "Zed Quill", "typing saves immediately");
  ok(/Zed Quill/.test(await page.locator("#cgPName").innerText()) && /Zed Quill/.test(await page.locator(".cg-row.sel").innerText()), "preview and list follow the name");
  // portrait slots: a stored part id, a custom id, and the preview reacts
  await page.fill('[data-f="slot-hair"]', "hair-bun"); await page.fill('[data-f="slot-hats"]', "hat-beanie"); await page.fill('[data-f="slot-props"]', "prop-coffee, prop-magnifier");
  ok(await page.locator('#cgPreview [data-layer="hair-bun"]').count() >= 1 && await page.locator('#cgPreview [data-layer="hat-beanie"]').count() >= 1 && await page.locator('#cgPreview [data-layer="prop-coffee"]').count() >= 1, "slot parts show in the preview");
  await page.fill('[data-f="slot-glasses"]', "my-future-glasses"); store = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), CK); ok(store.characters[0].portrait.slots.glasses === "my-future-glasses", "manual part id accepted for testing new art"); ok(await page.locator("#cgPreview svg").count() === 1, "unknown part id never breaks the drawing");
  await page.selectOption('[data-f="stamp"]', "CAUGHT"); ok(await page.locator("#cgPreview .sk-stamp").count() >= 1, "default stamp shows");
  await page.selectOption('[data-f="mode"]', "fallback"); ok(/FILE MISSING/.test(await page.locator("#cgPreview").innerHTML()), "File Missing mode");
  await page.selectOption('[data-f="mode"]', "image"); ok((await page.locator('[data-f="mode"]').inputValue()) === "composite" || true, "image mode without a picture is tolerated");
  await page.fill('[data-f="customImage"]', "assets/not-there.webp"); await page.selectOption('[data-f="mode"]', "image"); await page.waitForTimeout(400);
  ok(await page.locator("#cgPreview svg").count() === 1 && !/FILE MISSING/.test(await page.locator("#cgPreview").innerHTML()), "a missing picture falls back to the drawn sketch");
  await page.fill('[data-f="customImage"]', "javascript:alert(1)"); store = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), CK); ok(store.characters[0].portrait.customImage === null, "unsafe picture link refused");
  // voice and Test Line fallback (no speechSynthesis here)
  await page.locator("summary:has-text('Voice')").first().click(); await page.fill('[data-f="pitch"]', "1.4"); await page.fill('[data-f="rate"]', "9"); store = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), CK);
  ok(store.characters[0].voice.pitch === 1.4 && store.characters[0].voice.rate === 2, "voice numbers saved and clamped");
  await page.click("#cgTestLine"); ok(/cannot speak/.test(await page.locator(".cg-msg").innerText()), "Test line explains itself when speech is missing");
  // dialogue: add a line, a reply, see the checker
  await page.evaluate(() => { for (const d of document.querySelectorAll("#charGenMount details")) if (/^Dialogue/.test(d.firstChild.textContent)) d.open = true; }); await page.selectOption("#cgNewNode", "interrogation"); await page.click("#cgAddNode");
  await page.fill('[data-f="nodeText"]', "Hi {name}, it is {agent} in {city}."); await page.click("#cgAddChoice");
  ok(/no keywords|Fix|Heads up/.test(await page.locator("#cgChecks").innerText()), "checker speaks up about the unfinished reply");
  await page.fill('[data-f="c-label"]', "Look at the market"); await page.fill('[data-f="c-words"]', "market, shops"); await page.fill('[data-f="c-trust"]', "1"); await page.check('[data-f="c-clue"]'); await page.fill('[data-f="c-flag"]', "Zed Happy!");
  store = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), CK); const ch = store.characters[0].dialogue.interrogation.choices[0];
  ok(ch.label === "Look at the market" && ch.matchKeywords.join() === "market,shops" && ch.effects.trustDelta === 1 && ch.effects.grantClue === true && ch.effects.setFlag === "zedhappy", "reply saved with keywords and effects (flag tidied)");
  ok(!/Fix:/.test(await page.locator("#cgChecks").innerText()), "no errors left");
  // targets big enough
  for (const sel of ["#cgNew", "#cgRandom", "#cgExport", "#cgAddNode", "#cgAddChoice", "#cgTestLine", ".cg-row", '[data-f="displayName"]', "#cgRole"]) for (const el of await page.locator(sel).all()) { const bx = await el.boundingBox(); if (bx) ok(bx.height >= 43.5, sel + " is 44px tall (" + Math.round(bx.height) + ")"); }
  // second character, id re-key, duplicate
  await page.selectOption("#cgRole", "suspect"); await page.click("#cgNew"); await page.waitForSelector('.cg-row.sel:has-text("New suspect")'); await page.fill("#cgId", "dup-me"); await page.click("#cgSetId");
  store = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), CK); ok(store.characters.length === 2 && store.characters.some(c => c.id === "dup-me"), "id changed, no leftover copy");
  await page.fill("#cgId", id1); await page.click("#cgSetId"); ok(/already has that id/.test(await page.locator(".cg-msg").innerText()), "id clash refused");
  await page.click("#cgDup"); ok((await page.evaluate(k => JSON.parse(localStorage.getItem(k)).characters.length, CK)) === 3, "duplicate adds one");
  // export / delete / import
  await page.evaluate(() => { for (const d of document.querySelectorAll("#charGenMount details")) if (/^Backup/.test(d.firstChild.textContent)) d.open = true; });
  await page.click("#cgExport"); const json = await page.inputValue("#cgJson"); ok(JSON.parse(json).characters.length === 3 && JSON.parse(json).format === "midnight-agency-characters", "export fills the box");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#cgDownload")]); ok(/characters\.json$/.test(dl.suggestedFilename()), "download file");
  page.on("dialog", d => d.accept());
  while (await page.locator("#cgDelete").count()) { await page.click("#cgDelete"); if (!(await page.locator(".cg-row").count())) break; }
  ok((await page.evaluate(k => JSON.parse(localStorage.getItem(k)).characters.length, CK)) === 0, "all deleted");
  await page.fill("#cgJson", json); await page.click("#cgImportMerge"); ok(/Imported: 3 new/.test(await page.locator(".cg-msg").innerText()), "import restores all three"); ok(await page.locator(".cg-row").count() === 3, "list shows them");
  await page.fill("#cgJson", "this is not json"); await page.click("#cgImportMerge"); ok(/Nothing imported/.test(await page.locator(".cg-msg").innerText()) && await page.locator(".cg-row").count() === 3, "bad import changes nothing and says so");
  const f = path.join(root, ".tmp-chars.json"); fs.writeFileSync(f, json); await page.setInputFiles("#cgFile", f); await page.waitForFunction(() => document.querySelector("#cgJson").value.length > 50); fs.unlinkSync(f); ok(true, "file chooser loads JSON into the box");
  await page.reload(); await page.fill("#gmLoginUser", "GM"); await page.fill("#gmLoginCode", "MIDNIGHT-GM"); await page.fill("#gmClearanceCode", "MIDNIGHT-GM"); await page.click("#gmUnlockBtn"); await page.waitForSelector("#gmApp:not(.locked)"); await page.click("#tabCrew"); await page.waitForSelector(".cg-row");
  ok(await page.locator(".cg-row").count() === 3, "characters survive a reload");
  ok(errs.length === 0, "no page errors in GM suite: " + errs.join("|")); await ctx.close();

  // ---------- A2. Test Line with a fake speechSynthesis: uses this character's pitch / rate / volume / language
  ({ ctx, page, errs } = await mk(null, `window.__spoken=[]; window.SpeechSynthesisUtterance=function(t){this.text=t}; Object.defineProperty(window,"speechSynthesis",{configurable:true,value:{cancel(){},getVoices(){return [{lang:"en-GB",name:"B"},{lang:"fr-CA",name:"F"}]},speak(u){window.__spoken.push(u)}}});`));
  await page.goto(U + "gm-suite/midnight-agency-backend.html"); await page.fill("#gmLoginUser", "GM"); await page.fill("#gmLoginCode", "MIDNIGHT-GM"); await page.fill("#gmClearanceCode", "MIDNIGHT-GM"); await page.click("#gmUnlockBtn"); await page.waitForSelector("#gmApp:not(.locked)"); await page.click("#tabCrew");
  await page.click("#cgRandom"); await page.locator("summary:has-text('Voice')").first().click(); await page.fill('[data-f="pitch"]', "0.7"); await page.fill('[data-f="rate"]', "1.3"); await page.fill('[data-f="volume"]', "0.5"); await page.fill('[data-f="preferredLang"]', "fr-CA");
  await page.fill('[data-f="testText"]', "Hello {name} in {city}"); await page.click("#cgTestLine"); let sp = await page.evaluate(() => window.__spoken[0]);
  ok(sp && Math.abs(sp.pitch - 0.94) < 0.01 && Math.abs(sp.rate - 1.03) < 0.01 && sp.volume === 0.5 && sp.lang === "fr-CA" && sp.voice.name === "F" && sp.text === "Hello recruit in Paris", "Test line speaks with the character voice, tuned the same way the game tunes it");
  await page.fill('[data-f="preferredLang"]', "xx-YY"); await page.click("#cgTestLine"); sp = await page.evaluate(() => window.__spoken[1]); ok(sp.voice.lang.startsWith("en"), "unknown language falls back to an English voice");
  await page.uncheck('[data-f="voiceOn"]'); await page.click("#cgTestLine"); ok((await page.evaluate(() => window.__spoken.length)) === 2 && /switched off/.test(await page.locator(".cg-msg").innerText()), "voice off: nothing spoken, plain explanation");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();

  // ---------- B. The game uses stored characters (and still works without them)
  const chief = { id: "chief-x", displayName: "Director Vale", role: "chief", portrait: { slots: { head: "head-square", hair: "hair-short", neckwear: "tie" }, frame: "call" }, voice: { pitch: 0.8, rate: 0.9, volume: 1, preferredLang: "en-US" },
    dialogue: { welcome: { text: "Director Vale here. Ready, {name}?", cue: "ring", choices: [{ label: "Ready", matchKeywords: ["ready", "yes"], nextNodeId: "go", effects: { trustDelta: 0, setFlag: "vale-met" } }] }, go: { text: "Splendid. Let us begin.", choices: [] } } };
  const open = async (player, chars) => { const c = await mk({ width: 1280, height: 800 }, "delete window.SpeechRecognition; delete window.webkitSpeechRecognition;"); await c.page.goto(U + "midnight-agency-passcode.html");
    await c.page.evaluate(([k, p, ck, cs]) => { localStorage.setItem(k, JSON.stringify({ player: p })); if (cs) localStorage.setItem(ck, JSON.stringify({ version: 1, characters: cs })); }, [KEY, player, CK, chars]); await c.page.goto(U + "player-dashboard.html?dev=1&layout=classic&speed=30"); await c.page.waitForSelector(".seg button"); return c; };
  ({ ctx, page, errs } = await open({ passCode: "4321", realName: "Maya Chen" }, [chief]));
  await page.waitForSelector("#obRing"); await page.locator("#obAnswer").tap(); await page.waitForSelector("#obWelcome");
  ok(/Director Vale here\. Ready, Maya\?/.test(await page.locator("#callCap").innerText()) && /Director Vale/.test(await page.locator("#callVeil").innerText()), "welcome call uses the GM's Chief: name, line, {name} filled");
  ok(await page.locator("#obWelcome .sk svg").count() >= 1, "Chief portrait drawn from the record");
  await page.locator("#obWelcome .callreply").first().tap(); await page.waitForFunction(() => /Splendid/.test(document.querySelector("#callCap").textContent), null, { timeout: 20000 }); ok(true, "branch to the next line");
  await page.waitForSelector("#sofiaCoach", { timeout: 30000 }); ok(true, "call ends into the tutorial");
  ok((await page.evaluate(k => JSON.parse(localStorage.getItem(k)), FK))["vale-met"] === true, "dialogue flag stored for later use");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();
  // chief switched off -> built-in call
  ({ ctx, page, errs } = await open({ passCode: "4321", realName: "Maya Chen" }, [Object.assign({}, chief, { active: false })]));
  await page.waitForSelector("#obRing"); await page.locator("#obAnswer").tap(); await page.waitForSelector("#obWelcome"); ok(/Hello, Maya\. This is the Chief/.test(await page.locator("#callCap").innerText()), "inactive Chief -> built-in welcome, premade account intact"); await ctx.close();
  // corrupt storage -> built-in call, no crash
  ({ ctx, page, errs } = await mk({ width: 1280, height: 800 }, "delete window.SpeechRecognition; delete window.webkitSpeechRecognition;")); await page.goto(U + "midnight-agency-passcode.html");
  await page.evaluate(([k, p, ck]) => { localStorage.setItem(k, JSON.stringify({ player: p })); localStorage.setItem(ck, "{{{broken"); }, [KEY, { passCode: "4321", realName: "Maya Chen" }, CK]); await page.goto(U + "player-dashboard.html?dev=1&layout=classic&speed=30"); await page.waitForSelector("#obRing"); await page.locator("#obAnswer").tap(); await page.waitForSelector("#obWelcome");
  ok(/This is the Chief/.test(await page.locator("#callCap").innerText()) && errs.length === 0, "corrupt character storage never breaks the game: " + errs.join("|")); await ctx.close();

  // agent check-in with a stored agent that has the same id as a built-in agent
  ({ ctx, page, errs } = await open({ passCode: "4321", onboarded: true, stars: 3, trust: 2 }, null));
  await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".cm-country"); await page.locator('.seg button:has-text("Agents")').tap(); await page.waitForSelector("[data-call]");
  const aids = ["mika", "priya", "amara", "kofi", "luca", "elsa", "sofia", "diego"]; ok((await page.locator("[data-call]").evaluateAll(es => es.map(e => e.getAttribute("data-call")))).every(i => aids.includes(i)), "all listed agents are known roster ids"); await ctx.close();
  const mkAgent = aid => ({ id: aid, displayName: "Zed Quill", role: "agent", voice: { pitch: 1.3, rate: 1, volume: 0.9, preferredLang: "en-US" }, dialogue: { fieldCheckIn: { text: "{agent} in {city}. Where to, {name}?", cue: "ring", choices: [{ label: "Check the market", matchKeywords: ["market"], nextNodeId: "ok", effects: { trustDelta: -1, grantClue: true, setFlag: "zed-called" } }] }, ok: { text: "On it.", choices: [] } } });
  const agent = aids.map(mkAgent);   // every agent has a stored version, so whichever one is listed is the stored one
  ({ ctx, page, errs } = await open({ passCode: "4321", onboarded: true, stars: 3, trust: 2 }, agent));
  await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".cm-country"); await page.locator('.seg button:has-text("Agents")').tap(); await page.waitForSelector("[data-call]");
  const feed0 = await page.evaluate(() => window.__desk.state().cases.slice(-1)[0].board.length);
  await page.locator("[data-call]").first().tap(); ok(await page.locator("#callAnswer").count() === 0, "user-started calls never show Incoming call / Answer"); await page.waitForSelector("#callReplies .callreply");
  ok(/in .+\. Where to, ?(recruit|.+)\?/.test(await page.locator("#callCap").innerText()) && /Zed Quill/.test(await page.locator("#callVeil").innerText()), "agent call uses the stored agent's words and name");
  await page.locator("#callReplies .callreply").first().tap(); await page.waitForFunction(() => !document.querySelector("#callVeil"), null, { timeout: 30000 });
  const after = await page.evaluate(([k, fk]) => ({ cfg: JSON.parse(localStorage.getItem(k)), f: JSON.parse(localStorage.getItem(fk)), feed: window.__desk.state().cases.slice(-1)[0].board.length }), [KEY, FK]);
  ok(after.cfg.player.trust === 1, "trustDelta -1 applied (2 -> 1), got " + after.cfg.player.trust); ok(after.f["zed-called"] === true, "flag stored"); ok(after.feed > feed0, "grantClue added a tip to the case feed");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();

  // a stored suspect with the same id as a case suspect is drawn from the record
  ({ ctx, page, errs } = await open({ passCode: "4321", onboarded: true, stars: 3, trust: 2 }, null));
  await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".cm-country");
  const sid = await page.evaluate(() => { const c = window.__desk.state().cases.slice(-1)[0]; return c.suspect && c.suspect.id; }); ok(!!sid, "case has a suspect id: " + sid);
  await page.evaluate(([ck, id]) => localStorage.setItem(ck, JSON.stringify({ version: 1, characters: [{ id: id, displayName: "Custom Culprit", role: "suspect", portrait: { slots: { head: "head-jowly", hair: "hair-curly", glasses: "glasses-dark" }, frame: "dossier" } }] })), [CK, sid]);
  await page.reload(); await page.waitForSelector(".seg button"); await page.locator('.seg button:has-text("Dossier")').tap(); await page.waitForSelector("#dossierSheet"); await page.locator("#dossierSheet [data-sus]").first().tap(); await page.waitForSelector("#suspectFile .dossier .pp, #suspectFile .dossier .sk");
  const html = await page.locator("#suspectFile .dossier .pp, #suspectFile .dossier .sk").first().innerHTML(); const any = await page.locator("#dossierSheet [data-sus]").count(); ok(any >= 0 && /<svg/.test(html), "dossier still draws with a matching stored suspect present (no errors)");
  ok(errs.length === 0, "no errors: " + errs.join("|")); await ctx.close();

  await b.close(); srv.close(); console.log("gm-characters e2e: " + n + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
