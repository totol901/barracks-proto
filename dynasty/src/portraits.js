// People and small icons, drawn by code. Public: portrait(person, opts) and icon(name).
// Everything that is "art" (colours, string sprites, outline tables) lives in the ART section; the code after it only assembles.
// Sprites are rows of characters looked up in PAL (or in a palette given at the call). '.' is empty.
// Tables are base-36 half widths per row ('d' = 13 pixels each side of the middle line x = 23|24).

// ============================================================ ART ============================================================
const INK = '#2b1a20';
const PAL = {
  k: INK, w: '#fffaf0', W: '#d8cbbb', y: '#fff09a', g: '#f6bd3a', o: '#b9731d', r: '#ea4b40', R: '#a32a33',
  b: '#58a0f2', B: '#2f5cb8', n: '#9adb58', G: '#4fa441', D: '#2c6b38', t: '#d09a5e', T: '#9a6231', d: '#633a22',
  s: '#f2f7f8', S: '#aebcca', x: '#6d7c92', p: '#ff9db2', P: '#a566d6', q: '#6b3a9c', c: '#a8ecf6', f: '#f8cda0', F: '#d9945f',
  h: '#ffeaa4', H: '#ecc55e', j: '#b9873a', m: '#e86a8c',
};
// country colours: [light, main, dark, deep]
const LAND = [
  ['#7ba2f4', '#3f6fd8', '#2a4ba3', '#1b2f6b'], ['#f47f6c', '#d8483c', '#a12c30', '#681a26'],
  ['#ba8be4', '#8d55c4', '#653694', '#3f2162'], ['#ffcb58', '#e5a024', '#b06f14', '#70410f'],
];
const SKIN = [ // [light, base, shadow, line]
  ['#ffe9d4', '#fbd5b5', '#eaae8a', '#8a4a3c'], ['#ffdfbd', '#f6c698', '#dd9a6c', '#7d4230'],
  ['#fbcf9f', '#e9ad76', '#c67f4d', '#6c3724'], ['#f0bd88', '#d99a64', '#b27043', '#5c2c1c'],
];
const HAIR = [ // [shine, base, dark, line]
  ['#6f6a86', '#3a3344', '#28222f', '#1c151f'], ['#6b93c8', '#2f4468', '#22304c', '#161d30'],
  ['#a8765a', '#5e3b30', '#432822', '#2b1716'], ['#d79a5c', '#94592f', '#6d3d22', '#3f2016'],
  ['#e78358', '#a5432c', '#7a2c24', '#471819'], ['#a877a8', '#553355', '#3d233f', '#261428'],
  ['#6f9c8c', '#33504a', '#243a38', '#172625'], ['#dcb383', '#8a6444', '#664631', '#3a271f'],
];
const IRIS = [['#6b3a22', '#b9773c'], ['#2c6448', '#62b26c'], ['#2f5796', '#6aaee8'], ['#6b3470', '#b872c0']];
const WORK = [['#a9b85c', '#7d9142', '#596b32', '#37431f'], ['#c9a06a', '#9c7444', '#714f2f', '#45301f'], ['#8fb37c', '#64895a', '#456342', '#2a3e2b']];
const COAT = [['#7fe6d6', '#2fb9ac', '#1d8386', '#124f58'], ['#ffa6c4', '#ee6495', '#b53e72', '#6e2249'], ['#ffe07a', '#f5b52e', '#c27c1b', '#744411'], ['#b9ec7c', '#76c247', '#4a8c36', '#2a5426']];
const STEEL = ['#eef4f6', '#b3c0cc', '#78879b', '#465066'];
const GOLD = ['#fff3a6', '#f8c340', '#c9811f', '#7a4713'];
const BLACK = ['#6c6f8e', '#3b3a50', '#28263a', '#191522'];
const STRAW = ['#fff0b4', '#efca66', '#c6913f', '#7d5424'];
const CREAM = ['#fffdf4', '#f5ead6', '#d5c0a4', '#8f7560'];

const FACE = [ // head outlines, top to chin
  '79bccdddddddddddddddcba85', '68abccccccccccccccbbba974', '8abcddddddddddddddddddcb8', '79bcddddddddddcccbba98753',
  '79abccccddddeeeeeeeeedca6', '68abbcccccccccccccbba9864', '68abcdddddddddddccbba9753', '8bcdeeeeeeeeeeeeeedddcb96',
];
const FACE_YOUNG = '79bcddddddddddddddddddcb7';
const FACE_LONG = [0, 0, 0, 1, -1, 2, 1, -1];
// fringe: how deep the hair hangs, per column from the left edge; 15 characters are mirrored, 30 are the full width
const BOY = [
  { f: '0cca87665555555', knot: 1 },                          // neat, topknot
  { f: '0ffeba9a99a9a99', back: 'bowl' },                     // bowl cut
  { f: '0gggfdcba987643', back: 'bowl' },                     // curtains
  { f: '0eeedccbbbbaaaa99888776655aab0', tuft: 1 },           // swept to one side
  { f: '0gcgb9c8a7b96c8a6b8c79bafcgd00', spiky: 1 },          // tousled
  { f: '00baa5566778899aaaabbbccddfff0', tail: 1 },           // swept the other way, tail
  { f: '0knmjcba876543345679abccjmnmk0', back: 'long' },      // long locks
  { f: '0aa887655555655' },                                   // cropped
];
const GIRL = [
  { f: '0iiihdba9876432', braid: 1 },                         // centre parting, braid over the shoulder
  { f: '0gklmcaaaaaaaaa', back: 'bob' },                      // straight bob
  { f: '0gfdb9a9898a898', buns: 1 },                          // two buns
  { f: '0nqrrb999999999', back: 'long' },                     // long and straight
  { f: '0hhggfedccbbaa998877665abchhh0', tail: 1 },           // side sweep, low tail
  { f: '0jjhebaa987656678899aabcehjjj0', braid: 2 },          // two braids
  { f: '0ddc98766555555', updo: 1 },                          // pinned up
  { f: '0kmkngbad9bba9bab9dab9cabfnklk0', back: 'wavy' },     // curls
];
const BACK = { // hair behind the head: first row relative to the head top, then half widths
  bowl: [2, 'bdeefffffffffffffffeec'], bob: [1, 'bdeeffffgggggggggggggggggfec'], long: [1, 'bdeeffffffggggggggggggggggghhhhhhhhhhhhh'], wavy: [1, 'bdefggghhghiihihhiihiihiihhgec'],
};
const KNOT = ['..aabb..', '.aabbbc.', '.abbbbc.', '.bbbbcc.', '..bbcc..', '..vvVV..'];
const BUN = ['..aab..', '.aabbb.', 'aabbbbc', 'abbbbbc', 'bbbbbcc', '.bbbcc.', '..vVV..'];
const UPDO = ['...aaabbbb...', '.aaabbbbbbcc.', 'aabbbbbbbbbcc', 'ybbbbbbbbbbcy', '.ccbbbbbbccc.'];
const PLAIT = ['.aabb.', 'aabbbc', '.bbbc.', 'abbbcc', '.abbc.', 'aabbbc', '.bbbc.', 'abbbcc', '.abbc.', '.vvvV.', 'vvvVV.', '.v.V..'];
const TAIL = ['.vV.', 'aabb', 'abbc', 'abbc', 'abbc', '.bbc', '.bc.', '.c..'];
// right eye, inner corner on the left. K lash, W white, I/i iris, l lower line. hi = row where the light sits, dy = shift down
const EYES = [
  { s: ['.KKKK.', 'KIIIIK', 'KIIIIK', 'KIIIIW', 'WiiiiW', '.KKKK.'], hi: 1 },           // round
  { s: ['.KKK.', 'KIIIK', 'KIIIK', 'KKKKK', 'KiiiK', '.KKK.'], hi: 1 },                 // dark oval
  { s: ['.KKKK.', 'KKIIKK', 'KIIIIW', 'WiiiW.', '.lll..'], hi: 1, dy: 1 },             // almond
  { s: ['...KKK', '.KKKK.', 'KIIIKW', 'KIIIW.', '.iiil.', '..l...'], hi: 2 },          // cat
  { s: ['.KKK..', 'KIIKK.', 'KIIIKK', 'KIIIWK', '.iii.K', '..l...'], hi: 1 },          // drooping
  { s: ['KKKKKK', '.IIIWK', '.iii..'], hi: 1, dy: 2 },                                // narrow
  { s: ['.KKKK.', 'KWKKWK', 'KIIIIK', 'KIIIIK', 'KWiiWK', '.KKKK.'], hi: 2 },          // wide open
  { s: ['....KK', '.KKKKK', 'KIIIKK', 'KIIIIW', 'WiiiW.', '.lll..'], hi: 2 },          // long lashes
];
const BROW = [['.KKKK', 'K....'], ['KKKKK'], ['...KK', 'KKK..'], ['KKK..', '...KK']];
const BROW_THICK = [['.KKKKK', 'KKKKKK', 'KK....'], ['KKKKKK', 'KKKKKK'], ['....KK', '.KKKKK', 'KKKK..'], ['KKKK..', 'KKKKKK', '...KKK']];
const MOUTH = [
  [['M....M', 'MTTTTM', '.MRRM.', '..MM..'], ['M....M', '.MMMM.'], ['MMMMMM', 'MTTMTM', '.MRRM.', '..MM..'], ['M......M', '.MRRRRM.', '..MMMM..']],            // producer: open and glad
  [['......M', 'MMMMMM.'], ['M..MM..M', '.MM..MM.'], ['.......M', 'MTTTTTM.', '.MMMMM..'], ['M......M', 'MTTTTTTM', '.MMMMMM.']],                     // merchant: smirk, cat, grin
  [['MMMMMM'], ['.....M', 'MMMMM.'], ['MMMMMM', 'MTTTTM', '.MMMM.'], ['MMMMMMM', '.....T.']],                                                      // soldier: firm
];
const MOUTH_BABY = [['M..M', '.MM.'], ['.MM.', 'MRRM', '.MM.'], ['M....M', 'MRRRRM', '.MMMM.'], ['M.MM.M', '.M..M.']];
const NOSE = [['..'], ['ff'], ['.f', 'ff'], ['f..f', '.ff.']];
// beards, left half, mirrored. First row sits under the nose
const BEARD = [
  null,
  ['....bbb', '..bbb..', '..b....'],
  ['....bbb', '..bb...', '.......', '.......', '......b', '......b', '......b', '......b'],
  ['.....bb', '..bbbb.', '..b....', '..b....', '.....bb', '.....ab', '.....bb', '......b', '......b'],
  ['a...bbbb', 'bb.bbbbb', 'bbbb....', 'abbb....', '.abbbbbb', '.abbabbb', '..abbbbb', '...bbabb', '....bbbb', '.....bbb'],
  ['a....bbb', 'b..bbbb.', 'bb.b....', 'bbbb....', '.bbbbbbb', '..babbab', '...babba', '...babba', '....babb', '....babb', '.....bab', '......bb'],
  ['b.......', 'b....bbb', 'bb......', 'bb......', '.bb..bbb', '.bbbbbbb', '..bbbbbb'],
  ['....bbb', '.bbbbb.', 'bb.....', 'b......', 'b......', 'b.....b', '......b'],
];
const HAND = ['.ffff.', 'fffffF', 'fFfFfF', '.FFFF.'];
const SICKLE = ['...sssss....', '..sSSSSSSx..', '.sSx...xSSx.', 'sSx......SSx', 'Sx........Sx', '..........tT', '.........tTd', '.........tTd', '.........tTd', '.........tTd', '.........tTd', '.........tTd', '.........tTd', '.........tTd', '.........tTd', '.........tTd', '.........tTd', '.........TTd', '.........TTd'];
const RICE = ['.....yg.....', '....yggo....', '.yg.yggo.yg.', 'yggoyggoyggo', 'yggoyggoyggo', 'yggo.go.yggo', '.ggoyggoggo.', '.yggoggoggo.', '..ggo.Gggo..', '..nGo.G.G...', '...nGnG.G...', '...nGnGnG...', '....nGGG....', '....nnGG....', '.....nG.....', '.....nG.....', '....nGGG....', '....n.GG....', '...n..G.G...'];
const PURSE = ['...y....y...', '....yyyy....', '...rrrrrR...', '..oyyggggo..', '...rrrrrR...', '..rrrrrrrR..', '.rrwgggrrrR.', 'rrwggggggrrR', 'rrrggkkggrrR', 'rrrggkkggrrR', 'rrrggggggrRR', '.rrrggggrRR.', '..RRRRRRRR..'];
const ABACUS = ['tttttttttttt', 'tddddddddddT', 'trdrdgdrdrdT', 'trdgdrdrdgdT', 'tddddddddddT', 'tttttttttttT', 'trdgdrdrdrdT', 'trdrdrdgdrdT', 'tgdrdrdrdrdT', 'tddddddddddT', 'tTTTTTTTTTTT'];
const COIN = ['...ggggg...', '..gyyyyggo.', '.gyyggggggo', 'gyygkkkgggo', 'gyggkkkgggo', 'gyggkkkgggo', 'gyygggggggo', '.gyggggggoo', '..ggggggoo.', '...ooooo...'];
const SPEAR = ['...s...', '..sSx..', '..sSx..', '.ssSxx.', '.ssSxx.', '.ssSxx.', '.ssSxx.', '..sSx..', '..gog..', '.rrrrR.', 'rrrRrrR', 'rrR.rRR', '.R...R.'];
const GLAIVE = ['....sS.', '...sSSx', '..ssSSx', '..sSSSx', '.ssSSSx', '.ssSSx.', '.ssSSx.', '.ssSx..', '..sSx..', '..gog..', '..rrR..', '.rrRR..', '.r.R...'];
const TOY = [ // little shovel, coin on a string, wooden sword
  ['..ss..', '.sSSx.', '.sSSx.', '.sSSx.', '.sSSx.', '..tT..', '..tT..', '..tT..', '..tT..', '.ttTT.'],
  ['..gggg..', '.gyyggo.', 'gyykkggo', 'gygkkggo', 'gygggggo', '.ggggoo.', '..oooo..', '...rR...', '...r.R..', '..r..R..'],
  ['..hH..', '.hHHj.', '.hHHj.', '.hHHj.', '.hHHj.', '.hHHj.', '.hHHj.', 'dddddd', '..rR..', '..rR..', '..dd..'],
];
const PLUME = ['....rrrrrrrr....', '..rrrRrrrrRrrr..', '.rrRrrrRrrrRrrR.', 'rrRrrRrggrRrrRrR', 'rRR.rR.gg.Rr.RRR', 'rR..R..gg..R..RR', 'R......gg......R'];
const PAULDRON = ['....sssSSS..', '..sssSSSSSx.', '.ssSSSSSSxx.', '.gggggggggo.', 'ssSSxSSSxSSx', 'sSSSxSSSxSxx', 'sSSxxSSxxSxx', 'gggggggggggo', '.SSxSSSxSSx.', '.SxxSSxxSxx.'];
const COTTON = ['.www.', 'wwwwW', 'wwwWW', '.WWW.'];
const KNOTCLOTH = ['aab..aab', 'aabbabbc', '.abbbbc.', 'abbccbbc', 'ab....bc'];
const BADGE = ['...ggggg...', '.ggkkkkkgg.', '.gkykkkykg.', 'gkkyykyykkg', 'gkkkyyykkkg', 'gkkyryrykkg', 'gkkyyyyykkg', 'gkykyyykykg', '.gkkkykkkg.', '.ggkkkkkgg.', '...ggggg...'];
const EMBLEM = [ // stands on the crown: wheat, coin, sword
  ['....yg....', '...yggo...', '.y.yggo.y.', 'yg..go..yg', 'ygg.Go.ggo', '.goyGgoggo', '..g.GG.g..', '.ogoGGogo.', '...ogGo...'],
  ['...yyyg...', '.yyggggg..', '.ygggggggo', 'yggkkkkggo', 'yggk..kggo', 'yggk..kggo', 'yggkkkkggo', '.ggggggoo.', '..oooooo..'],
  ['....ss....', '...ssSx...', '...ssSx...', '...ssSx...', '...ssSx...', '...ssSx...', '.g.ssSx.g.', '.ggggggoo.', '....rR....'],
];
const PRONG = ['.g..', 'ygo.', '.g.g', '.gyg', 'yggo', '.gg.', '.yg.', '.yg.'];
const TRAIT_ART = {
  green: ['nn....nn.', 'nnnn.nnnG', '.nnGGnnGG', '..GGGGGG.', '....GD...', '....GD...', '....GD...'],
  hunter: ['.w..r..w.', 'wwWrrRwwW', 'wwWrrRwwW', '.wW.rR.wW', '..T..T.T.', '..T..T.T.', '.tttttttd', '.tTTTTTTd', '.gggggggo', '..tTTTTTd', '..tTTTTTd', '...tTTTTd'],
  pioneer: ['gvvvvvv..', 'Tvvvvvvvv', 'TvvwwvvV.', 'TvvwwvV..', 'TvvvvvvV.', 'TVVVVVVVV', 'T........', 'T........', 'T........', 'T........', 'T........', 'T........', 'T........', 'T........', 'T........', 'T........', 'T........', 'T........', 'T........'],
  roads: ['.hH......', 'hhHHh....', 'jHHhhHH..', '.jjHHrrHH', '...jjrRHj', '.....jjj.'],
  gentle: ['.pp.pp.', 'pppmppp', '.pmymp.', 'pppmppp', '.pp.pp.'],
  healer: ['nn.n.nn', 'nGnGnGG', '.nGGGG.', '.wwwwW.', 'wwrrwwW', 'wwwwwWW', '.WWWWW.'],
  patch: ['hhhhh', 'hHHHj', 'hHHHj', 'hHHHj', 'jjjjj'],
  jewel: ['..ggg..', '.grrRg.', '.grpRg.', '.gRRRg.', '..ggg..'],
};

// icons, drawn 14x14 without the outline (added by code)
const ICON = {
  prod: ['......yg......', '.....yggo.....', '.....yggo.....', '..yg..go..yg..', '..ygg.GG.ggo..', '...ygoGGogo...', '..yg..GG..yg..', '..ygg.GG.ggo..', '...ygoGGogo...', '.n....GG....n.', '.nn...GG...nG.', '..nnG.GG.nnG..', '...nnGGGnGG...', '.....nGGG.....'],
  logi: ['....yyyyyy....', '..yyggggggoo..', '.yyggggggggoo.', '.ygggggggggoo.', 'yyggkkkkkkgggo', 'yygkk....kgggo', 'yygkk....kgggo', 'yygkk....kgggo', 'yygkk....kgggo', 'yyggkkkkkkgggo', '.ygggggggggoo.', '.ggggggggggoo.', '..ggggggggoo..', '....oooooo....'],
  army: ['ss..........ss', 'sSs........sSs', '.sSs......sSs.', '..sSs....sSs..', '...sSs..sSs...', '....sSssSs....', '.....sSSs.....', '.....sSSs.....', 'gg..sSxxSs..gg', '.ggsSx..xSsgg.', '..ggx....xgg..', '..dgg....ggd..', '.dd.g....g.dd.', 'dd..........dd'],
  calm: ['.......yyyy...', '..w...yyyyyy..', '.....yyyyyyyg.', '...wwwwyyyyyg.', '..wwwwwwyyygg.', '.wwwwwwwwwgg..', 'wwwwwwwwwwwww.', 'wwwwwwwwwwwwwW', 'wwwwwwwwwwwwwW', 'WwwwwwwwwwwwWW', '.WWWWWWWWWWWW.', '..............', '.bbbb..bbbbbb.', '..............'],
  bumper: ['yg.yg.yg.yg.yg', 'yggyggyggyggyg', 'ggoygoygoygogg', '.goygoygoygog.', '.ggogoygogogg.', '..hHhHhHhHhj..', '...hHhHhHhj...', '...rrrrrrrR...', '...hHhHhHhj...', '..hHhHhHhHhj..', '.hHhHhHhHhHhj.', '.hHhHhHhHhHhj.', 'hHhHhHhHhHhHhj'],
  drought: ['......yy......', '..y........y..', '....rrrrrr....', '...rrggggrr...', '...rggyyggr...', 'y..rgyyyygr..y', '...rggyyggr...', '...rrggggrr...', '..y.rrrrrr.y..', '..............', 'ttkttttkkttttt', 'TtkkTtkTTkkTTT', 'TTTkTkkTTTTkTT', 'ddddkdddddkkdd'],
  plague: ['....P.....P...', '.P..PP...PP...', '..PPPPPPPP..P.', '..PpPPPPPPPP..', '.PpPPPPPPPPPq.', '.PPkkPPPkkPPq.', 'PPPkkPPPkkPPqq', '.PPPPPPPPPPPq.', '.PPnPkkkkPPPq.', '..PPkPPPPkPq..', '..PPPPPPnPPq..', 'P..qPPPPPqq...', '....qqqqq..q..', '..q...q.......'],
  raid: ['......T.......', '..rrrrTrrrrr..', '.rrrrrTrrrrrR.', '.rrwkwTwkwrrR.', '.rrwwwTwwwrrR.', '.rrrwkTkwrrrR.', '.RrrrrTrrrrRR.', '......T.......', 'tT....T....tT.', 'ttTTTTTTTTTTT.', '.tTTdTTdTTdTd.', '..TTTTTTTTTd..', 'bbBbbbBbbbBbbB', '.bbbBBbbbBBbb.'],
  green: ['..............', '.nnnn....nnnn.', 'nnnnnG..nnnnnG', 'nnGGGGGnnGGGGG', '.nnnGGGGGnnnG.', '..GGGGGGGGGG..', '....DGGGGD....', '......GG......', '......GG......', '......GG......', '..tttttttttt..', '.tTTTTTTTTTTd.', 'tTTdTTTTdTTTTd', '.dddddddddddd.'],
  roads: ['.nnnnnnnhhnnn.', 'nGGGGGGhhjGGGG', 'nGGGGGhhjGGDGG', 'nGDGGhhhjGDDDG', 'nDDDGhhhhjGGGG', 'nGGGGGhhhhhGGG', 'nGGGGGGhhhhhGG', 'nGGGGGGGhhhhjG', 'nGGDGGGhhhhhjG', 'nGDDDhhhhhhjGG', 'nGGhhhhhhhjGGG', 'nGhhhhhhhjGGGG', 'nhhhhhhhjGGGGD', '.hhhhhhjGGGDD.'],
  brave: ['.gg........gg.', 'gkpgggkkgggpkg', 'gkggggkkggggkg', '.ggkggkkggkgg.', '.ggggggggggggg', 'gggwkggggkwggg', 'kkgkkggggkkgkk', 'gggggggggggggg', 'kgwwwwppwwwwgk', 'ggwwwwkkwwwwgg', '.gwwkwwwwkwwo.', '..wwwkkkkwww..', '...wwwwwwww...', '....oooooo....'],
  frugal: ['....tt..tt....', '.....tttT.....', '....hhhhhj....', '....tttttT....', '...ttttttTT...', '..tttttttTTT..', '.tttbbbbbtTTT.', '.ttwbbbbbwTTT.', 'ttttbbbbBttTTT', 'tttwbbbbBwtTTT', 'ttttbBBBBttTTd', '.ttttttttTTTd.', '.TTTTTTTTTTdd.', '..dddddddddd..'],
  healer: ['..........tt..', '..nn.....tTd..', '.nnnG...tTdnn.', '.nnnGG.tTdnnnG', '..nnGGtTdnnnG.', '...nGGGGGnGG..', 'wwwwwwwwwwwwww', 'wcccccccccccbW', '.wwwwwwwwwwwW.', '.wwwwGGwwwwWW.', '..wwGGGGwwWW..', '...wwGGwwWW...', '....WWWWWW....', '...WWWWWWWW...'],
  hard: ['ggg..gggg..ooo', 'gssggsSSSggSSo', 'gssssssSSSSSSo', 'gsssssSSSSSSxo', 'gssssrrrrSSSxo', 'gsssrrrrrRSSxo', 'gsssrrrrrRSSxo', 'gsssrrrrRRSSxo', '.gsssrRRRSSxo.', '.gsssSSSSSSxo.', '..gsssSSSSxo..', '...gssSSSxo...', '....ggSSoo....', '......oo......'],
  lavish: ['y.............', '...cccccccc..y', '..cwwcccbbbb..', '.cwwccccbbbbB.', 'cwwccccccbbbbB', 'bbbbbbbbbbbBBB', 'ccccbbbbbbbBBB', '.ccccbbbbbBBB.', '..cccbbbbBBB..', '...ccbbbbBB...', '....cbbbBB....', 'y....bbBB...y.', '......bB......', '..............'],
  hunter: ['...tt.........', '...wTtt.......', '...w.TTt......', '...w...Tt.....', '...w...TTt....', '...w....Tt....', 'rr.w....Tt.s..', 'TTTTTTTTTTTssS', 'rr.w....Tt.S..', '...w....Tt....', '...w...TTt....', '...w...Tt.....', '...w.TTt......', '...tTtt.......'],
  gentle: ['..............', '..pppp..pppp..', '.pwwpppppppmm.', 'pwwpppppppppmm', 'pwpppppppppppm', 'ppppppppppppmm', 'ppppppppppppmm', '.ppppppppppmm.', '..ppppppppmm..', '...ppppppmm...', '....ppppmm....', '.....ppmm.....', '......mm......', '..............'],
  pioneer: ['..yg..........', '..Trrrrrr.....', '..Trrrrrrrrrr.', '..TrrggggrrrrR', '..TrrgyygrrrR.', '..TrrggggrrR..', '..TrrrrrrrrrR.', '..TRRRRrrrrrrR', '..T....RRRRRR.', '..T...........', '..T...........', '.nTnnnn.......', 'nGTGGGGnnnn...', 'GGGGGGGGGGGGG.'],
  crown: ['......yy......', 'y....yyyg....y', 'yy....yg....yg', '.g...yygg...g.', '.yg..yggg..yo.', '.yggyygggogyo.', '.yggggggggggo.', '.yggggggggggo.', '.ygrrggbbggGo.', '.ygrRggbBggGo.', '.yggggggggggo.', '..oooooooooo..'],
  skull: ['...wwwwwwww...', '..wwwwwwwwwW..', '.wwwwwwwwwwWW.', '.wwwwwwwwwwWW.', '.wkkkwwwkkkWW.', '.wkkkwwwkkkWW.', '.wkkwwwwwkkWW.', '.wwwwwkwwwwWW.', '..wwwkkkwwWW..', '...wwwwwwWW...', '...wkwkwkwW...', '...wkwkwkwW...', '....wwwwWW....'],
  star: ['......yy......', '......yy......', '.....yygg.....', '.....yygg.....', 'yyyyyyyggggggo', '.yyyygggggggo.', '..yyggggggoo..', '...ygggggoo...', '...yggggggo...', '..yygggggggo..', '..yggoo.oggo..', '.yggo....oggo.', '.yo........oo.'],
  land: ['......nn......', '....nnnnnn....', '..nnnnDnnnnn..', 'nnnnnDDDnnnnnn', 'GnnnnDDDnDnnnG', 'tGGnnnTnDDDGGT', 'tttGGnnnnTGTTT', 'tttttGGGGTTTTT', 'dttttttTTTTTTd', '.ddttttTTTTdd.', '...dtttTTTd...', '.....ddddd....'],
  clock: ['....gggggg....', '..ggwwwwwwoo..', '.gwwwwkkwwwwo.', '.gwwwwkkwwwwo.', 'gwwwwwkkwwwwwo', 'gwwwwwkkwwwwwo', 'gwwwwwkkkkkwwo', 'gwwwwwkkkkkwwo', 'gwwwwwwwwwwwWo', 'gwwwwwwwwwwwWo', '.gwwwwwwwwwWo.', '.gwwwwwwwwWWo.', '..ggWWWWWWoo..', '....oooooo....'],
  sound: ['......ss......', '.....sss..w...', '....ssss...w..', 'sssssssS.w..w.', 'sssssssS..w.ww', 'sssssssS..w..w', 'SSSsssSS..w..w', 'SSSSSSSx..w..w', 'SSSSSSSx..w.ww', 'xxxxSSSx.w..w.', '....xSSx...w..', '.....xSx..w...', '......xx......'],
  mute: ['......ss......', '.....sss......', '....ssss......', 'sssssssS.r...r', 'sssssssS.rr.rr', 'sssssssS..rrr.', 'SSSsssSS...r..', 'SSSSSSSx..rrr.', 'SSSSSSSx.rr.rr', 'xxxxSSSx.r...r', '....xSSx......', '.....xSx......', '......xx......'],
  again: ['.....ssss...s.', '...ssssssssss.', '..sss....ssss.', '.sss....sssss.', '.ss....ssssss.', 'sss...........', 'ss..........ss', 'ss..........SS', 'sss........sSS', '.ss........SS.', '.sSs......SSS.', '..SSSs..SSSS..', '...SSSSSSSS...', '.....SSSS.....'],
  left_to_right: ['..............', '.......yy.....', '.......yyy....', '.......yyyy...', 'yyyyyyyyyyyy..', 'yyyyyyyyyyyyy.', 'yyyyyyyyyyyyyg', 'gggggggggggggo', 'ggggggggggggo.', 'oooooooggggo..', '.......gggo...', '.......ggo....', '.......oo.....', '..............'],
};

// ========================================================== DRAWING ==========================================================
const N = 48, B36 = c => parseInt(c, 36);
const lay = () => new Array(N * N).fill(null);
const put = (L, x, y, c) => { if (c && x >= 0 && y >= 0 && x < N && y < N) L[y * N + x] = c; };
function spr(L, rows, x0, y0, pal = PAL, flip = false) {
  rows.forEach((r, y) => { for (let i = 0; i < r.length; i++) if (r[i] !== '.') put(L, x0 + (flip ? r.length - 1 - i : i), y0 + y, pal[r[i]] || PAL[r[i]]); });
}
const both = (L, rows, x, y, pal) => { spr(L, rows, x, y, pal); spr(L, rows, N - x - rows[0].length, y, pal, true); };
// fill a symmetric outline; paint(dx, y, hw, row) -> colour, dx is the signed distance from the middle
function fill(L, y0, tab, paint) { [].forEach.call(tab, (h, r) => { const w = typeof h === 'number' ? h : B36(h); for (let x = 24 - w; x < 24 + w; x++) put(L, x, y0 + r, paint(x - 23.5, y0 + r, w, r)); }); }
const resample = (tab, n, sx) => Array.from({ length: n }, (_, i) => Math.round(B36(tab[Math.min(tab.length - 1, Math.round(i * (tab.length - 1) / (n - 1)))]) * sx));
function outline(L, c) {
  const e = [];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!L[y * N + x] && ((x && L[y * N + x - 1]) || (x < N - 1 && L[y * N + x + 1]) || (y && L[y * N + x - N]) || (y < N - 1 && L[y * N + x + N]))) e.push(y * N + x);
  for (const i of e) L[i] = c; return L;
}
const over = (A, L) => { for (let i = 0; i < L.length; i++) if (L[i]) A[i] = L[i]; };
// darkens skin right under a layer, so hair and hats sit on the head
function cast(A, L, sk, n) { for (let x = 0; x < N; x++) for (let y = N - 2; y >= 0; y--) if (L[y * N + x]) for (let d = 1; d <= n && y + d < N; d++) { const i = (y + d) * N + x; if (!L[i] && (A[i] === sk[1] || A[i] === sk[0])) A[i] = sk[2]; } }
const mix = (a, b, t) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function toCanvas(A, n, dim) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n);
  A.forEach((h, i) => { if (!h) return; let v = [1, 3, 5].map(j => parseInt(h.slice(j, j + 2), 16)); if (dim) { const l = v[0] * .3 + v[1] * .59 + v[2] * .11; v = v.map((q, j) => (l * .86 + q * .14) * .66 + [62, 60, 66][j]); } im.data.set([...v, 255], i * 4); });
  g.putImageData(im, 0, 0); return c;
}
const ramp = r => ({ a: r[0], b: r[1], c: r[2], K: r[3] });

// what the 30 bits say
function traitsOf(look) {
  let at = 0; const b = n => { const v = (look >>> at) & ((1 << n) - 1); at += n; return v; };
  const o = { girl: b(1), skin: b(2), face: b(3), hairC: b(3), hair: b(3), eye: b(3), iris: b(2), brow: b(2), mouth: b(3), beard: b(3), extra: b(3), nose: b(2) };
  let h = look ^ 0x9e37; h = Math.imul(h ^ (h >>> 13), 0x5bd1e995); o.mix = (h ^ (h >>> 15)) & 0x7fffffff; return o;
}

const STAGE = { // per age: head top, rows, width, gap between the eyes, body outline and its first row
  0: { top: 18, rows: 18, sx: .76, gap: 2, body: null },
  1: { top: 12, rows: 21, sx: .88, gap: 2, body: '68999aaaa999', by: 32 },
  2: { top: 15, rows: 21, sx: .9, gap: 2, body: '79bcccddddddd', by: 35 },
  3: { top: 10, rows: 25, sx: 1, gap: 3, body: '9cefgghhhhhhhh', by: 34 },
};

function draw(p, k, st, crown) {
  const q = traitsOf(p.look), S = STAGE[st], land = LAND[k] || LAND[0], lean = p.lean, tal = p.talent, tr = st > 1 ? p.traits || [] : [];
  const sk = SKIN[st > 1 && lean === 0 && !crown ? Math.min(3, q.skin + 1) : q.skin], hr = HAIR[q.hairC], hp = { ...ramp(hr), v: land[1], V: land[2] };
  const style = (q.girl ? GIRL : BOY)[q.hair], A = lay(), grown = st === 3;
  const top = S.top + (st > 1 ? 2 - tal : 0) * (grown ? 1 : tal === 1 ? 1 : 0), rows = S.rows + (grown ? FACE_LONG[q.face] : 0), chin = top + rows - 1, hy = top - 10;
  const young = resample(FACE_YOUNG, rows, S.sx), head = resample(FACE[q.face], rows, S.sx).map((v, i) => st < 2 ? Math.round((v + young[i] * 2) / 3) : v);
  const ey = chin - (st === 0 ? 11 : 12), my = chin - 4;
  const gear = st < 2 ? '' : crown ? 'crown' : lean === 0 ? (q.mix % 5 < 3 ? 'straw' : q.mix % 5 === 3 ? 'cone' : 'cloth') : lean === 1 ? (q.mix % 5 < 3 ? 'gat' : 'peddler') : q.mix % 5 < 3 ? 'helmet' : 'band';
  const hat = gear && gear !== 'cloth' && gear !== 'band', brim = { straw: 14, cone: 13, gat: 13, peddler: 13, helmet: 14, crown: 12 }[gear] + hy;
  const add = (L, line = INK) => { outline(L, line); over(A, L); };
  let L;

  // ---- behind the body
  if (tr.includes('pioneer')) { L = lay(); spr(L, TRAIT_ART.pioneer, 1, grown ? 19 : 22, { ...PAL, v: land[1], V: land[2] }); add(L); }
  if (tr.includes('hunter')) { L = lay(); spr(L, TRAIT_ART.hunter, grown ? 2 : 4, grown ? 21 : 24); add(L); }
  if (tr.includes('roads')) { L = lay(); spr(L, TRAIT_ART.roads, grown ? 2 : 4, 30); add(L); }
  if (style.back && st) {
    const [d, tab] = BACK[style.back]; L = lay(); const n = Math.round(tab.length * (st === 1 ? .78 : st === 2 ? .92 : 1));
    fill(L, top + d, resample(tab, n, S.sx), (dx, y) => dx > 9 || y > chin - 2 ? hr[2] : hr[1]);
    if (hat) for (let i = 0; i < brim * N; i++) L[i] = null; add(L, hr[3]);
  }
  if (style.tail && st) { L = lay(); spr(L, TAIL, 24 + Math.round(13 * S.sx), chin - 6, hp); add(L, hr[3]); }

  // ---- body
  if (st === 0) baby(); else if (st === 1) toddler(); else body();

  function baby() {
    L = lay(); const cloth = [mix(land[0], '#ffffff', .35), land[0], land[1]];
    fill(L, 13, '69bdefffgggggggggggggggggffffeeddcb9', (dx, y, w) => {
      const e = Math.hypot(dx / 12, (y - 27) / 11.5); if (e < 1) return e > .86 ? CREAM[1] : CREAM[2];
      if (y > 36 && Math.abs((y - 37) - Math.abs(dx + 2) * .55) < .8) return land[1];
      return dx > w - 4 || y > 45 ? cloth[2] : dx < 3 - w || y < 15 ? cloth[0] : cloth[1];
    });
    for (let y = 38; y < 47; y += 4) for (let x = 12 + (y % 8 ? 2 : 0); x < 36; x += 5) if (L[y * N + x] === cloth[1]) put(L, x, y, '#fff6e0');
    add(L);
  }
  function toddler() {
    L = lay(); const J = COAT[(q.mix >> 5) % 4];
    for (const s of [-1, 1]) for (let y = 42; y < 47; y++) for (let x = 0; x < 8; x++) if (!((y === 42 || y === 46) && (x === 0 || x === 7))) put(L, s < 0 ? 15 + x : 25 + x, y, x > 5 || y === 46 ? CREAM[2] : CREAM[1]);
    fill(L, 32, S.body, (dx, y, w) => { if (Math.abs(dx) > 6.6 && y > 34) return [land[1], '#fff3d8', '#ee6495', '#f5b52e', '#2fb9ac'][(y - 35) % 5]; return dx > 3 ? J[2] : J[1]; });
    collar(33, 5, land, 6); add(L);
  }
  function collar(y0, half, c, len) {
    for (let r = 0; r < len; r++) {
      const a = Math.round(24 + half - r * .9), b = Math.round(23 - half + r * .9), y = y0 + r;
      for (let x = Math.max(b, 0); x <= a; x++) if (L[y * N + x]) put(L, x, y, sk[2]);
      if (b < a) { put(L, b, y, CREAM[0]); put(L, b - 1, y, c[1]); put(L, b - 2, y, c[2]); }
      put(L, a, y, CREAM[0]); put(L, a + 1, y, c[1]); put(L, a + 2, y, c[1]); put(L, a + 3, y, c[2]);
    }
  }
  function body() {
    const tone = (R, dx, w, y) => dx > w - 4 ? R[2] : dx < 3 - w && y < 44 ? R[0] : R[1]; L = lay(); const arm = grown ? 11 : 8, by = S.by;
    const R = crown ? land : lean === 0 ? WORK[(q.mix >> 5) % 3] : lean === 1 ? COAT[(q.mix >> 5) % 4] : land;
    fill(L, by, S.body, (dx, y, w) => {
      if (Math.abs(Math.abs(dx) - arm) < .6 && y > by + 5) return R[2];
      if (!crown && lean === 2 && Math.abs(dx) < arm && y > by + 2) { const r = y - by - 3, col = Math.floor(dx + 40 + (Math.floor(r / 4) % 2) * 2) % 4; return r % 4 === 3 ? GOLD[2] : col === 0 ? STEEL[2] : r % 4 === 0 ? STEEL[0] : STEEL[1]; }
      if (lean === 0 && !crown && (Math.floor(dx + 40) * 3 + y * 5) % 11 === 0) return R[2];
      return tone(R, dx, w, y);
    });
    if (crown) {
      collar(by, 5, [0, '#fff6e0', GOLD[2]], 4);
      for (let x = 0; x < N; x++) for (let y = by; y < N; y++) { const d = Math.hypot(x - 23.5, (y - by + 4) * 1.1); if (y < by + 3 && d > 9.3 && d < 11.2 && L[y * N + x]) put(L, x, y, GOLD[d > 10.4 ? 2 : 1]); }
      if (lean === 2) both(L, PAULDRON.map(r => r.replace(/[sS]/g, c => c === 's' ? 'y' : 'g').replace(/x/g, 'o')), 5, by + 3);
    } else if (lean === 2) { both(L, PAULDRON, grown ? 5 : 9, by + 1); collar(by, 6, [0, '#e0453c', '#a32a33'], 4); }
    else { collar(by, 7, land, grown ? 12 : 11); if (lean === 1) { const x = grown ? 18 : 19, y = by + 9; for (let i = 0; i < 6; i++) { put(L, x, y + i, land[1]); put(L, x + 1, y + i, land[2]); put(L, x + 3, y + i - 1, land[1]); } } }
    add(L);
    if (crown) { L = lay(); const D = { ...PAL, k: land[3], g: GOLD[1], y: GOLD[0] }; spr(L, BADGE, 18, 37, D); add(L, land[3]); }
    L = lay();
    if (tr.includes('roads')) for (let y = by + 1; y < N; y++) { const x = Math.round(13 + (y - by) * 1.1); put(L, x, y, PAL.t); put(L, x + 1, y, PAL.T); put(L, x + 2, y, PAL.d); }
    if (tr.includes('frugal')) { spr(L, TRAIT_ART.patch, grown ? 9 : 12, by + 7, lean === 0 ? { h: '#fff3d8', H: '#e9b0a0', j: '#a8604e' } : undefined); if (!crown) spr(L, TRAIT_ART.patch, 28, by + 9, { h: '#fff3d8', H: '#8fb0d8', j: '#4f6da0' }); }
    over(A, L);
    if (tr.includes('healer')) { L = lay(); spr(L, TRAIT_ART.healer, crown ? 30 : 27, by + 5); add(L); }
    if (tr.includes('lavish')) { L = lay(); spr(L, TRAIT_ART.jewel, 20, crown ? 34 : by + 5); add(L); }
  }

  // ---- head
  L = lay(); const er = ey + 2;
  if (st) { const w = head[Math.min(head.length - 1, er - top)]; for (const s of [0, 1]) for (let y = 0; y < 5; y++) for (let i = 0; i < 2; i++) if (!(i === 1 && (y === 0 || y === 4))) { const x = 24 + w + i; put(L, s ? x : N - 1 - x, er + y, i === 0 ? sk[2] : sk[1]); } }
  fill(L, top, head, (dx, y, w, r) => r > rows - 2 || dx > w - 2 || (r > rows - 5 && dx > w - 3) ? sk[2] : dx < 2 - w && r > 8 && r < rows - 6 ? sk[0] : sk[1]);
  add(L, sk[3]);

  // ---- face
  L = lay(); const E = EYES[q.eye], ir = IRIS[q.iris], ep = { K: '#2a161c', W: '#ffffff', I: ir[0], i: tal === 1 ? ir[0] : ir[1], l: sk[2] }, edy = ey + (E.dy || 0), gx = 24 + S.gap;
  const blush = mix(sk[1], '#f2605a', q.extra === 4 || st < 2 ? .5 : .28), cx = gx + (st === 0 ? 4 : 5), cy = ey + 6;
  for (let i = 0; i < (st === 0 ? 3 : 4); i++) for (const y of [cy, cy + 1]) { put(L, cx + i - (y > cy ? 0 : 0), y, blush); put(L, N - 1 - cx - i, y, blush); }
  let es = E.s;
  if (tal === 1) { const n = es.length, cut = n > 4 ? 2 : 1, w = es[0].length; es = es.map((r, i) => i < cut ? '.' + 's'.repeat(w - 2) + '.' : i === cut ? 'K'.repeat(w) : r.replace(/K/g, i === cut + 1 ? 'I' : 'K')); if (n <= 3) es = ['.ssss.', 'KKKKKK', '..II..']; ep.s = sk[2]; }
  both(L, es, gx, edy, ep);
  if (tal > 1) for (const [x0, row] of [[gx, [...es[E.hi]]], [N - gx - es[0].length, [...es[E.hi]].reverse()]]) {
    const x = x0 + row.indexOf('I'), y = edy + E.hi, hi = '#ffffff'; put(L, x, y, hi);
    if (es.length > 4) put(L, x, y + 1, hi);
    if (tal === 3) { put(L, x + 1, y, hi); if (es.length > 4) { put(L, x + 1, y + 1, hi); const l = mix(ir[1], '#ffffff', .65), yy = y + 2 + (q.eye === 1 ? 1 : 0); put(L, x + 2, yy, l); } }
  }
  spr(L, NOSE[st < 2 ? 1 : q.nose], 24 - (NOSE[st < 2 ? 1 : q.nose][0].length >> 1), ey + 6, { f: sk[2] });
  const mo = st < 2 ? MOUTH_BABY[q.mouth & 3] : MOUTH[lean][q.mouth & 3], mp = { M: mix(sk[3], '#40101a', .5), R: '#e25a5a', T: '#fffdf4' };
  const flip = q.mouth & 4, mx = 24 - Math.ceil(mo[0].length / 2) + (mo[0].length % 2 && flip ? 1 : 0), m0 = my - (mo.length > 2 ? 1 : 0);
  spr(L, mo, mx, m0, mp, !!flip);
  const dot = (x, y, c) => put(L, x, y, c);
  if (q.extra === 2 && st) for (const [x, y] of [[0, 0], [2, 1], [3, -1]]) { dot(gx + 4 + x, cy + y, sk[2]); dot(N - 5 - gx - x, cy + y, sk[2]); dot(gx + 4 + x, cy + y, mix(sk[2], sk[3], .35)); dot(N - 5 - gx - x, cy + y, mix(sk[2], sk[3], .35)); }
  if (q.extra === 3 && st) dot(gx + 4, cy + 1, sk[3]);
  if (q.extra === 5 && st) dot(N - gx - 3, my + 1, sk[3]);
  if (tr.includes('hard')) { const c = mix(sk[3], '#c03a3a', .45), x = gx + 3, y = ey + 6; for (const [a, b] of [[4, -1], [3, 0], [2, 1], [1, 2], [0, 3], [1, 0], [3, 2]]) put(L, x + a, y + b, c); }
  over(A, L);
  // beard: kings only
  if (crown && grown && !q.girl && BEARD[q.beard]) { L = lay(); const b = BEARD[q.beard], w = b[0].length; spr(L, b, 24 - w, my - 2, hp); spr(L, b, 24, my - 2, hp, true); const keep = lay(); spr(keep, mo, mx, m0, mp, !!flip); over(L, keep); over(A, L); }

  // ---- hair in front
  const W2 = 15 * S.sx, sy = rows / 25, fr = style.f.length === 15 ? style.f + [...style.f].reverse().join('') : style.f, TOPC = [13, 9, 6, 4, 3, 2, 1, 1, 0, 0, 0, 0, 0, 0, 0];
  const hairFront = () => {
    L = lay();
    for (let x = Math.ceil(24 - W2); x < 24 + W2; x++) {
      const c = Math.max(0, Math.min(29, Math.floor((x + .5 - 24) / S.sx + 15))), t = top - 2 + Math.round(TOPC[c < 15 ? c : 29 - c] * sy), v = B36(fr[c] || '0'); if (!v) continue;
      const e = top + Math.round((st === 0 ? Math.min(v, 7) * .8 : st === 1 ? Math.min(v, 15) : v) * sy);
      for (let y = t - (style.spiky && c % 3 === 1 ? 1 : 0); y < e; y++) {
        const band = y - top - 3 - Math.abs(c - 11) * .22, sh = band > -.5 && band < (tal === 3 ? 2 : 1) && c > 3 && c < 24 && c % 5 !== 3;
        put(L, x, y, c > 25 || (e - y < 2 && c % 3 === 0) || (c % 6 === 5 && y > top + 3) ? hr[2] : sh ? hr[0] : hr[1]);
      }
    }
    if (style.tuft && !hat) spr(L, ['.b..b', 'bb.bb', '.bbb.'], 24, top - 4, hp);
    if (hat) for (let i = 0; i < brim * N; i++) L[i] = null;
    outline(L, hr[3]); cast(A, L, sk, 1); over(A, L);
  };
  if (!hat && st) {
    if (style.knot || (gear === 'band' && !q.girl && !style.spiky)) { L = lay(); spr(L, KNOT, 20, top - 7, hp); add(L, hr[3]); }
    if (style.buns) { L = lay(); both(L, BUN, 24 - Math.round(15 * S.sx), top - 5, hp); add(L, hr[3]); }
    if (style.updo) { L = lay(); spr(L, UPDO, 18, top - 6, { ...hp, y: GOLD[1] }); add(L, hr[3]); }
  }
  if (st === 0) { L = lay(); const e = q.girl ? 3 : 2; fill(L, top, head.slice(0, 5 + e), (dx, y, w, r) => { const v = B36(fr[Math.max(0, Math.min(29, Math.floor(dx / S.sx + 15)))]) - 4; return r < Math.min(4, Math.max(2, v - 1)) ? (r === 2 && dx > -6 && dx < 1 ? hr[0] : hr[1]) : null; }); spr(L, ['.b.', 'bb.', '.bb'], 22, top - 2, hp); outline(L, hr[3]); cast(A, L, sk, 1); const C2 = L; over(A, C2); }
  else hairFront();
  if (gear !== 'helmet' && style.braid && st) { L = lay(); const y = chin - 2, x = Math.round(24 - 15 * S.sx) - 1; const pl = st === 1 ? PLAIT.slice(4) : PLAIT; spr(L, pl, x, y, hp); if (style.braid === 2) spr(L, pl, N - x - 6, y, hp, true); add(L, hr[3]); }
  // brows lie over the fringe
  { L = lay(); const th = (lean === 2 && st > 1) ? BROW_THICK : BROW, b = st === 0 ? ['.KK'] : st === 1 ? ['.KKK'] : th[q.brow], bc = mix(hr[2], hr[3], .4); both(L, b, gx + (b[0].length > 5 ? 0 : 1), ey - (th === BROW_THICK ? 3 : 3) + (tal === 1 ? 0 : 0) + (E.dy ? 1 : 0), { K: bc }); over(A, L); }

  // ---- on the head
  const on = (L, line = INK) => { outline(L, line); cast(A, L, sk, 2); over(A, L); };
  if (gear === 'straw' || gear === 'cone') {
    L = lay();
    if (gear === 'straw') {
      fill(L, hy + 1, '579abbbbbb', (dx, y, w, r) => r > 6 ? (dx > 6 ? land[2] : dx < -7 ? land[0] : land[1]) : dx > w - 4 ? STRAW[2] : (Math.floor(dx + 40) + y * 2) % 4 === 0 ? STRAW[2] : dx < 2 && r < 4 ? STRAW[0] : STRAW[1]);
      for (let x = 3; x < 45; x++) { const a = Math.abs(x - 23.5), y0 = hy + (a > 12 ? 11 : 11) + (a > 17 ? 1 : 0), y1 = hy + 14 - (a > 19 ? 1 : 0); for (let y = y0; y <= y1; y++) put(L, x, y, y === y1 ? STRAW[2] : (x * 3 + y) % 5 === 0 ? STRAW[2] : y === y0 ? STRAW[0] : STRAW[1]); }
    } else fill(L, hy, '24689bdfhjklll', (dx, y, w, r) => r === 13 ? STRAW[3] : r === 12 ? STRAW[2] : r === 9 ? land[1] : Math.abs(dx / (w + .01)) * 9 % 2 < .5 ? STRAW[2] : dx > w * .55 ? STRAW[2] : dx < -w * .15 && dx > -w * .6 ? STRAW[0] : STRAW[1]);
    on(L);
  }
  if (gear === 'cloth') { L = lay(); fill(L, top + 3, ['d', 'e', 'e'].map(c => Math.round(B36(c) * S.sx)), (dx, y, w, r) => r === 1 && Math.floor(dx + 40) % 4 < 2 ? land[1] : dx > w - 5 ? CREAM[2] : CREAM[0]); spr(L, KNOTCLOTH, 19, top - 1, ramp([CREAM[0], CREAM[1], CREAM[2]])); on(L); }
  if (gear === 'gat' || gear === 'peddler') {
    const J = [['#ffb347', '#d8781e'], ['#7fe0b0', '#2f9a78'], ['#ff8a8a', '#c43d4a']][(q.mix >> 9) % 3]; L = lay();
    if (gear === 'gat') {
      fill(L, hy, '78889999999', (dx, y, w, r) => r > 8 ? land[1] : dx > w - 4 ? BLACK[2] : dx < 4 - w && dx > 1 - w ? BLACK[0] : (Math.floor(dx + 40) + y) % 2 ? BLACK[1] : BLACK[2]);
      for (let x = 3; x < 45; x++) { const a = Math.abs(x - 23.5), y0 = hy + 11 + (a > 16 ? 1 : 0), y1 = hy + 13 + (a < 20 && a > 9 ? 1 : 0); for (let y = y0; y <= y1; y++) put(L, x, y, y === y0 ? BLACK[0] : y === y1 ? BLACK[3] : x % 2 ? BLACK[1] : BLACK[2]); }
    } else {
      fill(L, hy + 1, '579aabbbbb', (dx, y, w, r) => r > 7 ? land[1] : dx > w - 4 ? '#8a3f2c' : (dx + 40.5 + y) % 3 < 1 ? '#8a3f2c' : dx < 0 && r < 4 ? '#e08a5c' : '#b9603c');
      fill(L, hy + 11, 'hjh', (dx, y, w, r) => r === 2 ? '#6e2f24' : r === 0 ? '#e08a5c' : '#b9603c'); spr(L, COTTON, 10, hy + 5); spr(L, COTTON, 33, hy + 5); put(L, 15, hy + 7, '#ffffff'); 
    }
    on(L);
    // bead string under the chin
    if (gear === 'gat') { L = lay(); const w = head[rows - 8] + 1; for (let y = brim + 2, i = 0; y < chin + 1; y++, i++) { const c = J[i % 2]; put(L, 24 - w - (y > chin - 4 ? -(y - chin + 4) : 1), y, c); put(L, 23 + w + (y > chin - 4 ? -(y - chin + 4) : 1), y, c); } for (let x = 24 - w + 5; x < 19 + w; x++) put(L, x, chin + 1 + (Math.abs(x - 23.5) < 6 ? 1 : 0), J[x % 2]); over(A, L); }
  }
  if (gear === 'helmet') {
    L = lay(); spr(L, PLUME, 16, Math.max(1, hy)); on(L);
    L = lay(); // neck and ear guards
    for (let y = hy + 13; y < chin - 1; y++) for (let i = 0; i < 5; i++) { const w = Math.round((grown ? 12 : 11) + (y - hy - 13) * .1), x = 24 + w + i; if (y > chin - 4 && i < (y - chin + 4)) continue; const c = i === 4 || y === chin - 2 ? GOLD[2] : i === 2 && (y - hy) % 4 === 1 ? GOLD[0] : i > 2 ? land[2] : land[1]; put(L, x, y, c); put(L, N - 1 - x, y, c); }
    on(L);
    L = lay(); fill(L, hy + 6, '59bcddeee', (dx, y, w, r) => r > 6 ? (r === 7 ? GOLD[0] : GOLD[1]) : Math.abs(dx) < 1.6 ? (dx < 0 ? GOLD[0] : GOLD[1]) : r === 5 && Math.floor(dx + 40) % 4 === 1 ? GOLD[1] : dx > w - 4 ? STEEL[2] : dx < 0 && dx > -w + 2 && r < 6 && dx < -3 ? STEEL[0] : STEEL[1]);
    fill(L, hy + 15, '97', () => GOLD[2]); on(L);
  }
  if (gear === 'band') { L = lay(); fill(L, top + 4, ['e', 'e', 'e'].map(c => Math.round(B36(c) * S.sx)), (dx, y, w, r) => Math.abs(dx) < 4 ? (r === 2 ? STEEL[2] : dx < 0 ? STEEL[0] : STEEL[1]) : r === 2 || dx > w - 4 ? land[2] : land[1]); const x = 24 + Math.round(14 * S.sx); for (const [a, b] of [[0, 0], [1, 0], [1, 1], [2, 1], [2, 2], [3, 2], [3, 3], [4, 3], [4, 4], [1, 3], [1, 4], [2, 4], [2, 5], [2, 6]]) put(L, x + a, top + 4 + b, a > 2 ? land[2] : land[1]); on(L); }
  if (gear === 'crown') {
    const cap = (q.mix >> 3) % 2; L = lay();
    if (cap) { // royal cap: two dark steps and two upright wings
      for (const s of [0, 1]) for (let y = 0; y < 11; y++) for (let i = 0; i < 4; i++) { const x = 24 + 11 + i + (y < 2 ? 0 : 0); if ((y === 0 && i !== 1 && i !== 2) || (y > 8 && i > 2)) continue; put(L, s ? x : N - 1 - x, hy + 1 + y, i === 0 || i === 3 || y === 0 ? GOLD[1] : land[2]); } on(L); L = lay();
      fill(L, hy + 2, '8abbbcddddd', (dx, y, w, r) => r > 7 ? (r === 10 ? GOLD[2] : (Math.floor(dx + 40) % 5 === 2 && r === 9) ? '#e0453c' : r === 8 ? GOLD[0] : GOLD[1]) : dx > w - 4 ? BLACK[2] : dx < -w + 5 && dx > -w + 2 ? BLACK[0] : BLACK[1]);
    } else { // gold crown: band, two branching prongs
      both(L, PRONG, 12, hy + 2);
      fill(L, hy + 9, 'cdddd', (dx, y, w, r) => r === 4 ? GOLD[2] : r === 2 && Math.floor(dx + 40) % 4 === 1 ? '#54c9a4' : r === 0 ? GOLD[0] : dx > w - 4 ? GOLD[2] : GOLD[1]);
    }
    on(L); L = lay(); spr(L, EMBLEM[lean], 19, hy + 1); on(L);
    L = lay(); const sx = 10; // what hangs from the crown: ears of grain, strings of coins, red tassels
    for (const s of [0, 1]) { const hang = [['y', 'g', 'n', 'y', 'g', 'n', 'y', 'g', 'o'], ['r', 'g', 'y', 'r', 'g', 'y', 'r', 'g', 'y'], ['g', 'g', 'r', 'r', 'r', 'r', 'R', 'R']][lean]; spr(L, hang, s ? N - sx : sx - 1, brim + 1); } on(L);
  }

  // ---- small things on the head and in the hand
  if (tr.includes('green')) { L = lay(); spr(L, TRAIT_ART.green, hat ? (crown ? 5 : 7) : 9, (hat ? brim - 9 : top - 5)); add(L); }
  if (tr.includes('gentle')) { L = lay(); spr(L, TRAIT_ART.gentle, grown ? 7 : 8, top + (gear === 'helmet' ? 2 : 7)); add(L); }
  if (tr.includes('lavish') && gear !== 'helmet') { const w = head[er + 5 - top] + 1; for (const x of [23 - w, 24 + w]) { put(A, x, er + 5, GOLD[0]); put(A, x, er + 6, GOLD[1]); put(A, x, er + 7, '#e0453c'); } }
  if (tr.includes('brave') && !crown) { L = lay(); fill(L, chin + 1, [8, 9, 8].map(v => v + (grown ? 1 : 0)), (dx, y, w, r) => r === 2 || dx > 4 ? '#a82b36' : '#ee4f43'); for (let i = 0; i < 8; i++) for (let j = 0; j < 4 - (i > 5 ? 2 : 0); j++) put(L, 12 + j - (i >> 2), chin + 3 + i, j > 2 ? '#a82b36' : '#ee4f43'); add(L); }
  if (tr.includes('brave') && crown) { L = lay(); for (let i = 0; i < 14; i++) { const w = 2 + (i >> 2); for (let j = 0; j < w; j++) { put(L, 7 + j - (i >> 2), 35 + i, j ? '#ee4f43' : '#a82b36'); put(L, 40 - j + (i >> 2), 35 + i, j ? '#ee4f43' : '#a82b36'); } } add(L); }
  if (st < 2) { L = lay(); const t = TOY[lean], y = st ? 30 : 33, x = st ? 33 : 32; spr(L, t, x, y); add(L); if (st) { L = lay(); spr(L, ['ffF', 'ffF', '.F.'], 32, y + t.length - 3, { f: sk[1], F: sk[2] }); add(L, sk[3]); } }
  else if (!crown) {
    const px = grown ? 36 : 34, hv = { f: sk[1], F: sk[2] }; L = lay(); let hx = px + 4, hyy = 42;
    if (lean === 0) { if (q.mix >> 7 & 1) { spr(L, SICKLE, px - 1, 26); hx = px + 5; } else { spr(L, RICE, px - 1, 25); hx = px + 2; hyy = 40; } }
    else if (lean === 1) { const v = (q.mix >> 7) % 3; if (v === 0) { spr(L, PURSE, px - 1, 31); hx = px + 2; hyy = 43; } else if (v === 1) { spr(L, ABACUS, px - 2, 31); hx = px + 4; hyy = 41; } else { spr(L, COIN, px, 28); hx = px + 2; hyy = 38; } }
    else { const x = px + 4, y0 = grown ? 1 : 5; for (let y = y0 + 9; y < N; y++) { put(L, x + 3, y, PAL.t); put(L, x + 4, y, PAL.T); } spr(L, q.mix >> 7 & 1 ? SPEAR : GLAIVE, x, y0); hx = px + 4; }
    add(L); L = lay(); spr(L, HAND, hx, hyy, hv); add(L, sk[3]);
  }
  return A;
}

// ========================================================== PUBLIC ===========================================================
const cache = new Map();
const copy = c => { const d = document.createElement('canvas'); d.width = c.width; d.height = c.height; d.getContext('2d').drawImage(c, 0, 0); return d; };
function kept(key, make) { let c = cache.get(key); if (!c) { if (cache.size > 800) cache.clear(); cache.set(key, c = make()); } return copy(c); }

// age: 0 baby, .3 toddler, .65 child, 1 grown (rounded to these). A crown always means grown.
export function portrait(person, { k = 0, age = 1, crown = false, dim = false } = {}) {
  const st = crown ? 3 : age < .15 ? 0 : age < .48 ? 1 : age < .83 ? 2 : 3;
  const key = [person.look, person.lean, person.talent, (person.traits || []).join('+'), k, st, +crown, +dim].join('|');
  return kept(key, () => toCanvas(draw(person, k, st, crown), N, dim));
}
export const ICONS = Object.keys(ICON);
export function icon(name) {
  return kept('i:' + name, () => {
    const L = lay(), a = ICON[name] || ['rr', 'rr']; spr(L, a, 2, 2 + ((14 - a.length) >> 1)); outline(L, INK);
    return toCanvas(Array.from({ length: 256 }, (_, i) => L[((i >> 4) + 1) * N + (i & 15) + 1]), 16, false);
  });
}
