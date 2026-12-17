// Help > Art guide: how to draw tiles, walls, objects and characters for the game, what size and shape
// the files have to be, and how to put them in, as pages of pictures in a GuideWindow (ui.js). every
// picture in it is the game's own art drawn the way the game draws it (dual grid pieces by
// drawDualCorner(), variants by tileImageAt(), objects by drawArt()), so it stays true as the art
// changes. the words are in openArtGuide(), the drawings below it

// ---------- drawing helpers, in screen px ----------

// tile kind `name` filling an s px square at x, y: its picture for spot col, row (variants pick by
// it, like on the map), a dual grid tile's whole piece, or its colour
function guideTile(name, x, y, s, col = 0, row = 0) {
  const type = TILE_TYPES[name];
  if (!type) return;
  const whole = type.dualTiles?.whole;
  const img = type.img ? tileImageAt(type, col, row) : whole?.[tileHash(col, row) % whole.length];
  noStroke();
  if (img) image(img, x, y, s, s);
  else {
    fill(type.fill);
    rect(x, y, s, s);
  }
}

// a picture (art.js) with its anchor at x, y, zoom screen px a picture px. gives back its size on
// screen, or null until it's loaded
function guideArt(art, x, y, zoom, options = {}) {
  if (!artLoaded(art)) return null;
  drawArt(art, Math.round(x), Math.round(y), { ...options, sx: zoom / art.scale, sy: zoom / art.scale });
  const { w, h } = frameSize(art);
  return { w: w * zoom, h: h * zoom };
}

// an object kind's picture
function objectArt(name) {
  const type = OBJECT_TYPES[name];
  return type ? getArt(type.image, 'object', name) : null;
}

// a little map drawn the way the game draws one, s px a tile: rows are strings of legend letters (a
// letter not in it is empty), objects [name, col, row] with col, row its top left tile, people
// [col, row] the player's look standing on that tile. standing things sort by their feet, like the game
function guideScene({ legend, rows, objects = [], people = [] }, x, y, s) {
  const cols = rows[0].length;
  // outside it carries on as its edge, so pieces don't round off at the drawing's border
  const map = { get: (col, row) => TILE_TYPES[legend[rows[constrain(row, 0, rows.length - 1)][constrain(col, 0, cols - 1)]]] ?? null };
  drawingContext.save();
  drawingContext.beginPath();
  drawingContext.rect(x, y, cols * s, rows.length * s);
  drawingContext.clip();
  rows.forEach((line, row) => {
    for (let col = 0; col < cols; col++) {
      const type = map.get(col, row);
      if (type && !type.dualTiles) guideTile(type.name, x + col * s, y + row * s, s, col, row);
    }
  });
  // dual grid pieces on the grid half a tile off, at every corner (dualgrid.js)
  for (let row = 0; row <= rows.length; row++) {
    for (let col = 0; col <= cols; col++) drawDualCorner(map, col, row, (h) => x + (h * s) / 2, (h) => y + (h * s) / 2);
  }
  const things = [
    ...objects.map(([name, col, row]) => {
      const type = OBJECT_TYPES[name];
      return type && { art: objectArt(name), x: x + (col + type.width / 2) * s, y: y + (row + type.height) * s };
    }),
    ...people.map(([col, row]) => ({ art: lookArt(PLAYER.look), x: x + (col + 0.5) * s, y: y + (row + 1) * s })),
  ].filter(Boolean).sort((a, b) => a.y - b.y);
  for (const thing of things) guideArt(thing.art, thing.x, thing.y, ((thing.art?.scale ?? ART_SCALE) * s) / TILE, { frame: 0 });
  drawingContext.restore();
}

function guideWords(words, x, y, { align = LEFT, colour = EDITOR_COLOURS.dimText, size = 10, valign = CENTER } = {}) {
  noStroke();
  fill(colour);
  setText(size, BOLD, align, valign);
  text(words, Math.round(x), Math.round(y));
}

function guideArrow(x1, y1, x2, y2, colour = EDITOR_COLOURS.picked) {
  stroke(colour);
  strokeWeight(1.5);
  line(x1, y1, x2, y2);
  const a = Math.atan2(y2 - y1, x2 - x1);
  for (const turn of [-0.5, 0.5]) line(x2, y2, x2 - 6 * Math.cos(a + turn), y2 - 6 * Math.sin(a + turn));
  noStroke();
}

function guideOutline(x, y, w, h, colour = EDITOR_COLOURS.picked, dashed = false) {
  noFill();
  stroke(colour);
  strokeWeight(1);
  if (dashed) drawingContext.setLineDash([4, 3]);
  rect(Math.round(x) + 0.5, Math.round(y) + 0.5, w - 1, h - 1);
  drawingContext.setLineDash([]);
  noStroke();
}

// lines every step px over a cols x rows box
function guideGrid(x, y, cols, rows, step, colour) {
  stroke(colour);
  strokeWeight(1);
  for (let c = 0; c <= cols; c++) line(x + c * step + 0.5, y, x + c * step + 0.5, y + rows * step);
  for (let r = 0; r <= rows; r++) line(x, y + r * step + 0.5, x + cols * step, y + r * step + 0.5);
  noStroke();
}

// a bracket down the side of y0 to y1 at x, with words beside it
function guideBracket(x, y0, y1, words, colour = EDITOR_COLOURS.text) {
  stroke(colour);
  strokeWeight(1);
  line(x + 0.5, y0 + 1, x + 0.5, y1 - 1);
  line(x - 3, y0 + 1.5, x + 0.5, y0 + 1.5);
  line(x - 3, y1 - 1.5, x + 0.5, y1 - 1.5);
  noStroke();
  guideWords(words, x + 6, (y0 + y1) / 2, { colour });
}

// "Do" or "Don't" over a picture
function guideVerdict(good, x, y) {
  guideWords(good ? 'Do' : "Don't", x, y, { colour: good ? '#7bd88f' : EDITOR_COLOURS.erase, size: 11 });
}

// a copy of real art spoilt the ways that make pixel art look rushed or machine made, for the Don'ts:
// 'outline' rings it in black, 'specks' scatters lone pixels over it. a px bigger all round, for the
// outline. made once a picture
const SPOILT_ART = new Map();
function spoiltArt(img, how) {
  if (!img || img.width <= 1) return null;
  if (!SPOILT_ART.has(img)) SPOILT_ART.set(img, {});
  const made = SPOILT_ART.get(img);
  if (made[how]) return made[how];
  img.loadPixels();
  const src = img.pixels;
  const w = img.width + 2;
  const h = img.height + 2;
  const alpha = (x, y) => (x < 0 || y < 0 || x >= img.width || y >= img.height ? 0 : src[(y * img.width + x) * 4 + 3]);
  const out = createImage(w, h);
  out.loadPixels();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const from = (y - 1) * img.width + (x - 1);
      if (alpha(x - 1, y - 1) > 0) for (let k = 0; k < 4; k++) out.pixels[i + k] = src[from * 4 + k];
      else if (how === 'outline' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => alpha(x - 1 + dx, y - 1 + dy) > 0)) out.pixels.set([18, 14, 22, 255], i);
    }
  }
  if (how === 'specks') {
    for (let n = 0; n < (img.width * img.height) / 10; n++) {
      const k = tileHash(n, 7);
      const x = k % img.width;
      const y = (k >>> 8) % img.height;
      if (alpha(x, y) === 0) continue;
      const i = ((y + 1) * w + x + 1) * 4;
      const by = k & 0x10000 ? 45 : -45;
      for (let c = 0; c < 3; c++) out.pixels[i + c] = constrain(out.pixels[i + c] + by, 0, 255);
    }
  }
  out.updatePixels();
  made[how] = out;
  return out;
}

// draws a spoilt copy lined up with where the picture would go, top left x, y
function drawSpoilt(img, how, x, y, zoom) {
  const out = spoiltArt(img, how);
  if (out) image(out, x - zoom, y - zoom, out.width * zoom, out.height * zoom);
}

// a file's settings as shown in it: only the ones that differ from defaults
function fileSettings(type, defaults) {
  return Object.fromEntries(Object.keys(defaults).filter((key) => JSON.stringify(type[key]) !== JSON.stringify(defaults[key])).map((key) => [key, type[key]]));
}

// a dark box with lines of text in it, like a file
function guideCode(title, lines, x, y, w, h) {
  noStroke();
  fill(EDITOR_COLOURS.well);
  rect(x, y, w, h, 3);
  guideWords(title, x + 8, y + 10, { colour: EDITOR_COLOURS.text });
  setText(10, NORMAL, LEFT, TOP);
  fill('#b8c4d8');
  lines.slice(0, Math.floor((h - 24) / 12)).forEach((words, i) => text(fitText(words, w - 16), x + 8, y + 22 + i * 12));
}

// ---------- the pages' drawings. each takes the top left and width of its block ----------

// Basics: one tile's picture zoomed in, the same tile in the game, and things beside each other at the
// size the game draws them
function drawArtScale(x, y) {
  const flag = TILE_TYPES.flagstones;
  guideWords('Your picture: 16 x 16 px', x, y + 6, { colour: EDITOR_COLOURS.text });
  guideTile('flagstones', x, y + 18, 128);
  guideGrid(x, y + 18, 16, 16, 8, 'rgba(0, 0, 0, 0.25)');
  guideWords('(zoomed in, a square a pixel)', x, y + 158);
  guideArrow(x + 136, y + 82, x + 170, y + 82);
  guideWords('In the game', x + 178, y + 6, { colour: EDITOR_COLOURS.text });
  if (flag) guideTile('flagstones', x + 178, y + 66, 32);
  guideWords('32 x 32', x + 178, y + 108);
  guideWords('each pixel 2 x 2', x + 178, y + 122);

  // a row of things at their real size on a floor of tiles
  const left = x + 290;
  const floor = y + 150;
  guideWords('Real size, on tiles', left, y + 6, { colour: EDITOR_COLOURS.text });
  guideGrid(left, floor - 128, 9, 4, 32, 'rgba(255, 255, 255, 0.08)');
  for (let c = 0; c < 9; c++) guideTile('flagstones', left + c * 32, floor, 32, c, 0);
  const things = [
    ['player', lookArt(PLAYER.look), left + 16],
    ['door', objectArt('door-castle'), left + 88],
    ['crates', objectArt('crates'), left + 176],
    ['bench', objectArt('bench'), left + 256],
  ];
  for (const [words, art, at] of things) {
    const size = guideArt(art, at, floor + 16, 2, { frame: 0 });
    if (!size) continue;
    guideWords(words, at, floor + 42, { align: CENTER, colour: EDITOR_COLOURS.text });
    guideWords(`${size.w / 2} x ${size.h / 2}`, at, floor + 54, { align: CENTER });
  }
}

// Basics: the front and a little above, labelled on real pictures
function drawArtView(x, y) {
  const crates = guideArt(objectArt('crates'), x + 60, y + 128, 3);
  if (crates) {
    guideArrow(x + 150, y + 30, x + 60 + 7 * 3, y + 128 - 20 * 3);
    guideWords('tops: seen from above,', x + 154, y + 26, { colour: EDITOR_COLOURS.text });
    guideWords('lighter, they face the sky', x + 154, y + 38);
    guideArrow(x + 150, y + 110, x + 60 + 7 * 3, y + 128 - 6 * 3);
    guideWords('fronts: face you', x + 154, y + 106, { colour: EDITOR_COLOURS.text });
    guideWords('a little darker', x + 154, y + 118);
  }
  const houseX = x + 400;
  const house = guideArt(objectArt('house'), houseX, y + 128, 1);
  if (house) {
    guideArrow(houseX + 70, y + 24, houseX + 30, y + 48);
    guideWords('roof', houseX + 74, y + 22, { colour: EDITOR_COLOURS.text });
    guideArrow(houseX + 70, y + 96, houseX + 34, y + 104);
    guideWords('front wall', houseX + 74, y + 94, { colour: EDITOR_COLOURS.text });
  }
}

// Basics: clean art beside the same art spoilt
function drawArtDos(x, y) {
  const flag = TILE_TYPES.flagstones?.img;
  const crates = objectArt('crates');
  const top = y + 18;
  guideVerdict(true, x, y + 6);
  if (flag) image(flag, x, top, 80, 80);
  guideVerdict(false, x + 100, y + 6);
  if (flag) drawSpoilt(flag, 'specks', x + 100, top, 5);
  guideWords('lone specks of noise', x + 100, top + 92);
  if (artLoaded(crates)) {
    guideVerdict(true, x + 260, y + 6);
    image(crates.img, x + 260, top, 64, 80);
    guideVerdict(false, x + 360, y + 6);
    drawSpoilt(crates.img, 'outline', x + 360, top, 2);
    guideWords('black outline', x + 360, top + 92);
  }
}

// Floors: one picture, then lots of it side by side
function drawFloorRepeat(x, y) {
  const img = TILE_TYPES.flagstones?.img;
  if (!img) return;
  guideWords('one picture', x, y + 6, { colour: EDITOR_COLOURS.text });
  image(img, x, y + 18, 64, 64);
  guideArrow(x + 74, y + 50, x + 104, y + 50);
  guideWords('side by side, its edges meet the opposite edges', x + 112, y + 6, { colour: EDITOR_COLOURS.text });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 8; c++) image(img, x + 112 + c * 32, y + 18 + r * 32, 32, 32);
  guideOutline(x + 112 + 3 * 32, y + 18 + 32, 32, 32);
  guideWords('if the left edge doesn\'t carry on from the right one, a grid shows', x + 112, y + 124);
}

// Floors: a tile's texture and variants, and a patch of it picking between them like the map does
function drawFloorVariants(x, y) {
  const type = TILE_TYPES.flagstones;
  if (!type?.img) return;
  [type.img, ...type.variantImgs].forEach((img, i) => {
    image(img, x + i * 58, y + 4, 48, 48);
    guideWords(i === 0 ? 'texture' : type.variants[i - 1].replace(type.name, ''), x + i * 58, y + 62, { size: 9 });
  });
  guideArrow(x + 236, y + 28, x + 266, y + 28);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) guideTile('flagstones', x + 276 + c * 32, y + 4 + r * 32, 32, c, r);
  guideWords('each spot always shows the same one', x + 276, y + 112);
}

// Floors: frames playing in turn (four dance floor tiles standing in for them)
function drawFloorFrames(x, y) {
  const names = ['dance-pink', 'dance-cyan', 'dance-amber', 'dance-violet'].filter((name) => TILE_TYPES[name]?.img);
  if (names.length === 0) return;
  const now = Math.floor(millis() / 400) % names.length;
  names.forEach((name, i) => {
    guideTile(name, x + i * 52, y + 8, 32);
    if (i === now) guideOutline(x + i * 52 - 3, y + 5, 38, 38);
    guideWords(i === 0 ? 'texture' : `frame ${i + 1}`, x + i * 52, y + 52, { size: 9 });
  });
  guideArrow(x + 214, y + 24, x + 244, y + 24);
  guideTile(names[now], x + 254, y, 48);
  guideWords('every Frame time ms the next one', x + 312, y + 18, { colour: EDITOR_COLOURS.text });
  guideWords('the whole map\'s tiles of it change together', x + 312, y + 32);
}

// Floors: a road whose line is its own tile, with pavement blending on either side
function drawFloorLines(x, y) {
  guideScene({ legend: { s: 'sidewalk', r: 'city-road', l: 'road-line-across' }, rows: ['ssssssssss', 'rrrrrrrrrr', 'llllllllll', 'rrrrrrrrrr', 'ssssssssss'] }, x, y, 32);
  guideBracket(x + 330, y + 64, y + 96, 'road-line-across: its own tile');
  guideBracket(x + 330, y + 32, y + 64, 'city-road, 3 variants');
  guideBracket(x + 330, y, y + 32, 'sidewalk: dual grid');
}

// Blending: the dual grid toy. dirt with grass where it's ticked, what the map stores on the left and
// what's drawn on the right. clicking a tile flips it, pointing at a corner shows the piece drawn there
const DUAL_TOY = {
  cols: 8,
  rows: 5,
  small: 18,
  big: 32,
  gap: 34,
  grass: new Set(['2,1', '3,1', '4,1', '1,2', '2,2', '3,2', '4,2', '5,2', '2,3', '3,3', '6,3']),
};

function dualToyRows() {
  const { cols, rows, grass } = DUAL_TOY;
  return Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => (grass.has(`${c},${r}`) ? 'g' : 'd')).join(''));
}

function drawDualToy(x, y) {
  const T = DUAL_TOY;
  const C = EDITOR_COLOURS;
  const top = y + 18;
  const bigX = x + T.cols * T.small + T.gap;
  const rows = dualToyRows();
  guideWords('What the map stores', x, y + 6, { colour: C.text });
  guideWords('What\'s drawn', bigX, y + 6, { colour: C.text });
  noStroke();
  rows.forEach((line, r) => [...line].forEach((ch, c) => {
    fill(TILE_TYPES[ch === 'g' ? 'grass' : 'dirt']?.fill ?? '#888');
    rect(x + c * T.small, top + r * T.small, T.small, T.small);
  }));
  guideGrid(x, top, T.cols, T.rows, T.small, 'rgba(0, 0, 0, 0.35)');
  guideWords('one name a tile', x, top + T.rows * T.small + 12);
  guideArrow(x + T.cols * T.small + 6, top + 40, bigX - 6, top + 40);
  guideScene({ legend: { g: 'grass', d: 'dirt' }, rows }, bigX, top, T.big);
  guideGrid(bigX, top, T.cols, T.rows, T.big, 'rgba(255, 255, 255, 0.15)');
  // the dual grid, through the tiles' middles: each of its squares is one piece
  stroke(C.accent);
  strokeWeight(1);
  drawingContext.setLineDash([3, 3]);
  for (let c = 0; c < T.cols; c++) line(bigX + (c + 0.5) * T.big, top, bigX + (c + 0.5) * T.big, top + T.rows * T.big);
  for (let r = 0; r < T.rows; r++) line(bigX, top + (r + 0.5) * T.big, bigX + T.cols * T.big, top + (r + 0.5) * T.big);
  drawingContext.setLineDash([]);
  noStroke();
  guideWords('dashed: the dual grid, half a tile off', bigX, top + T.rows * T.big + 12);

  // the corner under the mouse
  const infoX = bigX + T.cols * T.big + 18;
  const mx = Input.mouse.x - bigX;
  const my = Input.mouse.y - top;
  const col = Math.round(mx / T.big);
  const row = Math.round(my / T.big);
  const inside = mx > -T.big / 2 && my > -T.big / 2 && mx < (T.cols + 0.5) * T.big && my < (T.rows + 0.5) * T.big;
  if (!inside) {
    guideWords('Point at a corner', infoX, top + 6, { colour: C.text });
    guideWords('where four tiles', infoX, top + 20);
    guideWords('meet', infoX, top + 32);
    guideWords('Click a tile to', infoX, top + 60, { colour: C.text });
    guideWords('paint grass', infoX, top + 74);
    return;
  }
  // past the edge counts as the edge tile, as guideScene() draws it
  const isGrass = (c, r) => rows[constrain(r, 0, T.rows - 1)][constrain(c, 0, T.cols - 1)] === 'g';
  const bits = (isGrass(col - 1, row - 1) ? 8 : 0) | (isGrass(col, row - 1) ? 4 : 0) | (isGrass(col - 1, row) ? 2 : 0) | (isGrass(col, row) ? 1 : 0);
  guideOutline(bigX + (col - 0.5) * T.big - 1, top + (row - 0.5) * T.big - 1, T.big + 2, T.big + 2, C.picked);
  guideOutline(x + (col - 1) * T.small, top + (row - 1) * T.small, T.small * 2, T.small * 2, C.picked);
  const pieces = TILE_TYPES.grass?.dualTiles;
  fill(C.well);
  rect(infoX, top, 48, 48);
  if (pieces && bits) image(bits === 0b1111 ? pieces.whole[0] : pieces[bits], infoX, top, 48, 48);
  for (let j = 0; j < 4; j++) {
    fill(bits & (0b1000 >> j) ? '#7bd88f' : C.edge);
    rect(infoX + 56 + (j % 2) * 12, top + Math.floor(j / 2) * 12, 11, 11);
  }
  guideWords('grass quarters', infoX + 56, top + 34, { size: 9 });
  wrapText(bits ? `the ${DUAL_PIECE_NAMES[bits]} piece` : 'no grass: no piece', 100).forEach((words, i) => guideWords(words, infoX, top + 62 + i * 13, { colour: C.text }));
}

function clickDualToy(mx, my) {
  const T = DUAL_TOY;
  const bigX = T.cols * T.small + T.gap;
  const at = mx < bigX ? [mx / T.small, (my - 18) / T.small] : [(mx - bigX) / T.big, (my - 18) / T.big];
  const [c, r] = at.map(Math.floor);
  if (c < 0 || r < 0 || c >= T.cols || r >= T.rows) return;
  const key = `${c},${r}`;
  if (T.grass.has(key)) T.grass.delete(key);
  else T.grass.add(key);
}

// Blending: a tileset's parts, on the grass one
function drawTilesetParts(x, y) {
  const type = TILE_TYPES.grass?.dualTiles ? TILE_TYPES.grass : Object.values(TILE_TYPES).find((t) => t.dualTiles);
  const img = type?.textureImg;
  if (!img || img.width <= 1) return;
  const zoom = Math.floor(128 / img.width) || 1;
  const piece = (img.width / 4) * zoom;
  noStroke();
  fill(EDITOR_COLOURS.well);
  rect(x, y, img.width * zoom, img.height * zoom);
  image(img, x, y, img.width * zoom, img.height * zoom);
  guideOutline(x - 1, y - 1, piece * 4 + 2, piece * 4 + 2, EDITOR_COLOURS.picked);
  guideBracket(x + piece * 4 + 10, y, y + piece * 4, `the 16 pieces, in the layout above (${img.width / 4} px each)`);
  if (img.height > img.width) {
    guideOutline(x - 1, y + piece * 4 + 1, piece * 4 + 2, img.height * zoom - piece * 4, EDITOR_COLOURS.accent, true);
    guideBracket(x + piece * 4 + 10, y + piece * 4, y + img.height * zoom, 'variant rows: whole pieces with', EDITOR_COLOURS.text);
    guideWords('flowers, stones, cracks. a see-through', x + piece * 4 + 16, y + piece * 4 + (img.height * zoom - piece * 4) / 2 + 14);
    guideWords('spot is skipped', x + piece * 4 + 16, y + piece * 4 + (img.height * zoom - piece * 4) / 2 + 28);
  }
  guideWords(`${type.texture}: ${img.width} x ${img.height}`, x, y + img.height * zoom + 12);
}

// Blending: where edges have to cross a piece's sides, on three real pieces
function drawPieceRules(x, y) {
  const pieces = TILE_TYPES.grass?.dualTiles;
  if (!pieces) return;
  const size = 96;
  const C = EDITOR_COLOURS;
  [[0b0011, 'top edge'], [0b0001, 'top left corner'], [0b0111, 'inside corner']].forEach(([bits, words], i) => {
    const left = x + i * (size + 40);
    fill(C.well);
    rect(left, y, size, size);
    image(pieces[bits], left, y, size, size);
    stroke('rgba(255, 255, 255, 0.35)');
    strokeWeight(1);
    drawingContext.setLineDash([3, 3]);
    line(left + size / 2, y, left + size / 2, y + size);
    line(left, y + size / 2, left + size, y + size / 2);
    drawingContext.setLineDash([]);
    noStroke();
    // where an edge leaves each side: halfway along it
    fill(C.picked);
    for (const [ex, ey] of [[0, 0.5], [1, 0.5], [0.5, 0], [0.5, 1]]) {
      const b = bits;
      const a = ex === 0 ? [8, 2] : ex === 1 ? [4, 1] : ey === 0 ? [8, 4] : [2, 1];
      if (Boolean(b & a[0]) !== Boolean(b & a[1])) circle(left + ex * size, y + ey * size, 7);
    }
    guideWords(words, left, y + size + 12);
  });
  guideWords('edges leave each side halfway', x + 3 * (size + 40), y + 30, { colour: C.text });
  guideWords('(the dots), so pieces meet', x + 3 * (size + 40), y + 44);
  guideWords('with no seams', x + 3 * (size + 40), y + 58);
}

// Walls: real walls from the maps, each tile coloured down the side by what it is to the light, in
// View > Tile heights' colours (HEIGHT_KEY in lighteditor.js)
const GUIDE_WALLS = [
  { title: 'Castle', note: 'top: normal', legend: { w: 'wall', t: 'castle-wall-top', f: 'castle-wall', b: 'castle-wall-base', s: 'flagstones' }, rows: ['www', 'www', 'ttt', 'fff', 'fff', 'bbb', 'sss', 'sss'] },
  { title: 'Cave', note: 'top: 96 px', legend: { r: 'cave-rock', t: 'cave-wall-top', f: 'cave-wall', o: 'cave-wall-ore', b: 'cave-wall-base', s: 'cave-floor' }, rows: ['rrr', 'rrr', 'rrr', 'ttt', 'fof', 'bbb', 'sss', 'sss'] },
  { title: 'Barrier', note: 'top: 64 px', legend: { m: 'training-mat', r: 'barrier', t: 'barrier-face-top', f: 'barrier-face' }, rows: ['mmm', 'mmm', 'rrr', 'ttt', 'fff', 'mmm', 'mmm', 'mmm'] },
  { title: 'Dais', note: 'ledge', legend: { d: 'dais', f: 'dais-front', s: 'flagstones' }, rows: ['sss', 'sss', 'ddd', 'ddd', 'ddd', 'fff', 'sss', 'sss'] },
];

function wallKind(type) {
  if (!type) return null;
  if (reachesCeiling(type)) return 'top';
  if (tileHeight(type) > 0) return 'low';
  if (wallFace(type)) return type.ledge ? 'ledge' : 'face';
  return null;
}

function drawWallStacks(x, y) {
  const s = 32;
  GUIDE_WALLS.forEach((wall, i) => {
    const left = x + i * 112;
    guideScene(wall, left + 8, y, s);
    wall.rows.forEach((line, row) => {
      const kind = wallKind(TILE_TYPES[wall.legend[line[0]]]);
      fill(...(kind ? HEIGHT_KEY[kind][1] : [60, 64, 74]));
      rect(left, y + row * s, 5, s);
    });
    guideWords(wall.title, left, y + wall.rows.length * s + 12, { colour: EDITOR_COLOURS.text });
    guideWords(wall.note, left, y + wall.rows.length * s + 25);
  });
  const keyX = x + 4 * 112;
  ['top', 'low', 'face', 'ledge'].forEach((kind, i) => {
    fill(...HEIGHT_KEY[kind][1]);
    rect(keyX, y + 4 + i * 18, 10, 10);
    guideWords(HEIGHT_KEY[kind][0], keyX + 16, y + 9 + i * 18, { colour: EDITOR_COLOURS.text });
  });
  fill(60, 64, 74);
  rect(keyX, y + 4 + 4 * 18, 10, 10);
  guideWords('Floor', keyX + 16, y + 9 + 4 * 18, { colour: EDITOR_COLOURS.text });
  guideWords('same colours as', keyX, y + 112);
  guideWords('View > Tile heights', keyX, y + 125);
}

// Walls: a cave wall, its faces counted up into its top's Height
function drawWallHeight(x, y) {
  const C = EDITOR_COLOURS;
  const wall = GUIDE_WALLS[1];
  const rows = wall.rows.slice(1, 7);
  guideScene({ ...wall, rows }, x, y, 32);
  guideBracket(x + 104, y + 64, y + 160, '3 face rows', C.text);
  guideWords('3 x 32 = 96 px of wall standing up', x + 110, y + 126);
  guideArrow(x + 130, y + 98, x + 130, y + 34);
  guideArrow(x + 130, y + 34, x + 102, y + 34);
  guideWords('so its top\'s Height is 96', x + 140, y + 28, { colour: C.text });
  guideWords('(tile box, Light tab)', x + 140, y + 42);
  guideBracket(x + 104, y + 160, y + 192, 'floor');
}

// Objects: a house's picture over its base, with where it's anchored
function drawObjectBase(x, y) {
  const C = EDITOR_COLOURS;
  const house = OBJECT_TYPES.house;
  const art = objectArt('house');
  const zoom = 2;
  const groundY = y + 200;
  const midX = x + 100;
  if (house && artLoaded(art)) {
    // a tile is TILE / ART_SCALE picture px
    const w = (house.width * TILE * zoom) / ART_SCALE;
    const d = (house.height * TILE * zoom) / ART_SCALE;
    guideArt(art, midX, groundY, zoom);
    fill(74, 123, 216, 70);
    rect(midX - w / 2, groundY - d, w, d);
    guideGrid(midX - w / 2, groundY - d, house.width, house.height, w / house.width, 'rgba(255, 255, 255, 0.5)');
    fill(C.picked);
    circle(midX, groundY, 8);
    guideWords(`base: Width ${house.width} x Depth ${house.height} tiles`, midX - w / 2, groundY + 14, { colour: C.text });
  }
  const textX = x + 230;
  guideArrow(textX - 6, groundY - 4, midX + 8, groundY - 2);
  guideWords('the picture\'s bottom middle sits here,', textX, groundY - 10, { colour: C.text });
  guideWords('on the middle of its base\'s front edge', textX, groundY + 4);
  guideWords('anything above the base (a roof, a tree\'s', textX, y + 40, { colour: C.text });
  guideWords('leaves) just draws higher, never stretched', textX, y + 54);
  // smaller things on their bases
  [['crates', textX + 40], ['boulder', textX + 150], ['chest', textX + 250]].forEach(([name, at]) => {
    const type = OBJECT_TYPES[name];
    const a = objectArt(name);
    if (!type || !artLoaded(a)) return;
    const w = type.width * 32;
    const d = type.height * 32;
    const ground = y + 160;
    fill(74, 123, 216, 70);
    rect(at - w / 2, ground - d, w, d);
    guideArt(a, at, ground, 2);
    fill(C.picked);
    circle(at, ground, 6);
    guideWords(`${name} ${type.width} x ${type.height}`, at, ground + 12, { align: CENTER });
  });
}

// Objects: standing things hide whoever's behind them, by their feet
function drawObjectStanding(x, y) {
  const legend = { s: 'flagstones' };
  const rows = ['sssss', 'sssss', 'sssss', 'sssss'];
  guideScene({ legend, rows, objects: [['crates', 1, 2]], people: [[2, 1]] }, x, y, 32);
  guideWords('feet behind its base: hidden', x, y + 140, { colour: EDITOR_COLOURS.text });
  guideScene({ legend, rows, objects: [['crates', 1, 1]], people: [[2, 2]] }, x + 200, y, 32);
  guideWords('feet in front: drawn over it', x + 200, y + 140, { colour: EDITOR_COLOURS.text });
  guideWords('Untick Standing for rugs and', x + 400, y + 40, { colour: EDITOR_COLOURS.text });
  guideWords('puddles: they lie under', x + 400, y + 54);
  guideWords('everyone', x + 400, y + 68);
}

// Objects: Base depth, the px of a picture that are its top seen from above
function drawObjectDepth(x, y) {
  [['boulder', x], ['crates', x + 200]].forEach(([name, at]) => {
    const type = OBJECT_TYPES[name];
    const art = objectArt(name);
    if (!type || !artLoaded(art)) return;
    const zoom = 3;
    const size = guideArt(art, at + 50, y + 130, zoom);
    if (!size) return;
    const depth = (type.shadowDepth / art.scale) * zoom;
    fill(255, 210, 63, 60);
    rect(at + 50 - size.w / 2, y + 130 - size.h, size.w, depth);
    guideBracket(at + 50 + size.w / 2 + 8, y + 130 - size.h, y + 130 - size.h + depth, `Base depth ${type.shadowDepth}`);
    guideWords(name, at + 50, y + 142, { align: CENTER });
  });
  guideWords('the yellow is its top seen from', x + 400, y + 50, { colour: EDITOR_COLOURS.text });
  guideWords('above (game px). only the rest', x + 400, y + 64);
  guideWords('stands up and casts a shadow', x + 400, y + 78);
}

// Objects: a picture, its glow picture, and the two at night
function drawObjectGlow(x, y) {
  const art = objectArt('house');
  const glowSetting = OBJECT_TYPES.house?.glowImage;
  const glow = glowSetting ? getArt(glowSetting, 'object', 'house') : null;
  if (!artLoaded(art)) return;
  const C = EDITOR_COLOURS;
  const size = 96;
  guideWords('Picture', x, y + 6, { colour: C.text });
  guideArt(art, x + size / 2, y + 18 + size, 1);
  guideWords('+', x + size + 14, y + 18 + size / 2, { colour: C.text, size: 14 });
  guideWords('Glow (same size)', x + 140, y + 6, { colour: C.text });
  fill(C.well);
  rect(x + 140, y + 18, size, size);
  guideArt(glow, x + 140 + size / 2, y + 18 + size, 1);
  guideWords('=', x + 140 + size + 14, y + 18 + size / 2, { colour: C.text, size: 14 });
  guideWords('At night', x + 280, y + 6, { colour: C.text });
  guideArt(art, x + 280 + size / 2, y + 18 + size, 1);
  fill(8, 10, 30, 190);
  rect(x + 280, y + 18, size, size);
  guideArt(glow, x + 280 + size / 2, y + 18 + size, 1);
  guideWords('only the windows,', x + 400, y + 50, { colour: C.text });
  guideWords('the rest see-through', x + 400, y + 64);
}

// Objects: a sheet of frames, numbered, beside it playing
function drawObjectSheet(x, y) {
  const setting = OBJECT_TYPES.chest?.openImage;
  const art = setting ? getArt(setting, 'object', 'chest') : null;
  if (!artLoaded(art)) return;
  const zoom = 3;
  const { w, h } = frameSize(art);
  image(art.img, x, y + 18, art.img.width * zoom, art.img.height * zoom);
  for (let f = 0; f < art.frames; f++) {
    guideOutline(x + f * w * zoom, y + 18, w * zoom, h * zoom, EDITOR_COLOURS.accent, true);
    guideWords(`${f + 1}`, x + (f + 0.5) * w * zoom, y + 8, { align: CENTER, colour: EDITOR_COLOURS.text });
  }
  guideWords(`chest-open.png: ${art.frames} frames across, ${w} x ${h} each`, x, y + 30 + h * zoom);
  const playX = x + art.img.width * zoom + 40;
  guideArrow(playX - 30, y + 18 + (h * zoom) / 2, playX - 6, y + 18 + (h * zoom) / 2);
  const frame = Math.min(art.frames - 1, Math.floor(((millis() / 1000) % 1.6) * 3));
  guideArt(art, playX + (w * zoom) / 2, y + 18 + h * zoom, zoom, { frame });
  guideWords('opening (slowed down)', playX, y + 8);
}

// Characters: the body's sheet with its frames and rows named, and the look walking each way
function drawCharacterSheet(x, y) {
  const part = PART_TYPES[PLAYER.look.parts.body];
  if (!part?.img || part.img.width <= 1) return;
  const C = EDITOR_COLOURS;
  const zoom = 2;
  const fw = part.img.width / part.frames;
  const fh = part.img.height / part.directions;
  const left = x + 44;
  const top = y + 18;
  fill(C.well);
  rect(left, top, part.img.width * zoom, part.img.height * zoom);
  image(part.img, left, top, part.img.width * zoom, part.img.height * zoom);
  stroke(C.accent);
  strokeWeight(1);
  drawingContext.setLineDash([3, 3]);
  for (let f = 1; f < part.frames; f++) line(left + f * fw * zoom + 0.5, top, left + f * fw * zoom + 0.5, top + part.img.height * zoom);
  for (let d = 1; d < part.directions; d++) line(left, top + d * fh * zoom + 0.5, left + part.img.width * zoom, top + d * fh * zoom + 0.5);
  drawingContext.setLineDash([]);
  noStroke();
  for (let f = 0; f < part.frames; f++) guideWords(`${f + 1}`, left + (f + 0.5) * fw * zoom, y + 8, { align: CENTER, colour: C.text });
  const facings = [['down', { x: 0, y: 1 }], ['left', { x: -1, y: 0 }], ['right', { x: 1, y: 0 }], ['up', { x: 0, y: -1 }]];
  facings.slice(0, part.directions).forEach(([words], d) => guideWords(words, x, top + (d + 0.5) * fh * zoom, { colour: C.text }));
  guideWords(`${part.frames} frames across, ${part.directions} directions down, ${fw} x ${fh} each`, left, top + part.img.height * zoom + 12);

  // walking, each way
  const art = lookArt(PLAYER.look, PLAYER.walkImage);
  const walkX = left + part.img.width * zoom + 50;
  guideWords('played as a walk', walkX, y + 8, { colour: C.text });
  facings.forEach(([words, facing], i) => {
    const at = walkX + 24 + i * 62;
    guideArt(art, at, top + 100, 2, { facing, time: millis() / 1000 });
    guideWords(words, at, top + 112, { align: CENTER });
  });
}

// Characters: the body part's recolour colours, and the look with other skins picked
function drawCharacterRecolour(x, y) {
  const part = PART_TYPES[PLAYER.look.parts.body];
  if (!part?.recolour) return;
  const C = EDITOR_COLOURS;
  Object.entries(part.recolour).forEach(([name, hex], i) => {
    fill(hex);
    rect(x, y + i * 16, 12, 12);
    guideWords(`${name} ${hex}`, x + 18, y + 6 + i * 16, { colour: i === 0 ? C.text : C.dimText, size: 9 });
  });
  guideArrow(x + 130, y + 50, x + 160, y + 50);
  const group = partColours(part);
  const [mainName, mainHex] = Object.entries(part.recolour)[0];
  [mainHex, '#8fc7e8', '#b58ad6', '#9fd38a', '#e88f8f'].forEach((hex, i) => {
    const look = { parts: PLAYER.look.parts, colours: { [group]: { [mainName]: hex } } };
    guideArt(lookArt(look), x + 200 + i * 76, y + 104, 3, { frame: 0 });
    guideWords(i === 0 ? 'as drawn' : hex, x + 200 + i * 76, y + 116, { align: CENTER, size: 9 });
  });
}

// Into the game: the steps as boxes joined by arrows
const GUIDE_STEPS = [
  ['1  Draw it', 'a PNG with a see-through background'],
  ['2  Open its box', 'Tiles or Objects tab: New'],
  ['3  Set it up', 'its picture, Solid, Height...'],
  ['4  Save', 'it\'s in the game at once'],
  ['5  Export', 'downloads its .json and pictures'],
  ['6  Move the files', 'into its assets folder'],
  ['7  Add its name', 'to that folder\'s index.json'],
  ['8  Reload', 'then check Map > Art report'],
];

function drawGuideSteps(x, y, w) {
  const C = EDITOR_COLOURS;
  const boxW = Math.floor((w - 3 * 22) / 4);
  const boxH = 54;
  GUIDE_STEPS.forEach(([title, words], i) => {
    const bx = x + (i % 4) * (boxW + 22);
    const by = y + Math.floor(i / 4) * (boxH + 30);
    noStroke();
    fill(i < 4 ? C.header : '#1b2433');
    rect(bx, by, boxW, boxH, 4);
    guideWords(title, bx + 8, by + 14, { colour: C.text, size: 11 });
    setText(9, BOLD, LEFT, CENTER);
    wrapText(words, boxW - 14).slice(0, 2).forEach((line, n) => guideWords(line, bx + 8, by + 30 + n * 12, { size: 9 }));
    if (i % 4 < 3) guideArrow(bx + boxW + 3, by + boxH / 2, bx + boxW + 19, by + boxH / 2);
  });
  // from the end of the first row round to the start of the second
  stroke(C.picked);
  strokeWeight(1.5);
  noFill();
  const endX = x + 3 * (boxW + 22) + boxW / 2;
  line(endX, y + boxH + 2, endX, y + boxH + 15);
  line(endX, y + boxH + 15, x + boxW / 2, y + boxH + 15);
  guideArrow(x + boxW / 2, y + boxH + 15, x + boxW / 2, y + boxH + 28);
}

// Into the game: the folders the files go in
const GUIDE_FOLDERS = [
  [0, 'assets/squimble-quest/', ''],
  [1, 'tiles/', 'one .json a tile, and index.json'],
  [2, 'normal/', '16 x 16 pictures, variants as name-2.png'],
  [2, 'dual-grid/', 'name_tileset.png, 4 pieces across'],
  [1, 'objects/', 'one .json an object, and index.json'],
  [2, 'city/, cave/...', 'their pictures, a folder a set'],
  [1, 'parts/', 'character parts: .json and .png'],
  [1, 'npcs/, enemies/', 'characters, sheets beside them'],
  [1, 'lights/', 'kinds of light (Help > Lights and buildings)'],
  [1, 'worlds/', 'time, sky, weather, looks'],
  [1, 'maps/', 'the maps'],
];

function drawGuideFolders(x, y) {
  const C = EDITOR_COLOURS;
  GUIDE_FOLDERS.forEach(([depth, name, words], i) => {
    const rowY = y + i * 18 + 8;
    const left = x + depth * 20;
    if (depth > 0) {
      stroke(C.edge);
      strokeWeight(1);
      line(left - 12.5, rowY - 13, left - 12.5, rowY);
      line(left - 12.5, rowY + 0.5, left - 3, rowY + 0.5);
      noStroke();
    }
    fill(depth === 0 ? C.accent : '#c9a35a');
    rect(left, rowY - 4, 9, 8, 1);
    guideWords(name, left + 14, rowY, { colour: C.text });
    guideWords(words, x + 220, rowY);
  });
}

// Into the game: a real tile file and object file, as Export writes them
function drawGuideFiles(x, y, w) {
  const tile = TILE_TYPES.flagstones;
  const obj = OBJECT_TYPES.crates;
  const half = (w - 12) / 2;
  if (tile) guideCode('tiles/flagstones.json', JSON.stringify(fileSettings(tile, TILE_DEFAULTS), null, 2).split('\n'), x, y, half, 150);
  if (obj) guideCode('objects/crates.json', JSON.stringify(fileSettings(obj, OBJECT_DEFAULTS), null, 2).split('\n'), x + half + 12, y, half, 150);
}

// A new world: a world's set of art, then a corner of map made from it
const GUIDE_KIT = {
  tiles: [['cave-floor', 'ground'], ['cave-rock', 'rock top'], ['cave-wall-top', 'upper face'], ['cave-wall', 'face'], ['cave-wall-ore', 'face, ore'], ['cave-wall-base', 'base']],
  objects: ['boulder', 'crystal-cluster', 'glow-mushrooms', 'giant-mushroom', 'crystal-small'],
};

function drawGuideKit(x, y) {
  GUIDE_KIT.tiles.forEach(([name, words], i) => {
    if (!TILE_TYPES[name]) return;
    guideTile(name, x + i * 92, y, 32);
    guideWords(words, x + i * 92, y + 44, { colour: EDITOR_COLOURS.text, size: 9 });
    guideWords(name, x + i * 92, y + 56, { size: 9 });
  });
  GUIDE_KIT.objects.forEach((name, i) => {
    const size = guideArt(objectArt(name), x + 40 + i * 110, y + 180, 2);
    if (size) guideWords(name, x + 40 + i * 110, y + 192, { align: CENTER, size: 9 });
  });
}

function drawGuideKitScene(x, y) {
  const scene = {
    legend: { r: 'cave-rock', t: 'cave-wall-top', w: 'cave-wall', o: 'cave-wall-ore', b: 'cave-wall-base', f: 'cave-floor' },
    rows: [
      'rrrrrrrrrrrrrrrrr',
      'rrrrrrrrrrrrrrrrr',
      'rrrrrrrrrrrrrrrrr',
      'tttttttttttttrrrr',
      'wwowwwwwwowwwrrrr',
      'bbbbbbbbbbbbbrrrr',
      'ffffffffffffftttt',
      'fffffffffffffwwow',
      'fffffffffffffbbbb',
      'fffffffffffffffff',
    ],
    objects: [['boulder', 1, 7], ['crystal-cluster', 9, 6], ['glow-mushrooms', 4, 8], ['giant-mushroom', 11, 8], ['crystal-small', 14, 9]],
    people: [[7, 7]],
  };
  guideScene(scene, x, y, 32);
}

// ---------- the guide ----------

function openArtGuide() {
  const pages = [
    {
      name: 'Basics',
      blocks: [
        { heading: 'Everything is pixel art at 16 px a tile' },
        { text: 'Draw at 16 x 16 pixels for one tile. The game draws each of your pixels as a 2 x 2 block, so a tile is 32 x 32 on screen. Save every picture as a PNG with a see-through background.' },
        { height: 208, draw: drawArtScale },
        { text: 'A squimble is two tiles tall. Draw doors, furniture and buildings to that scale, so it fits through a door and can sit on a bench. Pictures are never stretched, so the size you draw is the size it is in the game.' },
        { heading: 'Seen from the front and a little above' },
        { text: 'You see the front of things and a bit of their top. Up the screen is further away and higher up at once. Draw tops lighter (they face the sky) and fronts facing you. Never draw something straight from above or straight from the side.' },
        { height: 150, draw: drawArtView },
        { heading: 'Clean pixel art' },
        { height: 130, draw: drawArtDos },
        { text: 'No black outlines: an edge is a darker shade of the thing itself. No lone specks of noise. Keep slopes even (steps of 2, 2, 2, not 2, 1, 3) and mirror things that should be symmetric exactly. Shade with a slightly warmer or cooler colour, not just darker. Hard edges only: every pixel is fully solid or fully see-through, so no soft brushes or blur.' },
        { text: 'Any pixel editor works (Aseprite is good). Set its grid to 16 px and make the canvas exactly the size each page says.' },
      ],
    },
    {
      name: 'Floors',
      blocks: [
        { heading: 'A floor is one square picture' },
        { text: 'A normal tile is one 16 x 16 PNG in tiles/normal/, filling its tile. In the editor: Tiles tab, New, Kind: normal, then choose its Texture.' },
        { height: 140, draw: drawFloorRepeat },
        { heading: 'Variants: so a big patch isn\'t wallpaper' },
        { text: 'Draw a few versions with small differences and add them under Variants. Each spot on the map picks one by where it is, so it never flickers. Name them after the tile: flagstones.png, flagstones-2.png...' },
        { height: 125, draw: drawFloorVariants },
        { heading: 'Frames: tiles that move' },
        { text: 'Frames are pictures it plays in turn after its texture, for water, lava or flowers in the wind. (These four dance floor tiles are standing in for frames.) A tile with frames doesn\'t use variants.' },
        { height: 70, draw: drawFloorFrames },
        { heading: 'Lines and roads' },
        { text: 'Something that runs one way, like a road\'s line, is its own tile, with one for each way it runs (road-line-across, road-line-down).' },
        { height: 165, draw: drawFloorLines },
      ],
    },
    {
      name: 'Blending',
      blocks: [
        { heading: 'Ground that blends: the dual grid' },
        { text: 'Grass, dirt, sand and rock round off into what\'s next to them. The map still only stores one name a tile, but the game draws them on a second grid half a tile off: at every corner where four tiles meet, it draws one piece, picked by which of those four are grass. Try it:' },
        { height: 230, draw: drawDualToy, click: clickDualToy },
        { heading: 'The tileset: 16 pieces in fixed spots' },
        { text: 'The game knows a piece only by where it is, so every spot has a job. Copy tiles/dual-grid/grass_tileset.png and paint over it. Each spot here shows which of its quarters are this tile (filled):' },
        { height: 4 * 70, draw: drawTilesetLayout }, // tileeditor.js
        { height: 290, draw: drawTilesetParts },
        { text: 'A tileset is 4 pieces across, so 64 px wide makes 16 px pieces. Rows under the 4 x 4 are extra whole pieces the middle of the ground picks between, so put flowers and stones there, not in the 4 x 4, or they\'d be on every edge too. Keep each one inside one quarter of its piece.' },
        { text: 'Dirt\'s paler, trodden patches are a tileset of their own, dirt-worn. A tile\'s Worn setting (Dual grid tab) names the one that shows away from its edges, and grass on it gets a lip of shade.' },
        { text: 'Grass goes further: its "field" is one big picture, tiles/dual-grid/grass_field.png, that its pieces are filled from by where they are, so its shades run on over lots of tiles and its tufts lean in the wind. The tiles README says how it\'s laid out.' },
        { heading: 'Edges that line up' },
        { height: 120, draw: drawPieceRules },
        { text: 'An edge must leave every side at the same spot in every piece, halfway, or seams show where pieces meet. Keep the very middle row and column of the 4 x 4 plain too: a wall can make an edge stop there.' },
        { heading: 'Layers and walls' },
        { text: 'Where two blending tiles meet, the one lower in tiles/index.json goes on top, so list dirt before grass. A normal tile\'s Blends setting (Dual grid tab) says which of them round off onto it. Set walls to none so grass stops in a straight line at them. Name the file name_tileset.png and set Kind: dual grid.' },
      ],
    },
    {
      name: 'Walls',
      blocks: [
        { heading: 'A wall is a top over faces' },
        { text: 'Every wall in the game is built from tiles: a top (the dark mass, seen from above) over a few rows of face (the side that faces you), standing on the floor. All of them are Solid. What makes a tile a top or a face is its Height (tile box, Light tab).' },
        { height: 300, draw: drawWallStacks },
        { text: 'Draw faces as their own tiles: an upper face with the wall\'s top edge, a middle (with variants, or one with ore or a window), and a base where it meets the floor. Set Blends to none so ground stops straight at them, or tick the ground that should round onto them (cave walls take cave floor).' },
        { heading: 'How tall a top is' },
        { height: 196, draw: drawWallHeight },
        { text: 'Each face row is 32 px of wall, so set a top\'s Height to its face rows times 32. Faces are Height none. Normal height reaches the ceiling, which suits indoor walls. A wall built so between two rooms, one row of top over all its face rows, can be walked behind.' },
        { heading: 'Low walls and ledges' },
        { text: 'A top under 96 px is a low wall: lamps above light it and you can walk behind it, like the barrier (64 px over 2 face rows). The front of something low you see over, like a stage or a dais, is a face with Ledge ticked.' },
        { text: 'Check your walls with View > Tile heights (the colours above) and Map > Check for problems, which finds faces light gets through. Help > Lights and buildings has the rest.' },
      ],
    },
    {
      name: 'Objects',
      blocks: [
        { heading: 'Anything that isn\'t ground' },
        { text: 'Furniture, trees, signs, doors and buildings are objects: a picture of any size, standing on a base of whole tiles. Objects tab, New (or right click one) opens the object box: Picture, Width and Depth (its base, in tiles), Art px 2.' },
        { height: 230, draw: drawObjectBase },
        { heading: 'Standing' },
        { height: 150, draw: drawObjectStanding },
        { heading: 'Base depth: things with a top' },
        { text: 'For things drawn with their top showing (a crate, a boulder, a car), set Base depth to how many px of the picture are that top. Its shadow then comes from the whole solid. Trees and posts leave it at 0. Buildings use Shadow: block instead.' },
        { height: 150, draw: drawObjectDepth },
        { heading: 'Glow: what lights up at night' },
        { text: 'A second PNG the same size as the picture, with only the parts that light up (windows, neon, crystals) and everything else see-through.' },
        { height: 130, draw: drawObjectGlow },
        { heading: 'Moving and opening' },
        { text: 'A picture can be a sheet of frames side by side, all the same size: a flickering torch, or a chest opening (its Open picture plays once).' },
        { height: 130, draw: drawObjectSheet },
      ],
    },
    {
      name: 'Characters',
      blocks: [
        { heading: 'Sheets: frames across, directions down' },
        { text: 'A character is one sheet: each column a frame, each row a way it faces. Rows are 1 (the same every way), 4 (down, left, right, up) or 8. Every frame is the same size, and the feet sit on the bottom middle of each.' },
        { height: 300, draw: drawCharacterSheet },
        { text: 'Standing, walking, attacking, hurt, rolling and dying can each have a sheet (image, walkImage, attackImage, hurtImage, rollImage, deathImage). Any left out uses the standing one. NPCs can also have a portrait for the talking box.' },
        { heading: 'Recolouring' },
        { text: 'A character part (parts/) lists the exact colours in its picture that change. The first is the main colour you pick, and the rest follow it, so its shading stays its shading on any skin. Use flat, exact colours only, with no in-between shades of them, or those pixels won\'t change.' },
        { height: 130, draw: drawCharacterRecolour },
        { text: 'Draw each part (eyes, a hat, a shirt) on a picture the same size as the body, lined up with it and see-through everywhere else, with the same frames and rows.' },
      ],
    },
    {
      name: 'Into the game',
      blocks: [
        { heading: 'From your editor to the map' },
        { height: 140, draw: drawGuideSteps },
        { text: 'Save uses it straight away, until the page reloads. Export downloads only what\'s new or changed and says which names to add. The file name is its name (lowercase-with-dashes) and pictures are found by their file name, so keep both.' },
        { heading: 'Where the files go' },
        { height: 205, draw: drawGuideFolders },
        { heading: 'What a file looks like' },
        { text: 'A file only holds what differs from the defaults. These are the real ones:' },
        { height: 155, draw: drawGuideFiles },
        { heading: 'Checking it' },
        { text: 'Map > Art report lists pictures that are missing or don\'t divide into their frames. View > Texture inspector (U) shows the tile, picture and dual grid piece under the mouse. View > Tile heights shows walls. node js/squimble-quest/tests/run.js checks every file. A missing picture falls back to the colour, and the console says why.' },
      ],
    },
    {
      name: 'A new world',
      blocks: [
        { heading: 'What a world needs' },
        { text: 'A whole new place is a small set of art. This is the cave\'s:' },
        { height: 204, draw: drawGuideKit },
        { text: 'and what it adds up to:' },
        { height: 325, draw: drawGuideKitScene },
        { heading: 'In order' },
        { text: '1. Ground: one blending floor (a dual grid tileset with variant rows), and maybe a path that goes under it in index.json.' },
        { text: '2. Walls: a top (often a dual grid tileset, Height 96) and three faces: upper, middle with variants, base.' },
        { text: '3. Edges: ledges, water, anything that meets the floor.' },
        { text: '4. Props: objects with Base depth or shadows, and Glow pictures for anything lit.' },
        { text: '5. Lights: lamps and glows (Help > Lights and buildings).' },
        { text: '6. Map > New world: what kind, its days, outside, inside or underground, and its weather.' },
        { text: '7. File > New map, paint it, and pick its world in Map > Atmosphere. Warps join maps (Map > World map).' },
        { text: 'Keep one palette across a world, so its tiles and props look like they belong together, and test it at night: glows and lights change everything.' },
      ],
    },
  ];
  UI.add(new GuideWindow({ title: 'Art guide', w: 620, h: 500, group: 'editor', pages }));
}
