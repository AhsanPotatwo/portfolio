// checks going over cliffs (goOver() and the rest in cliffs.js): walking stops at the edge, a roll jumps off it and lands
// on its feet unhurt, knockback and the bat send people over and the fall hurts them, nobody lands in anything solid or
// goes up a cliff, and enemies jump down after you. run it with
// node js/squimble-quest/tests/cliff-fall-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset, assetFolder } = require('./load');

const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, OBJECT_TYPES: {}, TWO_PI: Math.PI * 2, TILE_TYPES: Object.fromEntries(assetFolder('tiles')),
  feetTile: (c, map) => [map.colAt(c.x), map.rowAt(c.y + game.feetBelowCentre(c.settings))],
  feetY: (c) => c.y + game.feetBelowCentre(c.settings),
  towards: (dx, dy) => ({ x: Math.abs(dx) > 4 ? Math.sign(dx) : 0, y: Math.abs(dy) > 4 ? Math.sign(dy) : 0 }),
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
  tileHarm: (tile) => tile?.damagePerSecond ?? 0,
}, ['tilemap.js', 'art.js', 'cliffs.js']);
const { Character, PLAYER, STAND_STILL, TILE, TileMap, Cliffs, CLIFF_FALL } = game;
for (const type of Object.values(game.TILE_TYPES)) Object.assign(type, { speed: type.speed ?? 1, damagePerStep: 0, stepSounds: null, prints: 0 });
TileMap.prototype.movingSolids = () => [];
game.Particles ??= { burst() {} };
game.DamageNumbers = { add() {}, say() {} };
const dt = 1 / 60;
const LETTERS = { '.': 'grass', F: 'cliff', '|': 'cliff-side', '=': 'cliff-steps', '#': 'wall' };

// a hill 2 tiles high, 8 wide, with low ground all round it but at the back
function hill(changes = {}) {
  const map = new TileMap(0, 0, 24, 20, 'grass');
  for (let row = 0; row < 12; row++) {
    map.set(8, row, row < 10 ? 'cliff-side' : 'cliff');
    map.set(15, row, row < 10 ? 'cliff-side' : 'cliff');
    if (row >= 10) for (let col = 9; col < 15; col++) map.set(col, row, 'cliff');
  }
  for (const [at, tile] of Object.entries(changes)) map.set(...at.split(',').map(Number), LETTERS[tile]);
  const kept = {};
  map.forFrame = (name) => (kept[name] ??= new Map());
  return map;
}
function someone(col, row, health = 1000) {
  const c = new Character(0, 0, { ...PLAYER, hasLook: false, hitInvincible: 0, hitParticles: null });
  c.placeFeetOnTile(col, row);
  return Object.assign(c, { health, maxHealth: health, tile: { speed: 1 } });
}
const feet = (c) => c.y + game.feetBelowCentre(c.settings);
const level = (map, c) => Cliffs.level(map, c.x, feet(c));
// runs it for that many seconds, checking the picture never jumps, and gives back how high it got off the ground
function run(map, c, seconds, controls = {}, others = []) {
  let most = 0;
  for (let t = 0; t < seconds; t += dt) {
    const [x, y] = [c.x, c.y - c.air];
    c.update({ ...STAND_STILL, ...controls }, dt, { map, characters: [c, ...others], arrows: [], enemies: others, npcs: [] });
    most = Math.max(most, c.air);
    assert.ok(Math.hypot(c.x - x, c.y - c.air - y) < 18, 'it moves smoothly over the edge');
  }
  assert.ok(!c.fall, 'it lands');
  assert.ok(Cliffs.tilesOf(map, c.feetBox()).every(([col, row]) => !map.blocksFeet(col, row)), 'never in anything solid');
  return most;
}
const DOWN = { x: 0, y: 1 };
const LEFT = { x: -1, y: 0 };
const RIGHT = { x: 1, y: 0 };

for (const [name, move, col, row] of [['front', DOWN, 11, 8], ['left', LEFT, 9, 5], ['right', RIGHT, 14, 5], ['corner', { x: 1, y: 1 }, 14, 9]]) {
  // walking stops at it
  const map = hill();
  const walker = someone(col, row);
  run(map, walker, 1.5, { move });
  assert.strictEqual(level(map, walker), 2 * TILE, `walking off the ${name} stops at the edge`);
  // a roll goes over, unhurt
  const roller = someone(col, row);
  run(map, roller, 0.6, { move });
  roller.update({ ...STAND_STILL, move, roll: true }, dt, { map, characters: [roller], arrows: [] });
  const up = run(map, roller, 1.2);
  assert.strictEqual(level(map, roller), 0, `a roll goes off the ${name}`);
  assert.ok(up > 2 * TILE, 'it jumps');
  assert.strictEqual(roller.health, 1000, "a jump doesn't hurt");
  // a shove does too, and that hurts
  const shoved = someone(col, row);
  run(map, shoved, 0.6, { move });
  shoved.pushTowards(Math.atan2(move.y, move.x), 200, true);
  run(map, shoved, 1.2);
  assert.strictEqual(level(map, shoved), 0, `a shove goes off the ${name}`);
  assert.strictEqual(shoved.health, 1000 - 2 * CLIFF_FALL.hurts);
  assert.ok(shoved.dazed > 0, 'and leaves them dazed');
}

// up a cliff, nobody goes
{
  const map = hill();
  for (const [move, col, row] of [[{ x: 0, y: -1 }, 11, 13], [RIGHT, 6, 5], [LEFT, 17, 5]]) {
    const c = someone(col, row);
    run(map, c, 0.5, { move });
    c.update({ ...STAND_STILL, move, roll: true }, dt, { map, characters: [c], arrows: [] });
    run(map, c, 1);
    assert.strictEqual(level(map, c), 0, 'no rolling up a cliff');
  }
}

// nowhere to land, or a wall along the edge: it's as solid as it was
{
  const pit = Object.fromEntries([12, 13, 14, 15].flatMap((row) => Array.from({ length: 24 }, (_, col) => [`${col},${row}`, '#'])));
  const rail = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`${i + 9},9`, '#']));
  for (const map of [hill(pit), hill(rail)]) {
    const c = someone(11, 7);
    c.update({ ...STAND_STILL, move: DOWN, roll: true }, dt, { map, characters: [c], arrows: [] });
    run(map, c, 1);
    assert.strictEqual(level(map, c), 2 * TILE, 'not off a cliff with nowhere to land');
  }
}

// batted off, it dies at the bottom and not before, and it goes further than off a shove
{
  const map = hill();
  const bat = game.makeWeapon(asset('items/wooden-bat.json').weapon, 'wooden-bat');
  const batter = Object.assign(someone(11, 6), { targets: () => [] });
  const batted = someone(11, 8, 50);
  game.hitWith(batter, batted, game.fling(batted, batter, { ...bat, ...bat.charged }, Math.PI / 2, new Set([batted])), Math.PI / 2);
  batted.health = 15;
  let fell = 0;
  for (let t = 0; t < 3 && !batted.dead; t += dt) {
    batted.update(STAND_STILL, dt, { map, characters: [batter, batted], arrows: [] });
    if (batted.fall) fell = batted.fall.height;
  }
  assert.strictEqual(fell, 2 * TILE, 'the bat sends them over');
  assert.ok(batted.dead && level(map, batted) === 0, 'the fall finishes them off at the bottom');
}

// you land on whoever's under you
{
  const map = hill();
  const under = someone(11, 15);
  const jumper = Object.assign(someone(11, 9), { targets: () => [under], camera: { shake() {} } });
  const world = { map, characters: [jumper, under], arrows: [] };
  jumper.update({ ...STAND_STILL, move: DOWN, roll: true }, dt, world);
  for (let i = 0; i < 90; i++) jumper.update(STAND_STILL, dt, world);
  assert.strictEqual(level(map, jumper), 0);
  assert.strictEqual(under.health, 1000 - 2 * CLIFF_FALL.stompDamage);
}

// enemies come down after you, by the edge that's towards you, and never when you're level with them or above
{
  const map = hill();
  for (const [at, to] of [[[11, 7], [11, 14]], [[10, 5], [5, 7]], [[13, 5], [19, 8]]]) {
    const [enemy, prey] = [someone(...at), someone(...to)];
    for (let t = 0; t < 3; t += dt) {
      const way = game.hopDown(enemy, map, prey);
      enemy.update({ ...STAND_STILL, move: way ?? STAND_STILL.move, hop: Boolean(way) }, dt, { map, characters: [enemy, prey], arrows: [] });
    }
    assert.strictEqual(level(map, enemy), 0, `it jumps down to ${to}`);
    assert.strictEqual(enemy.health, 1000, 'on its feet');
    assert.strictEqual(game.hopDown(enemy, map, prey), null);
    assert.strictEqual(game.hopDown(prey, map, someone(...at)), null, 'not up');
  }
}
