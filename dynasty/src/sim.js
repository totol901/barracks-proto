// The whole country, no drawing. Deterministic: one integer RNG in the state, only + - * / on numbers.
// create(seed) -> S;  S.phase 'choose' -> choose(S, c, i) for every living country -> 'reign' -> step(S) x REIGN_TICKS -> 'choose' ... -> 'over'
import { C, PROD, LOGI, ARMY, WATER, PLAIN, FOREST, MOUNT, NONE, FIELD, HOUSE, FORT, PALACE, MARKET } from './config.js';

const N = C.N, NN = N * N;
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
export const idx = (x, y) => y * N + x;
const inb = (x, y) => x >= 0 && y >= 0 && x < N && y < N;
const X = i => i % N, Y = i => (i / N) | 0;
const dist = (a, b) => Math.abs(X(a) - X(b)) + Math.abs(Y(a) - Y(b));
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

// ---------------- RNG ----------------
function mul32(o) { let t = (o.rng = (o.rng + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const rnd = S => mul32(S);
const ri = (S, n) => (mul32(S) * n) | 0;
const sub = (...k) => { let h = 2166136261; for (const v of k) { h = Math.imul(h ^ (v | 0), 16777619); h ^= h >>> 13; } return { rng: h | 0 }; };

// ---------------- tuning ----------------
export const T = {
  LEAN: 0.49, BASE: 0.17, SHIFT: 0.03,       // group shares move towards the king's lean
  CAP: [0, 4, 10, 20], CAP_PALACE: 16,
  EAT: 0.010, YIELD: 0.041, MANS_FIELD: 0.66, GROW: 0.014,
  CART_SPEED: 0.34, CART_WEALTH: 2.7, CART_SUPPLY: 13, CART_FOOD: 3, LOOT: 0.5, LINK: 0.6, ENVY: 0.3, ARMY_EATS: 1.1,
  SQUAD_SPEED: 0.24, SQUAD_ROAD: 0.42, RATION: 11, RATION_MAX: 150,
  BANDIT: 0.014, LAND_HOUSE: 9.5, ROAD_HOUSE: 1.7, GUARD: 0.24, GARRISON: 32, TOWN_KEEP: 0.02, SIEGE: 0.04, TOWN_COST: 15, TOWN_LAND: 12,
  DROUGHT: 0.1, PLAGUE: 0.55, RAID: 6, RAID_G: 3,
};

// ---------------- map ----------------
function noise(seed, cell) { // value noise, smooth, 0..1
  const h = (x, y) => mul32(sub(seed, x, y, cell));
  return (x, y) => {
    const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy);
    let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
    const a = h(ix, iy), b = h(ix + 1, iy), c = h(ix, iy + 1), d = h(ix + 1, iy + 1);
    return (a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v;
  };
}
function makeMap(S) {
  const a = noise(S.seed + 11, 6), b = noise(S.seed + 29, 3), f = noise(S.seed + 53, 4);
  const jit = () => ri(S, 3) - 1;
  const caps = [[7, 24], [24, 24], [7, 7], [24, 7]].map(([x, y]) => idx(x + jit(), y + jit()));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = idx(x, y), edge = Math.min(x, y, N - 1 - x, N - 1 - y);
    const h = a(x, y) * 0.65 + b(x, y) * 0.35;
    let t = PLAIN;
    if (edge < 1 || (edge < 3 && h < 0.5 - edge * 0.06)) t = WATER;
    else if (h < 0.27) t = WATER;
    else if (h > 0.70) t = MOUNT;
    else if (f(x, y) > 0.6) t = FOREST;
    for (const c of caps) { const d = dist(i, c); if (d <= 4 && (t === WATER || t === MOUNT || d <= 2)) t = PLAIN; }
    S.terr[i] = t;
  }
  // every capital can walk to the middle
  const mid = idx(N / 2, N / 2);
  for (const c of caps) { let x = X(c), y = Y(c); while (x !== X(mid) || y !== Y(mid)) { if (Math.abs(x - X(mid)) > Math.abs(y - Y(mid))) x += Math.sign(X(mid) - x); else y += Math.sign(Y(mid) - y); const i = idx(x, y); if (S.terr[i] !== FOREST) S.terr[i] = PLAIN; } }
  return caps;
}

// ---------------- search ----------------
const qBuf = new Int32Array(NN), from = new Int32Array(NN);
const walk = (S, i) => S.terr[i] === PLAIN || S.terr[i] === FOREST;
// breadth first from `start`; returns the path [start..goal] to the first tile where goal(i), only over tiles where ok(i)
function bfs(S, start, goal, ok, max = NN) {
  from.fill(-1); let h = 0, t = 0; qBuf[t++] = start; from[start] = start;
  while (h < t && h < max) {
    const i = qBuf[h++];
    if (goal(i)) { const p = [i]; let k = i; while (k !== start) { k = from[k]; p.push(k); } return p.reverse(); }
    const x = X(i), y = Y(i), r = (x + y) & 3;
    for (let d = 0; d < 4; d++) { const e = (d + r) & 3, nx = x + DX[e], ny = y + DY[e]; if (!inb(nx, ny)) continue; const j = idx(nx, ny); if (from[j] < 0 && ok(j)) { from[j] = i; qBuf[t++] = j; } }
  }
  return null;
}
const near = (i, r, fn) => { const x = X(i), y = Y(i); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const nx = x + dx, ny = y + dy; if (inb(nx, ny) && Math.abs(dx) + Math.abs(dy) <= r + (r > 1 ? 1 : 0)) fn(idx(nx, ny)); } };
const edgeOf = (i, fn) => { const x = X(i), y = Y(i); for (let d = 0; d < 4; d++) { const nx = x + DX[d], ny = y + DY[d]; if (inb(nx, ny)) fn(idx(nx, ny)); } };
const isHome = k => k === HOUSE || k === PALACE;

// ---------------- kings ----------------
const has = (c, t) => c.king ? c.king.traits.filter(x => x === t).length : 0;
const LEAN_TRAIT = ['green', 'roads', 'brave'];
function makeHeirs(S, k) {
  const c = S.cn[k], g = S.gen, r = sub(S.seed, k, g, 777), R = n => (mul32(r) * n) | 0;
  const leans = [0, 1, 2]; for (let i = 2; i > 0; i--) { const j = R(i + 1); [leans[i], leans[j]] = [leans[j], leans[i]]; }
  const eras = eraOf(S, c);
  c.heirs = leans.map((lean, n) => {
    const talent = 1 + R(3), traits = [];
    if (C.INHERIT_TRAIT && c.king) traits.push(c.king.traits[R(c.king.traits.length)]);
    let t = C.ERA_SHAPES_HEIRS && c.king ? eras[Math.min(eras.length - 1, R(4) >> 1 ? 0 : 1 + R(2))] : LEAN_TRAIT[lean];
    if (traits.includes(t)) t = LEAN_TRAIT[lean];
    if (!traits.includes(t)) traits.push(t);
    return { id: k * 1000 + g * 10 + n, lean, talent, traits, era: c.king ? eras[0] : null, name: R(1 << 20), look: R(1 << 30) };
  });
}
// traits this reign would teach a child, strongest first
function eraOf(S, c) {
  const e = c.era, s = [
    ['frugal', e.hungry / 25], ['healer', e.sick / 8], ['hard', e.lost / 9], ['brave', e.won / 12],
    ['hunter', e.robbed / 4], ['lavish', c.st.towns / 5], ['pioneer', c.st.waste / 30], ['gentle', 0.45], ['green', c.st.fields / 90], ['roads', c.st.roads / 90],
  ];
  return s.sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
const newEra = () => ({ hungry: 0, sick: 0, lost: 0, won: 0, robbed: 0, starved: 0 });

// ---------------- create ----------------
export function create(seed) {
  seed = seed >>> 0;
  const S = {
    seed, rng: seed ^ 0x5bd1e995, phase: 'choose', gen: 0, t: 0, tick: 0, nextId: 1,
    terr: new Uint8Array(NN), own: new Int8Array(NN).fill(-1), kind: new Uint8Array(NN), lvl: new Uint8Array(NN),
    road: new Uint8Array(NN), live: new Uint8Array(NN).fill(1), conn: new Uint8Array(NN), sick: new Uint8Array(NN),
    units: [], ev: [], omens: [], omen: 'bumper', dry: false, cn: [],
  };
  const caps = makeMap(S);
  // what each reign brings: the first is kind, then every trouble comes at least twice
  const bag = ['drought', 'drought', 'plague', 'plague', 'raid', 'raid', ['drought', 'plague', 'raid'][ri(S, 3)], 'calm', 'bumper'];
  for (let i = bag.length - 1; i > 0; i--) { const j = ri(S, i + 1); [bag[i], bag[j]] = [bag[j], bag[i]]; }
  if (bag[0] === 'bumper') bag.push(bag.shift()); // never two good harvests in a row
  S.omens = ['bumper', ...bag].slice(0, C.GENS); while (S.omens.length < C.GENS) S.omens.push('calm');
  for (let k = 0; k < 4; k++) {
    const c = { id: k, alive: true, deadGen: -1, cap: caps[k], pop: 18, sh: [1 / 3, 1 / 3, 1 / 3], food: 30, wealth: 3, supply: 10, king: null, kings: [], picks: [], heirs: [], chosen: -1, era: newEra(), pts: { till: 0, build: 0, road: 0, fort: 0, settle: 0 }, rq: [], cool: 0, sickT: 0, st: {} };
    S.cn.push(c);
    near(caps[k], 2, i => { if (walk(S, i)) { S.own[i] = k; } });
    S.kind[caps[k]] = PALACE; S.lvl[caps[k]] = 1; S.road[caps[k]] = 1;
    for (let n = 0, tries = 0; n < 2 && tries < 60; tries++) { const d = [[2, 0], [-2, 0], [0, 2], [0, -2]][ri(S, 4)], i = idx(X(caps[k]) + d[0], Y(caps[k]) + d[1]); if (walk(S, i) && S.kind[i] === NONE) { S.terr[i] = PLAIN; S.kind[i] = HOUSE; S.lvl[i] = 1; n++; } }
  }
  count(S);
  for (let k = 0; k < 4; k++) makeHeirs(S, k);
  S.omen = S.omens[0];
  return S;
}

// one pass over the map: what every country has
function count(S) {
  const st = S.cn.map(() => ({ land: 0, fields: 0, houses: 0, towns: 0, roads: 0, waste: 0, forts: 0, markets: 0, conn: 0, homes: [], front: 0, cap: 0, troops: 0, bandits: 0, out: 0 }));
  for (let i = 0; i < NN; i++) {
    const o = S.own[i]; if (o < 0) continue; const s = st[o], k = S.kind[i]; s.land++;
    if (S.road[i]) s.roads++;
    if (!S.live[i]) s.waste++;
    if (k === FIELD) s.fields++;
    else if (k === FORT) s.forts++;
    else if (k === MARKET) s.markets++;
    else if (k === HOUSE || k === PALACE) { s.homes.push(i); s.houses++; if (S.conn[i]) s.conn++; if (k === PALACE) s.cap += T.CAP_PALACE; else { s.cap += T.CAP[S.lvl[i]]; if (S.lvl[i] === 3) s.towns++; } }
  }
  for (const u of S.units) { if (u.type === 'bandit' && st[u.c]) st[u.c].bandits++; if (u.type === 'squad') st[u.c].out += u.men; }
  for (const c of S.cn) { c.st = st[c.id]; c.st.troops = c.pop * c.sh[ARMY]; }
}

// ---------------- choosing ----------------
export function choose(S, k, i) { // cannot be undone
  const c = S.cn[k]; if (S.phase !== 'choose' || !c.alive || c.chosen >= 0) return false;
  c.chosen = clamp(i | 0, 0, 2);
  if (S.cn.every(c => !c.alive || c.chosen >= 0)) crown(S);
  return true;
}
function crown(S) {
  for (const c of S.cn) if (c.alive) {
    c.king = c.heirs[c.chosen]; c.kings.push({ ...c.king, gen: S.gen, omen: S.omen }); c.picks.push(c.king.lean);
    c.era = newEra(); c.chosen = -1; c.sickT = 0;
    if (c.king.lean !== ARMY) for (const u of S.units) if (u.type === 'squad' && u.c === c.id && u.mission === 'attack') sendHome(S, u);
  }
  S.phase = 'reign'; S.t = 0; S.ev = [];
}
const eff = (c, g) => 1 + (c.king.lean === g ? 0.05 + 0.17 * (c.king.talent - 1) : 0);

// ---------------- one tick ----------------
export function step(S) {
  S.ev = []; if (S.phase !== 'reign') return;
  S.t++; S.tick++;
  const p = S.t / C.REIGN_TICKS;
  S.dry = S.omen === 'drought' && p > 0.2 && p < 0.72;
  if (S.omen === 'plague' && S.t === (C.REIGN_TICKS * 0.28 | 0)) for (const c of S.cn) if (c.alive) plague(S, c);
  if (S.omen === 'raid' && S.t === (C.REIGN_TICKS * 0.22 | 0)) for (const c of S.cn) if (c.alive) raid(S, c);
  if (S.tick % 8 === 1) connect(S);
  count(S);
  for (const c of S.cn) if (c.alive) economy(S, c);
  moveUnits(S);
  tidy(S);
  for (const c of S.cn) if (c.alive && (c.pop < 2 || S.own[c.cap] !== c.id)) fall(S, c, -1);
  if (S.t >= C.REIGN_TICKS) endReign(S);
}
// a lone tile inside another country joins it, so borders stay readable
function tidy(S) {
  for (let n = 0; n < 24; n++) {
    const i = ri(S, NN), o = S.own[i]; if (!walk(S, i) || isHome(S.kind[i])) continue;
    let same = 0, k = -2, one = true; edgeOf(i, j => { if (!walk(S, j)) return; const q = S.own[j]; if (q === o) same++; else if (k === -2) k = q; else if (q !== k) one = false; });
    if (same === 0 && one && k >= 0) { S.own[i] = k; if (S.kind[i] === FORT) S.kind[i] = NONE; if (o < 0) S.live[i] = 1; }
  }
}
function endReign(S) {
  count(S); S.gen++;
  for (let i = 0; i < NN; i++) S.sick[i] = 0;
  S.dry = false;
  S.units = S.units.filter(u => u.type !== 'raider');
  if (S.gen >= C.GENS || S.cn.filter(c => c.alive).length === 0) { S.phase = 'over'; S.gen = Math.min(S.gen, C.GENS); return; }
  S.omen = S.omens[S.gen]; S.phase = 'choose';
  for (const c of S.cn) if (c.alive) makeHeirs(S, c.id);
}

// houses joined to the palace by road
function connect(S) {
  S.conn.fill(0);
  for (const c of S.cn) if (c.alive) { let h = 0, t = 0; qBuf[t++] = c.cap; S.conn[c.cap] = 1; while (h < t) edgeOf(qBuf[h++], j => { if (!S.conn[j] && S.road[j] && S.own[j] === c.id) { S.conn[j] = 1; qBuf[t++] = j; } }); }
}
const pick = (S, a) => a.length ? a[ri(S, a.length)] : -1;
// best of a few random own tiles: score(i) > 0 wanted
function bestOwn(S, k, tries, score) { let b = -1, bs = 0; for (let n = 0; n < tries; n++) { const i = ri(S, NN); if (S.own[i] !== k) continue; const s = score(i); if (s > bs) { bs = s; b = i; } } return b; }
function homeDist(S, c, i) { let d = 99; for (const h of c.st.homes) d = Math.min(d, dist(h, i)); return d; }

function economy(S, c) {
  const k = c.id, st = c.st, lean = c.king.lean, P = c.pts;
  for (let g = 0; g < 3; g++) c.sh[g] += ((g === lean ? T.BASE + T.LEAN : T.BASE) - c.sh[g]) * T.SHIFT;
  const work = c.pop * c.sh[PROD] * eff(c, PROD), move = c.pop * c.sh[LOGI] * eff(c, LOGI), fight = c.pop * c.sh[ARMY] * eff(c, ARMY);
  st.work = work; st.move = move; st.fight = fight;

  // food: fields that have hands, and a road to bring the grain in
  const worked = Math.min(st.fields, work / T.MANS_FIELD), linked = st.houses ? st.conn / st.houses : 1;
  const wx = S.dry ? Math.min(0.9, T.DROUGHT + 1.1 * Math.max(0, c.sh[PROD] * eff(c, PROD) - 0.2)) : S.omen === 'bumper' && S.t > C.REIGN_TICKS * 0.3 ? 1.35 : 1;
  const grain = worked * T.YIELD * wx * (1 - T.LINK + T.LINK * linked) * (1 + 0.16 * has(c, 'green'));
  const eat = c.pop * T.EAT * (1 - 0.18 * has(c, 'frugal')) * (1 + T.ARMY_EATS * c.sh[ARMY]);
  st.worked = worked; st.linked = linked; st.grain = grain; st.eat = eat;
  c.food = Math.min(c.food + grain - eat, 24 + st.fields * 0.9 + st.houses * 2);
  if (c.food < 0) { // buy grain with wealth, else people leave
    const buy = Math.min(-c.food, c.wealth * 1.5); c.wealth -= buy / 1.5; c.food += buy;
    if (c.food < 0) { c.pop += c.food * 1.1; c.food = 0; c.era.hungry++; if (S.t % 10 === 0) S.ev.push({ k: 'hunger', c: k, i: pick(S, st.homes) }); }
  } else if (c.pop < st.cap) c.pop += c.pop * T.GROW * (1 - c.pop / st.cap) * (1 + 0.3 * has(c, 'gentle')) * (c.food > 6 ? 1 : 0.3);
  else c.pop += (st.cap - c.pop) * 0.02;
  if (c.sickT > 0) { c.sickT--; const d = T.PLAGUE / 45 * (1 - c.heal); c.pop -= c.pop * d; c.era.sick++; if (c.sickT === 0) for (const i of st.homes) S.sick[i] = 0; }

  // ---- production: break land, settle empty land, build homes
  P.settle += work * Math.max(0, c.sh[PROD] - 0.1) * 0.05 * (1 + has(c, 'pioneer'));
  for (let n = 0; n < 3 && P.settle >= 1; n++) { const i = bestOwn(S, k, 40, i => S.live[i] ? 0 : 20 - Math.min(19, homeDist(S, c, i))); if (i < 0) { P.settle = 1; break; } P.settle--; S.live[i] = 1; }
  P.till += work * 0.02;
  if (P.till >= 1) {
    P.till = Math.min(P.till, 4);
    if (st.fields < work / T.MANS_FIELD * 1.15) {
      const i = bestOwn(S, k, 50, i => { if (S.kind[i] !== NONE || S.road[i] || !S.live[i] || !walk(S, i)) return 0; const d = homeDist(S, c, i); if (d > 3) return 0; let nb = 0; edgeOf(i, j => { if (S.kind[j] === FIELD) nb++; }); return 6 - d + nb * 1.5 - (S.terr[i] === FOREST ? 3.5 : 0); });
      if (i >= 0) { P.till -= S.terr[i] === FOREST ? 2 : 1; S.terr[i] = PLAIN; S.kind[i] = FIELD; S.lvl[i] = 1; }
    }
  }
  // how ripe the fields look follows how many people tend them: gold is a farming reign, brown furrows are not
  const ripe = c.sh[PROD] > 0.42 ? 3 : c.sh[PROD] > 0.2 ? 2 : 1;
  for (let n = 0; n < 2; n++) { const i = bestOwn(S, k, 10, i => S.kind[i] === FIELD ? 1 : 0); if (i < 0) break; if (worked < st.fields * 0.7 && S.lvl[i] === 1 && n === 0 && rnd(S) < 0.5) S.kind[i] = NONE; else if (S.lvl[i] < ripe && !S.dry) S.lvl[i]++; else if (S.lvl[i] > ripe || (S.dry && S.lvl[i] > 1 && rnd(S) < 0.3)) S.lvl[i]--; }
  P.build += work * 0.008 + c.pop * 0.0016;
  if (P.build >= 1) {
    P.build = Math.min(P.build, 3);
    if (c.pop > st.cap * 0.72 && c.food > 4) {
      const room = st.houses < 3 + st.land / T.LAND_HOUSE;
      // grow a hut into a village where there are fields, else a new hut
      const up = rnd(S) < 0.5 ? st.homes.filter(i => S.kind[i] === HOUSE && S.lvl[i] === 1 && fieldsNear(S, i) >= 3) : [];
      const i = up.length ? pick(S, up) : !room ? -1 : bestOwn(S, k, 60, i => { if (S.kind[i] === PALACE || S.kind[i] === HOUSE || S.kind[i] === FORT || S.kind[i] === MARKET || !S.live[i] || S.terr[i] !== PLAIN) return 0; const d = homeDist(S, c, i); if (d < 2 || d > 5 || (d === 2 && (i & 1))) return 0; return 5 - Math.abs(d - 3) + (S.road[i] ? 1 : 0) - (S.kind[i] === FIELD ? 1 : 0); });
      if (i >= 0) { if (S.kind[i] === HOUSE) { S.lvl[i] = 2; P.build -= 1.5; } else { S.kind[i] = HOUSE; S.lvl[i] = 1; P.build--; } S.ev.push({ k: 'build', c: k, i, lvl: S.lvl[i] }); }
    }
  }
  if (c.pop < st.cap * 0.45 && rnd(S) < 0.06) { const i = pick(S, st.homes.filter(i => S.kind[i] === HOUSE)); if (i >= 0) ruin(S, i); }

  // ---- logistics: roads, markets, carts, tiled towns
  P.road += move * 0.03 * (1 + 0.5 * has(c, 'roads'));
  if (c.rq.length === 0 && S.t % 5 === 0) planRoad(S, c);
  while (c.rq.length && P.road >= 1) { const i = c.rq.shift(); if (S.own[i] !== k) { c.rq = []; break; } if (S.road[i]) continue; P.road--; S.road[i] = 1; if (S.kind[i] === FIELD) S.kind[i] = NONE; if (S.terr[i] === FOREST) S.terr[i] = PLAIN; }
  P.road = Math.min(P.road, 6);
  const roadMax = 10 + st.houses * T.ROAD_HOUSE + (lean === LOGI ? st.land * 0.16 : 0);
  if (st.roads > roadMax && rnd(S) < 0.15) { const i = bestOwn(S, k, 12, i => S.road[i] && !isHome(S.kind[i]) ? 1 : 0); if (i >= 0) S.road[i] = 0; } // grass grows over unused roads
  const carts = S.units.reduce((n, u) => n + (u.type === 'cart' && u.c === k ? 1 : 0), 0);
  if (carts < Math.min(12, 1 + move / 4) && rnd(S) < 0.05 + move * 0.006) {
    const cand = st.homes.filter(i => S.conn[i] && i !== c.cap); const a = pick(S, cand);
    if (a >= 0) { const p = bfs(S, a, j => j === c.cap, j => S.road[j] && S.own[j] === k); if (p) { const back = rnd(S) < 0.5; S.units.push(unit(S, 'cart', k, back ? p.reverse() : p)); } }
  }
  if (c.wealth > T.TOWN_COST + 2 && st.towns < 1 + st.land / T.TOWN_LAND * (0.5 + 2 * c.sh[LOGI]) && rnd(S) < 0.12) { const i = pick(S, st.homes.filter(i => S.kind[i] === HOUSE && S.lvl[i] === 2 && S.conn[i])); if (i >= 0) { S.lvl[i] = 3; c.wealth -= T.TOWN_COST * (has(c, 'lavish') ? 0.6 : 1); S.ev.push({ k: 'build', c: k, i, lvl: 3 }); } }
  if (c.wealth > 7 && st.markets < move / 7 && rnd(S) < 0.06) { const i = bestOwn(S, k, 60, i => { if ((S.kind[i] !== NONE && S.kind[i] !== FIELD) || S.road[i] || S.terr[i] !== PLAIN) return 0; let r = 0; edgeOf(i, j => { if (S.conn[j]) r++; if (S.kind[j] === MARKET) r -= 3; }); return r; }); if (i >= 0) { S.kind[i] = MARKET; S.lvl[i] = 1; S.live[i] = 1; c.wealth -= 6; S.ev.push({ k: 'build', c: k, i, lvl: 4 }); } }
  c.wealth -= st.towns * T.TOWN_KEEP; // tiled roofs need trade
  if (c.wealth < 0) { c.wealth = 0; if (rnd(S) < 0.05) { const i = pick(S, st.homes.filter(i => S.kind[i] === HOUSE && S.lvl[i] === 3)); if (i >= 0) S.lvl[i] = 2; } }
  if (st.markets > 1 + move / 5 && rnd(S) < 0.02) { const i = bestOwn(S, k, 60, i => S.kind[i] === MARKET ? 1 : 0); if (i >= 0) S.kind[i] = NONE; }
  c.wealth = Math.min(c.wealth, 60); c.supply = Math.min(c.supply, 60 + move * 4);

  // ---- land fills by itself around homes
  for (const h of st.homes) if (rnd(S) < 0.016 * (S.kind[h] === PALACE ? 2 : S.lvl[h])) {
    const R = S.kind[h] === PALACE ? 4 : S.lvl[h] + 1, x = X(h) + ri(S, 2 * R + 1) - R, y = Y(h) + ri(S, 2 * R + 1) - R;
    if (!inb(x, y)) continue; const i = idx(x, y); if (S.own[i] >= 0 || !walk(S, i)) continue;
    let t = false; edgeOf(i, j => { if (S.own[j] === k) t = true; }); if (t) { S.own[i] = k; S.live[i] = 1; }
  }

  // empty land far from any home slips away
  if (st.waste > 6) for (let n = 0; n < 3; n++) { const i = ri(S, NN); if (S.own[i] === k && !S.live[i] && S.kind[i] === NONE && homeDist(S, c, i) > 5 && rnd(S) < 0.35) S.own[i] = -1; }

  // ---- army: forts, squads; bandits where nobody watches
  P.fort += fight * 0.0035;
  if (P.fort >= 1 && lean === ARMY) { const i = bestOwn(S, k, 60, i => { if (S.kind[i] !== NONE && S.kind[i] !== FIELD || !walk(S, i)) return 0; let fr = 0, close = 0; near(i, 2, j => { if (S.own[j] !== k && walk(S, j)) fr++; }); near(i, 5, j => { if (S.kind[j] === FORT && (S.own[j] === k || dist(i, j) < 3)) close = 1; }); return fr && !close ? fr : 0; }); if (i >= 0) { P.fort--; S.kind[i] = FORT; S.lvl[i] = 1; S.terr[i] = PLAIN; S.road[i] = 0; S.ev.push({ k: 'build', c: k, i, lvl: 5 }); } }
  P.fort = Math.min(P.fort, 1.5);
  if (st.forts > 1 + fight / 5 && rnd(S) < 0.02) { const i = bestOwn(S, k, 40, i => S.kind[i] === FORT ? 1 : 0); if (i >= 0) S.kind[i] = NONE; }
  const guard = clamp(fight / (4 + st.land * T.GUARD) * (1 + 0.5 * has(c, 'hunter')), 0, 1); st.guard = guard;
  if (S.tick > 60 && st.bandits < 5 && rnd(S) < T.BANDIT * (1 - guard) * (1 + st.roads / 30 + st.waste / 30)) {
    const i = bestOwn(S, k, 40, i => walk(S, i) && !isHome(S.kind[i]) && dist(i, c.cap) > 3 ? (S.road[i] ? 3 : 1) + (S.live[i] ? 0 : 1) : 0);
    if (i >= 0) { const u = unit(S, 'bandit', k, [i]); u.men = 2 + ri(S, 2); S.units.push(u); S.ev.push({ k: 'bandit', c: k, i }); }
  }
  launch(S, c);
}
const fieldsNear = (S, i) => { let n = 0; near(i, 2, j => { if (S.kind[j] === FIELD) n++; }); return n; };
function ruin(S, i) { if (S.kind[i] === PALACE) return; if (S.kind[i] === HOUSE && S.lvl[i] > 1) S.lvl[i]--; else { S.kind[i] = NONE; S.lvl[i] = 0; S.sick[i] = 0; } S.ev.push({ k: 'fire', c: S.own[i], i }); }

// next road: the nearest home without one; a merchant king also links homes to each other and to the forts
function planRoad(S, c) {
  const k = c.id, own = j => S.own[j] === k && walk(S, j) && S.kind[j] !== FORT && S.kind[j] !== MARKET;
  const lone = c.st.homes.filter(i => !S.conn[i]);
  if (lone.length) { const p = bfs(S, c.cap, j => isHome(S.kind[j]) && !S.conn[j], own); if (p) { const q = bfs(S, p[p.length - 1], j => S.conn[j], own); if (q) c.rq = q; } return; }
  if (c.king.lean === LOGI && c.st.roads < 9 + c.st.houses * T.ROAD_HOUSE + c.st.land * 0.16) {
    const a = pick(S, c.st.homes); if (a < 0) return; let b = -1, bd = 99; for (const h of c.st.homes) if (h !== a) { const d = dist(a, h) + ri(S, 4); if (d < bd) { bd = d; b = h; } }
    if (b >= 0) c.rq = bfs(S, a, j => j === b, own) || [];
  }
}

// ---------------- trouble ----------------
function plague(S, c) { // merchants bring medicine
  c.heal = clamp(c.sh[LOGI] * 1.2 * eff(c, LOGI) + c.wealth / 200 + 0.4 * has(c, 'healer'), 0, 0.9); c.sickT = 45;
  for (const i of c.st.homes) if (rnd(S) > c.heal) S.sick[i] = 1;
  S.ev.push({ k: 'plague', c: c.id, i: c.cap });
}
function raid(S, c) { // boats land on the nearest shore
  const p = bfs(S, c.cap, j => { let w = false; edgeOf(j, n => { if (S.terr[n] === WATER && (X(n) === 0 || Y(n) === 0 || X(n) === N - 1 || Y(n) === N - 1 || true)) w = true; }); return w && dist(j, c.cap) > 4; }, j => walk(S, j));
  const at = p ? p[p.length - 1] : c.cap, n = S.gen > 5 ? 3 : 2;
  for (let q = 0; q < n; q++) { const u = unit(S, 'raider', -1, [at]); u.men = T.RAID + S.gen * T.RAID_G; u.tc = c.id; u.burn = 0; u.wait = q * 9; S.units.push(u); }
  S.ev.push({ k: 'raid', c: c.id, i: at });
}
function fall(S, c, by) { // the palace is lost: flee to another town, or the line ends
  S.ev.push({ k: 'fall', c: c.id, i: c.cap, by });
  if (S.kind[c.cap] === PALACE) { S.kind[c.cap] = by >= 0 ? HOUSE : NONE; S.lvl[c.cap] = by >= 0 ? 1 : 0; }
  let best = -1, bs = 0; for (let i = 0; i < NN; i++) if (S.own[i] === c.id && S.kind[i] === HOUSE) { const s = S.lvl[i] * 10 + dist(i, c.cap) * 0.3; if (s > bs) { bs = s; best = i; } }
  c.rq = [];
  if (best >= 0 && c.pop > 12 && !(S.gen - c.fled < 3)) { c.fled = S.gen; c.cap = best; S.kind[best] = PALACE; S.lvl[best] = 1; S.road[best] = 1; c.pop *= 0.65; c.food *= 0.4; c.wealth *= 0.3; connect(S); S.ev.push({ k: 'flee', c: c.id, i: best }); return; }
  c.alive = false; c.deadGen = S.gen; c.pop = 0;
  for (let i = 0; i < NN; i++) if (S.own[i] === c.id) { if (by >= 0 && dist(i, c.cap) <= 5) { S.own[i] = by; S.live[i] = S.kind[i] === HOUSE ? 1 : 0; } else { S.own[i] = -1; S.live[i] = 0; } if (S.kind[i] !== HOUSE) S.kind[i] = NONE; else if (rnd(S) < 0.5) { S.kind[i] = NONE; } S.sick[i] = 0; }
  S.units = S.units.filter(u => u.c !== c.id && u.tc !== c.id);
  S.ev.push({ k: 'end', c: c.id, i: c.cap, by });
}

// ---------------- units ----------------
const unit = (S, type, c, path) => ({ id: S.nextId++, type, c, path, n: 0, f: 0, x: X(path[0]), y: Y(path[0]), px: X(path[0]), py: Y(path[0]), st: 'go', men: 0, food: 0 });
const at = u => idx(Math.round(u.x), Math.round(u.y));
function advance(S, u, sp) { // true when the end of the path is reached
  if (u.n >= u.path.length - 1) return true;
  u.f += sp; if (u.f >= 1) { u.f -= 1; u.n++; }
  const a = u.path[u.n], b = u.path[Math.min(u.n + 1, u.path.length - 1)];
  u.x = X(a) + (X(b) - X(a)) * u.f; u.y = Y(a) + (Y(b) - Y(a)) * u.f;
  return u.n >= u.path.length - 1;
}
const go = (S, u, goal, ok = j => walk(S, j)) => { const p = bfs(S, at(u), goal, ok); if (!p) return false; u.path = p; u.n = 0; u.f = 0; return true; };
function sendHome(S, u) { u.st = u.food <= 0 ? 'hungry' : 'back'; const k = u.c; if (!go(S, u, j => S.own[j] === k && (isHome(S.kind[j]) || S.kind[j] === FORT))) u.men = 0; }

function launch(S, c) {
  const k = c.id, st = c.st, lean = c.king.lean; if (c.cool > 0) { c.cool--; return; }
  const free = st.troops - st.out, size = Math.max(3 + S.gen * 0.4, st.troops / (lean === ARMY ? 6 : 4));
  if (free < size) return;
  const squads = S.units.filter(u => u.type === 'squad' && u.c === k); if (squads.length >= (lean === ARMY ? 6 : 3)) return;
  const busy = new Set(squads.map(u => u.foe));
  let mission = null, foe = 0, goal = null;
  for (const u of S.units) { if (busy.has(u.id)) continue; const i = at(u); if (((u.type === 'raider' && u.tc === k) || (u.type === 'squad' && u.c !== k)) && S.own[i] === k) { mission = 'defend'; foe = u.id; goal = j => j === i; break; } if (u.type === 'bandit' && u.c === k && !mission) { mission = 'patrol'; foe = u.id; goal = j => j === i; } }
  if (!mission) {
    const neutral = j => S.own[j] < 0;
    if (lean === ARMY) { const enemy = weakest(S, c); mission = rnd(S) < 0.5 && enemy >= 0 ? 'attack' : 'claim'; goal = mission === 'attack' ? j => S.own[j] === enemy : neutral; }
    else if (rnd(S) < 0.25) { mission = 'claim'; goal = neutral; } else { c.cool = 8; return; }
  }
  // start from the fort or home closest to the goal
  let p = bfs(S, c.cap, goal, j => walk(S, j)); if (!p && mission === 'claim' && lean === ARMY) { const e = weakest(S, c); if (e >= 0) { mission = 'attack'; p = bfs(S, c.cap, j => S.own[j] === e, j => walk(S, j)); } }
  if (!p) { c.cool = 12; return; }
  for (let n = p.length - 1; n >= 0; n--) { const i = p[n]; let b = -1; near(i, 1, j => { if (S.own[j] === k && (S.kind[j] === FORT || isHome(S.kind[j]))) b = j; }); if (b >= 0) { p = b === i ? p.slice(n) : [b, ...p.slice(n)]; break; } }
  const u = unit(S, 'squad', k, p); u.mission = mission; u.foe = foe;
  u.men = Math.min(free, size + 1); u.food = T.RATION; const take = Math.min(c.supply, T.RATION_MAX - T.RATION); c.supply -= take; u.food += take; u.food0 = u.food;
  S.units.push(u); c.cool = mission === 'defend' ? 4 : lean === ARMY ? 10 : 22;
}
// neighbour this army would rather fight
function weakest(S, c) { let b = -1, bs = 1e9; for (const d of S.cn) if (d.alive && d.id !== c.id) { const s = d.st.troops * 1.2 + dist(d.cap, c.cap) * 0.7 - d.st.land * T.ENVY; if (s < bs) { bs = s; b = d.id; } } return b; }
const force = (S, u) => u.type === 'squad' ? u.men * eff(S.cn[u.c], ARMY) * (1 + 0.25 * has(S.cn[u.c], u.mission === 'attack' ? 'brave' : 'hard')) * (u.st === 'hungry' ? 0.5 : 1) : u.men;
function defence(S, i) {
  const d = S.cn[S.own[i]]; if (!d) return 1; let v = 2.5 + (S.kind[i] === PALACE ? 15 : S.kind[i] === HOUSE ? S.lvl[i] * 1.5 : S.kind[i] === FORT ? 7 : 0), fort = 0;
  near(i, 3, j => { if (S.kind[j] === FORT && S.own[j] === d.id) fort = 1; });
  return (v + fort * 4 + Math.max(0, d.st.troops - d.st.out) * (S.kind[i] === PALACE ? 0.45 : T.GARRISON / (40 + d.st.land))) * (1 + 0.3 * has(d, 'hard'));
}
function take(S, u, i) { // capture a tile and the open land next to it; it stays empty until someone settles it
  const k = u.c, old = S.own[i], c = S.cn[k];
  const grab = j => { const o = S.own[j]; if (o === k || !walk(S, j)) return; if (S.kind[j] === FIELD || S.kind[j] === HOUSE) c.food += T.LOOT; if (o >= 0) { S.cn[o].era.lost++; c.era.won++; } S.own[j] = k; if (S.kind[j] === HOUSE) { if (S.lvl[j] > 1) S.lvl[j]--; else S.kind[j] = NONE; } else if (S.kind[j] !== NONE) S.kind[j] = NONE; S.live[j] = S.kind[j] === HOUSE ? 1 : 0; S.road[j] = S.road[j] && rnd(S) < 0.5 ? 1 : 0; };
  if (S.kind[i] === PALACE && old >= 0) { S.own[i] = k; fall(S, S.cn[old], k); }
  grab(i); edgeOf(i, j => { if (S.own[j] === old && !isHome(S.kind[j]) && S.kind[j] !== FORT) grab(j); });
  S.ev.push({ k: 'take', c: k, i, from: old });
}

function moveUnits(S) {
  const U = S.units, soldiers = U.filter(u => u.type === 'squad' || u.type === 'raider');
  for (const u of U) { u.px = u.x; u.py = u.y; u.hit = false; }
  // who fights whom: two bands within reach stop and fight
  for (let a = 0; a < soldiers.length; a++) for (let b = a + 1; b < soldiers.length; b++) {
    const p = soldiers[a], q = soldiers[b]; if (p.c === q.c || p.men <= 0 || q.men <= 0 || p.wait > 0 || q.wait > 0) continue; if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 1.3) continue;
    if (p.type === 'squad' && p.food < 8 && p.mission === 'defend') p.food = 8; if (q.type === 'squad' && q.food < 8 && q.mission === 'defend') q.food = 8; // fed at home
    const fp = force(S, p), fq = force(S, q); p.men -= fq * 0.05; q.men -= fp * 0.05; p.hit = q.hit = true;
  }
  for (const u of U) {
    if (u.men <= 0 && u.type !== 'cart') { u.dead = true; continue; }
    if (u.type === 'cart') {
      if (u.robbed) { if (--u.robbed <= 0) u.dead = true; continue; }
      const i = u.path[u.n]; if (S.own[i] !== u.c || !S.road[i]) { u.dead = true; continue; }
      if (advance(S, u, T.CART_SPEED)) { const c = S.cn[u.c]; c.wealth += T.CART_WEALTH * (1 + 0.06 * Math.min(8, c.st.markets)); c.supply += T.CART_SUPPLY; c.food += T.CART_FOOD; u.dead = true; }
    } else if (u.type === 'bandit') {
      const c = S.cn[u.c]; if (S.own[at(u)] !== u.c) { u.dead = true; continue; }
      u.wait = (u.wait || 0) - 1;
      if (u.wait <= 0) for (const v of U) if (v.type === 'cart' && v.c === u.c && !v.robbed && Math.abs(v.x - u.x) + Math.abs(v.y - u.y) < 1.6) { v.robbed = 8; u.wait = 14; c.era.robbed++; c.wealth = Math.max(0, c.wealth - 3); S.ev.push({ k: 'rob', c: u.c, i: at(v) }); break; }
      if (u.n >= u.path.length - 1) { if (rnd(S) < 0.03) { const big = c.st.bandits >= 3 && rnd(S) < 0.4; if (!go(S, u, big ? j => S.kind[j] === HOUSE && S.own[j] === u.c : j => S.road[j] && S.own[j] === u.c && rnd(S) < 0.15 && !isHome(S.kind[j]), j => walk(S, j) && S.own[j] === u.c)) u.path = [at(u)], u.n = 0; u.raid = big; } else if (u.raid && S.kind[at(u)] === HOUSE) { ruin(S, at(u)); u.raid = false; } }
      else advance(S, u, 0.12);
    } else if (u.type === 'raider') {
      if (u.wait > 0) { u.wait--; continue; } const c = S.cn[u.tc]; if (!c.alive) { u.dead = true; continue; }
      if (u.hit) { u.st = 'fight'; continue; } u.st = 'go';
      if (!advance(S, u, 0.2)) { const i = at(u); if (S.kind[i] === FIELD && S.own[i] === u.tc && rnd(S) < 0.2) { S.kind[i] = NONE; S.live[i] = 0; S.ev.push({ k: 'fire', c: u.tc, i }); } continue; }
      const i = at(u);
      if (S.own[i] === u.tc && isHome(S.kind[i])) {
        u.st = 'fight'; u.sg = (u.sg || 0) + T.SIEGE * u.men / defence(S, i); u.men -= defence(S, i) * 0.006;
        if (u.sg >= 1) { u.sg = 0; u.burn++; if (S.kind[i] === PALACE) { fall(S, c, -1); continue; } const was = S.lvl[i]; ruin(S, i); if (was <= 1) S.live[i] = 0; c.pop *= 0.97; c.era.lost += 2; }
        continue;
      }
      if (u.burn >= 5 || !go(S, u, j => S.own[j] === u.tc && isHome(S.kind[j]))) u.dead = true;
    } else squad(S, u);
  }
  S.units = S.units.filter(u => !u.dead);
}
function squad(S, u) {
  const c = S.cn[u.c]; if (!c || !c.alive) { u.dead = true; return; }
  const i = at(u), onRoad = S.road[i] && S.own[i] === u.c;
  u.food -= onRoad ? 0.25 : 1;
  if (u.st === 'hungry') u.men -= 0.03 * u.men * 0.4;
  if (u.hit) { u.st = u.st === 'hungry' || u.st === 'back' ? u.st : 'fight'; if (u.food <= 0 && u.st === 'fight') { c.era.starved++; sendHome(S, u); } return; }
  if (u.food <= 0 && u.st !== 'hungry' && u.st !== 'back') { c.era.starved++; S.ev.push({ k: 'starve', c: u.c, i }); sendHome(S, u); return; }
  const sp = (onRoad ? T.SQUAD_ROAD : T.SQUAD_SPEED) * (u.st === 'hungry' ? 0.75 : 1);
  if (u.st === 'hungry' || u.st === 'back') { if (advance(S, u, sp)) { if (u.st === 'hungry') c.pop -= u.men * 0.25; u.dead = true; } return; }
  u.st = 'go';
  if (u.foe) { // chase
    const v = S.units.find(v => v.id === u.foe && !v.dead); if (!v) { sendHome(S, u); return; }
    if (Math.abs(v.x - u.x) + Math.abs(v.y - u.y) < 1.5) { if (v.type === 'bandit') { u.st = 'fight'; v.men -= 0.25 * (1 + has(c, 'hunter')); if (v.men <= 0) S.ev.push({ k: 'caught', c: u.c, i: at(v) }); } return; }
    if (advance(S, u, sp) || S.t % 6 === 0) { const t = at(v); if (!go(S, u, j => j === t)) sendHome(S, u); } return;
  }
  if (!advance(S, u, sp)) { const o = S.own[at(u)]; if (!(u.mission === 'attack' && o >= 0 && o !== u.c)) return; }
  const j = at(u), o = S.own[j];
  if (o === u.c) { const t = u.mission === 'attack' ? weakest(S, c) : -1, x = X(j), y = Y(j); if (!go(S, u, q => S.own[q] === t && walk(S, q)) || u.path.length > 9) sendHome(S, u); return; }
  if (o < 0) { take(S, u, j); return; }
  u.st = 'fight'; const d = defence(S, j), f = force(S, u); u.sg = (u.sg || 0) + T.SIEGE * f / d * (S.kind[j] === PALACE ? 0.5 : 1.6); u.men -= d * 0.008;
  if (f < d * 0.45) { sendHome(S, u); return; }
  if (u.sg >= 1) { u.sg = 0; take(S, u, j); }
}

// ---------------- results ----------------
export function rank(S, k) { return 1 + S.cn.filter(d => d.id !== k && d.st.land > S.cn[k].st.land).length; }
// light copy for the time-lapse: the same fields the map drawing reads
export function snap(S) { return { seed: S.seed, gen: S.gen, t: S.t, tick: S.tick, omen: S.omen, dry: S.dry, terr: S.terr.slice(), own: S.own.slice(), kind: S.kind.slice(), lvl: S.lvl.slice(), road: S.road.slice(), live: S.live.slice(), sick: S.sick.slice(), conn: S.conn, units: [], ev: [], cn: S.cn.map(c => ({ id: c.id, alive: c.alive, cap: c.cap, land: c.st.land, king: c.king })) }; }
// saved game: enough to play it again, or to seat these kings as an opponent on another map
export function record(S, k = 0) { const c = S.cn[k]; return { v: 1, sim: C.SIM, seed: S.seed, seat: k, picks: c.picks.slice(), all: S.cn.map(c => c.picks.slice()), kings: c.kings.map(g => ({ lean: g.lean, talent: g.talent, traits: g.traits, name: g.name, look: g.look })), alive: c.alive, gens: c.kings.length, land: c.alive ? c.st.land : 0, rank: rank(S, k) }; }
