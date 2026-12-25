// Wave 53: [if] statements, checks, and every game line editable.
const assert = require("assert");
global.window = undefined;
require("../js/dialogue-template.js");
const fs = require("fs"), vm = require("vm");
const ctx = { console }; ctx.window = ctx; vm.createContext(ctx);
for (const f of ["dialogue-template", "dialogue-published", "dialogue-data", "world-factbook", "landmarks"]) if (fs.existsSync("js/" + f + ".js")) vm.runInContext(fs.readFileSync("js/" + f + ".js", "utf8"), ctx);
const T = ctx.DialogueTemplate, D = ctx.Dialogue;

const two = "[if firstVisit] Wow! {city}! [else] Back in {city}. [end]";
assert.strictEqual(T.render(two, { firstVisit: true }), "Wow! {city}!");
assert.strictEqual(T.render(two, { firstVisit: false }), "Back in {city}.");
assert.strictEqual(T.render("A [if firstVisit = no] B [end] C", { firstVisit: false }), "A B C");
assert.strictEqual(T.render("[if not daytime] night [else if hasFood] food [else] plain [end]", { daytime: true, hasFood: true }), "food");
assert.strictEqual(T.render("[if daytime] [if hasFood] x [end] y [end]", { daytime: true, hasFood: true }), "x y");
assert.strictEqual(T.render("one [or] two", {}, () => 1), "two");
for (const bad of ["[if firstVisit] x", "x [end]", "[if 7] x [end]"]) assert.strictEqual(T.render(bad, {}), null, bad);

const ny = { id: "c-us-new-york", iso2: "US", city: "New York", visits: 0, isDay: true };
D.setPlaceLookup(() => ny);
assert.strictEqual(D.fill("[if firstVisit]Wow! {city}! I've never been here before![else]{city} again.[end]", { city: "New York" }), "Wow! New York! I've never been here before!");
assert(/^New York! I've always wanted to see the .+\.$/.test(D.fill("[if hasLandmark]{City}! I've always wanted to see {landmark}.[else]Hi.[end]", { city: "New York" })));
assert(D.DEFAULT_POOLS["BANTER.first"].some(l => l.indexOf("{landmark}") >= 0));

assert.deepStrictEqual(Array.from(D.check("sofiaArrive", "[if firstVisit] New! {city} [else] {city} again [end] {chat}")), []);
assert(D.check("sofiaArrive", "[if raining] x [end] {chat}").length, "unknown condition");
assert(D.check("sofiaArrive", "{landmark}! {chat}").length, "landmark needs hasLandmark");
assert(D.check("sofiaPick", "Where to?").length, "the clue cannot be dropped");
assert(D.check("sofiaPick", "[if firstVisit] {clue} [else] Where? [end]").length, "the clue cannot be dropped in any branch");
// everything built in passes its own checks
for (const k of Object.keys(D.DEFAULT_SCRIPTS)) assert.deepStrictEqual(Array.from(D.check(k, D.DEFAULT_SCRIPTS[k])), [], k);
for (const k of Object.keys(D.DEFAULT_POOLS)) for (const l of D.DEFAULT_POOLS[k]) assert.deepStrictEqual(Array.from(D.check(k, l)), [], k + ": " + l);
// an edited clue, finale line and call line reach the game; a broken edit falls back
D.SCRIPTS.clueMoneyA = "swapped money for {money}";
assert.strictEqual(D.line("clueMoneyA", { money: "euros" }), "swapped money for euros");
D.SCRIPTS.sofiaFinaleNext = "[if daytime] oops";
assert.strictEqual(D.line("sofiaFinaleNext", { exit: "Window" }), "Window covered! Next one!");
console.log("wave53: all checks passed");
