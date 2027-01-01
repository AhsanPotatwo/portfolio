// checks the dodge roll and the quick charm (canRoll(), startRoll(), rollOn(), dodged(), breathe() and
// bodyBox() in character.js, ROLL in config.js), attacks out of it (rollHit in weapons.js), and that
// rolling everywhere is no quicker than walking. run it with
// node js/squimble-quest/tests/roll-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, FLAT_FLOOR: floor, asset } = require('./load');

const said = [];
const game = loadFighting({ Particles: { burst() {} } });
const { Character, ROLL, STAND_STILL, PLAYER, DamageNumbers } = game;
DamageNumbers.say = (target, words) => said.push(words);

const weapon = (name) => game.makeWeapon(asset(`items/${name}.json`).weapon, name);
const charm = asset('items/quick-charm.json');
const right = { x: 1, y: 0 };
function character(held, { x = 0, worn = [], settings = PLAYER, foes = [] } = {}) {
  const c = new Character(x, 0, { ...settings, weapon: held });
  Object.assign(c, { worn: () => worn, targets: () => foes, aimAngle: 0, hitParticles: null });
  c.world = { map: floor, characters: [c, ...foes], arrows: [] };
  c.step = (controls = {}, frames = 1) => { for (let i = 0; i < frames; i++) c.update({ ...STAND_STILL, ...controls }, 1 / 60, c.world); };
  return c;
}
const frames = (seconds) => Math.ceil(seconds * 60) + 1;
const rollRight = { move: right, roll: true };

// anyone can, the way they're walking, ducked down and unhittable at the start
const c = character(weapon('sword'));
const standing = c.bodyBox();
c.step(rollRight);
assert(c.roll, 'rolls without the charm');
assert(!c.hittable() && c.dodging(), "can't be hit at the start");
const ducked = c.bodyBox();
assert(ducked.h === standing.h * ROLL.height, 'hitbox shrinks');
assert(ducked.y + ducked.h === standing.y + standing.h, 'shrunk hitbox stays on its feet');
c.step({}, frames(ROLL.invincible) - 1);
assert(c.roll && c.hittable(), 'hittable once the invincible bit is over, still rolling');
while (c.roll) c.step();
assert(c.bodyBox().h === standing.h, 'roll ends, full size again');
assert(Math.abs(c.x - ROLL.distance) < 6 && c.y === 0, `goes its distance straight along, went ${c.x}`);

// however many frames a second
for (const fps of [30, 144]) {
  const c = character(weapon('sword'));
  c.update({ ...STAND_STILL, ...rollRight }, 1 / fps, c.world);
  while (c.roll) c.update(STAND_STILL, 1 / fps, c.world);
  assert(Math.abs(c.x - ROLL.distance) < 9, `goes as far at ${fps} a second, went ${c.x}`);
}

// it speeds up, then only ever slows down, all the way into walking, with no jolt between any two frames
const smooth = character(weapon('sword'));
const speeds = [PLAYER.speed];
for (let i = 0; i < 50; i++) {
  const before = smooth.x;
  smooth.step({ move: right, roll: i === 0 });
  speeds.push((smooth.x - before) * 60);
}
const top = speeds.findIndex((speed) => speed > Math.max(...speeds) - 0.5);
assert(top < 8, `fastest early on, at frame ${top}`);
speeds.slice(1).forEach((speed, i) => {
  assert(i < top || speed <= speeds[i] + 0.01, `never speeds up again, frame ${i} ${speeds[i]} to ${speed}`);
  assert(Math.abs(speed - speeds[i]) < 160, `no jolts, frame ${i} ${speeds[i]} to ${speed}`);
});

// its speed runs on into walking, never slower than it, and it slides to a stop if it's let go of
const speedOf = (who) => Math.hypot(who.velocity.x, who.velocity.y);
assert(speedOf(c) > PLAYER.speed * 1.1, `comes out of it moving, at ${speedOf(c)} px/s`);
for (let i = 0; i < 30; i++) {
  c.step({ move: right });
  assert(speedOf(c) > PLAYER.speed * 0.99, 'never slower than walking');
}
assert(speedOf(c) < PLAYER.speed * 1.01, 'and settles into it');
const loose = character(weapon('sword'));
loose.step(rollRight);
while (loose.roll) loose.step();
const slid = loose.x;
loose.step({}, 30);
assert(loose.x - slid > 10 && loose.x - slid < 50 && speedOf(loose) < 1, `slides to a stop, went ${loose.x - slid}`);

// steering bends it, without slowing it down
const bent = character(weapon('sword'));
bent.step(rollRight);
while (bent.roll) bent.step({ move: { x: 0, y: 1 } });
assert(bent.y > 40 && bent.x > 40, `bends round, went ${bent.x}, ${bent.y}`);

// it's got breath for a few, then none till it's rested or hit something, and trying shows it's winded
const spent = () => {
  const c = character(weapon('sword'));
  for (let i = 0; i < ROLL.breaths; i++) {
    c.step({ move: right }, frames(ROLL.cooldown));
    c.step(rollRight);
    assert(c.roll, `rolls ${i + 1} times in a row`);
  }
  c.step({ move: right }, frames(ROLL.cooldown));
  c.breath = 0;
  return c;
};
const tired = spent();
tired.step(rollRight);
assert(!tired.roll && tired.winded > 0, 'then not at all');
// hurting something gets some back, as much for a lot of little hits as for a big one, and a kill a bit more
const earns = (damage, hits, health = 1000) => {
  const c = spent();
  const foe = character(weapon('sword'));
  foe.health = health;
  for (let i = 0; i < hits; i++) game.hitWith(c, foe, { ...weapon('sword'), damage }, 0);
  return c.breath;
};
const near = (a, b) => Math.abs(a - b) < 0.001;
assert(near(earns(ROLL.breathDamage / 2, 1), 0.5) && near(earns(ROLL.breathDamage / 20, 10), 0.5), 'by the damage');
assert(earns(0, 60) === 0, "a water gun doesn't");
assert(near(earns(500, 1, ROLL.breathDamage), 1 + ROLL.killBreath), 'and more for a kill, but not for hitting harder than it needed');
// seconds till it can roll again by itself: slow in a fight or with someone after it, much slower out of one
const recovers = (controls, set = () => {}) => {
  const c = spent();
  set(c);
  let n = 0;
  while (c.breath < 1) { c.step(controls); n++; }
  return n / 60;
};
const chaser = (x) => (c) => c.world.characters.push(Object.assign(character(weapon('sword'), { x: c.x + x }), { chasing: c }));
assert(Math.abs(recovers({}, (c) => { c.fighting = 60; }) - ROLL.breathTime) < 0.05, 'some in a fight');
assert(recovers({}, chaser(-100)) < ROLL.breathTime + 0.05, 'and with someone after it');
assert(recovers({}, chaser(-900)) > ROLL.breathTime * 3, 'but not from miles off');
for (const controls of [{}, { move: right }]) assert(Math.abs(recovers(controls) - ROLL.idleBreathTime) < 0.05, 'hardly any otherwise');
// a new fight starts with all of it, but only a new one
const found = spent();
found.fighting = 1;
found.noticed();
assert.strictEqual(found.breath, 0, "not another enemy joining in");
found.fighting = 0;
found.noticed();
assert.strictEqual(found.breath, ROLL.breaths, 'full for a new fight');

// px/s over half a minute of holding right and doing `also` whenever it can, starting out of breath
const travel = (options, also, held = weapon('sword')) => {
  const c = character(held, options);
  c.breath = 0;
  for (let i = 0; i < 1800; i++) c.step({ move: right, ...also(i) });
  if (process.env.SHOW) console.log(Math.round(c.x / 30));
  return c.x / 30;
};
const rolls = (seconds) => (i) => ({ roll: i % Math.max(2, Math.round(seconds * 60)) === 0 });
const walking = travel({}, () => ({}));
// mashing it, in any steady rhythm, and stopping for breath between them. the charm's for rolling, so it gains
// a bit more
for (const worn of [[], [charm]]) {
  for (const seconds of [0, 1, 2, 4, 8]) {
    const rolling = travel({ worn }, rolls(seconds));
    assert(rolling < walking * (worn.length ? 1.12 : 1.06), `rolling every ${seconds}s is no sprint${worn.length ? ' with the charm' : ''}: ${rolling} px/s, walking is ${walking}`);
  }
}
for (const worn of [[], [charm]]) {
  for (const every of [60, 90, 150]) {
    for (const stops of [0.2, 0.35, 0.5, 0.8]) {
      const speed = travel({ worn }, (i) => ({ roll: true, ...(i % every < stops * every ? { move: { x: 0, y: 0 } } : {}) }));
      assert(speed < walking * (worn.length ? 1.06 : 1), `stopping ${stops} of every ${every} frames is no sprint${worn.length ? ' with the charm' : ''}: ${speed}`);
    }
  }
}
for (const name of ['sword', 'axe', 'spear']) {
  const speed = travel({}, (i) => ({ roll: i % 2 === 0, attack: i % 2 === 1 }), weapon(name));
  const plain = travel({}, () => ({}), weapon(name));
  assert(speed < plain * 1.25, `nor is rolling and attacking with the ${name}: ${speed} px/s, walking is ${plain}`);
}

// the wait between rolls, shorter with the charm on
const wait = (worn) => {
  const c = character(weapon('sword'), { worn });
  c.step(rollRight);
  let n = 1;
  for (c.step(); c.roll || c.rollCooldown > 0; n++) c.step();
  return n / 60;
};
assert(Math.abs(wait([]) - ROLL.cooldown) < 0.05, `waits ${wait([])}`);
assert(wait([charm]) < ROLL.cooldown * 0.8, 'the charm makes it sooner');
const rested = (worn) => { const c = character(weapon('sword'), { worn }); c.breath = 0; c.step({}, 60); return c.breath; };
assert(rested([charm]) > rested([]) * 1.5, 'and gets its breath back sooner');

// a press mid-swing rolls once the swing is over, however long that is, and one mid-windup drops the swing
const axe = weapon('axe');
const fighter = character(axe);
fighter.step({ attack: true });
assert(fighter.swing.windingUp);
fighter.step(rollRight);
assert(fighter.roll && !fighter.swing, 'rolls out of a windup');
const swinger = character(axe);
swinger.step({ attack: true });
swinger.step({}, frames(axe.windup));
assert(swinger.swing && !swinger.swing.windingUp);
swinger.step(rollRight);
assert(!swinger.roll, "can't roll mid-swing");
swinger.step({}, frames(axe.swingTime * ROLL.swingOut));
assert(swinger.roll && !swinger.swing, 'rolls out of the end of the swing');

// a stagger ends a roll
const hit = character(weapon('sword'));
hit.step(rollRight);
hit.stagger = 0.2;
hit.step();
assert(!hit.roll, 'stagger ends the roll');

// a click mid-roll comes out of it early as the weapon's rollHit, and the combo carries on from there
const sword = weapon('sword');
const striker = character(sword);
striker.step(rollRight);
striker.step({ attack: true });
assert(striker.roll && !striker.swing);
striker.step({}, frames(ROLL.attackFrom) - 1);
assert(!striker.roll && striker.swing?.weapon.damage === sword.rollHit.damage, 'attacks out of the roll');
assert.strictEqual(striker.comboStep, 1);
// a bow comes up half drawn
const archer = character(weapon('bow'));
archer.step(rollRight);
archer.step({ attack: true, charge: true });
archer.step({ charge: true }, frames(ROLL.attackFrom));
assert(archer.charge >= archer.currentWeapon().chargeTime * ROLL.drawn, 'half drawn');

// an enemy's swing winds up first. rolling into it as it comes: no damage, the enemy stumbles, the roll's back
// straight away with no landing, and the next hit's a counter, once
const claws = game.makeWeapon(asset('enemies/grunt.json').weapon, 'claws');
const fight = (rollAt, held = sword) => {
  const foe = character(claws, { x: 40, settings: { ...PLAYER, tell: 0.32 } });
  const me = character(held, { foes: [foe] });
  foe.world = me.world;
  me.breath = 1;
  foe.aimAngle = Math.PI;
  foe.targets = () => [me];
  foe.step({ attack: true });
  assert(foe.swing.windingUp, 'winds up');
  for (let i = 0; i < 60; i++) {
    me.step({ move: i === rollAt ? right : { x: 0, y: 0 }, roll: i === rollAt });
    foe.step();
    if (me.roll?.clean) return { me, foe };
  }
  return { me, foe };
};
assert(fight(-1).me.health < PLAYER.maxHealth, 'standing there gets hit');
assert(fight(0).me.counter === 0, 'too early dodges nothing');
// a bit early, already out the other side by the time it sweeps
assert(fight(9).me.counter > 0, 'dodges it by not being there any more');
const { me, foe } = fight(15);
assert.strictEqual(me.health, PLAYER.maxHealth);
assert(me.counter > 0 && me.rollCooldown === 0 && me.breath >= 1 && foe.stagger > 0 && said.at(-1) === 'Dodged', 'dodged it');
me.step({}, frames(ROLL.time));
assert.strictEqual(me.health, PLAYER.maxHealth, 'and it never catches them after');
assert(me.x + PLAYER.feetWidth / 2 <= foe.x - PLAYER.feetWidth / 2 + 0.01, 'and stopped up against it, not through it');
me.step({}, frames(ROLL.attackWindow));
me.step({ attack: true });
assert.strictEqual(me.swing.weapon.damage, sword.damage * ROLL.counter);
me.step({}, frames(sword.cooldown));
me.step({ attack: true });
assert.strictEqual(me.swing.weapon.damage, sword.damage, 'only the next hit');

// nobody rolls through anybody, from any side, on however slow a frame, or from already overlapping them
for (const fps of [8, 30, 60, 144]) {
  for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (const gap of [45, 10]) {
      const foe = character(claws);
      const me = character(sword, { foes: [foe] });
      me.x = -x * gap;
      me.y = -y * gap;
      me.update({ ...STAND_STILL, move: { x, y }, roll: true }, 1 / fps, me.world);
      while (me.roll) me.update(STAND_STILL, 1 / fps, me.world);
      assert((me.x - foe.x) * x + (me.y - foe.y) * y < 0, `no rolling through at ${fps} a second going ${x}, ${y} from ${gap} px`);
    }
  }
}

// turning round and clicking gets back to whoever it rolled at, straight away or a moment after
for (const name of ['sword', 'axe', 'spear']) {
  for (const wait of [0, 12, 24]) {
    const { me, foe } = fight(15, weapon(name));
    const facingBack = { x: foe.x, y: foe.y };
    for (let i = 0; i < 70; i++) {
      me.aimAngle = Math.atan2(foe.y - me.y, foe.x - me.x);
      me.step({ aim: facingBack, attack: i === wait });
      foe.step();
    }
    assert(foe.health < PLAYER.maxHealth, `the ${name}'s counter reaches, clicking ${wait} frames in`);
  }
}

// and through an arrow, which flies on
const shooter = character(weapon('bow'), { x: 60 });
const dodger = character(sword);
shooter.targets = () => [dodger];
dodger.step(rollRight);
const arrow = new game.Arrow(shooter, shooter.currentWeapon(), Math.PI);
for (let i = 0; i < 12; i++) arrow.update(1 / 60, shooter.world);
assert(dodger.roll.clean && dodger.health === PLAYER.maxHealth && arrow.x < dodger.x, 'the arrow goes through');

// going through a warp doesn't give it its breath back or end its fight, coming back from the dead does
const spawn = { x: 50, y: 60 };
const { Player } = loadFighting({ UIElement: class {}, Button: class {}, worldMap: { spawn }, Warps: { arrived() {} } }, ['inventory.js', 'player.js']);
const traveller = new Player(0, 0);
Object.assign(traveller, { breath: 0.5, fighting: 2 });
traveller.placeAt(spawn.x, spawn.y);
assert(traveller.x === spawn.x && traveller.breath === 0.5 && traveller.fighting === 2, 'as out of breath as before the warp');
traveller.respawn();
assert(traveller.breath === ROLL.breaths && traveller.fighting === 0, 'a fresh start after dying');
