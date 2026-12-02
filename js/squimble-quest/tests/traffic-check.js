// checks cars (SoundBlocks.drive() and runOver() in soundblocks.js): one stops before a red light's
// crossing and goes again on green, one behind queues, a light with no crossing past it is ignored,
// the engine idles quiet and low, it honks at the player in its lane, a stopped car blocks the
// player's feet (TileMap.movingSolids()) and a moving one runs them over, throwing them off the road.
// run it with node js/squimble-quest/tests/traffic-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting } = require('./load');

let now = 0;
let frame = 0;
const honks = [];
const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {},
  millis: () => now * 1000,
  get frameCount() { return frame; },
  getArt: (setting) => setting,
  artFrame: (art, seconds) => Math.floor(seconds * art.fps) % art.frames,
  playSound: (name) => { if (name === 'horn') honks.push(now); return null; },
  Sound: { voices: [] },
  TILE_TYPES: { road: { name: 'road', speed: 1 }, 'crossing-across': { name: 'crossing-across', speed: 1 } },
  OBJECT_TYPES: {
    car: { width: 4, height: 2, solid: true },
    light: { width: 1, height: 1, stopsCars: [6, 12], image: { frames: 12, fps: 0.5 } },
  },
}, ['tilemap.js', 'soundblocks.js']);
const { SoundBlocks, TileMap, Character, PLAYER, TRAFFIC, TILE, Sound } = game;

// 60 x 8 of road, a crossing down columns 31 and 32 with a light just before it (below the lane), and
// one past it with no crossing after. cars go east along rows 2 and 3
const map = new TileMap(0, 0, 60, 8, 'road');
for (let row = 0; row < 8; row++) map.tiles[map.index(31, row)] = map.tiles[map.index(32, row)] = 'crossing-across';
map.objects.push({ type: 'light', col: 30, row: 4 }, { type: 'light', col: 33, row: 4 });
const block = (frontAt) => {
  const b = { sound: 'car', col: 20, row: 3, activate: 'loop', move: 'past', distance: 99, speed: 8, carries: 'car' };
  // its front at frontAt px: its middle 2 tiles back, which is along - 49.5 tiles from the block's
  SoundBlocks.driving.set(b, { along: frontAt - 2 * TILE - 20.5 * TILE + 49.5 * TILE, speed: 8 * TILE, honk: 0 });
  map.sounds.push(b);
  return b;
};
const front = (b) => game.carriedBox(b, game.OBJECT_TYPES.car).x + 4 * TILE;
const run = (seconds, characters = []) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    now += 1 / 60;
    frame++;
    SoundBlocks.drive(map, 1 / 60, characters);
    SoundBlocks.runOver(characters, map);
    for (const who of characters) who.update({ move: who.walkTo ?? { x: 0, y: 0 }, aim: null, attack: false }, 1 / 60, { map, characters, enemies: [], players: characters, arrows: [] });
  }
};

// red from 10 s (frame 6) to 24 s: the first stops right before the crossing, the second behind it
now = 9.9;
const first = block(10 * TILE);
const second = block(2 * TILE);
const engine = { key: first, volume: 1, rate: 1 };
Sound.voices.push(engine);
run(6);
const line = 31 * TILE - TRAFFIC.lineGap;
assert(Math.abs(front(first) - line) < 2, `the first stops at the line (${front(first)} vs ${line})`);
assert.strictEqual(SoundBlocks.driving.get(first).speed, 0);
assert(Math.abs(front(second) - (game.carriedBox(first, game.OBJECT_TYPES.car).x - TRAFFIC.gap)) < 2, 'the second queues behind it');
assert.strictEqual(engine.volume, TRAFFIC.idleVolume, 'stopped, it idles quietly');
assert.strictEqual(engine.rate, TRAFFIC.idleRate);

// a player stepping into the lane in front of the stopped one: stopped cars block their feet
const player = Object.assign(new Character(36 * TILE, 0, PLAYER), { hitParticles: null });
player.y = 2.5 * TILE - player.h / 2 + PLAYER.feetHeight / 2 + 4;
player.x = front(first) + 40;
player.walkTo = { x: -1, y: 0 };
run(1, [player]);
assert(player.feetBox().x >= front(first) - 0.01, 'a stopped car blocks the player');
assert.strictEqual(honks.length, 0, 'no honking at someone on the crossing while it\'s red');
assert.strictEqual(player.health, PLAYER.maxHealth, 'a stopped car doesn\'t hurt');

// green at 24 s: it drives off, into the player standing in the road, and throws them off it. an
// enemy beside them (no hitInvincible, like every enemy) gets hit once too, not every frame it's
// under the car (that killed a grunt outright)
player.walkTo = null;
const enemy = Object.assign(new Character(player.x, 0, { ...PLAYER, hitInvincible: 0, maxHealth: 1000 }), { hitParticles: null });
enemy.y = 3.5 * TILE - enemy.h / 2 + PLAYER.feetHeight / 2;
now = 23.9;
run(1.5, [player, enemy]);
assert(honks.length > 0, 'on green it honks at the player in its lane');
assert(player.health < PLAYER.maxHealth, 'run over');
assert(enemy.health < 1000 && 1000 - enemy.health <= TRAFFIC.hit.damage, `an enemy is run over once (lost ${1000 - enemy.health})`);
run(1, [player]);
assert(player.feetBox().y > 4 * TILE || player.feetBox().y + PLAYER.feetHeight < 2 * TILE, 'thrown out of the lane');
assert(front(first) > 34 * TILE, 'it went on past the light with no crossing after it');
assert(SoundBlocks.driving.get(first).speed > 0 && engine.volume > TRAFFIC.idleVolume);
