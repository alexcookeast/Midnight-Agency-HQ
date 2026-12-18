#!/usr/bin/env python3
"""Wave 38: remove near-duplicate river strokes from data/geo/rivers.json (idempotent).
A river is dropped when 60%+ of its ~0.1 degree cells are already covered by a longer river of the same or a larger rank."""
import json, os, collections
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = os.path.join(ROOT, "data", "geo", "rivers.json")
d = json.load(open(P, encoding="utf-8")); R = d["rivers"]
def cells(r, step=0.08):
    p = r["r"]; out = set()
    for j in range(0, len(p) - 2, 2):
        x0, y0, x1, y1 = p[j:j + 4]; n = max(1, int(max(abs(x1 - x0), abs(y1 - y0)) / step))
        for t in range(n + 1): out.add((round((x0 + (x1 - x0) * t / n) / 0.1), round((y0 + (y1 - y0) * t / n) / 0.1)))
    return out
C = [cells(r) for r in R]; order = sorted(range(len(R)), key=lambda i: (R[i].get("s", 9), -len(C[i])))
owner = collections.defaultdict(list); keep = []
for i in order:
    if len(C[i]) >= 6 and sum(1 for c in C[i] if c in owner) / len(C[i]) >= 0.6: continue
    keep.append(i)
    for c in C[i]: owner[c].append(i)
keep.sort(); d["rivers"] = [R[i] for i in keep]
json.dump(d, open(P, "w", encoding="utf-8"), separators=(",", ":"), ensure_ascii=False)
print("rivers", len(R), "->", len(d["rivers"]))
