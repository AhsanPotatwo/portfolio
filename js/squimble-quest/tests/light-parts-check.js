// checks that a light map made a part a frame (lightParts in graphics.js) is ready before the camera's off the edge
// of the last one, or a whole one's made in one long frame, and that it rests between them standing still. and that
// what moves is lit live on every level that uses a light map again.
// run it with node js/squimble-quest/tests/light-parts-check.js
// no output means it all passed
const assert = require('assert');
const { load, LIGHTING_FILES } = require('./load');

const { Lighting, Graphics, GRAPHICS_LEVELS } = load(['utils.js', 'tiles.js', ...LIGHTING_FILES, 'worlds.js'], { DataFiles: { register() {} }, UIElement: class {}, TILE: 32, HEX_COLOUR: /^#[0-9a-f]{6}$/i, radians: (d) => (d * Math.PI) / 180, Character: class {}, performance: { now: () => 0 }, Atmosphere: { flash: 0 }, GLCanvas: { on: () => false } });

const PARTS = 11;
const level = { ...GRAPHICS_LEVELS.lowest, ...GRAPHICS_LEVELS.lowest.noCard };
Object.defineProperty(Graphics, 'now', { get: () => level });
let at = 0;
const camera = { view: () => ({ left: at, right: at + 960, top: 0, bottom: 540 }) };
const map = { stamp: 1 };
let whole = 0;
let made = 0;
Object.assign(Lighting, {
  canvases: {},
  onGpu: false,
  settings: () => ({ lightShadows: 0 }),
  freshLights() {},
  compose() {},
  *building() {
    const v = camera.view();
    const m = level.lightMargin;
    const view = { left: v.left - m, right: v.right + m, top: v.top - m, bottom: v.bottom + m, margin: m };
    for (let i = 1; i < PARTS; i++) yield;
    made++;
    return { view, map, stamp: 1, built: ++this.built, age: 0, carried: [] };
  },
});
const { build } = Lighting;
Lighting.build = function (...from) {
  whole++;
  return build.apply(this, from);
};

// 170 px a second at 60 and 30 frames a second, and a roll
for (const speed of [170 / 60, 170 / 30, 11]) {
  Lighting.draw(camera, map);
  whole = 0;
  for (let i = 0; i < 300; i++) {
    at += speed;
    Lighting.draw(camera, map);
    assert(Lighting.frame && !Lighting.broken, 'there is always a light map');
  }
  assert.strictEqual(whole, 0, `none made whole at ${speed.toFixed(1)} px a frame`);
}
made = 0;
for (let i = 0; i < 230; i++) Lighting.draw(camera, map);
assert(made >= 8 && made <= 11, `it rests between them standing still (${made} made)`);

for (const [name, l] of Object.entries(GRAPHICS_LEVELS)) {
  assert.strictEqual(Lighting.liveSources(l).includes('carried'), l.lightEvery > 1, `cars are lit live on ${name}`);
  assert.strictEqual(Lighting.liveSources(l).includes('held'), !l.people, `and what people hold, on ${name}`);
}
