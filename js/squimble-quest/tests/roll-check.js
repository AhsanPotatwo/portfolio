// checks the dodge roll and the quick charm (canRoll(), startRoll(), rollOn(), dodged(), rollPower() and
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

// its speed runs on into walking, never slower than it, and it slides to a stop if it's let go of
const speedOf = (who) => Math.hypot(who.velocity.x, who.velocity.y);
assert(speedOf(c) > PLAYER.speed * 1.3, `comes out of it moving, at ${speedOf(c)} px/s`);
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

// it's got breath for a few full ones, then they're shorter and harder to dodge with, until it's rested or
// hit something
const tired = character(weapon('sword'));
const powers = Array.from({ length: ROLL.breaths + 2 }, () => {
  while (tired.rollCooldown > 0) tired.step();
  tired.step(rollRight);
  const { power } = tired.roll;
  while (tired.roll) tired.step();
  return power;
});
assert(powers.slice(0, ROLL.breaths).every((power) => power === 1), 'a few full ones in a row');
assert(powers.at(-1) < 0.7, `then short ones, ${powers.at(-1)}`);
const puffed = tired.breath;
game.hitWith(tired, character(weapon('sword')), weapon('sword'), 0);
assert(tired.breath > puffed, 'hitting something gives some back');
tired.step({}, frames(ROLL.breathTime));
assert.strictEqual(tired.rollPower(), 1, 'and so does a rest');

// px/s over half a minute of holding right and doing `also` whenever it can, starting out of breath
const travel = (options, also, held = weapon('sword')) => {
  const c = character(held, options);
  c.breath = 0;
  for (let i = 0; i < 1800; i++) c.step({ move: right, ...also(i) });
  return c.x / 30;
};
const rolls = (seconds) => (i) => ({ roll: i % Math.max(2, Math.round(seconds * 60)) === 0 });
const walking = travel({}, () => ({}));
// mashing it, and in any steady rhythm. the charm's for rolling, so timed well it gains a bit more
for (const worn of [[], [charm]]) {
  for (const seconds of [0, 0.7, 1, 1.5, 2, 2.5, 3, 4]) {
    const rolling = travel({ worn }, rolls(seconds));
    assert(rolling < walking * (seconds === 0 ? 1.1 : worn.length ? 1.35 : 1.2), `rolling every ${seconds}s is no sprint${worn.length ? ' with the charm' : ''}: ${rolling} px/s, walking is ${walking}`);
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
swinger.step({}, frames(axe.swingTime));
assert(swinger.roll, 'rolls once the swing is over');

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

// an enemy's swing winds up first. rolling through it: no damage, the enemy stumbles, the roll's back
// straight away with no landing, and the next hit's a counter, once
const claws = game.makeWeapon(asset('enemies/grunt.json').weapon, 'claws');
const fight = (rollAt, held = sword) => {
  const foe = character(claws, { x: 40, settings: { ...PLAYER, tell: 0.32 } });
  const me = character(held, { foes: [foe] });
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
assert(me.counter > 0 && me.rollCooldown === 0 && me.breath === ROLL.breaths && foe.stagger > 0 && said.at(-1) === 'Dodged', 'dodged it');
me.step({}, frames(ROLL.time));
assert.strictEqual(me.health, PLAYER.maxHealth, 'and it never catches them after');
assert(me.x > foe.x, 'rolled right through to behind it');
me.step({}, frames(ROLL.attackWindow));
me.step({ attack: true });
assert.strictEqual(me.swing.weapon.damage, sword.damage * ROLL.counter);
me.step({}, frames(sword.cooldown));
me.step({ attack: true });
assert.strictEqual(me.swing.weapon.damage, sword.damage, 'only the next hit');

// turning round and clicking gets back to whoever it rolled past, straight away or a moment after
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
