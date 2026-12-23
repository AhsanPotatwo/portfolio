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
  // there's room for one puddle in each box of this many tiles, and one in `some` of them. art px across from
  // its middle, at least and at most (few are big), how flat it lies, and how far it keeps off everything else
  pools: { cols: 5, rows: 3, some: 0.8, size: [7, 38], flat: [0.36, 0.5], clear: 8 },
  // how clearly the sky and things show at a puddle's edge, a bit further in, and in the middle
  clear: [0.3, 0.52, 0.72],
  // how clearly they do in wet paving, rough and where the water lies smooth
  things: [0.3, 0.55],
  heaven: [0.08, 0.32],
  // no more tiles than this, zoomed right out they'd be specks
  maxTiles: 2600,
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

const Rain = {
  __proto__: Surface,
  // everything Surface keeps that it mustn't share
  canvas: null,
  image: null,
  pixels: null,
  palettes: new Map(),
  splashes: [],
  mirrored: [],
  glowed: [],
  mirrorAtlas: null,
  mirrorCanvas: null,
  mirrorMaskCanvas: null,
  maskFor: null,
  skyCanvas: null,
  frame: null,
  glow: null,
  glowFor: null,
  gleamOn: null,
  drawn: null,
  showing: false,
  // draw()'s pictures, and the frame they were made in
  layers: [],
  painted: 0,
  kinds: [PUDDLE],
  // still water, so what's in it hardly moves, and there's no missing any of it out
  mirroring: { ...SURFACE_MIRROR, strength: 0.8, gaps: 0, wobble: 0.5, most: 90, longest: 80, atlas: [1024, 1024] },
  // 1 where there's a puddle, for each px of the layer
  water: null,
  // how smooth the water on wet paving lies there, 1 to 255, or 0 where nothing shows in it
  mirrors: null,
  heavenMaskCanvas: null,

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
    return Math.min(1, w.weatherAmount / RAIN.full);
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
    };
  },

  clear() {
    this.spots = this.damp = this.pool = this.rainFor = this.bowLeft = 0;
    this.dryFor = 99;
    this.fresh = true;
    this.forget();
    this.splashes = [];
    this.showing = false;
  },

  // works out where the puddles are again
  forget() {
    this.fields.clear();
    this.pools.clear();
    this.key = null;
  },

  // ---------- the ground getting wet ----------

  update(dt, map, characters) {
    this.change(dt);
    const rain = this.falling(map);
    if (this.fresh && rain > 0.1) {
      this.damp = 1;
      this.pool = rain;
      this.rainFor = 99;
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
    if (this.damp < 1 && (rain > 0 || this.spots > 0)) this.spots += (dt / RAIN.soaks) * Math.max(0.4, rain);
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

  // how low the ground is at art px x, y, 0 (lowest) to 1. wider than it's tall, as it's seen from the front
  lowAt(x, y) {
    return 0.68 * this.bumps(x / 26, y / 15, 11) + 0.32 * this.bumps(x / 9, y / 6, 12);
  },

  bumps(x, y, seed) {
    const c = Math.floor(x);
    const r = Math.floor(y);
    const ease = (t) => t * t * (3 - 2 * t);
    const fx = ease(x - c);
    const top = surfaceHash(c, r, seed) + (surfaceHash(c + 1, r, seed) - surfaceHash(c, r, seed)) * fx;
    const under = surfaceHash(c, r + 1, seed) + (surfaceHash(c + 1, r + 1, seed) - surfaceHash(c, r + 1, seed)) * fx;
    return top + (under - top) * ease(y - r);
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
    const ground = this.groundAt(map, Math.floor(x / S), Math.floor(y / S));
    if (!ground) return 0;
    let room = far;
    for (let row = Math.floor((y - far * flat) / S); row * S <= y + far * flat; row++) {
      for (let col = Math.floor((x - far) / S); col * S <= x + far; col++) {
        const dx = Math.max(col * S - x, 0, x - (col + 1) * S);
        const dy = Math.max(row * S - y, 0, y - (row + 1) * S) / flat;
        const away = Math.hypot(dx, dy);
        if (away < room && this.groundAt(map, col, row) !== ground) room = away;
      }
    }
    return room;
  },

  // how far out of puddle p art px x, y is: 0 in the middle, 1 at its edge, which wanders in and out
  outOf(p, x, y) {
    const dx = (x + 0.5 - p.x) / p.rx;
    const dy = (y + 0.5 - p.y) / p.ry;
    const a = Math.atan2(dy, dx);
    const edge = 0.79 + 0.21 * (0.5 * Math.sin(2 * a + p.seed) + 0.3 * Math.sin(3 * a + p.seed * 2.3) + 0.2 * Math.sin(5 * a + p.seed * 3.1));
    return Math.hypot(dx, dy) / edge;
  },

  // the tile at col, row a px at a time, each 0 to 255: how late it dries (low), how far out of a puddle it is
  // (150 is its edge) and when a drop gets to it. sheen is how much its stone shines, less towards ground that
  // doesn't, so nothing stops at a tile's edge, and smooth how smooth the water on it lies. kept until the map changes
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
    if (paved(col, row)) for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) if (!paved(col + c, row + r)) dull.push([c, r]);
    f = { low: new Uint8Array(S * S), puddle: new Uint8Array(S * S), drop: new Uint8Array(S * S), sheen: new Uint8Array(S * S), smooth: new Uint8Array(S * S), part: new Uint8Array(S * S) };
    const slab = RAIN.slabs[map.get(col, row)?.name];
    const road = this.isRoad(map, col, row);
    const kerb = !road && this.isRoad(map, col, row + 1) ? S - RAIN.road.kerb : S;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = y * S + x;
        const ax = col * S + x;
        const ay = row * S + y;
        const out = Math.min(1.7, ...pools.map((p) => this.outOf(p, ax, ay)));
        f.puddle[i] = out * 150;
        // the last of the wet is round the puddles
        f.low[i] = 254 * Math.min(0.3 + 0.7 * this.lowAt(ax, ay), out * 0.45);
        // drops land one to a 6 x 4 px patch, and what's between them goes last
        const px = Math.floor(ax / 6);
        const py = Math.floor(ay / 4);
        const dx = ax - px * 6 - 1.5 - surfaceHash(px, py, 21) * 2;
        const dy = ay - py * 4 - 1 - surfaceHash(px, py, 22);
        f.drop[i] = 254 * (dx * dx + dy * dy * 2 < 3.5 ? surfaceHash(px, py, 23) * 0.8 : 0.6 + 0.4 * surfaceHash(ax >> 1, ay >> 1, 24));
        if (!paved(col, row)) continue;
        let sheen = 1;
        for (const [c, r] of dull) sheen = Math.min(sheen, Math.hypot(c && (c < 0 ? x : S - 1 - x), r && (r < 0 ? y : S - 1 - y)) / 10);
        // the water lies smooth where it's lowest, and covers what's rough
        const smooth = Math.max(0, Math.min(1, (0.55 - this.lowAt(ax, ay)) * 9));
        let rough = 1;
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

  // works out this.water and the picture of the wet ground for the box, again only when it's moved a tile or
  // it's got wetter or drier
  settle(map, col0, row0, cw, ch) {
    // the tiles can change under it in the editor
    if (Editor.active && frameCount % 30 === 0) {
      this.forget();
    }
    const step = (v) => Math.ceil(v * 80) / 80;
    const [spots, damp, pool] = [this.spots, this.damp, this.pool].map(step);
    const key = [col0, row0, cw, ch, spots, damp, pool].join();
    // the liquids drawn just before (surface.js), which don't get any wetter
    const liquid = Surface.showing ? Surface.water : null;
    if (this.key === key && this.liquid === liquid) return;
    this.key = key;
    this.liquid = liquid;
    const S = SURFACE_ART;
    const { w, h } = this;
    const water = new Uint8Array(w * h);
    const mirrors = new Uint8Array(w * h);
    const paving = new Uint8Array(w * h);
    const parts = new Uint8Array(w * h);
    if (this.dampCanvas?.width !== w || this.dampCanvas.height !== h) {
      this.dampCanvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
      this.dampImage = new ImageData(w, h);
    }
    const ground = new Uint32Array(this.dampImage.data.buffer);
    ground.fill(0);
    const [soaked, wet, drying] = [RAIN.soaked, RAIN.wet, RAIN.drying].map(packColour);
    // it fills from the middle out
    const filled = pool > 0 ? 150 * Math.sqrt(pool) : 0;
    const G = RAIN.gloss;
    const shine = new ImageData(w, h);
    const shines = new Uint32Array(shine.data.buffer);
    // the last of the wet is round where the puddles were
    const wetTo = damp >= 1 ? 256 : damp * 200;
    const spotted = spots * 256;
    for (let r = 0; r < ch; r++) {
      for (let c = 0; c < cw; c++) {
        const f = this.field(map, col0 + c, row0 + r);
        for (let y = 0; y < S; y++) {
          let i = (r * S + y) * w + c * S;
          for (let j = y * S; j < y * S + S; j++, i++) {
            if (liquid && Surface.under((col0 + c) * S + (j % S), (row0 + r) * S + y)) continue;
            const isWet = f.low[j] < wetTo || (spots > 0 && f.drop[j] < spotted);
            if (isWet) ground[i] = filled && f.puddle[j] < filled + 14 + f.low[j] / 12 ? soaked : wet;
            else if (damp > 0 && f.low[j] < wetTo + 14) ground[i] = drying;
            water[i] = f.puddle[j] < filled ? 1 : 0;
            if (!water[i] && !isWet) continue;
            paving[i] = f.sheen[j];
            // a puddle lies flat
            parts[i] = water[i] && f.part[j] === 1 ? 0 : f.part[j];
            mirrors[i] = water[i] ? 255 : f.sheen[j] && Math.max(1, f.smooth[j]);
            shines[i] = ((water[i] ? G.puddle * 255 : f.sheen[j] * G.stone) << 24) >>> 0;
          }
        }
      }
    }
    this.dampCanvas.getContext('2d').putImageData(this.dampImage, 0, 0);
    this.shineCanvas = this.sized(this.shineCanvas, w, h);
    this.shineCanvas.getContext('2d').putImageData(shine, 0, 0);
    this.water = water;
    this.mirrors = mirrors;
    this.paving = paving;
    this.partOf = parts;
    // the far side of a puddle has the ground's edge over it, and the near side catches the light
    this.rims = { far: [], near: [] };
    this.wetPx = [];
    for (let i = w; i < water.length - w; i++) {
      if (!water[i]) continue;
      this.wetPx.push(i);
      if (!water[i - w]) this.rims.far.push(i);
      else if (!water[i + w]) this.rims.near.push(i);
    }
  },

  // ---------- Surface's, for puddles ----------

  liquidAt(lx, ly) {
    return this.water[ly * this.w + lx] ? PUDDLE : null;
  },

  eachWet(each) {
    for (const i of this.wetPx) each(i, PUDDLE);
  },

  // the last light map, and how much daylight there is to wash out what's reflected
  light(map) {
    const f = Lighting.frame;
    this.frame = f?.map === map && f.lights ? f : null;
    if (this.frame) this.daylight = Math.max(...f.ambient.map((c, i) => c + (f.sky.sun?.[i] ?? 0)));
  },

  // the canvas if it's that big already, or a new one
  sized(canvas, w, h) {
    return canvas?.width === w && canvas.height === h ? canvas : Object.assign(document.createElement('canvas'), { width: w, height: h });
  },

  // how clearly things show in the wet ground: puddles clearer towards the middle, so they fade out at the edge,
  // and paving where the water lies smooth. heavenMaskCanvas is the same for the sky, and partMasks this one in
  // three: what lies flat, the tilted slabs and the roads (or null with none of it)
  mirrorMask() {
    if (this.maskFor === this.water) return this.mirrorMaskCanvas;
    const { w, h, water, mirrors, paving } = this;
    const masks = [RAIN.things, RAIN.heaven].map(([rough, smooth]) => {
      const image = new ImageData(w, h);
      const px = new Uint32Array(image.data.buffer);
      for (let i = 0; i < px.length; i++) if (paving[i] && !water[i]) px[i] = (Math.round((rough + ((smooth - rough) * mirrors[i]) / 255) * paving[i]) << 24) >>> 0;
      return { image, px };
    });
    const inside = (i, x, y) => water[i - x] && water[i + x] && water[i - y * w] && water[i + y * w];
    for (const i of this.wetPx) for (const { px } of masks) px[i] = (Math.round(RAIN.clear[inside(i, 5, 3) ? 2 : inside(i, 2, 1) ? 1 : 0] * 255) << 24) >>> 0;
    [this.mirrorMaskCanvas, this.heavenMaskCanvas] = masks.map(({ image }, k) => {
      const canvas = this.sized([this.mirrorMaskCanvas, this.heavenMaskCanvas][k], w, h);
      canvas.getContext('2d').putImageData(image, 0, 0);
      return canvas;
    });
    this.partMasks = [0, 1, 2].map((part) => {
      const image = new ImageData(w, h);
      const px = new Uint32Array(image.data.buffer);
      let any = false;
      for (let i = 0; i < px.length; i++) {
        if (this.partOf[i] !== part || !masks[0].px[i]) continue;
        px[i] = masks[0].px[i];
        any = true;
      }
      if (!any) return null;
      const canvas = this.sized(null, w, h);
      canvas.getContext('2d').putImageData(image, 0, 0);
      return canvas;
    });
    this.maskFor = this.water;
    return this.mirrorMaskCanvas;
  },

  // Surface's, but only what's seen of a thing from the ground, not its top (shadowDepth in objects.js), and
  // from the lowest px of its picture
  standing(map) {
    return Surface.standing.call(this, map).map((t) => {
      const ends = t.art && !t.flip && this.endsOf(t.art);
      return ends ? { ...t, y: t.y - ends.blank * ART_SCALE, h: Math.max(8, t.h - 4 - (ends.top + ends.blank) * ART_SCALE - (t.type.shadowDepth ?? 0)) } : t;
    });
  },

  // how many empty rows there are over and under an object's picture, or null till it's loaded
  endsOf(art) {
    if (!artLoaded(art)) return null;
    let ends = this.ends.get(art);
    if (!ends) {
      const { w, h } = frameSize(art);
      const c = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
      c.drawImage(art.img.canvas, 0, 0);
      const px = new Uint32Array(c.getImageData(0, 0, w, h).data.buffer);
      const solid = (v) => v >>> 24 > 127;
      const first = px.findIndex(solid);
      ends = first < 0 ? { top: 0, blank: 0 } : { top: Math.floor(first / w), blank: h - 1 - Math.floor(px.findLastIndex(solid) / w) };
      this.ends.set(art, ends);
    }
    return ends;
  },

  // Surface's, in ground that's at two heights
  mirror(map, now) {
    const { lower } = RAIN.road;
    this.mirrorMask();
    const things = this.overLiquid(this.standing(map));
    if (!things.length) return false;
    for (const t of things) {
      t.low = this.isRoad(map, Math.floor(t.x / TILE), Math.floor((t.y - 1) / TILE));
      t.wet = [Math.max(0, t.wet[0] - lower), t.wet[1] + lower];
      // which of the two it reaches
      t.over = [false, false];
      const tile = (v) => Math.floor(v / SURFACE_ART);
      for (let row = tile(t.ay); row <= tile(t.ay + t.long + lower); row++) {
        for (let col = tile(t.ax - t.half); col <= tile(t.ax + t.half); col++) t.over[this.isRoad(map, col, row) ? 1 : 0] = true;
      }
    }
    this.pictures(things);
    this.highCanvas = this.layDown(this.highCanvas, things.filter((t) => t.over[0]), now, (t) => (t.low ? -lower : 0));
    if (this.partMasks[2]) this.lowCanvas = this.layDown(this.lowCanvas, things.filter((t) => t.over[1]), now, (t) => (t.low ? 0 : lower));
    this.mirrorCanvas = this.inParts(this.mirrorCanvas, this.highCanvas, this.lowCanvas);
    return true;
  },

  // what's mirrored as it shows in the ground: high in the paving, a bit off in its tilted slabs, and low in the
  // roads (partMasks)
  inParts(canvas, high, low) {
    const { w, h } = this;
    canvas = this.sized(canvas, w, h);
    const c = canvas.getContext('2d');
    c.clearRect(0, 0, w, h);
    this.partCanvas = this.sized(this.partCanvas, w, h);
    const p = this.partCanvas.getContext('2d');
    this.partMasks.forEach((mask, part) => {
      if (!mask) return;
      p.globalCompositeOperation = 'copy';
      p.drawImage(part === 2 ? low : high, ...(part === 1 ? RAIN.tilted.by : [0, 0]));
      p.globalCompositeOperation = 'destination-in';
      p.drawImage(mask, 0, 0);
      c.drawImage(this.partCanvas, 0, 0);
    });
    return canvas;
  },

  // ---------- drawing ----------

  // on the ground, under everything that's on it (sketch.js), in world positions
  draw(map, view) {
    this.drawn = null;
    this.showing = false;
    if (!(this.spots || this.damp || this.pool) || !PLACES[placeOf(map)].weather) return;
    const ctx = drawingContext;
    const col0 = Math.floor(view.left / TILE);
    const row0 = Math.floor(view.top / TILE);
    const cw = Math.floor(view.right / TILE) - col0 + 1;
    const ch = Math.floor(view.bottom / TILE) - row0 + 1;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (cw * ch > RAIN.maxTiles) {
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = Math.max(this.spots, this.damp);
      ctx.fillStyle = `rgb(${RAIN.wet})`;
      ctx.beginPath();
      ctx.rect(view.left, view.top, view.right - view.left, view.bottom - view.top);
      map.eachTileWith('liquid', col0, col0 + cw - 1, row0, row0 + ch - 1, (col, row) => ctx.rect(col * TILE, row * TILE, TILE, TILE));
      ctx.fill('evenodd');
      ctx.restore();
      return;
    }
    const lay = (picture) => picture && ctx.drawImage(picture, this.ox * ART_SCALE, this.oy * ART_SCALE, this.w * ART_SCALE, this.h * ART_SCALE);
    // not every frame on a slow computer (graphics.js), unless the box has moved
    const moved = this.ox !== col0 * SURFACE_ART || this.oy !== row0 * SURFACE_ART || this.w !== cw * SURFACE_ART || this.h !== ch * SURFACE_ART;
    if (moved || !this.key || frameCount - this.painted >= Graphics.now.lightEvery - 1 || frameCount < this.painted) this.paint(map, view, col0, row0, cw, ch);
    ctx.globalCompositeOperation = 'multiply';
    lay(this.dampCanvas);
    ctx.globalCompositeOperation = 'source-over';

    for (const layer of this.layers) {
      if (layer && layer === this.shone) {
        // brightens the ground's own texture, so slabs catch the light and the gaps between them stay dark
        ctx.globalCompositeOperation = 'color-dodge';
        lay(layer);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = RAIN.gloss.lift;
      }
      lay(layer);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    this.drawn = map;
    this.showing = true;
  },

  // makes the pictures draw() lays on the ground (layers), for the box cw x ch tiles from col0, row0
  paint(map, view, col0, row0, cw, ch) {
    this.painted = frameCount;
    this.repainted = true;
    this.begin(cw * SURFACE_ART, ch * SURFACE_ART);
    this.ox = col0 * SURFACE_ART;
    this.oy = row0 * SURFACE_ART;
    this.settle(map, col0, row0, cw, ch);
    const now = millis() / 1000;
    this.light(map);
    this.mirrored = [];
    this.gleamOn = null;
    const { shade, light } = this.palette(PUDDLE);
    const thin = (packed, alpha) => ((packed & 0xffffff) | (alpha << 24)) >>> 0;
    for (const i of this.rims.far) this.pixels[i] = thin(shade, 110);
    for (const i of this.rims.near) this.pixels[i] = thin(light, 55);
    this.stars(view, now);
    for (const s of this.splashes) this.ring(s, now - s.born);
    this.canvas.getContext('2d').putImageData(this.image, 0, 0);
    const wet = this.wetPx.length > 0 || this.damp > 0;
    this.layers = [
      wet && this.heavens(view, now),
      wet && this.sky(map),
      // everyone's drawn again for it, so not on a slow computer
      wet && !Graphics.now.plain && this.mirror(map, now) && this.mirrorCanvas,
      // over what's mirrored, as light
      this.sheens(map),
      this.canvas,
    ];
  },

  // the neon and the lamps' soft sheen on the wet ground under them, or null by day
  sheens(map) {
    this.shone = null;
    const f = this.frame;
    const { night, day } = SURFACE_LIGHT.reflect;
    const washed = f ? Math.min(1, night - day * this.daylight) : 0;
    if (washed <= 0.05) return null;
    const { w, h } = this;
    this.sheenCanvas = this.sized(this.sheenCanvas, w, h);
    this.mirrorMask();
    // the sharp ones in the paving and in the roads
    this.sharpHigh = this.sized(this.sharpHigh, w, h);
    this.sharpLow = this.sized(this.sharpLow, w, h);
    const [c, ...sharp] = [this.sheenCanvas, this.sharpHigh, this.sharpLow].map((canvas) => canvas.getContext('2d'));
    for (const each of [c, ...sharp]) {
      each.globalCompositeOperation = 'source-over';
      each.globalAlpha = 1;
      each.clearRect(0, 0, w, h);
      each.globalCompositeOperation = 'lighter';
    }
    this.neon(c, sharp, map, f, washed);
    const S = RAIN.sheen;
    for (const l of f.lights) {
      const up = Math.round((l.up ?? l.z) / ART_SCALE);
      const most = Math.max(...l.rgb);
      const x = Math.round(l.x / ART_SCALE) - this.ox;
      const foot = Math.round(l.y / ART_SCALE) - this.oy;
      const long = up + S.tail;
      const strength = Math.min(1, most) * washed * (1 - up / S.highest);
      if (l.window || strength < 0.08 || x < -S.wide || x > w + S.wide || foot > h || foot + long < 0) continue;
      const rgb = l.rgb.map((v) => Math.round((v / most) * 255));
      // strongest about where the lamp itself is mirrored
      const fade = c.createLinearGradient(0, foot, 0, foot + long);
      fade.addColorStop(0, `rgba(${rgb}, 0)`);
      fade.addColorStop((up * 0.8) / long, `rgba(${rgb}, ${S.strength * strength})`);
      fade.addColorStop(1, `rgba(${rgb}, 0)`);
      c.fillStyle = fade;
      // softer towards its sides
      for (const wide of [S.wide, Math.round(S.wide * 0.65), Math.round(S.wide * 0.3)]) c.fillRect(x - (wide >> 1), foot, wide, long);
    }
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(this.shineCanvas, 0, 0);
    this.sharpCanvas = this.inParts(this.sharpCanvas, this.sharpHigh, this.sharpLow);
    c.globalCompositeOperation = 'lighter';
    c.drawImage(this.sharpCanvas, 0, 0);
    // on black, which brightens nothing, and never bright enough to lose the ground under it
    c.globalCompositeOperation = 'destination-over';
    c.fillStyle = '#000';
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = `rgb(${Array(3).fill(RAIN.gloss.most * 255)})`;
    c.fillRect(0, 0, w, h);
    this.shone = this.sheenCanvas;
    return this.sheenCanvas;
  },

  // everything with glowing paint, lying in the ground under its foot as bright as its light is now
  neon(soft, [high, low], map, f, washed) {
    const lit = new Map();
    for (const l of f.lights) if (l.owner && !lit.has(l.owner)) lit.set(l.owner, l.flicker ?? 1);
    const time = millis() / 1000;
    for (const obj of map.standingObjects()) {
      const type = OBJECT_TYPES[obj.type]; // objects.js
      const art = type.glowImage ? getArt(type.glowImage, 'object', type.name) : null; // art.js
      if (!artLoaded(art)) continue;
      const x = Math.round(((obj.col + type.width / 2) * TILE) / ART_SCALE) - this.ox;
      const foot = Math.round(((obj.row + type.height) * TILE) / ART_SCALE) - this.oy;
      const { w } = frameSize(art);
      if (x + w / 2 < 0 || x - w / 2 > this.w || foot > this.h || foot + RAIN.neon.soft.reach < 0) continue;
      const frame = objectTurn(obj)?.frame ?? artFrame(art, time); // lightkinds.js
      const ends = this.endsOf(getArt(type.image, 'object', type.name)) ?? { top: 0, blank: 0 };
      const hidden = ends.top + Math.round((type.shadowDepth ?? 0) / ART_SCALE);
      const onRoad = this.isRoad(map, Math.floor(obj.col + type.width / 2), obj.row + type.height - 1);
      const { lower } = RAIN.road;
      for (const [c, kind, drop] of [[soft, 'soft', 0], [high, 'sharp', onRoad ? -lower : 0], [low, 'sharp', onRoad ? 0 : lower]]) {
        const { smear, spread } = RAIN.neon[kind];
        c.globalAlpha = Math.min(1, washed * (lit.get(obj) ?? 1));
        c.drawImage(this.glowDown(art, frame, kind, hidden), x - (w >> 1) - spread, foot - smear - ends.blank + drop);
      }
    }
    soft.globalAlpha = 1;
  },

  // a frame of a glowing picture upside down, smeared, wavering more and fading as it gets further from its foot
  // without its hidden top rows
  glowDown(art, frame, kind, hidden = 0) {
    let frames = this.glows.get(art);
    if (!frames) this.glows.set(art, (frames = { soft: [], sharp: [] }));
    if (frames[kind][frame]) return frames[kind][frame];
    const { strength, smear, spread, reach } = RAIN.neon[kind];
    const { w, h } = frameSize(art);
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
    smeared(art.img.canvas, smear, (picture, k) => {
      c.setTransform(1, 0, 0, -1, 0, h + smear + k);
      c.drawImage(picture, frame * w, hidden, w, h - hidden, spread, hidden, w, h - hidden);
    }, strength);
    c.setTransform(1, 0, 0, 1, 0, 0);
    const tall = Object.assign(document.createElement('canvas'), { width: canvas.width, height: long });
    const richer = tall.getContext('2d');
    // wet ground deepens the colours (not in Safari, which has no filter)
    richer.filter = 'saturate(1.4)';
    richer.drawImage(canvas, 0, 0);
    c.clearRect(0, 0, canvas.width, long);
    for (let y = 0; y < long; y++) {
      const waver = Math.round(Math.sin(y * 0.8) * Math.sin(y * 0.23 + 1) * Math.min(1.4, y / 30));
      smeared(tall, spread, (picture, k) => c.drawImage(picture, 0, y, canvas.width, 1, k + waver, y, canvas.width, 1));
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'destination-in';
    const fade = c.createLinearGradient(0, smear, 0, reach);
    fade.addColorStop(0, '#000');
    fade.addColorStop(0.4, 'rgba(0, 0, 0, 0.6)');
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    c.fillStyle = fade;
    c.fillRect(0, 0, canvas.width, long);
    return (frames[kind][frame] = canvas);
  },

  // Surface's, and the sheens'. only worked out again once it's been painted again
  lightUp(ctx, f) {
    if (this.drawn !== f.map) return;
    const again = !this.repainted && this.glow;
    if (!again) Surface.lightUp.call(this, ctx, f);
    this.repainted = false;
    this.drawn = null;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'lighter';
    const add = (picture) => ctx.drawImage(picture, this.ox * ART_SCALE, this.oy * ART_SCALE, this.w * ART_SCALE, this.h * ART_SCALE);
    if (again) add(this.glow);
    if (this.shone) {
      ctx.globalAlpha = RAIN.gloss.light;
      add(this.shone);
    }
    ctx.restore();
  },

  // the sky in the puddles. it's far off, so it comes along with you some of the way as the puddles go by
  heavens(view, now) {
    const { w, h } = this;
    if (this.heavenCanvas?.width !== w || this.heavenCanvas.height !== h) this.heavenCanvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const c = this.heavenCanvas.getContext('2d');
    const o = this.overcast() || (this.rainFor ? 1 : 0);
    c.globalCompositeOperation = 'copy';
    // in steps, as each colour of cloud is a picture that's kept
    const steps = (t) => Math.round(t * 8) / 8;
    const colour = ({ fine, rain, night }) => mixRgb(mixRgb(fine, rain, steps(o)), night, steps(this.night)).map(Math.round); // surface.js
    c.fillStyle = `rgb(${colour(RAIN.sky)})`;
    c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
    const left = Math.round((view.left / ART_SCALE) * RAIN.follows) - this.ox;
    const top = Math.round((view.top / ART_SCALE) * RAIN.follows) - this.oy;
    const clouds = atmosphereTexture('clouds', `#${colour(RAIN.clouds).map((v) => v.toString(16).padStart(2, '0')).join('')}`, 46, 8, 3); // atmosphere.js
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
      c.lineWidth = 6;
      RAIN.bands.forEach((colour, i) => {
        c.strokeStyle = colour;
        c.beginPath();
        c.ellipse(view.left / ART_SCALE - this.ox + across / 2, view.top / ART_SCALE - this.oy + down * 0.02, across * 0.42 - i * 5, down * 0.8 - i * 5, 0, 0, Math.PI);
        c.stroke();
      });
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'destination-in';
    this.mirrorMask();
    c.drawImage(this.heavenMaskCanvas, 0, 0);
    return this.heavenCanvas;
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
