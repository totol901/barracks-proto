'use strict';
// Sprites: slimes, heroes, fields, houses, vats.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

// ---------------- slimes ----------------
// radius grows with the square root of power; big ones also get wider (chunky), capped to fit a tile
const slimeRadius = hp => Math.min(TILE * 0.5, SLIME_R_BASE + Math.sqrt(Math.max(0, hp)) * SLIME_R_PER_SQRT_HP);
const MERGE_SLIDE = 0.18, MERGE_JIGGLE = 0.55; // seconds (game time) of the merge animation

// one blob with its bottom centre at (X, base); w/h from radius and squash
function drawBlob(X, base, r, sx, sy, side, dir, blink, outline, lw) {
  const w = r * sx, h = r * 1.6 * sy;
  ctx.beginPath();
  ctx.moveTo(X - w, base);
  ctx.bezierCurveTo(X - w * 1.08, base - h * 0.72, X - w * 0.55, base - h, X, base - h);
  ctx.bezierCurveTo(X + w * 0.55, base - h, X + w * 1.08, base - h * 0.72, X + w, base);
  ctx.quadraticCurveTo(X, base + r * 0.2, X - w, base);
  ctx.closePath();
  ctx.fillStyle = SIDE_COLOR[side]; ctx.fill();
  ctx.strokeStyle = outline; ctx.lineWidth = lw; ctx.stroke(); ctx.lineWidth = 1;
  // darker belly and a glossy highlight
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(X, base - h * 0.12, w * 0.8, h * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.ellipse(X - w * 0.42, base - h * 0.74, w * 0.16, h * 0.1, -0.6, 0, Math.PI * 2); ctx.fill();
  // eyes
  const e = Math.max(1.7, r * 0.15), ey = base - h * 0.74;
  for (const sgn of [-1, 1]) {
    const ex = X + sgn * w * 0.3 + dir * w * 0.1;
    if (blink) { ctx.strokeStyle = '#111'; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(ex - e, ey); ctx.lineTo(ex + e, ey); ctx.stroke(); ctx.lineWidth = 1; continue; }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(ex, ey, e, e * 1.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(ex + dir * e * 0.35, ey + e * 0.15, e * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  return h;
}

function drawSlime(u) {
  const [X, Y] = unitScreen(u), r = Math.min(TILE * 0.62, slimeRadius(u.hp) * mutScale(u));
  const chunk = Math.min(0.22, Math.max(0, Math.log10(Math.max(1, u.hp / 30))) * 0.2); // keeps growing wider after the radius cap
  let sx = 1 + chunk, sy = 1 - chunk * 0.4, lift = 0;
  const wob = Math.sin(time * 3.2 + u.id * 1.7) * 0.05; // idle wobble
  sx += wob; sy -= wob;
  let dir = u.side === PLAYER ? 1 : -1;
  const working = u.work && !u.moving, wph = (time * 2.6 + u.id * 0.31) % 1;
  if (working) { const k = Math.sin(wph * Math.PI * 2); sy -= 0.14 * k; sx += 0.14 * k; lift = Math.max(0, k) * 2.5; } // hoeing bob
  if (u.moving) { // one hop per tile: stretch in the air, squash at take-off and landing
    const k = Math.min(1, u.moving.t / u.moving.total), s = Math.sin(k * Math.PI);
    const up = heights[u.moving.y][u.moving.x] > heights[u.y][u.x];
    const edge = Math.max(0, 1 - Math.min(k, 1 - k) / 0.18);
    lift = s * (up ? 3 : 7);
    sy += 0.18 * s - 0.22 * edge; sx += -0.1 * s + 0.2 * edge;
    if (up) { sy *= 0.8; sx *= 1.12; } // climbing: flatter
    if (u.moving.x !== u.x) dir = Math.sign(u.moving.x - u.x);
  }
  const base = Y + r * 0.75;
  const ma = u.mergeAt !== undefined ? time - u.mergeAt : 99;
  const blink = ((time + u.id * 0.77) % 4.3) < 0.12;
  const sel = u === selected;
  const outline = sel ? '#ffe066' : u.mode === 'hold' ? '#fff' : TEAM_RING[u.side], lw = sel ? 3 : 2;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(X, base + 1, r * sx * (1 - lift / 30), r * 0.25, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = TEAM_RING[u.side]; ctx.lineWidth = 2; ctx.globalAlpha = 0.85; // v0.25 team ring
  ctx.beginPath(); ctx.ellipse(X, base + 1, r * 1.05 + 2, r * 0.36 + 1, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1; ctx.lineWidth = 1;
  drawMutantUnder(u, X, base - lift, r);
  let h;
  if (ma < MERGE_SLIDE) { // two slimes slide together
    const f = 1 - ma / MERGE_SLIDE, [p1, p2] = u.mergeP, r1 = slimeRadius(p1), r2 = slimeRadius(p2);
    const off = f * (r1 + r2) * 0.55;
    drawBlob(X - off * r2 / (r1 + r2), base, r1, 0.92, 1.05, u.side, 1, false, SIDE_DARK[u.side], 1.5);
    h = drawBlob(X + off * r1 / (r1 + r2), base, r2, 0.92, 1.05, u.side, -1, false, SIDE_DARK[u.side], 1.5);
    h = Math.max(h, r1 * 1.5);
  } else {
    if (ma < MERGE_SLIDE + MERGE_JIGGLE) { // ...and jiggle into one
      const a = ma - MERGE_SLIDE, j = Math.exp(-a * 6) * Math.sin(a * 30) * 0.28;
      sx += j; sy -= j;
    }
    h = drawBlob(X, base - lift, r, sx, sy, u.side, dir, blink, outline, lw);
  }
  drawMutantOver(u, X, base - lift, r, h);
  if (working) { // dust from tilling, gold sparks from building
    const col = u.work === 'house' ? '#ffd24a' : '#a07a4a';
    ctx.fillStyle = col; ctx.globalAlpha = 0.8 * (1 - wph);
    for (const sgn of [-1, 1]) { ctx.beginPath(); ctx.arc(X + sgn * (r * 0.9 + wph * 6), base - wph * 6, 1.6 + wph * 1.6, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
  }
  // power number on the body, outlined so it reads on both colours
  const fs = Math.round(7 + r * 0.3);
  ctx.font = 'bold ' + fs + 'px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const ny = base - lift - h * 0.3;
  const hpTxt = Math.ceil(u.hp); // the body shows its HP
  ctx.strokeStyle = 'rgba(0,0,0,0.75)'; ctx.lineWidth = 2.5; ctx.strokeText(hpTxt, X, ny);
  ctx.fillStyle = '#fff'; ctx.fillText(hpTxt, X, ny); ctx.lineWidth = 1;
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  hpBar(X - 10, base - lift - h - 6, 20, u.hp / maxHpOf(u));
  drawTraits(u, X, base - lift, base - lift - h - 6);
  drawStatus(X + 13, base - lift - h - 4, u);
}

// ---------------- fields and houses ----------------
// Field: dark furrows over the height colour (still readable), crops that grow in stages; half-tilled tiles show
// the furrows drawn so far.
const CROP_COLOR = ['#9be06a', '#5fc04a', '#e8c84a'];
const FIELD_SOIL = ['rgba(70,62,90,0.5)', 'rgba(105,52,32,0.5)'], FIELD_FURROW = ['rgba(25,40,110,0.7)', 'rgba(110,25,15,0.7)'];
function drawFieldTile(x, y) {
  // soil and furrows lie on the diamond (drawn in the old square tile space via onTile); crops stand upright on top
  const i = y * COLS + x, X = 0, Y = 0, o = owner[i];
  if (tileKind[i] === FIELD) {
    // whose field: soil and furrows lean to the owner's colour, an inner border in it, and a little pennant on the far corner
    onTile(x, y, () => {
      ctx.fillStyle = FIELD_SOIL[o] || 'rgba(80,52,22,0.42)'; ctx.fillRect(X + 2, Y + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = FIELD_FURROW[o] || 'rgba(50,30,10,0.6)';
      for (let k = 0; k < 4; k++) ctx.fillRect(X + 5, Y + 7 + k * 8, TILE - 10, 3);
      if (o >= 0) { ctx.strokeStyle = SIDE_COLOR[o]; ctx.lineWidth = 2.5; ctx.strokeRect(X + 3, Y + 3, TILE - 6, TILE - 6); ctx.lineWidth = 1; }
    });
    if (o >= 0) {
      const [n] = tileCorners(x, y, heights[y][x]), px = n[0], py = n[1] + 5;
      ctx.strokeStyle = '#5a4630'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, py - 11); ctx.stroke(); ctx.lineWidth = 1;
      ctx.fillStyle = SIDE_COLOR[o]; ctx.beginPath(); ctx.moveTo(px, py - 11); ctx.lineTo(px + 7, py - 8.5); ctx.lineTo(px, py - 6); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = SIDE_DARK[o]; ctx.stroke();
    }
    const age = time - fieldAt[i], stage = Math.min(3, Math.floor(age / CROP_GROW_STEP)), grow = Math.min(1, age / 0.4);
    if (stage === 0) { // seeds
      ctx.fillStyle = 'rgba(230,210,150,0.9)';
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const [sx, sy] = onTileP(x, y, 9 + j * 11, 9 + k * 11); ctx.fillRect(sx - 0.8, sy - 0.8, 1.8, 1.8); }
    } else { // sprouts -> green -> golden, swaying a little
      const hgt = (stage === 1 ? 4 : stage === 2 ? 6 : 7) * grow;
      ctx.strokeStyle = CROP_COLOR[stage - 1]; ctx.lineWidth = stage === 3 ? 2 : 1.5;
      ctx.beginPath();
      const tops = [];
      for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { // v0.15.2: 3x3 crops (was 4x4) so hundreds of fields stay cheap to draw
        const [bx, by] = onTileP(x, y, 9 + j * 11, 9.5 + k * 11), sw = Math.sin(time * 2 + x + y * 0.7 + j) * (stage - 1) * 0.6;
        ctx.moveTo(bx, by); ctx.lineTo(bx + sw, by - hgt); tops.push([bx + sw, by - hgt]);
      }
      ctx.stroke(); ctx.lineWidth = 1;
      if (stage === 3) { ctx.fillStyle = '#ffe27a'; for (const [tx, ty] of tops) ctx.fillRect(tx - 1, ty - 1.5, 2, 2.4); }
    }
  } else if (tillP[i] > 0) {
    const f = tillP[i] / TILL_TIME, rows = 4;
    onTile(x, y, () => {
      ctx.fillStyle = 'rgba(80,52,22,' + (0.1 + 0.25 * f) + ')'; ctx.fillRect(X + 2, Y + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(50,30,10,0.6)';
      for (let k = 0; k < rows; k++) { const w = Math.max(0, Math.min(1, f * rows - k)) * (TILE - 10); if (w > 0) ctx.fillRect(X + 5, Y + 7 + k * 8, w, 3); }
    });
  }
}
function drawHouse(h) {
  const [X, Y0] = P(h.x, h.y), Y = Y0 - 9, vil = inVillage(h), age = time - h.builtAt;
  const pop = age < 0.35 ? 1 + Math.sin(age / 0.35 * Math.PI) * 0.25 : 1; // pops up when finished
  ctx.save(); ctx.filter = 'saturate(0.45) brightness(0.75)'; ctx.translate(X, Y + 12); ctx.scale(pop, pop); ctx.translate(-X, -(Y + 12)); // v0.25: dimmed background
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X, Y + 12, 15, 3.5, 0, 0, Math.PI * 2); ctx.fill();
  if (vil) { // village: a little fence and a second, smaller hut behind
    ctx.fillStyle = '#d8c79c'; ctx.fillRect(X + 3, Y - 9, 11, 8);
    ctx.fillStyle = SIDE_DARK[h.side]; ctx.beginPath(); ctx.moveTo(X + 1, Y - 9); ctx.lineTo(X + 8.5, Y - 16); ctx.lineTo(X + 16, Y - 9); ctx.fill();
    ctx.strokeStyle = '#a58a5a'; ctx.lineWidth = 1.2; ctx.beginPath();
    ctx.moveTo(X - 17, Y + 9); ctx.lineTo(X + 17, Y + 9);
    for (let k = -16; k <= 16; k += 6) { ctx.moveTo(X + k, Y + 11); ctx.lineTo(X + k, Y + 5); }
    ctx.stroke(); ctx.lineWidth = 1;
  }
  ctx.fillStyle = h.side === PLAYER ? (coop ? (pidOf(h) ? '#f5e2c0' : '#cfe8f5') : '#cfdcf5') : '#f5d2c8'; ctx.fillRect(X - 10, Y - 4, 18, 14); // walls, tinted to the owner (v0.32 co-op: which player)
  ctx.strokeStyle = '#6a5636'; ctx.strokeRect(X - 10 + 0.5, Y - 4 + 0.5, 17, 13);
  ctx.fillStyle = '#5a3d22'; ctx.fillRect(X - 3, Y + 2, 5, 8);              // door
  ctx.fillStyle = 'rgba(255,220,120,' + (0.55 + 0.3 * Math.sin(time * 3 + h.id)) + ')'; ctx.fillRect(X + 3, Y, 3.5, 3.5); // lit window
  ctx.fillStyle = SIDE_COLOR[h.side];                                       // roof in the owner's colour
  ctx.beginPath(); ctx.moveTo(X - 13, Y - 3); ctx.lineTo(X - 1, Y - 14); ctx.lineTo(X + 11, Y - 3); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = SIDE_DARK[h.side]; ctx.stroke();
  ctx.fillStyle = '#6a5636'; ctx.fillRect(X + 4, Y - 13, 3, 6);              // chimney with a puff of smoke
  const sp = (time * 0.5 + h.id * 0.37) % 1;
  ctx.globalAlpha = 0.5 * (1 - sp); ctx.fillStyle = '#ddd';
  ctx.beginPath(); ctx.arc(X + 5.5 + sp * 4, Y - 15 - sp * 10, 1.5 + sp * 2.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  ctx.restore();
  if (h.mut) drawMutHouse(h, X, Y); // v0.28: glow, icon, name tag, links (the house body stays dimmed)
  if (h.hp < h.maxHp) hpBar(X - 12, Y + 13, 24, h.hp / h.maxHp);
  // next slime: a thin bar under the house
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(X - 12, Y + 17, 24, 2);
  ctx.fillStyle = SIDE_COLOR[h.side]; ctx.fillRect(X - 12, Y + 17, 24 * (1 - Math.max(0, h.spawnT) / HOUSE_SPAWN_INTERVAL), 2);
  if (h.broke) brokeTag(X, Y - 20);
}
// a house going up: scaffold that fills in from the ground
function drawHouseFrame(x, y, f, side) {
  const [X, Y0] = P(x, y), Y = Y0 - 9, top = Y + 10 - 24 * f;
  ctx.strokeStyle = '#a58a5a'; ctx.lineWidth = 1.5;
  ctx.strokeRect(X - 10 + 0.5, Y - 4 + 0.5, 17, 13);
  ctx.beginPath(); ctx.moveTo(X - 13, Y - 3); ctx.lineTo(X - 1, Y - 14); ctx.lineTo(X + 11, Y - 3); ctx.stroke(); ctx.lineWidth = 1;
  ctx.save(); ctx.beginPath(); ctx.rect(X - 14, top, 28, Y + 10 - top); ctx.clip();
  ctx.fillStyle = '#e8d6a8'; ctx.fillRect(X - 10, Y - 4, 18, 14);
  ctx.fillStyle = side >= 0 ? SIDE_COLOR[side] : '#999';
  ctx.beginPath(); ctx.moveTo(X - 13, Y - 3); ctx.lineTo(X - 1, Y - 14); ctx.lineTo(X + 11, Y - 3); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#000'; ctx.fillRect(X - 12, Y + 13, 24, 3); ctx.fillStyle = '#ffd24a'; ctx.fillRect(X - 12, Y + 13, 24 * f, 3);
}

// ---------------- vats (barracks) ----------------
function roundRectPath(x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function drawVat(b) {
  const [X, Y0] = P(b.x, b.y), Y = Y0 - 10, frac = b.hp / b.maxHp;
  // tub body
  roundRectPath(X - 16, Y - 8, 32, 22, 6);
  ctx.fillStyle = b.alive ? '#30343d' : '#2a2a2a'; ctx.fill();
  ctx.strokeStyle = b.alive ? (coop && b.side === PLAYER ? COOP_TINT[pidOf(b)] : SIDE_DARK[b.side]) : '#555'; ctx.lineWidth = coop && b.side === PLAYER ? 3 : 2; ctx.stroke(); ctx.lineWidth = 1; // v0.32 co-op: owner tint
  if (coop && b.side === PLAYER && b.alive) { ctx.fillStyle = COOP_TINT[pidOf(b)]; ctx.font = 'bold 11px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pidOf(b) === curP ? L('나', 'Me') : PS[pidOf(b)].ai ? L('AI 동료', 'AI ally') : L('친구', 'Friend'), X, Y + 24); }
  if (b.boss && b.alive) { ctx.fillStyle = '#ff9a8a'; ctx.font = 'bold 11px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(L('보스 솥', 'Boss cauldron'), X, Y + 24); }
  // bands
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.beginPath(); ctx.moveTo(X - 15, Y + 3); ctx.lineTo(X + 15, Y + 3); ctx.stroke();
  // rim and slime surface
  ctx.fillStyle = b.alive ? '#1c1f25' : '#222';
  ctx.beginPath(); ctx.ellipse(X, Y - 8, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = b.alive ? SIDE_COLOR[b.side] : '#555'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
  if (b.alive) {
    const wob = Math.sin(time * 2.5 + b.id) * 0.8;
    ctx.fillStyle = SIDE_COLOR[b.side];
    ctx.beginPath(); ctx.ellipse(X, Y - 7.5, 13 + wob, 4 - wob * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(X - 5, Y - 9, 4, 1.2, 0, 0, Math.PI * 2); ctx.fill();
    // drips over the rim and rising bubbles
    ctx.fillStyle = SIDE_COLOR[b.side];
    ctx.beginPath(); ctx.ellipse(X + 9, Y - 3, 2.2, 4 + Math.sin(time * 1.3 + b.id) * 1.5, 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 3; i++) {
      const p = (time * 0.6 + i / 3 + b.id * 0.13) % 1;
      ctx.globalAlpha = 1 - p;
      ctx.beginPath(); ctx.arc(X - 7 + i * 7, Y - 9 - p * 12, 1.5 + (1 - p) * 1.5, 0, Math.PI * 2);
      ctx.strokeStyle = SIDE_COLOR[b.side]; ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // low HP: blink red (real time so it also shows while paused)
    if (frac < 0.3) {
      const a = 0.12 + 0.3 * (0.5 + 0.5 * Math.sin(rt * 10));
      roundRectPath(X - 18, Y - 16, 36, 32, 7);
      ctx.fillStyle = 'rgba(255,40,40,' + a + ')'; ctx.fill();
      ctx.strokeStyle = 'rgba(255,80,80,' + (a + 0.3) + ')'; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
    }
    hpBar(X - 16, Y + 16, 32, frac);
    if (b.blocked) { // ground lost: grey lid with a slash, no spawns
      ctx.fillStyle = 'rgba(40,40,40,0.7)'; ctx.beginPath(); ctx.ellipse(X, Y - 8, 16, 6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffcc44'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X - 7, Y - 12); ctx.lineTo(X + 7, Y - 4); ctx.stroke(); ctx.lineWidth = 1;
    }
    if (b.capT > 0) { // capture bar in the attacker's colour
      ctx.fillStyle = '#000'; ctx.fillRect(X - 16, Y - 21, 32, 4);
      ctx.fillStyle = SIDE_COLOR[b.capBy]; ctx.fillRect(X - 16, Y - 21, 32 * Math.min(1, b.capT / vatCaptureTime(b)), 4);
    }
  } else {
    ctx.strokeStyle = '#777'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(X - 6, Y - 2); ctx.lineTo(X + 6, Y + 10); ctx.moveTo(X + 6, Y - 2); ctx.lineTo(X - 6, Y + 10); ctx.stroke();
    ctx.lineWidth = 1;
  }
  if (b.alive && b.broke && !b.blocked) brokeTag(X, Y - 26);
  if (b === heroSpawnBarracks()) { // new heroes appear here
    ctx.fillStyle = '#ffd24a'; ctx.font = 'bold 10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('H', X + 20, Y - 14); ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
  }
}

// version in the battle map's bottom-right corner
function drawVersion() {
  if (metaScreen) return;
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(200,200,220,0.55)'; ctx.fillText(GAME_VERSION, CW - 6, CH - 4);
}
// "골드 부족": this vat or house is waiting for gold to pay its next slime
function brokeTag(X, Y) {
  ctx.font = 'bold 9px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(L('골드 부족', 'No gold')).width + 6;
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(X - w / 2, Y - 6, w, 12);
  ctx.fillStyle = '#ffcc44'; ctx.fillText(L('골드 부족', 'No gold'), X, Y + 0.5);
  ctx.font = '10px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';
}
