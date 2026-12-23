// checks spacewindow.js: one sunrise each time round, coming up from behind the planet, with the room's sunlight
// only while it's in the window, a night and a day under it, and nothing painted but the glass, however far the camera's gone.
// run it with node js/squimble-quest/tests/spacewindow-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const game = load(['config.js', 'utils.js', 'spacewindow.js'], {
  hexToRgb: (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  radians: (d) => (d * Math.PI) / 180,
  lightHash: (i, seed) => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); },
  lightNoise: () => 0.8,
});
const { SpaceWindow, SPACE_WINDOW } = game;

// all grass, with a city on every px
const [gw, gh] = [64, 32];
SpaceWindow.readGround({ width: gw, height: gh, data: new Uint8ClampedArray(gw * gh * 4).map((v, i) => [80, 0, 240, 255][i % 4]) });

// a frame round a pane of glass
const [w, h] = [320, 112];
const image = { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(255) };
const isGlass = (i) => i % w > 8 && i % w < 311 && i > w * 9 && i < w * 97;
for (let i = 0; i < w * h; i++) if (isGlass(i)) image.data.set([10, 15, 30], i * 4);
const pane = SpaceWindow.glassIn(image);
assert.strictEqual(pane.glass.length, [...Array(w * h).keys()].filter(isGlass).length, 'it finds the glass');

const night = [];
let rises = 0;
let was = 0;
let brightest = 0;
for (let t = 0; t < SPACE_WINDOW.orbit; t += 0.5) {
  SpaceWindow.move(0.5);
  for (const v of [...SpaceWindow.sun, SpaceWindow.sunlight, SpaceWindow.planetlight, SpaceWindow.sunUp]) assert(Number.isFinite(v));
  if (SpaceWindow.sunUp > 0.5 && was <= 0.5) {
    rises++;
    assert(Math.abs(SpaceWindow.sunAt.x - SPACE_WINDOW.top.x) < 60, `it comes up over the middle (${SpaceWindow.sunAt.x})`);
    assert(t > 10 && t < 60, `soon after you walk in (${t})`);
  }
  assert(Math.abs(SpaceWindow.sunUp - was) < 0.4 || SpaceWindow.sunlight === 0, `it doesn't pop out (${t}: ${was} to ${SpaceWindow.sunUp})`);
  if (SpaceWindow.sunlight > 0) assert(SpaceWindow.sunAt.x > -20 && SpaceWindow.sunAt.x < 330 && SpaceWindow.sunAt.y > -20 && SpaceWindow.sunAt.y < 112, 'sunlight comes from a sun in the window');
  was = SpaceWindow.sunUp;
  brightest = Math.max(brightest, SpaceWindow.sunlight);
  if (t % 10 === 0) {
    SpaceWindow.turn();
    const land = [...SpaceWindow.disc.px].filter(Boolean);
    night.push(land.filter((c) => c === 0xffa8e8ff).length / land.length);
  }
}
assert.strictEqual(rises, 1, 'one sunrise each time round');
assert(brightest > 0.95, 'and it gets in');
assert(Math.max(...night) > 0.8 && Math.min(...night) < 0.1, `the cities come on at night and go off by day (${night.map((v) => v.toFixed(2))})`);

// from right across the map either way
for (const off of [-900, -100, 0, 100, 900]) {
  const shifts = Object.fromEntries(Object.entries(SPACE_WINDOW.follow).map(([what, by]) => [what, Math.round(off * by)]));
  SpaceWindow.ship = { t: 3, takes: 8, to: { x: -40, y: 30 }, home: false };
  SpaceWindow.meteor = { t: 0.3, x: 0, y: 20, way: 1 };
  SpaceWindow.paint(pane, shifts);
  assert(pane.px.every((c, i) => isGlass(i) || c === 0xffffffff), 'the frame is left alone');
}
