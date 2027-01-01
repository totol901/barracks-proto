'use strict';
// Isometric projection and draw(): tiles, overlays, effects.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- rendering ----------------
const HEIGHT_COLOR = ['#344236', '#46553f', '#5c5a48', '#6f6858']; // v0.25: muted and darker so units read in front
const TERR_TINT = ['rgba(61,139,255,0.12)', 'rgba(255,75,75,0.12)'];
const TERR_FLASH = ['#bcd8ff', '#ffc4c4'];
const TERR_EDGE = ['rgba(120,180,255,0.35)', 'rgba(255,120,120,0.35)'];

function unitPos(u) {
  if (!u.moving) return [u.x, u.y];
  const k = Math.min(1, u.moving.t / u.moving.total);
  return [u.x + (u.moving.x - u.x) * k, u.y + (u.moving.y - u.y) * k];
}
// screen centre of a unit's sprite: standing on its tile's top (heroes are a 30 px block, slimes sit on their base)
function unitScreen(u) {
  const [ux, uy] = unitPos(u), [X, Y] = P(ux, uy);
  const jx = u.horde ? ((u.id * 37) % 11 - 5) * 1.6 : 0, jy = u.horde ? ((u.id * 53) % 7 - 3) * 1.2 : 0; // v0.23: a wave horde spreads out on shared tiles
  return [X + jx, Y + jy - (u.isHero ? 17 : slimeRadius(u.hp) * mutScale(u) * 0.75 + 2)];
}

// ---------------- isometric projection ----------------
// Tile (x, y) is a diamond ISO_W wide and ISO_H tall; each height level lifts it ISO_STEP px. Fractional positions
// (units mid-step) take the height between the tiles they are between.
const hAt = (x, y) => heights[Math.max(0, Math.min(ROWS - 1, y))][Math.max(0, Math.min(COLS - 1, x))];
function groundH(fx, fy) {
  const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
  const a = hAt(x0, y0) * (1 - ax) + hAt(x0 + 1, y0) * ax, b = hAt(x0, y0 + 1) * (1 - ax) + hAt(x0 + 1, y0 + 1) * ax;
  return a * (1 - ay) + b * ay;
}
// screen point of grid position (fx, fy) on the ground (or at height h)
function P(fx, fy, h) {
  if (h === undefined) h = groundH(fx, fy);
  return [ISO_OX + (fx - fy) * ISO_W / 2, ISO_OY + (fx + fy) * ISO_H / 2 - h * ISO_STEP];
}
// the four corners of tile (x, y)'s top: north, east, south, west
const tileCorners = (x, y, h) => [P(x - 0.5, y - 0.5, h), P(x + 0.5, y - 0.5, h), P(x + 0.5, y + 0.5, h), P(x - 0.5, y + 0.5, h)];
function polyPath(pts) { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.closePath(); }
const diamondPath = (x, y, h) => polyPath(tileCorners(x, y, h === undefined ? heights[y][x] : h));
// run fn with the canvas mapped so the old square tile space [0, TILE]^2 lands on tile (x, y)'s diamond top
function onTile(x, y, fn) {
  const [nx, ny] = P(x - 0.5, y - 0.5, heights[y][x]), k = 1 / TILE;
  ctx.save(); ctx.transform(ISO_W / 2 * k, ISO_H / 2 * k, -ISO_W / 2 * k, ISO_H / 2 * k, nx, ny); fn(); ctx.restore();
}
// the grid position under the old square tile space point (u, v) of tile (x, y), on screen
const onTileP = (x, y, u, v) => P(x - 0.5 + u / TILE, y - 0.5 + v / TILE, heights[y][x]);
// screen -> tile: the front-most tile whose raised top (or wall) covers the point
function pickTile(px, py) {
  const inPoly = (pts) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c; } return c; };
  for (let d = COLS + ROWS - 2; d >= 0; d--) for (let x = Math.min(COLS - 1, d); x >= 0 && d - x < ROWS; x--) {
    const y = d - x, h = heights[y][x], [n, e, s, w] = tileCorners(x, y, h);
    if (inPoly([n, e, s, w])) return { x, y };
    if (h > 0) { const [, e0, s0, w0] = tileCorners(x, y, 0); if (inPoly([w, s, e, e0, s0, w0])) return { x, y }; } // its walls
  }
  return { x: -1, y: -1 };
}
// flat (height 0) inverse, for comparison in the self-test
function flatTile(px, py) {
  const a = (px - ISO_OX) / (ISO_W / 2), b = (py - ISO_OY) / (ISO_H / 2);
  return { x: Math.round((a + b) / 2), y: Math.round((b - a) / 2) };
}
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = c => Math.max(0, Math.min(255, Math.round(c * k)));
  return 'rgb(' + f(n >> 16) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')'; };
const WALL_BASE = 0.7; // map-edge walls go this many levels below 0 so the board has some thickness

// ---------------- cached layers (v0.33.1) ----------------
// The board used to be drawn tile by tile every frame (thousands of canvas operations). Now it lives in one canvas the size of
// the game canvas and only tiles that changed are drawn again; swaying crops and house bodies are small ready-made pictures.
// Every cache is a fixed set of canvases, thrown away when the resolution (VIEW_K) changes, so memory cannot grow.
// Never use ctx.filter / shadowBlur per object per frame: each use makes a GPU layer, and that ate 5 GB in a minute (v0.25 - v0.33).
function newLayer(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return { c, g: c.getContext('2d') }; }
const dropLayer = l => { if (l) l.c.width = l.c.height = 0; }; // free its pixels now, not at some later garbage collection
function drawInto(g, fn) { const keep = ctx; ctx = g; try { fn(); } finally { ctx = keep; } }
// draw a w x h (logical px) picture with its top left at (x, y), snapped to whole backing pixels so it stays sharp
function blit(c, sx, sy, sw, sh, x, y) { ctx.drawImage(c, sx, sy, sw, sh, Math.round(x * VIEW_K) / VIEW_K, Math.round(y * VIEW_K) / VIEW_K, sw / VIEW_K, sh / VIEW_K); }

const board = { layer: null, k: 0, hs: '', sig: new Int32Array(COLS * ROWS), hidden: [], crops: [] };
const tileFlash = i => { const ft = time - capAt[i]; return owner[i] >= 0 && ft >= 0 && ft < CAPTURE_FLASH ? 0.6 * (1 - ft / CAPTURE_FLASH) : 0; };
// what a tile's still picture depends on (heights are checked for the whole map)
const tileSig = i => (owner[i] + 1) | (tileKind[i] === FIELD ? 4 : 0) | (Math.min(63, Math.round(tillP[i] / TILL_TIME * 63)) << 3) | (board.hidden[i] ? Math.ceil(tileFlash(i) * 100) << 9 : 0);
// is screen point (px, py) of tile (x, y) behind a higher tile nearer to the viewer?
function coveredAt(x, y, px, py) {
  for (let dy = 0; dy <= 3; dy++) for (let dx = 0; dx <= 3; dx++) {
    const ax = x + dx, ay = y + dy; if ((!dx && !dy) || !inBounds(ax, ay) || heights[ay][ax] <= heights[y][x]) continue;
    const [n, e, , w] = tileCorners(ax, ay, heights[ay][ax]), [, e0, s0, w0] = tileCorners(ax, ay, heights[y][x]), pts = [n, e, e0, s0, w0, w];
    let c = false; for (let i = 0, j = 5; i < 6; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c; }
    if (c) return true;
  }
  return false;
}
// the screen box a tile can touch at any height, in backing px: [x0, y0, x1, y1]
function tileBox(x, y) {
  const [X, top] = P(x, y, MAX_HEIGHT), [, bot] = P(x, y, -WALL_BASE), k = VIEW_K;
  return [Math.floor((X - ISO_W / 2 - 3) * k), Math.floor((top - ISO_H / 2 - 10) * k), Math.ceil((X + ISO_W / 2 + 3) * k), Math.ceil((bot + ISO_H / 2 + 3) * k)];
}
function drawBoard() {
  const N = COLS * ROWS, hs = heights.join('|') + (landLook() ? '#' + save.exp.land : '');
  let all = false;
  if (board.k !== VIEW_K || !board.layer) {
    dropLayer(board.layer); dropLayer(cropAtlas); houseSprites.forEach(dropLayer); houseSprites.clear(); cropAtlas = null;
    board.layer = newLayer(canvas.width, canvas.height); board.k = VIEW_K; all = true;
  }
  if (board.hs !== hs) { board.hs = hs; all = true;
    for (let i = 0; i < N; i++) { const x = i % COLS, y = (i / COLS) | 0, cs = board.crops[i] = []; let hid = false; // crop roots, and how much of each a higher tile in front hides
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const [bx, by] = onTileP(x, y, 9 + j * 11, 9.5 + k * 11); let cut = 0; while (cut < 9 && coveredAt(x, y, bx, by - cut)) cut++; if (cut) hid = true; cs.push([bx, by, cut]); }
      const [n, e, s, w] = tileCorners(x, y, heights[y][x]); board.hidden[i] = hid || [n, e, s, w].some(p => coveredAt(x, y, p[0] * 0.95 + (n[0]) * 0.05, p[1] * 0.95 + (n[1] + s[1]) / 2 * 0.05)); } }
  const dirty = [];
  for (let i = 0; i < N; i++) { const s = tileSig(i); if (all || board.sig[i] !== s) { board.sig[i] = s; dirty.push(i); } }
  if (dirty.length) drawInto(board.layer.g, () => {
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
    const boxes = dirty.length > N / 4 ? null : dirty.map(i => tileBox(i % COLS, (i / COLS) | 0));
    if (boxes) { ctx.beginPath(); for (const [x0, y0, x1, y1] of boxes) ctx.rect(x0, y0, x1 - x0, y1 - y0); ctx.clip(); }
    ctx.clearRect(0, 0, board.layer.c.width, board.layer.c.height);
    ctx.setTransform(VIEW_K, 0, 0, VIEW_K, 0, 0);
    // back to front (by x + y) so nearer, higher tiles cover the walls behind them
    for (let d = 0; d <= COLS + ROWS - 2; d++) for (let x = Math.max(0, d - ROWS + 1); x <= Math.min(COLS - 1, d); x++) {
      if (boxes) { const b = tileBox(x, d - x); if (!boxes.some(o => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1])) continue; }
      drawTile(x, d - x);
    }
    ctx.restore();
  });
  ctx.drawImage(board.layer.c, 0, 0, board.layer.c.width / VIEW_K, board.layer.c.height / VIEW_K);
  for (let i = 0; i < N; i++) { const f = board.hidden[i] ? 0 : tileFlash(i); if (f) { ctx.globalAlpha = f; ctx.fillStyle = TERR_FLASH[owner[i]]; diamondPath(i % COLS, (i / COLS) | 0); ctx.fill(); } }
  ctx.globalAlpha = 1;
  for (let d = 0; d <= COLS + ROWS - 2; d++) for (let x = Math.max(0, d - ROWS + 1); x <= Math.min(COLS - 1, d); x++) if (tileKind[(d - x) * COLS + x] === FIELD) drawCrops(x, d - x);
}

// a tile's still picture (goes into the board layer)
function drawTile(x, y) {
  const h = heights[y][x], i = y * COLS + x, look = landLook(), col = (look ? look.h : HEIGHT_COLOR)[h];
  const [n, e, s, w] = tileCorners(x, y, h);
  // walls toward the viewer: left (south-west edge, neighbour y+1) and right (south-east edge, neighbour x+1)
  const lowL = y + 1 < ROWS ? heights[y + 1][x] : -WALL_BASE, lowR = x + 1 < COLS ? heights[y][x + 1] : -WALL_BASE;
  if (lowL < h) { const [, , s0, w0] = tileCorners(x, y, lowL); polyPath([w, s, s0, w0]); ctx.fillStyle = shade(col, 0.62); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke(); }
  if (lowR < h) { const [, e0, s0] = tileCorners(x, y, lowR); polyPath([s, e, e0, s0]); ctx.fillStyle = shade(col, 0.45); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke(); }
  polyPath([n, e, s, w]); ctx.fillStyle = col; ctx.fill();
  if (look) { landDecor(x, y, n, e, s, w); polyPath([n, e, s, w]); } // v0.35
  // territory: a soft wash of the owner's colour over the height colour (heights stay readable), flash on capture
  const o = owner[i], fl = board.hidden[i] ? tileFlash(i) : 0; // most flashes are drawn over the board
  if (o >= 0) { ctx.fillStyle = TERR_TINT[o]; ctx.fill(); }
  if (fl) { ctx.globalAlpha = fl; ctx.fillStyle = TERR_FLASH[o]; ctx.fill(); ctx.globalAlpha = 1; }
  ctx.globalAlpha = 0.5; drawFieldTile(x, y); ctx.globalAlpha = 1; // v0.25: fields stay in the background
  polyPath([n, e, s, w]); ctx.strokeStyle = 'rgba(0,0,0,0.22)'; ctx.lineWidth = 1; ctx.stroke();
  // territory border on the edges where the owner changes (N-E: y-1, E-S: x+1, S-W: y+1, W-N: x-1)
  if (o >= 0) {
    const other = (ax, ay) => !inBounds(ax, ay) || owner[ay * COLS + ax] !== o;
    ctx.strokeStyle = TERR_EDGE[o]; ctx.lineWidth = 2; ctx.beginPath();
    for (const [a, b, ax, ay] of [[n, e, x, y - 1], [e, s, x + 1, y], [s, w, x, y + 1], [w, n, x - 1, y]])
      if (other(ax, ay)) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
    ctx.stroke(); ctx.lineWidth = 1;
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.font = '9px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.fillText(h, n[0], n[1] + 2);
}
// fill a list of tiles (each at its own height); outline the edge of the set
function fillTiles(inSet, fill, stroke) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (inSet(x, y)) {
    diamondPath(x, y); ctx.fillStyle = fill; ctx.fill();
    if (stroke) {
      const [n, e, s, w] = tileCorners(x, y, heights[y][x]);
      ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.beginPath();
      for (const [a, b, ax, ay] of [[n, e, x, y - 1], [e, s, x + 1, y], [s, w, x, y + 1], [w, n, x - 1, y]])
        if (!inBounds(ax, ay) || !inSet(ax, ay)) { ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
      ctx.stroke(); ctx.lineWidth = 1;
    }
  }
}

function draw() {
  ctx.setTransform(VIEW_K, 0, 0, VIEW_K, 0, 0); // logical px -> backing px (devicePixelRatio, phone fit)
  ctx.save();
  if (shakeT > 0) { // screen shake (real time, so it also settles while paused)
    const a = shakeAmp * Math.min(1, shakeT / 0.3);
    ctx.translate(Math.sin(rt * 97) * a, Math.cos(rt * 83) * a);
  }
  ctx.fillStyle = (landLook() || { bg: '#0d0f14' }).bg; ctx.fillRect(-20, -20, CW + 40, CH + 40);
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  drawBoard();
  drawHover();
  // order markers for the selected units
  for (const s of group || (selected ? [selected] : [])) if (s.mode === 'hold' && s.order) {
    diamondPath(s.order.x, s.order.y); ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
  }
  // leader aura: the square of tiles around each hero, drawn flat at the hero's height
  for (const h of units) if (h.isHero) {
    const [hx, hy] = unitPos(h), r = auraRange(h) + 0.5, hh = groundH(hx, hy);
    const x0 = Math.max(-0.5, hx - r), x1 = Math.min(COLS - 0.5, hx + r), y0 = Math.max(-0.5, hy - r), y1 = Math.min(ROWS - 0.5, hy + r);
    polyPath([P(x0, y0, hh), P(x1, y0, hh), P(x1, y1, hh), P(x0, y1, hh)]);
    ctx.fillStyle = h.side === PLAYER ? 'rgba(61,139,255,0.05)' : 'rgba(255,75,75,0.05)'; ctx.fill();
    ctx.strokeStyle = h.side === PLAYER ? 'rgba(120,180,255,0.3)' : 'rgba(255,120,120,0.3)'; ctx.stroke();
  }
  // skill aiming preview
  if (aiming && mouseTile && inBounds(mouseTile.x, mouseTile.y)) {
    const mt = mouseTile;
    if (aiming.type === 'mage') {
      const ok = cheb(aiming.x, aiming.y, mt.x, mt.y) <= MAGE_BLAST_RANGE, r = MAGE_BLAST_RADIUS;
      fillTiles((x, y) => cheb(x, y, mt.x, mt.y) <= r, ok ? 'rgba(199,125,255,0.35)' : 'rgba(120,120,120,0.35)');
    } else {
      ctx.strokeStyle = '#ffe066'; ctx.setLineDash([6, 4]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(...P(aiming.x, aiming.y)); ctx.lineTo(...P(mt.x, mt.y)); ctx.stroke();
      ctx.setLineDash([]); ctx.lineWidth = 1;
    }
  }
  // rally flag lines on the ground
  for (const b of barracks) if (b.flag && b.alive) {
    ctx.strokeStyle = 'rgba(120,180,255,0.6)'; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(...P(b.x, b.y)); ctx.lineTo(...P(b.flag.x, b.flag.y)); ctx.stroke(); ctx.setLineDash([]);
  }
  // everything standing on the map, back to front: vats, houses, flags, slimes, heroes
  const things = [];
  for (const b of barracks) things.push([b.x + b.y, 0, () => drawVat(b)]);
  for (let i = 0; i < buildP.length; i++) if (buildP[i] > 0) { const x = i % COLS, y = (i / COLS) | 0; things.push([x + y, 0, () => drawHouseFrame(x, y, buildP[i] / HOUSE_BUILD_TIME, owner[i])]); }
  for (const h of houses) things.push([h.x + h.y, 0, () => drawHouse(h)]);
  for (const b of barracks) if (b.flag && b.alive) things.push([b.flag.x + b.flag.y, 2, () => {
    const [fx, fy] = P(b.flag.x, b.flag.y);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(fx - 4, fy); ctx.lineTo(fx - 4, fy - 24); ctx.stroke(); ctx.lineWidth = 1;
    ctx.fillStyle = SIDE_COLOR[PLAYER];
    ctx.beginPath(); ctx.moveTo(fx - 4, fy - 24); ctx.lineTo(fx + 10, fy - 19); ctx.lineTo(fx - 4, fy - 14); ctx.fill();
  }]);
  for (const u of units) { const [ux, uy] = unitPos(u); things.push([ux + uy, u.isHero ? 4 : 3 + Math.min(0.9, u.hp / 1000), () => u.isHero ? drawHero(u) : drawSlime(u)]); }
  if (ART_PEOPLE) peopleThings(things); // src/people.js
  things.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
  for (const t of things) t[2]();
  // effects
  for (const e of effects) {
    const [ex, ey] = e.x !== undefined ? P(e.x, e.y) : [0, 0];
    ctx.globalAlpha = Math.min(1, e.t * 4);
    if (ART_PEOPLE && peopleFx(e, ex, ey)) { ctx.globalAlpha = 1; continue; }
    if (e.slot) { drawSlot(e); ctx.globalAlpha = 1; continue; }
    if (e.fountain) { drawFountain(e, ex, ey); continue; }
    if (e.dmgNum !== undefined) {
      const k = 1 - e.t / e.max;
      ctx.globalAlpha = Math.min(1, e.t * 3);
      ctx.font = 'bold 11px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#000'; ctx.lineWidth = 2.5;
      ctx.fillStyle = e.side === ENEMY ? '#fff2a8' : '#ff9a8a';
      const tx = ex + e.j * 5, ty = ey - TILE * 0.3 - k * 16;
      ctx.strokeText(e.dmgNum, tx, ty); ctx.fillText(e.dmgNum, tx, ty);
      ctx.lineWidth = 1; ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
    } else if (e.burst) {
      const k = 1 - e.t / e.max, n = e.n || 10;
      ctx.globalAlpha = Math.min(1, e.t * 2.5);
      for (let i = 0; i < n; i++) {
        const a = i * Math.PI * 2 / n + (i % 2) * 0.3, d = TILE * (0.2 + k * (0.7 + (i % 3) * 0.15));
        ctx.fillStyle = e.colors ? e.colors[i % e.colors.length] : e.color;
        ctx.beginPath(); ctx.arc(ex + Math.cos(a) * d, ey + Math.sin(a) * d, 3 * (1 - k) + 1, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = e.color; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(ex, ey, TILE * (0.3 + k * 0.5), (TILE * (0.3 + k * 0.5)) * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
    } else if (e.pop) {
      const k = 1 - e.t / e.max;
      ctx.globalAlpha = Math.min(1, e.t * 3);
      ctx.strokeStyle = e.color || SIDE_COLOR[e.side]; ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath(); ctx.ellipse(ex, ey, TILE * (0.35 + 0.55 * k), (TILE * (0.35 + 0.55 * k)) * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = e.color || SIDE_COLOR[e.side];
      for (let i = 0; i < 6; i++) { // droplets
        const a = i * Math.PI / 3 + 0.5, d = TILE * (0.3 + 0.6 * k);
        ctx.beginPath(); ctx.arc(ex + Math.cos(a) * d, ey + Math.sin(a) * d - 6 * Math.sin(k * Math.PI), 2.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (e.bigNum) { // v0.25 sweep: big ×N that pops in, +gold under it
      const k = 1 - e.t / e.max, s = k < 0.15 ? 0.5 + 0.8 * k / 0.15 : 1.3 - Math.min(0.3, (k - 0.15) * 1.5);
      ctx.globalAlpha = Math.min(1, e.t * 2.5);
      const tx = Math.max(60, Math.min(CW - 60, ex)), ty = Math.max(30, ey - TILE * (1.2 + k * 0.5));
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = '#000';
      ctx.font = 'bold ' + Math.round(e.size * s) + 'px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.lineWidth = 5;
      ctx.fillStyle = '#ffe066'; ctx.strokeText(e.bigNum, tx, ty); ctx.fillText(e.bigNum, tx, ty);
      if (e.gold > 0) {
        ctx.font = 'bold 15px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.lineWidth = 3.5;
        const gt = '+' + e.gold + '💰', gy = ty + e.size * 0.55 + 6;
        ctx.strokeText(gt, tx, gy); ctx.fillStyle = '#ffd24a'; ctx.fillText(gt, tx, gy);
      }
      ctx.lineWidth = 1; ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
    } else if (e.text) {
      const k = 1 - e.t / e.max;
      ctx.globalAlpha = Math.min(1, e.t * 2);
      ctx.fillStyle = e.color || '#fff'; ctx.font = 'bold ' + (e.small ? 10 : 13) + 'px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = '#000'; ctx.lineWidth = e.small ? 2.5 : 3;
      const tx = Math.max(e.small ? 20 : 50, Math.min(CW - (e.small ? 20 : 50), ex)), ty = Math.max(10, ey - TILE * ((e.rise !== undefined ? e.rise : 0.7) + k * 0.6));
      ctx.strokeText(e.text, tx, ty); ctx.fillText(e.text, tx, ty);
      ctx.lineWidth = 1; ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
    } else if (e.heroMerge) {
      const k = 1 - e.t / e.max; // 0 -> 1
      ctx.globalAlpha = Math.min(1, e.t * 2);
      ctx.strokeStyle = '#ffd24a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(ex, ey, TILE * (0.4 + 1.6 * k), (TILE * (0.4 + 1.6 * k)) * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = i * Math.PI / 4 + k;
        ctx.beginPath();
        ctx.moveTo(ex + Math.cos(a) * TILE * 0.5, ey + Math.sin(a) * TILE * 0.5);
        ctx.lineTo(ex + Math.cos(a) * TILE * (0.8 + k), ey + Math.sin(a) * TILE * (0.8 + k));
        ctx.stroke();
      }
      ctx.lineWidth = 1;
      ctx.fillStyle = '#ffd24a'; ctx.font = 'bold 18px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(e.lvText || '\u2605'.repeat(e.star) + L(' 합체', ' Merge'), Math.max(60, Math.min(CW - 60, ex)), Math.max(12, ey - TILE * (0.9 + k * 0.6)));
      ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
    } else if (e.blast) {
      ctx.globalAlpha = Math.min(0.6, e.t * 2);
      ctx.fillStyle = e.color || SIDE_COLOR[e.side];
      fillTiles((x, y) => cheb(x, y, e.x, e.y) <= e.r, ctx.fillStyle);
    } else if (e.ring) {
      ctx.strokeStyle = e.side < 0 ? '#fff' : SIDE_COLOR[e.side];
      ctx.beginPath(); ctx.ellipse(ex, ey, TILE * 0.5, (TILE * 0.5) * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.strokeStyle = e.color || (e.side === PLAYER ? '#9cf' : '#f99');
      ctx.lineWidth = e.w || 1;
      ctx.beginPath(); { const [x1, y1] = P(e.x1, e.y1), [x2, y2] = P(e.x2, e.y2); ctx.moveTo(x1, y1 - 12); ctx.lineTo(x2, y2 - 12); } ctx.stroke();
      ctx.lineWidth = 1;
    }
    ctx.globalAlpha = 1;
  }
  drawEventMarks(); // v0.33
  // box select rectangle
  if (press && boxing && mouseAt) {
    ctx.fillStyle = 'rgba(255,224,102,0.08)'; ctx.strokeStyle = '#ffe066'; ctx.setLineDash([5, 3]);
    ctx.fillRect(press.px, press.py, mouseAt.px - press.px, mouseAt.py - press.py);
    ctx.strokeRect(press.px + 0.5, press.py + 0.5, mouseAt.px - press.px, mouseAt.py - press.py); ctx.setLineDash([]);
  }
  ctx.restore();
  if (flashT > 0 && !calm()) { ctx.fillStyle = 'rgba(255,240,190,' + Math.min(0.6, flashT / 0.25 * 0.45) + ')'; ctx.fillRect(0, 0, CW, CH); }
  drawJuice(); // v0.23 combo counter and banners
  if (speed > 1 && !paused && !gameOver) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(CW - 44, 4, 40, 18);
    ctx.fillStyle = '#ffe066'; ctx.font = 'bold 12px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(speed + L('배 \u25B6\u25B6', 'x \u25B6\u25B6'), CW - 24, 13); ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  }
  if (paused || gameOver) {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, CW, CH);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 32px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const msg = gameOver === 'win' ? L('승리', 'Victory') : gameOver === 'lose' ? L('패배', 'Defeat') : L('일시정지', 'Paused');
    ctx.fillText(msg, CW / 2, CH / 2 - 10);
    ctx.font = '14px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
    ctx.fillText(gameOver ? L('곧 보상 화면 (R로 건너뛰기)', 'Rewards coming (R to skip)') : L('Space로 계속 (명령은 그대로 됩니다)', 'Space to resume (orders still work)'), CW / 2, CH / 2 + 22);
  }
}

function drawHero(u) {
  const [X, Y] = unitScreen(u), s = 15, def = HERO_TYPES[u.type];
  ctx.strokeStyle = coop && u.side === PLAYER ? COOP_TINT[pidOf(u)] : TEAM_RING[u.side]; ctx.lineWidth = 3; // v0.25 team ring on the ground; v0.32 co-op: owner tint
  ctx.beginPath(); ctx.ellipse(X, Y + s + 2, s + 7, 7, 0, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
  ctx.fillStyle = SIDE_DARK[u.side];
  ctx.fillRect(X - s, Y - s, 2 * s, 2 * s);
  ctx.fillStyle = SIDE_COLOR[u.side];
  ctx.fillRect(X - s + 3, Y - s + 3, 2 * s - 6, 2 * s - 6);
  ctx.fillStyle = CHARS[u.char].color; // character band: which variant this is
  ctx.fillRect(X - s + 3, Y - s + 3, 2 * s - 6, 4);
  const sel = u === selected || (group && group.includes(u));
  if (sel) { ctx.strokeStyle = 'rgba(255,224,102,0.5)'; ctx.lineWidth = 2; ctx.strokeRect(X - s - 4, Y - s - 4, 2 * s + 8, 2 * s + 8); }
  ctx.strokeStyle = sel ? '#ffe066' : TEAM_RING[u.side];
  ctx.lineWidth = sel ? 3 : 2.5;
  ctx.strokeRect(X - s, Y - s, 2 * s, 2 * s); ctx.lineWidth = 1;
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(def.letter, X, Y + 1);
  // star pips
  ctx.fillStyle = '#ffd24a';
  for (let i = 0; i < u.star; i++) {
    const px = X + (i - (u.star - 1) / 2) * 8;
    ctx.beginPath(); ctx.arc(px, Y - s - 4, 3, 0, Math.PI * 2); ctx.fill();
  }
  if (u.traits) drawHeroTraits(u, X, Y - s); // v0.30 무쌍: mutation traits
  // skill cooldown: dark sweep over the body, green corner dot when ready
  if (u.skillCd > 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.moveTo(X, Y);
    ctx.arc(X, Y, s * 0.9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, u.skillCd / heroSkillCd(u))); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '9px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
    ctx.fillText(Math.ceil(u.skillCd), X + s - 5, Y + s - 6);
  } else {
    ctx.fillStyle = '#6f6';
    ctx.beginPath(); ctx.arc(X + s - 3, Y + s - 3, 3.5, 0, Math.PI * 2); ctx.fill();
  }
  if (u.doubleShots > 0) {
    ctx.fillStyle = '#9cf';
    for (let i = 0; i < u.doubleShots; i++) ctx.fillRect(X - s + 2 + i * 5, Y + s - 5, 3, 3);
  }
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  hpBar(X - s, Y + s + 2, 2 * s, u.hp / heroMaxHp(u));
  drawStatus(X + s + 4, Y - s + 2, u);
  if (u.side === PLAYER) { // small 자동 / 수동 tag under the HP bar
    const au = u.mode === 'auto';
    ctx.font = 'bold 8px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = au ? 'rgba(20,60,30,0.85)' : 'rgba(40,40,50,0.85)'; ctx.fillRect(X - 10, Y + s + 7, 20, 10);
    ctx.fillStyle = au ? '#9f9' : '#dde'; ctx.fillText(au ? L('자동', 'Auto') : L('수동', 'Manual'), X, Y + s + 12.5);
    ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  }
}
// passive status markers: burn (orange), slow (ice blue), mark (purple), stun (yellow)
const STATUS = [['burnT', '#ff7a2a'], ['slowT', '#8fd8ff'], ['markT', '#c07bff'], ['stunT', '#ffe066']];
function drawStatus(X, Y, u) {
  let i = 0;
  for (const [k, col] of STATUS) if (u[k] > 0) {
    ctx.fillStyle = col; ctx.strokeStyle = '#000';
    ctx.beginPath(); ctx.arc(X, Y + i * 7, 2.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); i++;
  }
}
