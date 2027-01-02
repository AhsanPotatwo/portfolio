// checks colour grades (grading.js): black and white stay put, greys go up evenly, light colours stay lighter
// than dark ones, nothing jumps between colours next to each other, they fade evenly from day to night, and
// every map's is one there is. and that a new one changes nothing, and the sliders all the way over don't break it
// run it with node js/squimble-quest/tests/grading-check.js
// no output means it all passed
const assert = require('assert');
const { load, LIGHTING_FILES, assetFolder } = require('./load');

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const kinds = {};
const game = load(['utils.js', 'mapcolours.js', 'grading.js', ...LIGHTING_FILES], { hexToRgb, performance, UIElement: class {}, DataFiles: { register: (kind, handlers) => { kinds[kind] = handlers; } }, radians: (d) => (d * Math.PI) / 180 }, ['MAP_GRADES', 'GRADE_DEFAULTS', 'GRADE_COLOURS', 'gradeSettings', 'gradeColour', 'gradeAmount', 'gradeOf', 'toOklab', 'dayGrade', 'fillCube', 'emptyCube']);
const { MAP_GRADES, GRADE_DEFAULTS, GRADE_COLOURS, gradeSettings, gradeColour, gradeAmount, gradeOf, toOklab } = game;

for (const [name, settings] of assetFolder('grades')) {
  kinds.grade.define(name, settings);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(kinds.grade.toData(name))), JSON.parse(JSON.stringify(settings)), `${name} is saved as it was loaded`);
}

// as they are by day too
for (const [name, g] of Object.entries(MAP_GRADES).flatMap(([n, own]) => [[n, own], ...(own.byDay ? [[`${n} by day`, game.dayGrade(own)]] : [])])) {
  assert(g.hues.every(([h], i) => i === 0 || h > g.hues[i - 1][0]), `${name}'s hues are in order`);
  assert.deepStrictEqual([...gradeColour([0, 0, 0], g)], [0, 0, 0], `${name} keeps black`);
  assert(gradeColour([255, 255, 255], g).every((c) => c >= (g.brightest < 1 ? 200 : 253)), `${name} keeps white, or nearly`);
  let last = -1;
  for (let v = 0; v < 256; v++) {
    const [L] = toOklab(gradeColour([v, v, v], g));
    assert(L >= last - 0.004, `${name} gets darker at grey ${v}`);
    last = L;
  }
  // steps of 17 round the cube
  for (let n = 0; n < 4096; n++) {
    const rgb = [(n >> 8) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17];
    const to = gradeColour(rgb, g);
    assert(to.every((c) => c >= 0 && c <= 255), `${name} has ${rgb} as ${to}`);
    for (let i = 0; i < 3; i++) {
      if (rgb[i] === 255) continue;
      const next = gradeColour(rgb.map((c, j) => (j === i ? c + 17 : c)), g);
      assert(next.every((c, j) => Math.abs(c - to[j]) < 90), `${name} jumps at ${rgb}: ${to} to ${next}`);
    }
  }
  assert.strictEqual(gradeAmount(g, { low: 0, dark: 0 }), 1);
  assert(Math.abs(gradeAmount(g, { low: 1, dark: 0 }) - g.dusk) < 1e-9);
  assert(Math.abs(gradeAmount(g, { dark: 1 }) - g.night) < 1e-9);
}

assert.strictEqual(gradeOf({ grade: '' }), null);
assert.strictEqual(gradeOf({ grade: 'gone' }), null, "one that isn't there is none");
assert.strictEqual(gradeOf({ grade: 'market-day', gradeDraft: '' }), null, 'the box can try it without');
const near = (a, b, far) => a.every((c, i) => Math.abs(c - b[i]) <= far);
const plain = { ...GRADE_DEFAULTS };
assert.strictEqual(gradeOf({ grade: 'market-day', gradeDraft: plain }), plain, 'or a whole one');
assert.deepStrictEqual({ ...gradeSettings({ ...plain, colours: { reds: [0, 1, 0] } }) }, {}, 'colours put back to normal are left out');
const all = (colour) => Object.fromEntries(Object.keys(GRADE_COLOURS).map((name) => [name, colour]));
const furthest = [-1, 1].flatMap((lift) => [-1, 1].map((other) => ({
  ...plain, lift: lift * 0.2, contrast: other * 0.5, warmth: other, strength: 1 + other, shade: ['#ff0000', 1], light: ['#0000ff', 1], colours: all([40 * other, 1 + other, lift]),
})));
for (let n = 0; n < 4096; n++) {
  const rgb = [(n >> 8) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17];
  assert(near(gradeColour(rgb, plain), rgb, 1), `a new grade changes ${rgb}`);
  for (const g of furthest) assert(gradeColour(rgb, g).every((c) => c >= 0 && c <= 255), `the sliders break ${rgb}`);
}
const lightGreens = { ...plain, colours: { greens: [0, 1, 1] } };
assert(near(gradeColour([128, 128, 128], lightGreens), [128, 128, 128], 1), "a colour's lightness leaves greys alone");
assert(toOklab(gradeColour([60, 140, 60], lightGreens))[0] > toOklab([60, 140, 60])[0] + 0.05, 'and lightens that colour');
assert(near(gradeColour([200, 40, 60], lightGreens), [200, 40, 60], 1), 'and no other');
for (const g of furthest) assert(near(gradeColour([0, 0, 0], g), [0, 0, 0], 1) && gradeColour([255, 255, 255], g).every((c) => c >= 250), 'black and white stay put');
for (const [name, map] of assetFolder('maps')) assert(!map.grade || map.grade in MAP_GRADES, `${name}'s grade "${map.grade}" is in MAP_GRADES`);

// a grade that's different by day keeps the rest of itself, and one that isn't has no day of its own
{
  const g = { ...GRADE_DEFAULTS, lift: 0.1, contrast: 0.2, byDay: { lift: 0.3 } };
  const day = game.dayGrade(g);
  assert(day.lift === 0.3 && day.contrast === g.contrast && day.byDay === null, "by day it's itself with byDay's changes");
  assert(game.dayGrade(g) === day && game.dayGrade({ ...GRADE_DEFAULTS, lift: 0.1 }) === null, 'worked out once, and only if it has one');
}

// darks lightens the dark half and leaves pale things nearly alone. brightest brings white down and leaves the dark alone
{
  const L = (v, set) => toOklab(gradeColour([v, v, v], { ...plain, ...set }))[0] - toOklab([v, v, v])[0];
  assert(L(40, { darks: 0.1 }) > 0.08 && L(210, { darks: 0.1 }) < 0.01, 'darks is only for the dark half');
  assert(L(255, { brightest: 0.9 }) < -0.09 && Math.abs(L(100, { brightest: 0.9 })) < 0.01, 'brightest is only for the brightest');
}

// a cube that's worked out a bit at a time is the same as one done in one go
{
  const { fillCube, emptyCube } = game;
  const [whole, bits] = [emptyCube(furthest[0], 6), emptyCube(furthest[0], 6)];
  assert(fillCube(whole), 'done in one go');
  let goes = 1;
  while (!fillCube(bits, 0)) goes++;
  assert(goes === 4 && String(whole.bytes) === String(bits.bytes), 'a bit at a time');
}
