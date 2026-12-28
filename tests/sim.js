// Headless simulation: plays many random fights to catch crashes / rule bugs.
const fs = require('fs'), vm = require('vm'), path = require('path');
// Run from the project folder: node tests/sim.js
const dir = process.argv[2] || path.join(__dirname, '..');
global.window = global;
for (const f of ['data/player.js', 'data/cards.js', 'data/enemies.js', 'data/items.js', 'engine.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(dir, f), 'utf8') + (f === 'engine.js' ? '\nglobalThis.Engine = Engine;' : ''), { filename: f });
}
const extra = ['double_crimp', 'group_hug', 'second_coffee', 'pep_talk', 'burn'];
// Items: the devil's bargain must give its Strength, and a Strike must really hit harder.
let itemProblems = 0;
{
  const bargain = ITEMS.chained_bargain.startOfFight.find((e) => e.status === 'strength').amount;
  const hit = (items) => {
    const s = Engine.startCombat('living_room', Array(5).fill('strike'), { hp: 50, maxHp: 50 }, items);
    const enemy = s.enemies[0], before = enemy.hp;
    Engine.playCard(s, s.hand[0].uid, enemy.uid);
    return before - enemy.hp;
  };
  if (hit(['chained_bargain']) - hit([]) !== bargain) { console.log('bargain strength wrong'); itemProblems++; }
}
const results = {};
let problems = itemProblems;
for (const enc of Object.keys(ENCOUNTERS)) {
  results[enc] = { won: 0, lost: 0, turns: 0 };
  for (let run = 0; run < 2000; run++) {
    const deck = run % 2 ? STARTING_DECK : [...STARTING_DECK, ...extra];
    const s = Engine.startCombat(enc, deck, { hp: 50, maxHp: 50, soulHp: run % 3 ? 0 : 10 }, run % 4 ? [] : Object.keys(ITEMS));
    let guard = 0;
    while (!s.result && guard++ < 200) {
      // play random playable cards
      let safety = 0;
      while (safety++ < 20) {
        const playable = s.hand.filter((c) => Engine.canPlay(s, c));
        if (!playable.length || Math.random() < 0.1) break;
        const c = playable[Math.floor(Math.random() * playable.length)];
        const living = Engine.alive(s);
        const t = living[Math.floor(Math.random() * living.length)];
        const before = s.player.energy;
        if (!Engine.playCard(s, c.uid, t && t.uid)) { console.log('playCard refused', c.id); problems++; break; }
        if (s.player.energy !== before - c.cost) { console.log('energy bug'); problems++; }
        if (s.result) break;
      }
      if (s.result) break;
      Engine.endPlayerTurn(s);
      // invariants
      const total = s.drawPile.length + s.hand.length + s.discardPile.length + s.usedPowers.length;
      if (s.player.hp < 0 || s.enemies.some((e) => e.hp < 0)) { console.log('negative hp'); problems++; }
      if (!s.result && s.player.energy !== PLAYER.energyPerTurn) { console.log('energy not reset'); problems++; }
      if (!s.result && s.player.block !== 0) { console.log('block not reset'); problems++; }
      if (total < deck.length) { console.log('cards lost', total, deck.length); problems++; }
    }
    if (!s.result) { console.log('fight never ended', enc); problems++; }
    results[enc][s.result]++;
    results[enc].turns += s.turn;
  }
  results[enc].avgTurns = (results[enc].turns / 2000).toFixed(1);
}
console.log(results, 'problems:', problems);
