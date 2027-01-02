// the water gun (items/water-gun.json): held down it sprays a stream of water that lands right where you point,
// near or far, up to its reach. it hurts nobody, puts out fire, washes paint off, gives people a shove and leaves the
// ground and walls wet for a while (Wet, at the bottom). fireGun() in guns.js calls Water.spray(). the elixir pistol's stream is
// one of these too, in its own colours and with its own trail (elixirgun.js)
//
// the stream's a row of drops (Drop), one a frame, each joined up to the one out before it. each flies on its own (an
// Arrow: walls, people, liquids) from the nozzle to the spot it was aimed at, falling as it goes. they share a hose
// (Water.hose()), which is what keeps the stream steady while you walk: drops fly measured from whoever's squirting, not
// from the ground, so walking moves the whole stream along together instead of throwing each drop its own way. by the
// nozzle it's held right to the gun, and further along it follows a smoothed out version of how they move, so it always
// comes out of the nozzle, lands on the crosshair and only ever bends gently. let go and it flies on by itself
//
// it's drawn an art px at a time (Water.drawBit()). its lumps, streaks and glints are stuck to the water, by how many
// px of it had come out first (flow), so they rush along with it

// px, px/s and seconds unless said. gravity pulls it down, more if it's too little to land it where it's aimed.
// pressure builds up over build after squeezing the trigger, from weakest of full, so it reaches out to where it lands.
// gap is the longest between drops that's still one stream, nearest the closest past the nozzle it lands, trail how long
// the far end takes to catch up as its owner sets off or stops, turn how long
// it takes to swing round after the aim, and sway how much of the weapon's spread it wanders.
//
// how it looks, in art px: wide is how thick it is at the nozzle and how thick it's spread to by `spreads` of its reach,
// lumps how much thicker or thinner its lumps are, breakUp how far along (0 to 1) it starts coming apart, joins the
// furthest apart (px) two drops can be and still join, and beads how many drops have a bead flying beside the stream
//
// what it does, in art px: wash is how far either side of where a drop lands it washes paint off, run how far down a
// wall, washes the chance it takes each px of paint in reach, and into how many more washes on into a wall it goes.
// douse is how far round where one lands it puts fire out (px), paintOff the chance a drop washes a splat off someone.
// splashEvery and dropsEvery are between splashes and bursts of drops where it lands (beadsEvery in elixir), splash how long one takes
const WATER = {
  gravity: 230, build: 0.16, weakest: 0.35, gap: 0.12, nearest: 16, trail: 0.11, turn: 0.045, sway: 0.3,
  wide: [2.4, 4.6], spreads: 0.4, lumps: 2.6, breakUp: 0.66, joins: 44, beads: 0.3,
  wash: 3, run: 7, washes: 0.5, into: 2, douse: 10, paintOff: 0.25,
  splashEvery: 0.045, dropsEvery: 0.05, beadsEvery: 0.1, splash: 0.26, soundEvery: 0.1,
};

// foam's the white of glints and splashes, light its lit side, body the water (you can see the ground through it),
// deep the darker streaks in it, and under its shaded side
const WATER_COLOURS = {
  foam: '#f6fcff', light: '#c3e8fb', body: 'rgba(122, 193, 238, 0.86)', deep: 'rgba(88, 160, 216, 0.9)', under: 'rgba(63, 127, 190, 0.92)',
  shadow: 'rgba(0, 0, 0, 0.16)',
};

// one drop of the stream
class Drop extends Bullet {
  // out of hose, to come down at aim on the floor ({ x, y } from its owner)
  constructor(owner, weapon, angle, hose, aim) {
    super(owner, weapon, angle, 'water');
    this.elixir = weapon.attack === 'elixir'; // elixirgun.js
    this.hose = hose;
    this.way = angle;
    this.start = { ...hose.nozzle };
    this.aim = aim;
    this.far = Math.hypot(aim.x - this.start.x, aim.y - this.start.y);
    // seconds it takes, how long it's been going, and when it came out, by the hose's clock
    this.time = this.far / weapon.arrowSpeed;
    this.age = 0;
    this.born = hose.age;
    this.prev = null;
    this.high = hose.nozzle.h;
    // it ends by coming down (land()), never by how far it's gone
    this.weapon = { ...weapon, reach: Infinity };
    // seconds into its splash, and whether that's against something upright, or null for none
    this.splash = null;
    this.upright = false;
  }

  // 0 to 1, how far along its way it is
  get along() {
    return Math.min(1, this.age / this.time);
  }

  update(dt, world) {
    if (this.done) return this.splash !== null && (this.splash += dt) < WATER.splash;
    this.age += dt;
    Water.move(this.hose, this.born + this.age);
    const from = { x: this.x, y: this.y - this.height };
    const { nozzle, at, eased } = this.hose;
    const t = this.along;
    // how much the gun still has hold of it
    const held = (1 - t) ** 2;
    this.high = Math.max(0.01, nozzle.h * held + this.start.h * (1 - held)) * Water.fall(this, t);
    const to = (k) => lerp(this.start[k], this.aim[k], t) + (nozzle[k] - this.start[k]) * held + lerp(eased[k], at[k], held);
    this.flyTo(to('x'), to('y'), world);
    if (!this.done) Water.through(this, world.map, from);
    if (!this.done && t >= 1) this.land(world.map);
    return !this.done || this.splash !== null;
  }

  // straight to world x, y on the floor, unless something's in the way
  flyTo(x, y, world) {
    const [dx, dy] = [x - this.x, y - this.y];
    // the way it's moving, which isn't quite the way it's squirted if they're walking
    this.angle = Math.atan2(dy, dx);
    super.update(Math.hypot(dx, dy) / this.weapon.arrowSpeed, world);
    this.angle = this.way;
  }

  fall() {
    return this.high / this.startHeight;
  }

  // it splashes anyone but whoever squirted it, friend or not
  targets(world) {
    return [...new Set([...super.targets(world), ...(world.characters ?? [])])].filter((c) => c !== this.owner && !c.dead);
  }

  strike(target) {
    this.end(true);
    Water.soak(this, target);
  }

  stick(map) {
    this.end(true);
    Water.wall(this, map);
  }

  land(map) {
    const tile = this.inPreview ? null : map.get(map.colAt(this.x), map.rowAt(this.y));
    this.height = 0;
    this.end(false, !tile?.liquid && !tile?.pit);
    if (!this.inPreview && !tile?.pit) Water.floor(this, map, tile);
  }

  // gone, with a splash if it's time for another (shows), upright against a wall or someone
  end(upright, shows = true) {
    this.done = true;
    // for what looks out for shots (tactics.js)
    this.stuck = 0;
    this.upright = upright;
    // or every drop since they started would be kept
    this.prev = null;
    // (elixir only throws up beads)
    if (shows && !this.elixir && Water.every(this.hose, 'splashed', WATER.splashEvery)) this.splash = 0;
  }

  // the stream's shadow starts where its owner's gun's does, and comes to its own spot (Arrow.shadowSpot())
  shadowSpot(x, y, h = this.height) {
    const off = this.owner.h / 2 - this.hose.nozzle.y;
    const up = Math.max(0, h + off * Math.max(0, 1 - this.along * (off < 0 ? 4 : 1)));
    return { x, y: y - h + up, h: up };
  }

  shadowLines() {
    if (this.done || this.over) return [];
    return Water.bits(this).filter(({ a, b }) => Water.wide((a.flow + b.flow) / 2, b.far) >= 1)
      .map(({ a, b }) => ({ from: this.shadowSpot(a.x, a.floor, a.floor - a.y), to: this.shadowSpot(b.x, b.floor, b.floor - b.y), thick: Math.round(Water.wide(b.flow, b.far)) * ART_SCALE, owner: this }));
  }

  draw() {
    if (this.done) Water.drawSplash(this);
    else Water.draw(this);
  }
}

const Water = {
  // ---------- squirting ----------

  // the next drop out of owner's gun (fireGun() in guns.js), stray radians off their aim
  spray(owner, hit, world, stray) {
    owner.shotAt = millis();
    const angle = owner.aimAngle + stray;
    owner.pushTowards(angle + Math.PI, hit.recoil);
    const drop = this.drop(owner, hit, angle);
    if (this.every(drop.hose, 'heard', WATER.soundEvery)) weaponSound(owner, hit.attackSound, hit, heaviness(hit)); // weapons.js
    // from them out to the nozzle first, so someone right up against the gun gets wet too
    const { h } = drop.hose.nozzle;
    const x = owner.x + drop.hose.nozzle.x;
    const y = owner.y + drop.hose.nozzle.y;
    drop.high = h;
    if (!owner.inPreview) drop.flyTo(x, y, world);
    Object.assign(drop, { x, y, height: h });
    if (!drop.done || drop.splash !== null) world.arrows.push(drop);
  },

  // a drop for where owner's pointing, joined to the one before it if they've not let go since
  drop(owner, hit, angle) {
    const hose = this.hose(owner, hit);
    const { nozzle } = hose;
    // what they're pointing at, if that's past the nozzle
    const clear = gunHold(owner, hit) + gunLength(hit) + (hit.attack === 'elixir' ? ELIXIR_STREAM : WATER).nearest;
    const reach = Math.min(Math.max(clear, owner.aimDistance ?? Infinity), hit.reach + clear);
    // swung round over a moment, so a flick of the mouse whips it round like a hose instead of putting a corner in it
    const k = 1 - Math.exp(-(hose.age - (hose.swung?.at ?? -Infinity)) / WATER.turn);
    const was = hose.swung ?? { angle, reach };
    hose.swung = { at: hose.age, angle: was.angle + angleDifference(angle, was.angle) * k, reach: lerp(was.reach, reach, k) }; // utils.js
    const [way, far] = [hose.swung.angle, hose.swung.reach];
    let dx = Math.cos(way) * far - nozzle.x;
    let dy = Math.sin(way) * far - nozzle.y;
    // no further than it reaches, and less while the pressure builds
    const pressure = WATER.weakest + (1 - WATER.weakest) * Math.min(1, hose.age / WATER.build);
    const short = Math.min(1, hit.reach / Math.hypot(dx, dy)) * pressure;
    [dx, dy] = [dx * short, dy * short];
    // it wanders a bit, slowly
    const sway = radians(hit.spread) * WATER.sway * (0.65 * Math.sin(hose.age * 5.2) + 0.35 * Math.sin(hose.age * 11.6 + 1.7));
    const drop = new Drop(owner, hit, way, hose, { x: nozzle.x + dx - dy * sway, y: nozzle.y + dy + dx * sway });
    drop.pressure = pressure;
    drop.prev = hose.newest;
    // how much of the stream it is, seconds, and which one
    drop.lasts = drop.prev ? Math.min(WATER.gap, drop.born - drop.prev.born) : hit.cooldown;
    drop.count = hose.drops = (hose.drops ?? 0) + 1;
    hose.newest = drop;
    return drop;
  },

  // owner's stream, a new one if they'd let go: at is where they are, eased that smoothed out and going how fast that's
  // moving, nozzle where its end is from them, its spot on the floor and how high (h) it is over that, and age its clock,
  // seconds
  hose(owner, weapon) {
    let { hose } = owner;
    if (!hose?.on || millis() - hose.fed > WATER.gap * 1000) {
      const { x = 0, y = 0 } = owner.velocity ?? {};
      hose = owner.hose = { owner, weapon, on: true, age: 0, newest: null, eased: { x: owner.x, y: owner.y }, going: { x, y } };
    }
    Object.assign(hose, { fed: millis(), at: { x: owner.x, y: owner.y }, nozzle: this.nozzle(owner, weapon) });
    return hose;
  },

  nozzle(owner, weapon) {
    const bore = gunBore(owner, weapon);
    const y = gunMuzzle(owner, weapon).y + feetBelowCentre(owner.settings);
    const h = Math.max(1, y - bore.y);
    // (down by the surface its spot's a bit further down the screen, so it's still drawn coming out of the barrel)
    return { x: bore.x - owner.x, y: bore.y + h - owner.y, h };
  },

  // moves hose on to when its clock says until. every drop asks, and the first one each frame does it
  move(hose, until) {
    const dt = until - hose.age;
    if (dt < 1e-6) return;
    hose.age = until;
    const { owner, at, eased, going } = hose;
    if (hose.on && (owner.dead || owner.hose !== hose || millis() - hose.fed > WATER.gap * 1000)) {
      hose.on = false;
      // what's left in the nozzle dribbles out
      if (!owner.inPreview) Particles.burst(hose.weapon.attack === 'elixir' ? 'elixir-drips' : 'drips', at.x + hose.nozzle.x, at.y + hose.nozzle.y, { height: hose.nozzle.h });
    }
    const k = 1 - Math.exp(-dt / WATER.trail);
    if (hose.on) {
      // how fast they've really gone, which isn't what they're trying to against a wall
      going.x += ((owner.x - (hose.was?.x ?? owner.x - going.x * dt)) / dt - going.x) * k;
      going.y += ((owner.y - (hose.was?.y ?? owner.y - going.y * dt)) / dt - going.y) * k;
      hose.was = { x: owner.x, y: owner.y };
      Object.assign(at, hose.was);
      hose.nozzle = this.nozzle(owner, hose.weapon);
    } else {
      at.x += going.x * dt;
      at.y += going.y * dt;
    }
    for (const way of ['x', 'y']) {
      eased[way] += going[way] * dt;
      eased[way] += (at[way] - eased[way]) * k;
    }
  },

  // has it been `seconds` of hose's clock since this last said yes for `what`?
  every(hose, what, seconds) {
    if (hose.age - (hose[what] ?? -Infinity) < seconds) return false;
    hose[what] = hose.age;
    return true;
  },

  // how high a drop is t of the way along (0 to 1), as a part of how high it started: flung out about level, it comes down
  // on the floor at t = 1
  fall(drop, t) {
    const h = Math.max(1, drop.start.h);
    const T = drop.time;
    const g = Math.max(WATER.gravity, (2 * h) / (T * T));
    const up = ((g * T * T) / 2 - h) / T;
    const at = t * T;
    return Math.max(0, h + up * at - (g * at * at) / 2) / h;
  },

  // ---------- what it does ----------

  // a drop's tip flying from `from` to where it is now, through a hot cell of the map's fire: it's put out round where
  // that bit of fire stands, and the drop's used up
  through(drop, map, from) {
    if (drop.inPreview || typeof Fires === 'undefined') return;
    const field = Particles.fireField;
    if (!field?.blocks.size) return;
    const x = drop.x;
    const y = drop.y - drop.height;
    const n = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / ART_SCALE));
    for (let k = 1; k <= n; k++) {
      const ax = Math.floor((from.x + ((x - from.x) * k) / n) / ART_SCALE);
      const ay = Math.floor((from.y + ((y - from.y) * k) / n) / ART_SCALE);
      const cell = field.cellAt(ax, ay);
      if (!cell || cell.heat < FIRE.bands[1]) continue;
      drop.end(true, false);
      const base = (ay + cell.up + 0.5) * ART_SCALE;
      this.douse(drop, map, (ax + 0.5) * ART_SCALE, base, base - (ay + 0.5) * ART_SCALE);
      return;
    }
  },

  // puts out fire round world x, y on the floor, steaming if there was any and throwing up drops of water if not, height px up
  douse(drop, map, x, y, height = 0) {
    Plants.landed('water', x, y); // plants.js
    const hissed = typeof Fires !== 'undefined' && Fires.douse(map, x, y, WATER.douse);
    if (!this.every(drop.hose, 'dropped', drop.elixir ? WATER.beadsEvery : WATER.dropsEvery)) return;
    if (hissed) Particles.burst('sizzle-steam', x, y, { height });
    else if (drop.elixir) Particles.burst('elixir-beads', x, y, { height });
    // back off a wall, and on past where it comes down on the floor
    else Particles.burst('water-gun-splash', x, y, { height, angle: drop.way + (height > 1 ? Math.PI : 0) });
  },

  // come down on tile: into a liquid (steaming in a hot one; in elixir the splash falls up instead of down, and rings of
  // colour open in its film), or on the floor, which gets wet
  floor(drop, map, tile) {
    const { x, y } = drop;
    if (tile?.liquid) {
      if (!this.every(drop.hose, 'dropped', tile.sheen ? WATER.beadsEvery : WATER.dropsEvery)) return;
      if (typeof Surface !== 'undefined') {
        if (tile.sheen) Surface.stir(x, y); // surface.js
        else Surface.plop(tile, x, y, ART_SCALE * 2, map);
        if (drop.elixir && !tile.sheen && !tile.hot) Blooms.feed(tile, x, y); // elixirgun.js
      }
      Particles.burst(tile.hot ? 'sizzle-steam' : tile.sheen || drop.elixir ? 'elixir-beads' : 'water-gun-splash', x, y, { angle: drop.way });
      return;
    }
    this.douse(drop, map, x, y);
    if (typeof Fires !== 'undefined') Marks.wash(map, x, y, WATER.wash); // guns.js
    if (drop.elixir) return ElixirTrail.floor(map, x, y, drop.pressure);
    ElixirTrail.wash(map, x, y, WATER.wash * 2);
    Wet.floor(map, x, y, drop.pressure);
  },

  // stopped by a wall or object: washes the paint round there, running down below it and on into it the way it was going (as
  // far as a paintball's splat is flung), and puts out fire at its foot
  wall(drop, map) {
    if (drop.inPreview) return;
    const [cos, sin] = [Math.cos(drop.way), Math.sin(drop.way)];
    // a px on, inside what stopped it
    const tip = { x: drop.x + cos * ART_SCALE, y: drop.y - drop.height + sin * ART_SCALE };
    const obj = solidObjectAt(map, drop.x + cos * ART_SCALE, drop.y + sin * ART_SCALE);
    for (let k = 0; k <= WATER.into; k++) {
      const x = tip.x + cos * k * WATER.wash * 2 * ART_SCALE;
      const y = tip.y + sin * 0.35 * k * WATER.wash * 2 * ART_SCALE;
      if (obj) washObject(obj, x, y, WATER.wash, WATER.run);
      else if (typeof Fires !== 'undefined') Marks.wash(map, x, y, WATER.wash, WATER.run);
    }
    if (drop.elixir) {
      // splashes on into it like a paintball, and back onto the floor at its foot
      const into = Math.random() * WATER.into * WATER.wash * 2 * ART_SCALE;
      const at = [tip.x + cos * into, tip.y + sin * 0.35 * into];
      if (obj) ElixirTrail.object(map, obj, ...at);
      else ElixirTrail.wall(map, ...at);
      if (Math.random() < 0.3) ElixirTrail.floor(map, drop.x, drop.y, 0.7);
    } else if (obj) ElixirTrail.washThing(obj, tip.x, tip.y, WATER.wash * 2);
    else {
      ElixirTrail.wash(map, tip.x, tip.y, WATER.wash * 2);
      Wet.wall(map, tip.x, tip.y);
    }
    this.douse(drop, map, drop.x, drop.y, drop.height);
  },

  // splashes someone, which the stream stops at: a little shove the way it was going, put out and soaked (fire.js), and maybe
  // a splat of their paint washed off. elixir heals them
  soak(drop, target) {
    target.soothe(drop.weapon.heal, drop.lasts);
    target.pushTowards(drop.way, drop.weapon.knockback * (target.settings.knockbackTaken ?? 1));
    if (target.paint && Math.random() < WATER.paintOff) {
      target.paint.shift();
      if (!target.paint.length) target.paint = null;
    }
    if (drop.inPreview) return;
    if (typeof Burning !== 'undefined') Burning.soak(target);
    const feet = target.y + feetBelowCentre(target.settings);
    if (this.every(drop.hose, 'dropped', drop.elixir ? WATER.beadsEvery : WATER.dropsEvery)) Particles.burst(drop.elixir ? 'elixir-beads' : 'water-gun-splash', drop.x, feet, { height: feet - (drop.y - drop.height), angle: drop.way + Math.PI });
  },

  // ---------- how it looks ----------

  // a drop's bits of the stream, each from a to b: { x, y (where it's drawn), floor (the floor under it), flow (art px of water
  // that had come out before it), far (0 to 1, how much of the gun's reach it's flown) }. on to the drop out before it, or
  // where that came down, and for the newest back to the nozzle too
  bits(drop) {
    const { hose } = drop;
    const speed = drop.weapon.arrowSpeed;
    const end = (d) => ({ x: d.x, y: d.y - d.height, floor: d.y, flow: (d.born * speed) / ART_SCALE, far: (d.age * speed) / hose.weapon.reach });
    const at = end(drop);
    const bits = [];
    if (hose.newest === drop && hose.on) {
      const { h } = hose.nozzle;
      const x = hose.at.x + hose.nozzle.x;
      const y = hose.at.y + hose.nozzle.y;
      bits.push({ a: { x, y: y - h, floor: y, flow: (hose.age * speed) / ART_SCALE, far: 0 }, b: at });
    }
    if (drop.prev) {
      const ahead = end(drop.prev);
      if (Math.hypot(ahead.x - at.x, ahead.y - at.y) <= WATER.joins) bits.push({ a: at, b: ahead });
    }
    // on its own, from a quick tap or at the front, it's a little blob
    if (!bits.length || !drop.prev) bits.push({ a: at, b: { ...at, x: at.x + Math.cos(drop.way) * ART_SCALE * 3, y: at.y + Math.sin(drop.way) * ART_SCALE * 3, flow: at.flow - 3 } });
    return bits;
  },

  // smooth ups and downs along the water, 0 to 1, one every `every` art px of it
  ripple(flow, every, seed) {
    const at = flow / every;
    const i = Math.floor(at);
    const f = at - i;
    return lerp(arrowHash(i, seed), arrowHash(i + 1, seed), f * f * (3 - 2 * f)); // weapons.js
  },

  // how thick it is, art px: spreading out as it goes, in lumps, and coming apart into them near the end
  wide(flow, far) {
    const [from, to] = WATER.wide;
    const out = Math.min(1, far / WATER.spreads);
    const lump = (this.ripple(flow, 7, 1) - 0.5) * WATER.lumps * out;
    const apart = Math.max(0, (far - WATER.breakUp) / (1 - WATER.breakUp));
    const whole = apart ? constrain((this.ripple(flow, 6, 2) - apart * 0.6) * 4 + 0.4, 0, 1) : 1;
    return (from + (to - from) * out + lump) * whole;
  },

  draw(drop) {
    const bits = this.bits(drop);
    if (drop.height > 1 && !drop.over && !drop.lit()) for (const { a, b } of bits) pixelLine(a.x, a.floor, b.x, b.floor, () => WATER_COLOURS.shadow, true); // guns.js
    for (const { a, b } of bits) this.drawBit(a, b, drop.way, drop.elixir);
    this.drawBead(drop);
  },

  // the stream from a to b, a line of art px across it at a time
  drawBit(a, b, way, elixir = false) {
    const ctx = drawingContext;
    const dx = (b.x - a.x) / ART_SCALE;
    const dy = (b.y - a.y) / ART_SCALE;
    const long = Math.hypot(dx, dy);
    // going more across the screen than up it, by where it's squirted if it's too short to say
    const flat = long > 1.5 ? Math.abs(dx) >= Math.abs(dy) : Math.abs(Math.cos(way)) >= Math.abs(Math.sin(way));
    const [u0, v0] = (flat ? [a.x, a.y] : [a.y, a.x]).map((n) => n / ART_SCALE);
    const [du, dv] = flat ? [dx, dy] : [dy, dx];
    const first = Math.round(u0);
    const last = Math.round(u0 + du);
    const step = Math.sign(last - first);
    // a slanting stream's thicker straight across the screen than it is across itself
    const slant = long > 1.5 ? long / Math.abs(du) : 1;
    for (let u = first; u !== last; u += step) {
      const t = constrain((u - u0) / du, 0, 1);
      const flow = lerp(a.flow, b.flow, t);
      const wide = this.wide(flow, lerp(a.far, b.far, t)) * slant;
      const n = Math.round(wide);
      if (n < 1) continue;
      const put = (v, colour) => {
        ctx.fillStyle = colour;
        ctx.fillRect((flat ? u : v) * ART_SCALE, (flat ? v : u) * ART_SCALE, ART_SCALE, ART_SCALE);
      };
      const thread = elixir ? Elixir.thread(flow, wide) : null;
      const wound = thread && Math.round(v0 + dv * t + thread.off);
      if (thread && !thread.near) put(wound, Elixir.colour('under', flow));
      const top = Math.round(v0 + dv * t - (n - 1) / 2);
      for (let i = 0; i < n; i++) {
        const tone = this.tone(flow, i, n);
        put(top + i, elixir ? Elixir.colour(tone, flow + i * 3) : WATER_COLOURS[tone]);
      }
      if (thread?.near) put(wound, Elixir.colour('foam', flow));
    }
  },

  // the colour (WATER_COLOURS) of its px i of n across, from its lit side
  tone(flow, i, n) {
    const glint = this.ripple(flow, 8, 3);
    if (i === Math.min(1, n - 1) && glint > 0.66) return 'foam';
    if (i === 0) return 'light';
    if (i === n - 1) return n > 2 ? 'under' : 'body';
    // streaks, slanting back from its lit side
    const streak = this.ripple(flow + i * 3, 6, 4);
    return streak > 0.7 ? 'light' : streak < 0.35 ? 'deep' : 'body';
  },

  // some drops have a bead of water that's come off the stream flying beside it, further off the longer it's been going
  drawBead(drop) {
    if (arrowHash(1, drop.seed) > WATER.beads) return;
    const off = (drop.age * (arrowHash(2, drop.seed) - 0.5) * 75) / ART_SCALE;
    if (Math.abs(off) < 2.5) return;
    const x = Math.round(drop.x / ART_SCALE - Math.sin(drop.way) * off);
    const y = Math.round((drop.y - drop.height) / ART_SCALE + Math.cos(drop.way) * off);
    const ctx = drawingContext;
    const colour = (name) => (drop.elixir ? Elixir.colour(name, drop.born * 300) : WATER_COLOURS[name]);
    ctx.fillStyle = colour('light');
    ctx.fillRect(x * ART_SCALE, y * ART_SCALE, ART_SCALE, ART_SCALE);
    // stretched out the way it's going
    ctx.fillStyle = colour('body');
    ctx.fillRect((x - Math.round(Math.cos(drop.way))) * ART_SCALE, (y - Math.round(Math.sin(drop.way))) * ART_SCALE, ART_SCALE, ART_SCALE);
  },

  // where it hits: a ring of water thrown up and out, drops coming off its rim. on the floor it's seen from above, so it's
  // wider than it's tall, and up against something it's round
  drawSplash(drop) {
    if (drop.splash === null) return;
    const ctx = drawingContext;
    const t = drop.splash / WATER.splash;
    const x = Math.round(drop.x / ART_SCALE);
    const y = Math.round((drop.y - drop.height) / ART_SCALE);
    const put = (dx, dy, colour) => {
      ctx.fillStyle = WATER_COLOURS[colour];
      ctx.fillRect((x + Math.round(dx)) * ART_SCALE, (y + Math.round(dy)) * ART_SCALE, ART_SCALE, ART_SCALE);
    };
    const size = 0.75 + arrowHash(3, drop.seed) * 0.5;
    const out = (2 + 6 * (1 - (1 - t) ** 2)) * size;
    const flat = drop.upright ? 0.9 : 0.5;
    const n = 9;
    for (let i = 0; i < n; i++) {
      const a = ((i + arrowHash(4 + i, drop.seed) * 0.8) / n) * Math.PI * 2;
      const r = out * (0.75 + arrowHash(20 + i, drop.seed) * 0.5);
      // thrown up off the floor and back down, or just running down what it hit
      const up = drop.upright ? -5 * t * t : 4 * t * (1 - t) * (3 + arrowHash(40 + i, drop.seed) * 4) * size;
      const dx = Math.cos(a) * r;
      const dy = Math.sin(a) * r * flat - up;
      put(dx, dy, t < 0.45 ? 'foam' : 'light');
      if (t < 0.6 && i % 2) put(dx * 0.72, dy * 0.72, 'body');
    }
    // white water in the middle
    if (t < 0.5) for (const [dx, dy] of [[-1, 0], [0, 0], [1, 0], [0, -1]]) put(dx, dy, dy ? 'foam' : 'light');
  },
};

// ---------- wet ground ----------

// where the stream's landed is dark and wet for a while, drying from the edges in, on the floor and down walls. it's kept
// in little pictures of `across` tiles each way (chunks), an art px to a px, painted again a few times a second while
// there's anything wet in them
const WET = {
  across: 4,
  // seconds the middle of a splash takes to dry, how far (0 to 1) through that its edges start, and the last seconds of it,
  // when it's nearly dry
  dries: 9, edge: 0.55, damp: 2.2,
  // how big a splash is, art px
  size: [4, 7.5],
  // multiplied over the ground, soaked and nearly dry
  wet: [190, 180, 184], nearly: [221, 215, 217],
  paintEvery: 0.12,
};

const Wet = {
  // how it is, and how it goes onto what's under it. ElixirTrail (elixirgun.js) is another of these, with its own
  look: WET,
  blend: 'multiply',
  // each map's chunks: "col,row" -> { canvas, until (when each px is dry), painted, ends }
  maps: new WeakMap(),

  // much is how much water it is, 0 to 1: just a dribble as the stream gets going
  floor(map, x, y, much) {
    const size = randomBetween(...this.look.size) * much ** 2;
    const on = this.surfaces(map)(Math.floor(x / ART_SCALE), Math.floor(y / ART_SCALE));
    this.splat(map, x / ART_SCALE + randomBetween(-2.5, 2.5), y / ART_SCALE + randomBetween(-1.5, 1.5), size, size * 0.6, on);
  },

  // and a run down from it
  wall(map, x, y) {
    const ax = x / ART_SCALE + randomBetween(-3, 3);
    const ay = y / ART_SCALE;
    this.splat(map, ax, ay, 3.5, 3.5, 'wall');
    if (Math.random() < 0.15) {
      const run = randomBetween(4, 16);
      this.splat(map, ax, ay + run / 2, 1.2, run / 2 + 2, 'wall');
    }
  },

  // what's drawn at each art px of map, as a function of x, y: 'wall' (or a cliff's rock), 'steps', how high the ground is
  // there (tiles), or null for what doesn't get wet. it goes by the picture and not the tiles, as a hill's side is grass
  // nearly all the way across (cliffs.js) and banks come out over the water (surface.js)
  surfaces(map) {
    const n = TILE / ART_SCALE;
    const hills = map.forFrame && typeof Cliffs !== 'undefined' && Cliffs.on(map) ? Cliffs.surface(map) : null;
    const shore = typeof Surface !== 'undefined' && Surface.chunks?.map === map ? Surface : null;
    return (x, y) => {
      const col = Math.floor(x / n);
      const row = Math.floor(y / n);
      const tile = map.get(col, row);
      if (!tile || tile.pit) return null;
      if (shore && (tile.liquid || tile.dualTiles)) {
        const [cx, cy] = [Math.floor(col / SURFACE.chunk), Math.floor(row / SURFACE.chunk)];
        const chunk = shore.shoreChunk(map, cx, cy);
        if (chunk?.water[(y - cy * chunk.size) * chunk.size + x - cx * chunk.size]) return null;
      } else if (tile.liquid) return null;
      if (tile.solid && !(tile.cliff && hills)) return 'wall';
      if (!hills) return 0;
      if (!tile.cliff) return Cliffs.heights(map).high[map.index(col, row)];
      const i = (y - hills.top) * hills.w + x - hills.left;
      if (hills.what[i] === 2) return 'steps';
      // (the line of grass along a side counts as rock, for the light)
      return hills.what[i] && tile.cliff !== 'side' ? 'wall' : hills.tall[i];
    };
  },

  // an oval of wet round art px ax, ay, rx by ry of them, only on the surface it's `on` (surfaces()), or steps and the
  // ground they meet, `after` seconds from now
  splat(map, ax, ay, rx, ry, on, after = 0) {
    if (on === null || !(map.cols || this.bodies?.has(map)) || typeof document === 'undefined') return;
    const surface = this.surfaces(map);
    const now = millis() / 1000;
    const size = (this.look.across * TILE) / ART_SCALE;
    for (let y = Math.round(ay - ry); y <= ay + ry; y++) {
      for (let x = Math.round(ax - rx); x <= ax + rx; x++) {
        const d = ((x - ax) / rx) ** 2 + ((y - ay) / ry) ** 2;
        if (d > 1) continue;
        const here = surface(x, y);
        if (here !== on && (here === null || here === 'wall' || on === 'wall' || (here !== 'steps' && on !== 'steps'))) continue;
        const chunk = this.chunk(map, Math.floor(x / size), Math.floor(y / size));
        const i = (y - chunk.row * size) * size + x - chunk.col * size;
        this.mark(chunk, i, now + after + this.look.dries * (1 - this.look.edge * d), now, d, after);
      }
    }
  },

  // px i of chunk is wet until then, d (0 to 1) out from the middle of a splat
  mark(chunk, i, until) {
    if (until > chunk.until[i]) chunk.until[i] = until;
    chunk.fresh = true;
    chunk.ends = Math.max(chunk.ends, until);
  },

  chunk(map, col, row) {
    let chunks = this.maps.get(map);
    if (!chunks) this.maps.set(map, chunks = new Map());
    const key = `${col},${row}`;
    let chunk = chunks.get(key);
    if (!chunk) {
      const size = (this.look.across * TILE) / ART_SCALE;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas.stamp = 0; // glcanvas.js
      chunk = { col, row, canvas, until: new Float32Array(size * size), painted: -Infinity, ends: 0 };
      chunks.set(key, chunk);
    }
    return chunk;
  },

  // what's wet inside world px x0, y0 to x1, y1, world positions
  draw(map, x0, y0, x1, y1) {
    const chunks = this.maps.get(map);
    if (!chunks?.size) return;
    const now = millis() / 1000;
    const across = this.look.across * TILE;
    const ctx = drawingContext;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    const op = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = this.blend;
    for (const [key, chunk] of chunks) {
      if (now > chunk.ends) {
        chunks.delete(key);
        continue;
      }
      // only the part asked for, or a wall drawn again would get it twice
      const left = Math.max(x0, chunk.col * across);
      const top = Math.max(y0, chunk.row * across);
      const w = Math.min(x1, (chunk.col + 1) * across) - left;
      const h = Math.min(y1, (chunk.row + 1) * across) - top;
      if (w <= 0 || h <= 0) continue;
      if (chunk.fresh || now - chunk.painted > this.look.paintEvery) this.paint(chunk, now, map);
      chunk.fresh = false;
      ctx.drawImage(chunk.canvas, (left - chunk.col * across) / ART_SCALE, (top - chunk.row * across) / ART_SCALE, w / ART_SCALE, h / ART_SCALE, left, top, w, h);
    }
    ctx.globalCompositeOperation = op;
    ctx.imageSmoothingEnabled = smooth;
  },

  paint(chunk, now) {
    const { canvas, until } = chunk;
    chunk.ctx ??= canvas.getContext('2d');
    chunk.picture ??= chunk.ctx.createImageData(canvas.width, canvas.height);
    // a px at a time as one number, its bytes backwards (abgr)
    const px = (chunk.px ??= new Uint32Array(chunk.picture.data.buffer));
    const [wet, nearly] = [WET.wet, WET.nearly].map(([r, g, b]) => ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0);
    for (let i = 0; i < until.length; i++) {
      const left = until[i] - now;
      px[i] = left > WET.damp ? wet : left > 0 ? nearly : 0;
    }
    chunk.ctx.putImageData(chunk.picture, 0, 0);
    chunk.painted = now;
    canvas.stamp++;
  },
};
