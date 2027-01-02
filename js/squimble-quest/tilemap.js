// a tile map: what's where, drawing it, and bumping into solid tiles.
// tile (col, row) covers the world from (col * TILE, row * TILE) up to the next tile, so
// col = floor(x / TILE) and row = floor(y / TILE). tile (0, 0) goes from 0 to 32, and (-1, -1) is up
// and to the left of it.
// it only stores tile names ('grass'), and what they look like and do is in TILE_TYPES (tiles.js). it
// also holds the objects (objects.js), where enemies and npcs start, and the warps (warps.js)

// the kinds of character you can place: which list they're in on the map, their catalogue, the file
// they're defined in, and their key in map files. saving, loading, resizing and erasing in the editor
// all go through this. a new kind (animals, say) needs a line here, its list in the constructor, an
// editor tab (EDITOR_TABS in editor.js), and a global list that sketch.js makes, updates and draws
// like enemies and npcs
const SPAWN_KINDS = {
  enemy: { list: 'enemySpawns', types: ENEMY_TYPES, fileKey: 'enemies' },
  npc:   { list: 'npcSpawns',   types: NPC_TYPES,   fileKey: 'npcs' },
};

class TileMap {
  // left, top: the column and row of the top left tile (can be negative). cols, rows: the size.
  // every tile starts as fillWith
  constructor(left, top, cols, rows, fillWith) {
    this.left = left;
    this.top = top;
    this.cols = cols;
    this.rows = rows;
    // one row after another. index() finds where a tile is
    this.tiles = new Array(cols * rows).fill(fillWith);

    // its name in MAPS (maps.js), set by getMap()
    this.name = '';
    // where the player starts (their middle), in world positions
    this.spawn = { x: 0, y: 0 };
    // the name of its fog, colour, weather and background sound in ATMOSPHERES (atmosphere.js), or ''
    // for none. one that doesn't exist (its file was renamed) is kept but shows nothing
    this.atmosphere = '';
    // the name of its world in WORLDS (worlds.js): its clock, sky, weather and looks. '' for none
    this.world = '';
    // which region it's loaded with (Regions in falling.js). '' is its world's
    this.region = '';
    // where it is in its world: 'outside', 'inside' or 'underground' (PLACES in worlds.js)
    this.place = 'outside';
    // the name of what its empty tiles are holes onto in BACKGROUNDS (backgrounds.js). '' for none
    this.background = '';
    // the name of its colour grade in MAP_GRADES (grading.js). '' for none
    this.grade = '';
    // boxes and ovals of tiles with an atmosphere of their own, each { atmosphere, col, row, cols, rows,
    // shape, fade, strength } (explained under "areas" in atmosphere.js)
    this.areas = [];

    // each { type, col, row, id } (objects.js, id is takeId()'s), plus items (what starts in it) and
    // inventory (what's in it now) for one with storage (addObject())
    this.objects = [];
    // the index() of every tile under a solid object, so collision checks are quick. addObject() and
    // removeObjectsAt() keep it up to date
    this.solidCells = new Set();
    // posts: solid objects with a hitbox (objects.js), like lamp posts. their tiles are in solidCells
    // too, so paths, sight and arrows treat them as before, but feet only stop at the small box
    // (moveAlongX(), Character.stopAtOthers()). postCells are the tiles only posts make solid, and
    // posts their boxes in world px
    this.postCells = new Set();
    this.posts = [];
    // the tiles of only low ones arrows fly over (shootOver), which are in solidCells too
    this.lowCells = new Set();
    // index() to the damage of what's sharp there (damagePerStep in objects.js), for footing()
    this.sharpCells = new Map();
    // index() to the fuel of what'd burn there (fuel in objects.js), for fuelAt()
    this.fuelCells = new Map();

    // where characters start, each { type, col, row, id }: a name from enemies.js or npcs.js, its tile
    // and takeId()'s id, plus whatever was picked in the editor (addSpawn()). the actual characters get
    // made from these (spawnCharacters() in sketch.js)
    this.enemySpawns = [];
    this.npcSpawns = [];

    // each one is { name, col, row, cols, rows, to, toWarp, activate, enemies } (explained at the top of warps.js)
    this.warps = [];
    // sound blocks, each { sound, col, row, activate } (explained at the top of soundblocks.js)
    this.sounds = [];

    // { enemies, npcs } as they were when you last left (loadMap() in sketch.js), so coming back finds
    // them the same. null until you leave it the first time. this is progress, not design: the spawn
    // lists never change, so the editor shows all of them and Export saves all of them
    this.characters = null;
    // items on the ground, each { item, x, y, ready, from, flight, placed } (Drops in inventory.js).
    // this is progress too, so Export doesn't save them
    this.drops = [];
    // items placed in the editor, each { type, col, row, id }: an item's name, the tile it lies on and
    // takeId()'s id (addItem()). this is design, saved by Export, and Drops.restock() puts them in drops.
    // picking one up takes it out of drops, never out of here (see Drops.restock() in inventory.js)
    this.items = [];
    // how many things had to be given a new id when this was built from its file (mapFromData() in
    // mapfile.js): ones from before ids, or two with the same one. above 0, the editor counts the map as
    // unsaved until it's saved, since they'd be different next time (EditHistory.of() in edithistory.js)
    this.idsMade = 0;
  }

  // ---------- reading and changing tiles ----------

  inside(col, row) {
    return col >= this.left && col < this.left + this.cols &&
           row >= this.top && row < this.top + this.rows;
  }

  // where the tile is in this.tiles
  index(col, row) {
    return (row - this.top) * this.cols + (col - this.left);
  }

  // the tile type (its tiles.js settings), or null if it's empty or off the map
  get(col, row) {
    if (!this.inside(col, row)) return null;
    return TILE_TYPES[this.tiles[this.index(col, row)]] ?? null;
  }

  // calls fn(col, row, type) for every tile from firstCol, firstRow to lastCol, lastRow whose type has `key` set
  // ('light', 'particles'...), a row at a time. there are few of them among everything on screen, and lots of
  // things look for them every frame, so where they are is kept till a tile's changed
  eachTileWith(key, firstCol, lastCol, firstRow, lastRow, fn) {
    if (this.tilesWith?.stamp !== this.stamp) this.tilesWith = { stamp: this.stamp };
    const rows = (this.tilesWith[key] ??= new Map());
    for (let row = Math.max(this.top, firstRow); row <= Math.min(this.top + this.rows - 1, lastRow); row++) {
      let cols = rows.get(row);
      if (!cols) {
        cols = [];
        for (let col = this.left; col < this.left + this.cols; col++) if (this.get(col, row)?.[key]) cols.push(col);
        rows.set(row, cols);
      }
      for (const col of cols) if (col >= firstCol && col <= lastCol) fn(col, row, this.get(col, row));
    }
  }

  // a number that goes up when a tile's changed (edits) or a kind of tile or object might have (Editor.changes), for
  // keeping what's worked out from them. anything that changes tiles without set() has to add to edits
  get stamp() {
    return (this.edits ?? 0) + ((typeof Editor !== 'undefined' && Editor.changes) || 0);
  }

  // name: a TILE_TYPES name, or null to make it empty
  set(col, row, name) {
    if (name !== null && !TILE_TYPES[name]) {
      console.warn(`There's no tile called "${name}". Make it with New in the map editor's inspector (Tiles tab)`);
      return;
    }
    // holding the mouse still paints the same tile every frame
    if (!this.inside(col, row) || this.tiles[this.index(col, row)] === name) return;
    this.tiles[this.index(col, row)] = name;
    this.edits = (this.edits ?? 0) + 1;
  }

  // swaps any old tile names (a tile that's been renamed, or deleted with another to replace it,
  // oldNames in tiles.js) for the tile's name now. getMap() does it to every map it builds
  updateTileNames() {
    if (!Object.values(TILE_TYPES).some((type) => type.oldNames?.length)) return;
    this.tiles = this.tiles.map(resolveTileName);
  }

  // the box around all the tiles that aren't empty, as { left, top, right, bottom } (first and last
  // col and row), or null if they're all empty. the editor won't resize a map smaller than this
  usedArea() {
    let area = null;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.tiles[r * this.cols + c] === null) continue;
        const col = this.left + c;
        const row = this.top + r;
        if (!area) area = { left: col, top: row, right: col, bottom: row };
        area.left = Math.min(area.left, col);
        area.right = Math.max(area.right, col);
        area.top = Math.min(area.top, row);
        area.bottom = Math.max(area.bottom, row);
      }
    }
    return area;
  }

  // changes the size to cols x rows, with the top left tile at left, top. tiles stay where they are in
  // the world, any new space is empty, and anything on the parts that got cut off is thrown away
  resize(left, top, cols, rows) {
    const tiles = new Array(cols * rows).fill(null);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        // inside() and index() are still using the old size at this point
        if (this.inside(left + c, top + r)) tiles[r * cols + c] = this.tiles[this.index(left + c, top + r)];
      }
    }
    Object.assign(this, { left, top, cols, rows, tiles, edits: (this.edits ?? 0) + 1 });

    // now it's the new size
    this.objects = this.objects.filter((obj) => this.inside(obj.col, obj.row));
    for (const info of Object.values(SPAWN_KINDS)) {
      this[info.list] = this[info.list].filter((spawn) => this.inside(spawn.col, spawn.row));
    }
    // a warp that's half cut off keeps its tiles that are still on the map
    this.warps = this.warps
      .map((warp) => {
        const col = Math.max(warp.col, left);
        const row = Math.max(warp.row, top);
        return { ...warp, col, row, cols: Math.min(warp.col + warp.cols, left + cols) - col, rows: Math.min(warp.row + warp.rows, top + rows) - row };
      })
      .filter((warp) => warp.cols > 0 && warp.rows > 0);
    this.sounds = this.sounds.filter((block) => this.inside(block.col, block.row));
    // placed items too, or the ones cut off went on lying outside the map (Drops.restock())
    this.items = this.items.filter((entry) => this.inside(entry.col, entry.row));
    this.drops = this.drops.filter((drop) => !drop.placed || this.items.includes(drop.placed));
    // the index() numbers have all changed
    this.updateSolidCells();
  }

  // off-map tiles, empty tiles and tiles under solid objects are solid too, so nothing can leave the
  // world or fall in a hole. (get() only gives back a tile if it's on the map, so index() is safe after)
  isSolid(col, row) {
    const type = this.get(col, row);
    return !type || (type.solid && !this.openGround(col, row)) || this.solidCells.has(this.index(col, row));
  }

  // nothing there but the background's sky (backgrounds.js), which is seen and shot across. off the map too, since
  // nothing shows where it ends
  openAir(col, row) {
    return Boolean(this.background) && !this.get(col, row);
  }

  // can you see from one world point to the other? solid tiles block it unless they're seeThrough
  // (deep water), and so do empty and off-map ones. objects don't because furniture is low. it checks every
  // quarter of a tile, so it can sneak between two walls touching at a corner. used for enemies'
  // sight (sensePlayer() in enemies.js). objects too blocks it at solid objects, which stop arrows
  // (Arrow.blocked() in weapons.js), for whether an enemy has a clear shot
  clearLine(x1, y1, x2, y2, objects = false) {
    const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / (TILE / 4));
    // from up on a cliff you see out over it, and are seen. a shot has to come from up there
    let from = null;
    const over = (col, row) => Cliffs.passes(this, col, row, (from ??= Math.max(Cliffs.level(this, x1, y1), objects ? 0 : Cliffs.level(this, x2, y2)))); // cliffs.js
    for (let i = 1; i < steps; i++) {
      const col = this.colAt(x1 + (x2 - x1) * (i / steps));
      const row = this.rowAt(y1 + (y2 - y1) * (i / steps));
      const type = this.get(col, row);
      if (!type && this.openAir(col, row)) continue;
      if (!type || (type.solid && !type.seeThrough && !this.openGround(col, row) && !(type.cliff && over(col, row)))) return false;
      if (objects && this.stopsShots(col, row)) return false;
    }
    return true;
  }

  // puts the spawn so the player's feet are in the middle of the tile. the spawn is their middle,
  // which is above their feet (standingOnTile() in character.js)
  setSpawnTile(col, row) {
    this.spawn = standingOnTile(PLAYER, col, row);
  }

  // ---------- ids ----------
  // every object, placed item and enemy and npc spawn has an id, a short random word unique on this
  // map, so a save game can say which chest was emptied, which item was taken and whose enemy is dead,
  // as the map's name plus the id. live things know theirs: a drop by its entry (placed, inventory.js),
  // a chest is its object, and an enemy or npc has its spawn's as spawnId (spawnCharacters() in
  // sketch.js). warps don't need one, their names are already unique on a map.
  // it's design, saved in the map file after the type (mapToData() in mapfile.js), and kept for good:
  // moving, undo, saving and cut and paste keep it, and a copy pasted while the first is still there
  // gets a new one. random rather than counting up, so a deleted one never comes round again (a new
  // chest given an emptied one's id would start empty)

  // `id` (from the file, or a paste) if it's a word nothing else on this map has, otherwise a new one.
  // the editor only, never gameplay, so it isn't randomBetween() (utils.js)
  takeId(id) {
    const used = (word) => [this.objects, this.items, this.enemySpawns, this.npcSpawns].some((things) => things.some((thing) => thing.id === word));
    if (typeof id === 'string' && id !== '' && !used(id)) return id;
    do id = Math.floor(Math.random() * 36 ** 6).toString(36).padStart(6, '0'); while (used(id));
    return id;
  }

  // ---------- objects ----------

  // type is a name from objects.js, with its top left on col, row. items is what starts in it if it has
  // storage, a name or null per slot, id is for takeId(), and light is a light's own settings
  // (placedLight() in lightkinds.js). gives back the object, or undefined if there's no such kind
  addObject(type, col, row, items, id, light) {
    if (!OBJECT_TYPES[type]) {
      console.warn(`There's no object called "${type}", add its file to ${DATA_FOLDER}${DATA_KINDS.object}`);
      return;
    }
    const obj = { type, col, row, id: this.takeId(id) };
    // a chest or anything else with storage (objects.js) gets its own inventory. what's in it is
    // progress like drops, so map files don't save it. what starts in it (items) is design, and goes in
    // now (StorageObjects.fill() in inventory.js)
    const storage = OBJECT_TYPES[type].storage;
    if (items?.some(Boolean)) obj.items = items;
    if (light) obj.light = light;
    if (storage) {
      obj.inventory = new Inventory(storage.slots);
      StorageObjects.fill(obj);
    }
    this.objects.push(obj);
    // only marks this object's tiles instead of redoing all of them
    this.markSolid(obj);
    return obj;
  }

  // ---------- items on the ground ----------

  // an item lying on col, row, placed in the editor (this.items, README "Placed items and chests"). type
  // is an item's name, kept even if it isn't loaded, and id is for takeId(). Drops.restock()
  // (inventory.js) puts it on the ground. gives back the entry
  addItem(type, col, row, id) {
    const entry = { type, col, row, id: this.takeId(id) };
    this.items.push(entry);
    return entry;
  }

  // the tile feet on col, row are on: get(), with the damage of anything sharp lying on it (damagePerStep in
  // objects.js) added. it still is that tile in every other way, but compare tiles with get()
  footing(col, row) {
    let tile = this.get(col, row);
    if (tile?.cliff === 'side') tile = Cliffs.groundUnder(this, col, row, tile); // cliffs.js
    const sharp = tile && this.sharpCells.size > 0 && this.sharpCells.get(this.index(col, row));
    return sharp ? Object.create(tile, { damagePerStep: { value: tile.damagePerStep + sharp } }) : tile;
  }

  // seconds of fuel fire has on col, row (fire.js), from the tile if it's flammable or anything dry on it
  // (fuel in objects.js), whichever's more. 0 doesn't catch, and nothing in a liquid does
  fuelAt(col, row) {
    const tile = this.get(col, row);
    if (!tile) return 0;
    const own = tile.flammable ? tile.fuel : 0;
    return tile.liquid ? own : Math.max(own, this.fuelCells.get(this.index(col, row)) ?? 0);
  }

  covers(obj, col, row) {
    const type = OBJECT_TYPES[obj.type];
    return col >= obj.col && col < obj.col + type.width &&
           row >= obj.row && row < obj.row + type.height;
  }

  objectsAt(col, row) {
    return this.objects.filter((obj) => this.covers(obj, col, row));
  }

  // gives true if any got removed
  removeObjectsAt(col, row) {
    const before = this.objects.length;
    this.objects = this.objects.filter((obj) => !this.covers(obj, col, row));
    if (this.objects.length === before) return false;
    this.updateSolidCells();
    return true;
  }

  // ---------- where characters start ----------
  // kind is 'enemy' or 'npc' (SPAWN_KINDS)

  // type is a name from enemies.js or npcs.js, like map.addSpawn('npc', 'villager', 3, -2). extras
  // are optional, used instead of what the kind has in its file: ai, an ENEMY_AIS name (enemies.js,
  // enemies only), voice, a voice's name (VOICES in sound.js, npcs only), and sound, a sound it loops
  // wherever it goes (SOUNDS, either kind). a voice or sound that isn't there is kept, so exporting
  // doesn't lose it, but it's silent. enemies can also have hitParticles and deathParticles, particle
  // effect names (particles.js) or null for none, wears, item names by EQUIPMENT_SLOTS key
  // (inventory.js) like { head: 'iron-helmet' }, holds, the item it holds instead of its kind's
  // weapon (null for empty hands), and stats, its own ENEMY_SPAWN_STATS numbers like { speed: 80 }. npcs
  // can have a look, what they look like instead of their kind's (looks.js), and the rest of NPC_OWN (npcs.js). either can have an id,
  // for takeId(). gives back the spawn, or undefined if there's no such kind
  addSpawn(kind, type, col, row, { ai, voice, sound, follows, hitParticles, deathParticles, wears, holds, stats, look, id, ...own } = {}) {
    const info = SPAWN_KINDS[kind];
    if (!info.types[type]) {
      console.warn(`There's no ${kind} called "${type}", add its file to ${DATA_FOLDER}${DATA_KINDS[kind]}`);
      return;
    }
    if (ai !== undefined && (kind !== 'enemy' || !(ai in ENEMY_AIS))) {
      console.warn(`There's no enemy ai called "${ai}", so this ${type} uses its own. They're in ENEMY_AIS (enemies.js)`);
      ai = undefined;
    }
    if (voice !== undefined && (kind !== 'npc' || typeof voice !== 'string')) voice = undefined;
    if (voice !== undefined && !VOICES[voice]) console.warn(`An npc uses the voice "${voice}", which isn't in ${SOUND_FILE}, so it's silent`);
    if (typeof sound !== 'string') sound = undefined;
    if (kind !== 'enemy' || typeof follows !== 'boolean') follows = undefined;
    if (sound !== undefined && !SOUNDS[sound]) console.warn(`A ${type} uses the sound "${sound}", which isn't in ${SOUND_FILE}, so it's silent`);
    const spawn = { type, col, row };
    if (ai !== undefined) spawn.ai = ai;
    if (voice !== undefined) spawn.voice = voice;
    if (sound !== undefined) spawn.sound = sound;
    if (follows !== undefined) spawn.follows = follows;
    // these load at the same time as the maps' kinds, so a missing one only shows as missing in the
    // editor, and bursts nothing
    const particles = (name) => (kind === 'enemy' && (name === null || typeof name === 'string') ? name : undefined);
    if (particles(hitParticles) !== undefined) spawn.hitParticles = hitParticles;
    if (particles(deathParticles) !== undefined) spawn.deathParticles = deathParticles;
    // a missing item is kept like a missing sound, so exporting doesn't lose it, but it doesn't show
    if (kind === 'enemy' && wears && typeof wears === 'object') {
      const kept = {};
      for (const [key, name] of Object.entries(wears)) {
        if (!EQUIPMENT_SLOTS.some((slot) => slot.key === key) || typeof name !== 'string') {
          console.warn(`A ${type} wears ${JSON.stringify(name)} on "${key}", which isn't an item name on an EQUIPMENT_SLOTS key (inventory.js), so it's left off`);
          continue;
        }
        if (!ITEM_TYPES[name]) console.warn(`A ${type} wears "${name}", which isn't in ${DATA_FOLDER}${DATA_KINDS.item}, so it doesn't show`);
        kept[key] = name;
      }
      if (Object.keys(kept).length > 0) spawn.wears = kept;
    }
    if (kind === 'enemy' && (holds === null || typeof holds === 'string')) {
      if (holds !== null && !ITEM_TYPES[holds]?.weapon) console.warn(`A ${type} holds "${holds}", which isn't a weapon in ${DATA_FOLDER}${DATA_KINDS.item}, so it can't attack`);
      spawn.holds = holds;
    }
    if (kind === 'enemy' && stats && typeof stats === 'object') {
      const kept = {};
      for (const [key, value] of Object.entries(stats)) {
        if (ENEMY_SPAWN_STATS.some((line) => line.key === key) && typeof value === 'number') kept[key] = value;
        else console.warn(`A ${type} has a stat "${key}": ${JSON.stringify(value)}, which isn't a number for an ENEMY_SPAWN_STATS key (enemies.js), so it's left off`);
      }
      if (Object.keys(kept).length > 0) spawn.stats = kept;
    }
    // shortcut: only checks it's an object. a missing part is just left out when it's drawn (lookSheet())
    if (kind === 'npc' && look && typeof look === 'object') spawn.look = look;
    // its name, lines, day... (npcs.js)
    if (kind === 'npc') {
      for (const [key, tidy] of Object.entries(NPC_OWN)) {
        const value = tidy(own[key], `An npc (${type})`);
        if (value !== undefined) spawn[key] = value;
      }
    }
    spawn.id = this.takeId(id);
    this[info.list].push(spawn);
    return spawn;
  }

  spawnsAt(kind, col, row) {
    return this[SPAWN_KINDS[kind].list].filter((spawn) => spawn.col === col && spawn.row === row);
  }

  // gives true if any got removed
  removeSpawnsAt(kind, col, row) {
    const list = SPAWN_KINDS[kind].list;
    const before = this[list].length;
    this[list] = this[list].filter((spawn) => spawn.col !== col || spawn.row !== row);
    return this[list].length !== before;
  }

  // ---------- warps ----------
  // at most one per tile, and no two on a map with the same name (warps.js). to add one just push it
  // onto this.warps

  // the one covering this tile, or null
  warpAt(col, row) {
    return this.warps.find((warp) => col >= warp.col && col < warp.col + warp.cols && row >= warp.row && row < warp.row + warp.rows) ?? null;
  }

  // or null
  warp(name) {
    return this.warps.find((warp) => warp.name === name) ?? null;
  }

  // removes the whole warp, however big. gives true if there was one
  removeWarpAt(col, row) {
    const warp = this.warpAt(col, row);
    this.warps = this.warps.filter((other) => other !== warp);
    return warp !== null;
  }

  // ---------- sound blocks ----------
  // at most one per tile (soundblocks.js). to add one just push it onto this.sounds, keeping the keys
  // in the order { sound, col, row, activate } like mapfile.js makes them, so a placed block and a
  // loaded one look exactly the same

  // or null
  soundAt(col, row) {
    return this.sounds.find((block) => block.col === col && block.row === row) ?? null;
  }

  // takes away the block on this tile, if there is one. it doesn't stop a loop the block was playing,
  // which is fine because blocks only get erased in the editor, and that stops every sound when it
  // opens. if blocks ever get removed while playing (a machine you can break, say), stop its voice too:
  // the voice's key is the block (Sound.voices and Sound.stop() in sound.js)
  removeSoundAt(col, row) {
    this.sounds = this.sounds.filter((block) => block.col !== col || block.row !== row);
  }

  // ---------- solid objects ----------

  // rebuilds solidCells from scratch. after removing one, another solid object might still cover the
  // same tile, so it's easier to just redo them all
  updateSolidCells() {
    this.solidCells.clear();
    this.postCells.clear();
    this.lowCells.clear();
    this.sharpCells.clear();
    this.fuelCells.clear();
    this.posts = [];
    for (const obj of this.objects) this.markSolid(obj);
  }

  // adds a solid object's tiles to solidCells, a sharp one's to sharpCells and a dry one's to fuelCells. skips any bits that are off the map (they're solid
  // anyway, and index() only works on the map)
  markSolid(obj) {
    const type = OBJECT_TYPES[obj.type];
    if (!type.solid && !type.damagePerStep && !type.fuel) return;
    const post = type.hitbox ?? type.posts;
    if (type.solid && type.hitbox) this.posts.push(this.hitboxOf(obj));
    if (type.solid) for (const [x, y, w, h] of type.posts ?? []) this.posts.push({ x: (obj.col + type.width / 2) * TILE + x - w / 2, y: (obj.row + type.height) * TILE - y - h, w, h });
    for (let r = obj.row; r < obj.row + type.height; r++) {
      for (let c = obj.col; c < obj.col + type.width; c++) {
        if (!this.inside(c, r)) continue;
        const i = this.index(c, r);
        if (type.damagePerStep) this.sharpCells.set(i, (this.sharpCells.get(i) ?? 0) + type.damagePerStep);
        if (type.fuel) this.fuelCells.set(i, Math.max(this.fuelCells.get(i) ?? 0, type.fuel));
        if (!type.solid) continue;
        // a whole solid object wins over a post on the same tile
        if (!post) this.postCells.delete(i);
        else if (!this.solidCells.has(i)) this.postCells.add(i);
        if (!type.shootOver) this.lowCells.delete(i);
        else if (!this.solidCells.has(i)) this.lowCells.add(i);
        this.solidCells.add(i);
      }
    }
  }

  // does a solid object on this tile stop arrows and shots?
  stopsShots(col, row) {
    const i = this.index(col, row);
    return this.solidCells.has(i) && !this.lowCells.has(i);
  }

  // a post's box in world px: hitbox [width, depth] px, across the middle of its base and back from
  // its front edge, where the foot of a lamp post stands
  hitboxOf(obj) {
    const type = OBJECT_TYPES[obj.type];
    const [w, h] = type.hitbox;
    const x = (obj.col + type.width / 2) * TILE - w / 2;
    const y = (obj.row + type.height) * TILE - h;
    return type.tree ? { x, y, w, h, tree: obj } : { x, y, w, h };
  }

  // does this tile stop feet? like isSolid(), but a tile only a post stands on doesn't: its box does
  // (Character.stopAtOthers()), and nor does a hill's side, just the drop along it (Cliffs.rims())
  blocksFeet(col, row) {
    const type = this.get(col, row);
    if (!type || (type.solid && type.cliff !== 'side' && !this.openGround(col, row))) return true;
    const i = this.index(col, row);
    return this.solidCells.has(i) && !this.postCells.has(i);
  }

  // ---------- world positions to tiles and back ----------

  colAt(x) {
    return Math.floor(x / TILE);
  }

  rowAt(y) {
    return Math.floor(y / TILE);
  }

  // clips what's drawn next to the liquid tiles (liquid, tiles.js) in view (camera.view()), till
  // drawingContext.restore(), so what's on them stops at the shore. what 'sink' clips to the tiles you
  // sink into instead (the ring round waders, character.js), mud and quicksand too
  clipToLiquid(view, what = 'liquid') {
    const ctx = drawingContext;
    ctx.beginPath();
    for (let row = this.rowAt(view.top); row <= this.rowAt(view.bottom); row++) {
      for (let col = this.colAt(view.left); col <= this.colAt(view.right); col++) {
        if (this.get(col, row)?.[what]) ctx.rect(col * TILE, row * TILE, TILE, TILE);
      }
    }
    ctx.clip();
  }

  // the map's edges, in world positions
  bounds() {
    return {
      left: this.left * TILE,
      top: this.top * TILE,
      right: (this.left + this.cols) * TILE,
      bottom: (this.top + this.rows) * TILE,
    };
  }

  // ---------- collision ----------
  // a box is { x, y, w, h }: its top left and size, in world positions

  // how far a box can move dx before it stops right up against a solid tile. characters move along x
  // with this and then y with moveAlongY(), which is what lets them slide along walls (walk() in
  // character.js). it checks every column the front edge passes into, nearest first, so a hard shove
  // on a slow frame can't skip over a wall 1 tile thick
  moveAlongX(box, dx) {
    if (dx === 0) return 0;

    // the rows it covers
    const firstRow = this.rowAt(box.y);
    const lastRow = this.lastCovered(box.y + box.h);
    // the column the front edge is in now and the one it moves into
    const step = Math.sign(dx);
    const from = dx > 0 ? this.lastCovered(box.x + box.w) : this.colAt(box.x);
    const to = dx > 0 ? this.lastCovered(box.x + box.w + dx) : this.colAt(box.x + dx);

    // from the next column, or this one if it doesn't leave it
    for (let col = from === to ? to : from + step; col !== to + step; col += step) {
      for (let row = firstRow; row <= lastRow; row++) {
        if (this.blocksFeet(col, row)) {
          // right up against it
          return dx > 0 ? col * TILE - (box.x + box.w) : (col + 1) * TILE - box.x;
        }
      }
    }
    return dx;
  }

  // same as moveAlongX but for y
  moveAlongY(box, dy) {
    if (dy === 0) return 0;

    const firstCol = this.colAt(box.x);
    const lastCol = this.lastCovered(box.x + box.w);
    const step = Math.sign(dy);
    const from = dy > 0 ? this.lastCovered(box.y + box.h) : this.rowAt(box.y);
    const to = dy > 0 ? this.lastCovered(box.y + box.h + dy) : this.rowAt(box.y + dy);

    for (let row = from === to ? to : from + step; row !== to + step; row += step) {
      for (let col = firstCol; col <= lastCol; col++) {
        if (this.blocksFeet(col, row)) {
          return dy > 0 ? row * TILE - (box.y + box.h) : (row + 1) * TILE - box.y;
        }
      }
    }
    return dy;
  }

  // the last column or row that a far edge reaches into. an edge sitting exactly on a boundary (x = 64)
  // hasn't actually gone into the next tile yet, which is why this isn't just colAt()
  lastCovered(edge) {
    return Math.ceil(edge / TILE) - 1;
  }

  // ---------- drawing ----------

  // world positions (inside camera.begin/end). only draws what's on screen, so it doesn't matter how
  // big the map is
  draw(camera) {
    this.drawTiles(camera);
    this.drawObjects(camera);
  }

  // tiles get drawn in screen pixels instead of going through the camera's zoom. at zooms like 1.35
  // (when talking to someone) the edges would land halfway through a pixel and the browser blends
  // them, which shows a faint grid. so I work out every edge on screen, round it to a whole pixel, and
  // neighbours share the same edge. that means no gaps, overlaps or blurring at any zoom.
  //
  // tiles without a picture get drawn in runs: neighbours on a row with the same colour become one
  // rect (it looks exactly the same), so a field of grass is a handful of rects instead of thousands.
  // that matters when zoomed out.
  //
  // dual grid tiles get skipped in the first pass and drawn afterwards on the half-offset grid
  // (drawDualCorner() in dualgrid.js). one with no dualTiles (no texture, or it hasn't loaded) is
  // drawn in the first pass in its colour instead. liquids' surfaces (foam, wakes...) go between what
  // shows under the pieces' edges and the pieces, so the ground's edge lies over them (surface.js)
  drawTiles(camera) {
    const view = camera.view();
    const firstCol = Math.max(this.left, this.colAt(view.left));
    const lastCol = Math.min(this.left + this.cols - 1, this.colAt(view.right));
    const firstRow = Math.max(this.top, this.rowAt(view.top));
    const lastRow = Math.min(this.top + this.rows - 1, this.rowAt(view.bottom));

    // round to actual device pixels (pixelDensity() is 2 on most high res screens)
    const density = pixelDensity();
    const toPixel = (value) => Math.round(value * density) / density;

    // the screen position of every half tile edge, from half a tile before the first column to half a
    // tile after the last (dual grid pieces hang half off the edge). x(2 * col) is a column's left
    // edge and x(2 * col + 1) is its middle, which is where dual grid pieces start and end. both grids
    // use these numbers so they line up exactly
    const xs = [];
    for (let half = 2 * firstCol - 1; half <= 2 * lastCol + 3; half++) xs.push(toPixel(camera.drawnPosition(half * TILE / 2, 0).x));
    const ys = [];
    for (let half = 2 * firstRow - 1; half <= 2 * lastRow + 3; half++) ys.push(toPixel(camera.drawnPosition(0, half * TILE / 2).y));
    // looks up an edge by its half tile number (xs[0] is half number 2 * firstCol - 1)
    const x = (half) => xs[half - 2 * firstCol + 1];
    const y = (half) => ys[half - 2 * firstRow + 1];

    // screen positions now, since resetMatrix() gets rid of the camera transform until pop()
    push();
    resetMatrix();
    noStroke();
    // the map being played draws from TileCache (below): the same tiles, painted once into chunks.
    // previews draw theirs every frame
    if (typeof worldMap !== 'undefined' && this === worldMap) {
      const sx = (half) => toPixel(camera.drawnPosition(half * TILE / 2, 0).x);
      const sy = (half) => toPixel(camera.drawnPosition(0, half * TILE / 2).y);
      const chunks = TileCache.chunksFor(this, firstCol, lastCol, firstRow, lastRow);
      // kept for drawing walls again over what's behind them (drawWallsOver())
      const at = (wx, wy) => {
        const p = camera.drawnPosition(wx, wy);
        return { x: toPixel(p.x), y: toPixel(p.y) };
      };
      TileCache.drawn = { map: this, chunks, sx, sy, at };
      TileCache.drawLayer(chunks, 'base', sx, sy);
      // animated tiles aren't in the chunks
      for (const c of chunks) {
        for (const [col, row, type] of c.animated) {
          if (col < firstCol || col > lastCol || row < firstRow || row > lastRow) continue;
          image(tileImageAt(type, col, row), x(2 * col), y(2 * row), x(2 * col + 2) - x(2 * col), y(2 * row + 2) - y(2 * row));
        }
      }
      // out to every 4th tile, as it works the shore out again whenever these change
      const back = (v) => Math.floor(v / 4) * 4;
      const wide = camera.wideView?.() ?? view; // camera.js
      Surface.draw(this, Math.max(this.left, back(this.colAt(wide.left))), Math.min(this.left + this.cols - 1, back(this.colAt(wide.right)) + 3), Math.max(this.top, back(this.rowAt(wide.top))), Math.min(this.top + this.rows - 1, back(this.rowAt(wide.bottom)) + 3), sx, sy); // surface.js
      TileCache.drawLayer(chunks, 'pieces', sx, sy);
      for (const c of chunks) drawFieldWind(this, c.blown, firstCol, lastCol + 1, firstRow, lastRow + 1, x, y); // dualgrid.js
      pop();
      return;
    }
    this.paintTiles(firstCol, lastCol, firstRow, lastRow, x, y);
    // every corner where four tiles meet, including along the far edges (dualgrid.js): what shows
    // under their edges, then liquids' surfaces over that (so the water under a bank's ragged edge
    // has its shade and foam too), then the pieces
    for (let row = firstRow; row <= lastRow + 1; row++) {
      for (let col = firstCol; col <= lastCol + 1; col++) drawDualCorner(this, col, row, x, y, null, 'under');
    }
    Surface.draw(this, firstCol, lastCol, firstRow, lastRow, x, y); // surface.js
    for (let row = firstRow; row <= lastRow + 1; row++) {
      for (let col = firstCol; col <= lastCol + 1; col++) drawDualCorner(this, col, row, x, y, null, 'pieces');
    }
    Pits.draw(this, firstCol, lastCol, firstRow, lastRow, x, y); // pits.js
    Cliffs.draw(this, firstCol, lastCol, firstRow, lastRow, x, y); // cliffs.js
    pop();
  }

  // the normal tiles from firstCol, firstRow to lastCol, lastRow (already on the map), with x(half) and
  // y(half) where half tile edges land. animated is a list to put animated tiles in instead of drawing
  // them (TileCache), or null
  paintTiles(firstCol, lastCol, firstRow, lastRow, x, y, animated = null) {
    for (let row = firstRow; row <= lastRow; row++) {
      const top = y(2 * row);
      const h = y(2 * row + 2) - top;
      // the tile type at a column on this row. skips get()'s bounds check because the columns are
      // already clamped to the map. undefined for empty
      const rowStart = this.index(this.left, row) - this.left;
      const typeAt = (col) => TILE_TYPES[this.tiles[rowStart + col]];

      for (let col = firstCol; col <= lastCol; col++) {
        const type = typeAt(col);
        // empty tiles show the background, and dual grid tiles come later
        if (!type || type.dualTiles || type.cliffImg || type.pit || type.rises) continue; // cliffs.js, pits.js, backgrounds.js
        const left = x(2 * col);
        if (type.img) {
          if (animated && type.frameImgs.length > 0) {
            animated.push([col, row, type]);
            continue;
          }
          // its variant or animation frame (tiles.js)
          image(tileImageAt(type, col, row), left, top, x(2 * col + 2) - left, h);
          continue;
        }
        // keep going while the next tile matches, then draw them all as one rect
        let end = col;
        while (end < lastCol && typeAt(end + 1) === type) end++;
        fill(type.fill);
        rect(left, top, x(2 * end + 2) - left, h);
        col = end;
      }
    }
  }

  // the objects that lie on the ground, with the tiles, in the order they were placed so later ones go
  // on top. standing ones (objects.js) are sorted in with the characters instead (standingObjects(),
  // sketch.js)
  drawObjects(camera) {
    const view = camera.view();
    for (const obj of this.builtObjects()) this.drawGroundUnder(obj, view);
    for (const obj of this.builtObjects()) {
      const { standing, plant, pads } = OBJECT_TYPES[obj.type];
      // pads are sorted in too (lilypads.js)
      if (!standing && !plant && !pads) this.drawObject(obj, view);
    }
  }

  // what's lying round obj's foot (groundImage in objects.js), its middle where a trunk is
  drawGroundUnder(obj, view) {
    const type = OBJECT_TYPES[obj.type];
    if (!type.groundImage) return;
    const art = getArt(type.groundImage, 'object', type.name);
    if (!artLoaded(art)) return;
    const x = (obj.col + type.width / 2) * TILE;
    const y = (obj.row + type.height) * TILE - GROUND_UNDER * ART_SCALE;
    const size = artDrawnSize(art);
    if (x + size.w / 2 < view.left || x - size.w / 2 > view.right || y + size.h / 2 < view.top || y - size.h / 2 > view.bottom) return;
    // not out past the map's edges, and not on water, where what falls floats instead (fallIn() in particles.js)
    const [x0, y0] = [this.left * TILE, this.top * TILE];
    const [w, h] = [this.cols * TILE, this.rows * TILE];
    const wet = [];
    for (let row = this.rowAt(y - size.h / 2); row <= this.rowAt(y + size.h / 2); row++) {
      for (let col = this.colAt(x - size.w / 2); col <= this.colAt(x + size.w / 2); col++) if (this.get(col, row)?.liquid) wet.push([col, row]);
    }
    const cut = wet.length > 0 || x - size.w / 2 < x0 || x + size.w / 2 > x0 + w || y - size.h / 2 < y0 || y + size.h / 2 > y0 + h;
    if (cut) {
      drawingContext.save();
      drawingContext.beginPath();
      drawingContext.rect(x0, y0, w, h);
      for (const [col, row] of wet) drawingContext.rect(col * TILE, row * TILE, TILE, TILE);
      drawingContext.clip(wet.length ? 'evenodd' : 'nonzero');
    }
    drawArt(art, onArtGrid(x), onArtGrid(y), { anchor: 'center', frame: tileHash(obj.col, obj.row) % art.frames });
    if (cut) drawingContext.restore();
  }

  // the objects that can do more than grow: all but the plants with no light, particles or fire of their own.
  // a map can have a thousand of those and a few dozen of these, and lights, shadows, particles and fire all
  // go through them every frame. found once a frame
  builtObjects() {
    const kept = this.builtKept;
    const frame = globalThis.frameCount;
    if (frame !== undefined && kept?.frame === frame && kept.objects === this.objects && kept.length === this.objects.length) return kept.list;
    // the same list as last frame while they're all the same, which is quicker to check
    if (frame !== undefined && kept?.stamp === this.stamp && kept.objects === this.objects && kept.length === this.objects.length && this.objects.every((obj, i) => obj === kept.each[i] && obj.type === kept.types[i])) {
      kept.frame = frame;
      return kept.list;
    }
    const list = this.objects.filter((obj) => {
      const type = OBJECT_TYPES[obj.type];
      return !type?.plant || type.light || type.particles || type.fire || type.solid;
    });
    this.builtKept = { frame, stamp: this.stamp, objects: this.objects, length: this.objects.length, each: this.objects.slice(), types: this.objects.map((obj) => obj.type), list };
    return list;
  }

  // standing objects, and the objects moving sound blocks carry (SoundBlocks.carried()), which are
  // drawn and lit like them but aren't in this.objects, so nothing bumps into them or saves them. not
  // plants, which are drawn all together and take the light of the ground they're on (plants.js)
  // they're found once a frame, as drawing and lighting ask for them a few times each
  standingObjects() {
    const kept = this.standingKept;
    const frame = globalThis.frameCount;
    if (frame !== undefined && kept?.frame === frame && kept.objects === this.objects && kept.length === this.objects.length) return kept.list;
    const list = this.builtObjects().filter((obj) => OBJECT_TYPES[obj.type].standing && !OBJECT_TYPES[obj.type].plant).concat(SoundBlocks.carried(this));
    this.standingKept = { frame, objects: this.objects, length: this.objects.length, list };
    return list;
  }

  // the tiles solid carried objects (cars) cover now, as world px boxes. characters' feet stop at them
  // like at each other's (Character.stopAtOthers())
  movingSolids() {
    return SoundBlocks.carried(this).filter((obj) => OBJECT_TYPES[obj.type].solid).map((obj) => {
      const type = OBJECT_TYPES[obj.type];
      return { x: obj.col * TILE, y: obj.row * TILE, w: type.width * TILE, h: type.height * TILE };
    });
  }

  // one object, unless it's off screen (view, camera.view()). its picture (art.js; its openImage while
  // it's the open chest, InventoryScreen.storage) goes at its own size with its bottom middle on the
  // middle of its base, so a tree can be taller than its tiles. without one it's a placeholder box.
  // then the marks shots have left on it (guns.js), unless marks is false
  drawObject(obj, view, marks = true) {
    const type = OBJECT_TYPES[obj.type];
    const x = obj.col * TILE;
    const y = obj.row * TILE;
    const w = type.width * TILE;
    const h = type.height * TILE;
    const open = InventoryScreen.storage === obj && type.openImage; // inventory.js
    const art = getArt(open ? type.openImage : this.pictureOf(obj), 'object', type.name);
    // a light on its own (drawLightMark(), lighteditor.js) is only seen in the editor, as a mark where it shines from
    if (type.lightMarker) {
      if (Editor.active) drawLightMark(obj, x, y, w, h);
      return;
    }
    if (!this.objectOnScreen(obj, view, art)) return;
    // a plant in a preview (the map's are Plants.things())
    if (type.plant) return Plants.drawStill(type, x + w / 2, y + h);
    // a lid opening plays from when it opened (StorageObjects.openedAt), anything else from page load
    const time = (millis() - (open ? StorageObjects.openedAt : 0)) / 1000;
    // a turning one (a follow spot) shows the frame pointing where its light does (objectTurn(), lightkinds.js)
    // on the art grid (onArtGrid() in art.js): one on its tiles already is, a carried one may not be
    const shown = type.tree ? Plants.swayed(obj, art, this) : art; // plants.js
    if (!drawArt(shown, onArtGrid(x + w / 2), onArtGrid(y + h), { time, frame: objectFrame(obj, shown, this) })) {
      // placeholder: a rounded box a bit smaller than its tiles, so it looks like it's sitting on the
      // floor instead of being part of it
      fill(type.fill);
      stroke(0, 0, 0, 90);
      strokeWeight(2);
      rect(x + 3, y + 3, w - 6, h - 6, 5);
      noStroke();
    }
    if (type.door) Routines.drawDoor(obj, x + w / 2, y + h); // routines.js
    if (marks && obj.marks) drawObjectMarks(obj);
    if (marks && typeof ElixirTrail !== 'undefined') ElixirTrail.drawOn(obj); // elixirgun.js
  }

  // the picture setting object obj shows (while it isn't an open chest): a stall's shut one while nobody's keeping it
  pictureOf(obj) {
    const type = OBJECT_TYPES[obj.type];
    return type.closedImage && Routines.shut(obj) ? type.closedImage : type.image; // routines.js
  }

  // does object obj's picture (art, its type's by default) show in view? a picture can reach up past
  // its tiles and out past their sides, so a tree whose trunk is just below the screen still shows
  // its top
  objectOnScreen(obj, view, art = null) {
    const b = this.objectBox(obj, art);
    return !(b.x0 > view.right || b.x1 < view.left || b.y0 > view.bottom || b.y1 < view.top);
  }

  // the box round object obj's picture (art, its type's by default) and tiles, world px { x0, y0, x1, y1 }
  objectBox(obj, art = null) {
    const type = OBJECT_TYPES[obj.type];
    const x = obj.col * TILE;
    const y = obj.row * TILE;
    const w = type.width * TILE;
    const h = type.height * TILE;
    const size = artDrawnSize(art ?? getArt(type.image, 'object', type.name));
    const sides = Math.max(w, size?.w ?? 0) / 2;
    return { x0: x + w / 2 - sides, y0: Math.min(y, y + h - (size?.h ?? 0)), x1: x + w / 2 + sides, y1: y + h };
  }

  // ---------- walls in front of things (how tall tiles stand, tiles.js) ----------

  // a wall short of the ceiling (reachesCeiling() in tiles.js) and a tile or more tall is raised, like
  // a crate or a building in Stardew Valley: each bit of it is drawn its height up the screen from the
  // ground it stands on. its top's first rows, as many as it's tiles tall, and the faces under them
  // are drawn over open floor behind it, where you can walk and it hides you. a divider running up
  // the screen stands on the floor its tiles' height further down, so it meets a back wall that much
  // up its face. the raised wall tile col, row is part of, { top, foot (its first and last rows),
  // up (rows its height is) }, or null
  raisedWall(col, row) {
    let top = row;
    let type = this.get(col, top);
    while (wallFace(type)) type = this.get(col, --top);
    const h = tileHeight(type);
    const up = Math.floor(h / TILE);
    if (h <= 0 || up < 1 || reachesCeiling(type)) return null;
    while (tileHeight(this.get(col, top - 1)) === h) top--;
    let foot = row;
    while (tileHeight(this.get(col, foot + 1)) === h) foot++;
    while (wallFace(this.get(col, foot + 1))) foot++;
    return { top, foot, up };
  }

  // is tile col, row a wall's drawn over open floor (raisedWall(), freeStanding()), with no wall behind
  // its top? things walk, see and fly there as on the floor (isSolid(), clearLine(), Arrow.ground() in weapons.js). kept for the frame
  // (forFrame()): every particle there asks, every step
  openGround(col, row) {
    if (!this.get(col, row)?.solid) return false;
    const opens = this.forFrame('opens');
    const i = this.index(col, row);
    let open = opens.get(i);
    if (open === undefined) {
      const raised = this.raisedWall(col, row);
      // a divider's top climbing a back wall is drawn over that wall, so it's as open as the wall is there
      const climbs = raised && this.get(col, raised.top - 1)?.solid;
      const wall = climbs ? this.freeStanding(col, raised.top - 1) : raised ?? this.freeStanding(col, row);
      opens.set(i, (open = Boolean(wall) && row < wall.top + wall.up && row < wall.foot));
    }
    return open;
  }

  // a wall up to the ceiling with floor behind it, built like a raised one: a row of tops over as many
  // rows of faces as it's tiles tall (a pillar, the wall between two rooms), or cut off by the bottom of
  // the map before its foot. it's walked behind like a raised wall (raisedWall() gives the same), only
  // for openGround() and frontFoot(): the light already has it standing on its foot (shadowBoxes() in
  // lightshadows.js). all of its run across is built so or none of it is: rock isn't, and stays solid
  freeStanding(col, row) {
    let top = row;
    while (wallFace(this.get(col, top))) top--;
    const h = tileHeight(this.get(col, top));
    const up = Math.floor(h / TILE);
    if (!reachesCeiling(this.get(col, top)) || up < 1) return null;
    while (tileHeight(this.get(col, top - 1)) === h) top--;
    const stands = this.forFrame('standing');
    if (!stands.has(this.index(col, top))) {
      // the top's back edge, floor behind it, or the foot of a wall standing there. the run ends where
      // there's none (the solid mass its end runs into)
      const edge = (c) => {
        const behind = this.get(c, top - 1);
        return tileHeight(this.get(c, top)) === h && Boolean(behind) && (!behind.solid || wallFace(behind));
      };
      const built = (c) => {
        let last = top;
        while (tileHeight(this.get(c, last + 1)) === h) last++;
        const tops = last - top + 1;
        last = this.facesFoot(c, last);
        // (a default wall, a tile tall, stays solid at the map's bottom)
        if (last === this.top + this.rows - 1) return up > 1 && last - top < up;
        return tops === 1 && last - top === up;
      };
      let left = col;
      let right = col;
      while (edge(left - 1)) left--;
      while (edge(right + 1)) right++;
      let all = edge(col);
      for (let c = left; c <= right && all; c++) all = built(c);
      for (let c = left; c <= right; c++) stands.set(this.index(c, top), all);
    }
    return stands.get(this.index(col, top)) ? { top, foot: top + up, up } : null;
  }

  // the last row of the faces under a wall's tile col, row (row itself with none). they go on down to
  // the floor behind a raised wall's top drawn over them (a divider meeting a back wall), as the light
  // has them (shadowBoxes() in lightshadows.js)
  facesFoot(col, row) {
    while (wallFace(this.get(col, row + 1))) row++;
    const behind = wallFace(this.get(col, row)) ? this.raisedWall(col, row + 1) : null;
    return behind && behind.top === row + 1 ? Math.min(row + behind.up, behind.foot - 1) : row;
  }

  // a Map by tile index (index()) kept as this[name] for what's worked out about tiles: till a tile or
  // a kind of tile changes (stamp), or only the next frame (p5's frameCount) without the editor (tests)
  forFrame(name) {
    const frame = typeof Editor !== 'undefined' ? -1 - this.stamp : globalThis.frameCount;
    if (frame === undefined || this.frames?.[name] !== frame) {
      this[name] = new Map();
      (this.frames ??= {})[name] = frame;
    }
    return this[name];
  }

  // the foot of the wall whose upright front tile col, row is part of, world px: its faces, and its
  // top as far up from them as it's tall. null for a tile that isn't one: floor, or a wall's top
  // further back, which is seen from above where it stands (a wall's side, a long low wall's length):
  // a sprite's wider than its feet, so hugging a side wall you'd lose half of it.
  // every bit of a raised wall is upright, standing on the floor its height down (raisedWall()).
  // kept for the frame (forFrame()), as every character, object and particle asks about the tiles
  // round it
  frontFoot(col, row) {
    if (!this.inside(col, row)) return null;
    const foots = this.forFrame('foots');
    const i = this.index(col, row);
    let foot = foots.get(i);
    if (foot === undefined) foots.set(i, (foot = this.workOutFrontFoot(col, row)));
    return foot;
  }

  // is there any wall on the map with an upright front? most outside maps have none, and then nothing's
  // ever behind one
  hasFronts() {
    const kept = this.forFrame('fronts');
    if (!kept.has('any')) kept.set('any', this.tiles.some((name) => tileHeight(TILE_TYPES[name]) > 0 || wallFace(TILE_TYPES[name])));
    return kept.get('any');
  }

  workOutFrontFoot(col, row) {
    const raised = this.raisedWall(col, row);
    if (raised) return (Math.min(row + raised.up, raised.foot) + 1) * TILE;
    const type = this.get(col, row);
    const h = tileHeight(type);
    if (h <= 0 && !wallFace(type)) return null;
    let below = row;
    if (h > 0) {
      while (tileHeight(this.get(col, below + 1)) === h) below++;
      if (!wallFace(this.get(col, below + 1))) {
        const cut = this.freeStanding(col, row); // its foot's past the bottom of the map
        return cut && (cut.foot + 1) * TILE;
      }
      if ((below - row) * TILE >= h) return null;
    }
    return (this.facesFoot(col, below) + 1) * TILE;
  }

  // the bits of walls' upright fronts (frontFoot()) inside world box x0, y0, x1, y1, each tile's
  // x0, y0, x1, y1, foot added onto the end of `out` (numbers, not an object each: there's one call or
  // two for every particle every frame). for something small (a particle) to be drawn behind or in
  // front of by where it stands, px by px (ParticleSystem.meetWalls() in particles.js)
  frontsIn(x0, y0, x1, y1, out) {
    if (!this.hasFronts()) return;
    for (let row = this.rowAt(y0); row * TILE < y1; row++) {
      for (let col = this.colAt(x0); col * TILE < x1; col++) {
        if (!this.get(col, row)?.solid) continue;
        const foot = this.frontFoot(col, row);
        if (foot === null) continue;
        out.push(Math.max(col * TILE, x0), Math.max(row * TILE, y0), Math.min((col + 1) * TILE, x1), Math.min((row + 1) * TILE, y1), foot);
      }
    }
  }

  // the walls in front of something standing with its feet at feetY, inside box ({ x0, y0, x1, y1 },
  // world px), as boxes the same way to draw over it. sorted like a crate: any wall's upright front
  // standing further forward than your feet (frontFoot()) hides you, beside it too (an arm reaching
  // past a wall's end is inside it). whole tiles, tiles side by side the same are one box, with their foot
  wallsInFront(box, feetY) {
    const found = [];
    if (!this.hasFronts()) return found;
    const c1 = Math.ceil(box.x1 / TILE);
    for (let row = Math.floor(box.y0 / TILE); row < box.y1 / TILE; row++) {
      const y0 = Math.max(row * TILE, box.y0);
      const y1 = Math.min((row + 1) * TILE, box.y1);
      if (y0 >= y1) continue;
      for (let col = Math.floor(box.x0 / TILE), end; col < c1; col = end) {
        const foot = this.frontFoot(col, row);
        for (end = col + 1; end < c1 && this.frontFoot(end, row) === foot; end++);
        if (foot === null || foot <= feetY) continue;
        found.push({ x0: Math.max(col * TILE, box.x0), y0, x1: Math.min(end * TILE, box.x1), y1, foot });
      }
    }
    return found;
  }

  // is object obj on a wall (a sign, a window, a torch)? it's part of it then, so the wall never hides it
  standsOnWall(obj) {
    const type = OBJECT_TYPES[obj.type];
    const tile = this.get(obj.col + Math.floor(type.width / 2), obj.row + type.height - 1);
    return tileHeight(tile) > 0 || wallFace(tile);
  }

  // where standing object obj sorts by among characters, world px: its base, or the foot of the wall it's on.
  // by its base, someone behind that wall would go after it, and the wall drawn again over them would cut it.
  // over everyone if it's overhead
  objectFoot(obj) {
    const type = OBJECT_TYPES[obj.type];
    if (type.overhead) return Infinity;
    const row = obj.row + type.height - 1;
    const wall = this.standsOnWall(obj) ? this.frontFoot(obj.col + Math.floor(type.width / 2), row) : null;
    return wall ?? (row + 1) * TILE;
  }

  // draws the walls in front of something (wallsInFront()) over it again, world positions, from the
  // tile layer the map was drawn from this frame (TileCache.drawn). only the map being played has one
  drawWallsOver(box, feetY) {
    if (TileCache.drawn?.map === this) this.drawWallRects(this.wallsInFront(box, feetY));
  }

  // draws the tile layer again inside world px rects ({ x0, y0, x1, y1 }) of walls
  drawWallRects(walls) {
    const drawn = TileCache.drawn;
    if (drawn?.map !== this || !walls.length) return;
    const world = drawingContext.getTransform();
    const n = TileCache.size * TILE;
    const chunks = drawn.chunks.filter((c) => walls.some((w) => w.x0 < (c.col * TILE) + n && w.x1 > c.col * TILE && w.y0 < (c.row * TILE) + n && w.y1 > c.row * TILE));
    const ctx = drawingContext;
    push();
    resetMatrix();
    ctx.save();
    ctx.beginPath();
    for (const w of walls) {
      const a = drawn.at(w.x0, w.y0);
      const b = drawn.at(w.x1, w.y1);
      ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    }
    ctx.clip();
    // shortcut: animated tiles and liquids' surfaces (drawTiles()) aren't drawn again, no wall has them
    TileCache.drawLayer(chunks, 'base', drawn.sx, drawn.sy);
    TileCache.drawLayer(chunks, 'pieces', drawn.sx, drawn.sy);
    // and the marks on them (Fires.drawScorch() in fire.js), in world positions again
    ctx.setTransform(world);
    for (const w of walls) Fires.drawScorchIn(this, w.x0, w.y0, w.x1, w.y1);
    if (typeof Wet !== 'undefined') for (const w of walls) for (const wet of [Wet, ElixirTrail]) wet.draw(this, w.x0, w.y0, w.x1, w.y1); // watergun.js, elixirgun.js
    ctx.restore();
    pop();
  }
}

// how far behind an object's front line the middle of its groundImage is, art px
const GROUND_UNDER = 8;

// the frame of its sheet object obj on map shows, or undefined for one that plays by the clock: a sheet of leans' is
// how far it's blown (plants.js), a tree's or one with variants' is picked by where it is, a turning one's the way its light points (lightkinds.js)
function objectFrame(obj, art, map) {
  const type = OBJECT_TYPES[obj.type];
  if (type.tree && art?.frames === PLANTS.leans) return Plants.swayFrame((obj.col + type.width / 2) * TILE, (obj.row + type.height) * TILE, art, map);
  if ((type.variants || type.tree) && artLoaded(art)) return tileHash(obj.col, obj.row) % art.frames; // art.js, tiles.js
  return MagicDoor.frame(obj) ?? objectTurn(obj)?.frame; // magicdoor.js
}

// ---------- the tile layer, painted once ----------
//
// drawing every tile and dual grid corner each frame was a thousand or so image() calls. instead the
// map being played (drawTiles()) paints its tiles into chunks, TileCache.size tiles square at the
// tiles' own art resolution, by the same code (paintTiles(), drawDualCorner()), and each frame just
// scales the chunks on screen. two layers a chunk: the tiles plus what shows under the dual grid
// pieces' edges, then the pieces, so liquids' surfaces still go between (surface.js). animated tiles
// are left out and drawn as they are each frame, and so is the wind in a field (drawFieldWind() in dualgrid.js).
// a chunk's painted again when any tile it reads (its own and two round it, for the corners on its
// edges and what's worn there, wornAt() in dualgrid.js) has changed, or any tile kind's look has (the tile editor), so nothing has to tell it
const TileCache = {
  size: 16,
  // chunks kept when they're off screen, at most, the ones seen longest ago go first
  most: 64,
  // art px a tile in the chunks (artRes())
  res: 0,
  chunks: new Map(),
  map: null,
  // the looks of the tile kinds on the map as last seen (looks()), by name, and a number that goes up when one changes
  seen: new Map(),
  version: 0,
  frame: 0,
  painter: null,
  // this frame's chunks on screen and where world px land there (drawTiles(), drawWallsOver())
  drawn: null,

  // the biggest picture a tile has, px across, so no tile loses detail
  artRes() {
    let res = TILE / ART_SCALE;
    for (const type of Object.values(TILE_TYPES)) {
      for (const img of [type.img, type.dualTiles?.[0b1111], ...(type.variantImgs ?? []), ...(type.frameImgs ?? [])]) {
        if (img?.width > res) res = img.width;
      }
    }
    return Math.min(TILE * 2, res);
  },

  // everything about the tile kinds that changes how they're drawn. objects by identity: setTile()
  // makes new ones. only the ones on the map and what those are drawn with, as the editor loads
  // hundreds more (Regions.loadAll() in falling.js) and each would paint it all again
  looks(map) {
    const kinds = map.forFrame('kinds');
    if (!kinds.size) {
      for (const name of new Set(map.tiles)) {
        const type = TILE_TYPES[name];
        for (const other of [name, type?.worn, type?.cliffGround]) if (TILE_TYPES[other]) kinds.set(other, true);
      }
    }
    let fresh = !this.res;
    let changed = false;
    for (const name of kinds.keys()) {
      const type = TILE_TYPES[name];
      if (!type) continue;
      const now = [type.layer, type.img, type.dualTiles, type.fill, type.blendsWith, type.worn, type.fieldArt, type.variantImgs, type.frameImgs, type.cliffImg, type.pitImg, type.rises];
      const was = this.seen.get(name);
      if (was && now.every((v, i) => v === was[i])) continue;
      this.seen.set(name, now);
      fresh = true;
      if (was) changed = true;
    }
    if (changed) this.version++;
    if (fresh) this.res = this.artRes();
  },

  // the tiles chunk c reads, in order, as a list of names (null off the map), and how its cliffs look
  readNames(map, c, into) {
    const n = this.size;
    let i = 0;
    for (let row = c.row - 2; row <= c.row + n + 1; row++) {
      for (let col = c.col - 2; col <= c.col + n + 1; col++) {
        into[i++] = map.inside(col, row) ? map.tiles[map.index(col, row)] : null;
      }
    }
    into[i++] = Cliffs.looks(map, c.col, c.col + n - 1, c.row, c.row + n - 1); // cliffs.js
    return into;
  },

  // the chunks covering firstCol..lastCol, firstRow..lastRow of map, painted and up to date
  chunksFor(map, firstCol, lastCol, firstRow, lastRow) {
    if (this.map !== map) {
      this.chunks.clear();
      this.map = map;
    }
    this.frame++;
    this.looks(map);
    const n = this.size;
    const list = [];
    // a tile further each way, for dual grid pieces hanging half a tile past the map's edges
    const left = Math.floor((firstCol - 1) / n) * n;
    const top = Math.floor((firstRow - 1) / n) * n;
    let painted = false;
    for (let row = top; row <= lastRow + 1; row += n) {
      for (let col = left; col <= lastCol + 1; col += n) {
        const c = this.chunkAt(col, row);
        painted = this.refresh(map, c) || painted;
        list.push(c);
      }
    }
    // one of those just off the screen a frame, so walking on doesn't paint a row of them at once
    if (!painted) this.paintAhead(map, left, lastCol + 1, top, lastRow + 1);
    // forget the ones off screen longest, never one on screen (a big map zoomed right out shows more
    // than most, and they'd be painted again every frame)
    if (this.chunks.size > this.most) {
      const old = [...this.chunks.entries()].filter(([, c]) => c.used !== this.frame).sort((p, q) => p[1].used - q[1].used);
      for (const [key] of old.slice(0, this.chunks.size - this.most)) this.chunks.delete(key);
    }
    return list;
  },

  // the chunk whose top left tile is col, row, seen this frame
  chunkAt(col, row) {
    const key = col + ',' + row;
    let c = this.chunks.get(key);
    if (!c) {
      c = { col, row, names: [], check: [], version: -1, res: 0, base: null, pieces: null, animated: [], blown: [] };
      this.chunks.set(key, c);
    }
    c.used = this.frame;
    return c;
  },

  // paints chunk c again if it's out of date, and says whether it was
  refresh(map, c) {
    const asWas = c.stamp === map.stamp && c.version === this.version && c.res === this.res;
    const now = asWas ? c.names : this.readNames(map, c, c.check);
    const old = !asWas && (c.version !== this.version || c.res !== this.res || now.some((name, i) => name !== c.names[i]));
    if (old) {
      const box = c.version === this.version && c.res === this.res ? this.changedBox(c, now) : null;
      c.check = c.names;
      c.names = now;
      this.paint(map, c, box);
    }
    c.stamp = map.stamp;
    return old;
  },

  // the tiles of chunk c that look different now it reads `now` (readNames()), as { left, right, top, bottom }: the
  // changed ones and two round them. null for all of it, when its cliffs have changed
  changedBox(c, now) {
    const wide = this.size + 4;
    if (now[wide * wide] !== c.names[wide * wide]) return null;
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let i = 0; i < wide * wide; i++) {
      if (now[i] === c.names[i]) continue;
      const col = c.col - 2 + (i % wide);
      const row = c.row - 2 + Math.floor(i / wide);
      left = Math.min(left, col - 2);
      right = Math.max(right, col + 2);
      top = Math.min(top, row - 2);
      bottom = Math.max(bottom, row + 2);
    }
    const last = this.size - 1;
    return { left: Math.max(c.col, left), right: Math.min(c.col + last, right), top: Math.max(c.row, top), bottom: Math.min(c.row + last, bottom) };
  },

  // brings one chunk of the ring round the ones on screen (first to last tiles) up to date, if any's on the map
  paintAhead(map, left, right, top, bottom) {
    const n = this.size;
    for (let row = top - n; row <= bottom + n; row += n) {
      for (let col = left - n; col <= right + n; col += n) {
        if (row >= top && row <= bottom && col >= left && col <= right) continue;
        if (col + n <= map.left || row + n <= map.top || col >= map.left + map.cols || row >= map.top + map.rows) continue;
        if (this.refresh(map, this.chunkAt(col, row))) return;
      }
    }
    // then the same for zoomed out (Camera.nextView()), now and then as there's no hurry
    if (this.frame % 4) return;
    const next = gameCamera.nextView();
    const first = (v) => Math.floor((Math.floor(v / TILE) - 1) / n) * n;
    for (let row = Math.max(first(next.top) - n, first(map.top * TILE)); row <= Math.min(map.top + map.rows, next.bottom / TILE + n); row += n) {
      for (let col = Math.max(first(next.left) - n, first(map.left * TILE)); col <= Math.min(map.left + map.cols, next.right / TILE + n); col += n) {
        if (this.refresh(map, this.chunkAt(col, row))) return;
      }
    }
  },

  // paints chunk c's two layers, or only the tiles in box (changedBox()), so painting in the editor doesn't do 256
  // tiles for each one
  paint(map, c, box = null) {
    const n = this.size;
    const res = this.res;
    const px = n * res;
    if (this.painter?.width !== px) {
      this.painter?.remove();
      this.painter = lightGraphics(px, px); // lighting.js
      this.painter.noSmooth();
    }
    for (const layer of ['base', 'pieces']) {
      if (!c[layer] || c[layer].width !== px) {
        c[layer] = document.createElement('canvas');
        c[layer].width = c[layer].height = px;
      }
    }
    c.version = this.version;
    c.res = res;
    const inBox = ([col, row]) => !box || (col >= box.left && col <= box.right && row >= box.top && row <= box.bottom);
    const animated = [];
    c.blown = [];
    // only the corners this chunk has to itself, or ones along its edges would be drawn twice
    for (let row = c.row; row < c.row + n; row++) {
      for (let col = c.col; col < c.col + n; col++) {
        const art = fieldBlownAt(map, col, row); // dualgrid.js
        if (art) c.blown.push([col, row, art]);
      }
    }
    // half tile edges in the chunk's px
    const x = (half) => (half / 2 - c.col) * res;
    const y = (half) => (half / 2 - c.row) * res;
    const g = this.painter;
    // a tile past the box all round, for what hangs over its edges, but only the box is kept
    const left = Math.max(c.col, (box?.left ?? -Infinity) - 1);
    const right = Math.min(c.col + n - 1, (box?.right ?? Infinity) + 1);
    const top = Math.max(c.row, (box?.top ?? -Infinity) - 1);
    const bottom = Math.min(c.row + n - 1, (box?.bottom ?? Infinity) + 1);
    const firstCol = Math.max(map.left, left);
    const lastCol = Math.min(map.left + map.cols - 1, right);
    const firstRow = Math.max(map.top, top);
    const lastRow = Math.min(map.top + map.rows - 1, bottom);
    const part = box ? [(box.left - c.col) * res, (box.top - c.row) * res, (box.right - box.left + 1) * res, (box.bottom - box.top + 1) * res] : [0, 0, px, px];
    for (const layer of ['base', 'pieces']) {
      g.clear();
      drawingInto(g, () => {
        push();
        resetMatrix();
        noStroke();
        if (layer === 'base' && firstCol <= lastCol && firstRow <= lastRow) map.paintTiles(firstCol, lastCol, firstRow, lastRow, x, y, animated);
        for (let row = top; row <= bottom + 1; row++) {
          for (let col = left; col <= right + 1; col++) drawDualCorner(map, col, row, x, y, null, layer === 'base' ? 'under' : 'pieces');
        }
        if (layer === 'pieces') Pits.draw(map, firstCol, lastCol, firstRow, lastRow, x, y); // pits.js
        if (layer === 'pieces') Cliffs.draw(map, firstCol, lastCol, firstRow, lastRow, x, y); // cliffs.js
        pop();
      }); // lighting.js
      const ctx = c[layer].getContext('2d');
      ctx.clearRect(...part);
      ctx.drawImage(g.canvas, ...part, ...part);
    }
    c.animated = box ? [...c.animated.filter((tile) => !inBox(tile)), ...animated.filter(inBox)] : animated;
  },

  // one layer of the chunks onto the screen, each where its edges land (sx(half), sy(half), whole
  // device px like the tiles' own edges, so chunks meet without gaps)
  drawLayer(chunks, layer, sx, sy) {
    const ctx = drawingContext;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    const n = this.size;
    for (const c of chunks) {
      const left = sx(2 * c.col);
      const top = sy(2 * c.row);
      const px = n * c.res;
      ctx.drawImage(c[layer], 0, 0, px, px, left, top, sx(2 * (c.col + n)) - left, sy(2 * (c.row + n)) - top);
    }
    ctx.imageSmoothingEnabled = smooth;
  },
};
