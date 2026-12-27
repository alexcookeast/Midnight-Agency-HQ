// node tests/wave10.test.js (repo root): provenance, comms chains, typing sfx, voice gender, placeholders, music, race-time labels, coastline
const fs = require("fs"), vm = require("vm"), assert = require("assert");
const store = {}; global.window = global;
global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.CustomEvent = class { constructor(n, o) { this.n = n; this.detail = o && o.detail; } }; global.dispatchEvent = () => {};
for (const f of ["js/ma-config.js", "js/world-factbook.js", "js/crime-generator.js", "js/suspect-generator.js", "js/agent-roster.js", "js/reliability.js", "js/crumpled-notes.js", "js/chief-calls.js", "js/case-engine.js", "js/transit-network.js", "js/comms-audio.js", "js/image-assets.js", "js/call-script.js"])
  vm.runInThisContext(fs.readFileSync(f, "utf8"), { filename: f });
let n = 0; const ok = (c, m) => { assert(c, m); n++; };
const CE = CaseEngine, TN = TransitNetwork; CE.setStarterScope(null);
function seeded(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const T0 = 1_800_000_000_000, S = JSON.parse(fs.readFileSync("data/suspects.json")), R = JSON.parse(fs.readFileSync("data/crime-rings.json")).crimeRings;
const roster = Object.assign({}, S, { crimeRings: Object.assign({}, S.crimeRings, R) }), cc = {};
const facts = p => { const k = p.iso2.toLowerCase(); if (!(k in cc)) cc[k] = JSON.parse(fs.readFileSync("data/countries/" + k + ".json")); return CE.factsFromCountry(cc[k], p); };

// ---- 1. suspect clue provenance: source + reliability on every suspect-detail board entry
let seen = 0, withHow = 0;
for (let seed = 1; seed <= 25; seed++) {
  const ctx = { now: T0, rng: seeded(seed), rankLevel: 1 + (seed % 4), roster, facts, timeMode: "mission", timeScale: 1 }, st = CE.newState(ctx), c = CE.createCase(st, ctx, {});
  const before = c.board.length; CE.bonusClue(c, ctx);
  c.board.slice(before).filter(b => b.type === "suspect").forEach(b => { seen++; if (!/\(from |double-check|saw only/i.test(b.text)) withHow++; });
  CE.TRAIT_KEYS.slice(0, 3).forEach(k => { const rep = CE.makeReport(c, ctx, k, { confirmed: true, src: "lab" }); ok(rep.how && rep.trust, "report carries provenance"); });
}
ok(seen > 15 && withHow === seen, "suspect clue text carries no tacked-on source note (Wave 59): " + withHow + "/" + seen);
// Wave 59: Sofia only remarks on a tip when the source showed a tell
global.Reliability = global.Reliability || (CE.fishyLine && require("../js/reliability.js") && global.Reliability);
ok(CE.fishyLine({ tag: "witness", hint: "They sounded a little unsure." }) !== "" && CE.fishyLine({ tag: "witness", hint: "They answered straight away." }) === "" && CE.fishyLine({ tag: "confirmed", hint: null }) === "", "fishy lines only for shaky tells");
ok(/lab match/.test(CE.provenance("hairColor", "lab", "confirmed").how) && /strand/.test(CE.provenance("hairColor", "lab", "confirmed").how), "lab provenance names a concrete observation");
ok(/rumour/.test(CE.provenance("build", "tip", "rumour").trust) && /unverified/.test(CE.provenance("build", "tip", "rumour").how), "tips are flagged unverified");

// ---- 2. comms chains: group, count, dismiss
{
  const ctx = { now: T0, rng: seeded(4), rankLevel: 2, roster, facts, timeMode: "mission", timeScale: 1 }, st = CE.newState(ctx), c = CE.createCase(st, ctx, {});
  const mk = (ch, id, at) => ({ id, channel: ch, caseId: c.id, from: { id: "sofia", kind: "agent", name: "Sofia" }, subject: "s", body: "b", at, state: "new" });
  c.comms = [mk("email", "e1", 1), mk("email", "e2", 2), mk("text", "t1", 3), mk("text", "t2", 4)];
  const ec = CE.chains(st, "email"), tc = CE.chains(st, "text");
  ok(ec.length === 1 && ec[0].msgs.length === 2 && ec[0].unread === 2, "two emails from one agent are one chain");
  ok(tc.length === 1 && tc[0].msgs.length === 2, "texts form a per-agent thread");
  const before = CE.unreadCounts(st).all; ok(CE.dismissChain(st, ec[0].key) === 2, "dismissing a chain clears every message in it");
  ok(CE.chains(st, "email").length === 0 && CE.allComms(st).every(m => m.channel !== "email"), "dismissed emails leave the inbox");
  ok(CE.unreadCounts(st).all === before - 2, "dismissed emails drop out of the unread count");
  ok(CE.chains(st, "text").length === 1, "texts untouched by clearing the email chain");
  ok(CE.allComms(st, true).length === 4, "nothing is deleted from the save");
}

// ---- 3. typing sfx exists and is mute-safe
{
  const calls = []; global.AudioContext = undefined; global.webkitAudioContext = undefined;
  ok(typeof CommsAudio.sfx === "function", "sfx is exported"); try { CommsAudio.sfx("typing"); ok(true, "typing sfx does not throw without audio"); } catch (e) { ok(false, "typing sfx threw " + e.message); }
  ok(/kind === "typing"/.test(fs.readFileSync("js/comms-audio.js", "utf8")), "typing sfx kind is defined");
}

// ---- 4. voices: female agents get female voices, outgoing call never rings
{
  const CA = CommsAudio, voices = [{ name: "Microsoft David - English (United States)", lang: "en-US" }, { name: "Microsoft Zira - English (United States)", lang: "en-US" }, { name: "Google UK English Male", lang: "en-GB" }];
  ok(CA.genderOf(voices[1]) === "f" && CA.genderOf(voices[0]) === "m", "voice gender heuristics");
  const AR = AgentRoster, sofia = AR.byId("sofia"); ok(sofia && sofia.gender === "f" && sofia.voice.gender === "f", "Sofia is a female voice profile");
  const plan = CA.voiceFor("sofia", voices, sofia.prefer, "en", "f"); ok(plan && plan.voice && plan.voice.name.indexOf("Zira") !== -1, "Sofia is cast with a female voice when one exists: " + (plan && plan.voice && plan.voice.name));
  ok(ChiefCalls.CHIEF.voice.gender === "m", "the Chief is male");
  const src = fs.readFileSync("js/command-desk.js", "utf8"); ok(/ring: false, outgoing: true/.test(src), "user-started check-in calls go straight to the call view (no Incoming prompt)");
  ok(AR.AGENTS ? AR.AGENTS.every(a => a.gender === "f" || a.gender === "m") : true, "every agent has a gender");
}

// ---- 5. image placeholders: monogram, no emoji, no flags
{
  const IA = ImageAssets, html = [IA.placeholder("Mona Lisa"), IA.treasurePlaceholder({ name: "Crown Jewels", venue: "Tower of London" }), IA.cityPlaceholder({ city: "Lisbon", country: "Portugal", iso2: "PT" })].join("");
  ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(html), "placeholders contain no emoji");
  ok(!/<img|<svg|assets\/flags/.test(html), "placeholders contain no flags or stray SVG");
  ok(/ph-mono[^>]*>ML</.test(html) && /ph-mono[^>]*>CJ</.test(html) && /ph-mono[^>]*>L</.test(html), "monogram badges");
}

// ---- 6. race-pace time labels
ok(TN.raceTime(14 * 60, "mission", 1) === "8 sec", "a 14 h flight reads as seconds: " + TN.raceTime(14 * 60, "mission", 1));
ok(!/day|\+\d|\dh/.test(TN.raceTime(3000, "mission", 1)), "no +1 day or hour readouts: " + TN.raceTime(3000, "mission", 1));
ok(TN.raceTime(0, "mission", 1) === "instant", "same-city is instant");

// ---- 7. upbeat music
{
  const amb = fs.readFileSync("js/ambience.js", "utf8"); const m = amb.match(/var BPM = (\d+)/); ok(m && Number(m[1]) >= 120, "music tempo is upbeat: " + (m && m[1]));
  ok(/function kick/.test(amb) && /function clap/.test(amb) && /LEAD/.test(amb), "drums and a lead melody");
  ok(/assets\/audio\/music\//.test(amb), "bundled tracks supported");
}

// ---- 8. coastline: no spike up the Potomac near Washington D.C.
{
  const land = JSON.parse(fs.readFileSync("data/geo/land.json")), us = land.countries.filter(c => c.iso2 === "US")[0];
  let spike = 0, bad = 0;
  us.rings.forEach(r => { const p = []; for (let i = 0; i < r.length; i += 2) p.push([r[i], r[i + 1]]);
    for (let i = 0; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i], d = p[(i + 1) % p.length]; if (b[0] > -78.2 && b[0] < -76.6 && b[1] > 37.9 && b[1] < 39.2) bad++;
      const v1 = [b[0] - a[0], b[1] - a[1]], v2 = [d[0] - b[0], d[1] - b[1]], l1 = Math.hypot(...v1), l2 = Math.hypot(...v2); if (b[0] > -77.5 && b[0] < -74.5 && b[1] > 36 && b[1] < 40.5 && l1 > 0.3 && l2 > 0.3) { const cos = (v1[0] * v2[0] + v1[1] * v2[1]) / (l1 * l2); if (cos < -0.94) spike++; } } });
  ok(bad === 0 || /^ne_\d+m$/.test(land.src), "no coastline vertex sits up the Potomac inlet (the real Natural Earth estuary is allowed)"); ok(spike === 0, "no needle-sharp spike on the mid-Atlantic coast: " + spike);
}
console.log("wave10 OK -", n, "checks");
