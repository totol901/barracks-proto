// Everything that touches the page outside the map: one function per thing on a screen. No game rules, no timing here.
import { C } from './config.js';
import { t, lineOf, kingNames } from './text.js';

let portrait, icon, COLORS;
const $ = q => document.querySelector(q);
const E = { top: $('#kings'), mute: $('#mute'), choose: $('#choose'), cards: $('#cards'), clock: $('#clock'), news: $('#news'), shares: $('#shares'), kids: $('#kids'), here: $('#here') };
const div = (cls, ...kids) => { const d = document.createElement('div'); if (cls) d.className = cls; d.append(...kids); return d; };
const put = (at, ...kids) => { (typeof at === 'string' ? $(at) : at).replaceChildren(...kids); };
const GROUP = ['prod', 'logi', 'army'];

export function init(parts) {
  ({ portrait, icon, COLORS } = parts);
  document.documentElement.style.setProperty('--me', COLORS[0].main);
  document.documentElement.lang = t('title') === 'Next King' ? 'en' : 'ko';
  document.title = t('title'); put('#title', t('title')); put('#skip', t('skip')); put(E.here, icon('crown'));
  put('[data-go=new]', icon('land'), t('new_map')); put('[data-go=same]', icon('again'), t('same_map'));
  put(E.shares, ...GROUP.map((g, i) => div('lean' + i, icon(g))));
  for (const l of document.querySelectorAll('.land')) put(l, ...COLORS.map(c => { const i = document.createElement('i'); i.style.background = c.main; return i; }));
}
export const screen = name => { document.body.dataset.screen = name; };
export function mute(off) { put(E.mute, icon(off ? 'mute' : 'sound')); E.mute.classList.toggle('off', off); E.mute.setAttribute('aria-label', t('mute')); E.mute.setAttribute('aria-pressed', String(!off)); }

// ---- the row of kings; `hide` leaves the newest slot empty while the king is still walking there
const slot = (p, opt) => { const li = document.createElement('li'); li.className = 'slot' + (p ? ' full' : ' off'); if (p) li.append(portrait(p, { k: 0, crown: true, ...opt })); return li; };
export function kings(list, hide) { put(E.top, ...Array.from({ length: C.GENS }, (_, i) => slot(i < list.length - (hide ? 1 : 0) ? list[i] : null))); }

// ---- choosing
export function choose(S, onPick) {
  const first = S.gen === 0; document.body.classList.toggle('first', first);
  if (first) { const c = S.cn[0].cap; E.here.style.left = (c % C.N + 0.5) / C.N * 100 + '%'; E.here.style.top = ((c / C.N | 0) + 0.5) / C.N * 100 + '%'; }
  put('#omen .pic', icon(S.omen)); put('#omen .word', t('omen_' + S.omen));
  put('#rivals', ...[2, 3, 1].map(k => { const d = div('rival px' + (S.cn[k].alive ? '' : ' dead'), icon(S.cn[k].alive ? 'crown' : 'skull')); d.dataset.k = k; d.style.setProperty('--b', COLORS[k].main); d.title = t('land' + k); return d; }));
  E.choose.classList.remove('done');
  const from = [...E.kids.children].map(d => d.getBoundingClientRect());
  put(E.cards, ...S.cn[0].heirs.map((h, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'card lean' + h.lean;
    const face = div('face', portrait(h, { k: 0 }));
    const stars = div('stars', ...Array.from({ length: h.talent }, () => icon('star')));
    const line = div('line', lineOf(h)), traits = div('traits', ...h.traits.slice(0, 2).map(n => div('trait', icon(n), t('tr_' + n))));
    b.append(face, line, stars, traits);
    b.setAttribute('aria-label', `${t(GROUP[h.lean])}. ${lineOf(h)}. ${t('talent', { n: h.talent })}. ${h.traits.map(n => t('tr_' + n)).join(', ')}`);
    b.addEventListener('click', () => onPick(i));
    return b;
  }));
  screen('choose'); clock(1, false);
  // the children step up to their cards
  [...E.cards.children].forEach((b, i) => {
    const r = from[i], f = b.querySelector('.face'), q = f.getBoundingClientRect();
    b.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250 });
    if (r && r.width) f.animate([{ transform: `translate(${r.left - q.left}px,${r.top - q.top}px) scale(${r.width / q.width})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 380, easing: 'ease-out' });
  });
}
export function clock(left, run) { E.clock.classList.toggle('run', run); E.clock.classList.toggle('late', left < 0.27); E.clock.querySelector('i').style.transform = `scaleX(${left})`; }
export function rivalReady(k) { const d = $(`.rival[data-k="${k}"]`); if (d) d.classList.add('on'); }
export function taken(i) { E.choose.classList.add('done'); const b = E.cards.children[i]; b.classList.add('taken'); return b; }
// crown falls on the head, then the new king walks to their place in the row
export function dropCrown(i) { const f = E.cards.children[i].querySelector('.face'), d = div('drop', icon('crown')); f.append(d); d.animate([{ transform: 'translateY(-90%)', opacity: 0 }, { opacity: 1, offset: 0.3 }, { transform: 'translateY(10%)' }], { duration: 330, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }); }
export function crowned(i, h) { const f = E.cards.children[i].querySelector('.face'); put(f, portrait(h, { k: 0, crown: true })); f.animate([{ transform: 'scale(1.08,.94)' }, { transform: 'none' }], { duration: 160 }); }
export function walk(i, h, n) {
  const f = E.cards.children[i].querySelector('.face'), a = f.getBoundingClientRect(), b = E.top.children[n].getBoundingClientRect(), w = div('walker', portrait(h, { k: 0, crown: true }));
  Object.assign(w.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' }); document.body.append(w); f.style.visibility = 'hidden';
  const s = 48 / a.width, x = b.left + b.width / 2 - 24 - a.left, y = b.top - a.top, mid = q => `translate(${x * q}px,${y * q - Math.abs(Math.sin(q * Math.PI * 3)) * 10}px) scale(${1 + (s - 1) * q})`;
  w.style.transformOrigin = '0 0'; w.animate([0, .17, .33, .5, .67, .83, 1].map(q => ({ transform: mid(q) })), { duration: 480, fill: 'forwards' });
  return () => w.remove();
}

// ---- reign
export function reign(S) {
  const c = S.cn[0]; put('#now .face', portrait(c.king, { k: 0, crown: true })); put('#side .name', kingNames(c.kings).pop());
  put(E.kids); put('#news .pic'); put('#news .word'); E.news.className = ''; year(0); shares(c.sh); land(landOf(S)); screen('reign');
}
export const year = p => { $('#year i').style.transform = `scaleX(${p})`; };
export function shares(sh) { [...E.shares.children].forEach((d, i) => { d.style.flex = sh[i].toFixed(3) + ' 1 0'; }); }
// the real heirs of this reign, younger: a toy already hints at what each will be
export function kids(list, age) {
  const draw = h => portrait(h, { k: 0, age });
  if (E.kids.children.length !== list.length) put(E.kids, ...list.map(h => div('kid', draw(h)))); else list.forEach((h, i) => put(E.kids.children[i], draw(h)));
}
export const landOf = S => S.cn.map(c => c.alive ? (c.land === undefined ? c.st.land : c.land) : 0);
let room = 1; export const setRoom = n => { room = n; };
export function land(v) { for (const l of document.querySelectorAll('.land')) [...l.children].forEach((i, k) => { i.style.width = (v[k] / room * 100).toFixed(2) + '%'; }); }
export function news(ic, words) { put('#news .pic', icon(ic)); put('#news .word', words); E.news.className = ''; void E.news.offsetWidth; E.news.className = 'fresh'; }
export const newsOld = () => E.news.classList.add('old');

// ---- time-lapse: the four kings stand where their countries are
let shown = [];
export function replay() { shown = []; put('#corners', ...[2, 3, 0, 1].map(k => { const d = div('corner'); d.dataset.k = k; d.style.setProperty('--b', COLORS[k].main); return d; })); screen('replay'); }
export function replayKings(cn) { for (const c of cn) { const key = c.alive && c.king ? c.king.id : -1; if (shown[c.id] === key) continue; shown[c.id] = key; const s = icon('skull'); s.className = 'sk'; put(`.corner[data-k="${c.id}"]`, key < 0 ? s : portrait(c.king, { k: c.id, crown: true })); } }

// ---- result
export function result(S, r) {
  const c = S.cn[0], n = c.kings.length, names = kingNames(c.kings);
  put('#result h1', C.WIN_RULE === 'land' ? (r.rank === 1 ? t('widest') : t('not_widest', { n: r.rank })) : t(r.alive ? 'lasted' : 'broke', { n }));
  put('#result .why', r.why); put('#result .rank', icon('land'), t('rank', { n: r.rank, m: S.cn.length }));
  put('#line', ...Array.from({ length: C.GENS }, (_, i) => { const li = document.createElement('li'), p = c.kings[i], m = div('mark'), s = slot(p, { dim: !r.alive && i === n - 1 }); if (p) { m.append(icon(!r.alive && i === n - 1 ? 'skull' : 'crown')); s.title = names[i]; } const d = div(s.className, ...s.childNodes); d.title = s.title; li.append(d, m); return li; }));
  land(landOf(S)); screen('result');
}
