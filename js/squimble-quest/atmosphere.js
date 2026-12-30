// looks (called atmospheres in the code and files): how a place looks and feels, on top of how it's
// built. its light (the Glow everything gets, shadows, light bouncing about and darker corners, how
// much sky gets down to the ground; lighting.js does the lighting), what's in its air (dust, drips,
// bubbles, embers floating all over the screen), a sound looping in the background, fog drifting
// over it, a second sheet over that (light rippling underwater, cloud shadows, stars), a colour wash
// over everything, colour drained out, flickering, and dark (or bright) edges. and an area's whole
// identity: the few colours its ground, buildings, plants and water are drawn in (Colours,
// mapcolours.js), and what its mornings, sunsets and nights look like (Sky colours, LIGHT_SKIES in
// lightkinds.js).
//
// a map doesn't usually pick one itself: its world (worlds.js) has a look for its maps outside, one
// for inside and one for underground, and a map gets the one for where it is (lookNameOf()). so every
// house in a world looks alike and changing the world's inside look changes all of them. a map can
// have a look of its own instead ("atmosphere" in its file), like the playhouse. the world brings the
// rest: the time of day, the sky, and its weather (rain and snow, lightning), which falls outside, is
// muffled inside and doesn't reach underground (PLACES). lookOf() puts the two together for a map.
//
// the files in atmospheres/ are looks of every kind for worlds to start from (WORLD_KINDS in
// worlds.js): outside (meadow, forest, desert, snowfield, swamp, volcano, inferno, underwater,
// neon-night, haunted, space, alien, dreamy, wasteland), inside (cottage, cozy-lodge, haunted-castle,
// temple, forge, space-station, playhouse), underground (cave, dark-cave, sewer, dungeon, crypt,
// lava-cave, ice-cave, grotto), and for areas (graveyard, lava-heat, hot-spring). any look works
// anywhere.
//
// like particle effects, every look is plain settings (one per ATMOSPHERE_SETTINGS line, which is
// also its row in the editor), kept by name in ATMOSPHERES, from a file each in
// assets/squimble-quest/atmospheres/ (datafiles.js). the map editor's Map > Atmosphere… opens
// AtmosphereEditor (bottom of this file), the one box for a map's world, place and look.
//
// a map can also have areas: a box or oval of tiles with a look of its own on top of the map's (a
// foggy graveyard, heat over lava, steam off a hot spring). see "areas" further down.
//
// it's only for show and never changes the game, so in multiplayer it'd run on each computer like
// sound and particles. it's built to cost about the same on any screen:
//   - fog and the overlay are a small picture of noise (ATMOSPHERE_TEXTURE px square, made once per
//     look and kept), tiled a few times over a small canvas (the screen divided by Pixel size), then
//     stretched over the screen once. so a 4K screen costs the same as a laptop's, and a bigger Pixel
//     size is quicker still (and more pixel art)
//   - the tint, drained colour, edges and flashes are one fill each over the screen, and anything at 0
//     isn't drawn at all, so a plain look costs nothing
//   - the air and weather go through ParticleEmitters (particles.js), so they share their limit and
//     get turned down with everything else when there'd be too many
//
// where it hooks into the rest of the game:
//   sketch.js     Atmosphere.update() every frame (looping sounds, lightning, how far into each area
//                 you are), and Atmosphere.draw() after the things on the map, before damage numbers
//                 and the editor's cursor
//   particles.js  ParticleEmitters.update() makes the air and weather, the map's and each area's
//   mist.js       low mist, which lies in among the things on the map instead of over the screen
//   lighting.js   Lighting.settings() lights the map with lookOf()
//   tilemap.js, mapfile.js   map.atmosphere, map.place and map.areas, saved as "atmosphere",
//                 "place" and "areas"
//   editormenu.js Map > Atmosphere, Time of day (the same box on its Time tab) and New world
//   editor.js     New map's World and Is, the Triggers tab's area (dragged out on the map,
//                 AtmosphereAreas), right clicking inside an area, and drawing their outlines
//   debug.js      untick Atmosphere in the dev menu (H) to see the map plainly while editing
//
// ideas for later:
//   - wobble (underwater, heat haze) moves pixels around, which needs a WebGL pass over the world
//   - areas that move (a storm cloud drifting over), or shapes you paint tile by tile
//   - weather that comes and goes (a storm rolling in) rather than always the same

// the noise picture fog and the overlay tile, in px square. bigger is more detail and longer to make
const ATMOSPHERE_TEXTURE = 128;

// the patterns a sheet can have: their words in the editor, and the noise they're made from, 0 to 1
// at x, y (0 to 1 across the picture). they all join up at the edges so the picture tiles. whatever
// the numbers come out as, they're spread evenly from 0 to 1 afterwards (atmosphereField()), so
// Cover is how much of the screen is covered for every pattern
const ATMOSPHERE_PATTERNS = {
  clouds: { say: 'soft clouds', value: (x, y) => atmosphereFbm(x, y, 4, 4, 5, 1) },
  wisps: { say: 'long wisps', value: (x, y) => atmosphereFbm(x, y, 2, 8, 4, 2) },
  patches: { say: 'big patches', value: (x, y) => atmosphereFbm(x, y, 2, 2, 3, 3) },
  // the edges of bubbly cells, bent a little by clouds, like light through waves on a sea floor
  ripples: {
    say: 'ripples of light',
    value: (x, y) => -atmosphereCells(x + 0.04 * atmosphereFbm(x, y, 4, 4, 2, 4), y + 0.04 * atmosphereFbm(x, y, 4, 4, 2, 5), 6, 6),
  },
  // long and thin across the screen, for heat shimmer and blowing sand
  streaks: { say: 'streaks', value: (x, y) => atmosphereFbm(x, y, 1, 32, 2, 7) },
  // single pixels, for stars and dust. Cover is how many
  specks: { say: 'specks', value: (x, y) => atmosphereHash(Math.floor(x * ATMOSPHERE_TEXTURE), Math.floor(y * ATMOSPHERE_TEXTURE), 8) },
};

// how a sheet goes onto the map: its words in the editor, and the canvas blend
const ATMOSPHERE_BLENDS = {
  cover: { say: 'covers it (fog)', op: 'source-over' },
  glow: { say: 'lights it up (glow)', op: 'lighter' },
  shade: { say: 'shades it (shadow)', op: 'multiply' },
};

// how the tint goes over everything: the canvas blend, and its words in the editor
const ATMOSPHERE_TINTS = {
  multiply: 'shades (multiply)',
  'soft-light': 'soft light',
  overlay: 'punchier (overlay)',
  screen: 'brightens (screen)',
  color: 'recolours',
  'source-over': 'paints over',
};

const ATMOSPHERE_FLASH = {
  // how much of a flash fades a second (a flash starts at 1, or less the further off it is)
  fade: 2.5,
  // how bright a flash is at most, 0 to 1
  bright: 0.7,
  // the furthest strike (Sound after's seconds away) as a part of the nearest's brightness and
  // loudness, and how fast its sound plays (lower is deeper, a rumble rather than a crack)
  far: { bright: 0.35, volume: 0.4, rate: 0.75 },
};

// the two sheets' settings, which are the same apart from their normal values. sheet is 'fog' or
// 'overlay', which starts each key (fogColour, overlaySpeed...), and label is its tab. the rest only
// show once it's on (Amount over 0)
function atmosphereSheetSettings(sheet, label, normal, tip) {
  const tab = label;
  const on = (a) => a[`${sheet}Amount`] > 0;
  const shape = { tab, when: on, section: 'Shape', more: true };
  const moves = { tab, when: on, section: 'How it moves', more: true };
  return [
    { tab, key: `${sheet}Amount`, label, normal: 0, min: 0, max: 100, unit: '%', tip },
    { tab, when: on, key: `${sheet}Colour`, label: 'Colour', normal: normal.colour, colour: true, tip: 'The colour of it' },
    { tab, when: on, key: `${sheet}Pattern`, label: 'Pattern', normal: normal.pattern, options: ATMOSPHERE_PATTERNS, tip: 'Ripples suit light underwater, specks suit stars and dust, big patches suit cloud shadows' },
    { tab, when: on, key: `${sheet}Cover`, label: 'Cover', normal: normal.cover, min: 0, max: 100, unit: '%', tip: 'How much of the screen it covers. Thicker fog, or more stars' },
    { ...shape, key: `${sheet}Size`, label: 'Size', normal: normal.size, min: 16, max: 2048, curve: 'log', unit: 'px', tip: 'How big the pattern is on the map before it repeats' },
    { ...shape, key: `${sheet}Softness`, label: 'Softness', normal: normal.softness, min: 0, max: 100, unit: '%', tip: 'How soft its edges are. 0 is hard edged' },
    { ...shape, key: `${sheet}Blend`, label: 'Blend', normal: normal.blend, options: ATMOSPHERE_BLENDS, tip: 'Covers is fog. Glow adds light (ripples, nebulas). Shade darkens, for cloud shadows' },
    { ...moves, key: `${sheet}Speed`, label: 'Speed', normal: normal.speed, min: 0, max: 400, curve: 'square', unit: 'px/s', tip: 'How fast it drifts across the map' },
    { ...moves, key: `${sheet}Direction`, label: 'Direction', normal: normal.direction, min: 0, max: 355, step: 5, unit: '°', tip: 'Which way it drifts. 0 is right, 90 down, 180 left, 270 up' },
    { ...moves, key: `${sheet}Layers`, label: 'Layers', normal: normal.layers, min: 1, max: 3, tip: 'Copies of it on top of each other, each smaller and nearer, which gives it depth. 1 is quickest' },
    { ...moves, key: `${sheet}Churn`, label: 'Churn', normal: normal.churn, min: 0, max: 100, unit: '%', tip: 'How differently the layers move, so it swirls into itself instead of sliding' },
    { ...moves, key: `${sheet}Parallax`, label: 'Parallax', normal: 100, min: 0, max: 200, step: 5, unit: '%', tip: 'How much it moves with the map. 100 sits on the ground, 0 stays on the screen, over 100 is nearer than the ground' },
    { ...moves, key: `${sheet}Breathe`, label: 'Breathe', normal: normal.breathe, min: 0, max: 100, unit: '%', tip: 'Slowly thickens and thins, each layer at its own time' },
  ];
}

// every setting a look has, which is also its row in the editor, like PARTICLE_SETTINGS
// (particles.js, whose comment explains the parts). options: { value: say or { say } } is a picker of
// a fixed list, and particles: true picks any number of particle effects. percentages are stored as
// 0 to 100, as the slider shows them. a new setting is a line here and whatever it does in
// drawAtmosphere(), Atmosphere or Lighting. the box starts simple and grows as you turn things on:
//   tab      which tab it's on (ATMOSPHERE_TABS has their order)
//   section  the heading it goes under, with the lines next to it that have the same one
//   more     its section is finer settings, shut until clicked open (one at a time on a tab)
//   when     optional (settings, { place }) => whether it's worth showing yet, like the fog's colour
//            once there's some fog, or the sky only for a map outside
const ATMOSPHERE_SETTINGS = [
  // light and shadow (lighting.js). the time of day and the sky's colours are the world's
  { tab: 'Light', when: (a, { place }) => place === 'outside', key: 'lightSun', label: 'Sky', normal: 100, min: 0, max: 100, unit: '%', tip: 'How much of the sun, moon and sky get down to the ground, like under trees. Inside and underground none does, only through windows' },
  { tab: 'Light', when: (a, { place }) => place === 'outside', key: 'lightSky', label: 'Sky colours', normal: '', choices: () => Object.keys(LIGHT_SKIES), say: (name) => LIGHT_SKIES[name]?.say ?? `${name} (missing)`, tip: 'What colours the light goes through in a day: the morning, sunset and night (LIGHT_SKIES in lightkinds.js)' },
  { tab: 'Light', key: 'lightAmbient', label: 'Glow', normal: '#000000', colour: true, tip: "Light everywhere on top of the sky: a room's dim light, a cave's glow, a city's orange night. Black is none, so only lamps light it" },
  { tab: 'Light', key: 'lightShadows', label: 'Shadows', normal: 80, min: 0, max: 100, unit: '%', tip: 'How much light shadows block. 0 turns them off' },
  { tab: 'Light', section: 'Bounce and corners', more: true, key: 'lightBounce', label: 'Bounce', normal: 0, min: 0, max: 100, unit: '%', tip: 'Light bouncing back off whatever it lights, in its colour, so a sunny patch of floor brightens the room round it and a lit red rug glows red. Rooms want some, outside barely needs it' },
  { tab: 'Light', section: 'Bounce and corners', more: true, key: 'lightBounceReach', label: 'Bounce reach', normal: 64, min: 8, max: 240, step: 4, unit: 'px', tip: 'How far bounced light spreads' },
  { tab: 'Light', section: 'Bounce and corners', more: true, key: 'lightCorners', label: 'Corners', normal: 0, min: 0, max: 100, unit: '%', tip: 'How much darker corners, the foot of walls and round furniture are, since less of the sky and bounced light gets in there. Lamps still light them' },
  { tab: 'Light', section: 'Bounce and corners', more: true, key: 'lightCornerReach', label: 'Corner reach', normal: 20, min: 4, max: 96, step: 2, unit: 'px', tip: 'How far out from walls and things the darker corners reach' },
  { tab: 'Light', section: 'Looks', more: true, key: 'lightPixel', label: 'Light pixel', normal: 2, options: { 1: { say: '1 px' }, 2: { say: '2 px, the 16 px art' }, 4: { say: '4 px' } }, tip: 'How big a pixel of light is. Match it to the art so light edges land on its pixels' },
  { tab: 'Light', section: 'Looks', more: true, key: 'lightGlow', label: 'Halos', normal: 100, min: 0, max: 200, step: 5, unit: '%', tip: 'The glow round lights and glowing paint like neon. 0 turns it off' },
  { tab: 'Light', section: 'Looks', more: true, key: 'lightRim', label: 'Edge light', normal: 100, min: 0, max: 200, step: 5, unit: '%', tip: 'A bright edge on characters lit from behind or the side' },

  // what's in the air of the place itself, inside or out. rain and snow are the world's weather
  { tab: 'Air', key: 'particles', label: 'In the air', normal: null, particles: true, tip: 'Particle effects floating about all over the screen: dust, drips, bubbles, embers, fireflies. Rain and snow are the world\'s Weather' },
  { tab: 'Air', when: (a) => a.particles?.length > 0, key: 'particleAmount', label: 'Amount', normal: 100, min: 0, max: 500, step: 5, unit: '%', tip: "At 100 it's as if every tile on screen made them at their Keep going rate" },
  { tab: 'Air', section: 'Sound', key: 'music', label: 'Music', normal: '', choices: () => ['', ...Object.keys(SONGS)], say: (name) => (name ? SONGS[name]?.label || name : 'none'), tip: 'A song that plays over the whole map and loops (music/). An area can\'t have its own. Silent in the editor' },
  { tab: 'Air', section: 'Sound', when: (a) => a.music, key: 'musicNight', label: 'Night music', normal: '', choices: () => ['', ...Object.keys(SONGS)], say: (name) => (name ? SONGS[name]?.label || name : 'the same'), tip: 'The song it changes to when it gets dark, until dawn' },
  { tab: 'Air', section: 'Sound', key: 'sound', label: 'Sound', normal: '', choices: atmosphereSoundChoices, say: sayAtmosphereSound, tip: 'A sound that loops all over the map: a hum, wind, a fire crackling, dripping. Silent in the editor' },
  { tab: 'Air', section: 'Sound', when: (a) => a.sound, key: 'soundVolume', label: 'Volume', normal: 60, min: 0, max: 100, unit: '%', tip: 'How loud the looping sound is' },
  // two more loops on top, for a place whose sound is layers: an engine, a pad and far off beeps, each
  // its own length so they line up differently every time round
  { tab: 'Air', section: 'Sound', when: (a) => a.sound, key: 'sound2', label: 'Second sound', normal: '', choices: atmosphereSoundChoices, say: sayAtmosphereSound, tip: 'Another loop on top of the first. Loops of different lengths drift against each other, so it never sounds like the same bit over and over' },
  { tab: 'Air', section: 'Sound', when: (a) => a.sound2, key: 'sound2Volume', label: 'Volume', normal: 60, min: 0, max: 100, unit: '%', tip: 'How loud the second sound is' },
  { tab: 'Air', section: 'Sound', when: (a) => a.sound2, key: 'sound3', label: 'Third sound', normal: '', choices: atmosphereSoundChoices, say: sayAtmosphereSound, tip: 'A third loop on top' },
  { tab: 'Air', section: 'Sound', when: (a) => a.sound3, key: 'sound3Volume', label: 'Volume', normal: 60, min: 0, max: 100, unit: '%', tip: 'How loud the third sound is' },

  { tab: 'Air', key: 'lookUp', label: 'Look up', normal: 0, min: 0, max: 200, step: 5, unit: 'px', tip: 'How far up the view sits, for a place with something tall to look up at. In an area it eases in over the soft edge' },
  { tab: 'Air', key: 'gaze', label: 'Gaze up', normal: 0, min: 0, max: 1200, step: 20, unit: 'px', tip: 'How much further up the view climbs once you have stood still a moment, for something too tall to see all of. It comes back down as soon as you move' },

  ...atmosphereSheetSettings('fog', 'Fog', { colour: '#dfe6ee', pattern: 'clouds', blend: 'cover', size: 320, cover: 50, softness: 60, speed: 10, direction: 0, layers: 2, churn: 40, breathe: 30 }, 'Fog drifting over the map. 0 is none'),
  { tab: 'Fog', section: 'Low mist', key: 'mistAmount', label: 'Low mist', normal: 0, min: 0, max: 100, unit: '%', tip: 'Mist lying on the ground in banks. Things stand up out of it, lamps light it and walking parts it. 0 is none' },
  { tab: 'Fog', section: 'Low mist', when: (a) => a.mistAmount > 0, key: 'mistColour', label: 'Colour', normal: '#dfe6ee', colour: true, tip: 'The colour of it by day' },
  { tab: 'Fog', section: 'Low mist', when: (a) => a.mistAmount > 0, key: 'mistCover', label: 'Cover', normal: 60, min: 0, max: 100, unit: '%', tip: 'How much of the ground it covers' },
  { tab: 'Fog', section: 'Low mist', when: (a) => a.mistAmount > 0, key: 'mistHeight', label: 'Height', normal: 28, min: 8, max: 80, unit: 'px', tip: 'How high its thickest parts stand. A tile is 32' },
  { tab: 'Fog', section: 'Low mist', when: (a) => a.mistAmount > 0, key: 'mistDay', label: 'By day', normal: 100, min: 0, max: 100, unit: '%', tip: 'How much of it is left once the sun is up. At 0 it burns off in the morning and comes back with the lamps' },
  { tab: 'Fog', section: 'Low mist', when: (a) => a.mistAmount > 0, key: 'mistSpeed', label: 'Speed', normal: 8, min: 0, max: 100, curve: 'square', unit: 'px/s', tip: 'How fast it drifts downwind' },
  ...atmosphereSheetSettings('overlay', 'Overlay', { colour: '#ffffff', pattern: 'ripples', blend: 'glow', size: 160, cover: 30, softness: 40, speed: 6, direction: 45, layers: 1, churn: 50, breathe: 0 }, 'A second sheet over the fog: ripples of light underwater, cloud shadows, stars. 0 is none'),

  { tab: 'Colour', key: 'colours', label: 'Colours', normal: '', choices: () => Object.keys(MAP_COLOURS), say: (name) => MAP_COLOURS[name]?.say ?? `${name} (missing)`, tip: "Pulls the colours of the ground, buildings, plants and water towards a few that go together. Characters keep theirs, so they stand out (MAP_COLOURS in mapcolours.js). An area can't have its own" },
  { tab: 'Colour', key: 'tintAmount', label: 'Tint', normal: 0, min: 0, max: 100, unit: '%', tip: 'A colour over everything: blue underwater, orange in a volcano. 0 is none' },
  { tab: 'Colour', when: atmosphereTinted, key: 'tintColour', label: 'Colour', normal: '#ffffff', colour: true, tip: 'The colour of the tint' },
  { tab: 'Colour', when: atmosphereTinted, key: 'tintMode', label: 'Mode', normal: 'multiply', options: ATMOSPHERE_TINTS, tip: 'Shades darkens towards the tint, brightens lightens, recolours keeps light and dark but swaps the colours' },
  { tab: 'Colour', when: atmosphereTinted, key: 'flicker', label: 'Flicker', normal: 0, min: 0, max: 100, unit: '%', tip: 'Makes the tint flicker stronger and weaker, like firelight' },
  { tab: 'Colour', when: (a) => atmosphereTinted(a) && a.flicker > 0, key: 'flickerSpeed', label: 'Flicker rate', normal: 2, min: 0.1, max: 20, step: 0.1, curve: 'log', unit: '/s', tip: 'How fast it flickers. Slow is a glow breathing, fast is flames' },
  { tab: 'Colour', key: 'drain', label: 'Drained', normal: 0, min: 0, max: 100, unit: '%', tip: 'Takes the colour out of everything, for wastelands and old memories' },
  { tab: 'Colour', section: 'Edges', more: true, key: 'edgeAmount', label: 'Edges', normal: 0, min: 0, max: 100, unit: '%', tip: 'Darker (or lighter) round the edges of the screen. 0 is none' },
  { tab: 'Colour', section: 'Edges', more: true, when: (a) => a.edgeAmount > 0, key: 'edgeColour', label: 'Edge colour', normal: '#000000', colour: true, tip: 'The colour round the edges. White is dreamy' },
  { tab: 'Colour', section: 'Edges', more: true, when: (a) => a.edgeAmount > 0, key: 'edgeSize', label: 'Edge size', normal: 50, min: 0, max: 100, unit: '%', tip: 'How far in from the edges it reaches' },
  { tab: 'Colour', section: 'Pixels', more: true, key: 'pixel', label: 'Pixel size', normal: 3, min: 1, max: 16, unit: 'px', tip: 'How chunky fog and the overlay are. Bigger is more pixel art, and quicker to draw on slow computers' },
  { tab: 'Colour', section: 'Pixels', more: true, key: 'smooth', label: 'Smooth', normal: true, tick: 'blend the pixels together', tip: 'Untick for hard pixel edges that match pixel art' },
  { tab: 'Colour', section: 'Pixels', more: true, key: 'bands', label: 'Bands', normal: 0, min: 0, max: 8, tip: 'Steps fog and the overlay into this many flat shades, for a cel shaded look. 0 is smooth' },
];

// the box's tabs in order: the map's, its world's (worlds.js, not for an area), then its look's
const ATMOSPHERE_TABS = ['Map', 'Area', 'Time', 'Weather', 'Light', 'Air', 'Fog', 'Overlay', 'Colour'];

function atmosphereTinted(a) {
  return a.tintAmount > 0;
}

const ATMOSPHERE_DEFAULTS = Object.fromEntries(ATMOSPHERE_SETTINGS.map(({ key, normal }) => [key, normal]));

// filled in from the atmosphere files (bottom of this file)
const ATMOSPHERES = {};

function defineAtmosphere(name, settings) {
  defineType(ATMOSPHERES, ATMOSPHERE_DEFAULTS, 'atmosphere', name, settings); // utils.js
  const atmosphere = ATMOSPHERES[name];
  // a pattern, blend or tint that isn't on its list would quietly draw wrong, so it goes back to normal
  for (const line of ATMOSPHERE_SETTINGS) {
    if (!line.options || Object.hasOwn(line.options, atmosphere[line.key])) continue;
    console.warn(`The atmosphere "${name}" has a ${line.key} "${atmosphere[line.key]}" that isn't one of ${Object.keys(line.options).join(', ')} (atmosphere.js), so it's ${line.normal}`);
    atmosphere[line.key] = line.normal;
  }
}

// the Sound and Flash sound pickers: none, then every sound in the library (sound.js)
function atmosphereSoundChoices() {
  return ['', ...Object.keys(SOUNDS)];
}

function sayAtmosphereSound(name) {
  return name || 'none';
}

// ---------- the noise pictures ----------

// a random number from 0 to 1 that's always the same for the same whole numbers a, b and seed
function atmosphereHash(a, b, seed) {
  let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// smooth noise at x, y (0 to 1 across the picture) from a grid of random numbers cols x rows, which
// wraps round so it joins up at the edges
function atmosphereNoise(x, y, cols, rows, seed) {
  const u = x * cols;
  const v = y * rows;
  const i = Math.floor(u);
  const j = Math.floor(v);
  const at = (a, b) => atmosphereHash(((a % cols) + cols) % cols, ((b % rows) + rows) % rows, seed);
  // eased between the grid's numbers, so there are no creases along the grid lines
  const fu = (u - i) * (u - i) * (3 - 2 * (u - i));
  const fv = (v - j) * (v - j) * (3 - 2 * (v - j));
  const top = at(i, j) + (at(i + 1, j) - at(i, j)) * fu;
  const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fu;
  return top + (bottom - top) * fv;
}

// noise in layers (octaves), each twice as fine and half as strong as the last, which is what makes
// it look like clouds rather than blobs. cols and rows are the coarsest layer's grid, different for
// stretched patterns
function atmosphereFbm(x, y, cols, rows, octaves, seed) {
  let sum = 0;
  let strength = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += strength * atmosphereNoise(x, y, cols << o, rows << o, seed * 16 + o);
    total += strength;
    strength /= 2;
  }
  return sum / total;
}

// how far x, y is from the edge between the two nearest of a random point in each cell of a cols x rows
// grid (Voronoi cells, also wrapping round). 0 on an edge, more inside a cell
function atmosphereCells(x, y, cols, rows) {
  const u = x * cols;
  const v = y * rows;
  const i = Math.floor(u);
  const j = Math.floor(v);
  let nearest = Infinity;
  let second = Infinity;
  for (let b = j - 1; b <= j + 1; b++) {
    for (let a = i - 1; a <= i + 1; a++) {
      const wa = ((a % cols) + cols) % cols;
      const wb = ((b % rows) + rows) % rows;
      const d = Math.hypot(a + atmosphereHash(wa, wb, 11) - u, b + atmosphereHash(wa, wb, 12) - v);
      if (d < nearest) {
        second = nearest;
        nearest = d;
      } else if (d < second) second = d;
    }
  }
  return second - nearest;
}

// each pattern's numbers for every pixel of the picture, spread evenly from 0 to 1 by putting them in
// order (so 0.7 means 70% of the picture is below it). made the first time a pattern's used, then kept
const ATMOSPHERE_FIELDS = {};

function atmosphereField(pattern) {
  if (ATMOSPHERE_FIELDS[pattern]) return ATMOSPHERE_FIELDS[pattern];
  const size = ATMOSPHERE_TEXTURE;
  const values = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) values[y * size + x] = ATMOSPHERE_PATTERNS[pattern].value(x / size, y / size);
  }
  const order = Array.from(values.keys()).sort((a, b) => values[a] - values[b]);
  const field = new Float32Array(values.length);
  order.forEach((index, rank) => { field[index] = rank / (order.length - 1); });
  return (ATMOSPHERE_FIELDS[pattern] = field);
}

// how solid a pixel of a sheet is (0 to 1) from its place in the field (0 to 1), its Cover and
// Softness (0 to 100) and the atmosphere's Bands. cover is how much of the field is solid, with
// softness fading in either side
function coverAlpha(value, cover, softness, bands) {
  const soft = 0.01 + (softness / 100) * 0.5;
  // from where it starts fading in, so 0 cover is none and 100 is all of it
  const from = (1 - cover / 100) * (1 + soft) - soft;
  const t = Math.min(1, Math.max(0, (value - from) / soft));
  const alpha = t * t * (3 - 2 * t);
  return bands > 0 ? Math.round(alpha * bands) / bands : alpha;
}

// the pictures sheets tile, in their colour, by everything that changes them. made when a look's first
// seen (dragging a slider makes a new one each step, which is quick at this size)
const AtmosphereTextures = new Map();

function atmosphereTexture(pattern, colour, cover, softness, bands) {
  const key = `${pattern} ${colour} ${cover} ${softness} ${bands}`;
  let canvas = AtmosphereTextures.get(key);
  if (canvas) return canvas;
  const size = ATMOSPHERE_TEXTURE;
  const field = atmosphereField(pattern);
  canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(size, size);
  const [r, g, b] = hexToRgb(colour); // particles.js
  for (let i = 0; i < field.length; i++) {
    pixels.data[i * 4] = r;
    pixels.data[i * 4 + 1] = g;
    pixels.data[i * 4 + 2] = b;
    pixels.data[i * 4 + 3] = Math.round(255 * coverAlpha(field[i], cover, softness, bands));
  }
  ctx.putImageData(pixels, 0, 0);
  // shortcut: keeps the last 16, plenty for a map and the editor's sliders. count by size if
  // ATMOSPHERE_TEXTURE ever gets big
  if (AtmosphereTextures.size >= 16) AtmosphereTextures.delete(AtmosphereTextures.keys().next().value);
  AtmosphereTextures.set(key, canvas);
  return canvas;
}

// small canvases the sheets get drawn on before they're stretched over the screen, by sheet and size
// (the map and the editor's preview need different sizes)
const AtmosphereBuffers = new Map();

function atmosphereBuffer(sheet, w, h) {
  const key = `${sheet} ${w} ${h}`;
  let canvas = AtmosphereBuffers.get(key);
  if (!canvas) {
    // dragging Pixel size makes a new size each step
    if (AtmosphereBuffers.size >= 8) AtmosphereBuffers.clear();
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    AtmosphereBuffers.set(key, canvas);
  }
  return canvas;
}

// the edges: a picture going from see-through in the middle to colour at the edges, stretched over
// the screen, by colour and size
const AtmosphereEdges = new Map();

function atmosphereEdgePicture(colour, size) {
  const key = `${colour} ${size}`;
  let canvas = AtmosphereEdges.get(key);
  if (canvas) return canvas;
  canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 90;
  const ctx = canvas.getContext('2d');
  // drawn in a 1 x 1 square stretched to the picture, so it's an oval that fits the screen
  ctx.scale(canvas.width, canvas.height);
  const outer = 0.75;
  const gradient = ctx.createRadialGradient(0.5, 0.5, outer * (1 - size / 100), 0.5, 0.5, outer);
  const [r, g, b] = hexToRgb(colour);
  gradient.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
  gradient.addColorStop(1, `rgb(${r}, ${g}, ${b})`);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1, 1);
  if (AtmosphereEdges.size >= 8) AtmosphereEdges.clear();
  AtmosphereEdges.set(key, canvas);
  return canvas;
}

// -1 to 1, wobbling smoothly but never quite repeating (three waves that don't line up), for flicker
function atmosphereWobble(t) {
  return (Math.sin(t) + 0.6 * Math.sin(t * 2.3 + 1) + 0.3 * Math.sin(t * 5.1 + 2)) / 1.9;
}

// ---------- drawing ----------

// draws atmosphere `a` over the screen box x, y, w, h (game px), whatever the camera's doing.
//   view   what's in the middle of the screen, { x, y, zoom } (a Camera works), so sheets move with
//          the map. it's drawn at the middle of the box, or at view.screenX, screenY if they're given
//          (an area only draws over its part of the screen, but the camera's middle is still the
//          screen's)
//   flash  how bright a flash is now (0 to 1)
//   area   null for the whole box. for an area (Atmosphere.drawArea()): { mask, x, y, w, h,
//          strength }, the picture of its soft edged shape and where that goes on the screen, and how
//          strong it is (0 to 1). fog, the overlay, tint and drained colour are cut to its shape, and
//          the edges and flashes are left to drawAtmosphereScreen()
function drawAtmosphere(a, x, y, w, h, view, flash = 0, area = null) {
  const ctx = drawingContext;
  ctx.save();
  // straight to game px, whatever transform it's inside (the camera's)
  const density = pixelDensity();
  ctx.setTransform(density, 0, 0, density, 0, 0);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  const time = millis() / 1000;
  for (const sheet of ['fog', 'overlay']) {
    if (a[`${sheet}Amount`] > 0) drawAtmosphereSheet(ctx, a, sheet, x, y, w, h, view, time, area);
  }
  // a colour over the whole box, or for an area, its shape in that colour
  const strength = area ? area.strength : 1;
  const wash = (colour, amount, op) => {
    const alpha = Math.min(1, amount) * strength;
    if (alpha <= 0) return;
    ctx.globalCompositeOperation = op;
    ctx.globalAlpha = alpha;
    if (!area) {
      ctx.fillStyle = colour;
      ctx.fillRect(x, y, w, h);
      return;
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(colouredMask(area.mask, colour), area.x, area.y, area.w, area.h);
  };
  wash(a.tintColour, (a.tintAmount / 100) * (1 + (a.flicker / 100) * atmosphereWobble(time * a.flickerSpeed)), a.tintMode);
  // grey through the saturation blend keeps everything's lightness and takes its colour
  wash('#808080', a.drain / 100, 'saturation');
  ctx.restore();
  if (!area) drawAtmosphereScreen(a, x, y, w, h, 1, flash);
}

// the parts of an atmosphere that are about the screen rather than the ground: the edges and flashes,
// over the box x, y, w, h (game px), strength (0 to 1) times as strong. an area's go by how far into
// it you are
function drawAtmosphereScreen(a, x, y, w, h, strength, flash) {
  const edges = (a.edgeAmount / 100) * strength;
  // a quick dip near the start makes a flash a double strike, like lightning
  // dimmer or none with the pause menu's Flashes turned down (config.js)
  // only as much as the sky reaches here (lookOf()), so inside it comes in through the windows
  const bright = ATMOSPHERE_FLASH.bright * (flash > 0.8 && flash < 0.88 ? 0.3 : flash) * GAME_SETTINGS.flashes * ((a.lightSun ?? 0) / 100);
  if (edges <= 0 && bright <= 0 && !a.skyNow) return;
  const ctx = drawingContext;
  ctx.save();
  const density = pixelDensity();
  ctx.setTransform(density, 0, 0, density, 0, 0);
  if (a.skyNow) drawSkyHaze(ctx, a.skyNow, x, y, w, h);
  if (edges > 0) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = Math.min(1, edges);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(atmosphereEdgePicture(a.edgeColour, a.edgeSize), x, y, w, h);
  }
  if (bright > 0) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, bright);
    ctx.fillStyle = a.flashColour ?? '#ffffff';
    ctx.fillRect(x, y, w, h);
  }
  ctx.restore();
}

// a sky's light in the air and its dark edges (LIGHT_SKIES in lightkinds.js) over the box x, y, w, h: the
// haze comes in from the side the sun's on and is nearly gone by the other, so at sunset one side of the
// screen's gold and the other's already evening
function drawSkyHaze(ctx, { haze, toward, edge, edgeColour }, x, y, w, h) {
  if (Math.max(...haze) > 0.004) {
    const ax = (toward.x * w) / 2;
    const ay = (toward.y * h) / 2;
    const across = ctx.createLinearGradient(x + w / 2 + ax, y + h / 2 + ay, x + w / 2 - ax, y + h / 2 - ay);
    for (const [at, k] of [[0, 1], [0.35, 0.62], [0.7, 0.3], [1, 0.18]]) across.addColorStop(at, rgbText(haze.map((c) => c * k))); // lighting.js
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 1;
    ctx.fillStyle = across;
    ctx.fillRect(x, y, w, h);
  }
  if (edge > 0.004) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = edge;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(atmosphereEdgePicture(edgeColour, 62), x, y, w, h);
  }
}

// what drawSkyHaze() draws for look a under world w's sky at hour
function skyInTheAir(a, w, hour) {
  const colours = LIGHT_SKIES[a.lightSky];
  if (!colours) return null;
  const at = skyHour(colours, hour);
  // like skyAt()'s (lighting.js), held at the horizon all night
  const turn = radians(w.sunFrom + 90 - (Math.max(0, Math.min(12, hour - 6)) / 12) * 180);
  const clear = 1 - Rain.overcast(); // rain.js
  return { haze: at('haze').map((c) => c * clear), edge: at('edge') ?? 0, edgeColour: colours.edgeColour, toward: { x: Math.cos(turn), y: Math.sin(turn) } };
}

// one sheet (fog or the overlay): its layers tiled onto a small canvas, then that stretched over the
// box in one go. each layer is smaller, nearer (more parallax) and, with churn, faster and going
// another way, which gives it depth and makes it swirl. an area's is cut to its shape first
function drawAtmosphereSheet(ctx, a, sheet, x, y, w, h, view, time, area) {
  const s = (key) => a[sheet + key];
  const pixel = a.pixel;
  const bw = Math.ceil(w / pixel);
  const bh = Math.ceil(h / pixel);
  const buffer = atmosphereBuffer(sheet, bw, bh);
  const b = buffer.getContext('2d');
  b.globalCompositeOperation = 'source-over';
  b.clearRect(0, 0, bw, bh);
  const pattern = b.createPattern(atmosphereTexture(s('Pattern'), s('Colour'), s('Cover'), s('Softness'), a.bands), 'repeat');
  b.fillStyle = pattern;
  const churn = s('Churn') / 100;
  // a camera's shake moves the map, so it moves the fog on it too
  const cx = view.x + (view.shakeX ?? 0);
  const cy = view.y + (view.shakeY ?? 0);
  // where the middle of the view is on the small canvas
  const middleX = (view.screenX ?? x + w / 2) - x;
  const middleY = (view.screenY ?? y + h / 2) - y;
  for (let i = 0; i < s('Layers'); i++) {
    const size = s('Size') / (1 + i * 0.6);
    const speed = s('Speed') * (1 + i * churn);
    const angle = radians(s('Direction') + i * churn * 50);
    const depth = (s('Parallax') / 100) * (1 + i * 0.15);
    // picture px to small canvas px, and how far apart its repeats are there
    const scale = (size * view.zoom) / ATMOSPHERE_TEXTURE / pixel;
    const repeat = ATMOSPHERE_TEXTURE * scale;
    // where a corner of the picture is on the small canvas: drifted along, and moved against the
    // camera by its parallax. only how far into a repeat it is matters, which keeps the numbers small
    let ox = (middleX + (Math.cos(angle) * speed * time - cx * depth) * view.zoom) / pixel;
    let oy = (middleY + (Math.sin(angle) * speed * time - cy * depth) * view.zoom) / pixel;
    ox = ((ox % repeat) + repeat) % repeat;
    oy = ((oy % repeat) + repeat) % repeat;
    // whole pixels when they're shown hard edged, so it steps like pixel art instead of shimmering
    if (!a.smooth) {
      ox = Math.round(ox);
      oy = Math.round(oy);
    }
    pattern.setTransform(new DOMMatrix([scale, 0, 0, scale, ox, oy]));
    b.globalAlpha = (i === 0 ? 1 : 0.6) * (1 - (s('Breathe') / 100) * (0.5 + 0.5 * Math.sin(time * 0.5 + i * 2.1)));
    b.fillRect(0, 0, bw, bh);
  }
  if (area) cutToArea(b, area, x, y, pixel);
  ctx.globalCompositeOperation = ATMOSPHERE_BLENDS[s('Blend')].op;
  ctx.globalAlpha = (s('Amount') / 100) * (area ? area.strength : 1);
  ctx.imageSmoothingEnabled = a.smooth;
  ctx.drawImage(buffer, 0, 0, bw, bh, x, y, bw * pixel, bh * pixel);
}

// keeps only the part of what's on b (a small canvas over the screen box at x, y, `pixel` game px
// each) that's inside the area's shape, fading out at its soft edge
function cutToArea(b, area, x, y, pixel) {
  b.globalCompositeOperation = 'destination-in';
  b.globalAlpha = 1;
  b.imageSmoothingEnabled = true;
  b.drawImage(area.mask, (area.x - x) / pixel, (area.y - y) / pixel, area.w / pixel, area.h / pixel);
  b.globalCompositeOperation = 'source-over';
}

// ---------- areas ----------
// an area is a box or oval of tiles on a map with an atmosphere of its own, on top of the map's: a
// foggy graveyard, heat over a lava pool, steam over a hot spring, a sunlit glade in a dark wood.
// its fog, overlay, tint and drained colour sit on the ground inside it (seen from outside too), and
// fade out over its last few tiles. its weather only falls inside it (particles.js), its sound comes
// from it (louder the nearer you are, using the sound's own Heard from), and its edges and flashes
// fill the screen by how far into it you are, so walking in feels like walking in.
// each map's areas are map.areas, each { atmosphere, col, row, cols, rows, shape, fade, strength }:
//   atmosphere  an ATMOSPHERES name. one that doesn't exist does nothing and shows red in the editor
//   col, row    its top left tile, and cols, rows how many tiles across and down
//   shape       'box' or 'oval' (ATMOSPHERE_AREA_SHAPES)
//   fade        tiles in from its edge it takes to fade in fully. 0 is a hard edge
//   strength    0 to 100, how strong all of it is
// they're made in the map editor (Triggers tab, area: drag over the map) and changed by right
// clicking inside one (AtmosphereAreas.edit(), below). saved as "areas" in the map file (mapfile.js)

const ATMOSPHERE_AREA = {
  // the picture of an area's shape is this many px a tile, up to most px across
  maskPerTile: 8,
  maskMost: 256,
  // what a new area starts as
  fade: 2,
  strength: 100,
};

// an area's shapes and their words in the editor
const ATMOSPHERE_AREA_SHAPES = {
  box: 'a box',
  oval: 'an oval',
};

// an area's edges in world px
function areaBox(area) {
  return { left: area.col * TILE, top: area.row * TILE, right: (area.col + area.cols) * TILE, bottom: (area.row + area.rows) * TILE };
}

// 0 to 1, how far into the area the world spot x, y is: 0 outside, easing up to 1 by fade tiles in
// from its edge. its look, weather and sound all go by this
function areaAmount(area, x, y) {
  const halfW = (area.cols * TILE) / 2;
  const halfH = (area.rows * TILE) / 2;
  const dx = x - (area.col * TILE + halfW);
  const dy = y - (area.row * TILE + halfH);
  // px in from the edge. an oval's is measured as if it were a circle the size of its narrower side,
  // close enough for a soft edge
  const inside = area.shape === 'oval'
    ? (1 - Math.hypot(dx / halfW, dy / halfH)) * Math.min(halfW, halfH)
    : Math.min(halfW - Math.abs(dx), halfH - Math.abs(dy));
  if (inside <= 0) return 0;
  const fade = area.fade * TILE;
  if (inside >= fade) return 1;
  const t = inside / fade;
  return t * t * (3 - 2 * t);
}

// the spot in or on the edge of the area nearest the world spot x, y, put into `out` ({ x, y }), for
// where its sound comes from
function areaNearest(area, x, y, out) {
  const halfW = (area.cols * TILE) / 2;
  const halfH = (area.rows * TILE) / 2;
  const cx = area.col * TILE + halfW;
  const cy = area.row * TILE + halfH;
  let u = (x - cx) / halfW;
  let v = (y - cy) / halfH;
  if (area.shape === 'oval') {
    const r = Math.hypot(u, v);
    if (r > 1) {
      u /= r;
      v /= r;
    }
  } else {
    u = constrain(u, -1, 1);
    v = constrain(v, -1, 1);
  }
  out.x = cx + u * halfW;
  out.y = cy + v * halfH;
  return out;
}

// the picture of an area's shape: white, fading to see-through at its edge by areaAmount(), made once
// for each shape, size and fade and kept
const AtmosphereMasks = new Map();

function areaMask(area) {
  const key = `${area.shape} ${area.cols} ${area.rows} ${area.fade}`;
  let canvas = AtmosphereMasks.get(key);
  if (canvas) return canvas;
  const { maskPerTile, maskMost } = ATMOSPHERE_AREA;
  const w = Math.min(maskMost, area.cols * maskPerTile);
  const h = Math.min(maskMost, area.rows * maskPerTile);
  canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const pixels = ctx.createImageData(w, h);
  // the same area at tile 0, 0, so each pixel's middle is a spot in it
  const local = { ...area, col: 0, row: 0 };
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      pixels.data[i] = 255;
      pixels.data[i + 1] = 255;
      pixels.data[i + 2] = 255;
      pixels.data[i + 3] = Math.round(255 * areaAmount(local, ((px + 0.5) / w) * area.cols * TILE, ((py + 0.5) / h) * area.rows * TILE));
    }
  }
  ctx.putImageData(pixels, 0, 0);
  if (AtmosphereMasks.size >= 32) AtmosphereMasks.clear();
  AtmosphereMasks.set(key, canvas);
  return canvas;
}

// an area's shape (areaMask()) in one colour, made once for each and kept as long as the shape is
const AtmosphereColoured = new WeakMap();

function colouredMask(mask, colour) {
  let made = AtmosphereColoured.get(mask);
  if (!made) AtmosphereColoured.set(mask, (made = new Map()));
  let canvas = made.get(colour);
  if (canvas) return canvas;
  // dragging a colour makes a new one each step
  if (made.size >= 8) made.clear();
  canvas = document.createElement('canvas');
  canvas.width = mask.width;
  canvas.height = mask.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(mask, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, mask.width, mask.height);
  made.set(colour, canvas);
  return canvas;
}

// the name of the look map has: its own (map.atmosphere), or else its world's for its place
// (worlds.js)
function lookNameOf(map) {
  return map.atmosphere || worldOf(map)[placeOf(map)];
}

// the look map is shown and lit with: the box's draft while it's open on it, or lookNameOf()'s (plain
// defaults if that isn't loaded), with its place and world folded in: no sky but through windows
// inside and underground, and the colour of its world's lightning
function lookOf(map) {
  const look = (Atmosphere.preview?.target === map ? Atmosphere.preview.settings : ATMOSPHERES[lookNameOf(map)]) ?? ATMOSPHERE_DEFAULTS;
  const place = placeOf(map);
  return { ...look, lightSun: PLACES[place].sky ? look.lightSun : 0, flashColour: worldOf(map).flashColour, place };
}

// the map's look and its areas', and its world's weather, while playing and editing
const Atmosphere = {
  // while AtmosphereEditor's box is open, { target, settings }: the map or area it's changing, and
  // the look it shows there instead of its own. otherwise null
  preview: null,
  // how bright the map's lightning is now, 0 to 1
  flash: 0,
  // each area's { at, inside }: where its sound comes from ({ x, y, map }, moved every frame, which
  // Sound reads), and how far into it you are (0 to 1, from update())
  areaStates: new WeakMap(),

  // the look on map now (lookOf())
  current(map) {
    return lookOf(map);
  },

  // an area's, or null
  ofArea(area) {
    return this.preview?.target === area ? this.preview.settings : ATMOSPHERES[area.atmosphere] ?? null;
  },

  // unticked in the dev menu or the editor's View menu (debug.js), which hides everything here, weather
  // too
  hidden() {
    return Debug.showing() && !Debug.show.atmosphere;
  },

  // the map's atmosphere, or null while it's hidden. the weather reads this too (particles.js)
  showing(map) {
    return this.hidden() ? null : this.current(map);
  },

  // the map's areas that have an atmosphere, each as { area, a }, or none while hidden
  showingAreas(map) {
    if (this.hidden()) return [];
    return map.areas.map((area) => ({ area, a: this.ofArea(area) })).filter(({ a }) => a);
  },

  areaState(area) {
    let state = this.areaStates.get(area);
    if (!state) this.areaStates.set(area, state = { at: { x: 0, y: 0, map: null }, inside: 0 });
    return state;
  },

  // every frame (sketch.js): lightning, and looping sounds, which start whenever they aren't playing.
  // the map's look's and its weather's play from a spot on the map with no distance to fade over, so
  // they're the same everywhere on it, and Sound.update() stops them for being on another map once you
  // leave (sound.js). the weather's is as loud as its place hears it (PLACES in worlds.js). an area's
  // plays from the spot in it nearest you. you is where you are, { x, y }: the player's feet, or the
  // middle of the screen in the editor
  update(map, dt, you) {
    this.flash = Math.max(0, this.flash - dt * ATMOSPHERE_FLASH.fade);
    this.hearThunder(dt);
    const a = this.showing(map);
    if (a) {
      const world = worldOf(map);
      const hear = PLACES[a.place].hear;
      if (hear > 0) {
        const strike = this.flashes(world, dt, hear);
        if (strike) this.flash = strike;
      }
      // 0 volume would be stopped and started every frame. swell (0 to 1) fades it in and out
      const loop = (sound, volume, what, swell = 1) => {
        if (Editor.active || !SOUNDS[sound] || volume <= 0) return;
        // (what goes up and down has to be in swell: another volume's another key, so another voice on top)
        const key = `${what} ${sound} ${volume}`;
        const playing = Sound.voices.find((v) => v.key === key);
        if (swell <= 0) {
          if (playing) Sound.stop(playing);
          return;
        }
        const voice = playing ?? playSound(sound, { x: 0, y: 0, map }, key, { loop: true, volume: volume * swell, range: Infinity, doppler: 0 });
        if (voice) voice.volume = volume * swell;
      };
      loop(a.sound, a.soundVolume / 100, 'atmosphere');
      loop(a.sound2, a.sound2Volume / 100, 'atmosphere 2');
      loop(a.sound3, a.sound3Volume / 100, 'atmosphere 3');
      loop(world.weatherSound, (world.weatherVolume / 100) * hear, 'weather', weatherShare(world) * (Rain.kind ? Rain.ramp : 1)); // rain.js
    }
    for (const { area, a: own } of this.showingAreas(map)) {
      const state = this.areaState(area);
      state.inside = areaAmount(area, you.x, you.y) * (area.strength / 100);
      const sound = SOUNDS[own.sound];
      if (Editor.active || !sound || own.soundVolume <= 0) continue;
      areaNearest(area, you.x, you.y, state.at);
      state.at.map = map;
      if (!Sound.isPlaying(state) && Sound.volumeAt(state.at, sound.range) > 0) {
        playSound(own.sound, state.at, state, { loop: true, volume: (own.soundVolume / 100) * (area.strength / 100), doppler: 0 });
      }
    }
  },

  // how far up the camera looks from where you are, px: the map's look's, and each area's by how far into it you are
  // key 'gaze' is how much further once you've stood still (camera.js)
  lookUp(map, key = 'lookUp') {
    const areas = this.showingAreas(map).map(({ area, a }) => a[key] * this.areaState(area).inside);
    return Math.max(this.showing(map)?.[key] ?? 0, ...areas);
  },

  // how bright a flash of world a's lightning starts this frame (its flashes a minute, on average), or
  // 0 for none. light gets here at once and sound a second for every 340 m, so each strike is
  // somewhere from right here to Delay's seconds off: the further, the dimmer the flash, and the later,
  // quieter and deeper its thunder (volume times as loud). nothing plays in the editor (Editor.open())
  flashes(a, dt, volume) {
    if (a.flashes <= 0 || randomBetween(0, 1) >= (a.flashes / 60) * dt) return 0; // utils.js
    const far = randomBetween(0, 1);
    const F = ATMOSPHERE_FLASH.far;
    if (a.flashSound && !Editor.active) {
      this.thunder.push({ in: far * a.flashDelay, sound: a.flashSound, volume: volume * (1 - far * (1 - F.volume)), rate: 1 - far * (1 - F.rate) });
    }
    return 1 - far * (1 - F.bright);
  },

  // flash sounds still on their way, each { in (seconds until it's heard), sound, volume, rate }
  thunder: [],

  // plays the flash sounds that have got here. they go on across maps, like real thunder would
  hearThunder(dt) {
    for (const t of this.thunder) {
      t.in -= dt;
      if (t.in <= 0) playSound(t.sound, null, null, { volume: t.volume, rate: t.rate });
    }
    this.thunder = this.thunder.filter((t) => t.in > 0);
  },

  // over the world (sketch.js), camera is the game's. areas go on top of the map's own
  draw(camera, map) {
    const a = this.showing(map);
    if (a) drawAtmosphere({ ...a, skyNow: a.lightSun > 0 ? skyInTheAir(a, worldOf(map), Lighting.hourOn(map)) : null }, 0, 0, GAME_W, GAME_H, camera, this.flash);
    const areas = this.showingAreas(map);
    if (areas.length === 0) return;
    // what's in the middle of the screen, for areas, which only draw over their part of it
    const view = { x: camera.x, y: camera.y, zoom: camera.zoom, shakeX: camera.shakeX, shakeY: camera.shakeY, screenX: GAME_W / 2, screenY: GAME_H / 2 };
    for (const { area, a: own } of areas) this.drawArea(area, own, camera, view);
  },

  // an area's look over its part of the screen, if any of it's on screen, then its edges and flash by
  // how far into it you are
  drawArea(area, a, camera, view) {
    const box = areaBox(area);
    const topLeft = camera.drawnPosition(box.left, box.top);
    const bottomRight = camera.drawnPosition(box.right, box.bottom);
    const x = Math.max(0, Math.floor(topLeft.x));
    const y = Math.max(0, Math.floor(topLeft.y));
    const w = Math.min(GAME_W, Math.ceil(bottomRight.x)) - x;
    const h = Math.min(GAME_H, Math.ceil(bottomRight.y)) - y;
    const state = this.areaState(area);
    if (w > 0 && h > 0) {
      const mask = { mask: areaMask(area), x: topLeft.x, y: topLeft.y, w: bottomRight.x - topLeft.x, h: bottomRight.y - topLeft.y, strength: area.strength / 100 };
      drawAtmosphere(a, x, y, w, h, view, 0, mask);
    }
    if (state.inside > 0) drawAtmosphereScreen(a, 0, 0, GAME_W, GAME_H, state.inside, 0);
  },
};

// ---------- the editor's boxes ----------

// the box Map > Atmosphere… opens (and Map > Time of day…, on its Time tab, editormenu.js), and an
// area's Edit atmosphere: everything about how a map looks, sounds and feels, in one place. it
// changes copies (drafts) that the map shows while it's open (Atmosphere.preview for its look, and
// map.worldDraft and map.placeDraft for its world and place, worlds.js), so Cancel leaves everything
// alone. Save puts the look in ATMOSPHERES and the world in WORLDS under their names, and a new name
// makes a copy. like particles there's no rename or delete, since maps name them. do it by hand.
// it starts simple and grows as you turn things on: each tab has its main settings, a setting's finer
// rows come once it's on (its line's when), and the finest are under headings that open (more), one
// at a time on a tab. the top of each tab says what changing it changes:
//   Map      the map's world (or New world…), whether it's outside, inside or underground, its
//            background (backgrounds.js), and its look: its world's for that place (the tick), or one of its own
//   Time, Weather   its world's (worlds.js), so every map in it
//   Light, Air, Fog, Overlay, Colour   its look (atmosphere.js), so every map with that look
// an area's box is its look's tabs only. the side is AtmospherePreview, a little scene with all of it
const AtmosphereEditor = {
  // which heading is open on each tab (by its label), the preview's scene ('place' is the map's), and
  // the hour the preview is dragged to (null goes by the world's clock), kept from one opening to the
  // next
  opened: {},
  scene: 'place',
  previewHour: null,

  // target: the map (worldMap, sketch.js) or one of its areas. keep is the box's state when it opens
  // again (picking another world, place, look or weather): { worldName, world, place, follow,
  // lookName, look, tab }, the world's name and draft, where the map is, whether its look is its
  // world's, the look's name and draft, and the tab to open on
  open(target = worldMap, keep = {}) {
    const forMap = target === worldMap;
    const map = worldMap;
    const worldName = keep.worldName ?? map.world;
    const world = keep.world ?? { ...WORLD_DEFAULTS, ...WORLDS[worldName] };
    delete world.name;
    const place = keep.place ?? placeOf(map);
    const follow = forMap && (keep.follow ?? !map.atmosphere);
    const lookName = keep.lookName ?? (forMap ? (follow ? world[place] : map.atmosphere) : target.atmosphere);
    const look = keep.look ?? { ...ATMOSPHERE_DEFAULTS, ...ATMOSPHERES[lookName] };
    delete look.name;
    Atmosphere.preview = { target, settings: look };
    if (forMap) {
      map.worldDraft = world;
      map.placeDraft = place;
    }
    if (keep.tab) FormBox.lastTabs.atmosphere = keep.tab;

    const wide = FORM_BOX.width - 32;
    const NEW = '\u0000new';
    const worldPicker = new Picker({ w: 180, choices: [...new Set(['', ...Object.keys(WORLDS), worldName]), NEW], value: worldName, label: (n) => (n === NEW ? 'New world…' : !n ? 'none (midday, clear)' : WORLDS[n] ? n : `${n} (missing)`) });
    const worldField = new TextField({ w: 180, value: worldName });
    const placePicker = new Picker({ w: 180, choices: Object.keys(PLACES), value: place, label: (p) => PLACES[p].say });
    const lookPicker = new Picker({ w: 180, choices: [...new Set([...Object.keys(ATMOSPHERES), lookName])], value: lookName, label: (n) => (ATMOSPHERES[n] ? n : `${n || 'plain'} (new)`), art: drawAtmosphereChoice });
    const backdropPicker = backgroundPicker(keep.background ?? map.background); // backgrounds.js
    const finishPicker = gradePicker(keep.grade ?? map.grade); // grading.js
    const followTick = new Checkbox({ w: 180, value: follow, label: `every ${PLACES[place].say.toLowerCase()} map` });
    const lookField = new TextField({ w: 180, value: lookName });
    const weatherPicker = new Picker({ w: 180, choices: ['', ...Object.keys(WEATHER_KINDS)], value: '', label: (k) => (k ? WEATHER_KINDS[k].say : 'pick to start from…') });
    // set by Save and export, which saves like Save does and then exports
    let exporting = false;
    const heading = (label) => ({ field: new FormHeading({ w: wide, label }), wide: true });
    const note = (words) => ({ field: new FormNote({ w: wide, words }), wide: true });
    const exportButton = {
      label: '',
      field: new Button({ w: 180, label: 'Save and export', style: 'editor', onClick: () => { exporting = true; FormBox.confirm(); } }),
      tip: 'Saves, then downloads the files of new or changed looks and worlds. Save the map too (Ctrl + S), so it remembers which it uses',
    };
    const worldSay = () => worldPicker.value || 'no world';
    const placeSay = () => PLACES[placePicker.value].say.toLowerCase();
    const tabs = [];
    if (forMap) {
      tabs.push({
        label: 'Map',
        rows: [
          heading('World'),
          { label: 'World', field: worldPicker, tip: 'The world this map is in: its time of day, sky, weather, and the looks of its maps outside, inside and underground. New world… makes one from a few questions' },
          { label: 'Save as', field: worldField, tip: "Saving under a new name makes a new world. Left empty this map's in no world, unless you've changed it: then it gets one named after the map" },
          heading('This map'),
          { label: 'Is', field: placePicker, tip: 'Outside: the sky lights it and the weather falls. Inside: light comes in at the windows and the weather is muffled. Underground: no sky or weather at all' },
          { label: 'Background', field: backdropPicker, tip: 'What its empty tiles are holes onto, for places that float. Ground beside them gets rock hanging under it. Just this map' },
          { label: 'Grade', field: finishPicker, tip: "A finish over the whole map once it's lit, like a film's: fresher greens, sunnier light, cooler shade. Map > Colour grading changes it, or makes a new one. Needs a graphics card" },
          { label: 'Look', field: lookPicker, tip: 'How it looks: its light, air, fog and colour (the next tabs). Any look works anywhere: try a dungeon in a castle, or a sewer under a city' },
          { label: '', field: followTick, shown: () => Boolean(worldPicker.value), tip: () => `Ticked, this look is ${worldSay()}'s ${placeSay()} look, so every ${placeSay()} map in it has it and changes with it. Unticked, it's just this map's` },
          { label: 'Save look as', field: lookField, tip: 'Saving under a new name makes a copy of the look, to change without changing the one it came from' },
          exportButton,
        ],
      });
      const timeNote = () => (worldPicker.value ? `Changes ${worldSay()}: every map in it` : 'No world yet: saving makes one for this map');
      tabs.push({ label: 'Time', rows: [note(timeNote)] });
      const reach = { outside: 'Outside: all of it falls here', inside: 'Inside: muffled, lightning at the windows', underground: 'Underground: none of it gets down here' };
      tabs.push({
        label: 'Weather',
        rows: [
          note(timeNote),
          note(() => reach[placePicker.value]),
          { label: 'Start from', field: weatherPicker, tip: 'Sets all of the weather below to a kind of weather, to change from there' },
        ],
      });
    } else {
      tabs.push({
        label: 'Area',
        rows: [
          { label: 'Look', field: lookPicker, tip: 'Its look on top of the map\'s: its air, fog and colour (the next tabs), like fog over a graveyard or steam off a hot spring' },
          { label: 'Save as', field: lookField, tip: 'Saving under a new name makes a copy of the look, to change without changing the one it came from' },
          exportButton,
        ],
      });
    }
    const lookNote = () => `Changes ${lookName || 'plain'}: ${!forMap ? 'this area' : followTick.value && worldPicker.value ? `${placeSay()} maps in ${worldSay()}` : 'just this map'}`;

    // every setting's row, from the world's lines (the map's only) and the look's (the Light tab is
    // the map's only, since an area only goes over the top). of is the draft each one changes
    const lines = [
      ...(forMap ? WORLD_SETTINGS.filter((line) => line.tab).map((line) => ({ ...line, of: world })) : []),
      ...ATMOSPHERE_SETTINGS.filter((line) => forMap || line.tab !== 'Light').map((line) => ({ ...line, of: look })),
    ];
    const fields = new Map();
    const context = { get place() { return placePicker.value; } };
    const shows = (line) => !line.when || line.when(line.of, context);
    const isNormal = (line) => JSON.stringify(line.of[line.key] ?? null) === JSON.stringify(line.normal ?? null);
    // by `${tab} ${section}`
    const headings = new Map();
    for (const line of lines) {
      let tab = tabs.find(({ label }) => label === line.tab);
      if (!tab) tabs.push(tab = { label: line.tab, rows: [note(lookNote)] });
      const field = atmosphereRowField(line, line.of[line.key]);
      fields.set(line, field);
      const id = `${line.tab} ${line.section}`;
      if (line.section && !headings.has(id)) {
        const inSection = lines.filter((other) => other.tab === line.tab && other.section === line.section);
        const head = new FormHeading({
          w: wide,
          label: line.section,
          opens: line.more,
          open: !line.more || this.opened[line.tab] === line.section,
          changed: () => line.more && inSection.some((l) => !isNormal(l)),
          // one open at a time, so the tab never runs out of room
          onToggle: (isOpen) => {
            this.opened[line.tab] = isOpen ? line.section : null;
            for (const [otherId, other] of headings) if (other !== head && other.opens && otherId.startsWith(`${line.tab} `)) other.open = false;
          },
        });
        headings.set(id, head);
        tab.rows.push({ field: head, wide: true, shown: () => inSection.some(shows), tip: line.more ? 'Finer settings. Click to open or shut' : undefined });
      }
      const head = line.section ? headings.get(id) : null;
      tab.rows.push({ label: line.label, field, tip: line.tip, shown: () => shows(line) && (!head || head.open), more: line.more ? line.section : null });
    }
    tabs.sort((a, b) => ATMOSPHERE_TABS.indexOf(a.label) - ATMOSPHERE_TABS.indexOf(b.label));
    // tall enough for a tab with everything on and its biggest heading open
    const mostRows = Math.max(...tabs.map(({ rows }) => {
      const finer = {};
      for (const row of rows) if (row.more) finer[row.more] = (finer[row.more] ?? 0) + 1;
      return rows.filter((row) => !row.more).length + Math.max(0, ...Object.values(finer));
    }));

    const close = () => {
      Atmosphere.preview = null;
      delete map.worldDraft;
      delete map.placeDraft;
      delete map.backgroundDraft;
      delete map.gradeDraft;
    };
    // the box's state now, to open again with some of it changed. here rather than in the pickers'
    // onChange, since the ui is mid update there
    const now = () => ({ worldName, world, place, follow: followTick.value, lookName, look, background: backdropPicker.value, grade: finishPicker.value });
    const reopen = (changes) => {
      FormBox.close();
      this.open(target, { ...now(), ...changes });
    };
    FormBox.open({
      title: forMap ? `How ${map.name} looks` : 'How an area looks',
      memory: 'atmosphere',
      hint: 'Click a heading for finer settings. Right click a slider to put it back',
      confirmLabel: 'Save',
      tabs,
      mostRows,
      side: (x, y, w, h) => atmospherePreviewSide(x, y, w, h, { look: () => look, world: () => world, place: () => (forMap ? placePicker.value : placeOf(map)) }),
      sideWidth: ATMOSPHERE_PREVIEW.sideWidth,
      // copies the fields into the drafts every frame, so the map changes as you drag. a colour that's
      // halfway through being typed waits until it's finished
      onUpdate: () => {
        if (worldPicker.value === NEW) {
          FormBox.close();
          WorldMaker.open(() => this.open());
          return;
        }
        if (forMap) Object.assign(map, { backgroundDraft: backdropPicker.value, gradeDraft: finishPicker.value });
        // another world: the look follows it unless this map has its own
        if (worldPicker.value !== worldName) return reopen({ worldName: worldPicker.value, world: undefined, lookName: followTick.value ? undefined : lookName, look: followTick.value ? undefined : look });
        if (placePicker.value !== place) {
          map.placeDraft = placePicker.value;
          return reopen({ place: placePicker.value, lookName: followTick.value ? world[placePicker.value] : lookName, look: followTick.value ? undefined : look });
        }
        if (lookPicker.value !== lookName) return reopen({ lookName: lookPicker.value, look: undefined });
        if (weatherPicker.value) return reopen({ world: withWeather(world, weatherPicker.value), tab: 'Weather' });
        for (const [line, field] of fields) {
          if (!line.colour || HEX_COLOUR.test(field.value)) line.of[line.key] = field.value; // textfield.js
        }
      },
      canConfirm: () => [...fields].every(([line, field]) => !line.colour || HEX_COLOUR.test(field.value)),
      onCancel: close,
      onConfirm: () => {
        close();
        // changed with no name to save it under: it gets a new one, rather than the changes being lost
        const nameFor = (typed, settings, defaults, base, kinds) => {
          let saved = cleanMapName(typed); // mapfile.js
          if (saved || !Object.keys(defaults).some((key) => settings[key] !== defaults[key])) return saved;
          base = cleanMapName(base) || 'new';
          saved = base;
          for (let i = 2; kinds[saved]; i++) saved = `${base}-${i}`;
          return saved;
        };
        const savedLook = nameFor(lookField.value, look, ATMOSPHERE_DEFAULTS, `${forMap ? map.name : `${map.name}-area`}-look`, ATMOSPHERES);
        if (savedLook) ATMOSPHERES[savedLook] = { ...look, name: savedLook };
        if (forMap) {
          const savedWorld = nameFor(worldField.value, world, WORLD_DEFAULTS, map.name, WORLDS);
          const follows = followTick.value && savedWorld;
          if (follows && savedLook) world[place] = savedLook;
          if (savedWorld) WORLDS[savedWorld] = { ...world, name: savedWorld };
          map.world = savedWorld;
          map.place = place;
          map.background = backdropPicker.value;
          map.grade = finishPicker.value;
          // its own look unless it's its world's (or the plain one for a map in none)
          map.atmosphere = follows || savedLook === worldOf(map)[place] ? '' : savedLook;
        } else target.atmosphere = savedLook;
        if (exporting) DataFiles.export(['atmosphere', 'world']);
      },
    });
  },
};

// the colours of areas in the editor
const AREA_COLOURS = {
  edge: '#7fd6c2',
  fill: 'rgba(127, 214, 194, 0.07)',
  // its atmosphere isn't loaded
  broken: '#ff6b6b',
};

const AtmosphereAreas = {
  // the area being dragged out on the map (Triggers tab, area): { from, to } tiles, or null
  drawing: null,

  // starts dragging one out from a tile (its place() in TRIGGER_TYPES, editor.js)
  start(col, row) {
    this.drawing = { from: { col, row }, to: { col, row } };
  },

  // while dragging, every frame from Editor.update(): follows the mouse's tile (over, null off the
  // map), and once the mouse is let go makes the area and opens its settings
  update(map, over) {
    if (!this.drawing) return;
    if (over) this.drawing.to = over;
    if (Input.mouseHeld('left')) return;
    const { from, to } = this.drawing;
    this.drawing = null;
    const area = {
      // the last one made's, so a few of the same go quickly
      atmosphere: map.areas.at(-1)?.atmosphere ?? (ATMOSPHERES.graveyard ? 'graveyard' : ''),
      col: Math.min(from.col, to.col),
      row: Math.min(from.row, to.row),
      cols: Math.abs(to.col - from.col) + 1,
      rows: Math.abs(to.row - from.row) + 1,
      shape: 'box',
      fade: ATMOSPHERE_AREA.fade,
      strength: ATMOSPHERE_AREA.strength,
    };
    map.areas.push(area);
    this.edit(map, area);
  },

  // the area to open with a right click on a tile: the last one made that covers it
  at(map, col, row) {
    return map.areas.findLast((area) => col >= area.col && col < area.col + area.cols && row >= area.row && row < area.row + area.rows) ?? null;
  },

  // an area's settings. changes show on the map as you make them, and Cancel puts it back
  edit(map, area) {
    const before = { ...area };
    const atmospherePicker = new Picker({ w: 180, choices: [...new Set(['', ...Object.keys(ATMOSPHERES), area.atmosphere])], value: area.atmosphere, label: (name) => (!name ? 'none' : ATMOSPHERES[name] ? name : `${name} (missing)`), art: drawAtmosphereChoice });
    const shapePicker = new Picker({ w: 180, choices: Object.keys(ATMOSPHERE_AREA_SHAPES), value: area.shape, label: (shape) => ATMOSPHERE_AREA_SHAPES[shape] });
    const fadeSlider = rowSlider({ min: 0, max: 20, step: 0.5, unit: 'tiles' }, area.fade, ATMOSPHERE_AREA.fade); // formbox.js
    const strengthSlider = rowSlider({ min: 0, max: 100, unit: '%' }, area.strength, ATMOSPHERE_AREA.strength);
    const number = (value, min) => new NumberField({ w: 90, value, min, max: EDITOR_MAX_MAP_SIZE }); // editor.js
    const place = { col: number(area.col, -EDITOR_MAX_MAP_SIZE), row: number(area.row, -EDITOR_MAX_MAP_SIZE), cols: number(area.cols, 1), rows: number(area.rows, 1) };
    let removed = false;
    const button = (label, onClick) => new Button({ w: 180, label, style: 'editor', onClick });
    FormBox.open({
      title: 'Atmosphere area',
      hint: 'Changes show on the map as you make them',
      confirmLabel: 'Save',
      tabs: [
        {
          label: 'Area',
          rows: [
            { label: 'Look', field: atmospherePicker, tip: 'Its look on top of the map\'s: its air, fog, colour and sound. Any look works' },
            { label: 'Shape', field: shapePicker, tip: 'A box, or an oval that fits in it (round pools, clearings)' },
            { label: 'Fade', field: fadeSlider, tip: 'How many tiles in from its edge it takes to fade in fully. 0 is a hard edge' },
            { label: 'Strength', field: strengthSlider, tip: 'How strong all of it is, so one atmosphere can be faint in one place and thick in another' },
            {
              label: '',
              field: button('Edit its look', () => {
                // saves this box first, so the area keeps the atmosphere picked here
                FormBox.confirm();
                AtmosphereEditor.open(area);
              }),
              tip: 'Change the look itself (every area using it changes), or make a new one for this area',
            },
            {
              label: '',
              field: button('Delete area', () => {
                removed = true;
                map.areas = map.areas.filter((other) => other !== area);
                FormBox.close();
              }),
              tip: 'Takes the area off the map',
            },
          ],
        },
        {
          label: 'Where',
          rows: [
            { label: 'Left', field: place.col, after: 'tile', tip: 'The column of its left edge' },
            { label: 'Top', field: place.row, after: 'tile', tip: 'The row of its top edge' },
            { label: 'Width', field: place.cols, after: 'tiles', tip: 'How many tiles across' },
            { label: 'Height', field: place.rows, after: 'tiles', tip: 'How many tiles down' },
          ],
        },
      ],
      onUpdate: () => Object.assign(area, {
        atmosphere: atmospherePicker.value,
        shape: shapePicker.value,
        fade: fadeSlider.value,
        strength: strengthSlider.value,
        col: place.col.value,
        row: place.row.value,
        cols: place.cols.value,
        rows: place.rows.value,
      }),
      onCancel: () => {
        if (!removed) Object.assign(area, before);
      },
      // it's already changed (onUpdate)
      onConfirm: () => {},
    });
  },

  // every area on the map, in world positions (Editor.drawCursor()), plus the one being dragged out.
  // px is one screen pixel
  drawAll(map, px) {
    for (const area of map.areas) drawAreaMarker(area, px);
    if (!this.drawing) return;
    const { from, to } = this.drawing;
    const col = Math.min(from.col, to.col);
    const row = Math.min(from.row, to.row);
    drawAreaMarker({ atmosphere: '', col, row, cols: Math.abs(to.col - from.col) + 1, rows: Math.abs(to.row - from.row) + 1, shape: 'box', fade: 0 }, px);
  },
};

// an area's outline (dashed, box or oval) in the editor, with a fainter one where it's fully faded
// in, and its atmosphere's name. red if that isn't loaded
function drawAreaMarker(area, px) {
  const box = areaBox(area);
  const colour = area.atmosphere && !ATMOSPHERES[area.atmosphere] ? AREA_COLOURS.broken : AREA_COLOURS.edge;
  const ctx = drawingContext;
  const outline = (inset) => {
    const w = box.right - box.left - inset * 2;
    const h = box.bottom - box.top - inset * 2;
    if (w <= 0 || h <= 0) return;
    if (area.shape === 'oval') ellipse(box.left + inset + w / 2, box.top + inset + h / 2, w, h);
    else rect(box.left + inset, box.top + inset, w, h);
  };
  push();
  fill(AREA_COLOURS.fill);
  stroke(colour);
  strokeWeight(2 * px);
  ctx.setLineDash([6 * px, 4 * px]);
  outline(0);
  if (area.fade > 0) {
    noFill();
    strokeWeight(px);
    ctx.setLineDash([2 * px, 4 * px]);
    outline(area.fade * TILE);
  }
  ctx.setLineDash([]);
  // its name, with a dark outline so it shows up on anything (like a warp's)
  fill(255);
  stroke(0, 0, 0, 200);
  strokeWeight(3 * px);
  setText(10, BOLD, LEFT, BOTTOM);
  text(area.atmosphere ? (ATMOSPHERES[area.atmosphere] ? area.atmosphere : `${area.atmosphere} (missing)`) : 'area', box.left + 2, box.top - 2);
  pop();
}

// the area's picture in the editor's palette (Triggers tab): a dashed box with fog in it
function drawAreaArt(x, y, size) {
  const inset = size * 0.18;
  push();
  fill(AREA_COLOURS.fill);
  stroke(AREA_COLOURS.edge);
  strokeWeight(1.5);
  drawingContext.setLineDash([4, 3]);
  rect(x + inset, y + inset, size - inset * 2, size - inset * 2, 3);
  drawingContext.setLineDash([]);
  noStroke();
  fill(255, 255, 255, 70);
  ellipse(x + size * 0.42, y + size * 0.55, size * 0.4, size * 0.2);
  ellipse(x + size * 0.58, y + size * 0.45, size * 0.36, size * 0.18);
  pop();
}

// the field for an ATMOSPHERE_SETTINGS line, starting on value. most are the same as particles'
// (particleeditor.js)
function atmosphereRowField(line, value) {
  if (line.particles) return particleMultiPicker(value);
  if (line.options) {
    const say = (key) => line.options[key].say ?? line.options[key];
    // number options (Light pixel) stay numbers, or 2 never matches '2' and it starts on the first
    const choices = Object.keys(line.options).map((key) => (typeof line.normal === 'number' ? Number(key) : key));
    return new Picker({ w: 180, choices, value, label: say });
  }
  return particleField(line, value);
}

// an atmosphere's little picture in the picker: itself over a patch of grass
function drawAtmosphereChoice(name, x, y, size) {
  const a = ATMOSPHERES[name];
  if (!a) return;
  noStroke();
  fill('#4f7a3a');
  rect(x, y, size, size);
  drawAtmosphere(a, x, y, size, size, { x: 0, y: 0, zoom: 0.2 });
}

// the atmosphere box's preview (and New world's): a little scene of its own far off the map, drawn
// and lit by the game's own code every frame, like the light preview (lighteditor.js), with everything
// the box sets on it: the world's hour and sky, its weather falling outside, lightning, the look's
// light, air, fog and colour. it's outside, inside (a room with windows and a lamp) or underground (a
// stone passage lit by sconces), the map's place unless the picker under it says another. you can play
// with it:
//   click in it      whoever's standing there walks to that spot, with their own light in the dark
//   the day bar      under it, the sky through the world's day. drag along it to see another hour
//                    (just in the preview), right click to go back to the world's clock
//   Lightning        strikes now, to see it through the windows or over the ground
// each scene is made of tiles and objects by name, and leaves out any that aren't loaded. outside, the
// ground is the world's (Sun and sky > Outside) when you can walk on it
const ATMOSPHERE_PREVIEW = {
  // its little world's top left tile, far off any map and the light preview's, and its size
  col: 200000,
  row: 100000,
  cols: 26,
  rows: 26,
  // the box's side column, px, and its zoom (the map's normal one)
  sideWidth: 340,
  zoom: 1,
  // the most weather particles it keeps, so 500% rain stays cheap, and how fast someone walks, px/s
  most: 1500,
  walk: 110,
  // the picker's words
  scenes: { place: "this map's place", outside: 'outside', inside: 'inside', underground: 'underground' },
  // each scene, in tiles from its middle: ground is the first of those tiles there is, then each of
  // tiles fills cols x rows with the first of its names there is, then objects (their top left tile)
  // and where someone stands
  outside: {
    ground: ['grass', 'dirt'],
    tiles: [{ names: ['dirt', 'sand'], cols: [-1, 0], rows: [-13, 13] }],
    objects: [
      { type: 'house', col: -8, row: -7 },
      { type: 'tree', col: 2, row: -5 },
      { type: 'street-lamp', col: 1, row: 0 },
    ],
    person: { col: -1, row: 2 },
  },
  inside: {
    ground: ['lodge-floor', 'planks', 'dirt'],
    tiles: [
      { names: ['log-wall', 'castle-wall', 'wall'], cols: [-13, 13], rows: [-5, -3] },
      { names: ['wall'], cols: [-13, 13], rows: [-13, -6] },
      { names: ['wall'], cols: [-13, -6], rows: [-13, 13] },
      { names: ['wall'], cols: [6, 13], rows: [-13, 13] },
    ],
    objects: [
      { type: 'lodge-rug', col: -2, row: 0 },
      { type: 'lodge-window', col: -4, row: -3 },
      { type: 'lodge-window', col: 1, row: -3 },
      { type: 'floor-lamp', col: 4, row: -2 },
      { type: 'armchair', col: -5, row: 1 },
    ],
    person: { col: 1, row: 2 },
  },
  underground: {
    ground: ['dirt', 'flagstones'],
    tiles: [
      { names: ['castle-wall', 'wall'], cols: [-13, 13], rows: [-5, -3] },
      { names: ['wall'], cols: [-13, 13], rows: [-13, -6] },
      { names: ['wall'], cols: [-13, -4], rows: [-13, 13] },
      { names: ['wall'], cols: [4, 13], rows: [-13, 13] },
    ],
    objects: [
      { type: 'sconce', col: -3, row: -3 },
      { type: 'sconce', col: 1, row: -3 },
      { type: 'pillar', col: -3, row: 2 },
      { type: 'crystal', col: 2, row: 3 },
    ],
    person: { col: 0, row: 1 },
  },
};

// the box's side column: the preview, the day bar under it, then the scene picker and Lightning.
// what is { look, world, place }: getters for the look and world drafts, and the map's place
function atmospherePreviewSide(x, y, w, h, what) {
  const preview = new AtmospherePreview({ x, y, w, h: h - 54, ...what });
  const clock = new PreviewClock({ x, y: y + h - 50, w, h: 18, world: what.world });
  const scene = new Picker({
    x, y: y + h - 26, w: w - 96, h: 24,
    choices: Object.keys(ATMOSPHERE_PREVIEW.scenes),
    value: AtmosphereEditor.scene,
    label: (key) => `Scene: ${ATMOSPHERE_PREVIEW.scenes[key]}`,
    onChange: (key) => { AtmosphereEditor.scene = key; },
  });
  const strike = new Button({ x: x + w - 90, y: y + h - 26, w: 90, h: 24, label: 'Lightning', style: 'editor', onClick: () => { preview.flash = 1; } });
  return [preview, clock, scene, strike];
}

// the preview's day bar: the world's sky at every hour across it (skyView() in worlds.js), the sun or
// moon where the preview's hour is, and that hour. dragging along it holds the preview at another hour
// (AtmosphereEditor.previewHour), right click goes back to the world's clock
class PreviewClock extends UIElement {
  constructor(options) {
    super(options);
    this.world = options.world;
  }

  update(hovered) {
    this.hovered = hovered;
    if (hovered && Input.buttonsPressed.has('right')) AtmosphereEditor.previewHour = null;
    if (hovered && Input.buttonsPressed.has('left')) this.dragging = true;
    if (!Input.buttonsHeld.has('left')) this.dragging = false;
    if (this.dragging) AtmosphereEditor.previewHour = Math.round(constrain(((Input.mouse.x - this.x) / this.w) * 24, 0, 23.75) * 4) / 4;
  }

  draw() {
    const { x, y, w, h } = this;
    const world = this.world();
    const hour = AtmosphereEditor.previewHour ?? worldHour(world);
    noStroke();
    const steps = 48;
    for (let i = 0; i < steps; i++) {
      const sky = skyView(world, ((i + 0.5) / steps) * 24);
      fill(sky.top.map((c) => Math.round(c * 255)));
      rect(x + (i / steps) * w, y, w / steps + 1, h);
    }
    // the sun by day, the moon by night, where the preview's hour is
    const at = x + (hour / 24) * w;
    const day = skyView(world, hour).night < 0.5;
    fill(day ? '#ffe9a0' : '#e8ecff');
    stroke(0, 0, 0, 150);
    strokeWeight(1);
    circle(at, y + h / 2, h - 6);
    noStroke();
    setText(10, BOLD, at > x + w / 2 ? RIGHT : LEFT, CENTER);
    fill(0, 0, 0, 160);
    const words = `${formatHour(hour)}${AtmosphereEditor.previewHour === null ? '' : '  right click for the clock'}`;
    const tx = at > x + w / 2 ? at - h : at + h;
    rect(at > x + w / 2 ? tx - textWidth(words) - 4 : tx - 4, y + 2, textWidth(words) + 8, h - 4, 2);
    fill(255);
    text(words, tx, y + h / 2);
    noFill();
    stroke(EDITOR_COLOURS.edge); // editor.js
    rect(x + 0.5, y + 0.5, w - 1, h - 1, 3);
  }
}

class AtmospherePreview extends UIElement {
  constructor(options) {
    super(options);
    // getters for what to show (atmospherePreviewSide())
    this.lookOf = options.look;
    this.worldOf = options.world;
    this.placeOf = options.place;
    // its own particles (air and weather), lightning (0 to 1), each scene's little map by name, the
    // scene last shown, its picture, someone standing there and where they're walking to (world px, or
    // null), the camera last drawn with, and what went wrong drawing it, if anything did
    this.system = new ParticleSystem(); // particles.js
    this.flash = 0;
    this.maps = {};
    this.shown = null;
    this.g = null;
    this.person = null;
    this.target = null;
    this.camera = null;
    this.problem = null;
  }

  // 'outside', 'inside' or 'underground'
  scene() {
    const pick = AtmosphereEditor.scene;
    return PLACES[pick] ? pick : this.placeOf();
  }

  // the look as the scene's place shows it, like lookOf() does a map's (atmosphere.js)
  settings() {
    const look = this.lookOf();
    const place = this.scene();
    return { ...look, lightSun: PLACES[place].sky ? look.lightSun : 0, flashColour: this.worldOf().flashColour, place };
  }

  // the middle of the little world, world px
  middle() {
    const P = ATMOSPHERE_PREVIEW;
    return { x: (P.col + P.cols / 2) * TILE, y: (P.row + P.rows / 2) * TILE };
  }

  // a scene's little map, made the first time it's shown (on each ground)
  mapFor(name) {
    const own = this.worldOf().ground;
    const ground = name === 'outside' && TILE_TYPES[own] && !TILE_TYPES[own].solid ? own : null;
    const key = `${name} ${ground}`;
    if (this.maps[key]) return this.maps[key];
    const P = ATMOSPHERE_PREVIEW;
    const scene = P[name];
    const first = (names) => names.find((n) => TILE_TYPES[n]) ?? null;
    const map = new TileMap(P.col, P.row, P.cols, P.rows, ground ?? first(scene.ground)); // tilemap.js
    const midCol = P.col + P.cols / 2;
    const midRow = P.row + P.rows / 2;
    for (const { names, cols, rows } of scene.tiles) {
      const tile = first(names);
      if (!tile) continue;
      for (let row = Math.max(rows[0], -P.rows / 2); row <= Math.min(rows[1], P.rows / 2 - 1); row++) {
        for (let col = Math.max(cols[0], -P.cols / 2); col <= Math.min(cols[1], P.cols / 2 - 1); col++) map.set(midCol + col, midRow + row, tile);
      }
    }
    map.objects = scene.objects.filter(({ type }) => OBJECT_TYPES[type]).map(({ type, col, row }, i) => ({ type, col: midCol + col, row: midRow + row, id: `atmosphere-preview-${i}` }));
    map.particles = this.system;
    map.place = name;
    this.maps[key] = map;
    return map;
  }

  // the camera on the scene, w x h px
  cameraFor(w, h) {
    const mid = this.middle();
    return new PreviewCamera(mid.x, mid.y, ATMOSPHERE_PREVIEW.zoom, w, h); // lighteditor.js
  }

  update(hovered) {
    this.hovered = hovered;
    const dt = Math.min(deltaTime / 1000, MAX_DT); // config.js
    const name = this.scene();
    const map = this.mapFor(name);
    const world = this.worldOf();
    const a = this.settings();
    if (this.shown !== name) {
      this.shown = name;
      this.system.clear();
      this.target = null;
      this.person = null;
    }
    this.person ??= this.newPerson(name);
    // clicking somewhere sends them walking there, if it isn't a wall
    if (hovered && Input.buttonsPressed.has('left') && this.camera) {
      const at = this.camera.toWorld(Input.mouse.x - this.x, Input.mouse.y - this.y);
      if (!map.get(map.colAt(at.x), map.rowAt(at.y))?.solid) this.target = at;
    }
    this.walk(dt);
    const view = this.cameraFor(this.w, this.h).view();
    // what's in the air, and the world's weather outside, from all over it like ParticleEmitters
    if (this.system.list.length < ATMOSPHERE_PREVIEW.most) {
      const tiles = ((view.right - view.left) * (view.bottom - view.top)) / (TILE * TILE);
      const across = (names, amount) => {
        for (const n of names ?? []) {
          const e = PARTICLE_EFFECTS[n];
          if (!e) continue;
          for (let i = burstsIn((e.rate * tiles * amount) / 100, dt); i > 0; i--) this.system.burst(e, randomBetween(view.left, view.right), randomBetween(view.top, view.bottom + e.startHeight + e.jumpHeight));
        }
      };
      across(a.particles, a.particleAmount);
      if (PLACES[name].weather) across(world.weather, world.weatherAmount * weatherShare(world));
    }
    this.system.update(dt, map);
    // the world's lightning, near and far like the map's (Atmosphere.flashes()), wherever it's heard
    this.flash = Math.max(0, this.flash - dt * ATMOSPHERE_FLASH.fade);
    if (PLACES[name].hear > 0 && world.flashes > 0 && randomBetween(0, 1) < (world.flashes / 60) * dt) this.flash = 1 - randomBetween(0, 1) * (1 - ATMOSPHERE_FLASH.far.bright);
  }

  // someone standing where the scene says
  newPerson(name) {
    const mid = this.middle();
    const spot = ATMOSPHERE_PREVIEW[name].person;
    const person = new Character(0, 0, PLAYER); // character.js, config.js
    person.x = mid.x + (spot.col + 0.5) * TILE;
    person.y = mid.y + spot.row * TILE - person.h / 2;
    return person;
  }

  // a step towards where they were sent, facing that way, kept off walls
  walk(dt) {
    const p = this.person;
    if (!this.target) return;
    const feet = { x: p.x, y: p.y + p.h / 2 };
    const dx = this.target.x - feet.x;
    const dy = this.target.y - feet.y;
    const far = Math.hypot(dx, dy);
    if (far < 2) {
      this.target = null;
      return;
    }
    const step = Math.min(far, ATMOSPHERE_PREVIEW.walk * dt);
    const map = this.mapFor(this.shown);
    const nx = feet.x + (dx / far) * step;
    const ny = feet.y + (dy / far) * step;
    if (map.get(map.colAt(nx), map.rowAt(ny))?.solid) {
      this.target = null;
      return;
    }
    p.x = nx;
    p.y = ny - p.h / 2;
    p.facing = directionFromAngle(Math.atan2(dy, dx)); // character.js
  }

  draw() {
    const { x, y, w, h } = this;
    try {
      const caption = this.render(Math.round(w), Math.round(h));
      drawCrisp(this.g.elt, 0, 0, this.g.width, this.g.height, x, y, w, h); // palette.js
      // what it is, bottom left, dark behind so it reads on snow or in the dark
      setText(11, BOLD, LEFT, CENTER);
      noStroke();
      fill(0, 0, 0, 150);
      rect(x + 6, y + h - 24, textWidth(caption) + 12, 18, 3);
      fill(255, 255, 255, 220);
      text(caption, x + 12, y + h - 15);
      if (this.hovered && !this.target) {
        setText(10, BOLD, RIGHT, CENTER);
        fill(0, 0, 0, 150);
        rect(x + w - textWidth('click to walk') - 18, y + 6, textWidth('click to walk') + 12, 16, 3);
        fill(255, 255, 255, 200);
        text('click to walk', x + w - 12, y + 14);
      }
    } catch (err) {
      // never let the preview break the box
      if (this.problem === null) console.warn(`The atmosphere preview couldn't draw: ${err.stack ?? err}`);
      this.problem = err;
      noStroke();
      fill(WORLD_COLOURS.outside); // world.js
      rect(x, y, w, h);
      fill(EDITOR_COLOURS.dimText); // editor.js
      setText(11, BOLD, CENTER, CENTER);
      text("The preview couldn't draw this", x + w / 2, y + h / 2);
    }
    noFill();
    stroke(EDITOR_COLOURS.edge);
    strokeWeight(1);
    rect(x + 0.5, y + 0.5, w - 1, h - 1, 3);
  }

  // draws the scene into this.g, w x h px, in the order the game draws a map (sketch.js), and gives
  // back its caption
  render(w, h) {
    const a = this.settings();
    const name = this.shown ?? this.scene();
    const map = this.mapFor(name);
    const camera = this.cameraFor(w, h);
    this.camera = camera;
    const view = camera.view();
    this.person ??= this.newPerson(name);
    const world = this.worldOf();
    // its world, so the sun and windows go by it, at the hour picked on the day bar or its clock now
    map.worldDraft = world;
    const hour = AtmosphereEditor.previewHour ?? worldHour(world);
    const lit = !Lighting.broken;

    if (this.g?.width !== w || this.g?.height !== h) {
      this.g?.remove();
      this.g = previewGraphics(w, h); // lighteditor.js
    }
    // the light map uses the game's canvases after the game's own is on screen, and puts back what
    // the dev info panel, night lights and the map's lightning go by
    const keep = { darkness: Lighting.darkness, stats: Lighting.stats, frameWorld: Lighting.frameWorld, flash: Atmosphere.flash };
    drawingInto(this.g, () => {
      push();
      background(WORLD_COLOURS.outside);
      camera.begin();
      map.drawTiles(camera);
      this.system.drawFloor(view, map);
      const things = [{ y: this.person.y + this.person.h / 2, draw: () => this.person.draw() }];
      for (const obj of map.objects) {
        const type = OBJECT_TYPES[obj.type];
        if (type.standing) things.push({ y: (obj.row + type.height) * TILE, draw: () => map.drawObject(obj, view) });
        else map.drawObject(obj, view);
      }
      things.sort((p, q) => p.y - q.y);
      this.system.drawFlyingWith(things, view);
      let f = null;
      if (lit) {
        Atmosphere.flash = this.flash;
        try {
          f = Lighting.build(camera, map, a, { lights: [], characters: [this.person], hour });
          Lighting.compose(f, false);
        } finally {
          Object.assign(Lighting, { darkness: keep.darkness, stats: keep.stats, frameWorld: keep.frameWorld });
          Atmosphere.flash = keep.flash;
        }
      }
      drawAtmosphere({ ...a, skyNow: PLACES[name].sky ? skyInTheAir(a, world, hour) : null }, 0, 0, w, h, camera, this.flash);
      if (f) Lighting.drawGlow(f);
      camera.end();
      pop();
    });
    return `${PLACES[name].say} at ${formatHour(hour)}`;
  }
}

// every atmosphere loads once at the start, before the maps that name them (datafiles.js). the
// patterns they use get worked out then too (up to about 30 ms each), rather than in the middle of
// playing
DataFiles.register('atmosphere', {
  define: defineAtmosphere,
  loaded: () => Object.values(ATMOSPHERES).forEach((a) => [a.fogPattern, a.overlayPattern].forEach(atmosphereField)),
  names: () => Object.keys(ATMOSPHERES),
  toData: (name) => typeToData(ATMOSPHERES[name], ATMOSPHERE_DEFAULTS), // utils.js
});
