// checks wordring.js: the near side reads left to right and the far side the other way, the two meet at the ends, and
// between them they show the whole strip. run it with node js/squimble-quest/tests/wordring-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const { WordRings, ART_SCALE } = load(['config.js', 'utils.js', 'wordring.js'], { getArt: (art) => art, artLoaded: Boolean, frameSize: (art) => ({ w: art.wide }) });
const wide = 429;
const { r, near, far } = WordRings.bend(wide);
assert(near.length === r * 2 + 1 && far.length === near.length && Math.abs(r * 2 * Math.PI - wide) < 7);
const ahead = (a, b) => (((b - a) % wide) + wide) % wide;
for (let i = 1; i < near.length; i++) {
  assert(ahead(near[i - 1].u, near[i].u) < wide / 8, 'the near side goes forwards');
  assert(ahead(far[i].u, far[i - 1].u) < wide / 8, 'the far side goes backwards');
}
assert(near[r].u === 0 && Math.abs(far[r].u - wide / 2) <= 1, 'the middles are opposite each other');
assert(near[r].down > 0 && far[r].down === -near[r].down, 'the near side is lower down');
for (const end of [0, r * 2]) assert(near[end].down - far[end].down < 14, 'they meet at the ends');
// the light map makes room for all of it, however narrow the object's picture is
assert(WordRings.wide({ ringImage: { wide } }) === near.length * ART_SCALE && WordRings.wide({ ringImage: null }) === 0);
