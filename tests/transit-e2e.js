// Browser test for diegetic dispatch + route plotting (NODE_PATH=$(npm root -g) node tests/transit-e2e.js). Serves the repo on :8131.
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8131);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const EMOJI = /[\u{1F300}-\u{1FAFF}✈⛴\u{1F680}-\u{1F6FF}️]/u;
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await ctx.newPage(); const errs = [];
  page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.route(/open-meteo/, r => r.abort()); await page.addInitScript(() => { try { localStorage.setItem("ma_desk_sound", "off"); } catch (e) {} });
  const U = "http://localhost:8131/";
  await page.goto(U + "player-dashboard.html?dev=1&layout=classic&speed=30&crew=all"); await page.waitForSelector(".cm-country"); await page.addStyleTag({ content: ".cm-alert { pointer-events: none !important; }" });   // alert pins must not steal taps from the route nodes under test
  await page.evaluate(() => (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })())); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForTimeout(200);
  await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; });
  // a lit node whose centre is really tappable (not under the route bar or HUD)
  const litNode = async () => { const r = await page.evaluate(() => { for (const el of document.querySelectorAll(".cm-plotnode.cm-pn-opt .cm-pdot")) { const b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; if (x < 0 || x > innerWidth || y < 0 || y > innerHeight) continue; let t = document.elementFromPoint(x, y); while (t && !(t.getAttribute && t.getAttribute("data-plot"))) t = t.parentNode; if (t) return { x, y, id: t.getAttribute("data-plot") }; } return null; }); return r; };
  let mapPane = null; const inMap = bx => { if (!mapPane) return true; return bx.x >= mapPane.x && bx.x + bx.width <= mapPane.x + mapPane.width && bx.y >= mapPane.y && bx.y + bx.height <= mapPane.y + mapPane.height; };
  const onScreen = async sel => { mapPane = await page.locator("#map").boundingBox(); return onScreen0(sel); };
  const hitOk = (el, bx) => el.evaluate((n, p) => { const t = document.elementFromPoint(p[0], p[1]), g = n.closest(".cm-plotnode, .cm-agent") || n; return !!t && g.contains(t); }, [bx.x + bx.width / 2, bx.y + bx.height / 2]);
  const onScreen0 = async sel => { for (const el of await page.locator(sel).all()) { const bx = await el.boundingBox(); if (bx && inMap(bx) && await hitOk(el, bx)) return { el, bx }; } return null; };
  const toPlotter = async () => { await page.waitForSelector("#dockCustom", { timeout: 20000 }); await page.click("#dockCustom"); await page.waitForSelector("#routeBar"); };
  const agents = await page.evaluate(() => Object.keys(__desk.state().agents)); ok(agents.length >= 2, "two agents on the starter crew");
  ok(await page.evaluate(() => MidnightAgencyConfig.charterTokens()) === 1, "a fresh profile shows 1 Charter Token");
  // ---- plain city panel: intel + departure board, no blind dispatch
  await page.evaluate(() => { __desk.map().focusPlace("c-ca-saint-john"); __desk.map().selectPlace("c-ca-saint-john"); });
  await page.waitForSelector(".cm-card #depBoard");
  ok(/Tier 4/.test(await page.locator("#tierChip").textContent()), "Saint John's card says Tier 4 (outpost)");
  const rowsN = await page.locator("#depBoard .db-row").count(); ok(rowsN >= 1 && rowsN <= 3, "Saint John has 1-3 departures on its board: " + rowsN);
  ok(await page.locator(".cm-card button", { hasText: /send/i }).count() === 0, "no blind Send agent button on the city panel");
  const boardTxt = await page.locator("#depBoard").innerText(); ok(/\d{1,2}:\d{2} (AM|PM)/.test(boardTxt) && !/\b(1[3-9]|2[0-3]):\d\d\b/.test(boardTxt.replace(/\d{1,2}:\d{2} (AM|PM)/g, "")), "departure board uses 12-hour AM/PM: " + boardTxt.replace(/\s+/g, " "));
  ok(!EMOJI.test(boardTxt) && await page.locator("#depBoard svg.tx-ico").count() === rowsN, "board icons are inline SVG, not emoji");
  const fillOk = await page.evaluate(() => [...document.querySelectorAll("#depBoard svg.tx-ico *")].every(n => { const f = n.getAttribute("fill"), st = n.getAttribute("stroke"); return (f === "currentColor" || f === "none" || f === null) && (st === "currentColor" || st === null); }));
  ok(fillOk, "icons use currentColor only");
  await page.evaluate(() => __desk.map().closeCard());
  // ---- entry 1: a text thread chip starts the plotter
  await page.evaluate(aid => { const D = window.__desk, st = D.state(), c = st.cases[0], d = AgentRoster.byId(aid); c.comms = c.comms || []; c.comms.push({ id: "txt-e2e", caseId: c.id, channel: "text", state: "new", at: Date.now(), from: { kind: "agent", id: aid, name: d.name, badge: d.badge }, callerId: { label: d.name, sub: "Field agent", number: "555-0100" }, subject: "Report", body: "Quiet here. Where next?", voice: { pitch: 1, rate: 1 }, reliability: null, hint: null, visual: null }); CaseEngine.save(st); D.render(); D.openDrawer("txt-e2e"); }, agents[0]);
  await page.waitForSelector("#chipPlot"); ok(await page.locator("#chipPlot").count() === 1, "the agent's text thread offers a Plot Route chip");
  await page.click("#chipPlot"); await toPlotter(); ok(await page.locator(".drawer.open").count() === 0, "the comms drawer gets out of the way");
  await page.click("#rbCancel"); ok(await page.locator("#routeBar").count() === 0 && await page.locator(".cm-plotnode").count() === 0, "cancelling leaves Route Plotting Mode");
  // ---- entry 2: a phone call with the agent
  await page.evaluate(aid => __desk.agentCheckin(aid), agents[0]); await page.waitForSelector("#ckRoute");
  await page.click("#ckRoute"); await toPlotter(); ok(true, "an agent call can end in Plot a route");
  await page.click("#rbCancel");
  // ---- entry 3: the map token
  await page.evaluate(aid => { const a = __desk.state().agents[aid]; __desk.map().focusPlace(a.stationPlaceId); }, agents[1]);
  const tok = await onScreen('.cm-agent[data-agent="' + agents[1] + '"] .cm-hit'); ok(!!tok, "agent token is on the map");
  await page.mouse.click(tok.bx.x + tok.bx.width / 2, tok.bx.y + tok.bx.height / 2); await page.waitForSelector("#agentSheet #agentPlot");
  await page.click("#agentPlot"); await toPlotter(); await page.click("#rbCancel");
  // ---- entry 4: the roster; plot with node HUD, branching and commit
  await page.click(".seg button[data-tab=agents]"); await page.waitForSelector(".agent button[data-plot]");
  await page.locator('.agent button[data-plot="' + agents[0] + '"]').click(); await toPlotter(); await page.waitForSelector(".cm-plotnode.cm-pn-opt");
  const fromId = await page.evaluate(() => __desk.plotter().plan().startId);
  const expected = await page.evaluate(id => TransitNetwork.connections(id).length, fromId);
  ok(await page.evaluate(() => new Set([...document.querySelectorAll(".cm-plotnode.cm-pn-opt")].map(n => n.getAttribute("data-plot"))).size) === expected, "every outgoing connection of the agent's city is lit: " + expected);
  const barTxt = await page.locator("#routeBar").innerText(), chainTxt = await page.locator("#routeBar .rb-chain").innerText() + await page.locator("#rbSum").innerText(); ok(/Charter tokens: 1/.test(barTxt) && !EMOJI.test(chainTxt), "route bar shows the Charter token count and no transit emoji");
  const dot = await litNode(); ok(!!dot, "a lit node is tappable"); await page.touchscreen.tap(dot.x, dot.y);
  await page.waitForSelector("#nodeHud"); const hudBox = await page.locator("#nodeHud").boundingBox(), mapBox = await page.locator("#map").boundingBox();
  ok(Math.abs(hudBox.x - dot.x) < hudBox.width + 80 && hudBox.x >= mapBox.x - 1 && hudBox.x + hudBox.width <= mapBox.x + mapBox.width + 1, "the Node HUD opens beside the tapped node, inside the map");
  const hudTxt = await page.locator("#nodeHud").innerText(); ok(/\d{1,2}:\d{2} (AM|PM)/.test(hudTxt) && !EMOJI.test(hudTxt), "HUD shows 12-hour times, no emoji");
  ok(await page.locator("#nodeHud svg.tx-ico").count() >= 1 && await page.locator("#nhEnd").count() === 1, "HUD has monochrome SVG icons and an End Route Here button");
  const rowsHud = await page.locator("#nhList .nh-row").count(), toName = await page.locator(".nh-name").textContent();
  const planBefore = await page.evaluate(() => __desk.plotter().plan().legs.length); ok(planBefore === 0, "previewing a node does not lock anything in");
  ok(rowsHud >= 1, "HUD lists the node's own onward connections: " + rowsHud);
  const nextTo = await page.locator("#nhList .nh-row").first().getAttribute("data-to");
  await page.locator("#nhList .nh-row").first().click(); await page.waitForTimeout(100);
  const p2 = await page.evaluate(() => { const p = __desk.plotter().plan(); return { legs: p.legs.length, at: p.atId, sum: document.getElementById("rbSum").textContent, chain: document.querySelector(".rb-chain").innerText }; });
  ok(p2.legs === 2 && p2.at === nextTo, "clicking a branching connection locks both legs and moves the cursor on");
  ok(/Arrives \d/.test(p2.sum) && !/Trip |Wait |Total |\bsec\b|\bmin\b/.test(p2.sum), "Wave 48: the route bar gives the arrival time and no durations: " + p2.sum);
  ok(p2.chain.includes(toName) && await page.locator(".rb-leg svg.tx-ico").count() === 2, "route bar chains the stops with SVG leg icons");
  ok(await page.locator(".cm-plot-lock").count() >= 2 && await page.locator("#nodeHud").count() === 0, "path drawn on the map and the HUD closed");
  // a third hop, then commit up to the node with End Route Here
  const dot2 = await litNode(); await page.mouse.click(dot2.x, dot2.y); await page.waitForSelector("#nodeHud");
  const target2 = await page.evaluate(() => document.querySelector(".cm-plotnode.on").getAttribute("data-plot")); await page.click("#nhEnd");
  ok(await page.locator("#routeBar").count() === 0, "committing closes Route Plotting Mode");
  const asg = await page.evaluate(aid => { const a = __desk.state().agents[aid]; return { status: a.status, legs: a.assignment && a.assignment.legs.length, to: a.assignment && a.assignment.toPlaceId, sum: a.assignment && a.assignment.itinerary }; }, agents[0]);
  ok(asg.status === "traveling" && asg.legs === 3 && asg.to === target2 && asg.sum && asg.sum.totalMin > 0, "the plotted 3-leg itinerary is dispatched: " + JSON.stringify(asg));
  ok(await page.evaluate(() => MidnightAgencyConfig.charterTokens()) === 1, "a normal route costs no Charter token");
  // ---- Charter token + double-tap commit with the other agent
  await page.locator('.agent button[data-plot="' + agents[1] + '"]').click(); await toPlotter();
  const dot3 = await litNode(); await page.mouse.click(dot3.x, dot3.y); await page.waitForSelector("#nodeHud");
  await page.click("#nhCharter"); ok(/Charter on/.test(await page.locator("#nhCharter").textContent()) && /no layover/i.test(await page.locator(".nh-wait").textContent()), "charter skips the layover");
  await page.mouse.dblclick(dot3.x, dot3.y); await page.waitForTimeout(300);
  ok(await page.locator("#routeBar").count() === 0, "double-tapping the node commits the route");
  const a2 = await page.evaluate(aid => { const a = __desk.state().agents[aid]; return { status: a.status, mode: a.assignment && a.assignment.legs[0].modeId, charters: a.assignment && a.assignment.itinerary.charters }; }, agents[1]);
  ok(a2.status === "traveling" && a2.mode === "charter" && a2.charters === 1, "the charter flight was commandeered: " + JSON.stringify(a2));
  ok(await page.evaluate(() => MidnightAgencyConfig.charterTokens()) === 0, "the Charter token was spent");
  ok(errs.length === 0, "no page errors: " + errs.join(" | "));
  console.log("transit e2e: " + n + " checks OK"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
