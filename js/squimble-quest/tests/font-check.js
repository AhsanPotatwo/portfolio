// checks the game's font (assets/squimble-quest/fonts): squimble.ttf was made from the drawings as they
// are now, everything on a keyboard is drawn, and no two characters look the same. run it with
// node js/squimble-quest/tests/font-check.js. no output means it all passed
const assert = require('assert');
const fs = require('fs');

const folder = `${__dirname}/../../../assets/squimble-quest/fonts`;
const { readLetters, makeFont } = require(`${folder}/make-font.js`);

const letters = readLetters(fs.readFileSync(`${folder}/squimble.txt`, 'utf8'));
assert.ok(makeFont(letters).equals(fs.readFileSync(`${folder}/squimble.ttf`)), 'squimble.txt has changed since the font was made, run make-font.js');
for (let code = 33; code < 127; code++) assert.ok(letters[String.fromCharCode(code)], `there's no ${String.fromCharCode(code)}`);
// quotes can be the same
const ALIKE = [`'‘’`, '"“”'];
const seen = {};
for (const [name, rows] of Object.entries(letters)) {
  const same = seen[rows.join()];
  assert.ok(!same || ALIKE.some((group) => group.includes(name) && group.includes(same)), `${name} looks the same as ${same}`);
  seen[rows.join()] = name;
}
