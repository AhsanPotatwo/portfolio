// checks low mist (mist.js): it doesn't repeat, more Cover is more of it, none gets outside its area, and walking
// opens a gap in it that closes again but standing still doesn't.
// run it with node js/squimble-quest/tests/mist-check.js
// no output means it all passed
const assert = require('assert');
const { load, asset } = require('./load');

const game = load(['utils.js', 'datafiles.js', 'atmosphere.js', 'mist.js'], { UIElement: class {}, Lighting: { outside: { dark: 1 } }, TILE: 32, constrain: (n, lo, hi) => Math.min(hi, Math.max(lo, n)) });
const { Mist, MIST, Atmosphere } = game;
const look = asset('atmospheres/graveyard.json');
assert(look.mistAmount > 0, 'the graveyard has low mist');
const T = 32;
const map = { bounds: () => ({ left: 0, top: 0, right: 60 * T, bottom: 40 * T }) };

// spots all over the map, and how thick it is at each
const spots = [];
for (let y = 8; y < 40 * T; y += 40) for (let x = 8; x < 60 * T; x += 40) spots.push([x, y]);
const all = (a, dx = 0, dy = 0) => spots.map(([x, y]) => Math.max(0, Mist.thickness(a, null, x + dx, y + dy)));
const apart = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;

// moved along by any of its noise's sizes, it's nothing like itself
const here = all(look);
for (const { across, down } of [MIST.banks, MIST.wisps, MIST.bends]) {
  assert(apart(here, all(look, across)) > 0.1, `it doesn't repeat every ${across} px across`);
  assert(apart(here, all(look, 0, down)) > 0.1, `it doesn't repeat every ${down} px down`);
}
const covered = (mistCover) => all({ ...look, mistCover }).filter((v) => v > 0).length / spots.length;
assert(covered(0) === 0 && covered(40) < covered(60) && covered(60) < covered(80), 'more cover is more mist');

// an area's stays in it
const area = { col: 10, row: 10, cols: 18, rows: 12, shape: 'box', fade: 3, strength: 100 };
for (const [x, y] of spots) {
  const inside = x > 10 * T && x < 28 * T && y > 10 * T && y < 22 * T;
  if (!inside) assert(Mist.thickness({ ...look, mistCover: 80 }, area, x, y) <= 0, `none at ${x}, ${y}, outside the area`);
}

// walking opens it, and it closes again. every spot's the middle of its thickest part
Atmosphere.showing = () => ({ ...look });
Atmosphere.showingAreas = () => [];
const [x, y] = spots[here.indexOf(Math.max(...here))];
const walker = (speed) => ({ x, y: y - 10, h: 20, velocity: { x: speed, y: 0 }, dead: false });
Mist.update(0, map, [walker(0)]);
assert.strictEqual(Mist.stirred, null, "standing still doesn't stir it");
const before = Mist.thickness(look, null, x, y);
Mist.update(0, map, [walker(200)]);
assert(before > 0.3 && Mist.thickness(look, null, x, y) <= 0, 'walking through opens it down to the ground');
Mist.clock += MIST.closes;
assert.strictEqual(Mist.opened(x, y), 0, 'and it closes again');

// one with no mistDay left has none by day, all of it at night and some in between
const much = (mistDay, dark) => {
  Atmosphere.showing = () => ({ ...look, mistDay });
  game.Lighting.outside.dark = dark;
  return Mist.on(map).reduce((sum, { strength }) => sum + strength, 0);
};
assert.deepStrictEqual([much(0, 1), much(0, 0.5), much(0, 0), much(40, 0), much(100, 0)], [1, 0.5, 0, 0.4, 1], 'mist burns off by day as far as its mistDay');
