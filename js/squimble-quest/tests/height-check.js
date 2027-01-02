// checks how tall tiles stand (tiles.js): a wall's upright front is drawn over what's behind its foot,
// whole tiles, beside it too, never over what's in front of it or beside the rest of its top (TileMap.wallsInFront()
// in tilemap.js), something on a wall is part of it, a wall's top and faces block light as one block
// from its foot, its faces lit as the floor there is, and a light only just above a low wall (a
// flashlight) doesn't shine over it, and shadows reaching a face climb it (shadowBoxes(), fillBoxShadows(),
// boxShadow(), boxOnFace(), layWallShadow() in lightshadows.js), and objects' fronts the same (climbs()). run it with
// node js/squimble-quest/tests/height-check.js
// no output means it all passed
const assert = require('assert');
const { load, LIGHTING_FILES } = require('./load');

const game = load(['utils.js', 'tiles.js', 'tilemap.js', ...LIGHTING_FILES], {
  DataFiles: { register: () => {} },
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {}, SoundBlocks: { carried: () => [] },
  hexToRgb: (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  radians: (d) => (d * Math.PI) / 180,
  TILE: 32,
  OBJECT_TYPES: {},
  Editor: { active: false },
});
const { TileMap, TILE_TYPES, OBJECT_TYPES, shadowBoxes, boxShadow, hullAcross } = game;
Object.assign(TILE_TYPES, {
  f: { name: 'f', solid: false, shadowHeight: null },
  t: { name: 't', solid: true, shadowHeight: 96 },
  w: { name: 'w', solid: true, shadowHeight: 0 },
  l: { name: 'l', solid: true, shadowHeight: 24 },
});
OBJECT_TYPES.sign = { width: 1, height: 1 };

// a pillar (col 1: a top over three faces, its foot at y 160), a low wall running up the screen (col 3:
// tops 24 px tall, a face at its end) and a tall top over a short face (col 5, foot at 96)
const rows = [
  'f f f f f f',
  'f t f l f t',
  'f w f l f w',
  'f w f l f f',
  'f w f w f f',
  'f f f f f f',
];
const map = new TileMap(0, 0, 6, rows.length, 'f');
rows.forEach((r, row) => r.split(' ').forEach((name, col) => (map.tiles[map.index(col, row)] = name)));
const covered = (walls, x, y) => walls.some((w) => x >= w.x0 && x < w.x1 && y >= w.y0 && y < w.y1);
const column = (col, feet) => map.wallsInFront({ x0: col * 32, y0: 0, x1: col * 32 + 32, y1: feet + 4 }, feet);

// beside the pillar, behind its foot, all of it hides you, a whole tile at a time. in front of its
// foot, none of it
let walls = column(1, 150);
assert(covered(walls, 48, 40) && covered(walls, 48, 100) && covered(walls, 48, 150), "the pillar hides what's behind it");
assert(!covered(walls, 48, 20), 'but not the floor behind it');
assert.strictEqual(column(1, 170).length, 0, "nothing in front of its foot is hidden");
// up to the ceiling, it still stands only on its foot: you walk round behind it (freeStanding()).
// the tall top over a short face (col 5) isn't built so, it stays solid
assert(!map.isSolid(1, 1) && !map.isSolid(1, 3) && map.isSolid(1, 4) && map.blocksFeet(1, 4), 'you walk behind the pillar');
assert(map.isSolid(5, 1) && map.isSolid(5, 2), 'a wall not built as a pillar stays solid');

// walking along the low wall you're drawn over its top, so it never cuts your arm off. near its end,
// its front (the face and the top just over it) hides you till you're past its foot
assert.strictEqual(column(3, 64).length, 0, 'nothing hides you beside a low wall');
walls = column(3, 140);
assert(covered(walls, 112, 110) && covered(walls, 112, 135), "its front hides what's behind its foot");
assert(!covered(walls, 112, 80), 'and not the rest of its top');
// beside its corner, feet past its end but behind its foot, its front hides the bit of you over it
// (like beside a crate), whole tiles, and nothing of you past its edge
walls = map.wallsInFront({ x0: 100, y0: 90, x1: 150, y1: 144 }, 140);
assert(covered(walls, 112, 110) && covered(walls, 120, 135), 'its front hides you beside its corner');
assert(!covered(walls, 130, 110), 'but not past its edge');
assert.strictEqual(map.wallsInFront({ x0: 100, y0: 90, x1: 150, y1: 164 }, 160).length, 0, 'or once you are in front of it');

// a top taller than its faces still hides nothing in front of its foot
assert.strictEqual(column(5, 100).length, 0, 'a tall top over a short face hides nothing in front of it');
assert(covered(column(5, 60), 176, 40), 'and what is behind it');

// tiles side by side cut the same way come back as one box
const wide = new TileMap(0, 0, 4, 2, 'l');
for (let col = 0; col < 4; col++) wide.tiles[wide.index(col, 1)] = 'w';
assert.strictEqual(wide.wallsInFront({ x0: 0, y0: 0, x1: 128, y1: 32 }, -10).length, 1, 'a row of wall is one box');

// something on a wall is part of it, something on the floor isn't
assert(map.standsOnWall({ type: 'sign', col: 1, row: 2 }), 'a sign on a face is on the wall');
assert(!map.standsOnWall({ type: 'sign', col: 0, row: 2 }), 'a sign on the floor is not');
// so it sorts by the wall's foot, or someone behind the wall would have it drawn again over them and the sign
assert.strictEqual(map.objectFoot({ type: 'sign', col: 1, row: 2 }), 160, "a sign on a wall sorts by the wall's foot");
assert.strictEqual(map.objectFoot({ type: 'sign', col: 0, row: 2 }), 96, 'one on the floor by its own base');
OBJECT_TYPES.hanging = { ...OBJECT_TYPES.sign, overhead: true };
assert.strictEqual(map.objectFoot({ type: 'hanging', col: 0, row: 2 }), Infinity, 'and one overhead over everyone');

// tiles looked for by what they do are found where they are, as long as the box looked in, and again
// when a tile's changed (eachTileWith())
{
  const lit = new TileMap(-1, 0, 4, 3, 'f');
  TILE_TYPES.glow = { name: 'glow', solid: false, light: 'x' };
  const found = (...box) => {
    const at = [];
    lit.eachTileWith('light', ...box, (col, row, type) => at.push(`${col},${row},${type.name}`));
    return at.join(' ');
  };
  lit.set(-1, 1, 'glow');
  lit.set(2, 1, 'glow');
  assert.strictEqual(found(-9, 9, -9, 9), '-1,1,glow 2,1,glow');
  assert.strictEqual(found(0, 9, 0, 2), '2,1,glow');
  lit.set(2, 1, 'f');
  lit.set(0, 2, 'glow');
  assert.strictEqual(found(-9, 9, -9, 9), '-1,1,glow 0,2,glow', 'a changed tile is seen');
  // and so are walls that light stops at
  const area = { left: 0, top: 0, right: 95, bottom: 95 };
  assert.strictEqual(shadowBoxes(lit, area).length, 0);
  lit.set(1, 1, 't');
  assert.strictEqual(shadowBoxes(lit, area).length, 1, 'a new wall is seen');
}

// the light: a wall is its top and the faces under it, one block from its foot
const boxes = shadowBoxes(map, { left: 0, top: 0, right: 191, bottom: 191 });
const pillar = boxes.find((b) => b.x0 === 32);
assert.deepStrictEqual([pillar.y0, pillar.face, pillar.y1, pillar.h], [32, 64, 160, 96], 'the pillar blocks light from its top to its foot');
const strip = boxes.find((b) => b.x0 === 96);
assert.deepStrictEqual([strip.y0, strip.face, strip.y1, strip.h], [32, 128, 160, 24], 'and so does the low wall');
// its faces are lit as the floor at their foot is: in its own shadow from a lamp behind it, not from
// one in front
const atFoot = (lamp) => hullAcross(boxShadow(pillar, lamp, null), pillar.y1 + 0.5);
const covers = (across) => Boolean(across) && across[0] <= 32 && across[1] >= 64;
assert(covers(atFoot({ x: 48, y: 0, z: 80, radius: 200 })), "a lamp behind a wall doesn't light its face");
assert(!atFoot({ x: 48, y: 250, z: 80, radius: 200 }), 'one in front does');

// a flashlight (26 px up) held against a long low wall (24) is stopped by it all the way out past
// its reach, however close it is, and a lamp well above shines over it, its shadow ending
const inside = (points, x, y) => {
  const sides = points.map(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    return Math.sign((bx - ax) * (y - ay) - (by - ay) * (x - ax));
  });
  return sides.every((side) => side >= 0) || sides.every((side) => side <= 0);
};
const long = { x0: 96, y0: -400, x1: 128, y1: 400, h: 24 };
for (const gap of [2, 12, 40]) {
  const flashlight = { x: 96 - gap, y: 0, z: 26, radius: 300 };
  const shadow = boxShadow(long, flashlight, null);
  for (const [x, y] of [[300, 0], [96 - gap + 290, 60], [200, -150]]) assert(inside(shadow, x, y), `a flashlight ${gap} px from a wall doesn't shine past it to ${x}, ${y}`);
}
const lamp = boxShadow(long, { x: 84, y: 0, z: 80, radius: 300 }, null);
assert(inside(lamp, 140, 0) && !inside(lamp, 250, 0), 'a lamp well above a low wall shines over it');

// a tall wall stands where its top's drawn its faces' height down: the pillar on its foot tile, so a
// lamp behind it lights the floor beside its faces, and its shadow starts at its foot
assert.strictEqual(pillar.back, 128, 'the pillar stands on its foot tile');
const behindPillar = boxShadow(pillar, { x: 48, y: 0, z: 80, radius: 300 }, null);
assert(!inside(behindPillar, 20, 100) && inside(behindPillar, 48, 200), 'its shadow starts at its foot, not its top');
assert.strictEqual(strip.back, strip.y0, "a low wall's top stays in its own shadow");

// solid things with a base touching side by side (a row of crates) cast their shadows from a close
// light the same way, from the middle of the row, so they meet with no light between them; one apart
// from the rest keeps its own (rowMiddles(), layShadow())
const { Lighting, rowMiddles } = game;
Object.assign(OBJECT_TYPES, { crate: { solid: true, standing: true, shadowDepth: 28, width: 1, height: 1 }, bench: { solid: true, standing: true, shadowDepth: 18, width: 2, height: 1 } });
const crates = [{ type: 'crate', col: 1, row: 2 }, { type: 'crate', col: 2, row: 2 }, { type: 'bench', col: 3, row: 2 }, { type: 'crate', col: 7, row: 2 }, { type: 'crate', col: 2, row: 5 }];
const middles = rowMiddles(crates);
assert.deepStrictEqual(crates.map((c) => middles.get(c)), [96, 96, 96, undefined, undefined], 'a row shares its middle, ones on their own keep theirs');
Lighting.atlas = { canvas: {} };
// the far end (top row of the picture) of thing at x's shadow, [left, right] world px
const tops = (x, rowMiddle) => {
  const t = { slot: { x: 0, y: 0 }, shadow: 'sprite', foot: { x: x + 16, y: 100 }, box: { x, y: 40, w: 32 }, shift: { x: 0, y: 0 }, thick: 28, depth: 28, width: 32, cols: 16, rows: 30, top: 28, height: 60, rowMiddle };
  const xs = [];
  let m = null;
  const ctx = {
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    setTransform: (a, b, c, d, e, f) => (m = { a, b, c, d, e, f }),
    drawImage: (img, sx, sy, sw) => xs.push(m.e, m.a * sw + m.e),
  };
  Lighting.layShadow(ctx, t, Lighting.awayFrom({ x: 48, y: 160, z: 26 }, t), 2);
  return [Math.min(...xs), Math.max(...xs)];
};
assert(tops(32, 64)[1] >= tops(64, 64)[0] - 0.5, "a row's shadows meet where they're tallest");
assert(tops(32)[1] < tops(64)[0] - 4, 'on their own each goes its own way (why rows share)');

// a shadow reaching a wall's face climbs it (boxOnFace(), layWallShadow()): a face with its foot at
// y 0, 0..64 across, 96 tall
const { boxOnFace, clipToBox } = game;
const face = { x0: 0, x1: 64, face: -96, y1: 0, tile: true };
const highest = (points) => Math.min(...points.map(([, y]) => y));
// a low wall (24 tall) from 32 to 64 in front of it, a lamp 80 up at y 128: the line past its top's
// back edge drops to 80 + (24 - 80) * 128 / 96 = 5.33 px up the face
const low = { x0: 0, x1: 64, y0: 32, y1: 64, back: 32, h: 24, tile: true, face: 48 };
assert(Math.abs(highest(boxOnFace(low, face, { x: 32, y: 128, z: 80 }, null)) + 16 / 3) < 1e-9, "a low wall's shadow climbs the face only as far as its top's line reaches");
// the sun at 45 degrees from in front: its top's back edge 32 px from the face drops 32 on the way
assert(Math.abs(highest(boxOnFace(low, face, null, { x: 0, y: -1 })) - (32 - 24)) < 1e-9, "the sun's goes as far up as it has height left");
assert.strictEqual(boxOnFace(low, face, { x: 32, y: 128, z: 30 }, null), null, 'a light too low to see over it: endless, as on the floor');
assert.strictEqual(boxOnFace({ ...low, y0: -40, back: -40 }, face, { x: 32, y: 128, z: 80 }, null), null, 'one not wholly in front of the face has none on it');
assert.strictEqual(boxOnFace(low, face, { x: 32, y: 40, z: 80 }, null), null, 'nor one with the light beside it');
assert.strictEqual(JSON.stringify(clipToBox([[-10, 5], [20, 5], [20, 30], [-10, 30]], { x0: 0, y0: 0, x1: 10, y1: 10 })), '[[0,5],[10,5],[10,10],[0,10]]', 'cut to the face');

// a standing thing's shadow, falling on to a face, stands up it: its picture upright, as far up as it
// had height left reaching the face, moved along as far as getting there took it
const drawn = [];
const card = { slot: { x: 0, y: 0 }, shadow: 'sprite', foot: { x: 32, y: 32 }, box: { x: 16, y: -32, w: 32 }, shift: { x: 0, y: 0 }, depth: 0, cols: 16, rows: 32, top: 0 };
Lighting.layWallShadow({ globalCompositeOperation: 'source-over', globalAlpha: 1, drawImage: (...a) => drawn.push(a.slice(5)) }, card, { x: 0.5, y: -2 }, 2, [face], 0);
// 32 px from the face at 2 px a px of height uses up 16 of its 64: its top 48 px stand up the face
// from its foot, 8 px along
assert.strictEqual(JSON.stringify(drawn), '[[24,-48,32,48]]', 'it stands up the face from its foot');
drawn.length = 0;
Lighting.layWallShadow({ globalCompositeOperation: 'source-over', globalAlpha: 1, drawImage: (...a) => drawn.push(a) }, card, { x: 0, y: 2 }, 2, [face], 0);
assert.strictEqual(drawn.length, 0, 'falling away from the face, none goes up it');

// the same up an object's front (frontsLit()): a thing in front of it, its shadow falling up the
// screen to it, climbs it. one behind it, beside it or whose shadow runs out first doesn't
assert(Lighting.climbs(card, { x: 0.5, y: -2 }, face), "a shadow reaching an object's front climbs it");
assert(!Lighting.climbs(card, { x: 0, y: 2 }, face), 'not falling away from it');
assert(!Lighting.climbs(card, { x: 0.5, y: -2 }, { ...face, y1: 40 }), 'nor from behind it');
assert(!Lighting.climbs(card, { x: 0.5, y: -0.4 }, face), 'nor once its shadow has run out on the floor first');
assert(!Lighting.climbs(card, { x: 0.5, y: -2 }, { ...face, x0: 400, x1: 464 }), 'nor off to one side');

// a lamp's shadow is the thing as seen from it (layShadow() in perspective, wallSpot()): a thing 60
// tall, 32 wide, its feet at 32, 100, a lamp 100 up straight in front of it at 32, 200. its top's
// shadow lands 2.5 times as far from the lamp as its feet are (100 / (100 - 60)), 2.5 times as wide,
// and the row 50 up reaches a face whose foot is at y 0 twice its width, just where the face's copy of
// it, twice its size, starts
const lit = { slot: { x: 0, y: 0 }, shadow: 'sprite', foot: { x: 32, y: 100 }, box: { x: 16, y: 20, w: 32 }, shift: { x: 0, y: 0 }, thick: 4, depth: 0, width: 32, cols: 16, rows: 40, top: 0, height: 60 };
const bulb = { x: 32, y: 200, z: 100 };
// as long as it really is, not eased up to a limit (shadowLength(), in lighting-check.js)
Object.assign(game.LIGHTING, { lampShadow: 1e9, lampShadowMost: 1e9 });
let seen = null;
Lighting.layShadow({
  getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  setTransform: () => {},
  drawImage: () => {},
  drawProjected: (img, sx, sy, sw, sh, dx, dy, m) => (seen = m),
}, lit, Lighting.awayFrom(bulb, lit), 2);
const at = (u, v) => [0, 3].map((r) => (seen[r] * u + seen[r + 1] * v + seen[r + 2]) / (seen[6] * u + seen[7] * v + seen[8]));
const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-6;
// its picture's rows are 2 px each from 80 up (its atlas box) down, so 60 up is row 10 and 50 up row 15
assert(near(at(8, 10), [32, -50]) && near(at(0, 10), [-8, -50]), "a lamp's shadow spreads out from it");
assert(near(at(0, 15), [0, 0]) && near(at(16, 15), [64, 0]), 'and meets a face where it should');
const up = Lighting.wallSpot(lit, Lighting.awayFrom(bulb, lit)(32, 100), bulb, 32, 100, 0, 16, 80);
assert(near([up.x, up.y + 15 * 2 * up.k], [0, 0]) && up.k === 2, "the face's copy, twice its size, goes on up from there");
// the same with a base 20 deep is one copy swept from its front to its back (drawProjected()'s sweep),
// not a copy for each slice of it: a lamp draws a slice further back bigger, so near one slices a px
// apart at the base fanned out into strips with light between them
const sweeps = [];
Lighting.layShadow({
  getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
  setTransform: () => {},
  drawImage: () => sweeps.push('slice'),
  drawProjected: (img, sx, sy, sw, sh, dx, dy, m, sweep) => sweeps.push(sweep),
}, { ...lit, depth: 20, thick: 20 }, Lighting.awayFrom(bulb, lit), 2);
assert.strictEqual(JSON.stringify(sweeps), '[{"x":0,"y":-20}]', "a lamp's shadow of a thing with a base is one copy swept through its depth");

// a round one is swept too, turned about its middle, from a lamp or the sun. without the graphics card its slices are
// as wide as it is that far back: narrow at the front and back, full in the middle, so its shadow has no corners
sweeps.length = 0;
const round = { ...lit, depth: 20, thick: 20, round: true };
const plain = { getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), setTransform: () => {}, drawImage: () => {} };
const swept = { ...plain, drawProjected: (img, sx, sy, sw, sh, dx, dy, m, sweep) => sweeps.push(sweep) };
Lighting.layShadow(swept, round, Lighting.awayFrom(bulb, round), 2);
Lighting.layShadow(swept, round, { x: 0.5, y: -0.5 }, 2);
assert(sweeps.length >= 2 && sweeps.every(Boolean), 'swept from both');
for (const s of sweeps) assert(s.half === round.width / 4 && s.mid === (round.foot.x - round.box.x - round.shift.x) / 2, 'turned about its middle');
const across = [];
Lighting.layShadow({ ...plain, setTransform: (...m) => m.length > 1 && across.push(m[0]) }, round, { x: 0.5, y: -0.5 }, 2);
const most = Math.max(...across);
assert(Math.abs(most - 2) < 0.05 && across[0] < most * 0.8 && across.at(-1) < most * 0.8, 'narrower at its front and back');

// its base seen from above isn't height: 50 px of picture with a 28 px base throws the shadow of something 22 px tall
const post = { x: 0, y: 0, z: 96 };
const boulder = Lighting.awayFrom(post, { height: 50, top: 28 })(60, 0);
assert.strictEqual(boulder.x, Lighting.awayFrom(post, { height: 22 })(60, 0).x, 'only what stands above its base is height');
assert(Math.abs(boulder.x - 60 / (96 - 22)) < 0.05, 'and it goes as far as it really would');

// a raised wall (64 px, short of the ceiling, TileMap.raisedWall()) stands on its foot: a front wall
// (row 2 its top, rows 3 and 4 its faces) and a divider up the screen (col 1) meeting a back wall's face
// (col 1, row 0 under a 96 px top off the map). its top and upper face are drawn over open floor
// behind it, where you walk, it hides you, light from there is behind it
TILE_TYPES.r = { name: 'r', solid: true, shadowHeight: 64 };
const raisedRows = [
  'w r f f',
  'f r f f',
  'r r r r',
  'w w w w',
  'w w w w',
  'f f f f',
];
const raised = new TileMap(0, 0, 4, raisedRows.length, 'f');
raisedRows.forEach((r, row) => r.split(' ').forEach((name, col) => (raised.tiles[raised.index(col, row)] = name)));
assert.strictEqual(JSON.stringify(raised.raisedWall(0, 3)), JSON.stringify({ top: 2, foot: 4, up: 2 }), 'a face is part of the raised wall above it');
assert(raised.openGround(0, 2) && raised.openGround(0, 3) && !raised.isSolid(0, 3), 'its top and upper face are open floor');
assert(raised.isSolid(0, 4) && raised.blocksFeet(0, 4), 'it stands on its foot');
assert(raised.openGround(1, 0) && raised.openGround(1, 1) && raised.isSolid(1, 2) && raised.isSolid(1, 3), "a divider stands its height down the screen from its top");
assert(raised.clearLine(16, 70, 16, 120) && !raised.clearLine(16, 70, 16, 150), 'you see across the open floor, not through its foot');
// a divider's top climbing a back wall's face (w above it) is drawn over that wall, not open floor
const climbing = new TileMap(0, 0, 1, 5, 'f');
['w', 'r', 'r', 'w', 'w'].forEach((name, row) => (climbing.tiles[row] = name));
assert(!climbing.openGround(0, 1) && climbing.isSolid(0, 2), "you can't walk into a back wall behind a divider's top");
assert.strictEqual(climbing.frontFoot(0, 0), 96, "the back wall's face over it stands on the floor behind the divider's top, as the light has it");
assert.strictEqual(raised.frontFoot(0, 2), 160, "each bit of it hides what's behind the floor it stands on");
assert.strictEqual(raised.frontFoot(1, 0), 96);
// a wall up to the ceiling between two rooms (row 2, its ends running into the side walls) stands on its
// foot the same, through a divider climbing it from the room in front (col 2), and so does one the
// map's bottom cuts off before its foot (row 8). a run with a thicker bit isn't built so, it's solid (rock)
const roomRows = [
  't f f f t',
  't f f f t',
  't t t t t',
  't w w w t',
  't w r w t',
  't w r w t',
  't f r f t',
  't f r f t',
  't t t t t',
  't t t t t',
];
const roomMap = (list) => {
  const m = new TileMap(0, 0, 5, list.length, 'f');
  list.forEach((r, row) => r.split(' ').forEach((name, col) => (m.tiles[m.index(col, row)] = name)));
  return m;
};
const rooms = roomMap(roomRows);
for (const col of [1, 2, 3]) {
  assert([2, 3, 4].every((row) => !rooms.isSolid(col, row)) && rooms.isSolid(col, 5), 'you walk in behind a wall between rooms, down to its foot');
  assert.strictEqual(rooms.frontFoot(col, 2), 192, 'and it hides you');
}
assert([1, 3].every((col) => !rooms.isSolid(col, 8) && !rooms.isSolid(col, 9) && rooms.frontFoot(col, 9) === 384), "so you do at the map's bottom");
assert(roomRows.every((r, row) => rooms.isSolid(0, row) && rooms.isSolid(4, row)), 'the side walls stay solid');
const rock = roomMap(roomRows.map((r, row) => (row === 3 ? 't t w w t' : r)));
assert([1, 2, 3].every((col) => rock.isSolid(col, 2)), "a wall that's thicker somewhere stays solid");
// beside the divider, behind where it stands, its edge hides an arm over it, though your feet aren't by it
assert(covered(raised.wallsInFront({ x0: 40, y0: 20, x1: 90, y1: 63 }, 60), 50, 40), 'a raised wall hides an arm reaching over it');
assert.strictEqual(raised.wallsInFront({ x0: 40, y0: 120, x1: 90, y1: 170 }, 165).length, 0, 'but nothing in front of it');
// lighting: the front wall stands on its foot row, the back wall's face (col 1, row 0) goes on down
// behind the divider's top to the floor
const raisedBoxes = shadowBoxes(raised, { left: 0, top: 0, right: 127, bottom: 191 });
const frontBox = raisedBoxes.find((b) => b.x0 === 0 && b.y0 === 64);
assert(frontBox.raised && frontBox.back === 128 && frontBox.y1 === 160, 'a raised front wall stands on its foot row');
assert(raisedBoxes.some((b) => b.x0 === 32 && b.y0 === 0 && b.raised && b.back === 64), 'the divider stands from two rows down its top');
// particles: the bits of its front a box is over, each standing on the floor its foot is at
// (ParticleSystem.meetWalls() in particles.js sorts a particle by them)
const fronts = [];
raised.frontsIn(0, 60, 20, 110, fronts);
assert.deepStrictEqual(fronts, [0, 64, 20, 96, 160, 0, 96, 20, 110, 160], "a particle's box over a raised wall's top and face");

// a tree's shadow is laid from cuts across it (laySlices()): from under its trunk, 16 px behind its front line, along the
// way the sun's going, with no gaps. a lamp's gets bigger further off, and a low one's keeps off its side of the trunk
Object.assign(game, { ART_SCALE: 2, artLoaded: Boolean, frameSize: (art) => ({ w: art.img.width / art.frames, h: art.img.height }), objectFrame: () => 0, getArt: () => ({ frames: 1 }) });
OBJECT_TYPES.oak = { image: 'oak', crown: [40, 24], shadowEvery: 6 };
const oak = { owner: { type: 'oak' }, shadow: 'sprite', foot: { x: 0, y: 0 }, height: 120, slices: { frames: 10, img: { width: 500, height: 30, canvas: { width: 500 } } } };
const lay = (along) => {
  const cuts = [];
  assert(Lighting.layShadow({ drawImage: (img, sx, sy, sw, sh, x, y, w, h) => cuts.push({ from: sx / 50, x: x + w / 2, y: y + h / 2, w }) }, oak, along, 2));
  return cuts;
};
const sunny = lay({ x: 1.5, y: 1 });
assert(Math.hypot(sunny[0].x, sunny[0].y + 16) < 8 && Math.hypot(sunny.at(-1).x - 180, sunny.at(-1).y - 104) < 8, 'from the trunk to as far as its top');
assert(sunny.every((s, i) => !i || (Math.hypot(s.x - sunny[i - 1].x, s.y - sunny[i - 1].y) < 10 && s.from >= sunny[i - 1].from)), 'with no gaps, from the ground up');
assert(new Set(sunny.map((s) => s.from)).size === 10 && sunny.every((s) => s.w === 100), 'all of the cuts, their own size');
const fire = { x: -100, y: -16, z: 20 };
const lamplit = lay(Lighting.awayFrom(fire, oak));
assert(lamplit.at(-1).w > lamplit[0].w && lamplit.filter((s) => s.from >= 4).every((s) => s.x > 25), "a fire's spreads out, and starts behind the trunk");

// a bush's shadow (layShrub() in lightplants.js) from a lamp up on a hill: cliffs.js asks for its box as it does
// anything's. without one the lighting stopped the first time a light on a hill reached a bush below
Object.assign(game, { SHRUB_FRONT: 2, Plants: { still: () => ({ width: 28, height: 30, canvas: { width: 28 } }) } });
const asked = [];
const { Cliffs } = game;
game.Cliffs = { below: (m, l, t) => (asked.push(t), null) };
Lighting.on = map;
const laid = [];
assert(Lighting.layShrub({ drawProjected: (...all) => laid.push(all) }, { type: {}, x0: 16, x1: 32, y1: 32 }, null, { x: 0, y: 0, z: 60 }), 'a lamp throws a shadow of it');
assert(laid.length === 1 && laid[0][7].every(Number.isFinite), 'somewhere');
assert(asked.length > 0 && asked.every((t) => ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(t.box?.[k])) && t.height > 0), 'and a hill can tell how big it is');
Object.assign(game, { Cliffs });

// a barrel's shadow (round, 48 px of picture on a base 16 deep) ends as wide as the barrel: the back half of its top,
// seen from above, isn't part of it, or it narrowed to a point. it's as tall as its front, 32 px
const barrel = { owner: {}, shadow: 'sprite', slot: { x: 0, y: 0 }, box: { x: -16, y: -50 }, shift: { x: 0, y: 0 }, foot: { x: 0, y: 0 }, cols: 16, rows: 26, height: 48, width: 32, depth: 16, thick: 16, top: 16, round: true };
const barrels = [];
const pen = { getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }), setTransform() {}, drawImage() {}, drawProjected: (...all) => barrels.push(all) };
Lighting.layShadow(pen, barrel, { x: 1, y: 0.3 }, 2);
const [, , from, , count] = barrels[0];
assert.deepStrictEqual([-50 + from * 2, count * 2], [-40, 32], 'from the middle of its top to the middle of its base');
