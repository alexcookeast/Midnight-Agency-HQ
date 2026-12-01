/* Midnight Agency - City visuals for the active city panel (Wave 4).
 * Two tiers, ONE art source (CityHero's drawn SVG - no photo files, nothing extra to cache):
 *   hub   - famous / hub / capital cities: the city's own landmark skyline as a hero card.
 *   biome - every other city of the 742: a regional "biome dossier" card (climate band + scene, no monument).
 * postcard() re-frames the same art as an "Intercepted Postcard" hint card (postmark, sector, stamp, clue text).
 * A bundled photo in assets/heroes/ (LocalNews manifest) still wins when one exists.
 * Recon motion (slow pan/zoom + scanlines) is CSS only; it is off under prefers-reduced-motion or the toggle. */
(function (global) {
  "use strict";
  var MOTION_KEY = "ma_recon_motion";
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function tier(place) {
    if (!place) return "biome";
    if (global.CityHero && global.CityHero.isFamous(place)) return "hub";
    if (place.isHub || place.capital || place.tier === 1) return "hub";
    return "biome";
  }
  function biomeLabel(place) {
    var band = global.CityHero ? global.CityHero.bandName(place.lat, place.iso2) : "Temperate";
    var scene = { harbor: "harbour coast", station: "rail corridor", plaza: "old town", market: "market district", trail: "highland trail", terminal: "air hub" }[place.sceneType] || "city region";
    if (place.isl) scene = "island coast";
    return band + " " + scene;
  }
  // Grid sector like "N45 W064" from lat/lon (whole degrees) - looks spooky, maps to real coordinates.
  function sector(place) {
    var la = Number(place.lat), lo = Number(place.lon); if (!isFinite(la) || !isFinite(lo)) return "SECTOR ---";
    return (la >= 0 ? "N" : "S") + Math.abs(Math.round(la)) + " " + (lo >= 0 ? "E" : "W") + Math.abs(Math.round(lo));
  }
  function motionOn() {
    try { if (global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches) return false; } catch (e) {}
    try { return global.localStorage.getItem(MOTION_KEY) !== "off"; } catch (e) { return true; }
  }
  function applyMotion() { var d = global.document && global.document.documentElement; if (d) d.classList.toggle("cv-still", !motionOn()); }
  function setMotion(on) { try { global.localStorage.setItem(MOTION_KEY, on ? "on" : "off"); } catch (e) {} applyMotion(); return motionOn(); }
  function art(place, opts) {
    var t = tier(place), isDay = !(opts && opts.isDay === false);
    return global.CityHero ? global.CityHero.svg(place, { isDay: isDay, w: (opts && opts.w) || 420, h: (opts && opts.h) || 170, landmark: t === "hub", label: false }) : "";
  }
  // The hero card for the city panel. opts: { isDay, photo (node from LocalNews, optional) }
  function hero(place, opts) {
    opts = opts || {}; var t = tier(place), d = global.document;
    var box = d.createElement("div"); box.className = "cv-hero cv-" + t; box.setAttribute("data-tier", t);
    var frame = d.createElement("div"); frame.className = "cv-art"; frame.innerHTML = art(place, opts);
    var scan = d.createElement("div"); scan.className = "cv-scan"; scan.setAttribute("aria-hidden", "true");
    var tag = d.createElement("div"); tag.className = "cv-tag";
    tag.innerHTML = t === "hub" ? '<b>HUB</b> ' + esc(place.city) + " · " + esc(place.country) : '<b>BIOME DOSSIER</b> ' + esc(biomeLabel(place));
    var sec = d.createElement("div"); sec.className = "cv-sector"; sec.textContent = "SECTOR " + sector(place);
    var tg = d.createElement("button"); tg.type = "button"; tg.className = "cv-motion"; tg.setAttribute("aria-label", "Toggle recon motion");
    function paint() { tg.setAttribute("aria-pressed", motionOn() ? "true" : "false"); tg.textContent = motionOn() ? "Motion on" : "Motion off"; }
    tg.addEventListener("click", function () { setMotion(!motionOn()); paint(); }); paint();
    frame.appendChild(scan); box.appendChild(frame); box.appendChild(tag); box.appendChild(sec); box.appendChild(tg);
    applyMotion();
    if (opts.photo) { box.setAttribute("data-photo", "1"); }
    return box;
  }
  // "Intercepted Postcard": the same art in a postcard frame with a postmark and the clue as the handwritten message.
  function postcard(place, clueText, opts) {
    opts = opts || {}; var d = global.document, t = tier(place);
    var pc = d.createElement("figure"); pc.className = "cv-postcard"; pc.setAttribute("data-tier", t);
    var pic = d.createElement("div"); pic.className = "cv-pc-pic"; pic.innerHTML = art(place, { w: 300, h: 190, isDay: opts.isDay });
    var back = d.createElement("figcaption"); back.className = "cv-pc-back";
    var mark = d.createElement("div"); mark.className = "cv-postmark"; mark.setAttribute("aria-hidden", "true");
    mark.innerHTML = "<span>INTERCEPTED</span><b>" + esc((place.iso2 || "").toUpperCase()) + "</b><span>" + esc(sector(place)) + "</span>";
    var msg = d.createElement("div"); msg.className = "cv-pc-msg"; msg.textContent = clueText;
    var addr = d.createElement("div"); addr.className = "cv-pc-addr"; addr.textContent = "Wish you were here - " + (place.city || "somewhere");
    back.appendChild(mark); back.appendChild(msg); back.appendChild(addr);
    pc.appendChild(pic); pc.appendChild(back);
    var tag = d.createElement("div"); tag.className = "cv-pc-label"; tag.textContent = "Intercepted postcard";
    pc.insertBefore(tag, pic);
    return pc;
  }
  global.CityVisual = { tier: tier, biomeLabel: biomeLabel, sector: sector, hero: hero, postcard: postcard, motionOn: motionOn, setMotion: setMotion, applyMotion: applyMotion };
})(typeof window !== "undefined" ? window : globalThis);
