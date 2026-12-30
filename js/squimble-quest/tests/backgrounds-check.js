// checks backgrounds (backgrounds.js): ground over nothing hangs on rock, empty tiles are open air to see and shoot
// across but not to walk on, only on a map with one, tiles that rise come up near you and go down again with a note
// now and then, never high, and every file's pictures are there. run it with
// node js/squimble-quest/tests/backgrounds-check.js
// no output means it all passed
const assert = require('assert');
const fs = require('fs');
const { loadFighting, asset, assetFolder, ASSETS } = require('./load');

const notes = [];
const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, OBJECT_TYPES: {}, UIElement: class {},
  TILE_TYPES: { grass: { name: 'grass' }, stone: { name: 'stone', rises: true, treadSound: 'ding' } },
  tileHeight: () => 0, wallFace: () => false, reachesCeiling: () => false,
  tileHash: (col, row) => Math.abs(col * 7919 + row * 104729),
  Editor: { active: false },
  Cliffs: { level: () => 0, passes: () => false },
  playSound: (name, at, key, { rate }) => { notes.push(rate); },
}, ['datafiles.js', 'tilemap.js', 'backgrounds.js']);
const { Backgrounds, BACKGROUND_DEFAULTS, RISING, TileMap, Arrow, TILE, rockUnder, backgroundTime, timedPicture } = game;

// the rock: down at one end, up at the other, and its pieces join
assert.deepStrictEqual(Array.from(rockUnder(0, 5, 0, false, false), (p) => p.frame), [0, 1, 2, 4, 5]);
assert.strictEqual(rockUnder(0, 1, 0, false, false)[0].frame, 7);

// two islands with nothing between, and a path of stones along the row under
const map = new TileMap(0, 0, 12, 3, null);
for (const col of [0, 1, 10, 11]) map.set(col, 0, 'grass');
for (let col = 0; col < 12; col++) map.set(col, 2, 'stone');
const across = () => map.clearLine(TILE / 2, TILE / 2, 11.5 * TILE, TILE / 2);
const wall = () => Arrow.prototype.wall.call({ from: -1 }, map, 5.5 * TILE, TILE / 2);
assert(!across() && wall(), 'nothing is a wall on a map with no background');
map.background = 'sky';
assert(across() && !wall(), 'and open air with one');
assert(map.isSolid(5, 0) && map.blocksFeet(5, 0), "that you still can't walk on");
assert.strictEqual(Backgrounds.look(map).rock.length, 4, 'rock under each tile of ground, none under stones');

const walker = { x: TILE / 2, y: 2.5 * TILE - game.feetBelowCentre(game.PLAYER) };
const wait = (s) => { for (let t = 0; t < s; t += 1 / 60) Backgrounds.update(1 / 60, map, walker); };
wait(1);
const { rising } = Backgrounds.here;
assert(rising[0].down < 0.05 && rising[11].down > 0.95, 'only the near ones are up');
notes.length = 0;
let seconds = 0;
for (; walker.x < 11.5 * TILE; walker.x += 3) {
  wait(1 / 60);
  seconds += 1 / 60;
}
wait(1);
assert(rising[0].down > 0.95 && rising[11].down < 0.05, 'and they go back down');
assert(notes.length >= 2 && notes.length <= Math.ceil(seconds / RISING.quiet) + 1, `a note now and then (${notes.length} in ${seconds} s)`);
assert(notes.every((rate) => rate >= 1 && rate < 2), 'all inside an octave');

// the files
// times of day: it holds between two alike, fades between two that aren't, and goes round midnight
{
  const hours = [{ at: 5 }, { at: 7, pictures: '-day' }, { at: 17, pictures: '-day' }, { at: 19 }];
  const at = (hour) => backgroundTime({ hours }, hour);
  assert(at(12)[0].pictures === '-day' && at(12)[2] === 0, 'midday is all day');
  assert(!at(0)[0].pictures && at(0)[2] === 0 && !at(22)[0].pictures && at(22)[2] === 0, 'midnight is all night');
  assert(Math.abs(at(6)[2] - 0.5) < 1e-9 && at(6)[1].pictures === '-day' && at(18)[0].pictures === '-day' && !at(18)[1].pictures, 'half way is half faded');
  assert(timedPicture('sky.png', hours[1]) === 'sky-day.png' && timedPicture('sky.png', {}) === 'sky.png', 'an hour has its own file');
}

for (const [name, settings] of assetFolder('backgrounds')) {
  for (const { pictures = '' } of settings.hours ?? []) for (const file of [settings.image, ...(settings.layers ?? []).map((l) => l.image)]) assert(fs.existsSync(`${ASSETS}backgrounds/pictures/${file.replace('.png', `${pictures}.png`)}`), `backgrounds/${name}.json has no ${file} for "${pictures}"`);
  for (const key of Object.keys(settings)) assert(key in BACKGROUND_DEFAULTS, `backgrounds/${name}.json has a setting "${key}" that isn't in BACKGROUND_DEFAULTS`);
  for (const file of [settings.image, settings.under, settings.far?.image, ...(settings.layers ?? []).map((l) => l.image)]) if (file) assert(fs.existsSync(`${ASSETS}backgrounds/pictures/${file}`), `${name}'s picture ${file} isn't there`);
}
for (const [name, { background }] of assetFolder('maps')) if (background) assert(asset('backgrounds/index.json').includes(background), `${name}'s background "${background}" isn't there`);

// the empty tiles a lit one's bright in: one run for each gap, and none on a map whose background isn't
const runs = [];
const seeRuns = () => { runs.length = 0; Backgrounds.eachOpen(map, { left: 0, top: 0, right: 12 * TILE - 1, bottom: TILE - 1 }, (x, y, w, h) => runs.push([x / TILE, y / TILE, w / TILE, h / TILE].join())); return runs.join(' '); };
assert.strictEqual(seeRuns(), '');
game.BACKGROUNDS.sky = { ...BACKGROUND_DEFAULTS, lit: true };
assert.strictEqual(seeRuns(), '2,0,8,1');
