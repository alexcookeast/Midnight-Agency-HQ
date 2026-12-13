// node tests/wave22.test.js (repo root): Wave 22 logic - full trait schema in the notebook picker, 4-city counter-attacks, no voicemail/anonymous comms
const fs = require("fs"), path = require("path"), vm = require("vm"); let n = 0; const ok = (c, m) => { if (!c) { console.error("FAIL: " + m); process.exit(1); } n++; };
const root = path.resolve(__dirname, ".."), win = { window: null }; win.window = win; vm.createContext(win);
const load = f => vm.runInContext(fs.readFileSync(path.join(root, f), "utf8"), win, { filename: f });
win.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} }; win.document = undefined; win.console = console;
["js/world-factbook.js", "js/case-engine.js", "js/counter-attack.js"].forEach(f => { try { load(f); } catch (e) { console.error("load " + f, e.message); process.exit(1); } });
const CE = win.CaseEngine, CA = win.CounterAttack, WF = win.WorldFactbook, roster = JSON.parse(fs.readFileSync(path.join(root, "data/suspects.json"), "utf8"));

// 1. schema: every pool option is offered even when the lineup lacks it
const lineup = [{ traits: { hairColor: { category: "dark-brown", clueText: "dark brown hair" } } }];
const c = { lineup };
CE.setTraitSchema(roster);
const hc = CE.traitOptions(c, "hairColor"), want = roster.appearancePools.hairColor.map(o => o.category);
ok(want.every(k => hc.some(o => o.category === k)), "every hair colour in the generator pool is selectable (" + hc.length + "/" + want.length + ")");
ok(hc.filter(o => o.category === "dark-brown").length === 1, "no duplicates when the lineup and pool overlap");
["hairStyle", "build", "height", "complexion", "eyeColor"].forEach(k => ok(roster.appearancePools[k].every(o => CE.traitOptions(c, k).some(x => x.category === o.category)), k + " pool fully offered"));
ok(roster.stylePools.facialHair.every(o => CE.traitOptions(c, "facialHair").some(x => x.category === o.category)) && roster.stylePools.marks.every(o => CE.traitOptions(c, "mark").some(x => x.category === o.category)), "facial hair and marks fully offered");

// 2. a pool-only option can be pinned by hand
const c2 = { lineup, notebook: { traits: {} } }, extra = want.find(k => k !== "dark-brown");
ok(CE.pinManual(c2, "hairColor", extra) && c2.notebook.traits.hairColor.category === extra, "an option that is not in the lineup can still be pinned");
console.log("wave22 OK - " + n + " checks");
