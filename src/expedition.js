'use strict';
// v0.34 expedition (원정, solo only): five battles in one run, a run-only card deck, one raised hero, and reward chests.
//  - The run deck (save.exp.cards) has the same shape as save.cards, and saveCards() hands it to src/deck.js while an expedition
//    battle or screen is open, so cards, epiphanies (번뜩임) and deck edits are the v0.31.1 ones. It starts small and grows.
//  - Between battles: chests, then ONE choice: which of two roads. A road is the next battle (land, rule, enemy theme, the coming
//    event) plus a camp (what happens to the deck or hero on the way). Nothing here adds anything to press during a battle.
//  - save.exp keeps the whole run and is written at every step; closing the tab in a battle starts that battle over.
//  - A finished run turns the raised hero into a veteran (save.vets) with its deck; one veteran can come along on a later run.
//  - Chests: exp ones grant when opened (and stay in save.exp), normal wins already saved their pulls and only reveal them.
// All rolls use the run's own seeded generator, so a reload never rerolls a road or a chest.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

let exBattle = false, exB = null, exConfirm = false, exPick = { hero: null, vet: null, danger: 0, land: 0 }, exJust = -1, exView = null;
const exLive = () => exBattle && !coop && !tut && !!save.exp; // in an expedition battle
const exScreen = () => typeof metaScreen === 'string' && metaScreen.startsWith('ex');
const exDeck = () => typeof save !== 'undefined' && save.exp && (metaScreen ? exScreen() : exLive()) ? save.exp.cards : null; // saveCards() uses it
const exNode = () => save.exp && save.exp.pick !== null ? save.exp.route[save.exp.leg][save.exp.pick] : null;
const exRoll = () => { const e = save.exp; e.rolls = (e.rolls | 0) + 1; return evRng((e.seed ^ Math.imul(e.rolls, 0x9E3779B1)) | 0)(); };
const exAny = a => a[Math.floor(exRoll() * a.length)];
const exShuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(exRoll() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const EX_PLACES = [L('식은 국물 고개', 'Cold Broth Pass'), L('그을린 국자 들', 'Scorched Ladle Fields'), L('물컹 다리', 'Wobble Bridge'), L('소금 창고터', 'Old Salt Store'), L('뚜껑 바위', 'Lid Rock'),
  L('끈적 여울', 'Sticky Ford'), L('거품 골짜기', 'Froth Hollow'), L('뼈국 장터', 'Bonestock Market'), L('재 묻은 밭', 'Ashen Acres'), L('졸임 언덕', 'Simmer Hill')];
const EX_BOSS_PLACE = L('검은 가마솥 관문', 'Black Cauldron Gate');
const EX_LANDS = { hill: L('가운데 언덕', 'Central hill'), ridge: L('긴 능선', 'Long ridge'), bowl: L('움푹한 분지', 'Sunken basin'), plain: L('탁 트인 평원', 'Open plain') };
const EX_EV = {
  mutiny:  { icon: '🚩', name: L('반란', 'Mutiny'), desc: L('내 가장 큰 슬라임이 배신', 'your largest slime turns on you') },
  mutiny2: { icon: '🚩', name: L('쌍방 반란', 'Double Mutiny'), desc: L('양쪽 가장 큰 슬라임이 편을 바꿈', 'the largest slime of each side switches') },
  swap:    { icon: '🔄', name: L('솥 교환', 'Cauldron Swap'), desc: L('솥 하나씩 자리를 바꿈', 'one cauldron each trades places') },
  double:  { icon: '🌀', name: L('겹사건', 'Twin Trouble'), desc: L('반란 뒤에 솥 교환까지', 'a mutiny, then a cauldron swap') },
  calm:    { icon: '🌙', name: L('고요', 'Quiet'), desc: L('사건 없음', 'no event') },
};
const EX_CAMP = {
  spark: { icon: '✨', name: L('번뜩임 모닥불', 'Epiphany fire'), desc: L('카드 하나를 강화', 'upgrade one card') },
  card:  { icon: '🃏', name: L('떠돌이 카드꾼', 'Card peddler'), desc: L('새 카드 셋 중 하나', 'one of three new cards') },
  melt:  { icon: '🫕', name: L('카드 녹이기', 'Card melting'), desc: L('카드 하나를 빼고, 그 힘으로 다른 카드 강화', 'take a card out; its power upgrades another') },
  train: { icon: '🥊', name: L('특훈', 'Hard training'), desc: L('키우는 영웅 성장 +2', 'your raised hero grows +2') },
  stew:  { icon: '🍲', name: L('든든한 한 솥', 'Hearty stew'), desc: L('다음 전투: 골드 +6, 첫 슬라임 6마리가 돌연변이', 'next battle: +6 gold, first 6 slimes are mutants') },
};
const EX_CAMP_KEYS = Object.keys(EX_CAMP), exMutKey = t => 'm_' + t;

// ---------------- save ----------------
const exFreshCards = () => ({ ups: {}, off: [], pend: [], tok: 0, own: [], cut: [] });
function exCleanCards(c) {
  const ok = k => !!DCARDS[k], uniq = a => (Array.isArray(a) ? a : []).filter((k, i) => ok(k) && a.indexOf(k) === i), ups = {};
  c = c && typeof c === 'object' ? c : {};
  for (const [k, a] of Object.entries(c.ups || {})) if (ok(k) && Array.isArray(a)) ups[k] = a.filter(i => i === 0 || i === 1).slice(0, EPI_MAX_UPS);
  const off = uniq(c.off); for (const t of Object.keys(TYPE_CARDS)) if (TYPE_CARDS[t].every(k => off.includes(k))) off.splice(off.indexOf(TYPE_CARDS[t][0]), 1); // a class keeps 1+
  return { ups, off, pend: uniq(c.pend), tok: Math.min(3, Math.max(0, Math.floor(+c.tok) || 0)), own: uniq(c.own).filter(k => DCARDS[k].type === 'mutant'), cut: uniq(c.cut) };
}
const exInt = (v, a, b) => Math.min(b, Math.max(a, Math.floor(+v) || 0));
function exCleanVets(a) {
  return (Array.isArray(a) ? a : []).filter(v => v && CHARS[v.c]).slice(-EX.vetMax).map((v, i) => ({ id: +v.id || i + 1, c: v.c, grow: exInt(v.grow, 0, 40), wins: exInt(v.wins, 0, 5), danger: exInt(v.danger, 1, EX.dangerMax), secs: Math.max(0, +v.secs || 0), at: +v.at || 0, cards: exCleanCards(v.cards) }))
    .filter((v, i, all) => all.findIndex(o => o.id === v.id) === i);
}
// a run that does not check out is dropped rather than half-loaded
function exCleanRun(e) {
  try {
    if (!e || typeof e !== 'object' || !CHARS[e.hero] || !['route', 'camp', 'fight', 'chest', 'end'].includes(e.stage) || !Array.isArray(e.route) || e.route.length !== EX.legs) return null;
    if (!e.route.every(l => Array.isArray(l) && l.length && l.every(n => n && EX_EV[n.ev] && EX_CAMP[n.camp] && EX_LANDS[n.land] && (!n.rule || RULES[n.rule]) && (!n.foe || HERO_TYPES[n.foe]) && (!n.brew || SYMS[n.brew]) && n.tier >= 1 && n.tier <= TIER_MAX))) return null;
    const leg = exInt(e.leg, 0, EX.legs - 1), pick = Number.isInteger(e.pick) && e.route[leg][e.pick] ? e.pick : null;
    if (pick === null && ['camp', 'fight', 'chest'].includes(e.stage)) return null;
    if (e.stage === 'camp' && !(Array.isArray(e.offer) && e.offer.length && e.offer.every(k => DCARDS[k]))) return null;
    if (e.stage === 'end' && !e.end) return null;
    return { ...e, land: LANDS[e.land] && LANDS[e.land].open ? +e.land : 0, helps: (Array.isArray(e.helps) ? e.helps : []).filter(t => HERO_TYPES[t]), leg, pick, seed: e.seed | 0, rolls: e.rolls | 0, grow: exInt(e.grow, 0, 40), danger: exInt(e.danger, 1, EX.dangerMax), gold: exInt(e.gold, 0, 30), cards: exCleanCards(e.cards), log: Array.isArray(e.log) ? e.log : [],
      chests: Array.isArray(e.chests) ? e.chests.filter(c => c && EX_CHEST[c.kind] && (!c.k || DCARDS[c.k]) && (!c.opts || Array.isArray(c.opts) && c.opts.length && c.opts.every(k => DCARDS[k])) && (!c.open || c.kind !== 'pull' || (c.pull && CHARS[c.pull.c]))) : [], vet: e.vet && CHARS[e.vet.c] && (!e.vet.k || DCARDS[e.vet.k]) ? e.vet : null };
  } catch (err) { return null; }
}
function exSanitize(out, s) { // from sanitizeSave
  out.vets = exCleanVets(s.vets); out.exDanger = exInt(s.exDanger, 1, EX.dangerMax); out.exRuns = Math.max(0, Math.floor(+s.exRuns) || 0);
  landsSanitize(out, s); // v0.35
  const e = exCleanRun(s.exp); if (e) out.exp = e;
}

// ---------------- the run ----------------
const exTypes = () => [...new Set([...save.deck, save.exp.hero, ...(save.exp.vet ? [save.exp.vet.c] : [])].map(c => CHARS[c].type))];
function exMakeRoute() {
  if (landDef()) return landRoute(); // v0.35
  const e = save.exp, places = exShuffle(EX_PLACES.map((_, i) => i)), rules = exShuffle(Object.keys(RULES)), foes = exShuffle(HERO_KEYS), brews = exShuffle(SYM_KEYS), lands = exShuffle(['hill', 'ridge', 'bowl', 'plain']);
  let evs; do evs = exShuffle(['mutiny', 'swap', 'mutiny2', 'calm', 'mutiny', 'swap', 'mutiny2', 'double']); while ([0, 2, 4, 6].some(i => evs[i] === evs[i + 1])); // no alternation: a shuffled bag, only the two roads of a leg always differ
  e.route = []; let n = 0;
  for (let leg = 0; leg < EX.legs; leg++) {
    if (leg === EX.legs - 1) { e.route.push([{ place: -1, boss: true, hard: true, ev: 'double', camp: 'spark', land: exAny(['ridge', 'bowl']), rule: exAny(['wall', 'rich', 'arson']), foe: foes[3], brew: brews[5], tier: exTier(leg, 0) }]); break; }
    const camps = exShuffle(EX_CAMP_KEYS), hard = Math.floor(exRoll() * 2);
    e.route.push([0, 1].map(j => { const h = leg > 0 && j === hard; return { place: places[n], ev: evs[n], hid: leg > 0 && exRoll() < 0.3, camp: camps[j], hard: h, land: lands[n++ % 4], // hid: the event stays a "?" until its countdown
      rule: j === 0 || h ? rules[(leg * 2 + j) % rules.length] : null, foe: j === 1 || h ? foes[(leg + j) % 4] : null, brew: exRoll() < 0.6 ? brews[(leg * 2 + j) % 6] : null, tier: exTier(leg, h ? 1 : 0) }; }));
  }
}
const exTier = (leg, plus) => Math.min(TIER_MAX, (landDef() || EX).tiers[leg] + plus + save.exp.danger - 1);
const exStar = grow => 1 + (grow >= EX.star2 ? 1 : 0) + (grow >= EX.star3 ? 1 : 0);
function exNew(hero, vetId, danger, seed, land) {
  if (!save.owned[hero] || (land && !landReady(land))) return false;
  const v = vetId ? (save.vets || []).find(o => o.id === vetId) : null;
  save.exp = { seed: seed === undefined ? (Date.now() ^ Math.floor(Math.random() * 1e9)) | 0 : seed | 0, rolls: 0, leg: 0, stage: 'route', pick: null, hero, grow: 0, gold: 0, stew: false, danger: exInt(danger, 1, save.exDanger || 1), vet: null, cards: exFreshCards(), offer: null, chests: [], log: [], cry: 0, land: land || 0, helps: land ? landHelps(vetId) : [] };
  const c = save.exp.cards; // one card per class, two for the raised hero's; the rest is found on the way
  for (const t of Object.keys(TYPE_CARDS)) c.off.push(...exShuffle(TYPE_CARDS[t]).slice(CHARS[hero].type === t ? 2 : 1));
  if (v) { const k = exSignature(v); save.exp.vet = { id: v.id, c: v.c, k }; exAddCard(k, c); if ((v.cards.ups[k] || []).length) c.ups[k] = [v.cards.ups[k][0]]; }
  if (landDef() && landDef().rule === 'feast') exAddCard(landMutants()[0], c); // v0.35: the hills show their rule from the first battle
  exMakeRoute(); writeSave(); return true;
}
// the veteran's best card: the most upgraded one it can carry
const exSignature = v => [...v.cards.own, ...TYPE_CARDS[CHARS[v.c].type].filter(k => !v.cards.off.includes(k))].sort((a, b) => (v.cards.ups[b] || []).length - (v.cards.ups[a] || []).length)[0];
const exUps = k => (save.exp.cards.ups[k] || []).length;
function exCardList(c) { const o = []; for (const t of Object.keys(TYPE_CARDS)) for (const k of TYPE_CARDS[t]) if (!c.off.includes(k)) o.push(k); return [...o, ...(c.own || []).filter(k => !c.off.includes(k))]; }
const exUsable = () => { const ts = exTypes(); return exCardList(save.exp.cards).filter(k => DCARDS[k].type === 'mutant' || ts.includes(DCARDS[k].type)); };
const exMissing = () => { const c = save.exp.cards, ts = exTypes(); return Object.keys(TYPE_CARDS).filter(t => ts.includes(t)).flatMap(t => TYPE_CARDS[t]).filter(k => c.off.includes(k) && !(c.cut || []).includes(k)); };
function exAddCard(k, c = saveCards()) {
  if (DCARDS[k].type === 'mutant') { if (!c.own.includes(k)) { c.own.push(k); c.off = c.off.filter(x => x !== k); return true; } }
  else if (c.off.includes(k)) { c.off = c.off.filter(x => x !== k); return true; }
  if ((c.ups[k] || []).length < EPI_MAX_UPS) (c.ups[k] = c.ups[k] || []).push(0); // already there: it gets stronger instead
  return false;
}
// which card inherits the power of melted card k: the most upgraded one of its class, else of the raised hero's
function exHeir(k) {
  const can = exUsable().filter(x => x !== k && exUps(x) < EPI_MAX_UPS), t = DCARDS[k].type, raised = CHARS[save.exp.hero].type;
  return can.sort((a, b) => (exFit(b) - exFit(a)) || ((DCARDS[b].type === t) - (DCARDS[a].type === t)) || ((DCARDS[b].type === raised) - (DCARDS[a].type === raised)) || exUps(b) - exUps(a))[0] || null;
}
const exCanMelt = k => exUsable().includes(k) && !!exHeir(k) && (DCARDS[k].type === 'mutant' || TYPE_CARDS[DCARDS[k].type].filter(x => !save.exp.cards.off.includes(x)).length > 1);
// the one choice between battles: road j
function exChoose(j) {
  const e = save.exp; if (!e || e.stage !== 'route' || !e.route[e.leg][j]) return false;
  e.pick = j; const camp = e.route[e.leg][j].camp; e.offer = null; e.stage = 'fight';
  if (camp === 'train') e.grow += 2; else if (camp === 'stew') e.stew = true;
  else {
    const raised = CHARS[e.hero].type, can = exShuffle(exUsable().filter(k => exUps(k) < EPI_MAX_UPS)).sort((a, b) => (DCARDS[b].type === raised) - (DCARDS[a].type === raised));
    if (camp === 'spark') e.offer = [...can.filter(k => DCARDS[k].type === raised).slice(0, 2), ...can.filter(k => DCARDS[k].type !== raised)].slice(0, 3);
    if (camp === 'melt') e.offer = exUsable().filter(exCanMelt);
    if (camp === 'card') { const mut = exShuffle(Object.keys(TRAITS).filter(t => t !== 'jackpot').map(exMutKey)).filter(k => !e.cards.own.includes(k)), miss = exShuffle(exMissing()); e.offer = e.land ? landOffer(exShuffle([...miss, ...mut])) : [...miss.slice(0, 2), ...mut].slice(0, 3); }
    if (camp === 'spark' && e.land) e.offer = landOffer([...e.offer, ...can.filter(k => !e.offer.includes(k))]);
    if (e.offer.length) e.stage = 'camp'; else { e.offer = null; e.grow += 1; } // nothing left to offer: a little training instead
  }
  writeSave(); return true;
}
// v0.34.1: what the camp can really do now. The everyday deck may have changed (through the menu) since the camp was entered, so melting
// looks at the cards of today; with nothing left the camp screen offers the same bit of training as a camp that had nothing from the start.
function exOffer() {
  const e = save.exp, camp = exNode().camp;
  return camp === 'melt' ? exUsable().filter(exCanMelt) : camp === 'spark' ? e.offer.filter(k => exUps(k) < EPI_MAX_UPS) : e.offer;
}
function exCampPick(k, i) {
  const e = save.exp; if (!e || e.stage !== 'camp') return false;
  const camp = exNode().camp, c = e.cards, now = exOffer();
  if (k === 'none') { if (now.length) return false; e.grow += 1; e.offer = null; e.stage = 'fight'; writeSave(); return true; }
  if (!now.includes(k)) return false;
  if (camp === 'spark') { c.tok = 1; if (!deckEdit('up', k, i)) return false; }
  else if (camp === 'melt') { const to = exHeir(k); if (!to || !exCanMelt(k)) return false; c.tok = 2; deckEdit('off', k); (c.cut = c.cut || []).push(k); deckEdit('up', to, 0); }
  else exAddCard(k);
  c.tok = 0; e.offer = null; e.stage = 'fight'; writeSave(); return true;
}

// ---------------- the battle ----------------
function exFight() {
  const e = save.exp, n = exNode(); if (!e || e.stage !== 'fight' || !n) return false;
  coop = false; coopMe = 0; curP = 0; musou = false; v17 = true; exBattle = true;
  runRegion = null; runRule = n.rule; runTier = n.tier; stage = UNLOCK_ALL;
  metaScreen = null; reset(); paused = false; confirmRetreat = false;
  renderDeckRow(); showMeta(null); return true;
}
{ const sr = startRun; startRun = (t, r) => { exBattle = false; return sr(t, r); }; } // every other way into a battle leaves the expedition (its save stays)
{ const st = startTutorial; startTutorial = () => { exBattle = false; return st(); }; }
{ const su = starUp; starUp = (c, gone) => { const all = [c, ...gone], lv = Math.max(...all.map(h => h.lvl || 1)); su(c, gone); if (all.some(h => h.raised)) { c.raised = true; c.lvl = lv; c.hp = heroMaxHp(c); } }; } // the raised hero stays raised through a merge
{ const ph = placeHero; placeHero = (side, c, star, b) => ph(side, side === ENEMY && exLive() ? exFoeChar(c) : c, star, b); }
// an enemy theme: half of its other heroes come as the theme class instead
function exFoeChar(c) { const f = exNode().foe; if (!f || CHARS[c].type === f) return c; const mates = CHAR_KEYS.filter(k => CHARS[k].type === CHARS[c].type), i = mates.indexOf(c); return i < 2 ? CHAR_KEYS.filter(k => CHARS[k].type === f)[i] : c; }
function exLandscape(k) {
  if (k === 'hill') return;
  if (k === 'mire' || k === 'terrace') { landGround(k); if (ruleIs('hills')) addRandomHills(heights); fieldCache.clear(); return; } // v0.35
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    let v = 1; const d = Math.hypot((x - 11.5) / 1.6, y - 6.5);
    if (k === 'ridge') v = Math.abs(x - 11.5) < 1 && y !== 3 && y !== 7 && y !== 10 ? 2 + (y % 4 === 1 ? 1 : 0) : 1;
    if (k === 'bowl') v = d < 3 ? 0 : d > 6 ? 2 : 1;
    heights[y][x] = v;
  }
  if (ruleIs('hills')) addRandomHills(heights);
  fieldCache.clear();
}
function battleFacts() { return { rebel: null, mutiny: false, swap: false, combo: 0, born: {}, lastId: 0, t: 0, types: {} }; }
function exSetup() { // from reset(), before eventsReset()
  exB = battleFacts(); if (!exLive()) return;
  const e = save.exp, n = exNode(); if (!n) return;
  exLandscape(n.land);
  for (const b of barracks) {
    const k = EX.vatHp * (b.side === ENEMY ? EX.foeVat * (n.boss ? EX.bossVat : 1) : 1); b.maxHp *= k; b.hp = b.maxHp;
    if (b.side === ENEMY) { b.power += (landDef() || EX).foePower[e.leg] + (e.danger - 1) * EX.dangerPower + (n.boss ? EX.bossPower : 0); if (n.brew) b.ingr = { [n.brew]: 4 }; }
    else if (e.stew) b.mutQ = Array.from({ length: 3 }, () => TRAITS_PLAIN[Math.floor(Math.random() * TRAITS_PLAIN.length)]);
  }
  gold += e.gold + (e.stew ? 6 : 0);
  const at = barracks[0], put = (c, star) => { const t = freeTileNear(at), h = makeHero(PLAYER, c, star, t.x, t.y); h.hp = heroMaxHp(h); return h; };
  const h = put(e.hero, exStar(e.grow)); h.raised = true; h.lvl = charLvl(e.hero) + EX.growLvl * e.grow; h.hp = heroMaxHp(h);
  if (e.vet) put(e.vet.c, 1).vet = true;
  landSetup(); // v0.35
}
const TRAITS_PLAIN = Object.keys(TRAITS).filter(t => t !== 'jackpot');
function exEvent(a, b) { // what eventsReset() should set up here; undefined = the usual roll, null = no event
  if (!exLive()) return undefined;
  const k = exNode().ev; if (k === 'calm') return null;
  return { kind: k === 'swap' ? 'swap' : 'mutiny', both: k === 'mutiny2', at: EX.evFrom + EX.evSpread * b };
}
function exTick() { // from eventsTick(): what happened in this battle (for the chests), and the second event of a twin
  const F = exB; if (!F || gameOver) return;
  if (exLate() && !F.late) { F.late = true; banner(L('🔥 솥이 달아오른다! 이제 집도 솥도 버텨 주지 않는다', '🔥 The pots boil over! No more shelter, cauldrons crack fast'), '#ff9a4a', 3, 22); }
  if (exLive() && time >= EX.limit) { gameOver = evLeft(PLAYER) > evLeft(ENEMY) ? 'win' : 'lose'; overBy = 'limit'; banner(gameOver === 'win' ? L('해가 졌다: 내 솥이 더 성하다!', 'Sundown: my cauldrons held up better!') : L('해가 졌다: 적의 솥이 더 성하다', 'Sundown: theirs held up better'), '#ffd24a', 3, 26); return; }
  F.combo = Math.max(F.combo, combo.n - (combo.half || 0)); // v0.35: the fen's halves do not count for the streak chest
  if (exLive()) landTick(); // v0.35
  if (ev && ev.state === 'done') { if (ev.kind !== 'mutiny') F.swap = true; else if (ev.log.mine) F.mutiny = true; }
  if (exLive() && ev && exNode().ev === 'double' && ev.kind === 'mutiny' && (ev.state === 'done' || ev.state === 'skipped') && time > (ev.doneAt || time) + EX.twinGap)
    ev = { kind: 'swap', at: time + EVENT.warn, both: false, state: 'wait', mark: [-1, -1], vats: null, melts: 0, syms: [], doneAt: 0, log: null };
  if (time < F.t) return; F.t = time + 0.5;
  let mx = F.lastId; for (const u of units) if (u.id > F.lastId) { mx = Math.max(mx, u.id); if (u.side === PLAYER) { if (u.isHero) F.types[u.type] = (F.types[u.type] || 0) + 1; else for (const t of traitsOf(u)) F.born[t] = (F.born[t] || 0) + 1; } } F.lastId = mx;
}
// goal line text while an expedition battle runs: the time left until the cauldrons are compared
const exGoal = () => { if (!exLive() || gameOver) return ''; const s = Math.max(0, Math.ceil(EX.limit - time)); return L(' · 해 질 때까지 ', ' · sundown in ') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + (s <= 60 ? (evLeft(PLAYER) > evLeft(ENEMY) ? L(' (내 솥이 우세)', ' (I lead)') : L(' (적 솥이 우세)', ' (they lead)')) : ''); };
const exLate = () => exLive() && time > EX.crackAt; // the last stretch: no comeback help, no shelter at home, cauldrons crack faster and faster
function exMarks() { // name tags on the board: whom I am raising, and the veteran
  if (!exLive() || gameOver) return;
  for (const h of units) if ((h.raised || h.vet) && h.hp > 0 && h.side === PLAYER) { const [x, y] = unitPos(h), [X, Y] = P(x, y); evTag(h.raised ? '⭐ ' + L('제자', 'Pupil') : '🎖 ' + L('고참', 'Veteran'), X, Y - 40, h.raised ? '#ffe680' : '#9ff0c0', mobile ? 13 : 10); }
  landMarks();
}

// ---------------- chests ----------------
const EX_CHEST = {
  card:  { col: '#5fb0ff', name: L('카드 상자', 'Card chest') },
  spark: { col: '#ffe680', name: L('번뜩임 상자', 'Epiphany chest') },
  mut:   { col: '#ff9a4a', name: L('배신자의 상자', 'Mutineer\'s chest') },
  shard: { col: '#c79bff', name: L('뒤바뀐 상자', 'Swapped chest') },
  tok:   { col: '#c79bff', name: L('뒤바뀐 상자', 'Swapped chest') },
  cry:   { col: '#7fe3ff', name: L('작은 상자', 'Small chest') },
  pull:  { col: '#9ff0c0', name: L('영웅 상자', 'Hero chest') },
};
const topKey = o => Object.keys(o).sort((a, b) => o[b] - o[a])[0];
// the trait of the mutineer I brought down (a plain slime counts as a grudge), or null
const rebelTrait = F => F.rebel ? (F.rebel.find(t => DCARDS[exMutKey(t)]) || 'grudge') : null;
function exChests() {
  const F = exB, n = exNode(), e = save.exp, out = [], miss = exMissing(), top = topKey(F.types);
  const mineType = miss.filter(k => DCARDS[k].type === top), k = mineType.length ? exAny(mineType) : miss.length ? exAny(miss) : null;
  const got = e.land ? landChest(k) : { k };
  if (got.k || got.opts) out.push({ kind: 'card', ...got, why: got.opts ? L('이 땅에서 주운 카드', 'Found in this land') : DCARDS[got.k].type === 'mutant' ? L('밥 냄새를 맡고 따라온 부하', 'A minion that followed the smell of food') : mineType.includes(got.k) ? L('가장 많이 내보낸 ' + HERO_TYPES[top].name + '의 카드', 'You fielded ' + HERO_TYPES[top].name + 's the most') : L('전장에서 주운 카드', 'Found on the battlefield') });
  if (F.mutiny) out.push(rebelTrait(F) ? { kind: 'mut', k: exMutKey(rebelTrait(F)), why: L('쓰러뜨린 배신자가 부하가 됨', 'The mutineer you beat now serves you') } : { kind: 'cry', n: 25, why: L('배신자는 달아나고 봇짐만 남음', 'The mutineer got away, but dropped a purse') });
  if (F.swap) out.push({ kind: 'shard', n: 2, why: L('솥 교환을 버텨 냄', 'You made it through the cauldron swap') });
  const lv = [...battleEpi].filter(x => exUps(x) < EPI_MAX_UPS && !save.exp.cards.off.includes(x));
  if (lv.length) out.push({ kind: 'spark', k: exAny(lv), why: L('전투 중 레벨업한 영웅의 카드', 'A hero leveled up in battle') });
  const born = topKey(F.born);
  if (n.hard && !n.boss) out.push(born && born !== 'jackpot' && !out.some(c => c.k === exMutKey(born)) ? { kind: 'mut', born: true, k: exMutKey(born), why: L('험한 길: 가장 많이 태어난 ' + TRAITS[born].name + ' 돌연변이', 'Hard road: ' + TRAITS[born].name + ' mutants were born the most') } : { kind: 'cry', n: 40, why: L('험한 길의 몫', 'Your share of the hard road') });
  if (F.combo >= (landDef() || EX).comboChest) out.push({ kind: 'pull', why: L('한 번에 ' + F.combo + '마리 연속 처치!', 'A ' + F.combo + '-kill streak!') + (e.land && landDef().rule === 'mud' ? L(' (갈라진 반쪽 빼고)', ' (halves not counted)') : '') });
  else if (!out.length || time < EX.fastSecs) out.push({ kind: 'cry', n: 30, why: time < EX.fastSecs ? L('빠른 승리', 'A quick win') : L('승리 수당', 'Victory pay') });
  return out;
}
// a normal win: its hero pulls (already saved) wait in chests, plus one for the event that hit this battle
function winChests(pulls) {
  const out = pulls.map(p => ({ kind: 'pull', pull: p, done: true, why: L('승리의 몫', 'Spoils of victory') })), F = exB || battleFacts();
  if (F.mutiny && F.rebel && deckOn()) { const k = exMutKey(rebelTrait(F)), c = saveCards(), room = c.own.includes(k) ? (c.ups[k] || []).length < EPI_MAX_UPS : c.own.length < EX.ownMax;
    out.push(room ? { kind: 'mut', k, why: L('쓰러뜨린 배신자가 부하가 됨', 'The mutineer you beat now serves you') } : { kind: 'cry', n: 40, why: L('배신자 카드가 이미 가득 (최대 ' + EX.ownMax + '장)', 'Your mutineer cards are full (max ' + EX.ownMax + ')') }); }
  else if (F.swap && deckOn()) out.push(saveCards().tok < 3 ? { kind: 'tok', why: L('솥 교환을 버텨 냄', 'You made it through the cauldron swap') } : { kind: 'cry', n: 40, why: L('솥 교환을 버텨 냄', 'You made it through the cauldron swap') });
  for (const c of out) if (!c.done) chestGrant(c); // everything of a normal win is banked at once; the chests only reveal it
  return out;
}
function chestGrant(ch) {
  if (ch.done || chestAsks(ch)) return; ch.done = true;
  if (ch.kind === 'card' || ch.kind === 'mut') ch.up = !exAddCard(ch.k);
  else if (ch.kind === 'spark') { const c = saveCards(); if (!c.pend.includes(ch.k)) c.pend.push(ch.k); }
  else if (ch.kind === 'shard') save.exp.gold += ch.n;
  else if (ch.kind === 'tok') saveCards().tok = Math.min(3, saveCards().tok + 1);
  else if (ch.kind === 'cry') { save.crystals += ch.n; }
  else if (ch.kind === 'pull') ch.pull = pullChar();
}
const chestList = () => metaScreen === 'exchest' ? save.exp.chests : lastResult && lastResult.chests || [];
function chestOpen(i) { const ch = chestList()[i]; if (!ch || ch.open) return false; chestGrant(ch); ch.open = true; exJust = i; writeSave(); return true; }
const chestSvg = (col, open) => '<svg viewBox="0 0 90 78" class="chsvg' + (open ? ' op' : '') + '"><ellipse cx="45" cy="72" rx="32" ry="5" fill="#0006"/><path d="M13 36h64l-6 30q-1 5-7 5H26q-6 0-7-5z" fill="#4a3a52" stroke="#1a1320" stroke-width="3"/><path d="M17 46h56l-2 8H19z" fill="' + col + '"/><circle cx="35" cy="59" r="3" fill="#fff"/><circle cx="55" cy="59" r="3" fill="#fff"/><circle cx="35.6" cy="59.6" r="1.4"/><circle cx="55.6" cy="59.6" r="1.4"/><path d="M40 64q5 4 10 0" stroke="#1a1320" stroke-width="2" fill="none"/>' +
  '<g class="lid"><path d="M10 36q2-20 35-20t35 20z" fill="#64506e" stroke="#1a1320" stroke-width="3"/><path d="M12 36h66" stroke="' + col + '" stroke-width="5"/><circle cx="45" cy="13" r="5" fill="' + col + '" stroke="#1a1320" stroke-width="2.5"/></g></svg>'; // a lidded pot with a face: the game's own chest
function chestHtml(ch, i) {
  const C = EX_CHEST[ch.kind];
  if (!ch.open) return '<button class="chest" style="--cc:' + C.col + '" data-act="chopen" data-arg="' + i + '">' + chestSvg(C.col) + '<b>' + (ch.born ? L('돌연변이 상자', 'Mutant chest') : C.name) + '</b><span class="note">' + ch.why + '</span></button>';
  if (chestAsks(ch)) return '<div class="chest open ask" style="--cc:' + C.col + '"><b>📖 ' + L('하나만 고르세요', 'Choose one') + '</b><div class="xopts">' + ch.opts.map((k, j) => '<button data-act="chpick" data-arg="' + i + ':' + j + '">' + exCardFace(k, saveCards()) + '</button>').join('') + '</div>' + (landHelp('mage') ? '<span class="note">' + L('마법사 영주 덕에 셋', 'Three, thanks to your mage lord') + '</span>' : '') + '</div>';
  let b = '', c = ch.k && exCardFace(ch.k, exDeck() || save.cards || exFreshCards());
  if (ch.kind === 'pull') { const p = ch.pull, tag = p.kind === 'new' ? L('신규!', 'New!') + (save.deck.includes(p.c) ? L(' (덱에 추가됨)', ' (added to deck)') : '') : p.kind === 'bt' ? L('돌파 ', 'Breakthrough ') + p.bt + (p.unlock ? L(' · 패시브 강화!', ' · Passive up!') : '') : L('최대 돌파: +', 'Max breakthrough: +') + BT_MAXED_REFUND + ' ' + CRY;
    b = '<div class="xface">' + exPortrait(p.c, 62) + '<b style="color:' + CHARS[p.c].color + '">' + CHARS[p.c].name + '</b><span style="color:#9f9">' + tag + '</span></div>'; }
  else if (ch.kind === 'card' || ch.kind === 'mut') b = c + '<span style="color:#9f9">' + (ch.up ? L('이미 있음: 위력 x1.4', 'Already yours: power x1.4') : L('덱에 들어옴', 'Added to your deck')) + '</span>';
  else if (ch.kind === 'spark') { const pend = saveCards().pend.includes(ch.k); b = c + (pend ? sparkButtons(ch.k) : '<span style="color:#9f9">' + L('강화 완료', 'Upgraded') + '</span>'); }
  else b = '<div class="xface"><span class="big">' + (ch.kind === 'shard' ? '💰' : ch.kind === 'tok' ? '🛠' : '<span class="cry">' + CRY + '</span>') + '</span><b>' + (ch.kind === 'shard' ? L('남은 원정 동안 시작 골드 +' + ch.n, 'Starting gold +' + ch.n + ' for the rest of the run') : ch.kind === 'tok' ? L('카드 덱 손보기 +1', 'Card deck edit +1') : L('크리스탈 +', 'Crystals +') + ch.n) + '</b></div>';
  return '<div class="chest open' + (exJust === i ? ' just' : '') + '" style="--cc:' + C.col + '">' + (exJust === i ? '<i class="burst"></i>' : '') + b + '<span class="note">' + ch.why + '</span></div>';
}
const sparkButtons = k => '<div>' + DCARDS[k].up.map((u, i) => '<button class="mb small" data-act="epi" data-arg="' + k + ':' + i + '" style="border-color:#ffe680">' + u.name + ' (' + epiText(u) + ')</button>').join('') + '</div>';
const chestRow = list => '<div class="chests">' + list.map(chestHtml).join('') + '</div>';

// ---------------- the end of a battle and of a run ----------------
function exFinish(win) { // from endRun()
  const e = save.exp, n = exNode(), foes = barracks.filter(b => b.startSide === ENEMY);
  const progress = win ? 1 : foes.reduce((s, b) => s + (b.side === PLAYER ? 1 : (b.maxHp - Math.max(0, b.hp)) / b.maxHp), 0) / Math.max(1, foes.length);
  const rw = runRewards(win, progress, time, runTier); save.crystals += rw.crystals; save.runs++; e.cry += rw.crystals;
  e.log.push({ place: n.place, ev: n.ev, win, t: Math.round(time), hard: n.hard }); e.stew = false;
  lastResult = { ex: true, win, tier: runTier, progress, time, rw, pulls: [] };
  if (win) { e.grow++; e.chests = exChests(); e.stage = 'chest'; } else exEnd(false);
  exJust = -1; writeSave(); resultAt = rt + 1.2; return lastResult;
}
function exNext() { // from the chests on
  const e = save.exp; if (!e || e.stage !== 'chest') return;
  e.chests.forEach((c, i) => { if (c.open && chestAsks(c)) chestPick(i, 0); });
  if (e.leg === EX.legs - 1) exEnd(true); else { e.leg++; e.pick = null; e.chests = []; e.stage = 'route'; }
  exJust = -1; writeSave();
}
function exEnd(clear) { // v0.35: giving up before any battle is finished pays nothing
  const e = save.exp, wins = e.log.filter(l => l.win).length, fought = e.log.length > 0, crystals = !fought ? 0 : Math.round((EX.endBase + EX.endWin * wins + (clear ? EX.endClear : 0)) * (1 + 0.25 * (e.danger - 1)));
  save.crystals += crystals; const pulls = Array.from({ length: fought ? 1 + Math.floor(wins / 2) : 0 }, () => pullChar());
  if (fought) save.exRuns = (save.exRuns || 0) + 1; let up = 0, vet = null;
  if (clear && e.danger >= (save.exDanger || 1) && e.danger < EX.dangerMax) up = save.exDanger = e.danger + 1;
  if (wins) { // one battle won is enough to be remembered
    const c = e.cards; vet = Math.max(0, ...save.vets.map(v => v.id)) + 1;
    save.vets.push({ id: vet, c: e.hero, grow: e.grow, wins, danger: e.danger, secs: e.log.reduce((s, l) => s + l.t, 0), at: Date.now(), cards: exCleanCards({ ...c, pend: [], tok: 0 }) });
    if (save.vets.length > EX.vetMax) { const w = save.vets.slice(0, -1).filter(v => !lordOf(v.id)).sort((a, b) => a.wins - b.wins || a.danger - b.danger || a.id - b.id)[0]; save.vets = save.vets.filter(v => v !== w); }
  }
  e.stage = 'end'; e.end = { clear, wins, crystals, pulls, up, vet };
  if (clear && e.land) { e.end.first = landTake(e.land); landLordPick = null; } // v0.35
}
// sounds of these screens, through src/sound.js (v0.33.1); silent without it
function exSnd(what, kind) {
  if (typeof sndReady === 'undefined' || !sndReady()) return;
  const m = sndM, p = (n, at, semi, k) => sndPlay(m, n, at, semi, k === undefined ? 1 : k), run = (n, at, a, gap) => a.forEach((x, i) => p(n, at + i * gap, x));
  if (what === 'chest') { p('cork', 0, 0, 1.2); p('boing', 0.04, kind === 'mut' ? -7 : 0, 0.7); // the lid, then what was inside
    if (kind === 'mut') { p('birth', 0.1, -3); run('bell', 0.2, [0, 3, 7], 0.08); } else if (kind === 'pull') { run('horn', 0.1, [0, 7], 0.16); run('bell', 0.2, [7, 12, 15, 19], 0.06); }
    else if (kind === 'cry' || kind === 'shard') run('coin', 0.1, [0, 5, 2, 7], 0.1); else { p('card', 0.1); run('bell', 0.18, [7, 12, 19], 0.06); } }
  else if (what === 'all') { run('cork', 0, [0, 3, 5, 7], 0.09); p('boing', 0.05, 0); run('bell', 0.35, [0, 3, 7, 12, 15, 19], 0.06); run('coin', 0.5, [0, 5, 2], 0.1); }
  else if (what === 'camp') { if (kind === 'melt') SND_BIG.meltHero(m, 0); else if (kind === 'train') SND_BIG.level(m, 0); else if (kind === 'stew') { p('gulp', 0, -5, 1.6); p('plop', 0.25, -4, 1.6); } else SND_BIG.card(m); }
  else if (what === 'road') run('wood', 0, [-5, 0, -5, 0], 0.13);
  else if (what === 'clear') SND_BIG.milestone(m, 40);
}
const EX_SCREEN = { route: 'exroute', fight: 'exroute', camp: 'excamp', chest: 'exchest', end: 'exend' };
const exScr = () => save.exp.stage === 'end' ? landEndScreen(save.exp) : EX_SCREEN[save.exp.stage]; // v0.35: a taken land needs a lord, then tells its piece
function exShow() { exConfirm = false; showMeta(save.exp ? exScr() : 'exstart'); metaEl.scrollTop = 0; }

function exAction(act, arg) {
  const e = save.exp;
  if (act.startsWith('land')) { landAction(act, arg); return; } // v0.35
  if (act === 'chpick') { const [i, j] = arg.split(':'); if (chestPick(+i, +j)) exSnd('camp', 'card'); renderMeta(); return; }
  if (act === 'chopen') { if (chestOpen(+arg)) exSnd('chest', chestList()[+arg].kind); renderMeta(); return; }
  if (act === 'chall') { exSnd('all'); chestList().forEach((c, i) => chestOpen(i)); exJust = -2; renderMeta(); return; }
  if (act === 'exopen') { exJust = -1; if (!e && !landReady(exPick.land)) { exPick.land = landNext() || 1; exPick.danger = 0; } if (!e) { exPick = { hero: save.deck.includes(exPick.hero) ? exPick.hero : save.deck[0], vet: save.vets.some(v => v.id === exPick.vet) ? exPick.vet : null, danger: exPick.danger || (landOwned(exPick.land) && save.exDanger) || 1, land: exPick.land }; } exShow(); return; }
  if (act === 'exhero') exPick.hero = arg;
  else if (act === 'exvet') exPick.vet = exPick.vet === +arg ? null : +arg;
  else if (act === 'exdanger') exPick.danger = +arg;
  else if (act === 'exbegin') { if (!e && exNew(exPick.hero, exPick.vet, exPick.danger, undefined, exPick.land)) { exShow(); return; } }
  else if (act === 'exroad') { if (exChoose(+arg)) { exSnd(exNode().camp === 'train' || exNode().camp === 'stew' ? 'camp' : 'road', exNode().camp); if (save.exp.stage === 'fight') exFight(); else exShow(); return; } }
  else if (act === 'excamp') { const [k, i] = arg.split(':'); if (exCampPick(k, +i || 0)) { exSnd('camp', k === 'none' ? 'train' : exNode().camp); exFight(); return; } }
  else if (act === 'exfight') { if (exFight()) return; }
  else if (act === 'exnext') { exNext(); if (e.stage === 'end') exSnd('clear'); exShow(); return; }
  else if (act === 'exquit') { if (!exConfirm) exConfirm = true; else { exConfirm = false; exEnd(false); writeSave(); exShow(); return; } }
  else if (act === 'exdone') { delete save.exp; exBattle = false; exView = null; landSel = null; writeSave(); metaAction(arg || 'map'); return; }
  else if (act === 'exview') exView = exView === +arg ? null : +arg;
  renderMeta();
}

// ---------------- screens ----------------
// a small original portrait per class, in the character's color
function exPortrait(c, s) {
  const { type, color } = CHARS[c], gear = {
    spear: '<path d="M66 6 72 20 66 26 60 20z" fill="#dfe6f2"/><path d="M66 24V84" stroke="#9a7348" stroke-width="4"/><path d="M22 34q18-22 36 0z" fill="' + color + '"/><path d="M40 12v10" stroke="' + color + '" stroke-width="5"/>',
    archer: '<path d="M20 40q4-28 20-28t20 28q-20-12-40 0z" fill="' + color + '"/><path d="M62 26q18 24 0 48" fill="none" stroke="#b98a52" stroke-width="4"/><path d="M62 26V74" stroke="#eee" stroke-width="1.2"/>',
    mage: '<path d="M14 36 40 2 66 36z" fill="' + color + '"/><path d="M12 36h56" stroke="' + color + '" stroke-width="6"/><circle cx="68" cy="52" r="8" fill="' + color + '" stroke="#fff"/><path d="M68 60V84" stroke="#7a5a8a" stroke-width="4"/>',
    knight: '<path d="M22 44V28q18-20 36 0v16z" fill="#aab4c6"/><path d="M40 14V44M24 36h32" stroke="#4a5364" stroke-width="4"/><path d="M40 14q14-12 20 2-10-2-20-2z" fill="' + color + '"/><path d="M58 52h20v14q-4 12-10 14-7-3-10-14z" fill="' + color + '" stroke="#fff"/>' }[type];
  return '<svg viewBox="0 0 80 88" width="' + s + '" height="' + s * 1.1 + '" class="xport"><rect x="1" y="1" width="78" height="86" rx="9" fill="' + shade(color, 0.28) + '" stroke="' + color + '" stroke-width="2"/><path d="M12 86q4-26 28-26t28 26z" fill="' + shade(color, 0.6) + '"/><circle cx="40" cy="42" r="16" fill="#f1cda4"/><circle cx="34" cy="43" r="2.2"/><circle cx="46" cy="43" r="2.2"/><path d="M35 50q5 4 10 0" stroke="#643" stroke-width="2" fill="none"/>' + gear + '</svg>';
}
const exTypeName = k => DCARDS[k].type === 'mutant' ? L('돌연변이', 'Mutant') : HERO_TYPES[DCARDS[k].type].name;
const EX_TCOL = { spear: '#ff9a5a', archer: '#8fe0a8', mage: '#c79bff', knight: '#9fc0ff', mutant: '#ff8ad0' };
const exCardFace = (k, c) => { const u = (c.ups[k] || []).map(i => DCARDS[k].up[i]); return '<div class="xcard" style="--tc:' + EX_TCOL[DCARDS[k].type] + '"><span class="ic">' + DCARDS[k].icon + '</span><b>' + DCARDS[k].name + (u.length ? ' <i>+' + u.length + '</i>' : '') + '</b><span class="tn">' + exTypeName(k) + '</span>' + landFitTag(k) + '<span class="ds">' + DCARDS[k].desc + '</span>' + (u.length ? '<span class="up">' + u.map(x => x.name).join(', ') + '</span>' : '') + '</div>'; };
const exChip = (k, c) => '<span class="xchip" style="--tc:' + EX_TCOL[DCARDS[k].type] + '" title="' + DCARDS[k].desc + '">' + (exFit(k) ? LANDS[fitLand()].ruleIcon : '') + DCARDS[k].icon + ' ' + DCARDS[k].name + ((c.ups[k] || []).length ? ' <b>+' + c.ups[k].length + '</b>' : '') + '</span>';
const exPlace = n => { const D = landDef(), all = D ? D.places : EX_PLACES; return n.boss || n.place < 0 ? (D ? D.bossPlace : EX_BOSS_PLACE) : all[n.place] || all[0]; };
const exGrowTxt = g => '★'.repeat(exStar(g)) + ' ' + L('성장 ', 'growth ') + g;
function exBar() {
  const e = save.exp, c = e.cards, list = exUsable();
  return '<div class="cc xbar">' + exPortrait(e.hero, 48) + '<div><b style="color:' + CHARS[e.hero].color + '">' + CHARS[e.hero].name + '</b> <span style="color:#ffd24a">' + exGrowTxt(e.grow) + '</span>' + (e.gold ? ' <span class="note">' + L('시작 골드 +', 'starting gold +') + e.gold + '</span>' : '') + (e.vet ? ' <span class="note">🎖 ' + L('고참 ', 'veteran ') + CHARS[e.vet.c].name + '</span>' : '') + '<div class="xchips">' + landHelpChips() + '</div>' +
    '<div class="xchips">' + list.map(k => exChip(k, c)).join('') + '</div></div></div>';
}
function exMap() {
  const e = save.exp;
  return '<div class="xroute">' + e.route.map((leg, i) => '<div class="xleg' + (i === e.leg ? ' now' : i < e.leg ? ' past' : '') + '"><span class="note">' + (i + 1) + '</span>' + leg.map((n, j) => {
    const L_ = e.log[i], taken = L_ ? L_.place === n.place : i === e.leg && e.pick === j, see = !n.hid;
    return '<div class="xdot' + (taken ? ' on' : '') + (n.boss ? ' boss' : '') + '" title="' + exPlace(n) + '">' + (L_ && taken ? (L_.win ? '✔' : '✖') : see ? EX_EV[n.ev].icon : '❔') + '<small>' + EX_CAMP[n.camp].icon + (n.hard ? '💀' : '') + '</small></div>'; }).join('') + '</div>').join('<i class="xline"></i>') + '</div>';
}
function exRoad(n, j) {
  const E = n.hid ? { icon: '❔', name: L('알 수 없는 사건', 'Unknown event'), desc: L('카운트다운이 시작돼야 알 수 있음', 'you learn it when the countdown starts') } : EX_EV[n.ev], C = EX_CAMP[n.camp];
  const row = (i, a, b) => '<div class="xr"><span>' + i + '</span><div><b>' + a + '</b> <span class="ds">' + b + '</span></div></div>';
  return '<button class="xroad' + (n.hard ? ' hard' : '') + '" data-act="exroad" data-arg="' + j + '"><span class="pl">' + exPlace(n) + ' <em>' + L('티어 ', 'Tier ') + n.tier + '</em></span>' + row(C.icon, C.name, C.desc) + row(E.icon, E.name, E.desc) +
    (n.rule ? row('📜', RULES[n.rule].name, RULES[n.rule].desc) : '') + (n.foe ? row('⚔', L(HERO_TYPES[n.foe].name + ' 부대', HERO_TYPES[n.foe].name + ' company'), L('적 영웅 대부분이 이 직업', 'most enemy heroes are of this class')) : '') +
    (n.boss && landDef() ? row('👑', REGIONS[save.exp.land].lord, L('이 땅의 영주가 직접 싸웁니다. 쓰러뜨리면 재주도 멈춥니다', 'the lord of this land fights in person; bring them down and their trick stops')) : '') +
    (n.brew && !(landDef() && landDef().brew === n.brew) ? row(SYMS[n.brew].icon, L(TRAITS[SYMS[n.brew].trait].name + ' 솥', TRAITS[SYMS[n.brew].trait].name + ' brew'), L('적 슬라임이 자주: ', 'enemy slimes often: ') + TRAITS[SYMS[n.brew].trait].desc) : '') + row('⛰', EX_LANDS[n.land], '') +
    (n.hard && !n.boss ? row('💀', L('험한 길', 'Hard road'), L('더 센 적, 상자 하나 더', 'stronger foes, one more chest')) : '') + '</button>';
}
function exVetCard(v, act) {
  const list = exCardList(v.cards).filter(k => DCARDS[k].type === 'mutant' || DCARDS[k].type === CHARS[v.c].type || (v.cards.ups[k] || []).length), k = exSignature(v), open = act !== 'exview' || exView === v.id;
  return '<button class="xvet' + (act === 'exvet' && exPick.vet === v.id ? ' on' : '') + '" data-act="' + act + '" data-arg="' + v.id + '">' + exPortrait(v.c, 52) + '<div><b style="color:' + CHARS[v.c].color + '">' + CHARS[v.c].name + '</b> <span style="color:#ffd24a">' + exGrowTxt(v.grow) + '</span><br><span class="note">' + (v.wins >= EX.legs ? '👑 ' + L('완주', 'Cleared') : L(v.wins + '승', v.wins + ' won')) + L(' · 위험도 ', ' · danger ') + v.danger + ' · ' + Math.floor(v.secs / 60) + ':' + String(Math.floor(v.secs % 60)).padStart(2, '0') + '</span>' + (lordOf(v.id) ? '<br><span style="color:#9ff0c0">🏰 ' + L(landName(lordOf(v.id)) + '의 영주', 'Lord of ' + landName(lordOf(v.id))) + (act === 'exvet' ? L(': 데려가면 그 땅의 도움이 꺼짐', ': taking them turns that land\'s help off') : '') + '</span>' : '') +
    (act === 'exvet' ? '<br><span class="note">' + L('가져오는 카드: ', 'Brings: ') + '</span>' + (k ? exChip(k, { ups: { [k]: (v.cards.ups[k] || []).slice(0, 1) } }) : '') : '<div class="xchips">' + (open ? exCardList(v.cards) : list).map(x => exChip(x, v.cards)).join('') + '</div>') + '</div></button>';
}
const exVetSection = () => '<h3>🎖 ' + L('원정에서 키운 영웅', 'Heroes raised on expeditions') + ' (' + save.vets.length + '/' + EX.vetMax + ')</h3>' + (save.vets.length ? '<div class="xvets">' + save.vets.slice().reverse().map(v => exVetCard(v, 'exview')).join('') + '</div>' : '<div class="note">' + L('원정에서 한 번이라도 이기면 키운 영웅이 덱과 함께 여기 남습니다.', 'Win at least one expedition battle and the hero you raised stays here with its deck.') + '</div>');
function exHtml(scr) {
  const e = save.exp, menu = '<button class="mb" data-act="menu">← ' + L('메뉴 (원정은 저장됨)', 'Menu (the run is saved)') + '</button>';
  if (scr === 'exlord' && landOwned(landSeat())) return landLordHtml(); // v0.35
  if (!e && scr !== 'exstart') scr = 'exstart';
  if (scr === 'exstory') return landStoryHtml();
  if (scr === 'exstart') {
    const mx = save.exDanger || 1;
    const r = landReady(exPick.land) ? exPick.land : 1; exPick.land = r;
    return '<h2>🧭 ' + L(landName(r) + ' 원정', 'Expedition: ' + landName(r)) + '</h2>' + landRuleHtml(r) + '<div class="sub">' + L('다섯 전투를 이어서. 카드 몇 장으로 시작해 상자와 갈림길에서 덱을 키웁니다. 마지막 전투에서 영주를 이기면 이 땅은 내 것입니다. 지면 끝나지만 보상은 남고, 키운 영웅은 컬렉션에 남습니다.', 'Five battles in a row. Start with a few cards and grow the deck through chests and forks in the road. Beat the lord in the last battle and the land is yours. A loss ends the run but still pays, and the hero you raised stays in your collection.') + '</div>' +
      '<h3>' + L('누구를 키울까?', 'Whom will you raise?') + '</h3><div class="xheroes">' + save.deck.map(c => '<button class="xhero' + (exPick.hero === c ? ' on' : '') + '" data-act="exhero" data-arg="' + c + '">' + exPortrait(c, 60) + '<b style="color:' + CHARS[c].color + '">' + CHARS[c].name + '</b><span class="note">' + typeName(c) + ' Lv' + charLvl(c) + '</span></button>').join('') + '</div>' +
      '<div class="note">' + L('모든 전투를 처음부터 함께 시작하고, 이길 때마다 강해집니다. 이 직업의 카드는 두 장으로 시작합니다.', 'Starts every battle on the field and grows with each win. You begin with two cards of this class.') + '</div>' +
      (save.vets.length ? '<h3>🎖 ' + L('고참 한 명 데려가기 (선택)', 'Bring one veteran (optional)') + '</h3><div class="note">' + L('1성으로 함께 싸우고, 가장 많이 다듬은 카드 한 장만 (강화 1번까지) 가져옵니다.', 'Fights along at 1★ and brings only its most polished card (with one upgrade at most).') + '</div><div class="xvets">' + save.vets.slice().reverse().map(v => exVetCard(v, 'exvet')).join('') + '</div>' : '') + landHelpList(exPick.vet) +
      (mx > 1 ? '<h3>' + L('위험도', 'Danger') + '</h3>' + Array.from({ length: mx }, (_, i) => '<button class="mb" data-act="exdanger" data-arg="' + (i + 1) + '"' + (exPick.danger === i + 1 ? ' style="border-color:#ffd24a;color:#ffd24a"' : '') + '>' + (i + 1) + '</button>').join('') + ' <span class="note">' + L('높을수록 적이 세고 보상이 많음', 'higher: stronger foes, better pay') + '</span>' : '') +
      '<div style="margin-top:14px"><button class="mb big go" data-act="exbegin">▶ ' + L('원정 떠나기', 'Set out') + '</button><button class="mb" data-act="map">← ' + L('지도', 'Map') + '</button></div>';
  }
  if (scr === 'exroute') {
    const f = e.stage === 'fight';
    return '<h2>🧭 ' + (e.land ? landName(e.land) + ' ' : L('원정 ', 'Expedition ')) + (e.leg + 1) + '/' + EX.legs + ' <span class="note">' + L('위험도 ', 'danger ') + e.danger + '</span></h2>' + (e.land ? landSpeech(e.land, LANDS[e.land].lines.start[e.leg]) + landRuleHtml(e.land) : '') + exMap() + '<div class="note">' + L('위 그림: 전투에서 터질 사건 (❔ 모름). 아래 그림: 가는 길에 할 일. 💀 험한 길.', 'Top icon: the event in that battle (❔ unknown). Bottom icon: the stop on the way. 💀 Hard road.') + '</div>' + exBar() +
      (e.cards.pend.length ? '<h3 style="color:#ffe680">✨ ' + L('번뜩임', 'Epiphany') + '</h3>' + e.cards.pend.map(k => '<div class="cc">' + exChip(k, e.cards) + sparkButtons(k) + '</div>').join('') : '') +
      (f ? '<h3>' + exPlace(exNode()) + '</h3><button class="mb big go" data-act="exfight">⚔ ' + L('전투 시작', 'Start the battle') + '</button><div class="note">' + L('전투 도중에 닫은 판은 그 전투의 처음부터 다시 시작합니다.', 'A battle you closed midway starts over from its beginning.') + '</div>'
         : '<h3>' + (e.route[e.leg].length > 1 ? L('어느 길로 갈까? 가는 길에 할 일과 다음 전투가 함께 정해집니다', 'Which road? It decides both the stop on the way and the next battle') : L('마지막 전투', 'The last battle')) + '</h3><div class="xroads">' + e.route[e.leg].map(exRoad).join('') + '</div>') +
      '<div style="margin-top:12px">' + menu + '<button class="mb warn" data-act="exquit">' + (exConfirm ? L('한 번 더 누르면 원정 끝', 'Click again to end the run') + (e.log.length ? '' : L(' (보상 없음)', ' (no reward)')) : L('원정 그만두기', 'Give up the run')) + '</button></div>';
  }
  if (scr === 'excamp') {
    const camp = exNode().camp, C = EX_CAMP[camp], c = e.cards;
    const now = exOffer();
    if (!now.length) return '<h2>' + C.icon + ' ' + C.name + '</h2><div class="sub">' + L('지금 덱으로는 여기서 할 일이 없습니다. 대신 키우는 영웅이 가볍게 몸을 풉니다 (성장 +1).', 'There is nothing to do here with your current deck. Your raised hero trains a little instead (growth +1).') + '</div>' +
      '<button class="mb big go" data-act="excamp" data-arg="none">▶ ' + L('계속 가기', 'Go on') + '</button>' + exBar() + '<div style="margin-top:12px">' + menu + '</div>';
    return '<h2>' + C.icon + ' ' + C.name + '</h2><div class="sub">' + { spark: L('강화 하나를 고르면 바로 전투로 갑니다.', 'Pick one upgrade, then the battle starts.'), melt: L('뺄 카드를 고르세요. 카드가 적을수록 좋은 카드가 자주 나옵니다.', 'Pick a card to take out. With fewer cards, the good ones come up more often.'), card: L('덱에 넣을 카드 한 장을 고르세요.', 'Pick one card for your deck.') }[camp] + '</div>' +
      '<div class="xoffer">' + now.map(k => '<div class="xo">' + exCardFace(k, c) + (camp === 'spark' ? DCARDS[k].up.map((u, i) => '<button class="mb" data-act="excamp" data-arg="' + k + ':' + i + '">' + u.name + '<br><span class="note">' + epiText(u) + '</span></button>').join('') :
        '<button class="mb" data-act="excamp" data-arg="' + k + ':0">' + (camp === 'melt' ? L('녹이기 → ', 'Melt → ') + DCARDS[exHeir(k)].name + ' ' + L('강화', 'up') : L('가져가기', 'Take it')) + '</button>') + '</div>').join('') + '</div>' + exBar() + '<div style="margin-top:12px">' + menu + '</div>';
  }
  if (scr === 'exchest') {
    const asks = e.chests.some(x => x.open && chestAsks(x)), left = e.chests.filter(x => !x.open).length, r = e.log[e.log.length - 1] || { t: 0 };
    return '<h2 style="color:#ffd24a">' + L('승리!', 'Victory!') + ' <span class="note">' + (e.leg + 1) + '/' + EX.legs + ' · ' + Math.floor(r.t / 60) + ':' + String(r.t % 60).padStart(2, '0') + '</span></h2><div class="sub">' + (left ? L('상자를 하나씩 눌러 여세요.', 'Tap the chests one at a time.') : asks ? L('카드 한 장을 고르세요.', 'Choose your card.') : L('모두 열었습니다.', 'All opened.')) + '</div>' + chestRow(e.chests) +
      '<div style="margin:12px 0">' + (left ? '<button class="mb big go" data-act="chall">' + L('모두 열기', 'Open all') + '</button>' : asks ? '' : '<button class="mb big go" data-act="exnext">▶ ' + (e.leg === EX.legs - 1 ? L('원정 마치기', 'Finish the run') : L('다음 갈림길', 'On to the fork')) + '</button>') + '</div>' + exBar();
  }
  const E = e.end || { wins: 0, crystals: 0, pulls: [] }, v = save.vets.find(o => o.id === E.vet);
  return '<h2 style="color:' + (E.clear ? '#ffd24a' : '#ff8866') + '">' + (E.clear ? '👑 ' + (e.land ? L(landName(e.land) + ', 이제 내 땅!', landName(e.land) + ' is yours!') : L('원정 완주!', 'Expedition cleared!')) : L('원정 끝', 'The run ends here')) + ' <span class="note">' + E.wins + '/' + EX.legs + '</span></h2>' + (e.land ? E.clear ? '<div class="lgoal">🎯 ' + landProgress() + (E.first && landNext() ? ' · <b>' + L('다음 땅이 열렸습니다: ', 'The next land is open: ') + landName(landNext()) + '</b>' : '') + '</div>' : landSpeech(e.land, LANDS[e.land].lines.lost) : '') + exMap() +
    (v ? '<h3>' + L('컬렉션에 남은 영웅', 'Saved to your collection') + '</h3><div class="xvets one">' + exVetCard(v, 'exview') + '</div>' : '<div class="note">' + L('이긴 전투가 없어 영웅은 남지 않았습니다.', 'No battle won, so the hero was not saved this time.') + '</div>') +
    '<h3>' + L('원정 보상: 크리스탈 +', 'Run reward: crystals +') + E.crystals + ' ' + CRY + ' <span class="note">(' + L('전투에서 +', 'battles paid +') + e.cry + ')</span></h3><div class="chests">' + E.pulls.map(p => chestHtml({ kind: 'pull', pull: p, open: true, why: '' }, -9)).join('') + '</div>' +
    (E.up ? '<h3 style="color:#9f9">' + L('위험도 ' + E.up + ' 열림!', 'Danger ' + E.up + ' unlocked!') + '</h3>' : '') +
    '<div style="margin-top:12px"><button class="mb go" data-act="exdone" data-arg="map">🗺 ' + L('지도로', 'To the map') + '</button><button class="mb" data-act="exdone" data-arg="collection">' + L('컬렉션', 'Collection') + '</button><button class="mb" data-act="exdone" data-arg="menu">' + L('메뉴', 'Menu') + '</button></div>';
}
