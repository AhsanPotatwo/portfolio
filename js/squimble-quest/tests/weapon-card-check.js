// checks the inventory's weapon card words (weaponFacts() in weapons.js) for every weapon item: each
// card has damage, speed and reach rows with real numbers, and the weapons each get notes of their own.
// run it with node js/squimble-quest/tests/weapon-card-check.js. no output means it all passed
const assert = require('assert');
const { loadFighting, assetFolder } = require('./load');

const game = loadFighting();
const cards = {};
for (const [name, settings] of assetFolder('items')) {
  if (!settings.weapon) continue;
  const facts = game.weaponFacts(game.makeWeapon(settings.weapon, name));
  cards[name] = facts;
  assert.strictEqual(facts.rows.length, 3, `${name}'s card has damage, speed and reach`);
  for (const [row, value] of facts.rows) assert.ok(/\d/.test(value) && !/NaN|Infinity|undefined/.test(value), `${name}'s ${row} is ${value}`);
  assert.ok(facts.notes.length > 0, `${name}'s card says what sets it apart`);
}

assert.strictEqual(cards.sword.rows[0][1], '15 / 15 / 30', 'a combo shows every hit');
assert.ok(cards.spear.rows[0][1].includes('at the tip'), "the spear's tip shows");
assert.strictEqual(cards.bow.rows[1][0], 'Draw', 'a bow shows its draw instead of speed');
assert.ok(cards.axe.notes.some((note) => note.includes('Light hits')), "the axe's poise shows");
// no two weapons say the same things
const said = Object.values(cards).map((card) => card.notes.join('|'));
assert.strictEqual(new Set(said).size, said.length, 'two weapons have the same notes');
