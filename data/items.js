// =============================================================
// ITEMS  (safe to edit)
// =============================================================
// Passive items, like Isaac's items or Spire's relics: once Max has one, it
// works by itself for the rest of the run.
//
// Each item has:
//   name     - shown on screen
//   emoji    - its little icon, next to the bombs and keys
//   text     - what it does (keep it matching the effects!)
//   flavour  - optional funny line in italics
//   costHearts   - optional: how many red hearts Max loses FOR GOOD to get it
//   startOfFight - what happens at the start of every fight. A list of the same
//                  effects cards use (see data/cards.js), for example:
//       { type: 'buff', status: 'strength', amount: 2 }     Max starts with Strength
//       { type: 'block', amount: 5 }                        ...with Block (first turn)
//       { type: 'draw', amount: 1 }                         ...with an extra card (first turn)
//       { type: 'energy', amount: 1 }                       ...with extra energy (first turn)
//       { type: 'apply', status: 'weak', amount: 1 }        every ENEMY starts with it

window.ITEMS = {
  chained_bargain: {
    name: 'The Chained Bargain', emoji: '⛓️',
    text: 'Start every fight with 2 Strength.',
    flavour: 'Everyone pays. You just get to pay first.',
    costHearts: 1,
    startOfFight: [{ type: 'buff', status: 'strength', amount: 2 }],
  },
};

// The devil's offer: what's written on his contract.
window.DEVIL_DEAL = {
  item: 'chained_bargain',           // which item he sells (an id from above)
  accept: 'Sign it',
  decline: 'Walk away',
  signed: 'Signed. No refunds.',     // shown right after signing
  after: 'A deal is a deal.',        // shown if Max comes back to him later
  tooPoor: "You don't have enough hearts to pay.",
};
