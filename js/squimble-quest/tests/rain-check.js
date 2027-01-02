// checks the rain (rain.js): none unless a world or dev mode asks, the ground soaks, puddles and dries, and
// puddles keep to paving. run it with
// node js/squimble-quest/tests/rain-check.js
// no output means it all passed
const assert = require('assert');
const { load, loadFighting } = require('./load.js');

const Debug = { enabled: false, show: {}, cheating(name) { return this.enabled && this.show[name]; } };
const Sound = { voices: [{ key: 'weather rain 0.5' }, { key: 'atmosphere birds 1' }], stop(voice) { this.voices = this.voices.filter((v) => v !== voice); } };
const game = load(['config.js', 'utils.js', 'surface.js', 'worlds.js', 'rain.js'], {
  DataFiles: { register() {} }, Debug, Sound, performance, Graphics: { far: true }, Editor: { active: false }, millis: () => 0, lerp: (a, b, t) => a + (b - a) * t, frameCount: 1, OBJECT_TYPES: { stall: {}, mosaic: { puddles: true }, carpet: { dry: true } },
});
const { Rain, WORLDS, WEATHER_KINDS, worldOf } = game;
const field = { world: 'dry', place: 'outside' };
WORLDS.dry = { weather: [], weatherAmount: 0 };
WORLDS.wet = { weather: ['rain'], weatherAmount: 35 };
const run = (seconds, map = field) => { for (let t = 0; t < seconds; t += 0.05) Rain.update(0.05, map, []); };

// nothing by itself, or with dev mode off
run(30);
assert.strictEqual(Rain.damp + Rain.pool + Rain.spots, 0, 'dry by default');
Rain.next();
assert.strictEqual(Rain.forced, 'rain', 'rain is the first press away');
run(30);
assert.strictEqual(worldOf(field), WORLDS.dry, "dev mode's weather only counts in dev mode");

// it comes on, soaks and fills, and the world's own settings are left alone
Debug.enabled = true;
run(2);
assert(worldOf(field).weatherAmount > 0 && worldOf(field).weatherAmount < WEATHER_KINDS.rain.weatherAmount, 'it comes on slowly');
run(5);
assert(Rain.pool === 0 && Rain.spots > 0, 'spots before puddles');
run(40);
assert.deepStrictEqual([Rain.damp, Rain.pool, Rain.spots], [1, 1, 0], 'soaked');
assert.strictEqual(WORLDS.dry.weatherAmount, 0);
assert.strictEqual(worldOf({ ...field, worldDraft: WORLDS.wet }), WORLDS.wet, "never into the world editor's draft");

// off again: its sound stops, there's a rainbow, and it dries
Rain.next(true);
run(4);
assert.strictEqual(worldOf(field), WORLDS.dry);
assert.deepStrictEqual(Sound.voices.map((v) => v.key), ['atmosphere birds 1'], "only the weather's sound stops");
run(6);
assert(Rain.rainbow() > 0.5, 'a rainbow after');
Rain.night = 1;
assert.strictEqual(Rain.rainbow(), 0, 'not at night');
run(150);
assert.strictEqual(Rain.damp + Rain.pool, 0, 'dry again');

// a rainy world's ground is wet when you get there, and never indoors
Rain.clear();
run(0.05, { world: 'wet', place: 'outside' });
assert(Rain.damp === 1 && Rain.pool > 0.9);
Rain.clear();
run(5, { world: 'wet', place: 'inside' });
assert.strictEqual(Rain.damp + Rain.spots, 0, 'not indoors');

// where puddles lie: on one kind of ground with nothing on it, whole, with room all round
const kinds = {
  c: { name: 'cobble', puddles: 1 }, r: { name: 'city-road', puddles: 1 }, l: { name: 'road-line-across', puddles: 1 },
  g: { name: 'grass', puddles: 0 }, p: { name: 'pond', liquid: true }, w: { name: 'wall', puddles: 1, solid: true },
};
const size = 32;
const mapOf = (tile, stalls = false) => ({
  get: (c, r) => (c < 0 || r < 0 || c >= size || r >= size ? null : kinds[tile(c, r)]),
  objectsAt: (c, r) => (stalls && c % 9 === 4 && r % 7 === 3 ? [{ type: 'stall' }] : []),
});
const S = 16;
// every px under a full puddle on map, as [col, row, x, y], and which kinds of ground each puddle's on
const puddled = (map) => {
  Rain.forget();
  const spots = [];
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) Rain.field(map, c, r).puddle.forEach((v, i) => { if (v < 150) spots.push([c, r, i % S, Math.floor(i / S)]); });
  return spots;
};
const share = puddled(mapOf(() => 'c')).length / (size * size * S * S);
assert(share > 0.03 && share < 0.2, `some of the paving is puddle in full rain and most isn't, got ${share.toFixed(3)}`);

// a pavement beside a road beside grass and a wall, with stalls about
const town = mapOf((c, r) => ['c', 'c', 'c', 'c', 'c', 'r', 'r', 'l', 'r', 'r', 'g', 'g', 'w'][r % 13], true);
const spots = puddled(town);
assert(spots.length > 500, 'there are still puddles with less room');
for (const [c, r, x, y] of spots) {
  assert(Rain.groundAt(town, c, r), 'only on open paving');
  for (const [dc, dr, at] of [[-1, 0, x], [1, 0, S - 1 - x], [0, -1, y], [0, 1, S - 1 - y]]) {
    if (at < 2) assert.strictEqual(Rain.groundAt(town, c + dc, r + dr), Rain.groundAt(town, c, r), 'none reaches a kerb or anything standing there');
  }
}
assert.strictEqual(Rain.groundAt(town, 0, 7), Rain.groundAt(town, 0, 6), "a road's lines are road");
assert(spots.some(([, r]) => r % 13 >= 5 && r % 13 <= 9), 'roads have their own');
assert.strictEqual(Rain.groundAt({ ...mapOf(() => 'c'), objectsAt: () => [{ type: 'mosaic' }] }, 1, 1), 'cobble', 'a mosaic is paving');

// the ground gets wet and the water in it doesn't
const canvas = { width: 0, height: 0, getContext: () => ({ putImageData() {} }) };
game.document = { createElement: () => ({ ...canvas }) };
game.ImageData = class { constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); } };
Object.assign(game.Surface, { showing: true, ox: 0, oy: 0, w: 32, h: 16, water: Uint8Array.from({ length: 32 * 16 }, (_, i) => (i % 32 < 20 ? 0 : 1)), liquidAt: () => ({ liquid: true }) });
Object.assign(Rain, { w: 32, h: 16, spots: 0, damp: 1, pool: 0 });
Rain.forget();
Rain.settle(mapOf((c) => (c < 2 ? 'c' : 'p')), 0, 0, 2, 1);
const wetAt = (x) => Rain.dampImage.data[(5 * 32 + x) * 4 + 3];
assert(wetAt(19) > 0 && wetAt(20) === 0, "wet right up to the water's edge and no further");

// things show in wet paving, not only in puddles, but not in grass or dry ground
const mirrored = (tile, damp = 1) => {
  Rain.forget();
  Rain.damp = damp;
  Rain.settle(mapOf(() => tile), 9, 9, 2, 1);
  return Rain.mirrors.filter((v) => v).length;
};
assert.strictEqual(mirrored('c'), 32 * 16, 'all of the wet paving mirrors');
assert.strictEqual(mirrored('g'), 0, "grass doesn't");

assert.strictEqual(mirrored('c', 0), 0, 'nor does dry paving');

// a road's lower than the pavement beside it, and nothing shows in the kerb between them
kinds.s = { name: 'sidewalk', puddles: 1 };
Rain.forget();
const street = mapOf((c, r) => (r < 10 ? 's' : 'r'));
// the first drops land anywhere: some boxes of ground get several and plenty get none, not one each like a grid
{
  const first = new Map();
  let wet = 0;
  for (let r = 0; r < 12; r++) {
    for (let c = 0; c < 12; c++) {
      Rain.dropsOn(c, r, new Float64Array(S * S).fill(0.5)).forEach((v, i) => {
        if (v >= 60) return;
        const key = `${Math.floor((c * S + (i % S)) / 6)},${Math.floor((r * S + Math.floor(i / S)) / 4)}`;
        first.set(key, (first.get(key) ?? 0) + 1);
        wet++;
      });
    }
  }
  const boxes = ((12 * S) / 6) * ((12 * S) / 4);
  assert(wet > 0 && first.size < boxes * 0.6, 'bare ground between the first drops');
  assert(Math.max(...first.values()) > 15, 'and some land together');
}

const [pavement, road] = [9, 10].map((r) => Rain.field(street, 9, r));
const { kerb } = game.RAIN.road;
assert(pavement.part.every((p) => p !== 2) && road.part.every((p) => p === 2), 'only the road is low');
assert(pavement.sheen.slice((S - kerb) * S).every((v) => v === 0), 'the kerb mirrors nothing');
assert(pavement.sheen.slice(S, 8 * S).some((v) => v > 100), 'the slabs over it do');
Rain.forget();
assert(Rain.field({ ...street, objectsAt: () => [{ type: 'carpet' }] }, 9, 9).sheen.every((v) => v === 0), 'a carpet mirrors nothing');
Rain.forget();

// a stage stands up off the ground: its floor mirrors what's on it, its front nothing, and it's in what the street
// mirrors, in front of whoever's up there
const stage = { obj: { type: 'stage', col: 9, row: 7 }, type: { name: 'stage', width: 1, height: 2, raised: { height: 14 } }, art: 'stage', height: 14, w: S, h: 2 * S, x: 9 * S, foot: 9 * S };
const square = { ...street, objects: [stage.obj] };
Rain.forget();
Rain.decksKept = { objects: square.objects, length: 1, list: [stage] };
const [middle, foot] = [9.5 * game.TILE, 9 * game.TILE];
assert.deepStrictEqual([foot - 40, foot - 4, foot + 4].map((y) => Rain.upAt(square, middle, y).up), [14, 0, 0], 'only its floor is up off the ground');
{
  const steps = { ...stage, steps: true, foot: 10 * S, h: S };
  Rain.decksKept.list = [steps];
  const at = [0, 0.5, 1].map((up) => Rain.upAt(square, middle, (10 - up) * game.TILE));
  assert.deepStrictEqual(at.map(({ up, clear }) => [up, clear]), [[0, 1], [7, 0.5], [14, 0]], 'fading out of the ground up its steps');
  Rain.decksKept.list = [stage];
}
const boards = Rain.field(square, 9, 8);
assert(boards.sheen.slice((S - 14) * S).every((v) => v === 0), 'its front mirrors nothing');
assert(boards.part.slice(0, (S - 14) * S).every((p) => p === 3), 'its floor is its own');
{
  const { endsOf, seen } = Rain;
  Object.assign(Rain, { ox: 0, oy: 0, w: 20 * S, h: 20 * S, endsOf: () => ({ top: 0, blank: 0 }), seen: () => ({ canvas: { width: S, height: 14 }, early: 0 }) });
  Object.assign(game, { frameSize: () => ({ w: S, h: 2 * S }), artFrame: () => 0 });
  const [front] = Rain.standing(square);
  assert.deepStrictEqual([front.up, front.foot, front.h], [0, foot, 28], 'the street mirrors its front');
  Object.assign(Rain, { endsOf, seen, decksKept: null });
  Rain.forget();
}

// walking along with it getting wetter a few rows at a time (settle()) comes to the same as doing it all at once
game.hexToRgb = () => [60, 80, 100];
game.MapColours = { hex: (colour) => colour };
const long = mapOf((c, r) => (r % 9 < 5 ? 's' : 'r'));
const plates = () => [Rain.water, Rain.mirrors, ...Object.values(Rain.plates).map((p) => p.px)].map((px) => Buffer.from(px.slice().buffer).toString('base64'));
const soak = (col, row, wet) => {
  Object.assign(Rain, { spots: 1, damp: wet, pool: wet });
  Rain.settle(long, col, row, 8, 6);
};
Object.assign(Rain, { w: 8 * S, h: 6 * S, key: null });
for (const [col, row, wet] of [[0, 0, 0.3], [1, 0, 0.5], [1, 1, 0.7], [3, 0, 1], [2, 2, 1]]) soak(col, row, wet);
for (let n = 0; n < 6; n++) soak(2, 2, 1);
const bits = plates();
Rain.key = Rain.plates = null;
soak(2, 2, 1);
assert(plates().every((px, i) => px === bits[i]), 'a bit at a time is the same as all at once');

// where a map has no tiles you're looking at the sky behind it, which doesn't get wet: not when it's soaked, nor from the first drops
Object.assign(Rain, { w: 32, h: 16 });
for (const wet of [{ damp: 1, spots: 1, pool: 1 }, { damp: 0, spots: 0.5, pool: 0 }]) {
  Rain.forget();
  Object.assign(Rain, wet);
  Rain.settle(mapOf((c) => (c < 10 ? 'c' : 'nothing')), 9, 9, 2, 1);
  const wetPx = (from) => Rain.dampImage.data.filter((v, i) => i % 4 === 3 && v && (i >> 2) % 32 >= from && (i >> 2) % 32 < from + 16).length;
  assert(wetPx(0) > 0 && wetPx(16) === 0, 'only the ground gets wet');
}

// wet paving shows less of the sky by day, when it's so much lighter than the stone
const skyIn = (night) => {
  Rain.forget();
  Object.assign(Rain, { night, damp: 1, spots: 1, pool: 0 });
  Rain.settle(mapOf(() => 'c'), 9, 9, 2, 1);
  return Rain.plates.heaven.px.reduce((sum, v) => sum + v, 0);
};
assert(skyIn(0) > 0 && skyIn(0) < skyIn(1) * 0.5, 'less sky in wet stone by day');

// the infinite roll and nothing hurts cheats (player.js)
const cheats = { enabled: true, show: { infiniteRoll: true, unhurt: true }, cheating: Debug.cheating };
const { Player, ROLL } = loadFighting({ Debug: cheats }, ['player.js']);
const p = Object.assign(Object.create(Player.prototype), { breath: 0, health: 50, settings: { hurtFlashTime: 0 } });
p.breathe(0.1, { characters: [] });
assert.strictEqual(p.breath, ROLL.breaths);
p.hurt(10);
assert.strictEqual(p.health, 50);
cheats.enabled = false;
p.hurt(10);
assert.strictEqual(p.health, 40, 'only in dev mode');

// a world whose weather only falls at night: all of it then, none by day, coming on in the evening
{
  const { weatherShare } = game;
  const share = (hour) => weatherShare({ weatherNight: true }, hour);
  assert.deepStrictEqual([0, 12, 23, 24].map(share), [1, 0, 1, 1], 'only at night');
  assert(share(18) > 0 && share(18) < share(18.4) && share(18.4) < 1, 'it comes on slowly');
  assert.strictEqual(weatherShare({}), 1, 'any other world has it all day');
}

// getting somewhere that's already wet only works out the ground in view at once, and its drops and the rest after
{
  const map = { ...mapOf(() => 'c'), objects: [], standingObjects: () => [] };
  Rain.clear();
  Rain.hurry = true;
  assert(Rain.warm(map, 8, 8, 6, 4), 'what shows is ready straight away');
  assert(Rain.fields.size === 24 && [...Rain.fields.values()].every((f) => !f.drop), 'and nothing else');
  assert(Rain.warmedArt !== map && !Rain.hurry, 'the rest is still to do');
  for (let i = 0; i < 2000 && Rain.warmedArt !== map; i++) Rain.warm(map, 8, 8, 6, 4);
  assert(Rain.warmedArt === map && Rain.fields.size > 24 && [...Rain.fields.values()].every((f) => f.drop), 'which gets done');
  Rain.clear();
}
