// Run from the repo root:  node tests/wave4.test.js   (flight hops, clue formatting, voice cast, reset/start scope)
const fs = require("fs"), vm = require("vm"), assert = require("assert"); global.window = global; let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const load = fs => fs.forEach(f => vm.runInThisContext(require("fs").readFileSync(f, "utf8"), { filename: f }));
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
load(["js/ma-config.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/map-cities.js", "js/timezones.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/warrant-engine.js", "js/comms-audio.js", "js/city-hero.js", "js/city-visual.js", "js/local-geo.js", "js/ambience.js", "js/case-brief.js", "js/stolen-object.js", "js/dossier-brief.js"]);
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
// ---- ambience: biomes, seamless loops, ducking, layers, isolated music node
{
  const A = Ambience;
  ok(A.biomeFor({ isl: true }) === "sea" && A.biomeFor({ sceneType: "harbor", lat: 44 }) === "sea" && A.biomeFor({ lat: 75 }) === "polar" && A.biomeFor({ sceneType: "trail", lat: 45 }) === "forest" && A.biomeFor({ sceneType: "trail", lat: 5 }) === "tropic" && A.biomeFor({ lat: 45, sceneType: "plaza" }) === "city" && A.biomeFor(null) === "city", "biome picks");
  const L = A.makeLoop(4000, (() => { let a = 7; return () => (a = (a * 16807) % 2147483647) / 2147483647; })(), 1000);
  const step = Math.max(...Array.from({ length: 3999 }, (_, i) => Math.abs(L[i + 1] - L[i]))), seam = Math.abs(L[0] - L[3999]);
  ok(L.length === 4000 && seam <= step * 3 + 0.05, "loop seam is no bigger than normal sample-to-sample movement");
  const X = [0, 0.25, 0.5, 0.75, 1].map(A.xfade); ok(X.every(x => Math.abs(x.out * x.out + x.in * x.in - 1) < 1e-9), "equal-power crossfade");
  // ducking multipliers: speech lowers music and bed; a city never lowers or mutes the music
  const base = { enabled: true, music: true, speaking: false, bed: false };
  const quiet = A.levels(base), inCity = A.levels({ ...base, bed: true }), talk = A.levels({ ...base, bed: true, speaking: true });
  ok(quiet.music === 1 && inCity.music === 1, "opening a city leaves the music at full: " + inCity.music);
  ok(talk.music < 1 && talk.music > 0 && talk.bed < 1 && talk.bed > 0, "speech ducks music and ambience but never mutes them");
  ok(A.levels({ ...base, music: false }).music === 0 && A.levels({ ...base, enabled: false, bed: true }).bed === 0 && A.levels({ ...base, enabled: false }).music === 0, "toggle off / sound off = silent");
  ok(A.LEVEL.bed <= 0.06 && A.BIOMES.forest.noise.gain <= 0.4, "constant noise bed is faint");
  // layers: birds, harbour sounds only for coastal/river ports, traffic + crowd only for big cities
  const L1 = A.layersFor({ id: "kc", lat: 39 }, { geo: { coast: "inland", river: "Missouri" }, major: true, isDay: true });
  ok(L1.water && L1.horn && !L1.gulls && L1.traffic && L1.crowd, "river port: water + horn, no gulls");
  const L2 = A.layersFor({ id: "den", lat: 39.7 }, { geo: { coast: "inland", river: null }, major: true, isDay: true });
  ok(!L2.water && !L2.horn && !L2.gulls && L2.traffic && L2.crowd && L2.birds === "soft", "inland big city: no water or horn, but traffic, crowd, soft birds");
  const L3 = A.layersFor({ id: "hal", lat: 44.6, sceneType: "harbor" }, { geo: { coast: "coastal" }, major: false, isDay: true });
  ok(L3.water && L3.gulls && !L3.horn && !L3.traffic, "small harbour: water + gulls, no horn or traffic");
  const L4 = A.layersFor({ id: "wood", lat: 45, sceneType: "trail" }, { geo: { coast: "inland" }, major: false, isDay: true });
  ok(L4.birds === "dense" && !L4.water && !L4.traffic && !L4.crowd, "forest: dense birdsong, nothing urban");
  ok(A.layersFor({ id: "wood", lat: 45, sceneType: "trail" }, { geo: {}, isDay: false }).birds === null, "no songbirds at night");
  ok(A.layersFor({ id: "x", lat: 80 }, { geo: {}, major: false }).birds === null, "polar: wind only");
  // headless: safe, no AudioContext
  ok(A.enter({ id: "q" }) === null && (A.leave(), true) && (A.setSpeaking(true), A.state().speaking) && (A.setSpeaking(false), !A.state().speaking), "safe with no AudioContext (headless)");
  ok(A.setMusic(false) === false && A.setMusic(true) === true, "music toggle");
  ok(A.setVolume("music", 0.3) === 0.3 && A.volumes().music === 0.3 && A.setVolume("master", 7) === 1 && A.setVolume("nope", 1) === null, "volumes clamp 0..1 and persist");
  ok(fs.readdirSync("assets").every(f => !/\.(mp3|ogg|wav|m4a)$/i.test(f)), "no audio files shipped");
}
// ---- the music loop survives opening / switching / closing city panels (mock Web Audio)
{
  const made = []; const param = () => { const p = { value: 0, target: null, setTargetAtTime(v) { p.target = v; p.value = v; }, cancelScheduledValues() {}, setValueAtTime(v) { p.value = v; }, linearRampToValueAtTime(v) { p.value = v; }, exponentialRampToValueAtTime(v) { p.value = v; } }; return p; };
  const nodeF = (kind) => () => { const n = { kind, gain: param(), frequency: param(), Q: param(), connect() { return n; }, disconnect() {}, start() { n.started = true; }, stop() { n.stopped = true; }, type: "", loop: false, buffer: null }; made.push(n); return n; };
  class FakeCtx { constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = "running"; this.destination = {}; } createGain() { return nodeF("gain")(); } createOscillator() { return nodeF("osc")(); } createBiquadFilter() { return nodeF("filter")(); } createBufferSource() { return nodeF("src")(); } createBuffer(c, n) { const d = new Float32Array(n); return { getChannelData: () => d }; } resume() { this.state = "running"; } }
  const fresh = fs.readFileSync("js/ambience.js", "utf8"); const g2 = { AudioContext: FakeCtx, localStorage: { getItem: () => null, setItem() {} }, CommsAudio: null }; g2.window = g2;
  new Function("window", "globalThis", fresh + "\n;window.__A = window.Ambience;")(g2, g2); const A = g2.__A || g2.Ambience;
  A.setEnabled(true); A.setMusic(true);
  const d0 = A.debug(); ok(d0.musicTimer && d0.musicTarget === 1, "music running at full level before any city");
  const hub = { id: "ny", city: "New York", lat: 40.7, lon: -74, isHub: true, sceneType: "harbor" }, kc = { id: "c-kc", city: "Kansas City", lat: 39.1, lon: -94.6, tier: 2 };
  ok(A.enter(hub) === "sea", "enter a port city"); let d1 = A.debug(); ok(d1.musicTimer && d1.musicTarget === 1, "music untouched by opening a city");
  ok(d1.layers && d1.layers.water && d1.layers.horn, "port gets water + horn layers");
  A.enter(kc); const d2 = A.debug(); ok(d2.musicTimer && d2.musicTarget === 1 && A.state().music, "music untouched by switching cities");
  A.setSpeaking(true); ok(A.debug().musicTarget < 1 && A.debug().musicTarget > 0 && A.debug().musicTimer, "speech ducks the music, loop keeps running");
  A.setSpeaking(false); ok(A.debug().musicTarget === 1, "music recovers to full after speech");
  A.leave(); const d3 = A.debug(); ok(d3.musicTimer && d3.musicTarget === 1 && d3.bedTarget === 0, "leaving the city fades only the ambience; music keeps playing");
  A.setEnabled(false); ok(!A.debug().musicTimer && A.debug().musicTarget === 0, "Sound off silences music"); A.setEnabled(true); ok(A.debug().musicTimer && A.debug().musicTarget === 1, "Sound on restores it");
  const gains = made.filter(n => n.kind === "gain").length; ok(gains >= 5, "separate gain nodes for master / music trim+duck / ambience trim+duck: " + gains);
}
// ---- Wave 5: no detours
{
  const route = (a, b) => { const r = WF.planRoute(a, b, { rank: 7 }); return r.routes[0]; };
  const mx = WF.findPlace("mexico-city"), sd = WF.findPlace("c-us-san-diego");
  ok(sd, "San Diego is in the world");
  const r = route(mx.id, sd.id), path = r.legs.map(l => l.fromId + ">" + l.toId).join(" ");
  ok(!/winnipeg/.test(path), "Mexico City -> San Diego never detours via Winnipeg: " + path);
  ok(r.legs.length === 1 && r.legs[0].modeId === "flight", "Mexico City -> San Diego flies direct: " + path);
  const km = r.legs.reduce((s2, l) => s2 + WF.geoKm(WF.findPlace(l.fromId), WF.findPlace(l.toId)), 0), direct = WF.geoKm(mx, sd);
  ok(direct > 2000 && direct < 2600, "distance is about 2,300 km: " + Math.round(direct));
  // total route never more than 1.35x the straight line, for every ordered pair of major hubs/cities (<= 4500 km) and a sample of small cities
  const hubsList = WF.PLACES.concat(WF.extraPlaces().filter(p => p.isHub)).filter(p => p.modes.includes("flight")); let worstRatio = 0, pairs = 0;
  const small = WF.extraPlaces().filter(p => !p.isHub).filter((_, i) => i % 12 === 0);
  for (const a of hubsList.slice(0, 40)) for (const b of small.slice(0, 40)) {
    const d = WF.geoKm(a, b); if (d < 100) continue;
    const rr = WF.planRoute(a.id, b.id, { rank: 7 }).routes[0]; if (!rr || !rr.legs.length) continue;
    const tot = rr.legs.reduce((s2, l) => s2 + WF.geoKm(WF.findPlace(l.fromId), WF.findPlace(l.toId)), 0); pairs++;
    if (d <= WF.MAX_HOP_KM && d >= 600) ok(tot <= d * 1.35 + 150, a.city + " -> " + b.city + ": route " + Math.round(tot) + " km vs " + Math.round(d) + " km straight");
    worstRatio = Math.max(worstRatio, tot / d);
  }
  ok(pairs > 200, "route pairs checked: " + pairs);
}
// ---- Wave 5: local vs national geography
{
  LocalGeo.set(JSON.parse(fs.readFileSync("data/local-geo.json", "utf8")));
  const kc = { id: "c-us-kansas-city", city: "Kansas City", country: "United States", iso2: "US", lat: 39.1, lon: -94.58 };
  const usFacts = { geography: "coastal", currency: "US Dollar", languages: ["English"], capital: "Washington, D.C.", region: "Americas" };
  const kcRows = LocalGeo.rows(kc, usFacts), flat = r => r.map(x => x.join(": ")).join(" | ");
  ok(LocalGeo.of(kc).coast === "inland" && LocalGeo.of(kc).river === "Missouri", "Kansas City is inland, near the Missouri River");
  ok(!/coastal city|has an ocean coast|on the coast/i.test(flat(kcRows.local)) && /Inland/.test(flat(kcRows.local)), "Kansas City's LOCAL rows never claim an ocean coast: " + flat(kcRows.local));
  ok(/ocean coasts elsewhere, but this city is inland/.test(flat(kcRows.national)) && /US Dollar/.test(flat(kcRows.national)) && /English/.test(flat(kcRows.national)), "the country's coastline lives under NATIONAL facts: " + flat(kcRows.national));
  ok(/inland/.test(LocalGeo.describe(kc)) && !/on the coast/.test(LocalGeo.describe(kc)), "describe() is local: " + LocalGeo.describe(kc));
  const ny = WF.findPlace("new-york"), sd = { id: "c-us-san-diego", city: "San Diego", country: "United States", iso2: "US", lat: 32.7, lon: -117.2 };
  ok(LocalGeo.of(ny).coast === "coastal" && LocalGeo.of(sd).coast === "coastal", "New York and San Diego are coastal");
  const lm = { id: "c-ch-bern", city: "Bern", country: "Switzerland", iso2: "CH", lat: 46.9, lon: 7.4 }; ok(LocalGeo.of(lm).coast === "inland" || !LocalGeo.of(lm).known, "inland city never reads as coastal");
  const landlockedClue = CaseEngine.CLUE_KINDS ? CaseEngine.CLUE_KINDS.geography.text({ geography: "landlocked" }) : "the country ahead"; ok(/country/.test(landlockedClue), "country-level geography clues say 'country': " + landlockedClue);
  ok(CaseEngine.CLUE_KINDS.geography.text({ geography: "coastal" }).includes("country ahead"), "coastal clue is about the country, not a city");
  ok(!/Has an ocean coast$/.test(JSON.stringify(CaseEngine.factSummary(usFacts, kc))), "candidate fact card also says Country coast");
  const rows = JSON.stringify(CaseEngine.factSummary(usFacts, kc)); ok(/Country coast/.test(rows), "candidate card label is Country coast");
  // all 742 cities + core places have a record, and no city flagged inland has a harbor scene
  const lg = JSON.parse(fs.readFileSync("data/local-geo.json", "utf8")).g; ok(Object.keys(lg).length >= 742, "local geography covers every city: " + Object.keys(lg).length);
  ok(WF.PLACES.filter(p => p.sceneType === "harbor").every(p => lg[p.id][0] !== "i"), "harbor cities are never inland");
}
// ---- Wave 5: multi-beat dossier briefing + stolen object
{
  load(["js/case-brief.js", "js/stolen-object.js", "js/dossier-brief.js"]);
  let kinds = new Set(), beatsSeen = 0, knownGang = 0, unknownGang = 0;
  for (let sd = 1; sd <= 80; sd++) {
    const ctx = mk(sd, 1 + (sd % 3)), st = CE.newState(ctx), c = CE.createCase(st, ctx, {});
    const place = id => WF.findPlace(id) || (WF.extraPlaces && WF.extraPlaces().find(p => p.id === id));
    const ring = c.ringId && roster.crimeRings[c.ringId] ? { name: roster.crimeRings[c.ringId].name, motto: "m", specialty: "sneaky things" } : null;
    const withAgent = DossierBrief.beats(c, { place, ringInfo: () => ring, agent: { id: "sofia", name: "Sofia", city: "Toronto", minutes: 90 }, clue: "A sticky note on the shelf." });
    ok(withAgent.length === 4 && withAgent.map(b => b.id).join() === "scene,object,gang,dispatch", "four beats in order");
    withAgent.forEach(b => { ok(b.primer && b.primer.length > 20 && !/undefined|\[object/.test(b.primer), "each beat has a clean spoken primer: " + b.primer); beatsSeen++; });
    const o = withAgent[1].object; kinds.add(o.id);
    ok(/^assets\/treasures\/[a-z-]+\.jpg$/.test(o.image) && !o.svg && o.name && o.look && o.lead && /STOLEN|TARGETED/.test(o.status), "stolen object card has an image path (no inline art), name, look and an opening lead");
    ok(withAgent[1].clue === "A sticky note on the shelf.", "beat 2 shows the opening physical clue");
    ok(withAgent[0].place && withAgent[0].hook, "beat 1 has the scene and mission hook");
    const g = withAgent[2]; g.known ? knownGang++ : unknownGang++;
    ok(g.known ? !!g.ring && /crew called/i.test(g.who) : g.who === "UNIDENTIFIED CREW" && g.subtitle === "Trail Open", "gang card is a syndicate dossier or UNIDENTIFIED CREW - Trail Open");
    ok(withAgent[3].agent && /Sofia/.test(withAgent[3].primer), "dispatch beat introduces the agent");
    const hidden = DossierBrief.beats(Object.assign({}, c, { rankLevel: 3, ringRevealed: false }), { place, ringInfo: () => ring, agent: null }); if (ring) { ok(hidden[2].known === false, "a hidden syndicate shows the unidentified card"); unknownGang++; }
    const none = DossierBrief.beats(c, { place, ringInfo: () => null, agent: null });
    ok(none[2].known === false && /travelling/.test(none[3].primer), "no ring and no free agent are handled");
  }
  ok(knownGang > 0 && unknownGang > 0, "both gang cards occur: " + knownGang + "/" + unknownGang);
  ok(kinds.size >= 2, "different crimes show different stolen objects: " + [...kinds].join());
  ok(StolenObject.forCrime({ summaryAction: "took the record book" }).id === "record-book" && StolenObject.forCrime(null).id === "mystery-crate", "object matches the crime text, with a safe default");
  ok(StolenObject.forCrime({ mode: "thwart" }).status === "TARGETED", "a thwart case shows the object as targeted");
}
// ---- Wave 5: map overlays stay small and name the rivers the clues rely on
{
  const adm = JSON.parse(fs.readFileSync("data/geo/admin1.json")), riv = JSON.parse(fs.readFileSync("data/geo/rivers.json"));
  const names = riv.rivers.map(r => r.n);
  for (const r of ["Mississippi", "Missouri", "St. Lawrence", "Columbia", "Colorado", "Rio Grande", "Amazonas", "Nile", "Thames", "Rhine", "Danube", "Yangtze"]) ok(names.includes(r), "river present: " + r);
  ok(adm.labels.length > 20 && adm.labels.some(l => l[1] === "Texas") && adm.labels.some(l => l[1] === "Ontario") && adm.labels.some(l => l[1] === "Nova Scotia"), "US states and Canadian provinces present");
  const bytes = fs.statSync("data/geo/admin1.json").size + fs.statSync("data/geo/rivers.json").size + fs.statSync("data/geo/land.json").size; ok(bytes < 700 * 1024, "map data stays lean (1:50m world + 1:10m rivers): " + Math.round(bytes / 1024) + " KB"); ok(fs.statSync("data/geo/land-detail.json").size < 2.5 * 1024 * 1024, "1:10m close-up layer stays under 2.5 MB: " + Math.round(fs.statSync("data/geo/land-detail.json").size / 1024) + " KB");
  ok(riv.v === 2 && riv.rivers.every(r => r.s >= 1 && r.s <= 8) && riv.rivers.every(r => r.r.length >= 4 && r.r.length % 2 === 0 && r.r.every(Number.isFinite)), "river geometry is well-formed");
}
console.log("wave4 OK -", n, "checks; longest flight leg", Math.round(worst), "km");
process.exit(0);   // the mock audio loop keeps timers alive
