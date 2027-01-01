// Small synthesized sounds, no files. Nothing starts before the first touch or key (unlock); a hidden tab is silent.
// The music is a slow pentatonic walk on one plucked string, very quiet; it turns minor in hard reigns.
const KEY = 'dynasty.mute.v1';
let ac = null, out = null, str = null, muted = false, timer = 0, nextAt = 0, deg = 4, hard = false, last = {};
try { muted = localStorage.getItem(KEY) === '1'; } catch { /* blocked storage: sound on */ }
export const isMuted = () => muted;

export function unlock() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    if (!ac) {
      ac = new AC();
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.connect(ac.destination);
      out = ac.createGain(); out.gain.value = muted ? 0 : 0.8; out.connect(comp);
      str = pluckBuffer();
      nextAt = ac.currentTime + 1.5; timer = setInterval(music, 300);
    }
    if (ac.state !== 'running' && !document.hidden) ac.resume().catch(() => {});
  } catch { ac = null; }
}
document.addEventListener('visibilitychange', () => { if (!ac) return; (document.hidden ? ac.suspend() : ac.resume()).catch(() => {}); });
export function toggleMute() {
  muted = !muted; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* this page only */ }
  if (ac) out.gain.setTargetAtTime(muted ? 0 : 0.8, ac.currentTime, 0.02);
  return muted;
}
export const mood = isHard => { hard = isHard; };

// a plucked string (Karplus-Strong) at 220 Hz, played back faster or slower
function pluckBuffer() {
  const sr = ac.sampleRate, n = sr * 2 | 0, b = ac.createBuffer(1, n, sr), a = b.getChannelData(0), p = Math.round(sr / 220);
  let y = 0; for (let i = 0; i < p; i++) { y += 0.45 * (Math.random() * 2 - 1 - y); a[i] = y; }
  for (let i = p; i < n; i++) a[i] = (a[i - p] * 0.5 + a[i - p + (i > p ? -1 : 0)] * 0.5) * 0.9965;
  let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(a[i])); for (let i = 0; i < n; i++) a[i] *= Math.min(1, (n - i) / 4000) / m;
  return b;
}
function pluck(semi, at, v) { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = str; s.playbackRate.value = 2 ** (semi / 12); g.gain.value = v; s.connect(g); g.connect(out); s.start(at); }
function tone(f0, f1, at, len, v, type = 'sine') {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, at); o.frequency.exponentialRampToValueAtTime(f1, at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(v, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g); g.connect(out); o.start(at); o.stop(at + len + 0.02);
}
let nz = null;
function noise(at, len, v, f0, f1) {
  if (!nz) { nz = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const a = nz.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = nz; f.type = 'lowpass'; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(f1, at + len);
  g.gain.setValueAtTime(v, at); g.gain.exponentialRampToValueAtTime(0.0001, at + len); s.connect(f); f.connect(g); g.connect(out); s.start(at); s.stop(at + len + 0.02);
}

const MAJ = [0, 2, 4, 7, 9], MIN = [0, 3, 5, 7, 10];
const note = d => { const s = hard ? MIN : MAJ; return s[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5) - 5; };
function music() {
  if (!ac || ac.state !== 'running' || muted) { if (ac) nextAt = Math.max(nextAt, ac.currentTime + 0.3); return; }
  while (nextAt < ac.currentTime + 0.6) {
    deg += [-2, -1, -1, 1, 1, 2, 3][Math.random() * 7 | 0]; if (deg < 0) deg = 2; if (deg > 9) deg = 7;
    pluck(note(deg), nextAt, 0.07);
    if (Math.random() < 0.22) pluck(note(deg - 5), nextAt + 0.02, 0.05);
    nextAt += [0.45, 0.45, 0.9, 0.9, 1.8, 2.7][Math.random() * 6 | 0];
  }
}

const SFX = {
  pick: a => { tone(520, 780, a, 0.09, 0.16, 'triangle'); noise(a, 0.04, 0.08, 3000, 900); },
  crown: a => { [0, 4, 7, 12].forEach((s, i) => pluck(s, a + i * 0.06, 0.3)); tone(1318, 1318, a + 0.2, 0.7, 0.06); tone(130, 62, a, 0.22, 0.3); },
  bot: a => tone(660, 660, a, 0.07, 0.035, 'triangle'),
  build: a => { tone(330, 300, a, 0.05, 0.05, 'triangle'); tone(420, 380, a + 0.09, 0.05, 0.045, 'triangle'); },
  good: a => { pluck(7, a, 0.16); pluck(12, a + 0.1, 0.16); },
  alarm: a => { for (let i = 0; i < 3; i++) { tone(392, 370, a + i * 0.24, 0.2, 0.12, 'triangle'); tone(588, 555, a + i * 0.24, 0.16, 0.04); } },
  fall: a => { tone(120, 34, a, 0.9, 0.5); noise(a, 1.1, 0.4, 1800, 120); tone(220, 110, a + 0.25, 1.0, 0.1, 'triangle'); },
  end: a => { [-12, 0, 4, 7, 12, 16].forEach((s, i) => pluck(s, a + i * 0.09, 0.28)); },
  sad: a => { [7, 3, 0, -5, -12].forEach((s, i) => pluck(s, a + i * 0.2, 0.26)); },
};
const GAP = { build: 2.5, bot: 0.05, alarm: 2, good: 1 };
export function play(name) {
  if (!ac || ac.state !== 'running' || muted) return;
  const now = ac.currentTime; if (last[name] !== undefined && now - last[name] < (GAP[name] || 0.1)) return;
  last[name] = now; SFX[name](now + 0.005);
}
