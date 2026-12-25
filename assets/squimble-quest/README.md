# Squimble Quest data

Everything the game is made of lives here, one JSON file per thing named after it (`enemies/grunt.json` is the grunt). Each folder's `index.json` lists the names to load, in palette order. A file only holds settings that differ from the defaults.

| Folder | One file per | Guide |
|---|---|---|
| `tiles/` | kind of ground (pictures in `normal/` and `dual-grid/`) | [tiles README](tiles/README.md) |
| `sounds/`, `voices/` | sound, or NPC voice (audio files in `sounds/files/`) | [sounds README](sounds/README.md) |
| `music/` | song: an mp3, and when each instrument plays so a band can play along | top of `music.js` |
| `items/` | item, with its weapon inside | top of `items.js`, `weapons.js`, `guns.js` |
| `objects/` | kind of object (tables, chests, buildings...) | top of `objects.js`, editor object box (Objects tab New/Edit) |
| `enemies/` | kind of enemy, with its own weapon | top of `enemies.js` |
| `npcs/` | kind of NPC, what they say and what they do all day (`does`) | top of `npcs.js`, `townsfolk.js` |
| `parts/` | piece of a character's look. a body with an `armless` sheet holds and swings things in its paws | top of `looks.js`, `poses.js` |
| `particles/` | particle effect (pictures in `particles/pictures/`) | top of `particles.js` |
| (fire) | fire is a particle effect with the fire shape (`fire`, `campfire-fire`, `spirit-fire`...) feeding one sheet of fire over the map, burnt by objects with `fire`, tiles with `burnFire`, painted in the editor | top of `fire.js` |
| `atmospheres/` | look: light, air, fog, colour and sound, for outside, inside, underground or an area | editor Map > Atmosphere, top of `atmosphere.js` |
| `lights/` | kind of light (lamp, neon, window, spotlight...), a point or a bar, named by objects (each with its own spot and settings), tiles and items, or placed on its own as `light-<name>`. Stained glass and spotlight pictures in `lights/glass/` | editor Lights tab, the object box (Objects tab New/Edit), Help > Lights and buildings, top of `lighting.js` |
| `worlds/` | world: its maps' time of day, sky, weather, and looks outside, inside and underground | editor Map > New world and Map > Atmosphere, top of `worlds.js` |
| `grades/` | colour grade: a finish over a whole map once it's lit | [maps README](maps/README.md#colour-grading), top of `grading.js` |
| `backgrounds/` | picture behind a map that shows through its empty tiles, for places that float (pictures in `backgrounds/pictures/`) | [maps README](maps/README.md#floating-maps), top of `backgrounds.js` |
| `maps/` | map | [maps README](maps/README.md) |

## Adding something

1. Put its file in the folder (exported from the editor, or a copy of a close one).
2. Add its name to that `index.json`, without `.json`.
3. Reload.

The editor's **Export** buttons download only what's new or changed and say which names to add. Enemies, NPCs and objects can't be made in the editor yet, so copy a file.

## Adding art

Everything is drawn as shapes until it has a picture. A picture setting is a path from the site root, or a sheet:

```json
"walkImage": { "image": "assets/squimble-quest/enemies/grunt-walk.png", "frames": 6, "fps": 10, "directions": 4 }
```

Sheet settings: `frames` (across, 1), `fps` (8), `loop` (true), `directions` (rows: 1, 4 or 8), `mirror` (flip facing left), `scale` (game px per picture px, default `ART_SCALE`), `edge` (UI box border that doesn't stretch).

Pictures draw at their own size, bottom middle on the feet, never stretched to the hitbox.

| Thing | Settings | Where |
|---|---|---|
| Player, enemy, NPC | `image`, `walkImage`, `attackImage`, `hurtImage`, `rollImage`, `deathImage` (NPCs also `portrait`) | `PLAYER` in config.js, or its file |
| Item | `image`, `heldImage` (a weapon being swung, pointing right, with `hands` 2 if it takes both), `wornImage` | `items/` |
| Weapon | `swingImage`, `arrowImage` (pointing right) | the item's `weapon` |
| Object | `image`, `openImage`, `"standing": true` for tall things, `glowImage` for the parts that glow in the dark | `objects/` |
| Tile | `texture`, `variants`, `frames` | tile editor |
| Particles | `picture` | particle editor |
| UI, buttons, font | `UI_ART`, `BUTTON_STYLES`, `GAME_FONT` | config.js |

Missing state pictures fall back to `image`. Full details at the top of `art.js`. The editor's Help > Art guide shows all of this with pictures: sizes, floors, dual grid tilesets, walls, objects, character sheets and where the files go.

## Checking

`node js/squimble-quest/tests/run.js`. `data-check.js` finds files missing from an index (and the other way round), and `catalogue-check.js` finds typo'd settings, missing names and missing pictures.

A new kind of data is a folder in `DATA_KINDS` plus a `DataFiles.register()` call (`datafiles.js`).
