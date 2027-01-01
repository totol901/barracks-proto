'use strict';
// v0.33 battle events (solo battles only): once per battle, around the middle, one rule flips. Announced EVENT.warn seconds ahead.
//  반란 (mutiny): my largest slime changes sides; in EVENT.both of these battles the enemy's largest does too.
//     Counter: every house melted during the countdown keeps 1/3 of that slime loyal (up to 2/3), heroes hit a rebel at full
//     strength while slimes hesitate (EVENT.hesitate), and whoever brings a rebel down gets gold and its mutations for their next slimes.
//  솥 교환 (swap): one cauldron of each side trades places. HP, ingredients and queued mutations stay with their owner, so nobody
//     loses the damage they dealt; the houses and land around each spot stay where they are and change owner.
//     Counter: melt the houses around the marked cauldron first (each comes out of the moved cauldron as a mutant guard), and hold gold: heroes bought after
//     the swap walk out of the cauldron that moved. Both cauldrons are shielded for EVENT.shield seconds.
// Nothing here calls Math.random (own seeded generator), so a battle is the same up to the event with events on or off.
// Switches: EVENTS_ON in config.js; URL ?events=0 (off), ?event=mutiny|mutiny2|swap (force one), ?eventat=SECONDS, ?evseed=N.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

const evQ = new URLSearchParams(location.search);
let evOn = EVENTS_ON && evQ.get('events') !== '0' && !autotest0();
function autotest0() { return location.hash.startsWith('#autotest'); } // the self-test checks the plain rules (tools/eventcheck.mjs covers events)
let evForce = ['mutiny', 'mutiny2', 'swap'].includes(evQ.get('event')) ? evQ.get('event') : null, evForceAt = +evQ.get('eventat') || 0, evSeed = evQ.get('evseed') !== null ? +evQ.get('evseed') : null;
let ev = null; // { kind, at, both, state: 'wait' | 'warn' | 'done' | 'skipped', mark: [slime id, slime id], vats: [mine, theirs], melts, log }
const EV_NAME = { mutiny: L('반란', 'Mutiny'), swap: L('솥 교환', 'Cauldron Swap') };
const EV_ICON = { mutiny: '🚩', swap: '🔄' }, EV_COLOR = { mutiny: '#ff9a4a', swap: '#c79bff' };

const evRng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// called at the end of reset()
function eventsReset() {
  ev = null;
  if (!evOn || !v17 || tut || coop || musou) return;
  const r = evRng((evSeed !== null ? evSeed : Date.now() ^ ((save.runs | 0) * 7919)) * 2654435761 | 0);
  const a = r(), b = r(), c = r(), kinds = Object.keys(EV_NAME).filter(k => k !== save.lastEv); // never the same event twice in a row
  const xe = evForce ? undefined : exEvent(a, b); if (xe === null) return; // v0.34: the expedition route decides
  ev = { kind: xe ? xe.kind : evForce ? evForce.replace('2', '') : kinds[Math.floor(a * kinds.length)], at: evForceAt || xe && xe.at || EVENT.from + EVENT.spread * b + EVENT.perTier * (runTier - 1),
         both: xe ? xe.both : evForce ? evForce === 'mutiny2' : c < EVENT.both, state: 'wait', mark: [-1, -1], vats: null, melts: 0, syms: [], doneAt: 0, log: null };
}
const evWarn = () => !!ev && ev.state === 'warn';
const evMarked = s => { const u = ev && units.find(u => u.id === ev.mark[s]); return u && u.hp > 0 && u.side === s ? u : null; };
const evLargest = s => units.reduce((a, u) => !u.isHero && u.hp > 0 && u.side === s && !u.rebel && (!a || u.hp > a.hp) ? u : a, null);
const evLeft = s => barracks.reduce((n, b) => n + (b.alive && b.side === s ? Math.max(0, b.hp) / b.maxHp : 0), 0);

// called from update() after the units moved and merged
function eventsTick() {
  exTick(); // v0.34
  if (!ev || gameOver || ev.state === 'done' || ev.state === 'skipped') return;
  if (![PLAYER, ENEMY].every(s => barracks.some(b => b.alive && b.side === s))) return; // v0.34.1: a side just lost its last cauldron; the end of this step decides the battle
  if (ev.state === 'wait') {
    if (time < ev.at - EVENT.warn) return;
    if (Math.min(evLeft(PLAYER), evLeft(ENEMY)) < EVENT.minLeft) { ev.state = 'skipped'; return; } // all but over: let it end
    ev.state = 'warn'; if (!exLive()) { save.lastEv = ev.kind; writeSave(); }
    banner(EV_ICON[ev.kind] + ' ' + EV_NAME[ev.kind] + L('까지 ' + EVENT.warn + '초!', ' in ' + EVENT.warn + ' s!'), EV_COLOR[ev.kind], 2.6, 30);
  }
  if (ev.kind === 'mutiny') { // the mark sticks to one slime; when that one dies or merges away, the largest one now is next
    if (!evMarked(PLAYER)) { const u = evLargest(PLAYER); ev.mark[PLAYER] = u ? u.id : -1; }
    if (ev.both && !evMarked(ENEMY)) { const u = evLargest(ENEMY); ev.mark[ENEMY] = u ? u.id : -1; }
  } else if (!ev.vats || ev.vats.some((b, s) => !b.alive || b.side !== s)) ev.vats = evPickVats();
  if (time < ev.at) return;
  if (ev.kind === 'mutiny') { if (!evMutiny()) { ev.state = 'skipped'; ev.doneAt = time; return; } } else evSwap();
  ev.state = 'done'; ev.doneAt = time;
  flashT = 0.2; shake(0.4, 6);
}
// called from feedHouse()
function eventsMelted(h) { if (evWarn()) { ev.melts++; ev.syms.push(h.sym); } }
const evLoyal = () => Math.min(EVENT.loyalMax, ev.melts) / (EVENT.loyalMax + 1);

// ---------------- 반란 ----------------
function evMutiny() { // false: there was no slime to rebel, so nothing happened (v0.34.1)
  const out = [evMarked(PLAYER), ev.both ? evMarked(ENEMY) : null], loyal = evLoyal();
  if (!out.some(Boolean)) { banner(L('🚩 반란 불발: 등 돌릴 슬라임이 없다', '🚩 No mutiny: there was no slime to turn'), EV_COLOR.mutiny, 2.6, 26); return false; }
  ev.log = { hp: out.map(u => u ? u.hp : 0), loyal, mine: !!out[PLAYER] };
  out.forEach((u, s) => {
    if (!u) return;
    const k = s === PLAYER ? loyal : 0, keep = u.hp * k, traits = traitsOf(u).slice(), floor = EVENT.rageMin + EVENT.rageMinTier * (runTier - 1);
    const all = units.reduce((n, o) => n + (o.side === s && !o.isHero && o.hp > 0 ? o.hp : 0), 0);
    u.hp = Math.max(floor, Math.min(u.hp * EVENT.rage, all * EVENT.rageCap)) * (1 - k); u.peak = u.hp; u.side = 1 - s; u.pid = 0; u.home = -1; u.house = undefined; u.mode = 'march'; u.order = null; u.moving = null;
    u.builder = false; u.bHp = undefined; u.work = null; u.tauntT = 0; u.tauntBy = null; u.detour = null; u.horde = false;
    u.rebel = true; u.stunT = EVENT.daze; // dazed for a moment: the first blow is mine
    if (selected === u) selected = null;
    if (barracksAt(u.x, u.y)) { const q = evFreeTile(u.x, u.y); if (q) { u.x = q.x; u.y = q.y; } } // never inside the pot it just left
    if (keep >= 1) {
      const t = evFreeTile(u.x, u.y);
      if (t) units.push(makeSlime({ id: nextId++, side: s, hp: keep, x: t.x, y: t.y, moving: null, atkCd: 0, home: -1, mode: 'march', order: null, traits, dmgMul: u.dmgMul, spdMul: u.spdMul }));
    }
    effects.push({ burst: true, x: u.x, y: u.y, t: 1.1, max: 1.1, color: SIDE_COLOR[u.side], colors: [SIDE_COLOR[u.side], '#ffd24a', '#fff'], n: 26 });
    effects.push({ text: s === PLAYER ? L('배신!', 'Betrayed!') : L('우리 편으로!', 'Joins us!'), x: u.x, y: u.y, t: 1.8, max: 1.8, color: s === PLAYER ? '#ff9a8a' : '#9fd0ff' });
  });
  banner(!out[PLAYER] ? L('🚩 적 슬라임이 우리 편으로 넘어왔다!', '🚩 An enemy slime joins us!') : ev.both && out[ENEMY] ? L('🚩 양쪽에서 반란!', '🚩 Mutiny on both sides!') : L('🚩 반란! 배신자를 쓰러뜨려라', '🚩 Mutiny! Bring the rebel down'), EV_COLOR.mutiny, 2.6, 30);
  return true;
}
// nearest tile to (x, y) that is free
function evFreeTile(x, y) {
  let best = null, bd = Infinity;
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const d = Math.hypot(tx - x, ty - y);
    if (d > 0 && d < bd && !barracksAt(tx, ty) && !tileTaken(HERO_PROBE, tx, ty)) { bd = d; best = { x: tx, y: ty }; }
  }
  return best;
}
// called from onSlimeDeath(): the side that brings a rebel down gets gold and the rebel's mutations for its next slimes
function rebelDown(src, t) {
  const s = src.side; if (s === t.side) return;
  payGold(s, EVENT.bounty, t.x, t.y);
  const v = barracks.filter(b => b.alive && b.side === s).sort((a, b) => Math.hypot(a.x - t.x, a.y - t.y) - Math.hypot(b.x - t.x, b.y - t.y))[0], tr = traitsOf(t).length ? traitsOf(t) : ['giant'];
  if (s === PLAYER && exB) exB.rebel = tr.slice(); // v0.34: may come back as a card
  if (v) { (v.mutQ = v.mutQ || []).push(...tr); effects.push({ x1: t.x, y1: t.y, x2: v.x, y2: v.y, side: s, t: 0.8, w: 4, color: '#b07aff' }); }
  if (s === PLAYER) banner(L('배신자 처단! 다음 슬라임이 ', 'Rebel down! Next slimes: ') + tr.map(k => TRAITS[k].icon + TRAITS[k].name).join(' '), '#ffe680', 2.2, 24);
}

// ---------------- 솥 교환 ----------------
// mine: the one with the most houses around it; theirs: the one I have hurt the most (a tie: the one across from mine)
function evPickVats() {
  const near = b => houses.filter(h => h.hp > 0 && h.side === b.side && cheb(h.x, h.y, b.x, b.y) <= EVENT.landR).length, of = s => barracks.filter(b => b.alive && b.side === s);
  const m = of(PLAYER).sort((a, b) => near(b) - near(a) || a.id - b.id)[0];
  const t = of(ENEMY).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || Math.abs(a.y - m.y) - Math.abs(b.y - m.y))[0];
  return [m, t];
}
const evHouses = b => houses.filter(h => h.hp > 0 && h.side === b.side && cheb(h.x, h.y, b.x, b.y) <= EVENT.landR);
function evSwap() {
  const [m, t] = ev.vats;
  ev.log = { hp: [m.hp / m.maxHp, t.hp / t.maxHp], houses: [evHouses(m).length, evHouses(t).length] };
  // the ground first, while each cauldron is still in its old spot: houses, fields and land around it stay and change owner
  const flips = [];
  for (const b of [m, t]) { const to = 1 - b.side;
    for (const h of evHouses(b)) flips.push(() => { h.side = to; h.pid = 0; h.spawnT = HOUSE_SPAWN_INTERVAL; h.nextBuilderAt = time + BUILDER_EVERY; });
    forGround(b, EVENT.landR, (x, y) => { const i = y * COLS + x; if (owner[i] === b.side || cheb(x, y, b.x, b.y) <= VAT_GROUND_RADIUS) flips.push(() => { owner[i] = to; capAt[i] = time; }); }); }
  for (const f of flips) f();
  for (const b of [m, t]) if (b.hx === undefined) { b.hx = b.x; b.hy = b.y; } // the house lattice stays lined up with the first spot
  [m.x, t.x] = [t.x, m.x]; [m.y, t.y] = [t.y, m.y];
  m.flag = { x: m.x + (m.x < COLS / 2 ? 1 : -1), y: m.y };
  for (const b of [m, t]) {
    b.capT = 0; b.capBy = -1; b.shieldUntil = time + EVENT.shield; b.spawnT = Math.min(b.spawnT, 0.5);
    for (const u of units) if (u.hp > 0) {
      if (u.side !== b.side && u.moving && u.moving.x === b.x && u.moving.y === b.y) u.moving = null;
      if (u.side !== b.side && u.x === b.x && u.y === b.y) { const q = evFreeTile(u.x, u.y); if (q) { u.x = q.x; u.y = q.y; u.moving = null; } } // nobody is left sitting in the other side's pot
      if (u.home === b.id && u.mode === 'rally') u.mode = 'march';
      if (u.isHero && u.mode === 'auto') { u.post = -1; u.guarding = -1; } // auto heroes pick the cauldron near them again
    }
    effects.push({ burst: true, x: b.x, y: b.y, t: 1.2, max: 1.2, color: SIDE_COLOR[b.side], colors: [SIDE_COLOR[b.side], '#fff', EV_COLOR.swap], n: 30 });
    effects.push({ text: b.side === PLAYER ? L('이제 내 솥! 지켜라', 'Mine now! Defend it') : L('이제 적 솥! 부숴라', 'Theirs now! Destroy it'), x: b.x, y: b.y, t: 2.4, max: 2.4, color: b.side === PLAYER ? '#9fd0ff' : '#ff9a8a' });
  }
  effects.push({ x1: m.x, y1: m.y, x2: t.x, y2: t.y, side: PLAYER, t: 1, w: 6, color: EV_COLOR.swap });
  for (const s of ev.syms.slice(0, EVENT.guardMax)) { const q = evFreeTile(m.x, m.y); if (!q) break; // the melted houses leap out as mutants
    const k = SYMS[s].trait; units.push(makeSlime({ id: nextId++, side: PLAYER, hp: EVENT.guardHp + EVENT.guardHpTier * (runTier - 1), x: q.x, y: q.y, moving: null, atkCd: 0, home: -1, mode: 'march', order: null, traits: [k] }));
    effects.push({ pop: true, x: q.x, y: q.y, side: PLAYER, t: 0.6, max: 0.6, color: TRAITS[k].color }); effects.push({ text: TRAITS[k].icon + L(' 수비대!', ' Guard!'), x: q.x, y: q.y, t: 1.5, max: 1.5, color: TRAITS[k].color }); }
  heroBarracks = barracks.indexOf(m); // heroes bought from now on walk out of the cauldron that moved
  countTerritory();
  banner(L('🔄 솥 교환! 주인이 바뀌었다', '🔄 Cauldron swap! New owners'), EV_COLOR.swap, 2.6, 30);
}
const evCrack = () => exLive() ? 1 + Math.max(0, time - EX.crackAt) / EX.crackSecs : ev && ev.state === 'done' ? Math.min(EVENT.crackMax, 1 + (time - ev.doneAt) / EVENT.crack) : 1; // how much harder every hit on a cauldron lands
const vatShielded = b => b.shieldUntil !== undefined && time < b.shieldUntil;

// ---------------- drawing ----------------
const EV_FONT = '"Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
function evTag(text, X, Y, color, size) {
  ctx.font = 'bold ' + size + 'px ' + EV_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 12; X = Math.max(w / 2 + 2, Math.min(CW - w / 2 - 2, X)); Y = Math.max(size, Y);
  ctx.fillStyle = 'rgba(12,8,20,0.88)'; ctx.fillRect(X - w / 2, Y - size * 0.75, w, size * 1.5);
  ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.strokeRect(X - w / 2, Y - size * 0.75, w, size * 1.5); ctx.lineWidth = 1;
  ctx.fillStyle = color; ctx.fillText(text, X, Y + 1);
}
function evRing(x, y, r, color) {
  const [X, Y] = P(x, y), k = 0.5 + 0.5 * Math.sin(rt * 6);
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.globalAlpha = 0.55 + 0.45 * k;
  ctx.beginPath(); ctx.ellipse(X, Y, r + 4 * k, (r + 4 * k) * 0.5, 0, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1; ctx.globalAlpha = 1;
}
// on the board, after the units (from draw())
function drawEventMarks() {
  exMarks(); // v0.34
  if (!ev || gameOver) return;
  const fs = mobile ? 15 : 11, n = Math.max(0, Math.ceil(ev.at - time));
  if (evWarn() && ev.kind === 'mutiny') for (const s of [PLAYER, ENEMY]) { const u = evMarked(s); if (!u) continue;
    const [x, y] = unitPos(u), [X, Y] = P(x, y); evRing(x, y, 24, EV_COLOR.mutiny);
    evTag('🚩 ' + (s === PLAYER ? L('배신 ', 'Turns ') : L('내 편으로 ', 'Joins me ')) + n, X, Y - 42, s === PLAYER ? '#ff9a8a' : '#9fd0ff', fs); }
  if (evWarn() && ev.kind === 'swap' && ev.vats) for (const b of ev.vats) {
    const [X, Y] = P(b.x, b.y); evRing(b.x, b.y, 30, EV_COLOR.swap);
    evTag('🔄 ' + (b.side === PLAYER ? L('적에게 ', 'To the enemy ') : L('내 것으로 ', 'Becomes mine ')) + n, X, Y < 165 ? Y + 34 : Y - 46, b.side === PLAYER ? '#ff9a8a' : '#9fd0ff', fs);
    for (const h of evHouses(b)) evRing(h.x, h.y, 17, b.side === PLAYER ? '#ff9a8a' : '#9fd0ff'); }
  for (const u of units) if (u.rebel && u.hp > 0) { const [x, y] = unitPos(u), [X, Y] = P(x, y); evTag('🚩 ' + (u.side === ENEMY ? L('배신자', 'Rebel') : L('귀순자', 'Defector')), X, Y - 40, u.side === ENEMY ? '#ff9a8a' : '#9fd0ff', fs); }
  for (const b of barracks) if (b.alive && vatShielded(b)) { const [X, Y] = P(b.x, b.y);
    ctx.strokeStyle = '#e8d8ff'; ctx.fillStyle = 'rgba(199,155,255,0.22)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(X, Y - 10, 27, 25, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.lineWidth = 1;
    evTag('🛡 ' + Math.ceil(b.shieldUntil - time), X, Y - 46, '#e8d8ff', fs); }
}
// the lines of the countdown strip: [title, tip]
function eventText() {
  const n = Math.max(0, Math.ceil(ev.at - time));
  if (ev.kind === 'mutiny') { const m = Math.min(EVENT.loyalMax, ev.melts) + '/' + EVENT.loyalMax;
    return [L('🚩 반란까지 ' + n + '초', '🚩 Mutiny in ' + n + ' s') + (ev.both ? L(' (양쪽 모두)', ' (both sides)') : ''),
      L('가장 큰 슬라임이 배신! 집을 녹이면 1/3씩 남음 (' + m + ')', 'Your largest slime turns! Melt a house: 1/3 stays (' + m + ')')]; }
  const k = ev.vats ? evHouses(ev.vats[PLAYER]).length : 0, g = Math.min(EVENT.guardMax, ev.melts) + '/' + EVENT.guardMax;
  return [L('🔄 솥 교환까지 ' + n + '초', '🔄 Cauldron swap in ' + n + ' s'),
    k ? L('표시된 집 ' + k + '채가 넘어감! 녹이면 변이 수비대로 (' + g + ')', k + ' marked houses will be lost! Melt them into guards (' + g + ')')
      : L('집을 녹이면 옮긴 솥의 변이 수비대로 (' + g + ')', 'Melted houses become guards at the moved cauldron (' + g + ')')];
}
// the strip under the army bar (from drawGoal())
function drawEventStrip() {
  if (!evWarn() || gameOver) return;
  const [a, b] = eventText(), k = mobile ? 1.35 : 1, col = EV_COLOR[ev.kind], x = CW / 2, y = 53, h = 44 * k, f1 = 'bold ' + Math.round(18 * k) + 'px ' + EV_FONT;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  let s2 = Math.round(12 * k); ctx.font = 'bold ' + s2 + 'px ' + EV_FONT;
  while (s2 > 9 && ctx.measureText(b).width > CW - 60) ctx.font = 'bold ' + --s2 + 'px ' + EV_FONT;
  const w2 = ctx.measureText(b).width; ctx.font = f1; const w = Math.max(w2, ctx.measureText(a).width) + 24, left = Math.max(0, Math.min(1, (ev.at - time) / EVENT.warn));
  ctx.fillStyle = 'rgba(20,10,30,0.88)'; ctx.fillRect(x - w / 2, y, w, h);
  ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(x - w / 2, y, w, h); ctx.lineWidth = 1;
  ctx.fillStyle = col; ctx.fillRect(x - w / 2, y + h - 4, w * left, 4);
  ctx.fillStyle = left < 0.25 && Math.sin(rt * 10) > 0 ? '#fff' : col; ctx.fillText(a, x, y + 13 * k);
  ctx.fillStyle = '#efe8ff'; ctx.font = 'bold ' + s2 + 'px ' + EV_FONT; ctx.fillText(b, x, y + 31 * k);
}
