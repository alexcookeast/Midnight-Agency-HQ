#!/usr/bin/env python3
"""Wave 38: bigger, lower-angle ("front / three-quarter") sprites of the shipped landmarks for the info panel.
Usage: python3 -I scripts/bake-landmark-views.py <catalog checkout> [id ...]
Writes assets/landmarks/view/<id>.webp (same tone levels as the map sprites; the page recolours them through the theme).
Landmarks without a catalog model (the few legacy 'base:' ones) are skipped: the panel falls back to the map sprite."""
import importlib.util, json, multiprocessing as mp, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("bake", os.path.join(ROOT, "scripts", "bake-landmarks.py"))
bake = importlib.util.module_from_spec(spec); spec.loader.exec_module(bake)
OUT = os.path.join(ROOT, "assets", "landmarks", "view"); PX, QUALITY, PITCH = 1.4, 50, 0.2
def one(job):
    bake.OUT, bake.PX, bake.ISO_Y = OUT, PX, PITCH
    try: return bake.bake(job)[0], True
    except Exception as e: return job[0], str(e)
def main():
    repo = os.path.realpath(sys.argv[1]); only = set(sys.argv[2:]); os.makedirs(OUT, exist_ok=True)
    ids = json.load(open(os.path.join(ROOT, "data", "iso-clusters.json")))["l"].keys()
    jobs, skipped = [], []
    for i in ids:
        if only and i not in only: continue
        f = os.path.join(repo, "catalog", "landmarks", i + ".json")
        if not os.path.exists(f): skipped.append(i); continue
        cl = json.load(open(f, encoding="utf-8")); mm = json.load(open(os.path.join(repo, "catalog", "models", cl["model"] + ".json"), encoding="utf-8"))
        path = os.path.realpath(os.path.join(repo, mm.get("detail") or mm["file"])); assert path.startswith(repo + os.sep), i
        # a three-quarter view: buildings turn 35 degrees off the map axis, bridges stay side-on (snapped) so the span and towers read
        jobs.append((i, path, cl.get("bearing", 0) + (0 if mm.get("type") == "bridge" else 35), mm.get("type", ""), QUALITY))
    bad = []
    with mp.Pool() as pool:
        for ident, ok in pool.imap_unordered(one, jobs, chunksize=4):
            if ok is not True: bad.append((ident, ok))
    print("baked", len(jobs) - len(bad), "skipped (no model)", len(skipped), "failed", bad[:5])
if __name__ == "__main__": main()
