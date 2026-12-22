// footprints: the marks feet press into soft ground (a tile with prints, tiles.js: sand and dirt).
// Character.footstep() (character.js) leaves one every stride, the same moment as the step's sound, left
// then right, and sketch.js ages them (Footprints.update()) and draws them on the ground under everything
// that's on it (Footprints.draw()).
//
// each is a few art px drawn by hand below, a plain oval. it's a hollow lit from up
// the screen, like the clods and hollows in the dirt's own art: its far wall in shade, its floor a little
// darker than the ground, and the near lip catching light (printPx()). they're see-through, so they take
// on the colour of whatever ground they're in (a map's
// palette too). they don't fade: grains slide back in, a px at a time, the lip first and the deepest last.
//
// only for show like particles: they never change the game and they're forgotten on changing map
// (loadMap() in sketch.js)

const PRINTS = {
  // seconds until one's filled in, and how far through that its lip, floor and far wall start to go
  life: 16,
  goes: { l: 0.25, f: 0.4, d: 0.6 },
  // the most at once, so a crowd on a beach can't pile them up. the oldest go first
  most: 200,
  // how far each foot is from the middle, times how wide the feet are, and that up and down the screen
  // when walking across it, since the ground's seen at an angle
  apart: 0.24,
  squash: 0.6,
  // px round a print that all has to be ground that takes them, or it'd be cut off by grass or a wall
  room: 11,
  // [colour, how strong on ground with prints 1]
  d: ['62, 34, 18', 0.5],
  f: ['62, 34, 18', 0.3],
  l: ['255, 244, 214', 0.45],
};

// a print by the way it's walking, an art px a letter. slant is down to the right or up to the left, and
// flipped for the other two
const PRINT_SHAPES = {
  across: [
    '.####.',
    '######',
    '.####.',
  ],
  down: [
    '.##.',
    '####',
    '####',
    '.##.',
  ],
  slant: [
    '.##..',
    '####.',
    '.####',
    '..##.',
  ],
};

// a shape's px: [{ x, y, kind }], row by row. the light's from up the screen
function printPx(shape, flip) {
  const rows = PRINT_SHAPES[shape].map((row) => (flip ? [...row].reverse() : [...row]));
  const solid = (x, y) => rows[y]?.[x] === '#';
  const px = [];
  for (let y = 0; y <= rows.length; y++) {
    for (let x = 0; x < rows[0].length; x++) {
      if (solid(x, y)) px.push({ x, y, kind: solid(x, y - 1) ? 'f' : 'd' });
      else if (solid(x, y - 1)) px.push({ x, y, kind: 'l' });
    }
  }
  return px;
}

const Footprints = {
  // oldest first: { x, y (art px, its top left), left (seconds), px: [{ x, y, kind, until }], strength }
  list: [],

  clear() {
    this.list.length = 0;
  },

  // character c puts foot side (1 or -1) down, walking along its velocity
  step(c, map, side) {
    const speed = Math.hypot(c.velocity.x, c.velocity.y);
    if (!speed) return;
    const dir = { x: c.velocity.x / speed, y: c.velocity.y / speed };
    const feet = c.feetBox();
    const out = side * feet.w * PRINTS.apart;
    const x = c.x - dir.y * out;
    const y = feet.y + feet.h - ART_SCALE * 2 + dir.x * out * PRINTS.squash;
    if (!this.takes(map, x, y)) return;

    const slant = Math.abs(dir.x) > 0.38 && Math.abs(dir.y) > 0.38;
    const shape = slant ? 'slant' : Math.abs(dir.x) > Math.abs(dir.y) ? 'across' : 'down';
    const px = printPx(shape, slant && dir.x * dir.y < 0);
    for (const p of px) p.until = PRINTS.life * (1 - randomBetween(PRINTS.goes[p.kind], 1));
    this.list.push({
      x: Math.round(x / ART_SCALE - PRINT_SHAPES[shape][0].length / 2),
      y: Math.round(y / ART_SCALE - PRINT_SHAPES[shape].length / 2),
      left: PRINTS.life,
      px,
      strength: c.tile.prints,
    });
    if (this.list.length > PRINTS.most) this.list.shift();
  },

  // is it all soft ground round world x, y, with nothing lying on it (a rug)?
  takes(map, x, y) {
    for (const dy of [-PRINTS.room, PRINTS.room]) {
      for (const dx of [-PRINTS.room, PRINTS.room]) {
        if (!(map.get(map.colAt(x + dx), map.rowAt(y + dy))?.prints > 0)) return false;
      }
    }
    return !map.objectsAt(map.colAt(x), map.rowAt(y)).some((obj) => {
      const type = OBJECT_TYPES[obj.type];
      return !type.standing && !type.plant;
    });
  },

  update(dt) {
    for (const p of this.list) p.left -= dt;
    while (this.list.length && this.list[0].left <= 0) this.list.shift();
  },

  // everything one colour goes down in one fill, since canvas calls are what cost
  draw(view) {
    const paths = new Map();
    for (const p of this.list) {
      const x = p.x * ART_SCALE;
      const y = p.y * ART_SCALE;
      if (x > view.right || y > view.bottom || x < view.left - TILE || y < view.top - TILE) continue;
      // px side by side of the same kind go down as one
      for (let i = 0, run = 1; i < p.px.length; i += run, run = 1) {
        const { x: dx, y: dy, kind, until } = p.px[i];
        if (p.left <= until) continue;
        for (let next; (next = p.px[i + run]) && next.y === dy && next.x === dx + run && next.kind === kind && p.left > next.until;) run++;
        const [rgb, alpha] = PRINTS[kind];
        const css = `rgba(${rgb}, ${alpha * p.strength})`;
        if (!paths.has(css)) paths.set(css, new Path2D());
        paths.get(css).rect(x + dx * ART_SCALE, y + dy * ART_SCALE, ART_SCALE * run, ART_SCALE);
      }
    }
    // put back after, since p5 remembers the last fill it set
    const was = drawingContext.fillStyle;
    for (const [css, path] of paths) {
      drawingContext.fillStyle = css;
      drawingContext.fill(path);
    }
    drawingContext.fillStyle = was;
  },
};
