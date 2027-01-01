// guns: the laser gun, the scrap pistol, the paintball gun and the water gun (items/). a gun is a
// weapon whose attack is one of GUNS' names (WEAPON_ATTACKS in weapons.js). each click fires one
// Bullet, which flies like an arrow (Arrow in weapons.js: walls, solid objects, liquids, who it hits)
// but leaves a mark on the solid thing that stops it (Marks): a laser burns, a bullet leaves a hole, a
// paintball splats, so a paintball arena ends up covered. the marks stay till the map's reloaded,
// like scorched ground.
// the water gun's the odd one out: held down it sprays a stream of drops that hurt nobody, put out
// whatever fire they fly into or land on, wash paint off and give people a shove (Water, below).
//
// the numbers (damage, reach, arrowSpeed, spread, recoil, knockback...) are the weapon's like any other
// weapon's. its words in the editor and on the item card are its WEAPON_ATTACKS line. what makes each
// kind itself is its GUNS line:
//   look      its picture in the hand, in GUN_LOOKS
//   bleeds    false: what it hits doesn't burst its hitParticles (blood). a laser burns the wound shut
//   fall      how high a shot still is t of the way to its reach (0 to 1), 1 at the start. a bolt of
//             light never drops, a bullet drops right at the end, a paintball's lobbed so it falls all
//             the way (a ball thrown flat falls t², like anything dropped)
//   kick      px the screen jolts as it fires, and px the gun jumps back in the hand
//   punch     px the view's shoved back the other way from the shot as it fires, springing back
//             (Camera.kick()). it adds up, so a fast gun held down shoves harder
//   climb     degrees the muzzle jumps up as it fires
//   flash     its two MUZZLE_FLASHES pictures, the first frames after it fires (GUN.flashTime), and
//             flashLight the colour it lights up round it then. null for none: a paintball gun's air
//   muzzle    particles out of the muzzle as it fires, casing the ones thrown out of its side
//   hits      particles on whoever it hits, impact the ones off a wall or object (one or a list),
//             fizzle where it runs out of reach (particles.js)
//   mark      what it leaves (MARKS), surfaceSound the sound hitting a wall or object, ricochet a sound
//             that plays instead some of the time (ricochets)
//   soundEvery seconds between its attackSounds, for a stream firing too fast for one a shot
const GUNS = {
  laser: {
    look: 'laser',
    bleeds: false, fall: () => 1, kick: 1, punch: 2, climb: 0,
    flash: ['laser-1', 'laser-2'], flashLight: '#ff6a5a',
    muzzle: 'laser-flash', casing: null, hits: 'burn-smoke', impact: ['laser-sparks', 'laser-glow'], fizzle: 'laser-sparks',
    mark: 'burn', surfaceSound: 'laser-hit', ricochet: null,
  },
  gun: {
    look: 'scrap',
    bleeds: true, fall: (t) => 1 - t ** 8, kick: 3, punch: 6, climb: 14,
    flash: ['powder-1', 'powder-2'], flashLight: '#ffb347',
    muzzle: 'muzzle-flash', casing: 'shell-casing', hits: null, impact: ['bullet-chips', 'dust'], fizzle: 'dust',
    mark: 'hole', surfaceSound: 'bullet-impact', ricochet: 'ricochet',
  },
  paintball: {
    look: 'paintball',
    bleeds: false, fall: (t) => 1 - t * t, kick: 0.5, punch: 1.5, climb: 4,
    flash: null, flashLight: null,
    muzzle: 'paint-puff', casing: null, hits: 'paint-splash', impact: 'paint-splash', fizzle: 'paint-splash',
    mark: 'paint', surfaceSound: 'paint-splat', ricochet: null,
  },
  water: {
    look: 'water',
    // it falls by gravity (Water.fall())
    bleeds: false, fall: null, kick: 0, punch: 0, climb: 0,
    flash: null, flashLight: null,
    muzzle: null, casing: null, hits: 'water-spritz', impact: 'water-spritz', fizzle: 'water-spritz',
    mark: null, surfaceSound: null, ricochet: null, soundEvery: 0.1,
  },
};

// in px unless said: hold is how far from the holder's middle the grip is, and out how much further
// pointed to the side, clear of their body, up the same pointed up the screen, clear of their head, and down how much closer
// pointed at you, where arms look shorter, kickTime the seconds the
// gun takes to settle after firing, flashTime the seconds its muzzle flash shows (half each picture).
// ricochets is how often a bullet whines off a wall instead (0 to 1), and paintEach how many splats
// someone can wear before the oldest go
const GUN = { hold: 10, out: 8, up: 14, down: 6, kickTime: 0.12, flashTime: 0.07, ricochets: 0.3, paintEach: 10, turns: 64 };

// what a scrap pistol actually fires: whatever junk got stuffed down it, one picked for each shot.
// art px, h a nail's head, s steel, d its dark side, r rust, R dark rust. out of a smooth barrel and
// not round, it tumbles end over end as it flies, a quarter turn every `turn` px (a range, each shot
// its own)
const SCRAP_JUNK = {
  pieces: [
    ['h...', 'hsss', 'h...'], // a nail
    ['h..', 'hss', '..d', '..d'], // a bent nail
    ['.ss.', 's..d', '.dd.'], // a nut
    ['rr.', 'rRR', '.R.'], // a rusty chunk
    ['sd', 'rr', 'sd'], // a screw stub
  ],
  colours: { h: '#c3c8cf', s: '#9aa1aa', d: '#5d636c', r: '#a3582c', R: '#6e3a1f' },
  turn: [7, 14],
};

// paint, bright and a bit chalky, one picked at random for each paintball
const PAINT_COLOURS = ['#e8453c', '#f39a2b', '#f5d63d', '#62c94e', '#2fb3e0', '#8a5ce6', '#ee5fae', '#f4f1e8'];

// is it a gun (an attack in GUNS)?
function isGun(weapon) {
  return Boolean(weapon && GUNS[weapon.attack]);
}

// one shot from a gun, by WEAPON_ATTACKS (weapons.js): off the aim by up to its spread, kicking the
// shooter back (recoil), the screen jolting and shoved back (punch), flash and casing out of the gun
function fireGun(owner, hit, world, stray, kind) {
  const gun = GUNS[kind];
  // a stream wanders smoothly rather than each drop going its own way
  const angle = owner.aimAngle + stray + (kind === 'water' ? Water.wander(hit) : radians(randomBetween(-hit.spread, hit.spread)));
  owner.pushTowards(angle + Math.PI, hit.recoil);
  owner.camera?.shake(gun.kick, GUN.kickTime);
  owner.camera?.kick(angle + Math.PI, gun.punch);
  owner.shotAt = millis();
  if (!(owner.shotAt - (owner.gunSoundAt ?? -Infinity) < gun.soundEvery * 1000)) {
    owner.gunSoundAt = owner.shotAt;
    weaponSound(owner, hit.attackSound, hit, heaviness(hit));
  }
  const { x, y, side } = gunMuzzle(owner, hit);
  const bullet = kind === 'water' ? Water.drop(owner, hit, angle) : new Bullet(owner, hit, angle, kind);
  // the weapon editor's preview isn't on the map
  if (owner.inPreview) return world.arrows.push(bullet);
  if (gun.muzzle) Particles.burst(gun.muzzle, x, y + feetBelowCentre(owner.settings), { height: feetBelowCentre(owner.settings), angle }); // particles.js
  // out of the top side, and a little back
  if (gun.casing) Particles.burst(gun.casing, owner.x, owner.y + feetBelowCentre(owner.settings), { height: feetBelowCentre(owner.settings), angle: angle - side * Math.PI * 0.6 });
  // out of the muzzle the moment it fires, rather than a few frames later from inside the shooter: it
  // flies the gun's length now, so a wall the barrel's poking into still stops it and someone right
  // up against the barrel still gets hit
  if (bullet.update((gunOut(owner.aimAngle) + gunLength(hit)) / bullet.weapon.arrowSpeed, world)) world.arrows.push(bullet);
}

// ---------- the shot ----------

// one shot from a gun: an Arrow that flies its own way (its GUNS line's fall), looks like a bolt, a
// bullet or a paintball, and instead of sticking in what stops it leaves a mark there and is gone.
// it doesn't catch fire going through one (fireproof, fire.js)
class Bullet extends Arrow {
  constructor(owner, weapon, angle, kind) {
    super(owner, weapon, angle);
    this.kind = kind;
    this.gun = GUNS[kind];
    this.colour = kind === 'paintball' ? PAINT_COLOURS[Math.floor(Math.random() * PAINT_COLOURS.length)] : weapon.colour;
    this.fireproof = true;
    this.done = false;
    if (kind === 'gun') {
      const { pieces, turn } = SCRAP_JUNK;
      this.junk = pieces[Math.floor(Math.random() * pieces.length)];
      this.junkFlip = Math.random() < 0.5;
      // spinning either way
      this.junkTurn = randomBetween(...turn) * (Math.random() < 0.5 ? -1 : 1);
    }
  }

  // its sounds play from where it is, heard like its shooter's (weaponSound() in weapons.js)
  get inPreview() {
    return this.owner.inPreview;
  }

  get audible() {
    return this.owner.audible;
  }

  update(dt, world) {
    if (this.done) return false;
    const tip = { x: this.x, y: this.y - this.height };
    const alive = super.update(dt, world);
    // a drop flying into flames puts them out (Water.through())
    if (this.kind === 'water' && alive && !this.done) Water.through(this, world.map, tip);
    return alive && !this.done;
  }

  // a drop of water splashes anyone but whoever squirted it, friend or not
  targets(world) {
    if (this.kind !== 'water') return super.targets(world);
    const all = new Set([...super.targets(world), ...(world.characters ?? [])]);
    return [...all].filter((c) => c !== this.owner && !c.dead);
  }

  fall(t) {
    return this.kind === 'water' ? Water.fall(this, t) : this.gun.fall(t);
  }

  // a laser lights up round it while it flies (lightkinds.js)
  glows() {
    return this.kind === 'laser' && !this.done;
  }

  // what it hits takes the hit (without bleeding, for a laser or paint), then wears its paint or smokes
  strike(target) {
    if (this.kind === 'water') return Water.splash(this, target);
    const weapon = this.gun.bleeds ? this.weapon : { ...this.weapon, bleeds: false };
    hitWith(this.owner, target, weapon, this.angle);
    const tipY = this.y - this.height;
    const down = feetBelowCentre(target.settings);
    const rgb = hexToRgb(this.colour);
    if (this.gun.hits && !this.inPreview) Particles.burst(this.gun.hits, this.x, target.y + down, { height: target.y + down - tipY, angle: this.angle, rgb });
    // more on the side it came from, but in from the very edge, or the splat's mostly off them. shots all come in at the
    // same height, so they're spread about, or they'd pile up on one spot
    const side = Math.max(-0.15, Math.min(0.15, (this.x - target.x) / target.w));
    if (this.kind === 'paintball' && !target.dead) paintOn(target, (side + randomBetween(-0.2, 0.2)) * target.w, tipY - target.y + randomBetween(-0.25, 0.2) * target.h, rgb);
  }

  // stopped by what stops an arrow, and by a solid object driving round the map (a car)
  blocked(map, x, y, over = false) {
    return super.blocked(map, x, y, over) || !!movingSolidAt(map, x, y);
  }

  // stopped by a wall or a solid object (Arrow.update()): its mark goes where its tip is
  stick(map) {
    this.done = true;
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    // a px on, inside what stopped it
    const tip = { x: this.x + cos * ART_SCALE, y: this.y - this.height + sin * ART_SCALE };
    const obj = solidObjectAt(map, this.x + cos * ART_SCALE, this.y + sin * ART_SCALE);
    if (this.kind === 'water') return Water.wall(this, map, tip, obj);
    // the colour of what it hit, for the chips knocked off it (a kind's fill is a p5 colour)
    const fill = (obj ? OBJECT_TYPES[obj.type] : map.get(map.colAt(tip.x), map.rowAt(tip.y)))?.fill;
    const rgb = fill?.levels?.slice(0, 3) ?? [128, 128, 128];
    leaveMark(map, this.gun.mark, tip.x, tip.y, this.angle, { obj, rgb: hexToRgb(this.colour) });
    // paint splashes back onto the floor at its foot too
    if (this.kind === 'paintball') Plants.landed('paint', this.x, this.y, hexToRgb(this.colour)); // plants.js
    if (this.kind === 'paintball') leaveMark(map, 'spatter', this.x - Math.cos(this.angle) * 6, this.y - Math.sin(this.angle) * 6, this.angle + Math.PI, { floor: true, rgb: hexToRgb(this.colour) });
    for (const effect of [this.gun.impact].flat()) Particles.burst(effect, tip.x, this.y, { height: this.height, angle: this.angle + Math.PI, rgb: this.kind === 'gun' ? rgb : hexToRgb(this.colour) });
    const ricochet = this.gun.ricochet && Math.random() < GUN.ricochets;
    weaponSound(this, ricochet ? this.gun.ricochet : this.gun.surfaceSound, this.weapon, 1, this.owner.camera ? this.weapon.hitHeard : 0);
  }

  // came down at the end of its reach: into a liquid with a splash (paint clouding it, a bolt
  // hissing), or on the floor, where a paintball splats and the rest just stop
  land(map) {
    this.done = true;
    if (this.inPreview) return;
    const tile = map.get(map.colAt(this.x), map.rowAt(this.y));
    const rgb = hexToRgb(this.colour);
    if (tile?.pit) return; // pits.js
    if (this.kind === 'water') return Water.floor(map, this.x, this.y, tile);
    if (tile?.liquid) {
      if (typeof Surface !== 'undefined') Surface.plop(tile, this.x, this.y, ART_SCALE * 3, map); // surface.js
      if (this.kind === 'paintball') Particles.burst('paint-splash', this.x, this.y, { rgb });
      if (this.kind === 'laser') Particles.burst('sizzle-steam', this.x, this.y);
      return;
    }
    Particles.burst(this.gun.fizzle, this.x, this.y, { height: this.height, angle: this.angle, rgb });
    if (this.kind === 'paintball') {
      leaveMark(map, 'paint', this.x, this.y, this.angle, { floor: true, rgb });
      Plants.landed('paint', this.x, this.y, rgb);
      weaponSound(this, this.gun.surfaceSound, this.weapon, 1.15);
    }
  }

  // still in the gun's barrel, where it isn't drawn
  inBarrel() {
    return this.travelled < this.barrel();
  }

  barrel() {
    return this.batted ? 0 : gunLength(this.weapon) + gunOut(this.angle);
  }

  // a laser's light, so it has none. the stream's is all its bits'
  shadowLines() {
    if (this.kind === 'laser' || this.done || this.inBarrel() || this.height <= 1 || this.over) return [];
    if (this.kind === 'water') return Water.bits(this).map(([a, b, t, drop]) => ({ from: this.shadowSpot(a.x, a.floor, a.floor - a.y), to: drop.shadowSpot(b.x, b.floor, b.floor - b.y), thick: Water.rows(t).length * ART_SCALE, owner: this }));
    const at = this.shadowSpot(this.x, this.y);
    return [{ from: at, to: at, thick: ART_SCALE * 2, owner: this }];
  }

  draw() {
    if (this.done || this.inBarrel()) return;
    if (this.kind === 'water') return Water.draw(this);
    const ctx = drawingContext;
    const tipX = this.x;
    const tipY = this.y - this.height;
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    // a dot of shadow on the floor under a falling shot, so you can see it drop
    if (this.kind !== 'laser' && this.height > 1 && !this.over && !this.lit()) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(Math.round(this.x / ART_SCALE) * ART_SCALE, Math.round(this.y / ART_SCALE) * ART_SCALE, ART_SCALE * (this.kind === 'paintball' ? 2 : 1), ART_SCALE);
    }
    if (this.kind === 'laser') {
      // a soft glow round it, then the bolt a picture px at a time: white hot down the middle
      const length = 18;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = this.colour;
      for (const [width, alpha] of [[12, 0.18], [6, 0.45], [3, 0.9]]) {
        ctx.globalAlpha = alpha;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(tipX - cos * length, tipY - sin * length);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
      }
      ctx.restore();
      const core = mixCss(this.colour, '#ffffff', 0.88);
      pixelLine(tipX - cos * length, tipY - sin * length, tipX, tipY, (i, n) => (i > 0 && i < n - 1 ? core : this.colour));
    } else if (this.kind === 'gun') {
      // a faint smear of grit behind it, so the speed still reads, then the bit of junk itself tumbling
      pixelLine(tipX - cos * 12, tipY - sin * 12, tipX - cos * 4, tipY - sin * 4, (i, n) => `rgba(150, 140, 125, ${0.45 * ((i + 1) / n) ** 2})`);
      this.drawJunk(tipX, tipY);
    } else {
      // a ball of paint, its top left lit
      const ax = Math.round(tipX / ART_SCALE) - 1;
      const ay = Math.round(tipY / ART_SCALE) - 1;
      ctx.fillStyle = this.colour;
      ctx.fillRect(ax * ART_SCALE, ay * ART_SCALE, ART_SCALE * 2, ART_SCALE * 2);
      ctx.fillStyle = mixCss(this.colour, '#ffffff', 0.5);
      ctx.fillRect(ax * ART_SCALE, ay * ART_SCALE, ART_SCALE, ART_SCALE);
    }
  }

  // its piece of SCRAP_JUNK round world x, y, turned by whole quarter turns so it stays clean pixel art
  drawJunk(x, y) {
    const ctx = drawingContext;
    const rows = this.junk;
    const quarter = ((Math.floor(this.travelled / this.junkTurn) % 4) + 4) % 4;
    const ax = Math.round(x / ART_SCALE);
    const ay = Math.round(y / ART_SCALE);
    rows.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      let dx = (this.junkFlip ? row.length - 1 - c : c) - (row.length - 1) / 2;
      let dy = r - (rows.length - 1) / 2;
      for (let q = 0; q < quarter; q++) [dx, dy] = [-dy, dx];
      ctx.fillStyle = SCRAP_JUNK.colours[ch];
      ctx.fillRect((ax + Math.floor(dx + 0.5)) * ART_SCALE, (ay + Math.floor(dy + 0.5)) * ART_SCALE, ART_SCALE, ART_SCALE);
    }));
  }
}

// the solid object (objects.js) whose tiles cover world x, y on map, or null. a car driving over
// them comes first
function solidObjectAt(map, x, y) {
  const car = movingSolidAt(map, x, y);
  if (car) return car;
  if (!map.solidCells?.has(map.index(map.colAt(x), map.rowAt(y)))) return null;
  const col = map.colAt(x);
  const row = map.rowAt(y);
  return map.objects.find((o) => {
    const type = OBJECT_TYPES[o.type];
    return type.solid && col >= o.col && col < o.col + type.width && row >= o.row && row < o.row + type.height;
  }) ?? null;
}

// the solid object a moving sound block carries (SoundBlocks.carried(), soundblocks.js) covering world
// x, y on map now, or null
function movingSolidAt(map, x, y) {
  if (typeof SoundBlocks === 'undefined' || !map.sounds) return null;
  return SoundBlocks.carried(map).find((o) => {
    const type = OBJECT_TYPES[o.type];
    return type.solid && x >= o.col * TILE && x < (o.col + type.width) * TILE && y >= o.row * TILE && y < (o.row + type.height) * TILE;
  }) ?? null;
}

// fills the art px along a line from x0, y0 to x1, y1 (world px), each colour(i, n) for px i of n.
// open leaves its last px out, so see-through lines joined end to end don't go darker where they meet
function pixelLine(x0, y0, x1, y1, colour, open = false) {
  const ctx = drawingContext;
  const ax0 = Math.round(x0 / ART_SCALE);
  const ay0 = Math.round(y0 / ART_SCALE);
  const ax1 = Math.round(x1 / ART_SCALE);
  const ay1 = Math.round(y1 / ART_SCALE);
  const n = Math.max(Math.abs(ax1 - ax0), Math.abs(ay1 - ay0)) + 1;
  for (let i = 0; i < n - (open && n > 1 ? 1 : 0); i++) {
    const t = n === 1 ? 1 : i / (n - 1);
    ctx.fillStyle = colour(i, n);
    ctx.fillRect(Math.round(ax0 + (ax1 - ax0) * t) * ART_SCALE, Math.round(ay0 + (ay1 - ay0) * t) * ART_SCALE, ART_SCALE, ART_SCALE);
  }
}

// css colour a mixed t of the way to b, both "#rrggbb"
function mixCss(a, b, t) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return `rgb(${Math.round(r1 + (r2 - r1) * t)}, ${Math.round(g1 + (g2 - g1) * t)}, ${Math.round(b1 + (b2 - b1) * t)})`;
}

// ---------- marks ----------

// what each kind of shot leaves, as art px round where it hit: [dx, dy, css] each. rnd() is a
// random number from 0 to 1, dir the way it was flying ({ x, y }, flattened on a wall face, since it
// went into it), rgb the paint's colour, wall true on a wall or object, where paint runs down
const MARKS = {
  // a round charred middle, singed round it, a little longer the way the bolt was going
  burn: (rnd, dir) => {
    const px = [];
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const along = dx * dir.x + dy * dir.y;
        const across = -dx * dir.y + dy * dir.x;
        const d = Math.hypot(along / 1.3, across);
        if (d <= 1.6) px.push([dx, dy, d <= 0.6 ? '#0e0907' : '#1d130e']);
        else if (d <= 3) px.push([dx, dy, `rgba(26, 16, 10, ${0.7 + rnd() * 0.2})`]);
        else if (d <= 4.2) px.push([dx, dy, `rgba(26, 16, 10, ${0.3 + rnd() * 0.15})`]);
        else if (d <= 5 && rnd() < 0.4) px.push([dx, dy, 'rgba(26, 16, 10, 0.15)']);
      }
    }
    return px;
  },
  // a dark hole, the chipped edge round it catching the light, and a crack or two
  hole: (rnd) => {
    const px = [[0, 0, '#0c0b0b']];
    const sides = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    px.push([...sides[Math.floor(rnd() * 4)], '#1e1b1a']);
    for (const [dx, dy] of [[1, -1], [-1, -1], [-1, 1], [1, 1], [2, 0], [-2, 0], [0, -2]]) if (rnd() < 0.4) px.push([dx, dy, 'rgba(255, 255, 255, 0.22)']);
    for (let k = Math.floor(rnd() * 3); k > 0; k--) {
      const a = rnd() * Math.PI * 2;
      for (let r = 2; r <= 3; r++) px.push([Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), 'rgba(0, 0, 0, 0.3)']);
    }
    return px;
  },
  // drops of paint splashed back off a wall onto the floor, the way dir goes
  spatter: (rnd, dir, rgb) => {
    const px = [];
    for (let k = 2 + Math.floor(rnd() * 4); k > 0; k--) {
      const a = Math.atan2(dir.y, dir.x) + (rnd() - 0.5) * 2;
      const out = 1 + rnd() * 5;
      px.push([Math.round(Math.cos(a) * out), Math.round(Math.sin(a) * out), `rgb(${rgb.map((v) => Math.round(v * (rnd() < 0.3 ? 0.86 : 1))).join(', ')})`]);
    }
    return px;
  },
  // a lumpy blob, drops flung on the way it was going, and on a wall runs dripping down it
  paint: (rnd, dir, rgb, wall) => {
    const px = [];
    const css = ([r, g, b], k = 1) => `rgb(${Math.round(r * k)}, ${Math.round(g * k)}, ${Math.round(b * k)})`;
    const light = css(rgb.map((v) => v + (255 - v) * 0.35));
    const lumps = Array.from({ length: 8 }, () => 0.7 + rnd() * 0.6);
    const size = 2.4 + rnd() * 1.4;
    let bottom = 0;
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -6; dx <= 6; dx++) {
        const along = dx * dir.x + dy * dir.y;
        const across = -dx * dir.y + dy * dir.x;
        // round the blob the lumps ease into each other
        const at = ((Math.atan2(across, along) / (Math.PI * 2)) * 8 + 8) % 8;
        const i = Math.floor(at);
        const f = at - i;
        const r = size * (lumps[i] + (lumps[(i + 1) % 8] - lumps[i]) * f) * (along > 0 ? 1.25 : 1);
        const d = Math.hypot(along, across);
        if (d > r) continue;
        px.push([dx, dy, d > r - 1 ? css(rgb, 0.86) : dx + dy <= -2 && d < r - 1.5 ? light : css(rgb)]);
        if (dx === 0 || Math.abs(dx) === 1) bottom = Math.max(bottom, dy);
      }
    }
    // flung on ahead
    for (let k = 3 + Math.floor(rnd() * 4); k > 0; k--) {
      const a = Math.atan2(dir.y, dir.x) + (rnd() - 0.5) * 1.4;
      const out = size + 2 + rnd() * 5;
      const x = Math.round(Math.cos(a) * out);
      const y = Math.round(Math.sin(a) * out * (wall ? 0.5 : 1));
      px.push([x, y, css(rgb)]);
      if (rnd() < 0.3) px.push([x + 1, y, css(rgb, 0.86)]);
    }
    // running down the wall, a bead at the end
    if (wall) {
      for (let k = 1 + Math.floor(rnd() * 3); k > 0; k--) {
        const x = Math.round((rnd() - 0.5) * size * 1.4);
        const run = 2 + Math.floor(rnd() * 6);
        for (let y = 1; y <= run; y++) px.push([x, bottom - 1 + y, css(rgb, y === run ? 0.86 : 1)]);
        px.push([x, bottom + run, css(rgb, 0.7)]);
      }
    }
    return px;
  },
};

// leaves a mark (a MARKS name) where a shot stopped, at world x, y (its tip, or its spot on the floor
// with floor). on a solid object (obj) it's painted onto that object's picture, only where the
// picture is; on a wall, only on wall; on the floor, not on walls or liquids. it's on the map's
// scorch picture with burnt ground (Fires.drawScorch(), fire.js), so fire burns paint away
function leaveMark(map, mark, x, y, angle, { obj = null, floor = false, rgb = [255, 255, 255] } = {}) {
  const seed = Math.floor(Math.random() * 1e6);
  let n = 0;
  const rnd = () => arrowHash(n++, seed); // weapons.js
  const dir = { x: Math.cos(angle), y: Math.sin(angle) * (floor ? 1 : 0.35) };
  const len = Math.hypot(dir.x, dir.y) || 1;
  const px = MARKS[mark](rnd, { x: dir.x / len, y: dir.y / len }, rgb, !floor);
  const ax = Math.round(x / ART_SCALE);
  const ay = Math.round(y / ART_SCALE);
  const world = (dx, dy) => [(ax + dx + 0.5) * ART_SCALE, (ay + dy + 0.5) * ART_SCALE];
  // paint washes off (Water), burns and holes don't
  const washable = mark === 'paint' || mark === 'spatter';
  if (obj) {
    paintObject(map, obj, px.map(([dx, dy, css]) => [ax + dx, ay + dy, css]), washable);
    return;
  }
  const onWall = (dx, dy) => Arrow.prototype.wall(map, ...world(dx, dy));
  const kept = px.filter(([dx, dy]) => (floor ? !onWall(dx, dy) && !map.get(map.colAt(world(dx, dy)[0]), map.rowAt(world(dx, dy)[1]))?.liquid : onWall(dx, dy)));
  Marks.paint(map, kept.map(([dx, dy, css]) => [ax + dx, ay + dy, css]), washable);
}

const Marks = {
  // each map's px of paint, which water washes off: "ax,ay"
  washable: new WeakMap(),

  // art px ([ax, ay, css], from the world's 0, 0) painted onto the map's scorch picture (fire.js).
  // washable for paint, which a water gun washes off (wash())
  paint(map, px, washable = false) {
    // the weapon editor's preview floor has no picture
    if (typeof Fires === 'undefined' || !px.length || !map.cols) return;
    const layer = Fires.scorchLayer(map);
    const n = TILE / ART_SCALE;
    const wet = this.wetOf(map);
    for (const [ax, ay, css] of px) {
      layer.ctx.fillStyle = css;
      layer.ctx.fillRect(ax - map.left * n, ay - map.top * n, 1, 1);
      if (washable) wet.add(`${ax},${ay}`);
      else wet.delete(`${ax},${ay}`);
    }
    layer.any = true;
  },

  wetOf(map) {
    let wet = this.washable.get(map);
    if (!wet) this.washable.set(map, wet = new Set());
    return wet;
  },

  // washes paint off round world x, y: an art px at a time, each by chance, so a stream wears it
  // away. up art px above it and down below (water runs down a wall)
  wash(map, x, y, up, down = up) {
    Goo.wash(map, Math.round(x / ART_SCALE), Math.round(y / ART_SCALE), up, down); // goo.js
    const wet = this.washable.get(map);
    if (!wet?.size) return;
    const layer = Fires.scorchLayer(map);
    const n = TILE / ART_SCALE;
    const ax = Math.round(x / ART_SCALE);
    const ay = Math.round(y / ART_SCALE);
    for (let dy = -up; dy <= down; dy++) {
      for (let dx = -WATER.wash; dx <= WATER.wash; dx++) {
        const key = `${ax + dx},${ay + dy}`;
        if (!wet.has(key) || Math.random() > WATER.washes) continue;
        wet.delete(key);
        layer.ctx.clearRect(ax + dx - map.left * n, ay + dy - map.top * n, 1, 1);
      }
    }
  },
};

// art px ([ax, ay, css]) painted onto object obj's own marks picture (obj.marks), kept only where its
// picture is, which TileMap.drawObject() draws over it. it's art px over the box its picture covers
// (objectBox()), from where its picture's drawn (objectArtSpot()), so it moves with it, like a car
// driving off with its bullet holes
function paintObject(map, obj, px, washable = false) {
  if (typeof createGraphics === 'undefined') return;
  const box = map.objectBox(obj);
  // a px spare round it, so its size is the same wherever between art px a car is
  const x0 = Math.floor(box.x0 / ART_SCALE) - 1;
  const y0 = Math.floor(box.y0 / ART_SCALE) - 1;
  const w = Math.ceil((box.x1 - box.x0) / ART_SCALE) + 2;
  const h = Math.ceil((box.y1 - box.y0) / ART_SCALE) + 2;
  const spot = objectArtSpot(obj);
  if (!obj.marks || obj.marks.w !== w || obj.marks.h !== h) {
    obj.marks?.g.remove();
    const g = createGraphics(w, h);
    g.pixelDensity(1);
    obj.marks = { g, w, h, dx: x0 - spot.x, dy: y0 - spot.y, wet: new Set() };
  }
  // a car's moved on since its first mark: its picture's box is the same size, from the same spot on it
  const left = spot.x + obj.marks.dx;
  const top = spot.y + obj.marks.dy;
  const { g } = obj.marks;
  const ctx = g.drawingContext;
  // drawn sharp like the game canvas, or the mask's edges go soft
  g.noSmooth();
  ctx.imageSmoothingEnabled = false;
  for (const [ax, ay, css] of px) {
    ctx.fillStyle = css;
    ctx.fillRect(ax - left, ay - top, 1, 1);
    if (washable) obj.marks.wet.add(`${ax - left},${ay - top}`);
    else obj.marks.wet.delete(`${ax - left},${ay - top}`);
  }
  // only where the picture is: drawn over it keeping what's under its px
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.setTransform(1 / ART_SCALE, 0, 0, 1 / ART_SCALE, -left, -top);
  const everywhere = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
  drawingInto(g, () => map.drawObject(obj, everywhere, false)); // lighting.js
  ctx.restore();
}

// washes paint off object obj (paintObject()) round world x, y, like Marks.wash()
function washObject(obj, x, y, up, down = up) {
  if (!obj.marks?.wet.size) return;
  const spot = objectArtSpot(obj);
  const ax = Math.round(x / ART_SCALE) - spot.x - obj.marks.dx;
  const ay = Math.round(y / ART_SCALE) - spot.y - obj.marks.dy;
  for (let dy = -up; dy <= down; dy++) {
    for (let dx = -WATER.wash; dx <= WATER.wash; dx++) {
      const key = `${ax + dx},${ay + dy}`;
      if (!obj.marks.wet.has(key) || Math.random() > WATER.washes) continue;
      obj.marks.wet.delete(key);
      obj.marks.g.drawingContext.clearRect(ax + dx, ay + dy, 1, 1);
    }
  }
}

// the art px object obj's picture is drawn from (its bottom middle on the art grid, TileMap.drawObject()),
// from the world's 0, 0. one driving between tiles is drawn snapped to the grid, and so are its marks
function objectArtSpot(obj) {
  const type = OBJECT_TYPES[obj.type];
  return { x: Math.round(((obj.col + type.width / 2) * TILE) / ART_SCALE), y: Math.round(((obj.row + type.height) * TILE) / ART_SCALE) };
}

// object obj's marks (paintObject()) over its picture, world positions
function drawObjectMarks(obj) {
  const { g, w, h, dx, dy } = obj.marks;
  const spot = objectArtSpot(obj);
  const ctx = drawingContext;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(g.elt ?? g.canvas, (spot.x + dx) * ART_SCALE, (spot.y + dy) * ART_SCALE, w * ART_SCALE, h * ART_SCALE);
  ctx.imageSmoothingEnabled = smooth;
}

// ---------- paint on people ----------

// a paintball's splat on someone, dx, dy world px from the middle of its body. they wear it till they
// die or wade into a liquid (Character.update()), the oldest going once there's GUN.paintEach
function paintOn(target, dx, dy, rgb) {
  target.paint ??= [];
  target.paint.push({ dx, dy, rgb, seed: Math.floor(Math.random() * 1e6) });
  if (target.paint.length > GUN.paintEach) target.paint.shift();
}

// a splat's art px from its middle, [x, y, tone], the same each time for the same seed: a lumpy blob with a wet
// shine on it (tone 1) and a thicker, darker lower edge (-1), a drop flung off it, and maybe a run down from it
function splatPixels(seed) {
  let n = 0;
  const rnd = () => arrowHash(n++, seed);
  const px = [];
  const size = 2 + rnd() * 0.9;
  const lumps = Array.from({ length: 6 }, () => 0.85 + rnd() * 0.35);
  // round the blob the lumps ease into each other. never less than the 3 x 3 in the middle, so it's never a little plus
  const inside = (x, y) => {
    const at = (Math.atan2(y, x) / (Math.PI * 2) + 1) * 6;
    const i = Math.floor(at);
    const r = size * lerp(lumps[i % 6], lumps[(i + 1) % 6], at - i);
    return Math.max(Math.abs(x), Math.abs(y)) <= 1 || Math.hypot(x, y) <= r;
  };
  for (let y = -4; y <= 4; y++) {
    for (let x = -4; x <= 4; x++) {
      if (inside(x, y)) px.push([x, y, x === -1 && y === -1 ? 1 : inside(x, y + 1) ? 0 : -1]);
    }
  }
  const a = rnd() * (Math.PI * 2);
  px.push([Math.round(Math.cos(a) * (size + 2)), Math.round(Math.sin(a) * (size + 2)), 0]);
  if (rnd() < 0.5) {
    const x = rnd() < 0.5 ? 0 : 1;
    const from = Math.floor(size);
    const run = 2 + Math.floor(rnd() * 3);
    for (let y = 1; y <= run; y++) px.push([x, from + y, y === run ? -1 : 0]);
  }
  return px;
}

// a character drawn by draw() with its paint (paintOn()) on. painting it takes a while, so each picture of it
// (`look`, everything that changes what draw() draws) is painted once, an art px to a px, and kept till it's hit
// again. so are its px without the paint (PLAIN_PX), as reading them back off the graphics card is the slowest part. x, feet is the bottom middle of its body, world px, and odd whether its picture's an odd number of px wide
const PAINTED = new Map();
const PLAIN_PX = new Map();
let PAINT_SCRATCH = null;

function drawPainted(c, draw, { look, x, feet, odd }) {
  if (typeof createGraphics === 'undefined') return draw();
  const size = characterDrawnSize(c.settings);
  // an art px round the middle each way, with room for hats and arms
  const reach = Math.ceil((Math.max(c.w, c.h, size?.w ?? 0, size?.h ?? 0) + TILE) / ART_SCALE);
  const below = TILE / ART_SCALE;
  const left = Math.round(x) - (reach + (odd ? 0.5 : 0)) * ART_SCALE;
  const top = Math.round(feet) - reach * ART_SCALE;
  const [w, h] = [reach * 2 + 1, reach + below];
  const plain = `${look} ${w} ${h}`;
  const canvas = cached(PAINTED, `${plain} ${c.paint.map((s) => s.seed)}`, () => { // looks.js
    const px = cached(PLAIN_PX, plain, () => {
      if (!PAINT_SCRATCH || PAINT_SCRATCH.width < w || PAINT_SCRATCH.height < h) {
        PAINT_SCRATCH?.remove();
        PAINT_SCRATCH = createGraphics(w, h);
        PAINT_SCRATCH.pixelDensity(1);
        PAINT_SCRATCH.noSmooth();
      }
      const g = PAINT_SCRATCH.drawingContext;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.setTransform(1 / ART_SCALE, 0, 0, 1 / ART_SCALE, -left / ART_SCALE, -top / ART_SCALE);
      drawingInto(PAINT_SCRATCH, draw); // lighting.js
      return g.getImageData(0, 0, w, h).data;
    }, 300).slice();
    paintPixels(px, w, h, c.paint.map((s) => ({ ...s, x: reach + Math.round(s.dx / ART_SCALE), y: reach + Math.round((s.dy - c.h / 2) / ART_SCALE) })));
    return poseCanvas(px, w, h); // poses.js
  }, 300);
  const box = snapBox(left, top, w * ART_SCALE, h * ART_SCALE);
  drawingContext.drawImage(canvas, box.x, box.y, box.w, box.h);
}

// splats ({ x, y, rgb, seed }) onto a w x h picture's px (rgba bytes), the later ones on top. the paint's as light or dark
// as what's under it, so its folds, stitches and face still show, and its outline's left alone
function paintPixels(data, w, h, splats) {
  const solid = (x, y) => x >= 0 && x < w && y >= 0 && y < h && data[(y * w + x) * 4 + 3] > 0;
  const on = new Map();
  for (const { x, y, rgb, seed } of splats) {
    for (const [dx, dy, tone] of splatPixels(seed)) {
      const [px, py] = [x + dx, y + dy];
      if (solid(px, py) && solid(px - 1, py) && solid(px + 1, py) && solid(px, py - 1) && solid(px, py + 1)) on.set((py * w + px) * 4, { rgb, tone });
    }
  }
  for (const [i, { rgb, tone }] of on) {
    const under = (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255;
    // a few steps of it, like the art
    const shade = (under < 0.25 ? 0.45 : under < 0.45 ? 0.74 : under < 0.62 ? 0.9 : 1) * (tone < 0 ? 0.82 : 1);
    for (let k = 0; k < 3; k++) data[i + k] = Math.round(tone > 0 && shade === 1 ? lerp(rgb[k], 255, 0.5) : rgb[k] * shade);
  }
}

// ---------- water ----------

// the water gun sprays a drop every frame it's held. each flies on its own (an Arrow: walls, people,
// liquids) along the arc it was given, falling by gravity, but they're drawn joined up, each to the
// one that came out before it, so it's one stream of water out of the nozzle. swing the aim and the
// water already out keeps going where it was going, so the stream bends round after the gun like a
// hose's; walk and the water's thrown along with you. drops far apart (swung hard) or near its end
// aren't joined, so it breaks up into drops there.
//
// the stream, in seconds, px and px/s: gravity pulls it down (the weapon's reach is how far it lands
// and its arrowSpeed how fast it goes, so past what it takes to land there from a level start,
// stronger gravity throws it up in more of an arc). pressure builds up over build after squeezing the trigger, from weakest of full, so it
// grows out of the nozzle. jitter is how much each drop's speed is off (it spreads it out near the
// end), wander how fast its aim wanders (by up to the weapon's spread, smoothly), gap the longest
// between drops that's still one stream, and breaks how far apart two drops can be and still join.
// breakUp is how far along its arc (0 to 1) it starts breaking into drops, thick how far along it's
// three px thick, then two, then one, and splashes the chance a drop spritzes where it lands
//
// what it does, in art px: wash is how far either side of where a drop lands it washes paint off,
// run how far a wall's washed below where it hits (it runs down), washes the chance it takes each px
// of paint in reach, so a stream wears it away, and into how many more washes on into a wall it
// goes past the first. douse is how far round where one lands it puts fire out (world px,
// Fires.douse() in fire.js), and paintOff the chance a drop washes a splat off someone
const WATER = {
  gravity: 150, build: 0.15, weakest: 0.4, jitter: 0.03, wander: 4, gap: 0.12, breaks: 28,
  breakUp: 0.72, thick: [0.45, 0.72], splashes: 0.35,
  wash: 3, run: 7, washes: 0.5, into: 2, douse: 10, paintOff: 0.25,
};

// its colours: the lit top, the water, its shaded underside, and its shadow on the floor
const WATER_COLOURS = { top: '#dff3ff', body: '#8fcdf3', under: '#4f93cf', shadow: 'rgba(0, 0, 0, 0.16)' };

const Water = {
  // radians off the aim now: wandering smoothly back and forth by up to the weapon's spread
  wander(hit) {
    const t = millis() / 1000;
    return radians(hit.spread) * (0.65 * Math.sin(t * WATER.wander * 1.3) + 0.35 * Math.sin(t * WATER.wander * 2.9 + 1.7));
  },

  // the next drop out of owner's gun, joined to the one before it if they've not let go since. it
  // flies at the gun's speed (less while the pressure builds) plus the way owner's moving, and lands
  // as far as that takes it in the time a full speed drop takes to reach the weapon's reach
  drop(owner, hit, angle) {
    const now = millis();
    const flowing = owner.stream && now - owner.streamAt < WATER.gap * 1000;
    if (!flowing) owner.streamFrom = now;
    const pressure = WATER.weakest + (1 - WATER.weakest) * Math.min(1, (now - owner.streamFrom) / 1000 / WATER.build);
    const speed = hit.arrowSpeed * pressure * randomBetween(1 - WATER.jitter, 1 + WATER.jitter);
    const vx = Math.cos(angle) * speed + (owner.velocity?.x ?? 0);
    const vy = Math.sin(angle) * speed + (owner.velocity?.y ?? 0);
    const v = Math.max(1, Math.hypot(vx, vy));
    const time = hit.reach / hit.arrowSpeed;
    const drop = new Bullet(owner, { ...hit, arrowSpeed: v, reach: v * time }, Math.atan2(vy, vx), 'water');
    drop.prev = flowing ? owner.stream : null;
    // from the nozzle as it's drawn, not the aim line through the grip (it's flown out to it in fireGun())
    const bore = gunBore(owner, hit);
    const line = gunMuzzle(owner, hit);
    // and back by owner's share of the flight through the barrel there, or walking puts every drop
    // that far ahead of the gun and the stream kinks at the nozzle
    const barrel = (gunOut(owner.aimAngle) + gunLength(hit)) / v;
    drop.x += bore.x - line.x - (owner.velocity?.x ?? 0) * barrel;
    drop.y -= (owner.velocity?.y ?? 0) * barrel;
    drop.startHeight = drop.height = drop.height + line.y - bore.y;
    owner.stream = drop;
    owner.streamAt = now;
    return drop;
  },

  // how high a drop is t of the way along (0 to 1) as a part of how high it started: it's flung out
  // level and droops under gravity, thrown up just enough that it comes down on the floor at t = 1,
  // its time later. with too little gravity to bring it down by then it's pulled down harder
  fall(drop, t) {
    const h0 = Math.max(1, drop.startHeight);
    // its time in the air
    const T = drop.weapon.reach / drop.weapon.arrowSpeed;
    const g = Math.max(WATER.gravity, (2 * h0) / (T * T));
    const up = ((g * T * T) / 2 - h0) / T;
    const at = t * T;
    return Math.max(0, h0 + up * at - (g * at * at) / 2) / h0;
  },

  // a drop's tip flying from `from` to where it is now, through a hot cell of the map's fire: it's
  // put out round where that bit of fire stands, and the drop's used up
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
      drop.done = true;
      const base = (ay + cell.up + 0.5) * ART_SCALE;
      this.douse(map, (ax + 0.5) * ART_SCALE, base, base - (ay + 0.5) * ART_SCALE);
      return;
    }
  },

  // puts out fire round world x, y on the floor, steaming if there was any, sometimes a spritz of
  // water if not (height px up, where the drop was)
  douse(map, x, y, height = 0) {
    Plants.landed('water', x, y); // plants.js
    const hissed = typeof Fires !== 'undefined' && Fires.douse(map, x, y, WATER.douse);
    if (Math.random() < WATER.splashes) Particles.burst(hissed ? 'sizzle-steam' : 'water-spritz', x, y, { height });
  },

  // come down at x, y on tile: into a liquid (steaming in a hot one), or on the floor, where it puts
  // fire out and washes the paint there
  floor(map, x, y, tile) {
    if (tile?.liquid) {
      if (Math.random() >= WATER.splashes) return;
      if (typeof Surface !== 'undefined') Surface.plop(tile, x, y, ART_SCALE, map); // surface.js
      if (tile.hot) Particles.burst('sizzle-steam', x, y);
      return;
    }
    this.douse(map, x, y);
    if (typeof Fires !== 'undefined') Marks.wash(map, x, y, WATER.wash);
  },

  // stopped by a wall or object (obj) with its tip at tip: washes the paint round there, running down
  // below it and on into it the way it was going (as far as a paintball's splat is flung), and puts
  // out fire at its foot
  wall(drop, map, tip, obj) {
    if (drop.inPreview) return;
    for (let k = 0; k <= WATER.into; k++) {
      const x = tip.x + Math.cos(drop.angle) * k * WATER.wash * 2 * ART_SCALE;
      const y = tip.y + Math.sin(drop.angle) * 0.35 * k * WATER.wash * 2 * ART_SCALE;
      if (obj) washObject(obj, x, y, WATER.wash, WATER.run);
      else if (typeof Fires !== 'undefined') Marks.wash(map, x, y, WATER.wash, WATER.run);
    }
    this.douse(map, drop.x, drop.y, drop.height);
  },

  // splashes someone, which the stream stops at: a little shove the way it was going, put out and
  // soaked (fire.js), and maybe a splat of their paint washed off
  splash(drop, target) {
    drop.done = true;
    target.pushTowards(drop.angle, drop.weapon.knockback * (target.settings.knockbackTaken ?? 1));
    if (target.paint && Math.random() < WATER.paintOff) {
      target.paint.shift();
      if (!target.paint.length) target.paint = null;
    }
    if (drop.inPreview) return;
    if (typeof Burning !== 'undefined') Burning.soak(target);
    const down = feetBelowCentre(target.settings);
    if (Math.random() < WATER.splashes) Particles.burst('water-spritz', drop.x, target.y + down, { height: target.y + down - (drop.y - drop.height), angle: drop.angle + Math.PI });
  },

  // a drop's bit of the stream: on to the drop out before it, and for the newest, while it's still
  // squirting, back to the nozzle too. too far from the one ahead, or broken off near the end, it's
  // just a drop. world positions
  draw(drop) {
    for (const [a, b, t, from] of this.bits(drop)) this.drawBit(a, b, t, from);
  },

  // its bits of the stream, each what drawBit() takes
  bits(drop) {
    const bits = [];
    const t = drop.travelled / drop.weapon.reach;
    const at = { x: drop.x, y: drop.y - drop.height, floor: drop.y };
    const owner = drop.owner;
    if (owner.stream === drop && !owner.dead && millis() - owner.shotAt < WATER.gap * 1000) {
      const bore = gunBore(owner, drop.weapon);
      const down = feetBelowCentre(owner.settings);
      bits.push([{ ...bore, floor: gunMuzzle(owner, drop.weapon).y + down }, at, 0, drop]);
    }
    const ahead = drop.prev && !drop.prev.done ? { x: drop.prev.x, y: drop.prev.y - drop.prev.height, floor: drop.prev.y } : null;
    // the further past breakUp, the more of it's come apart
    const apart = t > WATER.breakUp && arrowHash(7, drop.seed) < (t - WATER.breakUp) / (1 - WATER.breakUp); // weapons.js
    if (ahead && !apart && Math.hypot(ahead.x - at.x, ahead.y - at.y) <= WATER.breaks) bits.push([at, ahead, t, drop.prev]);
    else bits.push([{ ...at, y: at.y - ART_SCALE }, at, 1, drop]);
    return bits;
  },

  // the rows it's drawn in across it, t of the way along
  rows(t) {
    return t >= 1 ? ['body'] : t < WATER.thick[0] ? ['under', 'body', 'top'] : t < WATER.thick[1] ? ['body', 'top'] : ['body'];
  },

  // the stream from a to b ({ x, y, floor }: where it's drawn and the floor under it), t of the way
  // along (0 to 1): three px thick near the gun, thinning, and its shadow on the floor under it, for
  // drop (the one at b). t of 1 is a lone drop, lit on top
  drawBit(a, b, t, drop) {
    if (drop.height > 1 && !drop.over && !drop.lit()) pixelLine(a.x, a.floor, b.x, b.floor, () => WATER_COLOURS.shadow, true);
    // across it: down the screen for a stream going across, sideways for one going up or down it. by
    // the way the drop flies, not this short bit, which wobbles and would flip it into spikes
    const across = Math.abs(Math.cos(drop.angle)) >= Math.abs(Math.sin(drop.angle)) ? [0, ART_SCALE] : [ART_SCALE, 0];
    const offsets = { under: 1, body: 0, top: -1 };
    for (const row of this.rows(t)) {
      const [ox, oy] = across.map((n) => n * offsets[row]);
      pixelLine(a.x + ox, a.y + oy, b.x + ox, b.y + oy, () => WATER_COLOURS[row]);
    }
    if (t >= 1) pixelLine(a.x, a.y, a.x, a.y, () => WATER_COLOURS.top);
  },
};

// ---------- the gun in the hand ----------

// each gun's picture, pointing right with its grip px (grip: [col, row]) in the hand: a letter a px,
// '.' for none, coloured by its colours. bore is the px just past the end of its barrel, where its
// muzzle flash comes out (a half row between two). fore is where the other paw holds one that takes
// both, art px from the grip (poses.js. EXPERIMENT(attack-poses): take out the fores). drawn a picture px at a time and turned to the
// aim, flipped so it's never upside down (drawGun())
const GUN_LOOKS = {
  laser: {
    rows: [
      '..hhhh.......',
      '.hwwwwhhhhh..',
      'hwwrrwwwwwwwe',
      'swwwssssssssE',
      '.sssdgs......',
      '...ddg.......',
      '...ddg.......',
      '....d........',
    ],
    colours: { h: '#f8fafc', w: '#d9dee6', s: '#98a2b1', r: '#ff4b3e', e: '#ff8a7a', E: '#e0301f', d: '#3e4452', g: '#5a6272' },
    grip: [4, 5],
    bore: [13, 2.5],
  },
  scrap: {
    rows: [
      '..o........',
      '.ommmmmmmmm',
      '.oooMMtMMMp',
      '.nnnnnnnnnn',
      '.bbBnn.....',
      '.bbB.n.....',
      '.bbBnn.....',
      '..bB.......',
    ],
    colours: { o: '#a3582c', m: '#b8bec6', M: '#8d939b', t: '#d6c497', p: '#2a2c30', n: '#575c64', b: '#8a5a33', B: '#5e3c22' },
    grip: [2, 5],
    bore: [11, 2],
  },
  paintball: {
    rows: [
      '....hhhh......',
      '...hpqgyh.....',
      '...Hhhhhh.....',
      '.....kk.......',
      'TTaaaaaaaaaKKK',
      'tTaAAAAAAAa...',
      '..AkkkA.......',
      '...kk.........',
      '...kk.........',
    ],
    colours: { h: '#ece8dc', H: '#c9c4b5', p: '#ee5fae', q: '#f5d63d', g: '#62c94e', y: '#2fb3e0', k: '#2c3039', K: '#454b57', T: '#d7dbe2', t: '#a9afb9', a: '#4b8fe6', A: '#2f63b0' },
    grip: [3, 7],
    fore: [6, -1],
    bore: [14, 4],
  },
  // a toy: a see-through tank of water on top, a pump under the barrel
  water: {
    rows: [
      '....hhhh.......',
      '...hwtttt......',
      '...tTTTTT......',
      '..ggkkggggggg..',
      '.gggggggggggggo',
      '.GGGGGGGGGGGGOO',
      '..GGg..ooooo...',
      '..GG...OOOOO...',
      '..GG...........',
    ],
    colours: { h: '#cdeeff', w: '#f4fbff', t: '#8ccdf2', T: '#5aa6dd', k: '#3a3f4a', g: '#8ad64f', G: '#57a334', o: '#ff9d2e', O: '#d56f17' },
    grip: [3, 7],
    fore: [6, 0],
    bore: [15, 4.5],
  },
};

// muzzle flashes (GUNS' flash), pointing right from the bore, the grip px: two pictures each, the
// first the moment it fires and the second as it dies down. the same both sides of the middle row,
// since what comes out of a barrel goes out evenly round it.
//   powder  burning powder: a white-hot ball at the bore, flame out ahead and two little side jets
//   laser   the emitter flaring, a short beam of it ahead
const FLASH_POWDER = { w: '#fffbe8', y: '#ffd75a', o: '#ff8a2a' };
const FLASH_LASER = { w: '#fff0ee', e: '#ff9a8a', r: '#ff4b3e' };
const MUZZLE_FLASHES = {
  'powder-1': {
    rows: [
      '...o......',
      '..oyo..o..',
      '.oywyooy..',
      'owwwwyyyoo',
      '.oywyooy..',
      '..oyo..o..',
      '...o......',
    ],
    colours: FLASH_POWDER, grip: [0, 3],
  },
  'powder-2': {
    rows: [
      '..o....',
      '.oyo...',
      'oyyyooo',
      '.oyo...',
      '..o....',
    ],
    colours: FLASH_POWDER, grip: [0, 2],
  },
  'laser-1': {
    rows: [
      '.rr.....',
      'rewr....',
      'ewwweerr',
      'rewr....',
      '.rr.....',
    ],
    colours: FLASH_LASER, grip: [0, 2],
  },
  'laser-2': {
    rows: [
      '.r...',
      'rwerr',
      '.r...',
    ],
    colours: FLASH_LASER, grip: [0, 1],
  },
};

// how many picture px from its grip to its muzzle, in world px
function gunLength(weapon) {
  const look = GUN_LOOKS[GUNS[weapon.attack]?.look];
  return look ? (look.rows[0].length - look.grip[0]) * ART_SCALE : 0;
}

// how far from owner's middle the grip of their gun is, world px: gunOut(), or pulled back so the barrel
// isn't in a wall (clearFloor() in swings.js)
function gunHold(owner, weapon) {
  const long = gunLength(weapon);
  return clearFloor(owner, gunOut(owner.aimAngle) + long, 1, [owner.aimAngle])[0] - long;
}

// the same with no walls about, pointed along angle (radians)
// EXPERIMENT(attack-poses): take out all but GUN.hold, and GUN's out, up and down
function gunOut(angle) {
  if (!ATTACK_POSES) return GUN.hold;
  return GUN.hold + GUN.out * Math.min(1, Math.abs(Math.cos(angle)) * 1.4) + GUN.up * Math.max(0, -Math.sin(angle)) - GUN.down * Math.max(0, Math.sin(angle));
}

// where a gun's muzzle is now (world px), and which way's up for it (side: -1 aiming right, 1 left)
function gunMuzzle(owner, weapon) {
  const angle = owner.aimAngle;
  const reach = gunHold(owner, weapon) + gunLength(weapon);
  return { x: owner.x + Math.cos(angle) * reach, y: owner.y + Math.sin(angle) * reach, side: Math.cos(angle) < 0 ? 1 : -1 };
}

// how far a gun's moved over, world px, so its barrel's on the aim line through its owner's middle: all the
// way pointed up or down the screen, where a barrel beside it had the shot come out beside them (and swap
// sides as they turned), none pointed sideways, where the barrel's above the paw
function gunAside(owner, weapon) {
  const { grip, bore } = GUN_LOOKS[GUNS[weapon.attack].look];
  const cos = Math.cos(owner.aimAngle);
  const sin = Math.sin(owner.aimAngle);
  const v = (bore[1] - grip[1]) * ART_SCALE * (cos < 0 ? -1 : 1) * sin * sin;
  return { x: sin * v, y: -cos * v };
}

// where the end of a gun's barrel (its bore in GUN_LOOKS) is drawn now, world px, settled (drawGun())
function gunBore(owner, weapon) {
  const { grip, bore } = GUN_LOOKS[GUNS[weapon.attack].look];
  const a = owner.aimAngle;
  const u = (bore[0] - grip[0]) * ART_SCALE;
  const v = (bore[1] - grip[1]) * ART_SCALE * (Math.cos(a) < 0 ? -1 : 1);
  const hold = gunHold(owner, weapon);
  const aside = gunAside(owner, weapon);
  return {
    x: owner.x + aside.x + Math.cos(a) * hold + u * Math.cos(a) - v * Math.sin(a),
    y: owner.y + aside.y + Math.sin(a) * hold + u * Math.sin(a) + v * Math.cos(a),
  };
}

// a gun's picture (or a muzzle flash's) turned to angle (one of GUN.turns), flipped or not: a little
// canvas made once, with where its grip px lands on it
const GUN_SPRITES = new Map();

function gunSprite(look, angle, flip) {
  const turn = ((Math.round((angle / (Math.PI * 2)) * GUN.turns) % GUN.turns) + GUN.turns) % GUN.turns;
  const key = `${look}${turn}${flip}`;
  let sprite = GUN_SPRITES.get(key);
  if (sprite) return sprite;
  const { rows, colours, grip } = GUN_LOOKS[look] ?? MUZZLE_FLASHES[look] ?? HELD_LIGHTS[look] ?? FOLK_TOOLS[look]; // heldlights.js, townsfolk.js
  const a = (turn / GUN.turns) * Math.PI * 2;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const reach = Math.ceil(Math.hypot(rows[0].length, rows.length)) + 1;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = reach * 2 + 1;
  const ctx = canvas.getContext('2d');
  // each px of the canvas takes the picture px turned back onto it
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      const u = Math.round(x * cos + y * sin);
      const v = Math.round((-x * sin + y * cos) * (flip ? -1 : 1));
      const letter = rows[v + grip[1]]?.[u + grip[0]];
      if (!letter || letter === '.') continue;
      ctx.fillStyle = colours[letter];
      ctx.fillRect(x + reach, y + reach, 1, 1);
    }
  }
  sprite = { canvas, reach };
  GUN_SPRITES.set(key, sprite);
  return sprite;
}

// is the gun behind them, aiming up the screen? drawn before the body then (Character.drawBody())
function gunBehind(owner) {
  return Math.sin(owner.aimAngle) < -0.4;
}

// the gun in owner's hand pointing where they aim, jumping back and up as it fires and settling
// (its GUNS kick and climb), its muzzle flash out of the end for the first moment. world positions
function drawGun(owner, weapon) {
  const gun = GUNS[weapon.attack];
  const { x: gx, y: gy, angle, flip, since } = gunAt(owner, weapon);
  push();
  // on the same px as its owner's picture, so it doesn't slip about in their paws
  translate(Math.round(owner.x), Math.round(owner.y));
  drawGunSprite(gunSprite(gun.look, angle, flip), gx, gy);
  if (gun.flash && since < GUN.flashTime) drawMuzzleFlash(owner, gun, gx, gy, angle, flip, since);
  pop();
}

// where a gun in owner's hand is now: its grip in whole art px from their middle, the angle it's at,
// whether it's flipped over, the seconds since it fired, and its fore (GUN_LOOKS). the paws holding it go
// by this too (poses.js. EXPERIMENT(attack-poses): it can stay without its fore)
function gunAt(owner, weapon) {
  const gun = GUNS[weapon.attack];
  const since = owner.shotAt === undefined ? Infinity : (millis() - owner.shotAt) / 1000;
  // its kick's held a drawing at a time, starting from all of it (BEAT in swings.js)
  const k = Math.max(0, 1 - Math.floor(since * BEAT.quick) / BEAT.quick / GUN.kickTime) ** 2;
  const flip = Math.cos(owner.aimAngle) < 0;
  const angle = owner.aimAngle + radians(gun.climb) * k * (flip ? 1 : -1);
  const out = gunHold(owner, weapon) - gun.kick * 2 * k;
  const aside = gunAside(owner, weapon);
  return { x: Math.round((Math.cos(angle) * out + aside.x) / ART_SCALE), y: Math.round((Math.sin(angle) * out + aside.y) / ART_SCALE), angle, flip, since, fore: GUN_LOOKS[gun.look].fore };
}

// a gun's muzzle flash, its grip at art px gx, gy
function drawMuzzleFlash(owner, gun, gx, gy, angle, flip, since) {
  // the bore turned with the gun (gunSprite() turns each px back the same way). the flash goes along
  // the aim, where the shot went, not up with the barrel's jump
  const { grip, bore } = GUN_LOOKS[gun.look];
  const u = bore[0] - grip[0];
  const v = (bore[1] - grip[1]) * (flip ? -1 : 1);
  const fx = Math.round(gx + u * Math.cos(angle) - v * Math.sin(angle));
  const fy = Math.round(gy + u * Math.sin(angle) + v * Math.cos(angle));
  drawGunSprite(gunSprite(gun.flash[since < GUN.flashTime / 2 ? 0 : 1], owner.aimAngle, false), fx, fy);
}

// a gunSprite() with its grip px on art px ax, ay from game px x, y
function drawGunSprite({ canvas, reach }, ax, ay, x = 0, y = 0) {
  const ctx = drawingContext;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, x + (ax - reach) * ART_SCALE, y + (ay - reach) * ART_SCALE, canvas.width * ART_SCALE, canvas.height * ART_SCALE);
  ctx.imageSmoothingEnabled = smooth;
}
