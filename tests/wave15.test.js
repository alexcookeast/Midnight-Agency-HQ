// node tests/wave15.test.js (repo root): Wave 15 - procedural music moods, crossfade, sting, radar-ping chime
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
// --- a minimal fake Web Audio graph that records what gets built
const rec = { osc: 0, bursts: 0, gains: [] };
function param(v) { return { value: v || 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, cancelScheduledValues() {}, setTargetAtTime(x) { this.value = x; } }; }
class FakeCtx {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = "running"; this.destination = {}; }
  createGain() { const g = { gain: param(1), connect() { return g; } }; rec.gains.push(g); return g; }
  createOscillator() { rec.osc++; return { type: "", frequency: param(), connect() {}, start() {}, stop() {} }; }
  createBuffer(c, len) { return { getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { rec.bursts++; return { buffer: null, connect() {}, start() {} }; }
  createBiquadFilter() { return { type: "", frequency: param(), connect() {} }; }
  resume() {}
}
global.AudioContext = FakeCtx;
vm.runInThisContext(fs.readFileSync("js/ambience.js", "utf8"), { filename: "ambience.js" });
const A = global.Ambience;

// ---- 1. mood table and pure mapping
ok(["investigate", "pursuit", "cold", "solved"].every(m => A.MOOD_NAMES.indexOf(m) >= 0), "four moods exist");
ok(A.moodFor({}) === "investigate" && A.moodFor() === "investigate", "default mood is investigation");
ok(A.moodFor({ hot: true }) === "pursuit" && A.moodFor({ counter: true }) === "pursuit" && A.moodFor({ finale: true }) === "pursuit", "hot pins, counter-attacks and the Move In finale are pursuit");
ok(A.moodFor({ reading: true, hot: true }) === "investigate" && A.moodFor({ reading: true, counter: true }) === "pursuit", "reading the Factbook or Dossier is investigation, but a counter-attack still wins");
ok(A.moodFor({ cold: true }) === "cold" && A.moodFor({ cold: true, hot: true }) === "pursuit", "cold only when nothing is hot");
ok(A.moodFor({ solved: true, hot: true, counter: true }) === "solved", "a caught suspect always wins");
const inv = A.moodPlan("investigate"), pur = A.moodPlan("pursuit"), cold = A.moodPlan("cold"), sol = A.moodPlan("solved");
ok(pur.bpm > inv.bpm && inv.bpm > cold.bpm, "pursuit is faster and tighter than investigation, cold is the slowest (" + [pur.bpm, inv.bpm, cold.bpm] + ")");
ok(pur.layers.drums > inv.layers.drums && cold.layers.drums === 0 && cold.layers.lead === 0 && cold.layers.pad > inv.layers.pad, "cold drops the drums and leans on a quiet pad");
ok(sol.layers.pad === 1 && sol.layers.lead > 0, "solved is warm: held chord plus a lead");
ok(A.moodPlan("nope").name === "investigate", "unknown moods fall back");
// ---- 2. engine behaviour on the fake graph
ok(A.mood() === "investigate", "starts in investigation");
A.setEnabled(true); A.setMusic(true); A.unlock();
const gainsBefore = rec.gains.length; ok(A.state().musicRunning && rec.osc > 0, "the underscore runs with no audio files, only oscillators");
ok(A.setMood("pursuit") === "pursuit" && A.state().mood === "pursuit", "setMood switches");
ok(A.setMood("bogus") === "pursuit", "an unknown mood is ignored");
const osc0 = rec.osc; A.setMood("cold"); ok(A.state().mood === "cold", "cold trail mood");
const o1 = rec.osc; A.setMood("solved"); ok(rec.osc - o1 >= 8, "the CAUGHT sting plays a rising arpeggio and a held chord (" + (rec.osc - o1) + " voices)");
A.setMood("investigate"); ok(A.mood() === "investigate", "and settles back to investigation");
// muted / music off: no sting voices, no scheduler
A.setMusic(false); const o2 = rec.osc; A.setMood("solved"); ok(rec.osc === o2 && !A.state().musicRunning, "music off: moods still track but nothing is synthesised");
A.setMusic(true); A.setEnabled(false); const o3 = rec.osc; A.setMood("pursuit"); A.setMood("solved"); ok(rec.osc === o3, "sound off: silent");
ok(A.volumes().music <= 0.6 && A.LEVEL.music <= 0.12, "the music sits well under voices and effects (music level " + A.LEVEL.music + ")");
ok(A.enter({ id: "ny", city: "New York", lat: 40.7, lon: -74, isHub: true, sceneType: "harbor" }) === "sea", "city ambience still works alongside the mood layers"); A.leave();
// ---- 3. radar-ping chime exists and is a short pleasant sine ping
const sfxSrc = fs.readFileSync("js/comms-audio.js", "utf8");
ok(/kind === "lock"/.test(sfxSrc), "CommsAudio has a lock chime");
vm.runInThisContext(sfxSrc, { filename: "comms-audio.js" });
const before = rec.osc; global.CommsAudio.sfx("lock"); ok(rec.osc - before === 3, "radar ping = two notes plus a soft echo (" + (rec.osc - before) + ")");
console.log("wave15 OK - " + n + " checks");
