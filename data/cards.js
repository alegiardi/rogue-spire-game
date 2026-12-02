// =============================================================
// CARDS  (safe to edit)
// =============================================================
// Each card has:
//   name     - shown on the card
//   cost     - energy needed to play it
//   type     - 'attack' | 'skill' | 'power' | 'status'
//   target   - 'enemy' (you pick one) | 'all' (every enemy) | 'self'
//   text     - the rules text shown on the card (keep it matching the effects!)
//   flavour  - optional funny line in italics
//   effects  - what actually happens, in order. The engine understands:
//       { type: 'damage', amount: 6 }            hit the target
//       { type: 'damage', amount: 4, times: 2 }  hit it several times
//       { type: 'block', amount: 5 }             gain Block
//       { type: 'draw', amount: 2 }              draw cards
//       { type: 'energy', amount: 1 }            gain energy this turn
//       { type: 'apply', status: 'vulnerable', amount: 2 }  give the TARGET a status
//       { type: 'buff', status: 'strength', amount: 2 }     give YOURSELF a status
//
// Statuses: strength (+damage per hit), weak (deal 25% less),
//           vulnerable (take 50% more), tipsy (draw 1 fewer card next turn)
//
// Powers are used up for the rest of the fight once played.
//
//   special  - optional. 'throne' = one of Simba's special cards: each run,
//              Simba holds ONE of them (picked at random) in the throne room.

window.CARDS = {
  // ---------- Starting cards ----------
  strike: {
    name: 'Strike', cost: 1, type: 'attack', target: 'enemy',
    text: 'Deal 6 damage.',
    effects: [{ type: 'damage', amount: 6 }],
  },
  defend: {
    name: 'Defend', cost: 1, type: 'skill', target: 'self',
    text: 'Gain 5 Block.',
    effects: [{ type: 'block', amount: 5 }],
  },
  big_spoon: {
    name: 'Big Spoon', cost: 2, type: 'attack', target: 'enemy',
    text: 'Deal 8 damage. Apply 2 Vulnerable.',
    flavour: 'Nobody escapes the big spoon.',
    effects: [
      { type: 'damage', amount: 8 },
      { type: 'apply', status: 'vulnerable', amount: 2 },
    ],
  },

  // ---------- Reward cards (placeholders, rename freely) ----------
  double_crimp: {
    name: 'Double Crimp', cost: 1, type: 'attack', target: 'enemy',
    text: 'Deal 4 damage twice.',
    effects: [{ type: 'damage', amount: 4, times: 2 }],
  },
  group_hug: {
    name: 'Group Hug', cost: 1, type: 'attack', target: 'all',
    text: 'Deal 5 damage to ALL enemies.',
    flavour: 'Aggressively affectionate.',
    effects: [{ type: 'damage', amount: 5 }],
  },
  second_coffee: {
    name: 'Second Coffee', cost: 0, type: 'skill', target: 'self',
    text: 'Draw 2 cards.',
    effects: [{ type: 'draw', amount: 2 }],
  },
  pep_talk: {
    name: 'Pep Talk', cost: 1, type: 'power', target: 'self',
    text: 'Gain 2 Strength.',
    flavour: "You've got this, babe.",
    effects: [{ type: 'buff', status: 'strength', amount: 2 }],
  },

  // ---------- Simba's special cards (placeholders, rename freely) ----------
  // TODO(content): real special cards.
  zoomies: {
    name: 'Midnight Zoomies', cost: 1, type: 'attack', target: 'enemy', special: 'throne',
    text: 'Deal 4 damage 3 times.',
    flavour: '3 a.m. is the best time to run.',
    effects: [{ type: 'damage', amount: 4, times: 3 }],
  },
  cat_nap: {
    name: 'Cat Nap', cost: 1, type: 'skill', target: 'self', special: 'throne',
    text: 'Gain 12 Block. Draw 1 card.',
    flavour: 'Do not disturb.',
    effects: [{ type: 'block', amount: 12 }, { type: 'draw', amount: 1 }],
  },
  royal_purr: {
    name: 'Royal Purr', cost: 1, type: 'power', target: 'self', special: 'throne',
    text: 'Gain 3 Strength.',
    flavour: 'His Majesty approves.',
    effects: [{ type: 'buff', status: 'strength', amount: 3 }],
  },

  // ---------- Status cards (enemies put these in your deck) ----------
  burn: {
    name: 'Burn', cost: null, type: 'status', target: 'self',
    unplayable: true, endOfTurnDamage: 2,
    text: 'Unplayable. If this is in your hand at end of turn, take 2 damage.',
    effects: [],
  },
};
