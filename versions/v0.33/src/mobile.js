'use strict';
// v0.22 phones: canvas fit and devicePixelRatio, compact bottom bar and drawer, touch input, rotate overlay, pinch zoom.
// Desktop keeps the old layout (canvas at 1:1 css px, sharp on high-DPI screens); mouse and keyboard are untouched.
// Touch goes through the same functions as the mouse (onCanvasDown / onWinMove / onWinUp in input.js) with fake events.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

const touchUI = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(hover: hover)').matches);
let touchTip = false;  // a long press is showing a tooltip (cleared by the next touch)
let mobile = false;    // the phone layout is on (body.mobile)
let view = { z: 1, x: 0, y: 0 }; // pinch zoom: css transform on the canvas (getBoundingClientRect follows it, so clicks stay right)
let fitS = 1, fitL = 0, fitT = 0; // canvas css scale and offset

// ---------------- bottom bar, drawer, rotate overlay ----------------
document.body.appendChild(tipEl); document.body.appendChild(ghost); // out of #hud, which the phone layout hides
const mbar = document.createElement('div');
mbar.id = 'mbar';
mbar.innerHTML = '<div id="mstat"><b id="mgold">0</b><span id="mupk"></span><span id="mgoal"></span></div><div id="mshop"></div>' +
  '<button id="mauto" class="mbtn">' + L('자동', 'Auto') + '</button><button id="mskill" class="mbtn">Q</button>' +
  '<button id="mpause" class="mbtn">\u23F8</button><button id="mdrawer" class="mbtn">\u2630</button>';
document.body.appendChild(mbar);
const rotEl = document.createElement('div');
rotEl.id = 'rotate';
rotEl.innerHTML = '<div><div style="font-size:54px">\uD83D\uDCF1\u21BB</div><div>' + L('가로로 돌려 주세요', 'Rotate your phone') + '</div></div>';
document.body.appendChild(rotEl);
const shopBox = document.getElementById('shop'), shopHome = shopBox.nextElementSibling;
const drawerOpen = () => document.body.classList.contains('drawer');
function setDrawer(on) { document.body.classList.toggle('drawer', !!on); }

function fitCanvas() {
  mobile = touchUI || innerWidth < 900 || innerHeight < 520;
  const portrait = innerHeight > innerWidth;
  document.body.classList.toggle('mobile', mobile);
  document.body.classList.toggle('portrait', mobile && touchUI && portrait);
  if (mobile && shopBox.parentNode !== document.getElementById('mshop')) document.getElementById('mshop').appendChild(shopBox);
  if (!mobile && shopBox.parentNode !== shopHome.parentNode) shopHome.parentNode.insertBefore(shopBox, shopHome);
  if (!mobile) { setDrawer(false); view = { z: 1, x: 0, y: 0 }; }
  const barH = mobile ? mbar.offsetHeight : 0;
  fitS = mobile ? Math.min(innerWidth / CW, (innerHeight - barH) / CH) : 1;
  fitL = mobile ? Math.max(0, (innerWidth - CW * fitS) / 2) : 0; fitT = 0;
  Object.assign(canvas.style, { width: CW * fitS + 'px', height: CH * fitS + 'px', left: mobile ? fitL + 'px' : '', top: mobile ? fitT + 'px' : '' });
  applyView();
  const k = Math.min(3, Math.max(1, fitS * view.z * (window.devicePixelRatio || 1)));
  if (Math.abs(k - VIEW_K) > 0.01) { VIEW_K = k; canvas.width = Math.round(CW * k); canvas.height = Math.round(CH * k); }
}
function applyView() {
  if (view.z <= 1.01) view = { z: 1, x: 0, y: 0 };
  const w = CW * fitS, h = CH * fitS;
  view.x = Math.min(0, Math.max(w * (1 - view.z), view.x)); view.y = Math.min(0, Math.max(h * (1 - view.z), view.y));
  canvas.style.transform = view.z === 1 ? '' : 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')';
}
addEventListener('resize', fitCanvas);
addEventListener('orientationchange', () => setTimeout(fitCanvas, 200));
fitCanvas();

// bar buttons: the same keys as the keyboard
const key = code => dispatchEvent(new KeyboardEvent('keydown', { code }));
const tapBtn = (id, fn) => document.getElementById(id).addEventListener('click', e => { e.preventDefault(); fn(); e.currentTarget.blur(); });
tapBtn('mskill', () => key('KeyQ'));
tapBtn('mpause', () => key('Space'));
tapBtn('mdrawer', () => setDrawer(!drawerOpen()));
tapBtn('mauto', () => { // the selection back to auto; with nothing selected, every manual hero
  if (selected || group) heroesToAuto();
  else { group = playerHeroes().filter(h => h.mode !== 'auto'); heroesToAuto(); group = null; }
});
// a row in the drawer's hero list selects the hero and closes the drawer (the Auto/Man tag only flips the mode)
document.getElementById('roster').addEventListener('click', e => { if (mobile && e.target.closest('.row') && !e.target.closest('[data-auto]')) setDrawer(false); });

// per frame: bar numbers and which buttons show
function tickMobile() {
  if (mobile && !metaScreen) {
    const g = document.getElementById('mgold'), gt = String(Math.floor(gold));
    if (g.textContent !== gt) g.textContent = gt;
    const uk = upkeepStep(PLAYER), ue = document.getElementById('mupk'), ut = '\u2696 ' + upkeepText(uk, true); // v0.24 upkeep
    if (ue.textContent !== ut) { ue.textContent = ut; ue.style.color = UPKEEP_COLOR[uk]; }
    const left = barracks ? barracks.filter(b => b.alive && b.side === ENEMY).length : 0, gl = L('\uD83C\uDFAF 적 솥 ', '\uD83C\uDFAF foes ') + left;
    const ge = document.getElementById('mgoal'); if (ge.textContent !== gl) ge.textContent = gl;
    const sh = selected && selected.isHero && selected.side === PLAYER && selected.hp > 0 ? selected : null, sk = document.getElementById('mskill');
    sk.style.display = sh ? '' : 'none';
    if (sh) {
      const t = aiming === sh ? L('Q 조준', 'Q aim') : sh.skillCd > 0 ? 'Q ' + Math.ceil(sh.skillCd) : 'Q';
      if (sk.textContent !== t) sk.textContent = t;
      sk.classList.toggle('ready', !(sh.skillCd > 0));
    }
    document.getElementById('mpause').textContent = paused ? '\u25B6' : '\u23F8';
  }
  requestAnimationFrame(tickMobile);
}
requestAnimationFrame(tickMobile);

// fit the conquest map (820 px wide) and keep the house menu on screen
const renderMetaDesk = renderMeta;
renderMeta = function () {
  renderMetaDesk();
  if (!mobile || !metaScreen) return;
  const m = metaBox.querySelector('div[style*="width:820px"]');
  if (m) m.style.zoom = Math.min(1, (metaBox.clientWidth - 8) / 820);
};
const openHouseMenuDesk = openHouseMenu;
openHouseMenu = function (h) {
  openHouseMenuDesk(h);
  if (!mobile) return;
  hmEl.style.left = Math.max(4, Math.min(innerWidth - hmEl.offsetWidth - 4, parseFloat(hmEl.style.left))) + 'px';
  hmEl.style.top = Math.max(4, Math.min(innerHeight - hmEl.offsetHeight - 4, parseFloat(hmEl.style.top))) + 'px';
};

// ---------------- touch on the battlefield ----------------
const LONG_PRESS = 450, TAP_SLOP = 12, DOUBLE_TAP = 350;
const fake = (t, target) => ({ clientX: t.clientX, clientY: t.clientY, button: 0, target: target || canvas });
let tp = null, pinch = null, lastTap = { t: 0, x: 0, y: 0 };
function touchDown(t) { touchTip = false; hoverCard = null; mouseClient = { x: t.clientX, y: t.clientY }; }

canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  if (tp) clearTimeout(tp.timer);
  touchDown(e.touches[0]); mouseTile = null;
  if (hmHouse) closeHouseMenu();
  if (e.touches.length >= 2) { // two fingers: pinch zoom and pan; drop whatever one finger started
    tp = null; press = null; boxing = false; dragFlag = null;
    const [a, b] = e.touches, cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2;
    pinch = { d0: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, z0: view.z, lx: (cx - fitL - view.x) / view.z, ly: (cy - fitT - view.y) / view.z };
    return;
  }
  const t = e.touches[0];
  tp = { x: t.clientX, y: t.clientY, moved: false, long: false };
  tp.timer = setTimeout(() => { // long press: the tooltip of whatever is under the finger
    if (!tp || tp.moved) return;
    tp.long = true; press = null; boxing = false; touchTip = true; mouseTile = eventTile(fake(tp));
  }, LONG_PRESS);
  onCanvasDown(fake(t));
}, { passive: false });
canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  if (pinch && e.touches.length >= 2) {
    const [a, b] = e.touches, cx = (a.clientX + b.clientX) / 2, cy = (a.clientY + b.clientY) / 2;
    view.z = Math.max(1, Math.min(3, pinch.z0 * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d0));
    view.x = cx - fitL - pinch.lx * view.z; view.y = cy - fitT - pinch.ly * view.z;
    applyView();
    return;
  }
  if (!tp) return;
  const t = e.touches[0];
  if (!tp.moved && Math.hypot(t.clientX - tp.x, t.clientY - tp.y) > TAP_SLOP) { tp.moved = true; clearTimeout(tp.timer); }
  if (tp.long) return;
  onCanvasMove(fake(t)); onWinMove(fake(t));
  if (!dragFlag && !boxing) mouseTile = null;
}, { passive: false });
canvas.addEventListener('touchend', e => {
  e.preventDefault();
  if (pinch) { if (!e.touches.length) { pinch = null; fitCanvas(); } return; } // sharpen the backing store for the new zoom
  if (!tp) return;
  clearTimeout(tp.timer);
  const t = e.changedTouches[0], cur = tp; tp = null;
  if (cur.long) { press = null; return; } // the tooltip stays up until the next touch
  mouseTile = null;
  if (press && !boxing) { // a tap: double tap a hero = auto; tap another of your heroes = select it; else a normal click
    const p = press; press = null;
    const now = performance.now(), h = heroAtPoint(p.px, p.py);
    const dbl = now - lastTap.t < DOUBLE_TAP && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30;
    lastTap = { t: now, x: t.clientX, y: t.clientY };
    if (!gameOver) {
      if (dbl && h) { selectHero(h); heroesToAuto(); lastTap.t = 0; }
      else if (h && h !== selected && !group && !tutClick(p.x, p.y)) selectHero(h);
      else if (!(h && h !== selected && !group)) clickTile(p.x, p.y);
    }
  }
  onWinUp(fake(t));
}, { passive: false });
canvas.addEventListener('touchcancel', () => { if (tp) clearTimeout(tp.timer); tp = null; pinch = null; press = null; boxing = false; dragFlag = null; });

// ---------------- touch on the bar and drawer: shop card long press, bench drag ----------------
let dtp = null; // a touch that started on a shop card or a bench slot
document.addEventListener('touchstart', e => {
  if (e.target === canvas || e.touches.length > 1) return;
  const t = e.touches[0];
  touchDown(t);
  const card = e.target.closest('.card'), slot = e.target.closest('.hslot');
  if (!card && !slot) { dtp = null; return; }
  dtp = { x: t.clientX, y: t.clientY, moved: false, long: false, slot: null };
  if (card) {
    const i = cardEls.indexOf(card);
    dtp.timer = setTimeout(() => { if (dtp && !dtp.moved) { dtp.long = true; hoverCard = i; touchTip = true; } }, LONG_PRESS);
  } else {
    const i = hbenchEls.indexOf(slot), h = heroBench[PLAYER][i];
    if (!h) { dtp = null; return; }
    e.preventDefault(); // no page scroll and no synthetic mouse events: the drag is ours
    dtp.slot = i; dragHero = h; dragStart = { x: t.clientX, y: t.clientY };
    ghost.textContent = HERO_TYPES[h.type].letter; ghost.style.background = CHARS[h.char].color;
  }
}, { passive: false, capture: true });
document.addEventListener('touchmove', e => {
  if (!dtp) return;
  const t = e.touches[0];
  if (!dtp.moved && Math.hypot(t.clientX - dtp.x, t.clientY - dtp.y) > TAP_SLOP) { dtp.moved = true; clearTimeout(dtp.timer); }
  if (dtp.slot !== null) {
    e.preventDefault();
    if (dtp.moved && drawerOpen()) setDrawer(false); // the field has to be visible to drop on a cauldron
    onWinMove(fake(t));
  }
}, { passive: false });
document.addEventListener('touchend', e => {
  if (!dtp) return;
  const d = dtp; dtp = null; clearTimeout(d.timer);
  if (d.long) { e.preventDefault(); return; } // the long press showed the card tooltip; no buy
  if (d.slot !== null) { const t = e.changedTouches[0]; e.preventDefault(); onWinUp(fake(t, document.elementFromPoint(t.clientX, t.clientY))); }
}, { passive: false });
// no pinch zoom of the page itself (iOS Safari ignores user-scalable=no)
document.addEventListener('gesturestart', e => e.preventDefault());
