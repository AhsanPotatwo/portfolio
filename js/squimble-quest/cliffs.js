// cliffs: ground at different heights. a hill is painted with three kinds of tile (the "cliff" setting in
// tiles.js), and everything else about it is worked out from them, so map files have nothing new in them:
//   front  the rock face you see. paint it as many rows tall as the hill is high: the ground above it is
//          that much higher than the ground under it
//   side   the hill's left and right edges, a tile wide, running up the screen from the end of a front
//   steps  the way up, in place of some of a front, one row longer than it at the bottom. walked on
// the ground at the top is ordinary ground. there's no back edge, so a hill goes on up to a higher one or to
// the top of the map.
//
// up the screen is both further away and higher up (tiles.js), so a point on a hill is drawn its height up
// the screen, and where things stand, bump into and sort by all work as they do on flat ground. what does
// go by height:
//   drawing  which piece of the sheets each tile shows (pieces()), over the ground, which runs on under it
//   light    a hill's shadow falls on lower ground only, and so does that of something on top of it that goes
//            over the brink, landing its height further down the screen (sunShade()). a lamp lights nothing
//            up on a hill it's below (lampShade()). it all goes by the rock as it's drawn (surface())
//   shots    fly out over a cliff from the top of it, and stop at it from below (passes()). seeing's the same
//
// the sheets (tiles/normal/cliff_*.png), CLIFF_PX px a tile, see-through where the ground shows:
//   front  8 tiles across that join up, then the same as a left end, then as a right end, then both ends with
//          grass over the top, then those four again with rock beside them, not ground. down, a row for a
//          front 1 tall, then 2 rows for one 2 tall, up to CLIFF_TALLEST. then 8 whose top curves down to the
//          next one along, a row lower: on the left, on the right, then both for one it goes on down past.
//          then 1 tile across, corners filled in round (CLIFF_CORNER), each on the left then on the right
//   side   high ground on the right, then on the left, then both with rock beside them. down, 4 that
//          join up, then the top of one
//   steps  left edge, middle, right edge, both edges. down, top, middle, bottom

const CLIFF_PX = 16;
const CLIFF_ACROSS = 8;
const CLIFF_TALLEST = 4;
// rows of the front sheet's last column: where lower ground meets a front that steps back, on the nearer rock and on
// the further rock's foot, and where the ground on top meets a side coming down to its front:
// on the side, on the end of the front and on the next tile along
const CLIFF_CORNER = { near: 0, far: 2, top: 4, end: 6, next: 8 };
// how far the rock beside steps keeps feet off it, px (keepOff())
const CLIFF_ARMS = 8;
// how far down the screen one step goes, px
const STEP_DEEP = TILE / 2;
const CLIFF_LIGHT = {
  // how much of a shadow's darkness a face has with the sun right behind it, 0 to 1
  face: 0.4,
  // how far the rock comes in from the tiles' low edges, about, art px (its shadow starts there)
  inset: 3,
  // how far down a front's top tile the grass standing up behind its brink comes, art px
  blades: 3,
  // how far shadows on the ground run on under the edge of the rock, art px, so softening them leaves no
  // light line along it
  under: 2,
  // how much lower each step is than the last as far as shadows on them go, px, and how much further one's stretched
  // going down them at most, times. (they're really steeper than the sun, so it'd miss them and land past the foot)
  step: 5,
  stretch: 1.6,
  // a lamp fades out over this many px as it's carried down below the ground it's lighting
  fade: 20,
  // the shade round the foot of the rock (groundshade.js): how far it goes, art px, for one 1 tile tall
  // and for each tile more, up to most, and how much steps have of it
  reach: 5,
  taller: 1.5,
  most: 8,
  steps: 0.5,
};

const Cliffs = {
  // what surface() last made: { map, key (the cliffs), surface }
  made: null,
  // the px of the sheets it's read, by picture, { width, px }
  sheets: new WeakMap(),

  // is there any on the map?
  on(map) {
    const kept = map.forFrame('cliffsOn');
    if (!kept.has('any')) kept.set('any', map.tiles.some((name) => TILE_TYPES[name]?.cliff));
    return kept.get('any');
  },

  kind(map, col, row) {
    return map.get(col, row)?.cliff ?? null;
  },

  // the first and last rows of the run of one kind of cliff that tile col, row is in
  run(map, col, row) {
    const kind = this.kind(map, col, row);
    let top = row;
    let foot = row;
    while (this.kind(map, col, top - 1) === kind) top--;
    while (this.kind(map, col, foot + 1) === kind) foot++;
    return { top, foot };
  },

  // the dual grid tile that's under a cliff's see-through bits, its cliffGround. steps haven't any, so they count as
  // themselves, and with no blendsWith (tiles.js) the ground runs straight up to them like it does to a wall. a path
  // carried on under them had its edges sticking out down their sides
  groundUnder(map, col, row, type) {
    return type.cliff === 'steps' ? type : TILE_TYPES[type.cliffGround] ?? null;
  },

  // ---------- how high the ground is ----------

  // how high each tile is, in tiles, by index(), the lowest ground 0 (NaN for a cliff or nothing), and where
  // it doesn't add up ({ col, row }): two ways round to the same ground that climb different amounts.
  // spreads out over the ground from tile to tile, up and down fronts and steps
  heights(map) {
    const kept = map.forFrame('cliffHeights');
    if (kept.has('all')) return kept.get('all');
    const high = new Float32Array(map.cols * map.rows).fill(NaN);
    const wrong = [];
    const ground = (col, row) => map.get(col, row) && !this.kind(map, col, row);
    const spread = (col, row) => {
      const next = [[col, row, 0]];
      high[map.index(col, row)] = 0;
      const reach = (c, r, h) => {
        if (!ground(c, r)) return;
        const i = map.index(c, r);
        if (Number.isNaN(high[i])) {
          high[i] = h;
          next.push([c, r, h]);
        } else if (high[i] !== h) wrong.push({ col: c, row: r });
      };
      while (next.length) {
        const [c, r, h] = next.pop();
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const kind = this.kind(map, c + dc, r + dr);
          if (!kind) reach(c + dc, r + dr, h);
          else if (dr && kind !== 'side') {
            const { top, foot } = this.run(map, c, r + dr);
            const climb = this.climb(kind, top, foot);
            reach(c, dr < 0 ? top - 1 : foot + 1, h - dr * climb);
          }
        }
      }
    };
    for (let row = map.top; row < map.top + map.rows; row++) {
      for (let col = map.left; col < map.left + map.cols; col++) {
        if (ground(col, row) && Number.isNaN(high[map.index(col, row)])) spread(col, row);
      }
    }
    const lowest = high.reduce((least, h) => (h < least ? h : least), 0);
    for (let i = 0; i < high.length; i++) high[i] -= lowest;
    const all = { high, wrong };
    kept.set('all', all);
    return all;
  },

  // how many tiles a run of fronts or steps goes up. steps come out a row in front of the face
  climb(kind, top, foot) {
    return foot - top + (kind === 'steps' ? 0 : 1);
  },

  // the ground above and below cliff tile col, row, in tiles, as { low, high }. a side's are those of the
  // ground (or the foot of a front) either side of it
  between(map, col, row) {
    const { high } = this.heights(map);
    const at = (c, r) => (map.inside(c, r) ? high[map.index(c, r)] : NaN);
    const { top, foot } = this.run(map, col, row);
    const kind = this.kind(map, col, row);
    if (kind !== 'side') {
      const climb = this.climb(kind, top, foot);
      const low = at(col, foot + 1);
      const up = at(col, top - 1);
      if (!Number.isNaN(low)) return { low, high: low + climb };
      return Number.isNaN(up) ? { low: 0, high: climb } : { low: up - climb, high: up };
    }
    const beside = (c, r) => (this.kind(map, c, r) === 'front' ? this.between(map, c, r).low : at(c, r));
    for (let r = foot; r >= top; r--) {
      const left = beside(col - 1, r);
      const right = beside(col + 1, r);
      if (left < right) return { low: left, high: right, way: 'right' };
      if (left > right) return { low: right, high: left, way: 'left' };
    }
    return { low: 0, high: 0, way: 'right' };
  },

  // how high the ground is at world x, y, px, sloping up steps
  level(map, x, y) {
    if (!this.on(map)) return 0;
    const col = map.colAt(x);
    const row = map.rowAt(y);
    const kind = this.kind(map, col, row);
    if (!kind) return (map.inside(col, row) && this.heights(map).high[map.index(col, row)] * TILE) || 0;
    const { low, high } = this.between(map, col, row);
    if (kind !== 'steps') return high * TILE;
    const { top, foot } = this.run(map, col, row);
    return lerp(high, low, (y - top * TILE) / ((foot + 1 - top) * TILE)) * TILE;
  },

  // does something that set off from ground `from` px high get past cliff tile col, row?
  passes(map, col, row, from) {
    return this.kind(map, col, row) === 'steps' || from >= this.between(map, col, row).high * TILE;
  },

  // a body's wider than its feet, so on steps with rock beside them its arms would go into it. how far to move
  // feet (a box) that have just gone x, y back towards the middle: a bit at a time as it climbs, and never
  // any further in
  keepOff(map, feet, x, y) {
    if (!map.forFrame || !this.on(map)) return 0;
    const middle = feet.x + feet.w / 2;
    const col = map.colAt(middle);
    const row = map.rowAt(feet.y + feet.h / 2);
    if (this.kind(map, col, row) !== 'steps') return 0;
    let left = col;
    let right = col;
    while (this.kind(map, left - 1, row) === 'steps') left--;
    while (this.kind(map, right + 1, row) === 'steps') right++;
    const low = this.kind(map, left - 1, row) ? left * TILE + CLIFF_ARMS + feet.w / 2 : -Infinity;
    const high = this.kind(map, right + 1, row) ? (right + 1) * TILE - CLIFF_ARMS - feet.w / 2 : Infinity;
    const to = low > high ? (low + high) / 2 : Math.max(low, Math.min(high, middle));
    const off = to - middle;
    const most = (off * x < 0 ? Math.abs(x) : 0) + Math.abs(y) / 2;
    return Math.max(-most, Math.min(most, off));
  },

  // ---------- drawing ----------

  // the pieces cliff tile col, row shows, first underneath, each { x, y (in its sheet, tiles), sheet (the tile
  // kind it's off), from, to (the part of it that's drawn, 0 to 1 across), down (px off its top that aren't) }
  pieces(map, col, row) {
    const type = map.get(col, row);
    const { top, foot } = this.run(map, col, row);
    const across = ((col % CLIFF_ACROSS) + CLIFF_ACROSS) % CLIFF_ACROSS;
    const isFront = (c) => this.kind(map, c, row) === 'front';
    const part = (x, y, sheet = type, from = 0, to = 1, down = 0) => ({ x, y, sheet, from, to, down });
    // the face at this row of the front at column c, carried on across this tile
    const face = (c, end = 0) => {
      const on = this.run(map, c, row);
      const tall = on.foot - on.top + 1;
      const h = Math.min(tall, CLIFF_TALLEST);
      // shortcut: one taller than the sheet has goes round its middle rows again, which don't quite join.
      // draw a taller one in the sheet if a map wants it
      const down = row - on.top;
      const up = on.foot - row;
      const r = down < h - 1 ? down : up === 0 ? h - 1 : 1 + ((down - 1) % (h - 2));
      return { x: across + end * CLIFF_ACROSS, y: (h * (h - 1)) / 2 + r, sheet: map.get(c, row) };
    };
    const whole = (f, from, to, down) => part(f.x, f.y, f.sheet, from, to, down);
    // corners filled in round, on the left (i 0) or right (1). under(): does rock beside it stop just above here?
    const corner = (which, i, sheet = type) => part(13 * CLIFF_ACROSS, which + i, sheet);
    const isRock = (c, r) => ['front', 'side'].includes(this.kind(map, c, r));
    const under = (c) => isRock(c, row - 1) && map.inside(c, row) && !this.kind(map, c, row);

    if (type.cliff === 'steps') {
      const left = this.kind(map, col - 1, row) !== 'steps';
      const right = this.kind(map, col + 1, row) !== 'steps';
      const list = [part(left && right ? 3 : left ? 0 : right ? 2 : 1, row === foot ? 2 : row === top ? 0 : 1)];
      // the rock they're cut into shows past their edges
      const rock = isFront(col - 1) ? col - 1 : isFront(col + 1) ? col + 1 : null;
      if (rock !== null && (left || right)) list.unshift(whole(face(rock), 0, 1));
      return list;
    }
    if (type.cliff === 'side') {
      const right = this.between(map, col, row).way === 'right';
      const starts = row === top && map.inside(col, row - 1) && !this.kind(map, col, row - 1);
      // where another front runs up against it on its low side
      const beside = right ? col - 1 : col + 1;
      const rock = isFront(beside);
      const list = [part((right ? 0 : 1) + (rock ? 2 : 0), starts ? 4 : ((row % 4) + 4) % 4)];
      if (rock) list.unshift(whole(face(beside), right ? 0 : 0.5, right ? 0.5 : 1));
      // (the sheet they're on is the front's)
      const front = this.kind(map, col, row + 1) === 'front' ? map.get(col, row + 1) : null;
      if (front) list.push(corner(CLIFF_CORNER.top, right ? 0 : 1, front));
      if (under(beside)) list.push(corner(CLIFF_CORNER.near, right ? 0 : 1, map.get(beside, row - 1).cliff === 'front' ? map.get(beside, row - 1) : front ?? type));
      return list;
    }
    // a front ends where there's no cliff beside its foot, with a side going on up from it or grass over it,
    // and maybe more of the hill stepping back behind it
    const list = [];
    const cap = this.kind(map, col, top - 1) === 'side' ? 0 : 2;
    const end = (i) => whole(face(col, 1 + i + cap + (isFront(col + (i ? 1 : -1)) ? 4 : 0)), i && (ends[0] || drops[0]) ? 0.5 : 0, !i && (ends[1] || drops[1]) ? 0.5 : 1);
    const ends = [-1, 1].map((d) => !this.kind(map, col + d, foot) && map.inside(col + d, foot));
    // where the one beside it starts lower, its top curves down to that one's
    const drops = [-1, 1].map((d, i) => !ends[i] && map.get(col + d, row) && !this.kind(map, col + d, row));
    const drop = (i) => whole(face(col, 9 + i + (this.kind(map, col + (i ? 1 : -1), row + 1) ? 0 : 2)), i && (ends[0] || drops[0]) ? 0.5 : 0, !i && (ends[1] || drops[1]) ? 0.5 : 1);
    if (![...ends, ...drops].some(Boolean)) list.push(whole(face(col), 0, 1));
    if (ends[0]) list.push(end(0));
    if (ends[1]) list.push(end(1));
    [-1, 1].forEach((d, i) => {
      if (drops[i]) list.push(drop(i));
      // (a curve comes down to its top, but a side stands beside it)
      if (ends[i] && isFront(col + d)) list.unshift(whole(face(col + d), i ? 0.75 : 0, i ? 1 : 0.25, row === top && cap ? 4 : 0));
      if (ends[i] && under(col + d)) list.push(corner(CLIFF_CORNER.near, i));
      if (row === top && cap && this.kind(map, col + d, row - 1) === 'side' && this.kind(map, col + d, row) === 'front') list.push(corner(CLIFF_CORNER.next, i));
      if (row === top && !cap && ends[i]) list.push(corner(CLIFF_CORNER.end, i));
      if (row === foot && isRock(col + d, row) && isRock(col + d, row + 1)) list.push(corner(CLIFF_CORNER.far, i));
    });
    return list;
  },

  // the cliffs over the ground from firstCol, firstRow to lastCol, lastRow, with x(half) and y(half) as in
  // drawDualCorner() (dualgrid.js)
  draw(map, firstCol, lastCol, firstRow, lastRow, x, y) {
    if (!map.forFrame || !this.on(map)) return;
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        if (!map.get(col, row)?.cliffImg) continue;
        const left = x(2 * col);
        const w = x(2 * col + 2) - left;
        const top = y(2 * row);
        for (const p of this.pieces(map, col, row)) {
          const n = CLIFF_PX;
          const over = top + (y(2 * row + 2) - top) * (p.down / n);
          if (p.sheet.cliffImg) image(p.sheet.cliffImg, left + p.from * w, over, (p.to - p.from) * w, y(2 * row + 2) - over, (p.x + p.from) * n, p.y * n + p.down, (p.to - p.from) * n, n - p.down);
        }
      }
    }
  },

  // everything the cliffs in a box of tiles look like, as one string, so a chunk knows to paint again
  // (TileCache.readNames() in tilemap.js): a piece can change from an edit a long way off
  looks(map, firstCol, lastCol, firstRow, lastRow) {
    if (!this.on(map)) return '';
    const out = [];
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        if (this.kind(map, col, row)) out.push(...this.pieces(map, col, row).map((p) => `${p.x},${p.y},${p.from},${p.to}`));
      }
    }
    return out.join(' ');
  },

  // ---------- light ----------

  // the ground and cliffs as boxes { x0, y0, x1, y1 }, world px, worked out once till a tile changes:
  //   levels  how high each ground there is is, px
  //   ground  the ground's, { h (px) }
  //   cliffs  the cliffs' tiles, { kind, low, high (px), way (a side's, between()), left, right, foot (is that
  //           edge of them the outside of the rock?) }
  shapes(map) {
    const kept = map.forFrame('cliffShapes');
    if (kept.has('all')) return kept.get('all');
    const { high } = this.heights(map);
    const ground = [];
    const cliffs = [];
    const open = new Map();
    for (let row = map.top; row < map.top + map.rows; row++) {
      const what = (c) => {
        if (!map.inside(c, row)) return null;
        const kind = this.kind(map, c, row);
        if (!kind) return { h: high[map.index(c, row)] * TILE };
        const { low, high: top, way } = this.between(map, c, row);
        return { kind, low: low * TILE, high: top * TILE, way, foot: kind === 'front' && this.kind(map, c, row + 1) !== 'front' };
      };
      // runs of the same along the row
      for (let col = map.left, end; col < map.left + map.cols; col = end) {
        const is = what(col);
        const key = JSON.stringify(is);
        for (end = col + 1; end < map.left + map.cols && JSON.stringify(what(end)) === key; end++);
        const [y0, y1] = [row * TILE, (row + 1) * TILE];
        if (is.kind) {
          const outside = (c) => {
            const h = what(c)?.h;
            return h !== undefined && h < is.high;
          };
          cliffs.push({ x0: col * TILE, y0, x1: end * TILE, y1, ...is, left: outside(col - 1), right: outside(end) });
          continue;
        }
        if (Number.isNaN(is.h)) continue;
        // one carrying on down from the row above is the same box
        const at = `${col},${end},${is.h}`;
        const last = open.get(at);
        if (last?.y1 === y0) last.y1 = y1;
        else {
          const box = { x0: col * TILE, y0, x1: end * TILE, y1, h: is.h };
          open.set(at, box);
          ground.push(box);
        }
      }
    }
    const all = { levels: [...new Set(ground.map((g) => g.h))], ground, cliffs };
    kept.set('all', all);
    return all;
  },

  // the cliffs px by px, read off the pictures of their pieces so light goes by the rock you see. null till
  // they've loaded. everything's w x h art px from left, top:
  //   what                    0 for ground, 1 rock, 2 steps
  //   contact                 how dark the shade round the foot of the rock is, 0 to 255
  //   rock, upper             canvases, solid where there's rock and where there's ground on top of a cliff
  //   exceptLow, exceptHigh   canvases of the cliffs' tiles, solid but for the ground under them (or on top),
  //                           running on CLIFF_LIGHT.under px beneath the rock
  //   exceptSteps             the same but for steps
  // shortcut: all of the map's cliffs in one. a huge map with hills all over wants it in chunks
  surface(map) {
    const kept = map.forFrame('cliffSurface');
    if (this.made && kept.has('all')) return kept.get('all');
    const key = JSON.stringify(this.shapes(map).cliffs);
    if (this.made?.map !== map || this.made.key !== key) {
      const surface = this.readSurface(map);
      if (!surface) return null;
      this.made = { map, key, surface };
    }
    kept.set('all', this.made.surface);
    return this.made.surface;
  },

  readSurface(map) {
    const n = CLIFF_PX;
    const { cliffs } = this.shapes(map);
    const { high } = this.heights(map);
    // the sheets' alpha
    const sheets = new Map();
    for (const type of new Set(map.tiles.map((name) => TILE_TYPES[name]).filter((t) => t?.cliff))) {
      if (!type.cliffImg) return null;
      const { canvas: img } = type.cliffImg;
      if (!this.sheets.has(img)) {
        const { width, height } = img;
        const ctx = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
        ctx.drawImage(img, 0, 0);
        this.sheets.set(img, { width, px: new Uint32Array(ctx.getImageData(0, 0, width, height).data.buffer) });
      }
      sheets.set(type, this.sheets.get(img));
    }
    // a tile more all round, for the shade
    const col0 = Math.min(...cliffs.map((c) => c.x0)) / TILE - 1;
    const row0 = Math.min(...cliffs.map((c) => c.y0)) / TILE - 1;
    const cols = Math.max(...cliffs.map((c) => c.x1)) / TILE + 1 - col0;
    const rows = Math.max(...cliffs.map((c) => c.y1)) / TILE + 1 - row0;
    const w = cols * n;
    const h = rows * n;
    const what = new Uint8Array(w * h);
    // how high the ground is, or the top of the rock, in tiles. -1 where it's not known yet
    const tall = new Int8Array(w * h).fill(-1);
    // each tile's { low, high }, if it's a cliff
    const tiles = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const [col, row] = [col0 + c, row0 + r];
        const at = r * n * w + c * n;
        if (!this.kind(map, col, row)) {
          tiles.push(null);
          const up = map.inside(col, row) ? high[map.index(col, row)] : NaN;
          if (!Number.isNaN(up)) for (let y = 0; y < n; y++) tall.fill(up, at + y * w, at + y * w + n);
          continue;
        }
        const span = this.between(map, col, row);
        tiles.push(span);
        for (const p of this.pieces(map, col, row)) {
          const sheet = sheets.get(p.sheet);
          const brink = p.sheet.cliff === 'front' && this.kind(map, col, row - 1) !== 'front';
          for (let y = p.down; y < n; y++) {
            for (let x = p.from * n; x < p.to * n; x++) {
              const px = sheet.px[(p.y * n + y) * sheet.width + p.x * n + x];
              if (px >>> 24 < 128) continue;
              // grass standing up behind the brink is lit with the ground it grows from (it's greener than it's red)
              if (brink && y < CLIFF_LIGHT.blades && ((px >> 8) & 255) > (px & 255)) continue;
              what[at + y * w + x] = p.sheet.cliff === 'steps' ? 2 : 1;
              tall[at + y * w + x] = span.high;
            }
          }
        }
      }
    }
    // the ground that shows in a cliff's tile is the ground it carries on from
    const beside = (i) => [i % w ? i - 1 : -1, i % w < w - 1 ? i + 1 : -1, i - w, i + w < w * h ? i + w : -1].filter((j) => j >= 0);
    let next = [];
    for (let i = 0; i < w * h; i++) if (!what[i] && tall[i] < 0) next.push(...beside(i).filter((j) => !what[j] && tall[j] >= 0));
    while (next.length) {
      const now = next;
      next = [];
      for (const i of now) {
        for (const j of beside(i)) {
          if (what[j] || tall[j] >= 0) continue;
          tall[j] = tall[i];
          next.push(j);
        }
      }
    }

    // the shade, out from every px on the edge of the rock over lower ground
    const contact = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      // (most of it's in among more rock)
      if (!what[i] || (what[i - 1] && what[i + 1] && what[i - w] && what[i + w])) continue;
      const lower = beside(i).filter((j) => !what[j] && tall[j] >= 0 && tall[j] < tall[i]);
      if (!lower.length) continue;
      const part = what[i] === 2 ? CLIFF_LIGHT.steps : 1;
      const reach = Math.min(CLIFF_LIGHT.most, CLIFF_LIGHT.reach + (tall[i] - tall[lower[0]] - 1) * CLIFF_LIGHT.taller) * part;
      const [cx, cy] = [i % w, Math.floor(i / w)];
      const down = Math.floor(reach / GROUND_SHADE.slant);
      for (let y = Math.max(0, cy - down); y <= Math.min(h - 1, cy + down); y++) {
        for (let x = Math.max(0, cx - Math.floor(reach)); x <= Math.min(w - 1, cx + reach); x++) {
          const j = y * w + x;
          if (what[j] || tall[j] < 0 || tall[j] >= tall[i]) continue;
          const near = 1 - Math.hypot(x - cx, (y - cy) * GROUND_SHADE.slant) / (reach + 1);
          if (near > 0) contact[j] = Math.max(contact[j], near ** 1.5 * 255 * part);
        }
      }
      // and on that px itself, or part way between two zooms there's a light line along the rock
      contact[i] = Math.max(...lower.map((j) => contact[j]));
    }

    // a canvas solid where is(i, its tile's { low, high }) in the cliffs' tiles
    const canvas = (is) => {
      const made = Object.assign(document.createElement('canvas'), { width: w, height: h, stamp: 1 });
      const image = new ImageData(w, h);
      const px = new Uint32Array(image.data.buffer);
      tiles.forEach((tile, t) => {
        if (!tile) return;
        const at = Math.floor(t / cols) * n * w + (t % cols) * n;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (is(at + y * w + x, tile)) px[at + y * w + x] = 0xff000000;
      });
      made.getContext('2d').putImageData(image, 0, 0);
      return made;
    };
    // is there ground this tall at px i, or by it if it's rock?
    const under = CLIFF_LIGHT.under;
    const ground = (i, up) => {
      if (what[i] !== 1) return !what[i] && tall[i] === up;
      for (let y = -under; y <= under; y++) {
        for (let x = Math.abs(y) - under; x <= under - Math.abs(y); x++) {
          const j = i + y * w + x;
          if (j >= 0 && j < w * h && !what[j] && tall[j] === up) return true;
        }
      }
      return false;
    };
    return {
      left: col0 * n, top: row0 * n, w, h, what, contact,
      rock: canvas((i) => what[i] === 1),
      upper: canvas((i, { high: up }) => !what[i] && tall[i] === up),
      exceptLow: canvas((i, { low }) => !ground(i, low)),
      exceptHigh: canvas((i, { high: up }) => !ground(i, up)),
      exceptSteps: canvas((i) => what[i] !== 2),
    };
  },

  // draws box b's part of one of surface()'s canvases on ctx, in world px
  put(ctx, surface, name, b) {
    const w = b.x1 - b.x0;
    const h = b.y1 - b.y0;
    ctx.drawImage(surface[name], b.x0 / ART_SCALE - surface.left, b.y0 / ART_SCALE - surface.top, w / ART_SCALE, h / ART_SCALE, b.x0, b.y0, w, h);
  },

  // puts the cliffs' shade in px, a w x h picture of the ground's from left, top, art px (GroundShade.picture()),
  // and takes everything else's off the rock
  shadeGround(map, px, left, top, w, h) {
    const s = this.on(map) && this.surface(map);
    if (!s) return;
    for (let y = Math.max(top, s.top); y < Math.min(top + h, s.top + s.h); y++) {
      for (let x = Math.max(left, s.left); x < Math.min(left + w, s.left + s.w); x++) {
        const from = (y - s.top) * s.w + x - s.left;
        const to = (y - top) * w + x - left;
        px[to] = Math.max(s.what[from] ? 0 : px[to], (s.contact[from] << 24) >>> 0);
      }
    }
  },

  // each flight of steps, worked out once till a tile changes: { x0, y0, x1, y1 (world px), low, high (px), count (how
  // many steps, two to a tile) }
  flights(map) {
    const kept = map.forFrame('cliffFlights');
    if (kept.has('all')) return kept.get('all');
    const all = [];
    for (const { kind, x0, y0, x1, y1, low, high } of this.shapes(map).cliffs) {
      if (kind !== 'steps') continue;
      const above = all.find((f) => f.x0 === x0 && f.x1 === x1 && f.y1 === y0 && f.low === low && f.high === high);
      if (above) above.y1 = y1;
      else all.push({ x0, y0, x1, y1, low, high });
    }
    for (const f of all) f.count = (f.y1 - f.y0) / STEP_DEEP;
    kept.set('all', all);
    return all;
  },

  // the sun's shadows on a map with cliffs, all of them but buildings', added to ctx (a mask in the light's
  // own px, size { w, h }). one height of ground at a time, on scratch: what's on top of a hill comes down on
  // the ground below as far down the screen as the hill's high, and further along by as much more height as
  // that's below it. then what isn't that ground is taken off again. one that gets to some steps comes down
  // them instead, a step at a time, and carries on over the ground from the bottom of them
  //   away    how far along the ground a px of height's shadow goes
  //   within  world box, the only part that's used
  //   things  [{ x, y (its foot), reach (how far its shadow goes at most, px), lay(ctx, clip) }]
  //   flat    lays the shadows of what's got no height of its own (shots) on a ctx
  // true if there were any
  sunShade(ctx, scratch, map, size, world, away, within, things, flat) {
    const { levels, ground, cliffs } = this.shapes(map);
    const surface = this.surface(map);
    if (!surface) return false;
    const near = (b, by = 0) => b.x0 < within.x1 + by && b.x1 > within.x0 - by && b.y0 < within.y1 + by && b.y1 > within.y0 - by;
    const seen = cliffs.filter((c) => near(c));
    const flights = this.flights(map).filter((f) => near(f, LIGHTING.longestShadow));
    const all = things.map((t) => {
      const on = flights.find((f) => t.x >= f.x0 && t.x < f.x1 && t.y - 1 >= f.y0 && t.y - 1 < f.y1);
      return { ...t, h: this.level(map, t.x, t.y - 1), on };
    });
    // how far down flight f thing t is, in steps, or null if it's nowhere its shadow could be on them
    const stepOf = (t, f) => (t.on ? (t.on === f ? (t.y - 1 - f.y0) / STEP_DEEP : null) : t.h >= f.high ? 0 : t.h === f.low ? f.count : null);
    const each = Math.min(CLIFF_LIGHT.step, (STEP_DEEP * (1 - 1 / CLIFF_LIGHT.stretch)) / Math.max(0.01, 1 + away.y));
    const c = scratch.ctx;
    const inset = CLIFF_LIGHT.inset * ART_SCALE;
    const add = (alpha) => {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
    };
    // does t's shadow get to any of boxes, dropped this far?
    const lands = (t, by, boxes) => {
      const [x, y] = [t.x + away.x * by, t.y + away.y * by + by];
      return boxes.some((b) => b.x0 < x + t.reach && b.x1 > x - t.reach && b.y0 < y + t.reach && b.y1 > y - t.reach);
    };
    // lays t's shadow as it is on ground this far below it, if that gets to any of boxes. only the parts of it that go
    // over the tops of flights, or all but those
    const drop = (t, by, boxes, over = null, but = false) => {
      if (!lands(t, by, boxes)) return;
      const [dx, dy] = [away.x * by, away.y * by + by];
      c.save();
      c.translate(dx, dy);
      if (over?.length) {
        // (every px of a thing goes the same way from where it stands, so what goes over between two spots is between
        // two lines)
        const far = 2 * LIGHTING.longestShadow;
        const lean = away.x / away.y;
        c.beginPath();
        if (but) c.rect(t.x - 2 * far, t.y - 2 * far, 4 * far, 4 * far);
        for (const f of over) {
          c.moveTo(f.x0 - lean * far, f.y0 - far);
          c.lineTo(f.x1 - lean * far, f.y0 - far);
          c.lineTo(f.x1 + lean * far, f.y0 + far);
          c.lineTo(f.x0 + lean * far, f.y0 + far);
          c.closePath();
        }
        c.clip(but ? 'evenodd' : 'nonzero');
      }
      t.lay(c, { x0: within.x0 - dx, y0: within.y0 - dy, x1: within.x1 - dx, y1: within.y1 - dy });
      c.restore();
    };
    const start = () => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      c.clearRect(0, 0, size.w, size.h);
      world(c);
    };
    const finish = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      add(1);
      ctx.drawImage(scratch.canvas, 0, 0, size.w, size.h, 0, 0, size.w, size.h);
    };
    for (const g of levels) {
      const here = ground.filter((b) => b.h === g && near(b));
      if (!here.length && !seen.some((b) => b.low === g || b.high === g)) continue;
      start();
      // the cliffs' own
      c.fillStyle = '#000';
      c.beginPath();
      for (const b of cliffs) {
        if (b.high <= g || b.kind === 'steps') continue;
        const down = b.low - g;
        const box = { x0: b.x0 + (b.left ? inset : 0), y0: b.y0 + down, x1: b.x1 - (b.right ? inset : 0), y1: b.y1 + down - (b.foot ? inset : 0), h: b.high - g };
        if (!near(box, LIGHTING.longestShadow)) continue;
        boxShadow(box, null, away).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
      }
      c.fill();
      // things' that come down here from higher up, if they get past the brink
      for (const t of all) {
        if (t.on) {
          const { low, high, count } = t.on;
          const step = stepOf(t, t.on);
          if (g === high) drop(t, -step * each, here);
          else if (g <= low) drop(t, (count - step) * each + low - g, here);
          continue;
        }
        if (t.h === g) t.lay(c, within);
        if (t.h <= g) continue;
        // what goes over the brink where there are steps comes down those
        const by = flights.filter((f) => f.high === t.h && f.low >= g && away.y > 0.01 && t.y <= f.y0 + 1 && lands(t, 0, [f]));
        drop(t, t.h - g, here, by, true);
        for (const f of by) drop(t, f.count * each + f.low - g, here, [f]);
      }
      flat(c);
      // all but this ground
      const gone = (b) => c.clearRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
      for (const b of ground) if (b.h !== g && near(b)) gone(b);
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'destination-out';
      for (const b of seen) {
        if (b.low === g) this.put(c, surface, 'exceptLow', b);
        else if (b.high === g) this.put(c, surface, 'exceptHigh', b);
        else gone(b);
      }
      finish();
    }
    // steps are only shadowed by what's on them or at either end of them, a step at a time
    for (const f of flights) {
      if (!near(f)) continue;
      start();
      for (const t of all) {
        const step = stepOf(t, f);
        if (step === null || !lands(t, 0, [f])) continue;
        for (let n = 0; n < f.count; n++) {
          const box = { x0: f.x0, y0: f.y0 + n * STEP_DEEP, x1: f.x1, y1: f.y0 + (n + 1) * STEP_DEEP };
          c.save();
          c.beginPath();
          c.rect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
          c.clip();
          drop(t, (n - step) * each, [box]);
          c.restore();
        }
      }
      c.save();
      c.beginPath();
      c.rect(f.x0, f.y0, f.x1 - f.x0, f.y1 - f.y0);
      c.clip();
      flat(c);
      c.restore();
      c.globalAlpha = 1;
      c.globalCompositeOperation = 'destination-out';
      for (const b of seen) if (b.kind === 'steps' && b.x0 === f.x0 && b.y0 >= f.y0 && b.y1 <= f.y1) this.put(c, surface, 'exceptSteps', b);
      finish();
    }
    // and the faces turned away from the sun
    world(ctx);
    const len = Math.hypot(away.x, away.y) || 1;
    for (const b of seen) {
      if (b.kind === 'steps') continue;
      const turned = (b.kind === 'front' ? away.y : b.way === 'right' ? -away.x : away.x) / len;
      if (turned <= 0) continue;
      add(turned * CLIFF_LIGHT.face);
      this.put(ctx, surface, 'rock', b);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return true;
  },

  // takes lamp l off the ground up on hills it's lower than, and off the faces of cliffs it's up on top of
  // or that start above it. true if there was any
  lampShade(ctx, map, l) {
    const surface = this.on(map) && this.surface(map);
    if (!surface) return false;
    const { ground, cliffs } = this.shapes(map);
    const from = this.level(map, l.x, l.y);
    const see = from + l.z;
    const reach = l.radius * 1.6;
    const near = (b) => b.x0 < l.x + reach && b.x1 > l.x - reach && b.y0 < l.y + reach && b.y1 > l.y - reach;
    // by: how far out of its sight, px
    const shade = (by, fill) => {
      if (by <= 0) return;
      ctx.globalAlpha = Math.min(1, by / CLIFF_LIGHT.fade);
      fill();
    };
    const box = (b) => ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    ctx.fillStyle = '#000';
    for (const g of ground) if (g.h > from && near(g)) shade(g.h - see, () => box(g));
    for (const b of cliffs) {
      if (!near(b)) continue;
      if (b.kind === 'steps') {
        shade(b.low - see, () => box(b));
        continue;
      }
      if (b.high > from) shade(b.high - see, () => this.put(ctx, surface, 'upper', b));
      shade(b.low > from ? b.low - see : from - b.high + CLIFF_LIGHT.fade, () => this.put(ctx, surface, 'rock', b));
    }
    ctx.globalAlpha = 1;
    return true;
  },
};
