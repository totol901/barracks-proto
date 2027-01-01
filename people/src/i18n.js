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
// ?art=people turns on the new look (src/people.js). Its units are people and dokkaebi, so the word "slime" (and a few western words) changes on screen too.
const ART_PEOPLE = !location.hash.startsWith('#autotest') && new URLSearchParams(location.search).get('art') === 'people';
const PEOPLE_WORDS = EN ? [[/(\d+) slimes/g, '$1 dokkaebi'], [/(enemy|Enemy) slimes?/g, '$1 dokkaebi'], [/A monster slime/g, 'A mighty champion'], [/slime/g, 'soldier'], [/Slime/g, 'Soldier'], [/Knight/g, 'Warrior'], [/knight/g, 'warrior'], [/Chapel/g, 'Shrine']]
  : [[/물결! 슬라임/g, '물결! 도깨비'], [/적( 솥에서는 거대)? 슬라임이나/g, '적$1 도깨비나'], [/적( 솥에서는 거대)? 슬라임/g, '적$1 도깨비@'], [/괴물 슬라임/g, '괴물 장수'], [/슬라임 (\d+)마리/g, '병사 $1명'], [/슬라임이나/g, '병사나'], [/슬라임/g, '병사@'],
    [/@이(?=[ ,.!?<)]|$)/g, '가'], [/@을/g, '를'], [/@은/g, '는'], [/@과/g, '와'], [/@으로/g, '로'], [/@/g, ''], [/기사/g, '무사'], [/마법사/g, '술사'], [/교회/g, '서낭당'], [/밭/g, '논']];
const peopleWords = v => typeof v === 'string' ? PEOPLE_WORDS.reduce((s, [a, b]) => s.replace(a, b), v) : typeof v === 'function' ? (...a) => peopleWords(v(...a)) : Array.isArray(v) ? v.map(peopleWords)
  : v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, o]) => [k, peopleWords(o)])) : v;
// pick the string (or value) for the current language
const L = ART_PEOPLE ? (ko, en) => ko === '기' && en === 'K' ? (EN ? 'W' : '무') : ko === '마' && en === 'M' ? (EN ? 'M' : '술') : peopleWords(EN ? en : ko) : (ko, en) => EN ? en : ko;

if (EN) {
  document.documentElement.lang = 'en';
  document.title = 'Secret of the Barracks - Barracks Proto';
  const tpl = document.getElementById('hud-en'), hud = document.getElementById('hud');
  if (tpl && hud) hud.innerHTML = tpl.innerHTML;
}
if (ART_PEOPLE) { // the fixed texts of the HUD and the legend
  const hud = document.getElementById('hud'), w = hud && document.createTreeWalker(hud, NodeFilter.SHOW_TEXT);
  while (w && w.nextNode()) { const t = peopleWords(w.currentNode.data); if (t !== w.currentNode.data) w.currentNode.data = t; }
  if (hud) for (const e of hud.querySelectorAll('[title]')) e.title = peopleWords(e.title);
}
