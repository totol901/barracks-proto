'use strict';
// v0.32 online co-op, phase 1: two friends, one link, a cauldron each, one battle to the end.
//  - The co-op map (coop = true, src/state.js): my side has 2 cauldrons, pid 0 (host, top) and pid 1 (friend, bottom); the enemy
//    has one big boss cauldron (BOSS in config.js). Each player has their own purse, shop, rerolls, 3-merge, bench, card hand,
//    synergies, houses and land income (the tiles nearer their cauldron). Slimes and land are shared.
//  - Solo (or when the friend leaves): the second cauldron is run by an AI ally (coopAiAct, the econcheck "normal" bot).
//  - Network (src/net.js): host-authoritative. The host runs the sim and sends snapshots (~12 Hz, per-unit deltas); the guest
//    sends commands (buy, reroll, sell, deploy, melt, feed a house, orders, auto) and only draws (units move on locally between
//    snapshots). The guest runs as curP = 1 so the HUD, shop and bench code show their own things unchanged.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

const COOP_SNAP_SECS = 0.08, COOP_FULL_SECS = 3, COOP_AI_SECS = 0.5;
const COOP_TINT = ['#7fe0ff', '#ffc65a']; // owner marks on heroes and houses (me / friend)
const isGuest = () => coop && typeof netRole !== 'undefined' && netRole === 'guest';
const isHostOnline = () => coop && typeof netRole !== 'undefined' && netRole === 'host';
const coopSend = m => { if (typeof Net !== 'undefined' && Net.peerHere) Net.send(m); };
let guestGaps = 0, guestFullAsk = -9;
const wt = () => performance.now() / 1000; // v0.32.1: wall clock (rt stops while a window isn't painted)
let coopRoutT = 0; // v0.32.2: seconds our side has had nobody on the field (host; sent to the guest)
let coopStarting = false, coopHostGone = false, peerTime = null, peerTimeAt = 0, guestWait = false, guestLastK = 0, guestStatT = 0;
const COOP_WAIT_SECS = 2, COOP_HOST_GONE_SECS = 15; // guest: "waiting for the host" after this gap; the battle ends this long after the host left

// ---------------- starting a co-op battle ----------------
function coopBegin(ai1, deck1) {
  coop = true; coopMe = 0; coopAi1 = !!ai1; coopDeck1 = deck1 || null; coopHostGone = false;
  coopStarting = true;
  try { save.musou = false; const ok = startRun(Math.min(COOP_TIER, save.maxTier)); if (ok) { stage = UNLOCK_ALL; reset(); coopRoutT = 0; renderDeckRow(); } return ok; }
  finally { coopStarting = false; }
}
function coopStartSolo() { if (typeof netRole !== 'undefined' && netRole) return false; return coopBegin(true, null); }
// lobby Start (src/menus.js): the host starts and tells the guest
function coopHostStart() {
  if (!coopBegin(!(typeof Net !== 'undefined' && Net.peerHere), coopGuestDeck)) return false;
  coopSnapReset();
  coopSend({ t: 'start', tier: runTier, stage, heights, v: GAME_VERSION });
  coopSendSnap(true);
  return true;
}
// any other run (map, tiers, tutorial) is a plain one
{ const sr = startRun; startRun = (t, r) => { if (!coopStarting) { coop = false; coopMe = 0; curP = 0; } return sr(t, r); }; }
{ const st = startTutorial; startTutorial = () => { coop = false; coopMe = 0; curP = 0; return st(); }; }

// ---------------- AI ally (the second cauldron when nobody runs it) ----------------
function coopTick(dt) {
  // v0.32.2: a siege can leave our cauldrons alive but buried (no ground to spawn on, nobody to retake them, the enemy never
  // finishing them), so the battle never ended. Nobody of ours on the field for COOP_ROUT_SECS = defeat, with a countdown.
  let ours = 0; for (const u of units) if (u.hp > 0 && u.side === PLAYER) ours += u.isHero ? COOP_ROUT_ARMY : 1; // a stray house slime or two is no army
  const army = ours >= COOP_ROUT_ARMY;
  coopRoutT = army || time < COOP_ROUT_FROM ? 0 : coopRoutT + dt;
  if (!gameOver && coopRoutT >= COOP_ROUT_SECS) { gameOver = 'lose'; overBy = 'rout'; banner(L('우리 병력이 전멸했습니다', 'Our army is wiped out'), '#ff8866', 4, 26); }
  // and the plain rule, checked here too (before the rest of the step): either of our cauldrons down or taken = defeat
  if (!gameOver && barracks.some(b => b.startSide === PLAYER && (!b.alive || b.hp <= 0 || b.side !== PLAYER))) { gameOver = 'lose'; overBy = 'vats'; }
  for (const b of barracks) if (b.boss && b.side === ENEMY) b.interval = b.baseInterval * (1 + Math.max(0, time - BOSS.tireAt) / BOSS.tireSecs); // the boss tires
  if (time >= BOSS.tireAt && time - dt < BOSS.tireAt) banner(L('보스 솥이 지쳤다! 총공격!', 'The boss cauldron tires! All-out attack!'), '#ffd24a', 2.4, 24);
  for (const p of [0, 1]) {
    const P_ = PS[p]; if (!P_.ai) continue;
    if ((P_.aiT -= dt) > 0) continue;
    P_.aiT = COOP_AI_SECS;
    withP(p, () => coopAiAct(P_));
  }
}
function coopAiAct(P_) {
  if (gameOver) return;
  const room = fieldHeroes(PLAYER).length < heroCap(PLAYER) || heroBench[PLAYER].length < HERO_BENCH_SIZE;
  const owned = [...fieldHeroes(PLAYER), ...heroBench[PLAYER]];
  const want = i => shop[i] && (room || owned.filter(h => h.char === charKey(shop[i]) && h.star === 1).length >= 2);
  for (let i = 0; i < SHOP_SIZE; i++) if (gold >= HERO_COST && want(i)) buyHero(i);
  if (gold >= HERO_COST + REROLL_COST && !shop.some((c, i) => want(i))) reroll();
  if (heroBench[PLAYER].length && fieldHeroes(PLAYER).length < heroCap(PLAYER)) deployHero(PLAYER, 0, null);
  P_.aiMelt -= COOP_AI_SECS;
  if (P_.aiMelt <= 0 && gold >= HERO_COST) { P_.aiMelt = 15; const h = houses.find(o => o.hp > 0 && mine(o) && o.sym); if (h) feedHouse(h); }
}

// ---------------- guest commands (run on the host as player 1) ----------------
const coopUnit = id => units.find(u => u.id === id) || PS[1].bench.find(h => h.id === id) || null;
let coopCmdFrom = -1;
{ const nt = notify; notify = (text, u) => { if (coopCmdFrom === 1) { coopSend({ t: 'n', text }); return; } return nt(text, u); }; }
function coopCmd(pid, m) {
  if (gameOver || !coop) return;
  coopCmdFrom = pid;
  try { withP(pid, () => {
    const u = m.id !== undefined ? coopUnit(m.id) : null;
    if (m.c === 'buy') buyHero(m.i | 0);
    else if (m.c === 'reroll') reroll();
    else if (m.c === 'sell' && u) sellHero(u);
    else if (m.c === 'melt' && u) meltHero(u);
    else if (m.c === 'deploy' && u) { const i = heroBench[PLAYER].indexOf(u); if (i >= 0) deployHero(PLAYER, i, barracks.find(b => b.id === m.vat) || null); }
    else if (m.c === 'feed') { const h = houses.find(o => o.id === m.id); if (h) feedHouse(h); }
    else if (m.c === 'order') { const hs = (m.ids || []).map(coopUnit).filter(h => h && mine(h) && h.isHero && h.hp > 0); if (hs.length === 1) { hs[0].mode = 'hold'; hs[0].order = { x: m.x | 0, y: m.y | 0 }; } else if (hs.length) orderGroup(hs, m.x | 0, m.y | 0); }
    else if (m.c === 'auto') { for (const h of (m.ids || []).map(coopUnit)) if (h && mine(h) && h.isHero && h.hp > 0) setHeroAuto(h); autoT = 0; }
    else if (m.c === 'toggle' && u) toggleHeroAuto(u);
  }); } finally { coopCmdFrom = -1; }
}
// on the guest the same UI calls become commands to the host
{
  const wrap = (name, mk) => { const f = globalThis[name]; globalThis[name] = (...a) => isGuest() ? (coopSend(Object.assign({ t: 'c' }, mk(...a))), null) : f(...a); };
  wrap('buyHero', i => ({ c: 'buy', i }));
  wrap('reroll', () => ({ c: 'reroll' }));
  wrap('sellHero', h => ({ c: 'sell', id: h && h.id }));
  wrap('meltHero', h => ({ c: 'melt', id: h && h.id }));
  wrap('feedHouse', h => ({ c: 'feed', id: h && h.id }));
  wrap('deployHero', (side, i, b) => ({ c: 'deploy', id: (heroBench[PLAYER][i] || {}).id, vat: b ? b.id : -1 }));
  wrap('toggleHeroAuto', h => ({ c: 'toggle', id: h && h.id }));
  wrap('orderGroup', (hs, x, y) => ({ c: 'order', ids: hs.map(h => h.id), x, y }));
  const hta = heroesToAuto; heroesToAuto = () => { if (!isGuest()) return hta(); const hs = (group || (selected && selected.isHero ? [selected] : [])).filter(h => mine(h) && h.isHero); coopSend({ t: 'c', c: 'auto', ids: hs.map(h => h.id) }); return hs.length; };
  const rt_ = retreat; retreat = () => { if (isGuest() && typeof Net !== 'undefined') { Net.close(); netRole = null; } return rt_(); };
  const cs = castSkill; castSkill = (h, x, y) => { if (isGuest()) { notify(L('스킬은 자동으로 씁니다', 'Skills fire by themselves')); return false; } return cs(h, x, y); };
}
// a single hero order from a map click (input.js)
function orderHero(h, x, y) { if (isGuest()) { coopSend({ t: 'c', c: 'order', ids: [h.id], x, y }); return; } h.mode = 'hold'; h.order = { x, y }; }

// ---------------- snapshots (host -> guest) ----------------
const SNAP_SKIP = new Set(['sproutT', 'orphT', 'atkCd', 'bHp', 'workPaid', 'swingGold', 'autoWhy', 'autoGoal', 'path', 'guarding', 'post', 'xp', 'nextBuilderAt', 'clumping']);
const rnd = v => Math.round(v * 100) / 100;
function san(o) {
  const r = {};
  for (const k of Object.keys(o)) {
    if (SNAP_SKIP.has(k)) continue;
    let v = o[k];
    if (typeof v === 'function' || v === undefined) continue;
    if (typeof v === 'number') v = rnd(v);
    else if (v && typeof v === 'object' && !Array.isArray(v) && ('hp' in v && 'side' in v)) v = v.id !== undefined ? { ref: v.id } : null; // a unit reference
    else if (v && typeof v === 'object' && !Array.isArray(v)) { const c = {}; for (const kk of Object.keys(v)) { const w = v[kk]; if (typeof w !== 'function' && !(w && typeof w === 'object' && 'hp' in w && 'side' in w)) c[kk] = typeof w === 'number' ? rnd(w) : w; } v = c; }
    r[k] = v;
  }
  return r;
}
let snapLast = new Map(), snapT = 0, snapFullT = 0, snapFx = new WeakSet(), snapBn = new WeakSet(), snapTiles = '', snapSeq = 0;
function coopSnapReset() { snapLast = new Map(); snapT = 0; snapFullT = 0; snapFx = new WeakSet(); snapBn = new WeakSet(); snapTiles = ''; snapSeq = 0; }
// per-object deltas: only the fields that changed since the last snapshot (all of them on a full one)
function deltas(list, pre, full) {
  const out = [], seen = new Set();
  for (const o of list) {
    const key = pre + o.id; seen.add(key);
    const s = san(o), last = snapLast.get(key) || {}, d = {}, now = {};
    let n = 0;
    for (const k of Object.keys(s)) { const j = JSON.stringify(s[k]); now[k] = j; if (full || last[k] !== j) { d[k] = s[k]; n++; } }
    for (const k of Object.keys(last)) if (!(k in now)) { d[k] = null; n++; }
    snapLast.set(key, now);
    if (n) out.push([o.id, d]);
  }
  for (const k of [...snapLast.keys()]) if (k.startsWith(pre) && !seen.has(k)) snapLast.delete(k);
  return out;
}
function coopSendSnap(full) {
  const u = deltas(units, 'u', full), hs = deltas(houses, 'h', full);
  const fx = effects.filter(e => !snapFx.has(e)).slice(-60); for (const e of effects) snapFx.add(e);
  const bn = banners.filter(b => !snapBn.has(b)); for (const b of banners) snapBn.add(b);
  let tiles = '';
  for (let i = 0; i < owner.length; i++) tiles += String.fromCharCode(48 + owner[i] + 1 + 3 * tileKind[i]);
  const tp = []; for (let i = 0; i < tillP.length; i++) if (tillP[i] > 0 || buildP[i] > 0) tp.push(i, rnd(tillP[i]), rnd(buildP[i]));
  const m = { t: 's', k: ++snapSeq, full: !!full, tm: rnd(time), go: gameOver, ob: overBy, pa: paused, ord: units.map(o => o.id), u,
    b: barracks.map(san), hs, hord: houses.map(h => h.id), fx: fx.map(san), bn: bn.map(b => ({ ...b })), tp,
    p: PS.map(p => ({ g: p.gold, s: p.shop, sy: p.synN, e: rnd(p.energy), ai: p.ai })), bench: PS[1].bench.map(san),
    w: { waveT: rnd(waveT), waveN, cs: comebackSide, sup: supplyN, eg: egold, sp: spawnedN, rout: rnd(coopRoutT) } };
  if (tiles !== snapTiles || full) { m.tiles = tiles; snapTiles = tiles; }
  coopSend(m);
}
// main loop hook (main.js): the host sends a snapshot every COOP_SNAP_SECS of real time
function coopFrame(dt) {
  if (isHostOnline() && Net.peerHere) {
    snapT += dt; snapFullT += dt;
    if (snapT >= COOP_SNAP_SECS || (gameOver && snapT >= 0.03)) { const full = snapFullT >= COOP_FULL_SECS; if (full) snapFullT = 0; snapT = 0; coopSendSnap(full); }
  }
  if (isGuest()) coopGuestTick(dt);
  coopAllyHud();
}

// ---------------- the guest side ----------------
let guestById = new Map(), guestHouses = new Map(), guestLastSnap = 0, guestEnded = false;
function coopGuestStart(m) {
  guestLastSnap = wt(); guestLastK = 0; guestWait = false; peerTime = null;
  coop = true; coopMe = 1; coopAi1 = false; coopHostGone = false; guestEnded = false;
  runRegion = null; runRule = null; runTier = m.tier || 1; musou = false; v17 = true;
  stage = m.stage !== undefined ? m.stage : UNLOCK_ALL;
  reset(); coopRoutT = 0; curP = 1; paused = false; confirmRetreat = false;
  if (m.heights) heights = m.heights;
  fieldCache = new Map();
  units = []; houses = []; guestById = new Map(); guestHouses = new Map(); effects = [];
  renderDeckRow(); showMeta(null);
  banner(L('같이 하기! 아래쪽 솥이 내 솥입니다', 'Co-op! The bottom cauldron is yours'), COOP_TINT[1], 3, 22);
}
const refFix = o => { for (const k of Object.keys(o)) { const v = o[k]; if (v && typeof v === 'object' && v.ref !== undefined) o[k] = guestById.get(v.ref) || null; } };
function coopApplySnap(m) {
  if (!coop || coopMe !== 1) return;
  let needFull = false;
  if (guestLastK && m.k !== guestLastK + 1) { guestGaps++; if (!m.full) needFull = true; } // v0.32.1: a gap in the snapshot chain asks for a full one
  if (guestWait) { guestWait = false; coopSend({ t: 'full' }); }
  guestLastK = m.k; guestLastSnap = wt(); peerTime = m.tm; peerTimeAt = wt();
  if (coopHostGone) { coopHostGone = false; if (overBy === 'host') { gameOver = null; overBy = null; } } // the host is back
  time = m.tm; paused = m.pa;
  for (const [id, d] of m.u) {
    let o = guestById.get(id);
    if (!o) { if (typeof d.x !== 'number' || typeof d.side !== 'number') { needFull = true; continue; } o = d.isHero || d.isBarracks ? {} : makeSlime({}); guestById.set(id, o); } // v0.32.1: a unit we never saw whole: resync
    for (const k of Object.keys(d)) { if (d[k] === null) delete o[k]; else o[k] = d[k]; }
  }
  const alive = new Set(m.ord);
  for (const id of [...guestById.keys()]) if (!alive.has(id)) guestById.delete(id);
  units = m.ord.map(id => guestById.get(id)).filter(u => u && typeof u.x === 'number');
  for (const o of units) refFix(o);
  barracks = m.b;
  for (const [id, d] of m.hs) { let o = guestHouses.get(id); if (!o) { if (typeof d.x !== 'number') { needFull = true; continue; } guestHouses.set(id, o = {}); } for (const k of Object.keys(d)) { if (d[k] === null) delete o[k]; else o[k] = d[k]; } }
  const hk = new Set(m.hord); for (const id of [...guestHouses.keys()]) if (!hk.has(id)) guestHouses.delete(id);
  houses = m.hord.map(id => guestHouses.get(id)).filter(h => h && typeof h.x === 'number');
  if (needFull && wt() - guestFullAsk > 0.5) { guestFullAsk = wt(); coopSend({ t: 'full' }); }
  for (const b of barracks) refFix(b);
  if (m.tiles) for (let i = 0; i < m.tiles.length; i++) { const c = m.tiles.charCodeAt(i) - 48, k = c >= 3 ? 1 : 0; tileKind[i] = k; owner[i] = c - 3 * k - 1; }
  tillP.fill(0); buildP.fill(0); for (let i = 0; i < m.tp.length; i += 3) { tillP[m.tp[i]] = m.tp[i + 1]; buildP[m.tp[i]] = m.tp[i + 2]; }
  for (const e of m.fx) effects.push(e);
  for (const b of m.bn) banners.push(b);
  if (effects.length > 400) effects.splice(0, effects.length - 400); if (banners.length > 3) banners.splice(0, banners.length - 3);
  m.p.forEach((p, i) => { PS[i].gold = p.g; PS[i].shop = p.s; PS[i].synN = p.sy; PS[i].energy = p.e; PS[i].ai = p.ai; });
  PS[1].bench = m.bench.map(h => { const o = guestById.get(h.id) || h; Object.assign(o, h); return o; });
  waveT = m.w.waveT; waveN = m.w.waveN; comebackSide = m.w.cs; supplyN = m.w.sup; egold = m.w.eg; spawnedN = m.w.sp; coopRoutT = m.w.rout || 0;
  countTerritory();
  if (selected && !units.includes(selected)) selected = null;
  if (group) group = group.filter(h => units.includes(h));
  if (m.go && !gameOver) { gameOver = m.go; overBy = m.ob; }
}
// between snapshots: units keep stepping, effects and banners fade, and the battle end pays the guest their own rewards
function coopGuestTick(dt) {
  guestWait = !gameOver && wt() - guestLastSnap > COOP_WAIT_SECS; // v0.32.1: no snapshot for 2 s: say so and stand still
  if ((guestStatT -= dt) <= 0) { guestStatT = 1; coopSend({ t: 'g', tm: rnd(time), k: guestLastK }); } // tell the host how far this screen is
  if (coopHostGone && !gameOver && wt() - coopHostGone > COOP_HOST_GONE_SECS) { banner(L('호스트가 나갔습니다', 'The host left'), '#ff8866', 4, 26); notify(L('호스트가 나갔습니다. 전투가 끝났습니다', 'The host left. The battle is over')); gameOver = 'lose'; overBy = 'host'; paused = true; }
  if (!paused && !gameOver && !guestWait) { time += dt; for (const u of units) if (u.moving) u.moving.t = Math.min(u.moving.total, u.moving.t + dt); }
  for (const e of effects) e.t -= dt;
  effects = effects.filter(e => e.t > 0);
  juiceTick(dt);
  if (gameOver && !guestEnded && !metaScreen) { guestEnded = true; endRun(gameOver === 'win'); }
}

// ---------------- net hooks (src/net.js calls these; tools/netcheck.mjs installs recorders first, which then stay) ----------------
let coopGuestDeck = null;
function coopOnConnected_() {
  if (netRole === 'guest') Net.send({ t: 'hello', deck: save.deck.slice(), v: GAME_VERSION });
}
function coopOnMessage_(m) {
  if (!m || typeof m !== 'object') return;
  if (netRole === 'host') {
    if (m.t === 'hello') { coopGuestDeck = Array.isArray(m.deck) ? m.deck.filter(c => CHARS[c]) : null; if (coop && !gameOver) { PS[1].deck = coopGuestDeck; PS[1].ai = false; coopSnapReset(); coopSend({ t: 'start', tier: runTier, stage, heights, v: GAME_VERSION }); coopSendSnap(true); } }
    else if (m.t === 'c' && coop && !gameOver) coopCmd(1, m);
    else if (m.t === 'full') snapFullT = COOP_FULL_SECS; // the next snapshot is a full one
    else if (m.t === 'g') { peerTime = m.tm; peerTimeAt = wt(); }
  } else if (netRole === 'guest') {
    if (m.t === 'start') coopGuestStart(m);
    else if (m.t === 's') coopApplySnap(m);
    else if (m.t === 'n' && m.text) notify(m.text);
  }
}
function coopOnPeerLeft_() {
  if (netRole === 'host') {
    if (coop && !gameOver) { PS[1].ai = true; coopAi1 = true; banner(L('친구가 나갔습니다. AI 동료가 아래 솥을 맡습니다', 'Your friend left. An AI ally takes the bottom cauldron'), COOP_TINT[1], 3, 20); notify(L('친구가 나갔습니다: AI 동료가 이어받음', 'Friend left: the AI ally takes over')); }
  } else if (netRole === 'guest') {
    coopHostGone = wt(); // v0.32.1: wait COOP_HOST_GONE_SECS for it to come back before ending the battle
    if (coop && !gameOver) notify(L('호스트 연결이 끊겼습니다. 기다리는 중...', 'Lost the host. Waiting...'));
  }
}

if (typeof globalThis.coopOnConnected !== 'function') globalThis.coopOnConnected = coopOnConnected_;
if (typeof globalThis.coopOnMessage !== 'function') globalThis.coopOnMessage = coopOnMessage_;
if (typeof globalThis.coopOnPeerLeft !== 'function') globalThis.coopOnPeerLeft = coopOnPeerLeft_;

// ---------------- HUD: who is who ----------------
let allyEl = null, syncEl = null;
function coopAllyHud() {
  if (!allyEl) {
    const g = document.getElementById('gold'); if (!g || !g.parentElement) return;
    allyEl = document.createElement('div'); allyEl.className = 'stat'; allyEl.id = 'allyrow';
    g.parentElement.parentElement.insertBefore(allyEl, g.parentElement.nextSibling);
    syncEl = document.createElement('div'); syncEl.className = 'stat'; syncEl.id = 'syncrow'; syncEl.style.fontSize = '11px';
    allyEl.parentElement.insertBefore(syncEl, allyEl.nextSibling);
  }
  allyEl.style.display = coop ? '' : 'none';
  if (!coop) { syncEl.style.display = 'none'; return; }
  const o = 1 - curP, P_ = PS[o];
  const mmss = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  const online = typeof netRole !== 'undefined' && !!netRole, ago = wt() - peerTimeAt;
  const sync = !online ? '' : peerTime === null ? L('대기', 'waiting') : (isGuest() ? L('호스트 ', 'host ') : L('친구 화면 ', 'friend screen ')) + mmss(peerTime) +
    (ago > COOP_WAIT_SECS ? ' <span style="color:#ff8866">' + L('멈춤 ', 'stalled ') + Math.round(ago) + L('초', 's') + '</span>' : ' <span style="color:#9f9">\u25CF</span>');
  allyEl.innerHTML = '<span style="color:' + COOP_TINT[o] + '">' + (P_.ai ? L('AI 동료', 'AI ally') : L('친구', 'Friend')) + L(' 골드', ' gold') + '</span><b>' + Math.floor(P_.gold) + '</b>';
  syncEl.style.display = sync ? '' : 'none'; // v0.32.1: is the other side running? (its battle time, or how long it has been silent)
  if (sync) syncEl.innerHTML = '<span>' + L('동기화 (내 ', 'Sync (me ') + mmss(time) + ')</span><b style="font-weight:normal">' + sync + '</b>';
  allyEl.title = L('내 솥과 영웅은 ', 'My cauldron and heroes are marked ') + (curP ? L('주황', 'orange') : L('하늘색', 'sky blue')) + L('으로 표시됩니다. 골드, 상점, 대기석, 시너지는 각자 따로입니다.', '. Gold, shop, bench and synergies are each player\'s own.');
}

// v0.32.1 guest: a band over the battlefield while no snapshot arrives
function coopDrawOverlay() {
  if (!isGuest() || !(guestWait || (coopHostGone && !gameOver))) return;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(10,11,15,0.72)'; ctx.fillRect(0, canvas.height / 2 - 30, canvas.width, 60);
  ctx.fillStyle = '#ffd24a'; ctx.font = 'bold 20px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText((coopHostGone ? L('호스트 연결이 끊겼습니다', 'Lost the host') : L('호스트를 기다리는 중', 'Waiting for the host')) + ' (' + Math.round(wt() - guestLastSnap) + L('초)', ' s)'), canvas.width / 2, canvas.height / 2);
  ctx.restore();
}
