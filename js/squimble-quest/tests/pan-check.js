// checks the frying pan (pan.js): a click just before a shot gets there hits it back at whoever sent it (arrows,
// bullets and thrown junk) and readies the next, one too early or facing the wrong way doesn't. run it with
// node js/squimble-quest/tests/pan-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset } = require('./load');

const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, TWO_PI: Math.PI * 2, lerp: (a, b, t) => a + (b - a) * t,
  TILE_TYPES: { floor: { speed: 1, colour: '#808080' }, wall: { speed: 1, solid: true } },
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true, OBJECT_TYPES: {},
}, ['tilemap.js', 'art.js', 'guns.js']);
const { Character, PLAYER, STAND_STILL, TileMap, Arrow, Bullet, Thrown, PAN } = game;
TileMap.prototype.movingSolids = () => [];
game.Particles ??= { burst() {} };
game.hexToRgb ??= () => [0, 0, 0];
game.leaveMark = () => {};
const pan = game.makeWeapon(asset('items/frying-pan.json').weapon, 'frying-pan');
const lob = game.makeWeapon(asset('enemies/sqwomp-lobber.json').weapon, 'sqwomp-lobber');
const gun = game.makeWeapon(asset('items/scrap-pistol.json').weapon, 'scrap-pistol');
const bow = game.makeWeapon({ attack: 'shoot', damage: 10, reach: 500, arrowSpeed: 500 }, 'a bow');
const dt = 1 / 60;
const map = new TileMap(-30, -30, 60, 60, 'floor');

// someone with a pan at 0, 0 and someone to shoot at them from x, y, and anyone else (others). go(press) clicks that many
// seconds in, a shot going at 0, and gives back what both of them lost
function fight(shot, { x = 230, y = 0, aim = { x, y }, others = [] } = {}) {
  const make = (x, y) => Object.assign(new Character(x, y, { ...PLAYER, hitInvincible: 0, hitParticles: null, hasLook: false }), { hitParticles: null, health: 1000 });
  const [c, foe, ...rest] = [make(0, 0), make(x, y), ...others.map(([x, y]) => make(x, y))];
  c.currentWeapon = () => pan;
  c.targets = () => [foe, ...rest];
  foe.targets = () => [c];
  foe.aimAngle = Math.atan2(-y, -x);
  foe.aimDistance = Math.hypot(x, y);
  const world = { map, arrows: [], characters: [c, foe, ...rest] };
  const shoot = () => world.arrows.push({
    arrow: () => new Arrow(foe, bow, foe.aimAngle),
    bullet: () => new Bullet(foe, gun, foe.aimAngle, 'gun'),
    junk: () => new Thrown(foe, { ...lob, reach: foe.aimDistance }, foe.aimAngle),
  }[shot]());
  const step = (press, holding = false) => {
    c.update({ ...STAND_STILL, aim, attack: press, charge: holding }, dt, world);
    foe.update(STAND_STILL, dt, world);
    world.arrows = world.arrows.filter((a) => a.update(dt, world));
  };
  const lost = () => ({ mine: 1000 - c.health, theirs: 1000 - foe.health });
  return {
    c, foe, rest, world, shoot, step, lost,
    go(press) {
      let shot = false;
      for (let t = -0.6; t < 3; t += dt) {
        if (t >= 0 && !shot) shoot();
        shot ||= t >= 0;
        step(t >= press && t < press + dt);
      }
      return lost();
    },
  };
}

// how long after it's shot each gets to them, with nothing done about it
const hits = (shot, at) => {
  const f = fight(shot, at);
  f.shoot();
  for (let t = 0; t < 3; t += dt) {
    f.step(false, false);
    if (f.lost().mine > 0) return t;
  }
  return assert.fail(`${shot} never gets there`);
};

for (const shot of ['arrow', 'bullet', 'junk']) {
  for (const at of [{}, { x: -230 }, { x: 0, y: 200 }, { x: 0, y: -200 }, { x: 160, y: 150 }]) {
    const lands = hits(shot, at);
    const where = `${shot} from ${JSON.stringify(at)}`;
    // every press from well before it lands to the last moment
    let window = 0;
    for (let press = lands - 0.8; press < lands + 0.1; press += dt) {
      const { mine, theirs } = fight(shot, at).go(press);
      assert((mine === 0) === (theirs > 0), `${where} either hits you or goes back, pressed ${(lands - press).toFixed(2)}s before: ${mine}, ${theirs}`);
      if (theirs > 0) window += dt;
      if (theirs > 0) assert(theirs >= pan.damage, 'and hurts');
    }
    if (process.argv[2]) console.log(where, 'lands', lands.toFixed(2), 'window', window.toFixed(2));
    assert(window > 0.35 && window < 0.65, `${where}: ${window.toFixed(2)}s to press it in`);
  }
}

// holding on does nothing more than a click: the second of two shots a second apart hits you
const lands = hits('arrow');
const held = fight('arrow');
held.shoot();
for (let t = 0; t < 4; t += dt) {
  if (Math.abs(t - 1) < dt / 2) held.shoot();
  held.step(Math.abs(t - (lands - 0.1)) < dt / 2, t >= lands - 0.1);
}
assert(held.lost().mine > 0 && held.lost().theirs > 0, 'one click, one shot back');

// facing away from it does nothing, but aiming well off it still sends it straight to them
assert(fight('arrow', { aim: { x: -200, y: 0 } }).go(lands - 0.1).mine > 0, 'the wrong way round');
for (const aim of [{ x: 30, y: 200 }, { x: 30, y: -200 }]) assert(fight('arrow', { aim }).go(lands - 0.1).theirs > 0, 'aimed off to the side');

// even if they've walked off
const walker = fight('junk', { x: 260 });
walker.shoot();
const down = hits('junk', { x: 260 });
for (let t = 0; t < 3; t += dt) {
  walker.foe.y += 90 * dt;
  walker.step(Math.abs(t - (down - 0.15)) < dt / 2);
}
assert(walker.lost().theirs > 0 && walker.lost().mine === 0, 'follows them');

// through anyone in the way, and no further than whoever shot it
for (const shot of ['arrow', 'bullet', 'junk']) {
  const crowd = fight(shot, { others: [[110, 0], [170, 0], [300, 0]] });
  const { theirs } = crowd.go(hits(shot) - 0.12);
  assert(theirs > 0, `${shot} gets there`);
  assert.deepStrictEqual(crowd.rest.map((r) => r.health < 1000), [true, true, false], `${shot} through the ones in the way`);
}

// with them gone it goes where you're aiming, or to someone there
const gone = fight('arrow', { others: [[150, 60]] });
gone.foe.dead = true;
gone.go(lands - 0.1);
assert(gone.rest[0].health < 1000, 'to someone else');

// clicking again as soon as one's hit back keeps them coming, but a miss is a long wait
const quick = fight('arrow');
let clicks = 0;
for (let i = 0, next = 0; i < 240; i++) {
  if (i % 20 === 0 && i < 200) quick.shoot();
  const near = quick.world.arrows.some((a) => !a.batted && a.stuck === null && Math.hypot(a.x, a.y - 24) < 80);
  const click = near && i >= next;
  if (click) [clicks, next] = [clicks + 1, i + 12];
  quick.step(click);
}
assert.strictEqual(quick.lost().mine, 0, 'all of them, three a second');
assert(clicks >= 8);
const miss = fight('arrow');
miss.step(true);
assert(miss.c.attackCooldown > 1);
for (let i = 0; i < 50; i++) miss.step(true);
assert(!miss.c.swing, 'still waiting');

// clicking as fast as you can without looking lets most of them through
const masher = fight('arrow');
let shots = 0;
for (let i = 0, next = 0; i < 6000; i++) {
  // anything from 1 to 2.6 seconds apart, from the same place each time
  if (i >= next) {
    next = i + 60 + ((shots++ * 37) % 97);
    Object.assign(masher.c, { x: 0, y: 0 });
    Object.assign(masher.foe, { x: 230, y: 0, health: 1000 });
    masher.shoot();
  }
  masher.step(i % 6 === 0);
}
const through = masher.lost().mine / bow.damage / shots;
if (process.argv[2]) console.log('mashing lets through', through.toFixed(2));
assert(through > 0.5, `mashing lets ${through.toFixed(2)} through`);

// at the last moment it's harder than early
const late = fight('arrow').go(lands - 0.12);
const early = fight('arrow').go(lands - 0.36);
assert(late.theirs > early.theirs && early.theirs > 0, `${late.theirs} then ${early.theirs}`);

// what it does for the next one: hotter, up to a point, and the next bonk uses it up
const near = fight('arrow', { x: 40 });
near.c.heat = PAN.hottest;
near.c.heatFor = 1;
for (let i = 0; i < 40; i++) near.step(i === 0);
assert.strictEqual(near.lost().theirs, pan.damage + PAN.hottest * PAN.burn);
assert.strictEqual(near.c.heatFor, 0);

// a click with nothing coming is a normal bonk, held or not, and the pan's put away after
for (const frames of [1, 60]) {
  const f = fight('arrow', { x: 40 });
  for (let i = 0; i < 180; i++) f.step(i === 0, i < frames);
  assert.strictEqual(f.lost().theirs, pan.damage, `held for ${frames}`);
  assert(!f.c.swing && !f.c.follow);
}

// being hit while it's still going back drops it
const hurt = fight('arrow');
hurt.step(true);
assert(hurt.c.swing.live);
hurt.c.stagger = 0.2;
hurt.step(false);
assert(!hurt.c.swing);
