'use strict';
// The ground of the ?art=people look: grass, dirt roads, fen puddles with lotus, rocky cliffs, Korean countryside around
// the board (rounded mountains, pine groves, rice terraces, thatched cottages), and the things that stand on it: red pines, guardian posts, cairns.
// Everything is a PX buffer (src/px.js), built on first use and kept, so the game can cache one canvas per picture. A tile is painted
// as a few layers from a small set of pictures. Textures follow the position on the ground plane, so nothing shows a seam where tiles meet.
// Classic script: shares the global scope with the other src/ files; needs only PX.
const PeopleGround = (() => {
  const Math = globalThis.Math, imul = Math.imul, { col, buf, mul, mix, SHADOW } = PX; // (local names: looking up a global is slow in Node's vm)
  const hash = (x, y, s = 0) => { let h = (imul(x | 0, 374761393) + imul(y | 0, 668265263) + imul(s | 0, 1274126177)) | 0; h = imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }; // the same numbers as PX.hash
  const memo = new Map(), once = (k, f) => { let v = memo.get(k); if (!v) memo.set(k, v = f()); return v; };
  const cols = a => a.map(col), mod = (a, n) => ((a % n) + n) % n, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const smooth = t => t * t * (3 - 2 * t);
  const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), a = smooth(x - i), b = smooth(y - j); return (hash(i, j, s) * (1 - a) + hash(i + 1, j, s) * a) * (1 - b) + (hash(i, j + 1, s) * (1 - a) + hash(i + 1, j + 1, s) * a) * b; };
  const dot = (b, x, y, c) => { if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.d[y * b.w + x] = c; };

  // ---- geometry: the one place where half pixels are rounded (down) ----
  const gx = (x, y) => 360 + (x - y) * 25, gy = (x, y) => 88 + Math.floor((x + y) * 12.5 + 0.5), STEP = 12;
  const TW = 50, TH = 27, HALF = Array.from({ length: TW }, (_, i) => (25 - Math.abs(i - 24.5)) / 2); // a top is 50 x 27 with its centre row at 13; HALF = half height of each column
  const T0 = HALF.map(h => 13 + Math.floor(-h)), T1 = HALF.map(h => 13 + Math.ceil(h)); // first and last row of each column
  const EDGE = Array.from({ length: 25 }, (_, i) => Math.floor((i + 0.5) / 2)); // front left edge below the centre row, per column (the right one is its mirror)

  // ---- colours, dark -> light, by height level ----
  const GRASS = [['#35502c', '#43622f', '#527335', '#688b41'], ['#566a20', '#697e28', '#7b9030', '#93a540'], ['#70782a', '#858d35', '#989f40', '#afb352'], ['#87833e', '#9c994c', '#afac5b', '#c6c376']].map(cols);
  const RIM = [['#22331f', '#5a7a3c', '#7d9c50'], ['#36480f', '#8ca238', '#b6c654'], ['#4a5018', '#a9ae48', '#d0d268'], ['#5c5828', '#c0bd6c', '#e6e398']].map(cols); // hanging edge: dark, mid, lit
  const DIRT = cols(['#8f5c28', '#ad7433', '#bf863e', '#d09a50']), MUD = cols(['#5f4526', '#75562e', '#866537', '#997746']);
  const DRIM = cols(['#5a3818', '#c8904a', '#e6b873']), WATER = cols(['#1f55b4', '#2c74d2', '#4596e6', '#a5dbfa']);
  const ROCK = cols(['#2c1a0e', '#55331b', '#754826', '#946034', '#b27c48']), ROCKR = ROCK.map(c => mix(mul(c, 0.68), '#2a1830', 0.1));
  const LONG = [['#1c3421', '#2c5230', '#41703a', '#6c9a4c'], ['#2a4416', '#3d611e', '#537b28', '#80a03a'], ['#3c4c18', '#566b22', '#72862e', '#a0aa48'], ['#5a5826', '#777434', '#949048', '#bdb868']].map(cols); // long grass

  // ---- textures that repeat every 4 tiles along both tile axes: a 200 x 50 sheet, shifted by half every 50 rows ----
  const at = (px, py) => { let v = mod(py - 88, 100), u = mod(px - 360, 200); if (v >= 50) { v -= 50; u = u >= 100 ? u - 100 : u + 100; } return v * 200 + u; };
  const grassTone = () => once('tg', () => {
    const t = new Uint8Array(10000), S = (u, v, c) => { t[at(u + 360, v + 88)] = c; };
    for (let v = 0; v < 50; v++) for (let u = 0; u < 200; u++) t[v * 200 + u] = hash(u, v, 1) < 0.3 ? 2 : 1;
    for (let v = 0; v < 50; v++) for (let k = 0; k < 30; k++) { // short blades, row by row so that the front ones cover the back ones
      const u = Math.floor(hash(k, v, 2) * 200), r = hash(k, v, 3), lean = r < 0.35 ? -1 : r < 0.7 ? 1 : 0, lit = hash(k, v, 4);
      S(u, v, 0); S(u + 1, v, lit < 0.5 ? 0 : 1); S(u, v - 1, 2); S(u + lean, v - 2, lit < 0.55 ? 3 : 2); if (lit < 0.22) S(u + lean, v - 3, 3);
    }
    return t;
  });
  const dirtTone = () => once('td', () => {
    const t = new Uint8Array(10000), S = (u, v, c) => { t[at(u + 360, v + 88)] = c; };
    for (let v = 0; v < 50; v++) for (let u = 0; u < 200; u++) { const r = hash(u >> 1, v, 11) * 0.6 + hash(u, v, 12) * 0.4; t[v * 200 + u] = r < 0.27 ? 1 : r > 0.74 ? 3 : 2; }
    for (let k = 0; k < 260; k++) { const u = Math.floor(hash(k, 1, 13) * 200), v = Math.floor(hash(k, 2, 13) * 50); S(u, v, 0); if (k % 3) { S(u + 1, v, 0); S(u, v - 1, 3); S(u + 1, v - 1, 3); } }
    return t;
  });
  const waterTone = () => once('tw', () => {
    const t = new Uint8Array(10000).fill(1), S = (u, v, c) => { t[at(u + 360, v + 88)] = c; };
    for (let k = 0; k < 330; k++) { // ripples: short slanted strokes, dark ones first, few white ones last
      const u = Math.floor(hash(k, 1, 21) * 200), v = Math.floor(hash(k, 2, 21) * 50), n = 3 + Math.floor(hash(k, 3, 21) * 6), c = k < 130 ? 0 : k < 255 ? 2 : 3, up = hash(k, 4, 21) < 0.5 ? -1 : 1;
      for (let i = 0; i < n; i++) S(u + i, v + (i > n / 2 ? up : 0), c === 3 && (i === 0 || i === n - 1) ? 2 : c);
    }
    return t;
  });
  // rock faces: a 100 x 54 sheet (4 tiles long) of irregular stones with cracks between them
  const rockTone = () => once('tr', () => {
    const W = 100, H = 54, t = new Uint8Array(W * H), seeds = [];
    for (let r = -1; r < 10; r++) for (let c = 0; c < 11; c++) seeds.push([(c + (r & 1) * 0.5 + (hash(c, r, 31) - 0.5) * 0.7) * W / 11, (r + 0.5 + (hash(c, r, 32) - 0.5) * 0.6) * 6, hash(c, r, 33)]);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let a = 1e9, b = 1e9, s = null, sx = 0;
      for (let n = Math.max(0, Math.floor(y / 6) - 1) * 11, n1 = Math.min(seeds.length, n + 55); n < n1; n++) { const q = seeds[n]; let dx = x - q[0]; if (dx > 50) dx -= 100; else if (dx < -50) dx += 100; const dy = (y - q[1]) * 1.25; if (dy > 14 || dy < -14) continue; const d = dx * dx + dy * dy; if (d < a) { b = a; a = d; s = q; sx = dx; } else if (d < b) b = d; }
      const gap = Math.sqrt(b) - Math.sqrt(a), lit = -(sx * 0.5 + (y - s[1])) / 4 + (s[2] - 0.5) * 1.1 + (hash(x, y, 34) - 0.5) * 0.5;
      t[y * W + x] = gap < 1.05 ? (hash(x, y, 35) < 0.8 ? 0 : 1) : lit > 0.62 ? 4 : lit > 0 ? 3 : lit > -0.62 ? 2 : 1;
    }
    return t;
  });

  // ---- where the dirt is: below 0 = dirt, in tile coordinates (whole numbers = tile centres) ----
  const POTS = [[1, 3], [1, 11], [22, 3], [22, 11]];
  const roadY = (x, r) => r + 0.75 * Math.sin(x * 0.62 + r) + 0.35 * Math.sin(x * 1.3 + r * 2), linkX = y => 11.6 + 3.5 * Math.sin((y - 3) * Math.PI / 8) + 0.35 * Math.sin(y * 2.1);
  const dirtAt = (x, y) => {
    let d = 9;
    if (y > -2 && y < 15) {
      if (x > 0 && x < 23) d = Math.min(Math.abs(y - roadY(x, 3)) * 0.95 - 0.52, Math.abs(y - roadY(x, 11)) * 0.95 - 0.5);
      if (y > 2.5 && y < 11.5) d = Math.min(d, Math.abs(x - linkX(y)) * 0.9 - 0.45);
      for (const p of POTS) { const a = x - p[0], b = y - p[1]; if (a < 4 && a > -4 && b < 4 && b > -4) d = Math.min(d, Math.sqrt(a * a + b * b) - 1.55); }
    } else if (y > 14.5) d = Math.abs(y - 15.6 - 0.35 * Math.sin(x * 0.55)) * 0.95 - 0.36; // the little path outside, below the board
    if (d > 0.75) return 1;
    return d + (noise(x * 1.7, y * 1.7, 41) - 0.5) * 0.75 + (noise(x * 5, y * 5, 42) - 0.5) * 0.42;
  };
  // the dirt of one tile, or an empty picture's stand-in (null) when there is none
  const makeDirt = (x, y, wet) => {
    let any = false; for (let j = -2; j <= 2 && !any; j++) for (let i = -2; i <= 2; i++) if (dirtAt(x + i * 0.25, y + j * 0.25) < 0.12) { any = true; break; }
    if (!any) return null;
    const b = buf(TW, TH), X = gx(x, y) - 25, Y = gy(x, y) - 13, P = wet ? MUD : DIRT, t = dirtTone(), G = GRASS[wet ? 0 : 1], odd = Y & 1, N = new Float64Array(26 * 17); // the smooth part is sampled at every second pixel (the same pixels for all tiles) and blended
    for (let j = 0; j < 17; j++) for (let i = 0; i < 26; i++) { const row = j * 2 - 2 - odd, c = Math.min(49, Math.max(0, i * 2)); if (row > T1[c] + 3 || row < T0[c] - 5) continue; const u = (X + i * 2 - 359.5) / 25, v = (Y + row - 88) / 12.5; N[j * 26 + i] = dirtAt((u + v) / 2, (v - u) / 2); }
    for (let i = 0; i < TW; i++) {
      const c = i >> 1, h = i & 1, F = j => { const q = j + 2 + odd, n = (q >> 1) * 26 + c; let f = h ? (N[n] + N[n + 1]) / 2 : N[n]; if (q & 1) f = (f + (h ? (N[n + 26] + N[n + 27]) / 2 : N[n + 26])) / 2; return f + (hash(X + i, Y + j, 43) - 0.5) * 0.1; };
      let p2 = F(T0[i] - 2), p1 = F(T0[i] - 1);
      for (let j = T0[i]; j <= T1[i]; j++) {
        const f = F(j);
        if (f < 0) { const k = t[at(X + i, Y + j)]; b.d[j * TW + i] = p1 >= 0 ? mix(P[0], G[0], 0.55) : p2 >= 0 ? P[0] : f > -0.1 && k > 1 ? P[k - 1] : P[k]; } // the grass throws a small shadow on its upper side
        p2 = p1; p1 = f;
      }
    }
    let n = 0; for (const v of b.d) if (v) n++; return n > 30 ? b : null; // a few lone pixels are not worth a picture
  };
  const noDirt = {}, dirtPic = (x, y, wet) => { const v = once('d' + x + ',' + y + (wet ? 'w' : ''), () => makeDirt(x, y, wet) || noDirt); return v === noDirt ? null : v; };

  // ---- tile layers ----
  const sheetTop = (x, y, tone, P) => { const b = buf(TW, TH), X = gx(x, y) - 25, Y = gy(x, y) - 13; for (let i = 0; i < TW; i++) for (let j = T0[i]; j <= T1[i]; j++) b.d[j * TW + i] = P[tone[at(X + i, Y + j)]]; return b; };
  const topPic = (x, y, l) => { x = mod(x, 4); y = mod(y, l === 1 ? 4 : 2); // the rarer levels make do with half the set
    return once('g' + l + x + y, () => sheetTop(x, y, grassTone(), GRASS[l])); };
  const riverPic = (x, y) => { x = mod(x, 4); y = mod(y, 4); return once('w' + x + y, () => sheetTop(x, y, waterTone(), WATER)); };
  // puddles: bits 1, 2, 4, 8 = water at the north, east, south, west corner of the tile, 16 = in the middle. Edges depend on the corners only, so neighbours fit
  const puddlePic = (bits, v) => once('p' + bits + '.' + v, () => {
    const b = buf(TW, TH), t = waterTone(), c = k => bits & k ? 1 : 0, mud = col('#2b3a24'), lip = col('#6f9450');
    const F = (i, j) => { const u = (i - 24.5) / 25, w = (j - 13) / 12.5, a = clamp((u + w) / 2 + 0.5, 0, 1), e = clamp((w - u) / 2 + 0.5, 0, 1), in4 = 16 * a * (1 - a) * e * (1 - e); // a along x, e along y
      const base = (c(1) * (1 - a) + c(2) * a) * (1 - e) + (c(8) * (1 - a) + c(4) * a) * e, rag = (noise(mod(a, 1) * 4, mod(e, 1) * 4, 51 + v) - 0.5) * 0.5 * Math.min(1, in4 * 2);
      return base - 0.46 + rag + (c(16) ? in4 * (bits === 16 ? 0.78 : 0.5) : 0); };
    for (let i = 0; i < TW; i++) for (let j = T0[i]; j <= T1[i]; j++) { const f = F(i, j); if (f > 0) b.d[j * TW + i] = F(i, j - 1) <= 0 ? mud : F(i, j - 2) <= 0 ? WATER[0] : WATER[t[at(i + v * 50 + 360, j + 88)]]; else if (F(i, j - 1) > 0) b.d[j * TW + i] = lip; }
    return b;
  });
  // a rice paddy tile (outside the board only): shallow water with rows of young rice, earth banks around plots of 3 x 2 tiles
  const makePaddy = (x, y) => {
    const b = buf(TW, TH), X = gx(x, y) - 25, Y = gy(x, y) - 13, t = waterTone(), W = cols(['#4d7a8a', '#5a8896', '#6c9aa4', '#b9d4d0']), px = Math.floor(x / 3), ripe = hash(px, (y - 1) >> 1, 181), R = ripe > 0.62 ? cols(['#5b7a24', '#86a534', '#b9c34c']) : cols(['#2f6a2c', '#4f9a3a', '#8cc850']), west = mod(x, 3) === 0, north = mod(y, 2) === 1, rows = [];
    for (let i = 0; i < TW; i++) for (let j = T0[i]; j <= T1[i]; j++) {
      const u = (i - 24.5) / 25, w = (j - 13) / 12.5, a = (u + w) / 2 + 0.5, e = (w - u) / 2 + 0.5, k = t[at(X + i, Y + j)];
      if ((west && a < 0.13) || (north && e < 0.13)) b.d[j * TW + i] = hash(X + i, Y + j, 182) < 0.45 ? GRASS[1][1 + (k & 1)] : DIRT[k]; else if ((west && a < 0.19) || (north && e < 0.19)) b.d[j * TW + i] = DRIM[0]; else b.d[j * TW + i] = W[k];
    }
    const n = ripe > 0.62 ? 7 : 4, m = ripe > 0.62 ? 12 : 8; for (let p = 0; p < n; p++) for (let q = 0; q < m; q++) rows.push([(q + 0.5) / m, (p + 0.6) / n]);
    rows.sort((p, q) => p[0] + p[1] - q[0] - q[1]);
    for (const [a, e] of rows) { if ((west && a < 0.2) || (north && e < 0.2)) continue; const i = Math.round(24.5 + (a - e) * 25), j = Math.round(13 + (a + e - 1) * 12.5); if (j > T1[i] || j - 2 < 0) continue; dot(b, i, j, R[0]); dot(b, i, j - 1, R[1]); dot(b, i + 1, j, R[0]); dot(b, i + 1, j - 1, R[1]); dot(b, i + (hash(i, j, 183) < 0.5 ? 1 : 0), j - 2, R[2]); if (ripe > 0.62 && hash(i, j, 184) < 0.5) dot(b, i, j - 3, R[2]); }
    return b;
  };
  // side 0 = left (south-west) wall, 1 = right (south-east, darker)
  const wallPic = (side, n, ph) => once('k' + side + n + ph, () => {
    const H = n * STEP, b = buf(25, 13 + H + 2), t = rockTone(), P = side ? ROCKR : ROCK;
    for (let i = 0; i < 25; i++) for (let v = 0; v < H + 2; v++) {
      const e = EDGE[side ? 24 - i : i]; let k = t[clamp(v, 0, 53) * 100 + ph * 25 + i];
      if (v > H - 3 && k > 0) k--; // dark at the foot
      if (v % 12 === 11 && k > 1 && hash(ph * 25 + i, v, 61) < 0.6) k--; // layers
      b.d[(e + v) * 25 + i] = P[k];
    }
    return b;
  });
  // the hanging edge over a wall: a lit line on the top, ragged blades, a dark gap. l = level, 4 = dirt
  const rimPic = (side, l, ph) => once('r' + side + l + ph, () => {
    const b = buf(25, 22), [dk, md, lt] = l === 4 ? DRIM : RIM[l], black = col(side ? '#1a0f12' : '#24150c');
    for (let i = 0; i < 25; i++) {
      const u = ph * 25 + i, e = EDGE[side ? 24 - i : i] + 2, r = hash(u, 1, 71), n = l === 4 ? (r < 0.4 ? 1 : 0) : (hash(u >> 1, 2, 71) < 0.45 ? 2 : 1) + (r < 0.3 ? 2 : r < 0.6 ? 1 : 0); // n = blade length
      dot(b, i, e - 1, hash(u, 3, 71) < 0.82 ? lt : md); dot(b, i, e, md); for (let k = 1; k <= n; k++) dot(b, i, e + k, k === n ? dk : side ? mix(md, dk, 0.45) : md);
      dot(b, i, e + n + 1, black); if (hash(u, 4, 71) < 0.55) dot(b, i, e + n + 2, black);
    }
    return b;
  });
  // the far edge of a top with lower land behind it: a dark broken line with blade tips. side 0 = north-west, 1 = north-east
  const backPic = (side, l, ph) => once('b' + side + l + ph, () => { const b = buf(25, 17), [dk, , lt] = RIM[l]; for (let i = 0; i < 25; i++) { const e = 16 - 1 - EDGE[side ? 24 - i : i], u = ph * 25 + i + side * 60; dot(b, i, e, dk); if (hash(u, 1, 81) < 0.3) { dot(b, i, e - 1, dk); } dot(b, i, e + 1, hash(u, 2, 81) < 0.6 ? GRASS[l][3] : GRASS[l][2]); } return b; });
  // grass growing up against the foot of a wall behind the tile
  const footPic = (side, l, ph) => once('f' + side + l + ph, () => { const b = buf(25, 20), P = LONG[l]; for (let i = 0; i < 25; i++) { const e = 18 - EDGE[side ? 24 - i : i], u = ph * 25 + i + side * 60, r = hash(u, 1, 91), n = noise(u / 4, 0, 92) < 0.42 ? 0 : 1 + Math.floor(r * 4); for (let k = 0; k <= n && n; k++) dot(b, i, e - k, k === 0 ? P[0] : k === n ? P[side ? 3 : 2] : P[1]); } return b; });
  // shadows on the ground at the foot of a wall: 0, 1 = under a right wall (low, high), 2 = a thin one under a left wall
  const shadePic = k => once('s' + k, () => { const b = buf(TW, TH), n = k === 0 ? 0.24 : k === 1 ? 0.42 : 0.07; for (let i = 0; i < TW; i++) for (let j = T0[i]; j <= T1[i]; j++) { const u = (i - 24.5) / 25, w = (j - 13) / 12.5, a = (u + w) / 2 + 0.5, e = (w - u) / 2 + 0.5; if ((k === 2 ? e : a) < n + (hash(i, j, 95) - 0.5) * 0.05) b.d[j * TW + i] = SHADOW; } return b; });

  // ---- small things ----
  const tuft = (key, n, w, h, P) => once('t' + key, () => { // long grass: n blades over a flat oval of width w
    const b = buf(w + 6, h + 6), L = []; for (let k = 0; k < n; k++) { const a = hash(k, n, 101 + w) * 2 - 1, e = hash(k, n, 102 + w + h) * 2 - 1; L.push([a, e * Math.sqrt(1 - a * a), hash(k, n, 103 + h)]); }
    L.sort((p, q) => p[1] - q[1]);
    for (const [a, e, r] of L) { const x = 3 + w / 2 + a * w / 2, y = h + 2 + e * 2.4, len = Math.round(h * (0.5 + 0.5 * r) * (1 - 0.4 * a * a)), lean = a * 2.2 + (r - 0.5) * 2; for (let k = 0; k < len; k++) { const q = k / len; dot(b, Math.round(x + lean * q * q), Math.round(y - k), P[q < 0.25 ? 0 : q < 0.55 ? 1 : q < 0.82 || r < 0.35 ? 2 : 3]); } }
    return b;
  });
  const BITS = { // text grids for the little decorations
    flowerW: ['.w...w.', 'wyw.wyw', '.w.w.w.', '.g.ywg.', '.gg.gg.', '..g.g..'], flowerY: ['..y....', '.yoy.y.', '..y.yoy', '..g..y.', '.ggg.g.', '...g...'], flowerB: ['.b..', 'bwb.', '.b.b', '.gbw', '.g.b', 'gg.g'],
    pebA: ['.pq..', 'ppqr.', 'sqrrs', '.sss.'], pebB: ['.pp...', 'pqqr..', 'sqrs.p', '.ss.qs'], pebC: ['.p..', 'pqr.', 'srs.'],
    mushA: ['..rr...', '.rwrR..', 'rrrrwR.', '.DccD..', '..cd...', '..cd...'], mushB: ['.tt....', 'tTtD.t.', '.cd.tTD', '.cd..c.'],
    slabA: ['....ppppp......', '..ppqqqpqqpp...', '.pqqqrqqqqqqrp.', 'sqqrrrsqqrrrrrs', '.srrrs.srrrrss.', '..sss...ssss...'], slabB: ['...pppp....', '.ppqqqqpp..', 'pqqrqqqqrr.', 'srrrssqrrrs', '.sss..ssss.'], slabC: ['.ppp......pp..', 'pqqqrp...pqqr.', 'sqrrrrs..srrrs', '.ssrss....sss.', '...s..........'],
    lotusA: ['...........kl..', '..........klKl.', '..eGGe....KkK..', '.eGGEGGe.g.g...', 'gGGEEGGGgeGGe..', '.gGGGGGggGEGGe.', '..gggg..gGGGg..', '.........ggg...'], lotusB: ['..eGGGe....', '.GGEEGGGe..', 'gGGGEGGGg..', '.gGGGGgg...', '...gg.eGe..', '.....gGEGg.', '......ggg..'],
  };
  const BPAL = { w: '#f4efdc', y: '#f2d24a', o: '#c8782c', b: '#9db4f0', g: '#35591f', G: '#6b9c44', p: '#d8ccac', q: '#b0a484', r: '#857a62', s: '#4e4636', R: '#8e2f22', D: '#5a3a22', c: '#eadcb8', d: '#b49c74', t: '#c89858', T: '#e6c084', e: '#a9cc6a', E: '#3f6a2c', k: '#e27aa4', l: '#f8c4d8', K: '#b84a7c' };
  const MUSH = { ...BPAL, r: '#cf4a34' };
  const bit = k => once('x' + k, () => { const g = BITS[k], b = buf(g[0].length, g.length); PX.grid(b, 0, 0, g, k === 'mushA' ? MUSH : BPAL); return b; });
  const reed = v => once('q' + v, () => { const b = buf(13, 17); for (let k = 0; k < 7; k++) { const x = 2 + k * 1.5 + hash(k, v, 111), n = 8 + Math.floor(hash(k, v, 112) * 7), lean = (hash(k, v, 113) - 0.5) * 4, head = k % 3 === v % 3; for (let i = 0; i < n; i++) dot(b, Math.round(x + lean * i * i / n / n), 15 - i, head && i >= n - 4 ? col(i === n - 1 ? '#a8743c' : '#6a3f1c') : LONG[0][i < 3 ? 0 : i < n * 0.6 ? 1 : 3]); } return b; });
  // ax, ay of the small things: put them by their foot
  const foot = (pic, X, Y, put) => put(pic, Math.round(X - pic.w / 2), Math.round(Y - pic.h + 2));

  // paint one tile. h(x, y) = height anywhere; o = { plain: no decoration, water: river surface, seed, dirt: picture or null }
  function paint(x, y, h, put, o) {
    const H = h(x, y), l = clamp(H, 0, 3), CX = gx(x, y), CY = gy(x, y) - H * STEP, X = CX - 25, Y = CY - 13, a = h(x, y + 1), e = h(x + 1, y), nw = h(x - 1, y), ne = h(x, y - 1);
    const pl = mod(x + y * 3, 4), pr = mod(3 - y + x * 3, 4);
    if (a < H) put(wallPic(0, Math.min(4, H - a), pl), X, CY);
    if (e < H) put(wallPic(1, Math.min(4, H - e), pr), CX, CY);
    if (o.paddy) put(makePaddy(x, y), X, Y); else if (o.water) put(riverPic(x, y), X, Y);
    else {
      put(topPic(x, y, o.gl === undefined ? l : o.gl), X, Y);
      if (o.dirt) put(o.dirt, X, Y);
      if (o.puddle) put(puddlePic(o.puddle, o.puddle === 16 ? Math.floor(hash(x, y, o.seed + 5) * 3) : 0), X, Y);
    }
    if (nw > H) put(shadePic(nw - H > 1 ? 1 : 0), X, Y); if (ne > H) put(shadePic(2), X, Y);
    if (o.water) return; if (o.paddy) { if (a < H) put(rimPic(0, 4, pl), X, CY - 2); if (e < H) put(rimPic(1, 4, pr), CX, CY - 2); return; }
    const D = (u, v) => o.dirt && dirtAt(x + u, y + v) < 0, g = o.gl === undefined ? l : o.gl;
    if (nw < H) put(backPic(0, g, pr & 1), X, Y - 2); if (ne < H) put(backPic(1, g, pl & 1), CX, Y - 2);
    if (nw > H && !D(-0.45, 0)) put(footPic(0, g, pr & 1), X, Y - 5); if (ne > H && !D(0, -0.45)) put(footPic(1, g, pl & 1), CX, Y - 5);
    if (a < H) put(rimPic(0, D(0, 0.45) ? 4 : g, pl), X, CY - 2);
    if (e < H) put(rimPic(1, D(0.45, 0) ? 4 : g, pr), CX, CY - 2);
    if (o.plain) return;
    const r = (k) => hash(x * 7 + k, y * 5 + k * 3, o.seed + 9), spot = (k, m = 0.34) => { const u = (r(k) - 0.5) * 2 * m, v = (r(k + 20) - 0.5) * 2 * m; return [CX + (u - v) * 25, CY + (u + v) * 12.5, u, v]; };
    const free = (u, v) => !(o.dirt && dirtAt(x + u, y + v) < 0.12), P = LONG[g];
    const wild = noise(x * 0.38 + 7, y * 0.38, o.seed + 3);
    if (o.puddle) { if (r(1) < 0.4) { const s = spot(2, 0.4); foot(reed(Math.floor(r(3) * 3)), s[0], s[1], put); } else if (r(1) < 0.72 && o.puddle & 16) foot(bit(r(1) < 0.55 ? 'lotusA' : 'lotusB'), CX, CY + 4, put); return; }
    if (wild > 0.56) { // long grass grows in patches over several tiles
      const n = wild > 0.66 ? 3 : 2, S = []; for (let k = 0; k < n; k++) S.push([...spot(k + 1, 0.4), k]); S.sort((p, q) => p[1] - q[1]);
      for (const s of S) if (free(s[2], s[3])) { const v = Math.floor(r(s[4] + 11) * 3); foot(tuft('L' + g + v, 20 + v * 4, 18 + v * 4, 8 + v, P), s[0], s[1], put); }
      return;
    }
    const s = spot(1), q = r(5); if (!free(s[2], s[3])) { if (q < 0.25 && o.dirt) foot(bit(q < 0.12 ? 'pebC' : 'pebA'), s[0], s[1], put); return; }
    if (g === 3 && q < 0.55) { foot(bit(q < 0.2 ? 'slabA' : q < 0.38 ? 'slabB' : 'slabC'), s[0], s[1] + 2, put); if (q < 0.15) { const t = spot(3); foot(tuft('S' + g + 1, 7, 9, 7, P), t[0], t[1], put); } return; }
    if (g === 2 && q < 0.14) { foot(bit('slabB'), s[0], s[1] + 2, put); return; }
    if (q < 0.34) foot(tuft('S' + g + Math.floor(r(6) * 3), 6 + Math.floor(r(6) * 3) * 2, 8 + Math.floor(r(6) * 3) * 2, 7, P), s[0], s[1], put);
    else if (q < 0.42) foot(bit(['flowerW', 'flowerY', 'flowerB'][Math.floor(r(7) * 3)]), s[0], s[1], put);
    else if (q < 0.47) foot(bit(r(7) < 0.5 ? 'pebA' : 'pebB'), s[0], s[1], put);
    else if (q < 0.5) foot(bit(r(7) < 0.5 ? 'mushA' : 'mushB'), s[0], s[1], put);
  }

  const inside = (M, x, y) => x >= 0 && y >= 0 && x < M.cols && y < M.rows;
  function puddleBits(M, x, y) { // corners are wet only where all four tiles around them are fen without road, so water never runs up a wall
    const low = (i, j) => inside(M, i, j) && M.h(i, j) === 0 && dirtAt(i, j) > 0.3 && !M.house(i, j), wet = (i, j) => hash(i, j, 121) < 0.62 && low(i, j) && low(i - 1, j) && low(i, j - 1) && low(i - 1, j - 1);
    if (!low(x, y)) return 0;
    const b = (wet(x, y) ? 1 : 0) | (wet(x + 1, y) ? 2 : 0) | (wet(x + 1, y + 1) ? 4 : 0) | (wet(x, y + 1) ? 8 : 0);
    return b ? b | (hash(x, y, 122) < 0.6 ? 16 : 0) : hash(x, y, 123) < 0.45 ? 16 : 0;
  }
  function drawTile(x, y, M, put) {
    const H = M.h(x, y), busy = M.field(x, y) || M.house(x, y);
    paint(x, y, (i, j) => inside(M, i, j) ? M.h(i, j) : -1, put, { plain: busy, seed: M.seed | 0, dirt: dirtPic(x, y, H === 0), puddle: H === 0 && !busy ? puddleBits(M, x, y) : 0 });
  }

  // ---- trees ----
  const LEAF = [['..c.cc...', '.ccbccbb.', 'ccbbcbbba', '.bbcbbaaa', 'b.bbaa.a.', '..a.aa...'], ['...cc.c..', '.ccccbcb.', '.cbbcbbba', 'cbbbbbaa.', '.ba.baaa.', '..a..a...'], ['.cc.c.', 'ccbcbb', 'cbbbba', '.bbaa.', '..a.a.']];
  const GREEN = [['#12240f', '#1c3a14', '#2a541b', '#3f7324', '#639a30', '#94bf48'], ['#14260c', '#22400f', '#345a17', '#4c7a20', '#729f2e', '#a3c04a'], ['#10241a', '#193a22', '#265427', '#39722f', '#5a973c', '#88bb52']].map(cols);
  // a crown of overlapping leaf clusters; lump(a) = how far the outline goes out at angle a (1 = the oval)
  function crown(b, cx, cy, rx, ry, P, seed, n) {
    const inO = (x, y, k) => { const a = (x - cx) / rx, e = (y - cy) / ry, w = 1 + (noise(Math.atan2(e, a) * 1.6 + 9, seed, 131) - 0.5) * 0.28; return a * a + e * e <= w * w * k; };
    for (let y = Math.floor(cy - ry - 3); y <= cy + ry + 3; y++) for (let x = Math.floor(cx - rx - 3); x <= cx + rx + 3; x++) if (inO(x, y, 0.84)) dot(b, x, y, P[hash(x, y, 132) < 0.75 ? 0 : 1]);
    const L = []; for (let k = 0; k < n * 4 && L.length < n; k++) { const x = cx + (hash(k, seed, 133) * 2 - 1) * rx, y = cy + (hash(k, seed, 134) * 2 - 1) * ry; if (inO(x, y, 0.86) && !L.some(q => Math.abs(q[0] - x) < 3.4 && Math.abs(q[1] - y) < 2.6)) L.push([x, y, hash(k, seed, 135)]); }
    L.sort((p, q) => p[1] - q[1]);
    for (const [x, y, r] of L) { // the lower clusters lie over the upper ones; each is lit on its upper left
      const a = (x - cx) / rx, e = (y - cy) / ry, lit = -(a * 0.75 + e * 0.8) + (r - 0.5) * 0.7, base = lit > 0.55 ? 3 : lit > 0 ? 2 : lit > -0.6 ? 1 : 0, g = LEAF[Math.floor(r * 2.99)], fl = r * 10 % 1 < 0.35;
      g.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const ch = row[fl ? row.length - 1 - i : i]; if (ch !== '.') dot(b, Math.round(x) + i - (row.length >> 1), Math.round(y) + j - 3, P[base + (ch === 'c' ? 2 : ch === 'b' ? 1 : 0)]); } });
    }
  }
  const shade = (b, cx, cy, rx, ry) => PX.ellipse(b, cx, cy, rx, ry, (x, y) => PX.get(b, x, y) ? null : SHADOW);
  const BARK = cols(['#2c170c', '#4e2c16', '#754822', '#9c6a36']);
  function trunk(b, x, y0, y1, w) { for (let y = y0; y <= y1; y++) { const root = Math.max(0, y - y1 + 3), k = w + root * 2; for (let i = 0; i < k; i++) { const q = i / k; if (root > 1 && hash(i, y, 141) < 0.2) continue; dot(b, x - (k >> 1) + i, y, BARK[hash(i, y >> 1, 142) < 0.2 ? 0 : q < 0.35 ? 3 : q < 0.65 ? 2 : 1]); } } }
  // ---- pines: a crooked red trunk and flat cushions of needles, like a cloud on every branch ----
  const PINE = [['#0f2418', '#17361f', '#235028', '#367034', '#5a9440', '#8fbc56'], ['#10261c', '#193a28', '#265532', '#3a753a', '#5f9a48', '#98c060'], ['#122414', '#1e3a18', '#2e5620', '#447628', '#6d9c38', '#a2c252']].map(cols), REDB = cols(['#3a160e', '#6a2c18', '#9a4826', '#c26a38', '#e09458']);
  function cushion(b, cx, cy, rx, ry, P, seed) {
    const n = Math.max(3, Math.round(rx / 2.3)), L = []; // small puffs: a row on top, a wider row below it, then a few in front
    for (let k = 0; k < n; k++) { const q = n === 1 ? 0 : k / (n - 1) * 2 - 1; L.push([cx + q * rx * 0.88, cy + 0.6 + (hash(k, seed, 201) - 0.5), 2.5, -1]); }
    for (let k = 0; k < n - 1; k++) { const q = (k + 0.5) / (n - 1) * 2 - 1; L.push([cx + q * rx * 0.74, cy - ry * 0.7 * (1 - q * q * 0.7) + (hash(k, seed, 202) - 0.5), 2.9, 0]); }
    for (let i = Math.floor(-rx); i <= rx; i++) { const d = Math.round(ry * 0.55 * Math.sqrt(1 - i * i / rx / rx) + hash(i, seed, 203) * 1.6); for (let j = 0; j <= d; j++) dot(b, Math.round(cx + i), Math.round(cy + 1 + j), P[j === d ? 0 : hash(i, j, 204 + seed) < 0.3 ? 2 : 1]); }
    for (const [x, y, r, o] of L) for (let j = -3; j <= 3; j++) for (let i = -4; i <= 4; i++) {
      const a = i / (r + 0.9), e = j / r; if (a * a + e * e > 1) continue; const g = (x + i - cx) / rx;
      const k = -a * 0.45 - e * 0.95 - g * 0.35 + (hash(Math.round(x) + i, Math.round(y) + j, 205 + seed) - 0.5) * 0.75 + o * 0.35 + 0.15; // needles: speckled, light on top
      dot(b, Math.round(x) + i, Math.round(y) + j, P[k > 1 ? 5 : k > 0.5 ? 4 : k > 0 ? 3 : k > -0.55 ? 2 : 1]);
    }
  }
  // a limb through points [x, y, width], lit on its left, with bark scales
  function limb(b, pts) { for (let s = 0; s + 1 < pts.length; s++) { const [x0, y0, w0] = pts[s], [x1, y1, w1] = pts[s + 1], n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) * 2; for (let k = 0; k <= n; k++) { const q = k / n, x = x0 + (x1 - x0) * q, y = Math.round(y0 + (y1 - y0) * q), w = Math.max(1, Math.round(w0 + (w1 - w0) * q)), X = Math.round(x - w / 2); for (let i = 0; i < w; i++) { const c = w === 1 ? 2 : i === 0 ? 4 : i < w * 0.5 ? 3 : i < w - 1 ? 2 : 1; dot(b, X + i, y, REDB[hash(X + i, y >> 1, 206) < 0.22 ? Math.max(0, c - 2) : c]); } } } }
  const PINES = [ // limbs, then cushions [x, y, rx, ry] from the back to the front; the foot is at (26, 55)
    { l: [[[26, 55, 7], [23, 49, 5], [19, 42, 5], [21, 35, 4], [28, 29, 4], [30, 22, 3], [26, 13, 2]], [[20, 37, 2], [14, 31, 2], [10, 28, 1]], [[29, 25, 2], [36, 22, 2], [41, 19, 1]], [[26, 31, 2], [35, 34, 2], [42, 33, 1]]], c: [[26, 9, 10, 4], [41, 18, 8, 3], [11, 25, 9, 3], [42, 32, 6, 3]] },
    { l: [[[26, 55, 7], [30, 49, 5], [34, 42, 5], [31, 35, 4], [23, 29, 4], [21, 21, 3], [26, 13, 2]], [[22, 24, 2], [15, 21, 2], [11, 18, 1]], [[32, 37, 2], [39, 31, 2], [43, 28, 1]], [[25, 31, 2], [17, 35, 2], [10, 34, 1]]], c: [[27, 9, 11, 4], [12, 17, 8, 3], [42, 26, 8, 3], [10, 33, 6, 3]] },
    { l: [[[26, 55, 7], [21, 48, 5], [16, 41, 5], [17, 34, 4], [25, 28, 4], [34, 22, 3], [38, 14, 2]], [[17, 36, 2], [11, 31, 2], [8, 29, 1]], [[24, 29, 2], [20, 22, 2], [17, 17, 1]], [[31, 24, 2], [39, 27, 2], [44, 27, 1]]], c: [[37, 10, 10, 4], [17, 15, 9, 3], [9, 27, 7, 3], [44, 26, 7, 3]] }];
  const YOUNG = [{ l: [[[14, 33, 4], [13, 28, 3], [15, 22, 3], [14, 15, 2], [15, 8, 1]]], c: [[15, 7, 6, 4], [10, 13, 7, 3], [20, 17, 7, 3], [11, 22, 7, 3]] }, { l: [[[14, 33, 4], [16, 27, 3], [13, 21, 3], [15, 14, 2], [13, 8, 1]]], c: [[13, 7, 6, 4], [19, 13, 7, 3], [9, 18, 7, 3], [18, 23, 7, 3]] }, { l: [[[14, 33, 4], [12, 27, 3], [14, 20, 3], [18, 14, 2], [17, 9, 1]]], c: [[17, 8, 7, 4], [9, 15, 7, 3], [20, 19, 6, 3]] }];

  // ---- village things, by hand ----
  const POSTS = [[ // the man: black winged hat, bulging eyes, teeth, beard
    '...HHHHH...', '..HhhHHHH..', '..HhHHHHH..', '.HHhHHHHHH.', 'HHHHHHHHHHH', '.wwmmmmmdd.', '.kkkwmkkkd.', 'wkeekmkeekd', 'weekewekeed', 'wkeekmkeekd', '.wmwwwddmd.', '.wmwwwwdmd.', '.wmwwwddmd.', '.wwddddmmd.', 'wkkkkkkkkkd', 'wktettetekd', 'wkrrrrrrrkd', '.wktettekd.', '.wmkkkkkmd.', '..wmbbbmd..', '..wbbbbbd..', '..wmbbbmd..', '..wmmbmmd..', '..wkkkkmd..', '..wmmkmmd..', '..wmkkkmd..', '..wmkmkmd..', '..wmmkmmd..', '..wmkkkkd..', '..wmmkmmd..', '..wmkmkmd..', '..wmmmmmd..', '.dwmmmmmdd.'], [ // the woman: parted hair with a pin, red dots on the cheeks
    '...HHHHH...', '..HhHkHHH..', '.HhHHkHHHH.', 'yHHHwmmHHHy', '.HHwwmmmHH.', '.HwkkmkkmH.', '.wkeekeekd.', '.weekwekedd', '.wkeekeekd.', '.wmwwwddmd.', '.rmwwwwdrd.', 'rrrmddddrrr', '.rmmmmmmrd.', '.wkkkkkkkd.', '.wktettekd.', '.wmkrrrkmd.', '.wmmkkkmmd.', '..wmmmmmd..', '..wmkkkmd..', '..wmmkmmd..', '..wkkkkkd..', '..wmkmkmd..', '..wmmkmmd..', '..wmkkkmd..', '..wmkmmmd..', '..wmkkkmd..', '..wmmmmmd..', '.dwmmmmmdd.']];
  const WOOD = [{ w: '#e0b070', m: '#b98248', d: '#7c4e28' }, { w: '#d29a62', m: '#a86c3c', d: '#6c4020' }, { w: '#c8b088', m: '#9a8260', d: '#62503a' }], FACE = { H: '#2a2428', h: '#5c5460', e: '#f6efdc', k: '#33190f', t: '#f6efdc', r: '#c8382a', b: '#4a3224', y: '#e8c050' };
  const DUCK = ['.........ww..', '........wkww.', '........wwwyy', 'ww.....www...', '.wwwwwwwww...', '.mwwmmwwwm...', '..mwwwwmm....', '...dmmmd.....'];
  function jangseung(v) { const b = buf(36, 42), A = { ...FACE, ...WOOD[v] }, B = { ...FACE, ...WOOD[(v + 1) % 3] }; PX.grid(b, 19, v === 1 ? 7 : 10, POSTS[1], B); PX.grid(b, 3, 4, POSTS[0], A); for (const [i, j] of [[-2, 2], [-1, 2], [0, 2], [-2, 3], [-1, 3], [0, 3], [10, 2], [11, 2], [12, 2], [10, 3], [11, 3], [12, 3]]) dot(b, 3 + i, 4 + j, col(j === 2 ? FACE.h : FACE.H)); /* the wings of his official's hat */ for (let i = 2; i < 32; i++) if (hash(i, v, 211) < 0.5) for (let k = 0; k < 1 + hash(i, v, 212) * 3; k++) if (PX.get(b, i, 37 - k)) dot(b, i, 37 - k, LONG[1][k ? 2 : 1]); const r = PX.outline(b); shade(r, 20, 37, 14, 3.4); return { pic: r, ax: 16, ay: 37 }; }
  function sotdae(v) {
    const b = buf(30, 48), P = { w: '#d8b078', m: '#a87844', d: '#6a4424', k: '#24140c', y: '#e0a03c' }, pole = (x, y0, y1, lean) => { for (let y = y0; y <= y1; y++) { const X = x + Math.round(lean * Math.sin((y - y0) / 7)); dot(b, X, y, col('#c89a62')); dot(b, X + 1, y, col(hash(x, y, 213) < 0.2 ? '#4a2c18' : '#85572f')); } };
    pole(12, 9, 44, 0.6); PX.grid(b, v === 1 ? 6 : 7, 2, v === 1 ? DUCK.map(r => [...r].reverse().join('')) : DUCK, P);
    if (v === 2) { pole(21, 21, 42, 0.5); PX.grid(b, 16, 14, DUCK, P); }
    for (const [x, c] of [[11, 0], [10, 2], [14, 1]]) for (let k = 0; k < 4; k++) dot(b, x, 15 + k + c, col(['#c8382a', '#e8dcc0', '#3a62a8'][c])); // rags tied on
    for (const x of [10, 11, 14, 15]) dot(b, x, 44 - (x & 1), LONG[1][2]); const r = PX.outline(b); shade(r, 16, 44, 9, 2.6); return { pic: r, ax: 12, ay: 44 };
  }
  const STONE = cols(['#4a453c', '#6c6658', '#938b78', '#b9b098', '#dcd4ba']);
  function doltap(v) {
    const b = buf(36, 40), n = [6, 5, 6][v], BROWN = cols(['#5c4c3a', '#84705a', '#a8927a', '#c8b498']); let y = 34;
    PX.poly(b, [[5, 36], [13, 12], [19, 12], [27, 36]], STONE[0]);
    for (let r = 0; r < n; r++) { const half = 13.5 - r * (v === 1 ? 2.1 : 1.95) + (hash(r, v, 226) - 0.5) * 1.6, h = 3.3 - r * 0.2, m = Math.max(2, Math.round(half / 3.1 + (hash(r, v, 227) - 0.5))); for (let i = 0; i < m; i++) { const q = i / (m - 1) * 2 - 1, rx = clamp(half / m * (0.85 + hash(i, r, 221 + v) * 0.5), 2, 4.6), x = Math.round(16 + q * (half - rx * 0.8)), yy = Math.round(y - q * q * 1.2 + (hash(i, r, 222 + v) - 0.5) * 2), ry = h * (0.75 + hash(i, r, 228 + v) * 0.4); PX.ellipse(b, x, yy, rx + 0.8, ry + 0.8, STONE[0]); PX.ball(b, x, yy, rx, ry, hash(i, r, 223 + v) < 0.25 ? BROWN : STONE.slice(1), { bias: -0.06 - q * 0.12 }); } y -= h * 1.5; }
    PX.ellipse(b, 16, Math.round(y), 2.4, 3.4, STONE[0]); PX.ball(b, 16, Math.round(y), 1.8, 2.8, STONE.slice(1)); // the pointed stone on top
    for (let i = 4; i < 29; i++) if (hash(i, v, 224) < 0.4) for (let k = 0; k < 1 + hash(i, v, 225) * 3; k++) dot(b, i, 37 - k, LONG[1][k ? 2 : 1]);
    const r = PX.outline(b); shade(r, 20, 36, 14, 3.6); return { pic: r, ax: 16, ay: 36 };
  }
  // a low field-stone wall, one tile long. v 0 = runs down to the right (along x), 1 = down to the left (along y), 2 = like 0 but broken
  function stoneWall(v) {
    const b = buf(44, 38), t = rockTone(), left = v === 1, P = left ? STONE.map(c => mul(c, 0.8)) : STONE, E = left ? STONE : STONE.map(c => mul(c, 0.72)), N = 26;
    for (let d = 5; d >= 0; d--) for (let i = 0; i < N; i++) { // six slices from the back to the front: cap stones on top, the last column of each slice makes the end face
      const e = 14 + (i >> 1) - (d >> 1), top = (v === 2 ? [0, 0, 0, 1, 1, 3, 5, 6, 6, 5, 4, 2, 1][i >> 1] : 0) + (hash(i >> 2, v, 231) < 0.5 ? 1 : 0), X = left ? 36 - i - d : 5 + i + d;
      for (let j = top; j < 13; j++) { const q = j - top, joint = hash(i, 7, 235) < 0.1 || i % 6 === 5; let k = d ? (q < 2 ? (joint || (d === 3 && hash(i >> 2, 3, 236) < 0.6) ? 2 : 4) : t[(j + 20) * 100 + d + 40]) : q === 0 ? 4 : t[(j + 20) * 100 + i + 30 + v * 9]; if (j > 10) k = Math.max(0, k - 1); dot(b, X, e + j - 4, (d && q > 1 ? E : P)[k]); }
      if (!d && hash(i, v, 233) < 0.5) { dot(b, X, e + 9, LONG[1][1]); dot(b, X, e + 8, LONG[1][2]); if (hash(i, v, 234) < 0.4) dot(b, X, e + 7, LONG[1][3]); }
    }
    const r = PX.outline(b); for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const X = (left ? 36 - i : 5 + i) + 2, Y = 23 + (i >> 1) + k; if (!PX.get(r, X, Y)) dot(r, X, Y, SHADOW); } return { pic: r, ax: 20, ay: 27 };
  }
  // a thatched cottage for the far scenery
  const cottage = v => once('C' + v, () => {
    const b = buf(86, 66), clay = cols(['#a88a5c', '#c8a874', '#dcc090']), dark = cols(['#765c3e', '#8f7450', '#a5895f']), post = col('#4a2c1a'), base = STONE, F = (x0, n, y0, dy, H, C, side) => { for (let i = 0; i < n; i++) { const y = y0 + Math.floor(i * dy); for (let j = 0; j < H; j++) { const k = hash(x0 + i, j, 241); b.d[(y + j) * 86 + x0 + i] = j > H - 5 ? base[(i + (j & 2) * 2) % 5 === 0 ? 0 : side ? 1 : 3 - (j & 1)] : i % 12 < 2 || j === H - 5 ? post : C[k < 0.15 ? 0 : k < 0.8 ? 1 : 2]; } } };
    F(10, 40, 30, 0.5, 20, clay, 0); F(50, 24, 50, -0.5, 20, dark, 1);
    const door = (x, n, y0, dy, light) => { for (let i = 0; i < n; i++) for (let j = 0; j < 11; j++) { const y = y0 + Math.floor((x + i - (dy > 0 ? 10 : 50)) * dy) + 4 + j; dot(b, x + i, y, i === 0 || i === n - 1 || j === 0 || j === 10 ? post : i % 3 === 0 || j % 3 === 0 ? col(light ? '#9a7448' : '#6e5436') : col(light ? '#f2e6c4' : '#c8b894')); } };
    door(25, 8, 30, 0.5, 1); door(36, 8, 30, 0.5, 1); door(60, 7, 50, -0.5, 0);
    const S = cols(['#6a4a22', '#94702f', '#b8923f', '#d4b258', '#ecd486']), roof = [[3, 33], [5, 27], [12, 17], [21, 9], [30, 6], [44, 5], [56, 9], [67, 17], [76, 27], [80, 35], [78, 38], [66, 45], [54, 51], [49, 52], [44, 50], [28, 43], [12, 37]];
    PX.poly(b, roof, (x, y) => { const hip = 31 + (y - 6) * 0.44 + (y > 30 ? (y - 30) * 0.1 : 0) + 6, right = x > hip, low = right ? 66 - x * 0.5 + 10 : 31 + x * 0.42, d = low - y, str = hash(right ? x + (y >> 2) : x - (y >> 2), y >> 3, 242); let k = (right ? 1.6 : 3.1) + (str - 0.5) * 2 + (y < 12 ? 0.8 : 0); if (Math.abs(x - hip) < 1.2) k += 0.8; if (d < 3) k -= 1.5; return S[clamp(Math.round(k), 0, 4)]; });
    for (const q of [11, 20, 29]) for (let x = 6; x < 78; x++) { const hip = 47, y = Math.round(x < hip ? 6 + q * 0.95 + (x - 30) * 0.42 : 6 + q * 0.95 + 7.1 - (x - hip) * 0.45); if (y > 8 && PX.get(b, x, y) && y < 50 && (x + q) % 4) dot(b, x, y, S[0]); } // rope net
    const r = PX.outline(b); PX.poly(r, [[52, 70], [84, 52], [84, 46], [74, 50]], (x, y) => PX.get(r, x, y) ? null : SHADOW); return r;
  });

  const tree = (kind, variant = 0) => { const v = mod(variant | 0, 3); return once('T' + kind + v, () => {
    let b, ax, ay;
    if (kind === 'jangseung') return jangseung(v); if (kind === 'sotdae') return sotdae(v); if (kind === 'doltap') return doltap(v); if (kind === 'wall') return stoneWall(v);
    if (kind === 'tree') { const T = PINES[v]; b = buf(56, 60); ax = 26; ay = 55; for (const l of T.l) limb(b, l); T.c.forEach((c, k) => cushion(b, c[0], c[1], c[2] + 1.5, c[3] + 1, PINE[v], v * 10 + k)); b = PX.outline(b); shade(b, ax + 5, ay - 1, 15, 4.5); }
    else if (kind === 'small') { const T = YOUNG[v]; b = buf(32, 37); ax = 14; ay = 33; for (const l of T.l) limb(b, l); T.c.forEach((c, k) => cushion(b, c[0], c[1], c[2], c[3], PINE[v], v * 10 + k + 50)); b = PX.outline(b); shade(b, ax + 3, ay - 1, 10, 3.2); }
    else if (kind === 'leafy' || kind === 'persimmon') { b = buf(44, 54); ax = 20; ay = 49; trunk(b, ax, 36, ay, 5); crown(b, ax, [22, 21, 22][v], [14.5, 15.5, 14][v], [18.5, 17, 18][v], GREEN[v], 3 + v, 60);
      if (kind === 'persimmon') for (let k = 0; k < 16; k++) { const x = Math.round(ax + (hash(k, v, 153) * 2 - 1) * 12), y = Math.round(21 + (hash(k, v, 154) * 2 - 1) * 14); if (PX.get(b, x - 1, y - 2) && PX.get(b, x + 2, y + 2)) { PX.rect(b, x - 1, y - 1, 4, 4, GREEN[v][0]); PX.rect(b, x - 1, y, 3, 3, '#e07820'); dot(b, x - 1, y, col('#ffb850')); dot(b, x + 1, y + 2, col('#a84812')); dot(b, x, y - 1, col('#a4b848')); } }
      b = PX.outline(b); shade(b, ax + 5, ay - 1, 15, 5); }
    else if (kind === 'bush') { b = buf(34, 24); ax = 15; ay = 20; crown(b, ax - 3, 13, 8.5, 6.2, GREEN[v], 23 + v, 20); crown(b, ax + 5, 14, 6.5, 5.2, GREEN[v], 33 + v, 14); 
      for (let k = 0; k < 46; k++) { const x = Math.round(4 + hash(k, v, 151) * 23), y = Math.round(6 + hash(k, v, 152) * 11), m = k % 3; if (!PX.get(b, x - 1, y) || !PX.get(b, x + 1, y + 1) || !PX.get(b, x, y - 1)) continue; const P = [['#a83470', '#e0649c', '#f8b0cc'], ['#98306c', '#d858a0', '#f4a0cc'], ['#b04478', '#ec80ac', '#fcd0dc']][v]; dot(b, x, y, col(P[1])); dot(b, x - 1, y, col(P[2])); dot(b, x, y - 1, col(P[2])); dot(b, x + 1, y, col(P[1])); dot(b, x, y + 1, col(P[0])); if (m === 0) dot(b, x + 1, y + 1, col(P[0])); } // azalea flowers
      b = PX.outline(b); shade(b, ax + 3, ay - 1, 13, 3.6); }
    else if (kind === 'stump') {
      b = buf(26, 18); ax = 11; ay = 14;
      PX.grid(b, 3, 3, [['...hhhhhhh....', '.hhjjjjjjjhh..', 'hjjkjjjjkkjjh.', 'hjkjjkkjjkjjh.', 'mhjjkkkkjjhhn.', 'lmhhhjjhhhnno.', 'lmmlmmmnmnono.', 'lmlmmlmnmnnoo.', 'mmlmmnmnonnnoo', 'm.mmn.mnn.no.n'], ['..hhhhhh......', 'hhjjjjjjhh....', 'hjkkjjkjjjh...', 'hjjjkkjjjhn...', 'mhhjjjjhhnn...', 'lmmhhhhnnno...', 'lmlmmnmnono...', 'lmlmmnmmnnoo..', 'm.lmn.mn.ono..'], ['.h..hh........', 'hlhhjjhh.h....', 'hjjjjkjjhnh...', 'mhjkkkjjhnn...', 'lmhhjjhhnno...', 'lmmlhhmnnno...', 'lmlmmnmnnoo...', 'llmmmnmnnonoo.', 'lmm.mn.mnn.no.']][v], { h: '#e0b878', j: '#c8945a', k: '#9c6836', l: '#a87440', m: '#845428', n: '#5e3a1c', o: '#3c2210' });
      b = PX.outline(b); shade(b, ax + 3, ay - 1, 10, 3);
    } else { // rock
      b = buf(32, 24); ax = 14; ay = 20; const S = cols(['#4a4438', '#6a614e', '#8e836a', '#b4a888', '#d6cba8']), K = [[[4, 17], [5, 10], [10, 5], [17, 4], [22, 9], [24, 17], [18, 20], [8, 20]], [[3, 18], [6, 12], [12, 9], [20, 10], [25, 15], [24, 19], [10, 20]], [[6, 19], [6, 9], [9, 3], [14, 3], [17, 8], [22, 12], [23, 18], [15, 20]]][v], c = [[13, 9], [14, 13], [12, 8]][v];
      PX.poly(b, K, (x, y) => { const a = x - c[0], e = y - c[1], f = e < a * 0.25 - 1 ? 4 : a + e * 0.25 < 1.5 ? 3 : 2; return S[clamp(f - (y > 16 ? 1 : 0) - (hash(x, y, 161) < 0.14 ? 1 : 0) + (hash(x >> 1, y, 162) < 0.1 ? 1 : 0) - (Math.abs(a * 0.8 - e + 5 + (noise(x / 3, y / 3, 163) - 0.5) * 4) < 0.6 ? 2 : 0), 0, 4)]; });
      for (let i = 3; i < 26; i++) if (hash(i, v, 164) < 0.5) for (let k = 0; k < 1 + hash(i, v, 165) * 3; k++) if (PX.get(b, i, 19 - k) || k < 2) dot(b, i, 20 - k, LONG[1][k ? 2 : 1]);
      b = PX.outline(b); shade(b, ax + 4, ay - 1, 13, 3.6);
    }
    return { pic: b, ax, ay };
  }); };

  // ---- everything around the board: the same tiles, one big picture, darker and cooler ----
  const paste = (b, s, X, Y) => { const D = b.d, S = s.d, i0 = Math.max(0, -X), i1 = Math.min(s.w, b.w - X); for (let j = Math.max(0, -Y), j1 = Math.min(s.h, b.h - Y); j < j1; j++) for (let i = i0, p = j * s.w + i0, q = (Y + j) * b.w + X + i0; i < i1; i++, p++, q++) { const v = S[p]; if (v) D[q] = v === SHADOW ? (D[q] ? mul(D[q], 0.66) : v) : v; } };
  const river = (x, y) => { const r = y + 5.6 - 1.3 * Math.sin(x * 0.42 + 1); return x > -9 && y < 0 && r > -1 && r < 1; };
  const paddy = (x, y) => y >= 17 && y <= 24 && x >= 2 && x <= 13;
  const outH = (x, y) => river(x, y) ? -2 : y >= 17 && x < 17 ? -1 - ((y - 17) >> 1) : x < -3 && y > 5 && x + y * 0.3 < -0.5 ? 0 : -1;
  // low rounded mountains in the two upper corners: [centre x, foot y, half width, height, 1 = near], far to near
  const HILLS = [[30, 70, 130, 62, 0], [170, 42, 120, 40, 0], [-20, 84, 110, 50, 1], [258, 27, 84, 24, 1], [95, 72, 92, 42, 1], [190, 48, 74, 24, 1], [955, 78, 140, 68, 0], [800, 42, 120, 40, 0], [990, 92, 110, 54, 1], [702, 25, 84, 22, 1], [875, 76, 92, 42, 1], [765, 46, 74, 24, 1]];
  function mountains(b) {
    const far = cols(['#5d7f78', '#6b8d80', '#7c9c88', '#90ac92']), near = cols(['#34573a', '#426a40', '#548048', '#6c9854']), mist = cols(['#9fb6b0', '#a9beb4']);
    for (let x = 0; x < b.w; x++) { const fy = x < 290 ? 66 - x * 0.2 : x > 680 ? 10 + (x - 680) * 0.23 : 0; for (let y = 0; y < fy - 12; y++) b.d[y * b.w + x] = mist[(x + y & 1) && y > 8 ? 1 : 0]; }
    HILLS.forEach(([cx, fy, rx, ry, close], n) => { const P = close ? near : far, soft = P === far; for (let x = Math.max(0, cx - rx); x <= Math.min(b.w - 1, cx + rx); x++) {
      const q = (x - cx) / rx, top = Math.round(fy - ry * Math.pow(Math.cos(q * Math.PI / 2), 1.1) - (noise(x / 14, n, 191) - 0.5) * 7 - (soft ? 0 : hash(x >> 1, n, 195) * 2)), rag = Math.round(noise(x / 5, n, 194) * 5);
      for (let y = Math.max(0, top); y < fy - Math.abs(q) * 8 + rag && y < b.h; y++) { const d = (y - top) / ry, fold = noise(x / 15 - y / 22, y / 26 + n * 7, 192), off = (y >> 1 & 1) * 2, cell = hash(x + off >> 2, y >> 1, 193 + n), lit = ((x + off & 3) < 2 && !(y & 1)) ? 0.45 : -0.2; let k = 1.7 - q * 0.7 - d * 0.8 + (fold - 0.5) * 3.4 + (soft ? (cell - 0.5) * 0.25 : (cell - 0.5) * 0.9 + lit); if (y - top < 2) k += 0.8; b.d[y * b.w + x] = P[clamp(Math.round(k), 0, 3)]; }
    } });
  }
  const PLACES = [[-4.3, 5.2, 0], [13.4, -9.2, 1]]; // the two cottages
  const WALLS = [[-3.2, 7.8, 0], [-2.2, 7.8, 0], [-5.2, 7.8, 0], [15, -7.6, 0], [16, -7.6, 2], [11.6, -7.6, 0], [17, -8.2, 1], [26, 9.4, 0], [27, 9.4, 2]];
  const outPic = (W, H, C, R) => once('O' + W + 'x' + H, () => {
    const b = buf(W, H), put = (p, X, Y) => paste(b, p, X, Y), on = (x, y) => x >= 0 && y >= 0 && x < C && y < R, h = (x, y) => on(x, y) ? 1 : outH(x, y), T = [], add = (x, y, pic, ax, ay) => { const Y = Math.round(88.5 + (x + y) * 12.5) - outH(Math.round(x), Math.round(y)) * STEP; T.push([Y, pic, Math.round(360 + (x - y) * 25) - ax, Y - ay]); };
    for (let s = -12; s < 50; s++) for (let d = -16; d < 27; d++) if (((s + d) & 1) === 0) {
      const x = (s + d) / 2, y = (s - d) / 2; if (on(x, y)) continue;
      const w = river(x, y), p = paddy(x, y), X = gx(x, y), Y = gy(x, y) - h(x, y) * STEP, calm = Y < 95 && (X < 260 || X > 690), dirt = y > 13 && y < 17 ? makeDirt(x, y, false) : null;
      paint(x, y, h, put, { gl: 1, water: w, paddy: p, seed: 77, dirt, plain: calm });
      if (w || p || (dirt && dirtAt(x, y) < 0.4) || (x > 17 && x < 24 && y < 18) || PLACES.some(q => Math.abs(q[0] - x) < 2.1 && Math.abs(q[1] - y) < 2.1) || WALLS.some(q => Math.abs(q[0] - x) < 1.2 && Math.abs(q[1] - y) < 1.2)) continue;
      if (!(x < 0 || y < 0 || y > 16 || x > 25)) continue;
      const foot = X < 345 ? 70 - X * 0.1 : X > 615 ? 40 + (X - 615) * 0.12 : -99; if (Y < foot) continue; // the mountains stand here
      const q = hash(x, y, 171), g = noise(x * 0.45, y * 0.45, 172), v = mod(x + y * 2, 3), jx = (hash(X, Y, 173) - 0.5) * 0.5, jy = (hash(X, Y, 174) - 0.5) * 0.5, set = k => { const t = tree(k, v); add(x + jx, y + jy, t.pic, t.ax, t.ay); };
      if (calm) { if (q < 0.35 && Y > foot + 4) set('small'); continue; }
      if (g > 0.5 && q < 0.75) set(q < 0.5 ? 'tree' : q < 0.66 ? 'small' : 'leafy'); else if (q < 0.05) set('rock'); else if (q < 0.11) set('bush'); else if (q > 0.975) set('stump');
    }
    mountains(b);
    for (const [x, y, v] of PLACES) add(x, y + 1, cottage(0), 48, 62);
    for (const [x, y, v] of WALLS) { const t = tree('wall', v); add(x, y, t.pic, t.ax, t.ay); }
    for (const [x, y, k, v] of [[-2.2, 4.2, 'persimmon', 0], [11, -9.6, 'persimmon', 1], [-6.4, 7, 'doltap', 0], [15.6, 17.6, 'persimmon', 2], [20, 15.1, 'jangseung', 0], [22, 15, 'sotdae', 2]]) { const t = tree(k, v); add(x, y, t.pic, t.ax, t.ay); }
    T.sort((p, q) => p[0] - q[0]); for (const t of T) put(t[1], t[2], t[3]);
    for (let i = 0, D = b.d; i < D.length; i++) { const c = D[i]; D[i] = (0xff000000 | (((c >> 16) & 255) * 0.66) << 16 | (((c >> 8) & 255) * 0.73) << 8 | Math.min(255, (c & 255) * 0.8 + 8)) >>> 0; }
    return b;
  });
  function drawOutside(M, W, H, put) { put(outPic(W, H, M.cols, M.rows), 0, 0); }

  // ---- a test board for previews. opts: shape 'hill' (default), 'bowl', 'mire', 'plain', 'terrace', 'ridge'; seed; trees: false; count: gets the number of pictures ----
  function mock(opts = {}) {
    const k = opts.shape || 'hill', hs = (x, y) => {
      if (k === 'plain') return 1; if (k === 'mire') return (x * 5 + y * 3) % 7 < 2 && x > 2 && x < 21 ? 0 : 1; if (k === 'terrace') return Math.max(0, 3 - Math.floor(Math.abs(x - 11.5) / 2.6));
      if (k === 'bowl') { const d = Math.hypot((x - 11.5) / 1.6, y - 6.5); return d < 3 ? 0 : d > 6 ? 2 : 1; } if (k === 'ridge') return Math.abs(x - 11.5) < 1 && y !== 3 && y !== 7 && y !== 10 ? 2 + (y % 4 === 1 ? 1 : 0) : 1;
      if ((y >= 11 && x >= 4 && x <= 19) || (y === 10 && x >= 6 && x <= 17)) return 0; const d = Math.hypot(x - 11.5, (y - 6) * 1.2); return d <= 1.6 ? 3 : d <= 3.4 ? 2 : 1;
    };
    const M = { cols: 24, rows: 14, h: hs, owner: () => -1, field: () => false, house: (x, y) => POTS.some(p => p[0] === x && p[1] === y), seed: opts.seed || 1 }, b = buf(970, 574), used = new Set(), put = (p, X, Y) => { used.add(p); paste(b, p, X, Y); };
    drawOutside(M, 970, 574, put);
    for (let s = 0; s < 37; s++) for (let x = Math.max(0, s - 13); x <= Math.min(23, s); x++) drawTile(x, s - x, M, put);
    if (opts.trees !== false) for (const [x, y, t, v] of [[7, 0, 'tree', 0], [9, 1, 'small', 1], [17, 0, 'tree', 1], [20, 0, 'bush', 1], [0, 6, 'tree', 2], [4, 6, 'bush', 2], [3, 8, 'rock', 0], [6, 7, 'stump', 0], [18, 7, 'tree', 0], [19, 6, 'small', 0], [20, 8, 'rock', 1], [23, 7, 'tree', 2], [5, 13, 'small', 2], [20, 13, 'tree', 1], [2, 13, 'bush', 0], [14, 5, 'stump', 1], [3, 2, 'jangseung', 0], [20, 4, 'jangseung', 1], [3, 5, 'sotdae', 0], [19, 9, 'sotdae', 2], [8, 7, 'doltap', 0], [13, 2, 'doltap', 1], [5, 1, 'wall', 0], [6, 1, 'wall', 2], [20, 10, 'wall', 1], [20, 9, 'wall', 1]].sort((p, q) => p[0] + p[1] - q[0] - q[1])) { const q = tree(t, v); paste(b, q.pic, gx(x, y) - q.ax, gy(x, y) - hs(x, y) * STEP - q.ay); }
    if (opts.count) opts.count(used.size);
    return b;
  }
  return { drawTile, drawOutside, tree, mock };
})();
