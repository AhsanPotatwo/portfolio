// checks the live site's one data file (bundle.js) has what's in the data files now. run it with
// node js/squimble-quest/tests/bundle-check.js
// no output means it does
const fs = require('fs');
const { bundle, FILE } = require('./bundle');

if (!fs.existsSync(FILE) || fs.readFileSync(FILE, 'utf8').trim() !== bundle().trim()) {
  console.log('assets/squimble-quest/all.json is out of date. run node js/squimble-quest/tests/bundle.js');
  process.exitCode = 1;
}
