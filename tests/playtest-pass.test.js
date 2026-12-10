// Run from the repo root:  node tests/playtest-pass.test.js   (city hero pictures + voice choice / tuning)
const fs = require("fs"), vm = require("vm"), assert = require("assert"); global.window = global; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
for (const f of ["js/city-hero.js", "js/comms-audio.js"]) vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
// ---- city hero
const CH = CityHero, svg0 = CH.svg({ id: "c-fr-paris", city: "Paris", iso2: "FR", lat: 48.85, lon: 2.35, sceneType: "plaza" });
ok(/^<svg[\s\S]*<\/svg>$/.test(svg0) && svg0.includes("Paris") && svg0.length < 9000, "a hero is one small SVG: " + svg0.length + " bytes");
ok(svg0 === CH.svg({ id: "c-fr-paris", city: "Paris", iso2: "FR", lat: 48.85, lon: 2.35, sceneType: "plaza" }), "same city, same picture");
ok(CH.svg({ id: "c-fr-paris", city: "Paris", lat: 48.85 }, { isDay: false }) !== CH.svg({ id: "c-fr-paris", city: "Paris", lat: 48.85 }, { isDay: true }), "night differs from day");
ok(!/<script|<img|javascript:/i.test(CH.svg({ id: "x", city: '<img src=x onerror=1>"&', iso2: "ZZ" })), "city names are escaped"); ok(CH.svg({}).includes("<svg") && CH.svg(null).includes("<svg"), "empty place still draws");
ok(CH.landmarkFor({ city: "Paris" }) === "tower" && CH.landmarkFor({ city: "Sydney" }) === "sails" && CH.landmarkFor({ city: "Nowhereville", isl: true }) === "light" && CH.landmarkFor({ city: "Nowhereville", sceneType: "trail" }) === "peak", "famous landmarks, island lighthouses, trail peaks");
ok(Object.keys(CH.FAMOUS).every(c => CH.LANDMARKS.includes(CH.FAMOUS[c])), "every famous city maps to a real silhouette");
ok(["polar", "cool", "temperate", "warm", "tropic"].join() === [70, 50, 40, 25, 5].map(l => CH.bandFor(l)).join() && CH.bandFor(-70) === "polar" && CH.bandFor(undefined) === "temperate", "colour band by latitude, south too");
// every city in the game draws, and they are not all alike
const cities = JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities, seen = new Set(); let max = 0;
for (const c of cities) { const s = CH.svg({ id: c.id, city: c.n, iso2: c.c, lat: c.la, lon: c.lo, isl: !!c.i }); max = Math.max(max, s.length); ok(s.startsWith("<svg") && s.endsWith("</svg>") && !/NaN|undefined/.test(s), "clean svg for " + c.n); seen.add(s.replace(/>[^<]*<\/text>/, "")); }
ok(seen.size > cities.length * 0.95, "pictures are distinct: " + seen.size + "/" + cities.length); ok(max < 9000, "largest picture " + max + " bytes");
for (const sc of ["harbor", "station", "plaza", "market", "trail", "terminal"]) ok(CH.svg({ id: "t-" + sc, city: "T", sceneType: sc }).length > 800, "scene " + sc);
// ---- voice choice
const CA = CommsAudio, V = (name, lang, o) => Object.assign({ name, lang: lang || "en-US" }, o);
ok(CA.voiceScore(V("Microsoft Aria Online (Natural)"), "en-US") > CA.voiceScore(V("Google US English"), "en-US") && CA.voiceScore(V("Google US English"), "en-US") > CA.voiceScore(V("Microsoft David Desktop"), "en-US"), "natural > Google > legacy Windows");
ok(CA.voiceScore(V("Zarvox"), "en-US") < -100 && CA.voiceScore(V("eSpeak English"), "en") < -100 && CA.voiceScore(V("Samantha (Enhanced)"), "en-US") > CA.voiceScore(V("Samantha"), "en-US"), "novelty/robotic out; enhanced Apple voices up");
const pool = [V("Microsoft David Desktop", "en-US", { default: true }), V("Zarvox"), V("Google UK English Female", "en-GB"), V("Google US English"), V("Microsoft Guy Online (Natural)")];
ok(CA.pickVoice(pool, []).name === "Microsoft Guy Online (Natural)", "best voice wins");
const picks = new Set(["chief", "mika", "luca", "elsa", "kofi", "priya"].map(id => CA.pickVoice(pool, [], "en-US", id).name)); ok(!picks.has("Zarvox") && !picks.has("Microsoft David Desktop"), "spread across voices never lands on a bad one: " + [...picks]);
ok(CA.pickVoice(pool, [], "en-US", "mika").name === CA.pickVoice(pool, [], "en-US", "mika").name, "a speaker keeps the same voice every time");
ok(CA.pickVoice(pool, ["david"]).name !== "Microsoft David Desktop", "a name hint never overrides quality");
ok(CA.pickVoice([V("Voz", "es-ES"), V("Voice", "en-US")], [], "fr-CA").lang === "en-US", "missing language falls back to English");
// ---- tuning: characters differ only a little, and never wildly
for (const [p, r] of [[0.8, 0.9], [1.25, 1.05], [1.15, 0.9], [0.85, 0.95], [2, 2], [0.1, 0.5], [null, undefined], [NaN, "x"]]) for (const v of [V("Microsoft Aria Online (Natural)"), V("Samantha"), V("Plain Voice"), null]) { const t = CA.tune({ pitch: p, rate: r }, v); ok(t.pitch >= 0.8 && t.pitch <= 1.2 && t.rate >= 0.88 && t.rate <= 1.08 && isFinite(t.pitch) && isFinite(t.rate), "tune in range for " + p + "/" + r); }
const hi = CA.tune({ pitch: 1.25, rate: 1.05 }, V("Microsoft Aria Online (Natural)")), lo = CA.tune({ pitch: 1.25, rate: 1.05 }, V("Plain Voice", "en")); ok(hi.pitch > lo.pitch && lo.pitch < 1.1, "weaker voices get less pitch bend");
ok(CA.tune({ pitch: 1, rate: 1 }, V("Plain Voice", "en")).rate === 0.97, "neutral character speaks at a calm shared base rate");
console.log("playtest-pass: " + n + " checks passed");
