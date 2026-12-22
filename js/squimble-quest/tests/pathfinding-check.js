// checks the enemy pathfinder (pathfinding.js) on tiny maps drawn as text. run it with
// node js/squimble-quest/tests/pathfinding-check.js
// # is wall, . floor, L lava, S spikes, E the enemy and P the player. no output means it all passed
const assert = require('assert');
const { load } = require('./load');

// the same lava and spikes as tiles/lava.json and objects/spikes.json, filled in like TILE_DEFAULTS would
const tile = (name, settings) => ({ name, solid: false, speed: 1, damagePerStep: 0, damagePerSecond: 0, ...settings });
const TILE_TYPES = {
  '#': tile('wall', { solid: true }),
  '.': tile('floor'),
  L: tile('lava', { speed: 0.7, damagePerSecond: 25 }),
  S: tile('spikes', { damagePerStep: 15 }),
};
const game = load(['pathfinding.js'], { TILE: 32, TILE_TYPES });
// a grunt's feet (one tile spots) and the sqwomp's (2 x 1 spots, where E and P mark the left tile)
const NORMAL_FEET = { feetWidth: 24, feetHeight: 14 };
const WIDE_FEET = { feetWidth: 32, feetHeight: 16 };

// just enough of a TileMap (tilemap.js) for planPath() to work
function plan(rows, caution, health = 60, crowd, feet = NORMAL_FEET) {
  const cols = rows[0].length;
  const tiles = rows.join('').replace(/[EP]/g, '.');
  const at = (ch) => ({ col: rows.join('').indexOf(ch) % cols, row: Math.floor(rows.join('').indexOf(ch) / cols) });
  const map = {
    left: 0, top: 0, cols,
    index: (c, r) => r * cols + c,
    footing(...at) { return this.get(...at); }, get: (c, r) => (c >= 0 && r >= 0 && c < cols && r < rows.length ? TILE_TYPES[tiles[r * cols + c]] : null),
    isSolid(c, r) { const t = this.get(c, r); return !t || t.solid; },
  };
  const enemy = { speed: 95, health, maxHealth: 60, settings: feet };
  const e = at('E');
  const p = at('P');
  const result = game.planPath(map, enemy, e.col, e.row, p.col, p.row, caution, crowd);
  result.tiles = result.path.map(({ col, row }) => tiles[row * cols + col]).join('');
  return result;
}

// walks round a wall
const wall = plan([
  '.......',
  '.E.#.P.',
  '...#...',
  '.......',
], 0.15);
assert(wall.reached && !wall.tiles.includes('#'), 'goes round the wall');

// a fork where both ways are the same length but one has lava: it takes the safe side
const fork = plan([
  '#######',
  '#.....#',
  '#E###P#',
  '#..L..#',
  '#######',
], 0.15);
assert(fork.reached && fork.damage === 0, 'picks the safe side of a fork');

// either one spike, or 12 tiles further round
const spikeOrDetour = [
  '#################',
  '#...............#',
  '###.#########.###',
  '###.#########.###',
  '###.#########.###',
  '###.#########.###',
  '###.#########.###',
  '###E....S....P###',
  '#################',
];
assert.strictEqual(plan(spikeOrDetour, 0.15).damage, 15, 'smart takes one spike over a long walk');
assert.strictEqual(plan(spikeOrDetour, 0.5).damage, 0, 'careful walks round');
assert.strictEqual(plan(spikeOrDetour, 0).damage, 15, 'reckless takes the shortest');
// when it's hurt, fear makes even smart walk round
assert.strictEqual(plan(spikeOrDetour, 0.15, 20).damage, 0, 'hurt smart walks round');

// lava that would kill it counts as a wall, so there's no way through
const lethal = plan([
  '#######',
  '#ELLLP#',
  '#######',
], 0, 30);
assert(!lethal.reached && !lethal.tiles.includes('L'), "won't walk to its death");
assert(plan(['#######', '#ELLLP#', '#######'], 0, 60).reached, 'crosses when it would survive');
// below PATH_SAFETY of its health it still walks harmless tiles (it used to see every tile as a wall)
assert(plan(['.......', '.E...P.', '.......'], 0.15, 3).reached, 'nearly dead still walks over floor');
assert.strictEqual(plan(spikeOrDetour, 0, 3).damage, 0, 'nearly dead takes no harm at all');

// no diagonal step past lava on the corner: going from (1,1) to (2,2) would brush (1,2)
const corner = plan([
  '#####',
  '#E..#',
  '#L..#',
  '#.P.#',
  '#####',
], 0.15);
assert(corner.path[0].col === 2 && corner.path[0].row === 1, 'steps round a lava corner');
assert.strictEqual(corner.damage, 0);

// crowd: if an ally is expected along the top of a fork it goes along the bottom
const forkRows = [
  '#######',
  '#.....#',
  '#E###P#',
  '#.....#',
  '#######',
];
const ally = new Map([[1 * 7 + 2, 1], [1 * 7 + 3, 0.6], [1 * 7 + 4, 0.4]]);
assert(plan(forkRows, 0.15, 60, ally).path.every(({ row }) => row >= 2), 'goes the other way round an ally');
// someone standing in a doorway: it goes round through the other door
const door = plan([
  '#.#.#.###',
  '#.......#',
  '#.#.#.###',
  '#E#....P#',
  '#.#.#.###',
], 0.15, 60, new Map([[2 * 9 + 3, 4]]));
assert(door.reached && !door.path.some(({ col, row }) => col === 3 && row === 2), 'goes round someone parked in a door');

// size: feet as wide as a tile don't fit a 1 tile gap (they'd catch on its sides), so the sqwomp goes
// the long way through the 2 wide one, down the line between its tiles. a grunt takes the short way
assert.strictEqual(JSON.stringify(game.footprint(NORMAL_FEET)), "{\"cols\":1,\"rows\":1}");
assert.strictEqual(JSON.stringify(game.footprint(WIDE_FEET)), "{\"cols\":2,\"rows\":1}");
const gaps = [
  '###########',
  '#E........#',
  '#.........#',
  '###.####..#',
  '#.........#',
  '#P........#',
  '###########',
];
const gruntGap = plan(gaps, 0.15);
assert(gruntGap.reached && gruntGap.path.some(({ col, row }) => col === 3 && row === 3), 'a grunt fits the 1 tile gap');
const wideGap = plan(gaps, 0.15, 60, undefined, WIDE_FEET);
assert(wideGap.reached, 'the sqwomp gets there');
assert(wideGap.path.filter(({ row }) => row === 3).every(({ col }) => col === 8), 'the sqwomp goes through the 2 wide gap');
// only a 1 tile way through at all: it can't get there, so it doesn't walk into it
assert(!plan(gaps.map((r) => r.replace('#..#', '##.#')), 0.15, 60, undefined, WIDE_FEET).reached, 'no squeezing through 1 tile');

// cars (movingSolids()) cost the tiles they cover, so one stuck behind a stopped car goes round it
{
  const map = { inside: () => true, index: (c, r) => r * 10 + c, colAt: (x) => Math.floor(x / 32), rowAt: (y) => Math.floor(y / 32), lastCovered: (e) => Math.ceil(e / 32) - 1, movingSolids: () => [{ x: 64, y: 32, w: 64, h: 32 }] };
  const costs = game.crowdCosts({}, { map, enemies: [], npcs: [] });
  assert.strictEqual([...costs.keys()].sort().join(), "12,13", 'a car costs the 2 tiles it covers');
}

// an enemy somewhere that isn't a number (a word in its file for its height made it NaN) gets no route.
// this used to loop forever and freeze the page
{
  const map = { left: 0, top: 0, cols: 3, index: (c, r) => r * 3 + c, footing(...at) { return this.get(...at); }, get: () => TILE_TYPES['.'], isSolid: () => false };
  assert.strictEqual(game.planPath(map, { speed: 95, health: 60, maxHealth: 60, settings: NORMAL_FEET }, NaN, NaN, 1, 1, 0.15).path.length, 0, 'a NaN start gives back no route');
}

// right of way (goesFirst()): exactly one of two stuck enemies goes first, so they always agree
const near = { plan: { path: [{}] } };
const far = { plan: { path: [{}, {}] } };
const tie = { plan: { path: [{}] } };
const idle = {};
const world = { enemies: [far, near, tie] };
assert(game.goesFirst(near, far, world) && !game.goesFirst(far, near, world), 'nearer its goal goes first');
assert(game.goesFirst(near, tie, world) !== game.goesFirst(tie, near, world), 'a tie still has one going first');
assert(game.goesFirst(idle, near, world), "anyone without a plan goes first, since it won't step aside");
