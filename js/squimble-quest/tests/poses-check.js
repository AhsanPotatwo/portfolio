// checks poses.js: the paws are on the handle all the way through every swing, jab, draw and shot, whichever
// way it's aimed, never further from the shoulder than an arm goes, nor up over the chin facing you. the body leans into a blow,
// walks on under it, and goes back to normal after. also that the armless sheet fits its body. run it with
// node js/squimble-quest/tests/poses-check.js
// no output means it all passed
const assert = require('assert');
const { load, FLAT_FLOOR: floor, asset, assetFolder, ASSETS, readPng } = require('./load');

// the armless sheets: the frames and directions they say, as tall as the body, and settings for every one
for (const [name, part] of assetFolder('parts')) {
  if (!part.armless) continue;
  const { image, frames, shoulders, bob } = part.armless;
  const [png, body] = [image, part.image].map((path) => readPng(`${ASSETS}../../${path}`));
  assert.strictEqual(png.w % frames, 0, `${name}'s armless sheet splits into ${frames} frames`);
  assert.strictEqual(png.h, body.h, `${name}'s armless sheet is as tall as its own`);
  assert.strictEqual(frames, part.frames + 1, `${name} has its walk and one stood with its feet apart`);
  assert.strictEqual(bob.length, frames, `${name} has a bob for every frame`);
  assert.strictEqual(shoulders.length, part.directions, `${name} has shoulders for every direction`);
  for (const colour of ['skin', 'shading', 'outline']) assert(part.recolour[colour], `${name}'s arms need a ${colour}`);
  // side on, the far paw that pokes out past their belly is off it too, or there'd be three with a weapon in both
  const [w, wide, h] = [body.w / part.frames, png.w / frames, body.h / part.directions];
  for (const row of [1, 2]) {
    for (let f = 0; f < part.frames; f++) {
      let off = 0;
      for (let y = row * h; y < (row + 1) * h; y++) {
        for (let x = 0; x < w; x++) {
          const front = x >= w / 2 === (row === 2);
          if (front && body.alpha(f * w + x, y) && !png.alpha(f * wide + (wide - w) / 2 + x, y)) off++;
        }
      }
      assert(off > 5, `${name}'s armless sheet still has its far paw on, row ${row} frame ${f}`);
    }
  }
}

const part = asset('parts/squimble-final-body.json').armless;
const game = load(['config.js', 'utils.js', 'art.js', 'weapons.js', 'swings.js', 'batting.js', 'pan.js', 'poses.js', 'guns.js', 'character.js', 'junk.js'], {
  constrain: (v, low, high) => Math.min(high, Math.max(low, v)), radians: (deg) => (deg * Math.PI) / 180, degrees: (rad) => (rad * 180) / Math.PI, lerp: (a, b, t) => a + (b - a) * t,
  TWO_PI: Math.PI * 2, PUSH_DIRECTIONS: {}, SLIPPERY_GRIP: 10, playSound: () => null, worldMap: null, millis: () => game?.now * 1000,
  lookSheet: () => ({ frames: part.frames, part }), Particles: { burst: () => {} }, Fires: {}, OBJECT_TYPES: {},
});
game.now = 0;
// turned off (config.js), so there's nothing to check
if (!game.ATTACK_POSES) return;
const { Character, PLAYER, POSE, STAND_STILL, bodyPose, weaponAt } = game;
// as long as the real ones, art px
const LONG = { sword: 21, axe: 26, spear: 42, 'wooden-bat': 27 };
game.heldPicture = (type) => ({ length: LONG[type.name] * 2 });
const settings = { ...PLAYER, hasLook: true };
const dt = 1 / 60;

function holder(name, look = true) {
  const type = { hands: 1, ...asset(`items/${name}.json`), name };
  const weapon = game.makeWeapon(type.weapon, name);
  const c = Object.assign(new Character(0, 0, { ...settings, hasLook: look }), { currentWeapon: () => weapon, heldItem: () => type });
  const world = { map: floor, characters: [c], arrows: [] };
  c.step = (angle, controls = {}) => {
    game.now += dt;
    c.update({ ...STAND_STILL, aim: { x: Math.cos(angle) * 100, y: Math.sin(angle) * 100 }, ...controls }, dt, world);
    c.artState();
  };
  return c;
}

for (const name of ['sword', 'axe', 'spear']) {
  for (let deg = 0; deg < 360; deg += 15) {
    const angle = (deg * Math.PI) / 180;
    const c = holder(name);
    let leant = 0;
    for (let f = 0; f < 220; f++) {
      c.step(angle, { attack: f < 100 });
      const pose = bodyPose(c);
      if (!pose) continue;
      const s = c.swinging();
      const { hand, along } = weaponAt(s, game.heldPicture(s.item));
      leant = Math.max(leant, Math.hypot(pose.lean.x, pose.lean.y));
      for (const [i, paw] of pose.paws.entries()) {
        if (!paw) continue;
        const where = `${name} aimed at ${deg}, frame ${f}, paw ${i}`;
        // how far along the weapon from its end the paw is, and off to the side of it
        const size = along.x ** 2 + along.y ** 2;
        const on = ((paw.x - hand.x) * along.x + (paw.y - hand.y) * along.y) / size;
        assert(on >= 0 && on < LONG[name] * 0.75, `${where} isn't on the handle (${on.toFixed(1)} along it)`);
        assert(Math.hypot(paw.x - hand.x - along.x * on, paw.y - hand.y - along.y * on) < 0.01, `${where} is beside it`);
        const reach = Math.hypot(paw.x - part.shoulders[pose.row][i] - pose.lean.x, paw.y + part.shoulderHeight - 14 - pose.lean.y);
        // it's let go of as it's put away
        const most = { 0: 13, 1: 17, 2: 17, 3: 22 }[pose.row];
        if (pose.out === 1) assert(reach < most, `${where} is ${reach.toFixed(1)} px from its shoulder`);
        if (pose.out === 1 && pose.row === 0) assert(paw.y > 0, `${where} is up by their mouth`);
      }
    }
    assert(leant >= 1, `${name} aimed at ${deg} never moves its body`);
    assert.strictEqual(bodyPose(c), null, `${name} aimed at ${deg} is put away after`);
  }
}

// a bat, clicked and held back: both paws on the handle, arms never longer than their own, always swung the same way
// round, and back in the stance by the next one (batting.js)
for (let deg = 0; deg < 360; deg += 15) {
  for (const held of [3, 70]) {
    const angle = (deg * Math.PI) / 180;
    const c = holder('wooden-bat');
    let round = -Infinity;
    for (let f = 0; f < held + 90; f++) {
      c.step(angle, { attack: f === 0, charge: f < held });
      const pose = bodyPose(c);
      const s = c.swinging();
      if (!pose || pose.out < 1) continue;
      const where = `bat aimed at ${deg}, held ${held}, frame ${f}`;
      assert.strictEqual(s.backhand, c.facing.x >= 0, `${where} is swung the wrong way round`);
      if (c.swing && !s.windingUp) {
        const off = game.swingWay(s) * game.swingPose(s).off;
        assert(off >= round, `${where} goes back on itself`);
        round = off;
      }
      // out of sight in front of them
      if (pose.chest === 3) continue;
      for (const [i, paw] of pose.paws.entries()) {
        const reach = Math.hypot(paw.x - part.shoulders[pose.chest][i] - pose.lean.x, paw.y + part.shoulderHeight - 14 - game.BATTING.shoulder - pose.lean.y);
        assert(reach < game.BATTING.arm + 1, `${where}, paw ${i} is ${reach.toFixed(1)} px from its shoulder`);
      }
    }
    assert(round > 1, `bat aimed at ${deg} never gets round`);
    assert.strictEqual(bodyPose(c), null, `bat aimed at ${deg} is put away after`);
  }
}

// both paws for an item with hands 2, one for the rest
const paws = (name) => {
  const c = holder(name);
  c.step(0, { attack: true });
  return bodyPose(c).paws.filter(Boolean).length;
};
assert.deepStrictEqual(['sword', 'axe', 'spear'].map(paws), [1, 2, 2]);

// facing you, a sword's never held backwards, across their face or dangling: it's cut down from beside their head on the
// side its arm's on, across them, and back up, then thrust straight out. and an axe swung out to the
// side has its paws apart on the handle, the one on that side nearer its head
for (const name of ['sword', 'axe']) {
  const c = holder(name);
  // which of these the blade was seen in, in order
  const seen = [];
  for (let f = 0; f < 120; f++) {
    c.step(Math.PI / 2, { attack: f < 50 });
    const pose = bodyPose(c);
    if (!pose || pose.out < 1) continue;
    const { along, grips } = weaponAt(c.swinging(), game.heldPicture(c.swinging().item));
    const size = Math.hypot(along.x, along.y);
    if (name === 'sword') {
      const [paw] = pose.paws;
      if (along.y < 0) assert(paw.x < -9 && along.x < 0, `sword frame ${f}: it's up across their face`);
      else assert(along.y / size > 0.4, `sword frame ${f}: it isn't pointing down`);
      const is = along.y < 0 ? 'high' : along.x / size > 0.7 ? 'low' : c.swinging() instanceof game.Jab ? 'jab' : 'through';
      if (seen.at(-1) !== is) seen.push(is);
    } else if (Math.abs(along.x) / size > 0.7) {
      assert((grips[1] - grips[0]) * Math.sign(along.x) > 6, `axe frame ${f}: its paws are together`);
    }
  }
  if (name === 'sword') assert.deepStrictEqual(seen.filter((is) => is !== 'through'), ['high', 'low', 'high', 'jab'], 'down across, back up, then a thrust');
}

// from here on it's how the arms move that's checked, not the held drawings of it that are shown (BEAT in swings.js)
const beat = { ...game.BEAT };
Object.assign(game.BEAT, { slow: 1e4, quick: 1e4 });

// the bow: raised and pushed out as the string's pulled in to the chin, the elbow going back in line with the
// arrow, and still out just after the shot
const archer = holder('bow');
archer.step(0, { attack: true, charge: true });
const first = bodyPose(archer).paws.map((paw) => paw.x);
for (let f = 0; f < 50; f++) archer.step(0, { charge: true });
const full = bodyPose(archer).paws.map((paw) => paw.x);
assert(full[0] < first[0] - 3 && full[1] > first[1] + 2, 'the string comes back and the bow goes out');
assert(Math.abs(full[0]) < 3 && bodyPose(archer).paws[0].y < -2, 'the string ends up under the chin');
assert(bodyPose(archer).bow.tense > 0.95, 'the elbow goes back');
archer.step(0);
assert(archer.charge === null && bodyPose(archer), 'held out for a moment after');
for (let f = 0; f < 20; f++) archer.step(0);
assert.strictEqual(bodyPose(archer), null, 'then put away');

// nothing in its arms jumps, however far it's drawn and whichever way it's aimed, letting go included. the
// string arm's always on the side away from the aim
for (let deg = 0; deg < 360; deg += 15) {
  for (const held of [1, 8, 20, 60]) {
    const c = holder('bow');
    const angle = (deg * Math.PI) / 180;
    let last = null;
    for (let f = 0; f < 100; f++) {
      c.step(angle, { attack: f === 0, charge: f < held });
      const pose = bodyPose(c);
      if (!pose) { last = null; continue; }
      if (Math.abs(Math.cos(angle)) > 0.2) assert.strictEqual(pose.bow.side, Math.cos(angle) > 0 ? -1 : 1);
      for (const [i, paw] of pose.paws.entries()) {
        if (last) assert(Math.hypot(paw.x - last[i].x, paw.y - last[i].y) < 3.5, `bow aimed at ${deg} held ${held}, frame ${f}: paw ${i} jumps`);
      }
      last = pose.paws;
    }
  }
}

Object.assign(game.BEAT, beat);

// a gun's always in its paws, facing the way it points, and a shot kicks it back
const gunner = holder('scrap-pistol');
gunner.standingFacesAim = false;
gunner.step(Math.PI);
assert.strictEqual(bodyPose(gunner).row, 1, 'turned to where the gun points');
gunner.shotAt = game.now * 1000;
assert(bodyPose(gunner).lean.x > 1, 'kicked back by a shot');

// it walks on the walk's legs while it swings, and stands on the last frame
const walker = holder('sword');
const legs = new Set();
for (let f = 0; f < 60; f++) {
  walker.step(0, { attack: true, move: { x: 1, y: 0 } });
  if (bodyPose(walker)) legs.add(bodyPose(walker).frame);
}
assert.deepStrictEqual([...legs].sort(), [0, 1, 2, 3], 'every frame of the walk');
for (let f = 0; f < 5; f++) walker.step(0, { attack: true });
assert.strictEqual(bodyPose(walker).frame, part.frames - 1, 'feet apart stood still');

// nobody without an armless sheet is posed
const plain = holder('sword', false);
plain.step(0, { attack: true });
assert.strictEqual(bodyPose(plain), null);
