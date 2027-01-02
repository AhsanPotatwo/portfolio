// checks guns (guns.js): each gun file makes a gun, a laser bolt flies level and fizzles out at its reach
// leaving nothing, a paintball drops all the way and splats on the floor, a shot into a wall stops at it
// and marks only the wall, one into water marks nothing, and what each does to whoever it hits (a
// laser never bleeds or knocks back, paint sticks to them, a bullet bleeds). a splat on someone is
// never a little plus (it reads as a sparkle). a shot leaves from the muzzle, and muzzle flashes are
// even round their middle. the water gun's stream (watergun.js) lands where it's aimed, and walking about never kinks it.
// the elixir pistol's (elixirgun.js) heals who it hits, as much at any frame rate, and who stands where it landed, till water
// washes it off. in a liquid what comes out of a gun goes down with it, whatever the gun.
// run it with node js/squimble-quest/tests/gun-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset } = require('./load');

// what the shots paint (the scorch picture, fire.js) and burst (particles.js)
// what millis() says
const clock = { now: 0 };
const painted = [];
const washed = [];
const bursts = [];
// and how high up each was
const heights = [];
const plops = [];
const water = { speed: 1, liquid: true, sink: 0.4 };
// cars driving round the map (SoundBlocks.carried(), soundblocks.js)
const cars = [];
const OBJECT_TYPES = { car: { solid: true, width: 2, height: 1 } };
const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {}, OBJECT_TYPES, SoundBlocks: { carried: () => cars },
  TILE_TYPES: { floor: { speed: 1 }, wall: { solid: true }, water },
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
  constrain: (v, lo, hi) => Math.min(hi, Math.max(lo, v)), radians: (d) => (d * Math.PI) / 180,
  millis: () => clock.now, hexToRgb: (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)),
  document: { createElement: () => ({}) },
  Particles: { burst: (effect, x, y, { height = 0 } = {}) => { bursts.push(effect); heights.push(height); } },
  Surface: { plop: (tile, x, y) => plops.push({ x, y }), ringAt: () => {} },
  Fires: { scorchLayer: () => ({ ctx: { fillRect: (x, y) => painted.push([x, y]), clearRect: (x, y) => washed.push([x, y]) } }), douse: () => false },
}, ['tilemap.js', 'plants.js', 'goo.js', 'guns.js', 'watergun.js', 'elixirgun.js']);
const { Bullet, Character, PLAYER, TileMap, TILE, ART_SCALE, GUNS, makeWeapon, isGun, weaponFacts, splatPixels } = game;
const guns = Object.fromEntries(['laser-gun', 'scrap-pistol', 'paintball-gun', 'water-gun', 'elixir-pistol'].map((name) => [name, makeWeapon(asset(`items/${name}.json`).weapon, name)]));
for (const [name, weapon] of Object.entries(guns)) {
  assert(isGun(weapon) && GUNS[weapon.attack], `${name} is a gun`);
  assert(weaponFacts(weapon).notes.length > 0, `${name}'s card says what it does`);
}

// 20 x 4: floor, a wall down column 12, water from column 14
const map = new TileMap(0, 0, 20, 4, 'floor');
for (let row = 0; row < 4; row++) {
  map.tiles[map.index(12, row)] = 'wall';
  for (let col = 14; col < 20; col++) map.tiles[map.index(col, row)] = 'water';
}
const shooter = (x) => Object.assign(new Character(x, 2 * TILE, PLAYER), { targets: () => [] });
const world = { map, characters: [], arrows: [] };
// flies it till it's gone, the heights it flew at, and how many frames that took
const fly = (shot) => {
  const heights = [];
  let frames = 0;
  while (shot.update(1 / 60, world) && frames < 1000) {
    heights.push(shot.height);
    frames++;
  }
  return { heights, frames };
};

// a bolt flies level the whole way, and at its reach it's gone with nothing left on the floor
painted.length = 0;
const bolt = new Bullet(shooter(TILE), { ...guns['laser-gun'], reach: 200 }, 0, 'laser');
const flat = fly(bolt);
assert(flat.heights.every((h) => h === bolt.startHeight), 'a bolt of light never drops');
assert(Math.abs(bolt.travelled - 200) < 1, 'and goes out at its reach');
assert.strictEqual(painted.length, 0, 'leaving no mark on the floor');

// a paintball falls the whole way and splats where it comes down
const ball = new Bullet(shooter(TILE), { ...guns['paintball-gun'], reach: 200 }, 0, 'paintball');
const lob = fly(ball);
assert(lob.heights.every((h, i) => i === 0 || h <= lob.heights[i - 1]), 'a paintball only ever drops');
assert(lob.heights[Math.floor(lob.heights.length / 2)] < ball.startHeight * 0.9, 'falling from the start, not just at the end');
assert(painted.length > 5, 'its paint lands on the floor');
assert(painted.every(([x]) => x * ART_SCALE < 12 * TILE), 'not on the wall');

// into the wall: stopped right at it and gone, its mark only on the wall
painted.length = 0;
const bullet = new Bullet(shooter(8 * TILE), guns['scrap-pistol'], 0, 'gun');
fly(bullet);
assert(bullet.done && Math.abs(bullet.x - 12 * TILE) <= ART_SCALE, `it stops at the wall (${bullet.x})`);
assert(painted.length > 0 && painted.every(([x]) => x * ART_SCALE >= 12 * TILE && x * ART_SCALE < 13 * TILE), 'its hole is on the wall');

// into a car driving across the floor between tiles: stopped at it, and it's the car that's hit
cars.push({ type: 'car', col: 6.3, row: 2.3 });
const atCar = new Bullet(shooter(TILE), guns['scrap-pistol'], 0, 'gun');
fly(atCar);
assert(atCar.done && Math.abs(atCar.x - 6.3 * TILE) <= ART_SCALE, `it stops at the car (${atCar.x})`);
assert.strictEqual(game.solidObjectAt(map, atCar.x + ART_SCALE, atCar.y), cars[0], 'its hole goes on the car');
cars.length = 0;

// over the wall's far side, into the water: a splash and nothing painted
painted.length = 0;
plops.length = 0;
const wet = new Bullet(shooter(14 * TILE), { ...guns['paintball-gun'], reach: 100 }, 0, 'paintball');
fly(wet);
assert.strictEqual(plops.length, 1, 'it splashes into water');
assert.strictEqual(painted.length, 0, 'and paints nothing there');

// what each does to whoever it hits
const struck = (name, kind) => {
  const target = Object.assign(new Character(4 * TILE, 2 * TILE, PLAYER), { hitParticles: 'blood' });
  const from = shooter(TILE);
  from.targets = () => [target];
  bursts.length = 0;
  fly(new Bullet(from, guns[name], 0, kind));
  return target;
};
const lasered = struck('laser-gun', 'laser');
assert(lasered.health < lasered.maxHealth, 'a bolt hurts');
assert(!bursts.includes('blood'), 'but burns the wound shut');
assert.strictEqual(Math.hypot(lasered.pushVelocity.x, lasered.pushVelocity.y), 0, 'and light has nothing to knock you back with');
const painted1 = struck('paintball-gun', 'paintball');
assert.strictEqual(painted1.paint?.length, 1, 'paint sticks to them');
assert(!bursts.includes('blood'), "and paint isn't blood");
struck('scrap-pistol', 'gun');
assert(bursts.includes('blood'), 'a bullet draws blood');

// water: a drop comes down right where it's aimed, near or far but no further than it reaches, and leaves nothing there
painted.length = 0;
const { Water, WATER } = game;
const gun = guns['water-gun'];
const open = { map: new TileMap(-40, -40, 80, 80, 'floor'), characters: [], arrows: [] };
const squirter = (x, aimDistance, aimAngle = 0) => Object.assign(shooter(x), { aimAngle, aimDistance, velocity: { x: 0, y: 0 } });
// holds the trigger for some frames, each(k) doing what they do before each one, and gives back every drop
const hold = (owner, frames, on, each = () => {}) => {
  const drops = [];
  for (let k = 0; k < frames; k++) {
    clock.now += 1000 / 60;
    each(k);
    Water.spray(owner, gun, on, 0);
    drops.push(owner.hose.newest);
    on.arrows = on.arrows.filter((d) => d.update(1 / 60, on));
  }
  return drops;
};
for (const far of [90, 130, 180]) {
  for (const angle of [0, 1, Math.PI / 2, 2.5, -Math.PI / 2, -0.7]) {
    const by = squirter(0, far, angle);
    const landed = hold(by, 90, { ...open, arrows: [] }).filter((d) => d.done && d.born > WATER.build);
    assert(landed.length > 20, `drops land (${landed.length})`);
    for (const d of landed) assert(Math.hypot(d.x - Math.cos(angle) * far, d.y - by.y - Math.sin(angle) * far) < 5 && d.height === 0, `aimed ${far} px off at ${angle} it lands there (${d.x}, ${d.y - by.y})`);
  }
}
const long = hold(squirter(0, 2000), 90, { ...open, arrows: [] }).filter((d) => d.done);
assert(long.every((d) => d.far <= gun.reach + 1 && d.x <= gun.reach + 60), 'no further than it reaches');
// walking about, turning every which way, the stream's one smooth line from the nozzle with no kinks in it
const walker = squirter(0, 150);
const strolled = { ...open, arrows: [] };
let sharpest = 0;
hold(walker, 240, strolled, (k) => {
  const [x, y] = [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7]][Math.floor(k / 12) % 6];
  Object.assign(walker, { velocity: { x: x * 150, y: y * 150 }, x: walker.x + (x * 150) / 60, y: walker.y + (y * 150) / 60 });
  // it droops while the pressure's building
  if (k < 36) return;
  const line = strolled.arrows.filter((d) => !d.done).map((d) => [d.x, d.y - d.height]);
  for (let i = 2; i < line.length; i++) {
    const turn = Math.atan2(line[i][1] - line[i - 1][1], line[i][0] - line[i - 1][0]) - Math.atan2(line[i - 1][1] - line[i - 2][1], line[i - 1][0] - line[i - 2][0]);
    sharpest = Math.max(sharpest, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))));
  }
});
assert(sharpest < 0.2, `walking never kinks the stream (${sharpest.toFixed(2)} radians between drops)`);
// swung round, it whips round the short way and ends up where it's aimed
const swinger = squirter(0, 150, 3);
const swung = hold(swinger, 90, { ...open, arrows: [] }, (k) => { if (k === 30) swinger.aimAngle = -3; }).slice(31);
assert(swung.every((d) => Math.cos(d.way) < -0.98), 'the short way round');
assert(Math.hypot(swung.at(-1).aim.x - Math.cos(-3) * 150, swung.at(-1).aim.y - Math.sin(-3) * 150) < 5, 'to where it is aimed now');
// sunk into a liquid, everything out of a gun goes down with it: the stream still starts at the end of the barrel where
// it's drawn, and a gun's flash and casing are as much lower as the body
const { gunBore } = game;
for (const sink of [0, 0.1, 0.28, 0.4, 0.5]) {
  for (const aimAngle of [0, 0.7, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const wader = Object.assign(squirter(0, 150, aimAngle), { sink, liquid: sink ? water : null });
    const bore = gunBore(wader, gun);
    const { nozzle } = Water.drop(wader, gun, aimAngle).hose;
    assert(Math.hypot(wader.x + nozzle.x - bore.x, wader.y + nozzle.y - nozzle.h - bore.y) < 0.01 && nozzle.h >= 1, `sunk ${sink}, aimed at ${aimAngle}, the stream starts at the barrel`);
    assert(Math.abs(bore.y - gunBore(Object.assign(squirter(0, 150, aimAngle)), gun).y - wader.sunkBy(wader.h)) < 0.01, 'which is down with the body');
  }
  for (const name of ['laser-gun', 'scrap-pistol', 'paintball-gun']) {
    const from = (sunk) => {
      heights.length = 0;
      game.fireGun(Object.assign(squirter(0, 150), { sink: sunk, liquid: sunk ? water : null }), guns[name], { ...open, arrows: [] }, 0, guns[name].attack);
      return [...heights];
    };
    const dry = from(0);
    const down = Object.assign(shooter(0), { sink }).sunkBy(PLAYER.height);
    from(sink).forEach((h, i) => assert(Math.abs(dry[i] - h - down) < 0.01, `${name}'s ${i ? 'casing' : 'flash'} goes down with it, sunk ${sink}`));
  }
}
// each drop joined to the one before, a new stream after letting go, and the pressure builds as it starts
const hose = squirter(TILE, 150);
const first = Water.drop(hose, gun, 0);
clock.now += 50;
const second = Water.drop(hose, gun, 0);
assert(!first.prev && second.prev === first, 'drops in a row are one stream');
clock.now += 1000;
const fresh = Water.drop(hose, gun, 0);
assert(!fresh.prev && fresh.hose !== first.hose, 'letting go starts a new one');
assert(first.far < 150 * 0.6, 'and it starts off short');
clock.now = 0;
assert.strictEqual(painted.length, 0, 'and marks nothing');
// a stream at a wall washes the paint off it, not the bullet hole
const { Marks } = game;
painted.length = 0;
fly(new Bullet(shooter(8 * TILE), guns['scrap-pistol'], 0, 'gun'));
const holes = painted.map((p) => p.join());
fly(new Bullet(shooter(8 * TILE), { ...guns['paintball-gun'], spread: 0 }, 0, 'paintball'));
const paintPx = new Set(painted.slice(holes.length).map((p) => p.join()));
// only what's on the wall (the paintball above left some on the floor)
const onWall = () => [...(Marks.washable.get(map) ?? [])].filter((key) => +key.split(',')[0] * ART_SCALE >= 12 * TILE).length;
const paint = onWall();
assert(paint > 5, `paint on the wall is washable (${paint} px)`);
washed.length = 0;
// swept up and down over it
hold(squirter(8 * TILE, 400), 60, { map, characters: [], arrows: [] }, () => {});
for (let k = 0; k < 60; k++) {
  const by = squirter(8 * TILE, 400, (k / 60 - 0.5) * 0.15);
  hold(by, 12, { map, characters: [], arrows: [] });
}
assert(onWall() < paint * 0.2, `a stream washes it off (${onWall()} of ${paint} px left)`);
assert(washed.every((p) => paintPx.has(p.join())), 'and only paint, never the bullet hole');
// it splashes anyone but whoever's spraying, hurting nobody, shoving them a little and washing their paint off
const friend = Object.assign(new Character(4 * TILE, 2 * TILE, PLAYER), { paint: [{ dx: 0, dy: 0, rgb: [1, 2, 3], seed: 1 }] });
const sprayer = squirter(TILE, 4 * TILE);
const splashed = { map, characters: [sprayer, friend], arrows: [] };
hold(sprayer, 60, splashed);
assert.strictEqual(friend.health, friend.maxHealth, 'water hurts nobody');
assert(friend.pushVelocity.x > 0, 'but shoves them the way it sprays');
assert.strictEqual(friend.paint, null, 'and washes their paint off');

// elixir heals them instead, as much however many frames a second there are
const { ElixirTrail, ELIXIR_TRAIL } = game;
const healer = guns['elixir-pistol'];
const healed = [30, 60, 144].map((fps) => {
  const hurt = Object.assign(new Character(4 * TILE, 2 * TILE, PLAYER), { health: 10 });
  const from = squirter(TILE, 4 * TILE);
  const world = { map, characters: [from, hurt], arrows: [] };
  for (let k = 0; k < fps * 2; k++) {
    clock.now += 1000 / fps;
    Water.spray(from, healer, world, 0);
    world.arrows = world.arrows.filter((a) => a.update(1 / fps, world));
  }
  return hurt.health - 10;
});
assert(Math.min(...healed) > healer.heal * 1.4 && Math.max(...healed) < healer.heal * 2.01, `2 s of it heals nearly 2 s' worth at 30, 60 and 144 fps (${healed})`);
// and leaves some on the floor that heals whoever's in it, until it dries up or it's washed off
const stood = new Character(2 * TILE, 2 * TILE, PLAYER);
const soles = stood.feetBox();
const spill = () => {
  ElixirTrail.floor(open.map, soles.x + soles.w / 2, soles.y + soles.h / 2, 1);
  clock.now += 1000;
};
assert(!ElixirTrail.under(stood, open.map), 'bare floor heals nobody');
spill();
assert(ElixirTrail.under(stood, open.map), "elixir's under their feet where it landed");
clock.now += ELIXIR_TRAIL.dries * 1000;
assert(!ElixirTrail.under(stood, open.map), 'till it dries up');
spill();
ElixirTrail.wash(open.map, soles.x + soles.w / 2, soles.y + soles.h / 2, 30);
assert(!ElixirTrail.under(stood, open.map), 'or water washes it off');

// where it lands shows the same frame, and under() agrees
{
  const { Blooms, ELIXIR_BLOOM, Wet } = game;
  ElixirTrail.floor(open.map, soles.x + soles.w / 2, soles.y + soles.h / 2, 1);
  const chunks = [...ElixirTrail.maps.get(open.map).values()];
  assert(chunks.some((c) => c.fresh && c.starts.every((t, i) => !(c.until[i] > clock.now / 1000) || t <= clock.now / 1000)), "it's painted straight away, with nothing still to come");

  // on an object it only gets where its picture is, and washes off
  const post = { type: 'car', col: 0, row: 0 };
  ElixirTrail.bodies.set(post, { w: 10, dx: -5, dy: -20, solid: Uint8Array.from({ length: 200 }, (_, i) => (i % 10 < 5 ? 1 : 0)) });
  for (let i = 0; i < 40; i++) ElixirTrail.wall(post, 0, -20);
  const on = [];
  for (const c of ElixirTrail.maps.get(post).values()) c.until.forEach((t, i) => t && on.push(c.col * 64 + (i % 64)));
  assert(on.length > 20 && on.every((x) => x >= -5 && x < 0), 'an object only gets it on its picture');
  ElixirTrail.wash(post, 0, -20, 40);
  assert([...ElixirTrail.maps.get(post).values()].every((c) => c.until.every((t) => !t)), 'and it washes off');

  // in water it opens out, and heals there
  Blooms.clear();
  for (let i = 0; i < 400; i++) {
    clock.now += 50;
    Blooms.feed(water, 1000 + (i % 7) * 40, 1000);
  }
  assert(Blooms.at(1000, 1000) && !Blooms.at(1000, 1400), "it heals where it is and not where it isn't");
  clock.now += ELIXIR_BLOOM.lasts * 1000;
  assert(!Blooms.at(1000, 1000), "till it's gone");

  // swept over new water all the time, and back over old, every cloud thins away a little at a time: none is dropped or jumps back
  Blooms.clear();
  let before = new Map();
  let most = 0;
  for (let i = 0; i < 1200; i++) {
    clock.now += 50;
    if (i < 900) Blooms.feed(water, 1000 + ((i * 37) % 2000), 1000 + (i % 5) * 60);
    else Blooms.age(clock.now / 1000);
    for (const [b, gone] of before) assert(Blooms.list.includes(b) ? Math.abs(b.gone - gone) < 0.35 : gone > 0.65, 'a cloud in water went all at once');
    before = new Map(Blooms.list.map((b) => [b, b.gone]));
    most = Math.max(most, Blooms.list.length);
  }
  assert(most > ELIXIR_BLOOM.most && most < ELIXIR_BLOOM.most * 4, `it still keeps to a few clouds (${most})`);
  assert(!Blooms.list.length, 'and they all go in the end');
}

// every splat on someone is at least the 3 x 3 round its middle
for (let seed = 0; seed < 500; seed++) {
  const px = new Set(splatPixels(seed).map(([x, y]) => `${x},${y}`));
  for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) assert(px.has(`${dx},${dy}`), `splat ${seed} is never a plus`);
}

// a shot leaves from the muzzle the frame it's fired, and a wall the barrel's poking into stops it
const { fireGun, gunLength, gunOut, MUZZLE_FLASHES, GUN_LOOKS } = game;
const fired = { map, characters: [], arrows: [] };
const level = { ...guns['scrap-pistol'], spread: 0 };
fireGun(Object.assign(shooter(TILE), { aimAngle: 0 }), level, fired, 0, 'gun');
assert.strictEqual(fired.arrows.length, 1, 'firing makes a shot');
assert(Math.abs(fired.arrows[0].travelled - (gunOut(0) + gunLength(level))) < 0.01, `out at the muzzle straight away (${fired.arrows[0].travelled})`);
fired.arrows.length = 0;
fireGun(Object.assign(shooter(11.6 * TILE), { aimAngle: 0 }), level, fired, 0, 'gun');
assert(fired.arrows.every((shot) => shot.done && shot.x <= 12 * TILE + ART_SCALE), 'a wall right in front stops it');

// every gun's flash is two pictures, the same either side of its middle row, which its bore's on
for (const gun of Object.values(GUNS)) {
  if (!gun.flash) continue;
  assert(GUN_LOOKS[gun.look].bore, `${gun.look} says where its barrel ends`);
  for (const name of gun.flash) {
    const { rows, grip } = MUZZLE_FLASHES[name];
    assert.strictEqual(grip[1], (rows.length - 1) / 2, `${name} comes out of its middle row`);
    rows.forEach((row, i) => assert.strictEqual(row, rows[rows.length - 1 - i], `${name} is even round the middle (row ${i})`));
  }
}

// the ground gets wet by what's drawn and not by its tiles: on up to the drop across a hill's side (a solid tile), and not
// onto the rock or the ground below (cliffs.js)
{
  const { Wet } = game;
  const n = TILE / ART_SCALE;
  Object.assign(game.TILE_TYPES, { side: { solid: true, cliff: 'side' } });
  const hill = new TileMap(0, 0, 3, 1, 'floor');
  hill.tiles[1] = 'side';
  // its lawn runs 12 px across it, then a line of grass, which counts as rock, and low ground past that
  const across = (x) => (x < n + 12 ? [0, 1] : x === n + 12 ? [1, 1] : [0, 0]);
  const px = (i) => Array.from({ length: 3 * n * n }, (_, at) => across(at % (3 * n))[i]);
  game.Cliffs = { on: () => true, heights: () => ({ high: [1, NaN, 0] }), surface: () => ({ left: 0, top: 0, w: 3 * n, h: n, what: px(0), tall: px(1) }) };
  game.document = { createElement: () => ({}) };
  for (let x = 2; x < n + 12; x++) Wet.floor(hill, (x + 0.5) * ART_SCALE, (n / 2) * ART_SCALE, 1);
  const { until } = Wet.maps.get(hill).get('0,0');
  const wet = (x) => until[(n / 2) * game.WET.across * n + x] > 0;
  for (let x = 4; x < 3 * n; x++) assert.strictEqual(wet(x), x <= n + 12, `px ${x} across a hill's side is ${x <= n + 12 ? 'wet' : 'dry'}`);
  delete game.Cliffs;
  delete game.document;
}
