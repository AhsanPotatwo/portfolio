// the shade on the ground round the foot of everything standing on it (ambient occlusion): the sky's light comes
// from all over, and less of it gets in where a pot meets the paving, so it sits on the ground instead of looking
// stuck onto it. the shadows of the sun and lamps are lightshadows.js
//
// it's in two parts. a little of whatever light there is never gets in there, so that's painted on the ground
// (draw()). the rest is only the sky's, taken off the light map before the sun and lamps go on (Lighting.shadeGround()
// in lighting.js), so either of them shining on it fills it in and it's deepest where a shadow lies. things take
// their own light before that and are drawn after the ground, so it never darkens them
//
// where a thing touches the ground is the lowest of its cross-sections, if it has any (standingBase()): the true shape of its
// base, so nothing runs up its sides. if not it comes from its picture (touching()). the lowest px of each column is the front of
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
  // the same for a thing with cross-sections: to none at all this far up, and how soft its edge is, art px
  held: 22,
  soft: 4,
  // how dark it is right under a tree's leaves (crown in objects.js), and how far behind its front line their
  // middle is, art px
  crown: 0.28,
  trunk: 8,
  // the ground's seen at a slant, so it goes less far up and down the screen than across
  slant: 1.5,
  // a picture with more empty rows than this under it isn't on the ground
  blank: 6,
  // it's kept in pictures this many tiles square, so walking and zooming out only make the new ones
  chunk: 16,
  // how many are kept, the ones seen longest ago go first
  kept: 96,
};

const GroundShade = {
  // each picture's shade (shadeOf()), by art, and how many there've been
  shades: new WeakMap(),
  made: 0,
  // the chunks by where they are, each { col, row, key (what's in it), cliffs (the ones it has the shade of,
  // Cliffs.surface()), canvas (null for none), from, made (what it was made from), used (frame) }, and the ones on screen
  chunks: new Map(),
  shown: [],
  // the ones that move, drawn on their own
  loose: [],

  // what the chunks were last made from, { map, objects, stamp, ground (the ones stood on the ground), stages }, and how many
  // frames till they're looked for again anyway, for a picture that's only just loaded. missing: some hadn't yet
  missing: false,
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
    const size = GROUND_SHADE.chunk * TILE;
    for (const { canvas, col, row } of this.shown) ctx.drawImage(canvas, col * TILE, row * TILE, size, size);
    for (const { shade, x, y } of this.loose) {
      shade.canvas ??= this.picture([{ shade, x: 0, y: 0, only: null, off: [] }], 0, 0, shade.w, shade.h);
      ctx.drawImage(shade.canvas, x * ART_SCALE, y * ART_SCALE, shade.w * ART_SCALE, shade.h * ART_SCALE);
    }
    ctx.globalAlpha = 1;
  },

  // brings the chunks in view up to date, and one of those round it a frame, so there's nothing to do when they're
  // on screen
  update(map, view) {
    const n = GROUND_SHADE.chunk;
    const moving = SoundBlocks.carried(map);
    const objects = map.builtObjects();
    if (map !== this.from?.map) this.chunks.clear();
    if (map !== this.from?.map || objects !== this.from.objects || map.stamp !== this.from.stamp) {
      const stages = objects.filter((obj) => isStage(OBJECT_TYPES[obj.type])).map((obj) => ({ obj, ...toArtPx(map.objectBox(obj)) }));
      this.from = { map, objects, stamp: map.stamp, stages, ground: [], found: -Infinity };
    }
    // what's in view straight away, then the rest of the map's a couple a frame, so walking on doesn't stop to measure
    // any. and now and then again, as their pictures load
    if (frameCount - this.from.found >= (this.missing ? 4 : this.every) || frameCount < this.from.found) {
      const ground = objects.filter((obj) => !moving.includes(obj) && this.onGround(obj, map)).map((obj) => ({ obj, art: this.artOf(obj) }));
      const all = [...ground, ...moving.map((obj) => ({ obj, art: this.artOf(obj) }))];
      const typed = ({ obj, art }) => [art, OBJECT_TYPES[obj.type]];
      this.missing = false;
      this.measure(all.filter(({ obj }) => this.near(obj, view, map)).map(typed));
      const rest = [...new Map(all.map(typed))].filter(([art, type]) => this.shades.get(art)?.depth !== baseDepth(type));
      Object.assign(this.from, { ground, rest, found: frameCount });
    } else if (this.from.rest.length) this.measure(this.from.rest.splice(0, 2));
    this.loose = moving.filter((obj) => this.near(obj, view, map)).map((obj) => this.shadeOf(obj, map, this.from.stages)).filter(Boolean);

    const [left, right, top, bottom] = [view.left, view.right, view.top, view.bottom].map((v) => Math.floor(v / TILE / n));
    this.shown = [];
    this.hills = Cliffs.on(map) ? Cliffs.surface(map) : null;
    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) {
        const chunk = this.chunkAt(c * n, r * n);
        if (this.old(chunk)) this.refresh(map, chunk);
        if (chunk.canvas) this.shown.push(chunk);
      }
    }
    this.ahead(map, left, right, top, bottom);
    if (this.chunks.size > GROUND_SHADE.kept) {
      const old = [...this.chunks].filter(([, c]) => c.used !== frameCount).sort((p, q) => p[1].used - q[1].used);
      for (const [key] of old.slice(0, this.chunks.size - GROUND_SHADE.kept)) this.chunks.delete(key);
    }
  },

  // makes one chunk that's just off the screen, or would be zoomed out (Camera.nextView())
  ahead(map, left, right, top, bottom) {
    const n = GROUND_SHADE.chunk;
    const next = gameCamera.nextView();
    const at = (v) => Math.floor(v / TILE / n);
    for (let r = Math.min(top, at(next.top)) - 1; r <= Math.max(bottom, at(next.bottom)) + 1; r++) {
      for (let c = Math.min(left, at(next.left)) - 1; c <= Math.max(right, at(next.right)) + 1; c++) {
        if ((c + 1) * n <= map.left || (r + 1) * n <= map.top || c * n >= map.left + map.cols || r * n >= map.top + map.rows) continue;
        const chunk = this.chunkAt(c * n, r * n);
        if (this.old(chunk)) return this.refresh(map, chunk);
      }
    }
  },

  // the chunk whose top left tile is col, row, seen this frame
  chunkAt(col, row) {
    const at = `${col},${row}`;
    let chunk = this.chunks.get(at);
    if (!chunk) this.chunks.set(at, (chunk = { col, row, key: '', cliffs: null, canvas: null, from: null, made: 0, used: 0 }));
    chunk.used = frameCount;
    return chunk;
  },

  // could what's in chunk have changed? it's got new things, a shade that's only just measured or other cliffs
  old(chunk) {
    return chunk.from !== this.from || chunk.made !== this.made || chunk.cliffs !== this.hills;
  },

  // makes a chunk's picture over again if what's in it has changed
  refresh(map, chunk) {
    const { ground, stages } = this.from;
    chunk.from = this.from;
    chunk.made = this.made;
    const size = (GROUND_SHADE.chunk * TILE) / ART_SCALE;
    const x0 = (chunk.col * TILE) / ART_SCALE;
    const y0 = (chunk.row * TILE) / ART_SCALE;
    const still = [];
    let key = '';
    for (const { obj, art } of ground) {
      const has = this.shades.get(art);
      if (!has?.w) continue;
      const at = this.placeOf(obj, has);
      if (at.x >= x0 + size || at.x + has.w <= x0 || at.y >= y0 + size || at.y + has.h <= y0) continue;
      const one = this.shadeOf(obj, map, stages);
      const { shade, x, y, only, off } = one;
      still.push(one);
      key += `;${shade.id},${x},${y}`;
      for (const b of only ? [only, ...off] : off) key += `,${b.x0},${b.y0},${b.x1},${b.y1}`;
    }
    // cliffs.js, whose shade is in here too
    const cliffs = this.hills;
    if (key === chunk.key && cliffs === chunk.cliffs) return;
    chunk.key = key;
    chunk.cliffs = cliffs;
    chunk.canvas = still.length || cliffs ? this.picture(still, x0, y0, size, size, chunk.canvas ?? undefined, map) : null;
  },

  // is obj, on the ground, in view (world px)?
  near(obj, view, map) {
    const { width, height } = OBJECT_TYPES[obj.type];
    return (obj.col - 1) * TILE < view.right && (obj.col + width + 1) * TILE > view.left && (obj.row - 1) * TILE < view.bottom && (obj.row + height + 1) * TILE > view.top && this.onGround(obj, map);
  },

  // obj's shade where it is now, for picture(), or null if it's got none
  shadeOf(obj, map, stages) {
    const shade = this.shades.get(this.artOf(obj));
    if (!shade?.w) return null;
    const { x, y } = this.placeOf(obj, shade);
    const { only, off } = this.keptTo(obj, shade, { x, y }, map, stages);
    return { shade, x, y, only, off, cover: OBJECT_TYPES[obj.type].raised?.steps };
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

  // works out the shade of every picture in list ([art, its type]) that has none yet. they're
  // read all at once, only the bottom of each, as every read waits for the graphics card (one at a time
  // froze the market for half a second)
  measure(list) {
    const news = new Map();
    let w = 0;
    let h = 0;
    this.missing ||= list.some(([art]) => !artLoaded(art));
    for (const [art, type] of list) {
      const depth = baseDepth(type);
      if (!artLoaded(art) || news.has(art) || this.shades.get(art)?.depth === depth) continue;
      // a tree's are nearly all leaves, and its roots are in its picture
      const cuts = type.shadowImage && !type.crown ? getArt(type.shadowImage, 'shadow', type.name) : null;
      if (cuts && !artLoaded(cuts)) {
        this.missing = true;
        continue;
      }
      const size = frameSize(art);
      const cut = cuts && { w: frameSize(cuts).w, h: cuts.img.height / (art.frames * (type.closedImage ? 2 : 1)) };
      // enough to see what's held up over it as well, or all its cross-sections could be on
      const rows = Math.min(size.h, cut ? GROUND_UNDER + Math.ceil(cut.h / 2) : GROUND_SHADE.blank + Math.ceil(Math.max(2, depth / ART_SCALE) * GROUND_SHADE.high) + 1);
      const one = { depth, type, size, rows, y: h };
      news.set(art, one);
      w = Math.max(w, size.w);
      h += rows;
      if (!cuts) continue;
      const many = Math.min(cuts.frames, Math.ceil(GROUND_SHADE.held / type.shadowEvery));
      one.cuts = { ...cut, many, img: MapColours.painted(cuts.img), every: type.shadowEvery, y: h };
      w = Math.max(w, cut.w * many);
      h += cut.h;
    }
    if (!news.size) return;
    // all off copies, as reading the pictures themselves back waits for the graphics card (mapcolours.js)
    const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
    for (const [art, { size, rows, y, cuts: c }] of news) {
      ctx.drawImage(MapColours.painted(art.img), 0, size.h - rows, size.w, rows, 0, y, size.w, rows);
      if (c) ctx.drawImage(c.img, 0, 0, c.w * c.many, c.h, 0, c.y, c.w * c.many, c.h);
    }
    const all = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
    for (const [art, { depth, type, size, rows, y, cuts: c }] of news) {
      const solid = (i, j) => all[(y + j) * w + i] >>> 24 > 127;
      const cut = c && standingBase((i, j, k) => all[(c.y + j) * w + k * c.w + i] >>> 24 > 127, c, size, (i, j) => i >= 0 && i < size.w && j + rows >= 0 && j < 0 && solid(i, j + rows));
      this.made++;
      this.shades.set(art, { ...(cut ?? underCrown(shadeOf(solid, size.w, rows, depth / ART_SCALE, size.h, type.feet), type.crown)), depth, id: this.made });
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

// the shade round a thing from its cross-sections: solid(x, y, k) is the k'th from the ground, each w x h and every px up, `many`
// of them, for a picture the size of `size` (drawn(x, y) says which px it covers, y from its bottom). where something stands is
// always behind some of its picture, so whatever's not isn't its base. the same as shadeOf() gives, or null if none of it's on the ground
function standingBase(solid, { w, h, many, every }, size, drawn) {
  const { spread, least, most, slant, narrow, thin, under: dark, held, soft } = GROUND_SHADE;
  const pad = most + 1;
  const W = w + pad * 2;
  const H = h + pad * 2;
  const left = Math.round((size.w - w) / 2);
  const top = -GROUND_UNDER - h / 2;
  // how far up it goes from the ground at each px, 0 where it doesn't touch, and how dark it is under what's held up there
  const up = new Float32Array(W * H);
  const over = new Float32Array(W * H);
  const on = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (y + pad) * W + x + pad;
      let k = 0;
      if (drawn(left + x, Math.floor(top + y))) while (k < many && solid(x, y, k)) k++;
      up[at] = k * every;
      if (k) on.push(at);
      while (k < many && !solid(x, y, k)) k++;
      if (k && k < many) over[at] = 255 * dark * (1 - (k * every) / held);
    }
  }
  if (!on.length) return null;
  const out = { artW: size.w, w: W, h: H, x: left - pad, y: top - pad };
  out.alpha = new Uint8ClampedArray(W * H);
  out.covered = Uint8Array.from(up, (v) => (v ? 1 : 0));
  // under what's held up, going soft at its edges: across, then up and down
  for (const step of [1, W]) {
    const from = over.slice();
    for (let at = soft * step; at < over.length - soft * step; at++) {
      let sum = 0;
      for (let i = -soft; i <= soft; i++) sum += from[at + i * step];
      over[at] = sum / (soft * 2 + 1);
    }
  }
  for (let at = 0; at < over.length; at++) out.alpha[at] = up[at] ? 255 : over[at];
  // round each piece of it that touches (four legs are four), less for a thin one
  const seen = new Uint8Array(W * H);
  const tallest = Math.max(least, Math.min(most, size.h * spread));
  for (const start of on) {
    if (seen[start]) continue;
    const piece = [start];
    seen[start] = 1;
    let x0 = W;
    let x1 = 0;
    for (const at of piece) {
      x0 = Math.min(x0, at % W);
      x1 = Math.max(x1, at % W);
      for (const next of [at - 1, at + 1, at - W, at + W]) {
        if (!up[next] || seen[next]) continue;
        seen[next] = 1;
        piece.push(next);
      }
    }
    const much = Math.min(1, thin + ((1 - thin) * (x1 - x0 + 1)) / narrow);
    for (const at of piece) {
      if (up[at - 1] && up[at + 1] && up[at - W] && up[at + W]) continue;
      // a low edge (a drift of snow, the last coins of a heap) hardly keeps any light off: as tall as it is just in from it
      let rise = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) rise = Math.max(rise, up[at + dy * W + dx]);
      const reach = Math.max(least, Math.min(tallest, rise / 2) * much);
      for (let dy = -pad; dy <= pad; dy++) {
        for (let dx = -pad; dx <= pad; dx++) {
          const near = 1 - Math.max(0, Math.hypot(dx, dy * slant) - 0.5) / reach;
          const a = near ** 1.5 * 255 * much;
          if (near > 0 && a > out.alpha[at + dy * W + dx]) out.alpha[at + dy * W + dx] = a;
        }
      }
    }
  }
  return out;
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
