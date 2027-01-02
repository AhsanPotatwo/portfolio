// checks footsteps (Character.footstep() in character.js, FOOTSTEPS in config.js, a tile's
// stepSounds in tiles.js): one each time a foot comes down in the walk animation, the first one quickly, from the tile's sounds without the
// same one twice in a row, none walking into a wall, quieter for others, none out of earshot. run it
// with node js/squimble-quest/tests/footstep-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting } = require('./load');

const played = [];
// heard is how loud Sound.volumeAt() says it is
const game = loadFighting({
  heard: 1,
  playSound: (sound, at, key, options) => played.push({ name: sound.name, at, ...options }),
  Sound: { volumeAt: () => game.heard },
  SOUNDS: { a: { name: 'a', range: 6 }, b: { name: 'b', range: 6 }, c: { name: 'c', range: 6 } },
});
const { Character, FOOTSTEPS, STAND_STILL } = game;

// an endless floor of one tile, with nothing in the way unless wall is true
const tile = { speed: 1, stepSounds: ['a', 'b', 'c'], stepVolume: 1, stepPitch: 1, stepPitchVariety: 0.1, stepRange: 0 };
let wall = false;
const floor = { footing(...at) { return this.get(...at); }, get: () => tile, colAt: () => 0, rowAt: () => 0, moveAlongX: (b, dx) => (wall ? 0 : dx), moveAlongY: (b, dy) => (wall ? 0 : dy), bounds: () => ({ top: -Infinity, bottom: Infinity }) };
function walker(mine = true) {
  const c = new Character(0, 0, { ...game.PLAYER, weapon: null });
  c.camera = mine ? {} : null;
  c.worn = () => [];
  c.world = { map: floor, characters: [c], arrows: [] };
  c.step = (controls, seconds) => { for (let i = 0; i < Math.round(seconds * 60); i++) c.update(controls, 1 / 60, c.world); };
  return c;
}
const right = { move: { x: 1, y: 0 }, aim: null, attack: false };

// a step for every other frame of the walk, on the frame a foot comes down and from that foot
const you = walker();
you.step(right, 1);
const expected = game.PLAYER.walkImage.fps / 2;
assert(Math.abs(played.length - expected) <= 1, `about ${expected.toFixed(1)} steps a second, got ${played.length}`);
for (let i = 1; i < played.length; i++) assert(played[i].name !== played[i - 1].name, 'never the same sound twice in a row');
assert(played.every((p) => p.volume >= FOOTSTEPS.softest && p.volume <= 1 && p.doppler === 0 && p.rate >= 0.9 && p.rate <= 1.1), 'full volume, no doppler, pitch within 10%');

for (const [x, y, first] of [[0, 1, -1], [0, -1, -1], [-1, 0, -1], [1, 0, 1]]) {
  const c = walker();
  for (let i = 0; i < 120; i++) {
    const heard = played.length;
    c.step({ move: { x, y }, aim: null, attack: false }, 1 / 60);
    if (played.length === heard) continue;
    const frame = Math.floor(c.walkedFor() * game.PLAYER.walkImage.fps) % 4;
    assert(frame % 2 === 0 && c.stepSide === (frame === 2 ? first : -first), `walking ${x}, ${y} steps with the foot that came down`);
  }
}

// legs go as slow as the ground makes them, and steps with them
played.length = 0;
tile.speed = 0.5;
const slow = walker();
slow.step(right, 2);
assert(Math.abs(slow.walkedFor() - 1) < 0.2 && Math.abs(played.length - expected) <= 1, 'half as fast on slow ground');
tile.speed = 1;

// the first step comes a frame of the walk after starting again
played.length = 0;
you.step(STAND_STILL, 0.5);
you.step(right, 1 / game.PLAYER.walkImage.fps + 0.02);
assert.strictEqual(played.length, 1, 'first step comes quickly');

// silent walking into a wall, with one sound, for others quieter, and out of earshot not at all
played.length = 0;
wall = true;
you.step(right, 1);
assert.strictEqual(played.length, 0, 'walking into a wall makes no steps');
wall = false;
tile.stepSounds = ['a'];
you.step(right, 1);
assert(played.length > 2 && played.every((p) => p.name === 'a'), 'one sound plays every step');
played.length = 0;
walker(false).step(right, 1);
assert(played.length > 2 && played.every((p) => p.volume <= FOOTSTEPS.othersVolume), "others' steps are quieter");
played.length = 0;
game.heard = 0;
walker(false).step(right, 1);
assert.strictEqual(played.length, 0, 'none out of earshot');

// ---------- footprints (footprints.js) ----------
const soft = loadFighting({ TILE: 32, ART_SCALE: 2, OBJECT_TYPES: { rug: { standing: false }, tree: { standing: true } }, Wakes: { follow: () => 0 }, SOUNDS: {} }, ['footprints.js']);
const { Footprints, PRINTS } = soft;
// sand left of x 320 with no step sounds, then grass
let lying = [];
const sand = { speed: 1, prints: 1 };
const grass = { speed: 1, prints: 0 };
const beach = { ...floor, get: (col) => (col < 10 ? sand : grass), colAt: (x) => Math.floor(x / 32), rowAt: (y) => Math.floor(y / 32), moveAlongX: (b, dx) => dx, moveAlongY: (b, dy) => dy, objectsAt: () => lying };
function walkOn(x, controls, seconds, settings = {}) {
  Footprints.clear();
  const c = new soft.Character(x, 0, { ...soft.PLAYER, weapon: null, ...settings });
  c.worn = () => [];
  for (let i = 0; i < Math.round(seconds * 60); i++) c.update(controls, 1 / 60, { map: beach, characters: [c], arrows: [] });
  return Footprints.list;
}
const trail = walkOn(-300, right, 2);
assert(trail.length >= 6, `silent sand still takes prints, got ${trail.length}`);
for (let i = 1; i < trail.length; i++) assert(trail[i].y !== trail[i - 1].y, 'left and right feet take turns');
for (let i = 2; i < trail.length; i++) assert.strictEqual(trail[i].y, trail[i - 2].y, 'each foot keeps to its own line');
Footprints.update(PRINTS.life + 0.01);
assert.strictEqual(Footprints.list.length, 0, 'they fill in');
assert.strictEqual(walkOn(-300, right, 2, { printSize: 0 }).length, 0, 'a size of 0 leaves none');
const edge = walkOn(200, right, 2);
assert(edge.length > 0 && edge.every((p) => (p.x + 14) * 2 <= 320), 'none reach onto the grass');
lying = [{ type: 'tree' }];
assert(walkOn(-300, right, 1).length > 0, 'a standing thing does not stop them');
lying = [{ type: 'rug' }];
assert.strictEqual(walkOn(-300, right, 1).length, 0, 'none on a rug');
lying = [];
// ---------- films of something oily (a liquid with a sheen) ----------
const { FILMS } = soft;
const elixir = { ...grass, liquid: true, sink: 0.35, sheen: 1 };
const water = { ...grass, liquid: true, sink: 0.35, sheen: 0 };
// a pool up to x 0, of pool, then grass, with water from x 800 to 960
let pool = elixir;
const shore = { ...beach, get: (col) => (col < 0 ? pool : col >= 25 && col < 30 ? water : grass) };
function wadeOut(seconds, settings = {}) {
  Footprints.clear();
  const c = new soft.Character(-60, 0, { ...soft.PLAYER, weapon: null, ...settings });
  c.worn = () => [];
  for (let i = 0; i < Math.round(seconds * 60); i++) c.update(right, 1 / 60, { map: shore, characters: [c], arrows: [] });
  return c;
}
let wader = wadeOut(4.5);
assert.strictEqual(Footprints.list.length, 0, 'no hollows in grass');
assert.strictEqual(Footprints.films.length, FILMS.steps, 'a few steps of it, then no more');
assert(Footprints.films.every((f) => f.x * 2 >= 0 && f.px.length > 0), 'none on the pool itself');
for (let i = 1; i < FILMS.steps; i++) assert(Footprints.films[i].strength < Footprints.films[i - 1].strength, 'each fainter than the last');
Footprints.update(FILMS.life + 0.01);
assert.strictEqual(Footprints.films.length, 0, 'they dry up');
pool = water;
wadeOut(3);
assert.strictEqual(Footprints.films.length, 0, 'none out of water');
pool = elixir;
wadeOut(3, { printSize: 0 });
assert.strictEqual(Footprints.films.length, 0, 'none without feet');
// water washes it off
wader = wadeOut(0.3);
assert.strictEqual(wader.oily, FILMS.steps, 'it sticks while wading');
wader.x = 850;
wader.update(right, 1 / 60, { map: shore, characters: [wader], arrows: [] });
assert.strictEqual(wader.oily, 0, 'and water washes it off');

// the light's always from up the screen: a print's top row is in shade whichever way it's turned
for (const shape of ['across', 'down', 'slant']) for (const flip of [false, true]) {
  const px = soft.printPx(shape, flip, flip);
  assert(px.filter((p) => p.y === 0).every((p) => p.kind === 'd') && px.some((p) => p.kind === 'l'), `${shape} is lit from up the screen`);
}
// the broad toe end leads whichever way it's walking, and bigger feet leave bigger prints
const across = (px, y) => px.filter((p) => p.y === y && p.kind !== 'l').length;
const toesDown = soft.printPx('down', false, false);
const toesUp = soft.printPx('down', false, true);
assert(across(toesDown, 7) > across(toesDown, 0) && across(toesUp, 0) > across(toesUp, 7), 'toes lead');
assert.strictEqual(Math.max(...soft.printPx('across', false, false, 1.5).map((p) => p.x)) + 1, 21, 'bigger feet, bigger prints');

// ---------- dust (stepParticles in tiles.js) ----------
const puffs = [];
const dusty = loadFighting({ TILE: 32, ART_SCALE: 2, OBJECT_TYPES: {}, Particles: { burst: (name, x, y, { angle }) => puffs.push({ name, x, y, angle }) }, Rain: { damp: 0 } }, ['footprints.js']);
const kicker = { x: 0, y: 0, stepSide: 1, velocity: { x: 100, y: 0 }, feetBox: () => ({ x: -10, y: -4, w: 20, h: 8 }) };
const kick = (effects) => {
  puffs.length = 0;
  dusty.Character.prototype.kickUp.call(kicker, effects);
  return puffs;
};
assert(kick(['dust']).length === 1 && puffs[0].x < 0 && Math.cos(puffs[0].angle) < 0, 'behind them, going back');
assert.strictEqual(kick(null).length, 0, 'none off ground without any');
dusty.Rain.damp = 1;
assert.strictEqual(kick(['dust']).length, 0, 'none off wet ground');
dusty.Rain.damp = 0;
kicker.velocity = { x: 0, y: 0 };
assert.strictEqual(kick(['dust']).length, 0, 'none standing still');
