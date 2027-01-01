// Who picks for a country. A picker is (S, c) -> heir index 0..2. No DOM, no Math.random.
import { C, PROD, LOGI, ARMY } from './config.js';
const byLean = (S, k, lean) => S.cn[k].heirs.findIndex(h => h.lean === lean);
const hash = (...k) => { let h = 2166136261; for (const v of k) { h = Math.imul(h ^ (v | 0), 16777619); h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; } return (h >>> 0) / 4294967296; };

// what the land needs, read from things a player can see on the map. Weights [farmers, merchants, soldiers] were learned by tools/fit.mjs
// from a picker that tries every heir two reigns ahead, then rounded.
export function needs(S, k) {
  const c = S.cn[k], s = c.st, sh = c.sh, n = [-0.3, -0.8, 1.1]; if (!s.land) return n;
  const add = (v, p, l, a) => { n[PROD] += v * p; n[LOGI] += v * l; n[ARMY] += v * a; };
  add(sh[PROD], -0.9, -0.6, 1.5); add(sh[LOGI], 0, -1.6, 1.6); add(sh[ARMY], 0.5, 0.5, -1);
  add(s.waste / s.land, 1, 0, -1); add(c.food < 15 ? 1 : 0, 0.5, 0, -0.5); add(s.fields < s.land * 0.25 ? 1 : 0, 0.8, -0.1, -0.7);
  add(S.omen === 'drought' ? 1 : 0, 0.65, -0.1, -0.55); add(S.omen === 'plague' ? 1 : 0, 0, 0.5, -0.5); add(S.omen === 'raid' ? 1 : 0, 0, -0.5, 0.5);
  add(c.supply < 40 ? 1 : 0, 0, 0.5, -0.5); add(s.bandits / 3, -0.3, 0, 0.3); add(S.gen === C.GENS - 1 ? 1 : 0, 0.9, 0.3, -1.2);
  add(S.cn.reduce((a, d) => a - d.st.land, 800) / 400, 0, 1.1, -1.1); // room left between the countries
  return n;
}
// how the neighbours choose: pull of their favourite group, and plain whim, against needs of about -1..+2
export const BOT = { FAV: 1.5, WHIM: 7 };
export const PICK = {
  prod: (S, k) => byLean(S, k, PROD), logi: (S, k) => byLean(S, k, LOGI), army: (S, k) => byLean(S, k, ARMY),
  cycle: (S, k) => byLean(S, k, S.gen % 3),
  random: (S, k) => (hash(S.seed, k, S.gen, 5) * 3) | 0,
  first: () => 0,
  wise: (S, k) => { const n = needs(S, k); let b = 0, bs = -1; S.cn[k].heirs.forEach((h, i) => { const v = n[h.lean] + h.talent * 0.22; if (v > bs) { bs = v; b = i; } }); return b; },
};
// plays a saved list of leans (a past dynasty) on any map
export const fromList = leans => (S, k) => byLean(S, k, leans[Math.min(S.gen, leans.length - 1)]);
// the three neighbours: each has a favourite group and half listens to the land
export const persona = (S, k) => (k - 1 + ((hash(S.seed, 99) * 3) | 0)) % 3;
export function neighbour(S, k) {
  const n = needs(S, k), fav = persona(S, k); let b = 0, bs = -9;
  S.cn[k].heirs.forEach((h, i) => { const v = n[h.lean] + (h.lean === fav ? BOT.FAV : 0) + h.talent * 0.1 + hash(S.seed, k, S.gen, i, 3) * BOT.WHIM; if (v > bs) { bs = v; b = i; } });
  return b;
}
