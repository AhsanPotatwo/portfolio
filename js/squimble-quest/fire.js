// fire: flames worked out a picture px at a time, never a picture or a pile of particles. each frame
// of a fire is a little map of heat on the art's grid: a few tongues of flame side by side, each a
// teardrop licking up and swaying, worn away by the rising air (noise that scrolls up through it), so
// the tips pinch off and bits break away and float up, cooling as they go. the heat is cut into flat
// colour bands (edge, body, bright, core), tidied so no lone px or specks are left, and drawn at a
// hand animated frame rate (rate), like the rest of the art moves.
//
// it reacts to what's round it, since it's only for show and never changes the game:
//   air       anyone walking or rolling past drags the air with them, so it leans their way and
//             springs back up with a wobble, and ducks down a bit while the air rushes past
//   swings    a swing through it stokes it: it flares up, burns brighter, throws sparks the way it was
//             hit and its light flares with it (Fires.lightOf(), lighting.js)
//   arrows    one flying through it parts the flames along its way and kicks up a few sparks
//
// kinds of fire are data, a file each in assets/squimble-quest/fires/ (datafiles.js), with the
// settings in FIRE_DEFAULTS. an object burns one with "fire": "campfire" on its file (objects.js),
// from the middle of its base moved by fireX, fireY. it's drawn with the object (TileMap.drawObject()),
// and stays bright in the dark as glowing paint (Lighting.things() in lighting.js).
//
// a new use (a spell, a burning tile, someone on fire) needs a state from Fires.newState(), stirring
// with Fires.stir() each frame, and drawing with Fires.draw()

const FIRE_DEFAULTS = {
  // art px across its base and tall when it's calm
  width: 12,
  height: 20,
  // how many flames lick up side by side
  tongues: 3,
  // its four colour bands, the cool edge to the white hot core
  colour: '#c2361b',
  colour2: '#f2721f',
  colour3: '#ffc23d',
  colour4: '#fff3c2',
  // frames a second it's drawn at, like a hand animated flame. 60 is smooth
  rate: 12,
  // how fast the air goes up through it, in its height a second, and how much that breaks it up (%)
  rise: 1.6,
  rough: 55,
  // how much air, swings and arrows move it (%)
  stir: 100,
  // the particle effect it throws when struck, or '' for none
  sparks: 'fire-sparks',
};

// the same for every fire
const FIRE = {
  // how heat cuts into the four bands: anything above each is that band or hotter
  bands: [0.02, 0.3, 0.55, 0.78],
  // how much each tongue's tip sways about (times its width), and how tall they're each allowed to
  // grow and shrink on their own (0 to 1)
  sway: 0.22,
  breathe: 0.45,
  // the art px its round bottom goes below the base
  bottom: 2.5,
  // flame bits breaking off a tip: about how often (seconds, a tongue), how long they last and how
  // big they start (times a tongue's width)
  lickEvery: 0.32,
  lickLife: 0.42,
  lickSize: 0.5,
  // world px round it that moving air reaches, and how many art px it leans a px/s of it
  reach: 72,
  drag: 0.05,
  // the spring that stands it back up: how stiff, and how quickly its wobble dies
  stiff: 60,
  damp: 7,
  // most it leans (times its width) and ducks down (0 to 1), and how much it ducks a px/s of air
  maxLean: 0.9,
  maxDuck: 0.3,
  duck: 0.0012,
  // a swing through it: how much it flares (1 is the most one swing gives, flares add up to most)
  // and how hard it's knocked over (art px/s). an arrow is arrowFlare and arrowKick
  flare: 1,
  most: 1.6,
  kick: 45,
  arrowFlare: 0.35,
  arrowKick: 30,
  // how quickly a flare dies down (a second), and how much taller, wider, hotter and faster it is at
  // a flare of 1
  settle: 2.2,
  flareTall: 0.8,
  flareWide: 0.15,
  flareHot: 0.2,
  flareFast: 0.5,
  // its light at a flare of 1: brighter by, and how far it moves with the flames (times the lean)
  flareLight: 0.8,
  lightLean: 0.5,
};

// filled in from the fire files (bottom of this file)
const FIRE_TYPES = {};

function defineFire(name, settings) {
  defineType(FIRE_TYPES, FIRE_DEFAULTS, 'fire', name, settings); // utils.js
  const fire = FIRE_TYPES[name];
  fire.tones = [fire.colour, fire.colour2, fire.colour3, fire.colour4];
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

const Fires = {
  // seconds of fire time, going while the game does (update())
  clock: 0,
  // each placed object's fire state, by the object
  placed: new WeakMap(),

  // a fire's own state: how far it leans (art px at the tip) and how fast, how flared up and ducked
  // down it is, its own time on top of the clock (flares burn faster), its last worked out frame, and
  // the swings and arrows it's already felt
  newState(seed = Math.floor(Math.random() * 1e6)) {
    return { seed, lean: 0, leanSpeed: 0, flare: 0, duck: 0, extra: 0, frame: null, runs: [], felt: new WeakSet() };
  },

  // every frame the game runs (sketch.js): the clock, and every fire on screen feels what's round it
  update(dt, map, view) {
    this.clock += dt;
    const who = [player, ...enemies, ...npcs].filter((c) => !c.dead); // sketch.js
    for (const obj of map.objects) {
      const type = OBJECT_TYPES[obj.type];
      const fire = type && FIRE_TYPES[type.fire];
      if (!fire) continue;
      const { x, y } = this.spotOf(obj, type);
      if (x < view.left - FIRE.reach || x > view.right + FIRE.reach || y < view.top - FIRE.reach || y > view.bottom + FIRE.reach * 2) continue;
      this.stir(fire, this.stateOf(obj), dt, x, y, who, arrows);
    }
  },

  // a fire at x, y (world px, the middle of its base) feels the air of characters (who) moving near it,
  // their swings and arrows going through it
  stir(fire, s, dt, x, y, who, flying) {
    const stir = fire.stir / 100;
    const halfW = (fire.width * ART_SCALE) / 2;
    const tall = fire.height * ART_SCALE * (1 + s.flare * FIRE.flareTall);
    let push = 0;
    let rush = 0;
    for (const c of who) {
      const feet = c.y + c.h / 2;
      const near = Math.max(0, 1 - Math.hypot(c.x - x, feet - y) / (FIRE.reach + halfW));
      if (near > 0) {
        push += c.velocity.x * near;
        rush += Math.hypot(c.velocity.x, c.velocity.y) * near;
      }
      // a swing reaching the middle of the flames stokes it, knocked away from whoever swung
      const swing = c.swing;
      if (swing?.inArc && !swing.windingUp && !s.felt.has(swing)) {
        const midY = y - tall / 3;
        const out = Math.hypot(x - c.x, midY - c.y);
        if (out <= swing.weapon.reach + halfW && (out < halfW || swing.inArc(x, midY))) {
          s.felt.add(swing);
          const away = Math.atan2(y - c.y, x - c.x);
          this.struck(fire, s, x, y, away, FIRE.flare, FIRE.kick);
        }
      }
    }
    // an arrow low enough to go through it, over the ground it burns on (about as deep as it's wide)
    for (const a of flying) {
      if (s.felt.has(a) || a.stuck !== null || a.sinking) continue;
      if (Math.abs(a.x - x) < halfW + 4 && Math.abs(a.y - y) < halfW + 6 && a.height < tall) {
        s.felt.add(a);
        this.struck(fire, s, x, y, a.angle, FIRE.arrowFlare, FIRE.arrowKick);
      }
    }
    const most = fire.width * FIRE.maxLean;
    const wants = Math.max(-most, Math.min(most, push * FIRE.drag * stir));
    s.leanSpeed += ((wants - s.lean) * FIRE.stiff - s.leanSpeed * FIRE.damp) * dt;
    s.lean += s.leanSpeed * dt;
    s.lean = Math.max(-most * 1.3, Math.min(most * 1.3, s.lean));
    s.duck += (Math.min(FIRE.maxDuck, rush * FIRE.duck * stir) - s.duck) * Math.min(1, dt * 6);
    s.flare -= s.flare * Math.min(1, FIRE.settle * dt);
    s.extra += dt * s.flare * FIRE.flareFast;
  },

  // knocked towards angle (radians) by flare and kick: it flares up, leans away and throws sparks
  struck(fire, s, x, y, angle, flare, kick) {
    const stir = fire.stir / 100;
    s.flare = Math.min(FIRE.most, s.flare + flare * stir);
    s.leanSpeed += Math.cos(angle) * kick * stir;
    if (fire.sparks) Particles.burst(fire.sparks, x, y, { height: fire.height * ART_SCALE * 0.4, angle }); // particles.js
  },

  // a placed object's fire state, made the first time it's needed
  stateOf(obj) {
    let s = this.placed.get(obj);
    if (!s) {
      s = this.newState(obj.col * 7919 + obj.row * 104729);
      this.placed.set(obj, s);
    }
    return s;
  },

  // where an object's fire burns: the middle of its base, moved by its fireX, fireY
  spotOf(obj, type) {
    return { x: (obj.col + type.width / 2) * TILE + type.fireX, y: (obj.row + type.height) * TILE + type.fireY };
  },

  // an object's fire, if it has one (TileMap.drawObject() in tilemap.js, Lighting.things())
  drawOn(obj, type) {
    const fire = FIRE_TYPES[type.fire];
    if (!fire) return;
    const { x, y } = this.spotOf(obj, type);
    this.draw(fire, this.stateOf(obj), x, y);
  },

  // world px an object's fire can reach above its base and out to each side, flared right up, so the
  // lighting's box round it fits it (Lighting.things())
  reachOf(type) {
    const fire = FIRE_TYPES[type?.fire];
    if (!fire) return null;
    // the same box fireRuns() works in, at its biggest
    const wide = fire.width * (1 + FIRE.most * FIRE.flareWide);
    const up = fire.height * (1 + FIRE.most * FIRE.flareTall) * 1.4 * ART_SCALE - type.fireY;
    const side = (wide / 2 + fire.width * FIRE.maxLean * 1.3 + FIRE.sway * wide * 1.3 + 4) * ART_SCALE + Math.abs(type.fireX);
    return { up, side };
  },

  // how an object's fire changes its light now (LIGHT_SOURCES.objects in lighting.js): brighter by
  // glow times, and moved x world px with the flames
  lightOf(obj) {
    const s = this.placed.get(obj);
    if (!s) return { glow: 1, x: 0 };
    return { glow: 1 + s.flare * FIRE.flareLight - s.duck, x: s.lean * ART_SCALE * FIRE.lightLean };
  },

  // fire at x, y (world px, the middle of its base), a picture px at a time
  draw(fire, s, x, y) {
    const time = this.clock + s.extra;
    const frame = Math.floor(time * fire.rate);
    if (frame !== s.frame) {
      s.frame = frame;
      s.runs = fireRuns(fire, s, frame / fire.rate);
    }
    const ctx = drawingContext;
    const was = ctx.fillStyle;
    const cx = Math.round(x / ART_SCALE);
    const cy = Math.round(y / ART_SCALE);
    const runs = s.runs;
    for (let i = 0; i < runs.length; i += 4) {
      ctx.fillStyle = fire.tones[runs[i + 3]];
      ctx.fillRect((cx + runs[i]) * ART_SCALE, (cy + runs[i + 1]) * ART_SCALE, runs[i + 2] * ART_SCALE, ART_SCALE);
    }
    ctx.fillStyle = was;
  },
};

// one frame of a fire at `time` seconds: its px as runs, [dx, dy, length, band] after each other (dy
// up the screen is below 0), from the middle of its base
function fireRuns(fire, s, time) {
  const seed = s.seed;
  const flare = s.flare;
  const H = fire.height * (1 + flare * FIRE.flareTall) * (1 - s.duck);
  const W = fire.width * (1 + flare * FIRE.flareWide);
  const rise = fire.rise * fire.height * (1 + flare * FIRE.flareFast);
  const rough = fire.rough / 100;
  const hot = flare * FIRE.flareHot;

  // the tongues: where each starts, how tall it is now and how wide
  const n = Math.max(1, Math.round(fire.tongues));
  const r = (W / n) * 0.7;
  const tongues = [];
  for (let i = 0; i < n; i++) {
    const x0 = n === 1 ? 0 : (i / (n - 1) - 0.5) * (W - r * 1.4);
    // the middle ones taller, and each growing and shrinking on its own
    const middle = 1 - (0.35 * Math.abs(x0)) / Math.max(1, W / 2);
    const own = 1 - FIRE.breathe + FIRE.breathe * fireNoise(time * 1.3, i * 3.7, seed + 11);
    tongues.push({ x0, h: Math.max(2, H * middle * own), r: r * (i % 2 ? 0.9 : 1), i });
  }
  // where a tongue is across at height y (art px up from the base)
  const centre = (t, y) => {
    const v = Math.max(0, Math.min(1.3, y / t.h));
    const sway = (fireNoise(time * 1.7 - y * 0.09, t.i * 5.3, seed + 23) - 0.5) * 2 * FIRE.sway * W * v;
    // leaning most at its tip, and bits breaking off it go straight up from there
    return t.x0 * (1 - 0.2 * Math.min(1, v)) + sway + s.lean * Math.min(1, v) ** 2;
  };

  // bits breaking off the tips: each tongue makes one every lickEvery or so (more when flared up),
  // which rises from its tip, shrinking and cooling to the edge's colour until it's gone
  const licks = [];
  const every = FIRE.lickEvery / (1 + flare);
  for (const t of tongues) {
    const offset = surfaceHash(t.i, seed, 31) * every;
    const newest = Math.floor((time + offset) / every);
    for (let k = newest; k > newest - Math.ceil(FIRE.lickLife / every) - 1; k--) {
      const born = k * every - offset + surfaceHash(k, t.i, seed) * every * 0.6;
      const age = (time - born) / FIRE.lickLife;
      if (age < 0 || age >= 1 || surfaceHash(k, t.i, seed + 1) < 0.25) continue;
      const y = t.h * 0.78 + age * rise * FIRE.lickLife;
      licks.push({ x: centre(t, y), y, r: Math.max(0.6, t.r * FIRE.lickSize * (1 - age * 0.8)), heat: 0.62 - age * 0.55 });
    }
  }

  // the heat of every px in a box round it, then each px's band (-1 for none)
  const reachX = Math.ceil(W / 2 + Math.abs(s.lean) + FIRE.sway * W + 3);
  const top = Math.ceil(H * 1.35 + rise * FIRE.lickLife + 2);
  const bottom = Math.ceil(FIRE.bottom);
  const cols = reachX * 2 + 1;
  const rows = top + bottom + 1;
  const band = new Int8Array(cols * rows).fill(-1);
  // how deep into the flames (art px in from their edge) the white core starts, and how much less
  // being further down from the top counts than being in from the side, since flames are tall
  const deep = r * 1.6;
  const downward = 0.6;
  // first how far each px is in from the side of the flames' outline, 0 outside
  const side = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    const y = top - row;
    // the outline on this row: each tongue's span (round at the bottom, then a teardrop narrowing to
    // its tip), joined where they overlap, so the bands nest inside the whole fire rather than
    // striping each tongue
    const spans = [];
    for (const t of tongues) {
      const v = y / t.h;
      if (v > 1) continue;
      const half = y < 0 ? t.r * 0.8 * Math.sqrt(Math.max(0, 1 - (y / FIRE.bottom) ** 2)) : t.r * (1 - v) ** 0.65 * (0.78 + 0.22 * Math.min(1, v * 4));
      if (half <= 0) continue;
      const c = centre(t, y);
      spans.push([c - half, c + half]);
    }
    spans.sort((a, b) => a[0] - b[0]);
    const joined = [];
    for (const span of spans) {
      const last = joined[joined.length - 1];
      if (last && span[0] <= last[1]) last[1] = Math.max(last[1], span[1]);
      else joined.push(span);
    }
    for (let col = 0; col < cols; col++) {
      const mid = col - reachX + 0.5;
      for (const [from, to] of joined) if (mid > from && mid < to) side[row * cols + col] = Math.min(mid - from, to - mid);
    }
  }
  // then how far down from the top edge, so the inner bands follow the tongues' tips too
  const down = new Float32Array(cols * rows);
  for (let col = 0; col < cols; col++) {
    let inside = 0;
    for (let row = 0; row < rows; row++) {
      inside = side[row * cols + col] > 0 ? inside + 1 : 0;
      down[row * cols + col] = inside - 0.5;
    }
  }
  for (let row = 0; row < rows; row++) {
    const y = top - row;
    // cooler going up, and along the round bottom
    const cool = (1 - 0.6 * Math.max(0, y / H)) * Math.min(1, (y + FIRE.bottom + 0.5) / 2);
    for (let col = 0; col < cols; col++) {
      const x = col - reachX;
      const i = row * cols + col;
      let heat = side[i] > 0 ? (Math.min(side[i], down[i] * downward) / deep) * cool : 0;
      for (const lick of licks) {
        // a little flame of its own: round below its middle, a point above
        const above = (y - lick.y) / (lick.r * 2.2);
        const half = above > 0 ? lick.r * (1 - above) : lick.r * Math.sqrt(Math.max(0, 1 - (above * 2.2) ** 2));
        const d = half > 0 ? Math.abs(x + 0.5 - lick.x) / half : 1;
        if (d < 1 && lick.heat * (1.3 - d) > heat) heat = lick.heat * (1.3 - d);
      }
      if (heat <= 0) continue;
      // the rising air wearing it away, more the higher up
      const up = Math.max(0, y / H);
      const worn = fireNoise(x * 0.3, (y - time * rise) * 0.22, seed) * 0.7 + fireNoise(x * 0.7, (y - time * rise * 1.3) * 0.5, seed + 7) * 0.3;
      heat += hot - rough * (worn - 0.38) * (0.25 + up);
      let b = -1;
      for (let i = 0; i < FIRE.bands.length; i++) if (heat > FIRE.bands[i]) b = i;
      band[i] = b;
    }
  }
  tidyFire(band, cols, rows);

  const runs = [];
  for (let row = 0; row < rows; row++) {
    let start = -1;
    let was = -1;
    for (let col = 0; col <= cols; col++) {
      const b = col < cols ? band[row * cols + col] : -1;
      if (b !== was) {
        if (was >= 0) runs.push(start - reachX, row - top, col - start, was);
        start = col;
        was = b;
      }
    }
  }
  return runs;
}

// tidies a fire's bands the way you'd clean up pixel art: lone px go, and so do px hanging on by one
// side unless they're a tip pointing up off the px below (over and over until none are left, so a plus
// loses its arms, then its middle, then what's left), and a speck of one band inside another takes its
// neighbours'
function tidyFire(band, cols, rows) {
  const at = (col, row) => (col < 0 || row < 0 || col >= cols || row >= rows ? -1 : band[row * cols + col]);
  for (let drop = [null]; drop.length > 0;) {
    drop = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        if (band[row * cols + col] < 0) continue;
        const below = at(col, row + 1) >= 0;
        const sides = (at(col - 1, row) >= 0) + (at(col + 1, row) >= 0) + (at(col, row - 1) >= 0) + below;
        if (sides === 0 || (sides === 1 && !below)) drop.push(row * cols + col);
      }
    }
    for (const i of drop) band[i] = -1;
  }
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const b = band[row * cols + col];
      if (b < 0) continue;
      const round = [at(col - 1, row), at(col + 1, row), at(col, row - 1), at(col, row + 1)].filter((n) => n >= 0);
      const high = Math.max(...round);
      const low = Math.min(...round);
      if (b > high) band[row * cols + col] = high;
      else if (b < low) band[row * cols + col] = low;
    }
  }
}

DataFiles.register('fire', {
  define: defineFire,
  names: () => Object.keys(FIRE_TYPES),
  toData: (name) => typeToData(FIRE_TYPES[name], FIRE_DEFAULTS), // utils.js
});
