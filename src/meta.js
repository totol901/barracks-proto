'use strict';
// Save (localStorage), collection, pulls, levels, deck, upgrades, run rewards.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- save (localStorage, wrapped so a blocked storage never stops the game) ----------------
const SAVE_KEY = 'barracksProto.save.v1';
let storageOk = true, save;
function freshSave() {
  const owned = {};
  for (const c of START_CHARS) owned[c] = { lvl: 1, bt: 0 };
  return { v: 1, crystals: 0, owned, deck: START_CHARS.slice(), up: { power: 0, spawn: 0, vat: 0 }, maxTier: 1, cleared: [], runs: 0, map: { owned: [HOME_REGION], intro: false, ended: false }, unlock: 0, hints: [], tutorial: false, vets: [], exDanger: 1, exRuns: 0, lands: landsFresh() };
}
// fill in anything missing or broken, so old or hand-edited saves still load
function sanitizeSave(s) {
  const d = freshSave();
  if (!s || typeof s !== 'object') return d;
  const out = { ...d, crystals: Math.max(0, Math.floor(+s.crystals) || 0), runs: Math.max(0, +s.runs || 0),
                maxTier: Math.min(TIER_MAX, Math.max(1, Math.floor(+s.maxTier) || 1)), owned: {}, up: { ...d.up } };
  for (const [k, o] of Object.entries(s.owned || {})) if (CHARS[k] && o)
    out.owned[k] = { lvl: Math.min(LEVEL_MAX, Math.max(1, Math.floor(+o.lvl) || 1)), bt: Math.min(BT_MAX, Math.max(0, Math.floor(+o.bt) || 0)) };
  for (const c of START_CHARS) if (!out.owned[c]) out.owned[c] = { lvl: 1, bt: 0 };
  for (const k of Object.keys(UPGRADES)) out.up[k] = Math.min(UPGRADES[k].max, Math.max(0, Math.floor(+(s.up || {})[k]) || 0));
  out.cleared = Array.isArray(s.cleared) ? s.cleared.filter(t => t >= 1 && t <= TIER_MAX) : [];
  out.deck = (Array.isArray(s.deck) ? s.deck : []).filter((c, i, a) => out.owned[c] && a.indexOf(c) === i).slice(0, deckSlots(out));
  if (!out.deck.length) out.deck = START_CHARS.slice();
  // v0.16 conquest map: old saves get a fresh map (home only); bad region ids are dropped, home is always owned
  const m = s.map && typeof s.map === 'object' ? s.map : {};
  const ow = (Array.isArray(m.owned) ? m.owned : []).map(Number).filter((r, i, a) => Number.isInteger(r) && r > HOME_REGION && r < REGIONS.length && a.indexOf(r) === i);
  out.map = { owned: [HOME_REGION, ...ow.sort((a, b) => a - b)], intro: !!m.intro, ended: !!m.ended };
  // v0.19 progressive unlock: never below what the owned regions give (old saves that own 2+ lands see everything); seen hints
  out.unlock = Math.max(Math.min(UNLOCK_ALL, Math.max(0, Math.floor(+s.unlock) || 0)), Math.min(UNLOCK_ALL, ow.length));
  out.hints = (Array.isArray(s.hints) ? s.hints : []).filter((h, i, a) => HINT_IDS.includes(h) && a.indexOf(h) === i);
  out.tutorial = typeof s.tutorial === 'boolean' ? s.tutorial : (out.runs > 0 || ow.length > 0); // v0.20: pre-v0.20 saves (no field) already know the game; a stored value is kept as is
  // v0.31: 무쌍 모드 is shelved (the menu toggle is hidden), so a stored choice is not loaded; the code stays
  if (s.cards && typeof s.cards === 'object') { // v0.31.1 hero card deck: epiphanies, cards taken out, pending epiphanies, deck edits
    const ok = k => typeof DCARDS !== 'undefined' && !!DCARDS[k], c = s.cards, ups = {};
    for (const [k, a] of Object.entries(c.ups || {})) if (ok(k) && Array.isArray(a)) ups[k] = a.filter(i => i === 0 || i === 1).slice(0, 4);
    out.cards = { ups, off: (Array.isArray(c.off) ? c.off : []).filter(ok), pend: (Array.isArray(c.pend) ? c.pend : []).filter(ok), tok: Math.min(3, Math.max(0, Math.floor(+c.tok) || 0)), own: (Array.isArray(c.own) ? c.own : []).filter((k, i, a) => ok(k) && DCARDS[k].type === 'mutant' && a.indexOf(k) === i).slice(0, EX.ownMax) };
  }
  if (s.lastEv === 'mutiny' || s.lastEv === 'swap') out.lastEv = s.lastEv; // v0.33: the last battle event, so the next one differs
  exSanitize(out, s); // v0.34: veterans, danger level, an unfinished run
  if (s.calm === true) out.calm = true; // v0.25 reduce motion
  if (s.lang === 'en' || s.lang === 'ko') out.lang = s.lang; // v0.18 language choice (see src/i18n.js)
  return out;
}
function loadSave() {
  try { const raw = localStorage.getItem(SAVE_KEY); save = sanitizeSave(raw ? JSON.parse(raw) : null); }
  catch (e) { storageOk = false; save = freshSave(); }
}
function writeSave() {
  if (!storageOk) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { storageOk = false; }
}

const ownedCount = s => Object.keys((s || save).owned).length;
const deckSlots = s => Math.min(DECK_MAX_SLOTS, Math.max(DECK_MIN_SLOTS, ownedCount(s)));
const charLvl = c => save.owned[c] ? save.owned[c].lvl : 1;
const charBt = c => save.owned[c] ? save.owned[c].bt : 0;
const btRank = bt => BT_RANKS.filter(b => bt >= b).length; // 0..3
const levelMult = h => 1 + LEVEL_BONUS * ((h.lvl || 1) - 1);
const passiveVal = h => CHARS[h.char].vals[h.rank || 0];
const hasPassive = (h, kind) => h && h.isHero && CHARS[h.char] && CHARS[h.char].kind === kind;
const upVal = k => save.up[k];

// one pull: a new character joins (and the deck, if a slot is free); a duplicate raises breakthrough; maxed gives crystals back
function pullChar(c) {
  c = c || CHAR_KEYS[Math.floor(Math.random() * CHAR_KEYS.length)];
  const o = save.owned[c];
  let r;
  if (!o) {
    save.owned[c] = { lvl: 1, bt: 0 };
    if (save.deck.length < deckSlots()) save.deck.push(c);
    r = { c, kind: 'new' };
  } else if (o.bt < BT_MAX) {
    o.bt++;
    r = { c, kind: 'bt', bt: o.bt, unlock: BT_RANKS.includes(o.bt) };
  } else { save.crystals += BT_MAXED_REFUND; r = { c, kind: 'maxed' }; }
  return r;
}
function levelUp(c) {
  const o = save.owned[c];
  if (!o || o.lvl >= LEVEL_MAX || save.crystals < levelCost(o.lvl)) return false;
  save.crystals -= levelCost(o.lvl); o.lvl++; writeSave(); return true;
}
function buyUpgrade(k) {
  const u = UPGRADES[k], l = save.up[k];
  if (l >= u.max || save.crystals < u.cost[l]) return false;
  save.crystals -= u.cost[l]; save.up[k]++; writeSave(); return true;
}
// deck: toggle a character in or out; never empty, never over the slot count
function toggleDeck(c) {
  if (!save.owned[c]) return false;
  const i = save.deck.indexOf(c);
  if (i >= 0) { if (save.deck.length <= 1) return false; save.deck.splice(i, 1); }
  else { if (save.deck.length >= deckSlots()) return false; save.deck.push(c); }
  writeSave(); return true;
}
// player side values with upgrades
// v0.16: permanent bonuses of the conquered regions (sum of one kind over the owned regions)
const regionBonus = kind => (save && save.map ? save.map.owned : []).reduce((n, r) => n + (REGIONS[r] && REGIONS[r].bonus && REGIONS[r].bonus.kind === kind ? REGIONS[r].bonus.n : 0), 0);
const regionAdj = r => REGION_EDGES.filter(e => e.includes(r)).map(e => e[0] === r ? e[1] : e[0]);
const regionOwned = r => save.map.owned.includes(r);
const regionAttackable = r => !regionOwned(r) && regionAdj(r).some(regionOwned);
let runRule = null, runRegion = null; // the special rule and the map region of the current run (null: a plain tier run)
const ruleIs = k => runRule === k;
const playerSpawnPower = () => SPAWN_POWER + upVal('power') * UPGRADES.power.per + regionBonus('hp') / HP_PER_POWER;
const playerSpawnInterval = () => SPAWN_INTERVAL - upVal('spawn') * UPGRADES.spawn.per;
const playerVatHp = () => musou ? MUSOU_CAMP_HP : BARRACKS_HP * (1 + upVal('vat') * UPGRADES.vat.per + regionBonus('vat')) * (v17 && !tut ? VAT_HP_MULT : 1); // v0.29
const enemyVatHp = () => BARRACKS_HP * (ruleIs('wall') ? WALL_VAT_MULT : 1) * (v17 && !tut ? (musou ? MUSOU_ENEMY_VAT_MULT : VAT_HP_MULT) * enemyVatHpTier(runTier) : 1); // v0.29, v0.30
const upgradeValue = (k, l) => k === 'power' ? 'HP ' + (SPAWN_POWER + l * UPGRADES.power.per) * HP_PER_POWER
  : k === 'spawn' ? +(SPAWN_INTERVAL - l * UPGRADES.spawn.per).toFixed(1) + L('초', 's') : Math.round(BARRACKS_HP * (1 + l * UPGRADES.vat.per)) + ' HP';

// rewards for a finished run: crystals from tier, survival time, enemy vat damage and the win, then 3 pulls
function runRewards(win, progress, secs, tier) {
  const base = 20, timePart = Math.min(30, Math.floor(secs / 10)), prog = Math.round(60 * progress), winPart = win ? 40 : 0;
  return { base, timePart, prog, winPart, mult: tierCrystalMult(tier), crystals: Math.round((base + timePart + prog + winPart) * tierCrystalMult(tier)) };
}
let runTier = 1, lastResult = null;
function endRun(win) {
  if (tut) return tutEnd(win); // v0.20 tutorial: no rewards
  if (runRewarded) return lastResult;
  runRewarded = true;
  if (exLive()) return exFinish(win); // v0.34
  // the vats the enemy started with: damage dealt, a captured one counts in full
  const ev = barracks.filter(b => b.startSide === ENEMY);
  const progress = win ? 1 : ev.reduce((n, b) => n + (b.side === PLAYER ? 1 : (b.maxHp - Math.max(0, b.hp)) / b.maxHp), 0) / Math.max(1, ev.length);
  const rw = runRewards(win, progress, time, runTier);
  save.crystals += rw.crystals; save.runs++;
  const pulls = []; for (let i = 0; i < PULLS_PER_RUN; i++) pulls.push(pullChar());
  let unlocked = 0;
  if (win) {
    if (!save.cleared.includes(runTier)) save.cleared.push(runTier);
    if (runTier >= save.maxTier && runTier < TIER_MAX) { save.maxTier = runTier + 1; unlocked = save.maxTier; }
  }
  // v0.16 conquest: a win takes the region; a loss lets the enemy retake one of my regions next to it (never home)
  let conq = null, newStage = 0;
  if (runRegion !== null) {
    conq = { region: runRegion, win, lost: null, ending: false, line: (win ? STORY_WIN : STORY_LOSE)[Math.floor(Math.random() * 3)] };
    if (win) {
      if (!regionOwned(runRegion)) save.map.owned.push(runRegion);
      const was = save.unlock || 0; save.unlock = Math.max(was, Math.min(UNLOCK_ALL, was + 1)); // v0.19: each won land opens the next stage
      if (save.unlock > was) newStage = save.unlock;
      if (runRegion === CAPITAL_REGION) { conq.ending = true; save.map.ended = true; }
    } else {
      const near = regionAdj(runRegion).filter(r => r !== HOME_REGION && regionOwned(r));
      if (near.length) { conq.lost = near[Math.floor(Math.random() * near.length)]; save.map.owned = save.map.owned.filter(r => r !== conq.lost); }
    }
  }
  const epi = epiBank(win); // v0.31.1
  const chests = win ? winChests(pulls) : null; exJust = -1; // v0.34
  writeSave();
  lastResult = { win, tier: runTier, progress, time, rw, pulls, unlocked, conq, newStage, epi, chests };
  resultAt = rt + 1.2; // show the result screen a moment after the end
  return lastResult;
}
let runRewarded = false, resultAt = null;
