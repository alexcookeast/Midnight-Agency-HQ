// The rest of the roster: 19 more world landmarks, 22 French monuments and the Eiffel Tower.
// Dimensions come from the docstrings in ysimonx/3dmr-landmarks (CC0), or published figures where a model has no script.
// Ground frame: x east, y SOUTH, z up, metres. Headings ("bearing", clockwise from north) become yaw.
export default function (k) {
  const { hero, solid, ring, box, cyl, dome, line, colonnade, smooth, archOn, TAU } = k;
  const RAD = Math.PI / 180, P = "parch", S = "slate";
  const along = bearing => (bearing - 90) * RAD;          // model long axis on x
  // pitched roof over a w x d rectangle, ridge along x or y
  const gable = (cx, cy, w, d, z0, h, axis = "x", tone = S) => axis === "x" ? box(cx, cy, w, d, z0, z0 + h, tone, w, 0.6) : box(cx, cy, w, d, z0, z0 + h, tone, 0.6, d);
  const hip = (cx, cy, w, d, z0, h, tw, td, tone = S) => box(cx, cy, w, d, z0, z0 + h, tone, tw, td);
  const spire = (cx, cy, r, z0, z1, tone = S, n = 8) => smooth(cyl(cx, cy, r, 0.2, z0, z1, tone, n));
  const round = (cx, cy, r0, r1, z0, z1, tone = P, n = 20, ox = 0, oy = 0) => smooth(cyl(cx, cy, r0, r1, z0, z1, tone, n, ox, oy));
  // a row of arched openings on the +y (south) or +x (east) wall of a box
  const windows = (s, cx, cy, w, d, z0, h, nx, ny) => {
    s.decals = s.decals || [];
    for (let i = 0; i < nx; i++) s.decals.push(archOn([cx - w / 2, cy + d / 2, 0], [cx + w / 2, cy + d / 2, 0], (i + 0.22) / nx, (i + 0.78) / nx, z0, h, [0, 1, 0]));
    for (let j = 0; j < ny; j++) s.decals.push(archOn([cx + w / 2, cy + d / 2, 0], [cx + w / 2, cy - d / 2, 0], (j + 0.22) / ny, (j + 0.78) / ny, z0, h, [1, 0, 0]));
    return s;
  };
  const block = (cx, cy, w, d, z0, z1, tone, nx = 0, ny = 0) => { const s = box(cx, cy, w, d, z0, z1, tone); return nx || ny ? windows(s, cx, cy, w, d, z0 + (z1 - z0) * 0.15, (z1 - z0) * 0.62, nx, ny) : s; };
  // nave with pitched roof along x, west front at -x
  const nave = (cx, cy, len, wid, h, roof, bays) => [block(cx, cy, len, wid, 0, h, P, bays, 1), gable(cx, cy, len, wid, h, roof, "x", S)];
  const tower = (x, y, w, h, cap = 0, tone = P) => [block(x, y, w, w, 0, h, tone, 1, 1)].concat(cap ? [spire(x, y, w * 0.62, h, h + cap, S, 4)] : []);

  // ================= Eiffel Tower: one profile drives every corner, so legs, arches, decks and spire meet exactly
  hero("eiffel-tower", "Eiffel Tower", "c-fr-paris", { fit: [150, 200], build() {
    const Z = [0, 28, 57, 86, 115, 158, 200], OUT = [62.5, 47, 35.5, 26.5, 20.5, 13, 9], LEG = [25, 19, 15, 12, 10.5, 9, 9];
    const s = [], at = i => ({ o: OUT[i], w: Math.min(LEG[i], OUT[i]) });
    for (let i = 0; i < Z.length - 1; i++) {
      const a = at(i), b = at(i + 1);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const sq = (p, z) => { const x0 = sx * (p.o - p.w), x1 = sx * p.o, y0 = sy * (p.o - p.w), y1 = sy * p.o; return [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]; };
        const leg = solid(sq(a, Z[i]), sq(b, Z[i + 1]), P);
        // lattice bracing on the two faces that look at the viewer
        const L = (u, p, z, face) => face === "x" ? [sx * p.o, sy * (p.o - p.w * u), z] : [sx * (p.o - p.w * u), sy * p.o, z];
        leg.decals = [];
        for (const face of ["x", "y"]) { if ((face === "x" ? sx : sy) < 0) continue; const n = face === "x" ? [1, 0, 0.3] : [0, 1, 0.3];
          leg.decals.push({ line: [L(0, a, Z[i], face), L(1, b, Z[i + 1], face)], n, tone: S, s: 2, width: 0.6 }, { line: [L(1, a, Z[i], face), L(0, b, Z[i + 1], face)], n, tone: S, s: 2, width: 0.6 }); }
        s.push(leg);
      }
    }
    // the four great arches under the first deck, springing from the inner feet of the legs
    const inner = OUT[0] - LEG[0];
    for (const [ax, sign] of [["x", -1], ["y", -1], ["x", 1], ["y", 1]]) {
      const pts = Array.from({ length: 17 }, (_, i) => { const t = Math.PI * (i / 16), u = -inner * Math.cos(t), z = 4 + 42 * Math.sin(t), o = 62.5 - (62.5 - 35.5) * (z / 57) - 1; return ax === "y" ? [u, sign * o, z] : [sign * o, u, z]; });
      s.push(line(pts, P, 2.2));
    }
    for (const [z, o, h] of [[57, 36, 6], [115, 22, 5], [200, 10.5, 3]]) s.push(box(0, 0, 2 * o + 4, 2 * o + 4, z, z + h, S));
    const top = [[200, 9], [240, 6.4], [276, 4.6]];
    for (let i = 0; i < 2; i++) { const t = box(0, 0, 2 * top[i][1], 2 * top[i][1], top[i][0], top[i + 1][0], P, 2 * top[i + 1][1], 2 * top[i + 1][1]); t.decals = [{ line: [[-top[i][1], top[i][1], top[i][0]], [top[i + 1][1], top[i + 1][1], top[i + 1][0]]], n: [0, 1, 0.2], tone: S, s: 2, width: 0.6 }, { line: [[top[i][1], -top[i][1], top[i][0]], [top[i + 1][1], top[i + 1][1], top[i + 1][0]]], n: [1, 0, 0.2], tone: S, s: 2, width: 0.6 }]; s.push(t); }
    s.push(box(0, 0, 16, 16, 276, 282, S), box(0, 0, 10, 10, 282, 292, P), ...dome(0, 0, 5, 292, 8, P), spire(0, 0, 1.6, 300, 330, P, 6));
    return s;
  } });

  // ================= world
  hero("willis-tower", "Willis Tower", "c-us-chicago", { yaw: -1.1 * RAD, fit: [100, 195], build() {
    const s = [], u = 22.9;   // tops of the nine tubes, north row first
    const tops = [[200, 359, 263], [436, 436, 359], [263, 359, 200]];
    tops.forEach((row, j) => row.forEach((h, i) => s.push(box((i - 1) * u, (j - 1) * u, u, u, 0, h, (i + j) % 2 ? S : P))));
    s.push(line([[-u, 0, 436], [-u, 0, 527]], P, 1.2), line([[0, 0, 436], [0, 0, 512]], P, 1.2));
    return s;
  } });
  hero("one-wtc", "One World Trade Center", "c-us-new-york-city", { yaw: 27.4 * RAD, fit: [95, 200], build() {
    const a = 31.6, b = 22, base = [[-a, -a, 57], [a, -a, 57], [a, a, 57], [-a, a, 57]], top = [[0, -b * 1.41, 417], [b * 1.41, 0, 417], [0, b * 1.41, 417], [-b * 1.41, 0, 417]];
    const faces = [top];
    for (let i = 0; i < 4; i++) { const p = base[i], q = base[(i + 1) % 4]; faces.push([p, q, top[i]], [q, top[(i + 1) % 4], top[i]]); }   // eight long triangles
    return [box(0, 0, 63, 63, 0, 57, S), { faces, tone: P, pts: base.concat(top) }, box(0, 0, 40, 40, 417, 428, S), line([[0, 0, 428], [0, 0, 541]], P, 1.6)];
  } });
  hero("pentagon", "The Pentagon", "c-us-washington-d-c", { fit: [230, 120], build() {
    const s = [], pt = (r, i, z) => { const a = (i / 5) * TAU + Math.PI / 2; return [r * Math.cos(a), r * Math.sin(a), z]; };
    [[238, 205, 22], [190, 160, 20], [145, 115, 22]].forEach(([R, r, h]) => { for (let i = 0; i < 5; i++) { const o = solid([pt(r, i, 0), pt(R, i, 0), pt(R, i + 1, 0), pt(r, i + 1, 0)], [pt(r, i, h), pt(R, i, h), pt(R, i + 1, h), pt(r, i + 1, h)], R === 190 ? S : P); s.push(o); } });
    for (let i = 0; i < 5; i++) { const a = ((i + 0.5) / 5) * TAU + Math.PI / 2; s.push(line([[120 * Math.cos(a), 120 * Math.sin(a), 14], [180 * Math.cos(a), 180 * Math.sin(a), 14]], P, 2)); }
    return s;
  } });
  hero("chrysler", "Chrysler Building", "c-us-new-york-city", { yaw: 29 * RAD, fit: [95, 200], build() {
    const s = [box(0, 0, 60, 60, 0, 56, S), box(0, 0, 50, 44, 56, 90, P), box(0, 0, 40, 34, 90, 103, S), block(0, 0, 34, 28, 103, 203, P), box(0, 0, 26, 22, 203, 231, S)];
    [[24, 231, 241], [19, 241, 251], [14, 251, 261], [9.4, 261, 272]].forEach(([w, z0, z1], i) => { const t = box(0, 0, w, w, z0, z1, i % 2 ? S : P, w * 0.72, w * 0.72); windows(t, 0, 0, w * 0.86, w * 0.86, z0 + 1, (z1 - z0) * 0.8, 2, 2); s.push(t); });
    s.push(spire(0, 0, 3.6, 272, 319, P, 8));
    return s;
  } });
  hero("gateway-arch", "Gateway Arch", "c-us-st-louis", { yaw: 18 * RAD, fit: [200, 170], build() {
    const s = [], N = 28, H = 190, W = 96, c = 3.0022;   // weighted catenary, triangular section 16.5 m at the feet, 5 m at the top
    const pt = u => [W * u, 0, H * (1 - (Math.cosh(c * u) - 1) / (Math.cosh(c) - 1))], half = u => 2.6 + 5.6 * Math.abs(u);
    for (let i = 0; i < N; i++) {
      const u0 = -1 + (2 * i) / N, u1 = -1 + (2 * (i + 1)) / N, a = pt(u0), b = pt(u1), ha = half(u0), hb = half(u1);
      const q = (p, h) => [[p[0] - h, -h, p[2]], [p[0] + h, -h, p[2]], [p[0] + h, h, p[2]], [p[0] - h, h, p[2]]];
      s.push(smooth(solid(q(a, ha), q(b, hb), P)));
    }
    return s;
  } });
  hero("brooklyn-bridge", "Brooklyn Bridge", "c-us-new-york-city", { yaw: along(136.4), fit: [300, 150], clear: 40, build() {
    const s = [box(0, 0, 640, 30, 36, 44, S)], X = 160;   // length squeezed, deck thickened
    for (const x of [-X, X]) {
      for (const y of [-17, 0, 17]) s.push(box(x, y, 26, 9, 0, 95, P));
      s.push(box(x, 0, 30, 46, 0, 36, S), box(x, 0, 26, 43, 95, 112, P));
    }
    for (const y of [-17, 17]) {
      const c = Array.from({ length: 17 }, (_, i) => { const t = -1 + i / 8; return [X * t, y, 52 + (108 - 52) * t * t]; });
      s.push(line(c, P, 1.4), line([[-320, y, 40], [-X, y, 108]], P, 1.4), line([[X, y, 108], [320, y, 40]], P, 1.4));
      for (let i = 2; i < 16; i += 2) s.push(line([c[i], [c[i][0], y, 44]], P, 0.5));
    }
    for (const x of [-305, 305]) s.push(box(x, 0, 30, 40, 0, 40, S));
    return s;
  } });
  hero("taipei-101", "Taipei 101", null, { near: "Taipei, Taiwan", fit: [95, 205], build() {
    const s = [box(0, 0, 70, 70, 0, 30, S), box(0, 0, 55, 55, 30, 120, P, 44, 44)];
    for (let i = 0; i < 8; i++) { const z = 120 + i * 34; s.push(box(0, 0, 37, 37, z, z + 30, i % 2 ? S : P, 47, 47), box(0, 0, 49, 49, z + 30, z + 34, S)); }
    s.push(box(0, 0, 22, 22, 392, 439, P), round(0, 0, 7.3, 7.3, 439, 449, S), spire(0, 0, 2.2, 449, 508, P));
    return s;
  } });
  hero("tower-bridge", "Tower Bridge", "c-gb-london", { yaw: along(22.65), fit: [240, 140], clear: 34, build() {
    const s = [box(0, 0, 280, 18, 6, 12, S)];
    for (const x of [-42, 42]) {
      s.push(box(x, 0, 22, 34, 0, 10, S), block(x, 0, 13, 20, 10, 55, P, 1, 2), hip(x, 0, 13, 20, 55, 13, 1, 6));
      for (const dx of [-7, 7]) for (const dy of [-10, 10]) s.push(cyl(x + dx, dy, 2.8, 2.6, 10, 58, P, 8), spire(x + dx, dy, 3, 58, 68, S));
    }
    s.push(box(0, -7, 72, 5, 42, 48, P), box(0, 7, 72, 5, 42, 48, P));
    for (const e of [-1, 1]) { s.push(box(e * 135, 0, 10, 22, 0, 28, P), hip(e * 135, 0, 10, 22, 28, 8, 2, 10)); for (const y of [-9, 9]) s.push(line([[e * 49, y, 44], [e * 75, y, 24], [e * 105, y, 15], [e * 132, y, 27]], P, 1.4)); }
    return s;
  } });
  hero("lincoln-memorial", "Lincoln Memorial", "c-us-washington-d-c", { fit: [200, 120], build: () => [
    box(0, 0, 58, 80, 0, 4, S), box(0, 0, 44, 64, 4, 7, P), box(0, 0, 24, 46, 7, 24, S), ...colonnade(0, 0, 35, 55, 7, 24, 6, 10, 1.9),
    box(0, 0, 40, 60, 24, 31, P), box(0, 0, 28, 48, 31, 41, P), gable(0, 0, 24, 44, 41, 2, "y", S)] });
  hero("capitol", "United States Capitol", "c-us-washington-d-c", { yaw: 0, fit: [260, 150], build() {
    const s = [];
    for (const y of [-78, 78]) s.push(block(0, y, 44, 62, 0, 20, P, 4, 6), hip(0, y, 40, 56, 20, 4, 8, 34), ...colonnade(26, y, 4, 46, 4, 18, 2, 8, 1.3));
    s.push(block(0, 0, 52, 94, 0, 21, P, 4, 9), box(32, 0, 12, 36, 0, 5, S), ...colonnade(30, 0, 6, 32, 5, 20, 2, 8, 1.3), gable(30, 0, 12, 36, 21, 6, "y", P));
    s.push(round(0, 0, 21, 21, 21, 36, P), round(0, 0, 18, 18, 36, 50, S), ...dome(0, 0, 17, 50, 24, P, 1.05), round(0, 0, 4, 4, 74, 82, S), round(0, 0, 1.6, 1, 82, 88, P));
    return s;
  } });
  hero("marina-bay-sands", "Marina Bay Sands", "c-sg-singapore", { yaw: 4 * RAD, fit: [220, 160], build() {
    const s = [];
    for (const y of [-105, 0, 105]) s.push(box(-13, y, 16, 54, 0, 193, P, 16, 54, 12, 0), block(15, y, 16, 54, 0, 193, S, 0, 4));
    s.push(box(0, -12, 40, 330, 193, 199, P), box(-14, -12, 6, 300, 199, 200.5, S));
    for (const y of [-120, -20, 95]) s.push(box(6, y, 18, 30, 199, 207, S));
    return s;
  } });
  hero("stonehenge", "Stonehenge", null, { near: "Salisbury Plain, England", yaw: 0, fit: [170, 110], build() {
    const s = [], at = (r, i, n) => [r * Math.cos((i / n) * TAU), r * Math.sin((i / n) * TAU)], standing = [0, 1, 2, 3, 4, 5, 6, 9, 10, 15, 20, 21, 22, 26, 27, 28, 29];
    s.push(round(0, 0, 23, 22, -1.2, 0, S, 24));
    for (const i of standing) { const [x, y] = at(15.4, i, 30); s.push(box(x, y, 1.9, 1.9, 0, 4.1, i % 2 ? P : S)); }
    for (const i of [0, 1, 2, 3, 4, 27, 28, 29]) { const [ax, ay] = at(15.4, i, 30), [bx, by] = at(15.4, i + 1, 30); s.push(box((ax + bx) / 2, (ay + by) / 2, Math.abs(bx - ax) + 1.4, Math.abs(by - ay) + 1.4, 4.1, 5, P)); }
    for (const [x, y] of [[-7, -3], [0, -7.5], [7, -3]]) s.push(box(x - 1.3, y, 1.9, 2.3, 0, 6.5, P), box(x + 1.3, y, 1.9, 2.3, 0, 6.5, P), box(x, y, 5, 2.6, 6.5, 7.6, S));
    for (let i = 0; i < 16; i++) { const [x, y] = at(11, i, 16); if (y > -6) s.push(box(x, y, 1, 1, 0, 2, S)); }
    return s;
  } });
  hero("sagrada-familia", "Sagrada Família", "c-es-barcelona", { yaw: along(315), fit: [170, 180], build() {
    const s = [...nave(-18, 0, 64, 45, 40, 14, 5), block(14, 0, 30, 80, 0, 40, P, 2, 6), gable(14, 0, 30, 80, 40, 14, "y", S), round(36, 0, 17, 17, 0, 34, P), spire(36, 0, 17, 34, 52, S, 16)];
    for (const y of [-36, 36]) for (const [x, h] of [[2, 96], [10, 108], [19, 108], [27, 96]]) s.push(round(x, y, 4, 2.8, 40, h * 0.82, P, 10), spire(x, y, 2.8, h * 0.82, h + 8, P, 10));
    for (const [x, y] of [[4, -13], [24, -13], [4, 13], [24, 13]]) s.push(round(x, y, 6, 4, 50, 110, S, 12), spire(x, y, 4, 110, 135, P, 12));
    s.push(round(30, 0, 6, 4, 50, 120, P, 12), spire(30, 0, 4, 120, 138, P), round(14, 0, 10, 7, 50, 135, P, 14), spire(14, 0, 7, 135, 170, S, 14), line([[14, 0, 170], [14, 0, 180]], P, 1.6), line([[10, 0, 176], [18, 0, 176]], P, 1.6));
    return s;
  } });
  hero("st-basil", "Saint Basil's Cathedral", "c-ru-moscow", { fit: [150, 180], build() {
    const s = [box(0, 0, 44, 44, 0, 8, S)];
    const onion = (x, y, r, z) => [round(x, y, r * 0.55, r, z, z + r * 0.6, S), round(x, y, r, r * 0.95, z + r * 0.6, z + r * 1.2, S), round(x, y, r * 0.95, r * 0.3, z + r * 1.2, z + r * 2, S), spire(x, y, r * 0.3, z + r * 2, z + r * 2.9, P)];
    for (const [x, y, h] of [[0, -16, 30], [-16, 0, 30], [-11, -11, 22], [11, -11, 22], [16, 0, 30], [-11, 11, 22], [11, 11, 22], [0, 16, 30]]) s.push(cyl(x, y, 5.2, 4.8, 8, h, P, 8), ...onion(x, y, h > 25 ? 6 : 4.8, h));
    s.push(cyl(0, 0, 8, 7, 8, 32, P, 8), spire(0, 0, 7.5, 32, 56, S, 8), ...onion(0, 0, 3.4, 54));
    return s;
  } });
  hero("flatiron", "Flatiron Building", "c-us-new-york-city", { yaw: 8 * RAD, fit: [120, 160], build() {
    const tri = (z, g) => [[-3 - g, -28 - g, z], [3 + g, -28 - g, z], [17 + g, 28 + g, z], [-17 - g, 28 + g, z]];
    const body = solid(tri(0, 0), tri(82, 0), P); body.decals = [];
    for (let r = 0; r < 6; r++) for (let i = 0; i < 5; i++) body.decals.push(archOn([3, -28, 0], [17, 28, 0], (i + 0.25) / 5, (i + 0.75) / 5, 6 + r * 12.5, 8, [1, -0.25, 0]), ...(i < 3 ? [archOn([-17, 28, 0], [17, 28, 0], (i + 0.25) / 3, (i + 0.75) / 3, 6 + r * 12.5, 8, [0, 1, 0])] : []));
    return [body, solid(tri(82, 1.8), tri(86, 1.8), S), solid(tri(86, -0.5), tri(91, -0.5), P)];
  } });
  hero("oriental-pearl", "Oriental Pearl Tower", "c-cn-shanghai", { fit: [110, 200], build() {
    const ball = (z, r) => [round(0, 0, r * 0.45, r * 0.88, z - r, z - r * 0.5, S), round(0, 0, r * 0.88, r, z - r * 0.5, z, S), round(0, 0, r, r * 0.88, z, z + r * 0.5, P), round(0, 0, r * 0.88, r * 0.45, z + r * 0.5, z + r, P)];
    const s = [round(0, 0, 28, 28, 0, 8, S)];
    for (const a of [80, 202, 321]) { const x = Math.sin(a * RAD), y = -Math.cos(a * RAD); s.push(round(9 * x, 9 * y, 4.5, 4.5, 8, 253, P, 10), round(55 * x, 55 * y, 3.5, 3.5, 0, 72, P, 8, -40 * x, -40 * y)); }
    s.push(...ball(96, 25)); for (const z of [145, 190, 235]) s.push(...ball(z, 11));
    s.push(...ball(275, 22.5), round(0, 0, 4, 4, 297, 340, P, 10), ...ball(348, 7), spire(0, 0, 3, 355, 468, P, 6));
    return s;
  } });
  hero("hagia-sophia", "Hagia Sophia", "c-tr-istanbul", { yaw: along(123.3), fit: [190, 140], build() {
    const s = [box(0, 0, 90, 75, 0, 12, S), block(0, 0, 76, 72, 12, 25, P, 7, 7), block(0, 0, 40, 68, 25, 36, P, 0, 3), box(0, 0, 40, 40, 36, 42, S)];
    for (const x of [-25, 25]) s.push(...dome(x, 0, 15, 30, 12, S));
    s.push(round(0, 0, 18, 18, 42, 47, P), ...dome(0, 0, 17, 47, 14, S), spire(0, 0, 1, 61, 68, P));
    for (const x of [-46, 46]) for (const y of [-40, 40]) s.push(round(x, y, 3.4, 2.8, 0, 52, P, 10), round(x, y, 4, 4, 50, 52, S, 10), round(x, y, 2.2, 2, 52, 61, P, 10), spire(x, y, 2.4, 61, 74, S, 10));
    return s;
  } });
  hero("transamerica", "Transamerica Pyramid", "c-us-san-francisco", { yaw: 9 * RAD, fit: [95, 200], build: () => [
    box(0, 0, 55, 55, 0, 18, S), box(0, 0, 46.7, 46.7, 18, 126, P, 27.4, 27.4), box(0, 0, 27.4, 27.4, 126, 212, P, 12, 12), box(17, 0, 7, 8, 126, 204, S), box(-17, 0, 7, 8, 126, 204, S), box(0, 0, 12, 12, 212, 260, S, 3, 3)] });
  hero("st-peters", "St. Peter's Basilica", null, { near: "Vatican City", yaw: along(89.2), fit: [210, 160], build() {
    const s = [block(-55, 0, 100, 62, 0, 45, P, 6, 2), gable(-55, 0, 100, 29, 45, 7, "x", S), block(25, 0, 62, 92, 0, 45, P, 3, 5), gable(25, 0, 30, 92, 45, 7, "y", S), box(-106, 0, 8, 80, 0, 46, P), ...colonnade(-113, 0, 4, 70, 0, 30, 2, 9, 2.2)];
    for (const y of [-26, 26]) s.push(round(-4, y, 9, 9, 45, 56, P), ...dome(-4, y, 9, 56, 11, S));
    s.push(round(30, 0, 27, 27, 45, 57, P), round(30, 0, 24, 24, 57, 80, P), ...colonnade(30, 0, 40, 40, 57, 76, 5, 5, 1.6), ...dome(30, 0, 24, 80, 34, S, 1.08), round(30, 0, 5, 4, 114, 128, P), spire(30, 0, 4, 128, 138, S));
    return s;
  } });

  // ================= France
  hero("arc-de-triomphe", "Arc de Triomphe", "c-fr-paris", { yaw: -26 * RAD, fit: [130, 135], build() {
    const s = [box(0, -15.5, 22, 14, 0, 29, P), box(0, 15.5, 22, 14, 0, 29, P), box(0, 0, 22, 45, 29, 37, P), box(0, 0, 24, 47, 37, 40, S), box(0, 0, 21, 44, 40, 48, P), box(0, 0, 23, 46, 48, 50, S)];
    for (const i of [0, 1]) s[i].decals = [archOn([-11, i ? 22.5 : -8.5, 0], [11, i ? 22.5 : -8.5, 0], 0.3, 0.7, 2, 17, [0, 1, 0])];
    s[2].decals = [archOn([11, -8.5, 0], [11, 8.5, 0], 0, 1, 29, 7, [1, 0, 0])];
    return s;
  } });
  hero("petit-palais", "Petit Palais", "c-fr-paris", { yaw: 0, fit: [190, 110], build: () => [
    block(0, -22, 110, 22, 0, 20, P, 11, 2), hip(0, -22, 110, 22, 20, 6, 98, 10), block(-42, 8, 24, 40, 0, 20, P, 2, 4), block(42, 8, 24, 40, 0, 20, P, 2, 4), block(0, 34, 108, 18, 0, 18, P, 11, 2), hip(0, 34, 108, 18, 18, 5, 98, 6),
    box(0, 44, 26, 8, 0, 24, P), ...colonnade(0, 49, 22, 3, 0, 20, 6, 2, 1.2), round(0, 34, 12, 12, 23, 30, P), ...dome(0, 34, 12, 30, 12, S), spire(0, 34, 1.5, 42, 50, P)] });
  hero("luxor-obelisk", "Luxor Obelisk", "c-fr-paris", { fit: [70, 170], build: () => [box(0, 0, 8, 8, 0, 1.5, S), box(0, 0, 4.5, 4.5, 1.5, 7, S, 4, 4), box(0, 0, 2.5, 2.5, 7, 28, P, 1.6, 1.6), box(0, 0, 1.6, 1.6, 28, 30.5, P, 0.2, 0.2)] });
  hero("grand-palais", "Grand Palais", "c-fr-paris", { yaw: 26 * RAD, fit: [220, 130], build() {
    const s = [block(0, 0, 58, 180, 0, 20, P, 5, 16), block(-32, 0, 40, 60, 0, 20, P, 3, 4)];
    const vault = (cx, cy, len, axis) => [[44, 36, 20, 30], [36, 24, 30, 37], [24, 4, 37, 41.5]].map(([w0, w1, z0, z1]) => smooth(axis === "y" ? box(cx, cy, w0, len, z0, z1, S, w1, len) : box(cx, cy, len, w0, z0, z1, S, len, w1)));
    s.push(...vault(0, 0, 164, "y"), ...vault(-32, 0, 34, "x"), round(0, 0, 18, 18, 36, 44, P), ...dome(0, 0, 18, 44, 14, S), round(0, 0, 3, 3, 58, 62, P), spire(0, 0, 1, 62, 71, P));
    return s;
  } });
  hero("gare-saint-lazare", "Gare Saint-Lazare", "c-fr-paris", { yaw: -35 * RAD, fit: [210, 110], build() {
    const s = [block(0, 24, 150, 18, 0, 20, P, 14, 2), hip(0, 24, 150, 18, 20, 7, 142, 6)];
    for (const x of [-68, 0, 68]) s.push(block(x, 28, 18, 24, 0, 24, P, 2, 2), hip(x, 28, 18, 24, 24, 10, 8, 12));
    for (let i = -2; i <= 2; i++) s.push(box(i * 28, -20, 26, 70, 0, 10, S), gable(i * 28, -20, 26, 70, 10, 9, "y", P));
    return s;
  } });
  hero("notre-dame", "Notre-Dame de Paris", "c-fr-paris", { yaw: along(115), fit: [190, 160], build() {
    const s = [...nave(5, 0, 100, 36, 25, 0.1, 9).slice(0, 1), box(5, 0, 100, 14, 25, 33, P), gable(5, 0, 100, 16, 33, 11, "x", S), block(12, 0, 16, 48, 0, 33, P, 1, 3), gable(12, 0, 14, 48, 33, 11, "y", S), round(55, 0, 17, 17, 0, 25, P, 16), round(55, 0, 9, 9, 25, 33, P, 16), spire(55, 0, 9, 33, 43, S, 16)];
    for (const x of [-25, -5, 25, 42]) for (const y of [-21, 21]) s.push(box(x, y, 3, 8, 0, 22, S, 3, 2, 0, y > 0 ? -3 : 3));
    for (const y of [-13, 13]) s.push(block(-50, y, 16, 15, 0, 69, P, 1, 1), box(-50, y, 17, 16, 46, 48, S));
    s.push(box(-50, 0, 14, 12, 0, 46, P), round(12, 0, 4, 3, 44, 56, S, 8), spire(12, 0, 3, 56, 96, S), line([[12, 0, 96], [12, 0, 102]], P, 1));
    return s;
  } });
  hero("sacre-coeur", "Sacré-Cœur", "c-fr-paris", { yaw: 0, fit: [140, 180], build() {
    const s = [box(0, 0, 52, 100, 0, 8, S), block(0, -4, 36, 70, 8, 34, P, 3, 7), gable(0, 20, 36, 30, 34, 10, "y", S), block(0, 38, 34, 12, 8, 30, P, 3, 1)];
    for (const x of [-18, 18]) for (const y of [-20, 14]) s.push(round(x, y, 6.5, 6.5, 34, 44, P, 14), ...dome(x, y, 6.5, 44, 13, P, 1.1), spire(x, y, 1, 57, 62, S));
    s.push(round(0, -3, 16, 16, 34, 55, P), ...dome(0, -3, 16, 55, 24, P, 1.08), round(0, -3, 3.5, 3.5, 79, 86, S), spire(0, -3, 3, 86, 92, P), block(0, -44, 13, 13, 8, 75, P, 1, 1), ...dome(0, -44, 7, 75, 9, S));
    return s;
  } });
  hero("pont-du-gard", "Pont du Gard", null, { near: "Vers-Pont-du-Gard, France", yaw: along(28), fit: [260, 120], clear: 30, build() {
    const s = [], tier = (len, n, z0, h, d, tone) => { const w = len / n; for (let i = 0; i < n; i++) { const x = -len / 2 + w * (i + 0.5), o = box(x, 0, w, d, z0, z0 + h, tone); o.decals = [archOn([x - w / 2, d / 2, 0], [x + w / 2, d / 2, 0], 0.14, 0.86, z0, h * 0.9, [0, 1, 0])]; s.push(o); } s.push(box(0, 0, len + 4, d + 2, z0 + h, z0 + h + 1.6, S)); };
    tier(175, 6, 0, 20, 10, P); tier(242, 11, 21.6, 18.4, 7, P); tier(260, 35, 41.6, 7, 4, P);
    return s;
  } });
  hero("july-column", "July Column", "c-fr-paris", { fit: [80, 175], build: () => [round(0, 0, 9.3, 9.3, 0, 3.4, S), box(0, 0, 8.3, 8.3, 3.4, 11.4, P), box(0, 0, 6, 6, 11.4, 14, S), round(0, 0, 1.9, 1.7, 14, 38, P), box(0, 0, 6, 6, 38, 40.3, S), round(0, 0, 2.2, 2.2, 40.3, 42.6, P), round(0, 0, 1.2, 1.2, 42.6, 44.5, S), spire(0, 0, 0.9, 44.5, 49.3, P), line([[-2, 0, 46.5], [2, 0, 47.5]], P, 1)] });
  hero("mont-saint-michel", "Mont-Saint-Michel", null, { near: "Normandy, France", fit: [200, 170], build() {
    const s = [], tier = (r0, r1, z0, z1, tone) => s.push(round(0, 0, r0, r1, z0, z1, tone, 18));
    tier(120, 108, 0, 8, P); tier(100, 70, 8, 30, S); tier(66, 46, 30, 48, S);
    for (const [x, y, w] of [[-60, 70, 18], [-28, 86, 15], [6, 92, 20], [40, 82, 14], [66, 62, 17], [86, 34, 13], [-86, 40, 14], [-20, 70, 13], [30, 66, 12]]) s.push(block(x, y, w, w * 0.8, 6, 20, P, 2, 1), gable(x, y, w, w * 0.8, 20, 7, "x", S));
    s.push(block(0, 0, 70, 46, 48, 64, P, 7, 4), ...nave(-6, -4, 52, 20, 0, 0, 0).slice(0, 0), block(-4, -4, 50, 20, 64, 82, P, 6, 2), gable(-4, -4, 50, 20, 82, 10, "x", S), block(6, -4, 16, 16, 82, 102, P, 1, 1), spire(6, -4, 9, 102, 142, S), line([[6, -4, 142], [6, -4, 157]], P, 1.2));
    return s;
  } });
  hero("chateau-de-gordes", "Château de Gordes", null, { near: "Gordes, France", yaw: 8 * RAD, fit: [140, 120], build: () => [
    box(0, 0, 56, 44, 0, 8, S), block(0, -4, 40, 24, 8, 28, P, 4, 2), hip(0, -4, 40, 24, 28, 6, 30, 8),
    ...[[-22, -14], [22, -14], [-22, 10], [22, 10]].flatMap(([x, y]) => [round(x, y, 6.5, 6.5, 8, 30, P, 14), spire(x, y, 7.5, 30, 41, S, 14)])] });
  hero("versailles", "Palace of Versailles", null, { near: "Versailles, France", fit: [260, 130], build() {
    const s = [block(0, -30, 110, 38, 0, 24, P, 11, 3), hip(0, -30, 110, 38, 24, 7, 100, 20)];
    for (const x of [-140, 140]) s.push(block(x, -20, 170, 30, 0, 20, P, 16, 3), hip(x, -20, 170, 30, 20, 6, 162, 14));
    for (const e of [-1, 1]) for (const [x, w, y] of [[62, 24, 12], [96, 24, 36]]) s.push(block(e * x, y, w, 70, 0, 20, P, 2, 6), hip(e * x, y, w, 70, 20, 6, 8, 58));
    s.push(box(0, -2, 36, 10, 0, 22, P), gable(0, -2, 36, 10, 22, 8, "x", S));
    return s;
  } });
  hero("royal-chapel-versailles", "Royal Chapel of Versailles", null, { near: "Versailles, France", yaw: along(22.3 + 90), fit: [140, 160], build() {
    const s = [block(0, 0, 44, 22, 0, 21, P, 6, 2), block(0, 0, 42, 14, 21, 30, P, 6, 1), gable(0, 0, 42, 14, 30, 11, "x", S), round(21, 0, 11, 11, 0, 21, P, 16), round(21, 0, 7, 7, 21, 30, P, 16), spire(21, 0, 7, 30, 41, S, 16), box(-21, 0, 4, 18, 0, 32, P)];
    for (let i = 0; i < 6; i++) for (const y of [-10, 10]) s.push(box(-18 + i * 7, y, 1.4, 1.4, 21, 27, P));
    s.push(line([[-20, 0, 41], [20, 0, 41]], P, 1), round(-2, 0, 2, 2, 41, 47, P, 8), spire(-2, 0, 2, 47, 56, S));
    return s;
  } });
  hero("saint-malo-cathedral", "Saint-Malo Cathedral", null, { near: "Saint-Malo, France", yaw: along(90), fit: [160, 160], build: () => [
    block(0, 0, 62, 24, 0, 18, P, 7, 2), gable(0, 0, 62, 24, 18, 12, "x", S), block(4, 0, 13, 40, 0, 20, P, 1, 3), gable(4, 0, 13, 40, 20, 10, "y", S), block(34, 0, 12, 20, 0, 16, P, 1, 2), hip(34, 0, 12, 20, 16, 8, 2, 6),
    block(-18, 17, 11, 11, 0, 38, P, 1, 1), box(-18, 17, 12, 12, 36, 38, S), spire(-18, 17, 6, 38, 72, S, 8), line([[-18, 17, 72], [-18, 17, 77]], P, 1)] });
  hero("saint-firmin-gordes", "Église Saint-Firmin, Gordes", null, { near: "Gordes, France", yaw: -9.1 * RAD, fit: [120, 120], build: () => [
    ...nave(-3, 0, 30, 16, 14, 6, 4), block(16, 0, 8, 12, 0, 11, P, 1, 1), hip(16, 0, 8, 12, 11, 4, 2, 4), block(7, 6, 6.7, 6.5, 0, 23.6, P, 1, 1), box(7, 6, 7.6, 7.4, 22.6, 23.6, S), box(7, 6, 4, 4, 23.6, 25.6, P), spire(7, 6, 2.6, 25.6, 27.8, S, 4)] });
  hero("louvre-pyramid", "Louvre Pyramid", "c-fr-paris", { yaw: -26 * RAD, fit: [150, 105], build() {
    const main = box(0, 0, 35, 35, 0, 21.6, P, 0.3, 0.3), h = 21.6, a = 17.5;
    main.decals = [];
    for (let i = 1; i < 6; i++) { const u = i / 6, w = a * (1 - u); main.decals.push({ line: [[-w, w, h * u], [w, w, h * u]], n: [0, 1, 0.8], tone: S, s: 2, width: 0.6 }, { line: [[w, w, h * u], [w, -w, h * u]], n: [1, 0, 0.8], tone: S, s: 3, width: 0.6 });
      const v = -a + i * a / 3; main.decals.push({ line: [[v, a, 0], [0, 0, h]], n: [0, 1, 0.8], tone: S, s: 2, width: 0.6 }, { line: [[a, v, 0], [0, 0, h]], n: [1, 0, 0.8], tone: S, s: 3, width: 0.6 }); }
    return [box(0, 0, 62, 62, -1.5, 0, S), main, ...[[-27, 14], [14, -27], [27, 14]].map(([x, y]) => box(x, y, 8, 8, 0, 4.8, P, 0.2, 0.2))];
  } });
  hero("sainte-chapelle", "Sainte-Chapelle", "c-fr-paris", { yaw: along(115), fit: [130, 180], build() {
    const s = [block(-1, 0, 28, 13.6, 0, 28.6, P, 5, 1), gable(-1, 0, 28, 13.6, 28.6, 10.3, "x", S), round(13, 0, 6.8, 6.8, 0, 28.6, P, 12), spire(13, 0, 6.8, 28.6, 39, S, 12), block(-18, 0, 4, 13.6, 0, 20, P, 1, 2)];
    for (const y of [-7.5, 7.5]) { for (const x of [-12, -6, 0, 6]) s.push(box(x, y, 1.2, 2.2, 0, 30, P), spire(x, y, 0.9, 30, 36, S, 4)); s.push(round(-15, y, 2.2, 2.2, 0, 34, P, 8), spire(-15, y, 2.4, 34, 43, S)); }
    s.push(round(2.4, 0, 2.2, 1.8, 38, 50, P, 8), spire(2.4, 0, 1.8, 50, 76, S));
    return s;
  } });
  hero("pantheon", "Panthéon", "c-fr-paris", { yaw: along(95), fit: [170, 180], build: () => [
    block(5, 0, 100, 34, 0, 26, P, 8, 2), gable(5, 0, 100, 34, 26, 7, "x", S), block(5, 0, 34, 82, 0, 26, P, 2, 6), gable(5, 0, 34, 82, 26, 7, "y", S),
    box(-52, 0, 16, 40, 0, 3, S), ...colonnade(-52, 0, 9, 34, 3, 24, 3, 6, 1.6), gable(-52, 0, 16, 40, 24, 9, "y", P),
    round(5, 0, 17.7, 17.7, 30, 36, P), ...colonnade(5, 0, 26, 26, 36, 53, 5, 5, 1.4), round(5, 0, 12.8, 12.8, 36, 60, S), round(5, 0, 18, 18, 53, 55, P), ...dome(5, 0, 12.8, 60, 14, S, 1.08), round(5, 0, 3.2, 3.2, 74, 83, P, 10), ...dome(5, 0, 3.2, 83, 4, S), line([[5, 0, 87], [5, 0, 92]], P, 1.2)] });
  hero("notre-dame-de-la-garde", "Notre-Dame de la Garde", null, { near: "Marseille, France", yaw: along(95), fit: [130, 180], build: () => [
    round(0, 0, 44, 34, 0, 10, S, 12), box(0, 0, 58, 34, 10, 22, S), block(6, 0, 40, 20, 22, 36, P, 5, 2), gable(-2, 0, 24, 20, 36, 6, "x", S), round(16, 0, 7, 7, 36, 44, P, 14), ...dome(16, 0, 7, 44, 10, S, 1.1),
    block(-22, 0, 11, 11, 22, 62, P, 1, 1), box(-22, 0, 8, 8, 62, 66, S), round(-22, 0, 3.6, 3.6, 66, 72, P, 10), round(-22, 0, 1.3, 0.8, 72, 83, S, 8), line([[-24, 0, 80], [-20, 0, 80]], P, 1)] });
  hero("fontaine-de-la-rotonde", "Fontaine de la Rotonde", null, { near: "Aix-en-Provence, France", fit: [140, 120], build() {
    const s = [round(0, 0, 21, 21, 0, 2, P, 24), round(0, 0, 19, 19, 2, 2.4, S, 24), round(0, 0, 6, 5, 2.4, 6, P), round(0, 0, 9, 9, 6, 7, P), round(0, 0, 3, 2.6, 7, 11, S), round(0, 0, 5, 5, 11, 11.8, P), round(0, 0, 1.8, 1.6, 11.8, 16, S)];
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, x = 1.6 * Math.cos(a), y = 1.6 * Math.sin(a); s.push(round(x, y, 0.9, 0.4, 16, 20, P, 8)); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, x = 14 * Math.cos(a), y = 14 * Math.sin(a); s.push(box(x, y, 1.6, 1.6, 2.4, 4.4, P), line([[x, y, 4.4], [x * 0.75, y * 0.75, 7], [x * 0.6, y * 0.6, 2.6]], P, 0.8)); }
    return s;
  } });
  hero("millau-viaduct", "Millau Viaduct", null, { near: "Millau, France", yaw: along(178), fit: [290, 150], clear: 40, build() {
    const s = [], piers = [78, 120, 140, 136, 115, 92, 70];                     // pier heights vary with the valley; length squeezed to 40%
    for (let i = 0; i < 7; i++) { const x = -420 + i * 140, z = 150, h = piers[i];
      s.push(box(x, 0, 22, 24, z - h, z - 6, P, 13, 20), box(x, 0, 8, 7, z, z + 87, P, 3, 3));
      for (const d of [20, 34, 48, 62]) s.push(line([[x - d, 0, z], [x, 0, z + 87 - (62 - d) * 0.7], [x + d, 0, z]], P, 0.6)); }
    s.push(box(0, 0, 980, 32, 144, 154, S));
    return s;
  } });
  hero("chambord", "Château de Chambord", null, { near: "Loire Valley, France", fit: [230, 150], build() {
    const s = [block(0, 24, 156, 14, 0, 18, P, 14, 1), hip(0, 24, 156, 14, 18, 8, 150, 3), block(-70, -14, 14, 70, 0, 22, P, 1, 6), block(70, -14, 14, 70, 0, 22, P, 1, 6), block(0, -26, 46, 46, 0, 24, P, 4, 4)];
    const turret = (x, y, r, h, cone) => s.push(round(x, y, r, r, 0, h, P, 14), spire(x, y, r * 1.08, h, h + cone, S, 14));
    for (const [x, y] of [[-78, 24], [78, 24], [-70, -50], [70, -50]]) turret(x, y, 10, 22, 16);
    for (const [x, y] of [[-23, -49], [23, -49], [-23, -3], [23, -3]]) turret(x, y, 9.5, 28, 18);
    for (const [x, y] of [[-12, -38], [12, -38], [-12, -14], [12, -14]]) s.push(box(x, y, 4, 4, 24, 36, P), spire(x, y, 3, 36, 43, S, 4));
    s.push(round(0, -26, 7, 6, 24, 42, P, 10), ...dome(0, -26, 6, 42, 6, S), round(0, -26, 2.2, 2, 48, 54, P, 8), spire(0, -26, 2.2, 54, 62, S));
    return s;
  } });
}
