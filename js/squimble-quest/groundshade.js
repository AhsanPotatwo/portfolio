// the shade on the ground round the foot of everything standing on it (ambient occlusion): the sky's light comes
// from all over, and less of it gets in where a pot meets the paving, so it sits on the ground instead of looking
// stuck onto it. the shadows of the sun and lamps are lightshadows.js
//
// it's in two parts. a little of whatever light there is never gets in there, so that's painted on the ground
// (draw()). the rest is only the sky's, taken off the light map before the sun and lamps go on (Lighting.shadeGround()
// in lighting.js), so either of them shining on it fills it in and it's deepest where a shadow lies. things take
// their own light before that and are drawn after the ground, so it never darkens them
//
// where a thing touches the ground comes from its picture (touching()). the lowest px of each column is the front of
// its base, and the back of its base is that the other way up, its base's depth away (shadowDepth in objects.js, or a
// building's tiles). so a round fountain's is round, a table's is round its legs and a tree's round its trunk. what's
// held up over the ground between them (a cart, a table top) keeps some of the sky off what's under it, and so do a
// tree's leaves, all round its trunk (underCrown())

const GROUND_SHADE = {
  // how much of all the light is lost right up against a thing, and how much more of the sky's (0 to 1)
  all: 0.3,
  sky: 0.6,
  // how far out it goes, art px: a part of how tall the thing is, between these
  spread: 0.16,
  least: 3,
  most: 7,
  // a leg keeps off less than a barrel: what's narrower than this (art px) has less, down to this much of it
  narrow: 14,
  thin: 0.5,
  // how dark it is under what's held up right over the ground, to none at all this many of its depths up
  under: 0.6,
  high: 1.5,
  // how dark it is right under a tree's leaves (crown in objects.js), and how far behind its front line their
  // middle is, art px
  crown: 0.28,
  trunk: 8,
  // the ground's seen at a slant, so it goes less far up and down the screen than across
  slant: 1.5,
  // a picture with more empty rows than this under it isn't on the ground
  blank: 6,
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
  // the cliffs it has the shade of (Cliffs.surface())
  cliffs: null,
  // the map it was last drawn for
  map: null,

  // the canvas's area in tiles, and the ones that move, drawn on their own
  area: null,
  loose: [],

  // what the canvas was last made from ({ objects, edits, at (its area), frame }), and how many frames till it looks
  // again anyway, for a picture that's only just loaded
  from: null,
  every: 30,

  // darkens the ground in view, in the world's px, once what's flat on it is drawn and before what stands on it
  draw(map, view) {
    this.update(map, view);
    drawingContext.save();
    drawingContext.imageSmoothingEnabled = false;
    this.put(drawingContext, GROUND_SHADE.all);
    drawingContext.restore();
  },

  // draws it as see-through black onto ctx in world px, how dark it is right up against things
  put(ctx, strength) {
    ctx.globalAlpha = strength;
    if (this.canvas) {
      const { col, row, right, bottom } = this.area;
      ctx.drawImage(this.canvas, col * TILE, row * TILE, (right - col) * TILE, (bottom - row) * TILE);
    }
    for (const { shade, x, y } of this.loose) {
      shade.canvas ??= this.picture([{ shade, x: 0, y: 0, only: null, off: [] }], 0, 0, shade.w, shade.h);
      ctx.drawImage(shade.canvas, x * ART_SCALE, y * ART_SCALE, shade.w * ART_SCALE, shade.h * ART_SCALE);
    }
    ctx.globalAlpha = 1;
  },

  // makes the canvas over again if what's in view has changed
  update(map, view) {
    const n = TILE / ART_SCALE;
    const m = GROUND_SHADE.margin;
    const snap = (v, by) => (Math.floor(v / TILE / m) + by) * m;
    const area = { col: snap(view.left, -1), row: snap(view.top, -1), right: snap(view.right, 2), bottom: snap(view.bottom, 2) };
    const w = (area.right - area.col) * n;
    const h = (area.bottom - area.row) * n;
    const moving = SoundBlocks.carried(map);
    const objects = map.builtObjects();
    const at = `${area.col},${area.row},${w},${h}`;
    const { from } = this;
    if (this.key && from && !Editor.active && !moving.length && !this.loose.length && from.objects === objects && from.edits === map.edits && from.at === at && frameCount - from.frame < this.every && frameCount >= from.frame) return;
    this.from = { objects, edits: map.edits, at, frame: frameCount };
    this.loose = [];
    if (w * h > GROUND_SHADE.largest) {
      this.canvas = null;
      this.key = '';
      return;
    }

    const all = objects.concat(moving);
    // only what's near it, a tile over for what hangs out past its own
    const near = all.filter((obj) => {
      const type = OBJECT_TYPES[obj.type];
      return obj.col - 1 < area.right && obj.col + type.width + 1 > area.col && obj.row - 1 < area.bottom && obj.row + type.height + 1 > area.row && this.onGround(obj, map);
    });
    // the whole map's as you get to it, so walking on doesn't stop to measure any
    this.measure((map === this.map ? near : all.filter((obj) => this.onGround(obj, map))).map((obj) => [this.artOf(obj), baseDepth(OBJECT_TYPES[obj.type]), OBJECT_TYPES[obj.type].feet, OBJECT_TYPES[obj.type].crown]));
    this.map = map;
    const stages = objects.filter((obj) => isStage(OBJECT_TYPES[obj.type])).map((obj) => ({ obj, ...toArtPx(map.objectBox(obj)) }));

    const still = [];
    let key = at;
    for (const obj of near) {
      const shade = this.shades.get(this.artOf(obj));
      if (!shade?.w) continue;
      const at = this.placeOf(obj, shade);
      const { only, off } = this.keptTo(obj, shade, at, map, stages);
      const one = { shade, x: at.x, y: at.y, only, off, cover: OBJECT_TYPES[obj.type].raised?.steps };
      if (moving.includes(obj)) {
        this.loose.push(one);
        continue;
      }
      still.push(one);
      key += `;${shade.id},${at.x},${at.y}`;
      for (const b of only ? [only, ...off] : off) key += `,${b.x0},${b.y0},${b.x1},${b.y1}`;
    }
    const hills = Cliffs.on(map);
    // cliffs.js, whose shade is in here too
    const cliffs = hills ? Cliffs.surface(map) : null;
    if (key !== this.key || cliffs !== this.cliffs) {
      this.cliffs = cliffs;
      this.key = key;
      this.area = area;
      this.canvas = still.length || hills ? this.picture(still, area.col * n, area.row * n, w, h, this.canvas ?? undefined, map) : null;
    }
  },

  // where obj's shade can fall, art px boxes: only on `only` if it's on a stage, and never on `off`: stages it's not
  // on, and walls in front of it, whose tops are drawn up over the ground it's on (tilemap.js). steps up to a stage
  // shade its front too
  keptTo(obj, shade, at, map, stages) {
    const x = at.x - shade.x + shade.artW / 2;
    const y = at.y - shade.y;
    const under = stages.find((s) => s.obj !== obj && x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1);
    const box = { x0: at.x * ART_SCALE, y0: at.y * ART_SCALE, x1: (at.x + shade.w) * ART_SCALE, y1: (at.y + shade.h) * ART_SCALE };
    const off = map.wallsInFront(box, y * ART_SCALE).map(toArtPx);
    const { raised } = OBJECT_TYPES[obj.type] ?? {};
    for (const stage of stages) {
      const s = raised?.steps ? { ...stage, y1: stage.y1 - raised.height } : stage;
      if (stage !== under && s.x0 < at.x + shade.w && s.x1 > at.x && s.y0 < at.y + shade.h && s.y1 > at.y) off.push(s);
    }
    return { only: under ?? null, off };
  },

  // the shades in list ({ shade, x, y, only, off (keptTo()) }) in one w x h picture whose top left is at left, top in
  // the world, art px, on canvas if it's given one. the darkest wins where they meet, so a row of fence has no dark joins.
  // steps (cover) are last, as they're flat and over the ground, so nothing on it shades them. map: whose cliffs' to
  // add
  picture(list, left, top, w, h, canvas = document.createElement('canvas'), map = null) {
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const image = new ImageData(w, h);
    // black, so a px is just its alpha
    const px = new Uint32Array(image.data.buffer);
    const within = (b, x, y) => x >= b.x0 && x < b.x1 && y >= b.y0 && y < b.y1;
    for (const { shade, x, y, only, off, cover } of [...list].sort((a, b) => Boolean(a.cover) - Boolean(b.cover))) {
      // most have nothing to keep off, and it's a lot of px to ask about
      const anywhere = !only && !off.length;
      const end = Math.min(shade.w, left + w - x);
      for (let j = Math.max(0, top - y); j < shade.h && y + j < top + h; j++) {
        for (let i = Math.max(0, left - x); i < end; i++) {
          const alpha = shade.alpha[j * shade.w + i];
          if (!alpha && !cover) continue;
          const v = (alpha << 24) >>> 0;
          const at = (y + j - top) * w + x + i - left;
          if (cover && shade.covered[j * shade.w + i]) px[at] = 0;
          else if (v > px[at] && (anywhere || !(only && !within(only, x + i, y + j)) && !off.some((b) => within(b, x + i, y + j)))) px[at] = v;
        }
      }
    }
    if (map) Cliffs.shadeGround(map, px, left, top, w, h);
    canvas.getContext('2d').putImageData(image, 0, 0);
    // for sending it to the graphics card only when it's changed (glcanvas.js)
    canvas.stamp = (canvas.stamp ?? 0) + 1;
    return canvas;
  },

  artOf(obj) {
    const type = OBJECT_TYPES[obj.type];
    return getArt(type.image, 'object', type.name);
  },

  // does object obj stand on the ground? not if it floats, hangs, is on a wall or has no picture
  onGround(obj, map) {
    const type = OBJECT_TYPES[obj.type];
    if (!type.image || type.plant || type.floats || type.lightMarker || type.buried || type.shadow === 'none') return false;
    return (isStage(type) || type.raised?.steps || (type.standing && (type.solid || type.shadowDepth > 0))) && !map.standsOnWall(obj);
  },

  // works out the shade of every picture in list ([art, how deep its base is, its feet, its crown]) that has none yet. they're
  // read all at once, only the bottom of each, as every read waits for the graphics card (one at a time
  // froze the market for half a second)
  measure(list) {
    const news = new Map();
    let w = 0;
    let h = 0;
    for (const [art, depth, feet, crown] of list) {
      if (!artLoaded(art) || news.has(art) || this.shades.get(art)?.depth === depth) continue;
      const size = frameSize(art);
      // enough to see what's held up over it as well
      const rows = Math.min(size.h, GROUND_SHADE.blank + Math.ceil(Math.max(2, depth / ART_SCALE) * GROUND_SHADE.high) + 1);
      news.set(art, { depth, feet, crown, size, rows, y: h });
      w = Math.max(w, size.w);
      h += rows;
    }
    if (!news.size) return;
    const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
    for (const [art, { size, rows, y }] of news) ctx.drawImage(art.img.canvas, 0, size.h - rows, size.w, rows, 0, y, size.w, rows);
    const all = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
    for (const [art, { depth, feet, crown, size, rows, y }] of news) {
      const solid = (i, j) => all[(y + j) * w + i] >>> 24 > 127;
      this.made++;
      this.shades.set(art, { ...underCrown(shadeOf(solid, size.w, rows, depth / ART_SCALE, size.h, feet), crown), depth, id: this.made });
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
};

// something flat and solid (a stage) is a floor of its own, higher than the ground
function isStage(type) {
  return Boolean(type.solid && !type.standing && type.image && !type.plant && !type.floats);
}

// how deep a type's base is, px: a building or stage stands on all its tiles (objectBoxes() in lightshadows.js)
function baseDepth(type) {
  return isStage(type) || type.shadow === 'box' ? type.height * TILE : type.shadowDepth;
}

function toArtPx(b) {
  return { x0: b.x0 / ART_SCALE, y0: b.y0 / ART_SCALE, x1: b.x1 / ART_SCALE, y1: b.y1 / ART_SCALE };
}

// which columns of a picture stand on the ground, from the lowest px of each (lowest, -1 for none) and how many rows
// deep its base is: the ones at the very front of it, and those next to them curving up and back a little at a time. a
// sudden step up is something held up off the ground, unless feet says it stands there ({ feet } in objects.js)
function touching(lowest, deep, feet = null) {
  const front = Math.max(...lowest);
  const near = (x) => lowest[x] >= 0 && front - lowest[x] <= deep;
  if (feet) return lowest.map((_, x) => near(x) && feet.some(([from, to]) => x >= from && x <= to));
  const on = lowest.map((y) => y >= 0 && y === front);
  const spread = (x, by) => {
    if (!on[x] && near(x) && on[x - by] && Math.abs(lowest[x] - lowest[x - by]) <= 2) on[x] = true;
  };
  for (let x = 1; x < on.length; x++) spread(x, 1);
  for (let x = on.length - 2; x >= 0; x--) spread(x, -1);
  return on;
}

// the shade round the foot of a picture whose base is depth px deep and that's tall px high, from its bottom h
// rows, w across (solid(x, y) says which px it covers), standing on feet (touching()): { alpha (0 to 255 a px), w, h, x, y (its top left from the
// picture's bottom left), artW }, with w 0 if it never touches the ground
function shadeOf(solid, w, h, depth, tall, feet = null) {
  // the lowest px of each column, or -1
  const lowest = Array.from({ length: w }, (_, x) => {
    let y = h - 1;
    while (y >= 0 && !solid(x, y)) y--;
    return y;
  });
  const front = Math.max(...lowest);
  // the empty rows under it. more than a few and it's hung there, off the ground
  if (h - 1 - front > GROUND_SHADE.blank) return { w: 0 };
  const deep = Math.max(2, Math.round(depth));
  const on = touching(lowest, deep, feet);
  const { spread, least, most, slant, narrow, thin, under: dark, high } = GROUND_SHADE;
  const tallest = Math.max(least, Math.min(most, tall * spread));
  const pad = Math.ceil(tallest);
  // what it covers of the ground, a column at a time: { x, y0 (its back row), y1 (its front row), much, reach }
  const base = [];
  for (let x = 0; x < w; x++) {
    if (!on[x]) continue;
    // as wide as what it's a column of
    let from = x;
    while (on[x + 1] && Math.abs(lowest[x + 1] - lowest[x]) <= 2) x++;
    const size = Math.min(1, thin + ((1 - thin) * (x - from + 1)) / narrow);
    for (; from <= x; from++) {
      const y1 = lowest[from];
      const up = front - y1;
      // the back's the front the other way up. a column lower than halfway back is something else on the same
      // base stood further back (one of two churns), just where it touches
      let y0 = up <= deep / 2 ? front - (deep - up) : y1 - 1;
      // the ground it stands on is always behind it, so it can't go back further than its picture goes up
      let top = y1;
      while (top > 0 && solid(from, top - 1)) top--;
      y0 = Math.max(y0, top);
      base.push({ x: from, y0, y1, much: size, reach: Math.max(least, tallest * size) });
    }
  }
  const back = Math.min(front - deep, ...base.map(({ y0 }) => y0));
  const out = { artW: w, w: w + pad * 2, h: front - back + 1 + pad * 2, x: -pad, y: back - pad - h };
  out.alpha = new Uint8ClampedArray(out.w * out.h);
  const put = (x, y, a) => {
    const at = (y - back + pad) * out.w + x + pad;
    if (a > out.alpha[at]) out.alpha[at] = a;
  };
  // under what's held up between its feet: darkest halfway back, and less the higher it's held
  const first = on.indexOf(true);
  const last = on.lastIndexOf(true);
  for (let x = first; x <= last; x++) {
    if (on[x] || lowest[x] < 0) continue;
    const much = dark * (1 - (front - lowest[x]) / (deep * high));
    if (much > 0) for (let y = front - deep; y <= front; y++) put(x, y, 255 * much * Math.min(1, (2 * (front + 1 - y)) / (deep + 1)));
  }
  // round what it stands on, from all the way against it to 0 at its reach
  const covered = (out.covered = new Uint8Array(out.alpha.length));
  for (const { x, y0, y1 } of base) for (let y = y0; y <= y1; y++) covered[(y - back + pad) * out.w + x + pad] = 1;
  for (const { x, y0, y1, much, reach } of base) {
    for (let y = y0; y <= y1; y++) {
      const at = (y - back + pad) * out.w + x + pad;
      out.alpha[at] = 255;
      // the middle's only its own px, all its neighbours being as dark already
      if (covered[at - 1] && covered[at + 1] && covered[at - out.w] && covered[at + out.w]) continue;
      for (let dy = -pad; dy <= pad; dy++) {
        for (let dx = -pad; dx <= pad; dx++) {
          const near = 1 - Math.max(0, Math.hypot(dx, dy * slant) - 0.5) / reach;
          if (near > 0) put(x + dx, y + dy, near ** 1.5 * 255 * much);
        }
      }
    }
  }
  return out;
}

// shade (shadeOf()) with the shade under a crown [width, depth] art px added: darkest at the trunk and gone by its
// edge. the darker of the two wins, so the trunk's own still shows
function underCrown(shade, crown) {
  if (!crown || !shade.w) return shade;
  const rx = Math.round(crown[0] / 2);
  const ry = Math.round(crown[1] / 2);
  const mx = Math.floor(shade.artW / 2);
  const my = -GROUND_SHADE.trunk;
  const x0 = Math.min(shade.x, mx - rx);
  const y0 = Math.min(shade.y, my - ry);
  const x1 = Math.max(shade.x + shade.w, mx + rx);
  const y1 = Math.max(shade.y + shade.h, my + ry);
  const out = { ...shade, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  out.alpha = new Uint8ClampedArray(out.w * out.h);
  out.covered = new Uint8Array(out.w * out.h);
  for (let j = 0; j < out.h; j++) {
    for (let i = 0; i < out.w; i++) {
      const at = j * out.w + i;
      const x = x0 + i - shade.x;
      const y = y0 + j - shade.y;
      const inside = x >= 0 && y >= 0 && x < shade.w && y < shade.h;
      const off = Math.hypot((x0 + i + 0.5 - mx) / rx, (y0 + j + 0.5 - my) / ry);
      const under = 255 * GROUND_SHADE.crown * Math.max(0, 1 - off ** 2.5);
      out.alpha[at] = Math.max(inside ? shade.alpha[y * shade.w + x] : 0, under);
      if (inside) out.covered[at] = shade.covered[y * shade.w + x];
    }
  }
  return out;
}
