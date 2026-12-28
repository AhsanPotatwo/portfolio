// makes the game's font, squimble.ttf, out of the letters drawn in squimble.txt:
//   node assets/squimble-quest/fonts/make-font.js
// the letters are shaped like the squimble: big heads on stubby legs (the bars of A, E, H and R sit low),
// wide and round with one notch at each corner, and little feet kicked out on a, d, l, t and u.
// each block of the .txt is a row of characters with their pictures under them, # for ink, spaces between.
// to change a letter change its picture, or add a new one to the end of a block, and run this again.
// setText() in js/squimble-quest/utils.js keeps the pixels sharp
const fs = require('fs');

// all in font pixels:
//   em       how many go into the text size (so at size 20 each is 2 game px, a ui pixel)
//   above    rows of a picture above the baseline. the rest hang below it
//   ascent, descent  the line's height. text in the middle of something has its baseline half of
//                    ascent - descent below the middle, which is even so that's a whole pixel
//   gap      between letters
//   space    how wide a space is
//   kern     the most a pair with a hole between them (To, r.) is pulled together
const FONT = { name: 'Squimble', em: 10, above: 7, ascent: 8, descent: 2, gap: 1, space: 3, kern: 1 };
// font units in a font pixel
const UNIT = 100;

// { character: its rows } from a .txt
function readLetters(words) {
  const letters = {};
  for (const block of words.trim().split(/\r?\n\s*\r?\n/)) {
    const [names, ...rows] = block.split(/\r?\n/).map((row) => row.trim().split(/\s+/));
    names.forEach((name, i) => {
      const picture = rows.map((row) => row[i]);
      if ([...name].length !== 1 || letters[name]) throw new Error(`"${name}" should be one character, drawn once`);
      if (picture.some((row) => row?.length !== picture[0].length || /[^.#]/.test(row))) throw new Error(`"${name}" has rows of different widths, or something that isn't . or #`);
      letters[name] = picture;
    });
  }
  return letters;
}

// the edges round a picture's pixels joined into loops, clockwise round ink and anticlockwise round
// holes. one shape instead of a square a pixel, so there are no hairline gaps between them
function outlines(rows, above) {
  const ink = (x, y) => rows[y]?.[x] === '#';
  const edges = new Map();
  const add = (x1, y1, x2, y2) => {
    const key = `${x1},${y1}`;
    if (!edges.has(key)) edges.set(key, []);
    edges.get(key).push([x2, y2]);
  };
  rows.forEach((row, y) => [...row].forEach((_, x) => {
    if (!ink(x, y)) return;
    if (!ink(x, y - 1)) add(x, y, x + 1, y);
    if (!ink(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!ink(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!ink(x - 1, y)) add(x, y + 1, x, y);
  }));
  const loops = [];
  for (const [start, ends] of edges) {
    while (ends.length) {
      const loop = [];
      let [x, y] = start.split(',').map(Number);
      let from = null;
      do {
        const next = edges.get(`${x},${y}`);
        // where two pixels only touch at a corner, turn right to stay on the same one
        const right = from && next.findIndex(([nx, ny]) => nx - x === -(y - from[1]) && ny - y === x - from[0]);
        const [to] = next.splice(right > 0 ? right : 0, 1);
        // only the corners
        if (!from || (to[0] - x) * (y - from[1]) !== (to[1] - y) * (x - from[0])) loop.push([x, y]);
        from = [x, y];
        [x, y] = to;
      } while (`${x},${y}` !== start);
      loops.push(loop.map(([px, py]) => [px * UNIT, (above - py) * UNIT]));
    }
  }
  return loops;
}

// how far to pull two letters together, in font pixels: until they're `gap` apart where they're
// closest, looking a row up and down too so corners don't touch
function kerning(a, b) {
  const { gap, kern } = FONT;
  let closest = Infinity;
  a.forEach((row, y) => {
    const end = row.lastIndexOf('#');
    if (end < 0) return;
    for (const other of [b[y - 1], b[y], b[y + 1]]) {
      const start = other?.indexOf('#') ?? -1;
      if (start >= 0) closest = Math.min(closest, row.length - 1 - end + gap + start);
    }
  });
  return closest === Infinity ? 0 : Math.min(kern, Math.max(0, closest - gap));
}

// ---------- the font file ----------
// https://learn.microsoft.com/typography/opentype/spec, with only the tables a browser needs

const u16 = (...values) => Buffer.from(values.flatMap((v) => [(v >> 8) & 255, v & 255]));
const u32 = (...values) => Buffer.from(values.flatMap((v) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]));
const padded = (buffer) => Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4)]);
function checksum(buffer) {
  const whole = padded(buffer);
  let sum = 0;
  for (let i = 0; i < whole.length; i += 4) sum = (sum + whole.readUInt32BE(i)) >>> 0;
  return sum;
}
// the three numbers a table of n sorted things of `size` bytes starts with
function searchRange(n, size) {
  const power = Math.floor(Math.log2(n));
  return [2 ** power * size, power, (n - 2 ** power) * size];
}

function glyphData(loops) {
  if (!loops.length) return Buffer.alloc(0);
  const points = loops.flat();
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  let last = -1;
  const ends = loops.map((loop) => (last += loop.length));
  const steps = (values) => u16(...values.map((v, i) => v - (values[i - 1] ?? 0)));
  return padded(Buffer.concat([
    u16(loops.length, Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), ...ends, 0),
    Buffer.alloc(points.length, 1), steps(xs), steps(ys),
  ]));
}

function makeFont(letters) {
  const { name, em, above, ascent, descent, gap, space } = FONT;
  const chars = Object.keys(letters);
  // a box for characters that aren't drawn, then the characters in order
  const missing = Array.from({ length: above }, (_, y) => (y === 0 || y === above - 1 ? '####' : '#..#'));
  const spaces = [32, 160].map((code) => ({ rows: [], code, w: space }));
  const glyphs = [{ rows: missing }, ...[...spaces, ...chars.map((char) => ({ rows: letters[char], code: char.codePointAt(0) }))].sort((a, b) => a.code - b.code)];
  for (const glyph of glyphs) {
    glyph.w ??= glyph.rows[0].length + gap;
    glyph.loops = outlines(glyph.rows, above);
    glyph.data = glyphData(glyph.loops);
    glyph.left = Math.min(...glyph.loops.flat().map(([x]) => x), Infinity);
    if (glyph.left === Infinity) glyph.left = 0;
  }
  const points = glyphs.flatMap(({ loops }) => loops.flat());
  const box = [Math.min(...points.map(([x]) => x)), Math.min(...points.map(([, y]) => y)), Math.max(...points.map(([x]) => x)), Math.max(...points.map(([, y]) => y))];
  const widest = Math.max(...glyphs.map(({ w }) => w)) * UNIT;

  // letters and the full stops and commas after them. numbers aren't, so they line up in columns
  const pairs = [];
  glyphs.forEach((a, i) => glyphs.forEach((b, j) => {
    const [one, two] = [a, b].map(({ code }) => (code ? String.fromCodePoint(code) : ' '));
    if (!/[A-Za-z]/.test(one) || !/[A-Za-z.,…]/.test(two)) return;
    const pull = kerning(a.rows, b.rows);
    if (pull) pairs.push([i, j, -pull * UNIT]);
  }));

  // runs of characters next to each other, and the end mark the format wants
  const runs = [];
  glyphs.forEach(({ code }, i) => {
    if (!code) return;
    const run = runs.at(-1);
    if (run && run.end + 1 === code && run.glyph + code - run.start === i) run.end = code;
    else runs.push({ start: code, end: code, glyph: i });
  });
  runs.push({ start: 0xffff, end: 0xffff, glyph: 0x10000 });
  const cmap = u16(4, 16 + runs.length * 8, 0, runs.length * 2, ...searchRange(runs.length, 2), ...runs.map((run) => run.end), 0,
    ...runs.map((run) => run.start), ...runs.map((run) => run.glyph - run.start), ...runs.map(() => 0));

  const strings = [[1, name], [2, 'Regular'], [3, `${name} 1`], [4, name], [5, 'Version 1.0'], [6, name.replace(' ', '')]].map(([id, words]) => [id, Buffer.from(words, 'utf16le').swap16()]);
  let at = 0;
  const names = strings.map(([id, words]) => {
    at += words.length;
    return u16(3, 1, 0x409, id, words.length, at - words.length);
  });

  let offset = 0;
  const offsets = [0, ...glyphs.map(({ data }) => (offset += data.length))];
  const tables = {
    'OS/2': Buffer.concat([
      u16(4, Math.round(glyphs.reduce((sum, { w }) => sum + w, 0) / glyphs.length) * UNIT, 400, 5, 0, 650, 600, 0, 75, 650, 600, 0, 350, UNIT, 300, 0),
      Buffer.alloc(10), u32(1, 0, 0, 0), Buffer.from('SQMB'),
      u16(0x40, 32, Math.max(...chars.map((char) => char.codePointAt(0))), ascent * UNIT, -descent * UNIT, 0, ascent * UNIT, descent * UNIT),
      u32(1, 0), u16((above - 2) * UNIT, above * UNIT, 0, 32, 2),
    ]),
    cmap: Buffer.concat([u16(0, 1, 3, 1), u32(12), cmap]),
    glyf: Buffer.concat(glyphs.map(({ data }) => data)),
    head: Buffer.concat([u32(0x10000, 0x10000, 0, 0x5f0f3cf5), u16(3, em * UNIT), Buffer.alloc(16), u16(...box, 0, em, 2, 1, 0)]),
    hhea: Buffer.concat([u32(0x10000), u16(ascent * UNIT, -descent * UNIT, 0, widest, 0, 0, box[2], 1, 0, 0, 0, 0, 0, 0, 0, glyphs.length)]),
    hmtx: u16(...glyphs.flatMap(({ w, left }) => [w * UNIT, left])),
    kern: u16(0, 1, 0, 14 + pairs.length * 6, 1, pairs.length, ...searchRange(pairs.length, 6), ...pairs.flat()),
    loca: u32(...offsets),
    maxp: Buffer.concat([u32(0x10000), u16(glyphs.length, Math.max(...glyphs.map(({ loops }) => loops.flat().length)), Math.max(...glyphs.map(({ loops }) => loops.length)), 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0)]),
    name: Buffer.concat([u16(0, strings.length, 6 + strings.length * 12), ...names, ...strings.map(([, words]) => words)]),
    post: Buffer.concat([u32(0x30000, 0), u16(-UNIT, UNIT), u32(0, 0, 0, 0, 0)]),
  };
  const tags = Object.keys(tables);
  let start = 12 + tags.length * 16;
  const directory = tags.map((tag) => {
    const entry = Buffer.concat([Buffer.from(tag), u32(checksum(tables[tag]), start, tables[tag].length)]);
    start += padded(tables[tag]).length;
    return entry;
  });
  const file = Buffer.concat([u32(0x10000), u16(tags.length, ...searchRange(tags.length, 16)), ...directory, ...tags.map((tag) => padded(tables[tag]))]);
  // the whole file's checksum goes in head
  const head = directory[tags.indexOf('head')].readUInt32BE(8);
  file.writeUInt32BE((0xb1b0afba - checksum(file)) >>> 0, head + 8);
  return file;
}

module.exports = { readLetters, makeFont };

if (require.main === module) {
  const letters = readLetters(fs.readFileSync(`${__dirname}/squimble.txt`, 'utf8'));
  const file = makeFont(letters);
  fs.writeFileSync(`${__dirname}/squimble.ttf`, file);
  console.log(`${Object.keys(letters).length} characters, ${Math.round(file.length / 1024)} KB`);
}
