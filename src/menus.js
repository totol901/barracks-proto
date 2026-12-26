'use strict';
const MUSOU_MENU = false; // v0.31: 무쌍 모드 is shelved; true shows the mode toggle again
// Meta screens: main menu, tiers, collection, deck, upgrades, result; deck row; retreat.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- meta screens (main menu, tiers, collection, deck, upgrades, run result) ----------------
let metaScreen = null, confirmReset = false, confirmRetreat = false;
const metaEl = document.getElementById('meta'), metaBox = document.getElementById('metabox');
const CRY = '\u25C6'; // crystal sign
const cryTxt = n => '<span class="cry">' + n + ' ' + CRY + '</span>';
const typeName = c => HERO_TYPES[CHARS[c].type].name;
const btPips = bt => '<span class="pips" title="' + L('돌파 ', 'Breakthrough ') + bt + '/' + BT_MAX + L(' (1, 3, 5에서 패시브 강화)', ' (passive powers up at 1, 3, 5)') + '">' +
  Array.from({ length: BT_MAX }, (_, i) => '<i class="' + (i < bt ? 'on' : '') + (BT_RANKS.includes(i + 1) ? ' rk' : '') + '"></i>').join('') + '</span>';
const nextUnlock = bt => BT_RANKS.find(b => b > bt);
function tierInfo(t) {
  return L('적 솥 ' + tierSpawn(t).toFixed(2) + '초마다', 'Enemy slime every ' + tierSpawn(t).toFixed(2) + ' s') + (tierEnemyPower(t) ? L(', 슬라임 HP +', ', slime HP +') + tierEnemyPower(t) * HP_PER_POWER : '') +
    L('<br>적 영웅 ' + tierHeroInterval(t).toFixed(1) + '초마다', '<br>Enemy hero every ' + tierHeroInterval(t).toFixed(1) + ' s') +
    (tierStar2(t) ? ', 2\u2605 ' + pct(tierStar2(t)) : '') + (tierStar3(t) ? ', 3\u2605 ' + pct(tierStar3(t)) : '') +
    L('<br>크리스탈 x', '<br>Crystals x') + tierCrystalMult(t);
}
function charCard(c, extra, cls) {
  const ch = CHARS[c], o = save.owned[c], bt = o ? o.bt : 0, rk = btRank(bt), nu = nextUnlock(bt);
  return '<div class="cc ' + (cls || '') + (o ? '' : ' locked') + '" data-c="' + c + '"><span class="ty">' + typeName(c) + '</span>' +
    '<span class="nm" style="color:' + ch.color + '">' + HERO_TYPES[ch.type].letter + ' ' + ch.name + '</span><br>' +
    (o ? 'Lv ' + o.lvl + '/' + LEVEL_MAX + ' &nbsp;' + btPips(bt) : '<span class="note">' + L('미보유. 런이 끝난 뒤 뽑기로 얻으세요.', 'Not owned yet. Win it in the pulls after a run.') + '</span>') +
    '<div class="ps">' + passiveText(c, rk) + '</div>' +
    '<div class="nx">' + (nu ? L('돌파 ', 'Breakthrough ') + nu + ': ' + passiveText(c, btRank(nu)) : L('패시브 최대', 'Passive maxed')) + '</div>' + (extra || '') + '</div>';
}
// v0.18 language toggle on the main menu: saved in save.lang; a ?lang= in the URL wins, so it is rewritten too
const langBtn = (l, label) => '<button class="mb small" data-act="lang" data-arg="' + l + '"' + (LANG === l ? ' style="border-color:#ffd24a;color:#ffd24a"' : '') + '>' + label + '</button>';
function setLang(l) {
  if (l !== 'ko' && l !== 'en') return;
  save.lang = l; writeSave();
  if (l === LANG) { renderMeta(); return; }
  const u = new URL(location.href);
  if (u.searchParams.has('lang') || !storageOk) { u.searchParams.set('lang', l); location.replace(u.href); } else location.reload();
}
function renderMeta() {
  metaEl.className = metaScreen ? 'on' : '';
  if (!metaScreen) return;
  const top = '<div class="bar"><span></span><span>' + cryTxt(save.crystals) + '</span></div>';
  const back = '<div style="margin-top:14px"><button class="mb" data-act="menu">\u2190 ' + L('메뉴', 'Menu') + '</button></div>';
  let h = '';
  if (/^ex/.test(metaScreen)) h = exHtml(metaScreen); // v0.34 expedition
  else if (metaScreen === 'menu') {
    const tiersOpen = save.maxTier > 1 ? L('티어 1-', 'tiers 1-') + save.maxTier : L('티어 1', 'tier 1');
    h = '<h2>' + L('배럭의 비밀', 'Secret of the Barracks') + ' <span class="note" id="menuver">' + GAME_VERSION + '</span></h2><div class="sub">' +
        L('슬라임 솥, 영웅, 합체, 땅따먹기. 이웃 영주들의 땅을 하나씩 삼키고 왕도의 찬탈왕을 솥에 넣으세요. 매 런마다 크리스탈과 영웅 뽑기 ' + PULLS_PER_RUN + '번을 받습니다.',
          'Slime cauldrons, heroes, merges and a land grab. Swallow your neighbors\' lands one by one, then put the Usurper King in the pot. Every run pays crystals and ' + PULLS_PER_RUN + ' hero pulls.') + '</div>' + top +
      '<div style="margin:0 0 6px">' + langBtn('ko', '한국어') + langBtn('en', 'English') + ' <button class="mb small" data-act="calm"' + (save.calm ? ' style="border-color:#ffd24a;color:#ffd24a"' : '') + '>' + L('움직임 줄이기: ', 'Reduce motion: ') + (save.calm ? L('켬', 'on') : L('끔', 'off')) + '</button></div>' +
      (MUSOU_MENU ? '<button class="mb big" data-act="mode"' + (save.musou ? ' style="border-color:#ffd24a;color:#ffd24a"' : '') + '>' + L('모드: ', 'Mode: ') + (save.musou ? L('\u2694 무쌍', '\u2694 Musou') : L('일반', 'Classic')) + ' <span class="note">(' + (save.musou ? L('슬라임 없이 영웅만, 땅은 정복으로', 'heroes only, no slimes, land by conquest') : L('솥과 슬라임과 영웅', 'cauldrons, slimes and heroes')) + L(', 눌러서 바꾸기', ', tap to switch') + ')</span></button>' : '') + // v0.31: 무쌍 toggle hidden (MUSOU_MENU)
      '<button class="mb big" data-act="exopen" style="border-color:#9ff0c0;color:#9ff0c0">\uD83E\uDDED ' + L('원정', 'Expedition') + ' <span class="note">(' + exMenuNote() + ')</span></button>' + // v0.34
      '<button class="mb big" data-act="play">\u25B6 ' + L('정복 지도', 'Conquest map') + ' <span class="note">(' + L('땅 ', 'lands ') + save.map.owned.length + '/' + REGIONS.length + ')</span></button>' +
      '<button class="mb big" data-act="coop">\uD83D\uDC65 ' + L('같이 하기', 'Co-op') + ' <span class="note">(' + L('친구와 링크 하나로, 솥 하나씩', 'one link, a cauldron each') + ')</span></button>' + // v0.32 online co-op
      '<button class="mb big" data-act="tutorial">' + L('튜토리얼', 'Tutorial') + ' <span class="note">(' + L('2분, 집사가 안내', '2 minutes, the butler shows you around') + (save.tutorial ? ' \u2714' : '') + ')</span></button>' +
      '<button class="mb big" data-act="tiers">' + L('연습 전투', 'Practice battle') + ' <span class="note">(' + L('티어 선택, ' + tiersOpen + ' 열림', 'pick a tier, ' + tiersOpen + ' open') + ')</span></button>' +
      '<button class="mb big" data-act="intro">' + L('이야기: 배럭의 비밀', 'Story: Secret of the Barracks') + '</button>' +
      '<button class="mb big" data-act="collection">' + L('컬렉션', 'Collection') + ' <span class="note">(' + L('캐릭터 ', 'characters ') + ownedCount() + '/' + CHAR_KEYS.length + ')</span></button>' +
      '<button class="mb big" data-act="cards">\u2728 ' + L('카드 덱', 'Card deck') + ' <span class="note">(' + L('번뜩임 ', 'epiphanies ') + saveCards().pend.length + L(', 손보기 ', ', edits ') + saveCards().tok + ')</span></button>' +
      '<button class="mb big" data-act="deck">' + L('덱', 'Deck') + ' <span class="note">(' + save.deck.length + '/' + deckSlots() + L('칸', ' slots') + ')</span></button>' +
      '<button class="mb big" data-act="upgrades">' + L('업그레이드', 'Upgrades') + ' <span class="note">(' + L('슬라임과 솥', 'slimes and cauldrons') + ')</span></button>' +
      '<button class="mb big warn" data-act="reset">' + (confirmReset ? L('한 번 더 누르면 모든 진행 삭제', 'Click again to wipe all progress') : L('저장 초기화', 'Reset save')) + '</button>' +
      '<div class="note" style="margin-top:10px">' + L('플레이한 런: ', 'Runs played: ') + save.runs + L('. 클리어한 티어: ', '. Tiers cleared: ') + (save.cleared.slice().sort((a, b) => a - b).join(', ') || L('없음', 'none')) + '.' +
      (storageOk ? L(' 진행 상황은 이 브라우저에 저장됩니다.', ' Progress is saved in this browser.') : ' <b style="color:#ff8866">' + L('저장소가 막혀 있습니다: 진행 상황은 이 페이지를 닫을 때까지만 유지됩니다.', 'Storage is blocked: progress only lasts until you close this page.') + '</b>') + '</div>';
  } else if (metaScreen === 'tiers') {
    h = '<h2>' + L('난이도 티어 선택', 'Pick a difficulty tier') + '</h2><div class="sub">' + L('티어를 이기면 다음 티어가 열립니다. 내 덱: ', 'Beat a tier to unlock the next. Your deck: ') +
        save.deck.map(c => '<b style="color:' + CHARS[c].color + '">' + CHARS[c].name + '</b>').join(', ') + '.</div>' + top + '<div class="grid5">' +
      Array.from({ length: TIER_MAX }, (_, i) => i + 1).map(t => '<button class="mb tierb" data-act="tier" data-arg="' + t + '"' + (t > save.maxTier ? ' disabled' : '') +
        '><b>' + L('티어 ', 'Tier ') + t + '</b>' + (save.cleared.includes(t) ? ' \u2714' : t > save.maxTier ? ' \uD83D\uDD12' : '') + '<br>' + tierInfo(t) + '</button>').join('') + '</div>' + back;
  } else if (metaScreen === 'coop') { h = coopLobbyHtml();
  } else if (metaScreen === 'tutoffer') { h = tutOfferHtml();
  } else if (metaScreen === 'tutdone') { h = tutDoneHtml();
  } else if (metaScreen === 'intro') {
    h = '<h2>' + L('배럭의 비밀', 'Secret of the Barracks') + '</h2>' + STORY_INTRO.map((l, i) => '<p style="font-size:' + (i ? 14 : 16) + 'px;line-height:1.6;margin:8px 0">' + l + '</p>').join('') +
      '<div style="margin-top:16px"><button class="mb big" data-act="map">\u25B6 ' + L('솥에 불 지피기', 'Light the cauldron') + '</button></div>';
  } else if (metaScreen === 'ending') {
    h = '<h2 style="color:#ffd24a">' + L('왕도 함락 \u00b7 솥의 왕', 'The capital falls \u00b7 King of the Cauldron') + '</h2>' + STORY_ENDING.map(l => '<p style="font-size:15px;line-height:1.6;margin:8px 0">' + l + '</p>').join('') +
      '<div class="note">' + L('지도는 그대로 남습니다. 빼앗긴 땅이 생기면 다시 싸우러 가세요.', 'The map stays as it is. If a land gets taken back, go fight for it again.') + '</div>' +
      '<div style="margin-top:16px"><button class="mb" data-act="map">' + L('지도', 'Map') + '</button><button class="mb" data-act="menu">' + L('메뉴', 'Menu') + '</button></div>';
  } else if (metaScreen === 'map') {
    h = '<h2>' + L('정복 지도', 'Conquest map') + '</h2><div class="sub">' + L('내 땅 옆의 땅만 칠 수 있습니다. 이기면 그 땅과 보너스가 내 것, 지면 적이 그 옆의 내 땅 하나를 되찾습니다 (본성은 안전). 땅을 고르면 아래에 영주와 규칙이 보입니다.',
        'You can only attack lands next to yours. Win and the land and its bonus are yours; lose and the enemy takes back one of your lands next to it (your keep is safe). Pick a land to see its lord and rules below.') + '</div>' +
      top + mapHtml() + regionPanel(mapSel) + '<div class="note" style="margin-top:6px">' + L('지금 받는 보너스: ', 'Current bonuses: ') + bonusSummary() + '</div>' + back;
  } else if (metaScreen === 'collection') {
    h = '<h2>' + L('컬렉션', 'Collection') + '</h2><div class="sub">' + L('레벨: 레벨마다 HP와 피해 +' + pct(LEVEL_BONUS) + ' (최대 ' + LEVEL_MAX + ', 즉 +' + pct(LEVEL_BONUS * (LEVEL_MAX - 1)) +
        '). 전투 중 3합체는 두 배가 되니 별이 여전히 가장 큰 도약입니다. 뽑기에서 중복이 나오면 돌파가 오르고, 돌파 ' + BT_RANKS.join(', ') +
        '에서 패시브가 강해집니다. 금색 테두리 점이 그 단계입니다.',
        'Levels: +' + pct(LEVEL_BONUS) + ' HP and damage per level (max ' + LEVEL_MAX + ', so +' + pct(LEVEL_BONUS * (LEVEL_MAX - 1)) +
        '). A merge of three in battle doubles everything, so stars are still the big jump. Duplicate pulls raise breakthrough; the passive powers up at breakthrough ' + BT_RANKS.join(', ') +
        '. The gold-ringed pips mark those steps.') + '</div>' + top + exVetSection() + '<h3>' + L('캐릭터', 'Characters') + '</h3><div class="grid3">' +
      CHAR_KEYS.map(c => {
        const o = save.owned[c];
        if (!o) return charCard(c);
        const hh = { isHero: true, char: c, type: CHARS[c].type, star: 1, lvl: o.lvl, rank: btRank(o.bt) };
        const cost = o.lvl < LEVEL_MAX ? levelCost(o.lvl) : 0;
        return charCard(c, '<div class="note">1\u2605: HP ' + fmt(heroMaxHp(hh)) + L(', 피해 ', ', damage ') + fmt(heroDmg(hh)) + (save.deck.includes(c) ? L(' \u00b7 덱에 있음', ' \u00b7 in deck') : '') + '</div>' +
          (o.lvl < LEVEL_MAX ? '<button class="mb small" data-act="lvl" data-arg="' + c + '"' + (save.crystals < cost ? ' disabled' : '') + '>' + L('레벨 업: ', 'Level up: ') + cost + ' ' + CRY + '</button>'
                             : '<span class="note">' + L('최대 레벨', 'Max level') + '</span>'), save.deck.includes(c) ? 'indeck' : '');
      }).join('') + '</div>' + back;
  } else if (metaScreen === 'cards') { // v0.31.1 번뜩임 and the hero card deck
    const c = saveCards(), card = k => DCARDS[k].icon + ' <b>' + DCARDS[k].name + '</b>' + savedUps(k).map(u => ' <span style="color:#ffe680">+' + u.name + '</span>').join('');
    h = '<h2>\u2728 ' + L('번뜩임 \u00b7 카드 덱', 'Epiphany \u00b7 Card deck') + '</h2><div class="sub">' + L('전투 중 영웅 카드는 저절로 쓰입니다. 이긴 땅마다 레벨업한 카드가 번뜩이고 (두 강화 중 하나, 시간 제한 없음), 덱 손보기 1회 (카드 빼기/넣기 또는 강화)를 얻습니다. 고른 것은 그 카드를 쓰는 모든 영웅에 남습니다.',
      'Hero cards play themselves in battle. Every won land makes the cards that leveled up flash (pick one of two upgrades, no timer) and gives one deck edit (take a card out / put it back, or upgrade one). Picks stay for every hero with that card.') + '</div>' + top +
      (c.pend.length ? '<h3 style="color:#ffe680">' + L('번뜩임! ', 'Epiphany! ') + c.pend.length + '</h3>' + c.pend.map(k => '<div class="cc" style="margin:6px 0">' + card(k) + ' <span class="note">(' + exTypeName(k) + ') ' + DCARDS[k].desc + '</span><div style="margin-top:4px">' +
        DCARDS[k].up.map((u, i) => '<button class="mb small" data-act="epi" data-arg="' + k + ':' + i + '">' + u.name + ' (' + epiText(u) + ')</button>').join(' ') + '</div></div>').join('') : '') +
      '<h3>' + L('덱 손보기: ', 'Deck edits: ') + c.tok + '</h3>' +
      Object.keys(TYPE_CARDS).map(t => '<div class="cc" style="margin:6px 0"><b>' + HERO_TYPES[t].letter + ' ' + HERO_TYPES[t].name + '</b> <span class="note">' + SYN[t].name + ' (2/3/4): ' + SYN[t].vals.map((v, i) => SYN[t].text(v, i + 2)).join(' / ') + '</span>' +
        TYPE_CARDS[t].map(k => '<div style="margin-top:4px' + (cardOff(k) ? ';opacity:0.5' : '') + '">' + card(k) + (cardOff(k) ? L(' (뺌)', ' (out)') : '') + ' <span class="note">' + DCARDS[k].desc + '</span>' +
          (c.tok > 0 ? ' <button class="mb small" data-act="dedit" data-arg="off:' + k + '">' + (cardOff(k) ? L('넣기', 'Put back') : L('빼기', 'Take out')) + '</button>' +
            ((c.ups[k] || []).length < EPI_MAX_UPS ? DCARDS[k].up.map((u, i) => ' <button class="mb small" data-act="dedit" data-arg="up:' + k + ':' + i + '">' + L('강화: ', 'Upgrade: ') + u.name + '</button>').join('') : '') : '') + '</div>').join('') + '</div>').join('') +
      (c.own.length ? '<div class="cc" style="margin:6px 0"><b>\uD83D\uDEA9 ' + L('배신자 카드', 'Mutineer cards') + '</b> <span class="note">' + L('반란을 이겨 내고 얻음 (최대 ', 'won by surviving a mutiny (max ') + EX.ownMax + ')</span>' + c.own.map(k => '<div style="margin-top:4px' + (cardOff(k) ? ';opacity:0.5' : '') + '">' + card(k) + (cardOff(k) ? L(' (뺌)', ' (out)') : '') + ' <span class="note">' + DCARDS[k].desc + '</span>' + (c.tok > 0 ? ' <button class="mb small" data-act="dedit" data-arg="off:' + k + '">' + (cardOff(k) ? L('넣기', 'Put back') : L('빼기', 'Take out')) + '</button>' : '') + '</div>').join('') + '</div>' : '') + // v0.34
      '<div style="margin-top:14px">' + (lastResult && !lastResult.ex ? '<button class="mb" data-act="result">\u2190 ' + L('결과', 'Result') + '</button>' : '') + '<button class="mb" data-act="menu">' + L('메뉴', 'Menu') + '</button></div>';
  } else if (metaScreen === 'deck') {
    h = '<h2>' + L('덱', 'Deck') + '</h2><div class="sub">' + L('캐릭터를 클릭해 덱에 넣거나 뺍니다. 런 중 상점에는 덱 캐릭터만 나오고, 3합체에는 같은 캐릭터 3명이 필요하니 ' +
        '덱이 작을수록 합체가 자주 일어납니다. 칸은 컬렉션과 함께 늘어납니다: ' + DECK_MIN_SLOTS + '칸부터 ' + DECK_MAX_SLOTS + '칸까지.',
        'Click a character to add or remove it. The shop only offers deck characters during a run, and a merge needs three of the same character, ' +
        'so a smaller deck merges more often. Slots grow with your collection: from ' + DECK_MIN_SLOTS + ' up to ' + DECK_MAX_SLOTS + '.') + '</div>' +
      '<div class="bar"><b>' + save.deck.length + ' / ' + deckSlots() + L('칸 사용', ' slots used') + '</b><span>' + cryTxt(save.crystals) + '</span></div><div class="grid3">' +
      CHAR_KEYS.filter(c => save.owned[c]).map(c => charCard(c, '', 'click' + (save.deck.includes(c) ? ' indeck' : ''))).join('') + '</div>' + back;
  } else if (metaScreen === 'upgrades') {
    h = '<h2>' + L('업그레이드', 'Upgrades') + '</h2><div class="sub">' + L('모든 런에서 내 슬라임과 솥에 적용되는 영구 강화.', 'Permanent boosts for your slimes and cauldrons in every run.') + '</div>' + top +
      Object.entries(UPGRADES).map(([k, u]) => {
        const l = save.up[k], max = l >= u.max;
        return '<div class="uprow"><b>' + u.name + '</b><span>' + l + ' / ' + u.max + '</span><span>' + u.desc + ': <b>' + upgradeValue(k, l) + '</b>' +
          (max ? L(' (최대)', ' (max)') : ' \u2192 <b style="color:#9f9">' + upgradeValue(k, l + 1) + '</b>') + '</span>' +
          (max ? '<span class="note">' + L('최대', 'Max') + '</span>' : '<button class="mb small" data-act="upg" data-arg="' + k + '"' + (save.crystals < u.cost[l] ? ' disabled' : '') + '>' + L('구매: ', 'Buy: ') + u.cost[l] + ' ' + CRY + '</button>') + '</div>';
      }).join('') + back;
  } else if (metaScreen === 'result' && lastResult) {
    const r = lastResult, w = r.rw;
    const cq = r.conq, rg = cq ? REGIONS[cq.region] : null;
    h = '<h2 style="color:' + (r.win ? '#ffd24a' : '#ff8866') + '">' + (r.win ? L('승리', 'Victory') : L('패배', 'Defeat')) + (rg ? ' \u00b7 ' + rg.name : L(' \u00b7 티어 ', ' \u00b7 Tier ') + r.tier) + '</h2>' +
      (cq ? '<div style="font-size:15px;color:#d9a0ff;margin:4px 0 6px">' + cq.line + '</div><div class="sub">' +
        (cq.win ? L(rg.name + '이(가) 내 땅이 되었습니다', rg.name + ' is yours now') + (rg.bonus ? ': <b style="color:#9f9">' + BONUS_TEXT[rg.bonus.kind](rg.bonus.n) + '</b>' : '') + '.'
                : cq.lost !== null ? '<b style="color:#ff8866">' + REGIONS[cq.lost].name + '</b>' + L('을(를) 빼앗겼습니다', ' was taken from you') + (REGIONS[cq.lost].bonus ? ' (' + L(BONUS_TEXT[REGIONS[cq.lost].bonus.kind](REGIONS[cq.lost].bonus.n) + ' 잃음', 'lost ' + BONUS_TEXT[REGIONS[cq.lost].bonus.kind](REGIONS[cq.lost].bonus.n)) + ')' : '') + '.'
                : L('잃은 땅은 없습니다. 이번엔.', 'No land lost. This time.')) + '</div>' : '') +
      '<div class="sub">' + L('시간 ', 'Time ') + Math.floor(r.time / 60) + ':' + String(Math.floor(r.time % 60)).padStart(2, '0') + L(', 적 솥 피해 ', ', enemy cauldron damage ') + pct(r.progress) + '.</div>' + top +
      '<h3>' + L('크리스탈 +', 'Crystals +') + w.crystals + ' ' + CRY + '</h3><div class="note">(' + L('기본 ', 'base ') + w.base + L(' + 시간 ', ' + time ') + w.timePart + L(' + 솥 피해 ', ' + cauldron damage ') + w.prog +
        (w.winPart ? L(' + 승리 ', ' + win ') + w.winPart : '') + ') x' + w.mult + L(' 티어 보너스', ' tier bonus') + '</div>' +
      (r.newStage ? newFeatCard(r.newStage) : '') +
      (r.unlocked ? '<h3 style="color:#9f9">' + L('티어 ' + r.unlocked + ' 열림!', 'Tier ' + r.unlocked + ' unlocked!') + '</h3>' : '') +
      '<h3>' + L('영웅 뽑기', 'Hero pulls') + '</h3>' + (r.chests ? chestRow(r.chests) + (r.chests.some(c => !c.open) ? '<button class="mb" data-act="chall">' + L('모두 열기', 'Open all') + '</button>' : '') : '<div class="grid3">' + r.pulls.map(p => {
        const ch = CHARS[p.c];
        const tag = p.kind === 'new' ? '<span style="color:#9f9">' + L('신규!', 'New!') + '</span>' + (save.deck.includes(p.c) ? L(' (덱에 추가됨)', ' (added to deck)') : '')
          : p.kind === 'bt' ? L('돌파 ', 'Breakthrough ') + p.bt + (p.unlock ? ' <span style="color:#ff9e5e">' + L('패시브 강화!', 'Passive up!') + '</span>' : '')
          : L('최대 돌파: +', 'Max breakthrough: +') + BT_MAXED_REFUND + ' ' + CRY;
        return '<div class="cc pull"><div class="nm" style="color:' + ch.color + '">' + HERO_TYPES[ch.type].letter + ' ' + ch.name + '</div><div class="tag">' + tag + '</div>' +
          '<div class="ps">' + passiveText(p.c, btRank(charBt(p.c))) + '</div></div>';
      }).join('') + '</div>') + '<div style="margin-top:14px">' +
      (cq ? (cq.ending ? '<button class="mb" data-act="ending">\u265B ' + L('결말 보기', 'See the ending') + '</button>' : '<button class="mb" data-act="map">\u25B6 ' + L('정복 지도', 'Conquest map') + '</button>') :
      '<button class="mb" data-act="tier" data-arg="' + r.tier + '">' + L('티어 ' + r.tier + ' 다시 하기', 'Replay tier ' + r.tier) + '</button>' +
      (r.win && r.tier < TIER_MAX && r.tier + 1 <= save.maxTier ? '<button class="mb" data-act="tier" data-arg="' + (r.tier + 1) + '">' + L('다음: 티어 ', 'Next: tier ') + (r.tier + 1) + '</button>' : '')) +
      '<button class="mb" data-act="collection">' + L('컬렉션', 'Collection') + '</button><button class="mb" data-act="menu">' + L('메뉴', 'Menu') + '</button></div>';
    if (r.win && (saveCards().pend.length || saveCards().tok)) h = h.replace('<div style="margin-top:14px">', '<div style="margin-top:14px"><button class="mb" data-act="cards" style="border-color:#ffe680;color:#ffe680">\u2728 ' + L('번뜩임', 'Epiphany') + (saveCards().pend.length ? ' (' + saveCards().pend.length + ')' : '') + '</button>'); // v0.31.1
  }
  metaBox.classList.toggle('calm', !!save.calm); metaBox.innerHTML = h;
}
// ---- v0.16 conquest map screen (absolute-positioned nodes over an SVG of the roads) ----
let mapSel = null;
function mapHtml() {
  const W = 820, H = 400, st = r => regionOwned(r) ? 'own' : regionAttackable(r) ? 'open' : 'far';
  const col = { own: '#3d6fd8', open: '#c8503c', far: '#4a4f5c' };
  const lines = REGION_EDGES.map(([a, b]) => '<line x1="' + REGIONS[a].x + '" y1="' + REGIONS[a].y + '" x2="' + REGIONS[b].x + '" y2="' + REGIONS[b].y +
    '" stroke="' + (regionOwned(a) && regionOwned(b) ? '#5f8fe8' : '#555b68') + '" stroke-width="4" stroke-dasharray="' + (regionOwned(a) || regionOwned(b) ? '0' : '6 6') + '"/>').join('');
  const nodes = REGIONS.map((g, r) => {
    const s = st(r), sel = mapSel === r;
    return '<div data-act="region" data-arg="' + r + '" title="' + g.name + '" style="position:absolute;left:' + (g.x - 34) + 'px;top:' + (g.y - 34) + 'px;width:68px;text-align:center;cursor:pointer">' +
      '<div style="margin:0 auto;width:' + (g.capital ? 54 : 46) + 'px;height:' + (g.capital ? 54 : 46) + 'px;border-radius:50%;background:' + col[s] + ';border:3px solid ' + (sel ? '#ffd24a' : g.capital ? '#d9a0ff' : '#222') +
      ';font:bold ' + (g.capital ? 22 : 19) + 'px/' + (g.capital ? 48 : 40) + 'px \'Malgun Gothic\',sans-serif;color:#fff;box-shadow:0 0 ' + (s === 'open' ? '10px #ff8866' : '0 #000') + '">' + g.letter + '</div>' +
      '<div style="font-size:11px;color:' + (s === 'far' ? '#889' : '#eee') + ';white-space:nowrap;margin-left:-20px;margin-right:-20px">' + g.name + (r && g.tier ? ' <span style="color:#ff9e5e">T' + g.tier + '</span>' : '') + '</div></div>';
  }).join('');
  return '<div style="position:relative;width:' + W + 'px;height:' + H + 'px;margin:6px auto;background:radial-gradient(circle at 50% 50%,#2a2f24,#16181d);border:1px solid #444a57;border-radius:8px">' +
    '<svg width="' + W + '" height="' + H + '" style="position:absolute;left:0;top:0">' + lines + '</svg>' + nodes + '</div>' +
    '<div class="note" style="text-align:center"><span style="color:#7fb4ff">\u25CF ' + L('내 땅', 'yours') + '</span> &nbsp; <span style="color:#ff8866">\u25CF ' + L('칠 수 있음', 'can attack') + '</span> &nbsp; <span style="color:#889">\u25CF ' + L('아직 멂', 'out of reach') + '</span></div>';
}
function regionPanel(r) {
  if (r === null || !REGIONS[r]) return '<div class="cc" style="margin-top:8px">' + L('땅을 클릭하세요. 붉게 빛나는 땅을 칠 수 있습니다.', 'Click a land. You can attack the ones glowing red.') + '</div>';
  const g = REGIONS[r], own = regionOwned(r), can = regionAttackable(r);
  return '<div class="cc" style="margin-top:8px;font-size:13px"><span class="nm" style="font-size:15px">' + g.name + '</span>' + (g.capital ? ' <span style="color:#d9a0ff">(' + L('왕도', 'capital') + ')</span>' : '') +
    L(' \u00b7 영주 ', ' \u00b7 Lord ') + '<b>' + g.lord + '</b>' + (g.tier ? L(' \u00b7 난이도 ', ' \u00b7 Difficulty ') + '<b style="color:#ff9e5e">' + L('티어 ', 'Tier ') + g.tier + '</b>' : '') +
    '<div style="color:#d9a0ff;margin:4px 0">\u201C' + g.taunt + '\u201D</div>' +
    (g.rule ? '<div>' + L('특수 규칙: ', 'Special rule: ') + '<b style="color:#ffcc66">' + RULES[g.rule].name + '</b> (' + RULES[g.rule].desc + ')</div>' : '') +
    (g.tier ? '<div>' + L('보상: ', 'Reward: ') + (g.bonus ? '<b style="color:#9f9">' + BONUS_TEXT[g.bonus.kind](g.bonus.n) + '</b>' + L(' (갖고 있는 동안 계속)', ' (for as long as you hold it)') : '<b style="color:#ffd24a">' + L('결말', 'the ending') + '</b>') + L(', 크리스탈 x', ', crystals x') + tierCrystalMult(g.tier) + '</div>' : '') +
    '<div style="margin-top:6px">' + (r === HOME_REGION ? '<span class="note">' + L('내 본성. 빼앗기지 않습니다.', 'Your keep. It can\'t be taken.') + '</span>' : own ? '<span style="color:#7fb4ff">' + L('내 땅', 'Yours') + '</span>' :
      can ? '<button class="mb" data-act="attack" data-arg="' + r + '">\u2694 ' + L('쳐들어가기', 'Attack') + '</button>' : '<span class="note">' + L('이웃 땅을 먼저 차지하세요.', 'Take a neighboring land first.') + '</span>') + '</div></div>';
}
function bonusSummary() {
  const t = Object.keys(BONUS_TEXT).map(k => regionBonus(k) ? BONUS_TEXT[k](regionBonus(k)) : '').filter(Boolean);
  return t.length ? t.join(', ') : L('없음', 'none');
}
function showMeta(scr) { if (scr === 'result' && lastResult && lastResult.ex) scr = save.exp ? EX_SCREEN[save.exp.stage] : 'menu'; // v0.34
  metaScreen = scr; if (scr !== 'menu') confirmReset = false; renderMeta(); }
function startRun(t, region) {
  const rg = region === undefined || region === null ? null : REGIONS[region];
  if (rg ? !regionAttackable(region) : t < 1 || t > save.maxTier || !save.deck.length) return false;
  runRegion = rg ? region : null; runRule = rg ? rg.rule : null;
  runTier = rg ? rg.tier : t;
  musou = !!save.musou; // v0.30
  stage = stageFor(runRegion); if (unlockOn) v17 = true; // v0.23: slots, cleave, cards from the very first land // v0.19: what this run shows (src/guide.js)
  reset(); paused = false; confirmRetreat = false;
  renderDeckRow(); showMeta(null);
  return true;
}
function metaAction(act, arg) {
  if (String(act).startsWith('coop')) { coopAction(act); return; } // v0.32 co-op lobby
  if (/^(ex|ch(open|all)$)/.test(act)) { exAction(act, arg); return; } // v0.34 expedition and chests
  if (act === 'cards' || act === 'result') { showMeta(act); return; } // v0.31.1
  if (act === 'epi') { const [k, i] = arg.split(':'); epiPick(k, +i); renderMeta(); return; }
  if (act === 'dedit') { const [a, k, i] = arg.split(':'); deckEdit(a, k, +i); renderMeta(); return; }
  if (act === 'menu' || act === 'tiers' || act === 'collection' || act === 'deck' || act === 'upgrades') { if (act !== 'menu') confirmReset = false; showMeta(act); return; }
  if (act === 'tier') { startRun(+arg); return; }
  if (act === 'tutorial') { startTutorial(); return; }
  if (act === 'tutskip') { save.tutorial = true; writeSave(); metaAction('play'); return; }
  if (act === 'play' && !save.tutorial) { showMeta('tutoffer'); return; }
  if (act === 'play') { if (save.map.intro) metaAction('map'); else showMeta('intro'); return; }
  if (act === 'intro' || act === 'ending') { showMeta(act); return; }
  if (act === 'map') {
    if (!save.map.intro) { save.map.intro = true; writeSave(); }
    if (mapSel === null || regionOwned(mapSel)) { const a = REGIONS.findIndex((g, r) => regionAttackable(r)); mapSel = a >= 0 ? a : null; }
    showMeta('map'); return;
  }
  if (act === 'region') { mapSel = +arg; renderMeta(); return; }
  if (act === 'attack') { startRun(0, +arg); return; }
  if (act === 'lang') { setLang(arg); return; }
  if (act === 'mode') { save.musou = !save.musou; writeSave(); renderMeta(); return; } // v0.30 무쌍 모드
  if (act === 'calm') { save.calm = !save.calm; writeSave(); renderMeta(); return; } // v0.25 reduce motion: no shake or flash
  if (act === 'lvl') levelUp(arg);
  else if (act === 'upg') buyUpgrade(arg);
  else if (act === 'toggle') toggleDeck(arg);
  else if (act === 'reset') {
    if (!confirmReset) confirmReset = true;
    else { confirmReset = false; save = freshSave(); save.lang = LANG; writeSave(); notify(L('저장이 초기화되었습니다', 'Save wiped')); }
  }
  renderMeta();
}
metaBox.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) { metaAction(b.dataset.act, b.dataset.arg); return; }
  const c = e.target.closest('.cc.click');
  if (c && metaScreen === 'deck') metaAction('toggle', c.dataset.c);
});
// ---- v0.32 co-op lobby (transport and #netstat in src/net.js, the game itself in src/coop.js) ----
let coopJoinText = '', coopCopied = false;
const coopEsc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
function coopLobbyHtml() {
  const back = '<div style="margin-top:14px"><button class="mb" data-act="coopback">\u2190 ' + L('메뉴', 'Menu') + '</button></div>';
  let h = '<h2>\uD83D\uDC65 ' + L('같이 하기', 'Co-op') + '</h2><div class="sub">' +
    L('친구와 둘이 한 판: 각자 솥 하나와 영웅들을 맡아 같은 적과 싸웁니다. 방을 만든 쪽 (호스트)의 브라우저가 게임을 돌리고, 친구는 링크 하나로 들어옵니다. 설치도 가입도 없습니다.',
      'Two players, one battle: you each run a cauldron and its heroes against the same enemy. The host\'s browser runs the game; your friend joins with one link. Nothing to install, no account.') + '</div>';
  if (!netRole) {
    return h + '<button class="mb big" data-act="coopsolo">' + L('혼자 하기', 'Play solo') + ' <span class="note">(' + L('AI 동료가 아래 솥을 맡음', 'an AI ally runs the bottom cauldron') + ')</span></button>' +
      '<button class="mb big" data-act="coophost">' + L('방 만들기', 'Host a room') + ' <span class="note">(' + L('링크를 친구에게 보내기', 'then send the link to a friend') + ')</span></button>' +
      '<h3>' + L('친구 방에 들어가기', 'Join a friend\'s room') + '</h3><div class="coopjoin"><input id="coopjoin" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' +
      L('받은 링크나 방 코드를 붙여 넣기', 'Paste the link or the room code') + '" value="' + coopEsc(coopJoinText) + '"><button class="mb" data-act="coopjoin">' + L('들어가기', 'Join') + '</button></div>' + back;
  }
  const host = netRole === 'host', here = Net.peerHere, st = Net.status;
  const stText = { idle: L('연결 안 됨', 'Not connected'), connecting: host ? L('방을 여는 중...', 'Opening the room...') : L('호스트에 연결하는 중...', 'Connecting to the host...'),
    waiting: L('방이 열렸습니다. 친구를 기다리는 중...', 'Room open. Waiting for your friend...'), connected: L('연결됨', 'Connected'),
    closed: host ? L('친구가 나갔습니다. 방은 열려 있어 다시 들어올 수 있습니다.', 'Your friend left. The room stays open, they can join again.') : L('호스트가 나갔습니다', 'The host left'),
    error: L('연결 실패', 'Connection failed') }[st] || st;
  const stCol = here ? '#9f9' : st === 'error' || st === 'closed' ? '#ff8866' : '#ffd24a';
  const row = (who, on, extra) => '<div class="coopp"><span>' + who + '</span><span style="color:' + (on ? '#9f9' : '#889') + '">' + (on ? '\u25CF ' + L('있음', 'here') : '\u25CB ' + L('없음', 'not here')) + (extra || '') + '</span></div>';
  h += '<div class="cc" style="max-width:560px;font-size:13px">' + L('상태: ', 'Status: ') + '<b style="color:' + stCol + '">' + stText + '</b>' +
    (st === 'error' && Net.error ? '<div style="color:#ff9a8a;margin-top:4px">' + coopEsc(Net.error) + '</div>' : '') + '</div>' +
    '<h3>' + L('플레이어', 'Players') + '</h3><div class="cc" style="max-width:360px">' +
    row(L('나', 'You') + ' <span class="note">(' + (host ? L('호스트', 'host') : L('손님', 'guest')) + ')</span>', true) +
    row(L('친구', 'Friend') + ' <span class="note">(' + (host ? L('손님', 'guest') : L('호스트', 'host')) + ')</span>', here, ' <span class="note" id="coopping">' + (here ? Net.ping + ' ms' : '') + '</span>') + '</div>';
  if (host && Net.roomId && (st === 'waiting' || st === 'connected' || st === 'closed')) {
    h += '<h3>' + L('이 링크를 친구에게 보내세요', 'Send this link to your friend') + '</h3><div class="coopjoin"><input id="cooplink" type="text" readonly value="' + coopEsc(Net.shareLink()) + '">' +
      '<button class="mb" data-act="coopcopy">' + (coopCopied ? L('복사됨 \u2714', 'Copied \u2714') : L('복사', 'Copy')) + '</button>' +
      (navigator.share ? '<button class="mb" data-act="coopshare">' + L('공유', 'Share') + '</button>' : '') + '</div>' +
      '<div class="note" style="margin-top:4px">' + L('방 코드: ', 'Room code: ') + '<b style="color:#ddd;font-size:13px">' + Net.roomId + '</b>' + L(' (친구가 직접 입력해도 됩니다)', ' (your friend can also type it in)') + '</div>';
  }
  if (host && st !== 'error') h += '<button class="mb big" data-act="coopstart"' + (here ? '' : ' disabled') + ' style="margin-top:12px' + (here ? ';border-color:#ffd24a;color:#ffd24a' : '') + '">\u25B6 ' + L('시작', 'Start') + '</button>' +
    '<div class="note">' + L('친구가 도중에 나가면 친구의 솥은 AI 동료가 이어서 맡습니다.', 'If your friend leaves mid-game, an AI ally takes over their cauldron.') + '</div>';
  if (!host && here) h += '<div class="cc" style="max-width:560px;margin-top:10px;color:#ffd24a">' + L('호스트가 시작하기를 기다리는 중...', 'Waiting for the host to start...') + '</div>';
  if (st === 'error' || (!host && st === 'closed')) h += '<button class="mb" data-act="coopretry" style="margin-top:10px">' + L('다시 하기', 'Try again') + '</button>';
  return h + back;
}
function coopCopy() {
  const link = Net.shareLink(), el = document.getElementById('cooplink');
  const done = () => { coopCopied = true; renderMeta(); };
  const fallback = () => { // old browsers / no clipboard permission: select the text, execCommand, and if even that fails the text stays selected
    if (!el) return;
    el.focus(); el.select(); try { el.setSelectionRange(0, link.length); } catch (e) { /* not a text input */ }
    try { if (document.execCommand('copy')) done(); } catch (e) { /* the user copies by hand */ }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, fallback); else fallback();
}
function coopAction(act) {
  if (act === 'coop') { coopCopied = false; showMeta('coop'); return; }
  if (act === 'coophost') { coopCopied = false; netRole = 'host'; Net.host(); }
  else if (act === 'coopjoin') {
    const el = document.getElementById('coopjoin'); if (el) coopJoinText = el.value.trim();
    if (!coopJoinText) { if (el) el.focus(); return; }
    netRole = 'guest'; Net.join(coopJoinText);
  } else if (act === 'coopcopy') { coopCopy(); return; }
  else if (act === 'coopshare') { if (navigator.share) navigator.share({ title: L('배럭의 비밀: 같이 하기', 'Secret of the Barracks: co-op'), url: Net.shareLink() }).catch(() => {}); return; }
  else if (act === 'coopstart') { if (netRole === 'host' && Net.peerHere && typeof coopHostStart === 'function') coopHostStart(); return; }
  else if (act === 'coopretry') { Net.close(); netRole = null; netDrawStat(); }
  else if (act === 'coopback') { Net.close(); netRole = null; netDrawStat(); showMeta('menu'); return; }
  renderMeta();
}
metaBox.addEventListener('input', e => { if (e.target.id === 'coopjoin') coopJoinText = e.target.value; });
metaBox.addEventListener('keydown', e => { if (e.target.id === 'coopjoin' && e.key === 'Enter') { e.preventDefault(); coopAction('coopjoin'); } });
// deck characters in the battle HUD
function renderDeckRow() {
  document.getElementById('tierv').textContent = (musou ? L('무쌍 \u00b7 ', 'Musou \u00b7 ') : '') + (exLive() ? L('원정 ', 'Expedition ') + (save.exp.leg + 1) + '/' + EX.legs + ' \u00b7 ' : '') + (runRegion !== null ? REGIONS[runRegion].name + L(' (티어 ', ' (tier ') + runTier + (runRule ? ', ' + RULES[runRule].name : '') + ')' : L('티어 ', 'Tier ') + runTier + (save.cleared.includes(runTier) ? ' \u2714' : ''));
  document.getElementById('deckrow').innerHTML = save.deck.map(c => '<span class="dchip" title="' + CHARS[c].name + ': ' + passiveText(c, btRank(charBt(c))) +
    '"><b style="color:' + CHARS[c].color + '">' + HERO_TYPES[CHARS[c].type].letter + '</b> ' + CHARS[c].name + ' <span style="color:#889">Lv' + charLvl(c) +
    (charBt(c) ? ' BT' + charBt(c) : '') + '</span></span>').join('');
}
const retreatEl = document.getElementById('retreat');
retreatEl.addEventListener('click', e => {
  e.currentTarget.blur();
  if (gameOver || metaScreen) return;
  if (!confirmRetreat) { confirmRetreat = true; retreatEl.textContent = L('한 번 더 누르면 후퇴', 'Click again to retreat'); return; }
  retreat();
});
function retreat() { confirmRetreat = false; gameOver = 'lose'; endRun(false); }
