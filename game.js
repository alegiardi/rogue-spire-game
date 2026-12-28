// =============================================================
// GAME: the scene manager and the run state.
// =============================================================
// A "scene" is one screen of the game: exploring, a fight, the throne room,
// game over... Only ONE scene is active at a time. The scene manager:
//   - shows the active scene's box and hides the others
//   - sends keyboard presses ONLY to the active scene
//     (the fight uses E for "end turn", exploring will use E for bombs,
//      so they must never both be listening)
//
// The "run state" is everything that lasts for one whole attempt (a "run")
// across scenes: health, deck, bombs, keys, the map... A fight starts from it
// and writes the health back into it when it ends.
//
// Each scene is an object with some of these functions:
//   enter(params)   called when the scene becomes active (draw it here)
//   exit()          called when another scene takes over
//   onKeyDown(e)    a key was pressed while this scene is active
//   onKeyUp(e)      a key was released while this scene is active

const Game = (() => {
  const root = document.getElementById('game');

  // Debug mode: open index.html?debug, or set DEBUG: true in data/player.js
  const DEBUG = new URLSearchParams(location.search).has('debug') || !!PLAYER.DEBUG;

  const scenes = {};      // name -> { def, el }
  let active = null;      // name of the active scene
  let run = null;         // the run state (see newRun)

  // ---------- scenes ----------
  // Every scene gets its own <div> inside #game. Hidden scenes keep their
  // HTML but aren't shown, and clicks can only reach the visible one.
  function addScene(name, def) {
    const el = document.createElement('div');
    el.className = 'scene';
    el.id = `scene-${name}`;
    el.hidden = true;
    root.appendChild(el);
    scenes[name] = { def, el };
    return el;   // the scene draws itself into this box
  }

  function goTo(name, params) {
    const next = scenes[name];
    if (!next) throw new Error(`Unknown scene "${name}" (game.js)`);
    if (active) {
      const prev = scenes[active];
      if (prev.def.exit) prev.def.exit();
      prev.el.hidden = true;
    }
    active = name;
    next.el.hidden = false;
    if (next.def.enter) next.def.enter(params || {});
  }

  // One keyboard listener for the whole game, forwarded to the active scene.
  // Exception: I opens/closes the instructions, and while they're open the
  // scene gets no key presses (so E can't end a turn or drop a bomb behind them).
  document.addEventListener('keydown', (e) => {
    if (e.key === 'i' || e.key === 'I') { e.preventDefault(); return toggleInstructions(); }
    if (instructionsOpen) {
      if (e.key === 'Escape' || e.key === 'Enter') toggleInstructions();
      return;
    }
    const s = active && scenes[active].def;
    if (s && s.onKeyDown) s.onKeyDown(e);
  });
  document.addEventListener('keyup', (e) => {
    const s = active && scenes[active].def;
    if (s && s.onKeyUp) s.onKeyUp(e);
  });

  // ---------- the run ----------
  function randomSeed() {
    return Math.floor(Math.random() * 2 ** 32);   // any whole number works
  }

  // index.html?seed=123 replays that seed's floor (first run only).
  const urlSeed = new URLSearchParams(location.search).get('seed');
  let firstRun = true;

  function newRun(seed) {
    if (seed === undefined) seed = firstRun && urlSeed ? Number(urlSeed) >>> 0 : randomSeed();
    firstRun = false;
    run = {
      seed,                          // the map is built from this number
      hp: PLAYER.maxHp,
      maxHp: PLAYER.maxHp,
      soulHp: PLAYER.startingSoulHp,
      deck: [...STARTING_DECK],      // card ids; Simba's card gets added here
      bombs: PLAYER.startingBombs,
      keys: 0,
      map: Floor.generate(seed),     // the random floor (map.js)
      currentRoomId: 'start',
      visited: [],                   // room ids Max has been in (for the minimap)
      clearedRooms: [],              // fight room ids beaten this run
      unlocked: [],                  // locked rooms opened with a key (the throne)
      revealedSecrets: [],           // secret room ids bombed open
      throneCard: pickThroneCard(seed), // the special card Simba holds this run
      items: [],                     // passive items Max has (ids from data/items.js)
      taken: [],                     // one-off rewards already collected ('throne', 'angel', 'devil')
    };
    if (DEBUG) console.log(`New run, seed ${seed}\n` + Floor.toText(run.map), run);
    goTo('explore', { newRun: true });
  }

  // Simba holds one of the cards marked special: 'throne' in data/cards.js.
  // Picked from the seed, so replaying a seed gives the same card.
  function pickThroneCard(seed) {
    const ids = Object.keys(CARDS).filter((id) => CARDS[id].special === 'throne');
    if (ids.length === 0) throw new Error("No cards with special: 'throne'. Check data/cards.js");
    const rng = Floor.mulberry32(seed ^ 0x51ba);   // a different stream than the map's
    return ids[Math.floor(rng() * ids.length)];
  }

  // Start a card fight using the run's deck and health.
  // When it ends, the health left is copied back into the run, then
  // onEnd('won' | 'lost') is called.
  function startFight(encounterId, onEnd) {
    goTo('fight', {
      encounterId,
      run,
      onEnd: (result, player) => {
        run.hp = player.hp;
        run.soulHp = player.soulHp;
        onEnd(result);
      },
    });
  }

  // ---------- simple end screens ----------
  // A box with a title, a line of text and one button that starts a new run.
  function messageScene(name, title, text, buttonLabel, extraHtml = '') {
    const el = addScene(name, {
      enter() {
        el.innerHTML = `
          <div class="message-screen">
            <h1>${title}</h1>
            <p>${text}</p>
            ${extraHtml}
            <button data-action="new-run">${buttonLabel}</button>
          </div>`;
      },
      onKeyDown(e) { if (e.key === 'Enter') newRun(); },
    });
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="new-run"]')) newRun();
    });
  }

  // ---------- instructions (press I) ----------
  // Not a scene: a box drawn on top of whatever scene is showing, which stays
  // where it was underneath. The exploring scene pauses while it's open
  // (explore.js checks Game.paused). The words are in data/text.js.
  const instructionsEl = document.createElement('div');
  instructionsEl.className = 'overlay instructions';
  instructionsEl.hidden = true;
  document.body.appendChild(instructionsEl);
  let instructionsOpen = false;

  function toggleInstructions() {
    instructionsOpen = !instructionsOpen;
    instructionsEl.hidden = !instructionsOpen;
    if (!instructionsOpen) return;
    const t = INSTRUCTIONS;
    const controls = (t.controls || [])
      .map(([keys, what]) => `<tr><td class="keys">${keys}</td><td>${what}</td></tr>`).join('');
    instructionsEl.innerHTML = `
      <div class="overlay-box">
        <h1>${t.title}</h1>
        ${t.intro.map((p) => `<p>${p}</p>`).join('')}
        ${controls ? `<table class="controls">${controls}</table>` : ''}
        <button data-action="close-instructions">Got it</button>
      </div>`;
  }
  // Close with the button, or by clicking the dark area around the box.
  instructionsEl.addEventListener('click', (e) => {
    if (e.target === instructionsEl || e.target.closest('[data-action="close-instructions"]')) toggleInstructions();
  });

  messageScene('gameover', 'You died', 'The basement claims another victim.', 'Try again');
  // TODO(content): the real ending and dedication screen.
  messageScene('ending', 'You beat the Basement!', 'Dedication coming soon.', 'Play again',
    CREDITS.map((line) => `<p class="credit">${line}</p>`).join(''));

  // Everything other files are allowed to use:
  return {
    DEBUG,
    get paused() { return instructionsOpen; },
    addScene, goTo, newRun, startFight,
    get run() { return run; },
  };
})();
