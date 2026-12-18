'use strict';
// Tuning constants, characters and passives, canvas size, legend numbers, item tables.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// game version: bump this, add a CHANGELOG.md section, and tag the commit (see README, 버전)
const GAME_VERSION = 'v0.18.1';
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
  spear:  { name: L('창병', 'Spearman'), letter: L('창', 'S'), hp: 36, dmg: 2, range: 1, atk: 1.0, move: 0.7, skillCd: 12 },
  archer: { name: L('궁수', 'Archer'),   letter: L('궁', 'A'), hp: 14, dmg: 2, range: 3, atk: 1.0, move: 0.6, skillCd: 10 },
  mage:   { name: L('마법사', 'Mage'),   letter: L('마', 'M'), hp: 14, dmg: 3, range: 2, atk: 2.5, move: 0.7, skillCd: 14, splash: 1 },
  knight: { name: L('기사', 'Knight'),   letter: L('기', 'K'), hp: 22, dmg: 3, range: 1, atk: 1.0, move: 0.3, skillCd: 8 },
};
// ---- characters: 3 variants per hero type, each with one passive. vals = passive strength at rank 0..3
// (rank 1, 2, 3 unlock at breakthrough 1, 3, 5). Passive kinds are applied in attack / dealDamage / updateUnit.
const CHARS = {
  spear_fire:    { type: 'spear',  name: L('화염 창병', 'Fire Spearman'),    color: '#ff8a3d', kind: 'burn',  vals: [0.3, 0.4, 0.5, 0.7] },
  spear_frost:   { type: 'spear',  name: L('서리 창병', 'Frost Spearman'),   color: '#8fd8ff', kind: 'slow',  vals: [0.3, 0.4, 0.5, 0.6] },
  spear_stone:   { type: 'spear',  name: L('바위 창병', 'Stone Spearman'),   color: '#b9a27a', kind: 'armor', vals: [0.2, 0.27, 0.34, 0.42] },
  archer_wind:   { type: 'archer', name: L('바람 궁수', 'Wind Archer'),   color: '#9ff0c0', kind: 'pierce',vals: [0.5, 0.65, 0.8, 1.0] },
  archer_shadow: { type: 'archer', name: L('그림자 궁수', 'Shadow Archer'), color: '#a48cff', kind: 'execute', vals: [0.5, 0.7, 0.9, 1.2] },
  archer_storm:  { type: 'archer', name: L('폭풍 궁수', 'Storm Archer'),  color: '#fff27a', kind: 'chain', vals: [0.5, 0.65, 0.8, 1.0] },
  mage_blood:    { type: 'mage',   name: L('선혈 마법사', 'Blood Mage'),    color: '#ff4f6d', kind: 'lifesteal', vals: [0.25, 0.35, 0.45, 0.6] },
  mage_sun:      { type: 'mage',   name: L('태양 마법사', 'Sun Mage'),      color: '#ffd86b', kind: 'heal',  vals: [1, 1.5, 2, 3] },
  mage_void:     { type: 'mage',   name: L('공허 마법사', 'Void Mage'),     color: '#c07bff', kind: 'mark',  vals: [0.2, 0.25, 0.3, 0.4] },
  knight_iron:   { type: 'knight', name: L('강철 기사', 'Iron Knight'),   color: '#c9d2e0', kind: 'stun',  vals: [0.8, 1.0, 1.3, 1.6] },
  knight_war:    { type: 'knight', name: L('전쟁 기사', 'War Knight'),    color: '#ff9e5e', kind: 'rally', vals: [0.25, 0.35, 0.5, 0.7] },
  knight_swift:  { type: 'knight', name: L('질풍 기사', 'Gale Knight'),  color: '#7ef0ff', kind: 'haste', vals: [0.25, 0.35, 0.45, 0.6] },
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
  power: { name: L('슬라임 HP', 'Slime HP'), max: 2, cost: [150, 400],      per: 1,   desc: L('내 솥에서 나오는 새 슬라임의 HP', 'HP of fresh slimes from your cauldrons') },
  spawn: { name: L('생산 속도', 'Spawn speed'), max: 3, cost: [100, 250, 500], per: 0.3, desc: L('솥 하나가 슬라임을 만드는 간격', 'Time between slimes per cauldron') },
  vat:   { name: L('솥 내구도', 'Cauldron toughness'), max: 3, cost: [80, 200, 400],  per: 0.2, desc: L('내 솥의 HP', 'HP of your cauldrons') },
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
// House lots (Lord Monarch style): each side's houses go on a lattice one tile apart (every other tile in both directions,
// lined up with its first vat), so houses stand two tiles apart with fields between them. Workers never till an open lot.
const BUILDER_EVERY = 6;           // v0.14.2: every vat and house makes its next slime a builder this often (both sides)...
const BUILDER_REACH = 3;           // v0.15.3: builders pick lots within this many tiles of own land (each house pushes the frontier on)
const BUILDER_DANGER = 1.5;        // v0.15.3: a lot counts this many tiles further per enemy unit within 2 tiles of it
const BUILDER_WALK_WEIGHT = 0.3;    // ...which walks to the free lot nearest the enemy vats (+ this x its walking distance) and builds there, ignoring push and worker share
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
const STANCE_NAME = L({ auto: '자동', farm: '개척 위주', fight: '전투 위주', off: '일 안 함', all: '모두 일함' },
                      { auto: 'Auto', farm: 'Farm-heavy', fight: 'Fight-heavy', off: 'No work', all: 'All work' });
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
for (const [id, v] of Object.entries({ 'r-tillt': TILL_TIME, 'r-tillhp': TILL_TIME * TILL_HP_PER_SEC, 'r-fpg': FIELDS_PER_GOLD, 'r-hmin': HOUSE_MIN_POWER * HP_PER_POWER,
  'r-hcost': HOUSE_POWER_COST * HP_PER_POWER, 'r-hgold': HOUSE_GOLD, 'r-hspawn': HOUSE_SPAWN_INTERVAL, 'r-hhp': HOUSE_HP, 'r-safe': WORK_SAFE_RADIUS,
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
const PASSIVE_TEXT = L({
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
}, {
  burn: v => 'Hits burn for ' + pct(v) + ' of the damage every second for ' + BURN_TIME + ' s',
  slow: v => 'Hits slow movement and attacks by ' + pct(v) + ' for ' + SLOW_TIME + ' s',
  armor: v => 'Takes ' + pct(v) + ' less damage',
  pierce: v => 'Arrows also hit the enemy on the tile behind for ' + pct(v),
  execute: v => '+' + pct(v) + ' damage to targets below half HP',
  chain: v => 'Hits bounce to 1 enemy within ' + CHAIN_RANGE + ' tiles for ' + pct(v),
  lifesteal: v => 'Heals ' + pct(v) + ' of damage dealt',
  heal: v => 'Heals allies within ' + HEAL_RANGE + ' tiles for ' + v + ' HP/s (x stars)',
  mark: v => 'Struck enemies take +' + pct(v) + ' from everything for ' + MARK_TIME + ' s',
  stun: v => 'Every ' + STUN_EVERY + 'th hit stuns for ' + v + ' s',
  rally: v => 'Slimes in the aura deal +' + pct(v) + ' more damage',
  haste: v => '+' + pct(v) + ' attack speed, and moves faster',
});
const passiveText = (c, rank) => PASSIVE_TEXT[CHARS[c].kind](CHARS[c].vals[rank]);


// ---------------- item definitions ----------------
const COMPONENTS = {
  sword: { name: L('검', 'Sword'), abbr: L('검', 'Sw'), color: '#ff7a59', desc: L('피해 +', 'Damage +') + SWORD_DMG * 100 + '%' },
  bow:   { name: L('활', 'Bow'), abbr: L('활', 'Bw'), color: '#7ddc6f', desc: L('공격 속도 +', 'Attack speed +') + BOW_SPEED * 100 + '%' },
  staff: { name: L('지팡이', 'Staff'), abbr: L('봉', 'St'), color: '#c77dff', desc: L('스킬 위력 +' + STAFF_POWER * 100 + '%, 스킬 쿨다운 -' + STAFF_CD * 100 + '%', 'Skill power +' + STAFF_POWER * 100 + '%, skill cooldown -' + STAFF_CD * 100 + '%') },
  plate: { name: L('판금', 'Plate'), abbr: L('갑', 'Pl'), color: '#b0b8c8', desc: 'HP +' + PLATE_HP * 100 + '%' },
};
const COMP_KEYS = Object.keys(COMPONENTS);
const FINISHED = {
  giant:  { parts: ['sword', 'sword'], name: L('거인 학살자', 'Giant Slayer'), abbr: L('거', 'GS'), desc: L('영웅과 HP ' + GIANT_MIN_POWER * HP_PER_POWER + ' 이상 슬라임에게 피해 +' + GIANT_BONUS * 100 + '%', '+' + GIANT_BONUS * 100 + '% damage to heroes and slimes with ' + GIANT_MIN_POWER * HP_PER_POWER + '+ HP') },
  rapid:  { parts: ['sword', 'bow'],   name: L('연격의 검', 'Rapid Blade'), abbr: L('연', 'RB'), desc: L(RAPID_EVERY + '번째 공격마다 두 번 침', 'Every ' + RAPID_EVERY + 'rd hit strikes twice') },
  edge:   { parts: ['sword', 'staff'], name: L('마검', 'Spell Edge'), abbr: L('마', 'SE'), desc: L('스킬을 쓰면 영웅 옆의 적에게 ' + SPELL_EDGE_MULT + '배 피해 폭발', 'Casting a skill bursts ' + SPELL_EDGE_MULT + 'x damage on adjacent enemies') },
  thorn:  { parts: ['sword', 'plate'], name: L('가시 갑옷', 'Thorn Mail'), abbr: L('가', 'TM'), desc: L('붙어서 공격한 적에게 피해의 ' + THORN_REFLECT * 100 + '% 반사', 'Reflects ' + THORN_REFLECT * 100 + '% of damage to adjacent attackers') },
  long:   { parts: ['bow', 'bow'],     name: L('장궁', 'Longbow'), abbr: L('장', 'LB'), desc: L('사거리 +', 'Range +') + LONG_SHOT_RANGE },
  quick:  { parts: ['bow', 'staff'],   name: L('신속의 부적', 'Quick Charm'), abbr: L('신', 'QC'), desc: L('스킬 쿨다운 절반', 'Skill cooldown halved') },
  horn:   { parts: ['bow', 'plate'],   name: L('집결의 뿔피리', 'Rally Horn'), abbr: L('뿔', 'RH'), desc: L('오라 +' + RALLY_AURA_RANGE + '타일, 그 안의 슬라임 공격 속도 +' + RALLY_ATK_SPEED * 100 + '%', 'Aura +' + RALLY_AURA_RANGE + ' tile, slimes in it attack ' + RALLY_ATK_SPEED * 100 + '% faster') },
  orb:    { parts: ['staff', 'staff'], name: L('대마법사의 구슬', 'Archmage Orb'), abbr: L('구', 'AO'), desc: L('스킬 효과 x', 'Skill effect x') + ORB_MULT },
  banner: { parts: ['staff', 'plate'], name: L('병영 깃발', 'Barracks Banner'), abbr: L('깃', 'BB'), desc: L('이 영웅이 살아 있는 동안 가장 가까운 아군 솥의 새 슬라임 HP +', 'While this hero lives, fresh slimes from the nearest friendly cauldron get HP +') + BANNER_POWER * HP_PER_POWER },
  bulwark:{ parts: ['plate', 'plate'], name: L('철벽', 'Bulwark'), abbr: L('철', 'BW'), desc: L('HP +' + BULWARK_HP * 100 + '% 추가, ' + BULWARK_RANGE + '타일 안의 슬라임은 받는 피해 ' + BULWARK_REDUCE * 100 + '% 감소', 'Another +' + BULWARK_HP * 100 + '% HP; slimes within ' + BULWARK_RANGE + ' tiles take ' + BULWARK_REDUCE * 100 + '% less damage') },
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
document.getElementById('r-comps').innerHTML = L('재료: ', 'Components: ') + COMP_KEYS.map(k => '<b>' + COMPONENTS[k].name + '</b> ' + COMPONENTS[k].desc).join(', ') + '.';
document.getElementById('recipes').innerHTML = Object.values(FINISHED).map(f =>
  '<tr><td>' + f.parts.map(p => COMPONENTS[p].name).join(' + ') + '</td><td><b>' + f.name + '</b>: ' + f.desc + '</td></tr>').join('');

// ==================== v0.16: conquest map and the story "배럭의 비밀" ====================
// Special rules of a region's battle (simple multipliers, read through ruleIs() during the run).
const RULES = {
  drought: { name: L('가뭄', 'Drought'), desc: L('밭 수입 -50% (양쪽)', 'Field income -50% (both sides)') },
  harvest: { name: L('풍년', 'Bumper Crop'), desc: L('밭이 2배 빨리 돋음 (양쪽)', 'Fields sprout twice as fast (both sides)') },
  arson:   { name: L('화공 영주', 'Arsonist'), desc: L('적이 집을 치면 피해 2배', 'Enemy hits on houses deal double damage') },
  wall:    { name: L('철벽', 'Iron Wall'), desc: L('적 솥 HP +50%', 'Enemy cauldron HP +50%') },
  rich:    { name: L('부자 영주', 'Rich Lord'), desc: L('적이 골드 +15를 들고 시작', 'Enemy starts with +15 gold') },
  hills:   { name: L('고지대', 'Highlands'), desc: L('언덕이 무작위로 더 솟음', 'Extra random hills rise up') },
};
const RICH_LORD_GOLD = 15, WALL_VAT_MULT = 1.5, ARSON_MULT = 2, DROUGHT_MULT = 0.5, HARVEST_MULT = 0.5;
// Permanent bonuses while a region is yours. kind: gold (start gold), hp (new slime HP), card (+copies of every deck character), vat (vat HP share)
const BONUS_TEXT = L({ gold: n => '시작 골드 +' + n, hp: n => '새 슬라임 HP +' + n, card: n => '덱 캐릭터마다 카드 +' + n + '장', vat: n => '내 솥 HP +' + Math.round(n * 100) + '%' },
                     { gold: n => 'Starting gold +' + n, hp: n => 'Fresh slime HP +' + n, card: n => '+' + n + ' card per deck character', vat: n => 'Cauldron HP +' + Math.round(n * 100) + '%' });
// 9 regions: x, y on the map screen (px), adjacency in REGION_EDGES. Region 0 is home, region 8 is the usurper king's capital.
// name / lord / letter / taunt are [Korean, English] pairs, resolved by L() below
const REGIONS = [
  { name: ['광기의 솥 성', 'Cauldron Keep'], lord: ['나 (미친 영주)', 'You (the Mad Lord)'], letter: ['나', 'Y'], tier: 0, rule: null, bonus: null, x: 70, y: 200,
    taunt: ['여기가 집이다. 솥은 늘 끓고 있다.', 'Home sweet home. The pot is always on.'] },
  { name: ['물렁 늪', 'Squelch Fen'], lord: ['늪지기 곰팡', 'Mildew the Fenkeeper'], letter: ['곰', 'M'], tier: 1, rule: 'harvest', bonus: { kind: 'gold', n: 2 }, x: 220, y: 95,
    taunt: ['우리 늪 사람들은 이미 반쯤 녹아 있어. 수고를 덜어 주지.', 'My bog folk are already half melted. I\'ll save you the trouble.'] },
  { name: ['보리 언덕', 'Barley Hills'], lord: ['농부왕 갈퀴', 'Rake the Farmer King'], letter: ['갈', 'R'], tier: 2, rule: 'hills', bonus: { kind: 'hp', n: 1 }, x: 220, y: 305,
    taunt: ['내 백성은 보리를 먹고 자랐다. 네 솥에 넣기엔 너무 고소하지.', 'My people were raised on barley. Far too tasty for your pot.'] },
  { name: ['마른 강', 'Dry River'], lord: ['가뭄귀족 바싹', 'Lord Parch'], letter: ['바', 'P'], tier: 3, rule: 'drought', bonus: { kind: 'card', n: 1 }, x: 390, y: 45,
    taunt: ['물이 없어도 괜찮다. 너는 사람으로 국을 끓이잖아.', 'Who needs water? You make soup out of people.'] },
  { name: ['잿불 마을', 'Embertown'], lord: ['방화범 그을음', 'Soot the Firebug'], letter: ['그', 'S'], tier: 3, rule: 'arson', bonus: { kind: 'vat', n: 0.1 }, x: 390, y: 200,
    taunt: ['집에 불을 지르면 솥에 들어갈 놈도 없겠지? 키킥.', 'Torch the houses and there\'s nobody left for your pot. Heh heh.'] },
  { name: ['금고 항구', 'Coffer Harbor'], lord: ['돈자루 백작', 'Count Moneybags'], letter: ['돈', 'C'], tier: 4, rule: 'rich', bonus: { kind: 'gold', n: 3 }, x: 390, y: 355,
    taunt: ['내 농노들은 비싸다. 녹이려면 값부터 치러.', 'My serfs don\'t come cheap. Want to melt them? Pay up first.'] },
  { name: ['돌벽 요새', 'Stonewall Fort'], lord: ['철벽 남작 바위', 'Baron Boulder'], letter: ['바', 'B'], tier: 5, rule: 'wall', bonus: { kind: 'hp', n: 1 }, x: 570, y: 115,
    taunt: ['내 솥은 무쇠다. 네 슬라임은 국물도 못 남길 거다.', 'My cauldron is cast iron. Your slimes won\'t even leave a broth.'] },
  { name: ['독버섯 숲', 'Toadstool Wood'], lord: ['버섯마녀 포자', 'Spora the Shroom Witch'], letter: ['포', 'W'], tier: 6, rule: 'harvest', bonus: { kind: 'card', n: 1 }, x: 570, y: 290,
    taunt: ['내 백성은 먹으면 환각이 와. 네 슬라임이 춤을 추게 될 거야.', 'Eat my people and you\'ll see things. Your slimes will dance.'] },
  { name: ['왕도', 'The Capital'], lord: ['찬탈왕 고름', 'Gorm the Usurper King'], letter: ['왕', 'K'], tier: 7, rule: 'wall', bonus: null, x: 750, y: 200, capital: true,
    taunt: ['솥은 원래 왕의 것이다. 네 백성까지 내가 끓여 주마.', 'Every cauldron belongs to the crown. I\'ll boil your people too.'] },
];
for (const g of REGIONS) for (const k of ['name', 'lord', 'letter', 'taunt']) g[k] = L(g[k][0], g[k][1]);
const REGION_EDGES = [[0, 1], [0, 2], [1, 3], [1, 4], [2, 4], [2, 5], [3, 6], [4, 6], [4, 7], [5, 7], [6, 8], [7, 8]];
const HOME_REGION = 0, CAPITAL_REGION = 8;
const STORY_INTRO = L([
  '이 땅 사람들은 배럭이 병사를 만드는 줄 안다.',
  '아니다. 배럭은 솥이다. 마을 사람을 넣고 푹 끓이면 말랑한 슬라임이 나온다.',
  '솥을 돌리는 건 당신, 미친 영주다. 집을 지을수록 마을 사람이 늘고, 마을 사람이 늘수록 솥이 바빠진다.',
  '이웃 영주들도 솥을 하나씩 끓이고 있다. 왕도의 찬탈왕 고름은 제일 큰 솥을 가졌다.',
  '모든 땅을 삼키고, 왕의 솥까지 당신의 국자로 저어라.',
], [
  'The folk of this land think the barracks makes soldiers.',
  'It doesn\'t. The barracks is a cauldron. Drop in villagers, let them simmer, and out come squishy slimes.',
  'You run the cauldron. You are the Mad Lord. More houses mean more villagers, and more villagers keep the pot busy.',
  'The neighboring lords each have a cauldron of their own. Gorm the Usurper King, up in the capital, has the biggest.',
  'Swallow every land, and stir the king\'s own pot with your ladle.',
]);
const STORY_WIN = L(['오늘 저녁은 이웃 마을이다. 간이 딱 맞았다.', '새 백성들이 환호한다. 아직 솥을 못 봐서 그렇다.', '영주의 성이 함락됐다. 영주는 솥에 들어가기 전에 유언을 남겼지만 아무도 듣지 않았다.'],
  ['Tonight\'s dinner: the village next door. Seasoned to perfection.', 'Your new subjects cheer. They haven\'t seen the cauldron yet.', 'The castle has fallen. Its lord gave a moving last speech on his way into the pot. Nobody listened.']);
const STORY_LOSE = L(['솥이 식었다. 남은 마을 사람들은 잠깐 행복했다.', '패배. 오늘은 당신 백성이 남의 솥에 들어간다.', '솥이 엎어졌다. 국물은 다음에 다시 우려내자.'],
  ['The cauldron has gone cold. The villagers enjoyed a brief moment of happiness.', 'Defeat. Tonight your people go into someone else\'s pot.', 'The cauldron tipped over. We\'ll make stock another day.']);
const STORY_ENDING = L([
  '찬탈왕 고름이 마지막 슬라임이 되어 솥 밖으로 기어 나왔다. 당신은 그를 다시 넣었다.',
  '이제 온 땅이 당신 것이다. 모든 집, 모든 마을 사람, 모든 솥.',
  '백성들은 당신을 왕이라 부른다. 아직은 솥이 몇 개인지 세지 않았다.',
  '끝. 아니, 솥은 계속 끓는다.',
], [
  'Gorm the Usurper King crawled out of the cauldron as the very last slime. You put him back in.',
  'The whole land is yours now. Every house, every villager, every cauldron.',
  'Your people call you king. They haven\'t counted the cauldrons yet.',
  'The end. No, wait. The cauldron keeps boiling.',
]);
