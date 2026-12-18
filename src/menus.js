'use strict';
// Meta screens: main menu, tiers, collection, deck, upgrades, result; deck row; retreat.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- meta screens (main menu, tiers, collection, deck, upgrades, run result) ----------------
let metaScreen = null, confirmReset = false, confirmRetreat = false;
const metaEl = document.getElementById('meta'), metaBox = document.getElementById('metabox');
const CRY = '\u25C6'; // crystal sign
const cryTxt = n => '<span class="cry">' + n + ' ' + CRY + '</span>';
const typeName = c => HERO_TYPES[CHARS[c].type].name;
const btPips = bt => '<span class="pips" title="돌파 ' + bt + '/' + BT_MAX + ' (1, 3, 5에서 패시브 강화)">' +
  Array.from({ length: BT_MAX }, (_, i) => '<i class="' + (i < bt ? 'on' : '') + (BT_RANKS.includes(i + 1) ? ' rk' : '') + '"></i>').join('') + '</span>';
const nextUnlock = bt => BT_RANKS.find(b => b > bt);
function tierInfo(t) {
  return '적 솥 ' + tierSpawn(t).toFixed(2) + '초마다' + (tierEnemyPower(t) ? ', 슬라임 HP +' + tierEnemyPower(t) * HP_PER_POWER : '') +
    '<br>적 영웅 ' + tierHeroInterval(t).toFixed(1) + '초마다' +
    (tierStar2(t) ? ', 2\u2605 ' + pct(tierStar2(t)) : '') + (tierStar3(t) ? ', 3\u2605 ' + pct(tierStar3(t)) : '') +
    '<br>크리스탈 x' + tierCrystalMult(t);
}
function charCard(c, extra, cls) {
  const ch = CHARS[c], o = save.owned[c], bt = o ? o.bt : 0, rk = btRank(bt), nu = nextUnlock(bt);
  return '<div class="cc ' + (cls || '') + (o ? '' : ' locked') + '" data-c="' + c + '"><span class="ty">' + typeName(c) + '</span>' +
    '<span class="nm" style="color:' + ch.color + '">' + HERO_TYPES[ch.type].letter + ' ' + ch.name + '</span><br>' +
    (o ? 'Lv ' + o.lvl + '/' + LEVEL_MAX + ' &nbsp;' + btPips(bt) : '<span class="note">미보유. 런이 끝난 뒤 뽑기로 얻으세요.</span>') +
    '<div class="ps">' + passiveText(c, rk) + '</div>' +
    '<div class="nx">' + (nu ? '돌파 ' + nu + ': ' + passiveText(c, btRank(nu)) : '패시브 최대') + '</div>' + (extra || '') + '</div>';
}
function renderMeta() {
  metaEl.className = metaScreen ? 'on' : '';
  if (!metaScreen) return;
  const top = '<div class="bar"><span></span><span>' + cryTxt(save.crystals) + '</span></div>';
  const back = '<div style="margin-top:14px"><button class="mb" data-act="menu">\u2190 메뉴</button></div>';
  let h = '';
  if (metaScreen === 'menu') {
    h = '<h2>배럭의 비밀 <span class="note" id="menuver">' + GAME_VERSION + '</span></h2><div class="sub">슬라임 솥, 영웅, 합체, 땅따먹기. 이웃 영주들의 땅을 하나씩 삼키고 왕도의 찬탈왕을 솥에 넣으세요. 매 런마다 크리스탈과 영웅 뽑기 ' +
        PULLS_PER_RUN + '번을 받습니다.</div>' + top +
      '<button class="mb big" data-act="play">\u25B6 정복 지도 <span class="note">(땅 ' + save.map.owned.length + '/' + REGIONS.length + ')</span></button>' +
      '<button class="mb big" data-act="tiers">연습 전투 <span class="note">(티어 선택, ' + (save.maxTier > 1 ? '티어 1-' + save.maxTier : '티어 1') + ' 열림)</span></button>' +
      '<button class="mb big" data-act="intro">이야기: 배럭의 비밀</button>' +
      '<button class="mb big" data-act="collection">컬렉션 <span class="note">(캐릭터 ' + ownedCount() + '/' + CHAR_KEYS.length + ')</span></button>' +
      '<button class="mb big" data-act="deck">덱 <span class="note">(' + save.deck.length + '/' + deckSlots() + '칸)</span></button>' +
      '<button class="mb big" data-act="upgrades">업그레이드 <span class="note">(슬라임과 솥)</span></button>' +
      '<button class="mb big warn" data-act="reset">' + (confirmReset ? '한 번 더 누르면 모든 진행 삭제' : '저장 초기화') + '</button>' +
      '<div class="note" style="margin-top:10px">플레이한 런: ' + save.runs + '. 클리어한 티어: ' + (save.cleared.slice().sort((a, b) => a - b).join(', ') || '없음') + '.' +
      (storageOk ? ' 진행 상황은 이 브라우저에 저장됩니다.' : ' <b style="color:#ff8866">저장소가 막혀 있습니다: 진행 상황은 이 페이지를 닫을 때까지만 유지됩니다.</b>') + '</div>';
  } else if (metaScreen === 'tiers') {
    h = '<h2>난이도 티어 선택</h2><div class="sub">티어를 이기면 다음 티어가 열립니다. 내 덱: ' +
        save.deck.map(c => '<b style="color:' + CHARS[c].color + '">' + CHARS[c].name + '</b>').join(', ') + '.</div>' + top + '<div class="grid5">' +
      Array.from({ length: TIER_MAX }, (_, i) => i + 1).map(t => '<button class="mb tierb" data-act="tier" data-arg="' + t + '"' + (t > save.maxTier ? ' disabled' : '') +
        '><b>티어 ' + t + '</b>' + (save.cleared.includes(t) ? ' \u2714' : t > save.maxTier ? ' \uD83D\uDD12' : '') + '<br>' + tierInfo(t) + '</button>').join('') + '</div>' + back;
  } else if (metaScreen === 'intro') {
    h = '<h2>배럭의 비밀</h2>' + STORY_INTRO.map((l, i) => '<p style="font-size:' + (i ? 14 : 16) + 'px;line-height:1.6;margin:8px 0">' + l + '</p>').join('') +
      '<div style="margin-top:16px"><button class="mb big" data-act="map">\u25B6 솥에 불 지피기</button></div>';
  } else if (metaScreen === 'ending') {
    h = '<h2 style="color:#ffd24a">왕도 함락 \u00b7 솥의 왕</h2>' + STORY_ENDING.map(l => '<p style="font-size:15px;line-height:1.6;margin:8px 0">' + l + '</p>').join('') +
      '<div class="note">지도는 그대로 남습니다. 빼앗긴 땅이 생기면 다시 싸우러 가세요.</div>' +
      '<div style="margin-top:16px"><button class="mb" data-act="map">지도</button><button class="mb" data-act="menu">메뉴</button></div>';
  } else if (metaScreen === 'map') {
    h = '<h2>정복 지도</h2><div class="sub">내 땅 옆의 땅만 칠 수 있습니다. 이기면 그 땅과 보너스가 내 것, 지면 적이 그 옆의 내 땅 하나를 되찾습니다 (본성은 안전). 땅을 고르면 아래에 영주와 규칙이 보입니다.</div>' +
      top + mapHtml() + regionPanel(mapSel) + '<div class="note" style="margin-top:6px">지금 받는 보너스: ' + bonusSummary() + '</div>' + back;
  } else if (metaScreen === 'collection') {
    h = '<h2>컬렉션</h2><div class="sub">레벨: 레벨마다 HP와 피해 +' + pct(LEVEL_BONUS) + ' (최대 ' + LEVEL_MAX + ', 즉 +' + pct(LEVEL_BONUS * (LEVEL_MAX - 1)) +
        '). 전투 중 3합체는 두 배가 되니 별이 여전히 가장 큰 도약입니다. 뽑기에서 중복이 나오면 돌파가 오르고, 돌파 ' + BT_RANKS.join(', ') +
        '에서 패시브가 강해집니다. 금색 테두리 점이 그 단계입니다.</div>' + top + '<div class="grid3">' +
      CHAR_KEYS.map(c => {
        const o = save.owned[c];
        if (!o) return charCard(c);
        const hh = { isHero: true, char: c, type: CHARS[c].type, star: 1, items: [], lvl: o.lvl, rank: btRank(o.bt) };
        const cost = o.lvl < LEVEL_MAX ? levelCost(o.lvl) : 0;
        return charCard(c, '<div class="note">1\u2605: HP ' + fmt(heroMaxHp(hh)) + ', 피해 ' + fmt(heroDmg(hh)) + (save.deck.includes(c) ? ' \u00b7 덱에 있음' : '') + '</div>' +
          (o.lvl < LEVEL_MAX ? '<button class="mb small" data-act="lvl" data-arg="' + c + '"' + (save.crystals < cost ? ' disabled' : '') + '>레벨 업: ' + cost + ' ' + CRY + '</button>'
                             : '<span class="note">최대 레벨</span>'), save.deck.includes(c) ? 'indeck' : '');
      }).join('') + '</div>' + back;
  } else if (metaScreen === 'deck') {
    h = '<h2>덱</h2><div class="sub">캐릭터를 클릭해 덱에 넣거나 뺍니다. 런 중 상점에는 덱 캐릭터만 나오고, 3합체에는 같은 캐릭터 3명이 필요하니 ' +
        '덱이 작을수록 합체가 자주 일어납니다. 칸은 컬렉션과 함께 늘어납니다: ' + DECK_MIN_SLOTS + '칸부터 ' + DECK_MAX_SLOTS + '칸까지.</div>' +
      '<div class="bar"><b>' + save.deck.length + ' / ' + deckSlots() + '칸 사용</b><span>' + cryTxt(save.crystals) + '</span></div><div class="grid3">' +
      CHAR_KEYS.filter(c => save.owned[c]).map(c => charCard(c, '', 'click' + (save.deck.includes(c) ? ' indeck' : ''))).join('') + '</div>' + back;
  } else if (metaScreen === 'upgrades') {
    h = '<h2>업그레이드</h2><div class="sub">모든 런에서 내 슬라임과 솥에 적용되는 영구 강화.</div>' + top +
      Object.entries(UPGRADES).map(([k, u]) => {
        const l = save.up[k], max = l >= u.max;
        return '<div class="uprow"><b>' + u.name + '</b><span>' + l + ' / ' + u.max + '</span><span>' + u.desc + ': <b>' + upgradeValue(k, l) + '</b>' +
          (max ? ' (최대)' : ' \u2192 <b style="color:#9f9">' + upgradeValue(k, l + 1) + '</b>') + '</span>' +
          (max ? '<span class="note">최대</span>' : '<button class="mb small" data-act="upg" data-arg="' + k + '"' + (save.crystals < u.cost[l] ? ' disabled' : '') + '>구매: ' + u.cost[l] + ' ' + CRY + '</button>') + '</div>';
      }).join('') + back;
  } else if (metaScreen === 'result' && lastResult) {
    const r = lastResult, w = r.rw;
    const cq = r.conq, rg = cq ? REGIONS[cq.region] : null;
    h = '<h2 style="color:' + (r.win ? '#ffd24a' : '#ff8866') + '">' + (r.win ? '승리' : '패배') + (rg ? ' \u00b7 ' + rg.name : ' \u00b7 티어 ' + r.tier) + '</h2>' +
      (cq ? '<div style="font-size:15px;color:#d9a0ff;margin:4px 0 6px">' + cq.line + '</div><div class="sub">' +
        (cq.win ? rg.name + '이(가) 내 땅이 되었습니다' + (rg.bonus ? ': <b style="color:#9f9">' + BONUS_TEXT[rg.bonus.kind](rg.bonus.n) + '</b>' : '') + '.'
                : cq.lost !== null ? '<b style="color:#ff8866">' + REGIONS[cq.lost].name + '</b>을(를) 빼앗겼습니다' + (REGIONS[cq.lost].bonus ? ' (' + BONUS_TEXT[REGIONS[cq.lost].bonus.kind](REGIONS[cq.lost].bonus.n) + ' 잃음)' : '') + '.'
                : '잃은 땅은 없습니다. 이번엔.') + '</div>' : '') +
      '<div class="sub">시간 ' + Math.floor(r.time / 60) + ':' + String(Math.floor(r.time % 60)).padStart(2, '0') + ', 적 솥 피해 ' + pct(r.progress) + '.</div>' + top +
      '<h3>크리스탈 +' + w.crystals + ' ' + CRY + '</h3><div class="note">(기본 ' + w.base + ' + 시간 ' + w.timePart + ' + 솥 피해 ' + w.prog +
        (w.winPart ? ' + 승리 ' + w.winPart : '') + ') x' + w.mult + ' 티어 보너스</div>' +
      (r.unlocked ? '<h3 style="color:#9f9">티어 ' + r.unlocked + ' 열림!</h3>' : '') +
      '<h3>영웅 뽑기</h3><div class="grid3">' + r.pulls.map(p => {
        const ch = CHARS[p.c];
        const tag = p.kind === 'new' ? '<span style="color:#9f9">신규!</span>' + (save.deck.includes(p.c) ? ' (덱에 추가됨)' : '')
          : p.kind === 'bt' ? '돌파 ' + p.bt + (p.unlock ? ' <span style="color:#ff9e5e">패시브 강화!</span>' : '')
          : '최대 돌파: +' + BT_MAXED_REFUND + ' ' + CRY;
        return '<div class="cc pull"><div class="nm" style="color:' + ch.color + '">' + HERO_TYPES[ch.type].letter + ' ' + ch.name + '</div><div class="tag">' + tag + '</div>' +
          '<div class="ps">' + passiveText(p.c, btRank(charBt(p.c))) + '</div></div>';
      }).join('') + '</div><div style="margin-top:14px">' +
      (cq ? (cq.ending ? '<button class="mb" data-act="ending">\u265B 결말 보기</button>' : '<button class="mb" data-act="map">\u25B6 정복 지도</button>') :
      '<button class="mb" data-act="tier" data-arg="' + r.tier + '">티어 ' + r.tier + ' 다시 하기</button>' +
      (r.win && r.tier < TIER_MAX && r.tier + 1 <= save.maxTier ? '<button class="mb" data-act="tier" data-arg="' + (r.tier + 1) + '">다음: 티어 ' + (r.tier + 1) + '</button>' : '')) +
      '<button class="mb" data-act="collection">컬렉션</button><button class="mb" data-act="menu">메뉴</button></div>';
  }
  metaBox.innerHTML = h;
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
    '<div class="note" style="text-align:center"><span style="color:#7fb4ff">\u25CF 내 땅</span> &nbsp; <span style="color:#ff8866">\u25CF 칠 수 있음</span> &nbsp; <span style="color:#889">\u25CF 아직 멂</span></div>';
}
function regionPanel(r) {
  if (r === null || !REGIONS[r]) return '<div class="cc" style="margin-top:8px">땅을 클릭하세요. 붉게 빛나는 땅을 칠 수 있습니다.</div>';
  const g = REGIONS[r], own = regionOwned(r), can = regionAttackable(r);
  return '<div class="cc" style="margin-top:8px;font-size:13px"><span class="nm" style="font-size:15px">' + g.name + '</span>' + (g.capital ? ' <span style="color:#d9a0ff">(왕도)</span>' : '') +
    ' \u00b7 영주 <b>' + g.lord + '</b>' + (g.tier ? ' \u00b7 난이도 <b style="color:#ff9e5e">티어 ' + g.tier + '</b>' : '') +
    '<div style="color:#d9a0ff;margin:4px 0">\u201C' + g.taunt + '\u201D</div>' +
    (g.rule ? '<div>특수 규칙: <b style="color:#ffcc66">' + RULES[g.rule].name + '</b> (' + RULES[g.rule].desc + ')</div>' : '') +
    (g.tier ? '<div>보상: ' + (g.bonus ? '<b style="color:#9f9">' + BONUS_TEXT[g.bonus.kind](g.bonus.n) + '</b> (갖고 있는 동안 계속)' : '<b style="color:#ffd24a">결말</b>') + ', 크리스탈 x' + tierCrystalMult(g.tier) + '</div>' : '') +
    '<div style="margin-top:6px">' + (r === HOME_REGION ? '<span class="note">내 본성. 빼앗기지 않습니다.</span>' : own ? '<span style="color:#7fb4ff">내 땅</span>' :
      can ? '<button class="mb" data-act="attack" data-arg="' + r + '">\u2694 쳐들어가기</button>' : '<span class="note">이웃 땅을 먼저 차지하세요.</span>') + '</div></div>';
}
function bonusSummary() {
  const t = Object.keys(BONUS_TEXT).map(k => regionBonus(k) ? BONUS_TEXT[k](regionBonus(k)) : '').filter(Boolean);
  return t.length ? t.join(', ') : '없음';
}
function showMeta(scr) { metaScreen = scr; if (scr !== 'menu') confirmReset = false; renderMeta(); }
function startRun(t, region) {
  const rg = region === undefined || region === null ? null : REGIONS[region];
  if (rg ? !regionAttackable(region) : t < 1 || t > save.maxTier || !save.deck.length) return false;
  runRegion = rg ? region : null; runRule = rg ? rg.rule : null;
  runTier = rg ? rg.tier : t; reset(); paused = false; confirmRetreat = false;
  renderDeckRow(); showMeta(null);
  return true;
}
function metaAction(act, arg) {
  if (act === 'menu' || act === 'tiers' || act === 'collection' || act === 'deck' || act === 'upgrades') { if (act !== 'menu') confirmReset = false; showMeta(act); return; }
  if (act === 'tier') { startRun(+arg); return; }
  if (act === 'play') { if (save.map.intro) metaAction('map'); else showMeta('intro'); return; }
  if (act === 'intro' || act === 'ending') { showMeta(act); return; }
  if (act === 'map') {
    if (!save.map.intro) { save.map.intro = true; writeSave(); }
    if (mapSel === null || regionOwned(mapSel)) { const a = REGIONS.findIndex((g, r) => regionAttackable(r)); mapSel = a >= 0 ? a : null; }
    showMeta('map'); return;
  }
  if (act === 'region') { mapSel = +arg; renderMeta(); return; }
  if (act === 'attack') { startRun(0, +arg); return; }
  if (act === 'lvl') levelUp(arg);
  else if (act === 'upg') buyUpgrade(arg);
  else if (act === 'toggle') toggleDeck(arg);
  else if (act === 'reset') {
    if (!confirmReset) confirmReset = true;
    else { confirmReset = false; save = freshSave(); writeSave(); notify('저장이 초기화되었습니다'); }
  }
  renderMeta();
}
metaBox.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (b && !b.disabled) { metaAction(b.dataset.act, b.dataset.arg); return; }
  const c = e.target.closest('.cc.click');
  if (c && metaScreen === 'deck') metaAction('toggle', c.dataset.c);
});
// deck characters in the battle HUD
function renderDeckRow() {
  document.getElementById('tierv').textContent = runRegion !== null ? REGIONS[runRegion].name + ' (티어 ' + runTier + (runRule ? ', ' + RULES[runRule].name : '') + ')' : '티어 ' + runTier + (save.cleared.includes(runTier) ? ' \u2714' : '');
  document.getElementById('deckrow').innerHTML = save.deck.map(c => '<span class="dchip" title="' + CHARS[c].name + ': ' + passiveText(c, btRank(charBt(c))) +
    '"><b style="color:' + CHARS[c].color + '">' + HERO_TYPES[CHARS[c].type].letter + '</b> ' + CHARS[c].name + ' <span style="color:#889">Lv' + charLvl(c) +
    (charBt(c) ? ' BT' + charBt(c) : '') + '</span></span>').join('');
}
const retreatEl = document.getElementById('retreat');
const stanceEl = document.getElementById('stance');
stanceEl.addEventListener('click', e => { e.currentTarget.blur(); if (!gameOver && !metaScreen) setStance(); });
retreatEl.addEventListener('click', e => {
  e.currentTarget.blur();
  if (gameOver || metaScreen) return;
  if (!confirmRetreat) { confirmRetreat = true; retreatEl.textContent = '한 번 더 누르면 후퇴'; return; }
  retreat();
});
function retreat() { confirmRetreat = false; gameOver = 'lose'; endRun(false); }
