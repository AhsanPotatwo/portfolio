// the tile catalogue: every kind of tile and what it does. maps (tilemap.js) only store names like
// 'grass' and look everything else up here. each tile is a file in assets/squimble-quest/tiles/, like
// tiles/grass.json, listed in tiles/index.json (datafiles.js), and this file loads them into
// TILE_TYPES and can turn them back into files.
//
// ============================== how to make a tile ==============================
//
// in the map editor (dev mode, then B), go to the Tiles tab and press New in the inspector (or right
// click a tile in the palette to change it). changes show up straight away, and Export downloads the
// files of any tiles that are new or changed (plus any new picture) to put in
// assets/squimble-quest/tiles/. the full guide is assets/squimble-quest/tiles/README.md.
//
// by hand: a file named after the tile, like tiles/lava.json, with only the settings that are
// different from TILE_DEFAULTS (each one is explained there), and its name in tiles/index.json:
//   { "colour": "#e4572e", "speed": 0.7, "damagePerSecond": 25 }
// rename or delete tiles in the tile editor, which keeps maps working (oldNames). the settings work on
// everyone (walk() and checkTile() in character.js). the order in index.json is the order in the editor bar, and where
// dual grid tiles meet the later one goes on top, so put the lower ones first (dirt before grass)
//
// ---------- adding a new tile setting ----------
//
//   1. add its normal value to TILE_DEFAULTS. anything that isn't in there gets ignored on load and save
//   2. make it do something, like in checkTile() in character.js for effects on whoever's standing there
//   3. add a TILE_BEHAVIOURS line (top of tileeditor.js) so it gets an editor row on the tab it names
//      (a tab name that doesn't exist yet makes a new tab)
// older tile files still load fine, missing settings just get the default
//
// =================================================================================

// paths from the root of the site
const TILE_IMAGE_FOLDER = 'assets/squimble-quest/tiles/normal/';
const DUAL_TILESET_FOLDER = 'assets/squimble-quest/tiles/dual-grid/';

// every tile starts with these, and they're also the only settings a tile can have
const TILE_DEFAULTS = {
  // the folder it's in on the editor's Tiles tab, like "Castle" (editor.js), or null for Unsorted
  folder: null,
  // what it looks like without a texture (also used in the editor bar for dual grid tiles with no
  // texture). it's pink so a missing colour is obvious, and a texture always covers it anyway
  colour: '#ff00ff',
  // true for ground that blends into its neighbours (grass, dirt, sand). drawn from a tileset on a
  // second grid (dualgrid.js)
  dualGrid: false,
  // the picture's file name, or null for just the colour. normal tiles look in TILE_IMAGE_FOLDER and
  // stretch it over each tile (16 x 16 pixel art works well). dual grid tiles look in
  // DUAL_TILESET_FOLDER and need 4 x 4 pieces
  texture: null,
  // more pictures for a normal tile with a texture, like ["grass-2.png", "grass-3.png"]
  // (TILE_IMAGE_FOLDER). each tile on the map shows the texture or one of these, picked by where it is
  // so it never changes, so a field doesn't look like the same square over and over. null for none
  variants: null,
  // pictures it goes through after its texture, like ["water-2.png", "water-3.png"], one every
  // frameTime seconds, so it moves (water, lava, flowers in the wind). every tile of the kind moves
  // together. a tile with frames doesn't use its variants. normal tiles only, null for none
  frames: null,
  frameTime: 0.25,
  // the names it had before, like ["flowers"], so maps that still say an old name get this tile. the
  // tile editor adds to it when a tile's renamed, or deleted with this one to replace it
  oldNames: null,
  // can't be walked on (walls, deep water)
  solid: false,
  // solid, but doesn't block seeing past it (deep water, a chasm), so enemies can spot you across it
  // (clearLine() in tilemap.js)
  seeThrough: false,
  // walking speed multiplier, 0.5 is half speed
  speed: 1,
  // a stepping stone: it waits down in the dark and comes up as you get near (backgrounds.js). its pictures can be
  // taller than they're wide, to have a side. and the sound it makes when you first tread on it, at a few different
  // notes, or null
  rises: false,
  treadSound: null,
  // hurts whoever's on it every second (lava), and every time they step onto it. spikes are an object, so
  // they go on any ground (damagePerStep in objects.js)
  damagePerSecond: 0,
  damagePerStep: 0,
  // heals whoever's on it every second, up to their max (a healing spring)
  healPerSecond: 0,
  // 0 to 0.95, ice is 0.9. you keep sliding the way you were going and only turn slowly, until you
  // hit something
  slippery: 0,
  // "up", "down", "left" or "right" (PUSH_DIRECTIONS). pushes whoever's on it that way at pushSpeed
  // tiles a second (conveyor belts, currents, wind). walking is 5. 0 doesn't push
  pushDirection: null,
  pushSpeed: 0,
  // the dual grid tiles that round off onto this one, like ["grass"]. null means all of them and []
  // means none. the rest stop in a straight line at its edge (looks better on planks and walls)
  blendsWith: null,
  // a dual grid tile's: the dual grid tile that shows where it's trodden, like "dirt-worn", in patches
  // away from its edges (wornAt() in dualgrid.js). other ground lying on it (grass) gets a lip of shade
  // too. null for neither
  worn: null,
  // the colour of that lip of shade, like "rgba(38, 48, 110, 0.38)" for snow on stone. null for earth brown
  lip: null,
  // a dual grid tile's: one big picture of the ground (DUAL_TILESET_FOLDER) its pieces are filled from by
  // where they are, like "grass_field.png", so its patches run on over lots of tiles and don't repeat for
  // a long way. cutField() in dualgrid.js says how it's laid out. null for just the tileset's whole pieces
  field: null,
  // the particle effects it keeps making, like ["lava-bubbles", "lava-smoke"] (particles/), or null
  // for none. each one bursts its rate (its Keep going tab) times a second on each tile on screen,
  // times particleRate (0.5 is half as often) (ParticleEmitters in particles.js)
  particles: null,
  particleRate: 1,
  // the sounds it keeps making, like ["lava-bubbling", "lava-rumble"] (sounds/), or null for none.
  // each one loops from the closest few tiles of this kind you can hear (SoundBlocks.updateTiles() in
  // soundblocks.js)
  sounds: null,
  // times how loud they are, 0.5 is half
  soundVolume: 1,
  // how many tiles away they're heard, or 0 for each sound's own Heard from
  soundRange: 0,
  // the most tiles of this kind each sound plays from at once, the closest ones. it's what stops a
  // lake of lava being hundreds of loops: more is fuller and louder in the middle of a big patch
  soundSpots: 3,
  // each of those plays up to this much higher or lower (0.1 is 10%), picked at random when it
  // starts, so they don't sound like copies of each other
  soundPitchVariety: 0.08,
  // footsteps on it, like ["grass-step"] (sounds/), or null for none. each step plays one at random,
  // never the same one twice in a row, so a few takes of a step sound less like a machine
  // (Character.footstep() in character.js, how often is FOOTSTEPS in config.js)
  stepSounds: null,
  // times how loud they are, 0.5 is half
  stepVolume: 1,
  // times how fast they play, so higher and shorter (2) or lower and longer (0.5). lets one step sound
  // do for a few materials, like dirt-step at 0.7 for mud
  stepPitch: 1,
  // each step plays up to this much higher or lower (0.1 is 10%), at random
  stepPitchVariety: 0.1,
  // how many tiles away other people's steps are heard, or 0 for each sound's own Heard from
  stepRange: 0,
  // how clearly feet leave prints in it, 0 to 1: 1 is loose sand, 0 is none (footprints.js)
  prints: 0,
  // particle effects each step on it kicks up, like ["step-dust"] (particles/), or null for none
  stepParticles: null,
  // how much rain lies in puddles on it, 0 to 1: paving's 1, and 0 is none, it all soaks in (rain.js)
  puddles: 0,

  // ---------- liquids (water, lava, slime...) and things you sink into (mud, quicksand) ----------
  // a liquid has a surface (surface.js: foam, glints, wakes, reflections) and things that land in it
  // go in: particles sink, spread or float (particles.js), arrows splash and sink (weapons.js), and
  // dropped items sink to the bottom or float (inventory.js). mud and quicksand aren't liquids, but
  // you sink into them
  liquid: false,
  // whoever's in it sinks in that much of their height (0.4 is about the waist), liquid or not,
  // shallower near the edge like a beach (Character.depthAt()), with the part under hidden or seen
  // through it and a ring where they meet the top (drawInLiquid() in character.js, LIQUID in
  // config.js). make it slow (speed) or hurt (damagePerSecond) as well
  sink: 0,
  // how much of the part under shows through, wobbling: 0 hides it (lava, mud), 1 is clear
  clarity: 0.4,
  // the ring round whoever's in it, where they meet the surface, and the foam, glints, wakes and
  // ripples on it, mixed with its colour (surface.js)
  surfaceColour: '#ffffff',
  // how clearly whoever and whatever stands by it or in it is mirrored in it, 0 to 1 (surface.js's
  // SURFACE_MIRROR). 0 for none
  reflects: 0.6,
  // what its bottom's like, seen through it by its clarity and as deep as its sink (bottom.js): 'sand' for shelves going
  // down with stones and weeds, 'tiles' for a built pool with straight walls, or null for none
  bottom: null,
  bottomColour: '#e0c48a',
  // it's a deck over a liquid beside it (a boardwalk), so the bottom carries on under it rather than coming up to it
  overWater: false,
  // how clear the strokes of light on its waves are (surface.js's SURFACE.waves). 1 is water, 0 for none
  waves: 0,
  // how clear its churning streaks of hotter and cooler melt are (surface.js's SURFACE.melt), for lava. 1 is lava, 0 for none
  melt: 0,
  // how clear the veils of colour on it are, like oil or mother of pearl (surface.js's SURFACE.sheen), for elixir. 1 is
  // elixir, 0 for none
  sheen: 0,
  // how quickly its waves, melt and sheen move. 1 is water, lower for thick liquids like sludge
  waveSpeed: 1,
  // how much it shines (surface.js's SURFACE_LIGHT): its glints, the lights mirrored in it and the sky's
  // light it gives back. 1 is water, lower for dull liquids like mud, 0 for none
  shine: 1,
  // it gives off light (lava): the ring glows and so does whoever's in it, from the surface up
  glow: false,
  // how strong the V shaped wake behind whoever wades through it is (wakes.js): 1 is normal, lower is
  // fainter (thick lava), 0 is none
  wake: 1,
  // particle effects (particles/): splash bursts when someone steps in, and ripple every so often
  // round them while they stand in it. ripples lie flat on the surface
  splashParticles: null,
  rippleParticles: null,
  // hot (lava): particles landing in it do what their effect says for hot liquids (inHot, sizzling
  // or burning up, particles.js). and particle effects that burst wherever any particle lands in it
  hot: false,
  landParticles: null,
  // particle effects when an arrow or a dropped item lands in it (Surface.plop() in surface.js), and
  // that drip off arrows shot by someone standing in it (weapons.js)
  dropParticles: null,
  dripParticles: null,
  // sounds (sounds/) for stepping in, one at random. wading is just stepSounds
  splashSounds: null,

  // ---------- fire (fire.js) ----------
  // whoever's in it catches fire (lava), burning with burnFire (a fire particle effect) for alightFor
  // seconds after they leave, hurt burnDamage a second while they burn
  setsAlight: false,
  burnFire: 'fire',
  alightFor: 4,
  burnDamage: 4,
  // fire spreads across it (wood, carpet): a fire on it catches the ground a px at a time, each px
  // burning for a bit of fuel (seconds), catching the px round it and is left scorched for a while. any liquid
  // that isn't hot puts fire out
  flammable: false,
  fuel: 4,

  // light and shadow (lighting.js): a lights/ name every tile of this kind glows with (lava), or a few that blend into each other (elixir), and how
  // tall it stands in px (tileHeight() below), null for WALL_HEIGHT if it's solid and blocks sight
  light: null,
  shadowHeight: null,
  // a solid tile with no shadow height that's the front of something low (a stage, a dais, a canal's
  // edge), which light goes over, so the problem check (mapLightLeaks()) doesn't count it as a wall
  // light gets through
  ledge: false,

  // part of a hill (cliffs.js): "front", its rock face, as many rows of them as it's high, "side", its left or
  // right edge, or "steps" up it. it's drawn over ground (cliffGround, a dual grid tile) that runs on under
  // it, from a sheet of pieces (cliffSheet, in TILE_IMAGE_FOLDER) that it picks by the tiles round it. its
  // texture's only for the editor
  cliff: null,
  cliffGround: 'grass',
  cliffSheet: null,
  // a hole with no bottom, that whoever walks or is knocked over it falls down (pits.js): the sheet of its rock
  // (TILE_IMAGE_FOLDER), like "pit_rock.png". its texture's only for the editor. null for not a hole
  pit: null,
  // part of the drop between two streets, for the sun's shadows (Terraces in cliffs.js): "face", the wall and what
  // tops it, or "steps", stairs and what's down their sides, which climb `rise` tiles a row
  terrace: null,
  rise: 1,
};

// ---------- how tall tiles stand ----------
// the game's seen from the front and a little above, so up the screen is both further away and
// higher up. a wall is drawn as its top (a tile with a height) over its face (solid, height 0). its
// upright front, the faces and its top as far up from them as it's tall, stands at its foot (the
// bottom of the faces), so it's drawn over anything standing behind that, whole tiles at a time like
// Stardew Valley sorts its trees: a pillar hides you, so does the far side of a low wall. like a crate
// it hides what has its feet behind it, beside it too: an arm reaching past a wall's end is inside it.
// the rest of a wall's top is seen from above, where it stands, so whatever's beside it is drawn over
// it. a wall
// short of the ceiling and a tile or more tall is raised (TileMap.raisedWall()), like a crate: it
// stands only on its foot, every bit of it hides what's behind where it stands, beside it too, and
// its top and upper faces are drawn over open floor you can walk behind it on. so is a wall up to the
// ceiling with floor behind it, a pillar or the wall between two rooms (TileMap.freeStanding()).
// TileMap.wallsInFront() works that out for the drawing (sketch.js) and the light (lighting.js), and
// lightshadows.js blocks light with a wall's top and faces together, from its foot

// how tall a solid tile that blocks sight is with no shadowHeight of its own, px. under it is a low
// wall: lamps hang above it and light its top
const WALL_HEIGHT = 32;

// how tall tile kind `type` stands, px, 0 for floor, walls' faces and cliffs (cliffs.js does their shadows)
function tileHeight(type) {
  if (!type || type.cliff) return 0;
  if (type.shadowHeight !== null && type.shadowHeight !== undefined) return type.shadowHeight;
  return type.solid && !type.seeThrough ? WALL_HEIGHT : 0;
}

// does tile kind `type` reach the ceiling: the solid mass, lamps hanging below it, its top only getting
// the sky? a wall left at the normal height does, and one CEILING_HEIGHT px or taller. a wall with a
// lower height of its own (a barrier, a partition two tiles tall) is that tall, and a lamp hanging well
// above it lights its top
const CEILING_HEIGHT = 96;
function reachesCeiling(type) {
  const h = tileHeight(type);
  return h > 0 && (h >= CEILING_HEIGHT || type.shadowHeight === null || type.shadowHeight === undefined);
}

// is it a wall's face: solid, upright, with no height of its own (its wall's top above it has that)? a
// cliff isn't: nothing's ever behind it, there's ground on top of it
function wallFace(type) {
  return Boolean(type?.solid) && !type.seeThrough && !type.cliff && tileHeight(type) === 0;
}

// does the dual grid tile `dual` round off onto `tile`? if not, it stops in a straight line at tile's
// edge (drawDualCorner() in dualgrid.js)
function blendsOnto(tile, dual) {
  return !tile.blendsWith || tile.blendsWith.includes(dual.name);
}

// pushDirection names to x, y
const PUSH_DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

// how fast you can turn on a slippery tile before slipperiness is taken into account (it's an
// approach() speed, utils.js). 0.9 slippery leaves you a tenth of it
const SLIPPERY_GRIP = 10;

// every tile by name, from the tile files (bottom of this file) and the tile editor. each has its settings plus:
//   layer       its position in the list. later dual grid tiles go on top
//   fill        its colour as a p5 colour, made once
//   textureImg  the texture (a p5 image) or null. the tile editor shows it
//   img         a normal tile's picture, or null
//   variantImgs the variants' pictures that loaded, maybe none (tileImageAt())
//   frameImgs   the frames' pictures that loaded, maybe none
//   dualTiles   a dual grid tileset cut into pieces (dualgrid.js), or null
//   cliffImg    a cliff's sheet of pieces (cliffs.js), or null
//   pitImg      a pit's sheet of rock (pits.js), or null
//   fieldArt    a dual grid tile's field (cutField() in dualgrid.js), or null
//   waiting     its pictures haven't been asked for yet (Regions in falling.js)
// without an img or dualTiles (no texture, or it hasn't loaded) it's drawn in its colour
const TILE_TYPES = {};

// adds a tile, or changes one, from its file's settings plus its name. its texture loads from its folder unless
// you pass in `picture` (a p5 image, like one just chosen in the tile editor). gives back a promise
// that finishes when the texture has loaded or failed, so the game can wait for it
//
// multiplayer: this calls p5 (color(), loadPicture() in art.js), so a server without p5 couldn't load tiles. the
// rules only need the settings, so the colour and pictures would go in a drawing-only step after.
// prepareArt() (utils.js) does the same for the other catalogues
function setTile(settings, picture = null) {
  return loadTilePictures(defineTile(settings), picture);
}

// the same without its pictures, which wait for loadTilePictures(). gives back the tile
function defineTile(settings) {
  // a tile that's being changed keeps its place, a new one goes on the end (after the last one, since
  // deleting tiles leaves gaps)
  const type = TILE_TYPES[settings.name] ?? { layer: Math.max(-1, ...Object.values(TILE_TYPES).map((other) => other.layer)) + 1 };
  // defaults go on first, so a setting that's been left out goes back to normal instead of keeping
  // its old value
  Object.assign(type, TILE_DEFAULTS, settings);
  TILE_TYPES[type.name] = type;
  type.fill = color(MapColours.hex(type.colour)); // mapcolours.js
  // just its colour for now
  Object.assign(type, { waiting: true, textureImg: null, img: null, dualTiles: null, variantImgs: [], frameImgs: [], cliffImg: null, pitImg: null, fieldArt: null });
  return type;
}

// loads its pictures, or uses `picture` for its texture. gives back a promise like setTile()'s
function loadTilePictures(type, picture = null) {
  type.waiting = false;
  useTexture(type, picture);
  const extras = Promise.all([useExtraPictures(type), useField(type)]).then(() => MapColours.dressTile(type));
  // nothing to load
  if (picture || !type.texture) return extras;
  // it's just its colour until the texture loads
  return Promise.all([extras, new Promise((done) => {
    loadPicture(texturePath(type), (img) => {
      useTexture(type, img);
      done();
    }, () => {
      artProblem('tile', type.name, texturePath(type), "couldn't load, so it's its colour"); // utils.js
      done();
    });
  })]);
}

// the variants' and frames' pictures (a normal tile's), from TILE_PICTURES. they're empty lists until
// they load, and one that changed again in the meantime (the tile editor's live preview) is left alone
function useExtraPictures(type) {
  const loads = [['variantImgs', 'variants'], ['frameImgs', 'frames']].map(([key, setting]) => {
    type[key] = [];
    const files = type.dualGrid ? null : type[setting];
    if (!files?.length) return null;
    const wanted = JSON.stringify(files);
    return Promise.all(files.map((file) => tilePicture(file, type.name))).then((imgs) => {
      if (JSON.stringify(type[setting]) === wanted && !type.dualGrid) type[key] = imgs.filter(Boolean);
    });
  });
  type.cliffImg = null;
  const sheet = type.cliff && type.cliffSheet;
  if (sheet) {
    loads.push(tilePicture(sheet, type.name).then((img) => {
      if (type.cliff && type.cliffSheet === sheet) type.cliffImg = img;
    }));
  }
  type.pitImg = null;
  const { pit } = type;
  if (pit) {
    loads.push(tilePicture(pit, type.name).then((img) => {
      if (type.pit === pit) type.pitImg = img;
    }));
  }
  return Promise.all(loads);
}

// its field (cutField() in dualgrid.js), from FIELDS, so it's only loaded once. null until it's in
function useField(type) {
  type.fieldArt = null;
  const file = type.dualGrid ? type.field : null;
  if (!file) return null;
  const path = DUAL_TILESET_FOLDER + file;
  const problem = (words) => artProblem('tile', type.name, path, `${words}, so it's just its tileset`); // utils.js
  FIELDS[file] ??= new Promise((done) => {
    loadPicture(path, (img) => {
      const art = cutField(img);
      if (!art) problem(`is ${img.width} × ${img.height} px, it has to be 2 or more squares going down`);
      done(art);
    }, () => {
      problem("couldn't load");
      done(null);
    });
  });
  return FIELDS[file].then((art) => {
    if (type.dualGrid && type.field === file) type.fieldArt = art;
  });
}

// fields by file name, each a promise of its cutField()
const FIELDS = {};

// variant and frame pictures by file name, each a promise of its p5 image (null if it didn't load), so
// a picture is only loaded once. the tile editor puts pictures you choose in here too
const TILE_PICTURES = {};

function tilePicture(file, tileName) {
  TILE_PICTURES[file] ??= new Promise((done) => {
    loadPicture(TILE_IMAGE_FOLDER + file, done, () => {
      artProblem('tile', tileName, TILE_IMAGE_FOLDER + file, "couldn't load, so that picture's left out"); // utils.js
      done(null);
    });
  });
  return TILE_PICTURES[file];
}

// the picture a normal tile with a texture shows at col, row: with frames, the one they're up to (every
// tile of the kind together), with variants, one picked by where it is (so it doesn't change), and
// otherwise its texture. tilemap.js draws with it
function tileImageAt(type, col, row) {
  if (type.frameImgs.length > 0) {
    const pictures = [type.img, ...type.frameImgs];
    return pictures[Math.floor(millis() / 1000 / Math.max(0.02, type.frameTime)) % pictures.length];
  }
  if (type.variantImgs.length > 0) {
    const pictures = [type.img, ...type.variantImgs];
    return pictures[tileHash(col, row) % pictures.length];
  }
  return type.img;
}

// a number that looks random but is always the same for the same col, row, so neighbours don't match
function tileHash(col, row) {
  let h = Math.imul(col, 374761393) + Math.imul(row, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// the tile a map's name for one means: itself if there's a tile called that, otherwise the tile that
// used to be called it (oldNames), otherwise the name as it is (so it shows as unknown)
function resolveTileName(name) {
  if (name === null || name === undefined || TILE_TYPES[name]) return name;
  return Object.values(TILE_TYPES).find((type) => type.oldNames?.includes(name))?.name ?? name;
}

function texturePath(type) {
  return (type.dualGrid ? DUAL_TILESET_FOLDER : TILE_IMAGE_FOLDER) + type.texture;
}

// draw the tile with this p5 image from now on, or with its colour if it's null. a dual grid tileset
// that isn't 4 x 4 pieces also falls back to the colour
function useTexture(type, img) {
  type.textureImg = img;
  type.img = img && !type.dualGrid ? img : null;
  type.dualTiles = img && type.dualGrid ? cutDualTileset(img, type.texture) : null;
  MapColours.dressTile(type);
}

// ---------- the tile files ----------

// every tile loads once at the start, before the maps (mapfile.js), because those check their tiles exist
// (datafiles.js). its pictures wait till you go somewhere it's used (Regions in falling.js)
DataFiles.register('tile', {
  define: (name, entry) => {
    // only keys from TILE_DEFAULTS, so a typo can't add junk
    const settings = {};
    for (const key of Object.keys(TILE_DEFAULTS)) {
      if (key in entry) settings[key] = entry[key];
    }
    // a word where a number should be keeps the default (utils.js), or whoever walks on it goes NaN
    defineTile(withDefaults(TILE_DEFAULTS, 'tile', name, settings));
  },
  // the blank stand-in map (maps.js) still needs a floor
  loaded: () => {
    if (Object.keys(TILE_TYPES).length === 0) setTile({ name: 'blank', colour: '#ffffff' });
  },
  names: () => Object.values(TILE_TYPES).sort((a, b) => a.layer - b.layer).map((type) => type.name),
  toData: (name) => typeToData(TILE_TYPES[name], TILE_DEFAULTS), // utils.js
});
