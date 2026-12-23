// the shade on the floor round the foot of everything standing on it (ambient occlusion): less light gets in
// where a pot meets the paving, whichever way the sun is, so it sits on the ground instead of looking stuck
// onto it. the shadows light casts are lightshadows.js, and this goes under them
//
// where a thing touches the floor comes from its picture: the columns that reach down to its base, as far up as
// its base is deep (shadowDepth in objects.js), so a table's shaded round its legs and a tree round its trunk

const GROUND_SHADE = {
  // a warm dark, like the darkest colours in the art, and how solid it is right up against a thing (0 to 1)
  colour: [38, 22, 30],
  strength: 0.5,
  // how far out it goes, art px: a part of how tall the thing is, between these
  spread: 0.14,
  least: 2.5,
  most: 5,
  // the floor's seen at a slant, so it goes less far up and down the screen than across
  slant: 1.5,
  // it fades in this many steps, to look drawn like the rest
  steps: 4,
  // a picture with more empty rows than this under it isn't on the floor
  blank: 4,
  // the picture of it goes this many tiles past the screen, so walking doesn't make another all the time
  margin: 8,
  // the most px in it. only the editor zoomed right out needs more, where it's too small to see
  // shortcut: none at all past this, chunks like TileCache's if it's ever missed
  largest: 4e6,
};

const GroundShade = {
  // each picture's shade (shadeOf()), by art, and how many there've been
  shades: new WeakMap(),
  made: 0,
  canvas: null,
  // what the canvas shows: its area in tiles, and the things in it
  key: '',
  // the map it was last drawn for
  map: null,

  // before anything standing's drawn (sketch.js)
  draw(map, view) {
    const n = TILE / ART_SCALE;
    const m = GROUND_SHADE.margin;
    const snap = (v, by) => (Math.floor(v / TILE / m) + by) * m;
    const area = { col: snap(view.left, -1), row: snap(view.top, -1), right: snap(view.right, 2), bottom: snap(view.bottom, 2) };
    const w = (area.right - area.col) * n;
    const h = (area.bottom - area.row) * n;
    if (w * h > GROUND_SHADE.largest) return;

    const moving = new Set(SoundBlocks.carried(map));
    const still = [];
    let key = `${area.col},${area.row},${w},${h}`;
    // only what's near it, a tile over for what hangs out past its own
    const near = map.standingObjects().filter((obj) => {
      const type = OBJECT_TYPES[obj.type];
      return obj.col - 1 < area.right && obj.col + type.width + 1 > area.col && obj.row - 1 < area.bottom && obj.row + type.height + 1 > area.row && this.onFloor(obj, map);
    });
    // the whole map's as you get to it, so walking on doesn't stop to measure any
    const measured = map === this.map ? near : map.standingObjects().filter((obj) => this.onFloor(obj, map));
    this.measure(measured.map((obj) => [this.artOf(obj), OBJECT_TYPES[obj.type].shadowDepth]));
    this.map = map;
    for (const obj of near) {
      const shade = this.shades.get(this.artOf(obj));
      if (!shade?.w) continue;
      const at = this.placeOf(obj, shade);
      if (moving.has(obj)) {
        this.stampOne(shade, at.x, at.y, this.wallsOver(shade, at, map));
        continue;
      }
      const x = at.x - area.col * n;
      const y = at.y - area.row * n;
      if (x >= w || y >= h || x + shade.w <= 0 || y + shade.h <= 0) continue;
      const walls = this.wallsOver(shade, at, map).map((b) => ({ x0: b.x0 - area.col * n, y0: b.y0 - area.row * n, x1: b.x1 - area.col * n, y1: b.y1 - area.row * n }));
      still.push({ shade, x, y, walls });
      key += `;${shade.id},${x},${y}`;
      for (const b of walls) key += `,${b.x0},${b.y0},${b.x1},${b.y1}`;
    }
    if (key !== this.key) {
      this.key = key;
      this.canvas = still.length ? this.picture(still, w, h, this.canvas ?? undefined) : null;
    }
    if (this.canvas) this.stamp(this.canvas, area.col * n, area.row * n);
  },

  // the walls standing in front of a thing whose shade's top left is at at (tilemap.js), as boxes in art px. it stays
  // off them, as their tops are drawn up over the floor it's on
  wallsOver(shade, at, map) {
    const box = { x0: at.x * ART_SCALE, y0: at.y * ART_SCALE, x1: (at.x + shade.w) * ART_SCALE, y1: (at.y + shade.h) * ART_SCALE };
    return map.wallsInFront(box, (at.y - shade.y) * ART_SCALE).map((w) => ({ x0: w.x0 / ART_SCALE, y0: w.y0 / ART_SCALE, x1: w.x1 / ART_SCALE, y1: w.y1 / ART_SCALE }));
  },

  // the shades in still ({ shade, x, y, walls (wallsOver()) }) in one w x h picture, on canvas if it's given one. the darkest wins where
  // they meet, so a row of fence has no dark joins
  picture(still, w, h, canvas = document.createElement('canvas')) {
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const image = new ImageData(w, h);
    // all one colour with the alpha on top, so the darker of two px is the bigger number
    const px = new Uint32Array(image.data.buffer);
    const [r, g, b] = GROUND_SHADE.colour;
    const colour = (b << 16) | (g << 8) | r;
    for (const { shade, x, y, walls = [] } of still) {
      for (let j = Math.max(0, -y); j < shade.h && y + j < h; j++) {
        for (let i = Math.max(0, -x); i < shade.w && x + i < w; i++) {
          const a = shade.alpha[j * shade.w + i];
          if (!a || walls.some((b) => x + i >= b.x0 && x + i < b.x1 && y + j >= b.y0 && y + j < b.y1)) continue;
          const at = (y + j) * w + x + i;
          const v = ((a << 24) | colour) >>> 0;
          if (v > px[at]) px[at] = v;
        }
      }
    }
    canvas.getContext('2d').putImageData(image, 0, 0);
    return canvas;
  },

  artOf(obj) {
    const type = OBJECT_TYPES[obj.type];
    return getArt(type.image, 'object', type.name);
  },

  // does object obj stand on the floor? not if it floats, hangs, is on a wall or has no picture
  onFloor(obj, map) {
    const type = OBJECT_TYPES[obj.type];
    return Boolean(type.image) && !type.floats && !type.lightMarker && type.shadow !== 'none' && (type.solid || type.shadowDepth > 0) && !map.standsOnWall(obj);
  },

  // works out the shade of every picture in list ([art, how deep its base is]) that has none yet. they're read all at once, only the
  // bottom of each, as every read waits for the graphics card (one at a time froze the market for half a second)
  measure(list) {
    const news = new Map();
    let w = 0;
    let h = 0;
    for (const [art, depth] of list) {
      if (!artLoaded(art) || news.has(art) || this.shades.get(art)?.depth === depth) continue;
      const size = frameSize(art);
      const rows = Math.min(size.h, GROUND_SHADE.blank + Math.max(2, Math.round(depth / ART_SCALE)) + 1);
      news.set(art, { depth, size, rows, y: h });
      w = Math.max(w, size.w);
      h += rows;
    }
    if (!news.size) return;
    const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
    for (const [art, { size, rows, y }] of news) ctx.drawImage(art.img.canvas, 0, size.h - rows, size.w, rows, 0, y, size.w, rows);
    const all = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
    for (const [art, { depth, size, rows, y }] of news) {
      const solid = (i, j) => all[(y + j) * w + i] >>> 24 > 127;
      this.made++;
      this.shades.set(art, { ...shadeOf(solid, size.w, rows, depth / ART_SCALE, size.h), depth, id: this.made });
    }
  },

  // the top left of obj's shade in the world, art px (its picture's bottom middle is its base's, drawObject())
  placeOf(obj, shade) {
    const type = OBJECT_TYPES[obj.type];
    return {
      x: Math.round(((obj.col + type.width / 2) * TILE) / ART_SCALE - shade.artW / 2) + shade.x,
      y: Math.round(((obj.row + type.height) * TILE) / ART_SCALE) + shade.y,
    };
  },

  // one thing's shade by itself, its top left at x, y in the world, art px, but not on walls (wallsOver())
  stampOne(shade, x, y, walls) {
    shade.canvas ??= this.picture([{ shade, x: 0, y: 0 }], shade.w, shade.h);
    if (walls.length) {
      const shown = new Path2D();
      shown.rect((x - 1) * ART_SCALE, (y - 1) * ART_SCALE, (shade.w + 2) * ART_SCALE, (shade.h + 2) * ART_SCALE);
      for (const w of walls) {
        const box = snapBox(w.x0 * ART_SCALE, w.y0 * ART_SCALE, (w.x1 - w.x0) * ART_SCALE, (w.y1 - w.y0) * ART_SCALE);
        shown.rect(box.x, box.y, box.w, box.h);
      }
      drawingContext.save();
      drawingContext.clip(shown, 'evenodd');
    }
    this.stamp(shade.canvas, x, y);
    if (walls.length) drawingContext.restore();
  },

  // a picture on the screen with its top left at x, y in the world, art px
  stamp(canvas, x, y) {
    const smooth = drawingContext.imageSmoothingEnabled;
    drawingContext.imageSmoothingEnabled = false;
    // on whole real px, like the things it's under (art.js)
    const box = snapBox(x * ART_SCALE, y * ART_SCALE, canvas.width * ART_SCALE, canvas.height * ART_SCALE);
    drawingContext.drawImage(canvas, box.x, box.y, box.w, box.h);
    drawingContext.imageSmoothingEnabled = smooth;
  },
};

// the shade round the foot of a picture whose base is depth px deep and that's tall px high, from its bottom h
// rows, w across (solid(x, y) says which px it covers): { alpha (0 to 255 a px), w, h, x, y (its top left from the
// picture's bottom left), artW }, with w 0 if it never touches the floor
function shadeOf(solid, w, h, depth, tall) {
  // the lowest px of each column, or -1
  const lowest = Array.from({ length: w }, (_, x) => {
    let y = h - 1;
    while (y >= 0 && !solid(x, y)) y--;
    return y;
  });
  // the empty rows under it. more than a few and it's hung there, off the floor
  const blank = h - 1 - Math.max(...lowest);
  if (blank > GROUND_SHADE.blank) return { w: 0 };
  const low = blank + Math.max(2, Math.round(depth));
  const feet = [];
  lowest.forEach((y, x) => {
    if (y >= 0 && y >= h - 1 - low) feet.push([x, y]);
  });
  const { spread, least, most, slant, steps, strength } = GROUND_SHADE;
  const reach = Math.max(least, Math.min(most, tall * spread));
  const pad = Math.ceil(reach);
  const back = Math.round(depth / 2);
  const out = { artW: w, w: w + pad * 2, h: low + back + 1 + pad * 2, x: -pad, y: -(low + back + 1 + pad) };
  out.alpha = new Uint8ClampedArray(out.w * out.h);
  // how dark each px round one touching the floor is: 1 against it to 0 at its reach, in steps
  const round = [];
  for (let dy = -pad; dy <= pad; dy++) {
    for (let dx = -pad; dx <= pad; dx++) {
      const near = 1 - Math.max(0, Math.hypot(dx, dy * slant) - 1) / reach;
      if (near > 0) round.push([dy * out.w + dx, (Math.ceil(near * steps) / steps) * strength * 255]);
    }
  }
  const spot = (x, y) => (y - h - out.y) * out.w + x + pad;
  const under = new Uint8Array(out.alpha.length);
  for (const [x, foot] of feet) for (let y = foot - back; y <= foot; y++) under[spot(x, y)] = 1;
  for (let at = 0; at < under.length; at++) {
    if (!under[at]) continue;
    // the middle's only its own px, all its neighbours being as dark already
    if (under[at - 1] && under[at + 1] && under[at - out.w] && under[at + out.w]) out.alpha[at] = strength * 255;
    else for (const [by, a] of round) if (a > out.alpha[at + by]) out.alpha[at + by] = a;
  }
  return out;
}
