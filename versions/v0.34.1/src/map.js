'use strict';
// Territory, fields, houses and house lots, workers, enemy shop buy, path fields and ranges.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- territory (land grab) ----------------
function forGround(b, r, fn) { for (let y = b.y - r; y <= b.y + r; y++) for (let x = b.x - r; x <= b.x + r; x++) if (inBounds(x, y)) fn(x, y); }
const ownerAt = (x, y) => owner[y * COLS + x];
let terrP = [0, 0], fieldP = [0, 0]; // v0.32 co-op: my side's tiles and fields per player zone
function countTerritory() {
  terr = [0, 0]; fieldN = [0, 0]; terrP = [0, 0]; fieldP = [0, 0];
  for (let i = 0; i < owner.length; i++) if (owner[i] >= 0) { terr[owner[i]]++; if (tileKind[i] === FIELD) fieldN[owner[i]]++;
    if (zoneP && owner[i] === PLAYER) { terrP[zoneP[i]]++; if (tileKind[i] === FIELD) fieldP[zoneP[i]]++; } }
}
const territoryShare = s => terr[s] / (COLS * ROWS);
// gold every GOLD_INTERVAL, by source: base, plain land (all owned tiles), fields, houses (village houses give more)
function incomeParts(s) {
  let house = 0;
  const cp = coop && s === PLAYER; // v0.32 co-op: the current player's zone only (curP)
  for (const h of houses) if (h.side === s && h.hp > 0 && (!cp || pidOf(h) === curP)) house += houseGold(h); // v0.28: breweries count here, under the estate cap
  const tn = cp ? terrP[curP] : terr[s], fn = cp ? fieldP[curP] : fieldN[s];
  const p = { base: baseGold, land: Math.floor(tn / TERRITORY_TILES_PER_GOLD), field: Math.floor(fn / FIELDS_PER_GOLD * (ruleIs('drought') ? DROUGHT_MULT : 1)), house };
  if (v17 && ESTATE_CAP_SIDES.includes(s)) { // v0.24: estate cap (houses first, then fields, then land)
    let room = ESTATE_GOLD_CAP;
    for (const k of ['house', 'field', 'land']) { p[k] = Math.min(p[k], room); room -= p[k]; }
  }
  return p;
}
const ESTATE_CAP_SIDES = [PLAYER, ENEMY];
const incomeOf = s => { const p = incomeParts(s); return p.base + p.land + p.field + p.house; };
// v0.24 upkeep: supply on the field, its step (0 none, 1 low, 2 high) and the share of earned gold a side keeps
function countSupply() {
  supplyN = [0, 0];
  for (const u of units) if (u.hp > 0 && !u.isBarracks && !u.isHouse) supplyN[u.side] += u.isHero ? UPKEEP_HERO(u.star) : 1;
}
const upkeepOn = () => v17 && !tut;
const upkeepStep = s => { let k = 0; const n = coop && s === PLAYER ? supplyN[s] / 2 : supplyN[s]; if (upkeepOn()) for (let i = 1; i < upSteps(s).length; i++) if (n >= upSteps(s)[i].at) k = i; return k; }; // v0.32: two players share the side
const upkeepMul = s => upSteps(s)[upkeepStep(s)].mul;
const UPKEEP_NAME = L(['없음', '낮음', '높음'], ['None', 'Low', 'High']);
const upkeepCut = k => Math.round((1 - upSteps(PLAYER)[k].mul) * 100);
// a short notice when the player's upkeep steps up (again only after supply fell well below that step)
function upkeepNotice() {
  const k = upkeepStep(PLAYER);
  if (k > upkeepShown) {
    upkeepShown = k;
    if (!autotest) notify(L('유지비 ' + UPKEEP_NAME[k] + ': 이제 모든 골드 수입 -' + upkeepCut(k) + '% (필드 유닛 ' + supplyN[PLAYER] + ')',
                            UPKEEP_NAME[k] + ' upkeep: all gold income -' + upkeepCut(k) + '% now (' + supplyN[PLAYER] + ' units on the field)'));
  } else if (k < upkeepShown && supplyN[PLAYER] < upSteps(PLAYER)[upkeepShown].at - (musou ? 2 : 5)) upkeepShown = k;
}
// every gold a side earns goes through here: cut by upkeep, the fractions carried to the next payout; returns whole gold paid
function earn(s, n, pid = curP) {
  if (s === PLAYER) { const P_ = PS[coop ? pid | 0 : curP], v = n * upkeepMul(s) + P_.carry, k = Math.floor(v + 1e-9); P_.carry = v - k; P_.gold += k; return k; } // v0.32: into that player's purse
  const v = n * upkeepMul(s) + goldCarry[s], k = Math.floor(v + 1e-9);
  goldCarry[s] = v - k;
  egold += k;
  return k;
}
function groundShare(b) { let n = 0, m = 0; forGround(b, VAT_GROUND_RADIUS, (x, y) => { n++; if (ownerAt(x, y) === b.side) m++; }); return m / n; }
// A standing house keeps its tile. Taking a field tramples it back to plain land; half-done work on the tile is lost.
function captureTile(x, y, side) {
  const i = y * COLS + x;
  if (owner[i] === side) return false;
  if (houses.some(h => h.hp > 0 && h.x === x && h.y === y && h.side !== side)) return false;
  if (tileKind[i] === FIELD) {
    tileKind[i] = PLAIN;
    effects.push({ burst: true, x, y, t: 0.5, max: 0.5, color: '#8a6a3a', colors: ['#8a6a3a', '#6fae3f', '#5a4020'], n: 8 });
    effects.push({ text: L('짓밟힘', 'Trampled'), x, y, t: 0.8, max: 0.8, color: '#d9b77a', small: true });
  }
  tillP[i] = 0; buildP[i] = 0;
  owner[i] = side; capAt[i] = time;
  return true;
}
// v0.15 (Lord Monarch style): land is yours only where you develop it: vat ground, house tiles and field tiles.
// Walking claims nothing; an enemy unit stepping on a field tramples it back to neutral plain.
function trampleField(x, y) {
  const i = y * COLS + x;
  tileKind[i] = PLAIN; owner[i] = -1; capAt[i] = time; tillP[i] = 0; buildP[i] = 0;
  effects.push({ burst: true, x, y, t: 0.5, max: 0.5, color: '#8a6a3a', colors: ['#8a6a3a', '#6fae3f', '#5a4020'], n: 8 });
  effects.push({ text: L('짓밟힘', 'Trampled'), x, y, t: 0.8, max: 0.8, color: '#d9b77a', small: true });
}
function updateTerritory(dt) {
  for (const u of units) if (u.hp > 0) { const i = u.y * COLS + u.x; if (tileKind[i] === FIELD && owner[i] >= 0 && owner[i] !== u.side) trampleField(u.x, u.y); }
  // vats: enemy units on the ground with none of the vat's own side fill a capture bar; full = the vat changes sides
  for (const b of barracks) {
    if (!b.alive) { b.capT = 0; b.blocked = false; continue; }
    let mine = 0, theirs = 0;
    for (const u of units) if (u.hp > 0 && cheb(u.x, u.y, b.x, b.y) <= VAT_GROUND_RADIUS) { if (u.side === b.side) mine++; else theirs++; }
    if (theirs && !mine && !vatShielded(b) && (!v17 || tut || b.hp <= b.maxHp * VAT_CAPTURE_BELOW)) { b.capT += dt; // v0.29: only a worn-down cauldron can be taken
      b.capBy = 1 - b.side; } else b.capT = Math.max(0, b.capT - dt);
    if (b.capT >= vatCaptureTime(b)) flipVat(b, 1 - b.side);
    b.blocked = groundShare(b) <= VAT_GROUND_NEEDED;
  }
  countTerritory();
}
// A vat that lost its ground spends each spawn on oozing back one ground tile (centre first) that no enemy stands on.
function oozeBack(b) {
  const cand = [];
  forGround(b, VAT_GROUND_RADIUS, (x, y) => { if (ownerAt(x, y) !== b.side && !units.some(u => u.hp > 0 && u.side !== b.side && u.x === x && u.y === y)) cand.push([x, y]); });
  cand.sort((p, q) => cheb(p[0], p[1], b.x, b.y) - cheb(q[0], q[1], b.x, b.y));
  if (!cand.length) return false;
  captureTile(cand[0][0], cand[0][1], b.side);
  effects.push({ ring: true, x: cand[0][0], y: cand[0][1], side: b.side, t: 0.4 });
  countTerritory();
  return true;
}
const vatCaptureTime = b => musou ? MUSOU_CAPTURE_TIME : VAT_CAPTURE_TIME * (v17 && b.side === ENEMY && !tut ? enemyVatMult(runTier) : 1); // v0.29
function flipVat(b, side) {
  const mine = side === PLAYER, frac = Math.max(0, b.hp) / b.maxHp;
  b.side = side; b.capT = 0; b.capBy = -1; if (coop && mine) b.pid = zoneAt(b.x, b.y);
  b.maxHp = mine ? playerVatHp() : enemyVatHp(); b.hp = Math.max(1, frac * b.maxHp);
  b.interval = mine ? playerSpawnInterval() : tierSpawn(runTier); b.spawnT = b.interval;
  b.power = mine ? playerSpawnPower() : SPAWN_POWER + tierEnemyPower(runTier);
  b.flag = mine ? { x: b.x + (b.x < COLS / 2 ? 1 : -1), y: b.y } : null; // a captured vat rallies one tile toward the middle
  forGround(b, VAT_GROUND_RADIUS, (x, y) => captureTile(x, y, side));
  for (const u of units) if (u.home === b.id && u.mode === 'rally') u.mode = 'march';
  if (musou) musouFlip(b, mine); // v0.30
  effects.push({ burst: true, x: b.x, y: b.y, t: 0.7, max: 0.7, color: SIDE_COLOR[side], n: 14 });
  effects.push({ text: mine ? L('솥 점령!', 'Cauldron taken!') : L('솥 빼앗김', 'Cauldron lost'), x: b.x, y: b.y, t: 1.6, max: 1.6, color: mine ? '#9cf' : '#f99' });
  shake(0.3, mine ? 4 : 3);
  if (!mine && !autotest) notify(L('내 솥을 빼앗겼습니다!', 'They took your cauldron!'));
}

// ---------------- farming and building (개척) ----------------
// A slime that wants to work tills its own plain tile into a field, or (big enough, next to a field) builds a house there.
// Work is paid with the worker's HP, and its power follows its HP down, so a working blob visibly shrinks. A worker whose
// HP runs out dies of overwork; the work done stays on the tile for the next one.
const houseAt = (x, y) => houses.find(h => h.hp > 0 && h.x === x && h.y === y);
function inVillage(h) {
  let n = 0;
  for (const o of houses) if (o !== h && o.hp > 0 && o.side === h.side && cheb(o.x, o.y, h.x, h.y) <= VILLAGE_RADIUS) n++;
  return n >= VILLAGE_MIN;
}
const canTill = (side, x, y, lotOk) => { const i = y * COLS + x; return owner[i] === side && tileKind[i] === PLAIN && !barracksAt(x, y) && !houseAt(x, y) && (lotOk || !houseLot(side, x, y)); };
// house lot: own land on the side's lattice (same x and y parity as its first vat) that keeps HOUSE_SPACING from vats and houses
const houseCount = side => houses.filter(h => h.side === side && h.hp > 0).length;
const onLattice = (side, x, y) => { const v = barracks.find(b => b.startSide === side) || barracks.find(b => b.side === side); return !v || (((x - (v.hx ?? v.x)) & 1) === 0 && ((y - (v.hy ?? v.y)) & 1) === 0); };
// v0.15.3: a lot is any own or neutral land (no reach limit), so builders can found houses anywhere, even mid-fight
const nearOwn = (side, x, y, r) => { for (let yy = Math.max(0, y - r); yy <= Math.min(ROWS - 1, y + r); yy++) for (let xx = Math.max(0, x - r); xx <= Math.min(COLS - 1, x + r); xx++) if (owner[yy * COLS + xx] === side) return true; return false; };
function houseLot(side, x, y) {
  const i = y * COLS + x;
  if (owner[i] !== side && owner[i] !== -1) return false;
  if (!onLattice(side, x, y) || barracksAt(x, y) || houseAt(x, y)) return false;
  return !barracks.some(b => cheb(b.x, b.y, x, y) < HOUSE_SPACING) && !houses.some(h => h.hp > 0 && cheb(h.x, h.y, x, y) < HOUSE_SPACING);
}
// v0.14: fields come from houses, so the side's first house is due at once (any worker builds it, paying HP); after that
// big slimes build and small workers clump into one first
const houseDue = side => houseCount(side) === 0;
// a house goes on any own lot (plain land or a field)
const canBuild = (side, x, y) => houseLot(side, x, y); // v0.15.2: no house cap, only free lots and the builder rhythm limit houses
const HOUSE_HP_RATE = HOUSE_POWER_COST * HP_PER_POWER / HOUSE_BUILD_TIME; // HP per second while building
// what slime u would do on (x, y): 'house', 'till' or null. A big slime builds when it can pay the rest; any worker carries on
// a house already started, and when a house is due even a small one builds, paying HP until it drops (the work stays on the lot).
function workKind(u, x, y) {
  const i = y * COLS + x;
  // v0.14: workers no longer till; fields sprout around standing houses (sproutField)
  return canBuild(u.side, x, y) && ((u.power >= HOUSE_MIN_POWER && u.hp > (HOUSE_BUILD_TIME - buildP[i]) * HOUSE_HP_RATE + 0.01) || buildP[i] > 0 || houseDue(u.side)) ? 'house' : null;
}
// Same rule for both sides: the slime is one of its side's workers (WORK_SHARE of them, spread evenly by id) and no
// enemy is right next to it. Heroes never work. Enemy slimes on hold (self-test dummies) do not work either.
const isWorkerId = (id, share) => (id * 0.6180339887) % 1 < share;
function wantsWork(u) {
  if (u.isHero || u.hp <= 0 || (u.side === ENEMY && u.mode === 'hold')) return false;
  if (!isWorkerId(u.id, WORK_SHARE[u.side === PLAYER ? stance : ENEMY_STANCE])) return false;
  return !units.some(e => e.side !== u.side && e.hp > 0 && cheb(e.x, e.y, u.x, u.y) <= WORK_SAFE_RADIUS);
}
// nearest tile within WORK_SEEK_RADIUS this slime could work on (big slimes prefer a house spot)
// a slime on its own vat, a house or its rally flag is idle: it looks for work further out
function idleSpot(u) {
  if (barracks.some(b => b.alive && b.side === u.side && b.x === u.x && b.y === u.y) || houseAt(u.x, u.y)) return true;
  const b = barracks[u.home];
  return !!(b && b.side === u.side && b.flag && b.flag.x === u.x && b.flag.y === u.y);
}
// own houses exactly HOUSE_SPACING away: a house spot next to them packs the village (one tile between houses)
const packCount = (side, x, y) => houses.filter(h => h.hp > 0 && h.side === side && cheb(h.x, h.y, x, y) === HOUSE_SPACING).length;
function findWork(u) {
  let best = null, bd = Infinity;
  const due = houseDue(u.side), R = idleSpot(u) ? WORK_IDLE_SEEK_RADIUS : WORK_SEEK_RADIUS;
  for (let y = Math.max(0, u.y - R); y <= Math.min(ROWS - 1, u.y + R); y++)
    for (let x = Math.max(0, u.x - R); x <= Math.min(COLS - 1, u.x + R); x++) {
      const k = workKind(u, x, y);
      if (!k) continue;
      const d = cheb(x, y, u.x, u.y) + Math.hypot(x - u.x, y - u.y) * 0.01 - (k === 'house' ? (due ? HOUSE_DUE_BONUS : 2) + 1.5 * packCount(u.side, x, y) : 0);
      if (d < bd) { bd = d; best = { x, y }; }
    }
  return best;
}
// Returns true when the slime spent this tick working or walking to work. Held slimes only work on their order tile.
function doWork(u, dt) {
  // too small for a house but a house spot is near: clump into a fellow worker first (they merge, then the blob builds)
  if (u.mode !== 'hold' && u.work !== 'house') {
    const p = clumpPartner(u);
    if (p) {
      u.work = null; u.clumping = true;
      if (p.x !== u.x || p.y !== u.y) stepToward(u, p.x, p.y);
      return true;
    }
  }
  u.clumping = false;
  const atPost = u.mode !== 'hold' || (u.order && u.x === u.order.x && u.y === u.order.y);
  const k = atPost ? workKind(u, u.x, u.y) : null;
  if (k) { workTile(u, k, dt); return true; }
  u.work = null;
  if (u.mode === 'hold') return false;
  const t = findWork(u); // v0.15: walking claims nothing, so there is no land to expand onto by foot
  if (!t) return false;
  stepToward(u, t.x, t.y);
  return !!u.moving;
}
// The partner is the nearest fellow worker with a lower id (so two never walk toward each other) within CLUMP_RADIUS.
const HOUSE_HP_NEED = () => HOUSE_MIN_POWER * HP_PER_POWER;
function clumpPartner(u) {
  if (u.hp >= HOUSE_HP_NEED() || houseDue(u.side)) return null; // a due house is built by anyone
  let spot = false;
  for (let y = Math.max(0, u.y - CLUMP_RADIUS); y <= Math.min(ROWS - 1, u.y + CLUMP_RADIUS) && !spot; y++)
    for (let x = Math.max(0, u.x - CLUMP_RADIUS); x <= Math.min(COLS - 1, u.x + CLUMP_RADIUS) && !spot; x++) if (canBuild(u.side, x, y)) spot = true;
  if (!spot) return null;
  let best = null, bd = Infinity, follower = false;
  for (const p of units) {
    if (p === u || p.isHero || p.hp <= 0 || p.side !== u.side) continue;
    const d = cheb(p.x, p.y, u.x, u.y);
    if (d > CLUMP_RADIUS || !wantsWork(p)) continue;
    if (p.id > u.id) { if (p.hp < HOUSE_HP_NEED()) follower = true; continue; }
    if (!p.moving && d < bd) { bd = d; best = p; }
  }
  // no one to walk to, but a small worker is coming to us: stay put as the anchor of the clump
  return best || (follower ? u : null);
}
// nothing to work on: the nearest unowned tile touching own land (standing on it claims it, then it can be tilled)
function findExpand(u) {
  let best = null, bd = Infinity;
  const R = WORK_EXPAND_RADIUS;
  for (let y = Math.max(0, u.y - R); y <= Math.min(ROWS - 1, u.y + R); y++)
    for (let x = Math.max(0, u.x - R); x <= Math.min(COLS - 1, u.x + R); x++) {
      if (owner[y * COLS + x] !== -1 || barracksAt(x, y)) continue;
      if (!DIRS.some(([dx, dy]) => inBounds(x + dx, y + dy) && owner[(y + dy) * COLS + x + dx] === u.side)) continue;
      const d = cheb(x, y, u.x, u.y) + Math.hypot(x - u.x, y - u.y) * 0.01;
      if (d < bd) { bd = d; best = { x, y }; }
    }
  return best;
}
// instant work (INSTANT_WORK): the worker pays what is left of the cost at once, or all its HP if that is less (the progress stays on the tile)
function instantStep(u, done, total, rate) { return INSTANT_WORK ? Math.min(total - done, Math.max(0, u.hp) / rate) : null; }
function workTile(u, k, dt) {
  const i = u.y * COLS + u.x, x = u.x, y = u.y;
  u.work = k;
  if (k === 'till') {
    const st = instantStep(u, tillP[i], TILL_TIME, TILL_HP_PER_SEC); if (st !== null) dt = st;
    tillP[i] += dt; payWork(u, TILL_HP_PER_SEC * dt);
    if (tillP[i] >= TILL_TIME - 1e-6) {
      tillP[i] = 0; buildP[i] = 0; tileKind[i] = FIELD; fieldAt[i] = time; countTerritory();
      effects.push({ burst: true, x, y, t: 0.55, max: 0.55, color: '#c9a25e', colors: ['#8a6a3a', '#7fd04a', '#c9a25e'], n: 10 });
      effects.push({ text: L('밭!', 'Field!'), x, y, t: 0.9, max: 0.9, color: '#b8e07a', small: true });
    }
  } else {
    if (v17 && u.side === PLAYER && playerRich(pidOf(u)) && canBuild(u.side, x, y)) { // v0.28.1: spare gold buys the house, the builder keeps its HP
      PS[coop ? pidOf(u) : curP].gold -= HOUSE_GOLD_PRICE; buildP[i] = 0; tillP[i] = 0; makeHouse(u.side, x, y);
      effects.push({ text: '-' + HOUSE_GOLD_PRICE + '💰', x, y: y + 0.4, t: 1.0, max: 1.0, color: '#ffd24a', small: true, rise: 0.3 });
      return;
    }
    const st = instantStep(u, buildP[i], HOUSE_BUILD_TIME, HOUSE_HP_RATE); if (st !== null) dt = st;
    buildP[i] += dt; payWork(u, HOUSE_HP_RATE * dt);
    if (buildP[i] >= HOUSE_BUILD_TIME - 1e-6) {
      buildP[i] = 0; tillP[i] = 0;
      // still allowed (another house may have gone up next to it meanwhile)? otherwise the lot stays as it is
      if (canBuild(u.side, x, y)) makeHouse(u.side, x, y);
    }
  }
}
function payWork(u, c) {
  u.hp -= c; u.workPaid = (u.workPaid || 0) + c;
  if (u.hp <= 1e-6) {
    u.hp = 0; u.overworked = true;
    effects.push({ text: L('과로로 쓰러짐', 'Worked to death'), x: u.x, y: u.y, t: 1.1, max: 1.1, color: '#ff9a8a', small: true });
    effects.push({ burst: true, x: u.x, y: u.y, t: 0.5, max: 0.5, color: SIDE_COLOR[u.side], n: 6 });
    return;
  }
  if (u.workPaid >= 1) { effects.push({ text: '-' + Math.round(u.workPaid) + ' HP', x: u.x, y: u.y, t: 0.7, max: 0.7, color: '#ff9a8a', small: true, rise: 0.4 }); u.workPaid = 0; }
}
function makeHouse(side, x, y) {
  const i = y * COLS + x;
  tileKind[i] = PLAIN; tillP[i] = 0; buildP[i] = 0; owner[i] = side; capAt[i] = time;
  const h = { id: nextHouseId++, isHouse: true, side, x, y, pid: side === PLAYER ? zoneAt(x, y) : 0, hp: HOUSE_HP * HOUSE_START_HP_FRAC, maxHp: HOUSE_HP, spawnT: HOUSE_SPAWN_INTERVAL, sproutT: FIELD_SPROUT_SECS * (ruleIs('harvest') ? HARVEST_MULT : 1), builtAt: time, growT: HOUSE_GROW_TIME };
  if (v17) h.sym = SYM_KEYS[Math.floor(Math.random() * SYM_KEYS.length)]; // v0.17: what this village adds to the 솥
  houses.push(h);
  if (v17) rollHouseMut(h); // v0.28: mutant houses
  effects.push({ burst: true, x, y, t: 0.8, max: 0.8, color: '#ffd24a', colors: ['#ffd24a', SIDE_COLOR[side], '#e8d6a8'], n: 16 });
  effects.push({ text: inVillage(h) ? L('마을!', 'Village!') : L('집!', 'House!'), x, y, t: 1.3, max: 1.3, color: '#ffe8a0' });
  if (side === PLAYER) shake(0.15, 2);
  countTerritory();
  return h;
}
// houses make a weak slime now and then; destroyed houses leave plain land behind
// The enemy shop: a random hero (60% a character it already has two 1-stars of, so it can merge), placed at the vat
// under the most pressure (player HP near it), else the one nearest the player. Its heroes are auto like the player's.
function enemyBuyHero() {
  const vats = barracks.filter(b => b.alive && b.side === ENEMY);
  if (!vats.length) return null;
  const press = b => units.reduce((n, u) => n + (u.side === PLAYER && u.hp > 0 && cheb(u.x, u.y, b.x, b.y) <= AUTO_GUARD_RADIUS ? (u.isHero ? 30 : u.hp) : 0), 0);
  const nearP = b => Math.min(99, ...barracks.filter(o => o.alive && o.side === PLAYER).map(o => Math.hypot(o.x - b.x, o.y - b.y)));
  const b = vats.reduce((a, v) => ((press(v) - press(a)) || (nearP(a) - nearP(v))) > 0 ? v : a);
  const counts = {};
  for (const h of [...units, ...heroBench[ENEMY]]) if (h.isHero && h.side === ENEMY && h.hp > 0 && h.star === 1) counts[h.char] = (counts[h.char] || 0) + 1;
  const left = CHAR_KEYS;
  const pairs = Object.keys(counts).filter(c => counts[c] === 2);
  const c = pairs.length && Math.random() < 0.6 ? pairs[Math.floor(Math.random() * pairs.length)] : left[Math.floor(Math.random() * left.length)];
  const su = enemyStarUp(), r = Math.random(), h = placeHero(ENEMY, c, r < su[1] ? 3 : r < su[0] + su[1] ? 2 : 1, b); // same field cap and bench as the player; v0.28.2: stars grow with battle time
  if (!h) return null;
  egold -= HERO_COST; eBought++;
  setHeroAuto(h);
  resolveMerges();
  return h;
}
// a slime costs slimeCost gold from its side's purse (the enemy pays from egold)
function paySlime(side, pid = curP) {
  if (side === PLAYER) { const P_ = PS[coop ? pid | 0 : curP]; if (P_.gold < slimeCost) return false; P_.gold -= slimeCost; } // v0.32: the owner's purse
  else { const c = slimeCost * (v17 ? ENEMY_HORDE_SPAWN : 1); if (egold < c) return false; egold -= c; } // v0.17: the horde's slimes are half price
  return true;
}
// v0.14: a standing house sprouts a field on one free own plain tile among its 8 neighbours every FIELD_SPROUT_SECS
// (never on a vat, a house or a house lot); with no free tile it tries again next tick
function sproutField(h) {
  const cand = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = h.x + dx, y = h.y + dy;
    if (!(dx || dy) || !inBounds(x, y)) continue;
    const o = owner[y * COLS + x]; // v0.15: fields may claim neutral plain too
    if ((o === h.side || o === -1) && tileKind[y * COLS + x] === PLAIN && !barracksAt(x, y) && !houseAt(x, y) && !onLattice(h.side, x, y)) cand.push([x, y]);
  }
  if (!cand.length) return false;
  const [x, y] = cand[Math.floor(Math.random() * cand.length)], i = y * COLS + x;
  tileKind[i] = FIELD; fieldAt[i] = time; tillP[i] = 0; buildP[i] = 0; owner[i] = h.side; capAt[i] = time; countTerritory();
  effects.push({ burst: true, x, y, t: 0.45, max: 0.45, color: '#7fd04a', colors: ['#8a6a3a', '#7fd04a', '#c9a25e'], n: 8 });
  effects.push({ text: L('밭!', 'Field!'), x, y, t: 0.7, max: 0.7, color: '#b8e07a', small: true, rise: 0.3 });
  return true;
}
function updateHouses(dt) {
  for (const h of houses) if (h.hp > 0) {
    h.sproutT -= dt;
    if (h.sproutT <= 0) h.sproutT = sproutField(h) ? h.sproutT + FIELD_SPROUT_SECS * (ruleIs('harvest') ? HARVEST_MULT : 1) : 0;
    // a fresh house grows from HOUSE_START_HP_FRAC to full HP over HOUSE_GROW_TIME (the HP bar fills up)
    if (h.growT > 0) { const k = Math.min(dt, h.growT); h.growT -= k; h.hp = Math.min(h.maxHp, h.hp + HOUSE_HP * (1 - HOUSE_START_HP_FRAC) / HOUSE_GROW_TIME * k); }
    if (musou && h.side === PLAYER) continue; // v0.30 무쌍: my houses make no slimes
    h.spawnT -= dt;
    if (h.spawnT > 0) continue;
    if (tileTaken({ side: h.side }, h.x, h.y)) { h.spawnT = 0; continue; } // one unit per tile
    if (!paySlime(h.side, pidOf(h))) { h.spawnT = 0; h.broke = true; continue; }
    h.broke = false; spawnedN[h.side]++;
    h.spawnT += HOUSE_SPAWN_INTERVAL * (v17 ? UPKEEP_SLOW[upkeepStep(h.side)] : 1); // v0.28.1
    { const hu = makeSlime({ id: nextId++, side: h.side, hp: HOUSE_SPAWN_POWER * HP_PER_POWER, x: h.x, y: h.y, moving: null, atkCd: 0,
                 home: -1, house: h.id, mode: 'march', order: null, pid: pidOf(h) }); if (v17) quickMutate(hu); units.push(hu); } // v0.23: house slimes mutate too
    markBuilder(h, units[units.length - 1]);
    effects.push({ ring: true, x: h.x, y: h.y, side: h.side, t: 0.4 });
  }
}
// v0.14.2 builders: every BUILDER_EVERY s a vat or house makes its next slime a builder. A builder walks to the nearest free
// own lot nearest the enemy vats and builds there (paying HP, it may die doing it); it only gives up with an enemy right next to it.
const playerRich = (pid = curP) => !tut && PS[coop ? pid | 0 : curP].gold >= HOUSE_GOLD_PRICE + HOUSE_GOLD_RESERVE;
function markBuilder(src, u) {
  if (time < (src.nextBuilderAt || 0)) return;
  if (musou && src.side === ENEMY && houses.filter(h => h.hp > 0 && h.side === ENEMY).length >= MUSOU_ENEMY_HOUSES) return; // v0.30 무쌍
  src.nextBuilderAt = time + (v17 && src.side === PLAYER && playerRich(pidOf(src)) ? BUILDER_EVERY_RICH : BUILDER_EVERY) * (v17 ? UPKEEP_SLOW[upkeepStep(src.side)] : 1); u.builder = true;
}
function builderStep(u, dt) {
  // v0.15.3: a builder only gives up when it is actually hit (its HP dropped since its last step), not when an enemy is near
  if (u.bHp !== undefined && u.hp < u.bHp - 1e-6) { u.builder = false; u.bHp = undefined; return false; }
  // any free lot on own or neutral land within BUILDER_REACH of own land (so the village steps outward); the one nearest the map centre wins (walking distance breaks ties a little),
  // and lots in the middle of a fight (enemy units within 2 tiles) count as further away, so builders go around it
  let best = null, bd = Infinity;
  const cx = (COLS - 1) / 2, cy = (ROWS - 1) / 2, foes = units.filter(e => e.side !== u.side && e.hp > 0);
  const safe = v17, home = barracks.filter(b => b.alive && b.side === u.side); // v0.28.1
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      if (!canBuild(u.side, x, y) || !nearOwn(u.side, x, y, BUILDER_REACH) || units.some(o => o !== u && o.hp > 0 && o.x === x && o.y === y)) continue;
      let danger = 0; for (const e of foes) if (cheb(e.x, e.y, x, y) <= 2) danger++;
      const d = (safe && home.length ? PLAYER_LOT_HOME * Math.min(...home.map(b => cheb(b.x, b.y, x, y))) : Math.hypot(x - cx, y - cy)) + BUILDER_WALK_WEIGHT * cheb(x, y, u.x, u.y) + (safe ? PLAYER_LOT_DANGER : BUILDER_DANGER) * danger - (buildP[y * COLS + x] > 0 ? 1 : 0);
      if (d < bd) { bd = d; best = { x, y }; }
    }
  if (!best) { u.builder = false; return false; }
  u.work = 'house';
  if (best.x === u.x && best.y === u.y) { workTile(u, 'house', dt); if (u.hp <= 0 || houseAt(u.x, u.y)) u.builder = false; }
  else stepToward(u, best.x, best.y);
  u.bHp = u.hp;
  return true;
}
function removeDeadHouses() {
  if (!houses.some(h => h.hp <= 0)) return;
  for (const h of houses) if (h.hp <= 0) {
    effects.push({ burst: true, x: h.x, y: h.y, t: 0.7, max: 0.7, color: '#9a8a70', colors: ['#9a8a70', SIDE_COLOR[h.side], '#555'], n: 14 });
    effects.push({ text: h.side === PLAYER ? L('집 무너짐', 'House fell') : L('적 집 부숨', 'House razed'), x: h.x, y: h.y, t: 1.2, max: 1.2, color: h.side === PLAYER ? '#f99' : '#9cf' });
    if (h.side === PLAYER) shake(0.2, 3);
    if (v17 && h.mut) mutHouseFalls(h); // v0.28: 화약고
  }
  for (const h of houses) if (h.hp <= 0 && !barracksAt(h.x, h.y)) { owner[h.y * COLS + h.x] = -1; capAt[h.y * COLS + h.x] = time; } // v0.15: the tile turns neutral
  const freed = musou ? houses.filter(h => h.hp <= 0 && h.side === ENEMY) : []; // v0.30 무쌍: razed red houses come back as mine
  houses = houses.filter(h => h.hp > 0);
  for (const h of freed) musouFree(h.x, h.y);
  countTerritory();
}
// a gold tick floats off one field (rotating) and off every house
function goldTickFx(s, p) {
  if (p.field > 0) {
    const fs = [];
    for (let i = 0; i < owner.length; i++) if (owner[i] === s && tileKind[i] === FIELD && (!zoneP || s !== PLAYER || zoneP[i] === curP)) fs.push(i);
    if (fs.length) { const i = fs[(fxSeq++) % fs.length]; effects.push({ text: '+' + p.field, x: i % COLS, y: (i / COLS) | 0, t: 1.0, max: 1.0, color: '#ffd24a', small: true, rise: 0.2 }); }
  }
  let left = p.house; // v0.24: past the estate cap the extra houses pay nothing, so they float nothing
  for (const h of houses) if (h.side === s && h.hp > 0 && left > 0 && (!coop || s !== PLAYER || pidOf(h) === curP)) {
    const g = Math.min(left, houseGold(h)); left -= g;
    effects.push({ text: '+' + g, x: h.x, y: h.y, t: 1.0, max: 1.0, color: '#ffd24a', small: true, rise: 0.2 });
  }
}

// Time-to-goal field (reverse Dijkstra) so soldiers prefer cheap paths around hills.
function fieldTo(gx, gy) {
  const key = gx + ',' + gy;
  if (fieldCache.has(key)) return fieldCache.get(key);
  const dist = new Float64Array(COLS * ROWS).fill(Infinity);
  const done = new Uint8Array(COLS * ROWS);
  dist[gy * COLS + gx] = 0;
  for (;;) {
    let best = -1;
    for (let i = 0; i < dist.length; i++) if (!done[i] && dist[i] < Infinity && (best < 0 || dist[i] < dist[best])) best = i;
    if (best < 0) break;
    done[best] = 1;
    const bx = best % COLS, by = (best / COLS) | 0;
    for (const [dx, dy] of DIRS) {
      const ax = bx + dx, ay = by + dy;
      if (!inBounds(ax, ay)) continue;
      const nd = dist[best] + stepCost(ax, ay, bx, by);
      if (nd < dist[ay * COLS + ax]) dist[ay * COLS + ax] = nd;
    }
  }
  fieldCache.set(key, dist);
  return dist;
}

const baseRange = u => u.isHero ? HERO_TYPES[u.type].range + cardN(u, 'range') : BASE_RANGE;
// range of unit u if it stood on (fx, fy), against a target on (tx, ty)
const rangeAt = (u, fx, fy, tx, ty) => baseRange(u) + Math.max(0, heights[fy][fx] - heights[ty][tx]) * RANGE_PER_HEIGHT;
function rangeOf(u, tx, ty) { return rangeAt(u, u.x, u.y, tx, ty); }
function unitStepCost(u, ax, ay, bx, by) {
  if (!u.isHero) return stepCost(ax, ay, bx, by) / (u.spdMul || 1);
  return heroMove(u) + Math.max(0, heights[by][bx] - heights[ay][ax]) * UPHILL_DELAY;
}
