// checks that what's worked out from a map's tiles is kept till one changes, and no longer (TileMap.stamp in
// tilemap.js): every way of changing tiles counts, painting the same tile again doesn't, a changed kind of object is
// noticed, and only the ground round a changed tile is painted again (TileCache.changedBox()). run it with
// node js/squimble-quest/tests/stamp-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const game = load(['utils.js', 'tiles.js', 'tilemap.js', 'edittools.js'], {
  DataFiles: { register: () => {} }, UIElement: class {}, SoundBlocks: { carried: () => [] }, Cliffs: { looks: () => '' },
  ENEMY_TYPES: {}, NPC_TYPES: {}, TILE: 32, OBJECT_TYPES: { bush: { width: 1, height: 1, plant: {} } },
  Editor: { active: true, changes: 0, selected: { kind: 'tile', name: 'b' } }, frameCount: 1,
});
const { TileMap, TILE_TYPES, OBJECT_TYPES, TileCache, EditTools, Editor } = game;
for (const name of ['a', 'b']) TILE_TYPES[name] = { name };
const map = new TileMap(0, 0, 40, 40, 'a');

const counts = (what, change, wanted = true) => {
  const was = map.stamp;
  const kept = map.forFrame('test');
  change();
  assert.strictEqual(map.stamp > was, wanted, `${what} ${wanted ? 'counts' : "doesn't count"}`);
  assert.strictEqual(map.forFrame('test') !== kept, wanted, `${what}: what was kept is ${wanted ? 'let go' : 'still there'}`);
};
counts('nothing', () => {}, false);
counts('a tile', () => map.set(5, 5, 'b'));
counts('the same tile again', () => map.set(5, 5, 'b'), false);
counts('one off the map', () => map.set(-5, 5, 'b'), false);
counts('filling', () => EditTools.fill(map, 0, 0, 'b'));
assert(map.tiles.every((name) => name === 'b'), 'the fill went everywhere');
counts('resizing', () => map.resize(0, 0, 41, 40));
counts('an open box', () => Editor.changes++);

// a plant that's been given a light is one of the built objects the next frame
map.objects = [{ type: 'bush', col: 1, row: 1 }];
assert.strictEqual(map.builtObjects().length, 0);
OBJECT_TYPES.bush.light = 'lamp';
Editor.changes++;
game.frameCount++;
assert.strictEqual(map.builtObjects().length, 1, "a kind of object that's changed is noticed");

const chunk = { col: 0, row: 0, names: [] };
TileCache.readNames(map, chunk, chunk.names);
map.set(10, 3, 'a');
const { left, right, top, bottom } = TileCache.changedBox(chunk, TileCache.readNames(map, chunk, []));
assert.deepStrictEqual([left, right, top, bottom], [8, 12, 1, 5], 'two tiles round the one that changed');
map.set(17, 0, 'a');
assert.strictEqual(TileCache.changedBox(chunk, TileCache.readNames(map, chunk, [])).right, 15, "none of it off the chunk's edge");
