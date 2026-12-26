// puts every data file (datafiles.js) in one, assets/squimble-quest/all.json, which is what the live site loads:
// over a thousand little downloads take seconds, and one doesn't. run it before pushing changed data files:
//   node js/squimble-quest/tests/bundle.js
// it isn't part of the game. on localhost the game reads the files themselves, so it's never out of date there.
// bundle-check.js says when it needs running again
const fs = require('fs');
const { load, ASSETS } = require('./load');

// { 'enemies/index.json': [...], 'enemies/grunt.json': {...}, ... }, as text. a file that can't be read is left out,
// and the game asks for that one by itself
function bundle() {
  const { DATA_KINDS } = load(['datafiles.js']);
  const all = {};
  for (const folder of Object.values(DATA_KINDS)) {
    const read = (file) => {
      try {
        return all[folder + file] = JSON.parse(fs.readFileSync(`${ASSETS}${folder}${file}`, 'utf8'));
      } catch {
        return null;
      }
    };
    for (const name of read('index.json') ?? []) read(`${name}.json`);
  }
  return `${JSON.stringify(all)}\n`;
}

module.exports = { bundle, FILE: `${ASSETS}all.json` };
if (require.main === module) fs.writeFileSync(module.exports.FILE, bundle());
