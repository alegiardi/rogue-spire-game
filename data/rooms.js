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
//   image      - the room's background art in the art/ folder.
//                Make it 960 x 540 pixels. If the file is missing, the game
//                shows a plain coloured floor with the room's name instead.
//   encounter  - (fight and boss rooms) which fight starts here.
//                Use an id from ENCOUNTERS in data/enemies.js.
//   rank       - (fight rooms) difficulty, 1 = easiest. Rank 1 is placed
//                closest to the start, the highest rank furthest away.
//   dropsKey   - (fight rooms) true = beating this room gives Max the key
//                that opens the throne room.
//   secret     - (secret rooms) 'angel' or 'devil': which kind of secret room.

window.ROOMS = {
  start: {
    name: 'The Basement', type: 'start', image: 'room_start.png',
  },

  // ---------- fights, easiest (rank 1) to hardest (rank 5) ----------
  living_room: {
    name: 'Living Room', type: 'fight', image: 'room_living.png',
    encounter: 'living_room', rank: 1,
  },
  bedroom: {
    name: 'Bedroom', type: 'fight', image: 'room_bedroom.png',
    encounter: 'bedroom', rank: 2,
    dropsKey: true,   // the Cover Thief drops the throne room key
  },
  climbing_wall: {
    name: 'Climbing Wall', type: 'fight', image: 'room_climbing.png',
    encounter: 'climbing_wall', rank: 3,
  },
  restaurant: {
    name: 'Restaurant', type: 'fight', image: 'room_restaurant.png',
    encounter: 'restaurant', rank: 4,
  },
  camping: {
    name: 'Camping', type: 'fight', image: 'room_camping.png',
    encounter: 'camping', rank: 5,
  },

  // ---------- special rooms ----------
  throne: {
    name: 'Throne Room', type: 'throne', image: 'room_throne.png',
  },
  boss: {
    name: 'Boss Room', type: 'boss', image: 'room_boss.png',
    encounter: 'boss',
  },

  // ---------- secret rooms (hidden until bombed open) ----------
  angel: {
    name: 'Angel Room', type: 'secret', image: 'room_angel.png', secret: 'angel',
  },
  devil: {
    name: 'Devil Room', type: 'secret', image: 'room_devil.png', secret: 'devil',
  },
};
