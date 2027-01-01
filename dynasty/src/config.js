// Every number worth turning is here. No DOM in this file: the headless tools load it too.
export const C = {
  VERSION: '0.1.0',
  SIM: 1,              // bump when the sim changes in a way that breaks saved games
  N: 32,               // map is N x N tiles
  GENS: 10,            // kings per game
  TPS: 6,              // sim ticks per real second
  REIGN_TICKS: 180,    // one reign (180 / 6 = 30 s)
  CHOOSE_SEC: 15,      // time to choose an heir
  REPLAY_SEC: 20,      // time-lapse at the end

  // Small trials, each behind one constant
  INHERIT_TRAIT: true,     // heirs carry one trait of the king
  ERA_SHAPES_HEIRS: true,  // the state of the country in the reign decides the trait they gain
  WIN_RULE: 'survive',     // 'survive' = ten generations; 'land' = most land at the end
};
// the three groups
export const PROD = 0, LOGI = 1, ARMY = 2;
// terrain
export const WATER = 0, PLAIN = 1, FOREST = 2, MOUNT = 3;
// what stands on a tile
export const NONE = 0, FIELD = 1, HOUSE = 2, FORT = 3, PALACE = 4, MARKET = 5;
// what the coming reign brings (S.omen)
export const OMENS = ['calm', 'bumper', 'drought', 'plague', 'raid'];
export const TRAITS = ['green', 'roads', 'brave', 'frugal', 'healer', 'hard', 'lavish', 'hunter', 'gentle', 'pioneer'];
