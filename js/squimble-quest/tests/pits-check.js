// checks pits (pits.js): a roll clears one and a late one still saves you, walking in hurts you and throws you back where
// you stood, enemies won't walk in but can be shoved in, which kills them, a boss gets thrown back, and what goes in
// comes back up on your side, and how light gets down one. run it with
// node js/squimble-quest/tests/pits-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, assetFolder } = require('./load');

const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, OBJECT_TYPES: {}, TWO_PI: Math.PI * 2, TILE_TYPES: Object.fromEntries(assetFolder('tiles')),
  feetTile: (c, map) => [map.colAt(c.x), map.rowAt(c.y + game.feetBelowCentre(c.settings))],
  feetY: (c) => c.y + game.feetBelowCentre(c.settings),
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
  tileHash: (col, row) => Math.abs(col * 7 + row * 13),
  tileHarm: (tile) => (tile?.pit ? Infinity : tile?.damagePerSecond ?? 0),
  Drops: { clearest: (map, gap, spot) => spot(), landing: (map, x, y) => ({ x, y }) }, DUBLOONS: { gap: 10 },
}, ['tilemap.js', 'art.js', 'cliffs.js', 'pits.js']);
const { Character, PLAYER, STAND_STILL, TILE, TileMap, Pits, PIT, PIT_SHEET } = game;
for (const type of Object.values(game.TILE_TYPES)) Object.assign(type, { speed: type.speed ?? 1, damagePerStep: 0, stepSounds: null, prints: 0 });
TileMap.prototype.movingSolids = () => [];
game.Particles ??= { burst() {} };
game.DamageNumbers = { add() {}, say() {} };
const dt = 1 / 60;
const DOWN = { x: 0, y: 1 };

// a ravine 3 tiles across, rows 8 to 10
function ravine() {
  const map = new TileMap(0, 0, 20, 20, 'grass');
  for (let row = 8; row < 11; row++) for (let col = 0; col < 20; col++) map.set(col, row, 'pit');
  const kept = {};
  map.forFrame = (name) => (kept[name] ??= new Map());
  map.drops = [];
  return map;
}
function someone(col, row, { you = true, ...settings } = {}) {
  const c = new Character(0, 0, { ...PLAYER, hasLook: false, hitInvincible: 0, hitParticles: null, ...settings });
  c.placeFeetOnTile(col, row);
  if (you) c.camera = { shake() {} };
  c.die = function () { this.dead = true; };
  return Object.assign(c, { health: 100, maxHealth: 100, tile: { speed: 1 } });
}
const feetRow = (map, c) => map.rowAt(c.y + game.feetBelowCentre(c.settings));
// runs it for that many seconds, or until done says so. whether it fell in
function run(map, c, seconds, controls = {}, done = () => false) {
  let fell = false;
  for (let t = 0; t < seconds && !done() && !c.dead; t += dt) {
    c.update({ ...STAND_STILL, ...controls }, dt, { map, characters: [c], arrows: [], enemies: [], npcs: [] });
    fell ||= Boolean(c.fall);
  }
  return fell;
}

// a roll from the edge gets you over, and so does one a moment after you've walked off it
for (const late of [false, true]) {
  const map = ravine();
  const c = someone(10, 7);
  run(map, c, 2, { move: DOWN }, () => (late ? c.overPit > 0 : feetRow(map, c) === 7 && c.y > someone(10, 7).y + 6));
  assert.ok(!c.fall, 'not in yet');
  run(map, c, dt, { move: DOWN, roll: true });
  assert.ok(!run(map, c, 1.5), `a roll clears it${late ? ', just in time' : ''}`);
  assert.ok(feetRow(map, c) > 10, 'and lands on the far side');
}

// walking in hurts and puts you back on the side you came from
{
  const map = ravine();
  const c = someone(10, 7);
  assert.ok(run(map, c, 1, { move: DOWN }), 'walking in is a fall');
  run(map, c, 2.5);
  assert.ok(!c.fall && feetRow(map, c) === 7 && c.air === 0, 'thrown back to where it stood');
  assert.strictEqual(c.health, 100 - PIT.hurts);
}

// your own lunge stops at the edge, but knockback doesn't
for (const knocked of [false, true]) {
  const map = ravine();
  const c = someone(10, 7);
  run(map, c, dt);
  c.pushTowards(Math.PI / 2, 420, knocked);
  assert.strictEqual(run(map, c, 0.6), knocked);
}

// enemies stop at the edge however long they walk at it, and a shove is the end of them
{
  const map = ravine();
  const c = someone(10, 7, { you: false });
  assert.ok(!run(map, c, 2, { move: DOWN }), 'nobody else walks in');
  c.pushTowards(Math.PI / 2, 300, true);
  assert.ok(run(map, c, 3) && c.dead, 'a shove kills it');
  const boss = someone(10, 7, { you: false, title: 'Boss' });
  run(map, boss, dt);
  boss.pushTowards(Math.PI / 2, 500, true);
  run(map, boss, 3);
  assert.ok(!boss.dead && !boss.fall && feetRow(map, boss) === 7, 'a boss is thrown back');
  assert.strictEqual(boss.health, 100 - Math.round(100 * PIT.hurtsBig));
}

// what goes in comes back up once, on solid ground at the edge on the side you're on, however far off you are. it goes
// smoothly all the way and only bounces on the ground
for (const row of [1, 5, 13, 19]) {
  const map = ravine();
  game.worldMap = map;
  game.player = someone(10, row);
  Pits.owe(map, 'coin', 10.5 * TILE, 9.5 * TILE);
  for (let t = 0; t < 1; t += dt) Pits.update(dt);
  assert.strictEqual(map.drops.length, 1);
  const at = map.rowAt(map.drops[0].y);
  assert.ok(row < 8 ? at === 7 || at === 6 : at === 11 || at === 12, `at the edge on your side (row ${at}, you on ${row})`);
  const drop = map.drops[0];
  let last = null;
  for (let t = 0; t <= Pits.popTime(drop.high); t += dt) {
    drop.flight = t / Pits.popTime(drop.high);
    const now = Pits.popped(drop);
    if (last) assert.ok(Math.hypot(now.x - last.x, now.y - last.y) < 4 && Math.abs(now.height - last.height) < 9, 'no jumps');
    if (last && last.height > 0 && now.height < 1.5) assert.ok(!Pits.over(map, now.x, now.y + (row < 8 ? -4 : 4)), 'nothing bounces on thin air');
    last = now;
  }
}

// the ground on its own in one is a pillar, with its own rock all the way down, and wider ground ends on each side
{
  const map = ravine();
  const { across, down } = PIT_SHEET;
  const sort = (col, row) => { const at = Pits.wallAt(map, col, row); return at && [Math.floor(at[0] / across), at[1]]; };
  assert.deepEqual([sort(5, 8), sort(5, 9), sort(5, 8 + down)], [[0, 0], [0, 1], null], 'the far wall, then the dark');
  map.set(5, 8, 'grass');
  assert.deepEqual([sort(5, 9), sort(5, 10)], [[3, 0], [3, 1]], 'a pillar');
  assert.strictEqual(Pits.wallAt(map, 5, 9)[0], Pits.wallAt(map, 5, 10)[0], 'the same one all the way down');
  // its worn corners are lit as the pit, all inside its own tile
  const corners = Pits.shapes(map).holes.filter((b) => b.x1 - b.x0 < TILE && b.y1 - b.y0 < TILE);
  assert.strictEqual(corners.length, 6, 'the two at the front, as there is ground behind it');
  for (const b of corners) assert.ok(b.x0 >= 5 * TILE && b.x1 <= 6 * TILE && b.y0 >= 8 * TILE && b.y1 <= 9 * TILE);
  map.set(6, 8, 'grass');
  assert.deepEqual([sort(5, 9), sort(6, 9)], [[1, 0], [2, 0]], 'its left and right ends');
}

// light only gets to a far wall over the pit: none from behind it, and from in front the near edge shades it further down.
// a bridge across shades it too, and there's no wall under one
{
  const map = ravine();
  const { holes, walls } = Pits.shapes(map);
  assert.strictEqual(JSON.stringify(walls), JSON.stringify([{ x0: 0, x1: 20 * TILE, y0: 8 * TILE, y1: 10 * TILE }]));
  assert.strictEqual(holes.length, 3);
  const [wall] = walls;
  // how much of the wall's lit this far down, with a px of height's shadow going this far up the screen
  const lit = (down, slope, across = 0) => Pits.comesIn(map, wall, { x: -across * down, by: 1, y: wall.y0 + slope * down }).parts.reduce((sum, p) => sum + p.x1 - p.x0, 0);
  const all = wall.x1 - wall.x0;
  assert.strictEqual(lit(10, -1), 0, 'none from behind');
  assert.strictEqual(lit(10, 1), all);
  assert.ok(lit(40, 2) === all && lit(60, 2) === 0, 'the near edge shades it from 48 px down');
  assert.ok(lit(30, 1, 2) < all, 'and so do its sides');
  for (let row = 8; row < 11; row++) map.set(5, row, 'planks');
  map.frames = {};
  for (const name of ['pitShapes', 'pitsOn']) map.forFrame(name).clear();
  assert.strictEqual(Pits.shapes(map).walls.length, 2);
  const beside = Pits.shapes(map).walls[1];
  const parts = Pits.comesIn(map, beside, { x: -20, by: 1, y: beside.y0 + 10 }).parts;
  assert.strictEqual(parts[0].x0, 6 * TILE + 20, 'the bridge shades what is beside it');
}
