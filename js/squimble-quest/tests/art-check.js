// checks the picture maths in art.js: which row a facing picks with 4 and 8 directions, which frame a
// time picks for sheets that loop and ones that stop on their last frame, and how long one plays,
// and that squashing one only takes out or doubles whole lines of px.
// run it with node js/squimble-quest/tests/art-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const { artRow, artFrame, artLength, squashedFrame } = load(['art.js']);

const down = { x: 0, y: 1 };
const up = { x: 0, y: -1 };
const left = { x: -1, y: 0 };
const right = { x: 1, y: 0 };
const downLeft = { x: -1, y: 1 };
const upRight = { x: 1, y: -1 };

// rows: down, left, right, up
const four = { directions: 4 };
assert.deepStrictEqual([down, left, right, up].map((f) => artRow(four, f)), [0, 1, 2, 3], '4 directions in order');
assert.deepStrictEqual([downLeft, upRight].map((f) => artRow(four, f)), [1, 2], 'diagonals use left and right');
// rows: clockwise from down
const eight = { directions: 8 };
const clockwise = [down, downLeft, left, { x: -1, y: -1 }, up, upRight, right, { x: 1, y: 1 }];
assert.deepStrictEqual(clockwise.map((f) => artRow(eight, f)), [0, 1, 2, 3, 4, 5, 6, 7], '8 directions clockwise from down');
assert.strictEqual(artRow({ directions: 1 }, left), 0, 'one direction is always row 0');
assert.strictEqual(artRow(four, null), 0, 'no facing is facing down');

const looping = { frames: 4, fps: 10, loop: true };
assert.deepStrictEqual([0, 0.05, 0.1, 0.35, 0.4, 0.45].map((t) => artFrame(looping, t)), [0, 0, 1, 3, 0, 0], 'a loop starts again');
const once = { frames: 4, fps: 10, loop: false };
assert.deepStrictEqual([0, 0.35, 0.4, 5].map((t) => artFrame(once, t)), [0, 3, 3, 3], 'one that stops stays on its last frame');
assert.strictEqual(artFrame(looping, -1), 0, 'before it starts is the first frame');
assert.strictEqual(artLength(once), 0.4);
assert.strictEqual(artLength({ frames: 1, fps: 8 }), 0, 'a single picture takes no time');

// snapBox() puts a box's edges on whole real px: at 1.5 real px a game px (fitResolution() in
// sketch.js), a sprite on an odd game px starts half a real px off, which split its art px unevenly
const fakeContext = (a, e) => ({ getTransform: () => ({ a, b: 0, c: 0, d: a, e, f: e }) });
const { snapBox } = load(['art.js'], { drawingContext: fakeContext(1.5, 720) });
const box = snapBox(17, 17, 32, 32);
const real = (v) => v * 1.5 + 720;
for (const edge of [box.x, box.x + box.w, box.y, box.y + box.h]) assert.ok(Math.abs(real(edge) - Math.round(real(edge))) < 1e-9, 'edges on whole real px');
assert.ok(Math.abs(box.w * 1.5 - 48) < 1e-9, 'a 32 px box stays 48 real px, 3 a picture px');
const turned = load(['art.js'], { drawingContext: { getTransform: () => ({ a: 1, b: 0.5, c: -0.5, d: 1, e: 0, f: 0 }) } }).snapBox(17, 17, 32, 32);
assert.deepStrictEqual({ ...turned }, { x: 17, y: 17, w: 32, h: 32 }, 'turned drawing is left as it is');

// squashed (squashedFrame()): the right size, every line one of the picture's in order, none more than twice, the
// same on both sides of a picture that is, and a line across its face that's like nothing else is left alone
const face = ['..####..', '.#....#.', '.#....#.', '.#o..o#.', '.#....#.', '.#....#.', '.#....#.', '..####..'];
const colour = (x, y) => ({ '.': 0, '#': 1, o: 2 })[face[y][x]];
for (const [cols, rows] of [[0, 0], [2, 1], [2, 3], [-2, -2], [-2, 1]]) {
  const { xs, ys } = squashedFrame(colour, 8, 8, cols, rows);
  const says = `squashed ${cols} ${rows}`;
  assert.deepStrictEqual([xs.length, ys.length], [8 + cols, 8 - rows], `${says} is the right size`);
  for (const lines of [xs, ys]) {
    assert.ok(lines.every((line, i) => !i || line >= lines[i - 1]), `${says} keeps its lines in order`);
    assert.ok(lines.every((line, i) => line !== lines[i - 2]), `${says} doubles a line once at most`);
  }
  assert.strictEqual(ys.filter((y) => y === 3).length, 1, `${says} keeps its eyes`);
  assert.deepStrictEqual([...xs].map((x) => 7 - x).reverse().map((x) => face[1][x]), [...xs].map((x) => face[1][x]), `${says} is the same both sides`);
}
