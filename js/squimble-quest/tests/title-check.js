// checks the title screen (titlescreen.js): every picture it asks for is there, the words fit their buttons
// and the buttons are in the middle of the screen and apart, it waits to be clicked, its squimbles wander
// without leaving the field, and Play gives the game its ui back. run it with
// node js/squimble-quest/tests/title-check.js
// no output means it all passed
const fs = require('fs');
const assert = require('assert');
const { load, readPng, ASSETS } = require('./load');

class Button {
  constructor(options) {
    Object.assign(this, options);
  }
  click() {
    this.onClick();
  }
}
const asked = [];
const nothing = () => {};
const gameUi = ['the hotbar'];
const game = load(['config.js', 'utils.js', 'titlescreen.js'], {
  Button, onArtGrid: (v) => Math.round(v / 2) * 2, UI: { elements: gameUi, add(el) { this.elements.push(el); return el; }, draw: nothing, hovered: null }, VOICES: {}, hudMessage: null,
  PauseMenu: { active: false }, player: { can: () => false }, playSound: nothing, uiSound: nothing, getArt: (file) => { asked.push(file); return null; },
  artLoaded: () => false, OBJECT_TYPES: {}, drawCrosshair: nothing, drawCharacter: nothing, lerp: (a, b, t) => a + (b - a) * t, noStroke: nothing, fill: nothing, rect: nothing, background: nothing,
  constrain: (v, low, high) => Math.min(high, Math.max(low, v)),
  Input: { focused: false, mouse: { x: null, y: null }, wasPressed: () => false, mouseHeld: () => false },
});
const { TITLE, TitleScreen, Input, UI } = game;

TitleScreen.loadArt();
assert(asked.length >= 11, 'it loads its pictures');
for (const file of asked) assert(fs.existsSync(`${ASSETS}../../${file}`), `${file} is there`);

const [first, last] = [TITLE.buttons[0], TITLE.buttons.at(-1)];
assert.strictEqual(first.x, 480 - last.x - last.w, 'as much room left of the buttons as right');
TITLE.buttons.slice(1).forEach((b, i) => assert(b.x > TITLE.buttons[i].x + TITLE.buttons[i].w, "the buttons don't touch"));
for (const { word, w } of [...TITLE.buttons, TITLE.click]) {
  const art = readPng(`${ASSETS}title/word-${word}.png`);
  assert(art.w + 16 <= w, `"${word}" fits on its button`);
  // a half px off would be blurry
  assert.strictEqual((w - art.w) % 2, 0, `"${word}" goes in the middle on a whole px`);
}

const run = (seconds) => {
  for (let t = 0; t < seconds && TitleScreen.active; t += 1 / 60) TitleScreen.frame(1 / 60);
};
TitleScreen.open();
assert(!UI.elements.includes('the hotbar'), "the game's ui is put away");
run(1);
assert(TitleScreen.clickMe.visible && TitleScreen.buttons.every((b) => !b.visible), 'only Click to play till it\'s clicked');
Input.focused = true;
run(0.1);
assert(!TitleScreen.clickMe.visible && TitleScreen.buttons.every((b) => b.visible), 'then the buttons');
const { left, right, top, bottom } = TITLE.field;
let walked = 0;
for (let i = 0; i < 60; i++) {
  run(1);
  for (const c of TitleScreen.squimbles) {
    assert(c.x >= left && c.x <= right && c.y >= top && c.y <= bottom, 'they stay in the field');
    if (c.to) walked++;
  }
}
assert(walked > 20 && walked < 60 * TITLE.squimbles - 20, 'they walk some of the time and stand about the rest');
TitleScreen.buttons[0].click();
// the face is as wide in every row, and the same both sides like a squimble's
const { TITLE_HEAD } = game;
for (const row of TITLE_HEAD) assert(row.length === 22 && row === [...row].reverse().join(''), `"${row}" is 22 px and even`);
// how much of the screen's dark, the head's px at 0, 10 and big enough that none of it's on screen
const dark = (px, face) => {
  let area = 0;
  game.rect = (x, y, w, h) => { area += w * h; };
  TitleScreen.drawHead(480, 270, px, face);
  game.rect = nothing;
  return area;
};
assert.strictEqual(dark(0, true), 960 * 540, 'it shuts all the way to black, once over');
assert.strictEqual(dark(160, true), 0, 'and starts off with none of it on screen');
assert.strictEqual(dark(10, true) - dark(10, false), 8 * 100, 'the face is its two eyes and mouth');
run(5);
assert(!TitleScreen.active && UI.elements === gameUi, 'Play goes to the game, with its ui back');
