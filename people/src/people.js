'use strict';
// ?art=people: the new look (Korean folk fantasy in 1990s tactics-RPG pixel art). This file only draws: it swaps the drawing functions
// of render.js / sprites.js / slots.js for its own and never changes the battle, and it uses no Math.random. Without ?art=people it does nothing.
// The pictures come from people-chars.js (people), people-ground.js (ground, trees) and people-build.js (houses, cauldron, paddies) as PX
// buffers (px.js); here they become canvases at the screen's resolution and get animated.
// Classic script: shares the global scope with the other src/ files; index.html loads it just before main.js.

const PA = { k: 0, kWant: 0, kAt: 0, pics: new Map(), strips: new Map(), labels: new Map(), st: new Map(), dead: [], lastT: -1, seen: 0, big: null, base: null, sig: null, hs: '', hidden: [], img: null };
const PFONT = '"Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';

// ---------------- buffers to canvases ----------------
// pictures are made for the resolution PA.k; during a pinch zoom the old ones are stretched until the zoom rests
function artTick() {
  if (VIEW_K !== PA.kWant) { PA.kWant = VIEW_K; PA.kAt = performance.now(); }
  if (PA.k !== VIEW_K && (!PA.k || performance.now() - PA.kAt > 250)) {
    PA.k = VIEW_K; for (const m of [PA.pics, PA.strips, PA.labels]) { for (const l of m.values()) dropLayer(l.l || l); m.clear(); }
    dropLayer(PA.big); PA.big = null;
  }
}
function pxCanvas(p) { // 1:1 canvas of a buffer
  const l = newLayer(p.w, p.h), im = l.g.createImageData(p.w, p.h), o = new Uint32Array(im.data.buffer);
  for (let i = 0; i < p.d.length; i++) { const v = p.d[i]; if (v) o[i] = v === PX.SHADOW ? 0x52000000 : (0xff000000 | (v & 255) << 16 | (v & 0xff00) | (v >> 16) & 255) >>> 0; } // ABGR
  l.g.putImageData(im, 0, 0); return l;
}
// draw buffer p into g at backing px (x, y), k times as big: whole multiples stay hard-edged, others go through the next multiple (even pixels, no blur)
function pxInto(g, p, x, y, k) {
  const a = pxCanvas(p), n = Math.ceil(k - 0.01);
  if (Math.abs(n - k) < 0.02) { g.imageSmoothingEnabled = false; g.drawImage(a.c, x, y, p.w * n, p.h * n); dropLayer(a); return; }
  const b = newLayer(p.w * n, p.h * n); b.g.imageSmoothingEnabled = false; b.g.drawImage(a.c, 0, 0, b.c.width, b.c.height);
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(b.c, x, y, p.w * k, p.h * k); dropLayer(a); dropLayer(b);
}
function picLayer(p) { let l = PA.pics.get(p); if (!l) { l = newLayer(Math.ceil(p.w * PA.k), Math.ceil(p.h * PA.k)); pxInto(l.g, p, 0, 0, PA.k); PA.pics.set(p, l); } return l; }
function part(c, sx, sy, sw, sh, x, y) { const k = PA.k; ctx.drawImage(c, sx, sy, sw, sh, Math.round(x * VIEW_K) / VIEW_K, Math.round(y * VIEW_K) / VIEW_K, sw / k, sh / k); }
function pic(p, x, y) { const l = picLayer(p); part(l.c, 0, 0, l.c.width, l.c.height, x, y); }
const pin = (o, X, Y) => pic(o.pic, X - o.ax, Y - o.ay); // a { pic, ax, ay } with its anchor on (X, Y)
// a small vector picture w x h (logical px), drawn once by fn with (0, 0) at its top left
function vec(key, w, h, fn) { let l = PA.labels.get(key); if (!l) { if (PA.labels.size > 500) { for (const o of PA.labels.values()) dropLayer(o); PA.labels.clear(); }
  l = newLayer(Math.ceil(w * PA.k), Math.ceil(h * PA.k)); l.lw = w; l.lh = h; l.g.scale(PA.k, PA.k); drawInto(l.g, fn); PA.labels.set(key, l); } return l; }
const vecAt = (l, x, y) => part(l.c, 0, 0, l.c.width, l.c.height, x, y);
// text on a dark plate, centred on (X, Y)
function plate(text, color, X, Y, size, bg) {
  const f = 'bold ' + size + 'px ' + PFONT + ', "Segoe UI Emoji", "Apple Color Emoji"', key = text + color + size + bg; let l = PA.labels.get(key);
  if (!l) { ctx.font = f; const w = Math.ceil(ctx.measureText(text).width) + 6, h = size + 3; l = vec(key, w, h, () => {
    ctx.fillStyle = bg || 'rgba(24,16,20,0.78)'; ctx.fillRect(1, 0, w - 2, h); ctx.fillRect(0, 1, w, h - 2); ctx.font = f; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = color; ctx.fillText(text, w / 2, h / 2 + 0.5); }); }
  vecAt(l, X - l.lw / 2, Y - l.lh / 2);
}
// HP numbers: 3 x 5 pixel digits on a plaque in the side's colour
const DIGITS = ['###|#.#|#.#|#.#|###', '.#.|##.|.#.|.#.|###', '###|..#|###|#..|###', '###|..#|.##|..#|###', '#.#|#.#|###|..#|..#', '###|#..|###|..#|###', '###|#..|###|#.#|###', '###|..#|..#|.#.|.#.', '###|#.#|###|#.#|###', '###|#.#|###|..#|###'].map(s => s.split('|'));
const numPics = new Map();
function numPic(n, side) {
  const key = side + ':' + n; let p = numPics.get(key); if (p) return p;
  if (numPics.size > 400) { for (const o of numPics.values()) { dropLayer(PA.pics.get(o)); PA.pics.delete(o); } numPics.clear(); }
  const s = String(n), b = PX.buf(s.length * 4 + 3, 9), c = side === PLAYER ? '#1c3f8a' : '#8a1c1c', e = side === PLAYER ? '#0c1d44' : '#3d0a0a';
  PX.rect(b, 1, 0, b.w - 2, 9, e); PX.rect(b, 0, 1, b.w, 7, e); PX.rect(b, 1, 1, b.w - 2, 7, c);
  [...s].forEach((d, i) => PX.grid(b, 2 + i * 4, 2, DIGITS[+d], { '#': '#ffffff' }));
  numPics.set(key, b); return b;
}

// ---------------- people: one strip of ready pictures per kind of person ----------------
// row 0 faces right, row 1 left; the last column is the "hit" picture lit up
function teamEdge(s, c) { // a light line in the side's colour around the body (next to its dark outline only, so swooshes and sparkles stay clean)
  const r = PX.clone(s), v = PX.col(c), dark = (x, y) => { const p = PX.get(s, x, y); return p && ((p >> 16) & 255) + ((p >> 8) & 255) + (p & 255) < 190; };
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (!s.d[y * s.w + x] && (dark(x + 1, y) || dark(x - 1, y) || dark(x, y + 1) || dark(x, y - 1))) r.d[y * s.w + x] = v;
  return r;
}
const ANIMS = ['idle', 'walk', 'attack', 'hit', 'death', 'work'];
function strip(key, make, ring) {
  let s = PA.strips.get(key); if (s) return s;
  const o = make(), list = [], at = {}; for (const a of ANIMS) { at[a] = list.length; list.push(...(o.f[a] && o.f[a].length ? o.f[a] : o.f.attack)); }
  at.flash = list.length; list.push(PX.map(o.f.hit[0], v => PX.mix(v, '#fff4dc', 0.5)));
  const k = PA.k, w = o.w + 2, h = o.h + 2, cw = Math.ceil(w * k), ch = Math.ceil(h * k), l = newLayer(cw * list.length, ch * 2);
  list.forEach((p, i) => { let b = PX.buf(w, h); PX.blit(b, p, 1, 1); if (ring) b = teamEdge(b, ring); pxInto(l.g, b, i * cw, 0, k); pxInto(l.g, PX.flip(b), i * cw, ch, k); });
  s = { l, cw, ch, w, h, ax: o.ax + 1, ay: o.ay + 1, top: o.top + 1, at, n: a => (o.f[a] && o.f[a].length) || o.f.attack.length }; PA.strips.set(key, s); return s;
}
const MUT_ORDER = ['jackpot', 'giant', 'grudge', 'fire', 'ice', 'gold', 'split'];
// which soldier a unit looks like: its first mutation, or by size recruit -> soldier -> veteran; builders are villagers with a mallet
function soldierLook(u) {
  const tr = traitsOf(u), hp = Math.max(u.hp, (u.peak || 0) * 0.6), size = hp < 12 ? 0 : hp < 45 ? 1 : 2;
  const cls = tr.length ? (tr.includes('jackpot') ? 'jackpot' : tr[0]) : u.builder || u.work ? 'builder' : hp < 9 ? 'recruit' : hp < 30 ? 'soldier' : 'veteran';
  return [cls, u.side, size];
}
const soldierStrip = (cls, side, size) => strip('s' + cls + side + size, () => PeopleChars.soldier(cls, side, size), TEAM_EDGE[side]);
const heroStrip = (c, side, star) => strip('h' + c + side + star, () => PeopleChars.hero(c, side, star), TEAM_EDGE[side]);
const TEAM_EDGE = ['#bfe0ff', '#ffb09a'];
function bodyAt(s, a, i, left, X, Y, dy = 0) { part(s.l.c, (s.at[a] + i) * s.cw, left ? s.ch : 0, s.cw, s.ch, X - (left ? s.w - s.ax : s.ax), Y - s.ay + dy); }

// what each unit was doing a moment ago, read off the battle state once a frame (the battle itself knows nothing of this)
function watchUnits() {
  if (time < PA.lastT) { PA.st.clear(); PA.dead = []; }
  PA.lastT = time; PA.seen++;
  const hits = new Map(); for (const e of effects) if (e.x1 !== undefined && e.t > 0.15 && !e.color) hits.set(e.side + ':' + e.x1 + ',' + e.y1, e);
  for (const u of units) {
    let s = PA.st.get(u.id);
    if (!s || s.u !== u) { s = { u, left: u.side !== PLAYER, cd: u.atkCd, hp: u.hp, atkAt: -9, hitAt: -9, born: time, aim: null }; PA.st.set(u.id, s); }
    if (u.atkCd > s.cd + 0.05) { s.atkAt = time; const e = hits.get(u.side + ':' + u.x + ',' + u.y); if (e) { const dx = (e.x2 - e.x1) - (e.y2 - e.y1), dy = (e.x2 - e.x1) + (e.y2 - e.y1), n = Math.hypot(dx, dy) || 1; s.aim = [dx / n, dy / n]; if (dx) s.left = dx < 0; } }
    else if (u.moving) { const d = (u.moving.x - u.x) - (u.moving.y - u.y); if (d && time - s.atkAt > 0.3) s.left = d < 0; }
    if (s.hp - u.hp > 0.4 && !u.work && !u.builder && time - s.hitAt > 0.5) s.hitAt = time;
    s.cd = u.atkCd; s.hp = u.hp; s.at = unitPos(u); s.seen = PA.seen;
  }
  for (const [id, s] of PA.st) if (s.seen !== PA.seen) { PA.st.delete(id); const u = s.u;
    if (u.hp <= 0 && !u.merged && !u.sold && PA.dead.length < 90) { // fell: flies away from the hero who swept it
      let by = null, bd = 5; for (const h of units) if (h.isHero && h.side !== u.side) { const q = PA.st.get(h.id), d = Math.hypot(h.x - s.at[0], h.y - s.at[1]); if (q && time - q.atkAt < 0.25 && d < bd) { bd = d; by = h; } }
      let vx = s.left ? 1 : -1, vy = 0, far = 5, up = 4;
      if (by) { const [hx, hy] = unitPos(by), dx = (s.at[0] - hx) - (s.at[1] - hy), dy = ((s.at[0] - hx) + (s.at[1] - hy)) / 2, n = Math.hypot(dx, dy) || 1; vx = dx / n; vy = dy / n; far = 30 + (u.id * 7) % 22; up = 20 + (u.id * 5) % 16; }
      PA.dead.push({ s: u.isHero ? heroStrip(u.char, u.side, u.star) : soldierStrip(...soldierLook(u)), at: s.at, t: time, left: by ? vx > 0 : s.left, vx, vy, far, up, d: s.at[0] + s.at[1] + (vx * 0 + vy * far / 12.5) });
    } }
  PA.dead = PA.dead.filter(d => time - d.t < 0.95);
}
function drawDead(d) {
  const a = time - d.t, k = Math.min(1, a / 0.3), [X, Y] = P(d.at[0], d.at[1]), e = 1 - (1 - k) * (1 - k);
  ctx.globalAlpha = Math.min(1, (0.95 - a) * 3);
  bodyAt(d.s, 'death', Math.min(d.s.n('death') - 1, a < 0.17 ? 0 : a < 0.32 ? 1 : 2), d.left, X + d.vx * d.far * e, Y + 4 + d.vy * d.far * e, -Math.sin(k * Math.PI) * d.up); ctx.globalAlpha = 1;
}
// which picture of the strip: [animation, frame]
function poseOf(u, s, str) {
  const a = time - s.atkAt;
  if (u.stunT > 0) return ['hit', 0];
  if (a < 0.17) return ['attack', 1]; if (a < 0.32) return ['attack', 2];
  if (time - s.hitAt < 0.07) return ['flash', 0]; if (time - s.hitAt < 0.18) return ['hit', 0];
  if (u.moving) return ['walk', Math.floor((Math.min(0.999, u.moving.t / u.moving.total) + ((u.x + u.y) & 1)) * 2) % 4];
  if (u.work || u.builder && s.worked) return ['work', (time * 2.6 + u.id * 0.31) % 1 < 0.5 ? 0 : 1];
  if (a < 1.6 && u.atkCd > 0 && u.atkCd < 0.16) return ['attack', 0];
  return ['idle', Math.floor(time * 1.7 + u.id * 0.37) % 2];
}
function groundRing(X, Y, rx, col, lw, sel) { // soft shadow and the team ring under the feet
  const ry = rx * 0.42, w = rx * 2 + 8, h = ry * 2 + 8;
  vecAt(vec('ring' + rx + col + lw + sel, w, h, () => { ctx.fillStyle = 'rgba(20,16,10,0.3)'; ctx.beginPath(); ctx.ellipse(w / 2, h / 2, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = lw + 1.6; ctx.strokeStyle = 'rgba(20,12,16,0.5)'; ctx.stroke(); ctx.lineWidth = lw; ctx.strokeStyle = sel ? '#ffe066' : col; ctx.stroke(); }), X - w / 2, Y - h / 2);
}
function glowAt(X, Y, r, col, a) {
  ctx.globalAlpha = a; vecAt(vec('glow' + r + col, r * 2, r * 2, () => { const g = ctx.createRadialGradient(r, r, r * 0.15, r, r, r); g.addColorStop(0, col + 'e0'); g.addColorStop(0.5, col + '70'); g.addColorStop(1, col + '00'); ctx.fillStyle = g; ctx.fillRect(0, 0, r * 2, r * 2); }), X - r, Y - r); ctx.globalAlpha = 1;
}
const sparkBit = (x, y, c, s = 2) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), s, s); };
function miniBar(X, Y, w, f) { ctx.fillStyle = '#1a1014'; ctx.fillRect(X - w / 2 - 1, Y - 1, w + 2, 5); ctx.fillStyle = f > 0.5 ? '#6fe04a' : f > 0.25 ? '#ffc83a' : '#ff4a3a'; ctx.fillRect(X - w / 2, Y, w * Math.max(0, Math.min(1, f)), 3); ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(X - w / 2, Y, w * Math.max(0, Math.min(1, f)), 1); }

function peopleSoldier(u) {
  const s = PA.st.get(u.id); if (!s) return;
  const [ux, uy] = unitPos(u), [X0, Y0] = P(ux, uy), jx = u.horde ? ((u.id * 37) % 11 - 5) * 1.6 : 0, jy = u.horde ? ((u.id * 53) % 7 - 3) * 1.2 : 0;
  const look = soldierLook(u), str = soldierStrip(...look), [an, i] = poseOf(u, s, str), a = time - s.atkAt, push = s.aim && a < 0.2 ? Math.sin(a / 0.2 * Math.PI) * 5 : 0;
  const X = X0 + jx + (s.aim ? s.aim[0] * push : 0), Y = Y0 + jy + 4 + (s.aim ? s.aim[1] * push * 0.5 : 0), tr = traitsOf(u), sel = u === selected, tall = str.ay - str.top;
  groundRing(X0 + jx, Y0 + jy + 4, 9 + look[2] * 2 + (look[0] === 'giant' ? 3 : 0), u.mode === 'hold' && !sel ? '#ffffff' : TEAM_RING[u.side], sel ? 2.5 : 1.6, sel);
  const cols = tr.map(k => TRAITS[k].color), c0 = cols.length ? cols[Math.floor(time * 2.5 + u.id) % cols.length] : '';
  if (c0) glowAt(X, Y - tall * 0.42, 22 + look[2] * 4, c0, 0.55 + 0.25 * Math.sin(time * 5 + u.id));
  const grow = u.mergeAt !== undefined && time - u.mergeAt < 0.1; // two soldiers just became one stronger one
  bodyAt(str, grow ? 'flash' : an, grow ? 0 : i, s.left, X, Y);
  for (let j = 0, n = cols.length ? 1 + cols.length * 2 : 0; j < n; j++) { const p = (time * 0.7 + j / n + u.id * 0.13) % 1, b = j * 2.4 + u.id; ctx.globalAlpha = 1 - p; sparkBit(X + Math.cos(b) * (10 + 3 * look[2]), Y - 4 - p * tall, cols[j % cols.length]); } ctx.globalAlpha = 1;
  const num = numPic(Math.ceil(u.hp), u.side), top = Y - tall - 5; pic(num, Math.round(X - num.w / 2), Y + 2);
  const hurt = u.hp < maxHpOf(u) * 0.97; if (hurt) miniBar(X, top, 18, u.hp / maxHpOf(u));
  if (tr.length) plate(tr.map(k => TRAITS[k].icon).join('') + (!sel && !tr.includes('jackpot') && (u.horde || tr.length > 1) ? '' : tr.includes('jackpot') ? L('잭팟', 'Jackpot') : tr.map(k => TRAITS[k].name).join('+')), TRAITS[tr[0]].color, X, top - (hurt ? 8 : 2), 9);
  drawStatus(X + 14, Y - tall + 2, u);
}

function peopleHero(u) {
  const s = PA.st.get(u.id); if (!s) return;
  const [ux, uy] = unitPos(u), [X0, Y0] = P(ux, uy), str = heroStrip(u.char, u.side, u.star), [an, i] = poseOf(u, s, str), a = time - s.atkAt, push = s.aim && a < 0.22 && (u.type === 'spear' || u.type === 'knight') ? Math.sin(a / 0.22 * Math.PI) * 9 : 0;
  const X = X0 + (s.aim ? s.aim[0] * push : 0), Y = Y0 + 5 + (s.aim ? s.aim[1] * push * 0.5 : 0), tall = str.ay - str.top, sel = u === selected || (group && group.includes(u)), acc = CHARS[u.char].color;
  const col = coop && u.side === PLAYER ? COOP_TINT[pidOf(u)] : TEAM_RING[u.side];
  glowAt(X0, Y0 + 3, 24, acc, 0.5); groundRing(X0, Y0 + 5, 17, col, 3, sel);
  if (u.skillCd > 0) { ctx.strokeStyle = 'rgba(20,12,16,0.75)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(X0, Y0 + 5, 17, 7.1, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, u.skillCd / heroSkillCd(u))); ctx.stroke(); ctx.lineWidth = 1; } // skill cooldown runs around the ring
  if (u.star > 1) glowAt(X, Y - tall * 0.45, 30, u.star > 2 ? '#ffd24a' : acc, 0.3 + 0.12 * Math.sin(time * 4 + u.id));
  bodyAt(str, an, i, s.left, X, Y);
  if (!(u.skillCd > 0)) for (let j = 0; j < 3; j++) { const b = time * 3 + j * 2.1 + u.id; sparkBit(X0 + Math.cos(b) * 17, Y0 + 4 + Math.sin(b) * 7, '#d8ff9a'); } // skill ready
  const top = Y - tall - 6; miniBar(X, top, 30, u.hp / heroMaxHp(u));
  for (let j = 0; j < u.star; j++) pic(STAR_PIC(), Math.round(X + (j - (u.star - 1) / 2) * 9 - 4), top - 9);
  if (u.traits) drawHeroTraits(u, X, top - 4);
  for (let j = 0; j < Math.min(6, u.doubleShots || 0); j++) sparkBit(X - 15 + j * 4, top + 5, '#9cf', 3);
  drawStatus(X + 20, top + 6, u);
  if (u.side === PLAYER) { const au = u.mode === 'auto'; plate(au ? L('자동', 'Auto') : L('수동', 'Manual'), au ? '#a8ffa0' : '#e6e6f2', X0, Y0 + 16, 8, au ? 'rgba(20,60,30,0.85)' : 'rgba(40,40,50,0.85)'); }
}
let starPic = null;
const STAR_PIC = () => { if (!starPic) { const b = PX.buf(9, 9); PX.grid(b, 1, 1, ['...y...', '..yyy..', 'wwwyyyy', '.wyyyo.', '..yyo..', '.yyoyo.', '.y...o.'], { y: '#ffd83a', w: '#fff6c0', o: '#e8982a' }); starPic = PX.outline(b, '#4a2408'); } return starPic; };

// ---------------- the board ----------------
// composed as one 1:1 pixel buffer; only the boxes around changed tiles are painted again
const gMap = { cols: COLS, rows: ROWS, seed: 7, h: (x, y) => heights[Math.max(0, Math.min(ROWS - 1, y))][Math.max(0, Math.min(COLS - 1, x))], owner: (x, y) => inBounds(x, y) ? owner[y * COLS + x] : -1, field: (x, y) => inBounds(x, y) && tileKind[y * COLS + x] === FIELD,
  house: (x, y) => inBounds(x, y) && (houses.some(h => h.x === x && h.y === y) || buildP[y * COLS + x] > 0 || barracksAt(x, y)) };
function clipBlit(d, s, X, Y, r) { const x0 = Math.max(r[0], X), y0 = Math.max(r[1], Y), x1 = Math.min(r[2], X + s.w), y1 = Math.min(r[3], Y + s.h);
  for (let y = y0; y < y1; y++) { let o = y * d.w + x0, i = (y - Y) * s.w + x0 - X; for (let x = x0; x < x1; x++, o++, i++) { const v = s.d[i]; if (v) d.d[o] = v === PX.SHADOW ? PX.mul(d.d[o], 0.66) : v; } } }
const diaRow = []; for (let j = 0; j < 25; j++) diaRow.push(Math.round(25 * (1 - Math.abs(j - 12) / 12.5))); // half width of the tile diamond per row
function wash(x, y, r) { // the owner's tint, a coloured line where the land ends, the capture flash
  const i = y * COLS + x, o = owner[i]; if (o < 0) return; const d = PA.base, [X, Y] = P(x, y), cx = Math.round(X), cy = Math.round(Y - 0.01), fl = PA.hidden[i] ? tileFlash(i) : 0;
  const tint = o === PLAYER ? 0x4f8dff : 0xff4a3a, edge = o === PLAYER ? 0x9fd0ff : 0xff9a80, k = (tileKind[i] === FIELD ? 0.05 : 0.11) + fl * 0.6, oth = (ax, ay) => !inBounds(ax, ay) || owner[ay * COLS + ax] !== o;
  const ne = oth(x, y - 1), es = oth(x + 1, y), sw = oth(x, y + 1), wn = oth(x - 1, y);
  for (let j = 0; j < 25; j++) { const yy = cy - 12 + j; if (yy < r[1] || yy >= r[3]) continue; const hw = diaRow[j], up = j <= 12;
    for (let q = -hw; q < hw; q++) { const xx = cx + q; if (xx < r[0] || xx >= r[2]) continue; const p = yy * d.w + xx, near = hw - Math.abs(q + 0.5) < 3.2, side = q >= 0 ? (up ? ne : es) : (up ? wn : sw);
      d.d[p] = PX.mix(d.d[p], near && side ? edge : tint, near && side ? 0.62 : k); } }
}
const sunny = new Map(); // the board's ground a bit brighter and warmer than the scenery around it
function sunlit(p) { let q = sunny.get(p); if (!q) { const f = (v, k) => Math.min(255, Math.round(v * k)); q = PX.map(p, v => v === PX.SHADOW ? 0 : (0xff000000 | f((v >> 16) & 255, 1.17) << 16 | f((v >> 8) & 255, 1.13) << 8 | f(v & 255, 0.95)) >>> 0); for (let i = 0; i < p.d.length; i++) if (p.d[i] === PX.SHADOW) q.d[i] = PX.SHADOW; sunny.set(p, q); } return q; }
const cropStage = i => Math.max(0, Math.min(3, Math.floor((time - fieldAt[i]) / CROP_GROW_STEP)));
function peopleTile(x, y, r) {
  const i = y * COLS + x, put = (p, X, Y) => clipBlit(PA.base, p, X, Y, r), at = o => { const [X, Y] = P(x, y); put(o.pic, Math.round(X - o.ax), Math.round(Y - 0.01 - o.ay)); };
  PeopleGround.drawTile(x, y, gMap, (p, X, Y) => put(sunlit(p), X, Y));
  if (tileKind[i] === FIELD) at(PeopleBuild.field({ side: owner[i], v: (x * 7 + y * 3) % 3 })); else if (tillP[i] > 0) at(PeopleBuild.till({ step: Math.min(3, Math.floor(tillP[i] / TILL_TIME * 4)) }));
  wash(x, y, r);
  if (tileKind[i] === FIELD && PA.hidden[i]) at(PeopleBuild.crop({ stage: cropStage(i), f: 0, v: (x + y) % 2 })); // partly behind a higher tile: painted in, no sway
}
function peopleBoard() {
  artTick();
  const N = COLS * ROWS, hs = heights.join('|'); let all = false;
  if (!PA.base) { PA.base = PX.buf(CW, CH); PA.one = newLayer(CW, CH); PA.sig = new Int32Array(N); all = true; }
  if (PA.hs !== hs) { PA.hs = hs; all = true; PA.back = PX.buf(CW, CH); PA.back.d.fill(PX.col('#28401f')); PeopleGround.drawOutside(gMap, CW, CH, (p, X, Y) => clipBlit(PA.back, p, X, Y, [0, 0, CW, CH]));
    for (let i = 0; i < N; i++) { const x = i % COLS, y = (i / COLS) | 0, [n, e, s, w] = tileCorners(x, y, heights[y][x]), cx = n[0], cy = (n[1] + s[1]) / 2; PA.hidden[i] = [n, e, s, w].some(p => coveredAt(x, y, p[0] * 0.95 + cx * 0.05, p[1] * 0.95 + cy * 0.05)); } }
  const dirty = [];
  for (let i = 0; i < N; i++) { const x = i % COLS, y = (i / COLS) | 0, s = tileSig(i) | (gMap.house(x, y) ? 1 << 20 : 0) | (PA.hidden[i] && tileKind[i] === FIELD ? cropStage(i) << 21 : 0); if (all || PA.sig[i] !== s) { PA.sig[i] = s; dirty.push(i); } }
  const n = Math.ceil(PA.k - 0.01), fresh = !PA.big; if (fresh) { PA.big = newLayer(CW * n, CH * n); PA.big.g.imageSmoothingEnabled = false; }
  if (dirty.length) {
    const box = (x, y) => { const [X] = P(x, y), [, a] = P(x, y, MAX_HEIGHT), [, b] = P(x, y, -2); return [Math.max(0, Math.floor(X - 27)), Math.max(0, Math.floor(a - 26)), Math.min(CW, Math.ceil(X + 27)), Math.min(CH, Math.ceil(b + 14))]; };
    const boxes = all || dirty.length > 60 ? [[0, 0, CW, CH]] : dirty.map(i => box(i % COLS, (i / COLS) | 0));
    for (const r of boxes) {
      for (let y = r[1]; y < r[3]; y++) PA.base.d.set(PA.back.d.subarray(y * CW + r[0], y * CW + r[2]), y * CW + r[0]);
      for (let d = 0; d <= COLS + ROWS - 2; d++) for (let x = Math.max(0, d - ROWS + 1); x <= Math.min(COLS - 1, d); x++) { const b = box(x, d - x); if (b[0] < r[2] && b[2] > r[0] && b[1] < r[3] && b[3] > r[1]) peopleTile(x, d - x, r); }
      const w = r[2] - r[0], h = r[3] - r[1], im = PA.one.g.createImageData(w, h), o = new Uint32Array(im.data.buffer);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = PA.base.d[(y + r[1]) * CW + x + r[0]]; o[y * w + x] = (0xff000000 | (v & 255) << 16 | (v & 0xff00) | (v >> 16) & 255) >>> 0; }
      PA.one.g.putImageData(im, r[0], r[1]); if (!fresh) PA.big.g.drawImage(PA.one.c, r[0], r[1], w, h, r[0] * n, r[1] * n, w * n, h * n);
    }
  }
  if (fresh) PA.big.g.drawImage(PA.one.c, 0, 0, CW * n, CH * n);
  ctx.drawImage(PA.big.c, 0, 0, CW, CH);
  for (let i = 0; i < N; i++) { const f = PA.hidden[i] ? 0 : tileFlash(i); if (f) { ctx.globalAlpha = f; ctx.fillStyle = TERR_FLASH[owner[i]]; diamondPath(i % COLS, (i / COLS) | 0); ctx.fill(); } } ctx.globalAlpha = 1;
  for (let d = 0; d <= COLS + ROWS - 2; d++) for (let x = Math.max(0, d - ROWS + 1); x <= Math.min(COLS - 1, d); x++) { const y = d - x, i = y * COLS + x; if (tileKind[i] !== FIELD || PA.hidden[i]) continue;
    const [X, Y] = P(x, y), st = cropStage(i); pin(PeopleBuild.crop({ stage: st, f: st ? Math.floor(time * 2.2 + x * 0.9 + y * 0.6) & 3 : 0, v: (x + y) % 2 }), Math.round(X), Math.round(Y - 0.01)); }
}
// a few pines, rocks and village posts on the board; a tile that becomes a paddy or a house loses its tree
const treeKinds = new Map();
function treeOn(x, y) {
  const key = y * COLS + x; if (!treeKinds.has(key)) { const r = PX.hash(x, y, 91), q = PX.hash(x, y, 37), v = Math.floor(PX.hash(x, y, 5) * 3); let k = null;
    if (Math.min(x, COLS - 1 - x) > 3 && y !== 3 && y !== 11 && Math.abs(x - 11.5) > 1) k = r < 0.06 ? (q < 0.55 ? 'tree' : q < 0.8 ? 'small' : 'bush') : r < 0.075 ? 'rock' : r < 0.083 ? 'stump' : r < 0.095 ? 'doltap' : r < 0.105 ? 'wall' : null;
    if ((x === 4 || x === COLS - 5) && (y === 2 || y === 12)) k = y === 2 ? 'jangseung' : 'sotdae';
    treeKinds.set(key, k && [k, v]); } return treeKinds.get(key);
}

// ---------------- houses and the cauldron ----------------
function peopleHouse(h) {
  const [X, Y] = P(h.x, h.y), age = time - h.builtAt, vil = inVillage(h), stage = age < HOUSE_GROW_TIME * 0.8 ? 0 : vil && h.id % 3 === 0 ? 2 : 1, o = PeopleBuild.house({ side: h.side, stage, mut: h.mut || null, v: h.id % 3 });
  const pop = age < 0.35 ? 1 + Math.sin(age / 0.35 * Math.PI) * 0.22 : 1, x0 = Math.round(X) - o.ax, y0 = Math.round(Y) - o.ay, top = y0 + o.top;
  if (h.mut) { const m = HMUT[h.mut], p = hmutPower(h), pulse = 0.5 + 0.5 * Math.sin(time * 4 + h.id); // special house: glow and dashed links to its kin
    for (const q of hmutKin(h)) if (q.id > h.id) { const [X2, Y2] = P(q.x, q.y); ctx.strokeStyle = m.color; ctx.globalAlpha = 0.4 + 0.3 * pulse; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.lineDashOffset = -time * 12; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X2, Y2); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.lineWidth = 1; }
    glowAt(X, Y - 10, 34, m.color, 0.4 + 0.25 * pulse + (p > 1 ? 0.15 : 0)); }
  if (pop !== 1) { ctx.save(); ctx.translate(X, Y); ctx.scale(pop, pop); ctx.translate(-X, -Y); pic(o.pic, x0, y0); ctx.restore(); } else pic(o.pic, x0, y0);
  if (coop && h.side === PLAYER) { ctx.fillStyle = COOP_TINT[pidOf(h)]; ctx.fillRect(X - 3, Y + 7, 6, 3); }
  ctx.fillStyle = 'rgba(255,214,110,' + (0.35 + 0.25 * Math.sin(time * 3 + h.id)).toFixed(2) + ')'; for (const [wx, wy, ww, wh] of o.windows || []) ctx.fillRect(x0 + wx, y0 + wy, ww, wh);
  if (o.smoke) for (let i = 0; i < 2; i++) { const p = (time * 0.4 + i / 2 + h.id * 0.37) % 1; ctx.globalAlpha = 0.55 * (1 - p); ctx.fillStyle = '#f0ece0'; const r = 2 + p * 3; ctx.fillRect(Math.round(x0 + o.smoke[0] + p * 5 - r / 2), Math.round(y0 + o.smoke[1] - 2 - p * 13), r, r); } ctx.globalAlpha = 1;
  if (h.mut) plate(HMUT[h.mut].icon + (age < 5 ? HMUT[h.mut].name : '') + (hmutPower(h) > 1 ? ' x' + hmutPower(h) : ''), HMUT[h.mut].color, X, top - 6, 9);
  const growing = h.hp < h.maxHp && age < HOUSE_GROW_TIME + 2 && h.hp / h.maxHp >= 0.9 * (HOUSE_START_HP_FRAC + (1 - HOUSE_START_HP_FRAC) * Math.min(1, age / HOUSE_GROW_TIME)); // the straw house already says it is still growing
  if (h.hp < h.maxHp * 0.97 && !growing) miniBar(X, Y + 8, 20, h.hp / h.maxHp);
  ctx.fillStyle = 'rgba(20,12,16,0.5)'; ctx.fillRect(X - 9, Y + 12, 18, 2); ctx.fillStyle = SIDE_COLOR[h.side]; ctx.fillRect(X - 9, Y + 12, 18 * (1 - Math.max(0, h.spawnT) / HOUSE_SPAWN_INTERVAL), 2);
  if (h.broke) brokeTag(X, top - (h.mut ? 18 : 6));
}
function peopleFrame(x, y, f, side) { const [X, Y] = P(x, y); pin(PeopleBuild.frame({ side: Math.max(0, side), step: Math.min(3, Math.floor(f * 4)) }), Math.round(X), Math.round(Y)); miniBar(X, Y + 11, 24, f); }
function peopleVat(b) {
  const [X, Y] = P(b.x, b.y), frac = b.hp / b.maxHp, o = PeopleBuild.cauldron({ side: b.side, state: !b.alive ? 'dead' : frac < 0.4 ? 'hurt' : 'ok', boss: !!b.boss, f: Math.floor(time * 5 + b.id) & 3 }), top = Math.round(Y) - o.ay + o.top;
  const small = (t, c, y) => plate(t, c, X, y, 10);
  if (b.alive) glowAt(X, Y - 20, 40, SIDE_COLOR[b.side], 0.3 + 0.1 * Math.sin(time * 2.5 + b.id));
  pin(o, Math.round(X), Math.round(Y));
  if (!b.alive) return;
  for (let i = 0; i < 4; i++) { const p = (time * 0.45 + i / 4 + b.id * 0.13) % 1; ctx.globalAlpha = 0.5 * (1 - p); ctx.fillStyle = i % 2 ? '#ffffff' : SIDE_COLOR[b.side]; const r = 3 + p * 5; ctx.fillRect(Math.round(X - 9 + i * 6 + Math.sin(p * 6 + i) * 3 - r / 2), Math.round(top + 14 - p * 20), r, r); } ctx.globalAlpha = 1; // steam
  if (coop && b.side === PLAYER) small(pidOf(b) === curP ? L('나', 'Me') : PS[pidOf(b)].ai ? L('AI 동료', 'AI ally') : L('친구', 'Friend'), COOP_TINT[pidOf(b)], Y + 24);
  if (b.boss) small(L('보스 솥', 'Boss cauldron'), '#ff9a8a', Y + 24);
  if (frac < 0.3) { ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(rt * 10)); vecAt(vec('alarm', 72, 72, () => { const g = ctx.createRadialGradient(36, 36, 12, 36, 36, 36); g.addColorStop(0, 'rgba(255,40,40,0.9)'); g.addColorStop(1, 'rgba(255,40,40,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 72, 72); }), X - 36, Y - 52); ctx.globalAlpha = 1; } // about to break
  miniBar(X, Y + 13, 40, frac);
  if (b.blocked) small('🚫', '#ffcc44', top - 2); // the ground around it is lost: no soldiers
  if (b.capT > 0) { ctx.fillStyle = '#1a1014'; ctx.fillRect(X - 19, top - 9, 38, 6); ctx.fillStyle = SIDE_COLOR[b.capBy]; ctx.fillRect(X - 18, top - 8, 36 * Math.min(1, b.capT / vatCaptureTime(b)), 4); }
  if (b.broke && !b.blocked) brokeTag(X, top - 4);
}

// ---------------- things on the map and effects (called from draw() in render.js) ----------------
function peopleThings(things) { // adds the fallen and the trees to the depth-sorted list
  watchUnits();
  for (let i = things.length - 1; i >= 0; i--) if (things[i][1] === 2) things.splice(i, 1); // the old rally flags
  for (const b of barracks) if (b.flag && b.alive) things.push([b.flag.x + b.flag.y, 2, () => { const [X, Y] = P(b.flag.x, b.flag.y); pin(PeopleBuild.flag({ side: PLAYER, f: Math.floor(time * 5) & 3 }), Math.round(X) - 8, Math.round(Y)); }]);
  for (const d of PA.dead) things.push([d.d, 2.5, () => drawDead(d)]);
  const near = new Set(); for (const u of units) { const [x, y] = unitPos(u); near.add(Math.round(x) + Math.round(y) * COLS); }
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) { const t = treeOn(x, y); if (!t || gMap.field(x, y) || gMap.house(x, y) || gMap.h(x, y) === 0) continue;
    things.push([x + y, 1, () => { const [X, Y] = P(x, y), hide = [[0, 0], [-1, 0], [0, -1], [-1, -1], [-2, -1], [-1, -2]].some(([a, b]) => near.has(x + a + (y + b) * COLS)); ctx.globalAlpha = hide && t[0] === 'tree' ? 0.5 : 1; pin(PeopleGround.tree(t[0], t[1]), Math.round(X), Math.round(Y) + 2); ctx.globalAlpha = 1; }]); } // see-through while somebody is behind it
}
// a crescent of light, 4 pictures, in the hero's colour
const slashSets = new Map();
function slashPics(col) {
  let s = slashSets.get(col); if (s) return s; s = [];
  for (let f = 0; f < 4; f++) { const b = PX.buf(104, 64), a0 = -2.9 + f * 0.95, len = f === 3 ? 1.3 : 2.1;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 104; x++) { const dx = (x - 52) / 50, dy = (y - 32) / 29, r = Math.hypot(dx, dy); let a = Math.atan2(dy, dx) - a0; while (a < 0) a += Math.PI * 2; if (a > len) continue;
      const q = a / len, th = 0.34 * Math.sin(Math.min(1, q * 1.15) * Math.PI * 0.86) * (f === 3 ? 0.5 : 1), e = 1 - r; if (e < 0 || e > th) continue;
      PX.set(b, x, y, e < th * 0.38 ? '#ffffff' : e < th * 0.7 ? PX.mix(col, '#ffffff', 0.55) : f === 3 && (x + y) & 1 ? 0 : col); }
    s.push(b); }
  slashSets.set(col, s); return s;
}
let arrowPic = null;
function boltAt(x1, y1, x2, y2, k, col, magic) { // an arrow or a ball of magic on its way
  const q = Math.min(1, k * 1.6), x = x1 + (x2 - x1) * q, y = y1 + (y2 - y1) * q - Math.sin(q * Math.PI) * (magic ? 6 : 10);
  if (q >= 1) return;
  if (magic) { glowAt(x, y, 14, col, 0.9); sparkBit(x - 2, y - 2, '#ffffff', 4); for (let i = 1; i < 4; i++) sparkBit(x - (x2 - x1) * 0.06 * i + Math.sin(i * 5) * 2, y - (y2 - y1) * 0.06 * i, col, 3); return; }
  const a = Math.atan2(y2 - y1 - Math.cos(q * Math.PI) * 24, x2 - x1); ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = '#3a2418'; ctx.fillRect(-10, -1.5, 18, 3); ctx.fillStyle = '#e8d8b0'; ctx.fillRect(-9, -0.5, 15, 1); ctx.fillStyle = '#ffffff'; ctx.fillRect(6, -2, 4, 4); ctx.fillStyle = col; ctx.fillRect(-11, -2, 4, 4); ctx.restore();
}
const heroAtWork = (side, x, y) => { let best = null, bd = 9; for (const h of units) if (h.isHero && h.side === side) { const s = PA.st.get(h.id), d = Math.hypot(h.x - x, h.y - y); if (s && time - s.atkAt < 0.3 && d < bd) { bd = d; best = h; } } return best; };
// draws an effect in the new style and says true, or false to leave it to draw()
function peopleFx(e, ex, ey) {
  if (e.burst) { const k = 1 - e.t / e.max, n = e.n || 10; ctx.globalAlpha = Math.min(1, e.t * 3);
    for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n + (i % 2) * 0.3, d = TILE * (0.15 + k * (0.7 + (i % 3) * 0.2)); sparkBit(ex + Math.cos(a) * d, ey - 10 + Math.sin(a) * d * 0.6 - Math.sin(k * Math.PI) * 8, e.colors ? e.colors[i % e.colors.length] : i % 3 ? e.color : '#ffffff', k < 0.5 ? 3 : 2); } return true; }
  if (e.pop) { const k = 1 - e.t / e.max, c = e.color || SIDE_COLOR[e.side]; ctx.globalAlpha = Math.min(1, e.t * 3); ctx.strokeStyle = c; ctx.lineWidth = 3 * (1 - k) + 1; ctx.beginPath(); ctx.ellipse(ex, ey + 3, TILE * (0.35 + 0.5 * k), TILE * (0.16 + 0.24 * k), 0, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
    for (let i = 0; i < 8; i++) sparkBit(ex + Math.cos(i * 0.785) * TILE * (0.3 + 0.4 * k), ey - 6 - k * 26 + Math.sin(i * 0.785) * 8, i % 2 ? c : '#ffffff', 2); return true; }
  if (e.blast) {
    const h = e.t <= 0.3 && heroAtWork(e.side, e.x, e.y), c = e.color || SIDE_COLOR[e.side]; if (e.t > 0.3 && !h) { ctx.globalAlpha = Math.min(0.35, e.t); fillTiles((x, y) => cheb(x, y, e.x, e.y) <= e.r, c); return true; }
    ctx.globalAlpha = Math.min(0.16, e.t); fillTiles((x, y) => cheb(x, y, e.x, e.y) <= e.r, c); if (!h) return true;
    const k = Math.min(0.999, 1 - e.t / 0.3), acc = CHARS[h.char].color, s = PA.st.get(h.id); ctx.globalAlpha = 1;
    if (h.type === 'mage') { glowAt(ex, ey - 6, 46, acc, 0.9 * (1 - k)); ctx.globalAlpha = 1 - k; for (let i = 0; i < 12; i++) { const a = i * 0.5236 + k, d = 10 + k * 34; sparkBit(ex + Math.cos(a) * d, ey - 6 + Math.sin(a) * d * 0.5 - k * 12, i % 2 ? acc : '#ffffff', 4); } return true; }
    if (h.type === 'archer') { for (let i = 0; i < 5; i++) { const q = Math.min(1, k * 1.5), x = ex + (i - 2) * 13, y = ey - 2 + ((i * 7) % 5 - 2) * 5; ctx.globalAlpha = k < 0.7 ? 1 : 3.3 * (1 - k); ctx.fillStyle = '#3a2418'; ctx.fillRect(x - 1 - (1 - q) * 14, y - 16 - (1 - q) * 50, 3, 16); ctx.fillStyle = acc; ctx.fillRect(x - 1 - (1 - q) * 14, y - 18 - (1 - q) * 50, 3, 4); } return true; }
    const p = slashPics(acc)[Math.floor(k * 4)], left = s && s.left, l = picLayer(p), w = 104, H = 64; // spear and sword: a crescent over the whole swept area
    ctx.save(); ctx.translate(ex, ey - 12); if (left) ctx.scale(-1, 1); ctx.imageSmoothingEnabled = false; ctx.drawImage(l.c, -w * 0.75, -H * 0.75, w * 1.5, H * 1.5); ctx.restore(); return true;
  }
  if (e.x1 !== undefined && !e.color && e.t <= 0.25) { // the line of a normal attack: an arrow, magic, or a spark where the blow lands
    const h = (e.w || 1) >= 2 && units.find(u => u.isHero && u.side === e.side && u.x === e.x1 && u.y === e.y1), [x1, y1] = P(e.x1, e.y1), [x2, y2] = P(e.x2, e.y2), k = 1 - e.t / 0.25; ctx.globalAlpha = 1;
    if (h && (h.type === 'archer' || h.type === 'mage')) { boltAt(x1, y1 - 22, x2, y2 - 14, k, CHARS[h.char].color, h.type === 'mage'); return true; }
    if (k > 0.1 && k < 0.6) { const r = 3 + k * 7; ctx.fillStyle = k < 0.35 ? '#ffffff' : '#ffe27a'; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ctx.fillRect(Math.round(x2 + a * r - 1), Math.round(y2 - 15 + b * r * 0.8 - 1), 2, 2); if (k < 0.3) ctx.fillRect(Math.round(x2 - 2), Math.round(y2 - 17), 4, 4); } return true; }
  return false;
}

// ---------------- faces on the shop cards and the bench ----------------
const faces = new Map();
function faceUrl(c, star) { // head and shoulders of a hero
  const key = c + star; let f = faces.get(key); if (f) return f;
  const o = PeopleChars.hero(c, PLAYER, star), b = PX.buf(38, 34), t = pxCanvas((PX.blit(b, PX.outline(o.f.idle[0], '#f4e6c8'), 19 - o.ax, 2 - o.top), b)); faces.set(key, f = 'url(' + t.c.toDataURL() + ')'); return f;
}
function faceOn(el, c, star) { const v = c ? c + star : ''; if (el.dataset.face !== v) { el.dataset.face = v; el.style.backgroundImage = c ? faceUrl(c, star) : ''; } }

// ---------------- switch ----------------
if (ART_PEOPLE) {
  const css = document.createElement('style'); css.textContent = '.card .l, .hslot.full > span:first-child { display: block; font-size: 0 !important; height: 34px; background: center bottom no-repeat; image-rendering: pixelated; } .hslot.full { height: auto; }'; document.head.appendChild(css);
  const hud0 = updateHud; updateHud = () => { hud0(); cardEls.forEach((el, i) => faceOn(el.children[0], shop[i] && charKey(shop[i]), 1)); hbenchEls.forEach((el, i) => { const h = heroBench[PLAYER][i]; if (h && el.children[0]) faceOn(el.children[0], h.char, h.star); }); };
  drawBoard = peopleBoard; drawSlime = peopleSoldier; drawHero = peopleHero; drawHouse = peopleHouse; drawHouseFrame = peopleFrame; drawVat = peopleVat; hpBar = (x, y, w, f) => miniBar(x + w / 2, y, w, f);
  HMUT.chapel.icon = '🔔';
  // get the pictures ready while the menu is up, a little at a time
  const todo = []; for (const size of [0, 1]) for (const cls of ['recruit', 'soldier', 'builder', ...MUT_ORDER, 'veteran']) for (const side of [0, 1]) todo.push(() => soldierStrip(cls, side, size)); for (const c of CHAR_KEYS) for (const side of [0, 1]) todo.push(() => heroStrip(c, side, 1));
  const later = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 400 }) : f => setTimeout(f, 30), step = () => { artTick(); const f = todo.shift(); if (f) { try { f(); } catch (e) { logErr('art', e); } later(step); } }; later(step);
}
