// checks swings that can be held back, and being knocked flying (holdBack(), fling() in weapons.js), like the baseball
// bat's: a click's a normal swing, holding raises it and hits harder the longer it's held, being hit, rolling or
// changing weapon loses it, and one knocked flying hurts who it flies into once each, or itself off a wall, and
// only dies when it lands. run it with
// node js/squimble-quest/tests/bat-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset } = require('./load');

const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, TWO_PI: Math.PI * 2, lerp: (a, b, t) => a + (b - a) * t,
  TILE_TYPES: { floor: { speed: 1, colour: '#808080' }, wall: { speed: 1, solid: true } },
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
}, ['tilemap.js', 'art.js']);
const { Character, PLAYER, STAND_STILL, TILE, TileMap } = game;
TileMap.prototype.movingSolids = () => [];
game.Particles ??= { burst() {} };
game.hexToRgb ??= () => [0, 0, 0];
const bat = game.makeWeapon(asset('items/wooden-bat.json').weapon, 'wooden-bat');
const sword = game.makeWeapon(asset('items/sword.json').weapon, 'sword');
const dt = 1 / 60;

const map = new TileMap(-30, -30, 60, 60, 'floor');
const someone = (x, y, settings = {}, health = 1000) => Object.assign(new Character(x, y, { ...PLAYER, hitInvincible: 0, hitParticles: null, ...settings, hasLook: false }), { hitParticles: null, health });
function fighter(targets, on = map) {
  const c = Object.assign(new Character(0, 0, PLAYER), { targets: () => targets.filter((t) => !t.dead) });
  c.weapon = bat;
  c.currentWeapon = () => c.weapon;
  c.step = (charge = false, attack = false, more = {}) => {
    const world = { map: on, characters: [c, ...targets.filter((t) => !t.dead)], arrows: [] };
    c.update({ ...STAND_STILL, aim: { x: 100, y: 0 }, attack, charge, ...more }, dt, world);
    for (const t of targets) if (!t.dead) t.update(STAND_STILL, dt, world);
  };
  // holds it back for that long, lets go, and waits for everything to stop
  c.hit = (seconds) => {
    c.step(true, true);
    for (let t = dt; t < seconds; t += dt) c.step(true);
    for (let i = 0; i < 90; i++) c.step();
  };
  return c;
}

const walled = new TileMap(-30, -30, 60, 60, 'floor');
for (let row = -30; row < 30; row++) walled.set(4, row, 'wall');

// a click, and one held for longer and longer
const hurtBy = (seconds) => {
  const target = someone(50, 0);
  fighter([target]).hit(seconds);
  return { damage: 1000 - target.health, far: target.x - 50 };
};
const [tap, half, full, longer] = [dt * 3, 0.55, 1.1, 3].map(hurtBy);
assert.strictEqual(tap.damage, bat.damage, 'a click is a normal swing');
assert(half.damage > tap.damage && half.damage < full.damage, 'harder the longer');
assert.strictEqual(full.damage, bat.charged.damage);
assert.deepStrictEqual(longer, full, 'and no more than that');
assert(tap.far < TILE && full.far > TILE * 4, `knocked flying, ${tap.far} then ${full.far}`);

// held, nothing's hit, it follows the aim and walks slower. a hit, a roll or another weapon loses it
for (const lose of ['stagger', 'roll', 'weapon', 'loseCharge']) {
  const target = someone(50, 0);
  const c = fighter([target]);
  c.step(true, true);
  for (let i = 0; i < 40; i++) c.step(true, false, { aim: { x: 100, y: 100 } });
  assert(c.swing.charging && c.swing.power > 0.5 && c.swing.windingUp && target.health === 1000, 'held back');
  assert(Math.abs(c.swing.angle - Math.PI / 4) < 0.01, 'follows the aim');
  if (lose === 'stagger') c.stagger = 0.2;
  if (lose === 'weapon') c.weapon = sword;
  if (lose === 'loseCharge') c.loseCharge();
  c.step(false, false, { roll: lose === 'roll' });
  assert(!c.swing, `lost by ${lose}`);
  for (let i = 0; i < 60; i++) c.step();
  assert.strictEqual(target.health, 1000);
}

// holding on through the last one's cooldown charges the next
const eager = fighter([]);
eager.step(false, true);
eager.step(true, true);
for (let i = 0; i < 60; i++) eager.step(true);
assert(eager.swing?.charging, 'starts once it can');

// a line of them: the first flies into the second and on, each hurt once, less down the line, and one off to the side isn't
const line = [someone(50, 0), someone(130, 0), someone(200, 4), someone(130, 90)];
fighter(line).hit(1.1);
const hurts = line.map((t) => 1000 - t.health);
const { damage: batted, crash } = bat.charged;
assert.strictEqual(hurts[0], batted + crash, 'the crash hurts who was batted too');
assert(hurts[2] > crash, 'more the further along');
assert.strictEqual(hurts[1], crash + hurts[2], 'and the second flew into the third');
assert.strictEqual(hurts[3], 0, 'not one off to the side');
assert(line[1].x > 140, 'they fly a bit too');
assert(line.every((t) => t.flung === null && t.air === 0), 'everyone lands');

// and the next swing starts part charged for it, once
const pals = [someone(50, 0), someone(130, 0)];
const warm = fighter(pals);
warm.hit(1.1);
assert(warm.warmFor > 0 && warm.warmth >= game.FLING.warms, 'warmed up');
for (let i = 0; i < 8; i++) warm.step(true, i === 0);
assert(warm.swing.power > warm.warmth && warm.swing.power < 1 && warm.warmFor === 0, 'a head start');

// with nobody about they go where it's aimed. nearly at someone is near enough, but not well off them or through a wall,
// and nobody steers in the air: they don't go after one who's moved, or on to the next by themselves
const sent = (others, on = map, walk = 0) => {
  const first = someone(50, 0);
  const c = fighter([first, ...others], on);
  c.step(true, true);
  for (let t = 0; t < 1.1; t += dt) c.step(true);
  let furthest = first.x;
  for (let i = 0; i < 90; i++) {
    c.step();
    for (const o of others) if (!o.flung) o.y += walk * dt;
    furthest = Math.max(furthest, first.x);
  }
  return { x: furthest, y: first.y, hurt: others.map((o) => 1000 - o.health) };
};
const alone = sent([]);
assert(alone.x - 50 > bat.charged.knockback * game.FLING.far && Math.abs(alone.y) < 1, `straight on, ${alone.x}`);
assert(sent([someone(230, 38)]).hurt[0] > 0, 'near enough');
assert.strictEqual(sent([someone(230, 80)]).hurt[0], 0, 'has to be aimed');
assert.strictEqual(sent([someone(230, 38)], map, 200).hurt[0], 0, 'not after them');
assert.strictEqual(sent([someone(230, 38)], walled).hurt[0], 0);
const [one, next] = sent([someone(170, 0), someone(250, -110)]).hurt;
assert(one > 0 && next === 0, 'only the one it was aimed at');

// a normal swing into the same line does none of that
const calm = [someone(50, 0), someone(100, 0)];
fighter(calm).hit(dt * 3);
assert.strictEqual(calm[1].health, 1000);

// into a wall it's hurt again, once, and stays out of it
const splat = someone(50, 0);
fighter([splat], walled).hit(1.1);
assert.strictEqual(1000 - splat.health, bat.charged.damage + bat.charged.crash);
assert(splat.x + splat.w / 2 <= 4 * TILE + 1);

// killed, it still flies into the next one before it's gone
const doomed = someone(50, 0, {}, 10);
const behind = someone(130, 0);
const killer = fighter([doomed, behind]);
killer.step(true, true);
for (let t = 0; t < 1.1; t += dt) killer.step(true);
while (doomed.health > 0) killer.step();
assert(!doomed.dead && doomed.flung, 'not yet');
for (let i = 0; i < 90; i++) killer.step();
assert(doomed.dead && behind.health < 1000, 'takes its friend with it');

// they go head over heels the way they're sent, squeezed as they're hit, and are upright again once they're down, off a wall too
for (const [aim, on, least] of [[{ x: 100, y: 0 }, map, 1.9], [{ x: -100, y: 0 }, map, 1.9], [{ x: 100, y: 0 }, walled, 0.2]]) {
  const way = Math.sign(aim.x);
  const target = someone(50 * way, 0);
  const c = fighter([target], on);
  const seen = [];
  c.step(true, true, { aim });
  for (let t = 0; t < 1.1; t += dt) c.step(true, false, { aim });
  for (let i = 0; i < 90; i++) {
    c.step(false, false, { aim });
    const { squash } = target.bodyShape();
    seen.push({ up: target.air, turned: (target.flung?.turned ?? 0) * way, turn: target.spun(), cols: squash.cols });
  }
  const flying = seen.filter((s) => s.up > 0);
  assert(Math.max(...flying.map((s) => s.turned)) >= least, 'goes round');
  assert(flying.every((s) => s.turn >= 0 && s.turn < game.FRAME_TURNS && s.turned > -0.01), 'the way they went');
  assert(flying.some((s) => s.turn === game.FRAME_TURNS / 4 * (2 - way)) || on === walled, 'every way up');
  assert(Math.min(...seen.map((s) => s.cols)) <= -4, 'squeezed');
  assert(seen.slice(seen.lastIndexOf(flying.at(-1)) + 1).every((s) => s.turn === 0), 'lands on its feet');
  assert.strictEqual(seen.at(-1).cols, 0, 'and back in shape');
}

// a brute's hardly moved, and stops who flies into it. a dummy that can't be moved isn't either
for (const [settings, far] of [[{ knockbackTaken: 0.3 }, 60], [{ knockbackTaken: 0 }, 1], [{ speed: 0 }, 1]]) {
  const heavy = someone(50, 0, settings);
  fighter([heavy]).hit(1.1);
  assert(heavy.x - 50 < far && 1000 - heavy.health === bat.charged.damage, `${JSON.stringify(settings)} went ${heavy.x - 50}`);
  const stopped = someone(50, 0);
  fighter([stopped, someone(140, 0, settings)]).hit(1.1);
  assert(stopped.x < 150, 'bounces off');
}

// whoever hasn't got a held button, like an enemy with one, just swings it
const enemy = fighter([]);
enemy.update({ ...STAND_STILL, aim: { x: 100, y: 0 }, attack: true }, dt, { map, characters: [enemy], arrows: [] });
assert(enemy.swing && !enemy.swing.charging);
