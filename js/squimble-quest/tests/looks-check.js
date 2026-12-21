// checks looks.js: the colour maths (hexToHsl(), hslToHex(), recolourSwaps()) and the part files in
// assets/squimble-quest/parts/ (each in a real slot, its picture there, its recolour colours real
// colours, and parts in the same colour group with the same recolour list), and the roll's blur
// (lookRollArt()). run it with
// node js/squimble-quest/tests/looks-check.js
// no output means it all passed
const fs = require('fs');
const assert = require('assert');
const { load, assetFolder } = require('./load');

const { hexToHsl, hslToHex, recolourSwaps, LOOK_SLOTS } = load(['looks.js'], { DataFiles: { register: () => {} } });

// there and back gives the same colour (to within rounding)
for (const hex of ['#fff8c8', '#e8c083', '#4f1e03', '#000000', '#ffffff', '#808080', '#3366cc']) {
  assert.strictEqual(hslToHex(...hexToHsl(hex)), hex, hex);
}

const root = `${__dirname}/../../..`;
const parts = assetFolder('parts').map(([name, settings]) => ({ name, ...settings }));
const groups = {};
for (const part of parts) {
  assert.ok(LOOK_SLOTS.includes(part.slot), `${part.name}'s slot "${part.slot}" isn't in LOOK_SLOTS`);
  assert.ok(fs.existsSync(`${root}/${part.image}`), `${part.name}'s picture ${part.image} isn't there`);
  if (!part.recolour) continue;
  for (const hex of Object.values(part.recolour)) assert.match(hex, /^#[0-9a-f]{6}$/i, `${part.name} has a recolour colour "${hex}"`);
  // a part's own colours with nothing picked come back as they are
  for (const [from, to] of Object.entries(recolourSwaps(part.recolour, {}))) assert.strictEqual(to, from, part.name);
  const group = part.colours ?? part.slot;
  groups[group] ??= part;
  assert.deepStrictEqual(part.recolour, groups[group].recolour, `${part.name} and ${groups[group].name} share the "${group}" colours, so they need the same recolour list`);
}

// a picked colour is used as it is, and an unpicked one follows the main one: the squimble's shading
// stays darker than its skin on a blue skin
const skin = parts.find((part) => part.name === 'squimble-body').recolour;
const swaps = recolourSwaps(skin, { skin: '#6fa8f0', outline: '#123456' });
assert.strictEqual(swaps[skin.skin], '#6fa8f0');
assert.strictEqual(swaps[skin.outline], '#123456');
assert.ok(hexToHsl(swaps[skin.shading])[2] < hexToHsl('#6fa8f0')[2]);

// a roll's streaks are recolour colours, and there's enough to leave out of every direction for its lowest crouch
for (const { name, roll, recolour, directions } of parts.filter((part) => part.roll)) {
  for (const streak of roll.streaks) assert.ok(recolour[streak], `${name}'s roll has a streak "${streak}" that isn't in its recolour`);
  assert.strictEqual(roll.cuts.length, directions, name);
  for (const rows of roll.cuts) assert.ok(new Set(rows).size >= Math.max(...roll.crouches.map(([cut]) => cut)), name);
}

// the blur has the skin, then the colour there's most of in what it's wearing, or its own with nothing on.
// lit on top and in shade underneath. the crouch before it is how it stands with a row out. pictures are rows
// of colours, bottom row last
const picture = (rows) => {
  const px = new Uint32Array(rows.flat().map((hex) => (hex ? parseInt(`ff${hex.slice(5)}${hex.slice(3, 5)}${hex.slice(1, 3)}`, 16) : 0)));
  return { width: rows[0].length, height: rows.length, canvas: { getContext: () => ({ getImageData: () => ({ data: px }) }) } };
};
let made = null;
const looks = load(['looks.js'], {
  DataFiles: { register: () => {} }, PICTURE_DEFAULTS: {}, ART_SCALE: 1, ROLL: { time: 1, getUp: 1 },
  ImageData: class { constructor(data) { this.px = new Uint32Array(data.buffer); } },
  createImage: (width, height) => ({ width, height, canvas: { getContext: () => ({ putImageData: (data) => { made = data.px; } }) } }),
});
const [tan, brown, cream, blue, white] = ['#eec39a', '#d6985c', '#fff0e1', '#3366cc', '#ffffff'];
const fake = { slot: 'body', frames: 1, directions: 1, colours: null, recolour: { skin: tan, stripe: brown, horns: cream } };
Object.assign(looks.PART_TYPES, {
  body: { ...fake, name: 'body', img: picture([...Array(7).fill([tan, tan]), [brown, tan]]), rollImg: picture(Array(8).fill([tan, brown, cream, tan])), roll: { frames: 1, streaks: ['stripe', 'horns'], cuts: [[0]], crouches: [[1, 0], [0, 0]] } },
  apron: { ...fake, name: 'apron', slot: 'shirt', recolour: null, img: picture([[blue, blue, null], [null, null, white]]) },
});
const hexes = (look) => {
  const art = looks.lookRollArt(look);
  const row = (up) => [...made].slice(art.img.width * (7 - up), art.img.width * (8 - up)).map((px) => (px ? `#${[0, 8, 16].map((by) => ((px >>> by) & 255).toString(16).padStart(2, '0')).join('')}` : null));
  return { art, blur: row(5).slice(4, 8), under: row(0).slice(4, 8), crouch: row(0).slice(0, 4) };
};
const bare = hexes({ parts: { body: 'body' } });
assert.strictEqual(bare.art.frames, 3);
assert.deepStrictEqual(bare.blur, [tan, brown, cream, tan]);
assert.ok(bare.under.every((hex, i) => hexToHsl(hex)[2] < hexToHsl(bare.blur[i])[2]), 'in shade underneath');
assert.deepStrictEqual(bare.crouch, [null, tan, tan, null]);
assert.deepStrictEqual(hexes({ parts: { body: 'body', shirt: 'apron' } }).blur, [tan, blue, cream, tan]);
