'use strict';
// Main loop, self-test seed, save load, reset, and boot.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- main loop ----------------
let last = performance.now(), frameErr = false;
function frame(now) {
  frameAt = performance.now();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  rt += dt; shakeT = Math.max(0, shakeT - dt); flashT = Math.max(0, flashT - dt); msgT = Math.max(0, msgT - dt);
  tickPick(dt);
  if (!isHostOnline() && !isGuest()) { simStep(dt); coopFrame(dt); } // v0.32.1: online co-op (host sim, guest bookkeeping) runs on the worker ticker below, so it keeps going while a window isn't painted
  if (gameOver && resultAt !== null && rt >= resultAt && !metaScreen) { resultAt = null; showMeta('result'); }
  requestAnimationFrame(frame); // v0.32.1: asked first, so one bad frame can't stop the loop for good
  try {
    draw();
    drawGoal();
    drawVersion();
    coopDrawOverlay();
    tickGuide(dt);
    tickTutorial(dt);
    updateHud();
    sndTick(dt); // v0.33.1 (src/sound.js)
  } catch (e) { if (!frameErr) { frameErr = true; console.error('frame', e); } }
}

// 2x = two normal steps per frame; v0.26: a level-up pick no longer holds the battle; v0.32: a co-op guest only draws host snapshots
function simStep(dt) { for (let i = 0; i < speed; i++) if (!paused && !gameOver && !metaScreen && !(tut && tut.hold) && !isGuest()) update(dt); }
let hostTickAt = performance.now(), frameAt = performance.now();
netTicks.push(() => {
  const now = performance.now(); let d = Math.min(1, (now - hostTickAt) / 1000); hostTickAt = now;
  // a co-op window that isn't painting (rt frozen) still gets its result screen
  if ((isGuest() || isHostOnline()) && gameOver && resultAt !== null && !metaScreen && now - frameAt > 500) { resultAt = null; showMeta('result'); }
  if (isGuest()) { coopFrame(d); return; }
  if (!isHostOnline()) return;
  while (d > 1e-4) { const s = Math.min(0.05, d); simStep(s); coopFrame(s); d -= s; } // catch up on real time in steps
});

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
  } else { openNextPick(); speed = 0; }
} else if (/^#shot=[34]$/.test(location.hash)) { // v0.19 screenshots on a throwaway save: 3 = first land (goal line, arrow, buy hint), 4 = the 3-merge hint
  storageOk = false; save = freshSave(); save.map.intro = true;
  startRun(0, 1);
  for (let t = 0; t < 30 * 3; t++) update(1 / 30);
  if (location.hash === '#shot=4') { save.hints = ['buy']; gold = 20; shop[0] = shop[1] = save.deck[0]; buyHero(0); buyHero(1); }
  speed = 0; // frozen; hints still run on real time
} else if (!autotest) showMeta('menu');
if (!autotest) requestAnimationFrame(frame);
