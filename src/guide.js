'use strict';
// v0.19 onboarding: progressive unlock along the conquest map, the goal line on the battle view, next-action hints.
//  stage 0 (no region won yet): shop, 3-merge, plain fighting only. Enemy plain too (v17 off).
//  stage 1 (one region won):    + 솥 슬롯 and 솥에 넣기 (v17 on).
//  stage 2 (two won, practice): + the hero bench (v0.21: nothing else left to unlock).
// save.unlock only goes up (see endRun); save.hints lists the hints already shown (each shows once per save).
// The self-test turns the whole thing off (unlockOn = false): stage stays 2 and v17 is left as the test sets it.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

const UNLOCK_ALL = 2;
let unlockOn = true, stage = UNLOCK_ALL;
const HINT_IDS = ['buy', 'merge', 'slot', 'feed', 'bench', 'pick'];
const HINT_TIME = 6, GOAL_ARROW_TIME = 10;

// stage of a new run: practice shows everything, a map run follows save.unlock
function stageFor(region) { return UNLOCK_ALL; } // v0.23: no progressive unlock any more (everything open from the start; hints and the tutorial stay)

// run-side effects of a low stage (called at the end of reset())
function applyStage() {
  const hide = stage < UNLOCK_ALL;
  const row = id => { const e = document.getElementById(id); return e && (e.closest('.stat') || e); };
  for (const e of [row('ip'), row('incb'), row('fp'), row('herobar'), row('hbenchbox'),
                   document.querySelector('#hud .legend')])
    if (e) e.style.display = hide ? 'none' : '';
}

const NEW_FEAT = {}; // v0.23: nothing is unlocked by winning lands any more
const newFeatCard = s => NEW_FEAT[s] ? '<div class="cc" style="margin:8px 0;border-color:#ffd24a"><b style="color:#ffd24a;font-size:15px">\u2728 ' + NEW_FEAT[s].title + '</b>' +
  NEW_FEAT[s].lines.map(l => '<div style="margin-top:3px">' + l + '</div>').join('') + '</div>' : '';

// ---------------- goal line (canvas, drawn after the board) ----------------
function drawGoal() {
  if (metaScreen || !barracks) return;
  const left = barracks.filter(b => b.alive && b.side === ENEMY);
  if (deckOn()) drawSynergies(); // v0.31
  const rout = coop && !gameOver && coopRoutT > 0 ? Math.ceil(COOP_ROUT_SECS - coopRoutT) : 0; // v0.32.2
  const txt = rout ? L('우리 병력 0! ' + rout + '초 안에 아무도 없으면 패배', 'No army! Defeat in ' + rout + ' s unless someone takes the field') : musou ? musouGoalText(left.length) : L('적 솥을 모두 부숴라 (남은 솥 ' + left.length + ')', 'Destroy every enemy cauldron (' + left.length + ' left)') + (evCrack() > 1.05 ? L(' · 솥 금 x', ' · cracks x') + evCrack().toFixed(1) : '') + exGoal(); // v0.34: expedition clock
  ctx.font = 'bold 15px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(txt).width + 24, x = CW / 2;
  ctx.fillStyle = 'rgba(40,12,12,0.85)'; ctx.fillRect(x - w / 2, 4, w, 24);
  ctx.strokeStyle = '#ff8866'; ctx.lineWidth = 1.5; ctx.strokeRect(x - w / 2, 4, w, 24); ctx.lineWidth = 1;
  ctx.fillStyle = '#ffd9c8'; ctx.fillText(txt, x, 16.5);
  // v0.25: one-line battle state: units on the field per side, with a blue/red split bar
  let myN = 0, foes = 0;
  for (const u of units) if (u.hp > 0) { if (u.side === PLAYER) myN++; else foes++; }
  const bw = 200, bx = x - bw / 2, by = 31, f = myN / Math.max(1, myN + foes);
  ctx.fillStyle = 'rgba(10,10,16,0.8)'; ctx.fillRect(bx - 2, by - 1, bw + 4, 18);
  ctx.fillStyle = '#2a64c8'; ctx.fillRect(bx, by + 1, bw * f, 14);
  ctx.fillStyle = '#c83434'; ctx.fillRect(bx + bw * f, by + 1, bw * (1 - f), 14);
  ctx.font = 'bold 12px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
  const st = L('내 병력 ' + myN + ' vs 적 ' + foes, 'My army ' + myN + ' vs Enemy ' + foes);
  ctx.strokeText(st, x, by + 8.5); ctx.fillStyle = '#fff'; ctx.fillText(st, x, by + 8.5); ctx.lineWidth = 1;
  if (comebackSide >= 0 && !gameOver) { // v0.29: the side behind gets a comeback boost
    const ct = comebackSide === PLAYER ? L('역전 기회!', 'Comeback!') : L('적 역전 기회', 'Enemy comeback');
    ctx.font = 'bold 10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.lineWidth = 3;
    const cx = comebackSide === PLAYER ? bx - 6 : bx + bw + 6; ctx.textAlign = comebackSide === PLAYER ? 'right' : 'left';
    ctx.strokeText(ct, cx, by + 8.5); ctx.fillStyle = comebackSide === PLAYER ? '#9fd0ff' : '#ff9a8a'; ctx.fillText(ct, cx, by + 8.5); ctx.lineWidth = 1; ctx.textAlign = 'center';
  }
  drawEventStrip(); // v0.33 (src/events.js)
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
  pick:  { when: () => !!lvPick, text: () => L('레벨업! 3초 안에 카드를 고르세요 (클릭 또는 Z/X/C), 아니면 무작위', 'Level up! Pick a card within 3 s (click or Z/X/C), or one is picked at random'), el: () => lvEl, done: () => !lvPick },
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
    const r = canvas.getBoundingClientRect(), k = r.width / CW, [X, Y] = P(t.x, t.y);
    x = r.left + X * k - hintEl.offsetWidth / 2; y = r.top + (Y - t.up) * k - hintEl.offsetHeight;
  } else {
    const e = H.el(); if (!e || !e.offsetParent && e !== lvEl) { hintEl.style.display = 'none'; return; }
    const r = e.getBoundingClientRect();
    if (mobile && r.top > innerHeight / 2) { x = r.left + r.width / 2 - hintEl.offsetWidth / 2; y = r.top - hintEl.offsetHeight - 8; } // phone bottom bar: above it
    else if (H.below) { x = r.left + r.width / 2 - hintEl.offsetWidth / 2; y = r.bottom + 8; }
    else { x = r.left - hintEl.offsetWidth - 12; y = r.top + r.height / 2 - hintEl.offsetHeight / 2; }
  }
  hintEl.style.left = Math.max(4, x) + 'px'; hintEl.style.top = Math.max(4, y) + 'px';
}
