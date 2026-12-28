// =============================================================
// UI: the fight scene. Draws the fight on screen and handles input.
// =============================================================
// Approach: after anything happens, we redraw everything from `state`
// (like a tiny React without the library). Simple, and fast enough here.
//
// game.js starts a fight with UI.startFight(encounterId, run, onEnd).
// The fight uses the run's deck and health; when the player clicks
// "Continue" after winning or losing, we call onEnd('won' | 'lost', player).

const UI = (() => {
  let state = null;
  let selectedCardUid = null; // an attack waiting for you to click an enemy
  let encounterId = null;
  let run = null; // the run this fight belongs to (from game.js)
  let onEnd = null; // what to call when the fight is over
  const DEFAULT_HITBOX = { width: 140, height: 140 };

  const STATUS_INFO = {
    strength: {
      icon: "💪",
      label: "Strength",
      desc: "Deals extra damage per hit.",
    },
    weak: { icon: "🥀", label: "Weak", desc: "Deals 25% less attack damage." },
    vulnerable: {
      icon: "🎯",
      label: "Vulnerable",
      desc: "Takes 50% more attack damage.",
    },
    tipsy: {
      icon: "🍷",
      label: "Tipsy",
      desc: "Draws 1 fewer card next turn.",
    },
  };

  // ---------- starting ----------
  // The fight is a scene: game.js shows it and sends it the keyboard.
  const root = Game.addScene("fight", {
    enter(params) {
      startFight(params.encounterId, params.run, params.onEnd);
    },
    onKeyDown,
    onKeyUp,
  });

  function startFight(newEncounterId, newRun, newOnEnd) {
    encounterId = newEncounterId;
    run = newRun;
    onEnd = newOnEnd;
    state = Engine.startCombat(
      encounterId,
      run.deck,
      {
        hp: run.hp,
        maxHp: run.maxHp,
        soulHp: run.soulHp,
      },
      run.items
    );
    selectedCardUid = null;
    debugKeyHeld = false;
    showBackground();
    render();
  }

  // The personalised picture behind the fight: `fightImage` of the room this
  // encounter belongs to (data/rooms.js). No picture yet = plain dark background.
  // It's set on the scene's own box, which render() never replaces.
  function showBackground() {
    const room = Object.values(ROOMS).find((r) => r.encounter === encounterId);
    const file = room && room.fightImage;
    const ok = Hud.artStatus(file, showBackground) === "ok";
    root.classList.toggle("has-art", ok);
    root.style.setProperty("--fight-art", ok ? `url('art/${file}')` : "none");
  }

  // Debug: restart the fight (or switch encounter) with the run's current health.
  function restartFight() {
    startFight(encounterId, run, onEnd);
  }

  // The fight is over and the player clicked Continue: hand control back.
  function finishFight() {
    if (!state.result) return;
    const p = state.player;
    onEnd(state.result, { hp: p.hp, soulHp: p.soulHp });
  }

  // ---------- input ----------
  function onCardClick(uid) {
    const card = state.hand.find((c) => c.uid === uid);
    if (!card || !Engine.canPlay(state, card)) return;
    if (card.target === "enemy") {
      const living = Engine.alive(state);
      if (living.length === 1) {
        Engine.playCard(state, uid, living[0].uid); // only one choice: auto-target
        selectedCardUid = null;
      } else {
        selectedCardUid = selectedCardUid === uid ? null : uid; // pick, or un-pick
      }
    } else {
      Engine.playCard(state, uid);
      selectedCardUid = null;
    }
    render();
  }

  function onEnemyClick(enemyUid) {
    if (selectedCardUid === null) return;
    const before = snapshot();
    if (Engine.playCard(state, selectedCardUid, enemyUid))
      selectedCardUid = null;
    render();
    showHits(before);
  }

  function onEndTurn() {
    if (!state || state.result || Drag.isDragging()) return;
    selectedCardUid = null;
    const before = snapshot();
    Engine.endPlayerTurn(state);
    render();
    showHits(before);
  }

  // ---------- dragging (the mechanics live in drag.js) ----------
  const findCard = (uid) => state.hand.find((c) => c.uid === uid);

  Drag.attach(root, {
    canDrag: (uid) => !!findCard(uid) && Engine.canPlay(state, findCard(uid)),
    targetMode: (uid) => findCard(uid)?.target, // 'enemy' | 'all' | 'self'
    cardType: (uid) => findCard(uid)?.type,
    onTap: (uid) => onCardClick(uid), // a click without dragging still works
    onDragStart: () => {
      // forget any click-selected card
      selectedCardUid = null;
      root
        .querySelectorAll(".selected, .targetable")
        .forEach((el) => el.classList.remove("selected", "targetable"));
    },
    onDrop: (uid, enemyUid) => {
      // return true if the card was played
      const before = snapshot();
      const played = Engine.playCard(state, uid, enemyUid);
      if (played) {
        render();
        showHits(before);
      }
      return played;
    },
  });

  // ---------- hit feedback: shake whoever lost health ----------
  function snapshot() {
    return {
      player: state.player.hp + state.player.soulHp,
      enemies: Object.fromEntries(state.enemies.map((e) => [e.uid, e.hp])),
    };
  }

  function showHits(before) {
    const shake = (el) => el && el.classList.add("hit");
    if (state.player.hp + state.player.soulHp < before.player)
      shake(root.querySelector(".player-art"));
    for (const e of state.enemies) {
      if (e.hp < before.enemies[e.uid])
        shake(root.querySelector(`[data-enemy="${e.uid}"] .hitbox`));
    }
  }

  // One click listener for the whole game ("event delegation"), so it keeps
  // working even though we replace the HTML on every render.
  // (Clicks on cards are handled by drag.js as "taps".)
  root.addEventListener("click", (e) => {
    if (Game.DEBUG && debugKeyHeld) return debugWin();
    const enemyEl = e.target.closest("[data-enemy]");
    if (enemyEl) return onEnemyClick(enemyEl.dataset.enemy);
    if (e.target.closest("#end-turn")) return onEndTurn();
    if (e.target.closest('[data-action="restart"]')) return restartFight();
    if (e.target.closest('[data-action="continue"]')) return finishFight();
  });

  root.addEventListener("change", (e) => {
    if (e.target.id === "encounter-select") {
      encounterId = e.target.value;
      restartFight();
    }
  });

  // Only called while the fight is the active scene (game.js decides).
  function onKeyDown(e) {
    if (e.key === "c" || e.key === "C") debugKeyHeld = true;
    if (Drag.isDragging()) return;
    if (state.result && e.key === "Enter") return finishFight();
    if (e.key === "e" || e.key === "E") onEndTurn();
    if (e.key === "Escape") {
      selectedCardUid = null;
      render();
    }
  }
  function onKeyUp(e) {
    if (e.key === "c" || e.key === "C") debugKeyHeld = false;
  }

  // Debug mode: hold C and click anywhere to win the fight instantly.
  let debugKeyHeld = false;
  function debugWin() {
    if (!state || state.result) return;
    state.enemies.forEach((enemy) => {
      enemy.hp = 0;
    });
    state.result = "won";
    state.log.push("(debug) Instant win.");
    render();
  }

  // ---------- drawing helpers ----------
  // (The hearts are drawn by hud.js, shared with the exploring screen.)

  function statusesHtml(c) {
    return Object.entries(c.statuses)
      .filter(([, n]) => n > 0)
      .map(([s, n]) => {
        const info = STATUS_INFO[s] || { icon: "❔", label: s, desc: "" };
        return `<span class="status" title="${info.label}: ${info.desc}">${info.icon} ${n}</span>`;
      })
      .join("");
  }

  // Turns an enemy's next move into an icon + number, like Spire.
  function intentHtml(enemy) {
    const parts = enemy.intent.effects.map((eff) => {
      switch (eff.type) {
        case "damage": {
          const d = Engine.calcDamage(enemy, state.player, eff.amount);
          return `<span class="intent-attack">⚔️ ${d}${
            eff.times > 1 ? "×" + eff.times : ""
          }</span>`;
        }
        case "block":
          return "🛡️";
        case "heal":
          return "💚";
        case "buff":
          return "⬆️";
        case "debuff":
          return "🌀";
        case "stealBlock":
          return "🫳🛡️";
        case "addCard":
          return "🔥";
        default:
          return "❔";
      }
    });
    return `<div class="intent" title="${enemy.intent.name}">${parts.join(" ")}
      <div class="intent-name">${enemy.intent.name}</div></div>`;
  }

  function enemyHtml(enemy) {
    const dead = enemy.hp <= 0;
    const targetable = selectedCardUid !== null && !dead;
    const hb = enemy.def.hitbox || DEFAULT_HITBOX; // the area a dragged card must land in
    return `
      <div class="enemy ${dead ? "dead" : ""} ${
      targetable ? "targetable" : ""
    }" data-enemy="${enemy.uid}">
        ${dead ? '<div class="intent">💀</div>' : intentHtml(enemy)}
        <div class="hitbox" style="width:${hb.width}px;height:${hb.height}px">
          <div class="enemy-art">${enemy.emoji}</div>
        </div>
        <div class="enemy-name">${enemy.name}</div>
        <div class="hpbar"><div class="hpfill" style="width:${
          (enemy.hp / enemy.maxHp) * 100
        }%"></div>
          <span>${enemy.hp}/${enemy.maxHp}</span></div>
        <div class="statuses">${
          enemy.block
            ? `<span class="status block">🛡️ ${enemy.block}</span>`
            : ""
        }${statusesHtml(enemy)}</div>
      </div>`;
  }

  function cardHtml(card) {
    const playable = Engine.canPlay(state, card);
    const selected = card.uid === selectedCardUid;
    return cardFaceHtml(
      card,
      `${playable ? "" : "unplayable"} ${selected ? "selected" : ""}`,
      `data-card="${card.uid}"`
    );
  }

  // Just the look of a card. Also used outside fights (Simba's card).
  function cardFaceHtml(card, classes = "", attrs = "") {
    return `
      <div class="card type-${card.type} ${classes}" ${attrs}>
        <div class="cost">${card.cost ?? ""}</div>
        <div class="card-name">${card.name}</div>
        <div class="card-type">${card.type}</div>
        <div class="card-text">${card.text}</div>
        ${card.flavour ? `<div class="card-flavour">${card.flavour}</div>` : ""}
      </div>`;
  }

  function overlayHtml() {
    if (!state.result) return "";
    const won = state.result === "won";
    return `
      <div class="overlay">
        <div class="overlay-box">
          <h1>${won ? "Victory!" : "You died"}</h1>
          <p>${
            won ? "Room cleared." : "The basement claims another victim."
          }</p>
          <button data-action="continue">Continue</button>
        </div>
      </div>`;
  }

  // ---------- the main draw ----------
  function render() {
    const p = state.player;
    const options = Object.entries(ENCOUNTERS)
      .map(
        ([id, enc]) =>
          `<option value="${id}" ${id === encounterId ? "selected" : ""}>${
            enc.name
          }</option>`
      )
      .join("");

    // The test-fight bar only shows in debug mode (index.html?debug)
    const devBar = Game.DEBUG
      ? `
      <div class="dev-bar">
        Test fight: <select id="encounter-select">${options}</select>
        <button data-action="restart">Restart fight</button>
        <span>Seed ${run.seed}</span>
        <span class="hint">Shortcuts: E = end turn, Esc = cancel target, C + click = win (debug)</span>
      </div>`
      : "";

    root.innerHTML = `
      ${devBar}

      <div class="arena">
        <div class="player">
          <div class="hearts" title="${p.hp}/${p.maxHp} HP">${Hud.heartsHtml(
      p
    )}</div>
          <div class="hp-text">${p.hp}/${p.maxHp}${
      p.soulHp ? ` + ${p.soulHp} soul` : ""
    }</div>
          <div class="hitbox" style="width:${PLAYER.hitbox.width}px;height:${
      PLAYER.hitbox.height
    }px">
            <div class="player-art">${Hud.playerArtHtml(
              PLAYER.fightImageScale
            )}</div>
          </div>
          <div class="statuses">${
            p.block ? `<span class="status block">🛡️ ${p.block}</span>` : ""
          }${statusesHtml(p)}</div>
        </div>
        <div class="enemies">${state.enemies.map(enemyHtml).join("")}</div>
      </div>

      <div class="prompt">${
        selectedCardUid !== null ? "Choose a target" : `Turn ${state.turn}`
      }</div>

      <div class="bottom">
        <div class="side">
          <div class="energy" title="Energy">${p.energy}/${
      PLAYER.energyPerTurn
    }</div>
          <div class="pile" title="Draw pile">🂠 Draw: ${
            state.drawPile.length
          }</div>
        </div>
        <div class="hand">${state.hand.map(cardHtml).join("")}</div>
        <div class="side">
          <button id="end-turn" ${
            state.result ? "disabled" : ""
          }>End turn</button>
          <div class="pile" title="Discard pile">🗑 Discard: ${
            state.discardPile.length
          }</div>
        </div>
      </div>

      <div class="log">${state.log
        .slice(-6)
        .map((l) => `<div>${l}</div>`)
        .join("")}</div>
      ${overlayHtml()}
    `;
  }

  return {
    startFight: (id, r, cb) =>
      Game.goTo("fight", { encounterId: id, run: r, onEnd: cb }),
    cardFaceHtml,
  };
})();
