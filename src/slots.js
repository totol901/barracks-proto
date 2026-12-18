'use strict';
// v0.17: random input the player can bend.
//  1) 솥 슬롯: every vat spawn spins a 3x3 board of ingredients; lines mutate the slime (traits + one small stat roll).
//     솥에 넣기: melt one of your houses (and its fields) into the nearest vat to weight its next SLOT_FEED_SPINS spins.
//  2) 영웅 쓸어버리기: enemy slimes come twice as often at half HP; hero basic attacks hit an area.
//  3) 레벨업 3택1: heroes gain XP from kills and pick one of 3 upgrade cards on level-up (auto-pick after LV_AUTO_PICK s).
// Everything is gated by v17 (the self-test's old checks run with it off, so their random sequence is unchanged).
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

const SYMS = {
  villager: { name: L('마을 사람', 'Villager'), icon: '🧑', trait: 'grudge' },
  crop:     { name: L('작물', 'Crop'),   icon: '🌾', trait: 'giant' },
  bone:     { name: L('뼈', 'Bone'),   icon: '🦴', trait: 'split' },
  ember:    { name: L('불씨', 'Ember'),   icon: '🔥', trait: 'fire' },
  ice:      { name: L('얼음', 'Ice'), icon: '❄️', trait: 'ice' },
  coin:     { name: L('금화', 'Coin'),   icon: '💰', trait: 'gold' },
};
const SYM_KEYS = Object.keys(SYMS);
const TRAITS = {
  grudge: { name: L('원한', 'Grudge'), color: '#ff6b8a', icon: '😠', desc: L('피해 +50%', 'Damage +50%') },
  giant:  { name: L('거대', 'Giant'), color: '#8fdc5a', icon: '🌾', desc: 'HP +60%' },
  split:  { name: L('분열', 'Split'), color: '#e8e0c8', icon: '🦴', desc: L('죽으면 작은 슬라임 둘로 갈라짐', 'Splits into two small slimes on death') },
  fire:   { name: L('불', 'Fire'), color: '#ff8a3d', icon: '🔥', desc: L('1초마다 둘레 1칸의 적을 태움', 'Burns adjacent enemies every 1s') },
  ice:    { name: L('얼음', 'Ice'), color: '#8fd8ff', icon: '❄️', desc: L('때린 적을 2초 동안 40% 느리게', 'Hits slow enemies 40% for 2s') },
  gold:   { name: L('황금', 'Golden'), color: '#ffd24a', icon: '💰', desc: L('죽거나 합체하면 골드 +3', '+3 gold on death or merge') },
  jackpot:{ name: L('잭팟', 'Jackpot'), color: '#ffe680', icon: '👑', desc: L('HP 3배', 'HP x3') },
};
const SLOT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const SLOT_ROLL = 0.6, SLOT_SHOW = 1.5;     // seconds the board rolls, then how long it stays up with the result
const SLOT_FEED_SPINS = 10, SLOT_FEED_WEIGHT = 5; // 솥에 넣기: next 10 spins weight that symbol 5:1
const TRAIT_CAP = 3;
const ENEMY_HORDE_SPAWN = 0.5, ENEMY_HORDE_HP = 0.5; // enemy vats: twice as often, half HP
const HERO_CLEAVE = { spear: [1.5, 1], knight: [1.5, 1], archer: [1.5, 0.6], mage: [1.5, 1] }; // radius (tiles, euclid) around the target, damage share
const LV_AUTO_PICK = 5;                     // seconds before a level-up pick chooses for you
const xpNeed = lv => 6 + 5 * (lv - 1);      // kills from run level lv to lv + 1

let v17 = true, lvPick = null, lvQueue = [], lvNoAuto = false;

const traitsOf = u => u.traits || [];
const hasTrait = (u, k) => !!u.traits && u.traits.includes(k);
function addTrait(u, k) { if (!u.traits) u.traits = []; if (!u.traits.includes(k) && u.traits.length < TRAIT_CAP) u.traits.push(k); }

// ---------------- 1) the slot ----------------
function spinBoard(b) {
  if (b.forceGrid) { const grid = b.forceGrid; b.forceGrid = null; return { grid, lines: SLOT_LINES.filter(l => grid[l[0]] === grid[l[1]] && grid[l[1]] === grid[l[2]]) }; } // v0.20 tutorial
  const bias = b.bias && b.bias.n > 0 ? b.bias.sym : null;
  const tot = SYM_KEYS.length - 1 + (bias ? SLOT_FEED_WEIGHT : 1);
  const grid = [];
  for (let i = 0; i < 9; i++) {
    let r = Math.random() * tot, pick = SYM_KEYS[0];
    for (const k of SYM_KEYS) { r -= k === bias ? SLOT_FEED_WEIGHT : 1; if (r < 0) { pick = k; break; } }
    grid.push(pick);
  }
  if (bias) { b.bias.n--; if (b.bias.n <= 0) b.bias = null; }
  const lines = SLOT_LINES.filter(l => grid[l[0]] === grid[l[1]] && grid[l[1]] === grid[l[2]]);
  return { grid, lines };
}
// called from spawn(): u is the fresh slime of vat b
function slotSpawn(b, u) {
  if (b.side === ENEMY) { u.hp *= ENEMY_HORDE_HP; u.peak = u.hp; }
  const { grid, lines } = spinBoard(b);
  const full = grid.every(s => s === grid[0]);
  const jackpot = lines.length >= 3 || full;
  for (const l of lines) addTrait(u, SYMS[grid[l[0]]].trait);
  if (jackpot) { u.traits = [...new Set(['jackpot', ...traitsOf(u)])].slice(0, TRAIT_CAP); if (u.traits.length < TRAIT_CAP) addTrait(u, SYMS[SYM_KEYS[Math.floor(Math.random() * SYM_KEYS.length)]].trait); }
  // one small random stat roll
  const roll = Math.floor(Math.random() * 3), amt = Math.round((Math.random() * 0.5 - 0.2) * 100) / 100; // -20% .. +30%
  u.roll = { k: ['hp', 'dmg', 'spd'][roll], v: amt };
  if (u.roll.k === 'dmg') u.dmgMul = 1 + amt;
  if (u.roll.k === 'spd') u.spdMul = 1 + amt;
  let hpMul = u.roll.k === 'hp' ? 1 + amt : 1;
  if (hasTrait(u, 'giant')) hpMul *= 1.6;
  if (hasTrait(u, 'jackpot')) hpMul *= 3;
  u.hp *= hpMul; u.peak = u.hp;
  const tr = traitsOf(u);
  const label = jackpot ? L('잭팟!', 'JACKPOT!') : tr.length ? tr.map(k => TRAITS[k].name).join('+') + L(' 슬라임', ' slime') : '';
  effects.push({ slot: true, x: b.x, y: b.y, grid, lines, label, jackpot, side: b.side, t: SLOT_ROLL + SLOT_SHOW, max: SLOT_ROLL + SLOT_SHOW, seed: u.id });
  if (jackpot) { effects.push({ burst: true, x: b.x, y: b.y, t: 0.9, max: 0.9, color: '#ffe680', colors: ['#ffe680', '#ff8a3d', '#fff'], n: 20 }); if (b.side === PLAYER) shake(0.25, 4); }
}

// 솥에 넣기: house h (player) melts into the nearest living player vat; its fields go with it
function feedHouse(h) {
  if (!h || h.hp <= 0 || h.side !== PLAYER || gameOver) return false;
  const vats = barracks.filter(b => b.alive && b.side === PLAYER);
  if (!vats.length) return false;
  const v = vats.reduce((a, b) => Math.hypot(b.x - h.x, b.y - h.y) < Math.hypot(a.x - h.x, a.y - h.y) ? b : a);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = h.x + dx, y = h.y + dy, i = y * COLS + x;
    if (inBounds(x, y) && tileKind[i] === FIELD && owner[i] === PLAYER) { tileKind[i] = PLAIN; effects.push({ burst: true, x, y, t: 0.5, max: 0.5, color: '#b07aff', n: 6 }); }
  }
  houses = houses.filter(o => o !== h);
  countTerritory();
  if (v.bias && v.bias.sym === h.sym) v.bias.n += SLOT_FEED_SPINS; else v.bias = { sym: h.sym, n: SLOT_FEED_SPINS };
  effects.push({ x1: h.x, y1: h.y, x2: v.x, y2: v.y, side: PLAYER, t: 0.7, w: 4, color: '#b07aff' });
  effects.push({ burst: true, x: h.x, y: h.y, t: 0.8, max: 0.8, color: '#b07aff', colors: ['#b07aff', '#ffd24a', '#e8d6a8'], n: 16 });
  effects.push({ text: L('솥으로! ', 'Into the pot! ') + SYMS[h.sym].icon + ' x' + v.bias.n, x: v.x, y: v.y, t: 1.6, max: 1.6, color: '#d9a0ff' });
  // card: heroes with 솥 잔치 (and heroes within 2 tiles of them) heal 40%
  for (const c of units) if (c.isHero && c.side === PLAYER && c.hp > 0 && cardN(c, 'feedheal'))
    for (const f of units) if (f.isHero && f.side === PLAYER && f.hp > 0 && cheb(f.x, f.y, c.x, c.y) <= 2) { heal(f, heroMaxHp(f) * 0.4); effects.push({ text: '+HP', x: f.x, y: f.y, t: 0.8, max: 0.8, color: '#9f9', small: true }); }
  shake(0.2, 3);
  notify(L('집 하나를 솥에 넣었습니다. 다음 ' + v.bias.n + '번은 ' + SYMS[h.sym].name + ' 쪽으로', 'A house went into the pot. Next ' + v.bias.n + ' spins lean ' + SYMS[h.sym].name));
  return true;
}

// ---------------- slime traits in play ----------------
const slimeDmgMul = u => (u.dmgMul || 1) * (hasTrait(u, 'grudge') ? 1.5 : 1);
function traitsOnHit(u, t) {
  if (hasTrait(u, 'ice') && !t.isBarracks && !t.isHouse) { t.slowAmt = Math.max(t.slowT > 0 ? t.slowAmt : 0, 0.4); t.slowT = 2; }
}
function updateTraits(dt) {
  for (const u of units) if (u.hp > 0 && hasTrait(u, 'fire')) {
    u.fireT = (u.fireT || 0) - dt;
    if (u.fireT > 0) continue;
    u.fireT = 1;
    let hit = false;
    for (const e of units) if (e.side !== u.side && e.hp > 0 && cheb(e.x, e.y, u.x, u.y) <= 1) { dealDamage(u, e, Math.max(1, u.hp / HP_PER_POWER * 0.4)); hit = true; }
    if (hit) effects.push({ burst: true, x: u.x, y: u.y, t: 0.35, max: 0.35, color: '#ff8a3d', n: 8 });
  }
}
// merge: the keeper keeps every trait (up to TRAIT_CAP); a golden slime pays out when it merges
function mergeTraits(keep, gone) {
  for (const k of traitsOf(gone)) addTrait(keep, k);
  const w = gone.hp / Math.max(1e-6, keep.hp + gone.hp);
  keep.dmgMul = (keep.dmgMul || 1) * (1 - w) + (gone.dmgMul || 1) * w;
  keep.spdMul = (keep.spdMul || 1) * (1 - w) + (gone.spdMul || 1) * w;
  if (hasTrait(gone, 'gold')) payGold(gone.side, 3, gone.x, gone.y);
}
function payGold(side, n, x, y) {
  if (side === PLAYER) gold += n; else egold += n;
  effects.push({ text: '+' + n + '💰', x, y, t: 0.9, max: 0.9, color: '#ffd24a', small: true, rise: 0.5 });
}
// a slime t just died to src (not merged): traits, then hero XP and kill cards
function onSlimeDeath(src, t) {
  effects.push({ burst: true, x: t.x, y: t.y, t: 0.4, max: 0.4, color: SIDE_COLOR[t.side], n: 7 });
  if (hasTrait(t, 'gold')) payGold(t.side, 3, t.x, t.y);
  if (hasTrait(t, 'split') && !t.child) {
    const hp = Math.max(1, Math.max(t.peak || 0, 1) * 0.4);
    const spots = [[0, 0], ...DIRS].map(([dx, dy]) => [t.x + dx, t.y + dy]).filter(([x, y]) => inBounds(x, y) && !barracksAt(x, y) && !tileTaken({ side: t.side }, x, y)).slice(0, 2);
    for (const [x, y] of spots) units.push(makeSlime({ id: nextId++, side: t.side, hp, x, y, moving: null, atkCd: 0.5, home: t.home, mode: 'march', order: null, child: true, traits: traitsOf(t).filter(k => k !== 'split' && k !== 'jackpot') }));
    if (spots.length) effects.push({ text: L('분열!', 'Split!'), x: t.x, y: t.y, t: 0.8, max: 0.8, color: '#e8e0c8', small: true });
  }
  if (src && src.isHero && src.hp > 0) heroKill(src, t);
}

// ---------------- 2) heroes mow hordes ----------------
// extra targets of a hero's basic attack on t: enemy units around t (not t itself)
function cleave(u, t, dmg) {
  if (t.isBarracks || t.isHouse) return;
  const [r0, share] = HERO_CLEAVE[u.type], r = r0 * (1 + 0.5 * cardN(u, 'aoe'));
  let n = 0;
  for (const e of units) if (e !== t && e.side !== u.side && e.hp > 0 && !e.isHero && Math.hypot(e.x - t.x, e.y - t.y) <= r) { dealDamage(u, e, dmg * share); n++; }
  effects.push({ blast: true, x: t.x, y: t.y, r: Math.floor(r), side: u.side, t: 0.25, color: u.side === PLAYER ? '#ffe066' : '#ff9a8a' });
}

// ---------------- 3) level-up cards ----------------
const CARDS = {
  aoe:      { name: L('휘두르기 범위 +50%', 'Swing area +50%'), rare: false },
  atk:      { name: L('공격 속도 +30%', 'Attack speed +30%'), rare: false },
  dmg:      { name: L('공격력 +25%', 'Damage +25%'), rare: false },
  hp:       { name: L('최대 HP +30%', 'Max HP +30%'), rare: false },
  move:     { name: L('이동 속도 +25%', 'Move speed +25%'), rare: false },
  killgold: { name: L('처치 골드 +1', 'Kill gold +1'), rare: false },
  cd:       { name: L('스킬 쿨다운 -30%', 'Skill cooldown -30%'), rare: false },
  leech:    { name: L('흡혈: 준 피해의 10% 회복', 'Lifesteal: heal 10% of damage dealt'), rare: false },
  feedheal: { name: L('솥 잔치: 솥에 넣기 때 이 영웅과 둘레 영웅 HP 40% 회복', 'Cauldron Feast: Melt it down heals this hero and nearby heroes 40% HP'), rare: false },
  raise:    { name: L('처치한 슬라임 20% 확률로 내 편 부활', 'Slain slimes have a 20% chance to rise on your side'), rare: true },
  boom:     { name: L('처치 폭발: 쓰러진 적 둘레에 피해 50%', 'Kill blast: 50% damage around fallen foes'), rare: true },
  range:    { name: L('사거리 +1', 'Range +1'), rare: true },
};
const CARD_KEYS = Object.keys(CARDS);
const cardN = (h, k) => h.cards ? h.cards.reduce((n, c) => n + (c === k), 0) : 0;
const cardMul = (h, k, per) => 1 + per * cardN(h, k);

function heroKill(h, t) {
  const kg = cardN(h, 'killgold');
  if (kg) payGold(h.side, kg, t.x, t.y);
  if (cardN(h, 'raise') && !t.isHero && Math.random() < 0.2 * cardN(h, 'raise') && !tileTaken({ side: h.side }, t.x, t.y)) {
    units.push(makeSlime({ id: nextId++, side: h.side, hp: Math.max(3, (t.peak || 3) * 0.8), x: t.x, y: t.y, moving: null, atkCd: 0.5, home: -1, mode: 'march', order: null, traits: traitsOf(t).filter(k => k !== 'jackpot') }));
    effects.push({ text: L('부활!', 'Risen!'), x: t.x, y: t.y, t: 0.9, max: 0.9, color: '#b07aff', small: true });
  }
  if (cardN(h, 'boom')) {
    const d = heroDmg(h) * 0.5 * cardN(h, 'boom');
    for (const e of units) if (e.side !== h.side && e.hp > 0 && e !== t && cheb(e.x, e.y, t.x, t.y) <= 1) dealDamage(h, e, d);
    effects.push({ blast: true, x: t.x, y: t.y, r: 1, side: h.side, t: 0.3, color: '#ff7a59' });
  }
  h.rlv = h.rlv || 1; h.xp = (h.xp || 0) + (t.isHero ? 5 : 1);
  while (h.xp >= xpNeed(h.rlv)) {
    h.xp -= xpNeed(h.rlv); h.rlv++;
    effects.push({ heroMerge: true, x: h.x, y: h.y, star: 0, t: 0.9, max: 0.9, lvText: L('레벨 ', 'Level ') + h.rlv });
    if (h.side === PLAYER) lvQueue.push({ h, opts: drawCards() }); else takeCard(h, drawCards()[0]);
  }
}
function drawCards() {
  const opts = [];
  while (opts.length < 3) {
    const k = CARD_KEYS[Math.floor(Math.random() * CARD_KEYS.length)];
    if (opts.includes(k) || (CARDS[k].rare && Math.random() < 0.6)) continue;
    opts.push(k);
  }
  return opts;
}
function takeCard(h, k) {
  const before = heroMaxHp(h);
  (h.cards = h.cards || []).push(k);
  if (k === 'hp') h.hp += heroMaxHp(h) - before;
  if (k === 'cd') h.skillCd = Math.min(h.skillCd, heroSkillCd(h));
}
// the pick panel (HTML over the canvas); the game waits while it is open (see main.js frame)
const lvEl = document.createElement('div');
lvEl.id = 'lvpick';
document.body.appendChild(lvEl);
function openNextPick() {
  while (lvQueue.length && (lvQueue[0].h.hp <= 0)) lvQueue.shift();
  if (lvPick || !lvQueue.length || gameOver) return;
  lvPick = lvQueue.shift(); lvPick.at = rt;
  const h = lvPick.h, c = CHARS[h.char];
  lvEl.innerHTML = '<div class="lvh"><b style="color:' + c.color + '">' + c.name + L('</b> 레벨 ' + h.rlv + '! 하나를 고르세요 <span class="lvk">(1, 2, 3 키 또는 클릭)</span></div><div class="lvc">', '</b> Level ' + h.rlv + '! Pick one <span class="lvk">(keys 1, 2, 3 or click)</span></div><div class="lvc">') +
    lvPick.opts.map((k, i) => '<div class="lvcard' + (CARDS[k].rare ? ' rare' : '') + '" data-i="' + i + '"><span class="n">' + (i + 1) + '</span>' + CARDS[k].name + (CARDS[k].rare ? L('<span class="r">희귀</span>', '<span class="r">Rare</span>') : '') + '</div>').join('') +
    '</div><div class="lvt"></div>';
  const r = canvas.getBoundingClientRect();
  lvEl.style.left = (r.left + r.width / 2 - 230) + 'px'; lvEl.style.top = (r.top + r.height * 0.3) + 'px';
  lvEl.style.display = 'block';
}
function choosePick(i) {
  if (!lvPick) return;
  const k = lvPick.opts[i];
  takeCard(lvPick.h, k);
  effects.push({ text: CARDS[k].name, x: lvPick.h.x, y: lvPick.h.y, t: 1.4, max: 1.4, color: '#ffe680', small: true });
  lvPick = null; lvEl.style.display = 'none';
  openNextPick();
}
// once per frame (real time): open queued picks, tick the auto-pick timer
function tickPick() {
  if (!lvPick) { openNextPick(); return; }
  if (gameOver || metaScreen) { lvPick = null; lvQueue = []; lvEl.style.display = 'none'; return; }
  const left = LV_AUTO_PICK - (rt - lvPick.at), tEl = lvEl.querySelector('.lvt');
  if (tEl) tEl.textContent = lvNoAuto ? '' : L(Math.ceil(Math.max(0, left)) + '초 뒤 자동 선택', 'Auto-pick in ' + Math.ceil(Math.max(0, left)) + 's');
  if (!lvNoAuto && left <= 0) choosePick(Math.floor(Math.random() * 3));
}
lvEl.addEventListener('mousedown', e => { const c = e.target.closest('.lvcard'); if (c) { e.preventDefault(); choosePick(+c.dataset.i); } });

// ---------------- house menu (솥에 넣기) ----------------
const hmEl = document.createElement('div');
hmEl.id = 'housemenu';
document.body.appendChild(hmEl);
let hmHouse = null;
function openHouseMenu(h) {
  hmHouse = h;
  const s = SYMS[h.sym];
  hmEl.innerHTML = L('<div><b>내 집</b> 재료: ' + s.icon + ' ' + s.name + '</div><button>솥에 넣기</button><div class="hs">집과 밭이 사라지고, 가장 가까운 솥의 다음 ' + SLOT_FEED_SPINS + '번 돌림이 ' + s.icon + ' ' + s.name + ' 쪽으로 기웁니다 (' + TRAITS[s.trait].name + ' 슬라임).</div>',
    '<div><b>My house</b> Made of: ' + s.icon + ' ' + s.name + '</div><button>Melt it down</button><div class="hs">House and fields vanish; the nearest cauldron\'s next ' + SLOT_FEED_SPINS + ' spins lean ' + s.icon + ' ' + s.name + ' (' + TRAITS[s.trait].name + ' slime).</div>');
  const p = mouseClient || { x: 300, y: 300 };
  hmEl.style.left = (p.x + 10) + 'px'; hmEl.style.top = (p.y + 10) + 'px'; hmEl.style.display = 'block';
}
function closeHouseMenu() { hmHouse = null; hmEl.style.display = 'none'; }
hmEl.addEventListener('mousedown', e => { e.stopPropagation(); if (e.target.tagName === 'BUTTON') { feedHouse(hmHouse); closeHouseMenu(); } });
window.addEventListener('mousedown', e => { if (hmHouse && !hmEl.contains(e.target)) closeHouseMenu(); }, true);

// ---------------- drawing ----------------
// the 3x3 board above a vat: rolls for SLOT_ROLL s, then shows the result with the winning lines
function drawSlot(e) {
  const age = e.max - e.t, rolling = age < SLOT_ROLL, [X, Y] = P(e.x, e.y), cs = 13, w = cs * 3 + 6;
  const x0 = Math.max(4, Math.min(canvas.width - w - 4, X - w / 2)), y0 = Math.max(4, Y - 72);
  ctx.globalAlpha = Math.min(1, e.t * 3);
  ctx.fillStyle = 'rgba(20,14,30,0.9)'; ctx.strokeStyle = e.jackpot && !rolling ? '#ffe680' : e.side === PLAYER ? '#7fb4ff' : '#ff8a8a'; ctx.lineWidth = e.jackpot && !rolling ? 2.5 : 1.5;
  roundRectPath(x0, y0, w, w, 4); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1;
  ctx.font = '10px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < 9; i++) {
    const col = i % 3, row = (i / 3) | 0, stop = SLOT_ROLL * (0.4 + 0.2 * col); // reels stop left to right
    const k = age < stop ? SYM_KEYS[(Math.floor(rt * 20) + i * 7 + e.seed * 3) % SYM_KEYS.length] : e.grid[i];
    ctx.fillText(SYMS[k].icon, x0 + 3 + col * cs + cs / 2, y0 + 3 + row * cs + cs / 2 + 1);
  }
  if (!rolling) {
    ctx.strokeStyle = '#ffe680'; ctx.lineWidth = 2;
    for (const l of e.lines) {
      const c = i => [x0 + 3 + (i % 3) * cs + cs / 2, y0 + 3 + ((i / 3) | 0) * cs + cs / 2];
      ctx.beginPath(); ctx.moveTo(...c(l[0])); ctx.lineTo(...c(l[2])); ctx.stroke();
    }
    ctx.lineWidth = 1;
    if (e.label) {
      ctx.font = 'bold ' + (e.jackpot ? 13 : 11) + 'px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.fillStyle = e.jackpot ? '#ffe680' : '#fff';
      ctx.strokeText(e.label, x0 + w / 2, y0 - 8); ctx.fillText(e.label, x0 + w / 2, y0 - 8); ctx.lineWidth = 1;
    }
  }
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
}
// trait marks on a slime: a coloured ring under it and small icons above its HP bar
function drawTraits(u, X, base, top) {
  const tr = traitsOf(u);
  if (!tr.length) return;
  ctx.strokeStyle = TRAITS[tr[0]].color; ctx.lineWidth = hasTrait(u, 'jackpot') ? 3 : 2;
  ctx.beginPath(); ctx.ellipse(X, base + 1, slimeRadius(u.hp) * 1.15, slimeRadius(u.hp) * 0.4, 0, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
  ctx.font = '11px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  tr.forEach((k, i) => ctx.fillText(TRAITS[k].icon, X + (i - (tr.length - 1) / 2) * 12, top - 8));
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
}
const traitTip = u => traitsOf(u).length || u.roll ? '\n' + traitsOf(u).map(k => '<b style="color:' + TRAITS[k].color + '">' + TRAITS[k].icon + ' ' + TRAITS[k].name + '</b>: ' + TRAITS[k].desc).join('\n') +
  (u.roll ? (traitsOf(u).length ? '\n' : '') + L('솥 운: ', 'Pot luck: ') + L({ hp: 'HP', dmg: '피해', spd: '속도' }, { hp: 'HP', dmg: 'Damage', spd: 'Speed' })[u.roll.k] + ' ' + (u.roll.v >= 0 ? '+' : '') + Math.round(u.roll.v * 100) + '%' : '') : '';
const heroCardTip = h => L('\n레벨 ', '\nLevel ') + (h.rlv || 1) + L(' (처치 ', ' (kills ') + (h.xp || 0) + ' / ' + xpNeed(h.rlv || 1) + ')' + (h.cards && h.cards.length ? L('\n<b style="color:#ffe680">카드</b>: ', '\n<b style="color:#ffe680">Cards</b>: ') + h.cards.map(k => CARDS[k].name).join(', ') : '');
