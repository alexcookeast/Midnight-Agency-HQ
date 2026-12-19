// Browser test for Wave 18 P2-A: crumpled note look, Cipher Lab lead payoff, no console errors.
// NODE_PATH=$(npm root -g) node tests/wave18b-e2e.js   (port 8144)
const { chromium } = require("playwright"); const http = require("http"); const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, ".."); const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png" };
const srv = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (f.endsWith("/")) f += "index.html"; fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; r.end(); } else { r.setHeader("content-type", types[path.extname(f)] || "application/octet-stream"); r.end(d); } }); }).listen(8144);
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const b = await chromium.launch(); const errs = [];
  for (const vp of [{ width: 1280, height: 800 }, { width: 1024, height: 600 }]) {
    const tag = vp.width + "px: ";
    for (const reduced of [false, true]) {
      const ctx = await b.newContext({ viewport: vp, hasTouch: true, serviceWorkers: "block", reducedMotion: reduced ? "reduce" : "no-preference" }); const page = await ctx.newPage();
      page.on("pageerror", e => errs.push(e.message)); page.on("console", m => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
      await page.route(/open-meteo|googleapis/, r => r.abort());
      await page.goto("http://localhost:8144/player-dashboard.html?dev=1&speed=30&counter=0"); await page.waitForSelector(".cm-country");
      await page.evaluate(() => { (MidnightAgencyConfig.writePlayer({ onboarded: true }), (() => { if (document.getElementById("obRing")) document.getElementById("layer").innerHTML = ""; })()); AgentRoster.luckyBreakChance = () => 0; }); await page.click(".empty .btn.pink, #chiefOfferAnswer"); await page.waitForSelector(".rcard");
      await page.evaluate(() => { const l = document.getElementById("layer"); if (l) l.innerHTML = ""; document.querySelectorAll(".ring,#callVeil").forEach(e => e.remove()); }); await page.waitForTimeout(600);
      // ---- crumpled notes: tactile, readable, inside the screen, coherent
      const nt = await page.evaluate(() => { const out = [];
        for (const k of CrumpledNotes.KINDS) { const note = CrumpledNotes.generate("vis-" + k, "Footsteps were heard near the old bridge.", { kind: k }), n = CrumpledNotes.render(note); n.id = "probe-" + k; const w = document.createElement("div"); w.style.cssText = "position:fixed;left:50%;top:80px;transform:translateX(-50%);z-index:99999;width:380px"; w.appendChild(n); document.body.appendChild(w);
          const r = n.getBoundingClientRect(), cs = getComputedStyle(n), before = getComputedStyle(n, "::before"), tx = getComputedStyle(n.querySelector(".note-text"));
          out.push({ k, plain: CrumpledNotes.plain(note), fits: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, font: parseFloat(tx.fontSize), tape: before.content !== "none" && parseFloat(before.width) > 30, anim: cs.animationName, shadow: cs.boxShadow !== "none" }); w.remove(); }
        return out; });
      ok(nt.length === 4 && nt.every(x => x.fits), tag + "every note kind fits the screen (" + nt.map(x => x.k).join(",") + ")");
      ok(nt.every(x => x.font >= 18 && x.tape && x.shadow), tag + "notes are big enough to read with tape and a paper shadow");
      ok(reduced ? nt.every(x => x.anim === "none") : nt.every(x => /noteIn/.test(x.anim)), tag + (reduced ? "reduced motion: the note simply appears" : "the note drops in with a small unfold"));
      ok(nt.every(x => !/QTY|TOTAL|ADMIT|\d+\.\d/.test(x.plain)), tag + "no nonsense receipt text: " + nt[0].plain);
      if (!reduced) {
        // ---- Cipher Lab: cracking a round hands over a real lead from THIS case
        await page.evaluate(() => { const c = __desk.state().cases[0]; c.progress = 0; c.lead = 1; window.__leads = CaseEngine.cipherLeads(c, __desk.ctx()).slice(0, 2); window.__before = c.board.length;
          MinigameSlots.open("cipher", { state: __desk.state(), caseId: c.id, leads: window.__leads, onLead: l => { CaseEngine.deliverCipherLead(c, __desk.ctx(), l); __desk.render(); } }); });
        await page.waitForSelector("#clCipher"); const word = await page.evaluate(() => window.__leads[0].word);
        ok(await page.evaluate(() => { const c = document.getElementById("clCipher").textContent; return c.length > 0 && c !== window.__leads[0].word; }), tag + "the coded message is this case's lead word, scrambled");
        let solved = false; for (let i = 0; i < 26 && !solved; i++) { const txt = await page.evaluate(() => [...document.querySelectorAll(".cl-msg")].map(e => e.textContent).join("|")); if (txt.split("|").pop() === word) solved = true; else await page.click("#clUp"); }
        ok(solved, tag + "turning the dial reveals " + word); await page.click("#clSubmit"); await page.waitForTimeout(200);
        const res = await page.evaluate(() => ({ note: document.getElementById("clNote").textContent, board: __desk.state().cases[0].board.slice(-1)[0], grew: __desk.state().cases[0].board.length - window.__before, fits: document.querySelector(".cl-sheet").getBoundingClientRect().bottom <= innerHeight + 1 }));
        ok(/Cracked!/.test(res.note) && /Lead sent to your case file/.test(res.note) && res.grew === 1 && /Cipher Lab: you cracked it/.test(res.board.text), tag + "cracking it delivers a real lead to the case file, not the word 'clue': " + res.board.text);
        ok(res.fits, tag + "the Cipher Lab fits the screen");
      }
      await ctx.close();
    }
  }
  ok(errs.length === 0, "no page errors: " + errs.slice(0, 3).join(" | "));
  await b.close(); srv.close(); console.log("wave18b e2e OK - " + n + " checks");
})().catch(e => { console.error(e); process.exit(1); });
