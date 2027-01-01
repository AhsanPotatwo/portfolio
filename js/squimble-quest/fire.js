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
//   people       someone burning (Burning, below) has a little sheet of their own that goes with them,
//                fed round their legs and up their sides, leaning back as they run
//   arrows       an arrow through fire catches it and feeds it along its way, a streak of flame
//
// ---------- what fire does where it is ----------
//   flammable ground (wood, carpet: a tile's flammable, or anything dry on it like wheat, an object's
//                fuel, TileMap.fuelAt()) catches a px at a time where fire touches it,
//                each px burning for a bit of the fuel and catching the px round it, so a
//                ragged front creeps out across it, leaving char and ash that grow back a px at a time
//   anything else it burns its Lasts and goes out
//   water        (any liquid that isn't hot) puts it out with a hiss of steam, people too
//   lava         (hot liquids) it burns on
//   people       walking into it sets them alight, if its Sets alight is ticked
//   arrows       going through it, they catch it (or its Carried off fire, if it has one)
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
  bands: [0.07, 0.3, 0.58, 0.92],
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
  // how tall a band of the sheet is (px) that's sorted in with people as one, by where it stands. twice that for a
  // fire more than tallFire blocks up the screen, where it'd be dozens of pictures
  bucket: 4,
  tallFire: 9,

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
  // the most px of a map that burn at once: past half of it, the more there are the slower it spreads, so a field burns as a front
  // crossing it rather than all of it together, and the most embers and smoke a second off all of them
  mostGround: 2600,
  mostEmbers: 18,
  mostSmoke: 6,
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
  // how much of the way they move across the screen their flames are left behind each step (the air
  // they've let go of doesn't come with them, so it streams out behind; up and down it just rises,
  // shifting it squashed it into stripes), and the chance a bit up their sides isn't fed a step
  trail: 0.4,
  sideGaps: 0.3,
  // a burning arrow: how hot it feeds the sheet along its way and stuck in something, embers a second
  // off it while it flies, and heat that catches one going through
  arrowHeat: 0.75,
  arrowEmbers: 18,
  arrowCatch: 0.3,
  // the lights the sheet makes: heat fed a step that makes a full light, and how much of the way to
  // where and how bright it is now each one goes a frame
  lightHeat: 6,
  lightEase: 0.25,
  // the most lights the map's fire makes before it groups its heat in bigger squares (lights())
  mostLights: 12,

  // water (the water gun, guns.js, douse()): how many px up from where it lands it reaches flames,
  // the chance a drop grows back each burnt px it lands on, seconds an object's fire stays out,
  // its chance a second of a puff of smoke while it does, and seconds someone soaked won't catch
  // (dripping as they dry, drips a second)
  douseUp: 24,
  waterGrows: 0.25,
  dousedFor: 15,
  smoulder: 1.5,
  soaked: 3,
  drips: 5,
};

// a fire effect's settings worked out for the sheet: how much it cools a step, how far it climbs,
// how ragged and how big its tongues
function fireParams(e) {
  const tall = Math.max(2, ((e.size / ART_SCALE) * e.tall) / 100);
  const climb = Math.max(0.2, e.rise * FIRE.climb);
  return { effect: e, climb, rows: Math.floor(climb), part: climb % 1, cool: climb / tall, rough: e.rough / 100, across: 0.08 * e.tongues, stir: e.stir / 100 };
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

  // the box of blocks with fire in: [bx0, by0, bx1, by1], or null
  bounds() {
    let bx0 = Infinity;
    let by0 = Infinity;
    let bx1 = -Infinity;
    let by1 = -Infinity;
    for (const b of this.blocks.values()) {
      bx0 = Math.min(bx0, b.bx);
      by0 = Math.min(by0, b.by);
      bx1 = Math.max(bx1, b.bx);
      by1 = Math.max(by1, b.by);
    }
    return bx0 > bx1 ? null : [bx0, by0, bx1, by1];
  }

  // the blocks from bx0, by0 to bx1, by1 laid out on one flat grid (kept and reused), a cell more each
  // side and above and `below` more under, so every cell has the ones round it: { x0, y0 (the art px
  // at its top left), w, h, n, heat, fire, up, colour, base, bw, bh (blocks), busy (a 1 for each with fire in) }. only heat is cleared. looking things up
  // on it is much quicker than going block to block
  toGrid(bx0, by0, bx1, by1, below) {
    const x0 = (bx0 << 4) - 1;
    const y0 = (by0 << 4) - 1;
    const w = ((bx1 - bx0 + 1) << 4) + 2;
    const h = ((by1 - by0 + 1) << 4) + 1 + below;
    const n = w * h;
    let g = this.grid;
    // which blocks have fire in, so the rest can be skipped
    const bw = bx1 - bx0 + 1;
    const busy = new Uint8Array(bw * (by1 - by0 + 1));
    if (!g || g.heat.length < n) {
      g = this.grid = { heat: new Float32Array(n), fire: new Uint8Array(n), up: new Uint8Array(n), colour: new Uint32Array(n), base: new Int32Array(n) };
    }
    const { heat, fire, up } = g;
    heat.fill(0, 0, n);
    for (const b of this.blocks.values()) {
      if (b.bx < bx0 || b.bx > bx1 || b.by < by0 || b.by > by1) continue;
      busy[(b.by - by0) * bw + b.bx - bx0] = 1;
      let at = ((b.by << 4) - y0) * w + (b.bx << 4) - x0;
      for (let i = 0; i < 256; at += w - 16) {
        for (let k = 0; k < 16; k++, i++, at++) {
          heat[at] = b.heat[i];
          fire[at] = b.fire[i];
          up[at] = b.up[i];
        }
      }
    }
    return Object.assign(g, { x0, y0, w, h, n, bw, bh: by1 - by0 + 1, busy });
  }

  // one step: every cell takes the heat of one just below it (straight below, or one to the side the
  // air's carrying it from), a bit cooler. taking rather than giving means none is left empty where
  // two bits of air would've landed on one cell, so the flames stay whole. it's worked out on a flat
  // grid over every block with fire, though only the ones with fire in and the ones it rises into are gone through
  step() {
    this.glow.clear();
    this.pictures = null;
    const t = ++this.count;
    const box = this.bounds();
    if (!box) {
      this.air.clear();
      return;
    }
    const params = Fires.effects.map(fireParams);
    let most = 1;
    for (const p of params) if (p) most = Math.max(most, Math.ceil(p.climb));
    const bx0 = box[0] - 1;
    const by0 = box[1] - 1;
    const bx1 = box[2] + 1;
    const by1 = box[3];
    const g = this.toGrid(bx0, by0, bx1, by1, most);
    const { heat, fire, up, w, busy } = g;
    for (const b of this.blocks.values()) this.spare.push(b);
    this.blocks = new Map();
    // what it'll be, a cell for each one of the blocks (no border)
    const bw = bx1 - bx0 + 1;
    const W = bw << 4;
    const H = (by1 - by0 + 1) << 4;
    let next = this.next;
    if (!next || next.heat.length < W * H) next = this.next = { heat: new Float32Array(W * H), fire: new Uint8Array(W * H), up: new Uint8Array(W * H) };
    next.heat.fill(0, 0, W * H);
    const x0 = bx0 << 4;
    const y0 = by0 << 4;
    // the whole fire sways together a bit, a column at a time, and the air in each block
    const lean = new Float32Array(W);
    for (let x = 0; x < W; x++) lean[x] = (fireNoise((x0 + x) * 0.09, t * 0.06, 5) - 0.5) * FIRE.sway;
    const airs = new Float32Array(bw * (by1 - by0 + 1));
    if (this.air.size) for (let k = 0; k < airs.length; k++) airs[k] += this.air.get(FireField.key(bx0 + (k % bw), by0 + Math.floor(k / bw))) ?? 0;
    const half = FIRE.wander / 2;
    // the blocks fire could get into: ones with it in, or in one beside or just under them
    const bh = by1 - by0 + 1;
    const reached = new Uint8Array(bw * bh);
    for (let k = 0; k < reached.length; k++) {
      if (!busy[k]) continue;
      const x = k % bw;
      for (let up = 0; up <= 1; up++) for (let dx = -1; dx <= 1; dx++) if (k - up * bw >= 0 && x + dx >= 0 && x + dx < bw) reached[k - up * bw + dx] = 1;
    }
    for (let y = 0; y < H; y++) {
      const ab = (y >> 4) * bw;
      for (let x = 0, i = (y + 1) * w + 1, o = y * W; x < W; x++, i++, o++) {
        if (!(x & 15) && !reached[ab + (x >> 4)]) {
          x += 15;
          i += 15;
          o += 15;
          continue;
        }
        // which fire's below (or below to a side), for how fast it climbs and leans
        let s = i + w;
        if (!(heat[s] > 0)) {
          s = i + w - 1;
          if (!(heat[s] > 0)) {
            s = i + w + 1;
            if (!(heat[s] > 0)) continue;
          }
        }
        const p = params[fire[s]];
        if (!p) continue;
        let rise = p.rows + (Math.random() < p.part ? 1 : 0);
        const l = lean[x] + airs[ab + (x >> 4)] * FIRE.airLean * p.stir;
        const r = Math.random();
        const right = Math.max(0, half + l);
        const left = Math.max(0, half - l);
        // drifting right, it comes from the left
        // and if there's nothing that far down (the bottom of the fire), just below
        const dx = r < right ? -1 : r < right + left ? 1 : 0;
        let from = i + rise * w + dx;
        if (!(heat[from] > 0) && rise > 1) from = i + (rise = 1) * w + dx;
        if (!(heat[from] > 0)) continue;
        const q = params[fire[from]];
        if (!q) continue;
        // the noise rises with the air, so a gap in it is a gap that rises through the flames
        const worn = fireNoise((x0 + x) * q.across, (y0 + y + t * q.climb) * 0.22, 11);
        const hot = heat[from] - q.cool * (1 + q.rough * (worn - 0.45) * 2.6) * (0.85 + 0.3 * Math.random());
        if (hot <= 0) continue;
        next.heat[o] = hot;
        next.fire[o] = fire[from];
        next.up[o] = Math.min(255, up[from] + rise);
      }
    }
    // back into blocks, only where there's fire
    for (let by = by0; by <= by1; by++) {
      for (let bx = bx0; bx <= bx1; bx++) {
        if (!reached[(by - by0) * bw + bx - bx0]) continue;
        const start = ((by - by0) << 4) * W + ((bx - bx0) << 4);
        let any = false;
        for (let ly = 0, o = start; ly < 16 && !any; ly++, o += W) for (let k = 0; k < 16; k++) if (next.heat[o + k] > 0) any = true;
        if (!any) continue;
        const b = this.block(bx, by);
        for (let ly = 0, i = 0, o = start; ly < 16; ly++, o += W) {
          for (let k = 0; k < 16; k++, i++) {
            b.heat[i] = next.heat[o + k];
            b.fire[i] = next.fire[o + k];
            b.up[i] = next.up[o + k];
          }
        }
      }
    }
    for (const [key, a] of this.air) {
      if (Math.abs(a) < 1) this.air.delete(key);
      else this.air.set(key, a * FIRE.airKept);
    }
  }

  // every cell moved x art px (a burning person's flames left behind as they move)
  shift(x) {
    if (!x) return;
    const old = this.blocks;
    this.blocks = new Map();
    for (const b of old.values()) {
      for (let i = 0; i < 256; i++) if (b.heat[i] > 0) this.put((b.bx << 4) + (i & 15) + x, (b.by << 4) + (i >> 4), b.heat[i], b.fire[i], b.up[i]);
    }
    for (const b of old.values()) this.spare.push(b);
    this.pictures = null;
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

  // the px on screen to draw, worked out on one flat grid (art px) over the view (world px, a block
  // round it) or over all of it: { x0, y0, w, h, colour (a px each, 0 for none), base (the bucket
  // row each px is sorted in by, where it stands), runs (the rows of 16 cells with any in, { x, y }) }, or null for none. each cell's heat is softened
  // with the ones round it before it's cut into bands, and a px with nothing beside it or above it but
  // one side (a speck) isn't drawn
  paint(view) {
    const box = this.bounds();
    if (!box) return null;
    let [bx0, by0, bx1, by1] = box;
    if (view) {
      const s = 16 * ART_SCALE;
      bx0 = Math.max(bx0, Math.floor(view.left / s) - 1);
      bx1 = Math.min(bx1, Math.floor(view.right / s) + 1);
      by0 = Math.max(by0, Math.floor(view.top / s) - 1);
      by1 = Math.min(by1, Math.floor(view.bottom / s) + 4);
    }
    if (bx0 > bx1 || by0 > by1) return null;
    const g = this.toGrid(bx0, by0, bx1, by1, 1);
    const { x0, y0, w, n, heat, fire, up, colour, base, bw, bh, busy } = g;
    colour.fill(0, 0, n);
    const bucket = FIRE.bucket * (bh > FIRE.tallFire ? 2 : 1);
    const b0 = FIRE.bands[0];
    const [, b1, b2, b3] = FIRE.bands;
    const tones = Fires.effects.map((e) => [e.colour, e.colour2, e.colour3, e.colour4].map(fireColour));
    // only the blocks with fire in are gone through, a row of 16 cells at a time: { x, y } of each on the grid
    const runs = [];
    for (let k = 0; k < busy.length; k++) if (busy[k]) for (let l = 1; l <= 16; l++) runs.push({ x: ((k % bw) << 4) + 1, y: (Math.floor(k / bw) << 4) + l });
    for (const { x, y } of runs) {
      for (let i = y * w + x, end = i + 16; i < end; i++) {
        const hot = heat[i];
        if (hot <= b0 * 0.4) continue;
        const soft = (hot * 2 + heat[i - 1] + heat[i + 1] + heat[i - w] + heat[i + w]) / 6;
        if (soft <= b0) continue;
        const tone = tones[fire[i]];
        if (!tone) continue;
        colour[i] = tone[soft > b3 ? 3 : soft > b2 ? 2 : soft > b1 ? 1 : 0];
        base[i] = Math.floor((y0 + y + up[i]) / bucket);
      }
    }
    // then the specks go: px with nothing beside them, or hanging on by one side that isn't below.
    // each one going can leave the px round it a speck, so those are looked at again
    const speck = (i) => {
      const below = colour[i + w] !== 0;
      const sides = (colour[i - 1] !== 0) + (colour[i + 1] !== 0) + (colour[i - w] !== 0) + below;
      return sides === 0 || (sides === 1 && !below);
    };
    const look = [];
    for (const { x, y } of runs) for (let i = y * w + x, end = i + 16; i < end; i++) if (colour[i] && speck(i)) look.push(i);
    while (look.length) {
      const i = look.pop();
      if (!colour[i] || !speck(i)) continue;
      colour[i] = 0;
      look.push(i - 1, i + 1, i - w, i + w);
    }
    return { x0, y0, w, h: g.h, colour, base, runs, bucket };
  }

  // paint() as pictures: [{ y (world px it's sorted by), canvas, x, top, w, h (art px), sy (its row
  // in the canvas) }], a picture for each bucket of FIRE.bucket rows, made once a step. they're all
  // stacked in one canvas, put down in one go, and each stamped down scaled up without blending
  picturesOf(view) {
    if (this.pictures) return this.pictures;
    const list = (this.pictures = []);
    const g = this.paint(view);
    if (!g) return list;
    const { x0, y0, w, colour, base, runs, bucket } = g;
    // each bucket's box, by its base from the lowest (a cell's base is never above its row's bucket,
    // and at most 255 px under it)
    const first = Math.floor(y0 / bucket);
    const boxes = [];
    for (const { x: left, y } of runs) {
      for (let x = left, i = y * w + left; x < left + 16; x++, i++) {
        if (!colour[i]) continue;
        const box = boxes[base[i] - first];
        if (!box) boxes[base[i] - first] = { base: base[i], left: x, right: x, top: y, bottom: y };
        else {
          if (x < box.left) box.left = x;
          if (x > box.right) box.right = x;
          if (y < box.top) box.top = y;
          if (y > box.bottom) box.bottom = y;
        }
      }
    }
    let width = 0;
    let height = 0;
    for (const box of boxes) {
      if (!box) continue;
      box.sy = height;
      width = Math.max(width, box.right - box.left + 1);
      height += box.bottom - box.top + 1;
      list.push({ y: (box.base + 1) * bucket * ART_SCALE, x: x0 + box.left, top: y0 + box.top, w: box.right - box.left + 1, h: box.bottom - box.top + 1, sy: box.sy });
    }
    if (!height) return list;
    // the canvas and the px under it, kept and only ever grown
    let canvas = this.canvas;
    if (!canvas || canvas.width < width || canvas.height < height) {
      canvas = this.canvas = document.createElement('canvas');
      canvas.width = Math.max(width, this.img?.width ?? 0);
      canvas.height = Math.max(height, this.img?.height ?? 0);
      this.img = canvas.getContext('2d').createImageData(canvas.width, canvas.height);
      this.px = new Uint32Array(this.img.data.buffer);
    }
    const stride = canvas.width;
    const px = this.px;
    px.fill(0, 0, height * stride);
    for (const { x: left, y } of runs) {
      for (let x = left, i = y * w + left; x < left + 16; x++, i++) {
        if (!colour[i]) continue;
        const box = boxes[base[i] - first];
        px[(box.sy + y - box.top) * stride + x - box.left] = colour[i];
      }
    }
    canvas.getContext('2d').putImageData(this.img, 0, 0, 0, 0, width, height);
    for (const pic of list) pic.canvas = canvas;
    return list;
  }
}

// px of world in one of the sheet's lights (LIGHTING.fireGroup in lighting.js, which loads later)
const LIGHTING_FIRE_GROUP = 64;

// one picture of the sheet onto ctx, in world px, moved ox, oy art px (a burning person's sheet,
// which is kept from their feet)
function drawFirePicture(pic, ctx = drawingContext, ox = 0, oy = 0) {
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(pic.canvas, 0, pic.sy, pic.w, pic.h, (pic.x + ox) * ART_SCALE, (pic.top + oy) * ART_SCALE, pic.w * ART_SCALE, pic.h * ART_SCALE);
  ctx.imageSmoothingEnabled = smooth;
}

// where drawFirePicture() draws, world px
function firePictureBox(pic, ox = 0, oy = 0) {
  return { x: (pic.x + ox) * ART_SCALE, y: (pic.top + oy) * ART_SCALE, w: pic.w * ART_SCALE, h: pic.h * ART_SCALE };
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
    // a step's pictures are made the frame after it, so a big fire's not all in one frame in three. the last
    // ones show till then, unless it's stepping every frame
    const shown = field.late ? null : field.pictures;
    if (field.late) field.pictures = null;
    field.late = false;
    while (field.lag >= 1 / FIRE.steps) {
      field.lag -= 1 / FIRE.steps;
      this.stepMap(field, map, view);
      field.late = Boolean(shown);
    }
    if (field.late) field.pictures = shown;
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
    for (const obj of map.builtObjects?.() ?? map.objects) {
      const type = OBJECT_TYPES[obj.type];
      const e = PARTICLE_EFFECTS[type?.fire];
      if (!isFire(e)) continue;
      const { x, y } = this.spotOf(obj, type);
      const s = this.stateOf(obj);
      s.flare -= s.flare * Math.min(1, FIRE.settle * step);
      // put out with water, smouldering till it catches again
      if (s.out > this.clock) {
        if (near(x, y) && Math.random() < FIRE.smoulder * step) Particles.burst('burn-smoke', x, y, { height: 2 });
        continue;
      }
      if (near(x, y)) field.feed(x, y, e.size / ART_SCALE, 1 + s.flare * FIRE.flareHot, this.numberOf(e), Math.max(y, (obj.row + type.height) * TILE), !type.light);
    }
    this.burnGround(field, map, step, near);
    const who = [player, ...enemies, ...npcs].filter((c) => !c.dead); // sketch.js
    for (const c of who) {
      if (c.burning) this.stepPerson(c);
      if (c.lightOut) HeldLights.stepFire(c); // heldlights.js
      const feet = c.y + c.h / 2;
      if (Math.abs(c.velocity.x) > 1) field.push(c.x, feet, FIRE.reach, c.velocity.x * 0.25);
      this.swingThrough(field, map, c);
    }
    for (const a of arrows) {
      if (a.burning) this.feedArrow(field, a);
      else if (a.stuck === null && !a.sinking) {
        // flying through fire anywhere along where it's been since the last step, it catches
        if (a.fireproof) continue;
        const was = a.fireWas ?? { x: a.x, y: a.y - a.height };
        const n = Math.max(1, Math.ceil(Math.hypot(a.x - was.x, a.y - a.height - was.y) / ART_SCALE));
        for (let k = 1; k <= n && !a.burning; k++) {
          const x = was.x + ((a.x - was.x) * k) / n;
          const y = was.y + ((a.y - a.height - was.y) * k) / n;
          const cell = this.cellAt(field, Math.floor(x / ART_SCALE), Math.floor(y / ART_SCALE));
          if (!cell || cell.heat <= FIRE.arrowCatch) continue;
          const lit = this.effects[cell.fire];
          // a campfire doesn't spread, but what's lit off it does
          const e = PARTICLE_EFFECTS[lit.carried] ?? lit;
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

  // someone burning has a little sheet of their own that goes where they go (cells kept in art px
  // from their feet, originOf()), fed round their legs and up their sides, dying down over its last
  // second. on the map's sheet what they fed a step ago stayed there as it rose, so moving left a
  // trail the shape of their body. here it's shifted back a bit of the way they've moved across each
  // step instead, so the longer a bit's been rising the further behind it is and the flames stream
  // back from them. they light by their own light (LIGHT_SOURCES.burning in lightkinds.js), not the
  // sheet's
  stepPerson(c) {
    const b = c.burning;
    const field = (b.field ??= new FireField());
    const dx = c.x - (b.wasX ?? c.x);
    b.wasX = c.x;
    // a jump further than a run (a door to another map) leaves nothing behind
    b.drift ??= 0;
    if (Math.abs(dx) < TILE * 2) b.drift -= (dx * FIRE.trail) / ART_SCALE;
    const sx = Math.trunc(b.drift);
    b.drift -= sx;
    field.shift(sx);
    field.step();
    const f = this.numberOf(b.effect);
    const left = Math.min(1, b.left);
    field.feed(0, 0, (c.w * 0.9) / ART_SCALE, FIRE.legs * left, f, 0, false);
    // up their sides, each bit a px or two in or out and some missed out each step, so it licks up
    // them raggedly rather than standing round them in two straight lines
    const top = c.h * FIRE.up;
    for (let up = ART_SCALE; up < top; up += ART_SCALE * 2) {
      const h = FIRE.sides * left * (1 - (up / top) * 0.5);
      for (const side of [-1, 1]) {
        if (Math.random() < FIRE.sideGaps) continue;
        field.feed(side * (c.w / 2 + 1 - Math.floor(Math.random() * 3) * ART_SCALE), -up, 2, h, f, 0, false);
      }
    }
  },

  // where a burning person's sheet is (art px): under their feet
  originOf(c) {
    return { x: Math.round(c.x / ART_SCALE), y: Math.floor((c.y + c.h / 2) / ART_SCALE) };
  },

  // the hot cell at art px x, y in the map's sheet or on someone burning: { heat, fire, up }, or null
  cellAt(field, x, y) {
    let cell = field.cellAt(x, y);
    for (const c of [player, ...enemies, ...npcs]) {
      if (cell) break;
      if (!c.burning?.field) continue;
      const o = this.originOf(c);
      cell = c.burning.field.cellAt(x - o.x, y - o.y);
    }
    return cell;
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

  // how an object's fire changes its light now (LIGHT_SOURCES.objects in lightkinds.js): brighter by
  // glow times, and moved x world px
  lightOf(obj) {
    const s = this.placed.get(obj);
    if (s?.out > this.clock) return { glow: 0, x: 0 };
    return { glow: 1 + (s?.flare ?? 0) * FIRE.flareLight, x: 0 };
  },

  // ---------- water ----------

  // water landing at world px x, y on map (the water gun, guns.js) puts out any fire within r px:
  // flames standing there, fire particles, burning ground (leaving it burnt; burnt ground it lands on
  // grows back), an object's fire (for FIRE.dousedFor) and burning arrows. true if anything hissed
  douse(map, x, y, r) {
    let hissed = false;
    // the map's sheet: cells standing within r, however high they've risen
    const field = Particles.fireField;
    if (field?.blocks.size) {
      const ar = Math.ceil(r / ART_SCALE);
      const ax = Math.floor(x / ART_SCALE);
      const ay = Math.floor(y / ART_SCALE);
      for (let cy = ay - FIRE.douseUp; cy <= ay + ar; cy++) {
        for (let cx = ax - ar; cx <= ax + ar; cx++) {
          const b = field.blocks.get(FireField.key(cx >> 4, cy >> 4));
          const i = ((cy & 15) << 4) | (cx & 15);
          if (!b || !(b.heat[i] > 0) || Math.abs(cy + b.up[i] - ay) > ar) continue;
          if (b.heat[i] > FIRE.bands[0]) hissed = true;
          b.heat[i] = 0;
        }
      }
    }
    for (const p of Particles.list) {
      if (!isFire(p.effect) || p.age >= p.life || Math.hypot(p.x - x, p.y - y) > r + particleSize(p) / 2) continue;
      p.age = p.life;
      hissed = true;
    }
    const g = this.ground.get(map);
    if (g) {
      const n = TILE / ART_SCALE;
      const ar = r / ART_SCALE;
      for (let py = Math.floor((y - r) / ART_SCALE); py <= (y + r) / ART_SCALE; py++) {
        for (let px = Math.floor((x - r) / ART_SCALE); px <= (x + r) / ART_SCALE; px++) {
          if (Math.hypot(px + 0.5 - x / ART_SCALE, py + 0.5 - y / ART_SCALE) > ar) continue;
          const col = Math.floor(px / n);
          const row = Math.floor(py / n);
          const t = g.tiles.get(FireField.key(col, row));
          const i = (py - row * n) * n + (px - col * n);
          if (t?.state[i] === 1) {
            t.state[i] = 2;
            t.left[i] = FIRE.scorched * (0.7 + 0.6 * Math.random());
            t.burning--;
            g.regrow.push({ t, i, at: this.clock + t.left[i] });
            g.paint.push(px, py, 1);
            hissed = true;
          } else if (t?.state[i] === 2 && Math.random() < FIRE.waterGrows) {
            t.state[i] = 0;
            g.paint.push(px, py, 0);
          }
        }
      }
      // put-out px don't come last, so the queue's put back in order
      if (hissed) g.regrow.sort((a, b) => a.at - b.at);
    }
    for (const obj of map.objects ?? []) {
      const type = OBJECT_TYPES[obj.type];
      const e = PARTICLE_EFFECTS[type?.fire];
      if (!isFire(e)) continue;
      const spot = this.spotOf(obj, type);
      const s = this.stateOf(obj);
      if (s.out > this.clock || Math.hypot(spot.x - x, spot.y - y) > r + e.size / 2) continue;
      s.out = this.clock + FIRE.dousedFor;
      s.flare = 0;
      hissed = true;
    }
    for (const a of typeof arrows === 'undefined' ? [] : arrows) { // sketch.js
      if (!a.burning || Math.hypot(a.x - x, a.y - y) > r + ART_SCALE * 4) continue;
      a.burning = null;
      hissed = true;
    }
    return hissed;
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
    const map = field ? field.picturesOf(view).map((pic) => ({ y: pic.y, box: firePictureBox(pic), draw: (ctx) => drawFirePicture(pic, ctx) })) : [];
    return [...map, ...this.people()].sort((p, q) => p.y - q.y);
  },

  // burning people's sheets (stepPerson()), and their torches' (heldlights.js), as things to sort in, just in front of them, each
  // { y, draw(ctx) }
  people() {
    return [player, ...enemies, ...npcs].flatMap((c) => {
      if (c.dead) return [];
      const torch = HeldLights.fireOf(c); // heldlights.js
      const sheets = [];
      if (c.burning?.field) sheets.push([c.burning.field, this.originOf(c)]);
      if (torch) sheets.push([torch, HeldLights.fireAt(c)]);
      return sheets.flatMap(([field, o]) => field.picturesOf(null).map((pic) => ({ y: pic.y + o.y * ART_SCALE, box: firePictureBox(pic, o.x, o.y), draw: (ctx = drawingContext) => drawFirePicture(pic, ctx, o.x, o.y) })));
    });
  },

  // the map's sheet's lights: [{ x, y, heat (1 is a full light), reach (its heat for how far it reaches:
  // a bigger square's is spread over it), effect }], by LIGHTING_FIRE_GROUP
  // squares, from what was fed into it this step. each eases towards where and how bright it is now
  // (once a frame, lighting.js), so the shadows it casts sway rather than jump 20 times a second, and
  // it dies down rather than going out at once
  // a big fire would be hundreds of lights, so past FIRE.mostLights the squares get twice as big (and
  // back again once half as many would do). the lights at the old size die down as the new ones
  // come up, so it cross-fades
  lights(view) {
    const field = Particles.fireField;
    if (!field) return [];
    const lit = (field.lit ??= new Map());
    const k = FIRE.lightEase;
    // the heat fed by squares `scale` times LIGHTING_FIRE_GROUP across, keyed apart from other scales
    const grouped = (scale) => {
      const out = new Map();
      const size = LIGHTING_FIRE_GROUP * scale;
      for (const g of field.glow.values()) {
        const key = FireField.key(Math.floor(g.x / g.heat / size), Math.floor(g.y / g.heat / size)) + scale * 2 ** 33;
        const at = out.get(key);
        if (!at) out.set(key, { ...g });
        else {
          at.x += g.x;
          at.y += g.y;
          at.heat += g.heat;
          if (g.most > at.most) Object.assign(at, { most: g.most, fire: g.fire });
        }
      }
      return out;
    };
    let scale = field.lightScale ?? 1;
    let groups = grouped(scale);
    while (groups.size > Math.max(1, FIRE.mostLights)) groups = grouped((scale *= 2));
    while (scale > 1) {
      const finer = grouped(scale / 2);
      if (finer.size > FIRE.mostLights / 2) break;
      scale /= 2;
      groups = finer;
    }
    field.lightScale = scale;
    for (const [key, g] of groups) {
      const x = g.x / g.heat;
      const y = g.y / g.heat;
      const heat = g.heat / FIRE.lightHeat;
      const l = lit.get(key);
      if (!l) lit.set(key, { x, y, heat: heat * k, fire: g.fire, scale });
      else Object.assign(l, { x: l.x + (x - l.x) * k, y: l.y + (y - l.y) * k, heat: l.heat + (heat - l.heat) * k, fire: g.fire });
    }
    const list = [];
    for (const [key, l] of lit) {
      if (!groups.has(key)) l.heat *= 1 - k;
      if (l.heat < 0.02) {
        lit.delete(key);
        continue;
      }
      if (l.x < view.left - TILE || l.x > view.right + TILE || l.y < view.top - TILE || l.y > view.bottom + TILE * 4) continue;
      list.push({ x: l.x, y: l.y, heat: l.heat, reach: l.heat / l.scale ** 2, effect: this.effects[l.fire] });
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
    if (p.effect.spreads && p.age > FIRE.catchAfter && system === Particles && Math.random() < dt * 4) {
      this.catchGround(map, p.x + randomBetween(-p.size / 3, p.size / 3), p.y + randomBetween(-p.size / 6, p.size / 6), p.effect); // utils.js
    }
    return false;
  },

  // ---------- burning ground ----------
  // each map's ground, kept only where it's caught: tiles, FireField.key(col, row) => { col, row, state (a px each:
  // 0 not burnt, 1 burning, 2 burnt), left (seconds it burns on, or till it grows back), full (seconds
  // it burns in all), fire (which), burning (how many px are) }, and sparse (0 to 1, how much of its embers and
  // smoke there's room for, FIRE.mostEmbers). regrow is the burnt px in the order
  // they grow back, and paint the px whose scorch has changed, for drawScorch() to draw

  groundOf(map) {
    let g = this.ground.get(map);
    if (!g) this.ground.set(map, g = { tiles: new Map(), regrow: [], paint: [], sparse: 1 });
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
    const fuel = map.fuelAt(col, row);
    if (!(fuel > 0)) return false;
    const g = this.groundOf(map);
    const key = FireField.key(col, row);
    let t = g.tiles.get(key);
    const i = (y - row * n) * n + (x - col * n);
    if (t && t.state[i] !== 0) return false;
    if (fireNoise(x * FIRE.blotch, y * FIRE.blotch, 71) < FIRE.bare) return false;
    if (!t) g.tiles.set(key, t = { col, row, state: new Uint8Array(n * n), left: new Float32Array(n * n), full: new Float32Array(n * n), fire: new Uint8Array(n * n), burning: 0 });
    const burn = fuel * FIRE.pxBurn * (0.6 + 0.8 * surfaceHash(x, y, 72));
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
    const t = this.ground.get(map)?.tiles.get(FireField.key(col, row));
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
    let burning = 0;
    for (const t of g.tiles.values()) burning += t.burning;
    const room = Math.min(1, Math.max(0, 2 * (1 - burning / FIRE.mostGround)));
    const spread = FIRE.spread * room;
    const spreads = spread * (4 + 4 * FIRE.corner);
    g.sparse = Math.min(1, FIRE.mostEmbers / (burning * FIRE.groundEmbers || 1));
    const smoke = Math.min(FIRE.groundSmoke, FIRE.mostSmoke / (burning || 1));
    for (const [key, t] of g.tiles) {
      if (!t.burning) {
        if (!t.state.some((s) => s)) g.tiles.delete(key);
        continue;
      }
      const shown = near((t.col + 0.5) * TILE, (t.row + 0.5) * TILE);
      // a tile's the same 16 x 16 px as a block of the sheet, so its px go straight in, lit as one
      const block = shown ? field.block(t.col, t.row) : null;
      let fed = 0;
      let fx = 0;
      let fy = 0;
      let lit = 0;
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
        if (block && Math.random() < FIRE.groundFeeds) {
          // catching, then burning down at the end
          const life = Math.min(1, (t.full[i] - t.left[i]) * 5, t.left[i] * 2.5);
          const h = FIRE.groundHeat * life * (0.8 + 0.4 * Math.random());
          const was = block.heat[i];
          if (h > was) {
            block.fire[i] = t.fire[i];
            block.up[i] = 0;
          }
          block.heat[i] = Math.min(FIRE.hottest, Math.max(h, was) + Math.min(h, was) * FIRE.merge);
          fed += h;
          fx += x * h;
          fy += y * h;
          lit = t.fire[i];
        }
        // one roll for whether it catches a px round it this step, then which (thousands of px burn)
        let r = Math.random();
        if (r < spreads) {
          for (const [dx, dy, k] of around) {
            r -= spread * k;
            if (r < 0) {
              this.catchPx(map, x + dx, y + dy, t.fire[i]);
              break;
            }
          }
        }
      }
      if (fed > 0) field.glowAt((fx / fed + 0.5) * ART_SCALE, (fy / fed + 0.5) * ART_SCALE, fed, lit);
      if (shown) {
        const spot = () => ({ x: (t.col + Math.random()) * TILE, y: (t.row + Math.random()) * TILE });
        if (Math.random() < t.burning * FIRE.groundEmbers * g.sparse * step) {
          const s = spot();
          if (this.burningAt(map, s.x, s.y)) Particles.burst('embers', s.x, s.y, { height: 6 });
        }
        if (Math.random() < t.burning * smoke * step) {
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
  // drawn, and the part on screen goes down in one go. the marks shots leave are painted on it too
  // (Marks in guns.js), so burning ground burns paint away
  drawScorch(view, map) {
    const g = this.ground.get(map);
    if (!g && !this.layers?.has(map)) return;
    const layer = this.scorchLayer(map);
    const n = TILE / ART_SCALE;
    const lc = layer.ctx;
    const paint = g?.paint ?? [];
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
    // the part on screen, a tile over each way
    this.drawScorchIn(map, view.left - TILE, view.top - TILE, view.right + TILE * 2, view.bottom + TILE * 2);
  },

  // the scorch picture inside world px x0, y0 to x1, y1 (whole tiles round it), world positions. walls
  // drawn again over what's behind them draw theirs again too (TileMap.drawWallRects())
  drawScorchIn(map, x0, y0, x1, y1) {
    const layer = this.layers?.get(map);
    if (!layer?.any) return;
    const n = TILE / ART_SCALE;
    const c0 = Math.max(map.left, map.colAt(x0));
    const r0 = Math.max(map.top, map.rowAt(y0));
    const c1 = Math.min(map.left + map.cols, map.colAt(x1 - 1) + 1);
    const r1 = Math.min(map.top + map.rows, map.rowAt(y1 - 1) + 1);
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
    // soaked by a water gun (soak()), it won't catch
    if (!isFire(e) || c.dead || !(seconds > 0) || c.soaked > 0) return;
    if (c.burning) {
      c.burning.left = Math.max(c.burning.left, seconds);
      c.burning.damage = Math.max(c.burning.damage, damage);
      return;
    }
    c.burning = { effect: e, left: seconds, damage, tick: FIRE.tick };
    if (e.fireSparks) Particles.burst(e.fireSparks, c.x, c.y + c.h / 2, { height: c.h / 2 });
  },

  // has any of map's ground ever caught fire (Fires.ground)?
  anyGround(map) {
    return (Fires.ground.get(map)?.tiles.size ?? 0) > 0;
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
    if (c.soaked > 0) {
      c.soaked -= dt;
      for (let i = burstsIn(FIRE.drips * Math.min(1, c.soaked), dt); i > 0; i--) Particles.burst('drips', c.x + randomBetween(-c.w / 3, c.w / 3), feet.y, { height: randomBetween(c.h * 0.3, c.h * 0.8) });
    }
    // rolling, it's jumping over what's on the ground
    if (tile?.setsAlight && !c.roll) this.setAlight(c, tile.burnFire, tile.alightFor, tile.burnDamage);
    // ground burning anywhere under their feet (none to look through on a map that's never burnt)
    let ground = null;
    if (map && !c.roll && this.anyGround(map)) for (let x = feet.x - c.w / 3; x <= feet.x + c.w / 3 && !ground; x += ART_SCALE) for (let y = feet.y - 4; y <= feet.y + 2 && !ground; y += ART_SCALE) ground = Fires.burningAt(map, x, y);
    if (ground?.setsAlight) this.setAlight(c, ground, ground.alightFor, ground.burnDamage);
    c.burnGrace = Math.max(0, (c.burnGrace ?? 0) - dt);
    if (!c.burning && !c.burnGrace && !c.roll) {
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

  // splashed by a water gun (guns.js): put out with a hiss, and soaked, so they won't catch for a bit
  soak(c) {
    if (c.burning) {
      Particles.burst('sizzle-steam', c.x, c.y + c.h / 2, { height: c.h / 3 });
      this.out(c);
    }
    c.soaked = FIRE.soaked;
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
    if (!field || field.blocks.size === 0) return null;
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
