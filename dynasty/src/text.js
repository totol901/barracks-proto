// Every word on the screen, as [Korean, English]. ?lang=en switches. {n} and {c} are filled in by t().
// People are "they" in English. Korean lines stay under about 12 characters, English under about 5 words.
export const LANG = new URLSearchParams(location.search).get('lang') === 'en' ? 1 : 0;

const TEXT = {
  title: ['다음 왕', 'Next King'],
  mute: ['소리', 'Sound'],
  skip: ['눌러서 넘기기', 'Tap to skip'],
  new_map: ['새 땅', 'New land'],
  same_map: ['같은 땅, 다른 왕', 'Same land, new kings'],
  lasted: ['{n}대를 이었다', '{n} kings, unbroken'],
  broke: ['{n}대에서 끊겼다', 'Ended with king {n}'],
  widest: ['가장 넓은 나라', 'The widest realm'],
  not_widest: ['땅 넓이 {n}위', 'Land rank {n}'],
  rank: ['땅 {n}위 / {m}', 'Land {n} of {m}'],
  talent: ['재능 {n}', 'Talent {n}'],

  // what the coming reign brings
  omen_calm: ['조용한 시절', 'Quiet years'],
  omen_bumper: ['풍년의 조짐', 'Good harvest ahead'],
  omen_drought: ['가뭄의 조짐', 'Drought ahead'],
  omen_plague: ['역병의 조짐', 'Plague ahead'],
  omen_raid: ['도적 배의 조짐', 'Pirates ahead'],

  // the three groups (read aloud only)
  prod: ['농부', 'Farmer'], logi: ['상인', 'Merchant'], army: ['군인', 'Soldier'],

  // countries by colour
  land0: ['파란 나라', 'Blue'], land1: ['붉은 나라', 'Red'], land2: ['보라 나라', 'Purple'], land3: ['노란 나라', 'Yellow'],

  // traits
  tr_green: ['농사 솜씨', 'Green thumb'], tr_roads: ['길 닦기', 'Roads'], tr_brave: ['용맹', 'Brave'], tr_frugal: ['검소', 'Thrifty'],
  tr_healer: ['의술', 'Healer'], tr_hard: ['굳셈', 'Tough'], tr_lavish: ['화려함', 'Lavish'], tr_hunter: ['도적 사냥', 'Bandit hunter'],
  tr_gentle: ['어진 마음', 'Gentle'], tr_pioneer: ['개척', 'Pioneer'],

  // the line on a card: lean + what shaped them ("none": the very first three)
  p_none: ['흙을 아는 손', 'Hands that know soil'],
  p_green: ['금빛 들에서 큰 아이', 'Child of golden fields'],
  p_roads: ['길가에서 큰 농부', 'A roadside farmer'],
  p_brave: ['겁 없는 농부', 'A farmer without fear'],
  p_frugal: ['배고픔을 아는 농부', 'A farmer who knew hunger'],
  p_healer: ['약초를 캐던 농부', 'A farmer with herbs'],
  p_hard: ['땅을 지켜 낸 농부', 'A farmer who stood firm'],
  p_lavish: ['기와집에서 큰 농부', 'A tiled-house farmer'],
  p_hunter: ['도적을 쫓던 농부', 'A thief-chasing farmer'],
  p_gentle: ['마음 순한 농부', 'A soft-hearted farmer'],
  p_pioneer: ['빈 들을 일구는 손', 'Hands for empty fields'],

  l_none: ['길을 읽는 눈', 'Eyes that read roads'],
  l_green: ['쌀 수레를 몰던 상인', 'A grain cart merchant'],
  l_roads: ['길에서 자란 상인', 'A road-raised merchant'],
  l_brave: ['먼 길도 가는 상인', 'A far-road merchant'],
  l_frugal: ['한 톨도 아끼는 상인', 'A penny-wise merchant'],
  l_healer: ['약을 나르던 상인', 'A merchant of cures'],
  l_hard: ['다 잃어 본 상인', 'A merchant who lost all'],
  l_lavish: ['비단을 아는 상인', 'A merchant who knows silk'],
  l_hunter: ['도적에게 털린 상인', 'A merchant once robbed'],
  l_gentle: ['웃음 많은 상인', 'A merchant who smiles'],
  l_pioneer: ['새 장터를 찾는 상인', 'A new-market merchant'],

  a_none: ['칼을 쥔 아이', 'A child with a sword'],
  a_green: ['들판을 지키는 칼', 'Sword of the fields'],
  a_roads: ['길을 지키는 칼', 'Sword of the roads'],
  a_brave: ['겁 없는 칼', 'A sword without fear'],
  a_frugal: ['굶주림을 아는 칼', 'A sword that knew hunger'],
  a_healer: ['역병을 이긴 칼', 'A plague-proof sword'],
  a_hard: ['물러서지 않는 칼', 'A sword that never yields'],
  a_lavish: ['금장식을 한 칼', 'A gold-trimmed sword'],
  a_hunter: ['도적을 쫓는 칼', 'A bandit-hunting sword'],
  a_gentle: ['함부로 베지 않는 칼', 'A sword slow to strike'],
  a_pioneer: ['새 땅을 찾는 칼', 'A sword seeking new land'],

  // the latest big event
  ev_raid: ['바다 도적이 내렸다', 'Pirates landed'],
  ev_plague: ['역병이 퍼진다', 'Plague is spreading'],
  ev_dry: ['가뭄이 들었다', 'The fields dry out'],
  ev_bumper: ['풍년이 들었다', 'A golden harvest'],
  ev_rob: ['수레가 털렸다', 'A cart was robbed'],
  ev_bandit: ['산도적이 나타났다', 'Bandits on the road'],
  ev_caught: ['산도적을 잡았다', 'Bandits caught'],
  ev_hunger: ['백성이 굶는다', 'The people go hungry'],
  ev_starve: ['군대가 굶주린다', 'The army is starving'],
  ev_lost: ['{c}에 땅을 뺏겼다', '{c} took our land'],
  ev_won: ['{c}의 땅을 얻었다', 'We took land from {c}'],
  ev_town: ['첫 기와 도시가 섰다', 'First tiled city'],
  ev_market: ['첫 장이 열렸다', 'First market opened'],
  ev_fort: ['첫 요새가 섰다', 'First fort built'],
  ev_widest: ['가장 넓은 나라가 됐다', 'Now the widest realm'],
  ev_passed: ['{c}가 가장 넓어졌다', '{c} is now the widest'],
  ev_gold: ['들이 금빛으로 물든다', 'The fields turn gold'],
  ev_towns: ['기와 도시가 {n}곳이 됐다', '{n} tiled cities now'],
  ev_linked: ['모든 마을에 길이 닿았다', 'Roads reach every village'],
  ev_revived: ['빈 땅이 살아났다', 'The empty land lives again'],
  ev_fall: ['궁을 잃고 피했다', 'Palace lost, court fled'],
  ev_fall_other: ['{c}의 궁이 무너졌다', 'The palace of {c} fell'],
  ev_end: ['왕조가 끊겼다', 'The dynasty has ended'],
  ev_end_other: ['{c}의 왕조가 끊겼다', 'The line of {c} ended'],

  // one true line about the whole dynasty
  why_by: ['{c}에 궁을 빼앗겼다', '{c} took the palace'],
  why_raid: ['바다 도적에게 무너졌다', 'Pirates broke the palace'],
  why_empty: ['백성이 모두 떠났다', 'All the people left'],
  why_fell: ['궁이 무너졌다', 'The palace fell'],
  why_fled: ['궁을 잃고도 살아남았다', 'Lost the palace, lived on'],
  why_grey: ['칼은 많고 땅은 잿빛이다', 'Many swords, grey land'],
  why_hungry: ['자주 배가 고픈 나라였다', 'A realm often hungry'],
  why_tiles: ['기와지붕이 늘어선 나라', 'A realm of tiled roofs'],
  why_even: ['흙과 길과 칼을 고루 썼다', 'Soil, roads, swords in turn'],
  why_0: ['농부 왕이 많은 나라였다', 'Mostly farmers on the throne'],
  why_1: ['상인 왕이 많은 나라였다', 'Mostly merchants on the throne'],
  why_2: ['칼을 쥔 왕이 많았다', 'Mostly soldiers on the throne'],
};

export function t(key, v) {
  let s = (TEXT[key] || [key, key])[LANG];
  if (v) for (const k in v) s = s.replace('{' + k + '}', v[k]);
  return s;
}

// what shaped an heir is the trait they gained, the last in the list; the first three have no past yet
export const lineOf = h => t('pla'[h.lean] + '_' + (h.era ? h.traits[h.traits.length - 1] : 'none'));

// ---------------- names ----------------
// Made up from plain Korean words; none of them was a real king.
const NAMES = [
  ['가온', 'Gaon'], ['나래', 'Narae'], ['다솔', 'Dasol'], ['라온', 'Raon'], ['마루', 'Maru'], ['바름', 'Bareum'], ['새벽', 'Saebyeok'], ['아람', 'Aram'],
  ['한결', 'Hangyeol'], ['해솔', 'Haesol'], ['미르', 'Mir'], ['이든', 'Ideun'], ['도담', 'Dodam'], ['슬기', 'Seulgi'], ['여울', 'Yeoul'], ['하람', 'Haram'],
  ['윤슬', 'Yunseul'], ['보람', 'Boram'], ['너울', 'Neoul'], ['다온', 'Daon'], ['단비', 'Danbi'], ['들샘', 'Deulsaem'], ['로운', 'Roun'], ['모란', 'Moran'],
  ['벼리', 'Byeori'], ['별하', 'Byeolha'], ['빛솔', 'Bitsol'], ['산들', 'Sandeul'], ['서린', 'Seorin'], ['소담', 'Sodam'], ['오름', 'Oreum'], ['우솔', 'Usol'],
  ['은결', 'Eungyeol'], ['찬솔', 'Chansol'], ['초롱', 'Chorong'], ['태린', 'Taerin'], ['푸름', 'Pureum'], ['하늬', 'Hanui'], ['한별', 'Hanbyeol'], ['휘온', 'Hwion'],
];
// names of a whole line of kings, in order; nobody in one dynasty shares a name
export function kingNames(kings) {
  const used = new Set();
  return kings.map(p => { let i = (p.name >>> 0) % NAMES.length; while (used.has(i)) i = (i + 1) % NAMES.length; used.add(i); return LANG ? 'King ' + NAMES[i][1] : NAMES[i][0] + '왕'; });
}
