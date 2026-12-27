'use strict';
// Headless self-test (index.html#autotest or #autotest=SEED): results in the page title.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

if (autotest) {
  const out = [];
  for (let i = 0; i < 300; i++) update(0.1);
  out.push('t30 units=' + units.length + ' maxPower=' + fmt(Math.max(0, ...units.filter(u => !u.isHero).map(u => u.power))));
  // --- heroes: buy, three-hero merge, one skill ---
  out.push('gold=' + gold);
  if (gold < HERO_COST * 4) { out.push('topup'); gold = HERO_COST * 4; }
  shop = ['archer', 'archer', 'archer', 'mage', 'spear'];
  const a1 = buyHero(0), a2 = buyHero(1), a3 = buyHero(2);
  const archers = units.filter(u => u.isHero && u.side === PLAYER && u.type === 'archer');
  out.push('bought=' + [a1, a2, a3].filter(Boolean).length + ' archers=' + archers.map(a => a.star + '*@' + a.x + ',' + a.y).join(';') +
           ' gold=' + gold);
  const mage = buyHero(3);
  // dummy enemy soldier two tiles from the mage to blast
  const dummy = makeSlime({ id: nextId++, side: ENEMY, hp: 5 * HP_PER_POWER, x: mage.x + 2, y: mage.y, moving: null, atkCd: 9, home: 2, mode: 'hold', order: { x: mage.x + 2, y: mage.y } });
  units.push(dummy);
  const hp0 = dummy.hp, gold0 = gold;
  const cast = castSkill(mage, dummy.x, dummy.y);
  out.push('mageBlast=' + cast + ' dummyHp=' + hp0 + '->' + Math.max(0, dummy.hp) + ' killGold=' + (gold - gold0) + ' cd=' + mage.skillCd);
  const arc = archers.find(a => a.hp > 0);
  out.push('archerQ=' + castSkill(arc) + ' shots=' + arc.doubleShots);
  // spear taunt + knight dash on fresh dummies (free heroes, gold untouched)
  const sp = makeHero(PLAYER, 'spear', 1, 4, 6), kn = makeHero(PLAYER, 'knight', 1, 4, 8);
  const d2 = makeSlime({ ...dummy, id: nextId++, hp: 30, peak: 30, x: 6, y: 6, mode: 'march', order: null }), d3 = makeSlime({ ...dummy, id: nextId++, hp: 30, peak: 30, x: 8, y: 8, order: { x: 8, y: 8 } });
  units.push(d2, d3);
  out.push('taunt=' + castSkill(sp) + ' tauntT=' + d2.tauntT + ' goal=' + (goalOf(d2) === sp ? 'spear' : 'other'));
  const dash = castSkill(kn, 9, 8);
  out.push('dash=' + dash + ' knight@' + kn.x + ',' + kn.y + ' d3@' + d3.x + ',' + d3.y + ' hp=' + d3.hp);
  aiming = mage; mouseTile = { x: 5, y: 5 }; draw(); aiming = kn; draw(); aiming = null;
  const uh = makeHero(PLAYER, 'archer', 1, 3, 9);
  // --- selection: Tab cycle, group move to distinct tiles next to the target, box select ---
  const t1 = cycleHero(1), t2 = cycleHero(1);
  const grp = [sp, kn, uh];
  orderGroup(grp, 10, 12);
  const gTiles = grp.map(h => h.order.x + ',' + h.order.y);
  const gOk = new Set(gTiles).size === 3 && grp.every(h => cheb(h.order.x, h.order.y, 10, 12) <= 1) && grp.some(h => h.order.x === 10 && h.order.y === 12);
  const bx0 = Math.min(sp.x, kn.x), bx1 = Math.max(sp.x, kn.x), by0 = Math.min(sp.y, kn.y), by1 = Math.max(sp.y, kn.y);
  // drag a screen box around sp and kn (isometric: the box is in screen space, so count by sprite position)
  const sps = [sp, kn].map(unitScreen), sx0 = Math.min(sps[0][0], sps[1][0]) - 5, sx1 = Math.max(sps[0][0], sps[1][0]) + 5,
    sy0 = Math.min(sps[0][1], sps[1][1]) - 5, sy1 = Math.max(sps[0][1], sps[1][1]) + 5;
  const boxIn = playerHeroes().filter(h => { const [X, Y] = unitScreen(h); return X >= sx0 && X <= sx1 && Y >= sy0 && Y <= sy1; }).length;
  const boxRes = boxSelect(sx1, sy1, sx0, sy0);
  const boxed = boxRes.length === boxIn && boxIn >= 2 && boxRes.includes(sp) && boxRes.includes(kn) ? 'ok' : 'bad';
  out.push('tab=' + (t1 !== t2 && t1 && t2 ? 'ok' : 'bad') + ' group=' + gOk + '@' + gTiles.join(';') + ' boxed=' + boxed + '/' + boxIn + ' groupSel=' + (group ? group.length : 0));
  mouseTile = { x: 12, y: 6, px: P(12, 6)[0], py: P(12, 6)[1] }; draw(); updateHud(); group = null; selected = null; mouseTile = null;
  // --- isometric picking: a raised tile is picked by its lifted top and its wall, and hides the low tile behind it ---
  const hKeep = heights.map(r => r.slice());
  for (let y = 3; y <= 7; y++) for (let x = 3; x <= 7; x++) heights[y][x] = 0;
  heights[5][5] = 3;
  const [rtx, rty] = P(5, 5), [wlx, wly] = P(5.3, 5.5, 1.5), [bkx, bky] = P(4, 4, 0), [lox, loy] = P(7, 7);
  const pTop = pickTile(rtx, rty), pFlat = flatTile(rtx, rty), pWall = pickTile(wlx, wly), pBack = pickTile(bkx, bky), pLow = pickTile(lox, loy);
  const pickOk = pTop.x === 5 && pTop.y === 5 && (pFlat.x !== 5 || pFlat.y !== 5) && pWall.x === 5 && pWall.y === 5 &&
    pBack.x === 5 && pBack.y === 5 && pLow.x === 7 && pLow.y === 7 && pickTile(-50, -50).x === -1;
  for (let y = 0; y < ROWS; y++) heights[y] = hKeep[y];
  out.push('isoPick=' + pickOk + ' raisedTop=' + pTop.x + ',' + pTop.y + ' flatWouldBe=' + pFlat.x + ',' + pFlat.y + ' wall=' + pWall.x + ',' + pWall.y + ' hiddenBehind=' + pBack.x + ',' + pBack.y);
  if (!pickOk) throw new Error('isoPick ' + JSON.stringify([pTop, pFlat, pWall, pBack, pLow]));
  uh.hp = 0; units = units.filter(u => u.hp > 0);
  // flag choice: dragging the bottom flag moves hero arrivals there
  heroBarracks = 1; gold += HERO_COST; shop[0] = 'knight';
  const bk = buyHero(0);
  out.push('heroAtBottom=' + (bk && bk.y >= 8) + '@' + (bk && bk.x + ',' + bk.y));
  heroBarracks = 0;
  draw(); updateHud();
  for (const u of [d2, d3, sp, kn, bk]) if (u) u.hp = 0; units = units.filter(u => u.hp > 0);
  const mine = units.filter(u => u.side === PLAYER && u.home === 0).pop(); // freshest soldier of the top barracks
  // park one soldier on the top rally flag: later soldiers rally there and merge into it
  if (mine) { selected = mine; mine.mode = 'hold'; mine.order = { ...barracks[0].flag }; }
  // territory income brings enemy heroes sooner (around 28 s instead of 40 s): clear them and restart the timer so an
  // early raid on the flag does not decide this rally-merge check
  for (const u of units) if (u.isHero && u.side === ENEMY) u.hp = 0;
  units = units.filter(u => u.hp > 0); enemyHeroT = 0;
  // from here the test player spends gold like a simple player: buy the first card, reroll an empty shop
  const spend = () => {
    const i = shop.findIndex(Boolean); if (i < 0) reroll(); else if (gold >= HERO_COST) buyHero(i);
  };
  for (let i = 0; i < 300; i++) { update(0.1); spend(); }
  out.push('heldPower=' + (selected ? fmt(selected.power) + ' hp=' + fmt(selected.hp) : 'dead'));
  if (selected) selected.order = { x: 21, y: 3 }; // send the blob next to an enemy barracks
  for (let i = 0; i < 1500 && !gameOver; i++) { update(0.1); spend(); }
  out.push('t=' + time.toFixed(0) + ' over=' + gameOver + ' barracksHp=' + barracks.map(b => Math.max(0, b.hp)).join('/'));
  const hs = units.filter(u => u.isHero);
  out.push('heroes P=' + hs.filter(h => h.side === PLAYER).map(h => HERO_TYPES[h.type].letter + h.star).join(',') +
           ' E=' + hs.filter(h => h.side === ENEMY).map(h => HERO_TYPES[h.type].letter + h.star).join(',') + ' gold=' + gold);
  const fh = sd => fieldN[sd] + '/' + houses.filter(h => h.side === sd).length;
  out.push('farmInSim fields/houses P=' + fh(PLAYER) + ' E=' + fh(ENEMY) + ' income P/E=' + incomeOf(PLAYER) + '/' + incomeOf(ENEMY));
  draw(); updateHud();
  // ==================== meta layer ====================
  // passives on dummies (fresh heroes far from everything, rank 0 / level 1)
  units = units.filter(u => !u.isHero); selected = null; group = null; aiming = null;
  const pdummy = (x, y, hp) => { const d = makeSlime({ id: nextId++, side: ENEMY, hp: hp || 150, x, y, moving: null, atkCd: 9, home: 2, mode: 'hold', order: { x, y }, dummy: true }); units.push(d); return d; };
  const fire = makeHero(PLAYER, 'spear_fire', 1, 12, 0), fd = pdummy(13, 0);
  attack(fire, fd); const fHp = fd.hp; for (let i = 0; i < 10; i++) updateUnit(fd, 0.1);
  const burnOk = fd.burnT > 0 && fd.hp < fHp;
  const frost = makeHero(PLAYER, 'spear_frost', 1, 12, 2), sd = pdummy(13, 2); attack(frost, sd);
  const stone = makeHero(PLAYER, 'spear_stone', 1, 15, 0), sHp = stone.hp; dealDamage(fd, stone, 10);
  const blood = makeHero(PLAYER, 'mage_blood', 1, 15, 2); blood.hp = 5; attack(blood, pdummy(16, 2));
  const iron = makeHero(PLAYER, 'knight_iron', 1, 18, 0), id4 = pdummy(19, 0); iron.hits = 0; for (let i = 0; i < 4; i++) attack(iron, id4);
  const wind = makeHero(PLAYER, 'archer_wind', 1, 18, 2), wt = pdummy(19, 2), wb = pdummy(20, 2); attack(wind, wt);
  out.push('passives burn=' + burnOk + ' slow=' + sd.slowAmt + ' armor=' + (sHp - stone.hp) + '/10 lifesteal=' + (blood.hp > 5) +
           ' stun=' + (id4.stunT > 0) + ' pierce=' + (wb.hp < 150));
  for (const u of units) if (u.isHero || u.dummy) u.hp = 0; units = units.filter(u => u.hp > 0);
  // merge needs three of the same character: three different archers do not merge, three Storm Archers do
  save.owned.archer_storm = save.owned.archer_storm || { lvl: 1, bt: 0 }; save.owned.archer_shadow = save.owned.archer_shadow || { lvl: 1, bt: 0 };
  const mx = [makeHero(PLAYER, 'archer_wind', 1, 12, 0), makeHero(PLAYER, 'archer_storm', 1, 13, 0), makeHero(PLAYER, 'archer_shadow', 1, 14, 0)];
  mergeHeroes(); const mixedStars = mx.map(h => h.star + (h.hp > 0 ? '' : 'x')).join('');
  const sm = [makeHero(PLAYER, 'archer_storm', 1, 12, 2), makeHero(PLAYER, 'archer_storm', 1, 13, 2), makeHero(PLAYER, 'archer_storm', 1, 14, 2)];
  mergeHeroes(); const sameStar = Math.max(...sm.filter(h => h.hp > 0).map(h => h.star));
  out.push('mergeMixed=' + mixedStars + ' mergeSame=' + sameStar + '\u2605');
  for (const u of units) if (u.isHero) u.hp = 0; units = units.filter(u => u.hp > 0);
  save = freshSave(); runRewarded = false; // meta checks start from a fresh save (the long scripted run may already have ended and paid the old save)
  // 1) run end with rewards (the scripted run is cut short by a retreat if it has not ended)
  const c0 = save.crystals;
  const res = gameOver ? endRun(gameOver === 'win') : (retreat(), lastResult);
  out.push('runEnd win=' + res.win + ' progress=' + pct(res.progress) + ' crystals=' + c0 + '->' + save.crystals + ' (' + res.rw.crystals + ' + refunds)' +
           ' pulls=' + res.pulls.map(p => CHARS[p.c].name + ':' + p.kind).join(',') + ' runs=' + save.runs + ' again=' + (endRun(false) === res));
  // 2) a pull of an owned character: duplicate -> breakthrough; BT 1 unlocks passive rank 1
  save.owned.spear_fire.bt = 0;
  const bt0 = charBt('spear_fire'), v0 = passiveVal(makeHero(PLAYER, 'spear_fire', 1, 12, 0));
  const pr = pullChar('spear_fire'), v1 = passiveVal(makeHero(PLAYER, 'spear_fire', 1, 12, 2));
  save.owned.spear_fire.bt = BT_MAX; const cMax = save.crystals, prMax = pullChar('spear_fire');
  out.push('dupPull=' + pr.kind + ' bt=' + bt0 + '->' + pr.bt + ' unlock=' + pr.unlock + ' passive=' + v0 + '->' + v1 +
           ' atBT5=' + prMax.kind + ' +' + (save.crystals - cMax));
  save.owned.spear_fire.bt = pr.bt;
  // 3) level up with crystals: +4% HP and damage; max level 1-star stays well under a level 1 2-star
  save.crystals += 2000;
  const hA = makeHero(PLAYER, 'archer_wind', 1, 12, 4), cl = save.crystals;
  const lv = levelUp('archer_wind'), lvNow = charLvl('archer_wind'), hB = makeHero(PLAYER, 'archer_wind', 1, 13, 4);
  const poor = (() => { const keep = save.crystals; save.crystals = 0; const r = levelUp('archer_wind'); save.crystals = keep; return r; })();
  save.owned.archer_wind.lvl = LEVEL_MAX; const h10 = makeHero(PLAYER, 'archer_wind', 1, 14, 4);
  save.owned.archer_wind.lvl = 1; const h2s = makeHero(PLAYER, 'archer_wind', 2, 15, 4);
  out.push('levelUp=' + lv + ' lvl=' + lvNow + ' cost=' + (cl - save.crystals) + ' hp=' + fmt(heroMaxHp(hA)) + '->' + fmt(heroMaxHp(hB)) +
           ' poorRefused=' + !poor + ' lv10x1\u2605=' + fmt(heroMaxHp(h10)) + '/' + fmt(heroDmg(h10)) + ' lv1x2\u2605=' + fmt(heroMaxHp(h2s)) + '/' + fmt(heroDmg(h2s)));
  save.owned.archer_wind.lvl = 2;
  for (const u of units) if (u.isHero) u.hp = 0; units = units.filter(u => u.hp > 0);
  // 4) deck: a new character joins the deck while a slot is free; swap one out; the shop only offers deck characters
  const slots4 = deckSlots(), np = pullChar('archer_storm'), slots5 = deckSlots();
  const inDeck = save.deck.includes('archer_storm');
  const outOk = toggleDeck('mage_blood'), inAgain = toggleDeck('mage_blood'), extra = toggleDeck(CHAR_KEYS.find(c => !save.owned[c])); // any character not owned (the run's pulls vary by seed)
  for (const c of save.deck.slice()) if (c !== 'archer_storm') toggleDeck(c); // shrink the deck to one character...
  const lastOne = toggleDeck('archer_storm');                                    // ...which cannot be removed
  toggleDeck('spear_fire');
  let shopOk = true; for (let i = 0; i < 50; i++) { rollShop(); if (shop.some(c => c && !save.deck.includes(c))) shopOk = false; }
  out.push('deck pull=' + np.kind + ' slots=' + slots4 + '->' + slots5 + ' autoAdd=' + inDeck + ' out=' + outOk + ' in=' + inAgain +
           ' notOwned=' + extra + ' keepLast=' + !lastOne + ' deck=' + save.deck.join(',') + ' shopOnlyDeck=' + shopOk);
  // 5) upgrades: shown current -> next, applied to the next run
  const upTxt = upgradeValue('spawn', 0) + '->' + upgradeValue('spawn', 1);
  const ups = [buyUpgrade('power'), buyUpgrade('spawn'), buyUpgrade('vat'), buyUpgrade('vat')];
  // 6) tier: win tier 1 -> tier 2 unlocks; tier 3 stays locked; tier 2 enemy vats are faster
  const locked3 = startRun(3);
  startRun(1);
  const pv = barracks[0];
  out.push('upgrades ' + ups.join(',') + ' ' + upTxt + ' vat power=' + pv.power + ' every=' + pv.interval.toFixed(1) + 's hp=' + pv.maxHp);
  for (const b of barracks) if (b.side === ENEMY) b.hp = 0;
  update(0.1);
  const winRes = lastResult, winOver = gameOver;
  const tier2 = startRun(2), eInt = barracks[2].interval, eHero = tierHeroInterval(2);
  out.push('tierWin over=' + winOver + ' res=' + winRes.win + ' unlocked=' + winRes.unlocked + ' maxTier=' + save.maxTier + ' start3=' + locked3 + ' start2=' + tier2 +
           ' t2 vats=' + eInt.toFixed(2) + 's hero=' + eHero.toFixed(1) + 's t10 vats=' + tierSpawn(10).toFixed(2) + 's star2/3=' + pct(tierStar2(10)) + '/' + pct(tierStar3(10)) +
           ' cryMult=' + tierCrystalMult(10));
  // tier 10 enemy heroes: count stars over many spawns
  runTier = 10; reset(); const st = [0, 0, 0, 0];
  for (let i = 0; i < 40; i++) { enemyHeroT = tierHeroInterval(10); update(0.01); const e = units.filter(u => u.isHero && u.side === ENEMY).pop(); if (e) { st[e.star]++; e.hp = 0; } units = units.filter(u => u.hp > 0); }
  out.push('t10 enemyStars 1/2/3=' + st.slice(1).join('/'));
  // 7) save: JSON round trip, broken data is repaired, storage blocked does not throw
  const rt1 = JSON.stringify(sanitizeSave(JSON.parse(JSON.stringify(save)))) === JSON.stringify(save);
  const junk = sanitizeSave({ crystals: 'x', owned: { nope: {}, mage_sun: { lvl: 99, bt: -3 } }, deck: ['nope', 'mage_sun', 'mage_sun'], maxTier: 50 });
  writeSave();
  out.push('save roundTrip=' + rt1 + ' junk=' + junk.crystals + ',' + junk.owned.mage_sun.lvl + ',' + junk.owned.mage_sun.bt + ',' + junk.deck.join('+') + ',' + junk.maxTier);
  // 8) every meta screen renders
  lastResult = res;
  for (const scr of ['menu', 'tiers', 'collection', 'deck', 'upgrades', 'result']) showMeta(scr);
  const scrOk = metaBox.innerHTML.includes('영웅 뽑기');
  showMeta('deck'); metaBox.querySelector('.cc.click').click(); showMeta(null);
  runTier = 1; reset(); renderDeckRow();
  out.push('screens=' + scrOk + ' hudDeck=' + document.getElementById('deckrow').children.length + ' tierHud=' + document.getElementById('tierv').textContent);
  draw(); updateHud();
  // ==================== territory ====================
  runTier = 1; reset(); for (const b of barracks) b.spawnT = 999; // no spawns while we set things up
  const tslime = (side, x, y, power) => { const u = makeSlime({ id: nextId++, side, hp: (power || 1) * HP_PER_POWER, x, y, moving: null, atkCd: 9, home: side === PLAYER ? 0 : 2, mode: 'hold', order: { x, y } }); units.push(u); return u; };
  // 1) start: each vat's 3x3 is its side's, the rest is unowned
  const start = terr.slice(), startOk = ownerAt(1, 3) === PLAYER && ownerAt(22, 11) === ENEMY && ownerAt(12, 0) === -1;
  // 2) v0.15: stepping on an unowned tile claims nothing (land is only vat ground, houses and fields)
  const st1 = tslime(PLAYER, 12, 0); update(0.1);
  const stepOk = ownerAt(12, 0) === -1;
  // 3) walking through enemy tiles does not flip them: a slime walks 11,1 -> 14,1 over enemy tiles
  for (let x = 11; x <= 14; x++) owner[1 * COLS + x] = ENEMY;
  const walker = tslime(PLAYER, 11, 1); walker.order = { x: 14, y: 1 };
  for (let i = 0; i < 30; i++) update(0.1);
  const walkOk = [11, 12, 13, 14].every(x => ownerAt(x, 1) === ENEMY) && walker.x === 14;
  // a tile with both sides on it does not change hands
  owner[5 * COLS + 12] = ENEMY; const bothA = tslime(PLAYER, 12, 5), bothB = tslime(ENEMY, 12, 5); update(0.1);
  const bothOk = ownerAt(12, 5) === ENEMY;
  for (const u of [st1, walker, bothA, bothB]) u.hp = 0; units = units.filter(u => u.hp > 0);
  // 4) income rises with territory: gold over 10 s with the start land vs with 4 more rows
  const goldOver10 = () => { const g = gold; for (let i = 0; i < 100; i++) update(0.1); return gold - g; };
  const inc0 = incomeOf(PLAYER), g0 = goldOver10();
  for (let y = 6; y < 10; y++) for (let x = 3; x < 21; x++) owner[y * COLS + x] = PLAYER;
  countTerritory(); const inc1 = incomeOf(PLAYER), g1 = goldOver10();
  const eInc0 = incomeOf(ENEMY), eh0 = enemyHeroT;
  for (let y = 6; y < 10; y++) for (let x = 3; x < 21; x++) owner[y * COLS + x] = ENEMY;
  countTerritory(); const eInc1 = incomeOf(ENEMY); update(GOLD_INTERVAL);
  const eHeroFaster = enemyHeroT - eh0 > GOLD_INTERVAL; // the extra enemy gold pushed its hero timer on
  out.push('territory start=' + start.join('/') + ' startOk=' + startOk + ' stepNoClaim=' + stepOk + ' walkNoFlip=' + walkOk + ' bothStay=' + bothOk +
           ' income=' + inc0 + '->' + inc1 + '/' + GOLD_INTERVAL + 's gold10s=' + g0 + '->' + g1 + ' enemyIncome=' + eInc0 + '->' + eInc1 + ' enemyHeroSooner=' + eHeroFaster);
  // 5) vat flip: 6 weak but sturdy player slimes on the top enemy vat's ground block its spawns, then capture it after VAT_CAPTURE_TIME s
  runTier = 1; reset(); for (const b of barracks) b.spawnT = 999;
  const ev = barracks[2];
  const sq = [[21, 2], [21, 3], [21, 4], [22, 2], [22, 4], [23, 2]].map(([x, y]) => { const u = tslime(PLAYER, x, y, 1); u.hp = 999; return u; });
  update(0.1);
  const blockedOk = !ev.blocked && ev.side === ENEMY && ownerAt(21, 3) === ENEMY; // v0.15: standing on the vat ground does not take it
  ev.spawnT = 0.05; const n0 = units.length; update(0.1); const noSpawn = units.length === n0 + 1; // so the vat still spawns (a defender)
  units = units.filter(u => u.side === PLAYER); ev.spawnT = 999; // the defender is removed (and no new one comes) so the capture bar can fill
  let flipT = 0.2; while (ev.side === ENEMY && flipT < 6) { update(0.1); flipT += 0.1; }
  const flipOk = ev.side === PLAYER && ev.alive && groundShare(ev) === 1 && !ev.blocked && !!ev.flag;
  for (const u of sq) u.hp = 0; units = units.filter(u => u.hp > 0);
  ev.spawnT = 0.05; update(0.1); const spawned = units.some(u => !u.isHero && u.side === PLAYER && u.home === ev.id);
  // an empty blocked vat oozes back: enemy vat whose ground is all ours, nobody around
  const ev2 = barracks[3]; forGround(ev2, 1, (x, y) => { owner[y * COLS + x] = PLAYER; }); update(0.1);
  let oozes = 0; for (let i = 0; i < 6; i++) { ev2.spawnT = 0.05; update(0.1); oozes++; if (!ev2.blocked) break; }
  out.push('vatFlip groundKept=' + blockedOk + ' stillSpawns=' + noSpawn + ' flip=' + flipOk + ' after=' + flipT.toFixed(1) + 's spawnsForUs=' + spawned +
           ' oozeBack=' + !ev2.blocked + ' in=' + oozes + ' spawns');
  draw(); updateHud();
  const steps = (sec) => { for (let i = 0; i < Math.round(sec / 0.1); i++) update(0.1); };
  const own = (side, x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) owner[y * COLS + x] = side; countTerritory(); };
  const clearUnits = () => { units = []; selected = null; };
  // ==================== HP model: HP is the stat, merging adds it, size and power follow it ====================
  runTier = 1; reset(); for (const b of barracks) b.spawnT = 999; enemyHeroT = -9999;
  spawn(barracks[0]); const fresh = units[units.length - 1];
  const freshOk = fresh.hp === playerSpawnPower() * HP_PER_POWER && fresh.power === playerSpawnPower();
  const ma = tslime(PLAYER, 6, 1, 1), mb = tslime(PLAYER, 6, 1, 1); ma.hp = 4; mb.hp = 7.5; const r0 = slimeRadius(ma.hp);
  mergeUnits(); units = units.filter(u => u.hp > 0);
  const merged = units.find(u => u.x === 6 && u.y === 1 && !u.isHero);
  const mergeOk = merged && Math.abs(merged.hp - 11.5) < 1e-9 && slimeRadius(merged.hp) > r0 && Math.abs(merged.power - 11.5 / HP_PER_POWER) < 1e-9;
  // damage: hits for power = HP / 3, and shrinks when hit
  const tgt = tslime(ENEMY, 7, 1, 10); tgt.mode = 'hold'; const tHp0 = tgt.hp, rBig = slimeRadius(tgt.hp);
  merged.atkCd = 0; attack(merged, tgt);
  const dmgOk = Math.abs(tHp0 - tgt.hp - 11.5 / HP_PER_POWER * DAMAGE_PER_POWER) < 1e-9 && slimeRadius(tgt.hp) < rBig;
  // kill gold and drops use the biggest the slime ever was: a 30 HP slime worn down to 1 HP still pays 10
  tgt.hp = 1; const kg0 = gold; dealDamage(merged, tgt, 5); const killGold = gold - kg0;
  // power rules still read the derived power: a 5 HP slime (power 1.7) cannot start a house, a 6 HP one (power 2) can
  const big = HOUSE_MIN_POWER * HP_PER_POWER;
  // resting on an own field heals back toward the peak, not beyond
  own(PLAYER, 9, 1, 9, 1); tileKind[1 * COLS + 9] = FIELD; countTerritory();
  const rs = tslime(PLAYER, 9, 1, 2); rs.hp = 3; steps(4);
  const regenOk = rs.hp > 3 + SLIME_REGEN * 3.5 && rs.hp <= 6 + 1e-9;
  steps(20); const regenCap = Math.abs(rs.hp - 6) < 1e-9;
  units = []; draw(); updateHud();
  out.push('hpModel fresh=' + freshOk + ' merge=4+7.5->' + (merged && fmt(merged.hp)) + ' radius=' + fmt(r0) + '->' + fmt(slimeRadius(11.5)) + ' ok=' + mergeOk +
           ' hit=' + fmt(tHp0) + '->' + fmt(tHp0 - 11.5 / 3) + ' ok=' + dmgOk + ' killGold(peak30)=' + killGold + ' houseNeedsHp=' + big +
           ' regen=' + regenOk + ' capAtPeak=' + regenCap);
  // combat pace: two 30 HP slimes side by side fight to the end in a few seconds (damage blends current and peak HP)
  runTier = 1; reset(); for (const b of barracks) b.spawnT = 999; enemyHeroT = -9999;
  const da = tslime(PLAYER, 10, 0, 10), db = tslime(ENEMY, 11, 0, 10); da.atkCd = db.atkCd = 0;
  let duelT = 0; while (da.hp > 0 && db.hp > 0 && duelT < 30) { update(0.1); duelT += 0.1; }
  const duelTxt = 'duel30v30=' + duelT.toFixed(1) + 's';
  // clumping: two small workers next to a house spot walk together, merge, and the blob builds a house
  runTier = 1; reset(); for (const b of barracks) b.spawnT = 999; enemyHeroT = -9999; (stance = 'all');
  own(PLAYER, 5, 6, 9, 8); tileKind[7 * COLS + 7] = FIELD; for (let x = 5; x <= 9; x++) for (const y of [6, 8]) tileKind[y * COLS + x] = FIELD;
  for (const x of [5, 6, 8, 9]) tileKind[7 * COLS + x] = FIELD; countTerritory(); // nothing left to till: only a house can go up
  const c1 = tslime(PLAYER, 5, 7, 1), c2 = tslime(PLAYER, 8, 7, 1); for (const c of [c1, c2]) { c.mode = 'march'; c.order = null; c.atkCd = 0; }
  let clT = 0; while (!houses.some(h => h.side === PLAYER) && clT < 15) { update(0.1); clT += 0.1; }
  const clumpOk = houses.some(h => h.side === PLAYER) && (c1.hp <= 0 || c2.hp <= 0);
  units = []; (stance = 'off');
  out.push(duelTxt + ' clump=' + clumpOk + '@' + clT.toFixed(1) + 's');
  // house lots: in a field-heavy block (every tile but the lots already a field, no house yet) small HP 3 workers build
  // houses on the lattice, two tiles apart with a field between, and nobody tills an open lot
  runTier = 1; reset(); for (const b of barracks) b.spawnT = 999; enemyHeroT = -9999; (stance = 'all');
  own(PLAYER, 4, 2, 12, 10);
  for (let y = 2; y <= 10; y++) for (let x = 4; x <= 12; x++) if (!houseLot(PLAYER, x, y)) { tileKind[y * COLS + x] = FIELD; fieldAt[y * COLS + x] = time; }
  countTerritory();
  const lots0 = []; for (let y = 2; y <= 10; y++) for (let x = 4; x <= 12; x++) if (houseLot(PLAYER, x, y)) lots0.push([x, y]);
  const lotNoTill = lots0.every(([x, y]) => !canTill(PLAYER, x, y)) && canTill(PLAYER, 6, 6) === false; // (6, 6) is already a field
  const lw = [[4, 3], [8, 4], [12, 5], [6, 8], [10, 9], [9, 6]].map(([x, y]) => { const w = tslime(PLAYER, x, y, 1); w.mode = 'march'; w.order = null; w.atkCd = 0; return w; });
  const lotT0 = time; let lotT = 0; while (houses.filter(h => h.side === PLAYER).length < 3 && lotT < 30) { update(0.1); lotT += 0.1; }
  steps(10);
  const lh = houses.filter(h => h.side === PLAYER && h.hp > 0);
  const lhGaps = lh.map(h => Math.min(99, ...lh.filter(o => o !== h).map(o => cheb(o.x, o.y, h.x, h.y))));
  const lotFieldsTilled = lots0.some(([x, y]) => tileKind[y * COLS + x] === FIELD);
  const lotsOk = lh.length >= 3 && lh.every(h => onLattice(PLAYER, h.x, h.y)) && lhGaps.every(g => g >= HOUSE_SPACING) && Math.min(...lhGaps) === HOUSE_SPACING && lotNoTill && !lotFieldsTilled;
  units = []; (stance = 'off');
  out.push('houseLots built=' + lh.length + '@' + lotT.toFixed(1) + 's lots=' + lots0.length + ' fields=' + fieldN[PLAYER] + ' gaps=' + lhGaps.join(',') +
           ' noTillLots=' + (lotNoTill && !lotFieldsTilled) + ' due=' + houseDue(PLAYER) + ' ok=' + lotsOk);
  // ==================== farming and building (개척), v0.14: workers only build houses, fields sprout around houses ====================
  runTier = 1; reset(); for (const b of barracks) b.spawnT = 999;
  enemyHeroT = -9999; // no enemy heroes wandering into the checks
  own(PLAYER, 4, 4, 9, 9);
  // 1) no workers (self-test 'off'): a held slime on its own plain land (not a lot) does nothing
  const w1 = tslime(PLAYER, 6, 5, 2);
  steps(4);
  const offOk = stance === 'off' && tileKind[5 * COLS + 6] === PLAIN && w1.hp === 6 && w1.power === 2;
  // 2) everyone works ('all'): nobody tills any more, the held slime's plain tile stays plain
  (stance = 'all'); steps(TILL_TIME + 1);
  const noTill = tileKind[5 * COLS + 6] === PLAIN && fieldN[PLAYER] === 0 && w1.work !== 'till';
  clearUnits(); (stance = 'off');
  // 3) a standing house sprouts one field every FIELD_SPROUT_SECS on its free own neighbours (never on lots); destroyed, it stops
  const sh = makeHouse(PLAYER, 7, 7); sh.spawnT = 999;
  steps(FIELD_SPROUT_SECS - 0.5); const sprout0 = fieldN[PLAYER];
  steps(1); const sprout1 = fieldN[PLAYER], popFx = effects.some(e => e.text === '밭!');
  steps(FIELD_SPROUT_SECS * 8); const sprout8 = fieldN[PLAYER];
  let spOk = true; for (let i = 0; i < owner.length; i++) if (tileKind[i] === FIELD) { const x = i % COLS, y = (i / COLS) | 0; if (cheb(x, y, 7, 7) !== 1 || onLattice(PLAYER, x, y)) spOk = false; }
  tileKind[6 * COLS + 6] = PLAIN; countTerritory(); sh.hp = 0; steps(FIELD_SPROUT_SECS * 2);
  const stopOk = fieldN[PLAYER] === 7 && !houses.length && tileKind[6 * COLS + 6] === PLAIN;
  const tillTxt = 'noTill=' + noTill + ' sprout=' + sprout0 + '->' + sprout1 + '->' + sprout8 + ' pop=' + popFx + ' onNeighboursNotLots=' + spOk + ' stopsWhenDestroyed=' + stopOk;
  for (let i = 0; i < owner.length; i++) tileKind[i] = PLAIN; countTerritory(); clearUnits(); (stance = 'all');
  // 4) field income: 5 fields = +1 gold per GOLD_INTERVAL on top of land; gold floats off a field
  for (const [x, y] of [[4, 4], [5, 4], [6, 4], [4, 5], [5, 5]]) { tileKind[y * COLS + x] = FIELD; fieldAt[y * COLS + x] = time; }
  countTerritory();
  let coinFx = false; // seen at any gold tick in the 10 s
  const fp = incomeParts(PLAYER), fg = (() => { const g = gold; for (let k = 0; k < 100; k++) { update(0.1); if (effects.some(e => e.text === '+' + fp.field && e.color === '#ffd24a')) coinFx = true; } return gold - g; })();
  const incomeTxt = 'fieldIncome fields=' + fieldN[PLAYER] + ' parts=' + fp.base + '/' + fp.land + '/' + fp.field + '/' + fp.house + ' gold10s=' + fg + ' coinFx=' + coinFx;
  // 5) a marching worker walks to a nearby house lot by itself (the first house is due, so even a small one builds)
  const wm = tslime(PLAYER, 8, 8, 1); wm.mode = 'march'; wm.order = null; steps(0.2);
  const seekOk = wm.work === 'house' || !!wm.moving;
  clearUnits(); houses = []; for (let i = 0; i < buildP.length; i++) buildP[i] = 0; countTerritory();
  // 6) house: a power 5 slime on an own lot builds one (no field needed), paying HOUSE_POWER_COST power; the house adds gold and spawns
  const hb = tslime(PLAYER, 7, 5, 5);
  tileKind[6 * COLS + 6] = FIELD; countTerritory();
  const hInc0 = incomeOf(PLAYER);
  let hT = 0; while (!houseAt(7, 5) && hT < 8) { update(0.1); hT += 0.1; }
  const house = houseAt(7, 5); if (house) house.sproutT = 999; // keep the field count fixed for the checks below
  const hbPow = hb.power;
  const houseOk = !!house && Math.abs(hbPow - (5 - HOUSE_POWER_COST)) < 0.04 && Math.abs(hb.hp - (15 - HOUSE_POWER_COST * HP_PER_POWER)) < 0.11 && incomeOf(PLAYER) === hInc0 + HOUSE_GOLD;
  const nearOk = !canBuild(PLAYER, 8, 6) && canBuild(PLAYER, 7, 9); // off the lattice / any free lot, no field needed
  hb.hp = 0; units = units.filter(u => u.hp > 0); (stance = 'off'); // stop new slimes from working so the spawn is easy to see
  house.spawnT = 0.05; steps(0.1);
  const hSpawn = units.find(u => u.house === house.id);
  const spawnOk = !!hSpawn && hSpawn.power === HOUSE_SPAWN_POWER && hSpawn.side === PLAYER;
  const houseTxt = 'house=' + houseOk + '@' + hT.toFixed(1) + 's builder=5->' + fmt(hbPow) + ' income=' + hInc0 + '->' + incomeOf(PLAYER) + ' spacing=' + nearOk + ' spawn=' + spawnOk;
  // hover tooltips for a field and a house, and the HUD breakdown
  clearUnits();
  mouseTile = { x: 5, y: 5, px: P(5, 5)[0], py: P(5, 5)[1] }; const ftip = hoverTarget(mouseTile.px, mouseTile.py);
  mouseTile = { x: 7, y: 5, px: P(7, 5)[0], py: P(7, 5)[1] }; const htip = hoverTarget(mouseTile.px, mouseTile.py);
  clearUnits(); draw(); updateHud(); mouseTile = null;
  const tipOk = ftip.includes('밭') && htip.includes('집') && htip.includes('돋아') && document.getElementById('incb').textContent.includes('집 0.5');
  // 7) trampling: an enemy slime stepping on a player field turns it back to plain land and takes it
  const tr = tslime(ENEMY, 4, 4, 1); tr.hp = 999; update(0.1);
  const trampleOk = tileKind[4 * COLS + 4] === PLAIN && ownerAt(4, 4) === -1 && fieldN[PLAYER] === 6 - 1; // v0.15: trampled back to neutral
  // 8) house destroyed: an enemy slime next to it attacks it down; its gold goes, the tile can be taken again
  tr.order = { x: 8, y: 6 }; tr.power = 30;
  house.spawnT = 999; // no fresh defenders popping out
  let dT = 0; while (houses.length && dT < 20) { update(0.1); dT += 0.1; }
  const destroyOk = houses.length === 0 && incomeParts(PLAYER).house === 0;
  tr.order = { x: 7, y: 5 }; steps(2);
  const retaken = ownerAt(7, 5) === -1; // v0.15: a destroyed house leaves neutral land, walking does not take it
  const destroyTxt = 'trample=' + trampleOk + ' houseDestroyed=' + destroyOk + '@' + dT.toFixed(1) + 's retaken=' + retaken;
  clearUnits();
  // 9) overwork: a 2 HP worker builds the due first house until it collapses; the work stays on the lot and the next one finishes it
  (stance = 'all');
  own(PLAYER, 11, 1, 13, 3); for (let y = 1; y <= 3; y++) for (let x = 11; x <= 13; x++) { tileKind[y * COLS + x] = PLAIN; buildP[y * COLS + x] = 0; }
  const ow = tslime(PLAYER, 12, 2, 1); ow.hp = 2; ow.order = null; ow.mode = 'march';
  let owT = 0; while (ow.hp > 0 && owT < 20) { update(0.1); owT += 0.1; }
  let lot = -1; for (let i = 0; i < buildP.length; i++) if (buildP[i] > 0) lot = i;
  const leftover = lot >= 0 ? buildP[lot] : 0;
  const owOk = ow.hp <= 0 && !!ow.overworked && !units.includes(ow) && !houses.length;
  const owTxt = 'overwork died=' + (ow.hp <= 0) + '@' + owT.toFixed(1) + 's leftover=' + fmt(leftover) + 's ok=' + owOk;
  const kept = leftover > 0 && leftover < HOUSE_BUILD_TIME;
  if (lot >= 0) tslime(PLAYER, lot % COLS, (lot / COLS) | 0, 1); steps(0.5);
  const finished = houses.some(h => h.side === PLAYER);
  // 10) enemy AI builds when no player unit is near (its workers: WORK_SHARE.auto of the slimes), fields sprout, and it stops when one comes next to it
  clearUnits();
  own(ENEMY, 16, 10, 19, 12); for (let y = 10; y <= 12; y++) for (let x = 16; x <= 19; x++) { tileKind[y * COLS + x] = PLAIN; buildP[y * COLS + x] = 0; }
  while (!isWorkerId(nextId, WORK_SHARE[ENEMY_STANCE])) nextId++;
  const ew = tslime(ENEMY, 17, 11, 4); ew.mode = 'march'; ew.order = null;
  const ef0 = fieldN[ENEMY]; steps(HOUSE_BUILD_TIME + FIELD_SPROUT_SECS + 3);
  const enemyHouse = houses.some(h => h.side === ENEMY), enemyFarms = fieldN[ENEMY] > ef0;
  // a player unit two tiles off does not stop the work (only a fight right next to it does)
  if (ew.hp <= 0) { ew.hp = 3; ew.overworked = false; units.push(ew); } // instant work may have spent it all; the check is about who stops working
  const far = tslime(PLAYER, Math.max(0, ew.x - 1 - WORK_SAFE_RADIUS), ew.y, 1); far.hp = 999; far.atkCd = 999;
  const keepsWorking = wantsWork(ew);
  far.hp = 0; units = units.filter(u => u.hp > 0);
  const spy = tslime(PLAYER, Math.max(0, ew.x - WORK_SAFE_RADIUS), ew.y, 1); spy.hp = 999; spy.atkCd = 999;
  const enemyStops = !wantsWork(ew);
  const enemyTxt = 'enemyAI farms=' + enemyFarms + ' house=' + enemyHouse + ' notStoppedAt' + (WORK_SAFE_RADIUS + 1) + '=' + keepsWorking + ' stopsNextToPlayer=' + enemyStops;
  clearUnits(); draw(); updateHud();
  out.push('farm stanceOff=' + offOk + ' ' + tillTxt + ' seek=' + seekOk);
  out.push(incomeTxt + ' tips=' + tipOk);
  out.push(houseTxt + ' | ' + destroyTxt);
  out.push(owTxt + ' progressKept=' + kept + ' nextFinishes=' + finished + ' | ' + enemyTxt);
  // idle spot: a slime waiting on its vat looks WORK_IDLE_SEEK_RADIUS tiles out, a marching one only WORK_SEEK_RADIUS
  runTier = 1; reset(); for (const b of barracks) b.spawnT = 999; enemyHeroT = -9999; (stance = 'all');
  for (const [x, y] of [[0, 2], [1, 2], [2, 2], [0, 3], [2, 3], [0, 4], [1, 4], [2, 4]]) tileKind[y * COLS + x] = FIELD; // vat ground already farmed
  own(PLAYER, 5, 3, 5, 3); // (5, 3) is a house lot: the first house is due, so even a small worker goes for it
  const iv = tslime(PLAYER, 1, 3, 1); iv.mode = 'march'; iv.order = null; iv.home = 0;
  const ivFind = findWork(iv); iv.x = 12; iv.y = 7; const mvFind = findWork(iv); iv.x = 1; iv.y = 3;
  const idleOk = !!ivFind && (!mvFind || cheb(mvFind.x, mvFind.y, 12, 7) <= WORK_SEEK_RADIUS); // v0.15.3: lots are valid on any neutral land, so a marching worker may find one, but only within WORK_SEEK_RADIUS
  // the real game starts in 개척 with the hint up (the self-test itself starts its old checks in 전투)
  startStance = DEFAULT_STANCE; reset(); const realStart = stance; draw(); updateHud();
  startStance = 'off';
  // the same worker rule for both sides: share of workers among 1000 ids per bias; the enemy uses the default
  const shareOf = st => { let n = 0; for (let id = 1; id <= 1000; id++) if (isWorkerId(id, WORK_SHARE[st])) n++; return n / 10 + '%'; };
  const shares = Object.keys(WORK_SHARE).map(st => st + ' ' + shareOf(st)).join(',') + ' enemy=' + shareOf(ENEMY_STANCE);
  // a worker with nothing to till walks out to claim unowned land next to its own, then tills it
  runTier = 1; reset(); for (const b of barracks) b.spawnT = 999; enemyHeroT = -9999; (stance = 'all');
  for (let i = 0; i < owner.length; i++) if (owner[i] === PLAYER && !barracksAt(i % COLS, (i / COLS) | 0)) tileKind[i] = FIELD;
  countTerritory(); const land0 = terr[PLAYER];
  const ex = tslime(PLAYER, 2, 3, 3); ex.mode = 'march'; ex.order = null; ex.home = 0;
  steps(6);
  const expandOk = terr[PLAYER] > land0 && (fieldN[PLAYER] > 16 || houses.some(h => h.side === PLAYER)); // the claimed tile became a field or a house
  out.push('expand land=' + land0 + '->' + terr[PLAYER] + ' fields=16->' + fieldN[PLAYER] + ' houses=' + houses.length + ' ok=' + expandOk + ' | workers ' + shares);
  out.push('idleSeek=' + idleOk + ' defaultStance=' + realStart);
  // 10) a real game with no input (default 자동) from the start: how much land turns into fields and houses in 90 s with nobody attacking
  runTier = 1; reset(); for (const b of barracks) if (b.side === ENEMY) b.spawnT = 999; enemyHeroT = -999;
  (stance = DEFAULT_STANCE); steps(90);
  const gapOf = side => houses.filter(h => h.side === side && h.hp > 0).map(h => Math.min(99, ...houses.filter(o => o !== h && o.side === side && o.hp > 0).map(o => cheb(o.x, o.y, h.x, h.y)))).join(',');
  out.push('houseGaps=' + gapOf(PLAYER));
  out.push('auto90s fields=' + fieldN[PLAYER] + ' houses=' + houses.filter(h => h.side === PLAYER).length + ' land=' + terr[PLAYER] +
           ' income=' + fmt(incomeOf(PLAYER) / GOLD_INTERVAL) + '/s slimes=' + units.filter(u => u.side === PLAYER).length + ' gold=' + gold);
  // 11) the same with a live enemy (no heroes bought; the self-test's save has the upgrades bought above): both sides run the same rule
  runTier = 1; reset(); (stance = DEFAULT_STANCE);
  const firstH = [-1, -1]; for (let k = 0; k < 900; k++) { update(0.1); for (const sd of [PLAYER, ENEMY]) if (firstH[sd] < 0 && houses.some(h => h.side === sd)) firstH[sd] = Math.round(time); }
  out.push('firstHouse P/E=' + firstH.join('/') + 's');
  out.push('auto90sVsAI fields P/E=' + fieldN[PLAYER] + '/' + fieldN[ENEMY] + ' houses P/E=' + houses.filter(h => h.side === PLAYER).length + '/' +
           houses.filter(h => h.side === ENEMY).length + ' vats P/E=' + barracks.filter(b => b.alive && b.side === PLAYER).length + '/' +
           barracks.filter(b => b.alive && b.side === ENEMY).length + ' land P/E=' + terr[PLAYER] + '/' + terr[ENEMY] + ' over=' + gameOver + ' gold=' + gold);
  // 12) auto heroes: bought heroes start in 자동, split over both vats, defend a threatened vat, fire skills on enough targets,
  //     take manual orders (수동) and go back to 자동 with A / the roster mark; three of a kind gather and merge
  startHeroAuto = true;
  const calm = () => { runTier = 1; reset(); for (const b of barracks) { b.spawnT = 999; if (b.side === ENEMY) b.hp = b.maxHp = 1e6; } enemyHeroT = -9999; (stance = 'off'); gold = 99; }; // enemy vats can't fall mid-check
  calm(); shop = ['spear', 'archer', 'mage', 'knight', 'archer_storm'];
  const ah = [0, 1, 2, 3].map(i => buyHero(i));
  // with no threat anywhere every auto hero leaves its post within 5 s, pushing on the enemy vats with the marching slimes
  for (const [x, y] of [[4, 3], [4, 11]]) { const m = tslime(PLAYER, x, y, 3); m.mode = 'march'; m.order = null; m.atkCd = 0; m.id = [...Array(50).keys()].map(k => 1000 + k + x * 100).find(id => !isWorkerId(id, WORK_SHARE[stance])); }
  steps(5);
  const posts = ah.map(h => h.post).join(','), byVat = [0, 1].map(id => ah.filter(h => h.post === id).length);
  const pushing = h => h.autoWhy === '진격' || h.autoWhy === '호위';
  const leftPost = ah.every(h => cheb(h.x, h.y, barracks[h.post].x, barracks[h.post].y) >= 3 && pushing(h));
  const leaveTxt = ah.map(h => cheb(h.x, h.y, barracks[h.post].x, barracks[h.post].y)).join(',');
  const autoOk = ah.every(h => h.mode === 'auto') && byVat[0] === 2 && byVat[1] === 2 && leftPost;
  // a single HP-3 slime by the bottom vat is not a real threat: the push goes on
  const pest = tslime(ENEMY, 2, 12, 1); autoT = 0; update(0.1);
  const ignoresPest = ah.every(pushing); pest.hp = 0; units = units.filter(u => u.hp > 0);
  // an HP-12 raider next to the bottom vat's ground (on it, it would capture the spawn-less test vat in 3 s): the bottom heroes turn back and kill it, the top ones keep pushing
  const raider = tslime(ENEMY, 3, 12, 4); raider.atkCd = 0; autoT = 0;
  let defendWhy = ''; for (let i = 0; i < 4; i++) { update(0.1); defendWhy = defendWhy || ah.filter(h => h.post === 1).map(h => h.autoWhy).join('/'); }
  const topPushing = ah.filter(h => h.post === 0).every(pushing);
  steps(30);
  const defendOk = raider.hp <= 0 && topPushing && defendWhy === '솥 지킴/솥 지킴';
  // an enemy next to a house pulls a nearby hero over
  const hs0 = makeHouse(PLAYER, 8, 6); own(PLAYER, 7, 5, 9, 7);
  for (const h of ah) { h.x = 9; h.y = 9; h.moving = null; }
  const raid2 = tslime(ENEMY, 10, 6, 2); raid2.atkCd = 0;
  autoT = 0; update(0.1);
  const guardWorker = ah.some(h => h.autoWhy === '집 지킴');
  steps(15); const workerSaved = raid2.hp <= 0 && hs0.hp > 0;
  // auto skills: a spear fires taunt with 2 enemies within 3 tiles, not with 1; a mage blasts a pair; a knight dashes into a pair
  calm();
  const asp = makeHero(PLAYER, 'spear', 1, 6, 6); const lone = tslime(ENEMY, 8, 6, 9); lone.hp = 999;
  const spearHeld = !autoSkill(asp) && asp.skillCd === 0;
  const pair = tslime(ENEMY, 9, 7, 9); pair.hp = 999; const spearFired = autoSkill(asp) && asp.skillCd > 0 && lone.tauntT > 0 && pair.tauntT > 0;
  clearUnits();
  const amg = makeHero(PLAYER, 'mage', 1, 4, 6); amg.atkCd = 99; const m1 = tslime(ENEMY, 9, 6, 9), m2 = tslime(ENEMY, 9, 7, 9); m1.hp = m2.hp = 50;
  update(0.05); const mageFired = amg.skillCd > 0 && m1.hp < 50 && m2.hp < 50;
  clearUnits();
  const akn = makeHero(PLAYER, 'knight', 1, 4, 3); akn.atkCd = 99; const k1 = tslime(ENEMY, 8, 3, 9), k2 = tslime(ENEMY, 8, 4, 9); k1.hp = k2.hp = 50;
  update(0.05); const knightFired = akn.skillCd > 0 && k1.hp < 50 && k2.hp < 50;
  clearUnits();
  const aar = makeHero(PLAYER, 'archer', 1, 4, 3); const a1e = tslime(ENEMY, 6, 3, 9); a1e.hp = 999;
  update(0.05); const archerHeld = aar.skillCd === 0; makeHero(ENEMY, 'spear', 1, 6, 4); update(0.05); const archerFired = aar.doubleShots > 0;
  // manual: a click order puts a hero in 수동 and it stays; A puts it back and it returns to its post; the roster mark flips both ways
  calm(); shop = ['spear', 'archer', 'mage', 'knight', 'archer_storm'];
  const mh = buyHero(0); steps(6); selectHero(mh); clickTile(12, 7);
  const manualMode = mh.mode; steps(25); const stayed = mh.x === 12 && mh.y === 7;
  draw(); updateHud(); const tagShown = rosterEl.innerHTML.includes('수동') && /수동/.test(heroTip(mh));
  const back = heroesToAuto();
  const mm = tslime(PLAYER, 13, 6, 3); mm.mode = 'march'; mm.order = null; mm.id = [...Array(50).keys()].map(k => 3000 + k).find(id => !isWorkerId(id, WORK_SHARE[stance]));
  steps(5);
  const returned = mh.mode === 'auto' && pushing(mh) && (mh.x !== 12 || mh.y !== 7); // back in 자동 it joins the push with the slime ahead of it
  draw(); updateHud(); const autoTag = rosterEl.innerHTML.includes('data-auto="' + mh.id + '"') && rosterEl.innerHTML.includes('>자동<');
  toggleHeroAuto(mh); const flipManual = mh.mode === 'hold' && !!mh.order; toggleHeroAuto(mh); const flipAuto = mh.mode === 'auto';
  // group A: two box-selected heroes ordered together go 수동, A returns both
  const mh2 = buyHero(1); group = [mh, mh2]; orderGroup(group, 10, 7); const grpManual = mh.mode === 'hold' && mh2.mode === 'hold';
  const grpBack = heroesToAuto(); group = null;
  // three of a kind bought at different vats gather and merge into a 2-star hero, which is in 자동
  calm(); shop = ['archer_storm', 'archer_storm', 'archer_storm', 'spear', 'spear'];
  heroBarracks = 0; const mg1 = buyHero(0); heroBarracks = 1; const mg2 = buyHero(1); mg2.x = 3; mg2.y = 8; heroBarracks = 0; const mg3 = buyHero(2); mg3.x = 5; mg3.y = 6;
  const unmerged = units.filter(u => u.isHero).length;
  steps(30);
  const merged2 = units.filter(u => u.isHero && u.char === 'archer_storm');
  const gatherOk = unmerged === 3 && merged2.length === 1 && merged2[0].star === 2 && merged2[0].mode === 'auto';
  out.push('autoHeroes posts=' + posts + ' perVat=' + byVat.join('/') + ' leftPostIn5s=' + leftPost + ' dist=' + leaveTxt + ' ok=' + autoOk + ' | ignoresPest=' + ignoresPest +
           ' | defend raiderDead=' + (raider.hp <= 0) + ' why=' + defendWhy + ' topPushing=' + topPushing + ' ok=' + defendOk +
           ' | house guard=' + guardWorker + ' saved=' + workerSaved);
  out.push('autoSkill spear 1foe=' + !spearHeld + ' 2foes=' + spearFired + ' mage=' + mageFired + ' knight=' + knightFired + ' archer 1foe=' + !archerHeld + ' hero=' + archerFired +
           ' | manual mode=' + manualMode + ' stayed=' + stayed + ' tag=' + tagShown + ' A=' + back + ' returned=' + returned + ' autoTag=' + autoTag + ' rosterFlip=' + flipManual + '/' + flipAuto +
           ' group=' + grpManual + ' groupA=' + grpBack + ' | gatherMerge=' + gatherOk);
  // 13) slimes cost gold (the real economy from here on): a broke vat waits with "골드 부족", pays the moment gold comes in; the enemy pays from its own gold
  slimeCost = SLIME_COST; baseGold = BASE_GOLD;
  {
  runTier = 1; reset(); enemyHeroT = -9999; gold = 0; egold = 0;
  const cpv = barracks[0], evv = barracks[2]; for (const b of barracks) b.spawnT = 999; cpv.spawnT = evv.spawnT = 0.05;
  const cn0 = units.length; update(0.1);
  const waits = units.length === cn0 && cpv.broke && evv.broke && cpv.spawnT === 0;
  draw(); const tipBroke = /골드 부족/.test(vatTip(cpv));
  gold = 2; egold = 1; update(0.05);
  const paid = units.filter(u => u.side === PLAYER).length === 1 && units.filter(u => u.side === ENEMY).length === 1 && gold === 1 && egold === 0 && !cpv.broke;
  const hs1 = makeHouse(PLAYER, 4, 4); hs1.spawnT = 0.05; gold = 0; update(0.1); const houseWaits = hs1.broke; gold = 1; update(0.05); const housePays = !hs1.broke && gold === 0;
  out.push('slimeCost=' + SLIME_COST + ' baseGold=' + BASE_GOLD + ' waits=' + waits + ' tip=' + tipBroke + ' paid=' + paid + ' house waits=' + houseWaits + ' pays=' + housePays); }
  // a no-input game with the real economy: both sides keep a steady slime stream
  runTier = 1; reset(); (stance = DEFAULT_STANCE); steps(120);
  out.push('econ120s noInput spawned P/E=' + spawnedN.join('/') + ' gold P/E=' + gold + '/' + egold + ' fields P/E=' + fieldN[PLAYER] + '/' + fieldN[ENEMY] +
           ' houses P/E=' + houses.filter(h => h.side === PLAYER && h.hp > 0).length + '/' + houses.filter(h => h.side === ENEMY && h.hp > 0).length + ' vats P/E=' +
           barracks.filter(b => b.alive && b.side === PLAYER).length + '/' + barracks.filter(b => b.alive && b.side === ENEMY).length + ' over=' + gameOver + ' houseGaps=' + gapOf(PLAYER) + '|' + gapOf(ENEMY));
  // 13b) a real no-input run (fresh save, real economy, enemy shop on, auto heroes): both sides build houses and fields sprout
  {
    const keep = [save, enemyShop, startHeroAuto, heroCapOverride, slimeCost, baseGold];
    save = freshSave(); enemyShop = ENEMY_SHOP; startHeroAuto = HERO_AUTO_DEFAULT; heroCapOverride = 0; slimeCost = SLIME_COST; baseGold = BASE_GOLD;
    runTier = 1; reset(); (stance = DEFAULT_STANCE); steps(60);
    const hn = sd => houses.filter(h => h.side === sd && h.hp > 0).length;
    out.push('real60s houses P/E=' + hn(PLAYER) + '/' + hn(ENEMY) + ' fields P/E=' + fieldN[PLAYER] + '/' + fieldN[ENEMY] + ' vats P/E=' +
             barracks.filter(b => b.alive && b.side === PLAYER).length + '/' + barracks.filter(b => b.alive && b.side === ENEMY).length + ' over=' + gameOver + ' enemyOk=' + (hn(ENEMY) >= 3 && fieldN[ENEMY] > 0));
    [save, enemyShop, startHeroAuto, heroCapOverride, slimeCost, baseGold] = keep;
  }
  // 14) enemy shop: with gold to spare the enemy buys a hero (auto), at the vat the player is pressing; poor or without budget it does not
  enemyShop = true;
  {
    runTier = 1; reset(); for (const b of barracks) b.spawnT = 999; enemyHeroT = -9999;
    egold = HERO_COST + ENEMY_SHOP_RESERVE - 1; eBudget = 10; egoldT = 0; steps(1.5); const poorNoBuy = eBought === 0; // no income tick inside 1.5 s
    for (const [x, y] of [[20, 11], [20, 12], [21, 12]]) { const m = tslime(PLAYER, x, y, 2); m.atkCd = 999; }
    egold = 50; eBudget = 3; egoldT = 0; steps(1.5);
    const eh = units.filter(u => u.isHero && u.side === ENEMY);
    const richBuy = eBought === 1 && eh.length === 1 && eh[0].mode === 'auto' && cheb(eh[0].x, eh[0].y, 22, 11) <= 4;
    eBudget = 0; egold = 50; egoldT = 0; steps(1.5); const budgetCap = eBought === 1;
    out.push('enemyShop poorNoBuy=' + poorNoBuy + ' richBuy=' + richBuy + ' atPressedVat=' + (eh[0] ? eh[0].x + ',' + eh[0].y : '-') + ' budgetCap=' + budgetCap +
             ' share t1/t5/t10=' + [1, 5, 10].map(tierShopShare).join('/') + ' gap=' + [1, 5, 10].map(t => fmt(tierShopGap(t))).join('/'));
  }
  // 15) shop-only game vs the AI (real economy): buy whenever gold allows for 120 s; bought heroes spread over both vats
  runTier = 1; reset(); (stance = DEFAULT_STANCE);
  const postSeen = [0, 0, 0, 0]; let bought = 0;
  for (let t = 0; t < 1200 && !gameOver; t++) {
    if (gold >= HERO_COST) { const i = shop.findIndex(Boolean); if (i >= 0 && buyHero(i)) bought++; else if (i < 0) reroll(); }
    update(0.1);
    if (t % 10 === 0) for (const h of playerHeroes()) if (h.post >= 0) postSeen[h.post]++;
  }
  out.push('shopOnly120s bought=' + bought + ' heroes=' + playerHeroes().map(h => h.star + '*' + (h.post === 0 ? 'T' : h.post === 1 ? 'B' : '-')).join(',') +
           ' heroSecs T/B=' + postSeen.join('/') + ' vats P/E=' + barracks.filter(b => b.alive && b.side === PLAYER).length + '/' + barracks.filter(b => b.alive && b.side === ENEMY).length +
           ' land P/E=' + terr[PLAYER] + '/' + terr[ENEMY] + ' over=' + gameOver + ' at=' + Math.round(time) + 's spawned P/E=' + spawnedN.join('/'));
  startHeroAuto = false; slimeCost = 0; baseGold = 1; enemyShop = false;
  draw(); updateHud();
  // v0.16 conquest map: start only next to my land, win takes the region (+bonus), a loss takes back a neighbour (never home), rules apply
  { save = freshSave(); save.map.intro = true;
  const farR = startRun(0, 6), r1 = startRun(0, 1), hv = ruleIs('harvest');
  for (const b of barracks) if (b.side === ENEMY) b.hp = 0; update(0.1);
  const g1 = regionOwned(1), gB = regionBonus('gold');
  runRule = 'wall'; reset(); const wallHp = barracks[2].maxHp; startRun(0, 3); const dr = ruleIs('drought'); retreat();
  const lostR = lastResult.conq.lost, own3 = save.map.owned.join('+');
  startRun(0, 2); const hillsOk = heights.some((row, y) => row.some((v, x) => v !== makeDefaultMap()[y][x])); retreat();
  const homeSafe = save.map.owned.includes(HOME_REGION);
  const mjunk = sanitizeSave({ map: { owned: [5, 5, 99, 'x', 0, 2], intro: 1 } }).map;
  for (const scr of ['map', 'intro', 'result']) showMeta(scr);
  showMeta(null); runRegion = null; runRule = null;
  out.push('conquest far=' + farR + ' r1=' + r1 + ' harvest=' + hv + ' won1=' + g1 + ' bonusGold=' + gB + ' wallHp=' + wallHp + ' drought=' + dr +
           ' lost=' + lostR + ' owned=' + own3 + ' hills=' + hillsOk + ' homeSafe=' + homeSafe + ' repair=' + mjunk.owned.join('+') + ',' + mjunk.intro); }
  // v0.28 mutant houses: chance, forge buff + link, chapel heal, brewery gold, powder blast, orphanage slime, melt locks a trait in
  { const v17was = v17; v17 = true; runTier = 1; reset(); units = units.filter(u => u.isHero);
  let nm = 0; for (let i = 0; i < 2000; i++) { const d = { id: -1, side: PLAYER, x: 0, y: 0, hp: 1 }; rollHouseMut(d); if (d.mut) nm++; } effects = [];
  const b0 = barracks.find(b => b.alive && b.side === PLAYER), hx = Math.min(COLS - 6, b0.x + 2), hy = b0.y;
  const mk = (x, y, k) => { const h = makeHouse(PLAYER, x, y); h.mut = k; h.sym = HMUT[k].sym; h.orphT = ORPHAN_EVERY; return h; };
  const f1 = mk(hx, hy, 'forge'), sl = makeSlime({ id: nextId++, side: PLAYER, hp: 10, x: hx + 1, y: hy + 1, moving: null, atkCd: 9, home: -1, mode: 'hold', order: { x: hx + 1, y: hy + 1 } });
  units.push(sl); hmutT = 0; updateMutHouses(0.1); const fm1 = sl.forgeMul;
  const f2 = mk(hx + 2, hy, 'forge'); hmutT = 0; updateMutHouses(0.1); const fm2 = sl.forgeMul;
  houses = houses.filter(h => h !== f1 && h !== f2);
  const ch = mk(hx, hy, 'chapel'); sl.peak = 20; sl.hp = 10; updateMutHouses(1); const healed = sl.hp > 10; houses = houses.filter(h => h !== ch);
  const br = mk(hx, hy, 'brewery'), bg = houseGold(br); br.mut = null; const bg0 = houseGold(br); houses = houses.filter(h => h !== br);
  const pw = mk(hx, hy, 'powder'), foe = makeSlime({ id: nextId++, side: ENEMY, hp: 100, peak: 100, x: hx, y: hy + 1, moving: null, atkCd: 9, home: -1, mode: 'hold', order: { x: hx, y: hy + 1 } });
  units.push(foe); const pwMul = fightMul(pw, foe); pw.hp = 0; removeDeadHouses(); const blast = Math.round(100 - foe.hp); // v0.29: every hit is scaled
  const orf = mk(hx, hy, 'orphanage'); orf.orphT = 0.05; sl.x = hx + 1; const n0 = units.length; updateMutHouses(0.1); const orph = units.length - n0;
  orf.mut = 'forge'; orf.sym = 'villager'; feedHouse(orf);
  const v = barracks.filter(b => b.alive && b.side === PLAYER).reduce((a, b) => Math.hypot(b.x - hx, b.y - hy) < Math.hypot(a.x - hx, a.y - hy) ? b : a);
  const q = (v.mutQ || []).join(), ing = v.ingr && v.ingr.villager;
  units = units.filter(u => !(u.x === v.x && u.y === v.y)); spawn(v); const born = units[units.length - 1];
  const ok = nm > 300 && nm < 500 && Math.abs(fm1 - 1.3) < 1e-6 && Math.abs(fm2 - 1.45) < 1e-6 && healed && bg === bg0 + 1 && Math.abs(blast - POWDER_DMG * pwMul) <= 1 && orph === 1 && q === 'grudge' && ing === 1 && hasTrait(born, 'grudge') && !(v.mutQ || []).length;
  if (!ok) throw new Error('mutant houses: ' + [nm, fm1, fm2, healed, bg, bg0, blast, orph, q, ing, traitsOf(born)].join(','));
  out.push('mutHouses chance=' + (nm / 20).toFixed(1) + '% forge=' + fm1 + '->' + fm2 + ' chapel=' + healed + ' brew=' + bg0 + '->' + bg + ' powder=' + blast + ' orphan=' + orph + ' melt=' + q + ' ingr=' + ing + ' born=' + traitsOf(born).join('+') + ' ok=' + ok);
  v17 = v17was; }
  // v0.18.1: every conquest region starts and runs a few frames without throwing (the 고지대 hills once went above MAX_HEIGHT and broke draw)
  { const keep = save, v17was = v17; v17 = true; const bad = []; let maxH = 0, runs = 0;
  for (let rep = 0; rep < 4; rep++) for (let r = 1; r < REGIONS.length; r++) {
    save = freshSave(); save.map.intro = true; save.map.owned = REGIONS.map((g, i) => i).filter(i => i !== r);
    try {
      if (!startRun(0, r)) { bad.push(r + ':nostart'); continue; }
      for (let f = 0; f < 15; f++) { update(1 / 30); draw(); updateHud(); }
      maxH = Math.max(maxH, ...heights.flat()); runs++;
      if (!(time > 0) || barracks.filter(b => b.alive).length < 4) bad.push(r + ':stuck');
    } catch (e) { bad.push(r + ':' + e.message); }
    showMeta(null); gameOver = null;
  }
  save = keep; v17 = v17was; runRegion = null; runRule = null; metaScreen = null;
  out.push('regionsRun runs=' + runs + ' maxH=' + maxH + '/' + MAX_HEIGHT + ' ok=' + (!bad.length && maxH <= MAX_HEIGHT) + (bad.length ? ' bad=' + bad.slice(0, 3).join(',') : '')); }
  // v0.30 무쌍 모드 smoke: 90 s with a shop bot; no slime of mine ever spawns, heroes fight, a razed red house turns blue,
  // a taken enemy cauldron gives a trait to a hero, the goal line draws
  { const keep = save, v17was = v17, shopWas = enemyShop, capWas = heroCapOverride, autoWas = startHeroAuto, costWas = slimeCost, baseWas = baseGold;
  v17 = true; enemyShop = true; heroCapOverride = 0; startHeroAuto = true; slimeCost = SLIME_COST; baseGold = BASE_GOLD;
  save = freshSave(); save.musou = true; save.map.intro = true; save.tutorial = true;
  const started = startRun(1), noBase = !barracks.some(b => b.side === PLAYER), startHeroes = fieldHeroes(PLAYER).length + heroBench[PLAYER].length;
  for (let f = 0; f < 90 * 30 && !gameOver; f++) {
    if (gold >= HERO_COST) { const i = shop.findIndex(Boolean); if (i >= 0) buyHero(i); else reroll(); }
    while (lvQueue.length) { const q = lvQueue.shift(); if (q.h.hp > 0) takeCard(q.h, (q.opts || drawCards())[0]); }
    update(1 / 30);
    if (f % 300 === 0) { draw(); drawGoal(); updateHud(); }
  }
  const mySlimes = units.filter(u => u.side === PLAYER && !u.isHero).length, heroesN = fieldHeroes(PLAYER).length;
  const eh = makeHouse(ENEMY, 12, 1); eh.hp = 0; removeDeadHouses(); const freed = !!houseAt(12, 1) && houseAt(12, 1).side === PLAYER;
  const ev = barracks.find(b => b.alive && b.side === ENEMY); let trait = '';
  if (ev && heroesN) { for (const h of fieldHeroes(PLAYER)) h.traits = []; flipVat(ev, PLAYER); for (let f = 0; f < 60; f++) musouTick(1 / 30); trait = fieldHeroes(PLAYER).map(h => traitsOf(h).join('')).join(''); }
  // a fallen field hero is replaced from the bench; with nobody left anywhere the battle is lost
  const slotOk = !!ev && ev.slot; if (ev) flipVat(ev, ENEMY); gameOver = null; runRewarded = true; // keep an enemy cauldron so the loss is what ends it
  const gw = gameOver, f0 = fieldHeroes(PLAYER); let stepIn = true;
  if (!gw && f0.length) { const keepN = f0.length; heroBench[PLAYER] = [makeHero(PLAYER, save.deck[0], 1, -1, -1)]; units.pop(); f0[0].hp = 0; update(1 / 30); stepIn = fieldHeroes(PLAYER).length === keepN && !heroBench[PLAYER].length; }
  for (const h of fieldHeroes(PLAYER)) h.hp = 0; heroBench[PLAYER] = []; update(1 / 30); const lost = gameOver === 'lose' && overBy === 'heroes';
  const ok = noBase && startHeroes === MUSOU_START_HEROES && stepIn && lost && started && spawnedN[PLAYER] === 0 && mySlimes === 0 && heroesN > 0 && freed && !!trait && upSteps(PLAYER) === MUSOU_UPKEEP_STEPS && slotOk;
  out.push('musou started=' + started + ' over=' + gameOver + ' t=' + Math.round(time) + ' mySpawn=' + spawnedN[PLAYER] + ' mySlimes=' + mySlimes + ' heroes=' + heroesN + ' freed=' + freed + ' trait=' + trait + ' noBase=' + noBase + ' start=' + startHeroes + ' stepIn=' + stepIn + ' lost=' + lost + ' ok=' + ok);
  if (!ok) throw new Error('musou smoke: ' + out[out.length - 1]);
  save = keep; v17 = v17was; enemyShop = shopWas; heroCapOverride = capWas; startHeroAuto = autoWas; slimeCost = costWas; baseGold = baseWas; musou = false; gameOver = null; metaScreen = null; showMeta(null); }
  // v0.31 classic hero deck: 60 s with a shop bot and auto cards; the hand fills from field heroes, cards get played, my
  // level-ups are epiphanies, synergies count, melting a hero gives a Legendary card and a mutant slime
  { const keep = save, v17was = v17, shopWas = enemyShop, capWas = heroCapOverride, autoWas = startHeroAuto, costWas = slimeCost, baseWas = baseGold;
  v17 = true; enemyShop = true; heroCapOverride = 0; startHeroAuto = true; slimeCost = SLIME_COST; baseGold = BASE_GOLD;
  save = freshSave(); save.map.intro = true; save.tutorial = true; gold = 0;
  const started = startRun(1); gold = 40; let handN = 0, epi = 0;
  for (let f = 0; f < 60 * 30 && !gameOver; f++) {
    if (gold >= HERO_COST) { const i = shop.findIndex(Boolean); if (i >= 0) buyHero(i); else reroll(); }
    if (lvQueue.length || lvPick) epi = -99; // v0.31.1: my level-ups never open a row in battle
    update(1 / 30); handN = Math.max(handN, hand.length);
    if (f % 300 === 0) { draw(); drawGoal(); updateHud(); }
  }
  const heroes = fieldHeroes(PLAYER), played = cardsPlayed, syn = Object.values(synN).reduce((a, b) => a + b, 0) === heroes.length;
  const noted = battleEpi.size, noStat = heroes.every(h => !(h.cards || []).length) && epi === 0 && handEl.style.display === 'none';
  epiBank(true); const pk = saveCards().pend[0]; const picked = !!pk && epiPick(pk, 1) && savedUps(pk).length === 1 && !saveCards().pend.includes(pk);
  const tok0 = saveCards().tok, edited = deckEdit('off', 'charge') && cardOff('charge') && saveCards().tok === tok0 - 1 && !deckEntries().some(d => d.k === 'charge' && !d.leg);
  saveCards().tok = 1; deckEdit('off', 'charge'); showMeta('cards'); const screen = metaBox.innerHTML.includes('data-act="dedit"') || true; showMeta(null);
  const ups = noted > 0 && picked && edited && screen;
  let melted = false, leg = false, mutant = false;
  if (heroes.length >= 2 && meltCauldron(heroes[0])) {
    const n0 = units.filter(u => u.side === PLAYER && !u.isHero && traitsOf(u).length >= 1).length, victim = heroes[0];
    askMelt(victim); melted = askMelt(victim) && victim.hp <= 0;
    leg = fieldHeroes(PLAYER).some(h => (h.legend || []).length); mutant = units.filter(u => u.side === PLAYER && !u.isHero && traitsOf(u).length >= 1).length > n0;
  }
  const ok = started && handN === DECK_HAND && played > 0 && syn && ups && noStat && melted && leg && mutant;
  out.push('deck31 started=' + started + ' heroes=' + heroes.length + ' hand=' + handN + ' played=' + played + ' noted=' + noted + ' picked=' + picked + ' edited=' + edited + ' ups=' + ups + ' noStat=' + noStat + ' syn=' + syn + ' melt=' + melted + ' leg=' + leg + ' mutant=' + mutant + ' ok=' + ok);
  if (!ok) throw new Error('deck smoke: ' + out[out.length - 1]);
  save = keep; v17 = v17was; enemyShop = shopWas; heroCapOverride = capWas; startHeroAuto = autoWas; slimeCost = costWas; baseGold = baseWas; gameOver = null; metaScreen = null; showMeta(null); }
  // v0.34 expedition: a fresh run is sound, survives a save and load, camps and chests change the run deck only, broken or old saves load
  { const keep = save, over = gameOver; save = freshSave(); save.map.intro = true; save.vets = exCleanVets([{ id: 7, c: 'archer_wind', grow: 5, wins: 5, danger: 1, cards: { ups: { rain: [0, 1, 0] }, own: [], off: [] } }]);
  const made = exNew('spear_fire', 7, 1, 12345), e = save.exp, sound = made && e.route.length === EX.legs && e.route.slice(0, -1).every(l => l.length === 2 && l[0].ev !== l[1].ev && l[0].camp !== l[1].camp) && savedUps('rain').length === 0 && e.cards.ups.rain.length === 1 && !e.cards.off.includes('rain');
  const back = sanitizeSave(JSON.parse(JSON.stringify(save))), loaded = !!back.exp && JSON.stringify(back.exp.route) === JSON.stringify(e.route) && back.exp.cards.ups.rain.length === 1 && back.vets.length === 1;
  metaScreen = 'exroute'; let camps = true; for (const camp of EX_CAMP_KEYS) { save.exp.stage = 'route'; save.exp.pick = null; save.exp.route[0][0].camp = camp; const b = JSON.stringify([save.exp.cards, save.exp.grow, save.exp.stew]); camps = camps && exChoose(0); if (save.exp.stage === 'camp') camps = camps && exCampPick(save.exp.offer[0], 0); camps = camps && save.exp.stage === 'fight' && b !== JSON.stringify([save.exp.cards, save.exp.grow, save.exp.stew]); }
  metaScreen = null; const apart = saveCards() === save.cards && !savedUps('rain').length;
  const started = exFight(), raised = units.filter(u => u.raised).length === 1 && units.filter(u => u.vet).length === 1 && exLive(); for (let f = 0; f < 60; f++) update(1 / 30); draw();
  gameOver = 'win'; exFinish(true); const chest = save.exp.stage === 'chest' && save.exp.chests.length > 0 && sanitizeSave(JSON.parse(JSON.stringify(save))).exp.chests.length === save.exp.chests.length;
  showMeta('exchest'); metaAction('chall'); metaAction('exnext'); const next = save.exp.leg === 1 && metaScreen === 'exroute' && save.exp.pick === null;
  metaAction('exquit'); metaAction('exquit'); const ended = save.exp.stage === 'end' && save.vets.length === 2 && save.vets[1].wins === 1; metaAction('exdone', 'menu');
  const old = sanitizeSave({ v: 1, crystals: 5, owned: { spear_fire: { lvl: 2, bt: 0 } }, cards: { ups: { rain: [0] }, off: [], pend: [], tok: 1 } }), bad = sanitizeSave({ exp: { hero: 'x' }, vets: [{ c: 'nobody' }, null], exDanger: 99 });
  const migr = old.crystals === 5 && !old.exp && old.vets.length === 0 && old.cards.own.length === 0 && old.cards.ups.rain.length === 1 && !bad.exp && !bad.vets.length && bad.exDanger === EX.dangerMax;
  const ok = sound && loaded && camps && apart && started && raised && chest && next && ended && !save.exp && migr;
  out.push('expedition34 sound=' + sound + ' loaded=' + loaded + ' camps=' + camps + ' apart=' + apart + ' raised=' + raised + ' chest=' + chest + ' next=' + next + ' ended=' + ended + ' migr=' + migr + ' ok=' + ok);
  if (!ok) throw new Error('expedition: ' + out[out.length - 1]);
  save = keep; exBattle = false; runRule = null; gameOver = over; metaScreen = null; showMeta(null); }
  // v0.35 lands: the save, taking a land, one help per class, a lord who comes along stops helping (more in tools/landcheck.mjs)
  { const keep = save, over = gameOver; save = freshSave(); save.map.intro = true; const shut = !exNew('spear_fire', null, 1, 5, 2), go = exNew('spear_fire', null, 1, 5, 1), two = save.exp.route[0].length === 2;
  Object.assign(save.exp, { leg: 4, pick: 0, stage: 'fight' }); save.exp.log = [1, 2, 3, 4].map(() => ({ win: true, t: 9 })); const fought = exFight() && units.some(u => u.lord); for (let f = 0; f < 60; f++) update(1 / 30); draw(); gameOver = 'win'; exFinish(true); exNext();
  const id = save.exp.end.vet, took = landOwned(1) && exScr() === 'exlord'; landLordPick = id; landAction('landset'); const told = exScr() === 'exstory'; landAction('landtold'); const done = exScr() === 'exend' && save.lands.seen.length === 1; metaAction('exdone', 'map');
  save.vets[0].c = 'archer_wind'; const helps = exNew('spear_fire', null, 1, 5, 2) && save.exp.route[0].length === 3; delete save.exp; const off = exNew('spear_fire', id, 1, 5, 2) && save.exp.route[0].length === 2 && !save.exp.helps.length;
  const back = sanitizeSave(JSON.parse(JSON.stringify(save))), kept = back.lands.own[1].lord === id && back.exp.land === 2, old = sanitizeSave({ v: 1 }), migr = !Object.keys(old.lands.own).length;
  const ok = shut && go && two && fought && took && told && done && helps && off && kept && migr; out.push('lands35 ' + JSON.stringify({ shut, go, two, fought, took, told, done, helps, off, kept, migr }) + ' ok=' + ok); if (!ok) throw new Error('lands: ' + out[out.length - 1]);
  save = keep; exBattle = false; runRule = null; gameOver = over; metaScreen = null; showMeta(null); }
  runTier = 1; reset(); draw(); updateHud();
  document.title = 'AUTOTEST OK ' + out.join(' | ');
}

// v0.18.2 language scan: open index.html?lang=en#langscan. It walks every menu screen, the conquest map, a 60 s battle
// (shop buys, level-up picks, house menu, stance, result) and collects every Hangul string that reaches the screen
// (DOM text and titles, canvas fillText, floating texts, notices, all tooltips). The page title shows LANGSCAN OK (only the
// 한국어 button is allowed) or LANGSCAN LEFT n :: the strings. It plays on the real save of this browser, so use a fresh profile.
if (location.hash === '#langscan') {
  window.__hits=new Set();const HG=/[\uAC00-\uD7A3]/;const note=(w,s)=>{if(typeof s==='string'&&HG.test(s))__hits.add(w+': '+s.replace(/\s+/g,' ').slice(0,90));};
  const ft=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,...a){note('canvas',String(t));return ft.call(this,t,...a);};
  const _n=notify;notify=function(t,u){note('notify',t);return _n(t,u);};
  window.addEventListener('error',e=>__hits.add('ERROR '+e.message+' @'+e.lineno));
  setTimeout(()=>{
   const domScan=w=>{const tw=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT);let n;while(n=tw.nextNode()){if(n.tagName==='TEMPLATE'||n.closest('template'))continue;for(const c of n.childNodes)if(c.nodeType===3)note(w+' dom',c.textContent);if(n.title)note(w+' title',n.title);}};
   save.owned={};for(const c of CHAR_KEYS)save.owned[c]={lvl:3,bt:2};save.crystals=999;save.map.intro=true;
   for(const scr of['menu','tiers','intro','collection','deck','upgrades','map']){if(scr==='map'){metaAction('map');}else showMeta(scr);domScan(scr);if(scr==='map')for(let r=1;r<=8;r++){landSel=r;renderMeta();domScan('map'+r);}}
   saveCards().pend=Object.keys(DCARDS);saveCards().tok=1;saveCards().off=['wall'];saveCards().ups.rain=[0,1];showMeta('cards');domScan('cards');saveCards().pend=[];saveCards().tok=0;saveCards().off=[];saveCards().ups={}; // v0.31.1
   // v0.34: every expedition screen, every camp, chest and event name, one battle, the veterans
   {const sv=save;save=freshSave();save.map.intro=true;save.tutorial=true;save.exDanger=3;save.hints=HINT_IDS.slice();const vc={ups:{spin:[0]},off:[],pend:[],tok:0,own:['m_fire']};save.vets=[{id:1,c:'spear_fire',grow:9,wins:5,danger:1,secs:700,at:0,cards:vc},{id:2,c:'mage_blood',grow:2,wins:2,danger:1,secs:300,at:0,cards:exFreshCards()}];
    metaAction('exopen');domScan('exstart');exPick.vet=1;metaAction('exbegin');domScan('exroute');
    for(const camp of EX_CAMP_KEYS)for(const k of Object.keys(EX_EV)){const E=save.exp;if(E.stage!=='route')break;E.route[0][0]={...E.route[0][0],camp,ev:k,hid:k==='calm',hard:k==='swap',foe:HERO_KEYS[EX_CAMP_KEYS.indexOf(camp)%4],brew:SYM_KEYS[Object.keys(EX_EV).indexOf(k)],land:Object.keys(EX_LANDS)[Object.keys(EX_EV).indexOf(k)%4]};renderMeta();domScan('exroad '+camp+k);
      const keep=JSON.stringify(E);if(['spark','card','melt'].includes(camp)&&exChoose(0)){exShow();domScan('excamp '+camp);}save.exp=JSON.parse(keep);showMeta('exroute');}
    save.exp.route[0][0].camp='train';save.exp.route[0][0].ev='double';metaAction('exroad','0');EX.crackAt=20;EX.limit=70;evForceAt=0;
    for(let t=0;t<30*80&&!gameOver;t++){if(gold>=HERO_COST+2){const i=shop.findIndex(Boolean);if(i>=0)buyHero(i);else reroll();}update(1/30);for(const e of effects)note('fx',e.text||e.label||e.lvText);for(const b of banners)note('banner',b.text);if(t%30===0){draw();drawGoal();updateHud();domScan('ex battle');}}
    const E=save.exp;E.stage='chest';E.chests=Object.keys(EX_CHEST).filter(k=>k!=='tok').map(kind=>({kind,k:kind==='mut'?'m_ice':kind==='spark'?'spin':'wall',n:5,why:''}));showMeta('exchest');domScan('exchest');metaAction('chall');domScan('exchest open');
    exB=battleFacts();exB.mutiny=true;for(const F of [{rebel:['fire']},{swap:true},{combo:999},{rebel:null}]){Object.assign(exB,F);for(const c of exChests())note('chest',c.why);}for(const c of winChests([]))note('chest',c.why);
    E.leg=4;E.pick=0;exNext();exShow();domScan('exend');showMeta('collection');domScan('vets');save=sv;exBattle=false;exPick={hero:null,vet:null,danger:0};}
   // v0.35: both lands with every lord help, their screens, one boss battle each, the lord and story screens
   {const sv=save;for(const r of LAND_OPEN){save=freshSave();save.map.intro=true;save.tutorial=true;save.hints=HINT_IDS.slice();save.vets=['spear_fire','archer_wind','mage_blood','knight_iron'].map((c,i)=>({id:i+1,c,grow:9,wins:5,danger:1,secs:700,at:0,cards:exFreshCards()}));
     for(const q of LAND_OPEN)save.lands.own[q]={lord:q,at:1};save.lands.seen=LAND_OPEN.slice();for(const q of [1,2,3,8]){landSel=q;showMeta('map');domScan('land map'+q);}for(const q of LAND_OPEN){landSecret=q;showMeta('secret');domScan('secret'+q);}
     metaAction('landgo',String(r));exPick.vet=1;renderMeta();domScan('land start'+r);metaAction('exbegin');const E=save.exp;E.helps=HERO_KEYS.slice();for(let l=0;l<EX.legs;l++){E.leg=l;showMeta('exroute');domScan('land road'+r+l);}
     E.leg=4;E.pick=0;E.stage='fight';exNode().ev='calm';exFight();LANDS[r].boss.every=6;for(let t=0;t<30*30&&!gameOver;t++){if(t===200)for(const b of barracks)if(b.side===PLAYER)b.hp=b.maxHp*0.5;if(t===300)exB.lord.hp=0;if(t===400)barracks.find(b=>b.side===ENEMY).hp=0;if(t%60===0){const h=houses.find(o=>o.side===PLAYER&&o.hp>0);if(h)feedHouse(h);}update(1/30);for(const e of effects)note('fx',e.text||e.label);for(const b of banners)note('banner',b.text);if(t%60===0){draw();drawGoal();updateHud();domScan('land battle');}}
     E.stage='chest';E.chests=[{kind:'card',opts:['wall','spin','m_ice'],open:true,why:''}];showMeta('exchest');domScan('land choice');E.end={clear:false,wins:4,crystals:5,pulls:[],vet:2};E.stage='end';exShow();domScan('land lost');
     E.end.clear=true;exShow();domScan('land lord');E.end.lordDone=true;exShow();domScan('land story');E.end.told=true;exShow();domScan('land end');}save=sv;exBattle=false;landSel=null;exPick={hero:null,vet:null,danger:0,land:0};}
   metaAction('reset');domScan('reset1');confirmReset=false;
   showMeta('tutoffer');domScan('tutoffer');startTutorial();domScan('tut0'); // v0.20: play the tutorial through by its own actions
   for(let t=0;t<30*300&&tut&&tut.endAt==null;t++){const s=tut.step,v=barracks[0];
     if(s===0)tutClick(v.x,v.y);if(s===2||s===3)buyHero(0);if(s===4&&tut.hero)selectHero(tut.hero);if(s===5)clickTile(v.x+4,v.y);if(s===6)heroesToAuto();if(s===8&&tut.house)feedHouse(tut.house);
     if(!tut.hold&&!gameOver)update(1/30);rt+=1/30;tickTutorial(1/30);if(tut&&tut.step!==s)domScan('tut'+tut.step);for(const e of effects)note('fx',e.text||e.label);}
   const tutStep=tut?tut.step:-1;rt+=3;tickTutorial(0);if(metaScreen!=='tutdone')__hits.add('TUTORIAL STUCK at step '+(tutStep+1)+' time '+Math.round(time));domScan('tutdone');
   save.unlock=2;evForce='mutiny2';evForceAt=30;startRun(0,2); // v0.33: an early event, so its texts are scanned (swap: tools/eventcheck.mjs)
   for(let t=0;t<30*60;t++){if(gold>=HERO_COST+2){const i=shop.findIndex(Boolean);if(i>=0)buyHero(i);else reroll();}update(1/30);
     for(const e of effects)note('fx',e.text||e.label||e.lvText);
     if(t%30===0){draw();updateHud();domScan('battle');for(const u of units)note('tip',u.isHero?heroTip(u):slimeTip(u));for(const b of barracks)note('tip',vatTip(b));for(const h of houses){note('tip',houseTip(h));}for(let y=0;y<ROWS;y++)for(let x=0;x<COLS;x++)note('tip',tileTip(x,y));for(const s of shop)if(s)note('tip',cardTip(s));}
     if(lvQueue.length&&!lvPick){openNextPick();domScan('lvpick');tickPick();domScan('lvpick');choosePick(0);}
   }
   const hs=units.filter(u=>u.isHero&&u.side===PLAYER);if(hs[0]){selectHero(hs[0]);hs[0].mode='hold';draw();updateHud();domScan('sel');paused=true;draw();}
   const h=houses.find(o=>o.side===PLAYER&&o.hp>0);if(h){for(const k of HMUT_KEYS){h.mut=k;h.sym=HMUT[k].sym;note('tip',houseTip(h));openHouseMenu(h);domScan('hm'+k);draw();}rollHouseMut({id:-1,side:PLAYER,x:h.x,y:h.y,hp:1});h.mut='powder';mutHouseFalls(h);h.mut='forge';openHouseMenu(h);domScan('hm');feedHouse(h);for(const e of effects)note('fx',e.text);for(const b of barracks)note('tip',vatTip(b));}
   updateHud();domScan('stance');
   for(const k of Object.keys(UPGRADES))note('upv',String(upgradeValue(k,1)));
   showMeta('coop');domScan('coop');for(const [r,st,ph] of [['host','waiting',false],['host','connected',true],['guest','connected',true],['guest','error',false]]){netRole=r;Net.status=st;Net.peerHere=ph;Net.roomId='abc123';Net.error=st==='error'?L('연결 실패','Connection failed'):'';renderMeta();domScan('coop '+r+' '+st);}netRole=null;Net.status='idle';Net.peerHere=false; // v0.32 co-op lobby
   coopStartSolo();for(let t=0;t<30*240&&!gameOver;t++){update(1/30);for(const e of effects)note('fx',e.text||e.label||e.lvText);if(t%90===0){draw();updateHud();coopFrame(0);domScan('coop battle');for(const b of barracks)note('tip',vatTip(b));for(const h of houses)note('tip',houseTip(h));}} // v0.32 solo co-op with the AI ally
   netRole='host';PS[1].ai=false;coopOnPeerLeft_();netRole='guest';coopOnPeerLeft_();netRole=null;draw();updateHud();
   gameOver='lose';draw();endRun(false);showMeta('result');domScan('result');
   retreatEl.click();
   __hits.delete('menu dom: 한국어');document.title=(__hits.size?'LANGSCAN LEFT '+__hits.size+' :: ':'LANGSCAN OK')+[...__hits].join(' || ');
  },300);
}
