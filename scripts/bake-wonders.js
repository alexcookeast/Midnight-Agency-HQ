#!/usr/bin/env node
// Bake the lab's natural wonders into the live map's art. Run: NODE_PATH=$(npm root -g) node scripts/bake-wonders.js
// Reads scripts/wonders-src.json (facts) + lab/iso-wonders.js (the terrain), writes assets/wonders/<id>.webp (grey tone levels, soft transparent apron,
// recoloured at run time from the theme exactly like the landmark sprites) and data/wonders.json (facts + sprite size + projected motion marks).
const fs = require("fs"), path = require("path"), http = require("http"), cp = require("child_process");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, ".."), PX = 1.6;           // sprite pixels per engine unit
const src = JSON.parse(fs.readFileSync(path.join(__dirname, "wonders-src.json"), "utf8"));
const types = { "text/html": ".html", "text/javascript": ".js" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "text/html" }); r.end(fs.readFileSync(f)); });
(async () => {
  await new Promise(ok => srv.listen(8171, ok));
  const b = await chromium.launch(), pg = await b.newPage();
  await pg.setContent("<!doctype html><meta charset=utf-8><body></body>");
  await pg.goto("http://localhost:8171/lab/iso-wonders-lab.html"); await pg.waitForTimeout(300);
  const out = await pg.evaluate(async ({ ids, PX }) => {
    const Th = window.IsoTheme, W = window.IsoWonders, I = window.IsoCity, R = W.R, res = {};
    Th.set({ top: "#ffffff", lit: "#c0c0c0", side: "#808080", shade: "#404040", ink: "#000000" });   // tone levels: 255 / 192 / 128 / 64 / 0, the same ramp the landmark sprites use
    for (const id of ids) {
      const built = W.build(id), bb = built.bounds, w = (bb.x1 - bb.x0), h = (bb.y1 - bb.y0), cv = document.createElement("canvas");
      cv.width = Math.ceil(w * PX); cv.height = Math.ceil(h * PX); const x = cv.getContext("2d");
      const t = W.draw(x, built, { x: 0, y: 0, w: w * PX, h: h * PX });                 // k === PX, so one unit is PX pixels
      const at = (u, v, z) => { const p = I.project3D(u * R, v * R, z, 0, 0, 0); return [+(p[0] - bb.x0).toFixed(1), +(p[1] - bb.y0).toFixed(1)]; };
      const fx = [];
      built.fx.forEach((f, i) => {
        if (f.t === "plume") { const p = at(f.u, f.v, f.z); fx.push({ t: "plume", x: p[0], y: p[1], thin: f.thin ? 1 : 0 }); }
        else if (f.t === "cloud") { const p = at(f.u, f.v, f.z); fx.push({ t: "cloud", x: p[0], y: p[1], i }); }
        else if (f.t === "fall") { const L = []; for (let k = -2; k <= 2; k++) { const du = k * f.w / 5, a = at(f.u + du, f.v, f.top), c = at(f.u + du, f.v + 0.03, f.foot); L.push([a[0], a[1], c[0], c[1]]); } fx.push({ t: "fall", lines: L, lw: +(f.w * R / 4.2).toFixed(1) }); }
        else if (f.t === "mist") { const p = at(f.u, f.v, f.z); fx.push({ t: "mist", x: p[0], y: p[1], spread: +(0.36 * R * 0.866).toFixed(1) }); }
        else if (f.t === "spout") { const p = at(f.u, f.v, f.z); fx.push({ t: "spout", x: p[0], y: p[1], ph: f.ph || 0 }); }
        else if (f.t === "ripple" || f.t === "pulse") { const p = at(f.u, f.v, f.z || 0), rr = f.r * R; fx.push({ t: "ripple", x: p[0], y: p[1], rx: +(rr * 1.22).toFixed(1), ry: +(rr * 0.7).toFixed(1), soft: f.t === "pulse" ? 1 : 0 }); }
        else if (f.t === "surf") { const L = []; if (f.line) for (let k = 0; k < 10; k++) { const a = f.line[0], c = f.line[1], m = k / 10, m2 = m + 0.06; L.push([].concat(at(a[0] + (c[0] - a[0]) * m, a[1] + (c[1] - a[1]) * m + 0.025, 0), at(a[0] + (c[0] - a[0]) * m2, a[1] + (c[1] - a[1]) * m2 + 0.025, 0))); } else for (let k = 0; k < 11; k++) { const an = -0.3 + k * 0.22; L.push([].concat(at(Math.cos(an) * f.r, Math.sin(an) * f.r, 0), at(Math.cos(an + 0.1) * f.r, Math.sin(an + 0.1) * f.r, 0))); } fx.push({ t: "surf", lines: L }); }
      });
      res[id] = { png: cv.toDataURL("image/png"), w: +w.toFixed(1), h: +h.toFixed(1), ax: +(-bb.x0).toFixed(1), ay: +(-bb.y0).toFixed(1), name: built.name, kind: built.kind, sea: built.sea ? 1 : 0, fx };
    }
    return res;
  }, { ids: Object.keys(src), PX });
  await b.close(); srv.close();
  const tmp = path.join(process.env.TMPDIR || "/tmp", "wonder-png"); fs.mkdirSync(tmp, { recursive: true }); fs.mkdirSync(path.join(root, "assets", "wonders"), { recursive: true });
  const data = { v: 1, src: "Terrain drawn by lab/iso-wonders.js; coordinates and notes written for this game. Sprites are tone levels (255 top, 192 lit, 128 side, 64 shade, 0 ink).", w: {} };
  Object.keys(src).forEach(id => {
    const o = out[id]; fs.writeFileSync(path.join(tmp, id + ".png"), Buffer.from(o.png.split(",")[1], "base64"));
    const s = src[id]; data.w[id] = { n: o.name, k: o.kind, la: s.lat, lo: s.lon, cc: s.cc, s: s.s, region: s.region, note: s.note, hook: s.hook, sea: o.sea, w: o.w, h: o.h, ax: o.ax, ay: o.ay, fx: o.fx };
  });
  cp.execFileSync("python3", ["-I", "-c", "import sys,os\nfrom PIL import Image\nd,o=sys.argv[1:3]\nfor f in sorted(os.listdir(d)):\n    Image.open(os.path.join(d,f)).save(os.path.join(o,f[:-4]+'.webp'),'WEBP',quality=80,alpha_quality=80,method=6)", tmp, path.join(root, "assets", "wonders")]);
  fs.writeFileSync(path.join(root, "data", "wonders.json"), JSON.stringify(data));
  let sz = 0; fs.readdirSync(path.join(root, "assets", "wonders")).forEach(f => sz += fs.statSync(path.join(root, "assets", "wonders", f)).size);
  console.log(Object.keys(src).length + " wonders baked, " + (sz / 1024).toFixed(0) + " KB of sprites, data/wonders.json " + (fs.statSync(path.join(root, "data", "wonders.json")).size / 1024).toFixed(0) + " KB");
})().catch(e => { console.error(e); process.exit(1); });
