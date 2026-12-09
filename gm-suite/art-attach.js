/* Attach a picture inside any GM Suite generator (Wave 19 slice C). Uses ImageProcessor, then files the result:
 *   companion server running  -> saved to assets/plothooks or assets/portraits and listed in assets/asset-index.json (the single asset index)
 *   no server (static)        -> kept inline as a small data: URL inside the plot or character, plus a Download button so the file can be dropped into assets/ by hand
 * Either way the game falls back quietly (the art simply is not shown) if a picture cannot be found. */
(function (global) {
  "use strict";
  var IP = global.ImageProcessor, S = global.GMServer, INLINE_MAX = 90 * 1024;
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { var v = attrs[k]; if (v == null) return; if (k === "on") Object.keys(v).forEach(function (ev) { e.addEventListener(ev, v[ev]); }); else if (k === "text") e.textContent = v; else e.setAttribute(k, v); });
    [].concat(kids == null ? [] : kids).forEach(function (c) { if (c != null) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  var manifestBytes = null;
  function loadManifest() {
    if (manifestBytes != null || !/^https?:$/.test(location.protocol)) return Promise.resolve(manifestBytes);
    return fetch("../sw-manifest.json").then(function (r) { return r.ok ? r.json() : null; }).then(function (m) { manifestBytes = m && m.bytes ? m.bytes : null; return manifestBytes; }).catch(function () { return null; });
  }
  function b64(blob) { return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { res(String(fr.result).split(",")[1] || ""); }; fr.readAsDataURL(blob); }); }

  // attach(file, kind, { name, focus }) -> { ok, ref, how, result, budget, reason }
  function attach(file, kind, opts) {
    opts = opts || {};
    return IP.process(file, kind, opts).then(function (r) {
      if (!r.ok) return { ok: false, reason: r.reason, result: r };
      return loadManifest().then(function (mb) {
        var bud = mb != null ? IP.budget(mb, r.bytes, 0) : null;
        if (bud && !bud.ok) return { ok: false, reason: "That would push the offline bundle to " + bud.mb + " MB (limit 24 MB).", result: r, budget: bud };
        if (S && S.state.online && S.state.authed) {
          return b64(r.blob).then(function (data) { return S.call("PUT", "/api/assets", { kind: kind, id: r.id, data: data }, 15000); }).then(function (resp) {
            if (resp.status === 201 && resp.json.ok) return { ok: true, how: "server", ref: resp.json.asset.path, result: r, budget: resp.json.budget || bud };
            return { ok: false, reason: resp.json.reason || "The server could not save that picture.", result: r };
          });
        }
        if (r.bytes <= INLINE_MAX) return { ok: true, how: "inline", ref: r.url, result: r, budget: bud };
        return { ok: true, how: "download", ref: "", result: r, budget: bud, note: "Too big to keep inside the story. Download it and put it in " + IP.KINDS[kind].dir + "/ (the file name is " + r.id + "." + r.ext + "), then type that path." };
      });
    });
  }
  // picker(kind, { value, onChange(ref), label }) -> DOM node. Shows a preview, size facts and warnings; "Remove" clears it.
  function picker(kind, o) {
    o = o || {}; var k = IP.KINDS[kind], focus = { x: 0.5, y: 0.5 }, last = null;
    var info = h("div", { class: "hint-note", role: "status", "aria-live": "polite" }), prev = h("img", { alt: "", style: "max-width:100%;max-height:120px;border-radius:6px;display:none" }), dl = h("a", { class: "sec", style: "display:none;margin-left:8px", text: "Download file" });
    var file = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp,image/gif", "aria-label": (o.label || k.label) + ": choose a picture" });
    function sl(label, key) { var r = h("input", { type: "range", min: "0", max: "100", value: "50", "aria-label": label, on: { change: function () { focus[key] = Number(r.value) / 100; if (last) run(last); } } }); return h("label", { style: "font-size:12px;display:inline-flex;gap:4px;align-items:center" }, [label, r]); }
    function show(ref) { if (ref) { prev.src = ref; prev.style.display = "block"; } else { prev.removeAttribute("src"); prev.style.display = "none"; } }
    function run(f) {
      info.textContent = "Processing..."; last = f;
      attach(f, kind, { name: o.name || f.name, focus: focus }).then(function (r) {
        if (!r.ok) { info.textContent = r.reason || "Could not use that picture."; return; }
        var res = r.result, kb = Math.round(res.bytes / 1024), msg = res.width + "x" + res.height + " " + res.ext.toUpperCase() + ", " + kb + " KB (limit " + Math.round(k.maxBytes / 1024) + " KB). " + (r.how === "server" ? "Saved to " + r.ref + "." : r.how === "inline" ? "Kept inside this item." : r.note) + (r.budget ? " Bundle: " + r.budget.mb + " MB of 25." : "") + (res.warnings.length ? " " + res.warnings.join(" ") : "");
        info.textContent = msg; show(res.url); dl.href = res.url; dl.download = res.id + "." + res.ext; dl.style.display = r.how === "inline" ? "none" : "inline";
        if (r.ref !== "" && o.onChange) o.onChange(r.ref, r);
      });
    }
    file.addEventListener("change", function () { if (file.files && file.files[0]) run(file.files[0]); });
    var rm = h("button", { type: "button", class: "sec", text: "Remove picture", on: { click: function () { show(""); info.textContent = "Picture removed."; file.value = ""; last = null; if (o.onChange) o.onChange("", null); } } });
    if (o.value) show(o.value);
    return h("div", { class: "art-picker" }, [h("div", { class: "hint-note", text: k.label + " · saved as " + k.w + "x" + k.h }), file, h("div", { style: "display:flex;gap:10px;flex-wrap:wrap;margin:4px 0" }, [sl("Keep this part in view: left to right", "x"), sl("top to bottom", "y")]), prev, info, h("div", null, [rm, dl])]);
  }
  global.GMArt = { attach: attach, picker: picker };
})(window);
