// node tests/wave19d.test.js (repo root): Wave 19 slice D - cast store, voice overrides, bake endpoint
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), assert = require("assert"), { spawnSync } = require("child_process");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
for (const f of ["js/ma-config.js", "js/plot-engine.js", "js/cast-store.js", "js/voice-cast.js", "js/voice-player.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const CS = CastStore, tiny = "data:image/webp;base64," + Buffer.alloc(300, 1).toString("base64");
// ---- cast store
ok(CS.MOODS.join() === "idle,briefing,urgent,caught", "four moods");
ok(CS.refOk("assets/portraits/chief-idle.webp") && CS.refOk(tiny) && !CS.refOk("http://evil.example/x.png") && !CS.refOk("../assets/portraits/a.webp") && !CS.refOk("assets/portraits/a.svg") && !CS.refOk("javascript:alert(1)") && !CS.refOk("data:image/svg+xml;base64,AAAA"), "only local webp/png or small data pictures are accepted (no remote, SVG or script refs)");
ok(!CS.refOk("data:image/webp;base64," + Buffer.alloc(120 * 1024, 1).toString("base64")), "oversized inline pictures are refused");
ok(CS.write({ roles: { chief: { portraits: { idle: "assets/portraits/chief-idle.webp", caught: tiny, bogus: "assets/portraits/x.webp", urgent: "http://x/y.png" }, voice: { kokoro: "bm_daniel", speed: 9, pitch: 0.1, rate: "abc" } }, "Bad Id!": { portraits: {} } } }), "write ok");
const c = CS.role("chief"); ok(c.portraits.idle && c.portraits.caught && !c.portraits.urgent && !c.portraits.bogus, "bad moods and refs are dropped");
ok(c.voice.kokoro === "bm_daniel" && c.voice.speed === 1.3 && c.voice.pitch === 0.6 && c.voice.rate === undefined, "voice values are clamped; junk is ignored");
ok(!("Bad Id!" in CS.read().roles), "bad role ids are dropped");
ok(CS.portrait("chief", "briefing") === "assets/portraits/chief-idle.webp" && CS.portrait("chief", "caught") === tiny && CS.portrait("sofia", "idle") === "", "missing mood falls back to idle; unknown role gives no picture");
store[CS.KEY] = "{not json"; ok(CS.read().roles && Object.keys(CS.read().roles).length === 0 && CS.voice("chief").speed === undefined, "a damaged record reads as empty");
CS.write({ roles: { chief: { voice: { kokoro: "nope" } } } }); ok(CS.voice("chief").kokoro === undefined, "unknown Kokoro voice ignored");
// ---- voice cast reads the overrides, defaults untouched without them
delete store[CS.KEY]; const base = VoiceCast.profileFor("chief", "en"); ok(base.voice === "bm_george" && base.speed === 0.93 && base.speech.pitch === 0.9, "defaults unchanged");
CS.write({ roles: { chief: { voice: { kokoro: "bm_daniel", speed: 1.1, pitch: 1.2, rate: 1.05 } }, sofia: { voice: { kokoro: "af_bella" } } } });
const ov = VoiceCast.profileFor("chief", "en"), so = VoiceCast.profileFor("sofia", "en");
ok(ov.voice === "bm_daniel" && ov.kLang === "b" && ov.speed === 1.1 && ov.speech.pitch === 1.2 && ov.speech.rate === 1.05 && ov.speech.lang === "en-GB", "the Chief's overrides apply");
ok(so.voice === "af_bella" && so.kLang === "a" && so.speed === 1 && so.speech.pitch === 1.05, "Sofia keeps unset values");
ok(VoiceCast.CAST.chief.kokoro.voice === "bm_george", "the locked cast table itself is never mutated");
ok(VoiceCast.profileFor("suspect", "fr", "s1").voice === "ff_siwis", "suspect voices are untouched");
// ---- generator accepts the GM's edits (dry listing only; never writes the index)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ma-bake-")), ovf = path.join(tmp, "ov.json"), csf = path.join(tmp, "cast.json");
fs.writeFileSync(ovf, JSON.stringify({ scripts: { chiefWelcomeWhat: "Zebra test line for the chief." } })); fs.writeFileSync(csf, JSON.stringify({ roles: { chief: { voice: { kokoro: "bm_daniel" } } } }));
const gen = fs.readFileSync("scripts/generate-voice-clips.mjs", "utf8"); ok(/--overrides/.test(gen) && /--cast/.test(gen), "generator documents --overrides and --cast");
const dr = spawnSync(process.execPath, ["scripts/generate-voice-clips.mjs", "--dry-run", "--only", "chief", "--overrides", ovf, "--cast", csf], { encoding: "utf8" }); ok(dr.status === 0 && /would be rendered/.test(dr.stdout), "generator runs with both files");
// ---- the bake endpoint, with a stub in place of the real generator
(async () => {
  const { createServer } = await import("../gm-suite/server.mjs");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ma-root-")), dir = fs.mkdtempSync(path.join(os.tmpdir(), "ma-data-")); fs.mkdirSync(path.join(root, "assets/audio/voices"), { recursive: true });
  fs.writeFileSync(path.join(root, "assets/audio/voices/index.json"), JSON.stringify({ kokoro: false, clipCount: 1, pendingCount: 2, clips: { "chief-aaa": { file: "x" } }, pending: { "chief-bbb": {}, "sofia-ccc": {} } }));
  const stub = path.join(tmp, "stub.mjs"); fs.writeFileSync(stub, 'import fs from "node:fs"; const a = process.argv.slice(2); fs.writeFileSync(process.env.STUB_OUT || "/dev/null", JSON.stringify({ a, ov: fs.readFileSync(a[a.indexOf("--overrides") + 1], "utf8"), cs: fs.readFileSync(a[a.indexOf("--cast") + 1], "utf8") })); setTimeout(() => console.log("index.json: stub"), 400);');
  process.env.STUB_OUT = path.join(tmp, "stub-out.json");
  const { server } = createServer({ root, dataDir: dir, bakeScript: stub, credentials: { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" } }); await new Promise(r => server.listen(0, "127.0.0.1", r)); const base = "http://127.0.0.1:" + server.address().port;
  let cookie = ""; const call = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: Object.assign({ "X-MA-GM": "1", "Content-Type": "application/json" }, cookie ? { Cookie: cookie } : {}), body: b ? JSON.stringify(b) : undefined }), j = await r.json().catch(() => ({})), sc = r.headers.get("set-cookie"); if (sc) cookie = /ma_gm=[^;]*/.exec(sc)[0]; return { s: r.status, j }; };
  ok((await call("GET", "/api/voices")).s === 401 && (await call("POST", "/api/voices/bake", {})).s === 401, "voices need a GM session");
  await call("POST", "/api/session/login", { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" });
  const st = await call("GET", "/api/voices"); ok(st.s === 200 && st.j.clipCount === 1 && st.j.pendingCount === 2 && st.j.clips[0] === "chief-aaa" && st.j.pending.length === 2 && typeof st.j.kokoro === "boolean" && st.j.baking === false, "status lists baked and pending lines");
  ok((await call("POST", "/api/voices/bake", { only: "../x" })).s === 400 && (await call("POST", "/api/voices/bake", { limit: 9999 })).s === 400 && (await call("POST", "/api/voices/bake", { limit: "x" })).s === 400, "bad only/limit are refused");
  const p1 = call("POST", "/api/voices/bake", { only: "chief", force: true, limit: 5, overrides: { scripts: { chiefWelcomeWhat: "Hi there" } }, cast: { roles: { chief: { voice: { speed: 1.1 } } } } });
  await new Promise(r => setTimeout(r, 120)); const busy = await call("POST", "/api/voices/bake", {}); ok(busy.s === 409, "only one bake runs at a time");
  const r1 = await p1; ok(r1.s === 200 && r1.j.ok && r1.j.clipCount === 1 && r1.j.pendingCount === 2 && /stub/.test(r1.j.log), "bake returns the counts and the log tail");
  const seen = JSON.parse(fs.readFileSync(process.env.STUB_OUT, "utf8")); ok(seen.a.includes("--only") && seen.a.includes("chief") && seen.a.includes("--force") && seen.a.includes("5") && /Hi there/.test(seen.ov) && /1\.1/.test(seen.cs), "the generator got the GM's lines, voice settings and options");
  ok(!(await call("GET", "/api/voices")).j.baking, "the busy flag clears afterwards");
  server.close(); for (const d of [root, dir, tmp]) fs.rmSync(d, { recursive: true, force: true });
  // ---- wiring
  const html = fs.readFileSync("gm-suite/midnight-agency-backend.html", "utf8"); ok(/id="castPanel"[\s\S]*id="castMount"/.test(html) && /cast-studio\.js/.test(html) && /cast-store\.js/.test(html), "GM Suite hosts the Cast Studio");
  const game = fs.readFileSync("player-dashboard.html", "utf8"); ok(game.indexOf("cast-store.js") > 0 && game.indexOf("cast-store.js") < game.indexOf("call-ui.js"), "the game loads the cast store before the call screen");
  console.log("wave19d.test.js: " + n + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
