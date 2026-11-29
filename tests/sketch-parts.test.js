// Run from the repo root:  node tests/sketch-parts.test.js   (modular sketch parts: slots, portraits, outside artwork, fallbacks)
const fs = require("fs"), vm = require("vm"), assert = require("assert");
global.window = global;
vm.runInThisContext(fs.readFileSync("js/sketch-overlay.js", "utf8"), { filename: "sketch-overlay.js" });
const SO = SketchOverlay; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const T = { displayName: "T", traits: { hairColor: { category: "black" }, complexion: { category: "tan" }, eyeColor: { category: "green" } } };

// slots + registry
ok(SO.SLOTS.join() === "base,hair,facial,eyewear,headwear,neckwear,prop", "slot order");
const list = SO.parts(); const bySlot = s => list.filter(p => p.slot === s).map(p => p.id);
ok(bySlot("base").length === 5, "five base heads"); ok(bySlot("hair").length >= 6 && bySlot("facial").length >= 3 && bySlot("eyewear").length >= 3 && bySlot("headwear").length >= 3 && bySlot("neckwear").length >= 2 && bySlot("prop").length >= 4, "a good spread in every slot");
ok(list.every(p => p.builtin && !p.external && p.label), "all built in, all labelled");
ok(!SO.layerIds().some(id => id.startsWith("head-")), "heads are bases, not layers");

// no more plain ovals: every base head is a path, and they all differ
const heads = bySlot("base").map(id => SO.compose({ recipe: { base: id, skin: "tan" } }).svg);
ok(new Set(heads).size === 5, "five different faces"); ok(heads.every(s => !/<ellipse cx="50" cy="5[0-9]" rx="19"/.test(s)), "no basic oval head");
ok(heads.every(s => /sk-head/.test(s) && /sk-body/.test(s) && /sk-mouth/.test(s)), "animation hooks on every head");

// recipes
for (const id of bySlot("base")) for (const hair of bySlot("hair")) { const r = SO.compose({ recipe: { base: id, hair, skin: "fair", hairColor: "blonde", eyeColor: "blue" } }); ok(r.base === "sketch" && r.svg.includes('data-layer="' + hair + '"') && r.svg.includes('data-layer="' + id + '"'), "recipe " + id + "+" + hair); }
let r = SO.compose({ recipe: { base: "head-long", hair: "hair-ponytail" } }); ok(r.svg.indexOf("data-part-back") > 0 && r.svg.indexOf("data-part-back") < r.svg.indexOf('data-layer="head-long"'), "ponytail is drawn behind the head");
r = SO.compose({ recipe: { base: "head-round", hair: "hair-short", eyewear: "glasses-round" } }, { layers: ["glasses-dark", "hat-cap", "prop-coffee", "prop-magnifier", "beard"] });
ok(!r.svg.includes('data-layer="glasses-round"') && r.svg.includes('data-layer="glasses-dark"'), "one eyewear: a layer replaces the recipe's"); ok(r.used.length === 5 && r.skipped.length === 0, "all five layers used"); ok(r.svg.includes("prop-coffee") && r.svg.includes("prop-magnifier"), "several props at once");
ok(r.svg.indexOf('data-layer="beard"') < r.svg.indexOf('data-layer="glasses-dark"') && r.svg.indexOf('data-layer="glasses-dark"') < r.svg.indexOf('data-layer="hat-cap"') && r.svg.indexOf('data-layer="hat-cap"') < r.svg.indexOf('data-layer="prop-coffee"'), "stacking order: facial < eyewear < headwear < props");
ok(SO.compose({ recipe: { base: "head-nope", hair: "hair-nope", skin: "purple" } }).base === "sketch", "unknown ids and colours never break a recipe");
{ const sv = SO.compose({ recipe: { base: "head-round" } }, { layers: ["hat-cap", "stamp:WANTED", "prop-coffee"] }).svg; ok(sv.indexOf("prop-coffee") < sv.indexOf("sk-stamp") && sv.indexOf("hat-cap") < sv.indexOf("sk-stamp"), "stamp sits on top of everything"); }

// portraits
const chief = SO.portrait("chief"); ok(chief.recipe === SO.PORTRAITS.chief && chief.recipe.eyewear === "glasses-round" && chief.recipe.hairColor === "silver-gray" && chief.recipe.neckwear === "tie", "the Chief is a fixed designed portrait");
ok(SO.compose({ portrait: "chief" }).svg === SO.compose({ portrait: "Chief" }).svg && SO.compose({ portrait: "chief" }).svg === SO.compose({ portrait: "chief" }).svg, "Chief always looks the same");
const names = ["Luca Ferrari", "Mina Okafor", "Remy Laurent", "Aiko Tanaka", "Sven Larsen", "Priya Nair", "Diego Alvarez", "Zoe Kim", "Omar Haddad", "Ana Silva", "Kofi Mensah", "Elsa Berg"];
const looks = new Set(names.map(x => SO.compose({ portrait: x }).svg)); ok(looks.size >= 10, "agents look different from each other: " + looks.size);
ok(names.every(x => SO.compose({ portrait: x }).svg === SO.compose({ portrait: x }).svg), "an agent's face is stable");
ok(names.every(x => SO.compose({ portrait: x }).base === "sketch"), "every agent draws");
ok(SO.compose({ portrait: "" }).base === "sketch" || SO.compose({ portrait: "" }).base === "missing", "empty portrait key is safe");

// outside artwork: wins, falls back, rejects bad input
ok(SO.registerPart({ id: "head-round", slot: "base", src: "assets/sketch-parts/heads/round.svg" }), "register a replacement head");
r = SO.compose(T, { layers: [] }); ok(r.recipe.base !== undefined, "traits still compose");
r = SO.compose({ recipe: { base: "head-round" } }); ok(r.svg.includes('data-ext="head-round"') && r.ext.join() === "head-round" && !r.svg.includes("sk-mouth"), "outside head replaces the built-in");
SO.markFailed("head-round"); r = SO.compose({ recipe: { base: "head-round" } }); ok(!r.svg.includes("data-ext") && r.svg.includes("sk-mouth"), "a file that fails to load falls back to the built-in");
ok(SO.registerPart({ id: "hat-bowler", slot: "headwear", src: "assets/sketch-parts/headwear/bowler.svg", label: "Bowler" }), "register a brand new hat");
ok(SO.layerIds().includes("hat-bowler") && SO.parts().find(p => p.id === "hat-bowler").external && !SO.parts().find(p => p.id === "hat-bowler").builtin, "new part appears in the registry");
r = SO.compose({ recipe: { base: "head-square" } }, { layers: ["hat-bowler"] }); ok(r.used[0] === "hat-bowler" && r.svg.includes('data-ext="hat-bowler"'), "new part can be worn");
SO.markFailed("hat-bowler"); r = SO.compose({ recipe: { base: "head-square" } }, { layers: ["hat-bowler"] }); ok(!r.svg.includes("data-ext") && r.base === "sketch", "failed new part just leaves the slot empty");
for (const bad of [null, {}, { id: "x" }, { id: "x", slot: "nope", src: "a.svg" }, { id: "x", slot: "prop" }, { slot: "prop", src: "a.svg" }]) ok(SO.registerPart(bad) === false, "rejects " + JSON.stringify(bad));
SO._reset();
ok(SO.addManifest({ parts: [{ id: "a", slot: "prop", src: "p/a.svg" }, { id: "b", slot: "prop", src: "https://evil.example/b.svg" }, { id: "c", slot: "prop", src: "//evil.example/c.svg" }, { id: "d", slot: "prop", src: "../../secret.svg" }, { id: "e", slot: "wings", src: "e.svg" }, { id: "f", slot: "prop", src: "data:image/svg+xml,<svg/>" }] }, "assets/sketch-parts/") === 1, "manifest keeps only safe relative files in known slots");
ok(SO.parts().find(p => p.id === "a").external, "manifest part registered"); ok(!SO.parts().find(p => p.id === "b"), "no outside web addresses"); SO._reset();
ok(SO.addManifest(null) === 0 && SO.addManifest({}) === 0 && SO.addManifest({ parts: "no" }) === 0, "bad manifests ignored");
ok(!/<script|onerror/i.test(SO.compose({ recipe: { base: "head-round" } }, { layers: ['x"><script>'] }).svg), "layer ids cannot inject markup");
{ SO.registerPart({ id: "hat-x", slot: "headwear", src: 'a.svg" onload="x' }); const s = SO.compose({ recipe: { base: "head-round" } }, { layers: ["hat-x"] }).svg; ok(!/onload="x"/.test(s), "outside file names are escaped"); SO._reset(); }

// shipped manifest + README agree with the code
const man = JSON.parse(fs.readFileSync("assets/sketch-parts/manifest.json")); ok(man.version === 1 && Array.isArray(man.parts), "shipped manifest is valid");
for (const p of man.parts) ok(fs.existsSync("assets/sketch-parts/" + p.src), "manifest file exists: " + p.src);
const readme = fs.readFileSync("assets/sketch-parts/README.md", "utf8");
for (const p of SO.parts()) ok(readme.includes(p.id), "README documents built-in id " + p.id);
ok(fs.existsSync("assets/sketch-parts/_template.svg") && ["heads", "hair", "facial", "eyewear", "headwear", "neckwear", "props"].every(d => fs.existsSync("assets/sketch-parts/" + d)), "template and slot folders exist");
console.log("sketch-parts: " + n + " checks passed");
