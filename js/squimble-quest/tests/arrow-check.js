// checks arrows and dropped items with liquids (liquid, tiles.js): an arrow coming down on the floor
// sticks in it, in water it splashes and sinks, in mud (you sink into it, but it isn't a liquid) it
// sticks. shot by someone wading it flies lower, dripping, with a ring at their feet, and low over
// water it skims it. solid objects and walls stop it right at their edge. each pixel arrow (arrowPixels() in weapons.js) is one joined up piece with its
// head at the tip. a drop landing in water splashes and bubbles as it sinks, one placed there is
// already in, and one on mud isn't in a liquid. run it with
// node js/squimble-quest/tests/arrow-check.js
// no output means it all passed
const assert = require('assert');
const { load, loadFighting, asset } = require('./load');

// what touches the surface (surface.js), counted
const touched = { plops: [], rings: [] };
const Surface = {
  plop: (liquid, x, y) => touched.plops.push({ liquid, x, y }),
  ringAt: (liquid, x, y) => touched.rings.push({ liquid, x, y }),
};
let drips = 0;
const water = { speed: 1, liquid: true, sink: 0.4, clarity: 0.45, dripParticles: ['drips'] };
const mud = { speed: 1, sink: 0.3 };
const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {},
  TILE_TYPES: { floor: { speed: 1 }, water, mud },
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
  constrain: (v, lo, hi) => Math.min(hi, Math.max(lo, v)), radians: (d) => (d * Math.PI) / 180,
  Surface, Particles: { burst: () => drips++ },
}, ['tilemap.js']);
const { Arrow, Character, PLAYER, TileMap, TILE, ARROW, arrowPixels } = game;
const bow = { ...game.makeWeapon(asset('items/bow.json').weapon, 'bow'), reach: 150 };

// 12 x 4: floor, then water from column 4, then mud from column 9
const map = new TileMap(0, 0, 12, 4, 'floor');
for (let col = 4; col < 12; col++) for (let row = 0; row < 4; row++) map.tiles[map.index(col, row)] = col < 9 ? 'water' : 'mud';
const archer = (x) => Object.assign(new Character(x, 2 * TILE, PLAYER), { targets: () => [] });
const world = { map, characters: [], arrows: [] };
// flies it to the end, and gives it back with how many frames it lasted
const fly = (arrow) => {
  let frames = 0;
  while (arrow.update(1 / 60, world) && frames < 1000) frames++;
  return { arrow, frames };
};

// from the floor, 150 px right: lands in the water at about x 182
touched.plops = [];
const wet = new Arrow(archer(1 * TILE), bow, 0);
while (wet.update(1 / 60, world) && !wet.sinking && wet.stuck === null);
assert(wet.sinking && wet.stuck === null, 'it sinks in water');
assert.strictEqual(touched.plops.length, 1, 'with a splash');
assert.strictEqual(touched.plops[0].liquid, water);
const { frames } = fly(wet);
assert(Math.abs(frames / 60 - ARROW.sinkTime) < 0.1, `and it's gone once it's sunk (${frames / 60} s)`);

// into the mud: stuck, no splash
touched.plops = [];
const muddy = new Arrow(archer(6 * TILE), bow, 0);
while (muddy.update(1 / 60, world) && muddy.stuck === null && !muddy.sinking);
assert(muddy.stuck !== null && !muddy.sinking && touched.plops.length === 0, 'it sticks in mud, which is not a liquid');

// short of the water: stuck in the floor
const dry = new Arrow(archer(0), { ...bow, reach: 60 }, 0);
while (dry.update(1 / 60, world) && dry.stuck === null && !dry.sinking);
assert(dry.stuck !== null && !dry.sinking, 'it sticks in the floor');

// shot by someone wading: lower, dripping, a ring at their feet. low over the water it skims it
touched.rings = [];
drips = 0;
const wader = Object.assign(archer(5 * TILE), { sink: 0.4, liquid: water });
const fromWater = new Arrow(wader, { ...bow, reach: 100 }, 0);
const fromDry = new Arrow(archer(1 * TILE), bow, 0);
assert(fromWater.height < fromDry.height, `shot from water it flies lower (${fromWater.height} px, ${fromDry.height} on land)`);
assert.strictEqual(touched.rings.length, 1, 'a ring at their feet');
fly(fromWater);
assert(drips > 0, 'it drips');
assert(touched.rings.length > 1, 'it skims the water');

// a solid object (a building) in the way stops it, stuck right at its edge rather than a step short,
// and so does a wall tile. a see-through shot past it (clearLine with objects) is blocked too
game.OBJECT_TYPES = { shop: { width: 1, height: 2, solid: true } };
const street = new TileMap(0, 0, 12, 4, 'floor');
street.objects.push({ type: 'shop', col: 3, row: 1 });
street.updateSolidCells();
const hitShop = new Arrow(archer(0), bow, 0);
while (hitShop.update(1 / 60, { ...world, map: street }) && hitShop.stuck === null && !hitShop.sinking);
assert(hitShop.stuck !== null, 'it sticks in a solid object');
assert(hitShop.x > 3 * TILE - 2 && hitShop.x < 3 * TILE, `right at its edge (x ${hitShop.x})`);
assert(!street.clearLine(TILE / 2, 2 * TILE, 6 * TILE, 2 * TILE, true) && street.clearLine(TILE / 2, 2 * TILE, 6 * TILE, 2 * TILE), 'no clear shot through it, though you can see past');
// but not a low one (a campfire), unless something taller's on the tile too
game.OBJECT_TYPES.camp = { width: 1, height: 1, solid: true, shootOver: true };
const campsite = new TileMap(0, 0, 12, 4, 'floor');
campsite.objects.push({ type: 'camp', col: 3, row: 2 });
campsite.updateSolidCells();
const overCamp = new Arrow(archer(0), bow, 0);
while (overCamp.update(1 / 60, { ...world, map: campsite }) && overCamp.stuck === null && !overCamp.sinking);
assert(overCamp.x > 4 * TILE && campsite.isSolid(3, 2), `it flies over a campfire you can't walk through (x ${overCamp.x})`);
assert(campsite.clearLine(TILE / 2, 2.5 * TILE, 6 * TILE, 2.5 * TILE, true), 'and an archer can shoot over it');
campsite.objects.push({ type: 'shop', col: 3, row: 1 });
campsite.updateSolidCells();
assert(campsite.stopsShots(3, 2), 'a building on the same tile still stops it');
game.TILE_TYPES.wall = { solid: true };
const walled = new TileMap(0, 0, 12, 4, 'floor');
walled.tiles[walled.index(3, 2)] = 'wall';
const hitWall = new Arrow(archer(0), bow, 0);
while (hitWall.update(1 / 60, { ...world, map: walled }) && hitWall.stuck === null && !hitWall.sinking);
assert(hitWall.stuck !== null && hitWall.x > 3 * TILE - 2 && hitWall.x < 3 * TILE, `it sticks right at a wall (x ${hitWall.x})`);
// a band of wall across rows 6 and 7 (its top drawn on row 6) with floor either side. each shot is
// flown a frame at a time, noting how far it moved each frame, so a jump shows
const band = new TileMap(0, 0, 12, 14, 'floor');
for (let col = 0; col < 12; col++) for (const row of [6, 7]) band.tiles[band.index(col, row)] = 'wall';
const shoot = (x, y, angle) => {
  const arrow = new Arrow(Object.assign(new Character(x, y, PLAYER), { targets: () => [] }), bow, angle);
  let most = 0;
  for (let frames = 0; frames < 600 && arrow.stuck === null && !arrow.sinking; frames++) {
    const [px, py] = [arrow.x, arrow.y];
    arrow.update(1 / 60, { ...world, map: band });
    most = Math.max(most, Math.hypot(arrow.x - px, arrow.y - py));
  }
  return { arrow, most, tipY: arrow.y - arrow.height };
};
const frameMost = bow.arrowSpeed / 60 + 0.01;
const wallTop = 6 * TILE, wallFoot = 8 * TILE;
// down the screen: it flies on till the tip you see (height px up) meets the wall's top, at its own
// speed, with no shadow from its spot under the wall
const down = shoot(5.5 * TILE, 2 * TILE, Math.PI / 2);
assert(down.arrow.stuck !== null && down.arrow.over, 'shot down, it sticks in the wall top');
assert(down.tipY > wallTop - 1.5 && down.tipY <= wallTop, `its tip is at the wall's top (tip y ${down.tipY}, wall top ${wallTop})`);
assert(down.most <= frameMost, `with no jump (${down.most} px in a frame, it flies ${frameMost})`);
// down and across at 45 degrees, the same
const slant = shoot(2.5 * TILE, 2 * TILE, Math.PI / 4);
assert(slant.arrow.stuck !== null && slant.tipY > wallTop - 1.5 && slant.tipY <= wallTop && slant.most <= frameMost, `slanting down too (tip y ${slant.tipY}, ${slant.most} px)`);
// up the screen into the wall's face: its spot stops at the foot of the wall, the tip its height up it
const up = shoot(5.5 * TILE, 12 * TILE, -Math.PI / 2);
assert(up.arrow.stuck !== null && !up.arrow.over, 'shot up, it sticks in the face');
assert(up.arrow.y > wallFoot - 1 && up.arrow.y <= wallFoot + 1 && up.tipY < wallFoot && up.most <= frameMost, `at the wall's foot, tip up the face (spot y ${up.arrow.y}, tip y ${up.tipY})`);
// along the floor in front of the wall, the tip drawn over its face: it flies on past
const along = shoot(0.5 * TILE, 8 * TILE + 4, 0);
assert(along.arrow.travelled >= bow.reach - 0.01 && !along.arrow.over, `one flying along in front of the wall isn't stopped (flew ${along.arrow.travelled} of ${bow.reach})`);
// and one into a wall from the side is still stopped right at it
assert(!hitWall.over, 'one shot across into a wall stops at its side');

// every angle of a pixel arrow: one piece, the head at the tip, feathers at the back
for (let turn = 0; turn < ARROW.turns; turn++) {
  const px = arrowPixels((turn / ARROW.turns) * Math.PI * 2);
  const at = new Map(px.map((p) => [`${p.dx},${p.dy}`, p]));
  assert.strictEqual(at.get('0,0')?.part, 'head', `the head's at the tip (turn ${turn})`);
  assert(px.some((p) => p.part === 'fletch'), `it has feathers (turn ${turn})`);
  const seen = new Set(['0,0']);
  const todo = [[0, 0]];
  while (todo.length) {
    const [x, y] = todo.pop();
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const key = `${x + dx},${y + dy}`;
        if (at.has(key) && !seen.has(key)) {
          seen.add(key);
          todo.push([x + dx, y + dy]);
        }
      }
    }
  }
  assert.strictEqual(seen.size, px.length, `it's one joined up piece (turn ${turn})`);
}

// ---------- dropped items ----------
const ITEM_TYPES = { sword: { name: 'sword', floats: false }, bow: { name: 'bow', floats: true } };
const drops = load(['tilemap.js', 'inventory.js'], {
  TILE: 32,
  ENEMY_TYPES: {},
  NPC_TYPES: {},
  OBJECT_TYPES: {},
  DataFiles: { register: () => {} },
  UIElement: class {},
  Button: class {},
  TILE_TYPES: { floor: { speed: 1 }, water, mud },
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
  ITEM_TYPES,
  Pits: { over: () => false },
  createItem: (name) => ({ type: ITEM_TYPES[name] }),
  randomBetween: (a, b) => a + Math.random() * (b - a),
  lerp: (a, b, t) => a + (b - a) * t,
  feetBelowCentre: () => 20,
  Surface,
});
const ground = new drops.TileMap(0, 0, 12, 4, 'floor');
for (let col = 4; col < 12; col++) for (let row = 0; row < 4; row++) ground.tiles[ground.index(col, row)] = col < 9 ? 'water' : 'mud';
const nobody = { pickups: [], feetBox: () => ({ x: -1000, y: -1000, w: 10, h: 10 }), dead: false };
touched.plops = [];
touched.rings = [];
const thrown = { item: { type: ITEM_TYPES.sword }, x: 6 * TILE, y: 2 * TILE, ready: false, from: { x: 0, y: 2 * TILE, height: 20 }, flight: 0 };
const onMud = { item: { type: ITEM_TYPES.sword }, x: 10 * TILE, y: 2 * TILE, ready: false, from: { x: 0, y: 2 * TILE, height: 20 }, flight: 0 };
ground.drops.push(thrown, onMud);
for (let i = 0; i < 120; i++) drops.Drops.update(ground, nobody, 1 / 60);
assert.strictEqual(thrown.liquid, water, 'a drop landing in water is in it');
assert.strictEqual(touched.plops.length, 1, 'with one splash');
assert(touched.rings.length > 0, 'and bubbles as it sinks');
assert.strictEqual(onMud.liquid, null, 'one on mud is not in a liquid');
ground.items.push({ type: 'bow', col: 5, row: 1 });
drops.Drops.restock(ground);
assert.strictEqual(ground.drops.at(-1).liquid, water, 'one placed in water is already in it');
assert.strictEqual(touched.plops.length, 1, 'without a splash');
