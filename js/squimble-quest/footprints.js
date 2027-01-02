// footprints: the marks feet press into soft ground (a tile with prints, tiles.js: sand and dirt).
// Character.footstep() (character.js) leaves one each time a foot comes down in its walk, the same moment as the
// step's sound, and sketch.js ages them (Footprints.update()) and draws them on the ground under everything
// that's on it (Footprints.draw()).
//
// each is drawn by hand below as one plain shape, the size of a squimble's sole: 14 art px long and 9
// wide, blunt at the toes and rounder at the heel, and bigger for anyone with bigger feet.
// it's a hollow lit from up the screen, like the clods and hollows in the dirt's own art: its far wall in
// shade, its floor a little darker than the ground, and the near lip catching light (printPx()). they're
// see-through, so they take on the colour of whatever ground they're in (a map's palette too). they don't
// fade: the ground slides back in from the edges, the lip first and the deepest last.
//
// something oily (a liquid with a sheen, tiles.js: elixir) sticks to feet too, so the next few steps out of it leave
// films of it on any ground: the same shapes in the sheen's colours, fainter each step, that dry up from the edges.
// they shine a little in the dark (lightUp()), and other liquids wash it off (Character.inLiquid())
//
// only for show like particles: they never change the game and they're forgotten on changing map
// (loadMap() in sketch.js)

const PRINTS = {
  // seconds until one's filled in, and how far through that its lip, floor and far wall start to go
  life: 16,
  goes: { l: 0.25, f: 0.4, d: 0.6 },
  // how uneven its edge gets as it fills in, 0 to 1
  ragged: 0.15,
  // the most at once, so a crowd on a beach can't pile them up. the oldest go first
  most: 200,
  // how far each foot is from the middle, times how wide the feet are, and that up and down the screen
  // when facing across it, where the pictures' feet are nearly in line
  apart: 0.46,
  squash: 0.23,
  // the feetWidth (config.js) the shapes below are drawn for. wider feet get them that much bigger
  feet: 24,
  // px round a print that all has to be ground that takes them, or it'd be cut off by grass or a wall
  room: 15,
  // [colour, how strong on ground with prints 1]
  d: ['62, 34, 18', 0.5],
  f: ['62, 34, 18', 0.3],
  l: ['255, 244, 214', 0.45],
};

// films of something oily off feet
const FILMS = {
  // steps it lasts, and how clear the last one is, next to 1 for the first
  steps: 8,
  faintest: 0.35,
  // seconds until one's dried up, and the last part of that it goes over
  life: 11,
  drying: 7,
  // its colours go round once every across art px and every turn seconds, and once every walk px you walk
  across: 26,
  turn: 16,
  walk: 420,
  // [how much lighter than the sheen's colours, how solid] for the film and for the glints that slide over it
  film: [0, 0.66],
  glint: [0.6, 0.8],
  // how many shades its colours go round in, and its fading
  hues: 12,
  fades: 5,
  // seconds between working out its colours again
  every: 0.15,
  // how far in from its edges bits of it are missing, first step and last, 0 to 1: there's less and less of it left on the foot
  gaps: [0.12, 0.46],
  // how much of its own colour it shines with in the dark, 1 is as clear as by a lamp
  light: 0.9,
  // the soft light round each: how strong, and how far it reaches, px
  halo: 0.16,
  reach: 34,
};

// a print by the way it's facing, an art px a letter: to the right, down, and down to the right. they're
// flipped for the other ways, so the toes always lead. across is the nearer foot, broader at the toes
// on the side towards the other one, and flipped for that
const PRINT_SHAPES = {
  across: [
    '.......######.',
    '.#############',
    '##############',
    '##############',
    '..##########..',
  ],
  down: [
    '..#####..',
    '.#######.',
    '#########',
    '#########',
    '#########',
    '#########',
    '#########',
    '.#######.',
  ],
  slant: [
    '.#######.....',
    '##########...',
    '###########..',
    '.############',
    '..###########',
    '....########.',
    '......####...',
  ],
};

// a shape's px, size times as big: [{ x, y, kind }], row by row. the light's from up the screen
function printPx(shape, flipX, flipY, size = 1) {
  const stretch = (list, flip) => {
    const n = Math.round(list.length * size);
    const out = Array.from({ length: n }, (_, i) => list[Math.floor(((i + 0.5) * list.length) / n)]);
    return flip ? out.reverse() : out;
  };
  const rows = stretch(PRINT_SHAPES[shape], flipY).map((row) => stretch([...row], flipX));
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

// the sheen's colours (SURFACE.sheen, surface.js) round and back in FILMS.hues shades, as [r, g, b]: { film, glints }.
// kept until the map's colours change
function filmColours() {
  if (filmColours.kept?.wears === MapColours.name) return filmColours.kept;
  const labs = SURFACE.sheen.colours.map((hex) => toOklab(hexToRgb(MapColours.hex(hex))));
  const round = [...labs, ...labs.slice(1, -1).reverse()];
  const shades = ([lighter]) => Array.from({ length: FILMS.hues }, (_, i) => {
    const at = (i / FILMS.hues) * round.length;
    const [L, a, b] = mixRgb(round[Math.floor(at)], round[(Math.floor(at) + 1) % round.length], at % 1);
    return fromOklab([L + (1 - L) * lighter, a * (1 - lighter), b * (1 - lighter)]).map(Math.round);
  });
  filmColours.kept = { wears: MapColours.name, film: shades(FILMS.film), glints: shades(FILMS.glint) };
  return filmColours.kept;
}

const Footprints = {
  // oldest first: { x, y (art px, its top left), left (seconds), px: [{ x, y, kind, until }], strength }
  list: [],
  // the same for films, with the type of liquid each is
  films: [],
  time: 0,

  clear() {
    this.list.length = 0;
    this.films.length = 0;
  },

  // character c puts foot side (1 its right, -1 its left) down, pointing the way it's facing like its picture
  step(c, map, side) {
    // no feet to leave any with
    if (c.settings.printSize === 0) return;
    const long = Math.hypot(c.facing.x, c.facing.y);
    const dir = { x: c.facing.x / long, y: c.facing.y / long };
    const feet = c.feetBox();
    const out = side * feet.w * PRINTS.apart;
    const x = c.x - dir.y * out;
    const y = feet.y + feet.h - ART_SCALE * 4 + dir.x * out * PRINTS.squash;
    const size = c.settings.printSize ?? feet.w / PRINTS.feet;
    const soft = this.takes(map, x, y, PRINTS.room * size, (tile) => tile.prints > 0);
    const oily = c.oily > 0 && this.takes(map, x, y, PRINTS.room * size, (tile) => !tile.liquid && !tile.solid && !tile.pit);
    if (!soft && !oily) return;

    const shape = dir.x && dir.y ? 'slant' : dir.x ? 'across' : 'down';
    const px = printPx(shape, dir.x < 0, shape === 'across' ? dir.x * side < 0 : dir.y < 0, size);
    // the middle's the last to fill in. random px all over would be speckle
    const midX = Math.max(...px.map((p) => p.x)) / 2;
    const midY = Math.max(...px.map((p) => p.y)) / 2;
    for (const p of px) {
      p.edge = Math.min(1, Math.hypot((p.x - midX) / midX, (p.y - midY) / midY) + randomBetween(0, PRINTS.ragged));
      p.until = PRINTS.life * (1 - PRINTS.goes[p.kind]) * p.edge;
    }
    const at = {
      x: Math.round(x / ART_SCALE - (PRINT_SHAPES[shape][0].length * size) / 2),
      y: Math.round(y / ART_SCALE - (PRINT_SHAPES[shape].length * size) / 2),
    };
    if (soft) this.list.push({ ...at, left: PRINTS.life, px, strength: c.tile.prints });
    if (oily) {
      const strength = FILMS.faintest + (1 - FILMS.faintest) * (c.oily / FILMS.steps);
      const bare = FILMS.gaps[0] + (FILMS.gaps[1] - FILMS.gaps[0]) * (1 - c.oily / FILMS.steps);
      const seed = Math.floor(Math.random() * 1000);
      // bites a few px across, in from the edges: holes in the middle look like faces
      const gone = (p) => (Math.sin(p.x * 0.9 + seed) * Math.sin(p.y * 1.1 + p.x * 0.4 + seed * 2) + 1) / 2 * bare * 1.3 > 1.08 - p.edge;
      const film = px.filter((p) => p.kind !== 'l' && !gone(p)).map((p) => ({ x: p.x, y: p.y, until: FILMS.drying * p.edge * 0.8 }));
      this.films.push({ ...at, left: FILMS.life, px: film, strength, liquid: c.oilyIn, middle: { x, y } });
      c.oily--;
    }
    for (const list of [this.list, this.films]) if (list.length > PRINTS.most) list.shift();
  },

  // is it all ground that's right(tile) room px round world x, y, with nothing lying on it (a rug)?
  takes(map, x, y, room, right) {
    for (const dy of [-room, room]) {
      for (const dx of [-room, room]) {
        const tile = map.get(map.colAt(x + dx), map.rowAt(y + dy));
        if (!tile || !right(tile)) return false;
      }
    }
    return !map.objectsAt(map.colAt(x), map.rowAt(y)).some((obj) => {
      const type = OBJECT_TYPES[obj.type];
      return !type.standing && !type.plant;
    });
  },

  update(dt) {
    this.time += dt;
    for (const list of [this.list, this.films]) {
      for (const p of list) p.left -= dt;
      while (list.length && list[0].left <= 0) list.shift();
    }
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
    for (const film of this.films) {
      for (const { x, y, w, css } of this.filmRuns(film, view)) {
        if (!paths.has(css)) paths.set(css, new Path2D());
        paths.get(css).rect(x, y, w, ART_SCALE);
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

  // a film's px that haven't dried up, side by side ones of a colour as one, in world px: [{ x, y, w, css, light (its
  // colour on the light map), rgb }]. none out of view. worked out again every FILMS.every seconds
  filmRuns(film, view) {
    const left = film.x * ART_SCALE;
    const top = film.y * ART_SCALE;
    if (left > view.right || top > view.bottom || left < view.left - TILE || top < view.top - TILE) return [];
    const tick = Math.floor(film.left / FILMS.every);
    if (film.tick === tick) return film.runs;
    film.tick = tick;
    film.runs = [];
    const { film: thin, glints } = filmColours();
    const fade = Math.ceil(Math.min(1, film.left / FILMS.drying) * FILMS.fades) / FILMS.fades;
    const clear = fade * film.strength * Math.min(1, film.liquid.sheen);
    const turned = this.time / FILMS.turn + ((view.left + view.right) / 2 + (view.top + view.bottom) / 4) / FILMS.walk;
    let run = null;
    for (const { x, y, until } of film.px) {
      if (film.left <= until) continue;
      // folds at a slant, a bit bent, so they don't run as straight stripes
      const ax = film.x + x;
      const ay = film.y + y;
      const along = (ax + ay * 1.7 + Math.sin(ay * 0.7 + ax * 0.25) * 2.5) / FILMS.across + turned;
      const hue = Math.floor((along - Math.floor(along)) * FILMS.hues);
      const shines = along * 2;
      const glint = shines - Math.floor(shines) > 0.91;
      const rgb = (glint ? glints : thin)[hue];
      if (run?.rgb === rgb && run.y === ay * ART_SCALE && run.x + run.w === ax * ART_SCALE) {
        run.w += ART_SCALE;
        continue;
      }
      const alpha = clear * FILMS[glint ? 'glint' : 'film'][1];
      const light = Lighting.stored(rgb.map((c) => (c / 255) * alpha * FILMS.light));
      run = { x: ax * ART_SCALE, y: ay * ART_SCALE, w: ART_SCALE, css: `rgba(${rgb}, ${alpha.toFixed(3)})`, light, rgb };
      film.runs.push(run);
    }
    return film.runs;
  },

  // films shine a bit by themselves: onto light map ctx (Lighting.building()), in world px and adding to what's there
  shineOn(ctx, view) {
    for (const film of this.films) {
      for (const { x, y, w, light } of this.filmRuns(film, view)) {
        ctx.fillStyle = light;
        ctx.fillRect(x, y, w, ART_SCALE);
      }
    }
  },

  // and softly on what's round them, the same way
  lightUp(ctx, view) {
    for (const film of this.films) {
      const runs = this.filmRuns(film, view);
      if (!runs.length) continue;
      const { x, y } = film.middle;
      const bright = FILMS.halo * film.strength * Math.min(1, film.left / FILMS.drying);
      const soft = ctx.createRadialGradient(x, y, 0, x, y, FILMS.reach);
      for (const t of [0, 0.25, 0.5, 0.75, 1]) soft.addColorStop(t, Lighting.stored(runs[0].rgb.map((c) => (c / 255) * bright * (1 - t) ** 2)));
      ctx.fillStyle = soft;
      ctx.fillRect(x - FILMS.reach, y - FILMS.reach, FILMS.reach * 2, FILMS.reach * 2);
    }
  },
};
