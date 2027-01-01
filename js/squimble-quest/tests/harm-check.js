// checks being hurt by something that isn't an attack (Character.harm(), sear() and smart(), HARM in
// config.js): damage by the second comes off in beats you can see, never more than 3 a second, and comes to
// exactly what it would have bit by bit. each beat shows a number, and nothing shows when nothing can hurt. run it with
// node js/squimble-quest/tests/harm-check.js
// no output means it all passed
const assert = require('assert');
const { loadFighting, FLAT_FLOOR } = require('./load');

const played = [];
const game = loadFighting({
  ENEMY_TYPES: {}, NPC_TYPES: {}, UIElement: class {}, SoundBlocks: { carried: () => [] }, SOUNDS: {}, Particles: { burst() {} },
  randomBetween: (a) => a, playSound: (name) => { played.push(name); return null; },
});
const { Character, PLAYER, HARM, DamageNumbers } = game;
const LAVA = { speed: 1, damagePerSecond: 25, hot: true };
let under = LAVA;
const map = { ...FLAT_FLOOR, get: () => under };

const stand = (c, seconds) => {
  const beats = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const before = c.health;
    c.update({ move: { x: 0, y: 0 }, aim: null, attack: false }, 1 / 60, { map, characters: [c], players: [c], enemies: [], arrows: [] });
    if (c.health < before) beats.push({ at: i / 60, took: before - c.health });
  }
  return beats;
};

const who = new Character(0, 0, PLAYER);
who.camera = { shake() {} };
const beats = stand(who, 2);
assert(beats[0].at < 0.2, `lava stings straight away (${beats[0].at})`);
for (let i = 1; i < beats.length; i++) assert(beats[i].at - beats[i - 1].at >= 1 / 3, 'never more than 3 a second');
assert(beats.every((b) => b.took >= HARM.least && Number.isInteger(Math.round(b.took * 1e6) / 1e6)), 'in whole numbers worth showing');
assert.strictEqual(DamageNumbers.list.length, beats.length, 'each with its number');
assert.strictEqual(DamageNumbers.list.reduce((n, d) => n + Number(d.text), 0), Math.round(PLAYER.maxHealth - who.health), 'that add up to what came off');
assert.strictEqual(played.filter((s) => s === HARM.kinds.heat.sound).length, beats.length, 'and its sound');
assert(played.filter((s) => s === PLAYER.hurtSound).length < beats.length, 'without an ouch every time');

// stepping out, the rest comes off, so it's 25 a second to the last bit
under = { speed: 1 };
who.tileCol = null; // the flat floor's all one tile, so this is it stepping onto another
stand(who, 0.1);
assert(Math.abs(PLAYER.maxHealth - who.health - 50) < 1e-6, `2 s of lava is 50 (${PLAYER.maxHealth - who.health})`);
assert.strictEqual(stand(who, 1).length, 0, 'and then nothing more');

// something nothing can hurt (the player's cheat) shows nothing
DamageNumbers.clear();
played.length = 0;
const safe = Object.assign(new Character(0, 0, PLAYER), { unhurtable: () => true });
under = LAVA;
stand(safe, 1);
safe.harm(15, 'stab');
assert(safe.health === PLAYER.maxHealth && !DamageNumbers.list.length && !played.length && !safe.glowFor, 'no number, sound or glow for nothing');

// and it kills
const weak = Object.assign(new Character(0, 0, PLAYER), { health: 5 });
stand(weak, 1);
assert(weak.dead && weak.health === 0, 'lava still kills');
