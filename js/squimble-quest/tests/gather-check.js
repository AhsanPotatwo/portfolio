// checks a sheet's quads are put in fewer runs without changing what they come to (GLSheet.gather() in glcanvas.js):
// random ones are drawn in order, before and after, onto a small picture with the same blends. run it with
// node js/squimble-quest/tests/gather-check.js
// no output means it all passed
const assert = require('assert');
const { load } = require('./load');

const { GLSheet, GLCanvas, GL_KIND } = load(['glcanvas.js'], { LIGHTING: { headroom: 2 } });
let seed = 1;
const random = (n) => Math.floor(((seed = (seed * 16807) % 2147483647) / 2147483647) * n);
const each = GLCanvas.floatsEach;
const SIZE = 24;

// each px as a list of what's been done to it, with adding in any order
function drawn(sheet) {
  const px = Array.from({ length: SIZE * SIZE }, () => []);
  for (const run of sheet.runs) {
    for (let q = run.from; q < run.to; q++) {
      const [x0, y0, x1, y1] = sheet.floats.subarray(q * each, q * each + 4);
      const kind = sheet.floats[q * each + 7];
      const reads = run.program === 'draw' && (kind & 15) === GL_KIND.solid ? 'none' : run.nodes[kind >> 4].name;
      const did = [run.program, run.blend, reads, sheet.floats[q * each + 11]].join();
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px[y * SIZE + x].push(did);
    }
  }
  return px.map((list) => {
    const out = [];
    let adds = [];
    for (const did of [...list, 'end']) {
      if (did.includes(',lighter,')) adds.push(did);
      else {
        out.push(...adds.sort(), did);
        adds = [];
      }
    }
    return out.join(' ');
  });
}

const pictures = Array.from({ length: 12 }, (_, i) => ({ name: `picture ${i}`, readers: new Set() }));
let before = 0;
let after = 0;
for (let go = 0; go < 60; go++) {
  const sheet = new GLSheet();
  sheet.resize(SIZE, SIZE);
  for (let n = 0; n < 80; n++) {
    const program = random(4) ? 'draw' : 'projected';
    const solid = program === 'draw' && !random(4);
    const [x, y] = [random(SIZE - 6), random(SIZE - 6)];
    const box = [x, y, x + 1 + random(6), y + 1 + random(6)];
    const blend = ['lighter', 'destination-out', 'source-over'][random(3)];
    const kind = program === 'projected' ? 0 : solid ? GL_KIND.solid : GL_KIND.image;
    sheet.ctx.quad(program, blend, solid ? null : pictures[random(go % 2 ? 12 : 2)], null, box, 0, 0, 0, 0, 0, 0, kind, n, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
  }
  const was = drawn(sheet);
  before += sheet.runs.length;
  sheet.gather();
  after += sheet.runs.length;
  assert.deepStrictEqual(drawn(sheet), was, 'every px has the same done to it in the same order');
}
assert(after < before * 0.6, `there are far fewer runs (${before} to ${after})`);
