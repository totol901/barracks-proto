'use strict';
// v0.33.1 music and sound effects. Everything is synthesized here (no audio files): the instruments and effects are computed
// once into short buffers, then Web Audio plays them back at different pitches.
//  - sndTick() is the only call from the game (frame() in main.js). It looks at new entries of the effects list and at the state
//    (cauldron HP, combo, shop, event, battle end), so the simulation is untouched and a co-op guest hears the host's battle too.
//  - Music is written in scale steps below (SND_TUNES), so a battle event can change key, scale, speed and instruments.
//    Battle layers come in with sndHeat(): army size and balance, how low the cauldrons are.
//  - Mix: music -> duck -> master; effects -> master; master -> compressor -> soft clip (never above 0.97). Effects have a voice
//    cap, a shortest gap per sound and a slightly random pitch.
//  - Audio starts on the first click, tap or key; a hidden tab is silent (the context is suspended; a co-op host simulates on).
// Never call Math.random here: the test tools seed it. Test: node tools/soundcheck.mjs.
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.

const SND_KEY = 'barracksProto.sound.v1', SND_SR = 32000, SND_VOICES = 24;
const sndOff = /^#(autotest|langscan|shot)/.test(location.hash);
let sndSet = { music: 0.6, fx: 0.8, mute: false };
try { const s = JSON.parse(localStorage.getItem(SND_KEY) || 'null'), v = (x, d) => typeof x === 'number' && x >= 0 && x <= 1 ? x : d; if (s) sndSet = { music: v(s.music, 0.6), fx: v(s.fx, 0.8), mute: s.mute === true }; } catch (e) { /* blocked storage: defaults */ }
function sndSave() { try { localStorage.setItem(SND_KEY, JSON.stringify(sndSet)); } catch (e) { /* only for this page */ } }
let sndSeed = 12345;
const sndRnd = () => ((sndSeed = (sndSeed * 1103515245 + 12345) % 2147483648) / 2147483648);

// ---------------- instruments and effects (sample generators) ----------------
const TAU = Math.PI * 2;
// f(t, i) -> sample; a 3 ms fade in and a 12 ms fade out keep every buffer click-free, then it is scaled to a peak of `peak`
// (a job that can stop and go on, so making a long one never holds up a frame: see sndBuildSome)
function sndMake(dur, peak, f) { const n = Math.round(dur * SND_SR); return { n, peak, f, a: new Float32Array(n), i: 0, m: 1e-6 }; }
function sndWork(j, until) { // true when the buffer is finished; until: performance.now() to stop at
  const { n, a, f } = j;
  while (j.i < n) {
    for (const z = Math.min(n, j.i + 256); j.i < z; j.i++) { const i = j.i, v = f(i / SND_SR, i) * Math.min(1, i / 96, (n - i) / 384); a[i] = v; if (v > j.m) j.m = v; else if (-v > j.m) j.m = -v; }
    if (j.i < n && performance.now() > until) return false;
  }
  const k = j.peak / j.m; for (let i = 0; i < n; i++) a[i] *= k;
  return true;
}
const sndOsc = () => { let p = 0; return f => { p += f / SND_SR; p -= Math.floor(p); return Math.sin(TAU * p); }; };
const sndSaw = () => { let p = 0; return f => { p += f / SND_SR; p -= Math.floor(p); return 2 * p - 1; }; };
const sndNoise = () => sndRnd() * 2 - 1;
const sndBand = () => { let l = 0, b = 0; return (x, f, q) => { const g = 2 * Math.sin(Math.PI * Math.min(0.24, f / SND_SR)); l += g * b; const h = x - l - q * b; b += g * h; return b; }; }; // resonant band-pass, small q = narrow
const sndLow = () => { let y = 0; return (x, f) => (y += (1 - Math.exp(-TAU * f / SND_SR)) * (x - y)); };
const sndEnv = (t, d) => t < 0 ? 0 : Math.exp(-t / d);
const harm = (f, t, hs) => { let v = 0; for (let i = 0; i < hs.length; i++) if (hs[i]) v += hs[i] * Math.sin(TAU * f * (i + 1) * t); return v; };
const ND = 293.66; // D4: every tonal buffer is made on a D, so rate = 2^(semitones / 12)
// a wet slimy blob: a sine that bends up to pitch f plus a band of noise that follows it
const blob = (dur, f, bend, wet, d) => { const o = sndOsc(), b = sndBand(); return sndMake(dur, 0.9, t => { const k = f * (1 - bend * Math.exp(-t * 34)); return o(k) * sndEnv(t, d) + wet * b(sndNoise(), 400 + k * 3 * (1 - Math.exp(-t * 60)), 0.35) * sndEnv(t, d * 0.45); }); };
const SND_GEN = {
  // -- music
  tuba: () => sndMake(0.75, 0.9, t => harm(ND / 4 * (1 + 0.05 * Math.exp(-t * 40)), t, [1, 0.75, 0.45, 0.24, 0.12, 0.06]) * sndEnv(t, 0.34) * (1 + 0.25 * Math.exp(-t * 50))),
  pizz: () => sndMake(0.4, 0.8, t => { let v = 0; for (let h = 1; h < 9; h++) v += Math.sin(TAU * ND * h * t) / h * Math.exp(-t * (7 + h * 5)); return v; }),
  clar: () => { const o = sndOsc(), o3 = sndOsc(), o5 = sndOsc(), o7 = sndOsc(), o2 = sndOsc(); return sndMake(1.5, 0.75, t => { const f = ND * (1 - 0.09 * Math.exp(-t * 45)) * (1 + 0.007 * Math.sin(TAU * 5.4 * t) * Math.min(1, t * 4)); return (o(f) + 0.42 * o3(3 * f) + 0.2 * o5(5 * f) + 0.07 * o7(7 * f) + 0.08 * o2(2 * f)) * (0.72 + 0.28 * Math.exp(-t * 7)); }); },
  kazoo: () => { const s = sndSaw(), b = sndBand(), b2 = sndBand(); return sndMake(1.5, 0.75, t => { const x = s(ND * (1 - 0.06 * Math.exp(-t * 30)) * (1 + 0.011 * Math.sin(TAU * 6.1 * t) * Math.min(1, t * 5))); return 0.3 * x + b(x, 900, 0.5) + 0.7 * b2(x, 2100, 0.4); }); },
  ghost: () => { const o = sndOsc(), o2 = sndOsc(); return sndMake(2.4, 0.7, t => { const f = ND * (1 + 0.016 * Math.sin(TAU * 5 * t)) * (1 - 0.12 * Math.exp(-t * 14)); return (o(f) + 0.18 * o2(2 * f)) * Math.min(1, t * 14); }); },
  bell: () => sndMake(1.5, 0.8, t => Math.sin(TAU * 2 * ND * t) * sndEnv(t, 0.42) + 0.5 * Math.sin(TAU * 2 * ND * 2.756 * t) * sndEnv(t, 0.14) + 0.22 * Math.sin(TAU * 2 * ND * 5.4 * t) * sndEnv(t, 0.05) + 0.25 * Math.sin(TAU * ND * t) * sndEnv(t, 0.5)),
  mar: () => sndMake(0.45, 0.85, t => Math.sin(TAU * ND * t) * sndEnv(t, 0.12) + 0.35 * Math.sin(TAU * ND * 3.93 * t) * sndEnv(t, 0.035) + 0.12 * Math.sin(TAU * ND * 9.2 * t) * sndEnv(t, 0.012)),
  brass: () => { const s = sndSaw(), s2 = sndSaw(), l = sndLow(), l2 = sndLow(); return sndMake(1.2, 0.8, t => { const c = 500 + 2600 * Math.min(1, t * 22) * Math.exp(-t * 3.2); return l2(l(s(ND) + 0.8 * s2(ND * 1.006), c), c) * (0.6 + 0.4 * Math.exp(-t * 6)); }); },
  choir: () => { const s = [sndSaw(), sndSaw(), sndSaw()], b = sndBand(), b2 = sndBand(); return sndMake(2.6, 0.6, t => { const x = s[0](ND * 0.996) + s[1](ND * (1 + 0.004 * Math.sin(TAU * 4.6 * t))) + s[2](ND * 1.005); return (b(x, 620, 0.3) + 0.6 * b2(x, 1080, 0.25)) * Math.min(1, t * 5) * Math.min(1, (2.6 - t) * 3); }); },
  kick: () => { const o = sndOsc(); return sndMake(0.3, 0.95, t => o(48 + 130 * Math.exp(-t * 30)) * sndEnv(t, 0.09)); },
  snare: () => { const b = sndBand(), o = sndOsc(); return sndMake(0.2, 0.8, t => b(sndNoise(), 2300, 0.9) * sndEnv(t, 0.05) + 0.5 * o(190 + 60 * Math.exp(-t * 60)) * sndEnv(t, 0.035)); },
  hat: () => { let p = 0; return sndMake(0.07, 0.6, t => { const x = sndNoise(), y = x - p; p = x; return y * sndEnv(t, 0.014); }); },
  wood: () => sndMake(0.12, 0.8, t => (Math.sin(TAU * 1180 * t) + 0.5 * Math.sin(TAU * 1890 * t)) * sndEnv(t, 0.018)),
  timp: () => { const o = sndOsc(), l = sndLow(); return sndMake(0.9, 0.95, t => o(ND / 4 * (1 + 0.12 * Math.exp(-t * 26))) * sndEnv(t, 0.26) + 0.5 * l(sndNoise(), 420) * sndEnv(t, 0.05)); },
  boing: () => { const o = sndOsc(), o2 = sndOsc(); return sndMake(0.7, 0.8, t => { const f = ND / 2 * (1 + 0.5 * Math.exp(-t * 4) * Math.sin(TAU * (9 + 9 * t) * t)); return (o(f) + 0.5 * o2(f * 3)) * sndEnv(t, 0.2); }); },
  // -- effects
  click: () => { const o = sndOsc(); return sndMake(0.07, 0.7, t => o(520 + 700 * Math.min(1, t * 40)) * sndEnv(t, 0.014)); },
  nope: () => { const s = sndSaw(), l = sndLow(); return sndMake(0.24, 0.6, t => l(s(t < 0.1 ? 170 : 128), 900) * (t < 0.1 ? 1 : sndEnv(t - 0.1, 0.07))); },
  pop: () => blob(0.17, ND * 1.0, 0.55, 0.9, 0.05),
  splat: () => { const b = sndBand(), b2 = sndBand(), o = sndOsc(); return sndMake(0.42, 0.95, t => b(sndNoise(), 300 + 1500 * Math.exp(-t * 16), 0.4) * sndEnv(t, 0.08) + 0.55 * b2(sndNoise(), 850 + 420 * Math.sin(t * 95), 0.2) * sndEnv(Math.max(0, t - 0.05), 0.07) + 0.8 * o(62 + 110 * Math.exp(-t * 22)) * sndEnv(t, 0.07)); },
  swing: () => { const b = sndBand(); return sndMake(0.2, 0.7, t => b(sndNoise(), 500 + 2600 * Math.sin(Math.PI * Math.min(1, t / 0.17)), 0.55) * Math.sin(Math.PI * Math.min(1, t / 0.2))); },
  spin: () => { const o = sndOsc(), b = sndBand(); return sndMake(0.5, 0.7, t => { const k = (t * 22) % 1; return o(300 + 520 * t + 160 * (Math.floor(t * 22) % 3)) * Math.exp(-k * 5) * 0.7 + 0.5 * b(sndNoise(), 1800, 0.4) * Math.exp(-k * 14); }); },
  reel: () => { const o = sndOsc(); return sndMake(0.1, 0.8, t => o(ND * 1.5) * sndEnv(t, 0.022) + 0.5 * sndNoise() * sndEnv(t, 0.005)); },
  plop: () => blob(0.2, 210, 0.5, 0.7, 0.05),
  birth: () => { const o = sndOsc(), o2 = sndOsc(), b = sndBand(); return sndMake(0.55, 0.9, t => { const w = 1 + 0.22 * Math.sin(TAU * 13 * t) * Math.exp(-t * 5), f = ND * 0.75 * w * (0.5 + 0.5 * Math.min(1, t * 9)); return (o(f) + 0.35 * o2(f * 2.01)) * sndEnv(t, 0.17) + 0.7 * b(sndNoise(), 500 + 900 * w * Math.exp(-t * 6), 0.25) * sndEnv(t, 0.1); }); },
  gulp: () => { const o = sndOsc(), b = sndBand(); return sndMake(0.28, 0.9, t => { const f = t < 0.09 ? 230 - 1100 * t : 131 + 1500 * (t - 0.09); return o(f) * Math.min(1, 1.2 * Math.exp(-t * 9)) + 0.35 * b(sndNoise(), f * 3, 0.3) * sndEnv(t, 0.07); }); },
  melt: () => { const o = sndOsc(), b = sndBand(), b2 = sndBand(), v = sndOsc(); let bub = 0; return sndMake(1.2, 0.9, (t, i) => { if (i % 1500 === 0) bub = 260 + 700 * sndRnd(); const k = (i % 1500) / SND_SR; return 0.75 * v((980 - 640 * t) * (1 + 0.05 * Math.sin(TAU * 8 * t))) * Math.min(1, t * 20) * sndEnv(t, 0.22) + 0.9 * o(bub * (1 + 9 * k)) * Math.exp(-k * 45) * sndEnv(t, 0.6) + 0.5 * b(sndNoise(), 4200, 0.7) * sndEnv(t, 0.4) + 0.6 * b2(sndNoise(), 380, 0.3) * sndEnv(t, 0.35); }); },
  cork: () => { const o = sndOsc(); return sndMake(0.16, 0.85, t => o(320 + 900 * Math.min(1, t * 26)) * sndEnv(t, 0.03) + 0.4 * sndNoise() * sndEnv(t, 0.006)); },
  card: () => { const b = sndBand(); return sndMake(0.2, 0.7, t => b(sndNoise(), 1400 + 9000 * t, 0.5) * (sndEnv(t, 0.03) + 0.9 * sndEnv(t - 0.07, 0.025))); },
  coin: () => sndMake(0.32, 0.6, t => Math.sin(TAU * ND * 6 * t) * sndEnv(t, 0.03) + 0.4 * Math.sin(TAU * ND * 14.1 * t) * sndEnv(t, 0.02) + (t > 0.055 ? Math.sin(TAU * ND * 8 * t) * sndEnv(t - 0.055, 0.075) : 0)),
  gong: () => sndMake(0.7, 0.9, t => { let v = 0; const r = [1, 1.51, 2.27, 3.11, 4.36], a = [1, 0.7, 0.55, 0.4, 0.25]; for (let i = 0; i < 5; i++) v += a[i] * Math.sin(TAU * 172 * r[i] * t) * Math.exp(-t * (5 + i * 5)); return v + 0.5 * sndNoise() * sndEnv(t, 0.008); }),
  crash: () => { const b = sndBand(), b2 = sndBand(), o = sndOsc(), o2 = sndOsc(); let bub = 200; return sndMake(2.1, 0.95, (t, i) => { if (i % 2300 === 0) bub = 130 + 420 * sndRnd(); const k = (i % 2300) / SND_SR; let m = 0; for (const r of [1, 1.51, 2.27, 3.11]) m += Math.sin(TAU * 118 * r * t); return 1.2 * o(38 + 120 * Math.exp(-t * 9)) * sndEnv(t, 0.3) + 0.3 * m * sndEnv(t, 0.4) + 0.9 * b(sndNoise(), 500 + 3000 * Math.exp(-t * 6), 0.8) * sndEnv(t, 0.22) + 0.6 * o2(bub * (1 + 8 * k)) * Math.exp(-k * 30) * sndEnv(t - 0.2, 0.7) * (t > 0.2 ? 1 : 0) + 0.4 * b2(sndNoise(), 260, 0.3) * sndEnv(t, 0.7); }); },
  crumble: () => { const b = sndBand(), l = sndLow(); let g = 1; return sndMake(0.6, 0.85, (t, i) => { if (i % 900 === 0) g = 0.25 + sndRnd(); return (b(sndNoise(), 420 + 300 * g, 0.6) * g + 1.2 * l(sndNoise(), 160)) * sndEnv(t, 0.17); }); },
  knock: () => sndMake(0.2, 0.75, t => { const k = t < 0.09 ? t : t - 0.09; return (Math.sin(TAU * 410 * k) + 0.6 * Math.sin(TAU * 870 * k)) * sndEnv(k, 0.018); }),
  growl: () => { const s = sndSaw(), l = sndLow(), l2 = sndLow(); return sndMake(1.1, 0.85, t => { const c = 260 + 700 * Math.sin(Math.PI * Math.min(1, t / 1.05)); return l2(l(s(ND / 4 * (1 + 0.12 * Math.min(1, t * 3) - 0.18 * t) * (1 + 0.03 * Math.sin(TAU * 23 * t))), c), c) * Math.min(1, t * 9) * Math.min(1, (1.1 - t) * 4); }); },
  sting: () => { const s = [sndSaw(), sndSaw(), sndSaw(), sndSaw()], l = sndLow(), l2 = sndLow(), o = sndOsc(), b = sndBand(); return sndMake(1.9, 0.95, t => { const c = 400 + 4200 * Math.exp(-t * 2.6), w = 1 + 0.012 * Math.sin(TAU * 7 * t); return l2(l(s[0](ND / 2 * w) + s[1](ND * 0.7071 * w) + s[2](ND * 1.0595 * w) + 0.7 * s[3](ND * 1.4142 * w), c), c) * sndEnv(t, 0.6) + 1.4 * o(36 + 120 * Math.exp(-t * 14)) * sndEnv(t, 0.3) + 0.8 * b(sndNoise(), 3000, 0.9) * sndEnv(t, 0.12); }); },
};
const sndRaw = {}, sndBuf = {}; // name -> samples, name -> AudioBuffer
const sndNames = Object.keys(SND_GEN);
function sndBuild(name) { if (!sndRaw[name]) { const j = SND_GEN[name](); sndWork(j, Infinity); sndRaw[name] = j.a; } return sndRaw[name]; }
let sndJob = null, sndJobName = '';
function sndBuildSome() { // 2 ms at a time after the page opens; a note whose buffer isn't ready yet is skipped
  if (!sndJob) { sndJobName = sndNames.find(n => !sndRaw[n]); if (!sndJobName) return; sndJob = SND_GEN[sndJobName](); }
  if (sndWork(sndJob, performance.now() + 2)) { sndRaw[sndJobName] = sndJob.a; sndJob = null; }
  setTimeout(sndBuildSome, 8);
}
function sndBuffer(ctx, name) {
  if (sndBuf[name]) return sndBuf[name];
  const a = sndBuild(name), b = ctx.createBuffer(1, a.length, SND_SR);
  b.getChannelData(0).set(a);
  return (sndBuf[name] = b);
}

// ---------------- the mixer ----------------
// Works on a live AudioContext and on an OfflineAudioContext (tools/soundcheck.mjs renders WAV files with it).
function sndMixer(ctx) {
  const g = v => { const n = ctx.createGain(); n.gain.value = v; return n; };
  const music = g(1), duck = g(1), fx = g(1), sum = g(1), comp = ctx.createDynamicsCompressor(), pre = g(0.5), clip = ctx.createWaveShaper();
  comp.threshold.value = -9; comp.knee.value = 6; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.16;
  const curve = new Float32Array(4097); // input -1..1 stands for -2..2: straight up to 0.7, then bends to 0.97
  for (let i = 0; i < curve.length; i++) { const x = (i / 2048 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a <= 0.7 ? a : 0.7 + 0.27 * Math.tanh((a - 0.7) / 0.27)); }
  clip.curve = curve;
  music.connect(duck); duck.connect(sum); fx.connect(sum); sum.connect(comp); comp.connect(pre); pre.connect(clip); clip.connect(ctx.destination);
  const m = { ctx, music, duck, fx, sum, voices: [], count: {}, last: {} };
  // one note or effect: buffer name, start time, semitones above its D, gain, pan, length (0 = the whole buffer), bus
  m.note = (name, t, semi, gain, pan, len, bus) => {
    if (m.live && !sndRaw[name]) return t; // still being made
    const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = sndBuffer(ctx, name); s.playbackRate.value = Math.pow(2, semi / 12);
    let dur = s.buffer.duration / s.playbackRate.value;
    v.gain.value = gain;
    if (len && len < dur) { v.gain.setValueAtTime(gain, t + len * 0.75); v.gain.linearRampToValueAtTime(0, t + len); dur = len; }
    s.connect(v);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); v.connect(p); p.connect(bus); } else v.connect(bus);
    s.start(t); s.stop(t + dur + 0.02);
    return t + dur;
  };
  m.duckTo = (k, hold) => { const t = ctx.currentTime, p = duck.gain; if (m.duckEnd > t + hold && m.duckK <= k) return; m.duckEnd = t + hold; m.duckK = k; p.cancelScheduledValues(t); p.setTargetAtTime(k, t, 0.03); p.setTargetAtTime(1, t + hold, 0.35); };
  return m;
}

// ---------------- effects ----------------
// v: gain, gap: shortest seconds between two starts, pri: 0 dropped first when the voices run out, 2 = always heard, r: random pitch (semitones)
const SND_FX = {
  click: { v: 0.7, gap: 0.04, pri: 1, r: 0.4 }, nope: { v: 0.4, gap: 0.2, pri: 1, r: 0 },
  pop: { v: 0.5, gap: 0.022, pri: 1, r: 0.25 }, splat: { v: 0.62, gap: 0.07, pri: 1, r: 1.2 }, swing: { v: 0.16, gap: 0.09, pri: 0, r: 2.5 },
  spin: { v: 0.17, gap: 0.3, pri: 0, r: 0.6 }, reel: { v: 0.3, gap: 0.05, pri: 0, r: 0 }, plop: { v: 0.32, gap: 0.12, pri: 0, r: 2 },
  birth: { v: 0.66, gap: 0.12, pri: 2, r: 1 }, gulp: { v: 0.42, gap: 0.16, pri: 0, r: 1.5 }, melt: { v: 0.8, gap: 0.15, pri: 2, r: 0.8 },
  cork: { v: 0.6, gap: 0.06, pri: 2, r: 0.5 }, card: { v: 0.45, gap: 0.12, pri: 1, r: 0.8 }, coin: { v: 0.3, gap: 0.09, pri: 0, r: 0.5 },
  gong: { v: 0.4, gap: 0.16, pri: 1, r: 0.7 }, alarm: { v: 0.6, gap: 1.1, pri: 2, r: 0.3, buf: 'gong' }, crash: { v: 1, gap: 0.3, pri: 2, r: 0 },
  crumble: { v: 0.5, gap: 0.15, pri: 1, r: 1.5 }, knock: { v: 0.32, gap: 0.2, pri: 0, r: 1.5 }, growl: { v: 0.42, gap: 2, pri: 1, r: 1 }, sting: { v: 1, gap: 1, pri: 2, r: 0 },
  bell: { v: 0.34, gap: 0.015, pri: 1, r: 0 }, mar: { v: 0.4, gap: 0.015, pri: 1, r: 0 }, horn: { v: 0.42, gap: 0.02, pri: 2, r: 0, buf: 'brass' }, boing: { v: 0.5, gap: 0.15, pri: 1, r: 0.5 }, timp: { v: 0.8, gap: 0.05, pri: 2, r: 0 }, wood: { v: 0.4, gap: 0.05, pri: 1, r: 0.3 },
};
// play one effect on mixer m: delay (s), semitones, gain factor, pan
function sndPlay(m, name, delay, semi, k, pan, len) {
  const d = SND_FX[name], c = m.count[name] || (m.count[name] = { asked: 0, played: 0 }), now = m.ctx.currentTime, t = now + (delay || 0) + 0.005;
  c.asked++;
  const near = m.last[name];
  if (near !== undefined && Math.abs(t - near) < d.gap) return false;
  let n = 0; m.voices = m.voices.filter(e => e[1] > now); for (const e of m.voices) if (e[0] <= t && e[1] > t) n++; // voices sounding when this one starts
  if (n >= SND_VOICES + (d.pri - 1) * 8) return false; // 16 for the small stuff, 24, 32 for the big moments
  m.last[name] = t; c.played++; m.peak = Math.max(m.peak || 0, n + 1);
  m.voices.push([t, m.note(d.buf || name, t, (semi || 0) + (sndRnd() * 2 - 1) * d.r, d.v * (k === undefined ? 1 : k), pan || 0, len || 0, m.fx)]);
  return true;
}
const SND_PENT = [0, 3, 5, 7, 10]; // minor pentatonic: any run of it fits both themes
const sndPent = i => SND_PENT[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
// composed moments, all through sndPlay
const SND_BIG = {
  // k kills in one frame: a run of squishy pops climbing with the combo (n = combo after them)
  sweep(m, k, n, pan) {
    const from = Math.min(14, Math.floor(Math.max(0, n - k) * 0.55)), c = Math.min(6, k);
    for (let i = 0; i < c; i++) sndPlay(m, 'pop', i * 0.045, sndPent(Math.min(17, from + i)), 0.75 + 0.05 * Math.min(8, i + n / 6), pan + (i - c / 2) * 0.06);
    if (k >= 3 || n >= 8) sndPlay(m, 'mar', (c - 1) * 0.045, sndPent(Math.min(17, from + c)) + 12, 0.7, pan);
  },
  swath(m, k, pan) { sndPlay(m, 'splat', 0.01, 3 - Math.min(9, k), Math.min(1.5, 0.6 + k * 0.1), pan); if (k >= 5) { sndPlay(m, 'timp', 0.01, -5, 0.6, pan); m.duckTo(0.6, 0.25); } },
  milestone(m, n) { const u = n >= 40 ? 7 : n >= 20 ? 5 : 2; for (let i = 0; i < 4 + (n >= 20 ? 2 : 0); i++) sndPlay(m, 'bell', 0.06 + i * 0.06, sndPent(u + i), 0.9, i % 2 ? 0.3 : -0.3); if (n >= 20) { sndPlay(m, 'boing', 0.02, 0, 0.8); m.duckTo(0.5, 0.5); } },
  // the cauldron slot; e = the slot effect, wait = seconds until the board stops, tier 0 none, 1 one trait, 2 rare (2+ lines), 3 jackpot
  slot(m, wait, tier, pan, sp) {
    if (wait > 0.15) sndPlay(m, 'spin', 0, 0, 1, pan, wait);
    [0.6, 0.4, 0.2].forEach((left, i) => { const w = wait - left * 0.6 / sp; if (w >= 0) sndPlay(m, 'reel', w, [0, 3, 7][i] + (tier ? 0 : -5), tier ? 1 : 0.6, pan); });
    const t = Math.max(0, wait);
    if (!tier) { sndPlay(m, 'plop', t, 0, 1, pan); return; }
    sndPlay(m, 'birth', t, tier === 3 ? -7 : tier === 2 ? -3 : 0, 0.8 + 0.2 * tier, pan);
    const run = tier === 1 ? [0, 7] : tier === 2 ? [0, 3, 7, 12] : [0, 4, 7, 12, 16, 19, 24];
    run.forEach((s, i) => sndPlay(m, 'bell', t + 0.07 + i * (tier === 3 ? 0.075 : 0.085), s, 0.7 + 0.2 * tier, pan));
    if (tier >= 2) { sndPlay(m, 'boing', t + 0.1, tier === 3 ? -5 : 0, 1, pan); m.duckTo(tier === 3 ? 0.25 : 0.55, tier === 3 ? 1.5 : 0.5); }
    if (tier === 3) { for (const s of [0, 4, 7]) sndPlay(m, 'horn', t + 0.05 + s * 0.006, s - 12 + 12 * (s > 0), 0.9, 0, 0.9); for (let i = 0; i < 8; i++) sndPlay(m, 'coin', t + 0.5 + i * 0.1, (i * 5) % 7, 1.3, (i % 3 - 1) * 0.4); sndPlay(m, 'timp', t, 0, 1); }
  },
  foeJackpot(m, wait) { sndPlay(m, 'birth', wait, -14, 0.9, 0.4); sndPlay(m, 'growl', wait + 0.05, -2, 1.3, 0.4); m.duckTo(0.6, 0.7); },
  merge(m, star, pan) { // three gulps, then the new star rings out
    for (let i = 0; i < 3; i++) sndPlay(m, 'gulp', i * 0.17, i * 3 - 2, 1.6, pan);
    const t = 0.5, up = star >= 3 ? 5 : 0;
    sndPlay(m, 'splat', t, -2, 1, pan); sndPlay(m, 'timp', t, star >= 3 ? -5 : 0, star >= 3 ? 1.3 : 0.9, pan);
    if (star >= 3) { sndPlay(m, 'crash', t, 2, 0.45, pan); [0, 4, 7, 12].forEach((s, i) => sndPlay(m, 'horn', t + 0.34 + i * 0.022, s + 7, 0.8, pan, 1)); }
    [0, 7, 12].forEach((s, i) => sndPlay(m, 'horn', t + i * 0.022, s + up, 0.75, pan, 0.8));
    for (let i = 0; i < (star >= 3 ? 8 : 5); i++) sndPlay(m, 'bell', t + 0.05 + i * 0.07, sndPent(i + 2) + up, 1.1, pan + (i % 2 ? 0.2 : -0.2));
    m.duckTo(star >= 3 ? 0.25 : 0.4, 1.1);
  },
  meltHero(m, pan) { sndPlay(m, 'melt', 0, -7, 1.2, pan); for (let i = 0; i < 5; i++) sndPlay(m, 'bell', 0.5 + i * 0.09, 12 - sndPent(i) + 5, 0.8, pan); m.duckTo(0.45, 1); },
  buy(m) { sndPlay(m, 'cork', 0, 0, 1); sndPlay(m, 'horn', 0.08, 0, 0.55, 0, 0.13); sndPlay(m, 'horn', 0.2, 7, 0.7, 0, 0.3); },
  level(m, pan) { [0, 5, 12].forEach((s, i) => sndPlay(m, 'mar', i * 0.07, s + 7, 1.1, pan)); },
  card(m) { sndPlay(m, 'card', 0, 0, 1); [7, 12, 19].forEach((s, i) => sndPlay(m, 'bell', 0.08 + i * 0.05, s, 0.6)); },
  myVatHit(m, low, pan) { sndPlay(m, 'alarm', 0, low ? -4 : -7, 1, pan); if (low) sndPlay(m, 'horn', 0.05, -11, 0.6, pan, 0.3); },
  vatBroken(m, mine) { sndPlay(m, 'crash', 0, mine ? -4 : 0, 1); if (mine) [0, -1, -2, -3].forEach((s, i) => sndPlay(m, 'horn', 0.25 + i * 0.2, s - 5, 0.8, 0, i === 3 ? 0.9 : 0.18)); else [0, 4, 7, 12].forEach((s, i) => sndPlay(m, 'horn', 0.3 + i * 0.12, s, 0.8, 0, i === 3 ? 0.9 : 0.14)); m.duckTo(0.2, 1.4); },
  vatTaken(m, mine) { sndPlay(m, 'gong', 0, 5, 1.6); (mine ? [0, 7, 12] : [0, -1, -5]).forEach((s, i) => sndPlay(m, 'horn', 0.1 + i * 0.14, s, 0.8, 0, i === 2 ? 0.7 : 0.16)); m.duckTo(0.4, 0.9); },
  last(m, n) { sndPlay(m, 'timp', 0, 5 - n, 0.8); sndPlay(m, 'wood', 0, 5 - n, 1.6); }, // the last five seconds of a countdown
  event(m) { sndPlay(m, 'sting', 0, 0, 1); sndPlay(m, 'crash', 0.02, -5, 0.45); for (let i = 0; i < 6; i++) sndPlay(m, 'bell', 0.5 + i * 0.07, 18 - i * 3, 0.9, i % 2 ? 0.4 : -0.4); m.duckTo(0.1, 1.3); },
  win(m) { // a pompous little fanfare that trips over its own feet and lands on a burp
    [[0, 0, 0.14], [0.16, 0, 0.14], [0.32, 4, 0.14], [0.48, 7, 0.4], [0.96, 5, 0.14], [1.12, 9, 0.14], [1.28, 11, 0.4], [1.76, 12, 1.3]].forEach(([t, s, l]) => { sndPlay(m, 'horn', t, s, 1.1, -0.15, l); sndPlay(m, 'horn', t + 0.024, s - 5 - (s === 11 ? -1 : 0), 0.7, 0.2, l); });
    [0, 0.48, 0.96, 1.28, 1.76].forEach((t, i) => sndPlay(m, 'timp', t, i % 2 ? -5 : 0, 0.9)); for (let i = 0; i < 9; i++) sndPlay(m, 'bell', 1.8 + i * 0.075, [0, 4, 7, 12, 16, 19, 24, 19, 24][i], 1, i % 2 ? 0.4 : -0.4);
    sndPlay(m, 'gulp', 3.0, -9, 1.8); sndPlay(m, 'boing', 3.15, 0, 1.1);
  },
  lose(m) { // the orchestra slides into the pot
    [[0, 7, 0.3], [0.36, 6, 0.3], [0.72, 5, 0.3], [1.08, 1, 0.3], [1.5, 0, 1.2]].forEach(([t, s, l]) => { sndPlay(m, 'horn', t, s - 7, 1.1, -0.1, l); sndPlay(m, 'horn', t + 0.024, s - 13, 0.8, 0.2, l); sndPlay(m, 'timp', t, s - 7, 0.7); });
    sndPlay(m, 'melt', 1.9, -9, 1); [0, 1, 2].forEach(i => sndPlay(m, 'plop', 2.7 + i * 0.28, -i * 4, 1.8)); sndPlay(m, 'bell', 3.5, -11, 1);
  },
};

// ---------------- music ----------------
// A melody bar is 8 (battle, 4/4) or 6 (menu, 3/4) eighths: a number is a scale step (0 = the key note, 7 = an octave up),
// # raises it a semitone, - holds the note, . is a rest. ch = the chord root of each bar, as a scale step.
const SND_SCALE = { harm: [0, 2, 3, 5, 7, 8, 11], phry: [0, 1, 4, 5, 7, 8, 10], hung: [0, 2, 3, 6, 7, 8, 11] };
const SND_TUNES = {
  menu: { beats: 6, bpm: 126, form: 'ABACDBAE', loops: 4, parts: {
    A: { ch: [0, 0, 4, 4, 4, 4, 0, 0], mel: ['4 - - 3# 4 5', '4 - 2 . 0 .', '3 - - 2 3 4', '3 - 1 . -1 .', '1 - 3 . 6 .', '5 - 4 . 3# .', '4 . 2 . 1 .', '0 - - . . .'] },
    B: { ch: [3, 3, 0, 0, 1, 4, 0, 0], mel: ['7 - - 5 3 5', '7 - 8 . 7 .', '9 - - 7 4 7', '9 - . . 4 .', '8 - 7 . 5 .', '6 - 5 . 4 .', '7 - 4 . 2 .', '0 . 0 . . .'] },
    C: { ch: [5, 5, 2, 2, 3, 1, 4, 4], mel: ['9 - 7 . 5 .', '7 - 5 . 4 .', '6 - 4 . 2 .', '4 - 2 . -1 .', '3 - 5 . 7 .', '8 - 7 . 5 .', '4 - 3# . 4 .', '6 - 8 . 6 .'] },
    D: { ch: [0, 4, 0, 4, 3, 0, 4, 0], thin: true, mel: ['0 2 4 7 4 2', '-1 1 3 6 3 1', '2 4 7 9 7 4', '1 3 6 8 6 3', '3 5 7 10 7 5', '2 4 7 9 7 4', '1 3 4 6 4 3#', '0 - - . . .'] },
    E: { ch: [3, 1, 0, 5, 1, 4, 0, 4], mel: ['5 . 5 . 5 .', '5 4 3 . 1 .', '4 . 4 . 4 .', '4 3# 4 . 0 .', '1 . 3 . 5 .', '6 . 8 . 10 .', '9 - 7 - 4 -', '6 - - . . .'] },
  } },
  battle: { beats: 8, bpm: 128, form: 'ABACAEBDCB', loops: 4, parts: {
    A: { ch: [0, 0, 4, 4, 0, 5, 4, 0], mel: ['0 . 0 2 3# 4 . 2', '4 . 2 . 0 . -1 .', '-1 . -1 1 3 4 . 1', '4 3 1 -1 -3 . . .', '0 . 0 2 3# 4 . 7', '5 . 4 . 5 7 9 .', '8 . 6 . 4 3# 4 6', '7 . 0 . 0 . . .'] },
    B: { ch: [3, 0, 4, 0, 3, 5, 4, 4], mel: ['3 - 5 . 7 - 5 .', '4 . 2 . 0 2 4 .', '3 1 -1 1 3 . 6 .', '7 - . 4 2 . 0 .', '3 - 5 . 7 8 9 .', '10 . 9 . 7 . 5 .', '4 . 3# . 4 . 6 .', '8 6 4 3 1 . -1 .'] },
    C: { ch: [5, 5, 3, 3, 1, 1, 4, 4], mel: ['5 . . 7 . . 9 .', '. . 9 8 7 . 5 .', '3 . . 5 . . 7 .', '. . 7 6 5 . 3 .', '1 . 3 . 5 . 8 .', '7 6 5 . 3 . 1 .', '4 4 . 4 3# . 4 .', '6 . 8 . 11 - - .'] },
    D: { ch: [0, 0, 0, 0, 5, 3, 1, 4], thin: true, mel: ['0 . . . . . 0 1', '2 . . . . . 2 3', '3# . . . 4 . . .', '. . 4 3# 4 . . .', '5 . 5 . 4 . 4 .', '3 . 3 . 2 . 2 .', '1 . 2 . 3 . 3# .', '4 . 4 . 4 4 4 .'] },
    E: { ch: [0, 4, 0, 4, 5, 2, 1, 4], mel: ['7 - 6 7 4 . 2 .', '6 - 5 6 3 . 1 .', '4 . 7 . 9 - 7 .', '8 . 6 . 4 . . .', '9 7 5 . 9 7 5 .', '8 6 4 . 8 6 4 .', '7 5 3 1 . 1 3 5', '4 . . 4 . 4 . .'] },
  } },
};
for (const t of Object.values(SND_TUNES)) for (const p of Object.values(t.parts)) p.bars = p.mel.map(b => { // -> per bar: [eighth, step, sharp, length in eighths]
  const out = []; b.split(' ').forEach((x, i) => { if (x === '.') return; if (x === '-') { out[out.length - 1][3]++; return; } out.push([i, parseInt(x, 10), x.endsWith('#') ? 1 : 0, 1]); }); return out; });
// s = what the music follows: { heat 0..1, danger, lead, tension 0..1, mood null | 'mutiny' | 'swap' }
function sndTrack(m, name, at) {
  const out = m.ctx.createGain(); out.connect(m.music); out.gain.value = 1;
  return { name, tune: SND_TUNES[name], out, bar: 0, step: 0, t: at, heat: 0, n: 0, lay: {} };
}
function sndTempo(tr, s) { return tr.tune.bpm * (s.mood === 'mutiny' ? 1.1 : s.mood === 'swap' ? 1.03 : 1) * (1 + 0.06 * (tr.name === 'battle' ? tr.heat : 0)); }
// schedule one eighth note of the track and move on
function sndStep(m, tr, s) {
  const T = tr.tune, fight = tr.name === 'battle', bars = T.form.length * 8, bar = tr.bar % bars, loop = Math.floor(tr.bar / bars) % T.loops;
  const P = T.parts[T.form[bar >> 3]], b = bar & 7, e = tr.step, t = tr.t, len8 = 30 / sndTempo(tr, s), last = b === 7;
  if (e === 0) tr.heat += (s.heat - tr.heat) * (s.heat > tr.heat ? 0.6 : 0.25); // layers change on the bar line: quick in, slow out
  const mood = fight ? s.mood : null, sc = SND_SCALE[mood === 'mutiny' ? 'phry' : mood === 'swap' ? 'hung' : 'harm'], key = mood === 'mutiny' ? 2 : mood === 'swap' ? -4 : fight ? 0 : -2;
  const deg = (d, sh) => key + sc[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7) + (sh || 0);
  const L = (lay, name, dt, semi, g, pan, ln) => { tr.lay[lay] = (tr.lay[lay] || 0) + 1; tr.n++; m.note(name, t + dt, semi, g * (0.94 + 0.12 * sndRnd()), pan, ln, tr.out); };
  const h = fight ? tr.heat : 0.2, sw = (fight ? 0.1 : 0.06) * len8 * 2 * (e & 1), root = P.ch[b], tens = fight ? s.tension || 0 : 0;
  const full = !P.thin || h > 0.55, fade = (a, z) => Math.max(0, Math.min(1, (h - a) / (z - a)));
  const intro = tr.bar < 2; // two bars of vamp before the first tune
  if (tens > 0) { // the countdown: the tune stops, a creeping pluck climbs, a clock speeds up
    const c = Math.floor(tens * 13); tr.n++;
    L('tension', 'tuba', sw, key + (e & 1 ? 12 : e % 4 === 2 ? 1 : 0), e & 1 ? 0.18 : 0.42, 0, len8 * 0.9);
    L('tension', 'pizz', sw, key + c + (e & 1 ? 6 : 0), 0.2 + 0.25 * tens, e & 1 ? 0.35 : -0.35);
    if (tens > 0.5) L('tension', 'pizz', sw + len8 / 2, key + c + 12, 0.12 + 0.2 * tens, 0);
    if (e % (tens > 0.75 ? 1 : tens > 0.4 ? 2 : 4) === 0) L('tension', 'wood', sw, e % 4 ? -5 : 0, 0.24 + 0.2 * tens, 0.2);
    if (e === 0) L('tension', 'ghost', 0, key + 12 + c, 0.1 + 0.14 * tens, 0.1, len8 * 8);
    if (tens > 0.6 && e % 2 === 0) L('tension', 'kick', 0, 0, 0.5 * tens, 0);
    if (tens > 0.8) for (let i = 0; i < 2; i++) L('tension', 'snare', i * len8 / 2, 0, 0.09 + 0.6 * (tens - 0.8), -0.1);
  } else {
    // -- bass: oom (root) and fifth; swap turns the band upside down, the tuba gets the tune
    const strong = fight ? e % 4 === 0 : e === 0, walk = last && e >= T.beats - 2;
    if (mood !== 'swap' || intro) { if (strong || (walk && full)) L('bass', 'tuba', sw, deg(root + (fight && e === 4 ? 4 : walk ? (e & 1 ? -2 : -1) : 0)) - (root > 3 || e === 4 ? 12 : 0), 0.42, -0.05, len8 * 1.7); }
    // -- pah: chord plucks on the off beats
    if (full && (fight ? e % 4 === 2 || (h > 0.5 && e % 4 === 3 && (b & 1)) : e === 2 || e === 4)) for (const [i, d] of [0, 2, 4].entries()) L('bass', 'pizz', sw + i * 0.008, deg(root + d - (root > 3 ? 7 : 0)) + (mood === 'swap' ? 12 : 0), 0.17, 0.25 + i * 0.1);
    if (P.thin && !full && e === 0) L('bass', 'ghost', 0, deg(root - 7), 0.1, -0.2, len8 * T.beats);
    // -- the tune; the instrument and its ornaments change from section to section and from loop to loop
    if (!intro) for (const [i, d, sh, l] of P.bars[b]) if (i === e) {
      const turn = ((bar >> 3) + loop) % 3, lead = mood === 'mutiny' ? 'brass' : mood === 'swap' ? 'tuba' : P.thin ? 'bell' : fight ? ['clar', 'kazoo', 'clar'][turn] : ['clar', 'ghost', 'kazoo'][turn];
      const up = lead === 'tuba' ? 0 : lead === 'bell' ? 0 : loop % 2 && turn === 2 ? 12 : 0, g = { clar: 0.36, kazoo: 0.3, brass: 0.34, ghost: 0.34, bell: 0.32, tuba: 0.62 }[lead], ln = len8 * (l > 1 ? l * 0.95 : 0.72);
      L('lead', lead, sw, deg(d, sh) + up + (lead === 'tuba' ? 12 : 0), g, -0.12, lead === 'bell' ? 0 : ln);
      if (l > 1 && loop % 2 === 1) L('lead', lead, sw - Math.min(0.05, len8 * 0.2) + 0.06, deg(d + 1, sh) + up + (lead === 'tuba' ? 12 : 0), g * 0.35, -0.12, 0.05); // a mocking little trill
      if (fight && (h > 0.62 || s.lead)) L('double', mood === 'swap' ? 'bell' : 'brass', sw, deg(d, sh) + (mood === 'swap' ? 0 : -12), 0.2 * (s.lead ? 1 : 0.5 + 0.5 * fade(0.62, 0.8)), 0.2, ln);
      if (!fight && (loop & 1) && l > 1) L('double', 'bell', sw, deg(d + 2), 0.12, 0.3);
    }
    if (!fight) { // menu: bubbling cauldron marimba in the second half of every section, a light tick
      if (b >= 4 && !P.thin && (e & 1)) L('arp', 'mar', sw, deg(root + [2, 4, 7][(e >> 1) % 3]) + 12, 0.15, -0.35);
      if (e === 0) L('drums', 'timp', 0, deg(root) - (root > 3 ? 12 : 0), 0.2, 0); else if (e === 2 || e === 4) L('drums', 'hat', sw, 0, 0.14, 0.3);
      if (last && e === 5) L('drums', 'boing', 0, loop ? 3 : 0, 0.14, 0.4);
    } else {
      const d1 = fade(0.12, 0.3), d2 = fade(0.32, 0.5), d3 = fade(0.55, 0.75);
      // -- drums from a light brush to a march
      if (d1 > 0) { if (e % 4 === 0) L('drums', 'kick', 0, 0, 0.55 * d1, 0); if (e % 4 === 2) L('drums', 'snare', sw, 0, 0.2 * d1, 0.05); if (e & 1) L('drums', 'hat', sw, 0, 0.16 * d1, 0.3); }
      // -- bubbling arpeggio
      if (d2 > 0) for (let i = 0; i < 2; i++) L('arp', 'mar', i ? len8 * 0.55 : 0, deg(root + [0, 2, 4, 7, 9, 7, 4, 2][(e * 2 + i + (b & 1) * 3) % 8]) + (root > 3 ? 0 : 12), 0.17 * d2, i ? 0.4 : -0.4);
      // -- full war: snare rolls, brass stabs, choir
      if (d3 > 0) {
        if (mood !== 'mutiny') { L('war', 'snare', len8 / 2, 0, 0.1 * d3, -0.1); if (last) L('war', 'snare', 0, 0, 0.16 * d3, -0.1); }
        if (e === 0 || e === 3 || (e === 6 && (b & 1))) for (const d of [0, 2, 4]) L('war', 'brass', 0, deg(root + d) - (root > 3 ? 12 : 0), 0.13 * d3, 0.15 * d - 0.3, len8 * 0.8);
        if (e === 0) for (const d of [0, 4]) L('war', 'choir', 0, deg(root + d) - (root > 3 ? 12 : 0) + 12, 0.11 * d3, d ? 0.4 : -0.4, len8 * 8);
      }
      // -- my cauldron is low: a heartbeat and a sour semitone on top
      if (s.danger) { if (e % 4 === 0) { L('danger', 'timp', 0, key, 0.3, 0); L('danger', 'timp', len8 * 0.6, key, 0.2, 0); } if (e === 0) L('danger', 'ghost', 0, key + 12 + (b & 1), 0.15, 0.35, len8 * 8); }
      if (mood === 'mutiny') { if (e % 2 === 0 || last) L('mood', 'snare', 0, 1, 0.17, -0.2); L('mood', 'snare', len8 / 2, 1, 0.07, -0.2); if (e === 0 || e === 3) L('mood', 'timp', 0, deg(root) - (root > 3 ? 12 : 0), 0.3, 0); }
      if (mood === 'swap') { if (e % 4 === 1) L('mood', 'bell', sw, deg(root + 4) + 12, 0.11, 0.4); if (e === 6 && (b & 1)) L('mood', 'boing', 0, key, 0.16, -0.4); }
    }
  }
  tr.t += len8; if (++tr.step >= T.beats) { tr.step = 0; tr.bar++; }
}

// ---------------- live playback ----------------
let sndM = null, sndTr = null, sndUsed = false, sndHoldMusic = 0, sndState = { heat: 0, danger: false, lead: false, tension: 0, mood: null };
const sndReady = () => !!sndM && !sndSet.mute && sndM.ctx.state === 'running';
const sndVol = v => Math.pow(v, 1.6);
function sndApply() {
  if (!sndM) return;
  const t = sndM.ctx.currentTime;
  sndM.music.gain.setTargetAtTime(sndVol(sndSet.music) * 1.1, t, 0.03); sndM.fx.gain.setTargetAtTime(sndVol(sndSet.fx) * 1.1, t, 0.03);
  if (sndSet.mute || document.hidden) sndM.ctx.suspend().catch(() => {}); else if (sndM.ctx.state !== 'running') sndM.ctx.resume().catch(() => {});
}
// runs on every gesture: the first one makes the context, a later one wakes it again (iOS can interrupt it after a call or a lock)
function sndUnlock(e) {
  if (sndOff || (e && e.isTrusted === false) || (e && e.type === 'pointerdown' && e.pointerType !== 'mouse')) return; // a finger only counts when it lifts (touchend)
  if (!sndM) {
    if (sndSet.mute) return;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { sndM = sndMixer(new AC({ latencyHint: 'interactive' })); sndM.live = true; } catch (err) { sndM = null; return; }
    const s = sndM.ctx.createBufferSource(); s.buffer = sndM.ctx.createBuffer(1, 1, 22050); s.connect(sndM.ctx.destination); s.start(0); // iOS: a sound started inside the tap opens the output
  }
  if (sndM.ctx.state !== 'running') sndApply();
  if (!sndUsed) { sndUsed = true; sndApply(); setInterval(sndMusic, 90); }
}
for (const n of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(n, sndUnlock, { capture: true, passive: true });
document.addEventListener('visibilitychange', sndApply);
window.addEventListener('pageshow', sndApply);

function sndSwitch(name) { // cross-fade to another theme (null: silence)
  const t = sndM.ctx.currentTime, old = sndTr;
  if (old) { old.out.gain.setTargetAtTime(0, t, 0.12); setTimeout(() => old.out.disconnect(), 1500); }
  sndTr = name ? sndTrack(sndM, name, t + (old ? 0.25 : 0.08)) : null;
}
let sndRestart = false;
function sndMusic() { // a timer, not the frame loop: notes are booked 0.4 s ahead, so a slow frame never makes a hole
  if (!sndReady()) return;
  const t = sndM.ctx.currentTime, want = t < sndHoldMusic ? null : typeof metaScreen !== 'undefined' && !metaScreen && !gameOver ? 'battle' : 'menu';
  if (sndRestart || (sndTr ? sndTr.name : null) !== want) { sndRestart = false; sndSwitch(want); }
  if (!sndTr || sndSet.music <= 0) { if (sndTr) sndTr.t = Math.max(sndTr.t, t + 0.1); return; }
  if (sndTr.t < t) sndTr.t = t + 0.05; // after a stall: go on from here, no burst of late notes
  for (let i = 0; sndTr.t < t + 0.4 && i < 16; i++) sndStep(sndM, sndTr, sndState);
}

// how hot the fight is (0..1) from the army sizes and the cauldrons, plus the flags of the music
function sndFollow() {
  let a = 0, f = 0; for (const u of units) if (u.hp > 0) { if (u.side === PLAYER) a++; else f++; }
  const n = a + f, sh = a / Math.max(1, n), low = [1, 1];
  for (const b of barracks) { const s = b.startSide === undefined ? b.side : b.startSide; low[s] = Math.min(low[s], b.alive && b.side === s ? Math.max(0, b.hp) / b.maxHp : 0); }
  const close = n < 10 ? 0 : 1 - Math.min(1, Math.abs(2 * sh - 1) * 1.4), S = sndState;
  S.heat = Math.min(1, 0.45 * Math.min(1, n / 80) + 0.25 * close + 0.5 * (1 - Math.min(low[0], low[1])) + (n > 20 && sh < 0.35 ? 0.15 : 0));
  S.danger = low[PLAYER] < 0.4 || (n > 20 && sh < 0.25); S.lead = !S.danger && low[ENEMY] < 0.3;
  const E = typeof ev === 'undefined' ? null : ev;
  S.tension = E && E.state === 'warn' ? Math.max(0.01, Math.min(1, 1 - (E.at - time) / EVENT.warn)) : 0;
  S.mood = E && E.state === 'done' ? E.kind : null;
}

let sndSeen = new WeakSet(), sndWas = null, sndT = 0, sndCombo = 0, sndComboAt = 0;
const sndPan = x => typeof x === 'number' ? Math.max(-0.7, Math.min(0.7, (x / COLS - 0.5) * 1.3)) : 0;
const sndShopGaps = () => shop.reduce((n, c) => n + (c ? 0 : 1), 0);
const sndSnap = () => ({ time, over: gameOver, vats: barracks.map(b => ({ hp: b.hp, side: b.side, alive: b.alive })), combo: combo.n, gaps: sndShopGaps(), bench: heroBench[PLAYER].map(h => [h.id, h.star]), waveN, ev: typeof ev === 'undefined' || !ev ? null : ev.state, left: 99 });
// once per frame, after the simulation (main.js): what is new since the last frame?
function sndTick(dt) {
  if (sndOff) return;
  const on = sndReady() && !metaScreen;
  if (!on) { sndWas = null; return; } // back on: start from what is there then
  const m = sndM, now = m.ctx.currentTime, p = sndWas;
  sndT -= dt; if (sndT <= 0) { sndT = 0.25; sndFollow(); }
  if (!p || time < p.time - 1.5) { if (p) sndRestart = true; sndSeen = new WeakSet(effects); sndWas = sndSnap(); sndCombo = 0; sndFollow(); return; } // a new battle
  // -- new entries of the effects list (it is appended to, so walk back to the first one already seen)
  const fresh = []; for (let i = effects.length - 1; i >= 0 && !sndSeen.has(effects[i]) && fresh.length < 250; i--) { fresh.push(effects[i]); sndSeen.add(effects[i]); }
  let swung = false, deaths = 0, dx = 0, coins = 0, cx = 0, big = 0, bx = 0;
  for (let i = fresh.length - 1; i >= 0; i--) {
    const e = fresh[i], x = sndPan(e.x);
    if (e.slot) {
      const tier = e.jackpot ? 3 : e.lines.length >= 2 ? 2 : e.lines.length || e.label ? 1 : 0, wait = Math.max(0, SLOT_ROLL - (e.max - e.t)) / Math.max(1, speed);
      if (e.side === PLAYER) SND_BIG.slot(m, wait, tier, x, Math.max(1, speed)); else if (tier === 3) SND_BIG.foeJackpot(m, wait);
    } else if (e.heroMerge) { if (e.lvText) SND_BIG.level(m, x); else SND_BIG.merge(m, e.star, x); }
    else if (e.bigNum) { const k = parseInt(String(e.bigNum).slice(1), 10) || 2; if (k > big) { big = k; bx = x; } }
    else if (e.blast) { if (e.color === '#ffe066') { swung = true; sndPlay(m, 'swing', 0, 0, 1, x); } else if (e.color === '#ff7a3a' || e.color === '#c77dff') sndPlay(m, 'splat', 0, -6, 1, x); }
    else if (e.burst) { if (e.n === 7 && e.color === SIDE_COLOR[ENEMY]) { deaths++; dx = x; } else if (e.n === 36 && e.color === '#b07aff') SND_BIG.meltHero(m, x); else if (e.n === 14 && e.color === '#9a8a70') sndPlay(m, 'crumble', 0, 0, 1, x); else if (e.n === 16 && e.color === '#ffd24a' && e.colors && e.colors[1] === SIDE_COLOR[PLAYER]) sndPlay(m, 'knock', 0, 0, 1, x); } // my new house
    else if (e.pop) { if (!e.color && e.side === PLAYER) sndPlay(m, 'gulp', 0, 0, 0.8, x); }
    else if (e.text) {
      if (e.color === '#d9a0ff') sndPlay(m, 'melt', 0, 0, 1, x);
      else if (e.max === 1.3 && (e.color === '#ffe680' || e.color === '#ffb0ff')) sndPlay(m, 'card', 0, 0, 0.7, x); // a hero card played itself
      else if (e.color === '#ffd24a' && e.text[0] === '+' && e.text.includes('💰')) { coins += parseInt(e.text.slice(1), 10) || 1; cx = x; }
    }
  }
  // -- hero sweeps: the combo counter tells which deaths were hero kills (a co-op guest has none, so a death next to a swing counts)
  let kills = 0;
  if (isGuest()) { if (now > sndComboAt) sndCombo = 0; if (swung && deaths) { kills = deaths; sndCombo += deaths; sndComboAt = now + COMBO_TIME; } }
  else { kills = combo.n > p.combo ? combo.n - p.combo : combo.n < p.combo ? combo.n : 0; sndCombo = combo.n; }
  if (kills > 0) { SND_BIG.sweep(m, kills, sndCombo, dx); const was = sndCombo - kills; for (const s of [60, 40, 20, 10]) if (was < s && sndCombo >= s) { SND_BIG.milestone(m, s); break; } }
  else if (deaths) sndPlay(m, 'pop', 0, -7 + sndRnd() * 4, 0.4, dx); // slime against slime: a dull little pop
  if (big >= 3) SND_BIG.swath(m, big, bx);
  if (coins) { sndPlay(m, 'coin', 0.03, Math.min(7, coins), Math.min(1.8, 0.8 + coins * 0.08), cx); if (coins >= 8) for (let i = 1; i < 4; i++) sndPlay(m, 'coin', 0.03 + i * 0.1, i * 2 + 2, 1.4, cx); }
  // -- cauldrons
  barracks.forEach((b, i) => {
    const o = p.vats[i]; if (!o) return;
    if (o.alive && !b.alive) SND_BIG.vatBroken(m, b.side === PLAYER);
    else if (o.side !== b.side) SND_BIG.vatTaken(m, b.side === PLAYER);
    else if (b.alive && b.hp < o.hp - 0.01) { if (b.side === PLAYER) SND_BIG.myVatHit(m, b.hp < b.maxHp * 0.4, sndPan(b.x)); else sndPlay(m, 'gong', 0, 3 + 5 * (1 - b.hp / b.maxHp), 0.9, sndPan(b.x)); }
  });
  // -- my shop and bench
  const gaps = sndShopGaps(); if (gaps > p.gaps) SND_BIG.buy(m);
  for (const h of heroBench[PLAYER]) { const o = p.bench.find(b => b[0] === h.id); if (o && h.star > o[1]) SND_BIG.merge(m, h.star, -0.2); }
  if (waveN > p.waveN) sndPlay(m, 'growl', 0, 0, 1, 0.5);
  // -- the event, the end
  const E = typeof ev === 'undefined' ? null : ev, st = E ? E.state : null, n = sndWas = sndSnap(); n.left = p.left;
  if (st === 'warn') { if (p.ev !== 'warn') { SND_BIG.vatTaken(m, false); n.left = 99; } const l = Math.ceil(E.at - time); if (l <= 5 && l >= 1 && l < n.left) { n.left = l; SND_BIG.last(m, l); } sndT = Math.min(sndT, 0.1); }
  if (st === 'done' && p.ev === 'warn') { SND_BIG.event(m); sndFollow(); if (sndTr && sndTr.name === 'battle') { sndTr.out.gain.setTargetAtTime(0, now, 0.02); setTimeout(() => { sndRestart = true; }, 500); } }
  if (gameOver && !p.over) { sndHoldMusic = now + 4.6; sndMusic(); SND_BIG[gameOver === 'win' ? 'win' : 'lose'](m); }
}

// ---------------- buttons and the volume panel ----------------
if (!sndOff) {
  window.addEventListener('click', e => { // every button, card and menu entry clicks
    if (!sndReady() || !e.target.closest) return;
    const b = e.target.closest('button, .card, [data-act], .cc.click, .hslot.full, #roster .row'); if (!b) return;
    const act = b.dataset ? b.dataset.act : '';
    if (act === 'epi' || act === 'dedit' || act === 'lvl' || act === 'upg') SND_BIG.card(sndM);
    else if (b.classList.contains('poor')) sndPlay(sndM, 'nope', 0, 0, 1);
    else sndPlay(sndM, 'click', 0, 0, 1);
  }, true);
  window.addEventListener('mousedown', e => { if (sndReady() && e.target.closest) { if (e.target.closest('.lvcard')) SND_BIG.card(sndM); else if (e.target.closest('#housemenu button')) sndPlay(sndM, 'click', 0, 0, 1); } }, true);
  const css = document.createElement('style');
  css.textContent = '#sndbtn { position: fixed; z-index: 26; left: 6px; bottom: 6px; width: 34px; height: 34px; padding: 0; border-radius: 17px; border: 1px solid #5a6070; background: rgba(22,18,32,0.9); color: #fff; font: 17px/32px "Segoe UI Emoji", "Apple Color Emoji", system-ui, sans-serif; cursor: pointer; touch-action: manipulation; }' +
    '#sndbtn:hover { border-color: #ffd24a; } body.mobile #sndbtn { width: 44px; height: 44px; left: max(6px, env(safe-area-inset-left)); bottom: 68px; border-radius: 22px; } body.mobile #meta { padding-left: calc(max(6px, env(safe-area-inset-left)) + 46px); } body.mobile #metabox { max-width: calc(100vw - 68px - env(safe-area-inset-left)); }' +
    '#sndbox { position: fixed; z-index: 27; left: 6px; bottom: 46px; width: 230px; display: none; background: rgba(22,18,32,0.98); border: 1px solid #b07aff; border-radius: 8px; padding: 10px 12px; font-size: 13px; color: #eee; touch-action: manipulation; }' +
    'body.mobile #sndbox { bottom: 118px; } #sndbox label { display: flex; align-items: center; gap: 8px; min-height: 38px; } #sndbox span { width: 52px; } #sndbox input { flex: 1; min-width: 0; height: 30px; accent-color: #b07aff; } #sndbox button { width: 100%; min-height: 40px; background: #2d3240; color: #eee; border: 1px solid #5a6070; border-radius: 6px; font: bold 13px "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif; cursor: pointer; }';
  document.head.appendChild(css);
  const btn = document.createElement('button'), box = document.createElement('div'); btn.id = 'sndbtn'; box.id = 'sndbox'; btn.title = L('소리', 'Sound'); btn.setAttribute('aria-label', btn.title);
  box.innerHTML = '<label><span>' + L('음악', 'Music') + '</span><input id="sndmusic" type="range" min="0" max="100"></label><label><span>' + L('효과음', 'Effects') + '</span><input id="sndfx" type="range" min="0" max="100"></label><button id="sndmute"></button>';
  document.body.append(btn, box);
  const mu = box.querySelector('#sndmusic'), fx = box.querySelector('#sndfx'), mt = box.querySelector('#sndmute');
  const show = () => { mu.value = Math.round(sndSet.music * 100); fx.value = Math.round(sndSet.fx * 100); mt.textContent = sndSet.mute ? L('소리 켜기', 'Unmute') : L('음소거', 'Mute'); btn.textContent = sndSet.mute ? '🔇' : '🔊'; };
  mu.addEventListener('input', () => { sndSet.music = mu.value / 100; sndSave(); sndApply(); });
  fx.addEventListener('input', () => { sndSet.fx = fx.value / 100; sndSave(); sndApply(); });
  fx.addEventListener('change', () => { if (sndReady()) SND_BIG.sweep(sndM, 3, 6, 0); fx.blur(); }); mu.addEventListener('change', () => mu.blur());
  mt.addEventListener('click', e => { sndSet.mute = !sndSet.mute; sndSave(); show(); sndUnlock(e); sndApply(); mt.blur(); });
  btn.addEventListener('click', () => { box.style.display = box.style.display === 'block' ? 'none' : 'block'; btn.blur(); });
  window.addEventListener('pointerdown', e => { if (box.style.display === 'block' && !box.contains(e.target) && e.target !== btn) box.style.display = 'none'; }, true);
  show();
  setTimeout(sndBuildSome, 60);
}
