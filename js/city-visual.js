/* Midnight Agency - City visuals for the active city panel (Wave 4).
 * Two tiers, ONE art source (CityHero's drawn SVG - no photo files, nothing extra to cache):
 *   hub   - famous / hub / capital cities: the city's own landmark skyline as a hero card.
 *   biome - every other city of the 742: a regional "biome dossier" card (climate band + scene, no monument).
 * A bundled photo in assets/heroes/ (LocalNews manifest) still wins when one exists.
 * Recon motion (slow pan/zoom + scanlines) is CSS only; it is off under prefers-reduced-motion or the Settings toggle. */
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
    var frame = d.createElement("div"); frame.className = "cv-art"; if (global.ImageAssets) global.ImageAssets.mountCity(frame, place, { isDay: !(opts && opts.isDay === false) }); else frame.innerHTML = art(place, opts);
    var scan = d.createElement("div"); scan.className = "cv-scan"; scan.setAttribute("aria-hidden", "true");
    var tag = d.createElement("div"); tag.className = "cv-tag";
    tag.innerHTML = t === "hub" ? '<b>HUB</b> ' + esc(place.city) + " · " + esc(place.country) : '<b>BIOME DOSSIER</b> ' + esc(biomeLabel(place));
    var sec = d.createElement("div"); sec.className = "cv-sector"; sec.textContent = "SECTOR " + sector(place);
    frame.appendChild(scan); box.appendChild(frame); box.appendChild(tag); box.appendChild(sec);
    applyMotion();
    if (opts.photo) { box.setAttribute("data-photo", "1"); }
    return box;
  }
  global.CityVisual = { tier: tier, biomeLabel: biomeLabel, sector: sector, hero: hero, motionOn: motionOn, setMotion: setMotion, applyMotion: applyMotion };
})(typeof window !== "undefined" ? window : globalThis);
