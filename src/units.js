'use strict';
// Combat, skills, hero merge, slimes, targets, movement, slime merge and the update() step.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

function dealDamage(src, t, dmg, reflected) {
  if (t.hp <= 0 || (t.isBarracks && vatShielded(t)) || mudSafe(t)) return; // v0.33 swap shield; v0.35 fresh halves of a fen slime
  if (hasPassive(t, 'armor')) dmg *= 1 - passiveVal(t);     // Stone Spear
  if (t.markT > 0) dmg *= 1 + t.markAmt;                     // Void Mage mark
  if (t.isHero && t.side === PLAYER && deckOn()) dmg *= heroTakenMul(t); // v0.31 synergies and card guards
  if (t.isHouse && t.side === PLAYER && src.side === ENEMY && ruleIs('arson')) dmg *= ARSON_MULT; // 화공 영주
  if (v17) { dmg *= fightMul(src, t); if (t.isBarracks) dmg = Math.min(dmg, VAT_HIT_CAP * cardHit) * evCrack(); if (t.boss && t.side === ENEMY) dmg *= 1 + Math.max(0, time - BOSS.tireAt) / BOSS.tireSecs; } // v0.32: a tired boss cracks faster // v0.29: longer fights, home turf, overextension, comeback
  t.hp -= dmg;
  if (v17 && src && src.isHero && cardN(src, 'leech')) heal(src, dmg * 0.1 * cardN(src, 'leech'));
  if (dmg >= DMG_NUMBER_MIN || (v17 && src && src.isHero && dmg >= 0.5)) { // floating damage number (presentation only)
    const [px, py] = t.isBarracks || t.isHouse ? [t.x, t.y] : unitPos(t);
    effects.push({ dmgNum: Math.round(dmg), x: px, y: py, t: 0.65, max: 0.65, side: t.side, j: (fxSeq++ % 5) - 2 });
  }
  if (t.isBarracks || t.isHouse) return;
  if (t.hp > 0) return;
  // a dead slime is worth the power it had at its biggest
  if (src.side === PLAYER && t.side === ENEMY && !t.isHero && t.mud === undefined) { const k = earn(PLAYER, Math.max(1, Math.round(Math.max(0, slimePeakPower(t) - (t.mudHp || 0) / HP_PER_POWER) * killGoldMul(PLAYER))), pidOf(src)); if (src.isHero) src.swingGold = (src.swingGold || 0) + k; if (v17 && k > 0) effects.push({ text: '+' + k + '💰', x: t.x, y: t.y, t: 0.8, max: 0.8, color: '#ffd24a', small: true, rise: 0.2 }); }
  // with the enemy shop on, the enemy earns kill gold by the same rule (it goes to its hero budget at its tier's share)
  if (enemyShop && src.side === ENEMY && t.side === PLAYER && !t.isHero && !t.isBarracks && !t.isHouse) { const k = earn(ENEMY, Math.max(1, Math.round(slimePeakPower(t) * killGoldMul(ENEMY)))); eBudget += k * tierShopShare(runTier); }
  if (v17) { if (!t.isHero) onSlimeDeath(src, t); else if (src && src.isHero && src.hp > 0) heroKill(src, t); }
}

// v0.29: damage share of one hit. Wave hordes still pop to a hero hit (sweeps stay big).
function fightMul(src, t) {
  if (src && src.isHero && (t.horde || t.rebel)) return 1; // v0.33: heroes hit a rebel at full strength
  let m = TTK_SCALE; if (t.rebel) m *= EVENT.hesitate; // v0.33: slimes hold back against a rebel
  if (t.isBarracks) m *= VAT_DMG_TAKEN;
  if (!t.isBarracks && !t.isHouse && !exLate()) { // v0.34: an expedition battle's last stretch has no shelter
    if (barracks.some(b => b.alive && b.side === t.side && cheb(b.x, b.y, t.x, t.y) <= HOME_TURF_RADIUS) || houses.some(h => h.hp > 0 && h.side === t.side && cheb(h.x, h.y, t.x, t.y) <= HOME_TURF_RADIUS)) m *= HOME_TURF_TAKEN;
    if (t.side === comebackSide) m *= COMEBACK_TAKEN;
  }
  if (src && !src.isBarracks && !src.isHouse && src.x >= 0 && !nearOwn(src.side, src.x, src.y, OVEREXTEND_RADIUS)) m *= OVEREXTEND_DEALT;
  return m;
}
// the army bar share of the player (units on the field) and who is behind
function updateComeback() {
  let a = 0, e = 0; for (const u of units) if (u.hp > 0) { if (u.side === PLAYER) a++; else e++; }
  const f = a / Math.max(1, a + e);
  comebackSide = !v17 || tut || exLate() || musou || a + e < 12 ? -1 : f < COMEBACK_AT ? PLAYER : 1 - f < COMEBACK_AT ? ENEMY : -1;
}
const killGoldMul = s => v17 && comebackSide === 1 - s ? LEAD_KILL_GOLD : 1;
// heroes whose leader aura covers this soldier
const auraHeroes = u => units.filter(h => h.isHero && h.hp > 0 && h.side === u.side && cheb(h.x, h.y, u.x, u.y) <= auraRange(h));
function auraBoosted(u) { return auraHeroes(u).length > 0; }

const maxHpOf = t => t.isBarracks || t.isHouse ? t.maxHp : t.isHero ? heroMaxHp(t) : Math.max(t.peak || 0, t.hp);
// slime damage multiplier from friendly hero auras (leader aura + War Knight rally)
const auraMult = hs => hs.length ? 1 + HERO_AURA_BONUS + Math.max(0, ...hs.filter(h => hasPassive(h, 'rally')).map(passiveVal)) : 1;
function heal(u, amt) { if (u.hp > 0) u.hp = Math.min(maxHpOf(u), u.hp + amt); }

// a hero's passive on one landed hit (dmg = damage of that hit before the target's armor)
function onHitPassive(u, t, dmg) {
  const c = CHARS[u.char], v = passiveVal(u), unit = !t.isBarracks && !t.isHouse;
  if (c.kind === 'burn' && unit) { t.burnDps = Math.max(t.burnT > 0 ? t.burnDps : 0, v * dmg); t.burnT = BURN_TIME; t.burnBy = u; }
  else if (c.kind === 'slow' && unit) { t.slowAmt = Math.max(t.slowT > 0 ? t.slowAmt : 0, v); t.slowT = SLOW_TIME; }
  else if (c.kind === 'mark' && unit) { t.markT = MARK_TIME; t.markAmt = v; }
  else if (c.kind === 'stun' && unit && u.hits % STUN_EVERY === 0) { t.stunT = Math.max(t.stunT || 0, v); t.moving = null;
    effects.push({ text: L('기절', 'Stunned'), x: t.x, y: t.y, t: 0.7, max: 0.7, color: '#ffe066' }); }
  else if (c.kind === 'lifesteal') heal(u, dmg * v);
  else if (c.kind === 'pierce') {
    const dx = Math.sign(t.x - u.x), dy = Math.sign(t.y - u.y);
    for (const e of units) if (e !== t && e.side !== u.side && e.hp > 0 && e.x === t.x + dx && e.y === t.y + dy) dealDamage(u, e, dmg * v);
    effects.push({ x1: t.x, y1: t.y, x2: t.x + dx, y2: t.y + dy, side: u.side, t: 0.2, w: 1.5, color: c.color });
  } else if (c.kind === 'chain') {
    let best = null, bd = Infinity;
    for (const e of units) if (e !== t && e.side !== u.side && e.hp > 0) { const d = cheb(e.x, e.y, t.x, t.y); if (d <= CHAIN_RANGE && d < bd) { bd = d; best = e; } }
    if (best) { dealDamage(u, best, dmg * v); effects.push({ x1: t.x, y1: t.y, x2: best.x, y2: best.y, side: u.side, t: 0.25, w: 2, color: c.color }); }
  }
}

function attack(u, t) {
  let dmg, hits = 1, atkCd = ATTACK_INTERVAL;
  if (u.isHero) {
    dmg = heroDmg(u);
    if (hasPassive(u, 'execute') && t.hp < maxHpOf(t) * EXECUTE_BELOW) dmg *= 1 + passiveVal(u);
    if (u.doubleShots > 0) { u.doubleShots--; hits = 2; }
    u.hits = (u.hits || 0) + 1;
    atkCd = heroAtk(u);
  } else {
    const hs = auraHeroes(u);
    dmg = slimeHitPower(u) * DAMAGE_PER_POWER * auraMult(hs) * slimeDmgMul(u) * Math.pow(MUT_DMG, traitsOf(u).length) * (u.forgeMul || 1); // v0.28: 대장간
  }
  if (u.isHero) { swingKills = swingHalf = 0; u.swingGold = 0; }
  for (let i = 0; i < hits; i++) { dealDamage(u, t, dmg); if (u.isHero && u.char) onHitPassive(u, t, dmg); else if (!u.isHero) traitsOnHit(u, t); if (u.isHero && u.traits) traitsOnHit(u, t); }
  u.atkCd = atkCd;
  effects.push({ x1: u.x, y1: u.y, x2: t.x, y2: t.y, side: u.side, t: 0.25, w: u.isHero ? hits * 2 : 1 });
  if (v17 && u.isHero) { cleave(u, t, dmg); swingDone(u, t); return; }
  const splash = u.isHero && HERO_TYPES[u.type].splash;
  if (splash) {
    for (const e of units) if (e !== t && e.side !== u.side && e.hp > 0 && cheb(e.x, e.y, t.x, t.y) <= splash)
      dealDamage(u, e, dmg * MAGE_SPLASH_FRACTION);
    effects.push({ blast: true, x: t.x, y: t.y, r: splash, side: u.side, t: 0.3 });
  }
}

// where a knight dashing toward (tx, ty) lands: up to KNIGHT_DASH_TILES steps, stopped by the map edge and vats
function dashEnd(h, tx, ty) {
  const dx = Math.sign(tx - h.x), dy = Math.sign(ty - h.y);
  let nx = h.x, ny = h.y;
  for (let i = 0; i < KNIGHT_DASH_TILES && (dx || dy) && (nx !== tx || ny !== ty); i++) {
    const ax = nx + dx, ay = ny + dy;
    if (!inBounds(ax, ay) || barracksAt(ax, ay) || tileTaken(h, ax, ay)) break;
    nx = ax; ny = ay;
  }
  return [nx, ny];
}

// Returns true when the skill fired. (tx, ty) is the clicked tile for Mage and Knight.
function castSkill(h, tx, ty) {
  if (!h || h.hp <= 0 || h.skillCd > 0 || gameOver) return false;
  if (h.type === 'spear') {
    for (const e of units) if (e.side !== h.side && e.hp > 0 && cheb(e.x, e.y, h.x, h.y) <= SPEAR_TAUNT_RADIUS) {
      e.tauntT = SPEAR_TAUNT_TIME * skillPow(h); e.tauntBy = h;
    }
    effects.push({ blast: true, x: h.x, y: h.y, r: SPEAR_TAUNT_RADIUS, side: h.side, t: 0.6, color: '#ffb347' });
  } else if (h.type === 'archer') {
    h.doubleShots = Math.round(ARCHER_DOUBLE_SHOTS * skillPow(h));
    effects.push({ ring: true, x: h.x, y: h.y, side: h.side, t: 0.5 });
  } else if (h.type === 'mage') {
    if (tx === undefined || cheb(h.x, h.y, tx, ty) > MAGE_BLAST_RANGE) return false;
    const dmg = MAGE_BLAST_DMG * starMult(h) * skillPow(h);
    for (const e of units) if (e.side !== h.side && e.hp > 0 && cheb(e.x, e.y, tx, ty) <= MAGE_BLAST_RADIUS) dealDamage(h, e, dmg);
    for (const b of barracks) if (b.alive && b.side !== h.side && cheb(b.x, b.y, tx, ty) <= MAGE_BLAST_RADIUS) dealDamage(h, b, dmg);
    for (const b of houses) if (b.hp > 0 && b.side !== h.side && cheb(b.x, b.y, tx, ty) <= MAGE_BLAST_RADIUS) dealDamage(h, b, dmg);
    effects.push({ x1: h.x, y1: h.y, x2: tx, y2: ty, side: h.side, t: 0.4, w: 3 });
    effects.push({ blast: true, x: tx, y: ty, r: MAGE_BLAST_RADIUS, side: h.side, t: 0.7, color: '#c77dff' });
  } else if (h.type === 'knight') {
    if (tx === undefined) return false;
    const dx = Math.sign(tx - h.x), dy = Math.sign(ty - h.y);
    const [nx, ny] = dashEnd(h, tx, ty);
    if (nx === h.x && ny === h.y) return false;
    effects.push({ x1: h.x, y1: h.y, x2: nx, y2: ny, side: h.side, t: 0.5, w: 6, color: '#ffe066' });
    h.x = nx; h.y = ny; h.moving = null;
    if (h.mode === 'hold') h.order = { x: nx, y: ny };
    for (const e of units) if (e.side !== h.side && e.hp > 0 && cheb(e.x, e.y, nx, ny) <= 1) {
      dealDamage(h, e, heroDmg(h) * KNIGHT_DASH_DMG_MULT * skillPow(h));
      const kx = Math.sign(e.x - nx) || dx, ky = Math.sign(e.y - ny) || dy;
      for (let i = 0; i < KNIGHT_KNOCKBACK; i++) {
        const ax = e.x + kx, ay = e.y + ky;
        if (!inBounds(ax, ay) || barracksAt(ax, ay) || tileTaken(e, ax, ay)) break;
        e.x = ax; e.y = ay;
      }
      e.moving = null;
    }
    effects.push({ blast: true, x: nx, y: ny, r: 1, side: h.side, t: 0.4, color: '#ffe066' });
  }
  h.skillCd = heroSkillCd(h);
  return true;
}

// Three same-side, same-type, same-star heroes: the middle one has the other two within 1 tile (Chebyshev).
function mergeHeroes() {
  let merged = false;
  for (const c of units) {
    if (!c.isHero || c.hp <= 0 || c.moving || c.star >= HERO_MAX_STAR) continue;
    const mates = units.filter(o => o !== c && o.isHero && o.hp > 0 && !o.moving && o.side === c.side && pidOf(o) === pidOf(c) &&
                                    o.char === c.char && o.star === c.star && cheb(o.x, o.y, c.x, c.y) <= 1);
    if (mates.length < 2) continue;
    starUp(c, mates.slice(0, 2)); merged = true;
  }
  return merged;
}
// field merges and bench merges can feed each other (three field 1-stars make a 2-star that pairs with two bench 2-stars),
// so both kinds run until nothing changes
function resolveMerges() {
  for (let again = true; again;) { again = mergeHeroes(); forPids(() => { if (mergeBench(PLAYER)) again = true; }); if (mergeBench(ENEMY)) again = true; }
}
// c absorbs the two heroes in gone (already off the bench if they were there): star +1, full HP
function starUp(c, gone) {
  const onField = c.x >= 0;
  for (const g of gone) {
    g.hp = 0; g.merged = true;
    if (onField && g.x >= 0) effects.push({ x1: g.x, y1: g.y, x2: c.x, y2: c.y, side: c.side, t: 0.8, w: 4, color: '#ffd24a' });
    if (selected === g) selected = c;
    if (aiming === g) aiming = null;
  }
  c.star++;
  c.hp = heroMaxHp(c);
  if (c.side === PLAYER && startHeroAuto) setHeroAuto(c); // a merged hero starts in 자동 like a bought one
  c.skillCd = Math.min(c.skillCd, ...gone.map(g => g.skillCd));
  c.doubleShots = Math.max(c.doubleShots, ...gone.map(g => g.doubleShots));
  if (!onField) return;
  effects.push({ heroMerge: true, x: c.x, y: c.y, star: c.star, t: 1.2, max: 1.2 });
  // star-up: flash and screen shake (lighter for the enemy's)
  if (c.side === PLAYER) { flashT = 0.25; shake(0.45, 7); } else shake(0.25, 3);
}

// Every slime is made here. power is a getter on HP (setting it sets HP); peak = the most HP it has had (heal cap, kill gold)
const SLIME_PROTO = {
  get power() { return this.hp / HP_PER_POWER; },
  set power(v) { this.hp = v * HP_PER_POWER; },
};
function makeSlime(o) {
  const u = Object.assign(Object.create(SLIME_PROTO), o);
  if (u.peak === undefined) u.peak = u.hp;
  return u;
}
const slimePeakPower = u => Math.max(u.peak || 0, u.hp) / HP_PER_POWER;
// power a slime hits with: current HP blended with its peak, so a hurt slime hits softer but even fights still end
const slimeHitPower = u => ((1 - SLIME_DMG_PEAK_WEIGHT) * Math.max(0, u.hp) + SLIME_DMG_PEAK_WEIGHT * Math.max(u.peak || 0, u.hp)) / HP_PER_POWER;

function spawn(b) {
  const power = b.power;
  const u = makeSlime({
    id: nextId++, side: b.side, hp: power * HP_PER_POWER,
    x: b.x, y: b.y, moving: null, atkCd: 0, home: b.id, pid: b.pid | 0,
    mode: b.flag && (b.flag.x !== b.x || b.flag.y !== b.y) ? 'rally' : 'march', order: null,
  });
  if (v17) slotSpawn(b, u);
  markBuilder(b, u);
  units.push(u);
}

function nearestEnemyBarracks(u) {
  if (musou && u.side === ENEMY) return musouFoeGoal(u); // v0.30.1: no base of mine, go for my heroes and houses
  let best = null, bd = Infinity;
  for (const b of barracks) if (b.alive && b.side !== u.side) {
    const d = Math.hypot(b.x - u.x, b.y - u.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

function findTarget(u) {
  if (u.tauntT > 0) {
    const t = u.tauntBy;
    if (t && t.hp > 0 && cheb(u.x, u.y, t.x, t.y) <= rangeOf(u, t.x, t.y)) return t;
  }
  let best = null, bd = Infinity;
  for (const e of units) if (e.side !== u.side && e.hp > 0) {
    const d = cheb(u.x, u.y, e.x, e.y);
    if (d <= rangeOf(u, e.x, e.y) && d < bd) { bd = d; best = e; }
  }
  if (best) return best;
  for (const b of barracks) if (b.alive && b.side !== u.side) {
    const d = cheb(u.x, u.y, b.x, b.y);
    if (d <= rangeOf(u, b.x, b.y) && d < bd) { bd = d; best = b; }
  }
  for (const b of houses) if (b.hp > 0 && b.side !== u.side) { // enemy houses get knocked down on the way
    const d = cheb(u.x, u.y, b.x, b.y);
    if (d <= rangeOf(u, b.x, b.y) && d < bd) { bd = d; best = b; }
  }
  return best;
}

function goalOf(u) {
  if (u.mode === 'hold') return u.order;
  if (u.tauntT > 0 && u.tauntBy && u.tauntBy.hp > 0) return u.tauntBy;
  if (u.mode === 'auto') return u.autoGoal;
  if (u.mode === 'rally') {
    const f = barracks[u.home] && barracks[u.home].side === u.side && barracks[u.home].flag;
    if (!f || (u.x === f.x && u.y === f.y)) u.mode = 'march'; else return f;
  }
  return nearestEnemyBarracks(u);
}

function updateUnit(u, dt) {
  // status effects from passives: burn ticks, mark and slow wear off, stun freezes the unit
  if (u.burnT > 0) { const k = Math.min(dt, u.burnT); u.burnT -= dt; dealDamage(u.burnBy, u, u.burnDps * k, true); if (u.hp <= 0) return; }
  if (u.markT > 0) u.markT -= dt;
  if (u.stunT > 0) { u.stunT -= dt; return; }
  if (u.slowT > 0) { u.slowT -= dt; dt *= 1 - u.slowAmt; }
  u.atkCd = Math.max(0, u.atkCd - dt);
  if (u.tauntT > 0) { u.tauntT -= dt; if (u.tauntT <= 0 || !u.tauntBy || u.tauntBy.hp <= 0) { u.tauntT = 0; u.tauntBy = null; } }
  if (u.isHero) u.skillCd = Math.max(0, u.skillCd - dt);
  // finish an in-progress step
  let arrived = false;
  if (u.moving) {
    u.moving.t += dt;
    if (u.moving.t >= u.moving.total) { u.x = u.moving.x; u.y = u.moving.y; u.moving = null; arrived = true; }
  }
  // attack whatever is in range (from the tile we stand on logically)
  const target = findTarget(u);
  if (target && u.atkCd <= 0) attack(u, target);
  // enemy heroes fire their skill as soon as it is ready and something is in range
  if (u.isHero && u.side === ENEMY && target && u.skillCd <= 0 && !u.moving && target.hp > 0) castSkill(u, target.x, target.y);
  // auto heroes fire theirs once it would hit enough (see autoSkill)
  if (u.isHero && u.side === PLAYER && u.mode === 'auto' && u.skillCd <= 0 && !u.moving) autoSkill(u);
  // stand still for the tick we arrive, so soldiers passing a friendly tile get a chance to merge
  if (u.moving || arrived) return;
  // marching / rallying soldiers stop to fight; held soldiers follow their order regardless
  if (target) u.work = null;
  if (u.builder && builderStep(u, dt)) return; // builders go build whatever the push or a fight in range says
  if (target && u.mode !== 'hold') return;
  // workers with no fight on their hands work their own land (or walk to work / unclaimed land nearby) instead of moving on
  if (!target && wantsWork(u)) { if (doWork(u, dt)) return; } else u.work = null;
  // a resting slime on its own field or house slowly heals back toward its peak HP
  if (!u.isHero && !target && !u.work && u.hp < maxHpOf(u) && ownerAt(u.x, u.y) === u.side && (tileKind[u.y * COLS + u.x] === FIELD || houseAt(u.x, u.y)))
    u.hp = Math.min(maxHpOf(u), u.hp + SLIME_REGEN * dt);
  const g = goalOf(u);
  if (!g || (g.x === u.x && g.y === u.y)) return;
  stepToward(u, g.x, g.y);
}
// one step along the cheapest path to (gx, gy). Tiles held by other units are skipped (one unit per tile; same-side slimes
// may meet and merge); with no free better step it waits, and after a second blocked it sidesteps to the best free neighbour.
function stepToward(u, gx, gy) {
  const field = fieldTo(gx, gy);
  let best = null, bv = field[u.y * COLS + u.x], alt = null, av = Infinity;
  for (const [dx, dy] of DIRS) {
    const nx = u.x + dx, ny = u.y + dy;
    if (!inBounds(nx, ny) || tileTaken(u, nx, ny)) continue;
    const v = field[ny * COLS + nx] + unitStepCost(u, u.x, u.y, nx, ny) * 0.001; // tie-break toward cheaper step
    if (v < bv) { bv = v; best = [nx, ny]; } else if (v < av && isFinite(v)) { av = v; alt = [nx, ny]; }
  }
  // once blocked for a second, route around occupied tiles for a while (the plain field would lead straight back into the block)
  if (u.detour && (u.detour.gx !== gx || u.detour.gy !== gy || time > u.detour.until)) u.detour = null;
  if (u.detour) best = freeStepToward(u, gx, gy);
  if (best) u.blockT = undefined;
  else {
    if (u.blockT === undefined) u.blockT = time;
    if (time - u.blockT >= 1) {
      u.blockT = undefined; u.detour = { gx, gy, until: time + DETOUR_SECS };
      best = freeStepToward(u, gx, gy) || alt;
    }
  }
  if (best) u.moving = { x: best[0], y: best[1], t: 0, total: unitStepCost(u, u.x, u.y, best[0], best[1]) };
}

const DETOUR_SECS = 5;
// first step of the cheapest path to (gx, gy) that treats tiles held by other units as walls (the goal itself stays open); null if none
function freeStepToward(u, gx, gy) {
  const N = COLS * ROWS, dist = new Float64Array(N).fill(Infinity), done = new Uint8Array(N), wall = new Uint8Array(N);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (tileTaken(u, x, y) && !(x === gx && y === gy)) wall[y * COLS + x] = 1;
  dist[gy * COLS + gx] = 0;
  const start = u.y * COLS + u.x;
  for (;;) {
    let bi = -1;
    for (let i = 0; i < N; i++) if (!done[i] && dist[i] < Infinity && (bi < 0 || dist[i] < dist[bi])) bi = i;
    if (bi < 0 || bi === start) break;
    done[bi] = 1;
    const bx = bi % COLS, by = (bi / COLS) | 0;
    for (const [dx, dy] of DIRS) {
      const ax = bx + dx, ay = by + dy, ai = ay * COLS + ax;
      if (!inBounds(ax, ay) || (wall[ai] && ai !== start)) continue;
      const nd = dist[bi] + unitStepCost(u, ax, ay, bx, by);
      if (nd < dist[ai]) dist[ai] = nd;
    }
  }
  let best = null, bv = Infinity;
  for (const [dx, dy] of DIRS) {
    const nx = u.x + dx, ny = u.y + dy;
    if (!inBounds(nx, ny) || tileTaken(u, nx, ny)) continue;
    const v = dist[ny * COLS + nx] + unitStepCost(u, u.x, u.y, nx, ny);
    if (v < bv) { bv = v; best = [nx, ny]; }
  }
  return best;
}

const MODE_RANK = { hold: 2, rally: 1, march: 0 };
function mergeUnits() {
  if (!MERGE_ENABLED) return;
  const byTile = new Map();
  for (const u of units) {
    if (u.hp <= 0 || u.moving || u.isHero || u.horde || u.rebel) continue; // v0.23: wave slimes stay a horde
    const key = u.side + ':' + u.x + ',' + u.y;
    const k = byTile.get(key);
    if (!k) { byTile.set(key, u); continue; }
    if (k.power + u.power > MERGE_POWER_CAP) continue;
    // keeper: the one with the stronger order, else the older one
    const [keep, gone] = (MODE_RANK[u.mode] > MODE_RANK[k.mode]) ? [u, k] : [k, u];
    // the drawing slides the two slimes together, then jiggles the new one (see drawSlime)
    keep.mergeAt = time; keep.mergeP = [keep.hp, gone.hp];
    if (v17) mergeTraits(keep, gone);
    if (keep.mud !== undefined || gone.mud !== undefined || gone.mudHp) mudMerge(keep, gone); // v0.35
    keep.hp += gone.hp; // HP adds up; power and body size follow
    keep.peak = Math.max(keep.peak || 0, keep.hp);
    keep.atkCd = Math.min(keep.atkCd, gone.atkCd);
    gone.hp = 0; gone.merged = true;
    if (selected === gone) selected = keep;
    byTile.set(key, keep);
    if (keep.power >= SLIME_POP_POWER) { effects.push({ pop: true, x: keep.x, y: keep.y, side: keep.side, t: 0.45, max: 0.45 }); shake(0.12, 2); }
    else effects.push({ ring: true, x: keep.x, y: keep.y, side: keep.side, t: 0.4 });
  }
}

// v0.13: the enemy shop only spends gold above a slime reserve (ENEMY_SHOP_RESERVE + ENEMY_SLIME_SECS of slimes for every
// enemy vat and house) and never while one of its spawners waits for gold, so its vats and houses keep making slimes and workers
function enemySlimeReserve() {
  const sp = [...barracks.filter(b => b.alive && b.side === ENEMY), ...houses.filter(h => h.hp > 0 && h.side === ENEMY)];
  if (sp.some(b => b.broke)) return Infinity;
  return ENEMY_SHOP_RESERVE + slimeCost * ENEMY_SLIME_SECS * (barracks.filter(b => b.alive && b.side === ENEMY).length / tierSpawn(runTier) + houses.filter(h => h.hp > 0 && h.side === ENEMY).length / HOUSE_SPAWN_INTERVAL);
}
function update(dt) {
  time += dt;
  countSupply(); upkeepNotice(); updateComeback(); // v0.24, v0.29
  goldT += dt;
  while (goldT >= GOLD_INTERVAL) { goldT -= GOLD_INTERVAL; forPids(pid => { const p = incomeParts(PLAYER); earn(PLAYER, incomeOf(PLAYER)); goldTickFx(PLAYER, p); }); } // v0.32: each co-op player earns from their own land
  // the enemy earns the same way; its territory bonus brings its next hero closer
  egoldT += dt;
  while (egoldT >= GOLD_INTERVAL) {
    egoldT -= GOLD_INTERVAL; const p = incomeParts(ENEMY);
    eBudget += earn(ENEMY, incomeOf(ENEMY)) * tierShopShare(runTier); enemyHeroT += p.land * ENEMY_GOLD_HERO_SECS + Math.min((p.field + p.house) * ENEMY_FARM_HERO_SECS, ENEMY_FARM_HERO_CAP * GOLD_INTERVAL);
  }
  enemyHeroT += dt;
  if (enemyHeroT >= tierHeroInterval(runTier)) {
    enemyHeroT -= tierHeroInterval(runTier);
    const b = barracks.find(b => b.alive && b.side === ENEMY);
    // the enemy obeys the same field cap and bench as the player
    const r = Math.random(), su = enemyStarUp(), s3 = tierStar3(runTier) + su[1], star = r < s3 ? 3 : r < s3 + tierStar2(runTier) + su[0] ? 2 : 1;
    if (b) { const c = CHAR_KEYS[Math.floor(Math.random() * CHAR_KEYS.length)];
             const eh = placeHero(ENEMY, c, star, b); if (eh) { if (enemyShop) setHeroAuto(eh); resolveMerges(); } }
  }
  eshopT += dt;
  if (enemyShop && eshopT >= tierShopGap(runTier) && (!v17 || time >= enemyFirstHero(runTier)) && eBudget >= HERO_COST && egold >= HERO_COST + enemySlimeReserve() && enemyBuyHero()) { eshopT = 0; eBudget -= HERO_COST; }
  if (heroBench[ENEMY].length && fieldHeroes(ENEMY).length < heroCap(ENEMY)) deployHero(ENEMY, 0, null);
  for (const b of barracks) if (b.alive && !(musou && b.side === PLAYER)) { // v0.30 무쌍: my cauldrons make no slimes
    b.spawnT -= dt * (b.side === comebackSide ? COMEBACK_SPAWN : 1); // v0.29 comeback
    if (b.spawnT > 0) continue;
    if (b.blocked) { b.spawnT += b.interval; b.broke = false; oozeBack(b); continue; } // oozing back needs no free vat tile
    if (tileTaken({ side: b.side }, b.x, b.y)) { b.spawnT = 0; continue; } // one unit per tile: wait until the vat tile is clear
    if (paySlime(b.side, b.pid | 0)) { b.spawnT += b.interval; b.broke = false; spawn(b); spawnedN[b.side]++; }
    else { b.spawnT = 0; b.broke = true; } // waits, ready to go the moment the side can pay
  }
  updateHouses(dt);
  autoT -= dt;
  if (autoT <= 0) { autoT = AUTO_THINK; if (coop) { planAutoHeroes(PLAYER, 0); planAutoHeroes(PLAYER, 1); } else planAutoHeroes(PLAYER); if (enemyShop) planAutoHeroes(ENEMY); }
  for (const u of units) if (u.hp > 0) updateUnit(u, dt);
  if (v17) { updateTraits(dt); updateWaves(dt); juiceTick(dt); updateMutHouses(dt); }
  if (musou) musouTick(dt);
  if (deckOn()) { for (const u of units) if (u.guardT > 0) u.guardT -= dt; forPids(() => deckTick(dt)); } // v0.31 hero cards, synergies (src/deck.js); v0.32 per co-op player
  if (coop) coopTick(dt); // v0.32 AI ally (src/coop.js)
  for (const h of units) if (h.hp > 0 && hasPassive(h, 'heal')) // Sun Mage
    for (const f of units) if (f.side === h.side && f.hp > 0 && cheb(f.x, f.y, h.x, h.y) <= HEAL_RANGE) heal(f, passiveVal(h) * starMult(h) * dt);
  for (const b of barracks) if (b.alive && b.hp <= 0) { b.alive = false; b.hp = 0; }
  removeDeadHouses();
  mergeUnits();
  resolveMerges();
  units = units.filter(u => u.hp > 0);
  updateTerritory(dt);
  eventsTick(); // v0.33
  if (selected && selected.hp <= 0) selected = null;
  if (group) { group = group.filter(h => h.hp > 0); if (group.length < 2) { if (!selected && group[0]) selected = group[0]; group = null; } else if (!selected) selected = group[0]; }
  if (aiming && aiming.hp <= 0) aiming = null;
  for (const e of effects) e.t -= dt;
  effects = effects.filter(e => e.t > 0);
  const alive = s => barracks.some(b => b.alive && b.side === s);
  if (!alive(ENEMY)) { gameOver = 'win'; overBy = 'vats'; }
  else if (musou ? musouLost() : !alive(PLAYER) || (coop && barracks.some(b => b.startSide === PLAYER && b.side !== PLAYER || b.startSide === PLAYER && !b.alive))) { gameOver = 'lose'; overBy = musou ? 'heroes' : 'vats'; } // v0.30.1 무쌍: all heroes fell; v0.32 co-op: either of our cauldrons falls
  if (gameOver) endRun(gameOver === 'win');
}
