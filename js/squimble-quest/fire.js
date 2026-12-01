// fire: one sheet of fire over the whole map, a cell for every picture px, like a falling sand game.
// every cell of fire is a bit of hot air: each step (FIRE.steps a second, like hand animated fire) it
// rises a px or so, wanders a px sideways now and then, leans with the air and cools. noise that
// rises with it cools some of it faster, so it tears into tongues and bits break off the tips.
// whatever's burning (a fire particle, a campfire, burning grass, someone on fire, a flaming arrow)
// just feeds hot cells in at the bottom, so fires next to each other are the same fire: they run
// together, lick into each other and burn hotter where they meet. its heat is cut into four flat
// colour bands (edge, body, bright, core), lone px tidied away, so it stays pixel art.
//
// ---------- fire is a particle ----------
// every fire is a particle effect with the fire shape (particles/fire.json, campfire-fire,
// spirit-fire...), made and changed in the particle editor like any other. its Colour tab's four
// colours are its bands, edge to core, its Size is how wide it is, and its Fire tab is how its flames
// look and move and what it does where it burns. the particle itself is never drawn: it's what feeds
// the sheet. one effect can be used all over:
//   on the map   bursting it makes little fires that stand where they're put and burn for their
//                Lasts (painted with the mouse in the editor's Particles tab, paintParticles())
//   objects      "fire": "campfire-fire" on an object's file burns one on it for good (objects.js)
//   tiles        a tile that sets whoever's in it alight burns them with its burnFire (tiles.js)
//   people       someone burning (Burning, below) feeds it round their legs and up their sides, so it
//                streams behind them as they run
//   arrows       an arrow through fire catches it and feeds it along its way, a streak of flame
//
// ---------- what fire does where it is ----------
//   flammable ground (grass, wood: a tile's flammable) catches a px at a time where fire touches it,
//                each px burning for a bit of the tile's fuel and catching the px round it, so a
//                ragged front creeps out across it, leaving char and ash that grow back a px at a time
//   anything else it burns its Lasts and goes out
//   water        (any liquid that isn't hot) puts it out with a hiss of steam, people too
//   lava         (hot liquids) it burns on
//   people       walking into it sets them alight, if its Sets alight is ticked
//   arrows       going through it, they catch it
//   air          anyone moving past drags the flames their way. a swing through it stokes it: it
//                flares up, throws its Sparks and an object's light flares with it (Fires.lightOf())
//
// people on fire (Burning) take burnDamage a second in ticks, light flammable ground they cross, can
// set others they bump into alight, burn out three times as fast rolling (stop, drop and roll) and go
// out in water. fire stays bright in the dark: the lighting paints it as glowing paint (Fires.loose())

// the same for every fire
const FIRE = {
  // the sheet's steps a second: every cell moves on this often
  steps: 20,
  // how heat cuts into the four bands: anything above each is that band or hotter
  bands: [0.07, 0.3, 0.55, 0.8],
  // how fast flames climb at a Rises of 1 (px a step), how many px tall a fire's heat of 1 reaches
  // for each px it's wide at a Tall of 100%, and the hottest a cell gets
  climb: 0.7,
  hottest: 1.2,
  // two fires feeding one cell: the hotter, plus this much of the other, so they burn up where they meet
  merge: 0.35,
  // a cell's chance a step of wandering a px sideways, how much the whole fire sways together, and
  // how far a px/s of air leans it (as a chance a step)
  wander: 0.36,
  sway: 0.4,
  airLean: 0.004,
  // the air: how much of it's left after a step, and how far round someone (px) their moving reaches
  airKept: 0.8,
  reach: 40,
  // a swing through it: heat it gives the cells it goes through, air it knocks them with (px/s), how
  // much it flares an object's fire (1 is the most one swing gives, they add up to most), and how
  // quickly a flare dies down (a second)
  stoke: 0.35,
  kick: 260,
  flare: 1,
  most: 1.6,
  settle: 2.2,
  // an object's fire flared right up is this much hotter, and its light this much brighter
  flareHot: 0.35,
  flareLight: 0.8,
  // how tall a band of the sheet is (px) that's sorted in with people as one, by where it stands
  bucket: 4,

  // a fire particle catching the flammable ground it's on: seconds before it does, and px past its
  // sides that sets someone alight
  catchAfter: 0.25,
  touch: 3,
  // painting fire in the editor (paintParticles() in particles.js): px dragged between fires, and how
  // fast holding the mouse on one feeds it bigger (its size a second, up to most times it)
  paintEvery: 14,
  feed: 1.5,
  feedMost: 1.8,
  // burning ground, a px at a time: seconds each px burns for a second of its tile's fuel, its chance
  // a step of catching each px next to it (corners less), how much of it won't catch at all (bare
  // patches, so the front is ragged and leaves bits unburnt), how hot it burns, its chance a step of
  // feeding the sheet, and seconds it stays burnt (it can't burn again till then)
  pxBurn: 0.4,
  spread: 0.022,
  corner: 0.5,
  bare: 0.12,
  groundHeat: 0.62,
  groundFeeds: 0.7,
  scorched: 45,
  // embers and smoke a second, for each px burning
  groundEmbers: 0.025,
  groundSmoke: 0.008,
  // the scorch left behind, in blotches (smaller is bigger): char, ash round it, and the rest of it
  // just singed (left as it was)
  char: '#2b221e',
  ash: '#4d433c',
  blotch: 0.14,
  charCover: 0.42,
  ashCover: 0.72,

  // people burning: seconds between damage ticks, how much faster rolling burns it out, seconds
  // after going out that fire round them can't light them again (it's their own, cooling), their
  // chance a second of setting someone they bump into alight, or the ground under them
  tick: 0.5,
  rollOut: 3,
  grace: 0.6,
  bump: 0.8,
  lights: 3,
  // how hot round their legs and up their sides (how far up, times their height), and embers and
  // smoke a second off them
  legs: 0.6,
  sides: 0.75,
  up: 0.7,
  embers: 6,
  smoke: 2.5,
  // a burning arrow: how hot it feeds the sheet along its way and stuck in something, embers a second
  // off it while it flies, and heat that catches one going through
  arrowHeat: 0.75,
  arrowEmbers: 18,
  arrowCatch: 0.3,
  // the lights the sheet makes: heat fed a step that makes a full light, and how much of the way to
  // where and how bright it is now each one goes a frame
  lightHeat: 6,
  lightEase: 0.25,
};

// a fire effect's settings worked out for the sheet: how much it cools a step, how far it climbs,
// how ragged and how big its tongues
function fireParams(e) {
  const tall = Math.max(2, ((e.size / ART_SCALE) * e.tall) / 100);
  const climb = Math.max(0.2, e.rise * FIRE.climb);
  return { effect: e, climb, cool: climb / tall, rough: e.rough / 100, across: 0.08 * e.tongues, stir: e.stir / 100 };
}

// is this effect a fire?
function isFire(e) {
  return e?.shape === 'fire';
}

// every fire effect's name, for pickers
function fireEffectNames() {
  return Object.keys(PARTICLE_EFFECTS).filter((name) => isFire(PARTICLE_EFFECTS[name]));
}

// 0 to 1, smooth across x and y, a different field for each seed
function fireNoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = surfaceHash(ix, iy, seed); // surface.js
  const b = surfaceHash(ix + 1, iy, seed);
  const c = surfaceHash(ix, iy + 1, seed);
  const d = surfaceHash(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

// a colour as one number the way ImageData keeps it (little endian: alpha, blue, green, red)
const fireColours = new Map();
function fireColour(hex) {
  let c = fireColours.get(hex);
  if (c === undefined) {
    const [r, g, b] = hexToRgb(hex); // particles.js
    c = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    fireColours.set(hex, c);
  }
  return c;
}

// ---------- the sheet ----------
// cells in blocks of 16 x 16 kept only where there's fire. each cell's heat (0 for none), which fire
// it is (an index into Fires.effects), and how many px up from where it stands it is (so it's sorted
// in with people by its bottom, not where it's floated to)
class FireField {
  constructor() {
    this.blocks = new Map();
    this.spare = [];
    // the air in each block (px/s, + is right), and the swings it's felt
    this.air = new Map();
    this.felt = new WeakSet();
    // seconds left over from the last step, steps so far, the heat fed this step by where (lights),
    // and its pictures, made again after every step
    this.lag = 0;
    this.count = 0;
    this.glow = new Map();
    this.pictures = null;
    this.canvases = [];
  }

  clear() {
    for (const b of this.blocks.values()) this.spare.push(b);
    this.blocks.clear();
    this.air.clear();
    this.glow.clear();
    this.pictures = null;
  }

  static key(bx, by) {
    return (by + 32768) * 65536 + bx + 32768;
  }

  block(bx, by) {
    const key = FireField.key(bx, by);
    let b = this.blocks.get(key);
    if (!b) {
      b = this.spare.pop() ?? { heat: new Float32Array(256), fire: new Uint8Array(256), up: new Uint8Array(256) };
      b.heat.fill(0);
      b.bx = bx;
      b.by = by;
      this.blocks.set(key, b);
    }
    return b;
  }

  // heat h of fire number f into the cell at x, y (art px), up px above where it stands. moving cells
  // just keep the hotter. fed ones (merge) add some of the other on
  put(x, y, h, f, up, merge = 0) {
    if (!(h > 0)) return;
    const b = this.block(x >> 4, y >> 4);
    const i = ((y & 15) << 4) | (x & 15);
    const was = b.heat[i];
    if (h > was) {
      b.heat[i] = Math.min(FIRE.hottest, h + was * merge);
      b.fire[i] = f;
      b.up[i] = Math.min(255, Math.max(0, up));
    } else if (merge) b.heat[i] = Math.min(FIRE.hottest, was + h * merge);
  }

  heatAt(x, y) {
    const b = this.blocks.get(FireField.key(x >> 4, y >> 4));
    return b ? b.heat[((y & 15) << 4) | (x & 15)] : 0;
  }

  // the cell at x, y: { heat, fire, up }, or null
  cellAt(x, y) {
    const b = this.blocks.get(FireField.key(x >> 4, y >> 4));
    const i = ((y & 15) << 4) | (x & 15);
    return b && b.heat[i] > 0 ? { heat: b.heat[i], fire: b.fire[i], up: b.up[i] } : null;
  }

  // a row of fire w art px wide, its middle at x, y (world px): hottest in the middle, falling off to
  // nothing at its sides. base is the world y it stands on (y unless it floats above it). glow false
  // leaves it out of the sheet's lights, for fire that has a light of its own
  feed(x, y, w, heat, f, base = y, glow = true) {
    if (!(heat > 0) || w <= 0) return;
    const cy = Math.floor(y / ART_SCALE);
    const up = Math.floor(base / ART_SCALE) - cy;
    const n = Math.max(1, Math.round(w));
    const left = Math.round(x / ART_SCALE - n / 2);
    let fed = 0;
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * 2 - 1;
      const h = heat * Math.sqrt(1 - t * t * 0.85) * (0.8 + 0.4 * Math.random());
      this.put(left + k, cy, h, f, up, FIRE.merge);
      fed += h;
    }
    if (glow) this.glowAt(x, base, fed, f);
  }

  // heat fed near x, y, for the sheet's lights
  glowAt(x, y, heat, f) {
    const g = LIGHTING_FIRE_GROUP;
    const key = FireField.key(Math.floor(x / g), Math.floor(y / g));
    const at = this.glow.get(key) ?? { x: 0, y: 0, heat: 0, fire: f, most: 0 };
    at.x += x * heat;
    at.y += y * heat;
    at.heat += heat;
    if (heat > at.most) {
      at.most = heat;
      at.fire = f;
    }
    this.glow.set(key, at);
  }

  // one step: every cell takes the heat of one just below it (straight below, or one to the side the
  // air's carrying it from), a bit cooler. taking rather than giving means none is left empty where
  // two bits of air would've landed on one cell, so the flames stay whole
  step() {
    const old = this.blocks;
    this.blocks = new Map();
    this.glow.clear();
    this.pictures = null;
    const t = ++this.count;
    const params = Fires.effects.map(fireParams);
    // every block with fire, and the ones above and beside it that it rises into
    const want = new Map();
    for (const b of old.values()) {
      for (let dy = -1; dy <= 0; dy++) for (let dx = -1; dx <= 1; dx++) want.set(FireField.key(b.bx + dx, b.by + dy), [b.bx + dx, b.by + dy]);
    }
    // the six blocks a block takes from: beside it and below, left to right
    const from = new Array(6);
    const lean = new Float32Array(16);
    for (const [key, [bx, by]] of want) {
      for (let j = 0; j < 6; j++) from[j] = old.get(FireField.key(bx - 1 + (j % 3), by + Math.floor(j / 3))) ?? null;
      const air = this.air.get(key) ?? 0;
      const x0 = bx << 4;
      const y0 = by << 4;
      // the whole fire sways together a bit, a column at a time
      for (let k = 0; k < 16; k++) lean[k] = (fireNoise((x0 + k) * 0.09, t * 0.06, 5) - 0.5) * FIRE.sway;
      // the block holding the cell sx, sy (from this block's top left, below and beside it too) if
      // it's hot, with the cell's index in `at`
      let at = 0;
      const hot = (sx, sy) => {
        const b = from[(sy > 15 ? 3 : 0) + (sx < 0 ? 0 : sx > 15 ? 2 : 1)];
        if (!b) return null;
        at = ((sy & 15) << 4) | (sx & 15);
        return b.heat[at] > 0 ? b : null;
      };
      let into = null;
      for (let i = 0; i < 256; i++) {
        const lx = i & 15;
        const ly = i >> 4;
        // which fire's below (or below to a side), for how fast it climbs and leans
        let b = hot(lx, ly + 1) ?? hot(lx - 1, ly + 1) ?? hot(lx + 1, ly + 1);
        if (!b) continue;
        const p = params[b.fire[at]];
        if (!p) continue;
        let rise = Math.floor(p.climb) + (Math.random() < p.climb % 1 ? 1 : 0);
        const l = lean[lx] + air * FIRE.airLean * p.stir;
        const r = Math.random();
        const right = Math.max(0, FIRE.wander / 2 + l);
        const left = Math.max(0, FIRE.wander / 2 - l);
        // drifting right, it comes from the left
        // and if there's nothing that far down (the bottom of the fire), just below
        const sx = lx + (r < right ? -1 : r < right + left ? 1 : 0);
        b = hot(sx, ly + rise);
        if (!b && rise > 1) b = hot(sx, ly + (rise = 1));
        if (!b) continue;
        let h = b.heat[at];
        const q = params[b.fire[at]];
        if (!q) continue;
        const x = x0 + lx;
        const y = y0 + ly;
        // the noise rises with the air, so a gap in it is a gap that rises through the flames
        const worn = fireNoise(x * q.across, (y + t * q.climb) * 0.22, 11);
        h -= q.cool * (1 + q.rough * (worn - 0.45) * 2.6) * (0.85 + 0.3 * Math.random());
        if (h <= 0) continue;
        into ??= this.block(bx, by);
        into.heat[i] = h;
        into.fire[i] = b.fire[at];
        into.up[i] = Math.min(255, b.up[at] + rise);
      }
    }
    for (const b of old.values()) this.spare.push(b);
    for (const [key, a] of this.air) {
      if (Math.abs(a) < 1) this.air.delete(key);
      else this.air.set(key, a * FIRE.airKept);
    }
  }

  // air (px/s) pushed into the blocks round x, y (world px) out to r px, where there's fire
  push(x, y, r, air) {
    const s = 16 * ART_SCALE;
    for (let by = Math.floor((y - r * 2) / s); by <= Math.floor(y / s); by++) {
      for (let bx = Math.floor((x - r) / s); bx <= Math.floor((x + r) / s); bx++) {
        const key = FireField.key(bx, by);
        if (this.blocks.has(key)) this.air.set(key, (this.air.get(key) ?? 0) + air);
      }
    }
  }

  // the px on screen to draw, in bands sorted in by where they stand: [{ base, cells: [x, y, colour,
  // ...] }] by base (art px rows of FIRE.bucket). each cell's heat is softened with the ones round it
  // before it's cut into bands, and a px with nothing beside it or above it but one side (a speck)
  // isn't drawn. view (world px) or all of it
  paint(view) {
    // first every px hot enough, by where it is
    const on = new Map();
    const where = (x, y) => (y + 1048576) * 2097152 + x + 1048576;
    const s = 16 * ART_SCALE;
    const b0 = FIRE.bands[0];
    const tones = Fires.effects.map((e) => [e.colour, e.colour2, e.colour3, e.colour4].map(fireColour));
    const at = (b, x, y, i, dx, dy) => {
      const nx = (i & 15) + dx;
      const ny = (i >> 4) + dy;
      if (nx >= 0 && nx < 16 && ny >= 0 && ny < 16) return b.heat[(ny << 4) | nx];
      return this.heatAt(x + dx, y + dy);
    };
    for (const b of this.blocks.values()) {
      if (view && ((b.bx + 1) * s < view.left - s || b.bx * s > view.right + s || (b.by + 1) * s < view.top - s || b.by * s > view.bottom + s * 4)) continue;
      const x0 = b.bx << 4;
      const y0 = b.by << 4;
      for (let i = 0; i < 256; i++) {
        const h = b.heat[i];
        if (h <= b0 * 0.4) continue;
        const x = x0 + (i & 15);
        const y = y0 + (i >> 4);
        const l = at(b, x, y, i, -1, 0);
        const r = at(b, x, y, i, 1, 0);
        const u = at(b, x, y, i, 0, -1);
        const d = at(b, x, y, i, 0, 1);
        const soft = (h * 2 + l + r + u + d) / 6;
        if (soft <= b0) continue;
        let band = 0;
        for (let k = 1; k < 4; k++) if (soft > FIRE.bands[k]) band = k;
        const tone = tones[b.fire[i]];
        if (!tone) continue;
        on.set(where(x, y), [x, y, tone[band], Math.floor((y + b.up[i]) / FIRE.bucket)]);
      }
    }
    // then the specks go: px with nothing beside them, or hanging on by one side that isn't below
    // (over and over, since each one going can leave another)
    for (let drop = [null]; drop.length;) {
      drop = [];
      for (const [key, [x, y]] of on) {
        const below = on.has(where(x, y + 1));
        const sides = on.has(where(x - 1, y)) + on.has(where(x + 1, y)) + on.has(where(x, y - 1)) + below;
        if (sides === 0 || (sides === 1 && !below)) drop.push(key);
      }
      for (const key of drop) on.delete(key);
    }
    const out = new Map();
    for (const [x, y, colour, base] of on.values()) {
      let list = out.get(base);
      if (!list) out.set(base, list = []);
      list.push(x, y, colour);
    }
    return [...out].sort((p, q) => p[0] - q[0]).map(([base, cells]) => ({ base, cells }));
  }

  // paint() as pictures: [{ y (world px it's sorted by), canvas, x, top, w, h (art px) }], made once a
  // step, each a little canvas of its own that's stamped down scaled up without blending
  picturesOf(view) {
    if (this.pictures) return this.pictures;
    const list = [];
    for (const { base, cells } of this.paint(view)) {
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let i = 0; i < cells.length; i += 3) {
        x0 = Math.min(x0, cells[i]);
        x1 = Math.max(x1, cells[i]);
        y0 = Math.min(y0, cells[i + 1]);
        y1 = Math.max(y1, cells[i + 1]);
      }
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const canvas = this.canvases[list.length] ?? (this.canvases[list.length] = document.createElement('canvas'));
      if (canvas.width < w || canvas.height < h) {
        canvas.width = Math.max(canvas.width, w);
        canvas.height = Math.max(canvas.height, h);
      }
      const ctx = canvas.getContext('2d');
      const img = ctx.createImageData(w, h);
      const px = new Uint32Array(img.data.buffer);
      for (let i = 0; i < cells.length; i += 3) px[(cells[i + 1] - y0) * w + cells[i] - x0] = cells[i + 2];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.putImageData(img, 0, 0);
      list.push({ y: (base + 1) * FIRE.bucket * ART_SCALE, canvas, x: x0, top: y0, w, h });
    }
    this.pictures = list;
    return list;
  }
}

// px of world in one of the sheet's lights (LIGHTING.fireGroup in lighting.js, which loads later)
const LIGHTING_FIRE_GROUP = 64;

// one picture of the sheet onto ctx, in world px
function drawFirePicture(pic, ctx = drawingContext) {
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pic.canvas, 0, 0, pic.w, pic.h, pic.x * ART_SCALE, pic.top * ART_SCALE, pic.w * ART_SCALE, pic.h * ART_SCALE);
  ctx.imageSmoothingEnabled = smooth;
}

const Fires = {
  // seconds of fire time, going while the game does (update())
  clock: 0,
  // every fire effect the sheets have met, so a cell can say which it is in a byte
  effects: [],
  // each placed object's fire state, by the object
  placed: new WeakMap(),
  // each map's burning and burnt ground (groundOf())
  ground: new WeakMap(),

  // fire effect e's number in effects
  numberOf(e) {
    let i = this.effects.indexOf(e);
    if (i < 0) {
      // shortcut: past 255 effects (only by editing lots), the oldest numbers get reused
      if (this.effects.length >= 255) this.effects.length = 0;
      i = this.effects.push(e) - 1;
    }
    return i;
  },

  // a particle system's sheet (the map's is Particles', the particle editor's preview has its own)
  fieldOf(system) {
    return (system.fireField ??= new FireField());
  },

  // every frame the game runs (sketch.js): the map's sheet steps on FIRE.steps times a second, fed by
  // everything burning, and burning arrows and people do what they do
  update(dt, map, view) {
    this.clock += dt;
    const field = this.fieldOf(Particles);
    for (const a of arrows) if (a.burning) this.arrowBurns(a, map, dt); // sketch.js
    field.lag = Math.min(field.lag + dt, 3 / FIRE.steps);
    while (field.lag >= 1 / FIRE.steps) {
      field.lag -= 1 / FIRE.steps;
      this.stepMap(field, map, view);
    }
  },

  // the particle editor's preview's sheet, fed by its fire particles (ParticleSystem.update())
  updatePreview(system, dt) {
    if (!system.fireField && !system.list.some((p) => isFire(p.effect))) return;
    const field = this.fieldOf(system);
    field.lag = Math.min(field.lag + dt, 3 / FIRE.steps);
    while (field.lag >= 1 / FIRE.steps) {
      field.lag -= 1 / FIRE.steps;
      field.step();
      this.feedParticles(field, system, null);
    }
  },

  // one step of the map's sheet
  stepMap(field, map, view) {
    const step = 1 / FIRE.steps;
    const near = (x, y) => x > view.left - TILE * 2 && x < view.right + TILE * 2 && y > view.top - TILE * 2 && y < view.bottom + TILE * 6;
    field.step();
    this.feedParticles(field, Particles, near);
    // objects' fires, standing on the object's base so they're drawn in front of it. one with a light
    // of its own (a campfire's, lights/) lights by that, which casts its own shadows
    for (const obj of map.objects) {
      const type = OBJECT_TYPES[obj.type];
      const e = PARTICLE_EFFECTS[type?.fire];
      if (!isFire(e)) continue;
      const { x, y } = this.spotOf(obj, type);
      const s = this.stateOf(obj);
      s.flare -= s.flare * Math.min(1, FIRE.settle * step);
      if (near(x, y)) field.feed(x, y, e.size / ART_SCALE, 1 + s.flare * FIRE.flareHot, this.numberOf(e), Math.max(y, (obj.row + type.height) * TILE), !type.light);
    }
    this.burnGround(field, map, step, near);
    const who = [player, ...enemies, ...npcs].filter((c) => !c.dead); // sketch.js
    for (const c of who) {
      if (c.burning) this.feedPerson(field, c);
      const feet = c.y + c.h / 2;
      if (Math.abs(c.velocity.x) > 1) field.push(c.x, feet, FIRE.reach, c.velocity.x * 0.25);
      this.swingThrough(field, map, c);
    }
    for (const a of arrows) {
      if (a.burning) this.feedArrow(field, a);
      else if (a.stuck === null && !a.sinking) {
        // flying through fire anywhere along where it's been since the last step, it catches
        const was = a.fireWas ?? { x: a.x, y: a.y - a.height };
        const n = Math.max(1, Math.ceil(Math.hypot(a.x - was.x, a.y - a.height - was.y) / ART_SCALE));
        for (let k = 1; k <= n && !a.burning; k++) {
          const x = was.x + ((a.x - was.x) * k) / n;
          const y = was.y + ((a.y - a.height - was.y) * k) / n;
          const cell = field.cellAt(Math.floor(x / ART_SCALE), Math.floor(y / ART_SCALE));
          if (!cell || cell.heat <= FIRE.arrowCatch) continue;
          const e = this.effects[cell.fire];
          a.burning = { effect: e, x: a.x, y: a.y, z: a.height };
          field.push(x, y + a.height, 8, Math.cos(a.angle) * FIRE.kick * 0.4);
          if (e.fireSparks) Particles.burst(e.fireSparks, x, y + a.height, { height: a.height, angle: a.angle }); // particles.js
        }
        a.fireWas = { x: a.x, y: a.y - a.height };
      }
    }
  },

  // fire particles feed the sheet where they stand, smaller and cooler as they burn down (fading)
  // and growing as they catch (fading in). fed ones (feedAt()) burn bigger and hotter
  feedParticles(field, system, near) {
    for (const p of system.list) {
      const e = p.effect;
      if (!isFire(e) || p.age >= p.life || (near && !near(p.x, p.y))) continue;
      const left = Math.max(0, Math.min(1, particleAlpha(p) / (e.opacity / 100))); // particles.js
      if (left <= 0) continue;
      const big = p.size / Math.max(1, e.size);
      field.feed(p.x, p.y - p.z, Math.max(1, (particleSize(p) / ART_SCALE) * (0.5 + 0.5 * left)), Math.min(FIRE.hottest, big) * (0.55 + 0.45 * left), this.numberOf(e), p.y);
    }
  },

  // someone burning feeds it round their legs and up their sides, dying down over its last second.
  // where they were a step ago is still burning as it rises, so running leaves flames behind them.
  // they light by their own light (LIGHT_SOURCES.burning in lighting.js), not the sheet's
  feedPerson(field, c) {
    const b = c.burning;
    const f = this.numberOf(b.effect);
    const left = Math.min(1, b.left);
    const feet = c.y + c.h / 2;
    field.feed(c.x, feet, (c.w * 0.9) / ART_SCALE, FIRE.legs * left, f, feet, false);
    const top = c.h * FIRE.up;
    for (let up = ART_SCALE; up < top; up += ART_SCALE * 2) {
      const h = FIRE.sides * left * (1 - (up / top) * 0.5);
      for (const side of [-1, 1]) field.feed(c.x + side * (c.w / 2 + 1), feet - up, 2, h, f, feet, false);
    }
  },

  // a burning arrow feeds it all along where it's flown since the last step, a streak that rises
  // and cools off behind it. stuck in something it burns down over its time there. it lights by its
  // own light too (LIGHT_SOURCES.burning)
  feedArrow(field, a) {
    const b = a.burning;
    const f = this.numberOf(b.effect);
    if (a.stuck !== null) {
      const left = Math.max(0, 1 - a.stuck / ARROW.stickTime) ** 0.5; // config.js
      if (left > 0) field.feed(a.x - Math.cos(a.angle) * 3, a.y - a.height, 3, FIRE.arrowHeat * left, f, a.y, false);
      return;
    }
    const n = Math.max(1, Math.ceil(Math.hypot(a.x - b.x, a.y - a.height - (b.y - b.z)) / ART_SCALE));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const y = b.y + (a.y - b.y) * t;
      const x = b.x + (a.x - b.x) * t;
      const z = b.z + (a.height - b.z) * t;
      // two px deep, so it's a streak of flame rather than a line
      field.feed(x, y - z, 2, FIRE.arrowHeat * (0.6 + 0.4 * t), f, y, false);
      field.feed(x, y - z - ART_SCALE, 2, FIRE.arrowHeat * (0.4 + 0.4 * t), f, y, false);
    }
    Object.assign(b, { x: a.x, y: a.y, z: a.height });
  },

  // a swing going through fire stokes it: hotter, knocked away from whoever swung, throwing sparks.
  // an object's fire it reaches flares up, light and all
  swingThrough(field, map, c) {
    const swing = c.swing;
    if (!swing?.inArc || swing.windingUp || field.felt.has(swing)) return;
    const reach = swing.weapon.reach + TILE / 2;
    const s = 16 * ART_SCALE;
    let hit = null;
    for (let by = Math.floor((c.y - reach) / s); by <= Math.floor((c.y + reach) / s); by++) {
      for (let bx = Math.floor((c.x - reach) / s); bx <= Math.floor((c.x + reach) / s); bx++) {
        const b = field.blocks.get(FireField.key(bx, by));
        if (!b) continue;
        let fire = -1;
        for (let i = 0; i < 256; i++) {
          if (b.heat[i] <= FIRE.bands[1]) continue;
          const x = ((bx << 4) + (i & 15) + 0.5) * ART_SCALE;
          const y = ((by << 4) + (i >> 4) + 0.5) * ART_SCALE;
          if (Math.hypot(x - c.x, y - c.y) > reach || !swing.inArc(x, y)) continue;
          b.heat[i] = Math.min(FIRE.hottest, b.heat[i] + FIRE.stoke);
          fire = b.fire[i];
          hit ??= { x, y, fire };
        }
        if (fire >= 0) {
          const angle = Math.atan2((by + 0.5) * s - c.y, (bx + 0.5) * s - c.x);
          field.air.set(FireField.key(bx, by), (field.air.get(FireField.key(bx, by)) ?? 0) + Math.cos(angle) * FIRE.kick);
        }
      }
    }
    for (const obj of map.objects) {
      const type = OBJECT_TYPES[obj.type];
      if (!isFire(PARTICLE_EFFECTS[type?.fire])) continue;
      const { x, y } = this.spotOf(obj, type);
      const midY = y - TILE / 2;
      if (Math.hypot(x - c.x, midY - c.y) > reach || !swing.inArc(x, midY)) continue;
      const st = this.stateOf(obj);
      st.flare = Math.min(FIRE.most, st.flare + FIRE.flare * (PARTICLE_EFFECTS[type.fire].stir / 100));
      hit ??= { x, y: midY, fire: this.numberOf(PARTICLE_EFFECTS[type.fire]) };
    }
    if (!hit) return;
    field.felt.add(swing);
    const e = this.effects[hit.fire];
    if (e?.fireSparks) Particles.burst(e.fireSparks, hit.x, hit.y + TILE / 2, { height: TILE / 2, angle: Math.atan2(hit.y - c.y, hit.x - c.x) });
  },

  // ---------- objects ----------

  // a placed object's fire state (how flared up it is), made the first time it's needed
  stateOf(obj) {
    let s = this.placed.get(obj);
    if (!s) this.placed.set(obj, s = { flare: 0 });
    return s;
  },

  // where an object's fire burns: the middle of its base, moved by its fireX, fireY
  spotOf(obj, type) {
    return { x: (obj.col + type.width / 2) * TILE + type.fireX, y: (obj.row + type.height) * TILE + type.fireY };
  },

  // how an object's fire changes its light now (LIGHT_SOURCES.objects in lighting.js): brighter by
  // glow times, and moved x world px
  lightOf(obj) {
    const s = this.placed.get(obj);
    return { glow: 1 + (s?.flare ?? 0) * FIRE.flareLight, x: 0 };
  },

  // ---------- drawing ----------

  // the sheet's bands on screen as things to sort in with people (sketch.js), each { y, draw() }
  things(field, view) {
    if (!field) return [];
    return field.picturesOf(view).map((pic) => ({ y: pic.y, draw: () => drawFirePicture(pic) }));
  },

  // the map's sheet for the lighting to paint as glowing paint in among the things in front of and
  // behind it (Lighting.drawThings()), each { y, draw(ctx) }
  loose(view) {
    const field = Particles.fireField;
    if (!field) return [];
    return field.picturesOf(view).map((pic) => ({ y: pic.y, draw: (ctx) => drawFirePicture(pic, ctx) }));
  },

  // the map's sheet's lights: [{ x, y, heat (1 is a full light), effect }], by LIGHTING_FIRE_GROUP
  // squares, from what was fed into it this step. each eases towards where and how bright it is now
  // (once a frame, lighting.js), so the shadows it casts sway rather than jump 20 times a second, and
  // it dies down rather than going out at once
  lights(view) {
    const field = Particles.fireField;
    if (!field) return [];
    const lit = (field.lit ??= new Map());
    const k = FIRE.lightEase;
    for (const [key, g] of field.glow) {
      const x = g.x / g.heat;
      const y = g.y / g.heat;
      const heat = g.heat / FIRE.lightHeat;
      const l = lit.get(key);
      if (!l) lit.set(key, { x, y, heat: heat * k, fire: g.fire });
      else Object.assign(l, { x: l.x + (x - l.x) * k, y: l.y + (y - l.y) * k, heat: l.heat + (heat - l.heat) * k, fire: g.fire });
    }
    const list = [];
    for (const [key, l] of lit) {
      if (!field.glow.has(key)) l.heat *= 1 - k;
      if (l.heat < 0.02) {
        lit.delete(key);
        continue;
      }
      if (l.x < view.left - TILE || l.x > view.right + TILE || l.y < view.top - TILE || l.y > view.bottom + TILE * 4) continue;
      list.push({ x: l.x, y: l.y, heat: l.heat, effect: this.effects[l.fire] });
    }
    return list;
  },

  // all of a system's sheet (the particle editor's preview, ParticleSystem.drawAll())
  drawField(system) {
    if (system.fireField) for (const pic of system.fireField.picturesOf(null)) drawFirePicture(pic);
  },

  // a little picture of a fire effect, size px square round x, y (the particle palette and pickers):
  // a little sheet of its own burning, stepped on with the clock. it starts two seconds in so it's
  // already burning, and after a while off screen (another tab) it picks up where it was instead of
  // racing through every step it missed, which played it fast forward and lagged the game
  drawArt(e, x, y, size) {
    this.art ??= new Map();
    let a = this.art.get(e);
    const now = millis() / 1000;
    const w = Math.max(3, Math.min(14, e.size / ART_SCALE));
    let steps = Math.floor((now - (a?.at ?? now - 2)) * FIRE.steps);
    if (!a) {
      a = { field: new FireField(), at: now - 2 };
      this.art.set(e, a);
    } else if (steps > 3) {
      a.at = now - 1 / FIRE.steps;
      steps = 1;
    }
    if (steps > 0) {
      a.at += steps / FIRE.steps;
      for (let i = 0; i < steps; i++) {
        a.field.step();
        a.field.feed(0, 0, w, 1, this.numberOf(e));
      }
    }
    const high = ((e.size / ART_SCALE) * e.tall) / 100;
    const px = (size * 0.85) / Math.max(w * 1.6, high * 0.8 + 3) / ART_SCALE;
    const ctx = drawingContext;
    ctx.save();
    ctx.translate(x, y + size * 0.42);
    ctx.scale(px, px);
    for (const pic of a.field.picturesOf(null)) drawFirePicture(pic, ctx);
    ctx.restore();
  },

  // ---------- painting it in the editor ----------

  // a fire of effect e painted at x, y (paintParticles() in particles.js, every paintEvery px dragged):
  // a new one, or onto a fire of its own effect it feeds that one instead, so painting over fire (or
  // holding the mouse still, feedAt() with the frame's seconds) builds a bigger one
  dab(e, x, y) {
    if (!this.feedAt(e, x, y, 0)) Particles.burst(e, x, y);
  },

  // feeds the fire of effect e nearest x, y if there's one close enough: it lasts longer and grows by
  // dt's worth (up to feedMost times its size). true if there was one
  feedAt(e, x, y, dt) {
    let best = null;
    let closest = Infinity;
    for (const p of Particles.list) {
      if (p.effect !== e) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < closest && d < p.size * 0.6) {
        best = p;
        closest = d;
      }
    }
    if (!best) return false;
    best.age = Math.min(best.age, best.life * 0.3);
    best.size = Math.min(e.size * FIRE.feedMost, best.size + e.size * FIRE.feed * dt);
    return true;
  },

  // ---------- fire particles ----------

  // what a fire particle (ParticleSystem.update() in particles.js) does where it is this frame. it
  // stands up off the floor so it's sorted in with people. water puts it out (true: it's gone), and
  // on flammable ground the ground under it catches
  burnOn(p, dt, map, system) {
    p.z = Math.max(p.z, 0.01);
    if (!map) return false;
    const tile = map.get(map.colAt(p.x), map.rowAt(p.y));
    if (tile?.liquid && !tile.hot) {
      p.age = p.life;
      system.burst('sizzle-steam', p.x, p.y);
      return true;
    }
    if (p.effect.spreads && tile?.flammable && p.age > FIRE.catchAfter && system === Particles && Math.random() < dt * 4) {
      this.catchGround(map, p.x + randomBetween(-p.size / 3, p.size / 3), p.y + randomBetween(-p.size / 6, p.size / 6), p.effect); // utils.js
    }
    return false;
  },

  // ---------- burning ground ----------
  // each map's ground, kept only where it's caught: tiles, "col,row" => { col, row, state (a px each:
  // 0 not burnt, 1 burning, 2 burnt), left (seconds it burns on, or till it grows back), full (seconds
  // it burns in all), fire (which), burning (how many px are) }. regrow is the burnt px in the order
  // they grow back, and paint the px whose scorch has changed, for drawScorch() to draw

  groundOf(map) {
    let g = this.ground.get(map);
    if (!g) this.ground.set(map, g = { tiles: new Map(), regrow: [], paint: [] });
    return g;
  },

  // the flammable ground at world px x, y catches fire effect e, unless it's burning, burnt or bare.
  // true if it caught
  catchGround(map, x, y, e) {
    return this.catchPx(map, Math.floor(x / ART_SCALE), Math.floor(y / ART_SCALE), this.numberOf(e));
  },

  // the same at art px x, y, with the fire's number
  catchPx(map, x, y, f) {
    const n = TILE / ART_SCALE;
    const col = Math.floor(x / n);
    const row = Math.floor(y / n);
    const tile = map.get(col, row);
    if (!tile?.flammable || !(tile.fuel > 0)) return false;
    const g = this.groundOf(map);
    const key = `${col},${row}`;
    let t = g.tiles.get(key);
    const i = (y - row * n) * n + (x - col * n);
    if (t && t.state[i] !== 0) return false;
    if (fireNoise(x * FIRE.blotch, y * FIRE.blotch, 71) < FIRE.bare) return false;
    if (!t) g.tiles.set(key, t = { col, row, state: new Uint8Array(n * n), left: new Float32Array(n * n), full: new Float32Array(n * n), fire: new Uint8Array(n * n), burning: 0 });
    const burn = tile.fuel * FIRE.pxBurn * (0.6 + 0.8 * surfaceHash(x, y, 72));
    t.state[i] = 1;
    t.left[i] = t.full[i] = burn;
    t.fire[i] = f;
    t.burning++;
    return true;
  },

  // the fire effect burning the ground at world px x, y, or null
  burningAt(map, x, y) {
    const n = TILE / ART_SCALE;
    const px = Math.floor(x / ART_SCALE);
    const py = Math.floor(y / ART_SCALE);
    const col = Math.floor(px / n);
    const row = Math.floor(py / n);
    const t = this.ground.get(map)?.tiles.get(`${col},${row}`);
    const i = (py - row * n) * n + (px - col * n);
    return t?.state[i] === 1 ? this.effects[t.fire[i]] : null;
  },

  // a step of the ground burning: each burning px burns down, feeds the sheet (if it's near the
  // screen) and catches the px round it, then is left burnt, and burnt px grow back
  burnGround(field, map, step, near) {
    const g = this.ground.get(map);
    if (!g) return;
    const n = TILE / ART_SCALE;
    const around = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, FIRE.corner], [-1, 1, FIRE.corner], [1, -1, FIRE.corner], [-1, -1, FIRE.corner]];
    for (const [key, t] of g.tiles) {
      if (!t.burning) {
        if (!t.state.some((s) => s)) g.tiles.delete(key);
        continue;
      }
      const shown = near((t.col + 0.5) * TILE, (t.row + 0.5) * TILE);
      for (let i = 0; i < n * n; i++) {
        if (t.state[i] !== 1) continue;
        const x = t.col * n + (i % n);
        const y = t.row * n + Math.floor(i / n);
        t.left[i] -= step;
        if (t.left[i] <= 0) {
          t.state[i] = 2;
          t.left[i] = FIRE.scorched * (0.7 + 0.6 * Math.random());
          t.burning--;
          g.regrow.push({ t, i, at: this.clock + t.left[i] });
          const v = fireNoise(x * FIRE.blotch, y * FIRE.blotch, 73) * 0.75 + surfaceHash(x, y, 74) * 0.25;
          if (v < FIRE.ashCover) g.paint.push(x, y, v < FIRE.charCover ? 1 : 2);
          continue;
        }
        if (shown && Math.random() < FIRE.groundFeeds) {
          // catching, then burning down at the end
          const life = Math.min(1, (t.full[i] - t.left[i]) * 5, t.left[i] * 2.5);
          field.feed((x + 0.5) * ART_SCALE, (y + 0.5) * ART_SCALE, 1, FIRE.groundHeat * life, t.fire[i]);
        }
        for (const [dx, dy, k] of around) if (Math.random() < FIRE.spread * k) this.catchPx(map, x + dx, y + dy, t.fire[i]);
      }
      if (shown) {
        const spot = () => ({ x: (t.col + Math.random()) * TILE, y: (t.row + Math.random()) * TILE });
        if (Math.random() < t.burning * FIRE.groundEmbers * step) {
          const s = spot();
          if (this.burningAt(map, s.x, s.y)) Particles.burst('embers', s.x, s.y, { height: 6 });
        }
        if (Math.random() < t.burning * FIRE.groundSmoke * step) {
          const s = spot();
          Particles.burst('burn-smoke', s.x, s.y, { height: 10 });
        }
      }
    }
    // grown back
    while (g.regrow.length && g.regrow[0].at <= this.clock) {
      const { t, i } = g.regrow.shift();
      if (t.state[i] !== 2) continue;
      t.state[i] = 0;
      g.paint.push(t.col * n + (i % n), t.row * n + Math.floor(i / n), 0);
    }
  },

  // burnt ground, on the tiles under everything else (sketch.js): px of char and ash. it's one
  // picture over the whole map at the art's size (scorchLayer()), where only the px that changed are
  // drawn, and the part on screen goes down in one go
  drawScorch(view, map) {
    const g = this.ground.get(map);
    if (!g) return;
    const layer = this.scorchLayer(map);
    const n = TILE / ART_SCALE;
    const lc = layer.ctx;
    const paint = g.paint;
    for (let i = 0; i < paint.length; i += 3) {
      const x = paint[i] - map.left * n;
      const y = paint[i + 1] - map.top * n;
      if (paint[i + 2] === 0) lc.clearRect(x, y, 1, 1);
      else {
        lc.fillStyle = paint[i + 2] === 2 ? FIRE.ash : FIRE.char;
        lc.fillRect(x, y, 1, 1);
      }
      layer.any = true;
    }
    paint.length = 0;
    if (!layer.any) return;
    // the part on screen, a tile over each way
    const c0 = Math.max(map.left, map.colAt(view.left) - 1);
    const r0 = Math.max(map.top, map.rowAt(view.top) - 1);
    const c1 = Math.min(map.left + map.cols, map.colAt(view.right) + 2);
    const r1 = Math.min(map.top + map.rows, map.rowAt(view.bottom) + 2);
    if (c1 <= c0 || r1 <= r0) return;
    const ctx = drawingContext;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(layer.canvas, (c0 - map.left) * n, (r0 - map.top) * n, (c1 - c0) * n, (r1 - r0) * n, c0 * TILE, r0 * TILE, (c1 - c0) * TILE, (r1 - r0) * TILE);
    ctx.imageSmoothingEnabled = smooth;
  },

  // each map's scorch picture: { canvas, ctx, cols, rows, left, top, any }. made again (blank) if the
  // map's been resized
  scorchLayer(map) {
    this.layers ??= new WeakMap();
    let layer = this.layers.get(map);
    if (!layer || layer.cols !== map.cols || layer.rows !== map.rows || layer.left !== map.left || layer.top !== map.top) {
      const canvas = document.createElement('canvas');
      const n = TILE / ART_SCALE;
      canvas.width = map.cols * n;
      canvas.height = map.rows * n;
      layer = { canvas, ctx: canvas.getContext('2d'), cols: map.cols, rows: map.rows, left: map.left, top: map.top, any: false };
      this.layers.set(map, layer);
    }
    return layer;
  },

  // ---------- burning arrows ----------

  // a burning arrow (Arrow in weapons.js) each frame: trailing embers while it flies. a liquid puts it
  // out, and coming down on flammable ground it lights it
  arrowBurns(a, map, dt) {
    const b = a.burning;
    if (a.sinking) {
      Particles.burst('sizzle-steam', a.x, a.y);
      a.burning = null;
      return;
    }
    if (a.stuck !== null) {
      if (!b.landed) {
        b.landed = true;
        if (b.effect.spreads) for (let k = 0; k < 4; k++) this.catchGround(map, a.x + randomBetween(-3, 3), a.y + randomBetween(-2, 2), b.effect);
      }
    } else for (let i = burstsIn(FIRE.arrowEmbers, dt); i > 0; i--) Particles.burst('embers', a.x, a.y, { height: a.height }); // particles.js
  },
};

// ---------- people on fire ----------

const Burning = {
  // sets character c alight with fire effect e (or its name) for `seconds`, taking damage a second.
  // already burning, it burns on for whichever's longer
  setAlight(c, e, seconds, damage) {
    if (typeof e === 'string') e = PARTICLE_EFFECTS[e];
    if (!isFire(e) || c.dead || !(seconds > 0)) return;
    if (c.burning) {
      c.burning.left = Math.max(c.burning.left, seconds);
      c.burning.damage = Math.max(c.burning.damage, damage);
      return;
    }
    c.burning = { effect: e, left: seconds, damage, tick: FIRE.tick };
    if (e.fireSparks) Particles.burst(e.fireSparks, c.x, c.y + c.h / 2, { height: c.h / 2 });
  },

  // every frame, from the end of Character.checkTile() (character.js): catching fire from where it's
  // standing, fire it walks into and whoever it bumps into, then burning: damage in ticks, burning out
  // (faster rolling), going out in water, lighting flammable ground, embers and smoke
  check(c, map, dt) {
    if (c.dead) {
      c.burning = null;
      return;
    }
    const tile = c.tile;
    const feet = { x: c.x, y: c.y + c.h / 2 };
    if (tile?.setsAlight) this.setAlight(c, tile.burnFire, tile.alightFor, tile.burnDamage);
    // ground burning anywhere under their feet
    let ground = null;
    for (let x = feet.x - c.w / 3; x <= feet.x + c.w / 3 && map && !ground; x += ART_SCALE) for (let y = feet.y - 4; y <= feet.y + 2 && !ground; y += ART_SCALE) ground = Fires.burningAt(map, x, y);
    if (ground?.setsAlight) this.setAlight(c, ground, ground.alightFor, ground.burnDamage);
    c.burnGrace = Math.max(0, (c.burnGrace ?? 0) - dt);
    if (!c.burning && !c.burnGrace) {
      const e = this.touching(c, feet);
      if (e) this.setAlight(c, e, e.alightFor, e.burnDamage);
    }
    const b = c.burning;
    if (!b) return;
    if (tile?.liquid && !tile.hot && c.sink > 0.08) {
      Particles.burst('sizzle-steam', feet.x, feet.y, { height: c.h / 3 });
      this.out(c);
      return;
    }
    b.left -= dt * (c.roll ? FIRE.rollOut : 1);
    if (b.left <= 0) {
      Particles.burst('burn-smoke', feet.x, feet.y, { height: c.h / 2 });
      this.out(c);
      return;
    }
    b.tick -= dt;
    if (b.tick <= 0) {
      b.tick += FIRE.tick;
      if (b.damage > 0) c.hurt(b.damage * FIRE.tick);
    }
    // someone it bumps into might catch
    for (const other of [player, ...enemies, ...npcs]) {
      if (other === c || other.dead || other.burning || randomBetween(0, 1) > FIRE.bump * dt) continue;
      if (Math.abs(other.x - c.x) < (other.w + c.w) / 2 && Math.abs(other.y - c.y) < (other.h + c.h) / 3) this.setAlight(other, b.effect, b.effect.alightFor, b.damage);
    }
    if (b.effect.spreads && map && randomBetween(0, 1) < FIRE.lights * dt) Fires.catchGround(map, feet.x + randomBetween(-c.w / 3, c.w / 3), feet.y + randomBetween(-2, 2), b.effect);
    for (let i = burstsIn(FIRE.embers, dt); i > 0; i--) Particles.burst('embers', c.x + randomBetween(-c.w / 3, c.w / 3), feet.y, { height: randomBetween(c.h * 0.2, c.h) });
    for (let i = burstsIn(FIRE.smoke, dt); i > 0; i--) Particles.burst('burn-smoke', c.x, feet.y, { height: c.h * 0.8 });
  },

  // going out, and not catching again off the fire still round them for a moment
  out(c) {
    c.burning = null;
    c.burnGrace = FIRE.grace;
  },

  // the fire effect of a hot cell of the map's sheet round c's legs that stands about where they do,
  // if it sets people alight, or null
  touching(c, feet) {
    const field = Particles.fireField;
    if (!field) return null;
    const fy = Math.floor(feet.y / ART_SCALE);
    const x0 = Math.floor((feet.x - c.w / 2 - FIRE.touch) / ART_SCALE);
    const x1 = Math.floor((feet.x + c.w / 2 + FIRE.touch) / ART_SCALE);
    for (let y = fy - Math.floor(c.h / 2 / ART_SCALE); y <= fy + 2; y += 2) {
      for (let x = x0; x <= x1; x += 2) {
        const cell = field.cellAt(x, y);
        if (!cell || cell.heat < FIRE.bands[1] || Math.abs(y + cell.up - fy) > 5) continue;
        const e = Fires.effects[cell.fire];
        if (e?.setsAlight) return e;
      }
    }
    return null;
  },
};
