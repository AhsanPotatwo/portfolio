// checks Automatic graphics (graphics.js): a fast computer stays on High wherever it goes, a slow one
// ends up on the first level that's fast enough, one a level doesn't help goes back to High and stays
// there, one with no graphics card starts on Lowest and draws fewer px, and picking a level by hand
// turns it off. also its name in the pause menu, and the frame rate on fast screens. run it with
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
function start(saved = null, card = true) {
  return load(['config.js', 'graphics.js'], { LIGHTING: { gpu: true }, GLCanvas: { start: () => card, on: () => card }, localStorage: { getItem: () => saved, setItem: (key, name) => { saved = name; } }, fitResolution() {} });
}

const FAST = { high: 16.7, medium: 16.7, low: 16.7, lowest: 16.7 };
let game = start();
assert.strictEqual(play(game, 20, FAST), 'high', 'a fast computer stays on High');
assert.strictEqual(play(game, 20, { high: 30, medium: 17, low: 16.7 }), 'medium', 'then goes down when it gets somewhere busy, only as far as it has to');
assert.strictEqual(play(start(), 20, { high: 80, medium: 50, low: 40, lowest: 17 }), 'lowest', 'a slow one goes all the way down');
assert.strictEqual(play(start(), 20, { high: 19, medium: 16.7 }), 'medium', 'nearly 60 frames a second is still too slow');
assert.strictEqual(play(start(), 20, { high: 40, medium: 38, low: 17 }), 'low', 'a level that hardly helps is passed by');
game = start();
assert.strictEqual(play(game, 20, { high: 33, medium: 33, low: 33, lowest: 33 }), 'high', "a browser that's holding the page back keeps High");
assert.strictEqual(play(game, 20, { high: 60, medium: 30, low: 20 }), 'high', 'and stops trying');
assert.strictEqual(play(start(), 30, { high: 60, medium: 55, low: 50, lowest: 45 }), 'lowest', 'a slow processor keeps what little a lower level gives it');

// one that takes over half a second a frame, and one that's slow for a moment
assert.strictEqual(play(start(), 20, { high: 900, medium: 700, low: 300, lowest: 20 }), 'lowest', 'frames too long to be true still count, one after another');
game = start();
for (const ms of [400, 350, 300]) game.Graphics.watch(ms, true);
assert.strictEqual(play(game, 20, FAST), 'high', 'a few long frames from something loading are let off');

game = start('low');
game.Graphics.load();
assert.strictEqual(game.Graphics.found, 'medium', 'the next visit starts a level up from the last');
for (const [saved, found] of [[null, 'lowest'], ['low', 'lowest'], ['lowest', 'lowest']]) {
  game = start(saved, false);
  game.Graphics.load();
  assert.strictEqual(game.Graphics.found, found, 'no graphics card starts on Lowest');
  assert.strictEqual(game.Graphics.now.density, 1, 'and draws fewer px, which only helps there');
}

game = start();
game.GAME_SETTINGS.graphics = 'low';
assert.strictEqual(game.Graphics.now, game.GRAPHICS_LEVELS.low, 'a level picked by hand is used');
assert.strictEqual(game.Graphics.now.density, 2, 'as sharp as the others with a graphics card');
assert.strictEqual(play(game, 20, { high: 80, medium: 50, low: 30 }), 'high', "and Automatic doesn't run");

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
