// checks slams (Slam in weapons.js), like the wooden club's: nothing's hit until it lands, then everything
// round where it lands is hit at once and knocked away from it, the closest is dazed, and hit harder if it's square on, which
// breaks a brute's windup, hurts more and can't be kept up, being hit while it's still raised stops it, and it's short
// of a wall. run it with
// node js/squimble-quest/tests/slam-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset } = require('./load');

const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, TWO_PI: Math.PI * 2, lerp: (a, b, t) => a + (b - a) * t,
  TILE_TYPES: { floor: { speed: 1, colour: '#808080' }, wall: { speed: 1, solid: true } },
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
}, ['tilemap.js']);
const { Character, PLAYER, STAND_STILL, TILE, TileMap, slamOut } = game;
TileMap.prototype.movingSolids = () => [];
game.Particles ??= { burst() {} };
game.hexToRgb ??= () => [0, 0, 0];
const club = game.makeWeapon(asset('items/wooden-club.json').weapon, 'wooden-club');
const bruteWeapon = game.makeWeapon(asset('enemies/brute.json').weapon, 'brute');
const dt = 1 / 60;

const map = new TileMap(-20, -20, 40, 40, 'floor');
const someone = (x, y, settings = {}) => Object.assign(new Character(x, y, { ...PLAYER, hitParticles: null, ...settings }), { hitParticles: null, health: 1000 });
function fighter(targets, on = map) {
  const c = Object.assign(new Character(0, 0, PLAYER), { currentWeapon: () => club, targets: () => targets });
  const world = { map: on, characters: [c, ...targets], arrows: [] };
  c.step = (attack = false) => c.update({ ...STAND_STILL, aim: { x: 100, y: 0 }, attack }, dt, world);
  return c;
}

// two together where it lands, one just behind the swinger, one too far to the side
const out = club.reach - club.impact;
const [near, far, behind, aside] = [someone(out + 8, 4), someone(out + 44, -4), someone(-46, 0), someone(out, 90)];
const c = fighter([near, far, behind, aside]);
c.step(true);
const slam = c.swing;
assert(slam instanceof game.Slam);
while (!slam.landed) {
  assert.strictEqual(slam.hit.size, 0, 'nothing hit before it lands');
  c.step();
}
assert(near.health < 1000 && far.health < 1000, 'both hit at once');
assert(behind.health === 1000 && aside.health === 1000, 'only round where it lands');
assert(near.dazed >= 1 && near.stagger >= near.dazed && far.pushVelocity.x > 0, 'dazed, and knocked away from it');
assert.strictEqual(1000 - near.health, club.damage * club.tipDamage, 'harder square on');
assert(far.dazed === 0 && 1000 - far.health === club.damage, 'only one thing is dazed or square on');

// clipping someone with the edge of it still dazes them, just not as hard
const clipped = someone(out + 48, 0);
const clip = fighter([clipped]);
clip.step(true);
while (clip.swing) clip.step();
assert(clipped.dazed > 0 && 1000 - clipped.health === club.damage, 'the edge dazes too');
const health = near.health;
while (c.swing) c.step();
assert.strictEqual(near.health, health, 'only once');

// a brute mid windup is stopped, which nothing lighter does (its poise)
const brute = someone(out, 0, asset('enemies/brute.json'));
brute.settings.hasLook = false;
brute.swing = { windingUp: true, weapon: bruteWeapon };
game.hitWith(c, brute, club, 0);
assert(brute.stagger > 0 && brute.dazed > 0, "breaks a brute's windup");

// dazed, anything hurts more, but it isn't dazed again till it's had a rest
const sword = game.makeWeapon(asset('items/sword.json').weapon, 'sword');
const before = brute.health;
game.hitWith(c, brute, sword, 0);
assert.strictEqual(before - brute.health, sword.damage * game.DAZE.hurt);
const world = { map, characters: [brute], arrows: [] };
while (brute.dazed > 0) brute.update(STAND_STILL, dt, world);
game.hitWith(c, brute, club, 0);
assert.strictEqual(brute.dazed, 0, "can't be kept dazed");
for (let i = 0; i < 600 && brute.dazeRest > 0; i++) brute.update(STAND_STILL, dt, world);
game.hitWith(c, brute, club, 0);
assert(brute.dazed > 0, 'and can be again after');

// hit while it's still raised, it never lands
const rushed = fighter([]);
rushed.step(true);
rushed.stagger = 0.2;
rushed.step();
assert.strictEqual(rushed.swing, null);

// a wall in the way: it comes down in front of it, and nobody behind it's hit
const walled = new TileMap(-20, -20, 40, 40, 'floor');
for (let row = -20; row < 20; row++) walled.tiles[walled.index(1, row)] = 'wall';
const hidden = someone(TILE * 2 + 14, 0);
const by = fighter([hidden], walled);
by.step(true);
const blocked = by.swing;
while (!blocked.landed) by.step();
assert(slamOut(blocked) < TILE && blocked.landed.x < TILE, 'lands short of the wall');
assert.strictEqual(hidden.health, 1000, 'not through it');

// the marks it leaves are bits of a ring, never all the way round
for (let i = 0; i < 200; i++) {
  const strokes = game.slamStrokes(0, club.impact);
  assert(strokes.length > 1 && strokes.reduce((sum, { long }) => sum + long, 0) < Math.PI * 1.2);
}

// in a wall, with no room to tip it over either way (stood on a hill's edge was, and it crashed drawing it)
{
  const c = Object.assign(someone(TILE * 1.5, 0), { map: walled });
  const stuck = new game.Slam(c, club, 0);
  for (stuck.time = -club.windup; stuck.time < club.swingTime; stuck.time += dt) {
    for (const [key, value] of Object.entries(game.slamPose(stuck, 54))) assert(!Number.isNaN(value), `${key} in a wall`);
  }
}
