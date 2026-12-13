/* Midnight Agency - counter-attack card (Wave 12). Draws one CounterAttack on the center stage: file-tab header, the partner's line (spoken automatically by the desk),
   then a scramble (embedded one-round Cipher Lab) or a decoy (the crew's fake alert + four city buttons + Factbook). Wrong answers are free, Hint is always there.
   Wave 22: no "NO TIMER" pill, no "Hear it", no "Ask HQ". render(host, c, o) o: { name, ctx, deps, fileTab(crumbs,right), speak(text), openFactbook(), sfx(n), onClose(result), onChange() } */
(function (global) {
  "use strict";
  function h(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === "class") n.className = attrs[k]; else if (k === "on") Object.keys(attrs.on).forEach(function (e) { n.addEventListener(e, attrs.on[e]); }); else n.setAttribute(k, attrs[k]); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }
  function render(host, c, o) {
    var CA = global.CounterAttack, k = c && c.counter; host.innerHTML = "";
    if (!k) return false;
    var first = (o.name || "Sofia").split(" ")[0], L = CA.lines(first, k.kind), body = h("div", { class: "ca-body", id: "counterBody" }), say = h("div", { class: "ca-say", id: "counterSay", "aria-live": "polite" }, k.status === "open" ? L.intro : "");
    var title = k.kind === "scramble" ? "RADIO JAMMED" : (k.round && k.round.flavor === "reroute" ? "ROUTE HIJACKED" : "DISPATCH INTERCEPTED");
    var card = h("div", { class: "ca-card ca-" + k.kind, id: "counterCard" }, [
      o.fileTab ? o.fileTab(["COUNTER-ATTACK", title], k.status === "open" ? "" : "DONE") : h("div", { class: "ftab" }, title),
      h("div", { class: "ca-talk" }, [h("div", { class: "ca-av", "aria-hidden": "true" }, first.charAt(0).toUpperCase()), say]),
      body]);
    host.appendChild(card);
    function setSay(t) { say.textContent = t; }
    function finish(res) { if (o.onChange) o.onChange(); showResult(res); }
    function showResult(res) {
      body.innerHTML = "";
      var solved = k.status === "solved";
      setSay(solved ? L.win : L.skip);
      body.appendChild(h("div", { class: "ca-result" + (solved ? " win" : ""), id: "counterResult" }, [
        h("div", { class: "ca-big" }, solved ? "★ Clue unlocked!" : "HQ is on it."),
        h("div", { class: "ca-reward" }, solved ? (res && res.text) || (k.reward && k.reward.text) || "Nice work!" : "Nothing lost. The trail is still open."),
        solved && k.reward && k.reward.trust ? h("div", { class: "mute" }, "+1 trust with HQ") : null,
        h("button", { class: "btn pink big", id: "counterContinue", on: { click: function () { if (o.onClose) o.onClose(k.status); } } }, "Back to the trail ▶")]));
    }
    function doSkip() { CA.skip(c); finish(); }       // only if the cipher minigame cannot load (never offered as a button)
    if (k.status !== "open") { showResult(); return true; }

    if (k.kind === "scramble") {
      var slots = global.MinigameSlots, mount = h("div", { class: "ca-mount" }); body.appendChild(mount);
      var started = slots && slots.has && slots.has("cipher") && slots.open("cipher", { mount: mount, round: k.round, rng: o.ctx && o.ctx.rng,
        onHint: function () { var r = CA.hint(c); if (o.onChange) o.onChange(); return r && r.text; },
        onMiss: function () { CA.checkScramble(c, -1, false); },
        onSolved: function (r) { var res = CA.solve(c, o.ctx); finish(res); },
        });
      if (!started) { body.appendChild(h("div", { class: "cl-note" }, "The radio is too noisy right now. Try again at the next stop.")); doSkip(); }
    } else {
      var r = k.round, box = h("div", { class: "ca-opts", id: "counterOpts" }), msg = h("div", { class: "cl-note", id: "counterMsg" }, "Tap the answer you trust.");
      if (r.tip) body.appendChild(h("div", { class: "ca-tip", id: "counterTip" }, [h("span", { class: "ca-tag" }, r.flavor === "reroute" ? "REROUTED ALERT" : "INTERCEPTED"), h("span", {}, r.tip)]));
      body.appendChild(h("div", { class: "ca-q", id: "counterQ" }, r.question));
      r.options.forEach(function (opt) {
        var b = h("button", { class: "btn ca-opt" + (r.elim.indexOf(opt.pid) !== -1 ? " out" : ""), "data-pid": opt.pid, on: { click: function () {
          var res = CA.answerDecoy(c, opt.pid);
          if (res.correct) { var s = CA.solve(c, o.ctx); finish(s); }
          else { b.classList.add("out"); b.disabled = true; msg.textContent = res.message; if (o.onChange) o.onChange(); }
        } } }, opt.label);
        if (r.elim.indexOf(opt.pid) !== -1) b.disabled = true;
        box.appendChild(b);
      });
      body.appendChild(box); body.appendChild(msg);
      body.appendChild(h("div", { class: "cl-acts" }, [
        h("button", { class: "btn", id: "counterHint", on: { click: function () { var hh = CA.hint(c); if (hh) { msg.textContent = hh.text; if (hh.eliminated != null) { var t = box.querySelector('[data-pid="' + hh.eliminated + '"]'); if (t) { t.classList.add("out"); t.disabled = true; } } } if (o.onChange) o.onChange(); } } }, "Hint"),
        h("button", { class: "btn gold", id: "counterBook", on: { click: function () { if (o.openFactbook) o.openFactbook(); } } }, "Open Factbook")]));
    }
    return true;
  }
  global.CounterUI = { render: render };
})(typeof window !== "undefined" ? window : globalThis);
