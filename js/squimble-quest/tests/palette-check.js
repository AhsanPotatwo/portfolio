// checks the editor's folders (palette.js): every object, tile and npc is in one, none are nearly empty or too deep,
// names are all spelt the same way, and folders tidy up what's typed. run it with
// node js/squimble-quest/tests/palette-check.js
// no output means it all passed
const assert = require('assert');
const { load, assetFolder } = require('./load');

const { cleanFolder } = load(['palette.js'], { UIElement: class {} });

for (const kind of ['objects', 'tiles', 'npcs']) {
  const spelt = new Map();
  const holds = new Map();
  for (const [name, { folder }] of assetFolder(kind)) {
    assert(folder, `${kind}/${name}.json has no "folder", so it's under Unsorted in the editor`);
    assert.strictEqual(cleanFolder(folder), folder, `${kind}/${name}.json's folder is tidy`);
    assert(folder.split('/').length <= 2, `${kind}/${name}.json's folder is no more than one inside another`);
    const same = spelt.get(folder.toLowerCase()) ?? folder;
    assert.strictEqual(folder, same, `${kind}/${name}.json's folder is spelt like the others in it`);
    spelt.set(folder.toLowerCase(), folder);
    holds.set(folder, (holds.get(folder) ?? 0) + 1);
  }
  // things straight in a folder that has others in it get lost between them
  for (const folder of holds.keys()) assert(!holds.has(folder.split('/')[0]) || !folder.includes('/'), `${kind}: ${folder.split('/')[0]} has things loose in it as well as folders`);
}

assert.strictEqual(cleanFolder(' Market / Stalls/ '), 'Market/Stalls');
assert.strictEqual(cleanFolder(' / '), null);
