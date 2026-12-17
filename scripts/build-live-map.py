#!/usr/bin/env python3
"""Build the live-map landmark data from the lab roster (run scripts/audit-landmarks.py and scripts/bake-landmarks.py first).
Usage: python3 -I scripts/build-live-map.py <alexwohlbruck/landmarks checkout>
Writes data/landmark-hints.json   hint metadata for every landmark (city, country, category, tier, style) + treasure homes
       data/iso-clusters.json     geometry for the landmarks the live map draws (top few per city, standalones, treasure venues, famous ones)
       assets/landmarks/<id>.webp small tone-level sprites for those, recoloured from the theme at run time
The checkout is read as data only. Needs numpy and Pillow."""
import glob, importlib.util, json, math, os, re, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("bake", os.path.join(ROOT, "scripts", "bake-landmarks.py"))
bake = importlib.util.module_from_spec(spec); spec.loader.exec_module(bake)

PER_CITY = int(os.environ.get("PER_CITY", 3))
FORCE = {"nyc-brooklyn-bridge", "sf-golden-gate-bridge", "rome-colosseum", "tor-cn-tower"}
PX, QUALITY = 0.9, 62
CATS = ["tower", "bridge", "monument", "religious", "palace", "civic", "site"]
STYLES = ["", "gothic", "baroque", "neoclassical", "ottoman", "art deco", "modern", "beaux-arts", "romanesque", "domed", "classical"]
TIERS = ["core", "satellite", "standalone"]
TYPES = ["building", "tower", "monument", "bridge", "landmark", "stadium", "sculpture", "fountain", "landscape"]
SKY = ["high-rise", "mixed", "low-rise"]
# what a clue can say about each kind of landmark, with no name in it (for Sofia's field notes and witnesses)
CUES = {
    "tower": {"sil": "a tall, slim tower rising above the rooftops", "kind": "tower"},
    "bridge": {"sil": "a long bridge stretching across the water", "kind": "bridge"},
    "monument": {"sil": "a stone monument standing in an open square", "kind": "monument"},
    "religious": {"sil": "a grand place of worship with a pointed or domed roofline", "kind": "place of worship"},
    "palace": {"sil": "a palace or fortress with thick walls and towers", "kind": "palace"},
    "civic": {"sil": "a big public building with columns and a wide front", "kind": "public building"},
    "site": {"sil": "an ancient site standing on its own", "kind": "ancient site"},
}
SETTING = {"core": "in the middle of the city", "satellite": "just outside the city", "standalone": "far from any big city"}
BASE_META = {  # the 23 hand-built landmarks: (category, style)
    "Arc de Triomphe": ("monument", "neoclassical"), "Château de Gordes": ("palace", ""), "Elizabeth Tower (Big Ben)": ("tower", "gothic"),
    "Fontaine de la Rotonde": ("monument", "classical"), "Gare Saint-Lazare": ("civic", "beaux-arts"), "Grand Palais": ("civic", "beaux-arts"),
    "July Column": ("monument", ""), "Louvre Pyramid": ("civic", "modern"), "Luxor Obelisk": ("monument", ""), "Millau Viaduct": ("bridge", "modern"),
    "Notre-Dame de Paris": ("religious", "gothic"), "Notre-Dame de la Garde": ("religious", "domed"), "Oriental Pearl Tower": ("tower", "modern"),
    "Panthéon": ("monument", "neoclassical"), "Petit Palais": ("civic", "beaux-arts"), "Pont du Gard": ("bridge", "classical"),
    "Royal Chapel of Versailles": ("religious", "baroque"), "Sacré-Cœur": ("religious", "domed"), "Saint Basil's Cathedral": ("religious", "domed"),
    "Saint-Malo Cathedral": ("religious", "gothic"), "Sainte-Chapelle": ("religious", "gothic"), "Stonehenge": ("site", ""), "Église Saint-Firmin, Gordes": ("religious", "")}
TAG_CAT = [("bridge", {"suspension-bridge", "bridge", "viaduct", "cable-stayed"}), ("tower", {"skyscraper", "supertall", "observation-tower", "tower", "clock-tower", "bell-tower", "lighthouse", "observation-deck"}),
           ("religious", {"church", "cathedral", "mosque", "temple", "basilica", "religious", "minaret", "buddhist", "synagogue", "abbey", "shrine", "pagoda", "monastery", "hindu"}),
           ("palace", {"palace", "castle", "fort", "fortification", "kremlin", "tomb", "mausoleum", "chateau", "citadel"}),
           ("site", {"pyramid", "ruins", "archaeological", "henge", "amphitheatre", "landscape", "acropolis"}),
           ("monument", {"monument", "memorial", "statue", "gate", "arch", "obelisk", "war-memorial", "sculpture", "fountain"}),
           ("civic", {"museum", "library", "government", "parliament", "city-hall", "capitol", "stadium", "theatre", "opera-house", "university", "civic", "football", "sport"})]
NAME_CAT = [("bridge", r"bridge|viaduct"), ("tower", r"tower|needle|skytree|burj|\b101\b|tour "), ("religious", r"cathedral|church|mosque|temple|basilica|abbey|chapel|shrine|synagogue|minster|dome of the rock|kirche|sophia"),
            ("palace", r"palace|castle|fort\b|fortress|ch[aâ]teau|tomb|mausoleum|citadel|kremlin|taj mahal"), ("site", r"pyramid|stonehenge|colosseum|amphitheat|ruins|acropolis|parthenon|forum|petra|treasury"),
            ("monument", r"monument|memorial|statue|gate|arch|obelisk|column|fountain"), ("civic", r"museum|library|parliament|capitol|hall|stadium|station|theat|opera|university")]
STYLE_TAG = [("gothic", {"gothic", "gothic-revival"}), ("baroque", {"baroque"}), ("neoclassical", {"neoclassical", "greek-revival"}), ("ottoman", {"ottoman"}), ("art deco", {"art-deco"}),
             ("beaux-arts", {"beaux-arts"}), ("romanesque", {"romanesque", "romanesque-revival"}), ("modern", {"modernist", "modern", "contemporary", "postmodern", "brutalist", "glass", "futurist"}), ("domed", {"dome"})]

def categorize(name, mtype, tags, h):
    tags = set(tags)
    if mtype == "bridge": return "bridge"
    if mtype == "tower": return "tower"
    if mtype == "stadium": return "civic"
    if mtype == "landscape": return "site"
    for cat, ts in TAG_CAT:
        if tags & ts: return cat
    for cat, rx in NAME_CAT:
        if re.search(rx, name, re.I): return cat
    if mtype in ("monument", "sculpture", "fountain"): return "monument"
    if h >= 120: return "tower"
    return "civic"

def style_of(tags):
    tags = set(tags)
    for st, ts in STYLE_TAG:
        if tags & ts: return st
    return ""

# treasure id -> landmark ids to try, in order, and a category for the fallback when none is in the active roster
TREASURE_LM = {"mona-lisa": ["base:Louvre Pyramid"], "venus-de-milo": ["base:Louvre Pyramid"], "crown-jewels": ["london-white-tower"], "rosetta-stone": ["london-british-museum"],
               "liberty-bell": ["phl-liberty-bell-center", "phl-independence-hall"], "tutankhamun-mask": ["cairo-egyptian-museum", "giza-grand-egyptian-museum"], "night-watch": ["amsterdam-rijksmuseum"],
               "great-wave-print": ["tokyo-national-museum"], "holy-crown-hungary": ["budapest-parliament"], "faberge-eggs": ["moscow-armoury"], "stone-of-destiny": ["edinburgh-castle"],
               "hope-diamond": ["dc-natural-history"], "silla-gold-crown": ["seoul-national-museum"], "emerald-buddha": ["bangkok-wat-phra-kaew"]}
FALLBACK_CAT = {"terracotta-warriors": "site", "spoonmakers-diamond": "palace", "bohemian-crown-jewels": "palace", "the-kiss": "palace", "peacock-crown-iran": "palace", "phoenix-crown": "palace"}

def bake_one(job):
    return bake.bake(job)

def node_json(js):
    return json.loads(subprocess.run(["node", "-e", js], cwd=ROOT, capture_output=True, text=True, check=True).stdout)

def raster_vector(snap, rec, out):
    """The 23 hand-built landmarks as tone-level sprites: faces in order, same levels the catalog sprites use."""
    pad = 3
    b = rec["bounds"]; W = (b["x1"] - b["x0"]) + 2 * pad; H = (b["y1"] - b["y0"]) + 2 * pad; s = PX * 2
    im = Image.new("LA", (int(math.ceil(W * s)), int(math.ceil(H * s))), (0, 0)); d = ImageDraw.Draw(im)
    pt = lambda v: ((v[0] - b["x0"] + pad) * s, (v[1] - b["y0"] + pad) * s)
    lev = lambda t, st: int(bake.LEVELS[(1 if t == "parch" else 0) * 5 + min(4, st)])
    for f in snap["faces"]:
        pts = [pt(snap["vertices"][i]) for i in f["v"]]; col = lev(f["t"], f.get("s", 0))
        if f.get("l"):
            d.line(pts, fill=(lev(f["t"], f.get("s", 1)), 255), width=max(1, int(round(f["l"] * s))), joint="curve"); continue
        d.polygon(pts, fill=(col, 255), outline=(col if f.get("x") else 0, 255))
        if not f.get("x"): d.line(pts + [pts[0]], fill=(0, 255), width=max(1, int(round(0.9 * s))))
    im = im.resize((max(1, int(round(W * PX))), max(1, int(round(H * PX)))), Image.LANCZOS)
    g, a = im.split(); Image.merge("RGBA", (g, g, g, a)).save(os.path.join(out, rec["_id"] + ".webp"), "WEBP", quality=QUALITY, alpha_quality=70, method=4)
    return {"x": round(b["x0"] - pad, 2), "y": round(b["y0"] - pad, 2), "w": round(W, 2), "h": round(H, 2)}

def main():
    repo = os.path.realpath(sys.argv[1]); load = lambda p: json.load(open(p, encoding="utf-8"))
    D = node_json("const D=require('./lab/landmarks-iso.js'),B=require('./lab/landmarks-base.js');console.log(JSON.stringify({l:D.landmarks,b:B}))")
    L, BASE = D["l"], D["b"]
    cities = {c["id"]: c for c in load(os.path.join(ROOT, "data", "map-cities.json"))["cities"]}
    roster = load(os.path.join(ROOT, "lab", "landmark-roster.json"))
    # ---- hint metadata for every landmark
    hints, meta = {}, {}
    for i, r in L.items():
        if i.startswith("base:"): cat, st = BASE_META[r["name"]]; tags = []
        else:
            cl = load(os.path.join(repo, "catalog", "landmarks", i + ".json")); m = load(os.path.join(repo, "catalog", "models", cl["model"] + ".json"))
            cat, st = categorize(r["name"], m.get("type", ""), m.get("tags", []), r["h"]), style_of(m.get("tags", []))
        meta[i] = (cat, st); c = cities[r["city"]]
        hints[i] = [r["name"], r["city"], c["c"], CATS.index(cat), TIERS.index(r["mode"]), r["h"], STYLES.index(st)]
    # ---- which ones the live map draws
    ranked = node_json("const I=require('./js/iso-city.js'),D=require('./lab/landmarks-iso.js'),o={};for(const c in D.cities){const r=I.rank(D,c);if(r.length)o[c]=r}console.log(JSON.stringify(o))")
    treasure_homes = {x for v in TREASURE_LM.values() for x in v}
    ship = set(treasure_homes & set(L))
    ship |= FORCE & set(L)                       # Wave 37: flagships that must always be on the live map, even when a city has more landmarks than PER_CITY
    for c, ids in ranked.items(): ship |= set(ids[:PER_CITY])
    ship |= {i for i, r in L.items() if r["mode"] == "standalone"}
    # a landmark that is shipped must also be near its city's other shipped ones (satellites keep their place); drop nothing else
    out = os.path.join(ROOT, "assets", "landmarks"); os.makedirs(out, exist_ok=True)
    for f in glob.glob(out + "/*.webp"): os.remove(f)
    jobs, geo = [], {}
    for i in sorted(ship):
        r = L[i]
        if i.startswith("base:"):
            rec = dict(r); rec["_id"] = i.replace(":", "_"); rec["_id"] = re.sub(r"[^A-Za-z0-9_-]", "_", rec["_id"])
            img = raster_vector(BASE[i], rec, out); geo[i] = (r, img, rec["_id"])
        else:
            cl = load(os.path.join(repo, "catalog", "landmarks", i + ".json")); mm = load(os.path.join(repo, "catalog", "models", cl["model"] + ".json"))
            assert str(mm.get("license", "CC0-1.0")).startswith("CC0"), i
            path = os.path.realpath(os.path.join(repo, mm.get("detail") or mm["file"])); assert path.startswith(repo + os.sep), i
            jobs.append((i, path, cl.get("bearing", 0), mm.get("type", ""), QUALITY))
    bake.OUT, bake.PX = out, PX
    import multiprocessing as mp
    with mp.Pool() as pool:
        for ident, m in pool.imap_unordered(bake_one, jobs, chunksize=4): geo[ident] = (L[ident], m["img"], ident)
    # ---- the cluster file
    cl = {"v": 1, "yaw": {}, "sky": {}, "l": {}, "s": {}}
    for c, rule in roster["cities"].items():
        if rule.get("yaw"): cl["yaw"][c] = rule["yaw"]
        if rule.get("skyline") in SKY: cl["sky"][c] = [SKY.index(rule["skyline"]), rule.get("med") or 0]
    for i, (r, img, file) in geo.items():
        b, fp = r["bounds"], r["footprint"]
        row = [r["city"], TIERS.index(r["mode"]), r["e"], r["n"], r["h"], TYPES.index(r["type"]) if r["type"] in TYPES else 0, fp["w"], fp["d"], r["yaw"], b["x0"], b["y0"], b["x1"], b["y1"], img["x"], img["y"], img["w"], img["h"]]
        if file != i: row.append(file)
        cl["l"][i] = row
        if r["mode"] == "standalone": cl["s"][i] = [r["lat"], r["lng"]]     # where on the map a standalone landmark stands
    dump = lambda o: json.dumps(o, ensure_ascii=False, separators=(",", ":"))
    open(os.path.join(ROOT, "data", "iso-clusters.json"), "w", encoding="utf-8").write(dump(cl))
    # ---- treasures: a home landmark when one is in the live set, else the kind of place and the home city
    tre = node_json("require('./js/treasures.js');const T=globalThis.Treasures;console.log(JSON.stringify(T.LIST.map(t=>[t.id,t.placeId,t.venue])))")
    treasures = {}
    for tid, place, venue in tre:
        c = cities.get(place); home = next((x for x in TREASURE_LM.get(tid, []) if x in geo), None)
        cat = meta[home][0] if home else FALLBACK_CAT.get(tid) or ("palace" if re.search(r"palace|castle|tower|armoury|treasury|fortress", venue, re.I) else "religious" if re.search(r"temple|wat |church|cathedral|mosque", venue, re.I) else "civic")
        treasures[tid] = {"lm": home, "city": place, "co": c["c"] if c else None, "cat": CATS.index(cat)}
    hint = {"v": 1, "cats": CATS, "tiers": TIERS, "styles": STYLES, "cues": CUES, "setting": SETTING, "lm": hints, "treasures": treasures}
    open(os.path.join(ROOT, "data", "landmark-hints.json"), "w", encoding="utf-8").write(dump(hint))
    sz = lambda p: os.path.getsize(os.path.join(ROOT, p))
    spr = sum(os.path.getsize(f) for f in glob.glob(out + "/*.webp"))
    print("shipped", len(geo), "of", len(L), "| sprites", round(spr / 1e6, 2), "MB | clusters", sz("data/iso-clusters.json"), "B | hints", sz("data/landmark-hints.json"), "B")
    print("treasures with a home landmark:", sum(1 for t in treasures.values() if t["lm"]), "of", len(treasures))
    import collections; print("categories", collections.Counter(CATS[v[3]] for v in hints.values()), "styles", collections.Counter(STYLES[v[6]] for v in hints.values()).most_common(6))

if __name__ == "__main__":
    main()
