'use strict';
// Main loop, self-test seed, save load, reset, and boot.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- main loop ----------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  rt += dt; shakeT = Math.max(0, shakeT - dt); flashT = Math.max(0, flashT - dt); msgT = Math.max(0, msgT - dt);
  slowCd = Math.max(0, slowCd - dt); const slow = slowT > 0; slowT = Math.max(0, slowT - dt); // v0.25 mutant birth slow motion
  tickPick();
  for (let i = 0; i < speed; i++) if (!paused && !gameOver && !metaScreen && !lvPick && !(tut && tut.hold)) update(slow ? dt * 0.3 : dt); // 2x = two normal steps per frame; a level-up pick holds the battle
  if (gameOver && resultAt !== null && rt >= resultAt && !metaScreen) { resultAt = null; showMeta('result'); }
  draw();
  drawGoal();
  drawVersion();
  tickGuide(dt);
  tickTutorial(dt);
  updateHud();
  requestAnimationFrame(frame);
}

// Headless self-test: open index.html#autotest (or #autotest=SEED) to simulate ~3.5 minutes and print a summary in the title.
const autotest = /^#autotest(=(\d+))?$/.exec(location.hash);
if (autotest) { // seeded random so the run is reproducible
  let seed = +(autotest[2] || 1);
  Math.random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}

if (autotest) { storageOk = false; save = freshSave(); startStance = 'off'; startHeroAuto = false; slimeCost = 0; baseGold = 1; enemyShop = false; heroCapOverride = 8; v17 = false; unlockOn = false; } // the self-test never touches the real save; old checks run without work
else loadSave();
reset();
renderDeckRow();

// v0.17 screenshots: index.html#shot=1 (slot spins and mutated slimes) or #shot=2 (a level-up pick), after a simulated fight
const shot = /^#shot=([12])$/.exec(location.hash);
if (shot) {
  lvNoAuto = true;
  for (let t = 0; t < 30 * 50; t++) {
    if (gold >= HERO_COST + 2) { const i = shop.findIndex(Boolean); if (i >= 0) buyHero(i); else reroll(); }
    update(1 / 30);
    if (shot[1] === '1') lvQueue = [];
    else if (lvQueue.length && t > 30 * 25) break;
  }
  if (shot[1] === '1') {
    const h = houses.find(o => o.side === PLAYER && o.hp > 0); if (h) feedHouse(h);
    for (const b of barracks) if (b.alive) { b.bias = b.side === PLAYER ? { sym: 'ember', n: 10 } : b.bias; spawn(b); }
    for (let t = 0; t < 26; t++) update(1 / 30);
    lvQueue = []; speed = 0; // frozen for the screenshot (no pause overlay, no pick)
  }
} else if (/^#shot=[34]$/.test(location.hash)) { // v0.19 screenshots on a throwaway save: 3 = first land (goal line, arrow, buy hint), 4 = the 3-merge hint
  storageOk = false; save = freshSave(); save.map.intro = true;
  startRun(0, 1);
  for (let t = 0; t < 30 * 3; t++) update(1 / 30);
  if (location.hash === '#shot=4') { save.hints = ['buy']; gold = 20; shop[0] = shop[1] = save.deck[0]; buyHero(0); buyHero(1); }
  speed = 0; // frozen; hints still run on real time
} else if (!autotest) showMeta('menu');
if (!autotest) requestAnimationFrame(frame);
