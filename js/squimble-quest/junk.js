// throwing junk: the sqwomp lobber's attack (enemies/sqwomp-lobber.json), a weapon whose attack is "throw"
// (WEAPON_ATTACKS in weapons.js). it takes its chargeTime to dig something out and heave it over its head, then lobs
// it at the spot it's aiming at. up and over, so it comes down on whoever's still stood there, and nobody nearer
// than about its weapon's `nearest` gets hit at all: it sails over them. getting hit as it winds up makes it drop
// it (fumble()).
//
// it flies like an arrow (Arrow in weapons.js: walls, solid objects, who it hits, rolling through it), then bounces
// off what it hit and lies there a moment. which bit of junk is only for looks and its sound, they all hit the same.
// to add one, draw it in JUNK

// art px, drawn the way up it lies on the floor. bounce: how much of its speed it keeps each time it lands, and
// sound: what that sounds like (sounds/)
const JUNK = {
  boot: {
    bounce: 0.3, sound: 'junk-thud',
    rows: [
      '.DDDDDD......',
      'DkkkkkkD.....',
      'DBBbbbdD.....',
      '.DBbbydD.....',
      '.DBbbbdD.....',
      '.DBbbydDDD...',
      '.DBbbbbbbbDD.',
      '.DBBbbbbbbbdD',
      '.DbbbbbbbbddD',
      '.DdddddddDDD.',
      '.sssssDDD....',
      '.sss..sssssss',
    ],
    colours: { D: '#4a2a18', B: '#b07a48', b: '#8a5532', d: '#6b3f24', k: '#32140a', y: '#e0c48a', s: '#33272a' },
  },
  can: {
    bounce: 0.5, sound: 'junk-clank',
    rows: [
      '.......OO.',
      '.....OOAMO',
      '..OOOMMMO.',
      '.OAIIIIIO.',
      'OAIIIIIISO',
      'OMAAMMSrrO',
      'ORRMMMSrrO',
      'ORGGGGggrO',
      'OGGWWWgggO',
      'OGGWWWgrrO',
      'OGGGGggrrO',
      'ORRRMRRrrO',
      '.OORRrrOO.',
      '...OOOO...',
    ],
    colours: { O: '#3c474e', A: '#d3d8d2', M: '#a3acab', S: '#747f84', I: '#2b2f33', G: '#5f9a62', g: '#437048', W: '#f3f0e2', R: '#b0643a', r: '#7d4024' },
  },
  tyre: {
    bounce: 0.62, sound: 'junk-thud',
    rows: [
      '....KK.KKK.....',
      '..KKLLKLLLKK...',
      '.KLLLLLLLLLLK..',
      '.KLLMMMMMMLLKK.',
      'KLLMKKKKKKMMLK.',
      'KLLMK....KKMMLK',
      '.LMK......KMMMK',
      'KLMK.......KMK.',
      'KLMK......wK...',
      '.LMK.....wK....',
      'KLMMK....KMKK..',
      'KLLMMKKKKMMMMK.',
      '.KLMMMMMMMMMK..',
      '..KKMMMMMMKK...',
      '....KKK.KK.....',
    ],
    colours: { K: '#26262e', L: '#747886', M: '#4d505d', w: '#c9b48a' },
  },
  bones: {
    bounce: 0.35, sound: 'junk-clank',
    rows: [
      '.........w.w...',
      '.wwww..w.w.v.ww',
      'wwwwww.w.w.vww.',
      'wwkwwwwwwwwwwv.',
      'wwwwwv.w.w.vvv.',
      '.vvvv..v.v.v.vv',
      '.........v.v...',
    ],
    colours: { w: '#f3f0e2', v: '#b9b7a6', k: '#4a4038' },
  },
  kettle: {
    bounce: 0.45, sound: 'junk-clank',
    rows: [
      '....KKKKKK....',
      '...K......K...',
      '..K...OO...K..',
      '..K..OAMO..K..',
      '..KOOOOOOOOK..',
      '...OAABBBdO.OO',
      '..OABBBBBddOdO',
      '.OABBBBBBddddO',
      '.OABBBBBBdddO.',
      '.OBBBBBBBddO..',
      '.OBBBBBBdRdO..',
      '..OddddddRO...',
      '...OOOOOOO....',
    ],
    colours: { K: '#33272a', O: '#23404f', A: '#a9d3dc', B: '#5b9fb3', M: '#a3acab', d: '#3d7488', R: '#b0643a' },
  },
};

// px, seconds and px/s. up: how high it goes over a straight line there, least and as much of the way it's going,
// so a longer throw goes higher. turn: seconds a quarter turn takes, its own for each throw. reach: how near its
// spot on the floor has to come to someone's, over half their width and up and down, and head: how much of
// their height it can hit. gravity, slide (how much of its speed along the floor it keeps each bounce), knock: how
// fast it comes back off who it hit, and up. still: the slowest it bounces, and lies: how long it's there after,
// breaking up over the last fade. tips: how fast it slides off the edge of a cliff it's half over
const THROW = { up: [44, 0.32], turn: [0.09, 0.16], reach: [6, 16], head: 0.8, gravity: 1100, slide: 0.45, knock: [70, 170], still: 45, lies: 2.2, fade: 0.5, tips: 70 };

// where the junk goes in a throw's sheet of 5 frames (attackImage: digging, up, back, thrown, after), in art px from
// the middle of its feet to the middle of the junk: how far behind it, and up. ones without a sheet hold it over
// their head. digs and heaves are when it's got it and when it leans back, in parts of the chargeTime, and thrown and after how long
// those frames last
const THROW_POSE = { frames: 5, up: { back: 1, up: 38 }, back: { back: 5, up: 37 }, digs: 0.35, heaves: 0.65, thrown: 0.12, after: 0.35 };

const throwsJunk = (weapon) => weapon?.attack === 'throw';

// ---------- in its hands ----------

// which frame of its sheet c is on, or null when it isn't throwing
function throwFrame(c) {
  if (c.charge !== null) {
    if (!throwsJunk(c.chargeWeapon)) return null;
    const t = c.charge / c.chargeWeapon.chargeTime;
    return t < THROW_POSE.digs ? 0 : t < THROW_POSE.heaves ? 1 : 2;
  }
  if (!throwsJunk(c.currentWeapon()) || c.threwAt === undefined) return null;
  const since = (millis() - c.threwAt) / 1000;
  return since < THROW_POSE.thrown ? 3 : since < THROW_POSE.thrown + THROW_POSE.after ? 4 : null;
}

// the junk c's holding up: { name, x, y } round its middle in world px, or null
function heldJunk(c) {
  const frame = c.charge === null || c.dead ? null : throwFrame(c);
  if (frame !== 1 && frame !== 2) return null;
  c.junk ??= randomJunk();
  const { x, up } = junkAt(c, frame === 1 ? THROW_POSE.up : THROW_POSE.back);
  return { name: c.junk, x, y: c.y + c.h / 2 - up };
}

function junkAt(c, pose) {
  if (c.settings.attackImage?.frames !== THROW_POSE.frames) return { x: c.x, up: c.h + 12 };
  return { x: c.x - Math.sign(c.facing.x) * pose.back * ART_SCALE, up: pose.up * ART_SCALE };
}

function randomJunk() {
  const names = Object.keys(JUNK);
  return names[Math.floor(Math.random() * names.length)];
}

function drawHeldJunk(c) {
  const held = heldJunk(c);
  if (held) drawJunk(junkPicture(held.name, 0), held.x, held.y);
}

// ---------- throwing it ----------

// from WEAPON_ATTACKS (weapons.js), at the spot it's aiming at (Character.aimAt())
function throwJunk(owner, hit, world) {
  const far = Math.max(hit.nearest, Math.min(hit.reach, owner.aimDistance));
  weaponSound(owner, hit.attackSound, hit, heaviness(hit)); // weapons.js
  world.arrows.push(new Thrown(owner, { ...hit, reach: far }, owner.aimAngle));
  owner.threwAt = millis();
}

// it was hit with something held up, so it comes down on the floor beside it
function fumble(c, world) {
  if (!heldJunk(c)) return;
  const dropped = new Thrown(c, c.chargeWeapon, c.aimAngle);
  dropped.tumble(randomBetween(-30, 30), randomBetween(0, 30), 0);
  world.arrows.push(dropped);
}

class Thrown extends Arrow {
  // weapon's reach is how far this one's going
  constructor(owner, weapon, angle) {
    super(owner, weapon, angle);
    this.junk = owner.junk ?? randomJunk();
    owner.junk = null;
    this.fireproof = true;
    const { rows } = JUNK[this.junk];
    // px from its bottom to its middle
    this.half = (rows.length * ART_SCALE) / 2;
    this.wide = rows[0].length * ART_SCALE;
    const from = junkAt(owner, THROW_POSE.back);
    this.height = this.startHeight = Math.max(10, from.up - this.half - owner.sink * owner.h);
    this.peak = Math.max(THROW.up[0], weapon.reach * THROW.up[1]);
    this.turning = randomBetween(...THROW.turn) * (Math.cos(angle) < 0 ? -1 : 1);
    this.turned = 0;
    // once it's hit something: { x, y (px/s along the floor), up (px/s), still (seconds it's been lying there) }
    this.loose = null;
  }

  // its sounds play from where it is, heard like its thrower's (weaponSound() in weapons.js)
  get inPreview() {
    return this.owner.inPreview;
  }

  get audible() {
    return this.owner.audible;
  }

  update(dt, world) {
    if (this.loose) return this.bounce(dt, world.map);
    this.turned += dt;
    // hitting someone ends an arrow, but this carries on loose
    return super.update(dt, world) || this.loose !== null;
  }

  // batted back, it goes flat and hard instead of up and over, its middle where an arrow would be
  sentBack(...args) {
    super.sentBack(...args);
    this.height = this.startHeight = Math.max(6, this.height - this.half);
    this.turning *= 0.5;
  }

  // up and over
  fall(t) {
    if (this.batted) return super.fall(t);
    return 1 - t + ((4 * this.peak) / this.startHeight) * t * (1 - t);
  }

  // it has to come down on them: by them on the floor, and no higher than they are. an arrow goes by where it's seen,
  // but this is often seen in front of someone it's way over
  touches(target) {
    const down = feetBelowCentre(target.settings);
    return Math.abs(target.x - this.x) < target.w / 2 + THROW.reach[0] && Math.abs(target.y + down - this.y) < THROW.reach[1] && this.height < target.h * THROW.head;
  }

  // off them, back the way it came
  strike(target) {
    super.strike(target);
    if (this.goesThrough(target)) return;
    this.tumble(-Math.cos(this.angle) * THROW.knock[0], -Math.sin(this.angle) * THROW.knock[0], THROW.knock[1]);
  }

  // a wall, the same
  stick() {
    this.clatter();
    this.tumble(-Math.cos(this.angle) * THROW.knock[0], -Math.sin(this.angle) * THROW.knock[0], 0);
  }

  // down on the floor, gone with a splash, or past the edge of a cliff and still on its way down
  land(map) {
    this.height = 0;
    const down = (4 * this.peak + this.startHeight) * (this.weapon.arrowSpeed / this.weapon.reach);
    this.from = this.levelAt(map, this.x, this.y);
    this.offEdge(map);
    if (this.height > 0) return this.tumble(Math.cos(this.angle) * this.weapon.arrowSpeed, Math.sin(this.angle) * this.weapon.arrowSpeed, -down);
    if (this.splashed(map)) return;
    this.clatter();
    const { bounce } = JUNK[this.junk];
    const speed = this.weapon.arrowSpeed * THROW.slide * bounce;
    this.tumble(Math.cos(this.angle) * speed, Math.sin(this.angle) * speed, down * bounce);
  }

  tumble(x, y, up) {
    this.loose = { x, y, up, still: 0 };
  }

  // false once it's gone
  bounce(dt, map) {
    const l = this.loose;
    if (l.sunk) return false;
    // it was going by where it's seen till now, so the ground it's over is what it's seen on
    if (!l.started) this.from = this.levelAt(map, this.x, this.y);
    l.started = true;
    this.offEdge(map);
    if (l.up === 0 && this.height === 0) {
      l.still += dt;
      l.x = this.leaning(map) * THROW.tips;
      l.y = 0;
      if (l.x && !this.blocked(map, this.x + l.x * dt, this.y)) {
        this.x += l.x * dt;
        this.turned += dt * 0.5;
      }
      return l.still < THROW.lies;
    }
    this.turned += dt * 0.7;
    const x = this.x + l.x * dt;
    const y = this.y + l.y * dt;
    // it stops at walls rather than going in
    if (this.blocked(map, x, y)) l.x = l.y = 0;
    else Object.assign(this, { x, y });
    l.up -= THROW.gravity * dt;
    this.height += l.up * dt;
    if (this.height > 0) return true;
    this.height = 0;
    this.offEdge(map);
    if (this.height > 0) return true;
    this.from = this.levelAt(map, this.x, this.y);
    if (this.splashed(map)) return true;
    const { bounce } = JUNK[this.junk];
    const up = -l.up * bounce;
    if (up > THROW.still) this.clatter(up / 400);
    l.up = up > THROW.still ? up : 0;
    l.x *= THROW.slide;
    l.y *= THROW.slide;
    return true;
  }

  // over a cliff's face, or past the edge at its side, it's the ground below it's over, which is drawn as much further down
  // the screen as it's lower. so its spot goes down there and it's that much higher up, and looks to be where it was
  offEdge(map) {
    if (!this.from) return;
    const kind = Cliffs.kind(map, map.colAt(this.x), map.rowAt(this.y)); // cliffs.js
    if (kind === 'steps' || (kind !== 'front' && this.levelAt(map, this.x, this.y) >= this.from)) return;
    for (let down = TILE; down <= this.from; down += TILE) {
      const y = this.y + down;
      const on = Cliffs.kind(map, map.colAt(this.x), map.rowAt(y));
      if (on === 'front' || on === 'steps' || this.levelAt(map, this.x, y) !== this.from - down) continue;
      this.y = y;
      this.height += down;
      this.from -= down;
      return;
    }
  }

  // which way it slides, lying half over the edge at a cliff's side or up against one: -1, 1, or 0 if it's flat
  leaning(map) {
    const [left, right] = [-1, 1].map((d) => this.levelAt(map, this.x + (d * this.wide) / 2, this.y));
    return Math.abs(left - right) < TILE / 2 || Math.min(left, right) > this.from ? 0 : Math.sign(left - right);
  }

  // into a liquid, or down a pit
  splashed(map) {
    const tile = map.get(map.colAt(this.x), map.rowAt(this.y));
    if (!tile?.liquid && !tile?.pit) return false;
    if (tile.liquid && typeof Surface !== 'undefined') Surface.plop(tile, this.x, this.y, this.wide / 2, map); // surface.js
    this.loose = { x: 0, y: 0, up: 0, still: 0, sunk: true };
    return true;
  }

  // loud: 0 to 1
  clatter(loud = 1) {
    const { sound } = JUNK[this.junk];
    weaponSound(this, sound, { ...this.weapon, soundVolume: this.weapon.soundVolume * Math.min(1, loud) });
    if (!this.inPreview) Particles.burst('dust', this.x, this.y); // particles.js
  }

  // only the one straight under it (draw()): the sun's as well looked like two things in the air
  shadowLines() {
    return [];
  }

  draw() {
    if (this.loose?.sunk) return;
    const ctx = drawingContext;
    const turns = Math.floor(this.turned / this.turning);
    // on the floor under it, wherever the light is, so you can see where to get out of. it gets darker and sharper as
    // it comes down
    if (!this.over) {
      const near = 1 - Math.min(1, this.height / 140);
      const gone = this.loose ? Math.max(0, (this.loose.still - THROW.lies + THROW.fade) / THROW.fade) : 0;
      ctx.save();
      ctx.globalAlpha *= (0.3 + near * 0.12) * (1 - gone);
      const shadow = junkShadow(this.junk, turns, this.height < 16 ? 0 : this.height < 60 ? 1 : 2);
      // tucked in under it once it's down, with 2 art px showing
      const tuck = Math.max(0, (shadow.height / 2 - 2) * ART_SCALE - this.height);
      drawJunk(shadow, this.x, this.y - tuck);
      ctx.restore();
    }
    const left = this.loose ? THROW.lies - this.loose.still : Infinity;
    // blinking out like a dropped thing about to go
    if (left < THROW.fade && Math.floor(left * 16) % 2) return;
    drawJunk(junkPicture(this.junk, turns), this.x, this.y - this.height - this.half);
  }
}

// ---------- its pictures ----------

// one for each way up, kept
const JUNK_PICTURES = new Map();

// a piece of junk, turned by whole quarter turns so it stays clean pixel art. 1 px to an art px
function junkPicture(name, turns) {
  const quarter = ((turns % 4) + 4) % 4;
  const key = name + quarter;
  let canvas = JUNK_PICTURES.get(key);
  if (!canvas) {
    const { rows, colours } = JUNK[name];
    const [w, h] = [rows[0].length, rows.length];
    canvas = document.createElement('canvas');
    canvas.width = quarter % 2 ? h : w;
    canvas.height = quarter % 2 ? w : h;
    const ctx = canvas.getContext('2d');
    rows.forEach((row, r) => [...row].forEach((letter, c) => {
      if (letter === '.') return;
      const [px, py] = [[c, r], [h - 1 - r, c], [w - 1 - c, h - 1 - r], [r, w - 1 - c]][quarter];
      ctx.fillStyle = colours[letter];
      ctx.fillRect(px, py, 1, 1);
    }));
    JUNK_PICTURES.set(key, canvas);
  }
  return canvas;
}

// its shadow on the floor: its shape as it's turned, laid flat (half as deep as it's tall), its edge soft art px wide
function junkShadow(name, turns, soft) {
  const key = `${name}${((turns % 4) + 4) % 4} shadow ${soft}`;
  let canvas = JUNK_PICTURES.get(key);
  if (!canvas) {
    const picture = junkPicture(name, turns);
    const { width: w, height: h } = picture;
    canvas = document.createElement('canvas');
    canvas.width = w + soft * 2;
    canvas.height = Math.ceil(h / 2) + soft * 2;
    const ctx = canvas.getContext('2d');
    // the same shape over and over, a little to each side
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 1 / (soft * 2 + 1) ** 2;
    const flat = document.createElement('canvas');
    flat.width = w;
    flat.height = Math.ceil(h / 2);
    const fc = flat.getContext('2d');
    for (let y = 0; y < h; y++) fc.drawImage(picture, 0, y, w, 1, 0, Math.floor(y / 2), w, 1);
    fc.globalCompositeOperation = 'source-in';
    fc.fillRect(0, 0, w, h);
    for (let dy = 0; dy <= soft * 2; dy++) for (let dx = 0; dx <= soft * 2; dx++) ctx.drawImage(flat, dx, dy);
    JUNK_PICTURES.set(key, canvas);
  }
  return canvas;
}

// one of those with its middle at world x, y
function drawJunk(canvas, x, y) {
  const ctx = drawingContext;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  const { width: w, height: h } = canvas;
  ctx.drawImage(canvas, Math.round(x / ART_SCALE - w / 2) * ART_SCALE, Math.round(y / ART_SCALE - h / 2) * ART_SCALE, w * ART_SCALE, h * ART_SCALE);
  ctx.imageSmoothingEnabled = smooth;
}
