// Wave 20 unit checks: Map FX tier selection, zoom gates, reduced motion, sea lanes stay offshore, landmark picks.
// node tests/wave20.test.js
const fs = require("fs"); const path = require("path"); const assert = require("assert");
const root = path.resolve(__dirname, "..");
global.window = undefined;
eval(fs.readFileSync(path.join(root, "js/map-fx.js"), "utf8"));
const F = globalThis.MapFx;
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

// tier selection
ok(F.tierFor(1024, 600) === "tablet", "Fire tablet 1024x600 is tablet");
ok(F.tierFor(1280, 800) === "desk", "1280x800 is desk");
ok(F.tierFor(1920, 1080) === "desk", "1080p is desk");
ok(F.tierFor(1280, 600) === "tablet", "short wide screen stays tablet");
ok(F.tierFor(800, 1280) === "tablet", "portrait stays tablet");
ok(F.tierFor(1024, 600, "desk") === "desk", "override desk wins on a tablet");
ok(F.tierFor(1920, 1080, "tablet") === "tablet", "override tablet wins on a desktop");
ok(F.tierFor(1920, 1080, "off") === "off", "override off");
ok(F.tierFor(1920, 1080, "auto") === "desk" && F.tierFor(1920, 1080, "junk") === "desk", "auto / unknown override falls back to size");

// what each tier shows
const tab = F.settingsFor("tablet", false), desk = F.settingsFor("desk", false), deskStill = F.settingsFor("desk", true), off = F.settingsFor("off", false);
ok(!tab.crt && !tab.scanlines && !tab.scanBar, "tablet: no CRT, scanlines or scan bar");
ok(tab.clouds <= 8 && !tab.cloudsMove, "tablet: a few parked clouds");
ok(!tab.boats && tab.cityArt === "active", "tablet: no boats, landmarks only on the tapped city + case route");
ok(desk.crt && desk.scanlines && desk.scanBar && desk.cloudsMove && desk.boats && desk.cityArt === "zoom", "desk: full tactical look");
ok(deskStill.crt && !deskStill.scanBar && !deskStill.cloudsMove && !deskStill.boats, "desk + reduced motion: nothing moves");
ok(!F.settingsFor("tablet", true).cloudsMove && !F.settingsFor("tablet", true).boats, "tablet + reduced motion: still");
ok(!off.crt && off.clouds === 0 && !off.boats && off.cityArt === "none", "off: nothing");

// zoom gates
ok(!F.boatsVisible(720) && !F.boatsVisible(420) && !F.boatsVisible(260), "no boats at world or continent zoom");
ok(F.boatsVisible(130) && F.boatsVisible(40), "boats at regional zoom and closer");
ok(!F.cityArtVisible(720) && F.cityArtVisible(260) && F.cityArtVisible(60), "landmarks from continent zoom in");
ok(F.cityArtIds("zoom", 720, "a", ["a", "b"]).length === 0, "no landmarks at world zoom");
ok(JSON.stringify(F.cityArtIds("zoom", 120, "c", ["a", "b"])) === '["c","a","b"]', "desk: selected first, then pins (close zoom)");
ok(JSON.stringify(F.cityArtIds("zoom", 200, "c", ["a", "b"], 24, ["r"])) === '["c","r"]', "Wave 22: at continent zoom only the tapped city and the route show skylines, other pins wait for a close zoom");
ok(JSON.stringify(F.cityArtIds("active", 200, "c", ["a", "b"])) === '["c"]', "tablet: tapped city, no plain pins");
ok(JSON.stringify(F.cityArtIds("zoom", 170, "c", ["a", "b", "f"], 24, ["r"], ["f", "x"])) === '["c","r","f"]', "Wave 37: a flagship city (pinned) shows its hero from a wider zoom than other pins, after the tapped city and the route");
ok(JSON.stringify(F.cityArtIds("zoom", 230, "c", ["a", "f"], 24, [], ["f"])) === '["c"]', "Wave 37: the home view (about 230) stays clean");
ok(JSON.stringify(F.cityArtIds("zoom", 120, "c", ["a", "b", "f"], 24, [], ["f"])) === '["c","f","a","b"]', "Wave 37: flagship first among the pins when zoomed in close");
ok(F.cityArtIds("zoom", 720, "c", ["f"], 24, [], ["f"]).length === 0, "Wave 37: still nothing at world zoom");
ok(JSON.stringify(F.cityArtIds("active", 170, "c", ["f"], 24, [], ["f"])) === '["c"]', "Wave 37: the tablet keeps only the tapped city and the route");
ok(F.cityArtIds("active", 200, null, ["a"]).length === 0, "tablet: nothing with no tap and no case");
ok(JSON.stringify(F.cityArtIds("active", 200, "c", ["a", "b"], 4, ["r1", "c", "r2"])) === '["c","r1","r2"]', "tablet: tapped city then the case route, no duplicates");
ok(F.cityArtIds("active", 200, null, [], 4, ["r1", "r2", "r3", "r4", "r5", "r6"]).length === 4, "tablet: capped at 4");
ok(JSON.stringify(F.cityArtIds("zoom", 120, "c", ["a", "r1"], 24, ["r1"])) === '["c","r1","a"]', "desk: tapped, route, then pins");
ok(F.cityArtIds("zoom", 120, null, Array.from({ length: 60 }, (_, i) => "p" + i), 24).length === 24, "landmarks capped");
ok(F.cityArtIds("none", 100, "a", ["b"]).length === 0, "none mode");

// sea lanes: every step, plus a ~0.6 degree buffer each way, is open water on the game's own coastline data
const land = JSON.parse(fs.readFileSync(path.join(root, "data/geo/land.json"), "utf8")).countries;
ok(!F.isWater(2.35, 48.85, land) && !F.isWater(-100, 40, land) && !F.isWater(20, 0, land), "isWater: Paris, Kansas, Congo are land");
ok(F.isWater(-40, 30, land) && F.isWater(-150, 0, land) && F.isWater(80, -20, land), "isWater: open oceans are water");
ok(F.LANES.length >= 12, "a dozen-plus sea lanes");
F.LANES.forEach(l => {
  let bad = null;
  for (let t = 0; t <= 1.0001 && !bad; t += 0.004) {
    const p = F.lanePoint(l, t);
    for (const [dx, dy] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) if (!F.isWater(p.lon + dx, p.lat + dy, land)) { bad = (p.lon + dx).toFixed(1) + "," + (p.lat + dy).toFixed(1); break; }
  }
  ok(!bad, "lane " + l.id + " stays offshore" + (bad ? " (hits land at " + bad + ")" : ""));
  ok(l.pts.every(p => p[0] >= -180 && p[0] <= 180) && l.pts.every((p, i) => !i || Math.abs(p[0] - l.pts[i - 1][0]) < 180), "lane " + l.id + " never jumps the date line");
});

// lane geometry + boats
const lp0 = F.lanePoint(F.LANES[0], 0), lp1 = F.lanePoint(F.LANES[0], 1);
ok(lp0.lon === F.LANES[0].pts[0][0] && Math.abs(lp1.lon - F.LANES[0].pts.slice(-1)[0][0]) < 1e-9, "lanePoint ends");
ok(Math.abs(F.lanePoint({ pts: [[0, 0], [10, 0]] }, 0.5).heading) < 1e-9, "heading east = 0");
ok(Math.abs(F.lanePoint({ pts: [[0, 0], [0, 10]] }, 0.5).heading + 90) < 1e-9, "heading north = -90 (screen y down)");
const b1 = F.boatsAt(1000000), b2 = F.boatsAt(1000000), b3 = F.boatsAt(1060000);
ok(b1.length >= F.LANES.length && JSON.stringify(b1) === JSON.stringify(b2), "boats deterministic from the clock");
ok(b1.some((b, i) => b.lon !== b3[i].lon || b.lat !== b3[i].lat), "boats move over a minute");
ok(b1.every(b => F.isWater(b.lon, b.lat, land)), "every boat is on water");

// landmark shapes come from CityHero (no image files)
global.window = globalThis;
eval(fs.readFileSync(path.join(root, "js/city-hero.js"), "utf8"));
const CH = globalThis.CityHero;
ok(typeof CH.landmarkPath === "function" && /^M/.test(CH.landmarkPath("tower")) && CH.landmarkPath("nope") === null, "CityHero.landmarkPath");
ok(CH.LANDMARKS.every(k => /^M/.test(CH.landmarkPath(k))), "every landmark has a path");
ok(/^M/.test(CH.landmarkPath(CH.landmarkFor({ id: "paris", city: "Paris" }))), "Paris gets a silhouette");

// offline bundle
const man = JSON.parse(fs.readFileSync(path.join(root, "sw-manifest.json"), "utf8"));
ok(man.files.some(f => /js\/map-fx\.js$/.test(f)), "map-fx.js is in the offline manifest");
ok(man.bytes < 27 * 1048576, "manifest under 27 MB (practical budget ~25 MB; Wave 38 added the info-panel views) (" + (man.bytes / 1048576).toFixed(1) + " MB)");
ok(/map-fx\.js/.test(fs.readFileSync(path.join(root, "player-dashboard.html"), "utf8")), "player-dashboard loads map-fx.js");

console.log("wave20.test.js: " + n + " checks passed");
