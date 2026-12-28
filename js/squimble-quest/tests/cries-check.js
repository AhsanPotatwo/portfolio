// checks the noises enemies make themselves (cries in enemies.js, Enemy.cry() in enemy.js), with the sqwomp's: yelping
// when it's hit but not every time in a flurry, wailing through the air till it lands or meets a wall, and
// muttering now and then, one at a time, without the same take coming round again straight away. run it with
// node js/squimble-quest/tests/cries-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset } = require('./load');

const nothing = () => {};
let now = 0;
const heard = [];
// each sound plays for its own length
const Sound = {
  near: 1,
  get voices() { return heard.filter((v) => v.until > now && !v.stopped); },
  volumeAt: () => Sound.near,
  stop: (voice) => { voice.stopped = true; },
};
const SOUNDS = {};
const game = loadFighting({
  Sound, SOUNDS, TWO_PI: Math.PI * 2, lerp: (a, b, t) => a + (b - a) * t, DataFiles: { register: nothing }, Drops: { spill: nothing }, ITEM_TYPES: {}, NPC_TYPES: {},
  TILE_TYPES: { floor: { speed: 1, colour: '#808080' }, wall: { speed: 1, solid: true } }, hexToRgb: () => [0, 0, 0], Particles: { burst: nothing },
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
  playSound: (name, at, key, { rate = 1, minVolume = 0 } = {}) => {
    const voice = { name, at, key, rate, minVolume, from: now, until: now + (SOUNDS[name]?.sustain ?? 100) / 1000 / rate };
    heard.push(voice);
    return voice;
  },
}, ['pathfinding.js', 'tactics.js', 'enemies.js', 'enemy.js', 'tilemap.js']);
const { Enemy, Character, PLAYER, CRIES, TileMap } = game;
TileMap.prototype.movingSolids = () => [];
game.Remains.add = nothing;
const settings = asset('enemies/sqwomp.json');
for (const name of Object.values(settings.cries).flat()) SOUNDS[name] = asset(`sounds/${name}.json`);
game.defineEnemy('sqwomp', settings);
const swung = asset('items/wooden-bat.json').weapon;
const bat = game.makeWeapon({ ...swung, ...swung.charged, charged: null }, 'bat');
const poke = game.makeWeapon({ damage: 1, knockback: 0 }, 'poke');

const cries = () => heard.filter((v) => v.key?.startsWith('cry '));
const kinds = () => cries().map((v) => v.key.slice(4));
const dt = 1 / 60;
// sqwomps stood about on a floor, and run() for `seconds`, with each(time) every frame
function scene(count, wall = null) {
  heard.length = 0;
  const map = new TileMap(-40, -40, 80, 80, 'floor');
  if (wall !== null) for (let row = -40; row < 40; row++) map.set(wall, row, 'wall');
  const player = new Character(-60, 0, PLAYER);
  const enemies = Array.from({ length: count }, (_, i) => Object.assign(new Enemy('sqwomp', 0, i * 3), { ai: null, health: 1e6, maxHealth: 1e6, mutterIn: 1e9 }));
  player.targets = () => enemies.filter((e) => !e.dead);
  const run = (seconds, each = nothing) => {
    for (let t = 0; t < seconds; t += dt) {
      now += dt;
      const alive = enemies.filter((e) => !e.dead);
      const world = { map, players: [player], enemies: alive, npcs: [], characters: [player, ...alive], arrows: [] };
      for (const e of alive) e.update(dt, world);
      each(t);
    }
  };
  const lob = (e) => game.hitWith(player, e, game.fling(e, player, bat, 0, new Set([e])), 0);
  return { player, enemies, run, lob };
}

{
  // hit ten times a second for five: some yelps, not fifty, and none of them the last few again
  const { player, enemies: [e], run } = scene(1);
  game.hitWith(player, e, poke, 0);
  assert.deepStrictEqual(kinds(), ['hurt'], 'the first hit straight away');
  let next = 0.1;
  run(5, (t) => { if (t >= next) { next += 0.1; game.hitWith(player, e, poke, 0); } });
  const yelps = cries();
  assert(yelps.length >= 4 && yelps.length <= 8, `${yelps.length} yelps`);
  yelps.forEach((v, i) => assert(!yelps.slice(Math.max(0, i - 4), i).some((was) => was.name === v.name), 'a different take'));
  assert(new Set(yelps.map((v) => v.rate)).size === yelps.length, 'at its own pitch each time');
}
{
  // a crowd hit at once isn't a choir
  const { player, enemies } = scene(8);
  for (const e of enemies) game.hitWith(player, e, poke, 0);
  assert.strictEqual(cries().length, CRIES.most.hurt);
}
{
  // wails till it lands, then stops
  const { enemies: [e], run, lob } = scene(1);
  lob(e);
  assert.deepStrictEqual(kinds(), ['launch'], 'a wail, not a yelp as well');
  const [wail] = cries();
  assert(wail.minVolume > 0.5, "and it doesn't fade away as they go");
  wail.until = Infinity;
  let landed = null;
  run(3, () => { if (e.flung && !e.flung.down) assert(!wail.stopped, 'all the way through the air'); else landed ??= wail.stopped; });
  assert.strictEqual(landed, true, 'and not after');
}
{
  // a wall knocks it out of it
  const { enemies: [e], run, lob } = scene(1, 3);
  lob(e);
  run(2);
  assert.deepStrictEqual(kinds(), ['launch', 'hurt']);
  assert(cries()[0].stopped);
}
{
  // one batted to death stops when it comes down too
  const { enemies: [e], run, lob } = scene(1);
  e.health = 1;
  lob(e);
  cries()[0].until = Infinity;
  run(3);
  assert(e.dead && cries()[0].stopped);
}
{
  // ten of them for two minutes: one at a time, with gaps between, quieter ones when there's nobody about
  for (const [kind, chasing] of [['idle', false], ['angry', true]]) {
    const { player, enemies, run } = scene(10);
    for (const e of enemies) Object.assign(e, { mutterIn: Math.random() * 10, chasing: chasing ? player : null });
    run(120);
    const all = cries();
    assert(kinds().every((k) => k === kind), `only ${kind}`);
    assert(all.length > 8 && all.length <= 24, `${all.length} ${kind} in two minutes`);
    all.forEach((v, i) => assert(!i || (v.from - all[i - 1].from > CRIES.gap[0] - 0.1 && v.name !== all[i - 1].name), 'apart, and not the same twice'));
  }
}
{
  // nothing from ones too far away to hear
  const { player, enemies: [e], lob } = scene(1);
  Sound.near = 0;
  game.hitWith(player, e, poke, 0);
  lob(e);
  assert.strictEqual(cries().length, 0);
  Sound.near = 1;
}
