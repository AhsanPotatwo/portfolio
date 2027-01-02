// checks fire (fire.js): every fire particle effect fed steadily makes a whole flame (tall, no lone
// px, its middle unbroken) that's sorted by where it stands, and two fires side by side run together
// into one. air leans it, a swing stokes it once and throws sparks, an arrow flying through catches
// and one high over doesn't. people burn: damage by the second, rolling burns it out quicker, water puts
// it out, lava and burning ground set them alight. flammable ground catches a px at a time, spreads,
// burns out, can't burn again till it's grown back, and stone doesn't catch. water puts it all out. painting drops a fire
// every so often along a drag.
// run it with node js/squimble-quest/tests/fire-check.js
// no output means it all passed
const assert = require('assert');
const { load, assetFolder } = require('./load');

const warnings = [];
const bursts = [];
class Path2D { lineTo() {} moveTo() {} arc() {} ellipse() {} bezierCurveTo() {} closePath() {} }
const game = load(['config.js', 'utils.js', 'datafiles.js', 'particles.js', 'surface.js', 'fire.js'], {
  console: { warn: (w) => warnings.push(w) }, Path2D, radians: (d) => (d * Math.PI) / 180, loadPicture: () => ({}),
  player: null, enemies: [], npcs: [], arrows: [], deltaTime: 16, OBJECT_TYPES: {}, ARROW: { stickTime: 4 },
});
const { Fires, Burning, FIRE, FireField, PARTICLE_EFFECTS, defineParticles, paintParticles, ART_SCALE, TILE } = game;
game.Particles.burst = (e, x, y) => bursts.push([typeof e === 'string' ? e : e.name ?? e.shape, x, y]);

for (const [name, settings] of assetFolder('particles')) defineParticles(name, settings);
assert.deepStrictEqual(warnings, []);
const fires = Object.keys(PARTICLE_EFFECTS).filter((name) => PARTICLE_EFFECTS[name].shape === 'fire');
assert(fires.includes('fire') && fires.includes('campfire-fire'), 'the fire effects load');

// the px drawn, "x,y" => the base they're sorted by
const drawn = (field) => {
  const on = new Map();
  const g = field.paint(null);
  for (let i = 0; i < g.w * g.h; i++) if (g.colour[i]) on.set(`${g.x0 + (i % g.w)},${g.y0 + Math.floor(i / g.w)}`, g.base[i]);
  return on;
};
const fed = (feeds, steps = 40) => {
  const field = new FireField();
  for (let i = 0; i < steps; i++) {
    field.step();
    for (const [x, e] of feeds) field.feed(x, 0, e.size / ART_SCALE, 1, Fires.numberOf(e));
  }
  return field;
};

for (const name of fires) {
  const e = PARTICLE_EFFECTS[name];
  const tall = ((e.size / ART_SCALE) * e.tall) / 100;
  for (let run = 0; run < 2; run++) {
    const field = fed([[0, e]]);
    const on = drawn(field);
    let top = 0;
    for (const [key, base] of on) {
      const [x, y] = key.split(',').map(Number);
      top = Math.min(top, y);
      assert([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => on.has(`${x + dx},${y + dy}`)), `${name}: lone px at ${key}`);
      assert.strictEqual(base, 0, `${name}: ${key} is sorted by where the fire stands`);
    }
    assert(-top > tall * 0.5, `${name}: tall enough (${-top} px of ${tall.toFixed(1)})`);
    for (let y = -Math.floor(tall / 3); y <= 0; y++) assert(field.heatAt(0, y) > 0, `${name}: its middle is unbroken (${y})`);
  }
}

// two fires side by side burn into each other: one flame from one to the other, not two drawn over
// each other (bits break off the tips on their own, so it's from the bottom of one to the other)
const e = PARTICLE_EFFECTS.fire;
const pair = drawn(fed([[-9, e], [9, e]]));
const seen = new Set();
const flood = ['-5,-1'];
while (flood.length) {
  const key = flood.pop();
  if (seen.has(key) || !pair.has(key)) continue;
  seen.add(key);
  const [x, y] = key.split(',').map(Number);
  flood.push(`${x + 1},${y}`, `${x - 1},${y}`, `${x},${y + 1}`, `${x},${y - 1}`);
}
assert(seen.has('4,-1') && seen.size > pair.size * 0.6, `two fires close by are one (${seen.size} of ${pair.size} px joined)`);

// air leans it the way it blows
const middle = (field) => {
  let sum = 0;
  let n = 0;
  for (const b of field.blocks.values()) for (let i = 0; i < 256; i++) if (b.heat[i] > 0 && (b.by << 4) + (i >> 4) < -4) {
    sum += (b.bx << 4) + (i & 15);
    n++;
  }
  return sum / n;
};
const still = fed([[0, e]], 30);
const windy = new FireField();
for (let i = 0; i < 30; i++) {
  windy.step();
  windy.feed(0, 0, 9, 1, Fires.numberOf(e));
  windy.push(0, 0, 40, 200);
}
assert(middle(windy) > middle(still) + 1.5, `air leans it (${middle(still).toFixed(1)} to ${middle(windy).toFixed(1)})`);

// the map a step at a time: a 6 x 6 patch of ground, stone round it
const planks = { name: 'planks', flammable: true, fuel: 8 };
const stone = { name: 'stone' };
let ground = stone;
const map = { objects: [], get: (col, row) => (col >= 0 && row >= 0 && col < 6 && row < 6 ? ground : stone), colAt: (x) => Math.floor(x / TILE), rowAt: (y) => Math.floor(y / TILE), fuelAt(col, row) { return this.get(col, row).fuel ?? 0; } };
const view = { left: -1000, right: 1000, top: -1000, bottom: 1000 };
const person = (extra = {}) => ({ x: 96, y: 60, w: 28, h: 56, velocity: { x: 0, y: 0 }, dead: false, health: 100, roll: null, sink: 0, drawnUp: (up) => up, tile: stone, burning: null, sear(n) { this.health -= n; }, ...extra });
const field = Fires.fieldOf(game.Particles);
const stepMap = (n) => {
  for (let i = 0; i < n; i++) {
    Fires.clock += 1 / FIRE.steps;
    Fires.stepMap(field, map, view);
  }
};
game.player = person({ x: 5000 });

// a swing through it stokes it once, however long it's in there, and throws sparks
for (let i = 0; i < 30; i++) {
  field.step();
  field.feed(0, 0, 12, 1, Fires.numberOf(PARTICLE_EFFECTS['campfire-fire']));
}
const heat = () => [...field.blocks.values()].reduce((n, b) => n + b.heat.reduce((m, h) => m + h, 0), 0);
const swinger = person({ x: 20, y: -10, swing: { windingUp: false, weapon: { reach: 60 }, inArc: () => true } });
const before = heat();
bursts.length = 0;
Fires.swingThrough(field, map, swinger);
assert(heat() > before * 1.2, `a swing stokes it (${before.toFixed(0)} to ${heat().toFixed(0)})`);
Fires.swingThrough(field, map, swinger);
assert.deepStrictEqual(bursts.map(([name]) => name), ['fire-sparks'], 'once, throwing sparks');

// an arrow flying through it catches fire, one high over it doesn't
const arrow = (height) => ({ x: -40, y: 0, height, angle: 0, stuck: null, sinking: null, burning: null, weapon: { arrowSpeed: 400 } });
const through = arrow(8);
const over = arrow(400);
game.arrows.push(through, over);
for (let i = 0; i < 8; i++) {
  field.feed(0, 0, 12, 1, Fires.numberOf(PARTICLE_EFFECTS['campfire-fire']));
  stepMap(1);
  for (const a of game.arrows) a.x += 20;
}
assert(through.burning?.effect === PARTICLE_EFFECTS.fire, 'an arrow through a campfire carries off fire that spreads');
assert.strictEqual(over.burning, null, 'one high over it does nothing');
game.arrows.length = 0;
field.clear();

// someone on fire carries their flames with them: nothing's left on the map's sheet as they run up
// the screen (it used to leave a trail the shape of them), and the flames lean back as they run
const runner = person({ x: 0, velocity: { x: 170, y: -120 } });
const stander = person({ x: 3000 });
game.player = runner;
game.npcs.push(stander);
Burning.setAlight(runner, 'fire', 99, 0);
Burning.setAlight(stander, 'fire', 99, 0);
const leans = [0, 0];
for (let i = 0; i < 80; i++) {
  runner.x += 8;
  runner.y -= 6;
  stepMap(1);
  if (i >= 20) [runner, stander].forEach((c, k) => (leans[k] += middle(c.burning.field) / 60));
}
assert.strictEqual(field.blocks.size, 0, 'running on fire leaves no trail on the map');
assert(runner.burning.field.blocks.size > 0, 'their own sheet burns');
assert(leans[0] < leans[1] - 1, `their flames lean back as they run (${leans[0].toFixed(1)} to ${leans[1].toFixed(1)} standing)`);
game.player = person({ x: 5000 });
game.npcs.length = 0;

// people burning: damage by the second, rolling burns it out three times as fast, water puts it out, lava
// sets them alight
const run = (c, seconds) => {
  for (let k = 0; k < seconds * 60; k++) Burning.check(c, map, 1 / 60);
};
const a = person();
game.player = a;
Burning.setAlight(a, 'fire', 4, 10);
run(a, 1);
assert(Math.abs(a.health - 90) < 1e-6, `10 a second (${a.health})`);
run(a, 3.1);
assert.strictEqual(a.burning, null, 'burnt out after 4 s');
const rolling = person({ roll: { angle: 0, time: 0 } });
Burning.setAlight(rolling, 'fire', 4, 0);
run(rolling, 1.4);
assert.strictEqual(rolling.burning, null, 'rolling puts it out three times as fast');
const wading = person({ tile: { liquid: true, hot: false }, sink: 0.3 });
Burning.setAlight(wading, 'fire', 4, 0);
run(wading, 0.05);
assert.strictEqual(wading.burning, null, 'water puts it out');
const inLava = person({ tile: { liquid: true, hot: true, setsAlight: true, burnFire: 'fire', alightFor: 4, burnDamage: 5 }, sink: 0.3 });
run(inLava, 0.5);
assert(inLava.burning && inLava.burning.left > 3.9, 'lava sets them alight, and keeps them burning while they are in it');
Burning.setAlight(inLava, 'not-a-fire', 9, 9);
assert(inLava.burning.left < 4.1, 'only fire effects set anyone alight');

// flammable ground: catches a px at a time, spreads, burns out, can't burn again till it's grown back,
// and sets whoever's on it alight
ground = planks;
const g = () => Fires.groundOf(map);
const burning = () => [...g().tiles.values()].reduce((n, t) => n + t.burning, 0);
const burnt = () => [...g().tiles.values()].reduce((n, t) => n + t.state.filter((s) => s === 2).length, 0);
let lit = 0;
for (let x = 90; x < 104; x += 2) lit += Fires.catchGround(map, x, 88, PARTICLE_EFFECTS.fire);
assert(lit > 4, `wood catches (${lit} px)`);
const spot = [...g().tiles.values()][0];
const i = spot.state.indexOf(1);
const n = TILE / ART_SCALE;
const px = { x: spot.col * n + (i % n), y: spot.row * n + Math.floor(i / n) };
assert(!Fires.catchPx(map, px.x, px.y, 0), 'but only once');
const standing = person();
game.player = standing;
Burning.check(standing, map, 1 / 60);
assert(standing.burning, 'burning ground sets whoever is on it alight');
game.player = person({ x: 5000 });
stepMap(FIRE.steps * 3);
assert(burning() > lit * 3, `it spreads (${burning()} px burning)`);
stepMap(FIRE.steps * 4);
assert(burnt() > 50, `burns out (${burnt()} px)`);
assert(g().paint.length > 0, 'leaving scorch to draw');
const out = [...g().tiles.values()].find((t) => t.state.includes(2));
const j = out.state.indexOf(2);
assert(!Fires.catchPx(map, out.col * n + (j % n), out.row * n + Math.floor(j / n), 0), "burnt ground doesn't catch");
assert(field.blocks.size > 0, 'burning ground feeds the fire');
// (stone from here, so what grows back doesn't catch again off what's still burning)
ground = stone;
for (let k = 0; k < 4; k++) stepMap(FIRE.steps * 20);
assert.strictEqual(burnt(), 0, 'and grows back');
assert(!Fires.catchGround(map, 2000, 2000, PARTICLE_EFFECTS.fire), "stone doesn't catch");
// a whole field of it burns as a front, never all at once
ground = planks;
for (let x = -400; x < 400; x += 16) for (let y = -400; y < 400; y += 16) Fires.catchGround(map, x, y, PARTICLE_EFFECTS.fire);
let most = 0;
for (let k = 0; k < FIRE.steps * 12; k++) {
  stepMap(1);
  most = Math.max(most, burning());
}
assert(most > FIRE.mostGround / 4 && most < FIRE.mostGround * 1.15, `a field burning is kept to about ${FIRE.mostGround} px at once (${most})`);
ground = stone;
for (let k = 0; k < 4; k++) stepMap(FIRE.steps * 20);
// water (the water gun, guns.js): puts out burning ground where it lands, leaving it burnt, and the
// flames standing there; more of it grows burnt ground back. an object's fire goes out (its light
// too) and catches again later. soaked people go out and won't catch till they've dried
ground = planks;
for (let x = 90; x < 104; x += 2) Fires.catchGround(map, x, 88, PARTICLE_EFFECTS.fire);
stepMap(FIRE.steps);
assert(burning() > 0 && field.blocks.size > 0, 'a patch burning');
ground = stone;
assert(Fires.douse(map, 96, 88, 60), 'water on it hisses');
assert.strictEqual(burning(), 0, 'and puts it out');
const hotNear = [...field.blocks.values()].some((b) => b.heat.some((h, k) => h > 0 && Math.abs(b.by * 16 + (k >> 4) + b.up[k] - 44) <= 30 && Math.abs(b.bx * 16 + (k & 15) - 48) <= 30));
assert(!hotNear, 'flames standing there too');
assert(burnt() > 0, 'leaving it burnt');
for (let k = 0; k < 40; k++) Fires.douse(map, 96, 88, 60);
assert.strictEqual(burnt(), 0, 'watered, it grows back');
assert(!Fires.douse(map, 96, 88, 60), 'water on nothing burning does nothing');
game.OBJECT_TYPES.camp = { fire: 'campfire-fire', width: 1, height: 1, fireX: 0, fireY: 0 };
const camp = { type: 'camp', col: 0, row: 0 };
map.objects.push(camp);
assert(Fires.douse(map, TILE / 2, TILE, 10), 'a campfire hisses');
assert.strictEqual(Fires.lightOf(camp).glow, 0, 'and goes dark');
Fires.clock += FIRE.dousedFor + 0.1;
assert(Fires.lightOf(camp).glow >= 1, 'till it catches again');
map.objects.length = 0;
const soaked = person();
game.player = soaked;
Burning.setAlight(soaked, 'fire', 4, 0);
Burning.soak(soaked);
assert.strictEqual(soaked.burning, null, 'water puts someone out');
Burning.setAlight(soaked, 'fire', 4, 0);
assert.strictEqual(soaked.burning, null, "and soaked, they won't catch");
run(soaked, FIRE.soaked + 0.1);
Burning.setAlight(soaked, 'fire', 4, 0);
assert(soaked.burning, 'till they dry');
game.player = person({ x: 5000 });


// painting: a fire every paintEvery px along a drag
bursts.length = 0;
game.Particles.list = [];
paintParticles('fire', null, { x: 0, y: 0 });
paintParticles('fire', { x: 0, y: 0 }, { x: FIRE.paintEvery * 10, y: 0 });
assert.strictEqual(bursts.length, 11, `a fire every ${FIRE.paintEvery} px (${bursts.length})`);
