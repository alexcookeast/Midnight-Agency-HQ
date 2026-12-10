#!/usr/bin/env node
/* Midnight Agency - on-demand voice clip generator (Wave 17).
 *   node scripts/generate-voice-clips.mjs [--force] [--only sofia|chief|suspect] [--limit N] [--dry-run] [--overrides file.json] [--cast file.json]
 * Reads the editable catalog (js/dialogue-data.js, js/suspect-quips.js), looks every line up in the locked voice cast (js/voice-cast.js)
 * and renders it with Kokoro into assets/audio/voices/<role>/<key>.mp3 (mono, loudness-normalised, ~32 kbps). It ALWAYS writes
 * assets/audio/voices/index.json (the lookup the game uses), even when Kokoro is missing: clips that are not baked yet stay "pending",
 * and the game plays them through speechSynthesis with the "Comms Down" cue instead. Rebuild sw-manifest.json after generating clips. */
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(root, "assets/audio/voices");
const require = createRequire(import.meta.url);
globalThis.window = globalThis;
// --overrides <file>: the GM Suite's edited lines ({scripts,pools}); --cast <file>: its voice settings ({roles:{chief:{voice:{...}}}}). Both go in through the same
// localStorage keys the browser uses, so the catalog and voice cast read them exactly as the game does.
{
  const a = process.argv.slice(2), val = (n) => { const i = a.indexOf("--" + n); return i >= 0 ? a[i + 1] : null; };
  const mem = {}, rd = (f) => (f && fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null);
  const ov = rd(val("overrides")), cs = rd(val("cast"));
  if (ov) mem["midnight_agency_dialogue_v1"] = ov; if (cs) mem["midnight_agency_cast_v1"] = cs;
  globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem() {}, removeItem() {} };
  require(path.join(root, "js/cast-store.js"));
}
const Dialogue = require(path.join(root, "js/dialogue-data.js"));
const Quips = require(path.join(root, "js/suspect-quips.js"));
const Cast = require(path.join(root, "js/voice-cast.js"));
const VP = require(path.join(root, "js/voice-player.js"));
const WF = (() => { try { require(path.join(root, "js/world-factbook.js")); return globalThis.WorldFactbook; } catch { return null; } })();

const args = process.argv.slice(2), flag = (n) => args.includes("--" + n), opt = (n) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : null; };
const only = opt("only"), limit = Number(opt("limit")) || Infinity, force = flag("force"), dry = flag("dry-run");

// ---- build the full line list (same keys the runtime computes)
const lines = new Map();
function add(role, lang, text, extra = {}) {
  const profile = Cast.profileFor(role, lang, extra.suspectId || "x"); if (!text) return;
  const bakedLang = role === "suspect" && !profile.native ? "en" : lang, bakedText = role === "suspect" && !profile.native && extra.altText ? extra.altText : text;
  const key = VP.clipKey(role, bakedLang, bakedText); if (lines.has(key)) return;
  lines.set(key, { key, role, lang: bakedLang, text: bakedText, voice: profile.voice, kLang: profile.kLang, speed: profile.speed, file: `${role}/${key}.mp3` });
}
const SO = Dialogue.SOFIA, CH = Dialogue.CHIEF, G = Dialogue.GENERIC;
SO.spotted.forEach((t) => add("sofia", "en", t));
Object.values(CH).forEach((arr) => arr.forEach((t) => add("chief", "en", t)));
Object.entries(Dialogue.SCRIPTS).forEach(([k, t]) => { if (!/\{\w+\}/.test(t)) add(k.startsWith("chief") ? "chief" : "sofia", "en", t); });   // Wave 18 scripts; lines with a {name}/{rank}/{first} gap are spoken live
G.nudge.forEach((t) => add("sofia", "en", t));                                    // city-free banter
const cityOf = (id) => ((WF && WF.PLACES.filter((p) => p.id === id)[0]) || {}).city || id;
for (const [id, info] of Object.entries(Dialogue.CITIES)) {
  for (const k of ["atmosphere", "memory", "delicacy"]) for (const t of G[k]) add("sofia", "en", Dialogue.fill(t, { city: cityOf(id), food: info.food, sight: info.sight, memory: info.memory }));
}
for (const pool of Object.values(Quips.QUIPS)) for (const q of pool) add("suspect", q.lang, q.native, { altText: q.en });

let todo = [...lines.values()].filter((l) => !only || l.role === only);
const have = (l) => fs.existsSync(path.join(OUT, l.file));
const need = todo.filter((l) => force || !have(l)).slice(0, limit);

// ---- is Kokoro usable?
function kokoroReady() {
  const r = spawnSync("python3", ["-c", "import kokoro, soundfile, numpy"], { encoding: "utf8" });
  return r.status === 0;
}
const ff = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" }).status === 0;
let kokoro = !dry && need.length > 0 && kokoroReady() && ff;
let rendered = 0;
if (dry) console.log(`[dry-run] ${todo.length} lines in catalog, ${need.length} would be rendered.`);
else if (need.length && !kokoro) {
  console.warn([
    "", "Kokoro is not available here, so no audio clips were rendered. The lookup index is still written; the game will speak these",
    "lines through speechSynthesis with the 'Comms Down' static cue until you bake them. To bake clips on a machine with Python 3.10+:",
    "  1. pip install kokoro soundfile numpy        (downloads the Kokoro-82M model on first run)",
    "  2. install espeak-ng  (apt install espeak-ng | brew install espeak-ng)" + (ff ? "" : "  and  ffmpeg  (missing here too)"),
    "  3. node scripts/generate-voice-clips.mjs     (add --force to re-render, --only sofia|chief|suspect to limit)",
    "  4. node scripts/build-sw-manifest.mjs so the clips are cached offline", ""].join("\n"));
}
if (kokoro) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kokoro-"));
  const r = spawnSync("python3", [path.join(root, "scripts/kokoro_render.py"), tmp], { input: JSON.stringify(need), encoding: "utf8", maxBuffer: 1 << 26 });
  if (r.status !== 0) console.warn("Kokoro render failed:\n" + (r.stderr || "").split("\n").slice(-6).join("\n"));
  for (const l of need) {
    const wav = path.join(tmp, l.key + ".wav"); if (!fs.existsSync(wav)) continue;
    fs.mkdirSync(path.join(OUT, l.role), { recursive: true });
    // mono, 24 kHz, loudness-normalised, light trim of silence, ~32 kbps mp3 (a 3 s line is about 12 KB)
    const e = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", wav, "-af", "silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-18:TP=-2:LRA=9", "-ac", "1", "-ar", "24000", "-b:a", "32k", path.join(OUT, l.file)]);
    if (e.status === 0) rendered += 1;
  }
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---- lookup index (always written)
if (!dry) {
  fs.mkdirSync(OUT, { recursive: true });
  const clips = {}, pending = {}; let bytes = 0;
  for (const l of lines.values()) {
    if (have(l)) { const sz = fs.statSync(path.join(OUT, l.file)).size; bytes += sz; clips[l.key] = { file: l.file, bytes: sz }; }
    else pending[l.key] = { role: l.role, lang: l.lang, voice: l.voice, text: l.text };
  }
  const index = { version: 1, generatedAt: new Date().toISOString(), kokoro: kokoro, totalBytes: bytes, clipCount: Object.keys(clips).length, pendingCount: Object.keys(pending).length, clips, pending };
  fs.writeFileSync(path.join(OUT, "index.json"), JSON.stringify(index, null, 1) + "\n");
  console.log(`index.json: ${index.clipCount} clips baked (${(bytes / 1048576).toFixed(2)} MB), ${index.pendingCount} pending, ${rendered} rendered this run.`);
}
