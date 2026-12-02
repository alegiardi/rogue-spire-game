// =============================================================
// MAP: builds a random floor (pure logic, no screen code).
// =============================================================
// The floor is a grid of cells (9 x 9). Each room takes one cell, and rooms
// next to each other are joined by a door. Like engine.js, this file never
// touches the page, so tests/map_test.js can run it in Node.
//
// How a floor is built (the same idea The Binding of Isaac uses):
//   1. Put the start room in the middle of the grid.
//   2. Again and again: pick a random room we already have, pick a random
//      direction, and add a new room there, BUT only if that new cell would
//      touch exactly ONE existing room. That rule stops rooms clumping into
//      blobs or loops, so the floor grows branching corridors with dead ends.
//   3. Give the rooms their jobs: the boss goes in the dead end furthest from
//      the start, the throne in a dead end 1-2 steps away, and the fights by
//      distance (easiest nearest).
//   4. Tuck the 2 secret rooms into empty cells next to the floor.
//   If a layout breaks a rule (e.g. no dead end is close enough for the
//   throne), we throw it away and try again. That's normal and fast.
//
// "Seeded" randomness: instead of Math.random(), we use a tiny random number
// generator that starts from a number (the seed). The same seed always gives
// the same floor, so a run can be replayed (handy for testing a bug).
//
// What Floor.generate(seed) returns:
//   {
//     seed, attempts,         attempts = how many layouts were tried
//     size: 9,
//     rooms: {
//       living_room: { id, type, x, y, distance, doors: [ { dir, to, kind } ] },
//       ...
//     }
//   }
//   distance = steps from the start room (start = 0)
//   dir      = 'up' | 'down' | 'left' | 'right' (which wall the door is in)
//   to       = id of the room on the other side
//   kind     = 'normal'
//            | 'locked_key'   (the door INTO the throne room: needs a key)
//            | 'locked_boss'  (the door INTO the boss room: needs every fight cleared)
//            | 'secret'       (hidden until bombed; both sides of a secret room's door)

const Floor = (() => {
  const SIZE = 9;
  const MAX_ATTEMPTS = 500;
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

  // ---------- seeded random numbers ----------
  // mulberry32: a small, well-known generator. Each call returns a number
  // from 0 (included) to 1 (not included), just like Math.random().
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
  function shuffle(rng, arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  const key = (x, y) => `${x},${y}`;
  const inGrid = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE;
  function neighbourCells(x, y) {
    return Object.entries(DIRS)
      .map(([dir, [dx, dy]]) => ({ dir, x: x + dx, y: y + dy }))
      .filter((c) => inGrid(c.x, c.y));
  }

  // ---------- reading data/rooms.js ----------
  function roomsByType() {
    const all = Object.entries(ROOMS).map(([id, r]) => ({ id, ...r }));
    const ofType = (t) => all.filter((r) => r.type === t);
    const one = (t) => {
      const list = ofType(t);
      if (list.length !== 1) throw new Error(`There must be exactly 1 room with type '${t}' (found ${list.length}). Check data/rooms.js`);
      return list[0];
    };
    const fights = ofType('fight').sort((a, b) => a.rank - b.rank);
    if (fights.some((r) => typeof r.rank !== 'number')) throw new Error('Every fight room needs a rank number. Check data/rooms.js');
    const secrets = ofType('secret');
    if (secrets.length !== 2) throw new Error(`There must be exactly 2 secret rooms (found ${secrets.length}). Check data/rooms.js`);
    for (const r of all) {
      if (!['start', 'fight', 'throne', 'boss', 'secret'].includes(r.type)) {
        throw new Error(`Room "${r.id}" has unknown type '${r.type}'. Check data/rooms.js`);
      }
    }
    return { start: one('start'), throne: one('throne'), boss: one('boss'), fights, secrets };
  }

  // ---------- one attempt at a layout (returns null if it breaks a rule) ----------
  function tryGenerate(rng, data) {
    const visibleCount = 3 + data.fights.length;   // start + throne + boss + fights
    const mid = Math.floor(SIZE / 2);
    const cells = new Map();                      // "x,y" -> { x, y, distance }
    const list = [];
    const add = (x, y, distance) => { const c = { x, y, distance }; cells.set(key(x, y), c); list.push(c); return c; };
    const countNeighbours = (x, y) => neighbourCells(x, y).filter((n) => cells.has(key(n.x, n.y))).length;

    // Step 1 + 2: grow the floor.
    add(mid, mid, 0);
    for (let tries = 0; list.length < visibleCount && tries < 1000; tries++) {
      const from = pick(rng, list);
      const [dx, dy] = DIRS[pick(rng, Object.keys(DIRS))];
      const x = from.x + dx, y = from.y + dy;
      if (!inGrid(x, y) || cells.has(key(x, y))) continue;
      if (countNeighbours(x, y) !== 1) continue;   // the "no blobs, no loops" rule
      // Because the new room touches only `from`, the floor is a tree, and its
      // distance from the start is simply one more than `from`'s.
      add(x, y, from.distance + 1);
    }
    if (list.length < visibleCount) return null;

    // Step 3: give rooms their jobs.
    const start = list[0];
    const deadEnds = list.filter((c) => c !== start && countNeighbours(c.x, c.y) === 1);

    // Boss: the furthest dead end (ties broken at random), at least 3 steps away.
    const furthest = Math.max(...deadEnds.map((c) => c.distance));
    if (furthest < 3) return null;
    const bossCell = pick(rng, deadEnds.filter((c) => c.distance === furthest));

    // Throne: a dead end 1-2 steps from the start.
    const throneOptions = deadEnds.filter((c) => c !== bossCell && c.distance >= 1 && c.distance <= 2);
    if (throneOptions.length === 0) return null;
    const throneCell = pick(rng, throneOptions);

    // Fights: the rest, nearest first. Shuffling before sorting breaks ties at random.
    const fightCells = shuffle(rng, list.filter((c) => c !== start && c !== bossCell && c !== throneCell))
      .sort((a, b) => a.distance - b.distance);

    const placed = new Map();   // "x,y" -> room id
    placed.set(key(start.x, start.y), data.start.id);
    placed.set(key(bossCell.x, bossCell.y), data.boss.id);
    placed.set(key(throneCell.x, throneCell.y), data.throne.id);
    fightCells.forEach((c, i) => placed.set(key(c.x, c.y), data.fights[i].id));

    // Build the room objects with their doors.
    const rooms = {};
    for (const c of list) {
      const id = placed.get(key(c.x, c.y));
      rooms[id] = { id, type: ROOMS[id].type, x: c.x, y: c.y, distance: c.distance, doors: [] };
    }
    for (const room of Object.values(rooms)) {
      for (const n of neighbourCells(room.x, room.y)) {
        const to = placed.get(key(n.x, n.y));
        if (!to) continue;
        let kind = 'normal';
        if (to === data.throne.id) kind = 'locked_key';    // only the door going IN is locked
        if (to === data.boss.id) kind = 'locked_boss';
        room.doors.push({ dir: n.dir, to, kind });
      }
    }

    // Step 4: secret rooms. Candidates are empty cells touching the floor, but
    // not touching the start or boss room (so they're never trivially found
    // and never next to the end of the run).
    const touchesRoom = (x, y, id) => neighbourCells(x, y).some((n) => placed.get(key(n.x, n.y)) === id);
    const candidates = [];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (placed.has(key(x, y))) continue;
        if (countNeighbours(x, y) === 0) continue;
        if (touchesRoom(x, y, data.start.id) || touchesRoom(x, y, data.boss.id)) continue;
        candidates.push({ x, y });
      }
    }
    const shuffledSecrets = shuffle(rng, [...data.secrets]);   // which one is angel/devil: random
    const chosen = [];
    for (const secret of shuffledSecrets) {
      // must not touch a secret room already chosen
      const options = candidates.filter((c) => !chosen.some((s) => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) <= 1));
      if (options.length === 0) return null;
      const cell = pick(rng, options);
      chosen.push(cell);
      // Connect it to exactly one neighbouring room through a hidden door.
      const next = pick(rng, neighbourCells(cell.x, cell.y).filter((n) => placed.has(key(n.x, n.y))));
      const nextId = placed.get(key(next.x, next.y));
      rooms[secret.id] = {
        id: secret.id, type: 'secret', x: cell.x, y: cell.y,
        distance: rooms[nextId].distance + 1,
        doors: [{ dir: next.dir, to: nextId, kind: 'secret' }],
      };
      rooms[nextId].doors.push({ dir: OPPOSITE[next.dir], to: secret.id, kind: 'secret' });
    }

    return { size: SIZE, rooms };
  }

  // ---------- the public function ----------
  function generate(seed) {
    const data = roomsByType();
    const rng = mulberry32(seed);
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const map = tryGenerate(rng, data);
      if (map) return { seed, attempts: attempt, ...map };
    }
    throw new Error(`Couldn't build a floor for seed ${seed} after ${MAX_ATTEMPTS} tries (map.js)`);
  }

  // Which room is at grid cell (x, y)? Returns the room or undefined.
  function roomAt(map, x, y) {
    return Object.values(map.rooms).find((r) => r.x === x && r.y === y);
  }

  // A text picture of the floor, handy in the console: Floor.toText(Game.run.map)
  //   S start, 1-5 fights by rank, T throne, B boss, A angel, D devil
  function toText(map) {
    const letter = (r) => {
      const def = ROOMS[r.id];
      if (r.type === 'fight') return String(def.rank);
      if (r.type === 'secret') return def.secret === 'angel' ? 'A' : 'D';
      return { start: 'S', throne: 'T', boss: 'B' }[r.type];
    };
    let out = '';
    for (let y = 0; y < map.size; y++) {
      for (let x = 0; x < map.size; x++) {
        const r = roomAt(map, x, y);
        out += r ? letter(r) : '.';
      }
      out += '\n';
    }
    return out;
  }

  return { generate, roomAt, toText, mulberry32, DIRS, OPPOSITE };
})();
