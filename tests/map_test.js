// Headless map test: builds 10,000 floors and checks every rule in the brief.
// Run from the project folder: node tests/map_test.js   (must print problems: 0)
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = path.join(__dirname, '..');
global.window = global;
for (const f of ['data/rooms.js', 'data/enemies.js', 'map.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(dir, f), 'utf8') + (f === 'map.js' ? '\nglobalThis.Floor = Floor;' : ''), { filename: f });
}

const SEEDS = 10000;
let problems = 0;
const failures = {};
function fail(seed, msg) {
  problems++;
  failures[msg] = (failures[msg] || 0) + 1;
  if (failures[msg] <= 3) console.log(`seed ${seed}: ${msg}`);
}

// Data checks (once): every fight/boss room points at a real encounter.
for (const [id, r] of Object.entries(ROOMS)) {
  if ((r.type === 'fight' || r.type === 'boss') && !ENCOUNTERS[r.encounter]) {
    console.log(`room ${id}: unknown encounter "${r.encounter}"`); problems++;
  }
}

const stats = { attempts: 0, maxAttempts: 0, throneDist: {}, bossDist: {}, secretNextTo: {} };

for (let seed = 1; seed <= SEEDS; seed++) {
  let map;
  try { map = Floor.generate(seed); } catch (e) { fail(seed, 'generation failed: ' + e.message); continue; }
  stats.attempts += map.attempts;
  stats.maxAttempts = Math.max(stats.maxAttempts, map.attempts);

  const rooms = map.rooms;
  const ids = Object.keys(rooms);
  const byType = (t) => Object.values(rooms).filter((r) => r.type === t);

  // Same set of rooms every time
  if (ids.length !== Object.keys(ROOMS).length || !Object.keys(ROOMS).every((id) => rooms[id])) fail(seed, 'wrong set of rooms');

  // Same deterministic result for the same seed
  if (seed <= 200 && JSON.stringify(Floor.generate(seed)) !== JSON.stringify(map)) fail(seed, 'same seed gave a different map');

  // Grid: inside bounds, one room per cell
  const cells = new Set();
  for (const r of Object.values(rooms)) {
    if (r.x < 0 || r.y < 0 || r.x >= map.size || r.y >= map.size) fail(seed, 'room outside grid');
    if (cells.has(`${r.x},${r.y}`)) fail(seed, 'two rooms in one cell');
    cells.add(`${r.x},${r.y}`);
  }
  const start = rooms.start;
  if (start.x !== 4 || start.y !== 4 || start.distance !== 0) fail(seed, 'start not in the centre');

  // Doors: point at the actual neighbour, match on both sides, right kinds
  for (const r of Object.values(rooms)) {
    for (const d of r.doors) {
      const t = rooms[d.to];
      const [dx, dy] = Floor.DIRS[d.dir];
      if (!t || t.x !== r.x + dx || t.y !== r.y + dy) { fail(seed, 'door points at wrong cell'); continue; }
      const back = t.doors.find((b) => b.to === r.id);
      if (!back || back.dir !== Floor.OPPOSITE[d.dir]) fail(seed, 'door has no matching door back');
      const expected = r.type === 'secret' || t.type === 'secret' ? 'secret'
        : t.type === 'throne' ? 'locked_key' : t.type === 'boss' ? 'locked_boss' : 'normal';
      if (d.kind !== expected) fail(seed, `door ${r.id}->${t.id} is ${d.kind}, expected ${expected}`);
    }
    if (new Set(r.doors.map((d) => d.dir)).size !== r.doors.length) fail(seed, 'two doors in one wall');
  }
  // Every pair of touching visible rooms has a door (no hidden visible connections)
  const visible = Object.values(rooms).filter((r) => r.type !== 'secret');
  for (const a of visible) for (const b of visible) {
    if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1 && !a.doors.some((d) => d.to === b.id)) fail(seed, 'touching rooms without a door');
  }

  // Distances are real shortest walking distances (BFS over all doors)
  const dist = { start: 0 };
  const queue = ['start'];
  while (queue.length) {
    const id = queue.shift();
    for (const d of rooms[id].doors) if (!(d.to in dist)) { dist[d.to] = dist[id] + 1; queue.push(d.to); }
  }
  for (const id of ids) {
    if (!(id in dist)) fail(seed, `room ${id} unreachable`);
    else if (dist[id] !== rooms[id].distance) fail(seed, `room ${id} distance wrong`);
  }

  // Visible rooms form a tree: (rooms - 1) connections, so no loops
  const visibleLinks = visible.reduce((n, r) => n + r.doors.filter((d) => d.kind !== 'secret').length, 0) / 2;
  if (visibleLinks !== visible.length - 1) fail(seed, 'visible rooms are not a tree (loop found)');

  const visibleDoors = (r) => r.doors.filter((d) => d.kind !== 'secret').length;
  const deadEnds = visible.filter((r) => r.type !== 'start' && visibleDoors(r) === 1);

  // Boss: the furthest dead end, at least 3 away
  const boss = rooms.boss;
  if (visibleDoors(boss) !== 1) fail(seed, 'boss is not a dead end');
  if (boss.distance < 3) fail(seed, 'boss closer than 3');
  if (deadEnds.some((r) => r.distance > boss.distance)) fail(seed, 'boss is not the furthest dead end');

  // Throne: a dead end 1-2 steps away
  const throne = rooms.throne;
  if (visibleDoors(throne) !== 1) fail(seed, 'throne is not a dead end');
  if (throne.distance < 1 || throne.distance > 2) fail(seed, 'throne not 1-2 rooms from start');

  // Fights in rank order by distance
  const fights = byType('fight').sort((a, b) => ROOMS[a.id].rank - ROOMS[b.id].rank);
  for (let i = 1; i < fights.length; i++) {
    if (fights[i].distance < fights[i - 1].distance) fail(seed, 'fight ranks not ordered by distance');
  }

  // Locks are possible: the key room is reachable without going through throne or boss,
  // and so is every fight (needed to open the boss).
  const reach = new Set(['start']);
  const q2 = ['start'];
  while (q2.length) {
    const id = q2.shift();
    for (const d of rooms[id].doors) {
      if (d.kind === 'secret' || d.kind === 'locked_key' || d.kind === 'locked_boss') continue;
      if (!reach.has(d.to)) { reach.add(d.to); q2.push(d.to); }
    }
  }
  const keyRoom = Object.keys(ROOMS).find((id) => ROOMS[id].dropsKey);
  if (!reach.has(keyRoom)) fail(seed, 'key room needs a locked door');
  for (const f of fights) if (!reach.has(f.id)) fail(seed, `fight ${f.id} needs a locked door`);

  // Secret rooms
  const secrets = byType('secret');
  if (secrets.length !== 2) fail(seed, 'not 2 secret rooms');
  const touches = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  for (const s of secrets) {
    if (s.doors.length !== 1) fail(seed, 'secret room does not have exactly 1 door');
    if (touches(s, start)) fail(seed, 'secret room next to start');
    if (touches(s, boss)) fail(seed, 'secret room next to boss');
    if (rooms[s.doors[0].to].type === 'secret') fail(seed, 'secret room connects to secret room');
    const via = rooms[s.doors[0].to].type;
    stats.secretNextTo[via] = (stats.secretNextTo[via] || 0) + 1;
  }
  if (secrets.length === 2 && touches(secrets[0], secrets[1])) fail(seed, 'secret rooms next to each other');

  stats.throneDist[throne.distance] = (stats.throneDist[throne.distance] || 0) + 1;
  stats.bossDist[boss.distance] = (stats.bossDist[boss.distance] || 0) + 1;
}

console.log('Example floor (seed 1):\n' + Floor.toText(Floor.generate(1)));
console.log({
  seeds: SEEDS,
  avgAttempts: (stats.attempts / SEEDS).toFixed(2),
  maxAttempts: stats.maxAttempts,
  throneDistance: stats.throneDist,
  bossDistance: stats.bossDist,
  secretsReachedFrom: stats.secretNextTo,
}, 'problems:', problems);
