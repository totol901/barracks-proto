// Draws a state of the country on a square canvas. Reads S, never writes to it, never uses the sim's RNG.
// 1. colours  2. ART (every picture, baked once into one atlas)  3. ground (cached, per pixel)  4. the view: sprites, units, effects
import { C, WATER, FOREST, MOUNT, NONE, FIELD, HOUSE, FORT, PALACE, MARKET, PROD } from './config.js';

const N = C.N, NN = N * N, TS = 16, W = N * TS;

// ---------------- 1. colours ----------------
export const COLORS = [
  { main: '#2f6fdb', dark: '#163c86', light: '#a3c8ff' },
  { main: '#dc3a30', dark: '#861a1c', light: '#ffb0a0' },
  { main: '#9148cf', dark: '#4e2182', light: '#d9b0f7' },
  { main: '#f59a0c', dark: '#8f4f00', light: '#ffdf8c' },
];
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const hex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => { a = rgb(a); b = rgb(b); return hex(a.map((v, i) => v + (b[i] - v) * t)); };
const u32 = h => { const c = rgb(h); return (255 << 24 | c[2] << 16 | c[1] << 8 | c[0]) >>> 0; };
const hash = (a, b = 0, c = 0) => { let h = Math.imul(a + 374761393, 668265263) ^ Math.imul(b + 1274126177, 461845907) ^ Math.imul(c + 99, 2246822519); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ================================================================================================
// 2. ART. Replace anything here: A.<name> = { x, y, w, h, ox, oy } in the atlas; (ox, oy) = the foot of the picture.
// ================================================================================================
const P = { // letters used by the string sprites
  o: '#43291c', s: '#d9ad60', S: '#f4d68e', d: '#a67838', w: '#fdeecb', W: '#d6b283', k: '#2e1c18', r: '#c8402c', R: '#8e2a20',
  b: '#6787a5', B: '#9dbdd2', n: '#3f5a77', t: '#fff8e6', T: '#d9ceb6', g: '#ffd24a', G: '#b9852a', f: '#f6cda0', h: '#8a5a33', H: '#b98550', j: '#5b3a22',
  m: '#d5dde0', M: '#8d9aa3', e: '#9a958c', E: '#6e6a66', x: '#2c2733', X: '#4b4356', v: '#5aa03c', q: '#ff9a3c',
};
const countryPal = (k, grey) => { const c = COLORS[k], f = h => grey ? mix(h, '#8d8a86', 0.72) : h; return { ...P, C: f(c.main), D: f(c.dark), L: f(c.light), ...(grey ? { f: '#d9c3ac', m: '#b4b6b6', M: '#85898b', g: '#a8a196' } : {}) }; };
let A = null, ATLAS = null;
function bakeArt() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 768; const ctx = cv.getContext('2d');
  let ax = 1, ay = 1, rowH = 0; A = {}; ATLAS = cv;
  const bake = (w, h, fn, ox = w >> 1, oy = h, flip = false) => {
    if (ax + w + 1 > cv.width) { ax = 1; ay += rowH + 1; rowH = 0; }
    const s = { x: ax, y: ay, w, h, ox, oy }, X0 = ax, Y0 = ay;
    const put = (x, y, ww, hh, c) => { const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(w, x + ww), y1 = Math.min(h, y + hh); if (x1 <= x0 || y1 <= y0 || !c) return; ctx.fillStyle = c; ctx.fillRect(X0 + (flip ? w - x1 : x0), Y0 + y0, x1 - x0, y1 - y0); };
    fn({ p: (x, y, c) => put(Math.round(x), Math.round(y), 1, 1, c), r: (x, y, ww, hh, c) => put(Math.round(x), Math.round(y), ww, hh, c), clear: (x, y, ww, hh) => ctx.clearRect(X0 + x, Y0 + y, ww, hh) });
    ax += w + 1; rowH = Math.max(rowH, h); if (flip) s.ox = w - ox; return s;
  };
  const both = (w, h, fn, ox, oy) => [bake(w, h, fn, ox, oy), bake(w, h, fn, ox, oy, true)]; // [facing right, facing left]
  const art = (g, x, y, rows, pal = P) => rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = pal[row[i]]; if (c) g.p(x + i, y + j, c); } });
  const oval = (g, cx, cy, rx, ry, c) => { for (let y = Math.floor(-ry); y <= ry; y++) for (let x = Math.floor(-rx); x <= rx; x++) if (x * x / (rx * rx) + y * y / (ry * ry) <= 1) g.p(cx + x, cy + y, c); };
  const shade = (g, cx, cy, rx, ry, a = 0.26) => oval(g, cx, cy, rx, ry, `rgba(44,32,24,${a})`);
  // a lit ball of leaves, smoke or stone
  const blob = (g, cx, cy, rx, ry, [dk, md, lt], line, sd = 1) => {
    if (line) oval(g, cx, cy, rx + 1, ry + 1, line);
    oval(g, cx, cy, rx, ry, dk); oval(g, cx - 0.6, cy - 0.7, rx - 0.8, ry - 0.9, md);
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) { const q = (x + rx * 0.4) ** 2 / (rx * rx * 0.4) + (y + ry * 0.45) ** 2 / (ry * ry * 0.35); if (q < 1 && hash(x, y, sd) < 0.72) g.p(cx + x, cy + y, lt); }
  };

  // ---- houses
  const HUT = [
    '......oooo......', '....ooSSSsoo....', '..ooSSSSSsssoo..', '.oSSSSsdsssssdo.', 'oSSSssdssssdssdo', 'oSsssdssssdssddo', 'oddsdssssdsdddoo', '.oooddddddddooo.', '.otwwwoooowwWoo.'.slice(0, 16), '.owwwwokkowwWWo.', '.owoowokkowoWWo.', '.owwwwokkowwWWo.', '.oooooooooooooo.'];
  const HUTS = ['....oooo....', '..ooSSSsoo..', '.oSSSSssddo.', 'oSSssdssdsdo', 'oddsssdssddo', '.oooooooooo.', '.owwwokkwWo.', '.owowokkwWo.', '.owwwokkwWo.', '.oooooooooo.'];
  A.hut = [0, 1].map(v => bake(18, 15, g => { shade(g, 9, 13, 8, 2); art(g, 1, 1, v ? HUT.map(r => [...r].reverse().join('')) : HUT); }, 9, 15));
  A.village = [0, 1].map(v => bake(25, 25, g => {
    shade(g, 12, 22, 11, 2.5); art(g, v ? 12 : 0, 1, HUTS); art(g, v ? 0 : 12, 0, HUTS);
    art(g, v ? 7 : 1, 10, HUT); g.r(v ? 3 : 19, 18, 3, 4, P.o); g.r(v ? 3 : 19, 18, 3, 1, P.q); g.r(v ? 4 : 20, 19, 1, 2, P.R); g.r(v ? 1 : 22, 20, 2, 2, P.R); // jars
  }, 12, 23));
  // curved tiled roof on white walls with red pillars
  const hanok = (g, x, y, w, rh, wh, T = P, o = {}) => {
    const cx = x + w / 2, top = o.ridge || 0.5;
    const wy = y + rh + 1; // walls
    g.r(x + 1, wy, w - 2, wh, P.o); g.r(x + 2, wy, w - 4, wh - 1, P.t); g.r(x + 2, wy, w - 4, 1, o.band || P.T); g.r(x + w - 5, wy + 1, 3, wh - 2, P.T);
    for (let i = x + 2; i < x + w - 2; i += 4) g.r(i, wy, 1, wh - 1, P.r); g.r(x + w - 3, wy, 1, wh - 1, P.r);
    if (wh > 3) { const dw = o.door || 2; g.r(cx - dw / 2, wy + 1, dw, wh - 2, P.k); }
    for (let j = 0; j < rh; j++) {
      const t = j / (rh - 1), hw = (w / 2 - 1) * (top + (1 - top) * Math.pow(t, 1.8)), x0 = Math.round(cx - hw), x1 = Math.round(cx + hw) - 1;
      g.p(x0 - 1, y + j, P.o); g.p(x1 + 1, y + j, P.o);
      for (let i = x0; i <= x1; i++) g.p(i, y + j, (i - x) % 3 === 0 ? T.n : j < rh * 0.5 && i < cx + 2 ? T.B : T.b);
    }
    const rw = Math.round((w / 2 - 1) * top); g.r(cx - rw - 1, y - 1, rw * 2 + 2, 1, P.o); g.r(cx - rw, y, rw * 2, 1, o.ridgeC || '#e6eef0'); g.p(cx - rw - 1, y - 2, P.o); g.p(cx + rw, y - 2, P.o); g.p(cx - rw - 1, y - 1, o.ridgeC || '#e6eef0'); g.p(cx + rw, y - 1, o.ridgeC || '#e6eef0');
    g.r(x + 1, y + rh, w - 2, 1, T.n); g.r(x + 2, y + rh - 1, w - 4, 1, T.B); // eave, tips curl up
    g.p(x, y + rh - 1, P.o); g.p(x - 1, y + rh - 2, P.o); g.p(x + w - 1, y + rh - 1, P.o); g.p(x + w, y + rh - 2, P.o); g.p(x, y + rh - 2, T.B); g.p(x + w - 1, y + rh - 2, T.B);
  };
  A.city = COLORS.map(c => [0, 1].map(v => bake(26, 27, g => {
    const T = { n: mix(P.n, c.dark, 0.2), b: mix(P.b, c.main, 0.13), B: mix(P.B, c.light, 0.2) };
    shade(g, 13, 24, 12, 2.5); hanok(g, v ? 2 : 11, 3, 13, 5, 5, T); hanok(g, v ? 13 : 1, 6, 12, 5, 5, T); hanok(g, 3, 13, 20, 6, 6, T, { ridge: 0.6 }); g.r(4, 25, 18, 1, P.e);
    for (const x of [8, 15]) { g.r(x, 20, 3, 4, c.main); g.r(x, 20, 3, 1, c.light); } // cloth in the country colour
  }, 13, 26)));
  A.palace = COLORS.map((c, k) => bake(42, 42, g => {
    const T = { n: mix(c.dark, '#2d3c52', 0.35), b: mix(c.main, '#54708c', 0.3), B: mix(c.light, '#9dbdd2', 0.3) };
    shade(g, 21, 38, 20, 3, 0.3);
    g.r(3, 35, 36, 5, P.o); g.r(4, 35, 34, 2, '#e9e1d0'); g.r(4, 37, 34, 2, '#b9ad9b'); g.r(18, 35, 6, 4, '#f7f0e0'); g.r(18, 37, 6, 1, '#b9ad9b');
    hanok(g, 10, 8, 22, 7, 5, T, { ridge: 0.55, ridgeC: P.g, band: '#3f9a78' });
    hanok(g, 5, 20, 32, 8, 8, T, { ridge: 0.7, ridgeC: P.g, band: '#3f9a78', door: 6 });
    g.r(20, 4, 2, 3, P.g); g.p(20, 3, P.o); g.p(21, 3, P.o);
    for (const x of [2, 39]) { g.r(x, 12, 1, 26, P.j); g.p(x, 11, P.g); }
  }, 21, 40));
  A.fort = COLORS.map((c, k) => bake(22, 32, g => {
    shade(g, 11, 29, 10, 2.5, 0.3);
    g.r(11, 1, 1, 12, P.j); g.p(11, 0, P.g);
    g.r(5, 9, 12, 1, P.o); g.r(4, 10, 14, 2, P.h); g.r(4, 10, 14, 1, P.H); g.r(3, 12, 16, 1, P.o); // tower roof
    g.r(6, 13, 10, 8, P.j); g.r(7, 13, 8, 3, P.k); g.r(6, 16, 10, 2, P.H); g.r(6, 13, 1, 8, P.h); g.r(15, 13, 1, 8, P.h); g.r(9, 13, 3, 3, COLORS[k].main); g.r(9, 13, 3, 1, P.f);
    for (let x = 1; x < 21; x += 3) { g.r(x, 17, 3, 4, P.o); g.r(x + 0, 18, 2, 4, P.H); g.p(x + 1, 18, P.h); } // pointed logs
    g.r(1, 21, 20, 9, P.o); g.r(2, 21, 18, 8, '#c79a62'); g.r(2, 21, 18, 1, '#e7c48c'); g.r(2, 27, 18, 2, '#9a7044');
    for (let n = 0; n < 9; n++) g.r(3 + (n * 7) % 16, 23 + (n * 2) % 5, 2, 1, n & 1 ? '#a97d4b' : '#dcb47b');
    g.r(8, 23, 6, 6, P.o); g.r(9, 24, 4, 5, P.h); g.r(10, 24, 1, 5, P.j); g.r(12, 24, 1, 5, P.j);
  }, 11, 31));
  const stall = (g, x, y, w, a, b) => { g.r(x + 1, y + 4, w - 2, 6, P.o); g.r(x + 2, y + 5, w - 4, 2, P.j); g.r(x + 1, y + 7, w - 2, 3, P.h); g.r(x + 1, y + 7, w - 2, 1, P.H); for (let i = 0; i < w; i++) { const c = ((i / 2) | 0) & 1 ? b : a; g.r(x + i, y + 1, 1, 3, c); if (((i / 2) | 0) & 1) g.p(x + i, y + 4, b); } g.r(x, y, w, 1, P.o); g.p(x - 1, y + 1, P.o); g.p(x + w, y + 1, P.o); for (let i = 2; i < w - 2; i += 2) g.p(x + i, y + 6, ['#ff6a4a', '#ffd24a', '#7ed05a'][(i / 2) % 3]); };
  A.market = COLORS.map(c => [0, 1].map(v => bake(22, 22, g => { shade(g, 11, 19, 10, 2.5); stall(g, v ? 2 : 9, 1, 11, v ? '#2f9a8c' : '#e8b73c', '#fff3d8'); stall(g, v ? 8 : 2, 9, 12, c.main, '#fff8e6'); g.r(v ? 3 : 16, 15, 3, 4, P.o); g.r(v ? 3 : 16, 15, 3, 1, P.S); g.r(v ? 4 : 17, 16, 1, 2, P.s); }, 11, 20)));

  // ---- land
  const LEAF = [['#2f6e35', '#47913f', '#7fbb4f'], ['#2a6338', '#3c8442', '#6bab4c'], ['#3b7a33', '#5aa03c', '#9acb58']], LINE = '#24482a';
  const tree = (g, x, y, r, n) => { g.r(x - 1, y - 2, 2, 3, P.j); blob(g, x, y - 2 - r, r, r, LEAF[n % 3], LINE, n); };
  const pine = (g, x, y) => { g.r(x, y - 9, 1, 10, '#a35a34'); g.r(x + 1, y - 5, 1, 6, '#6e3b26'); blob(g, x - 1, y - 6, 4, 1.6, LEAF[1], LINE, 5); blob(g, x + 1, y - 10, 3.4, 2, LEAF[1], LINE, 6); };
  A.forest = [0, 1, 2, 3].map(v => bake(22, 26, g => {
    shade(g, 11, 22, 10, 3);
    if (v === 0) { tree(g, 6, 15, 4, 1); pine(g, 15, 16); tree(g, 11, 24, 4, 0); }
    if (v === 1) { pine(g, 6, 15); tree(g, 15, 15, 4, 0); tree(g, 6, 23, 3, 2); tree(g, 15, 24, 3, 1); }
    if (v === 2) { tree(g, 10, 14, 4, 2); tree(g, 5, 22, 4, 1); pine(g, 16, 23); }
    if (v === 3) { tree(g, 5, 16, 3, 0); tree(g, 14, 16, 4, 1); pine(g, 8, 24); tree(g, 16, 24, 3, 2); }
  }, 11, 24));
  const bare = (g, x, y, h) => { g.r(x, y - h, 1, h, '#5a504a'); g.r(x + 1, y - h + 3, 1, h - 3, '#3d3632'); g.p(x - 1, y - h + 2, '#5a504a'); g.p(x - 2, y - h + 1, '#5a504a'); g.p(x + 2, y - h + 3, '#5a504a'); g.p(x + 3, y - h + 2, '#5a504a'); };
  A.deadwood = [0, 1].map(v => bake(20, 20, g => { shade(g, 10, 17, 8, 2, 0.18); bare(g, v ? 5 : 13, 13, 8); bare(g, v ? 12 : 6, 18, 9); g.r(v ? 5 : 13, 16, 3, 2, '#4a423e'); g.r(v ? 5 : 13, 16, 3, 1, '#8b8078'); }, 10, 18));
  const ROCK = '#5b5347';
  const peak = (g, cx, top, bot, half, sd) => { for (let y = top; y <= bot; y++) { const t = (y - top) / (bot - top), j = Math.round((hash(y >> 1, sd) - 0.5) * 2), hw = 0.8 + half * Math.pow(t, 0.9), a = Math.round(cx - hw) + (t > 0.1 ? j : 0), b = Math.round(cx + hw); g.p(a - 1, y, ROCK); g.p(b + 1, y, ROCK); for (let x = a; x <= b; x++) { const split = cx + Math.round(Math.sin(y * 0.9 + sd) * 1.2 + t * 1.5), green = t > 0.42 + hash(x >> 1, y >> 1, sd) * 0.4, n = hash(x, y, sd) < 0.12; g.p(x, y, x <= split ? (green ? (n ? '#6f9a4a' : '#82aa57') : t < 0.16 ? '#f4ead6' : n ? '#a8977c' : '#c3b395') : (green ? (n ? '#4c7840' : '#5a8848') : n ? '#736654' : '#8c7d68')); } } g.r(cx - 1, top - 1, 3, 1, ROCK); };
  const knoll = (g, cx, cy, rx, ry, sd) => { oval(g, cx, cy, rx + 1, ry + 1, '#3f6338'); oval(g, cx, cy, rx, ry, '#5a8848'); oval(g, cx - 1, cy - 1, rx - 1.6, ry - 1.3, '#82aa57'); for (let n = 0; n < 5; n++) g.p(cx - rx * 0.5 + hash(n, sd) * rx, cy - ry * 0.6 + hash(n, sd, 2) * ry, '#a3c56c'); };
  A.mount = [0, 1, 2].map(v => bake(28, 31, g => { shade(g, 15, 27, 12, 3, 0.28);
    if (v === 0) { knoll(g, 20, 24, 6, 4, 1); peak(g, 11, 3, 27, 10, 1); }
    if (v === 1) { knoll(g, 6, 24, 5, 4, 2); peak(g, 16, 1, 27, 11, 2); }
    if (v === 2) { peak(g, 19, 9, 26, 7, 3); peak(g, 10, 5, 27, 9, 7); }
  }, 14, 28));
  A.hill = [0, 1].map(v => bake(24, 18, g => { shade(g, 13, 14, 10, 3, 0.24); knoll(g, v ? 16 : 8, 8, 6, 5, 3 + v); knoll(g, v ? 9 : 14, 11, 8, 5, 5 + v); g.r(v ? 15 : 5, 12, 3, 2, '#8c7d68'); g.r(v ? 15 : 5, 12, 3, 1, '#d6c8ac'); if (v) { g.r(8, 3, 1, 4, P.j); blob(g, 8, 3, 2, 2, LEAF[1], LINE, 3); } }, 12, 16));
  // burnt or taken land: a few stubs, nothing worth having
  const CH = '#3a322f', CL = '#7d746c';
  A.ruin = [0, 1, 2, 3].map(v => bake(18, 13, g => {
    shade(g, 9, 11, 7, 1.5, 0.2); const post = (x, y, h) => { g.r(x, y - h, 2, h, CH); g.p(x, y - h, CL); g.p(x, y - h + 1, '#5a504a'); };
    if (v === 0) { post(3, 9, 6); post(12, 10, 8); g.r(5, 10, 6, 1, CH); g.r(6, 11, 4, 1, CL); }
    if (v === 1) { g.r(4, 6, 2, 5, '#8c837a'); g.r(4, 5, 2, 1, '#bdb4aa'); g.r(6, 8, 5, 3, '#8c837a'); g.r(6, 8, 5, 1, '#bdb4aa'); post(13, 11, 5); }
    if (v === 2) { post(7, 8, 4); g.r(3, 10, 3, 2, '#8c837a'); g.r(3, 10, 3, 1, '#b9b0a6'); g.r(11, 9, 4, 2, CH); g.r(11, 9, 4, 1, CL); }
    if (v === 3) { post(5, 10, 3); post(11, 8, 3); g.r(8, 11, 3, 1, CL); }
  }, 9, 12));
  A.farmer = [0, 1].map(f => bake(9, 10, g => { shade(g, 4, 8, 3, 1); art(g, 1, f, ['..oo...', '.oSSo..', 'oSSSso.', '.ofko..', '.onbo..', '.onbo..']); g.r(3, 6 + f, 1, 3 - f, P.j); g.r(5, 6 + f, 1, 3 - f, P.j); if (f) g.r(0, 6, 2, 1, P.h); else { g.r(6, 1, 1, 5, P.h); g.r(6, 0, 2, 1, P.M); } }, 4, 9));

  // ---- units
  const MAN = [['..ooo..', '.omMMo.', 'omMMMMo', '.offfo.', 'oCCCCCo', 'oCLCCDo', 'oCCgCDo', '.oDDDo.', '.okoko.', '.ok.ko.'], ['..ooo..', '.omMMo.', 'omMMMMo', '.offfo.', 'oCCCCCo', 'oCLCCDo', 'oCCgCDo', '.oDDDo.', '..okko.', '..oko..']];
  const soldier = (pal, f) => g => { shade(g, 4, 12, 4, 1.2, 0.3); g.r(8, 0, 1, 11, P.h); g.r(8, 0, 1, 3, pal.m); g.p(7, 2, pal.M); art(g, 1, 2, MAN[f], pal); };
  A.man = COLORS.map((c, k) => [0, 1].map(f => both(10, 14, soldier(countryPal(k), f), 5, 13)));
  A.manHungry = COLORS.map((c, k) => [0, 1].map(f => both(10, 14, soldier(countryPal(k, true), f), 5, 13)));
  const HOOD = ['..ooo..', '.oxXxo.', 'oxxxxxo', 'oxtxtxo', '.oxxxo.', 'oXxrxxo', 'oxxxxxo', 'oxxxxxo', '.oxoxo.'];
  A.bandit = [0, 1].map(f => both(10, 12, g => { shade(g, 4, 10, 4, 1.2, 0.3); g.r(8, 3 + f, 1, 6, P.h); g.r(8, 1 + f, 1, 3, P.m); art(g, 1, 1 + (f ? 0 : 0), HOOD); }, 5, 11));
  const PIR = ['..ooo..', '.ottto.', 'ortttro', '.offfo.', 'oxxxxxo', 'oxXtxxo', 'oxxtxxo', '.oxxxo.', '.okoko.', '.ok.ko.'];
  A.pirate = [0, 1].map(f => both(12, 14, g => { shade(g, 4, 12, 4, 1.2, 0.3); art(g, 1, 2, f ? [...PIR.slice(0, 8), '..okko.', '..oko..'] : PIR); g.r(8, 7, 1, 2, P.h); g.r(9, 4, 1, 3, P.m); g.r(10, 2, 1, 3, P.m); }, 5, 13));
  // flags: three waves, then the drooping one
  const flag = (c, d, l, mark) => [0, 1, 2].map(f => bake(13, 19, g => { g.r(0, 0, 1, 19, P.j); g.p(0, 0, P.g); for (let x = 1; x < 12; x++) { const y = 1 + Math.round(Math.sin(x * 0.75 - f * 2.09) * 0.9 * (x / 8)); g.r(x, y, 1, 8, P.o); if (x < 11) { g.r(x, y + 1, 1, 6, x % 5 === (f + 3) % 5 ? l : c); g.p(x, y + 6, d); } } if (mark) { g.r(4, 2, 4, 4, '#f5efe0'); g.r(5, 3, 2, 1, c); g.r(4, 6, 1, 1, '#f5efe0'); g.r(7, 6, 1, 1, '#f5efe0'); } }, 0, 19));
  A.flag = COLORS.map(c => flag(c.main, c.dark, c.light)); A.darkFlag = flag('#2a2530', '#15121a', '#4a4354', true);
  A.pennant = COLORS.map(c => [0, 1, 2].map(f => bake(8, 8, g => { for (let x = 0; x < 7; x++) { const y = Math.round(Math.sin(x * 0.9 - f * 2.09) * 0.8 * (x / 6)); g.r(x, y + 1, 1, 6, P.o); if (x < 6) g.r(x, y + 2, 1, 4, x === (f * 2) % 6 ? c.light : c.main); } }, 0, 1)));
  A.droop = COLORS.map((c, k) => { const q = countryPal(k, true); return bake(6, 19, g => { g.r(0, 0, 1, 19, P.j); g.r(1, 1, 3, 12, P.o); g.r(4, 2, 1, 8, P.o); g.r(1, 2, 2, 10, q.C); g.r(3, 3, 1, 7, q.D); }, 0, 19); });
  const ox = (g, x, y, f) => { g.r(x, y, 7, 5, P.o); g.r(x + 1, y + 1, 5, 3, '#b5713a'); g.r(x + 1, y + 1, 5, 1, '#d99a5a'); g.r(x + 5, y - 2, 4, 5, P.o); g.r(x + 6, y - 1, 2, 3, '#b5713a'); g.p(x + 8, y + 1, '#f0d0a8'); g.p(x + 5, y - 3, P.t); g.p(x + 8, y - 3, P.t); g.r(x + 1 + f, y + 5, 1, 2, P.o); g.r(x + 5 - f, y + 5, 1, 2, P.o); };
  A.cart = COLORS.map(c => [0, 1].map(f => both(23, 16, g => {
    shade(g, 11, 14, 10, 1.4, 0.3); ox(g, 13, 8, f); g.r(1, 8, 13, 3, P.o); g.r(2, 9, 12, 1, P.H);
    g.r(2, 2, 9, 7, P.o); g.r(3, 3, 7, 5, c.main); g.r(3, 3, 7, 1, c.light); g.r(3, 5, 7, 1, '#fff3d8'); g.r(3, 7, 7, 1, c.dark);
    oval(g, 6, 12, 3, 3, P.o); oval(g, 6, 12, 2, 2, P.H); g.p(6, 12, P.o); if (f) { g.p(5, 11, P.o); g.p(7, 13, P.o); g.p(7, 11, P.o); g.p(5, 13, P.o); } else { g.r(6, 10, 1, 5, P.o); g.r(4, 12, 5, 1, P.o); }
  }, 11, 15)));
  A.tipped = COLORS.map(c => both(22, 16, g => { shade(g, 10, 14, 9, 1.4, 0.3); g.r(3, 5, 4, 10, P.o); g.r(4, 6, 2, 8, P.H); oval(g, 7, 5, 3.3, 3.3, P.o); oval(g, 7, 5, 2.2, 2.2, P.H); g.p(7, 5, P.o); g.r(8, 9, 7, 6, P.o); g.r(9, 10, 5, 4, c.main); g.r(9, 10, 5, 1, c.light); g.r(15, 12, 3, 3, P.o); g.r(16, 13, 1, 1, P.S); g.r(18, 13, 2, 2, P.g); g.r(13, 7, 2, 2, P.g); }, 10, 15));
  A.boat = both(34, 34, g => {
    oval(g, 17, 30, 16, 2.6, 'rgba(255,255,255,.35)');
    g.r(16, 1, 2, 24, P.j); for (let y = 3; y < 20; y++) { const b = Math.round(Math.sin((y - 3) / 17 * Math.PI) * 3); g.r(6, y, 21 + b, 1, P.o); g.r(7, y, 19 + b, 1, (y - 3) % 4 === 0 ? '#1d1924' : y < 9 ? '#4b4356' : '#37303f'); } g.r(6, 2, 21, 1, P.h); g.r(6, 20, 21, 1, P.h);
    oval(g, 16, 11, 4, 4, '#efe7d4'); g.r(14, 10, 2, 2, '#37303f'); g.r(17, 10, 2, 2, '#37303f'); g.r(15, 14, 3, 1, '#37303f');
    for (let y = 23; y < 31; y++) { const e = Math.round((y - 23) * 0.9); g.r(2 + e, y, 30 - e * 2, 1, P.o); g.r(3 + e, y, 28 - e * 2, 1, y === 24 ? '#a5683a' : y < 27 ? '#7a4526' : '#55301c'); } g.r(1, 20, 2, 5, P.o); g.r(31, 20, 2, 5, P.o); g.r(3, 26, 27, 1, '#3a2016');
  }, 17, 30);

  // ---- signs and effects
  A.bowl = bake(19, 18, g => { g.r(2, 0, 15, 14, P.o); g.r(0, 2, 19, 10, P.o); g.r(1, 2, 17, 10, '#e9e6de'); g.r(2, 1, 15, 12, '#e9e6de'); g.r(8, 14, 3, 1, P.o); g.p(9, 15, P.o); g.p(9, 13, '#e9e6de');
    oval(g, 9, 5, 6.4, 2.6, P.o); oval(g, 9, 5, 5.4, 1.6, '#8c8a90'); g.r(6, 5, 7, 1, '#5d5a62'); for (let y = 6; y < 12; y++) { const w = [6, 6, 5, 4, 3, 2][y - 6]; g.p(9 - w - 1, y, P.o); g.p(9 + w + 1, y, P.o); if (y > 6) g.r(9 - w, y, w * 2 + 1, 1, y === 8 ? '#3f74b8' : '#fffdf6'); } g.r(4, 7, 11, 1, P.o); g.r(5, 7, 9, 1, '#fffdf6'); g.r(7, 12, 5, 1, P.o); }, 9, 16);
  A.cloth = [0, 1].map(f => bake(9, 17, g => { g.r(0, 0, 1, 17, P.j); g.r(1, 1, 7, 10, P.o); g.r(1, 2, 6, 8, '#ffffff'); g.r(5 + f, 2, 1, 8, '#d8d2e2'); g.r(2, 5, 4, 1, '#c2338c'); g.r(3, 4, 2, 3, '#c2338c'); }, 0, 17));
  A.haze = [0, 1, 2, 3].map(f => bake(22, 15, g => { const c = a => `rgba(190,52,140,${a})`; for (let y = 0; y < 15; y++) for (let x = 0; x < 22; x++) { const q = Math.min(((x - 7 - f) / 7) ** 2 + ((y - 8) / 5) ** 2, ((x - 15 + f) / 6) ** 2 + ((y - 6) / 5) ** 2); if (q < 1) g.p(x, y, q < 0.3 ? c(0.62) : q < 0.7 || (x + y) % 2 ? c(0.42) : c(0.2)); } }, 11, 8));
  A.smoke = [0, 1, 2, 3, 4].map(f => bake(9, 9, g => { const r = 1.3 + f * 0.62, a = [0.85, 0.75, 0.55, 0.36, 0.18][f]; oval(g, 4, 4, r, r, `rgba(226,222,214,${a})`); oval(g, 3.6, 3.4, r * 0.6, r * 0.6, `rgba(255,255,255,${a * 0.7})`); }, 4, 4));
  A.soot = [0, 1, 2, 3, 4].map(f => bake(15, 15, g => { const r = 2.5 + f * 1.05, a = [0.8, 0.7, 0.52, 0.34, 0.16][f]; oval(g, 7, 7, r, r, `rgba(66,56,54,${a})`); oval(g, 6, 6, r * 0.55, r * 0.55, `rgba(128,112,104,${a * 0.8})`); }, 7, 7));
  A.dust = [0, 1, 2, 3].map(f => bake(13, 13, g => { const r = 2 + f * 1.1, a = [0.95, 0.8, 0.55, 0.28][f]; oval(g, 6, 6, r, r, `rgba(236,214,166,${a})`); oval(g, 5, 5, r * 0.5, r * 0.5, `rgba(255,246,222,${a})`); }, 6, 6));
  A.flame = [0, 1, 2].map(f => bake(13, 17, g => { for (let y = 0; y < 16; y++) { const t = y / 15, hw = 5.2 * Math.pow(t, 0.7) * (t > 0.85 ? 0.8 : 1), sw = Math.sin(y * 0.7 + f * 2.1) * 1.7 * (1 - t); for (let x = 0; x < 13; x++) { const q = Math.abs(x - 6 - sw) / (hw + 0.01); if (q < 1) g.p(x, y, q > 0.72 ? '#d9381e' : q > 0.42 || y < 6 ? '#ff8a1f' : y < 10 ? '#ffc93c' : '#fff2a8'); } } }, 6, 16));
  A.campfire = [0, 1, 2].map(f => bake(9, 10, g => { g.r(1, 8, 7, 1, P.j); g.r(2, 9, 5, 1, P.o); for (let y = 0; y < 8; y++) { const hw = 0.6 + y * 0.35, sw = Math.sin(y + f * 2.1) * (7 - y) * 0.2; for (let x = 0; x < 9; x++) { const q = Math.abs(x - 4 - sw) / hw; if (q < 1) g.p(x, y, q > 0.6 || y < 3 ? '#ff7a1c' : '#ffe07a'); } } }, 4, 10));
  A.spark = [0, 1, 2].map(f => bake(17, 17, g => { const L = [5, 8, 7][f], c0 = '#ffffff', c1 = ['#ffe25a', '#ffe25a', '#ff9a3c'][f]; for (let n = 1; n <= L; n++) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { if (f === 2 && n < 4) continue; g.p(8 + x * n, 8 + y * n, n < L - 2 ? c0 : c1); if (n < L * 0.5) { g.p(8 + x * n + y, 8 + y * n + x, c1); g.p(8 + x * n - y, 8 + y * n - x, c1); } } for (let n = 1; n < L * 0.6; n++) for (const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) if (f < 2 || n > 2) g.p(8 + x * n, 8 + y * n, c1); if (f < 2) g.r(7, 7, 3, 3, c0); }, 8, 8));
  A.star = [0, 1, 2].map(f => bake(7, 7, g => { const c = '#fff6b8'; g.r(3, 3 - f, 1, 1 + f * 2, f === 2 ? '#ffd24a' : c); g.r(3 - f, 3, 1 + f * 2, 1, f === 2 ? '#ffd24a' : c); g.p(3, 3, '#ffffff'); }, 3, 3));
  A.glint = [0, 1].map(f => bake(9, 3, g => { const c = 'rgba(235,252,255,.7)'; if (f) { g.r(1, 1, 3, 1, c); g.r(4, 0, 3, 1, c); } else { g.r(2, 1, 5, 1, c); } }, 4, 1));
}

// ================================================================================================
// 3. GROUND. One 512x512 picture, only the tiles that changed are computed again.
// Shore, borders and grey land are smoothed between tile centres so they run round instead of in steps.
// ================================================================================================
const GRASS = { wild: ['#8fc45a', '#9dce63', '#aed76f', '#7cb350'], dry: ['#cdb868', '#d8c476', '#e3d188', '#bca559'], wood: ['#77ad50', '#83b857', '#90c160', '#689d47'], grey: ['#9c9a98', '#a6a4a1', '#b0aeaa', '#868483'] };
const WATERC = ['#8fdcd8', '#63c0d2', '#4ba9c9', '#3f98bf', '#3a8fb8'].map(u32), FOAM = u32('#effaf0'), SAND = ['#f3dfa6', '#ead193'].map(u32), BANK = u32('#b88d55');
const ROAD = [u32('#f6e6bd'), u32('#e9d3a0')], ROADE = u32('#b28d55'), YARD = [u32('#e4cd98'), u32('#d8bd84')], ASHROAD = [u32('#c9c2b4'), u32('#bdb5a7')], ASHE = u32('#8b847a');
const TINT = ['#5fb0e6', '#ff6a80', '#c58afa', '#ffd93c'], TINTS = [0.42, 0.54, 0.6, 0.46];
let G = null;
function bakeGround() {
  const smooth = (cell, sd) => (x, y) => { const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy, s = t => t * t * (3 - 2 * t), a = hash(ix, iy, sd), b = hash(ix + 1, iy, sd), c = hash(ix, iy + 1, sd), d = hash(ix + 1, iy + 1, sd); return (a + (b - a) * s(u)) * (1 - s(v)) + (c + (d - c) * s(u)) * s(v); };
  G = { tone: new Uint8Array(W * W), wob: new Float32Array(W * W), col: {}, field: [] };
  const big = smooth(26, 1), mid = smooth(7, 2), wb = smooth(6, 3);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const v = big(x, y) * 0.65 + mid(x, y) * 0.35 + (hash(x, y, 4) - 0.5) * 0.1; G.tone[y * W + x] = v < 0.4 ? 0 : v < 0.62 ? 1 : 2; G.wob[y * W + x] = wb(x, y) - 0.5; }
  for (let n = 0; n < 2600; n++) { const x = 1 + (hash(n, 7) * (W - 3)) | 0, y = 1 + (hash(n, 8) * (W - 3)) | 0, p = y * W + x; G.tone[p] = 3; G.tone[p + 1 - W] = 3; if (n & 1) G.tone[p + 2] = 3; } // tufts
  G.crack = new Uint8Array(W * W); const cs = 7, cpx = (a, b) => [(a + 0.1 + hash(a, b, 41) * 0.8) * cs, (b + 0.1 + hash(a, b, 42) * 0.8) * cs];
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const a = (x / cs) | 0, b = (y / cs) | 0; let d1 = 1e9, d2 = 1e9, id = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const [u, v] = cpx(a + i, b + j), d = Math.hypot(u - x - 0.5, v - y - 0.5); if (d < d1) { d2 = d1; d1 = d; id = hash(a + i, b + j, 43); } else if (d < d2) d2 = d; } G.crack[y * W + x] = d2 - d1 < 0.85 ? 3 : id < 0.3 ? 1 : id < 0.5 ? 2 : 0; }
  for (const key in GRASS) { G.col[key] = [-1, 0, 1, 2, 3].map(k => GRASS[key].map(h => u32(k < 0 ? h : key === 'grey' ? mix(h, COLORS[k].main, 0.07) : mix(h, TINT[k], TINTS[k] * (key === 'wood' ? 0.7 : key === 'dry' ? 0.66 : 1))))); }
  // fields: [bare, green, golden, cracked], two furrow directions, tinted a little per owner
  const F = [['#a8764a', '#c08c5a', '#855a38', '#6f4a2e'], ['#4f9e35', '#86c948', '#35742c', '#2d5f2a'], ['#f5c22e', '#ffe680', '#cf8f1a', '#a8701a'], ['#b58c60', '#c29a6e', '#a87e54', '#7d5a3b']];
  for (let st = 0; st < 4; st++) G.field.push([0, 1].map(dir => [-1, 0, 1, 2, 3].map(k => {
    const t = new Uint32Array(256), c = F[st].map(h => u32(k < 0 ? h : mix(h, COLORS[k].main, 0.1)));
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const a = dir ? x : y, b = dir ? y : x, r = a % 4; let v = r === 0 ? 2 : r === 1 ? 1 : 0;
      if (st === 1) v = r === 0 ? 2 : (b + (a >> 2)) % 3 === 0 ? 0 : r === 1 ? 1 : 0;
      if (st === 2) v = r === 0 ? 2 : r === 1 ? (hash(b, a >> 2, 9) < 0.75 ? 1 : 0) : r === 3 && hash(b, a, 9) < 0.35 ? 2 : 0;
      t[y * 16 + x] = c[v];
    }
    return { t, c, edge: c[3], dike: c[2], straw: u32('#dcc07a') };
  })));
  G.main = COLORS.map(c => u32(c.main)); G.dark = COLORS.map(c => u32(c.dark)); G.lightc = COLORS.map(c => u32(mix(c.main, c.light, 0.45)));
  G.bloom = ['#fff6d8', '#ffd257', '#ff9fb0'].map(u32);
  // for every pixel of a tile: which neighbours it lies between, and how much of each
  G.qx = new Int8Array(16); G.qw = new Float32Array(16); for (let p = 0; p < 16; p++) { const u = (p + 0.5) / 16 - 0.5; G.qx[p] = u < 0 ? -1 : 1; G.qw[p] = Math.abs(u); }
}

function makeGround() {
  const cv = document.createElement('canvas'); cv.width = cv.height = W; const ctx = cv.getContext('2d', { willReadFrequently: true }); // kept off the GPU: small updates stall there
  const img = ctx.createImageData(W, W), px = new Uint32Array(img.data.buffer);
  const code = new Int32Array(NN).fill(-1), vown = new Int8Array(NN), ownPix = new Int8Array(W * W).fill(-1), wet = new Uint8Array(W * W); // wet: 0 land, 1.. water shade, 9 sand
  const todo = new Uint8Array(NN), dep = new Float32Array(NN); let landKey = -1, lastDry = null, left = 0;
  const cl = v => v < 0 ? 0 : v > N - 1 ? N - 1 : v;
  const order = Array.from({ length: NN }, (_, i) => i).sort((a, b) => hash(a, 3) - hash(b, 3));

  function shore(S) { // once per map
    const q = []; dep.fill(99); for (let i = 0; i < NN; i++) if (S.terr[i] !== WATER) { dep[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h], x = i % N, y = (i / N) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= N || b >= N) continue; const j = b * N + a; if (dep[j] > dep[i] + 1) { dep[j] = dep[i] + 1; q.push(j); } } }
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const tx = x >> 4, ty = y >> 4, ax = x & 15, ay = y & 15, nx = cl(tx + G.qx[ax]), ny = cl(ty + G.qx[ay]), wx = G.qw[ax], wy = G.qw[ay], a = ty * N + tx, b = ty * N + nx, c = ny * N + tx, d = ny * N + nx;
      const w0 = (1 - wx) * (1 - wy), w1 = wx * (1 - wy), w2 = (1 - wx) * wy, w3 = wx * wy, land = i => S.terr[i] !== WATER ? 1 : 0;
      const L = w0 * land(a) + w1 * land(b) + w2 * land(c) + w3 * land(d) + G.wob[y * W + x] * 0.22, D = w0 * dep[a] + w1 * dep[b] + w2 * dep[c] + w3 * dep[d] + G.wob[y * W + x] * 0.7;
      wet[y * W + x] = L >= 0.6 ? 0 : L >= 0.5 ? 9 : L > 0.455 ? 8 : L > 0.34 ? 1 : D < 1.25 ? 2 : D < 2.1 ? 3 : D < 3 ? 4 : 5;
    }
  }
  function owners(S) { // mountains inside a country count as its land, so the border runs round the country and not round every rock
    for (let i = 0; i < NN; i++) vown[i] = S.own[i];
    for (let n = 0; n < 2; n++) for (let i = 0; i < NN; i++) if (S.terr[i] === MOUNT && vown[i] < 0) { const x = i % N, y = (i / N) | 0; let k = -1, c = 0, other = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= N || b >= N) continue; const j = b * N + a; if (S.terr[j] === WATER) continue; if (vown[j] < 0) { if (S.terr[j] !== MOUNT) other++; continue; } if (k < 0 || vown[j] === k) { k = vown[j]; c++; } else other += 2; } if (c > other) vown[i] = k; }
  }
  function ownTile(S, i) {
    const tx = i % N, ty = (i / N) | 0, v = vown, T = S.terr;
    for (let qy = -1; qy < 2; qy += 2) for (let qx = -1; qx < 2; qx += 2) {
      const nx = cl(tx + qx), ny = cl(ty + qy), b = ty * N + nx, c = ny * N + tx, d = ny * N + nx, x0 = tx * 16 + (qx > 0 ? 8 : 0), y0 = ty * 16 + (qy > 0 ? 8 : 0);
      const o = T[i] === WATER ? -2 : v[i], o1 = T[b] === WATER ? -2 : v[b], o2 = T[c] === WATER ? -2 : v[c], o3 = T[d] === WATER ? -2 : v[d];
      if (o === o1 && o === o2 && o === o3) { for (let y = y0; y < y0 + 8; y++) ownPix.fill(o < 0 ? -1 : o, y * W + x0, y * W + x0 + 8); continue; }
      for (let y = y0; y < y0 + 8; y++) for (let x = x0; x < x0 + 8; x++) {
        const wx = G.qw[x & 15], wy = G.qw[y & 15], w0 = (1 - wx) * (1 - wy), w1 = wx * (1 - wy), w2 = (1 - wx) * wy, w3 = wx * wy; let best = -1, bw = 0;
        for (const k of [o, o1, o2, o3]) { if (k === -2) continue; const w = (k === o ? w0 : 0) + (k === o1 ? w1 : 0) + (k === o2 ? w2 : 0) + (k === o3 ? w3 : 0); if (w > bw) { bw = w; best = k; } }
        ownPix[y * W + x] = best;
      }
    }
  }
  const isField = (S, x, y) => x >= 0 && y >= 0 && x < N && y < N && S.kind[y * N + x] === FIELD;
  const seam = (o, at) => { for (const [a, b] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) { const k = at(a, b); if (k !== o && k >= 0) return true; } return false; };
  const hasRoad = (S, x, y) => x >= 0 && y >= 0 && x < N && y < N && S.road[y * N + x];
  function paint(S, i) {
    const tx = i % N, ty = (i / N) | 0, X0 = tx * 16, Y0 = ty * 16, kind = S.kind[i], T = S.terr, dead = j => T[j] !== WATER && !S.live[j] ? 1 : 0, wood = j => T[j] === FOREST || T[j] === MOUNT ? 1 : 0;
    const base = S.dry ? G.col.dry : G.col.wild, dir = hash(tx >> 1, ty >> 1, 6) < 0.5 ? 0 : 1;
    const fld = kind === FIELD ? G.field[S.dry ? 3 : clamp(S.lvl[i], 1, 3) - 1][dir] : null, e = fld ? [isField(S, tx - 1, ty), isField(S, tx + 1, ty), isField(S, tx, ty - 1), isField(S, tx, ty + 1)] : null;
    const road = S.road[i], r = road ? [hasRoad(S, tx - 1, ty), hasRoad(S, tx + 1, ty), hasRoad(S, tx, ty - 1), hasRoad(S, tx, ty + 1)] : null;
    const yard = kind === HOUSE || kind === PALACE || kind === MARKET || kind === FORT ? (kind === PALACE ? 9 : 7.4) : 0, grey = !S.live[i], flower = hash(i, 21) < 0.16 && !S.dry && kind === NONE && !grey;
    let inner = true, mixed = false; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const j = cl(ty + b) * N + cl(tx + a); if (vown[j] !== vown[i] && T[j] !== WATER) inner = false; if (T[j] === WATER || dead(j) !== dead(i) || wood(j) !== wood(i)) mixed = true; }
    const di = dead(i), wi = wood(i);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const p = (Y0 + y) * W + X0 + x, w = wet[p]; let c;
      if (w && w < 9) { px[p] = w === 8 ? FOAM : WATERC[w - 1]; continue; }
      const o = ownPix[p], tone = G.tone[p];
      if (w === 9) c = Y0 + y < W - 1 && wet[p + W] && wet[p + W] < 9 ? BANK : SAND[tone & 1];
      else {
        let gr = di, wd = wi;
        if (mixed) { const nx = cl(tx + G.qx[x]), ny = cl(ty + G.qx[y]), wx = G.qw[x], wy = G.qw[y], b = ty * N + nx, d = ny * N + tx, f = ny * N + nx, w0 = (1 - wx) * (1 - wy), w1 = wx * (1 - wy), w2 = (1 - wx) * wy, w3 = wx * wy; gr = w0 * di + w1 * dead(b) + w2 * dead(d) + w3 * dead(f) + G.wob[p] * 0.3 > 0.5; wd = w0 * wi + w1 * wood(b) + w2 * wood(d) + w3 * wood(f) + G.wob[p] * 0.4 > 0.55; }
        if (gr) c = G.col.grey[o + 1][tone];
        else if (!S.dry && wd) c = G.col.wood[o + 1][tone];
        else c = base[o + 1][tone];
        if (flower && x > 2 && y > 2 && hash(x >> 1, y >> 1, i) < 0.05 && (x & 1) && (y & 1)) c = G.bloom[i % 3];
        if (fld && !gr) { const q = fld[o + 1]; const l = e[0] ? 0 : 1, rr = e[1] ? 15 : 14, t = e[2] ? 0 : 1, bb = e[3] ? 15 : 14; if (x >= l && x <= rr && y >= t && y <= bb) c = (x === l && !e[0]) || (x === rr && !e[1]) || (y === t && !e[2]) || (y === bb && !e[3]) ? q.edge : x === 0 || y === 0 ? q.dike : S.dry ? ((dir ? x : y) % 4 === 2 && hash(X0 + x, Y0 + y, 44) < 0.16 ? q.straw : q.c[G.crack[p]]) : q.t[y * 16 + x]; }
      }
      if (yard) { const a = x - 7.5, b = y - 8.5, q = a * a + b * b * 1.15 + G.wob[p] * 14; if (q < yard * yard) c = YARD[(x * 7 + y * 3) % 5 === 0 ? 1 : 0]; }
      if (road) { // a path 5 wide, joined to every road next door
        const inn = (a, b) => (a >= 5.5 && a <= 10.5 && b >= 5.5 && b <= 10.5 && (a - 8) ** 2 + (b - 8) ** 2 < 9.5) || (b >= 5.6 && b <= 10.4 && ((a < 8 && r[0]) || (a > 8 && r[1]))) || (a >= 5.6 && a <= 10.4 && ((b < 8 && r[2]) || (b > 8 && r[3])));
        const a = x + 0.5, b = y + 0.5, R = grey ? ASHROAD : ROAD; if (inn(a, b)) c = R[hash(x, y, i) < 0.2 ? 1 : 0]; else if (inn(a + 1, b) || inn(a - 1, b) || inn(a, b + 1) || inn(a, b - 1)) c = grey ? ASHE : ROADE;
      }
      if (inner) { px[p] = c; continue; }
      // border: two bright pixels inside, one dark outside where nobody owns
      const gx = X0 + x, gy = Y0 + y, at = (dx, dy) => { const a = gx + dx, b = gy + dy; if (a < 0 || b < 0 || a >= W || b >= W) return o; const q = b * W + a; return wet[q] && wet[q] < 9 ? o : ownPix[q]; };
      const n1 = at(1, 0), n2 = at(-1, 0), n3 = at(0, 1), n4 = at(0, -1);
      if (o >= 0) { if (n1 !== o || n2 !== o || n3 !== o || n4 !== o) c = (n1 !== o && n1 >= 0) || (n2 !== o && n2 >= 0) || (n3 !== o && n3 >= 0) || (n4 !== o && n4 >= 0) ? G.dark[o] : G.main[o]; else if (at(2, 0) !== o || at(-2, 0) !== o || at(0, 2) !== o || at(0, -2) !== o || at(1, 1) !== o || at(-1, -1) !== o || at(1, -1) !== o || at(-1, 1) !== o) c = G.main[o]; else if (at(3, 0) !== o || at(-3, 0) !== o || at(0, 3) !== o || at(0, -3) !== o) c = seam(o, at) ? G.main[o] : G.lightc[o]; }
      else { const k = n1 >= 0 ? n1 : n2 >= 0 ? n2 : n3 >= 0 ? n3 : n4; if (k >= 0) c = G.dark[k]; }
      px[p] = c;
    }
  }
  return {
    cv, vown, dep,
    reset() { code.fill(-1); landKey = -1; },
    // returns true when something changed
    update(S) {
      let key = S.seed | 0; for (let i = 0; i < NN; i++) if (S.terr[i] === WATER) key = (Math.imul(key, 31) + i) | 0;
      let fresh = false; if (key !== landKey) { landKey = key; code.fill(-1); shore(S); fresh = true; }
      if (lastDry !== S.dry) { lastDry = S.dry; for (let i = 0; i < NN; i++) if (S.terr[i] !== WATER && !todo[i]) { todo[i] = 1; left++; } }
      let changed = 0, lands = null; const mark = (x, y) => { if (x < 0 || y < 0 || x >= N || y >= N) return; const j = y * N + x; if (!todo[j]) { todo[j] = 1; left++; } };
      for (let i = 0; i < NN; i++) {
        const c = S.terr[i] | (S.own[i] + 1) << 2 | S.kind[i] << 5 | S.lvl[i] << 8 | S.road[i] << 10 | S.live[i] << 11, d = c ^ code[i]; if (!d) continue;
        code[i] = c; changed++; const x = i % N, y = (i / N) | 0; mark(x, y);
        if (d & 0x81f) { if (d & 0x1f) (lands || (lands = [])).push(i); for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) mark(x + a, y + b); } // land, owner, living or not: all round
        else if (d & 0x4e0) { mark(x - 1, y); mark(x + 1, y); mark(x, y - 1); mark(x, y + 1); } // field or road: the four it joins
      }
      if (lands) { // a mountain may change sides too, and it can be two steps away
        const old = vown.slice(); owners(S); const near = new Set();
        for (let i = 0; i < NN; i++) if (fresh || vown[i] !== old[i]) { const x = i % N, y = (i / N) | 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { mark(x + a, y + b); const u = x + a, v = y + b; if (u >= 0 && v >= 0 && u < N && v < N) near.add(v * N + u); } }
        for (const i of near) ownTile(S, i);
      }
      if (!left) return !!changed;
      // a big change (drought) spreads over a few frames in random order instead of one slow frame
      let budget = fresh || changed > 300 ? NN : 26; const few = left <= budget;
      for (const i of order) if (todo[i]) { todo[i] = 0; left--; paint(S, i); if (!fresh) ctx.putImageData(img, 0, 0, (i % N) * 16, ((i / N) | 0) * 16, 16, 16); if (!few && --budget <= 0) break; }
      if (fresh) ctx.putImageData(img, 0, 0);
      return !!changed;
    },
  };
}

// ================================================================================================
// 4. THE VIEW
// ================================================================================================
export function makeView(canvas) {
  if (!A) bakeArt(); if (!G) bakeGround();
  const ctx = canvas.getContext('2d', { alpha: false }), ground = makeGround();
  let sc = 0, cssW = -1, dpr = -1, now = 0, hop = 0;
  let stat = [], water = [], fx = [], pops = new Map(), flash = new Map(), boats = new Map(), face = new Map();
  const seenOwn = new Int8Array(NN).fill(-9), H11 = Float32Array.from({ length: NN }, (_, i) => hash(i, 11));
  canvas.style.imageRendering = 'auto';

  function fit() { // whole-number scale, never smaller than what the screen shows
    const w = canvas.clientWidth || 720, d = window.devicePixelRatio || 1; if (w === cssW && d === dpr) return; cssW = w; dpr = d;
    const s = clamp(Math.ceil(w * d / W - 0.12), 1, 4); if (s !== sc) { sc = s; canvas.width = canvas.height = W * s; }
    ctx.imageSmoothingEnabled = false;
  }
  const put = (s, x, y) => ctx.drawImage(ATLAS, s.x, s.y, s.w, s.h, Math.round((x - s.ox) * sc), Math.round((y - s.oy) * sc), s.w * sc, s.h * sc);
  const putS = (s, x, y, kx, ky) => ctx.drawImage(ATLAS, s.x, s.y, s.w, s.h, Math.round((x - s.ox * kx) * sc), Math.round((y - s.oy * ky) * sc), Math.round(s.w * kx * sc), Math.round(s.h * ky * sc));
  const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x - r / 2) * sc, Math.round(y - r / 2) * sc, r * sc, r * sc); };
  const ring = (x, y, r, size, c, n = 40, sq = 0.72) => { ctx.fillStyle = c; for (let a = 0; a < n; a++) { const t = a / n * 6.2832; ctx.fillRect(Math.round(x + Math.cos(t) * r - size / 2) * sc, Math.round(y + Math.sin(t) * r * sq - size / 2) * sc, size * sc, size * sc); } };

  // what stands on each tile; the list runs row by row, so nearer things cover farther ones
  function plan(S) {
    stat = []; water = [];
    for (let i = 0; i < NN; i++) {
      const x = (i % N) * 16 + 8, y = ((i / N) | 0) * 16, k = S.kind[i], t = S.terr[i], h = H11[i]; let s = null, top = 0, dx = 0, b = y + 16;
      if (t === WATER) { if (h < 0.16 && ground.dep[i] >= 1) water.push(x + hash(i, 12) * 8 - 4, y + 4 + hash(i, 13) * 8, h * 60); continue; }
      if (k === PALACE) { s = A.palace[Math.max(0, S.own[i])]; b = y + 18; }
      else if (k === HOUSE) { const l = S.lvl[i]; s = (l >= 3 ? A.city[Math.max(0, S.own[i])] : l === 2 ? A.village : A.hut)[h < 0.5 ? 0 : 1]; top = l >= 3 ? 20 : l === 2 ? 17 : 12; if (l >= 2) b = y + 17; else dx = h * 3 - 1.5 | 0; }
      else if (k === FORT) s = A.fort[Math.max(0, S.own[i])];
      else if (k === MARKET) s = A.market[Math.max(0, S.own[i])][h < 0.5 ? 0 : 1];
      else if (t === MOUNT) s = (i + ((i / N) | 0)) & 1 ? A.hill[h < 0.5 ? 0 : 1] : A.mount[(h * 3) | 0];
      else if (t === FOREST) s = S.live[i] ? A.forest[(h * 4) | 0] : A.deadwood[h < 0.5 ? 0 : 1];
      else if (!S.live[i] && k === NONE && !S.road[i] && h < 0.42) s = A.ruin[(h * 9.5) | 0];
      else if (k === FIELD && h < 0.16) { s = 'farmer'; }
      if (s) stat.push({ s, i, x: x + dx, b, top, k, o: S.own[i], h });
    }
  }
  const nearWater = (S, x, y) => { let b = -1, bd = 1e9; for (let i = 0; i < NN; i++) if (S.terr[i] === WATER) { const wx = i % N, wy = (i / N) | 0, d = (wx - x) ** 2 + (wy - y) ** 2 - Math.min(2, ground.dep[i]) * 1.1; if (d < bd) { bd = d; b = i; } } return b; };

  function smokeOver(x, y, h, n = 2) { for (let q = 0; q < n; q++) { const t = (now * 0.33 + h * 7 + q / n) % 1; put(A.smoke[(t * 5) | 0], x + t * 5 + Math.sin(now + h * 9) * 0.8, y - t * 13); } }
  const FL = (f, h = 0) => f[((now * 5 + h * 3) | 0) % 3];

  function drawStatic(S, e) {
    const { i, x, b, k, o, h } = e; let s = e.s;
    if (s === 'farmer') { const c = S.cn[o], n = c && c.king && c.king.lean === PROD ? 1 : 0.35; if (S.dry || h > 0.16 * n) return; put(A.farmer[((now * 1.6 + h * 50) | 0) & 1], x + (h * 400 % 7) - 3, b - 3); return; }
    const p = pops.size ? pops.get(i) : undefined;
    if (p !== undefined) { const t = (now - p) / 0.42; if (t >= 1 || t < 0) { if (t >= 1) pops.delete(i); put(s, x, b); } else { const q = 1 + Math.sin(t * 9) * 0.32 * (1 - t); putS(s, x, b, 1 / Math.sqrt(q), t < 0.12 ? 0.35 + t * 5 : q); } }
    else put(s, x, b);
    if (k === HOUSE) {
      if (S.sick[i]) { put(A.cloth[((now * 2 + h * 5) | 0) & 1], x + 5, b - 2); put(A.haze[((now * 2.2 + h * 9) | 0) % 4], x + Math.sin(now * 0.8 + h * 9) * 1.5, b - 9); }
      else if (h < 0.62) smokeOver(x + (h < 0.3 ? 3 : -3), b - e.top, h);
    } else if (k === PALACE) { const f = A.pennant[Math.max(0, o)]; put(FL(f), x - 18, b - 27); put(FL(f, 0.4), x + 19, b - 27); if (S.sick[i]) { put(A.haze[((now * 2.2) | 0) % 4], x - 6, b - 12); put(A.haze[((now * 2.2 + 2) | 0) % 4], x + 7, b - 18); put(A.cloth[((now * 2) | 0) & 1], x - 4, b - 1); } }
    else if (k === FORT) put(FL(A.flag[Math.max(0, o)], h), x, b - 12);
  }

  const SPOT = [[], [[0, 0]], [[-4, -1], [4, 1]], [[1, -4], [-5, 0], [6, 1]], [[-3, -5], [5, -4], [-7, 0], [3, 2]]];
  function drawUnit(S, u, x, y, alpha) {
    const dx = u.x - u.px; let d = face.get(u.id) || 0; if (dx > 0.01) d = 0; else if (dx < -0.01) d = 1; face.set(u.id, d);
    const moving = Math.abs(dx) + Math.abs(u.y - u.py) > 0.005, beat = ((now * 5 + u.id * 0.37) | 0) & 1, step = moving ? beat : 0;
    if (u.type === 'cart') { if (u.robbed > 0) { put(A.tipped[u.c][d], x, y); if (u.robbed > 4) put(A.spark[((now * 9) | 0) % 3], x + 2, y - 10); } else put(A.cart[u.c][step][d], x, y - (moving && beat ? 0.5 : 0)); return; }
    if (u.type === 'bandit') {
      const n = clamp(Math.ceil(u.men), 1, 3), spots = [[-4, 0], [5, 1], [1, -4]]; if (!moving) { put(FL(A.campfire, u.id * 0.3), x + 0, y + 2); smokeOver(x, y - 7, u.id * 0.13, 1); }
      for (let q = n - 1; q >= 0; q--) put(A.bandit[moving ? (beat + q) & 1 : ((now * 1.3 + q * 0.6) | 0) & 1][q === 0 ? 0 : 1], x + spots[q][0] * (moving ? 0.8 : 1.5), y + spots[q][1]); return;
    }
    const foe = u.type === 'raider', hungry = u.st === 'hungry', fight = u.st === 'fight' || u.hit, n = u.men < 4 ? 1 : u.men < 8 ? 2 : u.men < 13 ? 3 : 4, sp = SPOT[n], men = foe ? A.pirate : hungry ? A.manHungry[u.c] : A.man[u.c];
    if (hungry) put(A.droop[u.c], x - 1, y - 3); else put(FL(foe ? A.darkFlag : A.flag[u.c], u.id * 0.3), x - 1, y - 6);
    for (let q = 0; q < n; q++) { const jab = fight ? Math.max(0, Math.sin(now * 13 + q * 2)) * 2.2 * (d ? -1 : 1) : 0; put(men[moving || fight ? (beat + q) & 1 : 0][d], x + sp[q][0] + jab, y + sp[q][1]); }
    if (fight) { const t = now * 7 + u.id; put(A.spark[(t | 0) % 3], x + (d ? -9 : 9) + Math.sin((t | 0) * 2.4) * 3, y - 6 + Math.cos((t | 0) * 1.7) * 4); if (((t * 0.5) | 0) % 2) put(A.dust[((t * 2) | 0) % 4], x + (d ? -6 : 6), y); }
    if (hungry) put(A.bowl, x + 1, y - 17 - (((now * 2) | 0) & 1));
  }

  // ---------------- effects: { k, t0, d (seconds), x, y, ... } ----------------
  const add = (k, d, i, o = {}) => { if (i >= 0) fx.push({ k, t0: now + (o.wait || 0), d, x: (i % N) * 16 + 8, y: ((i / N) | 0) * 16 + 9, sd: hash(i, fx.length), ...o }); };
  function drawFx(e, t) { // t 0..1
    const { x, y } = e, sec = t * e.d;
    if (e.k === 'fire') { const n = e.big ? 6 : 2; for (let q = 0; q < n; q++) { const a = e.big ? (q - 2.5) * 7 : q * 6 - 3, k = t < 0.1 ? t * 10 : t > 0.75 ? (1 - t) * 4 : 1; if (k > 0.1) putS(A.flame[((now * 9 + q * 1.3) | 0) % 3], x + a, y + 6 - (q & 1) * 4, k * (e.big ? 1.3 : 0.9), k * (e.big ? 1.9 - Math.abs(q - 2.5) * 0.25 : 1)); } for (let q = 0; q < (e.big ? 12 : 3); q++) { const s = (sec * 0.55 + q / (e.big ? 12 : 3)) % 1; if (s < sec) put(A.soot[(s * 5) | 0], x + Math.sin(q * 2.4) * (e.big ? 12 : 3) + s * 9, y - 6 - s * (e.big ? 62 : 22)); } }
    else if (e.k === 'pop') { for (let q = 0; q < 6; q++) { const a = q / 6 * 6.28 + e.sd; if (t < 0.6) put(A.dust[(t / 0.6 * 4) | 0], x + Math.cos(a) * (5 + t * 13), y + 5 + Math.sin(a) * (2 + t * 5)); } if (e.gold) for (let q = 0; q < 7; q++) { const a = q / 7 * 6.28 + e.sd * 5, s = (t * 1.3 + q * 0.11) % 1; put(A.star[(Math.sin(s * 3.14) * 2.9) | 0], x + Math.cos(a) * (8 + t * 9), y - 7 + Math.sin(a) * 9 - t * 9); } }
    else if (e.k === 'hit') put(A.spark[(t * 3) | 0], x, y - 4);
    else if (e.k === 'bowl') put(A.bowl, x, y - 9 - Math.min(1, t * 6) * 4);
    else if (e.k === 'puff') { for (let q = 0; q < 4; q++) { const a = q * 1.57 + 0.7; put((e.dark ? A.soot : A.dust)[(t * 3.9) | 0], x + Math.cos(a) * t * 9, y + Math.sin(a) * t * 5); } }
    else if (e.k === 'stars') { for (let q = 0; q < 6; q++) { const a = q / 6 * 6.28; put(A.star[((t * 8 + q) | 0) % 3], x + Math.cos(a) * (4 + t * 10), y - 5 + Math.sin(a) * (3 + t * 8)); } }
    else if (e.k === 'ring') { ctx.globalAlpha = (1 - t) * 0.9; const r = 6 + e.r * (1 - (1 - t) * (1 - t)); ring(x, y, r, e.size || 2, e.c, Math.min(90, 24 + r * 0.6 | 0)); ctx.globalAlpha = 1; }
    else if (e.k === 'ping') { ctx.globalAlpha = Math.min(1, t * 4); const r = 12 + e.r * (1 - t) * (1 - t); ring(x, y - 3, r, e.size, e.c, Math.min(90, 24 + r * 0.6 | 0)); ctx.globalAlpha = 1; }
    else if (e.k === 'sink') { const s = A.palace[e.o], q = Math.max(0.05, 1 - t * t); ctx.globalAlpha = t < 0.8 ? 1 : (1 - t) * 5; putS(s, x + (((now * 24) | 0) & 1) * 1.5, y + 9, 1 + t * 0.12, q); ctx.globalAlpha = 1; for (let q = 0; q < 6; q++) put(A.dust[(t * 3.9) | 0], x - 20 + q * 8 + (q - 2.5) * t * 7, y + 8 - (q & 1) * 3); }
    else if (e.k === 'glow') { ctx.globalAlpha = (1 - t) * (1 - t) * 0.85; dot(x, y - 6, 2 * Math.round(14 + t * 20), '#fff7d8'); ctx.globalAlpha = 1; }
    else if (e.k === 'debris') { for (let q = 0; q < 14; q++) { const a = hash(q, 31) * 6.28, v = 14 + hash(q, 32) * 26; dot(x + Math.cos(a) * v * sec, y - 8 + Math.sin(a) * v * 0.4 * sec - (hash(q, 33) * 46 + 20) * sec + 62 * sec * sec, q % 3 ? 2 : 3, [COLORS[e.o].main, '#7a5a3a', '#5f7f9c', COLORS[e.o].dark][q % 4]); } }
    else if (e.k === 'banner') { ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3; const s = A.droop[e.o]; putS(s, x, y - 4, 2, 2 - t * 0.9); ctx.globalAlpha = 1; } // the last flag comes down
  }

  return {
    get scale() { return sc; },
    reset() { fx = []; pops.clear(); flash.clear(); boats.clear(); face.clear(); seenOwn.fill(-9); ground.reset(); },
    // look here: rings closing in on the tile the event line is about
    ping(i) { for (let q = 0; q < 3; q++) for (const [c, size, r] of [['#3b2416', 6, 58], ['#fff3b0', 3, 58]]) add('ping', 0.75, i, { r, c, size, wait: q * 0.55 }); },
    step(S) {
      let taken = null;
      for (const e of S.ev) {
        if (!(e.i >= 0)) continue;
        if (e.k === 'build') { pops.set(e.i, now); add('pop', e.lvl === 3 || e.lvl === 4 ? 1 : 0.6, e.i, { gold: e.lvl === 3 || e.lvl === 4 }); }
        else if (e.k === 'fire') add('fire', 2.6, e.i);
        else if (e.k === 'take') { (taken || (taken = [])).push(e.i); add('ring', 0.7, e.i, { r: 26, c: COLORS[e.c].main, size: 3 }); if (e.from >= 0) add('puff', 0.5, e.i); }
        else if (e.k === 'rob') { add('hit', 0.5, e.i); add('puff', 0.6, e.i, { dark: true }); }
        else if (e.k === 'bandit') add('puff', 0.6, e.i, { dark: true });
        else if (e.k === 'caught') add('stars', 0.9, e.i);
        else if (e.k === 'hunger') add('bowl', 1.7, e.i);
        else if (e.k === 'starve') add('puff', 0.5, e.i);
        else if (e.k === 'plague') add('ring', 1.6, e.i, { r: 90, c: '#c2338c', size: 3 });
        else if (e.k === 'raid') add('ring', 1, e.i, { r: 34, c: '#2a2530', size: 3 });
        else if (e.k === 'flee') { pops.set(e.i, now); add('pop', 1, e.i, { gold: true }); }
        else if (e.k === 'fall') { add('sink', 1.5, e.i, { o: e.c }); add('glow', 0.5, e.i); add('fire', 6.5, e.i, { big: true }); add('debris', 1.1, e.i, { o: e.c }); add('ring', 1.2, e.i, { r: 80, c: COLORS[e.c].main, size: 4 }); add('ring', 1.2, e.i, { r: 60, c: '#fff7d8', size: 2, wait: 0.15 }); }
        else if (e.k === 'end') { (taken || (taken = [])).push(e.i); hop = now; add('banner', 5, e.i, { o: e.c }); for (let q = 0; q < 3; q++) add('ring', 2.6, e.i, { r: 210, c: q === 1 ? '#fff7d8' : COLORS[e.c].main, size: 5 - q, wait: 0.3 + q * 0.3 }); }
      }
      // land that changed hands lights up, spreading from where it was taken
      const ended = S.ev.find(e => e.k === 'end');
      for (let i = 0; i < NN; i++) {
        const o = S.own[i], was = seenOwn[i]; if (o === was) continue; seenOwn[i] = o; if (was === -9) continue;
        const c = o >= 0 ? o : was; if (c < 0) continue; let d = 0; if (taken) { d = 99; for (const t of taken) d = Math.min(d, Math.hypot(t % N - i % N, ((t / N) | 0) - ((i / N) | 0))); }
        flash.set(i, { t0: now + Math.min(d, 24) * (ended ? 0.07 : 0.09), d: ended ? 1.1 : taken ? 0.75 : 0.5, a: taken ? 0.75 : 0.32, c: COLORS[c].main });
      }
      if (fx.length > 160) fx.splice(0, fx.length - 160);
      if (face.size > 400) face.clear();
    },
    draw(S, alpha = 1, time = 0) {
      fit(); if (time < now - 1) { fx = []; pops.clear(); flash.clear(); } now = time;
      if (ground.update(S)) plan(S);
      const shake = hop && now - hop < 0.3 ? (((now * 30) | 0) & 1) * sc : 0;
      ctx.drawImage(ground.cv, 0, 0, W, W, 0, shake, W * sc, W * sc);
      for (let n = 0; n < water.length; n += 3) { const t = (now * 0.22 + water[n + 2]) % 1; if (t < 0.45) put(A.glint[t < 0.12 || t > 0.33 ? 0 : 1], water[n] + t * 4, water[n + 1]); }
      if (flash.size) { for (const [i, f] of flash) { const t = (now - f.t0) / f.d; if (t >= 1) { flash.delete(i); continue; } ctx.globalAlpha = t < 0 ? f.a * 0.5 : f.a * (1 - t); ctx.fillStyle = f.c; ctx.fillRect((i % N) * 16 * sc, ((i / N) | 0) * 16 * sc, 16 * sc, 16 * sc); } ctx.globalAlpha = 1; }

      // units, sorted by their feet, woven into the rows of standing things
      const list = []; let raiders = false;
      for (const u of S.units) {
        if (u.type === 'raider') { raiders = true; if (!boats.has(u.id)) boats.set(u.id, nearWater(S, u.x, u.y)); if (u.wait > 0) continue; }
        const x = (u.px + (u.x - u.px) * alpha) * 16 + 8, y = (u.py + (u.y - u.py) * alpha) * 16, low = u.type === 'cart' ? 12 : 15;
        list.push({ u, x, y: y + low, b: y + (u.type === 'cart' ? 12 : 19) });
      }
      if (raiders) { const done = new Set(); for (const u of S.units) if (u.type === 'raider') { const i = boats.get(u.id); if (i < 0 || done.has(i)) continue; done.add(i); const x = (i % N) * 16 + 8, y = ((i / N) | 0) * 16 + 12; list.push({ boat: i, x: clamp(x, 16, W - 16), y: Math.max(32, y), b: y }); } } else if (boats.size) boats.clear();
      list.sort((a, b) => a.b - b.b);
      let q = 0;
      for (const e of stat) { while (q < list.length && list[q].b < e.b) one(list[q++]); drawStatic(S, e); }
      while (q < list.length) one(list[q++]);
      function one(l) { if (l.boat !== undefined) put(A.boat[l.boat % 2], l.x, l.y + Math.sin(now * 1.6 + l.boat) * 1.1); else drawUnit(S, l.u, l.x, l.y, alpha); }

      let keep = 0; for (const e of fx) { const t = (now - e.t0) / e.d; if (t < 1) { fx[keep++] = e; if (t >= 0) drawFx(e, t); } } fx.length = keep;
    },
  };
}
