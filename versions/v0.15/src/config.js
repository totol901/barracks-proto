'use strict';
// Tuning constants, characters and passives, canvas size, legend numbers, item tables.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// game version: bump this, add a CHANGELOG.md section, and tag the commit (see README, 버전)
const GAME_VERSION = 'v0.15';
// self-test errors go to the page title so a headless run can read them
if (location.hash.startsWith('#autotest')) window.addEventListener('error', e => { document.title = 'AUTOTEST FAIL ' + e.message + ' @line ' + e.lineno; });

// ==================== TUNING CONSTANTS ====================
const COLS = 24, ROWS = 14, TILE = 40; // TILE: sprite scale in px (and the old square tile size)
const ISO_W = 50, ISO_H = 25, ISO_STEP = 12; // isometric diamond width / height and px per height level
const MAX_HEIGHT = 3;
const SPAWN_INTERVAL = 3.0;      // seconds between soldiers per barracks
const SPAWN_POWER = 1;           // power of a freshly spawned soldier
const MERGE_ENABLED = true;      // same-side soldiers on one tile merge
const MERGE_POWER_CAP = Infinity;// no cap by default
const BASE_RANGE = 1;            // attack range in tiles (Chebyshev distance)
const RANGE_PER_HEIGHT = 1;      // extra range per height level above target
// Slimes have one stat: HP (continuous, merging adds it up, no cap). Their "power" is derived: power = HP / HP_PER_POWER,
// so a slime hits weaker as it loses HP. Every power rule (vat spawn power, house requirement, items, drops) reads that.
const HP_PER_POWER = 3;          // slime power = HP / this; a vat's power-1 slime starts with this much HP
const DAMAGE_PER_POWER = 1;      // damage per hit = power * this (= HP / 3 by default)
const SLIME_R_BASE = 5, SLIME_R_PER_SQRT_HP = 1.6; // body radius = base + this x sqrt(HP), capped to fit a tile
const SLIME_DMG_PEAK_WEIGHT = 0.5; // hit power blends current HP with peak HP (0 = current only) so even fights still end quickly
const CLUMP_RADIUS = 3;          // a worker too small for a house walks this far to merge into a fellow worker when a house spot is near
const SLIME_REGEN = 0.25;        // HP per second a resting slime regains on its own field or house tile (up to its peak HP)
const ATTACK_INTERVAL = 1.0;     // seconds between hits
const MOVE_TIME = 0.6;           // seconds per tile on flat / downhill
const UPHILL_DELAY = 0.6;        // extra seconds per height step up
const BARRACKS_HP = 40;
const TERRAIN_COOLDOWN = 5.0;    // seconds between terrain edits (game time)

// ---- heroes ----
// hp/dmg are 1-star values; atk = seconds between attacks; move = seconds per flat tile (uphill adds UPHILL_DELAY per step)
const HERO_TYPES = {
  spear:  { name: '창병',   letter: '창', hp: 36, dmg: 2, range: 1, atk: 1.0, move: 0.7, skillCd: 12 },
  archer: { name: '궁수',   letter: '궁', hp: 14, dmg: 2, range: 3, atk: 1.0, move: 0.6, skillCd: 10 },
  mage:   { name: '마법사', letter: '마', hp: 14, dmg: 3, range: 2, atk: 2.5, move: 0.7, skillCd: 14, splash: 1 },
  knight: { name: '기사',   letter: '기', hp: 22, dmg: 3, range: 1, atk: 1.0, move: 0.3, skillCd: 8 },
};
// ---- characters: 3 variants per hero type, each with one passive. vals = passive strength at rank 0..3
// (rank 1, 2, 3 unlock at breakthrough 1, 3, 5). Passive kinds are applied in attack / dealDamage / updateUnit.
const CHARS = {
  spear_fire:    { type: 'spear',  name: '화염 창병',    color: '#ff8a3d', kind: 'burn',  vals: [0.3, 0.4, 0.5, 0.7] },
  spear_frost:   { type: 'spear',  name: '서리 창병',   color: '#8fd8ff', kind: 'slow',  vals: [0.3, 0.4, 0.5, 0.6] },
  spear_stone:   { type: 'spear',  name: '바위 창병',   color: '#b9a27a', kind: 'armor', vals: [0.2, 0.27, 0.34, 0.42] },
  archer_wind:   { type: 'archer', name: '바람 궁수',   color: '#9ff0c0', kind: 'pierce',vals: [0.5, 0.65, 0.8, 1.0] },
  archer_shadow: { type: 'archer', name: '그림자 궁수', color: '#a48cff', kind: 'execute', vals: [0.5, 0.7, 0.9, 1.2] },
  archer_storm:  { type: 'archer', name: '폭풍 궁수',  color: '#fff27a', kind: 'chain', vals: [0.5, 0.65, 0.8, 1.0] },
  mage_blood:    { type: 'mage',   name: '선혈 마법사',    color: '#ff4f6d', kind: 'lifesteal', vals: [0.25, 0.35, 0.45, 0.6] },
  mage_sun:      { type: 'mage',   name: '태양 마법사',      color: '#ffd86b', kind: 'heal',  vals: [1, 1.5, 2, 3] },
  mage_void:     { type: 'mage',   name: '공허 마법사',     color: '#c07bff', kind: 'mark',  vals: [0.2, 0.25, 0.3, 0.4] },
  knight_iron:   { type: 'knight', name: '강철 기사',   color: '#c9d2e0', kind: 'stun',  vals: [0.8, 1.0, 1.3, 1.6] },
  knight_war:    { type: 'knight', name: '전쟁 기사',    color: '#ff9e5e', kind: 'rally', vals: [0.25, 0.35, 0.5, 0.7] },
  knight_swift:  { type: 'knight', name: '질풍 기사',  color: '#7ef0ff', kind: 'haste', vals: [0.25, 0.35, 0.45, 0.6] },
};
const START_CHARS = ['spear_fire', 'archer_wind', 'mage_blood', 'knight_iron']; // owned at the start, one per type
const BURN_TIME = 3, SLOW_TIME = 2, MARK_TIME = 3, STUN_EVERY = 4, HEAL_RANGE = 2, CHAIN_RANGE = 2, EXECUTE_BELOW = 0.5;
// ---- meta layer (outside the battle) ----
const LEVEL_MAX = 10, LEVEL_BONUS = 0.04;      // +4% HP and damage per hero level above 1
const levelCost = l => 30 * l;                 // crystals to go from level l to l + 1
const BT_MAX = 5, BT_RANKS = [1, 3, 5];        // breakthrough steps that unlock passive rank 1, 2, 3
const BT_MAXED_REFUND = 50;                    // crystals for a pull of a character already at breakthrough 5
const PULLS_PER_RUN = 3;
const DECK_MIN_SLOTS = 4, DECK_MAX_SLOTS = 8;  // slots = owned characters, clamped to 4..8
const UPGRADES = {
  power: { name: '슬라임 HP',     max: 2, cost: [150, 400],      per: 1,   desc: '내 통에서 나오는 새 슬라임의 HP' },
  spawn: { name: '생산 속도',     max: 3, cost: [100, 250, 500], per: 0.3, desc: '통 하나가 슬라임을 만드는 간격' },
  vat:   { name: '통 내구도',     max: 3, cost: [80, 200, 400],  per: 0.2, desc: '내 통의 HP' },
};
const TIER_MAX = 10;
// per tier t (1..10): enemy vats spawn faster, enemy heroes come more often and (from tier 5) with more stars
const tierSpawn = t => SPAWN_INTERVAL * (1 - 0.05 * (t - 1));          // 3.0s -> 1.65s
const tierHeroInterval = t => ENEMY_HERO_INTERVAL * (1 - 0.06 * (t - 1)); // 40s -> 18.4s
// enemy shop: this share of every enemy income tick goes into a hero budget; it buys a hero (HERO_COST) when the budget allows
// and its gold stays above the reserve kept for slimes, at most one hero per tierShopGap seconds (about a person's shopping speed)
const ENEMY_SHOP = true;
const ENEMY_SHOP_RESERVE = 3;
const ENEMY_SLIME_SECS = 10;   // v0.13: plus this many seconds of slime costs for all its vats and houses (see enemySlimeReserve)
const tierShopGap = t => Math.max(0.3, 1.6 - 0.15 * (t - 1));             // at most one hero per: tier 1: 1.6 s, tier 5: 1.0 s, tier 10: 0.3 s
const tierShopShare = t => Math.min(1.2, 0.6 + 0.1 * (t - 1));              // tier 1: 60%, tier 5: 100%, tier 7+: 120% (spends savings too)
const tierStar2 = t => Math.max(0, (t - 4) * 0.1);                        // chance of a 2-star enemy hero (tier 10: 60%)
const tierStar3 = t => Math.max(0, (t - 7) * 0.1);                        // chance of a 3-star enemy hero (tier 10: 30%)
const tierEnemyPower = t => t >= 10 ? 3 : t >= 7 ? 2 : t >= 4 ? 1 : 0;    // extra power of enemy slimes
const tierCrystalMult = t => 1 + 0.25 * (t - 1);
const HERO_STAR_MULT = 2;        // HP and damage multiplier per extra star
const HERO_MAX_STAR = 3;
const HERO_AURA_RANGE = 2;       // tiles (Chebyshev) for the leader aura
const HERO_AURA_BONUS = 0.5;     // +50% soldier damage inside the aura
const SPEAR_TAUNT_RADIUS = 3;    // tiles
const SPEAR_TAUNT_TIME = 3.0;    // seconds
const ARCHER_DOUBLE_SHOTS = 3;   // next N shots hit twice
const MAGE_SPLASH_FRACTION = 1.0;// splash damage (normal attack) as a fraction of the hit
const MAGE_BLAST_DMG = 8;        // skill damage at 1 star (scales with stars)
const MAGE_BLAST_RADIUS = 1;     // tiles around the clicked tile (1 = 3x3)
const MAGE_BLAST_RANGE = 6;      // max distance from the mage to the clicked tile
const KNIGHT_DASH_TILES = 3;
const KNIGHT_DASH_DMG_MULT = 2;  // dash hit = knight damage x this, to enemies next to the landing tile
const KNIGHT_KNOCKBACK = 1;      // tiles pushed away
// ---- auto heroes (player heroes act on their own until given an order) ----
const HERO_AUTO_DEFAULT = true;  // bought and merged heroes start in 자동
const AUTO_GUARD_RADIUS = 4;     // an enemy this close to a vat threatens it
const AUTO_PROTECT_RADIUS = 2;   // an enemy this close to a house or a slime on its own land threatens it
const AUTO_PUSH_RADIUS = 10;     // auto heroes break off a push for a threatened vat or house this far from them
const AUTO_THREAT_HP = 6;        // enemy slime HP near a vat that counts as a real threat (any enemy hero or a capture bar does too)
const AUTO_SKILL_MIN = 2;        // targets an auto skill must hit (a hero or vat counts 2)
const AUTO_THINK = 0.25;         // seconds between auto heroes re-picking where to go
// ---- gold and shop ----
const START_GOLD = 3;
const GOLD_INTERVAL = 2.0;       // +1 gold every this many seconds (game time)
const HERO_COST = 3;
const REROLL_COST = 1;
const SHOP_SIZE = 5;
// ---- v0.13 limits: commander level (= heroes on the field), hero bench, card pool ----
const CMD_START_LEVEL = 3, CMD_MAX_LEVEL = 8;      // commander level = max heroes on the field
const XP_COST = 4, XP_GAIN = 4;                    // E or the HUD button: 4 gold for 4 XP
const xpToNext = l => [0, 0, 0, 4, 8, 12, 20, 32][l] || 0; // XP from level l to l + 1
const HERO_BENCH_SIZE = 6;                         // bought heroes wait here when the field is full
const POOL_COPIES = 9;                             // copies of each character per run (+1 per breakthrough level)
const tierCmdLevel = t => Math.min(CMD_MAX_LEVEL, CMD_START_LEVEL + Math.floor((t - 1) / 2)); // enemy level: t1 3 .. t9-10 7
const heroCopies = h => Math.pow(3, h.star - 1);   // 1-star copies a hero is made of (sell price and pool return)
// ---- territory (land grab): every tile is unowned, yours or the enemy's ----
const TERRITORY_START_RADIUS = 1;   // tiles (Chebyshev) around each vat owned at the start
const TERRITORY_TILES_PER_GOLD = 30;// +1 extra gold every GOLD_INTERVAL for every this many tiles owned
const ENEMY_GOLD_HERO_SECS = 1;     // each extra (territory) gold the enemy earns brings its next hero this many seconds closer
const VAT_GROUND_RADIUS = 1;        // a vat's ground: its tile and the tiles within this radius (1 = 3x3)
const VAT_GROUND_NEEDED = 0.5;      // a vat spawns only while its side owns more than this share of its ground
const VAT_CAPTURE_TIME = 3.0;       // seconds of enemy units on its ground (and none of its own) to flip a vat
const TERRITORY_WIN = true;         // owning TERRITORY_WIN_SHARE of the map for TERRITORY_WIN_TIME seconds wins (or loses)
const TERRITORY_WIN_SHARE = 0.7;
const TERRITORY_WIN_TIME = 10;
const CAPTURE_FLASH = 0.45;         // seconds a freshly captured tile flashes
// ---- farming and building (개척): slimes build houses with their own HP; fields sprout around standing houses (v0.14) ----
const TILL_TIME = 3.0;              // seconds of work to turn one plain tile into a field
const TILL_HP_PER_SEC = 0.5;        // HP a tilling slime pays per second (1.5 HP a field: a fresh slime tills two). Progress stays on the tile if the worker dies
const FIELDS_PER_GOLD = 5;          // +1 gold every GOLD_INTERVAL for every this many fields (plain land: TERRITORY_TILES_PER_GOLD)
const CROP_GROW_STEP = 8;           // seconds per crop growth stage on a field (3 stages: sprouts, green, golden; looks only)
const HOUSE_MIN_POWER = 1.5;         // a slime needs this much power to start a house
const HOUSE_POWER_COST = 1;         // power a house costs (x HP_PER_POWER HP), paid while building
const HOUSE_BUILD_TIME = 3.0;       // seconds of work for a house
const HOUSE_HP = 20;
const INSTANT_WORK = true;           // tilling and building finish at once: the worker pays the whole HP cost in one go (TILL_TIME / HOUSE_BUILD_TIME only price it)
const HOUSE_START_HP_FRAC = 0.25;   // a fresh house stands at this share of HOUSE_HP...
const HOUSE_GROW_TIME = 20;         // ...and grows to full over this many seconds (fields have no HP: they are just instant)
const HOUSE_GOLD = 1;               // +gold every GOLD_INTERVAL per house
const VILLAGE_RADIUS = 3;           // a house with VILLAGE_MIN other own houses this close is part of a village...
const VILLAGE_MIN = 2;
const VILLAGE_GOLD = 1;             // ...and gives this much more gold
const HOUSE_SPAWN_INTERVAL = 8.0;   // a house makes a slime this often, like a small vat
const HOUSE_SPAWN_POWER = 1;
const HOUSE_SPACING = 2;            // a house keeps at least this distance (Chebyshev) from other houses and vats
const HOUSE_MAX = 12;                // houses per side (was 6: the village stopped growing at about 60 s while fields kept spreading)
// House lots (Lord Monarch style): each side's houses go on a lattice one tile apart (every other tile in both directions,
// lined up with its first vat), so houses stand two tiles apart with fields between them. Workers never till an open lot.
const BUILDER_EVERY = 6;           // v0.14.2: every vat and house makes its next slime a builder this often (both sides)...
const BUILDER_RADIUS = 6;          // ...which walks straight to the nearest free own lot this close and builds there, ignoring push and worker share
const LOT_REACH = 2;               // v0.15: a neutral lot this close (Chebyshev) to own land counts as a house lot
const FIELD_SPROUT_SECS = 3;        // v0.14: a standing house sprouts a field on a free neighbour tile this often (workers no longer till)
const HOUSE_DUE_BONUS = 5;          // findWork: the side's first house lot counts as this many tiles closer
const OPENING_SPAWN = 0.3;
const SLIME_COST = 1;               // gold per slime out of a vat or a house (both sides); a broke side's spawn timer waits
const BASE_GOLD = 2;                // base gold per GOLD_INTERVAL (was 1 before slimes cost gold)          // seconds until each vat's first slime (both sides), so the map wakes up at once                // houses per side
const WORK_SEEK_RADIUS = 3;         // marching / rallying workers walk up to this far to find work
const WORK_IDLE_SEEK_RADIUS = 5;    // a slime waiting at a vat / house or standing on its rally flag looks this far
const WORK_SAFE_RADIUS = 1;         // nobody works with an enemy unit this close (1 = only when a fight is right next to it)
// Both sides run the same autonomous rule: a share of the slimes (picked by id) are workers that till, build and wander
// out to claim unowned land next to their own; the rest march. Anyone fights when an enemy comes into range.
// The player's W key only shifts the share: 자동 (default, same as the enemy) -> 개척 위주 -> 전투 위주.
const WORK_SHARE = { auto: 0.5, farm: 0.85, fight: 0.25, off: 0, all: 1 }; // off / all: self-test only
const STANCE_CYCLE = ['auto', 'farm', 'fight'];
const STANCE_NAME = { auto: '자동', farm: '개척 위주', fight: '전투 위주', off: '일 안 함', all: '모두 일함' };
const DEFAULT_STANCE = 'auto';      // every run starts here
const ENEMY_STANCE = 'auto';        // the enemy AI always uses the default mix
const WORK_EXPAND_RADIUS = 5;       // a worker with nothing to do walks up to this far to claim an unowned tile next to its land
const STANCE_HINT_TIME = 12;        // seconds the start-of-run hint about W stays on the map
const ENEMY_FARM_HERO_SECS = 0.5;   // each field / house gold the enemy earns brings its next hero this many seconds closer...
const ENEMY_FARM_HERO_CAP = 1.0;    // ...but farming adds at most this many hero-timer seconds per second (at most 2x hero speed)
// ---- enemy heroes ----
const ENEMY_HERO_INTERVAL = 40;  // seconds between enemy 1-star heroes
// ---- items ----
const BENCH_SIZE = 8;
const HERO_ITEM_SLOTS = 3;
const SOLDIER_DROP_POWER = 5;    // enemy soldiers of this power or more may drop a component
const SOLDIER_DROP_CHANCE = 0.3;
// component stats; finished items keep the stats of both their components
const SWORD_DMG = 0.3;           // +30% hero damage per sword
const BOW_SPEED = 0.3;           // +30% attack speed per bow
const STAFF_POWER = 0.25;        // +25% skill effect per staff
const STAFF_CD = 0.15;           // -15% skill cooldown per staff
const PLATE_HP = 0.4;            // +40% max HP per plate
// finished item effects
const GIANT_BONUS = 0.6;         // Giant Slayer: +60% damage to power 5+ soldiers and heroes
const GIANT_MIN_POWER = 5;
const RAPID_EVERY = 3;           // Rapid Blade: every 3rd hit strikes twice
const SPELL_EDGE_MULT = 2;       // Spell Edge: burst = hero damage x this, enemies within 1 tile, on skill cast
const THORN_REFLECT = 0.5;       // Thorn Mail: reflects 50% of damage from adjacent attackers
const LONG_SHOT_RANGE = 1;       // Long Shot: +1 range
const QUICK_CD_MULT = 0.5;       // Quick Charm: skill cooldown x this
const RALLY_AURA_RANGE = 1;      // Rally Horn: aura radius +1
const RALLY_ATK_SPEED = 0.4;     // Rally Horn: soldiers in its aura attack 40% faster
const ORB_MULT = 2;              // Archmage Orb: skill effect x2
const BANNER_POWER = 1;          // Barracks Banner: nearest friendly barracks spawns +1 power
const BULWARK_HP = 0.6;          // Bulwark: +60% max HP on top of its two plates
const BULWARK_RANGE = 2;         // Bulwark: soldiers within this many tiles...
const BULWARK_REDUCE = 0.25;     // ...take 25% less damage
// ---- feel (controls, readability, feedback; no balance effect) ----
const DROP_DRIFT_DELAY = 8;      // seconds a drop lies untouched before it drifts home
const DROP_DRIFT_SPEED = 0.5;    // tiles per second toward the nearest friendly vat
const DMG_NUMBER_MIN = 3;        // floating damage numbers only for hits this big or bigger
const BOX_DRAG_PX = 6;           // mouse travel that turns a left click into a box select
const SLIME_POP_POWER = 10;      // slime merges at this power or more get a pop
// ==========================================================

const PLAYER = 0, ENEMY = 1;
const SIDE_COLOR = ['#3d8bff', '#ff4b4b'];
const SIDE_DARK = ['#1d4a99', '#992222'];

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
// fit the diamond map: left/right corners, room above for the highest tiles and sprites, walls below
const ISO_PAD = 10;
canvas.width = Math.ceil((COLS + ROWS) * ISO_W / 2 + 2 * ISO_PAD);
const ISO_OX = ISO_PAD + ROWS * ISO_W / 2, ISO_OY = ISO_PAD + ISO_H / 2 + MAX_HEIGHT * ISO_STEP + 30;
canvas.height = Math.ceil(ISO_OY + (COLS + ROWS - 1) * ISO_H / 2 + 0.7 * ISO_STEP + ISO_PAD + 4);

document.getElementById('r-spawn').textContent = SPAWN_INTERVAL;
document.getElementById('r-tpg').textContent = TERRITORY_TILES_PER_GOLD;
document.getElementById('r-capt').textContent = VAT_CAPTURE_TIME;
document.getElementById('r-twin').textContent = TERRITORY_WIN ? '맵의 ' + Math.round(TERRITORY_WIN_SHARE * 100) + '%를 ' + TERRITORY_WIN_TIME +
  '초 동안 지키면 승리 (적도 마찬가지). 맵 위 배너가 초를 셉니다.' : '영토 승리는 꺼져 있습니다.';
for (const [id, v] of Object.entries({ 'r-tillt': TILL_TIME, 'r-tillhp': TILL_TIME * TILL_HP_PER_SEC, 'r-fpg': FIELDS_PER_GOLD, 'r-hmin': HOUSE_MIN_POWER * HP_PER_POWER,
  'r-hcost': HOUSE_POWER_COST * HP_PER_POWER, 'r-hgold': HOUSE_GOLD, 'r-hspawn': HOUSE_SPAWN_INTERVAL, 'r-hhp': HOUSE_HP, 'r-hmax': HOUSE_MAX, 'r-safe': WORK_SAFE_RADIUS,
  'r-seek': WORK_SEEK_RADIUS, 'r-sprout': FIELD_SPROUT_SECS, 'r-tpg2': TERRITORY_TILES_PER_GOLD })) document.getElementById(id).textContent = v;
document.getElementById('r-pulls').textContent = PULLS_PER_RUN;
document.getElementById('hudver').textContent = GAME_VERSION;
document.getElementById('r-lvl').textContent = Math.round(LEVEL_BONUS * 100);
document.getElementById('r-hp').textContent = HP_PER_POWER;
document.getElementById('r-up').textContent = UPHILL_DELAY;
for (const [id, v] of Object.entries({ 'r-taunt': SPEAR_TAUNT_RADIUS, 'r-tauntt': SPEAR_TAUNT_TIME, 'r-dbl': ARCHER_DOUBLE_SHOTS,
  'r-dash': KNIGHT_DASH_TILES, 'r-aura': HERO_AURA_RANGE, 'r-askill': AUTO_SKILL_MIN, 'r-scost': SLIME_COST, 'r-scost2': SLIME_COST, 'r-bgold': BASE_GOLD, 'r-aurab': Math.round(HERO_AURA_BONUS * 100), 'r-gold': GOLD_INTERVAL,
  'r-ehero': ENEMY_HERO_INTERVAL, 'r-cost': HERO_COST, 'r-reroll': REROLL_COST, 'r-xpg': XP_GAIN, 'r-xpc': XP_COST })) document.getElementById(id).textContent = v;
const HERO_KEYS = Object.keys(HERO_TYPES);
const CHAR_KEYS = Object.keys(CHARS);
// a plain type key ('spear') resolves to that type's first character
const charKey = k => CHARS[k] ? k : CHAR_KEYS.find(c => CHARS[c].type === k);
const pct = v => Math.round(v * 100) + '%';
const PASSIVE_TEXT = {
  burn: v => '공격이 ' + BURN_TIME + '초 동안 매초 피해의 ' + pct(v) + '만큼 태움',
  slow: v => '공격이 ' + SLOW_TIME + '초 동안 이동과 공격을 ' + pct(v) + ' 늦춤',
  armor: v => '받는 피해 ' + pct(v) + ' 감소',
  pierce: v => '화살이 뒤 타일의 적에게도 ' + pct(v) + ' 피해',
  execute: v => 'HP 절반 아래 대상에게 피해 +' + pct(v),
  chain: v => '공격이 ' + CHAIN_RANGE + '타일 안의 적 1명에게 튀어 ' + pct(v) + ' 피해',
  lifesteal: v => '준 피해의 ' + pct(v) + '만큼 회복',
  heal: v => HEAL_RANGE + '타일 안의 아군을 초당 ' + v + ' HP 회복 (x 별)',
  mark: v => '맞은 적은 ' + MARK_TIME + '초 동안 모든 피해를 +' + pct(v) + ' 더 받음',
  stun: v => STUN_EVERY + '번째 공격마다 ' + v + '초 기절',
  rally: v => '오라 안의 슬라임 피해 +' + pct(v) + ' 추가',
  haste: v => '공격 속도 +' + pct(v) + ', 이동도 빨라짐',
};
const passiveText = (c, rank) => PASSIVE_TEXT[CHARS[c].kind](CHARS[c].vals[rank]);


// ---------------- item definitions ----------------
const COMPONENTS = {
  sword: { name: '검',     abbr: '검', color: '#ff7a59', desc: '피해 +' + SWORD_DMG * 100 + '%' },
  bow:   { name: '활',     abbr: '활', color: '#7ddc6f', desc: '공격 속도 +' + BOW_SPEED * 100 + '%' },
  staff: { name: '지팡이', abbr: '봉', color: '#c77dff', desc: '스킬 위력 +' + STAFF_POWER * 100 + '%, 스킬 쿨다운 -' + STAFF_CD * 100 + '%' },
  plate: { name: '판금',   abbr: '갑', color: '#b0b8c8', desc: 'HP +' + PLATE_HP * 100 + '%' },
};
const COMP_KEYS = Object.keys(COMPONENTS);
const FINISHED = {
  giant:  { parts: ['sword', 'sword'], name: '거인 학살자',     abbr: '거', desc: '영웅과 HP ' + GIANT_MIN_POWER * HP_PER_POWER + ' 이상 슬라임에게 피해 +' + GIANT_BONUS * 100 + '%' },
  rapid:  { parts: ['sword', 'bow'],   name: '연격의 검',       abbr: '연', desc: RAPID_EVERY + '번째 공격마다 두 번 침' },
  edge:   { parts: ['sword', 'staff'], name: '마검',            abbr: '마', desc: '스킬을 쓰면 영웅 옆의 적에게 ' + SPELL_EDGE_MULT + '배 피해 폭발' },
  thorn:  { parts: ['sword', 'plate'], name: '가시 갑옷',       abbr: '가', desc: '붙어서 공격한 적에게 피해의 ' + THORN_REFLECT * 100 + '% 반사' },
  long:   { parts: ['bow', 'bow'],     name: '장궁',            abbr: '장', desc: '사거리 +' + LONG_SHOT_RANGE },
  quick:  { parts: ['bow', 'staff'],   name: '신속의 부적',     abbr: '신', desc: '스킬 쿨다운 절반' },
  horn:   { parts: ['bow', 'plate'],   name: '집결의 뿔피리',   abbr: '뿔', desc: '오라 +' + RALLY_AURA_RANGE + '타일, 그 안의 슬라임 공격 속도 +' + RALLY_ATK_SPEED * 100 + '%' },
  orb:    { parts: ['staff', 'staff'], name: '대마법사의 구슬', abbr: '구', desc: '스킬 효과 x' + ORB_MULT },
  banner: { parts: ['staff', 'plate'], name: '병영 깃발',       abbr: '깃', desc: '이 영웅이 살아 있는 동안 가장 가까운 아군 통의 새 슬라임 HP +' + BANNER_POWER * HP_PER_POWER },
  bulwark:{ parts: ['plate', 'plate'], name: '철벽',            abbr: '철', desc: 'HP +' + BULWARK_HP * 100 + '% 추가, ' + BULWARK_RANGE + '타일 안의 슬라임은 받는 피해 ' + BULWARK_REDUCE * 100 + '% 감소' },
};
const RECIPE = {};
for (const [k, f] of Object.entries(FINISHED)) { RECIPE[f.parts[0] + '+' + f.parts[1]] = k; RECIPE[f.parts[1] + '+' + f.parts[0]] = k; }
const itemDef = k => COMPONENTS[k] || FINISHED[k];
const partsOf = k => COMPONENTS[k] ? [k] : FINISHED[k].parts;
const isComponent = k => !!COMPONENTS[k];
const compCount = (h, c) => h.items ? h.items.reduce((n, k) => n + partsOf(k).filter(p => p === c).length, 0) : 0;
const itemCount = (h, k) => h.items ? h.items.filter(i => i === k).length : 0;

document.getElementById('r-dropc').textContent = Math.round(SOLDIER_DROP_CHANCE * 100);
document.getElementById('r-drift').textContent = DROP_DRIFT_DELAY;
document.getElementById('r-comps').innerHTML = '재료: ' + COMP_KEYS.map(k => '<b>' + COMPONENTS[k].name + '</b> ' + COMPONENTS[k].desc).join(', ') + '.';
document.getElementById('recipes').innerHTML = Object.values(FINISHED).map(f =>
  '<tr><td>' + f.parts.map(p => COMPONENTS[p].name).join(' + ') + '</td><td><b>' + f.name + '</b>: ' + f.desc + '</td></tr>').join('');
