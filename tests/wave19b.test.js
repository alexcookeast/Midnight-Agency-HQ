// node tests/wave19b.test.js (repo root): Wave 19 slice B - GM auth, accounts, companion server
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
for (const f of ["js/ma-config.js", "js/plot-engine.js", "gm-suite/gm-auth.js", "gm-suite/accounts.js", "js/plot-sync.js", "js/progress-reset.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
(async () => {
  const A = GMAuth, GA = GMAccounts, PE = PlotEngine, ls = { _: {}, getItem(k) { return k in this._ ? this._[k] : null; }, setItem(k, v) { this._[k] = String(v); }, removeItem(k) { delete this._[k]; } };
  // ---- 1. local auth: hashed, never plain text, cooldown
  ok(await A.ensure(null, ls), "first run seeds a record");
  const raw = ls.getItem(A.KEY); ok(!/MIDNIGHT-GM/.test(raw) && /"hash":"[0-9a-f]{64}"/.test(raw), "stored record holds a hash, not the passCode or key");
  ok(!(await A.ensure(null, ls)), "second run keeps the record");
  ok(A.usingDefaults(ls), "defaults are flagged so the GM is told to change them");
  const good = Object.assign({}, A.DEFAULTS);
  const v0 = await A.verify({ userName: "GM", passCode: "nope", clearanceKey: "x" }, ls, 1000); ok(!v0.ok && v0.reason === "denied" && v0.wait === 0, "wrong login is denied");
  ok(!(await A.verify({ userName: "GM", passCode: "nope", clearanceKey: "x" }, ls, 1001)).ok, "second miss");
  const v3 = await A.verify({ userName: "GM", passCode: "nope", clearanceKey: "x" }, ls, 1002); ok(!v3.ok && v3.wait > 0, "third miss starts a cooldown: " + v3.wait);
  const blocked = await A.verify(good, ls, 1003); ok(!blocked.ok && blocked.reason === "cooldown" && blocked.wait > 0, "even the right login waits out the cooldown");
  const after = await A.verify(good, ls, 1002 + v3.wait + 5); ok(after.ok && after.usingDefaults, "right login works after the cooldown");
  ok(A.read(ls).fails === 0, "success clears the miss counter");
  ok(A.failed({ fails: 3 }, 0).until > A.failed({ fails: 2 }, 0).until && A.failed({ fails: 30 }, 0).until <= 15 * 60000, "cooldown grows and is capped");
  ok(A.failed({ fails: 0 }, 0).until === 0 && A.failed({ fails: 1 }, 0).until === 0, "the first two misses are free");
  await A.change({ userName: "Alex", passCode: "a-new-secret", clearanceKey: "KEY-1234" }, ls);
  ok(!A.usingDefaults(ls) && (await A.verify({ userName: "Alex", passCode: "a-new-secret", clearanceKey: "KEY-1234" }, ls, 9e9)).ok && !(await A.verify(good, ls, 9e9)).ok, "changed credentials replace the defaults");
  ok(!/a-new-secret|KEY-1234/.test(ls.getItem(A.KEY)), "new secrets are not stored in plain text");
  ok(A.secondsText(15000) === "15 s" && A.secondsText(90000) === "2 min", "wait text");
  // ---- 2. accounts: random vs tailored
  const rng = (() => { let a = 7; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; })();
  const r = GA.newRandom(rng, 1); ok(r.class === "random" && /^test-/.test(r.id) && GA.RANKS.indexOf(r.rank) >= 0 && /^[A-Z0-9]{6}$/.test(r.syncCode), "random test account");
  const t = GA.newTailored({ name: "Niece Mia", rank: "Rookie", passport: { cities: 5, arrests: 2, labScore: 40 } }, rng, 1);
  ok(t.class === "tailored" && t.id === "niece-mia" && t.stars === 2 && t.solved === 1 && t.passport.cities === 5, "tailored account keeps her name, rank defaults and passport");
  ok(GA.normalize({ class: "tailored", name: "X", rank: "Nonsense", stars: -5, passport: { cities: "bad" } }, rng, 1).rank === "Recruit" && GA.normalize({ name: "Y", stars: -5 }, rng, 1).stars === 0, "bad input is clamped");
  ok(GA.playerPatch(t).player.accountId === "niece-mia" && GA.playerPatch(t).player.rank === "Rookie", "player patch");
  const plots = [{ id: "for-all", targetAccountId: null, when: { event: "caseStart" }, payload: { speaker: "chief", text: "Hi." } }, { id: "for-random", targetAccountId: "random", when: { event: "caseStart" }, payload: { speaker: "chief", text: "Hi." } }, { id: "for-niece", targetAccountId: "niece-mia", when: { event: "caseStart" }, payload: { speaker: "sofia", text: "Hi." } }, { id: "staged", targetAccountId: "nobody", when: { event: "caseStart" }, payload: { speaker: "sofia", text: "Hi." } }];
  const ids = (a) => GA.bundle(a, plots, [], PE).plots.map(p => p.id).join(",");
  ok(ids(t) === "for-all,for-niece", "tailored bundle: shared + hers: " + ids(t)); ok(ids(r) === "for-all,for-random", "random bundle: shared + random: " + ids(r));
  GA.inject(t, "staged"); GA.inject(t, "staged"); ok(t.injectedPlots.length === 1 && ids(t) === "for-all,for-niece,staged", "an injected plot joins her bundle once");
  ok(GA.bundle(t, plots, [{ id: "x" }], PE).account.rank === "Rookie", "bundle carries her progress");
  // ---- 4. the tablet side: story file import, bad files, sync link, new game replays plots
  {
    for (const k of Object.keys(store)) delete store[k];
    const bundle = GA.bundle(t, plots, [{ id: "moon-gang", name: "Moon Gang" }], PE); bundle.sync = { url: "http://hq.local:8787", account: t.id, code: t.syncCode };
    const r1 = PlotSync.importText(JSON.stringify(bundle)); ok(r1.ok && r1.count === 3, "story file imports her 3 plots: " + r1.count);
    ok(MidnightAgencyConfig.read().player.accountId === "niece-mia", "the device now plays as her");
    ok(PE.load().accounts.some(a => a.id === "niece-mia" && a.class === "tailored"), "her account class is known, so tailored plots can fire");
    ok(PlotSync.cfg().account === "niece-mia" && PlotSync.cfg().code === t.syncCode, "a sync link in the file is remembered");
    ok(!PlotSync.importText("not json").ok && !PlotSync.importText(JSON.stringify({ plots: "x" })).ok && PlotSync.importText(JSON.stringify({ plots: [{ id: "BAD" }] })).count === 0, "bad files add nothing");
    const before = PE.load().plots.length; PlotSync.importText(JSON.stringify(bundle)); ok(PE.load().plots.length === before, "importing twice does not duplicate");
    const s2 = PE.load(); s2.fired["niece-mia"] = { "for-all": 1 }; PE.save(s2); ProgressReset.reset(); ok(Object.keys(PE.load().fired).length === 0 && PE.load().plots.length === before, "New Game replays the plots but keeps them");
    const off = await PlotSync.pull(300); ok(!off.ok, "an unreachable server is a quiet no-op");
  }
  // ---- 3. companion server
  const { createServer } = await import("../gm-suite/server.mjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ma-gm-")); let clock = 1e6;
  const { server } = createServer({ dataDir: dir, credentials: { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" }, now: () => clock });
  await new Promise(res => server.listen(0, "127.0.0.1", res)); const base = "http://127.0.0.1:" + server.address().port;
  const H = { "X-MA-GM": "1", "Content-Type": "application/json" };
  let cookie = ""; const call = async (m, p, b, extra) => { const r = await fetch(base + p, { method: m, headers: Object.assign({}, H, cookie ? { Cookie: cookie } : {}, extra || {}), body: b ? JSON.stringify(b) : undefined }); let j = null; try { j = await r.json(); } catch (e) {} const sc = r.headers.get("set-cookie"); if (sc && /ma_gm=[^;]+/.test(sc)) cookie = /ma_gm=[^;]*/.exec(sc)[0]; return { s: r.status, j, sc }; };
  ok((await call("GET", "/api/health")).j.ok, "server answers the health check");
  ok(!/server-secret|SRV-KEY/.test(fs.readFileSync(path.join(dir, "auth.json"), "utf8")), "server stores only a hash");
  ok((await call("GET", "/api/accounts")).s === 401 && (await call("PUT", "/api/plots", { plots: [] })).s === 401, "GM routes need a session");
  ok((await call("POST", "/api/session/login", { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" }, { "X-MA-GM": "" })).s === 403, "login without the custom header is refused (cross-site guard)");
  const bad = () => call("POST", "/api/session/login", { userName: "GM", passCode: "wrong", clearanceKey: "x" });
  ok((await bad()).s === 401 && (await bad()).s === 401, "two wrong logins are plain denials");
  const third = await bad(); ok(third.s === 401 && third.j.wait > 0, "third starts a cooldown");
  const blocked2 = await call("POST", "/api/session/login", { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" }); ok(blocked2.s === 429 && blocked2.j.wait > 0, "right login during cooldown gets 429");
  clock += 60000; const login = await call("POST", "/api/session/login", { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" });
  ok(login.s === 200 && /HttpOnly/.test(login.sc) && /SameSite=Strict/.test(login.sc) && !/server-secret/.test(JSON.stringify(login.j)), "login sets an HttpOnly, SameSite=Strict cookie and never echoes the secret");
  ok((await call("GET", "/api/session")).j.ok, "session is live");
  const noHdr = await call("POST", "/api/accounts", { random: true }, { "X-MA-GM": "" }); ok(noHdr.s === 403, "changes without the header are refused");
  const rnd = await call("POST", "/api/accounts", { class: "random" }); ok(rnd.s === 201 && rnd.j.account.class === "random", "create a random test account");
  const tail = await call("POST", "/api/accounts", { name: "Niece Mia", class: "tailored", rank: "Rookie" }); ok(tail.s === 201 && tail.j.account.id === "niece-mia", "create the tailored niece");
  const list = (await call("GET", "/api/accounts")).j.accounts; ok(list.length === 2 && list.some(a => a.class === "tailored"), "list both classes");
  const put = await call("PUT", "/api/plots", { plots: plots.concat([{ id: "BAD ID" }]), syndicates: [{ id: "moon-gang", name: "Moon Gang" }] }); ok(put.j.plots === 4 && put.j.rejected === 1, "invalid plots are rejected, valid ones kept");
  ok((await call("POST", "/api/accounts/niece-mia/inject", { plotId: "staged" })).j.account.injectedPlots[0] === "staged" && (await call("POST", "/api/accounts/niece-mia/inject", { plotId: "ghost" })).s === 404, "inject a staged plot (unknown ids refused)");
  const code = tail.j.account.syncCode, pub = await fetch(base + "/api/bundle?account=niece-mia&code=" + code).then(r => r.json());
  ok(pub.ok && pub.bundle.plots.map(p => p.id).join(",") === "for-all,for-niece,staged" && pub.bundle.account.rank === "Rookie", "the tablet pulls her bundle with her sync code and no GM login");
  ok((await fetch(base + "/api/bundle?account=niece-mia&code=WRONG1")).status === 404 && (await fetch(base + "/api/bundle?account=ghost&code=" + code)).status === 404, "wrong sync code or account gives nothing");
  const rb = await fetch(base + "/api/bundle?account=" + rnd.j.account.id + "&code=" + rnd.j.account.syncCode).then(r => r.json()); ok(rb.bundle.plots.map(p => p.id).join(",") === "for-all,for-random", "random account bundle");
  ok((await call("PATCH", "/api/accounts/niece-mia", { stars: 9, rank: "Operative" })).j.account.rank === "Operative", "edit rank and stars");
  const rs = await call("POST", "/api/accounts/" + rnd.j.account.id + "/reset", {}); ok(rs.j.account.rank === "Recruit" && rs.j.account.stars === 0, "reset a random account to a clean Recruit");
  const prog = await call("PUT", "/api/progress?account=niece-mia&code=" + code, { stars: 12, passport: { cities: 9 } }); ok(prog.s === 200 && (await call("GET", "/api/accounts")).j.accounts.find(a => a.id === "niece-mia").passport.cities === 9, "the tablet can report passport progress");
  // static: the game is served, secrets and the data folder are not
  ok((await fetch(base + "/player-dashboard.html")).status === 200 && (await fetch(base + "/gm-suite/midnight-agency-backend.html")).status === 200, "game and GM Suite are served");
  for (const p of ["/gm-suite/server.mjs", "/gm-data/auth.json", "/.git/config", "/%2e%2e/etc/passwd", "/..%2f..%2fetc/passwd"]) ok((await fetch(base + p)).status !== 200, "not served: " + p);
  // credentials change: needs the current ones; logs everyone out
  ok((await call("POST", "/api/session/credentials", { current: { userName: "GM", passCode: "x", clearanceKey: "y" }, next: { userName: "GM", passCode: "another-secret", clearanceKey: "KEY-2" } })).s === 401, "changing credentials needs the current ones");
  ok((await call("POST", "/api/session/credentials", { current: { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" }, next: { userName: "GM", passCode: "abc", clearanceKey: "k" } })).s === 400, "weak new credentials are refused");
  ok((await call("POST", "/api/session/credentials", { current: { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" }, next: { userName: "GM", passCode: "another-secret", clearanceKey: "KEY-2" } })).j.relogin, "credentials changed");
  ok((await call("GET", "/api/accounts")).s === 401, "the old session ends after a credentials change");
  await call("POST", "/api/session/login", { userName: "GM", passCode: "another-secret", clearanceKey: "KEY-2" }); ok((await call("GET", "/api/accounts")).s === 200, "the new credentials log in");
  await call("POST", "/api/session/logout"); ok((await call("GET", "/api/accounts")).s === 401, "logout ends the session");
  server.close(); fs.rmSync(dir, { recursive: true, force: true });
  console.log("wave19b.test.js: " + n + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
