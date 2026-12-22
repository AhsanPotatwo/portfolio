// checks that a light map used again (Lighting.follow() in lightthings.js) moves its characters' light to
// where they are now, or it trails after them: right on their picture on every level's light px, the patch it
// left done again too, and nothing done for someone standing still or with no graphics card.
// run it with node js/squimble-quest/tests/light-follow-check.js
// no output means it all passed
const assert = require('assert');
const { load, LIGHTING_FILES } = require('./load');

class Character {
  constructor(x, y, state) {
    Object.assign(this, { x, y, h: 20, shown: { state } });
  }
  pictureCorner() {
    return { x: Math.round(this.x) - 15, y: Math.round(this.y) - 31 };
  }
}
const player = new Character(100, 100, 'walk');
const npc = new Character(300, 100, 'idle');
const { Lighting } = load(['utils.js', 'tiles.js', ...LIGHTING_FILES, 'worlds.js'], { DataFiles: { register() {} }, UIElement: class {}, TILE: 32, HEX_COLOUR: /^#[0-9a-f]{6}$/i, radians: (d) => (d * Math.PI) / 180, Character, player });

let drawn = [];
Object.assign(Lighting, { onGpu: false, atlas: { drawingContext: { setTransform() {}, clearRect() {} } }, drawSlots: (g, things) => (drawn = things), shrinkSilhouettes() {} });

const cell = 2;
const thing = (c) => {
  const corner = c.pictureCorner();
  const box = { x: Math.floor((c.x - 40) / cell) * cell, y: Math.floor((c.y - 50) / cell) * cell, w: 80, h: 70 };
  return { owner: c, foot: { x: c.x, y: c.y + c.h / 2 }, box, cols: 40, rows: 35, slot: { x: 1, y: 1 }, seen: true, shift: { x: Math.abs(corner.x % cell), y: Math.abs(corner.y % cell) } };
};
for (const sharp of [1, 2]) {
  Object.assign(player, { x: 100, y: 100 });
  const f = { cell, sharp, things: [thing(player), thing(npc)], lights: [], paint: null };
  const step = cell / sharp;
  for (const [x, y] of [[103.4, 100], [109.8, 97.2], [88.1, 111.7], [88.1, 111.7]]) {
    const [t] = f.things;
    const before = { x: t.box.x + t.shift.x, y: t.box.y + t.shift.y };
    const gap = { x: t.box.x + t.box.w / 2 - 100, y: t.box.y + t.box.h - 110 };
    Object.assign(player, { x, y });
    assert.strictEqual(Lighting.follow(f), true);
    assert.deepStrictEqual(Array.from(drawn, (d) => d.owner), [player], 'only who moved is drawn again');
    assert.deepStrictEqual(Array.from(f.only, (d) => d.owner), [player], 'and only what is in the patches is laid again');
    const at = { x: t.box.x + t.shift.x, y: t.box.y + t.shift.y };
    for (const [axis, foot, size] of [['x', x, t.box.w / 2], ['y', y + 10, t.box.h]]) {
      assert(Math.abs(at[axis] + size - gap[axis] - foot) <= cell * 1.5, `${axis}: its light is where it is`);
      assert.strictEqual((at[axis] % step + step) % step, 0, 'on whole px of the light map');
      if (sharp === 2) assert.strictEqual((((at[axis] - player.pictureCorner()[axis]) % cell) + cell) % cell, 0, "in line with its picture's px");
    }
    for (const p of [before, at]) assert(f.patches.some((b) => b.x0 <= p.x && b.y0 <= p.y && b.x1 >= p.x + t.box.w && b.y1 >= p.y + t.box.h), 'where it was and where it is are both done again');
  }
  assert.strictEqual(Lighting.follow({ ...f, things: [thing(npc)] }), false, 'nothing to do for someone standing still');
  assert.strictEqual(Lighting.follow({ ...f, paint: [] }), false, 'or with no graphics card');
}
