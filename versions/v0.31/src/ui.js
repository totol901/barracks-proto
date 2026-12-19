'use strict';
// HUD, hero roster, shop cards, hero bench, tooltips.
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
  const label = L('높이 ', 'Height ') + hh + (houseAt(mx, my) ? L(' \u00b7 집', ' \u00b7 house') : tileKind[fi] === FIELD ? L(' \u00b7 밭', ' \u00b7 field') : '') + (h && !aiming ? L('  사거리 ', '  range ') + rangeAt(h, mx, my, mx, my) + (hh > 0 ? '+' : '') : '');
  ctx.font = 'bold 11px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  const w = ctx.measureText(label).width + 6, [tx, ty] = P(mx, my, hh), lx = Math.max(0, Math.min(CW - w, tx - w / 2)), ly = Math.max(0, ty + ISO_H / 2 + 3);
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(lx, ly, w, 14);
  ctx.fillStyle = '#fff'; ctx.fillText(label, lx + 3, ly + 1.5);
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
}

function hpBar(x, y, w, frac) {
  ctx.fillStyle = '#000'; ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = frac > 0.5 ? '#6f6' : frac > 0.25 ? '#fc4' : '#f44';
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), 3);
}

// v0.24 upkeep line: "supply / next step · step (-cut%)"
const UPKEEP_COLOR = ['#8f8', '#fc4', '#f66'];
const upkeepNext = k => upSteps(PLAYER)[Math.min(k + 1, upSteps(PLAYER).length - 1)].at;
const upkeepText = (k, short) => supplyN[PLAYER] + '/' + upkeepNext(k) + ' ' + (short ? '' : '\u00b7 ') + UPKEEP_NAME[k] + (k && !short ? ' -' + upkeepCut(k) + '%' : '');
let hudMusou = false;
const GOLD_ROW_TIP = (document.getElementById('gold') || {}).parentElement ? document.getElementById('gold').parentElement.title : '';
const MUSOU_UPKEEP_TIP = () => L('유지비 (무쌍): 필드 영웅마다 1 + 별 수. ' + upSteps(PLAYER)[1].at + '부터 낮음 (모든 골드 수입 -' + upkeepCut(1) + '%), ' + upSteps(PLAYER)[2].at + '부터 높음 (-' + upkeepCut(2) + '%).',
  'Upkeep (Musou): each field hero counts 1 + its stars. From ' + upSteps(PLAYER)[1].at + ': Low (all gold income -' + upkeepCut(1) + '%), from ' + upSteps(PLAYER)[2].at + ': High (-' + upkeepCut(2) + '%).');
const UPKEEP_TIP = () => L('유지비 (워크래프트 3처럼): 필드 유닛 수 = 보급. 슬라임은 크기와 상관없이 1 (합칠수록 줄어듦), 영웅은 1 + 별 수. 보급 ' + upSteps(PLAYER)[1].at + '부터 낮음 (모든 골드 수입 -' + upkeepCut(1) + '%), ' +
  upSteps(PLAYER)[2].at + '부터 높음 (-' + upkeepCut(2) + '%). 적도 같은 규칙. 집을 솥에 넣으면 슬라임이 덜 나옵니다.',
  'Upkeep (Warcraft 3 style): units on the field = supply. A slime counts 1 whatever its size (merging cuts it), a hero 1 + its stars. From ' + upSteps(PLAYER)[1].at + ' supply: Low (all gold income -' + upkeepCut(1) + '%), from ' +
  upSteps(PLAYER)[2].at + ': High (-' + upkeepCut(2) + '%). The enemy plays by the same rule. Melting houses means fewer slimes.');
function updateHud() {
  if (musou) { // v0.30.1: hide the slime and base rows in 무쌍 모드 (applyStage shows them again on the next classic reset)
    for (const id of ['pbar', 'herobar']) { const e = document.getElementById(id); if (e && e.parentElement) e.parentElement.style.display = 'none'; }
    const c = document.getElementById('r-scost'); if (c && c.parentElement) c.parentElement.style.display = 'none';
    const g = document.getElementById('gold').parentElement; if (g.title) g.title = ''; hudMusou = true;
  } else if (hudMusou) { hudMusou = false;
    for (const id of ['pbar', 'r-scost']) { const e = document.getElementById(id); if (e && e.parentElement) e.parentElement.style.display = ''; }
    applyStage(); const g = document.getElementById('gold').parentElement; g.title = GOLD_ROW_TIP; }
  const m = Math.floor(time / 60), s = Math.floor(time % 60);
  document.getElementById('time').textContent = m + ':' + String(s).padStart(2, '0');
  const p = document.getElementById('paused');
  p.textContent = (gameOver ? (gameOver === 'win' ? L('승리', 'Victory') : L('패배', 'Defeat')) : paused ? L('일시정지', 'Paused') : L('진행 중', 'Running')) + ' \u00b7 ' + L(speed + '배', 'x' + speed);
  p.className = paused || speed > 1 ? 'on' : '';
  document.getElementById('pbar').textContent = barracks.filter(b => b.alive && b.side === PLAYER).length;
  document.getElementById('ebar').textContent = barracks.filter(b => b.alive && b.side === ENEMY).length;
  document.getElementById('tp').textContent = pct(territoryShare(PLAYER));
  document.getElementById('te').textContent = pct(territoryShare(ENEMY));
  document.getElementById('ip').textContent = fmt(incomeOf(PLAYER) / GOLD_INTERVAL);
  document.getElementById('ie').textContent = fmt(incomeOf(ENEMY) / GOLD_INTERVAL);
  const ip = incomeParts(PLAYER), ps = v => fmt(v / GOLD_INTERVAL);
  const ibt = L('기본 ', 'base ') + ps(ip.base) + L(' \u00b7 땅 ', ' \u00b7 land ') + ps(ip.land) + L(' \u00b7 밭 ', ' \u00b7 field ') + ps(ip.field) + L(' \u00b7 집 ', ' \u00b7 house ') + ps(ip.house);
  const ib = document.getElementById('incb'); if (ib.textContent !== ibt) ib.textContent = ibt;
  { const k = upkeepStep(PLAYER), el = document.getElementById('upk'), t = upkeepText(k); // v0.24 upkeep
    if (el.textContent !== t) { el.textContent = t; el.style.color = UPKEEP_COLOR[k]; }
    const row = document.getElementById('upkrow'), tip = musou ? MUSOU_UPKEEP_TIP() : UPKEEP_TIP(); if (row.title !== tip) row.title = tip; }
  const hn = s => houses.filter(h => h.side === s && h.hp > 0).length;
  document.getElementById('fp').textContent = fieldN[PLAYER] + ' / ' + hn(PLAYER);
  document.getElementById('fe').textContent = fieldN[ENEMY] + ' / ' + hn(ENEMY);
  const sl = selected;
  document.getElementById('sel').textContent = group ? L('영웅 ' + group.length + '명 (타일 클릭)', group.length + ' heroes (click a tile)') : !sl ? '-' : sl.isHero
    ? CHARS[sl.char].name + ' ' + '\u2605'.repeat(sl.star) + (sl.side === PLAYER ? (sl.mode === 'auto' ? L(' [자동]', ' [Auto]') : L(' [수동]', ' [Manual]')) : '') + ', HP ' + Math.ceil(sl.hp) + ', Q ' +
      (aiming === sl ? L('조준 중', 'aiming') : sl.skillCd > 0 ? sl.skillCd.toFixed(1) + L('초', 's') : L('준비됨', 'Ready'))
    : L('슬라임, HP ', 'Slime, HP ') + Math.ceil(sl.hp) + ', ' + MODE_NAME[sl.mode];
  const msgEl = document.getElementById('msg'), mtext = msgT > 0 ? msgText : '';
  if (msgEl.textContent !== mtext) msgEl.textContent = mtext;
  // hero roster: one row per living hero
  const roster = playerHeroes();
  const rhtml = roster.length ? roster.map(h => {
    const f = Math.max(0, h.hp / heroMaxHp(h)), col = f > 0.5 ? '#6f6' : f > 0.25 ? '#fc4' : '#f44';
    const cd = aiming === h ? L('조준', 'Aim') : h.skillCd > 0 ? Math.ceil(h.skillCd) + L('초', 's') : 'Q';
    const au = h.mode === 'auto';
    return '<div class="row' + (h === selected || (group && group.includes(h)) ? ' sel' : '') + '" data-id="' + h.id + '"><span class="am' + (au ? ' auto' : '') +
      '" data-auto="' + h.id + '" title="' + (au ? L('자동: ', 'Auto: ') + AUTO_WHY_TEXT[h.autoWhy || '대기'] + L('. 누르면 수동 (지금 자리를 지킴)', '. Click for Manual (holds this spot)') : L('수동: 명령받은 곳을 지킴. 누르면 자동 (A 키도 됨)', 'Manual: holds where ordered. Click for Auto (or A)')) + '">' +
      (au ? L('자동', 'Auto') : L('수동', 'Man')) + '</span><span><b style="color:' + CHARS[h.char].color + '">' + HERO_TYPES[h.type].letter +
      '</b> ' + CHARS[h.char].name + ' <span class="st">' + '\u2605'.repeat(h.star) + '</span>' + (h.rlv > 1 ? ' <span style="color:#9cf" title="' + (h.cards || []).map(k => CARDS[k].name).join(', ') + '">Lv' + h.rlv + '</span>' : '') + '</span><span class="hpb"><i style="width:' +
      Math.round(f * 100) + '%;background:' + col + '"></i></span><span></span><span class="q' +
      (h.skillCd > 0 ? '' : ' ready') + '">' + cd + '</span></div>';
  }).join('') : '<div class="none">' + L('아직 영웅이 없습니다. 아래 상점에서 사세요.', 'No heroes yet. Buy some in the shop below.') + '</div>';
  if (rosterEl.innerHTML !== rhtml) rosterEl.innerHTML = rhtml;
  updateTip();
  const hb = heroSpawnBarracks();
  document.getElementById('herobar').textContent = !hb ? '-' : L((hb.y < ROWS / 2 ? '위쪽' : '아래쪽') + ' 배럭' + (hb.x > COLS / 2 ? ' (점령)' : ''), (hb.y < ROWS / 2 ? 'Top' : 'Bottom') + ' barracks' + (hb.x > COLS / 2 ? ' (taken)' : ''));
  document.getElementById('gold').textContent = gold;
  // field heroes x/cap (cap fixed by the land tier), hero bench
  document.getElementById('fieldn').textContent = fieldHeroes(PLAYER).length + '/' + heroCap(PLAYER);
  renderHand(); meltBtn.style.display = deckOn() ? '' : 'none'; meltBtn.disabled = !canMelt(selected); // v0.31
  document.getElementById('sellsel').disabled = !(selected && selected.isHero && selected.side === PLAYER) || !!gameOver;
  document.getElementById('hbenchn').textContent = heroBench[PLAYER].length + '/' + HERO_BENCH_SIZE;
  hbenchEls.forEach((el, i) => {
    const h = heroBench[PLAYER][i], key = h ? h.id + ':' + h.star : '';
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    el.className = 'hslot' + (h ? ' full' : '');
    el.innerHTML = h ? '<span style="color:' + CHARS[h.char].color + '">' + HERO_TYPES[h.type].letter + '</span><span class="st">' + '\u2605'.repeat(h.star) + '</span>' : '';
    el.title = h ? CHARS[h.char].name + ' ' + '\u2605'.repeat(h.star) + L('\n솥으로 끌어다 놓으면 출전, 클릭하면 새 영웅 등장 솥에서 출전, 우클릭은 판매 (+' + heroCopies(h) * HERO_COST + '골드)', '\nDrag onto a cauldron to deploy, click to deploy at the hero cauldron, right-click to sell (+' + heroCopies(h) * HERO_COST + ' gold)') : '';
  });
  cardEls.forEach((c, i) => {
    const t = shop[i] && charKey(shop[i]);
    c.className = 'card' + (!t ? ' empty' : gold < HERO_COST ? ' poor' : '');
    if (t) { c.children[0].textContent = HERO_TYPES[CHARS[t].type].letter; c.children[0].style.color = CHARS[t].color;
             c.children[1].textContent = CHARS[t].name.split(' ')[0] + ' \u2605'; c.children[1].title = CHARS[t].name; }
  });
  document.getElementById('reroll').disabled = gold < REROLL_COST || !!gameOver;
  const rtx = confirmRetreat ? L('한 번 더 누르면 후퇴', 'Press again to retreat') : L('후퇴 (패배로 런 종료, 보상은 받음)', 'Retreat (ends run as a loss, keeps rewards)');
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
// ---------------- tooltips ----------------
let hoverCard = null;
const tipEl = document.getElementById('tip');
const fmt = v => (Math.round(v * 10) / 10).toString();
const SKILL_TEXT = L({
  spear: h => '도발: ' + SPEAR_TAUNT_RADIUS + '타일 안의 적이 ' + fmt(SPEAR_TAUNT_TIME * skillPow(h)) + '초 동안 이 영웅을 공격',
  archer: h => '다음 ' + Math.round(ARCHER_DOUBLE_SHOTS * skillPow(h)) + '발이 두 번 맞힘',
  mage: h => '폭발: 최대 ' + MAGE_BLAST_RANGE + '타일 떨어진 3x3에 ' + fmt(MAGE_BLAST_DMG * starMult(h) * skillPow(h)) + ' 피해',
  knight: h => KNIGHT_DASH_TILES + '타일 돌진, 착지 지점 옆에 ' + fmt(heroDmg(h) * KNIGHT_DASH_DMG_MULT * skillPow(h)) + ' 피해, 넉백',
}, {
  spear: h => 'Taunt: enemies within ' + SPEAR_TAUNT_RADIUS + ' tiles attack this hero for ' + fmt(SPEAR_TAUNT_TIME * skillPow(h)) + ' s',
  archer: h => 'Next ' + Math.round(ARCHER_DOUBLE_SHOTS * skillPow(h)) + ' shots hit twice',
  mage: h => 'Blast: ' + fmt(MAGE_BLAST_DMG * starMult(h) * skillPow(h)) + ' damage to a 3x3 up to ' + MAGE_BLAST_RANGE + ' tiles away',
  knight: h => 'Dash ' + KNIGHT_DASH_TILES + ' tiles, ' + fmt(heroDmg(h) * KNIGHT_DASH_DMG_MULT * skillPow(h)) + ' damage around the landing, knockback',
});
const sideName = s => s === PLAYER ? L('내', 'My') : L('적', 'Enemy');
const MODE_NAME = L({ hold: '자리 지킴', rally: '집결', march: '진격', auto: '자동' }, { hold: 'Hold', rally: 'Rally', march: 'Push', auto: 'Auto' });
function heroTip(h) {
  const d = HERO_TYPES[h.type], c = CHARS[h.char];
  return '<b>' + sideName(h.side) + ' ' + c.name + ' ' + '\u2605'.repeat(h.star) + '</b> Lv ' + h.lvl +
    '\n<b style="color:' + c.color + '">' + L('패시브', 'Passive') + '</b> (' + L('등급 ', 'rank ') + h.rank + '): ' + passiveText(h.char, h.rank) + '\nHP ' + Math.ceil(h.hp) + ' / ' + Math.ceil(heroMaxHp(h)) +
    L('\n피해 ' + fmt(heroDmg(h)) + ', ' + heroAtk(h).toFixed(2) + '초마다', '\nDamage ' + fmt(heroDmg(h)) + ' every ' + heroAtk(h).toFixed(2) + ' s') +
    L('\n사거리 ' + baseRange(h) + ' (여기서 ' + rangeAt(h, h.x, h.y, h.x, h.y) + '+, 대상보다 높은 높이 1당 +1)', '\nRange ' + baseRange(h) + ' (here ' + rangeAt(h, h.x, h.y, h.x, h.y) + '+; +1 per height above target)') +
    L('\n이동 평지 1타일에 ' + fmt(heroMove(h)) + '초', '\nMove ' + fmt(heroMove(h)) + ' s per flat tile') +
    '\nQ ' + (h.skillCd > 0 ? L(h.skillCd.toFixed(1) + '초 뒤', 'in ' + h.skillCd.toFixed(1) + ' s') : L('준비됨', 'Ready')) + L(' (쿨다운 ', ' (cooldown ') + fmt(heroSkillCd(h)) + L('초): ', ' s): ') + SKILL_TEXT[h.type](h) +
    (h.side !== PLAYER || !h.mode ? '' : h.mode === 'auto' ? '\n<b style="color:#9f9">' + L('자동', 'Auto') + '</b>: ' + AUTO_WHY_TEXT[h.autoWhy || '대기'] + (barracks[h.post] ? L(' (' + (barracks[h.post].y < ROWS / 2 ? '위쪽' : '아래쪽') + ' 솥 담당)', ' (guards ' + (barracks[h.post].y < ROWS / 2 ? 'top' : 'bottom') + ' cauldron)') : '') + L('. 스킬도 스스로 씀', '. Casts skills on its own')
      : L('\n<b>수동</b>: 명령받은 곳을 지킴. <kbd>A</kbd>로 자동', '\n<b>Manual</b>: holds where ordered. <kbd>A</kbd> for Auto')) + (v17 ? heroCardTip(h) : '');
}
function slimeTip(u) {
  const hs = auraHeroes(u), dmg = slimeHitPower(u) * DAMAGE_PER_POWER * auraMult(hs);
  const atk = ATTACK_INTERVAL;
  return '<b>' + sideName(u.side) + L(' 슬라임, HP ', ' slime, HP ') + fmt(u.hp) + '</b>' + L('\n가장 컸을 때 HP ', '\nPeak HP ') + fmt(maxHpOf(u)) +
    L('\n합치면 HP가 더해지고 몸이 커집니다. 맞거나 일하면 작아집니다.', '\nMerging adds HP and grows the body. Hits and work shrink it.') +
    L('\n피해 ', '\nDamage ') + fmt(dmg) + (hs.length ? L(' (영웅 오라)', ' (hero aura)') : '') + L(', ' + atk.toFixed(2) + '초마다', ' every ' + atk.toFixed(2) + ' s') +
    L('\n사거리 ', '\nRange ') + BASE_RANGE + L(' (대상보다 높은 높이 1당 +1)\n명령: ', ' (+1 per height above target)\nOrder: ') + MODE_NAME[u.mode] +
    (u.work ? '\n<b style="color:#b8e07a">' + (u.work === 'house' ? L('집 짓는 중', 'Building a house') : L('밭 가는 중', 'Tilling a field')) + '</b>' + L(': HP가 줄어 몸이 작아집니다', ': burning HP, shrinking') : '') +
    (u.builder ? '\n<b style="color:#ffe8a0">' + L('건설꾼', 'Builder') + '</b>' + L(': 가까운 집터로 곧장 가서 HP를 들여 집을 짓습니다', ': heads for the nearest house lot and spends HP to build') : '') +
    (u.clumping ? '\n<b style="color:#ffe8a0">' + L('모이는 중', 'Gathering') + '</b>' + L(': 근처 일꾼과 합쳐 집을 지으려 함', ': merging with nearby workers to build a house') : '') +
    (u.house ? L('\n집에서 태어남', '\nBorn in a house') : '') + traitTip(u);
}
function houseTip(h) {
  const vil = inVillage(h), g = houseGold(h);
  return '<b>' + sideName(h.side) + L(' 집', ' house') + (vil ? L(' (마을)', ' (village)') : '') + '</b>' + (h.sym ? L('\n솥 재료: ', '\nCauldron fodder: ') + SYMS[h.sym].icon + ' ' + SYMS[h.sym].name + (h.side === PLAYER ? L(' <b style="color:#d9a0ff">(클릭: 솥에 넣기)</b>', ' <b style="color:#d9a0ff">(click: into the cauldron)</b>') : '') : '') + (h.mut ? mutHouseTip(h) : '') + '\nHP ' + Math.ceil(h.hp) + ' / ' + h.maxHp +
    L('\n2초마다 +' + g + '골드', '\n+' + g + ' gold every 2 s') + (vil ? L(' (마을 보너스 +' + VILLAGE_GOLD + ')', ' (village bonus +' + VILLAGE_GOLD + ')') : L(' (집 ' + (VILLAGE_MIN + 1) + '채가 ' + VILLAGE_RADIUS + '타일 안에 모이면 마을: +' + VILLAGE_GOLD + ')', ' (' + (VILLAGE_MIN + 1) + ' houses within ' + VILLAGE_RADIUS + ' tiles make a village: +' + VILLAGE_GOLD + ')')) +
    L('\n땅, 밭, 집 수입은 합쳐서 2초에 최대 +' + ESTATE_GOLD_CAP + ' (넘는 집은 슬라임만 냄)', '\nLand, field and house gold together top out at +' + ESTATE_GOLD_CAP + ' per 2 s (extra houses only make slimes)') +
    L('\n다음 슬라임 ', '\nNext slime ') + (h.broke ? L('골드 부족: 골드 ' + slimeCost + '이 모이면 바로', 'No gold: as soon as you have ' + slimeCost) : L(Math.max(0, h.spawnT).toFixed(1) + '초 뒤', 'in ' + Math.max(0, h.spawnT).toFixed(1) + ' s')) + L(' (HP ' + HOUSE_SPAWN_POWER * HP_PER_POWER + ', ' + HOUSE_SPAWN_INTERVAL + '초마다, 하나에 ' + slimeCost + '골드)\n' + FIELD_SPROUT_SECS + '초마다 둘레 8칸의 빈 내 땅에 밭이 하나씩 돋아납니다.\n적이 공격해 부술 수 있습니다 (부서지면 밭이 더 돋지 않음).',
      ' (HP ' + HOUSE_SPAWN_POWER * HP_PER_POWER + ', every ' + HOUSE_SPAWN_INTERVAL + ' s, ' + slimeCost + ' gold each)\nEvery ' + FIELD_SPROUT_SECS + ' s a field sprouts on an empty tile of yours among the 8 around it.\nEnemies can smash it (no more fields once it falls).') +
    (h.side === PLAYER ? L('\n<i style="color:#d9a0ff">이 집 사람들은 언젠가 모두 솥에 들어갑니다. 본인들만 모릅니다.</i>', '\n<i style="color:#d9a0ff">Everyone in this house ends up in the cauldron someday. They just don\'t know it yet.</i>') : L('\n<i style="color:#d9a0ff">저 집 사람들은 적 영주의 솥 재료입니다.</i>', '\n<i style="color:#d9a0ff">The folks in that house are the enemy lord\'s cauldron stock.</i>'));
}
function tileTip(x, y) {
  const i = y * COLS + x, o = owner[i];
  if (buildP[i] > 0) return L('<b>집 짓는 중</b> ', '<b>House going up</b> ') + pct(buildP[i] / HOUSE_BUILD_TIME) + L('\n일꾼이 쓰러져도 진행은 남습니다.', '\nProgress stays even if the workers fall.');
  if (tileKind[i] === FIELD) {
    const stage = Math.min(3, Math.floor((time - fieldAt[i]) / CROP_GROW_STEP));
    return '<b>' + sideName(o) + L(' 밭</b> (', ' field</b> (') + L(['씨앗', '새싹', '푸른 작물', '황금 작물'], ['seed', 'sprout', 'green crop', 'golden crop'])[stage] + L(')\n밭 ' + FIELDS_PER_GOLD + '개마다 2초에 +1골드 (맨땅은 ' +
      TERRITORY_TILES_PER_GOLD + '타일마다)\n', ')\n+1 gold per 2 s for every ' + FIELDS_PER_GOLD + ' fields (bare land: every ' + TERRITORY_TILES_PER_GOLD + ' tiles)\n') + (o === PLAYER ? L('내 밭: ' + fieldN[PLAYER] + '개', 'My fields: ' + fieldN[PLAYER]) : L('적 밭: ' + fieldN[ENEMY] + '개', 'Enemy fields: ' + fieldN[ENEMY])) +
      L('\n집 둘레에 저절로 돋아납니다. 적 유닛이 밟으면 짓밟혀 주인 없는 맨땅이 됩니다.', '\nSprouts around houses on its own. Enemy feet trample it back to unowned dirt.');
  }
  if (tillP[i] > 0) return L('<b>밭 가는 중</b> ', '<b>Tilling</b> ') + pct(tillP[i] / TILL_TIME) + L('\n일꾼이 쓰러져도 진행은 남습니다.', '\nProgress stays even if the workers fall.');
  if (o >= 0 && houseLot(o, x, y)) return '<b>' + sideName(o) + L(' 집터</b>\n집 자리로 비워 둡니다 (한 칸 띄운 바둑판, 밭이 돋지 않음).\n일꾼이 HP를 들여 집을 짓습니다.', ' house lot</b>\nKept clear for a house (checkerboard with gaps; no fields).\nWorkers spend HP to build here.');
  return '';
}
function vatTip(b) {
  if (!b.alive) return '<b>' + sideName(b.side) + L(' 솥</b>\n파괴됨', ' cauldron</b>\nDestroyed');
  return '<b>' + sideName(b.side) + L(' 슬라임 솥</b>', ' slime cauldron</b>') + '\nHP ' + Math.ceil(b.hp) + ' / ' + Math.round(b.maxHp) +
    L('\n다음 슬라임 ', '\nNext slime ') + (b.broke ? L('골드 부족: 골드 ' + slimeCost + '이 모이면 바로', 'No gold: as soon as you have ' + slimeCost) : L(Math.max(0, b.spawnT).toFixed(1) + '초 뒤', 'in ' + Math.max(0, b.spawnT).toFixed(1) + ' s')) + ', HP ' + fmt(b.power * HP_PER_POWER) + L(' (' + +b.interval.toFixed(2) + '초마다, 하나에 ' + slimeCost + '골드)', ' (every ' + +b.interval.toFixed(2) + ' s, ' + slimeCost + ' gold each)') +
    L('\n솥의 땅: ', '\nCauldron land: ') + pct(groundShare(b)) + (b.blocked ? L(' - 막힘: 생산 대신 땅을 한 칸씩 되찾음', ' - blocked: reclaims land tile by tile instead') : '') +
    (b.capT > 0 ? L('\n점령당하는 중: ', '\nBeing captured: ') + b.capT.toFixed(1) + ' / ' + vatCaptureTime(b) + L('초', ' s') : '') +
    (b === heroSpawnBarracks() ? L('\n새 영웅이 여기서 나옵니다', '\nNew heroes come out here') : '') +
    (v17 ? L('\n<b style="color:#d9a0ff">솥 슬롯</b>: 슬라임마다 3x3을 돌려 줄이 맞으면 변이', '\n<b style="color:#d9a0ff">Cauldron slots</b>: each slime spins a 3x3; a line mutates it') + (b.bias ? L('\n다음 ' + b.bias.n + '번: ' + SYMS[b.bias.sym].icon + ' ' + SYMS[b.bias.sym].name + ' 쪽으로 기욺', '\nNext ' + b.bias.n + ' spins lean ' + SYMS[b.bias.sym].icon + ' ' + SYMS[b.bias.sym].name) : '') +
      (b.ingr ? L('\n솥 재료 (이 전투): ', '\nCauldron ingredients (this battle): ') + Object.keys(b.ingr).map(k => SYMS[k].icon + 'x' + b.ingr[k]).join(' ') : '') + // v0.28
      (b.mutQ && b.mutQ.length ? L('\n다음 슬라임 확정: ', '\nNext slimes locked in: ') + b.mutQ.map(k => TRAITS[k].icon + ' ' + TRAITS[k].name).join(', ') : '') : '');
}
function cardTip(c) {
  c = charKey(c);
  const ch = CHARS[c], d = HERO_TYPES[ch.type], h = { isHero: true, char: c, type: ch.type, star: 1, lvl: charLvl(c), rank: btRank(charBt(c)) };
  return '<b>' + ch.name + ' \u2605</b> Lv ' + h.lvl + ' (' + HERO_COST + L('골드)', ' gold)') + '\n<b style="color:' + ch.color + '">' + L('패시브', 'Passive') + '</b> (' + L('등급 ', 'rank ') + h.rank + '): ' +
    passiveText(c, h.rank) + '\nHP ' + fmt(heroMaxHp(h)) + L(', 피해 ' + fmt(heroDmg(h)) + ', ' + fmt(heroAtk(h)) + '초마다\n사거리 ' + d.range +
    ', 이동 타일당 ' + fmt(heroMove(h)) + '초\nQ (쿨다운 ' + d.skillCd + '초): ', ', damage ' + fmt(heroDmg(h)) + ' every ' + fmt(heroAtk(h)) + ' s\nRange ' + d.range +
    ', move ' + fmt(heroMove(h)) + ' s/tile\nQ (cooldown ' + d.skillCd + ' s): ') + SKILL_TEXT[ch.type](h) + L('\n같은 캐릭터 3명이 합체합니다.', '\n3 of the same hero merge into one.');
}
// what is under a canvas point: hero > slime > vat > house > tile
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
  return inBounds(tx, ty) ? tileTip(tx, ty) : '';
}
function updateTip() {
  let html = '';
  if (touchUI && !touchTip) { tipEl.style.display = 'none'; return; } // v0.22: on touch screens tooltips come from a long press only
  if (hoverCard !== null && shop[hoverCard]) html = cardTip(shop[hoverCard]);
  else if (mouseTile && mouseTile.px !== undefined && !boxing && !dragHero && !dragFlag) html = hoverTarget(mouseTile.px, mouseTile.py);
  if (!html || !mouseClient) { tipEl.style.display = 'none'; return; }
  if (tipEl.innerHTML !== html) tipEl.innerHTML = html;
  tipEl.style.display = 'block';
  const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  tipEl.style.left = Math.min(window.innerWidth - w - 4, mouseClient.x + 16) + 'px';
  tipEl.style.top = Math.min(window.innerHeight - h - 4, mouseClient.y + 16) + 'px';
}
document.getElementById('reroll').addEventListener('click', e => { reroll(); e.currentTarget.blur(); });

let dragStart = null;
const ghost = document.getElementById('ghost');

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
document.getElementById('sellsel').addEventListener('click', e => { sellHero(selected); e.currentTarget.blur(); });
