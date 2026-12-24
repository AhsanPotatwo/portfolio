// checks the shade round the foot of things (groundshade.js) goes where they touch the floor and nowhere else.
// run it with
// node js/squimble-quest/tests/groundshade-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting } = require('./load');

const game = loadFighting({
  OBJECT_TYPES: {
    pot: { image: 'pot', standing: true, solid: true, shadowDepth: 8 },
    boat: { image: 'boat', standing: true, solid: true, floats: true },
    bunting: { image: 'bunting', solid: false, shadowDepth: 0 },
    steps: { image: 'steps', raised: { height: 14, steps: true }, shadowDepth: 48 },
    stage: { image: 'stage', solid: true, width: 4, height: 2 },
    organ: { image: 'organ', standing: true, solid: true, width: 1, height: 1, shadowDepth: 8 },
    house: { image: 'house', standing: true, solid: true, height: 3, shadow: 'box' },
    fire: { image: 'fire', standing: true, solid: true, shadow: 'none' },
  },
}, ['groundshade.js']);
const { shadeOf, touching, baseDepth, GroundShade, GROUND_SHADE } = game;

// how dark it is at x, y of the picture (rows letters, # is solid), whose base is depth deep
const shade = (rows, depth, feet) => {
  const s = shadeOf((x, y) => rows[y][x] === '#', rows[0].length, rows.length, depth, rows.length, feet);
  return (x, y) => {
    const i = x - s.x;
    const j = y - rows.length - s.y;
    return s.w && i >= 0 && j >= 0 && i < s.w && j < s.h ? s.alpha[j * s.w + i] : 0;
  };
};

const box = shade(['......', '.####.', '.####.', '.####.', '.####.'], 2);
assert(box(2, 4) === 255, 'darkest under it');
assert(box(2, 5) > 0 && box(0, 4) > 0 && box(5, 4) > 0, 'and it shows in front and either side');
assert(box(0, 4) >= box(-1, 4) && box(-1, 4) > box(-2, 4), 'fading as it goes');
assert.strictEqual(box(0, 4), box(5, 4), 'the same both sides');
assert.strictEqual(box(-9, 4), 0, 'and stopping');

// a table: its legs touch the floor, its top doesn't
const row = '#'.repeat(30);
const legs = '#' + '.'.repeat(28) + '#';
const table = shade([row, row, legs, legs, legs, legs, legs, legs, legs, legs], 0);
assert(table(0, 10) > 0 && table(29, 10) > 0, 'shaded round the legs');
assert.strictEqual(table(15, 9), 0, 'but not between them');

// two pots in a picture, one further back but still on its base
const back = ['##........', '##........', '##........', '##.....##.', '.......##.', '.......##.', '.......##.'];
assert(shade(back, 3, [[0, 9]])(0, 4) > 0, 'the back one is on the floor too');
assert.strictEqual(shade(back, 0, [[0, 9]])(0, 4), 0, 'unless the base is not that deep');

// a barrow: its handle sticks out over the floor, and its tray's held up between its feet
const barrow = ['################', '##.#######......', '##.......#......', '##.......#......', '##.......#......'];
assert.strictEqual(shade(barrow, 4)(15, 1), 0, 'none on a handle in the air');
assert(shade(barrow, 4)(5, 3) > 0, 'some under the tray');
assert(shade(barrow, 4)(5, 3) < shade(barrow, 4)(0, 4), 'less than against its feet');

// roots or a flat stone, wider than what stands up behind them: the ground behind them is bare
const roots = ['....####....', '....####....', '....####....', '....####....', '############'];
assert(shade(roots, 4)(0, 1) < 40 && shade(roots, 4)(5, 1) > 200, 'not under the ground seen behind a low foot');

// thin legs keep off less than something wide
const wide = shade(Array(12).fill('################'), 2);
const leg = shade(Array(12).fill('##'), 2);
assert(leg(2, 11) < wide(16, 11), 'less round a leg');
assert.deepStrictEqual(touching([4, 4, 3, 2, 0, -1], 4), [true, true, true, true, true, false], 'a curve up is all one foot');

// a round basin: the back of its base is the front the other way up, so its sides stop halfway back
const basin = shade(['############', '############', '############', '############', '############', '.##########.', '..########..', '....####....'], 6);
assert(basin(0, 4) === 255 && basin(5, 7) === 255 && basin(5, 2) === 255, 'under all of it');
assert(basin(0, 2) < 255 && basin(11, 2) < 255 && basin(0, 6) < 255, 'but not out to its corners');
for (let y = -3; y < 12; y++) assert.strictEqual(basin(-1, y), basin(12, y), 'the same both sides');

const hung = ['###', ...Array(GROUND_SHADE.blank + 1).fill('...')];
assert.strictEqual(shade(hung, 4)(1, hung.length - 1), 0, 'nothing under what hangs off the floor');

const floor = { standsOnWall: () => false };
assert(GroundShade.onGround({ type: 'pot' }, floor), 'a pot is on the floor');
assert(!GroundShade.onGround({ type: 'pot' }, { standsOnWall: () => true }), 'not one on a wall');
for (const type of ['boat', 'bunting', 'fire']) assert(!GroundShade.onGround({ type }, floor), `no shade under a ${type}`);

assert.strictEqual(baseDepth({ standing: true, shadow: 'box', height: 3, shadowDepth: 0 }), 96, 'a building stands on all its tiles');

// on a stage it stays on the stage, and off it, off the stage
const stage = { obj: {}, x0: 0, y0: 0, x1: 64, y1: 32 };
const open = { wallsInFront: () => [] };
const small = { w: 10, h: 10, x: -2, y: -8, artW: 6 };
assert.strictEqual(GroundShade.keptTo({}, small, { x: 0, y: 10 }, open, [stage]).only, stage, 'kept on the stage it is on');
const beside = GroundShade.keptTo({}, small, { x: 60, y: 28 }, open, [stage]);
assert(beside.only === null && beside.off.includes(stage), 'and off one it is next to');
assert(GroundShade.keptTo(stage.obj, small, { x: 0, y: 10 }, open, [stage]).off.includes(stage), 'a stage has its own round it, not on it');
const steps = GroundShade.keptTo({ type: 'steps' }, { ...small, h: 30, y: -28 }, { x: 20, y: 10 }, open, [stage]);
assert.strictEqual(steps.off[0].y1, 18, "steps shade the stage's front, not its floor");
{
  let px;
  game.ImageData = class { constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); } };
  const canvas = { getContext: () => ({ putImageData: (image) => { px = image.data; } }) };
  const one = { shade: { w: 2, h: 1, alpha: [200, 200], covered: [1, 0] }, x: 0, y: 0, only: null, off: [] };
  GroundShade.picture([{ ...one, cover: true }, one], 0, 0, 2, 1, canvas);
  assert.deepStrictEqual([px[3], px[7]], [0, 200], 'nothing on the ground shades the steps over it');
}

// a tree's leaves shade the ground all round its trunk, darkest in the middle, and leave the trunk's own shade be
{
  const trunk = shadeOf((x, y) => x >= 18 && x < 22, 40, 12, 4, 60);
  const under = game.underCrown(trunk, [40, 24]);
  const at = (s, x, y) => (x < s.x || y < s.y || x >= s.x + s.w || y >= s.y + s.h ? 0 : s.alpha[(y - s.y) * s.w + x - s.x]);
  const mid = -GROUND_SHADE.trunk;
  assert(at(trunk, 8, mid) === 0 && at(under, 8, mid) > 40, 'it is shady under the leaves');
  assert(at(under, 8, mid) > at(under, 2, mid) && at(under, 0, mid + 11) === 0, 'and less towards their edge');
  for (let y = -12; y < 4; y++) for (let x = 0; x < 40; x++) assert(at(under, x, y) >= at(trunk, x, y), 'never lighter than the trunk alone');
  assert.strictEqual(game.underCrown(trunk, null), trunk, 'nothing without one');
}
