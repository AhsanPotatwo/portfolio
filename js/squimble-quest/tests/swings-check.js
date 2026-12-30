// checks how swings move in the hands (swings.js): a swing carries past the end of its arc and settles
// back, the next hit of a combo starts from where the last one left the weapon, it's put away once the
// combo runs out, a jab never pokes past what it hit, and changing weapon or rolling drops it. run it with
// node js/squimble-quest/tests/swings-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, FLAT_FLOOR: floor, asset } = require('./load');

const game = loadFighting({ TWO_PI: Math.PI * 2, hexToRgb: () => [0, 0, 0], Particles: { burst: () => {} } });
const { Character, PLAYER, STAND_STILL, swingPose, angleDifference } = game;
const weaponOf = (name) => game.makeWeapon(asset(`items/${name}.json`).weapon, name);
const deg = (a, b) => (angleDifference(a, b) * 180) / Math.PI;
const dt = 1 / 60;

function fighter(weapon, targets = []) {
  const c = Object.assign(new Character(0, 0, PLAYER), { currentWeapon: () => weapon, targets: () => targets });
  const world = { map: floor, characters: [c, ...targets], arrows: [] };
  c.step = (attack = false) => c.update({ ...STAND_STILL, aim: { x: 100, y: 0 }, attack }, dt, world);
  return c;
}
const out = (c) => c.swing ?? c.follow;

// the first swing: past the end of its arc, then back to it
const sword = weaponOf('sword');
const c = fighter(sword);
c.step(true);
let furthest = -Infinity;
while (c.attackCooldown > 0) {
  furthest = Math.max(furthest, deg(swingPose(out(c)).angle, 0));
  c.step();
}
const half = sword.arc / 2;
assert(furthest > half + 2 && furthest < half + 25, `carried a bit past its arc (${furthest.toFixed(1)} of ${half})`);
const rested = swingPose(out(c)).angle;
assert(Math.abs(deg(rested, 0) - half) < 1, 'and settles on the end of it');

// the next one starts there and comes back
c.step(true);
assert(c.swing.backhand, 'the next one goes back the other way');
assert(Math.abs(angleDifference(c.swing.from, rested)) < 1e-6, 'from where the last one stopped');
c.swing.time = 0;
assert(Math.abs(deg(swingPose(c.swing).angle, rested)) < 1e-6, 'without jumping');

// left alone it's put away once the combo can't carry on
while (c.comboLeft > 0) {
  assert(out(c), 'still out while the combo can carry on');
  c.step();
}
for (let t = 0; t < 0.2; t += dt) c.step();
assert.strictEqual(out(c), null, 'put away');

// hits land as the blade gets there: the near side of the arc first, everything in it by the end, even
// in one slow frame
const at = (x, y) => Object.assign(new Character(x, y, PLAYER), { hitParticles: null, die() {}, bodyBox() { return { x: this.x, y: this.y, w: 1, h: 1 }; } });
const inArc = () => [-25, 0, 25].map((a) => at(50 * Math.cos((a * Math.PI) / 180), 50 * Math.sin((a * Math.PI) / 180)));
for (const backhand of [false, true]) {
  const row = inArc();
  const swing = new game.MeleeSwing(fighter(sword), sword, 0, backhand);
  const order = [];
  swing.strike = (target) => { swing.hit.add(target); order.push(row.indexOf(target)); };
  while (!swing.finished) swing.update(1 / 240, row, floor);
  assert.deepStrictEqual(order, backhand ? [2, 1, 0] : [0, 1, 2], 'hit in the order the blade passes them');
  const slow = new game.MeleeSwing(fighter(sword), sword, 0, backhand);
  slow.strike = (target) => slow.hit.add(target);
  slow.update(1, row, floor);
  assert.strictEqual(slow.hit.size, 3, 'all of them on a slow frame');
}

// a sweep's a circle on the floor, so it reaches less far up and down the screen than across it
const reaches = (angle, x, y) => new game.MeleeSwing(fighter(sword), sword, angle, false).reaches(at(x, y));
const far = sword.reach - 3;
assert(reaches(0, far, 0) && reaches(Math.PI, -far, 0), 'its whole reach to the sides');
assert(!reaches(Math.PI / 2, 0, far) && !reaches(-Math.PI / 2, 0, -far), 'less up and down');
assert(reaches(Math.PI / 2, 0, far * game.SWING.flat) && reaches(-Math.PI / 2, 0, -far * game.SWING.flat), 'as far as the oval you see');

// a fresh swing the wrong side of where the weapon was left still sweeps its own way
const turned = fighter(sword);
turned.step(true);
turned.swing.from = Math.PI * 0.9;
turned.swing.time = 0;
assert(deg(swingPose(turned.swing).angle, 0) < -half, 'starts behind its arc');

// a spear stops at what it hits, and reaches its full reach when nothing's there
const spear = weaponOf('spear');
const length = 84;
const point = (who) => swingPose(out(who), length).hold + length;
const furthestPoint = (targets) => {
  const s = fighter(spear, targets);
  s.step(true);
  let most = -Infinity;
  while (s.swing) {
    if (!s.swing.windingUp && (s.swing.hit.size || !targets.length)) most = Math.max(most, point(s));
    s.step();
  }
  return most;
};
assert(Math.abs(furthestPoint([]) - spear.reach) < 1, 'out to its reach');
const dummy = Object.assign(new Character(90, 0, PLAYER), { hitParticles: null, die() {} });
assert(furthestPoint([dummy]) < 90, "doesn't go through who it hits");

// changing weapon or rolling, it's gone straight away
for (const drop of [(f) => { f.currentWeapon = () => spear; }, (f) => { f.roll = { angle: 0, time: 0 }; f.rollOn = () => {}; }]) {
  const f = fighter(sword);
  f.step(true);
  while (f.swing) f.step();
  assert(f.follow);
  drop(f);
  f.step();
  assert.strictEqual(f.follow, null);
}

// it's drawn in held drawings like the walk (BEAT), never going backwards, and the one it's hit in has the
// blade where it hit
for (const name of ['sword', 'axe', 'spear', 'wooden-club', 'wooden-bat']) {
  const weapon = weaponOf(name);
  const s = fighter(weapon);
  s.step(true);
  const held = [];
  let was = -Infinity;
  while (s.swing) {
    const { time } = s.swinging();
    assert(time >= was, `${name}: drawn going backwards`);
    if (time > was) held.push(0);
    held[held.length - 1]++;
    was = time;
    s.step();
  }
  const most = Math.round(weapon.windup * 8 + weapon.swingTime * 16) + 2;
  assert(held.length > 1 && held.length <= most, `${name}: ${held.length} drawings, not ${most} at most`);
}
const target = Object.assign(new Character(40, 0, PLAYER), { currentWeapon: () => null, targets: () => [] });
const hitter = fighter(sword, [target]);
hitter.step(true);
for (let f = 0; f < 20 && !hitter.swing.hit.size; f++) hitter.step();
assert(hitter.swing.hit.size && hitter.swinging().time >= hitter.swing.time, 'drawn as far round as what it hit');
