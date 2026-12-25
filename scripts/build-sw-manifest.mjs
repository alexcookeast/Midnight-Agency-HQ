// Builds sw-manifest.json: every local file the game needs to play with no internet, plus a version that changes whenever
// any of them changes (so tablets pick up updates). Run after changing game files:  node scripts/build-sw-manifest.mjs
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGES = ["index.html", "midnight-agency-passcode.html", "player-dashboard.html", "tablet-test.html", "tripwire-lab.html"];
const DIRS = ["css", "js", "data", "assets", "gm-suite"];                       // everything inside these folders ships
try { execFileSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), "build-asset-index.mjs")], { cwd: path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), stdio: "ignore" }); } catch (e) {}   // refresh assets/*/index.json first so dropped-in photos are listed
const SKIP = /(^|\/)(\.|_)|\.md$|\.map$|\.DS_Store$/;                            // dotfiles, _template files, notes
async function walk(dir, out) {
  for (const e of await fs.readdir(path.join(root, dir), { withFileTypes: true })) {
    const rel = dir + "/" + e.name;
    if (SKIP.test(rel)) continue;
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
const manifest = { version: h.digest("hex").slice(0, 12), count: files.length, bytes, files };
await fs.writeFile(path.join(root, "sw-manifest.json"), JSON.stringify(manifest));
console.log("sw-manifest.json:", files.length, "files,", (bytes / 1048576).toFixed(1), "MB, version", manifest.version);
