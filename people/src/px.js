'use strict';
// Small pixel-art library for the ?art=people look: pictures are plain buffers of colours, so the same code runs in the page and in
// Node (tools/pxsheet.mjs writes a PNG). Colours are '#rrggbb' strings or 0xRRGGBB numbers in, packed numbers inside; 0 = empty.
// No Math.random here or in the art files: the battle's random numbers must stay the same as in the old look.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.
const PX = (() => {
  const C = new Map();
  // colour -> packed 0xFFRRGGBB (unsigned); null / 0 / undefined = empty
  const col = c => { if (!c) return 0; if (typeof c === 'number') return (c | 0xff000000) >>> 0; let v = C.get(c); if (v === undefined) { v = (parseInt(c.slice(1), 16) | 0xff000000) >>> 0; C.set(c, v); } return v; };
  const hash = (x, y, s = 0) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }; // steady noise 0..1
  const SHADOW = 0xff000001; // a soft shadow pixel: drawn as see-through black over whatever is below (add it after outline())
  const buf = (w, h) => ({ w, h, d: new Uint32Array(w * h) });
  const get = (b, x, y) => x < 0 || y < 0 || x >= b.w || y >= b.h ? 0 : b.d[y * b.w + x];
  const set = (b, x, y, c) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < b.w && y < b.h) b.d[y * b.w + x] = col(c); };
  const rect = (b, x, y, w, h, c) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(b, x + i, y + j, c); };
  // every shape takes a colour or a function (x, y) => colour | null (null keeps what is there)
  const put = (b, x, y, c) => { if (typeof c === 'function') { const v = c(x, y); if (v) set(b, x, y, v); } else set(b, x, y, c); };
  const ellipse = (b, cx, cy, rx, ry, c) => { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const a = (x - cx) / (rx + 0.01), e = (y - cy) / (ry + 0.01); if (a * a + e * e <= 1) put(b, x, y, c); } };
  // filled polygon [[x, y], ...] (pixel centres inside, edges included)
  const poly = (b, p, c) => { let y0 = Infinity, y1 = -Infinity; for (const q of p) { y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    for (let y = Math.ceil(y0 - 0.01); y <= y1 + 0.01; y++) { const xs = []; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xa, ya] = p[i], [xb, yb] = p[j]; if ((ya <= y && yb > y) || (yb <= y && ya > y)) xs.push(xa + (y - ya) / (yb - ya) * (xb - xa)); }
      xs.sort((m, n) => m - n); for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.round(xs[k]); x <= Math.round(xs[k + 1]); x++) put(b, x, y, c); } };
  // line of thickness w (a round brush)
  const line = (b, x0, y0, x1, y1, c, w = 1) => { const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)))); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (w <= 1) put(b, Math.round(x), Math.round(y), c); else if (w === 2) { const X = Math.round(x), Y = Math.round(y); for (let a = 0; a < 2; a++) for (let e = 0; e < 2; e++) put(b, X + a, Y + e, c); } else ellipse(b, Math.round(x), Math.round(y), (w - 1) / 2, (w - 1) / 2, c); } };
  // a ball lit from the upper left. ramp = colours dark -> light; dither 0..1 mixes neighbours at the steps
  const ball = (b, cx, cy, rx, ry, ramp, o = {}) => { const lx = o.lx === undefined ? -0.55 : o.lx, ly = o.ly === undefined ? -0.65 : o.ly, dz = o.dither || 0; ellipse(b, cx, cy, rx, ry, (x, y) => { const a = (x - cx) / rx, e = (y - cy) / ry, z = Math.sqrt(Math.max(0, 1 - a * a - e * e)); let k = (a * lx + e * ly + z * 0.55) * 0.55 + 0.45 + (o.bias || 0); if (dz) k += (((x + y) & 1) - 0.5) * dz / ramp.length; return ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(k * ramp.length)))]; }); };
  // draw the text grid rows at (x, y): one character per pixel, pal = { char: colour }; '.' and ' ' are empty
  const grid = (b, x, y, rows, pal) => rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const ch = r[i]; if (ch !== '.' && ch !== ' ' && pal[ch]) set(b, x + i, y + j, pal[ch]); } });
  const blit = (b, s, x, y, flip) => { for (let j = 0; j < s.h; j++) for (let i = 0; i < s.w; i++) { const v = s.d[j * s.w + (flip ? s.w - 1 - i : i)]; if (v) { const X = x + i, Y = y + j; if (X >= 0 && Y >= 0 && X < b.w && Y < b.h) { const o = b.d[Y * b.w + X]; if (v !== SHADOW) b.d[Y * b.w + X] = v; else if (!o) b.d[Y * b.w + X] = v; else if (o !== SHADOW) b.d[Y * b.w + X] = mul(o, 0.66); } } } };
  const clone = s => ({ w: s.w, h: s.h, d: s.d.slice() });
  const flip = s => { const r = buf(s.w, s.h); blit(r, s, 0, 0, true); return r; };
  const mul = (c, k) => { c = col(c); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return ((f((c >> 16) & 255) << 16 | f((c >> 8) & 255) << 8 | f(c & 255)) | 0xff000000) >>> 0; };
  const mix = (a, b, k) => { a = col(a); b = col(b); const f = s => Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k); return ((f(16) << 16 | f(8) << 8 | f(0)) | 0xff000000) >>> 0; };
  // change every pixel: fn(packed, x, y) => colour or 0
  const map = (s, fn) => { const r = buf(s.w, s.h); for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const v = s.d[y * s.w + x]; if (v) r.d[y * s.w + x] = col(fn(v, x, y)); } return r; };
  // outline around the whole shape. c: one colour, or nothing = each outline pixel is a very dark version of the colour it touches (softer, 1990s look)
  const outline = (s, c, diag) => { const r = clone(s), D = diag ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[1, 0], [-1, 0], [0, 1], [0, -1]]; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (!s.d[y * s.w + x]) for (const [dx, dy] of D) { const v = get(s, x + dx, y + dy); if (v) { r.d[y * s.w + x] = c ? col(c) : mix(mul(v, 0.28), '#1a1020', 0.45); break; } } return r; };
  return { SHADOW, col, hash, buf, get, set, rect, ellipse, poly, line, ball, grid, blit, clone, flip, mul, mix, map, outline };
})();
