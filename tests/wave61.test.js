// Wave 61: recorded ambience when zoomed in. It has its own audio elements and never touches speech or music.
const assert = require("assert"), fs = require("fs"), vm = require("vm");
global.window = global;
vm.runInThisContext(fs.readFileSync("js/soundscape.js", "utf8"), { filename: "soundscape.js" });
let n = 0; const ok = (c, m) => { assert(c, m); n += 1; };
const S = Soundscape, kind = (la, t, coast, climate) => S.kindFor({ la, lo: 0, t }, { coast, climate });
ok(kind(64, 1, "coastal") === "tundra", "far north is tundra");
ok(kind(35, 1, "coastal") === "harbour" && kind(35, 3, "coastal") === "ocean" && kind(51, 1, "riverport") === "harbour", "ports and coasts");
ok(kind(48, 1, "inland") === "city" && kind(45, 3, "inland") === "forest" && kind(-3, 3, "inland") === "jungle" && kind(25, 3, "inland", "Desert") === "city", "inland");
ok(S.nearest([{ id: "a", la: 0, lo: 179 }], 0, -179.5, 2).id === "a" && S.nearest([{ id: "a", la: 0, lo: 0 }], 30, 30, 2) === null, "nearest city, across the date line, or none");
for (const k of S.KINDS) ok(fs.statSync("assets/audio/ambient/" + k + ".ogg").size > 50000, k + " recording is there");
const src = fs.readFileSync("js/soundscape.js", "utf8");
ok(!/speechSynthesis\.|setMusic|\.cancel\(|createOscillator/.test(src), "never stops speech or music");
console.log("wave61 OK - " + n + " checks");
