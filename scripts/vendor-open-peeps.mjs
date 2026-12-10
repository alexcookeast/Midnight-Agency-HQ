// One-off vendoring: node scripts/vendor-open-peeps.mjs <path to a clone of github.com/opeepsfun/open-peeps>
// Extracts ONLY the SVG parts the game uses into assets/portraits/open-peeps/parts.js (no runtime network, no React).
// Open Peeps artwork: Pablo Stanley, CC0 1.0. Package code (@opeepsfun/open-peeps): MIT.
import fs from "node:fs"; import path from "node:path";
const src = process.argv[2] || "/tmp/op/open-peeps", lib = path.join(src, "lib");
const PICK = {
  body: { dir: "body/effigy", ids: ["ShirtCoat", "PoloSweater", "BlazerBlackTee", "Hoodie", "ButtonPocketShirt", "Jacket", "StripedTee", "Turtleneck"] },
  head: { dir: "head", ids: ["ShortOne", "Wavy", "Afro", "Twists", "Bun", "MediumBangsOne", "ShortFive", "Bald"] },
  face: { dir: "face", ids: ["Driven", "Suspicious", "Awe", "Serious", "Contempt"] },
  beard: { dir: "beard", ids: ["Chin", "MustacheYosemite", "MustacheBull", "Goatee", "Full", "MustacheThin"] }
};
const HEAD_OFF = { Bald: [50, 20], Bun: [-20, -30], MediumBangsOne: [40, 10], ShortFive: [40, -10], ShortOne: [40, -10], Wavy: [40, 0], Twists: [40, 0] };
const BEARD_T = {};
const attrs = s => { const o = {}; s.replace(/([a-zA-Z]+)=(?:\{([^}]*)\}|'([^']*)'|"([^"]*)")/g, (m, k, a, b, c) => { o[k] = a !== undefined ? "$" + a.trim() : (b !== undefined ? b : c); return m; }); return o; };
const out = { license: "Open Peeps by Pablo Stanley, CC0 1.0. Extracted from @opeepsfun/open-peeps (MIT).", body: {}, head: {}, face: {}, beard: {} };
for (const [slot, { dir, ids }] of Object.entries(PICK)) for (const id of ids) {
  const t = fs.readFileSync(path.join(lib, dir, id + ".tsx"), "utf8");
  const vb = (t.match(/viewBox: "([^"]+)"/) || [])[1], defs = {}; (t.match(/\(\{([^}]*)\}\) =>/) || [, ""])[1].split(",").forEach(p => { const m = p.match(/(\w+)\s*=\s*"([^"]+)"/); if (m) defs[m[1]] = m[2]; });
  const els = []; t.replace(/<(path|rect|circle|ellipse)\b([\s\S]*?)\/>/g, (m, tag, a) => { const o = attrs(a); if (o.fill && o.fill.startsWith("$")) o.fill = o.fill; els.push({ tag, ...o }); return m; });
  const roles = [...new Set(els.map(e => e.fill).filter(f => f && f.startsWith("$")).map(f => f.slice(1)))];
  out[slot][id] = { vb, roles, defs, els: els.map(e => { const { tag, fill, ...r } = e; return [tag, fill || "none", r]; }), off: slot === "head" ? HEAD_OFF[id] || [0, 0] : undefined };
}
const dest = path.resolve("assets/portraits/open-peeps");
fs.writeFileSync(path.join(dest, "parts.js"), "/* " + out.license + " */\nwindow.OpenPeepsParts=" + JSON.stringify(out) + ";\n");
fs.writeFileSync(path.join(dest, "LICENSE.txt"), "Open Peeps artwork: Pablo Stanley (https://openpeeps.com), released under CC0 1.0 Universal (public domain).\nSVG data extracted from @opeepsfun/open-peeps (https://github.com/opeepsfun/open-peeps), MIT License, (c) Emre Cakir.\nOnly the parts used by the game are bundled; nothing is fetched at runtime.\n");
console.log("parts.js", fs.statSync(path.join(dest, "parts.js")).size, "bytes");
