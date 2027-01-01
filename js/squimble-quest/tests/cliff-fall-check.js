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

// thrown junk (junk.js) never ends up lying on the rock or half over an edge: thrown every way off the top, at the hill
// from below, and dropped at the edges. it lies on one level, and only what goes over the edge falls
{
  const map = hill();
  const lob = { ...game.WEAPON_DEFAULTS, ...asset('enemies/sqwomp-lobber.json').weapon };
  const world = { map, characters: [], arrows: [], enemies: [], npcs: [] };
  const settle = (junk, about) => {
    let fell = false;
    for (let t = 0; !(junk.loose?.still > 1.5); t += dt) {
      const [x, y, spot] = [junk.x, junk.y - junk.height, junk.y];
      assert.ok(junk.update(dt, world) && t < 10, `${about}: it comes to rest`);
      assert.ok(Math.hypot(junk.x - x, junk.y - junk.height - y) < 24, `${about}: it never jumps`);
      fell ||= junk.y - spot >= TILE;
    }
    assert.strictEqual(junk.height, 0, `${about}: it's on the ground`);
    assert.notStrictEqual(Cliffs.kind(map, map.colAt(junk.x), map.rowAt(junk.y)), 'front', `${about}: not on the rock`);
    const levels = [-1, 0, 1].map((d) => Cliffs.level(map, junk.x + (d * (junk.wide - 4)) / 2, junk.y));
    assert.ok(levels.every((h) => h === levels[0]), `${about}: not half over an edge (${levels})`);
    return { fell, level: levels[1] };
  };
  let falls = 0;
  for (const [col, row] of [[11, 8], [9, 5], [14, 5], [11, 15], [5, 5], [18, 5]]) {
    for (const junk of Object.keys(game.JUNK)) {
      for (let turn = 0; turn < 16; turn++) {
        for (let reach = 190; reach <= 380; reach += 19) {
          const owner = Object.assign(someone(col, row), { junk });
          const angle = (turn * Math.PI) / 8;
          const { fell, level } = settle(new game.Thrown(owner, { ...lob, reach }, angle), `${junk} from ${col},${row}, ${turn}/16 round, ${reach} px`);
          falls += fell;
          if (row === 15 || col === 5 || col === 18) assert.strictEqual(level, 0, 'none gets up the cliff from below');
        }
      }
    }
  }
  assert.ok(falls > 50, 'some of it goes over');
  // dropped right by the edge
  for (const [col, row] of [[8, 5], [15, 5], [11, 9]]) {
    for (let i = 0; i < 30; i++) {
      const dropped = new game.Thrown(someone(col, row), { ...lob, reach: 100 }, 0);
      dropped.tumble(i * 6 - 90, 60, 0);
      settle(dropped, `dropped at ${col},${row}`);
    }
  }
}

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

// a cliff's only a wall to a weapon from below: up on it there's nothing in the way out over the drop, and a slam comes
// down on the brink. walls up there still stop it
{
  const map = hill({ '12,7': '#' });
  const room = (c, deg) => game.clearFloor(c, 60, game.SWING.flat, [(deg * Math.PI) / 180])[0];
  const by = (col, row, y = 0) => {
    const c = Object.assign(someone(col, row), { map });
    c.y += y;
    return c;
  };
  assert.strictEqual(room(by(11, 9, 12), 90), 60, 'out over the front');
  assert.strictEqual(room(by(8, 5), 180), 60, 'out over the left edge');
  assert.strictEqual(room(by(15, 5), 0), 60, 'and the right');
  assert(room(by(11, 12, -12), 270) < TILE, 'not into the rock from the foot of it');
  assert(room(by(7, 5), 0) < TILE, 'nor up onto the side');
  assert(room(by(11, 7), 0) < TILE, "nor into a wall that's up there");

  const club = game.makeWeapon(asset('items/wooden-club.json').weapon, 'wooden-club');
  const slam = (c, deg) => game.slamOut(new game.Slam(c, club, (deg * Math.PI) / 180));
  const open = slam(by(11, 4), 180);
  assert.strictEqual(open, club.reach - club.impact);
  for (const [c, deg] of [[by(11, 9, 12), 90], [by(8, 5), 180], [by(15, 5), 0]]) {
    const out = slam(c, deg);
    const x = c.x + Math.cos((deg * Math.PI) / 180) * out;
    const y = feet(c) + Math.sin((deg * Math.PI) / 180) * out * game.SWING.flat;
    assert(out < open && Cliffs.kind(map, map.colAt(x), map.rowAt(y)) !== 'front' && Cliffs.level(map, x, y) === 2 * TILE, `a slam lands on the brink, aimed ${deg}`);
  }
}
