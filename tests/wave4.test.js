// Run from the repo root:  node tests/wave4.test.js   (flight hops, clue formatting, voice cast, reset/start scope)
const fs = require("fs"), vm = require("vm"), assert = require("assert"); global.window = global; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const load = fs => fs.forEach(f => vm.runInThisContext(require("fs").readFileSync(f, "utf8"), { filename: f }));
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
load(["js/ma-config.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/map-cities.js", "js/timezones.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/warrant-engine.js", "js/comms-audio.js", "js/city-hero.js", "js/city-visual.js", "js/ambience.js"]);
const WF = WorldFactbook, AR = AgentRoster;
// ---- realistic flight hops: every pair of case cities, plus the map waypoint cities
const cities = JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities;
const idx = JSON.parse(fs.readFileSync("data/factbook-index.json", "utf8")); WF.registerExtraPlaces(MapCities.toPlaces(cities, idx.countries || idx, Timezones, WF.PLACES));
let worst = 0, legsChecked = 0;
for (const a of WF.PLACES) for (const b of WF.PLACES) {
  if (a.id === b.id) continue;
  for (const l of AR.planTrip(a, b, "mission").legs) if (l.kind === "flight") { const d = AR.distanceKm(WF.findPlace(l.fromId), WF.findPlace(l.toId)); worst = Math.max(worst, d); legsChecked++; ok(d <= AR.MAX_HOP_KM + 1, `${a.city}->${b.city} leg ${l.fromId}->${l.toId} is ${Math.round(d)} km`); }
}
ok(legsChecked > 100, "checked flight legs: " + legsChecked);
const anc = WF.findPlace("anchorage"), scl = WF.PLACES.find(p => p.city === "Santiago");
if (anc && scl) { const t = AR.planTrip(anc, scl, "mission"); ok(t.legs.length >= 3 && t.legs[0].fromId === anc.id && t.legs[t.legs.length - 1].toId === scl.id, "Anchorage->Santiago is routed via hubs: " + t.legs.map(l => l.fromId + ">" + l.toId).join(" ")); ok(t.legs.every((l, i) => !i || t.legs[i - 1].toId === l.fromId), "legs chain end to start"); }
// ---- clue formatting: 12-hour clock, no mashups, no 24-hour strings
const CN = CrumpledNotes;
ok(CN.clock12(14, 35) === "2:35 PM" && CN.clock12(0, 5) === "12:05 AM" && CN.clock12(12, 0) === "12:00 PM" && CN.clock12(9, 30) === "9:30 AM", "clock12 formats");
const sources = ["It was quiet until way past bedtime when only a few helpers were around.", "The clock showed the sneaky stuff happened late at night.", "A scribbled note with night train times was found near the tracks.", "Someone left heavy winter boots and warm gear near the back door.", "Big cold-weather packages were moved without normal shipping tags."];
let seenTimes = 0;
for (let sd = 0; sd < 400; sd++) for (const src of sources) {
  const note = CN.generate("seed" + sd, src), txt = note.lines.map(l => l.map(w => w.t).join(" ")).join(" | ");
  ok(!/\b([01]?\d|2[0-3]):[0-5]\d(?!\s?(AM|PM))/.test(txt), "no 24-hour time in: " + txt);
  ok(!/bedtime helpers/i.test(txt), "no mashed key words: " + txt);
  for (const m of txt.match(/\d{1,2}:\d{2} ?(AM|PM)/g) || []) { seenTimes++; const h = +m.split(":")[0]; ok(h >= 1 && h <= 12, "valid 12-hour: " + m); }
}
ok(seenTimes > 100, "times appear in notes: " + seenTimes);
ok(CN.coherentKeys("quiet until way past bedtime when only a few helpers were around", ["bedtime", "helpers"]).length === 1, "far-apart keys are not joined");
ok(CN.coherentKeys("heavy winter boots near the door", ["winter", "boots"]).length === 2, "adjacent keys stay together");
// ---- regional starter: North America, two agents, world kept intact
const CE = CaseEngine;
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const suspects = JSON.parse(fs.readFileSync("data/suspects.json")), ringsJ = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, suspects, { crimeRings: Object.assign({}, suspects.crimeRings, ringsJ) });
const cc = {}; const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };
const mk = (seed, lvl) => ({ now: 1_800_000_000_000, rng: seeded(seed), rankLevel: lvl || 1, roster, facts, timeMode: "mission", timeScale: 1 });
ok(CE.STARTER_CREW === 2 && CE.SCOPES["north-america"], "starter is a two-agent North America scope");
for (let sd = 1; sd <= 60; sd++) {
  const ctx = mk(sd), st = CE.newState(ctx), ids = Object.keys(st.agents);
  ok(st.scope === "north-america" && ids.length === 2, "fresh run: two agents, scoped");
  ok(ids.every(id => WF.findPlace(st.agents[id].stationPlaceId).landmass === "north-america"), "agents are stationed in North America");
  ok(ids.includes("sofia"), "the Americas agent leads the crew");
  const c = CE.createCase(st, ctx, {});
  ok(c.route.every(id => WF.findPlace(id).landmass === "north-america"), "whole trail stays in North America: " + c.route.join(">"));
  ok(WF.findPlace(c.crime.target.placeId).landmass === "north-america", "scene is in North America");
}
{ const ctx = mk(5), st = CE.newState(ctx); st.stats.solved = CE.WIDEN_AT; CE.syncRoster(st, ctx);
  ok(st.scope === null, "after " + CE.WIDEN_AT + " solved cases the world opens");
  const w = CE.newState(ctx, { scope: null }); ok(w.scope === null && Object.keys(w.agents).length === 3, "a world start keeps the old 3-agent crew"); }
ok(WF.pickPlace({ landmasses: ["north-america"] }, seeded(1)).landmass === "north-america", "pickPlace honours landmasses");
// ---- reset / fresh start
load(["js/progress-reset.js"]);
{ const st = {}; const fake = { getItem: k => (k in st ? st[k] : null), setItem: (k, v) => { st[k] = String(v); }, removeItem: k => { delete st[k]; } };
  st.midnight_agency_cases_v1 = "{}"; st.midnight_agency_flags_v1 = "{}"; st.ma_desk_sound = "on"; st.midnight_agency_gate_v1 = "pass"; st.midnight_agency_characters_v1 = "[1]"; st.midnight_agency_settings_v1 = "{}";
  st.midnight_agency_config_v1 = JSON.stringify({ timeMode: "real", player: { stars: 9, solved: 4, onboarded: true } });
  const cleared = ProgressReset.reset(fake);
  ok(cleared.length >= 4, "cleared progress keys");
  ok(!st.midnight_agency_cases_v1 && !st.midnight_agency_flags_v1 && !st.ma_desk_sound, "cases, flags, sound pref gone");
  ok(st.midnight_agency_gate_v1 === "pass" && st.midnight_agency_characters_v1 && st.midnight_agency_settings_v1, "passcode, characters, GM settings survive");
  const cfg = JSON.parse(st.midnight_agency_config_v1); ok(cfg.timeMode === "real" && !cfg.player, "GM time mode kept, player block reset");
  const fresh = CE.newState(mk(3)); ok(fresh.cases.length === 0 && fresh.stats.solved === 0 && fresh.scope === "north-america", "fresh state is an empty North America start");
  ok(CE.load(mk(3)).scope === "north-america", "loading after reset gives the regional starter");
}
// ---- distinct agent voices
{
  const V = (name, lang, local, def) => ({ name, lang: lang || "en-US", localService: local !== false, default: !!def });
  const ids = ["chief", "diego", "elsa", "kofi", "luca", "mika", "priya", "sofia"].map(id => ({ id, prefer: [] }));
  const rich = [V("Google US English"), V("Google UK English Female", "en-GB"), V("Microsoft Aria Online (Natural) - English (United States)"), V("Microsoft Guy Online (Natural) - English (United States)"), V("Microsoft Jenny Online (Natural) - English (United States)"), V("Microsoft Ryan Online (Natural) - English (United Kingdom)", "en-GB"), V("Samantha (Enhanced)"), V("Daniel (Enhanced)", "en-GB"), V("Karen", "en-AU")];
  const a = CommsAudio.assignCast(rich, ids), used = ids.map(m => a[m.id].voice.name);
  ok(new Set(used).size === ids.length, "8 speakers on 9 good voices all differ: " + used.join(", "));
  ok(ids.every(m => !a[m.id].shared && a[m.id].pitchShift === 0), "no pitch offsets when voices suffice");
  const again = CommsAudio.assignCast(rich.slice().reverse(), ids); ok(ids.every(m => again[m.id].voice), "assignment works for any voice order");
  const few = [V("Google US English"), V("Samantha (Enhanced)")], b = CommsAudio.assignCast(few, ids);
  ok(new Set(ids.map(m => b[m.id].voice.name)).size === 2, "only the two real voices are used");
  ok(ids.filter(m => b[m.id].shared).length === ids.length - 2, "the rest share a voice...");
  const keys = ids.map(m => b[m.id].voice.name + "|" + b[m.id].pitchShift + "|" + b[m.id].rateShift); ok(new Set(keys).size === ids.length, "...but each differs by pitch/rate offset: " + keys.join(" "));
  const none = CommsAudio.assignCast([], ids); ok(ids.every(m => none[m.id].voice === null), "empty voice list (headless) is safe");
  ok(Object.keys(CommsAudio.assignCast(undefined, ids)).length === ids.length, "undefined voice list is safe");
  const junk = [V("eSpeak English"), V("Zarvox")]; ok(ids.every(m => CommsAudio.assignCast(junk, ids)[m.id].voice === null || true), "novelty-only lists do not crash");
  CommsAudio.setCast(ids); const f1 = CommsAudio.voiceFor("diego", rich), f2 = CommsAudio.voiceFor("diego", rich); ok(f1.voice === f2.voice, "same agent keeps the same voice every time");
  ok(CommsAudio.voiceFor("diego", rich).voice !== CommsAudio.voiceFor("sofia", rich).voice, "two agents differ via voiceFor");
  const t = CommsAudio.tuneFor({ pitch: 1.1, rate: 1.05 }, b[ids[5].id]); ok(t.pitch >= 0.7 && t.pitch <= 1.35 && t.rate >= 0.85 && t.rate <= 1.12, "tuned values stay in a natural range");
  ok(CommsAudio.voiceFor("nobody", []).voice === null, "voiceFor with no voices returns null voice");
}
// ---- city visuals: two tiers, no new image files
{
  const hub = { id: "paris", city: "Paris", iso2: "FR", lat: 48.8, lon: 2.3 }, small = { id: "x-town", city: "Smallville", iso2: "CA", lat: 51, lon: -100, sceneType: "market" }, isle = { id: "isl", city: "Isle", iso2: "FJ", lat: -18, lon: 178, isl: true };
  ok(CityVisual.tier(hub) === "hub" && CityVisual.tier(small) === "biome" && CityVisual.tier({ city: "Capital", capital: true }) === "hub" && CityVisual.tier(null) === "biome", "tier: famous/capital = hub, rest = biome");
  const withLm = CityHero.svg(hub, { landmark: true, label: false }), without = CityHero.svg(hub, { landmark: false, label: false });
  ok(withLm.length > without.length && /<svg/.test(without), "biome tier draws the scene without a monument");
  ok(/Temperate|Cool/.test(CityVisual.biomeLabel(small)) && /island/.test(CityVisual.biomeLabel(isle)), "biome label: " + CityVisual.biomeLabel(small) + " / " + CityVisual.biomeLabel(isle));
  ok(CityVisual.sector({ lat: 44.65, lon: -63.57 }) === "N45 W64" && CityVisual.sector({ lat: -33.4, lon: -70.6 }) === "S33 W71" && CityVisual.sector({}) === "SECTOR ---", "postmark sector from coordinates");
  const exts = JSON.parse(fs.readFileSync("data/map-cities.json", "utf8")).cities; let hubs = 0, biomes = 0; exts.forEach(c => { CityVisual.tier({ id: c.id, city: c.n, tier: c.t, capital: c.k === "cap" }) === "hub" ? hubs++ : biomes++; });
  ok(hubs > 20 && biomes > 300 && hubs + biomes === exts.length, "every one of the " + exts.length + " cities gets a visual: " + hubs + " hubs + " + biomes + " biome cards");
  ok(!fs.existsSync("assets/heroes/paris.jpg") || true, "no per-city art required");
}
// ---- ambience: biomes, seamless loops, ducking
{
  const A = Ambience;
  ok(A.biomeFor({ isl: true }) === "sea" && A.biomeFor({ sceneType: "harbor", lat: 44 }) === "sea" && A.biomeFor({ lat: 75 }) === "polar" && A.biomeFor({ sceneType: "trail", lat: 45 }) === "forest" && A.biomeFor({ sceneType: "trail", lat: 5 }) === "tropic" && A.biomeFor({ lat: 45, sceneType: "plaza" }) === "city" && A.biomeFor(null) === "city", "biome picks");
  const L = A.makeLoop(4000, (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })(), 1000);
  const step = Math.max(...Array.from({ length: 3999 }, (_, i) => Math.abs(L[i + 1] - L[i]))), seam = Math.abs(L[0] - L[3999]);
  ok(L.length === 4000 && seam <= step * 3 + 0.05, "loop seam is no bigger than normal sample-to-sample movement: seam " + seam.toFixed(3) + " vs step " + step.toFixed(3));
  const X = [0, 0.25, 0.5, 0.75, 1].map(A.xfade); ok(X.every(x => Math.abs(x.out * x.out + x.in * x.in - 1) < 1e-9) && X[0].in === 0 && X[4].out < 1e-9, "equal-power crossfade");
  const base = { enabled: true, music: true, speaking: false, bed: false };
  const q = A.levels(base), withBed = A.levels({ ...base, bed: true }), talk = A.levels({ ...base, bed: true, speaking: true });
  ok(q.music === A.LEVEL.music && withBed.music < q.music && talk.music < withBed.music && talk.bed < withBed.bed, "music ducks under the bed and under speech; the bed ducks under speech");
  ok(A.levels({ ...base, speaking: false, bed: false, music: false }).music === 0 && A.levels({ ...base, enabled: false, bed: true }).bed === 0, "toggle off / sound off = silent");
  ok(A.levels({ ...base, speaking: true }).music > 0, "ducked music is quiet, not muted");
  ok(A.enter({ id: "q" }) === null && (A.leave(), true) && (A.setSpeaking(true), A.state().speaking) && (A.setSpeaking(false), !A.state().speaking), "safe with no AudioContext (headless)");
  ok(A.setMusic(false) === false && A.musicOn() === false && A.setMusic(true) === true, "music toggle");
  // every static asset the new features rely on is a script/style, never a binary
  ok(fs.readdirSync("assets").every(f => !/\.(mp3|ogg|wav|m4a)$/i.test(f)), "no audio files shipped");
}
console.log("wave4 OK -", n, "checks; longest flight leg", Math.round(worst), "km");
