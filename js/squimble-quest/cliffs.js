// cliffs: ground at different heights. a hill is painted with three kinds of tile (the "cliff" setting in
// tiles.js), and everything else about it is worked out from them, so map files have nothing new in them:
//   front  the rock face you see. paint it as many rows tall as the hill is high: the ground above it is
//          that much higher than the ground under it
//   side   the hill's left and right edges, running up the screen from the end of a front. seen from the front there's
//          no face to them, so they're ground from the top out to a grassy edge at the drop, and walked on up to it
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
//            up on a hill it's below (lampShade()), and lights a face as the upright thing it is, stone by stone
//            (lampFaces()). it all goes by the rock as it's drawn (surface())
//   shots    fly out over a cliff from the top of it, and stop at it from below (passes()). seeing's the same, and so's
//            swinging a weapon (clearFloor() in swings.js), but a slam comes down on the brink (brink())
//   falling  walking stops at the drop, but rolling, being knocked back and being batted all go over it (goOver())
//
// the sheets (tiles/normal/cliff_*.png), CLIFF_PX px a tile. every piece fills its tile out to the edges, so cliffs line
// up with the ground beside them like any other tile:
//   front  8 tiles across that join up, then the same as each sort of end, left then right: with low ground beside it, the
//          same on a front with no hill's edge going on up from it, with the lawn at the top come down beside it, the
//          last row of that, then with a front further back beside it, and one nearer. down, a row for a front 1 tall, then 2 rows for one 2 tall, up to
//          CLIFF_TALLEST
//          then the px over the lawn of the tufts on its edge, for each sort of end with lawn beside it (tufts())
//   side   high ground on the right, then on the left, then the same two again, solid where the low ground shows past
//          the edge. down, CLIFF_ACROSS that join up, then as many for the top of a
//          side, for its foot, and for one that's both
//   steps  left edge, middle, right edge, both edges. down, top, middle, bottom

const CLIFF_PX = 16;
const CLIFF_ACROSS = 8;
const CLIFF_TALLEST = 4;
// how far the sides of steps keep feet off them, px, on the steps (keepOff()) and beside them (rails())
const CLIFF_ARMS = 8;
// how far from the drop at a hill's sides feet stop, px (rims())
const CLIFF_RIM = 8;
// how far the lawn beside a front comes over the end of it at most, art px
const CLIFF_LAWN = 2;
// how far down the screen one step goes, px
const STEP_DEEP = TILE / 2;
const CLIFF_LIGHT = {
  // how much of a shadow's darkness a face has with the sun right behind it, 0 to 1
  face: 0.4,
  // how far the foot of the rock is up from the bottom of its tile, about, art px (the sun's shadow of it starts there)
  inset: 3,
  // how far up from its foot a front's sides are straight, past where its corners are cut round, art px
  round: 6,
  // how far down a front's top tile the grass standing up behind its brink comes, art px
  blades: 3,
  // how far shadows on the ground run on under the edge of the rock, art px, so softening them leaves no
  // light line along it
  under: 2,
  // how much lower each step is than the last as far as shadows on them go, px, and how much further one's stretched
  // going down them at most, times. (they're really steeper than the sun, so it'd miss them and land past the foot)
  step: 5,
  stretch: 1.6,
  // a lamp comes up over this many px as it's carried up over the ground it's lighting, and over this many each step
  // comes out of the shadow of what's above it
  fade: 20,
  stepFade: 12,
  // and this much sooner for one on its way up some steps, px
  early: 12,
  // how high up a lamp on a hill counts as being when it shines down off it, px: at its own low height, each step back from
  // the brink put the dark under it four steps further out. and the parts of that its light comes from, lowest first, so
  // the edge of that dark's softer the further out it is
  lift: 64,
  parts: Array.from({ length: 14 }, (_, i) => 0.6 * 4 ** (i / 13)),
  // how much of the top and the foot of a front's tiles can be ground, art px
  band: 5,
  // the shade round the foot of the rock (groundshade.js): how far it goes, art px, for one 1 tile tall
  // and for each tile more, up to most, and how much steps have of it
  reach: 5,
  taller: 1.5,
  most: 8,
  steps: 0.5,
  // how much of the sky's light is lost at the foot of a face, to none this far up it (art px), and in the corner by a
  // face that stands further forward, to none this far along, 0 to 1 (groundshade.js)
  foot: 0.45,
  up: 14,
  corner: 0.75,
  along: 9,
  // the nearest anything can be to a beam, px, or held right up to a face it'd be a dot
  nearest: 30,
  // how lamps skim along a face: how far out from it a beam and a glow count as more than they are, px, and how square on
  // to it they have to be to light it at all, and as much as they can, 0 to 1
  beamOut: 6,
  glowOut: 18,
  // how far out in front of a face a lamp is by the time it's all lit, px: level with it, it isn't
  level: 4,
  skims: [0.15, 0.65],
  // steps catch more from the side than a face, on their flat tops, as if it was this much further out, px
  tread: 12,
  // how much of the sun's light the sides of stones turned away from it lose, next to a lamp's
  sun: 0.7,
};
// the sides of stones, by how light the rock's painted (0 to 255, from, lightest first): how much of the light from
// the left and from the right they lose. it's painted lit from the left, so the light sides face that way
const CLIFF_SIDES = [
  { from: 152, left: 0, right: 0.15 }, // ledges
  { from: 124, left: 0, right: 0.5 },
  { from: 101, left: 0.4, right: 0 },
  { from: 78, left: 0.5, right: 0.2 }, // cracks
  { from: 0, left: 0.6, right: 0.6 },
];

// shadow(b) of boxes[i]. a step's runs on into the next one up's, or each left a notch
function stepShadow(shadow, boxes, i) {
  const [b, next] = [boxes[i], boxes[i + 1]];
  return b.flight && next?.flight === b.flight ? convexHull([...shadow(b), ...shadow(next)]) : shadow(b);
}

const Cliffs = {
  // where lights are this frame and what's down below them (below()). lighting.js empties it
  lamps: new WeakMap(),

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
            const climb = this.climb(kind, top, foot, map.get(c, r + dr));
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
      const climb = this.climb(kind, top, foot, map.get(col, row));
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

  // how high the ground in tile col, row is, or a side's lawn if its drop's on the side of it a front is (d: which side of the
  // front this is, -1 or 1). NaN for any other cliff
  lawnBeside(map, col, row, d) {
    if (this.kind(map, col, row) !== 'side') return map.inside(col, row) ? this.heights(map).high[map.index(col, row)] : NaN;
    const { low, high, way } = this.between(map, col, row);
    return way === (d < 0 ? 'left' : 'right') ? high : low;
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

  // what stops feet at the drop along a hill's sides, from either side of it, boxes in world px
  rims(map) {
    if (!map.forFrame || !this.on(map)) return [];
    const kept = map.forFrame('cliffRims');
    if (!kept.has('all')) {
      kept.set('all', this.shapes(map).cliffs.filter((b) => b.kind === 'side').map((b) => ({ x: b.way === 'right' ? b.x0 : b.x1 - CLIFF_RIM, y: b.y0, w: CLIFF_RIM, h: b.y1 - b.y0 })));
    }
    return kept.get('all');
  },

  // what stops feet along the sides of steps, where there's no rock beside them: boxes in world px, just outside them. on the
  // steps keepOff() keeps them as far in
  rails(map) {
    if (!map.forFrame || !this.on(map)) return [];
    const kept = map.forFrame('cliffRails');
    if (!kept.has('all')) {
      const rails = [];
      for (const { x0, x1, y0, y1 } of this.flights(map)) {
        for (const [col, x] of [[x0 / TILE - 1, x0 - CLIFF_ARMS], [x1 / TILE, x1]]) {
          for (let row = y0 / TILE; row < y1 / TILE; row++) if (!this.kind(map, col, row)) rails.push({ x, y: row * TILE, w: CLIFF_ARMS, h: TILE, rail: true });
        }
      }
      kept.set('all', rails);
    }
    return kept.get('all');
  },

  // how many times x, y (a step about a px long) it is from feetX, feetY to the edge of a drop, or Infinity with none
  // within far. down steps isn't one
  brink(map, feetX, feetY, x, y, far) {
    if (!map.forFrame || !this.on(map)) return Infinity;
    let was = this.level(map, feetX, feetY);
    for (let out = 1; out <= far; out++) {
      const [px, py] = [feetX + x * out, feetY + y * out];
      const now = this.level(map, px, py);
      if (this.kind(map, map.colAt(px), map.rowAt(py)) === 'front' || was - now > TILE / 2) return out;
      was = now;
    }
    return Infinity;
  },

  // ---------- going over the edge ----------

  // where feet (a box) come down if they carry on towards x, y over a drop, or null if there isn't one within
  // CLIFF_FALL.brink px (or `look`), or nowhere clear to land. { x, y (px from here, as it looks: straight down the screen
  // from the edge is still over the edge), height (px), clear (how far out they're past the rock, px), out }. they go as
  // far out as they'd get in the time it takes, far(height) px, or less if there's something there
  drop(map, feet, x, y, far, look = CLIFF_FALL.brink) {
    const long = Math.hypot(x, y);
    if (!map.forFrame || !this.on(map) || !long) return null;
    const [middleX, middleY] = [feet.x + feet.w / 2, feet.y + feet.h / 2];
    const on = this.kind(map, map.colAt(middleX), map.rowAt(middleY));
    const from = this.level(map, middleX, middleY);
    if (from <= 0 || on === 'steps' || on === 'front') return null;
    // a look from far off is rougher, since every enemy up there does it every frame
    const step = look > CLIFF_FALL.brink ? 8 : 2;
    let spot = null;
    for (let out = step; out <= (spot ? far(spot.height) : look); out += step) {
      const over = { ...feet, x: feet.x + (x / long) * out, y: feet.y + (y / long) * out };
      if (this.wallsOff(map, over, from)) break;
      const height = this.under(map, over, from);
      if (spot && height !== spot.height) break;
      if (height) spot = { x: over.x - feet.x, y: over.y - feet.y, height, clear: spot?.clear ?? out, out };
    }
    return spot;
  },

  // the tiles a box touches, [col, row] each
  tilesOf(map, box) {
    const tiles = [];
    for (let row = map.rowAt(box.y); row <= map.rowAt(box.y + box.h - 0.01); row++) {
      for (let col = map.colAt(box.x); col <= map.colAt(box.x + box.w - 0.01); col++) tiles.push([col, row]);
    }
    return tiles;
  },

  // is there something in the way of a box that's from px up: higher ground, or anything solid on its own?
  wallsOff(map, box, from) {
    const level = (col, row) => this.level(map, (col + 0.5) * TILE, (row + 0.5) * TILE);
    const stopped = this.tilesOf(map, box).some(([col, row]) => {
      if (!map.get(col, row)) return true;
      const up = level(col, row);
      return up > from || (up === from && this.kind(map, col, row) !== 'front' && map.blocksFeet(col, row));
    });
    return stopped || (map.posts ?? []).some((post) => boxesOverlap(box, post) && level(map.colAt(post.x), map.rowAt(post.y)) === from);
  },

  // how far below a box from px up the ground is, px, or 0 if it can't land there. ground lower down is drawn that
  // much further down the screen
  under(map, box, from) {
    for (let height = TILE; height <= from; height += TILE) {
      const down = { ...box, y: box.y + height };
      const clear = this.tilesOf(map, down).every(([col, row]) => {
        const kind = this.kind(map, col, row);
        return kind !== 'front' && kind !== 'steps' && !map.blocksFeet(col, row) && this.level(map, (col + 0.5) * TILE, (row + 0.5) * TILE) === from - height;
      });
      if (clear) return [...(map.posts ?? []), ...this.rims(map)].some((solid) => boxesOverlap(down, solid)) ? 0 : height;
    }
    return 0;
  },

  // a body's wider than its feet, so at the side of some steps its arms would go into the rock or hang off. how far to move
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
    const low = left * TILE + CLIFF_ARMS + feet.w / 2;
    const high = (right + 1) * TILE - CLIFF_ARMS - feet.w / 2;
    const to = low > high ? (low + high) / 2 : Math.max(low, Math.min(high, middle));
    const off = to - middle;
    const most = (off * x < 0 ? Math.abs(x) : 0) + Math.abs(y) / 2;
    return Math.max(-most, Math.min(most, off));
  },

  // ---------- drawing ----------

  // the pieces cliff tile col, row shows, first underneath, each { x, y (in its sheet, tiles), sheet (the tile
  // kind it's off), from, to (the part of it that's drawn, 0 to 1 across) }
  pieces(map, col, row) {
    const type = map.get(col, row);
    const { top, foot } = this.run(map, col, row);
    const across = ((col % CLIFF_ACROSS) + CLIFF_ACROSS) % CLIFF_ACROSS;
    const isFrontAt = (c, r) => this.kind(map, c, r) === 'front';
    const isFront = (c) => isFrontAt(c, row);
    const part = (x, y, sheet = type, from = 0, to = 1) => ({ x, y, sheet, from, to });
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
    const whole = (f, from, to) => part(f.x, f.y, f.sheet, from, to);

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
      // where a front runs up against it on its low side, that has its own edge
      const { way } = this.between(map, col, row);
      const beside = way === 'right' ? col - 1 : col + 1;
      if (isFront(beside)) return [];
      // its edge wanders, but not where it meets the corner of a front
      const goesOn = (r) => this.kind(map, col, r) === 'side' && this.kind(map, beside, r) !== 'front';
      const end = (goesOn(row - 1) ? 0 : 1) + (goesOn(row + 1) ? 0 : 2);
      // (columns start at different places down it, so hills side by side don't match)
      const down = (((row + col * 3) % CLIFF_ACROSS) + CLIFF_ACROSS) % CLIFF_ACROSS;
      return [part(way === 'right' ? 0 : 1, end * CLIFF_ACROSS + down)];
    }
    // which piece a front is on its left (-1) and right (1), nothing if it carries straight on there
    const endOf = (d) => {
      const c = col + d;
      const right = d > 0 ? 1 : 0;
      if (!map.inside(c, row) || this.kind(map, c, row) === 'steps') return null;
      if (isFront(c)) {
        // one that stands a row or more nearer you or further back
        const on = this.run(map, c, row);
        if ((row === top && on.top === top) || (row === foot && on.foot === foot)) return null;
        const nearer = on.foot - foot || on.top - top;
        return nearer ? (nearer > 0 ? 11 : 9) + right : null;
      }
      // the lawn at the top come down beside it, as far as this row or further, or else lower ground, with the hill's edge
      // going on up from its corner or not
      const high = this.between(map, col, row).high;
      const lawn = (r) => !isFrontAt(c, r) && this.lawnBeside(map, c, r, d) === high;
      if (lawn(row)) return (row === foot || !lawn(row + 1) ? 7 : 5) + right;
      const up = this.kind(map, col, row - 1) === 'side' || this.kind(map, c, row - 1) === 'front';
      return (row === top && !up ? 3 : 1) + right;
    };
    const [left, right] = [endOf(-1), endOf(1)];
    if (left !== null && right !== null) return [whole(face(col, left), 0, 0.5), whole(face(col, right), 0.5, 1)];
    return [whole(face(col, left ?? right ?? 0), 0, 1)];
  },

  // the tufts tile col, row shows if it's the lawn beside a front, whose ends have the rest of them. pieces, as above
  tufts(map, col, row) {
    const list = [];
    for (const d of [-1, 1]) {
      if (this.kind(map, col, row) === 'front' || this.kind(map, col + d, row) !== 'front') continue;
      for (const p of this.pieces(map, col + d, row)) {
        const end = Math.floor(p.x / CLIFF_ACROSS);
        // (odd ends are on a front's left)
        if (end >= 5 && end <= 8 && (end % 2 === 1) === d > 0) list.push({ ...p, x: p.x + 8 * CLIFF_ACROSS, from: 0, to: 1 });
      }
    }
    return list;
  },

  // the cliffs over the ground from firstCol, firstRow to lastCol, lastRow, with x(half) and y(half) as in
  // drawDualCorner() (dualgrid.js)
  draw(map, firstCol, lastCol, firstRow, lastRow, x, y) {
    if (!map.forFrame || !this.on(map)) return;
    for (let row = firstRow; row <= lastRow; row++) {
      for (let col = firstCol; col <= lastCol; col++) {
        const list = [...(map.get(col, row)?.cliffImg ? this.pieces(map, col, row) : []), ...this.tufts(map, col, row)];
        if (!list.length) continue;
        const left = x(2 * col);
        const w = x(2 * col + 2) - left;
        const top = y(2 * row);
        for (const p of list) {
          const n = CLIFF_PX;
          if (p.sheet.cliffImg) image(p.sheet.cliffImg, left + p.from * w, top, (p.to - p.from) * w, y(2 * row + 2) - top, (p.x + p.from) * n, p.y * n, (p.to - p.from) * n, n);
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
        const list = [...(this.kind(map, col, row) ? this.pieces(map, col, row) : []), ...this.tufts(map, col, row)];
        out.push(...list.map((p) => `${p.x},${p.y},${p.from},${p.to}`));
      }
    }
    return out.join(' ');
  },

  // ---------- light ----------

  // the ground and cliffs as boxes { x0, y0, x1, y1 }, world px, worked out once till a tile changes:
  //   levels  how high each ground there is is, px
  //   ground  the ground's, { h (px) }
  //   cliffs  the cliffs' tiles, { kind, low, high (px), way (a side's, between()), foot (is its bottom edge
  //           the outside of the rock?) }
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
        return { kind, low: low * TILE, high: top * TILE, way, foot: kind === 'front' && this.kind(map, c, row + 1) !== 'front', base: (this.run(map, c, row).foot + 1) * TILE };
      };
      // runs of the same along the row
      for (let col = map.left, end; col < map.left + map.cols; col = end) {
        const is = what(col);
        const key = JSON.stringify(is);
        for (end = col + 1; end < map.left + map.cols && JSON.stringify(what(end)) === key; end++);
        const [y0, y1] = [row * TILE, (row + 1) * TILE];
        if (is.kind) {
          cliffs.push({ x0: col * TILE, y0, x1: end * TILE, y1, ...is });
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
  //   tall                    how high the ground is there, or the top of the rock, tiles. -1 if there's none
  //   contact                 how dark the shade round the foot of the rock is, 0 to 255
  //   rock, upper, lower      canvases, solid where there's rock, and ground on top of a cliff and at the foot of it
  //   face, notFace           the rock and the grass standing up at its brink, and the rest of the cliffs' tiles
  //   fromLeft, fromRight     how much of the light from that side the rock loses (CLIFF_SIDES)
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
    // px of lawn drawn on a front, and of the line of grass along a side
    const lawn = new Set();
    const blades = new Set();
    const brinks = new Set();
    // and of the line of grass round the rock, with how high the ground it's part of is, tiles: the low ground at its foot and
    // past its ends, or the lawn beside it
    const line = new Map();
    // which of CLIFF_SIDES each px of the fronts is, from 1
    const sides = new Uint8Array(w * h);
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
          if (p.sheet.cliff === 'side') {
            // its grass is lit with the ground up there, right out to the last px before the drop, which counts as rock
            const isLow = (x, y) => x < 0 || x >= n || sheet.px[(p.y * n + y) * sheet.width + (p.x + 2) * n + x] >>> 24 > 127;
            const out = p.x ? 1 : -1;
            for (let y = 0; y < n; y++) {
              for (let x = 0; x < n; x++) {
                const down = isLow(x, y);
                what[at + y * w + x] = !down && isLow(x + out, y) ? 1 : 0;
                if (what[at + y * w + x]) blades.add(at + y * w + x);
                tall[at + y * w + x] = down ? span.low : span.high;
              }
            }
            continue;
          }
          // the lawn beside a front comes over the end of it, out to the line round it, which counts as rock
          const end = p.sheet.cliff === 'front' ? Math.floor(p.x / CLIFF_ACROSS) : 0;
          if (end >= 5 && end <= 8) {
            const step = end % 2 ? 1 : -1;
            for (let y = 0; y < n; y++) {
              const empty = (x) => sheet.px[(p.y * n + y) * sheet.width + p.x * n + x] >>> 24 < 128;
              const from = step > 0 ? 0 : n - 1;
              for (let x = from; Math.abs(x - from) < CLIFF_LAWN && empty(x); x += step) {
                lawn.add(at + y * w + x);
                tall[at + y * w + x] = span.high;
              }
            }
          }
          for (let y = 0; y < n; y++) {
            for (let x = p.from * n; x < p.to * n; x++) {
              if (lawn.has(at + y * w + x)) continue;
              const px = sheet.px[(p.y * n + y) * sheet.width + p.x * n + x];
              if (px >>> 24 < 128) continue;
              // grass standing up behind the brink is lit with the ground it grows from (it's greener than it's red.
              // at a tile's edges it's the line round the rock, which keeps the ground up there apart from what's below)
              if (brink && x > 0 && x < n - 1 && y < CLIFF_LIGHT.blades && ((px >> 8) & 255) > (px & 255)) {
                brinks.add(at + y * w + x);
                continue;
              }
              what[at + y * w + x] = p.sheet.cliff === 'steps' ? 2 : 1;
              tall[at + y * w + x] = span.high;
              const [red, green, blue] = [px & 255, (px >> 8) & 255, (px >> 16) & 255];
              const grass = p.sheet.cliff === 'front' && green > red;
              // (the line round the lawn beside it goes with that)
              if (grass && end >= 5 && end <= 8 && (end % 2 ? x : n - 1 - x) <= CLIFF_LAWN) line.set(at + y * w + x, span.high);
              else if (grass && ((end >= 1 && end <= 4 && x === (end % 2 ? 0 : n - 1)) || (y >= n - CLIFF_LIGHT.round && this.kind(map, col, row + 1) !== 'front'))) line.set(at + y * w + x, span.low);
              // (grass has no sides)
              if (p.sheet.cliff === 'front' && green <= red) sides[at + y * w + x] = 1 + CLIFF_SIDES.findIndex((side) => red * 0.3 + green * 0.59 + blue * 0.11 >= side.from);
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
      // (grass is meant to have one)
      if (!blades.has(i)) contact[i] = Math.max(...lower.map((j) => contact[j]));
    }

    // and on the faces, darker down to the foot and into corners
    for (const b of cliffs) {
      if (b.kind !== 'front') continue;
      for (let x = b.x0 / ART_SCALE; x < b.x1 / ART_SCALE; x++) {
        const col = Math.floor(x / n);
        const row = b.y0 / TILE;
        // how far it is along to a face further forward
        const forward = (c) => this.kind(map, c, row) === 'front' && (this.run(map, c, row).foot + 1) * TILE > b.base;
        const along = Math.min(forward(col - 1) ? x - col * n : n, forward(col + 1) ? (col + 1) * n - 1 - x : n);
        const corner = Math.max(0, 1 - along / CLIFF_LIGHT.along) ** 1.5 * CLIFF_LIGHT.corner;
        for (let y = b.y0 / ART_SCALE; y < b.y1 / ART_SCALE; y++) {
          const i = (y - row0 * n) * w + x - col0 * n;
          if (what[i] !== 1) continue;
          const foot = Math.max(0, 1 - (b.base / ART_SCALE - CLIFF_LIGHT.inset - y) / CLIFF_LIGHT.up) ** 1.5 * CLIFF_LIGHT.foot;
          contact[i] = Math.max(contact[i], Math.min(1, foot + corner) * 255);
        }
      }
    }

    // the line's in the same light as the ground, or it's lit up the side of a face with all dark past it. (it's only now, so
    // the shade still goes out from it)
    for (const [i, low] of line) {
      what[i] = 0;
      tall[i] = low;
    }

    // a canvas solid where is(i, its tile's { low, high }) in the cliffs' tiles, or as solid as it says, 0 to 1
    const canvas = (is) => {
      const made = Object.assign(document.createElement('canvas'), { width: w, height: h, stamp: 1 });
      const image = new ImageData(w, h);
      const px = new Uint32Array(image.data.buffer);
      tiles.forEach((tile, t) => {
        if (!tile) return;
        const at = Math.floor(t / cols) * n * w + (t % cols) * n;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) px[at + y * w + x] = (Math.round(is(at + y * w + x, tile) * 255) << 24) >>> 0;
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
      left: col0 * n, top: row0 * n, w, h, what, tall, contact,
      rock: canvas((i) => what[i] === 1),
      upper: canvas((i, { high: up }) => !what[i] && tall[i] === up && !brinks.has(i)),
      lower: canvas((i, { low }) => !what[i] && tall[i] === low),
      face: canvas((i) => what[i] === 1 || brinks.has(i)),
      notFace: canvas((i) => what[i] !== 1 && !brinks.has(i)),
      fromLeft: canvas((i) => CLIFF_SIDES[sides[i] - 1]?.left ?? 0),
      fromRight: canvas((i) => CLIFF_SIDES[sides[i] - 1]?.right ?? 0),
      exceptLow: canvas((i, { low }) => !ground(i, low)),
      exceptHigh: canvas((i, { high: up }) => !ground(i, up)),
      exceptSteps: canvas((i) => what[i] !== 2),
    };
  },

  // where front f's rock (solids()) is drawn to, which is a bit inside its tiles: { foot, left, right (how far in from the
  // bottom and the ends of them, px), leftTop, rightTop (where the low ground that shows past an end starts, world px), tops (where
  // each art px column of it starts, under the grass at its brink, world px) }.
  // read off the picture, so shadows start from the rock whatever's drawn
  drawnEdges(surface, f) {
    const { what, tall, w, left, top } = surface;
    const [x0, x1, y0, y1] = [f.x0 / ART_SCALE - left, f.x1 / ART_SCALE - left, f.y0 / ART_SCALE - top, f.y1 / ART_SCALE - top];
    const feet = [];
    const tops = [];
    for (let x = x0; x < x1; x++) {
      let y = y0;
      while (y < y1 && what[y * w + x] !== 1) y++;
      tops.push((y + top) * ART_SCALE);
      let up = 0;
      while (up < CLIFF_PX && !what[(y1 - 1 - up) * w + x]) up++;
      feet.push(up);
    }
    const foot = feet.sort((a, b) => a - b)[feet.length >> 1];
    const isLow = (x, y) => !what[y * w + x] && tall[y * w + x] === f.low / TILE;
    // (from above where its corners are cut round)
    const from = y1 - foot - CLIFF_LIGHT.round;
    const end = (x, step) => {
      let over = 0;
      while (over < CLIFF_PX / 2 && isLow(x + over * step, from)) over++;
      let y = from;
      while (over && y > y0 && isLow(x, y - 1)) y--;
      return [over * ART_SCALE, (y + top) * ART_SCALE];
    };
    const [[inLeft, leftTop], [inRight, rightTop]] = [end(x0, 1), end(x1 - 1, -1)];
    return { foot: foot * ART_SCALE, left: inLeft, right: inRight, leftTop, rightTop, tops };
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
    const solid = this.solids(map);
    const { edges } = solid;
    const steps = solid.steps.filter((b) => near(b.flight, LIGHTING.longestShadow));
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
        const { left = 0, right = 0 } = edges.get(b) ?? {};
        const box = { x0: b.x0 + left, y0: b.y0 + down, x1: b.x1 - right, y1: b.y1 + down - (b.foot ? inset : 0), h: b.high - g };
        if (!near(box, LIGHTING.longestShadow)) continue;
        boxShadow(box, null, away).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
      }
      // and their steps'
      const shadow = (b) => boxShadow({ x0: b.x0, x1: b.x1, y0: b.y0 - g, y1: b.y1 - g, h: b.h - g }, null, away);
      steps.forEach((b, i) => {
        if (b.h <= g) return;
        stepShadow(shadow, steps, i).forEach(([x, y], n) => (n ? c.lineTo(x, y) : c.moveTo(x, y)));
        c.closePath();
      });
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
    // and the sides of their stones that are
    for (const b of seen) {
      if (b.kind !== 'front' || !away.x) continue;
      add((Math.abs(away.x) / len) * CLIFF_LIGHT.sun);
      this.put(ctx, surface, away.x > 0 ? 'fromLeft' : 'fromRight', b);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    return true;
  },

  // where lamp l is when it comes to what's in its way: { x, y (where it's over, on the screen), from (how high the
  // ground is there), see (how high it is itself), deep (how far forward it is), flight (the steps it's on) }, px.
  // up the screen is further back and higher up at once, so ground h px high drawn at y is y + h forward (deep), and
  // all of a face is as far forward as its foot. light goes straight in x, deep and height.
  // one in the hand is where it's drawn as long as that's over the ground they're on, and no further than that, or held
  // out at a cliff it'd be up on top of it. on steps it's over their feet, and no further out than the side of them, or it'd be
  // down on the ground beside them
  lampAt(map, l) {
    let { x, y } = l;
    if (l.owner instanceof Character) {
      const feet = l.owner.y + l.owner.h / 2 - LIGHTING.thickness / 2;
      // (along a side it's the ground up there, right out to the drop)
      const on = (at) => {
        const kind = this.kind(map, map.colAt(at.x), map.rowAt(at.y));
        return kind && kind !== 'side' ? kind : this.level(map, at.x, at.y);
      };
      const start = { x: l.owner.x, y: feet };
      const ground = on(start);
      // how far out of some steps they are, as how far out it can be: nothing on them, and it comes to where it's held bit by
      // bit as they get off
      const ease = (px, side) => 3 * px + 4 * side;
      const beside = (b) => Math.max(0, b.x0 - start.x, start.x - b.x1);
      for (const f of this.flights(map)) {
        const out = ease(Math.max(0, f.y0 - feet, feet - f.y1), beside(f));
        if (out > TILE * 2) continue;
        x = Math.min(Math.max(f.x1 - 1, start.x) + out, Math.max(Math.min(f.x0 + 1, start.x) - out, x));
        y = Math.min(feet + out, Math.max(feet - out, y));
      }
      if (ground !== 'steps') {
        // (as far as it goes across, then back or forward, before the ground changes. to a fraction of a px, or it'd hop
        // along as they walk, and CLIFF_LIGHT.level short of that: right up against something, a hair's move has it over
        // the edge or not)
        const gap = CLIFF_LIGHT.level;
        const reach = (from, most, at) => {
          const way = Math.sign(most - from);
          const to = most + way * gap;
          const n = Math.max(1, Math.ceil(Math.abs(to - from) / 2));
          const there = (i) => on(at(lerp(from, to, i / n))) === ground;
          let i = 0;
          while (i < n && there(i + 1)) i++;
          if (i < n) for (let half = 0.5; half > 0.01; half /= 2) if (there(i + half)) i += half;
          return i < n ? from + way * Math.max(0, Math.abs(lerp(from, to, i / n) - from) - gap) : most;
        };
        // held out into a cliff or steps, higher up or the drop, it's at its side with them beside it and at its front with them in front, and
        // goes from one to the other round its corner. held past its side, it comes back level with its front over a few px,
        // whether or not they're in front of it
        const past = (to) => 2 * Math.max(0, to - gap);
        const corners = this.shapes(map).cliffs.filter((b) => (b.high > ground || (b.high === ground && b.kind !== 'side')) && b.low <= ground && (b.y0 >= feet || b.y1 <= feet) && b.x0 < Math.max(l.x, start.x) + TILE && b.x1 > Math.min(l.x, start.x) - TILE && b.y0 < Math.max(l.y, feet) + TILE && b.y1 > Math.min(l.y, feet) - TILE);
        for (const b of corners) {
          if (!beside(b)) continue;
          const dx = start.x < b.x0 ? 1 : -1;
          const cx = dx > 0 ? b.x0 : b.x1;
          const dy = b.y0 >= feet ? 1 : -1;
          const cy = dy > 0 ? b.y0 : b.y1;
          // (held straight out past the corner, it's back at its side by the time they are)
          const near = ease(Math.abs(feet - cy), Math.max(0, 24 - 2 * beside(b)));
          const held = (x - cx) * dx + gap;
          const across = Math.min(held, near);
          if (held > 0) x = cx - dx * gap + dx * across;
          const up = (y - cy) * dy + gap;
          if (up <= 0) continue;
          // (only just into its front it's hardly moved that way)
          const round = Math.max(near, Math.min(TILE * 3 - 6 * up, 12 * Math.abs(feet - cy)));
          y -= dy * Math.min(up, round, Math.max(0, up - past((cx - x) * dx)));
          if (held > 0) x = cx - dx * gap + dx * Math.min(across, Math.max(0, round - up));
        }
        x = reach(start.x, x, (v) => ({ x: v, y: feet }));
        // and past the far corner of what they're in front of
        for (const b of corners) {
          const over = Math.max(b.x0 - x, x - b.x1);
          if (over < 0 || beside(b)) continue;
          y = b.y0 >= feet ? Math.min(y, b.y0 - gap + past(over)) : Math.max(y, b.y1 + gap - past(over));
        }
        y = reach(feet, y, (v) => ({ x, y: v }));
      }
    }
    const from = this.level(map, x, y);
    const flight = this.flights(map).find((f) => x >= f.x0 && x < f.x1 && y >= f.y0 && y < f.y1);
    return { x, y, from, see: from + l.z, deep: y + from, flight };
  },

  // what stands in a lamp's way, worked out once till a tile changes:
  //   solids  the ground as boxes from the bottom up, { x0, x1, y0, y1 (how far forward: lampAt()), h (px), flight (the
  //           steps it is: they slope up to h) }
  //   steps   slices of those, for the shadows they throw on the ground, from the bottom up
  //   fronts  each front's face in one piece, { x0, x1, y0, y1 (the bottom of its tiles), low, high (px), deep, edges
  //           (drawnEdges()) }
  //   edges   the same by shapes()' boxes of them
  //   back    how far back the ground's been moved for that, px
  // they're as far forward and as wide as the rock's drawn, not its tiles, or shadows start off to the side of it
  solids(map) {
    const kept = map.forFrame('cliffSolids');
    if (kept.has('all')) return kept.get('all');
    const { ground, cliffs } = this.shapes(map);
    const solids = ground.map((g) => ({ x0: g.x0, x1: g.x1, y0: g.y0 + g.h, y1: g.y1 + g.h, h: g.h }));
    const fronts = [];
    const tiles = new Map();
    for (const b of cliffs) {
      if (b.kind === 'front') {
        let front = fronts.find((f) => f.x0 === b.x0 && f.x1 === b.x1 && f.y1 === b.y0 && f.base === b.base);
        if (front) front.y1 = b.y1;
        else fronts.push((front = { ...b, deep: b.base + b.low }));
        tiles.set(b, front);
      } else if (b.kind === 'side') {
        const above = solids.find((s) => s.side && s.x0 === b.x0 && s.x1 === b.x1 && s.y1 === b.y0 + b.high && s.h === b.high);
        if (above) above.y1 += TILE;
        else solids.push({ side: true, x0: b.x0, x1: b.x1, y0: b.y0 + b.high, y1: b.y1 + b.high, h: b.high });
      }
    }
    const surface = this.surface(map);
    const ends = new Map();
    let back = 0;
    for (const f of fronts) {
      f.edges = this.drawnEdges(surface, f);
      back = Math.max(back, f.edges.foot);
      const { left, right } = f.edges;
      for (const [key, by] of [[`${f.deep},${f.x0},left`, left], [`${f.deep},${f.x1},right`, right]]) ends.set(key, by);
      f.deep -= f.edges.foot;
    }
    // all of the ground goes back by the same, so there are no gaps in it for light to get in by
    for (const b of solids) {
      const [x0, x1] = [b.x0 + (ends.get(`${b.y1},${b.x0},left`) ?? 0), b.x1 - (ends.get(`${b.y1},${b.x1},right`) ?? 0)];
      Object.assign(b, { x0, x1, y0: b.y0 - back, y1: b.y1 - back });
    }
    // steps go back a tile in all, however high they go, and on to the ground behind. something a bit higher every few px
    // flipped the light each time a lamp got to the next bit, so they're a slope, or enough slices of one for their shadows
    const steps = [];
    for (const flight of this.flights(map)) {
      const { x0, x1, low, high } = flight;
      const foot = flight.y1 + low;
      solids.push({ flight, x0, x1, y0: foot - TILE - back, y1: foot, h: high });
      const parts = flight.count;
      for (let i = 0; i < parts; i++) {
        const y1 = foot - (i * TILE) / parts;
        steps.push({ flight, x0, x1, y0: y1 - TILE / parts - (i === parts - 1 ? back : 0), y1, h: lerp(low, high, (i + 0.5) / parts) });
      }
    }
    const all = { solids, steps, fronts, back, edges: new Map([...tiles].map(([b, front]) => [b, front.edges])) };
    kept.set('all', all);
    return all;
  },

  // solids() for the lamp at `at` (lampAt()). steps it's over are drawn flat with the rock beside them, so they'd black that
  // out right next to it: they're not in its way at all, and more so bit by bit as it comes off either end of them, or
  // right away beside them
  solidsFor(map, at) {
    const all = this.solids(map);
    const part = (b) => {
      const f = b.flight;
      const k = f ? Math.max(0, f.x0 - at.x, at.x - f.x1) / CLIFF_LIGHT.level + Math.max(0, f.y0 - at.y, at.y - f.y1) / TILE : 1;
      return k < 1 ? { ...b, h: lerp(f.low, b.h, k) } : b;
    };
    return { ...all, solids: all.solids.map(part), steps: all.steps.map(part) };
  },

  // how high lamp `at` (lampAt()) counts as being as it shines over something h px high, px: where it is, or for what it's up
  // on, `part` of CLIFF_LIGHT.lift. one on its way up some steps comes to that bit by bit
  over(at, h, part = 1) {
    const up = Math.min(1, Math.max(0, 1 - (h - at.from) / TILE));
    return lerp(at.see, at.from + Math.max(CLIFF_LIGHT.lift, at.see - at.from) * part, up);
  },

  // how high up something at x, deep has to be to be seen from `at` (lampAt()) over solids, px. -Infinity with nothing between
  hides(at, x, deep, solids) {
    return this.needs(at, this.crossed(at, x, deep, solids));
  },

  // the solids that are on the way from `at` to x, deep, { b, near, far (the part of the way there that's over it, 0 to 1), slope
  // (steps', { at(way): how high they are there, top: the part of the way there they stop going up }) }
  crossed(at, x, deep, solids) {
    const dx = x - at.x;
    const dy = deep - at.deep;
    const over = [];
    for (const b of solids) {
      let near = 0;
      let far = 1;
      for (const [d, lo, hi] of [[dx, b.x0 - at.x, b.x1 - at.x], [dy, b.y0 - at.deep, b.y1 - at.deep]]) {
        if (Math.abs(d) < 1e-6) {
          if (lo >= 0 || hi <= 0) far = -1;
        } else {
          near = Math.max(near, Math.min(lo / d, hi / d));
          far = Math.min(far, Math.max(lo / d, hi / d));
        }
      }
      if (far - near < 1e-4) continue;
      const f = b.flight;
      const slope = f && { at: (way) => Math.min(b.h, f.low + ((b.y1 - at.deep - dy * way) / TILE) * (b.h - f.low)), top: (b.y1 - TILE - at.deep) / (dy || 1e-6) };
      over.push({ b, near, far, slope });
    }
    return over;
  },

  // and how high up it has to be for those, for `part` of the light (over())
  needs(at, crossed, part) {
    let need = -Infinity;
    // to get over something h px high this part of the way there
    const past = (h, way) => {
      const see = this.over(at, h, part);
      need = Math.max(need, see + (h - see) / Math.max(way, 1e-3));
    };
    for (const { b, near, far, slope } of crossed) {
      // over its far edge if it's lower than the lamp, or its near one. steps are as high as they are at each, or where they stop
      // going up
      if (slope) for (const way of [near, far, slope.top]) if (way >= near && way <= far) past(slope.at(way), way);
      if (!slope) past(b.h, b.h < this.over(at, b.h, part) ? far : near);
    }
    return need;
  },

  // thing t (lightthings.js) down below the hill lamp l's on, or null if it isn't: { lamp (l as it is from the ground t's on:
  // lampAt()), hidden (how far up from its foot the hill hides it at world x, px, for each of CLIFF_LIGHT.parts), seen (how
  // much of it isn't hidden, 0 to 1), up (0 to 1: how much it counts as up there, and not on level ground with it) }. worked out once a frame
  below(map, l, t) {
    if (!this.on(map) || !l.shadows || l.pool || l.window || l.length > 0 || t.fall) return null;
    let kept = this.lamps.get(l);
    if (!kept) this.lamps.set(l, (kept = { at: this.lampAt(map, l), things: new Map() }));
    if (!kept.at.from) return null;
    if (!kept.things.has(t)) kept.things.set(t, this.lookDown(map, l, kept.at, t));
    return kept.things.get(t);
  },

  // below(), for lamp l at `at`
  lookDown(map, l, at, t) {
    const low = this.level(map, t.foot.x, t.foot.y - 1);
    if (at.from <= low || !this.surface(map)) return null;
    // (on its way up some steps it comes to all this bit by bit)
    const up = Math.min(1, (at.from - low) / TILE);
    const { solids, back } = this.solidsFor(map, at);
    const deep = t.foot.y + low;
    const [x0, x1] = [Math.min(at.x, t.box.x), Math.max(at.x, t.box.x + t.box.w)];
    const [y0, y1] = [Math.min(at.deep, deep) - back, Math.max(at.deep, deep)];
    const between = solids.filter((b) => b.h > low && b.x0 < x1 && b.x1 > x0 && b.y0 < y1 && b.y1 > y0);
    const from = { ...at, deep: at.deep - back * up };
    const hidden = (x) => {
      const crossed = this.crossed(from, x, deep, between);
      return CLIFF_LIGHT.parts.map((part) => (crossed.length ? Math.max(0, this.needs(from, crossed, lerp(1, part, up)) - low) : 0));
    };
    const tall = Math.max(1, t.height);
    return {
      lamp: { ...l, x: lerp(l.x, at.x, up), y: lerp(l.y, at.deep - low, up), z: at.from + lerp(l.z, Math.max(CLIFF_LIGHT.lift, l.z), up) - low },
      hidden,
      up,
      seen: hidden(t.foot.x).reduce((sum, h) => sum + Math.max(0, 1 - h / tall), 0) / CLIFF_LIGHT.parts.length,
    };
  },

  // lamp l's shadows of the hills, in black on ctx: what ground it's lower than, or can't see for the hills between (or
  // the brink it's back from), and the same up faces and steps. true if there was any
  lampShade(ctx, map, l) {
    const surface = this.on(map) && this.surface(map);
    if (!surface) return false;
    const { ground, cliffs } = this.shapes(map);
    const at = this.lampAt(map, l);
    const { solids, steps: slices, fronts, back } = this.solidsFor(map, at);
    const { from, see } = at;
    const reach = l.radius * 1.6;
    const near = (b) => b.x0 < l.x + reach && b.x1 > l.x - reach && b.y0 < l.y + reach && b.y1 > l.y - reach;
    const [about, steps] = [solids, slices].map((list) => list.filter((b) => b.x0 < l.x + reach && b.x1 > l.x - reach && b.y0 < at.deep + reach && b.y1 > at.deep - reach));
    const fade = Math.min(CLIFF_LIGHT.fade, l.z);
    // how much of it ground h px high gets, for how far over it it is
    // (up some steps it starts on what's at the top a bit early, as what's on the face by then is behind whoever's on them)
    const early = at.flight ? CLIFF_LIGHT.early * Math.min(1, (from - at.flight.low) / STEP_DEEP) : 0;
    const over = (h) => (h <= from ? 1 : Math.min(1, Math.max(0, (see + early - h) / fade)));
    const shade = (a, fill) => {
      if (a <= 0) return;
      ctx.globalAlpha = Math.min(1, a);
      fill();
    };
    const rect = (b) => ctx.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    const band = CLIFF_LIGHT.band * ART_SCALE;
    ctx.fillStyle = '#000';
    // the box l's light is all in: round it, or round its beam
    const half = l.cone === null ? Math.PI : l.cone / 2;
    const ends = half < 1.2 ? [-half, half].map((t) => [l.x + (Math.cos(l.aim + t) * l.radius) / Math.cos(half), l.y + (Math.sin(l.aim + t) * l.radius) / Math.cos(half)]) : [[l.x - l.radius, l.y - l.radius], [l.x + l.radius, l.y + l.radius]];
    const lights = { from: [0, 1].map((i) => Math.min([l.x, l.y][i], ...ends.map((p) => p[i]))), to: [0, 1].map((i) => Math.max([l.x, l.y][i], ...ends.map((p) => p[i]))) };
    // the ground, a height at a time
    const levels = new Map();
    const add = (h, b) => near(b) && (levels.get(h) ?? levels.set(h, []).get(h)).push(b);
    for (const g of ground) add(g.h, g);
    for (const b of cliffs) if (b.kind === 'side') add(b.high, b);
    // the strip of it along a front's foot only goes by its height: it's in the hill's own shadow, drawn inside it as it is,
    // and what other hills hide of it goes with the face, below
    for (const f of fronts) if (near(f)) shade(1 - over(f.low), () => ctx.fillRect(f.x0, f.y1 - band, f.x1 - f.x0, band));
    // and the ground that shows in fronts' tiles, along their foot and past their ends, or at the top with the lamp up there
    // (their rock's dark then)
    const edges = new Map();
    for (const f of fronts) {
      if (!near(f)) continue;
      const { foot, left, right, leftTop, rightTop } = f.edges;
      const y = f.y1 - foot;
      const at = from >= f.high ? f.high : f.low;
      const bits = from >= f.high ? [f] : [
        { x0: f.x0, x1: f.x1, y0: y, y1: f.y1 },
        { x0: f.x0, x1: f.x0 + left, y0: leftTop, y1: y },
        { x0: f.x1 - right, x1: f.x1, y0: rightTop, y1: y },
      ];
      (edges.get(at) ?? edges.set(at, []).get(at)).push(...bits.filter((b) => b.x1 > b.x0 && b.y1 > b.y0));
    }
    for (const [h, boxes] of levels) {
      const lit = over(h);
      const fill = (list) => {
        ctx.beginPath();
        list.forEach(rect);
        ctx.fill();
      };
      shade(1 - lit, () => fill(boxes));
      if (!lit) continue;
      const taller = [...about.filter((b) => !b.flight), ...steps].filter((b) => b.h > h);
      if (!taller.length) continue;
      const all = [...boxes, ...(edges.get(h) ?? [])];
      // (up on the hill it's as far from the brink as it was before that moved)
      const up = Math.min(1, Math.max(0, (from - h) / TILE));
      const deep = at.deep - back * up;
      const under = taller.filter((b) => at.x >= b.x0 && at.x <= b.x1 && deep >= b.y0 && deep <= b.y1);
      ctx.globalAlpha = 1;
      // too low to see over the brink from
      if (under.some((b) => this.over(at, b.h) < b.h)) {
        fill(all);
        continue;
      }
      ctx.save();
      ctx.beginPath();
      all.forEach(rect);
      ctx.clip();
      const shadow = (b, part) => boxShadow({ x0: b.x0, x1: b.x1, y0: b.y0 - h, y1: b.y1 - h, h: b.h - h }, { x: at.x, y: deep - h, z: this.over(at, b.h, lerp(1, part, up)) - h, radius: l.radius, over: 1 }, null);
      const cast = (boxes, part) => {
        if (!boxes.length) return;
        const kept = new Map(boxes.map((b) => [b, shadow(b, part)]));
        ctx.beginPath();
        boxes.forEach((_, i) => {
          stepShadow((b) => kept.get(b), boxes, i).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
          ctx.closePath();
        });
        ctx.fill();
      };
      const higher = (b) => h >= from || b.h >= from + TILE;
      cast(taller.filter(higher), 1);
      // down off the hill it's on, one for each part of the light, each inside the last, darker by as much each time
      // (only what has its shadow, at its longest, in the light)
      const brink = taller.filter((b) => {
        if (higher(b)) return false;
        const points = shadow(b, CLIFF_LIGHT.parts[0]);
        return [0, 1].every((i) => Math.min(...points.map((p) => p[i])) < lights.to[i] && Math.max(...points.map((p) => p[i])) > lights.from[i]);
      });
      CLIFF_LIGHT.parts.forEach((part, n, { length }) => {
        ctx.globalAlpha = 1 / (length - n);
        cast(brink, part);
      });
      ctx.globalAlpha = 1;
      ctx.restore();
    }
    for (const b of cliffs) {
      if (b.kind === 'steps' || !near(b)) continue;
      // the ground at the top of it, and at the foot of the drop if it's up there
      if (b.kind === 'front') shade(1 - over(b.high), () => this.put(ctx, surface, 'upper', b));
      // (over the last of the way up some steps, or it all went out at the top one)
      shade(1 - (b.high - from) / CLIFF_LIGHT.stepFade, () => this.put(ctx, surface, 'lower', b));
      if (b.low > from) {
        shade((b.low - see) / fade, () => this.put(ctx, surface, 'lower', b));
        shade((b.low - see) / fade, () => this.put(ctx, surface, 'face', b));
      } else shade((from - b.high) / fade + 1, () => this.put(ctx, surface, 'rock', b));
    }
    // the part of each face that's hidden, from its foot up (even where a beam misses it, for the grass along its foot), and no
    // further than its rock's drawn: the grass at the brink is in the light of the ground up there
    const wide = ART_SCALE;
    for (const f of fronts) {
      if (!near(f) || f.high <= from || f.low > see) continue;
      const between = about.filter((b) => b.y1 > Math.min(f.deep, at.deep) && b.y0 < Math.max(f.deep, at.deep));
      if (!between.length) continue;
      // (less of it over the last of the way up, as from the top its brink is the ground they're on)
      ctx.globalAlpha = Math.min(1, (f.high - from) / CLIFF_LIGHT.stepFade);
      ctx.beginPath();
      const end = Math.min(f.x1, l.x + reach);
      let start = Math.max(f.x0, Math.ceil((l.x - reach) / wide) * wide);
      // (0, not null: a face right at the end of its reach has no columns, and this has to end there too)
      let last = 0;
      // (from as far back as what it stands on gets it from, or the two don't meet)
      const lamp = { ...at, deep: at.deep - back * Math.min(1, Math.max(0, (from - f.low) / TILE)) };
      for (let x = start; ; x += wide) {
        const tall = f.y1 - f.edges.foot - f.edges.tops[Math.floor((x - f.x0) / wide)];
        const up = x >= end ? null : Math.round(Math.max(0, Math.min(tall, this.hides(lamp, x + wide / 2, f.deep, between) - f.low)) / wide) * wide;
        if (up === last) continue;
        if (last) ctx.rect(start, f.y1 - f.edges.foot - last, x - start, last);
        if (up === null) break;
        start = x;
        last = up;
      }
      ctx.fill();
    }
    // steps, each of them as far back as it is
    for (const f of this.flights(map)) {
      if (!near(f) || f.low > see) continue;
      const between = about.filter((b) => b.flight !== f);
      for (let i = 0; i < f.count; i++) {
        const k = (i + 0.5) / f.count;
        const h = lerp(f.low, f.high, k);
        for (let x = f.x0; x < f.x1; x += STEP_DEEP / 2) {
          const need = this.hides(at, x + STEP_DEEP / 4, f.y1 + f.low - k * TILE, between);
          shade((need - h) / CLIFF_LIGHT.stepFade, () => ctx.fillRect(x, f.y1 - (i + 1) * STEP_DEEP, STEP_DEEP / 2, STEP_DEEP));
        }
      }
    }
    ctx.globalAlpha = 1;
    return true;
  },

  // is there any of a hill in reach of lamp l?
  meets(map, l) {
    return this.on(map) && this.shapes(map).cliffs.some((b) => b.x0 < l.x + l.radius && b.x1 > l.x - l.radius && b.y0 < l.y + l.radius && b.y1 > l.y - l.radius);
  },

  // the faces lamp l stands on the ground in front of as walls' boxes (shadowBoxes() in lightshadows.js), for shadows to go up
  // (layWallShadow()). steps are part of the one they go up
  faces(map, l) {
    if (!this.on(map) || !this.surface(map)) return [];
    const { from, flight } = this.lampAt(map, l);
    return [
      ...this.solids(map).fronts.map((f) => ({ ...f, y1: f.y1 - f.edges.foot })),
      ...this.flights(map).filter((f) => f !== flight).map((f) => ({ ...f, y1: f.y1 - TILE - CLIFF_LIGHT.inset * ART_SCALE })),
    ].filter((f) => f.low === from).map((f) => ({ tile: true, x0: f.x0, x1: f.x1, y0: f.y0, face: f.y0, y1: f.y1, h: f.high - f.low }));
  },

  // beam l where it gets to a face dx, dy px away from it, or null if that's out of it: { lit (how much of it's left that near
  // its side, 0 to 1, as on the ground: beamWedge()), tall (how far up and down it goes there from as high as the lamp, px) }.
  // it's a cone, so it's just as wide on a face as it is on the ground in front of it
  beamAt(l, dx, dy) {
    const half = Math.min(l.cone, radians(170)) / 2;
    const [ax, ay] = [Math.cos(l.aim), Math.sin(l.aim)];
    const along = dx * ax + dy * ay;
    if (along <= 0) return null;
    const back = Math.max(0, CLIFF_LIGHT.nearest - Math.hypot(dx, dy));
    const far = Math.hypot(dx + ax * back, dy + ay * back);
    const ahead = (along + back) / far;
    const inside = half - Math.acos(Math.min(1, Math.max(-1, ahead)));
    if (inside <= 0) return null;
    return { lit: Math.min(1, inside / beamSoft(l), along / CLIFF_LIGHT.beamOut), tall: far * Math.sqrt(Math.max(0, (ahead / Math.cos(half)) ** 2 - 1)) };
  },

  // how much of its light a face gets from a lamp `off` px out from it and dx along it, 0 to 1: all of it from in front,
  // and none of it skimming along
  facing(l, off, dx) {
    if (off <= 0) return 0;
    const out = off + (l.cone === null ? CLIFF_LIGHT.glowOut : CLIFF_LIGHT.beamOut);
    const [none, all] = CLIFF_LIGHT.skims;
    return Math.min(1, off / CLIFF_LIGHT.level) * Math.min(1, Math.max(0, (out / Math.hypot(out, dx) - none) / (all - none)));
  },

  // the light on faces in drawOwnBatch()'s squares (lightlamps.js) on ctx, before any shadows. a face stands up from
  // its foot, but what was worked out on it was the floor further back, so a beam slid up it in a flat wedge. instead
  // a lamp's glow is round the spot on it that's nearest the lamp, as bright as it is from there, and a beam's the
  // end of its cone: as wide as it is on the ground at the foot of it, and round at the top. each stone's sides get it by which way they face. steps are so steep
  // they're lit like a face from in front too, but as floor below whoever's on them.
  // spare: a canvas (Lighting.sheet()) to work on. bars, pools and lights without shadows are left as they were
  lampFaces(ctx, spare, squares, cell, map) {
    const surface = this.on(map) && this.surface(map);
    if (!surface) return;
    const { fronts } = this.solids(map);
    const flights = this.flights(map);
    const c = spare.ctx;
    const jobs = [];
    for (const s of squares) {
      const { l } = s;
      if (!l.shadows || l.pool || l.window || l.length > 0) continue;
      const at = this.lampAt(map, l);
      const [right, bottom] = [s.x0 + s.size * cell, s.y0 + s.size * cell];
      const near = (b) => b.x0 < right && b.x1 > s.x0 && b.y0 < bottom && b.y1 > s.y0 && b.low < at.see + CLIFF_LIGHT.fade;
      // off: how far out in front of it the lamp is. middle: where on the screen it's level with the lamp
      const faces = fronts.filter((f) => near(f) && f.high > at.from).map((f) => ({ ...f, off: at.deep - f.deep, middle: f.y1 - at.see + f.low }));
      for (const f of flights) {
        if (!near(f)) continue;
        // as part of the face they go up, so what's lit carries on over both. out: how far out from the steps themselves
        const up = Math.min(1, Math.max(0, (at.see - f.low) / (f.high - f.low)));
        const out = at.deep - f.y1 - f.low + up * TILE;
        const off = at.deep - f.y1 - f.low + TILE;
        const ahead = at.from <= f.low ? 1 : Math.min(1, Math.max(0, off / CLIFF_LIGHT.beamOut));
        // how much of each step, from the bottom, is lit like a face
        const lit = Array.from({ length: f.count }, (_, i) => {
          const h = lerp(f.low, f.high, (i + 0.5) / f.count);
          return ahead * Math.min(1, Math.max(0, 1 + (h - at.from) / STEP_DEEP));
        });
        if (!lit.some((v) => v > 0)) continue;
        // a beam gets to each step as far back as it is, or from beside them to the ones it's drawn across
        const side = at.x < f.x0 || at.x > f.x1 ? Math.min(1, Math.max(0, (f.y1 - at.y) / TILE)) : 0;
        const middle = f.y1 - TILE - at.see + f.low;
        const fine = side && l.cone !== null ? 1 / 3 : 1;
        const strips = Array.from({ length: f.count / fine }, (_, n) => {
          const i = Math.floor(n * fine);
          const nearer = (1 - (i + 0.5) / f.count) * TILE;
          const y = f.y1 - (n + 0.5) * fine * STEP_DEEP;
          return { y0: f.y1 - (n + 1) * fine * STEP_DEEP, y1: f.y1 - n * fine * STEP_DEEP, dy: lerp(nearer - off, y - l.y, side), middle: lerp(middle + nearer, y, side) };
        });
        // (from beside them it's on what you tread on, as far back as they go and a bit further, or they'd be dark with a
        // lamp held right over them)
        const tread = CLIFF_LIGHT.tread * Math.min(1, Math.max(0, 1 + off / TILE));
        faces.push({ ...f, off, out: Math.max(tread, out + CLIFF_LIGHT.tread), middle, lit, strips });
      }
      for (const b of faces) {
        // (all of a face is as far back, and so are steps to anything but a beam)
        if (!b.strips || l.cone === null) b.strips = [{ y0: b.y0, y1: b.y1, dy: -b.off, middle: b.middle }];
        // how much of the bottom of a beam's round too: none of it from the ground it stands on, which it lights up to its foot
        b.under = Math.min(1, Math.max(0, (at.from - b.low) / TILE));
        for (const strip of b.strips) {
          // each column of it from the first that gets any to the last, { x, dark (how much of it's lost), tall (beamAt()) }, and from where to where they are
          strip.columns = [];
          for (let x = Math.max(b.x0, s.x0); x < Math.min(b.x1, right); x += cell) {
            const dx = x + cell / 2 - l.x;
            const lit = this.facing(l, b.out ?? b.off, dx);
            const beam = lit && l.cone !== null ? this.beamAt(l, dx, strip.dy) : { lit: 1, tall: 0 };
            const gets = lit && beam;
            if (gets || strip.columns.length) strip.columns.push({ x, dark: gets ? 1 - lit * beam.lit : 1, tall: gets ? beam.tall : 0 });
          }
          while (strip.columns.at(-1)?.dark >= 1) strip.columns.pop();
          strip.x0 = strip.columns[0]?.x ?? b.x1;
          strip.x1 = (strip.columns.at(-1)?.x ?? b.x1 - cell) + cell;
        }
        b.strips = b.strips.filter((strip) => strip.columns.length);
        b.from = Math.min(...b.strips.map((strip) => strip.x0));
        b.to = Math.max(...b.strips.map((strip) => strip.x1));
      }
      if (faces.length) jobs.push({ s, l, faces, see: at.see });
    }
    if (!jobs.length) return;
    fitCanvas(spare, ctx.canvas.width, ctx.canvas.height);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    for (const { s, l, faces, see } of jobs) {
      // ctx in world positions, kept to this light's slot and boxes. restore() after
      const into = (on, boxes) => {
        on.save();
        on.setTransform(1, 0, 0, 1, 0, 0);
        on.beginPath();
        on.rect(s.sx, s.sy, s.size, s.size);
        on.clip();
        on.setTransform(1 / cell, 0, 0, 1 / cell, s.sx - s.x0 / cell, s.sy - s.y0 / cell);
        if (!boxes) return;
        on.beginPath();
        for (const b of boxes) on.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
        on.clip();
      };
      // (ones the lamp's as far from and as high up share a glow)
      const shone = faces.filter((b) => b.strips.length);
      const glows = new Map();
      for (const f of shone) {
        const key = `${f.off},${f.middle}`;
        glows.set(key, [...(glows.get(key) ?? []), f]);
      }
      for (const here of glows.values()) {
        const far = Math.max(0, here[0].off) / l.radius;
        if (far >= 1 || here[0].off < -CLIFF_LIGHT.glowOut) continue;
        const level = Math.max(...lightAt(l, far)) / Math.max(...lightAt(l, 0), 0.001);
        into(c, here.flatMap((b) => b.strips));
        c.globalCompositeOperation = 'lighter';
        Lighting.drawLight(c, { ...l, y: here[0].middle, cone: null, rgb: l.rgb.map((v) => v * level) }, true);
        c.restore();
      }
      into(c);
      c.globalCompositeOperation = 'destination-out';
      const [ox, oy] = [s.sx - s.x0 / cell, s.sy - s.y0 / cell];
      // what a beam leaves dark up a face, from as high as the lamp (0) to the top of its cone (1)
      let round = null;
      if (l.cone !== null) {
        round = c.createLinearGradient(0, 0, 0, 1);
        round.addColorStop(Math.max(0, 1 - beamSoft(l) / (l.cone / 2)), 'rgba(0, 0, 0, 0)');
        round.addColorStop(1, '#000');
      }
      for (const b of shone) {
        for (const { y0, y1, middle, columns } of b.strips) {
          c.fillStyle = '#000';
          for (const { x, dark } of columns) {
            if (dark <= 0) continue;
            c.globalAlpha = dark;
            c.fillRect(x, y0, cell, y1 - y0);
          }
          if (!round) continue;
          c.fillStyle = round;
          // up from the middle, then down
          for (const [way, a, from, to] of [[-1, 1, middle - Math.min(middle, y1), middle - y0], [1, b.under, Math.max(middle, y0) - middle, y1 - middle]]) {
            if (a <= 0 || to <= from) continue;
            c.globalAlpha = a;
            for (const { x, tall } of columns) {
              if (tall <= 0) continue;
              c.setTransform(1 / cell, 0, 0, (way * tall) / cell, ox, oy + middle / cell);
              c.fillRect(x, from / tall, cell, (to - from) / tall);
            }
          }
          c.setTransform(1 / cell, 0, 0, 1 / cell, ox, oy);
        }
      }
      // f's steps, each with alpha a(how much like a face it's lit)
      const steps = (on, f, a) => {
        on.fillStyle = '#000';
        f.lit.forEach((lit, i) => {
          on.globalAlpha = a(lit);
          if (on.globalAlpha > 0) on.fillRect(f.x0, f.y1 - (i + 1) * STEP_DEEP, f.x1 - f.x0, STEP_DEEP);
        });
      };
      for (const b of shone) {
        if (b.lit) {
          steps(c, b, (lit) => 1 - lit);
          continue;
        }
        c.globalAlpha = 1;
        this.put(c, surface, 'notFace', b);
        // (a tile at a time, as it comes at each from a different way)
        for (let x = b.x0; x < b.x1; x += TILE) {
          if (x + TILE <= b.from || x >= b.to) continue;
          const dx = l.x - x - TILE / 2;
          c.globalAlpha = Math.abs(dx) / Math.hypot(dx, b.off, TILE);
          if (c.globalAlpha > 0) this.put(c, surface, dx > 0 ? 'fromRight' : 'fromLeft', { ...b, x0: x, x1: x + TILE });
        }
      }
      c.restore();
      into(ctx);
      ctx.globalCompositeOperation = 'destination-out';
      for (const b of faces) {
        ctx.globalAlpha = 1;
        if (b.lit) steps(ctx, b, (lit) => lit);
        else this.put(ctx, surface, 'face', b);
        // the ground up there's all shadow if it's over the lamp, but softening that left a light line along its grass
        if (b.high < see + CLIFF_LIGHT.early) continue;
        if (!b.lit) this.put(ctx, surface, 'upper', { ...b, y1: b.y0 + TILE });
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#000';
        ctx.fillRect(b.x0, b.y0 - ART_SCALE * 2, b.x1 - b.x0, ART_SCALE * 2);
      }
      ctx.restore();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    const { width, height } = ctx.canvas;
    ctx.drawImage(spare.canvas, 0, 0, width, height, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
  },
};

// streets one above another with walls between (the city's), as far as the sun's shadows go. their walls and stairs are
// ordinary tiles with a `terrace` (tiles.js), "face" for the wall and what tops it, "steps" for the stairs and what's
// down their sides. everything about how high the ground is works like the cliffs' above, but the tiles fill their
// squares, so there are no pictures to read, and stairs climb `rise` tiles a row
//
// a px of height is a px up the screen, so on ground h px higher than what casts it a shadow's moved back by h px of the
// sun's way, and h px up. that one rule does the streets, and stairs a step at a time.
// shortcut: Cliffs keeps its working out by map, so a map can have cliffs or terraces, not both
const Terraces = Object.assign(Object.create(Cliffs), {
  on(map) {
    const kept = map.forFrame('terracesOn');
    if (!kept.has('any')) kept.set('any', map.tiles.some((name) => TILE_TYPES[name]?.terrace));
    return kept.get('any');
  },

  kind(map, col, row) {
    const kind = map.get(col, row)?.terrace;
    return kind === 'face' ? 'front' : kind ?? null;
  },

  climb(kind, top, foot, type) {
    return kind === 'steps' ? Math.round((foot + 1 - top) * type.rise) : foot + 1 - top;
  },

  // does a shadow from x, y to its tip (px from there), `wide` ({ x, y }) round that, get to box b? a long one only
  // crosses a few of a flight's steps
  crosses(x, y, tip, wide, b) {
    const top = b.y0 - wide.y - y;
    const foot = b.y1 + wide.y - y;
    let near = 0;
    let far = 1;
    if (tip.y) {
      near = Math.max(0, Math.min(top / tip.y, foot / tip.y));
      far = Math.min(1, Math.max(top / tip.y, foot / tip.y));
    } else if (top > 0 || foot < 0) return false;
    if (near > far) return false;
    const x0 = x + tip.x * near;
    const x1 = x + tip.x * far;
    return b.x0 < Math.max(x0, x1) + wide.x && b.x1 > Math.min(x0, x1) - wide.x;
  },

  // the part of each flight of stairs that stands out in front of its wall, as solid boxes on the ground at its foot
  // (shadowBoxes() in lightshadows.js), two steps to each: { low (px), boxes }
  // shortcut: a landing's sloped like the rest, so it's out by half a tile
  stairs(map) {
    const kept = map.forFrame('terraceStairs');
    if (kept.has('all')) return kept.get('all');
    const all = this.flights(map).map((f) => {
      let row = map.rowAt(f.y1 - 1);
      const col = map.colAt(f.x0) - 1;
      while (row >= map.rowAt(f.y0) && this.kind(map, col, row) !== 'front') row--;
      const wall = (row + 1) * TILE;
      const slope = (f.high - f.low) / (f.y1 - f.y0);
      const boxes = [];
      for (let up = 0; up < f.y1 - f.y0; up += TILE) {
        const y1 = f.y1 - up * (1 - slope);
        if (y1 <= wall) break;
        const y0 = Math.max(wall, y1 - TILE * (1 - slope));
        boxes.push({ x0: f.x0, y0, x1: f.x1, y1, h: (up + TILE / 2) * slope });
      }
      return { low: f.low, boxes };
    });
    kept.set('all', all);
    return all;
  },

  // the sun's shadows of things [{ x, y (its foot), tall, tip (where the end of its shadow is from there, px), wide
  // (crosses()), lay(ctx, clip, cut: nothing outside clip shows),
  // box (for a building, what it stands on) }], added to ctx like Cliffs.sunShade()'s. faces: the walls' boxes
  // (wallBoxes()), for solid shadows to climb, with the stairs' own. without them they're left alone, as what isn't
  // solid climbs them by itself (layWallShadow())
  sunShade(ctx, scratch, map, size, world, away, within, things, { flat = null, faces = null } = {}) {
    const { levels, ground, cliffs } = this.shapes(map);
    const near = (b, by = 0) => b.x0 < within.x1 + by && b.x1 > within.x0 - by && b.y0 < within.y1 + by && b.y1 > within.y0 - by;
    const c = scratch.ctx;
    const all = things.map((t) => ({ ...t, h: this.level(map, t.x, t.y - 1), on: this.kind(map, map.colAt(t.x), map.rowAt(t.y - 1)) === 'steps' }));
    const stairs = faces ? this.stairs(map) : [];
    // t's shadow where the ground's at h, inside box b, if any of it gets to one of the boxes `onto`
    const drop = (t, h, b, onto = [b]) => {
      const by = t.h - h;
      // too short to get up there, or it'd have to go through the street it's on
      if (by <= -t.tall || (by > 0 && !t.on && away.y <= 0)) return;
      const [dx, dy] = [away.x * by, away.y * by + by];
      const [x, y] = [t.x + dx, t.y + dy];
      if (!onto.some((o) => this.crosses(x, y, t.tip, t.wide, o))) return;
      c.save();
      c.translate(dx, dy);
      t.lay(c, { x0: b.x0 - dx, y0: b.y0 - dy, x1: b.x1 - dx, y1: b.y1 - dy }, b !== within);
      c.restore();
    };
    const start = () => {
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
      c.clearRect(0, 0, size.w, size.h);
      world(c);
      c.fillStyle = '#000';
    };
    const finish = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 1;
      ctx.drawImage(scratch.canvas, 0, 0, size.w, size.h, 0, 0, size.w, size.h);
    };
    const shape = (points) => {
      c.beginPath();
      points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      c.fill();
    };
    const part = (b, draw) => {
      c.save();
      c.beginPath();
      c.rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
      c.clip();
      draw();
      c.restore();
    };
    const gone = (b) => c.clearRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    for (const g of levels) {
      const onto = ground.filter((b) => b.h === g && near(b)).map((b) => ({ x0: Math.max(b.x0, within.x0), y0: Math.max(b.y0, within.y0), x1: Math.min(b.x1, within.x1), y1: Math.min(b.y1, within.y1) }));
      if (!onto.length) continue;
      start();
      for (const t of all) drop(t, g, within, onto);
      for (const s of stairs) if (s.low === g) for (const b of s.boxes) if (near(b, LIGHTING.longestShadow)) shape(boxShadow(b, null, away));
      flat?.(c);
      for (const b of ground) if (b.h !== g && near(b)) gone(b);
      for (const b of cliffs) if ((faces || b.kind === 'steps') && near(b)) gone(b);
      finish();
    }
    start();
    for (const f of this.flights(map)) {
      if (!near(f)) continue;
      // only what's beside it, or up or down the sun's way from it, gets to any of its steps
      const beside = all.filter((t) => {
        const x0 = t.x + away.x * (t.h - f.high);
        const x1 = t.x + away.x * (t.h - f.low);
        return Math.max(x0, x1) + Math.max(0, t.tip.x) + t.wide.x > f.x0 && Math.min(x0, x1) + Math.min(0, t.tip.x) - t.wide.x < f.x1;
      });
      for (let n = 0; n < f.count; n++) {
        const b = { x0: f.x0, y0: f.y0 + n * STEP_DEEP, x1: f.x1, y1: f.y0 + (n + 1) * STEP_DEEP };
        if (near(b)) part(b, () => beside.forEach((t) => drop(t, lerp(f.high, f.low, (n + 0.5) / f.count), b)));
      }
    }
    for (const wall of faces ?? []) {
      const face = { x0: wall.x0, y0: wall.face, x1: wall.x1, y1: wall.y1 };
      if (!wall.tile || wall.face >= wall.y1 || !near(face)) continue;
      const low = this.level(map, wall.x0 + 1, wall.y1 + 1);
      const solid = [...all.filter((t) => t.box && t.h === low).map((t) => t.box), ...stairs.filter((s) => s.low === low).flatMap((s) => s.boxes)];
      const up = solid.map((b) => boxOnFace(b, wall, null, away)).filter(Boolean).map((points) => clipToBox(points, face)).filter((points) => points.length > 2);
      up.forEach(shape);
    }
    finish();
    world(ctx);
    ctx.globalCompositeOperation = 'source-over';
    return true;
  },
});

// ---------- falling ----------

// going over a cliff, px, px/s and seconds. brink: how far past the edge there has to be somewhere to land. gravity: the
// same as being batted's (FLING in weapons.js). a roll or a hop jumps off, up at `hop` and out at `carry`, and lands on
// its feet. anyone knocked off keeps the speed they were going and goes head over heels.
// hurts: the damage of being knocked off, for each tile down. stagger: how long they're down for, and from `dazes` tiles
// up a daze (DAZE.least). then a jump coming down on someone: how close, and each tile's damage and the shove.
// shake: px of it a tile, thud: the sound. look: how far off an enemy sees a way to jump down after you
const CLIFF_FALL = {
  brink: 64, gravity: 1400, hop: 190, carry: 250, hurts: 10, stagger: 0.5, dazes: 2,
  stomp: 30, stompDamage: 8, stompKnockback: 260, shake: 1.5, shakeTime: 0.15, thud: ['club-slam', 1.6, 0.3], look: 220,
};

// takes who over the edge they've just been stopped at, headed x, y, and gives back whether there was one. their feet
// are on the low ground from then on and it's how high up they are that changes, so shadows, sorting and what's in their way are
// all the ground's they'll land on. fall: { x, y (where from), by (where to from there), clear (the part of it till they're
// past the rock), jumped, rolled (how far through its roll it was), start, rise, lasts, time, up, turned }
function goOver(who, world, x, y) {
  const f = who.flung;
  const jumped = !f && Boolean(who.roll || who.hops);
  const speed = jumped ? CLIFF_FALL.carry : Math.hypot(who.pushVelocity.x, who.pushVelocity.y);
  const start = f?.up ?? 0;
  const rise = jumped ? CLIFF_FALL.hop : f && !f.down ? f.rise : 0;
  const lasts = (height) => (rise + Math.sqrt(rise ** 2 + 2 * CLIFF_FALL.gravity * (start + height))) / CLIFF_FALL.gravity;
  const spot = Cliffs.drop(world.map, who.feetBox(), x, y, (height) => speed * lasts(height));
  if (!spot) return false;
  const { height } = spot;
  // dust off the edge, before their feet are down there
  who.rollDust(Math.atan2(y, x));
  who.y += height;
  who.fall = { x: who.x, y: who.y, by: { x: spot.x, y: spot.y }, height, clear: spot.clear / spot.out, jumped, rolled: who.roll?.time ?? 0, start: start + height, rise, lasts: lasts(height), time: 0, up: start + height, turned: 0 };
  who.swing = who.follow = null;
  who.velocity = { x: 0, y: 0 };
  if (who.roll) who.roll.trail = [];
  if (f) {
    f.down = f.hopping = false;
    // the further down, the more times round
    f.turns = Math.round(f.turned) + (Math.cos(f.angle) < 0 ? -1 : 1) * Math.max(Math.abs(f.turns - Math.round(f.turned)), Math.round(height / TILE / 2), 1);
  }
  if (!jumped) who.cry?.('launch'); // enemy.js
  return true;
}

// moves someone falling, and lands them
function fallOn(who, dt, world) {
  const fall = who.fall;
  if (fall.pit) return Pits.fallOn(who, dt); // pits.js
  const left = fall.lasts - fall.time;
  fall.time = Math.min(fall.lasts, fall.time + dt);
  const part = fall.time / fall.lasts;
  who.x = fall.x + fall.by.x * part;
  who.y = fall.y + fall.by.y * part;
  fall.up = part < 1 ? Math.max(0, fall.start + fall.rise * fall.time - (CLIFF_FALL.gravity * fall.time ** 2) / 2) : 0;
  if (who.roll) who.roll.time = lerp(fall.rolled, ROLL.time, part);
  if (who.flung) {
    who.flung.up = fall.up;
    tumble(who, dt, left); // weapons.js
  } else if (!fall.jumped) fall.turned = part * (fall.by.x < 0 ? -1 : 1);
  if (part < 1) return;
  who.fall = null;
  // what it's landed on, for its dust
  who.tile = world.map.footing(...feetTile(who, world.map)); // warps.js
  who.squash = COMBAT.squashTime;
  const tiles = fall.height / TILE;
  who.camera?.shake(CLIFF_FALL.shake * tiles, CLIFF_FALL.shakeTime);
  if (fall.jumped) return landJump(who, world, fall, tiles);
  if (who.flung) {
    who.flung.rise = 0;
    touchDown(who, world); // weapons.js
  } else {
    who.pushVelocity = { x: 0, y: 0 };
    who.pushLocked = false;
    who.rollDust(undefined, 'slam-dust');
    who.rollSound(CLIFF_FALL.thud);
  }
  const damage = CLIFF_FALL.hurts * tiles;
  who.stagger = Math.max(who.stagger, CLIFF_FALL.stagger);
  if (tiles >= CLIFF_FALL.dazes && !who.camera) daze(who, DAZE.least);
  who.harm(damage, 'fall');
}

// on its feet off a jump. an attack asked for on the way down's a counter, and you land on whoever's under you
function landJump(who, world, fall, tiles) {
  if (!who.roll) {
    who.rollDust();
    who.rollSound(ROLL.landSound);
  } else {
    if (who.roll.strike) who.counter = ROLL.counterTime;
    who.endRoll(Math.hypot(fall.by.x, fall.by.y) / fall.lasts);
  }
  // only the player's, an enemy coming down on you would be out of nowhere
  if (!who.camera) return;
  const feet = who.feetBox();
  const at = { x: feet.x + feet.w / 2, y: feet.y + feet.h / 2 };
  const stomp = { ...WEAPON_DEFAULTS, damage: CLIFF_FALL.stompDamage * tiles, knockback: CLIFF_FALL.stompKnockback, stagger: CLIFF_FALL.stagger, hitStop: 0.05 };
  for (const t of who.targets(world)) {
    if (t.hittable() && inSplash(t, at.x, at.y, CLIFF_FALL.stomp)) hitWith(who, t, stomp, Math.atan2(t.y - who.y, t.x - who.x));
  }
}

// which way an enemy up on a hill goes to jump down after player, or null if that's no way to them (they're not below
// it, there's no edge towards them, or it's worse to stand on down there). it'll hop off when it gets there
function hopDown(enemy, map, player) {
  if (!map.forFrame || !Cliffs.on(map)) return null;
  const from = Cliffs.level(map, enemy.x, feetY(enemy)); // enemies.js
  const to = Cliffs.level(map, player.x, feetY(player));
  if (player.fall || to >= from) return null;
  // where they'd be if they were up here
  const [x, y] = [player.x - enemy.x, feetY(player) - (from - to) - feetY(enemy)];
  const feet = enemy.feetBox();
  for (const way of [towards(x, y), towards(x, 0), towards(0, y)]) {
    const spot = Cliffs.drop(map, feet, way.x, way.y, () => 0, CLIFF_FALL.look);
    if (!spot) continue;
    const down = map.footing(map.colAt(enemy.x + spot.x), map.rowAt(feetY(enemy) + spot.y + spot.height));
    if (tileHarm(down) <= tileHarm(enemy.tile)) return way; // pathfinding.js
  }
  return null;
}
