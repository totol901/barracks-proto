'use strict';
// v0.31 classic mode (not 무쌍, not the tutorial): hero card deck, epiphany, class synergies, melting a hero.
// v0.31.1: no card rows in battle. Hero cards always auto-play (a card flash over the hero shows each cast); my heroes level
//  up silently and each level-up notes one of that hero's cards. After a won land the 번뜩임 screen (menus.js) offers the
//  two variants of every noted card (no timer); picks persist per card in save.cards. One deck edit per won land: take a
//  card out / put it back, or upgrade any card. The hand/epiphany row code below is kept but never shown.
//  - Each field hero brings the 3 cards of its type into my battle deck (a dead hero's cards leave). A hand of 3 cards sits
//    above the shop; energy refills 1 per DECK_ENERGY_SECS (max DECK_ENERGY_MAX); playing a card (Z/X/C, click, tap) makes
//    its hero use that skill now. "Auto cards" plays them by itself. Stars make a hero's cards stronger (CARD_STAR).
//  - Epiphany (번뜩임) replaces level-up stat cards: one card of the hero flashes, pick one of its two upgrades (Z/X, 3 s auto).
//    Only one bottom row shows at a time: while an epiphany is open the hand hides.
//  - Class synergies: 2/3/4 field heroes of a type give a team bonus (SYN), listed on the left of the board.
//  - Melt a hero (M or the HUD button, press twice): the hero is gone, one of its cards becomes a Legendary card (power x2)
//    in another hero's set for the rest of the battle, and my cauldron spits out a mutant slime.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

const MINION_HP = 12; // v0.34: HP of a slime called by a mutant card
const DECK_ENERGY_SECS = 5, DECK_ENERGY_MAX = 3, DECK_HAND = 3, CARD_STAR = 0.35, LEGEND_POW = 2;
const HAND_KEYS = ['Z', 'X', 'C'], EPI_KEYS = ['Z', 'X'], EPI_MAX_WIDE = 2;
const deckOn = () => !musou && !tut; // v0.31
const HAND_ROW = false; // v0.31.1: no hand row in battle (cards auto-play); true brings back the v0.31 manual hand
// cards: type, icon, name, desc, two epiphany upgrades ({pow: power x, wide: +area tiles, extra: card-specific})
const DCARDS = {
  charge: { type: 'spear', icon: '\uD83D\uDC17', name: L('돌격', 'Charge'), desc: L('가장 붐비는 적에게 달려가 둘레 피해 x2.5', 'Rush the thickest foes, x2.5 around the landing'),
    up: [{ name: L('불타는 돌격', 'Burning Charge'), pow: 1.4 }, { name: L('질주 돌격', 'Stampede'), wide: 1 }] },
  wall:   { type: 'spear', icon: '\uD83D\uDEE1\uFE0F', name: L('방패벽', 'Shield Wall'), desc: L('자신과 2칸 안 영웅 5초 동안 받는 피해 -50%', 'Self and heroes within 2: -50% damage taken for 5 s'),
    up: [{ name: L('강철 방패벽', 'Iron Wall'), pow: 1.4 }, { name: L('넓은 방패벽', 'Wide Wall'), wide: 2 }] },
  spin:   { type: 'spear', icon: '\uD83C\uDF00', name: L('회오리', 'Whirlwind'), desc: L('둘레 1칸 모든 적에게 피해 x3', 'x3 to every foe within 1'),
    up: [{ name: L('피의 회오리', 'Blood Whirl'), pow: 1.4 }, { name: L('태풍', 'Typhoon'), wide: 1 }] },
  rain:   { type: 'archer', icon: '\uD83C\uDFF9', name: L('화살비', 'Arrow Rain'), desc: L('5칸 안 가장 붐비는 곳 3x3에 피해 x2', 'x2 on the thickest 3x3 within 5'),
    up: [{ name: L('불화살비', 'Fire Arrow Rain'), pow: 1.4 }, { name: L('화살 폭풍', 'Arrow Storm'), wide: 1 }] },
  pierce: { type: 'archer', icon: '\u27B6', name: L('관통 사격', 'Piercing Shot'), desc: L('가장 가까운 적 쪽으로 6칸 일직선 피해 x3', 'x3 along a 6-tile line toward the nearest foe'),
    up: [{ name: L('철갑 관통', 'Armor Piercer'), pow: 1.4 }, { name: L('세 갈래 관통', 'Triple Pierce'), wide: 1 }] },
  volley: { type: 'archer', icon: '\uD83C\uDFAF', name: L('연사', 'Volley'), desc: L('다음 6번 공격이 두 번 맞음', 'Next 6 attacks hit twice'),
    up: [{ name: L('끝없는 연사', 'Endless Volley'), pow: 1.4 }, { name: L('흩뿌리기', 'Scatter'), wide: 1 }] },
  blast:  { type: 'mage', icon: '\uD83D\uDCA5', name: L('폭발', 'Blast'), desc: L('6칸 안 가장 붐비는 곳 3x3에 피해 x3', 'x3 on the thickest 3x3 within 6'),
    up: [{ name: L('대폭발', 'Great Blast'), pow: 1.4 }, { name: L('연쇄 폭발', 'Chain Blast'), wide: 1 }] },
  nova:   { type: 'mage', icon: '\u2744\uFE0F', name: L('서리 파동', 'Frost Nova'), desc: L('2칸 안 모든 적 피해 x1.5, 3초 동안 60% 느리게', 'x1.5 to all foes within 2, slowed 60% for 3 s'),
    up: [{ name: L('혹한 파동', 'Deep Freeze'), pow: 1.4 }, { name: L('눈보라', 'Blizzard'), wide: 1 }] },
  meteor: { type: 'mage', icon: '\u2604\uFE0F', name: L('운석', 'Meteor'), desc: L('6칸 안 가장 센 적 (영웅, 집, 솥)에 피해 x6', 'x6 on the strongest foe within 6 (hero, house, cauldron)'),
    up: [{ name: L('거대 운석', 'Giant Meteor'), pow: 1.4 }, { name: L('유성우', 'Meteor Shower'), wide: 1 }] },
  taunt:  { type: 'knight', icon: '\uD83D\uDCE2', name: L('도발', 'Taunt'), desc: L('3칸 안 적을 3초 끌어오고 자신은 받는 피해 -40%', 'Pull foes within 3 for 3 s, self -40% damage taken'),
    up: [{ name: L('분노의 도발', 'Wrath Taunt'), pow: 1.4 }, { name: L('전장 도발', 'Battle Cry'), wide: 2 }] },
  guard:  { type: 'knight', icon: '\u2694\uFE0F', name: L('수호', 'Guard'), desc: L('2칸 안 영웅 5초 동안 받는 피해 -50%, HP 15% 회복', 'Heroes within 2: -50% damage taken for 5 s, heal 15% HP'),
    up: [{ name: L('성스러운 수호', 'Holy Guard'), pow: 1.4 }, { name: L('넓은 수호', 'Wide Guard'), wide: 2 }] },
  dash:   { type: 'knight', icon: '\u26A1', name: L('돌진', 'Dash'), desc: L('4칸 안 가장 붐비는 곳으로 돌진, 둘레 피해 x2.5', 'Dash into the thickest foes within 4, x2.5 around'),
    up: [{ name: L('번개 돌진', 'Lightning Dash'), pow: 1.4 }, { name: L('회전 돌진', 'Spinning Dash'), wide: 1 }] },
};
// v0.34 mutant cards: the raised hero (else the first hero on the field) calls a mutant slime to its side
for (const t of Object.keys(TRAITS)) DCARDS['m_' + t] = { type: 'mutant', trait: t, icon: TRAITS[t].icon, name: L(TRAITS[t].name + ' 부하', TRAITS[t].name + ' Minion'), desc: L('영웅 곁에 돌연변이 슬라임을 부름: ', 'Calls a mutant slime to the hero: ') + TRAITS[t].desc,
  up: [{ name: L('살찐 부하', 'Plump Minion'), pow: 1.4 }, { name: L('떼거리', 'Whole Gang'), wide: 1 }] };
const TYPE_CARDS = { spear: ['charge', 'wall', 'spin'], archer: ['rain', 'pierce', 'volley'], mage: ['blast', 'nova', 'meteor'], knight: ['taunt', 'guard', 'dash'] };
// class synergies at 2 / 3 / 4 field heroes of a type
const SYN = {
  spear:  { name: L('방패 대열', 'Shield Line'), vals: [0.15, 0.25, 0.35], text: v => L('창병 받는 피해 -' + pct(v), 'Spearmen take -' + pct(v)) },
  archer: { name: L('관통 화살', 'Piercing Arrows'), vals: [0.15, 0.3, 0.5], text: (v, n) => L('궁수 공격력 +' + pct(v) + (n >= 3 ? ', 휘두르기 100%' : ''), 'Archers +' + pct(v) + ' damage' + (n >= 3 ? ', full splash' : '')) },
  mage:   { name: L('마력 공명', 'Arcane Echo'), vals: [0.25, 0.5, 0.8], text: v => L('모든 카드 위력 +' + pct(v), 'All cards +' + pct(v) + ' power') },
  knight: { name: L('공유 방패', 'Shared Shield'), vals: [0.08, 0.15, 0.22], text: v => L('모든 영웅 받는 피해 -' + pct(v), 'All heroes take -' + pct(v)) },
};
const MELT_LINES = L(['국물이 진해졌다. 영웅 맛이 난다.', '그는 영웅이었다. 이제는 육수다.', '미친 영주가 국자를 핥는다. "용감한 맛이군."', '동료들은 아무것도 못 본 척했다.'],
  ['The broth got richer. It tastes heroic.', 'He was a hero. Now he is stock.', 'The Mad Lord licks the ladle. "Tastes brave."', 'His comrades pretended not to see.']);

let cardHit = 1, cardsPlayed = 0, meltAsk = null, handKey = ''; // v0.32: hand, energy, synN, autoT2 are per co-op player (PS in src/state.js)
const autoCards = () => true; // v0.31.1: always auto
let battleEpi = new Set(); // v0.31.1: cards noted by my level-ups this battle
const EPI_MAX_UPS = 4; // a card stops being offered after this many epiphanies
const saveCards = () => { const c = exDeck() || save.cards || (save.cards = { ups: {}, off: [], pend: [], tok: 0, own: [] }); if (!c.own) c.own = []; return c; }; // v0.34: the run deck during an expedition
const cardOff = k => saveCards().off.includes(k);
function deckReset() { battleEpi = new Set(); forPids(() => { hand = []; energy = 1; }); cardsPlayed = 0; meltAsk = null; handKey = ''; handEl.style.display = 'none'; }

// ---- power ----
const synTier = (k, pid = curP) => { const n = PS[coop ? pid | 0 : curP].synN[k]; return n >= 4 ? 3 : n >= 3 ? 2 : n >= 2 ? 1 : 0; };
const synVal = (k, pid = curP) => synTier(k, pid) ? SYN[k].vals[synTier(k, pid) - 1] : 0; // v0.32: the hero owner's synergies
const savedUps = k => (saveCards().ups[k] || []).map(i => DCARDS[k].up[i]);
const cardUps = (h, k) => [...savedUps(k), ...((h.ups && h.ups[k]) || [])]; // v0.31.1: saved epiphanies + this battle's melt gifts
function cardPow(h, k, leg) { let p = (exLive() ? EX.cardPow : 1) * (1 + CARD_STAR * (h.star - 1)) * (leg ? LEGEND_POW : 1) * (1 + synVal('mage', pidOf(h))) * landPow(k); for (const u of cardUps(h, k)) p *= u.pow || 1; return p; }
const cardWide = (h, k) => Math.min(EPI_MAX_WIDE, cardUps(h, k).reduce((n, u) => n + (u.wide || 0), 0)) + landWide(k); // v0.35 the fen
// damage taken share of my hero t (synergies and card buffs); dealDamage calls it when deckOn()
function heroTakenMul(t) {
  let m = 1 - synVal('knight', pidOf(t));
  if (t.type === 'spear') m *= 1 - synVal('spear', pidOf(t));
  if (t.guardT > 0) m *= 1 - t.guardAmt;
  return m;
}
const heroSynDmg = h => h.type === 'archer' ? 1 + synVal('archer', pidOf(h)) : 1;

// ---- card effects (each returns false when it has nothing to hit, so no energy is spent) ----
const foesIn = (x, y, r) => units.filter(e => e.side !== PLAYER && e.hp > 0 && cheb(e.x, e.y, x, y) <= r);
const structsIn = (x, y, r) => [...houses.filter(o => o.hp > 0 && o.side !== PLAYER), ...barracks.filter(b => b.alive && b.side !== PLAYER)].filter(o => cheb(o.x, o.y, x, y) <= r);
function thickest(h, range, r) {
  let best = null, bn = 0;
  for (const e of units) if (e.side !== PLAYER && e.hp > 0 && cheb(e.x, e.y, h.x, h.y) <= range) { const n = foesIn(e.x, e.y, r).length; if (n > bn) { bn = n; best = { x: e.x, y: e.y }; } }
  if (!best) { const s = structsIn(h.x, h.y, range)[0]; if (s) best = { x: s.x, y: s.y }; }
  return best;
}
function areaHit(h, x, y, r, mult, color) {
  for (const e of foesIn(x, y, r)) dealDamage(h, e, heroDmg(h) * mult);
  for (const o of structsIn(x, y, r)) dealDamage(h, o, heroDmg(h) * mult);
  effects.push({ blast: true, x, y, r, side: PLAYER, t: 0.6, color: color || '#ffe066' });
}
function jumpTo(h, x, y) { // land on a free tile next to (x, y)
  let best = null, bd = Infinity;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy;
    if (inBounds(nx, ny) && !barracksAt(nx, ny) && !tileTaken(h, nx, ny)) { const d = cheb(nx, ny, h.x, h.y); if (d < bd) { bd = d; best = [nx, ny]; } } }
  if (!best) return false;
  effects.push({ x1: h.x, y1: h.y, x2: best[0], y2: best[1], side: PLAYER, t: 0.5, w: 6, color: '#ffe066' });
  h.x = best[0]; h.y = best[1]; h.moving = null; if (h.mode === 'hold') h.order = { x: h.x, y: h.y };
  return true;
}
function guardAround(h, r, amt, t, heal) {
  for (const o of units) if (o.isHero && o.side === PLAYER && o.hp > 0 && cheb(o.x, o.y, h.x, h.y) <= r) { o.guardAmt = Math.max(o.guardT > 0 ? o.guardAmt || 0 : 0, amt); o.guardT = t; if (heal) o.hp = Math.min(heroMaxHp(o), o.hp + heroMaxHp(o) * heal); }
  effects.push({ blast: true, x: h.x, y: h.y, r, side: PLAYER, t: 0.7, color: '#9fd0ff' });
}
const CARD_FX = {
  charge: (h, p, w) => { const t = thickest(h, 4 + w, 1); if (!t) return false; jumpTo(h, t.x, t.y); areaHit(h, h.x, h.y, 1 + w, 2.5 * p); return true; },
  wall:   (h, p, w) => { if (!foesIn(h.x, h.y, 4).length) return false; guardAround(h, 2 + w, Math.min(0.8, 0.5 * Math.sqrt(p)), 5, 0); return true; },
  spin:   (h, p, w) => { if (!foesIn(h.x, h.y, 1 + w).length && !structsIn(h.x, h.y, 1 + w).length) return false; areaHit(h, h.x, h.y, 1 + w, 3 * p, '#ff9a5a'); return true; },
  rain:   (h, p, w) => { const t = thickest(h, 5, 1); if (!t) return false; areaHit(h, t.x, t.y, 1 + w, 2 * p, '#ffd24a'); effects.push({ x1: h.x, y1: h.y, x2: t.x, y2: t.y, side: PLAYER, t: 0.4, w: 2 }); return true; },
  pierce: (h, p, w) => {
    const f = foesIn(h.x, h.y, 6).sort((a, b) => cheb(a.x, a.y, h.x, h.y) - cheb(b.x, b.y, h.x, h.y))[0]; if (!f) return false;
    const dx = Math.sign(f.x - h.x), dy = Math.sign(f.y - h.y), hit = new Set();
    for (let s = 1; s <= 6; s++) for (let o = -w; o <= w; o++) { const x = h.x + dx * s + (dy ? o : 0), y = h.y + dy * s + (dx ? o : 0); for (const e of foesIn(x, y, 0)) hit.add(e); }
    for (const e of hit) dealDamage(h, e, heroDmg(h) * 3 * p);
    effects.push({ x1: h.x, y1: h.y, x2: h.x + dx * 6, y2: h.y + dy * 6, side: PLAYER, t: 0.5, w: 4 + 2 * w, color: '#9ff0c0' }); return true; },
  volley: (h, p, w) => { if (!foesIn(h.x, h.y, 5).length) return false; h.doubleShots = Math.round(6 * p) + 3 * w; effects.push({ ring: true, x: h.x, y: h.y, side: PLAYER, t: 0.5 }); return true; },
  blast:  (h, p, w) => { const t = thickest(h, 6, 1); if (!t) return false; areaHit(h, t.x, t.y, 1 + w, 3 * p, '#c77dff'); return true; },
  nova:   (h, p, w) => { const fs = foesIn(h.x, h.y, 2 + w); if (!fs.length) return false; for (const e of fs) { dealDamage(h, e, heroDmg(h) * 1.5 * p); e.slowAmt = 0.6; e.slowT = 3; } effects.push({ blast: true, x: h.x, y: h.y, r: 2 + w, side: PLAYER, t: 0.7, color: '#8fd8ff' }); return true; },
  meteor: (h, p, w) => {
    const c = [...foesIn(h.x, h.y, 6), ...structsIn(h.x, h.y, 6)].sort((a, b) => b.hp - a.hp).slice(0, 1 + w); if (!c.length) return false;
    for (const t of c) { dealDamage(h, t, heroDmg(h) * 6 * p); effects.push({ blast: true, x: t.x, y: t.y, r: 1, side: PLAYER, t: 0.8, color: '#ff7a3a' }); } shake(0.2, 3); return true; },
  taunt:  (h, p, w) => { const fs = foesIn(h.x, h.y, 3 + w); if (!fs.length) return false; for (const e of fs) { e.tauntT = 3; e.tauntBy = h; } h.guardT = 3; h.guardAmt = Math.min(0.8, 0.4 * Math.sqrt(p)); effects.push({ blast: true, x: h.x, y: h.y, r: 3 + w, side: PLAYER, t: 0.6, color: '#ffb347' }); return true; },
  guard:  (h, p, w) => { if (!foesIn(h.x, h.y, 5).length) return false; guardAround(h, 2 + w, Math.min(0.8, 0.5 * Math.sqrt(p)), 5, 0.15 * p); return true; },
  dash:   (h, p, w) => { const t = thickest(h, 4, 1); if (!t) return false; jumpTo(h, t.x, t.y); areaHit(h, h.x, h.y, 1 + w, 2.5 * p); return true; },
};

for (const k of Object.keys(DCARDS)) if (DCARDS[k].type === 'mutant') CARD_FX[k] = (h, p, w) => { // v0.34
  if (!foesIn(h.x, h.y, 5).length && !structsIn(h.x, h.y, 5).length) return false;
  for (let i = 0; i <= w; i++) { const q = evFreeTile(h.x, h.y); if (!q) return i > 0;
    units.push(makeSlime({ id: nextId++, side: PLAYER, hp: MINION_HP * p * (1 + 0.15 * (runTier - 1)), x: q.x, y: q.y, moving: null, atkCd: 0, home: -1, mode: 'march', order: null, traits: [DCARDS[k].trait] }));
    effects.push({ pop: true, x: q.x, y: q.y, side: PLAYER, t: 0.6, max: 0.6, color: TRAITS[DCARDS[k].trait].color }); }
  return true; };

// ---- deck and hand ----
function deckEntries() {
  const out = [];
  for (const h of fieldHeroes(PLAYER)) { for (const k of TYPE_CARDS[h.type]) if (!cardOff(k)) out.push({ h, k, leg: false }); for (const l of h.legend || []) out.push({ h, k: l.k, leg: true }); }
  if (!coop) { const l = fieldHeroes(PLAYER), r = l.find(o => o.raised) || l[0]; for (const h of landIs('feast') ? l : r ? [r] : []) for (const k of saveCards().own) if (!cardOff(k)) out.push({ h, k, leg: false }); } // v0.34 mutant cards
  return out;
}
const sameCard = (a, b) => a.h === b.h && a.k === b.k && a.leg === b.leg;
function fillHand() {
  const deck = deckEntries();
  hand = hand.filter(c => c.h.hp > 0 && deck.some(d => sameCard(d, c)));
  while (hand.length < DECK_HAND) {
    const free = deck.filter(d => !hand.some(c => sameCard(c, d)));
    if (!free.length) break;
    hand.push(free[Math.floor(Math.random() * free.length)]);
  }
}
const cardLabel = c => { const ups = cardUps(c.h, c.k); return ups.length ? ups[ups.length - 1].name : DCARDS[c.k].name; };
function playCard(i, quiet) {
  const c = hand[i];
  if (!c || gameOver || energy < 1 || c.h.hp <= 0) { if (!quiet && c && energy < 1) notify(L('기력이 모자랍니다', 'Not enough energy')); return false; }
  cardHit = exLive() ? EX.cardVat : 1; const did = CARD_FX[c.k](c.h, cardPow(c.h, c.k, c.leg), cardWide(c.h, c.k)); cardHit = 1; // v0.34
  if (!did) { if (!quiet) notify(L('카드를 쓸 대상이 없습니다', 'Nothing in reach for that card')); return false; }
  energy -= 1; cardsPlayed++;
  effects.push({ text: DCARDS[c.k].icon + ' ' + cardLabel(c) + (c.leg ? L(' (전설)', ' (Legendary)') : ''), x: c.h.x, y: c.h.y - 0.7, t: 1.3, max: 1.3, color: c.leg ? '#ffb0ff' : '#ffe680' });
  hand.splice(i, 1); fillHand();
  return true;
}
// once per update() when deckOn()
function deckTick(dt) {
  energy = Math.min(DECK_ENERGY_MAX, energy + dt / (exLive() ? EX.energySecs : DECK_ENERGY_SECS)); // v0.32: guardT ticks once in update()
  synN = { spear: 0, archer: 0, mage: 0, knight: 0 };
  for (const h of fieldHeroes(PLAYER)) synN[h.type]++;
  fillHand();
  if (autoCards() && (autoT2 -= dt) <= 0) { autoT2 = 0.5; for (let i = 0; i < hand.length && energy >= 1; i++) if (playCard(i, true)) i = -1; }
}

// ---- epiphany (replaces stat cards for my heroes) ----
// v0.31.1: a level-up of my hero in battle notes one of its cards (silent); a won land moves them to save.cards.pend
function epiNote(h) {
  const ks = TYPE_CARDS[h.type].filter(k => !cardOff(k) && (saveCards().ups[k] || []).length < EPI_MAX_UPS);
  if (ks.length) battleEpi.add(ks[Math.floor(Math.random() * ks.length)]);
}
function epiBank(win) { // endRun
  if (!deckOn() || !win) return 0;
  const c = saveCards(); for (const k of battleEpi) if (!c.pend.includes(k)) c.pend.push(k);
  c.tok = Math.min(3, c.tok + 1); battleEpi = new Set();
  return c.pend.length;
}
function epiPick(k, i) { // 번뜩임 screen: card k takes variant i
  const c = saveCards(); if (!c.pend.includes(k) || !DCARDS[k] || !DCARDS[k].up[i]) return false;
  c.pend = c.pend.filter(x => x !== k); (c.ups[k] = c.ups[k] || []).push(i); writeSave(); return true;
}
function deckEdit(act, k, i) { // one per won land (save.cards.tok): 'off' toggles a card out/in (a type keeps 1+), 'up' adds variant i
  const c = saveCards(); if (c.tok < 1 || !DCARDS[k]) return false;
  if (act === 'off') {
    if (cardOff(k)) c.off = c.off.filter(x => x !== k);
    else { if (DCARDS[k].type !== 'mutant' && TYPE_CARDS[DCARDS[k].type].filter(x => !cardOff(x)).length <= 1) return false; c.off.push(k); }
  } else if (act === 'up' && DCARDS[k].up[i] && (c.ups[k] || []).length < EPI_MAX_UPS) (c.ups[k] = c.ups[k] || []).push(i);
  else return false;
  c.tok--; writeSave(); return true;
}
const lvOpts = h => deckOn() && h.side === PLAYER ? epiOpts(h) : drawCards();
function epiOpts(h) { const k = TYPE_CARDS[h.type][Math.floor(Math.random() * 3)]; return [{ k, i: 0 }, { k, i: 1 }]; }
function epiApply(h, o) {
  if (!o || !o.k) o = epiOpts(h)[Math.floor(Math.random() * 2)];
  const u = DCARDS[o.k].up[o.i];
  (h.ups = h.ups || {})[o.k] = [...(h.ups[o.k] || []), u];
  effects.push({ text: L('번뜩임! ', 'Epiphany! ') + DCARDS[o.k].icon + ' ' + u.name, x: h.x, y: h.y - 0.7, t: 1.6, max: 1.6, color: '#ffe680' });
  effects.push({ pop: true, x: h.x, y: h.y, side: PLAYER, t: 0.5, max: 0.5, color: '#ffe680' });
}
const epiText = u => (u.pow ? L('위력 x', 'power x') + u.pow : L('범위 +', 'area +') + u.wide);
function epiHtml(h, opts) {
  const c = CHARS[h.char], k = opts[0].k;
  return '<div class="lvh">\u2728 <b style="color:#ffe680">' + L('번뜩임!', 'Epiphany!') + '</b> <b style="color:' + c.color + '">' + c.name + '</b> ' + DCARDS[k].icon + ' ' + DCARDS[k].name +
    ' <span class="lvm"></span></div><div class="lvc">' + opts.map((o, i) => '<div class="lvcard" data-i="' + i + '"><span class="n">' + EPI_KEYS[i] + '</span>' + DCARDS[k].up[i].name +
    ' <span style="color:#9cf">(' + epiText(DCARDS[k].up[i]) + ')</span></div>').join('') + '</div><div class="lvbar"><i></i></div>';
}

// ---- melt a hero ----
function meltCauldron(h) { let best = null, bd = Infinity; for (const b of barracks) if (b.alive && b.side === PLAYER && (!coop || b.pid === curP || !barracks.some(o => o.alive && o.side === PLAYER && o.pid === curP))) { const d = h && h.x >= 0 ? cheb(b.x, b.y, h.x, h.y) : 0; if (d < bd) { bd = d; best = b; } } return best; }
function canMelt(h) { return deckOn() && h && h.isHero && mine(h) && !gameOver && !!meltCauldron() && fieldHeroes(PLAYER).length + heroBench[PLAYER].length >= 2; }
function askMelt(h) {
  if (!canMelt(h)) { notify(!meltCauldron() ? L('내 솥이 없습니다', 'You have no cauldron left') : L('마지막 영웅은 솥에 넣을 수 없습니다', 'You cannot melt your last hero')); return false; }
  if (meltAsk && meltAsk.h === h && rt < meltAsk.t) { meltAsk = null; return meltHero(h); }
  meltAsk = { h, t: rt + 3 };
  notify(L(CHARS[h.char].name + '을(를) 솥에 넣을까요? 3초 안에 한 번 더 누르세요', 'Melt ' + CHARS[h.char].name + '? Press again within 3 s'));
  return false;
}
function meltHero(h) {
  if (!canMelt(h)) return false;
  const v = meltCauldron(h), k = TYPE_CARDS[h.type][Math.floor(Math.random() * 3)];
  const bi = heroBench[PLAYER].indexOf(h);
  if (bi >= 0) heroBench[PLAYER].splice(bi, 1); else { h.hp = 0; h.sold = true; units = units.filter(u => u.hp > 0); }
  if (selected === h) selected = null;
  const others = fieldHeroes(PLAYER), to = others.length ? others[Math.floor(Math.random() * others.length)] : heroBench[PLAYER][0];
  if (to) { (to.legend = to.legend || []).push({ k, from: h.char }); if (h.ups && h.ups[k]) (to.ups = to.ups || {})[k] = [...cardUps(to, k), ...h.ups[k]]; }
  effects.push({ burst: true, x: v.x, y: v.y, t: 1.2, max: 1.2, color: '#b07aff', colors: ['#b07aff', '#ff6bd6', '#ffe680', CHARS[h.char].color], n: 36 });
  effects.push({ fountain: true, x: v.x, y: v.y, t: 1.4, max: 1.4, n: 24, seed: h.id });
  banner(L('영웅을 솥에! ', 'Hero in the pot! ') + CHARS[h.char].name, '#ff9ae8', 2.4, 28);
  banner(MELT_LINES[Math.floor(Math.random() * MELT_LINES.length)], '#e0c8ff', 2.6, 16);
  { // the cauldron spits out a mutant slime: two mutations, as tough as the hero's stars
    const u = makeSlime({ id: nextId++, side: PLAYER, hp: v.power * HP_PER_POWER * (1 + h.star), x: v.x, y: v.y, moving: null, atkCd: 0.5, home: v.id, mode: 'march', order: null, pid: curP });
    for (let i = 0; i < 2; i++) addTrait(u, SYMS[SYM_KEYS[Math.floor(Math.random() * SYM_KEYS.length)]].trait);
    u.hp *= Math.pow(MUT_HP, traitsOf(u).length); u.peak = u.hp; units.push(u);
    effects.push({ pop: true, x: v.x, y: v.y, side: PLAYER, t: 0.5, max: 0.5, color: TRAITS[traitsOf(u)[0]].color });
  }
  if (to) effects.push({ text: L('전설 카드: ', 'Legendary card: ') + DCARDS[k].icon + ' ' + DCARDS[k].name, x: to.x >= 0 ? to.x : v.x, y: (to.y >= 0 ? to.y : v.y) - 0.7, t: 2, max: 2, color: '#ffb0ff' });
  shake(0.4, 5);
  return true;
}

// ---- UI: hand row (above the shop, or above the touch bar), synergy list (canvas, left) ----
const handEl = document.createElement('div');
handEl.id = 'hand';
document.body.appendChild(handEl);
function renderHand() { // v0.31: one bottom row at a time (hidden during an epiphany); nothing to show without field heroes
  if (!HAND_ROW || !deckOn() || metaScreen || gameOver || lvPick || !hand.length) { if (handEl.style.display !== 'none') handEl.style.display = 'none'; return; }
  const key = hand.map(c => c.h.id + c.k + c.leg + c.h.star + cardUps(c.h, c.k).length).join('|') + autoCards() + Math.floor(energy);
  if (key !== handKey) {
    handKey = key;
    handEl.innerHTML = '<div class="lvh"><b>' + L('카드', 'Cards') + '</b> <span class="en">' + L('기력 ', 'Energy ') + '<b>' + Math.floor(energy) + '</b>/' + DECK_ENERGY_MAX + '</span>' +
      ' <button class="hauto' + (autoCards() ? ' on' : '') + '">' + L('자동 카드: ', 'Auto cards: ') + (autoCards() ? L('켬', 'on') : L('끔', 'off')) + '</button></div><div class="lvc">' +
      (hand.length ? hand.map((c, i) => { const ch = CHARS[c.h.char];
        return '<div class="lvcard' + (c.leg ? ' rare' : '') + '" data-i="' + i + '" title="' + DCARDS[c.k].desc + '"><span class="n">' + HAND_KEYS[i] + '</span>' + DCARDS[c.k].icon + ' ' + cardLabel(c) +
          '<br><span style="font-size:11px;color:' + ch.color + '">' + HERO_TYPES[c.h.type].letter + ' ' + '\u2605'.repeat(c.h.star) + (c.leg ? L(' 전설', ' Legendary') : '') + '</span></div>'; }).join('')
        : '<div class="none" style="font-size:12px;color:#889">' + L('필드 영웅이 없습니다', 'No heroes on the field') + '</div>') + '</div><div class="lvbar"><i></i></div>';
  }
  handEl.style.display = 'block';
  const bar = handEl.querySelector('.lvbar i'); if (bar) bar.style.width = Math.round((energy % 1) * 100) + '%';
  if (typeof mobile !== 'undefined' && mobile) { handEl.style.left = handEl.style.top = ''; }
  else { const r = canvas.getBoundingClientRect(); handEl.style.left = (r.left + r.width / 2 - handEl.offsetWidth / 2) + 'px'; handEl.style.top = (r.bottom - handEl.offsetHeight - 6) + 'px'; }
}
handEl.addEventListener('mousedown', e => {
  if (e.target.closest('.hauto')) { e.preventDefault(); save.autoCards = !save.autoCards; writeSave(); return; }
  const c = e.target.closest('.lvcard'); if (c) { e.preventDefault(); playCard(+c.dataset.i); }
});
function drawSynergies() {
  const ks = Object.keys(SYN).filter(k => synN[k] > 0);
  if (!ks.length) return;
  ctx.font = 'bold 11px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ks.forEach((k, i) => {
    const n = synN[k], on = synTier(k) > 0, y = 64 + i * 18;
    const t = HERO_TYPES[k].letter + ' ' + n + ' ' + SYN[k].name + (on ? ': ' + SYN[k].text(synVal(k), n) : ' (2/3/4)');
    const w = ctx.measureText(t).width + 10;
    ctx.fillStyle = 'rgba(10,10,16,0.75)'; ctx.fillRect(4, y - 8, w, 16);
    ctx.fillStyle = on ? '#ffd24a' : '#99a'; ctx.fillText(t, 9, y);
  });
}
// HUD button under "sell selected" (press twice to confirm)
const meltBtn = document.createElement('button');
meltBtn.id = 'meltsel'; meltBtn.style.cssText = 'margin-top:4px;width:100%;background:#3a2440;color:#ffb0ff;border:1px solid #b07aff;border-radius:4px;padding:3px;cursor:pointer;font:12px "Malgun Gothic","Apple SD Gothic Neo",system-ui,sans-serif;display:none;min-height:32px';
meltBtn.innerHTML = '<kbd>M</kbd> ' + L('선택한 영웅을 솥에 (두 번 누르기)', 'Melt selected hero (press twice)');
{ const s = document.getElementById('sellsel'); if (s) s.after(meltBtn); }
meltBtn.addEventListener('click', e => { e.currentTarget.blur(); if (selected) askMelt(selected); });
