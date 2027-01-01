// checks spikes (damagePerStep on an object, objects.js) hurt whoever steps onto them whatever ground
// they're on, without being ground themselves: the tile under them is still the tile, for blending and
// footsteps, and that a roll jumps over them and lava. run it with
// node js/squimble-quest/tests/spikes-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting } = require('./load');

const TILE_TYPES = {
  grass: { name: 'grass', solid: false, speed: 1, damagePerStep: 0, damagePerSecond: 0, stepSounds: ['grass-step'] },
  lava: { name: 'lava', solid: false, speed: 0.7, damagePerStep: 0, damagePerSecond: 25 },
  nettles: { name: 'nettles', solid: false, speed: 1, damagePerStep: 2, damagePerSecond: 0 },
};
const OBJECT_TYPES = {
  spikes: { name: 'spikes', width: 1, height: 1, solid: false, damagePerStep: 15 },
  rug: { name: 'rug', width: 1, height: 1, solid: false, damagePerStep: 0 },
};
const { TileMap, Character, PLAYER, ROLL, TILE } = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {}, SoundBlocks: { carried: () => [] }, SOUNDS: {}, Particles: { burst() {} }, TILE_TYPES, OBJECT_TYPES,
}, ['tilemap.js']);

const map = new TileMap(0, 0, 12, 6, 'grass');
map.set(8, 2, 'nettles');
for (const [type, col] of [['spikes', 4], ['spikes', 5], ['rug', 6], ['spikes', 8]]) map.objects.push({ type, col, row: 2 });
map.updateSolidCells();

assert.strictEqual(map.get(4, 2), TILE_TYPES.grass, 'the ground under spikes is still its own tile');
assert.strictEqual(map.footing(4, 2).damagePerStep, 15, 'but hurts to step on');
assert.strictEqual(map.footing(4, 2).stepSounds[0], 'grass-step', 'and is grass in every other way');
assert.strictEqual(map.footing(8, 2).damagePerStep, 17, "on top of the ground's own");
assert.strictEqual(map.footing(6, 2), TILE_TYPES.grass, 'nothing blunt changes it');
assert.strictEqual(map.footing(-1, 2), null, 'off the map is still nothing');
assert(!map.isSolid(4, 2) && !map.blocksFeet(4, 2), 'spikes can be walked on');

// walking right from col 2 to col 7 crosses two of them: hurt once each, not every frame
const who = Object.assign(new Character(2.5 * TILE, 0, PLAYER), { hitParticles: null });
who.placeFeetOnTile(2, 2);
let hurt = 0;
who.hurt = (damage) => { hurt += damage; };
const world = { map, characters: [who], players: [who], enemies: [], arrows: [] };
for (let t = 0; t < 3 && who.x < 7.5 * TILE; t += 1 / 60) who.update({ move: { x: 1, y: 0 }, aim: null, attack: false }, 1 / 60, world);
assert(who.x >= 7.5 * TILE, 'it got across');
assert.strictEqual(hurt, 30, 'hurt once a tile');

map.removeObjectsAt(4, 2);
assert.strictEqual(map.footing(4, 2), TILE_TYPES.grass, 'rubbed out, the ground is safe again');
assert.strictEqual(map.footing(5, 2).damagePerStep, 15, 'and the ones beside it are still there');

// a roll's a jump: what it goes over doesn't count, only what it lands on
map.updateSolidCells();
const leap = (from, controls = {}, land = 1) => {
  const c = Object.assign(new Character(0, 0, PLAYER), { hitParticles: null });
  c.placeFeetOnTile(from, 4);
  c.took = 0;
  c.hurt = (damage) => { c.took += damage; };
  const world = { map, characters: [c], players: [c], enemies: [], arrows: [] };
  const step = (more) => c.update({ move: { x: 0, y: 0 }, aim: null, attack: false, ...more }, 1 / 60, world);
  step();
  step({ move: { x: 1, y: 0 }, roll: true });
  while (c.roll) {
    c.inAir = c.took;
    step(controls);
  }
  for (let i = 0; i < land; i++) step();
  return c;
};
for (let col = 2; col < 5; col++) map.set(col, 4, 'lava');
const over = leap(1);
assert(map.colAt(over.x) >= 5 && over.took === 0, `over lava unhurt, took ${over.took}`);
assert(Math.abs(over.x - 1.5 * TILE - ROLL.distance) < 12, 'and as far as on grass');
assert(leap(1, { attack: true }).took === 0, "attacking doesn't drop it in");
map.set(5, 4, 'lava');
// long enough for the first beat of it (HARM in config.js)
const short = leap(0, {}, 12);
assert(short.inAir === 0 && short.took > 0, 'landing in it hurts');
for (let col = 2; col < 6; col++) map.set(col, 4, 'grass');
for (let col = 2; col < 5; col++) map.objects.push({ type: 'spikes', col, row: 4 });
map.updateSolidCells();
assert(leap(1).took === 0, 'over spikes unhurt');
assert.strictEqual(leap(0).took, 15, 'landing on them hurts once');
