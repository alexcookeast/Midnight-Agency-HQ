/* Composite profile sketches, built from swappable PARTS in fixed SLOTS, all drawn in the same 100x100 box.
     base     head + neck + shoulders (a whole picture, so an artist can replace it in one file)
     hair     hair   (hair-back is drawn behind the head, e.g. ponytails; both come from one hair part)
     facial   moustache / beard
     eyewear  glasses
     headwear hats
     neckwear scarf / tie
     prop     things held or beside the person (several allowed)
     stamp    WANTED / IDENTIFIED / CAUGHT ... (built in, text on an angled box)
     frame    call or case-file border
   A person is a RECIPE: { base, hair, facial, eyewear, headwear, neckwear, props:[], skin, hairColor, eyeColor }.
   A recipe comes from a portrait key ("chief", an agent name), from suspect traits, or from an explicit profile.recipe.
   Every part exists as a built-in pencil-style vector. An outside artist can replace any of them, or add new ones,
   with no code: put a 100x100 SVG/PNG/WebP in assets/sketch-parts/ and list it in manifest.json
   (see assets/sketch-parts/README.md). An outside part with the same id wins; if its file is missing or fails to
   load, the built-in drawing is used; if there is none, the slot is simply left empty.
   compose() is pure (Node-testable); node() builds the DOM and handles animation states and failed pictures. */
(function (global) {
  "use strict";
  var SLOTS = ["base", "hair", "facial", "eyewear", "headwear", "neckwear", "prop"];       // stacking order, bottom to top
  var SINGLE = { base: 1, hair: 1, facial: 1, eyewear: 1, headwear: 1, neckwear: 1 };
  var INK = "#2a2733", WASH = 0.92;
  var HAIR = { black: "#1f1d24", "dark-brown": "#3a2518", "light-brown": "#7a5232", blonde: "#D9BE6A", "red-auburn": "#A5461F", "silver-gray": "#B7BBC6" };
  var SKIN = { fair: "#F1D4BF", olive: "#D9B994", tan: "#C99A6E", "deep-brown": "#7A5036", "warm-brown": "#A5765A" };
  var EYE = { brown: "#4a2a12", hazel: "#8a6a2a", green: "#2f7a4a", blue: "#2f6fb0", gray: "#7b8794" };

  var PARTS = {};                       // slot -> id -> { label, front(ctx), back(ctx)? }
  var EXT = {};                         // id -> { slot, src, label }   outside artwork, registered from the manifest
  var FAILED = {};                      // id -> true when an outside file did not load
  function def(slot, id, label, front, back) { (PARTS[slot] = PARTS[slot] || {})[id] = { label: label, front: front, back: back || null }; }
  function stroke(w) { return 'stroke="' + INK + '" stroke-width="' + (w || 1.5) + '" stroke-linejoin="round" stroke-linecap="round"'; }

  // ---- base heads: five different face shapes (no plain ovals), pencil outline + light colour wash + hatching
  var HEADS = {
    "head-round": ["Round face", "M50 29C67 29 73 43 72 57C71 73 61 82 50 82C39 82 29 73 28 57C27 43 33 29 50 29Z"],
    "head-square": ["Square jaw", "M33 33Q50 26 67 33L71 58Q70 75 60 82L40 82Q30 75 29 58Z"],
    "head-long": ["Long face", "M37 27Q50 21 63 27L66 56Q65 78 50 89Q35 78 34 56Z"],
    "head-heart": ["Heart face", "M29 38Q31 27 50 26Q69 27 71 38L66 61Q60 79 50 85Q40 79 34 61Z"],
    "head-jowly": ["Soft jaw", "M31 34Q50 26 69 34Q74 50 71 62Q68 80 50 85Q32 80 29 62Q26 50 31 34Z"]
  };
  function shoulders(build) {
    var w = /stocky|athletic/.test(build) ? 12 : /lanky|wiry/.test(build) ? 24 : 18;
    return "M" + w + " 100Q" + (w + 3) + " 84 38 80L62 80Q" + (97 - w) + " 84 " + (100 - w) + " 100Z";
  }
  Object.keys(HEADS).forEach(function (id) {
    def("base", id, HEADS[id][0], function (c) {
      var skin = c.skin, d = HEADS[id][1];
      return '<g class="sk-body"><path d="' + shoulders(c.build) + '" fill="' + c.shirt + '" ' + stroke(1.6) + '/>' +
        '<path d="M43 76v8Q50 90 57 84v-8Z" fill="' + skin + '" ' + stroke(1.3) + '/></g>' +
        '<g class="sk-head"><path d="M29 54q-4 1-3 7q1 4 4 3M71 54q4 1 3 7q-1 4-4 3" fill="' + skin + '" ' + stroke(1.3) + '/>' +
        '<path d="' + d + '" fill="' + skin + '" ' + stroke(1.8) + '/>' +
        '<path d="M60 40l6 8M62 50l5 7M58 60l6 7" ' + stroke(0.9).replace(INK, "rgba(42,39,51,.28)") + ' fill="none"/>' +      // hatching on the shaded side
        '<path d="M36 47q6-3 11-1M53 46q5-2 11 1" fill="none" ' + stroke(1.6) + '/>' +                                              // brows
        '<path d="M37 52q5-4 10 0q-5 3.4-10 0zM53 52q5-4 10 0q-5 3.4-10 0z" fill="#fff" ' + stroke(1.1) + '/>' +
        '<circle cx="42" cy="52" r="1.9" fill="' + c.eye + '"/><circle cx="58" cy="52" r="1.9" fill="' + c.eye + '"/>' +
        '<path d="M50 53q-3 8-2 10q2 1.6 4 0" fill="none" ' + stroke(1.2) + '/>' +                                                   // nose
        '<path class="sk-mouth" d="M43 71q7 3 14 0" fill="none" ' + stroke(1.5) + '/></g>';
    });
  });

  // ---- hair
  function cap(h) { return '<path d="M30 50Q27 24 50 24Q73 24 70 50Q68 36 50 34Q32 36 30 50Z" fill="' + h + '" ' + stroke(1.4) + '/>'; }
  def("hair", "hair-short", "Short hair", function (c) { return cap(c.hair) + '<path d="M40 28q3 3 8 3M55 27q5 1 9 5" fill="none" ' + stroke(0.8).replace(INK, "rgba(255,255,255,.35)") + '/>'; });
  def("hair", "hair-long", "Long hair", function (c) { return '<path d="M29 52Q24 24 50 23Q76 24 71 52L72 80Q66 72 67 52Q64 36 50 35Q36 36 33 52Q34 72 28 80Z" fill="' + c.hair + '" ' + stroke(1.4) + '/>'; });
  def("hair", "hair-curly", "Curly hair", function (c) { return [[33, 40, 9], [41, 31, 10], [51, 28, 11], [61, 31, 10], [68, 40, 9]].map(function (k) { return '<circle cx="' + k[0] + '" cy="' + k[1] + '" r="' + k[2] + '" fill="' + c.hair + '" ' + stroke(1.2) + '/>'; }).join(""); });
  def("hair", "hair-bun", "Hair bun", function (c) { return '<circle cx="50" cy="17" r="8" fill="' + c.hair + '" ' + stroke(1.3) + '/>' + cap(c.hair); });
  def("hair", "hair-ponytail", "Ponytail", function (c) { return cap(c.hair); }, function (c) { return '<path d="M62 30Q86 26 84 58Q82 70 74 74Q80 52 62 42Z" fill="' + c.hair + '" ' + stroke(1.3) + '/>'; });
  def("hair", "hair-bald", "No hair", function () { return '<path d="M40 31q6-4 14-3" fill="none" ' + stroke(0.8).replace(INK, "rgba(255,255,255,.55)") + '/>'; });
  def("hair", "wig-red", "Red wig", function () { return '<path d="M28 52Q24 20 50 20Q76 20 72 52Q68 32 50 30Q32 32 28 52Z" fill="#C9541F" ' + stroke(1.4) + '/>'; });

  // ---- facial hair
  function dark(c) { return c.hair === HAIR.blonde || c.hair === HAIR["silver-gray"] ? c.hair : c.hair; }
  def("facial", "mustache", "Moustache", function (c) { return '<path d="M41 68Q50 62 59 68Q50 73 41 68Z" fill="' + dark(c) + '" ' + stroke(1.1) + '/>'; });
  def("facial", "beard", "Beard", function (c) { return '<path d="M31 60Q50 98 69 60Q64 82 50 82Q36 82 31 60Z" fill="' + dark(c) + '" ' + stroke(1.2) + '/><path d="M43 72q7 3 14 0" fill="none" ' + stroke(1.4) + '/>'; });
  def("facial", "goatee", "Goatee", function (c) { return '<path d="M45 76Q50 86 55 76Z" fill="' + dark(c) + '" ' + stroke(1.1) + '/>'; });
  def("facial", "mustache-fake", "Fake moustache", function () { return '<path d="M40 68Q50 61 60 68Q50 74 40 68Z" fill="#2b1d12" ' + stroke(1.1) + '/>'; });

  // ---- eyewear
  def("eyewear", "glasses-round", "Round glasses", function () { return '<g fill="rgba(200,230,255,.18)" ' + stroke(1.8) + '><circle cx="42" cy="52" r="7.5"/><circle cx="58" cy="52" r="7.5"/><path d="M49.5 51h1M34.5 51l-5-2M65.5 51l5-2" fill="none"/></g>'; });
  def("eyewear", "glasses-square", "Square glasses", function () { return '<g fill="rgba(200,230,255,.18)" ' + stroke(1.8) + '><rect x="34" y="46" width="15" height="11" rx="2"/><rect x="51" y="46" width="15" height="11" rx="2"/><path d="M49 50h2" fill="none"/></g>'; });
  def("eyewear", "glasses-dark", "Dark glasses", function () { return '<rect x="34" y="46" width="15" height="10" rx="3" fill="#14102B" ' + stroke(1) + '/><rect x="51" y="46" width="15" height="10" rx="3" fill="#14102B" ' + stroke(1) + '/><path d="M49 50h2" ' + stroke(1.6) + '/>'; });

  // ---- headwear
  def("headwear", "hat-fedora", "Fedora", function () { return '<ellipse cx="50" cy="33" rx="31" ry="6.5" fill="#2b2733" ' + stroke(1.3) + '/><path d="M34 33Q33 11 50 11Q67 11 66 33Z" fill="#3a3544" ' + stroke(1.3) + '/><rect x="34" y="26" width="32" height="5" fill="#C4302B"/>'; });
  def("headwear", "hat-cap", "Flat cap", function () { return '<path d="M30 38Q32 17 50 17Q68 17 70 38Z" fill="#2f6fb0" ' + stroke(1.3) + '/><path d="M62 35Q84 35 86 42L62 42Z" fill="#245a91" ' + stroke(1.2) + '/>'; });
  def("headwear", "hat-beanie", "Beanie", function () { return '<path d="M30 40Q29 13 50 13Q71 13 70 40Z" fill="#6b5bd6" ' + stroke(1.3) + '/><rect x="29" y="35" width="42" height="8" rx="3" fill="#574ab8" ' + stroke(1.2) + '/><circle cx="50" cy="10" r="4" fill="#E9E4FF" ' + stroke(1) + '/>'; });

  // ---- neckwear
  def("neckwear", "scarf", "Scarf", function () { return '<path d="M32 76Q50 90 68 76L72 90Q50 100 28 90Z" fill="#C4302B" ' + stroke(1.3) + '/><path d="M60 84l6 14" ' + stroke(2.4) + '/>'; });
  def("neckwear", "tie", "Tie", function () { return '<path d="M42 78l8 7 8-7" fill="#fff" ' + stroke(1.3) + '/><path d="M48 85l2 14 2-14-2-3Z" fill="#2f4c8f" ' + stroke(1.2) + '/>'; });

  // ---- props
  def("prop", "prop-magnifier", "Magnifying glass", function () { return '<circle cx="80" cy="72" r="9" fill="rgba(207,233,255,.4)" stroke="#C9A66B" stroke-width="3"/><path d="M86 79l9 11" stroke="#C9A66B" stroke-width="4" stroke-linecap="round"/>'; });
  def("prop", "prop-briefcase", "Briefcase", function () { return '<rect x="62" y="78" width="26" height="16" rx="3" fill="#6b4a22" ' + stroke(1.2) + '/><rect x="71" y="74" width="8" height="5" rx="2" fill="none" ' + stroke(1.6) + '/>'; });
  def("prop", "prop-balloon", "Balloon", function () { return '<ellipse cx="80" cy="30" rx="9" ry="11" fill="#FF5FA2" ' + stroke(1.1) + '/><path d="M80 41q-3 18-8 40" stroke="#ffffff99" stroke-width="1.5" fill="none"/>'; });
  def("prop", "prop-coffee", "Coffee cup", function () { return '<path d="M66 82h16l-2 14H68Z" fill="#fff" ' + stroke(1.3) + '/><path d="M82 85q6 0 5 5q-1 4-6 3" fill="none" ' + stroke(1.3) + '/><path d="M70 78q2-3 0-6M76 78q2-3 0-6" fill="none" stroke="rgba(255,255,255,.6)" stroke-width="1.4"/>'; });

  // ---- stamps, frames, "File Missing"
  var STAMPS = { WANTED: "#C4302B", IDENTIFIED: "#2E8B57", CAUGHT: "#2f6fb0", "ON THE LOOSE": "#C9541F", CLEARED: "#6b6a80" };
  var FRAMES = { none: null, dossier: "dossier", call: "call" };
  var CLUE_SPOTS = { hairColor: [50, 30, 22, 10], hairStyle: [50, 30, 22, 10], eyeColor: [50, 52, 18, 6], facialHair: [50, 70, 14, 8], complexion: [50, 58, 22, 26], build: [50, 92, 32, 9], height: [50, 92, 32, 9] };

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
  function fileMissing(label) {
    var t = String(label || "").replace(/[<&>"]/g, "");
    return '<rect width="100" height="100" fill="#1d1740"/><path d="M12 30h26l5-6h40a4 4 0 0 1 4 4v52a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="#C9A66B"/><path d="M12 34h76a4 4 0 0 1 4 4v42a4 4 0 0 1-4 4H16a4 4 0 0 1-4-4z" fill="#E3C690"/>' +
      '<circle cx="72" cy="66" r="11" fill="none" stroke="#5B3A1E" stroke-width="3" opacity=".4"/><g transform="rotate(-9 50 58)"><rect x="18" y="48" width="64" height="18" rx="3" fill="none" stroke="#C4302B" stroke-width="2"/><text x="50" y="61" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="9" fill="#C4302B">FILE MISSING</text></g>' +
      (t ? '<text x="18" y="43" font-family="Arial,sans-serif" font-size="6" font-weight="700" fill="#6b4a22">' + t.toUpperCase() + '</text>' : "");
  }

  // ---- recipes: portraits (fixed or from a name) and suspect traits
  function hash(s) { var h = 2166136261; s = String(s || ""); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function pickBy(h, arr, salt) { return arr[(h >>> (salt || 0)) % arr.length]; }
  var BASES = Object.keys(HEADS), HAIRS = ["hair-short", "hair-long", "hair-curly", "hair-bun", "hair-ponytail", "hair-short"];
  var PORTRAITS = {
    // The Chief: serious square-jawed head, short silver hair, round glasses, tie. Not generated, so she always looks the same.
    chief: { base: "head-square", hair: "hair-short", facial: null, eyewear: "glasses-round", headwear: null, neckwear: "tie", props: [], skin: "tan", hairColor: "silver-gray", eyeColor: "gray", shirt: "#3b3470", build: "athletic" }
  };
  function portrait(key) {
    key = String(key || "");
    if (PORTRAITS[key.toLowerCase()]) return { recipe: PORTRAITS[key.toLowerCase()], displayName: key };
    var h = hash(key), hc = Object.keys(HAIR), sk = Object.keys(SKIN), ey = Object.keys(EYE);
    return { displayName: key, recipe: {
      base: pickBy(h, BASES, 0), hair: pickBy(h, HAIRS, 3), facial: h % 5 === 0 ? "mustache" : h % 7 === 0 ? "goatee" : null,
      eyewear: h % 4 === 0 ? "glasses-square" : h % 9 === 0 ? "glasses-round" : null, headwear: h % 11 === 0 ? "hat-beanie" : h % 13 === 0 ? "hat-cap" : null, neckwear: h % 6 === 0 ? "scarf" : null, props: [],
      skin: pickBy(h, sk, 5), hairColor: pickBy(h, hc, 7), eyeColor: pickBy(h, ey, 9), shirt: pickBy(h, ["#3b3470", "#2f6f6a", "#7a3b55", "#3b5a8f"], 11), build: pickBy(h, ["average", "athletic", "lanky"], 13) } };
  }
  function cat(p, k) { return p && p.traits && p.traits[k] ? (p.traits[k].category || p.traits[k]) : ""; }
  function fromTraits(p) {
    var style = String(cat(p, "hairStyle")), fh = String(cat(p, "facialHair")), build = String(cat(p, "build")), h = hash(p.displayName || p.name || JSON.stringify(p.traits));
    return {
      base: /lanky|wiry/.test(build) ? "head-long" : /stocky/.test(build) ? "head-square" : pickBy(h, BASES, 0),
      hair: /curly/.test(style) ? "hair-curly" : /bald/.test(style) ? "hair-bald" : /ponytail|braids/.test(style) ? "hair-ponytail" : /bun/.test(style) ? "hair-bun" : /long/.test(style) ? "hair-long" : "hair-short",
      facial: /beard/.test(fh) ? "beard" : /goatee/.test(fh) ? "goatee" : /mustache|moustache/.test(fh) ? "mustache" : null,
      eyewear: null, headwear: null, neckwear: null, props: [], skin: cat(p, "complexion"), hairColor: cat(p, "hairColor"), eyeColor: cat(p, "eyeColor"), shirt: "#3b3470", build: build
    };
  }

  // ---- part lookup: an outside file wins when it loaded; otherwise the built-in drawing
  function slotOf(id) { for (var i = 0; i < SLOTS.length; i++) if (PARTS[SLOTS[i]] && PARTS[SLOTS[i]][id]) return SLOTS[i]; return EXT[id] ? EXT[id].slot : null; }
  function partSvg(id, ctx) {
    var slot = slotOf(id), built = slot && PARTS[slot] && PARTS[slot][id], ext = EXT[id] && !FAILED[id] ? EXT[id] : null;
    if (ext) return { front: '<image class="sk-ext" data-ext="' + id + '" href="' + String(ext.src).replace(/[<&>"]/g, "") + '" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid meet"/>', back: "", slot: slot || ext.slot };
    if (!built) return null;
    return { front: built.front(ctx), back: built.back ? built.back(ctx) : "", slot: slot };
  }

  // compose(profile, opts) -> { svg, used, skipped, base, recipe, ext }
  //   profile: { portrait?, recipe?, traits?, baseImage?, displayName }   opts: { layers:[part ids | "stamp:WORD"], frame, label, clue, imageFailed }
  function compose(profile, opts) {
    opts = opts || {}; profile = profile || {};
    var used = [], skipped = [], base, recipe = null, ext = [];
    if (profile.portrait) { var pr = portrait(profile.portrait); recipe = pr.recipe; }
    else if (profile.recipe) recipe = profile.recipe;
    else if (profile.traits && Object.keys(profile.traits).length) recipe = fromTraits(profile);
    var body = "", stamps = "";
    if (profile.baseImage && !opts.imageFailed) {
      base = "image"; body = '<image class="sk-img" href="' + String(profile.baseImage).replace(/[<&>"]/g, "") + '" x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice"/>';
    } else if (recipe) {
      base = "sketch"; recipe = Object.assign({ props: [] }, recipe); recipe.props = (recipe.props || []).slice();
      (opts.layers || []).forEach(function (id) {
        id = String(id);
        if (id.indexOf("stamp:") === 0) { var s = stampSvg(id.slice(6)); if (s) { stamps += s; used.push(id); } else skipped.push(id); return; }
        var sl = slotOf(id);
        if (!sl) { skipped.push(id); return; }
        if (SINGLE[sl]) recipe[sl] = id; else if (recipe.props.indexOf(id) < 0) recipe.props.push(id);
        used.push(id);
      });
      var ctx = { skin: SKIN[recipe.skin] || SKIN.tan, hair: HAIR[recipe.hairColor] || HAIR["dark-brown"], eye: EYE[recipe.eyeColor] || EYE.brown, shirt: recipe.shirt || "#3b3470", build: String(recipe.build || "") };
      var back = "", front = "", baseP = partSvg(recipe.base && slotOf(recipe.base) === "base" ? recipe.base : "head-round", ctx);
      if (baseP) { front += '<g data-part="' + recipe.base + '" data-layer="' + recipe.base + '">' + baseP.front + '</g>'; if (/sk-ext/.test(baseP.front)) ext.push(recipe.base); }
      ["hair", "facial", "eyewear", "headwear", "neckwear"].forEach(function (sl) {
        var id = recipe[sl]; if (!id) return; var p = partSvg(id, ctx); if (!p) return;
        if (p.back) back += '<g data-part-back="' + id + '">' + p.back + '</g>';
        front += '<g class="sk-layer" data-layer="' + id + '">' + p.front + '</g>'; if (/sk-ext/.test(p.front)) ext.push(id);
      });
      recipe.props.forEach(function (id) { var p = partSvg(id, ctx); if (p) { front += '<g class="sk-layer" data-layer="' + id + '">' + p.front + '</g>'; if (/sk-ext/.test(p.front)) ext.push(id); } });
      body = '<rect width="100" height="100" fill="#2a2450"/>' + back + front;
    } else { base = "missing"; body = fileMissing(profile.displayName || profile.name); }
    var ring = "";
    if (base !== "missing" && opts.clue && CLUE_SPOTS[opts.clue]) { var c = CLUE_SPOTS[opts.clue]; ring = '<ellipse class="sk-clue" cx="' + c[0] + '" cy="' + c[1] + '" rx="' + c[2] + '" ry="' + c[3] + '" fill="none" stroke="#FFD76B" stroke-width="2.4"/>'; used.push("clue:" + opts.clue); }
    if (base === "missing") stamps = "";
    var fr = base !== "missing" && FRAMES[opts.frame || "none"] ? frameSvg(opts.frame, opts.label) : "";
    return { svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" role="img" aria-label="' + (base === "missing" ? "File missing: no sketch on file" : "Suspect sketch") + '">' + body + ring + stamps + fr + "</svg>",
      used: used, skipped: skipped, base: base, recipe: recipe, ext: ext };
  }

  // ---- registry: for artists, a future picker, or the GM Suite
  function registerPart(p) {
    if (!p || !p.id || !p.src || SLOTS.indexOf(p.slot) < 0) return false;
    EXT[p.id] = { slot: p.slot, src: p.src, label: p.label || p.id }; delete FAILED[p.id]; return true;
  }
  function parts() {
    var out = [];
    SLOTS.forEach(function (sl) {
      var ids = {}; Object.keys(PARTS[sl] || {}).forEach(function (id) { ids[id] = 1; }); Object.keys(EXT).forEach(function (id) { if (EXT[id].slot === sl) ids[id] = 1; });
      Object.keys(ids).forEach(function (id) { out.push({ slot: sl, id: id, label: (EXT[id] && EXT[id].label) || (PARTS[sl] && PARTS[sl][id] && PARTS[sl][id].label) || id, builtin: !!(PARTS[sl] && PARTS[sl][id]), external: !!EXT[id] && !FAILED[id] }); });
    });
    return out;
  }
  function layerIds() { return parts().filter(function (p) { return p.slot !== "base"; }).map(function (p) { return p.id; }); }
  // manifest: { version:1, parts:[{ id, slot, src, label }] }, src relative to the manifest file
  function addManifest(m, baseUrl) {
    var n = 0; (m && Array.isArray(m.parts) ? m.parts : []).forEach(function (p) { if (p && typeof p.src === "string" && !/^[a-z]+:|^\/\//i.test(p.src) && p.src.indexOf("..") < 0) { if (registerPart({ id: p.id, slot: p.slot, src: (baseUrl || "") + p.src, label: p.label })) n++; } });
    return n;
  }

  var api = { SLOTS: SLOTS, STAMPS: STAMPS, CLUE_SPOTS: CLUE_SPOTS, PORTRAITS: PORTRAITS, compose: compose, portrait: portrait, fromTraits: fromTraits, parts: parts, layerIds: layerIds,
    registerPart: registerPart, addManifest: addManifest, markFailed: function (id) { FAILED[id] = true; }, _reset: function () { EXT = {}; FAILED = {}; } };
  Object.defineProperty(api, "LAYERS", { get: function () { var o = {}; layerIds().forEach(function (id) { o[id] = slotOf(id); }); return o; } });

  if (typeof document !== "undefined") {
    var live = [];
    // node(profile, { size, layers, frame, label, clue, breathe, pan, speaking }) -> <span class="mug sk"> with state setters.
    api.node = function (profile, opts) {
      opts = opts || {};
      var box = document.createElement("span"); box.className = "mug sk"; var size = opts.size || 64; box.style.width = box.style.height = size + "px";
      function draw(extra) {
        var r = compose(profile, Object.assign({}, opts, extra || {}, { layers: (box._layers || opts.layers || []), clue: box._clue != null ? box._clue : opts.clue }));
        box.innerHTML = r.svg; box.setAttribute("data-base", r.base); box._last = r;
        var im = box.querySelector(".sk-img");
        if (im) { var t = new Image(); t.onerror = function () { draw({ imageFailed: true }); }; t.src = im.getAttribute("href"); }   // AI picture missing: drop to the drawn sketch
        r.ext.forEach(function (id) {                                                                                           // artist file missing: drop to the built-in part
          var node = box.querySelector('[data-ext="' + id + '"]'); if (!node) return;
          var t2 = new Image(); t2.onerror = function () { FAILED[id] = true; draw(); }; t2.src = node.getAttribute("href");
        });
      }
      box.className += (opts.breathe !== false ? " sk-breathe" : "") + (opts.pan ? " sk-pan" : "") + (opts.speaking ? " sk-speaking" : "");
      box.setLayers = function (l) { box._layers = l; draw(); };
      box.addLayer = function (id) { box._layers = (box._layers || opts.layers || []).concat(id); draw(); };
      box.stamp = function (word) { box.addLayer("stamp:" + word); };      // snap-in animation plays because the stamp node is new
      box.setSpeaking = function (on) { box.classList.toggle("sk-speaking", !!on); };
      box.highlight = function (traitKey) { box._clue = traitKey || null; draw(); };
      box.redraw = function () { draw(); };
      draw(); live.push(box);
      return box;
    };
    // Load outside artwork once, silently. Offline or no manifest = nothing changes. Boxes already on screen redraw.
    api.loadManifest = function (url) {
      url = url || "assets/sketch-parts/manifest.json";
      if (typeof fetch !== "function") return Promise.resolve(0);
      return fetch(url).then(function (r) { return r.ok ? r.json() : null; }).then(function (m) {
        var n = m ? addManifest(m, url.replace(/[^\/]*$/, "")) : 0;
        if (n) { live = live.filter(function (b) { return b.isConnected; }); live.forEach(function (b) { b.redraw(); }); }
        return n;
      }).catch(function () { return 0; });
    };
    api.loadManifest();
  }
  global.SketchOverlay = api;
})(typeof window !== "undefined" ? window : globalThis);
