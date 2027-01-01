'use strict';
// Pixel art for ?art=people (old Korean folk fantasy): thatched and tiled houses, houses being built, the great iron rice cauldron
// (barracks), rice paddies, rice and army flags. Side 0 = the blue village (neat), side 1 = the dokkaebi goblins' village (crooked, red).
// Buildings are drawn by a tiny iso painter: walls are flat faces and roofs, jars and pots are solids in a small world (x runs
// right-down, y runs left-down, z up; the tile is 25 x 25 and screen = (x - y, (x + y) / 2 - z)), painted pixel by pixel with a depth
// test, so edges keep the 2:1 slope and parts overlap rightly. Small things (cloth, clubs, faces, flowers) are hand-placed pixels.
// Everything is made on first use and kept: the same arguments give the SAME object. Needs src/px.js.
const PeopleBuild = (() => {
  const H = PX.hash, MEMO = new Map(), abs = Math.abs, fl = Math.floor;
  const memo = (k, fn) => { let v = MEMO.get(k); if (!v) MEMO.set(k, v = fn()); return v; };
  // ---------- colours (dark -> light) ----------
  const TILE = [['#131b36', '#21325c', '#31508c', '#4673b8', '#729cd8', '#aecbf2'], ['#2a0e10', '#501c1a', '#7c3022', '#a8482e', '#d07444', '#f0ac78']];
  const TEAM = [['#1b2c6a', '#2c50b4', '#4f86e8', '#a8ccfc'], ['#5a0e16', '#a81f20', '#e0452e', '#fa9c6c']];
  const STRAW = [['#5a3c1a', '#8a6226', '#b88a36', '#dcb250', '#f2d47c', '#fdeeb0'], ['#46301c', '#6e4e28', '#967038', '#b89048', '#d4b068', '#ead096']];
  const WOOD = ['#2e1a14', '#4a2a1a', '#6c4226', '#925f36', '#b98450', '#dcae78'], STONE = ['#45424a', '#68646a', '#8c8884', '#aea89c', '#cec6b4', '#ebe4d2'];
  const CLAY = ['#5c3820', '#8a5a30', '#b47c44', '#d29c5c', '#e8bc80', '#f6d8a4'], IRON = ['#08080f', '#14141e', '#22232f', '#363948', '#565b70', '#8a92a8', '#d0d8e8'], ONGGI = ['#1e0e0c', '#3a1c14', '#5c2e1c', '#844628', '#b06c40', '#e8b488'];
  const WHITE = ['#9a8868', '#c8b68e', '#e6d8b4', '#f6ecd2', '#fffaea'], BONE = ['#6a5440', '#a48c68', '#d8c49a', '#f8eed6'], GOLD = ['#7a4c14', '#b87c1e', '#e8b438', '#fce88c'];
  const PAPER = ['#f4e6c0', '#dcc698', '#8a6038', '#6e4a2c'], PSET = new Set(PAPER.map(PX.col)), INK = '#1c1016';
  // ---------- the iso painter ----------
  const scene = (w, h, ox, oy, warp) => ({ w, h, ox, oy, warp, p: PX.buf(w, h), z: new Float32Array(w * h).fill(-1e9) });
  const copy = s => Object.assign({}, s, { p: PX.clone(s.p), z: s.z.slice() });
  const proj = (s, x, y, z) => { let X = x - y, Y = (x + y) / 2 - z; if (s.warp) { const [a, b] = s.warp(X, Y); X += X - a; Y += Y - b; } return [Math.round(s.ox + X - 0.5), Math.round(s.oy + Y - 0.5)]; };
  const at = (s, i, j) => { const X = i - s.ox + 0.5, Y = j - s.oy + 0.5; return s.warp ? s.warp(X, Y) : [X, Y]; };
  // a face: corner O, sides U and V (world vectors per unit), sizes ul x vl; fn(u, v, px, py) -> colour or null
  const face = (s, O, U, V, ul, vl, fn) => {
    const ux = U[0] - U[1], uy = (U[0] + U[1]) / 2 - U[2], vx = V[0] - V[1], vy = (V[0] + V[1]) / 2 - V[2], det = ux * vy - uy * vx; if (abs(det) < 1e-6) return;
    const o0 = O[0] - O[1], o1 = (O[0] + O[1]) / 2 - O[2];
    for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { let [X, Y] = at(s, i, j); X -= o0; Y -= o1;
      const u = (X * vy - Y * vx) / det, v = (ux * Y - uy * X) / det; if (u < 0 || v < 0 || u >= ul || v >= vl) continue;
      const d = O[0] + O[1] + O[2] + u * (U[0] + U[1] + U[2]) + v * (V[0] + V[1] + V[2]), k = j * s.w + i; if (d < s.z[k] - 0.01) continue;
      const c = fn(u, v, i, j); if (c) { s.p.d[k] = PX.col(c); s.z[k] = d; } } };
  // a solid: B = [x0, x1, y0, y1, z0, z1], ins(x, y, z) -> inside?, c(x, y, z, i, j) -> colour. Looks along the (1, 1, 1) view line
  const solid = (s, B, ins, c) => { for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const [X, Y] = at(s, i, j), x = Y + X / 2, y = Y - X / 2; let t = Math.min(B[1] - x, B[3] - y, B[5]); const end = Math.max(B[0] - x, B[2] - y, B[4]);
    for (; t > end; t -= 0.3) if (ins(x + t, y + t, t)) { let a = t, b = t + 0.3; for (let n = 0; n < 5; n++) { const m = (a + b) / 2; if (ins(x + m, y + m, m)) a = m; else b = m; } const d = x + y + 3 * a, k = j * s.w + i; if (d >= s.z[k] - 0.01) { const q = c(x + a, y + a, a, i, j); if (q) { s.p.d[k] = PX.col(q); s.z[k] = d; } } break; } } };
  // a round body standing at (cx, cy): rad(z) for z0..z1, lit from the upper left. o.paint(ang, z, k) may repaint; o.tilt leans it
  const LT = [-0.3, 0.6, 0.74];
  const turned = (s, cx, cy, z0, z1, rad, ramp, o = {}) => { let m = 0; for (let z = z0; z <= z1; z += 0.5) m = Math.max(m, rad(z)); solid(s, [cx - m, cx + m, cy - m, cy + m, z0, z1], (x, y, z) => { const r = rad(z); return (x - cx) ** 2 + (y - cy) ** 2 <= r * r; }, (x, y, z) => {
    const X = x - cx, Y = y - cy, r = Math.hypot(X, Y) || 1e-6, sl = z > z1 - 0.35 ? 9 : (rad(Math.max(z0, z - 0.4)) - rad(Math.min(z1, z + 0.4))) / 0.8; let nx = X / r, ny = Y / r, nz = sl; const n = Math.hypot(nx, ny, nz); nx /= n; ny /= n; nz /= n;
    const l = nx * LT[0] + ny * LT[1] + nz * LT[2]; let k = Math.max(0, Math.min(ramp.length - 1, fl((l * 0.56 + 0.4 + (o.bias || 0)) * ramp.length))); if (o.shine !== 0 && l > 0.93 && ramp.length > 5) k = ramp.length - 1; const q = o.paint && o.paint(x - cx, y - cy, z, k, l); return q || ramp[k]; }); };
  // walls: u runs left to right on screen, v up from z0
  const wallL = (s, x0, x1, y, z0, h, fn) => face(s, [x0, y, z0], [1, 0, 0], [0, 0, 1], x1 - x0, h, fn);
  const wallR = (s, x, y0, y1, z0, h, fn) => face(s, [x, y1, z0], [0, -1, 0], [0, 0, 1], y1 - y0, h, fn);
  const F = c => typeof c === 'function' ? c : () => c;
  const box = (s, x0, x1, y0, y1, z0, z1, l, r, t) => { wallL(s, x0, x1, y1, z0, z1 - z0, F(l)); wallR(s, x1, y0, y1, z0, z1 - z0, F(r)); face(s, [x0, y0, z1], [1, 0, 0], [0, 1, 0], x1 - x0, y1 - y0, F(t)); };
  const beam = (s, x0, x1, y0, y1, z0, z1, w = WOOD) => box(s, x0, x1, y0, y1, z0, z1, w[3], w[1], w[4]);
  // a hand-drawn grid standing at a world point: (gx, gy) is the grid pixel on the point
  const stamp = (s, x, y, z, gx, gy, rows, pal, near = 0) => { let [X, Y] = proj(s, x, y, z); X -= gx; Y -= gy; const d = x + y + z + near; rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[i]]; if (!c) continue; const a = X + i, b = Y + j; if (a < 0 || b < 0 || a >= s.w || b >= s.h) continue; const k = b * s.w + a; if (d >= s.z[k]) { s.p.d[k] = PX.col(c); s.z[k] = d; } } }); };
  // dark line on whatever lies well behind its neighbour: the inner outlines
  const edges = (s, lim = 3.4) => { const r = s.p.d.slice(); for (let j = 1; j < s.h - 1; j++) for (let i = 1; i < s.w - 1; i++) { const k = j * s.w + i; if (!s.p.d[k]) continue; const m = Math.max(s.z[k - 1], s.z[k + 1], s.z[k - s.w], s.z[k + s.w]); const e = m - s.z[k]; if (e > lim) r[k] = e < 9 ? PX.mul(s.p.d[k], 0.66) : PX.mix(PX.mul(s.p.d[k], 0.34), INK, 0.3); } s.p.d = r; };
  const diamond = (b, ox, oy, x0, x1, y0, y1, fn) => { for (let j = 0; j < b.h; j++) for (let i = 0; i < b.w; i++) { const X = i - ox + 0.5, Y = j - oy + 0.5, x = Y + X / 2, y = Y - X / 2; if (x >= x0 && x < x1 && y >= y0 && y < y1) { const c = fn(x, y, i, j); if (c) b.d[j * b.w + i] = PX.col(c); } } };
  const shade = (b, ox, oy, rects) => rects.forEach(r => diamond(b, ox, oy, r[0], r[1], r[2], r[3], (x, y, i, j) => b.d[j * b.w + i] ? 0 : PX.SHADOW));
  const topOf = b => { for (let i = 0; i < b.d.length; i++) if (b.d[i] && b.d[i] !== PX.SHADOW) return (i / b.w) | 0; return 0; };
  // paper door and window pixels -> small exact rectangles for the game to light up
  const paperRects = b => { const o = []; let open = new Map(); for (let x = 0; x < b.w; x++) { const now = new Map(); for (let y = 0; y < b.h; y++) { if (!PSET.has(b.d[y * b.w + x])) continue; const y0 = y; while (y + 1 < b.h && PSET.has(b.d[(y + 1) * b.w + x])) y++; if (y - y0 < 1) continue; const k = y0 + ':' + (y - y0 + 1), q = open.get(k); if (q) { q[2]++; now.set(k, q); } else { const n = [x, y0, 1, y - y0 + 1]; o.push(n); now.set(k, n); } } open = now; } return o; };
  // houses stand back behind the people: 15-20% less colour, softer darks and no bright whites
  const calm = b => PX.map(b, c => { if (c === PX.SHADOW) return c; let R = (c >> 16) & 255, G = (c >> 8) & 255, B = c & 255; const g = R * 0.3 + G * 0.59 + B * 0.11, f = v => { v = g + (v - g) * 0.84; v = 9 + v * 0.9; return v > 176 ? 176 + (v - 176) * 0.55 : v; }; return (fl(f(R)) << 16) | (fl(f(G)) << 8) | fl(f(B)) | 0; });
  const finish = (s, shadows, late) => { edges(s); const p = PX.outline(s.p); if (late) { s.p = p; late(s); } shade(p, s.ox, s.oy, shadows); return { pic: p, ax: s.ox, ay: s.oy, top: topOf(p), windows: paperRects(p) }; };
  // ---------- roofs ----------
  // giwa: a hip-and-gable tiled roof. half sizes A (along) x B (across), ridge half length gx, eaves height z, rise R. o.swap turns it
  const giwa = (s, cx, cy, A, B, gx, z, R, side, o = {}) => {
    const T = TILE[side], sw = o.swap, seed = o.seed || 1, up = o.up === undefined ? 1.6 : o.up, th = 1.7, prof = d => { const t = Math.max(0, d) / B; return R * (0.62 * t + 0.38 * t * t); };
    const rl = (a, b) => up * (abs(a) / A) ** 3 * (abs(b) / B) ** 3 + up * 0.8 * Math.min(1, abs(a) / gx) ** 3 * (1 - abs(b) / B);
    const base = (a, b) => z + prof(abs(a) < gx ? B - abs(b) : Math.min(B - abs(b), A - abs(a))) + rl(a, b);
    const hip = (a, b) => abs(a) >= gx && abs((B - abs(b)) - (A - abs(a))) < 0.75, rid = (a, b) => abs(b) < 1 && abs(a) < gx + 0.7, rake = (a, b) => abs(a) > gx - 1.3 && abs(a) < gx;
    const f = (a, b) => rid(a, b) ? z + prof(B) + 1.7 + up * 0.8 * (abs(a) / gx) ** 3 : base(a, b) + (hip(a, b) ? 0.9 : rake(a, b) ? 0.7 : 0);
    const L = (x, y) => sw ? [y - cy, x - cx] : [x - cx, y - cy];
    const C = (x, y, h) => { const [a, b] = L(x, y), e = Math.max(abs(a) - A, abs(b) - B), drop = f(a, b) - h, frontB = abs(a) < gx || B - abs(b) < A - abs(a), lit = frontB ? !sw : !!sw, al = frontB ? a : b, dn = frontB ? B - abs(b) : A - abs(a), rib = ((al + 60) / 3) % 1, tl = fl((al + 60) / 3), D = lit ? 0 : -1, pick = k => T[Math.max(0, Math.min(5, k + D))];
      if (e > -0.3 && drop > 0.25 && o.rim && drop > 1.1) return o.rim(al, lit); if (e > -0.3 && drop > 0.25) return rib < 0.67 ? (drop < 1.1 ? pick(4) : pick(1)) : T[0]; // round end tiles along the eaves
      if (rid(a, b)) return abs(a) > gx - 0.2 && drop > 0.3 ? (drop < 1.2 ? T[3] : WHITE[sw ? 2 : 1]) : drop > 0.9 ? (sw ? '#b8b0a0' : '#dcd4c0') : T[fl(a + 40) % 3 === 0 ? 2 : sw ? 3 : 4];
      if (abs(a) < gx + 0.4 && abs(a) > gx - 0.5 && drop > 1) { const q = B - abs(b); return o.gab ? o.gab(b, h - z, drop) : drop < 1.9 ? WOOD[sw ? 2 : 1] : sw ? WHITE[3] : WHITE[2]; }
      if (hip(a, b)) return T[fl(dn) % 3 === 0 ? 3 : 4]; if (rake(a, b)) return T[fl(dn * 1.1) % 3 === 0 ? 2 : 4];
      const n = H(tl, fl(dn / 2.6), seed), cut = (dn / 2.6) % 1; if (o.patch) { const q = o.patch(a, b, n); if (q) return q; }
      if (rib >= 0.67) return pick(1); if (rib < 0.34) return pick(cut > 0.72 ? 3 : 4); return pick(cut > 0.72 ? 2 : n < 0.1 ? 2 : 3); };
    const hx = sw ? B : A, hy = sw ? A : B;
    solid(s, [cx - hx, cx + hx, cy - hy, cy + hy, z - 1, z + R + 6], (x, y, h) => { const [a, b] = L(x, y); if (abs(a) > gx - 0.1 && rid(a, b) && h > base(a, b)) return h <= f(a, b) && h > f(a, b) - 2.6; return h <= f(a, b) && h >= z + rl(a, b) * 0.9 - th + (B - Math.max(abs(b), abs(a) - A + B)) * 0.12; }, C);
    return { top: z + R + 1.7, gx, end: z + prof(B) + 1.7 + up * 0.8 };
  };
  // choga: soft straw roof with a plaited ridge and a rope net
  const choga = (s, cx, cy, A, B, z, R, side, o = {}) => { const T = STRAW[o.old ? 1 : side], seed = o.seed || 1, sw = o.swap, L = (x, y) => sw ? [y - cy, x - cx] : [x - cx, y - cy], core = (A - B) + 1.5, lump = o.old ? 0.9 : 0;
    const q = (a, b) => { const e = Math.max(0, abs(a) - core) / (A - core); return (e ** 2.1 + (abs(b) / B) ** 2.1) ** (1 / 2.1); }, rdg = (a, b) => abs(b) < 1.3 && abs(a) < core + 1.5, f = (a, b) => { const k = q(a, b); return k > 1 ? -1 : z + R * (1 - 0.45 * k - 0.55 * k * k * k) + (rdg(a, b) ? 1 : 0) + lump * Math.sin(a * 0.8 + 1) * (1 - k); };
    const hx = sw ? B : A, hy = sw ? A : B, th = o.th || 2.8;
    solid(s, [cx - hx, cx + hx, cy - hy, cy + hy, z - th, z + R + 2.5], (x, y, h) => { const [a, b] = L(x, y); if (o.hole && o.hole(a, b)) return false; return h <= f(a, b) && h >= z - th + (1 - q(a, b)) * 5; }, (x, y, h) => { const [a, b] = L(x, y), k = q(a, b), drop = f(a, b) - h, ex = abs(a) <= core ? 0 : Math.atan2(abs(a) - core, abs(b) + 0.01), X = x - cx, Y = y - cy, l = Math.hypot(X / hx, Y / hy) || 1, nx = X / hx / l, ny = Y / hy / l, lit = ny * 0.85 - nx * 0.8;
      const st = abs(a) <= core ? a + 40 : (a > 0 ? core + ex * 7 : -core - ex * 7) + 40, id = fl(st * 1.15) + (b < 0 ? 100 : 0), n = H(id, 2, seed), m = H(id, fl(k * 5 + n), seed + 1); // strand and its place down the slope
      if (k > 0.94 && drop > 0.4) return drop > th - 0.9 ? T[0] : n > 0.66 ? T[lit > 0 ? 2 : 1] : T[lit > 0 ? 3 : 2];
      if (rdg(a, b)) return (fl(a * 0.9 + 60) + (b > 0.2 ? 1 : 0)) & 1 ? T[4] : T[b > 0.2 ? 2 : 3];
      if (o.band && k > 0.74 && k < 0.85) return TEAM[side][(lit > -0.15 ? 2 : 1) + (k < 0.775 && lit > -0.15 ? 1 : 0)];
      if (!o.noNet) { if (abs(k - 0.44) < 0.04) return T[lit > 0 ? 1 : 0]; if (abs(((st + 1) % 4.6) - 2.3) < 0.4 && k > 0.2) return T[lit > 0 ? 2 : 1]; }
      let t = (lit > 0.1 ? 3.5 : lit > -0.5 ? 2.7 : 2) + (1 - k) * 1.1 + (n - 0.5) * 1.3 + (m > 0.82 ? 0.8 : m < 0.14 ? -0.9 : 0); return T[Math.max(1, Math.min(5, fl(t)))]; }); return { top: z + R + 1 }; };
  // ---------- walls ----------
  const stones = (S, seed, k0) => (u, v) => { const row = fl(v / 2.5), uu = u + (row & 1) * 2.5 + 50, c = fl(uu / 5), tu = uu - c * 5, tv = v - row * 2.5, n = H(c, row, seed), k = k0 + (n > 0.7 ? 1 : n < 0.25 ? -1 : 0); return tv < 0.8 || tu < 1 ? S[Math.max(0, k - 2)] : tv >= 1.6 ? S[Math.min(5, k + 1)] : S[Math.max(0, k)]; };
  // plastered wall with posts and rails; o = { lit, h, seed, mud, posts: [u..], rails: [v..], items: [fn..] }
  const wall = o => { const W = o.mud ? CLAY : WHITE, k = o.mud ? (o.lit ? 3 : 2) : (o.lit ? 3 : 1), P = o.lit ? [WOOD[2], WOOD[3]] : [WOOD[0], WOOD[1]]; return (u, v) => { for (const it of o.items || []) { const c = it(u, v, o.lit); if (c) return c; } const sh = o.h - v < (o.eav || 3.4);
    for (const a of o.posts || []) if (u >= a && u < a + 1.2) return P[sh ? 0 : 1]; for (const a of o.rails || []) if (v >= a && v < a + 1) return P[sh ? 0 : 1];
    if (sh) return W[k - 1]; const n = H(fl(u / 2), fl(v / 1.5), o.seed); return o.mud ? W[n > 0.85 ? k - 1 : n < 0.18 ? k + 1 : k] : n > 0.9 ? W[k - 1] : o.lit && n < 0.3 ? W[k + 1] : W[k]; }; };
  // paper lattice door or window; n = leaves
  const paper = (a, b, w, h, n = 1, o = {}) => (u, v, lit) => { const x = u - a, y = v - b; if (x < -1 || x >= w + 1 || y < -1 || y >= h + 1) return null; const fr = lit ? WOOD[1] : WOOD[0]; if (x < 0 || y < 0 || x >= w || y >= h) return o.trim && y >= h ? o.trim : fr; const lw = w / n, q = x % lw; if (n > 1 && x > 1 && q < 1) return fr; if (o.foot && y < o.foot) return WOOD[lit ? 3 : 2]; const bar = fl(y - (o.foot || 0)) % 3 === 2 || (lw > 4 && fl(q) === fl(lw / 2)); return bar ? PAPER[lit ? 2 : 3] : PAPER[lit ? 0 : 1]; };
  // ---------- hand-placed things ----------
  const P0 = { k: INK, g: '#5c9434', G: '#8cc04a', d: '#34602a', r: '#e8506a', y: '#fce060', w: '#fdf6e4', o: BONE[3], h: BONE[2], n: BONE[1], b: WOOD[2], B: WOOD[4], D: WOOD[0], m: IRON[3], M: IRON[5], e: GOLD[2], E: GOLD[3], x: ONGGI[1], X: ONGGI[3], z: ONGGI[4], s: STONE[4], S: STONE[2] };
  const pal = side => Object.assign({}, P0, { 1: TEAM[side][0], 2: TEAM[side][1], 3: TEAM[side][2], 4: TEAM[side][3] });
  const hornR = ['..o', '.oh', 'ohn', 'hn.'], hornL = ['o..', 'ho.', 'nho', '.nh'];
  const club = ['.BB...', 'BwBb..', 'BBBwk.', '.bBBb.', '..bBk.', '...Bb.', '....Bb', '....32'];
  const jar = (s, x, y, z, r, h, o = {}) => { turned(s, x, y, z, z + h, q => { const t = (q - z) / h; return r * (t < 0.62 ? 0.62 + 0.38 * Math.sin(t / 0.62 * Math.PI / 2) : 1 - 0.34 * ((t - 0.62) / 0.38) ** 1.6); }, ONGGI, { bias: -0.02, shine: 0, paint: (X, Y, q, k, l) => l > 0.86 ? ONGGI[5] : r > 3 && abs(q - z - h * 0.66) < 0.45 ? ONGGI[Math.max(1, k - 1)] : null }); turned(s, x, y, z + h - 0.3, z + h + 1.1, () => r * 0.84, ONGGI, { shine: 0, paint: (X, Y, q) => q > z + h + 0.75 ? ONGGI[Math.hypot(X, Y) > r * 0.5 ? 4 : 3] : ONGGI[1] }); stamp(s, x, y, z + h + 2, 0, 0, r > 2.4 ? ['zX'] : ['z'], P0, 2); };
  // goblin village: roofs lean and wave a little
  const crook = k => (X, Y) => { const t = Math.max(0, -Y - 10); return [X + t * t * 0.007 * k, Y + Math.cos(X / 6 + k) * Math.min(1, t / 8) * 1.1]; };
  const shadowOf = (x0, x1, y0, y1, d = 7) => [[x0 + 1, x1 + d, y0 - d + 2, y1 - 2]];

  // a straight stick or rope between two world points; sag makes it hang
  const rod = (s, A, B, c, o = {}) => { const a = proj(s, ...A), b = proj(s, ...B), n = Math.max(1, abs(a[0] - b[0]), abs(a[1] - b[1])), w = o.w || 1; for (let i = 0; i <= n; i++) { const t = i / n, x = Math.round(a[0] + (b[0] - a[0]) * t), y = Math.round(a[1] + (b[1] - a[1]) * t + (o.sag || 0) * 4 * t * (1 - t)), d = (A[0] + A[1] + A[2]) * (1 - t) + (B[0] + B[1] + B[2]) * t + (o.near || 0); for (let e = 0; e < w; e++) { const k = y * s.w + x + e; if (x < 0 || y < 0 || x + e >= s.w || y >= s.h || d < s.z[k]) continue; s.p.d[k] = PX.col(typeof c === 'function' ? c(i, n) : e ? WOOD[1] : c); s.z[k] = d; } if (o.each) o.each(i, n, x, y, d); } };
  // little cloths hanging from a rope: cols = colour pairs [light, dark], every `gap` pixels
  const strips = (s, A, B, cols, o = {}) => rod(s, A, B, o.rope || STRAW[0][2], { sag: o.sag || 0, near: o.near === undefined ? 1 : o.near, each: (i, n, x, y, d) => { const gap = o.gap || 4; if (i % gap !== (o.at || 1) || i > n - 1) return; const c = cols[fl(i / gap) % cols.length], len = (o.len || 4) + (H(i, 5, 3) > 0.6 ? 1 : 0); for (let j = 1; j <= len; j++) for (let e = 0; e < (o.wide || 2); e++) { const k = (y + j) * s.w + x + e; if (d >= s.z[k]) { s.p.d[k] = PX.col(c[e ? 1 : 0]); s.z[k] = d; } } } });
  // a picture painted on a wall, standing upright along it
  const decal = (u0, v1, rows, P) => (u, v) => { const r = rows[fl(v1 - v)]; return v1 - v >= 0 && r ? P[r[fl(u - u0)]] : null; };
  const GOB = ['h.......h', 'hh.....hh', '.hrrrrrh.', '.rkrrrkr.', 'rryrrryrr', 'rrrrnrrrr', 'rkwkkkwkr', '.rkkkkkr.', '..rrrrr..'], GOBP = { h: BONE[3], r: '#b83424', k: '#2c0c10', y: '#ffe060', n: '#e8603c', w: '#fffaf0' };
  const barrel = (s, x, y, z, r, h) => turned(s, x, y, z, z + h, q => r * (0.86 + 0.2 * Math.sin(Math.PI * (q - z) / h)), WOOD, { shine: 0, bias: 0.05, paint: (X, Y, q, k) => { const t = (q - z) / h; return t > 0.96 ? WOOD[Math.hypot(X, Y) > r * 0.6 ? 2 : 4] : abs(t - 0.2) < 0.08 || abs(t - 0.78) < 0.08 ? IRON[k > 3 ? 5 : 3] : null; } });
  const bush = ['..gg.', '.gGGg', 'gGgrd', 'dgygd', '.ddd.'];
  const goblinBits = (s, side, r, axis, z0) => { if (!side) return; const Q = e => axis === 'y' ? [r.cx || 0, e, r.end] : [e, r.cy || 0, r.end]; stamp(s, ...Q(r.gx + 0.4), axis === 'y' ? 3 : 0, 3, axis === 'y' ? hornL : hornR, P0, 6); stamp(s, ...Q(-r.gx - 0.4), axis === 'y' ? 0 : 2, 3, axis === 'y' ? hornR : hornL, P0, 6); };
  const RAG = [[TEAM[1][2], TEAM[1][1]], ['#f4e2c0', '#c8a880'], [TEAM[1][2], TEAM[1][0]]], BLUES = [[TEAM[0][2], TEAM[0][1]], ['#ffffff', '#c8d4e8']];
  const LAMP = ['.k.', '323', '4y3', '323', '.k.'];

  const houseMake = (side, stage, mut, v) => {
    const P = pal(side), s = scene(64, 64, 31, 46, side ? crook(v === 1 ? -1 : 1) : null), tr = TEAM[side]; let smoke, sh, late;
    const patch = side ? (a, b) => a > -5 && a < -1.5 && b > 1.2 && b < 4.2 ? STRAW[1][b > 3.5 ? 1 : (fl(a * 1.3) & 1) ? 3 : 2] : null : null;
    // stone foot and the two walls we see
    const hut = (x0, x1, y0, y1, h, L, E, o = {}) => { const g = o.g || 1, b = o.b || 1.2; box(s, x0 - g, x1 + g, y0 - g, y1 + g, 0, b, STONE[3], STONE[2], STONE[4]); wallL(s, x0, x1, y1, b, h, wall(Object.assign({ lit: 1, h, seed: 5 + v, mud: o.mud }, L))); wallR(s, x1, y0, y1, b, h, wall(Object.assign({ lit: 0, h, seed: 8 + v, mud: o.mud }, E))); };
    if (mut === 'forge') {
      const fx = -3.4, fy = 0.6, far = (x, y) => Math.hypot(x - fx - 1, y - fy - 5);
      box(s, -8.6, 8.6, -7, 7.6, 0, 1.2, STONE[3], STONE[2], (x, y) => far(x, y) < 3 ? '#e09040' : far(x, y) < 4 ? '#b06c34' : CLAY[H(fl(x / 2), fl(y / 2), 2) > 0.8 ? 1 : 2]);
      wallL(s, -7, 7, -5.4, 1.2, 12, wall({ lit: 1, h: 12, seed: 3, mud: 1 }));
      turned(s, fx, fy, 1.2, 10, z => z < 5.8 ? 4.3 : 4.3 - (z - 5.8) * 0.5, CLAY, { shine: 0, paint: (X, Y, z) => { const q = Math.hypot((Math.atan2(Y, X) - 1.2) * 3.9, Math.max(0, z - 3)); return q < 3.5 && z > 1.3 ? (q < 1.4 ? '#fff6b0' : q < 2.2 ? '#fcc040' : q < 2.9 ? '#ee6420' : '#3a140c') : null; } });
      box(s, 1.6, 6, -3.6, 0, 1.2, 5.6, planks4(WOOD, 3), planks4(WOOD, 2), WOOD[4]);
      [[-7.8, 6.9], [6.9, 6.9], [6.9, -5.6]].forEach(([x, y]) => beam(s, x, x + 1, y - 1, y, 1.2, 12));
      choga(s, 0, 0, 8.9, 7.7, 13, 4.8, side, { seed: 4, band: 1, old: side, th: 2 }); smoke = chimneyClay(s, -3.6, -2, 15, 18.5);
      turned(s, 6.4, 2.9, 1.2, 3.4, () => 1.5, WOOD, { shine: 0 }); stamp(s, 6.4, 2.9, 5.2, 3, 2, ['6656665', '.55443.', '.54443.'], { 6: IRON[6], 5: IRON[5], 4: IRON[4], 3: IRON[2] }, 9); stamp(s, 6.4, 2.9, 6.8, 1, 1, ['rEy'], { r: '#e8501c', E: '#fcb838', y: '#fff0a0' }, 10);
      stamp(s, 9, -2.6, 1, 2, 6, ['.MM.', '.Mk.', 'MbbM', 'mbBm', '.BB.', 'kBbk', '.bb.'], P, 4); if (side) stamp(s, -8.6, 8, 1, 3, 7, club, P, 4); sh = shadowOf(-9, 9, -8, 7, 5);
    } else if (mut === 'chapel') {
      box(s, -7, 7, -6, 7, 0, 2, stones(STONE, 2, 3), stones(STONE, 3, 1), STONE[4]); box(s, -5.8, 5.8, -5, 5.8, 2, 3.2, (u, q) => STONE[q > 1 ? 3 : 1], (u, q) => STONE[q > 1 ? 2 : 0], STONE[3]); box(s, -2, 2, 5.8, 8, 0, 2.4, (u, q) => STONE[q > 1.4 ? 4 : 1], STONE[1], STONE[4]);
      const RED = ['#5e1612', '#8c2418', '#b83a24'], DC = h => (u, q, lit) => { const e = h - q, i = fl(u) % 4; return e > 4.4 ? null : e > 3.4 ? (lit ? '#2c6a58' : '#1c4a40') : i === 0 ? '#e6dcc0' : i === 1 ? (lit ? '#d0482c' : '#a03020') : (lit ? '#38987a' : '#24705a'); }, post = a => (u, q, lit) => u >= a && u < a + 1.3 ? RED[lit ? 2 : 1] : null;
      wallL(s, -4.6, 4.6, 4.4, 3.2, 9.8, wall({ lit: 1, h: 9.8, seed: 2, items: [DC(9.8), post(0), post(7.9), paper(2.2, 0.5, 5, 5, 2, { foot: 1 })] })); wallR(s, 4.6, -4.4, 4.4, 3.2, 9.8, wall({ lit: 0, h: 9.8, seed: 3, items: [DC(9.8), post(0), post(7.5)] }));
      const r = giwa(s, 0, 0, 7.6, 6.9, 4.4, 13, 5.2, side, { seed: 6, up: 1.8, rim: (al, lit) => { const i = fl(al + 60) % 4; return i === 0 ? '#e6dcc0' : i < 2 ? (lit ? '#d0482c' : '#a03020') : (lit ? '#2f9a74' : '#1f6a52'); } }); goblinBits(s, side, r);
      strips(s, [-6.8, 7.1, 11], [7.2, 7.1, 11], [['#d8402c', '#982018'], ['#e8cc58', '#b08c28'], ['#4480d0', '#2850a0'], ['#e8e4dc', '#b8b4b8'], ['#48a060', '#2a7040']], { gap: 3, len: 3, sag: 1, near: 2 });
      beam(s, 8, 8.9, 0, 1, 0, 9.6); beam(s, 8, 8.9, 6.6, 7.6, 0, 9.6); beam(s, 7.8, 9.1, -0.8, 8.4, 9, 10.2);
      stamp(s, 9, 3.8, 8.6, 2, 0, ['..k..', '.Ee..', 'EwEe.', 'EEEeg', 'GGGGG', 'EEEeg', '.kkk.'], Object.assign({}, P, { g: GOLD[1], k: GOLD[0], G: '#3c7c68' }), 6); smoke = proj(s, 0, 0, 20); sh = shadowOf(-7, 9, -6, 8, 5);
    } else if (mut === 'powder') {
      const st = lit => wallStone(lit, side), dr = (u, q) => { const x = u - 6.4; return x < 0 || x > 4.4 || q > 6 ? null : x < 0.9 || x > 3.6 || q > 5.2 ? WOOD[0] : fl(q) === 3 ? IRON[4] : '#8c3222'; }; wallL(s, -7.2, 5.4, 3.6, 0, 8, (u, q) => dr(u, q) || st(1)(u, q)); wallR(s, 5.4, -6.6, 3.6, 0, 8, (u, q) => abs(u - 5.5) < 1.6 && abs(q - 4.6) < 0.8 ? '#1c1418' : st(0)(u, q));
      const r = giwa(s, -1, -1.6, 8.2, 6.8, 5, 9, 4.2, side, { seed: 9, up: 1 }); goblinBits(s, side, Object.assign(r, { cy: -1.6 }));
      barrel(s, -6.6, 7.2, 0, 2.1, 4.8); barrel(s, -2.6, 7.6, 0, 2.1, 4.8); barrel(s, -4.8, 6.8, 4.8, 2, 4.4);
      turned(s, 7, 6, 0, 8.6, z => Math.sqrt(Math.max(0, 4.2 * 4.2 - (z - 4.2) ** 2)), IRON, { bias: -0.12 }); turned(s, 7, 6, 8, 9.6, () => 1.3, IRON, { shine: 0 });
      stamp(s, 7, 6, 10, 0, 5, ['..y.y', '.yEy.', '..Ewy', '.nyy.', 'n....', 'n....'], P, 9); stamp(s, 7, 6, 4, 2, 1, ['333', '232'], P, 9); smoke = proj(s, -1, -2, 17); sh = shadowOf(-8, 9, -7, 7, 5);
    } else if (mut === 'brewery') {
      hut(-7.4, 3.6, -6, 1.8, 10, { posts: [0, 9.8], items: [paper(2.5, 0.5, 5, 5.5, 2, { foot: 1 })] }, { posts: [0, 6.6], items: [paper(2.5, 3, 3, 3)] }, { mud: 1 });
      choga(s, -1.9, -2.1, 7.8, 6.3, 11, 5, side, { seed: 7, band: 1, old: side, th: 2 });
      jar(s, 7, -5, 0, 2.8, 9); jar(s, 7.4, 1.1, 0, 2.6, 7.8); jar(s, 6, 6.4, 0, 2.1, 5.4);
      box(s, -8, 0, 5.2, 8, 2, 3.2, WOOD[4], WOOD[2], (x, y) => WOOD[fl(y) % 2 ? 4 : 3]); beam(s, -7.6, -6.8, 7, 8, 0, 2); beam(s, -1, -0.2, 7, 8, 0, 2); stamp(s, -4, 6.4, 3.4, 2, 1, ['w...X', 'ww.zX'], P, 4);
      rod(s, [-8.4, 3.4, 0], [-8.4, 3.4, 21], WOOD[4], { w: 2, near: 2 }); stamp(s, -8.4, 3.4, 20, 6, 0, ['BBBBBB', 'w3333w', 'wwwwww', 'ww11ww', 'w2222w', 'w2332w', 'ww22ww', 'wwwwww', 'w.ww.w'], Object.assign({}, P, { w: '#e0d2ac' }), 9); // cloth sign with a jar on it
      smoke = chimneyClay(s, 1, -8.3, 3, 12.5); sh = shadowOf(-9, 8, -6, 8, 5);
    } else if (mut === 'orphanage') {
      hut(-7, 4, -6, 2, 10, { posts: [0, 9.8], items: [paper(1.8, 0.5, 4, 5.5, 2, { foot: 1, trim: tr[2] }), paper(6.8, 2.5, 2.4, 3)] }, { posts: [0, 6.8], items: [paper(2.5, 3, 3, 3)] }, { mud: side });
      choga(s, -1.5, -2, 8.2, 6.6, 11, 5.2, side, { seed: 5, band: 1, th: 2 });
      beam(s, 8.4, 9.2, -6, -5.2, 0, 11); beam(s, 5.6, 6.4, 7.6, 8.4, 0, 11); rod(s, [9, -5.5, 10.4], [6, 8, 10.4], '#e8dcc0', { sag: 1, near: 3 });
      const HB = ['a...a', 'awwba', 'aabaa', '.ccc.', '.ccd.', 'cccdd']; stamp(s, 8.2, -1.8, 10, 2, 0, HB, { a: '#f0d060', w: '#fff8ec', b: '#d03848', c: '#e0586c', d: '#a83450' }, 6); stamp(s, 7, 3.8, 10, 2, 0, HB, { a: '#8cc864', w: '#fff8ec', b: '#d03848', c: tr[2], d: tr[1] }, 6);
      turned(s, -2, 6.8, 0, 3.4, z => Math.sqrt(Math.max(0, 2.9 - (z - 1.7) ** 2)), ['#8c2418', '#c03a28', '#e8603c', '#f88c60'], { shine: 0, paint: (X, Y, z) => abs(z - 1.7) < 0.5 ? '#f0e4c8' : null });
      stamp(s, -11, 0.5, 16, 3, 5, ['wwwwwww', 'w33333w', 'wwkkkww', 'wwk.kww', 'wwkkkww', 'rrrwyyy', '.w...w.'], P, 30);
      late = q => { rod(q, [-11, 0.5, 15], [-7, -1, 13.5], '#e8dcc0', { near: 90 }); rod(q, [-8, 6.6, 0], [-8, 6.6, 9], WOOD[3], { near: 20 }); stamp(q, -8, 6.6, 9.4, 3, 3, ['.rr.y..', '..ryyy.', '33.w.GG', '.33GGG.', '..3.G..'].map((r, i) => i === 2 ? '.33wyGG' : r), P, 40); };
      smoke = chimneyClay(s, 2.4, -8.3, 3, 11.5); sh = shadowOf(-8, 8, -6, 6, 5);
    } else if (stage === 0) { // straw cottage
      const d = v === 1; hut(-5.9, 5.9, -4, 4.5, 7.2, { posts: [0, d ? 5 : 5.4, 10.6], items: [d ? paper(6, 0, 2.2, 5, 1, { foot: 1 }) : paper(1.7, 0, 2.6, 4.4, 1, { foot: 1 }), d ? paper(1.8, 1.4, 2.2, 2.2) : paper(7, 1.4, 2.2, 2.2)] }, { posts: [0, 7.3], items: [paper(2.8, 1.4, 2.2, 2.2)] }, { mud: 1, g: 0.8 });
      choga(s, 0, 0, 7.5, 6, 8.4, 4.4, side, { seed: 3 + v, band: 1, old: side, th: 2 });
      if (side) { strips(s, [-6, 6.1, 7.2], [6, 6.1, 7.2], RAG, { gap: 6, len: 2, near: 3, wide: 1 }); stamp(s, 6.6, 4.6, 1, 2, 5, club.slice(1), P, 3); } else stamp(s, 6.8, 2.4, 0, 1, 2, ['.gG', 'ggr', 'dgd'], P, 3);
      if (v === 2) jar(s, -3.6, 6, 0, 1.4, 3.4); else jar(s, 7.4, -2.4, 0, 1.4, 3.4); smoke = chimneyClay(s, 2.8, -6.2, 3, 9); sh = shadowOf(-6, 6, -5, 5, 5);
    } else if (stage === 1) { // tiled house
      const TM = { trim: tr[1] };
      if (v === 2) { // turned: gable over the door
        hut(-4.6, 5.2, -6.8, 7, 7.8, { posts: [0, 8.6], items: [paper(2, 0.3, 5, 4.2, 2, { foot: 1, trim: tr[1] })] }, { posts: [0, 6, 12.6], items: [paper(1.9, 1.6, 3, 2.4, 1, TM), paper(7.6, 1.6, 3, 2.4, 1, TM)] }, { mud: side });
        const r = giwa(s, 0, -0.3, 8.6, 6.5, 5.6, 8.9, 4.2, side, { swap: 1, seed: 5, patch, up: 1.1 }); goblinBits(s, side, r, 'y'); smoke = proj(s, -8.4, -1, 9.5);
      } else {
        hut(-7, 7.2, -4.6, 5.1, 7.8, { posts: [0, 6.9, 13], items: v ? [paper(1.9, 1.6, 3, 2.6, 1, TM), paper(8.6, 0.3, 3, 4.2, 1, { foot: 1, trim: tr[1] })] : [paper(1.4, 0.3, 5, 4.2, 2, { foot: 1, trim: tr[1] }), paper(8.8, 1.6, 3, 2.6, 1, TM)] }, { posts: [0, 8.5], rails: [0.8], items: [paper(3.2, 2, 3, 2.6, 1, TM)] }, { mud: side });
        if (!v) box(s, -6.8, 0, 5.1, 6.4, 1, 1.8, WOOD[4], WOOD[2], (x, y) => WOOD[fl(x) % 3 === 0 ? 3 : 4]); else jar(s, -5, 6.8, 0, 1.5, 3.6); // porch step or a jar
        const r = giwa(s, 0, -0.2, 8.7, 6.5, 5.7, 8.9, 4.2, side, { seed: 3 + v, patch, up: 1.1 }); goblinBits(s, side, r); smoke = proj(s, 2.6, -8.6, 9);
      }
      if (side) { strips(s, [-7, 6.5, 8], [7.4, 6.5, 8], RAG, { gap: 7, len: 2, near: 2, wide: 1 }); stamp(s, 8.2, 5, 1, 2, 6, club, P, 3); } else { stamp(s, v === 2 ? 5.9 : 8, 6.2, 6, 1, 0, LAMP, P, 5); stamp(s, 8.2, 0, 0, 1, 2, ['.gG', 'ggr', 'dgd'], P, 3); }
      sh = shadowOf(-8, 8, -6, 6, 5);
    } else { // big tiled house with a yard wall and sauce jars
      const TM = { trim: tr[1] }, cx = -1, cy = -3; hut(-8.6, 6.9, -7.8, 2.2, 8.4, { posts: [0, 7, 14.3], items: [paper(1.5, 0.5, 5, 4.6, 2, { foot: 1, trim: tr[1] }), v === 1 ? paper(9, 0.5, 3.4, 4.6, 1, { foot: 1, trim: tr[1] }) : paper(9, 2, 3.4, 2.8, 1, TM)] }, { posts: [0, 8.8], rails: [1], items: [paper(3.2, 2.4, 3, 2.8, 1, TM)] }, { mud: side, b: 1.8, g: 1.2 });
      box(s, -8.4, 6.4, 2.2, 3.8, 1.6, 2.4, WOOD[4], WOOD[2], (x, y) => WOOD[fl(x) % 3 === 0 ? 3 : 4]);
      const r = giwa(s, cx, cy, 9.4, 6.9, 6.2, 10.2, 4.8, side, { seed: 13 + v, patch, up: 1.3 }); goblinBits(s, side, { gx: r.gx, cy, end: r.end }); // ridge ends
      const wl = (x0, x1) => { box(s, x0, x1, 7.6, 8.8, 0, 3, stones(side ? CLAY : STONE, 12, side ? 2 : 3), stones(STONE, 13, 1), STONE[3]); box(s, x0 - 0.2, x1 + 0.3, 7.2, 9.2, 3, 4.1, (u, q) => TILE[side][fl(u) % 3 === 0 ? 1 : 3], TILE[side][1], (x, y) => TILE[side][fl(x + 30) % 3 === 0 ? 1 : 3]); };
      if (v === 2) wl(-6.5, 3); else if (v === 1) wl(-4.4, 5); else wl(-9.2, 0.6);
      [[8.2, -4.4, 1.7, 5], [8.4, -0.2, 1.6, 4.2], [8.2, 3.8, 1.4, 3.2]].forEach(([x, y, R, h]) => jar(s, x, y, 0, R, h));
      if (side) { strips(s, [-9, 4.2, 9.2], [7.6, 4.2, 9.2], RAG, { gap: 7, len: 2, near: 2, wide: 1 }); stamp(s, 5.6, 8.6, 1, 2, 6, club, P, 3); } else { stamp(s, 7.6, 3.6, 7.6, 1, 0, LAMP, P, 5); stamp(s, 5, 5.6, 0, 1, 2, ['.gG', 'ggr', 'dgd'], P, 2); }
      smoke = proj(s, 2.4, -11.6, 11); sh = shadowOf(-9, 8.6, -8, 9, 5);
    }
    const r = finish(s, sh, late); r.pic = calm(r.pic); return Object.assign(r, { smoke });
  };
  const planks4 = (W, k) => (u, v) => W[fl(u) % 3 === 0 ? k - 1 : k + (v > 4.5 ? 1 : 0)];
  const wallStone = (lit, side) => stones(side ? ['#2e2830', '#4a4048', '#6a5c60', '#8c7a78', '#ac9a90', '#ccbcae'] : STONE, 31, lit ? 3 : 1);
  const doorFe = (x, q) => x < 0 || x > 6 || q > 9 ? null : x < 0.8 || x > 5.2 || q > 8.2 ? WOOD[0] : fl(q) === 2 || fl(q) === 6 ? IRON[4] : abs(x - 3) < 0.5 ? WOOD[0] : '#9c3222';
  const chimneyClay = (s, x, y, z0, z1) => { turned(s, x, y, z0, z1, () => 1.1, CLAY, { shine: 0, bias: -0.12 }); turned(s, x, y, z1, z1 + 1.1, () => 1.5, CLAY, { shine: 0, bias: -0.08 }); return proj(s, x, y, z1 + 2); };
  const house = ({ side = 0, stage = 1, mut = null, v = 0 } = {}) => { mut = mut || null; if (mut) stage = v = 0; return memo('h' + [side, stage, mut, v], () => houseMake(side, stage, mut, v)); };

  // ---------- cloth ----------
  // a Korean army flag on a pole: cloth with a flame-edged border. dir -1 flies left. (x, y, z) = top of the cloth at the pole
  const cloth = (s, x, y, z, dir, w, h, side, f, o = {}) => { const [X, Y] = proj(s, x, y, z), T = o.T || TEAM[side], E = o.dead ? ['#6c6660', '#8c857c'] : side ? ['#f0a030', '#fce078'] : ['#f4ecd4', '#ffffff'], d = x + y + z + (o.near || 0), lean = o.lean || 0, put = (i, j, c) => { const k = j * s.w + i; if (i >= 0 && j >= 0 && i < s.w && j < s.h && d >= s.z[k]) { s.p.d[k] = PX.col(c); s.z[k] = d; } };
    for (let i = 1; i <= w; i++) { const t = i / w, wv = Math.sin(i * 0.75 - f * Math.PI / 2) * 1.3 * Math.min(1, t * 1.6) + (o.droop || 0) * t * t * h, hh = o.tri ? h * (1 - t * 0.9) : h, off = o.tri ? h * t * 0.42 : 0, sl = Math.cos(i * 0.75 - f * Math.PI / 2);
      for (let j = 0; j < hh; j++) { const edge = i > w - 2 || j >= hh - 2 || j < 1, tip = (i > w - 2 && (j + f) % 3 === 0) || (j >= hh - 1 && (i + f) % 3 === 0); if (tip || (o.torn && H(i, j, 3) > 0.8 && i > w / 2)) continue; let c = edge ? E[sl > 0 ? 1 : 0] : T[sl > 0.35 ? 2 : sl < -0.55 ? 1 : 2]; const m = o.mark && !edge && o.mark[j - 2] && o.mark[j - 2][i - 2]; if (m === '#') c = E[1]; else if (!edge && sl > 0.85) c = T[3] && PX.mix(T[2], T[3], 0.4); put(X + dir * i + Math.round(lean * j), Y + j + Math.round(wv + off), c); } } };
  const MARK = [['.##..', '####.', '####.', '.##..'], ['#..#.', '####.', '#.##.', '.##..']];
  const pole = (s, x, y, z0, z1, side, near = 0, dx = 0) => { const [X, Y] = proj(s, x, y, z0), n = z1 - z0; for (let j = 0; j <= n; j++) { const px = X + Math.round(dx * j / n), py = Y - j, k = py * s.w + px, d = x + y + z0 + j + near; if (py < 0) break; if (d >= s.z[k]) { s.p.d[k] = PX.col(j % 7 === 6 ? WOOD[2] : WOOD[4]); s.z[k] = d; } if (d >= s.z[k + 1]) { s.p.d[k + 1] = PX.col(WOOD[1]); s.z[k + 1] = d; } } stamp(s, x, y, z1 + 1, -Math.round(dx), 4, side ? ['o..o', 'ho.h', '.hh.', '.33.', '3.3.'] : ['.w..', '.M..', 'MMm.', '.33.', '3.3.'], pal(side), 8 + near); };

  // ---------- the cauldron: a giant gamasot (iron rice pot with a wing ring) on a clay hearth ----------
  const BREW = [['#1a3cae', '#2f78ee', '#5cc4fc', '#d0f8ff'], ['#8e1020', '#e0341e', '#ff8a38', '#ffec9c']];
  const flames = (s, x, y, z, list, f, near) => list.forEach(([dx, dy, h], i) => { const hh = Math.max(3, Math.round(h * (0.7 + H(i, f, 7) * 0.5))), sw = ((f + i) & 1) ? 1 : 0, [X, Y] = proj(s, x, y, z), d = x + y + z + near; for (let j = 0; j < hh; j++) { const q = j / hh, w = q < 0.5 ? 1 : 0, off = q > 0.6 ? sw : 0; for (let a = -w; a <= w; a++) { const px = X + dx + a + off, py = Y + dy - j, k = py * s.w + px; if (px < 0 || py < 0 || px >= s.w || py >= s.h || d < s.z[k]) continue; s.p.d[k] = PX.col(q > 0.8 ? '#e8501c' : a ? '#f58a24' : q < 0.5 ? '#fff6b8' : '#fccc40'); } } });
  // a lid: dome of radius r, height h and a knob, centre c, leaning along n
  const lid = (s, c, n, r, h, I, hot) => { const m = Math.hypot(...n); n = n.map(v => v / m); const loc = (x, y, z) => { const a = x - c[0], b = y - c[1], e = z - c[2], w = a * n[0] + b * n[1] + e * n[2], p = [a - w * n[0], b - w * n[1], e - w * n[2]]; return [w, Math.hypot(...p), p]; }, dome = q => h * (1 - (q / r) ** 2) + 0.7;
    solid(s, [c[0] - r - 2, c[0] + r + 2, c[1] - r - 2, c[1] + r + 2, c[2] - r, c[2] + r + 4], (x, y, z) => { const [w, q] = loc(x, y, z); return w >= 0 && (q < 2.1 ? w < h + 3.2 : q < r && w < dome(q)); }, (x, y, z) => { const [w, q, p] = loc(x, y, z); if (w < 0.5 && hot) return hot[1]; const kn = w > dome(q) + 0.3, g = kn ? 1.2 : 2 * h * q / (r * r), N = [0, 1, 2].map(i => n[i] + (q > 0.01 ? p[i] / q * g * (kn ? 1 : 1.5) : 0)), nn = Math.hypot(...N), l = (N[0] * LT[0] + N[1] * LT[1] + N[2] * LT[2]) / nn;
      if (!kn && q > r - 1.1) return I[w < 0.9 ? 2 : 5]; if (!kn && q > 2 && q < 3) return I[1]; if (!kn && abs(q - r * 0.62) < 0.4) return I[l > 0.7 ? 5 : 1]; return I[kn && l > 0.8 ? 6 : Math.max(1, Math.min(5, fl(l * 4.6 + 0.3)))]; }); };
  const HEARTH = 10, RIM = HEARTH + 12;
  const potBase = (side, state, boss) => memo('pot' + [side, state, boss], () => { const s = scene(100, 100, 49, 72), dead = state === 'dead', P = pal(side), C = dead ? ['#3a342e', '#5c5248', '#7c7064', '#988a7a', '#b4a694', '#ccc0ae'] : side ? ['#4a2618', '#744026', '#9a5c34', '#bc7c48', '#d6a068', '#ecc898'] : CLAY, R = 12.5, hz = HEARTH, I = dead ? ['#16151a', '#25242b', '#37363f', '#4b4a54', '#65646e', '#86858c', '#a8a6a8'] : IRON, B = BREW[side], FIRE = !dead;
    const clay = lit => (u, q) => { const n = H(fl(u / 2), fl(q / 1.5), 4); let k = (lit ? 3 : 1) + (n > 0.88 ? 1 : n < 0.14 ? -1 : 0);
      if (lit) { const x = u - 12.5, yy = Math.max(0, q - 2), r = Math.hypot(x / 6.2, yy / 6.2), fang = side && q > 1.5 && ((abs(abs(x) - 3.4) < 1.1 && q > 5 - (1.1 - abs(abs(x) - 3.4)) * 1.6) || (abs(abs(x) - 1) < 0.9 && q > 6.6)); if (abs(x) < 6.2 && r < 1) { if (fang) return q > 6 ? BONE[2] : BONE[3]; return r > 0.86 ? '#200c08' : !FIRE ? '#17110f' : q < 2 ? '#f8b030' : r > 0.6 ? '#7a200c' : '#d8481a'; } if (r < 1.34 && abs(x) < 7.8) return side ? (r > 1.2 ? C[1] : '#8c2018') : STONE[(fl(Math.atan2(yy, x) * 3 + 20) & 1) ? 3 : 5];
        if (side && abs(abs(x) - 8.6) < 1.6 && abs(q - 7.4) < 1.4) return dead ? C[0] : abs(abs(x) - 8.6) < 0.7 && abs(q - 7.2) < 0.9 ? '#fff0a0' : '#e03818'; if (side && abs(abs(x) - 8.6) < 2 && q > 8.8 && q < 10) return C[0]; }
      if (q < 2.5) return stones(STONE, 6, lit ? 4 : 2)(u, q); if (q > hz - 1.3) return C[lit ? 5 : 2]; return C[Math.max(0, k)]; };
    const mask = decal(6, 9.9, ['h...........h', 'hh.rrrrrrr.hh', '.hrkkrrrkkrh.', '.rryykrkyyrr.', 'rrryyrrryyrrr', 'rrrrrnnnrrrrr', 'rkkwkkkkkwkkr', '.rkwkwkwkwkr.', '..rrkkkkkrr..'], dead ? { h: '#a8a094', r: '#5a5048', k: '#1c1614', y: '#2a2422', n: '#6c6258', w: '#a8a094' } : GOBP), T = dead ? ['#3c3c40', '#55555a', '#77777c', '#99999c'] : TEAM[0], flag0 = (u, q) => { const x = u - 12.5, d = abs(x); if (q > 9.2 && q < 10.2) return WOOD[3]; if (d > 6.5 || q > 9.2 || q < 2.4 + (fl(u) % 2)) return null; return d > 5.5 || q < 4 ? '#e4dcc8' : Math.hypot(x, q - 6.4) < 1.9 ? '#f6f0e0' : T[fl(u / 2) % 2 ? 1 : 2]; }, cr = clay(0);
    box(s, -R, R, -R, R, 0, hz, clay(1), (u, q) => (side ? mask : flag0)(u, q) || cr(u, q), (x, y) => C[Math.hypot(x - R, y - R) < 11 ? 2 : H(fl(x / 2), fl(y / 2), 9) > 0.8 ? 3 : 4]);
    const broken = (x, y, z) => { if (!dead || y < 0 || x + y < 4) return false; const w = x - y + 3; return z > hz + 6.9 + Math.max(0, abs(w) - 7) * 0.7 + (fl((w + 40) / 2.5) & 1) * 1.4; };
    const body = (z0, z1, rad, o) => turned(s, 0, 0, z0, z1, rad, I, o);
    body(hz - 1, hz + 5, z => 12.2 + (z - hz) * 0.62, { bias: -0.2, paint: (x, y, z, k) => FIRE && z < hz + 1.6 && y > x ? '#5a2018' : null });
    body(hz + 5, hz + 6.8, () => 17, { shine: 0, paint: (x, y, z, k) => { const r = Math.hypot(x, y); if (dead && r < 12.4) return H(fl(x / 1.6), fl(y / 1.6), 5) > 0.8 ? '#8a8078' : H(fl(x / 3), fl(y / 3), 6) > 0.5 ? '#5c5450' : '#463f3e'; if (z > hz + 6.5) return r > 16 ? I[y > x ? 6 : 4] : I[y > x ? 3 : 2]; return boss && fl(Math.atan2(y, x) * 9) % 2 === 0 ? GOLD[y > x ? 3 : 2] : I[y > x ? 4 : 2]; } });
    // shoulder with the open mouth; brew inside
    solid(s, [-16, 16, -16, 16, hz + 6.8, RIM], (x, y, z) => { const t = (z - hz - 6.8) / 5.2, r = Math.hypot(x, y); return r < 15 - t * t * 2 && !(z > RIM - 1.6 && r < 11.9) && !broken(x, y, z) && !(dead && r < 12.4); }, (x, y, z) => { const r = Math.hypot(x, y), t = (z - hz - 6.8) / 5.2; if (r < 11.95) return z > RIM - 1.5 || dead ? (dead ? I[1] : x + y < 0 ? PX.mix(I[2], B[2], 0.45) : I[1]) : B[1]; if (z > RIM - 0.4) return dead ? I[y > x ? 6 : 4] : r < 12.5 ? B[y > x ? 3 : 2] : I[y > x ? 6 : 4]; if (dead && broken(x, y, z + 0.9)) return I[6]; if (dead && r < 12.5) return x + y < 0 ? I[z < hz + 8 ? 0 : 1] : I[1];
      const l = (y * 0.8 - x * 0.45) / r; let k = l > 0.86 ? 3 : l > 0.35 ? 2 : 1; if (l > 0.55 && l < 0.72) k = 5; if (l > 0.72 && l < 0.8) k = 4; if (t > 0.72) k = Math.min(5, k + 1); if (FIRE && t > 0.8 && k < 3) return PX.mix(I[k], B[1], 0.35); return I[k]; });
    return s; });
  const bubble = (s, x, y, z, r, B) => { const g = [['3'], ['34', '23'], ['.3.', '342', '.2.'], ['.33.', '3442', '3422', '.22.'], ['.333.', '34432', '34322', '33222', '.222.']][r - 1]; stamp(s, x, y, z, r >> 1, r, g, { 2: B[1], 3: B[2], 4: B[3] }, 3); };
  const cauldron = ({ side = 0, state = 'ok', boss = false, f = 0 } = {}) => memo('c' + [side, state, !!boss, f & 3], () => { f &= 3; const s = copy(potBase(side, state, !!boss)), dead = state === 'dead', hurt = state === 'hurt', I = IRON, B = BREW[side], P = pal(side), R = 12.5;
    if (!dead) { // brew: swirl, bubbles, drips; fire and logs
      for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const k = j * s.w + i; if (s.p.d[k] === PX.col(B[1])) { const X = i - s.ox + 0.5, Y = j - s.oy + 0.5 + RIM - 1.5, e = Math.hypot(X / 2, Y) / 8.4, w = e + Math.sin(Math.atan2(Y * 2, X) * 3 + f * Math.PI / 2 + e * 5) * 0.11; s.p.d[k] = PX.col(w < 0.3 ? B[3] : w < 0.62 ? B[2] : w < 0.72 && ((i + j) & 1) ? B[2] : w > 0.96 ? B[0] : B[1]); } }
      [[-13, 0, 4], [-7, -4, 3], [-8, 3, 5], [-1, -2, 4], [0, 5, 4], [7, 4, 3], [-15, 3, 2], [-3, 1, 2], [3, 1, 2], [-4, 6, 3]].forEach(([a, e, r], i) => { const x = e + a / 2, y = e - a / 2; const ph = (f + i) & 3, q = ph === 3 ? 0 : r - (ph === 0 ? 1 : 0); if (q > 0) bubble(s, x, y, RIM - 1.4 + ph * 0.5, Math.min(5, q), B); });
      [[-7.5, 10.4, 5], [1.5, 12.8, 7], [7.6, 10.4, 5]].forEach(([x, y, n], i) => { const [X, Y] = proj(s, x, y, RIM), d = x + y + RIM + 4; for (let j = 0; j < n + ((f + i) & 1); j++) { const k = (Y + j) * s.w + X; s.p.d[k] = PX.col(j < 2 ? B[3] : B[2]); s.p.d[k + 1] = PX.col(j > n - 3 ? B[2] : B[1]); s.z[k] = s.z[k + 1] = d; } });
      flames(s, 0, R, 2, [[-3, -2, 7], [-1, -1, 6], [1, 0, 8], [4, 1, 6]], f, 1);
    }
    [[-3, 1], [1, 1.6], [4.5, 1]].forEach(([x, y]) => stamp(s, x, R + y, 0.5, 1, 2, dead ? ['.S.', 'SkS', 'kSk'] : ['bBb', 'BoB', 'DBD'], Object.assign({}, P, { o: '#f0d09c' }), 4));
    if (!dead) lid(s, [8.6, -8.6, RIM + 2], [0.46, -0.46, 0.76], 11.4, 4.2, I, B);
    const crack = (x, y, z, pts) => { const [X, Y] = proj(s, x, y, z); let a = X, b = Y; pts.forEach(([dx, dy]) => { PX.line(s.p, a, b, a + dx, b + dy, '#050308'); PX.line(s.p, a + 1, b, a + dx + 1, b + dy, dead ? '#77747a' : B[2]); a += dx; b += dy; }); };
    if (hurt) { crack(-3, 12.6, RIM - 1, [[2, 3], [-3, 2], [2, 3], [-2, 2]]); crack(10.5, 7.5, RIM - 1, [[-1, 3], [2, 2], [-1, 3]]); crack(-8, 12.6, HEARTH, [[2, 3], [-1, 2], [2, 3]]); crack(12.6, 6, HEARTH, [[1, 3], [2, 1], [0, 3]]); }
    if (dead) { crack(-9, 12.6, HEARTH, [[2, 3], [-1, 2], [2, 3]]); crack(12.6, 4, HEARTH, [[1, 3], [3, 1], [0, 4]]); lid(s, [15.4, 4, 6.5], [0.9, 0.1, 0.42], 8.6, 3.4, ['#16151a', '#25242b', '#37363f', '#4b4a54', '#65646e', '#86858c', '#a8a6a8']); [[-9, 14], [-2, 15], [-13, 13]].forEach(([x, y], i) => stamp(s, x, y, 0, 2, 2, [['.55.', '3443', '2332'], ['..5.', '.443', '3322'], ['.5..', '443.']][i], { 5: '#86858c', 4: '#65646e', 3: '#4b4a54', 2: '#25242b' }, 4)); }
    if (side) { const big = boss ? 1 : 0, hp = dead ? { o: '#b0a89c', h: '#8c857c', n: '#5c5650' } : P, HL = ['.o....', 'oh....', 'oh....', 'ohn...', 'ohhn..', '.ohhnn', '..ohhn', '...nn.'].slice(big ? 0 : 1), HR = HL.map(r => [...r].reverse().join('')); stamp(s, -12.2, 12.2, HEARTH + 6.5, 5, 6, HL, hp, 8); if (dead) stamp(s, 12.2, -12.2, HEARTH + 6.5, 1, 6, HR, hp, 8); else stamp(s, 16.8, -3.5, HEARTH + 6, 1, 5, HR, hp, 20); stamp(s, 12.6, 12.6, 3, 2, 3, dead ? [] : ['.oo.', 'okko', 'oooo', '.oo.'].map(r => r), P, 4); if (big) { stamp(s, 1, 16.6, HEARTH + 7, 2, 5, ['o...', 'oh..', 'ohn.', '.hn.'], hp, 6); stamp(s, 16.6, 1, HEARTH + 7, 1, 5, ['...o', '..ho', '.nho', '.nh.'], hp, 6); } }
    if (dead) { pole(s, -15, -6, 0, 26, side, 0, -4); cloth(s, -17, -4, 24, -1, 9, 10, side, 0, { near: 1, droop: 0.8, torn: 1, dead: 1, T: ['#3c3a40', '#5c585c', '#7c7676', '#989090'] }); }
    else { const dx = hurt ? -5 : 0; pole(s, -14.5, -4, 0, hurt ? 26 : 30, side, 0, dx); const c = hurt ? [-16.5, -2, 23.5] : [-14.5, -4, 29]; cloth(s, ...c, -1, boss ? 14 : 12, 11, side, f, { mark: MARK[side], near: 1, droop: hurt ? 0.35 : 0, torn: hurt }); if (boss) { pole(s, 2, -16, 0, 32, side); cloth(s, 2, -16, 31, 1, 12, 11, side, f + 1, { mark: MARK[side], near: 1 }); } }
    return finish(s, [[-11, 20, -20, 10]]); });

  // ---------- a house being built ----------
  const frame = ({ side = 0, step = 0 } = {}) => memo('f' + [side, step], () => { const s = scene(64, 64, 31, 46, side ? crook(1) : null), P = pal(side), W = side ? WOOD : ['#4a2a1a', '#6c4226', '#8c5c36', '#ac7c4c', '#ccA06c'.toLowerCase(), '#e4c494'], X = [-5.6, 4.6], Y = [4.4, -3.6], done = sh => { const r = finish(s, sh); r.pic = calm(r.pic); return r; };
    box(s, -6.8, 6.8, -5.2, 5.2, 0, 1.4, stones(STONE, 2, 3), stones(STONE, 3, 1), (x, y) => abs(x) < 5.4 && abs(y) < 3.8 ? CLAY[H(fl(x / 2), fl(y / 2), 3) > 0.7 ? 1 : 2] : STONE[H(fl(x / 3), fl(y / 3), 3) > 0.5 ? 3 : 4]);
    const post = (x, y, h) => beam(s, x, x + 1, y - 1, y, 1.4, h, W), ladder = (x, y) => { rod(s, [x, y + 3, 0], [x, y, 8.6], W[5], { near: 3 }); rod(s, [x + 2.6, y + 3, 0], [x + 2.6, y, 8.6], W[4], { near: 3 }); for (let i = 1; i < 5; i++) rod(s, [x, y + 3 - i * 0.7, i * 2.2], [x + 2.6, y + 3 - i * 0.7, i * 2.2], W[3], { near: 2.9 }); };
    if (step === 0) { X.forEach(x => [4.8, -3].forEach(y => box(s, x - 0.3, x + 1.5, y - 1.6, y + 0.2, 1.4, 2.6, STONE[4], STONE[2], STONE[5])));
      for (let i = 0; i < 3; i++) beam(s, -4, 3.6, -1.6 + i * 1.5, -0.3 + i * 1.5, 1.4, 2.6, W); beam(s, -3.4, 3, -0.8, 0.6, 2.6, 3.8, W); rod(s, [-8, 7, 4], [8, 7, 4], '#e0d0a8', { sag: 0.6, near: 2 }); rod(s, [8, 7, 4], [8, -7, 4], '#b8a67c', { sag: 0.6, near: 2 });
      [[-8, 7], [8, 7], [8, -7]].forEach(([x, y]) => { rod(s, [x, y, 0], [x, y, 6], W[4], {}); stamp(s, x, y, 6, 0, 0, ['33', '32'], P, 5); }); return done(shadowOf(-6, 6, -5, 5, 3)); }
    if (step > 1) { wallL(s, -5, 5, 3.6, 1.4, step === 2 ? 5 : 7, wall({ lit: 1, h: 30, seed: 4, mud: 1, items: [paper(1.4, 0, 2.6, 5, 1, { foot: 1 })] })); wallR(s, 5, -4, 3.6, 1.4, 7, step === 2 ? (u, q) => (fl(u) % 3 === 0 || fl(q) % 3 === 0 ? W[1] : null) : wall({ lit: 0, h: 30, seed: 5, mud: 1 })); }
    X.forEach(x => Y.forEach(y => post(x, y, 7.7))); post(-0.4, 4.4, 7.7);
    beam(s, -6.6, 6.6, 3.4, 4.6, 7, 8.2, W); beam(s, 4.5, 5.7, -5.4, 5.4, 7.4, 8.6, W); beam(s, -6.6, 6.6, -4.8, -3.8, 7, 8.2, W); beam(s, -5.6, -4.6, -5, 5, 7.4, 8.6, W);
    if (step === 1) { post(-5.2, 0.5, 11.4); post(4.7, 0.5, 11.4); beam(s, -6.8, 6.8, -0.5, 0.6, 11.4, 12.4, W); rod(s, [-5.4, 5.4, 7.8], [-5.4, 0, 12], W[4], {}); rod(s, [5.4, 5.4, 7.8], [5.4, 0, 12], W[4], {}); rod(s, [5.4, -5.4, 7.8], [5.4, 0, 12], W[3]); ladder(-0.6, 4.8); }
    if (step > 1) { for (let x = step === 2 ? -0.5 : 1; x <= 6.5; x += 2.5) { rod(s, [x, 5.6, 7.2], [x, 0, 12], W[4], {}); rod(s, [x, -5.6, 7.2], [x, 0, 12], W[2], {}); } beam(s, -6.8, 6.8, -0.5, 0.6, 11.4, 12.4, W);
      choga(s, 0, 0, 7.1, 5.5, 8.6, 4.6, side, { seed: 3, band: step === 3, old: side, noNet: step === 2, th: 2, hole: (a, b) => step === 2 ? a + H(fl(b), 2, 4) * 1.8 > 0.4 : a > 1.4 && a < 4.8 + H(fl(b), 3, 4) && b > -1 + H(fl(a), 3, 4) && b < 4 }); }
    if (step === 2) { ladder(-3, 5); turned(s, 7, 6.2, 0, 3, () => 1.7, STRAW[side], { shine: 0, paint: (X, Y, z) => abs(z - 1.5) < 0.5 ? STRAW[0][1] : null }); }
    if (step === 3) { const BB = '#c8b468', BD = '#8c7838'; [-6.6, 0.8, 8].forEach(x => rod(s, [x, 7.8, 0], [x, 7.8, 11], BB)); [0.5, -6.4].forEach(y => rod(s, [8, y, 0], [8, y, 11], BD)); box(s, -7.2, 8.4, 6.8, 7.9, 5.4, 6.2, W[4], W[1], W[4]); rod(s, [-6.6, 7.8, 9.6], [8, 7.8, 9.6], BB); rod(s, [8, 7.8, 9.6], [8, -6.4, 9.6], BD); }
    return done(shadowOf(-6, 6, -5, 5, 5)); });

  // ---------- rice paddy ----------
  const MUD = ['#42301e', '#5a4228', '#705434', '#8a6c42', '#a08252', '#b2955f'], WATER = ['#3c4e4c', '#4c6562', '#5c7a78', '#7c9a96', '#a0b8b0'], BANK = ['#56762e', '#688a38', '#7c9a42'];
  const marker = (b, x, y, side) => { [0, 1, 2].forEach(j => PX.set(b, x, y - j, WOOD[j ? 3 : 1])); PX.grid(b, x - (side ? 1 : 0), y - 5, side ? ['3.3', '232'] : ['332', '322', '1..'], pal(side)); };
  const paddy = (b, ox, oy, v, o = {}) => diamond(b, ox, oy, -12.5, 12.5, -12.5, 12.5, (x, y, i, j) => { const e = 12.5 - Math.max(abs(x), abs(y)), n = H(i, j, 40 + v), m = H(fl(i / 3), fl(j / 2), 41 + v), back = Math.min(x, y) < -Math.max(x, y), wob = H(fl((abs(x) > abs(y) ? y : x) / 2.5 + 20), x > y ? 1 : 2, 43 + v) * 0.9;
    if (o.dug && !o.dug(x, y)) return null;
    if (e < 2.4 + wob * 0.6) { if (o.noBank) return MUD[n > 0.7 ? 3 : 2]; if (e < 0.5 + wob) return BANK[n > 0.86 ? 2 : n < 0.16 ? 0 : 1]; if (e < 1.6 + wob * 0.6) return m > 0.84 ? BANK[1] : MUD[back ? 4 : 5]; return back ? MUD[1] : MUD[3]; }
    if (back && e < 4.4) return e < 3.4 ? MUD[1] : WATER[0];
    const r = ((y + 60) % 4) / 4, w = o.wet === undefined ? 1 : o.wet; if (w < 1 && m > w) return r < 0.3 ? MUD[0] : r < 0.6 ? MUD[3] : MUD[n > 0.7 ? 1 : 2];
    const sky = H(fl((i - j * 2) / 9), fl(j / 2), 50 + v); if (sky > 0.93 && j % 2 === 0) return WATER[3]; if (r < 0.28) return WATER[1]; return WATER[2]; });
  const field = ({ side = 0, v = 0 } = {}) => memo('p' + [side, v], () => { const b = PX.buf(54, 42), ox = 27, oy = 24; paddy(b, ox, oy, v);
    const on = (x, y) => [Math.round(ox + x - y), Math.round(oy + (x + y) / 2)]; [[-4, 11.6], [11.6, -4]].forEach(([x, y]) => marker(b, ...on(x, y), side)); if (v === 1) PX.grid(b, ...on(-7, -11.8), ['g.G', '.g.', 'dgd'], P0); if (v === 2) PX.grid(b, ox + 14, oy - 7, ['G.g.', '.gGd', 'dgd.'], P0);
    return { pic: b, ax: ox, ay: oy, top: topOf(b) }; });
  const till = ({ step = 0 } = {}) => memo('t' + step, () => { const b = PX.buf(54, 42), ox = 27, oy = 24, lim = [-6, 0, 6.5, 13][step]; paddy(b, ox, oy, 5, { noBank: step < 2, wet: [0, 0, 0.25, 0.6][step], dug: (x, y) => y + H(fl(x / 2), 3, 7) * 2.6 - 1 < lim }); if (step < 3) for (let x = -11; x < 11; x += 3) { const y = lim + 0.4 - H(fl(x / 2), 3, 7) * 1.4, X = Math.round(ox + x - y), Y = Math.round(oy + (x + y) / 2); PX.grid(b, X - 1, Y - 2, ['.a.', 'aab', 'bbc'], { a: MUD[4], b: MUD[2], c: MUD[0] }); } return { pic: b, ax: ox, ay: oy, top: topOf(b) }; });

  // ---------- rice ---------- rows follow the furrows of the paddy
  const RG = { a: '#35552a', b: '#456c30', c: '#5c853a', d: '#789e48', e: '#96b45c', o: '#6c5428', p: '#8a7038', q: '#a88c4a', r: '#c2a65e', s: '#d4bc78' };
  const RICE = [
    [[['c'], ['d']].map(r => r), ['e', 'c'], ['d', 'b']],
    [['d.e', 'd.d', 'cdc', '.b.'], ['..e', 'e.d', 'cdb', '.b.'], ['e..', 'd.e', 'bdc', '.b.']],
    [['.d.e.', 'd.d.c', 'cdcdb', 'bcdcb', '.bcb.', '.aba.', '..a..'], ['e..d.', '.dd.c', 'cdcdb', 'bcdcb', '.bcb.', '.aba.', '..a..'], ['.e.d.', 'd.dc.', 'cdcdb', 'bcdbb', '.bcb.', '.aba.', '..a..']],
    [['.ss.r.', 'sr.srr', 'rqs.qr', 'q.rs.q', 'p.qr.p', '..cq..', '.pcbp.', '..bo..', '..o...'], ['..rss.', 'rss.rs', 'qr.rqr', 'q.sr.q', '..rq.p', '.pqc..', '..cbp.', '..bo..', '...o..'], ['.r.ss.', 'rrs.rs', 'rq.srq', 'q.sr.p', 'p.rq..', '..cq..', '.pbcp.', '..ob..', '..o...']],
  ];
  const crop = ({ stage = 0, f = 0, v = 0 } = {}) => memo('r' + [stage, f & 3, v], () => { f &= 3; const b = PX.buf(54, 42), ox = 27, oy = 24, L = []; for (let r = -8; r <= 8.1; r += stage > 1 ? 5.3 : 4) for (let q = -8.5; q <= 9; q += [4.2, 3.2, 3.4, 3.4][stage]) L.push([q + (H(r, fl(q), 60 + v) - 0.5) * 0.9 + (r % 8 ? 1 : 0), r, H(fl(q * 3), r, 61 + v)]);
    L.sort((m, n) => m[0] + m[1] - n[0] - n[1]).forEach(([x, y, n], i) => { const X = Math.round(ox + x - y), Y = Math.round(oy + (x + y) / 2), ph = ((f + fl((x + y + 24) / 6)) & 3), sway = stage < 1 ? 0 : [0, 1, 0, -1][ph], g = stage === 0 ? [['e', 'c'], ['d', 'c'], ['e', 'b']][fl(n * 3)] : RICE[stage][fl(n * 3)], h = g.length, w = g[0].length;
      g.forEach((row, j) => { const t = 1 - j / h, dx = t > 0.45 ? sway : 0; for (let a = 0; a < w; a++) if (RG[row[a]]) PX.set(b, X - (w >> 1) + a + dx, Y - h + 1 + j, RG[row[a]]); }); if (stage > 1) { PX.set(b, X + 1, Y + 1, WATER[0]); } });
    return { pic: b, ax: ox, ay: oy, top: topOf(b) }; });

  // ---------- army flag ----------
  const flag = ({ side = 0, f = 0 } = {}) => memo('g' + [side, f & 3], () => { const s = scene(30, 40, 9, 34); box(s, -1.5, 2, -1.5, 2, 0, 1.5, STONE[4], STONE[2], STONE[3]); pole(s, 0, 0, 0, 20, side); cloth(s, 0, 0, 20, 1, 11, side ? 12 : 9, side, f & 3, { tri: !!side, mark: side ? null : MARK[0], near: 1 }); const p = PX.outline(s.p); shade(p, 9, 34, [[0, 7, -5, 0]]); return { pic: p, ax: 9, ay: 34, top: topOf(p) }; });
  return { house, frame, cauldron, field, till, crop, flag };
})();
