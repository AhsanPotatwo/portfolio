// checks guns (guns.js): each gun file makes a gun, a laser bolt flies level and fizzles out at its reach
// leaving nothing, a paintball drops all the way and splats on the floor, a shot into a wall stops at it
// and marks only the wall, one into water marks nothing, and what each does to whoever it hits (a
// laser never bleeds or knocks back, paint sticks to them, a bullet bleeds). a splat on someone is
// never a little plus (it reads as a sparkle). a shot leaves from the muzzle, and muzzle flashes are
// even round their middle. run it with node js/squimble-quest/tests/gun-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset } = require('./load');

// what the shots paint (the scorch picture, fire.js) and burst (particles.js)
// what millis() says
const clock = { now: 0 };
const painted = [];
const washed = [];
const bursts = [];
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
  Particles: { burst: (effect) => bursts.push(effect) },
  Surface: { plop: (tile, x, y) => plops.push({ x, y }), ringAt: () => {} },
  Fires: { scorchLayer: () => ({ ctx: { fillRect: (x, y) => painted.push([x, y]), clearRect: (x, y) => washed.push([x, y]) } }), douse: () => false },
}, ['tilemap.js', 'plants.js', 'goo.js', 'guns.js']);
const { Bullet, Character, PLAYER, TileMap, TILE, ART_SCALE, GUNS, makeWeapon, isGun, weaponFacts, splatPixels } = game;
const guns = Object.fromEntries(['laser-gun', 'scrap-pistol', 'paintball-gun', 'water-gun'].map((name) => [name, makeWeapon(asset(`items/${name}.json`).weapon, name)]));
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

// water: a drop arcs down to the floor and leaves nothing there
painted.length = 0;
const drop = new Bullet(shooter(TILE), guns['water-gun'], 0, 'water');
const arc = fly(drop);
assert(arc.heights.every((h, i) => h <= drop.startHeight && (i === 0 || h <= arc.heights[i - 1])), 'a drop is flung out level and only droops');
assert(arc.heights.at(-1) < drop.startHeight * 0.3, 'down to the floor at its reach');
// a stream: each drop joined to the one before, a new one after letting go
const { Water } = game;
const hose = Object.assign(shooter(TILE), { aimAngle: 0 });
const first = Water.drop(hose, guns['water-gun'], 0);
clock.now += 100;
const second = Water.drop(hose, guns['water-gun'], 0);
assert(!first.prev && second.prev === first, 'drops in a row are one stream');
assert(first.weapon.arrowSpeed < second.weapon.arrowSpeed * 0.9, 'the pressure builds as it starts');
clock.now += 1000;
assert(!Water.drop(hose, guns['water-gun'], 0).prev, 'letting go starts a new one');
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
for (let k = 0; k < 60; k++) fly(new Bullet(shooter(8 * TILE), guns['water-gun'], (k / 60 - 0.5) * 0.15, 'water'));
assert(onWall() < paint * 0.2, `a stream washes it off (${onWall()} of ${paint} px left)`);
assert(washed.every((p) => paintPx.has(p.join())), 'and only paint, never the bullet hole');
// it splashes anyone but whoever's spraying, hurting nobody, shoving them a little and washing their paint off
const friend = Object.assign(new Character(4 * TILE, 2 * TILE, PLAYER), { paint: [{ dx: 0, dy: 0, rgb: [1, 2, 3], seed: 1 }] });
const sprayer = shooter(TILE);
const splashed = { map, characters: [sprayer, friend], arrows: [] };
for (let k = 0; k < 40; k++) {
  const d = new Bullet(sprayer, guns['water-gun'], 0, 'water');
  while (d.update(1 / 60, splashed));
}
assert.strictEqual(friend.health, friend.maxHealth, 'water hurts nobody');
assert(friend.pushVelocity.x > 0, 'but shoves them the way it sprays');
assert.strictEqual(friend.paint, null, 'and washes their paint off');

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
