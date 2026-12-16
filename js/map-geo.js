/* Map geometry for the Command Desk: equirectangular 720x360 projection + land loader.
   Land comes from data/geo/land.json (scripts/build-map.mjs). No dependencies, works offline. */
(function (global) {
  "use strict";
  var W = 720, H = 360;
  var land = null;

  function project(lon, lat) { return [(lon + 180) * (W / 360), (90 - lat) * (H / 180)]; }
  function unproject(x, y) { return { lon: x * (360 / W) - 180, lat: 90 - y * (180 / H) }; }

  // SVG path for one country's rings; skips rings that jump across the antimeridian.
  function ringPath(flat, nd) {
    nd = nd == null ? 1 : nd;
    var d = "", prevX = null;
    for (var i = 0; i < flat.length; i += 2) {
      var p = project(flat[i], flat[i + 1]);
      d += (i === 0 ? "M" : "L") + p[0].toFixed(nd) + " " + p[1].toFixed(nd);
      prevX = p[0];
    }
    return d + "Z";
  }

  function ringBox(f) { var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (var i = 0; i < f.length; i += 2) { if (f[i] < x0) x0 = f[i]; if (f[i] > x1) x1 = f[i]; if (f[i + 1] < y0) y0 = f[i + 1]; if (f[i + 1] > y1) y1 = f[i + 1]; } return [x0, y0, x1, y1]; }
  // Is this lon/lat on land (1:50m outlines)? Used to keep city art on the land side of a coast. Ray casting, bounding boxes first.
  function isLand(lon, lat) {
    if (!land) return true;
    for (var c = 0; c < land.length; c += 1) {
      var rs = land[c].rings; if (!rs) continue;
      for (var r = 0; r < rs.length; r += 1) {
        var b = land[c].rbb[r]; if (lon < b[0] || lon > b[2] || lat < b[1] || lat > b[3]) continue;
        var f = rs[r], inside = false;
        for (var i = 0, j = f.length - 2; i < f.length; j = i, i += 2) { if ((f[i + 1] > lat) !== (f[j + 1] > lat) && lon < (f[j] - f[i]) * (lat - f[i + 1]) / (f[j + 1] - f[i + 1]) + f[i]) inside = !inside; }
        if (inside) return true;
      }
    }
    return false;
  }
  // projected bounding box of a country's rings (used to swap in the sharp 1:10m outline only where the view is)
  function bbox(rings) {
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    rings.forEach(function (f) { for (var i = 0; i < f.length; i += 2) { var p = project(f[i], f[i + 1]); if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; } });
    return [x0, y0, x1, y1];
  }
  // Level of detail: land.json is the compact 1:50m world; land-detail.json is Natural Earth 1:10m (about 2 MB). It loads in the
  // background and is only drawn for countries on screen once you zoom in. Without it the map just keeps the 1:50m outlines.
  var detail = null, detailP = null;
  function loadDetail(url) {
    if (detailP) return detailP;
    detailP = fetch(url || "data/geo/land-detail.json").then(function (r) { if (!r.ok) throw new Error("land-detail " + r.status); return r.json(); }).then(function (j) {
      detail = {}; (j.countries || []).forEach(function (c) { detail[c.iso2 || ("name:" + c.name)] = c.rings.map(function (r) { return ringPath(r, 2); }).join(""); });   // detail uses 0.01-unit precision: no stair-steps at full zoom
      return detail;
    }).catch(function () { detail = null; return null; });
    return detailP;
  }
  function load(url) {
    if (land) return Promise.resolve(land);
    return fetch(url || "data/geo/land.json").then(function (r) {
      if (!r.ok) throw new Error("land.json " + r.status);
      return r.json();
    }).then(function (j) {
      land = (j.countries || []).map(function (c) { return { iso2: c.iso2 || null, name: c.name || null, key: c.iso2 || ("name:" + c.name), d: c.rings.map(ringPath).join(""), bb: bbox(c.rings), rings: c.rings, rbb: c.rings.map(ringBox) }; });
      return land;
    });
  }

  // State/province lines + rivers (data/geo/admin1.json, rivers.json). Optional: the map works without them.
  var overlays = null;
  function flatPath(a) { var d = ""; for (var i = 0; i < a.length; i += 2) { var p = project(a[i], a[i + 1]); d += (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); } return d; }
  // Rivers carry Natural Earth's scalerank (1 = biggest). Big ones are drawn as three stroke steps head -> mouth (a taper), small ones as one line.
  function riverOf(x) {
    var rank = x.s || 5, n = x.r.length / 2, o = { name: x.n, rank: rank, d: flatPath(x.r) };
    if (rank <= 4 && n >= 12) { var a = Math.floor(n * 0.4), b = Math.floor(n * 0.75); o.parts = [flatPath(x.r.slice(0, a * 2 + 2)), flatPath(x.r.slice(a * 2, b * 2 + 2)), flatPath(x.r.slice(b * 2))]; }
    return o;
  }
  function loadOverlays(base) {
    if (overlays) return Promise.resolve(overlays);
    base = base || "data/geo/";
    function get(f) { return fetch(base + f).then(function (r) { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); }).catch(function () { return null; }); }
    return Promise.all([get("admin1.json"), get("rivers.json"), get("lakes.json")]).then(function (r) {
      var a = r[0], v = r[1], w = r[2];
      overlays = {
        admin: a ? a.lines.map(flatPath).join("") : "",
        labels: a ? labelPriority((a.labels || []).map(function (l) { var p = project(l[2], l[3]); return { abbr: l[0], name: l[1], x: p[0], y: p[1] }; })) : [],
        rivers: v ? v.rivers.map(riverOf) : [],
        lakes: w ? (w.lakes || []).map(function (x) { return { name: x.n, d: flatPath(x.r) + "Z" }; }) : [],
        channels: w ? (w.channels || []).map(function (x) { return { name: x.n, w: x.w, d: flatPath(x.r) }; }) : []
      };
      return overlays;
    });
  }

  // ---- state / province label culling (pure, so it can be tested)
  // Labels are small watermark text. Isolated (big) states get priority; dense clusters only appear when zoomed in close.
  // viewW = map units across the screen (720 = whole world). Returns the share of labels allowed at that zoom.
  function labelShare(viewW) { return viewW > 300 ? 0 : viewW > 160 ? 0.45 : 1; }
  function labelPriority(labels) {
    labels.forEach(function (a, i) { var best = Infinity; labels.forEach(function (b, j) { if (i !== j) { var d = Math.hypot(a.x - b.x, a.y - b.y); if (d < best) best = d; } }); a.pri = best; });
    return labels;
  }
  function overlaps(a, b) { return Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2; }
  // items: [{id,x,y,w,h,pri}] boxes centred on x,y; avoid: boxes of city dots / labels / pins. Returns ids that may show.
  function cullLabels(items, avoid, share) {
    var sorted = items.slice().sort(function (a, b) { return b.pri - a.pri || (a.id < b.id ? -1 : 1); }), allow = Math.ceil(sorted.length * share), keep = [], shown = {};
    for (var i = 0; i < sorted.length && keep.length < allow; i += 1) {
      var it = sorted[i], hit = false, j;
      for (j = 0; j < avoid.length && !hit; j += 1) if (overlaps(it, avoid[j])) hit = true;
      for (j = 0; j < keep.length && !hit; j += 1) if (overlaps(it, keep[j])) hit = true;
      if (!hit) { keep.push(it); shown[it.id] = 1; }
    }
    return shown;
  }

  // Great-circle polyline between two {lat,lon}, split wherever it wraps the antimeridian.
  function arcSegments(a, b, steps) {
    var AR = global.AgentRoster, n = steps || 24, segs = [[]], last = null;
    for (var i = 0; i <= n; i += 1) {
      var q = AR.interpolate(a, b, i / n), p = project(q.lon, q.lat);
      if (last && Math.abs(p[0] - last[0]) > W / 2) segs.push([]);
      segs[segs.length - 1].push(p); last = p;
    }
    return segs;
  }
  function segsToPath(segs) {
    return segs.map(function (s) { return s.map(function (p, i) { return (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1); }).join(""); }).join("");
  }

  global.MapGeo = { isLand: isLand, W: W, H: H, project: project, unproject: unproject, load: load, loadOverlays: loadOverlays, getOverlays: function () { return overlays; }, getLand: function () { return land; }, loadDetail: loadDetail, getDetail: function () { return detail; }, arcSegments: arcSegments, labelShare: labelShare, cullLabels: cullLabels, segsToPath: segsToPath };
})(typeof window !== "undefined" ? window : globalThis);
