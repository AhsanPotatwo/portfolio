// checks a teleporter (teleport.js): that it changes map once in the middle, that the sounds go with it, that
// every pixel of the player's either on them or in the air and never jumps, and that it all lands on the
// picture. run it with
// node js/squimble-quest/tests/teleport-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const maps = [0, 1].map((i) => ({ objects: [], warp: () => ({ col: 9, row: i, cols: 1, rows: 1 }), objectsAt: () => [{ type: 'pad', col: 8, row: 0 }] }));
const sounds = [];
const printed = [];
const game = load(['config.js', 'art.js', 'teleport.js'], {
  constrain: (v, low, high) => Math.min(high, Math.max(low, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  hexToRgb: (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  feetBelowCentre: () => 20,
  OBJECT_TYPES: { pad: { width: 2, height: 2 } },
  Falling: { through: (name, then) => then() },
  playSound: (name) => { sounds.push(name); },
  gameCamera: { snap() {} },
  worldMap: maps[0],
  noStroke() {},
  fill() {},
  TITLE: { dark: '#000' },
  drawingContext: { fillRect() {}, drawImage: (picture, x, y, w, h) => { printed.push([x, y, w, h]); } },
  lightGraphics: (width, height) => ({ width, height, canvas: {}, remove() {}, drawingContext: { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} } }),
});
const { Teleport, TeleportPaper, TELEPORT, TELEPORT_TUNE, TELEPORT_TYING, TELEPORT_KNOTS, TILE, ART_SCALE, bitAt, netAt, firstWhole } = game;
let trips = 0;
let made;
game.Warps = { go: () => { trips++; game.worldMap = maps[1]; } };

// a block of a person, in place of reading a picture
const atoms = [];
for (let x = -14; x < 14; x += ART_SCALE) for (let y = -50; y < 4; y += ART_SCALE) atoms.push({ x: x + 1, y: y + 2, rgb: y < -44 ? [40, 20, 10] : [200, 150, 100] });
Teleport.takeApart = (n) => { n.readAt = { x: n.player.x, y: n.player.y }; game.cutUp(n, atoms); made = n; };
const kicks = [];
const player = { x: 8.2 * TILE, y: 10, settings: {}, stopDrawing() {}, placeAt() {}, camera: { kick: (angle, px) => kicks.push(px) } };
const warp = { col: 8, row: 0, cols: 1, rows: 1, to: 'there', toWarp: 'back' };
assert(game.onPad(player, warp, maps[0]), 'standing on the edge of the pad counts');
assert(!game.onPad({ ...player, x: 7.9 * TILE }, warp, maps[0]), 'standing beside it does not');

// a whole trip, drawn
const view = { left: 0, right: 960, top: -200, bottom: 340 };
const lit = () => TeleportPaper.words.reduce((sum, word) => sum + (word ? 1 : 0), 0);
Teleport.start(warp, player);
let was = player.x;
let free = 0;
let frames = 0;
for (; Teleport.now; frames++) {
  assert(frames < 600, 'it ends');
  const n = Teleport.now;
  Teleport.draw(view);
  if (n.t > 0 && n.t < TELEPORT.fire) assert(lit() > atoms.length, `something to see at ${n.t}`);
  assert(Teleport.lights()[0].rgb.every((v) => v >= 0 && v < 4), 'a light');
  if (n.way > 0) assert(Math.abs(player.x - was) < 4, 'slid to the middle, not jolted');
  was = player.x;
  Teleport.update(1 / 60);
  if (!Teleport.busy()) free ||= frames / 60;
  // they can walk off as soon as they're back, and it doesn't pull them about
  if (!Teleport.busy() && Teleport.now) player.x += 1;
}
assert.strictEqual(trips, 1, 'changes map once');
assert(free > 3 && free < 6, `not a rush or a nuisance (${free} s)`);
assert(player.x > 9 * TILE, 'let go before the beam is off');
assert.strictEqual(player.y + 20, TILE - TELEPORT.ringUp, 'with their feet on the pad');
const pad = game.padMiddle(warp, maps[0]);
for (const [x, y, w, h] of printed) for (const v of [x - pad.x, y - pad.y - ART_SCALE / 2, w, h]) assert(Number.isInteger(v / ART_SCALE), 'on the art grid');
const times = (name) => sounds.filter((sound) => sound === `teleport-${name}`).length;
for (const name of ['hum', 'launch', 'thud']) assert.strictEqual(times(name), 1, name);
assert.strictEqual(times('knock'), TELEPORT_TYING.length);
assert.strictEqual(times('pop'), TELEPORT_TUNE.length * 2, 'the tune, both ways');
assert.strictEqual(sounds.at(-1), 'teleport-clamp');
assert.strictEqual(kicks.length, 3);
// a slow frame doesn't lose any
sounds.length = 0;
game.worldMap = maps[0];
Teleport.start(warp, player);
Teleport.update(TELEPORT.lock + TELEPORT.scan);
assert.strictEqual(times('pop'), TELEPORT_TUNE.length);
Teleport.now = null;

// every pixel of them's cut off just as it takes off, so none's there twice or missing
assert.strictEqual(made.bits.length, atoms.length);
for (let t = 0; t <= TELEPORT.scan; t += 0.013) {
  for (const b of made.bits) assert.strictEqual(b.go > t, b.row >= firstWhole({ ...made, t }, b.col), `${b.col},${b.row} at ${t}`);
}
assert(made.bits.every((b) => b.go <= TELEPORT.scan), 'all off by the end of scan');
// and it goes from where it was to the net without jumping, till it's fired and gone off the top
const last = made.bits.map((b) => ({ x: b.col + 0.5, up: TELEPORT.lift - b.row }));
for (let t = 0; t < TELEPORT.fire; t += 1 / 60) {
  const net = netAt(t);
  made.bits.forEach((b, i) => {
    const now = bitAt(b, t, net);
    assert(Math.hypot(now.x - last[i].x, now.up - last[i].up) < 5, `no jump at ${t}`);
    last[i] = now;
  });
}
assert(Math.min(...netAt(TELEPORT.end).map(({ up }) => up)) > 270, 'gone before the map changes');
// the net's all one piece, with a way on from every knot
assert(TELEPORT_KNOTS.tiedTo.every((others) => others.length > 1));
// nobody to read is still a trip
game.cutUp(made, []);
Object.assign(made, { t: 0.5, way: 1 });
Teleport.now = made;
Teleport.draw(view);
