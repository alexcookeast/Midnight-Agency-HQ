#!/usr/bin/env python3
"""Audit alexwohlbruck/landmarks against the game's cities, before any baking.
Usage: python3 -I scripts/audit-landmarks.py <catalog checkout>   -> docs/landmark-audit.md, lab/landmark-roster.json
The checkout is read as data only. Needs numpy and Pillow (for the GLB reader in bake-landmarks.py)."""
import glob, importlib.util, json, math, os, statistics, subprocess, sys, multiprocessing as mp
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("bake", os.path.join(ROOT, "scripts", "bake-landmarks.py"))
bake = importlib.util.module_from_spec(spec); spec.loader.exec_module(bake)

FILLER_TYPES = {"coaster", "ride", "other", "infrastructure"}
FILLER_TAGS = {"airport", "terminal", "control-tower", "theme-park", "amusement-park", "sign", "neon-sign", "billboard", "roller-coaster", "concourse"}
ICON_TAGS = {"unesco-world-heritage", "unesco", "world-heritage", "cathedral", "basilica", "mosque", "temple", "shrine", "palace", "castle",
             "fort", "fortification", "kremlin", "parliament", "capitol", "city-hall", "opera-house", "monument", "memorial", "clock-tower",
             "statue", "suspension-bridge", "observation-tower", "supertall", "pyramid", "obelisk", "lighthouse", "gate", "amphitheatre",
             "library", "museum", "railway-station", "train-station", "stadium"}
# baseline (57) id -> catalog id(s). Anything not listed or not found stays as the hand-built baseline model.
FLOOR = {"golden-gate": "sf-golden-gate-bridge", "empire-state": "empire-state-building", "washington-monument": "dc-washington-monument",
         "cn-tower": "tor-cn-tower", "space-needle": "sea-space-needle", "colosseum": "rome-colosseum", "pisa": "pisa-leaning-tower",
         "great-pyramid": "giza-great-pyramid", "taj-mahal": "agra-taj-mahal", "sydney-opera": "sydney-opera-house", "skytree": "tokyo-skytree",
         "brandenburg-gate": "berlin-brandenburg-gate", "parthenon": "athens-acropolis", "burj-khalifa": "dubai-burj-khalifa",
         "eiffel-tower": "eiffel-tower", "willis-tower": "chi-willis-tower", "one-wtc": "one-world-trade-center", "pentagon": "dc-pentagon",
         "chrysler": "chrysler-building", "gateway-arch": "stl-gateway-arch", "brooklyn-bridge": "nyc-brooklyn-bridge", "taipei-101": "taipei-101",
         "tower-bridge": "london-tower-bridge", "lincoln-memorial": "dc-lincoln-memorial", "capitol": "dc-us-capitol",
         "marina-bay-sands": "singapore-marina-bay-sands", "sagrada-familia": "barcelona-sagrada-familia", "flatiron": "flatiron-building",
         "transamerica": "sf-transamerica-pyramid", "hagia-sophia": "istanbul-hagia-sophia", "st-peters": "vatican-st-peters-basilica",
         "versailles": "versailles-palace", "mont-saint-michel": "mont-saint-michel-abbey", "chambord": "chambord-chateau"}
FAR_KM, CORE_KM = 35, 6      # core < 6 km, satellite 6-35 km, standalone beyond
# venues that keep a stealable treasure (js/treasures.js): picked whatever the filter says, so the treasure has a real home on the map
TREASURE_HOMES = {"tokyo-national-museum", "phl-liberty-bell-center", "dc-natural-history"}
LOW_BY_SPEC = {"Paris", "Rome", "London", "Athens"}      # named in the spec as low-rise, whatever the catalog's towers say
# baseline models the catalog lacks: name -> (lat, lng, approximate published height in m)
KEPT = {"Arc de Triomphe": (48.874, 2.295, 50), "Château de Gordes": (43.912, 5.200, 25), "Elizabeth Tower (Big Ben)": (51.501, -0.125, 96),
        "Fontaine de la Rotonde": (43.526, 5.445, 12), "Gare Saint-Lazare": (48.876, 2.325, 30), "Grand Palais": (48.866, 2.312, 45),
        "July Column": (48.853, 2.369, 50), "Louvre Pyramid": (48.861, 2.336, 22), "Luxor Obelisk": (48.866, 2.321, 23),
        "Millau Viaduct": (44.078, 3.023, 343), "Notre-Dame de Paris": (48.853, 2.350, 96), "Notre-Dame de la Garde": (43.284, 5.371, 60),
        "Oriental Pearl Tower": (31.240, 121.500, 468), "Panthéon": (48.846, 2.346, 83), "Petit Palais": (48.866, 2.315, 30),
        "Pont du Gard": (43.948, 4.535, 49), "Royal Chapel of Versailles": (48.805, 2.122, 40), "Sacré-Cœur": (48.887, 2.343, 83),
        "Saint Basil's Cathedral": (55.753, 37.623, 65), "Saint-Malo Cathedral": (48.649, -2.026, 70), "Sainte-Chapelle": (48.855, 2.345, 75),
        "Stonehenge": (51.179, -1.826, 7), "Église Saint-Firmin, Gordes": (43.911, 5.200, 30)}

def measure(job):
    """height in metres, and the wall direction (deg, mod 90) weighted by wall area, in map terms."""
    ident, path, bearing = job
    T = bake.mesh(path)[0]
    N = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); A = np.linalg.norm(N, axis=1); ok = A > 1e-9
    wall = ok & (np.abs(N[:, 2]) < 0.2 * np.where(ok, A, 1))
    th = np.radians(np.degrees(np.arctan2(N[wall, 1], N[wall, 0])) + bearing)
    v = (A[wall] * np.exp(4j * th)).sum(); total = A[wall].sum() or 1
    return ident, float(T[:, :, 2].max() - min(0, T[:, :, 2].min())), complex(v / total)

def grid(vectors):
    """mean of 4-fold direction vectors -> (angle in -45..45, agreement 0..1)"""
    if not vectors: return 0.0, 0.0
    m = sum(vectors) / len(vectors)
    return math.degrees(math.atan2(m.imag, m.real)) / 4, abs(m)

def envelope(rows):
    hs = sorted(r["h"] for r in rows if r["type"] in ("building", "stadium")) or sorted(r["h"] for r in rows)
    med = statistics.median(hs); tall = sum(h >= 150 for h in hs) / len(hs)
    if tall >= 0.2 and len(hs) >= 5: return "high-rise", med, tall
    if tall >= 0.08 or med >= 60: return "mixed", med, tall
    return "low-rise", med, tall

def main():
    repo = os.path.realpath(sys.argv[1])
    load = lambda p: json.load(open(p, encoding="utf-8"))
    cities = {c["id"]: c for c in load(os.path.join(ROOT, "data", "map-cities.json"))["cities"]}
    old = subprocess.run(["node", "-e", "const m={exports:{}};new Function('module',require('child_process').execSync('git show b01ccf6:lab/landmarks-iso.js',{maxBuffer:1<<26}).toString())(m);console.log(JSON.stringify(Object.entries(m.exports).map(([i,h])=>[i,h.name])))"],
                         cwd=ROOT, capture_output=True, text=True, check=True).stdout
    baseline = dict(json.loads(old))
    rows = {}; jobs = []
    for p in sorted(glob.glob(repo + "/catalog/landmarks/*.json")):
        L = load(p); M = load(os.path.join(repo, "catalog", "models", L["model"] + ".json"))
        if not str(M.get("license", "CC0-1.0")).startswith("CC0"): continue
        path = os.path.realpath(os.path.join(repo, M["file"]))
        if not path.startswith(repo + os.sep): continue
        d, cid = min((bake.km(c["la"], c["lo"], L["lat"], L["lng"]), c["id"]) for c in cities.values())
        rows[L["id"]] = {"id": L["id"], "name": L["name"], "type": M.get("type", ""), "tags": set(M.get("tags", [])), "wd": "wikidata" in L,
                         "city": cid, "km": d, "wdid": L.get("wikidata"), "bearing": L.get("bearing", 0), "lat": L["lat"], "lng": L["lng"]}
        jobs.append((L["id"], path, L.get("bearing", 0)))
    with mp.Pool() as pool:
        for ident, h, v in pool.imap_unordered(measure, jobs, chunksize=8): rows[ident].update(h=h, wall=v)
    floor = {v for v in FLOOR.values() if v in rows}

    def keep(r):
        if r["id"] in floor or r["id"] in TREASURE_HOMES: return True
        if "las-vegas" in r["id"] or r["id"].startswith("wdw-") or r["type"] in FILLER_TYPES or r["tags"] & FILLER_TAGS: return False
        if r["type"] in ("sculpture", "fountain"): return r["wd"] and r["h"] >= 20
        return r["wd"] and (bool(r["tags"] & ICON_TAGS) or r["type"] in ("monument", "tower", "landmark") or r["h"] >= 150)

    kept_floor = sorted(n for i, n in baseline.items() if FLOOR.get(i) not in rows)
    assert set(kept_floor) == set(KEPT), set(kept_floor) ^ set(KEPT)
    for n in kept_floor:
        la, lo, h = KEPT[n]; d, cid = min((bake.km(c["la"], c["lo"], la, lo), c["id"]) for c in cities.values())
        rows["base:" + n] = {"id": "base:" + n, "name": n, "type": "monument", "tags": set(), "wd": True, "city": cid, "km": d, "bearing": 0,
                             "h": h, "wall": 0j, "lat": la, "lng": lo}
    floor |= {"base:" + n for n in kept_floor}
    picked = {i for i, r in rows.items() if keep(r)}
    # one record per landmark: same Wikidata item within 1 km, or "<name> (variant)" beside "<name>"
    merged = []
    for i in sorted(picked, key=lambda i: (i not in floor, len(rows[i]["name"]), i)):
        r = rows[i]
        base = lambda n: n.split(" (")[0].strip().lower()
        twin = next((q for q in merged if bake.km(r["lat"], r["lng"], q["lat"], q["lng"]) < 1 and
                     ((r.get("wdid") and r.get("wdid") == q.get("wdid")) or (base(r["name"]) == base(q["name"]) and ("(" in r["name"]) != ("(" in q["name"])))), None)
        if twin: picked.discard(i); print("merged", r["name"], "into", twin["name"])
        else: merged.append(r)
    by_city = {}
    for r in rows.values():
        if r["km"] <= FAR_KM: by_city.setdefault(r["city"], []).append(r)
    auto = []
    for cid, rs in by_city.items():
        if len(rs) == 1 and rs[0]["id"] not in picked: picked.add(rs[0]["id"]); auto.append(rs[0]["id"])
    chosen = {c: [r for r in rs if r["id"] in picked] for c, rs in by_city.items()}
    chosen = {c: rs for c, rs in chosen.items() if rs}
    # over 35 km out: three or more catalog models within 5 km means a town the game lacks, not open country
    def urban(r): return sum(bake.km(r["lat"], r["lng"], q["lat"], q["lng"]) <= CORE_KM for q in rows.values()) >= 4
    remote = sorted((r for i, r in rows.items() if i in picked and r["km"] > FAR_KM), key=lambda r: r["name"])
    town = [r for r in remote if urban(r) and r["id"] not in floor]
    far = [r for r in remote if r not in town]
    picked -= {r["id"] for r in town}
    single = {c: rs for c, rs in chosen.items() if len(rs) == 1}
    multi = {c: rs for c, rs in chosen.items() if len(rs) > 1}
    name = lambda c: cities[c]["n"] + " (" + cities[c]["c"] + ")"
    where = lambda r: "core" if r["km"] < CORE_KM else "edge %d km" % round(r["km"])

    stats = []
    for c, rs in sorted(multi.items(), key=lambda kv: (-len(kv[1]), cities[kv[0]]["n"])):
        core = [r for r in rs if r["km"] < CORE_KM]
        every = [r for r in by_city[c] if r["km"] < CORE_KM]     # filler still tells us the street grid; satellites never do
        walls = [r["wall"] for r in every if abs(r["wall"]) > 0.3]
        yaw, agree = grid(walls) if len(walls) >= 4 else (0.0, 0.0)          # one or two buildings do not make a street grid
        use = round(yaw) if agree >= 0.35 and len(walls) >= 4 and len(core) >= 3 else 0
        bys = [complex(math.cos(4 * math.radians(r["bearing"])), math.sin(4 * math.radians(r["bearing"]))) for r in every if r["bearing"]]
        byaw, bagree = grid(bys)
        env, med, tall = envelope(every or by_city[c])
        if cities[c]["n"] in LOW_BY_SPEC: env = "low-rise (spec)"
        top = max(rs, key=lambda r: r["h"])
        stats.append({"city": c, "n": len(rs), "core": len(core), "yaw": round(yaw), "use": use, "measured": len(walls), "agree": round(agree, 2), "byaw": round(byaw), "bagree": round(bagree, 2),
                      "env": env, "med": round(med), "tall": round(100 * tall), "top": top["name"], "toph": round(top["h"])})

    out = ["# Landmark audit", "",
           "Source: github.com/alexwohlbruck/landmarks (CC0 models; placements (c) OpenStreetMap contributors, ODbL). Regenerate with `scripts/audit-landmarks.py`.", "",
           "| | count |", "|---|---|",
           "| Catalog placements read | %d |" % (len(rows) - len(kept_floor)), "| Picked, including the baseline keeps | %d |" % len(picked),
           "| Game cities with one picked landmark | %d |" % len(single), "| Game cities with several | %d |" % len(multi),
           "| Standalone, over %d km from any game city | %d |" % (FAR_KM, len(far)),
           "| Game cities with none | %d of %d |" % (len(cities) - len(chosen), len(cities)),
           "| Left out: buildings in towns the game does not have | %d |" % len(town),
           "| Baseline models not in the catalog, kept as they are | %d of %d |" % (len(kept_floor), len(baseline)), "",
           "**Filter:** drop airports, rides, signs, theme parks, Las Vegas replicas and generic types; keep anything with a Wikidata id that is a "
           "monument, tower, religious, civic, heritage, museum, library, station or stadium building, or 150 m and taller. "
           "A city's only catalog model is kept whatever it is (%d added that way)." % len(auto), "",
           "**Baseline kept from the old set** (the catalog has no model): " + ", ".join(kept_floor) + ".", "",
           "## Cities with several landmarks", "",
           "Yaw is the street-grid angle in degrees from north-aligned, measured from the walls of the catalog models turned by their bearing; "
           "*agreement* runs 0 to 1. Below 0.35, or with fewer than four models to measure (shown as 0, 0.00), there is no usable grid and yaw is 0. The bearing-only figure is shown for comparison.", "",
           "| City | Picked | In core | Yaw | Agreement | Bearing only | Skyline | Median building m | 150 m+ | Tallest pick |", "|---|---|---|---|---|---|---|---|---|---|"]
    for s in stats:
        out.append("| %s | %d | %d | %d | %.2f | %d | %s | %d | %d%% | %s, %d m |" % (name(s["city"]), s["n"], s["core"], s["yaw"], s["agree"], s["byaw"], s["env"], s["med"], s["tall"], s["top"], s["toph"]))
    out += ["", "## Single-landmark cities", "", "| City | Landmark | Position | Height m |", "|---|---|---|---|"]
    for c, rs in sorted(single.items(), key=lambda kv: cities[kv[0]]["n"]):
        r = rs[0]; out.append("| %s | %s%s | %s | %d |" % (name(c), r["name"], " (only model there)" if r["id"] in auto else "", where(r), round(r["h"])))
    out += ["", "## Standalone regional landmarks (no city blocks)", "", "| Landmark | Nearest game city | km |", "|---|---|---|"]
    for r in far: out.append("| %s | %s | %d |" % (r["name"], name(r["city"]), round(r["km"])))
    out += ["", "## Satellite landmarks in the picks (6 to 35 km out, true offset, no dense blocks)", "", "| City | Landmarks |", "|---|---|"]
    for c, rs in sorted(chosen.items(), key=lambda kv: cities[kv[0]]["n"]):
        edge = [r for r in rs if r["km"] >= CORE_KM]
        if edge: out.append("| %s | %s |" % (name(c), ", ".join("%s (%d km)" % (r["name"], round(r["km"])) for r in sorted(edge, key=lambda r: r["km"]))))
    open(os.path.join(ROOT, "docs", "landmark-audit.md"), "w", encoding="utf-8").write("\n".join(out) + "\n")
    remote_ids = {r["id"] for r in far}
    records = {}
    for i in sorted(picked):
        r = rows[i]; city = cities[r["city"]]
        mode = "standalone" if i in remote_ids else "core" if r["km"] < CORE_KM else "satellite"
        east = 111 * (((r["lng"] - city["lo"] + 180) % 360) - 180) * math.cos(math.radians(city["la"])); north = 111 * (r["lat"] - city["la"])
        records[i] = {"name": r["name"], "city": r["city"], "mode": mode, "km": round(r["km"], 2), "e": round(east, 3), "n": round(north, 3),
                      "h": round(r["h"]), "type": r["type"], "lat": round(r["lat"], 5), "lng": round(r["lng"], 5)}
    rules = {s["city"]: {"yaw": s["use"], "measuredYaw": s["yaw"], "agree": s["agree"], "measured": s["measured"], "core": s["core"],
                         "skyline": s["env"].split(" ")[0], "med": s["med"]} for s in stats}
    for c, rs in single.items():
        env, med, _ = envelope(rs); rules[c] = {"yaw": 0, "skyline": "low-rise" if cities[c]["n"] in LOW_BY_SPEC else env, "med": round(med), "core": sum(r["km"] < CORE_KM for r in rs)}
    json.dump({"landmarks": records, "cities": rules}, open(os.path.join(ROOT, "lab", "landmark-roster.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("\n".join(out[4:21]))
    for s in stats:
        if cities[s["city"]]["n"] in LOW_BY_SPEC | {"Sydney", "Cairo", "Washington D.C.", "Halifax"}: print(">>", name(s["city"]), s["n"], s["core"], s["yaw"], s["agree"], s["env"])
    print("town", len(town), "satellite", sum(r["km"] >= CORE_KM for rs in chosen.values() for r in rs))
    for n in ["Palace of Versailles", "Taj Mahal", "Stonehenge", "Mont-Saint-Michel Abbey", "Leaning Tower of Pisa", "Taipei 101"]:
        print([(r["name"], name(r["city"]), round(r["km"]), r["id"] in picked) for r in rows.values() if r["name"].startswith(n)][:3])
    for s in stats[:30]: print(name(s["city"]), s["n"], s["yaw"], s["agree"], s["byaw"], s["bagree"], s["env"], s["med"], s["tall"], s["top"], s["toph"])
    print("FAR", len(far), [r["name"] for r in far][:80])

if __name__ == "__main__":
    main()
