// checks the game still gets its data files when loading goes wrong (getFile() in datafiles.js): a file that fails
// a few times, one that's broken, one that's missing, and no connection for a while. no output means it passed
const assert = require('assert');
const { load } = require('./load');

// loads a kind with a made up site. site(path, times it's been asked for) gives { status, body } or throws, like fetch
async function run(site, hostname = 'localhost') {
  const asked = {};
  const warnings = [];
  // how many are on their way, and the most there's been
  let now = 0;
  let most = 0;
  const game = load(['utils.js', 'datafiles.js'], {
    location: { hostname, protocol: 'https:' },
    console: { ...console, warn: (text) => warnings.push(text) },
    setTimeout: (done) => setImmediate(done),
    fetch: async (path) => {
      const file = path.replace('assets/squimble-quest/', '');
      asked[file] = (asked[file] ?? 0) + 1;
      most = Math.max(most, ++now);
      await new Promise((done) => setImmediate(done));
      now--;
      const { status = 200, body } = site(file, asked[file]);
      return { ok: status === 200, status, json: async () => JSON.parse(body) };
    },
  });
  const got = {};
  game.DataFiles.register('map', { define: (name, data) => {
    if (data.bad) throw new Error('bad');
    got[name] = data.from;
  } });
  await game.DataFiles.load('map');
  assert.strictEqual(game.DataFiles.stuck, 0);
  return { got, asked, warnings, most };
}

const FILES = { 'maps/index.json': '["a", "b"]', 'maps/a.json': '{"from":"file"}', 'maps/b.json': '{"from":"file"}' };
const ALL = JSON.stringify({ 'maps/index.json': ['a', 'b'], 'maps/a.json': { from: 'all' }, 'maps/b.json': { from: 'all' } });
const normal = (file) => (file === 'all.json' ? { body: ALL } : { body: FILES[file] });
const offline = () => { throw new TypeError('Failed to fetch'); };

(async () => {
  const both = (from) => ({ a: from, b: from });
  let r = await run(normal);
  assert.deepStrictEqual([r.got, r.asked['all.json'], r.warnings.length], [both('file'), undefined, 0]);
  // on the live site it's one download
  r = await run(normal, 'example.com');
  assert.deepStrictEqual([r.got, Object.keys(r.asked)], [both('all'), ['all.json']]);
  // the index fails twice, or comes half written once
  r = await run((file, times) => (file === 'maps/index.json' && times < 3 ? { status: 503 } : normal(file)));
  assert.deepStrictEqual(r.got, both('file'));
  r = await run((file, times) => (file === 'maps/index.json' && times < 2 ? { body: '["a", ' } : normal(file)));
  assert.deepStrictEqual(r.got, both('file'));
  // the index never comes, so its copy is used
  for (const broken of [{ status: 404 }, { status: 500 }, { body: 'nope' }]) {
    r = await run((file) => (file === 'maps/index.json' ? broken : normal(file)));
    assert.deepStrictEqual([r.got, r.warnings.length], [both('file'), 1]);
  }
  // all.json is blocked or missing on the live site
  for (const site of [offline, () => ({ status: 404 })]) {
    r = await run((file) => (file === 'all.json' ? site() : normal(file)), 'example.com');
    assert.deepStrictEqual(r.got, both('file'));
  }
  // one file's blocked and it's the last one left
  r = await run((file) => (file === 'all.json' || file === 'maps/b.json' ? offline() : normal(file)));
  assert.deepStrictEqual(r.got, { a: 'file' });
  // nothing at all for the first 30 goes, on both
  for (const host of ['localhost', 'example.com']) {
    let goes = 0;
    r = await run((file) => (++goes < 30 ? offline() : normal(file)), host);
    assert.deepStrictEqual(Object.keys(r.got), ['a', 'b']);
  }
  // a file that's really missing is left out without stopping, and one that can't be used doesn't take the rest with it
  r = await run((file) => (file === 'all.json' || file === 'maps/a.json' ? { status: 404 } : normal(file)));
  assert.deepStrictEqual(r.got, { b: 'file' });
  r = await run((file) => (file === 'maps/a.json' ? { body: '{"bad":true}' } : normal(file)));
  assert.deepStrictEqual(r.got, { b: 'file' });
  // one that's blocked while plenty of others come is left out too, and they're never all asked for at once
  const names = Array.from({ length: 300 }, (_, i) => `m${i}`);
  r = await run((file) => {
    if (file === 'all.json' || file === 'maps/m299.json') return offline();
    return { body: file === 'maps/index.json' ? JSON.stringify(names) : '{"from":"file"}' };
  });
  assert.strictEqual(Object.keys(r.got).length, 299);
  assert.ok(r.most > 30 && r.most <= 60, `${r.most} at once`);
})();
