// checks routines.js, and what the editor makes days with (dayplanner.js, mapcheck.js): a day's tidied and put in order,
// someone walks from their door to a stall and home again on time, shutting it behind them, whenever you look in they're
// where they'd be by then, times and lines typed in the editor come back the same, and nobody on the maps in the game has
// anywhere they can't get to. run it with node js/squimble-quest/tests/routines-check.js
// no output means it all passed
const assert = require('assert');
const { load, asset, assetFolder } = require('./load');

const Lighting = { hour: 7, devHour: null, darkness: 0, hourOn: () => Lighting.hour };
const warned = [];
const game = load(['config.js', 'utils.js', 'worlds.js', 'npcs.js', 'music.js', 'townsfolk.js', 'routines.js', 'mapcheck.js', 'dayplanner.js'], {
  console: { ...console, warn: (words) => warned.push(words) },
  DataFiles: { register: () => {} }, checkAi: (ai) => ai, easeOut: (t) => t, constrain: (v, a, b) => Math.min(b, Math.max(a, v)), lerp: (a, b, t) => a + (b - a) * t,
  Chatter: { talkOf: () => undefined, mouthing: () => false }, Dialogue: { active: false }, millis: () => 0, artFrame: () => 0, Particles: { burst: () => {} }, STAND_STILL: { move: { x: 0, y: 0 } },
  OBJECT_TYPES: {}, frameCount: 0, npcs: [], Lighting, Editor: { active: false }, UIElement: class {}, SPAWN_KINDS: {}, formatHour: String, lookOf: () => ({ music: '' }), gameCamera: { view: () => ({ left: 0, top: 0, right: 0, bottom: 0 }) }, hexToRgb: () => [0, 0, 0], lightSpots: () => [], lightHash: () => 0.5,
});
const { Townsfolk, Routines, TILE, tidyDay, shiftDay, stopAt, dayProblems, OBJECT_TYPES } = game;
// values made in the sandbox have its own Array and Object, so they're compared as json
const same = (a, b, words) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), words);

// ---------- a day ----------

const day = tidyDay([{ at: 20, does: 'sleep', x: 1, y: 2 }, { at: 7.23456, does: 'vend', says: [], faces: 'sideways' }, { at: 9, does: 'flying' }, { at: 'soon', does: 'idle' }], 'Someone');
same(day, [{ at: 7.235, does: 'vend' }, { at: 20, does: 'sleep', x: 1, y: 2 }], 'in order, without what is not set or not anything');
assert.strictEqual(warned.length, 2, 'and it says what it left out');
assert.strictEqual(tidyDay([], 'Someone'), undefined);
assert.strictEqual(stopAt(day, 3), 1, "before they're up it's still last night");
assert.strictEqual(stopAt(day, 7.3), 0);
same(shiftDay({ day: [{ at: 1, does: 'idle', x: 5, y: 6, via: [[1, 2]] }, { at: 2, does: 'idle' }] }, 32, -32).day, [{ at: 1, does: 'idle', x: 37, y: -26, via: [[33, -30]] }, { at: 2, does: 'idle' }], 'moving someone moves everywhere they go');

// ---------- getting through one ----------

// a house in the top left, a stall top right and a pen nobody can get into, with a way round between
Object.assign(OBJECT_TYPES, {
  house: { width: 3, height: 2, solid: true, door: { x: 0, w: 16, h: 32, up: 0 } },
  stall: { width: 3, height: 1, solid: true, visit: [[0, -40, 'down', 'vend'], [0, 20, 'up', 'browse']] },
  stage: { width: 3, height: 2, solid: true, climb: [[0, 0, 3, 2]] },
});
const rows = ['..............', '..............', '.....#........', '.....#........', '.....#........', '..............', '..........###.', '..........#.#.', '..........###.'];
const objects = [{ type: 'house', col: 1, row: 0 }, { type: 'stall', col: 9, row: 3 }, { type: 'stage', col: 1, row: 6 }];
const covers = (obj, c, r) => c >= obj.col && r >= obj.row && c < obj.col + OBJECT_TYPES[obj.type].width && r < obj.row + OBJECT_TYPES[obj.type].height;
const map = {
  cols: 14, rows: 9, left: 0, top: 0, objects, builtObjects: () => objects, warpAt: () => null, world: '', npcSpawns: [{ day: true }],
  colAt: (x) => Math.floor(x / TILE), rowAt: (y) => Math.floor(y / TILE),
  get: (c, r) => (rows[r]?.[c] ? { name: 'cobble' } : null), footing: (c, r) => map.get(c, r),
  isSolid: (c, r) => !rows[r]?.[c] || rows[r][c] === '#' || objects.some((obj) => covers(obj, c, r)),
};
const house = { x: 2.5 * TILE, y: 2 * TILE + 10 };
const behind = { x: 10.5 * TILE, y: 4 * TILE - 40 };
const keeper = () => ({
  x: house.x, y: house.y - 28, w: 28, h: 56, pace: 1, facing: { x: 0, y: 1 }, home: { ...house }, label: 'Keeper', type: {}, settings: {}, indoors: false, folk: null,
  day: tidyDay([{ at: 6, does: 'inside', ...house }, { at: 8, does: 'vend', ...behind, carries: 'crate' }, { at: 12, does: 'idle', x: 2.5 * TILE, y: 7 * TILE }, { at: 18, does: 'sleep', ...house }], 'Keeper'),
});
// the game's world, with days that go round
Object.assign(game.WORLDS, { test: { ...game.WORLD_DEFAULTS, dayLength: 20 } });
map.world = 'test';
let c = keeper();
map.npcs = [c];
Lighting.hour = 7;
const world = { map, players: [], enemies: [] };
// hours go by at the game's own pace
const run = (until, each = () => {}) => {
  while (Lighting.hour < until) {
    Lighting.hour += 24 / (20 * 60 * 60);
    game.frameCount++;
    Townsfolk.update(1 / 60, map);
    if (!c.indoors) {
      const { move } = Townsfolk.think(c, world, 1 / 60);
      const k = (move.x && move.y ? Math.SQRT1_2 : 1) * (c.speed ?? 0) * (1 / 60);
      c.x += move.x * k;
      c.y += move.y * k;
    }
    each();
  }
};
const feet = () => ({ x: c.x, y: c.y + c.h / 2 });
const at = (place, words) => assert(Math.hypot(feet().x - place.x, feet().y - place.y) < 6, `${words}, not at ${JSON.stringify(feet())}`);
run(7.1);
const [home, stall] = objects;
assert(c.indoors && Routines.homes.get(home).awake, "in at seven, with the lights on");
assert(Routines.shut(stall), "and the stall's shut");
let carried = false;
run(10, () => { carried ||= c.folk.holding?.look === 'crate'; });
assert(!c.indoors && c.folk.placed, 'out and at it by ten');
at(behind, 'behind the stall');
assert(carried && !c.folk.holding, 'with what they brought put down');
assert(!Routines.shut(stall), "and it's open");
run(14);
at({ x: 2.5 * TILE, y: 7 * TILE }, 'up on the stage, solid as it is');
assert(Routines.shut(stall), "with the stall shut behind them");
run(20);
assert(c.indoors && !Routines.homes.get(home).awake, 'in bed with the lights off');

// looked in on at any hour, they're where they'd be, and part way there just after setting off
for (const [hour, place, indoors] of [[7, null, true], [11, behind, false], [15, { x: 2.5 * TILE, y: 7 * TILE }, false], [23, null, true], [3, null, true]]) {
  c = keeper();
  map.npcs = [c];
  Lighting.hour = hour;
  map.folkHour = undefined;
  Townsfolk.update(1 / 60, map);
  assert.strictEqual(c.indoors, indoors, `${indoors ? 'in' : 'out'} at ${hour}`);
  if (place) at(place, `at ${hour}`);
}
c = keeper();
map.npcs = [c];
Lighting.hour = 8.05;
Townsfolk.update(1 / 60, map);
assert(c.folk.heading && Math.hypot(feet().x - behind.x, feet().y - behind.y) > 40, 'on the way at three minutes past');

// ---------- the editor ----------

for (const [words, hour] of [['7:30', 7.5], ['19', 19], ['7.30pm', 19.5], ['12am', 0], ['12:15 pm', 12.25], ['24', 0], ['25', null], ['7:75', null], ['soon', null], ['', null]]) assert.strictEqual(game.readHour(words), hour, `"${words}"`);
const lines = ['One.', ['Two.', 'And a half.']];
same(game.rowsToLines(game.linesToRows(lines)), lines, 'lines come back the same from the box');
const chats = [{ with: 'Clover', when: 'sit', lines: ['Heard: it all?', 'No.'] }, { with: 'seller-veg', lines: ['Morning.'] }];
same(game.rowsToChats(game.chatsToRows(chats)), chats, 'and chats');
same(game.rowsToChats(['nobody said this', '']), [], 'without half written ones');

const spawn = (stops, name = 'Keeper') => ({ type: 'none', name, col: 2, row: 4, day: tidyDay(stops, name) });
const wrong = (...spawns) => dayProblems({ ...map, npcSpawns: spawns }).map(({ text }) => text.replace(/.*?: /, ''));
same(wrong(spawn(keeper().day)), [], 'a day that works has nothing wrong with it');
same(wrong(spawn([{ at: 1, does: 'sleep', x: 200, y: 200 }])), ['not at a door']);
same(wrong(spawn([{ at: 1, does: 'vend', x: 200, y: 200 }])), ['not behind a stall']);
same(wrong(spawn([{ at: 1, does: 'idle', x: 16, y: 170 }, { at: 2, does: 'idle', x: 11.5 * TILE, y: 7.5 * TILE }])), ["there's no way there from the one before", "there's no way there from the one before"]);
same(wrong(spawn([{ at: 1, does: 'idle', x: 16, y: 170 }], 'One'), spawn([{ at: 1, does: 'idle', x: 17, y: 170 }], 'Two')), ['One is already there']);
same(wrong(spawn([{ at: 1, does: 'trail' }])), ['nobody to follow']);

// ---------- going round the lamps ----------

{
  Object.assign(OBJECT_TYPES, { lamp: { width: 1, height: 1, solid: true, standing: true, lamp: true, light: null } });
  const lamps = [[2, 2], [7, 4], [12, 1], [3, 8]].map(([col, row]) => ({ type: 'lamp', col, row }));
  const open = { ...map, objects: lamps, builtObjects: () => lamps, posts: [], get: (col, row) => (row >= 0 && row < 9 && col >= 0 && col < 14 ? { name: 'cobble' } : null), isSolid: (col, row) => !open.get(col, row) || lamps.some((l) => l.col === col && l.row === row) };
  open.footing = open.get;
  const lighter = (x) => ({ ...keeper(), x, y: 6 * TILE - 28, home: { x, y: 6 * TILE }, day: tidyDay([{ at: 8, does: 'idle', x, y: 6 * TILE }, { at: 18, does: 'lamps', x, y: 6 * TILE, roams: 20 }, { at: 21, does: 'idle', x, y: 6 * TILE }], 'Lighter') });
  const on = () => lamps.map((l) => Routines.lit(l));
  const [a, b] = [lighter(5 * TILE), lighter(9 * TILE)];
  open.npcs = [a, b];
  Townsfolk.map = null;
  Townsfolk.view = { left: -1e4, right: 1e4, top: -1e4, bottom: 1e4 };
  Object.assign(Townsfolk, { costs: null, spots: [], routed: -1 });
  Routines.map = null;
  Lighting.hour = 12;
  Routines.update(0.1, open);
  same(on(), [0, 0, 0, 0], 'the lamps on a map with a lamplighter are out by day');
  same(lamps.map((l) => Routines.lamps.has(l)), [true, true, true, true], 'all four are theirs to light');
  Lighting.hour = 23;
  Routines.map = null;
  Routines.update(0.1, open);
  same(on(), [1, 1, 1, 1], 'and all lit once the round is over, whoever got to them');
  Lighting.hour = 12;
  Routines.map = null;
  open.npcs = [a, b].map(() => lighter(5 * TILE));
  // really walked, from just before the round starts, with the clock held in it
  const lit = [];
  const light = Routines.light;
  Routines.light = (lamp) => {
    lit.push(lamp);
    lamp.on = true;
  };
  open.folkHour = undefined;
  Lighting.hour = 18;
  Routines.update(0.1, open);
  for (const c of open.npcs) c.folk.at = 0;
  for (const lamp of Routines.lamps.values()) Object.assign(lamp, { on: false, level: 0 });
  for (let i = 0; i < 6000 && lit.length < 4; i++) {
    game.frameCount++;
    Routines.update(1 / 30, open);
    for (const c of open.npcs) {
      const { move } = Townsfolk.think(c, { map: open, players: [], npcs: open.npcs }, 1 / 30);
      c.x += (move?.x ?? 0) * c.speed / 30;
      c.y += (move?.y ?? 0) * c.speed / 30;
    }
  }
  Routines.light = light;
  assert.strictEqual(new Set(lit).size, 4, 'the two of them get round every lamp');
  assert.strictEqual(lit.length, 4, 'and nobody does one the other has');
}

// ---------- the maps ----------

// everything anyone does, says and carries on them is really something
warned.length = 0;
for (const [name, file] of assetFolder('maps')) {
  for (const npc of file.npcs ?? []) {
    if (!npc.day) continue;
    const tidied = tidyDay(npc.day, `${npc.name ?? npc.type} on ${name}`);
    assert.strictEqual(JSON.stringify(tidied.map((stop) => stop.at)), JSON.stringify(npc.day.map((stop) => stop.at)), `${npc.name ?? npc.type}'s stops on ${name} are in order`);
    for (const stop of tidied) {
      if (stop.who) assert(file.npcs.some((other) => other.type === stop.who || (other.name ?? asset(`npcs/${other.type}.json`).label) === stop.who), `${npc.type} on ${name} follows "${stop.who}", who isn't there`);
      for (const line of [...(stop.says ?? []), ...(stop.mutters ?? []).flat(), ...(stop.going ?? [])]) assert(/^[ -~]+$/.test(line), `the game's font can draw "${line}"`);
    }
  }
}
same(warned, [], 'nothing left out of anyone on a map');
