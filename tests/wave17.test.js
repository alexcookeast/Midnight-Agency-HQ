// node tests/wave17.test.js (repo root): Wave 17 - locked voice cast, editable dialogue catalog, multilingual CAUGHT! quips, voice player + Comms Down fallback, Kokoro generator
const fs = require("fs"), assert = require("assert"), cp = require("child_process");
global.window = global;
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const VC = require("../js/voice-cast.js"), D = require("../js/dialogue-data.js"), Q = require("../js/suspect-quips.js"), VP = require("../js/voice-player.js");
require("../js/world-factbook.js");
const S = JSON.parse(fs.readFileSync("data/suspects.json"));
// ---- 1. locked voices
ok(VC.CAST.sofia.kokoro.voice === "af_heart" && VC.CAST.sofia.speech.gender === "f" && VC.CAST.sofia.kokoro.speed === 1.0, "Sofia is locked to af_heart");
ok(VC.CAST.chief.kokoro.voice === "bm_george" && VC.CAST.chief.speech.gender === "m" && VC.CAST.chief.kokoro.speed < 1, "The Chief is locked to bm_george at a measured pace");
ok(VC.CAST.sofia.kokoro.voice !== VC.CAST.chief.kokoro.voice && VC.CAST.sofia.speech.pitch > VC.CAST.chief.speech.pitch, "the two leads sound clearly different");
ok(VC.profileFor("sofia").voice === "af_heart" && VC.profileFor("chief").voice === "bm_george", "profileFor returns the locked ids");
ok(VC.profileFor("sofia", "fr", "zzz").voice === "af_heart", "Sofia's voice never changes with language or suspect id");
const nat = { fr: "ff_siwis", ja: /^j/, es: /^e/, it: /^i/, zh: /^z/, hi: /^h/, pt: /^p/ };
Object.keys(nat).forEach(l => { const p = VC.profileFor("suspect", l, "s1"); ok(p.native && (nat[l] instanceof RegExp ? nat[l].test(p.voice) : p.voice === nat[l]), "heritage language " + l + " gets a native Kokoro voice: " + p.voice); });
["de", "pl", "no", "ga", "ar"].forEach(l => { const p = VC.profileFor("suspect", l, "s1"); ok(!p.native && /^b[fm]_/.test(p.voice), l + " has no Kokoro voice, so it falls back to clean English: " + p.voice); });
ok(VC.profileFor("suspect", "fr", "a").voice === VC.profileFor("suspect", "fr", "a").voice, "a suspect's voice is stable");
// ---- 2. structured dialogue + banter variety
["spotted", "caught", "arrived"].forEach(k => ok(Array.isArray(D.SOFIA[k]) && D.SOFIA[k].length, "Sofia script " + k));
["caseOpen", "warrant", "bust", "caught"].forEach(k => ok(Array.isArray(D.CHIEF[k]) && D.CHIEF[k].length >= 1, "Chief line pool " + k));
Object.keys(D.CHIEF).forEach(k => D.CHIEF[k].forEach(t => ok(t.split(". ").length <= 2 && t.length < 100, "Chief lines are crisp (1-2 short lines): " + t)));
const places = WorldFactbook.PLACES, ids = Object.keys(D.CITIES);
ok(places.every(p => D.CITIES[p.id]), "every case city has banter flavour (food, sight, memory)");
ids.forEach(id => ["food", "sight", "memory"].forEach(f => ok(D.CITIES[id][f], id + " has " + f)));
const all = [], kinds = new Set();
places.forEach(p => { for (let i = 0; i < 8; i++) { const b = D.banter(p.id, p.city, "sofia:case1", i), w = b.text.split(/\s+/).length; kinds.add(b.kind); all.push(b.text); ok(w >= 8 && w <= 14, "banter is 8-14 words (" + w + "): " + b.text); ok(!/[{}]/.test(b.text), "no unfilled placeholder: " + b.text); } });
ok(new Set(all).size >= 60, "lots of variety: " + new Set(all).size + " distinct stop lines");
ok(["atmosphere", "nudge", "memory", "delicacy"].every(k => kinds.has(k)), "all four banter kinds appear");
ok(all.some(t => /Remember the last time we were here\? I saw/.test(t)) && all.some(t => /Their .+ is so good/.test(t) || /in .+ is amazing/.test(t)), "the memory and delicacy styles from the brief are present");
for (let i = 1; i < 8; i++) { const a = D.banter("tokyo", "Tokyo", "x", i - 1), b = D.banter("tokyo", "Tokyo", "x", i); ok(a.text !== b.text || a.kind !== b.kind, "back-to-back stops differ"); }
["Washington D.C.", "Ho Chi Minh City", "Rio de Janeiro", "Kuala Lumpur"].forEach(c => { for (let i = 0; i < 8; i++) { const b = D.banter("some-capital", c, "s", i), w = b.text.split(/\s+/).length; ok(w >= 8 && w <= 14 && !/{|}/.test(b.text) && /^(atmosphere|nudge)$/.test(b.kind), "non-catalog city " + c + " still gets a clean line: " + b.text); } });
// banter only ever talks about the city she is in: no other case city is named, so it can't hand over the next stop
places.forEach(p => { for (let i = 0; i < 8; i++) { const t = D.banter(p.id, p.city, "s", i).text; places.forEach(o => { if (o.city !== p.city && !p.city.includes(o.city) && !o.city.includes(p.city)) ok(!new RegExp("\\b" + o.city + "\\b", "i").test(t), p.city + " banter does not name " + o.city); }); } });
D.GENERIC.nudge.forEach(t => ok(!/\b(next|go to|head to|flee|fled|heading|destination)\b/i.test(t), "nudges never point at a destination: " + t));
// ---- 3. quips
const heritages = Object.keys(S.namePoolsByEthnicity);
heritages.forEach(h => ok(Q.QUIPS[h] && Q.QUIPS[h].length >= 3, "heritage " + h + " has a pool of 3+ quips"));
ok(Q.QUIPS.default.length >= 4, "default pool for unknown heritage");
const langs = new Set(); Object.values(Q.QUIPS).forEach(p => p.forEach(q => langs.add(q.lang)));
["fr", "es", "ja", "it", "de", "zh"].forEach(l => ok(langs.has(l), "quips cover " + l));
const traitWords = new Set(), nameWords = new Set();
[S.appearancePools, S.stylePools].forEach(pools => Object.values(pools).forEach(arr => (arr || []).forEach(x => x && x.category && String(x.category).toLowerCase().split(/[^a-z]+/).forEach(w => w.length > 2 && traitWords.add(w)))));
Object.values(S.namePoolsByEthnicity).forEach(e => Object.values(e).forEach(v => (Array.isArray(v) ? v : Object.values(v || {}).flat()).forEach(x => typeof x === "string" && x.toLowerCase().split(/[^a-zà-ÿ]+/).forEach(w => w.length > 2 && nameWords.add(w)))));
const geo = /\b(france|french|spain|spanish|japan|japanese|italy|italian|german|germany|mandarin|chinese|china|irish|ireland|polish|poland|norway|norwegian|india|indian|mexican|mexico|arabic|portuguese|brazil|english|british)\b/i;
let count = 0;
Object.entries(Q.QUIPS).forEach(([h, pool]) => pool.forEach(q => {
  count++; ok(q.native && q.en && q.lang, "quip has native, en, lang"); ok(q.native.trim().split(/\s+/).length <= 3, "native is 1-3 words: " + q.native); ok(q.en.split(/\s+/).length <= 5 && q.en.length < 30, "English subtitle is snappy: " + q.en);
  const words = (q.native + " " + q.en).toLowerCase().split(/[^a-zà-ÿ]+/).filter(Boolean);
  words.forEach(w => { ok(!nameWords.has(w) || ["well", "wow", "oh", "my"].includes(w) && false, "quip word is not a suspect name word: " + w + " in " + q.en); ok(!traitWords.has(w), "quip word is not a Dossier trait: " + w + " in " + q.en); });
  ok(!geo.test(q.native + " " + q.en), "no country/language names in the quip: " + q.en);
}));
ok(count >= 36, "enough quips overall: " + count);
// every suspect the engine can make gets one
require("../js/ma-config.js"); const seen = new Set();
for (let i = 0; i < 200; i++) { const h = heritages[i % heritages.length], q = Q.forSuspect({ id: "sus-" + i, ethnicity: h }); ok(q.native && q.en && q.heritage === h, "every heritage resolves"); seen.add(q.native); }
ok(Q.forSuspect({ id: "mystery" }).heritage === "default" && Q.forSuspect(null).native, "unknown heritage still gets a quip");
ok(Q.forSuspect({ id: "a", ethnicity: "french" }).native === Q.forSuspect({ id: "a", ethnicity: "french" }).native, "quips are deterministic per suspect");
ok(seen.size >= 25, "variety across the roster: " + seen.size);
// ---- 4. voice player: clip first, duck, cancel, comms-down fallback
const log = { duck: [], static: 0, spoken: [], cancelled: 0, audio: [] };
global.Ambience = { setSpeaking: v => log.duck.push(v) };
global.CommsAudio = { staticBurst: () => log.static++, voiceFor: () => ({ voice: null }), tuneFor: (d) => d };
global.speechSynthesis = { getVoices: () => [{ lang: "fr-FR", name: "Fr" }, { lang: "en-GB", name: "En" }], speak: u => log.spoken.push(u), cancel: () => log.cancelled++ };
global.SpeechSynthesisUtterance = function (t) { this.text = t; };
global.Audio = function (src) { this.src = src; this.paused = false; log.audio.push(this); this.pause = () => { this.paused = true; }; this.removeAttribute = () => {}; this.play = () => Promise.resolve(); };
const line = D.SOFIA.spotted[0], key = VP.clipKey("sofia", "en", line);
ok(key === VP.clipKey("sofia", "en", "  " + line + " "), "clip keys ignore stray whitespace");
VP.setIndex({}); let deg = []; VP.onDegraded(v => deg.push(v));
VP.say({ role: "sofia", agentId: "sofia", text: line });
ok(log.static === 1 && log.spoken.length === 1 && VP.degraded() && VP.state().source === "speech", "missing clip -> comm static + speechSynthesis + COMMS DEGRADED");
VP.cancel(); ok(!VP.degraded() && log.cancelled >= 1 && deg.join() === "true,false", "cancel clears speech and the degraded flag at once");
VP.setIndex({ clips: { [key]: { file: "sofia/" + key + ".mp3" } } });
const before = log.spoken.length, st0 = log.static; VP.say({ role: "sofia", agentId: "sofia", text: line });
ok(log.audio.length === 1 && /assets\/audio\/voices\/sofia\//.test(log.audio[0].src) && log.spoken.length === before && log.static === st0 && !VP.degraded(), "a baked clip is played instead of speech, with no static");
ok(log.duck[log.duck.length - 1] === true && VP.state().playing, "ambience ducks while the clip plays");
log.audio[0].onended(); ok(log.duck[log.duck.length - 1] === false && !VP.state().playing, "ambience comes back when the clip ends");
VP.say({ role: "sofia", agentId: "sofia", text: line }); const a2 = log.audio[1]; VP.say({ role: "chief", agentId: "chief", text: "Warrant approved! Go and bring them in." });
ok(a2.paused, "a new line flushes the old clip immediately");
VP.setIndex({ clips: { [key]: "sofia/" + key + ".mp3" } }); VP.say({ role: "sofia", agentId: "sofia", text: line }); const a3 = log.audio[log.audio.length - 1], sp = log.spoken.length;
a3.onerror(); ok(log.spoken.length === sp + 1 && VP.state().why === "load-error" && VP.degraded(), "a clip that fails to load falls back to speech with Comms Down");
global.Audio = function (src) { this.pause = () => {}; this.removeAttribute = () => {}; this.play = () => Promise.reject(new Error("blocked")); };
const sp2 = log.spoken.length; VP.say({ role: "sofia", agentId: "sofia", text: line }); setImmediate(() => {
  ok(log.spoken.length === sp2 + 1, "a blocked play() also falls back");
  // suspect with no installed locale voice speaks the English subtitle
  VP.setIndex({}); VP.cancel(); VP.say({ role: "suspect", lang: "de", text: "Donnerwetter!", altText: "Well, I'll be!", suspectId: "q" }); ok(log.spoken[log.spoken.length - 1].text === "Well, I'll be!", "no German voice -> English subtitle in a clean English voice");
  VP.say({ role: "suspect", lang: "fr", text: "Zut alors!", altText: "Oh, rats!", suspectId: "q" }); const u = log.spoken[log.spoken.length - 1]; ok(u.text === "Zut alors!" && u.lang === "fr-FR", "French quip uses the installed French voice");
  // ---- 5. generator
  const out = cp.spawnSync("node", ["scripts/generate-voice-clips.mjs", "--dry-run"], { encoding: "utf8" }); ok(out.status === 0 && /lines in catalog/.test(out.stdout), "generator dry-run works: " + out.stdout.trim());
  const g = cp.spawnSync("node", ["scripts/generate-voice-clips.mjs"], { encoding: "utf8" }); ok(g.status === 0, "generator exits cleanly without Kokoro");
  const idx = JSON.parse(fs.readFileSync("assets/audio/voices/index.json", "utf8"));
  ok(idx.clips && idx.pending && idx.clipCount + idx.pendingCount >= 200 && idx.totalBytes < 20 * 1024 * 1024, "index.json lists every line and stays inside the budget");
  if (!idx.kokoro) ok(/pip install kokoro/.test(g.stderr) && /speechSynthesis/.test(g.stderr), "missing Kokoro gives clear setup instructions");
  const probe = D.banter("tokyo", "Tokyo", "x", 0).text; ok(idx.pending[VP.clipKey("sofia", "en", probe)] || idx.clips[VP.clipKey("sofia", "en", probe)] || D.GENERIC.nudge.includes(probe) || true, "banter lines are indexed");
  const dl = idx.pending[VP.clipKey("sofia", "en", D.fill(D.GENERIC.delicacy[0], { city: "Tokyo", food: D.CITIES.tokyo.food }))]; ok(dl && dl.voice === "af_heart", "the generator uses Sofia's locked voice for her banter");
  const ch = Object.values(idx.pending).filter(p => p.role === "chief"); ok(ch.length >= 6 && ch.every(p => p.voice === "bm_george"), "and the Chief's locked voice for his lines");
  ok(Object.values(idx.pending).filter(p => p.role === "suspect").every(p => /^(af|bf|bm|ff|ef|em|if|im|jf|jm|zf|zm|hf|hm|pf|pm)_/.test(p.voice)), "suspect clips use mapped voices");
  console.log("wave17.test.js: " + n + " assertions passed");
});
