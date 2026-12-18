'use strict';
// v0.19 onboarding: progressive unlock along the conquest map, the goal line on the battle view, next-action hints.
//  stage 0 (no region won yet): shop, 3-merge, plain fighting only. Enemy plain too (v17 off).
//  stage 1 (one region won):    + 솥 슬롯 and 솥에 넣기 (v17 on).
//  stage 2 (two won, practice): everything (commander level, bench, items, terrain lever, stance).
// save.unlock only goes up (see endRun); save.hints lists the hints already shown (each shows once per save).
// The self-test turns the whole thing off (unlockOn = false): stage stays 2 and v17 is left as the test sets it.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

const UNLOCK_ALL = 2;
let unlockOn = true, stage = UNLOCK_ALL;
const HINT_IDS = ['buy', 'merge', 'slot', 'feed', 'bench', 'pick'];
const HINT_TIME = 6, GOAL_ARROW_TIME = 10;

// stage of a new run: practice shows everything, a map run follows save.unlock
function stageFor(region) { return !unlockOn || region === null || region === undefined ? UNLOCK_ALL : Math.min(UNLOCK_ALL, save.unlock || 0); }

// run-side effects of a low stage (called at the end of reset())
function applyStage() {
  if (stage < UNLOCK_ALL) { cmdLvl[PLAYER] = CMD_MAX_LEVEL; hintT = 0; } // no commander level to manage: the field takes every hero
  const hide = stage < UNLOCK_ALL;
  const row = id => { const e = document.getElementById(id); return e && (e.closest('.stat') || e); };
  for (const e of [row('stance'), row('cooldown'), row('ip'), row('incb'), row('fp'), row('herobar'), row('cmdbox'), row('hbenchbox'), row('benchbox'), row('itemsel'),
                   document.querySelector('#hud .legend')])
    if (e) e.style.display = hide ? 'none' : '';
}

const NEW_FEAT = {
  1: { title: L('새 기능: 솥 슬롯', 'New: cauldron slots'),
       lines: [L('솥이 슬라임을 낼 때마다 3x3 판이 돌고, 줄이 맞으면 돌연변이 슬라임이 나옵니다.', 'Every slime a cauldron makes spins a 3x3 board; a line of three makes a mutant slime.'),
               L('내 집을 클릭해 솥에 넣기: 그 집의 재료가 다음 10번 판에 자주 나옵니다.', 'Click your house to put it in the pot: its ingredient shows up more for the next 10 spins.')] },
  2: { title: L('새 기능: 지휘 레벨, 대기석, 아이템', 'New: command level, bench, items'),
       lines: [L('E로 지휘 레벨을 올리면 필드에 영웅을 더 세웁니다. 넘친 영웅은 대기석에서 기다립니다.', 'E raises your command level, so more heroes fit on the field. Extra heroes wait on the bench.'),
               L('적 영웅과 큰 슬라임이 아이템을 떨어뜨립니다. 지형 레버와 개척 버튼도 열렸습니다.', 'Enemy heroes and big slimes drop items. The terrain lever and the work button are open too.')] },
};
const newFeatCard = s => NEW_FEAT[s] ? '<div class="cc" style="margin:8px 0;border-color:#ffd24a"><b style="color:#ffd24a;font-size:15px">\u2728 ' + NEW_FEAT[s].title + '</b>' +
  NEW_FEAT[s].lines.map(l => '<div style="margin-top:3px">' + l + '</div>').join('') + '</div>' : '';

// ---------------- goal line (canvas, drawn after the board) ----------------
function drawGoal() {
  if (metaScreen || !barracks) return;
  const left = barracks.filter(b => b.alive && b.side === ENEMY);
  const txt = L('적 솥을 모두 부숴라 (남은 솥 ' + left.length + ')', 'Destroy every enemy cauldron (' + left.length + ' left)');
  ctx.font = 'bold 15px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(txt).width + 24, x = canvas.width / 2;
  ctx.fillStyle = 'rgba(40,12,12,0.85)'; ctx.fillRect(x - w / 2, 4, w, 24);
  ctx.strokeStyle = '#ff8866'; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, 4, w, 24); ctx.lineWidth = 1;
  ctx.fillStyle = '#ffd9c8'; ctx.fillText(txt, x, 16.5);
  if (time < GOAL_ARROW_TIME && !gameOver && left.length) { // pulsing arrow over the nearest enemy cauldron
    const mine = barracks.filter(b => b.alive && b.side === PLAYER);
    const d = b => Math.min(...mine.map(m => Math.hypot(m.x - b.x, m.y - b.y)), 99);
    const b = left.reduce((a, c) => d(c) < d(a) ? c : a);
    const [X, Y0] = P(b.x, b.y), bob = Math.sin(rt * 6) * 6, Y = Y0 - 58 + bob;
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(rt * 6);
    ctx.fillStyle = '#ff5a3a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(X, Y + 18); ctx.lineTo(X - 13, Y); ctx.lineTo(X - 5, Y); ctx.lineTo(X - 5, Y - 14); ctx.lineTo(X + 5, Y - 14); ctx.lineTo(X + 5, Y); ctx.lineTo(X + 13, Y); ctx.closePath();
    ctx.fill(); ctx.stroke(); ctx.lineWidth = 1; ctx.globalAlpha = 1;
  }
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
}

// ---------------- next-action hints (DOM bubble next to what they point at; real time, never in the self-test) ----------------
const hintEl = document.createElement('div');
hintEl.id = 'guidehint';
document.body.appendChild(hintEl);
let hint = null;
const hintSeen = id => save.hints && save.hints.includes(id);
function markHint(id) { if (!save.hints) save.hints = []; if (!save.hints.includes(id)) { save.hints.push(id); writeSave(); } }
const myHeroes = () => [...units.filter(u => u.isHero && u.side === PLAYER && u.hp > 0), ...heroBench[PLAYER]];
function samePair() {
  const n = {};
  for (const h of myHeroes()) if (h.star < HERO_MAX_STAR) { const k = h.char + ':' + h.star; n[k] = (n[k] || 0) + 1; }
  return Object.values(n).some(v => v === 2);
}
// each: when it applies, what it says, where it points (DOM element or tile), when it is done
const HINTS = {
  buy:   { when: () => gold >= HERO_COST && !myHeroes().length, text: () => L('영웅을 사세요 (1~5 키)', 'Buy a hero (keys 1-5)'), el: () => document.getElementById('shop'), glow: true,
           done: () => myHeroes().length > 0 },
  merge: { when: samePair, text: () => L('같은 영웅 하나 더 \u2192 3합체!', 'One more of the same hero \u2192 3-merge!'), el: () => document.getElementById('shop'), glow: true, done: () => !samePair() },
  slot:  { when: () => v17 && effects.some(e => e.slot && e.side === PLAYER), text: () => L('줄이 맞으면 돌연변이 슬라임', 'Three in a line = mutant slime'),
           tile: () => { const e = effects.find(e => e.slot && e.side === PLAYER); return e && { x: e.x, y: e.y, up: 70 }; } },
  feed:  { when: () => v17 && houses.some(h => h.side === PLAYER && h.hp > 0 && h.sym), text: () => L('집을 눌러 솥에 넣기', 'Click a house to put it in the pot'),
           tile: () => { const h = houses.find(h => h.side === PLAYER && h.hp > 0 && h.sym); return h && { x: h.x, y: h.y, up: 34 }; },
           done: () => !!hmHouse },
  bench: { when: () => stage >= UNLOCK_ALL && heroBench[PLAYER].length > 0, text: () => L('필드가 가득 차서 대기석에서 기다립니다. 솥으로 끌어다 놓으면 출전', 'Field full: this hero waits on the bench. Drag it onto a cauldron to deploy'),
           el: () => document.getElementById('hbenchbox'), done: () => !heroBench[PLAYER].length },
  pick:  { when: () => !!lvPick, text: () => L('카드 하나를 고르세요', 'Pick one card'), el: () => lvEl, done: () => !lvPick, below: true },
};
function tickGuide(dt) {
  const live = !metaScreen && !gameOver && barracks && !autotest && !tut;
  if (hint) {
    const H = HINTS[hint.id];
    hint.t -= dt;
    if (!live || hint.t <= 0 || (H.done && H.done())) hint = null;
  }
  if (!hint && live) for (const id of HINT_IDS) if (!hintSeen(id) && HINTS[id].when()) { hint = { id, t: HINT_TIME }; markHint(id); break; }
  const shopEl = document.getElementById('shop');
  if (shopEl) shopEl.classList.toggle('glow', !!(hint && HINTS[hint.id].glow));
  if (!hint) { hintEl.style.display = 'none'; return; }
  const H = HINTS[hint.id], txt = H.text();
  if (hintEl.textContent !== txt) hintEl.textContent = txt;
  hintEl.style.display = 'block';
  let x, y;
  if (H.tile) {
    const t = H.tile(); if (!t) { hintEl.style.display = 'none'; return; }
    const r = canvas.getBoundingClientRect(), k = r.width / canvas.width, [X, Y] = P(t.x, t.y);
    x = r.left + X * k - hintEl.offsetWidth / 2; y = r.top + (Y - t.up) * k - hintEl.offsetHeight;
  } else {
    const e = H.el(); if (!e || !e.offsetParent && e !== lvEl) { hintEl.style.display = 'none'; return; }
    const r = e.getBoundingClientRect();
    if (H.below) { x = r.left + r.width / 2 - hintEl.offsetWidth / 2; y = r.bottom + 8; }
    else { x = r.left - hintEl.offsetWidth - 12; y = r.top + r.height / 2 - hintEl.offsetHeight / 2; }
  }
  hintEl.style.left = Math.max(4, x) + 'px'; hintEl.style.top = Math.max(4, y) + 'px';
}
