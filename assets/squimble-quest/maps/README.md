# Maps

One `.json` file per map, listed in `index.json`. The file name is the map's name. Other data (tiles, sounds, items, enemies...) works the same way, see the [data README](../README.md).

| File | What it is |
|---|---|
| `default.json` | Blank 80 x 50 map |
| `example.json` | The hub to test things in. The game starts here (`START_MAP` in `maps.js`). Doors to `light-lodge`, `light-castle` and `light-playhouse` (E), the road west to `light-village` and east to `marketplace`, the neon door to `light-city`, the hut, a chest by the spawn with one of every item, training dummies, a pond, lava, spikes and a foggy graveyard |
| `marketplace.json` | The market town, along the hub's east road: twelve stalls round a fountain, shops, a tea terrace, a band on a stage playing the map's own song, a fishing pond with ducks, an old oak, and a garden and windmill up the north path. South of the square are the lanes where everyone lives, a school, an allotment and a green with a bonfire. 75 squimbles live in it, each with a home, a job and a day of their own (see People below). Their kinds are NPC files (`seller-*`, `band-*`, `folk-*`, `chat-*`, `cafe-*`, `fan-*`, `kid-*`) |
| `hut.json` | Inside the hut on `example` |
| `light-city.json` | A neon city at night, always in the rain, in three terraces going down to a canal. The Heights at the top are rich, clean and cold (the hotel, the plaza with the giant holographic koi, an avenue with cars), the Strip in the middle is a night out (the cinema, the arcade, the bar and the club) and the Banks at the bottom are poor and patched (flats, noodles, the pawn shop, the detective's door). One line of stairs runs down the middle and there's an iron stair on each side. Every shop backs on to the terrace above and is no taller than it. Flying cars (sound blocks carrying `spinner-left` and `spinner-right`) keep to a lane each way over the canal, marked by buoys. It's empty on purpose: nobody's about, so the mood comes from the place. Buildings are art deco under the wiring, and no alley is under two tiles wide |
| `city-office.json` | The detective's office, up the stairs on the quay in `light-city`, with the sign outside shining in through the blinds |
| `light-*.json` | Lighting tests: `light-village` (day and night, roads to `light-city` and `light-cave`), `light-cave` (the cave showcase: a mine, a crystal pool and a lava chasm, also through the cave mouth on `example`), and the lodge, castle and playhouse rooms, whose doors lead back to `example` |
| `light-castle.json` | A castle in the snow, through the castle door in `magic-room`. A bridge over a frozen moat (it's slippery, and there are steps up at its west end), then a gatehouse, a hedge maze, a king's garden, graves and a frozen fountain, and up the grand steps the keep, a star tower and a glasshouse |
| `castle-hall.json`, `castle-library.json`, `castle-kitchen.json`, `castle-bedchamber.json`, `castle-vault.json`, `castle-crypt.json`, `castle-observatory.json`, `castle-glasshouse.json` | Its rooms. They join up in loops: hall, kitchen, crypt and back out by the graves; hall, observatory and out by the star tower. The vault is behind a bookcase in the library |
| `wasteland.json` | What's left of somewhere, up to its windows in dust, through the red door in `magic-room`. You come up out of a buried roof. The lamps still lit lead north past half sunk blocks of flats, a flat with no roof and an empty bath, and get taller as more shows, to one short piece of road, a square and two towers leaning on each other. A red door is one that opens. It's always the same late hour, and the view climbs the towers if you stand still in the square (**Look up** and **Gaze up** on an area's look) |
| `wasteland-flat.json`, `wasteland-lobby.json` | Its two rooms: a flat in the long buried block, and the towers' lobby |
| `node-test.json` | Lots of linked warps for testing the warp graph |
| `ai-test.json` | 12 rooms for watching how enemies find their way (smart, careful, reckless, direct). Stand on the planks in each room |
| `combat-test.json` | The training deck, for tuning combat, through the lift pad at the end of the path on `example`. You arrive at the north end of a long hall, in front of the big window, and each room has its name on its back wall. The lobby in the middle of the hall has lockers with every weapon. **North, to measure:** Damage (the teal dummies show damage a second and `damage in hits`, a ring for arcs, a line for jabs, one behind a wall, one that follows you), Knockback (normal, heavy and three light ones, over rulers in tiles), Range (4 to 20 tiles out, a line for piercing, two moving) and Dodge (blue trainers that never die and swing claws, a sword, a spear and an axe, and a lane with arrows coming down it). **By the lobby, to spar:** Duel, Spear, Heavy, Armour (hits never interrupt it), Flank, Swarm, Squad and Open, which is empty for new tests. **South, whole fights:** Cover, Ambush, Hazards, Boss (Freaky Four Fingers), and Horde across the end of the hall. Enemies wait till you come in. **E at any console** starts every fight again with you at full health, and you come back there if you die. Stand on the yellow stripes. Every bay is 24 × 14 floor under its own back wall, so Select, Ctrl + X and Ctrl + V moves one to another slot on the same side of the hall. Low walls are barrier over barrier-face-top over barrier-face, and training mat, barrier and hull draw their own edges |
| `doppler-test.json` | Moving sounds and the doppler effect. Talk to the Sound Guide for a tour |

## Running locally

Maps load with `fetch`, so the game needs a local server (`npx serve .` or VS Code's Live Server). From `file://` you get a blank stand-in map, but **Open file** in the editor still works.

## Making a map

1. In the game press **B** for the editor (needs a role that can build, `PLAYER_ROLE` in config.js).
2. **File > New map**, or just edit the one you're on.
3. Paint tiles and place things from the palette on the right. Tiles, objects and NPCs are in folders: click one to open or shut it, rest the mouse on a square to see it big, and search finds folder names too (`market flower`).
4. **Ctrl + S** downloads `name.json`. Put it in this folder and add the name to `index.json`.
5. Reload, then **M** in dev mode goes through the maps.

**Help > Keys and mouse** in the editor lists every key. The main ones: **N** paint, **X** erase, **L** fill, **R** rectangle, **V** select, **K** pick, **Ctrl + Z/Y** undo/redo, **Space** play from the mouse, **Tab** hide the editor. Right click anything on the map for its settings.

Unsaved changes are kept in the browser (yellow dot by the map's name), and **File > Recover unsaved changes** brings them back after a reload. **Map > Check for problems** finds broken warps, things in walls, walls light gets through and missing names.

## Warps

A warp is a tile, or a box of them, that takes the player somewhere: a door, path, cave, manhole or teleporter. Click to place one tile, or drag to cover a whole path or double door with one warp. Every warp is both an exit and an arrival point, so a house needs two, one leading to the other (like the hut on `example`).

- **Name**: what other warps use to point here. Unique per map.
- **Goes to** / **Arrive at**: the map, and the warp (or spawn point) there.
- **Opens by**: stepping on it, pressing E nearby (works from the next tile, so it can sit on a wall), or one of the two with a show: `teleport`, for a `lift-pad`, and `magic`, for the tiles in front of a `magic-door`.
- **Enemies**: let chasing enemies follow you through.
- **Width** / **Height**: its size in tiles, from its top left. You come out as far along the other end as you went in, so the two ends can be different sizes.

Warps link by **name**, so moving one is fine but renaming breaks links to it (they show red). **Show links** draws every connected warp as a tree, and **Map > World map** shows every map.

## Sound blocks and areas

- **Sound blocks** (Sounds tab): a tile that plays a sound on step, on E, or looping while you're near. The Moving tab makes the sound travel (side to side, past either way, in a circle) for doppler, and Carries takes an object along with it, like a car driving by with its headlights on.
- **Plants** (Objects tab: `tall-grass`, `short-grass`, `daisies`, `fern`, `shrub`...): they go on top of the ground and paint like tiles, with the brush, Rectangle and Fill. Different kinds can share a tile, so flowers can go in grass. They sway, part as you walk through, get cut, and grow back. Dry ones (`wild-wheat`) catch fire and spread it, green ones don't: that's **Fuel** on the Blocking tab, which works on flat things like rugs too. Right click one for its **Plant** tab: height, how thick, stiffness, how long it takes to grow back and its colours.
- **Ducks**: put a `duck-house` by some water and three ducks and their ducklings live on it.
- **Trees** (`tree`, `apple-tree`, `blossom-tree`, `birch`, `fir`) sway in the same gusts as the grass and go see-through while you're behind one. Outside maps with flowers get butterflies, and any plants at all bring birds by day and crickets at night.
- **Areas** (Triggers tab, **area**, drag): a box or oval with its own atmosphere on top of the map's, e.g. fog over the graveyard.
- **Worlds**: every map is in a world and is **outside**, **inside** or **underground** (New map asks). The world has the time of day, the sky, the weather, and a look for each of those places, so a new house in a world is just an inside map and looks right straight away. **Map > New world** asks what kind of world, its days, what it has and its weather, and makes it.
- **Map > Atmosphere** is the one box for all of it: the map's world and place, the world's **Time** and **Weather** (every map in it), and its look's **Light**, **Air**, **Fog**, **Overlay** and **Colour**. The top of each tab says what it changes. Untick "every inside map" on the Map tab for a look just this map has, like a sewer under a city. The preview is a little scene with all of it on: click to walk about, drag the day bar to see another hour, and Lightning strikes. The looks in `atmospheres/` cover every kind of place.

## Colour grading

A **grade** is a finish over a whole map once it's lit. **Map > Colour grading** opens it at the left, and the map changes as you drag:

- **Grade**: pick one to start from, or none. **Save as** a new name to make a copy. The line under it says which other maps use the same one, since they change too. **Amount** is how much of it there is, less at sunset and at night. **Look at** shows another time of day while the box is open, and **Compare** shows the map without it.
- **Light**: brightness, contrast, warmth, how strong the colours are, and a colour to put into the shade and into the light.
- **Hue**, **Strength** and **Lightness**: the same for one colour at a time, reds to pinks.

Save keeps it until the page reloads. **Save and export** downloads its file: put it in `assets/squimble-quest/grades/` and add a new name to `grades/index.json`. Export the map as well if you gave it a different grade. Grades need a graphics card, so without one the map looks like it does with none.

## Floating maps

A map can have a **background**: a picture that shows wherever it has no tiles, like the sky in `magic-room`. Pick one in **File > New map** (it starts as one little island), or for a map you've got in **Map > Atmosphere**, on the Map tab.

- **Islands**: paint any tile. Ground with nothing below it gets rock hanging under it by itself. Erase to get the sky back.
- **Paths**: paint `stepping-stone` (Tiles tab, Magic). They wait down in the dark and come up as you get near. Any tile can do it: tick **Rises** on its Effects tab. **Stone note** on its Footsteps tab is the sound, or none.
- You can't walk on nothing, but you see and shoot across it.

**A new background** is a picture in `backgrounds/pictures/`, a file in `backgrounds/` and its name in `backgrounds/index.json`. The smallest one is `{ "image": "stars.png", "repeat": "both" }`, for a picture that repeats every way. The rest (colours, rock, things floating far off) is at the top of `backgrounds.js`, and `magic-sky.json` uses all of it.

**A new door in `magic-room`**: with Select (**V**) drag round a pair's stones and an island, copy, and paste it 11 rows further down the path. Swap the door (one an odd number of tiles wide, so it stands in the middle), and right click its warp to name it and say where it goes (and point the way back at that name). **Map > Resize** adds room round the edges when it runs out.

## People and their days

Any NPC can have a day: where they go, when, what they do there and what they say. It goes by the clock of the map's world, and everyone on `marketplace` was made this way. **Help > People and their days** in the editor has this too.

1. Put an NPC down (NPCs tab) and right click them. **NPC** has their name, pace, voice and whether they carry a lantern after dark, **Talk** what they say, mutter and chat about, and **Day > Plan their day** opens the planner.
2. **Click the map** to add a stop at the time the yellow line's at. It lands on whatever's there: a door, a bench, behind a stall, in front of one. Hold Shift to put it exactly where you click.
3. In its box pick when they set off, what they do, what they carry on the way, and what they say while they're there (or if you stop them on the way).
4. **Drag a pin** to move it, or **drag the line to it** to make them go round that way (right click a bend to take it out). **Right click a pin** to change it. A red pin says what's wrong, like no way there.
5. Along the bottom is the whole day. Drag a stop to change when it starts, or drag along the hours to see where everyone is by then, in that light. **Space** plays it, and the **x** button is how fast.
6. **Copy day** and **Paste day** give someone else the same one. Ctrl + Z works on all of it. **Done**, then **Ctrl + S** to save the map.

- **Homes**: send someone to a building's door and pick Indoors or In bed. It opens for them, and its windows are only lit while somebody's in and up. For your own building, tick **Door** on the People tab of its object box.
- **Stalls**: one's only open while somebody keeps it, and shows its **Shut** picture otherwise. The **Places** on its People tab are where people stand, and `vend` is behind it.
- **Wander**, **Tag along** (a child behind a parent, indoors and all), **Play tag** and **Do the rounds** move about by themselves once they're there. Wanderers stop at anything with Places on it.
- **Light the lamps** and **Deliver the post** go to every lamp or door as near as **Goes** says, always the nearest one left, and people doing the same one share them out. Lamps somebody lights are dark until they've been and burn out in the morning, and any they missed light themselves when the round's over. Tick **Lamp** on the People tab of an object's box for your own. On a map with no lamplighter they come on by themselves.
- People bring what a job needs with them (a broom, a rod, a sax) and take it home after. **Carries** is for anything else.
- **Walk on** lets people up on part of something solid, like a stage and its steps.
- An NPC with no day does what its file's `does` says all day, or just stands there.
- **Map > Check for problems** lists stops nobody can get to, ones that aren't at a door or a stall, and two people stood on the same spot.

## Lights

Every map is lit, by its look and its world's time of day. **Help > Lights and buildings** in the editor walks through all of this.

- **Lights tab**: lights on their own (`light-<name>`, only seen in the editor) and objects that give off light. **Edit** (or right click one in the palette) changes that kind of light everywhere, **New** makes one, **Export** downloads the files for `lights/`.
- **Right click a light on the map** to change just that one: colour, brightness, reach, where it sits and how high, a bar instead of a point (**Length** and **Lies at**), a beam, flicker and halo. It's saved in the map. **Save as** also makes it a kind of its own.
- **Your own buildings**: Objects tab > **New** (or right click an object) opens the object box: a picture from your computer, a glow picture for its windows, its size and shadow, and each of its lights (Add a light, then where it is, how wide and how bright). **Save and export** downloads its file and pictures for `objects/`.
- The boxes have a preview: a little world lit like the map, with night, dusk, day or cave, **just the light**, and someone to drag about to see their shadow.
- **Indoors**: inside and underground maps get no sky, only their own light. **Light > Bounce and corners** for light bouncing about and darker corners. A light's **Window** tab makes it a window to the sky outside (the sun, moon and lightning come through as a patch shaped like its glass), its **Spot** tab a spotlight throwing a pool or a picture, with its beam showing in the air. `light-lodge`, `light-castle` and `light-playhouse` show each of these.

## Holes and ravines

Paint them with `pit`, in the Ground folder, any shape. The rock and edges work themselves out, and `planks` across one is a bridge. Ground left on its own inside one, even a single tile, stands on a pillar of rock.

A roll clears 3 tiles easily and 4 from right at the edge, but not 5. Walking in costs 20 health and throws you back where you last stood (`PIT` in `pits.js`). Enemies walk round, but anything knocked in is gone, and its dubloons pop back out on your side. Big lungers like brutes can be tricked into charging in.

## Hills

Paint them with the three tiles in the Hills folder. The corners, edges, shadows and heights work themselves out.

- `cliff` is the rock face. Paint it as many rows tall as the hill is high, up to 4. Moving part of it up or down a row makes the hill less straight.
- `cliff-side` is the left or right edge. Run it up the screen from the end of a face.
- `cliff-steps` is the way up. Swap it for part of a face, one row longer at the bottom.

Walking stops at the edge. Rolling jumps off it, and anyone knocked back or batted over it falls and gets hurt, more the higher it is (`CLIFF_FALL` in `cliffs.js`). Enemies jump down after you. Leave clear ground at the foot: with nowhere to land, or a fence along the top, the edge is as solid as a wall.

A hill has no back, so it has to go on up to the top of the map or to a higher hill. **Map > Check for problems** says if the heights don't add up.

## File format

```json
{
  "format": "squimble-quest-map",
  "version": 2,
  "left": -5, "top": -2,
  "spawn": { "x": 16, "y": -5 },
  "world": "meadow",
  "place": "inside",
  "legend": { "..": null, "wa": "wall", "gr": "grass" },
  "rows": ["wa wa wa", "wa gr wa", "wa wa wa"],
  "objects": [{ "type": "chest", "col": 3, "row": -1, "items": ["potion", null], "id": "h5w1zp" }],
  "items": [{ "type": "sword", "col": 0, "row": 1, "id": "m29xbe" }],
  "enemies": [{ "type": "grunt", "col": 4, "row": 0, "ai": "careful", "id": "a3pv7k" }],
  "npcs": [{ "type": "villager", "col": -3, "row": 0, "voice": "old-man", "id": "r1y8sj", "name": "Bert", "day": [{ "at": 7.5, "does": "sweep", "x": 210, "y": -80 }, { "at": 21, "does": "sleep", "x": 48, "y": 74 }] }],
  "warps": [{ "name": "front", "col": 0, "row": 2, "to": "house", "toWarp": "exit", "activate": "interact" }, { "name": "path", "col": 9, "row": -1, "rows": 3, "to": "town", "toWarp": "gate" }],
  "areas": [{ "atmosphere": "graveyard", "col": 1, "row": -1, "cols": 4, "rows": 3, "shape": "box", "fade": 1, "strength": 100 }],
  "sounds": [{ "sound": "coin", "col": 3, "row": 0, "activate": "step" }]
}
```

- `world` and `place` (`inside` or `underground`, left out outside) pick its look. `"atmosphere": "playhouse"` gives it one of its own instead.
- `"background": "magic-sky"` is what its empty tiles show, only if it has one.
- `"grade": "fresh-meadow"` is its colour grade, a finish over the whole map once it's lit, only if it has one. See [Colour grading](#colour-grading).
- `rows` are tile codes separated by spaces, mapped to tile names by `legend` (`..` is empty).
- `left`/`top` is the top-left tile; tile (0, 0) is the middle of the world. `spawn` is in pixels.
- Lists that are missing are just empty. Spawn settings like `ai`, `voice`, `holds`, `wears` and `stats` are only there when they differ from the kind's.
- An NPC's `day` is its stops in order: `at` is the hour they set off (7.5 is half past seven), and `x` and `y` where their feet go, px. The rest is at the top of `routines.js`.
- `id`s are made by the editor so a save game can name things. Leave them out when adding by hand and the game makes them.
- The full format is at the top of `js/squimble-quest/mapfile.js`.

## If something goes wrong

- **Map isn't in the M list:** is it in this folder, in `index.json` and running through a server? The console (F12) says what failed.
- **"This warp is broken":** it points at a map or warp name that doesn't exist. Right click it to fix.
- **Things missing from a map:** it uses a name the game doesn't know (renamed file, or not in its `index.json`). The console lists them.
