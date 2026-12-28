// =============================================================
// ENGINE: the rules of a card fight.
// =============================================================
// This file has NO screen/DOM code. It only changes a "state" object.
// ui.js reads that state and draws it. Keeping them apart means the rules
// can be tested on their own, and the look can change without breaking them.
//
// A fight is one big object, `state`:
//   state.player      { hp, maxHp, soulHp, block, energy, statuses }
//   state.enemies     [ { name, hp, block, statuses, intent, ... } ]
//   state.drawPile    cards waiting to be drawn (end of array = top)
//   state.hand        cards you can play now
//   state.discardPile played / discarded cards
//   state.usedPowers  powers played this fight (they don't come back)
//   state.result      null while fighting, then 'won' or 'lost'

const Engine = (() => {
  const TIMED_STATUSES = ['weak', 'vulnerable']; // go down by 1 at end of owner's turn
  let nextCardUid = 1;

  // ---------- small helpers ----------
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function log(state, msg) {
    state.log.push(msg);
  }

  function makeCard(id) {
    const def = CARDS[id];
    if (!def) throw new Error(`Unknown card id "${id}". Check data/cards.js`);
    // uid tells apart two copies of the same card (e.g. four Strikes)
    return { uid: nextCardUid++, id, ...def };
  }

  function makeEnemy(id, index) {
    const def = ENEMIES[id];
    if (!def) throw new Error(`Unknown enemy id "${id}". Check data/enemies.js`);
    return {
      uid: `e${index}`, id, def,
      name: def.name, emoji: def.emoji,
      hp: def.hp, maxHp: def.hp, block: 0, statuses: {},
      moveIndex: -1, intent: null,
    };
  }

  const alive = (state) => state.enemies.filter((e) => e.hp > 0);
  const getStatus = (c, s) => c.statuses[s] || 0;

  function addStatus(creature, status, amount) {
    creature.statuses[status] = getStatus(creature, status) + amount;
  }

  // ---------- starting a fight ----------
  // `player` carries over between fights: { hp, maxHp, soulHp }
  // `itemIds` are the passive items Max has (ids from data/items.js)
  function startCombat(encounterId, deckIds, player, itemIds = []) {
    const enc = ENCOUNTERS[encounterId];
    if (!enc) throw new Error(`Unknown encounter "${encounterId}". Check data/enemies.js`);

    const state = {
      encounterId,
      player: {
        hp: player.hp, maxHp: player.maxHp, soulHp: player.soulHp || 0,
        block: 0, energy: 0, statuses: {},
      },
      enemies: enc.enemies.map(makeEnemy),
      drawPile: shuffle(deckIds.map(makeCard)),
      hand: [], discardPile: [], usedPowers: [],
      turn: 0, result: null, log: [],
    };
    log(state, `A fight begins in the ${enc.name}!`);
    state.enemies.forEach((e) => chooseIntent(e));
    startPlayerTurn(state);
    // After the first turn has begun, because starting a turn resets Block and energy.
    itemIds.forEach((id) => applyItem(state, id));
    return state;
  }

  // Items reuse the card effects, so anything a card can do, an item can too.
  function applyItem(state, id) {
    const item = ITEMS[id];
    if (!item) throw new Error(`Unknown item id "${id}". Check data/items.js`);
    log(state, `${item.name}:`);
    for (const eff of item.startOfFight || []) applyCardEffect(state, eff, alive(state));
  }

  // ---------- drawing ----------
  function drawCards(state, n) {
    for (let i = 0; i < n; i++) {
      if (state.hand.length >= PLAYER.maxHandSize) return;
      if (state.drawPile.length === 0) {
        if (state.discardPile.length === 0) return; // nothing left anywhere
        state.drawPile = shuffle(state.discardPile);
        state.discardPile = [];
        log(state, 'Shuffled the discard pile into the draw pile.');
      }
      state.hand.push(state.drawPile.pop());
    }
  }

  // ---------- turns ----------
  function startPlayerTurn(state) {
    state.turn++;
    const p = state.player;
    p.block = 0;                      // Block only lasts one round
    p.energy = PLAYER.energyPerTurn;
    let toDraw = PLAYER.handSize;
    if (getStatus(p, 'tipsy') > 0) {
      toDraw -= 1;
      p.statuses.tipsy -= 1;
      log(state, 'You feel tipsy and draw 1 fewer card.');
    }
    drawCards(state, toDraw);
  }

  function canPlay(state, card) {
    if (state.result) return false;
    if (card.unplayable) return false;
    return state.player.energy >= card.cost;
  }

  // Returns true if the card was played. targetUid is needed for target:'enemy'.
  function playCard(state, cardUid, targetUid) {
    const idx = state.hand.findIndex((c) => c.uid === cardUid);
    if (idx === -1) return false;
    const card = state.hand[idx];
    if (!canPlay(state, card)) return false;

    let targets = [];
    if (card.target === 'enemy') {
      const t = state.enemies.find((e) => e.uid === targetUid && e.hp > 0);
      if (!t) return false;
      targets = [t];
    } else if (card.target === 'all') {
      targets = alive(state);
    }

    state.player.energy -= card.cost;
    state.hand.splice(idx, 1);
    log(state, `You play ${card.name}.`);

    for (const eff of card.effects) applyCardEffect(state, eff, targets);

    if (card.type === 'power') state.usedPowers.push(card);
    else state.discardPile.push(card);

    checkEnd(state);
    return true;
  }

  function applyCardEffect(state, eff, targets) {
    const p = state.player;
    switch (eff.type) {
      case 'damage': {
        // 'all' cards re-check living enemies on each hit
        for (let k = 0; k < (eff.times || 1); k++) {
          for (const t of targets) if (t.hp > 0) dealDamage(state, p, t, eff.amount);
        }
        break;
      }
      case 'block': p.block += eff.amount; log(state, `You gain ${eff.amount} Block.`); break;
      case 'draw': drawCards(state, eff.amount); break;
      case 'energy': p.energy += eff.amount; break;
      case 'apply':
        for (const t of targets) {
          addStatus(t, eff.status, eff.amount);
          log(state, `${t.name} gets ${eff.amount} ${eff.status}.`);
        }
        break;
      case 'buff':
        addStatus(p, eff.status, eff.amount);
        log(state, `You gain ${eff.amount} ${eff.status}.`);
        break;
      default:
        throw new Error(`Unknown card effect type "${eff.type}"`);
    }
  }

  function endPlayerTurn(state) {
    if (state.result) return;
    const p = state.player;

    // Status cards like Burn hurt if still in hand
    for (const card of state.hand) {
      if (card.endOfTurnDamage) {
        log(state, `${card.name} burns you!`);
        dealDamage(state, null, p, card.endOfTurnDamage);
      }
    }
    // Everything left in hand is discarded
    state.discardPile.push(...state.hand);
    state.hand = [];
    tickStatuses(p);
    if (checkEnd(state)) return;

    enemyTurn(state);
    if (checkEnd(state)) return;
    startPlayerTurn(state);
  }

  // ---------- enemies ----------
  function chooseIntent(enemy) {
    const moves = enemy.def.moves;
    if (enemy.def.pattern === 'random' && moves.length > 1) {
      // never the same move twice in a row
      const options = moves.filter((m) => m !== enemy.intent);
      const total = options.reduce((s, m) => s + (m.weight || 1), 0);
      let roll = Math.random() * total;
      for (const m of options) {
        roll -= m.weight || 1;
        if (roll < 0) { enemy.intent = m; return; }
      }
      enemy.intent = options[options.length - 1];
    } else {
      enemy.moveIndex = (enemy.moveIndex + 1) % moves.length;
      enemy.intent = moves[enemy.moveIndex];
    }
  }

  function enemyTurn(state) {
    for (const enemy of state.enemies) {
      if (enemy.hp <= 0) continue;
      enemy.block = 0; // enemy Block also lasts one round
      log(state, `${enemy.name} uses ${enemy.intent.name}.`);
      for (const eff of enemy.intent.effects) {
        applyEnemyEffect(state, enemy, eff);
        if (state.player.hp <= 0) return;
      }
    }
    for (const enemy of alive(state)) {
      tickStatuses(enemy);
      chooseIntent(enemy);
    }
  }

  function pickAlly(state, enemy) {
    const others = alive(state).filter((e) => e !== enemy);
    return others[0] || enemy;
  }

  function applyEnemyEffect(state, enemy, eff) {
    const p = state.player;
    switch (eff.type) {
      case 'damage':
        for (let k = 0; k < (eff.times || 1) && p.hp > 0; k++) dealDamage(state, enemy, p, eff.amount);
        break;
      case 'block': {
        const t = eff.target === 'ally' ? pickAlly(state, enemy) : enemy;
        t.block += eff.amount;
        log(state, `${t.name} gains ${eff.amount} Block.`);
        break;
      }
      case 'heal': {
        const t = eff.target === 'ally' ? pickAlly(state, enemy) : enemy;
        t.hp = Math.min(t.maxHp, t.hp + eff.amount);
        log(state, `${t.name} heals ${eff.amount}.`);
        break;
      }
      case 'buff':
        addStatus(enemy, eff.status, eff.amount);
        log(state, `${enemy.name} gains ${eff.amount} ${eff.status}.`);
        break;
      case 'debuff':
        addStatus(p, eff.status, eff.amount);
        log(state, `You get ${eff.amount} ${eff.status}.`);
        break;
      case 'stealBlock': {
        const stolen = p.block;
        p.block = 0;
        enemy.block += stolen;
        log(state, `${enemy.name} steals your ${stolen} Block!`);
        break;
      }
      case 'addCard':
        for (let i = 0; i < (eff.amount || 1); i++) state.discardPile.push(makeCard(eff.card));
        log(state, `${eff.amount || 1} ${CARDS[eff.card].name} added to your discard pile.`);
        break;
      default:
        throw new Error(`Unknown enemy effect type "${eff.type}"`);
    }
  }

  // ---------- damage ----------
  // attacker can be null (e.g. Burn). Used by the UI too, to show real intent numbers.
  function calcDamage(attacker, defender, base) {
    let dmg = base;
    if (attacker) {
      dmg += getStatus(attacker, 'strength');
      if (getStatus(attacker, 'weak') > 0) dmg = Math.floor(dmg * 0.75);
    }
    if (defender && getStatus(defender, 'vulnerable') > 0) dmg = Math.floor(dmg * 1.5);
    return Math.max(0, dmg);
  }

  function dealDamage(state, attacker, defender, base) {
    let dmg = calcDamage(attacker, defender, base);
    const blocked = Math.min(defender.block, dmg);
    defender.block -= blocked;
    let rest = dmg - blocked;
    const isPlayer = defender === state.player;
    if (isPlayer && defender.soulHp > 0) {   // soul hearts go first
      const soul = Math.min(defender.soulHp, rest);
      defender.soulHp -= soul;
      rest -= soul;
    }
    defender.hp = Math.max(0, defender.hp - rest);
    const who = isPlayer ? 'You take' : `${defender.name} takes`;
    log(state, `${who} ${dmg} damage${blocked ? ` (${blocked} blocked)` : ''}.`);
    if (!isPlayer && defender.hp === 0) log(state, `${defender.name} is defeated!`);
  }

  function tickStatuses(creature) {
    for (const s of TIMED_STATUSES) {
      if (creature.statuses[s] > 0) creature.statuses[s] -= 1;
    }
  }

  function checkEnd(state) {
    if (state.result) return true;
    if (state.player.hp <= 0) {
      state.result = 'lost';
      log(state, 'You have been defeated...');
    } else if (alive(state).length === 0) {
      state.result = 'won';
      log(state, 'Victory!');
    }
    return !!state.result;
  }

  // Everything ui.js (and tests) are allowed to use:
  return { startCombat, playCard, endPlayerTurn, canPlay, calcDamage, alive };
})();
