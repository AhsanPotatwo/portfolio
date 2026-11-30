// checks fire (fire.js): every file in fires/ loads with no unknown settings, a frame never has a lone
// px or a little plus (they read as sparkles), always has some flame, stays inside the box the lighting
// keeps for it (Fires.reachOf()) however flared up and leaning, and comes out the same for the same
// moment. and it reacts: someone walking past leans it their way and it stands back up, a swing stokes
// it once, and an arrow going through it flares it.
// run it with node js/squimble-quest/tests/fire-check.js
// no output means it all passed
const assert = require('assert');
const { load, assetFolder } = require('./load');

const warnings = [];
const bursts = [];
class Path2D { lineTo() {} moveTo() {} arc() {} ellipse() {} bezierCurveTo() {} closePath() {} }
const game = load(['config.js', 'utils.js', 'datafiles.js', 'particles.js', 'surface.js', 'fire.js'], { console: { warn: (w) => warnings.push(w) }, Path2D, radians: (d) => (d * Math.PI) / 180, loadImage: () => ({}) });
const { Fires, FIRE, FIRE_TYPES, defineFire, fireRuns, ART_SCALE } = game;
game.Particles.burst = (name) => bursts.push(name);

for (const [name, settings] of assetFolder('fires')) defineFire(name, settings);
assert.deepStrictEqual(warnings, []);
assert(Object.keys(FIRE_TYPES).length > 0);

const pixels = (runs) => {
  const on = new Set();
  for (let i = 0; i < runs.length; i += 4) for (let k = 0; k < runs[i + 2]; k++) on.add(`${runs[i] + k},${runs[i + 1]}`);
  return on;
};
const problems = [];
for (const [name, fire] of Object.entries(FIRE_TYPES)) {
  const reach = Fires.reachOf({ fire: name, fireX: 0, fireY: 0 });
  for (let seed = 0; seed < 12; seed++) for (const flare of [0, 0.5, FIRE.most]) for (const lean of [0, fire.width * FIRE.maxLean * 1.3, -fire.width * FIRE.maxLean * 1.3]) for (const duck of [0, FIRE.maxDuck]) {
    const s = { ...Fires.newState(seed * 977), flare, lean, duck };
    for (let f = 0; f < 24; f++) {
      const time = seed * 3.1 + f / fire.rate;
      const runs = fireRuns(fire, s, time);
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
      assert.deepStrictEqual(fireRuns(fire, s, time), runs, 'the same moment draws the same');
    }
  }
}
assert.deepStrictEqual(problems.slice(0, 10), [], `${problems.length} problems`);

// someone walking right past leans it right, and it stands back up once they've gone
const fire = FIRE_TYPES.campfire;
const s = Fires.newState(5);
const walker = { x: -60, y: -28, h: 56, velocity: { x: 170, y: 0 }, swing: null };
let most = 0;
for (let t = 0; t < 0.7; t += 1 / 60) {
  walker.x += 170 / 60;
  Fires.stir(fire, s, 1 / 60, 0, 0, [walker], []);
  most = Math.max(most, s.lean);
}
assert(most > 2, `it leans the way they walk (${most})`);
walker.velocity.x = 0;
walker.x = 500;
for (let t = 0; t < 3; t += 1 / 60) Fires.stir(fire, s, 1 / 60, 0, 0, [walker], []);
assert(Math.abs(s.lean) < 0.1, `then stands back up (${s.lean})`);

// a swing through it stokes it once, however many frames it's in there, and throws sparks
const swinger = { x: 30, y: -28, h: 56, velocity: { x: 0, y: 0 }, swing: { windingUp: false, weapon: { reach: 60 }, inArc: () => true } };
let peak = 0;
for (let i = 0; i < 10; i++) {
  Fires.stir(fire, s, 1 / 60, 0, 0, [swinger], []);
  peak = Math.max(peak, s.flare);
}
assert(peak > 0.9 && peak <= FIRE.flare, `a swing flares it once (${peak})`);
assert.deepStrictEqual(bursts, [fire.sparks]);
assert(s.lean < 0, 'knocked away from whoever swung');
assert(Fires.lightOf({}).glow === 1, 'no state, its light is as it is');

// an arrow flying through it flares it, one going over it doesn't
const t = Fires.newState(6);
Fires.stir(fire, t, 1 / 60, 0, 0, [], [{ x: 4, y: 6, height: 20, angle: Math.PI, stuck: null, sinking: null }]);
assert(t.flare > 0.3, 'an arrow through it flares it');
const u = Fires.newState(7);
Fires.stir(fire, u, 1 / 60, 0, 0, [], [{ x: 4, y: 6, height: 400, angle: Math.PI, stuck: null, sinking: null }]);
assert.strictEqual(u.flare, 0, 'one high over it does nothing');
