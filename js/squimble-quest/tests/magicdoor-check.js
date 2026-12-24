// checks the magic door (magicdoor.js) and its room (magicroom.js): a trip changes map once and is over quickly, you go
// in head first and come out whole, the door's always shut by the end, stones come up and go down again, and every
// door in the room leads somewhere that leads back to it. run it with
// node js/squimble-quest/tests/magicdoor-check.js
// no output means it all passed
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { load } = require('./load');

const door = { type: 'magic-door', col: 0, row: 0 };
const maps = [0, 1].map(() => ({ warp: () => ({ col: 0, row: 1, cols: 2, rows: 1 }), objectsAt: (col, row) => (row === 0 ? [door] : []) }));
const sounds = [];
let painted = null;
const game = load(['config.js', 'utils.js', 'teleport.js', 'magicdoor.js', 'magicroom.js'], {
  constrain: (v, low, high) => Math.min(high, Math.max(low, v)),
  lerp: (a, b, t) => a + (b - a) * t,
  hexToRgb: (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  feetBelowCentre: () => 20,
  word: ([r, g, b]) => (0xff000000 | (b << 16) | (g << 8) | r) >>> 0,
  tileHash: (col, row) => Math.abs(col * 7919 + row * 104729),
  OBJECT_TYPES: { 'magic-door': { width: 2, height: 1 } },
  TILE_TYPES: { sky: { magic: 'sky' }, stone: { magic: 'stone' }, grass: { magic: null } },
  Editor: { active: false },
  Particles: { burst() {} },
  playSound: (name) => { sounds.push(name); },
  gameCamera: { snap() {}, pixelSnap: (v) => v },
  worldMap: maps[0],
  noStroke() {},
  fill() {},
  TITLE: { dark: '#000' },
  drawingContext: { fillRect() {}, drawImage() {} },
  lightGraphics: (width, height) => ({ width, height, canvas: {}, remove() {}, drawingContext: { createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData: (image) => { painted = new Uint32Array(image.data.buffer); } } }),
});
const { MagicDoor, MagicRoom, MAGIC_DOOR, TILE, ART_SCALE, slurped, rockUnder } = game;

// a person 14 by 24, in place of reading a picture
const people = [];
for (let x = -14; x < 14; x += ART_SCALE) for (let y = -24; y < 24; y += ART_SCALE) people.push({ x: x + 1, y: y + 1, rgb: [200, 150, 100] });
const player = { x: TILE, y: TILE * 1.6, h: 48, dead: false, settings: {}, stopDrawing() {}, placeAt() {}, camera: { kick() {} } };
people.corner = { x: player.x, y: player.y };
game.playersPixels = () => people;
let trips = 0;
game.Warps = { go: () => { trips++; game.worldMap = maps[1]; } };
const warp = { col: 0, row: 1, cols: 2, rows: 1, to: 'there', toWarp: 'back' };
const inked = () => painted.reduce((sum, px) => sum + (px ? 1 : 0), 0);

MagicDoor.start(warp, player);
assert.strictEqual(MagicDoor.now.door, door, 'finds the door above the warp');
let was = 0;
let frames = 0;
let free = 0;
for (; MagicDoor.now; frames++) {
  assert(frames < 600, 'it ends');
  const n = MagicDoor.now;
  const s = slurped(n);
  if (n.way > 0) assert(s >= was, 'always further in');
  else if (n.age) assert(s <= was, 'always further out');
  was = n.way > 0 && n.age + 1 / 60 >= MAGIC_DOOR.in.end ? 1 : s;
  if (s > 0 && s < 1) {
    MagicDoor.paint(n, s);
    if (s < 0.95) assert(inked() > 0, `something of them to see at ${s}`);
  }
  if (s > 0 && s < 1) assert(MagicDoor.frame(door) > MAGIC_DOOR.awake && MagicDoor.frame(door) <= MAGIC_DOOR.open, `never through a shut door (${n.way}, ${n.age})`);
  MagicDoor.draw({ left: -480, right: 480, top: -270, bottom: 270 });
  assert(MagicDoor.lights().every((l) => l.rgb.every((v) => v >= 0 && v < 4)), 'a light');
  MagicDoor.update(1 / 60);
  if (!MagicDoor.busy()) free ||= frames / 60;
}
assert.strictEqual(trips, 1, 'changes map once');
assert(free > 1.5 && free < 3.2, `short (${free} s)`);
assert.strictEqual(MagicDoor.frame(door), undefined, 'and it is back to its own picture');
for (const name of ['magic-slurp', 'magic-pop']) assert.strictEqual(sounds.filter((s) => s === name).length, 1, name);

// head first: part way in, the top row's nearer the door than the bottom one
game.worldMap = maps[0];
MagicDoor.start(warp, player);
MagicDoor.now.age = lerpTo(0.4);
MagicDoor.paint(MagicDoor.now, slurped(MagicDoor.now));
const size = MAGIC_DOOR.paper;
const widths = Array.from({ length: size }, (_, y) => painted.subarray(y * size, (y + 1) * size).reduce((sum, px) => sum + (px ? 1 : 0), 0)).filter(Boolean);
assert(widths[0] < widths.at(-1), 'thin at the top, whole at the feet');
// pressing E again while it's still open doesn't slam it first
MagicDoor.now = { ...MagicDoor.now, way: -1, age: 1, free: true };
MagicDoor.start(warp, player);
assert(MagicDoor.frame(door) > MAGIC_DOOR.awake, 'still open');
// dying or being sent off lets go
game.worldMap = maps[1];
MagicDoor.update(1 / 60);
assert.strictEqual(MagicDoor.now, null);

// the rock under an island: down at one end, up at the other, and its pieces join
assert.deepStrictEqual(Array.from(rockUnder(0, 5, 0, false, false), (p) => p.frame), [0, 1, 2, 4, 5]);
assert.strictEqual(rockUnder(0, 1, 0, false, false)[0].frame, 7);

// a path of stones: up under you, down once you've gone, a note each
const tiles = ['grass', 'stone', 'stone', 'stone', 'stone', 'stone', 'stone', 'stone', 'stone'];
const map = { left: 0, top: 0, cols: tiles.length, rows: 2, spawn: { x: 16, y: 16 }, get: (col, row) => (row === 0 && tiles[col] ? { name: tiles[col] } : row === 1 ? { name: 'sky' } : null), colAt: (x) => Math.floor(x / TILE), rowAt: (y) => Math.floor(y / TILE) };
const walker = { x: 16, y: -4 };
const wait = (s) => { for (let t = 0; t < s; t += 1 / 60) MagicRoom.update(1 / 60, map, walker); };
sounds.length = 0;
wait(1);
const { stones } = MagicRoom.here;
assert(stones[0].down < 0.05 && stones[7].down > 0.95, 'only the near ones are up');
for (walker.x = 16; walker.x < 8.5 * TILE; walker.x += 3) wait(1 / 60);
wait(1);
assert(stones[0].down > 0.95 && stones[7].down < 0.05, 'and they go back down');
assert.strictEqual(sounds.length, 8, 'a note each');

// the real room: every door out of it leads back to the same door
const folder = path.join(__dirname, '../../../assets/squimble-quest/maps');
const read = (name) => JSON.parse(fs.readFileSync(path.join(folder, `${name}.json`), 'utf8'));
const room = read('magic-room');
assert(room.warps.length >= 6);
for (const out of room.warps) {
  const back = read(out.to).warps.find((w) => w.name === out.toWarp);
  assert(back, `${out.name} goes to a warp that is there`);
  assert.deepStrictEqual([back.to, back.toWarp], ['magic-room', out.name], `and back from ${out.to}`);
}

// the age going in when s of them has gone
function lerpTo(s) {
  return MAGIC_DOOR.in.pull + (MAGIC_DOOR.in.gone - MAGIC_DOOR.in.pull) * s;
}
