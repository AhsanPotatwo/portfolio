// checks uilook.js and its settings in config.js: every colour set has every colour, the settings start
// on a real style and colours, the little pictures are even and symmetric (hand drawn pixel art that's
// a pixel off reads as made by a machine), and stitch lines match at both ends.
// run it with node js/squimble-quest/tests/uilook-check.js. no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const rects = [];
const game = load(['config.js', 'uilook.js'], {
  Button: class {},
  noStroke() {},
  fill() {},
  rect: (x, y, w, h) => rects.push([x, y, w, h]),
});
const { UI_STYLES, UI_COLOURS, UI_BITS, GAME_SETTINGS, UI_PX } = game;

const [first, ...rest] = Object.values(UI_COLOURS);
for (const [name, colours] of Object.entries(UI_COLOURS)) {
  assert.deepStrictEqual(Object.keys(colours).sort(), Object.keys(first).sort(), `UI_COLOURS.${name} has different colours to the first set`);
  for (const [key, value] of Object.entries(colours)) assert.strictEqual(typeof value, 'string', `UI_COLOURS.${name}.${key}`);
}
assert.ok(rest.length > 0);
assert.ok(UI_STYLES[GAME_SETTINGS.uiStyle], 'GAME_SETTINGS.uiStyle is a UI_STYLES name');
assert.ok(UI_COLOURS[GAME_SETTINGS.uiColours], 'GAME_SETTINGS.uiColours is a UI_COLOURS name');

// every row the same length, and the same backwards (the hearts' shine and shade don't count)
const mirror = (row) => [...row].reverse().join('');
for (const [name, rows] of Object.entries(UI_BITS)) {
  assert.ok(rows.every((row) => row.length === rows[0].length), `UI_BITS.${name}'s rows aren't all as long`);
}
for (const name of ['heart', 'heartBeat', 'head', 'body', 'legs', 'accessory', 'close']) {
  for (const row of UI_BITS[name]) {
    const plain = row.replace(/[ld]/g, 'f');
    assert.strictEqual(plain, mirror(plain), `UI_BITS.${name} isn't symmetric: ${row}`);
  }
}
assert.deepStrictEqual(UI_BITS.back.map(mirror), UI_BITS.forward, 'the picker arrows mirror each other');

// a stitch line has as much gap at one end as the other (to within a ui pixel, for odd lengths)
for (let length = 4 * UI_PX; length <= 60 * UI_PX; length += UI_PX) {
  rects.length = 0;
  game.pxDashes(0, 0, length, true, 'red');
  const start = rects[0][0];
  const end = length - (rects.at(-1)[0] + rects.at(-1)[2]);
  assert.ok(Math.abs(start - end) <= UI_PX, `a stitch line ${length} px long starts ${start} px in and ends ${end} px short`);
}
