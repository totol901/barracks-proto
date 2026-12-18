'use strict';
// Drops, item bench, equip and unequip, banner, reroll, notices.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- items ----------------
// x, y = tile it lies on (for pickup); fx, fy = exact position while it drifts; age = seconds untouched
function addDrop(x, y, item) {
  if (stage < UNLOCK_ALL) return; // v0.19: no items before they unlock
  drops.push({ x, y, fx: x, fy: y, age: 0, item: item || COMP_KEYS[Math.floor(Math.random() * COMP_KEYS.length)] });
}

// Stranded drops: after DROP_DRIFT_DELAY s they drift toward the nearest friendly vat and are picked up there.
function updateDrops(dt) {
  for (const d of drops) {
    d.age += dt;
    if (d.age < DROP_DRIFT_DELAY) continue;
    let best = null, bd = Infinity;
    for (const b of barracks) if (b.alive && b.side === PLAYER) { const k = Math.hypot(b.x - d.fx, b.y - d.fy); if (k < bd) { bd = k; best = b; } }
    if (!best) continue;
    const step = DROP_DRIFT_SPEED * dt;
    if (bd <= step) { d.fx = best.x; d.fy = best.y; d.home = true; }
    else { d.fx += (best.x - d.fx) / bd * step; d.fy += (best.y - d.fy) / bd * step; d.home = false; }
    d.x = Math.round(d.fx); d.y = Math.round(d.fy);
  }
  drops = drops.filter(d => {
    if (!d.home || bench.length >= BENCH_SIZE) return true; // a full bench leaves it waiting at the vat
    bench.push(d.item);
    effects.push({ text: '+' + itemDef(d.item).name, x: d.x, y: d.y, t: 1.0, max: 1.0, color: itemDef(d.item).color || '#ffd24a' });
    effects.push({ burst: true, x: d.x, y: d.y, t: 0.5, max: 0.5, color: itemDef(d.item).color || '#ffd24a' });
    return false;
  });
}

// short notice in the HUD (and over a unit, if given)
function notify(text, u) {
  msgText = text; msgT = 2.0;
  if (u) effects.push({ text, x: u.x, y: u.y, t: 1.0, max: 1.0, color: '#ff8866' });
}

// Take item i off a player hero back to the bench. Finished items stay finished. Refused with a full bench.
// HP: the hero loses the max HP the item gave (never dropping below 1 from this), so equip/unequip is neutral.
function unequipItem(h, i) {
  if (!h || !h.isHero || h.side !== PLAYER || h.hp <= 0 || gameOver || i < 0 || i >= h.items.length) return null;
  if (bench.length >= BENCH_SIZE) { notify(L('보관함이 가득 찼습니다', 'Stash is full'), h); return null; }
  const max0 = heroMaxHp(h);
  const [k] = h.items.splice(i, 1);
  bench.push(k);
  const max1 = heroMaxHp(h);
  h.hp = Math.min(max1, Math.max(Math.min(h.hp, 1), h.hp - (max0 - max1)));
  effects.push({ text: '-' + itemDef(k).name, x: h.x, y: h.y, t: 0.9, max: 0.9, color: '#aab' });
  return k;
}

// Give an item to a hero. A component combines with the first plain component the hero holds;
// otherwise it takes a free slot. Returns the resulting item key, or null if the hero has no room.
function giveItem(h, key) {
  if (!h || !h.isHero || h.hp <= 0 || h.side !== PLAYER) return null;
  const hp0 = heroMaxHp(h);
  let result = null;
  const ci = isComponent(key) ? h.items.findIndex(isComponent) : -1;
  if (ci >= 0) { result = RECIPE[h.items[ci] + '+' + key]; h.items[ci] = result; }
  else if (h.items.length < HERO_ITEM_SLOTS) { result = key; h.items.push(key); }
  else return null;
  h.hp = Math.min(heroMaxHp(h), h.hp + Math.max(0, heroMaxHp(h) - hp0));
  const fin = !isComponent(result);
  effects.push({ text: itemDef(result).name + (fin && isComponent(key) ? '!' : ''), x: h.x, y: h.y, t: fin ? 1.6 : 1.0, max: fin ? 1.6 : 1.0,
                 color: fin ? '#ffd24a' : COMPONENTS[result].color });
  if (fin) effects.push({ burst: true, x: h.x, y: h.y, t: 0.7, max: 0.7, color: '#ffd24a', colors: FINISHED[result].parts.map(p => COMPONENTS[p].color), n: 14 });
  return result;
}

function equipFromBench(h, i) {
  if (i < 0 || i >= bench.length || gameOver) return null;
  const r = giveItem(h, bench[i]);
  if (r) bench.splice(i, 1);
  return r;
}

// any living player unit standing on a drop picks it up while the bench has room
function pickupDrops() {
  if (!drops.length) return;
  drops = drops.filter(d => {
    if (bench.length >= BENCH_SIZE) return true;
    if (!units.some(u => u.side === PLAYER && u.hp > 0 && u.x === d.x && u.y === d.y)) return true;
    bench.push(d.item);
    effects.push({ text: '+' + itemDef(d.item).name, x: d.x, y: d.y, t: 1.0, max: 1.0, color: itemDef(d.item).color || '#ffd24a' });
    return false;
  });
}

// returned items (from merged or dead heroes): bench first, then the ground
function returnItems(list, x, y) {
  for (const k of list) { if (bench.length < BENCH_SIZE) bench.push(k); else addDrop(x, y, k); }
}

function bannerBonus(b) {
  let n = 0;
  for (const h of units) if (h.isHero && h.hp > 0 && h.side === b.side && itemCount(h, 'banner')) {
    let best = null, bd = Infinity;
    for (const o of barracks) if (o.alive && o.side === h.side) { const d = Math.hypot(o.x - h.x, o.y - h.y); if (d < bd) { bd = d; best = o; } }
    if (best === b) n += itemCount(h, 'banner') * BANNER_POWER;
  }
  return n;
}

function reroll() {
  if (gameOver || gold < REROLL_COST) return false;
  gold -= REROLL_COST; rollShop(); return true;
}
