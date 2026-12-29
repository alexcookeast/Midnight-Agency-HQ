/* Cipher Lab: crack secret messages with a decoder dial. Fully offline, no network, no files.
   Rank 1-2: Caesar shift (the shift is told to you). Rank 3-4: Caesar, shift unknown (turn the dial until a real word appears).
   Rank 5+: Atbash mirror alphabet and longer phrases. Wrong answers never cost anything; a hint is always available.
   Pure logic lives in CipherLab.core (testable in Node). Registers into MinigameSlots as "cipher" (the Spycraft "Try it" hook).
   Stars go through MidnightAgencyConfig.addStars. */
(function (global) {
  "use strict";
  var ROUNDS = 5;
  var A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  // Short, kid-friendly spy + geography words (letters only). A little French is sprinkled in on purpose.
  var WORDS = ["PASSPORT", "HARBOR", "COMPASS", "ISLAND", "RIVER", "MOUNTAIN", "DESERT", "TRAIN", "AIRPORT", "MARKET", "LANTERN", "BRIDGE",
    "TICKET", "SUITCASE", "DETECTIVE", "SECRET", "SIGNAL", "MAP", "FLAG", "COAST", "VALLEY", "FOREST", "CASTLE", "TOWER",
    "BONJOUR", "MERCI", "FROMAGE", "BAGUETTE", "VOYAGE", "LUNE"];
  var PHRASES = ["MEET AT THE HARBOR", "THE TRAIN LEAVES AT NOON", "LOOK NEAR THE BRIDGE", "FOLLOW THE RIVER NORTH", "THE FLAG IS RED AND WHITE",
    "BON VOYAGE AGENT", "SECRET MAP IN THE MARKET", "CATCH THE NIGHT FERRY"];

  function settings(level) {
    var l = Math.max(1, Math.min(7, Math.floor(Number(level) || 1)));
    return { level: l, mode: l <= 2 ? "caesar-known" : l <= 4 ? "caesar-unknown" : "atbash", phrases: l >= 6, maxShift: l <= 2 ? 5 : 13 };
  }
  function mod(n, m) { return ((n % m) + m) % m; }
  function shiftText(t, n) {
    return String(t).replace(/[A-Z]/g, function (ch) { return A[mod(A.indexOf(ch) + n, 26)]; });
  }
  function caesarEncode(t, n) { return shiftText(String(t).toUpperCase(), n); }
  function caesarDecode(t, n) { return shiftText(String(t).toUpperCase(), -n); }
  function atbash(t) { return String(t).toUpperCase().replace(/[A-Z]/g, function (ch) { return A[25 - A.indexOf(ch)]; }); }

  function makeRound(level, rng, avoid, leads) {
    rng = rng || Math.random;
    var s = settings(level), list = s.phrases ? PHRASES.concat(WORDS) : WORDS;
    var fresh = list.filter(function (w) { return !avoid || avoid.indexOf(w) < 0; });
    var pool = fresh.length ? fresh : list;
    if (s.phrases) { var ph = pool.filter(function (w) { return w.indexOf(" ") > 0; }); if (ph.length && rng() < 0.6) pool = ph; }
    var lead = (leads || []).filter(function (l) { return !avoid || avoid.indexOf(l.word) < 0; })[0], plain = lead ? lead.word : pool[Math.floor(rng() * pool.length) % pool.length], rd;
    if (s.mode === "atbash") rd = { mode: "atbash", plain: plain, cipher: atbash(plain), shift: null, level: s.level };
    else { var shift = 1 + Math.floor(rng() * s.maxShift) % s.maxShift; rd = { mode: s.mode, plain: plain, cipher: caesarEncode(plain, shift), shift: shift, level: s.level }; }
    if (lead) rd.lead = lead;           // case payoff: solving it delivers a real lead (see CaseEngine.cipherLeads)
    return rd;
  }
  // Counter-attack round: a short 4-5 letter spy/travel word, shift 1-5, and the shift is NOT told (the player turns the dial until it reads as a word).
  var SIMPLE = ["TRAIN", "AGENT", "FLAG", "COAST", "TOWER", "RIVER", "PLANE", "TAXI", "BOAT", "PORT", "GATE", "CODE", "LAKE", "CAMP", "SHIP", "SAFE", "MAPS", "CAPE", "ROAD"];
  function makeSimple(rng, avoid, extra) {
    rng = rng || Math.random;
    var mine = (extra || []).filter(function (w) { return /^[A-Z]{4,8}$/.test(w) && (!avoid || avoid.indexOf(w) < 0); });       // Wave 18: case words (e.g. the run's country) come first
    var fresh = SIMPLE.filter(function (w) { return !avoid || avoid.indexOf(w) < 0; }), pool = mine.length ? mine : fresh.length ? fresh : SIMPLE;
    var plain = pool[Math.floor(rng() * pool.length) % pool.length], shift = 1 + Math.floor(rng() * 5) % 5;
    return { mode: "caesar-hidden", plain: plain, cipher: caesarEncode(plain, shift), shift: shift, level: 1 };
  }
  // What the dial shows. Caesar: dial n undoes a shift of n. Atbash: flipped=true shows the mirrored alphabet read-out.
  function decodeWith(round, dial, flipped) {
    return round.mode === "atbash" ? (flipped ? atbash(round.cipher) : round.cipher) : caesarDecode(round.cipher, dial);
  }
  function isCorrect(round, dial, flipped) { return decodeWith(round, dial, flipped) === round.plain; }
  // Points: first try 3, after a wrong try 2, after a hint or two wrong tries 1.
  function pointsFor(wrongTries, usedHint) { return Math.max(1, 3 - Math.min(2, wrongTries) - (usedHint ? 1 : 0)); }
  function starsFor(solved, total) { total = total || ROUNDS; return solved >= total ? 2 : solved >= Math.ceil(total * 0.8) ? 1 : 0; }
  function hint(round) {
    if (round.mode === "caesar-known") return "The secret shift is " + round.shift + ". Turn the dial to " + round.shift + ".";
    if (round.mode === "caesar-unknown") return "The first letter of the real message is " + round.plain.charAt(0) + ". Turn the dial until your first letter matches.";
    return "Tap Flip. Atbash mirrors the alphabet: A becomes Z, B becomes Y.";
  }
  function dialRow(dial) { return A.split("").map(function (_, i) { return A[mod(i - dial, 26)]; }).join(""); } // letter under each cipher letter

  var core = { ROUNDS: ROUNDS, WORDS: WORDS, PHRASES: PHRASES, settings: settings, caesarEncode: caesarEncode, caesarDecode: caesarDecode, atbash: atbash,
    makeRound: makeRound, makeSimple: makeSimple, decodeWith: decodeWith, isCorrect: isCorrect, pointsFor: pointsFor, starsFor: starsFor, hint: hint, dialRow: dialRow };
  var api = { core: core, open: null };
  global.CipherLab = api;
  function openProxy(ctx) { return api.open(ctx); }   // ctx.mount => single embedded round (counter-attack), else the full Cipher Lab
  if (global.MinigameSlots) global.MinigameSlots.register("cipher", { title: "Cipher Lab", blurb: "Crack coded messages.", open: openProxy });
  if (typeof document === "undefined") return;

  // ------------------------------------------------------------------ UI
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "class") n.className = attrs[k];
      else if (k === "on") Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); });
      else n.setAttribute(k, attrs[k]);
    });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function addCss() {
    if (document.getElementById("cl-css")) return;
    var s = document.createElement("style"); s.id = "cl-css";
    s.textContent = ".cl-sheet{background:var(--card,#221A45);border:2px solid var(--pink,#FF5FA2);border-radius:22px;padding:16px 18px;width:min(900px,100%);max-height:94vh;overflow:auto;color:var(--ink,#F6F2FF)}" +
      ".cl-top{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px}.cl-top h2{margin:0;font-size:20px}" +
      ".cl-msg{font:800 28px ui-monospace,Menlo,Consolas,monospace;letter-spacing:3px;text-align:center;padding:12px;border-radius:14px;background:#0b0818;border:2px solid var(--line,#3B2F70);word-break:break-word}" +
      ".cl-msg.out{color:var(--mint,#6FE3B0)}.cl-lbl{font-size:13px;color:var(--mute,#B9B0DD);margin:8px 0 4px}" +
      ".cl-dial{display:flex;align-items:center;justify-content:center;gap:12px;margin:10px 0}.cl-dial b{font-size:22px;min-width:110px;text-align:center}" +
      ".cl-dial button{min-width:56px;min-height:56px;font-size:24px}" +
      ".cl-rows{font:700 14px ui-monospace,Menlo,Consolas,monospace;letter-spacing:2px;text-align:center;overflow-x:auto;white-space:nowrap;color:var(--mute,#B9B0DD)}.cl-rows div:last-child{color:var(--gold,#FFD76B)}" +
      ".cl-note{min-height:26px;font-weight:800;margin:8px 0}.cl-acts{display:flex;gap:8px;flex-wrap:wrap}";
    document.head.appendChild(s);
  }

  // Single-round, embedded mode (used by the suspect counter-attack): MinigameSlots.open("cipher", { mount: element, round?, level?, rng?, onSolved, onSkip, onHint, onMiss }).
  // One scrambled message, a big dial, a live read-out, Hint and "Ask HQ" (skip). Nothing is timed and a wrong answer costs nothing.
  function mountSingle(ctx) {
    addCss();
    var host = ctx.mount, level = Math.max(1, Math.min(2, Math.floor(Number(ctx.level) || 1))), rng = ctx.rng || Math.random;
    var r = ctx.round || makeRound(level, rng), g = { dial: 0, flipped: false, wrong: 0, hinted: false, done: false };
    var out = el("div", { class: "cl-msg out", id: "csOut", "aria-live": "polite" }, ""), note = el("div", { class: "cl-note", id: "csNote" }, r.mode === "caesar-known" ? "The secret shift is " + r.shift + "." : "Turn the dial until it spells a real word."), dialLbl = el("b", { id: "csDial" }, "");
    var rows = el("div", { class: "cl-rows", id: "csRows" }, [el("div", null, A.split("").join(" ")), el("div", null, "")]);
    function refresh() {
      out.textContent = decodeWith(r, g.dial, g.flipped);
      rows.lastChild.textContent = r.mode === "atbash" ? (g.flipped ? atbash(A).split("").join(" ") : A.split("").join(" ")) : dialRow(g.dial).split("").join(" ");
      dialLbl.textContent = r.mode === "atbash" ? (g.flipped ? "Flipped" : "Normal") : "Dial: " + g.dial;
    }
    function turn(by) { if (!g.done) { g.dial = mod(g.dial + by, 26); refresh(); } }
    function check() {
      if (g.done) return;
      if (isCorrect(r, g.dial, g.flipped)) { g.done = true; note.textContent = "Cracked! " + r.plain; if (ctx.onSolved) ctx.onSolved({ tries: g.wrong, hinted: g.hinted, plain: r.plain, dial: g.dial, flipped: g.flipped }); }
      else { g.wrong += 1; note.textContent = g.wrong >= 2 ? "Not yet. Try the Hint button!" : "Not a real word yet. Keep turning!"; if (ctx.onMiss) ctx.onMiss({ tries: g.wrong }); }
    }
    var control = r.mode === "atbash"
      ? el("div", { class: "cl-dial" }, [el("button", { class: "btn gold", id: "csFlip", on: { click: function () { if (!g.done) { g.flipped = !g.flipped; refresh(); } } } }, "Flip the alphabet"), dialLbl])
      : el("div", { class: "cl-dial" }, [el("button", { class: "btn chev l", id: "csDown", "aria-label": "Turn dial down", on: { click: function () { turn(-1); } } }), dialLbl, el("button", { class: "btn chev r", id: "csUp", "aria-label": "Turn dial up", on: { click: function () { turn(1); } } })]);
    host.innerHTML = "";
    [el("div", { class: "cl-lbl" }, "Scrambled message"), el("div", { class: "cl-msg", id: "csCipher" }, r.cipher), control, el("div", { class: "cl-lbl" }, "What it says now"), out, note, rows,
      el("div", { class: "cl-acts" }, [
        el("button", { class: "btn pink big", id: "csCheck", on: { click: check } }, "That's the message!"),
        el("button", { class: "btn", id: "csHint", on: { click: function () { g.hinted = true; if (ctx.onHint) ctx.onHint();
          if (r.mode === "caesar-hidden") {   // kind hints that never hand over the answer: first nudge the dial one step closer, then show the first letter
            g.hintN = (g.hintN || 0) + 1;
            if (g.hintN === 1 && g.dial !== r.shift) { var up = mod(r.shift - g.dial, 26) <= 13; turn(up ? 1 : -1); note.textContent = "I nudged the dial one step closer!"; }
            else note.textContent = "The first letter is " + r.plain.charAt(0) + ". It has " + r.plain.length + " letters.";
          } else note.textContent = hint(r); } } }, "Hint"),
        ctx.onSkip ? el("button", { class: "btn", id: "csSkip", on: { click: function () { if (!g.done) { g.done = true; ctx.onSkip(); } } } }, "Ask HQ to decode") : null
      ].filter(Boolean))].forEach(function (n) { host.appendChild(n); });
    refresh();
    return { round: r, state: g, destroy: function () { host.innerHTML = ""; } };
  }

  function open(ctx) {
    ctx = ctx || {};
    if (ctx.mount) return mountSingle(ctx);
    addCss();
    var MA = global.MidnightAgencyConfig, level = ctx.level;
    if (!level) { try { level = MA && MA.rankLevel(MA.read()); } catch (e) { level = 1; } }
    var rng = ctx.rng || Math.random;
    var veil = document.createElement("div"); veil.className = "veil"; veil.id = "clVeil"; veil.setAttribute("role", "dialog"); veil.setAttribute("aria-label", "Cipher Lab");
    document.body.appendChild(veil);
    var g = { n: 0, solved: 0, points: 0, seen: [] };
    function close() { veil.remove(); }
    function shell(kids) { veil.innerHTML = ""; veil.appendChild(el("div", { class: "cl-sheet" }, kids)); }

    function next() {
      if (g.n >= ROUNDS) return finish();
      g.round = makeRound(level, rng, g.seen, ctx.leads); g.seen.push(g.round.plain);
      g.dial = 0; g.flipped = false; g.wrong = 0; g.hinted = false; g.done = false;
      draw();
    }
    function draw() {
      var r = g.round, s = settings(level);
      var out = el("div", { class: "cl-msg out", id: "clOut", "aria-live": "polite" }, decodeWith(r, g.dial, g.flipped));
      var note = el("div", { class: "cl-note", id: "clNote" }, r.mode === "caesar-known" ? "The shift is " + r.shift + "." : "Find the real message.");
      var rows = el("div", { class: "cl-rows", id: "clRows" }, [el("div", null, A.split("").join(" ")), el("div", null, r.mode === "atbash" ? (g.flipped ? atbash(A).split("").join(" ") : A.split("").join(" ")) : dialRow(g.dial).split("").join(" "))]);
      function refresh() {
        out.textContent = decodeWith(r, g.dial, g.flipped);
        rows.lastChild.textContent = r.mode === "atbash" ? (g.flipped ? atbash(A).split("").join(" ") : A.split("").join(" ")) : dialRow(g.dial).split("").join(" ");
        var d = document.getElementById("clDial"); if (d) d.textContent = r.mode === "atbash" ? (g.flipped ? "Flipped" : "Normal") : "Dial: " + g.dial;
      }
      function turn(by) { if (g.done) return; g.dial = mod(g.dial + by, 26); refresh(); }
      var control = r.mode === "atbash"
        ? el("div", { class: "cl-dial" }, [el("button", { class: "btn gold", id: "clFlip", on: { click: function () { if (!g.done) { g.flipped = !g.flipped; refresh(); } } } }, "Flip the alphabet"), el("b", { id: "clDial" }, g.flipped ? "Flipped" : "Normal")])
        : el("div", { class: "cl-dial" }, [el("button", { class: "btn chev l", id: "clDown", "aria-label": "Turn dial down", on: { click: function () { turn(-1); } } }), el("b", { id: "clDial" }, "Dial: " + g.dial), el("button", { class: "btn chev r", id: "clUp", "aria-label": "Turn dial up", on: { click: function () { turn(1); } } })]);
      var acts = el("div", { class: "cl-acts" }, [
        el("button", { class: "btn pink", id: "clSubmit", on: { click: function () { submit(note); } } }, "That's the message!"),
        el("button", { class: "btn", id: "clHint", on: { click: function () { g.hinted = true; note.textContent = hint(r); } } }, "Hint"),
        el("button", { "aria-label": "Close", class: "btn x-close", id: "clClose", on: { click: close } }, "Close")
      ]);
      shell([
        el("div", { class: "cl-top" }, [el("h2", null, "Cipher Lab · message " + (g.n + 1) + " of " + ROUNDS), el("span", { class: "mute" }, g.solved + " cracked")]),
        el("div", { class: "cl-lbl" }, "Secret message"), el("div", { class: "cl-msg", id: "clCipher" }, r.cipher),
        control, el("div", { class: "cl-lbl" }, "Decoder (top = coded letter, gold = real letter)"), rows,
        el("div", { class: "cl-lbl" }, "Your decoded message"), out, note, acts
      ]);
      g.note = note;
    }
    function submit(note) {
      if (g.done) return;
      var r = g.round;
      if (isCorrect(r, g.dial, g.flipped)) {
        var pts = pointsFor(g.wrong, g.hinted); g.points += pts; g.solved++; g.done = true;
        note.textContent = "Cracked! " + r.plain + " · +" + pts + " point" + (pts > 1 ? "s" : "") + (r.lead ? " · Lead sent to your case file: " + r.lead.text : "");
        if (r.lead && ctx.onLead) { try { ctx.onLead(r.lead); } catch (e) {} }
        var b = document.getElementById("clSubmit"); b.textContent = g.n + 1 >= ROUNDS ? "See results" : "Next message"; b.id = "clNext";
        b.onclick = function () { g.n++; next(); };
      } else {
        g.wrong++; note.textContent = g.wrong >= 2 ? "Not yet. Try the Hint button!" : "Not a real word yet. Keep turning!";
      }
    }
    function finish() {
      var stars = starsFor(g.solved, ROUNDS), granted = 0;
      if (stars && MA && typeof MA.addStars === "function") { try { MA.addStars(stars); granted = stars; } catch (e) {} }
      api.last = { solved: g.solved, total: ROUNDS, points: g.points, stars: granted };
      if (typeof ctx.onScore === "function") { try { ctx.onScore(g.points); } catch (e) {} }
      shell([
        el("div", { class: "cl-top" }, [el("h2", null, "Cipher Lab · report")]),
        el("div", { class: "cl-note", id: "clResult" }, g.solved + " of " + ROUNDS + " messages cracked · " + g.points + " points" + (granted ? " · +" + granted + " stars" : "")),
        el("div", { class: "mute" }, g.solved >= 4 ? "Top codebreaker, Agent!" : "Good work. Codes get easier every time."),
        el("div", { class: "cl-acts", style: "margin-top:12px" }, [
          el("button", { class: "btn pink", id: "clAgain", on: { click: function () { g = { n: 0, solved: 0, points: 0, seen: [] }; next(); } } }, "Play again"),
          el("button", { class: "btn", id: "clDone", on: { click: close } }, "Back to the desk")
        ])
      ]);
    }
    next();
  }
  api.open = open;
})(typeof window !== "undefined" ? window : globalThis);
