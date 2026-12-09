// node tests/wave19c.test.js (repo root): Wave 19 slice C - image processor rules, asset endpoint + budget, syndicate fields on characters
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), zlib = require("zlib"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
for (const f of ["js/ma-config.js", "js/plot-engine.js", "gm-suite/image-processor.js", "js/character-store.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const IP = ImageProcessor;
// png / webp builders
const crc = (b) => { let c, t = []; for (let i = 0; i < 256; i++) { c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } let r = 0xffffffff; for (const x of b) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
const png = (w, h) => { const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 0; const raw = Buffer.alloc((w + 1) * h, 7); return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ih), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]); };
const webp = (w, h, pad = 40) => { const b = Buffer.alloc(30 + pad); b.write("RIFF", 0); b.writeUInt32LE(b.length - 8, 4); b.write("WEBP", 8); b.write("VP8X", 12); b.writeUInt32LE(10, 16); b.writeUIntLE(w - 1, 24, 3); b.writeUIntLE(h - 1, 27, 3); return b; };
(async () => {
  // ---- 1. crop plan: exact target size, cover-crop, focus keeps the subject in frame
  const wide = IP.plan(2000, 1000, "plothook"), tall = IP.plan(1000, 2000, "plothook");
  ok(wide.dw === 800 && wide.dh === 400 && wide.sw === 2000 && wide.sh === 1000, "a 2:1 picture is used whole for 800x400");
  ok(tall.sw === 1000 && tall.sh === 500 && tall.sy === 750, "a tall picture is cropped to 2:1 around its middle");
  ok(IP.plan(2000, 1000, "location").sw === 1000 * 1024 / 600 | 0 || Math.abs(IP.plan(2000, 1000, "location").sw / IP.plan(2000, 1000, "location").sh - 1024 / 600) < 0.01, "location keeps the 1024x600 tablet ratio");
  ok(IP.plan(1280, 800, "location").sh === 750 || Math.abs(IP.plan(1280, 800, "location").sw / IP.plan(1280, 800, "location").sh - 1024 / 600) < 0.01, "a 1280x800 desktop screenshot is cropped to the tablet ratio");
  const left = IP.plan(3000, 1000, "emblem", { x: 0, y: 0.5 }), right = IP.plan(3000, 1000, "emblem", { x: 1, y: 0.5 }), mid = IP.plan(3000, 1000, "emblem");
  ok(left.sx === 0 && right.sx + right.sw === 3000 && mid.sx === 1000 && left.sw === 1000 && left.dw === 256 && left.dh === 256, "the focus slider moves the square crop, never past the edges");
  ok(IP.plan(100, 100, "portrait").low && !IP.plan(2000, 2000, "portrait").low, "small sources are flagged as low resolution");
  ok(IP.plan(0, 10, "plothook") === null && IP.plan(10, 10, "nope") === null, "bad input gives no plan");
  ok(IP.plan(640, 480, "plothook", { x: -5, y: 9 }).sy >= 0, "out-of-range focus is clamped");
  // ---- 2. caps and budget
  ok(IP.fits(100 * 1024, "plothook") && !IP.fits(111 * 1024, "plothook") && IP.fits(36 * 1024, "emblem") && !IP.fits(37 * 1024, "emblem") && !IP.fits(1, "nope"), "per-kind byte caps");
  const b1 = IP.budget(20.1 * 1048576, 100 * 1024, 0), b2 = IP.budget(23.95 * 1048576, 100 * 1024, 0), b3 = IP.budget(24.5 * 1048576, 0, 0), b4 = IP.budget(23.95 * 1048576, 100 * 1024, 90 * 1024);
  ok(b1.ok && b1.mb === 20.2 && !b2.ok && b2.hardOk && !b3.ok && b4.ok, "the budget stays under 24 MB (hard limit 25) and a replaced file is not counted twice");
  ok(IP.dataUrlBytes("data:image/webp;base64," + Buffer.alloc(300, 1).toString("base64")) === 300 && IP.dataUrlBytes("nope") === 0, "data URL size");
  ok(IP.idFrom("My Cool Pic!.PNG") === "my-cool-pic" && IP.idFrom("") === "art" && IP.idFrom("../../etc/passwd") === "etc-passwd", "ids are safe file names");
  const bad = await IP.process({ type: "application/pdf", size: 10 }, "plothook"), big = await IP.process({ type: "image/png", size: 13e6 }, "plothook"), unk = await IP.process({ type: "image/png", size: 1 }, "wat");
  ok(!bad.ok && /not a picture/.test(bad.reason) && !big.ok && /12 MB/.test(big.reason) && !unk.ok, "non-pictures, huge files and unknown kinds are refused kindly");
  // ---- 3. character records carry a syndicate and a rung, and ignore junk
  const c = CharacterStore.normalise({ displayName: "Vera Vex", role: "suspect", syndicateId: "moon-gang", syndicateRank: "lieutenant" });
  ok(c.syndicateId === "moon-gang" && c.syndicateRank === "lieutenant", "suspect keeps syndicate and rank");
  const d = CharacterStore.normalise({ displayName: "X", role: "suspect", syndicateId: "Bad Id!", syndicateRank: "king" }); ok(d.syndicateId === "" && d.syndicateRank === "", "bad syndicate values are dropped");
  ok(CharacterStore.normalise({ displayName: "Old", role: "agent" }).syndicateId === "", "older characters without the fields still load");
  // ---- 4. asset endpoint: only real, right-sized pictures are filed, the budget is enforced, one index lists them
  const { createServer } = await import("../gm-suite/server.mjs");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ma-root-")), dir = fs.mkdtempSync(path.join(os.tmpdir(), "ma-data-")); fs.mkdirSync(path.join(root, "assets")); fs.writeFileSync(path.join(root, "sw-manifest.json"), JSON.stringify({ bytes: 20 * 1048576 }));
  const { server } = createServer({ root, dataDir: dir, credentials: { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" } }); await new Promise(r => server.listen(0, "127.0.0.1", r)); const base = "http://127.0.0.1:" + server.address().port;
  let cookie = ""; const call = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: Object.assign({ "X-MA-GM": "1", "Content-Type": "application/json" }, cookie ? { Cookie: cookie } : {}), body: b ? JSON.stringify(b) : undefined }), j = await r.json().catch(() => ({})), sc = r.headers.get("set-cookie"); if (sc) cookie = /ma_gm=[^;]*/.exec(sc)[0]; return { s: r.status, j }; };
  ok((await call("PUT", "/api/assets", { kind: "plothook", id: "x", data: "" })).s === 401, "assets need a GM session");
  await call("POST", "/api/session/login", { userName: "GM", passCode: "server-secret", clearanceKey: "SRV-KEY" });
  const put = (kind, id, buf) => call("PUT", "/api/assets", { kind, id, data: buf.toString("base64") });
  let r = await put("plothook", "clock", webp(800, 400)); ok(r.s === 201 && r.j.asset.path === "assets/plothooks/clock.webp" && r.j.asset.w === 800 && fs.existsSync(path.join(root, "assets/plothooks/clock.webp")), "a 800x400 WebP is filed under assets/plothooks");
  r = await put("portrait", "vera", png(512, 512)); ok(r.s === 201 && r.j.asset.path === "assets/portraits/vera.png" && r.j.asset.type === "image/png", "a PNG portrait goes to assets/portraits");
  ok((await put("plothook", "huge", webp(1600, 800))).s === 400, "a picture bigger than the kind allows is refused");
  ok((await put("plothook", "fat", Buffer.concat([webp(800, 400), Buffer.alloc(120 * 1024)]))).s === 413, "a file over the byte cap is refused");
  ok((await put("plothook", "fake", Buffer.from("<script>alert(1)</script>".repeat(5)))).s === 400, "not an image: refused");
  ok((await put("plothook", "../evil", webp(10, 10))).s === 400 && (await put("nope", "ok-id", webp(800, 400))).s === 400, "bad id or kind refused");
  ok((await put("emblem", "tiny", webp(8, 8))).s === 400, "absurdly small pictures are refused");
  const idx = JSON.parse(fs.readFileSync(path.join(root, "assets/asset-index.json"), "utf8")); ok(idx.assets.length === 2 && idx.assets.every(a => a.bytes > 0 && a.w > 0), "one index lists every asset with its size and dimensions");
  const list = await call("GET", "/api/assets"); ok(list.j.assets.length === 2 && list.j.budget.ok && list.j.manifestBytes === 20 * 1048576, "the GM Suite can read the index and the budget");
  fs.writeFileSync(path.join(root, "sw-manifest.json"), JSON.stringify({ bytes: 24 * 1048576 - 1000 }));
  r = await put("plothook", "overflow", Buffer.concat([webp(800, 400), Buffer.alloc(60 * 1024)])); ok(r.s === 413 && /24 MB/.test(r.j.reason), "an asset that would break the bundle budget is refused");
  r = await put("plothook", "clock", Buffer.concat([webp(800, 400), Buffer.alloc(500)])); fs.writeFileSync(path.join(root, "sw-manifest.json"), JSON.stringify({ bytes: 20 * 1048576 })); ok((await put("plothook", "clock", webp(800, 400, 80))).s === 201 && JSON.parse(fs.readFileSync(path.join(root, "assets/asset-index.json"))).assets.filter(a => a.id === "clock").length === 1, "re-saving replaces the entry, never duplicates it");
  ok((await call("DELETE", "/api/assets?path=assets/plothooks/clock.webp")).j.ok && !fs.existsSync(path.join(root, "assets/plothooks/clock.webp")) && (await call("DELETE", "/api/assets?path=../../etc/passwd")).s === 404, "delete removes the file and only indexed paths");
  server.close(); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(dir, { recursive: true, force: true });
  // ---- 5. wiring
  const html = fs.readFileSync("gm-suite/midnight-agency-backend.html", "utf8");
  ok(/id="plotPanel"[\s\S]*id="charGenPanel"[\s\S]*id="charGenMount"/.test(html), "the Character Generator lives inside Plot Threads & Syndicates");
  for (const f of ["image-processor.js", "art-attach.js", "plot-builder.js"]) ok(html.includes(f), "GM Suite loads " + f);
  const idxFile = JSON.parse(fs.readFileSync("assets/asset-index.json", "utf8")); ok(Array.isArray(idxFile.assets), "asset index file exists");
  console.log("wave19c.test.js: " + n + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
