'use strict';
// v0.17: random input the player can bend.
//  1) 솥 슬롯: every vat spawn spins a 3x3 board of ingredients; lines mutate the slime (traits + one small stat roll).
//     솥에 넣기: melt one of your houses (and its fields) into the nearest vat to weight its next SLOT_FEED_SPINS spins.
//  2) 영웅 쓸어버리기: enemy slimes come twice as often at half HP; hero basic attacks hit an area.
//  3) 레벨업 3택1: heroes gain XP from kills and queue a level-up (v0.26: badge on the shop bar, no pause);
//     opening one rolls 3 cards and shows a compact picker above the shop while the battle keeps running.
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
const xpNeed = lv => 3 + 2 * (lv - 1);      // v0.23: kills from run level lv to lv + 1 (first card after 3 kills)
// ---- v0.23: sweeping and mutation juice ----
const MUT_FORCE = 0.25, JACKPOT_FORCE = 0.03; // a spin with no line gets a forced line this often (about 1 in 3 spawns mutate); a forced full board this often
const MUT_HP = 1.25, MUT_DMG = 1.2;         // every trait a slime carries: HP and damage x this (mutants are visibly stronger)
const WAVE_FIRST = 7, WAVE_EVERY = 14;      // enemy horde waves: seconds to the first, then between waves
const waveSize = (t, n) => Math.min(16, 5 + Math.min(6, t) + Math.max(0, n - 3), 1 + 2 * n); // slimes per enemy cauldron per wave (tier 1: 6); v0.28.2: the first waves ramp in (3, 5, 7..)
const WAVE_HP = 1.5;                        // a wave slime's HP: one hero hit pops it
const COMBO_TIME = 2.0;                     // seconds a combo stays alive without a new hero kill
let comebackSide = -1; // v0.29: the side behind on the army bar (-1: none)
let waveT = WAVE_FIRST, waveN = 0, combo = { n: 0, t: 0, pop: 0 }, swingKills = 0, swingHalf = 0, banners = [];

let v17 = true, lvPick = null, lvQueue = [];

const traitsOf = u => u.traits || [];
const hasTrait = (u, k) => !!u.traits && u.traits.includes(k);
function addTrait(u, k) { if (!u.traits) u.traits = []; if (!u.traits.includes(k) && u.traits.length < TRAIT_CAP) u.traits.push(k); }

// ---------------- 1) the slot ----------------
function spinBoard(b) {
  if (b.forceGrid) { const grid = b.forceGrid; b.forceGrid = null; return { grid, lines: SLOT_LINES.filter(l => grid[l[0]] === grid[l[1]] && grid[l[1]] === grid[l[2]]) }; } // v0.20 tutorial
  const bias = b.bias && b.bias.n > 0 ? b.bias.sym : null;
  let tot = 0; for (const k of SYM_KEYS) tot += symWeight(b, k, bias); // v0.28: melted mutant houses stay as ingredients
  const grid = [];
  for (let i = 0; i < 9; i++) {
    let r = Math.random() * tot, pick = SYM_KEYS[0];
    for (const k of SYM_KEYS) { r -= symWeight(b, k, bias); if (r < 0) { pick = k; break; } }
    grid.push(pick);
  }
  if (bias) { b.bias.n--; if (b.bias.n <= 0) b.bias = null; }
  let lines = SLOT_LINES.filter(l => grid[l[0]] === grid[l[1]] && grid[l[1]] === grid[l[2]]);
  if (v17 && !lines.length) { // v0.23: more mutants, and the odd jackpot
    const r = Math.random();
    if (r < JACKPOT_FORCE) grid.fill(grid[4]);
    else if (r < MUT_FORCE) { const l = SLOT_LINES[Math.floor(Math.random() * SLOT_LINES.length)], s = bias && Math.random() < 0.6 ? bias : grid[l[1]]; for (const i of l) grid[i] = s; }
    lines = SLOT_LINES.filter(l => grid[l[0]] === grid[l[1]] && grid[l[1]] === grid[l[2]]);
  }
  return { grid, lines };
}
// called from spawn(): u is the fresh slime of vat b
function slotSpawn(b, u) {
  if (b.side === ENEMY) { u.hp *= ENEMY_HORDE_HP; u.peak = u.hp; }
  const { grid, lines } = spinBoard(b);
  const full = grid.every(s => s === grid[0]);
  const jackpot = lines.length >= 3 || full;
  for (const l of lines) addTrait(u, SYMS[grid[l[0]]].trait);
  takeMeltTrait(b, u); // v0.28
  if (jackpot) { u.traits = [...new Set(['jackpot', ...traitsOf(u)])].slice(0, TRAIT_CAP); if (u.traits.length < TRAIT_CAP) addTrait(u, SYMS[SYM_KEYS[Math.floor(Math.random() * SYM_KEYS.length)]].trait); }
  // one small random stat roll
  const roll = Math.floor(Math.random() * 3), amt = Math.round((Math.random() * 0.5 - 0.2) * 100) / 100; // -20% .. +30%
  u.roll = { k: ['hp', 'dmg', 'spd'][roll], v: amt };
  if (u.roll.k === 'dmg') u.dmgMul = 1 + amt;
  if (u.roll.k === 'spd') u.spdMul = 1 + amt;
  let hpMul = u.roll.k === 'hp' ? 1 + amt : 1;
  if (hasTrait(u, 'giant')) hpMul *= 1.6;
  if (hasTrait(u, 'jackpot')) { hpMul *= 3; u.dmgMul = (u.dmgMul || 1) * 1.5; }
  hpMul *= Math.pow(MUT_HP, traitsOf(u).length);
  u.hp *= hpMul; u.peak = u.hp;
  const tr = traitsOf(u);
  const label = jackpot ? L('잭팟!', 'JACKPOT!') : tr.length ? tr.map(k => TRAITS[k].name).join('+') + L(' 슬라임', ' slime') : '';
  effects.push({ slot: true, x: b.x, y: b.y, grid, lines, label, jackpot, side: b.side, t: SLOT_ROLL + SLOT_SHOW, max: SLOT_ROLL + SLOT_SHOW, seed: u.id });
  if (jackpot) {
    effects.push({ burst: true, x: b.x, y: b.y, t: 1.2, max: 1.2, color: '#ffe680', colors: ['#ffe680', '#ff8a3d', '#fff', '#ff6bd6', '#7ef0ff'], n: 36 });
    effects.push({ fountain: true, x: b.x, y: b.y, t: 1.4, max: 1.4, n: 24, seed: u.id });
    if (b.side === PLAYER) { flashT = 0.3; shake(0.7, 10); } else shake(0.5, 6);
    banner(b.side === PLAYER ? L('잭팟! 👑 괴물 슬라임 탄생', 'JACKPOT! 👑 A monster slime is born') : L('적 잭팟! 👑 조심하세요', 'Enemy JACKPOT! 👑 Watch out'), b.side === PLAYER ? '#ffe680' : '#ff8a8a', 2.2, 30);
  } else if (tr.length >= 2) effects.push({ burst: true, x: b.x, y: b.y, t: 0.7, max: 0.7, color: TRAITS[tr[0]].color, colors: tr.map(k => TRAITS[k].color), n: 16 });
  if (tr.length) { // v0.25: every mutant birth pops
    effects.push({ pop: true, x: b.x, y: b.y, side: b.side, t: 0.5, max: 0.5, color: TRAITS[tr[0]].color });
  }
}
// v0.23: a quick mutation roll without a board (wave slimes): same odds as a spin, no slot panel
function quickMutate(u) {
  const r = Math.random();
  if (r < JACKPOT_FORCE * 0.5) { u.traits = ['jackpot']; addTrait(u, SYMS[SYM_KEYS[Math.floor(Math.random() * SYM_KEYS.length)]].trait); }
  else if (r < 0.3) { addTrait(u, SYMS[SYM_KEYS[Math.floor(Math.random() * SYM_KEYS.length)]].trait); if (Math.random() < 0.25) addTrait(u, SYMS[SYM_KEYS[Math.floor(Math.random() * SYM_KEYS.length)]].trait); }
  if (!traitsOf(u).length) return;
  let hpMul = Math.pow(MUT_HP, traitsOf(u).length) * (hasTrait(u, 'giant') ? 1.6 : 1) * (hasTrait(u, 'jackpot') ? 3 : 1);
  if (hasTrait(u, 'jackpot')) u.dmgMul = 1.5;
  u.hp *= hpMul; u.peak = u.hp;
}
// v0.23: enemy horde waves. Every WAVE_EVERY s each enemy cauldron spills a crowd of weak slimes around itself. Wave slimes
// never merge (they stay a horde for heroes to sweep) and a third of them are mutants.
function updateWaves(dt) {
  if (tut) return;
  waveT -= dt;
  if (waveT > 0) return;
  waveT = WAVE_EVERY; waveN++;
  let n = 0;
  for (const b of barracks) if (b.alive && b.side === ENEMY) {
    const spots = [];
    for (let r = 1; r <= 2 && spots.length < waveSize(runTier, waveN); r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = b.x + dx, y = b.y + dy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) === r && inBounds(x, y) && !barracksAt(x, y) && !tileTaken({ side: ENEMY }, x, y)) spots.push([x, y]);
    }
    for (const [x, y] of spots.slice(0, waveSize(runTier, waveN))) {
      const u = makeSlime({ id: nextId++, side: ENEMY, hp: WAVE_HP * (1 + 0.15 * waveN) + tierEnemyPower(runTier), x, y, moving: null, atkCd: 0.5 + Math.random(), home: b.id, mode: 'march', order: null, horde: true });
      quickMutate(u); units.push(u); n++;
      effects.push({ burst: true, x, y, t: 0.4, max: 0.4, color: traitsOf(u).length ? TRAITS[traitsOf(u)[0]].color : SIDE_COLOR[ENEMY], n: 6 });
    }
  }
  if (n) { banner(L(waveN + '번째 물결! 슬라임 ' + n + '마리', 'Wave ' + waveN + '! ' + n + ' slimes'), '#ff9a8a', 1.6, 22); shake(0.2, 2); }
}
// a big line of text in the middle of the screen (screen space; drawn by drawJuice)
function banner(text, color, t, size) { banners.push({ text, color, t, max: t, size: size || 24 }); if (banners.length > 3) banners.shift(); }
// v0.23: one hero swing just ended with swingKills kills (from attack())
function swingDone(h, t) {
  const k = swingKills, paid = k - swingHalf; swingKills = swingHalf = 0;
  if (h.side !== PLAYER || k < 2) return;
  shake(0.12 + 0.02 * Math.min(k, 10), Math.min(6, 1.5 + k * 0.6)); // v0.25: light
  effects.push({ fountain: true, x: t.x, y: t.y, t: 1.1, max: 1.1, n: Math.min(30, 4 * k), seed: h.id + (fxSeq++) });
  // v0.25: a big kill count over the sweep, with the gold it paid (kill gold of the swing plus the sweep bonus)
  let g = h.swingGold || 0; h.swingGold = 0;
  if (paid >= 3) g += earn(PLAYER, Math.floor(paid / 3), pidOf(h));
  effects.push({ bigNum: '\u00D7' + k, gold: g, x: t.x, y: t.y, t: 1.1, max: 1.1, size: Math.min(44, 22 + k * 2) });
  if (k >= 5) flashT = Math.max(flashT, 0.12);
}
function juiceTick(dt) { if (combo.t > 0) { combo.t -= dt; if (combo.t <= 0) combo.n = 0; } combo.pop = Math.max(0, combo.pop - dt); for (const b of banners) b.t -= dt; banners = banners.filter(b => b.t > 0); }

// 솥에 넣기: house h (player) melts into the nearest living player vat; its fields go with it
function feedHouse(h) {
  if (!h || h.hp <= 0 || !mine(h) || gameOver) return false;
  const vats = barracks.filter(b => b.alive && b.side === PLAYER && (!coop || b.pid === curP)).length ? barracks.filter(b => b.alive && b.side === PLAYER && (!coop || b.pid === curP)) : barracks.filter(b => b.alive && b.side === PLAYER); // v0.32: into my own cauldron
  if (!vats.length) return false;
  const v = vats.reduce((a, b) => Math.hypot(b.x - h.x, b.y - h.y) < Math.hypot(a.x - h.x, a.y - h.y) ? b : a);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const x = h.x + dx, y = h.y + dy, i = y * COLS + x;
    if (inBounds(x, y) && tileKind[i] === FIELD && owner[i] === PLAYER) { tileKind[i] = PLAIN; effects.push({ burst: true, x, y, t: 0.5, max: 0.5, color: '#b07aff', n: 6 }); }
  }
  houses = houses.filter(o => o !== h);
  countTerritory(); eventsMelted(h); // v0.33
  if (v.bias && v.bias.sym === h.sym) v.bias.n += SLOT_FEED_SPINS; else v.bias = { sym: h.sym, n: SLOT_FEED_SPINS };
  if (h.mut) { // v0.28: the next slime carries its trait; its ingredient stays in this 솥 for the battle
    (v.mutQ = v.mutQ || []).push(hmutTrait(h.mut)); v.ingr = v.ingr || {}; v.ingr[h.sym] = (v.ingr[h.sym] || 0) + 1;
    const tr = TRAITS[hmutTrait(h.mut)];
    effects.push({ text: HMUT[h.mut].icon + ' → ' + tr.icon + ' ' + tr.name + L(' 확정!', ' locked in!'), x: v.x, y: v.y - 0.7, t: 1.8, max: 1.8, color: HMUT[h.mut].color });
  }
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

// ---------------- v0.28: mutant houses (돌연변이 집) ----------------
// A fresh house is sometimes a mutant (both sides). It works while it stands; melting it guarantees the next slime of that
// 솥 carries its trait and leaves its ingredient in the 솥 for the rest of the battle (every later spin leans that way).
// 2+ mutant houses of one type within VILLAGE_RADIUS strengthen each other (HMUT_SYN per extra one, up to HMUT_SYN_MAX extras).
const HMUT_CHANCE = 0.2, HMUT_RANGE = 2, HMUT_SYN = 0.5, HMUT_SYN_MAX = 2;
const FORGE_DMG = 0.3, CHAPEL_HEAL = 1.2, POWDER_DMG = 25, BREWERY_GOLD = 1, ORPHAN_EVERY = 12, HMUT_INGR_WEIGHT = 1;
const HMUT = {
  forge:     { name: L('대장간', 'Forge'), icon: '⚒️', color: '#ff9a4a', sym: 'villager',
               desc: p => L('둘레 ' + HMUT_RANGE + '칸의 내 슬라임 피해 +' + Math.round(FORGE_DMG * p * 100) + '%', 'Own slimes within ' + HMUT_RANGE + ' tiles deal +' + Math.round(FORGE_DMG * p * 100) + '% damage') },
  chapel:    { name: L('교회', 'Chapel'), icon: '⛪', color: '#fff0a0', sym: 'crop',
               desc: p => L('둘레 ' + HMUT_RANGE + '칸의 내 유닛 초당 HP +' + fmt1(CHAPEL_HEAL * p), 'Heals own units within ' + HMUT_RANGE + ' tiles ' + fmt1(CHAPEL_HEAL * p) + ' HP/s') },
  powder:    { name: L('화약고', 'Powder house'), icon: '💣', color: '#ff5a3a', sym: 'ember',
               desc: p => L('부서지면 폭발: 둘레 ' + HMUT_RANGE + '칸의 적에게 ' + Math.round(POWDER_DMG * p) + ' 피해', 'Explodes when destroyed: ' + Math.round(POWDER_DMG * p) + ' damage to enemies within ' + HMUT_RANGE + ' tiles') },
  brewery:   { name: L('양조장', 'Brewery'), icon: '🍺', color: '#e8b84a', sym: 'coin',
               desc: p => L('2초마다 골드 +' + Math.round(BREWERY_GOLD * p) + ' (영지 수입 상한과 유지비 적용)', '+' + Math.round(BREWERY_GOLD * p) + ' gold every 2 s (estate cap and upkeep apply)') },
  orphanage: { name: L('고아원', 'Orphanage'), icon: '🍼', color: '#ffb0e0', sym: 'bone',
               desc: p => L(fmt1(ORPHAN_EVERY / p) + '초마다 공짜 작은 슬라임', 'A free small slime every ' + fmt1(ORPHAN_EVERY / p) + ' s') },
};
const HMUT_KEYS = Object.keys(HMUT);
function fmt1(v) { return String(Math.round(v * 10) / 10); }
const hmutTrait = k => SYMS[HMUT[k].sym].trait;
// same-type mutant houses of the side near h, and the effect multiplier they give
const hmutKin = h => houses.filter(o => o !== h && o.hp > 0 && o.mut === h.mut && o.side === h.side && cheb(o.x, o.y, h.x, h.y) <= VILLAGE_RADIUS);
const hmutPower = h => 1 + HMUT_SYN * Math.min(HMUT_SYN_MAX, hmutKin(h).length);
// called from makeHouse
function rollHouseMut(h) {
  if (tut || Math.random() >= HMUT_CHANCE) return;
  h.mut = HMUT_KEYS[Math.floor(Math.random() * HMUT_KEYS.length)];
  h.sym = HMUT[h.mut].sym; h.orphT = ORPHAN_EVERY;
  const m = HMUT[h.mut];
  effects.push({ burst: true, x: h.x, y: h.y, t: 0.9, max: 0.9, color: m.color, colors: [m.color, '#fff', '#b07aff'], n: 18 });
  effects.push({ pop: true, x: h.x, y: h.y, side: h.side, t: 0.5, max: 0.5, color: m.color });
  effects.push({ text: L('돌연변이 집! ', 'Mutant house! ') + m.icon + ' ' + m.name, x: h.x, y: h.y - 0.6, t: 1.8, max: 1.8, color: m.color });
  if (hmutKin(h).length) effects.push({ text: L('연결! 효과 x', 'Linked! effect x') + hmutPower(h), x: h.x, y: h.y + 0.4, t: 1.6, max: 1.6, color: '#fff', small: true });
}
// house gold of one house (incomeParts and goldTickFx): breweries add theirs inside the estate cap
const houseGold = h => HOUSE_GOLD + (inVillage(h) ? VILLAGE_GOLD : 0) + (h.mut === 'brewery' ? Math.round(BREWERY_GOLD * hmutPower(h)) : 0);
let hmutT = 0;
// forge buffs (refreshed 4x a second), chapel heals, orphanage slimes
function updateMutHouses(dt) {
  const ms = houses.filter(h => h.mut && h.hp > 0);
  hmutT -= dt;
  if (hmutT <= 0) {
    hmutT = 0.25;
    for (const u of units) u.forgeMul = 1;
    for (const h of ms) if (h.mut === 'forge') { const m = 1 + FORGE_DMG * hmutPower(h);
      for (const u of units) if (!u.isHero && u.side === h.side && u.hp > 0 && cheb(u.x, u.y, h.x, h.y) <= HMUT_RANGE && m > u.forgeMul) u.forgeMul = m; }
  }
  for (const h of ms) {
    if (h.mut === 'chapel') { const a = CHAPEL_HEAL * hmutPower(h) * dt;
      for (const u of units) if (u.side === h.side && u.hp > 0 && cheb(u.x, u.y, h.x, h.y) <= HMUT_RANGE) heal(u, a); }
    else if (h.mut === 'orphanage' && !(musou && h.side === PLAYER) && (h.orphT -= dt * hmutPower(h)) <= 0) {
      if (tileTaken({ side: h.side }, h.x, h.y)) { h.orphT = 0; continue; }
      h.orphT = ORPHAN_EVERY;
      units.push(makeSlime({ id: nextId++, side: h.side, hp: HOUSE_SPAWN_POWER * HP_PER_POWER, x: h.x, y: h.y, moving: null, atkCd: 0, home: -1, house: h.id, mode: 'march', order: null }));
      effects.push({ text: HMUT.orphanage.icon, x: h.x, y: h.y, t: 0.8, max: 0.8, color: HMUT.orphanage.color, small: true, rise: 0.4 });
    }
  }
}
// called from removeDeadHouses for a house that was destroyed (not melted)
function mutHouseFalls(h) {
  if (h.mut !== 'powder') return;
  const d = POWDER_DMG * hmutPower(h);
  for (const e of units) if (e.side !== h.side && e.hp > 0 && cheb(e.x, e.y, h.x, h.y) <= HMUT_RANGE) dealDamage(h, e, d);
  effects.push({ burst: true, x: h.x, y: h.y, t: 0.9, max: 0.9, color: '#ff5a3a', colors: ['#ff5a3a', '#ffd24a', '#fff', '#555'], n: 30 });
  effects.push({ text: L('펑! 화약고', 'BOOM! Powder house'), x: h.x, y: h.y, t: 1.2, max: 1.2, color: '#ff8a5a' });
  shake(0.3, h.side === PLAYER ? 4 : 6);
}
// called from slotSpawn: a melted mutant house's trait rides on the next slime of that 솥
function takeMeltTrait(b, u) { if (b.mutQ && b.mutQ.length) addTrait(u, b.mutQ.shift()); }
// slot weight of symbol k at vat b (bias from 솥에 넣기 plus the battle's remembered ingredients)
const symWeight = (b, k, bias) => (k === bias ? SLOT_FEED_WEIGHT : 1) + (b.ingr && b.ingr[k] ? b.ingr[k] * HMUT_INGR_WEIGHT : 0);
// the synergy links and the mutant look of a house (drawn after the dimmed house body)
function drawMutHouse(h, X, Y) {
  const m = HMUT[h.mut], p = hmutPower(h), pulse = 0.5 + 0.5 * Math.sin(time * 4 + h.id);
  for (const o of hmutKin(h)) if (o.id > h.id) { // link to each same-type neighbour once
    const [X2, Y2] = P(o.x, o.y);
    ctx.save(); ctx.strokeStyle = m.color; ctx.globalAlpha = 0.35 + 0.3 * pulse; ctx.lineWidth = 2; ctx.setLineDash([4, 4]); ctx.lineDashOffset = -time * 12;
    ctx.beginPath(); ctx.moveTo(X, Y + 4); ctx.lineTo(X2, Y2 - 5); ctx.stroke(); ctx.restore();
  }
  ctx.save(); ctx.strokeStyle = m.color; ctx.globalAlpha = 0.55 + 0.35 * pulse; ctx.lineWidth = p > 1 ? 3 : 2;
  ctx.beginPath(); ctx.ellipse(X, Y + 12, 17 + 2 * pulse, 5 + pulse, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  ctx.font = '12px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(m.icon, X, Y - 21);
  const name = m.name + (p > 1 ? ' x' + p : '');
  ctx.font = 'bold 9px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  const w = ctx.measureText(name).width + 6;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(X - w / 2, Y - 37, w, 11);
  ctx.fillStyle = m.color; ctx.fillText(name, X, Y - 31);
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
}
// tooltip / menu lines for a mutant house
function mutHouseTip(h) {
  const m = HMUT[h.mut], p = hmutPower(h), tr = TRAITS[hmutTrait(h.mut)];
  return '\n<b style="color:' + m.color + '">' + m.icon + L(' 돌연변이 집: ', ' Mutant house: ') + m.name + '</b>' + (p > 1 ? L(' (연결 x' + p + ')', ' (linked x' + p + ')') : '') +
    '\n' + L('남기면: ', 'Keep: ') + m.desc(p) +
    '\n' + L('녹이면: 다음 슬라임이 ', 'Melt: the next slime is sure to be ') + '<b style="color:' + tr.color + '">' + tr.icon + ' ' + tr.name + '</b>' + L(' 확정, 이 전투 동안 솥 재료로 남음', ', and it stays a cauldron ingredient this battle') +
    L('\n같은 종류 ' + (VILLAGE_RADIUS) + '칸 안 2채부터 서로 강해짐 (+' + HMUT_SYN * 100 + '%씩, 최대 x' + (1 + HMUT_SYN * HMUT_SYN_MAX) + ')', '\n2+ of a kind within ' + VILLAGE_RADIUS + ' tiles boost each other (+' + HMUT_SYN * 100 + '% each, up to x' + (1 + HMUT_SYN * HMUT_SYN_MAX) + ')');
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
    for (const e of units) if (e.side !== u.side && e.hp > 0 && cheb(e.x, e.y, u.x, u.y) <= 1) { dealDamage(u, e, u.isHero ? heroDmg(u) * 0.5 : Math.max(1, u.hp / HP_PER_POWER * 0.4)); hit = true; }
    if (hit) effects.push({ burst: true, x: u.x, y: u.y, t: 0.35, max: 0.35, color: '#ff8a3d', n: 8 });
  }
}
// merge: the keeper keeps every trait (up to TRAIT_CAP); a golden slime pays out when it merges
function mergeTraits(keep, gone) {
  for (const k of traitsOf(gone)) addTrait(keep, k);
  const w = gone.hp / Math.max(1e-6, keep.hp + gone.hp);
  keep.dmgMul = (keep.dmgMul || 1) * (1 - w) + (gone.dmgMul || 1) * w;
  keep.spdMul = (keep.spdMul || 1) * (1 - w) + (gone.spdMul || 1) * w;
  if (hasTrait(gone, 'gold')) payGold(gone.side, 3, gone.x, gone.y, pidOf(gone));
}
function payGold(side, n, x, y, pid = curP) {
  n = earn(side, n, pid); if (n <= 0) return; // v0.24 upkeep
  effects.push({ text: '+' + n + '💰', x, y, t: 1.1, max: 1.1, color: '#ffd24a', rise: 0.5 }); // v0.25: full size so income sources show
}
// a slime t just died to src (not merged): traits, then hero XP and kill cards
function onSlimeDeath(src, t) {
  if (t.rebel && src) rebelDown(src, t); // v0.33
  effects.push({ burst: true, x: t.x, y: t.y, t: 0.4, max: 0.4, color: SIDE_COLOR[t.side], n: 7 });
  if (hasTrait(t, 'gold')) payGold(t.side, 3, t.x, t.y, pidOf(t));
  const mud = landSplits(t); // v0.35 the fen: every enemy slime splits
  if ((mud || hasTrait(t, 'split')) && !t.child) {
    const hp = Math.max(1, Math.max(t.peak || 0, 1) * 0.4);
    const spots = [[0, 0], ...DIRS].map(([dx, dy]) => [t.x + dx, t.y + dy]).filter(([x, y]) => inBounds(x, y) && !barracksAt(x, y) && !tileTaken({ side: t.side }, x, y)).slice(0, 2);
    for (const [x, y] of spots) units.push(makeSlime({ id: nextId++, side: t.side, hp, x, y, moving: null, atkCd: 0.5, home: t.home, mode: 'march', order: null, child: true, traits: traitsOf(t).filter(k => k !== 'split' && k !== 'jackpot' && !(mud && k === 'gold')), ...(mud ? { mud: time, horde: t.horde } : {}) }));
    if (spots.length) effects.push({ text: L('분열!', 'Split!'), x: t.x, y: t.y, t: 0.8, max: 0.8, color: '#e8e0c8', small: true });
  }
  if (src && src.isHero && src.hp > 0) heroKill(src, t);
}

// ---------------- 2) heroes mow hordes ----------------
// extra targets of a hero's basic attack on t: enemy units around t (not t itself)
function cleave(u, t, dmg) {
  if (t.isBarracks || t.isHouse) return;
  const [r0, share0] = HERO_CLEAVE[u.type], share = deckOn() && u.side === PLAYER && u.type === 'archer' && PS[coop ? pidOf(u) : curP].synN.archer >= 3 ? 1 : share0, r = r0 * (1 + 0.5 * cardN(u, 'aoe') + (u.isHero && hasTrait(u, 'split') ? 0.5 : 0));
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
  const half = t.mud !== undefined; // v0.35 a half of a fen slime: counts for the combo on screen, gives no gold, XP or streak-chest progress
  if (h.side === PLAYER && !t.isHero) { if (!combo.n) combo.half = 0; if (half) { swingHalf++; combo.half++; } swingKills++; combo.n++; combo.t = COMBO_TIME; combo.pop = 0.25; }
  const kg = cardN(h, 'killgold') + (h.side === PLAYER && hasTrait(h, 'gold') ? 1 : 0);
  if (kg && !half) payGold(h.side, kg, t.x, t.y, pidOf(h));
  if (cardN(h, 'raise') && !t.isHero && Math.random() < 0.2 * cardN(h, 'raise') && !tileTaken({ side: h.side }, t.x, t.y)) {
    units.push(makeSlime({ id: nextId++, side: h.side, hp: Math.max(3, (t.peak || 3) * 0.8), x: t.x, y: t.y, moving: null, atkCd: 0.5, home: -1, mode: 'march', order: null, traits: traitsOf(t).filter(k => k !== 'jackpot') }));
    effects.push({ text: L('부활!', 'Risen!'), x: t.x, y: t.y, t: 0.9, max: 0.9, color: '#b07aff', small: true });
  }
  if (cardN(h, 'boom')) {
    const d = heroDmg(h) * 0.5 * cardN(h, 'boom');
    for (const e of units) if (e.side !== h.side && e.hp > 0 && e !== t && cheb(e.x, e.y, t.x, t.y) <= 1) dealDamage(h, e, d);
    effects.push({ blast: true, x: t.x, y: t.y, r: 1, side: h.side, t: 0.3, color: '#ff7a59' });
  }
  h.rlv = h.rlv || 1; h.xp = (h.xp || 0) + (t.isHero ? 5 : half ? 0 : 1);
  while (h.xp >= xpNeed(h.rlv)) {
    h.xp -= xpNeed(h.rlv); h.rlv++;
    effects.push({ heroMerge: true, x: h.x, y: h.y, star: 0, t: 0.9, max: 0.9, lvText: L('레벨 ', 'Level ') + h.rlv });
    if (h.side === PLAYER) { if (deckOn()) { if (!coop || pidOf(h) === 0) epiNote(h); } else lvQueue.push({ h }); } else takeCard(h, drawCards()[0]); // v0.31.1: mine level up silently, epiphany after the battle
  }
}
function drawCards() {
  const opts = [];
  while (opts.length < 3) {
    const k = CARD_KEYS[Math.floor(Math.random() * CARD_KEYS.length)];
    if (opts.includes(k) || (CARDS[k].rare && Math.random() < 0.6) || (musou && k === 'raise')) continue; // v0.30.1 무쌍: no slimes of mine
    opts.push(k);
  }
  return opts;
}
function takeCard(h, k) {
  if (k && typeof k === 'object') return epiApply(h, k); // v0.31 epiphany (lvOpts gives my heroes epiphany options)
  const before = heroMaxHp(h);
  (h.cards = h.cards || []).push(k);
  if (k === 'hp') h.hp += heroMaxHp(h) - before;
  if (k === 'cd') h.skillCd = Math.min(h.skillCd, heroSkillCd(h));
}
// v0.26.1: pending level-ups wait in lvQueue; while any is pending the 3-card row is always shown above the shop (never holds the battle)
const lvEl = document.createElement('div');
lvEl.id = 'lvpick';
document.body.appendChild(lvEl);
const LV_PICK_TIME = 3; // v0.27.1: seconds a shown row waits before it picks at random (paused game: the timer waits too)
const LV_KEYS = ['Z', 'X', 'C']; // 1-5 buy shop cards, Q is the skill
const lvPending = () => { lvQueue = lvQueue.filter(q => q.h.hp > 0); return lvQueue.length + (lvPick ? 1 : 0); };
function openNextPick() {
  lvPending();
  if (lvPick || !lvQueue.length || gameOver) return;
  lvPick = lvQueue.shift();
  if (!lvPick.opts) lvPick.opts = lvOpts(lvPick.h); // the cards are rolled when the level-up is shown (v0.31: 2 epiphany upgrades)
  lvPick.left = LV_PICK_TIME;
  const h = lvPick.h, c = CHARS[h.char];
  if (typeof lvPick.opts[0] === 'object') lvEl.innerHTML = epiHtml(h, lvPick.opts); else lvEl.innerHTML = '<div class="lvh"><b style="color:' + c.color + '">' + c.name + '</b> ' + L('레벨 ', 'level ') + h.rlv + ' <span class="lvm"></span></div><div class="lvc">' +
    lvPick.opts.map((k, i) => '<div class="lvcard' + (CARDS[k].rare ? ' rare' : '') + '" data-i="' + i + '"><span class="n">' + LV_KEYS[i] + '</span>' + CARDS[k].name + (CARDS[k].rare ? L('<span class="r">희귀</span>', '<span class="r">Rare</span>') : '') + '</div>').join('') + '</div><div class="lvbar"><i></i></div>';
  lvEl.style.display = 'block';
  placeLvPick();
}
// compact row just above the shop: the bottom of the battlefield on a computer, above the touch bar on a phone
function placeLvPick() {
  if (lvEl.style.display === 'none' || typeof mobile !== 'undefined' && mobile) { lvEl.style.left = lvEl.style.top = ''; return; }
  const r = canvas.getBoundingClientRect(); // v0.31: the hand hides while this row is open (one bottom row at a time)
  lvEl.style.left = (r.left + r.width / 2 - lvEl.offsetWidth / 2) + 'px'; lvEl.style.top = (r.bottom - lvEl.offsetHeight - 6) + 'px';
}
function choosePick(i) {
  if (!lvPick) return;
  const k = lvPick.opts[i];
  takeCard(lvPick.h, k);
  if (typeof k === 'string') effects.push({ text: CARDS[k].name, x: lvPick.h.x, y: lvPick.h.y, t: 1.4, max: 1.4, color: '#ffe680', small: true });
  lvPick = null; lvEl.style.display = 'none';
  openNextPick(); // the next pending one shows right away
}
// battle over (or a bot/test that never shows the row): every pending level-up takes a random one of its cards
function autoPickAll() {
  if (lvPick) { lvQueue.unshift(lvPick); lvPick = null; lvEl.style.display = 'none'; }
  for (const q of lvQueue) if (q.h.hp > 0) { const o = q.opts || lvOpts(q.h); takeCard(q.h, o[Math.floor(Math.random() * o.length)]); }
  lvQueue = [];
}
// once per frame (real time): the 3 s countdown, show the next pending level-up, drop a dead hero's, battle end, "+N more"
function tickPick(dt) {
  if (gameOver || metaScreen) { if (lvPick || lvQueue.length) autoPickAll(); return; }
  if (lvPick && lvPick.h.hp <= 0) { lvPick = null; lvEl.style.display = 'none'; }
  if (!lvPick) openNextPick();
  if (!lvPick) return;
  const n = lvPending() - 1, m = lvEl.querySelector('.lvm'), t = n > 0 ? L('+' + n + '개 더', '+' + n + ' more') : '';
  if (m && m.textContent !== t) m.textContent = t;
  if (dt && !paused && speed > 0 && (lvPick.left -= dt) <= 0) { choosePick(Math.floor(Math.random() * lvPick.opts.length)); if (!lvPick) return; } // time's up: a random card, next row starts fresh
  const bar = lvEl.querySelector('.lvbar i'); if (bar) bar.style.width = Math.max(0, lvPick.left / LV_PICK_TIME * 100) + '%';
  placeLvPick();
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
  const mt = h.mut ? '<div class="hs" style="color:#dde">' + mutHouseTip(h).slice(1).replace(/\n/g, '<br>') + '</div>' : ''; // v0.28: keep or melt
  hmEl.innerHTML = mt + L('<div><b>내 집</b> 재료: ' + s.icon + ' ' + s.name + '</div><button>솥에 넣기</button><div class="hs">집과 밭이 사라지고, 가장 가까운 솥의 다음 ' + SLOT_FEED_SPINS + '번 돌림이 ' + s.icon + ' ' + s.name + ' 쪽으로 기웁니다 (' + TRAITS[s.trait].name + ' 슬라임).</div>',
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
  const x0 = Math.max(4, Math.min(CW - w - 4, X - w / 2)), y0 = Math.max(4, Y - 72);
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
  const name = hasTrait(u, 'jackpot') ? L('잭팟', 'Jackpot') : tr.map(k => TRAITS[k].name).join('+'); // v0.25 name tag
  ctx.font = 'bold 9px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  const w = ctx.measureText(name).width + 6;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(X - w / 2, top - 26, w, 11);
  ctx.fillStyle = TRAITS[tr[0]].color; ctx.fillText(name, X, top - 20);
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
}
const traitTip = u => traitsOf(u).length || u.roll ? '\n' + traitsOf(u).map(k => '<b style="color:' + TRAITS[k].color + '">' + TRAITS[k].icon + ' ' + TRAITS[k].name + '</b>: ' + TRAITS[k].desc).join('\n') +
  (u.roll ? (traitsOf(u).length ? '\n' : '') + L('솥 운: ', 'Pot luck: ') + L({ hp: 'HP', dmg: '피해', spd: '속도' }, { hp: 'HP', dmg: 'Damage', spd: 'Speed' })[u.roll.k] + ' ' + (u.roll.v >= 0 ? '+' : '') + Math.round(u.roll.v * 100) + '%' : '') : '';
const heroCardTip = h => L('\n레벨 ', '\nLevel ') + (h.rlv || 1) + L(' (처치 ', ' (kills ') + (h.xp || 0) + ' / ' + xpNeed(h.rlv || 1) + ')' + (h.cards && h.cards.length ? L('\n<b style="color:#ffe680">카드</b>: ', '\n<b style="color:#ffe680">Cards</b>: ') + h.cards.map(k => CARDS[k].name).join(', ') : '');

// ---------------- v0.23 juice drawing ----------------
// mutant look: a pulsing aura in its trait colours, orbiting sparks, a trail while hopping; 2+ traits cycle colours
const mutScale = u => { const n = traitsOf(u).length; return n ? 1 + 0.14 * n + (hasTrait(u, 'jackpot') ? 0.25 : 0) : 1; };
function drawMutantUnder(u, X, base, r) {
  const tr = traitsOf(u); if (!tr.length) return;
  const cols = tr.map(k => TRAITS[k].color), c = cols[Math.floor(time * 3 + u.id) % cols.length];
  const pulse = 0.5 + 0.5 * Math.sin(time * 5 + u.id);
  const g = ctx.createRadialGradient(X, base - r * 0.6, r * 0.3, X, base - r * 0.6, r * (1.7 + 0.25 * pulse + 0.2 * tr.length));
  g.addColorStop(0, c + 'aa'); g.addColorStop(1, c + '00');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(X, base - r * 0.6, r * (1.9 + 0.2 * tr.length), 0, Math.PI * 2); ctx.fill();
  if (u.moving) { // trail back toward the tile it left
    const [ox, oy] = P(u.x, u.y), [px, py] = P(...unitPos(u));
    for (let i = 1; i <= 5; i++) { const f = i / 6; ctx.globalAlpha = 0.55 * (1 - f); ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath(); ctx.arc(px + (ox - px) * f + Math.sin(u.id + i) * 3, py + (oy - py) * f - r * 0.4, r * 0.35 * (1 - f) + 1, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
}
function drawMutantOver(u, X, base, r, h) {
  const tr = traitsOf(u); if (!tr.length) return;
  const cols = tr.map(k => TRAITS[k].color);
  ctx.globalAlpha = 0.28 + (tr.length >= 2 ? 0.12 * Math.sin(time * 8 + u.id) : 0); // tint the body
  ctx.fillStyle = cols[Math.floor(time * (tr.length >= 2 ? 6 : 0) + u.id) % cols.length];
  ctx.beginPath(); ctx.ellipse(X, base - h * 0.45, r * 0.95, h * 0.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  const n = 2 + tr.length * 2; // orbiting sparks
  for (let i = 0; i < n; i++) { const a = time * (2 + tr.length) + i * Math.PI * 2 / n + u.id;
    ctx.fillStyle = cols[i % cols.length]; ctx.beginPath(); ctx.arc(X + Math.cos(a) * r * 1.35, base - h * 0.5 + Math.sin(a) * r * 0.55, 1.6 + (tr.length >= 3 ? 0.8 : 0), 0, Math.PI * 2); ctx.fill(); }
  if (tr.length >= 2) { ctx.lineWidth = 2; tr.forEach((k, i) => { ctx.strokeStyle = TRAITS[k].color; const a0 = time * 4 + i * Math.PI * 2 / tr.length;
    ctx.beginPath(); ctx.ellipse(X, base - h * 0.45, r * 1.2, h * 0.62, 0, a0, a0 + Math.PI * 2 / tr.length - 0.3); ctx.stroke(); }); ctx.lineWidth = 1; }
}
// coins bursting up and falling (screen effect in the effects list)
function drawFountain(e, ex, ey) {
  const k = 1 - e.t / e.max;
  ctx.globalAlpha = Math.min(1, e.t * 3);
  for (let i = 0; i < e.n; i++) {
    const s = Math.sin(e.seed * 12.9 + i * 78.2) * 43758.5, f = s - Math.floor(s), a = -Math.PI / 2 + (f - 0.5) * 2.2, v = 55 + 50 * ((i * 0.37 + f) % 1);
    const x = ex + Math.cos(a) * v * k, y = ey - 10 + Math.sin(a) * v * k + 160 * k * k;
    ctx.fillStyle = '#ffd24a'; ctx.strokeStyle = '#a07000';
    ctx.beginPath(); ctx.ellipse(x, y, 3.2 * Math.abs(Math.cos(rt * 10 + i)) + 0.8, 3.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}
// combo counter and banners (screen space, after the board)
function drawJuice() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (combo.n >= 3 && combo.t > 0) {
    const s = 1 + combo.pop * 2.2, size = Math.round(Math.min(54, 22 + combo.n * 1.3) * s), X = CW - 110, Y = 70;
    ctx.globalAlpha = Math.min(1, combo.t * 2);
    ctx.font = 'bold ' + size + 'px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
    ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.fillStyle = combo.n >= 20 ? '#ff6bd6' : combo.n >= 10 ? '#ff8a3d' : '#ffe066';
    ctx.strokeText('x' + combo.n + '!', X, Y); ctx.fillText('x' + combo.n + '!', X, Y);
    ctx.font = 'bold 12px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.lineWidth = 3;
    ctx.strokeText(L('콤보', 'COMBO'), X, Y + size * 0.6 + 4); ctx.fillStyle = '#fff'; ctx.fillText(L('콤보', 'COMBO'), X, Y + size * 0.6 + 4);
    ctx.globalAlpha = 1;
  }
  banners.forEach((b, i) => {
    const k = 1 - b.t / b.max, s = k < 0.12 ? 0.6 + 0.4 * k / 0.12 + 0.25 * Math.sin(k / 0.12 * Math.PI) : 1, Y = CH * 0.3 + i * (b.size + 14);
    ctx.globalAlpha = Math.min(1, b.t * 2.5);
    ctx.font = 'bold ' + Math.round(b.size * s) + 'px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
    const w = ctx.measureText(b.text).width + 40;
    ctx.fillStyle = 'rgba(10,8,20,0.7)'; ctx.fillRect(CW / 2 - w / 2, Y - b.size * 0.75, w, b.size * 1.5);
    ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.fillStyle = b.color; ctx.strokeText(b.text, CW / 2, Y); ctx.fillText(b.text, CW / 2, Y);
    ctx.lineWidth = 1; ctx.globalAlpha = 1;
  });
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
}
