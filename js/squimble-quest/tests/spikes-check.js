// checks spikes (damagePerStep on an object, objects.js) hurt whoever steps onto them whatever ground
// they're on, without being ground themselves: the tile under them is still the tile, for blending and
// footsteps. run it with
// node js/squimble-quest/tests/spikes-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting } = require('./load');

const TILE_TYPES = {
  grass: { name: 'grass', solid: false, speed: 1, damagePerStep: 0, damagePerSecond: 0, stepSounds: ['grass-step'] },
  nettles: { name: 'nettles', solid: false, speed: 1, damagePerStep: 2, damagePerSecond: 0 },
};
const OBJECT_TYPES = {
  spikes: { name: 'spikes', width: 1, height: 1, solid: false, damagePerStep: 15 },
  rug: { name: 'rug', width: 1, height: 1, solid: false, damagePerStep: 0 },
};
const { TileMap, Character, PLAYER, TILE } = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {}, SoundBlocks: { carried: () => [] }, SOUNDS: {}, TILE_TYPES, OBJECT_TYPES,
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
