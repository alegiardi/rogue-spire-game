// =============================================================
// PLAYER SETTINGS  (safe to edit)
// =============================================================
// Behind the scenes health is HP, like Slay the Spire.
// On screen it is drawn as Isaac-style hearts: 1 heart = hpPerHeart HP.

window.PLAYER = {
  maxHp: 50,          // 50 HP = 5 hearts
  hpPerHeart: 10,     // how much HP one heart is worth
  startingSoulHp: 0,  // blue "soul hearts": lost before red hearts
  energyPerTurn: 3,
  handSize: 5,        // cards drawn at the start of each turn
  maxHandSize: 10,    // extra draws are skipped past this
  hitbox: { width: 170, height: 236 }, // where Defend & other self cards are dropped (fits Max's picture)

  // Max's picture, used when walking around and in fights.
  // If the file is missing, a 🧑 emoji is shown instead.
  image: 'art/characters/max_wizard.png',
  imageScale: 2,      // size when walking around: pixel art is drawn this many
                      // times bigger. Whole numbers (1, 2, 3) keep the pixels crisp.
  fightImageScale: 4, // size in card fights (bigger, like Slay the Spire)
  startingBombs: 3,   // bombs Max starts each run with (they open secret rooms)
  bombDamage: 10,     // HP Max loses if he's caught in a bomb's blast (10 = 1 heart)
  bombBlastRadius: 90, // how close (in pixels) Max must be to a bomb to get hurt

  // Debug mode for testing: shows test tools on screen.
  // You can also turn it on without editing this file by opening index.html?debug
  DEBUG: false,
};

// The deck Max starts the run with. Use card ids from data/cards.js.
// Tip: to try a new card quickly, add its id here and refresh.
window.STARTING_DECK = [
  'strike', 'strike', 'strike', 'strike',
  'defend', 'defend', 'defend', 'defend',
  'big_spoon',
];
