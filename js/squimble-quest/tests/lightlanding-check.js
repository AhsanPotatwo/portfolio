// checks the light through windows lands on the right parts of things (lightlanding.js). run it with
// node js/squimble-quest/tests/lightlanding-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting } = require('./load');

const { sortParts, partOnScreen, shadesFirst } = loadFighting({ OBJECT_TYPES: {}, Lighting: {} }, ['lightlanding.js']);

// a seat 20 px deep and 8 tall, with a back along it 6 deep and 20 tall: its picture's 20 + 20 tall
const seat = (i, back, up) => back >= 0 && up >= 0 && back < 20 && up < (back < 14 ? 8 : 20);
const { parts, which } = sortParts(10, 40, seat);
const at = (up) => parts[which[(39 - up) * 10 + 5]];
assert.deepEqual([at(2).up, at(2).under], [false, true], "a seat's front is under its edge");
assert.ok(at(14).up && Math.abs(at(14).at - 7.5) < 1, 'its seat faces up, as high as it is');
assert.ok(!at(28).up && Math.abs(at(28).at - 14) < 1, "its back's front stands behind the seat");
assert.ok(at(37).up && at(37).at > 18, 'and the top of that faces up');
assert.ok(which.every((n) => n >= 0 && n < parts.length), 'every px is on a part');

// nothing there at all is still something to draw
assert.equal(sortParts(4, 4, () => false).parts.length, 1);

// where light lands on the floor, back to the point it was stopped at on a part, as it's seen
const p = { D: { x: -0.6, y: 0.8 }, k: 1.5 };
const seen = (part, foot, x, y, up) => {
  const [a, b, c, d, e, f] = partOnScreen(part, foot, p);
  const [fx, fy] = [x + p.D.x * p.k * up, y + p.D.y * p.k * up];
  return [a * fx + c * fy + e, b * fx + d * fy + f];
};
const near = (got, want, why) => got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-6, `${why}: ${got} not ${want}`));
near(seen({ up: false, at: 5 }, 100, 40, 90, 30), [40, 60], 'standing, 10 px back and 30 up');
near(seen({ up: true, at: 15 }, 100, 40, 80, 30), [40, 50], 'facing up, 20 px back and 30 up');
assert.equal(partOnScreen({ up: false, at: 0 }, 100, { D: { x: 1, y: 0 }, k: 1 }), null, 'light straight across only skims a front');

// what's between a thing and the window, with light coming down and to the left
const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
const palm = box(0, 0, 30, 20);
assert.ok(shadesFirst(box(10, -40, 60, -20), palm, p.D), 'behind it shades it');
assert.ok(!shadesFirst(box(10, 24, 300, 60), palm, p.D), 'a long sofa in front of it does not');
assert.ok(!shadesFirst(box(-60, -40, -20, -20), palm, p.D), "nor what's off to the side the light goes to");
