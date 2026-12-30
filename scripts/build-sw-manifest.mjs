// Builds sw-manifest.json: every local file the game needs to play with no internet, plus a version that changes whenever
// any of them changes (so tablets pick up updates). Run after changing game files:  node scripts/build-sw-manifest.mjs
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGES = ["index.html", "midnight-agency-passcode.html", "player-dashboard.html"];     // lab, preview and check pages are not precached
const DIRS = ["css", "js", "data", "assets", "gm-suite"];                       // everything inside these folders ships
try { execFileSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), "build-asset-index.mjs")], { cwd: path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), stdio: "ignore" }); } catch (e) {}   // refresh assets/*/index.json first so dropped-in photos are listed
const SKIP = /(^|\/)(\.|_)|\.md$|\.map$|\.DS_Store$/;                            // dotfiles, _template files, notes
// inside those folders, but no page a player opens ever asks for them
const EXCLUDE = new Set([
  "data/world-factbook.min.json",   // build output; the game reads factbook-index.json and data/countries/
  "data/recurring-suspects.json",   // not loaded by anything
  "gm-suite/server.mjs"             // the Node server, not a browser file
]);
async function walk(dir, out) {
  for (const e of await fs.readdir(path.join(root, dir), { withFileTypes: true })) {
    const rel = dir + "/" + e.name;
    if (SKIP.test(rel) || EXCLUDE.has(rel)) continue;
    if (e.isDirectory()) await walk(rel, out); else out.push(rel);
  }
}
const files = [];
for (const p of PAGES) { try { await fs.access(path.join(root, p)); files.push(p); } catch (e) {} }
for (const d of DIRS) await walk(d, files);
files.sort();
const h = crypto.createHash("sha1");
let bytes = 0;
for (const f of files) { if (f === "js/dialogue-published.js") continue; const b = await fs.readFile(path.join(root, f)); bytes += b.length; h.update(f).update(/\.(html|js|mjs|css|json|svg|txt|webmanifest)$/i.test(f) ? Buffer.from(b.toString("latin1").replace(/\r\n/g, "\n"), "latin1") : b); }   // line endings never change the version (Windows autocrlf checkouts)
let previous = 0;
try { previous = JSON.parse(await fs.readFile(path.join(root, "sw-manifest.json"), "utf8")).bytes; } catch (e) {}
const manifest = { version: h.digest("hex").slice(0, 12), count: files.length, bytes, files };
await fs.writeFile(path.join(root, "sw-manifest.json"), JSON.stringify(manifest));
console.log("sw-manifest.json:", files.length, "files,", (bytes / 1048576).toFixed(1), "MB, version", manifest.version);

// Size is tracked, not capped. scripts/offline-size.json holds the accepted total; a jump past it is called out.
//   node scripts/build-sw-manifest.mjs --accept-size     records the new total as the baseline
const basePath = path.join(root, "scripts/offline-size.json");
const mb = n => (n / 1048576).toFixed(2) + " MB", signed = n => (n < 0 ? "-" : "+") + Math.abs(n).toLocaleString("en-US");
if (process.argv.includes("--accept-size")) await fs.writeFile(basePath, JSON.stringify({ bytes, jumpBytes: 1048576 }) + "\n");
const base = JSON.parse(await fs.readFile(basePath, "utf8"));
console.log("download size:", bytes.toLocaleString("en-US"), "bytes (" + mb(bytes) + "); since last build", signed(bytes - previous), "; since baseline", signed(bytes - base.bytes));
if (bytes - base.bytes > base.jumpBytes) console.warn("WARNING: the offline download jumped by " + mb(bytes - base.bytes) + ". Check what was added; if it is meant, run again with --accept-size.");
