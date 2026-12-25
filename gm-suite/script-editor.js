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
    ["Buttons she taps", /^btn/]
  ];
  var msg;
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v == null) return; if (k === "on") Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); }); else if (k === "text") e.textContent = v; else e.setAttribute(k, v); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function lines(v) { return String(v).split("\n").map(function (x) { return x.trim(); }).filter(Boolean); }
  function builtIn(part, key) { if (part === "scripts") return D.DEFAULT_SCRIPTS[key]; if (part === "pools") return D.DEFAULT_POOLS[key]; return window.CityTrivia.FACTS[key]; }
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
  function unknown(key, value) { var ok = D.varsFor(key); return D.varsIn(value).filter(function (v, i, all) { return ok.indexOf(v) < 0 && all.indexOf(v) === i; }); }
  function example(t) { var v = {}; Object.keys(D.GLOSSARY).forEach(function (k) { v[k] = D.GLOSSARY[k][1]; }); return D.fill(t, v); }
  function row(part, key, label, hint) {
    var varKey = part === "facts" ? "FACTS." + key : key, box = h("textarea", { rows: part === "scripts" ? "3" : "6", "data-key": key, "aria-label": label, style: "width:100%;box-sizing:border-box;font:inherit" });
    box.value = text(shown(part, key));
    var warn = h("small", { class: "se-warn", role: "status" }), see = h("small", { class: "se-preview", style: "display:block;opacity:.75" });
    function check() {
      var bad = [], extra = unknown(varKey, box.value), own = part === "scripts" ? D.varsIn(D.DEFAULT_SCRIPTS[key]) : [];
      var lost = own.filter(function (v) { return D.varsIn(box.value).indexOf(v) < 0; });
      if (extra.length) bad.push("this line cannot use " + extra.map(function (v) { return "{" + v + "}"; }).join(", "));
      if ((box.value.match(/[{}]/g) || []).length !== 2 * D.varsIn(box.value).length) bad.push("check the curly brackets");
      if (lost.length) bad.push("it usually includes the placeholder " + lost.map(function (v) { return "{" + v + "}"; }).join(", "));
      if (part === "scripts" && box.value.trim().split(/\s+/).length > 70) bad.push("long for a spoken line");
      warn.textContent = bad.join("; "); warn.style.color = bad.length ? "#EF4444" : "";
      see.textContent = D.varsIn(box.value).length ? "Looks like: " + example(box.value) : "";
    }
    box.addEventListener("input", function () { check(); save(part, key, box.value); });
    var chips = D.varsFor(varKey).filter(function () { return part !== "facts"; }).map(function (v) {
      return h("button", { type: "button", class: "btn se-var", "data-var": v, title: D.GLOSSARY[v][0], text: "{" + v + "}", on: { click: function () { box.setRangeText("{" + v + "}", box.selectionStart, box.selectionEnd, "end"); box.focus(); box.dispatchEvent(new Event("input")); } } });
    });
    var reset = h("button", { type: "button", class: "btn", text: "Restore original", on: { click: function () { box.value = text(builtIn(part, key)); check(); save(part, key, box.value); } } });
    check();
    return h("div", { class: "se-row", "data-row": key, style: "margin:10px 0" }, [h("label", null, [h("b", { text: label }), hint ? h("span", { text: "  " + hint, style: "opacity:.7" }) : null, box]), h("div", { class: "se-vars", style: "display:flex;gap:4px;flex-wrap:wrap" }, chips), see, warn, reset]);
  }
  function group(title, rows, open) { return h("details", { open: open ? "" : null }, [h("summary", { text: title + " (" + rows.length + ")" })].concat(rows)); }
  function glossary() {
    var rows = Object.keys(D.GLOSSARY).map(function (v) {
      var used = Object.keys(D.SCRIPT_LABELS).concat(Object.keys(D.POOL_LABELS)).filter(function (k) { return D.varsFor(k).indexOf(v) >= 0; });
      var where = v === "partner" || v === "recruit" ? "every line" : used.map(function (k) { return D.SCRIPT_LABELS[k] ? D.SCRIPT_LABELS[k][0] : D.POOL_LABELS[k]; }).join("; ");
      return h("tr", { "data-var": v }, [h("td", null, h("code", { text: "{" + v + "}" })), h("td", { text: D.GLOSSARY[v][0] }), h("td", { text: D.GLOSSARY[v][1] }), h("td", { text: where, style: "font-size:.85em;opacity:.75" })]);
    });
    return h("details", { id: "scriptGlossary" }, [h("summary", { text: "Glossary of variables" }),
      h("p", { text: "A word in curly brackets is swapped for the real thing while the game runs. Use only the ones shown under a line; tap one to insert it. Spelling and lower case matter." }),
      h("table", { style: "width:100%;border-collapse:collapse;text-align:left;vertical-align:top" }, [h("tr", null, ["Variable", "Becomes", "Example", "Used in"].map(function (t) { return h("th", { text: t }); }))].concat(rows))]);
  }

  // ---- publishing
  function problems() {
    var o = D.readOverrides(), out = [];
    Object.keys(o.scripts).forEach(function (k) { if (unknown(k, o.scripts[k]).length) out.push((D.SCRIPT_LABELS[k] || [k])[0]); });
    Object.keys(o.pools).forEach(function (k) { if (unknown(k, o.pools[k].join(" ")).length) out.push(D.POOL_LABELS[k] || k); });
    return out;
  }
  // published wording plus this browser's draft, without anything that matches the built-in wording
  function merged(base) {
    var o = D.readOverrides(), out = { scripts: {}, pools: {}, facts: {} };
    Object.keys(out).forEach(function (part) {
      var all = {}; [base[part] || {}, o[part]].forEach(function (src) { Object.keys(src).forEach(function (k) { all[k] = src[k]; }); });
      Object.keys(all).forEach(function (k) { if (builtIn(part, k) !== undefined && !same(all[k], builtIn(part, k))) out[part][k] = all[k]; });
    });
    return out;
  }
  function fileText(data) { return "/* Wording published from the GM Suite Script Editor. The editor rewrites this file; keep the one-line JSON. */\nwindow.MA_PUBLISHED = " + JSON.stringify(data) + ";\n"; }
  function toB64(s) { var b = new TextEncoder().encode(s), out = ""; b.forEach(function (x) { out += String.fromCharCode(x); }); return btoa(out); }
  function fromB64(s) { return new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), function (c) { return c.charCodeAt(0); })); }
  function publish(key, say) {
    var bad = problems(); if (bad.length) { say("Not published. Fix the variables in: " + bad.join("; "), true); return; }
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
      window.MA_PUBLISHED = data; D.saveOverrides({ scripts: {}, pools: {}, facts: {} }); build();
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
    GROUPS.forEach(function (g, i) {
      var keys = Object.keys(D.SCRIPT_LABELS).filter(function (k) { return g[1].test(k); }); if (!keys.length) return;
      mount.appendChild(group(g[0], keys.map(function (k) { return row("scripts", k, D.SCRIPT_LABELS[k][0], D.SCRIPT_LABELS[k][1]); }), i === 0));
    });
    mount.appendChild(group("Quick lines and banter (one per line; the game picks one)", Object.keys(D.POOL_LABELS).map(function (k) { return row("pools", k, D.POOL_LABELS[k], ""); })));
    if (window.CityTrivia) mount.appendChild(group("City facts (one per line; told in order)", Object.keys(window.CityTrivia.FACTS).map(function (k) { return row("facts", k, k.replace(/^c-[a-z]{2}-/, "").split("-").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" "), ""); })));
    mount.appendChild(h("div", { style: "margin-top:12px" }, [h("button", { type: "button", class: "btn", id: "scriptResetAll", text: "Restore every line", on: { click: function () {
      if (!confirm("Put every line back to the built-in wording? Publish afterwards to change the site.")) return;
      var o = { scripts: {}, pools: {}, facts: {} }, p = D.readPublished();
      Object.keys(o).forEach(function (part) { Object.keys(p[part]).forEach(function (k) { o[part][k] = builtIn(part, k); }); });
      D.saveOverrides(o); build();
    } } })]));
  }
  build();
})();
