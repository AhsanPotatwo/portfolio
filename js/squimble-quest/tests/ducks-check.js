// checks ducks.js: they stay on the water, the ducklings keep up with the first, nobody can walk through one however
// fast they come, they take off when something lands by them, come over when you stand still and sleep at night.
// run it with node js/squimble-quest/tests/ducks-check.js
// no output means it all passed
const assert = require('assert');
const { load, asset } = require('./load');

const heard = [];
const still = { x: 0, y: 0 };
const game = load(['config.js', 'utils.js', 'objects.js', 'critters.js', 'ducks.js'], {
  DataFiles: { register() {} },
  Editor: { active: false },
  Lighting: { darkness: 0 },
  Surface: { ringAt() {}, plop: (tile, x, y, size) => game.Ducks.landed(x, y, size) },
  Wakes: { follow() {} },
  lerp: (a, b, t) => a + (b - a) * t,
  playSound: (name) => heard.push(name),
  player: { x: 5000, y: 5000, w: 32, h: 56, velocity: still, swing: null }, enemies: [], npcs: [],
});
const { Ducks, DUCKS, TILE, player } = game;
game.defineObject('duck-house', asset('objects/duck-house.json'));

// a pond 20 tiles by 14 with a post in it, and a house at its top
const houses = [{ type: 'duck-house', col: -1, row: -6 }];
const map = {
  builtObjects: () => houses,
  colAt: (x) => Math.floor(x / TILE), rowAt: (y) => Math.floor(y / TILE),
  get: (col, row) => ({ liquid: col >= -10 && col < 10 && row >= -7 && row < 7 }),
  isSolid: (col, row) => (col === 3 && row === 1) || (row === -6 && (col === -1 || col === 0)),
};
const about = () => Ducks.list.filter((d) => d.doing !== 'fly' && d.doing !== 'under');
const run = (seconds, each) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    each?.(t);
    Ducks.update(1 / 60, map);
    for (const d of about()) {
      assert([d.x, d.y, d.vx, d.vy].every(Number.isFinite), 'every duck is somewhere');
      assert(Ducks.open(d.x, d.y, d.r), `none leave the water (${d.kind} at ${d.x}, ${d.y})`);
    }
  }
};

run(1);
assert.strictEqual(Ducks.list.length, DUCKS.ducks + DUCKS.ducklings);
const seen = new Set();
let lost = 0;
run(120, () => {
  for (const d of Ducks.list) {
    seen.add(d.doing);
    if (d.small && Math.hypot(d.x - d.ahead.x, d.y - d.ahead.y) > 120) lost++;
  }
});
assert(['float', 'dabble', 'preen', 'stretch'].every((doing) => seen.has(doing)), `left alone they do a bit of everything (${[...seen]})`);
assert(lost < 400, `the ducklings keep up (${lost})`);
assert(heard.includes('quack') && heard.includes('cheep'), 'and they talk');

// wading, then running, at whichever's nearest
for (const speed of [95, 220]) {
  run(60);
  Object.assign(player, { x: -250, y: 0, velocity: { x: 0, y: 0 } });
  let least = Infinity;
  run(12, () => {
    const [near] = about().sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y - 28) - Math.hypot(b.x - player.x, b.y - player.y - 28));
    if (!near) return;
    const a = Math.atan2(near.y - player.y - 28, near.x - player.x);
    player.velocity = { x: Math.cos(a) * speed, y: Math.sin(a) * speed };
    player.x = Math.max(-310, Math.min(310, player.x + player.velocity.x / 60));
    player.y = Math.max(-240, Math.min(180, player.y + player.velocity.y / 60));
    least = Math.min(least, Math.hypot(near.x - player.x, near.y - player.y - 28));
  });
  assert(least > 14, `nobody gets through one at ${speed} px/s (${least.toFixed(1)} px)`);
}
Object.assign(player, { x: 5000, y: 5000, velocity: still });
run(8);

const duck = Ducks.list.find((d) => !d.small && d.doing !== 'fly');
Ducks.landed(duck.x + 6, duck.y, 10);
assert.strictEqual(duck.doing, 'fly', 'something landing by it and it is off');
run(4);
assert.notStrictEqual(duck.doing, 'fly', 'and it comes down');

// on the bank, not moving
run(30);
for (const d of Ducks.list) d.bored = 0;
Object.assign(Ducks.list[0], { x: 120, y: -3 * TILE, doing: 'float', to: null, z: 0 });
Object.assign(player, { x: Ducks.list[0].x, y: -7 * TILE - 8 - 28 });
if (Math.abs(player.x) > 280) player.x = 280 * Math.sign(player.x);
let came = false;
run(25, () => { came ||= Ducks.list.some((d) => d.look === player); });
assert(came, 'they come to see what you have got');
player.x = 5000;

game.Lighting.darkness = 1;
run(120);
assert(Ducks.list.filter((d) => !d.small).every((d) => d.doing === 'asleep'), 'and they sleep at night');

houses.length = 0;
run(0.1);
assert.strictEqual(Ducks.list.length, 0, 'no house, no ducks');
