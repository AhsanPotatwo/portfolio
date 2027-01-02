// checks hills (cliffs.js): how high the ground is worked out to be from the tiles painted, up fronts and
// steps, which way sides face, which pieces of the sheets go where, that shadows come down steps in one go, what
// gets past a cliff from below and from on top, what a lamp lights of one, that a held one never jumps, and that the hub's hill adds up and can be climbed. run it with
// node js/squimble-quest/tests/cliffs-check.js
// no output means it all passed
const assert = require('assert');
const { load, assetFolder, asset, readPng } = require('./load');

const game = load(['utils.js', 'cliffs.js'], { TILE: 32, ART_SCALE: 2, lerp: (a, b, t) => a + (b - a) * t });
game.LIGHTING = { longestShadow: 360 };
game.boxShadow = game.convexHull = () => [];
const { Cliffs, TILE_TYPES } = Object.assign(game, { TILE_TYPES: Object.fromEntries(assetFolder('tiles')) });

// a map of rows of words, top left at left, top
function mapOf(rows, left = 0, top = 0) {
  const kept = {};
  const cols = rows[0].length;
  const map = {
    left, top, cols, rows: rows.length, tiles: rows.flat(),
    inside: (c, r) => c >= left && c < left + cols && r >= top && r < top + rows.length,
    index: (c, r) => (r - top) * cols + c - left,
    get: (c, r) => (map.inside(c, r) ? TILE_TYPES[map.tiles[map.index(c, r)]] ?? null : null),
    colAt: (x) => Math.floor(x / 32), rowAt: (y) => Math.floor(y / 32),
    forFrame: (name) => (kept[name] ??= new Map()),
  };
  return map;
}
const LETTERS = { '.': 'grass', F: 'cliff', '|': 'cliff-side', '=': 'cliff-steps' };
const drawn = (...rows) => mapOf(rows.map((row) => [...row].map((ch) => LETTERS[ch])));

// two up, with a way up, and its front a step further back on the right
const hill = drawn(
  '.|......|.',
  '.|......|.',
  '.|....FFF.',
  '.FF==FFFF.',
  '.FF==F....',
  '...==.....',
  '..........',
);
const { high, wrong } = Cliffs.heights(hill);
const h = (c, r) => high[hill.index(c, r)];
assert.deepStrictEqual([h(0, 0), h(9, 0), h(4, 6), h(8, 4), h(4, 2), h(7, 1), h(5, 2)], [0, 0, 0, 0, 2, 2, 2], 'the top is as high as its front is tall, however you get there');
assert.strictEqual(wrong.length, 0);
assert.ok(Number.isNaN(h(1, 0)), "a cliff isn't ground");
assert.strictEqual(Cliffs.between(hill, 1, 0).way, 'right');
assert.strictEqual(Cliffs.between(hill, 8, 0).way, 'left');

// steps slope from the bottom to the top
const levels = [6.5, 5.99, 4.5, 3.01, 2.5].map((r) => Math.round(Cliffs.level(hill, 4 * 32, r * 32)));
assert.deepStrictEqual(levels, [0, 0, 32, 64, 64]);

// from the top a shot flies out over it, from below it stops. steps never stop one
assert.ok(Cliffs.passes(hill, 5, 3, 64));
assert.ok(!Cliffs.passes(hill, 5, 3, 0));
assert.ok(!Cliffs.passes(hill, 1, 1, 0));
assert.ok(Cliffs.passes(hill, 3, 4, 0));

// steps keep a body's arms off the rock beside them, but not at the bottom, where there's none
const off = (x, row, dx, dy) => Cliffs.keepOff(hill, { x, y: row * 32 + 8, w: 24, h: 12 }, dx, dy);
assert.deepStrictEqual([off(96, 4, 0, -4), off(96, 4, -3, -4), off(136, 4, 0, -4), off(116, 4, 3, -4), off(96, 5, 0, -4)], [2, 5, -2, 0, 2]);
// and where there's no rock beside them there's a rail on both sides
assert.deepStrictEqual(Array.from(Cliffs.rails(hill), (b) => [b.x, b.y, b.w, b.h]), [[88, 160, 8, 32], [160, 160, 8, 32]]);

// a light in the hand of someone on steps stays over the steps, and a hair's move never throws it: up them, off their foot,
// past their sides and round the corners of the rock
{
  game.Character ??= class {};
  const held = (x, feet, [dx, dy]) => {
    const owner = Object.assign(new game.Character(), { x, y: feet, h: 0 });
    return Cliffs.lampAt(hill, { owner, x: x + dx, y: feet + dy, z: 26 });
  };
  game.LIGHTING.thickness = 0;
  const ways = [[26, 0], [-26, 0], [0, 12], [0, -40], [20, -24], [-20, -24]];
  for (const way of ways) {
    const on = held(154, 170, way);
    assert(on.flight && Math.abs(on.y - 170) < 1, `held ${way} on steps it's over them`);
    for (const [x0, y0, x1, y1] of [[50, 200, 210, 200], [50, 194, 210, 194], [60, 260, 60, 200], [128, 260, 128, 100], [182, 260, 182, 165], [170, 230, 170, 198]]) {
      const n = Math.hypot(x1 - x0, y1 - y0) * 4;
      let was = null;
      for (let i = 0; i <= n; i++) {
        const at = held(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, way);
        assert(!was || Math.hypot(at.x - was.x, at.y - was.y) < 4, `held ${way} it jumps ${[was?.x, was?.y]} > ${[at.x, at.y]} a quarter px on, ${i} along ${[x0, y0, x1, y1]}`);
        was = at;
      }
    }
  }
}

// a front's pieces: the row of one 2 tall, low ground beside its end, the lawn beside it where it steps back, and
// the further one and the nearer one there each know which they are, so they join up
const first = (c, r) => Array.from(Cliffs.pieces(hill, c, r), (p) => [Math.floor(p.x / 8), p.y]);
assert.deepStrictEqual(first(2, 3), [[0, 1]]);
assert.deepStrictEqual(first(2, 4), [[0, 2]]);
assert.deepStrictEqual(first(1, 3), [[1, 1]]);
assert.deepStrictEqual(first(1, 4), [[1, 2]]);
assert.deepStrictEqual(first(8, 2), [[2, 1]]);
assert.deepStrictEqual(first(5, 3), [[10, 1]]);
assert.deepStrictEqual(first(5, 4), [[2, 2]]);
assert.deepStrictEqual(first(6, 2), [[7, 1]]);
assert.deepStrictEqual(first(6, 3), [[11, 2]]);

// a side's the edge of the grass, with its own top and foot, and nothing where a front on its low side has its own edge
{
  const at = (rows, c, r) => Array.from(Cliffs.pieces(drawn(...rows), c, r), (p) => [p.x, Math.floor(p.y / 8), p.y % 8]);
  const tall = ['.|..', '.|..', '.|..', '.FFF', '....'];
  assert.deepStrictEqual([0, 1, 2].map((r) => at(tall, 1, r)[0]), [[0, 1, 3], [0, 0, 4], [0, 2, 5]]);
  assert.deepStrictEqual(at(tall.slice(2), 1, 0), [[0, 3, 3]]);
}
assert.deepStrictEqual(Array.from(Cliffs.pieces(hill, 8, 1), (p) => p.x), [1]);
assert.strictEqual(Cliffs.pieces(drawn('.|FF', '.|..', 'FF..', '....'), 1, 0).length, 0);
// and feet only stop at that
assert.deepStrictEqual(Array.from(Cliffs.rims(hill), (b) => [b.x, b.y, b.w, b.h]).slice(0, 2), [[32, 0, 8, 32], [280, 0, 8, 32]]);

// one tile tall, fronts a row apart only touch at a corner, and ground pokes in there on both
{
  const low = drawn('....', '..FF', 'FF..', '....');
  const kinds = (c, r) => Array.from(Cliffs.pieces(low, c, r), (p) => Math.floor(p.x / 8));
  assert.deepStrictEqual([kinds(2, 1), kinds(1, 2)], [[7], [2]]);
}

// a hill with two ways up that don't agree is said to be wrong
assert.ok(Cliffs.heights(drawn('....', 'F==F', 'F==F', '.==.', '....')).wrong.length === 0);
assert.ok(Cliffs.heights(drawn('....', 'F==F', 'F==.', '.==.', '....')).wrong.length > 0);

// the sheets have every piece pieces() asks for
const sheet = (name) => readPng(`${__dirname}/../../../assets/squimble-quest/tiles/normal/${name}`);
const { CLIFF_PX, CLIFF_ACROSS, CLIFF_TALLEST, CLIFF_LAWN } = game;
const size = (name) => [sheet(name).w / CLIFF_PX, sheet(name).h / CLIFF_PX];
assert.deepStrictEqual(size(TILE_TYPES.cliff.cliffSheet), [17 * CLIFF_ACROSS, (CLIFF_TALLEST * (CLIFF_TALLEST + 1)) / 2]);
assert.deepStrictEqual(size(TILE_TYPES['cliff-side'].cliffSheet), [4, 4 * CLIFF_ACROSS]);
assert.deepStrictEqual(size(TILE_TYPES['cliff-steps'].cliffSheet), [4, 3]);

// and every piece fills its tile from side to side, or it doesn't line up with the ground beside it (only the rows
// through the middle: grass shows between the stones at the brink and the foot, and past the round corners)
{
  const { w, h, alpha } = sheet(TILE_TYPES.cliff.cliffSheet);
  for (let y = 0; y < h; y++) {
    if (y % CLIFF_PX < 7 || y % CLIFF_PX > 8) continue;
    for (let x = 0; x < w; x++) {
      const kind = Math.floor(x / CLIFF_PX / CLIFF_ACROSS);
      if (kind > 12) break; // (just tufts)
      const worn = kind >= 5 && kind <= 8 ? CLIFF_LAWN + 2 : 3; // (round corners reach these rows, and the lawn beside some)
      const edge = x % CLIFF_PX < worn || x % CLIFF_PX >= CLIFF_PX - worn;
      assert.ok(edge || alpha(x, y) > 0, `a front falls short of its tile at ${x}, ${y}`);
    }
  }
}

// grass meets rock the same way everywhere: where the lawn comes down beside a front, its edge is a line down the end of
// the rock, ruffled by a px, with a tuft here and there a px further out. never more, or it's a carpet hanging over it. and the corners at the foot of a wall are round, on both sides
{
  const { alpha, rgb } = sheet(TILE_TYPES.cliff.cliffSheet);
  const kinds = (c, r, ...rows) => Array.from(Cliffs.pieces(drawn(...rows), c, r), (p) => Math.floor(p.x / 8))[0];
  const steps = ['.....', 'FF.FF', 'FF.FF', 'FFFFF', '..F..', '..F..', '.....'];
  assert.deepStrictEqual([kinds(1, 1, ...steps), kinds(1, 2, ...steps), kinds(3, 1, ...steps), kinds(3, 2, ...steps)], [6, 8, 5, 7]);
  // the nearer wall, beside the further one and then past its foot, and the further one
  assert.deepStrictEqual([kinds(2, 3, ...steps), kinds(1, 3, ...steps), kinds(2, 4, ...steps)], [9, 12, 1]);
  const row = 4; // (the middle of a front 3 tall)
  for (let k = 0; k < 2 * CLIFF_ACROSS; k++) {
    const kind = 5 + (k >> 3);
    const edge = [];
    for (let y = row * CLIFF_PX; y < (row + 1) * CLIFF_PX; y++) {
      const x = (i) => (kind * CLIFF_ACROSS + (k % CLIFF_ACROSS)) * CLIFF_PX + (kind % 2 ? i : CLIFF_PX - 1 - i);
      let i = 0;
      while (i < CLIFF_PX && (alpha(x(i), y) === 0 || rgb(x(i), y)[1] > rgb(x(i), y)[0])) i++;
      edge.push(i);
    }
    assert.ok(new Set(edge).size > 1 && Math.min(...edge) >= 1 && Math.max(...edge) <= CLIFF_LAWN + 1 && edge.filter((i) => i > CLIFF_LAWN).length <= 2, `the lawn's edge over the rock: ${edge}`);
  }
  const foot = (kind, i) => alpha((kind * CLIFF_ACROSS + 3) * CLIFF_PX + (kind % 2 ? i : CLIFF_PX - 1 - i), 3 * CLIFF_PX - 3) > 0;
  for (const kind of [1, 2, 3, 4]) assert.deepStrictEqual([foot(kind, 0), foot(kind, 5)], [false, true]);
}

// the px of a front's tufts that are over the lawn are drawn in the tile beside it, on the side the lawn's on
{
  const steps = drawn('.....', 'FF.FF', 'FF.FF', 'FFFFF', '..F..', '..F..', '.....');
  const kinds = (c, r) => Array.from(Cliffs.tufts(steps, c, r), (p) => Math.floor(p.x / 8));
  assert.deepStrictEqual([kinds(2, 1), kinds(2, 2), kinds(2, 3), kinds(2, 0), kinds(1, 4)], [[14, 13], [16, 15], [], [], []]);
}

// a side's low ground is in one piece from the edge of its tile, never over 2 px of it (a bite), and none at all where
// its top or its foot meets the corner of a front
{
  const { alpha } = sheet(TILE_TYPES['cliff-side'].cliffSheet);
  for (let y = 0; y < 4 * CLIFF_ACROSS * CLIFF_PX; y++) {
    const [end, down] = [Math.floor(y / CLIFF_ACROSS / CLIFF_PX), y % CLIFF_PX];
    for (const right of [0, 1]) {
      const across = (i) => right * CLIFF_PX + (right ? CLIFF_PX - 1 - i : i);
      const low = Array.from({ length: CLIFF_PX }, (_, i) => alpha(2 * CLIFF_PX + across(i), y) > 0);
      const deep = low.indexOf(false);
      assert.ok(!low.slice(deep).includes(true) && deep <= 2, `a side's edge is broken at ${y}`);
      assert.ok(alpha(across(deep), y) > 0, `a side has no line at ${y}`);
      if ((end & 1 && down === 0) || (end & 2 && down === CLIFF_PX - 1)) assert.strictEqual(deep, 0);
    }
  }
}

// they're solid from edge to edge, and the ground stops in a straight line at them
{
  const { w, h: tall, alpha } = sheet(TILE_TYPES['cliff-steps'].cliffSheet);
  for (let i = 0; i < w * tall; i++) assert.strictEqual(alpha(i % w, Math.floor(i / w)), 255, 'no ground shows through steps');
  assert.deepStrictEqual(TILE_TYPES['cliff-steps'].blendsWith, []);
}

// shadows start from the rock as it's drawn: 2 art px up from the bottom of its tiles and 1 in from its left end here, where the
// low ground shows from halfway down, and right at the edge on its right, and with lighting to match
{
  const [w, h] = [48, 48];
  const what = new Uint8Array(w * h);
  const tall = new Int8Array(w * h);
  for (let y = 0; y < 30; y++) for (let x = y < 16 ? 0 : 1; x < 32; x++) [what[y * w + x], tall[y * w + x]] = [1, 2];
  // (lawn over the top of it, less of it on the right)
  for (let x = 0; x < 32; x++) for (let y = 0; y < (x < 16 ? 5 : 3); y++) what[y * w + x] = 0;
  // (a tuft standing up in front of it)
  what[29 * w + 9] = what[28 * w + 9] = 0;
  const front = { kind: 'front', low: 0, high: 64, x0: 0, x1: 64, y0: 0, y1: 64, base: 64 };
  const surface = { what, tall, w, h, left: 0, top: 0 };
  const edge = Cliffs.drawnEdges(surface, front);
  assert.deepStrictEqual({ ...edge, tops: [...edge.tops] }, { foot: 4, left: 2, right: 0, leftTop: 32, rightTop: 48, tops: Array.from({ length: 32 }, (_, x) => (x < 16 ? 10 : 6)) }, 'the edges are read off the picture');
  const hill = Object.assign(Object.create(Cliffs), { surface: () => surface, flights: () => [], shapes: () => ({ ground: [{ x0: 0, x1: 64, y0: -64, y1: 0, h: 64 }], cliffs: [front] }) });
  const { solids, fronts, edges } = hill.solids(drawn('.'));
  assert.deepStrictEqual({ ...solids[0] }, { x0: 2, x1: 64, y0: -4, y1: 60, h: 64 }, 'and what blocks light ends there');
  assert(fronts[0].deep === 60 && edges.get(front).left === 2, 'its face too, and its shadow from the sun');
}

// a shadow going down steps doesn't jump as what casts it steps onto them: how far it's moved on each step and on the
// ground at the bottom is the same a px either side of the top, and nothing's dropped the whole cliff there too
{
  const [flight] = Cliffs.flights(hill);
  assert.deepStrictEqual([flight.x0, flight.y0, flight.x1, flight.y1, flight.low, flight.high, flight.count], [96, 96, 160, 192, 0, 64, 6]);
  Object.assign(Cliffs, { surface: () => ({}), put: () => {}, drawnEdges: () => ({ foot: 4, left: 2, right: 2, leftTop: 0, rightTop: 0 }) });
  const moved = (y) => {
    const got = [];
    let at = [0, 0, 'all'];
    const stack = [];
    const own = {
      save: () => stack.push([...at]), restore: () => { at = stack.pop(); },
      translate: (x, dy) => { at = [at[0] + x, at[1] + dy, at[2]]; },
      clip: (rule) => { at[2] = rule ?? 'step'; },
    };
    const ctx = new Proxy(own, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
    const thing = { x: 128, y, reach: 90, lay: () => got.push([Math.round(at[0]), Math.round(at[1]), at[2]]) };
    const all = { x0: -999, y0: -999, x1: 999, y1: 999 };
    Cliffs.sunShade(ctx, { ctx, canvas: {} }, hill, { w: 9, h: 9 }, () => {}, { x: -0.5, y: 0.9 }, all, [thing], () => {});
    return got;
  };
  const spots = (list) => [...new Set(list.filter(([, , rule]) => rule !== 'evenodd').map(([x, y]) => `${x},${y}`))].sort();
  const [above, on] = [moved(flight.y0), moved(flight.y0 + 1)];
  assert.deepStrictEqual(spots(above), spots(on), 'the same shadow before and after the first step');
  assert.strictEqual(above.filter(([, , rule]) => rule === 'step').length, flight.count, 'on every step once');
}

// the hub's hill
const file = asset('maps/example.json');
const hub = mapOf(file.rows.map((row) => row.split(' ').map((code) => file.legend[code])), file.left, file.top);
if (Cliffs.on(hub)) {
  assert.strictEqual(Cliffs.heights(hub).wrong.length, 0, "the hub's hill adds up");
  const start = [hub.colAt(file.spawn.x), hub.rowAt(file.spawn.y)];
  const seen = new Set([String(start)]);
  let top = 0;
  for (const next = [start]; next.length;) {
    const [c, r] = next.pop();
    top = Math.max(top, Cliffs.heights(hub).high[hub.index(c, r)] || 0);
    for (const to of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
      if (seen.has(String(to)) || !hub.get(...to) || hub.get(...to).solid) continue;
      seen.add(String(to));
      next.push(to);
    }
  }
  assert.strictEqual(top, Math.max(...Cliffs.heights(hub).high.filter((n) => !Number.isNaN(n))), 'you can walk up to its top');
}

// the city's terraces: streets with a wall between, stairs through it that climb `rise` tiles a row
{
  const { Terraces } = game;
  const [face, stairs] = ['face', 'steps'].map((terrace) => Object.keys(TILE_TYPES).find((name) => TILE_TYPES[name].terrace === terrace));
  const rows = (n, word) => Array.from({ length: n }, () => ['grass', word, 'grass']);
  const city = mapOf([...rows(2, 'grass'), ...Array.from({ length: 4 }, () => [face, stairs, face]), ...rows(3, 'grass')]);
  assert(Terraces.on(city) && !Terraces.on(drawn('...', '...')), 'terraces are only where a tile says so');
  assert.strictEqual(Terraces.level(city, 16, 7 * 32), 0, 'the bottom street is at 0');
  assert.strictEqual(Terraces.level(city, 16, 16), 4 * 32, "the top one's as high as its wall");
  const up = [5, 4, 3, 2].map((row) => Terraces.level(city, 48, row * 32 + 16));
  const step = { x0: 0, y0: 0, x1: 60, y1: 10 };
  const crosses = (x, y, tx, ty) => Terraces.crosses(x, y, { x: tx, y: ty }, { x: 5, y: 5 }, step);
  assert(crosses(-50, 40, 100, -80) && crosses(30, 5, 0, 0) && crosses(-50, 5, 100, 0), 'a shadow over a step gets to it');
  assert(!crosses(-200, 100, 400, -100) && !crosses(30, 60, 0, -20) && !crosses(-200, 5, 100, 0), "and one that's past it, or short of it, doesn't");
  assert(up.every((h, i) => h > (up[i - 1] ?? -1) && h <= 4 * 32), `stairs climb all the way: ${up}`);
}

// a lamp on the low ground lights nothing of a cliff two up from it: not its rock, the ground on top, nor the strip of
// ground that shows at its foot, which was left lit on its own. one it's at the foot of keeps its light
{
  const two = drawn('.....', '.FFF.', '.FFF.', '.....', '.FFF.', '.FFF.', '.....');
  const shapes = { levels: [0, 64, 128], ground: [], cliffs: [[64, 128, 1], [0, 64, 4]].map(([low, high, row]) => ({ kind: 'front', low, high, x0: 32, x1: 128, y0: row * 32, y1: (row + 2) * 32, base: (row + 2) * 32 })) };
  const lamps = Object.assign(Object.create(Cliffs), {
    on: () => true, shapes: () => shapes, lampAt: () => ({ x: 80, y: 210, from: 0, see: 26, deep: 210 }),
    surface: () => ({}), drawnEdges: () => edges, put: (on, surface, name, b) => (dark[`${name} ${b.y0}`] = on.globalAlpha),
  });
  const edges = { foot: 4, left: 2, right: 0, leftTop: 64, rightTop: 64, tops: Array(48).fill(74) };
  const dark = {};
  const ctx = { globalAlpha: 1, fillRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, rect() {}, fill() {}, save() {}, restore() {}, clip() {} };
  lamps.lampShade(ctx, two, { x: 80, y: 210, z: 26, radius: 440 });
  assert(['face', 'upper', 'lower'].every((name) => dark[`${name} 32`] === 1), `all of a cliff far above a lamp is dark: ${JSON.stringify(dark)}`);
  assert(dark['upper 128'] === 1 && !dark['face 128'] && !dark['rock 128'] && !dark['lower 128'], `a face in front of it isn't: ${JSON.stringify(dark)}`);
  // a face with its side right at the end of the light's reach, and a hill between, once had this going round forever
  const front = { x0: 32, x1: 128, y0: 64, y1: 128, low: 0, high: 64, deep: 128, edges };
  lamps.solids = () => ({ solids: [{ x0: 0, x1: 900, y0: 150, y1: 180, h: 64 }], steps: [], fronts: [front], back: 4 });
  // (and what's hidden of it stops at the grass drawn along its brink, or that had a dark box over it)
  let highest = Infinity;
  ctx.rect = (x, y) => (highest = Math.min(highest, y));
  lamps.lampShade(ctx, two, { x: 80, y: 210, z: 26, radius: 440 });
  assert.strictEqual(highest, 74, 'the dark up a face stops at its grass');
  for (let x = 124; x < 132; x += 0.5) {
    const at = { x: x + 440 * 1.6, y: 210 };
    lamps.lampAt = () => ({ ...at, from: 0, see: 26, deep: 210 });
    lamps.lampShade(ctx, two, { ...at, z: 26, radius: 440 });
  }
}

// a lamp's stopped by a hill between, sees over one it's higher than but not down behind its brink, and lights a face from
// in front but not skimming along it
{
  const hill = { x0: 0, x1: 96, y0: -500, y1: 100, h: 64 };
  const low = { x: 200, deep: 90, from: 0, see: 26 };
  assert(Cliffs.hides(low, -50, 60, [hill]) > 64, 'a hill between hides all of a face past it');
  assert(Cliffs.hides(low, 150, 60, [hill]) === -Infinity, 'one not between hides nothing');
  assert(Cliffs.hides({ x: 50, deep: 200, from: 0, see: 26 }, 50, 100, [hill]) === -Infinity, "a hill doesn't hide its own face");
  const back = Cliffs.hides({ x: 50, deep: 0, from: 64, see: 90 }, 50, 180, [hill]);
  const edge = Cliffs.hides({ x: 50, deep: 99, from: 64, see: 90 }, 50, 180, [hill]);
  assert(back > 0 && edge < 0, `low ground's hidden from back on a hill, not from its brink: ${back} ${edge}`);
  const beam = { cone: 1 };
  assert(Cliffs.facing(beam, 40, 0) === 1 && Cliffs.facing(beam, 40, 30) > 0.9, 'a face is lit from in front');
  assert(Cliffs.facing(beam, 2, 90) === 0 && Cliffs.facing(beam, -10, 0) === 0, 'but not along it, or from behind');
}

// shining down off a hill: a step back from the brink moves the dark under it on by a step or two, not four, and something
// tall down there is lit from the top down, all of it from right at the brink
{
  const hill = { x0: 0, x1: 100, y0: -500, y1: 500, h: 96 };
  const shadow = (x) => {
    for (let to = 100; ; to++) if (Cliffs.hides({ x, deep: 0, from: 96, see: 122 }, to, 0, [hill]) <= 0) return to - 100;
  };
  assert(shadow(99) < 4, 'at the brink it lights right down to the foot');
  assert(shadow(60) - shadow(70) <= 20 && shadow(60) > shadow(70), `a step back darkens a bit more: ${shadow(70)} ${shadow(60)}`);
  const below = (x, up = 96, more = {}) => {
    const lamp = Object.assign(Object.create(Cliffs), {
      on: () => true, surface: () => ({}), solids: () => ({ solids: [hill], steps: [], back: 0 }), level: () => 0,
      lampAt: () => ({ x, deep: 100, from: up, see: up + 26 }),
    });
    return lamp.below({}, { x, y: 4, z: 26, shadows: true, length: 0, ...more }, { foot: { x: 180, y: 100 }, box: { x: 140, w: 80 }, height: 120 });
  };
  const [brink, back, far] = [99, 40, -200].map((x) => below(x));
  assert(brink.seen === 1 && back.seen < 1 && back.seen > far.seen, `less of it's lit from further back: ${brink.seen} ${back.seen} ${far.seen}`);
  assert(back.hidden(150)[0] > back.hidden(210)[0], "and less of the side of it that's nearer the hill");
  assert(brink.lamp.z === 160 && brink.lamp.y === 100, 'the lamp is as high over it as the hill and then some');
  assert(below(99, 0) === null && below(99, 96, { shadows: false }) === null, "one that isn't up on a hill, or goes through things, is as it was");
}

// steps hide what's behind them from a lamp beside or in front of them, near or far, but not from one over them, and bit by
// bit as it comes off their foot
{
  const flat = Object.assign(Object.create(Cliffs), { surface: () => ({}), drawnEdges: () => ({ foot: 0, left: 0, right: 0, leftTop: 0, rightTop: 0 }) });
  const [flight] = flat.flights(hill);
  const { steps } = flat.solids(hill);
  assert(steps.every((b, i) => !i || b.h > steps[i - 1].h), 'their slices go up');
  const foot = flight.y1 + flight.low;
  const hides = (x, front) => {
    const at = { x, y: foot + front, deep: foot + front, from: 0, see: 26 };
    return flat.hides(at, flight.x1 + 20, foot - 24, flat.solidsFor(hill, at).solids.filter((b) => b.flight));
  };
  for (const [x, front] of [[flight.x0 - 5, -10], [flight.x0 - 60, -10], [flight.x0 - 60, 20], [flight.x0 - 200, 60]]) assert(hides(x, front) > 0, `the ground behind steps is dark from ${x}, ${front}`);
  assert(hides(flight.x1 + 40, 20) === -Infinity, "and lit from the side it's on");
  assert(hides(flight.x0 + 8, -4) <= 0, 'a lamp on them shines out past them');
  const off = [0, 8, 16, 24].map((front) => flat.solidsFor(hill, { x: flight.x0 + 8, y: flight.y1 + front }).solids.find((b) => b.flight).h);
  assert(off.every((h, i) => !i || h > off[i - 1]), `they get in its way bit by bit: ${off}`);
}

// a beam lights what's in front of it, wider further off, and nothing behind it
{
  game.radians = (deg) => (deg * Math.PI) / 180;
  game.beamSoft = (l) => l.cone * 0.35;
  const beam = { cone: Math.PI / 4, aim: -Math.PI / 2 };
  const [near, far] = [Cliffs.beamAt(beam, 0, -20), Cliffs.beamAt(beam, 0, -120)];
  assert(near.lit === 1 && far.lit === 1 && far.tall > near.tall && near.tall > 10, 'a beam spreads as it goes, and is never a dot');
  for (const dy of [0, 20, 60, 200]) assert(!Cliffs.beamAt(beam, 0, dy), `what is ${dy} px behind a beam is dark`);
  // as wide on a face as on the ground at its foot
  for (const off of [40, 120]) {
    const edge = off * Math.tan(beam.cone / 2);
    assert(Cliffs.beamAt(beam, edge - 1, -off).lit < 0.1 && !Cliffs.beamAt(beam, edge + 1, -off), `a beam ends where it does on the ground, ${off} px off`);
  }
}
