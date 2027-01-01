// checks the tags for what you've picked up (Player.noticePickup(), HUD.pickups): one for each thing off the
// ground, more of the same adds to its tag, and they go away. run it with
// node js/squimble-quest/tests/pickup-check.js. no output means it all passed
const assert = require('assert');
const { load, FLAT_FLOOR } = require('./load');

const types = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((name) => [name, { name, label: name, money: 0 }]));
const { Drops, HUD, Player, pickupOut } = load(['config.js', 'utils.js', 'inventory.js', 'player.js', 'hud.js'], {
  UIElement: class {},
  Button: class {},
  Pits: { over: () => false },
  Character: class { feetBox() { return { x: -12, y: -7, w: 24, h: 14 }; } },
  constrain: (n, low, high) => Math.max(low, Math.min(high, n)),
  uiSound: () => {},
  millis: () => 0,
});
const { stay, slide, most } = HUD.pickups;
const map = { ...FLAT_FLOOR, drops: [] };
const me = new Player(0, 0);
const drop = (item) => map.drops.push({ item, x: 0, y: 0, flight: 1, ready: true });
const run = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) Drops.update(map, me, 1 / 60); };
const tags = () => me.pickups.map(({ type, count, row }) => `${type.name}${count}@${row}`).join(' ');

drop({ type: types.a, count: 5 });
drop({ type: types.b });
run(0.01);
assert.strictEqual(tags(), 'a5@0 b1@1', 'one each');
run(stay - 0.5);
drop({ type: types.a, count: 3 });
run(0.01);
assert.strictEqual(tags(), 'a8@0 b1@1', 'more of the same adds to its tag');
assert.strictEqual(pickupOut(me.pickups[0]), 1, "and doesn't slide in again");
run(0.5 + slide);
assert.strictEqual(tags(), 'a8@0', 'which stays longer');
run(stay + slide);
assert.strictEqual(tags(), '', 'then goes');

// never more than fit, and the oldest makes way
me.inventory.slots.fill(null);
for (const type of Object.values(types)) {
  drop({ type });
  run(0.01);
}
assert.strictEqual(me.pickups.length, most);
assert.strictEqual(tags(), 'b1@1 c1@2 d1@3 e1@4 f1@0');

// nothing for what there's no room for
run(stay + slide);
me.inventory.slots.fill({ type: types.a });
drop({ type: types.b });
run(0.01);
assert.strictEqual(tags(), '', 'no room, no tag');
