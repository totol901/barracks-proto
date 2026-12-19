'use strict';
// v0.20 guided tutorial battle (~2 minutes): one player cauldron, one weak enemy cauldron, no enemy heroes.
// The butler explains one thing per step in a speech box and a pulsing frame marks the UI element or tile; a step
// with hold freezes the battle until the player does the action. Offered on a fresh save before the conquest map
// (menus.js 'tutoffer'), always on the main menu. Finishing, retreating or skipping sets save.tutorial.
// Hooks elsewhere: reset() calls tutSetup(), endRun() hands off to tutEnd(), clickTile() asks tutClick(), the main loop
// holds update() while tut.hold, spinBoard() honours vat.forceGrid, tickGuide() stays quiet.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

let tut = null, tutWin = false, tutPrevShop = false;
const TUT_FORCE_GRID = ['ember', 'ember', 'ember', 'crop', 'bone', 'ice', 'coin', 'villager', 'crop']; // top row: a fire slime
const tutVat = s => barracks.find(b => b.alive && b.side === s);
const tutChar = () => save.deck[0];

const TUT_STEPS = [
  { hold: true, tile: () => tutVat(PLAYER), up: 18,
    say: L('주인님, 이것이 주인님의 솥입니다. 마을 사람을 넣으면 슬라임이 나오지요. 슬라임은 알아서 걷고 알아서 싸웁니다. 마을 사람들보다 훨씬 말을 잘 듣습니다. 반짝이는 솥을 클릭해 보시지요.',
           'My lord, behold your cauldron. Villagers go in, slimes come out. Slimes walk and fight on their own, and they complain far less than the villagers did. Click the glowing cauldron.'),
    done: () => tut.clicked },
  { hold: false, el: () => document.getElementById('gold'), enter: () => { tut.g0 = gold; },
    say: L('골드입니다. 땅과 세금에서 저절로 들어옵니다. 오르는 숫자를 지켜보십시오. 이 성에서 가장 정직한 숫자입니다.',
           'Gold. It trickles in from your land and your taxes. Watch the number go up. It is the most honest thing in this castle.'),
    done: () => tut.t > 2.5 && gold > tut.g0 },
  { hold: true, el: () => document.querySelector('#cards .card:not(.empty)'),
    say: L('영웅을 하나 사시지요. 상점이... 우연히도 같은 영웅만 진열했군요. 반짝이는 카드를 클릭하십시오 (또는 1 키).',
           'Buy a hero. The shop has, by pure coincidence, only one hero on offer today. Click the glowing card (or press 1).'),
    done: () => units.some(u => u.isHero && u.side === PLAYER && u.hp > 0) },
  { hold: true, el: () => document.querySelector('#cards .card:not(.empty)'),
    say: L('같은 영웅 셋이면 하나로 합쳐 2성이 됩니다. 나머지 둘은... 계약서의 작은 글씨를 안 읽었지요. 두 명 더 사십시오.',
           'Three of the same hero merge into one 2-star. The other two did not read the small print. Buy two more.'),
    done: () => !!(tut.hero = units.find(u => u.isHero && u.side === PLAYER && u.hp > 0 && u.star >= 2)),
    leave: () => {
      const h = tut.hero;
      effects.push({ burst: true, x: h.x, y: h.y, t: 1.2, max: 1.2, color: '#ffd24a', colors: ['#ffd24a', '#fff', '#ff8a3d'], n: 30 });
      effects.push({ text: L('2성!', 'Two stars!'), x: h.x, y: h.y, t: 2, max: 2, color: '#ffe680' });
      notify(L('2성! 훌륭합니다, 주인님. 둘이 사라졌지만 아무도 그리워하지 않을 겁니다.', 'Two stars! Splendid, my lord. Two heroes gone, and nobody will miss them.'));
    } },
  { hold: true, tile: () => tut.hero, up: 14, enter: () => { selected = null; group = null; },
    say: L('2성입니다! 영웅은 알아서 싸웁니다 (자동). 직접 부리고 싶으시면 영웅을 클릭하십시오.',
           'Two stars! Heroes fight on their own (auto). To give orders yourself, click the hero.'),
    done: () => selected === tut.hero || tut.hero.hp <= 0 },
  { hold: true, tile: () => tutVat(PLAYER) && { x: tutVat(PLAYER).x + 4, y: tutVat(PLAYER).y }, up: 0,
    say: L('이제 아무 칸이나 클릭하면 그리로 갑니다 (이 칸은 어떻습니까). 이 순간부터 수동입니다. 주인님 말만 듣지요.',
           'Now click any tile and it marches there (this one, say). From now on it is on manual and listens only to you.'),
    done: () => tut.hero.mode === 'hold' || tut.hero.hp <= 0 },
  { hold: false, tile: () => tut.hero, up: 14,
    say: L('지겨워지시면 영웅을 고른 채 A 키를 누르십시오. 다시 자동으로 돌아갑니다. 저도 그런 키가 있었으면 좋겠군요.',
           'When you tire of it, keep the hero selected and press A: it goes back to auto. I wish I came with such a key.'),
    done: () => tut.hero.mode === 'auto' || tut.hero.hp <= 0 },
  { hold: false, tile: () => tutVat(PLAYER), up: 50,
    enter: () => { const v = tutVat(PLAYER); if (v) { v.forceGrid = TUT_FORCE_GRID.slice(); v.spawnT = Math.min(v.spawnT, 0.3); } gold += 5; tut.slot = false; },
    say: L('솥 슬롯입니다. 슬라임이 나올 때마다 3x3 판이 돌고, 세 개가 한 줄이면 돌연변이 슬라임이 나옵니다. 이번 판은... 제가 살짝 손을 봤습니다.',
           'The cauldron slots. Every slime spins a 3x3 board; three in a line makes a mutant slime. I may have nudged this one.'),
    done: () => {
      const e = effects.find(e => e.slot && e.side === PLAYER && e.lines.length);
      if (e) tut.slot = true;
      return tut.slot && (!e || e.t < 0.5) && tut.t > 2;
    } },
  { hold: true, tile: () => tut.house, up: 10,
    enter: () => {
      selected = null; group = null;
      const v = tutVat(PLAYER), x = v ? v.x + 2 : 3, y = v ? Math.min(ROWS - 1, v.y + 2) : 9;
      for (const u of units) if (!u.isHero && u.x === x && u.y === y) u.hp = 0; // clear the lot
      units = units.filter(u => u.hp > 0);
      tut.house = makeHouse(PLAYER, x, y);
      if (!tut.house.sym) tut.house.sym = 'ember';
    },
    say: L('집과 밭은 슬라임 일꾼이 알아서 짓습니다. 집을 클릭하고 솥에 넣기를 누르면 그 재료가 다음 판에 자주 나옵니다. 세입자에게 미리 알리지 않는 것이 관례입니다.',
           'Slime workers build houses and fields on their own. Click a house and choose Melt it down: its ingredient shows up more in the next spins. It is customary not to warn the tenants.'),
    done: () => !houses.includes(tut.house) || tut.house.hp <= 0 },
  { hold: false, tile: () => tutVat(ENEMY), up: 18,
    enter: () => { const e = tutVat(ENEMY); if (e) { e.hp = Math.min(e.hp, e.maxHp * 0.35); e.interval *= 1.5; } },
    say: L('목표는 하나, 적 솥을 부수는 것입니다 (맨 위 줄을 보십시오). 저 솥은 약합니다. 주인님만큼은 아니지만요. 농담입니다.',
           'There is one goal: smash the enemy cauldron (see the line at the top). That one is weak. Not as weak as you, my lord. A joke.'),
    done: () => false },
];

// ---------------- DOM: speech box and pulsing frame ----------------
const tutBox = document.createElement('div'); tutBox.id = 'tutbox'; document.body.appendChild(tutBox);
const tutFrame = document.createElement('div'); tutFrame.id = 'tutframe'; document.body.appendChild(tutFrame);
tutBox.addEventListener('click', e => { if (e.target.dataset.tut === 'skip') { e.target.blur(); tutQuit(); } });

function startTutorial() {
  runRegion = null; runRule = null; runTier = 1; musou = false;
  if (!tut) tutPrevShop = enemyShop;
  enemyShop = false;
  tut = { step: 0, t: 0 };
  stage = 1; v17 = true;
  reset(); paused = false; confirmRetreat = false;
  renderDeckRow(); document.getElementById('tierv').textContent = L('튜토리얼', 'Tutorial');
  showMeta(null);
  return true;
}
// end of reset() while a tutorial runs: the small fixed map (flat, one cauldron each, weak enemy)
function tutSetup() {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) heights[y][x] = 1;
  fieldCache.clear();
  barracks = [barracks[0], barracks[2]];
  barracks.forEach((b, i) => { b.id = i; b.y = 7; });
  const [p, e] = barracks;
  p.x = 2; p.flag = { x: 4, y: 7 }; e.x = 14;
  e.maxHp *= 0.6; e.hp = e.maxHp; e.interval *= 2;
  heroBarracks = 0;
  owner.fill(-1);
  for (const b of barracks) forGround(b, TERRITORY_START_RADIUS, (x, y) => { owner[y * COLS + x] = b.side; });
  countTerritory();
  enemyHeroT = -1e9; eBudget = -1e9;
  tut.step = 0; tut.t = 0; tut.clicked = false; tut.hero = null; tut.house = null; tut.endAt = null;
  tutEnter(0);
}
function tutEnter(i) {
  tut.step = i; tut.t = 0;
  const S = TUT_STEPS[i];
  if (S && S.enter) S.enter();
  tutRender();
}
function tutRender() {
  const S = TUT_STEPS[tut.step];
  if (!S) { tutBox.style.display = 'none'; return; }
  tutBox.innerHTML = '<div class="who">\uD83E\uDD35 ' + L('집사', 'The Butler') + ' <span class="n">' + (tut.step + 1) + ' / ' + TUT_STEPS.length + '</span></div><div>' + S.say + '</div>' +
    '<button class="mb small" data-tut="skip">' + L('튜토리얼 건너뛰기', 'Skip tutorial') + '</button>';
  tutBox.style.display = 'block';
}
// a plain click on a tile; true when the tutorial used it
function tutClick(x, y) {
  if (!tut || tut.step !== 0) return false;
  const v = tutVat(PLAYER);
  if (v && cheb(v.x, v.y, x, y) <= 1) { tut.clicked = true; return true; }
  return false;
}
function tickTutorial(dt) {
  if (!tut) { tutBox.style.display = 'none'; tutFrame.style.display = 'none'; return; }
  if (tut.endAt !== null && tut.endAt !== undefined) {
    tutFrame.style.display = 'none'; tutBox.style.display = 'none';
    if (rt >= tut.endAt) { tut = null; showMeta('tutdone'); }
    return;
  }
  if (metaScreen) { tutBox.style.display = 'none'; tutFrame.style.display = 'none'; return; }
  const S = TUT_STEPS[tut.step];
  tut.hold = !!(S && S.hold);
  tut.t += dt;
  if (lvQueue.length || lvPick) { lvQueue = []; if (lvPick) { lvPick = null; lvEl.style.display = 'none'; } }
  if (tut.step === 2 || tut.step === 3) { // the rigged shop: the same hero in every slot, gold for it
    const c = tutChar();
    for (let i = 0; i < shop.length; i++) shop[i] = c;
    gold = Math.max(gold, HERO_COST);
    const ones = units.filter(u => u.isHero && u.side === PLAYER && u.hp > 0 && u.star === 1 && u.char === c);
    if (ones.length >= 3) { starUp(ones[0], ones.slice(1, 3)); units = units.filter(u => u.hp > 0); } // not side by side: merge anyway
  }
  if (tut.step === TUT_STEPS.length - 1 && tut.t > 60) { const e = tutVat(ENEMY); if (e) e.hp -= e.maxHp * 0.02 * dt; } // never drag on
  if (S && S.done()) { if (S.leave) S.leave(); tutEnter(tut.step + 1); return; }
  tutBox.style.display = 'block';
  const r = canvas.getBoundingClientRect();
  tutBox.style.left = (r.left + 10) + 'px'; tutBox.style.top = (r.bottom - tutBox.offsetHeight - 10) + 'px';
  let fr = null;
  if (S && S.el) { const e = S.el(); if (e && e.offsetParent) { const q = e.getBoundingClientRect(); fr = { x: q.left - 5, y: q.top - 5, w: q.width + 10, h: q.height + 10 }; } }
  else if (S && S.tile) {
    const t = S.tile();
    if (t) { const k = r.width / CW, [X, Y] = P(t.x, t.y), s = 64 * k; fr = { x: r.left + X * k - s / 2, y: r.top + (Y - S.up) * k - s / 2, w: s, h: s }; }
  }
  if (!fr) { tutFrame.style.display = 'none'; return; }
  Object.assign(tutFrame.style, { display: 'block', left: fr.x + 'px', top: fr.y + 'px', width: fr.w + 'px', height: fr.h + 'px' });
}
// endRun() while a tutorial runs: no rewards, no map change; mark it done and show the butler's last word
function tutEnd(win) {
  if (tut.endAt !== null && tut.endAt !== undefined) return null;
  tutWin = win; tut.endAt = rt + 1.5; tut.hold = false; resultAt = null;
  enemyShop = tutPrevShop;
  save.tutorial = true; writeSave();
  return null;
}
function tutQuit() {
  if (!tut) return;
  enemyShop = tutPrevShop;
  tut = null; gameOver = 'lose'; save.tutorial = true; writeSave();
  tutBox.style.display = 'none'; tutFrame.style.display = 'none';
  metaAction('play');
}
const tutDoneHtml = () => '<h2 style="color:' + (tutWin ? '#ffd24a' : '#ff8866') + '">' + (tutWin ? L('튜토리얼 완료', 'Tutorial complete') : L('튜토리얼 끝', 'Tutorial over')) + '</h2>' +
  '<p style="font-size:15px;line-height:1.6;color:#d9a0ff">\uD83E\uDD35 ' + (tutWin
    ? L('축하드립니다, 주인님. 첫 솥을 엎으셨군요. 이제 이웃 영주들 차례입니다. 솥은 제가 닦아 두겠습니다.', 'Congratulations, my lord. Your first cauldron is toppled. The neighbors are next. I shall scrub the pot.')
    : L('음. 솥이 식었군요. 연습이었으니 아무도 모를 겁니다. 제가 입을 다물면요.', 'Hm. The cauldron went cold. It was practice, so nobody will know. As long as I keep quiet.')) + '</p>' +
  '<div style="margin-top:16px"><button class="mb big" data-act="play">\u25B6 ' + L('정복 지도로', 'On to the conquest map') + '</button><button class="mb" data-act="menu">' + L('메뉴', 'Menu') + '</button></div>';
const tutOfferHtml = () => '<h2>' + L('튜토리얼', 'Tutorial') + '</h2><p style="font-size:15px;line-height:1.6;color:#d9a0ff">\uD83E\uDD35 ' +
  L('집사: 주인님, 정복을 시작하기 전에 2분짜리 연습 전투를 하시겠습니까? 살아남은 자들 말로는 도움이 됐다더군요.', 'The Butler: My lord, before the conquest, a two-minute practice battle? Those who survived it say it helped.') + '</p>' +
  '<div style="margin-top:16px"><button class="mb big" data-act="tutorial">\u25B6 ' + L('튜토리얼', 'Tutorial') + '</button><button class="mb big" data-act="tutskip">' + L('건너뛰기', 'Skip') + '</button></div>';
