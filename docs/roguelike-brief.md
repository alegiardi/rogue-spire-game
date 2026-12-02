# Step 2 brief: the roguelike floor (Isaac part)

Branch: `roguelike`. Read `CLAUDE.md` first for project context and rules.

## Goal
Turn the single test fight into a full run. Max walks around an Isaac-style floor, walking into a room he hasn't beaten starts a card fight, and the run goes start room → fights → (throne / secret rooms) → boss → placeholder ending. Content (real enemies, items, card rewards, dedication screen) comes in a later step. Use placeholders where needed, clearly marked `TODO(content)`.

## Decisions Alessia has made
1. **Walk inside rooms** (Isaac-style, top-down). Arrow keys **and** WASD. Walking through a doorway moves to the next room.
2. **Start in a safe, empty room** (no fight). Alessia will make its art.
3. **Difficulty follows distance:** the closer a fight room is to the start, the easier it is. The **throne room is always close** to the start (at most 2 rooms away).
4. **Simba (the throne room) offers exactly one special card**, which he holds above his head. There are 3 special cards in the game; each run Simba holds one of them at random. The throne room stays **locked until Max has the key** dropped by the Cover Thief (Bedroom fight).
5. **The boss door is locked until all 5 fights are cleared.**
6. Angel and Devil rooms are **hidden until revealed with a bomb** next to the right wall. Secret walls show a faint crack as a hint. Max starts with **3 bombs**.
7. **Cleared rooms stay cleared:** walking back in never starts a fight again.
8. The layout is **random every run, but always has the same set of rooms.**

## Rooms on the floor
| Room id | Type | Notes |
|---|---|---|
| `start` | start | Safe room, where every run begins |
| `living_room` | fight | Sandwich. Difficulty rank 1 (closest) |
| `bedroom` | fight | Cover Thief. Rank 2. **Drops the throne key** |
| `climbing_wall` | fight | Belayer + Climber. Rank 3 |
| `restaurant` | fight | Red Wines x3. Rank 4 |
| `camping` | fight | Fire Pellets. Rank 5 (furthest) |
| `throne` | throne | Simba + 1 special card. Locked: key |
| `boss` | boss | Duck-Footed Woman. Locked: all fights cleared |
| `angel` | secret | Hidden. Placeholder reward: +1 soul heart (10 soul HP) |
| `devil` | secret | Hidden. Placeholder screen: "Deal coming soon" |

Put these in a new editable data file **`data/rooms.js`**: id, display name, type, background image file (e.g. `room_living.png`), encounter id (fight/boss rooms), difficulty rank, and any special flags (`dropsKey: true`). Follow the comment style of the other data files.

Encounters that don't exist yet (climbing wall, camping, boss) get **placeholder encounters** in `data/enemies.js` that reuse existing enemies (e.g. two Sandwiches), marked `TODO(content)`. Don't build the new enemies in this step.

Add **3 placeholder special cards** to `data/cards.js` with a field like `special: 'throne'` so the throne room can find them. Give them fun placeholder names Alessia can rename.

## Architecture
Keep the existing style (IIFE globals, classic scripts, logic separate from DOM).

- **`map.js` (pure logic, no DOM):** the floor generator. Testable in Node.
- **`explore.js`:** the room view: drawing the room, the movement loop, doors, bombs, minimap, HUD.
- **`game.js`:** a small **scene manager** plus the **run state**. Scenes: `explore`, `fight`, `throne`, `angel`, `devil`, `gameover`, `ending`. Only the active scene receives keyboard input (the fight uses `E` for end turn, explore uses it for bombs, so they must not both listen).
- **Run state** (lives across scenes): `hp, maxHp, soulHp, deck (card ids), bombs, keys, map, currentRoomId, clearedRooms, seed`.
- **Refactor the fight so `game.js` can start it:** something like `UI.startFight(encounterId, runState, onEnd)` where `onEnd('won' | 'lost')`. Health (`hp`, `soulHp`) is copied back into run state after a fight, and the fight uses the run's deck. Keep the current test dropdown but only show it in **debug mode**. Avoid rewriting `engine.js` and `drag.js`; small additions are fine if needed.

## Map generation (`map.js`)
- Grid such as 9×9, start at the centre.
- Build the 8 visible rooms (start + 5 fights + throne + boss) Isaac-style: repeatedly pick a random existing room and try to add a neighbour in a random direction, **only if that new cell would have exactly one existing neighbour**. This makes branching corridors instead of blobs or loops.
- **Constraints (if any fail, regenerate with the next attempt):**
  - Boss = the dead end (room with one neighbour) **furthest** from the start, at least 3 steps away.
  - Throne = a dead end **1–2 steps** from the start (not the boss).
  - The remaining 5 rooms are fights, **assigned by distance from start**: nearest gets rank 1 (living room), furthest gets rank 5 (camping). Break ties randomly.
  - Locks are never impossible: the throne key comes from the Bedroom fight, which must be reachable without passing through the throne or boss rooms. (With a tree layout this holds as long as throne and boss are dead ends, but check it in the test.)
- **Secret rooms:** pick 2 different empty cells adjacent to at least one visible room, **not adjacent to the boss room or the start room**, and not adjacent to each other. Each connects to exactly **one** chosen neighbouring room through a hidden door; that room's wall gets the cracked-wall hint.
- Use a **seeded random number generator** (e.g. mulberry32) so a run can be replayed from its seed. New run = new random seed.
- Output a plain object: rooms with grid position, room id/type, distance, and a list of doors (direction, target, kind: `normal | locked_key | locked_boss | secret`).
- **Add `tests/map_test.js`** (Node, like `tests/sim.js`): generate 10,000 seeds and assert every constraint above, that every room is reachable, and that generation never fails. It must print `problems: 0`.

## Exploring (`explore.js`)
- **Room size: 960×540 px** (16:9). Background image from `art/` (e.g. `art/room_living.png`). If the image is missing, show a plain coloured floor with the room name, so the game always works without art. Walls ~60 px thick around the edge; doors are gaps in the middle of each wall that has a connection. (Tell Alessia the room art size so she can make her PNGs at 960×540.)
- **Movement:** `requestAnimationFrame` loop with **delta time** (speed in px/second, ~280), held-key tracking with keydown/keyup, diagonal movement normalised. Max is a placeholder emoji 🧑 until art exists. Keep it simple: collide with the walls' inner edges only; you can only leave the floor area through an **open** doorway.
- **Doors:** open, locked (show a lock, and on bumping into it a short message like "Locked: you need a key" / "Defeat every room first"), hidden secret (looks like a wall with a faint crack), revealed secret (a broken-wall doorway). Locked throne door + a key → it unlocks automatically when Max walks into it (key count −1).
- **Room transitions:** walking through a door switches to the neighbouring room and places Max just inside the opposite door. A quick fade is nice but optional.
- **Fights:** entering an uncleared fight/boss room → a short beat (about 0.5 s showing the room) → fight scene. **Win:** mark it cleared, return to that room with Max where he entered, award the key if the room `dropsKey`, and show a small "+1 key" message. **Loss:** game over scene with "Try again" (a new run with a new seed).
- **Bombs:** `E` or `Space` drops a bomb at Max's feet (if bombs > 0). It goes off after ~1 s with a simple CSS explosion. If the explosion is within ~120 px of a cracked wall, that secret door is revealed. Bombs don't hurt Max (keep it simple).
- **HUD:** hearts (reuse the heart drawing from `ui.js`; move it somewhere shared rather than copying it), bomb count, key count.
- **Minimap** (top-right, Isaac-style): visited rooms filled in, the current room highlighted, unvisited rooms adjacent to visited ones shown as outlines. Icons once seen: 👑 throne, 💀 boss, and 😇 / 😈 for secret rooms only after they're revealed. Hidden rooms must never appear before they're found.

## Special rooms (placeholders are fine)
- **Throne:** Simba (placeholder 🐱, art later: `simba.png`) with this run's special card floating above his head (reuse the card HTML from the fight UI). Walking up to it (or pressing `E` nearby) adds it to the deck with a small "Added to your deck" message. Once taken it's gone, and the room counts as visited.
- **Angel:** "An angel smiles at you" + 1 soul heart, given once. `TODO(content)`: real items.
- **Devil:** a placeholder "The devil's deals are coming soon" message. `TODO(content)`.
- **Boss:** after the win → **ending scene** placeholder ("You beat the Basement! Dedication coming soon") with "Play again". `TODO(content)`: the real ending/dedication screen.

## Debug mode
Turn it on by opening `index.html?debug`, or with a `DEBUG` flag in `data/player.js`. In debug mode:
- show the seed, and the whole map on the minimap (including secret rooms)
- a key to instantly win the current fight (e.g. `W` held + click, or a debug button)
- the old test-fight dropdown

This is essential for Alessia (and you) to test quickly without playing every fight.

## Build order (commit after each step on `roguelike`)
1. `game.js` scene manager + run state; refactor the fight into a callable scene. The game still works (start a run → straight into a test fight).
2. `map.js` + `data/rooms.js` + `tests/map_test.js` passing.
3. `explore.js`: draw rooms, movement, walls, doors, room transitions (no fights yet).
4. Fights from rooms, cleared rooms, key drop, locked throne and boss doors, game over.
5. Bombs + secret rooms.
6. HUD + minimap.
7. Throne / angel / devil / ending placeholders + debug mode polish.
8. A full playthrough checklist (below). `node tests/sim.js` and `node tests/map_test.js` both `problems: 0`.

After each step, tell Alessia in plain words what was built, how to test it (exact steps) and what success looks like.

## Playthrough checklist (done = all true)
All checked on 2026-12-02 (browser playthroughs + both Node tests at `problems: 0`).
- [x] New run starts in the safe start room with 5 hearts, 3 bombs, 0 keys
- [x] Arrow keys and WASD both move; Max can't walk through walls or locked doors
- [x] Entering each fight room starts the correct encounter; re-entering after winning doesn't
- [x] The nearest fight is the Sandwich and the furthest is Camping (check a few seeds in debug)
- [x] The throne is ≤ 2 rooms from the start, locked until the Cover Thief's key, and Simba's card joins the deck and shows up in later fights
- [x] The boss door stays locked until all 5 fights are cleared
- [x] A bomb next to the cracked wall reveals the secret door; a bomb elsewhere doesn't; you can't bomb with 0 bombs
- [x] The minimap never shows secret rooms before they're revealed (outside debug)
- [x] Health carries over between fights; losing a fight → game over → "Try again" starts a fresh run
- [x] Beating the boss → ending placeholder → "Play again" works
- [x] No console errors at any point
