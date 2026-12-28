// checks heldlights.js: each light item has a look whose picture is whole, it's held where an arm reaches and
// its light's at its lamp on every side, a lantern swings back when they set off and hangs still after they've
// stopped, and it's tucked in with them for a roll. run it with node js/squimble-quest/tests/heldlights-check.js
// no output means it all passed
const assert = require('assert');
const { load, asset, assetFolder } = require('./load');

const game = load(['config.js', 'utils.js', 'art.js', 'swings.js', 'batting.js', 'guns.js', 'heldlights.js'], {
  Arrow: class {}, constrain: (v, low, high) => Math.min(high, Math.max(low, v)), radians: (deg) => (deg * Math.PI) / 180, TWO_PI: Math.PI * 2,
  millis: () => game?.now * 1000, player: null, enemies: [], npcs: [],
});
game.now = 0;
const { HeldLights, HELD_LIGHTS, ART_SCALE, PLAYER } = game;

const lights = assetFolder('items').filter(([, item]) => item.heldLight);
assert.deepStrictEqual(lights.map(([name]) => name).sort(), ['flashlight', 'lantern', 'torch']);
for (const [name, item] of lights) {
  const look = HELD_LIGHTS[item.heldLight];
  assert(look && item.light, `${name} has a look and a light`);
  for (const row of look.rows) {
    assert.strictEqual(row.length, look.rows[0].length, `${name}'s rows are the same length`);
    for (const letter of row) assert(letter === '.' || look.colours[letter], `${name} has no colour ${letter}`);
  }
  if (look.fire) assert(asset(`particles/${look.fire}.json`).shape === 'fire', `${name} burns a fire`);
}

const holder = (name, item = { name, heldLight: name }) => ({ x: 0, y: 0, h: 56, w: 28, settings: PLAYER, velocity: { x: 0, y: 0 }, facing: { x: 0, y: 1 }, aimAngle: Math.PI / 2, walking: false, walkedFor: () => 0, rolling: () => false, heldItem: () => item });
assert.strictEqual(HeldLights.at({ ...holder('torch'), heldItem: () => ({ name: 'sword' }) }), null, 'a sword gives no light');
for (const [name] of lights) {
  for (const [fx, fy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, -1]]) {
    const c = Object.assign(holder(name), { facing: { x: fx, y: fy }, aimAngle: Math.atan2(fy, fx) });
    HeldLights.at(c);
    game.now += 1;
    const at = HeldLights.at(c);
    const where = `${name} facing ${fx}, ${fy}`;
    assert(at.out === 1 && Math.hypot(at.x, at.y) < 16, `${where} is in reach`);
    assert(Math.hypot(at.lamp.x / ART_SCALE - at.x, at.lamp.y / ART_SCALE - at.y) < 14, `${where} shines from its lamp`);
    if (fx) assert(Math.sign(at.lamp.x) === fx, `${where} is in front of them`);
  }
}

// a flashlight's beam comes straight out of its lens every way they aim, and by a wall it's out of it and still in line
for (let deg = 0; deg < 360; deg += 15) {
  const c = Object.assign(holder('flashlight'), { aimAngle: (deg * Math.PI) / 180, sunkBy: () => 0 });
  const { lamp } = HeldLights.at(c);
  const feet = 26;
  const map = (wall) => ({ colAt: (x) => x, rowAt: (y) => y, isSolid: (x, y) => y < wall });
  const aside = (at) => Math.abs(at.x * Math.sin(c.aimAngle) - (at.y + feet) * Math.cos(c.aimAngle));
  const open = HeldLights.beamStart(c, lamp, feet, map(-999));
  assert(Math.hypot(open.x - lamp.x, open.y + feet - lamp.y) < 0.01, `the beam starts at the lens aimed ${deg}`);
  const near = HeldLights.beamStart(c, lamp, feet, map(-10));
  assert(near.y + feet >= -10 && aside(near) < 0.01, `it's in line with a wall behind aimed ${deg}`);
  assert(HeldLights.beamStart(c, lamp, feet, map(20)).y + feet >= 20, `it's not in the wall up against it aimed ${deg}`);
}

// a lantern, setting off to the right, stopping, then left hanging
const c = holder('lantern');
game.player = c;
const run = (seconds) => {
  let [low, high] = [0, 0];
  for (let t = 0; t < seconds; t += 1 / 60) {
    game.now += 1 / 60;
    HeldLights.update(1 / 60);
    low = Math.min(low, c.lightOut.angle);
    high = Math.max(high, c.lightOut.angle);
  }
  return [low, high];
};
run(0.5);
assert.strictEqual(c.lightOut.angle, 0, 'it hangs straight down');
c.velocity.x = 170;
assert(run(0.3)[0] < -0.2, 'thrown back as they set off');
run(2);
c.velocity.x = 0;
assert(run(0.3)[1] > 0.1, 'and forward as they stop');
run(5);
assert.strictEqual(c.lightOut.angle, 0, 'then it hangs still');

// rolling, every light comes from the middle of them with its lamp hidden, and goes back out to it after
for (const [name] of lights) {
  const roller = game.player = holder(name);
  HeldLights.update(1 / 60);
  roller.rolling = () => true;
  for (let i = 0; i < 10; i++) HeldLights.update(1 / 60);
  const rolled = HeldLights.at(roller);
  assert(rolled.tucked === 1 && Math.hypot(rolled.shine.x, rolled.shine.y) === 0, `${name}'s tucked in for a roll`);
  assert(HeldLights.beamStart({ ...roller, sunkBy: () => 0 }, rolled.shine, 26, { colAt: (x) => x, rowAt: (y) => y, isSolid: () => false }).x === 0, `${name} shines from the middle of them`);
  roller.rolling = () => false;
  for (let i = 0; i < 20; i++) HeldLights.update(1 / 60);
  const { tucked, shine, lamp } = HeldLights.at(roller);
  assert(tucked === 0 && shine.x === lamp.x && shine.y === lamp.y, `${name}'s back out after`);
}
