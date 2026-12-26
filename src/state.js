'use strict';
// Game state and reset().
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- state ----------------
let heights, barracks, units, effects, time, paused, selected, gameOver, nextId, fieldCache;
let goldT, enemyHeroT, aiming, heroBarracks;
// v0.32 co-op: two players share the PLAYER side, each with a cauldron, purse, shop, bench, card hand and synergies (PS[pid]).
// gold, shop, synN, hand, energy, autoT2 and heroBench[PLAYER] read and write the current player's (curP) copy; withP(pid, fn)
// runs fn as that player. Solo classic: curP stays 0 and PS[1] is unused. coop = the co-op map (2 cauldrons each side vs 1 boss).
const mkP = () => ({ gold: 0, shop: [], bench: [], carry: 0, synN: { spear: 0, archer: 0, mage: 0, knight: 0 }, hand: [], energy: 1, autoT2: 0, deck: null, ai: false, aiT: 0, aiMelt: 45 });
let PS = [mkP(), mkP()], curP = 0, coopMe = 0, coop = false, coopDeck1 = null, coopAi1 = true;
for (const k of ['gold', 'shop', 'synN', 'hand', 'energy', 'autoT2'])
  Object.defineProperty(globalThis, k, { get: () => PS[curP][k], set: v => { PS[curP][k] = v; }, configurable: true });
function withP(pid, fn) { const o = curP; curP = pid | 0; try { return fn(); } finally { curP = o; } }
const pids = () => coop ? [0, 1] : [curP];
function forPids(fn) { for (const p of pids()) withP(p, () => fn(p)); }
const pidOf = o => (o && o.pid) | 0;
const mine = o => !!o && o.side === PLAYER && (!coop || pidOf(o) === curP); // my own hero / house / cauldron in co-op
function bindBench() { // heroBench[PLAYER] is the current player's bench
  heroBench = [null, []];
  Object.defineProperty(heroBench, PLAYER, { get: () => PS[curP].bench, set: v => { PS[curP].bench = v; }, enumerable: true });
}
// co-op land zones: each tile belongs to the nearer of the two player cauldrons (income, houses)
let zoneP = null;
const zoneAt = (x, y) => zoneP ? zoneP[y * COLS + x] : 0;
let supplyN = [0, 0], goldCarry = [0, 0], upkeepShown = 0; // v0.24 upkeep: field supply per side, fractional gold carried between payouts
let startHeroAuto = HERO_AUTO_DEFAULT, autoT = 0;
// hero bench per side (hero objects off the field); heroCapOverride > 0 replaces the land-tier field cap (the self-test's old checks run at 8)
let heroBench, heroCapOverride = 0; bindBench();
let slimeCost = SLIME_COST, baseGold = BASE_GOLD, spawnedN = [0, 0];
let enemyShop = ENEMY_SHOP, eshopT = 0, eBought = 0, eBudget = 0; // the self-test's old checks run without the enemy shop (marching enemy heroes) // the self-test's old checks run the old free-slime economy (0, 1) // the self-test's old checks run with manual heroes
// territory: owner per tile (-1 none, PLAYER, ENEMY), game time of the last capture (flash), tiles per side,
// seconds each side has held the win share, enemy gold (spent on its hero timer)
let owner, capAt, terr, egold, egoldT, overBy = null;
// farming: tile kind (PLAIN / FIELD), seconds of tilling and of house building done on each tile, fields per side,
// houses (small vats with gold), the work share (WORK_SHARE; always 'auto' in play, the self-test may change it)
const PLAIN = 0, FIELD = 1;
let tileKind, tillP, buildP, fieldAt, fieldN = [0, 0], houses = [], stance = DEFAULT_STANCE, nextHouseId = 1, startStance = DEFAULT_STANCE;
// presentation only: group selection, game speed, real-time clock for shake / flash / blink, notices
let group = null, speed = 1, rt = 0, shakeT = 0, shakeAmp = 0, flashT = 0, fxSeq = 0, msgText = '', msgT = 0;
// v0.25: calm() = the menu's reduce-motion toggle
const calm = () => !!(typeof save !== 'undefined' && save && save.calm);

function makeDefaultMap() {
  const h = [];
  for (let y = 0; y < ROWS; y++) {
    const row = [];
    for (let x = 0; x < COLS; x++) {
      let v = 1;
      // hill in the middle
      const d = Math.hypot(x - 11.5, (y - 6) * 1.2);
      if (d <= 1.6) v = 3; else if (d <= 3.4) v = 2;
      // valley along the bottom side
      if (y >= 11 && x >= 4 && x <= 19) v = 0;
      if (y === 10 && x >= 6 && x <= 17) v = 0;
      row.push(v);
    }
    h.push(row);
  }
  return h;
}

// 고지대 rule: a few extra random hills in the middle (away from the vats)
function addRandomHills(h) {
  for (let k = 0; k < 5; k++) {
    const cx = 5 + Math.floor(Math.random() * 14), cy = 1 + Math.floor(Math.random() * (ROWS - 2)), top = 1 + Math.floor(Math.random() * 2);
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) if (x >= 0 && y >= 0 && x < COLS && y < ROWS)
      h[y][x] = Math.min(MAX_HEIGHT, h[y][x] + (x === cx && y === cy ? top + 1 : top));
  }
}

function reset() {
  heights = makeDefaultMap();
  if (ruleIs('hills')) addRandomHills(heights);
  barracks = (coop ? [ // v0.32 co-op: my cauldron (pid 0) on top, my friend's (pid 1) below, one boss cauldron
    { side: PLAYER, x: 1, y: 3, pid: 0 }, { side: PLAYER, x: 1, y: 11, pid: 1 }, { side: ENEMY, x: 21, y: 7, boss: true },
  ] : [
    { side: PLAYER, x: 1, y: 3 }, { side: PLAYER, x: 1, y: 11 },
    { side: ENEMY, x: 22, y: 3 }, { side: ENEMY, x: 22, y: 11 },
  ]).map((b, i) => {
    const mine = b.side === PLAYER, bm = b.boss ? BOSS.hp : 1, maxHp = mine ? playerVatHp() : enemyVatHp() * bm;
    const interval = mine ? playerSpawnInterval() : tierSpawn(runTier) * (v17 ? ENEMY_HORDE_SPAWN : 1) * (b.boss ? BOSS.spawn : 1);
    return { pid: 0, ...b, id: i, isBarracks: true, hp: maxHp, maxHp, alive: true, interval, baseInterval: interval, spawnT: OPENING_SPAWN,
             power: mine ? playerSpawnPower() : SPAWN_POWER + tierEnemyPower(runTier) + (b.boss ? BOSS.power : 0),
             flag: mine ? { x: b.x + 2, y: b.y } : null, capT: 0, capBy: -1, blocked: false, startSide: b.side };
  });
  zoneP = null;
  if (coop) { const a = barracks[0], c = barracks[1]; zoneP = new Uint8Array(COLS * ROWS);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) zoneP[y * COLS + x] = Math.hypot(x - a.x, y - a.y) <= Math.hypot(x - c.x, y - c.y) ? 0 : 1; }
  owner = new Int8Array(COLS * ROWS).fill(-1); capAt = new Float64Array(COLS * ROWS).fill(-99);
  tileKind = new Uint8Array(COLS * ROWS); tillP = new Float32Array(COLS * ROWS); buildP = new Float32Array(COLS * ROWS); fieldAt = new Float64Array(COLS * ROWS);
  houses = []; stance = startStance;
  for (const b of barracks) forGround(b, TERRITORY_START_RADIUS, (x, y) => { owner[y * COLS + x] = b.side; });
  terr = [0, 0]; egold = START_GOLD + (ruleIs('rich') ? RICH_LORD_GOLD : 0); spawnedN = [0, 0]; eshopT = 0; eBought = 0; eBudget = 0; egoldT = 0; overBy = null;
  countTerritory();
  units = []; effects = [];
  time = 0; paused = false; selected = null; group = null; gameOver = null; nextId = 1;
  fieldCache = new Map();
  supplyN = [0, 0]; goldCarry = [0, 0]; upkeepShown = 0;
  { const a2 = PS[0].autoT2; PS = [mkP(), mkP()]; PS[0].autoT2 = a2; } curP = coopMe; PS[1].deck = coopDeck1; PS[1].ai = coopAi1; // the card auto-play timer runs on across battles as before v0.32
  for (const p of PS) p.gold = START_GOLD + regionBonus('gold'); goldT = 0; enemyHeroT = 0; aiming = null;
  heroBarracks = 0; autoT = 0;
  runRewarded = false; resultAt = null;
  bindBench();
  forPids(() => rollShop());
  waveT = WAVE_FIRST; waveN = 0; combo = { n: 0, t: 0, pop: 0 }; swingKills = 0; banners = []; // v0.23
  lvQueue = []; if (lvPick) { lvPick = null; lvEl.style.display = 'none'; }
  deckReset(); // v0.31 (src/deck.js)
  if (musou) musouSetup(); // v0.30 무쌍 모드 (src/musou.js)
  applyStage(); // v0.19 progressive unlock (src/guide.js)
  if (tut) tutSetup(); // v0.20 tutorial map (src/tutorial.js)
  exSetup(); // v0.34 expedition battle, and what happened in this battle (src/expedition.js)
  eventsReset(); // v0.33 battle events (src/events.js)
}

const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
const cheb = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
const stepCost = (ax, ay, bx, by) => MOVE_TIME + Math.max(0, heights[by][bx] - heights[ay][ax]) * UPHILL_DELAY;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
