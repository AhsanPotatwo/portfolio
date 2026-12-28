// checks how enemies notice you, tell each other, fight and look for you (senses in enemies.js, tactics.js) on
// little rooms drawn as text. run it with node js/squimble-quest/tests/enemy-ai-check.js
// # is wall, L lava, anything else floor. random numbers come from a seed, so it's the same every time.
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset } = require('./load');

let seed = 1;
const random = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const seeded = Object.create(Math, Object.getOwnPropertyDescriptors(Math));
Object.defineProperty(seeded, 'random', { value: random });
const nothing = () => {};
const said = [];
const game = loadFighting({
  Math: seeded, TWO_PI: Math.PI * 2, lerp: (a, b, t) => a + (b - a) * t, hexToRgb: () => [0, 0, 0], DataFiles: { register: nothing }, Drops: { spill: nothing }, Particles: { burst: nothing }, Sound: { stop: nothing, volumeAt: () => 0 }, SOUNDS: {}, ITEM_TYPES: {}, TILE_TYPES: {},
  feetTile: (c, map) => [map.colAt(c.x), map.rowAt(c.y + game.feetBelowCentre(c.settings))],
}, ['pathfinding.js', 'tactics.js', 'enemies.js', 'enemy.js']);
const { Character, Enemy, PLAYER, TILE, SENSES, STAND_STILL } = game;
game.Remains.add = nothing;
game.DamageNumbers.say = (who, words) => said.push(words);
for (const name of ['grunt', 'brute', 'sqwomp', 'sqwomp-lobber', 'freaky-four-fingers']) game.defineEnemy(name, asset(`enemies/${name}.json`));
for (const name of ['sword', 'axe', 'spear', 'bow']) game.ITEM_TYPES[name] = { weapon: game.makeWeapon(asset(`items/${name}.json`).weapon, name) };

const FLOOR = { solid: false, speed: 1, damagePerStep: 0, damagePerSecond: 0 };
const TILES = { '#': { ...FLOOR, solid: true }, L: { ...FLOOR, damagePerSecond: 25 } };
// just enough of a TileMap (tilemap.js)
function makeMap(rows) {
  const at = (v) => Math.floor(v / TILE);
  const map = {
    left: 0, top: 0, cols: rows[0].length, colAt: at, rowAt: at,
    index: (c, r) => r * rows[0].length + c,
    inside: (c, r) => Boolean(rows[r]?.[c]),
    footing(...at) { return this.get(...at); }, get: (c, r) => (rows[r]?.[c] ? TILES[rows[r][c]] ?? FLOOR : null),
    isSolid: (c, r) => map.get(c, r)?.solid ?? true,
    lastCovered: (v) => Math.ceil(v / TILE) - 1,
    bounds: () => ({ top: 0, bottom: rows.length * TILE }),
    clearLine(x1, y1, x2, y2) {
      const steps = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 8);
      for (let i = 1; i < steps; i++) if (map.isSolid(at(x1 + ((x2 - x1) * i) / steps), at(y1 + ((y2 - y1) * i) / steps))) return false;
      return true;
    },
  };
  const along = (axis) => (box, by) => {
    let gone = 0;
    for (const step = Math.sign(by); Math.abs(gone) < Math.abs(by);) {
      const next = Math.abs(by) - Math.abs(gone) < 1 ? by : gone + step;
      const b = { ...box, [axis]: box[axis] + next };
      for (let r = at(b.y); r <= map.lastCovered(b.y + b.h); r++) for (let c = at(b.x); c <= map.lastCovered(b.x + b.w); c++) if (map.isSolid(c, r)) return gone;
      gone = next;
    }
    return gone;
  };
  map.moveAlongX = along('x');
  map.moveAlongY = along('y');
  return map;
}
const room = (cols, rows) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (r % (rows - 1) && c % (cols - 1) ? '.' : '#')).join(''));

// a room with a player at [col, row] and enemies: [kind, col, row, { holds, ai, stats }]
function scene(rows, [col, row], foes) {
  seed = 1;
  said.length = 0;
  const player = new Character(0, 0, PLAYER);
  player.placeFeetOnTile(col, row);
  const enemies = foes.map(([kind, c, r, { holds, ai, stats } = {}]) => {
    const enemy = new Enemy(kind, c, r, ai, undefined, stats);
    enemy.holds = holds;
    return enemy;
  });
  const world = { map: makeMap(rows), players: [player], enemies, npcs: [], characters: [player, ...enemies], arrows: [] };
  // each frame of `seconds`, with the player's controls from move(), and then each(enemies, time)
  const run = (seconds, each = nothing, move = () => STAND_STILL) => {
    for (let t = 0; t < seconds; t += 1 / 60) {
      player.health = PLAYER.maxHealth;
      player.dead = false;
      player.update(move(t), 1 / 60, world);
      for (const enemy of enemies) enemy.update(1 / 60, world);
      world.arrows = world.arrows.filter((arrow) => arrow.update(1 / 60, world));
      each(enemies, t);
    }
  };
  return { player, enemies, world, run };
}
const between = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const poke = { ...game.WEAPON_DEFAULTS, damage: 1 };

// ---------- noticing ----------
const HALL = room(40, 12);
const deaf = { sightRange: 100, hearing: 20 };
{
  // too far to see or hear, and not looking: left alone, until it's hit from there
  const { player, enemies, run } = scene(HALL, [3, 5], [['grunt', 18, 5, { stats: deaf }], ['grunt', 22, 5, { stats: deaf }], ['grunt', 36, 5, { stats: deaf }]]);
  run(3);
  assert(enemies.every((e) => !e.chasing), "nobody's noticed you from across the hall");
  game.hitWith(player, enemies[0], poke, 0);
  run(1 / 60);
  assert.strictEqual(enemies[0].chasing, player, 'a hit from anywhere tells it');
  assert.strictEqual(enemies[1].chasing, null, 'its friend takes a moment to hear');
  run(0.8);
  assert.strictEqual(enemies[1].chasing, player, 'and then its friends');
  assert.strictEqual(enemies[2].chasing, null, 'but not ones out of its shout');
  assert.strictEqual(said.filter((mark) => mark === '!').length, 2);
}
{
  // even as it dies
  const { player, enemies, run } = scene(HALL, [3, 5], [['grunt', 18, 5, { stats: deaf }], ['grunt', 21, 5, { stats: deaf }]]);
  game.hitWith(player, enemies[0], { ...poke, damage: 999 }, 0);
  run(0.8);
  assert(enemies[0].dead && enemies[1].chasing === player, 'its last shout');
}
{
  // behind its back it takes being nearer (they start off facing down the screen)
  const tall = room(12, 30);
  const sees = (row) => { const s = scene(tall, [5, row], [['grunt', 5, 14, { ai: 'direct', stats: { sightRange: 320, hearing: 20 } }]]); s.run(1); return s.enemies[0].chasing !== null; };
  assert(sees(22), 'in front');
  assert(!sees(6), 'the same behind');
  assert(sees(10), 'nearer behind');
}
{
  // a gun going off out of its hearing makes it curious, and it comes to see
  const { player, enemies, run } = scene(HALL, [8, 5], [['grunt', 20, 5, { stats: { sightRange: 100, hearing: 140 } }]]);
  player.comboWeapon = { attack: 'gun' };
  run(3, () => { player.comboLeft = 0.3; });
  assert(said.includes('?'), 'curious');
  assert(between(player, enemies[0]) < 10 * TILE, 'on its way over');
}
{
  // an arrow landing next to it does too
  const { player, enemies, world, run } = scene(HALL, [3, 5], [['grunt', 18, 5, { stats: deaf }]]);
  const arrow = new game.Arrow(player, game.ITEM_TYPES.bow.weapon, 0);
  arrow.x = enemies[0].x - 40;
  arrow.travelled = arrow.x - player.x;
  arrow.stick();
  world.arrows.push(arrow);
  run(2.5);
  assert(said.includes('?') && enemies[0].x < 17 * TILE, 'goes to see where it came from');
}
{
  // stood in a doorway in plain view, behind a whole room of them: somebody sees you, and everybody gets told
  const rows = [...Array(4).fill('#############....#############'), ...room(30, 16).slice(1)];
  const foes = [4, 9, 14, 19, 24].flatMap((col) => [['sqwomp', col, 11], ['grunt', col, 15]]);
  const { player, enemies, run } = scene(rows, [14, 3], foes);
  run(1.5);
  assert(enemies.every((e) => e.chasing === player), 'the room comes for you');
}
{
  // a wall hides you however near you are. they can hear there's somebody, and come round to look
  const walled = [...room(24, 6).slice(0, 5), '###########.############', ...room(24, 6).slice(1)];
  const pacing = (t) => ({ ...STAND_STILL, move: { x: t % 1 < 0.5 ? 1 : -1, y: 0 } });
  const { enemies, run } = scene(walled, [5, 4], [['grunt', 5, 6, { stats: { speed: 0 } }], ['grunt', 5, 9, { stats: { speed: 0 } }]]);
  run(3, nothing, pacing);
  assert(enemies.every((e) => !e.chasing), 'not through a wall');
  assert(said.includes('?') && !said.includes('!'), 'but it heard something');
}
{
  // half of you showing round a corner is enough
  const { player, enemies, world } = scene(['#########', '#.......#', '#...#...#', '#...#...#', '#...#...#', '#########'], [3, 1], [['grunt', 5, 4]]);
  let hidden = 0;
  for (; player.x < 5 * TILE; player.x++) {
    const middle = world.map.clearLine(enemies[0].x, game.feetY(enemies[0]), player.x, game.feetY(player));
    if (!middle && game.inSight(enemies[0], player, world.map)) hidden++;
    assert(!middle || game.inSight(enemies[0], player, world.map));
  }
  assert(hidden > 0 && hidden < TILE / 2, 'an edge of you shows before your middle does: ' + hidden);
}

// ---------- losing you ----------
{
  const { player, enemies, run } = scene([
    '####################',
    '#........#.........#',
    '#........#.........#',
    '#........#.........#',
    '#..................#',
    '####################',
  ], [6, 2], [['grunt', 3, 2, { stats: { hearing: 40, memory: 4 } }]]);
  run(1);
  assert.strictEqual(enemies[0].chasing, player);
  player.placeFeetOnTile(17, 1);
  enemies[0].placeFeetOnTile(3, 1);
  enemies[0].unseen = SENSES.grace;
  enemies[0].known.x = 6.5 * TILE;
  let looked = false;
  let looking = 0;
  player.hittable = () => false;
  run(3.5, ([e]) => { looked ||= Math.abs(e.x - 6.5 * TILE) < TILE; looking = Math.max(looking, e.unseen); });
  assert(looked && looking > SENSES.grace, 'goes where it last knew you were, not to where you are');
}

// ---------- fighting ----------
// how far off it keeps, on average, and what it does to someone who just stands there
function bout(kind, options, move) {
  const { player, enemies: [enemy], run } = scene(room(26, 20), [8, 10], [[kind, 16, 10, options]]);
  let hits = 0;
  let sum = 0;
  let frames = 0;
  const hurt = player.hurt;
  player.hurt = function (amount) { hits++; hurt.call(this, amount); };
  let furthest = 0;
  run(20, (_, t) => {
    if (t < 3) return;
    frames++;
    sum += between(player, enemy);
    furthest = Math.max(furthest, between(player, enemy));
  }, move && ((t) => move(player, enemy, t)));
  return { hits, apart: sum / frames, furthest, style: enemy.mind.style, enemy };
}
const styles = { claws: 'brawler', sword: 'duelist', spear: 'lancer', axe: 'crusher', bow: 'archer' };
const bouts = {};
for (const [holds, style] of Object.entries(styles)) {
  bouts[holds] = bout('grunt', { holds: holds === 'claws' ? undefined : holds });
  assert.strictEqual(bouts[holds].style, style, `${holds} style`);
  assert(bouts[holds].hits >= 6, `${holds} lands its hits (${bouts[holds].hits})`);
}
assert(bouts.bow.apart > 150, `an archer keeps away (${bouts.bow.apart})`);
assert(bouts.spear.apart > bouts.claws.apart, `a spear fights from further off (${bouts.spear.apart}, ${bouts.claws.apart})`);
assert(bout('brute', {}).style === 'crusher' && bout('sqwomp', {}).style === 'swarmer');
// a sqwomp only ever walks: no rolling or lunging, even with you swinging at it, and it still gets its bites in
{
  const { player, enemies, run } = scene(room(26, 20), [12, 10], [['sqwomp', 4, 4], ['sqwomp', 20, 4], ['sqwomp', 4, 15]]);
  player.comboWeapon = null;
  player.currentWeapon = () => game.ITEM_TYPES.sword.weapon;
  let bites = 0;
  const hurt = player.hurt;
  player.hurt = function (amount) { bites++; hurt.call(this, amount); };
  const was = new Map();
  run(30, (all) => all.forEach((e) => {
    e.health = e.maxHealth;
    assert(!e.roll, 'no rolling');
    const last = was.get(e);
    // being knocked back doesn't count
    if (last && Math.hypot(e.pushVelocity.x, e.pushVelocity.y) < 1) assert(between(e, last) * 60 <= e.type.speed * 1.31, `walking pace (${between(e, last) * 60})`);
    if (e.swing) assert(e.swing.weapon.lunge === 0);
    was.set(e, { x: e.x, y: e.y });
  }), (t) => ({ ...STAND_STILL, aim: { x: enemies[0].x, y: enemies[0].y }, attack: t % 1 < 0.05 }));
  assert(bites >= 8, `still bites (${bites})`);
}
// the boss walks you down and lands its slams
const boss = bout('freaky-four-fingers', {});
assert(boss.style === 'crusher' && boss.hits >= 3, `the boss fights (${boss.style}, ${boss.hits} hits)`);
// someone walking away from an archer still gets hit, so it leads its shots
const strafing = (player, enemy, t) => ({ ...STAND_STILL, move: { x: 0, y: Math.floor(t / 1.4) % 2 ? 1 : -1 } });
assert(bout('grunt', { holds: 'bow' }, strafing).hits >= 3, 'leads its shots');
// each blow of a sword's combo lands before the next starts
{
  const hit = game.wieldedHit(game.ITEM_TYPES.sword.weapon, { tell: 0.32 });
  assert(hit.cooldown >= hit.windup + hit.swingTime);
}

// never more than a couple swinging at once, and they spread out round you
{
  const { player, enemies, run } = scene(room(26, 20), [12, 10], [['grunt', 4, 4], ['grunt', 6, 4], ['grunt', 4, 6], ['grunt', 6, 6], ['grunt', 4, 8], ['grunt', 6, 8]]);
  let most = 0;
  let spread = 0;
  run(15, (all, t) => {
    most = Math.max(most, all.filter((e) => e.mind?.turn).length);
    if (t < 5) return;
    const angles = all.map((e) => Math.atan2(e.y - player.y, e.x - player.x)).sort((a, b) => a - b);
    const gap = Math.max(...angles.map((a, i) => (i ? a - angles[i - 1] : a + Math.PI * 2 - angles[angles.length - 1])));
    if (gap < Math.PI) spread++;
  });
  // one you're coming at can fight back out of turn, but you're stood still here
  assert(most >= 1 && most <= 2, `takes turns (${most})`);
  assert(spread > 200, `gets round you (${spread} frames)`);
}

// nobody steps into lava while they're fighting, whoever they are. a route can still cut across some to save a long
// way round (pathfinding.js)
for (const holds of [undefined, 'sword', 'spear', 'axe', 'bow']) {
  const { run } = scene([
    '##################',
    '#................#',
    '#....LL....LL....#',
    '#....LL....LL....#',
    '#................#',
    '#....LL....LL....#',
    '#....LL....LL....#',
    '#................#',
    '##################',
  ], [8, 4], [['grunt', 2, 2, { holds }], ['grunt', 15, 6, { holds }]]);
  const burning = new Set();
  run(20, (all) => all.forEach((e) => {
    const hot = Boolean(e.tile?.damagePerSecond);
    assert(!hot || burning.has(e) || e.plan, `${holds ?? 'claws'} stays out of the lava`);
    if (hot) burning.add(e);
    else burning.delete(e);
  }));
}

// a coward runs to a friend instead of at you, and brings it back
{
  const { player, enemies: [coward, friend], run } = scene(HALL, [8, 5], [['grunt', 12, 5, { ai: 'coward', stats: { alertRange: 128 } }], ['grunt', 32, 5, { stats: deaf }]]);
  run(1.5);
  assert(coward.chasing === player && coward.x > 13 * TILE, 'runs off');
  run(12);
  assert.strictEqual(friend.chasing, player, 'and fetches help');
}
// a guard doesn't leave its post
{
  const { player, enemies: [guard], run } = scene(HALL, [14, 5], [['grunt', 20, 5, { ai: 'guard' }]]);
  let furthest = 0;
  run(12, ([e]) => { furthest = Math.max(furthest, Math.abs(e.x - 20.5 * TILE)); }, () => ({ ...STAND_STILL, move: { x: player.x > 3 * TILE ? -1 : 0, y: 0 } }));
  assert(guard.chasing === player && furthest < 8 * TILE, `stays near its post (${furthest / TILE} tiles)`);
}

// ---------- throwing junk (junk.js) ----------
// a lobber that's noticed you, and how many times it throws and hits over 15 s, with your controls from move(lobber, player)
function pelted(from, at, move = () => STAND_STILL) {
  const { player, enemies: [lobber], world, run } = scene(room(26, 20), from, [['sqwomp-lobber', ...at]]);
  const out = { player, lobber, world, run, thrown: new Set(), hits: 0, nearest: Infinity };
  game.spotted(lobber, player);
  player.hurt = () => out.hits++;
  run(15, () => {
    world.arrows.forEach((junk) => out.thrown.add(junk));
    out.nearest = Math.min(out.nearest, between(lobber, player));
  }, () => move(lobber, player));
  return out;
}
{
  // stood still across the room you get hit, and it keeps well back
  const { player, lobber, world, run, thrown, hits, nearest } = pelted([6, 10], [16, 10]);
  assert(thrown.size >= 4 && hits >= thrown.size - 2, `its junk lands on you if you stand there (${hits} of ${thrown.size})`);
  assert(nearest > 5 * TILE, `and it doesn't come any closer than it has to (${Math.round(nearest)} px)`);
  // hit with something held up, it drops it and doesn't throw it
  for (let i = 0; i < 600 && !game.heldJunk(lobber); i++) run(1 / 60);
  assert(game.heldJunk(lobber), 'it heaves something over its head');
  world.arrows = [];
  game.hitWith(player, lobber, { ...poke, stagger: 0.2 }, 0);
  run(0.1);
  assert(lobber.charge === null && world.arrows.length === 1 && world.arrows[0].loose, 'a hit makes it drop it');
}
for (const at of [[9, 10], [6, 13], [14, 6]]) {
  // stay right up against it and it still throws, but it all goes over your head
  const { thrown, hits } = pelted([6, 10], at, (lobber, player) => {
    const [x, y] = [lobber.x - player.x, lobber.y - player.y];
    const way = (d) => (Math.hypot(x, y) > 60 && Math.abs(d) > 8 ? Math.sign(d) : 0);
    return { ...STAND_STILL, move: { x: way(x), y: way(y) } };
  });
  assert(thrown.size > 3, `it still throws with you on top of it (${thrown.size})`);
  assert.strictEqual(hits, 0, 'but never hits you there');
}
