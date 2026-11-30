// fire: flames worked out a picture px at a time, never a picture. each frame of a fire is a little
// map of heat on the art's grid: a few tongues of flame side by side, each a teardrop licking up and
// swaying, worn away by the rising air (noise that scrolls up through it), so the tips pinch off and
// bits break away and float up, cooling as they go. the heat is cut into four flat colour bands (edge,
// body, bright, core), tidied so no lone px or specks are left, and drawn at a hand animated frame
// rate, like the rest of the art moves.
//
// ---------- fire is a particle ----------
// every fire is a particle effect with the fire shape (particles/fire.json, campfire-fire,
// spirit-fire...), made and changed in the particle editor like any other. its Colour tab's four
// colours are its bands, edge to core, its Size is how wide it is, and its Fire tab is how its flames
// look and move and what it does where it burns. one effect can be used all over:
//   on the map   bursting it makes little fires that stand where they're put and burn for their
//                Lasts (painted with the mouse in the editor's Particles tab, Fires.paint())
//   objects      "fire": "campfire-fire" on an object's file burns one on it for good (objects.js)
//   tiles        a tile that sets whoever's in it alight burns them with its burnFire (tiles.js)
//   people       burning (Burning, below): flames behind them and round their legs
//   arrows       an arrow through a fire catches it and carries a little one on its head
//
// ---------- what fire does where it is ----------
//   flammable ground (grass, wood: a tile's flammable) a fire on it catches the ground, which burns
//                for the tile's fuel, making more fire, spreads to the flammable tiles next to it and
//                is left scorched for a while (it can't burn again till it's grown back)
//   anything else it burns its Lasts and goes out
//   water        (any liquid that isn't hot) puts it out with a hiss of steam, people too
//   lava         (hot liquids) it burns on
//   people       touching one sets them alight, if its Sets alight is ticked
//   arrows       going through one, they catch it (any fire, objects' too)
//
// ---------- it reacts to what's round it ----------
//   air       anyone walking or rolling past drags the air with them, so it leans their way and
//             springs back up with a wobble, and ducks down a bit while the air rushes past. a
//             burning arrow or person running drags it back behind them
//   swings    a swing through it stokes it: it flares up, burns brighter, throws its Sparks the way it
//             was hit and an object's light flares with it (Fires.lightOf(), lighting.js)
//   arrows    one flying through it parts the flames along its way and kicks up a few sparks
//
// people on fire (Burning) take burnDamage a second in ticks, run with the flames streaming behind
// them, light flammable ground they cross, can set others they bump into alight, burn out three times
// as fast rolling (stop, drop and roll) and go out in water. all of fire stays bright in the dark: the
// lighting paints it as glowing paint (Lighting.drawThings(), lighting.js)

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

  // fire particles: px past one's side that sets someone alight, and seconds one sits on flammable
  // ground before the ground catches
  touch: 6,
  catchAfter: 0.25,
  // painting fire in the editor (Fires.paint()): px dragged between fires, and how fast holding the
  // mouse on one feeds it bigger (its size a second, up to most times it)
  paintEvery: 14,
  feed: 1.5,
  feedMost: 1.8,
  // burning ground: seconds before it can spread, then its chance a second of catching each
  // flammable tile next to it. seconds between the fires it makes, fuel varying by this much either
  // way, and seconds it stays scorched (it can't burn again till then)
  spreadAfter: [1, 2.2],
  spread: 0.4,
  feedEvery: [0.45, 0.9],
  fuelVaries: 0.25,
  scorched: 45,
  // the fires burning ground makes: seconds they last, and how big next to the effect's own size
  groundLife: [1.2, 2.2],
  groundSize: 0.8,
  // the scorch, as px of char then ash (how much of a tile they cover at its worst), how big its
  // blotches are (smaller is bigger), and px it's held back from a side facing ground that's not burnt
  char: '#2b221e',
  ash: '#4d433c',
  charCover: 0.3,
  ashCover: 0.55,
  blotch: 0.16,
  edge: 5,

  // people burning: seconds between damage ticks, how much faster rolling burns it out, their chance
  // a second of setting someone they bump into alight, or flammable ground they're on
  tick: 0.5,
  rollOut: 3,
  bump: 0.8,
  lights: 1.5,
  // the flames behind them (times their width and height) and round their legs, and embers and
  // smoke a second coming off them
  behindWide: 1.9,
  behindTall: 1.45,
  frontWide: 1,
  frontTall: 0.45,
  embers: 6,
  smoke: 2.5,
  // a burning arrow's flame: art px wide, and embers a second off it while it flies
  arrowWide: 6,
  arrowEmbers: 18,
};

// how a fire effect looks at w art px wide: the sizes and settings fireRuns() and stir() work from
function fireLook(e, w) {
  return {
    effect: e,
    width: w,
    height: (w * e.tall) / 100,
    // a small one hasn't room for many
    tongues: Math.max(1, Math.min(e.tongues, Math.round(w / 4))),
    rise: e.rise,
    rough: e.rough,
    stir: e.stir,
    rate: e.flameRate,
  };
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

const Fires = {
  // seconds of fire time, going while the game does (update())
  clock: 0,
  // each placed object's fire state, by the object
  placed: new WeakMap(),
  // the fire particles on the map this frame (update())
  flames: [],
  // each map's burning and scorched ground: "col,row" => { col, row, effect, start, until, next,
  // spreadAt, scorched } (scorched is when it went out, or null while it burns)
  ground: new WeakMap(),

  // a fire's own state: how far it leans (art px at the tip) and how fast, how flared up and ducked
  // down it is, its own time on top of the clock (flares burn faster), its last worked out frame, and
  // the swings and arrows it's already felt
  newState(seed = Math.floor(Math.random() * 1e6)) {
    return { seed, lean: 0, leanSpeed: 0, flare: 0, duck: 0, extra: 0, frame: null, runs: [], felt: new WeakSet() };
  },

  // every frame the game runs (sketch.js): the clock, every fire on screen feels what's round it,
  // burning arrows burn, and the ground burns and spreads
  update(dt, map, view) {
    this.clock += dt;
    const who = [player, ...enemies, ...npcs].filter((c) => !c.dead); // sketch.js
    const near = (x, y) => x > view.left - FIRE.reach && x < view.right + FIRE.reach && y > view.top - FIRE.reach && y < view.bottom + FIRE.reach * 2;
    for (const obj of map.objects) {
      const type = OBJECT_TYPES[obj.type];
      const e = PARTICLE_EFFECTS[type?.fire];
      if (!isFire(e)) continue;
      const { x, y } = this.spotOf(obj, type);
      if (near(x, y)) this.stir(fireLook(e, e.size / ART_SCALE), this.stateOf(obj), dt, x, y, who, arrows);
    }
    this.flames = Particles.list.filter((p) => isFire(p.effect));
    for (const p of this.flames) {
      if (!near(p.x, p.y)) continue;
      p.fire ??= this.newState(Math.floor(p.phase * 1e5));
      this.stir(particleFireLook(p), p.fire, dt, p.x, p.y, who, arrows);
    }
    for (const a of arrows) if (a.burning) this.arrowBurns(a, dt, map);
    this.burnGround(map, dt, view);
  },

  // a fire looking like `look` at x, y (world px, the middle of its base) feels the air of characters
  // (who) moving near it and their swings, and arrows (flying) going through it. air is px/s of wind on
  // it of its own (a burning arrow or person moving drags its flames back)
  stir(look, s, dt, x, y, who, flying, air = 0) {
    const stir = look.stir / 100;
    const halfW = (look.width * ART_SCALE) / 2;
    const tall = look.height * ART_SCALE * (1 + s.flare * FIRE.flareTall);
    let push = air;
    let rush = Math.abs(air) * 0.3;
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
          this.struck(look, s, x, y, Math.atan2(y - c.y, x - c.x), FIRE.flare, FIRE.kick);
        }
      }
    }
    // an arrow low enough to go through it, over the ground it burns on (about as deep as it's wide),
    // catches it
    for (const a of flying) {
      if (s.felt.has(a) || a.stuck !== null || a.sinking) continue;
      if (Math.abs(a.x - x) < halfW + 4 && Math.abs(a.y - y) < halfW + 6 && a.height < tall) {
        s.felt.add(a);
        this.struck(look, s, x, y, a.angle, FIRE.arrowFlare, FIRE.arrowKick);
        if (!a.burning) a.burning = { effect: look.effect, state: this.newState() };
      }
    }
    const most = look.width * FIRE.maxLean;
    const wants = Math.max(-most, Math.min(most, push * FIRE.drag * stir));
    s.leanSpeed += ((wants - s.lean) * FIRE.stiff - s.leanSpeed * FIRE.damp) * dt;
    s.lean += s.leanSpeed * dt;
    s.lean = Math.max(-most * 1.3, Math.min(most * 1.3, s.lean));
    s.duck += (Math.min(FIRE.maxDuck, rush * FIRE.duck * stir) - s.duck) * Math.min(1, dt * 6);
    s.flare -= s.flare * Math.min(1, FIRE.settle * dt);
    s.extra += dt * s.flare * FIRE.flareFast;
  },

  // knocked towards angle (radians) by flare and kick: it flares up, leans away and throws sparks
  struck(look, s, x, y, angle, flare, kick) {
    const stir = look.stir / 100;
    s.flare = Math.min(FIRE.most, s.flare + flare * stir);
    s.leanSpeed += Math.cos(angle) * kick * stir;
    if (look.effect.fireSparks) Particles.burst(look.effect.fireSparks, x, y, { height: look.height * ART_SCALE * 0.4, angle }); // particles.js
  },

  // ---------- objects ----------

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
    const e = PARTICLE_EFFECTS[type.fire];
    if (!isFire(e)) return;
    const { x, y } = this.spotOf(obj, type);
    const s = this.stateOf(obj);
    this.draw(fireLook(e, e.size / ART_SCALE), s, x, y, this.clock + s.extra);
  },

  // world px an object's fire can reach above its base and out to each side, flared right up, so the
  // lighting's box round it fits it (Lighting.things())
  reachOf(type) {
    const e = PARTICLE_EFFECTS[type?.fire];
    if (!isFire(e)) return null;
    // the same box fireRuns() works in, at its biggest
    const w = e.size / ART_SCALE;
    const wide = w * (1 + FIRE.most * FIRE.flareWide);
    const up = ((w * e.tall) / 100) * (1 + FIRE.most * FIRE.flareTall) * 1.4 * ART_SCALE - type.fireY;
    const side = (wide / 2 + w * FIRE.maxLean * 1.3 + FIRE.sway * wide * 1.3 + 4) * ART_SCALE + Math.abs(type.fireX);
    return { up, side };
  },

  // how an object's fire changes its light now (LIGHT_SOURCES.objects in lighting.js): brighter by
  // glow times, and moved x world px with the flames
  lightOf(obj) {
    const s = this.placed.get(obj);
    if (!s) return { glow: 1, x: 0 };
    return { glow: 1 + s.flare * FIRE.flareLight - s.duck, x: s.lean * ART_SCALE * FIRE.lightLean };
  },

  // ---------- drawing ----------

  // a fire looking like `look` at x, y (world px, the middle of its base), time seconds into its life,
  // a picture px at a time, onto ctx (the game's canvas unless given)
  // each frame is drawn once into a little picture of its own (s.pic, firePicture()) at the art's
  // size, then that's stamped down scaled up without blending, since lots of fires each redrawn a px
  // run at a time every frame, twice (the world and the lighting's glowing paint), was slow
  draw(look, s, x, y, time, ctx = drawingContext) {
    const frame = Math.floor(time * look.rate);
    if (frame !== s.frame) {
      s.frame = frame;
      s.runs = fireRuns(look, s, frame / look.rate);
      s.drawn = false;
    }
    if (!s.runs.length) return;
    if (!s.drawn) firePicture(s, look.effect);
    const pic = s.pic;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pic.canvas, 0, 0, pic.w, pic.h, (Math.round(x / ART_SCALE) + pic.x) * ART_SCALE, (Math.round(y / ART_SCALE) + pic.y) * ART_SCALE, pic.w * ART_SCALE, pic.h * ART_SCALE);
    ctx.imageSmoothingEnabled = smooth;
  },

  // a fire particle (ParticleSystem.drawOne() in particles.js), burning down as it fades
  drawParticle(p, ctx) {
    p.fire ??= this.newState(Math.floor(p.phase * 1e5));
    this.draw(particleFireLook(p), p.fire, p.x, p.y - p.z, p.age + p.phase + p.fire.extra, ctx);
  },

  // the fires that aren't standing things (fire particles and burning arrows) on screen, each
  // { y, draw(ctx) }, sorted by where they stand, for the lighting to paint as glowing paint in among
  // the things in front of and behind them (Lighting.drawThings())
  loose(view) {
    const m = 64;
    const on = (x, y) => x > view.left - m && x < view.right + m && y > view.top - m && y < view.bottom + m * 3;
    const list = this.flames.filter((p) => p.age < p.life && on(p.x, p.y)).map((p) => ({ y: p.y, draw: (ctx) => this.drawParticle(p, ctx) }));
    for (const a of arrows) if (a.burning && on(a.x, a.y)) list.push({ y: a.y, draw: (ctx) => this.drawArrow(a, ctx) });
    return list.sort((p, q) => p.y - q.y);
  },

  // a little picture of a fire effect, size px square round x, y (the particle palette and pickers)
  drawArt(e, x, y, size) {
    const look = fireLook(e, 10);
    const runs = fireRuns(look, this.newState(7), 0.45);
    let top = 0;
    for (let i = 1; i < runs.length; i += 4) top = Math.min(top, runs[i]);
    const px = (size * 0.85) / Math.max(look.width * 1.6, 3 - top);
    const ctx = drawingContext;
    const tones = [e.colour, e.colour2, e.colour3, e.colour4];
    const left = x;
    const bottom = y + size * 0.42;
    for (let i = 0; i < runs.length; i += 4) {
      ctx.fillStyle = tones[runs[i + 3]];
      ctx.fillRect(left + runs[i] * px, bottom + runs[i + 1] * px, runs[i + 2] * px, px);
    }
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
  // stands up off the floor so it's sorted in with people, not drawn under them. water puts it out
  // (true: it's gone), and on flammable ground it catches the ground
  burnOn(p, dt, map, system) {
    p.z = Math.max(p.z, 0.01);
    if (!map) return false;
    const col = map.colAt(p.x);
    const row = map.rowAt(p.y);
    const tile = map.get(col, row);
    if (tile?.liquid && !tile.hot) {
      p.age = p.life;
      system.burst('sizzle-steam', p.x, p.y);
      return true;
    }
    if (p.effect.spreads && tile?.flammable && p.age > FIRE.catchAfter && system === Particles) this.catchGround(map, col, row, p.effect);
    return false;
  },

  // ---------- burning ground ----------

  // each map's burning and scorched tiles
  groundOf(map) {
    let tiles = this.ground.get(map);
    if (!tiles) this.ground.set(map, tiles = new Map());
    return tiles;
  },

  // the flammable tile at col, row catches fire effect e, unless it's burning already or scorched.
  // true if it caught
  catchGround(map, col, row, e) {
    const tile = map.get(col, row);
    if (!tile?.flammable || !(tile.fuel > 0)) return false;
    const tiles = this.groundOf(map);
    const key = `${col},${row}`;
    if (tiles.has(key)) return false;
    const fuel = tile.fuel * (1 + randomBetween(-FIRE.fuelVaries, FIRE.fuelVaries)); // utils.js
    tiles.set(key, { col, row, effect: e, start: this.clock, until: this.clock + fuel, next: 0, spreadAt: this.clock + randomBetween(...FIRE.spreadAfter), scorched: null });
    return true;
  },

  // the burning tile at col, row, or null
  burningAt(map, col, row) {
    const rec = this.groundOf(map).get(`${col},${row}`);
    return rec && rec.scorched === null ? rec : null;
  },

  // burning tiles make fire (on screen) and spread to their flammable neighbours, burn out into
  // scorched ground, and scorched ground grows back
  burnGround(map, dt, view) {
    const tiles = this.groundOf(map);
    for (const [key, rec] of tiles) {
      if (rec.scorched !== null) {
        if (this.clock - rec.scorched > FIRE.scorched) tiles.delete(key);
        continue;
      }
      if (this.clock >= rec.until) {
        rec.scorched = this.clock;
        continue;
      }
      const x = rec.col * TILE;
      const y = rec.row * TILE;
      rec.next -= dt;
      if (rec.next <= 0 && x + TILE > view.left - TILE && x < view.right + TILE && y + TILE > view.top - TILE && y < view.bottom + TILE * 2) {
        // ground fires are small and short, so the burning moves on as a front
        Particles.burst(rec.effect, x + randomBetween(4, TILE - 4), y + randomBetween(4, TILE - 4));
        const made = Particles.list[Particles.list.length - 1];
        if (made?.effect === rec.effect) {
          made.life = Math.min(made.life, randomBetween(...FIRE.groundLife));
          made.size *= FIRE.groundSize;
        }
        rec.next = randomBetween(...FIRE.feedEvery);
      }
      if (this.clock >= rec.spreadAt) {
        for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (randomBetween(0, 1) < FIRE.spread * dt) this.catchGround(map, rec.col + dc, rec.row + dr, rec.effect);
        }
      }
    }
  },

  // scorched and burning ground, over the tiles and under everything else (sketch.js): px of char and
  // ash spreading over it as it burns, then breaking up as it grows back. it's one picture over the
  // whole map at the art's size (scorchLayer()), where a tile is only redrawn when its scorch changes,
  // and the part on screen goes down in one go
  drawScorch(view, map) {
    const tiles = this.ground.get(map);
    const layer = this.scorchLayer(map);
    if (!tiles?.size && !layer.drawn.size) return;
    const n = TILE / ART_SCALE;
    const lc = layer.ctx;
    // tiles that have grown back
    for (const key of layer.drawn.keys()) {
      if (tiles?.has(key)) continue;
      const [col, row] = key.split(',').map(Number);
      lc.clearRect((col - map.left) * n, (row - map.top) * n, n, n);
      layer.drawn.delete(key);
    }
    for (const [key, rec] of tiles ?? []) {
      const k = rec.scorched === null ? Math.min(1, (this.clock - rec.start) / Math.max(0.1, rec.until - rec.start)) : 1 - (this.clock - rec.scorched) / FIRE.scorched;
      // which sides face ground that isn't burnt
      let open = 0;
      [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dc, dr], i) => {
        if (!tiles.has(`${rec.col + dc},${rec.row + dr}`)) open |= 1 << i;
      });
      const look = Math.max(0, Math.ceil(k * 12)) * 16 + open;
      if (layer.drawn.get(key) === look) continue;
      layer.drawn.set(key, look);
      drawScorchTile(lc, rec.col, rec.row, (rec.col - map.left) * n, (rec.row - map.top) * n, Math.max(0, Math.ceil(k * 12)), open);
    }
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

  // each map's scorch picture: { canvas, ctx, cols, rows, drawn } (drawn: what each tile was drawn
  // as, "col,row" => step * 16 + its open sides). made again if the map's been resized
  scorchLayer(map) {
    this.layers ??= new WeakMap();
    let layer = this.layers.get(map);
    if (!layer || layer.cols !== map.cols || layer.rows !== map.rows || layer.left !== map.left || layer.top !== map.top) {
      const canvas = document.createElement('canvas');
      const n = TILE / ART_SCALE;
      canvas.width = map.cols * n;
      canvas.height = map.rows * n;
      layer = { canvas, ctx: canvas.getContext('2d'), cols: map.cols, rows: map.rows, left: map.left, top: map.top, drawn: new Map() };
      this.layers.set(map, layer);
    }
    return layer;
  },

  // ---------- burning arrows ----------

  // a burning arrow (Arrow in weapons.js) each frame: its flames stream back while it flies, trailing
  // embers. a liquid puts it out, and coming down on flammable ground it lights it
  arrowBurns(a, dt, map) {
    const b = a.burning;
    const e = b.effect;
    if (a.sinking) {
      Particles.burst('sizzle-steam', a.x, a.y);
      a.burning = null;
      return;
    }
    const look = fireLook(e, FIRE.arrowWide);
    if (a.stuck !== null) {
      if (!b.landed) {
        b.landed = true;
        if (e.spreads) this.catchGround(map, map.colAt(a.x), map.rowAt(a.y), e);
      }
    } else {
      for (let i = burstsIn(FIRE.arrowEmbers, dt); i > 0; i--) Particles.burst('embers', a.x, a.y, { height: a.height });
    }
    this.stir(look, b.state, dt, a.x, a.y, [], [], a.stuck === null ? -Math.cos(a.angle) * a.weapon.arrowSpeed : 0);
  },

  // a burning arrow's flame on its head, going out over the end of its time stuck in something
  drawArrow(a, ctx = drawingContext) {
    const b = a.burning;
    const left = a.stuck === null ? 1 : Math.max(0, 1 - a.stuck / ARROW.stickTime) ** 0.5; // config.js
    if (left <= 0) return;
    const look = fireLook(b.effect, FIRE.arrowWide * (0.4 + 0.6 * left));
    look.height *= left;
    const x = a.x - Math.cos(a.angle) * 4;
    const y = a.y - a.height - Math.sin(a.angle) * 4;
    this.draw(look, b.state, x, y, this.clock + b.state.extra, ctx);
  },
};

// draws a fire's frame (s.runs) into its own picture, s.pic: { canvas, x, y, w, h }, x and y being
// art px from the middle of its base to the picture's top left. its canvas is kept and reused
function firePicture(s, e) {
  const runs = s.runs;
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (let i = 0; i < runs.length; i += 4) {
    left = Math.min(left, runs[i]);
    right = Math.max(right, runs[i] + runs[i + 2]);
    top = Math.min(top, runs[i + 1]);
    bottom = Math.max(bottom, runs[i + 1] + 1);
  }
  const w = right - left;
  const h = bottom - top;
  s.pic ??= { canvas: document.createElement('canvas') };
  const pic = s.pic;
  if (pic.canvas.width < w || pic.canvas.height < h) {
    pic.canvas.width = Math.max(pic.canvas.width, w);
    pic.canvas.height = Math.max(pic.canvas.height, h);
  }
  const ctx = pic.canvas.getContext('2d');
  ctx.clearRect(0, 0, pic.canvas.width, pic.canvas.height);
  const tones = [e.colour, e.colour2, e.colour3, e.colour4];
  for (let i = 0; i < runs.length; i += 4) {
    ctx.fillStyle = tones[runs[i + 3]];
    ctx.fillRect(runs[i] - left, runs[i + 1] - top, runs[i + 2], 1);
  }
  Object.assign(pic, { x: left, y: top, w, h });
  s.drawn = true;
}

// how a fire particle looks now: its size, shrinking down and narrowing as it burns out (fading out)
// and growing as it catches (fading in), flaring up when stoked
function particleFireLook(p) {
  const e = p.effect;
  const left = Math.max(0, Math.min(1, particleAlpha(p) / (e.opacity / 100))); // particles.js
  const look = fireLook(e, Math.max(1, (particleSize(p) / ART_SCALE) * (0.5 + 0.5 * left)));
  look.height *= left ** 0.7;
  return look;
}

// the tile at col, row's scorch at `step` (out of 12) of its worst, into ctx at its art px left, top:
// blotches of char with ash round them, from one smooth field across the whole map so they run on
// from tile to tile, held back from the sides that face ground that hasn't burnt (open: a bit each for
// right, left, down, up) so a burnt patch has a ragged round edge, not a square one
function drawScorchTile(ctx, col, row, left, top, step, open) {
  const n = TILE / ART_SCALE;
  ctx.clearRect(left, top, n, n);
  const k = step / 12;
  if (k <= 0) return;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const gx = col * n + x;
      const gy = row * n + y;
      let v = fireNoise(gx * FIRE.blotch, gy * FIRE.blotch, 53) * 0.8 + fireNoise(gx * 0.45, gy * 0.45, 54) * 0.2;
      // px from each open side
      const near = Math.min(open & 1 ? n - 1 - x : n, open & 2 ? x : n, open & 4 ? n - 1 - y : n, open & 8 ? y : n);
      v += Math.max(0, 1 - near / FIRE.edge) * 0.5;
      if (v < k * FIRE.charCover) ctx.fillStyle = FIRE.char;
      else if (v < k * FIRE.ashCover) ctx.fillStyle = FIRE.ash;
      else continue;
      ctx.fillRect(left + x, top + y, 1, 1);
    }
  }
}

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
    c.burning = { effect: e, left: seconds, damage, tick: FIRE.tick, behind: Fires.newState(), front: Fires.newState() };
    if (e.fireSparks) Particles.burst(e.fireSparks, c.x, c.y + c.h / 2, { height: c.h / 2 });
  },

  // every frame, from the end of Character.checkTile() (character.js): catching fire from where it's
  // standing and whoever it bumps into, then burning: damage in ticks, burning out (faster rolling),
  // going out in water, lighting flammable ground, embers and smoke
  check(c, map, dt) {
    if (c.dead) {
      c.burning = null;
      return;
    }
    const tile = c.tile;
    const feet = { x: c.x, y: c.y + c.h / 2 };
    if (tile?.setsAlight) this.setAlight(c, tile.burnFire, tile.alightFor, tile.burnDamage);
    const ground = c.tileCol !== null && Fires.burningAt(map, c.tileCol, c.tileRow);
    if (ground?.effect.setsAlight) this.setAlight(c, ground.effect, ground.effect.alightFor, ground.effect.burnDamage);
    for (const p of Fires.flames) {
      const e = p.effect;
      if (e.setsAlight && p.age < p.life && Math.hypot(p.x - feet.x, (p.y - feet.y) * 1.5) < p.size / 2 + FIRE.touch) this.setAlight(c, e, e.alightFor, e.burnDamage);
    }
    const b = c.burning;
    if (!b) return;
    if (tile?.liquid && !tile.hot && c.sink > 0.08) {
      Particles.burst('sizzle-steam', feet.x, feet.y, { height: c.h / 3 });
      c.burning = null;
      return;
    }
    b.left -= dt * (c.roll ? FIRE.rollOut : 1);
    if (b.left <= 0) {
      Particles.burst('burn-smoke', feet.x, feet.y, { height: c.h / 2 });
      c.burning = null;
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
    if (b.effect.spreads && tile?.flammable && randomBetween(0, 1) < FIRE.lights * dt) Fires.catchGround(map, c.tileCol, c.tileRow, b.effect);
    for (let i = burstsIn(FIRE.embers, dt); i > 0; i--) Particles.burst('embers', c.x + randomBetween(-c.w / 3, c.w / 3), feet.y, { height: randomBetween(c.h * 0.2, c.h) });
    for (let i = burstsIn(FIRE.smoke, dt); i > 0; i--) Particles.burst('burn-smoke', c.x, feet.y, { height: c.h * 0.8 });
    // running drags the flames back behind them
    const air = -c.velocity.x;
    Fires.stir(this.look(c, 'behind'), b.behind, dt, c.x, feet.y, [], [], air);
    Fires.stir(this.look(c, 'front'), b.front, dt, c.x, feet.y, [], [], air);
  },

  // the flames behind them or round their legs
  look(c, part) {
    const e = c.burning.effect;
    const wide = part === 'behind' ? FIRE.behindWide : FIRE.frontWide;
    const tall = part === 'behind' ? FIRE.behindTall : FIRE.frontTall;
    // dying down over its last second
    const left = Math.min(1, c.burning.left);
    const look = fireLook(e, (c.w * wide * (0.6 + 0.4 * left)) / ART_SCALE);
    look.height = ((c.h * tall) / ART_SCALE) * left;
    return look;
  },

  // its flames behind it or in front (Character.draw()), standing on its feet
  draw(c, part, ctx = drawingContext) {
    const b = c.burning;
    const s = part === 'behind' ? b.behind : b.front;
    Fires.draw(this.look(c, part), s, c.x, c.y + c.h / 2 + (part === 'front' ? 1 : -1), Fires.clock + s.extra, ctx);
  },

  // its flames as glowing paint for the lighting (Lighting.things()): the ones behind it, cut by its
  // body, then the ones in front
  drawGlow(c) {
    const ctx = drawingContext;
    this.draw(c, 'behind');
    ctx.globalCompositeOperation = 'destination-out';
    c.drawBody();
    ctx.globalCompositeOperation = 'source-over';
    this.draw(c, 'front');
  },
};

// one frame of a fire looking like `look` at `time` seconds: its px as runs, [dx, dy, length, band]
// after each other (dy up the screen is below 0), from the middle of its base
function fireRuns(look, s, time) {
  const seed = s.seed;
  const flare = s.flare;
  const H = look.height * (1 + flare * FIRE.flareTall) * (1 - s.duck);
  const W = look.width * (1 + flare * FIRE.flareWide);
  if (H < 1 || W < 1) return [];
  const rise = look.rise * look.height * (1 + flare * FIRE.flareFast);
  const rough = look.rough / 100;
  const hot = flare * FIRE.flareHot;

  // the tongues: where each starts, how tall it is now and how wide
  const n = Math.max(1, Math.round(look.tongues));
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
      for (let k = 0; k < FIRE.bands.length; k++) if (heat > FIRE.bands[k]) b = k;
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
