# Basement Spire: project context for Claude Code

A personal gift game Alessia is making for her boyfriend Max. It mixes **The Binding of Isaac** (walk room to room on a randomly generated floor, hearts, keys, bombs, secret rooms) with **Slay the Spire** (every fight is a turn-based card battle). Personal touches (in-jokes, their places, Simba the cat, a dedication screen) matter as much as mechanics.

## About Alessia (the person you're working with)
- A web app software engineer, but **new to game development**. Explain what you build and why, in plain terms. She wants to learn.
- Works on a Mac. The finished game must run on macOS.
- In a hurry: favour simple, working solutions over clever ones. Flag anything that would bloat scope and offer a smaller version.
- She makes the art herself (Piskel, Canva, filtered photos) and edits content files herself.

## Tech rules (don't change without asking her)
- Plain HTML + JavaScript + DOM/CSS. **No frameworks, no bundler, no build step.** Add Phaser only with a clear need and her approval.
- **Classic `<script>` tags, not ES modules.** The game is opened by double-clicking `index.html` (file://), and browsers block modules there. Each file exposes one global (`Engine`, `UI`, `Drag`...) via an IIFE. Load order in `index.html` matters.
- Later it will be wrapped with Electron and packaged as a double-clickable Mac .app. No internet, no accounts, no hosting.
- Keep dependencies at zero for the game itself.

## Code layout and conventions
| File | Role |
|---|---|
| `data/*.js` | **Content Alessia edits**: plain objects on `window`, with comments explaining every option. Never put logic here. |
| `engine.js` | Card-fight rules only. No DOM. Mutates a `state` object. |
| `ui.js` | Draws the fight from `state` (re-renders via innerHTML after every action) and handles input. |
| `drag.js` | Card drag-and-drop with pointer events + canvas motion trail. Knows nothing about rules; ui.js passes callbacks. |
| `style.css` | All styling. |
| `data/items.js` | Content: passive items (`startOfFight` reuses card effects) and `DEVIL_DEAL`. `Game.run.items` holds the ids; the engine applies them in `startCombat`. |
| `data/rooms.js` | Content: the floor's rooms (type, encounter, rank, dropsKey, secret, tint, prop, character). All explore rooms share `ROOM_IMAGE`; `fightImage` is the personalised background behind the card fight. |
| `map.js` | `Floor`: seeded floor generator (mulberry32). Pure logic, no DOM. |
| `game.js` | `Game`: scene manager (only the active scene gets keys) + run state (`Game.run`). Must load before scenes. |
| `hud.js` | `Hud`: hearts, explore stats and minimap HTML, shared by scenes. |
| `explore.js` | `Explore`: the room view, rAF loop with delta time, collision, doors, bombs, special-room features. |
| `intro.js` | The `intro` scene: types out `INTRO` (data/text.js), Enter starts the first run. Skipped in debug mode. |
| `tests/map_test.js` | `node tests/map_test.js`: 10,000 seeds, checks every map rule. Must print `problems: 0`. |
| `tests/sim.js` | Headless Node test: `node tests/sim.js` plays thousands of random fights and checks invariants. Must print `problems: 0`. |

Principles:
- **Rules separate from screen.** Pure-logic modules (engine, map generation) must be testable in Node without a browser.
- Content lives in data files so Alessia can change names, text and numbers without touching logic. Error messages for bad data should name the file to check (e.g. `Unknown card id "x". Check data/cards.js`).
- Don't rewrite working code unnecessarily. When you change something, tell her what changed and why.
- Comment code for a reader who is learning: explain the *why* of game-specific techniques (game loops, collision, delta time...).

## How to run and test
- Run: `open index.html` (or double-click). Reload with Cmd+R after edits.
- Errors: browser console (Cmd+Option+J in Chrome).
- `node tests/sim.js` after any change to `engine.js` or the data files; `node tests/map_test.js` after changes to `map.js` or `data/rooms.js`.
- Debug: `index.html?debug` (seed, full minimap, test-fight bar, hold C + click = win fight), `&seed=N` replays a floor.
- Always tell Alessia exactly how to test each change and what success looks like.

## Git
- `main` holds the working card-battle prototype. Feature work happens on branches (e.g. `roguelike`) that she merges when happy.
- Commit after each working step with a clear message. Don't commit broken states. Don't push or merge unless she asks.

## Game design reference (current decisions)
- Health: 1 heart = 10 HP (`PLAYER.hpPerHeart`). Start 50 HP (5 hearts). Soul hearts (blue) are lost before red. Health carries over between fights.
- Fights: 3 energy, draw 5, Block resets each turn, enemies show intents. Starting deck 4 Strike, 4 Defend, 1 Big Spoon.
- Statuses: strength, weak, vulnerable, tipsy (draw 1 fewer next turn).
- Floor: safe start room, 5 fight rooms (Living Room/Sandwich, Bedroom/Cover Thief, Climbing Wall/Belayer + Climber, Restaurant/Red Wines x3, Camping/Fire Pellets), Throne Room (Simba the cat, locked, needs the key from the Cover Thief), Boss room (The Duck-Footed Woman, locked until all fights cleared), and two secret rooms: Angel (Alessia, free item) and Devil (a Malazan character, item costs a heart), found with bombs. Start with 3 bombs.
- Full plan: see the "Room & Enemy Plan" doc Alessia keeps, and `docs/` for step briefs.
