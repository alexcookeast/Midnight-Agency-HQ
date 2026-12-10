/* Midnight Agency - modular suspect portraits from vendored Open Peeps parts (Wave 16).
 * Artwork: Open Peeps by Pablo Stanley (CC0 1.0), SVG data extracted from @opeepsfun/open-peeps (MIT) into
 * assets/portraits/open-peeps/parts.js. Nothing is fetched at runtime, so it works fully offline.
 *
 * Layers (bottom to top): body (outfit) -> head (hair style + hair colour + skin) -> eyes (iris colour) -> face (expression) -> beard.
 * Dossier mapping:  hairStyle -> head part, hairColor -> head ink colour, eyeColor -> iris dots, facialHair -> beard part,
 *                   outfit -> body part + colours, complexion -> skin tone.
 * NOT drawn into the bust (so the picture is never stretched or cluttered): gear -> a corner badge icon, build + height -> small trait badges.
 * Expression states: "scheming" (focused, with a tiny idle sway that only uses transform) and "caught" (surprised, with a stamp).
 * compose()/recipeFor() are pure and Node-testable; node() builds the DOM. */
(function (global) {
  "use strict";
  var P = function () { return global.OpenPeepsParts || null; };
  var SKIN = { fair: "#F1D4BF", olive: "#D9B994", tan: "#C99A6E", "deep-brown": "#7A5036", "warm-brown": "#A5765A" };
  var HAIR = { black: "#1F1D24", "dark-brown": "#3A2518", "light-brown": "#7A5232", blonde: "#D9B04A", "red-auburn": "#A5461F", "silver-gray": "#9AA0AE" };
  var IRIS = { brown: "#6B3E1C", hazel: "#9A7A2E", green: "#2F8A52", blue: "#2F7FD0", gray: "#8793A3" };
  var HEAD = { "short-cropped": "ShortOne", "wavy-swept": "Wavy", curly: "Afro", braids: "Twists", "ponytail-bun": "Bun", tousled: "MediumBangsOne" };
  var BEARD = { "clean-shaven": null, stubble: "Chin", "handlebar-mustache": "MustacheYosemite", "walrus-mustache": "MustacheBull", goatee: "Goatee", "full-beard": "Full" };
  var OUTFIT = {
    "trench-coat":   { part: "ShirtCoat",         colors: { jacketColor: "#B08968", topColor: "#E8DCC8" } },
    "sailor-sweater": { part: "PoloSweater",      colors: { topColor: "#244A7A" } },
    "tailored-suit": { part: "BlazerBlackTee",    colors: { blazerColor: "#3B4A6B" } },
    "winter-parka":  { part: "Hoodie",            colors: { topColor: "#2D7D7A" } },
    "field-vest":    { part: "ButtonPocketShirt", colors: { topColor: "#6B8E4E" } },
    "rain-mac":      { part: "Jacket",            colors: { jacketColor: "#E3B505", topColor: "#F4EFE2" } }
  };
  var EXPR = { scheming: "Driven", caught: "Awe" };
  // iris dot centres inside each face's own 289x293 box (left, right) + radius
  var EYES = { Driven: [[98, 113], [209, 113], 11], Awe: [[92, 112], [207, 112], 15], Suspicious: [[98, 113], [209, 113], 11], Serious: [[98, 113], [209, 113], 11], Contempt: [[98, 113], [209, 113], 11] };
  var GEAR_LABEL = { "brass-compass": "Brass compass", "tin-of-mints": "Tin of mints", "transit-pass-case": "Rail-pass holder", "folding-umbrella": "Folding umbrella", "field-sketchbook": "Pocket notebook", "messenger-satchel": "Messenger bag", binoculars: "Binoculars", "pocket-watch": "Pocket watch" };
  var BUILD_LABEL = { wiry: "Wiry", athletic: "Athletic", stocky: "Stocky", lanky: "Lanky" }, HEIGHT_LABEL = { short: "Short", average: "Medium height", tall: "Tall" };
  var VB = "250 215 840 905";

  function cat(v) { return v && typeof v === "object" ? v.category : v; }
  // The whole look as plain data, straight from the Dossier fields.
  function recipeFor(s, opts) {
    s = s || {}; var ap = s.appearance || s.traits || {}, wd = s.wardrobe || {}, st = (opts && opts.state) || "scheming";
    var h = 2166136261 >>> 0; String(s.id || "x").split("").forEach(function (ch) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; });
    var outfit = cat(wd.outfit), gear = Array.isArray(wd.accoutrements) ? cat(wd.accoutrements[0]) : cat(wd.gear || wd.accoutrements || wd.accoutrement);
    var OK = Object.keys(OUTFIT), GK = Object.keys(GEAR_LABEL);
    if (!outfit) outfit = OK[h % OK.length]; if (!gear) gear = GK[(h >>> 5) % GK.length];   // older saves without a wardrobe: a stable pick per suspect
    var o = OUTFIT[outfit] || OUTFIT["trench-coat"];
    return {
      state: st, expression: EXPR[st] || EXPR.scheming,
      facing: (h >>> 9) % 2 ? -1 : 1, tilt: ((h >>> 13) % 7) - 3,        // Wave 18: variety. Half the roster faces the other way and each head sits at its own slight angle

      skin: SKIN[cat(ap.complexion)] || SKIN.tan, skinKey: cat(ap.complexion) || null,
      hair: { style: cat(ap.hairStyle) || "short-cropped", part: HEAD[cat(ap.hairStyle)] || "ShortOne", colorKey: cat(ap.hairColor) || "dark-brown", color: HAIR[cat(ap.hairColor)] || HAIR["dark-brown"] },
      eyes: { key: cat(ap.eyeColor) || "brown", color: IRIS[cat(ap.eyeColor)] || IRIS.brown },
      mark: cat(ap.mark) || "none",
      beard: { key: cat(ap.facialHair) || "clean-shaven", part: BEARD[cat(ap.facialHair)] || null, color: HAIR[cat(ap.hairColor)] || HAIR["dark-brown"] },
      outfit: { key: outfit || "trench-coat", part: o.part, colors: o.colors },
      gear: gear || null, gearLabel: GEAR_LABEL[gear] || null,
      build: cat(ap.build) || null, buildLabel: BUILD_LABEL[cat(ap.build)] || null, height: cat(ap.height) || null, heightLabel: HEIGHT_LABEL[cat(ap.height)] || null
    };
  }
  function esc(v) { return String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
  function partSvg(slot, id, colors, ink) {
    var pt = P(), part = pt && pt[slot] && pt[slot][id]; if (!part) return "";
    return part.els.map(function (e) {
      var tag = e[0], fill = e[1], at = e[2], f = fill;
      if (typeof fill === "string" && fill.charAt(0) === "$") { var role = fill.slice(1); f = colors[role] || (role === "outlineColor" ? ink : part.defs[role]) || "#000"; }
      var a = Object.keys(at).filter(function (k) { return at[k] && String(at[k]).charAt(0) !== "$"; }).map(function (k) { return k.replace(/[A-Z]/g, function (m) { return "-" + m.toLowerCase(); }) + '="' + esc(at[k]) + '"'; }).join(" ");
      return "<" + tag + " " + a + ' fill="' + esc(f) + '"/>';
    }).join("");
  }
  var INK = "#1B1B24";
  function faceSvg(r) {
    var e = EYES[r.expression] || EYES.Driven, ring = true;   // a coloured iris ring sits around each pupil, on top of the line art
    var iris = '<g data-layer="eyes" data-eye="' + r.eyes.key + '">' + [e[0], e[1]].map(function (c) { return ring ? '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + (e[2] - 2) + '" fill="none" stroke="' + r.eyes.color + '" stroke-width="' + (r.expression === "Awe" ? 5 : 4) + '"/>' : '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + e[2] + '" fill="' + r.eyes.color + '"/>'; }).join("") + "</g>";
    var face = '<g data-layer="face" data-part="' + r.expression + '">' + partSvg("face", r.expression, {}, INK) + "</g>";
    return (ring ? face + iris : iris + face) + markSvg(r, e);
  }
  // Wave 18: distinguishing marks, drawn in the face box (289x293) on top of the line art. Scars are thin and old; the eye patch covers the eye on the portrait's left.
  function markSvg(r, e) {
    var m = r.mark; if (!m || m === "none") return "";
    var L = e[0], R = e[1], g = '<g data-layer="mark" data-mark="' + m + '">';
    if (m === "eye-patch") g += '<path d="M6 ' + (L[1] - 30) + ' L' + (L[0] - 10) + ' ' + (L[1] - 8) + ' L' + (R[0] + 20) + ' ' + (R[1] - 22) + ' L282 ' + (R[1] - 30) + '" fill="none" stroke="#15151C" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><ellipse cx="' + L[0] + '" cy="' + (L[1] + 4) + '" rx="' + (e[2] + 26) + '" ry="' + (e[2] + 22) + '" fill="#15151C" stroke="#4A4A58" stroke-width="3"/>';
    else if (m === "cheek-scar") g += '<path d="M' + (R[0] + 4) + ' ' + (R[1] + 26) + ' l 18 56" fill="none" stroke="#C2554A" stroke-width="9" stroke-linecap="round"/><path d="M' + (R[0] - 10) + ' ' + (R[1] + 44) + ' l 34 -10 M' + (R[0] - 4) + ' ' + (R[1] + 62) + ' l 34 -10" fill="none" stroke="#C2554A" stroke-width="6" stroke-linecap="round"/>';
    else if (m === "eyebrow-scar") g += '<path d="M' + (L[0] - 6) + ' ' + (L[1] - 62) + ' l 24 50" fill="none" stroke="#F4EFE2" stroke-width="12" stroke-linecap="round"/><path d="M' + (L[0] - 6) + ' ' + (L[1] - 62) + ' l 24 50" fill="none" stroke="#C2554A" stroke-width="5" stroke-linecap="round"/>';
    else if (m === "freckles") [[L[0] - 22, L[1] + 26], [L[0], L[1] + 36], [L[0] + 22, L[1] + 24], [R[0] - 14, R[1] + 28], [R[0] + 8, R[1] + 38], [R[0] + 28, R[1] + 26], [L[0] - 4, L[1] + 56], [R[0] + 12, R[1] + 58]].forEach(function (p) { g += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="6" fill="#8A4F2E" opacity=".8"/>'; });
    return g + "</g>";
  }
  // Pure: a complete <svg> string for a recipe.
  function compose(r) {
    if (!P()) return "";
    var off = (P().head[r.hair.part] || {}).off || [0, 0];
    var skinC = { skinColor: r.skin }, bodyC = Object.assign({ skinColor: r.skin }, r.outfit.colors), headC = { skinColor: r.skin };
    var s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + VB + '" class="pp-svg" aria-hidden="true" focusable="false">'
      + '<g data-layer="body" data-part="' + r.outfit.part + '" data-outfit="' + r.outfit.key + '" transform="translate(147 639)">' + partSvg("body", r.outfit.part, bodyC, INK) + "</g>"
      + '<g data-layer="hair" data-part="' + r.hair.part + '" data-hair="' + r.hair.style + '" data-haircolor="' + r.hair.colorKey + '" transform="translate(' + (342 + off[0]) + " " + (190 + off[1]) + ')">' + partSvg("head", r.hair.part, headC, r.hair.color) + "</g>"
      + '<g transform="translate(531 366)">' + faceSvg(r) + "</g>"
      + (r.beard.part ? '<g data-layer="beard" data-part="' + r.beard.part + '" data-beard="' + r.beard.key + '" transform="translate(495 518)">' + partSvg("beard", r.beard.part, {}, r.beard.color) + "</g>" : "")
      + "</svg>";
    return s;
  }
  // Tiny 24x24 gear icons (one clean badge in the corner; never drawn over the portrait).
  var ICON = {
    "brass-compass": '<circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 6l2.5 6L12 18l-2.5-6z" fill="currentColor"/>',
    "tin-of-mints": '<rect x="4" y="8" width="16" height="9" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 12h16" stroke="currentColor" stroke-width="2"/>',
    "transit-pass-case": '<rect x="5" y="4" width="14" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 9h8M8 13h5" stroke="currentColor" stroke-width="2"/>',
    "folding-umbrella": '<path d="M3 12a9 9 0 0118 0z" fill="currentColor"/><path d="M12 12v6a2 2 0 01-4 0" fill="none" stroke="currentColor" stroke-width="2"/>',
    "field-sketchbook": '<rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 3v18" stroke="currentColor" stroke-width="2"/>',
    "messenger-satchel": '<rect x="4" y="9" width="16" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 9V6a4 4 0 018 0v3" fill="none" stroke="currentColor" stroke-width="2"/>',
    binoculars: '<circle cx="7.5" cy="15" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="16.5" cy="15" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7.5 11V5h3v6M16.5 11V5h-3v6" fill="none" stroke="currentColor" stroke-width="2"/>',
    "pocket-watch": '<circle cx="12" cy="13" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9v4l3 2M10 3h4" fill="none" stroke="currentColor" stroke-width="2"/>'
  };
  function gearSvg(g) { return ICON[g] ? '<svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">' + ICON[g] + "</svg>" : ""; }
  function load() { return !!P(); }

  // DOM: <figure class="pp"> with the bust, a gear badge, optional trait badges and an optional stamp.
  function node(s, opts) {
    opts = opts || {}; var size = opts.size || 96, stamp = null;
    (opts.layers || []).forEach(function (l) { if (/^stamp:/.test(l)) stamp = l.slice(6); });
    var state = opts.state || (stamp === "CAUGHT" ? "caught" : "scheming"), r = recipeFor(s, { state: state });
    var f = document.createElement("figure"); f.className = "pp" + (opts.frame ? " pp-" + opts.frame : ""); f.setAttribute("data-state", state);
    f.style.setProperty("--pp", size + "px"); f.dataset.pp = "1"; f.dataset.suspect = (s && s.id) || "";
    f.dataset.hair = r.hair.style; f.dataset.haircolor = r.hair.colorKey; f.dataset.eyes = r.eyes.key; f.dataset.beard = r.beard.key; f.dataset.mark = r.mark; f.dataset.facing = r.facing < 0 ? "left" : "right"; f.style.setProperty("--pp-flip", String(r.facing)); f.style.setProperty("--pp-tilt", r.tilt + "deg"); f.dataset.outfit = r.outfit.key; f.dataset.gear = r.gear || "";
    var art = document.createElement("div"); art.className = "pp-art"; art.innerHTML = compose(r); f.appendChild(art);
    if (r.gear && size >= 60) { var gb = document.createElement("span"); gb.className = "pp-gear"; gb.setAttribute("data-gear", r.gear); gb.title = "Carries: " + (r.gearLabel || r.gear); gb.innerHTML = gearSvg(r.gear); f.appendChild(gb); }
    if (opts.badges !== false && size >= 84 && (r.buildLabel || r.heightLabel)) {
      var bd = document.createElement("figcaption"); bd.className = "pp-badges";
      [["build", r.buildLabel], ["height", r.heightLabel]].forEach(function (b) { if (b[1]) { var sp = document.createElement("span"); sp.setAttribute("data-badge", b[0]); sp.textContent = b[1]; bd.appendChild(sp); } });
      f.appendChild(bd);
    }
    if (stamp) { var st = document.createElement("span"); st.className = "pp-stamp pp-stamp-" + stamp.toLowerCase(); st.textContent = stamp + (stamp === "CAUGHT" ? "!" : ""); f.appendChild(st); }
    f.__recipe = r; return f;
  }
  // Flip an existing portrait to the busted expression (and stamp it) without rebuilding it.
  function setState(f, state, s) {
    if (!f || !f.__recipe) return; var r = f.__recipe; r.state = state; r.expression = EXPR[state] || EXPR.scheming;
    f.setAttribute("data-state", state); f.querySelector(".pp-art").innerHTML = compose(r);
    if (state === "caught" && !f.querySelector(".pp-stamp")) { var st = document.createElement("span"); st.className = "pp-stamp pp-stamp-caught"; st.textContent = "CAUGHT!"; f.appendChild(st); }
  }
  global.OpenPeeps = { markSvg: markSvg, recipeFor: recipeFor, compose: compose, node: node, setState: setState, gearSvg: gearSvg, available: load, HEAD: HEAD, BEARD: BEARD, OUTFIT: OUTFIT, SKIN: SKIN, HAIR: HAIR, IRIS: IRIS, EXPR: EXPR, GEAR_LABEL: GEAR_LABEL, VB: VB };
})(typeof window !== "undefined" ? window : globalThis);
