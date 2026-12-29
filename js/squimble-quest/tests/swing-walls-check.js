// checks weapons and slashes stay out of walls (swingRoom() and heldPose() in swings.js): every bit of a
// weapon is over open floor all through a swing or jab wherever its owner's stood by a wall, it's left
// alone in the open, and a gun's pulled back from one. run it with
// node js/squimble-quest/tests/swing-walls-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, asset } = require('./load');

const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, TWO_PI: Math.PI * 2, lerp: (a, b, t) => a + (b - a) * t,
  TILE_TYPES: { floor: { speed: 1 }, wall: { speed: 1, solid: true } },
  // walls up to the ceiling (tiles.js isn't loaded)
  tileHeight: (type) => (type?.solid ? 32 : 0), wallFace: () => false, reachesCeiling: () => true,
}, ['tilemap.js', 'guns.js']);
const { Character, PLAYER, TileMap, TILE, SWING, Jab, Slam, MeleeSwing, heldPose, swingPose, swingRoom } = game;

// 12 x 12 of floor with a wall down column 8 and a block on its own at 4, 4
const map = new TileMap(0, 0, 12, 12, 'floor');
for (let i = 0; i < 12; i++) map.tiles[map.index(8, i)] = 'wall';
map.tiles[map.index(4, 4)] = 'wall';
const down = game.feetBelowCentre(PLAYER);
const solid = (x, y) => map.get(map.colAt(x), map.rowAt(y))?.solid !== undefined || !map.get(map.colAt(x), map.rowAt(y));
// with the middle of its feet at x, y
const at = (x, y) => Object.assign(new Character(x, y - down, PLAYER), { map });

const LENGTHS = { sword: 40, axe: 48, spear: 84, 'wooden-club': 54, 'wooden-bat': 54, 'frying-pan': 44 };
const spots = [[8 * TILE - 12, 200], [8 * TILE - 30, 200], [8 * TILE - 55, 100], [4 * TILE - 12, 144], [5 * TILE + 12, 144], [144, 4 * TILE - 7], [144, 5 * TILE + 7], [5 * TILE + 13, 5 * TILE + 8]];
for (const [name, length] of Object.entries(LENGTHS)) {
  const weapon = game.makeWeapon(asset(`items/${name}.json`).weapon, name);
  const jab = weapon.attack === 'jab';
  const slam = weapon.attack === 'slam';
  for (const [x, y] of spots) {
    for (let deg = 0; deg < 360; deg += 15) {
      const owner = at(x, y);
      const angle = (deg * Math.PI) / 180;
      const swing = slam ? new Slam(owner, weapon, angle) : jab ? new Jab(owner, weapon, angle) : new MeleeSwing(owner, weapon, angle, deg % 2 === 1);
      for (let t = -weapon.windup; t < 0.5; t += 1 / 60) {
        swing.time = t;
        const pose = heldPose(swing, length);
        const flat = jab ? 1 : SWING.flat;
        for (let d = 0; d <= length; d += 4) {
          const px = x + Math.cos(pose.hand) * pose.hold + Math.cos(pose.angle) * d * pose.flat;
          const py = y + (Math.sin(pose.hand) * pose.hold + Math.sin(pose.angle) * d * pose.flat) * flat;
          assert(!solid(px, py), `${name} in a wall: stood at ${x}, ${y} aiming ${deg}, ${t.toFixed(2)}s in`);
        }
      }
    }
  }
  // nothing near: not touched
  const open = at(6 * TILE - 20, 9 * TILE);
  open.map = new TileMap(-20, -20, 60, 60, 'floor');
  const swing = slam ? new Slam(open, weapon, 0) : jab ? new Jab(open, weapon, 0) : new MeleeSwing(open, weapon, 0, false);
  swing.time = 0.05;
  assert.strictEqual(swingRoom(swing), null);
  const { angle, hold } = swingPose(swing, length);
  assert(heldPose(swing, length).angle === angle && heldPose(swing, length).hold === hold, `${name} left alone in the open`);
}

// a gun's barrel stops at the wall, and it's held where it was away from one
const gun = game.makeWeapon(asset('items/laser-gun.json').weapon, 'laser-gun');
const holder = at(8 * TILE - 14, 200);
holder.aimAngle = 0;
assert(game.gunMuzzle(holder, gun).x < 8 * TILE, "a gun's barrel isn't in the wall");
holder.aimAngle = Math.PI;
assert.strictEqual(game.gunHold(holder, gun), game.gunOut(holder.aimAngle), 'held as normal aiming away');
