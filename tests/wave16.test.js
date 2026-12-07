// node tests/wave16.test.js (repo root): Wave 16 - Open Peeps portrait composer (trait mapping, states), gang/quirk/quip hooks, offline footprint
const fs = require("fs"), vm = require("vm"), assert = require("assert");
global.window = global; const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem() {} };
global.CustomEvent = class {}; global.dispatchEvent = () => {};
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
for (const f of ["assets/portraits/open-peeps/parts.js", "js/open-peeps.js", "js/suspect-hooks.js", "js/ma-config.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/case-engine.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
const OP = OpenPeeps, SH = SuspectHooks, S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const A = S.appearancePools, W = S.stylePools, cats = a => a.map(x => x.category);
const mk = (o = {}) => ({ id: o.id || "x1", appearance: Object.assign({ hairStyle: { category: "short-cropped" }, hairColor: { category: "black" }, eyeColor: { category: "brown" }, facialHair: { category: "clean-shaven" }, complexion: { category: "tan" }, build: { category: "athletic" }, height: { category: "tall" } }, o.ap || {}), wardrobe: Object.assign({ outfit: { category: "trench-coat" }, accoutrements: [{ category: "binoculars" }] }, o.wd || {}) });
// ---- 1. vendored, offline, tiny
const parts = fs.readFileSync("assets/portraits/open-peeps/parts.js", "utf8");
ok(OpenPeepsParts && OpenPeepsParts.license && /CC0/.test(OpenPeepsParts.license), "parts carry the CC0 / MIT attribution");
ok(parts.length < 300000 && !/https?:\/\/(?!www\.w3\.org)/.test(parts.replace(/\/\*[\s\S]*?\*\//, "")), "parts.js is small (" + parts.length + " bytes) and has no URLs");
ok(fs.existsSync("assets/portraits/open-peeps/LICENSE.txt") && /CC0/.test(fs.readFileSync("assets/portraits/open-peeps/LICENSE.txt", "utf8")), "licence file is bundled");
ok(!/fetch\(|XMLHttpRequest|https?:\/\//.test(fs.readFileSync("js/open-peeps.js", "utf8").replace(/\/\*[\s\S]*?\*\//, "").replace(/http:\/\/www\.w3\.org\/2000\/svg/g, "")), "the composer makes no network requests");
// ---- 2. every Dossier category maps to a real part / colour, and shows up in the portrait
cats(A.hairStyle).forEach(c => { const r = OP.recipeFor(mk({ ap: { hairStyle: { category: c } } })); ok(OpenPeepsParts.head[r.hair.part], "hair style " + c + " -> part " + r.hair.part); ok(OP.compose(r).indexOf('data-hair="' + c + '"') > 0, "hair layer is tagged " + c); });
ok(new Set(cats(A.hairStyle).map(c => OP.recipeFor(mk({ ap: { hairStyle: { category: c } } })).hair.part)).size === cats(A.hairStyle).length, "every hair style gets its own part");
cats(A.hairColor).forEach(c => { const r = OP.recipeFor(mk({ ap: { hairColor: { category: c } } })); ok(OP.compose(r).indexOf(r.hair.color) > 0 && OP.HAIR[c], "hair colour " + c + " is painted"); });
ok(new Set(cats(A.hairColor).map(c => OP.HAIR[c])).size === cats(A.hairColor).length, "hair colours are all distinct");
cats(A.eyeColor).forEach(c => { const r = OP.recipeFor(mk({ ap: { eyeColor: { category: c } } })), svg = OP.compose(r); ok(svg.indexOf('data-eye="' + c + '"') > 0 && svg.indexOf(OP.IRIS[c]) > 0, "eye colour " + c + " is drawn as an iris"); });
ok(new Set(cats(A.eyeColor).map(c => OP.IRIS[c])).size === cats(A.eyeColor).length, "iris colours are distinct");
cats(W.facialHair).forEach(c => { const r = OP.recipeFor(mk({ ap: { facialHair: { category: c } } })), svg = OP.compose(r); if (c === "clean-shaven") ok(!/data-layer="beard"/.test(svg), "clean-shaven draws no beard layer"); else { ok(OpenPeepsParts.beard[r.beard.part] && svg.indexOf('data-beard="' + c + '"') > 0, "facial hair " + c + " -> " + r.beard.part); } });
ok(new Set(cats(W.facialHair).filter(c => c !== "clean-shaven").map(c => OP.BEARD[c])).size === 5, "five facial hair styles, five parts");
cats(W.outfit).forEach(c => { const r = OP.recipeFor(mk({ wd: { outfit: { category: c } } })), svg = OP.compose(r); ok(OpenPeepsParts.body[r.outfit.part] && svg.indexOf('data-outfit="' + c + '"') > 0, "outfit " + c + " -> " + r.outfit.part); });
ok(new Set(cats(W.outfit).map(c => OP.OUTFIT[c].part)).size === cats(W.outfit).length, "every outfit gets its own body part");
cats(A.complexion).forEach(c => { ok(OP.compose(OP.recipeFor(mk({ ap: { complexion: { category: c } } }))).indexOf(OP.SKIN[c]) > 0, "skin tone " + c); });
// ---- 3. gear, build and height are NOT drawn into the bust
const base = OP.compose(OP.recipeFor(mk()));
ok(OP.compose(OP.recipeFor(mk({ ap: { build: { category: "stocky" }, height: { category: "short" } } }))) === base, "build and height never change the bust drawing (no stretching)");
ok(OP.compose(OP.recipeFor(mk({ wd: { accoutrements: [{ category: "pocket-watch" }] } }))) === base, "gear never changes the bust drawing (it is a corner badge)");
const rg = OP.recipeFor(mk({ wd: { accoutrements: [{ category: "pocket-watch" }] } })); ok(rg.gear === "pocket-watch" && rg.gearLabel && OP.gearSvg("pocket-watch").indexOf("<svg") === 0, "gear is exposed for the badge");
cats(W.accoutrements).forEach(c => ok(OP.gearSvg(c).length > 40 && OP.GEAR_LABEL[c], "gear badge icon for " + c));
ok(OP.recipeFor(mk({ ap: { build: { category: "lanky" }, height: { category: "short" } } })).buildLabel === "Lanky" && OP.recipeFor(mk({ ap: { height: { category: "short" } } })).heightLabel === "Short", "build and height become trait badge labels");
// ---- 4. expression states, purity, case-engine suspects
const sc = OP.compose(OP.recipeFor(mk(), { state: "scheming" })), ca = OP.compose(OP.recipeFor(mk(), { state: "caught" }));
ok(/data-part="Driven"/.test(sc) && /data-part="Awe"/.test(ca) && sc !== ca, "scheming = focused face, caught = surprised face");
ok(OP.compose(OP.recipeFor(mk())) === OP.compose(OP.recipeFor(mk())), "compose is pure");
const CE = CaseEngine; const seeded = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const roster = Object.assign({}, S, { crimeRings: R }); CE.setStarterScope(null);
const ctx = { now: 1.8e12, rng: seeded(3), rankLevel: 3, roster, facts: {}, timeMode: "mission", timeScale: 1 }; const st = CE.newState(ctx), c = CE.createCase(st, ctx, {});
const ls = c.suspect; ok(ls.wardrobe && ls.wardrobe.outfit && ls.wardrobe.gear, "case suspects carry an outfit and gear for the portrait");
const rr = OP.recipeFor(ls); ok(rr.outfit.part && rr.hair.part && rr.gear, "a case suspect (traits form) makes a full recipe");
ok(c.lineup.every(x => x.wardrobe && x.wardrobe.outfit), "every lineup suspect has a wardrobe");
ok(OP.recipeFor({ id: "old", traits: { hairStyle: { category: "curly" } } }).hair.part === OP.HEAD.curly, "older saves without a wardrobe still render (stable pick)");
ok(JSON.stringify(OP.recipeFor({ id: "old" })) === JSON.stringify(OP.recipeFor({ id: "old" })), "and the fallback is stable per suspect");
// ---- 5. hooks: gang M.O. + calling card, quirk, quip, no spoilers
ok(Object.keys(R).every(id => SH.GANGS[id] && SH.GANGS[id].mo && SH.GANGS[id].card), "both gangs have an M.O. and a calling card");
Object.keys(R).forEach(id => { const g = SH.gangFor(R[id]); ok(g.name === R[id].name && g.mo.length <= 90 && g.card.length <= 50, "gang " + id + " is scannable (" + g.mo.length + "/" + g.card.length + " chars)"); });
ok(SH.gangFor({ id: "new", name: "X", specialty: "Mischief" }).mo && SH.gangFor(null) === null, "unknown gangs still get a line");
ok(new Set(SH.QUIRKS).size === SH.QUIRKS.length && new Set(SH.QUIPS).size === SH.QUIPS.length && SH.QUIRKS.length >= 16 && SH.QUIPS.length >= 12, "enough unique quirks and quips");
ok(SH.QUIRKS.concat(SH.QUIPS).every(t => t.length <= 80 || /^Fine, you win/.test(t) === false && t.length <= 90), "each line is one short sentence");
const h1 = SH.forSuspect({ id: "abc" }, R.hosers), h2 = SH.forSuspect({ id: "abc" }, R.hosers); ok(JSON.stringify(h1) === JSON.stringify(h2) && h1.quirk && h1.quip && h1.gang.name === "The Hosers", "hooks are deterministic per suspect");
const names = new Set(); (function walk(o) { if (typeof o === "string") { if (o.length >= 3) names.add(o.toLowerCase()); } else if (o && typeof o === "object") Object.values(o).forEach(walk); })(S.namePoolsByEthnicity);
const lines = SH.QUIRKS.concat(SH.QUIPS, Object.values(SH.GANGS).flatMap(g => [g.mo, g.card])).map(t => t.toLowerCase());
const hit = []; names.forEach(nm => { const re = new RegExp("\\b" + nm.replace(/[^a-z' -]/g, "") + "\\b"); lines.forEach(t => { if (re.test(t)) hit.push(nm + " in " + t); }); });
ok(hit.length === 0, "no suspect names in any hook: " + hit.slice(0, 3).join(" | "));
const TRAITWORDS = /\b(hair|eyes?|beard|mustache|goatee|stubble|tall|short|slim|wiry|stocky|lanky|athletic|coat|parka|vest|sweater|suit|compass|binoculars|umbrella|watch|satchel|blonde|auburn|curls|braids|bun)\b/;
ok(lines.every(t => !TRAITWORDS.test(t)), "hooks never describe a Dossier trait: " + lines.filter(t => TRAITWORDS.test(t)).join(" | "));
console.log("wave16 OK - " + n + " checks");
