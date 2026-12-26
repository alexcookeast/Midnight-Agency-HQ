/* GM Suite: Script Editor (Wave 18, rebuilt in Wave 52). Mounts into #scriptEditMount. Uses Dialogue (js/dialogue-data.js).
 * Typing saves a draft in this browser only. "Publish to the site" commits js/dialogue-published.js to GitHub, which is what
 * every player loads. The access key is held in memory while the page is open and is never stored. */
(function () {
  "use strict";
  var D = window.Dialogue, mount = document.getElementById("scriptEditMount");
  if (!D || !mount) return;
  var API = "https://api.github.com/repos/alexcookeast/midnight-agency-hq/contents/js/dialogue-published.js", BRANCH = "main";
  var GROUPS = [
    ["Chief: welcome call and send-off", /^chiefWelcome|^chiefSendoff/],
    ["Chief: calls during a case", /^chief(FirstTrail|Lucky|Located|LocatedWarrant|Warrant)$/],
    ["Chief: wrap-up debrief (read in this order: result, recap, milestone, ring, promotion, crew)", /^chief(Recap|Closed|Milestone|Ring|Promotion|Joined|Leveled)/],
    ["Sofia: hands-on training", /^sofiaTutorial/],
    ["Sofia: during a case", /^sofia(?!Tutorial)/],
    ["Buttons she taps", /^btn/],
    ["Witness clues (used by cases started after the change)", /^clue/]
  ];
  var msg;
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v == null) return; if (k === "on") Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); }); else if (k === "text") e.textContent = v; else e.setAttribute(k, v); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function lines(v) { return String(v).split("\n").map(function (x) { return x.trim(); }).filter(Boolean); }
  function builtIn(part, key) { if (part === "words") return D.DEFAULT_WORDS[key]; if (part === "scripts") return D.DEFAULT_SCRIPTS[key]; if (part === "pools") return D.DEFAULT_POOLS[key]; return window.CityTrivia.FACTS[key]; }
  // what the site shows now (published wording, else built-in)
  function live(part, key) { var v = D.readPublished()[part][key]; return v != null ? v : builtIn(part, key); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function shown(part, key) { var v = D.readOverrides()[part][key]; return v != null ? v : live(part, key); }
  function text(v) { return Array.isArray(v) ? v.join("\n") : v; }
  function save(part, key, raw) {
    var o = D.readOverrides(), value = part === "scripts" ? raw.trim() : lines(raw);
    if (!value.length) value = builtIn(part, key);
    if (same(value, live(part, key))) delete o[part][key]; else o[part][key] = value;
    var ok = D.saveOverrides(o); msg.textContent = ok ? "Draft saved in this browser. Publish to put it on the site." : "Could not save in this browser."; return ok;
  }
  function problemsIn(part, key, value) {
    if (part === "facts") return /[{}\[\]]/.test(value) ? ["facts are plain sentences: no brackets"] : [];
    if (part === "words") return lines(value).length === 3 && !/[{}\[\]]/.test(value) ? [] : ["needs exactly three plain lines: food, sight, memory"];
    if (part === "pools") { var all = []; lines(value).forEach(function (l, i) { D.check(key, l).forEach(function (e) { all.push("line " + (i + 1) + ": " + e); }); }); return all; }
    return D.check(key, value);
  }
  function examples(key, t) {
    var T = window.DialogueTemplate, v = {}; Object.keys(D.GLOSSARY).forEach(function (k) { v[k] = D.GLOSSARY[k][1]; });
    var list = window.MAPlayers ? window.MAPlayers.all() : {}; Object.keys(list).forEach(function (c) { var x = list[c].values || {}; Object.keys(x).forEach(function (k) { v[k] = x[k]; }); });
    var say = function (truth) { var s = T.render(t, truth, function () { return 0; }); return s == null ? "" : s.replace(/\{(\w+)\}/g, function (m, k) { var x = v[k]; if (x != null) return x; x = String(v[k.charAt(0).toLowerCase() + k.slice(1)] || ""); return x.charAt(0).toUpperCase() + x.slice(1); }); };
    var yes = {}; T.conditionsIn(t).forEach(function (c) { yes[c] = true; }); yes.returnVisit = false;
    var a = say(yes); if (!T.conditionsIn(t).length) return "Looks like: " + a;
    return "When yes: " + a + "   |   When no: " + (say({}) || "(says nothing)");
  }
  function row(part, key, label, hint) {
    var varKey = part === "facts" ? "FACTS." + key : key, box = h("textarea", { rows: part === "scripts" ? "3" : part === "words" ? "3" : "6", "data-key": part === "words" ? "words." + key : key, "aria-label": label, style: "width:100%;box-sizing:border-box;font:inherit" });
    box.value = text(shown(part, key));
    var warn = h("small", { class: "se-warn", role: "status" }), see = h("small", { class: "se-preview", style: "display:block;opacity:.75" });
    function check() {
      var bad = problemsIn(part, key, box.value), note = [];
      if (!bad.length && part === "scripts") {
        var lost = D.varsIn(D.DEFAULT_SCRIPTS[key]).filter(function (v) { return D.varsIn(box.value).indexOf(v) < 0; });
        if (lost.length) note.push("it usually includes the placeholder " + lost.map(function (v) { return "{" + v + "}"; }).join(", "));
        if (box.value.trim().split(/\s+/).length > 70) note.push("long for a spoken line");
      }
      warn.textContent = bad.concat(note).join("; "); warn.style.color = bad.length ? "#EF4444" : note.length ? "#F59E0B" : "";
      see.textContent = !bad.length && (part === "scripts" ? /[{\[]/.test(box.value) : false) ? examples(key, box.value) : "";
    }
    box.addEventListener("input", function () { check(); save(part, key, box.value); });
    function insert(t) { box.setRangeText(t, box.selectionStart, box.selectionEnd, "end"); box.focus(); box.dispatchEvent(new Event("input")); }
    var chips = part === "scripts" || part === "pools" ? D.varsFor(varKey).map(function (v) {
      return h("button", { type: "button", class: "btn se-var", "data-var": v, title: (D.GLOSSARY[v] ? D.GLOSSARY[v][0] : "Set for each entry code"), text: "{" + v + "}", on: { click: function () { insert("{" + v + "}"); } } });
    }) : [];
    if (D.conditionsFor(varKey).length && (part === "scripts" || part === "pools")) chips.push(h("button", { type: "button", class: "btn se-if", title: "Say different things depending on a condition", text: "[if \u2026]", on: { click: function () { insert("[if firstVisit] " + box.value.slice(box.selectionStart, box.selectionEnd) + " [else] [end]"); } } }));
    var reset = h("button", { type: "button", class: "btn", text: "Restore original", on: { click: function () { box.value = text(builtIn(part, key)); check(); save(part, key, box.value); } } });
    check();
    return h("div", { class: "se-row", "data-row": part === "words" ? "words." + key : key, style: "margin:10px 0" }, [h("label", null, [h("b", { text: label }), hint ? h("span", { text: "  " + hint, style: "opacity:.7" }) : null, box]), h("div", { class: "se-vars", style: "display:flex;gap:4px;flex-wrap:wrap" }, chips), see, warn, reset]);
  }
  function title(k) { return k.replace(/^c-[a-z]{2}-/, "").split("-").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" "); }
  function group(title, rows, open) { return h("details", { open: open ? "" : null }, [h("summary", { text: title + " (" + rows.length + ")" })].concat(rows)); }
  function glossary() {
    var all = Object.keys(D.GLOSSARY).concat(D.playerVars().filter(function (v) { return !D.GLOSSARY[v]; }));
    var rows = all.map(function (v) {
      var used = Object.keys(D.SCRIPT_LABELS).concat(Object.keys(D.POOL_LABELS)).filter(function (k) { return D.varsFor(k).indexOf(v) >= 0; });
      var where = v === "partner" || v === "recruit" || D.playerVars().indexOf(v) >= 0 ? "every line" : used.map(function (k) { return D.SCRIPT_LABELS[k] ? D.SCRIPT_LABELS[k][0] : D.POOL_LABELS[k]; }).join("; ");
      return h("tr", { "data-var": v }, [h("td", null, h("code", { text: "{" + v + "}" })), h("td", { text: (D.GLOSSARY[v] ? D.GLOSSARY[v][0] : "Set for each entry code") }), h("td", { text: D.GLOSSARY[v] ? D.GLOSSARY[v][1] : "" }), h("td", { text: where, style: "font-size:.85em;opacity:.75" })]);
    });
    return h("details", { id: "scriptGlossary" }, [h("summary", { text: "Glossary of variables" }),
      h("p", { text: "A word in curly brackets is swapped for the real thing while the game runs. Use only the ones shown under a line; tap one to insert it. A capital first letter, like {City}, capitalises the word." }),
      h("h4", { text: "Saying different things" }),
      h("pre", { style: "white-space:pre-wrap", text: "[if firstVisit] Wow! {city}! I've never been here before! [else] Back in {city}! [end]\n\n[if hasLandmark] {City}! I've always wanted to see {landmark}. [end]\n\nHello, {city}! [or] Here we are in {city}!        (the game picks one)\n\nAlso: [if not firstVisit], [if daytime = no], [else if hasFood]. Every [if] needs an [end]. The city conditions work on lines that are about a city.\n\nBy entry code, on any line:\n[if hasName] Hi {playerName}! [else] Hi there! [end]\n[if hasPetName] How is {petName}? [end]        (for a value you added as petName)" }),
      h("table", { id: "scriptConditions", style: "width:100%;text-align:left" }, Object.keys(D.conditions()).map(function (c) { return h("tr", { "data-cond": c }, [h("td", null, h("code", { text: "[if " + c + "]" })), h("td", { text: D.conditions()[c] })]); })),
      h("table", { style: "width:100%;border-collapse:collapse;text-align:left;vertical-align:top" }, [h("tr", null, ["Variable", "Becomes", "Example", "Used in"].map(function (t) { return h("th", { text: t }); }))].concat(rows))]);
  }

  // ---- publishing
  function problems() {
    var o = D.readOverrides(), out = [], names = { scripts: function (k) { return (D.SCRIPT_LABELS[k] || [k])[0]; }, pools: function (k) { return D.POOL_LABELS[k] || k; }, facts: function (k) { return "facts: " + k; }, words: function (k) { return "city words: " + k; } };
    Object.keys(names).forEach(function (part) { Object.keys(o[part]).forEach(function (k) { if (problemsIn(part, k, text(o[part][k])).length) out.push(names[part](k)); }); });
    return out;
  }
  // published wording plus this browser's draft, without anything that matches the built-in wording
  // ---- players: what each entry code says. Stays in this browser unless it is ticked for publishing.
  var sharePlayers = false, DRAFT = "midnight_agency_dialogue_v1";
  function draftPlayers() { try { return (JSON.parse(localStorage.getItem(DRAFT) || "null") || {}).players || {}; } catch (e) { return {}; } }
  function savePlayers(p) { try { var o = JSON.parse(localStorage.getItem(DRAFT) || "null") || {}; o.players = p; localStorage.setItem(DRAFT, JSON.stringify(o)); } catch (e) {} }
  function parseValues(text) {
    var values = {}, bad = [];
    lines(text).forEach(function (l) {
      var m = l.match(/^\{?([A-Za-z]\w*)\}?\s*=\s*(.+)$/), k = m && m[1].charAt(0).toLowerCase() + m[1].slice(1);
      if (!m || D.GLOSSARY[k] || k === "name" || k === "place" || k === "seed" || k === "chat" || /[{}\[\]]/.test(m[2])) bad.push(l); else values[k] = m[2].trim();
    });
    return { values: values, bad: bad };
  }
  function playerRow(code, rec) {
    var input = function (key, label, value, width) { return h("input", { "data-player": key, "aria-label": label, placeholder: label, value: value, style: "font:inherit;width:" + width }); };
    var codeBox = input("code", "4-digit code", code, "8em"), nameBox = input("name", "First name (optional)", rec.name || "", "14em");
    var vals = h("textarea", { "data-player": "values", rows: "3", "aria-label": "Other values", placeholder: "Other values, one per line:  petName = Biscuit", style: "width:100%;box-sizing:border-box;font:inherit" });
    vals.value = Object.keys(rec.values || {}).map(function (k) { return k + " = " + rec.values[k]; }).join("\n");
    var warn = h("small", { class: "se-warn", role: "status", style: "color:#EF4444" });
    function store(remove) {
      var c = codeBox.value.trim(), v = parseValues(vals.value), p = draftPlayers();
      if (!remove && !/^\d{4}$/.test(c)) { warn.textContent = "The code must be 4 digits."; return; }
      if (!remove && v.bad.length) { warn.textContent = "I cannot use: " + v.bad.join("; ") + " (write name = words, and pick a new name)"; return; }
      if (code && (remove || c !== code)) p[code] = null;
      if (!remove) p[c] = { name: nameBox.value.trim(), values: v.values };
      savePlayers(p); D.saveOverrides(D.readOverrides()); build(); mount.querySelector("#scriptPlayers").open = true;
    }
    return h("div", { class: "se-player", "data-code": code || "new", style: "margin:10px 0;border-top:1px solid var(--border);padding-top:8px" }, [
      h("div", { style: "display:flex;gap:6px;flex-wrap:wrap" }, [codeBox, nameBox]), vals, warn,
      h("div", { style: "display:flex;gap:6px" }, [h("button", { type: "button", class: "btn", "data-act": "save-player", text: code ? "Save player" : "Add player", on: { click: function () { store(false); } } }),
        code ? h("button", { type: "button", class: "btn", "data-act": "remove-player", text: "Remove", on: { click: function () { store(true); } } }) : null])]);
  }
  function players() {
    var list = window.MAPlayers.all(), share = h("input", { type: "checkbox", id: "sharePlayers", on: { change: function () { sharePlayers = share.checked; } } });
    share.checked = sharePlayers;
    return h("details", { id: "scriptPlayers", style: "margin:10px 0" }, [h("summary", { text: "Players: names and values for each entry code" }),
      h("p", { text: "A code listed here opens the game and fills {playerName} and your own values. Changes work in this browser straight away. They take effect in a sentence once that code is used to sign in." })]
      .concat(Object.keys(list).sort().map(function (c) { return playerRow(c, list[c]); }), [playerRow("", {}),
      h("label", { style: "display:block;margin-top:8px" }, [share, " Also publish these to the site, so they work on other devices. The site's files are public: use a first name or nickname only, and nothing private."])]));
  }

  function merged(base) {
    var o = D.readOverrides(), out = { scripts: {}, pools: {}, facts: {}, words: {} }, people = {};
    [base.players || {}, sharePlayers ? draftPlayers() : {}].forEach(function (src) { Object.keys(src).forEach(function (c) { if (src[c]) people[c] = src[c]; else delete people[c]; }); });
    if (Object.keys(people).length) out.players = people;
    Object.keys(out).filter(function (part) { return part !== "players"; }).forEach(function (part) {
      var all = {}; [base[part] || {}, o[part]].forEach(function (src) { Object.keys(src).forEach(function (k) { all[k] = src[k]; }); });
      Object.keys(all).forEach(function (k) { if (builtIn(part, k) !== undefined && !same(all[k], builtIn(part, k))) out[part][k] = all[k]; });
    });
    return out;
  }
  function fileText(data) { return "/* Wording published from the GM Suite Script Editor. The editor rewrites this file; keep the one-line JSON. */\nwindow.MA_PUBLISHED = " + JSON.stringify(data) + ";\n"; }
  function toB64(s) { var b = new TextEncoder().encode(s), out = ""; b.forEach(function (x) { out += String.fromCharCode(x); }); return btoa(out); }
  function fromB64(s) { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), function (c) { return c.charCodeAt(0); })); }
  function publish(key, say) {
    var bad = problems(); if (bad.length) { say("Not published. Fix the red notes in: " + bad.join("; "), true); return; }
    if (!key) { say("Paste your GitHub access key first.", true); return; }
    var head = { Authorization: "Bearer " + key, Accept: "application/vnd.github+json" }, data;
    say("Publishing\u2026");
    fetch(API + "?ref=" + BRANCH, { headers: head, cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error("GitHub said " + r.status + (r.status === 401 ? ": the key was not accepted." : r.status === 404 ? ": the key cannot see this repository." : "."));
      return r.json();
    }).then(function (file) {
      var m = fromB64(file.content).match(/MA_PUBLISHED = (\{.*\});/); if (!m) throw new Error("The published file on GitHub could not be read, so nothing was changed.");
      data = merged(JSON.parse(m[1]));
      return fetch(API, { method: "PUT", headers: head, body: JSON.stringify({ message: "Update dialogue from the Script Editor", content: toB64(fileText(data)), sha: file.sha, branch: BRANCH }) });
    }).then(function (r) {
      if (!r.ok) throw new Error("GitHub said " + r.status + (r.status === 403 || r.status === 404 ? ": the key needs Contents read and write access." : "."));
      window.MA_PUBLISHED = data; var kept = sharePlayers ? {} : draftPlayers(); D.saveOverrides({ scripts: {}, pools: {}, facts: {}, words: {} }); savePlayers(kept); build();
      say("Published. The site usually updates within a few minutes; players see it the next time they open the game online.");
    }).catch(function (e) { say(String(e && e.message || e) + " Your draft is still saved here.", true); });
  }
  function download() {
    var a = h("a", { download: "dialogue-published.js", href: URL.createObjectURL(new Blob([fileText(merged(D.readPublished()))], { type: "text/javascript" })) });
    document.body.appendChild(a); a.click(); a.remove();
  }
  var keyHeld = "";
  function publisher() {
    var status = h("div", { id: "publishMsg", role: "status", "aria-live": "polite" });
    function say(t, bad) { var el = document.getElementById("publishMsg") || status; el.textContent = t; el.style.color = bad ? "#EF4444" : ""; }
    var key = h("input", { type: "password", id: "publishKey", autocomplete: "off", "aria-label": "GitHub access key", placeholder: "GitHub access key", style: "min-width:220px;font:inherit" });
    key.value = keyHeld; key.addEventListener("input", function () { keyHeld = key.value.trim(); });
    return h("div", { id: "publisher", style: "margin:8px 0" }, [
      h("div", { style: "display:flex;gap:8px;flex-wrap:wrap" }, [key,
        h("button", { type: "button", class: "btn", id: "publishBtn", text: "Publish to the site", on: { click: function () { publish(keyHeld, say); } } }),
        h("button", { type: "button", class: "btn", id: "downloadBtn", text: "Download the file instead", on: { click: download } })]),
      h("details", null, [h("summary", { text: "How to get a key (once)" }), h("p", { text: "On GitHub: Settings, Developer settings, Personal access tokens, Fine-grained tokens, Generate new token. Under Repository access choose Only select repositories and pick midnight-agency-hq. Under Permissions set Contents to Read and write. Keep it private, like a password. It is not saved here, so paste it each time." })]),
      status]);
  }
  function build() {
    mount.innerHTML = "";
    msg = h("div", { class: "hint-note", role: "status", "aria-live": "polite", id: "scriptMsg" });
    mount.appendChild(publisher()); mount.appendChild(msg); mount.appendChild(glossary());
    if (window.MAPlayers) mount.appendChild(players());
    GROUPS.forEach(function (g, i) {
      var keys = Object.keys(D.SCRIPT_LABELS).filter(function (k) { return g[1].test(k); }); if (!keys.length) return;
      mount.appendChild(group(g[0], keys.map(function (k) { return row("scripts", k, D.SCRIPT_LABELS[k][0], D.SCRIPT_LABELS[k][1]); }), i === 0));
    });
    mount.appendChild(group("Quick lines and banter (one per line; the game picks one)", Object.keys(D.POOL_LABELS).map(function (k) { return row("pools", k, D.POOL_LABELS[k], ""); })));
    mount.appendChild(group("City words: food, sight and memory", Object.keys(D.DEFAULT_WORDS).map(function (k) { return row("words", k, title(k), "three lines"); })));
    if (window.CityTrivia) mount.appendChild(group("City facts (one per line; told in order)", Object.keys(window.CityTrivia.FACTS).map(function (k) { return row("facts", k, title(k), ""); })));
    mount.appendChild(h("div", { style: "margin-top:12px" }, [h("button", { type: "button", class: "btn", id: "scriptResetAll", text: "Restore every line", on: { click: function () {
      if (!confirm("Put every line back to the built-in wording? Publish afterwards to change the site.")) return;
      var o = { scripts: {}, pools: {}, facts: {}, words: {} }, p = D.readPublished();
      Object.keys(o).forEach(function (part) { Object.keys(p[part]).forEach(function (k) { o[part][k] = builtIn(part, k); }); });
      var keep = draftPlayers(); D.saveOverrides(o); savePlayers(keep); build();
    } } })]));
  }
  build();
})();
