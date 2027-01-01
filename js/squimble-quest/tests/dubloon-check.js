// checks dubloons (DUBLOONS and Drops in inventory.js, Player.takeDubloons()): they burst out of whatever dropped
// them, bounce, fly to you when you're near and it's clear, and go in your purse rather than your bag. run it with
// node js/squimble-quest/tests/dubloon-check.js. no output means it all passed
const assert = require('assert');
const { load, FLAT_FLOOR } = require('./load');

const rates = [];
const ITEM_TYPES = { dubloon: { name: 'dubloon', money: 1 }, sword: { name: 'sword', money: 0 } };
const { Drops, DUBLOONS, HUD, Player } = load(['config.js', 'utils.js', 'inventory.js', 'player.js'], {
  UIElement: class {},
  Button: class {},
  Pits: { over: () => false },
  Character: class { constructor(x, y) { this.x = x; this.y = y; } feetBox() { return { x: this.x - 12, y: this.y - 7, w: 24, h: 14 }; } },
  ITEM_TYPES,
  getArt: () => null,
  artLoaded: () => false,
  ART_SCALE: 2,
  millis: () => 0,
  createItem: (name) => ({ type: ITEM_TYPES[name] }),
  lerp: (a, b, t) => a + (b - a) * t,
  uiSound: (name, { rate } = {}) => { if (name === 'dubloon') rates.push(rate); },
});

let clear = true;
const map = { ...FLAT_FLOOR, get: () => ({ speed: 1 }), clearLine: () => clear, drops: [] };
const me = new Player(1000, 0);
const run = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) Drops.update(map, me, 1 / 60); };

// out of the body, down, up again and down for good
Drops.spill(map, 0, 0, 20, 5);
assert.strictEqual(map.drops.length, 5);
const [first] = map.drops;
const height = (t) => Drops.where({ ...first, flight: t }).height;
assert.strictEqual(height(0), 20, 'starts up the body');
assert(Math.abs(height(DUBLOONS.bounceAt)) < 0.001 && height((1 + DUBLOONS.bounceAt) / 2) === DUBLOONS.bounce && height(1) === 0, 'bounces');
for (const { x, y } of map.drops) assert(Math.hypot(x, y) >= DUBLOONS.spread[0] - 0.001 && Math.hypot(x, y) <= DUBLOONS.spread[1] + 0.001, 'lands round it');
// away from each other: the first spot that's clear, or the clearest if none are
const spots = (...xs) => () => ({ x: xs.shift() ?? 5, y: 0 });
assert.strictEqual(Drops.clearest({ drops: [{ x: 0, y: 0 }] }, 22, spots(3, 30, 60)).x, 30, 'the first clear one');
assert.strictEqual(Drops.clearest({ drops: [{ x: 0, y: 0 }] }, 22, spots(3, 15, 8)).x, 15, 'or the clearest');

// each casts a round shadow from the spot under it, higher up in the air, and none once it's in a liquid
const shadows = Drops.shadowLines(map);
assert.strictEqual(shadows.length, 5, 'a shadow each');
assert(shadows.every(({ from, to }, i) => from.h >= 20 && to.h > from.h && from.x === Math.round(Drops.where(map.drops[i]).x)), 'up the coin');
assert(shadows.every(({ from, to, turn }) => Math.abs(Math.hypot(turn.x, turn.y) * 2 - (to.h - from.h)) < 0.001), 'as wide as it is tall');
assert.strictEqual(Drops.shadowLines({ drops: [{ ...first, liquid: {} }, { ...first, item: { type: ITEM_TYPES.sword } }] }).length, 0, 'only dry money');
run(2);
assert.strictEqual(map.drops.length, 5, 'stay put with nobody near');

// not through a wall, or for the dead
me.x = 0;
clear = false;
run(1);
assert.strictEqual(me.dubloons, 0, 'not through a wall');
clear = true;
me.dead = true;
run(1);
assert.strictEqual(me.dubloons, 0, 'not when dead');
me.dead = false;
run(2);
assert.strictEqual(me.dubloons, 5, 'they all come to you');
assert.strictEqual(me.dubloonGain, 5, 'the "+5" adds up a pile');
assert.strictEqual(map.drops.length, 0);
assert(me.inventory.slots.every((slot) => slot === null), 'none in the bag');
rates.forEach((rate, i) => assert(Math.abs(rate - 2 ** (DUBLOONS.tune[i] / 12)) < 0.001, 'each one the next note'));

// the tune starts again after a wait, and a full bag doesn't matter
me.inventory.slots.fill({ type: ITEM_TYPES.sword });
Drops.spill(map, 0, 0, 20, 1);
run(DUBLOONS.streak + 1);
assert.strictEqual(me.dubloons, 6, 'with a full bag');
assert.strictEqual(rates.at(-1), 1, 'from the top');

// the "+1" starts again once it's gone, and not before
me.dubloonGain = 5;
me.sinceDubloon = HUD.dubloons.gain - 0.1;
me.takeDubloons(2);
assert.strictEqual(me.dubloonGain, 7, 'adds to the one showing');
me.sinceDubloon = HUD.dubloons.gain;
me.takeDubloons(3);
assert.strictEqual(me.dubloonGain, 3, 'starts again');
