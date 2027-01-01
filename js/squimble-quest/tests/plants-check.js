// checks plants (plants.js): that a tile's stems are always the same and taper at a patch's edge, that
// walking through parts them and they get back up, that a swing cuts what's in front and not behind,
// shrubs take more than one hit, they grow back, dandelion seeds go once, a shot drags them along, burning
// ground burns them down, only dry ones catch off a fire on them, and a plant's file comes back out as it went in. run it with
// node js/squimble-quest/tests/plants-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, FLAT_FLOOR, asset } = require('./load');

const bursts = [];
const game = loadFighting({
  console,
  DataFiles: { register() {} },
  Editor: { active: false },
  Particles: { burst: (effect) => bursts.push(effect), fireField: null },
  Fires: { ground: new WeakMap(), effects: [], burningAt: () => null, catchGround() {}, numberOf: () => 0, clock: 0 },
  FireField: { key: (x, y) => `${x},${y}` },
  FIRE: { steps: 20, bands: [0.07, 0.3], scorched: 45 },
  PLACES: { outside: { weather: true } },
  placeOf: () => 'outside',
  worldOf: () => ({ weather: [] }),
  surfaceHash: (a, b, c) => {
    const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return n - Math.floor(n);
  },
  fireNoise: () => 0.5,
  hexToRgb: (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  player: null, enemies: [], npcs: [], arrows: [],
}, ['objects.js', 'plants.js']);
const { Plants, OBJECT_TYPES, PLANTS, MeleeSwing, Character, PLAYER, TILE, ART_SCALE } = game;
const names = ['tall-grass', 'short-grass', 'dandelions', 'shrub', 'fern', 'wild-wheat'];
for (const name of names) game.defineObject(name, asset(`objects/${name}.json`));

// files come back out with only what's in them
for (const name of names) {
  const file = asset(`objects/${name}.json`).plant;
  const saved = JSON.parse(JSON.stringify(game.objectToData(OBJECT_TYPES[name]).plant));
  for (const [key, value] of Object.entries(saved)) assert.deepStrictEqual(value, file[key], `${name}'s ${key} saves back out`);
  for (const key of Object.keys(file)) assert(key in saved || JSON.stringify(file[key]) === JSON.stringify(game.PLANT_DEFAULTS[key]), `${name}'s ${key} isn't lost`);
}

// the same tile always has the same stems, and fewer or shorter ones at the edge of a patch
const grass = OBJECT_TYPES['tall-grass'];
const shape = (bed) => bed.stems.map((s) => [s.x, s.y, s.h]);
const total = (bed) => bed.stems.reduce((sum, s) => sum + s.h, 0);
assert.deepStrictEqual(shape(Plants.makeBed(grass, 3, 4, 15)), shape(Plants.makeBed(grass, 3, 4, 15)), 'a tile always grows the same');
assert(total(Plants.makeBed(grass, 3, 4, 0)) < total(Plants.makeBed(grass, 3, 4, 15)) * 0.8, 'it thins out with none beside it');

// a map of one kind, a block of tiles round 0, 0
const view = { left: -300, right: 300, top: -300, bottom: 300 };
const grow = (type, n = 4) => {
  const objects = [];
  for (let row = -n; row < n; row++) for (let col = -n; col < n; col++) objects.push({ type, col, row });
  Plants.beds = new WeakMap();
  return { ...FLAT_FLOOR, objects, clearLine: () => true };
};
const someone = (x, y) => {
  const c = new Character(x, y - PLAYER.height / 2, PLAYER);
  c.stepTo = (nx) => { c.x = nx; };
  return c;
};
const stems = () => Plants.shown.flatMap((bed) => bed.stems);
const run = (map, seconds, each) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    each?.(1 / 60);
    game.Fires.clock += 1 / 60;
    Plants.update(1 / 60, map, view);
  }
};

// walking through it treads it down behind them, and it's back up a while after
let map = grow('tall-grass');
game.player = someone(-80, 0);
run(map, 1);
assert(stems().every((s) => s.trod === 0), 'standing on the edge treads nothing down');
run(map, 1, (dt) => game.player.stepTo(game.player.x + 160 * dt));
const path = stems().filter((s) => Math.abs(s.y) < 5 && s.x > -25 && s.x < 20);
assert(path.length > 10 && path.filter((s) => s.trod > 0.3).length > path.length * 0.7, 'a path is trodden behind them');
assert(stems().filter((s) => Math.abs(s.y) > 25).every((s) => s.trod === 0), 'and nowhere else');
assert(stems().every((s) => Math.hypot(s.bx, s.by) <= PLANTS.most + 1e-9 && Number.isFinite(s.bx)), 'nothing bends past the floor');
game.player.x = 5000;
run(map, PLANTS.rise + 1);
assert(stems().every((s) => s.trod === 0), 'it gets back up');

// a swing to the right cuts in front of them, not behind or out of reach, and it grows back
const swing = (c, angle) => {
  c.swing = new MeleeSwing(c, { ...game.WEAPON_DEFAULTS, ...asset('items/sword.json').weapon, arc: 100, reach: 62, windup: 0 }, angle, false);
  c.swing.owner.pushTowards = () => {};
  run(map, 0.4, (dt) => { if (c.swing) c.swing.time += dt; });
  c.swing = null;
};
map = grow('tall-grass');
game.player = someone(0, 0);
run(map, 0.1);
swing(game.player, 0);
const cut = stems().filter((s) => s.len < 1);
assert(cut.length > 10, `a swing cuts it (${cut.length})`);
assert(cut.every((s) => s.x > -2 && s.x < 70 / ART_SCALE), 'only in front, within reach');
assert(bursts.includes('cut-grass'), 'and the tops fly off');
run(map, 5);
assert(cut.every((s) => s.len < 0.6), 'it stays cut a while');
map.objects.forEach((obj) => { for (const s of Plants.beds.get(obj).stems) s.wait = Math.min(s.wait, 0.1); });
run(map, PLANTS.grow + 1);
assert(stems().every((s) => s.len === 1 && s.hits === 0), 'then grows back');

// a shrub takes its Toughness in hits
map = grow('shrub', 2);
run(map, 0.1);
swing(game.player, 0);
assert(stems().every((s) => s.len === 1) && stems().some((s) => s.hits === 1), "one hit doesn't cut a shrub");
swing(game.player, 0);
swing(game.player, 0);
assert(stems().some((s) => s.len === 0), 'three do');

// dandelion seeds blow off once
map = grow('dandelions', 1);
game.player = someone(5000, 0);
run(map, 0.1);
const bed = Plants.shown[0];
bursts.length = 0;
for (let i = 0; i < 200; i++) {
  bed.stems[0].hushed = 0;
  Plants.knock(bed.stems[0], bed, 1);
}
assert.strictEqual(bursts.filter((effect) => effect === 'dandelion-seeds').length, 1, 'its seeds go once');

// a shot low over them drags them along, one far over them doesn't
for (const [height, felt] of [[10, true], [200, false]]) {
  map = grow('short-grass');
  run(map, 2);
  const was = stems().map((s) => s.vx);
  Plants.shot({ x: 60, y: 0, height, angle: 0, travelled: 120, stuck: null });
  assert.strictEqual(stems().some((s, i) => s.vx > was[i] + 1), felt, `a shot ${height} px up ${felt ? 'drags' : "doesn't drag"} them`);
}

// a fire on them, on ground that isn't burning: only dry ones catch
for (const [type, catches] of [['tall-grass', false], ['shrub', false], ['wild-wheat', true]]) {
  map = grow(type, 1);
  game.Particles.fireField = { blocks: { size: 1, has: () => true }, cellAt: () => ({ heat: 1, up: 0, fire: 0 }), feed() {}, glowAt() {} };
  game.Fires.effects = [{ spreads: true }];
  game.randomBetween = (a, b) => (a + b) / 2;
  run(map, 3);
  assert.strictEqual(stems().some((s) => s.burnt || s.fire > 0), catches, `${type} ${catches ? 'catches' : "doesn't catch"} off a fire on it`);
}

// on burning ground they burn down, feeding the fire, and are left as burnt stubs
map = grow('tall-grass', 1);
run(map, 0.1);
let fed = 0;
game.Particles.fireField = { blocks: { size: 1, has: () => true }, cellAt: () => null, feed: () => fed++, glowAt() {} };
game.Fires.burningAt = () => ({ spreads: true });
game.randomBetween = (a, b) => (a + b) / 2;
run(map, 3);
assert(fed > 0 && stems().every((s) => s.burnt && s.len < 0.5 && s.fire === 0), 'they burn down');
assert(stems().every((s) => s.wait > 20), 'and take a while to come back');

// feet just above the foot of a house don't lose the cut there, which would put the plants in front of it behind it
const footAt = (row) => ({ x: 0, y: row * ART_SCALE, h: 0 });
game.enemies.length = 0;
game.npcs.length = 0;
game.Remains = { list: [] };
OBJECT_TYPES.house = { height: (20 * ART_SCALE) / TILE };
const street = { standingObjects: () => [{ type: 'house', col: 0, row: 0 }], objectOnScreen: () => true, drops: [], hasFronts: () => false };
const cuts = () => Plants.cutsIn(street, { left: 0, right: 100, top: 0, bottom: 100 }, 0, 60).join();
game.player = footAt(17);
assert.strictEqual(cuts(), '0,20', 'the lower of two close cuts is kept');
game.player = footAt(10);
assert.strictEqual(cuts(), '0,10,20', 'and both when there is room');

// every px of a plant says how far up it is, for its light (lightplants.js), and shrubs are told apart
for (const name of names) {
  const n = 64;
  const bed = Plants.makeBed(OBJECT_TYPES[name], 0, 0, 15);
  const [px, ups] = [new Int32Array(n * n), new Uint8Array(n * n)];
  Object.assign(game.PLANT_PEN, { px, ups, stride: n, at: 0, x0: -24, y0: -40, w: n, h: n });
  for (const s of bed.stems) game.drawStem(bed, s.at);
  const drawn = [...px.keys()].filter((i) => px[i] !== 0);
  assert(drawn.length > 20 && drawn.every((i) => ups[i] > 0), `${name}'s px all have a height`);
  assert(drawn.every((i) => (ups[i] >= game.SHRUB_UP) === (name === 'shrub')), `${name} is ${name === 'shrub' ? '' : 'not '}a shrub to the light`);
  const high = (row) => Math.max(0, ...drawn.filter((i) => Math.floor(i / n) === row).map((i) => ups[i] % game.SHRUB_UP));
  const rows = drawn.map((i) => Math.floor(i / n));
  assert(high(Math.min(...rows)) > high(Math.max(...rows)), `${name}'s top is higher up than its foot`);
}
