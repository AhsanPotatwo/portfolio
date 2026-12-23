// checks the shade round the foot of things (groundshade.js) goes where they touch the floor and nowhere else.
// run it with
// node js/squimble-quest/tests/groundshade-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting } = require('./load');

const { shadeOf, GroundShade, GROUND_SHADE } = loadFighting({
  OBJECT_TYPES: {
    pot: { image: 'pot', solid: true, shadowDepth: 8 },
    boat: { image: 'boat', solid: true, floats: true },
    bunting: { image: 'bunting', solid: false, shadowDepth: 0 },
    fire: { image: 'fire', solid: true, shadow: 'none' },
  },
}, ['groundshade.js']);

// how dark it is at x, y of the picture (rows letters, # is solid), whose base is depth deep
const shade = (rows, depth) => {
  const s = shadeOf((x, y) => rows[y][x] === '#', rows[0].length, rows.length, depth, rows.length);
  return (x, y) => {
    const i = x - s.x;
    const j = y - rows.length - s.y;
    return s.w && i >= 0 && j >= 0 && i < s.w && j < s.h ? s.alpha[j * s.w + i] : 0;
  };
};

const most = Math.round(GROUND_SHADE.strength * 255);
const box = shade(['......', '.####.', '.####.', '.####.', '.####.'], 2);
assert(Math.abs(box(2, 4) - most) <= 1, 'darkest under it');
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
assert(shade(back, 3)(0, 4) > 0, 'the back one is on the floor too');
assert.strictEqual(shade(back, 0)(0, 4), 0, 'unless the base is not that deep');

const hung = ['###', ...Array(GROUND_SHADE.blank + 1).fill('...')];
assert.strictEqual(shade(hung, 4)(1, hung.length - 1), 0, 'nothing under what hangs off the floor');

const floor = { standsOnWall: () => false };
assert(GroundShade.onFloor({ type: 'pot' }, floor), 'a pot is on the floor');
assert(!GroundShade.onFloor({ type: 'pot' }, { standsOnWall: () => true }), 'not one on a wall');
for (const type of ['boat', 'bunting', 'fire']) assert(!GroundShade.onFloor({ type }, floor), `no shade under a ${type}`);
