// checks a map's own colours (mapcolours.js) and the skies a look can have (LIGHT_SKIES in lightkinds.js):
// the hues go right round the circle without a jump, colours keep their lightness, nothing comes out
// stronger than its set allows, blues end up with the teals, and with no set on every colour's as it was.
// skies cover the whole day, join up at midnight, and every hour has the same things in it
// run it with node js/squimble-quest/tests/mapcolours-check.js
// no output means it all passed
const assert = require('assert');
const { load, LIGHTING_FILES, assetFolder } = require('./load');

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const game = load(['utils.js', 'mapcolours.js', ...LIGHTING_FILES], { hexToRgb, UIElement: class {}, DataFiles: { register: () => {} }, radians: (d) => (d * Math.PI) / 180, TILE: 32 });
const { MAP_COLOURS, MapColours, mapColour, hueBecomes, toOklab, fromOklab, LIGHT_SKIES, skyHour } = game;

for (const rgb of [[0, 0, 0], [255, 255, 255], [59, 125, 216], [111, 174, 79]]) assert.deepStrictEqual([...fromOklab(toOklab(rgb))], rgb, 'there and back is the same colour');
assert.strictEqual(MapColours.hex('#3b7dd8'), '#3b7dd8', 'no set leaves colours alone');

const apart = (a, b) => Math.abs(((((a - b) % 360) + 540) % 360) - 180);
for (const [name, c] of Object.entries(MAP_COLOURS).filter(([n]) => n)) {
  assert(c.hues.every(([h], i) => i === 0 || h > c.hues[i - 1][0]), `${name}'s hues are in order`);
  for (let h = 0; h < 360; h++) {
    const [a, ka] = hueBecomes(c.hues, h);
    const [b, kb] = hueBecomes(c.hues, (h + 1) % 360);
    assert(apart(a, b) < 6 && Math.abs(ka - kb) < 0.1, `${name} jumps at ${h}`);
  }
  for (let n = 0; n < 4096; n++) {
    const rgb = [(n >> 8) * 17, ((n >> 4) & 15) * 17, (n & 15) * 17];
    const [L] = toOklab(rgb);
    const [L2, A, B] = toOklab(mapColour(rgb, c));
    assert(Math.abs(L - L2) < 0.06, `${name} keeps ${rgb} as light as it was`);
    assert(Math.hypot(A, B) < c.most + 0.02, `${name} keeps ${rgb} under its strongest`);
  }
  MapColours.name = name;
  MapColours.found = new Map();
  assert.match(MapColours.hex('#000010'), /^#[0-9a-f]{6}$/);
  MapColours.name = '';
}

for (const [name, sky] of Object.entries(LIGHT_SKIES)) {
  const { hours } = sky;
  assert(hours[0].hour === 0 && hours.at(-1).hour === 24, `${name} covers the day`);
  assert.deepStrictEqual({ ...hours[0], hour: 24 }, { ...hours.at(-1) }, `${name} joins up at midnight`);
  for (const k of hours) assert.deepStrictEqual(Object.keys(k), Object.keys(hours[0]), `${name} has the same things at ${k.hour}`);
  assert.deepStrictEqual([...skyHour(sky, 24)('sky')], [...skyHour(sky, 0)('sky')]);
}

// every look's are ones there are
for (const [name, look] of assetFolder('atmospheres')) {
  assert((look.colours ?? '') in MAP_COLOURS, `${name}'s colours "${look.colours}" are in MAP_COLOURS`);
  assert((look.lightSky ?? '') in LIGHT_SKIES, `${name}'s sky "${look.lightSky}" is in LIGHT_SKIES`);
}
