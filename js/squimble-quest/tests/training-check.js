// checks what the training deck (maps/combat-test.json) leans on: a meter dummy's damage a second (Enemy in
// enemy.js), trainers staying on their spot however hard they swing or get hit, the pace ai turning back
// at each end, and every room's console being one that resets, reachable from the spawn like every enemy is.
// run it with node js/squimble-quest/tests/training-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, FLAT_FLOOR, asset } = require('./load');

const game = loadFighting({ DataFiles: { register() {} }, pathfinder: () => () => ({ move: { x: 0, y: 0 }, aim: null, attack: false }), Drops: { spill() {} } }, ['enemies.js', 'enemy.js']);
const { Enemy, ENEMY_AIS, TILE } = game;
for (const name of ['meter-dummy', 'trainer', 'dummy', 'grunt', 'brute']) game.defineEnemy(name, asset(`enemies/${name}.json`));
const world = { map: FLAT_FLOOR, players: [], enemies: [], npcs: [], characters: [], arrows: [] };
const run = (enemy, seconds) => { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) enemy.update(1 / 60, world); };
const near = (a, b, by, what) => assert(Math.abs(a - b) <= by, `${what}: ${a}, not about ${b}`);

// 10 damage every half a second is 20 a second, past its 100 health too
const dummy = new Enemy('meter-dummy', 0, 0);
dummy.hurt(10);
assert.strictEqual(dummy.damageRate(), null, 'one hit is no rate');
for (let i = 0; i < 14; i++) { run(dummy, 0.5); dummy.hurt(10); }
near(dummy.damageRate(), 20, 0.5, 'damage a second');
assert.strictEqual(dummy.tally.damage, 150);
assert(!dummy.dead);
// a rest starts a new go, and other kinds don't count
run(dummy, 2.2);
dummy.hurt(7);
assert.deepStrictEqual([dummy.tally.damage, dummy.tally.hits], [7, 1]);
const grunt = new Enemy('grunt', 0, 0);
grunt.hurt(5);
assert.strictEqual(grunt.tally, null);

// a trainer's fixed to its spot: its own lunges and recoil, and being hit
const trainer = new Enemy('trainer', 0, 0);
const { x, y } = trainer;
trainer.pushTowards(0, 500);
trainer.pushTowards(1, 500, true);
run(trainer, 1);
assert.deepStrictEqual([trainer.x, trainer.y], [x, y]);

// pace goes 3 tiles down, then 3 up past where it started
const pacer = { x: 0, y: 100 };
const reached = [];
for (let i = 0; i < 2000; i++) { pacer.y += ENEMY_AIS.pace(pacer).move.y; reached.push(pacer.y); }
near(Math.max(...reached), 100 + 3 * TILE, 2, 'lowest');
near(Math.min(...reached), 100 - 3 * TILE, 2, 'highest');

// whoever you fight here has its kind's own senses. they were cut short once, to keep rooms from hearing the hall, and
// then nobody noticed you stood in their doorway
for (const { type, stats, id } of asset('maps/combat-test.json').enemies) {
  if (['grunt', 'sqwomp', 'brute', 'freaky-four-fingers'].includes(type)) assert(stats?.sightRange === undefined && stats?.hearing === undefined, `${id} has its own senses`);
}

// the map: walk it from the spawn, tile by tile
const map = asset('maps/combat-test.json');
const tiles = map.rows.map((row) => row.split(' ').map((code) => map.legend[code]));
const kinds = {};
const kind = (folder, name) => (kinds[folder + name] ??= asset(`${folder}/${name}.json`));
const shut = tiles.map((row) => row.map((name) => !name || Boolean(kind('tiles', name).solid)));
// lights on their own (light-deck-flood) aren't in objects/
const things = map.objects.filter((o) => !o.type.startsWith('light-'));
for (const o of things) {
  const type = kind('objects', o.type);
  if (type.solid) for (let c = 0; c < (type.width ?? 1); c++) shut[o.row - map.top][o.col - map.left + c] = true;
}
const seen = shut.map((row) => row.map(() => false));
const next = [[Math.floor(map.spawn.x / TILE) - map.left, Math.floor(map.spawn.y / TILE) - map.top]];
while (next.length) {
  const [c, r] = next.pop();
  if (shut[r]?.[c] !== false || seen[r][c]) continue;
  seen[r][c] = true;
  next.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
}
for (const e of map.enemies) assert(seen[e.row - map.top][e.col - map.left], `can't walk to the ${e.type} at ${e.col}, ${e.row}`);
const consoles = things.filter((o) => kind('objects', o.type).resets);
assert(consoles.length >= 13, 'a console for every room');
for (const o of consoles) assert([0, 1].some((c) => seen[o.row + 1 - map.top][o.col + c - map.left]), `can't stand in front of the console at ${o.col}, ${o.row}`);
