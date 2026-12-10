#!/usr/bin/env node
/* Midnight Agency companion server (Wave 19 slice B). Zero dependencies: Node 18+.
 *   node gm-suite/server.mjs            then open http://localhost:8787/gm-suite/midnight-agency-backend.html
 * It serves the game and the GM Suite from ONE origin (so they share saved data), verifies the GM login, and keeps the account list
 * (random test accounts and tailored players) and the plot threads in ./gm-data/*.json.
 * The game itself never needs this server: if it is off, everything falls back to the browser's own storage.
 *
 * Security notes: binds to 127.0.0.1 unless MA_GM_HOST says otherwise; GM credentials are stored as scrypt hashes; the session is an
 * HttpOnly SameSite=Strict cookie; every change must carry the X-MA-GM header (a browser will not send it cross-site); 3 wrong logins start
 * a growing cooldown. Set MA_GM_USER / MA_GM_PASS / MA_GM_KEY to choose credentials, otherwise random ones are made and printed once.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT0 = path.resolve(HERE, "..");
const PE = require(path.join(ROOT0, "js/plot-engine.js")) && globalThis.PlotEngine, GA = require(path.join(HERE, "accounts.js")), IP = require(path.join(HERE, "image-processor.js")) && globalThis.ImageProcessor;


// ---- processed pictures: the GM Suite sends a WebP/PNG already sized and compressed; the server re-checks everything before filing it
function imageInfo(buf) {
  if (buf.length > 24 && buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { type: "image/png", ext: "png", w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  if (buf.length > 30 && buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP") {
    const f = buf.slice(12, 16).toString();
    if (f === "VP8X") return { type: "image/webp", ext: "webp", w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
    if (f === "VP8L") { const b = buf.readUInt32LE(21); return { type: "image/webp", ext: "webp", w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
    if (f === "VP8 ") return { type: "image/webp", ext: "webp", w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  }
  return null;
}

export function createServer(opts = {}) {
  const ROOT = opts.root ? path.resolve(opts.root) : ROOT0;
  const DATA = opts.dataDir || process.env.MA_GM_DATA || path.join(ROOT, "gm-data");
  const SESSION_MS = 8 * 3600 * 1000, FREE = 3, BASE = 15000, MAXCD = 15 * 60000;
  fs.mkdirSync(DATA, { recursive: true });
  const file = (n) => path.join(DATA, n);
  const readJson = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), "utf8")); } catch { return d; } };
  const writeJson = (n, v) => { const t = file(n) + "." + process.pid + ".tmp"; fs.writeFileSync(t, JSON.stringify(v, null, 1)); fs.renameSync(t, file(n)); };

  // ---- credentials: scrypt hashes only
  const joined = (c) => [c.userName, c.passCode, c.clearanceKey].map((x) => String(x ?? "").trim()).join("\u0000");
  const scrypt = (secret, salt) => crypto.scryptSync(secret, salt, 32).toString("hex");
  const same = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
  let baking = false, auth = readJson("auth.json", null), firstRun = null;
  const envCreds = (opts.credentials || (process.env.MA_GM_PASS ? { userName: process.env.MA_GM_USER || "GM", passCode: process.env.MA_GM_PASS, clearanceKey: process.env.MA_GM_KEY || process.env.MA_GM_PASS } : null));
  function setCreds(c) { const salt = crypto.randomBytes(16).toString("hex"); auth = { v: 1, salt, hash: scrypt(joined(c), salt), user: String(c.userName).trim(), updatedAt: Date.now() }; writeJson("auth.json", auth); }
  if (envCreds && (!auth || opts.credentials)) setCreds(envCreds);
  else if (!auth) { const c = { userName: "GM", passCode: crypto.randomBytes(9).toString("base64url"), clearanceKey: crypto.randomBytes(6).toString("base64url") }; setCreds(c); firstRun = c; }

  // ---- sessions and cooldown (kept in memory; a restart logs the GM out)
  const sessions = new Map(); const tries = new Map();       // tries: ip -> { fails, until }
  const now = () => (opts.now ? opts.now() : Date.now());
  const cookieOf = (req) => { const m = /(?:^|;\s*)ma_gm=([A-Za-z0-9_-]{20,})/.exec(req.headers.cookie || ""); return m ? m[1] : null; };
  const authed = (req) => { const t = cookieOf(req), e = t && sessions.get(t); if (!e) return false; if (e < now()) { sessions.delete(t); return false; } return true; };
  const ipOf = (req) => req.socket.remoteAddress || "?";

  const send = (res, code, body, headers = {}) => { const b = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body); res.writeHead(code, { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...(typeof body === "object" && !Buffer.isBuffer(body) ? { "Content-Type": "application/json" } : {}), ...headers }); res.end(b); };
  const readBody = (req) => new Promise((ok, no) => { let n = 0, chunks = []; req.on("data", (c) => { n += c.length; if (n > 1e6) { no(new Error("too big")); req.destroy(); } else chunks.push(c); }); req.on("end", () => { try { ok(chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {}); } catch (e) { no(e); } }); req.on("error", no); });

  const readRootJson = (rel, d) => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8")); } catch { return d; } };
  const accounts = () => readJson("accounts.json", []);
  const plotsDoc = () => readJson("plots.json", { plots: [], syndicates: [] });
  const publicAcc = (a) => a;       // GM-only: includes the sync code

  async function api(req, res, url) {
    const p = url.pathname, m = req.method, q = url.searchParams;
    if (p === "/api/health") return send(res, 200, { ok: true, name: "midnight-agency-companion", version: 1, authed: authed(req) });
    if (p === "/api/session" && m === "GET") return send(res, 200, { ok: authed(req), user: authed(req) ? auth.user : null });
    // public, per-account: the device pulls its own plots with the account's sync code (no GM login on the player's tablet)
    if (p === "/api/bundle" && m === "GET") {
      const a = accounts().find((x) => x.id === q.get("account"));
      if (!a || !same(a.syncCode, String(q.get("code") || ""))) return send(res, 404, { ok: false });
      const d = plotsDoc(); return send(res, 200, { ok: true, bundle: GA.bundle(a, d.plots, d.syndicates, PE) });
    }
    if (p === "/api/progress" && m === "PUT") {
      const a = accounts().find((x) => x.id === q.get("account"));
      if (!a || !same(a.syncCode, String(q.get("code") || ""))) return send(res, 404, { ok: false });
      if (req.headers["x-ma-gm"] !== "1") return send(res, 403, { ok: false });
      const b = await readBody(req), list = accounts(), i = list.findIndex((x) => x.id === a.id);
      list[i] = GA.normalize({ ...a, rank: b.rank ?? a.rank, stars: b.stars ?? a.stars, solved: b.solved ?? a.solved, passport: { ...a.passport, ...(b.passport || {}) }, createdAt: a.createdAt, syncCode: a.syncCode }); writeJson("accounts.json", list); return send(res, 200, { ok: true });
    }
    if (p === "/api/session/login" && m === "POST") {
      if (req.headers["x-ma-gm"] !== "1") return send(res, 403, { ok: false });
      const ip = ipOf(req), st = tries.get(ip) || { fails: 0, until: 0 }, t = now();
      if (st.until > t) return send(res, 429, { ok: false, reason: "cooldown", wait: st.until - t }, { "Retry-After": String(Math.ceil((st.until - t) / 1000)) });
      const b = await readBody(req).catch(() => ({}));
      if (same(scrypt(joined(b), auth.salt), auth.hash)) {
        tries.delete(ip); const tok = crypto.randomBytes(24).toString("base64url"); sessions.set(tok, t + SESSION_MS);
        return send(res, 200, { ok: true, user: auth.user }, { "Set-Cookie": `ma_gm=${tok}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}` });
      }
      const fails = st.fails + 1, until = fails >= FREE ? t + Math.min(MAXCD, BASE * 2 ** (fails - FREE)) : 0; tries.set(ip, { fails, until });
      return send(res, 401, { ok: false, reason: "denied", wait: Math.max(0, until - t) });
    }
    if (p === "/api/session/logout" && m === "POST") { const t = cookieOf(req); if (t) sessions.delete(t); return send(res, 200, { ok: true }, { "Set-Cookie": "ma_gm=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" }); }
    // everything below is the GM's
    if (!authed(req)) return send(res, 401, { ok: false, reason: "login" });
    if (m !== "GET" && req.headers["x-ma-gm"] !== "1") return send(res, 403, { ok: false, reason: "header" });
    const body = m === "GET" || m === "DELETE" ? {} : await readBody(req).catch(() => null);
    if (body === null) return send(res, 400, { ok: false, reason: "json" });

    if (p === "/api/session/credentials" && m === "POST") {
      if (!same(scrypt(joined(body.current || {}), auth.salt), auth.hash)) return send(res, 401, { ok: false, reason: "denied" });
      const n = body.next || {}; if (!String(n.userName || "").trim() || String(n.passCode || "").length < 6 || String(n.clearanceKey || "").length < 4) return send(res, 400, { ok: false, reason: "weak" });
      setCreds(n); sessions.clear(); return send(res, 200, { ok: true, relogin: true }, { "Set-Cookie": "ma_gm=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0" });
    }
    if (p === "/api/accounts" && m === "GET") return send(res, 200, { ok: true, accounts: accounts().map(publicAcc) });
    if (p === "/api/accounts" && m === "POST") {
      const list = accounts(), a = body.class === "random" || body.random ? GA.newRandom(Math.random) : GA.newTailored(body);
      if (list.some((x) => x.id === a.id)) a.id = a.id + "-" + Math.floor(Math.random() * 1000).toString(36);
      list.push(a); writeJson("accounts.json", list); return send(res, 201, { ok: true, account: a });
    }
    let mm = /^\/api\/accounts\/([a-z0-9-]+)(?:\/(inject|reset))?$/.exec(p);
    if (mm) {
      const list = accounts(), i = list.findIndex((x) => x.id === mm[1]); if (i < 0) return send(res, 404, { ok: false });
      if (!mm[2] && m === "DELETE") { list.splice(i, 1); writeJson("accounts.json", list); return send(res, 200, { ok: true }); }
      if (!mm[2] && m === "PATCH") { list[i] = GA.normalize({ ...list[i], ...body, id: list[i].id, class: list[i].class, syncCode: list[i].syncCode, createdAt: list[i].createdAt }); writeJson("accounts.json", list); return send(res, 200, { ok: true, account: list[i] }); }
      if (mm[2] === "inject" && m === "POST") {
        const d = plotsDoc(); if (!d.plots.some((x) => x.id === body.plotId)) return send(res, 404, { ok: false, reason: "no such plot" });
        GA.inject(list[i], body.plotId); writeJson("accounts.json", list); return send(res, 200, { ok: true, account: list[i] });
      }
      if (mm[2] === "reset" && m === "POST") { const f = GA.normalize({ id: list[i].id, name: list[i].name, class: list[i].class, rank: body.rank || (list[i].class === "random" ? "Recruit" : list[i].rank), syncCode: list[i].syncCode, createdAt: list[i].createdAt, injectedPlots: list[i].class === "tailored" ? list[i].injectedPlots : [] }); list[i] = f; writeJson("accounts.json", list); return send(res, 200, { ok: true, account: f }); }
    }
    if (p === "/api/assets" && m === "GET") {
      const idx = readRootJson("assets/asset-index.json", { version: 1, assets: [] }), man = readRootJson("sw-manifest.json", { bytes: 0 });
      return send(res, 200, { ok: true, assets: idx.assets, manifestBytes: man.bytes || 0, budget: IP.budget(man.bytes || 0, 0, 0) });
    }
    if (p === "/api/assets" && m === "PUT") {
      const k = IP.KINDS[body.kind]; if (!k || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(String(body.id || ""))) return send(res, 400, { ok: false, reason: "kind or id" });
      const buf = Buffer.from(String(body.data || ""), "base64"), info = imageInfo(buf);
      if (!info) return send(res, 400, { ok: false, reason: "That is not a WebP or PNG picture." });
      if (buf.length > k.maxBytes) return send(res, 413, { ok: false, reason: "Over the " + Math.round(k.maxBytes / 1024) + " KB limit for this kind." });
      if (info.w > k.w || info.h > k.h || info.w < 16 || info.h < 16) return send(res, 400, { ok: false, reason: "Picture must be at most " + k.w + "x" + k.h + "." });
      const rel = k.dir + "/" + body.id + "." + info.ext, full = path.join(ROOT, rel), idx = readRootJson("assets/asset-index.json", { version: 1, assets: [] }), man = readRootJson("sw-manifest.json", { bytes: 0 });
      const prev = idx.assets.find((a) => a.path === rel), bud = IP.budget(man.bytes || 0, buf.length, prev ? prev.bytes : 0);
      if (!bud.ok) return send(res, 413, { ok: false, reason: "That would push the offline bundle to " + bud.mb + " MB (limit 24 MB).", budget: bud });
      fs.mkdirSync(path.dirname(full), { recursive: true }); const t = full + "." + process.pid + ".tmp"; fs.writeFileSync(t, buf); fs.renameSync(t, full);
      const entry = { id: body.id, kind: body.kind, path: rel, w: info.w, h: info.h, bytes: buf.length, type: info.type, updatedAt: now() };
      idx.assets = idx.assets.filter((a) => a.path !== rel).concat([entry]); fs.mkdirSync(path.join(ROOT, "assets"), { recursive: true }); fs.writeFileSync(path.join(ROOT, "assets/asset-index.json"), JSON.stringify(idx, null, 1));
      return send(res, 201, { ok: true, asset: entry, budget: bud });
    }
    if (p === "/api/assets" && m === "DELETE") {
      const idx = readRootJson("assets/asset-index.json", { version: 1, assets: [] }), a = idx.assets.find((x) => x.path === q.get("path")); if (!a) return send(res, 404, { ok: false });
      try { fs.unlinkSync(path.join(ROOT, a.path)); } catch {} idx.assets = idx.assets.filter((x) => x !== a); fs.writeFileSync(path.join(ROOT, "assets/asset-index.json"), JSON.stringify(idx, null, 1)); return send(res, 200, { ok: true });
    }
    // ---- voices: which lines are baked, and a one-at-a-time Kokoro bake of the GM's edited lines (the game falls back to speechSynthesis for the rest)
    if (p === "/api/voices" && m === "GET") {
      const idx = readRootJson("assets/audio/voices/index.json", null), py = spawnSync("python3", ["-c", "import kokoro, soundfile, numpy"], { encoding: "utf8" }).status === 0, ff = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" }).status === 0;
      return send(res, 200, { ok: true, kokoro: py && ff, python: py, ffmpeg: ff, baking, clipCount: idx ? idx.clipCount : 0, pendingCount: idx ? idx.pendingCount : 0, clips: idx ? Object.keys(idx.clips || {}) : [], pending: idx ? Object.keys(idx.pending || {}) : [] });
    }
    if (p === "/api/voices/bake" && m === "POST") {
      if (baking) return send(res, 409, { ok: false, reason: "A bake is already running." });
      const only = body.only == null || body.only === "" ? null : String(body.only), limit = body.limit == null ? 0 : Number(body.limit);
      if (only && !["chief", "sofia", "suspect"].includes(only)) return send(res, 400, { ok: false, reason: "only" });
      if (!Number.isInteger(limit) || limit < 0 || limit > 500) return send(res, 400, { ok: false, reason: "limit" });
      const ov = body.overrides && typeof body.overrides === "object" ? body.overrides : {}, cs = body.cast && typeof body.cast === "object" ? body.cast : {};
      const fOv = file("bake-overrides.json"), fCs = file("bake-cast.json"); fs.writeFileSync(fOv, JSON.stringify(ov)); fs.writeFileSync(fCs, JSON.stringify(cs));
      const args = [opts.bakeScript || path.join(ROOT, "scripts/generate-voice-clips.mjs"), "--overrides", fOv, "--cast", fCs]; if (only) args.push("--only", only); if (limit) args.push("--limit", String(limit)); if (body.force) args.push("--force");
      baking = true;
      return await new Promise((resolve) => {
        let out = "", done = false; const child = spawn(process.execPath, args, { cwd: ROOT }), kill = setTimeout(() => { try { child.kill(); } catch {} }, 9 * 60 * 1000);
        const fin = (code) => { if (done) return; done = true; clearTimeout(kill); baking = false; const idx = readRootJson("assets/audio/voices/index.json", {}); resolve(send(res, 200, { ok: code === 0, kokoro: !!idx.kokoro, clipCount: idx.clipCount || 0, pendingCount: idx.pendingCount || 0, log: out.split("\n").filter(Boolean).slice(-8).join("\n") })); };
        child.stdout.on("data", (d) => { out += d; }); child.stderr.on("data", (d) => { out += d; }); child.on("error", () => fin(1)); child.on("close", fin);
      });
    }
    if (p === "/api/plots" && m === "GET") return send(res, 200, { ok: true, ...plotsDoc() });
    if (p === "/api/plots" && m === "PUT") {
      const ps = Array.isArray(body.plots) ? body.plots.filter((x) => PE.validate(x).ok) : [], sy = Array.isArray(body.syndicates) ? body.syndicates.filter((x) => x && /^[a-z0-9-]{2,40}$/.test(x.id || "")) : [];
      writeJson("plots.json", { plots: ps, syndicates: sy }); return send(res, 200, { ok: true, plots: ps.length, rejected: (body.plots || []).length - ps.length });
    }
    return send(res, 404, { ok: false });
  }

  // ---- static files: the game and the GM Suite, never the data folder, the server itself, dotfiles or the git folder
  const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json", ".txt": "text/plain" };
  function serveStatic(req, res, url) {
    let rel; try { rel = decodeURIComponent(url.pathname); } catch { return send(res, 400, "bad path"); }
    if (rel.endsWith("/")) rel += "index.html";
    const full = path.resolve(ROOT, "." + rel);
    if (!full.startsWith(ROOT + path.sep)) return send(res, 403, "no");
    const part = path.relative(ROOT, full).split(path.sep);
    if (part.some((x) => x.startsWith(".")) || part[0] === "gm-data" || part[0] === "node_modules" || path.relative(ROOT, full) === path.join("gm-suite", "server.mjs") || path.resolve(DATA) === path.resolve(full).slice(0, path.resolve(DATA).length)) return send(res, 404, "not found");
    fs.stat(full, (e, st) => {
      if (e || !st.isFile()) return send(res, 404, "not found");
      res.writeHead(200, { "Content-Type": MIME[path.extname(full).toLowerCase()] || "application/octet-stream", "Content-Length": st.size, "X-Content-Type-Options": "nosniff" });
      fs.createReadStream(full).pipe(res);
    });
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://x");
      if (url.pathname.startsWith("/api/")) return await api(req, res, url);
      if (req.method !== "GET" && req.method !== "HEAD") return send(res, 405, "no");
      return serveStatic(req, res, url);
    } catch (e) { try { send(res, 500, { ok: false, reason: "server" }); } catch {} }
  });
  return { server, firstRun, dataDir: DATA };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.MA_GM_PORT || 8787), host = process.env.MA_GM_HOST || "127.0.0.1";
  const { server, firstRun, dataDir } = createServer();
  server.listen(port, host, () => {
    console.log(`Midnight Agency companion server on http://${host === "0.0.0.0" ? "localhost" : host}:${port}/gm-suite/midnight-agency-backend.html  (data: ${dataDir})`);
    if (firstRun) console.log(`First run. GM login (shown once, change it in the GM Suite):\n  userName: ${firstRun.userName}\n  passCode: ${firstRun.passCode}\n  clearance key: ${firstRun.clearanceKey}`);
  });
}
