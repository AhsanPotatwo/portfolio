// rain on the ground: the first drops spot it dark, the spots join up, puddles fill in the low places and dry
// out again after. each puddle is its own pool (poolIn()), on one kind of ground with room round it, so none
// runs over a kerb or gets cut off by anything. a puddle is a bit of liquid (Rain is a second Surface, surface.js, so things, lamps and
// ripples show in it the same way) with the sky in it: clouds going over, stars at night, and a rainbow after
// a daytime shower that only shows in the puddles. wet paving mirrors what stands on it, and at night its neon and lamps.
//
// it goes by whatever's falling on the map (worldOf() in worlds.js), so a rainy world's ground is wet too.
// tiles say how much they puddle (puddles in tiles.js). dev mode can change the weather (Rain.forced, debug.js)
const RAIN = {
  // seconds for dev mode's weather to come on and go off
  comesOn: 4,
  goesOff: 3,
  // drops a second (weatherAmount) that count as full rain
  full: 35,
  // seconds in full rain for the ground to go dark, then the puddles to fill, then once it's stopped for
  // the puddles and the ground to dry
  soaks: 7,
  fills: 22,
  drains: 70,
  dries: 40,
  // wet ground, multiplied over it: right round a puddle, everywhere else, and where it's nearly dry
  soaked: [164, 167, 184],
  wet: [184, 186, 199],
  drying: [218, 220, 228],
  // the drops that turn dry ground wet: how many land in each box of cell art px till it's all wet, from small to big
  // art px out from their middle, and how much later each px further out goes (1 is the whole time it takes)
  drops: { cell: 8, count: 13, small: 0.7, big: 3.6, soaks: 0.025 },
  // there's room for one puddle in each box of this many tiles, and one in `some` of them. art px across from
  // its middle, at least and at most (few are big), how flat it lies, and how far it keeps off everything else
  pools: { cols: 5, rows: 3, some: 0.8, size: [7, 38], flat: [0.36, 0.5], clear: 8 },
  // how clearly the sky and things show at a puddle's edge, a bit further in, and in the middle
  clear: [0.3, 0.52, 0.72],
  // how clearly they do in wet paving, rough and where the water lies smooth
  things: [0.3, 0.55],
  heaven: [0.08, 0.32],
  // how much less of the sky does by day. it's so much lighter than wet stone that it lies on it like milk
  heavenDay: 0.7,
  // it's all worked out a bit at a time, as doing it at once stopped the game for a moment: ms a frame on what's
  // coming up, how many tiles past the screen that is, and how many frames the screen takes to get wetter or drier
  warm: 2,
  ahead: 3,
  // ms a frame the ground further out gets after that, for when the camera zooms out (Camera.nextView())
  idle: 0.7,
  // blocks of tiles a frame filled in ahead of the camera zooming out (settle())
  blocks: 8,
  spread: 5,
  // frames between doing the sky and glows in the wet again on a slow computer (paint())
  slow: 16,
  // no more tiles than this, zoomed right out they'd be specks
  maxTiles: 3400,
  // rings a second on the puddles on screen in full rain
  rings: 60,
  // px walked through a puddle for each splash
  stride: 20,
  // how much of the sun and the sky the clouds of full rain keep off, and how far the lamps come on under them
  shade: { sun: 0.5, sky: 0.08, lamps: 0.3 },
  // the sky in a puddle and its clouds, fine, raining and at night. darker than they look, as the light map adds the
  // sky's light to a puddle as well (lightUp())
  sky: { fine: [96, 146, 184], rain: [88, 104, 124], night: [58, 72, 112] },
  clouds: { fine: [172, 194, 208], rain: [116, 130, 146], night: [78, 92, 130] },
  // how much of the way the sky keeps up with you as you walk, and clouds' px a second
  follows: 0.3,
  drift: 3,
  // slabs are laid a little unevenly, so each mirrors a bit off from the next and some shine more, and the gaps
  // between them hardly do. art px across and down, how far every other row's shifted, and where the gap is
  slabs: { sidewalk: [8, 8, 0, 0], plaza: [16, 16, 0, 0], pavers: [8, 4, 4, 1] },
  gap: 0.15,
  // how much a stage's boards mirror, from the dullest to the shiniest, how many art px of them are one, and its rug
  boards: { mirrors: [0.45, 0.8], wide: 6, matte: 0.08 },
  // a picture with more empty rows under it than this hangs up off the ground (a string of lanterns)
  hangs: 8,
  tilted: { some: 0.4, by: [1, 2] },
  // roads are rough and lie lower than what's beside them: how much they mirror next to paving, how many art px
  // further down what stands up on the kerb shows in them, and how many of the paving's last rows are the kerb
  road: { mirrors: 0.6, lower: 6, kerb: 3 },
  // the soft sheen a lamp leaves on wet ground under it: art px across, how far past where it's mirrored it
  // runs, how high up a light can be to leave one, and how strong it is
  sheen: { wide: 15, tail: 20, highest: 64, strength: 0.35 },
  // what glows (neon, windows) upside down in the wet ground, twice: a soft glow on rough stone and a sharp
  // one where the water lies smooth. how strong, how many art px it's smeared up and down and sideways, and how
  // far down it reaches before it's gone
  neon: {
    soft: { strength: 0.55, smear: 12, spread: 4, reach: 130 },
    sharp: { strength: 1.2, smear: 2, spread: 0, reach: 120 },
  },
  // how much of the soft one shows on wet stone and in a puddle (the sharp one shows like things do). most is as bright as they get, lift how much is laid over the ground rather than brightening its own
  // texture, and light how much light they add
  gloss: { stone: 0.7, puddle: 0.5, most: 0.6, lift: 0.3, light: 0.85 },
  // seconds a rainbow lasts, and its colours from the outside in
  rainbow: 55,
  bands: ['#e8736a', '#f0a45c', '#f3dd72', '#82c77c', '#6ba5dd', '#a183cf'],
};

// a puddle as a liquid, like surface.js draws
const PUDDLE = { name: 'puddle', liquid: true, colour: '#4d6070', surfaceColour: '#dfe9ee', shine: 0.7, reflects: 1 };
// tiles that are the same ground as another, so a puddle can lie over both
const SAME_GROUND = {
  asphalt: 'road', 'city-road': 'road', 'road-line-across': 'road', 'road-line-down': 'road', 'crossing-across': 'road', 'crossing-down': 'road',
  'dirt-worn': 'dirt', 'plaza-light': 'plaza',
};

// a picture made a px at a time, and what to draw it from. px are packed colours, or with alpha only how solid each
// one is, 0 to 255, which is a quarter as much to send to the graphics card
class RainPlate {
  constructor(w, h, alpha = false) {
    this.width = w;
    this.height = h;
    this.alpha = alpha;
    if (!alpha) this.image = new ImageData(w, h);
    this.bytes = alpha ? new Uint8Array(w * h) : this.image.data;
    this.px = alpha ? this.bytes : new Uint32Array(this.bytes.buffer);
    this.stamp = 0;
    this.changed();
  }

  // the rows from to to have changed, so they're sent again
  changed(from = 0, to = this.height) {
    this.from = Math.min(this.from ?? from, from);
    this.to = Math.max(this.to ?? to, to);
    this.stamp++;
  }

  // the graphics card takes its px as they are (GLCanvas.source(), glcanvas.js), and a 2D canvas needs one of them
  picture(onGpu) {
    if (onGpu) return this;
    if (!this.canvas) {
      this.canvas = Object.assign(document.createElement('canvas'), { width: this.width, height: this.height });
      this.changed();
    }
    if (this.from < this.to) {
      if (this.alpha) {
        this.image ??= new ImageData(this.width, this.height);
        const { data } = this.image;
        for (let i = this.from * this.width; i < this.to * this.width; i++) data[i * 4 + 3] = this.px[i];
      }
      this.canvas.getContext('2d').putImageData(this.image, 0, 0, 0, this.from, this.width, this.to - this.from);
    }
    this.from = Infinity;
    this.to = 0;
    return this.canvas;
  }
}

const Rain = {
  __proto__: Surface,
  // everything Surface keeps that it mustn't share
  pixels: null,
  palettes: new Map(),
  splashes: [],
  mirrored: [],
  // seen()'s pictures by the picture they're of, a list of its frames, and decksOf()'s list
  seenKept: new WeakMap(),
  decksKept: null,
  // is a stage's picture still loading?
  deckless: false,
  glowed: [],
  mirrorAtlas: null,
  frame: null,
  glow: null,
  glowFor: null,
  gleamOn: null,
  drawn: null,
  showing: false,
  // draw()'s pictures, and the frame they were made in
  layers: {},
  // how much of it's been put together since it started (paint())
  stage: 0,
  painted: 0,
  kinds: [PUDDLE],
  // still water, so what's in it hardly moves, and there's no missing any of it out
  mirroring: { ...SURFACE_MIRROR, strength: 0.8, gaps: 0, wobble: 0.5, most: 90, longest: 80, atlas: [1024, 1024] },
  // 1 where there's a puddle, for each px of the layer
  water: null,
  // how smooth the water on wet paving lies there, 1 to 255, or 0 where nothing shows in it
  mirrors: null,
  // the pictures settle() works out for the box: how wet the ground is (damp), how much shows in it of the sky (heaven),
  // the lamps' sheen (shine) and what's mirrored (parts): in what lies flat, in the tilted slabs and in the
  // roads and on stages, with whether there's any of each (has). rims are the puddles' edges
  plates: null,
  has: [false, false, false, false],
  // the box it's worked out for, and how wet each row of its tiles was then, as they're done a few at a time
  box: null,
  rowLook: [],
  nextRow: 0,
  // what the reflections are put together on: the graphics card with the lighting's (gpu is its context), as they took
  // longer than the rest of the game did on 2D canvases
  gpu: false,
  sheets: {},
  // GLCanvas.grown when it was painted
  grown: 0,
  // warm()'s: the box it's done, the map whose pictures it's done, and whether the rain's held up for it
  warmed: null,
  // boxes of tiles still to do since the box was a new size (settle()), from col, row to col, row on the map
  toFill: [],
  warmedArt: null,
  waiting: false,
  // no time to do things bit by bit: it's wet from the start
  hurry: false,

  // the weather dev mode's asked for (a WEATHER_KINDS name) or null for the map's own, what's on now, and
  // how far on it is
  forced: null,
  kind: null,
  ramp: 0,
  // 0 to 1: how much of the dry ground new drops have spotted, how wet it is, and how full the puddles are
  spots: 0,
  damp: 0,
  pool: 0,
  // seconds it's been raining, or not, and seconds of rainbow left
  rainFor: 0,
  dryFor: 99,
  bowLeft: 0,
  // how dark the sky is over the clouds, 0 to 1
  night: 0,
  // a map that's raining when you get there has been for a while
  fresh: true,
  fields: new Map(),
  pools: new Map(),
  // groundAt(), by tile
  grounds: new Map(),
  // what glows as it lies in the wet ground (glowDown()), by its picture (art.js) and frame
  glows: new WeakMap(),
  // endsOf(), by picture
  ends: new WeakMap(),

  // ---------- the weather ----------

  // world w with dev mode's weather over it (worldOf() in worlds.js)
  over(w) {
    if (!this.kind) return w;
    if (this.world?.from !== w || this.world.kind !== this.kind) this.world = { from: w, kind: this.kind, made: withWeather(w, this.kind) };
    this.world.made.weatherAmount = (WEATHER_KINDS[this.kind].weatherAmount ?? 0) * this.ramp;
    return this.world.made;
  },

  // the next weather round, or the map's own
  next(own = false) {
    const kinds = [null, 'rain', 'storm', 'drizzle', ...Object.keys(WEATHER_KINDS).filter((k) => !['rain', 'storm', 'drizzle'].includes(k))];
    this.forced = own ? null : kinds[(kinds.indexOf(this.forced) + 1) % kinds.length];
    return this.saying();
  },

  saying() {
    return this.forced ? WEATHER_KINDS[this.forced].say : "the map's own";
  },

  // straight to soaked, or to dry
  soak(wet = !(this.damp > 0)) {
    this.spots = 0;
    this.damp = this.pool = wet ? 1 : 0;
    this.hurry = wet;
    this.bowLeft = wet ? RAIN.rainbow : 0;
  },

  change(dt) {
    const asked = Debug.enabled ? this.forced : null; // debug.js
    if (this.kind === asked) {
      this.ramp = Math.min(1, this.ramp + dt / RAIN.comesOn);
      return;
    }
    if (WEATHER_KINDS[this.kind]?.weather) this.ramp = Math.max(0, this.ramp - dt / RAIN.goesOff);
    else this.ramp = 0;
    if (this.ramp > 0) return;
    this.kind = asked;
    // its sound loops until it's stopped (Atmosphere.update())
    for (const voice of [...Sound.voices]) if (String(voice.key).startsWith('weather ')) Sound.stop(voice);
  },

  // how hard it's raining on map, 0 to 1
  falling(map) {
    const w = worldOf(map);
    if (!PLACES[placeOf(map)].weather || !w.weather?.includes('rain')) return 0;
    return Math.min(1, (w.weatherAmount * weatherShare(w)) / RAIN.full);
  },

  // how overcast dev mode's rain makes it. a rainy world's own sky is already how it should be
  overcast() {
    return this.kind && WEATHER_KINDS[this.kind].weather?.includes('rain') ? this.ramp : 0;
  },

  // a sky (skyAt() in lighting.js) with the clouds over it
  cloudOver(sky) {
    this.night = sky.dark;
    const o = this.overcast();
    if (!o || !Math.max(...sky.sky)) return sky;
    const S = RAIN.shade;
    return {
      ...sky,
      sky: sky.sky.map((c, i) => c * (1 - S.sky * o * [1.3, 1, 0.5][i])),
      sun: sky.sun?.map((c) => c * (1 - S.sun * o)) ?? null,
      dark: Math.max(sky.dark, S.lamps * o),
      haze: sky.haze.map((c) => c * (1 - o)),
      low: (sky.low ?? 0) * (1 - o),
    };
  },

  clear() {
    this.spots = this.damp = this.pool = this.rainFor = this.bowLeft = 0;
    this.dryFor = 99;
    this.fresh = true;
    this.forget();
    this.warmedArt = null;
    this.waiting = this.hurry = false;
    this.splashes = [];
    this.showing = false;
  },

  // works out where the puddles are again
  forget() {
    this.fields.clear();
    this.pools.clear();
    this.grounds.clear();
    this.key = this.warmed = null;
  },

  // the same if the map's been changed under it in the editor
  recheck(map) {
    const made = `${map.edits} ${TileCache.version} ${map.objects.map((obj) => `${obj.type} ${obj.col} ${obj.row}`).join()}`; // tilemap.js
    if (this.made !== made) this.forget();
    this.made = made;
  },

  // ---------- the ground getting wet ----------

  update(dt, map, characters) {
    this.change(dt);
    const rain = this.falling(map);
    if (this.fresh && rain > 0.1) {
      this.damp = 1;
      this.pool = rain;
      this.rainFor = 99;
      this.hurry = true;
    }
    this.fresh = false;
    this.wet(dt, rain);
    if (rain > 0.1) {
      this.rainFor += dt;
      this.dryFor = 0;
    } else {
      this.dryFor += dt;
      this.rainFor = 0;
    }
    if (this.showing && rain > 0) this.dimple(rain * RAIN.rings * dt);
    for (const c of characters) {
      this.wade(c, map);
    }
  },

  wet(dt, rain) {
    // spots that have started go on spreading, or stopping halfway would leave them there
    if (this.damp < 1 && (rain > 0 || this.spots > 0) && !this.waiting) this.spots += (dt / RAIN.soaks) * Math.max(0.4, rain);
    if (this.spots >= 1) {
      this.spots = 0;
      this.damp = 1;
    }
    if (rain > 0) {
      if (this.damp >= 1 && this.pool < rain) this.pool = Math.min(rain, this.pool + dt / RAIN.fills);
      if (rain > 0.5) this.bowLeft = RAIN.rainbow;
      return;
    }
    this.pool = Math.max(0, this.pool - dt / RAIN.drains);
    if (this.pool < 0.35) this.damp = Math.max(0, this.damp - dt / RAIN.dries);
    this.bowLeft = Math.max(0, this.bowLeft - dt);
  },

  // rain landing on the puddles
  dimple(count) {
    for (let n = Math.floor(count + Math.random()); n > 0; n--) {
      // somewhere on the screen, and only a puddle rings
      const i = Math.floor(Math.random() * this.water.length);
      if (this.water[i] === 1) this.ringAt(PUDDLE, (this.ox + (i % this.w)) * ART_SCALE, (this.oy + Math.floor(i / this.w)) * ART_SCALE, 2 + Math.random() * 3);
    }
  },

  // feet going through a puddle, or someone rolling through it
  wade(c, map) {
    const feet = { x: c.x, y: c.y + c.h / 2 };
    const from = c.waded ?? feet;
    const moved = Math.hypot(feet.x - from.x, feet.y - from.y);
    if (c.waded && moved < (c.roll ? RAIN.stride / 2 : RAIN.stride)) return;
    c.waded = feet;
    if (!moved || moved > TILE * 2 || !this.puddleAt(feet.x, feet.y)) return;
    this.ringAt(PUDDLE, feet.x, feet.y, c.roll ? 18 : 9);
    if (c.roll) Particles.burst('drop-splash', feet.x, feet.y, { angle: c.roll.angle });
    if (c === player) playSound('splash', { ...feet, map }, null, { volume: c.roll ? 0.25 : 0.08, rate: 1.5 + Math.random() * 0.4, doppler: 0 }); // sound.js
  },

  puddleAt(x, y) {
    if (!this.showing) return false;
    const lx = Math.floor(x / ART_SCALE) - this.ox;
    const ly = Math.floor(y / ART_SCALE) - this.oy;
    return lx >= 0 && ly >= 0 && lx < this.w && ly < this.h && this.water[ly * this.w + lx] === 1;
  },

  // ---------- where the puddles are ----------

  // how low the ground is at each px of the tile at col, row, 0 (lowest) to 1. bumps of two sizes, wider than they're
  // tall, as it's seen from the front
  lows(col, row) {
    const S = SURFACE_ART;
    const out = new Float64Array(S * S);
    const ease = (t) => t * t * (3 - 2 * t);
    for (const [much, across, down, seed] of [[0.68, 26, 15, 11], [0.32, 9, 6, 12]]) {
      const c0 = Math.floor((col * S) / across);
      const r0 = Math.floor((row * S) / down);
      const cols = Math.floor((col * S + S - 1) / across) - c0 + 2;
      const corners = Array.from({ length: cols * (Math.floor((row * S + S - 1) / down) - r0 + 2) }, (_, i) => surfaceHash(c0 + (i % cols), r0 + Math.floor(i / cols), seed));
      for (let y = 0; y < S; y++) {
        const v = (row * S + y) / down;
        const r = Math.floor(v);
        const fy = ease(v - r);
        const at = (r - r0) * cols - c0;
        for (let x = 0; x < S; x++) {
          const u = (col * S + x) / across;
          const c = Math.floor(u);
          const fx = ease(u - c);
          const i = at + c;
          const top = corners[i] + (corners[i + 1] - corners[i]) * fx;
          const under = corners[i + cols] + (corners[i + cols + 1] - corners[i + cols]) * fx;
          out[y * S + x] += much * (top + (under - top) * fy);
        }
      }
    }
    return out;
  },

  // the ground at col, row that a puddle can lie on, or null: paving with nothing standing or lying on it
  groundAt(map, col, row) {
    const type = map.get(col, row);
    if (!(type?.puddles > 0) || type.solid || type.liquid) return null;
    if (map.objectsAt(col, row).some((obj) => !OBJECT_TYPES[obj.type].plant && !OBJECT_TYPES[obj.type].puddles)) return null; // objects.js
    return SAME_GROUND[type.name] ?? type.name;
  },

  // roads lie lower than the ground beside them
  isRoad(map, col, row) {
    return SAME_GROUND[map.get(col, row)?.name] === 'road';
  },

  // the puddle in box c, r of the map (RAIN.pools), { x, y (art px), rx, ry, seed }, or null. it's put where
  // there's most room of a few places, and shrunk until it's clear of any other ground, walls and things
  poolIn(map, c, r) {
    const key = r * 65536 + c;
    if (this.pools.has(key)) return this.pools.get(key);
    const P = RAIN.pools;
    const S = SURFACE_ART;
    const dice = (n) => surfaceHash(c, r, 50 + n);
    let best = null;
    if (dice(0) < P.some) {
      const want = P.size[0] + (P.size[1] - P.size[0]) * dice(1) ** 1.6;
      const flat = P.flat[0] + (P.flat[1] - P.flat[0]) * dice(2);
      for (let n = 0; n < 6 && !(best?.rx >= want); n++) {
        const x = Math.round((c + dice(10 + n)) * P.cols * S);
        const y = Math.round((r + dice(20 + n)) * P.rows * S);
        const rx = Math.min(want, this.roomAt(map, x, y, want + P.clear, flat) - P.clear);
        if (rx >= P.size[0] && rx > (best?.rx ?? 0)) best = { x, y, rx, ry: rx * flat, seed: dice(3) * 6.28 };
      }
      // dirt drinks most of it
      const type = best && map.get(Math.floor(best.x / S), Math.floor(best.y / S));
      if (type && dice(4) > type.puddles) best = null;
    }
    this.pools.set(key, best);
    return best;
  },

  // how far it is from art px x, y to the edge of its ground, at most `far`, up and down counting for more
  // the flatter the puddle. 0 off the ground
  roomAt(map, x, y, far, flat) {
    const S = SURFACE_ART;
    const groundAt = (col, row) => {
      const key = row * 65536 + col;
      let g = this.grounds.get(key);
      if (g === undefined) this.grounds.set(key, (g = this.groundAt(map, col, row)));
      return g;
    };
    const ground = groundAt(Math.floor(x / S), Math.floor(y / S));
    if (!ground) return 0;
    let room = far;
    for (let row = Math.floor((y - far * flat) / S); row * S <= y + far * flat; row++) {
      for (let col = Math.floor((x - far) / S); col * S <= x + far; col++) {
        const dx = Math.max(col * S - x, 0, x - (col + 1) * S);
        const dy = Math.max(row * S - y, 0, y - (row + 1) * S) / flat;
        const away = Math.hypot(dx, dy);
        if (away < room && groundAt(col, row) !== ground) room = away;
      }
    }
    return room;
  },

  // how far out of puddle p art px x, y is: 0 in the middle, 1 at its edge, which wanders in and out
  outOf(p, x, y) {
    const dx = (x + 0.5 - p.x) / p.rx;
    const dy = (y + 0.5 - p.y) / p.ry;
    // (its edge is never further out than 1, and field() has no use for over 1.7)
    const away = Math.hypot(dx, dy);
    if (away >= 1.7) return away;
    const a = Math.atan2(dy, dx);
    const edge = 0.79 + 0.21 * (0.5 * Math.sin(2 * a + p.seed) + 0.3 * Math.sin(3 * a + p.seed * 2.3) + 0.2 * Math.sin(5 * a + p.seed * 3.1));
    return away / edge;
  },

  // when the ground at each px of the tile at col, row gets wet, 0 (the first drop) to 254. drops of all sizes land
  // anywhere and over each other, a few at first, and each soaks outwards. lows is lows()'s
  dropsOn(col, row, lows) {
    const S = SURFACE_ART;
    const { cell, count, small, big, soaks } = RAIN.drops;
    const at = new Float32Array(S * S).fill(1);
    const [left, top] = [col * S, row * S];
    const ragged = Float32Array.from(at, (_, i) => (surfaceHash(left + (i % S), top + Math.floor(i / S), 24) - 0.5) * 0.7);
    const reach = big + 1;
    for (let r = Math.floor((top - reach) / cell); r <= Math.floor((top + S + reach) / cell); r++) {
      for (let c = Math.floor((left - reach) / cell); c <= Math.floor((left + S + reach) / cell); c++) {
        for (let n = 0; n < count; n++) {
          const dice = (k) => surfaceHash(c, r, 100 + n * 4 + k);
          const x = (c + dice(0)) * cell - left;
          const y = (r + dice(1)) * cell - top;
          // mostly small
          const size = small + (big - small) * dice(2) ** 3;
          const lands = 0.92 * dice(3) ** 0.6;
          for (let j = Math.max(0, Math.ceil(y - size)); j <= Math.min(S - 1, y + size); j++) {
            for (let i = Math.max(0, Math.ceil(x - size)); i <= Math.min(S - 1, x + size); i++) {
              // flatter than it's wide, with a ragged edge
              const out = Math.sqrt((i - x) ** 2 + ((j - y) * 1.35) ** 2);
              const wet = lands + out * soaks;
              if (wet < at[j * S + i] && out + ragged[j * S + i] < size) at[j * S + i] = wet;
            }
          }
        }
      }
    }
    // low ground goes a bit sooner
    return Uint8Array.from(at, (t, i) => 254 * Math.max(0, Math.min(1, t + (lows[i] - 0.5) * 0.12)));
  },

  // the tile at col, row a px at a time, each 0 to 255: how late it dries (low), how far out of a puddle it is
  // (150 is its edge) and when a drop gets to it. sheen is how much its stone shines, less towards ground that
  // doesn't, so nothing stops at a tile's edge, and smooth how smooth the water on it lies. shore is whether there's
  // liquid on it or next to it. kept until the map changes
  field(map, col, row) {
    const key = row * 65536 + col;
    let f = this.fields.get(key);
    if (f) return f;
    const S = SURFACE_ART;
    const P = RAIN.pools;
    const pools = [];
    for (let r = Math.floor((row - 2) / P.rows); r <= Math.floor((row + 2) / P.rows); r++) {
      for (let c = Math.floor((col - 4) / P.cols); c <= Math.floor((col + 4) / P.cols); c++) {
        const p = this.poolIn(map, c, r);
        const near = (at, from, reach) => at * S < from + reach * 1.5 && (at + 1) * S > from - reach * 1.5;
        if (p && near(col, p.x, p.rx) && near(row, p.y, p.ry)) pools.push(p);
      }
    }
    const paved = (c, r) => {
      const type = map.get(c, r);
      return type?.puddles > 0.5 && !type.solid && !type.liquid;
    };
    const dull = [];
    const open = paved(col, row);
    if (open) for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) if (!paved(col + c, row + r)) dull.push([c, r]);
    const covered = map.objectsAt(col, row).some((obj) => OBJECT_TYPES[obj.type].dry); // objects.js
    const lows = this.lows(col, row);
    f = { low: new Uint8Array(S * S), puddle: new Uint8Array(S * S), drop: null, sheen: new Uint8Array(S * S), smooth: new Uint8Array(S * S), part: new Uint8Array(S * S), shore: false };
    for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) if (map.get(col + c, row + r)?.liquid) f.shore = true;
    const slab = RAIN.slabs[map.get(col, row)?.name];
    const road = this.isRoad(map, col, row);
    const decks = this.decksOf(map).filter((d) => d.x < (col + 1) * S && d.x + d.w > col * S && d.foot > row * S && d.foot - d.h < (row + 1) * S);
    const kerb = !road && this.isRoad(map, col, row + 1) ? S - RAIN.road.kerb : S;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        const ax = col * S + x;
        const ay = row * S + y;
        let out = 1.7;
        for (const p of pools) out = Math.min(out, this.outOf(p, ax, ay));
        f.puddle[i] = out * 150;
        // the last of the wet is round the puddles
        f.low[i] = 254 * Math.min(0.3 + 0.7 * lows[i], out * 0.45);
        if (!open || covered) continue;
        let sheen = 1;
        for (const [c, r] of dull) sheen = Math.min(sheen, Math.hypot(c && (c < 0 ? x : S - 1 - x), r && (r < 0 ? y : S - 1 - y)) / 10);
        // the water lies smooth where it's lowest, and covers what's rough
        const smooth = Math.max(0, Math.min(1, (0.55 - lows[i]) * 9));
        let rough = 1;
        const deck = decks.find((d) => ax >= d.x && ax < d.x + d.w && ay < d.foot && ay >= d.foot - d.h);
        if (deck) {
          const up = deck.foot - ay - 1;
          // its front and steps
          if (deck.steps || up < deck.height) continue;
          f.part[i] = 3;
          const [mx, my, rx, ry] = deck.matte ?? [0, 0, 1, 1];
          const { mirrors, wide, matte } = RAIN.boards;
          f.sheen[i] = 255 * (deck.matte && ((ax - deck.x - mx) / rx) ** 2 + ((up - my) / ry) ** 2 < 1 ? matte : lerp(...mirrors, surfaceHash(deck.x, Math.floor(up / wide), 28)));
          continue;
        }
        if (road) {
          f.part[i] = 2;
          rough = RAIN.road.mirrors * (0.25 + 0.75 * surfaceHash(ax >> 1, ay, 25));
        } else if (slab) {
          const [across, down, shift, gap] = slab;
          const sr = Math.floor((ay + gap) / down);
          const sx = ax + gap + (sr % 2 ? shift : 0);
          const sc = Math.floor(sx / across);
          const inGap = sx === sc * across || ay + gap === sr * down;
          rough = inGap ? RAIN.gap : 0.55 + 0.45 * surfaceHash(sc, sr, 26);
          if (surfaceHash(sc, sr, 27) < RAIN.tilted.some) f.part[i] = 1;
        }
        f.sheen[i] = y >= kerb ? 0 : 255 * sheen * (rough + (1 - rough) * smooth * 0.4);
        f.smooth[i] = 255 * sheen * smooth;
      }
    }
    this.fields.set(key, f);
    return f;
  },

  // field(), with when a drop gets to it, which takes as long as the rest of it
  dropped(map, col, row) {
    const f = this.field(map, col, row);
    f.drop ??= this.dropsOn(col, row, this.lows(col, row));
    return f;
  },

  // works out what's coming up, a little a frame: the ground in the box and round it, then how what stands there and
  // glows shows in it. gives back whether the box itself is done. in a hurry it's all of what shows in the box at once,
  // and no more: the whole map's froze the game for two seconds getting to the city
  warm(map, col0, row0, cw, ch) {
    const { hurry } = this;
    let until = hurry ? Infinity : performance.now() + RAIN.warm;
    this.hurry = false;
    const late = () => performance.now() > until;
    // the ground was worked out before a stage on it had loaded
    if (this.deckless && this.decksOf(map) && !this.deckless) this.forget();
    // the fields in the box and so far round it. false if there wasn't time
    const ground = (ahead, [c0, r0, wide, tall] = [col0, row0, cw, ch]) => {
      for (let r = r0 - ahead; r < r0 + tall + ahead; r++) {
        for (let c = c0 - ahead; c < c0 + wide + ahead; c++) {
          const f = this.fields.get(r * 65536 + c);
          // soaked ground has no use for drops yet
          if (f && (f.drop || hurry)) continue;
          if (late()) return false;
          if (hurry) this.field(map, c, r);
          else this.dropped(map, c, r);
        }
      }
      return true;
    };
    const box = [col0, row0, cw, ch].join();
    if (this.warmed !== box && !ground(0)) return false;
    let missing = false;
    const reach = Math.ceil(RAIN.neon.soft.reach / SURFACE_ART);
    const shows = (obj) => {
      const { width, height } = OBJECT_TYPES[obj.type]; // objects.js
      return obj.col < col0 + cw + 2 && obj.col + width > col0 - 2 && obj.row < row0 + ch + 2 && obj.row + height > row0 - reach;
    };
    const standing = this.warmedArt === map ? [] : map.standingObjects().filter((obj) => !hurry || shows(obj));
    const types = [...new Set(standing.map((obj) => obj.type))].map((name) => OBJECT_TYPES[name]);
    for (const [type, image] of types.flatMap((type) => [type.wetImage, type.image, type.closedImage].map((image) => [type, image]))) {
      const art = image && getArt(image, 'object', type.name); // art.js
      if (art && !artLoaded(art)) missing = true;
      // what's drawn first turns its own over
      else if (art && !hurry) {
        if (late()) return false;
        this.endsOf(art, type);
        if (image === type.wetImage) continue;
        // (kept once they're made)
        for (let frame = 0; frame < art.frames; frame++) {
          if (late()) return false;
          this.seen(art, frame, type);
        }
        const { w, h } = frameSize(art);
        if (type.floats) for (let frame = 0; frame < art.frames; frame++) upsideDown(art.img.canvas, frame * w, 0, w, h, MapColours.painted(art.img)); // surface.js, mapcolours.js
      }
    }
    if (!hurry) {
      if (this.warmed !== box && !ground(RAIN.ahead)) return true;
      this.warmed = box;
    }
    for (const type of types) {
      const glow = type.glowImage ? getArt(type.glowImage, 'object', type.name) : null;
      if (glow && !artLoaded(glow)) missing = true;
      else if (glow) {
        // (one will do to begin with)
        for (let frame = 0; frame < (hurry ? 1 : glow.frames); frame++) {
          for (const kind of ['soft', 'sharp']) {
            if (this.glows.get(glow)?.[kind][frame]) continue;
            if (late()) return true;
            this.glowDown(glow, frame, kind, type);
          }
        }
      }
    }
    if (hurry) return true;
    if (!missing) this.warmedArt = map;
    if (this.furthest !== box && !Graphics.far) {
      until = performance.now() + RAIN.idle;
      const { left, right, top, bottom } = gameCamera.nextView();
      const [c, r] = [Math.floor(left / TILE), Math.floor(top / TILE)];
      if (ground(2, [c, r, Math.ceil(right / TILE) - c, Math.ceil(bottom / TILE) - r])) this.furthest = box;
    }
    return true;
  },

  // works out this.water and the plates for the box. only what's come into it when it's moved, and as it gets wetter
  // or drier a few rows of tiles at a time, and so does what isn't in view yet when
  // the box is a new size (toFill)
  settle(map, col0, row0, cw, ch, view = null) {
    // the tiles can change under it in the editor
    if (Editor.active && frameCount % 30 === 0) this.recheck(map);
    const step = (v) => Math.ceil(v * 80) / 80;
    const look = [...[this.spots, this.damp, this.pool].map(step), 1 - Math.round(this.night * 8) / 8];
    const key = look.join();
    // the liquids drawn just before (surface.js), which don't get any wetter
    const liquid = Surface.showing ? Surface.water : null;
    const S = SURFACE_ART;
    const { w, h } = this;
    const [dx, dy] = this.box ? [col0 - this.box[0], row0 - this.box[1]] : [0, 0];
    // boxes of tiles to do: from col, row to col, row
    const todo = [];
    // the last box, if all of it's as wet as it's going to be
    const keep = this.box && this.key === key && !this.toFill.length && this.rowLook.every((was) => was === key) ? [...this.box, this.rowWide, this.rowLook.length] : null;
    const before = { plates: this.plates, water: this.water, mirrors: this.mirrors, box: this.box };
    if (this.plates?.damp.width !== w || this.plates.damp.height !== h || !this.key || Math.abs(dx) >= cw || Math.abs(dy) >= ch) {
      if (this.plates?.damp.width !== w || this.plates.damp.height !== h) {
        this.plates = Object.fromEntries(['damp', 'heaven', 'shine', 'part0', 'part1', 'part2', 'part3', 'rims'].map((name) => [name, new RainPlate(w, h, name !== 'damp' && name !== 'rims')]));
        this.dampImage = this.plates.damp.image;
        this.water = new Uint8Array(w * h);
        this.mirrors = new Uint8Array(w * h);
      }
      // the first spots come in a few rows at a time, as they're hardly there yet
      const dry = !this.damp && this.spots < 0.1;
      if (dry) this.has = [false, false, false, false];
      if (dry) for (const px of [this.water, this.mirrors, ...Object.values(this.plates).map((p) => p.px)]) px.fill(0);
      this.rowLook = Array(ch).fill(dry ? '' : key);
      this.toFill = [];
      if (!dry) {
        // what was in the last box is still right, if it was as wet
        const kept = keep && this.carryOver(before, col0, row0) ? keep : null;
        if (!kept) for (const px of [this.water, this.mirrors, ...Object.values(this.plates).map((p) => p.px)]) px.fill(0);
        for (let r = row0; r < row0 + ch; r += 4) {
          for (let c = col0; c < col0 + cw; c += 4) {
            const [right, bottom] = [Math.min(c + 4, col0 + cw), Math.min(r + 4, row0 + ch)];
            if (!kept || c < kept[0] || r < kept[1] || right > kept[0] + kept[2] || bottom > kept[1] + kept[3]) this.toFill.push([c, r, right, bottom]);
          }
        }
        if (!kept) this.has = [false, false, false, false];
      }
    } else {
      if (dx || dy) {
        const by = (dy * w + dx) * S;
        for (const px of [this.water, this.mirrors, ...Object.values(this.plates).map((p) => p.px)]) {
          if (by > 0) px.copyWithin(0, by);
          else px.copyWithin(-by, 0);
        }
        this.rowLook = Array.from({ length: ch }, (_, r) => this.rowLook[r + dy] ?? key);
        if (dx) todo.push(dx > 0 ? [cw - dx, 0, cw, ch] : [0, 0, -dx, ch]);
        if (dy) todo.push(dy > 0 ? [0, ch - dy, cw, ch] : [0, 0, cw, -dy]);
      }
      if (liquid !== this.liquid) {
        for (let r = 0; r < ch; r++) for (let c = 0; c < cw; c++) if (this.field(map, col0 + c, row0 + r).shore) todo.push([c, r, c + 1, r + 1]);
      }
    }
    if (this.toFill.length) {
      // all that's in view, and a few of the nearest to it
      const v = view ?? { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
      const out = ([c, r, right, bottom]) => Math.max(0, v.left - right * TILE, c * TILE - v.right, v.top - bottom * TILE, r * TILE - v.bottom);
      this.toFill.sort((p, q) => out(p) - out(q));
      const some = Math.max(RAIN.blocks, this.toFill.filter((b) => out(b) < TILE).length);
      for (const [c, r, right, bottom] of this.toFill.splice(0, some)) {
        const box = [Math.max(0, c - col0), Math.max(0, r - row0), Math.min(cw, right - col0), Math.min(ch, bottom - row0)];
        if (box[0] < box[2] && box[1] < box[3]) todo.push(box);
      }
    }
    if (this.rowLook.some((was) => was !== key)) {
      let rows = Math.ceil(ch / RAIN.spread);
      for (let n = 0; n < ch && rows > 0; n++) {
        const r = (this.nextRow + n) % ch;
        if (this.rowLook[r] === key) continue;
        this.rowLook[r] = key;
        todo.push([0, r, cw, r + 1]);
        if (--rows === 0) this.nextRow = r + 1;
      }
    }
    this.key = key;
    this.rowWide = cw;
    this.box = [col0, row0];
    this.liquid = liquid;
    if (!todo.length) return;
    for (const box of todo) this.soakTiles(map, look, Boolean(liquid), ...box);
    if (this.pool) for (const box of todo) this.fillPuddles(...box);
    const rows = dx || dy ? [0, h] : [Math.max(0, Math.min(...todo.map((b) => b[1])) * S - 3), Math.min(h, Math.max(...todo.map((b) => b[3])) * S + 3)];
    for (const plate of Object.values(this.plates)) plate.changed(...rows);
    // (Surface.lightUp())
    if (this.pool) this.glowFor = null;
  },

  // the plates' px that are in both the last box (before) and the new one from col0, row0, onto the new ones
  carryOver({ plates, water, mirrors, box }, col0, row0) {
    if (!plates || plates === this.plates) return false;
    const S = SURFACE_ART;
    const [wide, tall] = [plates.damp.width, plates.damp.height];
    const [dx, dy] = [(box[0] - col0) * S, (box[1] - row0) * S];
    const [x0, x1] = [Math.max(0, -dx), Math.min(wide, this.w - dx)];
    if (x1 <= x0) return false;
    const pairs = [[water, this.water], [mirrors, this.mirrors], ...Object.keys(plates).map((name) => [plates[name].px, this.plates[name].px])];
    for (let y = Math.max(0, -dy); y < Math.min(tall, this.h - dy); y++) {
      for (const [from, to] of pairs) to.set(from.subarray(y * wide + x0, y * wide + x1), (y + dy) * this.w + x0 + dx);
    }
    return true;
  },

  // how wet the box's tiles from c0, r0 to c1, r1 are, and how much shows in them, apart from in puddles
  soakTiles(map, [spots, damp, pool, day], liquid, c0, r0, c1, r1) {
    const S = SURFACE_ART;
    const { w, water, mirrors, plates } = this;
    const [ground, heaven, shine, rims] = [plates.damp.px, plates.heaven.px, plates.shine.px, plates.rims.px];
    const parts = [plates.part0.px, plates.part1.px, plates.part2.px, plates.part3.px];
    const [soaked, wet, drying] = [RAIN.soaked, RAIN.wet, RAIN.drying].map(packColour);
    // it fills from the middle out
    const filled = pool > 0 ? 150 * Math.sqrt(pool) : 0;
    const G = RAIN.gloss;
    // the last of the wet is round where the puddles were
    const wetTo = damp >= 1 ? 256 : damp * 200;
    const spotted = spots * 256;
    const [thing, sky] = [RAIN.things, RAIN.heaven.map((v) => v * (1 - RAIN.heavenDay * day))];
    for (let r = r0; r < r1; r++) {
      for (let c = c0; c < c1; c++) {
        const col = this.box[0] + c;
        const row = this.box[1] + r;
        // nothing there to get wet, just the sky behind the map (backgrounds.js)
        const bare = !map.get(col, row);
        const f = spots > 0 ? this.dropped(map, col, row) : this.field(map, col, row);
        for (let y = 0; y < S; y++) {
          let i = (r * S + y) * w + c * S;
          for (let j = y * S; j < y * S + S; j++, i++) {
            water[i] = mirrors[i] = ground[i] = rims[i] = heaven[i] = shine[i] = parts[0][i] = parts[1][i] = parts[2][i] = parts[3][i] = 0;
            if (bare) continue;
            if (liquid && f.shore && Surface.under(col * S + (j % S), row * S + y)) continue;
            const isWet = f.low[j] < wetTo || (spots > 0 && f.drop[j] < spotted);
            if (isWet) ground[i] = filled && f.puddle[j] < filled + 14 + f.low[j] / 12 ? soaked : wet;
            // drying out, or a drop just starting to soak in
            else if ((damp > 0 && f.low[j] < wetTo + 14) || (spots > 0 && f.drop[j] < spotted + 22)) ground[i] = drying;
            if (f.puddle[j] < filled) {
              water[i] = 1;
              mirrors[i] = 255;
              shine[i] = G.puddle * 255;
              continue;
            }
            // a few spots don't shine, it takes water lying all over it
            const sheen = f.low[j] < wetTo ? f.sheen[j] : f.sheen[j] * spots;
            if (!isWet || !sheen) continue;
            const smooth = Math.max(1, f.smooth[j]);
            mirrors[i] = smooth;
            shine[i] = sheen * G.stone;
            heaven[i] = Math.round((sky[0] + ((sky[1] - sky[0]) * smooth) / 255) * sheen);
            parts[f.part[j]][i] = Math.round((thing[0] + ((thing[1] - thing[0]) * smooth) / 255) * sheen);
            this.has[f.part[j]] = true;
          }
        }
      }
    }
  },

  // how clearly things show in the puddles in those tiles: clearer towards the middle, so they fade out at the edge.
  // and their rims: the far side has the ground's edge over it, and the near side catches the light. a few px round
  // the tiles as well, as their puddles' edges have changed too
  fillPuddles(c0, r0, c1, r1) {
    const S = SURFACE_ART;
    const { w, h, water, plates } = this;
    const { shade, light } = this.palette(PUDDLE);
    const thin = (packed, alpha) => ((packed & 0xffffff) | (alpha << 24)) >>> 0;
    const [far, near] = [thin(shade, 110), thin(light, 55)];
    const clear = RAIN.clear.map((c) => Math.round(c * 255));
    const [heaven, rims] = [plates.heaven.px, plates.rims.px];
    const parts = [plates.part0.px, plates.part1.px, plates.part2.px];
    const x1 = Math.min(w, c1 * S + 5);
    for (let y = Math.max(0, r0 * S - 3); y < Math.min(h, r1 * S + 3); y++) {
      for (let x = Math.max(0, c0 * S - 5), i = y * w + x; x < x1; x++, i++) {
        rims[i] = 0;
        if (!water[i]) continue;
        // (past the box's edge is as good as water)
        const inside = (across, down) => (x < across || water[i - across]) && (x + across >= w || water[i + across]) && (y < down || water[i - down * w]) && (y + down >= h || water[i + down * w]);
        const v = clear[inside(5, 3) ? 2 : inside(2, 1) ? 1 : 0];
        heaven[i] = v;
        // a puddle in the road is as low as it is, and any other lies flat, whatever slab it's on
        const road = this.isWetRoad(x, y);
        parts[0][i] = road ? 0 : v;
        parts[2][i] = road ? v : 0;
        this.has[road ? 2 : 0] = true;
        if (y > 0 && !water[i - w]) rims[i] = far;
        else if (y < h - 1 && !water[i + w]) rims[i] = near;
      }
    }
  },

  // is px x, y of the box on a road? (field()'s part)
  isWetRoad(x, y) {
    const S = SURFACE_ART;
    return this.fields.get((this.box[1] + Math.floor(y / S)) * 65536 + this.box[0] + Math.floor(x / S)).part[(y % S) * S + (x % S)] === 2;
  },

  // ---------- Surface's, for puddles ----------

  liquidAt(lx, ly) {
    return this.water[ly * this.w + lx] ? PUDDLE : null;
  },

  eachWet(each) {
    for (let i = 0; i < this.water.length; i++) if (this.water[i]) each(i, PUDDLE);
  },

  // the last light map, and how much daylight there is to wash out what's reflected
  light(map) {
    const f = Lighting.frame;
    this.frame = f?.map === map && f.lights ? f : null;
    if (this.frame) this.daylight = Math.max(...f.ambient.map((c, i) => c + (f.sky.sun?.[i] ?? 0)));
  },

  // the context of one of the pictures it's put together on, cleared, the size of the box or w x h
  sheet(name, w = this.w, h = this.h) {
    const { canvas, ctx } = (this.sheets[name] ??= this.gpu ? GLCanvas.sheet() : lightCanvas()); // glcanvas.js, lighting.js
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, w, h);
    return ctx;
  },

  // one of the plates, to draw
  plate(name) {
    return this.plates[name].picture(Boolean(this.gpu));
  },

  // Surface's, but as the ground sees them (seen()), with how far up off it they're stood, and stages
  standing(map) {
    const decks = this.decksOf(map);
    const near = (d) => d.foot > this.oy - this.mirroring.longest && d.foot - d.h < this.oy + this.h;
    const stages = decks.filter(near).map(({ obj, type, art }) => ({ x: (obj.col + type.width / 2) * TILE, y: (obj.row + type.height) * TILE, w: frameSize(art).w * ART_SCALE + 4, art, type }));
    return [...Surface.standing.call(this, map), ...stages].map((t) => {
      const ends = t.type && !t.flip && this.endsOf(t.art, t.type);
      if (!ends) return { ...t, foot: t.y, ...this.upAt(map, t.x, t.y) };
      const hangs = ends.blank > RAIN.hangs;
      const foot = hangs ? t.y : t.y - ends.blank * ART_SCALE;
      const up = t.type.raised ? { up: 0, deck: null } : this.upAt(map, t.x, foot);
      // (a tree is the one of its sheet's it is, but still)
      const seen = this.seen(t.art, t.type.tree && t.obj ? tileHash(t.obj.col, t.obj.row) % t.art.frames : artFrame(t.art, millis() / 1000), t.type); // tiles.js, art.js
      if (!seen) return { ...t, ...up, foot, y: foot, h: Math.max(8, t.h - 4 - (ends.top + (hangs ? 0 : ends.blank)) * ART_SCALE - (t.type.shadowDepth ?? 0)) };
      const { canvas, early } = seen;
      const y = foot - early * ART_SCALE;
      const draw = () => drawingContext.drawImage(canvas, onArtGrid(t.x - canvas.width), y - canvas.height * ART_SCALE, canvas.width * ART_SCALE, canvas.height * ART_SCALE);
      return { ...t, ...up, foot, y, h: canvas.height * ART_SCALE, draw };
    });
  },

  // the map's stages and the steps up to them (raised in objects.js), the last on top first, art px
  decksOf(map) {
    const { objects } = map;
    if (!objects) return [];
    const kept = this.decksKept;
    if (kept?.objects === objects && kept.length === objects.length) return kept.list;
    const list = objects.filter((obj) => OBJECT_TYPES[obj.type]?.raised).reverse().map((obj) => {
      const type = OBJECT_TYPES[obj.type]; // objects.js
      const art = getArt(type.image, 'object', type.name);
      if (!artLoaded(art)) return null;
      const { w, h } = frameSize(art);
      const { top, blank } = this.endsOf(art, type);
      return { ...type.raised, obj, type, art, w, h: h - top - blank, x: (obj.col + type.width / 2) * SURFACE_ART - w / 2, foot: (obj.row + type.height) * SURFACE_ART - blank };
    });
    this.deckless = list.includes(null);
    if (this.deckless) return [];
    this.decksKept = { objects, length: objects.length, list };
    return list;
  },

  // how far up off the ground feet at x, y are, art px, the stage they're on, if it isn't its steps, and how clear they
  // are in the ground: less and less going up the steps, as it's too rough to mirror what's far over it
  upAt(map, x, y) {
    const [ax, ay] = [x / ART_SCALE, y / ART_SCALE];
    const d = this.decksOf(map).find((d) => ax >= d.x && ax <= d.x + d.w && ay <= d.foot && ay >= d.foot - d.h);
    if (!d) return { up: 0, deck: null, clear: 1 };
    const climbed = (d.foot - ay) / d.h;
    if (d.steps) return { up: Math.round(d.height * climbed), deck: null, clear: 1 - climbed };
    return d.foot - ay >= d.height ? { up: d.height, deck: d, clear: 1 } : { up: 0, deck: null, clear: 1 };
  },

  // how much of an object's picture is its front, art px: { high, deep }, with gable for how much higher it is in the
  // middle. on is whether there's anything over it but its top. null is all of it
  shapeOf(type) {
    if (type.front) return { high: type.front[0], deep: type.front[1], on: true };
    if (type.raised) return { high: type.raised.height, on: false };
    // a building, up to its roof
    if (type.shadow === 'box' && type.shadowHeight) return { high: type.shadowHeight / ART_SCALE, gable: type.gable / ART_SCALE, on: false };
    return null;
  },

  // a frame of a picture the way the ground under it sees it, still the right way up: each bit of its front as high as it
  // is over where that stands, and what's on top of it further back, partly behind it. { canvas, early (how many rows
  // over its lowest px the canvas's bottom is mirrored at) }, or null if that's just the picture. base is the object's
  // picture, if this is its glow
  seen(art, frame, type, base = art) {
    const ends = this.endsOf(base, type);
    const shape = this.shapeOf(type);
    const wet = type.wetImage && base === art ? getArt(type.wetImage, 'object', type.name) : null; // art.js
    if (!ends || !artLoaded(art) || !(shape || ends.feet || artLoaded(wet))) return null;
    const { canvas: sheet } = (artLoaded(wet) ? wet : art).img;
    if (!this.seenKept.has(sheet)) this.seenKept.set(sheet, []);
    const kept = this.seenKept.get(sheet);
    if (kept[frame]) return kept[frame];
    const { w, h } = frameSize(art);
    const line = h - 1 - ends.blank;
    const canvas = document.createElement('canvas');
    // it never changes (glcanvas.js)
    canvas.stamp = 0;
    if (artLoaded(wet)) {
      const { top } = this.endsOf(wet, type);
      const tall = frameSize(wet).h - top;
      Object.assign(canvas, { width: w, height: tall });
      const c = canvas.getContext('2d');
      c.setTransform(1, 0, 0, -1, 0, tall);
      c.drawImage(sheet, frame * w, top, w, tall, 0, 0, w, tall);
      return (kept[frame] = { canvas, early: line + 1 - top });
    }
    // off a copy, or the browser moves the picture itself off the graphics card
    const copy = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
    copy.drawImage(MapColours.painted(art.img), -frame * w, 0); // mapcolours.js
    const px = new Uint32Array(copy.getImageData(0, 0, w, h).data.buffer);
    const turn = ends.feet ?? Array(w).fill(line);
    const early = line - Math.min(line, ...turn.filter((y) => y >= 0));
    const image = new ImageData(w, early + line + 1);
    const out = new Uint32Array(image.data.buffer);
    // what's on top first, as the front hides it
    for (const front of [false, true]) {
      for (let x = 0; x < w; x++) {
        const high = shape ? shape.high + (shape.gable ?? 0) * (1 - Math.abs((x + 0.5) / w - 0.5) * 2) : Infinity;
        for (let y = line; y >= 0; y--) {
          const v = px[y * w + x];
          if (v >>> 24 < 128 || turn[x] - y < high !== front || !(front || shape.on)) continue;
          // how far under its lowest px it shows
          const down = front ? 2 * turn[x] - y - line : 2 * (type.round ? line : turn[x]) - shape.deep - y - line;
          const at = line - down;
          if (at >= 0 && at < image.height) out[at * w + x] = v;
        }
      }
    }
    // without the empty rows over it, as there's only so much room for them all (pictures() in surface.js)
    const spare = Math.max(0, Math.floor(out.findIndex((v) => v) / w));
    Object.assign(canvas, { width: w, height: image.height - spare });
    canvas.getContext('2d').putImageData(image, 0, -spare);
    return (kept[frame] = { canvas, early });
  },

  // how many empty rows there are over and under an object's picture, and its feet (feetOf()), or null till it's loaded
  endsOf(art, type) {
    if (!artLoaded(art)) return null;
    let ends = this.ends.get(art);
    if (!ends) {
      const { w, h } = frameSize(art);
      // from its file, as reading a canvas back waits for the graphics card (mapcolours.js)
      const px = new Uint32Array(copyCanvas(art.img.file ?? art.img.canvas).getContext('2d').getImageData(0, 0, w, h).data.buffer);
      const solid = (v) => v >>> 24 > 127;
      const first = px.findIndex(solid);
      ends = first < 0 ? { top: 0, blank: 0 } : { top: Math.floor(first / w), blank: h - 1 - Math.floor(px.findLastIndex(solid) / w) };
      if (first >= 0) ends.feet = this.feetOf((x, y) => solid(px[y * w + x]), w, h, type);
      this.ends.set(art, ends);
    }
    return ends;
  },

  // the row each column of an object's picture is mirrored at: where it stands (touching() in groundshade.js), and
  // where what's next to it does if it's held up. null if that's all much the same row
  feetOf(solid, w, h, type) {
    const lowest = Array.from({ length: w }, (_, x) => {
      let y = h - 1;
      while (y >= 0 && !solid(x, y)) y--;
      return y;
    });
    const deep = Math.max(2, Math.round(baseDepth(type) / ART_SCALE));
    const on = touching(lowest, deep, type.feet);
    if (type.shadow === 'box' || Math.max(...lowest) - Math.min(...lowest.filter((_, x) => on[x])) < 3) return null;
    const beside = (x, by) => {
      while (x >= 0 && x < w && !on[x]) x += by;
      return lowest[x] ?? -1;
    };
    return lowest.map((_, x) => Math.max(beside(x, -1), beside(x, 1)));
  },

  // Surface's, in ground that's at two heights, onto c
  mirror(map, now, c) {
    const { lower } = RAIN.road;
    const things = this.overLiquid(this.standing(map));
    if (!things.length) return;
    const tile = (v) => Math.floor(v / SURFACE_ART);
    const roads = new Map();
    const isRoad = (col, row) => {
      const key = row * 65536 + col;
      if (!roads.has(key)) roads.set(key, this.isRoad(map, col, row));
      return roads.get(key);
    };
    for (const t of things) {
      t.low = isRoad(Math.floor(t.x / TILE), Math.floor((t.y - 1) / TILE));
      // up some steps it's mirrored twice that much further down in the ground
      t.wet = t.up ? [0, t.long] : [Math.max(0, t.wet[0] - lower), t.wet[1] + lower];
      // which of the two it reaches
      t.over = [false, false];
      for (let row = tile(t.ay); row <= tile(t.ay + t.long + lower + t.up * 2); row++) {
        for (let col = tile(t.ax - t.half); col <= tile(t.ax + t.half); col++) t.over[isRoad(col, row) ? 1 : 0] = true;
      }
    }
    this.pictures(things, !this.gpu);
    // from the back to the front, as the ones in front hide the others
    things.sort((a, b) => a.foot + a.up * ART_SCALE - b.foot - b.up * ART_SCALE);
    const atlas = this.gpu ? this.faded(things) : this.mirrorAtlas.canvas;
    const solid = this.gpu ? this.mirrorAtlas.canvas : null;
    const high = this.sheet('high');
    this.layDown(high, atlas, things.filter((t) => t.over[0] && !t.deck), now, (t) => (t.low ? -lower : 0) + t.up * 2, solid);
    const low = this.sheet('low');
    if (this.has[2]) this.layDown(low, atlas, things.filter((t) => t.over[1] && !t.deck), now, (t) => (t.low ? 0 : lower) + t.up * 2, solid);
    const deck = this.sheet('deck');
    if (this.has[3]) this.layDown(deck, atlas, things.filter((t) => t.deck), now, undefined, solid);
    this.inParts(c, high.canvas, low.canvas, deck.canvas);
  },

  // the atlas on the graphics card, where fading everything in it is one go
  faded(things) {
    const atlas = this.mirrorAtlas.canvas;
    atlas.stamp = (atlas.stamp ?? 0) + 1;
    const c = this.sheet('atlas', atlas.width, atlas.height);
    const rows = Math.max(1, this.atlasRows);
    c.drawImage(atlas, 0, 0, atlas.width, rows, 0, 0, atlas.width, rows);
    for (const t of things) {
      if (!t.slot) continue;
      c.save();
      c.beginPath();
      c.rect(t.slot.x, t.slot.y, t.sw, t.sh);
      c.clip();
      this.fade(c, t);
      c.restore();
    }
    return c.canvas;
  },

  // adds what's mirrored as it shows in the ground to c: high in the paving, a bit off in its tilted slabs, and low in
  // the roads, and on stages what's up there
  inParts(c, high, low, deck = high) {
    this.has.forEach((any, part) => {
      if (!any) return;
      const p = this.sheet('part');
      p.drawImage([high, high, low, deck][part], ...(part === 1 ? RAIN.tilted.by : [0, 0]));
      p.globalCompositeOperation = 'destination-in';
      p.drawImage(this.plate(`part${part}`), 0, 0);
      c.drawImage(p.canvas, 0, 0);
    });
  },

  // ---------- drawing ----------

  // on the ground, under everything that's on it (sketch.js), in world positions
  // wide is what's nearly in view as well (Camera.wideView())
  draw(map, view, wide = view) {
    this.drawn = null;
    this.showing = this.waiting = false;
    if (!(this.spots || this.damp || this.pool) || !PLACES[placeOf(map)].weather) {
      this.stage = 0;
      return;
    }
    const ctx = drawingContext;
    const col0 = Math.floor(wide.left / TILE);
    const row0 = Math.floor(wide.top / TILE);
    // (the same wherever the view is, and in twos so zooming doesn't start it all again for each tile)
    const [cw, ch] = [wide.right - wide.left, wide.bottom - wide.top].map((v) => Math.ceil((v / TILE + 1) / 2) * 2);
    if (cw * ch <= RAIN.maxTiles) {
      // the first spots wait for it
      this.waiting = !this.warm(map, col0, row0, cw, ch) && !this.damp;
      if (this.waiting) return;
    }
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (cw * ch > RAIN.maxTiles) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = Math.max(this.spots, this.damp);
      ctx.fillStyle = `rgb(${RAIN.wet})`;
      ctx.beginPath();
      ctx.rect(view.left, view.top, view.right - view.left, view.bottom - view.top);
      map.eachTileWith('liquid', col0, col0 + cw - 1, row0, row0 + ch - 1, (col, row) => ctx.rect(col * TILE, row * TILE, TILE, TILE));
      for (let row = row0; row < row0 + ch; row++) for (let col = col0; col < col0 + cw; col++) if (!map.get(col, row)) ctx.rect(col * TILE, row * TILE, TILE, TILE);
      ctx.fill('evenodd');
      ctx.restore();
      return;
    }
    const lay = ([picture, x, y]) => ctx.drawImage(picture, x, y, this.w, this.h, this.ox * ART_SCALE, this.oy * ART_SCALE, this.w * ART_SCALE, this.h * ART_SCALE);
    // not every frame on a slow computer (graphics.js), unless the box has moved
    const moved = this.ox !== col0 * SURFACE_ART || this.oy !== row0 * SURFACE_ART || this.w !== cw * SURFACE_ART || this.h !== ch * SURFACE_ART;
    const gpu = Lighting.off ? false : LIGHTING.gpu && GLCanvas.on(); // glcanvas.js
    const wiped = gpu !== this.gpu || (gpu && this.grown !== GLCanvas.grown);
    if (gpu !== this.gpu) this.sheets = {};
    this.gpu = gpu;
    if (moved || wiped || !this.key || this.stage < 3 || frameCount - this.painted >= Graphics.now.waterEvery || frameCount < this.painted) this.paint(map, view, col0, row0, cw, ch, moved || wiped);
    const { damp, over, shone, top } = this.layers;
    ctx.globalCompositeOperation = 'multiply';
    lay(damp);
    ctx.globalCompositeOperation = 'source-over';
    if (over) lay(over);
    if (shone) {
      // brightens the ground's own texture, so slabs catch the light and the gaps between them stay dark
      ctx.globalCompositeOperation = 'color-dodge';
      lay(shone);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = RAIN.gloss.lift;
      lay(shone);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    if (top) lay(top);
    ctx.restore();
    this.drawn = map;
    this.showing = true;
  },

  // makes the pictures draw() lays on the ground (layers), for the box cw x ch tiles from col0, row0: the wet ground
  // itself (damp), the sky and what's mirrored over it (over), what glows (shone) and what's on the puddles (top).
  // each is [canvas, x, y], or null with nothing on it. moved is whether it's for somewhere else than last time
  paint(map, view, col0, row0, cw, ch, moved = true) {
    this.painted = frameCount;
    this.repainted = true;
    this.w = cw * SURFACE_ART;
    this.h = ch * SURFACE_ART;
    this.ox = col0 * SURFACE_ART;
    this.oy = row0 * SURFACE_ART;
    const was = this.plates?.damp.stamp;
    this.settle(map, col0, row0, cw, ch, view);
    // starting off it's the wet ground, then the sky and glows in it, then what's mirrored, a frame each, as all at
    // once was a stutter
    this.stage = Math.min(3, this.stage + 1);
    const now = millis() / 1000;
    this.light(map);
    this.mirrored = [];
    this.gleamOn = null;
    // on a slow computer without a graphics card only the puddles' rings are kept up with, and the sky and the
    // glows, which hardly move, are done now and then
    const again = this.stage === 3 && Graphics.now.plain && !this.gpu && !moved && this.layers && this.plates.damp.stamp === was && frameCount - this.redone < RAIN.slow && frameCount >= this.redone;
    if (!again && this.stage > 1) {
      this.redone = frameCount;
      const c = this.sheet('over');
      this.heavens(c, view, now);
      this.skyOver(c, map);
      // everyone's drawn again for it, so not on a slow computer
      if (this.stage > 2 && !Graphics.now.plain) this.mirror(map, now, c);
      // over what's mirrored, as light
      this.shone = this.sheens(map);
    }
    const names = { damp: this.plates.damp };
    if (this.stage > 1) names.over = this.sheets.over.canvas;
    else this.shone = null;
    if (this.shone) names.shone = this.shone;
    if (this.pool) {
      // only the few px with anything on them, by where they are (Surface.put() and gleam())
      this.pixels = {};
      this.stars(view, now);
      for (const s of this.splashes) this.ring(s, now - s.born);
      const top = this.sheet('top');
      top.drawImage(this.plate('rims'), 0, 0);
      for (const i in this.pixels) {
        const v = this.pixels[i];
        top.fillStyle = `rgb(${v & 255}, ${(v >> 8) & 255}, ${(v >> 16) & 255})`;
        top.fillRect(i % this.w, Math.floor(i / this.w), 1, 1);
      }
      names.top = top.canvas;
    }
    this.layers = {};
    if (!this.gpu) {
      for (const name in names) this.layers[name] = [names[name] instanceof RainPlate ? this.plate(name) : names[name], 0, 0];
      return;
    }
    const sheets = Object.keys(names).map((name) => {
      if (!(names[name] instanceof RainPlate)) return names[name];
      const c = this.sheet(name);
      c.drawImage(this.plate(name), 0, 0);
      return c.canvas;
    });
    const canvas = GLCanvas.present(sheets, this.w, this.h, 'rain');
    Object.keys(names).forEach((name, i) => (this.layers[name] = [canvas, GLCanvas.places.rain.x, i * this.h]));
    this.grown = GLCanvas.grown;
  },

  // the neon and the lamps' soft sheen on the wet ground under them, or null by day
  sheens(map) {
    const f = this.frame;
    const { night, day } = SURFACE_LIGHT.reflect;
    const washed = f ? Math.min(1, night - day * this.daylight) : 0;
    if (washed <= 0.05) return null;
    const { w, h } = this;
    // the sharp ones in the paving and in the roads
    const [c, ...sharp] = ['soft', 'sharpHigh', 'sharpLow'].map((name) => this.sheet(name));
    for (const each of [c, ...sharp]) each.globalCompositeOperation = 'lighter';
    this.neon(c, sharp, map, f, washed);
    const S = RAIN.sheen;
    for (const l of f.lights) {
      const up = Math.round((l.up ?? l.z) / ART_SCALE);
      const most = Math.max(...l.rgb);
      // down in the water of something, where the ground can't see it (a car's headlights have its front)
      if (OBJECT_TYPES[l.owner?.type]?.wetImage && !OBJECT_TYPES[l.owner.type].front) continue;
      const x = Math.round(l.x / ART_SCALE) - this.ox;
      const foot = Math.round(l.y / ART_SCALE) - this.oy;
      // up on a stage it stops at the edge
      const { deck } = this.upAt(map, l.x, l.y);
      const long = up + S.tail;
      const ends = deck ? Math.min(long, deck.foot - deck.height - this.oy - foot) : long;
      const strength = Math.min(1, most) * washed * (1 - up / S.highest);
      if (l.window || strength < 0.08 || x < -S.wide || x > w + S.wide || foot > h || foot + long < 0) continue;
      const rgb = l.rgb.map((v) => Math.round((v / most) * 255));
      // strongest about where the lamp itself is mirrored
      const fade = c.createLinearGradient(0, foot, 0, foot + long);
      fade.addColorStop(0, `rgba(${rgb}, 0)`);
      fade.addColorStop((up * 0.8) / long, `rgba(${rgb}, ${(S.strength * strength).toFixed(3)})`);
      fade.addColorStop(1, `rgba(${rgb}, 0)`);
      c.fillStyle = fade;
      // softer towards its sides
      for (const wide of [S.wide, Math.round(S.wide * 0.65), Math.round(S.wide * 0.3)]) c.fillRect(x - (wide >> 1), foot, wide, ends);
    }
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(this.plate('shine'), 0, 0);
    c.globalCompositeOperation = 'lighter';
    this.inParts(c, ...sharp.map((s) => s.canvas));
    // on black, which brightens nothing, and never bright enough to lose the ground under it
    const shone = this.sheet('shone');
    shone.fillStyle = '#000';
    shone.fillRect(0, 0, w, h);
    shone.globalAlpha = RAIN.gloss.most;
    shone.drawImage(c.canvas, 0, 0);
    return shone.canvas;
  },

  // everything with glowing paint, lying in the ground under its foot as bright as its light is now
  neon(soft, [high, low], map, f, washed) {
    const lit = f.levels;
    const time = millis() / 1000;
    for (const obj of map.standingObjects()) {
      const type = OBJECT_TYPES[obj.type]; // objects.js
      const art = type.glowImage ? getArt(type.glowImage, 'object', type.name) : null; // art.js
      if (!artLoaded(art) || (type.closedImage && Routines.shut(obj))) continue; // routines.js
      const x = Math.round(((obj.col + type.width / 2) * TILE) / ART_SCALE) - this.ox;
      const foot = Math.round(((obj.row + type.height) * TILE) / ART_SCALE) - this.oy;
      const { w } = frameSize(art);
      if (x + w / 2 < 0 || x - w / 2 > this.w || foot > this.h || foot + RAIN.neon.soft.reach < 0) continue;
      const frame = objectTurn(obj)?.frame ?? artFrame(art, time); // lightkinds.js
      const base = getArt(type.image, 'object', type.name);
      const { blank } = this.endsOf(base, type) ?? { blank: 0 };
      const { early } = this.seen(art, frame, type, base) ?? { early: blank };
      const over = blank > RAIN.hangs ? 0 : blank + early;
      const onRoad = this.isRoad(map, Math.floor(obj.col + type.width / 2), obj.row + type.height - 1);
      const { lower } = RAIN.road;
      for (const [c, kind, drop] of [[soft, 'soft', 0], [high, 'sharp', onRoad ? -lower : 0], [low, 'sharp', onRoad ? 0 : lower]]) {
        const { smear, spread } = RAIN.neon[kind];
        c.globalAlpha = Math.min(1, washed * (lit.get(obj) ?? 1));
        const kept = this.glows.get(art)?.[kind];
        // new to the map, so warm() makes it in a moment
        if (!kept?.[frame]) this.warmedArt = null;
        const glow = kept?.[frame] ?? kept?.[0];
        if (glow) c.drawImage(glow, x - (w >> 1) - spread, foot - smear - over + drop);
      }
    }
    soft.globalAlpha = 1;
  },

  // a frame of an object's glowing picture upside down as the ground sees it (seen()), smeared, wavering more and
  // fading as it gets further from its foot
  glowDown(art, frame, kind, type) {
    let frames = this.glows.get(art);
    if (!frames) this.glows.set(art, (frames = { soft: [], sharp: [] }));
    if (frames[kind][frame]) return frames[kind][frame];
    const { smear, spread, reach } = RAIN.neon[kind];
    const strength = RAIN.neon[kind].strength * type.wetGlow;
    const base = getArt(type.image, 'object', type.name);
    const seen = this.seen(art, frame, type, base);
    const { w } = frameSize(art);
    const h = seen?.canvas.height ?? frameSize(art).h;
    // without its top, over its front
    const hidden = seen ? 0 : (this.endsOf(base, type)?.top ?? 0) + Math.round((type.shadowDepth ?? 0) / ART_SCALE);
    const long = Math.min(h, reach) + smear * 2;
    const canvas = Object.assign(document.createElement('canvas'), { width: w + spread * 2, height: long });
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.globalCompositeOperation = 'lighter';
    // two smears, one of the other, so it's a few dozen pictures and not hundreds
    const smeared = (picture, most, put, strong = 1) => {
      for (let k = -most; k <= most; k++) {
        c.globalAlpha = Math.min(1, (strong * (1 - Math.abs(k) / (most + 1))) / (most + 1));
        put(picture, k);
      }
    };
    smeared(seen?.canvas ?? art.img.canvas, smear, (picture, k) => {
      c.setTransform(1, 0, 0, -1, 0, h + smear + k);
      c.drawImage(picture, seen ? 0 : frame * w, hidden, w, h - hidden, spread, hidden, w, h - hidden);
    }, strength);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const tall = Object.assign(document.createElement('canvas'), { width: canvas.width, height: long });
    const richer = tall.getContext('2d');
    richer.imageSmoothingEnabled = false;
    // wet ground deepens the colours (not in Safari, which has no filter)
    richer.filter = 'saturate(1.4)';
    richer.drawImage(canvas, 0, 0);
    c.clearRect(0, 0, canvas.width, long);
    smeared(tall, spread, (picture, k) => c.drawImage(picture, k, 0));
    c.globalAlpha = 1;
    richer.filter = 'none';
    richer.clearRect(0, 0, canvas.width, long);
    richer.drawImage(canvas, 0, 0);
    c.clearRect(0, 0, canvas.width, long);
    // smeared first, then wavered, rows that go the same way together: every row smeared on its own took far longer
    const waver = (y) => Math.round(Math.sin(y * 0.8) * Math.sin(y * 0.23 + 1) * Math.min(1.4, y / 30));
    for (let y = 0, end; y < long; y = end) {
      for (end = y + 1; end < long && waver(end) === waver(y); ) end++;
      c.drawImage(tall, 0, y, canvas.width, end - y, waver(y), y, canvas.width, end - y);
    }
    c.globalCompositeOperation = 'destination-in';
    const fade = c.createLinearGradient(0, smear, 0, reach);
    fade.addColorStop(0, '#000');
    fade.addColorStop(0.4, 'rgba(0, 0, 0, 0.6)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = fade;
    c.fillRect(0, 0, canvas.width, long);
    canvas.stamp = 0;
    return (frames[kind][frame] = canvas);
  },

  // Surface's, and the sheens'. only worked out again once it's been painted again
  lightUp(ctx, f) {
    if (this.drawn !== f.map) return;
    // (the lighting's just gone from the graphics card to 2D canvases, or back)
    if (this.gpu !== Lighting.onGpu) return;
    const again = !this.repainted && this.glow;
    if (!again && this.pool) Surface.lightUp.call(this, ctx, f);
    this.repainted = false;
    this.drawn = null;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'lighter';
    const add = (picture) => ctx.drawImage(picture, this.ox * ART_SCALE, this.oy * ART_SCALE, this.w * ART_SCALE, this.h * ART_SCALE);
    if (again && this.pool) add(this.glow);
    if (this.shone) {
      ctx.globalAlpha = RAIN.gloss.light;
      add(this.shone);
    }
    ctx.restore();
  },

  // Surface.sky(), onto c
  skyOver(c, map) {
    const colour = this.skyColour(map);
    if (!colour) return;
    const { w, h } = this;
    // where things show, twice, as half a pink sky over grey ground is grey
    const where = this.sheet('part');
    this.has.forEach((any, part) => {
      if (any) for (let n = 0; n < 2; n++) where.drawImage(this.plate(`part${part}`), 0, 0);
    });
    const s = this.sheet('low');
    s.fillStyle = rgbText(colour.slice(0, 3)); // lighting.js
    s.fillRect(0, 0, w, h);
    s.globalCompositeOperation = 'destination-in';
    s.drawImage(where.canvas, 0, 0);
    c.globalAlpha = colour[3];
    c.drawImage(s.canvas, 0, 0);
    c.globalAlpha = 1;
  },

  // the sky in the puddles, onto c with nothing else on it yet. it's far off, so it comes along with you some of
  // the way as the puddles go by
  heavens(c, view, now) {
    const { w, h } = this;
    const o = this.overcast() || (this.rainFor ? 1 : 0);
    // in steps, as each colour of cloud is a picture that's kept
    const steps = (t) => Math.round(t * 8) / 8;
    const colour = ({ fine, rain, night }) => mixRgb(mixRgb(fine, rain, steps(o)), night, steps(this.night)).map(Math.round); // surface.js
    c.fillStyle = `rgb(${colour(RAIN.sky)})`;
    c.fillRect(0, 0, w, h);
    const left = Math.round((view.left / ART_SCALE) * RAIN.follows) - this.ox;
    const top = Math.round((view.top / ART_SCALE) * RAIN.follows) - this.oy;
    const clouds = atmosphereTexture('clouds', `#${colour(RAIN.clouds).map((v) => v.toString(16).padStart(2, '0')).join('')}`, 46, 8, 3); // atmosphere.js
    // it never changes, so it's only sent over once
    clouds.stamp ??= 0;
    c.globalAlpha = 0.9;
    const slid = Math.round(left - now * RAIN.drift) % clouds.width;
    for (let y = (top % clouds.height) - clouds.height; y < h; y += clouds.height) {
      for (let x = slid - clouds.width; x < w; x += clouds.width) c.drawImage(clouds, x, y);
    }
    const bow = this.rainbow();
    if (bow > 0) {
      // upside down, being a reflection, and as far off as you can see, so it keeps up with you
      const across = (view.right - view.left) / ART_SCALE;
      const down = (view.bottom - view.top) / ART_SCALE;
      c.globalAlpha = bow * 0.5;
      c.drawImage(this.bowPicture(Math.ceil(across), Math.ceil(down)), Math.round(view.left / ART_SCALE) - this.ox, Math.round(view.top / ART_SCALE) - this.oy);
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(this.plate('heaven'), 0, 0);
    c.globalCompositeOperation = 'source-over';
  },

  // the rainbow, for a screen that many art px across and down
  bowPicture(across, down) {
    if (this.bow?.width === across && this.bow.height === down) return this.bow;
    this.bow = Object.assign(document.createElement('canvas'), { width: across, height: down, stamp: 0 });
    const c = this.bow.getContext('2d');
    c.lineWidth = 6;
    RAIN.bands.forEach((colour, i) => {
      c.strokeStyle = colour;
      c.beginPath();
      c.ellipse(across / 2, down * 0.02, across * 0.42 - i * 5, down * 0.8 - i * 5, 0, 0, Math.PI);
      c.stroke();
    });
    return this.bow;
  },

  // how much of a rainbow there is, 0 to 1: once the rain's going off, with the sun up
  rainbow() {
    if (this.rainFor || !this.bowLeft || this.night > 0.3) return 0;
    return Math.min(1, (RAIN.rainbow - this.bowLeft) / 4, this.bowLeft / 12);
  },

  // a clear night's stars, still on the screen like the rest of the sky
  stars(view, now) {
    if (!this.pool || !this.frame || this.night < 0.7 || this.rainFor) return;
    const round = (v, n) => ((v % n) + n) % n;
    for (let i = 0; i < 160; i++) {
      const lx = round(Math.floor(surfaceHash(i, 1, 31) * this.w) + Math.round((view.left / ART_SCALE) * RAIN.follows) - this.ox, this.w);
      const ly = round(Math.floor(surfaceHash(i, 2, 31) * this.h) + Math.round((view.top / ART_SCALE) * RAIN.follows) - this.oy, this.h);
      if (!this.water[ly * this.w + lx]) continue;
      this.gleam(lx + this.ox, ly + this.oy, [214, 226, 255], 0.35 + 0.3 * Math.sin(now * 1.4 + i * 2.4), 0.6);
    }
  },
};
