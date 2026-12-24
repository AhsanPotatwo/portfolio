// checks townsfolk.js and music.js: routes get there round what's in the way, the cheapest way and without taking
// ages, strollers walk one to its end, every job gives back paws and things it can really hold, and a song's notes are
// found either side of where it loops, and night music comes on after dark with no gap. run it with node js/squimble-quest/tests/townsfolk-check.js
// no output means it all passed
const assert = require('assert');
const { load, asset, assetFolder } = require('./load');

let now = 0;
const game = load(['config.js', 'utils.js', 'npcs.js', 'music.js', 'townsfolk.js'], {
  DataFiles: { register: () => {} }, checkAi: (ai) => ai, easeOut: (t) => 1 - (1 - Math.min(1, t)) ** 2, constrain: (v, a, b) => Math.min(b, Math.max(a, v)), lerp: (a, b, t) => a + (b - a) * t,
  Chatter: { talkOf: () => undefined, mouthing: () => false }, millis: () => now * 1000, artFrame: () => 0, Particles: { burst: () => {} }, STAND_STILL: { move: { x: 0, y: 0 } }, OBJECT_TYPES: {}, frameCount: 0,
});
const { Townsfolk, FOLK_DOINGS, FOLK_TOOLS, FOLK_LEG, Music, SONGS, TILE } = game;

// ---------- routes ----------

// a map out of rows: # solid, g grass, anything else paving
const mapOf = (rows) => ({
  cols: rows[0].length, rows: rows.length, left: 0, top: 0, objects: [], warpAt: () => null,
  colAt: (x) => Math.floor(x / TILE), rowAt: (y) => Math.floor(y / TILE),
  footing(...at) { return this.get(...at); }, get: (c, r) => (rows[r]?.[c] ? { name: rows[r][c] === 'g' ? 'grass' : 'cobble' } : null),
  isSolid: (c, r) => !rows[r]?.[c] || rows[r][c] === '#',
});
const middle = (v) => (v + 0.5) * TILE;
const route = (rows, [a, b], [c, d]) => {
  Townsfolk.costs = null;
  return Townsfolk.route(mapOf(rows), middle(a), middle(b), middle(c), middle(d));
};
const walled = ['.......', '..###..', '..#....', '..###..', '.......'];
const round = route(walled, [0, 2], [3, 2]);
assert.deepStrictEqual({ ...round.at(-1) }, { x: middle(3), y: middle(2) }, 'a route ends where it was going');
for (const p of round) assert(!mapOf(walled).isSolid(Math.floor(p.x / TILE), Math.floor(p.y / TILE)), 'and never goes through anything');
assert.strictEqual(route(['..#..', '..#..'], [0, 0], [4, 0]), null, "there's no way through a wall");
assert(route(['.....', 'ggggg', 'ggggg', '.....'], [0, 0], [4, 0]).every((p) => p.y === middle(0)), 'paving rather than grass');
// costs that aren't whole numbers once sent it round in circles for 14 seconds
const big = Array.from({ length: 70 }, (_, r) => Array.from({ length: 90 }, (_, c) => ((c * 7 + r * 13) % 11 === 0 ? '#' : (c + r) % 3 ? 'g' : '.')).join(''));
const started = Date.now();
for (let i = 0; i < 10; i++) route(big, [1, 1], [85, 60 + (i % 5)]);
assert(Date.now() - started < 2000, 'a route over a big map is quick');

// behind a counter, in the top of its tile: out and back in round the end of it, never through the front
const counter = ['.....', '.###.', '.....'];
Townsfolk.costs = null;
const behind = { x: middle(2), y: TILE * 1.2 };
for (const way of [Townsfolk.route(mapOf(counter), behind.x, behind.y, middle(2), middle(2)), Townsfolk.route(mapOf(counter), middle(2), middle(2), behind.x, behind.y).reverse()]) {
  assert(way.some((p) => p.x === middle(2) && p.y === middle(0)), 'a counter is left from behind it');
}
assert(Townsfolk.blocked(mapOf(counter), middle(2), middle(1)) && !Townsfolk.blocked(mapOf(counter), middle(2), middle(2)), 'a counter is in the way');

// ---------- following one ----------

const c = { x: middle(0), y: middle(2) - 28, h: 56 };
const f = { route: round.map((p) => ({ ...p })) };
let steps = 0;
for (let move; (move = Townsfolk.follow(c, f, { map: mapOf(walled), players: [] })) && steps < 2000; steps++) {
  // Character.walk() slows diagonals
  const k = (move.move.x && move.move.y ? Math.SQRT1_2 : 1) * c.speed * (1 / 60);
  c.x += move.move.x * k;
  c.y += move.move.y * k;
}
assert(steps < 2000 && Math.hypot(c.x - middle(3), c.y + 28 - middle(2)) < 8, 'a stroller walks its route to the end');

// ---------- jobs ----------

game.defineType(SONGS, game.SONG_DEFAULTS, 'song', 'tune', asset('music/nice-shop-tune.json'));
for (const [name, job] of Object.entries(FOLK_DOINGS)) {
  for (const facing of [{ x: 0, y: 1 }, { x: 1, y: 0 }, { x: -1, y: 0 }]) {
    const who = { x: 0, y: 0, h: 56, facing, type: { sells: 'bread' }, settings: {} };
    who.folk = { t: 0, dt: 1 / 60, seed: 2, next: 12, place: 0, group: 2, gap: 80, mood: 0.9, song: 'tune', holding: { look: 'bread' } };
    for (now = 0; now < 40; now += 0.11) {
      who.folk.t = now;
      const pose = job(who, now, who.folk);
      assert.strictEqual(pose.paws.length, 2, `${name} says where both paws are`);
      for (const paw of pose.paws) assert(paw === null || (Number.isFinite(paw.x) && Number.isFinite(paw.y)), `${name}'s paws are somewhere at ${now}`);
      // sat side on, what it's got is out in front of it, not behind its back
      if (pose.sits && facing.x) for (const held of [...pose.paws.filter(Boolean), ...(pose.tools ?? [])]) assert(held.x * facing.x > 0, `${name} has everything in front of it at ${now}`);
      for (const tool of pose.tools ?? []) assert(FOLK_TOOLS[tool.look] && Number.isFinite(tool.x) && Number.isFinite(tool.y), `${name} holds a "${tool.look}" somewhere at ${now}`);
    }
  }
}
for (const [look, { rows, colours }] of Object.entries(FOLK_TOOLS)) {
  assert(rows.every((row) => row.length === rows[0].length), `${look}'s rows are as long as each other`);
  for (const letter of new Set(rows.join(''))) assert(letter === '.' || colours[letter], `${look} has a "${letter}" with no colour`);
}
assert(FOLK_LEG.rows.every((row) => row.length === FOLK_LEG.rows[0].length && /^[.sh#b]+$/.test(row)), "a leg's rows are as long as each other, in its own letters");
// and the files only ask for ones there are
for (const [name, npc] of assetFolder('npcs')) {
  if (npc.does) assert(FOLK_DOINGS[npc.does] || ['stroll', 'tag', 'trail'].includes(npc.does), `${name} does "${npc.does}", which isn't in FOLK_DOINGS`);
  if (npc.sells) assert(FOLK_TOOLS[npc.sells], `${name} sells "${npc.sells}", which isn't in FOLK_TOOLS`);
}
for (const [name, object] of assetFolder('objects')) {
  if (object.sells) assert(FOLK_TOOLS[object.sells], `${name} sells "${object.sells}", which isn't in FOLK_TOOLS`);
  for (const [, , , does = 'browse'] of object.visit ?? []) assert(FOLK_DOINGS[does], `${name} has somewhere to "${does}", which isn't in FOLK_DOINGS`);
}

// ---------- songs ----------

game.defineType(SONGS, game.SONG_DEFAULTS, 'song', 'two', { seconds: 10, notes: { drum: [[1000, 5], [4000, 6]] } });
now = 2;
let note = Music.note('two', 'drum');
assert(note.which === 5 && note.next === 6 && Math.abs(note.since - 1) < 1e-9 && Math.abs(note.until - 2) < 1e-9, 'the note playing, and the next');
now = 10.5;
note = Music.note('two', 'drum');
assert(note.which === 6 && note.next === 5 && Math.abs(note.since - 6.5) < 1e-9 && Math.abs(note.until - 0.5) < 1e-9, "before the first, it's still the last one from the time before");
now = 9;
note = Music.note('two', 'drum');
assert(note.which === 6 && note.next === 5 && Math.abs(note.until - 2) < 1e-9, 'and after the last, the first one again');
assert.strictEqual(Music.note('two', 'flute'), null);

// after dark it's the look's night song, if it's got one, and one song carries on till the next has loaded
Object.assign(game, { Sound: { volumes: { all: 1, music: 1 } }, SOUND_MASTER_VOLUME: 1 });
const look = { music: 'tune', musicNight: 'two' };
assert.deepStrictEqual([0, 4.9, 5, 12, 18.9, 19, 23].map((hour) => Music.wanted(look, hour)), ['two', 'two', 'tune', 'tune', 'tune', 'two', 'two']);
assert.strictEqual(Music.wanted({ music: 'tune', musicNight: '' }, 23), 'tune', "a look with no night song keeps its own");
const knob = () => ({ value: 0, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues: () => {} });
const wire = { connect: (to) => to };
const ctx = { state: 'running', currentTime: 0, destination: wire, createGain: () => ({ ...wire, gain: knob() }), createBufferSource: () => ({ ...wire, start: () => {}, stop(at) { this.ends = at; } }) };
Object.assign(game.Sound, { ctx, context: () => ctx });
const asked = [];
Music.load = (name) => asked.push(name);
Music.buffers.set('tune', {});
Music.update('tune');
const day = Music.now;
Music.update('two');
assert(Music.now === day && asked.join() === 'two' && day.out.gain.value > 0, 'the day song plays on while the night one loads');
Music.buffers.set('two', {});
Music.update('two');
assert(Music.now.name === 'two' && Music.now.out.gain.value > 0 && day.out.gain.value === 0 && day.source.ends > 0, 'then one fades into the other');
