// checks how tall tiles stand (tiles.js): a wall's upright front is drawn over what's behind its foot,
// whole tiles, never over what's in front of it or beside the rest of its top (TileMap.wallsInFront()
// in tilemap.js), something on a wall is part of it, a wall's top and faces block light as one block
// from its foot, its faces lit as the floor there is, and a light only just above a low wall (a
// flashlight) doesn't shine over it (shadowBoxes(), fillBoxShadows(), boxShadow() in lighting.js). run it with
// node js/squimble-quest/tests/height-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const game = load(['utils.js', 'tiles.js', 'tilemap.js', 'lighting.js'], {
  DataFiles: { register: () => {} },
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {}, SoundBlocks: { carried: () => [] },
  hexToRgb: (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  radians: (d) => (d * Math.PI) / 180,
  TILE: 32,
  OBJECT_TYPES: {},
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

// walking along the low wall you're drawn over its top, so it never cuts your arm off. near its end,
// its front (the face and the top just over it) hides you till you're past its foot
assert.strictEqual(column(3, 64).length, 0, 'nothing hides you beside a low wall');
walls = column(3, 140);
assert(covered(walls, 112, 110) && covered(walls, 112, 135), "its front hides what's behind its foot");
assert(!covered(walls, 112, 80), 'and not the rest of its top');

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
