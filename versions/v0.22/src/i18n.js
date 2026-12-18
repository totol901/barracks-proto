'use strict';
// v0.18 language layer (loaded before every other script).
// LANG is fixed for the page: URL ?lang=en / ?lang=ko wins, then the saved choice (save.lang), else Korean.
// The self-test (#autotest) always runs in Korean so its checks and output do not depend on the language.
// Every player-facing string goes through L(ko, en): Korean stays the source text, English sits right next to it.
// The static HUD and legend in index.html have an English twin in <template id="hud-en">, swapped in here.
// Switching language on the main menu saves it and reloads the page (setLang in menus.js).
// Classic script: shares the global scope with the other src/ files; index.html loads them in order.
const LANG = (() => {
  if (location.hash.startsWith('#autotest')) return 'ko';
  const q = new URLSearchParams(location.search).get('lang');
  if (q === 'en' || q === 'ko') return q;
  try { const s = JSON.parse(localStorage.getItem('barracksProto.save.v1') || 'null'); if (s && s.lang === 'en') return 'en'; } catch (e) { /* blocked storage: Korean */ }
  return 'ko';
})();
const EN = LANG === 'en';
// pick the string (or value) for the current language
const L = (ko, en) => EN ? en : ko;

if (EN) {
  document.documentElement.lang = 'en';
  document.title = 'Secret of the Barracks - Barracks Proto';
  const tpl = document.getElementById('hud-en'), hud = document.getElementById('hud');
  if (tpl && hud) hud.innerHTML = tpl.innerHTML;
}
