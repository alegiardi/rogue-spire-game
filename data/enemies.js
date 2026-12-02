// =============================================================
// ENEMIES  (safe to edit)
// =============================================================
// Each enemy has:
//   name, hp
//   emoji    - placeholder picture until the real art exists
//   image    - the art file it will use later (in the art/ folder)
//   hitbox   - optional { width, height } in pixels: the area a dragged card must
//              be dropped on to hit this enemy. Default 140 x 140.
//              Match it roughly to the enemy's picture once the art exists.
//   pattern  - 'cycle'  = does its moves in order, then repeats
//              'random' = picks a random move by weight, never the same twice in a row
//   moves    - list of moves. Each move has a name, an optional weight (for 'random')
//              and effects. Move effects the engine understands:
//       { type: 'damage', amount: 6 }               hit Max
//       { type: 'damage', amount: 5, times: 2 }     hit Max several times
//       { type: 'block', amount: 5 }                enemy gains Block
//       { type: 'block', amount: 8, target: 'ally' } give Block to another enemy
//       { type: 'heal', amount: 5, target: 'ally' }  heal another enemy
//       { type: 'buff', status: 'strength', amount: 2 }  enemy powers itself up
//       { type: 'debuff', status: 'weak', amount: 2 }    give Max a status
//       { type: 'stealBlock' }                      take all of Max's Block
//       { type: 'addCard', card: 'burn', amount: 2 } shuffle cards into Max's discard pile
// The icon above the enemy's head (its "intent") is worked out from these effects.

window.ENEMIES = {
  sandwich: {
    name: 'Sandwich', hp: 20, emoji: '🥪', image: 'enemy_sandwich.png',
    pattern: 'cycle',
    moves: [
      { name: 'Crumb Attack', effects: [{ type: 'damage', amount: 6 }] },
      { name: 'Extra Filling', effects: [{ type: 'block', amount: 5 }] },
    ],
  },

  cover_thief: {
    name: 'Cover Thief', hp: 30, emoji: '🛏️', image: 'enemy_cover_thief.png',
    hitbox: { width: 170, height: 150 },
    pattern: 'random',
    moves: [
      { name: 'Steal the Covers', weight: 1, effects: [{ type: 'stealBlock' }] },
      { name: 'Cold Feet', weight: 2, effects: [{ type: 'damage', amount: 8 }] },
      { name: 'Snore', weight: 1, effects: [{ type: 'buff', status: 'strength', amount: 2 }] },
    ],
  },

  red_wine: {
    name: 'Red Wine', hp: 10, emoji: '🍷', image: 'enemy_red_wine.png',
    hitbox: { width: 110, height: 140 },
    pattern: 'random',
    moves: [
      { name: 'Splash', weight: 2, effects: [{ type: 'damage', amount: 4 }] },
      { name: 'Swirl', weight: 1, effects: [{ type: 'debuff', status: 'tipsy', amount: 1 }] },
    ],
  },
};

// =============================================================
// ENCOUNTERS: which enemies appear together in a fight
// =============================================================
window.ENCOUNTERS = {
  living_room: { name: 'Living Room', enemies: ['sandwich'] },
  bedroom:     { name: 'Bedroom', enemies: ['cover_thief'] },
  restaurant:  { name: 'Restaurant', enemies: ['red_wine', 'red_wine', 'red_wine'] },

  // TODO(content): placeholders that reuse existing enemies until the real ones exist.
  climbing_wall: { name: 'Climbing Wall', enemies: ['sandwich', 'sandwich'] },          // real: Belayer + Climber
  camping:       { name: 'Camping', enemies: ['red_wine', 'sandwich', 'red_wine'] },    // real: Fire Pellets
  boss:          { name: 'Boss Room', enemies: ['cover_thief', 'sandwich'] },           // real: The Duck-Footed Woman
};
