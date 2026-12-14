// checks ammo (ammo and amount in items.js): every gun's ammo is a counted item, a new gun comes loaded,
// ammo only loads into its own gun and joins what's there, each shot uses one up and an empty gun
// won't fire, picking up ammo joins a stack you've got, taking it out of a gun puts it in your bag
// (or doesn't, with no room), a gun's card shows its ammo slot, stacks split and join on the
// inventory screen, and dev mode's Infinite ammo never runs out. run it with
// node js/squimble-quest/tests/ammo-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, assetFolder, FLAT_FLOOR } = require('./load');

const sounds = [];
// dev mode's cheats that are ticked (debug.js)
const cheats = new Set();
const game = loadFighting({
  UIElement: class {}, Button: class {}, DataFiles: { register: () => {} }, PLAYER_ROLE: 'player', ROLES: {},
  Debug: { cheating: (name) => cheats.has(name) },
  uiSound: (name) => sounds.push(name), showMessage: () => {}, radians: (d) => (d * Math.PI) / 180,
  // a shot, counted in world.arrows (guns.js does the real one)
  fireGun: (owner, hit, world) => world.arrows.push(hit),
}, ['items.js', 'inventory.js', 'player.js']);
const { ITEM_TYPES, createItem, loadGun, Player, Inventory, InventoryScreen, itemFacts } = game;
for (const [name, settings] of assetFolder('items')) game.defineItem(name, settings);

const guns = Object.values(ITEM_TYPES).filter((type) => type.ammo);
assert(guns.length >= 4, 'the bow and the three guns take ammo');
for (const gun of guns) {
  assert(ITEM_TYPES[gun.ammo]?.amount > 0, `${gun.name}'s ammo "${gun.ammo}" is a counted item`);
  assert.strictEqual(createItem(gun.name).loaded.count, ITEM_TYPES[gun.ammo].amount, `a new ${gun.name} comes loaded`);
}

// loading: only its own ammo, and it joins what's in it
const bow = createItem('bow');
assert(!loadGun(bow, createItem('paintballs')), "paintballs don't go in a bow");
assert(!loadGun(createItem('sword'), createItem('arrows')), 'nor arrows in a sword');
assert(loadGun(bow, createItem('arrows')), 'arrows go in a bow');
assert.strictEqual(bow.loaded.count, ITEM_TYPES.arrows.amount * 2, 'joining what was in it');

// firing: each shot uses one, and once it's empty it clicks instead
const player = new Player(0, 0);
const pistol = createItem('scrap-pistol');
player.inventory.slots[0] = pistol;
const world = { map: FLAT_FLOOR, characters: [], arrows: [], enemies: [] };
const shots = pistol.loaded.count;
for (let i = 0; i < shots; i++) {
  player.attackCooldown = 0;
  player.attack(world);
}
assert.strictEqual(world.arrows.length, shots, 'every shot it was loaded with fires');
assert.strictEqual(pistol.loaded, null, 'leaving it empty');
player.attackCooldown = 0;
player.attack(world);
assert.strictEqual(world.arrows.length, shots, "and empty it doesn't fire");
assert(sounds.includes('ui-click'), 'it clicks');

// picking up ammo joins a stack you've got, and other things take their own slot
const bag = new Inventory(3);
bag.add(createItem('arrows'));
bag.add(createItem('arrows'));
bag.add(createItem('bow'));
assert.strictEqual(bag.slots[0].count, ITEM_TYPES.arrows.amount * 2, 'two lots of arrows make one stack');
assert.strictEqual(bag.slots[1].type.name, 'bow', 'the bow gets the next slot');

// taking it out: it joins the arrows in the bag and the bow's empty, and its card says so
InventoryScreen.inventory = bag;
const loadedBow = bag.slots[1];
assert.strictEqual(itemFacts(loadedBow.type, loadedBow).ammo.item, loadedBow.loaded, "the bow's card shows its arrows");
InventoryScreen.unload(loadedBow);
assert.strictEqual(loadedBow.loaded, null, 'taking them out empties the bow');
assert.strictEqual(bag.slots[0].count, ITEM_TYPES.arrows.amount * 3, 'and they join the arrows in the bag');
assert.strictEqual(itemFacts(loadedBow.type, loadedBow).ammo.type.name, 'arrows', "an empty bow's card still says what it takes");
// with nowhere to put them they stay in
const full = new Inventory(1);
const gun = createItem('laser-gun');
full.slots[0] = gun;
InventoryScreen.inventory = full;
InventoryScreen.unload(gun);
assert(gun.loaded, 'with no room they stay in the gun');
assert.strictEqual(sounds.at(-1), 'ui-deny', 'with a no');

// splitting stacks on the inventory screen: what's dragged is all of a stack, half (right) or one
// (Shift), and the wheel changes how many. a part goes in an empty slot or joins its own kind, never
// swaps, and a whole stack dropped on its own kind joins it
const stacks = new Inventory(4);
const slotOf = (i) => ({ inventory: stacks, slot: i, get item() { return stacks.slots[i]; } });
const drag = (i, amount) => Object.assign(InventoryScreen, { dragging: slotOf(i), amount });
stacks.slots[0] = Object.assign(createItem('arrows'), { count: 9 });
drag(0, 5);
assert.strictEqual(InventoryScreen.leftBehind(), 4, 'dragging 5 of 9 leaves 4');
InventoryScreen.putIn(slotOf(1));
assert.strictEqual(stacks.slots.slice(0, 2).map((item) => item.count).join(), '4,5', 'a part goes into an empty slot');
assert.notStrictEqual(stacks.slots[0], stacks.slots[1], 'as an item of its own');
drag(1, 2);
InventoryScreen.putIn(slotOf(0));
assert.strictEqual(stacks.slots.slice(0, 2).map((item) => item.count).join(), '6,3', 'and joins its own kind');
stacks.slots[2] = createItem('bow');
const bowBefore = stacks.slots[2].loaded.count;
drag(1, 1);
InventoryScreen.putIn(slotOf(2));
assert.strictEqual(stacks.slots[2].loaded.count, bowBefore + 1, 'one arrow loads into the bow');
assert.strictEqual(stacks.slots[1].count, 2, 'leaving the rest');
stacks.slots[3] = createItem('sword');
drag(1, 1);
InventoryScreen.putIn(slotOf(3));
assert.strictEqual(stacks.slots[3].type.name, 'sword', "a part doesn't swap with something else");
assert.strictEqual(sounds.at(-1), 'ui-deny', 'it says no');
drag(1, 2);
InventoryScreen.putIn(slotOf(0));
assert.strictEqual(stacks.slots[1], null, 'a whole stack dropped on its own kind joins it');
assert.strictEqual(stacks.slots[0].count, 8, 'every arrow still there');
InventoryScreen.dragging = null;

// dev mode's Infinite ammo: an empty gun still fires and nothing gets used up
cheats.add('infiniteAmmo');
const endless = createItem('laser-gun');
endless.loaded = null;
player.inventory.slots[0] = endless;
world.arrows.length = 0;
player.attackCooldown = 0;
player.attack(world);
assert.strictEqual(world.arrows.length, 1, 'with infinite ammo an empty gun fires');
player.inventory.slots[0] = createItem('laser-gun');
const cells = player.inventory.slots[0].loaded.count;
player.attackCooldown = 0;
player.attack(world);
assert.strictEqual(player.inventory.slots[0].loaded.count, cells, "and a loaded one doesn't use any up");
cheats.clear();
