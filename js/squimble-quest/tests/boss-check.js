// checks a boss's moves (enemies.js, pickMove() in tactics.js) and what they're made of: a slam's shockwave and a leap
// (weapons.js). run it with node js/squimble-quest/tests/boss-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset } = require('./load');

const nothing = () => {};
const game = loadFighting({
  DataFiles: { register: nothing }, Drops: { spill: nothing }, Particles: { burst: nothing }, ITEM_TYPES: {}, NPC_TYPES: {}, TWO_PI: Math.PI * 2, lerp: (a, b, t) => a + (b - a) * t,
  TILE_TYPES: { floor: { speed: 1, colour: '#808080' }, wall: { speed: 1, solid: true } }, hexToRgb: () => [0, 0, 0],
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
}, ['pathfinding.js', 'tactics.js', 'enemies.js', 'enemy.js', 'tilemap.js']);
const { Character, Enemy, PLAYER, STAND_STILL, TileMap, SHOCK, LEAP } = game;
TileMap.prototype.movingSolids = () => [];
game.defineEnemy('boss', asset('enemies/freaky-four-fingers.json'));
const { moves, weapon } = game.ENEMY_TYPES.boss;
const dt = 1 / 60;
const map = new TileMap(-20, -20, 40, 40, 'floor');

// a boss throwing `move` at a player `away` px to its right. each step gives the player controls(boss, player)
function fight(move, away, on = map) {
  const boss = new Enemy('boss', 0, 0);
  const player = Object.assign(new Character(boss.x + away, 0, { ...PLAYER, hitParticles: null }), { health: 1000 });
  player.y = boss.y + game.feetBelowCentre(boss.settings) - game.feetBelowCentre(player.settings);
  Object.assign(boss, { currentWeapon: () => move, ai: () => ({ ...STAND_STILL, aim: { x: player.x, y: player.y }, attack: !boss.thrown }) });
  const world = { map: on, players: [player], enemies: [boss], npcs: [], characters: [player, boss], arrows: [] };
  const step = (controls = STAND_STILL) => {
    boss.update(dt, world);
    boss.thrown ||= boss.swing !== null;
    player.update({ ...STAND_STILL, ...controls }, dt, world);
  };
  return { boss, player, step };
}
const [slam, leap] = [moves[0].weapon, moves[1].weapon];

// every slam lasts long enough for its shockwave to get all the way out, and is over before the next
for (const { weapon: w } of moves) {
  (w.combo ?? [{}]).forEach((_, i) => {
    const hit = game.comboHit(w, i);
    assert(hit.impact + (hit.swingTime * (1 - game.SLAM.drop) - dt) * SHOCK.speed >= hit.shock, `${hit.attack} ${i} has time for its shockwave`);
    assert(hit.cooldown >= hit.windup + hit.swingTime - 1e-9, `${hit.attack} ${i} is over before the next`);
  });
}

// out of the slam but not its shockwave: hit once, later, and for less
{
  const { boss, player, step } = fight(slam, slam.reach + 70);
  while (!boss.swing?.landed) step();
  assert.strictEqual(player.health, 1000, 'clear of the slam');
  while (boss.swing) step();
  assert.strictEqual(1000 - player.health, slam.damage * SHOCK.hurts, 'the shockwave gets there, once');
}
// too far for either
{
  const { boss, player, step } = fight(slam, slam.reach + slam.shock + 60);
  do step(); while (boss.swing);
  assert.strictEqual(player.health, 1000);
}
// rolling through the shockwave dodges it, and earns a counter
{
  const { boss, player, step } = fight(slam, slam.reach + 70);
  while (!(boss.swing?.landed && boss.swing.offBy(player) - boss.swing.landed.out < 25)) step();
  step({ roll: true, move: { x: -1, y: 0 } });
  assert(player.roll);
  while (boss.swing) step();
  assert(player.health === 1000 && player.counter > 0, 'rolled through it');
}
// not through walls
{
  const walled = new TileMap(-20, -20, 40, 40, 'floor');
  for (let row = -20; row < 20; row++) walled.tiles[walled.index(4, row)] = 'wall';
  const { boss, player, step } = fight(slam, 170, walled);
  do step(); while (boss.swing);
  assert.strictEqual(player.health, 1000, 'a wall stops it');
}

// a leap goes over the ground to where you were, can't be hit in the air, and lands on you if you stay there
{
  const { boss, player, step } = fight(leap, 200);
  const from = boss.x;
  let top = 0;
  while (!boss.swing?.landed) {
    step();
    top = Math.max(top, boss.air);
    assert(boss.hittable() === boss.air <= LEAP.over);
    assert.strictEqual(player.health < 1000, Boolean(boss.swing?.landed), 'nothing till it lands');
  }
  assert(top > LEAP.height * 0.95 && boss.air === 0, 'up and down again');
  assert(Math.abs(boss.x - from - 200) < 6, `lands where you were (${boss.x - from})`);
  assert.strictEqual(1000 - player.health, leap.damage);
}
// and walking off gets you clear of the landing
{
  const { boss, player, step } = fight(leap, 180);
  while (!boss.swing?.landed) step({ move: { x: boss.swing && !boss.swing.windingUp ? 1 : 0, y: 0 } });
  assert.strictEqual(player.health, 1000, 'keep moving');
}
// it stops at a wall
{
  const walled = new TileMap(-20, -20, 40, 40, 'floor');
  for (let row = -20; row < 20; row++) walled.tiles[walled.index(3, row)] = 'wall';
  const { boss, step } = fight(leap, 200, walled);
  do step(); while (boss.swing);
  assert(boss.x + boss.settings.feetWidth / 2 <= 3 * 32 + 0.01, 'not into the wall');
}

// picking: suits how far off you are, never the same twice running, and only what it's hurt enough for
{
  const boss = new Enemy('boss', 0, 0);
  const mind = game.mindOf(boss);
  const pickAt = (away) => {
    game.pickMove(boss, away);
    mind.last = mind.move;
    mind.done.add(mind.move);
    return mind.move;
  };
  const near = Array.from({ length: 40 }, () => pickAt(60));
  assert(new Set(near).size === 2 && near.every((m, i) => i === 0 || m !== near[i - 1]) && near.every((m) => !m || m.below === 1), 'mixes them up near');
  assert(Array.from({ length: 10 }, () => pickAt(210)).includes(moves[1]), 'leaps at someone far off');
  boss.health = boss.maxHealth * 0.4;
  assert(pickAt(60).below < 1, 'shows off a new one as soon as it can');
  assert(new Set(Array.from({ length: 80 }, () => pickAt(130))).size === 5, 'then uses everything');
  assert.strictEqual(mind.blows, (mind.move?.weapon ?? weapon).combo?.length ?? 1);
}

// and the editor's export makes the same ones again
{
  const saved = moves.map((m) => ({ ...game.typeToData(m, game.MOVE_DEFAULTS), weapon: game.typeToData(m.weapon, game.WEAPON_DEFAULTS) }));
  game.defineEnemy('again', { ...asset('enemies/freaky-four-fingers.json'), moves: JSON.parse(JSON.stringify(saved)) });
  assert.deepEqual(JSON.stringify(game.ENEMY_TYPES.again.moves), JSON.stringify(moves));
}
