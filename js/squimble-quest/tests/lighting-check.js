// checks lighting (lighting.js): every light file loads with no unknown settings, everything that names
// a light names one that exists, shadows of boxes cover the box and fall away from the light, the sun
// rises, goes over and sets with the moon out between, flickers stay between out and full, maps in a
// world share its clock (worlds.js), and dev mode's clock winds round.
// run it with node js/squimble-quest/tests/lighting-check.js
// no output means it all passed
const assert = require('assert');
const { load, LIGHTING_FILES, asset, assetFolder } = require('./load');

const warnings = [];
const game = load(['utils.js', 'tiles.js', ...LIGHTING_FILES, 'worlds.js'], {
  console: { warn: (w) => warnings.push(w) },
  SpaceWindow: { sunlight: 0, planetlight: 0 },
  DataFiles: { register: () => {} },
  hexToRgb: (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  radians: (d) => (d * Math.PI) / 180,
  TILE: 32,
  HEX_COLOUR: /^#[0-9a-f]{6}$/i,
  UIElement: class {},
});
const { LIGHT_TYPES, LIGHT_SKIES, LIGHT_FLICKERS, defineLight, lightSpots, boxShadow, convexHull, skyAt, tileHeight, reachesCeiling, WALL_HEIGHT, LIGHTING } = game;

// every light loads, and its flicker is one there is
for (const [name, settings] of assetFolder('lights')) defineLight(name, settings);
assert.deepStrictEqual(warnings, [], 'every light file loads with no warnings');

// objects, tiles and items only name lights that exist, in a shape lightSpots() understands
for (const folder of ['objects', 'tiles', 'items']) {
  for (const [name, settings] of assetFolder(folder)) {
    if (!settings.light) continue;
    const list = Array.isArray(settings.light) ? settings.light : [settings.light];
    for (const spot of list) {
      const light = typeof spot === 'string' ? spot : spot.light;
      assert(LIGHT_TYPES[light], `${folder}/${name}.json names the light "${light}", but there's no lights/${light}.json`);
      // a spot's own settings are light settings (placedLight() would quietly skip a typo)
      for (const key of Object.keys(typeof spot === 'string' ? {} : spot)) assert(['light', 'x', 'y'].includes(key) || key in game.LIGHT_DEFAULTS, `${folder}/${name}.json has a light with "${key}", which lights don't have`);
    }
    assert.strictEqual(lightSpots(settings.light).length, list.length);
  }
}

// a box's shadow from a light south of it and higher up covers the box and goes north, and stops
const box = { x0: 0, y0: 0, x1: 64, y1: 32, h: 32 };
const inside = (points, x, y) => {
  // convex and going one way round, so a point inside is on the same side of every edge
  const sides = points.map(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    return Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
  });
  return sides.every((s) => s >= 0) || sides.every((s) => s <= 0);
};
const lamp = { x: 32, y: 100, z: 64, radius: 200 };
const shadow = boxShadow(box, lamp, null);
assert(inside(shadow, 32, 16), 'the box is in its own shadow');
assert(inside(shadow, 32, -20), 'the shadow falls away from the light');
assert(!inside(shadow, 32, 60), 'not towards it');
// the top's back corners land at light + (corner - light) * z / (z - h), y = 100 - 100 * 2 = -100
assert(Math.min(...shadow.map(([, y]) => y)) === -100, 'a light above the box casts a shadow that ends');
// a light lower than the box throws it out past its reach
const low = boxShadow(box, { ...lamp, z: 20 }, null);
assert(Math.min(...low.map(([, y]) => y)) < -lamp.radius, "a light below the top can't see over it");
// from the sun, pushed the same way for every corner, and kept to the longest shadow
const sunny = boxShadow(box, null, { x: 0, y: 100 });
assert(Math.max(...sunny.map(([, y]) => y)) === 32 + LIGHTING.longestShadow);
// standing things' shadows: as long as they really are while short, longer the lower the light, but never past
// so many times their height, or so many px, even from a light no higher than they are
const { shadowLength } = game;
assert(Math.abs(shadowLength(0.2, 50) - 0.2) < 0.01, 'a short shadow is its real length');
assert(shadowLength(1, 50) < shadowLength(2, 50) && shadowLength(2, 50) < LIGHTING.sunShadow, 'and grows as the sun goes down, up to its limit');
assert(shadowLength(Infinity, 110, LIGHTING.lampShadow, LIGHTING.lampShadowMost) * 110 <= LIGHTING.lampShadowMost + 1e-9, "a lamp post's from a fire stops at lampShadowMost");
assert.strictEqual(convexHull([[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0.5]]).length, 4, "the hull leaves out points inside");
// on a low wall's top (base 16 up) the same box's shadow is shorter: z - 16 over z - h
const onTop = boxShadow(box, { ...lamp, z: 64 }, null, 16);
assert(Math.abs(Math.min(...onTop.map(([, y]) => y)) - (100 - 100 * 1.5)) < 1e-9, 'a shadow on a low top lands that high up');

// light can't get through any map's walls (mapLightLeaks()): a wall's face needs a wall with a height
// behind it, and a lamp without shadows can't light the floor behind a wall
const tileFiles = Object.fromEntries(assetFolder('tiles').map(([name, settings]) => [name, { shadowHeight: null, solid: false, ledge: false, ...settings, name }]));
game.OBJECT_TYPES = {};
for (const [name, settings] of assetFolder('objects')) game.OBJECT_TYPES[name] = { width: 1, height: 1, ...settings, name };
const gridMap = (rows, legend, objects = [], left = 0, top = 0) => {
  const grid = rows.map((r) => r.split(' '));
  return { left, top, rows: grid.length, cols: grid[0].length, objects, get: (c, r) => legend[grid[r - top]?.[c - left]] ?? null };
};
for (const [name, m] of assetFolder('maps')) {
  const leaks = game.mapLightLeaks(gridMap(m.rows, Object.fromEntries(Object.entries(m.legend).map(([k, t]) => [k, tileFiles[t] ?? null])), m.objects, m.left, m.top));
  assert.strictEqual(leaks.length, 0, `light gets through walls on maps/${name}.json: ${leaks.map((l) => `${l.col},${l.row} ${l.text}`).join('; ')}`);
}
const floorTile = { solid: false, shadowHeight: null, name: 'floor' };
const wallTop = { solid: true, shadowHeight: null, name: 'top' };
const faceTile = { solid: true, shadowHeight: 0, name: 'face' };
const ledgeTile = { ...faceTile, ledge: true };
const leaksOf = (rows, objects) => game.mapLightLeaks(gridMap(rows, { f: floorTile, t: wallTop, w: faceTile, l: ledgeTile }, objects)).length;
assert.strictEqual(leaksOf(['f f f', 't t t', 'w w w', 'f f f']), 0, 'a face under a wall top is fine');
assert.strictEqual(leaksOf(['f f f', 'w w w', 'w w w', 'f f f']), 1, 'faces with floor behind them leak, one problem a run');
assert.strictEqual(leaksOf(['f f f', 'l l l', 'f f f']), 0, "a ledge doesn't");
LIGHT_TYPES.leaky = { ...LIGHT_TYPES['deck-flood'], shadows: false, radius: 300, height: 20 };
game.OBJECT_TYPES.leaky = { width: 1, height: 1, light: 'leaky', name: 'leaky' };
const walled = ['f f f f f', 'f f f f f', 't t t t t', 'f f f f f', 'f f f f f'];
assert.strictEqual(leaksOf(walled, [{ type: 'leaky', col: 2, row: 3 }]), 1, 'a lamp without shadows lights through a wall');
LIGHT_TYPES.leaky.shadows = true;
assert.strictEqual(leaksOf(walled, [{ type: 'leaky', col: 2, row: 3 }]), 0, 'one with shadows is stopped by it');
delete LIGHT_TYPES.leaky;

// walls block light by their own height or a wall's, water doesn't
assert.strictEqual(tileHeight({ solid: true, seeThrough: false, shadowHeight: null }), WALL_HEIGHT);
assert.strictEqual(tileHeight({ solid: true, seeThrough: true, shadowHeight: null }), 0);
assert.strictEqual(tileHeight({ solid: true, shadowHeight: 0 }), 0);
assert.strictEqual(tileHeight({ solid: false, shadowHeight: 96 }), 96);
assert.strictEqual(tileHeight(null), 0);
// a wall left at the normal height or 96 px tall reaches the ceiling (its top only gets the sky); a
// lower one with its own height (a barrier two tiles tall) has its top lit by a lamp above it
assert(reachesCeiling({ solid: true, shadowHeight: null }) && reachesCeiling({ solid: true, shadowHeight: 96 }));
assert(!reachesCeiling({ solid: true, shadowHeight: 64 }) && !reachesCeiling({ solid: true, shadowHeight: 24 }) && !reachesCeiling({ solid: true, shadowHeight: 0 }));

// the sun: rising from where it is at midday plus a quarter turn, highest at midday, setting a quarter
// turn the other way. the moon's out at night, nothing's up underground
const outside = { lightSun: 100, lightSunFrom: 270 };
const morning = skyAt(outside, 7);
const noon = skyAt(outside, 12);
const evening = skyAt(outside, 17);
assert(morning.sun && noon.sun && evening.sun, 'the sun is up in the day');
assert(noon.elevation > morning.elevation && noon.elevation > evening.elevation, "it's highest at midday");
assert(Math.sin(noon.angle) < -0.99, 'at midday it comes from Sun from (the top)');
assert(Math.cos(morning.angle) > 0.5, 'it rises on the right');
assert(Math.cos(evening.angle) < -0.5, 'and sets on the left');
const night = skyAt(outside, 0);
assert(night.sun && Math.max(...night.sun) < Math.max(...noon.sun), 'the moon is out at night, dimmer');
assert(Math.max(...night.sky) < Math.max(...noon.sky), 'the night sky is darker');
// nights are dark on the ground but not through windows, and it comes on smoothly after sunset
const bright = skyAt(outside, 0, false);
const lightOf = (sky, i) => sky.sky[i] + sky.sun[i];
[0, 1, 2].forEach((i) => assert(night.sky[i] > 0 && lightOf(night, i) < lightOf(bright, i) * 0.7, 'night is darkened, never to nothing'));
assert(night.sky[2] > night.sky[0] * 2 && night.sky[2] > night.sky[1] * 2, "it's blue, so things lose their colours");
assert([18.5, 19, 20].every((h) => lightOf(skyAt(outside, h), 1) > lightOf(skyAt(outside, h + 1), 1)), 'and it gets darker bit by bit through the evening');
assert.strictEqual(night.dark, 1, 'every lamp is full on, however blue it is');
assert.deepStrictEqual([...noon.sky], [...skyAt(outside, 12, false).sky], 'days are not');
assert(Math.abs(skyAt(outside, 17.99).sky[0] - skyAt(outside, 18.01).sky[0]) < 0.01, 'no jump at sunset');
assert.strictEqual(skyAt({ lightSun: 0, lightSunFrom: 270 }, 12).sun, null, 'no sun underground');
// golden hour, under every sky: a gold sun with bluer shade and haze in the air, none of it at noon or night, and
// the light never jumps from one minute to the next
for (const lightSky of Object.keys(LIGHT_SKIES)) {
  const at = (h) => skyAt({ ...outside, lightSky }, h);
  for (const h of [6.6, 17.3]) {
    const { sky, sun, haze, day, low } = at(h);
    assert(day && Math.max(...haze) > 0.02 && sun[0] > sun[1] && sun[1] > sun[2] && sky[2] > sky[1], `"${lightSky}" is golden at ${h}`);
    // most of it's cool shade (all of it bright was a yellow wash)
    assert(Math.max(...sky) < 0.65 && low > 0.8, `"${lightSky}" is mostly shade at ${h}`);
  }
  assert(at(17.8).tops[0] > at(17.8).sun[0] * 1.5, `"${lightSky}" leaves the treetops last`);
  for (const h of [0, 12, 22]) assert(Math.max(...at(h).haze) === 0 && !at(h).low && !at(h).tops, `"${lightSky}" is clear at ${h}`);
  const all = (h) => at(h).sky.map((c, i) => c + (at(h).sun?.[i] ?? 0));
  for (let h = 5; h < 21; h += 1 / 60) all(h + 1 / 60).forEach((c, i) => assert(Math.abs(c - all(h)[i]) < 0.09, `"${lightSky}" jumps at ${h.toFixed(2)}`));
}
assert.deepStrictEqual([...skyAt({ lightSun: 0, lightSunFrom: 270 }, 12).sky], [0, 0, 0]);
assert.deepStrictEqual([...skyAt(outside, 24.5).sky], [...skyAt(outside, 0.5).sky], 'the day goes round');

// flickers stay between out and full, and every one dips sometimes
for (const [name, flicker] of Object.entries(LIGHT_FLICKERS)) {
  let lowest = 1;
  for (let t = 0; t < 60; t += 0.01) {
    const v = flicker(t, 3.7, 0.8);
    assert(v >= 0 && v <= 1, `${name} is ${v} at ${t}`);
    lowest = Math.min(lowest, v);
  }
  if (name !== 'none') assert(lowest < 0.9, `${name} flickers`);
}

// overlapping light rolls off towards white: as it is up to the knee, always getting brighter, never
// past white, and close to it at the most there's room for
const { lightTone, shadowTilts } = game;
assert.strictEqual(lightTone(0), 0);
assert.strictEqual(lightTone(LIGHTING.knee), LIGHTING.knee);
for (let l = 0; l < LIGHTING.headroom; l += 0.05) assert(lightTone(l + 0.05) > lightTone(l), 'brighter light is brighter');
assert(lightTone(LIGHTING.headroom) < 1 && lightTone(LIGHTING.headroom) > 0.95, 'the most there can be is nearly white');
// fire's light reddens the further it goes, and a lamp's keeps its colour
const { lightAt } = game;
const [close, distant] = [0.1, 0.7].map((t) => lightAt({ rgb: [1, 0.6, 0.2], ember: true }, t));
assert(distant[1] / distant[0] < (close[1] / close[0]) * 0.8 && distant[2] / distant[1] < close[2] / close[1], 'fire light goes redder further out');
const steady = lightAt({ rgb: [1, 0.6, 0.2] }, 0.7);
assert(Math.abs(steady[1] / steady[0] - 0.6) < 1e-9, "a lamp's doesn't");
assert(lightTone(1) < 1, 'one full light leaves room for another');

// a standing thing's shadow is its picture slanted exactly, lit from in front or behind, and side on its
// rows tilt back by all of its thickness, so it's a band that thick rather than a line, and only near side
// on, so at a slant it starts on its base. all the way
// round it never goes flatter than canvas can draw, and never jumps
const fullTilt = (along, tilt) => JSON.parse(JSON.stringify(shadowTilts(along, tilt)));
assert.deepStrictEqual(fullTilt({ x: 0, y: 2 }, 0.5), [{ tilt: 0, alpha: 1 }], 'from behind, the picture slanted');
assert.deepStrictEqual(fullTilt({ x: 0, y: -2 }, 0.5), [{ tilt: 0, alpha: 1 }], 'from in front, the picture slanted');
const side = fullTilt({ x: 3, y: 0 }, 0.5);
assert(side.length === 2 && side.every((l) => Math.abs(l.tilt) === 0.5 && l.alpha === 0.5), 'side on, all of its thickness, faded both ways');
assert.deepStrictEqual(fullTilt({ x: 3 * Math.cos(0.5), y: 3 * Math.sin(0.5) }, 0.5), [{ tilt: 0, alpha: 1 }], 'at a slant, the picture slanted, starting on its base');
for (const tilt of [0.5, 0.125, 0.05]) {
  let last = null;
  for (let deg = -180; deg <= 180; deg += 0.25) {
    const along = { x: 3 * Math.cos((deg * Math.PI) / 180), y: 3 * Math.sin((deg * Math.PI) / 180) };
    const tilts = fullTilt(along, tilt);
    assert(Math.abs(tilts.reduce((s, l) => s + l.alpha, 0) - 1) < 1e-9, 'all of it, faded or not');
    for (const l of tilts) {
      // its area per px of picture, as a part of the most it could be
      const area = Math.abs(along.y - l.tilt * along.x) / 3;
      const most = Math.abs(along.y) / 3 + (tilt * along.x * along.x) / 9;
      assert(area > 0.3 * most, `never flatter than canvas can draw (${tilt} at ${deg}°: ${area.toFixed(4)})`);
    }
    const mean = tilts.reduce((s, l) => s + l.tilt * l.alpha, 0);
    // a quarter degree moves its sides at most a quarter of its thickness
    assert(last === null || Math.abs(mean - last) < tilt * 0.5, `never jumps (${tilt} at ${deg}°)`);
    last = mean;
  }
}

// a light changed on the map keeps its kind's settings except its own, and a map file can't break it
const { placedLight, placedDiff } = game;
const red = LIGHT_TYPES.red;
assert.strictEqual(placedLight(red, undefined), red, 'nothing of its own is just its kind');
const changed = placedLight(red, { colour: '#00ff00', length: 64, radius: 'big', flicker: 'disco', strength: NaN, x: 8 });
assert.strictEqual(changed.colour, '#00ff00');
assert.deepStrictEqual([...changed.rgb], [0, 1, 0], 'its own colour is worked out');
assert.strictEqual(changed.length, 64);
assert.strictEqual(changed.radius, red.radius, 'a setting that is the wrong sort is left out');
assert.strictEqual(changed.flicker, red.flicker, 'so is a flicker there is not');
assert.strictEqual(changed.strength, red.strength, 'and a number that is not one');
assert.strictEqual(red.length, 0, 'its kind is left alone');
assert.strictEqual(placedLight(red, { colour: 'green' }).colour, red.colour, 'a colour has to be a whole one');
// only what differs is saved, and nothing at all when nothing does
const base = { ...red, x: 0, y: 0 };
assert.strictEqual(placedDiff(base, { ...base }), undefined);
assert.deepStrictEqual({ ...placedDiff(base, { ...base, length: 40, x: -6 }) }, { length: 40, x: -6 });

// a bar's beam is a wedge from each end and the band between them, which goes round the same way as
// the wedges, so filling them together never cuts a hole where they overlap
const { beamEnds, beamBand } = game;
const turning = (points) => points.reduce((sum, p, i) => sum + p.x * points[(i + 1) % points.length].y - points[(i + 1) % points.length].x * p.y, 0);
for (let angle = 0; angle < 6.3; angle += 0.4) {
  for (let aim = 0; aim < 6.3; aim += 0.5) {
    const bar = { x: 10, y: -4, length: 60, angle, aim, radius: 100 };
    const ends = beamEnds(bar);
    assert(Math.abs(Math.hypot(ends[1].x - ends[0].x, ends[1].y - ends[0].y) - 60) < 1e-9, 'its ends are its length apart');
    const band = beamBand(bar, 100);
    if (Math.abs(Math.sin(angle - aim)) > 0.01) assert(turning(band) > 0, 'the band goes round like an arc does');
  }
}
assert.strictEqual(beamEnds({ x: 3, y: 4, length: 0, angle: 0 }).length, 1, 'a point light is one wedge');
assert.strictEqual(beamBand({ x: 3, y: 4, length: 0, angle: 0, aim: 0 }, 50), null, 'with no band');

// every world file loads, and maps in a world share its clock: held at its time, or going round once
// a day length, the same for every map in it, from game seconds. a map in no world is at midday
const { Lighting, WORLDS, DAY_PARTS, dayPart, defineWorld, worldHour, skyView } = game;
for (const [name, settings] of assetFolder('worlds')) defineWorld(name, settings);
assert.deepStrictEqual(warnings, [], 'every world file loads with no warnings');
defineWorld('test-round', { time: 6, dayLength: 2 });
// the parts of the day follow on from each other all the way round, each taking its share of the time
const nearly = (a, b, why) => assert(Math.abs(a - b) < 1e-6, `${why}: ${a} should be ${b}`);
nearly(DAY_PARTS.reduce((sum, p) => sum + p.share, 0), 1, 'the shares are a whole day');
nearly(DAY_PARTS.reduce((sum, p) => sum + p.hours, 0), 24, 'and so are the hours');
DAY_PARTS.forEach((p, i) => assert.strictEqual((p.from + p.hours) % 24, DAY_PARTS[(i + 1) % DAY_PARTS.length].from, `${p.name} ends as the next starts`));
assert.deepStrictEqual([4.99, 5, 12, 20.99, 21, 0, 24].map((h) => dayPart(h).name), ['Night', 'Dawn', 'Afternoon', 'Evening', 'Night', 'Night', 'Night']);
const round = WORLDS['test-round'];
nearly(worldHour(round, 0), 6, 'it starts at its time');
nearly(worldHour(round, 6), 7, 'the rest of dawn is half its share');
nearly(worldHour(round, 6 + 0.22 * 120), 12, 'then the whole morning');
nearly(worldHour(round, 120), 6, 'and it goes all the way round');
nearly(worldHour(round, -120), 6, 'either way');
for (let s = 0; s < 120; s += 0.5) {
  const on = (worldHour(round, s + 0.5) - worldHour(round, s) + 24) % 24;
  assert(on > 0 && on < 0.2, `the clock only goes forward, with no jumps, at ${s} s`);
}
defineWorld('test-held', { time: 22 });
assert.strictEqual(worldHour(WORLDS['test-held'], 999), 22, 'no day length holds it');
Lighting.time = 30;
const lodge = { world: 'test-round' };
const village = { world: 'test-round' };
assert.strictEqual(Lighting.hourOn(lodge), Lighting.hourOn(village), 'inside and out agree');
assert.strictEqual(Lighting.hourOn({ world: '' }), 12, 'no world is midday');
assert(skyView(WORLDS['test-held'], 0).night > 0.99 && skyView(WORLDS['test-held'], 12).night < 0.01, 'the sky through windows is night at midnight, day at midday');
Lighting.time = 0;

// dev mode's clock holds the hour over the map's own, winds round past midnight both ways, and does
// nothing on a map with no lighting
const lit = { lightOn: true, world: '' };
Lighting.settings = (map) => map;
assert.strictEqual(Lighting.hourOn(lit), 12);
assert(Lighting.windClock(lit, -13));
assert.strictEqual(Lighting.hourOn(lit), 23, 'back past midnight');
Lighting.windClock(lit, 2);
assert.strictEqual(Lighting.hourOn(lit), 1, 'forward past midnight');
assert.strictEqual(Lighting.windClock(null, 1), false, 'no lighting, nothing to wind');
Lighting.devHour = null;

// a window's patch: the sun 45 degrees up, straight into a room through a window in the top wall,
// lands each bit of glass as far out from the wall as it is high, and in the air it rises back up the
// screen to the glass. a spotlight's pool lands where it's pointed. a sun along the wall gets no patch
const { windowPatch, goboAt } = game;
const at = (m, i, j) => [m[0] * i + m[2] * j + m[4], m[1] * i + m[3] * j + m[5]];
Lighting.outside = { sky: [0.5, 0.5, 0.5], sun: [1, 1, 1], toward: { x: 0, y: -1 }, elevation: 45 };
const pane = { x: 0, y: 0, z: 80, length: 40, angle: 0, aim: Math.PI / 2, sun: [1, 1, 1], window: { sill: 20 } };
const glass = { w: 20, h: 30 };
const patch = windowPatch(pane);
const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
assert(near(at(goboAt(pane, glass, patch, 1), 0, 0), [-20, 80]), 'the top of the glass lands its height out');
assert(near(at(goboAt(pane, glass, patch, 1), glass.w, glass.h), [20, 20]), 'the sill lands its height out');
assert(near(at(goboAt(pane, glass, patch, 0), 0, 0), [-20, -80]), 'the beam starts on the glass, up the wall');
Lighting.outside.toward = { x: 1, y: 0 };
assert.strictEqual(windowPatch(pane), null, 'the sun along the wall doesn\'t come in');
const spot = { x: 0, y: 0, z: 100, aim: 0, pool: { x: 50, y: 0, r: 10, stretch: 1.1 } };
assert(near(at(goboAt(spot, glass, null, 1), glass.w / 2, glass.h / 2), [50, 0]), 'a pool is round where it\'s pointed');
assert(near(at(goboAt(spot, glass, null, 0), glass.w / 2, glass.h / 2), [0, -100]), 'and its beam leaves from up where it hangs');

// a window's room: from just inside it, through floor and wall faces, never through a wall or onto
// nothing past the map. a room 3 wide behind its wall face, with a wall and the void beside it
const { windowRoom, openTiles } = game;
const plan = [
  'w w w w w w',
  'w f f f w .',
  'w o o o w o',
  'w o o o w o',
];
const kinds = { w: { solid: true }, f: { solid: true, shadowHeight: 0 }, o: {}, '.': null };
const room = {
  left: 0, top: 0, cols: 6, rows: 4,
  get: (col, row) => kinds[plan[row]?.split(' ')[col]] ?? null,
};
const glassAt = { x: 2.5 * 32, y: 2 * 32, aim: Math.PI / 2 };
const roomTiles = openTiles(room, { left: -500, right: 500, top: -500, bottom: 500 });
const rects = windowRoom(roomTiles, glassAt);
const covers = (col, row) => rects.some((r) => col * 32 >= r.x && col * 32 < r.x + r.w && row * 32 >= r.y && row * 32 < r.y + r.h);
assert(covers(1, 1) && covers(3, 1), 'the wall face is in its room');
assert(covers(1, 3) && covers(3, 2), 'and the floor');
assert(!covers(0, 2) && !covers(4, 2), 'but not the walls');
assert(!covers(5, 2), 'or the floor past them');
assert.strictEqual(windowRoom(roomTiles, { x: 4.5 * 32, y: 2 * 32, aim: Math.PI / 2 }), null, 'a window in front of a wall isn\'t clipped');

// beams in the air worked out in js (shaftSlice()), like a canvas drawing each slice with 'lighten'
const { shaftSlice, sliceInFrame } = game;
const frame = { cell: 1, ox: 0, oy: 0 };
const image = { width: 4, height: 4, data: new Uint8ClampedArray(64) };
const white = { w: 2, h: 2, pixels: () => new Uint8ClampedArray(16).fill(255) };
const redAt = (x, y) => image.data[(y * 4 + x) * 4];
const all = { x0: 0, y0: 0, x1: 4, y1: 4 };
shaftSlice(image, null, [1, 0, 0, 1, 1, 1], white, [200, 0, 0], frame, all);
assert(redAt(1, 1) === 200 && redAt(2, 2) === 200, 'a slice lights the px it covers in its tint');
assert(redAt(0, 0) === 0 && redAt(3, 3) === 0, 'and none it misses');
shaftSlice(image, null, [1, 0, 0, 1, 1, 1], white, [100, 0, 0], frame, all);
assert.strictEqual(redAt(1, 1), 200, 'a dimmer slice over it leaves the brighter');
image.data.fill(0);
shaftSlice(image, null, [1, 0, 0, 1, 0.5, 0], white, [200, 0, 0], frame, all);
assert.strictEqual(redAt(0, 0), 100, 'a px half covered gets half, like a canvas smooths edges');
image.data.fill(0);
const mask = new Uint8Array(16);
mask[1] = 1;
shaftSlice(image, mask, [1, 0, 0, 1, 0, 0], white, [200, 0, 0], frame, all);
assert(redAt(1, 0) === 200 && redAt(0, 0) === 0, "a window's room keeps its beam in");
assert.strictEqual(sliceInFrame([1, 0, 2, 0, 0, 0], frame), null, 'a slice squashed flat draws nothing');

// worlds: every kind's looks are in atmospheres/, and its weather and ground are things there are.
// a world file names looks that exist, and world weather picks every weather setting it has
const { WORLD_KINDS, WEATHER_KINDS, withWeather, WORLD_DEFAULTS, placeOf } = game;
const looks = asset('atmospheres/index.json');
const effects = asset('particles/index.json');
const tiles = asset('tiles/index.json');
for (const [name, kind] of Object.entries(WORLD_KINDS)) {
  for (const look of Object.values(kind.looks)) assert(looks.includes(look), `the ${name} kind's look "${look}" is in atmospheres/`);
  assert(WEATHER_KINDS[kind.weather], `the ${name} kind's weather "${kind.weather}" is a kind of weather`);
  assert(!kind.ground || tiles.includes(kind.ground), `the ${name} kind's ground "${kind.ground}" is a tile`);
}
for (const [name, w] of Object.entries(WEATHER_KINDS)) for (const effect of w.weather ?? []) assert(effects.includes(effect), `${name} weather's "${effect}" is a particle effect`);
for (const [name, settings] of assetFolder('worlds')) {
  for (const place of ['outside', 'inside', 'underground']) assert(looks.includes(settings[place] ?? WORLD_DEFAULTS[place]), `${name}'s ${place} look is in atmospheres/`);
}
const stormy = withWeather({ ...WORLD_DEFAULTS, flashes: 9, weather: ['snow'] }, 'rain');
assert.strictEqual(JSON.stringify([stormy.weather, stormy.flashes]), JSON.stringify([['rain'], 0]), 'a kind of weather replaces all of the weather before it');
assert.strictEqual(placeOf({ place: 'cellar' }), 'outside', "a place it doesn't know is outside");
assert.strictEqual(placeOf({ place: 'inside', placeDraft: 'underground' }), 'underground', "the box's draft wins");

// a spotlight's pool goes up a wall only as far as its beam does, narrower and from further behind the wall the
// higher it is (poolUpFace()), not stretched up it from its foot to the ceiling
{
  const drawn = [];
  const square = { l: { x: 100, y: 200, z: 100, pool: { x: 100, y: 110, r: 30, stretch: 1.35 } }, x0: 0, y0: 0, size: 200, sx: 0, sy: 0 };
  const face = { x0: 0, x1: 200, y0: 20, y1: 100, px: (x) => Math.round(x / 2), py: (y) => Math.round(y / 2) };
  game.Lighting.poolUpFace({ clearRect() {}, drawImage: (c, sx, sy, sw, sh, x, y, w) => drawn.push({ sy, sw, y, w }) }, { ...square, size: 100 }, { y0: 0, y1: 100, face: 20 }, face, 2, {});
  assert(drawn.length > 0 && drawn[0].y === 49 && drawn[0].sy >= 49, 'it starts at the wall\'s foot');
  assert(drawn.every((d, i) => !i || d.sy <= drawn[i - 1].sy), 'higher up is from further back');
  assert(drawn.at(-1).y > 24, 'light that lands within the square stops half way up at most');
  assert(drawn.every((d) => d.w <= d.sw), 'and is narrower up the wall than behind it');
}

// a follow spot's stand settles wherever you stand: its lens moves as it turns, which mustn't turn it back again
{
  const spot = { type: 'follow-spot-stand', col: 0, row: 0 };
  Object.assign(game, {
    player: { h: 20 },
    Routines: { lit: () => 1, byHand: () => false },
    getArt: (image) => image,
    artLoaded: (art) => Boolean(art),
    Editor: { active: false },
  });
  for (let x = -200; x <= 200; x += 7) {
    for (let y = -300; y <= 90; y += 7) {
      if (Math.hypot(x - 16, y + 10 - 32) < 24) continue; // in the stand
      Object.assign(game.player, { x, y });
      game.Lighting.aims.clear();
      const frames = [];
      for (let i = 0; i < 12; i++) {
        game.Lighting.time += 1 / 60;
        game.lightsOfObject(spot);
        frames.push(game.objectTurn(spot).frame);
      }
      assert(frames.slice(4).every((f) => f === frames[4]), `a follow spot flickers with you at ${x}, ${y}: ${frames}`);
    }
  }
}
