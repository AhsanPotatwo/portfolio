// checks the inventory's item card words (itemFacts() in items.js, weaponFacts() in weapons.js) for
// every item: each says what kind of thing it is, weapons have damage, speed and reach rows with real
// numbers and notes of their own, and other items say what they do. run it with
// node js/squimble-quest/tests/item-card-check.js. no output means it all passed
const assert = require('assert');
const { load, assetFolder } = require('./load');

const LIGHT_TYPES = Object.fromEntries(assetFolder('lights'));
const game = load(['config.js', 'utils.js', 'art.js', 'datafiles.js', 'weapons.js', 'items.js'], { LIGHT_TYPES, keyName: (code) => code.replace('Left', '') });
const cards = {};
for (const [name, settings] of assetFolder('items')) {
  game.defineItem(name, settings);
  const facts = game.itemFacts(game.ITEM_TYPES[name]);
  cards[name] = facts;
  assert.ok(facts.kind.startsWith(game.RARITIES[game.ITEM_TYPES[name].rarity].label), `${name}'s card says its rarity`);
  for (const [row, value] of facts.rows) assert.ok(value && !/NaN|Infinity|undefined/.test(value), `${name}'s ${row} is ${value}`);
  if (!settings.weapon) continue;
  assert.strictEqual(facts.rows.length, 3, `${name}'s card has damage, speed and reach`);
  for (const [row, value] of facts.rows) assert.ok(/\d/.test(value), `${name}'s ${row} is ${value}`);
  assert.ok(facts.notes.length > 0, `${name}'s card says what sets it apart`);
}

assert.strictEqual(cards.sword.rows[0][1], '15 / 15 / 30', 'a combo shows every hit');
assert.ok(cards.spear.rows[0][1].includes('at the tip'), "the spear's tip shows");
assert.strictEqual(cards.bow.rows[1][0], 'Draw', 'a bow shows its draw instead of speed');
assert.strictEqual(cards.bow.kind, 'Common ranged weapon');
assert.ok(cards.axe.notes.some((note) => note.includes('Light hits')), "the axe's poise shows");
// no two weapons say the same things
const said = ['sword', 'axe', 'bow', 'spear'].map((name) => cards[name].notes.join('|'));
assert.strictEqual(new Set(said).size, said.length, 'two weapons have the same notes');

assert.strictEqual(JSON.stringify(cards['speedy-shoes'].rows), '[["Worn on","Feet"]]');
assert.strictEqual(cards['quick-charm'].kind, 'Rare accessory');
assert.ok(cards['quick-charm'].notes.some((note) => note === 'Dodge roll again 45% sooner'), 'the charm says what it does');
assert.ok(cards.flashlight.notes[0].includes('beam'), 'the flashlight is a beam');
assert.ok(cards.torch.rows.some(([row]) => row === 'Light'), 'the torch says how far it lights');
