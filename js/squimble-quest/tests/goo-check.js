// goo (goo.js): it creeps without any of it going missing, stops at walls, dries, soaks away, and gets trodden
// about and washed off
const assert = require('assert');
const { load, asset } = require('./load');

const layer = { any: false, ctx: { clearRect() {}, fillRect() {} } };
const sandbox = load(['config.js', 'utils.js', 'goo.js'], {
  lerp: (a, b, t) => a + (b - a) * t,
  arrowHash: (i, seed) => Math.abs(Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453) % 1,
  // a wall from column 2 on
  Arrow: { prototype: { wall: (map, x) => x >= 64 } },
  Fires: { scorchLayer: () => layer },
  WATER: { wash: 3, washes: 1 },
});
const { Goo, GOO, TILE, ART_SCALE } = sandbox;
assert.strictEqual(TILE, 32, 'the wall is at 64 px');
const newMap = () => ({ cols: 20, rows: 20, left: -10, top: -10, get: () => ({}) });
const all = (map, of) => [...Goo.sheets.get(map).tiles.values()].flatMap(of);
const total = (map) => all(map, (t) => [...t.deep]).reduce((a, b) => a + b, 0);
const covered = (map) => all(map, (t) => [...t.deep]).filter((deep) => deep >= GOO.film).length;
const wait = (map, seconds) => { for (let i = 0; i < seconds * 15; i++) Goo.update(1 / 15, map); };

let map = newMap();
for (let i = 0; i < 6; i++) Goo.pour(map, 16, 16, 7);
const [before, small] = [total(map), covered(map)];
wait(map, 4);
assert.ok(Math.abs(total(map) - before) < before * 0.001, 'none of it goes missing creeping');
assert.ok(covered(map) > small * 1.3, `it spreads out (${small} to ${covered(map)} px)`);
assert.ok(layer.any, 'and it gets painted');
wait(map, GOO.wet + 2);
assert.ok(all(map, (t) => t.tone).some(Boolean), 'dry, it leaves a stain');
assert.ok(all(map, (t) => t.look - Goo.time).every((s) => s > GOO.stain / 2), "which costs nothing while it's there");
const stained = covered(map);
wait(map, GOO.stain + GOO.soaking * 0.4);
assert.ok(covered(map) > 0 && covered(map) < stained, `it goes bit by bit (${stained} to ${covered(map)} px)`);
wait(map, GOO.soaking);
assert.strictEqual(Goo.sheets.get(map).tiles.size, 0, 'till none of it is left');
assert.strictEqual(Goo.sheets.get(map).awake.size, 0);

map = newMap();
for (let i = 0; i < 12; i++) Goo.pour(map, 60, 16, 8);
wait(map, 4);
assert.ok(all(map, (t) => (t.col >= 2 ? [...t.deep] : [])).every((deep) => deep === 0), 'a wall stops it');

// beside water it stops short of the edge, and not in a straight line
map = newMap();
const { get } = map;
map.get = (col, row) => (col === 1 ? { liquid: true } : get.call(map, col, row));
for (let y = -40; y < 40; y += 4) for (let i = 0; i < 6; i++) Goo.pour(map, 24, y, 9);
const ends = [];
for (let ay = -16; ay < 16; ay++) ends.push(Array.from({ length: 32 }, (_, ax) => ax).filter((ax) => Goo.depth(map, ax, ay) > 0).pop() ?? -1);
assert.ok(ends.every((ax) => ax < 16), 'none in the water');
assert.ok(new Set(ends).size > 2, `the bank's ragged (${ends})`);

// dragged 100 px, it leaves a trail behind it
map = newMap();
const crawler = { x: -150, y: 0, h: 52, sink: 0, facing: { x: 1, y: 0 }, settings: { oozes: 1, feetWidth: 34 } };
for (let i = 0; i < 100; i++) {
  crawler.x++;
  Goo.ooze(crawler, 1, 1 / 60, map);
}
const cols = new Set(all(map, (t) => [...t.deep].flatMap((deep, i) => (deep >= GOO.film ? [t.col * 16 + (i % 16)] : []))));
const left = Array.from({ length: 40 }, (_, i) => i - 70).filter((ax) => cols.has(ax)).length;
assert.ok(left > 20, `it breaks up, but most of the way's covered (${left} of 40 px)`);

// someone walks through it, and leaves less of it each step
map = newMap();
for (let i = 0; i < 6; i++) Goo.pour(map, 0, 0, 12);
const walker = { x: 0, y: -29, h: 64, stepSide: 1, settings: { feetWidth: 0 } };
Goo.tread(walker, map);
assert.strictEqual(walker.gooey, GOO.steps, 'it sticks to their feet');
walker.x = -120;
Goo.tread(walker, map);
assert.strictEqual(walker.gooey, GOO.steps - 1);
assert.ok(Goo.depth(map, -60, 0) > 0, 'and comes off on the floor');
Goo.wash(map, -60, 0, 6, 6);
assert.strictEqual(Goo.depth(map, -60, 0), 0, 'water washes it off');

// one that hauls itself along has to get as far as it would walking evenly
for (const name of asset('enemies/index.json')) {
  const { gait, walkImage } = asset(`enemies/${name}.json`);
  if (!gait) continue;
  assert.strictEqual(gait.length, walkImage.frames, `${name} has a gait for each frame`);
  assert.ok(Math.abs(gait.reduce((a, b) => a + b) / gait.length - 1) < 0.05, `${name}'s gait is about 1 on average`);
}
