#!/usr/bin/env python3
"""Build data/geo/rivers.json (v2) from Natural Earth 1:10m rivers_lake_centerlines (public domain, naturalearthdata.com).
Keeps real rivers only (lake centerlines are drawn by lakes.json), simplifies, and writes {n, s: scalerank, r: [lon, lat, ...]}.
Usage: python3 -I scripts/build-rivers.py ne_10m_rivers_lake_centerlines.geojson [out.json]"""
import json, math, sys

TOL = 0.04           # Douglas-Peucker tolerance, degrees (~4 km): rivers are drawn as thin lines
MAX_RANK = 8         # scalerank 1 = the biggest rivers; 9 and 10 are small streams

def dp(pts, tol):
    if len(pts) < 3: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True; stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop(); ax, ay = pts[a]; bx, by = pts[b]; dx, dy = bx - ax, by - ay; L = math.hypot(dx, dy) or 1e-12; m, mi = -1, -1
        for i in range(a + 1, b):
            d = abs(dy * (pts[i][0] - ax) - dx * (pts[i][1] - ay)) / L
            if d > m: m, mi = d, i
        if m > tol: keep[mi] = True; stack += [(a, mi), (mi, b)]
    return [p for p, k in zip(pts, keep) if k]

def main():
    src = json.load(open(sys.argv[1])); out = sys.argv[2] if len(sys.argv) > 2 else "data/geo/rivers.json"; rows = []
    for f in src["features"]:
        p = f["properties"]
        if p.get("featurecla") != "River": continue
        s = int(p.get("scalerank") or 9)
        if s > MAX_RANK: continue
        g = f["geometry"]; lines = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
        for ln in lines:
            pts = dp([(x[0], x[1]) for x in ln], TOL)
            if len(pts) < 2: continue
            flat = [round(c, 2) for q in pts for c in q]
            # drop consecutive duplicates after rounding
            fl = flat[:2]
            for i in range(2, len(flat), 2):
                if flat[i] != fl[-2] or flat[i + 1] != fl[-1]: fl += flat[i:i + 2]
            if len(fl) >= 4: rows.append({"n": p.get("name") or "", "s": s, "r": fl})
    rows.sort(key=lambda r: (r["s"], r["n"]))
    json.dump({"v": 2, "src": "Natural Earth 1:10m rivers_lake_centerlines (public domain)", "rivers": rows}, open(out, "w"), separators=(",", ":"), ensure_ascii=False)
    print(len(rows), "rivers,", sum(len(r["r"]) // 2 for r in rows), "points")

if __name__ == "__main__": main()
