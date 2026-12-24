/* Midnight Agency - real image assets with graceful fallback (Wave 9).
 *   assets/treasures/<treasureId>.jpg|webp|png   e.g. assets/treasures/mona-lisa.jpg
 *   assets/cities/<placeId>.jpg|webp|png          e.g. assets/cities/c-fr-paris.jpg
 * Drop a photo in, run `node scripts/build-sw-manifest.mjs` (it refreshes each folder's index.json and the offline cache) and it shows up: no code changes.
 * Until a file exists the card shows a clean placeholder (name, flag, "photo coming soon"), never a broken image and never a blocked screen.
 * ImageAssets.mount(box, { dir, id, alt, fallback() -> html }) -> box (placeholder first, photo swaps in when it loads). */
(function (global) {
  "use strict";
  var EXT = ["webp", "jpg", "jpeg", "png"], indexes = {};
  function esc(t) { return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function loadIndex(dir) {
    if (indexes[dir]) return indexes[dir];
    indexes[dir] = (global.fetch ? global.fetch(dir + "/index.json").then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }) : Promise.resolve(null))
      .then(function (j) { return j && Array.isArray(j.files) ? j.files.map(function (f) { return String(f).toLowerCase(); }) : null; });
    return indexes[dir];
  }
  // The file to request for an id, or null when we know there is none. With no index.json at all we probe the common extensions.
  function candidates(dir, id, files) {
    var base = String(id).toLowerCase();
    if (!files) return EXT.map(function (e) { return dir + "/" + base + "." + e; });
    return EXT.map(function (e) { return base + "." + e; }).filter(function (f) { return files.indexOf(f) !== -1; }).map(function (f) { return dir + "/" + f; });
  }
  function tryLoad(list, done) {
    if (!list.length) return done(null);
    var img = new global.Image(); img.alt = ""; img.decoding = "async";
    img.onload = function () { done(img); }; img.onerror = function () { tryLoad(list.slice(1), done); }; img.src = list[0];
  }
  function mount(box, o) {
    o = o || {}; if (!box) return box;
    box.classList.add("img-slot"); box.setAttribute("data-photo", "pending");
    box.innerHTML = o.fallback ? o.fallback() : placeholder(o.alt);
    if (!o.dir || !o.id || !global.document) { box.setAttribute("data-photo", "none"); return box; }
    loadIndex(o.dir).then(function (files) {
      tryLoad(candidates(o.dir, o.id, files), function (img) {
        if (!img) { box.setAttribute("data-photo", "none"); return; }
        img.className = "photo"; img.alt = o.alt || ""; box.innerHTML = ""; box.appendChild(img); box.setAttribute("data-photo", "real");
      });
    });
    return box;
  }
  // Clean, consistent placeholder: a monogram badge (initials), the name and a note. No emoji, no flags, no drawn art.
  function mono(name) { var w = String(name || "?").replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean); return ((w[0] || "?").charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : "")).toUpperCase(); }
  function placeholder(name, icon, note) {
    return '<div class="ph" role="img" aria-label="' + esc(name) + '"><span class="ph-mono" aria-hidden="true">' + esc(mono(name)) + '</span><span class="ph-name">' + esc(name) + '</span><span class="ph-note">' + esc(note || "Photo coming soon") + '</span></div>';
  }
  // City placeholder: day/night tint where it is now, a monogram, the city and country names.
  function cityPlaceholder(place, opts) {
    place = place || {}; var day = !(opts && opts.isDay === false);
    return '<div class="ph ph-city ' + (day ? "day" : "night") + '" role="img" aria-label="' + esc(place.city || "City") + '"><span class="ph-mono" aria-hidden="true">' + esc(mono(place.city || "Somewhere")) + '</span><span class="ph-name">' + esc(place.city || "Somewhere") + '</span><span class="ph-note">' + esc(place.country || "") + '</span></div>';
  }
  function treasurePlaceholder(t) { return placeholder(t && t.name || "Mystery treasure", null, t && t.venue ? "From " + t.venue : "Photo coming soon"); }
  // The first cities were given short ids ("tokyo"); their pictures are filed under the longer form (c-jp-tokyo).
  function cityFile(p) {
    if (!p || !p.id) return null;
    if (/^c-/.test(p.id) || !p.iso2) return p.id;
    if (p.id === "new-york") return "c-us-new-york-city";
    return "c-" + String(p.iso2).toLowerCase() + "-" + String(p.city || p.id).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }
  global.ImageAssets = {
    mount: mount, placeholder: placeholder, cityPlaceholder: cityPlaceholder, treasurePlaceholder: treasurePlaceholder, candidates: candidates, esc: esc,
    mountCity: function (box, place, opts) { return mount(box, { dir: "assets/cities", id: cityFile(place), alt: (place && place.city) || "", fallback: function () { return cityPlaceholder(place, opts); } }); },
    mountTreasure: function (box, t) { return mount(box, { dir: "assets/treasures", id: t && t.id, alt: (t && t.name) || "", fallback: function () { return treasurePlaceholder(t); } }); }
  };
})(typeof window !== "undefined" ? window : globalThis);
