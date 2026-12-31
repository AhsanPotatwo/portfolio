// checks the title screen (titlescreen.js): every picture it asks for is there, the buttons
// are as big as their pictures and apart, nothing's stuck over them or the logo, it waits to be clicked, its
// stars fade and light up again, and Play gives the game its ui back, again
// after coming back to it from the pause menu. and that Test looks down to the bed and back. run it with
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
const game = load(['config.js', 'utils.js', 'falling.js', 'titlescreen.js'], {
  Button, onArtGrid: (v) => Math.round(v / 2) * 2, UI: { elements: gameUi, add(el) { this.elements.push(el); return el; }, draw: nothing, hovered: null }, VOICES: {}, hudMessage: null,
  PauseMenu: { active: false }, Music: { update: nothing }, Sound: { loops: 1, stopAll: nothing }, setPace: nothing,
  drawingContext: {}, player: { x: 100, y: 100, h: 40, can: () => false }, gameCamera: { x: 100, y: 100 }, playSound: nothing, uiSound: nothing, getArt: (art) => { asked.push(art); return null; },
  artLoaded: () => false, OBJECT_TYPES: {}, drawCrosshair: nothing, lerp: (a, b, t) => a + (b - a) * t, noStroke: nothing, fill: nothing, rect: nothing, push: nothing, translate: nothing, pop: nothing, background: nothing,
  constrain: (v, low, high) => Math.min(high, Math.max(low, v)),
  Input: { focused: false, mouse: { x: null, y: null, inside: false }, wasPressed: () => false, mouseHeld: () => false },
});
const { TITLE, TitleScreen, Input, UI } = game;

TitleScreen.loadArt();
assert(asked.length >= 11, 'it loads its pictures');
for (const art of asked) {
  const file = art.image ?? art;
  assert(fs.existsSync(`${ASSETS}../../${file}`), `${file} is there`);
  assert.strictEqual(readPng(`${ASSETS}../../${file}`).w % (art.frames ?? 1), 0, `${file} cuts into its frames`);
}

TITLE.buttons.slice(1).forEach((b, i) => assert(b.y >= TITLE.buttons[i].y + TITLE.buttonHeight, "the buttons don't touch"));
const [first, last] = [TITLE.buttons[0], TITLE.buttons.at(-1)];
for (const { name, w } of [...TITLE.buttons, TITLE.click, TITLE.test]) {
  const art = readPng(`${ASSETS}title/button-${name}.png`);
  assert.deepStrictEqual([art.w / 2, art.h], [w + TITLE.buttonRoom * 2, TITLE.buttonHeight + TITLE.buttonRoom * 2], `"${name}" is as big as its picture`);
}
// what's stuck on the ceiling is all on it, and clear of the words, the logo and each other
const logo = readPng(`${ASSETS}title/logo.png`);
const side = (480 - TITLE.click.w) / 2;
const boxes = [
  { name: 'the buttons', left: side, right: 480 - side, top: first.y, bottom: last.y + TITLE.buttonHeight },
  { name: 'the logo', left: TITLE.logo[0], right: TITLE.logo[0] + logo.w, top: TITLE.logo[1], bottom: TITLE.logo[1] + logo.h },
];
for (const [name, x, y] of TITLE.stars) {
  // without the room round it for its glow
  const art = readPng(`${ASSETS}title/${name}.png`);
  const [w, h] = [art.w / TITLE.starFrames / 2 - 12, art.h / 2 - 12];
  const box = { name: `${name} at ${x}, ${y}`, left: x - w, right: x + w, top: y - h, bottom: y + h };
  assert(box.left >= 0 && box.right <= 480 && box.top >= 0 && box.bottom <= 232, `${box.name} is on the ceiling`);
  // the side walls come in across the bottom corners, 22 px in and 44 up
  assert(Math.min(box.left, 480 - box.right) >= (box.bottom - 188) / 2, `${box.name} is clear of the side walls`);
  for (const o of boxes) assert(box.right <= o.left || box.left >= o.right || box.bottom <= o.top || box.top >= o.bottom, `${box.name} is clear of ${o.name}`);
  boxes.push(box);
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
// the stars start bright and fade to faint, and light up in the torch
const { stars } = TitleScreen;
run(60);
for (const s of stars) assert(s.lit >= s.faint && s.lit < s.faint + 0.01 && s.faint < 0.6, 'they fade to a faint glow');
Input.mouse = { x: stars[0].x * 2, y: stars[0].y * 2, inside: true };
run(1);
assert(stars[0].lit === 1 && stars[7].lit < 0.6, 'the torch lights what it shines on and nothing else');
for (const [tone, shades] of game.torchShades().entries()) {
  for (const shade of shades) assert(shade.every((v, was) => (tone ? v >= was : v === was)), 'its light only makes colours brighter');
}
// its light lies on the ceiling and the walls: as wide as it's tall by the top of the screen and flatter by the far wall,
// and it always comes up from under the screen
const { aimTorch, titleSpot, titlePx, outInSpot } = game;
const inSpot = (aim, x, y) => outInSpot(aim, x, y) < 1;
const shape = (x, y) => {
  const aim = aimTorch(x, y);
  let [wide, tall] = [0, 0];
  for (let i = -100; i <= 100; i++) {
    wide += inSpot(aim, x + i, y);
    tall += inSpot(aim, x, y + i);
  }
  return tall / wide;
};
assert(shape(240, 190) < shape(240, 60) - 0.05 && shape(240, 190) < 0.9, 'it lies flatter the further off it is');
for (let x = 0; x <= 480; x += 20) {
  for (let y = 0; y <= 270; y += 15) {
    assert(titlePx(titleSpot(x, y)).every((v, k) => Math.abs(v - [x, y][k]) < 1e-6), 'a px is somewhere in the room and back');
    const aim = aimTorch(x, y);
    assert(aim.start[1] > 290 && inSpot(aim, x, y), `it comes from under the screen, and lights what it's pointed at (${x}, ${y})`);
    // the beam's sides meet the edge of the spot, so there's no gap
    for (const p of aim.sides) assert(Math.abs(outInSpot(aim, ...p) - 1) < 0.01, `the beam meets the spot (${x}, ${y})`);
  }
}
Input.mouse = { x: stars[7].x * 2, y: stars[7].y * 2, inside: true };
run(1 / 60);
assert(TitleScreen.light.x > stars[0].x + 1 && TitleScreen.light.x < stars[7].x - 1, 'it swings after the mouse');
Input.mouse.inside = false;
run(1);
assert(TitleScreen.light.on === 0, "and goes off once the mouse has gone");
// down to the bed: the menu's out of the way, then the bubble comes, and it all goes back
{
  const { bed } = TITLE;
  const room = readPng(`${ASSETS}title/room.png`);
  assert(bed.top + room.h >= bed.down + 270, "the room goes as far down as it looks");
  // the last row of the ceiling's picture and the first of the room's are the same wall
  const back = readPng(`${ASSETS}title/back.png`);
  for (const x of [5, 30, 100, 146, 400, 475]) assert(back.rgb(x, 269).every((v, k) => Math.abs(v - room.rgb(x, 0)[k]) <= 2), `the wall carries on at ${x}`);
  assert(TitleScreen.down() === 0, 'it starts on the ceiling');
  Input.mouse.inside = true;
  TitleScreen.test.click();
  let was = 0;
  for (let t = 0; t < bed.lookDown + 0.1; t += 1 / 60) {
    TitleScreen.frame(1 / 60);
    assert(TitleScreen.down() >= was && TitleScreen.down() - was < 6, 'it goes down smoothly');
    was = TitleScreen.down();
  }
  assert(was === bed.down && TitleScreen.light.on === 0, 'all the way, with the torch off');
  assert(TitleScreen.buttons.every((b) => !b.interactive) && TitleScreen.test.interactive, 'only Test can be clicked');
  run(2);
  assert(TitleScreen.active && TitleScreen.dreaming > bed.dream.from + bed.dream.grown * bed.dream.each, "they're dreaming");
  TitleScreen.test.click();
  run(bed.lookUp + 0.6);
  assert(TitleScreen.down() === 0 && TitleScreen.dreaming === 0 && TitleScreen.buttons[0].interactive, 'and back to the menu');
  Input.mouse.inside = false;
}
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
// and back to it from the pause menu: the game shuts to black over 1.65 s, then the title opens
TitleScreen.opening = null;
TitleScreen.comeBack();
let frames = 0;
for (let quieter = 1; !TitleScreen.active && frames < 600; frames++) {
  TitleScreen.drawHole(1 / 60);
  assert(TitleScreen.active || game.Sound.loops <= quieter, 'the world only gets quieter');
  quieter = game.Sound.loops;
}
assert(Math.abs(frames / 60 - (TITLE.open + TITLE.stare + TITLE.blink + TITLE.black)) < 0.05, 'going back takes as long as going in');
assert(game.Sound.loops === 1 && TitleScreen.closing === null, 'and the world is back to full for next time');
run(0.1);
assert(TitleScreen.arriving > 0 && TitleScreen.buttonsIn() === 0 && !TitleScreen.buttons[0].interactive, "the buttons aren't there yet");
run(2);
assert(TitleScreen.arriving === null && TitleScreen.buttonsIn() === 1, 'then they are');
assert(TitleScreen.active && TitleScreen.buttons.length === TITLE.buttons.length && UI.elements.length === TITLE.buttons.length + 2, 'it opens again with one of each button');
run(0.1);
assert(TitleScreen.active && TitleScreen.at === 0 && TitleScreen.buttons[0].visible, 'and waits there, on Play');
TitleScreen.buttons[0].click();
run(5);
assert(!TitleScreen.active && UI.elements === gameUi, 'Play carries on again');
