// checks that what's in front of someone never moves with them (Steady in sketch.js), or it ripples in their shape: others
// whose feet are lower, an npc as much as an enemy, and health bars, but not whoever's behind. run it with
// node js/squimble-quest/tests/steady-check.js
// no output means it all passed
const assert = require('assert');
const vm = require('vm');
const { load } = require('./load');

const none = () => {};
const ctx = { setTransform: none, beginPath: none, rect: none, clip: none, fillRect: none, drawImage: none };
const game = load(['config.js', 'utils.js', 'sketch.js'], {
  p5: { prototype: {} }, drawingContext: ctx, push: none, pop: none, drawDazed: none, Remains: { list: [] }, Plants: { treeOpening: () => null }, Teleport: { busy: () => false }, MagicDoor: { busy: () => false },
});

let drawn = [];
const someone = (name, x, y, hurt = false) => ({
  name, x, y, h: 20, maxHealth: 10, trailHealth: hurt ? 5 : 10, swinging: () => null, drawnReach: () => 60,
  drawBehind: none, drawBody: () => drawn.push(name), drawHeld: none, drawHealthBar: () => drawn.push(`${name}'s bar`),
});
const you = someone('you', 100, 100);
vm.runInContext('worldMap = { drops: [], wallsInFront: () => [] }; npcs = []', game);
const { Steady } = game;
const coverOf = (...others) => {
  drawn = [];
  const spot = { c: you, left: 40, top: 40, size: 60, row: 0 };
  Steady.drawCover(spot, [], Steady.loose([you, ...others], [], null), {});
  return [spot.covered, drawn.join()];
};
assert.deepStrictEqual(coverOf(), [false, '']);
assert.deepStrictEqual(coverOf(someone('in front', 110, 112)), [true, 'in front']);
assert.deepStrictEqual(coverOf(someone('level', 110, 100)), [true, 'level']);
assert.deepStrictEqual(coverOf(someone('far off', 400, 112)), [false, '']);
assert.deepStrictEqual(coverOf(someone('behind', 110, 90, true)), [true, "behind's bar"]);
