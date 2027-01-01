// The flow: choose -> crown -> reign -> ... -> (fallen) -> replay -> result. All timing hangs on one clock fed by real frames,
// so a hidden tab stops everything. The player only ever picks an heir.
//   ?seed=123 fixed land   ?lang=en   test only: ?speed=8 faster reigns, ?fast=1 no waiting
//
// Finished games: localStorage 'dynasty.games.v1' = JSON list, newest last, at most 50. Each entry is record(S, 0) from sim.js
//   { v, sim, seed, seat, picks: [lean per king], all: [picks of every country], kings: [{ lean, talent, traits, name, look }],
//     alive, gens, land, rank } plus date (ISO string).
// To seat that dynasty as an opponent later: bots.fromList(entry.picks) chooses by lean; entry.kings has the faces and names.
import { C, PROD, LOGI, ARMY, PLAIN, FOREST } from './config.js';
import { create, choose, step, snap, record, rank } from './sim.js';
import { neighbour } from './bots.js';
import { COLORS, makeView } from './render.js';
import { portrait, icon } from './portraits.js';
import { t } from './text.js';
import * as ui from './ui.js';
import * as snd from './sound.js';

const q = new URLSearchParams(location.search), SPEED = Math.max(0.1, Math.min(50, +q.get('speed') || 1)), FAST = q.get('fast') === '1';
const SAVE = 'dynasty.games.v1', TOTAL = C.GENS * C.REIGN_TICKS, EVERY = Math.ceil(TOTAL / 200);

const view = makeView(document.querySelector('#map'));
ui.init({ portrait, icon, COLORS });

let S, screen = '', now = 0, jobs = [], touched = false;
let left = 0, waiting = new Set(), picked = -1, crownDone = false, guard = 0;  // choosing
let acc = 0, ahead = null, kids = null, kidAge = -1, seen, tally, news, final;  // reign
let snaps = [], rp = null;                                                     // time-lapse
const later = (sec, fn) => jobs.push([now + sec, fn]);
const go = s => { screen = s; };
const newSeed = () => (Math.random() * 4294967296) >>> 0;

function start(seed) {
  S = create(seed); view.reset(); jobs = []; snaps = [snap(S)]; final = null;
  seen = new Set(); tally = { hungry: 0, ticks: 0, pop: 99, fled: false, by: null }; news = { at: -9, best: null, last: {} };
  let room = 0; for (const x of S.terr) if (x === PLAIN || x === FOREST) room++; ui.setRoom(room);
  ui.kings([]); ask();
}

// ---------------- choosing ----------------
function ask() {
  go('choose'); acc = 1; picked = -1; crownDone = false; left = C.CHOOSE_SEC; guard = now + (S.gen ? 0.3 : 0); waiting = new Set();
  snd.mood(S.omen === 'drought' || S.omen === 'plague' || S.omen === 'raid');
  for (const c of S.cn) if (c.id && c.alive) { waiting.add(c.id); later(FAST ? 0.05 : 1 + Math.random() * 4, () => decide(c.id)); }
  ui.choose(S, pick);
}
function decide(k) { if (!waiting.delete(k)) return; choose(S, k, neighbour(S, k)); ui.rivalReady(k); snd.play('bot'); onward(); }
function pick(i) {
  if (screen !== 'choose' || picked >= 0 || now < guard) return;
  const h = S.cn[0].heirs[i], n = S.cn[0].kings.length; picked = i; go('crown'); ui.screen('crown'); ui.taken(i); snd.play('pick');
  choose(S, 0, i);
  [...waiting].forEach((k, j) => later(FAST ? 0 : 0.2 + 0.25 * j + Math.random() * 0.15, () => decide(k)));
  if (FAST) { ui.kings([...S.cn[0].kings.slice(0, n), h]); crownDone = true; onward(); return; }
  ui.dropCrown(i);
  later(0.33, () => { ui.crowned(i, h); snd.play('crown'); });
  later(0.68, () => { const gone = ui.walk(i, h, n); later(0.48, () => { gone(); ui.kings([...S.cn[0].kings.slice(0, n), h]); crownDone = true; onward(); }); });
}
function onward() { if (crownDone && !waiting.size && S.phase === 'reign') rule(); }

// ---------------- reign ----------------
function rule() {
  go('reign'); acc = 0; kids = null; kidAge = -1; news.best = null; news.at = now - 9; ui.reign(S);
  // The sim is deterministic, so a copy run ahead tells which children this reign will raise: their faces can grow up on screen.
  ahead = structuredClone(S);
}
function lookAhead() {
  for (let n = 0; n < 8 && ahead.phase === 'reign'; n++) step(ahead);
  if (ahead.phase === 'reign') return;
  const h = ahead.cn[0]; ahead = null;
  kids = h.alive && S.gen + 1 < C.GENS ? h.heirs : [0, 1, 2].map(n => ({ id: -1 - n, lean: n, traits: [], name: 0, look: Math.imul(S.seed ^ (S.gen * 131 + n * 977 + 7), 0x5bd1e995) >>> 2, talent: 1, era: null }));
}
function reign(dt) {
  if (ahead) lookAhead();
  acc = Math.min(acc + dt * C.TPS * SPEED, 5 * Math.max(1, SPEED));
  while (acc >= 1 && S.phase === 'reign') {
    acc--; const wasDry = S.dry; tally.pop = S.cn[0].pop; step(S); view.step(S); tally.ticks++;
    if (S.tick % EVERY === 0) snaps.push(snap(S));
    listen(wasDry); milestones();
    if (!S.cn[0].alive) return fallen();
  }
  const p = S.phase === 'reign' ? S.t / C.REIGN_TICKS : 1;
  ui.year(p); tell();
  if (kids) { const a = Math.min(8, Math.floor(p * 9)) / 8; if (a !== kidAge) { kidAge = a; ui.kids(kids, a); } }
  if (S.tick % 5 === 0) { ui.shares(S.cn[0].sh); ui.land(ui.landOf(S)); }
  if (S.phase === 'choose') ask(); else if (S.phase === 'over') finish();
}

// ---- the one line about what just happened: the biggest thing of the last moments, at most one every 3 seconds
function say(w, key, ic, o = {}) { // w weight, again: seconds before the same line may come back
  const n = news; if (now - (n.last[key] ?? -99) < (o.again ?? 14) / SPEED) return;
  if (!n.best || w > n.best.w || now - n.best.at > 2) n.best = { w, key, ic, c: o.c, n: o.n, i: where, at: now };
}
function tell() {
  const n = news, b = n.best, age = (now - n.at) * SPEED;
  if (b && (age > 3 || (b.w >= 9 && age > 1))) { n.best = null; n.at = now; n.last[b.key] = now; if (b.i >= 0) view.ping(b.i); ui.news(b.ic, t('ev_' + b.key, { c: b.c === undefined ? '' : t('land' + b.c), n: b.n })); } else if (age > 6) ui.newsOld();
}
let where = -1; // tile of the event being told
// quiet reigns have their own good news: things grown by farmers and merchants, and the race for land
function milestones() {
  const c = S.cn[0], s = c.st; where = c.cap; if (S.t % 6) return;
  const r = rank(S, 0); if (S.t > 24 && r !== tally.rank) { if (r === 1) { say(6, 'widest', 'crown', { again: 25 }); snd.play('good'); } else if (tally.rank === 1) { const k = S.cn.find(d => d.id && rank(S, d.id) === 1); if (k) { where = k.cap; say(5, 'passed', 'land', { c: k.id, again: 25 }); } } tally.rank = r; }
  let gold = 0; for (let i = 0; i < S.own.length; i++) if (S.own[i] === 0 && S.kind[i] === 1 && S.lvl[i] === 3) gold++;
  for (const n of [20, 40, 60, 80]) if (gold >= n && once('gold' + n)) { say(4, 'gold', 'prod'); snd.play('good'); break; }
  for (const n of [5, 10, 15, 20, 25]) if (s.towns >= n && once('towns' + n)) { say(4, 'towns', 'lavish', { n }); snd.play('good'); break; }
  if (s.houses >= 6 && s.conn === s.houses && once('linked' + S.gen)) say(3, 'linked', 'roads');
  if (s.waste > 25) tally.grey = S.gen; else if (s.waste < 4 && tally.grey !== undefined) { tally.grey = undefined; say(4, 'revived', 'pioneer'); }
}
const once = k => !seen.has(k) && !!seen.add(k);
function listen(wasDry) {
  where = -1;
  if (S.dry && !wasDry) say(7, 'dry', 'drought');
  if (S.omen === 'bumper' && S.t === (C.REIGN_TICKS * 0.35 | 0)) { say(4, 'bumper', 'bumper'); }
  for (const e of S.ev) {
    const me = e.c === 0; where = e.i;
    if (e.k === 'fall') { if (me) { snd.play('fall'); tally.by = e.by; } else { say(8, 'fall_other', 'skull', { c: e.c, again: 2 }); snd.play('good'); } }
    else if (e.k === 'end') { if (!me) say(9, 'end_other', 'skull', { c: e.c, again: 2 }); }
    else if (e.k === 'take') { if (me && e.from > 0) say(3, 'won', 'army', { c: e.from }); else if (e.from === 0) say(5, 'lost', 'skull', { c: e.c }); }
    else if (!me) continue;
    else if (e.k === 'flee') { tally.fled = true; say(10, 'fall', 'skull', { again: 2 }); }
    else if (e.k === 'raid') { say(8, 'raid', 'raid'); snd.play('alarm'); }
    else if (e.k === 'plague') { say(8, 'plague', 'plague'); snd.play('alarm'); }
    else if (e.k === 'hunger') { tally.hungry++; say(6, 'hunger', 'frugal', { again: 20 }); }
    else if (e.k === 'starve') say(4, 'starve', 'army', { again: 45 });
    else if (e.k === 'rob') say(4, 'rob', 'logi', { again: 20 });
    else if (e.k === 'bandit') say(3, 'bandit', 'skull', { again: 25 });
    else if (e.k === 'caught') say(2, 'caught', 'hunter', { again: 25 });
    else if (e.k === 'build') { snd.play('build'); if (e.lvl === 3 && once('town')) { say(7, 'town', 'lavish'); snd.play('good'); } else if (e.lvl === 4 && once('market')) say(5, 'market', 'logi'); else if (e.lvl === 5 && once('fort')) say(4, 'fort', 'hard'); }
  }
}

// ---------------- the end ----------------
function fallen() { // the line is cut: a moment to see it; the map holds still
  go('fallen'); ui.screen('fallen'); ui.news('skull', t('ev_end')); ui.land(ui.landOf(S)); snd.play('sad'); later(FAST ? 0.1 : 2.4, finish);
}
function why() { // the first true thing worth saying
  const c = S.cn[0], n = [PROD, LOGI, ARMY].map(g => c.picks.filter(p => p === g).length), most = n.indexOf(Math.max(...n)), s = c.st;
  if (!c.alive) return tally.by > 0 ? t('why_by', { c: t('land' + tally.by) }) : tally.pop < 3 ? t('why_empty') : S.omens[c.deadGen] === 'raid' ? t('why_raid') : t('why_fell');
  if (tally.fled) return t('why_fled');
  if (n[ARMY] >= 4 && s.waste > s.land * 0.2) return t('why_grey');
  if (tally.hungry * 10 > tally.ticks * 0.15) return t('why_hungry');
  if (s.towns >= 12) return t('why_tiles');
  return Math.min(...n) >= 3 ? t('why_even') : t('why_' + most);
}
function finish() {
  final = { rank: rank(S, 0), alive: S.cn[0].alive, why: why() };
  try { const list = JSON.parse(localStorage.getItem(SAVE) || '[]'); list.push({ ...record(S, 0), date: new Date().toISOString() }); localStorage.setItem(SAVE, JSON.stringify(list.slice(-50))); } catch { /* storage blocked or full: the game goes on */ }
  snaps.push(snap(S)); view.reset(); snd.mood(false);
  // a short dynasty gets a short film, never a slow one
  rp = { t: 0, len: FAST ? 1.5 : Math.max(5, C.REPLAY_SEC * Math.min(1, snaps.length / 200)), at: -1, from: now }; go('replay'); ui.replay();
}
function film(dt) {
  rp.t += dt; const n = Math.min(snaps.length - 1, Math.floor(rp.t / rp.len * snaps.length));
  if (n !== rp.at) { rp.at = n; ui.land(ui.landOf(snaps[n])); ui.replayKings(snaps[n].cn); const k = Math.min(S.cn[0].kings.length, snaps[n].gen + 1); if (k !== rp.k) { rp.k = k; ui.kings(S.cn[0].kings.slice(0, k)); } }
  if (rp.t > rp.len + 0.6) done();
}
function done() { go('result'); acc = 1; guard = now + 0.4; ui.result(S, final); snd.play(final.alive ? 'end' : 'sad'); }
function again(same) { if (screen !== 'result' || now < guard) return; snd.play('pick'); start(same ? S.seed : newSeed()); }

// ---------------- one frame ----------------
let lastTs = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = lastTs ? Math.min(0.25, (ts - lastTs) / 1000) : 0; lastTs = ts; if (document.hidden) return;
  now += dt;
  if (jobs.length) { const due = jobs.filter(j => j[0] <= now); if (due.length) { jobs = jobs.filter(j => j[0] > now); for (const j of due) j[1](); } }
  if (screen === 'choose') { const run = touched || S.gen > 0; if (run) left -= dt; ui.clock(Math.max(0, left / C.CHOOSE_SEC), run); if (left <= 0) pick(0); }
  else if (screen === 'reign') reign(dt);
  else if (screen === 'replay') film(dt);
  view.draw(screen === 'replay' ? snaps[Math.max(0, rp.at)] : S, screen === 'reign' ? Math.min(1, acc) : 1, now);
}
document.addEventListener('visibilitychange', () => { lastTs = 0; });

// ---------------- input ----------------
const wake = () => { touched = true; snd.unlock(); };
addEventListener('pointerdown', wake, true); addEventListener('pointerup', wake, true); addEventListener('keydown', e => { wake(); if (e.repeat) return; if (screen === 'choose' && e.key >= '1' && e.key <= '3') pick(+e.key - 1); else if (screen === 'replay' && (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); done(); } }, true);
document.querySelector('#app').addEventListener('click', e => { if (screen === 'replay' && now > rp.from + 0.5 && !e.target.closest('#mute')) done(); });
document.querySelector('#mute').addEventListener('click', () => ui.mute(snd.toggleMute())); ui.mute(snd.isMuted());
document.querySelector('[data-go=new]').addEventListener('click', () => again(false)); document.querySelector('[data-go=same]').addEventListener('click', () => again(true));
for (const ev of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(ev, e => e.preventDefault());
document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });

window.__game = { get S() { return S; }, get screen() { return screen; }, get left() { return left; }, get kids() { return kids; }, get snaps() { return snaps.length; }, get final() { return final; }, pick };
start(q.has('seed') ? (+q.get('seed') || 0) >>> 0 : newSeed());
requestAnimationFrame(frame);
