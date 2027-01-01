'use strict';
// v0.35 seven lands: the one map and the one goal ("take seven lands and find out who is inside the biggest cauldron in the capital").
//  - One expedition (src/expedition.js) takes one land: save.exp.land. Winning its fifth battle takes it, a loss never takes one away.
//  - save.lands = { own: { 1: { lord: veteran id or null, at } }, seen: [secret pieces read] }. A lord is a veteran (save.vets), kept
//    from being dropped while it rules. Each class gives ONE help to later expeditions (LORD_HELP); a run copies the helps it has when
//    it sets out (save.exp.helps). A lord taken along as the veteran does not help from home.
//  - Each land has a standing rule for all five battles that makes some cards fit it (exFit), its own ground, places and boss lord.
//    A fitting card gets better there; no card and no hero gets worse.
//  - The nine regions of the v0.16 map (REGIONS in config.js) lend their names. Their old bonuses stay with saves that won them.
// Runs without a land (started in v0.34) play on under the v0.34 rules.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

const LAND_CAPITAL = 8;
// tiers, foePower: per battle, like EX.tiers / EX.foePower. fit: the cards the rule is good for. places: 12 (three roads x four forks)
const LANDS = {
  1: { rule: 'mud', open: true, x: 24, y: 28, tiers: [2, 3, 4, 4, 4], foePower: [0, 0, 0, 0, 0], comboChest: 220, shapes: ['bowl', 'mire', 'plain'], hardRules: ['wall', 'rich', 'arson'], brew: null,
    look: { h: ['#26403f', '#33493a', '#4a5539', '#5f6446'], bg: '#0a1210', accent: '#8fd8a0' },
    boss: { c: 'mage_void', hp: 2, every: 36, face: 'mildew' },
    ruleIcon: '🫧', ruleName: L('갈라지는 늪', 'The Splitting Fen'),
    ruleText: L('적 슬라임은 쓰러지면 둘로 갈라집니다. 대신 진흙이 튀어, 넓게 치는 카드는 범위 +1에 위력 x1.5.', 'Enemy slimes split in two when they fall. But mud splashes: cards that hit an area reach +1 further, at power x1.5.'),
    fitText: L('늪에 딱', 'Fits the fen'), advice: L('넓게 치는 카드를 모으고, 한 놈만 노리는 카드는 녹이세요.', 'Collect cards that hit an area, and melt the ones that hit a single foe.'),
    places: [L('하품 나루', 'Yawning Landing'), L('무릎 깊이 길', 'Knee-Deep Lane'), L('개구리 법정', 'Frog Court'), L('신발 무덤', 'Grave of Lost Boots'), L('미지근한 못', 'Lukewarm Pond'), L('반쯤 잠긴 여관', 'The Half-Sunk Inn'),
      L('트림하는 구멍', 'Belching Hole'), L('이끼 이발소', 'Moss Barbershop'), L('축축한 도서관', 'The Damp Library'), L('거머리 우체국', 'Leech Post Office'), L('물컹 시장', 'Squish Market'), L('빨래 안 마르는 골목', 'Never-Dry Alley')],
    bossPlace: L('곰팡의 낮잠터', 'Mildew\'s Napping Spot'),
    lines: { start: [L('왔어? 신발은 벗지 마. 어차피 잃어버려.', 'You came? Keep your boots on. You will lose them anyway.'), L('우리 사람들은 쓰러져도 괜찮아. 둘이 되거든.', 'My folk don\'t mind falling over. They just become two.'), L('좀 조용히 싸워 줄래? 낮잠 시간이야.', 'Could you fight more quietly? It\'s nap time.'), L('아직도 안 가라앉았네. 끈기 있다, 너.', 'Still not sunk? You are persistent.'), L('하아암... 결국 내가 일어나야 해?', 'Yaaawn... so I do have to get up?')],
      trick: L('하암. 얘들아, 바닥에서 좀 올라와 봐.', 'Yawn. Come on up from the floor, everyone.'), down: L('곰팡: 잠깐만... 누워 있을게...', 'Mildew: Just a moment... I\'ll lie down...'),
      hurt: L('내 솥! 아, 뭐. 하나 더 있으니까.', 'My cauldron! Oh well. I have another.'),
      won: L('좋아, 늪은 네 거야. 습기도 네 거야. 관절 조심해.', 'Fine, the fen is yours. So is the damp. Mind your joints.'), lost: L('갔어? 다행이다. 다시 잘래.', 'Gone? Good. Back to sleep.') } },
  2: { rule: 'feast', open: true, x: 20, y: 72, tiers: [3, 5, 6, 7, 8], foePower: [0, 2, 3, 4, 5], comboChest: 220, shapes: ['hill', 'ridge', 'terrace'], hardRules: ['harvest', 'rich', 'hills'], brew: 'crop',
    look: { h: ['#5a4a2a', '#6e5a2c', '#8a7233', '#a08a48'], bg: '#171007', accent: '#ffd86b' },
    boss: { c: 'spear_stone', hp: 4, every: 26, face: 'rake' },
    ruleIcon: '🌾', ruleName: L('곱빼기 언덕', 'Second Helpings'),
    ruleText: L('적 솥에서는 거대 슬라임이 자주 나옵니다. 대신 내 영웅은 모두 부하 카드를 쓰고 (원래는 제자만), 부하의 HP는 x1.5.', 'Giants often climb out of enemy cauldrons. But every hero of yours can use minion cards (normally only your pupil), and minions have x1.5 HP.'),
    fitText: L('언덕에 딱', 'Fits the hills'), advice: L('돌연변이 부하 카드를 모으고, 나머지는 녹여 덱을 얇게 하세요.', 'Collect mutant minion cards, and melt the rest to keep the deck thin.'),
    places: [L('배부른 방앗간', 'The Stuffed Mill'), L('허수아비 회의장', 'Scarecrow Assembly'), L('두 그릇 고개', 'Two-Bowl Pass'), L('낫 가는 언덕', 'Sickle Hill'), L('황소 이발소', 'The Ox Barber'), L('보리차 우물', 'Barley Tea Well'),
      L('트림 금지 교회', 'No-Burping Chapel'), L('세금 곳간', 'The Tax Barn'), L('쥐 없는 창고', 'The Ratless Granary'), L('숟가락 울타리', 'Spoon Fence'), L('누룽지 절벽', 'Scorched-Rice Cliff'), L('살찐 까마귀 밭', 'Fat Crow Field')],
    bossPlace: L('갈퀴의 밥상', 'Rake\'s Dinner Table'),
    lines: { start: [L('밥은 먹고 다니냐? 우리 애들은 두 그릇씩 먹었다.', 'Have you eaten? My boys had two bowls each.'), L('마른 것 좀 봐라. 저걸 군대라고 데려왔냐.', 'Look how thin they are. You call that an army?'), L('내 백성은 한 톨도 못 준다. 세어 놨어.', 'You won\'t get one grain of my people. I counted them.'), L('밭 밟지 마라! 밭 밟지 말라고!', 'Don\'t step on the field! I said the FIELD!'), L('좋다. 밥상 앞에서 붙자. 남기면 죽는다.', 'Right. We settle this at the table. Clean your plate or die.')],
      trick: L('한 그릇 더! 더 먹어라, 더!', 'Another bowl! Eat, eat!'), down: L('갈퀴: 배가... 너무... 부르다...', 'Rake: I am... so... full...'),
      hurt: L('내 밥솥을! 저게 얼마짜린데!', 'My rice pot! Do you know what that cost?'),
      won: L('졌다. 가져가라. 그 대신 끼니는 거르지 마라.', 'I lost. Take it. But don\'t you dare skip meals.'), lost: L('거봐라, 굶고 다니니까 지지.', 'See? That\'s what you get for skipping breakfast.') } },
  3: { x: 40, y: 50 }, 4: { x: 50, y: 18 }, 5: { x: 56, y: 76 }, 6: { x: 68, y: 40 }, 7: { x: 78, y: 74 }, 8: { x: 91, y: 32 },
};
const LAND_KEYS = [1, 2, 3, 4, 5, 6, 7], LAND_OPEN = LAND_KEYS.filter(r => LANDS[r].open);
const LAND_WIDE = ['charge', 'spin', 'rain', 'blast', 'nova', 'dash']; // hero cards that hit an area
const LAND_NUM = { mudPow: 1.5, mudWide: 1, mudSafe: 0.25, feastPow: 1.5, guards: 3, rescueAt: 0.6, rise: 7, feed: 2, feedMin: 30, feedMax: 160, lordGold: 10 };
const LORD_HELP = {
  spear:  { icon: '🛡', name: L('문지기 부대', 'Gatekeepers'), desc: L('전투마다 처음 녹이는 집 ' + LAND_NUM.guards + '채에서, 그 집의 변이를 단 수비대 슬라임이 튀어나옵니다.', 'In every battle, the first ' + LAND_NUM.guards + ' houses you melt each send out a guard slime with that house\'s mutation.') },
  archer: { icon: '🔭', name: L('정찰대', 'Scouts'), desc: L('갈림길마다 길이 셋으로 늘고, ❔ 사건도 미리 보입니다.', 'Every fork has three roads, and no event is hidden behind a ❔.') },
  mage:   { icon: '📖', name: L('솥 연구실', 'Cauldron Study'), desc: L('카드 상자에서 고를 카드가 둘에서 셋으로 늘어납니다.', 'Every card chest offers three cards to choose from, not two.') },
  knight: { icon: '🐎', name: L('구원병', 'Rescue Ride'), desc: L('전투마다 한 번, 처음부터 있던 내 솥이 ' + Math.round(LAND_NUM.rescueAt * 100) + '% 아래로 떨어지면 영주가 2성으로 달려옵니다.', 'Once per battle, when a cauldron you started with drops below ' + Math.round(LAND_NUM.rescueAt * 100) + '%, the lord rides in at 2★.') },
};
Object.assign(EX_LANDS, { mire: L('웅덩이 밭', 'Puddle field'), terrace: L('계단 언덕', 'Terraced hill') });

// ---------------- save ----------------
const landsFresh = () => ({ own: {}, seen: [] });
function landsSanitize(out, s) { // after the veterans: a lord has to be one of them, and rules one land only
  const l = s.lands && typeof s.lands === 'object' ? s.lands : {}, from = l.own && typeof l.own === 'object' ? l.own : {}, own = {};
  for (const r of LAND_OPEN) { const o = from[r]; if (!o || typeof o !== 'object' || (r > 1 && !own[r - 1])) continue;
    own[r] = { lord: out.vets.some(v => v.id === o.lord) && !Object.values(own).some(p => p.lord === o.lord) ? o.lord : null, at: +o.at || 0 }; }
  out.lands = { own, seen: (Array.isArray(l.seen) ? l.seen : []).filter((r, i, a) => own[r] && a.indexOf(r) === i) };
}
const landOwned = r => !!save.lands.own[r];
const landCount = () => LAND_KEYS.filter(landOwned).length;
const landReady = r => !!LANDS[r] && !!LANDS[r].open && (r === 1 || landOwned(r - 1));
const landNext = () => LAND_OPEN.find(r => !landOwned(r) && landReady(r)) || null;
const landLord = r => landOwned(r) ? save.vets.find(v => v.id === save.lands.own[r].lord) || null : null;
const lordOf = id => LAND_KEYS.find(r => landOwned(r) && save.lands.own[r].lord === id) || 0; // the land veteran id rules
const landName = r => REGIONS[r].name;
// the helps a run gets: one per class, only from lords who stay home
let landHelps = vetId => [...new Set(LAND_KEYS.map(landLord).filter(v => v && v.id !== vetId).map(v => CHARS[v.c].type))];
const landDef = () => save.exp && save.exp.land ? LANDS[save.exp.land] : null;
const landHelp = t => !!save.exp && (save.exp.helps || []).includes(t);
const landIs = rule => exLive() && !!landDef() && landDef().rule === rule; // in a battle under this standing rule
const landLook = () => exLive() && landDef() ? landDef().look : null;
function landAppoint(r, id) { // false: no such veteran, or it already rules another land
  if (!landOwned(r) || !save.vets.some(v => v.id === id) || (lordOf(id) && lordOf(id) !== r)) return false;
  save.lands.own[r].lord = id; return true;
}

// ---------------- the standing rules ----------------
const fitLand = () => metaScreen && !exScreen() ? 0 : save.exp ? save.exp.land : exPick.land; // which land the cards on screen are for
function exFit(k, land = fitLand()) {
  const D = LANDS[land]; if (!D || !D.rule || !DCARDS[k]) return false;
  return D.rule === 'mud' ? LAND_WIDE.includes(k) : DCARDS[k].type === 'mutant';
}
const landPow = k => landIs('mud') && exFit(k) ? LAND_NUM.mudPow : landIs('feast') && exFit(k) ? LAND_NUM.feastPow : 1;
const landWide = k => landIs('mud') && exFit(k) ? LAND_NUM.mudWide : 0;
const landSplits = t => t.side === ENEMY && !t.rebel && landIs('mud');
const mudSafe = t => t.mud !== undefined && time - t.mud < LAND_NUM.mudSafe; // the two halves outlive the swing that made them

function mudMerge(keep, gone) { // two halves stay a half; a half inside a whole slime makes a whole one, but its share still pays no gold
  const part = u => u.mud !== undefined ? Math.max(u.peak || 0, u.hp) : u.mudHp || 0;
  if (keep.mud !== undefined && gone.mud !== undefined) return;
  keep.mudHp = part(keep) + part(gone); if (keep.mud !== undefined) { keep.mud = undefined; keep.child = false; }
}
function landRoute() { // the roads of a run with a land; same shape as exMakeRoute()'s
  const e = save.exp, D = landDef(), roads = landHelp('archer') ? 3 : 2, places = exShuffle(D.places.map((_, i) => i)); let n = 0;
  e.route = [];
  for (let leg = 0; leg < EX.legs - 1; leg++) {
    const evs = exShuffle(Object.keys(EX_EV).filter(k => leg || k !== 'double')), camps = exShuffle(EX_CAMP_KEYS), shapes = exShuffle(D.shapes), foes = exShuffle(HERO_KEYS), hard = Math.floor(exRoll() * roads);
    e.route.push(Array.from({ length: roads }, (_, j) => { const h = leg > 0 && j === hard, hid = exRoll() < 0.3, brew = exRoll() < 0.5 ? exAny(SYM_KEYS) : null;
      return { place: places[n++], ev: evs[j], hid: leg > 0 && hid && roads < 3, camp: camps[j], hard: h, land: shapes[j], rule: h ? exAny(D.hardRules) : null, foe: j === 1 || h ? foes[j] : null, brew: D.brew || brew, tier: exTier(leg, h ? 1 : 0) }; }));
  }
  e.route.push([{ place: -1, boss: true, hard: true, ev: 'double', camp: 'spark', land: D.shapes[1], rule: null, foe: CHARS[D.boss.c].type, brew: D.brew || 'bone', tier: exTier(EX.legs - 1, 0) }]);
}
// what a camp offers: one card that fits the land (when there is one) among others, so there is something to look for
function landOffer(list) {
  const fit = list.filter(k => exFit(k)), rest = list.filter(k => !exFit(k));
  return exShuffle([...fit.slice(0, 1), ...rest, ...fit.slice(1)].slice(0, 3));
}
const landMutants = () => exShuffle(TRAITS_PLAIN.map(exMutKey)).filter(k => !save.exp.cards.own.includes(k));
// the card chest: k is what it would hold. In a land it is a choice of two, one of them fitting if there is one; a mage lord makes it three
function landChest(k) {
  k = k || landMutants()[0]; // every hero card is already in
  const n = landHelp('mage') ? 3 : 2, all = exShuffle([...exMissing(), ...landMutants()].filter(x => x !== k)), other = all.find(x => exFit(x, save.exp.land) !== exFit(k, save.exp.land));
  const opts = exShuffle([...new Set([k, other, ...all])].filter(Boolean).slice(0, n));
  return opts.length > 1 ? { opts } : { k };
}
const chestAsks = ch => !!ch.opts && !ch.k; // opened, but the card is not chosen yet
function chestPick(i, j) { const ch = save.exp && save.exp.chests[i]; if (!ch || !ch.open || !chestAsks(ch) || !ch.opts[j]) return false; ch.k = ch.opts[j]; chestGrant(ch); writeSave(); return true; }

// ---------------- in the battle ----------------
function landGround(k) { // the two shapes of these lands (exLandscape)
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) heights[y][x] = k === 'mire' ? ((x * 5 + y * 3) % 7 < 2 && x > 2 && x < COLS - 3 ? 0 : 1) : Math.max(0, 3 - Math.floor(Math.abs(x - 11.5) / 2.6));
}
const landSay = (text, t, size) => banner(landDef().say + ': “' + text + '”', landDef().look.accent, t || 3.6, size || 18);
for (const r of LAND_OPEN) LANDS[r].say = REGIONS[r].lord;
function landSetup() { // the end of exSetup()
  const e = save.exp, D = landDef(), n = exNode(), F = exB; if (!D) return;
  F.guards = 0; F.vats = barracks.filter(b => b.side === ENEMY).length;
  if (n.boss) {
    const b = barracks.find(o => o.side === ENEMY), t = freeTileNear(b), h = makeHero(ENEMY, D.boss.c, 3, t.x, t.y);
    h.cards = Array(D.boss.hp).fill('hp'); h.hp = heroMaxHp(h); h.lord = true; if (enemyShop) setHeroAuto(h); F.lord = h; F.trickAt = D.boss.every;
  }
  landSay(D.lines.start[e.leg]);
}
function landTick() { // from exTick(), every step
  const e = save.exp, D = landDef(), F = exB;
  if (landHelp('knight') && !F.rescue) { const b = barracks.find(b => b.startSide === PLAYER && b.hp / b.maxHp < LAND_NUM.rescueAt), home = b && (b.alive && b.side === PLAYER ? b : barracks.find(o => o.alive && o.side === PLAYER));
    if (home) { const r = LAND_KEYS.find(r => landLord(r) && CHARS[landLord(r).c].type === 'knight' && !(e.vet && e.vet.id === landLord(r).id)), c = r ? landLord(r).c : 'knight_iron', t = freeTileNear(home);
      if (t) { F.rescue = true; const h = makeHero(PLAYER, c, 2, t.x, t.y); h.ruler = true; effects.push({ heroMerge: true, x: t.x, y: t.y, star: 2, t: 1.2, max: 1.2 }); shake(0.3, 4);
        banner(LORD_HELP.knight.icon + ' ' + (r ? landName(r) + L(' 영주 ', ', Lord ') : '') + CHARS[c].name + L(' 달려옴!', ' rides in!'), '#9ff0c0', 3, 26); } } }
  if (!D) return;
  const left = barracks.filter(b => b.alive && b.side === ENEMY).length; if (left < F.vats) { F.vats = left; if (left) landSay(D.lines.hurt); }
  if (!F.lord) return;
  if (F.lord.hp <= 0) { if (!F.lordDown) { F.lordDown = true; banner('👑 ' + D.lines.down, '#ffe680', 3.4, 24); payGold(PLAYER, LAND_NUM.lordGold, F.lord.x, F.lord.y); } return; }
  if (time < F.trickAt) return;
  F.trickAt += D.boss.every; landSay(D.lines.trick, 2.6); (D.rule === 'mud' ? landRise : landFeed)();
}
function landRise() { // Mildew: a crowd surfaces from the mud in front of one of my cauldrons
  const vats = barracks.filter(b => b.alive && b.side === PLAYER); if (!vats.length) return;
  const v = vats[Math.floor(Math.random() * vats.length)], cx = v.x + (v.x < COLS / 2 ? 5 : -5);
  for (let i = 0; i < LAND_NUM.rise; i++) { const q = evFreeTile(cx, v.y); if (!q) return;
    const u = makeSlime({ id: nextId++, side: ENEMY, hp: WAVE_HP * (1 + 0.15 * waveN) + tierEnemyPower(runTier), x: q.x, y: q.y, moving: null, atkCd: 1, home: -1, mode: 'march', order: null, horde: true });
    quickMutate(u); units.push(u); effects.push({ burst: true, x: q.x, y: q.y, t: 0.6, max: 0.6, color: '#6fae7a', colors: ['#6fae7a', '#3d5a3c', '#c8e8b0'], n: 10 }); }
}
function landFeed() { // Rake: his largest slime gets a second helping
  const u = evLargest(ENEMY); if (!u) return;
  u.hp += Math.min(LAND_NUM.feedMax, Math.max(LAND_NUM.feedMin, u.hp * (LAND_NUM.feed - 1))); u.peak = Math.max(u.peak || 0, u.hp); addTrait(u, 'giant');
  effects.push({ pop: true, x: u.x, y: u.y, side: ENEMY, t: 0.6, max: 0.6, color: '#ffd86b' }); effects.push({ text: L('🍚 한 그릇 더!', '🍚 Second helping!'), x: u.x, y: u.y, t: 1.8, max: 1.8, color: '#ffd86b' });
}
{ const em = eventsMelted; eventsMelted = h => { em(h); landMelted(h); }; }
function landMelted(h) { // a spearman lord's gatekeepers
  if (!exLive() || !landHelp('spear') || exB.guards >= LAND_NUM.guards) return;
  const v = barracks.filter(b => b.alive && b.side === PLAYER).sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0], q = v && evFreeTile(v.x, v.y); if (!q) return;
  exB.guards = (exB.guards || 0) + 1; const k = (SYMS[h.sym] || SYMS.crop).trait;
  units.push(makeSlime({ id: nextId++, side: PLAYER, hp: EVENT.guardHp + EVENT.guardHpTier * (runTier - 1), x: q.x, y: q.y, moving: null, atkCd: 0, home: -1, mode: 'march', order: null, traits: [k] }));
  effects.push({ pop: true, x: q.x, y: q.y, side: PLAYER, t: 0.6, max: 0.6, color: TRAITS[k].color }); effects.push({ text: '🛡 ' + TRAITS[k].icon + L(' 문지기! ', ' Gatekeeper! ') + exB.guards + '/' + LAND_NUM.guards, x: q.x, y: q.y, t: 1.8, max: 1.8, color: '#9ff0c0' });
}
function landMarks() { // name tags, from exMarks()
  for (const h of units) if (h.hp > 0 && (h.lord || h.ruler)) { const [x, y] = unitPos(h), [X, Y] = P(x, y); evTag(h.lord ? '👑 ' + REGIONS[save.exp.land].lord : '🏰 ' + L('영주', 'Lord'), X, Y - (h.lord ? 46 : 40), h.lord ? '#ff9a8a' : '#9ff0c0', mobile ? 13 : 11); }
}
function landDecor(x, y, n, e, s, w) { // still details on a tile, drawn into the cached board
  const D = exLive() && landDef(); if (!D) return;
  const r = (x * 73 + y * 151 + x * y * 7) % 17, X = (e[0] + w[0]) / 2, Y = (n[1] + s[1]) / 2; ctx.lineWidth = 1;
  if (D.rule === 'mud') {
    if (r < 6) { ctx.fillStyle = 'rgba(120,190,170,0.28)'; ctx.beginPath(); ctx.ellipse(X + r - 3, Y + 1, 9 + r, 4 + r / 3, 0, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(200,240,220,0.25)'; ctx.stroke(); }
    else if (r < 9) { ctx.strokeStyle = 'rgba(150,180,100,0.6)'; ctx.beginPath(); for (let i = -1; i <= 1; i++) { ctx.moveTo(X + i * 4, Y + 3); ctx.lineTo(X + i * 6, Y - 7 + Math.abs(i) * 2); } ctx.stroke(); }
  } else if (r < 11) { ctx.strokeStyle = r % 2 ? 'rgba(255,220,120,0.42)' : 'rgba(230,180,80,0.42)'; ctx.beginPath(); for (let i = -2; i <= 2; i++) { ctx.moveTo(X + i * 6, Y + 4 - Math.abs(i)); ctx.lineTo(X + i * 6 + 1.5, Y - 4 - Math.abs(i)); } ctx.stroke(); }
}

// ---------------- the end of a run ----------------
function landTake(r) { const first = !landOwned(r); if (first) save.lands.own[r] = { lord: null, at: Date.now() }; return first; }
// where a finished run stands: choose the lord, read the piece, then the summary
const landEndScreen = e => !e.land || !e.end || !e.end.clear ? 'exend' : !e.end.lordDone ? 'exlord' : !e.end.told ? 'exstory' : 'exend';

// ---------------- secret pieces ----------------
const SECRETS = {
  1: { title: L('첫째 조각: 젖은 장부', 'First piece: the damp ledger'), lines: L([
    '곰팡의 오두막에서 솥 장부가 나왔다. 푹 젖었지만 아직 읽힌다.',
    '맨 첫 줄. “솥 하나, 제일 큰 것. 왕도로 보냄. 사람이 든 채로.”',
    '보낸 이의 서명은 국자 모양이다. 당신의 서명과 똑같다. 그런데 날짜는 당신이 태어나기 전이다.',
    '집사가 장부를 얼른 덮는다. “늪이라 글씨가 번졌군요, 주인님.”'], [
    'Mildew\'s hut holds a cauldron ledger. It is soaked, but still readable.',
    'The very first line: "One cauldron, the biggest. Sent to the capital. Person included."',
    'The sender signed with a little ladle. It is your signature, exactly. The date is from before you were born.',
    'The Butler shuts the book rather quickly. "The damp smudges everything, my lord."']),
    ask: L('누가 당신의 이름으로 솥을 보냈을까? 보리 언덕의 농부왕은 해마다 그 솥에 밥을 댄다고 한다.', 'Who sent a cauldron in your name? They say the Farmer King of the Barley Hills delivers food to it. Every year.') },
  2: { title: L('둘째 조각: 밥 배달표', 'Second piece: the meal ticket'), lines: L([
    '갈퀴의 곳간 벽에 배달표가 붙어 있다. 해마다 보리 한 수레, 받는 곳은 왕도의 가장 큰 솥.',
    '“소금 빼고, 껍질 벗기고, 식혀서.” 당신이 보리죽을 먹는 방식이다. 그렇게 먹는 사람은 세상에 당신뿐인 줄 알았다.',
    '마지막 배달은 지난주. 빈 그릇이 깨끗이 핥아져 돌아왔고, 쪽지가 하나 붙어 있었다. “더.”',
    '집사가 헛기침을 한다. “주인님, 오늘 저녁은 보리죽이 아닌 걸로 하겠습니다.”'], [
    'A delivery slip hangs in Rake\'s barn. One cart of barley a year, to the biggest cauldron in the capital.',
    '"No salt, no husks, served cold." That is how you take your porridge. You thought you were the only one alive who did.',
    'The last delivery was a week ago. The bowl came back licked clean, with a note: "More."',
    'The Butler coughs. "My lord, perhaps something other than porridge tonight."']),
    ask: L('솥 안의 누군가는 살아 있고, 당신의 입맛을 가졌다. 그리고 마른 강의 영주는 그 솥이 강을 통째로 마셨다고 말한다.', 'Whoever is in there is alive, and has your taste. And the lord of the Dry River says that cauldron drank his river whole.') },
};
function drawSecret(cv, r) { // 640 x 260 picture, drawn once
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, el = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, Math.PI * 2); g.fill(); };
  const line = (c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const ladle = (x, y, k, c) => { line(c, 5 * k, x, y - 46 * k, x, y); g.fillStyle = c; g.beginPath(); g.arc(x + 11 * k, y, 13 * k, 0, Math.PI); g.fill(); line(c, 5 * k, x, y - 46 * k, x + 8 * k, y - 53 * k); };
  const sky = g.createLinearGradient(0, 0, 0, H);
  if (r === 1) { // a candle-lit ledger in the fen hut, the ladle signature glowing; far away through the window, a cauldron on a cart
    sky.addColorStop(0, '#14201e'); sky.addColorStop(1, '#22302a'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    g.fillStyle = '#31504e'; g.fillRect(34, 26, 170, 118); el(160, 58, 17, 17, '#e8e6b8'); poly('#1b2f2c', 34, 144, 34, 112, 90, 100, 150, 114, 204, 104, 204, 144);
    el(104, 96, 28, 19, '#0c1112'); g.fillStyle = '#0c1112'; g.fillRect(70, 82, 68, 7); el(84, 118, 9, 9, '#0c1112'); el(124, 118, 9, 9, '#0c1112'); el(97, 78, 3.5, 4.5, '#ffe680'); el(110, 78, 3.5, 4.5, '#ffe680'); // two eyes under the lid
    g.strokeStyle = '#4b3a2a'; g.lineWidth = 9; g.strokeRect(34, 26, 170, 118); line('#4b3a2a', 5, 119, 26, 119, 144);
    g.fillStyle = '#3a2b20'; g.fillRect(0, 210, W, 50); poly('#e2d5ac', 262, 222, 292, 62, 432, 74, 432, 232); poly('#d6c798', 432, 232, 432, 74, 572, 62, 604, 222); line('#8a7a55', 3, 432, 74, 432, 232);
    for (let i = 0; i < 6; i++) { line('#6d6248', 2.5, 306 - i * 3, 92 + i * 20, 412, 98 + i * 20); if (i < 3) line('#6d6248', 2.5, 452, 98 + i * 20, 556 + i * 4, 92 + i * 20); }
    el(500, 186, 44, 32, 'rgba(110,60,150,0.16)'); ladle(492, 196, 0.95, '#5b2f86'); el(330, 176, 26, 13, 'rgba(70,110,100,0.35)'); el(556, 120, 19, 11, 'rgba(70,110,100,0.35)');
    const c = g.createRadialGradient(232, 150, 4, 232, 150, 130); c.addColorStop(0, 'rgba(255,210,120,0.55)'); c.addColorStop(1, 'rgba(255,210,120,0)'); g.fillStyle = c; g.fillRect(90, 10, 290, 250); g.fillStyle = '#efe6cf'; g.fillRect(224, 168, 17, 46); el(232.5, 155, 6, 12, '#ffd86b');
  } else { // a cart of barley before a cauldron as big as a house; an arm comes out from under the lid, holding an empty bowl
    sky.addColorStop(0, '#3a2350'); sky.addColorStop(0.7, '#b5653f'); sky.addColorStop(1, '#5a3a20'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 9; i++) { const x = 18 + i * 31, h = 26 + (i * 17) % 34; g.fillStyle = '#2a1a36'; g.fillRect(x, 186 - h, 24, h); poly('#2a1a36', x - 3, 186 - h, x + 12, 172 - h, x + 27, 186 - h); } g.fillStyle = '#4a3320'; g.fillRect(0, 184, W, 76);
    el(468, 246, 146, 14, 'rgba(0,0,0,0.4)'); el(468, 160, 138, 92, '#16141c'); el(426, 146, 62, 54, '#24212e'); g.fillStyle = '#16141c'; g.fillRect(326, 72, 284, 20); el(468, 66, 146, 17, '#2d2938'); el(468, 57, 118, 15, '#3a3548'); el(468, 42, 14, 9, '#4d475f');
    el(388, 77, 5, 6, '#ffe680'); el(410, 77, 5, 6, '#ffe680'); line('#e2b78c', 13, 352, 80, 306, 104, 286, 134); poly('#d9d2c0', 252, 134, 316, 134, 304, 158, 264, 158); el(284, 134, 32, 7, '#8e8776'); // the eyes, the arm and the bowl
    g.fillStyle = '#6b4526'; g.fillRect(56, 178, 134, 24); el(84, 212, 19, 19, '#3a2616'); el(162, 212, 19, 19, '#3a2616'); el(84, 212, 7, 7, '#8a6238'); el(162, 212, 7, 7, '#8a6238'); line('#6b4526', 7, 190, 192, 236, 206);
    for (let i = 0; i < 24; i++) { const x = 62 + i * 5.3, y = 176 - 26 * Math.sin((i + 1) / 25 * Math.PI); line('#e8c050', 3, x, 180, x + (i % 5 - 2) * 2, y); el(x + (i % 5 - 2) * 2, y - 4, 3, 7, '#ffd86b'); }
    g.save(); g.translate(150, 66); g.rotate(-0.06); g.fillStyle = '#f0e6c8'; g.fillRect(-58, -32, 116, 62); g.fillStyle = '#5b2f86'; g.font = 'bold 34px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(L('“더.”', '"More."'), 0, 0); g.restore();
  }
  g.strokeStyle = '#6a5a86'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
}
{ const rm = renderMeta; renderMeta = function () { rm(); const cv = metaScreen && metaBox.querySelector ? metaBox.querySelector('canvas.secret') : null; if (cv && cv.dataset && SECRETS[cv.dataset.r]) drawSecret(cv, +cv.dataset.r); }; }
const secretHtml = r => '<h2 style="color:#d9a0ff">🗝 ' + SECRETS[r].title + '</h2><canvas class="secret" data-r="' + r + '" width="640" height="260"></canvas>' + SECRETS[r].lines.map(l => '<p class="stl">' + l + '</p>').join('') + '<p class="stl ask">' + SECRETS[r].ask + '</p>';

// ---------------- screens ----------------
let landSel = null, landSecret = 1, landLordFor = 0, landLordPick = null;
function landFace(kind, s) { // the enemy lords
  const f = kind === 'mildew' ? '<rect x="1" y="1" width="78" height="86" rx="9" fill="#1d332c" stroke="#8fd8a0" stroke-width="2"/><path d="M10 87q4-30 30-30t30 30z" fill="#46604a"/><ellipse cx="40" cy="45" rx="19" ry="20" fill="#a9c79a"/><path d="M13 32q6-26 27-26t27 26q-27-9-54 0z" fill="#7c5a86"/><circle cx="29" cy="20" r="4" fill="#d8c8e0"/><circle cx="46" cy="15" r="5" fill="#d8c8e0"/><circle cx="56" cy="25" r="3" fill="#d8c8e0"/><path d="M27 45q5 4 10 0M44 45q5 4 10 0" stroke="#263a2a" stroke-width="2.5" fill="none"/><ellipse cx="41" cy="56" rx="4" ry="5" fill="#40573f"/><path d="M57 50q4 8 0 13-4-5 0-13z" fill="#8fd8ff"/><path d="M20 58q-4 10 1 16M61 62q4 8 0 14" stroke="#6b8a5c" stroke-width="3" fill="none"/>'
    : '<rect x="1" y="1" width="78" height="86" rx="9" fill="#4a3516" stroke="#ffd86b" stroke-width="2"/><path d="M8 87q4-28 32-28t32 28z" fill="#a0522d"/><ellipse cx="40" cy="46" rx="20" ry="18" fill="#e09a6a"/><path d="M6 32q34-13 68 0-34 7-68 0z" fill="#e8c050"/><path d="M22 28q3-20 18-20t18 20q-18-5-36 0z" fill="#d6a83c"/><path d="M27 38l10 4M53 38l-10 4" stroke="#5a2f16" stroke-width="3.5"/><circle cx="33" cy="45" r="2.4"/><circle cx="47" cy="45" r="2.4"/><path d="M26 54q14-8 28 0-4 7-14 4-10 3-14-4z" fill="#6b3a1c"/><circle cx="26" cy="51" r="4" fill="#d9704a"/><circle cx="54" cy="51" r="4" fill="#d9704a"/><path d="M71 86V50M65 50h12M65 50v-9M71 50v-9M77 50v-9" stroke="#8a6238" stroke-width="3"/>';
  return '<svg viewBox="0 0 80 88" width="' + s + '" height="' + s * 1.1 + '" class="xport">' + f + '</svg>';
}
const landSpeech = (r, text) => '<div class="lspeech">' + landFace(LANDS[r].boss.face, 46) + '<div><b>' + REGIONS[r].lord + '</b><br>“' + text + '”</div></div>';
const landRuleHtml = r => { const D = LANDS[r]; return '<div class="lrule" style="border-color:' + D.look.accent + '"><b style="color:' + D.look.accent + '">' + D.ruleIcon + ' ' + D.ruleName + '</b> ' + D.ruleText + ' <span class="note">' + D.advice + '</span></div>'; };
const helpHtml = (c, off) => { const H = LORD_HELP[CHARS[c].type]; return '<span class="lhelp' + (off ? ' off' : '') + '">' + H.icon + ' <b>' + H.name + '</b> ' + H.desc + '</span>'; };
const landFitTag = k => exFit(k) ? '<span class="xfit" style="color:' + LANDS[fitLand()].look.accent + '">' + LANDS[fitLand()].ruleIcon + ' ' + LANDS[fitLand()].fitText + '</span>' : '';
const landHelpChips = () => (save.exp.helps || []).map(t => '<span class="xchip" style="--tc:#9ff0c0" title="' + LORD_HELP[t].desc + '">🏰 ' + LORD_HELP[t].icon + ' ' + LORD_HELP[t].name + '</span>').join('');
const landGoal = () => L('일곱 땅을 차지하고, 왕도의 가장 큰 솥 안에 누가 있는지 알아내세요.', 'Take seven lands, and find out who is inside the biggest cauldron in the capital.');
const landProgress = () => L('땅 ', 'Lands ') + landCount() + '/7 · ' + L('비밀 조각 ', 'Secret pieces ') + save.lands.seen.length + '/7';
function landMapHtml() {
  if (landSel === null || !LANDS[landSel]) landSel = save.exp && save.exp.land || landNext() || LAND_OPEN[LAND_OPEN.length - 1];
  const run = save.exp, at = r => LANDS[r], home = { x: 6, y: 50 }, path = [home, ...LAND_KEYS.map(at), at(LAND_CAPITAL)];
  const roads = path.slice(1).map((p, i) => { const q = path[i], own = i === 0 || landOwned(i); return '<path d="M' + q.x * 8 + ' ' + q.y * 3.6 + 'Q' + (q.x + p.x) * 4 + ' ' + ((q.y + p.y) * 1.8 + (i % 2 ? 22 : -22)) + ' ' + p.x * 8 + ' ' + p.y * 3.6 + '" fill="none" stroke="' + (own ? '#c9a45c' : '#5a5f6c') + '" stroke-width="5" stroke-dasharray="' + (own ? '1 0' : '4 9') + '" stroke-linecap="round"/>'; }).join('');
  const node = r => {
    const D = LANDS[r], own = landOwned(r), v = landLord(r), ready = landReady(r), cap = r === LAND_CAPITAL, cls = own ? 'own' : ready ? 'open' : 'shut';
    const pic = own && v ? exPortrait(v.c, 46) : D.open && (own || ready) ? landFace(D.boss.face, 46) : '<span class="lk">' + (cap ? '🫕' : '🔒') + '</span>';
    const sub = own ? (v ? '🏰 ' + CHARS[v.c].name : '⚠ ' + L('영주 자리가 빔', 'No lord yet')) : run && run.land === r ? '🧭 ' + (run.leg + 1) + '/' + EX.legs : ready ? '⚔ ' + L('칠 수 있음', 'Open') : D.open ? L('앞 땅부터', 'Take the last one first') : L('다음 버전에서', 'Coming later');
    return '<button class="lnode ' + cls + (landSel === r ? ' sel' : '') + (cap ? ' cap' : '') + '" style="left:' + D.x + '%;top:' + D.y + '%" data-act="landsel" data-arg="' + r + '">' + pic + '<b>' + (cap ? '' : r + '. ') + landName(r) + '</b><small>' + sub + '</small></button>'; };
  const old = Object.keys(BONUS_TEXT).some(regionBonus);
  return '<h2>🗺 ' + L('일곱 땅', 'The Seven Lands') + '</h2><div class="lgoal">🎯 ' + landGoal() + ' <b>' + landProgress() + '</b></div>' +
    '<div class="lmap"><svg viewBox="0 0 800 360" preserveAspectRatio="none">' + '<path d="M0 0H330L250 190 0 170z" fill="#24382f"/><path d="M0 170 250 190 330 360H0z" fill="#4a3b1c"/><path d="M330 0H640L600 200 250 190z" fill="#2c3040"/><path d="M250 190 600 200 660 360H330z" fill="#33283a"/><path d="M640 0H800V360H660L600 200z" fill="#3a2433"/>' + roads + '</svg>' +
    '<div class="lhome" style="left:' + home.x + '%;top:' + home.y + '%">🏚<small>' + L('내 성', 'Home') + '</small></div>' + [...LAND_KEYS, LAND_CAPITAL].map(node).join('') + '</div>' + landPanel(landSel) +
    '<h3>🗝 ' + L('비밀 조각', 'Secret pieces') + '</h3><div class="lpieces">' + LAND_KEYS.map(r => save.lands.seen.includes(r) ? '<button class="mb small" data-act="landpiece" data-arg="' + r + '">' + SECRETS[r].title + '</button>' : '<span class="lp">' + r + '. ???</span>').join('') + '</div>' +
    (old ? '<div class="note" style="margin-top:8px">' + L('옛 정복 지도에서 얻은 보너스는 그대로 받습니다: ', 'You keep the bonuses you won on the old conquest map: ') + bonusSummary() + '</div>' : '') +
    '<div style="margin-top:12px"><button class="mb" data-act="menu">← ' + L('메뉴', 'Menu') + '</button><button class="mb" data-act="collection">' + L('컬렉션', 'Collection') + '</button><button class="mb" data-act="cards">✨ ' + L('카드 덱', 'Card deck') + '</button><button class="mb" data-act="intro">' + L('이야기', 'Story') + '</button></div>';
}
function landPanel(r) {
  const run = save.exp, D = LANDS[r], own = landOwned(r), v = landLord(r), go = (t, act) => '<button class="mb big go" data-act="' + act + '" data-arg="' + r + '">' + t + '</button>';
  const cont = run ? '<div class="note">' + (run.land && run.land !== r ? L('지금은 ' + landName(run.land) + ' 원정 중입니다.', 'You are on an expedition to ' + landName(run.land) + '.') : !run.land ? L('예전에 떠난 원정이 아직 끝나지 않았습니다. 마치면 새 지도의 원정을 떠날 수 있습니다.', 'An expedition from before the new map is still running. Finish it, then set out on the new map.') : '') + '</div>' + go('🧭 ' + L('원정 이어 하기 ', 'Continue the expedition ') + (run.leg + 1) + '/' + EX.legs, 'exopen') : '';
  if (!D.open) return '<div class="lpanel"><h3>' + landName(r) + ' 🔒</h3><p>' + (r === LAND_CAPITAL ? L('가장 큰 솥이 여기 있습니다. 뚜껑이 가끔 들썩입니다. 일곱 땅을 모두 차지하면 열립니다.', 'The biggest cauldron is here. Now and then its lid rattles. Opens once you hold all seven lands.') : L('영주: ', 'Lord: ') + REGIONS[r].lord) + '</p><p class="note">' + L('이 땅은 다음 버전에서 열립니다. 아직 할 수 없습니다.', 'This land comes in a later version. It can\'t be played yet.') + '</p>' + cont + '</div>';
  if (!own && !landReady(r)) return '<div class="lpanel"><h3>' + r + '. ' + landName(r) + ' 🔒</h3>' + landSpeech(r, REGIONS[r].taunt) + '<p class="note">' + L(landName(r - 1) + '부터 차지하면 열립니다.', 'Take ' + landName(r - 1) + ' first.') + '</p>' + cont + '</div>';
  return '<div class="lpanel"><h3>' + r + '. ' + landName(r) + (own ? ' <span style="color:#9f9">✔ ' + L('내 땅', 'Yours') + '</span>' : '') + '</h3>' +
    (own ? (v ? '<div class="lspeech">' + exPortrait(v.c, 46) + '<div><b style="color:' + CHARS[v.c].color + '">' + CHARS[v.c].name + '</b> ' + L('영주', 'rules here') + '<br>' + helpHtml(v.c) + '</div></div>' : '<p>⚠ ' + L('영주 자리가 비어 있어 도움이 없습니다.', 'Nobody rules here, so there is no help.') + ' ' + (save.vets.some(o => !lordOf(o.id)) ? '<button class="mb" data-act="landlord" data-arg="' + r + '">🏰 ' + L('영주 앉히기', 'Choose a lord') + '</button>' : '') + '</p>') : landSpeech(r, REGIONS[r].taunt)) +
    landRuleHtml(r) + (cont || go(own ? '🔁 ' + L('다시 원정 떠나기', 'Replay this expedition') : '⚔ ' + L('이 땅으로 원정 떠나기', 'Set out for this land'), 'landgo')) +
    (own && !landNext() ? '<div class="note">' + L('셋째 땅은 다음 버전에서 열립니다. 그때까지 가진 땅에서 영웅을 더 키우고, 더 위험한 원정에 나설 수 있습니다.', 'The third land comes in a later version. Until then you can raise more heroes here and try more dangerous expeditions.') + '</div>' : '') + '</div>';
}
// choosing a lord: after a won expedition, or for an empty seat from the map
const landSeat = () => save.exp && save.exp.stage === 'end' && save.exp.land ? save.exp.land : landLordFor;
function landLordHtml() {
  const r = landSeat(), E = save.exp && save.exp.end, raised = E ? E.vet : 0, now = landLord(r), all = save.vets.slice().sort((a, b) => (b.id === raised) - (a.id === raised) || (now ? (b.id === now.id) - (a.id === now.id) : 0) || b.id - a.id);
  if (!all.some(v => v.id === landLordPick)) landLordPick = now ? now.id : raised || (all.find(v => !lordOf(v.id)) || { id: null }).id;
  const card = v => { const busy = lordOf(v.id), other = busy && busy !== r, t = CHARS[v.c].type, twin = LAND_KEYS.some(q => q !== r && landLord(q) && CHARS[landLord(q).c].type === t);
    return '<button class="xvet' + (landLordPick === v.id ? ' on' : '') + '" data-act="landpick" data-arg="' + v.id + '"' + (other ? ' disabled style="opacity:0.5"' : '') + '>' + exPortrait(v.c, 52) + '<div><b style="color:' + CHARS[v.c].color + '">' + CHARS[v.c].name + '</b> <span style="color:#ffd24a">' + exGrowTxt(v.grow) + '</span>' +
      (v.id === raised ? ' <span style="color:#9f9">⭐ ' + L('방금 키운 영웅', 'just raised') + '</span>' : '') + (busy === r ? ' <span class="note">🏰 ' + L('지금 영주', 'rules here now') + '</span>' : other ? ' <span class="note">🏰 ' + L(landName(busy) + '의 영주', 'rules ' + landName(busy)) + '</span>' : '') + '<br>' + helpHtml(v.c) +
      (twin ? '<br><span style="color:#ffb27a">' + L('같은 직업 영주가 이미 있습니다. 도움은 겹치지 않습니다.', 'Another lord of this class already helps. The same help does not add up.') + '</span>' : '') + '</div></button>'; };
  return '<h2 style="color:#ffd24a">🏰 ' + L(landName(r) + '의 영주는 누구?', 'Who will rule ' + landName(r) + '?') + '</h2>' + (E ? landSpeech(r, LANDS[r].lines.won) : '') +
    '<div class="sub">' + L('영주는 직업에 따라 다음 원정부터 한 가지를 돕습니다. 영주를 고참으로 데려갈 수도 있지만, 그 원정 동안 그 땅의 도움은 꺼집니다.', 'A lord gives one help to your later expeditions, by class. You can still take a lord along as your veteran, but that land\'s help is off for that expedition.') + '</div><div class="xvets">' + all.map(card).join('') + '</div>' +
    '<div style="margin-top:12px"><button class="mb big go" data-act="landset"' + (landLordPick === null ? ' disabled' : '') + '>🏰 ' + L('영주로 앉히기', 'Make them lord') + '</button>' + (E ? '' : '<button class="mb" data-act="map">← ' + L('지도', 'Map') + '</button>') + '</div>';
}
const landStoryHtml = () => secretHtml(save.exp.land) + '<div style="margin-top:12px"><button class="mb big go" data-act="landtold">▶ ' + L('장화를 신는다', 'Pull your boots on') + '</button></div>';
const landSecretHtml = () => secretHtml(landSecret) + '<div style="margin-top:12px"><button class="mb" data-act="map">← ' + L('지도', 'Map') + '</button></div>';
// on the set-out screen: which lords help this time
function landHelpList(vetId) {
  const ls = LAND_KEYS.filter(landLord); if (!ls.length) return '';
  const used = new Set();
  return '<h3>🏰 ' + L('영주들의 도움', 'Help from your lords') + '</h3><div class="lhelps">' + ls.map(r => { const v = landLord(r), t = CHARS[v.c].type, away = v.id === vetId, twin = !away && used.has(t); if (!away) used.add(t);
    return '<div class="lspeech">' + exPortrait(v.c, 40) + '<div><b style="color:' + CHARS[v.c].color + '">' + CHARS[v.c].name + '</b> <span class="note">' + landName(r) + '</span><br>' + helpHtml(v.c, away || twin) + (away ? '<br><b style="color:#ff9a8a">' + L('함께 떠나므로 이번 원정에서는 꺼짐', 'Off for this expedition: this lord is coming with you') + '</b>' : twin ? '<br><span class="note">' + L('같은 도움은 겹치지 않음', 'The same help does not add up') + '</span>' : '') + '</div></div>'; }).join('') + '</div>';
}
function landAction(act, arg) { // from exAction(): true when it was one of these
  const e = save.exp;
  if (act === 'landsel') { landSel = +arg; renderMeta(); }
  else if (act === 'landgo') { if (!e && landReady(+arg)) { exPick.land = +arg; exPick.danger = landOwned(+arg) ? save.exDanger || 1 : 1; exAction('exopen'); } }
  else if (act === 'landpiece') { landSecret = save.lands.seen.includes(+arg) ? +arg : 1; if (save.lands.seen.includes(landSecret)) showMeta('secret'); }
  else if (act === 'landlord') { if (!(e && e.stage === 'end') && landOwned(+arg) && !landLord(+arg)) { landLordFor = +arg; landLordPick = null; showMeta('exlord'); } }
  else if (act === 'landpick') { const o = lordOf(+arg); if (!o || o === landSeat()) landLordPick = +arg; renderMeta(); }
  else if (act === 'landset') { const r = landSeat(); if (landAppoint(r, landLordPick)) { landLordPick = null; exSnd('clear'); if (e && e.stage === 'end' && e.land) { e.end.lordDone = true; writeSave(); exShow(); } else { landSel = r; writeSave(); showMeta('map'); } } else renderMeta(); }
  else if (act === 'landtold') { if (e && e.end && e.land) { if (!save.lands.seen.includes(e.land)) save.lands.seen.push(e.land); e.end.told = true; writeSave(); exShow(); } }
  else return false;
  return true;
}
