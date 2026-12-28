# Basement Spire

A gift game for Max. Isaac-style rooms, Slay the Spire-style card fights.

## How to run (for now)
Double-click `index.html`, or in Terminal:

    cd ~/max-game
    open index.html

Edited something? Save the file and press Cmd+R in the browser to reload.
If something breaks, open the browser console (Cmd+Option+J in Chrome,
Cmd+Option+C in Safari) and copy the red error message.

## What's in here
| File | What it is | Edit it? |
|---|---|---|
| `data/player.js` | Starting health, energy, hand size, starting deck | Yes |
| `data/cards.js` | Every card: name, cost, text, effects | Yes |
| `data/enemies.js` | Every enemy and their moves, plus which enemies appear in each fight | Yes |
| `data/items.js` | Passive items and the devil's deal: price, effect, words | Yes |
| `data/rooms.js` | Every room on the floor: name, type, art file, which fight, difficulty | Yes |
| `engine.js` | The rules of a fight (no screen code) | Only with Claude |
| `map.js` | Builds the random floor (no screen code) | Only with Claude |
| `game.js` | Switches between screens and keeps the run's health, deck, bombs, keys | Only with Claude |
| `ui.js` | Draws the fight and handles clicks | Only with Claude |
| `explore.js` | Walking around rooms: movement, doors, bombs, Simba / angel / devil | Only with Claude |
| `data/text.js` | The intro story and the instructions screen | Yes |
| `intro.js` | Types out the intro story | Only with Claude |
| `hud.js` | Hearts, bomb and key counters, minimap | Only with Claude |
| `art/` | Your pictures. `room_base.png` is every room you walk in; `fightImage` files (named in `data/rooms.js`) go behind the card fights. Both **960 x 540** px. `art/props/` is furniture | Yes |
| `style.css` | Colours and layout | Yes, if you like |
| `index.html` | Loads everything in the right order | Rarely |

## Controls
- Walk: arrow keys or WASD. Bomb: E or Space.
- In a fight: drag or click cards, E = end turn, Esc = cancel a target.

## Testing tools
- `index.html?debug` shows the seed, the whole minimap (secret rooms too) and the
  test-fight bar. In a fight, hold **C** and click to win instantly.
- `index.html?debug&seed=123` replays the floor from seed 123.
- `node tests/sim.js` and `node tests/map_test.js` must both end with `problems: 0`.

## Build steps
1. **Card-battle engine** (done)
2. **Map: rooms, doors, keys, bombs, secret rooms** (done, on the `roguelike` branch)
3. Content: all enemies, ~12 cards, items, card rewards, boss
4. Art: room backgrounds and enemy pictures
5. Packaging: Electron, double-clickable Mac app
