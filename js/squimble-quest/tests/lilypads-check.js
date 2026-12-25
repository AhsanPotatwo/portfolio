// checks lilypads.js: wading into pads pushes them out of the way, they stay in the water and on their stems, and
// they drift home after. also that a swing knocks a flower's petals off and they grow back, something landing
// rocks them, and their files' pads are all there. run it with node js/squimble-quest/tests/lilypads-check.js
// no output means it all passed
const assert = require('assert');
const { load, asset } = require('./load');

const bursts = [];
const people = [];
class Jab {}
const game = load(['config.js', 'utils.js', 'objects.js', 'lilypads.js'], {
  DataFiles: { register() {} },
  Editor: { active: false },
  Particles: { burst: (effect) => bursts.push(effect) },
  Plants: { windOn: () => 1, windAt: () => 0.3 },
  Surface: { ringAt() {} },
  surfaceHash: () => 0.5,
  radians: (deg) => (deg * Math.PI) / 180,
  TWO_PI: Math.PI * 2,
  angleDifference: (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)),
  hexToRgb: () => [0, 0, 0],
  waders: () => people,
  Jab,
  player: { x: 0, y: 0, h: 56, swing: null }, enemies: [], npcs: [],
});
const { LilyPads, PADS, TILE, ART_SCALE } = game;
for (const name of ['lily-pads', 'lily-pads-flower']) game.defineObject(name, asset(`objects/${name}.json`));

// a pond from the middle out to 5 tiles each way
const objects = [{ type: 'lily-pads', col: 0, row: 0 }, { type: 'lily-pads-flower', col: 2, row: 0 }, { type: 'lily-pads', col: 4, row: 1 }];
const map = {
  builtObjects: () => objects,
  colAt: (x) => Math.floor(x / TILE), rowAt: (y) => Math.floor(y / TILE),
  get: (col, row) => ({ liquid: Math.abs(col) < 6 && Math.abs(row) < 6 }),
};
const view = { left: -400, right: 400, top: -300, bottom: 300 };
const wet = (p) => map.get(map.colAt(p.x * ART_SCALE), map.rowAt(p.y * PADS.flat * ART_SCALE)).liquid;
const away = (p) => Math.hypot(p.x - p.hx, p.y - p.hy);
const run = (seconds, each) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    each?.(t);
    LilyPads.update(1 / 60, map, view);
    for (const p of LilyPads.shown) {
      assert([p.x, p.y, p.vx, p.vy, p.turn, p.rock].every(Number.isFinite), 'every pad is somewhere');
      assert(wet(p), 'none end up on the shore');
      assert(away(p) < PADS.most + 1, 'none go past the end of their stem');
    }
  }
};

run(3);
assert.strictEqual(LilyPads.shown.length, 9);
assert(LilyPads.shown.every((p) => away(p) < 5), 'they only drift a little by themselves');

// wading across the lot of them
const w = { x: -80, y: 20, vx: 100, vy: 0, r: 21 };
people.push(w);
let most = 0;
run(3, () => {
  w.x += 100 / 60;
  for (const p of LilyPads.shown) {
    most = Math.max(most, away(p));
    const off = Math.hypot(p.x - w.x / ART_SCALE, p.y - w.y / ART_SCALE / PADS.flat);
    assert(off > (w.r / ART_SCALE + p.r) * 0.45 || p.under > 0 || away(p) > PADS.most - 8, 'nobody walks through one that had room to move');
  }
});
assert(most > 8, `they're pushed aside (${most.toFixed(1)} px)`);
people.length = 0;
run(12);
assert(LilyPads.shown.every((p) => away(p) < 6), 'and drift back');

// a swing over the flower
const flower = LilyPads.shown.find((p) => p.flower);
Object.assign(game.player, { x: flower.x * ART_SCALE - 40, y: flower.y * PADS.flat * ART_SCALE - 14, swing: { weapon: { reach: 60, arc: 120 }, angle: 0, windingUp: false } });
run(0.1);
assert(flower.vx > 0 && flower.bare > 0 && bursts.filter((e) => e === 'petals').length === 1, 'a swing sends it off and its petals fly');
game.player.swing = null;
run(PADS.flower.regrow + 1);
assert.strictEqual(flower.bare, 0, 'they grow back');

const p = LilyPads.shown[0];
LilyPads.landed(p.x * ART_SCALE + 4, p.y * PADS.flat * ART_SCALE, 10);
assert(p.vx < 0 && p.rock > 0, 'something landing knocks it away');

// what else floats (PADS.kinds): each picture's whole, and one drifts like a pad does
for (const [kind, { rows, colours }] of Object.entries(PADS.kinds)) {
  for (const picture of rows) {
    assert(picture.every((row) => row.length === picture[0].length), `${kind}'s rows are all as wide`);
    assert([...picture.join('')].every((letter) => letter === '.' || colours[letter]), `${kind} has a colour for each letter`);
  }
}
game.defineObject('afloat', { pads: [{ x: 0, y: -8, r: 5, kind: 'diya' }, { x: 1, y: -8, r: 5, kind: 'petals' }, { x: 9, y: -8, r: 5, kind: 'nothing' }] });
objects.splice(0, objects.length, { type: 'afloat', col: 0, row: 0 });
run(1);
assert.deepStrictEqual(Array.from(LilyPads.shown, (q) => q.kind), ['diya', 'petals', null], 'a kind there is none of is a pad');
assert(Math.hypot(LilyPads.shown[1].x - LilyPads.shown[0].x, LilyPads.shown[1].y - LilyPads.shown[0].y) < 3, "petals aren't shoved off what they're lying by");
