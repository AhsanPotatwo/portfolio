// checks healing potions (heal in items.js, Player.drink()): a click drinks the held one, it heals up to full
// and no further, none get wasted at full health, there's a wait between them, and the last one empties the
// slot. then the show of it (HEAL in config.js): each heart once, and the vial filling up to what they've got. run it with node js/squimble-quest/tests/potion-check.js. no output means it all passed
const assert = require('assert');
const { loadFighting, assetFolder, FLAT_FLOOR } = require('./load');

const sounds = [];
const bursts = [];
const game = loadFighting({
  UIElement: class {}, Button: class {}, DataFiles: { register: () => {} }, PLAYER_ROLE: 'player', ROLES: {},
  hexToRgb: () => [255, 0, 0], uiSound: (name) => sounds.push(name), showMessage: () => {}, Particles: { burst: (effect) => bursts.push(effect) },
}, ['items.js', 'inventory.js', 'player.js']);
for (const [name, settings] of assetFolder('items')) game.defineItem(name, settings);
const { Player, PLAYER, HEAL, createItem, STAND_STILL } = game;
const heal = game.ITEM_TYPES['healing-potion'].heal;
assert(heal > 0, 'the healing potion heals');
for (const [kind, name] of [['particles', 'healing'], ['particles', 'healing-small'], ['sounds', 'drink'], ['sounds', 'heal']]) {
  assert(assetFolder(kind).some(([had]) => had === name), `${kind}/${name}.json is there`);
}

const me = new Player(0, 0);
for (let i = 0; i < 3; i++) me.inventory.add(createItem('healing-potion'));
assert.strictEqual(me.inventory.slots.filter(Boolean).length, 1, 'potions stack');
const left = () => me.inventory.held()?.count ?? 0;
const world = { map: FLAT_FLOOR, players: [me], characters: [me], enemies: [], npcs: [], arrows: [] };
const click = () => me.update({ ...STAND_STILL, attack: true }, 1 / 60, world);
const wait = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) me.update(STAND_STILL, 1 / 60, world); };

click();
assert.strictEqual(left(), 3, 'none wasted at full health');
me.health = 10;
wait(1 / 60);
click();
assert.strictEqual(me.health, 10 + heal);
assert.strictEqual(left(), 2, 'one used up');
assert.strictEqual(sounds.at(-1), 'drink');
assert(me.healthShown < me.health, 'the vial fills up rather than jumping');
click();
assert.strictEqual(left(), 2, "can't down another straight away");
wait(PLAYER.drinkTime + 0.1);
assert.strictEqual(left(), 2, "and that click's forgotten");
assert.strictEqual(bursts.join(), HEAL.hearts.map(({ small }) => (small ? 'healing-small' : 'healing')).join(), 'each heart comes off once');
assert.strictEqual(sounds.filter((name) => name === 'heal').length, 1);
assert.strictEqual(me.healthShown, me.health, 'and the vial is full up to it');
me.health -= 20;
wait(1 / 60);
assert.strictEqual(me.healthShown, me.health, 'losing health shows straight away');
me.health = me.maxHealth - 5;
click();
assert.strictEqual(me.health, me.maxHealth, 'never past full');
wait(PLAYER.drinkTime + 0.1);
me.health = 10;
click();
assert.strictEqual(me.inventory.held(), null, 'the last one leaves an empty slot');
wait(PLAYER.drinkTime + 0.1);
click();
assert.strictEqual(me.health, 10 + heal, 'and empty hands heal nothing');
me.inventory.add(createItem('healing-potion'));
me.sinceDrink = 0.2;
assert.strictEqual(me.healLights().length, 1);
me.hurt(1000);
assert.strictEqual(me.healLights().length, 0, 'its light goes out if they die');
me.drink();
assert.strictEqual(me.health, 0, "the dead can't drink");

// nothing hurts them on the way out to somewhere new, while the screen shuts (falling.js)
game.Falling.leaving = { move: { x: 0, y: 0 } };
me.dead = false;
me.health = 50;
me.hurt(10);
assert(me.health === 50 && !me.hittable(), "can't be hurt on the way out");
