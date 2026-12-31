// every shadowImage (objects.js) is the size its settings say: a whole number of cross-sections across, one row for each of
// its picture's frames, and twice that for a stall (open, then shut). a wrong one still draws, just as the wrong shape
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '../../..');
const folder = path.join(root, 'assets/squimble-quest/objects');
const sizeOf = (file) => {
  const png = fs.readFileSync(path.join(root, file));
  return { w: png.readUInt32BE(16), h: png.readUInt32BE(20) };
};
// the shade inside a picture (shadeImage): one of it for each way light comes from, and between them it's shared
const things = fs.readFileSync(path.join(root, 'js/squimble-quest/lightthings.js'), 'utf8');
const { ways, shadeFrames } = new Function(`${/const SHADE_FROM = .*/.exec(things)[0]}
${/function shadeFrames[\s\S]*?\n}/.exec(things)[0]}
return { ways: SHADE_FROM.length, shadeFrames };`)();
assert.deepStrictEqual(shadeFrames(90), [[2, 1]], 'light from the front is the front frame');
for (let angle = -360; angle <= 360; angle += 7) {
  const shares = shadeFrames(angle);
  assert.ok(Math.abs(shares.reduce((sum, [, share]) => sum + share, 0) - 1) < 1e-9 && shares.every(([i, share]) => i >= 0 && i < ways && share > 0), `light from ${angle}`);
}
let sheets = 0;
let roofs = 0;
for (const file of fs.readdirSync(folder).filter((name) => name.endsWith('.json') && name !== 'index.json')) {
  const type = JSON.parse(fs.readFileSync(path.join(folder, file), 'utf8'));
  if (type.shadeImage) {
    const [shade, image] = [sizeOf(type.shadeImage.image), sizeOf(type.image.image)];
    assert.ok(type.shadeImage.frames === ways && shade.w === (image.w / (type.image.frames ?? 1)) * ways && shade.h === image.h, `${file}: its shade isn't ${ways} of its picture`);
  }
  // what's on its roofs (roofImage): the floor then the cuts, each as wide as its picture, and all of it within that
  if (type.roofImage) {
    roofs++;
    const [roof, image] = [sizeOf(type.roofImage.image), sizeOf(type.image.image)];
    // art px to one of the sheet's, and how many roofs there are at different heights
    const { scale = 2, directions = 1 } = type.roofImage;
    image.w /= type.image.frames ?? 1;
    for (const key of ['w', 'h']) roof[key] *= scale / 2;
    roof.h /= directions;
    assert.ok(type.roofImage.frames > 1 && roof.w === image.w * type.roofImage.frames, `${file}: its roof's cuts aren't as wide as its picture`);
    assert.ok(type.shadeImage && roof.h + (type.roofUp * scale) / 2 <= image.h, `${file}: its roof goes over the top of its picture`);
  }
  if (!type.shadowImage) continue;
  sheets++;
  const sheet = sizeOf(type.shadowImage.image);
  const picture = sizeOf(type.image.image);
  const pictures = type.image.frames ?? 1;
  const rows = pictures * (type.closedImage ? 2 : 1);
  assert.strictEqual(sheet.h % rows, 0, `${file}: ${sheet.h} px of rows don't go into ${rows}`);
  assert.strictEqual(sheet.w % type.shadowImage.frames, 0, `${file}: frames don't go into ${sheet.w} px`);
  if (!type.crown) assert.strictEqual(sheet.w / type.shadowImage.frames, picture.w / pictures, `${file}: its cross-sections aren't as wide as its picture`);
  // no taller than its picture (one more for the last cross-section, part full)
  assert.ok((type.shadowImage.frames - 1) * (type.shadowEvery ?? 6) < picture.h, `${file}: its shadow's taller than it is`);
}
// an enemy's that lies along the floor (shadowImage in enemies.js): a row for every frame it has, all four ways across
const enemies = path.join(root, 'assets/squimble-quest/enemies');
let lying = 0;
for (const file of fs.readdirSync(enemies).filter((name) => name.endsWith('.json') && name !== 'index.json')) {
  const type = JSON.parse(fs.readFileSync(path.join(enemies, file), 'utf8'));
  if (!type.shadowImage) continue;
  lying++;
  const sheet = sizeOf(type.shadowImage.image);
  const image = sizeOf(type.image.image);
  const rows = ['image', 'walkImage', 'attackImage', 'hurtImage', 'deathImage'].reduce((sum, key) => sum + (type[key] ? type[key].frames ?? 1 : 0), 0);
  const { frames } = type.shadowImage;
  assert.strictEqual(frames % 4, 0, `${file}: its cuts aren't the same each way`);
  assert.strictEqual(sheet.w / frames, image.w / type.image.frames, `${file}: its cuts aren't as wide as its picture`);
  assert.strictEqual(sheet.h % rows, 0, `${file}: ${sheet.h} px of rows don't go into ${rows} frames`);
  assert.ok(sheet.w <= 4096 && sheet.h <= 4096, `${file}: too big for some graphics cards`);
  const tall = image.h / 4;
  assert.ok(type.shadowTall > 0 && type.shadowTall <= Math.min(tall * 2, (frames / 4) * type.shadowEvery * 2 || Infinity), `${file}: its shadow's taller than it is`);
  assert.ok(type.shadowBack.length === 4 && type.shadowBack.every((px) => px > 0 && px <= (sheet.h / rows) * 2), `${file}: it goes back further than its cuts do`);
}
assert.ok(lying > 0);
assert.ok(sheets > 30, `only ${sheets} found`);
assert.ok(roofs > 5, `only ${roofs} roofs found`);
