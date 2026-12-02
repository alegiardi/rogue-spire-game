// =============================================================
// EXPLORE: walking around the floor, Isaac-style (the explore scene).
// =============================================================
// What's on screen is ONE room, 960 x 540 pixels: a floor with a 60 px wall
// around it. Doors are gaps in the middle of a wall. Walk through an open
// door and you're in the next room.
//
// Two game-programming ideas are used here:
//
// 1. The GAME LOOP. Instead of moving Max once per key press, we ask the
//    browser to call `frame()` before every screen refresh (about 60 times a
//    second) with requestAnimationFrame. Each frame we look at which keys are
//    HELD DOWN right now and move Max a little. That's why movement is smooth
//    and why holding two keys moves diagonally.
//
// 2. DELTA TIME. Frames don't arrive at a perfectly steady rate (and some
//    screens refresh 120 times a second). So we measure how many seconds
//    passed since the last frame (`dt`, e.g. 0.016) and move
//    speed x dt pixels. Max then walks at the same speed on every computer.
//
// Collision is kept simple: Max is a small box, and he may stand anywhere
// inside the floor rectangle or inside the corridor of an OPEN doorway.
// If a move would put him somewhere else, we try moving only sideways or only
// up/down (so he slides along walls instead of sticking to them).

const Explore = (() => {
  // ---------- room size and feel (tweak freely) ----------
  const W = 960, H = 540;     // room size in pixels: make room art this size
  const WALL = 60;            // wall thickness
  const DOOR = 120;           // width of a doorway gap
  const R = 18;               // half of Max's collision box (he's 36 x 36)
  const SPEED = 280;          // walking speed in pixels per second

  // The 4 doorway spots: the middle of each wall.
  const DOOR_POS = {
    up:    { x: W / 2, y: 0 },
    down:  { x: W / 2, y: H },
    left:  { x: 0,     y: H / 2 },
    right: { x: W,     y: H / 2 },
  };
  // Where Max appears when he comes in through a door on that side.
  const ENTRY_POS = {
    up:    { x: W / 2,          y: WALL + R + 12 },
    down:  { x: W / 2,          y: H - WALL - R - 12 },
    left:  { x: WALL + R + 12,  y: H / 2 },
    right: { x: W - WALL - R - 12, y: H / 2 },
  };

  const MOVE_KEYS = {
    arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
    arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
  };

  const root = Game.addScene('explore', { enter, exit, onKeyDown, onKeyUp });

  let held = new Set();       // directions whose key is held down right now
  let player = { x: W / 2, y: H / 2 };
  let frameId = null;         // the requestAnimationFrame we're waiting on
  let lastTime = 0;
  let frozen = false;         // true = ignore movement (e.g. during a transition)
  let els = {};               // the room's elements we update every frame

  const run = () => Game.run;
  const currentRoom = () => run().map.rooms[run().currentRoomId];

  // ---------- entering / leaving the scene ----------
  // params.newRun: put Max in the middle of the start room.
  // Otherwise we come back to where Max was (e.g. after a fight).
  function enter(params) {
    if (params.newRun) {
      player = { x: W / 2, y: H / 2 };
      if (!run().visited) run().visited = [];
      markVisited(run().currentRoomId);
    }
    held.clear();
    frozen = false;
    renderRoom();
    lastTime = performance.now();
    frameId = requestAnimationFrame(frame);
    window.addEventListener('resize', fitToScreen);
  }

  function exit() {
    cancelAnimationFrame(frameId);   // stop the loop while another scene is showing
    frameId = null;
    held.clear();
    window.removeEventListener('resize', fitToScreen);
  }

  // ---------- keyboard ----------
  function onKeyDown(e) {
    const dir = MOVE_KEYS[e.key.toLowerCase()];
    if (dir) { held.add(dir); e.preventDefault(); }   // preventDefault: arrows won't scroll the page
  }
  function onKeyUp(e) {
    const dir = MOVE_KEYS[e.key.toLowerCase()];
    if (dir) held.delete(dir);
  }
  // If the window loses focus we never get the keyup, so forget held keys.
  window.addEventListener('blur', () => held.clear());

  // ---------- the game loop ----------
  function frame(now) {
    // dt = seconds since the last frame. Capped, so a long pause (e.g. the
    // tab was in the background) doesn't make Max teleport through a wall.
    const dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    update(dt);
    draw();
    if (frameId !== null) frameId = requestAnimationFrame(frame);
  }

  function update(dt) {
    if (frozen) return;
    // Turn held keys into a direction, e.g. up + right = (1, -1).
    let dx = 0, dy = 0;
    if (held.has('left')) dx -= 1;
    if (held.has('right')) dx += 1;
    if (held.has('up')) dy -= 1;
    if (held.has('down')) dy += 1;
    if (dx === 0 && dy === 0) return;

    // Normalise: without this, diagonal movement would be ~41% faster
    // (the diagonal of a 1x1 square is 1.41 long).
    const len = Math.hypot(dx, dy);
    const step = SPEED * dt;
    const nx = player.x + (dx / len) * step;
    const ny = player.y + (dy / len) * step;

    // Try the full move, then only-x, then only-y (sliding along walls).
    if (canStand(nx, ny)) { player.x = nx; player.y = ny; }
    else if (canStand(nx, player.y)) player.x = nx;
    else if (canStand(player.x, ny)) player.y = ny;

    // Past the edge of the room? Then Max walked through a doorway.
    if (player.y < 0) return goThroughDoor('up');
    if (player.y > H) return goThroughDoor('down');
    if (player.x < 0) return goThroughDoor('left');
    if (player.x > W) return goThroughDoor('right');
    // Also bumping while partly blocked counts (e.g. pressing into a locked door at an angle)
    if (!canStand(player.x + dx * 4, player.y + dy * 4)) bumpedInto(dx, dy);
  }

  // ---------- collision ----------
  // Can Max's centre be at (x, y)? Yes if inside the floor, or inside the
  // corridor of a doorway Max can pass through.
  function canStand(x, y) {
    const onFloor = x >= WALL + R && x <= W - WALL - R && y >= WALL + R && y <= H - WALL - R;
    if (onFloor) return true;
    for (const door of currentRoom().doors) {
      if (!passable(doorState(currentRoom(), door))) continue;
      if (insideCorridor(door.dir, x, y)) return true;
    }
    return false;
  }

  // The corridor of a doorway: as wide as the gap (minus Max's size), from
  // the floor's edge out past the room's edge (so he can walk out).
  function insideCorridor(dir, x, y) {
    const half = DOOR / 2 - R;
    const OUT = 40;   // how far past the edge the corridor goes
    switch (dir) {
      case 'up':    return Math.abs(x - W / 2) <= half && y >= -OUT && y <= WALL + R;
      case 'down':  return Math.abs(x - W / 2) <= half && y <= H + OUT && y >= H - WALL - R;
      case 'left':  return Math.abs(y - H / 2) <= half && x >= -OUT && x <= WALL + R;
      case 'right': return Math.abs(y - H / 2) <= half && x <= W + OUT && x >= W - WALL - R;
    }
    return false;
  }

  // Max pushed into something. If it's a locked door, say why it won't open.
  function bumpedInto(dx, dy) {
    const room = currentRoom();
    for (const door of room.doors) {
      const state = doorState(room, door);
      if (state !== 'locked') continue;
      const pushing = { up: dy < 0, down: dy > 0, left: dx < 0, right: dx > 0 }[door.dir];
      const near = Math.hypot(player.x - DOOR_POS[door.dir].x, player.y - DOOR_POS[door.dir].y) < WALL + R + 20;
      if (pushing && near) onLockedDoor(door);
    }
  }

  // TODO(step 4): keys and the boss door. For now locked doors just say so.
  function onLockedDoor(door) {
    showMessage(door.kind === 'locked_key' ? 'Locked: you need a key' : 'Defeat every room first');
  }

  // ---------- doors ----------
  // What a door looks like / does right now:
  //   'open'     you can walk through
  //   'locked'   shows a lock, blocks you
  //   'hidden'   a secret door not found yet: looks like a cracked wall
  //   'revealed' a secret door that was bombed open: you can walk through
  function doorState(room, door) {
    const r = run();
    switch (door.kind) {
      case 'normal': return 'open';
      case 'locked_key': return (r.unlocked || []).includes(door.to) ? 'open' : 'locked';
      case 'locked_boss': return allFightsCleared() ? 'open' : 'locked';
      case 'secret': {
        const secretId = room.type === 'secret' ? room.id : door.to;
        return (r.revealedSecrets || []).includes(secretId) ? 'revealed' : 'hidden';
      }
    }
    return 'locked';
  }
  // A revealed secret door is walkable too.
  const passable = (state) => state === 'open' || state === 'revealed';

  function allFightsCleared() {
    return Object.keys(ROOMS)
      .filter((id) => ROOMS[id].type === 'fight')
      .every((id) => run().clearedRooms.includes(id));
  }

  function goThroughDoor(dir) {
    const door = currentRoom().doors.find((d) => d.dir === dir);
    if (!door) return;   // can't happen: canStand only lets Max out through doors
    enterRoom(door.to, Floor.OPPOSITE[dir]);
  }

  // Switch to another room. `fromDir` = the wall Max comes in through.
  function enterRoom(roomId, fromDir) {
    run().currentRoomId = roomId;
    markVisited(roomId);
    player = { ...ENTRY_POS[fromDir] };
    held.clear();          // stop walking, so you don't walk straight back out
    renderRoom();
    fadeIn();
  }

  function markVisited(roomId) {
    if (!run().visited.includes(roomId)) run().visited.push(roomId);
  }

  // ---------- drawing ----------
  // The room is drawn once with innerHTML when you enter it. During the game
  // loop we only move Max's element (much cheaper than redrawing the room).
  function renderRoom() {
    const room = currentRoom();
    const def = ROOMS[room.id];
    const art = artStatus(def.image);
    root.innerHTML = `
      <div class="room-wrap">
        <div class="room type-${room.type} ${art === 'ok' ? 'has-art' : ''}"
             style="${art === 'ok' ? `background-image:url('art/${def.image}')` : ''}">
          <div class="room-floor">${art === 'ok' ? '' : `<div class="room-name">${def.name}</div>`}</div>
          ${room.doors.map((d) => doorHtml(room, d)).join('')}
          <div class="sprite max">🧑</div>
          <div class="message"></div>
          <div class="fade"></div>
        </div>
      </div>`;
    els = {
      wrap: root.querySelector('.room-wrap'),
      room: root.querySelector('.room'),
      max: root.querySelector('.max'),
      message: root.querySelector('.message'),
      fade: root.querySelector('.fade'),
    };
    fitToScreen();
    draw();
  }

  function doorHtml(room, door) {
    const state = doorState(room, door);
    if (state === 'hidden') return `<div class="crack crack-${door.dir}"></div>`;
    const icon = state === 'locked' ? (door.kind === 'locked_boss' ? '💀' : '🔒') : '';
    return `<div class="door door-${door.dir} door-${state}">${icon}</div>`;
  }

  // Called every frame: put Max where he is. translate() is the cheapest way
  // to move an element (the browser doesn't have to re-layout the page).
  function draw() {
    if (!els.max) return;
    els.max.style.transform = `translate(${player.x}px, ${player.y}px)`;
  }

  // Shrink the room if the window is too small for 960 x 540.
  // CSS `zoom` scales it while our pixel numbers stay the same.
  function fitToScreen() {
    if (!els.wrap) return;
    const scale = Math.min(1, els.wrap.clientWidth / W, els.wrap.clientHeight / H);
    els.room.style.zoom = scale;
  }

  // A quick fade from black when entering a room.
  function fadeIn() {
    els.fade.classList.add('on');
    els.fade.offsetWidth;            // makes the browser notice the change, so it animates
    els.fade.classList.remove('on');
  }

  let messageTimer = null;
  let lastMessage = { text: '', time: 0 };
  function showMessage(text) {
    const now = performance.now();
    if (text === lastMessage.text && now - lastMessage.time < 1200) return;   // don't spam
    lastMessage = { text, time: now };
    els.message.textContent = text;
    els.message.classList.add('show');
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => els.message && els.message.classList.remove('show'), 1600);
  }

  // ---------- room art ----------
  // We check once whether art/<file> exists. Until it's loaded (or if it's
  // missing) the room is a plain coloured floor with its name on it.
  const artCache = {};   // file -> 'loading' | 'ok' | 'missing'
  function artStatus(file) {
    if (!file) return 'missing';
    if (!artCache[file]) {
      artCache[file] = 'loading';
      const img = new Image();
      img.onload = () => { artCache[file] = 'ok'; if (ROOMS[run().currentRoomId].image === file) renderRoom(); };
      img.onerror = () => { artCache[file] = 'missing'; };
      img.src = `art/${file}`;
    }
    return artCache[file];
  }

  return { W, H, passable };
})();
