// checks ammo (ammo and amount in items.js): every gun's ammo is a counted item, a new gun comes loaded,
// ammo only loads into its own gun and joins what's there, each shot uses one up and an empty gun
// won't fire, picking up ammo joins a stack you've got, taking it out of a gun puts it in your bag
// (or doesn't, with no room), and a gun's card shows its ammo slot. run it with
// node js/squimble-quest/tests/ammo-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, assetFolder, FLAT_FLOOR } = require('./load');

const sounds = [];
const game = loadFighting({
  UIElement: class {}, Button: class {}, DataFiles: { register: () => {} }, PLAYER_ROLE: 'player', ROLES: {},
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
