#!/usr/bin/env python3
"""Bake alexwohlbruck/landmarks GLBs into isometric WebP sprites for lab/.
Usage: python3 -I scripts/bake-landmarks.py <catalog checkout> [id ...]
The checkout is read as data only; nothing in it is executed. Needs numpy and Pillow."""
import glob, io, json, math, os, struct, subprocess, sys, multiprocessing as mp
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "lab", "landmarks")
# Sprites hold tone levels, not colours: the lab maps them to theme tokens at run time.
# 255 top, 192 lit, 128 side, 64 shade, 0 ink. Rows: slate (dark materials), parch (light stone); columns: face light step.
LEVELS = np.array([[192, 128, 128, 64, 64], [255, 192, 192, 128, 64]], np.uint8).ravel()
ISO_X, ISO_Y = math.cos(math.pi / 6), 0.5
MAX_W, MAX_H = 170.0, 180.0      # the hero's box, in cluster engine units
PX = 2.0                         # sprite pixels per engine unit
SS = 2                           # supersampling while rendering
BRIDGE_DIL = 2                   # bridges: thicken thin cables and towers by this many supersampled pixels
SNAP_BRIDGES = True              # bridges: turn the span onto the nearest screen diagonal (a vertical span hides its towers)
def read_glb(path):
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    g = json.loads(b[20:20 + n])
    return g, b[28 + n:]

def accessor(g, blob, i):
    a = g["accessors"][i]; v = g["bufferViews"][a["bufferView"]]
    dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8, 5122: np.int16, 5120: np.int8}[a["componentType"]]
    cols = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}[a["type"]]
    start = v.get("byteOffset", 0) + a.get("byteOffset", 0); size = np.dtype(dt).itemsize * cols
    stride = v.get("byteStride") or size
    raw = np.frombuffer(blob, np.uint8, stride * (a["count"] - 1) + size, start)
    if stride != size:
        raw = np.concatenate([raw[k * stride:k * stride + size] for k in range(a["count"])])
    return np.frombuffer(raw.tobytes(), dt).reshape(a["count"], cols)

def node_matrix(n):
    if "matrix" in n: return np.array(n["matrix"], float).reshape(4, 4).T
    x, y, z, w = n.get("rotation", [0, 0, 0, 1])
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(n.get("scale", [1, 1, 1])); M[:3, 3] = n.get("translation", [0, 0, 0])
    return M

def mesh(path):
    """Triangles in the engine's ground frame (x east, y south, z up), with a tone per triangle."""
    g, blob = read_glb(path)
    tris, tone, dark, uvs, masks = [], [], [], [], []
    textures = {}
    def walk(i, P):
        n = g["nodes"][i]; M = P @ node_matrix(n)
        if "mesh" in n:
            for pr in g["meshes"][n["mesh"]]["primitives"]:
                pos = accessor(g, blob, pr["attributes"]["POSITION"]).astype(float)
                pos = pos @ M[:3, :3].T + M[:3, 3]
                idx = accessor(g, blob, pr["indices"]).ravel() if "indices" in pr else np.arange(len(pos))
                t = pos[idx[:len(idx) // 3 * 3]].reshape(-1, 3, 3)
                m = g["materials"][pr["material"]] if "material" in pr else {}
                pbr = m.get("pbrMetallicRoughness", {})
                r, gg, bb = pbr.get("baseColorFactor", [0.5, 0.5, 0.5, 1])[:3]
                lum = 0.2126 * r + 0.7152 * gg + 0.0722 * bb
                tris.append(t); tone.append(np.full(len(t), 1 if lum >= 0.22 else 0)); dark.append(np.full(len(t), 1 if lum < 0.045 else 0))
                mask, uv = -1, np.zeros((len(t), 3, 2))
                if m.get("alphaMode") == "MASK" and "baseColorTexture" in pbr and "TEXCOORD_0" in pr["attributes"]:
                    src = g["textures"][pbr["baseColorTexture"]["index"]]["source"]
                    if src not in textures:
                        v = g["bufferViews"][g["images"][src]["bufferView"]]; o = v.get("byteOffset", 0)
                        textures[src] = np.array(Image.open(io.BytesIO(blob[o:o + v["byteLength"]])).convert("RGBA"))[:, :, 3]
                    mask = src; uv = accessor(g, blob, pr["attributes"]["TEXCOORD_0"])[idx[:len(t) * 3]].reshape(-1, 3, 2)
                uvs.append(uv); masks.append(np.full(len(t), mask))
        for c in n.get("children", []): walk(c, M)
    for i in g["scenes"][g.get("scene", 0)]["nodes"]: walk(i, np.eye(4))
    T = np.concatenate(tris)[:, :, [0, 2, 1]]          # glTF (east, up, south) -> (east, south, up)
    return T, np.concatenate(tone), np.concatenate(dark), np.concatenate(uvs), np.concatenate(masks), textures

def shade_steps(N):
    up = N[:, 2]
    a = np.degrees(np.arctan2(N[:, 0], N[:, 1]))
    i = 1 + np.clip(np.floor((a + 30) / 40 + 0.5), 0, 3)
    i = np.where(up > 0.45, np.maximum(1, i - 1), i)
    return np.where(up > 0.92, 0, i).astype(int)

def project(P):
    return np.stack([(P[..., 0] - P[..., 1]) * ISO_X, (P[..., 0] + P[..., 1]) * ISO_Y - P[..., 2]], -1)

def bake(args):
    ident, path, bearing, kind, keep = args
    T, tone, dark, uv, mask, textures = mesh(path)
    yaw = math.radians(bearing)
    if kind == "bridge" and SNAP_BRIDGES: yaw = round(yaw / (math.pi / 2)) * (math.pi / 2)   # the recorded yaw is the snapped one, so footprints and anchors still match the sprite
    c, s = math.cos(yaw), math.sin(yaw)
    lo = T.reshape(-1, 3).min(0); hi = T.reshape(-1, 3).max(0)
    squeeze = 1.0
    if kind == "bridge":                                # a bridge at true length is a hairline: shorten its long axis
        ax = 0 if hi[0] - lo[0] >= hi[1] - lo[1] else 1
        other = max(hi[2] - lo[2], hi[1 - ax] - lo[1 - ax], 1)
        squeeze = max(0.3, min(1.0, 4.5 * other / (hi[ax] - lo[ax])))
        T[:, :, ax] *= squeeze; lo[ax] *= squeeze; hi[ax] *= squeeze
    R = T.copy()
    R[:, :, 0] = T[:, :, 0] * c - T[:, :, 1] * s
    R[:, :, 1] = T[:, :, 0] * s + T[:, :, 1] * c
    P = project(R)
    mn = P.reshape(-1, 2).min(0); mx = P.reshape(-1, 2).max(0)
    k = min(MAX_W / (mx[0] - mn[0]), MAX_H / (mx[1] - mn[1]))   # engine units per metre
    f = k * PX * SS; pad = 3 * SS
    W, H = (int(math.ceil((mx[0] - mn[0]) * f)) + 2 * pad, int(math.ceil((mx[1] - mn[1]) * f)) + 2 * pad)
    W += W % SS; H += H % SS
    S = (P - mn) * f + pad
    VZ = 2 * ISO_Y                                      # the view direction is (1, 1, 2*ISO_Y): (1,1,1) for the map sprites, flatter for the info-panel views
    D = R[:, :, 0] + R[:, :, 1] + R[:, :, 2] * VZ        # nearness along the view direction
    N = np.cross(R[:, 1] - R[:, 0], R[:, 2] - R[:, 0])
    ln = np.linalg.norm(N, axis=1); good = ln > 1e-12
    N[good] /= ln[good, None]
    N[(N[:, 0] + N[:, 1] + N[:, 2] * VZ) < 0] *= -1
    col = tone * 5 + np.minimum(4, shade_steps(N) + dark)
    depth = np.full((H, W), -np.inf); pix = np.full((H, W), -1, np.int16); face = np.full((H, W), -1, np.int32)
    x0 = np.clip(np.floor(S[:, :, 0].min(1) - 0.5).astype(int), 0, W); x1 = np.clip(np.ceil(S[:, :, 0].max(1) + 0.5).astype(int), 0, W)
    y0 = np.clip(np.floor(S[:, :, 1].min(1) - 0.5).astype(int), 0, H); y1 = np.clip(np.ceil(S[:, :, 1].max(1) + 0.5).astype(int), 0, H)
    ax_, ay_ = S[:, 0, 0], S[:, 0, 1]
    e1 = S[:, 1] - S[:, 0]; e2 = S[:, 2] - S[:, 0]; det = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]
    for i in np.nonzero(good & (np.abs(det) > 1e-9) & (x1 > x0) & (y1 > y0))[0]:
        px = np.arange(x0[i], x1[i]) + 0.5 - ax_[i]; py = (np.arange(y0[i], y1[i]) + 0.5 - ay_[i])[:, None]
        u = (px * e2[i, 1] - py * e2[i, 0]) / det[i]; v = (py * e1[i, 0] - px * e1[i, 1]) / det[i]
        ins = (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6)
        if not ins.any(): continue
        z = D[i, 0] + u * (D[i, 1] - D[i, 0]) + v * (D[i, 2] - D[i, 0])
        win = (slice(y0[i], y1[i]), slice(x0[i], x1[i]))
        ins &= z > depth[win]
        if mask[i] >= 0 and ins.any():
            a = textures[mask[i]]; q = uv[i, 0] + u[..., None] * (uv[i, 1] - uv[i, 0]) + v[..., None] * (uv[i, 2] - uv[i, 0])
            q = q - np.floor(q)
            ins &= a[(q[..., 1] * (a.shape[0] - 1)).astype(int), (q[..., 0] * (a.shape[1] - 1)).astype(int)] >= 128
        depth[win][ins] = z[ins]; pix[win][ins] = col[i]; face[win][ins] = i
    if kind == "bridge":                                # Wave 37: cables and towers are hairlines at this size - fatten them by DIL supersampled pixels so the profile reads
        for _ in range(BRIDGE_DIL):
            for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
                src = np.roll(pix, (dy, dx), (0, 1)); sd = np.roll(depth, (dy, dx), (0, 1)); sf = np.roll(face, (dy, dx), (0, 1))
                fill = (pix < 0) & (src >= 0)
                pix = np.where(fill, src, pix); depth = np.where(fill, sd, depth); face = np.where(fill, sf, face)
    solid = pix >= 0
    rgb = np.zeros((H, W, 3), np.uint8); rgb[solid] = LEVELS[pix[solid]][:, None]
    # ink: the silhouette, jumps in depth, and hard creases
    ink = np.zeros((H, W), bool); NN = N[np.maximum(face, 0)]
    jump = (hi - lo).max() * 0.025
    for dy, dx in ((0, 1), (1, 0)):
        a = (slice(0, H - dy), slice(0, W - dx)); b = (slice(dy, H), slice(dx, W))
        both = solid[a] & solid[b]
        dd = np.where(both, depth[a], 0) - np.where(both, depth[b], 0)
        crease = both & ((NN[a] * NN[b]).sum(-1) < 0.8)
        ink[a] |= crease | (both & (dd > jump)); ink[b] |= both & (-dd > jump)
        ink[a] |= solid[a] & ~solid[b]; ink[b] |= solid[b] & ~solid[a]
    rgb[ink] = 0
    alpha = np.where(solid, 255, 0).astype(np.uint8)
    img = Image.fromarray(np.dstack([rgb, alpha]), "RGBA")
    # downsample with premultiplied alpha so edges stay clean
    img = img.convert("RGBa").resize((W // SS, H // SS), Image.BOX).convert("RGBA")
    img.save(os.path.join(OUT, ident + ".webp"), "WEBP", quality=keep, alpha_quality=80, method=4)
    # cluster metadata, engine units, origin = the landmark's anchor on the ground
    fw = 2 * max(abs(lo[0]), abs(hi[0])) * k; fd = 2 * max(abs(lo[1]), abs(hi[1])) * k
    def at(x, y): return {"x": round(x * c - y * s, 1), "y": round(x * s + y * c, 1)}
    meta = {"yaw": round(yaw, 4), "footprint": {"w": round(fw, 1), "d": round(fd, 1)},
            "bounds": {"x0": round(mn[0] * k, 1), "y0": round(mn[1] * k, 1), "x1": round(mx[0] * k, 1), "y1": round(mx[1] * k, 1)},
            "anchors": {"front": at(0, fd / 2 + 16), "rear": at(0, -fd / 2 - 16), "left": at(-fw / 2 - 16, 0),
                        "right": at(fw / 2 + 16, 0), "approach": at(fw / 4, fd / 2 + 40)},
            "img": {"x": round(mn[0] * k - pad / (PX * SS), 2), "y": round(mn[1] * k - pad / (PX * SS), 2),
                    "w": round(W / SS / PX, 2), "h": round(H / SS / PX, 2)}}
    if squeeze < 0.999: meta["squeeze"] = round(squeeze, 2)
    return ident, meta

def km(a, b, x, y):
    return 111 * math.hypot(a - x, (((b - y + 180) % 360) - 180) * math.cos(math.radians(a)))

def main():
    repo = os.path.realpath(sys.argv[1]); only = set(sys.argv[2:])
    load = lambda p: json.load(open(p, encoding="utf-8"))
    roster = load(os.path.join(ROOT, "lab", "landmark-roster.json"))
    base = json.loads(subprocess.run(["node", "-e", "console.log(JSON.stringify(require('./lab/landmarks-base.js')))"],
                                     cwd=ROOT, capture_output=True, text=True, check=True).stdout)
    jobs, info = [], {}
    for ident, rec in roster["landmarks"].items():
        if only and ident not in only: continue
        info[ident] = dict(rec)
        if ident.startswith("base:"):
            b = base[ident]; info[ident].update(vector=1, yaw=b["yaw"], footprint=b["footprint"], bounds=b["bounds"]); continue
        L = load(os.path.join(repo, "catalog", "landmarks", ident + ".json"))
        M = load(os.path.join(repo, "catalog", "models", L["model"] + ".json"))
        assert str(M.get("license", "CC0-1.0")).startswith("CC0"), ident
        path = os.path.realpath(os.path.join(repo, M.get("detail") or M["file"]))
        assert path.startswith(repo + os.sep), ident
        jobs.append((ident, path, L.get("bearing", 0), M.get("type", ""), 72))
    os.makedirs(OUT, exist_ok=True)
    with mp.Pool() as pool:
        for n, (ident, meta) in enumerate(pool.imap_unordered(bake, jobs, chunksize=4)):
            info[ident].update(meta)
            if n % 250 == 0: print(n, "of", len(jobs), flush=True)
    if only: return
    for f in glob.glob(os.path.join(OUT, "*.webp")):
        if os.path.basename(f)[:-5] not in info: os.remove(f)
    cities = {}
    for c in load(os.path.join(ROOT, "data", "map-cities.json"))["cities"]:
        r = roster["cities"].get(c["id"], {})
        cities[c["id"]] = {"n": c["n"], "c": c["c"], "t": c["t"], "yaw": r.get("yaw", 0), "skyline": r.get("skyline"), "med": r.get("med")}
    with open(os.path.join(ROOT, "lab", "landmarks-iso.js"), "w", encoding="utf-8") as out:
        out.write("/* Generated by scripts/bake-landmarks.py from github.com/alexwohlbruck/landmarks (models CC0-1.0).\n"
                  "   Placements (lat, lng, bearing) are derived from OpenStreetMap data, (c) OpenStreetMap contributors, ODbL 1.0. */\n")
        dump = lambda o: ",\n".join(json.dumps(k) + ":" + json.dumps(v, ensure_ascii=False, separators=(",", ":")) for k, v in o.items())
        out.write("(function(g){var d={landmarks:{\n" + dump(info) + "},\ncities:{\n" + dump(cities) + "}};\n"
                  'if(typeof module==="object"&&module.exports)module.exports=d;else g.LANDMARKS=d;})(typeof window!=="undefined"?window:globalThis);\n')
    print("baked", len(jobs), "vector", len(info) - len(jobs))

if __name__ == "__main__":
    main()
