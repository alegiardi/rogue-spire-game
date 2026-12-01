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
| `engine.js` | The rules of a fight (no screen code) | Only with Claude |
| `ui.js` | Draws the fight and handles clicks | Only with Claude |
| `style.css` | Colours and layout | Yes, if you like |
| `index.html` | Loads everything in the right order | Rarely |

## Build steps
1. **Card-battle engine** (done)
2. Map: rooms, doors, keys, bombs, secret rooms
3. Content: all enemies, ~12 cards, items, card rewards, boss
4. Art: room backgrounds and enemy pictures
5. Packaging: Electron, double-clickable Mac app
