'use strict';
// v0.30 무쌍 모드 (Musou mode): a second mode next to the classic one (menu toggle, save.musou). The classic rules stay as they are;
// every change below is gated by `musou` (false in the classic mode, the tutorial and the self-test's old checks).
//  - My side makes no slimes: my cauldrons are camps (no spawning, no builders); heroes are the whole army.
//  - The enemy is as in the classic mode (cauldrons with slot mutations, waves, villages, heroes).
//  - Razing a red house frees it: the tile becomes my house ("마을 해방!"), paying income under the estate cap.
//  - A captured enemy cauldron makes no slimes for me: it spins its slot and gives a mutation trait to a field hero
//    on capture and every MUSOU_TRAIT_EVERY s.
//  - Upkeep counts heroes only, with lower steps (MUSOU_UPKEEP_STEPS).
//  - Win: break or take every enemy cauldron. Lose: every cauldron of mine (camps and taken ones) falls.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

let musou = false; // set by startRun from save.musou (never in the tutorial)
const MUSOU_START_GOLD = 9;          // three heroes at once
const MUSOU_CAMP_HP = 400;           // HP of each of my cauldrons (camps and taken ones)
const MUSOU_ENEMY_VAT_MULT = 3;      // enemy cauldron HP x this (the classic mode: VAT_HP_MULT)
const MUSOU_CAPTURE_TIME = 6;        // seconds on the ground of a worn-down cauldron to take it (both sides)
const MUSOU_TRAIT_EVERY = 25;        // seconds between trait spins of a taken cauldron
const MUSOU_REGEN = 0.03;            // share of max HP per second a hero heals near its own cauldron or house (no foe next to it)
const MUSOU_REST_BELOW = 0.3, MUSOU_REST_UNTIL = 0.8; // an auto hero below this HP share walks home to heal until this share
const MUSOU_FREED_HP = 0.5;          // a freed house starts at this share of HOUSE_HP
const MUSOU_ENEMY_HOUSES = 10;       // the enemy stops building past this many houses (it has the whole map to itself)
const MUSOU_HERO_HP = 2, MUSOU_HERO_DMG = 1.5; // my heroes are warlords: HP and damage x this
const MUSOU_UPKEEP_STEPS = [{ at: 0, mul: 1 }, { at: 14, mul: 0.7 }, { at: 22, mul: 0.45 }]; // hero supply (1 + stars each)
// what a mutation trait does on a hero (slimes keep the classic TRAITS effects)
const HERO_TRAIT_TEXT = {
  grudge: L('공격력 +30%', 'Damage +30%'), giant: L('최대 HP +40%', 'Max HP +40%'), split: L('휘두르기 범위 +50%', 'Swing area +50%'),
  fire: L('1초마다 둘레 1칸의 적을 태움', 'Burns adjacent enemies every 1s'), ice: L('때린 적을 2초 동안 40% 느리게', 'Hits slow enemies 40% for 2s'),
  gold: L('처치 골드 +1', 'Kill gold +1'), jackpot: L('공격력과 HP +30%', 'Damage and HP +30%'),
};
const upSteps = s => musou && s === PLAYER ? MUSOU_UPKEEP_STEPS : UPKEEP_STEPS;
// hero stat multipliers from traits (only musou heroes ever carry traits)
const heroTraitMul = (h, k) => (musou && h.side === PLAYER ? (k === 'dmg' ? MUSOU_HERO_DMG : k === 'hp' ? MUSOU_HERO_HP : 1) : 1) * heroTraitOnly(h, k);
const heroTraitOnly = (h, k) => !h.traits ? 1 : k === 'dmg' ? (hasTrait(h, 'grudge') ? 1.3 : 1) * (hasTrait(h, 'jackpot') ? 1.3 : 1)
  : k === 'hp' ? (hasTrait(h, 'giant') ? 1.4 : 1) * (hasTrait(h, 'jackpot') ? 1.3 : 1) : 1;

// end of reset(): camps, gold
function musouSetup() {
  gold = MUSOU_START_GOLD + regionBonus('gold'); musouFreed = 0;
  for (const b of barracks) b.camp = b.side === PLAYER;
}
// flipVat hook: a taken enemy cauldron becomes a trait slot
function musouFlip(b, mine) {
  b.slot = mine && b.startSide === ENEMY; b.traitT = 1;
  if (b.slot) banner(L('솥 점령! 이제 영웅에게 돌연변이를 줍니다', 'Cauldron taken! It now mutates your heroes'), '#9cf', 2.2, 24);
}
// removeDeadHouses hook: a razed red house comes back as mine
function musouFree(x, y) {
  if (barracksAt(x, y) || houseAt(x, y)) return;
  const h = makeHouse(PLAYER, x, y);
  h.hp = HOUSE_HP * MUSOU_FREED_HP;
  effects.push({ text: L('마을 해방!', 'Village freed!'), x, y: y - 0.5, t: 1.8, max: 1.8, color: '#9fd0ff' });
  musouFreed++;
}
let musouFreed = 0;
// one trait spin of a taken cauldron: the slot board rolls; a line gives its trait, else a random one. Goes to a random field hero with room.
function musouSpin(b) {
  const hs = units.filter(u => u.isHero && u.side === PLAYER && u.hp > 0 && traitsOf(u).length < TRAIT_CAP);
  const { grid, lines } = spinBoard(b);
  const k = lines.length >= 3 || grid.every(s => s === grid[0]) ? 'jackpot' : SYMS[lines.length ? grid[lines[0][0]] : SYM_KEYS[Math.floor(Math.random() * SYM_KEYS.length)]].trait;
  if (!hs.length) { payGold(PLAYER, 5, b.x, b.y); return null; } // nobody has room: gold instead
  const h = hs[Math.floor(Math.random() * hs.length)], before = heroMaxHp(h);
  addTrait(h, k);
  h.hp += Math.max(0, heroMaxHp(h) - before);
  const label = CHARS[h.char].name + ': ' + TRAITS[k].icon + ' ' + TRAITS[k].name;
  effects.push({ slot: true, x: b.x, y: b.y, grid, lines, label, jackpot: k === 'jackpot', side: PLAYER, t: SLOT_ROLL + SLOT_SHOW, max: SLOT_ROLL + SLOT_SHOW, seed: h.id + time });
  effects.push({ pop: true, x: h.x, y: h.y, side: PLAYER, t: 0.5, max: 0.5, color: TRAITS[k].color });
  effects.push({ text: TRAITS[k].icon + ' ' + TRAITS[k].name + '! ' + HERO_TRAIT_TEXT[k], x: h.x, y: h.y - 0.6, t: 1.8, max: 1.8, color: TRAITS[k].color });
  return h;
}
// once per update(): trait slots, heroes healing at home
function musouTick(dt) {
  for (const b of barracks) if (b.alive && b.side === PLAYER && b.slot && (b.traitT -= dt) <= 0) { b.traitT = MUSOU_TRAIT_EVERY; musouSpin(b); }
  for (const h of units) if (h.isHero && h.side === PLAYER && h.hp > 0 && h.hp < heroMaxHp(h) && atHome(h) && !units.some(e => e.side === ENEMY && e.hp > 0 && cheb(e.x, e.y, h.x, h.y) <= 1))
    h.hp = Math.min(heroMaxHp(h), h.hp + heroMaxHp(h) * MUSOU_REGEN * dt);
}
const atHome = h => barracks.some(b => b.alive && b.side === h.side && cheb(b.x, b.y, h.x, h.y) <= HOME_TURF_RADIUS) || houses.some(o => o.hp > 0 && o.side === h.side && cheb(o.x, o.y, h.x, h.y) <= 1);
// planAutoHeroes hook: where an idle musou hero goes. Low HP: home to heal. Else the whole band pushes on the enemy house or
// cauldron nearest the band's centre (houses first: each one freed is income and home ground).
function musouGoal(h, autos) {
  const f = h.hp / heroMaxHp(h);
  if (f < MUSOU_REST_BELOW) h.resting = true; else if (f >= MUSOU_REST_UNTIL) h.resting = false;
  if (h.resting) {
    const homes = [...barracks.filter(b => b.alive && b.side === PLAYER), ...houses.filter(o => o.hp > 0 && o.side === PLAYER)];
    const s = homes.reduce((a, o) => !a || cheb(o.x, o.y, h.x, h.y) < cheb(a.x, a.y, h.x, h.y) ? o : a, null);
    if (s) return { g: s, why: '회복' };
  }
  const band = autos.filter(o => !o.resting), n = Math.max(1, band.length);
  const cx = band.reduce((a, o) => a + o.x, 0) / n || h.x, cy = band.reduce((a, o) => a + o.y, 0) / n || h.y;
  let best = null, bd = Infinity;
  for (const o of [...houses.filter(o => o.hp > 0 && o.side === ENEMY), ...barracks.filter(b => b.alive && b.side === ENEMY)]) {
    const d = Math.hypot(o.x - cx, o.y - cy) + (o.isBarracks ? 3 * o.hp / o.maxHp : 0);
    if (d < bd) { bd = d; best = o; }
  }
  // stragglers catch up with the band before joining the push
  if (best && band.length > 1 && Math.hypot(h.x - cx, h.y - cy) > 4) return { g: { x: Math.round(cx), y: Math.round(cy) }, why: '호위' };
  return best ? { g: best, why: '진격' } : null;
}
// trait icons over a hero
function drawHeroTraits(u, X, top) {
  const tr = traitsOf(u);
  if (!tr.length) return;
  ctx.font = '11px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  tr.forEach((k, i) => ctx.fillText(TRAITS[k].icon, X + (i - (tr.length - 1) / 2) * 12, top - 14));
}
// goal line text
const musouGoalText = n => L('무쌍: 적 솥을 모두 부수거나 점령 (남은 솥 ' + n + ') · 내 솥이 모두 무너지면 패배',
  'Musou: break or take every enemy cauldron (' + n + ' left) · lose if all your cauldrons fall');
