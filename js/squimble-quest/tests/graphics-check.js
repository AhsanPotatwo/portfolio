// checks Automatic graphics (graphics.js): the test while loading finds the best level that's fast enough,
// however slow the first frames are, and isn't done again once that's High. while playing, a fast computer stays
// on High, a slow moment or a game still warming up changes nothing, a slow one ends up on the first level that's
// fast enough, somewhere new starts on the test's level again, one a level doesn't help goes back to High and stays
// there, and picking a level by hand turns it off. also its name in the pause menu, and the frame rate on fast screens. run it with
// node js/squimble-quest/tests/graphics-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

// plays for some seconds, with ms(level) being how long a frame takes on each level
function play(game, seconds, ms) {
  for (let t = 0; t < seconds * 1000;) {
    const frame = ms[game.Graphics.found];
    game.Graphics.watch(frame, true);
    t += frame;
  }
  return game.Graphics.found;
}
// the clock's the test's own: wait() is a frame that the screen shows every `screen` ms at best
let clock = 0;
let screen = 1000 / 60;
function start(saved = null, card = true) {
  return load(['config.js', 'graphics.js'], { performance: { now: () => clock }, requestAnimationFrame: (done) => { clock = (Math.floor(clock / screen + 1e-6) + 1) * screen; Promise.resolve().then(() => done(clock)); }, LIGHTING: { gpu: true }, GLCanvas: { start: () => card, on: () => card }, localStorage: { getItem: () => saved, setItem: (key, name) => { saved = name; } }, fitResolution() {} });
}

const FAST = { high: 16.7, medium: 16.7, low: 16.7, lowest: 16.7 };
let game = start();
assert.strictEqual(play(game, 40, FAST), 'high', 'a fast computer stays on High');
assert.strictEqual(play(game, 40, { high: 30, medium: 17, low: 16.7 }), 'medium', 'then goes down when it gets somewhere busy, only as far as it has to');
assert.strictEqual(play(start(), 40, { high: 80, medium: 50, low: 40, lowest: 17 }), 'lowest', 'a slow one goes all the way down');
assert.strictEqual(play(start(), 40, { high: 19, medium: 16.7 }), 'medium', 'nearly 60 frames a second is still too slow');
assert.strictEqual(play(start(), 40, { high: 40, medium: 38, low: 17 }), 'low', 'a level that hardly helps is passed by');
game = start();
assert.strictEqual(play(game, 40, { high: 33, medium: 33, low: 33, lowest: 33 }), 'high', "a browser that's holding the page back keeps High");
assert.strictEqual(play(game, 40, { high: 60, medium: 30, low: 20 }), 'high', 'and stops trying');
assert.strictEqual(play(start(), 40, { high: 60, medium: 55, low: 50, lowest: 45 }), 'lowest', 'a slow processor keeps what little a lower level gives it');

// one that takes over half a second a frame, and one that's slow for a moment
assert.strictEqual(play(start(), 40, { high: 900, medium: 700, low: 300, lowest: 20 }), 'lowest', 'frames too long to be true still count, one after another');
game = start();
for (const ms of [400, 350, 300]) game.Graphics.watch(ms, true);
assert.strictEqual(play(game, 40, FAST), 'high', 'a few long frames from something loading are let off');

// one bad moment, and a slow start
game = start();
play(game, 3, { high: 30 });
assert.strictEqual(play(game, 20, FAST), 'high', 'a few slow seconds are let off');
game = start();
for (const ms of [60, 45, 30, 22, 16.7]) play(game, 3, { high: ms, medium: ms });
assert.strictEqual(game.Graphics.found, 'high', "a game that's still speeding up is left to");

// somewhere busy, then somewhere that isn't
game = start();
assert.strictEqual(play(game, 20, { high: 30, medium: 16.7 }), 'medium');
game.Graphics.arrive();
assert.strictEqual(play(game, 20, FAST), 'high', "somewhere new starts on the test's level again");

// no graphics card draws fewer px, which only helps there
game = start(null, false);
game.Graphics.found = 'lowest';
assert.strictEqual(game.Graphics.now.density, 1);

game = start();
game.GAME_SETTINGS.graphics = 'low';
assert.strictEqual(game.Graphics.now, game.GRAPHICS_LEVELS.low, 'a level picked by hand is used');
assert.strictEqual(game.Graphics.now.density, 2, 'as sharp as the others with a graphics card');
assert.strictEqual(play(game, 40, { high: 80, medium: 50, low: 30 }), 'high', "and Automatic doesn't run");

// the pause menu's Graphics picker says which level Automatic is on, as it changes
const { SETTING_ROWS, Graphics } = load(['config.js', 'graphics.js', 'pausemenu.js'], { COLOUR_BLIND_TYPES: {}, drawColoursSample() {} });
const names = SETTING_ROWS.Screen.find(([key]) => key === 'graphics')[3];
assert.strictEqual(names.auto, 'Automatic (High)');
Graphics.found = 'lowest';
assert.strictEqual(names.auto, 'Automatic (Lowest)');

// every screen plays at 60 frames a second or the next rate up that it can keep evenly (sketch.js)
const { evenRate } = load(['sketch.js'], { p5: { prototype: {} } });
for (const [hz, rate] of [[59.94, 60], [60, 60], [75, 75], [90, 90], [100, 100], [120, 60], [144, 72], [165, 82.5], [179, 59.7], [240, 60]]) {
  assert.ok(Math.abs(evenRate(1000 / hz) - rate) < 0.1, `${hz} Hz plays at ${rate}`);
}

// the test while loading. work(level, frame) is how many ms drawing the test's frame takes
async function check(work, { saved = null, card = true, hz = 60 } = {}) {
  screen = 1000 / hz;
  const game = start(saved, card);
  let frame = 0;
  const from = clock;
  await game.Graphics.check(() => { clock += work(game.Graphics.found, frame++); });
  assert.ok(!game.Graphics.checking && game.Graphics.best === game.Graphics.found);
  return { found: game.Graphics.found, frames: frame, seconds: (clock - from) / 1000 };
}
const at = (ms) => (level) => ms[level];
(async () => {
  const fast = await check(at({ high: 5 }));
  assert.strictEqual(fast.found, 'high');
  assert.ok(fast.seconds < 1.5, 'a fast computer hardly waits');
  assert.strictEqual((await check(at({ high: 5 }), { saved: 'lowest' })).found, 'high', 'a low level from last time is forgotten');
  assert.strictEqual((await check(at({ high: 5 }), { saved: 'high' })).frames, 0, "High isn't tested again");
  assert.strictEqual((await check((level, frame) => 5 + 100 * 0.93 ** frame)).found, 'high', "slow first frames don't count");
  assert.strictEqual((await check(at({ high: 5 }), { card: false })).found, 'high', 'no WebGL is only as slow as it turns out');
  assert.strictEqual((await check(at({ high: 15, medium: 14, low: 10 }))).found, 'low', 'playing takes more than the test does');
  const slow = await check(at({ high: 170, medium: 90, low: 40, lowest: 16 }), { card: false });
  assert.strictEqual(slow.found, 'lowest');
  assert.ok(slow.seconds < 6, 'a slow one waits a few seconds');
  assert.strictEqual((await check(at({ high: 5 }), { hz: 30 })).found, 'high', "a browser that's holding the page back keeps High");
  assert.strictEqual((await check(at({ high: 9 }), { hz: 180 })).found, 'high', 'fast screens only need 60');
})();
