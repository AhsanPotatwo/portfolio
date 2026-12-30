// the object catalogue: things that sit on top of tiles (furniture, chests, barrels, decorations). each
// kind is a file in assets/squimble-quest/objects/, like objects/table.json, listed in
// objects/index.json (datafiles.js). the other catalogues (enemies.js, npcs.js, items.js, tiles.js...)
// work the same way. unlike tiles, a map keeps objects in a list, so a few can share a spot (a
// table on a rug) and one can cover several tiles. on a map each one is { type, col, row } (its top
// left tile), and they're drawn in the order they were placed, after the tiles but before the player,
// unless they're standing (below), when they're sorted in with the characters.
//
// ============================== how to make an object ==============================
//
// make a file named after it in objects/, with only the settings that are different from
// OBJECT_DEFAULTS, and add its name to objects/index.json. objects/table.json is:
//   { "width": 2, "height": 1, "colour": "#8a5a33", "solid": true }
//
//   width, height   how many tiles it covers
//   colour          the placeholder colour when there's no image
//   image           its picture (art.js), like "assets/squimble-quest/objects/table.png", or a sheet of
//                   frames for one that moves (a flickering torch). drawn at its own size with its
//                   bottom middle on the middle of its bottom edge, so a tree can be taller than its
//                   tiles (TileMap.drawObject() in tilemap.js)
//   openImage       a storage object's picture while it's open, like a chest with its lid up. a sheet
//                   that doesn't loop plays once from when it opened
//   closedImage     a stall's picture while whoever keeps it is away (routines.js), the same size as its image.
//                   its lights are off then too
//   door            for a building townsfolk can go into: { "x": 0, "w": 16, "h": 32, "up": 0 }, how far its door's
//                   middle is from the middle of its base (world px), and its size and how far up off the ground it
//                   is (art px). it opens as they go in and out, and the building's windows are only lit while
//                   somebody's in and up (routines.js). null has no way in
//   front           [height, depth] of its front, art px, for how it shows in wet ground (rain.js): how far up its
//                   picture its top starts, and how many rows of it are its top seen from above, which the ground
//                   can't see. what's further up stands in the middle of it, like the plant in a pot. null is flat
//   raised          a floor that's up off the ground (a stage), for wet ground: { "height": 14, "matte": [80, 46, 57, 23] }.
//                   its picture's last height rows are its front. matte is an oval on it that nothing shows in (a
//                   rug): x, how far up, and half its width and height. "steps": true goes up to one. art px
//   dry             true for a carpet or a mat: it covers its tiles, so wet ground under it mirrors nothing (rain.js)
//   wetImage        how it shows in wet ground, already upside down (rain.js), its top left in line with its picture's.
//                   for things whose picture's mostly their top, like a pool or a car. null turns its picture over
//   wetGlow         how strongly its glowing picture shows in wet ground, 1 is as strong as neon. thin lamps that are
//                   really much brighter than their paint, like a car's, want more
//   standing        true for things that stand up off the floor (trees, wardrobes, lamp posts), so
//                   characters behind them are hidden by them and ones in front aren't, sorted by its
//                   bottom edge. false lies on the floor under everyone (rugs, puddles, the
//                   placeholder boxes). a standing object's particles sort by where they are too
//   floats          for something on the water (a boat): the lowest px in each column of its picture is where it
//                   meets the water, so it's mirrored from there (surface.js)
//   folder          the folder it's in on the editor's Objects tab, like "Market/Stalls" for Stalls inside Market
//                   (editor.js), or null for Unsorted
//   turns           its picture is a sheet of it turned round, frame 0 pointing right then clockwise
//                   (90° down the screen, like a light's Points), with "fps": 0 so it doesn't play.
//                   it shows the frame pointing where its first light points: the way it's set, or
//                   after you if it follows, or round if it spins. its light spots' x and y are where
//                   they are when it points right, and turn with it, so the light stays on its lens.
//                   follow-spot-stand is one, and right clicking one on the map sets which way it rests
//   tree            its picture is blown about by the same gusts that cross the grass (Plants.swayed() in plants.js),
//                   opens up round you while you're behind it, and shakes when it's hit or bumped into
//                   (Plants.shake()). leave about 9 px to spare at its sides to lean into, and "fps": 0. a sheet
//                   can have a few different trees in it, and each on the map is one of them, picked by where it
//                   is. one of exactly 7 is a sheet of leans instead (bunting): the second frame is still
//                   air, the first swinging back and the rest further and further over
//   crown           how wide and how deep front to back a tree's leaves are, art px [width, depth], or null.
//                   it's shady under it (groundshade.js)
//   shadowImage     what a standing thing's shadow is made from if its picture won't do (a tree, or anything with legs,
//                   wheels or an awning), or null: a sheet of it cut across every shadowEvery art px up (6 if not
//                   said), from the ground, each seen from straight above, any colour where it's
//                   solid. the middle of a frame is the middle of its trunk, 8 px behind its front line. if its
//                   image is a few different ones, a row for each. one with a closedImage has a second row, shut
//   shadeImage      the shade inside its picture, for something big with parts that stand out and holes in it (a block of
//                   flats), so its balconies' shadows turn with the sun and follow a torch instead of being painted on.
//                   a sheet of SHADE_FROM.length frames (lightthings.js) the size of its image, one for light from each
//                   way: black, as solid as that light is lost there. null is lit flat
//   roofImage       what stands on its roofs (vents, tanks, aerials), so the sun throws their shadows across those the way
//                   it does everything else's across the ground (roofShade(), lightthings.js), or null. a sheet as wide
//                   as its image a frame: first the floor of its roofs, the only place they fall, then what's up there
//                   cut across every ROOF_EVERY art px up. its foot is roofUp art px above its image's. one with roofs at
//                   different heights has 4 directions, a row for each of them (a "scale" of 4 is half as fine, and
//                   counts everything in its own px)
//   groundImage     a picture flat on the ground round its foot, under everything (what's fallen off a tree), or
//                   null. it can be a sheet of different ones, like a tree's
//   solid           blocks the player
//   hitbox          for a solid post (lamp posts, traffic lights): [width, depth] px of the box feet
//                   stop at, across the middle of its base at the front, so you brush past instead of
//                   bumping its whole tile. null blocks all its tiles. paths still go round it. wider than its
//                   tiles for something big and round (a fountain), so nobody beside it overlaps its rim
//   posts           more boxes like it, for something whose foot isn't square (a building leaning out of the sand):
//                   [[x, y, width, depth], ...] px, x across from the middle of its base, y back from its front edge
//   buried          it goes down into the ground (a wreck in the sand), so there's no line of shade where they meet
//                   (groundshade.js)
//   overhead        for a standing thing that's up over everyone's heads or hangs from the ceiling (a chandelier, the
//                   side of a bridge you skate past): it's drawn over them wherever they stand
//   shootOver       for a low solid thing (a campfire): arrows and shots fly over it (and through its fire)
//                   rather than stopping at it
//   damagePerStep   hurts whoever steps onto a tile it's on, whatever the tile is (spikes), added to the tile's own.
//                   enemies plan round it like any tile that hurts (TileMap.footing()), and the editor paints it
//                   with the brush like a plant
//   fuel            seconds of fuel for something dry that lies flat or grows (wheat, a rug): fire catches the
//                   tiles it's on and creeps across them, whatever the ground is (TileMap.fuelAt()), like a
//                   flammable tile's. 0 doesn't burn. a standing thing's picture wouldn't change
//   variants        its picture is a sheet of different ones, with "fps": 0 so it doesn't play. each on the map
//                   shows one, picked by where it is, so a patch of them doesn't look stamped
//   stopsCars       a traffic light: [first, last], the frames of its picture (counting from 1) when
//                   cars stop for it, or null for never. a car stops before the crossing tile just
//                   past it (SoundBlocks.drive() in soundblocks.js). traffic-light is [6, 12]
//   particles      the particle effects it keeps making, like a campfire's
//                   ["campfire-flames", "campfire-smoke"] (particles/), or null for none. they come
//                   from the middle of the tiles it covers (ParticleEmitters in particles.js)
//   particleRate    how often compared to each effect's own rate (its Keep going tab), 2 is twice
//   particleX, particleY  px to move where they come from, like -20 for the top of a chimney
//   fire            the fire it burns (a particle effect with the fire shape, fire.js), like
//                   "campfire-fire", or null for none. it burns
//                   from the middle of its base, moved fireX, fireY px (fireY -20 is up)
//   storage         makes it something you keep items in (a chest, barrel, wardrobe), or null if it
//                   isn't. it's its own settings, only the ones that differ from STORAGE_DEFAULTS, like
//                   objects/chest.json's { "label": "Chest", "slots": 27, "columns": 9 }. E opens it beside your
//                   inventory (StorageObjects in inventory.js)
//   resets          E at it puts every enemy back to its start and you back to full health, and you come back
//                   here if you die (restartFights() in sketch.js), like the training deck's consoles
//   plant           makes it something that grows (grass, flowers, a shrub): drawn from springy stems
//                   that people walk through, instead of a picture. its own settings, only the ones that
//                   differ from PLANT_DEFAULTS in plants.js, like objects/tall-grass.json, or null. the
//                   editor paints them with the brush like tiles
//   visit           places by it where townsfolk stop and do something (townsfolk.js), or null. each is [x, y, faces, does]:
//                   px from the middle of its bottom edge to their feet, the way they face there ("up", "down", "left",
//                   "right") and a FOLK_DOINGS name, like [0, 20, "up", "browse"] in front of a stall. "vend" is where
//                   whoever keeps it stands and nobody else goes. a fifth is how high what they sit on is, art px
//   climb           bits of a solid one the townsfolk can walk about on, like a stage and its steps, or null. each is
//                   [col, row, cols, rows] in tiles from its top left
//   sells           what they might carry off from it (a FOLK_TOOLS name), or null
//   lamp            true for one a lamplighter lights: on a map where somebody goes round the lamps in their day
//                   (routines.js) it's dark till they've been. on any other it goes by its light, as ever
//   pads            lily pads that float and get pushed about (lilypads.js), a list like
//                   [{ "x": 0, "y": -8, "r": 7, "turn": 90, "flower": true }], or null. "kind" makes one petals, a
//                   lotus or a lit lamp instead (PADS.kinds). its image is only for the editor then
//   outlook         a window on space: its glowImage's glass has the planet, sun and stars painted on it
//                   (spacewindow.js)
//   glowNight       its glowImage comes on at dusk and goes off at dawn, for one with no light of its own to go by (a
//                   strip of light along a railing). false and it's always on
//   ringImage       a strip of words that goes round and round it, in light, over its glowImage (wordring.js), or null.
//                   ringUp is how many px over its foot the ring's middle is
//
// the editor's Objects tab picks it up by itself. its New, Edit and right click open the object box
// (ObjectEditor in objecteditor.js), which makes and changes them, pictures and lights too, and its Export
// downloads their files.
//
// ====================================================================================

const OBJECT_DEFAULTS = {
  folder: null,
  width: 1,
  height: 1,
  // pink so a missing colour is obvious
  colour: '#ff00ff',
  image: null,
  openImage: null,
  closedImage: null,
  wetImage: null,
  wetGlow: 1,
  front: null,
  raised: null,
  dry: false,
  door: null,
  standing: false,
  floats: false,
  turns: false,
  tree: false,
  crown: null,
  groundImage: null,
  shadowImage: null,
  shadeImage: null,
  roofImage: null,
  roofUp: 0,
  shadowEvery: 6,
  solid: false,
  hitbox: null,
  posts: null,
  buried: false,
  damagePerStep: 0,
  fuel: 0,
  variants: false,
  stopsCars: null,
  particles: null,
  particleRate: 1,
  particleX: 0,
  particleY: 0,
  fire: null,
  overhead: false,
  shootOver: false,
  fireX: 0,
  fireY: 0,
  storage: null,
  resets: false,
  plant: null,
  pads: null,
  outlook: false,
  ringImage: null,
  ringUp: 100,
  visit: null,
  climb: null,
  sells: null,
  lamp: false,
  // light and shadow (lightshadows.js explains them): the light it gives off, its shadow ("sprite",
  // "box", a list of boxes or "none"; null is sprite for standing ones), how tall it is for a box
  // shadow, and a picture of just its parts that glow in the dark, matching image
  light: null,
  shadow: null,
  shadowHeight: null,
  // how deep its base is, px: the bottom px of its picture that are its base seen from above (a
  // boulder's top), for its shadow (shadowDepth in lightshadows.js). 0 for flat upright things
  shadowDepth: 0,
  // is that base round, not a box: with a flat top (round, a barrel), or narrowing as it goes up (peak, a
  // rock)? not for things wider than their base, or with posts at their edges
  round: false,
  peak: false,
  // how far a box's front rises to a point in its middle above shadowHeight, px: a gable end facing
  // us, so the roof either side of it is lit as roof (gable in lightshadows.js). 0 for a flat top
  gable: 0,
  // a tall thing with lamps low down on it (a windmill): [from, to], how far up it, px, the light at its
  // foot starts fading and is all gone, leaving the sky's. null is lit the same all the way up
  lightFade: null,
  // which columns of its picture stand on the ground, art px: [[from, to], ...]. null works it out (touching() in
  // groundshade.js), which is only wrong for a few things standing apart in one picture (a pair of churns)
  feet: null,
  // paving let into the ground, that rain lies on like the tiles under it (rain.js)
  puddles: false,
  glowImage: null,
  glowNight: false,
};

// what an object's storage setting starts from. a new thing every storage object can have (only
// taking some categories of item, a lock) gets its normal value here, and gets used in
// StorageObjects or Inventory (inventory.js)
const STORAGE_DEFAULTS = {
  // the name along the top of its box
  label: 'Storage',
  slots: 10,
  // slots in each row of its box. its box goes above yours on the inventory screen, so 3 rows fit
  // (more slots want more columns, up to about 18)
  columns: 5,
};

// filled in from the object files (bottom of this file)
const OBJECT_TYPES = {};

// does the editor paint this object kind like a tile, with the brush, Rectangle and Fill? things that cover ground do
function paintsLikeTile(type) {
  return Boolean(type?.plant || type?.damagePerStep);
}

// defineType() is in utils.js
function defineObject(name, settings) {
  defineType(OBJECT_TYPES, OBJECT_DEFAULTS, 'object', name, settings);
  const type = OBJECT_TYPES[name];
  if (type.storage) type.storage = withDefaults(STORAGE_DEFAULTS, 'storage', name, type.storage);
  if (type.plant) {
    type.plant = withDefaults(PLANT_DEFAULTS, 'plant', name, type.plant); // plants.js
    // it goes back into its file without its name
    delete type.plant.name;
  }
}

// an object kind as its file: only what's different from the defaults, in its plant settings too
function objectToData(type) {
  const data = typeToData(type, OBJECT_DEFAULTS); // utils.js
  // by what's in them, since the object box copies its lists
  if (data.plant) data.plant = Object.fromEntries(Object.entries(data.plant).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(PLANT_DEFAULTS[key]))); // plants.js
  return data;
}

// ---------- the object files ----------

// every kind of object loads once at the start, before the maps (datafiles.js)
DataFiles.register('object', {
  define: defineObject,
  // colours (utils.js). their pictures wait till you go somewhere they are (Regions in falling.js)
  loaded: () => prepareArt(OBJECT_TYPES, 'object', false),
  // for the editor's object box (ObjectEditor in objecteditor.js) to export them. lights on their own
  // (light-<name>) aren't files
  names: () => Object.keys(OBJECT_TYPES).filter((name) => !OBJECT_TYPES[name].lightMarker),
  toData: (name) => objectToData(OBJECT_TYPES[name]),
});
