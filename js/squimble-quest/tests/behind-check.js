// checks what counts as in front of someone for their outline (thingsInFront() in behind.js). run it with
// node js/squimble-quest/tests/behind-check.js. no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const game = load(['config.js', 'behind.js']);
const { TILE, BEHIND } = game;
// someone 64 px square with their feet at 100, and the room behindBox() leaves round them
const box = { x0: -32 - TILE / 2, y0: 36 - TILE / 2, x1: 32 + TILE / 2, y1: 100 + TILE / 2 };
const wall = { x0: -100, y0: 80, x1: 100, y1: 200, foot: 200 };
const map = { wallsInFront: (b, feet) => (wall.foot > feet && b.x0 < wall.x1 && b.x1 > wall.x0 && b.y0 < wall.y1 && b.y1 > wall.y0 ? [wall] : []) };
const none = { wallsInFront: () => [] };
const crate = (x0, foot) => ({ o: 'crate', foot, box: { x0, y0: foot - 60, x1: x0 + 60, y1: foot } });
const objects = (...boxes) => game.thingsInFront(box, 100, boxes, none).objects.length;

assert.strictEqual(objects(crate(-30, 120)), 1, 'a crate further forward hides them');
assert.strictEqual(objects(crate(-30, 100)), 1, "a crate level with them is drawn over them, so it does too");
assert.strictEqual(objects(crate(-30, 90)), 0, "a crate behind them doesn't");
assert.strictEqual(objects(crate(32 - BEHIND.least + 1, 120)), 0, "one they're only brushing past doesn't");
assert.strictEqual(objects(crate(200, 120)), 0, "one off to the side doesn't");
assert.strictEqual(game.thingsInFront(box, 100, [], map).walls.length, 1, 'a wall in front hides them');
assert.strictEqual(game.thingsInFront(box, 210, [], map).walls.length, 0, "a wall behind them doesn't");
