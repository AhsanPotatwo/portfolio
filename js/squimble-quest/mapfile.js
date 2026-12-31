// saving and loading map files (the guide is assets/squimble-quest/maps/README.md). they're json. the
// tiles are rows of short codes so you can see the map's shape in the file, and objects (objects.js)
// are a list, since they can share tiles and cover more than one:
//
//   {
//     "format": "squimble-quest-map",
//     "version": 2,
//     "left": -20,                          left edge column (tile coords)
//     "top": -12,                           top edge row
//     "spawn": { "x": 0, "y": 0 },          player start, world pixels
//     "atmosphere": "playhouse",            a look of its own (atmosphere.js), only if it isn't its world's
//     "world": "meadow",                    its world: clock, sky, weather, looks (worlds.js), only if in one
//     "region": "village",                  the maps it's loaded with (falling.js), only if not its world's
//     "place": "inside",                    inside or underground (PLACES in worlds.js), left out outside
//     "background": "magic-sky",            what its empty tiles are holes onto (backgrounds.js), only if it has one
//     "legend": {                         code: tile
//       "..": null,                         always empty
//       "gr": "grass",
//       "wa": "wall"
//     },
//     "rows": [                             tiles, top row first, codes split by spaces
//       "wa wa wa wa wa",
//       "wa gr gr gr wa",
//       "wa gr .. gr wa"
//     ],
//     "objects": [                          each one's top left tile
//       { "type": "table", "col": -1, "row": -11, "id": "3kx9qa" },
//       { "type": "chest", "col": 2, "row": -11, "items": ["potion", null, "sword"], "id": "p02jfm" }
//                                           what starts in one with storage, a name or null per slot,
//                                           only if anything does (StorageObjects.fill() in inventory.js)
//       { "type": "light-red", "col": 4, "row": 2, "light": { "colour": "#ff8800", "length": 64, "x": 8 }, "id": "k3s0ab" }
//                                           a light changed in the editor: its own light settings
//                                           (placedLight() in lightkinds.js), only ones that differ
//     ],
//     "items": [                            items lying on the ground (Drops.restock() in inventory.js),
//       { "type": "sword", "col": 4, "row": -9, "id": "c81nzr" }    only if there are any
//     ],
//     "enemies": [                          start tiles (enemies.js), ai only if picked (ENEMY_AIS),
//       { "type": "dummy", "col": 3, "row": -3 },    sound (a SOUNDS name it loops) only if picked
//       { "type": "grunt", "col": 6, "row": -3, "ai": "careful", "sound": "bee" },
//       { "type": "grunt", "col": 8, "row": -3, "follows": false }  follows (through warps) only if picked
//       { "type": "grunt", "col": 9, "row": -3, "hitParticles": "sparks", "deathParticles": null }
//                                           particle effects (particles.js) only if picked, null is none
//       { "type": "grunt", "col": 10, "row": -3, "wears": { "feet": "speedy-shoes" } }
//                                           items it wears by EQUIPMENT_SLOTS key (inventory.js), only if any
//       { "type": "grunt", "col": 11, "row": -3, "holds": "bow" }
//                                           an item it holds instead of its own weapon, only if picked.
//                                           null is empty hands
//       { "type": "grunt", "col": 12, "row": -3, "stats": { "maxHealth": 120, "sightRange": 300 } }
//                                           its own ENEMY_SPAWN_STATS (enemies.js), only ones that differ
//                                           from its kind's
//     ],
//     "npcs": [                             start tiles (npcs.js), voice (VOICES), sound and look only if picked
//       { "type": "villager", "col": -3, "row": -3 },
//       { "type": "villager", "col": 2, "row": -3, "voice": "old-man" },
//       { "type": "squimble", "col": 4, "row": -3, "look": { "parts": { "body": "squimble-body" } } }
//                                           its own look (looks.js) instead of its kind's, only if picked
//       { "type": "squimble", "col": 6, "row": -3, "name": "Dusty", "dialogue": [...], "mutters": [...], "chats": [...],
//         "lantern": true, "pace": 0.8, "day": [{ "at": 7, "does": "sweep", "x": 210, "y": -80, "faces": "left" }, ...] }
//                                           its own name, lines, day (routines.js)... only if picked (NPC_OWN, npcs.js)
//     ],
//     "warps": [                            (warps.js)
//       { "name": "hut", "col": -11, "row": -5, "to": "hut", "toWarp": "exit", "activate": "interact", "enemies": true },
//       { "name": "path", "col": 23, "row": -1, "rows": 3, "to": "town", "toWarp": "gate" }
//                                           cols and rows are its size in tiles, only if they aren't 1
//     ],
//     "areas": [                            atmosphere areas (atmosphere.js): a box or oval of tiles
//       { "atmosphere": "graveyard", "col": 24, "row": -8, "cols": 16, "rows": 14, "shape": "box", "fade": 3, "strength": 100 }
//     ],
//     "sounds": [                           sound blocks (soundblocks.js), a sound's name.
//       { "sound": "splash", "col": 2, "row": 4, "activate": "step" },    move, distance, speed and show
//       { "sound": "car", "col": 0, "row": 9, "activate": "loop", "move": "past", "distance": 40, "speed": 14 }
//       { "sound": "car", "col": 0, "row": 9, "activate": "loop", "move": "past", "distance": 40, "speed": 14, "carries": "car-red-right" }
//                                           carries: an object it takes along (soundblocks.js), only if moving
//     ]                                                                  only if it moves or is seen
//   }
//
// every object, item, enemy and npc has an "id" last, unique on the map and kept for good, which a save
// game will name them by (takeId() in tilemap.js explains). the editor makes them, so leave them out of
// anything written by hand: the game gives each one an id and asks you to save the map in the editor
//
// exported codes are 2 characters taken from the tile's name where possible (gr for grass, wt for
// water because wa is already wall), so there are thousands to go round. codes typed by hand can be
// any length, as long as they're split by spaces.
// version 1 files (one character per tile, no spaces, no objects) still load.
// a map's name is its file name, so forest.json is "forest"

const MAP_FORMAT = 'squimble-quest-map';
const MAP_VERSION = 2;

const EMPTY_CODE = '..';
// used for codes when the tile's name doesn't give a free one
const CODE_CHARACTERS = 'abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// ---------- map to file data ----------

function mapToData(map) {
  // a code for each kind of tile the map uses
  const legend = { [EMPTY_CODE]: null };
  const codeFor = {};
  for (const name of new Set(map.tiles)) {
    if (name === null) continue;
    const code = makeTileCode(name, legend);
    legend[code] = name;
    codeFor[name] = code;
  }

  const rows = [];
  for (let r = 0; r < map.rows; r++) {
    const codes = [];
    for (let c = 0; c < map.cols; c++) {
      const name = map.tiles[r * map.cols + c];
      codes.push(name === null ? EMPTY_CODE : codeFor[name]);
    }
    rows.push(codes.join(' '));
  }

  const data = {
    format: MAP_FORMAT,
    version: MAP_VERSION,
    left: map.left,
    top: map.top,
    spawn: { x: map.spawn.x, y: map.spawn.y },
    // left out when there isn't one (JSON leaves out undefined)
    atmosphere: map.atmosphere || undefined,
    world: map.world || undefined,
    region: map.region || undefined,
    place: map.place !== 'outside' ? map.place : undefined,
    background: map.background || undefined,
    grade: map.grade || undefined,
    legend,
    rows,
    // a chest's items only go in if anything starts in it (JSON leaves out undefined)
    // the id goes last, after "type", so mapDataToText() still puts each on one line
    objects: map.objects.map(({ type, col, row, items, light, id }) => ({ type, col, row, items, light, id })),
    // only maps with some
    items: map.items.length > 0 ? map.items.map(({ type, col, row, id }) => ({ type, col, row, id })) : undefined,
  };
  // "enemies" and "npcs" (SPAWN_KINDS in tilemap.js)
  for (const info of Object.values(SPAWN_KINDS)) {
    // ai, voice, sound, follows, particles, wears, holds, stats and look only go in if one was picked (JSON leaves out undefined)
    data[info.fileKey] = map[info.list].map(({ type, col, row, ai, voice, sound, follows, hitParticles, deathParticles, wears, holds, stats, look, id, ...own }) => ({ type, col, row, ai, voice, sound, follows, hitParticles, deathParticles, wears, holds, stats, look, id, ...npcOwn(own) }));
  }
  // cols and rows only go in if they aren't 1
  data.warps = map.warps.map(({ name, col, row, cols, rows, to, toWarp, activate, enemies }) => ({ name, col, row, cols: cols > 1 ? cols : undefined, rows: rows > 1 ? rows : undefined, to, toWarp, activate, enemies }));
  // atmosphere first, so mapDataToText() squashes each one onto one line. only maps with some
  if (map.areas.length > 0) data.areas = map.areas.map(({ atmosphere, col, row, cols, rows, shape, fade, strength }) => ({ atmosphere, col, row, cols, rows, shape, fade, strength }));
  // sound first, so mapDataToText() squashes each one onto one line. moving and seen ones only
  data.sounds = map.sounds.map(({ sound, col, row, activate, move, distance, speed, show, carries }) => ({ sound, col, row, activate, move, distance, speed, show, carries }));
  return data;
}

// a 2 character code that isn't in the legend yet. it tries the first letter plus each other letter
// (grass gives gr, ga, gs...), then the first letter plus anything, then any pair at all (over 3,800,
// so it won't run out)
function makeTileCode(name, legend) {
  const letters = name.toLowerCase().replace(/[^a-z0-9]/g, '') || 'x';
  const first = letters[0];
  const options = [];
  for (const c of letters.slice(1)) options.push(first + c);
  for (const c of CODE_CHARACTERS) options.push(first + c);
  for (const a of CODE_CHARACTERS) {
    for (const b of CODE_CHARACTERS) options.push(a + b);
  }
  return options.find((code) => !(code in legend));
}

// ---------- file data to map ----------

// throws an error you can read if the data isn't a map, so the loader can show it
function mapFromData(data) {
  if (!data || !Array.isArray(data.rows) || typeof data.legend !== 'object') {
    throw new Error("this doesn't look like a Squimble Quest map file");
  }

  // splits the rows into codes. version 1 had one character per tile and no spaces
  const oldFormat = (data.version ?? 1) < 2;
  const grid = data.rows.map((line) => (oldFormat ? [...line] : line.trim().split(/\s+/)));

  const rows = grid.length;
  const cols = Math.max(0, ...grid.map((codes) => codes.length));
  if (rows === 0 || cols === 0) throw new Error('the map has no tiles in it');

  const map = new TileMap(data.left ?? 0, data.top ?? 0, cols, rows, null);
  if (data.spawn) map.spawn = { x: data.spawn.x, y: data.spawn.y };
  // kept even if it isn't loaded (renamed, say), so exporting doesn't lose it, like sound blocks
  if (typeof data.atmosphere === 'string') {
    map.atmosphere = data.atmosphere;
    if (data.atmosphere && !ATMOSPHERES[data.atmosphere]) console.warn(`A map uses the look "${data.atmosphere}", which isn't in atmospheres/index.json, so it's plain`);
  }
  if (typeof data.region === 'string') map.region = data.region;
  if (typeof data.place === 'string') map.place = data.place;
  if (typeof data.background === 'string') map.background = data.background;
  if (typeof data.grade === 'string') map.grade = data.grade;
  if (typeof data.world === 'string') {
    map.world = data.world;
    if (data.world && !WORLDS[data.world]) console.warn(`A map is in the world "${data.world}", which isn't in worlds/index.json, so it's in none`);
  }
  // older files might have a "showGrid" that isn't used any more (the grid is dev mode only now)

  // anything it doesn't know (like a tile whose file got renamed) gets left out, with one
  // warning that lists them all
  const unknown = new Set();
  // counts what didn't keep the id its file gave (none, or one something before it had), for idsMade
  const madeId = (made, entry) => { if (made && made.id !== entry.id) map.idsMade++; };

  grid.forEach((codes, r) => {
    for (let c = 0; c < cols; c++) {
      // short rows get padded with empty tiles
      const code = codes[c];
      // a renamed tile's old name gets the tile it's called now (resolveTileName() in tiles.js)
      const name = code === undefined ? null : resolveTileName(data.legend[code]);
      if (name === undefined) {
        unknown.add(`code "${code}" (not in the legend)`);
      } else if (name !== null && !TILE_TYPES[name]) {
        unknown.add(`tile "${name}"`);
      } else {
        map.set(map.left + c, map.top + r, name);
      }
    }
  });

  for (const obj of data.objects ?? []) {
    if (!OBJECT_TYPES[obj.type]) {
      unknown.add(`object "${obj.type}"`);
      continue;
    }
    // what starts in a chest. one that isn't loaded is kept, so exporting doesn't lose it, but the
    // slot's empty (StorageObjects.fill()) and Check for problems lists it
    const items = Array.isArray(obj.items) ? obj.items.map((name) => (typeof name === 'string' ? name : null)) : undefined;
    // a light's own settings, if it has any. anything in it that isn't a setting is ignored
    const light = obj.light && typeof obj.light === 'object' && !Array.isArray(obj.light) ? obj.light : undefined;
    madeId(map.addObject(obj.type, obj.col, obj.row, items, obj.id, light), obj);
  }

  // "items" on the ground, which older maps don't have. one that isn't loaded is kept the same way,
  // but isn't on the ground
  for (const entry of data.items ?? []) {
    if (typeof entry.type !== 'string' || !Number.isInteger(entry.col) || !Number.isInteger(entry.row)) {
      unknown.add('an item without a type, col or row');
      continue;
    }
    madeId(map.addItem(entry.type, entry.col, entry.row, entry.id), entry);
  }
  Drops.restock(map); // inventory.js

  // "enemies" and "npcs". older maps don't have them
  for (const [kind, info] of Object.entries(SPAWN_KINDS)) {
    for (const spawn of data[info.fileKey] ?? []) {
      if (!info.types[spawn.type]) {
        unknown.add(`${kind} "${spawn.type}"`);
        continue;
      }
      madeId(map.addSpawn(kind, spawn.type, spawn.col, spawn.row, { ai: spawn.ai, voice: spawn.voice, sound: spawn.sound, follows: spawn.follows, hitParticles: spawn.hitParticles, deathParticles: spawn.deathParticles, wears: spawn.wears, holds: spawn.holds, stats: spawn.stats, look: spawn.look, id: spawn.id, ...npcOwn(spawn) }), spawn);
    }
  }

  // "warps", which older maps don't have either. only the name and tile are needed. with no
  // "cols" or "rows" it's one tile, with no "to" it
  // goes nowhere (you can only arrive there), with no "toWarp" you arrive at the spawn, anything that
  // isn't "interact", "teleport" or "magic" counts as step, and enemies only follow with "enemies": true (warps.js)
  const warpSize = (size) => (Number.isInteger(size) && size > 1 ? size : 1);
  for (const warp of data.warps ?? []) {
    if (typeof warp.name !== 'string' || !Number.isInteger(warp.col) || !Number.isInteger(warp.row)) {
      unknown.add(`a warp without a name, col or row`);
      continue;
    }
    map.warps.push({
      name: warp.name,
      col: warp.col,
      row: warp.row,
      cols: warpSize(warp.cols),
      rows: warpSize(warp.rows),
      to: warp.to ?? '',
      toWarp: warp.toWarp ?? '',
      activate: ['interact', 'teleport', 'magic'].includes(warp.activate) ? warp.activate : 'step',
      enemies: warp.enemies === true,
    });
  }

  // "sounds", which older maps don't have. the sound's name and tile are needed, and how it plays
  // defaults to step. a sound that isn't loaded (renamed, say) is kept, so exporting doesn't
  // lose it, but it's silent and red in the editor, like a broken warp
  for (const entry of data.sounds ?? []) {
    if (typeof entry.sound !== 'string' || !Number.isInteger(entry.col) || !Number.isInteger(entry.row)) {
      unknown.add('a sound block without a sound, col or row');
      continue;
    }
    if (!SOUNDS[entry.sound]) console.warn(`A sound block uses the sound "${entry.sound}", which isn't in ${SOUND_FILE}, so it's silent`);
    const block = {
      sound: entry.sound,
      col: entry.col,
      row: entry.row,
      activate: Object.hasOwn(SOUND_BLOCK_ACTIVATE, entry.activate) ? entry.activate : 'step',
    };
    // moving (soundblocks.js): a move it doesn't know is still, and a missing or bad distance or
    // speed gets the default
    if (Object.hasOwn(SOUND_BLOCK_MOVES, entry.move) && entry.move !== 'still') {
      const number = (value, normal) => (typeof value === 'number' && value > 0 ? value : normal);
      block.move = entry.move;
      block.distance = number(entry.distance, SOUND_BLOCK_MOVE_DEFAULTS.distance);
      block.speed = number(entry.speed, SOUND_BLOCK_MOVE_DEFAULTS.speed);
      // an object it carries along (kept even if it isn't loaded, like its sound, and just not drawn)
      if (typeof entry.carries === 'string' && entry.carries) {
        if (!OBJECT_TYPES[entry.carries]) console.warn(`A sound block carries "${entry.carries}", which isn't an object`);
        block.carries = entry.carries;
      }
    }
    if (entry.show === true) block.show = true;
    map.sounds.push(block);
  }

  // "areas" (atmosphere.js), which older maps don't have. the tiles are needed, the rest has a normal.
  // an atmosphere that isn't loaded is kept, like sound blocks, but does nothing and is red in the editor
  for (const entry of data.areas ?? []) {
    const whole = (n) => Number.isInteger(n);
    if (!whole(entry.col) || !whole(entry.row) || !(entry.cols >= 1) || !(entry.rows >= 1)) {
      unknown.add('an atmosphere area without a col, row, cols or rows');
      continue;
    }
    const atmosphere = typeof entry.atmosphere === 'string' ? entry.atmosphere : '';
    if (atmosphere && !ATMOSPHERES[atmosphere]) console.warn(`An atmosphere area uses "${atmosphere}", which isn't in atmospheres/index.json, so it does nothing`);
    const number = (value, normal, min, max) => (typeof value === 'number' ? constrain(value, min, max) : normal);
    map.areas.push({
      atmosphere,
      col: entry.col,
      row: entry.row,
      cols: Math.round(entry.cols),
      rows: Math.round(entry.rows),
      shape: Object.hasOwn(ATMOSPHERE_AREA_SHAPES, entry.shape) ? entry.shape : 'box',
      fade: number(entry.fade, ATMOSPHERE_AREA.fade, 0, 100),
      strength: number(entry.strength, ATMOSPHERE_AREA.strength, 0, 100),
    });
  }

  if (unknown.size > 0) {
    console.warn(`This map has things the game doesn't know, so they've been left out: ${[...unknown].join(', ')}.`);
  }
  return map;
}

// adds a map to MAPS (maps.js) from file data, or replaces it. gives true if it worked
function registerMap(name, data) {
  // build it once now to check it's ok
  let checked;
  try {
    checked = mapFromData(data);
  } catch (err) {
    console.warn(`Couldn't use the map "${name}": ${err.message}`);
    return false;
  }
  if (checked.idsMade > 0) console.warn(`${checked.idsMade} things on the map "${name}" had no id (or one that something else on it had), so they've been given one. Save the map in the editor to keep them, or they'll be different next time`);
  // the first build reuses the map that was just checked (so no building it twice or repeating the
  // warnings), and after that it builds a fresh one each time
  addMap(name, () => {
    const map = checked ?? mapFromData(data);
    checked = null;
    return map;
  });
  return true;
}

// ---------- the maps folder ----------

// every map in maps/index.json loads once at the start, after everything else since a map checks its
// tiles, sounds and characters exist (datafiles.js, loadGame() in sketch.js). they're added in the
// index's order, so dev mode's M goes through them in that order. a map that fails gets skipped with a
// console warning
DataFiles.register('map', { define: registerMap });

// ---------- export and open (map editor buttons) ----------

// downloads the map as cleanMapName(typedName).json. the map takes that name until you reload, so M
// comes back to it as it is now. a new name works like "save as": this map becomes the new one, and
// the old name gets rebuilt from its own file next time
function exportMap(map, typedName) {
  const name = cleanMapName(typedName);
  // the editor already stops this from happening, this is just in case
  if (!name) return;

  const data = mapToData(map);
  registerMap(name, data);
  // forget the old name too, otherwise both names would point at this map (maps.js)
  if (map.name !== name && VISITED_MAPS[map.name] === map) delete VISITED_MAPS[map.name];
  VISITED_MAPS[name] = map;
  map.name = name;

  downloadTextFile(`${name}.json`, mapDataToText(data));
  // a new map needs adding to the list too (datafiles.js)
  const listed = DataFiles.listed.map ??= new Set();
  DataFiles.tellWhere({ [DATA_KINDS.map]: { files: [`${name}.json`], add: listed.has(name) ? [] : [name] } });
  listed.add(name);
}

// lets you pick a map file (pickFile() in utils.js) and goes to it
function openMapFile() {
  pickFile('.json,application/json', (file) => {
    file.text()
      .then((text) => {
        const name = mapNameFromFile(file.name);
        if (!registerMap(name, JSON.parse(text))) throw new Error('see the browser console for why');
        loadMap(name); // in sketch.js
      })
      // shown in game (hud.js), and in the console too in case it's long
      .catch((err) => {
        showMessage(`Couldn't open ${file.name}`);
        console.warn(`Couldn't open ${file.name}: ${err.message}`);
      });
  });
}

// ---------- small helpers ----------

// the text of a map file: json with 2 space indents (one tile row per line), with each object, item,
// enemy, npc, warp, sound block and area squashed onto one line so long lists are still easy to read
function mapDataToText(data) {
  return JSON.stringify(data, null, 2)
    // an object, item, character, warp, sound block or area is a { } starting with "type", "name",
    // "sound" or "atmosphere" with only plain values in it, or lists of them (a chest's items)
    .replace(/\{\s+("(?:type|name|sound|atmosphere)":[^{}]*?)\s+\}/g, (match, inside) => `{ ${inside.replace(/\[\s+/g, '[').replace(/\s+\]/g, ']').replace(/,\s+/g, ', ')} }`)
    + '\n';
}

// turns "My Forest!" into "my-forest", so it's safe to use as a file name
function cleanMapName(name) {
  return name.trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '');
}

// turns "forest.json" into "forest"
function mapNameFromFile(fileName) {
  return cleanMapName(fileName.replace(/\.json$/i, ''));
}

