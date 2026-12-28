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
  const W = 960,
    H = 540; // room size in pixels: make room art this size
  const WALL = 60; // wall thickness
  const DOOR = 120; // width of a doorway gap
  const R = 18; // half of Max's collision box (he's 36 x 36)
  const SPEED = 280; // walking speed in pixels per second
  const BOMB_FUSE = 1; // seconds from dropping a bomb to the bang
  const BOMB_REACH = 120; // a bang this close (px) to a cracked wall opens it
  const BOMB_GAP = 45; // how far from Max (px) a bomb is dropped, in the direction he faces
  const BOMB_EDGE = 16; // bombs are kept at least this far from the walls

  // The 4 doorway spots: the middle of each wall.
  const DOOR_POS = {
    up: { x: W / 2, y: 0 },
    down: { x: W / 2, y: H },
    left: { x: 0, y: H / 2 },
    right: { x: W, y: H / 2 },
  };
  // Where Max appears when he comes in through a door on that side.
  const ENTRY_POS = {
    up: { x: W / 2, y: WALL + R + 12 },
    down: { x: W / 2, y: H - WALL - R - 12 },
    left: { x: WALL + R + 12, y: H / 2 },
    right: { x: W - WALL - R - 12, y: H / 2 },
  };

  const MOVE_KEYS = {
    arrowup: "up",
    w: "up",
    arrowdown: "down",
    s: "down",
    arrowleft: "left",
    a: "left",
    arrowright: "right",
    d: "right",
  };

  const root = Game.addScene("explore", { enter, exit, onKeyDown, onKeyUp });

  let held = new Set(); // directions whose key is held down right now
  let player = { x: W / 2, y: H / 2 };
  let facing = { x: 0, y: 1 }; // the direction Max last walked (starts facing down)
  let frameId = null; // the requestAnimationFrame we're waiting on
  let lastTime = 0;
  let dealOpen = false; // true = the devil's contract is on screen
  let frozen = false; // true = ignore movement (e.g. during a transition)
  let fightCountdown = null; // seconds until a fight starts, or null
  let bombs = []; // bombs ticking in this room: { x, y, fuse, el }
  let features = []; // things in this room Max can walk up to (Simba, a soul heart...)
  let els = {}; // the room's elements we update every frame

  const run = () => Game.run;
  const currentRoom = () => run().map.rooms[run().currentRoomId];

  // ---------- entering / leaving the scene ----------
  // params.newRun: put Max in the middle of the start room.
  // Otherwise we come back to where Max was (e.g. after a fight).
  function enter(params) {
    if (params.newRun) {
      player = { x: W / 2, y: H / 2 };
      facing = { x: 0, y: 1 };
      bombs = [];
      if (!run().visited) run().visited = [];
      markVisited(run().currentRoomId);
    }
    held.clear();
    frozen = false;
    dealOpen = false;
    fightCountdown = null;
    renderRoom();
    if (params.message) showMessage(params.message);
    lastTime = performance.now();
    frameId = requestAnimationFrame(frame);
    window.addEventListener("resize", fitToScreen);
  }

  function exit() {
    cancelAnimationFrame(frameId); // stop the loop while another scene is showing
    frameId = null;
    held.clear();
    window.removeEventListener("resize", fitToScreen);
  }

  // ---------- keyboard ----------
  function onKeyDown(e) {
    if (dealOpen) {
      // Y/N on purpose: E, Space and Enter are too easy to hit by accident
      const key = e.key.toLowerCase();
      if (key === "y") signDeal();
      if (key === "n" || key === "escape") closeDeal();
      return;
    }
    const dir = MOVE_KEYS[e.key.toLowerCase()];
    if (dir) {
      held.add(dir);
      e.preventDefault();
    } // preventDefault: arrows won't scroll the page
    if (e.key === "e" || e.key === "E" || e.key === " ") {
      e.preventDefault();
      if (!e.repeat) dropBomb(); // holding the key down doesn't drop a stream of bombs
    }
  }
  function onKeyUp(e) {
    const dir = MOVE_KEYS[e.key.toLowerCase()];
    if (dir) held.delete(dir);
  }
  // If the window loses focus we never get the keyup, so forget held keys.
  window.addEventListener("blur", () => held.clear());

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
    if (Game.paused || dealOpen) return; // instructions or the contract are open: everything waits (bomb fuses too)
    updateBombs(dt);
    // Counting down to a fight: Max can't move, the room shows for a moment.
    if (fightCountdown !== null) {
      fightCountdown -= dt;
      if (fightCountdown <= 0) {
        fightCountdown = null;
        startRoomFight();
      }
      return;
    }
    if (frozen) return;
    // Turn held keys into a direction, e.g. up + right = (1, -1).
    let dx = 0,
      dy = 0;
    if (held.has("left")) dx -= 1;
    if (held.has("right")) dx += 1;
    if (held.has("up")) dy -= 1;
    if (held.has("down")) dy += 1;
    if (dx === 0 && dy === 0) return;

    // Normalise: without this, diagonal movement would be ~41% faster
    // (the diagonal of a 1x1 square is 1.41 long).
    const len = Math.hypot(dx, dy);
    const step = SPEED * dt;
    // Move sideways, then up/down, each separately. If one direction is
    // blocked the other still works, so Max slides along walls.
    facing = { x: dx / len, y: dy / len }; // remember it: bombs go on this side of Max
    const blockedX = !moveAxis("x", (dx / len) * step);
    const blockedY = !moveAxis("y", (dy / len) * step);
    if (blockedX || blockedY) bumpedInto(blockedX ? dx : 0, blockedY ? dy : 0);

    checkFeatures();

    // Past the edge of the room? Then Max walked through a doorway.
    if (player.y < 0) return goThroughDoor("up");
    if (player.y > H) return goThroughDoor("down");
    if (player.x < 0) return goThroughDoor("left");
    if (player.x > W) return goThroughDoor("right");
  }

  // Move Max along one axis by `amount` pixels, in small steps of at most
  // 2 px, stopping just before anything solid. (One big jump could stop
  // short of a wall, or on a slow computer even jump past a thin one.)
  // Returns false if something blocked the move.
  function moveAxis(axis, amount) {
    if (amount === 0) return true;
    const steps = Math.ceil(Math.abs(amount) / 2);
    const part = amount / steps;
    for (let i = 0; i < steps; i++) {
      const x = axis === "x" ? player.x + part : player.x;
      const y = axis === "y" ? player.y + part : player.y;
      if (!canStand(x, y)) return false;
      player.x = x;
      player.y = y;
    }
    return true;
  }

  // ---------- collision ----------
  // Can Max's centre be at (x, y)? Yes if inside the floor, or inside the
  // corridor of a doorway Max can pass through.
  function canStand(x, y) {
    const onFloor =
      x >= WALL + R && x <= W - WALL - R && y >= WALL + R && y <= H - WALL - R;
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
    const OUT = 40; // how far past the edge the corridor goes
    switch (dir) {
      case "up":
        return Math.abs(x - W / 2) <= half && y >= -OUT && y <= WALL + R;
      case "down":
        return Math.abs(x - W / 2) <= half && y <= H + OUT && y >= H - WALL - R;
      case "left":
        return Math.abs(y - H / 2) <= half && x >= -OUT && x <= WALL + R;
      case "right":
        return Math.abs(y - H / 2) <= half && x <= W + OUT && x >= W - WALL - R;
    }
    return false;
  }

  // Max pushed into something. If it's a locked door, say why it won't open.
  function bumpedInto(dx, dy) {
    const room = currentRoom();
    for (const door of room.doors) {
      const state = doorState(room, door);
      if (state !== "locked") continue;
      const pushing = { up: dy < 0, down: dy > 0, left: dx < 0, right: dx > 0 }[
        door.dir
      ];
      const near =
        Math.hypot(
          player.x - DOOR_POS[door.dir].x,
          player.y - DOOR_POS[door.dir].y
        ) <
        WALL + R + 20;
      if (pushing && near) onLockedDoor(door);
    }
  }

  // The throne door opens by itself if Max has a key (and uses it up).
  // The boss door opens by itself once every fight is cleared (see doorState).
  function onLockedDoor(door) {
    if (door.kind === "locked_key" && run().keys > 0) {
      run().keys -= 1;
      run().unlocked.push(door.to);
      renderRoom(); // redraw: the lock is gone (and the HUD's key count)
      showMessage("Unlocked!");
      return;
    }
    showMessage(
      door.kind === "locked_key"
        ? "Locked: you need a key"
        : "Defeat every room first"
    );
  }

  // ---------- fights ----------
  const isFightRoom = (room) => room.type === "fight" || room.type === "boss";

  // Walking into a fight room you haven't beaten: freeze for half a second
  // (so you see where you are), then the fight scene takes over.
  function maybeStartFight() {
    const room = currentRoom();
    if (!isFightRoom(room) || run().clearedRooms.includes(room.id)) return;
    fightCountdown = 0.5;
    showMessage(
      ENCOUNTERS[ROOMS[room.id].encounter]?.name || ROOMS[room.id].name
    );
  }

  function startRoomFight() {
    const room = currentRoom();
    const def = ROOMS[room.id];
    Game.startFight(def.encounter, (result) => {
      if (result === "lost") return Game.goTo("gameover");
      run().clearedRooms.push(room.id); // cleared rooms never fight again
      if (room.type === "boss") return Game.goTo("ending");
      const notes = [];
      if (def.dropsKey) {
        run().keys += 1;
        notes.push("+1 key");
      }
      if (allFightsCleared()) notes.push("The boss door is open!");
      // Back to the same room, with Max where he was when the fight began.
      Game.goTo("explore", { message: notes.join("  ·  ") });
    });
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
      case "normal":
        return "open";
      case "locked_key":
        return (r.unlocked || []).includes(door.to) ? "open" : "locked";
      case "locked_boss":
        return allFightsCleared() ? "open" : "locked";
      case "secret": {
        const secretId = room.type === "secret" ? room.id : door.to;
        return (r.revealedSecrets || []).includes(secretId)
          ? "revealed"
          : "hidden";
      }
    }
    return "locked";
  }
  // A revealed secret door is walkable too.
  const passable = (state) => state === "open" || state === "revealed";

  function allFightsCleared() {
    return Object.keys(ROOMS)
      .filter((id) => ROOMS[id].type === "fight")
      .every((id) => run().clearedRooms.includes(id));
  }

  function goThroughDoor(dir) {
    const door = currentRoom().doors.find((d) => d.dir === dir);
    if (!door) return; // can't happen: canStand only lets Max out through doors
    enterRoom(door.to, Floor.OPPOSITE[dir]);
  }

  // Switch to another room. `fromDir` = the wall Max comes in through.
  function enterRoom(roomId, fromDir) {
    bombs = []; // a bomb left behind fizzles out (keeps things simple)
    run().currentRoomId = roomId;
    markVisited(roomId);
    player = { ...ENTRY_POS[fromDir] };
    held.clear(); // stop walking, so you don't walk straight back out
    renderRoom();
    fadeIn();
    maybeStartFight();
  }

  function markVisited(roomId) {
    if (!run().visited.includes(roomId)) run().visited.push(roomId);
  }

  // ---------- special rooms: things to walk up to ----------
  // Each special room can have "features": something drawn at (x, y) that
  // does something when Max walks within `reach` pixels of it.
  //   throne: Simba holding this run's special card -> card joins the deck
  //   angel:  a blue soul heart -> +1 soul heart
  //   devil:  the devil -> offers his contract (an item that costs a heart)
  // Each reward can only be taken once per run (run.taken).
  function featuresFor(room) {
    const r = run();
    const def = ROOMS[room.id];
    if (room.type === "throne") {
      const card = { id: r.throneCard, ...CARDS[r.throneCard] };
      const hasCard = !r.taken.includes("throne");
      return [
        {
          // The point Max has to get near is Simba's middle, not his paws.
          // (Worked out from his scale, so it still fits if you resize him.)
          x: def.character.x,
          y: def.character.y - 30 * def.character.scale,
          reach: 100,
          html: hasCard
            ? `<div class="held-card" style="top:${
                -44 * def.character.scale
              }px">${UI.cardFaceHtml(card)}</div>`
            : "",
          onTouch: hasCard
            ? () => {
                r.deck.push(r.throneCard);
                r.taken.push("throne");
                showMessage(`Added to your deck: ${card.name}`);
                return true; // true = redraw the room (the card is gone)
              }
            : null,
        },
      ];
    }
    if (room.type === "secret" && def.secret === "angel") {
      // TODO(content): real angel items. Placeholder: +1 soul heart.
      // (Alessia herself is `character` in data/rooms.js.)
      const list = [];
      if (!r.taken.includes("angel")) {
        list.push({
          x: W / 2,
          y: H / 2 + 70,
          reach: 50,
          html: '<div class="feature-art small pulse">💙</div>',
          onTouch: () => {
            r.soulHp += PLAYER.hpPerHeart;
            r.taken.push("angel");
            showMessage("An angel smiles at you  ·  +1 soul heart");
            return true;
          },
        });
      }
      return list;
    }
    if (room.type === "secret" && def.secret === "devil") {
      return [
        {
          x: def.character.x,
          y: def.character.y,
          reach: 110,
          html: "", // the devil and his desk are drawn from data/rooms.js
          once: true, // ask once per visit to the desk, not on every frame
          onTouch: () => {
            if (r.taken.includes("devil")) showMessage(DEVIL_DEAL.after);
            else openDeal();
            return false;
          },
        },
      ];
    }
    return [];
  }

  function checkFeatures() {
    for (const f of features) {
      if (!f.onTouch) continue;
      const near = Math.hypot(player.x - f.x, player.y - f.y) <= f.reach;
      // `once` features only react when Max ARRIVES. Without this, walking away
      // from the devil would reopen his contract on the very next step.
      const justArrived = near && !f.wasNear;
      f.wasNear = near;
      if (!near || (f.once && !justArrived)) continue;
      if (f.onTouch()) {
        renderRoom();
        return;
      }
    }
  }

  // ---------- the devil's contract ----------
  // It costs a heart for good, so it's never automatic: a contract opens and
  // the player has to choose. While it's open the room waits (see update).
  // The offer and its words are in data/items.js.
  function openDeal() {
    const item = ITEMS[DEVIL_DEAL.item];
    if (!item)
      throw new Error(
        `Unknown item id "${DEVIL_DEAL.item}" in DEVIL_DEAL. Check data/items.js`
      );
    const hearts = item.costHearts || 0;
    // Paying must leave Max at least one heart, or signing would kill him.
    const canPay =
      run().maxHp - hearts * PLAYER.hpPerHeart >= PLAYER.hpPerHeart;
    held.clear();
    dealOpen = true;
    const box = document.createElement("div");
    box.className = "deal";
    box.innerHTML = `
      <div class="deal-paper">
        <h2>${item.emoji} ${item.name}</h2>
        <p class="deal-text">${item.text}</p>
        <p class="deal-cost">Price: ${'<span class="heart full">♥</span>'.repeat(
          hearts
        )} ${hearts} heart${hearts === 1 ? "" : "s"}</p>
        ${item.flavour ? `<p class="deal-flavour">${item.flavour}</p>` : ""}
        ${canPay ? "" : `<p class="deal-cost">${DEVIL_DEAL.tooPoor}</p>`}
        <div class="deal-buttons">
          <button data-action="sign" ${canPay ? "" : "disabled"}>${
      DEVIL_DEAL.accept
    } (Y)</button>
          <button data-action="refuse">${DEVIL_DEAL.decline} (N)</button>
        </div>
      </div>`;
    els.room.appendChild(box);
  }

  function closeDeal() {
    dealOpen = false;
    root.querySelector(".deal")?.remove();
  }

  function signDeal() {
    const button = root.querySelector('[data-action="sign"]');
    if (!dealOpen || !button || button.disabled) return;
    const r = run();
    const item = ITEMS[DEVIL_DEAL.item];
    // Lose the heart itself (maxHp), not just the health in it.
    r.maxHp -= (item.costHearts || 0) * PLAYER.hpPerHeart;
    r.hp = Math.min(r.hp, r.maxHp);
    r.items.push(DEVIL_DEAL.item);
    r.taken.push("devil");
    closeDeal();
    drawHud();
    showMessage(DEVIL_DEAL.signed);
  }

  root.addEventListener("click", (e) => {
    if (e.target.closest('[data-action="sign"]')) signDeal();
    if (e.target.closest('[data-action="refuse"]')) closeDeal();
  });

  // ---------- bombs ----------
  // A bomb is dropped next to Max (on the side he faces) and goes off there after BOMB_FUSE seconds.
  // If it goes off near a cracked wall, the secret door behind it opens.
  // If Max is still within PLAYER.bombBlastRadius when it goes off, he loses
  // PLAYER.bombDamage HP (soul hearts first), so drop it and walk away!
  function dropBomb() {
    if (fightCountdown !== null || frozen) return;
    if (run().bombs <= 0) return showMessage("No bombs left");
    run().bombs -= 1;
    // Drop it next to Max, on the side he's facing, but never inside a wall.
    // If he's facing a wall there's no room in front, so it goes behind him.
    // The bomb stays in this spot, and that's where it explodes.
    const spotAt = (side) => ({
      x: clamp(
        player.x + side * facing.x * BOMB_GAP,
        WALL + BOMB_EDGE,
        W - WALL - BOMB_EDGE
      ),
      y: clamp(
        player.y + side * facing.y * BOMB_GAP,
        WALL + BOMB_EDGE,
        H - WALL - BOMB_EDGE
      ),
    });
    let spot = spotAt(1);
    if (Math.hypot(spot.x - player.x, spot.y - player.y) < BOMB_GAP / 2)
      spot = spotAt(-1);
    const bomb = { ...spot, fuse: BOMB_FUSE, el: null };
    bombs.push(bomb);
    drawBomb(bomb);
    onChange();
  }

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  // Max takes damage outside a fight. Like in fights, blue soul hearts go first.
  function hurtMax(amount) {
    const r = run();
    if (r.hp <= 0) return; // already out of hearts (e.g. two bombs at once)
    const fromSoul = Math.min(r.soulHp, amount);
    r.soulHp -= fromSoul;
    r.hp = Math.max(0, r.hp - (amount - fromSoul));
    drawHud();
    // Flash Max red. Removing then re-adding the class restarts the animation.
    els.max.classList.remove("hurt");
    els.max.offsetWidth;
    els.max.classList.add("hurt");
    if (r.hp > 0) return showMessage("Ouch! −1 heart");
    // Out of hearts: freeze, give the player a moment to see it, then game over.
    showMessage("Blown up!");
    frozen = true;
    held.clear();
    setTimeout(() => {
      if (Game.run === r) Game.goTo("gameover");
    }, 900);
  }

  function drawBomb(bomb) {
    bomb.el = document.createElement("div");
    bomb.el.className = "bomb";
    bomb.el.textContent = "💣";
    bomb.el.style.transform = `translate(${bomb.x}px, ${bomb.y}px)`;
    els.room.appendChild(bomb.el);
  }

  // Each frame: count down every bomb's fuse (using dt, like movement).
  function updateBombs(dt) {
    for (const bomb of [...bombs]) {
      bomb.fuse -= dt;
      if (bomb.fuse <= 0) {
        bombs.splice(bombs.indexOf(bomb), 1);
        explode(bomb);
      }
    }
  }

  function explode(bomb) {
    bomb.el.remove();
    const room = currentRoom();
    let revealed = false;
    for (const door of room.doors) {
      if (doorState(room, door) !== "hidden") continue;
      // The crack sits in the middle of the wall, at the floor's edge.
      const crack = {
        up: { x: W / 2, y: WALL },
        down: { x: W / 2, y: H - WALL },
        left: { x: WALL, y: H / 2 },
        right: { x: W - WALL, y: H / 2 },
      }[door.dir];
      if (Math.hypot(bomb.x - crack.x, bomb.y - crack.y) <= BOMB_REACH) {
        run().revealedSecrets.push(door.to);
        revealed = true;
      }
    }
    if (revealed) {
      renderRoom(); // redraw: the crack is now a hole
      bombs.forEach(drawBomb);
      showMessage("A secret room!");
      onChange();
    }
    // Too close? The blast hurts Max.
    if (
      Math.hypot(player.x - bomb.x, player.y - bomb.y) <= PLAYER.bombBlastRadius
    ) {
      hurtMax(PLAYER.bombDamage);
    }
    // The bang itself: a short CSS animation, removed when it ends.
    const boom = document.createElement("div");
    boom.className = "explosion";
    boom.style.transform = `translate(${bomb.x}px, ${bomb.y}px)`;
    els.room.appendChild(boom);
    boom.addEventListener("animationend", () => boom.remove());
  }

  // Something the HUD shows changed (bombs, keys...): redraw it.
  function onChange() {
    drawHud();
  }

  // The HUD (hearts, bombs, keys) and minimap are drawn by hud.js.
  function drawHud() {
    els.hud.innerHTML = Hud.statsHtml(run());
    els.minimap.innerHTML = Hud.minimapHtml(run(), Game.DEBUG);
  }

  // ---------- drawing ----------
  // The room is drawn once with innerHTML when you enter it. During the game
  // loop we only move Max's element (much cheaper than redrawing the room).
  function renderRoom() {
    const room = currentRoom();
    const def = ROOMS[room.id];
    // Every room shares ROOM_IMAGE unless it has its own `image`. If it's still
    // loading we draw a plain floor, then draw the room again when it's ready.
    const image = def.image || ROOM_IMAGE;
    const art = Hud.artStatus(image, () => {
      if (frameId !== null) renderRoom();
    });
    features = featuresFor(room);
    root.innerHTML = `
      <div class="room-wrap">
        <div class="room type-${room.type} ${art === "ok" ? "has-art" : ""}"
             style="${
               art === "ok" ? `background-image:url('art/${image}')` : ""
             }">
          <div class="room-floor">${
            art === "ok" ? "" : `<div class="room-name">${def.name}</div>`
          }</div>
          ${
            /* order matters: normal doors, then the tint over them, then special doors in their own colours */ ""
          }
          ${room.doors
            .filter((d) => !specialDoor(room, d))
            .map((d) => doorHtml(room, d))
            .join("")}
          ${
            def.tint
              ? `<div class="room-tint" style="background:${def.tint};opacity:${
                  def.tintStrength ?? 0.6
                }"></div>`
              : ""
          }
          ${room.doors
            .filter((d) => specialDoor(room, d))
            .map((d) => doorHtml(room, d))
            .join("")}
          ${furnishingsHtml(def)}
          ${features
            .map(
              (f) =>
                `<div class="feature" style="transform:translate(${f.x}px, ${f.y}px)">${f.html}</div>`
            )
            .join("")}
          <div class="sprite max">${Hud.playerArtHtml(PLAYER.imageScale)}</div>
          <div class="hud"></div>
          <div class="minimap"></div>
          <div class="message"></div>
          ${
            Game.DEBUG
              ? `<div class="debug-info">seed ${run().seed} · ${
                  room.id
                } · <a href="?debug&seed=${run().seed}">replay seed</a></div>`
              : ""
          }
          <div class="fade"></div>
        </div>
      </div>`;
    els = {
      wrap: root.querySelector(".room-wrap"),
      room: root.querySelector(".room"),
      max: root.querySelector(".max"),
      message: root.querySelector(".message"),
      fade: root.querySelector(".fade"),
      hud: root.querySelector(".hud"),
      minimap: root.querySelector(".minimap"),
    };
    drawHud();
    fitToScreen();
    draw();
  }

  // Something standing on the floor: (x, y) is the middle of its bottom edge,
  // like Max's feet.
  function standingHtml(at, html) {
    return `<div class="standing" style="left:${at.x}px;top:${at.y}px">${html}</div>`;
  }

  // The room's prop and character. Whatever comes later in the HTML is drawn on
  // top, so the order decides who's in front: Simba sits ON his throne, but the
  // devil sits BEHIND his desk (inFront: true in data/rooms.js).
  function furnishingsHtml({ prop, character }) {
    const propHtml = prop
      ? standingHtml(prop, Hud.pixelArtHtml(`art/${prop.image}`, prop.scale))
      : "";
    const whoHtml = character ? characterHtml(character, prop) : "";
    return prop && prop.inFront ? whoHtml + propHtml : propHtml + whoHtml;
  }

  // A character, with their name on the floor below them (and below the prop).
  function characterHtml(c, prop) {
    const art = c.image
      ? Hud.pixelArtHtml(`art/${c.image}`, c.scale, c.emoji, c.name)
      : c.emoji;
    const labelY = Math.max(c.y, prop ? prop.y : 0) + 22;
    return (
      standingHtml(c, `<div class="feature-art">${art}</div>`) +
      standingHtml(
        { x: c.x, y: labelY },
        `<div class="feature-label">${c.name}</div>`
      )
    );
  }

  // A room's own doorway (doorArt in data/rooms.js), used on both sides: going in
  // and coming out. Not for secret doors: those are just a hole in the wall.
  function specialDoor(room, door) {
    return (
      door.kind !== "secret" &&
      (ROOMS[door.to].doorArt || ROOMS[room.id].doorArt)
    );
  }

  function doorHtml(room, door) {
    const state = doorState(room, door);
    if (state === "hidden")
      return `<div class="crack crack-${door.dir}"></div>`;
    const icon =
      state === "locked" ? (door.kind === "locked_boss" ? "💀" : "🔒") : "";
    const special = specialDoor(room, door);
    const art = special || DOOR_ART;
    const file =
      state === "locked"
        ? art.locked
        : state === "revealed"
        ? art.secret
        : art.open;
    return `<div class="door door-${door.dir} door-${state} ${
      special ? "" : "door-stone"
    }">${Hud.pixelArtHtml(`art/${file}`, 2, icon)}</div>`;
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
    const scale = Math.min(
      1,
      els.wrap.clientWidth / W,
      els.wrap.clientHeight / H
    );
    els.room.style.zoom = scale;
  }

  // A quick fade from black when entering a room.
  function fadeIn() {
    els.fade.classList.add("on");
    els.fade.offsetWidth; // makes the browser notice the change, so it animates
    els.fade.classList.remove("on");
  }

  let messageTimer = null;
  let lastMessage = { text: "", time: 0 };
  function showMessage(text) {
    if (!text) return;
    const now = performance.now();
    if (text === lastMessage.text && now - lastMessage.time < 1200) return; // don't spam
    lastMessage = { text, time: now };
    els.message.textContent = text;
    els.message.classList.add("show");
    clearTimeout(messageTimer);
    messageTimer = setTimeout(
      () => els.message && els.message.classList.remove("show"),
      1600
    );
  }

  return { W, H, passable };
})();
