// the elixir pistol (items/elixir-pistol.json). nothing solid can hold elixir, so the gun's made of it: bubbles of elixir
// clinging together in the shape of a pistol, with more of it swirling about in the biggest (BubbleGun). held down it lets
// out a stream that flies like the water gun's (watergun.js, which does the flying, landing and putting out fires) with a
// thread winding round it (Elixir.thread()). whoever it hits is healed, friend or not, by the weapon's `heal` a second.
//
// where it lands it stays a while, on the floor and up walls (ElixirTrail): a film in every colour like the pool's, that
// shines in the dark. it heals whoever stands in it, its owner too, and comes away on their feet (footprints.js). objects get
// it on their pictures the same way. in water it opens out and thins away like ink (Blooms)

// ---------- the stream ----------

// how long each colour of it is, art px along it, and how fast they run on by themselves, times round a second. the thread
// goes round it once every `winds` art px, `clear` of its sides. halo is how far the light round it
// reaches, art px. nearest is WATER's, closer so you can spray your own feet
const ELIXIR_STREAM = { across: 54, turns: 0.5, winds: 30, clear: 1.3, halo: 22, light: 0.5, haloLight: 0.13, nearest: 2 };

const Elixir = {
  kept: null,

  // elixir's own colour, under its film
  base() {
    return hexToRgb(MapColours.hex(TILE_TYPES.elixir?.colour ?? '#756c9f'));
  },

  // the sheen's colours (filmColours() in footprints.js) as css by what part of the stream it's for, the names in WATER_COLOURS
  colours() {
    const from = filmColours();
    if (this.kept?.from === from) return this.kept;
    const css = (list, alpha) => list.map((rgb) => `rgba(${rgb.map(Math.round)}, ${alpha})`);
    const base = this.base();
    const toBase = (t) => from.film.map((rgb) => mixRgb(rgb, base, t)); // surface.js
    const shadow = from.film.map(() => WATER_COLOURS.shadow);
    this.kept = { from, foam: css(from.glints.map((rgb) => mixRgb(rgb, [255, 255, 255], 0.6)), 1), light: css(from.glints, 0.95), body: css(from.film, 0.86), deep: css(toBase(0.3), 0.88), under: css(toBase(0.62), 0.92), shadow };
    return this.kept;
  },

  // which of the colours (0 to FILMS.hues) it is, `flow` art px along
  hue(flow) {
    const along = flow / ELIXIR_STREAM.across + (millis() / 1000) * ELIXIR_STREAM.turns;
    return Math.floor((along - Math.floor(along)) * FILMS.hues);
  },

  colour(name, flow) {
    return this.colours()[name][this.hue(flow)];
  },

  // the thread winding round it, `flow` along where it's `wide` px thick: how far off its middle that is, and whether it's
  // on the near side
  thread(flow, wide) {
    const a = (flow / ELIXIR_STREAM.winds) * Math.PI * 2;
    return { off: Math.sin(a) * (wide / 2 + ELIXIR_STREAM.clear), near: Math.cos(a) > 0 };
  },
};

// ---------- what it leaves ----------

// the film where it's landed, kept like the water gun's wet ground (Wet, watergun.js) and with the same settings. climbs
// is how often it creeps up a wall from where it hit, [shortest, longest] art
// px, at so many seconds a px: elixir goes up where water would go down, like its splash does. heals is health a second, the same as the pool's
// (tiles/elixir.json). solid is how much it covers the ground (0 to 1), film how much stronger its colours are than the pool's,
// and rim how much of it's left round its edge. light is how much it shines
// with its own colour, halo and reach (px) the soft light round each tile of it
const ELIXIR_TRAIL = {
  across: 4,
  dries: 16, edge: 0.45, damp: 6, size: [4.5, 8], paintEvery: 0.15,
  climbs: 0.05, climb: [6, 20], climbTime: 0.05,
  heals: 5,
  solid: 0.84, film: 0.2, rim: 0.6,
  light: 0.8, halo: 0.17, reach: 44,
};

const ElixirTrail = {
  __proto__: Wet,
  maps: new WeakMap(),
  look: ELIXIR_TRAIL,
  blend: 'source-over',

  // it spreads out from where it lands. starts is when each px gets there
  mark(chunk, i, until, now, d, after) {
    chunk.starts ??= new Float32Array(chunk.until.length);
    if (!(chunk.until[i] > now)) chunk.starts[i] = after && now + after;
    Wet.mark.call(this, chunk, i, until);
  },

  // objects it's on: obj -> { solid (which px of its picture's box there are), w, dx, dy (objectArtBox(), guns.js) }. each has
  // its own chunks like a map's, from where its picture's drawn, so it goes with a car that drives off
  // shortcut: it's the shape obj was when it was first hit, so a door that's opened since doesn't change it
  bodies: new WeakMap(),

  surfaces(map) {
    const body = this.bodies.get(map);
    if (!body) return Wet.surfaces.call(this, map);
    return (x, y) => (x >= body.dx && x < body.dx + body.w && body.solid[(y - body.dy) * body.w + x - body.dx] ? 'wall' : null);
  },

  // onto object obj of map at world x, y
  object(map, obj, x, y) {
    if (typeof createGraphics === 'undefined') return;
    const spot = objectArtSpot(obj); // guns.js
    if (!this.maps.get(obj)?.size) {
      const { w, h, dx, dy } = objectArtBox(map, obj);
      const g = objectSheet(w, h);
      objectOnto(g, map, obj, spot.x + dx, spot.y + dy);
      const { data } = g.drawingContext.getImageData(0, 0, w, h);
      g.remove();
      this.bodies.set(obj, { w, dx, dy, solid: Uint8Array.from({ length: w * h }, (_, i) => data[i * 4 + 3] > 127) });
    }
    this.wall(obj, x - spot.x * ART_SCALE, y - spot.y * ART_SCALE);
  },

  washThing(obj, x, y, r) {
    const spot = objectArtSpot(obj);
    this.wash(obj, x - spot.x * ART_SCALE, y - spot.y * ART_SCALE, r);
  },

  // what's on object obj, over its picture (TileMap.drawObject())
  drawOn(obj) {
    if (!this.maps.get(obj)?.size) return;
    const spot = objectArtSpot(obj);
    drawingContext.save();
    drawingContext.translate(spot.x * ART_SCALE, spot.y * ART_SCALE);
    this.draw(obj, -Infinity, -Infinity, Infinity, Infinity);
    drawingContext.restore();
  },

  // and its shine, over the light on it (Lighting.drawThings()): k of ctx's px to one of frame f's
  shineOnThing(ctx, obj, f, k) {
    if (!this.maps.get(obj)?.size) return;
    const spot = objectArtSpot(obj);
    ctx.setTransform(k / f.cell, 0, 0, k / f.cell, ((spot.x * ART_SCALE - f.ox) * k) / f.cell, ((spot.y * ART_SCALE - f.oy) * k) / f.cell);
    ctx.globalCompositeOperation = 'lighter';
    this.shineOn(ctx, { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity }, obj);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  },

  wall(map, x, y) {
    const ax = x / ART_SCALE + randomBetween(-3, 3);
    const ay = y / ART_SCALE;
    this.splat(map, ax, ay, 3.5, 3.5, 'wall');
    if (Math.random() > this.look.climbs) return;
    const up = randomBetween(...this.look.climb);
    const sway = Math.random() * Math.PI * 2;
    for (let k = 2; k < up; k++) this.splat(map, ax + Math.sin(k / 3.5 + sway) * 1.2, ay - k, k > up - 3 ? 1.6 : 1.1, 1, 'wall', k * this.look.climbTime);
  },

  // water washes it off, r art px round world x, y
  wash(map, x, y, r) {
    this.each(map, x, y, r, (chunk, i) => {
      chunk.until[i] = 0;
      chunk.fresh = true;
    });
  },

  // each(chunk, i) for the px it's ever been on within r art px of world x, y
  each(map, x, y, r, each) {
    const chunks = this.maps.get(map);
    if (!chunks?.size) return;
    const size = (this.look.across * TILE) / ART_SCALE;
    const [ax, ay] = [Math.floor(x / ART_SCALE), Math.floor(y / ART_SCALE)];
    for (let py = ay - r; py <= ay + r; py++) {
      for (let px = ax - r; px <= ax + r; px++) {
        const chunk = chunks.get(`${Math.floor(px / size)},${Math.floor(py / size)}`);
        if (chunk && Math.hypot(px - ax, py - ay) <= r) each(chunk, (py - chunk.row * size) * size + px - chunk.col * size);
      }
    }
  },

  // is there any under c's feet?
  under(c, map) {
    const feet = c.feetBox();
    const now = millis() / 1000;
    let on = false;
    this.each(map, feet.x + feet.w / 2, feet.y + feet.h / 2, Math.round(feet.w / 2 / ART_SCALE), (chunk, i) => {
      on ||= chunk.until[i] > now && chunk.starts[i] <= now;
    });
    return on;
  },

  paint(chunk, now, map) {
    const { canvas, until, starts } = chunk;
    const size = canvas.width;
    const set = this.look;
    chunk.ctx ??= canvas.getContext('2d');
    chunk.picture ??= chunk.ctx.createImageData(size, size);
    if (!chunk.shine) {
      chunk.shine = document.createElement('canvas');
      chunk.shine.width = chunk.shine.height = size;
      chunk.shine.stamp = 0; // glcanvas.js
      chunk.shinePicture = chunk.ctx.createImageData(size, size);
    }
    const px = (chunk.px ??= new Uint32Array(chunk.picture.data.buffer));
    const lit = (chunk.lit ??= new Uint32Array(chunk.shinePicture.data.buffer));
    // the pool's film to the px (surface.js), on a pool the shape of what's here
    const on = (chunk.on ??= new Uint8Array(until.length));
    for (let i = 0; i < on.length; i++) on[i] = until[i] > now && starts[i] <= now ? 1 : 0;
    px.fill(0);
    lit.fill(0);
    const { left, right, top, bottom } = gameCamera.view();
    const type = TILE_TYPES.elixir;
    paintSheen({ ox: chunk.col * size, oy: chunk.row * size, w: size, h: size, water: on, kinds: [type] }, type, now, ((left + right) / 2 + (top + bottom) / 4) / SURFACE.sheen.walk, px);
    const base = Elixir.base();
    const n = TILE / ART_SCALE;
    // how much of its shine gets through the mist over it (mist.js), every 4 px
    const hides = map.cols && typeof Mist !== 'undefined' ? Mist.hides(map) : null;
    const through = hides && Array.from({ length: (size / 4) ** 2 }, (_, k) => 1 - hides((chunk.col * size + (k % (size / 4)) * 4 + 2) * ART_SCALE, (chunk.row * size + Math.floor(k / (size / 4)) * 4 + 2) * ART_SCALE));
    // how much of it's on each tile, and its colours added up, for the light round it
    chunk.pools = Array.from({ length: set.across ** 2 }, () => ({ much: 0, rgb: [0, 0, 0] }));
    for (let i = 0; i < until.length; i++) {
      if (!on[i]) continue;
      const x = i % size;
      const y = (i - x) / size;
      // over the elixir's own colour. thinner round its rim, and all over as it dries
      const rgb = mixRgb(base, [px[i] & 255, (px[i] >> 8) & 255, (px[i] >> 16) & 255], Math.min(1, (px[i] >>> 24) / 255 + set.film));
      const rim = (x > 0 && !on[i - 1]) || (x < size - 1 && !on[i + 1]) || (y > 0 && !on[i - size]) || (y < size - 1 && !on[i + size]);
      const fade = Math.ceil(Math.min(1, (until[i] - now) / set.damp) * FILMS.fades) / FILMS.fades;
      const solid = set.solid * fade * (rim ? set.rim : 1);
      px[i] = ((packColour(rgb) & 0xffffff) | (Math.round(solid * 255) << 24)) >>> 0;
      const shine = ((solid * set.light) / Lighting.headroom) * (through ? through[(y >> 2) * (size / 4) + (x >> 2)] : 1);
      lit[i] = packColour(rgb.map((c) => c * shine));
      const pool = chunk.pools[Math.floor(y / n) * set.across + Math.floor(x / n)];
      pool.much += solid;
      for (let k = 0; k < 3; k++) pool.rgb[k] += rgb[k] * solid;
    }
    chunk.ctx.putImageData(chunk.picture, 0, 0);
    chunk.shine.getContext('2d').putImageData(chunk.shinePicture, 0, 0);
    chunk.painted = now;
    canvas.stamp++;
    chunk.shine.stamp++;
  },

  shines(view, map) {
    const wide = this.look.across * TILE;
    return [...this.maps.get(map)?.values() ?? []].some(({ shine, col, row }) => shine && col * wide < view.right && row * wide < view.bottom && (col + 1) * wide > view.left && (row + 1) * wide > view.top);
  },

  // the film's own shine, onto light map ctx (Lighting.building()) after the walls are on it, adding to what's there
  shineOn(ctx, view, map) {
    const wide = this.look.across * TILE;
    for (const chunk of this.maps.get(map)?.values() ?? []) {
      const [x, y] = [chunk.col * wide, chunk.row * wide];
      if (chunk.shine && x < view.right && y < view.bottom && x + wide > view.left && y + wide > view.top) ctx.drawImage(chunk.shine, x, y, wide, wide);
    }
  },

  // the streams in the air, by how far down the screen they are: [{ y, draw(ctx) }], each adding its shine to light map ctx
  streams(view) {
    const { film } = filmColours(); // footprints.js
    const near = (d) => d.x > view.left - TILE && d.x < view.right + TILE && d.y > view.top - TILE && d.y - d.height < view.bottom + TILE;
    return arrows.filter((d) => d.elixir && !d.done && near(d)).sort((a, b) => a.y - b.y).map((drop) => ({ y: drop.y, draw: (ctx) => {
      for (const { a, b } of Water.bits(drop)) {
        const thick = Water.wide(a.flow, a.far) * ART_SCALE;
        if (thick < ART_SCALE) continue;
        ctx.fillStyle = Lighting.stored(film[Elixir.hue(a.flow)].map((c) => (c / 255) * ELIXIR_STREAM.light));
        // a slice an art px wide at a time, like it's drawn (Water.drawBit()), so none of it's lit twice
        const flat = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
        const [from, to] = [a, b].map((p) => Math.round((flat ? p.x : p.y) / ART_SCALE));
        const wide = Math.round(thick / ART_SCALE) * ART_SCALE;
        for (let u = from; u !== to; u += Math.sign(to - from)) {
          const t = (u - from) / (to - from);
          const v = onArtGrid((flat ? lerp(a.y, b.y, t) : lerp(a.x, b.x, t)) - (wide - ART_SCALE) / 2);
          if (flat) ctx.fillRect(u * ART_SCALE, v, ART_SCALE, wide);
          else ctx.fillRect(v, u * ART_SCALE, wide, ART_SCALE);
        }
      }
    } }));
  },

  // the soft light round it and its streams on the ground, the same way
  lightUp(ctx, view, map) {
    const { across, halo, reach } = this.look;
    const wide = across * TILE;
    for (const chunk of this.maps.get(map)?.values() ?? []) {
      const [x, y] = [chunk.col * wide, chunk.row * wide];
      if (!chunk.shine || x > view.right || y > view.bottom || x + wide < view.left || y + wide < view.top) continue;
      chunk.pools.forEach(({ much, rgb }, i) => {
        if (much < 1) return;
        softGlow(ctx, view, x + ((i % across) + 0.5) * TILE, y + (Math.floor(i / across) + 0.5) * TILE, reach, rgb.map((c) => c / much), halo * Math.min(1, much / 50));
      });
    }
    const { film } = filmColours();
    for (const drop of arrows) {
      // one in a few lights up round it, or they'd pile up
      if (drop.elixir && !drop.done && drop.count % 4 === 0) softGlow(ctx, view, drop.x, drop.y - drop.height, ELIXIR_STREAM.halo * ART_SCALE, film[Elixir.hue(drop.born * 200)], ELIXIR_STREAM.haloLight);
    }
  },
};

// ---------- in water ----------

// where it goes into water, in art px and seconds. it opens out from size[0] to size[1] across as more goes in (feeds a drop,
// into one already there if it's `near`), flat as it's lying down: a cloud of elixir turning slowly round (swirls radians from
// its edge to its middle, turns a second), solid in the middle, with thin threads of its colours in it that outlast it. it's
// gone `lasts` after the last of it, and comes back over `returns` if more goes in. past `most` clouds the ones left longest
// thin away faster, by `crowd` of themselves a second for each one too many, so none ever goes all at once.
const ELIXIR_BLOOM = {
  near: 18, most: 6, crowd: 0.2, feeds: 0.07, size: [12, 40], opens: 2.2, flat: 0.62, lasts: 8, returns: 0.6, swirls: 2, turns: 0.35, solid: 0.72, thread: 0.1, colour: '#dc96f1', light: 0.7,
};

const Blooms = {
  // { x, y (art px), fed, gone (0 to 1, how far it's thinned away), much (0 to 1), size, seed, liquid }
  list: [],
  drawnAt: 0,
  agedAt: 0,

  clear() {
    this.list = [];
  },

  // some going into liquid (a tile kind) at world x, y
  feed(liquid, x, y) {
    const { near, feeds, size } = ELIXIR_BLOOM;
    const now = millis() / 1000;
    this.age(now);
    const [ax, ay] = [x / ART_SCALE, y / ART_SCALE];
    let b = this.list.find((one) => Math.hypot(one.x - ax, one.y - ay) < near);
    if (!b) this.list.push((b = { x: ax, y: ay, gone: 0, much: 0, size: size[0] / 2, seed: Math.random() * 100, liquid }));
    b.much = Math.min(1, b.much + feeds);
    b.fed = now;
  },

  // thins them away up to now, in view or not
  age(now) {
    const { most, crowd, lasts, returns } = ELIXIR_BLOOM;
    const dt = Math.max(0, now - this.agedAt);
    this.agedAt = now;
    if (!dt || !this.list.length) return;
    const over = this.list.length - most;
    const newest = this.list.map((b) => b.fed).sort((a, b) => b - a);
    for (const b of this.list) {
      // (a bit longer than between two drops going in)
      if (now - b.fed < 0.2) b.gone = Math.max(0, b.gone - dt / returns);
      else b.gone += dt * (over > 0 && b.fed <= newest[most] ? Math.max(1 / lasts, over * crowd) : 1 / lasts);
    }
    this.list = this.list.filter((b) => b.gone < 1);
  },

  // is there any in the water at world x, y?
  at(x, y) {
    this.age(millis() / 1000);
    return this.list.some((b) => b.gone < 0.7 && Math.hypot(x / ART_SCALE - b.x, (y / ART_SCALE - b.y) / ELIXIR_BLOOM.flat) < b.size);
  },

  // onto the water's picture (Surface.draw())
  draw(now) {
    const dt = Math.min(0.1, Math.max(0, now - this.drawnAt));
    this.drawnAt = now;
    this.age(now);
    for (const b of this.list) this.open(b, now, dt);
  },

  open(b, now, dt) {
    const { size, opens, flat, colour, swirls, turns, solid, thread } = ELIXIR_BLOOM;
    const { gone } = b;
    // it goes on opening a while after
    const to = lerp(...size, b.much) * (1 + gone * 0.35);
    b.size += (to - b.size) * (1 - Math.exp(-dt * opens));
    const { film } = filmColours(); // footprints.js
    const water = Surface.palette(b.liquid).base;
    const body = mixRgb(Elixir.base(), hexToRgb(MapColours.hex(colour)), 0.6);
    const shades = [0, 1, 2, 3, 4].map((n) => packColour(mixRgb(water, body, (solid * n) / 4)));
    const r = b.size;
    for (let ay = Math.floor(b.y - r * flat); ay <= b.y + r * flat; ay++) {
      for (let ax = Math.floor(b.x - r); ax <= b.x + r; ax++) {
        const dx = ax - b.x;
        const dy = (ay - b.y) / flat;
        const out = Math.hypot(dx, dy) / r;
        if (out > 1) continue;
        // round with the swirl, and how thick it is there: smooth lumps, thinner to the edge and the longer it's been
        const a = (1 - out) * swirls + now * turns * 0.4 + b.seed;
        const [cos, sin] = [Math.cos(a), Math.sin(a)];
        const u = dx * cos - dy * sin;
        const v = dx * sin + dy * cos;
        const lumps = (Math.sin(u * 0.13 + b.seed) + Math.sin(v * 0.15 - b.seed * 2) + 0.5 * Math.sin(u * 0.2 + v * 0.17 + now * turns)) / 2.5;
        const thick = 1 - out ** 2 + lumps * 0.5 - gone * 1.25 - gone ** 3 * 0.5; // (nothing left by 1)
        // threads lie along its lumps, and last a bit longer
        const along = lumps * 1.3 + out * 1.1;
        const off = Math.abs(along - Math.floor(along) - 0.5);
        if (off < thread * (1 - gone * 0.5) && thick > -0.25) {
          const hue = Math.floor((((out * 0.5 + lumps * 0.3 + b.seed) % 1) + 1) * film.length) % film.length;
          Surface.put(ax, ay, packColour(mixRgb(water, film[hue], Math.min(0.85, 0.35 * (1 - gone ** 3) + Math.max(0, thick) * 0.6))));
        } else if (thick > 0.08) Surface.put(ax, ay, shades[Math.min(4, Math.ceil(thick * 4))]);
      }
    }
  },

  // the light round where it went in, onto light map ctx (Lighting.building())
  lightUp(ctx, view) {
    this.age(millis() / 1000);
    const rgb = hexToRgb(MapColours.hex(ELIXIR_BLOOM.colour));
    for (const b of this.list) softGlow(ctx, view, b.x * ART_SCALE, b.y * ART_SCALE, b.size * 1.5 * ART_SCALE, rgb, ELIXIR_BLOOM.light * (1 - b.gone));
  },
};

// a soft round light of colour rgb, r world px round x, y, added to light map ctx if it's in view
function softGlow(ctx, view, x, y, r, rgb, level) {
  if (x + r < view.left || x - r > view.right || y + r < view.top || y - r > view.bottom) return;
  const soft = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) soft.addColorStop(t, Lighting.stored(rgb.map((c) => (c / 255) * level * (1 - t) ** 2)));
  ctx.fillStyle = soft;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// ---------- the gun ----------

// its bubbles are in its GUN_LOOKS line (guns.js). all in art px and seconds. bob and swell are how far each drifts about and how
// much bigger and smaller it gets by itself, pulse how much one swells as elixir goes through it on the way out, one wave every
// `waves` px along the gun, `rate` times a second. taking it out, each fills up over `fills`, `after` the one behind it.
// level is how full the biggest is, 0 to 1, frames how many drawings a second, and light what it gives off: its colours go round every `turn`, never
// green, which goes muddy on grass, and its glow only shows in the dark
const BUBBLE_GUN = {
  bob: 0.45, swell: 0.22, pulse: 0.75, waves: 15, rate: 4.5,
  fills: 0.22, after: 0.045,
  level: 0.66, frames: 12, reach: 26,
  light: { strength: 0.8, radius: 92, turn: 9, glow: 0.22, size: 34, colours: ['#fb6fb4', '#b46cf6', '#5f9cfb'] },
  // its bubbles' skins, on from one to the next along the gun. no green, or it's lost on grass
  skins: ['#fb8fb6', '#dc96f1', '#9d9dfb', '#76d3f4', '#9d9dfb', '#dc96f1'],
};

const BubbleGun = {
  // owner -> what its gun's like now: { born (when it was taken out), seen, canvas, key }
  guns: new WeakMap(),

  // in owner's hand, its grip at art px ax, ay, pointed along angle and flipped over or not
  draw(owner, look, ax, ay, angle, flip) {
    const now = millis() / 1000;
    let gun = this.guns.get(owner);
    if (!gun) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = BUBBLE_GUN.reach * 2 + 1;
      canvas.stamp = 0; // glcanvas.js
      this.guns.set(owner, gun = { canvas, seen: -Infinity });
    }
    // put away and taken out again
    if (now - gun.seen > 0.2) gun.born = now;
    gun.seen = now;
    const firing = owner.shotAt !== undefined && millis() - owner.shotAt < 120;
    const key = [Math.floor(now * BUBBLE_GUN.frames), Math.round((angle / (Math.PI * 2)) * GUN.turns), flip, firing].join();
    if (gun.key !== key) {
      gun.key = key;
      this.paint(gun.canvas, this.bubbles(look, angle, flip, now, now - gun.born, firing), now);
    }
    drawGunSprite({ canvas: gun.canvas, reach: BUBBLE_GUN.reach }, ax, ay); // guns.js
  },

  // where its bubbles are, turned to angle, `age` seconds after it was taken out: [{ x, y, r, seed, full }]
  bubbles(look, angle, flip, time, age, firing) {
    const { bob, swell, pulse, waves, rate, fills, after } = BUBBLE_GUN;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    return look.bubbles.flatMap(([u, v, r], i) => {
      const t = constrain((age - i * after) / fills, 0, 1);
      // a little too big, then settling, as a bubble does
      const size = t * (1 + 0.35 * Math.sin(t * Math.PI));
      let big = r + Math.sin(time * 2.6 + i * 2.1) * swell;
      if (firing) big += pulse * Math.max(0, Math.sin((time * rate - u / waves) * Math.PI * 2));
      if (big * size < 0.6) return [];
      // the ends keep to the paw and the aim
      const loose = bob * (i === 0 || i === look.bubbles.length - 1 ? 0.3 : 1);
      const down = flip ? -v : v;
      // (whole px middles and half px sizes, so every one's a clean ring. any smaller than 3 x 3 is a plus, not a bubble)
      const x = Math.round(u * cos - down * sin + Math.sin(time * 1.9 + i * 1.7) * loose);
      const y = Math.round(u * sin + down * cos + Math.sin(time * 2.3 + i * 2.9) * loose);
      return [{ x, y, r: Math.max(1.45, Math.round(big * size * 2) / 2 + 0.2), hue: u / 42 + v / 60, full: r >= look.full }];
    });
  },

  // paints them on canvas, round its middle px. the light's always from the top left, however it's turned
  paint(canvas, bubbles, time) {
    const size = canvas.width;
    const mid = (size - 1) / 2;
    const ctx = canvas.getContext('2d');
    const picture = ctx.createImageData(size, size);
    const px = new Uint32Array(picture.data.buffer);
    const { film } = filmColours(); // footprints.js
    const base = Elixir.base();
    const put = (i, rgb, solid) => {
      px[i] = ((packColour(rgb) & 0xffffff) | (Math.round(solid * 255) << 24)) >>> 0;
    };
    const hued = (list, at) => list[Math.floor((at - Math.floor(at)) * list.length)];
    const skins = BUBBLE_GUN.skins.map((hex) => hexToRgb(MapColours.hex(hex)));
    const pale = skins.map((rgb) => mixRgb(rgb, [255, 255, 255], 0.6));
    for (let i = 0; i < px.length; i++) {
      const x = (i % size) - mid;
      const y = Math.floor(i / size) - mid;
      // the bubble it's in, and the next one it's nearly in. where two meet they share a flat wall, like foam
      let inside = null;
      let best = Infinity;
      let next = null;
      let second = Infinity;
      for (const b of bubbles) {
        const power = (x - b.x) ** 2 + (y - b.y) ** 2 - b.r ** 2;
        if (power < best) [next, second, inside, best] = [inside, best, b, power];
        else if (power < second) [next, second] = [b, power];
      }
      if (!inside || best > 0) continue;
      const [dx, dy] = [x - inside.x, y - inside.y];
      const d = Math.hypot(dx, dy);
      const towards = d ? (dx + dy) / (d * Math.SQRT2) : 0; // -1 to the light, 1 away from it
      const hue = inside.hue + time * 0.07;
      const wall = second < 0 && (second - best) / (2 * Math.hypot(inside.x - next.x, inside.y - next.y)) < 0.5;
      // its skin: one colour, paler to the light and turning to the next one down in the shade
      if (d > inside.r - 1) put(i, towards < -0.5 ? hued(pale, hue) : towards > 0.35 ? mixRgb(hued(skins, hue + 0.17), base, 0.62) : mixRgb(hued(skins, hue), base, 0.25), 1);
      else if (wall) put(i, hued(pale, hue), 0.8);
      // a glint up by the light
      else if (inside.r > 1.6 && Math.hypot(dx + inside.r * 0.4, dy + inside.r * 0.4) < Math.max(0.8, inside.r * 0.24)) put(i, [255, 255, 255], 1);
      // elixir in the big one, level however it's held, with bands of its film going round in it
      else if (inside.full && dy > inside.r * (1 - 2 * BUBBLE_GUN.level) + Math.sin(time * 4 + dx * 0.8) * 0.5) {
        const band = Math.sin(dx * 0.45 + dy * 0.9 + Math.sin(dx * 0.5 - time * 1.1) * 1.2 + time * 1.6);
        put(i, band > 0.55 ? hued(film, hue + 0.5) : band < -0.55 ? hued(film, hue + 0.16) : mixRgb(hued(skins, hue), base, 0.6), 0.92);
      }
      // you can see through the rest, a bit clearer in the middle
      else put(i, mixRgb(hued(skins, hue), [255, 255, 255], 0.22), d > inside.r * 0.6 && towards > 0 ? 0.82 : 0.68);
    }
    ctx.putImageData(picture, 0, 0);
    canvas.stamp++;
  },

  // the light off each one that's out, its colours going slowly round (LIGHT_SOURCES in lightkinds.js)
  lights(people) {
    const { strength, radius, turn, glow, size, colours } = BUBBLE_GUN.light;
    return people.filter((c) => c.heldGun()?.attack === 'elixir').map((c) => {
      const at = ((millis() / 1000 / turn) % 1) * colours.length;
      const rgb = mixRgb(hexToRgb(colours[Math.floor(at)]), hexToRgb(colours[(Math.floor(at) + 1) % colours.length]), at % 1);
      const { x, y } = gunMuzzle(c, c.heldGun());
      return { x: (c.x + x) / 2, y: (c.y + y) / 2 + feetBelowCentre(c.settings), z: Math.max(1, c.drawnUp()), rgb: rgb.map((v) => (v / 255) * strength), flicker: 1, radius, length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: glow * Math.min(1, Lighting.darkness * 1.5), glowSize: size };
    });
  },
};
