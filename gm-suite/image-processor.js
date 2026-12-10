/* Section image processor (Wave 19 slice C). Turns any picture the GM attaches into a crisp, small asset sized for the game screens
 * (1024x600 Fire tablet, 1280x800 desktop) and checks it against the offline bundle budget.
 *   plan()/fits()/budget() are pure (Node-testable). process() needs a browser (canvas) and never throws: it resolves { ok, reason } on bad input.
 * Output is WebP where the browser can encode it, optimised PNG otherwise, always with a byte cap per kind. */
(function (global) {
  "use strict";
  // w x h is the exact output size; maxBytes the cap; dir where the server files it. Popups show art at <=520px wide, so 800px is already 1.5x sharp.
  var KINDS = {
    plothook: { w: 800, h: 400, maxBytes: 110 * 1024, dir: "assets/plothooks", label: "Plot / stolen-goods art" },
    location: { w: 1024, h: 600, maxBytes: 200 * 1024, dir: "assets/plothooks", label: "Location / landmark scene" },
    emblem:   { w: 256,  h: 256, maxBytes: 36 * 1024,  dir: "assets/plothooks", label: "Syndicate emblem / calling card" },
    portrait: { w: 512,  h: 512, maxBytes: 70 * 1024,  dir: "assets/portraits", label: "Character portrait" }
  };
  var MAX_INPUT_BYTES = 12 * 1024 * 1024, BUDGET_CAP = 25 * 1024 * 1024, BUDGET_SAFE = 24 * 1024 * 1024, MIN_Q = 0.42;

  // cover-crop the source to the target aspect, centred on (fx, fy) in 0..1 (so the GM can keep a face or object in frame)
  function plan(sw, sh, kind, focus) {
    var k = KINDS[kind]; if (!k || !(sw > 0) || !(sh > 0)) return null;
    focus = focus || {}; var fx = clamp(focus.x == null ? 0.5 : focus.x, 0, 1), fy = clamp(focus.y == null ? 0.5 : focus.y, 0, 1);
    var ta = k.w / k.h, sa = sw / sh, cw, ch;
    if (sa > ta) { ch = sh; cw = sh * ta; } else { cw = sw; ch = sw / ta; }
    var sx = clamp(fx * sw - cw / 2, 0, sw - cw), sy = clamp(fy * sh - ch / 2, 0, sh - ch);
    // never upscale past 1:1 more than the crop allows: scale is reported so the GM sees a low-resolution warning
    return { sx: Math.round(sx), sy: Math.round(sy), sw: Math.round(cw), sh: Math.round(ch), dw: k.w, dh: k.h, scale: k.w / cw, low: cw < k.w * 0.6 };
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function fits(bytes, kind) { var k = KINDS[kind]; return !!k && bytes <= k.maxBytes; }
  // offline bundle budget: current manifest bytes + what is being added (minus a file it replaces) must stay well under 25 MB
  function budget(currentBytes, addBytes, replacesBytes) {
    var total = (Number(currentBytes) || 0) + (Number(addBytes) || 0) - (Number(replacesBytes) || 0);
    return { total: total, ok: total <= BUDGET_SAFE, hardOk: total <= BUDGET_CAP, left: BUDGET_SAFE - total, mb: Math.round(total / 1048576 * 10) / 10 };
  }
  function dataUrlBytes(u) { var i = String(u || "").indexOf(","); if (i < 0) return 0; var b = u.slice(i + 1); return Math.floor(b.length * 3 / 4) - (b.slice(-2) === "==" ? 2 : b.slice(-1) === "=" ? 1 : 0); }
  function idFrom(name) { return String(name || "art").toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "art"; }

  function load(file) {
    return new Promise(function (res, rej) {
      if (global.createImageBitmap) return global.createImageBitmap(file).then(res, rej);
      var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("decode")); }; im.src = u;
    });
  }
  function encode(canvas, type, q) { return new Promise(function (res) { canvas.toBlob(function (b) { res(b); }, type, q); }); }
  // process(file, kind, { focus, quality }) -> { ok, blob, url, type, width, height, bytes, quality, warnings[], id } | { ok:false, reason }
  function process(file, kind, opts) {
    opts = opts || {}; var k = KINDS[kind];
    if (!k) return Promise.resolve({ ok: false, reason: "Unknown picture type." });
    if (!file || !/^image\/(png|jpe?g|webp|gif|bmp|svg\+xml)$/i.test(file.type || "")) return Promise.resolve({ ok: false, reason: "That is not a picture the GM Suite can read (use PNG, JPG, WebP or GIF)." });
    if (file.size > MAX_INPUT_BYTES) return Promise.resolve({ ok: false, reason: "That picture is over 12 MB. Shrink it a little first." });
    return load(file).then(function (img) {
      var sw = img.width || img.naturalWidth, sh = img.height || img.naturalHeight, p = plan(sw, sh, kind, opts.focus), warnings = [];
      if (!p) return { ok: false, reason: "The picture has no size." };
      if (p.low) warnings.push("Low resolution: " + sw + "x" + sh + " will look soft at " + k.w + "x" + k.h + ".");
      var c = document.createElement("canvas"); c.width = k.w; c.height = k.h; var g = c.getContext("2d"); g.imageSmoothingQuality = "high";
      g.fillStyle = "#12192A"; g.fillRect(0, 0, k.w, k.h); g.drawImage(img, p.sx, p.sy, p.sw, p.sh, 0, 0, k.w, k.h);
      var q = opts.quality || 0.86, scale = 1;
      function attempt() {
        return encode(c, "image/webp", q).then(function (b) {
          var type = b && b.type === "image/webp" ? "image/webp" : null;
          if (!type) return encode(c, "image/png").then(function (pb) { return { blob: pb, type: "image/png" }; });
          return { blob: b, type: type };
        }).then(function (r) {
          if (!r.blob) return { ok: false, reason: "This browser could not process that picture." };
          if (r.blob.size <= k.maxBytes || (r.type === "image/webp" && q <= MIN_Q && scale <= 0.5)) return finish(r);
          if (r.type === "image/webp" && q > MIN_Q) { q = Math.max(MIN_Q, q - 0.1); return attempt(); }
          // still too big (flat PNG fallback, or a very busy picture): shrink the canvas a step and retry
          if (scale > 0.5) { scale *= 0.85; var s = document.createElement("canvas"); s.width = Math.round(k.w * scale); s.height = Math.round(k.h * scale); s.getContext("2d").drawImage(c, 0, 0, s.width, s.height); c = s; q = 0.8; warnings.push("Reduced to " + s.width + "x" + s.height + " to stay small."); return attempt(); }
          return finish(r);
        });
      }
      function finish(r) {
        var over = r.blob.size > k.maxBytes; if (over) warnings.push("Still " + Math.round(r.blob.size / 1024) + " KB (limit " + Math.round(k.maxBytes / 1024) + " KB). Try a simpler picture.");
        if (r.type === "image/png") warnings.push("This browser saved PNG instead of WebP.");
        var ext = r.type === "image/webp" ? "webp" : "png";
        return { ok: !over, reason: over ? "Too big even after shrinking." : "", blob: r.blob, type: r.type, ext: ext, width: c.width, height: c.height, bytes: r.blob.size, quality: Math.round(q * 100) / 100, warnings: warnings, id: idFrom(opts.name || file.name), kind: kind, path: k.dir + "/" + idFrom(opts.name || file.name) + "." + ext };
      }
      return attempt();
    }).then(function (r) {
      if (r && r.blob && !r.url) { return new Promise(function (res) { var fr = new FileReader(); fr.onload = function () { r.url = fr.result; res(r); }; fr.onerror = function () { res(r); }; fr.readAsDataURL(r.blob); }); }
      return r;
    }, function () { return { ok: false, reason: "That picture could not be opened. It may be damaged." }; });
  }
  global.ImageProcessor = { KINDS: KINDS, BUDGET_CAP: BUDGET_CAP, BUDGET_SAFE: BUDGET_SAFE, plan: plan, fits: fits, budget: budget, dataUrlBytes: dataUrlBytes, idFrom: idFrom, process: process };
})(typeof window !== "undefined" ? window : globalThis);
