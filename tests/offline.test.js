// Run from the repo root:  node tests/offline.test.js   (service worker + offline manifest)
const fs = require("fs"), path = require("path"), vm = require("vm"), crypto = require("crypto"), assert = require("assert");
const root = path.resolve(__dirname, ".."); let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const man = JSON.parse(fs.readFileSync(path.join(root, "sw-manifest.json"), "utf8")); const set = new Set(man.files);

// ---- the manifest is current: same recipe as scripts/build-sw-manifest.mjs
const h = crypto.createHash("sha1"); for (const f of man.files) { ok(fs.existsSync(path.join(root, f)), "listed file exists: " + f); if (f !== "js/dialogue-published.js") { const b = fs.readFileSync(path.join(root, f)); h.update(f).update(/\.(html|js|mjs|css|json|svg|txt|webmanifest)$/i.test(f) ? Buffer.from(b.toString("latin1").replace(/\r\n/g, "\n"), "latin1") : b); }; }
ok(h.digest("hex").slice(0, 12) === man.version, "sw-manifest.json is stale: run  node scripts/build-sw-manifest.mjs");
ok(man.count === man.files.length && man.files.length > 50, "count matches");

// ---- every local file a page or script asks for ships in the cache
const pages = fs.readdirSync(root).filter(f => /\.html$/.test(f)).concat(fs.readdirSync(path.join(root, "gm-suite")).filter(f => /\.html$/.test(f)).map(f => "gm-suite/" + f));
const skipExt = /^(https?:|data:|mailto:|#|\/\/|javascript:)/;
for (const pg of pages) {
  const html = fs.readFileSync(path.join(root, pg), "utf8"), dir = path.dirname(pg); let m; const re = /(?:src|href)=["']([^"'#?]+)(?:[?#][^"']*)?["']/g;
  while ((m = re.exec(html))) { const ref = m[1]; if (skipExt.test(ref) || /^\s*$/.test(ref) || !/\.(js|css|json|svg|png|jpe?g|webp|ico|woff2?|mp3|ogg|html)$/i.test(ref)) continue;
    const rel = path.posix.normalize(path.posix.join(dir === "." ? "" : dir, ref)); if (!fs.existsSync(path.join(root, rel))) continue;   // dead links are not an offline problem
    ok(set.has(rel), pg + " uses " + rel + " but the offline cache does not include it"); }
}
for (const must of ["index.html", "midnight-agency-passcode.html", "player-dashboard.html", "gm-suite/midnight-agency-backend.html", "gm-suite/character-generator.js", "js/character-store.js", "js/factbook-links.js", "data/factbook-links.json", "js/offline.js", "css/command-desk.css", "assets/sketch-parts/manifest.json"]) ok(set.has(must), "core file cached: " + must);
// data files the scripts fetch by literal name
for (const js of fs.readdirSync(path.join(root, "js"))) { const t = fs.readFileSync(path.join(root, "js", js), "utf8"); let m; const re = /["'](data\/[A-Za-z0-9_\/.-]+\.json)["']/g; while ((m = re.exec(t))) if (fs.existsSync(path.join(root, m[1]))) ok(set.has(m[1]), "js/" + js + " fetches " + m[1] + " which must be cached"); }
ok(!man.files.some(f => /(^|\/)[._]|\.md$/.test(f)), "no dotfiles / notes / templates in the cache list"); ok(man.bytes < 45 * 1048576, "cache stays small enough for a tablet (hard stop 45 MB, raised for the Wave 44 music): " + (man.bytes / 1048576).toFixed(1) + " MB");
{ const base = JSON.parse(fs.readFileSync(path.join(root, "scripts/offline-size.json"), "utf8"));
  console.log("offline download:", man.bytes.toLocaleString("en-US"), "bytes, baseline", base.bytes.toLocaleString("en-US"));
  if (man.bytes - base.bytes > base.jumpBytes) console.warn("WARNING: offline download grew " + ((man.bytes - base.bytes) / 1048576).toFixed(2) + " MB past the baseline"); }
for (const out of ["data/world-factbook.min.json", "data/recurring-suspects.json", "gm-suite/server.mjs", "tablet-test.html", "tripwire-lab.html"]) ok(!set.has(out), "not precached for players: " + out);
ok(!man.files.some(f => f.startsWith("lab/") || f.startsWith("tests/")), "no lab or test files precached");
ok(/serviceWorker/.test(fs.readFileSync(path.join(root, "js/offline.js"), "utf8")), "offline.js registers the worker");
for (const pg of ["index.html", "midnight-agency-passcode.html", "player-dashboard.html", "gm-suite/midnight-agency-backend.html"]) ok(/offline\.js/.test(fs.readFileSync(path.join(root, pg), "utf8")), pg + " loads offline.js");

// ---- the worker itself, simulated
(async () => {
  const listeners = {}, cachesData = {}, fetched = [], netDown = { v: false };
  const mkCache = name => ({ add: async u => { const r = await netFetch({ url: "http://x/" + u, method: "GET" }); if (!r.ok) throw new Error("bad"); (cachesData[name] = cachesData[name] || {})[u] = r; }, addAll: async us => { for (const u of us) await mkCache(name).add(u); }, put: async (req, res) => { (cachesData[name] = cachesData[name] || {})[new URL(req.url).pathname.replace(/^\//, "")] = res; } });
  async function netFetch(req) { let u = typeof req === "string" ? req : req.url; if (!/^https?:/.test(u)) u = "http://x/" + u; fetched.push(u); if (netDown.v) throw new Error("offline"); const p = new URL(u).pathname.replace(/^\//, ""); if (p === "sw-manifest.json") return { ok: true, json: async () => man }; if (p === "gone.js") return { ok: false }; return { ok: true, type: "basic", clone() { return this; }, body: p }; }
  const self_ = { addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} }, location: { origin: "http://x" } };
  const ctx = { self: self_, fetch: netFetch, URL, Promise, Response: { error: () => ({ error: true }) }, caches: {
    open: async n => mkCache(n), keys: async () => Object.keys(cachesData), delete: async k => { delete cachesData[k]; return true; },
    match: async (req, o) => { const u = typeof req === "string" ? req : new URL(req.url).pathname.replace(/^\//, ""); for (const c of Object.values(cachesData)) if (c[u]) return c[u]; return undefined; } } };
  vm.runInNewContext(fs.readFileSync(path.join(root, "sw.js"), "utf8"), ctx);
  let waited; listeners.install({ waitUntil: p => { waited = p; } }); await waited;
  const cn = Object.keys(cachesData); ok(cn.length === 1 && cn[0] === "ma-offline-" + man.version, "install fills one versioned cache: " + cn);
  ok(man.files.every(f => cachesData[cn[0]][f]), "install cached every manifest file");
  // activate removes old caches
  cachesData["ma-offline-old"] = { a: 1 }; cachesData["tablet-check-v1"] = { a: 1 }; cachesData["someone-elses"] = { a: 1 };
  listeners.activate({ waitUntil: p => { waited = p; } }); await waited; ok(!cachesData["ma-offline-old"] && !cachesData["tablet-check-v1"] && cachesData["someone-elses"] && cachesData[cn[0]], "activate prunes only our old caches");
  // fetch: cache first, ignoring ?dev=1, with the network down
  const ask = async (url, mode) => { let res; listeners.fetch({ request: { url: "http://x/" + url, method: "GET", mode: mode || "no-cors" }, respondWith: p => { res = p; } }); return res === undefined ? "PASSED_THROUGH" : await res; };
  netDown.v = true; fetched.length = 0;
  for (const f of ["player-dashboard.html", "js/command-desk.js", "data/factbook-links.json", "gm-suite/character-generator.js"]) { const r = await ask(f); ok(r && r.body === f, "offline answer for " + f); }
  ok(fetched.length === 0, "cache hits never touch the network");
  ok((await ask("player-dashboard.html?dev=1&speed=30")).body === "player-dashboard.html", "query strings still hit the cached page");
  ok((await ask("not-cached-page.html", "navigate")).body === "index.html", "an unknown page while offline shows the home page, not a browser error");
  ok((await ask("missing.png")).error === true, "an unknown file while offline fails cleanly");
  ok((await ask("sw.js")) === "PASSED_THROUGH" && (await ask("sw-manifest.json")) === "PASSED_THROUGH", "worker and manifest are never served from the cache");
  { let r; listeners.fetch({ request: { url: "https://fonts.googleapis.com/css", method: "GET" }, respondWith: p => { r = p; } }); ok(r === undefined, "other websites pass straight through"); }
  { let r; listeners.fetch({ request: { url: "http://x/js/command-desk.js", method: "POST" }, respondWith: p => { r = p; } }); ok(r === undefined, "only GET is handled"); }
  netDown.v = false; const live = await ask("brand-new.js"); ok(live.body === "brand-new.js" && cachesData[cn[0]]["brand-new.js"], "online: a new same-site file is fetched and kept for next time");
  netDown.v = true; ok((await ask("brand-new.js")).body === "brand-new.js", "...and then works offline");
  // a bad file during install does not stop the rest
  for (const k of Object.keys(cachesData)) delete cachesData[k]; netDown.v = false; const bad = JSON.parse(JSON.stringify(man)); bad.files.splice(3, 0, "gone.js"); man.files.splice(3, 0, "gone.js");
  listeners.install({ waitUntil: p => { waited = p; } }); await waited; man.files.splice(3, 1);
  ok(!cachesData[cn[0]]["gone.js"] && cachesData[cn[0]]["index.html"] && cachesData[cn[0]]["js/character-store.js"], "one missing file does not block the others");
  console.log("offline: " + n + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
