// dual grid tiles: ground (grass, dirt, sand) that blends into its neighbours with rounded edges,
// drawn from a tileset. a tile uses this when it has "dualGrid" in its file. all the drawing for
// them is in this file.
//
// maps and the editor don't know anything about it: a map still just stores 'grass', only the drawing
// is different. the pieces sit on a second grid that's offset by half a tile, so each one is where
// four tiles meet, and which piece goes there depends on which of those four are grass. that way the
// edges round off without needing hand painted edge tiles.
//   DUAL_TILESET_LAYOUT  which piece is where in a tileset picture
//   dualTilesetProblem() why a picture can't be used as a tileset, or null (the tile editor shows it)
//   cutDualTileset()     cuts a tileset into its pieces. useTexture() (tiles.js) runs it on every new texture
//   drawDualCorner()     draws the pieces at one corner. only drawTiles() (tilemap.js) calls it, and the
//                        texture inspector (inspector.js) asks it what it would draw. liquids' surfaces
//                        (surface.js) ask it too, to find the ground's real edge
//   dualUnder()          the normal tile that shows under the pieces' edges at a corner
//   cutField()           reads a field, one big picture of the ground a tile's pieces are filled from
//   drawField()          fills a piece from it, and drawFieldWind() the bits of it a gust's on
//   wornAt()             whether soft ground (dirt) is trodden there, which draws its `worn` tile over it

// the pieces left to right, top row first. each is 4 bits saying which of the corner's tiles are this
// tile: up left, up right, down left, down right. so 0b0011 (the bottom two) is a top edge piece.
// tiles/dual-grid/grass_tileset.png uses this layout, so for a new one copy that and paint over it
const DUAL_TILESET_LAYOUT = [
  0b0010, 0b0101, 0b1011, 0b0011,
  0b1001, 0b0111, 0b1111, 0b1110,
  0b0100, 0b1100, 0b1101, 0b1010,
  0b0000, 0b0001, 0b0110, 0b1000,
];

// each piece in words, by its bits, for the texture inspector (inspector.js) and the tile guide
// (Help > Making tiles). a top edge is the top of a patch: the tile below, ground above
const DUAL_PIECE_NAMES = {
  0b0000: 'empty',
  0b1111: 'whole',
  0b0011: 'top edge',
  0b1100: 'bottom edge',
  0b0101: 'left edge',
  0b1010: 'right edge',
  0b0001: 'top left corner',
  0b0010: 'top right corner',
  0b0100: 'bottom left corner',
  0b1000: 'bottom right corner',
  0b0111: 'inside corner, up left',
  0b1011: 'inside corner, up right',
  0b1101: 'inside corner, down left',
  0b1110: 'inside corner, down right',
  0b1001: 'diagonal, up left and down right',
  0b0110: 'diagonal, up right and down left',
};

// why a p5 image can't be a tileset (as words to show), or null if it's fine. it has to be 4 x 4
// whole pieces, like 64 x 64 for 16 px pieces, and any rows under them are more whole pieces (0b1111)
// that the middle of the ground picks between by where it is, so flowers and stones don't repeat on
// every tile. a gap in those rows (a see-through piece) is left out
function dualTilesetProblem(sheet) {
  const size = sheet.width / 4;
  if (Number.isInteger(size) && sheet.height >= sheet.width && sheet.height % size === 0) return null;
  return `it's ${sheet.width} x ${sheet.height}, it has to be 4 x 4 pieces, like 128 x 128, with any extra rows of whole pieces under them`;
}

// cuts a tileset (a p5 image) into its 16 pieces, as pieces[bits] following DUAL_TILESET_LAYOUT, and
// pieces.whole, the whole piece and the extra ones under the 4 x 4 (dualTilesetProblem()), with
// pieces.wholeSpots saying where each is in the picture, as [across, down] in pieces.
// gives null with a warning if dualTilesetProblem() doesn't like it. label is only for the warning.
// I cut them into separate pictures because drawing part of one big picture can bleed in a line from
// the next piece at some zooms (it looks like a faint grid)
function cutDualTileset(sheet, label) {
  const problem = dualTilesetProblem(sheet);
  if (problem) {
    console.warn(`Can't use "${label}" as a dual grid tileset: ${problem}. The tile's using its colour instead`);
    return null;
  }
  const size = sheet.width / 4;
  const pieces = [];
  // remembering where from, to be painted again in a map's colours (mapcolours.js)
  const cut = (x, y) => {
    const piece = Object.assign(sheet.get(x, y, size, size), { cutFrom: { sheet, x, y } });
    if (sheet.file) repaintIfWiped(piece); // art.js
    return piece;
  };
  DUAL_TILESET_LAYOUT.forEach((which, i) => {
    pieces[which] = cut((i % 4) * size, Math.floor(i / 4) * size);
  });
  pieces.whole = [pieces[0b1111]];
  const middle = DUAL_TILESET_LAYOUT.indexOf(0b1111);
  pieces.wholeSpots = [[middle % 4, Math.floor(middle / 4)]];
  // from its file, as reading a canvas back off the graphics card holds the page up till that's caught up
  if (!sheet.file) sheet.loadPixels();
  const pixels = sheet.file ? copyCanvas(sheet.file).getContext('2d').getImageData(0, 0, sheet.width, sheet.height).data : sheet.pixels; // mapcolours.js
  for (let y = 4 * size; y < sheet.height; y += size) {
    for (let x = 0; x < sheet.width; x += size) {
      // a see-through middle means an empty spot. pixelDensity is 1 for loaded pictures
      if (pixels[((y + size / 2) * sheet.width + x + size / 2) * 4 + 3] > 0) {
        pieces.whole.push(cut(x, y));
        pieces.wholeSpots.push([x / size, y / size]);
      }
    }
  }
  // which px of a piece the ground covers (pieceSolid()), read now as it's slow while playing
  const solidAt = ([across, down]) => (px, py) => pixels[((down * size + py) * sheet.width + across * size + px) * 4 + 3] >= 128;
  DUAL_TILESET_LAYOUT.forEach((which, i) => {
    pieces[which].solid = pieceSolid(size, solidAt([i % 4, Math.floor(i / 4)]));
  });
  pieces.whole.forEach((piece, i) => {
    piece.solid = pieceSolid(size, solidAt(pieces.wholeSpots[i]));
  });
  // which px are plain ground (the colour in the middle of the whole piece) and not its outline, for
  // drawField()
  const colourAt = (px, py) => [0, 1, 2, 3].map((k) => pixels[(py * sheet.width + px) * 4 + k]).join();
  const ground = colourAt((middle % 4 + 0.5) * size, (Math.floor(middle / 4) + 0.5) * size);
  DUAL_TILESET_LAYOUT.forEach((which, i) => {
    pieces[which].ground = Uint8Array.from({ length: size * size }, (_, k) => (colourAt((i % 4) * size + (k % size), Math.floor(i / 4) * size + Math.floor(k / size)) === ground ? 1 : 0));
  });
  return pieces;
}

// ---------- fields ----------
//
// with only a tileset, ground's the same few pieces over and over, so a big patch of it is flat. a field
// is one big picture of it instead, joining up with itself at its edges, and the piece at each corner is
// cut from it by where it is. it's squares going down, each FIELD_PIECE px a corner:
//   1  the ground
//   2  the ground with nothing on it, for a patch's edges and beside walls, which would cut a tuft or a
//      flower in half
//   3+ the same ground in a gust, blown further over in each, see-through where nothing's moved
// tufts and flowers each stay inside one piece, as each piece blows by itself

const FIELD_PIECE = 16;
// how much earlier or later than the tiles round it one catches a gust, so it isn't in squares, and how
// much it flutters while it has (both out of a gust's 0 to 1)
const FIELD_RAGGED = 0.3;
const FIELD_FLUTTER = 0.16;

// a field's picture (a p5 image) as { img, canvas, cells (pieces across), gusts (how many blown squares),
// moves (1 for each piece with something to blow about) }, or null if it isn't whole squares
function cutField(img) {
  const n = img.width;
  const squares = img.height / n;
  if (n % FIELD_PIECE !== 0 || !Number.isInteger(squares) || squares < 2) return null;
  const cells = n / FIELD_PIECE;
  const moves = new Uint8Array(cells * cells);
  if (squares > 2) {
    const ctx = img.file ? copyCanvas(img.file).getContext('2d') : img.drawingContext; // mapcolours.js
    const { data } = ctx.getImageData(0, 2 * n, n, (squares - 2) * n);
    for (let i = 3; i < data.length; i += 4) {
      if (!data[i]) continue;
      const px = i >> 2;
      moves[Math.floor((Math.floor(px / n) % n) / FIELD_PIECE) * cells + Math.floor((px % n) / FIELD_PIECE)] = 1;
    }
  }
  return { img, canvas: img.canvas, cells, gusts: squares - 2, moves };
}

// where the piece at corner col, row is in field `art`, in pieces across and down
function fieldSpot(art, col, row) {
  const wrap = (v) => ((v % art.cells) + art.cells) % art.cells;
  return [wrap(col), wrap(row)];
}

// fills the ground of type's piece `bits` at corner col, row from its field, inside its outline, into the
// box x, y, w, h. quarter is the only one that's drawn (0 to 3), or null for all of it.
// plain has nothing growing on it
function drawField(type, bits, quarter, col, row, x, y, w, h, plain = false) {
  const art = type.fieldArt;
  const [c, r] = fieldSpot(art, col, row);
  const whole = bits === 0b1111;
  const size = quarter === null ? FIELD_PIECE : FIELD_PIECE / 2;
  const ox = quarter === null ? 0 : (quarter % 2) * size;
  const oy = quarter === null ? 0 : Math.floor(quarter / 2) * size;
  const ctx = drawingContext;
  ctx.save();
  if (!whole) {
    // in the piece's own px
    const piece = type.dualTiles[bits];
    const n = Math.sqrt(piece.ground.length);
    const matrix = ctx.getTransform();
    ctx.translate(x - (ox / size) * w, y - (oy / size) * h);
    ctx.scale(((FIELD_PIECE / size) * w) / n, ((FIELD_PIECE / size) * h) / n);
    ctx.clip(piece.groundPath ??= groundPath(piece.ground, n));
    ctx.setTransform(matrix);
  }
  const bare = whole && quarter === null && !plain ? 0 : art.cells;
  ctx.drawImage(art.canvas, c * FIELD_PIECE + ox, (r + bare) * FIELD_PIECE + oy, size, size, x, y, w, h);
  ctx.restore();
}

// the 1s of an n x n grid as a path, a box for each run of them along a row
function groundPath(ground, n) {
  const path = new Path2D();
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const from = x;
      while (x < n && ground[y * n + x]) x++;
      if (x > from) path.rect(from, y, x - from, 1);
    }
  }
  return path;
}

// the field whose tufts can blow about at corner col, row: one that's the same ground all round, with
// something there that moves. null for none
function fieldBlownAt(map, col, row) {
  const type = map.get(col, row);
  const art = type?.fieldArt;
  if (!art?.gusts || !type.dualTiles) return null;
  const [c, r] = fieldSpot(art, col, row);
  if (!art.moves[r * art.cells + c]) return null;
  return map.get(col - 1, row - 1) === type && map.get(col, row - 1) === type && map.get(col - 1, row) === type ? art : null;
}

// the gusts crossing the fields (the ones that sway the plants, plants.js), over the tiles already drawn.
// blown is a list of [col, row, art] from fieldBlownAt(), only drawn from firstCol, firstRow to lastCol,
// lastRow, and x(half) and y(half) are as in drawDualCorner()
function drawFieldWind(map, blown, firstCol, lastCol, firstRow, lastRow, x, y) {
  const wind = Plants.windOn(map);
  const ctx = drawingContext;
  for (const [col, row, art] of blown) {
    if (col < firstCol || col > lastCol || row < firstRow || row > lastRow) continue;
    const own = (tileHash(col, row) % 100) / 100;
    const blow = Plants.windAt((col * TILE) / ART_SCALE, (row * TILE) / ART_SCALE) * wind;
    const gust = blow * (1 + FIELD_FLUTTER * Math.sin(Plants.clock * PLANTS.flutters + own * 2 * Math.PI)) + (own - 0.5) * FIELD_RAGGED;
    const n = Math.min(art.gusts, Math.floor(gust * (art.gusts + 1)));
    if (n < 1) continue;
    const [c, r] = fieldSpot(art, col, row);
    const left = x(2 * col - 1);
    const top = y(2 * row - 1);
    ctx.drawImage(art.canvas, c * FIELD_PIECE, (r + (n + 1) * art.cells) * FIELD_PIECE, FIELD_PIECE, FIELD_PIECE, left, top, x(2 * col + 1) - left, y(2 * row + 1) - top);
  }
}

// 1 for each px of a piece size px across that's solid, at a picture px (ART_SCALE) a pixel, for finding
// the real edge of the ground (Surface.shore() in surface.js)
function pieceSolid(size, solid) {
  const n = TILE / ART_SCALE;
  return Uint8Array.from({ length: n * n }, (_, i) => (solid(Math.floor((((i % n) + 0.5) * size) / n), Math.floor(((Math.floor(i / n) + 0.5) * size) / n)) ? 1 : 0));
}

// the piece (DUAL_TILESET_LAYOUT bits) to draw quarter i from, when some quarters are cut (walls and
// other tiles it doesn't blend onto, which hide their quarter). which is the quarters that really are
// covered. each quarter picks its own, since a wall should count as grass next to grass (so grass runs
// straight up to it) but as ground next to a path or a door (so no ragged edge or rounded corner from
// grass that isn't there pokes out into them). a cut quarter beside i counts as i, and one across from
// i as the quarters between them that aren't cut (ground if either is), so quarters next to each other
// agree where they meet
function quarterBits(which, cut, i) {
  const has = (j) => (which & (0b1000 >> j)) !== 0;
  const isCut = (j) => (cut & (0b1000 >> j)) !== 0;
  let bits = 0;
  for (let j = 0; j < 4; j++) {
    let covered = has(j);
    if (j !== i && isCut(j)) {
      // i ^ 1 is beside i in its row, i ^ 2 in its column, i ^ 3 across
      const between = [i ^ 1, i ^ 2].filter((k) => !isCut(k));
      covered = j === (i ^ 3) && between.length > 0 ? between.every(has) : has(i);
    }
    if (covered) bits |= 0b1000 >> j;
  }
  return bits;
}

// the tile that counts at col, row: under a cliff it's the ground that runs on under it (cliffs.js)
function groundAt(map, col, row) {
  const type = map.get(col, row);
  return type?.cliffImg && map.forFrame ? Cliffs.groundUnder(map, col, row, type) : type;
}

// fills dualAround with the four tiles round the top left corner of tile col, row (null for empty and
// off-map ones) and gives back the dual grid tile with the lowest layer there (layer is in tiles.js),
// or null if there are none
function dualLowest(map, col, row) {
  dualAround[0] = groundAt(map, col - 1, row - 1);
  dualAround[1] = groundAt(map, col, row - 1);
  dualAround[2] = groundAt(map, col - 1, row);
  dualAround[3] = groundAt(map, col, row);
  let lowest = null;
  for (const type of dualAround) {
    if (type?.dualTiles && (!lowest || type.layer < lowest.layer)) lowest = type;
  }
  return lowest;
}

// the first normal tile in dualAround that one of the dual grid tiles there blends onto (blendsWith),
// which shows under their edges. if none of them blend onto a tile they only meet it in straight
// lines, so it's null
function dualUnderAround() {
  let under = null;
  for (const type of dualAround) {
    if (!type || type.dualTiles || under) continue;
    for (const dual of dualAround) {
      if (dual?.dualTiles && blendsOnto(type, dual)) under = type;
    }
  }
  return under;
}

// the normal tile that shows under the dual grid pieces' edges at the top left corner of tile col, row
// (a liquid round an island), or null
function dualUnder(map, col, row) {
  return dualLowest(map, col, row) ? dualUnderAround() : null;
}

// the four tiles around a corner: up left, up right, down left, down right (same order as the bits).
// this array gets reused instead of making a new one each time, because drawDualCorner() runs
// thousands of times a frame when zoomed out
const dualAround = [null, null, null, null];

// where `type`'s worn tile (tiles.js) shows on it. spread is how many tiles wide the patches are, and
// share how much of the open ground is worn (0 to 1)
const WORN = { spread: 3, share: 0.68 };

// is the ground at tile col, row worn? only away from its edges, so a path is palest down its middle and
// darker along the grass, with gaps so it isn't a stripe. it goes by the tiles round it and where it is,
// so it never changes by itself
function wornAt(map, col, row, type) {
  for (let r = row - 1; r <= row + 1; r++) {
    for (let c = col - 1; c <= col + 1; c++) if (map.get(c, r) !== type) return false;
  }
  // smooth noise: a number at every `spread` tiles, blended between
  const x = col / WORN.spread;
  const y = row / WORN.spread;
  const c = Math.floor(x);
  const r = Math.floor(y);
  const at = (dc, dr) => (tileHash(c + dc, r + dr) % 1000) / 1000;
  return lerp(lerp(at(0, 0), at(1, 0), x - c), lerp(at(0, 1), at(1, 1), x - c), y - r) < WORN.share;
}

// how far down the shade under ground lying on soft ground goes (grass on dirt), in px of a 16 px piece
const LIP = { drop: 2, colour: 'rgba(62, 34, 18, 0.38)' };

// draws something (`draw`) with its own shape in shade just under it, kept inside the box x, y, w, h so
// none lands on the tiles round it. piece is how big a whole piece is on screen
function drawWithLip(x, y, w, h, piece, colour, draw) {
  const ctx = drawingContext;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.shadowColor = colour ?? LIP.colour;
  // a canvas shadow's offset ignores the canvas's scale, so it goes on here
  ctx.shadowOffsetY = (LIP.drop / 16) * piece * ctx.getTransform().d;
  draw();
  ctx.restore();
}

// draws the dual grid piece (or pieces) at the top left corner of tile col, row. x(half) and y(half)
// say where each half tile edge lands on screen (from drawTiles() in tilemap.js), so the pieces line
// up exactly with the normal tiles. it works in screen positions, so only drawTiles() should call it.
// with a found list it draws nothing and fills the list instead, for the texture inspector: found.under
// is the tile under the edges, and each piece drawn is { type, quarters (0 to 3, up left first), bits
// (DUAL_TILESET_LAYOUT), variant (which whole piece, or null) }. part 'under' draws only what's under
// the edges and 'pieces' only the pieces, so a liquid's surface can go between (drawTiles())
function drawDualCorner(map, col, row, x, y, found = null, part = 'all') {
  const lowest = dualLowest(map, col, row);
  // a cliff over it would cut its tufts and flowers in half
  const byCliff = [[-1, -1], [0, -1], [-1, 0], [0, 0]].some(([c, r]) => map.get(col + c, row + r)?.cliff);
  // no dual grid tiles here, the normal tiles have already drawn everything
  if (!lowest) return;
  const under = dualUnderAround();

  if (found) found.under = under;
  // the piece's edges on screen: left/middle/right and top/middle/bottom
  const xs = found ? null : [x(2 * col - 1), x(2 * col), x(2 * col + 1)];
  const ys = found ? null : [y(2 * row - 1), y(2 * row), y(2 * row + 1)];

  // a piece covers a quarter of each of the four tiles and has see-through edges. so first the dual
  // grid tiles' quarters get filled with `under`, like that ground carries on underneath them (the
  // normal tiles already drew their own quarters). if there's no normal tile, the lowest piece covers
  // all four
  if (under && !found && part !== 'pieces') {
    fill(under.fill);
    for (let i = 0; i < 4; i++) {
      if (!dualAround[i]?.dualTiles) continue;
      // which quarter: 0 is left/top, 1 is right/bottom
      const across = i % 2;
      const down = Math.floor(i / 2);
      const left = xs[across];
      const top = ys[down];
      const w = xs[across + 1] - left;
      const h = ys[down + 1] - top;
      const img = under.img;
      // the matching quarter of its picture. the piece's up left quarter is a tile's bottom right
      if (img) image(img, left, top, w, h, (1 - across) * img.width / 2, (1 - down) * img.height / 2, img.width / 2, img.height / 2);
      else rect(left, top, w, h);
    }
  }

  if (part === 'under') return;
  // then each dual grid tile's piece, lowest layer first. a piece covers its own quarters and the
  // ones belonging to higher layers, so the higher ones draw over it without any gaps
  let type = lowest;
  while (type) {
    // which quarters this piece covers, and the next layer up. a tile it doesn't blend onto (a wall)
    // gets cut so the tile still shows (quarterBits()), and so does anywhere past the map's edge, so
    // the ground runs straight off it instead of ending in a ragged edge over the background
    let which = 0;
    let cut = 0;
    let next = null;
    for (let i = 0; i < 4; i++) {
      const other = dualAround[i];
      if (!other) {
        // (the sample maps in the tile guide and the palette have no edge, only get())
        if (map.inside && !map.inside(col - 1 + (i % 2), row - 1 + Math.floor(i / 2))) cut |= 0b1000 >> i;
        continue;
      }
      // 0b1000 >> i is the bit for quarter i
      if (other.dualTiles && other.layer >= type.layer) {
        which |= 0b1000 >> i;
        if (other.layer > type.layer && (!next || other.layer < next.layer)) next = other;
      } else if (!blendsOnto(other, type)) {
        cut |= 0b1000 >> i;
      }
    }
    // whole ones pick a variant by where they are (tileHash() in tiles.js), so it never changes
    const whole = type.dualTiles.whole;
    // its trodden patches: the worn tile's own pieces go over this one's
    const worn = type.worn ? TILE_TYPES[type.worn]?.dualTiles : null;
    let trod = 0;
    for (let i = 0; worn && i < 4; i++) {
      if (dualAround[i] === type && wornAt(map, col - 1 + (i % 2), row - 1 + Math.floor(i / 2), type)) trod |= 0b1000 >> i;
    }
    // at a patch's edge it's the plain one, or the patch would cut a stone in half
    const plain = trod !== 0 && trod !== 0b1111;
    const field = type.fieldArt;
    const variant = (bits) => (bits !== 0b1111 ? null : plain || field ? 0 : tileHash(col, row) % whole.length);
    const pieceFor = (bits) => (bits === 0b1111 ? whole[variant(bits)] : type.dualTiles[bits]);
    // ground lying on soft ground (grass on dirt), or on a field, has a lip of shade under it
    const lip = !found && type !== lowest && (lowest.worn || lowest.field);
    const put = (x0, y0, w, h, ...from) => {
      const piece = from.shift();
      if (lip) drawWithLip(x0, y0, w, h, ys[2] - ys[0], lowest.lip, () => image(piece, x0, y0, w, h, ...from));
      else image(piece, x0, y0, w, h, ...from);
    };
    if (!cut) {
      if (found) found.push({ type, quarters: [0, 1, 2, 3], bits: which, variant: variant(which) });
      else {
        const box = [xs[0], ys[0], xs[2] - xs[0], ys[2] - ys[0]];
        put(...box, pieceFor(which));
        if (field) drawField(type, which, null, col, row, ...box, byCliff);
      }
    } else {
      // only the quarters that aren't cut, each from the matching quarter of its own piece
      for (let i = 0; i < 4; i++) {
        if (cut & (0b1000 >> i)) continue;
        const bits = quarterBits(which, cut, i);
        if (found) {
          found.push({ type, quarters: [i], bits, variant: variant(bits) });
          continue;
        }
        const piece = pieceFor(bits);
        const across = i % 2;
        const down = Math.floor(i / 2);
        const half = piece.width / 2;
        const box = [xs[across], ys[down], xs[across + 1] - xs[across], ys[down + 1] - ys[down]];
        put(...box, piece, across * half, down * half, half, half);
        if (field) drawField(type, bits, i, col, row, ...box);
      }
    }
    if (trod) {
      const nth = plain ? null : tileHash(col, row) % worn.whole.length;
      if (found) found.push({ type: TILE_TYPES[type.worn], quarters: [0, 1, 2, 3], bits: trod, variant: nth });
      else image(plain ? worn[trod] : worn.whole[nth], xs[0], ys[0], xs[2] - xs[0], ys[2] - ys[0]);
    }
    type = next;
  }
}
