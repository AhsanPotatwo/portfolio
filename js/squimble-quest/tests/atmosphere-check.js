// checks atmospheres (atmosphere.js): every file in atmospheres/ loads with no unknown settings, and
// the particles and sounds it names exist, every pattern joins up at its edges so it tiles, Cover is
// how much of the screen is covered for every pattern, Bands steps it into flat shades, and areas fade
// in over their edge and send their sound from the nearest spot in them.
// run it with node js/squimble-quest/tests/atmosphere-check.js
// no output means it all passed
const assert = require('assert');
const { load, asset, assetFolder } = require('./load');

const warnings = [];
// UIElement is only extended when it loads. nothing gets drawn here
const game = load(['utils.js', 'datafiles.js', 'atmosphere.js'], { console: { warn: (w) => warnings.push(w) }, UIElement: class {}, TILE: 32, constrain: (n, lo, hi) => Math.min(hi, Math.max(lo, n)) });
const { ATMOSPHERES, ATMOSPHERE_PATTERNS, atmosphereField, coverAlpha, defineAtmosphere, areaAmount, areaNearest, Atmosphere } = game;

// every look loads with no typo'd settings or patterns, and the particles and sounds it names exist
const particles = asset('particles/index.json');
const sounds = asset('sounds/index.json');
for (const [name, settings] of assetFolder('atmospheres')) {
  defineAtmosphere(name, settings);
  const a = ATMOSPHERES[name];
  for (const effect of a.particles ?? []) assert(particles.includes(effect), `${name}'s air "${effect}" is a particle effect`);
  for (const key of ['sound', 'sound2', 'sound3']) assert(!a[key] || sounds.includes(a[key]), `${name}'s ${key} "${a[key]}" is a sound`);
}
assert.deepStrictEqual(warnings, []);

for (const [name, pattern] of Object.entries(ATMOSPHERE_PATTERNS)) {
  // joins up: one whole picture across is the same place again. specks are single pixels with nothing
  // to join
  if (name !== 'specks') {
    for (const [x, y] of [[0.13, 0.71], [0.5, 0.02], [0.97, 0.4]]) {
      assert(Math.abs(pattern.value(x, y) - pattern.value(x + 1, y)) < 1e-9, `${name} tiles across`);
      assert(Math.abs(pattern.value(x, y) - pattern.value(x, y + 1)) < 1e-9, `${name} tiles down`);
    }
  }
  // cover is how much of it is at least half solid, give or take the soft edge
  const field = atmosphereField(name);
  for (const cover of [0, 10, 50, 90, 100]) {
    const solid = field.filter((v) => coverAlpha(v, cover, 0, 0) >= 0.5).length / field.length;
    assert(Math.abs(solid - cover / 100) < 0.02, `${name} at ${cover}% cover is ${Math.round(solid * 100)}% covered`);
  }
}

// areas: 1 well inside, 0 outside, easing up across the fade, and an oval's corners are outside it
const box = { col: 0, row: 0, cols: 10, rows: 6, shape: 'box', fade: 2, strength: 100 };
const T = 32;
assert.strictEqual(areaAmount(box, 5 * T, 3 * T), 1);
assert.strictEqual(areaAmount(box, -1, 3 * T), 0);
assert.strictEqual(areaAmount(box, 11 * T, 3 * T), 0);
const across = [0.5, 1, 1.5, 2].map((tiles) => areaAmount(box, tiles * T, 3 * T));
across.slice(1).forEach((v, i) => assert(v > across[i], 'it fades in across its fade'));
assert.strictEqual(areaAmount({ ...box, fade: 0 }, 1, 1), 1, 'no fade is a hard edge');
const oval = { ...box, shape: 'oval' };
assert.strictEqual(areaAmount(oval, 0.5 * T, 0.5 * T), 0, "an oval's corner is outside it");
assert.strictEqual(areaAmount(oval, 5 * T, 3 * T), 1);
// its sound comes from the nearest spot in it: on its edge from outside, where you are from inside
const near = areaNearest(oval, 20 * T, 3 * T, {});
assert(Math.abs(near.x - 10 * T) < 1e-9 && Math.abs(near.y - 3 * T) < 1e-9);
assert.deepStrictEqual(areaNearest(box, 2 * T, 2 * T, {}), { x: 2 * T, y: 2 * T });

// bands step it into that many shades, and 0 bands is smooth
const shades = (bands) => new Set(Array.from({ length: 101 }, (_, i) => coverAlpha(i / 100, 50, 100, bands))).size;
assert.strictEqual(shades(3), 4);
assert(shades(0) > 50);

// the view lifts by the most of the map's look and each area's, by how far into it you are
const lifts = { showing: () => ({ lookUp: 20 }), showingAreas: () => [{ area: 0, a: { lookUp: 100 } }, { area: 1, a: { lookUp: 0 } }], areaState: (i) => ({ inside: [0.5, 1][i] }) };
assert.strictEqual(Atmosphere.lookUp.call(lifts, null), 50);
assert.strictEqual(Atmosphere.lookUp.call({ ...lifts, showing: () => null, showingAreas: () => [] }, null), 0);

// a sound that comes and goes with the hour (rain that only falls at night) is one voice getting louder and quieter.
// another one a frame would pile up till it's deafening
{
  Atmosphere.preview = null;
  let share = 0;
  const voices = [];
  Object.assign(game, {
    Editor: { active: false }, SOUNDS: { rain: {} }, PLACES: { outside: { hear: 1 } }, Rain: { kind: null, ramp: 1 },
    worldOf: () => ({ weatherSound: 'rain', weatherVolume: 40 }), weatherShare: () => share,
    Sound: { voices, stop: (v) => voices.splice(voices.indexOf(v), 1) },
    playSound: (sound, at, key, { volume }) => { const v = { key, volume }; voices.push(v); return v; },
  });
  Atmosphere.showing = () => ({ place: 'outside', sound: '', sound2: '', sound3: '' });
  Atmosphere.showingAreas = () => [];
  Atmosphere.hearThunder = Atmosphere.flashes = () => 0;
  for (share of [0, 0.1, 0.35, 0.8, 1, 0.6, 0.2]) {
    Atmosphere.update({}, 1 / 60, { x: 0, y: 0 });
    assert.strictEqual(voices.length, share ? 1 : 0, `${voices.length} voices of rain at ${share}`);
    if (share) assert(Math.abs(voices[0].volume - 0.4 * share) < 1e-9, 'as loud as there is rain');
  }
  share = 0;
  Atmosphere.update({}, 1 / 60, { x: 0, y: 0 });
  assert.strictEqual(voices.length, 0, 'and it stops when the rain does');
}
