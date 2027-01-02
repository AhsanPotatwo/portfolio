// checks liquids' surfaces (surface.js): nothing's drawn off the liquid's tiles (a wake running up
// the shore stops at it), the waves stay on it, join up at their edges and move smoothly, the band under the bank is darker than the liquid, foam stays near the
// shore, things on the bank are mirrored in it, and with no liquid on screen there's nothing to draw. and with light (lighting.js):
// a lamp mirrored below where it hangs at night and not by
// day, lava mirroring a spark as a px or two rather than a streak, and the light given back only on
// the liquid. run it with
// node js/squimble-quest/tests/surface-check.js
// no output means it all passed
const assert = require('assert');
const { load, LIGHTING_FILES } = require('./load');

let drawnImage = 0;
let now = 0;
const game = load(['config.js', 'mapcolours.js', 'bottom.js', 'surface.js'], {
  millis: () => now,
  hexToRgb: (hex) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)],
  ImageData: class { constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); } },
  document: { createElement: () => ({ getContext: () => ({ putImageData() {} }) }) },
  drawingContext: { drawImage: () => drawnImage++ },
  Wakes: { draw() {} },
  Particles: { list: [] },
  particleAlpha: () => 0.4,
  particleSize: () => 16,
});
const { Surface, TILE, ART_SCALE } = game;
const ART = TILE / ART_SCALE;

// a 4 x 4 map with water in the middle 2 x 2
const water = { liquid: true, sink: 0.4, colour: '#3b7dd8', surfaceColour: '#d6ecff' };
const sand = { speed: 1 };
// a map whose tile at col, row is get(col, row)
const mapOf = (get) => ({ get, eachTileWith(key, c0, c1, r0, r1, fn) { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (get(c, r)?.[key]) fn(c, r, get(c, r)); } });
const map = mapOf((col, row) => (col >= 0 && col < 4 && row >= 0 && row < 4 ? (col >= 1 && col <= 2 && row >= 1 && row <= 2 ? water : sand) : null));
const edge = (half) => (half * TILE) / 2;
// every coloured px over a few seconds, by where it is (picture px from the world's 0, 0)
const seen = new Map();
for (now = 0; now < 8000; now += 100) {
  Surface.draw(map, 0, 3, 0, 3, edge, edge);
  // a wake from the middle of the water out across the sand
  Surface.line(2 * TILE, 2 * TILE, 4 * TILE, 2 * TILE, 4, 0);
  Surface.pixels.forEach((colour, i) => {
    if (!colour) return;
    const at = (Surface.ox + (i % Surface.w)) + ',' + (Surface.oy + Math.floor(i / Surface.w));
    seen.set(at, colour);
  });
}
assert(drawnImage > 0, 'it draws its layer');
assert(seen.size > 0, 'something shows on the water');
const where = [...seen.keys()].map((k) => k.split(',').map(Number));
const offWater = where.filter(([x, y]) => !map.get(Math.floor(x / ART), Math.floor(y / ART))?.liquid);
assert.strictEqual(offWater.length, 0, `nothing off the water's tiles (${offWater.length} px)`);

// the band under the top bank is darker than the water
const palette = Surface.palette(water);
const brightness = (packed) => (packed & 255) + ((packed >> 8) & 255) + ((packed >> 16) & 255);
assert(brightness(palette.shade) < brightness(packed(water.colour)), 'the bank shade is darker');
assert([...seen.entries()].some(([k, c]) => c === palette.shade && Number(k.split(',')[1]) < ART + game.SURFACE.bank), 'shade under the top bank');

// the waves (Surface.waves()): none unless the tile has them, never off the water, and only in their own few colours
assert.strictEqual(Surface.waves(0), null, 'no waves without Waves');
const wavy = { ...water, waves: 1, clarity: 0.45, bottom: 'sand', bottomColour: '#e0c48a' };
Surface.draw(mapOf((col, row) => (map.get(col, row) === water ? wavy : map.get(col, row))), 0, 3, 0, 3, edge, edge);
const wavePx = [...new Uint32Array(Surface.waveImage.data.buffer)];
assert(wavePx.some(Boolean), 'some waves');
assert(wavePx.every((c, i) => !c || Surface.water[i]), 'no waves off the water');
assert(new Set(wavePx).size <= 16, 'waves are flat colours');
// just as clear on any colour: a shape's step in lightness is the same on blue, sludge and near black
for (const [colour, surfaceColour] of [['#3b7dd8', '#d6ecff'], ['#5a6b34', '#c9d28a'], ['#173040', '#9adcf0']]) {
  const [[shape]] = game.waveTones({ ...wavy, bottom: null, colour, surfaceColour });
  const lighter = game.toOklab(shape)[0] - game.toOklab(game.hexToRgb(colour))[0];
  assert(lighter > 0.02 && lighter < 0.05, `waves show on ${colour} but quietly (${lighter.toFixed(3)})`);
}
// the bottom (findBottom() in bottom.js)
const { WATERBED } = game;
const pool = { ...wavy, bottom: 'tiles' };
const jetty = { speed: 1, overWater: true };
const bottomOf = (get, col0, row0, cols, rows, edge = 0) => {
  const s = { __proto__: Surface, ox: col0 * ART, oy: row0 * ART, w: cols * ART, h: rows * ART };
  s.findShore(mapOf(get), col0, row0, cols, rows, edge * ART);
  return s;
};
const lakeOf = (type) => (col, row) => (col >= 2 && col < 18 && row >= 2 && row < 14 ? (type !== pool && col === 9 && row < 6 ? jetty : type) : sand);
for (const type of [wavy, pool]) {
  const all = bottomOf(lakeOf(type), 0, 0, 20, 16);
  assert(all.bottomPx.every((c, i) => Boolean(c) === Boolean(all.water[i])), `${type.bottom} is all over the bottom, and nowhere else`);
  assert(all.bottomSteps.every((step) => step < game.bottomShelves(type).length), 'every step has a colour');
  // chunks (Surface.shoreChunk()) have to meet with no seams
  const more = WATERBED.reach;
  const part = bottomOf(lakeOf(type), 7 - more, 6 - more, 4 + 2 * more, 4 + 2 * more, more);
  let off = 0;
  for (let y = 6 * ART; y < 10 * ART; y++) for (let x = 7 * ART; x < 11 * ART; x++) if (all.bottomPx[y * all.w + x] !== part.bottomPx[(y - part.oy) * part.w + x - part.ox]) off++;
  assert.strictEqual(off, 0, `${type.bottom} is the same wherever the box starts (${off} px)`);
}
const sandy = bottomOf(lakeOf(wavy), 0, 0, 20, 16);
const stepAt = (col, y) => sandy.bottomSteps[y * sandy.w + col * ART + 8];
const last = WATERBED.shelves.length;
assert.strictEqual(stepAt(13, 8 * ART), last, 'deepest in the middle');
const width = (from, way) => { let n = 0; while (stepAt(13, from + n * way) < last) n++; return n; };
assert(width(2 * ART, 1) > width(14 * ART - 1, -1) + 6, 'you see more of the far bank going down than the near one');
assert.strictEqual(bottomOf(lakeOf(water), 0, 0, 20, 16).bottomPx, null, 'none without Bottom');
// as deep as people sink, and further from the liquid's own colour the shallower it is
const contrast = game.bottomSteps(wavy).map((rgb) => Math.abs(game.toOklab(rgb)[0] - game.toOklab(game.hexToRgb(wavy.colour))[0]));
assert(contrast[0] > 0.06 && contrast.at(-1) < 0.05, `clear in the shallows, its own colour in the deep (${contrast.map((v) => v.toFixed(2))})`);

// a big lake's waves: thin strokes covering a little of it, never filled in shapes (they look like oil), each px moving
// on smoothly, and the same wherever the box they're drawn in starts, or they'd jump as the camera moves
const wavesAt = (time, left = 0, top = 0, w = 300, h = 300) => {
  const px = new Set();
  game.waveStrokes(left, top, w, h, time, (x, y, tone) => {
    assert(x >= 0 && x < w && y >= 0 && y < h && tone >= 0 && tone < 3, 'waves stay in their box');
    px.add(`${x + left},${y + top}`);
  });
  return px;
};
for (const time of [0, 7.3, 400]) {
  const px = wavesAt(time);
  assert(px.size > 900 && px.size < 9000, `waves cover a little of the water (${px.size} px)`);
  let deep = 0;
  for (const at of px) {
    const [x, y] = at.split(',').map(Number);
    if ([1, 2, 3, 4].every((d) => px.has(`${x},${y + d}`))) deep++;
  }
  assert(deep < px.size * 0.02, `waves are strokes, not filled in (${deep} px)`);
  const next = wavesAt(time + game.SURFACE.waves.frameTime);
  assert([...px].filter((at) => next.has(at)).length > px.size * 0.75, 'waves move smoothly');
  const part = wavesAt(time, 100, 100, 100, 100);
  const same = [...px].filter((at) => at.split(',').every((v) => v >= 100 && v < 200));
  assert(same.length === part.size && same.every((at) => part.has(at)), 'waves stay put as the camera moves');
}

// lava's melt (meltStreaks()): streaks of every tone with plenty of its own colour between, creeping rather than jumping,
// and the same wherever the box starts
const meltAt = (time, left = 0, top = 0, w = 300, h = 300) => {
  const px = new Map();
  game.meltStreaks(left, top, w, h, time, (x, y, tone) => px.set(`${x + left},${y + top}`, tone));
  return px;
};
assert.strictEqual(game.meltTones({ ...water, melt: 1 }).length, 3, 'a colour for each tone');
for (const time of [0, 400]) {
  const px = meltAt(time);
  assert.deepStrictEqual([...new Set(px.values())].sort(), [0, 1, 2], 'cooler, hotter and hottest melt');
  assert(px.size > 20000 && px.size < 80000, `streaks, and its own colour between (${px.size} px)`);
  const next = meltAt(time + game.SURFACE.melt.frameTime * 0.4);
  assert([...px].filter(([at, tone]) => next.get(at) === tone).length > px.size * 0.75, 'melt moves smoothly');
  const part = meltAt(time, 100, 100, 100, 100);
  assert(part.size && [...part].every(([at, tone]) => px.get(at) === tone), 'melt stays put as the camera moves');
}

// elixir's sheen (paintSheen()): a film all over it, thinner in little breaks but never gone, creeping rather than jumping (over from one lie
// of the folds to the next too), the same wherever the box starts, and only on its own liquid
const elixir = { ...water, sheen: 1 };
const sheenAt = (time, { tilt = 0, left = 0, top = 0, w = 200, h = 200, kinds = [elixir], quarters = [], wet = () => 1 } = {}) => {
  const px = new Uint32Array(w * h);
  const s = { ox: left, oy: top, w, h, qw: Math.ceil(w / 8), kinds, quarters, water: Uint8Array.from({ length: w * h }, (_, i) => wet(i % w, Math.floor(i / w))) };
  game.paintSheen(s, elixir, time, tilt, px);
  return px;
};
const alike = (one, two) => one.filter((c, i) => c === two[i]).length / one.length;
for (const time of [0, 399.9]) {
  const px = sheenAt(time);
  assert(px.every((c) => c >>> 24 > 30 && c >>> 24 < 200), 'all over it, and see-through');
  const thin = px.map((c) => (c >>> 24 < 70 ? 1 : 0));
  const share = thin.reduce((sum, t) => sum + t, 0) / thin.length;
  assert(share > 0.08 && share < 0.3, `it breaks here and there (${share.toFixed(2)} of it)`);
  const patch = (i) => i % 200 < 184 && i < 184 * 200 && Array.from({ length: 256 }, (_, k) => thin[i + (k % 16) + (k >> 4) * 200]).every(Boolean);
  assert(!thin.some((t, i) => t && patch(i)), 'with no big patches of the liquid under it');
  assert(new Set(px).size > 40, 'of plenty of colours');
  assert(alike(px, sheenAt(time + game.SURFACE.sheen.frameTime)) > 0.6, 'the sheen moves smoothly');
  assert(alike(px, sheenAt(time, { tilt: 0.5 })) < 0.75, 'walking past turns its colours');
  const all = sheenAt(time);
  const part = sheenAt(time, { left: 104, top: 64, w: 48, h: 48 });
  assert(part.every((c, i) => c === all[(64 + Math.floor(i / 48)) * 200 + 104 + (i % 48)]), 'the sheen stays put as the camera moves');
  assert(sheenAt(time, { wet: (x) => (x < 100 ? 1 : 0) }).every((c, i) => i % 200 < 100 || !c), 'none off the liquid');
  const halves = Array.from({ length: 25 * 25 }, (_, i) => (i % 25 < 10 ? elixir : water));
  const shared = sheenAt(time, { kinds: [elixir, water], quarters: halves });
  assert(shared.some(Boolean) && shared.every((c, i) => i % 200 < 80 || !c), 'none on another liquid beside it');
}
// water squirted into it (Surface.stir()) turns it to rings there and nowhere else, landing again in the same place feeds
// the same one, and it's gone after a while
{
  const { Surface, SURFACE, stirredFilm } = game;
  Surface.clear();
  for (let i = 0; i < 9; i++) Surface.stir(100 * game.ART_SCALE + i, 100 * game.ART_SCALE);
  assert.strictEqual(Surface.stirs.length, 1, 'one place, one lot of rings');
  const s = { ox: 0, oy: 0, w: 200, h: 200, stirs: Surface.stirs };
  const { born, fed } = Surface.stirs[0];
  const film = Array.from(stirredFilm(s, born + 1));
  assert(film[100 * 200 + 101] > 0.2 && film.every((v) => v >= 0 && v <= 1), 'stirred where it lands');
  assert(film.every((v, i) => !v || Math.hypot((i % 200) - 100, Math.floor(i / 200) - 100) < SURFACE.stir.size[1] + 2), 'and no further than its rings');
  assert(stirredFilm(s, fed + SURFACE.stir.lasts + 0.01).every((v) => !v), 'it settles');
  Surface.clear();
  assert.strictEqual(Surface.stirs.length, 0, 'and goes with the map');
}
// worked out bit by bit it's the same as all at once
const { SheenFolds } = game;
for (let t = 500; t < 507; t += 0.1) SheenFolds.at(t);
const bits = sheenAt(507);
SheenFolds.lies = null;
assert(alike(bits, sheenAt(507)) === 1, 'the folds come out the same a few rows at a time');

// foam (its whitest) only near the shore
const foam = where.filter(([x, y]) => seen.get(`${x},${y}`) === palette.foam);
const fromShore = ([x, y]) => Math.min(x - ART, 3 * ART - 1 - x, y - ART, 3 * ART - 1 - y);
assert(foam.length, 'some foam');
const far = foam.filter((p) => fromShore(p) > game.SURFACE.foamFar + 4);
assert(far.length <= 4, `foam stays near the shore, bar a glint or two (${far.length} px further out)`);

// mirrored (Surface.mirror()): something on the bank just above the water, but not something over the
// sand beside it, or too far up the bank for its reflection to reach the water
Surface.draw(map, 0, 3, 0, 3, edge, edge);
const thing = (x, y, h) => ({ x, y, w: 20, h, draw() {} });
const bank = thing(1.5 * TILE, TILE - 4, 40);
const beside = thing(3.5 * TILE, 2 * TILE, 40);
const upBank = thing(1.5 * TILE, TILE - 60, 20);
const mirrored = Surface.overLiquid([beside, bank, upBank]);
assert.strictEqual(mirrored.length, 1, `only the one on the bank is mirrored (${mirrored.length})`);
assert.strictEqual(mirrored[0].x, bank.x);

// no liquid on screen, nothing drawn
drawnImage = 0;
Surface.draw(mapOf(() => sand), 0, 3, 0, 3, edge, edge);
assert.strictEqual(drawnImage, 0, 'no liquid, no layer');
Surface.draw(mapOf(() => ({ sink: 0.3, colour: '#5a3d2b' })), 0, 3, 0, 3, edge, edge);
assert.strictEqual(drawnImage, 0, 'mud you sink into is not a liquid, no layer');

// ---------- light ----------
let lightDrawn = 0;
const lit = load(['config.js', ...LIGHTING_FILES, 'bottom.js', 'surface.js'], {
  millis: () => now,
  hexToRgb: game.hexToRgb,
  radians: (d) => (d * Math.PI) / 180,
  UIElement: class {},
  DataFiles: { register() {} },
  ImageData: class { constructor(w, h) { this.data = new Uint8ClampedArray(w * h * 4); } },
  document: { createElement: () => ({ getContext: () => ({ putImageData() {} }) }) },
  drawingContext: { drawImage() {} },
  Wakes: { draw() {} },
  Particles: { list: [] },
  particleAlpha: () => 0.4,
  particleSize: () => 16,
});
const S = lit.Surface;
// an 8 x 8 map with a clear lake in the middle 6 x 6
const clear = { ...water, clarity: 0.45, reflects: 0.85 };
const lake = mapOf((col, row) => (col >= 0 && col < 8 && row >= 0 && row < 8 ? (col >= 1 && col <= 6 && row >= 1 && row <= 6 ? clear : sand) : null));
const sky = (level) => ({ map: lake, ambient: [level, level, level], sky: { sky: [level, level, level], sun: null }, lights: [] });
const lamp = { x: 4 * TILE, y: TILE + 4, z: 2 * TILE, rgb: [1, 0.8, 0.5], radius: 150, length: 0, angle: 0, cone: null };
// every reflection's dashes over a few seconds
const lookAt = (f) => {
  lit.Lighting.frame = f;
  const mirrored = [];
  for (now = 0; now < 4000; now += 250) {
    S.draw(lake, 0, 7, 0, 7, edge, edge);
    mirrored.push(...S.mirrored);
  }
  return { mirrored };
};
const night = lookAt({ ...sky(0.1), lights: [lamp] }).mirrored;
assert(night.length > 0, 'a lamp is mirrored at night');
const mirror = (lamp.y + lamp.z) / ART_SCALE;
const R = game.SURFACE_LIGHT.reflect;
assert(night.every((m) => m.ay - mirror >= -R.tail * R.above - 1 && m.ay - mirror <= R.tail + 2), 'below where it hangs');
assert(night.some((m) => m.ay - mirror > 3), 'a bright lamp streaks on down');
assert.strictEqual(lookAt({ ...sky(1.5), lights: [lamp] }).mirrored.length, 0, 'outshone by day');
// a spark over lava (Mirrors 0.15): a px or two under it, never a column
const lavaPool = { ...water, colour: '#e4572e', surfaceColour: '#ffd23f', reflects: 0.15 };
const lavaLake = mapOf((col, row) => (lake.get(col, row) === clear ? lavaPool : lake.get(col, row)));
const spark = { ...lamp, z: 8, rgb: [1, 0.8, 0.3], radius: 20 };
lit.Lighting.frame = { ...sky(0.1), map: lavaLake, lights: [spark] };
const sparks = [];
for (now = 0; now < 4000; now += 250) {
  S.draw(lavaLake, 0, 7, 0, 7, edge, edge);
  sparks.push(new Set(S.mirrored.map((m) => m.ay)).size);
}
assert(Math.max(...sparks) <= 2, `a spark in lava is a px or two (${Math.max(...sparks)} rows)`);

// the light given back is only on the liquid, and brighter where a reflection is
const ctx = { save() {}, restore() {}, drawImage: () => lightDrawn++ };
const f = { ...sky(0.3), lights: [lamp] };
lit.Lighting.frame = f;
S.draw(lake, 0, 7, 0, 7, edge, edge);
S.lightUp(ctx, f);
assert.strictEqual(lightDrawn, 1, 'it adds to the light map');
const glow = S.glowPixels;
assert(glow.every((c, i) => !c || S.water[i]), 'only on the liquid');
const plain = glow.find((c, i) => c && S.water[i]);
const dash = S.mirrored.find((m) => S.water[(m.ay - S.oy) * S.w + m.ax - S.ox]);
assert(dash, 'a reflection on the liquid');
assert(brightness(glow[(dash.ay - S.oy) * S.w + dash.ax - S.ox]) > brightness(plain), 'brighter on a reflection');

// how lit somewhere is: more near a lamp, none of it behind a beam
const close = lit.lightNear({ ...sky(0), lights: [lamp] }, lamp.x + 10, lamp.y);
const away = lit.lightNear({ ...sky(0), lights: [lamp] }, lamp.x + 140, lamp.y);
assert(close[0] > away[0] && away[0] > 0, 'lit more near a lamp');
const beam = { ...lamp, cone: Math.PI / 2, aim: 0 };
assert.strictEqual(lit.lightNear({ ...sky(0), lights: [beam] }, lamp.x - 40, lamp.y)[0], 0, 'nothing behind a beam');

function packed(hex) {
  return game.packColour(game.hexToRgb(hex));
}

// the light at a lake's tile corners all at once is what lightNear() says at each
const many = { ...sky(0.2), lights: [lamp, beam, { ...lamp, x: lamp.x + 300, y: lamp.y - 77, rgb: [0.2, 0.9, 0.4] }, { ...lamp, x: lamp.x + 90, length: 120, angle: 0.7 }] };
const corners = lit.lightGrid(many, lamp.x - 320, lamp.y - 320, 30, 24, 32);
corners.forEach((bright, i) => {
  const near = lit.lightNear(many, lamp.x - 320 + (i % 30) * 32, lamp.y - 320 + Math.floor(i / 30) * 32);
  assert.strictEqual(bright, Math.fround(Math.max(...near)), `corner ${i} is lit the same`);
});
