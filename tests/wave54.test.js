// Wave 54: names and values per entry code.
const assert = require("assert"), fs = require("fs"), vm = require("vm");
const store = {}; let player = {};
const ctx = { console, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } } }; ctx.window = ctx;
ctx.MA_PUBLISHED = { players: { "1111": { name: "Maya Jane", values: { petName: "Biscuit" } }, "2222": { name: "", values: {} } } };
ctx.MidnightAgencyConfig = { read: () => ({ player }), writePlayer: p => Object.assign(player, p) };
vm.createContext(ctx);
for (const f of ["players", "dialogue-template", "dialogue-data"]) vm.runInContext(fs.readFileSync("js/" + f + ".js", "utf8"), ctx);
const D = ctx.Dialogue, P = ctx.MAPlayers;
const hi = "[if hasName] Hi {playerName}! [else] Hi there! [end]";

P.signIn("1111", ctx.MidnightAgencyConfig);
assert.strictEqual(D.fill(hi), "Hi Maya!");
assert.strictEqual(D.fill("[if hasPetName] How is {petName}? [else] Hello. [end]"), "How is Biscuit?");
assert.strictEqual(player.realName, "Maya Jane");
P.signIn("2222", ctx.MidnightAgencyConfig);                    // a code with no name must not keep the last one
assert.strictEqual(D.fill(hi), "Hi there!");
assert.strictEqual(player.realName, "");
player = { realName: "Zed" }; P.signIn("9999", ctx.MidnightAgencyConfig);   // unlisted code, name set in the GM Suite
assert.strictEqual(D.fill(hi), "Hi Zed!");
// the draft in this browser wins and can remove a published record
store.midnight_agency_dialogue_v1 = JSON.stringify({ players: { "1111": null, "3333": { name: "Lee" } } });
assert.strictEqual(P.find("1111"), null); assert.strictEqual(P.find("3333").name, "Lee");
store.midnight_agency_dialogue_v1 = "";

assert.deepStrictEqual(Array.from(D.check("sofiaWhatNext", hi)), []);
assert(D.check("sofiaWhatNext", "Hi {playerName}!").length, "a name needs a fallback");
assert(D.check("sofiaWhatNext", "[if hasPetName] x [else] {petName} [end]").length);
player = {};
assert(D.fill(D.DEFAULT_SCRIPTS.sofiaTutorial1, { city: "Oslo" }).indexOf("Hi, I'm Sofia") === 0);
P.signIn("1111", ctx.MidnightAgencyConfig);
assert(D.line("sofiaTutorial1", { city: "Oslo" }).indexOf("Hi Maya, I'm Sofia") === 0);
console.log("wave54: all checks passed");
