// Run from the repo root:  node tests/character-store.test.js   (GM character model, storage, import/export, generator, game bridges)
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
for (const f of ["js/ma-config.js", "js/sketch-overlay.js", "js/voice-input.js", "js/call-script.js", "js/character-store.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
const CS = CharacterStore, SO = SketchOverlay, CALL = CallScript; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const reset = () => { delete store[CS.STORAGE_KEY]; delete store[CS.FLAGS_KEY]; };

// ---------- normalise: every field present, every bad value safe
let r = CS.normalise({});
ok(r.id && r.displayName && r.role === "contact" && r.active === true, "empty input still makes a character");
ok(r.portrait.mode === "composite" && r.portrait.customImage === null && CS.SLOT_KEYS.every(k => k in r.portrait.slots), "portrait has every slot");
ok(Array.isArray(r.traits.visual) && Array.isArray(r.traits.personality) && Array.isArray(r.traits.languages) && Array.isArray(r.traits.currencies) && r.traits.notes === "", "traits shape");
ok(r.voice.enabled && r.voice.pitch === 1 && r.voice.rate === 1 && r.voice.volume === 1 && r.voice.preferredLang === "en-US", "voice defaults");
ok(typeof r.dialogue === "object" && Object.keys(r.dialogue).length === 0, "dialogue empty object");
for (const bad of [null, undefined, 5, "x", [], true, () => 1]) { const c = CS.normalise(bad); ok(c.id && c.role === "contact" && c.voice.pitch === 1, "survives " + typeof bad); }
const hostile = CS.normalise({ id: "../../x", displayName: "<img src=x onerror=1>\u0000Bob   Smith", role: "wizard", active: 0, portrait: { mode: "hologram", customImage: "javascript:alert(1)", slots: { head: "bad id!", hair: "<script>", glasses: "glasses-round", props: "prop-coffee, prop-magnifier, ../x, a b" }, frame: "x", stamp: "SOLD", skin: "green", hairColor: 5, eyeColor: null },
  traits: { visual: "tall, tall, Short ,", personality: [1, 2, {}], region: "R".repeat(200), languages: "a,b,c,d,e,f,g,h,i,j", currencies: null, notes: "N".repeat(900) }, voice: { enabled: "no", pitch: 99, rate: -4, volume: 7, preferredLang: "en US; drop" }, dialogue: { "bad key!": { text: "x" }, ok: { text: "T".repeat(900), cue: "boom", choices: new Array(20).fill({ label: "L", matchKeywords: "a,b" }) } } });
ok(!/[\u0000]/.test(hostile.displayName) && hostile.displayName.length <= 40, "control characters stripped, length capped"); ok(/^[a-z0-9][a-z0-9_-]*$/i.test(hostile.id) && !/\./.test(hostile.id), "unsafe id replaced");
ok(hostile.role === "contact" && hostile.active === true, "unknown role -> contact; odd active value stays on (only explicit false turns off)"); ok(CS.normalise({ active: false }).active === false, "active:false respected");
ok(hostile.portrait.mode === "composite" && hostile.portrait.customImage === null && hostile.portrait.frame === "call" && hostile.portrait.stamp === null && hostile.portrait.skin === "tan" && hostile.portrait.hairColor === "dark-brown" && hostile.portrait.eyeColor === "brown", "portrait fields fall back");
ok(hostile.portrait.slots.head === null && hostile.portrait.slots.hair === null && hostile.portrait.slots.glasses === "glasses-round", "slot part ids validated");
ok(hostile.portrait.slots.props.join() === "prop-coffee,prop-magnifier", "props keep only valid ids");
ok(hostile.traits.visual.join() === "tall,Short" && hostile.traits.region.length === 40 && hostile.traits.languages.length === 8 && hostile.traits.notes.length === 500, "traits tidied");
ok(hostile.voice.pitch === 2 && hostile.voice.rate === 0.5 && hostile.voice.volume === 1 && hostile.voice.preferredLang === "en-US" && hostile.voice.enabled === true, "voice clamped to speech limits");
ok(Object.keys(hostile.dialogue).join() === "ok" && hostile.dialogue.ok.text.length === 600 && hostile.dialogue.ok.cue === "none" && hostile.dialogue.ok.choices.length === 6, "dialogue key/text/cue/choice limits");
ok(CS.normalise({ voice: { pitch: null, rate: "", volume: false } }).voice.pitch === 1, "null/blank numbers use defaults, not zero");
ok(CS.normalise({ voice: { volume: 0 } }).voice.volume === 0, "volume 0 is allowed (muted)");
ok(CS.normalise({ role: "suspect" }).portrait.frame === "dossier" && CS.normalise({ role: "agent" }).portrait.frame === "call", "frame default follows role");
ok(CS.normalise({ voice: { preferredLang: "fr-CA" } }).voice.preferredLang === "fr-CA", "language tag kept");

// pictures
for (const [v, want] of [["assets/heroes/x.webp", true], ["https://example.com/a.png", true], ["http://example.com/a.png", false], ["javascript:alert(1)", false], ["file:///etc/passwd", false], ["//evil.example/a.png", false], ["../secret.png", false], ["a b.png", false], ['a".png', false], ["data:image/png;base64,iVBORw0KGgo=", true], ["data:text/html;base64,PHNjcmlwdD4=", false], ["", false], [null, false]])
  ok((CS.imagePath(v) !== null) === want, "imagePath " + JSON.stringify(v));
ok(CS.normalise({ portrait: { mode: "image", customImage: "javascript:x" } }).portrait.mode === "composite", "image mode without a usable picture -> composite");
ok(CS.normalise({ portrait: { mode: "image", customImage: "assets/x.png" } }).portrait.mode === "image", "image mode kept with a picture");
ok(CS.normalise({ portrait: { slots: { head: "my-new-part_01" } } }).portrait.slots.head === "my-new-part_01", "manual / not-yet-existing part ids allowed for testing new art");

// ---------- persistence
reset(); ok(CS.all().length === 0, "starts empty");
const a = CS.upsert(CS.generate("agent", 1)); ok(a && CS.all().length === 1 && CS.get(a.id).displayName === a.displayName, "save and load");
a.displayName = "Renamed"; CS.upsert(a); ok(CS.all().length === 1 && CS.get(a.id).displayName === "Renamed", "upsert replaces by id");
ok(CS.remove(a.id) && CS.all().length === 0 && CS.remove("nope") === false, "remove");
store[CS.STORAGE_KEY] = "{not json"; ok(CS.all().length === 0, "corrupt storage -> empty, no crash"); store[CS.STORAGE_KEY] = JSON.stringify({ characters: [{ id: "a", displayName: "A", role: "chief", voice: { pitch: 50 } }, { id: "a", displayName: "dup" }, 5, null] });
ok(CS.all().length === 3 || CS.all().length === 1, "stored junk is cleaned: " + CS.all().length); ok(CS.all().every(c => c.voice.pitch <= 2), "stored values re-validated on load"); ok(new Set(CS.all().map(c => c.id)).size === CS.all().length, "duplicate ids collapsed");
reset();
{ let events = 0; global.CustomEvent = class { constructor(t) { this.type = t; } }; global.dispatchEvent = e => { if (e.type === "ma:characters-updated") events++; }; CS.upsert(CS.generate("chief", 2)); ok(events === 1, "saving announces the change so the game can refresh"); }
{ const real = global.localStorage; global.localStorage = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); } }; ok(CS.all().length === 0 && CS.save([]) === false && CS.upsert({ displayName: "x" }) === null, "blocked storage never throws"); global.localStorage = real; }

// ---------- import / export
reset(); const g = ["chief", "agent", "suspect", "contact"].map((role, i) => CS.generate(role, 100 + i)); g.forEach(c => CS.upsert(c));
const exp = CS.exportJSON(); const parsed = JSON.parse(exp); ok(parsed.format === "midnight-agency-characters" && parsed.version === 1 && parsed.characters.length === 4, "export shape");
reset(); let imp = CS.importJSON(exp); ok(imp.ok && imp.added === 4 && imp.updated === 0 && CS.all().length === 4, "round trip imports all four");
ok(JSON.stringify(CS.all().map(c => c.id)) === JSON.stringify(g.map(c => c.id)) && JSON.stringify(CS.get(g[1].id)) === JSON.stringify(g[1]), "round trip is exact");
imp = CS.importJSON(exp); ok(imp.ok && imp.added === 0 && imp.updated === 4 && CS.all().length === 4, "importing again updates, does not duplicate");
{ const one = { characters: [{ id: "solo", displayName: "Solo", role: "agent" }] }; imp = CS.importJSON(JSON.stringify(one), { mode: "replace" }); ok(imp.ok && CS.all().length === 1 && CS.all()[0].id === "solo", "replace mode wipes the rest");
  imp = CS.importJSON(exp); ok(CS.all().length === 5, "merge mode keeps the rest"); }
for (const [txt, why] of [["", "empty"], ["   ", "blank"], ["not json", "bad json"], ["{}", "no list"], ['{"characters":"x"}', "list not array"], [JSON.stringify({ format: "other-thing", characters: [] }), "wrong format"], [null, "null"], [JSON.stringify("x".repeat(1600000)), "huge"]]) { const before = JSON.stringify(CS.all()); const x = CS.importJSON(txt); ok(!x.ok && x.problems.length >= 1 && JSON.stringify(CS.all()) === before, "bad import changes nothing: " + why); }
imp = CS.importJSON(JSON.stringify([{ displayName: "Bare array", role: "contact" }, 5, null, "s"])); ok(imp.ok && imp.added === 1 && imp.skipped === 3, "bare array accepted; junk entries skipped and counted");
imp = CS.importJSON(JSON.stringify({ characters: [{ id: "evil", displayName: "E", portrait: { customImage: "javascript:alert(1)", slots: { hair: "<script>" } } }] })); ok(imp.ok && CS.get("evil").portrait.customImage === null && imp.problems.length >= 2, "hostile import is cleaned and reported");
imp = CS.importJSON(JSON.stringify({ characters: new Array(250).fill(0).map((_, i) => ({ id: "c" + i, displayName: "C" + i })) }), { mode: "replace" }); ok(imp.ok && CS.all().length === 200 && imp.problems.some(p => /first 200/.test(p)), "200-character cap");
reset();

// ---------- generator
for (const role of CS.ROLES) for (let seed = 1; seed <= 60; seed++) {
  const c = CS.generate(role, seed); ok(c.role === role && c.active && c.displayName && JSON.stringify(CS.normalise(c)) === JSON.stringify(c), "generated " + role + " is already valid (seed " + seed + ")");
  ok(c.voice.pitch >= 0.1 && c.voice.pitch <= 2 && c.voice.rate >= 0.5 && c.voice.rate <= 2, "generated voice in range");
  ok(c.portrait.slots.head && SO.parts().some(p => p.slot === "base" && p.id === c.portrait.slots.head), "generated head is a real built-in head");
  ok(Object.keys(c.dialogue).length >= 1 && CS.checkDialogue(c).filter(x => x.level === "error").length === 0, "starter dialogue has no errors");
  const r = SO.compose(CS.portraitFor(c).profile, CS.portraitFor(c).opts); ok(r.base === "sketch" && /<svg/.test(r.svg), "generated character draws");
}
ok(JSON.stringify(CS.generate("agent", 7)) === JSON.stringify(CS.generate("agent", 7)), "same seed, same character"); ok(JSON.stringify(CS.generate("agent", 7)) !== JSON.stringify(CS.generate("agent", 8)), "different seed, different character");
ok(new Set(Array.from({ length: 60 }, (_, i) => CS.generate("agent", i).displayName)).size > 25, "plenty of name variety");
ok(CS.generate("chief", 3).displayName === "The Chief" && CS.generate("chief", 3).voice.pitch < 1 && CS.generate("suspect", 3).portrait.stamp === "WANTED", "role flavour (chief voice low, suspect stamped)");
ok(CS.generate("nonsense", 1).role === "contact" && CS.blank("agent").role === "agent" && CS.blank("x").role === "contact", "blank / unknown role");

// ---------- portraits for the game
const person = CS.normalise({ id: "p1", displayName: "Pat", role: "agent", portrait: { mode: "composite", slots: { head: "head-long", hair: "hair-bun", glasses: "glasses-dark", hats: "hat-beanie", neckwear: "scarf", props: ["prop-coffee"] }, frame: "call", stamp: "IDENTIFIED", skin: "fair", hairColor: "blonde", eyeColor: "blue" } });
let pf = CS.portraitFor(person), cr = SO.compose(pf.profile, pf.opts);
ok(cr.base === "sketch" && ["head-long", "hair-bun", "glasses-dark", "hat-beanie", "scarf", "prop-coffee"].every(id => cr.svg.includes('data-layer="' + id + '"')), "every slot reaches the drawing"); ok(cr.svg.includes("sk-stamp") && cr.svg.includes("IDENTIFIED") && cr.svg.includes("sk-rec"), "stamp and call frame");
pf = CS.portraitFor(Object.assign({}, person, { portrait: Object.assign({}, person.portrait, { mode: "fallback" }) })); cr = SO.compose(pf.profile, pf.opts); ok(cr.base === "missing" && /FILE MISSING/.test(cr.svg), "fallback mode = File Missing folder");
pf = CS.portraitFor(Object.assign({}, person, { portrait: Object.assign({}, person.portrait, { mode: "image", customImage: "assets/x/pic.png" }) })); cr = SO.compose(pf.profile, pf.opts); ok(cr.base === "image" && cr.svg.includes("assets/x/pic.png"), "image mode uses the picture");
cr = SO.compose(pf.profile, Object.assign({}, pf.opts, { imageFailed: true })); ok(cr.base === "sketch", "a picture that fails falls back to the composite sketch");
{ const bare = CS.normalise({ displayName: "NoSlots", portrait: { mode: "composite" } }); const x = SO.compose(CS.portraitFor(bare).profile, CS.portraitFor(bare).opts); ok(x.base === "sketch", "empty slots still draw a default head"); }
ok(CS.portraitFor(null) === null, "no character, no portrait");

// ---------- voices
ok(CS.voiceFor(person).pitch === person.voice.pitch && CS.voiceFor(person).lang === "en-US", "voice profile"); ok(CS.voiceFor(Object.assign({}, person, { voice: Object.assign({}, person.voice, { enabled: false }) })) === null, "voice off -> null so the game's default voice is used"); ok(CS.voiceFor(null) === null, "no character, no voice");
ok(CS.voiceFor(CS.generate("chief", 1)).ring === "chief" && CS.voiceFor(CS.generate("agent", 1)).ring === "agent", "ring tone by role");

// ---------- finding the right character for the game
reset(); const chief = CS.upsert(CS.generate("chief", 5)), ag = CS.upsert(Object.assign(CS.generate("agent", 6), { id: "luca", displayName: "Luca Ferrari" })), off = CS.upsert(Object.assign(CS.generate("agent", 9), { id: "off", displayName: "Off Agent", active: false }));
ok(CS.findFor("chief").id === chief.id, "chief found"); ok(CS.findFor("agent", "luca").id === "luca" && CS.findFor("agent", "LUCA FERRARI").id === "luca", "agent found by id or name, any case"); ok(CS.findFor("agent", "off") === null, "inactive characters are ignored"); ok(CS.findFor("agent", "nobody") === null && CS.findFor("suspect", "luca") === null, "no match, no character (the game uses its built-in)");
CS.upsert(Object.assign({}, chief, { active: false })); ok(CS.findFor("chief") === null, "turning the Chief off restores the built-in Chief");

// ---------- dialogue -> a real call
const talker = CS.normalise({ id: "t1", displayName: "Tess", role: "agent", voice: { pitch: 1.2, rate: 1.1, volume: 0.8, preferredLang: "fr-CA" }, dialogue: {
  fieldCheckIn: { text: "Hi {name}, Tess in {city}!", cue: "ring", choices: [{ label: "Check the market", matchKeywords: ["market", "shops"], nextNodeId: "good", effects: { trustDelta: 1, grantClue: true, setFlag: "tess-happy" } }, { label: "Nothing", matchKeywords: [], nextNodeId: null, effects: {} }] },
  good: { text: "On it!", cue: "none", choices: [] }, orphan: { text: "nobody comes here", choices: [] } } });
const sc = CS.scriptFor(talker, "fieldCheckIn", { name: "Maya", city: "Paris" });
ok(sc && sc.start === "fieldCheckIn" && sc.nodes.fieldCheckIn.say === "Hi Maya, Tess in Paris!" && sc.nodes.good.end === true && !sc.nodes.orphan, "script keeps reachable nodes, fills {name}/{city}");
ok(sc.caller.voice.pitch === 1.2 && sc.caller.voice.lang === "fr-CA" && sc.caller.voice.volume === 0.8 && sc.caller.portrait === "t1", "caller voice and portrait come from the character");
ok(CS.scriptFor(talker, "fieldCheckIn").nodes.fieldCheckIn.say === "Hi recruit, Tess in the city!", "missing variables read naturally");
let s = CALL.start(sc); ok(CALL.replies(s).length === 2, "two replies"); let step = CALL.choose(s, "the market please"); ok(step.ok && s.at === "good" && s.ended, "spoken keywords branch the call"); ok(s.effects.some(e => e.trust === 1) && s.effects.some(e => e.tip) && s.effects.some(e => e.flag === "tess-happy"), "effects: trust, clue, flag");
s = CALL.start(sc); step = CALL.choose(s, "c1"); ok(step.ok && s.ended && s.effects.length === 0, "tap path; a choice with no next ends the call with no effects");
s = CALL.start(sc); ok(CALL.choose(s, "banana").ok === false, "gibberish changes nothing");
ok(CS.scriptFor(talker, "nope") === null && CS.scriptFor(null, "x") === null && CS.scriptFor(CS.normalise({ dialogue: { start: { text: "" } } }), "start") === null, "missing/empty node -> null so the built-in call plays");
{ const loop = CS.normalise({ dialogue: { start: { text: "a", choices: [{ label: "again", nextNodeId: "start" }] } } }); const ls = CS.scriptFor(loop, "start"); ok(ls && Object.keys(ls.nodes).length === 1 && ls.nodes.start.replies[0].next === "start", "loops are fine"); }
{ const dead = CS.normalise({ dialogue: { start: { text: "a", choices: [{ label: "go", nextNodeId: "ghost" }] }, empty: { text: "" } } }); const ds = CS.scriptFor(dead, "start"); ok(ds.nodes.start.replies[0].next === null, "a choice pointing nowhere just ends the call"); }

// ---------- dialogue checks the editor shows
const probs = CS.checkDialogue(CS.normalise({ dialogue: { welcome: { text: "hi", choices: [{ label: "x", nextNodeId: "ghost" }, { label: "y", matchKeywords: ["y"], nextNodeId: "b" }] }, b: { text: "" }, lonely: { text: "x" } } }));
ok(probs.some(p => p.level === "error" && /ghost/.test(p.text)) && probs.some(p => p.level === "error" && p.node === "b" && /no text/.test(p.text)) && probs.some(p => p.level === "warn" && p.node === "lonely" && /not reachable/.test(p.text)) && probs.some(p => p.level === "warn" && /no keywords/.test(p.text)), "errors and warnings found");
ok(CS.checkDialogue(CS.generate("chief", 1)).length === 0 || CS.checkDialogue(CS.generate("chief", 1)).every(p => p.level === "warn"), "generated chief dialogue has no errors");

// ---------- flags
reset(); ok(!CS.hasFlag("x") && CS.setFlag("x") && CS.hasFlag("x") && !CS.hasFlag("y"), "flags"); ok(CS.setFlag("") === false, "empty flag refused");
console.log("character-store: " + n + " checks passed");
