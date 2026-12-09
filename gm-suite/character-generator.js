/* GM Suite: Character Generator, Traits, Dialogue & Voice Studio.
   Mounts into #charGenMount. Uses CharacterStore (storage/validation) and SketchOverlay (drawing). Plain DOM, no build step.
   Every edit is saved at once to this browser (key midnight_agency_characters_v1), where the game reads it.
   Export/Import moves the same data as a JSON file for backup or for another device. */
(function () {
  "use strict";
  var CS = window.CharacterStore, SO = window.SketchOverlay, mount = document.getElementById("charGenMount");
  if (!mount || !CS) return;
  var cur = null, view = { node: null, msg: "" }, refs = {};

  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === "on") Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); });
      else if (k === "text") e.textContent = v; else if (k === "value") e.value = v; else if (k === "checked") e.checked = !!v;
      else e.setAttribute(k, v === true ? "" : v);
    });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function field(label, input, hint) { return h("label", { class: "cg-f" }, [h("span", { text: label }), input, hint ? h("small", { text: hint }) : null]); }
  function text(id, get, set, o) { o = o || {}; var i = h("input", { type: "text", "data-f": id, maxlength: o.max || 60, list: o.list, placeholder: o.ph || "", value: get() || "", on: { input: function () { set(i.value); touch(); } } }); return i; }
  function select(id, opts, get, set) { var s = h("select", { "data-f": id, on: { change: function () { set(s.value === "" ? null : s.value); touch(); } } }, opts.map(function (o) { var v = typeof o === "string" ? o : o[0], l = typeof o === "string" ? o : o[1]; return h("option", { value: v, text: l }); })); s.value = get() == null ? "" : get(); return s; }
  function num(id, lo, hi, step, get, set) { var i = h("input", { type: "number", "data-f": id, min: lo, max: hi, step: step, value: get(), on: { input: function () { var v = parseFloat(i.value); if (isFinite(v)) { set(v); touch(); } } } }); return i; }
  function csv(v) { return (v || []).join(", "); }
  function list(v) { return String(v || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean); }
  function say(msg, bad) { view.msg = msg; if (refs.msg) { refs.msg.textContent = msg; refs.msg.className = "cg-msg" + (bad ? " bad" : ""); } }

  // ---- saving: always through the store so what the game reads is exactly what is validated
  // The form's fields hold references into `cur`, so the saved (validated) copy is merged back INTO the same objects instead of replacing them.
  function sync(dst, src) {
    if (Array.isArray(src)) { dst.length = src.length; src.forEach(function (v, i) { if (v && typeof v === "object" && dst[i] && typeof dst[i] === "object") sync(dst[i], v); else dst[i] = v; }); return; }
    Object.keys(dst).forEach(function (k) { if (!(k in src)) delete dst[k]; });
    Object.keys(src).forEach(function (k) { var v = src[k]; if (v && typeof v === "object" && dst[k] && typeof dst[k] === "object" && Array.isArray(v) === Array.isArray(dst[k])) sync(dst[k], v); else dst[k] = v; });
  }
  function touch() { var saved = CS.upsert(cur); if (!saved) { say("This browser would not save. Export the JSON to keep your work.", true); return; } sync(cur, saved); refresh(); }
  function pick(id) { cur = CS.get(id) || null; view.node = null; renderAll(); }

  // ---- preview + checks
  function refresh() {
    if (!refs.preview) return;
    refs.preview.innerHTML = "";
    var pf = CS.portraitFor(cur);
    if (SO && SO.node) refs.preview.appendChild(SO.node(pf.profile, Object.assign({ size: 160, breathe: false }, pf.opts)));
    refs.previewName.textContent = cur.displayName + " · " + cur.role + (cur.active ? "" : " (off)");
    var probs = CS.checkDialogue(cur); refs.checks.innerHTML = "";
    if (!probs.length) refs.checks.appendChild(h("li", { class: "ok", text: "Dialogue checks out." }));
    probs.forEach(function (p) { refs.checks.appendChild(h("li", { class: p.level, text: (p.level === "error" ? "Fix: " : "Heads up: ") + p.text })); });
    var rows = refs.list.querySelectorAll("[data-cid]"); [].forEach.call(rows, function (b) { if (b.getAttribute("data-cid") === cur.id) { b.firstChild.textContent = cur.displayName; b.lastChild.textContent = cur.role + (cur.active ? "" : " · off"); } });
  }

  // ---- speech test (safe when speechSynthesis is missing, blocked or has no voices)
  function testLine(line) {
    var ss = window.speechSynthesis, U = window.SpeechSynthesisUtterance;
    if (!cur.voice.enabled) { say("Voice is switched off for this character, so the game will use its normal voice.", false); return; }
    if (!ss || !U) { say("This browser cannot speak. The game shows the words on screen instead.", false); return; }
    try {
      ss.cancel(); var u = new U(CS.fill(line || "Agent reporting in. All quiet here.", { name: "recruit", city: "Paris", agent: cur.displayName }));
      u.pitch = cur.voice.pitch; u.rate = cur.voice.rate; u.volume = cur.voice.volume; u.lang = cur.voice.preferredLang;
      var vs = ss.getVoices ? ss.getVoices() : [], CA = window.CommsAudio, v = null;
      if (CA && CA.pickVoice) { v = CA.pickVoice(vs, [], cur.voice.preferredLang, cur.id); var t = CA.tune(cur.voice, v); u.pitch = t.pitch; u.rate = t.rate; }   // exactly what the game will do
      else { var want = (cur.voice.preferredLang || "en-US").toLowerCase(); v = vs.filter(function (x) { return (x.lang || "").toLowerCase() === want; })[0] || vs.filter(function (x) { return /^en/i.test(x.lang || ""); })[0]; }
      if (v) u.voice = v; else if (vs.length) say("No voice for " + cur.voice.preferredLang + " here, using the default one.", false); else say("Speaking with this browser's default voice.", false);
      ss.speak(u);
    } catch (e) { say("Speech did not start. Try again or check the browser sound settings.", true); }
  }

  // ---- list
  function addNew(rec) { var c = CS.upsert(rec); if (!c) { say("This browser would not save.", true); return; } pick(c.id); say("Saved “" + c.displayName + "”."); }
  function sideList() {
    var wrap = h("div", { class: "cg-list", role: "list" });
    CS.all().forEach(function (c) { wrap.appendChild(h("button", { type: "button", class: "cg-row" + (cur && c.id === cur.id ? " sel" : ""), "data-cid": c.id, on: { click: function () { pick(c.id); } } }, [h("span", { text: c.displayName }), h("small", { text: c.role + (c.active ? "" : " · off") })])); });
    if (!wrap.firstChild) wrap.appendChild(h("div", { class: "hint-note", text: "No characters yet. Make one or press Random." }));
    refs.list = wrap; return wrap;
  }

  // ---- form sections
  function partInput(slotKey) {
    var sl = CS.SLOT_MAP[slotKey], id = "cgp-" + slotKey, dl = h("datalist", { id: id }, SO ? SO.parts().filter(function (p) { return p.slot === sl; }).map(function (p) { return h("option", { value: p.id, label: p.label }); }) : []);
    var multi = slotKey === "props", get = function () { return multi ? csv(cur.portrait.slots.props) : cur.portrait.slots[slotKey] || ""; };
    var i = text("slot-" + slotKey, get, function (v) { cur.portrait.slots[slotKey] = multi ? list(v) : (v.trim() || null); }, { list: id, ph: multi ? "ids, comma separated (or leave empty)" : "part id (or leave empty)", max: 120 });
    return h("div", null, [field(slotKey === "head" ? "Head" : slotKey.charAt(0).toUpperCase() + slotKey.slice(1), i, "Pick from the list or type any id, even one for art you have not added yet."), dl]);
  }
  // syndicates: built-in rings plus the ones made in Plot Threads & Syndicates (same browser store)
  function synSelect() {
    var ids = [""], names = { "": "None" };
    try { var store = window.PlotEngine ? window.PlotEngine.load() : null; (window.__maRings || []).forEach(function (r) { ids.push(r.id); names[r.id] = r.name; }); (store ? store.syndicates : []).forEach(function (x) { if (ids.indexOf(x.id) < 0) { ids.push(x.id); names[x.id] = x.name; } }); } catch (e) {}
    if (cur && cur.syndicateId && ids.indexOf(cur.syndicateId) < 0) { ids.push(cur.syndicateId); names[cur.syndicateId] = cur.syndicateId; }
    var sl = h("select", { "data-f": "syndicateId", on: { change: function () { cur.syndicateId = sl.value; touch(); } } }, ids.map(function (i) { return h("option", { value: i, text: names[i] }); }));
    sl.value = (cur && cur.syndicateId) || ""; return sl;
  }
  function identity() {
    return h("details", { open: "" }, [h("summary", { text: "Who" }), h("div", { class: "cg-grid" }, [
      field("Display name", text("displayName", function () { return cur.displayName; }, function (v) { cur.displayName = v; })),
      field("Real name (optional)", text("realName", function () { return cur.realName; }, function (v) { cur.realName = v; })),
      field("Role", select("role", CS.ROLES, function () { return cur.role; }, function (v) { cur.role = v; })),
      field("Syndicate (suspects)", synSelect()),
      field("Rank in the syndicate", select("syndicateRank", ["", "operative", "enforcer", "lieutenant", "boss"], function () { return cur.syndicateRank || ""; }, function (v) { cur.syndicateRank = v || ""; }), "Operative, Enforcer, Lieutenant or Boss"),
      h("label", { class: "check" }, [h("input", { type: "checkbox", "data-f": "active", checked: cur.active, on: { change: function (e) { cur.active = e.target.checked; touch(); } } }), "Active (when off, the game uses its built-in version)"])
    ])]);
  }
  function portrait() {
    var P = cur.portrait;
    return h("details", { open: "" }, [h("summary", { text: "Portrait" }), h("div", { class: "cg-grid" }, [
      field("Mode", select("mode", [["composite", "Composite sketch (parts)"], ["image", "Custom picture"], ["fallback", "File Missing folder"]], function () { return P.mode; }, function (v) { P.mode = v; })),
      window.GMArt ? h("div", { class: "cg-f" }, [h("span", { text: "Attach a picture (resized and compressed for you)" }), window.GMArt.picker("portrait", { name: "char-" + (cur && cur.id || "new"), value: P.customImage, label: "Character portrait", onChange: function (ref) { P.customImage = ref || null; var t = mount.querySelector('[data-f="customImage"]'); if (t && ref && ref.length < 400) t.value = ref; touch(); } })]) : null,
      field("Custom picture path or https link", text("customImage", function () { return P.customImage; }, function (v) { P.customImage = v.trim() || null; }, { max: 400, ph: "assets/heroes/luca.webp" }), "If it does not load, the sketch is drawn instead."),
      field("Frame", select("frame", [["dossier", "Dossier"], ["call", "Phone call"]], function () { return P.frame; }, function (v) { P.frame = v; })),
      field("Default stamp", select("stamp", [["", "None"]].concat(CS.STAMPS), function () { return P.stamp || ""; }, function (v) { P.stamp = v; })),
      field("Skin", select("skin", CS.SKINS, function () { return P.skin; }, function (v) { P.skin = v; })),
      field("Hair colour", select("hairColor", CS.HAIRCOLORS, function () { return P.hairColor; }, function (v) { P.hairColor = v; })),
      field("Eye colour", select("eyeColor", CS.EYES, function () { return P.eyeColor; }, function (v) { P.eyeColor = v; }))
    ]), h("div", { class: "cg-grid" }, CS.SLOT_KEYS.map(partInput))]);
  }
  function traits() {
    var T = cur.traits;
    return h("details", null, [h("summary", { text: "Traits" }), h("div", { class: "cg-grid" }, [
      field("Looks (comma separated)", text("visual", function () { return csv(T.visual); }, function (v) { T.visual = list(v); }, { max: 300 })),
      field("Personality (comma separated)", text("personality", function () { return csv(T.personality); }, function (v) { T.personality = list(v); }, { max: 300 })),
      field("Region", text("region", function () { return T.region; }, function (v) { T.region = v; })),
      field("Languages", text("languages", function () { return csv(T.languages); }, function (v) { T.languages = list(v); }, { max: 200 })),
      field("Currencies", text("currencies", function () { return csv(T.currencies); }, function (v) { T.currencies = list(v); }, { max: 200 })),
      field("Notes", text("notes", function () { return T.notes; }, function (v) { T.notes = v; }, { max: 500 }))
    ])]);
  }
  function voice() {
    var V = cur.voice;
    return h("details", null, [h("summary", { text: "Voice" }), h("div", { class: "cg-grid" }, [
      h("label", { class: "check" }, [h("input", { type: "checkbox", "data-f": "voiceOn", checked: V.enabled, on: { change: function (e) { V.enabled = e.target.checked; touch(); } } }), "Use this voice"]),
      field("Pitch (0.1 to 2)", num("pitch", 0.1, 2, 0.05, function () { return V.pitch; }, function (v) { V.pitch = v; })),
      field("Speed (0.5 to 2)", num("rate", 0.5, 2, 0.05, function () { return V.rate; }, function (v) { V.rate = v; })),
      field("Volume (0 to 1)", num("volume", 0, 1, 0.1, function () { return V.volume; }, function (v) { V.volume = v; })),
      field("Language", text("preferredLang", function () { return V.preferredLang; }, function (v) { V.preferredLang = v; }, { max: 12, ph: "en-US" }), "Falls back to any English voice, then the browser default.")
    ]), h("div", { class: "cg-test" }, [
      (refs.line = h("input", { type: "text", "data-f": "testText", maxlength: 200, value: "Agent reporting in. All quiet here." })),
      h("button", { type: "button", class: "mint", id: "cgTestLine", on: { click: function () { testLine(refs.line.value); } } }, "▶ Test line")
    ])]);
  }
  function dialogue() {
    var D = cur.dialogue, ids = Object.keys(D), nid = view.node && D[view.node] ? view.node : (ids[0] || null); view.node = nid;
    var box = h("details", null, [h("summary", { text: "Dialogue (" + ids.length + " lines)" })]);
    var bar = h("div", { class: "cg-nodes" }, ids.map(function (k) { return h("button", { type: "button", class: "sec" + (k === nid ? " sel" : ""), "data-node": k, on: { click: function () { view.node = k; renderAll(true); } } }, k); }));
    var addId = h("select", { id: "cgNewNode" }, CS.ENTRY_NODES.filter(function (k) { return !D[k]; }).map(function (k) { return h("option", { value: k, text: k }); }).concat([h("option", { value: "_custom", text: "custom id..." })]));
    bar.appendChild(addId); bar.appendChild(h("button", { type: "button", class: "mint", id: "cgAddNode", on: { click: function () { var k = addId.value; if (k === "_custom") { k = (window.prompt("Short id for this line (letters, numbers, - or _):") || "").trim(); } if (!/^[A-Za-z0-9_-]{1,32}$/.test(k) || D[k]) { say("Pick a short unused id.", true); return; } D[k] = { text: "", cue: "none", choices: [] }; view.node = k; touch(); renderAll(true); } } }, "+ Line"));
    box.appendChild(bar);
    if (nid) {
      var N = D[nid];
      box.appendChild(h("div", { class: "cg-grid" }, [
        field("What " + cur.displayName + " says (use {name}, {city}, {agent})", h("textarea", { "data-f": "nodeText", maxlength: 600, rows: 3, on: { input: function (e) { N.text = e.target.value; touch(); } } }, N.text)),
        field("Sound cue", select("nodeCue", CS.CUES, function () { return N.cue; }, function (v) { N.cue = v; }))
      ]));
      N.choices.forEach(function (c, i) {
        var nextOpts = [["", "(call ends)"]].concat(Object.keys(D).map(function (k) { return [k, k]; }));
        var e = c.effects;
        box.appendChild(h("fieldset", { class: "cg-choice", "data-choice": i }, [h("legend", { text: "Reply " + (i + 1) }), h("div", { class: "cg-grid" }, [
          field("Button text", text("c-label", function () { return c.label; }, function (v) { c.label = v; }, { max: 40 })),
          field("Words that count (comma separated)", text("c-words", function () { return csv(c.matchKeywords); }, function (v) { c.matchKeywords = list(v); }, { max: 200 })),
          field("Goes to", select("c-next", nextOpts, function () { return c.nextNodeId || ""; }, function (v) { c.nextNodeId = v || null; })),
          field("Trust change (-2 to 2)", num("c-trust", -2, 2, 1, function () { return e.trustDelta; }, function (v) { e.trustDelta = v; })),
          h("label", { class: "check" }, [h("input", { type: "checkbox", "data-f": "c-clue", checked: e.grantClue, on: { change: function (ev) { e.grantClue = ev.target.checked; touch(); } } }), "Gives a clue tip"]),
          field("Remember flag", text("c-flag", function () { return e.setFlag; }, function (v) { e.setFlag = v; }, { max: 30 })),
          h("button", { type: "button", class: "sec cg-del", "data-del-choice": i, on: { click: function () { N.choices.splice(i, 1); touch(); renderAll(true); } } }, "Remove reply")
        ])]));
      });
      box.appendChild(h("div", { class: "btns" }, [
        h("button", { type: "button", class: "mint", id: "cgAddChoice", on: { click: function () { if (N.choices.length >= CS.LIMITS.choices) { say("That is the most replies one line can have.", true); return; } N.choices.push({ label: "Reply", matchKeywords: [], nextNodeId: null, effects: { trustDelta: 0, grantClue: false, setFlag: "" } }); touch(); renderAll(true); } } }, "+ Reply"),
        h("button", { type: "button", class: "sec", id: "cgSayNode", on: { click: function () { testLine(N.text); } } }, "▶ Say this line"),
        h("button", { type: "button", class: "sec", id: "cgDelNode", on: { click: function () { delete D[nid]; view.node = null; touch(); renderAll(true); } } }, "Delete line")
      ]));
    } else box.appendChild(h("div", { class: "hint-note", text: "No lines yet. Add start, welcome, fieldCheckIn, interrogation or voicemail." }));
    if (nid) box.open = true; return box;
  }
  function backup() {
    var ta = h("textarea", { id: "cgJson", rows: 6, "aria-label": "Character JSON", placeholder: "Export fills this box. Paste exported JSON here to import." });
    var file = h("input", { type: "file", id: "cgFile", accept: ".json,application/json", class: "cg-file", on: { change: function () { var f = file.files && file.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { ta.value = String(r.result || ""); say("File loaded. Press Import (merge) or Import (replace)."); }; r.onerror = function () { say("Could not read that file.", true); }; r.readAsText(f); } } });
    function download() {
      try {
        var blob = new Blob([CS.exportJSON()], { type: "application/json" }), link = h("a", { href: URL.createObjectURL(blob), download: "midnight-agency-characters.json" });
        document.body.appendChild(link); link.click(); link.remove(); say("Download started.");
      } catch (e) { ta.value = CS.exportJSON(); say("Download is blocked here, so the JSON is in the box. Copy it.", false); }
    }
    function doImport(mode) { var res = CS.importJSON(ta.value, { mode: mode }); say(res.ok ? "Imported: " + res.added + " new, " + res.updated + " updated" + (res.skipped ? ", " + res.skipped + " skipped" : "") + (res.problems.length ? ". " + res.problems.slice(0, 3).join(" ") : ".") : "Nothing imported. " + (res.problems[0] || "That was not character JSON."), !res.ok); if (res.ok) { cur = CS.get(cur && cur.id) || CS.all()[0] || null; renderAll(); } }
    return h("details", null, [h("summary", { text: "Backup & share (JSON)" }), ta, h("div", { class: "btns" }, [
      h("button", { type: "button", class: "gold", id: "cgExport", on: { click: function () { ta.value = CS.exportJSON(); say("Exported " + CS.all().length + " characters into the box below."); } } }, "Export all"),
      h("button", { type: "button", class: "sec", id: "cgDownload", on: { click: download } }, "Download file"),
      h("button", { type: "button", class: "mint", id: "cgImportMerge", on: { click: function () { doImport("merge"); } } }, "Import (merge)"),
      h("button", { type: "button", class: "sec", id: "cgImportReplace", on: { click: function () { if (window.confirm("Replace every saved character with this file?")) doImport("replace"); } } }, "Import (replace)")
    ]), field("Or choose a file", file)]);
  }

  function renderAll(keepScroll) {
    var y = window.pageYOffset, was = {}; [].forEach.call(mount.querySelectorAll("details"), function (d) { var t = d.firstChild && d.firstChild.textContent.replace(/ \(.*$/, ""); if (t) was[t] = d.open; });
    mount.innerHTML = "";
    var roleSel = h("select", { id: "cgRole", "aria-label": "Role for new character" }, CS.ROLES.map(function (r) { return h("option", { value: r, text: r }); }));
    refs.msg = h("div", { class: "cg-msg", role: "status", text: view.msg });
    var left = h("div", { class: "cg-left" }, [
      h("div", { class: "btns" }, [roleSel,
        h("button", { type: "button", class: "mint", id: "cgNew", on: { click: function () { addNew(CS.blank(roleSel.value)); } } }, "+ New"),
        h("button", { type: "button", class: "gold", id: "cgRandom", on: { click: function () { addNew(CS.generate(roleSel.value, Math.floor(Math.random() * 1e9))); } } }, "🎲 Random")]),
      sideList(),
      cur ? h("div", { class: "btns" }, [
        h("button", { type: "button", class: "sec", id: "cgDup", on: { click: function () { var c = JSON.parse(JSON.stringify(cur)); c.id = (c.id + "-copy").slice(0, 38); c.displayName = (c.displayName + " copy").slice(0, 40); addNew(c); } } }, "Duplicate"),
        h("button", { type: "button", class: "sec", id: "cgDelete", on: { click: function () { if (!window.confirm("Delete " + cur.displayName + "?")) return; CS.remove(cur.id); cur = CS.all()[0] || null; say("Deleted."); renderAll(); } } }, "Delete")]) : null,
      backup()]);
    var right;
    if (!cur) right = h("div", { class: "hint-note", text: "Pick a character on the left, or make one." });
    else {
      refs.preview = h("div", { class: "cg-preview", id: "cgPreview" }); refs.previewName = h("div", { class: "cg-pname", id: "cgPName" }); refs.checks = h("ul", { class: "cg-checks", id: "cgChecks" });
      // id box: renaming the id re-keys the record (so it can stand in for an existing agent or suspect)
      var idBox = h("div", { class: "cg-idrow" }, [field("Id", h("input", { type: "text", id: "cgId", maxlength: 40, value: cur.id })), h("button", { type: "button", class: "sec", id: "cgSetId", on: { click: function () { var nv = document.getElementById("cgId").value.trim(); if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(nv)) { say("Ids use letters, numbers, - and _ only.", true); return; } if (nv !== cur.id && CS.get(nv)) { say("Another character already has that id.", true); return; } var old = cur.id; cur.id = nv; var s = CS.upsert(cur); if (s) { if (old !== nv) CS.remove(old); cur = s; say("Id is now " + nv + "."); renderAll(); } } } }, "Set id")]);
      right = h("div", { class: "cg-right" }, [h("div", { class: "cg-top" }, [h("div", { class: "cg-pcol" }, [refs.preview, refs.previewName]), h("div", null, [refs.checks])]), identity(), idBox, portrait(), traits(), voice(), dialogue()]);
    }
    mount.appendChild(h("div", { class: "cg-wrap" }, [left, right]));
    mount.appendChild(refs.msg);
    [].forEach.call(mount.querySelectorAll("details"), function (d) { var t = d.firstChild && d.firstChild.textContent.replace(/ \(.*$/, ""); if (t in was) d.open = was[t]; });   // sections stay as the GM left them
    if (cur) refresh();
    if (keepScroll) window.scrollTo(0, y);
  }

  function boot() {
    var style = h("style", { text: [
      ".cg-wrap{display:grid;grid-template-columns:minmax(220px,300px) 1fr;gap:16px}@media(max-width:760px){.cg-wrap{grid-template-columns:1fr}}",
      ".cg-list{display:flex;flex-direction:column;gap:6px;max-height:320px;overflow:auto;margin-top:10px}",
      ".cg-row{justify-content:space-between;background:var(--panel-alt);color:var(--text);border:1px solid var(--border);min-height:44px;text-align:left}.cg-row.sel{border-color:var(--mint)}.cg-row small{color:var(--muted);font-weight:400}",
      ".cg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:8px;margin:8px 0}",
      ".cg-f span{display:block}.cg-f small{color:var(--muted);font-size:11px;font-weight:400}",
      ".cg-wrap input[type=text],.cg-wrap input[type=number],.cg-wrap select,.cg-wrap textarea{width:100%;min-height:44px;background:var(--panel-alt);color:var(--text);border:1px solid var(--border);border-radius:8px;padding:9px 11px;font-size:14px;font-family:inherit}",
      ".cg-wrap input[type=checkbox]{width:24px;height:24px}.cg-wrap button,.cg-wrap summary{min-height:44px}",
      ".cg-wrap summary{cursor:pointer;font-weight:700;padding:10px 0;display:flex;align-items:center}",
      ".cg-wrap details{border-top:1px solid var(--border);margin-top:6px}",
      ".cg-top{display:flex;gap:16px;align-items:flex-start;flex-wrap:wrap}.cg-pcol{text-align:center}.cg-pname{font-weight:700;margin-top:4px}",
      ".cg-preview{width:160px;height:160px;margin:auto}.cg-preview .mug{display:block}",
      ".cg-checks{margin:0;padding-left:18px;font-size:13px}.cg-checks .error{color:#ff8a8a}.cg-checks .warn{color:var(--gold)}.cg-checks .ok{color:var(--mint)}",
      ".cg-nodes{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0}.cg-nodes .sel{border-color:var(--mint)}.cg-nodes select{width:auto}",
      ".cg-choice{border:1px solid var(--border);border-radius:8px;margin:8px 0}.cg-test{display:flex;gap:8px}",
      ".cg-msg{margin-top:10px;font-size:13px;color:var(--mint);min-height:20px}.cg-msg.bad{color:#ff8a8a}.cg-file{padding:8px}",
      ".cg-idrow{display:flex;gap:8px;align-items:flex-end}.cg-idrow label{flex:1}",
      "@media(prefers-reduced-motion:reduce){.cg-wrap *{animation:none!important;transition:none!important}}",
      ".cg-preview .sk-breathe{animation:none}"].join("\n") });
    document.head.appendChild(style);
    var all = CS.all(); cur = all[0] || null; renderAll();
    window.addEventListener("storage", function (e) { if (e.key === CS.STORAGE_KEY && !mount.contains(document.activeElement)) { cur = cur ? CS.get(cur.id) || CS.all()[0] || null : CS.all()[0] || null; renderAll(true); } });
    if (SO && SO.loadManifest) SO.loadManifest("../assets/sketch-parts/manifest.json").then(function (n) { if (n && cur) renderAll(true); });
    window.CharacterGenerator = { select: pick, current: function () { return cur; }, refresh: renderAll };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
