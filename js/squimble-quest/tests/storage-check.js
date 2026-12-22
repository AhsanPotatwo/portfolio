// checks storage objects like chests: moving items between your inventory and a chest's, and what a
// Shift click does, and which chest E reaches (Inventory and StorageObjects in inventory.js). run it with
// node js/squimble-quest/tests/storage-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

// just enough of the game for inventory.js and closestInReach() in warps.js. the ui classes are only
// extended, never made here
const game = load(['inventory.js', 'warps.js'], {
  TILE: 32,
  UIElement: class {},
  Button: class {},
  feetBelowCentre: () => 0,
  uiSound: () => {},
  OBJECT_TYPES: { chest: { width: 1, height: 1 }, wardrobe: { width: 3, height: 1 } },
});

// your inventory and a chest's
const sword = { type: { wear: null } };
const hat = { type: { wear: 'head' } };
const you = new game.Inventory(15, game.EQUIPMENT_SLOTS);
const chest = new game.Inventory(10);
you.slots[0] = sword;
chest.slots[3] = hat;
const head = 15;

assert(you.swapWith(0, chest, 0), 'puts the sword in the chest');
assert(you.slots[0] === null && chest.slots[0] === sword, 'and it moved');
assert(!chest.swapWith(0, you, head), "the sword can't be worn on your head");
assert(chest.slots[0] === sword && you.slots[head] === null, 'so nothing moved');
assert(chest.swapWith(3, you, head), 'the hat goes straight from the chest onto your head');
assert(you.slots[head] === hat && chest.slots[3] === null, 'and it moved');
assert(!you.swapWith(head, chest, 0), "swapping the hat for the sword would put the sword on your head");
assert(you.swap(1, 2), 'swapping inside one inventory still works');

// Shift click: hotbar to bag and back, on and off you, and to and from an open chest
const screen = game.InventoryScreen;
const me = new game.Inventory(24, game.EQUIPMENT_SLOTS);
const box = new game.Inventory(2);
screen.inventory = me;
const shiftClick = (inventory, slot) => screen.quickMove({ inventory, slot, item: inventory.slots[slot] });
const where = (inventory, item) => inventory.slots.indexOf(item);
const axe = { type: { wear: null } };
const cap = { type: { wear: 'head' } };
const spare = { type: { wear: 'head' } };
const arrows = { name: 'arrows', wear: null };
me.slots[2] = axe;
shiftClick(me, 2);
assert.strictEqual(where(me, axe), game.HOTBAR_SIZE, 'hotbar to the first bag slot');
shiftClick(me, game.HOTBAR_SIZE);
assert.strictEqual(where(me, axe), 0, 'and back to the first hotbar slot');
me.slots[1] = cap;
me.slots[3] = spare;
shiftClick(me, 1);
assert.strictEqual(where(me, cap), me.carrying, 'a hat goes on');
shiftClick(me, 3);
assert.strictEqual(where(me, spare), game.HOTBAR_SIZE, 'a second one goes to the bag instead');
shiftClick(me, me.carrying);
assert.strictEqual(where(me, cap), 1, 'and the worn one comes off');
me.slots[4] = { type: arrows, count: 5 };
me.slots[9] = { type: arrows, count: 7 };
shiftClick(me, 4);
assert(me.slots[4] === null && me.slots[9].count === 12, 'a stack joins its own kind');
screen.storage = { inventory: box };
shiftClick(me, 9);
assert(me.slots[9] === null && box.slots[0].count === 12, 'all of a stack goes in the chest');
shiftClick(me, where(me, cap));
assert.strictEqual(where(box, cap), 1, 'a hat goes in an open chest, not on');
shiftClick(me, 0);
assert.strictEqual(where(me, axe), 0, 'nothing moves into a full chest');
shiftClick(box, 1);
assert(box.slots[1] === null && where(me, cap) >= 0, 'and back out of it');
me.slots.fill(axe);
shiftClick(box, 0);
assert.strictEqual(box.slots[0].count, 12, 'or stays with no room for it');
screen.storage = null;

// which one E reaches: a chest at (0, 0) and a wardrobe from (5, 0) to (7, 0)
const map = {
  objects: [
    { type: 'chest', col: 0, row: 0, inventory: chest },
    { type: 'wardrobe', col: 5, row: 0, inventory: new game.Inventory(20) },
    // something with no storage, like a table, is never opened
    { type: 'chest', col: 2, row: 1 },
  ],
};
const at = (col, row) => ({ x: (col + 0.5) * game.TILE, y: (row + 0.5) * game.TILE, settings: {} });
assert.strictEqual(game.StorageObjects.inReach(at(0, 1), map), map.objects[0], 'the chest from the tile below');
assert.strictEqual(game.StorageObjects.inReach(at(7, 1), map), map.objects[1], 'the wardrobe from below its right end');
assert.strictEqual(game.StorageObjects.inReach(at(2, 2), map), null, 'not the object with no storage');
assert.strictEqual(game.StorageObjects.inReach(at(0, 3), map), null, 'nothing from too far away');
