/* Characters: one record per person in the game (suspect, agent, chief, contact), edited in the GM Suite and read by the game.
   This module is pure + storage only (Node-testable). It owns: the record model, strict normalising of anything that is
   loaded or imported, local persistence, JSON import/export, a seeded random generator, and the bridges the game uses:
     portraitFor(ch)  -> { profile, opts }   for SketchOverlay.node / compose
     voiceFor(ch)     -> { pitch, rate, volume, lang } | null   for CommsAudio
     scriptFor(ch, nodeId, vars) -> a CallScript script, or null
   Nothing here can break the game: every bad value is replaced by a safe default and reported in `problems`.

   Record:
   { id, displayName, realName, role: suspect|agent|chief|contact, active,
     portrait: { mode: composite|image|fallback, customImage, slots: { head, hair, facial, glasses, hats, neckwear, props },
                 frame: dossier|call, stamp: WANTED|IDENTIFIED|CAUGHT|null, skin, hairColor, eyeColor },
     traits: { visual[], personality[], region, languages[], currencies[], notes },
     voice: { enabled, pitch, rate, volume, preferredLang },
     dialogue: { <nodeId>: { text, cue, choices: [ { label, matchKeywords[], nextNodeId, effects: { trustDelta, grantClue, setFlag } } ] } } } */
(function (global) {
  "use strict";
  var STORAGE_KEY = "midnight_agency_characters_v1", FLAGS_KEY = "midnight_agency_flags_v1";
  var FORMAT = "midnight-agency-characters";
  var ROLES = ["suspect", "agent", "chief", "contact"], MODES = ["composite", "image", "fallback"], FRAMES = ["dossier", "call"];
  var STAMPS = ["WANTED", "IDENTIFIED", "CAUGHT"], CUES = ["none", "ring", "chime", "click", "radio"];
  var SKINS = ["fair", "olive", "tan", "warm-brown", "deep-brown"], HAIRCOLORS = ["black", "dark-brown", "light-brown", "blonde", "red-auburn", "silver-gray"], EYES = ["brown", "hazel", "green", "blue", "gray"];
  var SLOT_KEYS = ["head", "hair", "facial", "glasses", "hats", "neckwear", "props"];
  // The editor's slot names -> the sketch system's slot names
  var SLOT_MAP = { head: "base", hair: "hair", facial: "facial", glasses: "eyewear", hats: "headwear", neckwear: "neckwear", props: "prop" };
  var ENTRY_NODES = ["start", "welcome", "fieldCheckIn", "interrogation", "voicemail"];
  var LIMITS = { characters: 200, nodes: 20, choices: 6, tags: 12, importBytes: 1500000 };

  function str(v, max) { return typeof v === "string" || typeof v === "number" ? String(v).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : ""; }
  function pick(v, list, dflt) { return list.indexOf(v) >= 0 ? v : dflt; }
  function num(v, lo, hi, dflt) { if (v === null || v === undefined || v === "" || typeof v === "boolean") return dflt; v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : dflt; }
  function tags(v, max, per) {
    var src = Array.isArray(v) ? v : typeof v === "string" ? v.split(",") : [], out = [];
    src.forEach(function (t) { t = str(t, per); if (t && out.map(function (x) { return x.toLowerCase(); }).indexOf(t.toLowerCase()) < 0 && out.length < max) out.push(t); });
    return out;
  }
  function slug(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32); }
  function partId(v) { v = typeof v === "string" ? v.trim() : ""; return /^[a-z0-9][a-z0-9_-]{0,39}$/i.test(v) ? v : null; }   // any id: new artwork can be tried before it is in the manifest
  // Pictures: a relative path inside the game, an https address, or an inline image. Anything else (javascript:, file:, ...) is refused.
  function imagePath(v) {
    v = typeof v === "string" ? v.trim() : ""; if (!v || v.length > 2000) return null;
    if (/^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+\/=]+$/.test(v) && v.length < 400000) return v;
    if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return /^https:\/\/[^\s"'<>]+$/i.test(v) ? v : null;
    if (/^\/\//.test(v) || v.indexOf("..") >= 0 || /["'<>\s\\]/.test(v)) return null;
    return v;
  }

  function normaliseNode(raw, problems, where) {
    raw = raw && typeof raw === "object" ? raw : {};
    var node = { text: str(raw.text, 600), cue: pick(raw.cue, CUES, "none"), choices: [] };
    (Array.isArray(raw.choices) ? raw.choices : []).slice(0, LIMITS.choices).forEach(function (c, i) {
      c = c && typeof c === "object" ? c : {}; var label = str(c.label, 40);
      if (!label) { problems.push(where + ": choice " + (i + 1) + " has no label, dropped"); return; }
      var fx = c.effects && typeof c.effects === "object" ? c.effects : {}, flag = str(fx.setFlag, 30).toLowerCase().replace(/[^a-z0-9_-]/g, "");
      var next = typeof c.nextNodeId === "string" && /^[A-Za-z0-9_-]{1,32}$/.test(c.nextNodeId.trim()) ? c.nextNodeId.trim() : null;
      node.choices.push({ label: label, matchKeywords: tags(c.matchKeywords, 8, 24), nextNodeId: next,
        effects: { trustDelta: Math.round(num(fx.trustDelta, -2, 2, 0)), grantClue: fx.grantClue === true, setFlag: flag || null } });
    });
    return node;
  }

  // Anything in, a safe record out. opts.problems collects what was fixed. A record always has every field.
  function normalise(raw, opts) {
    opts = opts || {}; var problems = opts.problems || []; raw = raw && typeof raw === "object" ? raw : {};
    var role = pick(raw.role, ROLES, "contact"), name = str(raw.displayName, 40);
    if (!name) { name = "Unnamed " + role; problems.push("missing name, used '" + name + "'"); }
    var id = typeof raw.id === "string" && /^[a-z0-9][a-z0-9_-]{0,39}$/i.test(raw.id.trim()) ? raw.id.trim() : (slug(name) || "character") + "-" + Math.floor((opts.rng || Math.random)() * 1e6).toString(36);
    var p = raw.portrait && typeof raw.portrait === "object" ? raw.portrait : {}, sl = p.slots && typeof p.slots === "object" ? p.slots : {}, slots = {};
    SLOT_KEYS.forEach(function (k) {
      if (k === "props") { var arr = Array.isArray(sl.props) ? sl.props : typeof sl.props === "string" && sl.props ? sl.props.split(",") : []; var ids = arr.map(partId).filter(Boolean).slice(0, 4); slots.props = ids.length ? ids : null; return; }
      var v = partId(sl[k]); if (sl[k] && !v) problems.push(name + ": part id '" + str(sl[k], 20) + "' not allowed in " + k + ", cleared"); slots[k] = v;
    });
    var mode = pick(p.mode, MODES, "composite"), img = imagePath(p.customImage);
    if (p.customImage && !img) problems.push(name + ": picture address not allowed, cleared");
    if (mode === "image" && !img) mode = "composite";
    var v = raw.voice && typeof raw.voice === "object" ? raw.voice : {}, t = raw.traits && typeof raw.traits === "object" ? raw.traits : {};
    var lang = typeof v.preferredLang === "string" && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(v.preferredLang.trim()) ? v.preferredLang.trim() : "en-US";
    var d = raw.dialogue && typeof raw.dialogue === "object" && !Array.isArray(raw.dialogue) ? raw.dialogue : {}, dialogue = {};
    Object.keys(d).slice(0, LIMITS.nodes).forEach(function (k) { if (/^[A-Za-z0-9_-]{1,32}$/.test(k)) dialogue[k] = normaliseNode(d[k], problems, name + "." + k); else problems.push(name + ": dialogue key '" + str(k, 20) + "' not allowed, dropped"); });
    return {
      id: id, displayName: name, realName: str(raw.realName, 40), role: role, active: raw.active !== false,
      syndicateId: /^[a-z0-9][a-z0-9-]{1,39}$/.test(String(raw.syndicateId || "")) ? String(raw.syndicateId) : "", syndicateRank: ["operative", "enforcer", "lieutenant", "boss"].indexOf(raw.syndicateRank) >= 0 ? raw.syndicateRank : "",   // Wave 19: which syndicate (and rung) a suspect belongs to
      portrait: { mode: mode, customImage: img, slots: slots, frame: pick(p.frame, FRAMES, role === "suspect" ? "dossier" : "call"), stamp: pick(p.stamp, STAMPS, null),
        skin: pick(p.skin, SKINS, "tan"), hairColor: pick(p.hairColor, HAIRCOLORS, "dark-brown"), eyeColor: pick(p.eyeColor, EYES, "brown") },
      traits: { visual: tags(t.visual, LIMITS.tags, 30), personality: tags(t.personality, LIMITS.tags, 30), region: str(t.region, 40), languages: tags(t.languages, 8, 30), currencies: tags(t.currencies, 6, 30), notes: str(t.notes, 500) },
      voice: { enabled: v.enabled !== false, pitch: num(v.pitch, 0.1, 2, 1), rate: num(v.rate, 0.5, 2, 1), volume: num(v.volume, 0, 1, 1), preferredLang: lang },
      dialogue: dialogue
    };
  }

  // Dialogue checks the editor shows: [{ level: "error"|"warn", node, text }]
  function checkDialogue(ch) {
    var out = [], d = ch.dialogue || {}, keys = Object.keys(d), reach = {}, queue = [];
    keys.forEach(function (k) {
      if (!d[k].text) out.push({ level: "error", node: k, text: "has no text to say" });
      d[k].choices.forEach(function (c, i) { if (c.nextNodeId && !d[c.nextNodeId]) out.push({ level: "error", node: k, text: "choice '" + c.label + "' goes to '" + c.nextNodeId + "', which does not exist" }); if (!c.matchKeywords.length) out.push({ level: "warn", node: k, text: "choice '" + c.label + "' has no keywords, so it can only be tapped (not spoken)" }); });
    });
    keys.forEach(function (k) { if (ENTRY_NODES.indexOf(k) >= 0) queue.push(k); });
    while (queue.length) { var k = queue.pop(); if (reach[k] || !d[k]) continue; reach[k] = true; d[k].choices.forEach(function (c) { if (c.nextNodeId) queue.push(c.nextNodeId); }); }
    keys.forEach(function (k) { if (!reach[k]) out.push({ level: "warn", node: k, text: "is not reachable from start, welcome, fieldCheckIn, interrogation or voicemail" }); });
    return out;
  }

  // ---------------------------------------------------------------- storage
  function store() { try { return global.localStorage || null; } catch (e) { return null; } }
  function load() {
    var s = store(), out = [], seen = {}; if (!s) return out;
    try { var raw = JSON.parse(s.getItem(STORAGE_KEY) || "null"); var list = raw && Array.isArray(raw.characters) ? raw.characters : [];
      list.slice(0, LIMITS.characters).forEach(function (r) { var c = normalise(r); if (!seen[c.id]) { seen[c.id] = 1; out.push(c); } }); } catch (e) {}
    return out;
  }
  function save(list) {
    var s = store(); if (!s) return false;
    try { s.setItem(STORAGE_KEY, JSON.stringify({ version: 1, characters: list.slice(0, LIMITS.characters) })); notify(); return true; } catch (e) { return false; }
  }
  function notify() { try { if (typeof global.dispatchEvent === "function" && typeof global.CustomEvent === "function") global.dispatchEvent(new global.CustomEvent("ma:characters-updated")); } catch (e) {} }
  function all() { return load(); }
  function get(id) { return load().filter(function (c) { return c.id === id; })[0] || null; }
  function upsert(rec) { var c = normalise(rec), list = load(), i = -1; list.forEach(function (x, n) { if (x.id === c.id) i = n; }); if (i >= 0) list[i] = c; else list.push(c); return save(list) ? c : null; }
  function remove(id) { var list = load(), n = list.length; list = list.filter(function (c) { return c.id !== id; }); if (list.length === n) return false; return save(list); }

  // ---------------------------------------------------------------- import / export
  function exportJSON(list) { return JSON.stringify({ format: FORMAT, version: 1, exportedAt: new Date().toISOString(), characters: (list || load()) }, null, 2); }
  // mode: "merge" (default: same id is replaced, others kept) or "replace" (everything is replaced). Never throws.
  function importJSON(text, opts) {
    opts = opts || {}; var res = { ok: false, added: 0, updated: 0, skipped: 0, problems: [] };
    if (typeof text !== "string" || !text.trim()) { res.problems.push("nothing to import"); return res; }
    if (text.length > LIMITS.importBytes) { res.problems.push("file is too big (over 1.5 MB)"); return res; }
    var data; try { data = JSON.parse(text); } catch (e) { res.problems.push("that is not valid JSON"); return res; }
    var list = Array.isArray(data) ? data : data && Array.isArray(data.characters) ? data.characters : null;
    if (!list) { res.problems.push("no characters found (expected a 'characters' list)"); return res; }
    if (data && !Array.isArray(data) && data.format && data.format !== FORMAT) { res.problems.push("this file is for something else: " + str(data.format, 30)); return res; }
    var cur = opts.mode === "replace" ? [] : load(), byId = {}; cur.forEach(function (c, i) { byId[c.id] = i; });
    list.slice(0, LIMITS.characters).forEach(function (raw, i) {
      if (!raw || typeof raw !== "object") { res.skipped++; res.problems.push("entry " + (i + 1) + " is not a character"); return; }
      var c = normalise(raw, { problems: res.problems });
      if (c.id in byId) { cur[byId[c.id]] = c; res.updated++; } else { byId[c.id] = cur.length; cur.push(c); res.added++; }
    });
    if (list.length > LIMITS.characters) res.problems.push("only the first " + LIMITS.characters + " characters were read");
    res.ok = save(cur.slice(0, LIMITS.characters)); if (!res.ok) res.problems.push("could not save (storage full or blocked)");
    return res;
  }

  // ---------------------------------------------------------------- game bridges
  // Which character stands in for a game person. role "chief" = the Chief; agents match by id or display name; suspects by id.
  function findFor(kind, key, list) {
    list = list || load(); key = String(key == null ? "" : key).toLowerCase();
    return list.filter(function (c) {
      if (!c.active) return false;
      if (kind === "chief") return c.role === "chief";
      return c.role === kind && (c.id.toLowerCase() === key || c.displayName.toLowerCase() === key || (c.realName && c.realName.toLowerCase() === key));
    })[0] || null;
  }
  function portraitFor(ch) {
    if (!ch) return null; var p = ch.portrait, s = p.slots, sm = {};
    var recipe = { base: s.head || "head-round", hair: s.hair, facial: s.facial, eyewear: s.glasses, headwear: s.hats, neckwear: s.neckwear, props: (s.props || []).slice(), skin: p.skin, hairColor: p.hairColor, eyeColor: p.eyeColor, shirt: "#3b3470", build: "average" };
    var opts = { frame: p.frame, label: ch.displayName, layers: p.stamp ? ["stamp:" + p.stamp] : [] };
    var profile = { displayName: ch.displayName };
    if (p.mode === "fallback") return { profile: profile, opts: opts };                         // File Missing folder on purpose
    if (p.mode === "image" && p.customImage) { profile.baseImage = p.customImage; profile.recipe = recipe; }   // picture first; if it fails the drawn sketch shows
    else profile.recipe = recipe;
    return { profile: profile, opts: opts };
  }
  function voiceFor(ch) {
    if (!ch || !ch.voice.enabled) return null;
    return { pitch: ch.voice.pitch, rate: ch.voice.rate, volume: ch.voice.volume, lang: ch.voice.preferredLang, ring: ch.role === "chief" ? "chief" : "agent" };
  }
  function fill(text, vars) { vars = vars || {}; return String(text || "").replace(/\{(\w+)\}/g, function (m, k) { return vars[k] != null && vars[k] !== "" ? vars[k] : k === "name" ? "recruit" : k === "city" ? "the city" : k === "agent" ? "your agent" : m; }); }
  // A character's dialogue node -> a CallScript script (nodes reachable from nodeId). null when the node is missing or empty.
  function scriptFor(ch, nodeId, vars) {
    if (!ch || !ch.dialogue || !ch.dialogue[nodeId] || !ch.dialogue[nodeId].text) return null;
    var nodes = {}, queue = [nodeId], voice = voiceFor(ch) || { pitch: 1, rate: 1 };
    while (queue.length) {
      var k = queue.pop(); if (nodes[k] || !ch.dialogue[k]) continue; var n = ch.dialogue[k];
      nodes[k] = { say: fill(n.text, vars), cue: n.cue, listenMs: 8000, replies: n.choices.map(function (c, i) {
        var fx = []; if (c.effects.trustDelta) fx.push({ trust: c.effects.trustDelta }); if (c.effects.grantClue) fx.push({ tip: true }); if (c.effects.setFlag) fx.push({ flag: c.effects.setFlag });
        var target = c.nextNodeId && ch.dialogue[c.nextNodeId] && ch.dialogue[c.nextNodeId].text ? c.nextNodeId : null;
        if (target) queue.push(target);
        return { id: "c" + i, label: c.label, words: c.matchKeywords.length ? c.matchKeywords : [c.label], next: target, effects: fx };
      }) };
      if (!n.choices.length) { nodes[k].end = true; }
    }
    return { id: "char:" + ch.id + ":" + nodeId, caller: { name: ch.displayName, badge: ch.role === "chief" ? "C" : "HQ", portrait: ch.id, characterId: ch.id, voice: voice, profile: portraitFor(ch).profile, layers: portraitFor(ch).opts.layers, frame: ch.portrait.frame }, start: nodeId, nodes: nodes };
  }
  // Flags set by dialogue (setFlag) live here so quests and other characters can read them later.
  function flags() { var s = store(); try { return JSON.parse((s && s.getItem(FLAGS_KEY)) || "{}") || {}; } catch (e) { return {}; } }
  function setFlag(name) { var s = store(), f = flags(); name = str(name, 30); if (!name || !s) return false; f[name] = true; try { s.setItem(FLAGS_KEY, JSON.stringify(f)); return true; } catch (e) { return false; } }
  function hasFlag(name) { return !!flags()[name]; }

  // ---------------------------------------------------------------- generator (seeded, so the same seed gives the same person)
  function mulberry(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  var FIRST = ["Luca", "Mina", "Remy", "Aiko", "Sven", "Priya", "Diego", "Zoe", "Omar", "Ana", "Kofi", "Elsa", "Nadia", "Tomas", "Yuki", "Isla", "Mateo", "Leila", "Jonas", "Amara"];
  var LAST = ["Ferrari", "Okafor", "Laurent", "Tanaka", "Larsen", "Nair", "Alvarez", "Kim", "Haddad", "Silva", "Mensah", "Berg", "Rossi", "Novak", "Dubois", "Singh", "Costa", "Moreau"];
  var VISUAL = ["tall", "short", "freckles", "scar on chin", "gap in teeth", "dimples", "bushy eyebrows", "wears a watch", "chews gum", "limps a little"];
  var PERSONALITY = ["cheerful", "serious", "sneaky", "chatty", "nervous", "brave", "polite", "grumpy", "curious", "calm"];
  var REGIONS = [["Europe", ["French", "English"], ["EUR"]], ["Asia", ["Japanese"], ["JPY"]], ["Americas", ["Spanish", "English"], ["USD"]], ["Africa", ["Swahili", "English"], ["KES"]], ["Oceania", ["English"], ["AUD"]]];
  var PARTS_BY_SLOT = { hair: ["hair-short", "hair-long", "hair-curly", "hair-bun", "hair-ponytail"], facial: ["mustache", "goatee", "beard"], glasses: ["glasses-round", "glasses-square", "glasses-dark"], hats: ["hat-fedora", "hat-cap", "hat-beanie"], neckwear: ["scarf", "tie"], props: ["prop-magnifier", "prop-briefcase", "prop-coffee"] };
  var HEADS = ["head-round", "head-square", "head-long", "head-heart", "head-jowly"];
  function rpick(rng, a) { return a[Math.floor(rng() * a.length) % a.length]; }
  function starter(role, name) {
    var d = {};
    if (role === "chief") {
      d.welcome = { text: "Hello, {name}. This is the Chief of the Midnight Agency. I would like you to prove yourself as a recruit. Do you accept?", cue: "ring", choices: [
        { label: "I accept!", matchKeywords: ["yes", "accept", "ready"], nextNodeId: "welcomeYes", effects: { trustDelta: 1, grantClue: false, setFlag: "accepted-recruit" } },
        { label: "Not yet", matchKeywords: ["later", "not yet"], nextNodeId: null, effects: { trustDelta: 0, grantClue: false, setFlag: null } }] };
      d.welcomeYes = { text: "Excellent! Welcome to the Midnight Agency. I wish you a long and brilliant career. Your partner, Sofia Reyes, will train you at your desk. Good luck.", cue: "none", choices: [] };
    } else if (role === "agent") {
      d.fieldCheckIn = { text: "Hi boss, it's " + name + " in {city}. Where should I look first?", cue: "ring", choices: [
        { label: "Check the market", matchKeywords: ["market", "shops"], nextNodeId: "good", effects: { trustDelta: 1, grantClue: true, setFlag: null } },
        { label: "Watch the station", matchKeywords: ["station", "train"], nextNodeId: "meh", effects: { trustDelta: 0, grantClue: false, setFlag: null } }] };
      d.good = { text: "Good call. I'm on it. Over and out.", cue: "none", choices: [] };
      d.meh = { text: "Okay, I'll look there. Over and out.", cue: "none", choices: [] };
      d.voicemail = { text: "You have reached " + name + ". I am out in the field. Leave a message and I will call back.", cue: "none", choices: [] };
    } else if (role === "suspect") {
      d.interrogation = { text: "I was nowhere near {city}. You have the wrong person!", cue: "none", choices: [
        { label: "Where were you?", matchKeywords: ["where", "were you"], nextNodeId: "alibi", effects: { trustDelta: 0, grantClue: false, setFlag: null } },
        { label: "We found a clue", matchKeywords: ["clue", "found"], nextNodeId: "alibi", effects: { trustDelta: 0, grantClue: true, setFlag: null } }] };
      d.alibi = { text: "I was at the market all day. Ask anyone.", cue: "none", choices: [] };
    } else {
      d.start = { text: "Hello. I heard you were asking about a case. How can I help?", cue: "none", choices: [{ label: "Any news?", matchKeywords: ["news", "heard"], nextNodeId: null, effects: { trustDelta: 0, grantClue: true, setFlag: null } }] };
    }
    return d;
  }
  function generate(role, seed, opts) {
    opts = opts || {}; role = pick(role, ROLES, "contact"); var rng = mulberry(typeof seed === "number" ? seed : Math.floor(Math.random() * 1e9));
    var reg = rpick(rng, REGIONS), name = role === "chief" ? "The Chief" : rpick(rng, FIRST) + " " + rpick(rng, LAST);
    var slots = { head: role === "chief" ? "head-square" : rpick(rng, HEADS), hair: rpick(rng, PARTS_BY_SLOT.hair), facial: rng() < 0.25 ? rpick(rng, PARTS_BY_SLOT.facial) : null, glasses: rng() < 0.3 ? rpick(rng, PARTS_BY_SLOT.glasses) : null,
      hats: role === "suspect" && rng() < 0.5 ? rpick(rng, PARTS_BY_SLOT.hats) : null, neckwear: role === "chief" ? "tie" : rng() < 0.2 ? rpick(rng, PARTS_BY_SLOT.neckwear) : null, props: role === "agent" && rng() < 0.4 ? [rpick(rng, PARTS_BY_SLOT.props)] : null };
    var raw = { id: (opts.id || slug(name) + "-" + Math.floor(rng() * 1e5).toString(36)), displayName: name, realName: "", role: role, active: true,
      portrait: { mode: "composite", customImage: null, slots: slots, frame: role === "suspect" ? "dossier" : "call", stamp: role === "suspect" ? "WANTED" : null, skin: rpick(rng, SKINS), hairColor: rpick(rng, HAIRCOLORS), eyeColor: rpick(rng, EYES) },
      traits: { visual: [rpick(rng, VISUAL), rpick(rng, VISUAL)], personality: [rpick(rng, PERSONALITY), rpick(rng, PERSONALITY)], region: reg[0], languages: reg[1], currencies: reg[2], notes: "" },
      voice: { enabled: true, pitch: role === "chief" ? 0.88 : Math.round((0.95 + rng() * 0.3) * 100) / 100, rate: role === "chief" ? 0.95 : Math.round((0.95 + rng() * 0.2) * 100) / 100, volume: 1, preferredLang: "en-US" },
      dialogue: starter(role, name.split(" ")[0]) };
    return normalise(raw, { rng: rng });
  }
  function blank(role) {
    return normalise({ displayName: "New " + pick(role, ROLES, "contact"), role: role, portrait: { slots: { head: "head-round", hair: "hair-short" } } });
  }

  global.CharacterStore = {
    STORAGE_KEY: STORAGE_KEY, FLAGS_KEY: FLAGS_KEY, ROLES: ROLES, MODES: MODES, FRAMES: FRAMES, STAMPS: STAMPS, CUES: CUES, SKINS: SKINS, HAIRCOLORS: HAIRCOLORS, EYES: EYES, SLOT_KEYS: SLOT_KEYS, SLOT_MAP: SLOT_MAP, ENTRY_NODES: ENTRY_NODES, LIMITS: LIMITS,
    normalise: normalise, checkDialogue: checkDialogue, load: load, save: save, all: all, get: get, upsert: upsert, remove: remove, exportJSON: exportJSON, importJSON: importJSON,
    findFor: findFor, portraitFor: portraitFor, voiceFor: voiceFor, scriptFor: scriptFor, fill: fill, flags: flags, setFlag: setFlag, hasFlag: hasFlag, generate: generate, blank: blank, imagePath: imagePath, partId: partId
  };
})(typeof window !== "undefined" ? window : globalThis);
