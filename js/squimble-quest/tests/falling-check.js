// checks falling somewhere new (falling.js): which maps are loaded together, that only a region's own pictures are
// asked for, that there's no fall to somewhere loaded, and that otherwise you fall till it is, for at least a
// moment, and land once, even if it can't load or be drawn. and that it's posed every way it turns. run it with
// node js/squimble-quest/tests/falling-check.js
// no output means it all passed
const assert = require('assert');
const { load, asset, assetFolder } = require('./load');

const MAPS = Object.fromEntries(assetFolder('maps').map(([name, map]) => [name, { name, region: map.region ?? '', world: map.world ?? '', tiles: [`${name} floor`], objects: [{ type: `${name} chair` }], sounds: [{ sound: 'car', carries: `${name} car` }] }]));
const things = (kind) => Object.fromEntries(Object.keys(MAPS).map((name) => [`${name} ${kind}`, { name: `${name} ${kind}`, waiting: true }]));
let asked, arrive, opened;
const nothing = () => {};
const game = load(['falling.js'], {
  MAPS, getMap: (name) => MAPS[name] ?? null, WORLDS: {}, LIGHT_TYPES: {}, TILE_TYPES: things('floor'), OBJECT_TYPES: { ...things('chair'), ...things('car') },
  loadTilePictures: (type) => { type.waiting = false; asked.push(type.name); }, loadArtOf: (type) => asked.push(type.name),
  picturesLoaded: () => new Promise((resolve) => { arrive = resolve; }), breathe: () => Promise.resolve(),
  Editor: { active: false }, PICTURES: { asked: 0, done: 0 }, GAME_W: 960, GAME_H: 540, ART_SCALE: 2, constrain: (v, low, high) => Math.min(high, Math.max(low, v)), randomBetween: (a, b) => (a + b) / 2, random: (list) => list[0],
  ITEM_TYPES: { sword: { image: 'sword.png' } }, Sound: { stopAll: nothing, stop: nothing, update: nothing }, playSound: () => ({ volume: 0 }), Music: { update: nothing },
  player: { x: 0, y: 0, loseCharge: nothing }, worldMap: null, background: nothing, TITLE: { dark: '#000', black: 1, blink: 1, stare: 1 },
  TitleScreen: { opening: null, shut: (then) => then() },
});
const { Regions, Falling, FALL } = game;
// drawn over the hub's floor, and in no map itself, like dirt-worn
game.TILE_TYPES['example floor'].worn = 'trodden';
game.TILE_TYPES.trodden = { name: 'trodden', waiting: true };
// what it looks like is for looking at
Falling.draw = nothing;

const region = (name) => Regions.of(name);
assert.strictEqual(region('magic-room'), region('example'), 'the magic door is right there from the start');
assert.strictEqual(region('marketplace'), region('example'), 'the hub and the market are together');
assert.notStrictEqual(region('light-castle'), region('example'), 'the castle is somewhere else');

// falls for `seconds`, or till it lands
function fall(seconds) {
  for (let t = 0; t < seconds && Falling.now; t += 1 / 60) Falling.frame(1 / 60);
}
const settle = () => new Promise(setImmediate);

(async () => {
  asked = [];
  Regions.load('example');
  assert(asked.includes('marketplace floor') && asked.includes('magic-room chair'), 'all of a region is asked for');
  assert(asked.includes('trodden'), 'with the tiles its own are drawn with');
  assert(asked.includes('marketplace car'), 'and what its sounds take along');
  assert(!asked.some((name) => name.startsWith('light-castle')), "and nothing that isn't in it");
  arrive();
  await settle();

  let landed = 0;
  Falling.through('marketplace', () => landed++);
  assert(landed === 1 && !Falling.now, 'nothing to wait for between maps loaded together');

  // slow: they walk on while the screen shuts, then it goes on falling
  let shut;
  game.TitleScreen.shut = (then) => { shut = then; };
  Falling.through('light-castle', () => landed++, false, { x: 1, y: 0 });
  assert(Falling.leaving.move.x === 1 && !Falling.now, "they're on their way out till it's shut");
  shut();
  assert(Falling.leaving === null && Falling.now, 'and then falling');
  game.TitleScreen.shut = (then) => then();
  fall(60);
  assert(landed === 1 && Falling.now, "it falls till it's loaded");
  arrive();
  await settle();
  fall(FALL.out + 0.1);
  assert(landed === 2 && !Falling.now, 'then it lands');
  assert(game.TitleScreen.opening !== null, 'and the screen opens');
  Falling.through('light-castle', () => landed++);
  assert(landed === 3 && !Falling.now, 'and the next time it just goes');

  // quick: there's still time to see it, and from the dark whatever comes next does the opening
  game.TitleScreen.opening = null;
  Falling.through('light-playhouse', () => landed++, true);
  arrive();
  await settle();
  fall(FALL.in + FALL.least - 0.1);
  assert(Falling.now && Falling.now.out === null, 'it falls for a moment however quick it loads');
  fall(FALL.out + 0.2);
  assert(landed === 4 && game.TitleScreen.opening === null, 'and leaves the opening to what called it');

  // whatever goes wrong, it lands
  const { console: real } = game;
  let told = 0;
  game.console = { ...console, error: () => told++ };
  Falling.draw = () => { throw new Error('broken'); };
  Falling.through('wasteland', () => landed++);
  arrive();
  await settle();
  fall(60);
  assert(landed === 5 && !Falling.now && told === 1, "it lands if the fall can't be drawn, and says so once");
  game.console = real;
  Falling.draw = nothing;
  Regions.load = () => ({ finally: (then) => then() });
  Falling.through('gulistan', () => landed++);
  fall(60);
  assert(landed === 6 && !Falling.now, "it lands if the region can't load");

  // the real poses, on a sheet that's one block of skin
  const part = asset('parts/squimble-final-body.json').armless;
  const [fw, fh] = [32, 48];
  const posing = load(['config.js', 'utils.js', 'art.js', 'poses.js', 'falling.js'], {
    constrain: (v, low, high) => Math.min(high, Math.max(low, v)), lerp: (a, b, t) => a + (b - a) * t, cached: (kept, key, make) => make(),
  });
  posing.armlessSheet = () => ({ part, fw, fh, img: { width: fw * part.frames }, px: new Uint32Array(fw * part.frames * fh * 4).fill(1), colours: { skin: 1, shading: 2, outline: 3, belly: 4 }, poses: new Map() });
  posing.poseCanvas = (px) => px;
  for (const [row] of posing.FALL_TURNS) for (const frame of [1, 3]) assert(posing.fallingPose({}, row, frame).some(Boolean), `it's drawn falling, row ${row} frame ${frame}`);
  // 3 is its outline, which the block hasn't got, so any above its shoulders is an arm in front of its head
  const { w, feet } = posing.POSE;
  for (const row of [1, 2]) assert(posing.fallingPose({}, row, 1).subarray(0, w * (feet - 20)).includes(3), `side on, its near arm's in front of its head, row ${row}`);

  asked = [];
  game.Editor.active = true;
  await Regions.loadAll();
  assert(Object.values(game.TILE_TYPES).every((type) => !type.waiting), 'the editor has every tile');
})().catch((e) => {
  console.log(e.message);
  process.exitCode = 1;
});
