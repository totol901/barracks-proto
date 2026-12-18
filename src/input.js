'use strict';
// Terrain lever, selection helpers, mouse and keyboard.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- terrain lever ----------------
function editTerrain(x, y, delta) {
  if (terrainCd > 0 || gameOver || stage < UNLOCK_ALL) return false;
  const nh = heights[y][x] + delta;
  if (nh < 0 || nh > MAX_HEIGHT) return false;
  heights[y][x] = nh;
  fieldCache.clear();
  terrainCd = TERRAIN_COOLDOWN;
  effects.push({ ring: true, x, y, side: -1, t: 0.5 });
  return true;
}

// ---------------- selection helpers ----------------
function shake(t, amp) { shakeAmp = shakeT > 0 ? Math.max(shakeAmp, amp) : amp; shakeT = Math.max(shakeT, t); }
const playerHeroes = () => units.filter(u => u.isHero && u.side === PLAYER && u.hp > 0).sort((a, b) => a.id - b.id);
function selectHero(h) { selected = h || null; group = null; aiming = null; }
// A: the selected hero (or the box-selected group) goes back to 자동. Returns how many switched.
function heroesToAuto() {
  if (gameOver) return 0;
  const hs = (group || (selected && selected.isHero ? [selected] : [])).filter(h => h.isHero && h.side === PLAYER && h.hp > 0 && h.mode !== 'auto');
  for (const h of hs) { setHeroAuto(h); effects.push({ text: L('자동', 'Auto'), x: h.x, y: h.y, t: 0.9, max: 0.9, color: '#9f9' }); }
  if (hs.length) autoT = 0; // pick goals on the next tick, even while paused the mark changes now
  return hs.length;
}
// roster mark: 자동 -> 수동 holds where it stands, 수동 -> 자동
function toggleHeroAuto(h) {
  if (gameOver || !h || !h.isHero || h.side !== PLAYER || h.hp <= 0) return;
  if (h.mode === 'auto') { h.mode = 'hold'; h.order = { x: h.moving ? h.moving.x : h.x, y: h.moving ? h.moving.y : h.y }; }
  else { setHeroAuto(h); autoT = 0; }
  effects.push({ text: h.mode === 'auto' ? L('자동', 'Auto') : L('수동', 'Manual'), x: h.x, y: h.y, t: 0.9, max: 0.9, color: h.mode === 'auto' ? '#9f9' : '#dde' });
}

// Tab: next (or previous) living hero
function cycleHero(dir) {
  const hs = playerHeroes();
  if (!hs.length) return null;
  const i = hs.indexOf(selected);
  selectHero(hs[i < 0 ? (dir > 0 ? 0 : hs.length - 1) : (i + dir + hs.length) % hs.length]);
  return selected;
}

// Send several heroes to (tx, ty) together: the closest takes the target, the rest the nearest free tiles around it.
// Free = no barracks, no hero standing or holding there (other than the group itself), not given to another member.
function orderGroup(hs, tx, ty) {
  const taken = new Set();
  for (const u of units) if (u.isHero && u.hp > 0 && !hs.includes(u)) {
    taken.add(u.x + ',' + u.y);
    if (u.side === PLAYER && u.mode === 'hold' && u.order) taken.add(u.order.x + ',' + u.order.y);
  }
  const cand = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
    if (!barracksAt(x, y)) cand.push({ x, y, d: cheb(x, y, tx, ty) * 100 + Math.hypot(x - tx, y - ty) });
  cand.sort((a, b) => a.d - b.d);
  const order = [...hs].sort((a, b) => Math.hypot(a.x - tx, a.y - ty) - Math.hypot(b.x - tx, b.y - ty));
  for (const h of order) {
    const c = cand.find(c => !taken.has(c.x + ',' + c.y));
    if (!c) break;
    taken.add(c.x + ',' + c.y);
    h.mode = 'hold'; h.order = { x: c.x, y: c.y };
  }
}

// box select in canvas pixels: your heroes whose drawn centre is inside
function boxSelect(x0, y0, x1, y1) {
  const [ax, bx] = [Math.min(x0, x1), Math.max(x0, x1)], [ay, by] = [Math.min(y0, y1), Math.max(y0, y1)];
  const hs = playerHeroes().filter(h => { const [X, Y] = unitScreen(h); return X >= ax && X <= bx && Y >= ay && Y <= by; });
  aiming = null;
  if (hs.length >= 2) { group = hs; selected = hs[0]; } else selectHero(hs[0]);
  return hs;
}

// ---------------- input ----------------
let dragFlag = null, mouseTile = null;
// press = where a left click on the map started; it becomes a box select once the mouse travels BOX_DRAG_PX
let press = null, boxing = false, mouseAt = null, mouseClient = null;

// the living player hero drawn closest to a canvas point (within ~0.7 tile)
function heroAtPoint(px, py) {
  let best = null, bd = TILE * 0.7;
  for (const u of units) if (u.isHero && u.side === PLAYER && u.hp > 0) {
    const [X, Y] = unitScreen(u), d = Math.hypot(X - px, Y - py);
    if (d < bd) { bd = d; best = u; }
  }
  return best;
}

function eventTile(e) {
  const r = canvas.getBoundingClientRect();
  const px = (e.clientX - r.left) * canvas.width / r.width;
  const py = (e.clientY - r.top) * canvas.height / r.height;
  return { px, py, ...pickTile(px, py) };
}

function playerUnitAt(x, y) {
  let best = null;
  const rank = u => u.isHero ? 1e9 + u.star : u.power; // heroes win the click over soldiers on the same tile
  for (const u of units) if (u.side === PLAYER && u.x === x && u.y === y && (!best || rank(u) > rank(best))) best = u;
  return best;
}

// right click on an item icon of the selected hero: unequip it
function tryUnequipAt(px, py) {
  const h = selected;
  if (!h || !h.isHero || h.side !== PLAYER) return false;
  for (let i = 0; i < h.items.length; i++) {
    const [ix, iy] = heroItemPos(h, i);
    if (Math.hypot(ix - px, iy - py) <= ITEM_ICON_R + 2) { unequipItem(h, i); return true; }
  }
  return false;
}

// a plain left click on tile (x, y), after the mouse came up without dragging
function clickTile(x, y) {
  if (gameOver) return;
  if (tutClick(x, y)) return;
  const u = playerUnitAt(x, y);
  if (group) {
    if (u && group.includes(u)) { group = null; selected = null; return; }
    orderGroup(group, x, y);
    return;
  }
  if (selected) {
    if (u === selected) { selected = null; return; }
    selected.mode = 'hold';
    selected.order = { x, y };
    return;
  }
  const hs = v17 && houseAt(x, y);
  if (hs && hs.side === PLAYER && hs.sym && !(u && u.isHero)) { openHouseMenu(hs); return; } // v0.17: 솥에 넣기
  if (u) selected = u;
}

canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('mousedown', e => {
  const t = eventTile(e);
  if (!inBounds(t.x, t.y) || gameOver) return;
  if (e.button === 2) { if (!tryUnequipAt(t.px, t.py)) editTerrain(t.x, t.y, e.shiftKey ? -1 : 1); return; }
  if (e.button !== 0) return;
  if (aiming) { if (castSkill(aiming, t.x, t.y)) aiming = null; return; }
  // flags take priority so they can always be grabbed
  for (const b of barracks) if (b.flag && b.alive && Math.hypot(P(b.flag.x, b.flag.y)[0] + 2 - t.px, P(b.flag.x, b.flag.y)[1] - 14 - t.py) < 16) {
    dragFlag = b; heroBarracks = b.id; return;
  }
  press = t; boxing = false; mouseAt = t;
});
canvas.addEventListener('mousemove', e => {
  const t = eventTile(e);
  mouseTile = t;
  if (!dragFlag) return;
  if (inBounds(t.x, t.y)) dragFlag.flag = { x: t.x, y: t.y };
});
canvas.addEventListener('mouseleave', () => { mouseTile = null; });
window.addEventListener('mousemove', e => {
  mouseClient = { x: e.clientX, y: e.clientY };
  if (press) {
    const t = eventTile(e);
    mouseAt = { px: Math.max(0, Math.min(canvas.width, t.px)), py: Math.max(0, Math.min(canvas.height, t.py)) };
    if (!boxing && Math.hypot(t.px - press.px, t.py - press.py) > BOX_DRAG_PX) boxing = true;
  }
  if (dragItem === null && !dragHero) return;
  ghost.style.display = 'block'; ghost.style.left = (e.clientX - 12) + 'px'; ghost.style.top = (e.clientY - 12) + 'px';
});
window.addEventListener('mouseup', e => {
  dragFlag = null;
  if (press && e.button === 0) {
    const p = press; press = null;
    if (boxing) { boxing = false; if (!gameOver) boxSelect(p.px, p.py, mouseAt.px, mouseAt.py); }
    else clickTile(p.x, p.y);
  }
  if (dragHero) { // v0.13: bench hero dropped on a vat (or within 2 tiles of one) deploys there; a plain click deploys at the hero vat
    const h = dragHero; dragHero = null; ghost.style.display = 'none';
    const i = heroBench[PLAYER].indexOf(h);
    if (i < 0) return;
    if (e.target === canvas) {
      const t = eventTile(e);
      const b = barracks.filter(v => v.alive && v.side === PLAYER && cheb(v.x, v.y, t.x, t.y) <= 2).sort((a, c) => cheb(a.x, a.y, t.x, t.y) - cheb(c.x, c.y, t.x, t.y))[0];
      if (b) deployHero(PLAYER, i, b); else notify(L('내 솥으로 끌어다 놓으세요', 'Drag it onto your cauldron'));
    } else if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) < 5) deployHero(PLAYER, i, heroSpawnBarracks());
    return;
  }
  if (dragItem === null) return;
  const i = dragItem; dragItem = null; ghost.style.display = 'none';
  if (e.target === canvas) {
    const t = eventTile(e), h = heroAtPoint(t.px, t.py);
    if (h) equipFromBench(h, i);
  } else if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) < 5 && selected && selected.isHero && selected.side === PLAYER) {
    equipFromBench(selected, i); // plain click on a slot
  }
});
window.addEventListener('keydown', e => {
  if (metaScreen) { if (e.code === 'Escape' && metaScreen !== 'menu') showMeta('menu'); return; }
  if (lvPick && /^Digit[1-3]$/.test(e.code)) { choosePick(+e.code[5] - 1); return; }
  if (e.code === 'Space') { e.preventDefault(); if (!gameOver) paused = !paused; }
  else if (e.code === 'Escape') { if (aiming) aiming = null; else { selected = null; group = null; } }
  else if (e.code === 'Tab') { e.preventDefault(); if (!gameOver) cycleHero(e.shiftKey ? -1 : 1); }
  else if (e.code === 'KeyF') speed = speed === 1 ? 2 : 1;
  else if (e.code === 'KeyR') { if (gameOver) { resultAt = null; showMeta('result'); } else { reset(); renderDeckRow(); } } // restart: same tier, no rewards
  else if (/^Digit[1-5]$/.test(e.code)) buyHero(+e.code[5] - 1);
  else if (e.code === 'KeyD') reroll();
  else if (e.code === 'KeyE') buyXp();
  else if (e.code === 'KeyS') { if (selected && selected.isHero) sellHero(selected); }
  else if (e.code === 'KeyW') { if (!gameOver) setStance(); }
  else if (e.code === 'KeyA') heroesToAuto();
  else if (e.code === 'KeyQ' && selected && selected.isHero && !gameOver) {
    if (selected.type === 'mage' || selected.type === 'knight') aiming = aiming === selected ? null : (selected.skillCd > 0 ? null : selected);
    else castSkill(selected);
  }
});
