// Unit test for js/rive-hook.js + js/character-rig.js (Rive back end with a mock runtime).   node tests/rive-hook.test.js
const assert = require("assert"), fs = require("fs"), path = require("path"); let n = 0; const ok = (c, m) => { assert(c, m); n++; }; const root = path.resolve(__dirname, "..");
global.window = global; global.matchMedia = q => ({ matches: false });
let scripts = []; global.document = { head: { appendChild: s => { scripts.push(s); } }, createElement: () => ({}) };
const Hook = require("../js/rive-hook.js"); global.RiveHook = Hook; global.IsoTheme = { tokens: { teal: "T", ink: "I", top: "P", side: "S" } };
const Rig = require("../js/character-rig.js");
(async () => {
  // nothing registered = nothing fetched
  ok(await Hook.load() === null && scripts.length === 0, "with no rigs registered, load() makes no request");
  // local files only
  Hook.register({ a: "https://cdn.example/x.riv", b: "//cdn.example/x.riv", c: "http://x/y.riv", d: "data:text/plain,hi", e: "./assets/rive/sofia.riv", f: "blob:null/1234", g: "./assets/rive/readme.txt" });
  ok(!Hook.url("a") && !Hook.url("b") && !Hook.url("c") && !Hook.url("d") && !Hook.url("g"), "remote, protocol-relative, data and non-.riv URLs are refused");
  ok(Hook.url("e") === "./assets/rive/sofia.riv" && Hook.url("f") === "blob:null/1234", "local .riv paths and blob URLs are accepted");
  Hook.setDir("https://cdn.example/rive/"); ok(Hook.dir() === "./assets/rive/", "the runtime folder cannot be a remote URL");
  Hook.setDir("./lab/vendor/rive/"); ok(Hook.dir() === "./lab/vendor/rive/", "a local runtime folder is accepted");
  // runtime missing: script 404s, silent, stand-in stays
  const p = Hook.load(); ok(scripts.length === 1 && scripts[0].src === "./lab/vendor/rive/rive.js", "the runtime is requested from the local folder only"); scripts[0].onerror(); ok(await p === null, "a missing runtime resolves null, no error");
  // mock runtime
  const made = []; let wasm = "";
  global.rive = { RuntimeLoader: { setWasmUrl: u => { wasm = u; } }, Rive: function (o) { const self = this; this.o = o; this.paused = !o.autoplay; this.input = { name: "state", value: 0 }; this.stateMachineInputs = () => [this.input]; this.pause = () => { this.paused = true; }; this.play = () => { this.paused = false; }; this.cleanup = () => { this.dead = true; }; this.resizeDrawingSurfaceToCanvas = () => {}; made.push(this); setTimeout(() => o.onLoad(), 0); } };
  ok((await Hook.load()) === global.rive && wasm === "./lab/vendor/rive/rive.wasm", "wasm is pointed at the local folder");
  const canvas = { width: 400, height: 500, style: {}, getContext: () => ({ clearRect() {}, save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, fill() {}, stroke() {}, arc() {}, set strokeStyle(v) {}, set fillStyle(v) {}, set lineWidth(v) {}, set lineCap(v) {} }) };
  const rig = Rig.create(canvas, { rig: "e", reduced: false }); await new Promise(r => setTimeout(r, 20));
  ok(made.length === 1 && made[0].o.src === "./assets/rive/sofia.riv" && made[0].o.stateMachines === "Character", "a registered rig opens its .riv with the Character state machine");
  ok(rig.get().rive === true, "the rig reports it is using Rive");
  rig.setState("walk"); ok(made[0].input.value === 1, "walk -> input 1"); rig.setState("scan"); ok(made[0].input.value === 2, "scan -> input 2"); rig.setState("caught"); ok(made[0].input.value === 3, "caught -> input 3"); rig.setState("idle"); ok(made[0].input.value === 0, "idle -> input 0");
  ok(rig.setState("nonsense") === false && made[0].input.value === 0, "an unknown state is ignored");
  rig.setFacing(-1); ok(canvas.style.transform === "scaleX(-1)", "facing left flips the canvas"); rig.setFacing(1); ok(canvas.style.transform === "", "facing right restores it");
  rig.destroy(); ok(made[0].dead === true, "destroy cleans the Rive instance up");
  // reduced motion holds the animation
  const r2 = Rig.create(canvas, { rig: "e", reduced: true }); await new Promise(r => setTimeout(r, 20)); ok(made[1].paused === true && r2.get().reduced, "reduced motion: Rive starts paused");
  // a rig that fails to load keeps the stand-in
  global.rive.Rive = function (o) { setTimeout(() => o.onLoadError && o.onLoadError(), 0); this.cleanup = () => {}; }; const r3 = Rig.create(canvas, { rig: "e", reduced: true }); await new Promise(r => setTimeout(r, 20)); ok(r3.get().rive === false, "a bad .riv keeps the stand-in");
  // destroyed before load finished: nothing attaches
  global.rive.Rive = function (o) { this.cleanup = () => { this.dead = true; }; this.stateMachineInputs = () => []; this.resizeDrawingSurfaceToCanvas = () => {}; made.push(this); setTimeout(() => o.onLoad(), 0); }; const before = made.length; const r4 = Rig.create(canvas, { rig: "e", reduced: true }); r4.destroy(); await new Promise(r => setTimeout(r, 20)); ok(made[before].dead === true, "a rig destroyed while loading cleans up");
  // stand-in drawing uses theme tokens only
  const src = fs.readFileSync(path.join(root, "js/character-rig.js"), "utf8"); ok(!/#[0-9A-Fa-f]{6}\b/.test(src.replace(/\/\*[\s\S]*?\*\//g, "")), "no colour literals in the rig's drawing code");
  // the runtime is not in the offline bundle
  ok(!fs.existsSync(path.join(root, "assets/rive")), "no Rive runtime in assets/ (kept out of the offline bundle until a .riv ships)");
  console.log("rive-hook.test.js: " + n + " checks passed");
})().catch(e => { console.error(e); process.exit(1); });
