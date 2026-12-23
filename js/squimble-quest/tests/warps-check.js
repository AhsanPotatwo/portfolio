// checks who follows the player through a warp, and warps bigger than a tile (warps.js). run it with
// node js/squimble-quest/tests/warps-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

// just enough of the game for warps.js: two maps, a player and some enemies
const outside = { warps: [] };
const hut = { warps: [{ name: 'exit', col: 0, row: 3, cols: 1, rows: 1 }], isSolid: () => false, characters: { enemies: [] }, warp(name) { return this.warps.find((w) => w.name === name); } };
const game = load(['warps.js'], {
  TILE: 32,
  getMap: (name) => ({ outside, hut })[name],
  feetBelowCentre: () => 0,
  Interact: {},
});

const player = {};
// standing in the middle of the door's tile
const enemy = (settings = {}) => ({
  chasing: player,
  speed: 100,
  x: 16,
  y: 16,
  followsThroughWarps: true,
  type: { doorOpenTime: 1 },
  placeFeetOnTile(col, row) { Object.assign(this, { col, row }); },
  ...settings,
});
const door = { col: 0, row: 0, cols: 1, rows: 1, to: 'hut', toWarp: 'exit', activate: 'interact', enemies: true };
const hole = { ...door, activate: 'step' };

// the rules
assert(game.canFollow(enemy(), door), 'follows through a door');
assert(!game.canFollow(enemy(), { ...door, enemies: false }), 'not through a warp that keeps enemies out');
assert(!game.canFollow(enemy({ followsThroughWarps: false }), door), 'not if it stays behind');
assert(!game.canFollow(enemy({ type: { doorOpenTime: null } }), door), "not through a door it can't open");
assert(game.canFollow(enemy({ type: { doorOpenTime: null } }), hole), "but through a step warp even if it can't open doors");

// going through to another map: only the ones that can follow leave, and they come out at the other end
const grunt = enemy();
const stays = enemy({ followsThroughWarps: false });
const idle = enemy({ chasing: null });
game.enemies = [grunt, stays, idle];
game.worldMap = outside;
game.Warps.sendFollowers(door, player);
assert.deepStrictEqual([...game.Warps.followers], [grunt], 'only the chaser that can follow is on its way');
assert.deepStrictEqual([...game.enemies], [stays, idle], 'and it left the map it was on');
assert.strictEqual(grunt.following.time, 1, 'already at the warp, so just 1 s to open the door');

// the player is in the hut now
game.worldMap = hut;
game.enemies = [];
game.Warps.update(1.1);
assert.deepStrictEqual([...game.enemies], [grunt], 'it comes out in the hut');
assert.deepStrictEqual([grunt.col, grunt.row], [0, 3], 'on the warp it leads to');
assert.strictEqual(grunt.following, null, "and isn't following any more");

// ---------- bigger than a tile ----------

const path = { name: 'path', col: 10, row: 5, cols: 1, rows: 3, to: 'hut', toWarp: 'exit', activate: 'step' };
const open = { isSolid: () => false };
const spot = (warp, along, map = open) => ({ ...game.arriveOn(warp, map, along) });
const from = (row) => game.alongWarp(path, 10.1 * 32, (row + 0.5) * 32);
assert.deepStrictEqual([5, 6, 7].map((row) => spot({ ...path, col: 0, row: 0 }, from(row)).row), [0, 1, 2], 'the same size: the same tile along');
assert.deepStrictEqual(spot({ ...path, col: 0, row: 0 }, from(6)).col, 0, 'and square on it');
assert.deepStrictEqual([5, 6, 7].map((row) => spot({ ...path, row: 0, rows: 1 }, from(row)).row), [0, 0, 0], 'onto a single tile: its middle');
assert.strictEqual(spot({ ...path, row: 0, rows: 2 }, { x: 0.5, y: 0.5 }).row, 0.5, 'from a single tile onto two: between them');
assert.strictEqual(spot({ ...path, row: 0, rows: 4 }, { x: 0.5, y: 1 }).row, 3, 'never off the end');
assert.strictEqual(spot(path, from(5), { isSolid: (col, row) => row < 7 }).row, 7, 'the closest free tile if that one is solid');
assert.strictEqual(spot(path, from(5), { isSolid: () => true }).row, 5, 'where it was if none are free');

// stepping on: once from outside, not for every tile of it
const used = [];
game.Warps.use = (warp) => used.push(warp.name);
const covers = (warp, col, row) => col >= warp.col && col < warp.col + warp.cols && row >= warp.row && row < warp.row + warp.rows;
const field = { warpAt: (col, row) => (covers(path, col, row) ? path : null), colAt: (x) => Math.floor(x / 32), rowAt: (y) => Math.floor(y / 32), warps: [path] };
const walker = { settings: {} };
const step = (col, row) => { Object.assign(walker, { x: (col + 0.5) * 32, y: (row + 0.5) * 32 }); game.Warps.checkStep(walker, field); };
Object.assign(walker, { x: 10.5 * 32, y: 5.5 * 32 });
game.Warps.arrived(walker, field);
step(10, 6);
step(10, 7);
assert.deepStrictEqual(used, [], 'walking about on the one you arrived on does nothing');
step(9, 7);
step(10, 7);
step(10, 6);
assert.deepStrictEqual(used, ['path'], 'stepping off and back on sets it off once');

// E reaches it from beside any of its tiles
path.activate = 'interact';
for (const row of [5, 6, 7]) {
  Object.assign(walker, { x: 9.5 * 32, y: (row + 0.5) * 32 });
  assert.strictEqual(game.Warps.inReach(walker, field), path, `in reach beside row ${row}`);
}
Object.assign(walker, { x: 9.5 * 32, y: 9.5 * 32 });
assert.strictEqual(game.Warps.inReach(walker, field), null, 'and not from further off');
