// checks what fire can catch (TileMap.fuelAt()), with the real tile and object files: wood, carpet, wheat
// and rugs, but not grass, and wheat only where it is: once it's gone the ground's just grass. green
// plants don't catch off a fire on them, and wheat does (plants-check.js). run it with
// node js/squimble-quest/tests/fuel-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, assetFolder } = require('./load');

const plain = { width: 1, height: 1, solid: false, damagePerStep: 0, fuel: 0 };
const TILE_TYPES = Object.fromEntries(assetFolder('tiles').map(([name, data]) => [name, { name, fuel: 4, ...data }]));
const OBJECT_TYPES = Object.fromEntries(assetFolder('objects').map(([name, data]) => [name, { name, ...plain, ...data }]));
const { TileMap } = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {}, SoundBlocks: { carried: () => [] }, SOUNDS: {}, TILE_TYPES, OBJECT_TYPES,
}, ['tilemap.js']);

const mapOf = (tile) => new TileMap(-3, -3, 12, 12, tile);
for (const name of ['grass', 'lawn', 'dirt', 'sand', 'cobble', 'water']) assert.strictEqual(mapOf(name).fuelAt(0, 0), 0, `${name} doesn't catch`);
for (const name of ['planks', 'boardwalk', 'lodge-floor', 'theatre-carpet']) assert(mapOf(name).fuelAt(0, 0) > 0, `${name} does`);

const map = mapOf('grass');
map.addObject('wild-wheat', 0, 0);
map.addObject('tall-grass', 1, 0);
map.addObject('rug', 3, 3);
assert(map.fuelAt(0, 0) > 0, 'wheat catches on grass');
assert.strictEqual(map.fuelAt(1, 0), 0, 'the tall grass next to it does not');
assert(map.fuelAt(4, 4) > 0 && map.fuelAt(5, 4) === 0, 'a rug catches all over and no further');
assert(!map.isSolid(0, 0) && !map.blocksFeet(4, 4), 'and none of it blocks the way');
map.removeObjectsAt(0, 0);
assert.strictEqual(map.fuelAt(0, 0), 0, 'rubbed out, it is only grass');
assert.strictEqual(map.fuelAt(99, 99), 0, 'nothing off the map catches');
const pond = mapOf('water');
pond.addObject('wild-wheat', 0, 0);
assert.strictEqual(pond.fuelAt(0, 0), 0, 'nor in water');
