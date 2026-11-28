/* Composite profile sketches: a base face (an optional AI-made picture, else drawn from the suspect's traits)
   with swappable overlay layers (disguises, props, stamps) and a call/dossier frame. No walk cycles, no video clips.
   Animated states are CSS classes (breathe, pan, stamp snap-in, speech pulse, clue ring). Missing pieces never break it:
   unknown layer ids are skipped, a picture that fails to load falls back to the drawn sketch, and a profile with
   nothing to draw falls back to the coffee-stained "File Missing" folder.
   compose() is pure (Node-testable); node() builds the DOM. */
(function (global) {
  "use strict";
  var HAIR = { black: "#1b1b1f", "dark-brown": "#3a2518", "light-brown": "#7a5232", blonde: "#E3C36A", "red-auburn": "#A5461F", "silver-gray": "#BFC3CC" };
  var SKIN = { fair: "#F3D2B8", olive: "#D9B48C", tan: "#C99366", "deep-brown": "#6B4429", "warm-brown": "#9A6A45" };
  var EYE = { brown: "#4a2a12", hazel: "#8a6a2a", green: "#2f7a4a", blue: "#2f6fb0", gray: "#7b8794" };

  // Overlay layers, all drawn in the same 100x100 box. Order in `layers` = stacking order.
  var LAYERS = {
    "hat-fedora": '<ellipse cx="50" cy="31" rx="30" ry="6" fill="#2b2733"/><path d="M34 31Q34 12 50 12Q66 12 66 31Z" fill="#3a3544"/><rect x="34" y="26" width="32" height="4" fill="#C4302B"/>',
    "hat-cap": '<path d="M32 36Q34 16 50 16Q66 16 68 36Z" fill="#2f6fb0"/><path d="M62 34Q82 34 84 40L62 40Z" fill="#245a91"/>',
    "glasses-round": '<g fill="none" stroke="#14102B" stroke-width="2"><circle cx="43" cy="50" r="7"/><circle cx="57" cy="50" r="7"/><path d="M50 50h0M36 50l-5-2M64 50l5-2"/></g>',
    "glasses-dark": '<rect x="35" y="45" width="13" height="8" rx="3" fill="#14102B"/><rect x="52" y="45" width="13" height="8" rx="3" fill="#14102B"/><path d="M48 49h4" stroke="#14102B" stroke-width="2"/>',
    "mustache-fake": '<path d="M40 60Q50 54 60 60Q50 64 40 60Z" fill="#2b1d12"/>',
    "scarf": '<path d="M30 74Q50 86 70 74L72 88Q50 98 28 88Z" fill="#C4302B"/><path d="M60 80l6 14" stroke="#9c2420" stroke-width="3"/>',
    "wig-red": '<path d="M30 48Q28 18 50 18Q72 18 70 48Q66 32 50 30Q34 32 30 48Z" fill="#C9541F"/>',
    "prop-magnifier": '<circle cx="78" cy="74" r="9" fill="#cfe9ff" fill-opacity=".35" stroke="#C9A66B" stroke-width="3"/><path d="M84 80l9 11" stroke="#C9A66B" stroke-width="4" stroke-linecap="round"/>',
    "prop-briefcase": '<rect x="62" y="78" width="26" height="16" rx="3" fill="#6b4a22"/><rect x="71" y="74" width="8" height="5" rx="2" fill="none" stroke="#6b4a22" stroke-width="2"/>',
    "prop-balloon": '<ellipse cx="80" cy="30" rx="9" ry="11" fill="#FF5FA2"/><path d="M80 41q-3 18 -8 40" stroke="#ffffff88" stroke-width="1.5" fill="none"/>'
  };
  // Stamps are a word on an angled box; they get the snap-in animation.
  var STAMPS = { WANTED: "#C4302B", IDENTIFIED: "#2E8B57", CAUGHT: "#2f6fb0", "ON THE LOOSE": "#C9541F", CLEARED: "#6b6a80" };
  var FRAMES = { none: null, dossier: "dossier", call: "call" };
  // Where the clue ring lands when a trait is highlighted (same 100x100 box).
  var CLUE_SPOTS = { hairColor: [50, 26, 20, 12], hairStyle: [50, 26, 20, 12], eyeColor: [50, 50, 17, 7], facialHair: [50, 61, 14, 8], complexion: [50, 54, 20, 24], build: [50, 92, 30, 9], height: [50, 92, 30, 9] };

  function cat(p, k) { return p && p.traits && p.traits[k] ? (p.traits[k].category || p.traits[k]) : ""; }
  function hasFace(p) { return !!(p && ((p.traits && Object.keys(p.traits).length) || p.baseImage)); }

  function baseSketch(p) {
    var h = HAIR[cat(p, "hairColor")] || "#333", sk = SKIN[cat(p, "complexion")] || "#C99366", ey = EYE[cat(p, "eyeColor")] || "#333";
    var style = String(cat(p, "hairStyle")), fh = String(cat(p, "facialHair")), build = String(cat(p, "build")), ht = cat(p, "height");
    var sw = /stocky|athletic/.test(build) ? 46 : /lanky|wiry/.test(build) ? 30 : 38, top = ht === "tall" ? 84 : ht === "short" ? 94 : 89;
    var back = /ponytail|braids/.test(style) ? '<circle cx="50" cy="22" r="9" fill="' + h + '"/>' : "";
    var cap = /curly/.test(style) ? '<circle cx="34" cy="38" r="9" fill="' + h + '"/><circle cx="50" cy="32" r="11" fill="' + h + '"/><circle cx="66" cy="38" r="9" fill="' + h + '"/>'
      : /bald/.test(style) ? "" : '<path d="M31 46Q30 20 50 20Q70 20 69 46Q64 32 50 31Q36 32 31 46Z" fill="' + h + '"/>';
    var beard = /beard/.test(fh) ? '<path d="M33 56Q50 86 67 56Q60 70 50 70Q40 70 33 56Z" fill="' + h + '"/>' : /mustache|moustache/.test(fh) ? '<path d="M42 59Q50 55 58 59Q50 62 42 59Z" fill="' + h + '"/>' : "";
    return '<g class="sk-body"><path d="M' + (50 - sw) + ' 100 Q50 ' + (top - 6) + ' ' + (50 + sw) + ' 100Z" fill="#3b3470"/></g>' + back +
      '<g class="sk-head"><ellipse cx="50" cy="52" rx="19" ry="23" fill="' + sk + '"/><circle cx="43" cy="50" r="3" fill="' + ey + '"/><circle cx="57" cy="50" r="3" fill="' + ey + '"/>' +
      '<path class="sk-mouth" d="M44 64Q50 68 56 64" stroke="#00000066" stroke-width="2" fill="none"/>' + cap + beard + '</g>';
  }
  function fileMissing(label) {
    var t = String(label || "").replace(/[<&>"]/g, "");
    return '<rect width="100" height="100" fill="#1d1740"/><path d="M12 30h26l5-6h40a4 4 0 0 1 4 4v52a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="#C9A66B"/><path d="M12 34h76a4 4 0 0 1 4 4v42a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="#E3C690"/>' +
      '<circle cx="72" cy="66" r="11" fill="none" stroke="#5B3A1E" stroke-width="3" opacity=".4"/><g transform="rotate(-9 50 58)"><rect x="18" y="48" width="64" height="18" rx="3" fill="none" stroke="#C4302B" stroke-width="2"/><text x="50" y="61" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="9" fill="#C4302B">FILE MISSING</text></g>' +
      (t ? '<text x="18" y="43" font-family="Arial,sans-serif" font-size="6" font-weight="700" fill="#6b4a22">' + t.toUpperCase() + '</text>' : "");
  }
  function stampSvg(word) {
    var w = String(word).toUpperCase(), col = STAMPS[w]; if (!col) return "";
    var fs = w.length > 9 ? 8 : 11, bw = Math.min(92, 12 + w.length * (fs * 0.72));
    return '<g class="sk-stamp" transform="rotate(-14 50 78)"><rect x="' + (50 - bw / 2) + '" y="68" width="' + bw + '" height="18" rx="3" fill="#ffffffcc" stroke="' + col + '" stroke-width="2.4"/>' +
      '<text x="50" y="81" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="' + fs + '" fill="' + col + '" letter-spacing=".6">' + w + '</text></g>';
  }
  function frameSvg(kind, label) {
    var t = String(label || "").replace(/[<&>"]/g, "").slice(0, 18);
    if (kind === "call") return '<g class="sk-frame"><rect x="1" y="1" width="98" height="98" rx="6" fill="none" stroke="#6FE3B0" stroke-width="2"/><rect x="1" y="1" width="98" height="12" fill="#14102Bcc"/><circle cx="8" cy="7" r="2.6" fill="#FF5F7A" class="sk-rec"/><text x="14" y="10" font-family="Arial,sans-serif" font-size="6.5" font-weight="700" fill="#F6F2FF">' + (t || "LIVE CALL") + '</text></g>';
    if (kind === "dossier") return '<g class="sk-frame"><rect x="1" y="1" width="98" height="98" rx="4" fill="none" stroke="#C9A66B" stroke-width="3"/><rect x="1" y="88" width="98" height="11" fill="#C9A66Bdd"/><text x="50" y="96" text-anchor="middle" font-family="Arial,sans-serif" font-size="6" font-weight="800" fill="#3a2a10">' + (t || "CASE FILE").toUpperCase() + '</text></g>';
    return "";
  }

  // opts: { layers:["glasses-round","stamp:WANTED"], frame:"call"|"dossier", label, clue:"eyeColor" }
  // -> { svg, used:[ids], skipped:[ids], base:"image"|"sketch"|"missing", classes }
  function compose(profile, opts) {
    opts = opts || {}; var used = [], skipped = [], body = "", base;
    if (profile && profile.baseImage && !opts.imageFailed) { base = "image"; body = '<image class="sk-img" href="' + String(profile.baseImage).replace(/[<&>"]/g, "") + '" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice"/>'; }
    else if (hasFace(profile) && profile.traits && Object.keys(profile.traits).length) { base = "sketch"; body = '<rect width="100" height="100" fill="#2a2450"/>' + baseSketch(profile); }
    else { base = "missing"; body = fileMissing(profile && (profile.displayName || profile.name)); }
    var stamps = "";
    if (base !== "missing") (opts.layers || []).forEach(function (id) {
      if (String(id).indexOf("stamp:") === 0) { var s = stampSvg(String(id).slice(6)); if (s) { stamps += s; used.push(id); } else skipped.push(id); }
      else if (LAYERS[id]) { body += '<g class="sk-layer" data-layer="' + id + '">' + LAYERS[id] + '</g>'; used.push(id); }
      else skipped.push(id);
    });
    var ring = "";
    if (base !== "missing" && opts.clue && CLUE_SPOTS[opts.clue]) { var c = CLUE_SPOTS[opts.clue]; ring = '<ellipse class="sk-clue" cx="' + c[0] + '" cy="' + c[1] + '" rx="' + c[2] + '" ry="' + c[3] + '" fill="none" stroke="#FFD76B" stroke-width="2.4"/>'; used.push("clue:" + opts.clue); }
    var fr = base !== "missing" && FRAMES[opts.frame || "none"] ? frameSvg(opts.frame, opts.label) : "";
    return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="' + (base === "missing" ? "File missing: no sketch on file" : "Suspect sketch") + '">' + body + ring + stamps + fr + "</svg>",
      used: used, skipped: skipped, base: base };
  }

  var api = { LAYERS: LAYERS, STAMPS: STAMPS, CLUE_SPOTS: CLUE_SPOTS, compose: compose, layerIds: function () { return Object.keys(LAYERS); } };

  if (typeof document !== "undefined") {
    // node(profile, { size, layers, frame, label, clue, breathe, pan, speaking }) -> <span class="mug sk"> with state setters.
    api.node = function (profile, opts) {
      opts = opts || {};
      var box = document.createElement("span"); box.className = "mug sk"; var size = opts.size || 64; box.style.width = box.style.height = size + "px";
      function draw(extra) {
        var r = compose(profile, Object.assign({}, opts, extra || {}, { layers: (box._layers || opts.layers || []), clue: box._clue != null ? box._clue : opts.clue }));
        box.innerHTML = r.svg; box.setAttribute("data-base", r.base); box._last = r;
        var im = box.querySelector(".sk-img");
        if (im) { var t = new Image(); t.onerror = function () { draw({ imageFailed: true }); }; t.src = im.getAttribute("href"); }   // asset missing: drop to the drawn sketch
      }
      box.className += (opts.breathe !== false ? " sk-breathe" : "") + (opts.pan ? " sk-pan" : "") + (opts.speaking ? " sk-speaking" : "");
      box.setLayers = function (l) { box._layers = l; draw(); };
      box.addLayer = function (id) { box._layers = (box._layers || opts.layers || []).concat(id); draw(); };
      box.stamp = function (word) { box.addLayer("stamp:" + word); };      // snap-in animation plays because the stamp node is new
      box.setSpeaking = function (on) { box.classList.toggle("sk-speaking", !!on); };
      box.highlight = function (traitKey) { box._clue = traitKey || null; draw(); };
      draw();
      return box;
    };
  }
  global.SketchOverlay = api;
})(typeof window !== "undefined" ? window : globalThis);
