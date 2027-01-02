// checks the speed report (speed.js): everything it times still exists (a renamed function would quietly go missing from
// the report), parts inside each other are only counted once, and what it says is holding a computer back is right for
// frames like each kind makes. run it with
// node js/squimble-quest/tests/speed-check.js
// no output means it all passed
const fs = require('fs');
const assert = require('assert');
const { load } = require('./load');

let clock = 0;
const game = load(['speed.js'], { performance: { now: () => clock } });
const { SPEED_PARTS, SPEED_NAMES, SPEED_WITHOUT, SPEED_SCENES, SpeedSum, Speed } = game;

// ---------- what it names is there ----------
const files = fs.readdirSync(`${__dirname}/..`).filter((file) => file.endsWith('.js')).map((file) => fs.readFileSync(`${__dirname}/../${file}`, 'utf8'));
// the text of `const X = {` or `class X` to the end of it, or '' if there isn't one
const bodyOf = (name) => files.map((text) => text.match(new RegExp(`^(?:const ${name} = \\{|class ${name}\\b)[\\s\\S]*?^\\}`, 'm'))?.[0]).find(Boolean) ?? '';
const has = (name, key) => new RegExp(`^  (?:async )?\\*?${key}(?:\\(|:)`, 'm').test(bodyOf(name));
// a class's are on its prototype, and an object's are its own
for (const [part, owners] of Object.entries(SPEED_PARTS)) {
  for (const [of, keys] of owners) {
    const name = of && String(of).match(/=> (\w+)/)[1];
    for (const key of keys) {
      if (!name) assert(files.some((text) => new RegExp(`^function ${key}\\(`, 'm').test(text)), `${key}() is there for ${part}`);
      else assert(has(name, key) && String(of).includes('.prototype') === files.some((text) => new RegExp(`^class ${name}\\b`, 'm').test(text)), `${name}.${key}() is there for ${part}`);
    }
  }
}
for (const [what, changes] of Object.entries(SPEED_WITHOUT)) {
  for (const [, name, key] of String(changes).matchAll(/\[([A-Z]\w+), '(\w+)'/g)) assert(has(name, key), `${name}.${key} is there to turn off ${what}`);
}
const { GRAPHICS_LEVELS } = load(['config.js', 'graphics.js']);
for (const key of ['cast', 'shadowed', 'density']) assert(key in GRAPHICS_LEVELS.high, `graphics levels still have ${key}`);
for (const { map, tile } of SPEED_SCENES) {
  const text = fs.readFileSync(`${__dirname}/../../../assets/squimble-quest/maps/${map}.json`, 'utf8');
  if (tile) assert(text.includes(`"${tile}"`), `${map} has ${tile} to stand in`);
}

// ---------- timing ----------
const inner = Speed.timed(() => { clock += 3; }, 1);
const outer = Speed.timed(() => { clock += 2; inner(); clock += 1; return 'back'; }, 0);
assert.strictEqual(outer(), 'back', 'a timed function still gives back what it did');
assert.deepStrictEqual([...Speed.parts.slice(0, 2)], [3, 3], "what's inside another only counts for itself");
assert.throws(Speed.timed(() => { throw new Error('no'); }, 0), /no/, 'and still fails like it did');
assert.strictEqual(Speed.inside, 6, 'without losing count');

// ---------- what's holding it back ----------
const none = new Float64Array(SPEED_NAMES.length);
const frames = (ms, work, after = 0) => {
  const sum = new SpeedSum();
  for (let i = 0; i < 200; i++) sum.add(typeof ms === 'function' ? ms(i) : ms, work, after, none);
  return sum.limit(60);
};
assert.match(frames(16.7, 15), /^smooth/);
assert.match(frames(30, 27), /^PROCESSOR/);
assert.match(frames(23.2, 15.9, 6.6), /^PROCESSOR/, 'hardly waiting, though some of it is the browser');
assert.match(frames(40, 8, 25), /^BROWSER/, 'no graphics card');
assert.match(frames(33.3, 5), /^HELD BACK/, 'an energy saver');
assert.match(frames((i) => 20 + (i % 5) * 6, 5), /^GRAPHICS CARD/);

const sum = new SpeedSum();
for (let i = 0; i < 100; i++) sum.add(i < 98 ? 17 : 200, 5, 0, none);
assert.strictEqual(sum.slowest(0.01), 200);
assert.strictEqual(sum.over(25), 0.02);
assert.strictEqual(game.inRuns([16.6, 17, 16.8, 50, 17]), '17x3 50 17');
