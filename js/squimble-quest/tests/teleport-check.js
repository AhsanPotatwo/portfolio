// checks a teleporter (teleport.js): where the player's pixels are through it, that it changes map once in
// the middle, and that they're all back at the end. run it with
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
  playSound: (name) => sounds.push(name),
  gameCamera: { snap() {} },
  worldMap: maps[0],
});
const { Teleport, TELEPORT, TILE, ART_SCALE, atomAt, timeAtom } = game;
let trips = 0;
let atoms;
game.Warps = { go: () => { trips++; game.worldMap = maps[1]; } };

// a block of a person, in place of reading a picture
Teleport.takeApart = (n) => {
  for (let x = -14; x < 14; x += ART_SCALE) for (let y = -50; y < 4; y += ART_SCALE) n.atoms.push({ x: x + 1, y: y + 1 });
  [n.top, n.bottom] = [-50, 4];
  for (const a of n.atoms) timeAtom(a, n, 13);
  atoms = n.atoms;
};
const player = { x: 8.2 * TILE, y: 10, settings: {}, stopDrawing() {}, placeAt() {} };
const warp = { col: 8, row: 0, to: 'there', toWarp: 'back' };
assert(game.onPad(player, warp, maps[0]), 'standing on the edge of the pad counts');
assert(!game.onPad({ ...player, x: 7.9 * TILE }, warp, maps[0]), 'standing beside it does not');

Teleport.start(warp, player);
let last = -Infinity;
let frames = 0;
for (; Teleport.now; frames++) {
  assert(frames < 600, 'it ends');
  const n = Teleport.now;
  if (n.way > 0 && n.atoms.length) {
    assert(game.hoopLine(n) >= last, 'the hoop only comes down');
    last = game.hoopLine(n);
  }
  Teleport.update(1 / 60);
}
assert.strictEqual(trips, 1, 'changes map once');
assert.strictEqual(player.x, 9 * TILE, 'in the middle of the pad');
assert.strictEqual(player.y + 20, TILE - TELEPORT.ringUp, 'with their feet on it');
assert.deepStrictEqual(sounds, ['teleport-out', 'teleport-in']);
assert(frames / 60 < 4, `not long enough to be a nuisance (${frames / 60} s)`);

// every pixel: still theirs, then on the track, then off the top of the screen, with no jumps on the way
for (const a of atoms) {
  assert.strictEqual(atomAt(a, a.off - 0.001), null, 'still part of them before the hoop');
  const at = atomAt(a, TELEPORT.fire);
  const r = Math.hypot(at.x, at.y);
  assert(r >= TELEPORT.track[0] - 0.01 && r <= TELEPORT.track[1] + 0.01, `on the track before it fires (${r})`);
  assert(atomAt(a, TELEPORT.end).y < -400, 'gone up the beam by the end');
  let was = a;
  for (let t = a.off; t < TELEPORT.fire; t += 1 / 240) {
    const now = atomAt(a, t);
    assert(Math.hypot(now.x - was.x, now.y - was.y) < 5, `no jump at ${t}`);
    was = now;
  }
}

// everything it draws is whole art px on the pad's grid, in flat colours. the pad's middle is on a row's middle
const pad = game.padMiddle(warp, maps[0]);
const view = { left: 0, right: 960, top: -200, bottom: 340 };
const context = { fillRect(x, y, w, h) {
  for (const v of [x - pad.x, y - pad.y - ART_SCALE / 2, w, h]) assert(Number.isInteger(v / ART_SCALE), `off the grid: ${[x, y, w, h]}`);
  assert(w > 0 && h > 0, 'something to fill');
} };
Object.assign(game, { drawingContext: context, noStroke() {}, fill() {}, TITLE: { dark: '#000' } });
for (let t = -TELEPORT.lock; t <= TELEPORT.end; t += 1 / 60) {
  Teleport.now = { player, pad, t, way: 1, atoms: t >= 0 ? atoms : [], top: -50, bottom: 4 };
  Teleport.drawFar(player);
  Teleport.draw(view);
}
