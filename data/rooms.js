// =============================================================
// ROOMS  (safe to edit)
// =============================================================
// Every room on the floor. Each run the layout is random, but the floor
// always has exactly these rooms. map.js decides where each one goes.
//
// Each room has:
//   name       - shown on screen (e.g. on the plain floor when there's no art yet)
//   type       - what kind of room it is. map.js places rooms by type:
//       'start'  where every run begins. Safe, no fight. (exactly 1)
//       'fight'  a card fight. Placed by `rank` (see below).
//       'throne' Simba's room. Always 1-2 rooms from the start, behind a
//                locked door that needs a key. (exactly 1)
//       'boss'   the final fight. The dead end furthest from the start, behind
//                a door that opens once every fight room is cleared. (exactly 1)
//       'secret' hidden room, found by bombing a cracked wall. (exactly 2)
//   fightImage - (fight and boss rooms) the personalised background shown
//                BEHIND THE CARD FIGHT, in the art/ folder. About 960 x 540;
//                it's stretched to fill the screen. If the file is missing,
//                the fight has a plain dark background.
//   image      - optional: a different walking-around background, only for this
//                room (960 x 540). Leave it out to use ROOM_IMAGE (below).
//   tint       - optional: a colour laid over the background, so rooms sharing
//                the same picture look different.
//   tintStrength - how strong the tint is, 0 (none) to 1 (full). Default 0.6
//   prop       - optional: one piece of furniture:
//                { image, x, y, scale }. x, y = where the middle of its bottom
//                edge stands (the room is 960 wide, 540 high; the middle is 480, 270).
//                Add inFront: true to put it in front of the character (like a desk).
//   doorArt    - optional: a special doorway for this room: { locked, open }.
//                Draw it as if it's in the TOP wall, 68 x 30 pixels (shown at
//                double size); the game turns it for the other walls.
//                Without it, the room uses the normal doors (DOOR_ART, below).
//   character  - (throne and secret rooms) who lives here:
//                { name, image, emoji, x, y, scale }. Same x, y as props.
//                With no image (or a missing file) the emoji is shown.
//   encounter  - (fight and boss rooms) which fight starts here.
//                Use an id from ENCOUNTERS in data/enemies.js.
//   rank       - (fight rooms) difficulty, 1 = easiest. Rank 1 is placed
//                closest to the start, the highest rank furthest away.
//   dropsKey   - (fight rooms) true = beating this room gives Max the key
//                that opens the throne room.
//   secret     - (secret rooms) 'angel' or 'devil': which kind of secret room.

// The background for EVERY room Max walks around in (a file in art/).
window.ROOM_IMAGE = 'room_base.png';

// The normal doors, used everywhere a room doesn't have its own `doorArt`.
// They sit under the room's tint, so they take on the room's colour.
// Same rules as doorArt: 68 x 30 pixels, drawn as if in the TOP wall.
window.DOOR_ART = {
  open:   'doors/door_open.png',
  locked: 'doors/door_boss_locked.png',   // the boss door, until every fight is won
  secret: 'doors/door_secret.png',        // the hole a bomb makes in a cracked wall
};

window.ROOMS = {
  start: {
    name: 'The Basement', type: 'start',
  },

  // ---------- fights, easiest (rank 1) to hardest (rank 5) ----------
  living_room: {
    name: 'Living Room', type: 'fight', fightImage: 'room_living.png',
    encounter: 'living_room', rank: 1,
  },
  bedroom: {
    name: 'Bedroom', type: 'fight', fightImage: 'room_bedroom.png',
    encounter: 'bedroom', rank: 2,
    dropsKey: true,   // the Cover Thief drops the throne room key
  },
  climbing_wall: {
    name: 'Climbing Wall', type: 'fight', fightImage: 'room_climbing.png',
    encounter: 'climbing_wall', rank: 3,
  },
  restaurant: {
    name: 'Restaurant', type: 'fight', fightImage: 'room_restaurant.png',
    encounter: 'restaurant', rank: 4,
  },
  camping: {
    name: 'Camping', type: 'fight', fightImage: 'room_camping.png',
    encounter: 'camping', rank: 5,
  },

  // ---------- special rooms ----------
  throne: {
    name: 'Throne Room', type: 'throne',
    tint: '#e0a030', tintStrength: 0.5,   // gold
    doorArt: { locked: 'doors/throne_locked.png', open: 'doors/throne_open.png' },
    prop: { image: 'props/throne.png', x: 480, y: 370, scale: 1.5 },
    character: { name: 'Simba', image: 'characters/simba.png', emoji: '🐱', x: 480, y: 338, scale: 1.5 },
  },
  boss: {
    name: 'Boss Room', type: 'boss', fightImage: 'room_boss.png',
    encounter: 'boss',
  },

  // ---------- secret rooms (hidden until bombed open) ----------
  angel: {
    name: 'Angel Room', type: 'secret', secret: 'angel',
    tint: '#8cc4ff', tintStrength: 0.4,   // pale blue
    prop: { image: 'props/lucky_arch.png', x: 480, y: 290, scale: 2 },   // clovers: his good luck
    // To use your own picture, add e.g. image: 'characters/angel.png'
    character: { name: 'Alessia', emoji: '😇', x: 480, y: 270, scale: 2 },
  },
  devil: {
    name: 'Devil Room', type: 'secret', secret: 'devil',
    tint: '#d02020', tintStrength: 0.4,   // red
    prop: { image: 'props/bargain_desk.png', x: 480, y: 340, scale: 1.5, inFront: true },   // sign here...
    character: { name: 'The devil', image: 'characters/devil.png', emoji: '😈', x: 480, y: 282, scale: 1.5 },
  },
};
