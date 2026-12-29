// the frying pan: a slow swing (weapons.js) with a `parry`. for the first `parry` seconds of each one, anything shot or
// thrown at them, from any side, is hit away where they're aiming. swing at nothing and it's a long wait for the next, but hitting
// something back readies it straight away, so you can keep going for as long as you keep hitting them.
//
//   swing    a click, like any other weapon. holding attack does nothing more
//   catch    Arrow.update() (weapons.js) asks catches() on its way in, so arrows, bullets and junk all work, and
//            sendBack() turns the shot round. it's carried round in front of them, then goes after the nearest one
//            roughly where they're aiming (home), whoever shot it. swung at the last moment (PAN.perfect) it hits harder
//   ready    how long till the next swing is under your feet (drawParryBar()), flashing full when one's hit back
//   heat     each one makes the pan hotter for a while (Character.heat), and the next bonk to land uses that up for
//            more damage. the clang goes up a note each time as well

// px, seconds and radians unless said
const PAN = {
  // how near a shot has to get, on the floor, and how high up it can be
  reach: 50,
  height: 64,
  // caught this soon after clicking it's perfect
  perfect: 0.15,
  // how long after one it still sends others back
  after: 0.15,
  // where it goes back from (the middle of the pan), how long it takes to be carried round to there, how much faster, between what speeds, and how far at least
  out: 32,
  carry: 0.06,
  faster: 1.6,
  speeds: [620, 1500],
  far: 460,
  // how far either side of their aim it looks for someone to go after
  toward: 0.75,
  // how much more a perfect one hurts
  harder: 1.6,
  // how long everything stops for one, and for a perfect one
  stop: 0.08,
  perfectStop: 0.15,
  // the most it heats up, how long that lasts, and how much more damage each bit is
  hottest: 3,
  hotFor: 6,
  burn: 12,
  // semitones up the clang is, by how hot it was
  notes: [0, 4, 7, 12],
  // px of a sent back shot's streak
  streak: 64,
  colour: '#ffd84a',
  // how long its bar flashes when one's hit back, its colour when it's hot, and what its iron glows at each bit of heat, and how much
  flash: 0.12,
  hot: '#ff7a2a',
  glows: [['#cf3a14', 0.6], ['#f2661a', 0.7], ['#ffb03a', 0.76]],
};

// how far down the map someone's feet are
function feetOf(c) {
  return c.y + feetBelowCentre(c.settings); // character.js
}

class Parry extends MeleeSwing {
  constructor(owner, weapon, angle, backhand) {
    super(owner, weapon, angle, backhand);
    // seconds since it was clicked, and since it hit something back, or null
    this.up = 0;
    this.rung = null;
  }

  // would it send something back now?
  get live() {
    return this.rung !== null ? this.rung < PAN.after : this.up <= this.weapon.parry;
  }

  update(dt, targets, map) {
    this.up += dt;
    if (this.rung !== null) this.rung += dt;
    super.update(dt, targets, map);
  }

  // the first thing it hits uses up the heat, for everything this swing hits. not what this swing's just put in
  strike(target, angle) {
    const { owner } = this;
    if (owner.heatFor > 0 && this.rung === null) {
      this.weapon = { ...this.weapon, damage: this.weapon.damage + owner.heat * PAN.burn, knockback: this.weapon.knockback * (1 + owner.heat * 0.25), hitStop: this.weapon.hitStop + owner.heat * 0.02 };
      owner.heat = owner.heatFor = 0;
      weaponSound(target, 'pan-sizzle', this.weapon);
      if (!owner.inPreview) for (let i = 0; i < 4; i++) Particles.burst('sizzle-steam', target.x + randomBetween(-8, 8), target.y, { height: target.h * 0.3 }); // particles.js
    }
    super.strike(target, angle, this.weapon);
  }

  // is shot (an Arrow) close enough to hit back, and not already past them?
  catches(shot) {
    const { owner } = this;
    if (!this.live || shot.kind === 'water') return false;
    const x = shot.x - owner.x;
    const y = (shot.y - feetOf(owner)) / SWING.flat;
    return Math.hypot(x, y) < PAN.reach && shot.height < PAN.height
      && x * Math.cos(shot.angle) + y * Math.sin(shot.angle) < 10;
  }

  // hits shot back, wherever the swing had got to
  sendBack(shot, world) {
    const { owner, weapon } = this;
    const perfect = this.rung === null && this.up <= PAN.perfect;
    const home = this.nearest(Math.max(shot.weapon.reach, PAN.far), world);
    const angle = home ? Math.atan2(feetOf(home) - feetOf(owner), home.x - owner.x) : owner.aimAngle;
    const away = home ? Math.hypot(home.x - owner.x, home.y - owner.y) : 0;
    const damage = Math.max(shot.weapon.damage * weapon.parryPower, weapon.damage) * (perfect ? PAN.harder : 1);
    const out = Math.min(PAN.out, away || PAN.out);
    const from = { x: shot.x - owner.x, y: shot.y - feetOf(owner), height: shot.height };
    shot.sentBack(owner, angle, world.map.clearLine(owner.x, owner.y, owner.x + Math.cos(angle) * out, owner.y + Math.sin(angle) * out) ? out : 0, {
      ...shot.weapon,
      damage: Math.round(damage),
      arrowSpeed: constrain(shot.weapon.arrowSpeed * PAN.faster * (perfect ? 1.25 : 1), ...PAN.speeds),
      reach: Math.max(shot.weapon.reach, PAN.far, away * 1.5),
      // through everyone till it gets to them (Arrow.goesThrough())
      pierce: Infinity,
      knockback: Math.max(shot.weapon.knockback, perfect ? 460 : 320),
      stagger: Math.max(shot.weapon.stagger, 0.35),
      hitStop: Math.max(shot.weapon.hitStop, 0.07),
      shake: Math.max(shot.weapon.shake, 6),
    }, home);

    // everything stops with it on the pan
    const stop = perfect ? PAN.perfectStop : PAN.stop;
    shot.heldFor = stop;
    shot.carried = { from, to: { x: shot.x - owner.x, y: shot.y - feetOf(owner), height: shot.height }, time: 0 };
    carryRound(shot, 0);
    this.shot = shot;
    owner.freeze(stop);
    owner.camera?.shake(perfect ? 9 : 5, 0.3);
    owner.camera?.kick(angle, perfect ? 7 : 4);
    const was = owner.heatFor > 0 ? owner.heat : 0;
    weaponSound(owner, 'pan-clang', { ...weapon, soundWobble: 0 }, 2 ** (PAN.notes[was] / 12));
    if (!owner.inPreview) Particles.burst('sparks', shot.x, shot.y, { height: shot.height, angle });
    if (perfect) DamageNumbers.say(owner, 'Perfect!', DAMAGE_NUMBER.bigSize, PAN.colour);

    this.meet(angle);
    this.rung = 0;
    owner.heat = Math.min(PAN.hottest, was + 1);
    owner.heatFor = PAN.hotFor;
    // ready again
    owner.attackCooldown = 0;
    owner.comboLeft = weapon.swingTime + weapon.comboWindow;
  }

  // the pan's on the shot, half way through a swing towards angle: this one hurried on, or if it had already gone by,
  // one back the other way
  meet(angle) {
    const past = () => swingWay(this) * swingPose(this).off; // swings.js
    this.time = Math.max(0, this.time);
    if (past() > 0.3) {
      this.backhand = !this.backhand;
      this.owner.backhand = !this.backhand;
      this.time = 0;
    }
    this.angle = angle;
    while (past() < 0 && this.time < this.weapon.swingTime) this.time += this.weapon.swingTime / 60;
  }

  // the nearest one roughly where they're aiming, up to far px off with no wall in the way, or null
  nearest(far, world) {
    const { owner } = this;
    const away = (t) => Math.hypot(t.x - owner.x, feetOf(t) - feetOf(owner));
    const off = (t) => Math.abs(angleDifference(Math.atan2(feetOf(t) - feetOf(owner), t.x - owner.x), owner.aimAngle));
    return owner.targets(world).filter((t) => !t.dead && away(t) < far && off(t) < PAN.toward && this.clearTo(t, world.map)).sort((a, b) => away(a) - away(b))[0] ?? null;
  }

  draw(behind = false) {
    super.draw(behind);
    if (!behind && this.rung !== null && this.rung < 0.05) drawPanStar(this);
  }
}

// a shot that's stopped on the pan, dt seconds on: from where it was caught, round them to in front (sendBack())
function carryRound(shot, dt) {
  const { owner, carried } = shot;
  if (!carried) return;
  carried.time += dt;
  const { from, to } = carried;
  const t = Math.min(1, carried.time / PAN.carry);
  const start = Math.atan2(from.y, from.x);
  const angle = start + angleDifference(Math.atan2(to.y, to.x), start) * t;
  const out = lerp(Math.hypot(from.x, from.y), Math.hypot(to.x, to.y), t);
  Object.assign(shot, { x: owner.x + Math.cos(angle) * out, y: feetOf(owner) + Math.sin(angle) * out, height: lerp(from.height, to.height, t) });
  if (t === 1) shot.carried = null;
}

// ---------- its pictures ----------

// art px along it that the iron starts
const PAN_IRON = 7;

// a pan's picture with its iron glowing, heat 0 to PAN.hottest
function hotPicture(picture, heat) {
  if (!heat) return picture;
  picture.hot ??= [];
  return picture.hot[heat] ??= {
    ...picture,
    turned: new Map(),
    px: picture.px.map((px, i) => {
      if (!px || i % picture.w < PAN_IRON) return px;
      const [glow, much] = PAN.glows[heat - 1];
      const mixed = hexToRgb(glow).map((to, n) => {
        const from = (px >>> (n * 8)) & 255;
        return Math.round(from + (to - from) * much);
      });
      return ((255 << 24) | (mixed[2] << 16) | (mixed[1] << 8) | mixed[0]) >>> 0;
    }),
  };
}

const PAN_STAR = [
  '......#......',
  '......#......',
  '.....#o#.....',
  '.....#o#.....',
  '#####ooo#####',
  '.##ooooooo##.',
  '...#ooooo#...',
  '...#ooooo#...',
  '..#ooo#ooo#..',
  '..#o##.##o#..',
  '.##.......##.',
];

// where the shot hit it
function drawPanStar({ shot }) {
  const at = snapBox(Math.round(shot.x), Math.round(shot.y - shot.height - (shot.half ?? 0)), 0, 0); // art.js
  push();
  noStroke();
  PAN_STAR.forEach((row, r) => [...row].forEach((letter, c) => {
    if (letter === '.') return;
    fill(letter === 'o' ? '#ffffff' : PAN.colour);
    rect(at.x + (c - 6) * ART_SCALE, at.y + (r - 5) * ART_SCALE, ART_SCALE, ART_SCALE);
  }));
  pop();
}

// behind a shot that's been sent back, while it's flying. from sketch.js, before the shot
function drawStreak(shot) {
  if (shot.stuck !== null || shot.sinking || shot.loose || shot.done || shot.heldFor > 0) return;
  const long = Math.min(PAN.streak, shot.travelled);
  if (long < ART_SCALE * 2) return;
  const y = shot.y - shot.height - (shot.half ?? 0);
  const [cos, sin] = [Math.cos(shot.angle), Math.sin(shot.angle)];
  // one down each side of a bit of junk
  for (const off of shot.half ? [-shot.half * 0.5, shot.half * 0.5] : [0]) {
    const [x0, y0] = [shot.x - sin * off, y + cos * off];
    pixelLine(x0 - cos * long, y0 - sin * long, x0, y0, (i, n) => `rgba(255, 236, 160, ${0.85 * ((i + 1) / n)})`); // guns.js
  }
}

// under their feet: how long till the pan can be swung again, or how hot it is, going faint as it cools
function drawParryBar(c) {
  const rung = c.swing?.rung ?? Infinity;
  if (rung < PAN.flash) c.drawFeetBar(1, '#ffffff', 2);
  else if (c.attackCooldown > 0) c.drawFeetBar(1 - Math.min(1, c.attackCooldown / c.currentWeapon().cooldown), 'rgba(255, 255, 255, 0.55)');
  else if (c.heatFor > 0) c.drawFeetBar(c.heat / PAN.hottest, PAN.hot, 0, Math.min(1, c.heatFor));
}
