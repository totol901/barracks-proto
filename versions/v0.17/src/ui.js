'use strict';
// HUD, hero roster, shop cards, item bench, tooltips.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- hover readout ----------------
// tile under the mouse: outline + height; with a player hero selected, the tiles it could hit from there (height bonus included)
function drawHover() {
  if (!mouseTile || !inBounds(mouseTile.x, mouseTile.y) || boxing) return;
  const { x: mx, y: my } = mouseTile, hh = heights[my][mx];
  const h = selected && selected.isHero && selected.side === PLAYER ? selected : null;
  if (h && !aiming) {
    const inR = (x, y) => inBounds(x, y) && cheb(mx, my, x, y) <= rangeAt(h, mx, my, x, y);
    fillTiles(inR, 'rgba(255,224,102,0.10)', 'rgba(255,224,102,0.55)');
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2;
  diamondPath(mx, my); ctx.stroke(); ctx.lineWidth = 1;
  const fi = my * COLS + mx;
  const label = '높이 ' + hh + (houseAt(mx, my) ? ' \u00b7 집' : tileKind[fi] === FIELD ? ' \u00b7 밭' : '') + (h && !aiming ? '  사거리 ' + rangeAt(h, mx, my, mx, my) + (hh > 0 ? '+' : '') : '');
  ctx.font = 'bold 11px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const w = ctx.measureText(label).width + 6, [tx, ty] = P(mx, my, hh), lx = Math.max(0, Math.min(canvas.width - w, tx - w / 2)), ly = Math.max(0, ty + ISO_H / 2 + 3);
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(lx, ly, w, 14);
  ctx.fillStyle = '#fff'; ctx.fillText(label, lx + 3, ly + 1.5);
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
}

// Components: round in their color. Finished items: square split in the two component colors, gold edge.
function drawItemIcon(def, key, x, y, r, label) {
  ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
  if (isComponent(key)) {
    ctx.fillStyle = def.color;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    const [a, b] = def.parts.map(p => COMPONENTS[p].color);
    ctx.fillStyle = a; ctx.fillRect(x - r, y - r, r, 2 * r);
    ctx.fillStyle = b; ctx.fillRect(x, y - r, r, 2 * r);
    ctx.strokeStyle = '#ffd24a'; ctx.strokeRect(x - r, y - r, 2 * r, 2 * r);
  }
  if (label) {
    ctx.fillStyle = '#111'; ctx.font = 'bold 8px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(def.abbr, x, y + 0.5); ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  }
}

function hpBar(x, y, w, frac) {
  ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = frac > 0.5 ? '#6f6' : frac > 0.25 ? '#fc4' : '#f44';
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 3);
}

function updateHud() {
  const m = Math.floor(time / 60), s = Math.floor(time % 60);
  document.getElementById('time').textContent = m + ':' + String(s).padStart(2, '0');
  const p = document.getElementById('paused');
  p.textContent = (gameOver ? (gameOver === 'win' ? '승리' : '패배') : paused ? '일시정지' : '진행 중') + ' \u00b7 ' + speed + '배';
  p.className = paused || speed > 1 ? 'on' : '';
  const c = document.getElementById('cooldown');
  c.textContent = terrainCd > 0 ? terrainCd.toFixed(1) + '초' : '준비됨';
  c.className = terrainCd > 0 ? '' : 'ready';
  document.getElementById('pbar').textContent = barracks.filter(b => b.alive && b.side === PLAYER).length;
  document.getElementById('ebar').textContent = barracks.filter(b => b.alive && b.side === ENEMY).length;
  document.getElementById('tp').textContent = pct(territoryShare(PLAYER));
  document.getElementById('te').textContent = pct(territoryShare(ENEMY));
  document.getElementById('ip').textContent = fmt(incomeOf(PLAYER) / GOLD_INTERVAL);
  document.getElementById('ie').textContent = fmt(incomeOf(ENEMY) / GOLD_INTERVAL);
  const ip = incomeParts(PLAYER), ps = v => fmt(v / GOLD_INTERVAL);
  const ibt = '기본 ' + ps(ip.base) + ' \u00b7 땅 ' + ps(ip.land) + ' \u00b7 밭 ' + ps(ip.field) + ' \u00b7 집 ' + ps(ip.house);
  const ib = document.getElementById('incb'); if (ib.textContent !== ibt) ib.textContent = ibt;
  const hn = s => houses.filter(h => h.side === s && h.hp > 0).length;
  document.getElementById('fp').textContent = fieldN[PLAYER] + ' / ' + hn(PLAYER);
  document.getElementById('fe').textContent = fieldN[ENEMY] + ' / ' + hn(ENEMY);
  const nxt = STANCE_CYCLE[(STANCE_CYCLE.indexOf(stance) + 1) % STANCE_CYCLE.length];
  const sth = '<kbd>W</kbd> 일/전투 비율: ' + STANCE_NAME[stance] + ' <span class="sub">슬라임 ' + pct(WORK_SHARE[stance]) +
    '가 스스로 집을 짓고 땅을 넓힘 (HP 소모, 밭은 집 둘레에 돋음), 나머지는 진격. 누르면 ' + (STANCE_NAME[nxt] || '자동') + '.</span>';
  if (stanceEl.innerHTML !== sth) { stanceEl.innerHTML = sth; }
  const scls = (stance === 'fight' ? 'fight' : 'farm') + (hintT > 0 ? ' hint' : '');
  if (stanceEl.className !== scls) stanceEl.className = scls;
  const sl = selected;
  document.getElementById('sel').textContent = group ? '영웅 ' + group.length + '명 (타일 클릭)' : !sl ? '-' : sl.isHero
    ? CHARS[sl.char].name + ' ' + '\u2605'.repeat(sl.star) + (sl.side === PLAYER ? (sl.mode === 'auto' ? ' [자동]' : ' [수동]') : '') + ', HP ' + Math.ceil(sl.hp) + ', Q ' +
      (aiming === sl ? '조준 중' : sl.skillCd > 0 ? sl.skillCd.toFixed(1) + '초' : '준비됨')
    : '슬라임, HP ' + Math.ceil(sl.hp) + ', ' + MODE_NAME[sl.mode];
  // selected hero's items: icon, name, one-line effect, unequip button
  const isel = document.getElementById('itemsel');
  const ihtml = sl && sl.isHero && sl.side === PLAYER
    ? '<div class="head"><span>' + CHARS[sl.char].name + ' 아이템</span><span>' + sl.items.length + '/' + HERO_ITEM_SLOTS + '칸</span></div>' +
      (sl.items.length ? sl.items.map((k, i) => '<div class="it">' + miniIcon(k) + '<span><b style="color:' + (COMPONENTS[k] ? COMPONENTS[k].color : '#ffd24a') + '">' +
        itemDef(k).name + '</b>: ' + itemDef(k).desc + '</span><button data-un="' + i + '" title="보관함으로 되돌리기 (영웅 위 아이콘 우클릭도 됨)">\u21a9</button></div>').join('')
        : '<div style="color:#889">아이템 없음. 보관함에서 끌어다 놓으세요.</div>') : '';
  if (isel.innerHTML !== ihtml) isel.innerHTML = ihtml;
  const msgEl = document.getElementById('msg'), mtext = msgT > 0 ? msgText : '';
  if (msgEl.textContent !== mtext) msgEl.textContent = mtext;
  // hero roster: one row per living hero
  const roster = playerHeroes();
  const rhtml = roster.length ? roster.map(h => {
    const f = Math.max(0, h.hp / heroMaxHp(h)), col = f > 0.5 ? '#6f6' : f > 0.25 ? '#fc4' : '#f44';
    const cd = aiming === h ? '조준' : h.skillCd > 0 ? Math.ceil(h.skillCd) + '초' : 'Q';
    const au = h.mode === 'auto';
    return '<div class="row' + (h === selected || (group && group.includes(h)) ? ' sel' : '') + '" data-id="' + h.id + '"><span class="am' + (au ? ' auto' : '') +
      '" data-auto="' + h.id + '" title="' + (au ? '자동: ' + AUTO_WHY_TEXT[h.autoWhy || '대기'] + '. 누르면 수동 (지금 자리를 지킴)' : '수동: 명령받은 곳을 지킴. 누르면 자동 (A 키도 됨)') + '">' +
      (au ? '자동' : '수동') + '</span><span><b style="color:' + CHARS[h.char].color + '">' + HERO_TYPES[h.type].letter +
      '</b> ' + CHARS[h.char].name + ' <span class="st">' + '\u2605'.repeat(h.star) + '</span>' + (h.rlv > 1 ? ' <span style="color:#9cf" title="' + (h.cards || []).map(k => CARDS[k].name).join(', ') + '">Lv' + h.rlv + '</span>' : '') + '</span><span class="hpb"><i style="width:' +
      Math.round(f * 100) + '%;background:' + col + '"></i></span><span>' + h.items.map(miniIcon).join('') + '</span><span class="q' +
      (h.skillCd > 0 ? '' : ' ready') + '">' + cd + '</span></div>';
  }).join('') : '<div class="none">아직 영웅이 없습니다. 아래 상점에서 사세요.</div>';
  if (rosterEl.innerHTML !== rhtml) rosterEl.innerHTML = rhtml;
  updateTip();
  const hb = heroSpawnBarracks();
  document.getElementById('herobar').textContent = !hb ? '-' : (hb.y < ROWS / 2 ? '위쪽' : '아래쪽') + ' 배럭' + (hb.x > COLS / 2 ? ' (점령)' : '');
  document.getElementById('benchn').textContent = bench.length + '/' + BENCH_SIZE;
  benchEls.forEach((el, i) => {
    const k = bench[i], key = k || '';
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    const d = k && itemDef(k);
    el.className = 'slot' + (k ? ' full' + (isComponent(k) ? '' : ' fin') : '');
    el.textContent = d ? d.abbr : '';
    el.style.background = d ? itemBg(k) : '';
    el.title = !d ? '' : d.name + ': ' + d.desc + (isComponent(k) ? '\n조합: ' + COMP_KEYS.map(c => '+' + COMPONENTS[c].name + ' = ' + FINISHED[RECIPE[k + '+' + c]].name).join(', ') : '');
  });
  document.getElementById('gold').textContent = gold;
  // v0.13: commander level, XP bar, field heroes x/y, hero bench
  const lv = cmdLvl[PLAYER], maxed = lv >= CMD_MAX_LEVEL;
  document.getElementById('cmdlv').textContent = lv + (maxed ? ' (최대)' : ' (경험치 ' + cmdXp + '/' + xpToNext(lv) + ')');
  document.getElementById('xpbar').firstChild.style.width = (maxed ? 100 : Math.round(cmdXp / xpToNext(lv) * 100)) + '%';
  document.getElementById('fieldn').textContent = fieldHeroes(PLAYER).length + '/' + heroCap(PLAYER);
  document.getElementById('buyxp').disabled = maxed || gold < XP_COST || !!gameOver;
  document.getElementById('sellsel').disabled = !(selected && selected.isHero && selected.side === PLAYER) || !!gameOver;
  document.getElementById('hbenchn').textContent = heroBench[PLAYER].length + '/' + HERO_BENCH_SIZE;
  hbenchEls.forEach((el, i) => {
    const h = heroBench[PLAYER][i], key = h ? h.id + ':' + h.star : '';
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    el.className = 'hslot' + (h ? ' full' : '');
    el.innerHTML = h ? '<span style="color:' + CHARS[h.char].color + '">' + HERO_TYPES[h.type].letter + '</span><span class="st">' + '\u2605'.repeat(h.star) + '</span>' : '';
    el.title = h ? CHARS[h.char].name + ' ' + '\u2605'.repeat(h.star) + '\n솥으로 끌어다 놓으면 출전, 클릭하면 새 영웅 등장 솥에서 출전, 우클릭은 판매 (+' + heroCopies(h) * HERO_COST + '골드)' : '';
  });
  cardEls.forEach((c, i) => {
    const t = shop[i] && charKey(shop[i]);
    c.className = 'card' + (!t ? ' empty' : gold < HERO_COST ? ' poor' : '');
    if (t) { c.children[0].textContent = HERO_TYPES[CHARS[t].type].letter; c.children[0].style.color = CHARS[t].color;
             c.children[1].textContent = CHARS[t].name.split(' ')[0] + ' \u2605'; c.children[1].title = CHARS[t].name; }
    if (t) c.children[3].textContent = '남은 ' + (pool[PLAYER][t] || 0) + '장';
  });
  document.getElementById('reroll').disabled = gold < REROLL_COST || !!gameOver;
  const rtx = confirmRetreat ? '한 번 더 누르면 후퇴' : '후퇴 (패배로 런 종료, 보상은 받음)';
  if (retreatEl.textContent !== rtx) retreatEl.textContent = rtx;
  retreatEl.disabled = !!gameOver;
}

// shop cards are built once so clicks are not lost to per-frame rebuilds
const cardEls = [];
for (let i = 0; i < SHOP_SIZE; i++) {
  const c = document.createElement('div');
  c.className = 'card';
  c.innerHTML = '<span class="l"></span><span class="n"></span><span class="k">' + (i + 1) + '</span><span class="p"></span>';
  c.addEventListener('click', () => buyHero(i));
  c.addEventListener('mouseenter', () => { hoverCard = i; });
  c.addEventListener('mouseleave', () => { if (hoverCard === i) hoverCard = null; });
  document.getElementById('cards').appendChild(c);
  cardEls.push(c);
}

// roster rows and unequip buttons are rebuilt when their content changes, so they listen through their containers
const rosterEl = document.getElementById('roster');
rosterEl.addEventListener('mousedown', e => {
  const row = e.target.closest('.row');
  if (!row) return;
  e.preventDefault();
  const h = units.find(u => u.id === +row.dataset.id && u.hp > 0);
  if (!h) return;
  if (e.target.closest('[data-auto]')) { toggleHeroAuto(h); return; } // the 자동/수동 mark flips the mode without changing the selection
  selectHero(h);
});
document.getElementById('itemsel').addEventListener('mousedown', e => {
  const b = e.target.closest('button[data-un]');
  if (!b || !selected) return;
  e.preventDefault();
  unequipItem(selected, +b.dataset.un);
});
const miniIcon = k => '<span class="mini' + (isComponent(k) ? ' c' : ' f') + '" style="background:' + itemBg(k) + '" title="' + itemDef(k).name + '">' + itemDef(k).abbr + '</span>';

// ---------------- tooltips ----------------
let hoverCard = null;
const tipEl = document.getElementById('tip');
const fmt = v => (Math.round(v * 10) / 10).toString();
const SKILL_TEXT = {
  spear: h => '도발: ' + SPEAR_TAUNT_RADIUS + '타일 안의 적이 ' + fmt(SPEAR_TAUNT_TIME * skillPow(h)) + '초 동안 이 영웅을 공격',
  archer: h => '다음 ' + Math.round(ARCHER_DOUBLE_SHOTS * skillPow(h)) + '발이 두 번 맞힘',
  mage: h => '폭발: 최대 ' + MAGE_BLAST_RANGE + '타일 떨어진 3x3에 ' + fmt(MAGE_BLAST_DMG * starMult(h) * skillPow(h)) + ' 피해',
  knight: h => KNIGHT_DASH_TILES + '타일 돌진, 착지 지점 옆에 ' + fmt(heroDmg(h) * KNIGHT_DASH_DMG_MULT * skillPow(h)) + ' 피해, 넉백',
};
const sideName = s => s === PLAYER ? '내' : '적';
const MODE_NAME = { hold: '자리 지킴', rally: '집결', march: '진격', auto: '자동' };
function heroTip(h) {
  const d = HERO_TYPES[h.type], c = CHARS[h.char];
  return '<b>' + sideName(h.side) + ' ' + c.name + ' ' + '\u2605'.repeat(h.star) + '</b> Lv ' + h.lvl +
    '\n<b style="color:' + c.color + '">패시브</b> (등급 ' + h.rank + '): ' + passiveText(h.char, h.rank) + '\nHP ' + Math.ceil(h.hp) + ' / ' + Math.ceil(heroMaxHp(h)) +
    '\n피해 ' + fmt(heroDmg(h)) + ', ' + heroAtk(h).toFixed(2) + '초마다' +
    '\n사거리 ' + baseRange(h) + ' (여기서 ' + rangeAt(h, h.x, h.y, h.x, h.y) + '+, 대상보다 높은 높이 1당 +1)' +
    '\n이동 평지 1타일에 ' + fmt(heroMove(h)) + '초' +
    '\nQ ' + (h.skillCd > 0 ? h.skillCd.toFixed(1) + '초 뒤' : '준비됨') + ' (쿨다운 ' + fmt(heroSkillCd(h)) + '초): ' + SKILL_TEXT[h.type](h) +
    (h.items && h.items.length ? '\n아이템: ' + h.items.map(k => itemDef(k).name).join(', ') : '') +
    (h.side !== PLAYER || !h.mode ? '' : h.mode === 'auto' ? '\n<b style="color:#9f9">자동</b>: ' + AUTO_WHY_TEXT[h.autoWhy || '대기'] + (barracks[h.post] ? ' (' + (barracks[h.post].y < ROWS / 2 ? '위쪽' : '아래쪽') + ' 솥 담당)' : '') + '. 스킬도 스스로 씀'
      : '\n<b>수동</b>: 명령받은 곳을 지킴. <kbd>A</kbd>로 자동') + (v17 ? heroCardTip(h) : '');
}
function slimeTip(u) {
  const hs = auraHeroes(u), dmg = slimeHitPower(u) * DAMAGE_PER_POWER * auraMult(hs);
  const atk = hs.some(h => itemCount(h, 'horn')) ? ATTACK_INTERVAL / (1 + RALLY_ATK_SPEED) : ATTACK_INTERVAL;
  return '<b>' + sideName(u.side) + ' 슬라임, HP ' + fmt(u.hp) + '</b>\n가장 컸을 때 HP ' + fmt(maxHpOf(u)) +
    '\n합치면 HP가 더해지고 몸이 커집니다. 맞거나 일하면 작아집니다.' +
    '\n피해 ' + fmt(dmg) + (hs.length ? ' (영웅 오라)' : '') + ', ' + atk.toFixed(2) + '초마다' +
    '\n사거리 ' + BASE_RANGE + ' (대상보다 높은 높이 1당 +1)\n명령: ' + MODE_NAME[u.mode] +
    (u.work ? '\n<b style="color:#b8e07a">' + (u.work === 'house' ? '집 짓는 중' : '밭 가는 중') + '</b>: HP가 줄어 몸이 작아집니다' : '') +
    (u.builder ? '\n<b style="color:#ffe8a0">건설꾼</b>: 가까운 집터로 곧장 가서 HP를 들여 집을 짓습니다' : '') +
    (u.clumping ? '\n<b style="color:#ffe8a0">모이는 중</b>: 근처 일꾼과 합쳐 집을 지으려 함' : '') +
    (u.house ? '\n집에서 태어남' : '') + traitTip(u);
}
function houseTip(h) {
  const vil = inVillage(h), g = HOUSE_GOLD + (vil ? VILLAGE_GOLD : 0);
  return '<b>' + sideName(h.side) + ' 집' + (vil ? ' (마을)' : '') + '</b>' + (h.sym ? '\n솥 재료: ' + SYMS[h.sym].icon + ' ' + SYMS[h.sym].name + (h.side === PLAYER ? ' <b style="color:#d9a0ff">(클릭: 솥에 넣기)</b>' : '') : '') + '\nHP ' + Math.ceil(h.hp) + ' / ' + h.maxHp +
    '\n2초마다 +' + g + '골드' + (vil ? ' (마을 보너스 +' + VILLAGE_GOLD + ')' : ' (집 ' + (VILLAGE_MIN + 1) + '채가 ' + VILLAGE_RADIUS + '타일 안에 모이면 마을: +' + VILLAGE_GOLD + ')') +
    '\n다음 슬라임 ' + (h.broke ? '골드 부족: 골드 ' + slimeCost + '이 모이면 바로' : Math.max(0, h.spawnT).toFixed(1) + '초 뒤') + ' (HP ' + HOUSE_SPAWN_POWER * HP_PER_POWER + ', ' + HOUSE_SPAWN_INTERVAL + '초마다, 하나에 ' + slimeCost + '골드)\n' + FIELD_SPROUT_SECS + '초마다 둘레 8칸의 빈 내 땅에 밭이 하나씩 돋아납니다.\n적이 공격해 부술 수 있습니다 (부서지면 밭이 더 돋지 않음).' +
    (h.side === PLAYER ? '\n<i style="color:#d9a0ff">이 집 사람들은 언젠가 모두 솥에 들어갑니다. 본인들만 모릅니다.</i>' : '\n<i style="color:#d9a0ff">저 집 사람들은 적 영주의 솥 재료입니다.</i>');
}
function tileTip(x, y) {
  const i = y * COLS + x, o = owner[i];
  if (buildP[i] > 0) return '<b>집 짓는 중</b> ' + pct(buildP[i] / HOUSE_BUILD_TIME) + '\n일꾼이 쓰러져도 진행은 남습니다.';
  if (tileKind[i] === FIELD) {
    const stage = Math.min(3, Math.floor((time - fieldAt[i]) / CROP_GROW_STEP));
    return '<b>' + sideName(o) + ' 밭</b> (' + ['씨앗', '새싹', '푸른 작물', '황금 작물'][stage] + ')\n밭 ' + FIELDS_PER_GOLD + '개마다 2초에 +1골드 (맨땅은 ' +
      TERRITORY_TILES_PER_GOLD + '타일마다)\n' + (o === PLAYER ? '내 밭: ' + fieldN[PLAYER] + '개' : '적 밭: ' + fieldN[ENEMY] + '개') +
      '\n집 둘레에 저절로 돋아납니다. 적 유닛이 밟으면 짓밟혀 주인 없는 맨땅이 됩니다.';
  }
  if (tillP[i] > 0) return '<b>밭 가는 중</b> ' + pct(tillP[i] / TILL_TIME) + '\n일꾼이 쓰러져도 진행은 남습니다.';
  if (o >= 0 && houseLot(o, x, y)) return '<b>' + sideName(o) + ' 집터</b>\n집 자리로 비워 둡니다 (한 칸 띄운 바둑판, 밭이 돋지 않음).\n일꾼이 HP를 들여 집을 짓습니다.';
  return '';
}
function vatTip(b) {
  if (!b.alive) return '<b>' + sideName(b.side) + ' 솥</b>\n파괴됨';
  return '<b>' + sideName(b.side) + ' 슬라임 솥</b>\nHP ' + Math.ceil(b.hp) + ' / ' + Math.round(b.maxHp) +
    '\n다음 슬라임 ' + (b.broke ? '골드 부족: 골드 ' + slimeCost + '이 모이면 바로' : Math.max(0, b.spawnT).toFixed(1) + '초 뒤') + ', HP ' + fmt((b.power + bannerBonus(b)) * HP_PER_POWER) + ' (' + +b.interval.toFixed(2) + '초마다, 하나에 ' + slimeCost + '골드)' +
    '\n솥의 땅: ' + pct(groundShare(b)) + (b.blocked ? ' - 막힘: 생산 대신 땅을 한 칸씩 되찾음' : '') +
    (b.capT > 0 ? '\n점령당하는 중: ' + b.capT.toFixed(1) + ' / ' + VAT_CAPTURE_TIME + '초' : '') +
    (b === heroSpawnBarracks() ? '\n새 영웅이 여기서 나옵니다' : '') +
    (v17 ? '\n<b style="color:#d9a0ff">솥 슬롯</b>: 슬라임마다 3x3을 돌려 줄이 맞으면 변이' + (b.bias ? '\n다음 ' + b.bias.n + '번: ' + SYMS[b.bias.sym].icon + ' ' + SYMS[b.bias.sym].name + ' 쪽으로 기욺' : '') : '');
}
function dropTip(d) {
  const def = itemDef(d.item), left = DROP_DRIFT_DELAY - d.age;
  return '<b>' + def.name + ' 드롭</b>\n' + def.desc + '\n유닛이 지나가면 줍습니다.' +
    (d.home ? '\n내 솥에서 기다리는 중 (보관함 가득 참)' : left > 0 ? '\n' + left.toFixed(1) + '초 뒤 내 솥으로 흘러감' : '\n내 솥으로 흘러가는 중');
}
function cardTip(c) {
  c = charKey(c);
  const ch = CHARS[c], d = HERO_TYPES[ch.type], h = { isHero: true, char: c, type: ch.type, star: 1, items: [], lvl: charLvl(c), rank: btRank(charBt(c)) };
  return '<b>' + ch.name + ' \u2605</b> Lv ' + h.lvl + ' (' + HERO_COST + '골드)\n<b style="color:' + ch.color + '">패시브</b> (등급 ' + h.rank + '): ' +
    passiveText(c, h.rank) + '\nHP ' + fmt(heroMaxHp(h)) + ', 피해 ' + fmt(heroDmg(h)) + ', ' + fmt(heroAtk(h)) + '초마다\n사거리 ' + d.range +
    ', 이동 타일당 ' + fmt(heroMove(h)) + '초\nQ (쿨다운 ' + d.skillCd + '초): ' + SKILL_TEXT[ch.type](h) + '\n같은 캐릭터 3명이 합체합니다.';
}
// what is under a canvas point: hero > slime > vat > drop
function hoverTarget(px, py) {
  let best = null, bd = TILE * 0.6;
  for (const u of units) if (u.isHero && u.hp > 0) { const [X, Y] = unitScreen(u), d = Math.hypot(X - px, Y - py); if (d < bd) { bd = d; best = u; } }
  if (best) return heroTip(best);
  bd = TILE * 0.55;
  for (const u of units) if (!u.isHero && u.hp > 0) { const [X, Y] = unitScreen(u), d = Math.hypot(X - px, Y - py); if (d < bd) { bd = d; best = u; } }
  if (best) return slimeTip(best);
  const { x: tx, y: ty } = pickTile(px, py);
  const b = barracks.find(b => b.x === tx && b.y === ty);
  if (b) return vatTip(b);
  const hs = houseAt(tx, ty);
  if (hs) return houseTip(hs);
  const d = drops.find(d => { const [X, Y] = P(d.fx, d.fy); return Math.hypot(X - px, Y - 2 - py) < 13; });
  if (d) return dropTip(d);
  return inBounds(tx, ty) ? tileTip(tx, ty) : '';
}
function updateTip() {
  let html = '';
  if (hoverCard !== null && shop[hoverCard]) html = cardTip(shop[hoverCard]);
  else if (mouseTile && mouseTile.px !== undefined && !boxing && dragItem === null && !dragFlag) html = hoverTarget(mouseTile.px, mouseTile.py);
  if (!html || !mouseClient) { tipEl.style.display = 'none'; return; }
  if (tipEl.innerHTML !== html) tipEl.innerHTML = html;
  tipEl.style.display = 'block';
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  tipEl.style.left = Math.min(window.innerWidth - w - 4, mouseClient.x + 16) + 'px';
  tipEl.style.top = Math.min(window.innerHeight - h - 4, mouseClient.y + 16) + 'px';
}
document.getElementById('reroll').addEventListener('click', e => { reroll(); e.currentTarget.blur(); });

const itemBg = k => isComponent(k) ? COMPONENTS[k].color
  : 'linear-gradient(90deg,' + COMPONENTS[FINISHED[k].parts[0]].color + ' 50%,' + COMPONENTS[FINISHED[k].parts[1]].color + ' 50%)';
// bench slots are built once too; drag one onto a hero, or click it to give it to the selected hero
let dragItem = null, dragStart = null;
const ghost = document.getElementById('ghost');
const benchEls = [];
for (let i = 0; i < BENCH_SIZE; i++) {
  const el = document.createElement('div');
  el.className = 'slot'; el.dataset.k = '';
  el.addEventListener('mousedown', e => {
    if (e.button !== 0 || !bench[i]) return;
    e.preventDefault();
    dragItem = i; dragStart = { x: e.clientX, y: e.clientY };
    ghost.textContent = itemDef(bench[i]).abbr; ghost.style.background = itemBg(bench[i]);
  });
  document.getElementById('bench').appendChild(el);
  benchEls.push(el);
}

// v0.13 hero bench slots: drag onto a vat (or a tile next to one) to deploy, click to deploy at the hero vat, right-click to sell
let dragHero = null;
const hbenchEls = [];
for (let i = 0; i < HERO_BENCH_SIZE; i++) {
  const el = document.createElement('div');
  el.className = 'hslot'; el.dataset.k = '';
  el.addEventListener('mousedown', e => {
    if (e.button !== 0 || !heroBench[PLAYER][i]) return;
    e.preventDefault();
    const h = heroBench[PLAYER][i];
    dragHero = h; dragStart = { x: e.clientX, y: e.clientY };
    ghost.textContent = HERO_TYPES[h.type].letter; ghost.style.background = CHARS[h.char].color;
  });
  el.addEventListener('contextmenu', e => { e.preventDefault(); sellHero(heroBench[PLAYER][i]); });
  document.getElementById('hbench').appendChild(el);
  hbenchEls.push(el);
}
document.getElementById('buyxp').addEventListener('click', e => { buyXp(); e.currentTarget.blur(); });
document.getElementById('sellsel').addEventListener('click', e => { sellHero(selected); e.currentTarget.blur(); });
