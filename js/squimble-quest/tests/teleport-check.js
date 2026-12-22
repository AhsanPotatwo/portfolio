// checks a teleporter (teleport.js): where the player's chunks are through it, that it changes map once in
// the middle, that they're all back at the end, and that the sounds go with it. run it with
// node js/squimble-quest/tests/teleport-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const maps = [0, 1].map((i) => ({ objects: [], warp: () => ({ col: 9, row: i }), objectsAt: () => [{ type: 'pad', col: 8, row: 0 }] }));
const sounds = [];
const game = load(['config.js', 'teleport.js'], {
  constrain: (v, low, high) => Math.min(high, Math.max(low, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  hexToRgb: (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  feetBelowCentre: () => 20,
  OBJECT_TYPES: { pad: { width: 2, height: 2 } },
  playSound: (name) => { sounds.push(name); },
  gameCamera: { snap() {} },
  worldMap: maps[0],
});
const { Teleport, TELEPORT, BOX_SQUASH, BOX_LAUNCH, BOX_THUD, TELEPORT_TUNE, TELEPORT_PACKING, TILE, ART_SCALE, chunkAt } = game;
let trips = 0;
let made;
game.Warps = { go: () => { trips++; game.worldMap = maps[1]; } };

// a block of a person, in place of reading a picture
const atoms = [];
for (let x = -14; x < 14; x += ART_SCALE) for (let y = -50; y < 4; y += ART_SCALE) atoms.push({ x: x + 1, y: y + 2, rgb: y < -44 ? [40, 20, 10] : [200, 150, 100] });
Teleport.takeApart = (n) => { game.cutUp(n, atoms); made = n; };
const kicks = [];
const player = { x: 8.2 * TILE, y: 10, settings: {}, stopDrawing() {}, placeAt() {}, camera: { kick: (angle, px) => kicks.push(px) } };
const warp = { col: 8, row: 0, to: 'there', toWarp: 'back' };
assert(game.onPad(player, warp, maps[0]), 'standing on the edge of the pad counts');
assert(!game.onPad({ ...player, x: 7.9 * TILE }, warp, maps[0]), 'standing beside it does not');

// the lists of drawings and notes are as long as the times they're for
assert.strictEqual(BOX_SQUASH.length, TELEPORT.fire - TELEPORT.squash);
assert(BOX_LAUNCH.length <= TELEPORT.end - TELEPORT.fire, 'the box is gone before the map changes');
assert.strictEqual(TELEPORT_TUNE.length, TELEPORT.scan);
assert.strictEqual(TELEPORT_PACKING.length, TELEPORT.packed - TELEPORT.pack - TELEPORT.tuck);

Teleport.start(warp, player);
let last = -Infinity;
let was = player.x;
let free = 0;
let frames = 0;
for (; Teleport.now; frames++) {
  assert(frames < 600, 'it ends');
  const n = Teleport.now;
  if (n.way > 0 && n.box) {
    assert(game.hoopLine(n) >= last, 'the hoop only comes down');
    last = game.hoopLine(n);
  }
  if (n.way > 0) assert(Math.abs(player.x - was) < 4, 'slid to the middle, not jolted');
  was = player.x;
  Teleport.update(1 / 60);
  if (!Teleport.busy()) free ||= frames / 60;
  // they can walk off as soon as they're back, and it doesn't pull them about
  if (!Teleport.busy() && Teleport.now) player.x += 1;
}
assert.strictEqual(trips, 1, 'changes map once');
assert(free > 3 && free < 5, `not a rush or a nuisance (${free} s)`);
assert(player.x > 9 * TILE, 'let go before the hoop is down');
assert.strictEqual(player.y + 20, TILE - TELEPORT.ringUp, 'with their feet on the pad');
const times = (name) => sounds.filter((sound) => sound === name).length;
for (const name of ['hum', 'launch']) assert.strictEqual(times(`teleport-${name}`), 1, name);
assert.strictEqual(times('teleport-knock'), TELEPORT_PACKING.length);
assert(times('teleport-pop') > TELEPORT.scan, 'a pop a notch, both ways');
assert.strictEqual(times('teleport-thud'), 2, 'lands, and bounces');
assert.strictEqual(sounds.at(-1), 'teleport-clamp');
assert.strictEqual(kicks.length, 3);
// a slow frame doesn't lose any
sounds.length = 0;
game.worldMap = maps[0];
Teleport.start(warp, player);
Teleport.update(1);
assert.strictEqual(times('teleport-pop'), TELEPORT.fps - TELEPORT.lock + 1);

// every pixel's in one chunk, and every chunk's theirs, then in its lane, then in the box
assert.strictEqual(made.chunks.reduce((sum, c) => sum + c.atoms.length, 0), atoms.length);
for (const c of made.chunks) {
  // exactly what the notch takes off, so nothing's drawn twice or missing
  const line = (drawn) => game.hoopLine({ ...made, drawn });
  for (const a of c.atoms) assert(a.row * ART_SCALE < line(c.off) && a.row * ART_SCALE > line(c.off - 1), 'cut on the notch');
  assert.strictEqual(chunkAt(c, c.off - 0.001), null, 'still part of them before the hoop');
  assert.strictEqual(chunkAt(c, TELEPORT.packed), null, 'in the box once it is packed');
  let before = c;
  for (let t = c.off; t < c.pack + TELEPORT.tuck; t += 1 / 20) {
    const now = chunkAt(c, t);
    assert(Math.hypot(now.x - before.x, now.y - before.y) < 6, `no jump at ${t}`);
    before = now;
  }
}
// its edge is their darkest colour. nothing there at all is still a box
assert.strictEqual(made.box.edge, 'rgb(40,20,10)');
assert(game.packBox([]).front.flat().every(Boolean));

// everything it draws is whole art px on the pad's grid, in a real colour. the pad's middle is on a row's middle
const pad = game.padMiddle(warp, maps[0]);
const view = { left: 0, right: 960, top: -200, bottom: 340 };
const context = { fillStyle: '#000', fillRect(x, y, w, h) {
  for (const v of [x - pad.x, y - pad.y - ART_SCALE / 2, w, h]) assert(Number.isInteger(v / ART_SCALE), `off the grid: ${[x, y, w, h]}`);
  assert(w > 0 && h > 0, 'something to fill');
  assert(this.fillStyle, 'a colour to fill it with');
} };
Object.assign(game, { drawingContext: context, noStroke() {}, fill() {}, TITLE: { dark: '#000' } });
for (const way of [1, -1]) {
  for (let age = 0; age < 60; age += 0.25) {
    const n = { ...made, player, pad, way, age, free: false };
    [n.t, n.drawn] = [game.timeAt(n, age), game.timeAt(n, Math.floor(age))];
    if (n.t > TELEPORT.end || n.drawn <= -TELEPORT.lock && way < 0) break;
    Teleport.now = n;
    Teleport.drawFar(player);
    Teleport.draw(view);
    assert(Teleport.lights()[0].rgb.every((v) => v >= 0), 'a light');
  }
}
