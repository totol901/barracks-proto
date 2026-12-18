'use strict';
// Main loop, self-test seed, save load, reset, and boot.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- main loop ----------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  rt += dt; shakeT = Math.max(0, shakeT - dt); flashT = Math.max(0, flashT - dt); msgT = Math.max(0, msgT - dt);
  for (let i = 0; i < speed; i++) if (!paused && !gameOver && !metaScreen) update(dt); // 2x = two normal steps per frame
  if (gameOver && resultAt !== null && rt >= resultAt && !metaScreen) { resultAt = null; showMeta('result'); }
  draw();
  drawVersion();
  updateHud();
  requestAnimationFrame(frame);
}

// Headless self-test: open index.html#autotest (or #autotest=SEED) to simulate ~3.5 minutes and print a summary in the title.
const autotest = /^#autotest(=(\d+))?$/.exec(location.hash);
if (autotest) { // seeded random so the run is reproducible
  let seed = +(autotest[2] || 1);
  Math.random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
}

if (autotest) { storageOk = false; save = freshSave(); startStance = 'off'; startHeroAuto = false; slimeCost = 0; baseGold = 1; enemyShop = false; startCmdLevel = CMD_MAX_LEVEL; } // the self-test never touches the real save; old checks run without work
else loadSave();
reset();
renderDeckRow();

if (!autotest) {
  showMeta('menu');
  requestAnimationFrame(frame);
}
