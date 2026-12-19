'use strict';
// Hero stats, making and buying heroes, auto heroes (posts, threats, push, merge gathering, auto skills).
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- heroes ----------------
const starMult = h => Math.pow(HERO_STAR_MULT, h.star - 1);
const heroMaxHp = h => HERO_TYPES[h.type].hp * starMult(h) * levelMult(h) * cardMul(h, 'hp', 0.3) * heroTraitMul(h, 'hp');
const heroDmg = h => HERO_TYPES[h.type].dmg * starMult(h) * levelMult(h) * cardMul(h, 'dmg', 0.25) * heroTraitMul(h, 'dmg');
const heroAtk = h => HERO_TYPES[h.type].atk / (hasPassive(h, 'haste') ? 1 + passiveVal(h) : 1) / cardMul(h, 'atk', 0.3);
const heroMove = h => HERO_TYPES[h.type].move / (hasPassive(h, 'haste') ? 1 + passiveVal(h) / 2 : 1) / cardMul(h, 'move', 0.25);
const heroSkillCd = h => HERO_TYPES[h.type].skillCd * Math.pow(0.7, cardN(h, 'cd'));
const skillPow = h => 1;
const auraRange = h => HERO_AURA_RANGE;
const barracksAt = (x, y) => barracks.some(b => b.x === x && b.y === y);

// c = character key (a plain type key picks that type's first character). Player heroes take level and
// breakthrough rank from the save; enemy heroes are level 1, rank 0.
function makeHero(side, c, star, x, y) {
  c = charKey(c);
  const type = CHARS[c].type, lvl = side === PLAYER ? charLvl(c) : 1, rank = side === PLAYER ? btRank(charBt(c)) : 0;
  const h = { id: nextId++, side, isHero: true, char: c, type, lvl, rank, star, hp: 0, x, y, moving: null, atkCd: 0, skillCd: 0,
              doubleShots: 0, tauntT: 0, tauntBy: null, home: -1, hits: 0,
              mode: side === PLAYER ? 'hold' : 'march', order: side === PLAYER ? { x, y } : null, pid: side === PLAYER ? curP : 0 };
  if (side === PLAYER && startHeroAuto) setHeroAuto(h);
  h.hp = heroMaxHp(h);
  units.push(h);
  return h;
}

// Free tile = in bounds, no barracks, no unit on it or stepping onto it (one unit per tile). Prefers tiles toward the enemy.
function freeTileNear(b) {
  const fwd = b.side === PLAYER ? 1 : -1;
  for (let r = 1; r <= 4; r++) {
    const cand = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) cand.push([dx, dy]);
    cand.sort((p, q) => (q[0] * fwd - p[0] * fwd) || (Math.abs(p[1]) - Math.abs(q[1])) || (p[1] - q[1]));
    for (const [dx, dy] of cand) {
      const x = b.x + dx, y = b.y + dy;
      if (inBounds(x, y) && !barracksAt(x, y) && !tileTaken(HERO_PROBE, x, y)) return { x, y };
    }
  }
  return null;
}

// the shop offers deck characters (no per-run card limit since v0.21)
function rollShop() {
  const deck = (coop && PS[curP].deck && PS[curP].deck.length ? PS[curP].deck : save.deck); // v0.32: my friend's shop offers their deck
  shop = [];
  for (let i = 0; i < SHOP_SIZE; i++) shop.push(deck[Math.floor(Math.random() * deck.length)] || null);
}
function reroll() {
  if (gameOver || gold < REROLL_COST) return false;
  gold -= REROLL_COST; rollShop(); return true;
}
// short notice in the HUD (and over a unit, if given)
function notify(text, u) {
  msgText = text; msgT = 2.0;
  if (u) effects.push({ text, x: u.x, y: u.y, t: 1.0, max: 1.0, color: '#ff8866' });
}

// ---------------- field cap (by land tier) and hero bench ----------------
// One unit per tile: u may not stand on or step onto (x, y) while another living unit holds it or is stepping onto it.
// Only same-side slimes may meet on a tile (they merge).
const HERO_PROBE = { isHero: true };
function tileTaken(u, x, y) {
  for (const o of units) if (o !== u && o.hp > 0 && ((o.x === x && o.y === y) || (o.moving && o.moving.x === x && o.moving.y === y))) {
    if (!u.isHero && !o.isHero && o.side === u.side) continue;
    return true;
  }
  return false;
}
const fieldHeroes = side => units.filter(u => u.isHero && u.hp > 0 && u.side === side && (!coop || side !== PLAYER || pidOf(u) === curP)); // v0.32: mine only in co-op
const heroCap = side => heroCapOverride || (side === ENEMY && v17 ? enemyHeroCap(runTier) + (coop ? BOSS.heroes : 0) : tierHeroCap(runTier)); // v0.32: the boss fields more heroes // v0.21: fixed per land tier, same for both sides
// a new hero of side goes onto the field next to vat b while the field has room, else onto the bench; null when both are full.
// A hero that completes a trio always fits: it waits on the bench for a moment and merges at once (mergeBench).
function placeHero(side, c, star, b) {
  const t = fieldHeroes(side).length < heroCap(side) && b && freeTileNear(b);
  if (t) { const h = makeHero(side, c, star, t.x, t.y); effects.push({ ring: true, x: t.x, y: t.y, side, t: 0.5 }); return h; }
  const trio = star < HERO_MAX_STAR && [...fieldHeroes(side), ...heroBench[side]].filter(h => h.char === c && h.star === star).length >= 2;
  if (!trio && (heroBench[side].length >= HERO_BENCH_SIZE || (side === PLAYER && stage < UNLOCK_ALL))) return null; // v0.19: no bench before it unlocks
  const h = makeHero(side, c, star, -1, -1);
  units.splice(units.indexOf(h), 1);
  heroBench[side].push(h);
  return h;
}
// bench hero i walks out next to vat b (any living vat of its side) when the field has room
function deployHero(side, i, b) {
  const h = heroBench[side][i];
  if (!h || gameOver) return false;
  if (fieldHeroes(side).length >= heroCap(side)) { if (side === PLAYER) notify(L('필드가 가득 찼습니다 (최대 ' + heroCap(side) + '명)', 'Field is full (max ' + heroCap(side) + ')')); return false; }
  b = musou && side === PLAYER ? musouSpawnSpot() : b && b.alive && b.side === side ? b : coop && side === PLAYER ? heroSpawnBarracks() : barracks.find(v => v.alive && v.side === side); // v0.30.1
  const t = b && freeTileNear(b);
  if (!t) return false;
  heroBench[side].splice(i, 1);
  h.x = t.x; h.y = t.y; h.moving = null; h.order = { x: t.x, y: t.y };
  if (side === ENEMY || startHeroAuto) setHeroAuto(h);
  units.push(h);
  effects.push({ ring: true, x: t.x, y: t.y, side, t: 0.5 });
  return true;
}
// sell a player hero (bench or field) for what it cost
function sellHero(h) {
  if (!h || !h.isHero || !mine(h) || gameOver) return false;
  const bi = heroBench[PLAYER].indexOf(h);
  if (bi < 0 && h.hp <= 0) return false;
  const n = heroCopies(h);
  gold += n * HERO_COST;
  if (bi >= 0) heroBench[PLAYER].splice(bi, 1); else { h.hp = 0; h.sold = true; units = units.filter(u => u.hp > 0); }
  if (selected === h) selected = null;
  if (group) group = group.filter(g => g !== h);
  notify(L(CHARS[h.char].name + ' 판매 +' + n * HERO_COST + '골드', CHARS[h.char].name + ' sold +' + n * HERO_COST + ' gold'));
  return true;
}
// three of the same character and star merge across bench and field (field merges with no bench hero need adjacency, see mergeHeroes)
function mergeBench(side) {
  let merged = false;
  for (let again = true; again;) {
    again = false;
    const groups = new Map();
    for (const h of [...fieldHeroes(side), ...heroBench[side]]) if (h.star < HERO_MAX_STAR) { const k = h.char + ':' + h.star; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(h); }
    for (const g of groups.values()) {
      if (g.length < 3 || !g.some(h => heroBench[side].includes(h))) continue;
      const keep = g.find(h => !heroBench[side].includes(h)) || g[0];
      const gone = g.filter(h => h !== keep).sort((a, b) => heroBench[side].includes(b) - heroBench[side].includes(a)).slice(0, 2);
      for (const h of gone) { const i = heroBench[side].indexOf(h); if (i >= 0) { heroBench[side].splice(i, 1); h.hp = 0; } }
      starUp(keep, gone);
      again = merged = true; break;
    }
  }
  return merged;
}

function buyHero(i) {
  if (gameOver || !shop[i] || gold < HERO_COST) return null;
  const c = charKey(shop[i]);
  const h = placeHero(PLAYER, c, 1, heroSpawnBarracks());
  if (!h) { notify(stage < UNLOCK_ALL ? L('필드가 가득 찼습니다', 'Field is full') : L('대기석이 가득 찼습니다', 'Bench is full')); return null; }
  gold -= HERO_COST;
  shop[i] = null;
  resolveMerges();
  units = units.filter(u => u.hp > 0);
  return h;
}

// the barracks whose rally flag was dragged last (default the top one); falls back to any living one
function heroSpawnBarracks() {
  if (musou) return musouSpawnSpot(); // v0.30.1
  if (coop) return barracks.find(b => b.alive && b.side === PLAYER && b.pid === curP) || barracks.find(b => b.alive && b.side === PLAYER); // v0.32: my own cauldron first
  const b = barracks[heroBarracks];
  return b && b.alive && b.side === PLAYER ? b : barracks.find(b => b.alive && b.side === PLAYER);
}

// ---------------- auto heroes ----------------
// A player hero in 자동 (mode 'auto') picks its own goal every AUTO_THINK seconds and fires its own skill.
// Any manual order (click, group move) puts it in 수동 ('hold'); A or the roster button puts it back.
function setHeroAuto(h) { h.mode = 'auto'; h.order = null; h.autoGoal = null; h.autoWhy = '대기'; h.post = h.post === undefined ? -1 : h.post; }
const AUTO_WHY_TEXT = { '솥 지킴': L('솥을 지키는 중', 'Guarding the cauldron'), '집 지킴': L('집을 지키는 중', 'Guarding a house'), '진격': L('적 솥으로 진격하는 중', 'Pushing on the enemy cauldron'), '호위': L('진격하는 슬라임과 함께 가는 중', 'Escorting the slime push'), '합체': L('합체하러 모이는 중', 'Gathering to merge'), '대기': L('맡은 솥 앞에서 대기', 'Waiting by its cauldron'), '회복': L('집으로 돌아가 회복하는 중', 'Heading home to heal') };

function planAutoHeroes(side, pid) {
  const cp = coop && side === PLAYER && pid !== undefined; // v0.32 co-op: each player's heroes guard that player's cauldron
  const heroes = units.filter(h => h.isHero && h.hp > 0 && h.side === side && (!cp || pidOf(h) === pid)).sort((a, b) => a.id - b.id);
  const autos = heroes.filter(h => h.mode === 'auto');
  if (!autos.length) return;
  const own = cp ? barracks.filter(b => b.alive && b.side === side && b.pid === pid) : [];
  const vats = own.length ? own : barracks.filter(b => b.alive && b.side === side);
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  // 1) posts: spread the heroes over the vats. Manual heroes parked by a vat count for it. Posts stick unless a vat is over its share.
  const count = new Map(vats.map(b => [b, 0]));
  for (const h of heroes) if (h.mode !== 'auto') { const b = vats.find(b => cheb(b.x, b.y, h.x, h.y) <= AUTO_GUARD_RADIUS); if (b) count.set(b, count.get(b) + 1); }
  const cap = vats.length ? Math.ceil((autos.length + [...count.values()].reduce((a, b) => a + b, 0)) / vats.length) : 0;
  const free = [];
  for (const h of autos) {
    const b = vats.find(b => b.id === h.post);
    if (b && count.get(b) < cap) count.set(b, count.get(b) + 1); else free.push(h);
  }
  for (const h of free) {
    let best = null, bv = Infinity;
    for (const b of vats) { const v = count.get(b) * 1000 + dist(b, h); if (v < bv) { bv = v; best = b; } }
    h.post = best ? best.id : -1;
    if (best) count.set(best, count.get(best) + 1);
  }
  // 2) threats: enemy units near my vats (3) or houses (2). A vat is really threatened by enough enemy HP, any hero, or a capture bar.
  const threats = [];
  for (const e of units) if (e.hp > 0 && e.side !== side) {
    const vat = vats.find(b => cheb(e.x, e.y, b.x, b.y) <= AUTO_GUARD_RADIUS);
    const w = vat ? 3 : houses.some(o => o.hp > 0 && o.side === side && cheb(e.x, e.y, o.x, o.y) <= AUTO_PROTECT_RADIUS) ? 2 : 0;
    if (w) threats.push({ e, w, vat });
  }
  const real = new Set(vats.filter(b => b.capT > 0 || threats.reduce((n, t) => n + (t.vat === b ? (t.e.isHero ? 99 : t.e.hp) : 0), 0) >= AUTO_THREAT_HP));
  // 3) the push: each hero's target is the enemy vat nearest its post (a damaged vat counts as nearer); the lead slime marching on it is escorted
  const foeVats = barracks.filter(b => b.alive && b.side !== side);
  const pushTarget = from => foeVats.reduce((a, b) => !a || dist(from, b) + 6 * b.hp / b.maxHp < dist(from, a) + 6 * a.hp / a.maxHp ? b : a, null);
  const leadOf = new Map();
  for (const b of foeVats) {
    let lead = null, ld = Infinity;
    for (const f of units) if (f.side === side && !f.isHero && f.hp > 0 && f.mode !== 'hold' && !isWorkerId(f.id, WORK_SHARE[side === PLAYER ? stance : ENEMY_STANCE]) &&
                               nearestEnemyBarracks(f) === b) { const d = dist(f, b); if (d < ld) { ld = d; lead = f; } }
    leadOf.set(b, lead);
  }
  // 4) merging: three of the same character and star gather on one of them (a manual one if any, else the one closest to the rest)
  const gather = new Map(), groups = new Map();
  for (const h of heroes) if (h.star < HERO_MAX_STAR) { const k = h.char + ':' + h.star + ':' + pidOf(h); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(h); }
  for (const g of groups.values()) if (g.length >= 3 && g.some(h => h.mode === 'auto')) {
    const sumTo = a => g.reduce((n, h) => n + dist(a, h), 0);
    const anchor = g.find(h => h.mode !== 'auto') || g.reduce((a, h) => sumTo(h) < sumTo(a) - 1e-9 ? h : a);
    for (const h of g) if (h.mode === 'auto') gather.set(h, h === anchor || cheb(h.x, h.y, anchor.x, anchor.y) <= 1 ? { x: h.x, y: h.y } : anchor);
  }
  // 5) each auto hero: its own vat under real attack (it stays until that vat is clear), another vat or house under attack nearby,
  //    merging, then the push on the enemy vats. Waiting at the post is the last resort (no enemy vat left).
  const guardN = new Map();
  for (const h of autos) {
    const post = vats.find(b => b.id === h.post), byNear = (a, b) => dist(a.e, h) - dist(b.e, h);
    let g = null, why = '대기';
    const holding = post && h.autoWhy === '솥 지킴' && h.guarding === post.id; // already defending: finish the job
    const vt = post && (real.has(post) || holding) && threats.filter(t => t.vat === post).sort(byNear)[0];
    const ot = !vt && threats.filter(t => (t.w === 2 || (real.has(t.vat) && !autos.some(o => o.post === t.vat.id))) && dist(t.e, h) <= AUTO_PUSH_RADIUS).sort((a, b) => b.w - a.w || byNear(a, b))[0];
    if (vt) { g = vt.e; why = '솥 지킴'; }
    else if (ot) { g = ot.e; why = ot.w === 3 ? '솥 지킴' : '집 지킴'; }
    else if (gather.has(h)) { g = gather.get(h); why = '합체'; }
    else if (musou && side === PLAYER) { const m = musouGoal(h, autos); if (m) { g = m.g; why = m.why; } } // v0.30 무쌍: the heroes are the push
    else {
      // the push goes with the slimes: walk with the lead slime on the target vat (never far ahead of it, so a lone hero can't rush a vat);
      // once the lead slime is at the vat, go for the vat itself. No marching slime: hold the ground won (or wait on the rally flag at home).
      const tgt = pushTarget(post || h), lead = tgt && leadOf.get(tgt);
      if (tgt && coop && side === PLAYER && time >= BOSS.tireAt) { g = tgt; why = '진격'; } // v0.32 co-op: once the boss tires, everyone storms it
      else if (lead && dist(lead, tgt) <= 3) { g = tgt; why = '진격'; }
      else if (lead && dist(lead, tgt) > dist(h, tgt) + 2) { g = h.moving ? { x: h.moving.x, y: h.moving.y } : h; why = '호위'; } // the front fell: hold the ground won until slimes catch up
      else if (lead) { g = lead; why = '호위'; }
      else if (post && cheb(h.x, h.y, post.x, post.y) > 3) { g = h.moving ? { x: h.moving.x, y: h.moving.y } : h; why = '호위'; } // out in the field: hold for the next wave
      else if (post && post.flag) { g = post.flag; why = '대기'; }
      else if (post) { const n = guardN.get(post) || 0; guardN.set(post, n + 1); g = guardSpot(post, n); }
    }
    h.guarding = why === '솥 지킴' && vt ? post.id : -1;
    h.autoGoal = g ? { x: g.x, y: g.y } : null; h.autoWhy = why;
  }
}
// the n-th guard tile in front of vat b (toward the enemy), one or two tiles out
function guardSpot(b, n) {
  const fwd = b.side === PLAYER ? 1 : -1, cand = [];
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
    const x = b.x + dx, y = b.y + dy;
    if ((dx || dy) && inBounds(x, y) && !barracksAt(x, y)) cand.push({ x, y, v: -dx * fwd * 2 + Math.abs(dy) + Math.max(Math.abs(dx), Math.abs(dy)) * 0.5 });
  }
  cand.sort((p, q) => p.v - q.v || p.y - q.y);
  return cand[n % cand.length] || b;
}

// how much a skill hitting e is worth: heroes and vats count double
const foeValue = e => e.isHero || e.isBarracks ? 2 : 1;
function foesNear(h, x, y, r) {
  let n = 0;
  for (const e of units) if (e.side !== h.side && e.hp > 0 && cheb(e.x, e.y, x, y) <= r) n += foeValue(e);
  return n;
}
// Mage blast value at (x, y): enemy units, vats (2) and houses (1) in the 3x3
function blastScore(h, x, y) {
  let n = foesNear(h, x, y, MAGE_BLAST_RADIUS);
  for (const b of barracks) if (b.alive && b.side !== h.side && cheb(b.x, b.y, x, y) <= MAGE_BLAST_RADIUS) n += 2;
  for (const b of houses) if (b.hp > 0 && b.side !== h.side && cheb(b.x, b.y, x, y) <= MAGE_BLAST_RADIUS) n += 1;
  return n;
}
// An auto hero fires Q only when it would hit at least AUTO_SKILL_MIN (a hero or vat counts 2). Returns true when it fired.
function autoSkill(h) {
  if (h.skillCd > 0 || h.hp <= 0) return false;
  if (h.type === 'spear') return foesNear(h, h.x, h.y, SPEAR_TAUNT_RADIUS) >= AUTO_SKILL_MIN && castSkill(h);
  if (h.type === 'archer') {
    let n = 0;
    for (const e of units) if (e.side !== h.side && e.hp > 0 && cheb(h.x, h.y, e.x, e.y) <= rangeOf(h, e.x, e.y)) n += foeValue(e);
    for (const b of barracks) if (b.alive && b.side !== h.side && cheb(h.x, h.y, b.x, b.y) <= rangeOf(h, b.x, b.y)) n += 2;
    return n >= AUTO_SKILL_MIN && castSkill(h);
  }
  let best = null, bv = AUTO_SKILL_MIN - 1;
  if (h.type === 'mage') {
    const seen = new Set();
    const pts = [...units.filter(e => e.side !== h.side && e.hp > 0), ...barracks.filter(b => b.alive && b.side !== h.side), ...houses.filter(b => b.hp > 0 && b.side !== h.side)];
    for (const e of pts) for (let dy = -MAGE_BLAST_RADIUS; dy <= MAGE_BLAST_RADIUS; dy++) for (let dx = -MAGE_BLAST_RADIUS; dx <= MAGE_BLAST_RADIUS; dx++) {
      const x = e.x + dx, y = e.y + dy, k = y * COLS + x;
      if (!inBounds(x, y) || seen.has(k) || cheb(h.x, h.y, x, y) > MAGE_BLAST_RANGE) continue;
      seen.add(k);
      const v = blastScore(h, x, y);
      if (v > bv) { bv = v; best = [x, y]; }
    }
  } else if (h.type === 'knight') {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const tx = h.x + dx * KNIGHT_DASH_TILES, ty = h.y + dy * KNIGHT_DASH_TILES, [nx, ny] = dashEnd(h, tx, ty);
      if (nx === h.x && ny === h.y) continue;
      const v = foesNear(h, nx, ny, 1);
      if (v > bv) { bv = v; best = [tx, ty]; }
    }
  }
  return !!best && castSkill(h, best[0], best[1]);
}
