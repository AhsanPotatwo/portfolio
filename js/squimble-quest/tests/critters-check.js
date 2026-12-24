// checks critters.js and trees: butterflies get to a flower and land, and leave when someone comes up,
// birds come down, peck about near where they landed and all go when someone's near, none of them are about
// on a map with no plants, birds sing from the trees by day and crickets chirp at night but not in an area of
// its own or right by you, a tree leans with the gusts and goes see-through only while you're behind it.
// run it with node js/squimble-quest/tests/critters-check.js
// no output means it all passed
const assert = require('assert');
const { load, asset } = require('./load');

const heard = [];
const game = load(['config.js', 'utils.js', 'objects.js', 'plants.js', 'critters.js'], {
  console,
  DataFiles: { register() {} },
  Editor: { active: false },
  Particles: { burst() {} },
  PLACES: { outside: { weather: true } },
  placeOf: () => 'outside',
  worldOf: () => ({ weather: [] }),
  Lighting: { darkness: 0 },
  Graphics: { now: { plants: 1 } },
  playSound: (name, at) => heard.push([name, at]),
  areaAmount: (area, x) => (x < area.right ? 1 : 0),
  tileHash: (col, row) => Math.abs(col * 7 + row * 5), // tiles.js
  fireNoise: (x) => 0.5 + 0.5 * Math.sin(x),
  player: { x: 5000, y: 5000, w: 32, h: 64 }, enemies: [], npcs: [],
});
const { Critters, Plants, CRITTERS, TILE } = game;
for (const name of ['daisies', 'tree']) game.defineObject(name, asset(`objects/${name}.json`));

const view = { left: -400, right: 400, top: -300, bottom: 300 };
const map = { get: () => ({}), colAt: (x) => Math.floor(x / TILE), rowAt: (y) => Math.floor(y / TILE), isSolid: () => false, builtObjects: () => [] };
const plants = Array.from({ length: 40 }, (_, i) => ({ type: 'daisies', col: (i % 10) * 2 - 10, row: Math.floor(i / 10) * 3 - 6 }));
const run = (seconds, each) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    Critters.update(1 / 60, map, view);
    each?.();
  }
};

Plants.index = { map, plants: [] };
run(20);
assert(!Critters.butterflies.length && !Critters.birds.length, 'nothing lives on a map with no plants');

Plants.index = { map, plants };
let landed = 0;
let pecking = 0;
run(60, () => {
  landed += Critters.butterflies.filter((b) => b.sit > 0 && b.t > 10).length;
  for (const b of Critters.birds) {
    if (b.state !== 'ground') continue;
    pecking++;
    assert(Math.abs(b.x - b.to.x) < 40, 'birds stay about where they came down');
  }
});
assert(Critters.butterflies.length === Math.min(CRITTERS.butterflies, plants.length / CRITTERS.flowersEach), 'as many butterflies as the flowers feed');
assert(landed > 60, 'they land on flowers');
assert(pecking > 60 && Critters.birds.length, 'birds come down and stay');
assert([...Critters.butterflies, ...Critters.birds].every((c) => [c.x, c.y, c.z].every(Number.isFinite)), 'everyone is somewhere');

const bird = Critters.birds[0];
Object.assign(game.player, { x: bird.x + 40, y: bird.y - 32 });
run(1);
assert(Critters.birds.every((b) => b.state === 'up' && b.way === Math.sign(b.x - game.player.x)), 'they all go, away from you');
run(6);
assert(!Critters.birds.some((b) => b.state === 'up'), 'and are gone');

const sitting = Critters.butterflies[0];
Object.assign(sitting, { sit: 5 });
Object.assign(game.player, { x: sitting.x + 10, y: sitting.y - 32 });
Critters.update(1 / 60, map, view);
assert.strictEqual(sitting.sit, 0, 'a butterfly takes off when you come up to it');

// trees
const frames = new Set();
for (let i = 0; i < 3000; i++) {
  Plants.clock = i / 20;
  frames.add(Plants.swayFrame(0, 0, { frames: 7 }, map));
}
assert([...frames].every((f) => Number.isInteger(f) && f >= 0 && f < 7) && frames.size >= 5, 'bunting swings all the way over and back');
const tree = { type: 'tree', col: 0, row: 0 };
map.objectBox = () => ({ x0: -50, y0: -150, x1: 114, y1: TILE });
const alpha = (x, feet) => Plants.treeAlpha(tree, map, { x, y: feet - 32, h: 64 });
assert.strictEqual(alpha(32, TILE + 4), 1, 'solid while you stand in front of it');
assert.strictEqual(alpha(300, 0), 1, 'and off to the side');
assert(Math.abs(alpha(32, -20) - game.PLANTS.seeThrough) < 1e-9, 'see-through while you are behind it');

assert.strictEqual(Plants.treeOpening(tree, map, { x: 32, y: TILE - 28, h: 64 }), null, 'whole while you stand in front of it');
const opening = Plants.treeOpening(tree, map, { x: 32, y: -52, h: 64 });
assert(opening.x === 32 && opening.y === -52 && opening.much > 0.5, 'and opens where you are');

// trees blow about smoothly: never far from one frame to the next, their feet stay put, and a shake settles
map.builtObjects = () => [];
const leans = [];
for (let i = 0; i < 1800; i++) {
  Plants.clock = i / 60;
  leans.push(Plants.leanAt(Plants.swayOf(tree, map), 1));
}
assert(Math.max(...leans) - Math.min(...leans) > 2, 'a tree leans with the gusts');
assert(leans.every((v, i) => !i || Math.abs(v - leans[i - 1]) < 0.5), 'without jumping');
assert.strictEqual(Plants.leanAt(Plants.swayOf(tree, map), 0), 0, 'from its roots');
const shook = { type: 'tree', col: 1, row: 1 };
map.builtObjects = () => [shook];
Plants.clock = 0;
Plants.shake(shook, 1, map);
const swing = (after) => {
  Plants.clock = after;
  return Math.abs(Plants.swayOf(shook, map).lean - Plants.swayOf({ ...shook }, map).lean);
};
assert(Array.from({ length: 20 }, (_, i) => swing(i / 40)).some((d) => d > 1), 'a shaken tree rocks');
assert(Array.from({ length: 20 }, (_, i) => swing(3 + i / 40)).every((d) => d < 0.01), 'and settles');

// its px are only ever moved over: the second of two 20 x 40 trees on a sheet, a trunk with leaves on it
const sheet = new Uint32Array(40 * 40);
for (let y = 0; y < 40; y++) for (let x = 0; x < 20; x++) if (y < 20 ? x > 4 && x < 15 : x > 7 && x < 12) sheet[y * 40 + x] = 100 + x, sheet[y * 40 + 20 + x] = 200 + x;
const blown = new Uint32Array(20 * 40);
game.blowPx(sheet, 40, 20, 20, 40, { time: 3, phase: 1, much: 1, lean: 3, whip: 0.5 }, blown);
assert(blown.every((v) => v === 0 || v >= 200), 'a tree is only made of its own px');
assert(blown.subarray(39 * 20).every((v, x) => v === (x > 7 && x < 12 ? 200 + x : 0)), 'and its foot stays where it is');
assert(blown.slice(0, 20 * 10).some((v, i) => v !== sheet[Math.floor(i / 20) * 40 + 20 + (i % 20)]), 'while its top moves');
// a wide one after it still has its right side
const wide = new Uint32Array(60 * 40);
game.blowPx(new Uint32Array(60 * 40).fill(5), 60, 0, 60, 40, { time: 3, phase: 1, much: 1, lean: 0, whip: 0 }, wide);
assert(wide.filter((v) => v === 5).length > wide.length * 0.9, 'all of a wide tree is drawn');

// what you only hear, with a quiet area on the left half of the map
Object.assign(game.player, { x: 0, y: 0 });
map.areas = [{ right: 0 }];
map.builtObjects = () => [{ type: 'tree', col: 6, row: 0 }, { type: 'tree', col: -6, row: 0 }];
heard.length = 0;
run(60);
assert(heard.length > 4 && heard.every(([name]) => CRITTERS.songs.includes(name)), 'birds sing by day, and crickets don\'t');
assert(heard.every(([, at]) => at.x > 0), 'nothing sings in an area of its own');
game.Lighting.darkness = 1;
run(5);
heard.length = 0;
run(30);
assert(heard.length > 20 && heard.every(([name]) => name === 'cricket'), 'only crickets at night');
assert(heard.every(([, at]) => at.x > 0), 'nor do they chirp in one');
for (const c of Critters.crickets) Object.assign(c, { x: 10, y: 10, wait: 0 });
heard.length = 0;
run(2);
assert(!heard.some(([, at]) => at.x === 10), 'they hush when you\'re close');
