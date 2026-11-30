// checks fire (fire.js): every fire particle effect draws frames that never have a lone px or a little
// plus (they read as sparkles), always have some flame, stay inside the box the lighting keeps for an
// object's fire (Fires.reachOf()) however flared up and leaning, and come out the same for the same
// moment. it reacts: someone walking past leans it their way and it stands back up, a swing stokes it
// once, and an arrow going through it flares it and catches fire. people burn: damage in ticks,
// rolling burns it out quicker, water puts it out, lava sets them alight. flammable ground catches,
// spreads, burns out scorched and grows back, and setting someone alight. painting drops a fire every
// so often along a drag.
// run it with node js/squimble-quest/tests/fire-check.js
// no output means it all passed
const assert = require('assert');
const { load, assetFolder } = require('./load');

const warnings = [];
const bursts = [];
class Path2D { lineTo() {} moveTo() {} arc() {} ellipse() {} bezierCurveTo() {} closePath() {} }
const game = load(['config.js', 'utils.js', 'datafiles.js', 'particles.js', 'surface.js', 'fire.js'], {
  console: { warn: (w) => warnings.push(w) }, Path2D, radians: (d) => (d * Math.PI) / 180, loadImage: () => ({}),
  player: null, enemies: [], npcs: [], arrows: [], deltaTime: 16,
});
const { Fires, Burning, FIRE, PARTICLE_EFFECTS, defineParticles, fireRuns, fireLook, paintParticles, ART_SCALE, TILE } = game;
game.Particles.burst = (e, x, y) => bursts.push([typeof e === 'string' ? e : e.shape, x, y]);

for (const [name, settings] of assetFolder('particles')) defineParticles(name, settings);
assert.deepStrictEqual(warnings, []);
const fires = Object.keys(PARTICLE_EFFECTS).filter((name) => PARTICLE_EFFECTS[name].shape === 'fire');
assert(fires.includes('fire') && fires.includes('campfire-fire'), 'the fire effects load');

const pixels = (runs) => {
  const on = new Set();
  for (let i = 0; i < runs.length; i += 4) for (let k = 0; k < runs[i + 2]; k++) on.add(`${runs[i] + k},${runs[i + 1]}`);
  return on;
};
const problems = [];
for (const name of fires) {
  const e = PARTICLE_EFFECTS[name];
  const look = fireLook(e, e.size / ART_SCALE);
  const reach = Fires.reachOf({ fire: name, fireX: 0, fireY: 0 });
  for (let seed = 0; seed < 3; seed++) for (const flare of [0, 0.5, FIRE.most]) for (const lean of [0, look.width * FIRE.maxLean * 1.3, -look.width * FIRE.maxLean * 1.3]) for (const duck of [0, FIRE.maxDuck]) {
    const s = { ...Fires.newState(seed * 977), flare, lean, duck };
    for (let f = 0; f < 8; f++) {
      const time = seed * 3.1 + f / look.rate;
      const runs = fireRuns(look, s, time);
      const on = pixels(runs);
      const at = (x, y) => on.has(`${x},${y}`);
      const where = `${name} seed ${seed} flare ${flare} lean ${lean} duck ${duck} t ${time.toFixed(2)}`;
      if (on.size === 0) problems.push(`${where}: no flame`);
      for (const key of on) {
        const [x, y] = key.split(',').map(Number);
        if (!at(x - 1, y) && !at(x + 1, y) && !at(x, y - 1) && !at(x, y + 1)) problems.push(`${where}: lone px at ${key}`);
        // a middle with all four arms and nothing else round it
        if (at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1) && !at(x - 1, y - 1) && !at(x + 1, y - 1) && !at(x - 1, y + 1) && !at(x + 1, y + 1) && !at(x, y - 2) && !at(x, y + 2) && !at(x - 2, y) && !at(x + 2, y)) problems.push(`${where}: plus at ${key}`);
        if (-y * ART_SCALE > reach.up || (Math.abs(x) + 1) * ART_SCALE > reach.side) problems.push(`${where}: ${key} is outside its box`);
      }
      if (f === 0) assert.deepStrictEqual(fireRuns(look, s, time), runs, 'the same moment draws the same');
    }
  }
}
// small fires (a burning arrow's, ones burning down) still never sparkle
for (let seed = 0; seed < 15; seed++) for (const w of [1, 1.5, 2, 3, 4, 5]) {
  const on = pixels(fireRuns(fireLook(PARTICLE_EFFECTS.fire, w), Fires.newState(seed), seed * 0.37));
  for (const key of on) {
    const [x, y] = key.split(',').map(Number);
    if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => on.has(`${x + dx},${y + dy}`))) problems.push(`width ${w} seed ${seed}: lone px at ${key}`);
  }
}
assert.deepStrictEqual(problems.slice(0, 10), [], `${problems.length} problems`);

// someone walking right past leans it right, and it stands back up once they've gone
const fire = PARTICLE_EFFECTS['campfire-fire'];
const look = fireLook(fire, fire.size / ART_SCALE);
const s = Fires.newState(5);
const walker = { x: -60, y: -28, h: 56, velocity: { x: 170, y: 0 }, swing: null };
let most = 0;
for (let t = 0; t < 0.7; t += 1 / 60) {
  walker.x += 170 / 60;
  Fires.stir(look, s, 1 / 60, 0, 0, [walker], []);
  most = Math.max(most, s.lean);
}
assert(most > 2, `it leans the way they walk (${most})`);
walker.velocity.x = 0;
walker.x = 500;
for (let t = 0; t < 3; t += 1 / 60) Fires.stir(look, s, 1 / 60, 0, 0, [walker], []);
assert(Math.abs(s.lean) < 0.1, `then stands back up (${s.lean})`);

// a swing through it stokes it once, however many frames it's in there, and throws sparks
const swinger = { x: 30, y: -28, h: 56, velocity: { x: 0, y: 0 }, swing: { windingUp: false, weapon: { reach: 60 }, inArc: () => true } };
let peak = 0;
bursts.length = 0;
for (let i = 0; i < 10; i++) {
  Fires.stir(look, s, 1 / 60, 0, 0, [swinger], []);
  peak = Math.max(peak, s.flare);
}
assert(peak > 0.9 && peak <= FIRE.flare, `a swing flares it once (${peak})`);
assert.deepStrictEqual(bursts.map(([name]) => name), [fire.fireSparks]);
assert(s.lean < 0, 'knocked away from whoever swung');
assert(Fires.lightOf({}).glow === 1, 'no state, its light is as it is');

// an arrow flying through it flares it and catches fire, one going over it doesn't
const arrow = (height) => ({ x: 4, y: 6, height, angle: Math.PI, stuck: null, sinking: null, burning: null });
const t = Fires.newState(6);
const through = arrow(20);
Fires.stir(look, t, 1 / 60, 0, 0, [], [through]);
assert(t.flare > 0.3, 'an arrow through it flares it');
assert.strictEqual(through.burning.effect, fire, 'and catches fire');
const u = Fires.newState(7);
const over = arrow(400);
Fires.stir(look, u, 1 / 60, 0, 0, [], [over]);
assert(u.flare === 0 && over.burning === null, 'one high over it does nothing');

// people burning: damage in ticks, rolling burns it out three times as fast, water puts it out, lava
// sets them alight
const grass = { name: 'grass', flammable: true, fuel: 8 };
const stone = { name: 'stone' };
let ground = stone;
// the ground is a 6 x 6 patch of it, with stone round it
const map = { get: (col, row) => (col >= 0 && row >= 0 && col < 6 && row < 6 ? ground : stone), colAt: (x) => Math.floor(x / TILE), rowAt: (y) => Math.floor(y / TILE) };
const person = (extra = {}) => ({ x: 16, y: 0, w: 28, h: 56, velocity: { x: 0, y: 0 }, dead: false, health: 100, roll: null, sink: 0, tile: stone, tileCol: 0, tileRow: 0, burning: null, hurt(n) { this.health -= n; }, ...extra });
const run = (c, seconds) => {
  for (let k = 0; k < seconds * 60; k++) Burning.check(c, map, 1 / 60);
};
const a = person();
game.player = a;
Burning.setAlight(a, 'fire', 4, 10);
run(a, 1.01);
assert(Math.abs(a.health - 90) < 1e-6, `10 a second, in ticks (${a.health})`);
run(a, 3.1);
assert.strictEqual(a.burning, null, 'burnt out after 4 s');
const rolling = person({ roll: { angle: 0, time: 0 } });
Burning.setAlight(rolling, 'fire', 4, 0);
run(rolling, 1.4);
assert.strictEqual(rolling.burning, null, 'rolling puts it out three times as fast');
const wading = person();
Burning.setAlight(wading, 'fire', 4, 0);
wading.tile = { liquid: true, hot: false };
wading.sink = 0.3;
run(wading, 0.05);
assert.strictEqual(wading.burning, null, 'water puts it out');
const inLava = person({ tile: { liquid: true, hot: true, setsAlight: true, burnFire: 'fire', alightFor: 4, burnDamage: 5 }, sink: 0.3 });
run(inLava, 0.5);
assert(inLava.burning && inLava.burning.left > 3.9, 'lava sets them alight, and keeps them burning while they are in it');
Burning.setAlight(inLava, 'not-a-fire', 9, 9);
assert(inLava.burning.left < 4.1, 'only fire effects set anyone alight');

// flammable ground: catches, spreads to the next, burns out scorched, can't burn again till it's grown
// back, and sets whoever's on it alight
ground = grass;
Fires.ground = new WeakMap();
assert(Fires.catchGround(map, 0, 0, PARTICLE_EFFECTS.fire), 'grass catches');
assert(!Fires.catchGround(map, 0, 0, PARTICLE_EFFECTS.fire), 'but only once');
const view = { left: -1000, right: 1000, top: -1000, bottom: 1000 };
const burnFor = (seconds) => {
  for (let k = 0; k < seconds * 60; k++) {
    Fires.clock += 1 / 60;
    Fires.burnGround(map, 1 / 60, view);
  }
};
const standing = person();
game.player = standing;
burnFor(0.1);
Burning.check(standing, map, 1 / 60);
assert(standing.burning, 'burning ground sets whoever is on it alight');
burnFor(6);
assert(Fires.groundOf(map).size > 1, `it spreads (${Fires.groundOf(map).size} tiles)`);
burnFor(10);
const first = Fires.groundOf(map).get('0,0');
assert(first && first.scorched !== null, 'then it burns out scorched');
assert(!Fires.catchGround(map, 0, 0, PARTICLE_EFFECTS.fire), "scorched ground doesn't catch");
burnFor(FIRE.scorched + 20);
assert(!Fires.groundOf(map).has('0,0'), 'and grows back');
ground = stone;
assert(!Fires.catchGround(map, 50, 50, PARTICLE_EFFECTS.fire), "stone doesn't catch");

// painting: a fire every paintEvery px along a drag
bursts.length = 0;
game.Particles.list = [];
paintParticles('fire', null, { x: 0, y: 0 });
paintParticles('fire', { x: 0, y: 0 }, { x: FIRE.paintEvery * 10, y: 0 });
assert.strictEqual(bursts.length, 11, `a fire every ${FIRE.paintEvery} px (${bursts.length})`);
