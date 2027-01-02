# Squimble Quest

Top-down RPG in p5.js (1.11, global mode) and plain JS, played at `squimble-quest.html`. No build step: the page loads every file with `<script>` tags in order and they share globals. `sketch.js` is the game loop and its header lists every file. Most files open with a header explaining how they work, so start there.

Worlds (forest, underwater, volcano, desert, snow, space...) are sets of maps, each with an atmosphere for its fog, colour, weather and sound, so a new world is mostly data, not code.

## Running

Maps load with `fetch`, so serve the portfolio root, e.g. `py -m http.server 8765`, then open `http://localhost:8765/squimble-quest.html`.

## Keys

- on the title screen, click a button, or **up / down** then **Enter**. **B** and **`** skip it (`TITLE.show` in `titlescreen.js` turns it off). **Test**, in its corner, looks down at the bed for the character creator to come, and back
- **Esc** pause menu (volumes, sound/screen/assist settings, key changes, saved in `sq-settings`, and **Main menu** back to the title screen, where Play carries on)
- **E / I** inventory, **Q** drop, **Space** or **Shift** dodge roll, **F** full screen, **F8** marks a laggy moment for the speed report
- in the inventory: drag a stack to move it all, right drag for half, **Shift** drag for one, and the wheel while dragging for more or fewer. **Shift** click sends a thing to the open chest and back, on or off you, or between the hotbar and the bag
- click with a potion held to drink it
- hold the mouse to keep a gun firing
- **`** or **Ctrl + D** dev mode, then **H** dev menu, **M** next map, **T** teleport, **G** grid, **P** AI routes, **[ ]** shaders, **J** lighting on and off (**Shift + J** just the light)
- **B** map editor

Dev mode and the editor come from `PLAYER_ROLE` in config.js (`developer` gets both). **Set it to `'player'` before shipping.**

## How the code is written

- Smallest thing that works, nothing "for later".
- Keep multiplayer possible when it's free: only `sketch.js` reads input, characters take `{ move, aim, attack }`, find players with `nearestPlayer()`, keep per-player state on the player, plain data for game state, randomness through `randomBetween()`. Spots that would need changing are marked `multiplayer:`.
- In-game UI (`ui.js`, `button.js`, `textfield.js`, `formbox.js`), never `prompt()`/`alert()`.
- The game is 960 x 540 game px (`GAME_W`/`GAME_H`) whatever size it's shown. Place UI from those, not fixed numbers.
- Comments: lowercase, British spelling, say why not what, plain keyboard characters. `shortcut:` marks a known corner cut and what to do when it matters.

## Data files

Everything that isn't behaviour is a JSON file in `assets/squimble-quest/<kind>/` with an `index.json` listing names in order (`datafiles.js`, guide in [assets/squimble-quest/README.md](../../assets/squimble-quest/README.md)). Files only hold non-default settings, so every new setting needs a default in its kind's `X_DEFAULTS`. Behaviour stays in code and files name it (an enemy's `ai` is an `ENEMY_AIS` key). Editor Export only downloads what changed.

## Where things live

| System | Files |
|---|---|
| Maps, warps, ids | `maps.js`, `mapfile.js` (format), `tilemap.js`, `warps.js`, `teleport.js` (what a teleporter does to you), `magicdoor.js` (what the magic door does), `warpgraph.js` |
| Tiles, dual grid, liquids | `tiles.js`, `tileeditor.js`, `dualgrid.js`, `cliffs.js` (hills and how high the ground is), `pits.js` (holes and ravines), `wakes.js`, `surface.js`, `bottom.js` (the bottom seen through them), `footprints.js`, `rain.js` (wet ground, puddles), `mist.js` (low mist, set in a look) |
| Plants (grass, flowers, shrubs) | `plants.js`, kinds are objects with a `plant` setting. The light on them is in `lightplants.js` |
| Trees | objects with `tree` on (objects.js): a few different trees on a sheet, blown about px by px in the grass's wind, `Plants.swayed()`. `shadowImage` is them cut across every so far up, which their shadows are laid from (`laySlices()`; carts, tables and stalls have one too, for their legs, wheels and awnings, and so do enemies that lie along the floor, `lyingShape()`), `crown` shades the ground, `groundImage` is what's fallen under them, `Plants.shake()` when they're hit, `Plants.treeOpening()` while you're behind one |
| Lily pads | `lilypads.js`, objects with a `pads` setting |
| Butterflies, birds, birdsong, crickets | `critters.js`, on any outside map with plants |
| Ducks | `ducks.js`, on the water by any `duck-house` |
| The view of a planet out of the training deck's window | `spacewindow.js`, for any object with `outlook` |
| Backgrounds: what empty tiles are holes onto, the rock floating islands hang on, and stepping stones | `backgrounds.js`, for any map with a `background`, `rises` tiles, files in `backgrounds/` |
| Dubloons, the money | `DUBLOONS` and `Drops` in `inventory.js`, an item's `money`, an enemy's `dubloons`, `Player.takeDubloons()` |
| Torches, lanterns and flashlights in the hand | `heldlights.js`, an item's `heldLight` |
| Townsfolk: jobs, hobbies, strolling about, kids playing tag | `townsfolk.js`, an NPC's `does`, and objects' `visit` and `sells` for where strollers go |
| An NPC's day: where they go, when, doors, stalls opening and shutting, lit windows | `routines.js`, a `day` on the NPC in the map file. `dayplanner.js` is the editor's planner for it |
| NPCs talking: the text box, and words floating over them | `dialogue.js`, `chatter.js`, an NPC's `dialogue`, `mutters` and `chats` |
| Characters, AI | `character.js`, `behind.js` (the outline behind things), `player.js`, `enemies.js`, `npc.js`, `pathfinding.js`, `tactics.js` (fighting styles) |
| Combat | `weapons.js`, `swings.js`, `batting.js`, `pan.js`, `poses.js`, `guns.js`, `watergun.js`, `goo.js` (what melting enemies leave on the floor), `weaponeditor.js`, `items.js`, `itemglow.js` |
| Inventory, chests | `inventory.js`, `storageeditor.js`, `interact.js` |
| Art and looks | `art.js`, `looks.js` |
| Music over a whole map | `music.js`, songs in `assets/squimble-quest/music/`, picked by the map's look |
| Sound | `sound.js`, `soundblocks.js`, `soundeditor.js` |
| Effects | `particles.js`, `atmosphere.js`, `worlds.js`, `lighting.js` (split by topic, file map in its header), `groundshade.js` (the shade where things meet the floor) |
| Speed: lighting on the graphics card, High to Lowest graphics, and how Automatic picks | `glcanvas.js`, `graphics.js` |
| Why it's slow on someone else's computer: the pause menu's Speed tab, a test and a report they can send | `speed.js` |
| UI | `ui.js`, `button.js`, `uilook.js`, `textfield.js`, `formbox.js`, `hud.js`, `pausemenu.js`, `access.js` |
| Editor | `editor.js`, `palette.js` (folders, tile pictures), `editormenu.js`, `edittools.js`, `edithistory.js`, `mapcheck.js`, `artguide.js` (Help > Art guide) |
| Title screen | `titlescreen.js`, pictures in `assets/squimble-quest/title/` |
| Loading a region of maps when you first go there, and the fall through space while it does | `falling.js`, a map's `region` (its `world` without one) |
| One file of all the data for the live site | `tests/bundle.js` makes `all.json` from the data files. localhost reads the files themselves |
| Dev mode | `debug.js` |

## Rules to keep

- Change maps only with `loadMap(name, warpName)`.
- Anything that moves the player without walking calls `Warps.arrived(player, worldMap)` after, or a step warp under them fires.
- The live characters are the globals `enemies` and `npcs`. `npcs` is only who's out and about; `map.npcs` is everyone, indoors too. `map.characters` is only current for maps the player isn't on.
- Design (tiles, objects, spawns, placed items, chest contents, warps) is what Export saves. Progress (characters, drops, chest inventories, player) is memory only.
- The editor always shows the design: opening it respawns characters and restocks items.
- Anything that comes off a character (a shot, a flash, particles) gets its height from `drawnUp()` in `character.js`, never from `feetBelowCentre()` alone. It knows how far they're sunk into a liquid, which the body and what it holds are drawn lower by.
- Make placed things only with `addObject()`, `addItem()`, `addSpawn()`, and change them in place, so they keep their `id`.
- A map's name is its file name, and warps link by name. Renaming breaks links (they show red in the editor).
- The world is drawn with one px for each art px (`worldCanvas()` in `sketch.js`), then scaled up. Anything but text goes in `drawScene()` or `drawBars()` so it's on that grid. What has to be drawn over it goes through `onArtGrid()`, in sizes that are whole art px (`ART_SCALE`). Scrolling is still smooth: the sheet's moved by what's left of the camera's rounding (`layWorld()`), and what keeps up with the camera is laid again where it really is or it shakes: you and enemies (`Steady`) and far backgrounds (`Backgrounds.lay()`).
- A canvas kept from frame to frame gets wiped if the graphics card resets, so anything new that keeps one goes in `remakePictures()` (`art.js`).
- A new file needs its `<script>` tag in `squimble-quest.html` and a line in sketch.js's list, same order.

## Adding things

- **Tiles, sounds, particles, atmospheres, maps:** make them in the editor and Export, or copy a file and add its name to `index.json`.
- **Items, enemies, NPCs, objects:** copy a file in their folder (headers of `items.js`, `enemies.js`, `npcs.js`, `objects.js` explain the settings).
- **Traps that lie on any ground:** an object with `damagePerStep`, like `objects/spikes.json`. It paints with the brush. Anything that hurts without attacking goes through `Character.harm()` (or `sear()` for damage by the second), which shows and sounds it: the kinds are `HARM` in `config.js`.
- **Plants:** copy `objects/tall-grass.json` (settings in `PLANT_DEFAULTS`, plants.js), or change one's Plant tab in the object box. A new head is a text grid in `PLANT_HEADS`.
- **A setting:** a line in that kind's settings list (`PLANT_SETTINGS`, `TILE_BEHAVIOURS`, `HIT_SETTINGS`, `SOUND_SETTINGS`, `PARTICLE_SETTINGS`, `ATMOSPHERE_SETTINGS`, `ENEMY_SPAWN_STATS`, `GAME_SETTINGS`), which also makes its editor row.
- **An attack type:** a class beside `MeleeSwing`/`Jab`/`Arrow` and a `WEAPON_ATTACKS` line. Hits go through `hitWith()`.
- **Something for townsfolk to do:** a line in `FOLK_DOINGS` (townsfolk.js), then pick it in the day planner, or put it in `"does"` in an NPC's file or `"visit"` in an object's. What it's called and its colour are in `DAY_NAMES` and `DAY_KINDS` (dayplanner.js), what they bring for it in `WORK_TOOLS`, and one done all over the map is a line in `ROUNDS`.
- **A home:** `"door"` in a building's file (top of `objects.js`), or the People tab of its box.
- **Something for NPCs to say in passing:** `mutters` (to themselves) or `chats` (with another NPC close by) in an NPC's file (top of `npcs.js`).
- **An area's own colours:** a set in `MAP_COLOURS` (`mapcolours.js`) and a sky in `LIGHT_SKIES` (`lightkinds.js`), then pick them in Map > Atmosphere (Colour and Light tabs). The pngs stay as they are.
- **A map's colour grade:** Map > Colour grading in the editor (`gradeeditor.js`), then its file goes in `grades/`. What each setting does is at the top of `grading.js`. It goes over the whole lit world but not the ui, fades at dusk and night, and needs a graphics card.
- **A song:** an mp3 and a json in `music/` (top of `music.js`), its name in `index.json`, then pick it on the Air tab of Map > Atmosphere.
- **An AI:** a function beside `chasePlayer` plus an `ENEMY_AIS` line.
- **Something to press E on:** a line in `INTERACTABLES` (interact.js).
- **An editor command or tool:** `EDITOR_COMMANDS` + `EDITOR_MENUS`, or `EDITOR_TOOLS`.
- **A key:** `KEYS` in config.js, then `Input.wasPressed('action')`.
- **Something on the HUD:** a block in `HUD` (config.js) for where it sits and how it looks, and its draw function in `HUD_PIECES` (hud.js).

## Known issues

- No saving yet: progress resets on reload, so placed items and chests refill.
- Dying is a placeholder and where you respawn is undecided (`Player.respawn()`): the map's spawn, or the last console used on it (`"resets"` in an object's file, like the training deck's).
- Placeholder art is coloured shapes; a character's rectangle is its hitbox.
- NPCs can be hurt by tiles but don't die properly.
- Renaming a warp breaks warps to it; nothing stops a warp or spawn ending up on a wall (Map > Check for problems lists them).
- Pixel art gets uneven pixels at non-whole zooms; full screen at 1080p and 4K is exact.
- More in the headers of `pathfinding.js`, `sound.js`, `weapons.js` and `lighting.js`.

## Checks

`node js/squimble-quest/tests/run.js` runs every check (silent when they pass; `run.js sound` runs just those). New checks load game files with `load()` from `tests/load.js`.

For real behaviour, drive it in a browser with playwright: clicks are in 960 x 540 game px from the canvas box, the first click only focuses it, and for frame-by-frame tests call `noLoop()` then set `window.deltaTime = 1000 / 60` before every `draw()`.
