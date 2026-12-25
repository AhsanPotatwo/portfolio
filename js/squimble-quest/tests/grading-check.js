// checks colour grades (grading.js): black and white stay put, greys go up evenly, light colours stay lighter
// than dark ones, nothing jumps between colours next to each other, they fade evenly from day to night, and
// every map's is one there is
// run it with node js/squimble-quest/tests/grading-check.js
// no output means it all passed
const assert = require('assert');
const { load, LIGHTING_FILES, assetFolder } = require('./load');

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const game = load(['utils.js', 'mapcolours.js', 'grading.js', ...LIGHTING_FILES], { hexToRgb, UIElement: class {}, DataFiles: { register: () => {} }, radians: (d) => (d * Math.PI) / 180 }, ['MAP_GRADES', 'gradeColour', 'gradeAmount', 'gradeOf', 'toOklab']);
const { MAP_GRADES, gradeColour, gradeAmount, gradeOf, toOklab } = game;

for (const [name, g] of Object.entries(MAP_GRADES).filter(([n]) => n)) {
  assert(g.hues.every(([h], i) => i === 0 || h > g.hues[i - 1][0]), `${name}'s hues are in order`);
  assert.deepStrictEqual([...gradeColour([0, 0, 0], g)], [0, 0, 0], `${name} keeps black`);
  assert(gradeColour([255, 255, 255], g).every((c) => c >= 253), `${name} keeps white`);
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
for (const [name, map] of assetFolder('maps')) assert((map.grade ?? '') in MAP_GRADES, `${name}'s grade "${map.grade}" is in MAP_GRADES`);
