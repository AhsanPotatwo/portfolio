// how swings and jabs look: the weapon in the attacker's hands whipping round (or thrusting out) and
// settling, and the slash it leaves in the air. what they hit is MeleeSwing and Jab (weapons.js), which
// go by swingPose() for when the blade gets there and easeOut() for how fast a point goes out.
//
// the weapon is its item's heldImage (items.js), drawn pointing right with the hands on its left end,
// blade down if it's only got one edge (an axe), since that's the side that leads. without one it's the
// item's icon turned to point the same way. a weapon that isn't an item (the grunt's claws) is just the
// slash.
//
// an attack goes:
//   windup    (if it has one) the weapon's drawn back past the start of the arc, or a spear's pulled in
//   sweep     quick off the mark and slowing, carried a bit past the end of the arc by its own weight
//             and settling back (whip()). the hands go round less than the blade does, so the wrists
//             flick rather than it turning like a clock's hand
//   held out  Character.follow (character.js): still out where it ended up for as long as the combo can
//             carry on, so the next swing starts from where this one stopped
//   put away  back in to the body and gone (SWING.away)
// and the slash comes out from under the blade, its tail catching its head up.

// in px, seconds or parts unless said
const SWING = {
  // how far from the middle the hands are, the most further they reach mid swing to get the weapon out to
  // its reach, and the furthest they go out in a jab
  hold: 11,
  stretch: 10,
  arm: 26,
  // degrees past the start of the arc a windup draws back, and a swing without one starts from
  raise: 30,
  cock: 14,
  // how much of the blade's turn the hands do
  wrist: 0.65,
  // how many of its swingTimes the weapon takes to come to rest, and how far it's carried past the end
  // (whip()), plus how much more for a hit as hard as heavy() 1
  settle: 1.7,
  carry: 1.2,
  carryHeavy: 0.4,
  // a jab: px it's pulled in by its windup, and the furthest out its point is held once it's over
  pull: 12,
  ready: 58,
  // how fast it follows the aim once it's over (approach() in utils.js), seconds to put it away, and
  // the degrees it drops as it goes
  turn: 14,
  away: 0.1,
  drop: 40,
  // how many angles a weapon's picture is turned to
  turns: 128,
};

// the slash: how thick it is in parts of the weapon's reach, art px thicker for a hit as hard as heavy() 1,
// how many swingTimes it lasts plus seconds, how much of the way to its head its tail gets by then, how see-through its soft inside is (0 to 1), and how far
// short its tail stops in each px of its thickness from the outside in (parts of its length), so it
// trails off in strokes like a dry brush. a jab's is thrust art px thick
const SLASH = { thick: 0.28, thickHeavy: 2.5, thrust: 6, life: 1.3, linger: 0.09, chase: 0.6, soft: 0.4, strokes: [0, 0.05, 0.16, 0.1, 0.26, 0.2, 0.34, 0.24, 0.4, 0.3, 0.44] };

// 0 to 1.5, how hard a hit is by its knockback
function heavy(weapon) {
  return Math.min(weapon.knockback / 500, 1.5);
}

// 0 to 1 as t is, fast then slowing down, like a blow landing
function easeOut(t) {
  const left = 1 - constrain(t, 0, 1);
  return 1 - left * left * left;
}

// easeOut() that goes on past 1 by its own weight and comes back to it: carry 0 is none, 1.7 a tenth
function whip(t, carry) {
  const left = constrain(t, 0, 1) - 1;
  return 1 + (carry + 1) * left ** 3 + carry * left ** 2;
}

// ---------- where the weapon is ----------

// where swing s has the weapon now: angle the way it points (radians), hand the way out to the hands
// and hold how far (px), and alpha. length is how long the weapon is, px
function swingPose(s, length = 0) {
  const pose = s instanceof Jab ? jabPose(s, length) : sweepPose(s, length);
  // put away: dropping and coming in, gone by the end
  const away = constrain((s.away ?? 0) / SWING.away, 0, 1);
  pose.angle += swingWay(s) * radians(SWING.drop) * away;
  pose.hold -= SWING.hold * away;
  pose.alpha = 1 - away;
  return pose;
}

// 1 sweeping clockwise, -1 back the other way
function swingWay(s) {
  return s.backhand ? -1 : 1;
}

function sweepPose(s, length) {
  const { weapon, time } = s;
  const way = swingWay(s);
  const half = radians(weapon.arc) / 2;
  const raised = -way * (half + radians(SWING.raise));
  // from where the last attack left it, if that's behind the start of this one
  const cocked = half + radians(SWING.cock);
  const last = s.from === null ? cocked : -way * s.from;
  if (s.windingUp) {
    const t = easeOut(1 + time / weapon.windup);
    const from = s.from ?? -way * half;
    return { angle: s.angle + from + (raised - from) * t, hand: s.angle + (from + (raised - from) * t) * SWING.wrist, hold: SWING.hold - 3 * t };
  }
  const start = weapon.windup > 0 ? raised : -way * (last > half * 0.6 ? Math.min(last, half + 1) : cocked);
  const off = start + (way * half - start) * whip(time / (weapon.swingTime * SWING.settle), SWING.carry + SWING.carryHeavy * heavy(weapon));
  const stretch = constrain(weapon.reach - length - SWING.hold, 0, SWING.stretch);
  const out = Math.sin(Math.PI * constrain(time / weapon.swingTime, 0, 1));
  return { angle: s.angle + off, hand: s.angle + off * SWING.wrist, hold: SWING.hold + stretch * out };
}

function jabPose(s, length) {
  const { weapon, time } = s;
  // a spear's held further back than a sword, so its point's no further out
  const ready = Math.min(SWING.hold, SWING.ready - length);
  const pulled = ready - SWING.pull;
  const out = Math.min(SWING.arm, weapon.reach - length);
  // brought round from where the last attack left it, over the windup or the start of the thrust
  const round = weapon.windup > 0 ? 1 + time / weapon.windup : time / (weapon.swingTime * JAB.extend);
  const angle = s.angle + (s.from ?? 0) * (1 - easeOut(round));
  if (s.windingUp) return { angle, hand: angle, hold: ready - SWING.pull * easeOut(round) };
  // stopped by what it hit, the point stays there
  const stopped = s.hit.size > 0 || s.wall < Infinity;
  const furthest = stopped ? Math.min(out, s.tip + JAB.width - length) : out;
  const from = weapon.windup > 0 ? pulled : ready;
  const thrust = Math.min(furthest, from + (out - from) * easeOut(time / (weapon.swingTime * JAB.extend)));
  // then drawn back in, a little too far and out again
  const back = whip((time - weapon.swingTime) / (weapon.swingTime * SWING.settle), SWING.carry);
  return { angle, hand: angle, hold: time <= weapon.swingTime ? thrust : thrust + (ready - thrust) * back };
}

// moves a finished swing on (Character.follow): settling, turning with the aim, and put away once the
// combo's run out. gives back false once it's gone. only for drawing
function followThrough(s, dt) {
  const { owner, weapon } = s;
  if (owner.dead || owner.roll || owner.charge !== null || owner.currentWeapon() !== owner.comboWeapon) return false;
  s.time += dt;
  s.angle += angleDifference(owner.aimAngle, s.angle) * (1 - Math.exp(-SWING.turn * dt));
  if (owner.comboLeft <= 0 && s.time > weapon.swingTime * SWING.settle) s.away = (s.away ?? 0) + dt;
  return (s.away ?? 0) < SWING.away;
}

// ---------- drawing ----------

// a swing or jab: its slash and the weapon over it. behind is what goes before the body
// (Character.drawBehind()): a weapon pointing up the screen, with a jab's slash under it. otherwise it's
// everything else. world positions (inside camera.begin/end)
function drawSwing(s, behind = false) {
  const { owner } = s;
  const picture = heldPicture(s.item);
  const pose = swingPose(s, picture?.length);
  const isBehind = Math.sin(pose.angle) < -0.4;
  if (behind && !isBehind) return;
  // whole real px (art.js), and everything on art px from there, so it moves with its owner
  const at = snapBox(owner.x, owner.y, 0, 0);
  push();
  translate(at.x, at.y);
  if (behind === (isBehind && s instanceof Jab)) drawSlash(s, picture);
  if (picture && isBehind === behind) {
    drawingContext.globalAlpha *= pose.alpha;
    const x = Math.round((Math.cos(pose.hand) * pose.hold) / ART_SCALE);
    const y = Math.round((Math.sin(pose.hand) * pose.hold) / ART_SCALE);
    drawGunSprite(turnedPicture(picture, pose.angle, s.backhand), x, y); // guns.js
  }
  pop();
}

// the slash, from its owner's middle at 0, 0: its swingImage (art.js), or a curved stroke out at the
// swing's reach, or a pointed one along a jab. hard along the outside in the weapon's colour, soft
// inside. winding up with nothing to hold, a sliver of it shows what's coming
function drawSlash(s, picture) {
  const { weapon, time, angle } = s;
  const jab = s instanceof Jab;
  if (!s.windingUp && time < weapon.swingTime && drawArt(getArt(weapon.swingImage, 'weapon', 'swingImage'), 0, 0, { anchor: 'start', angle, time, flipY: s.backhand && !jab })) return;
  if (weapon.swingImage && !s.windingUp) return;
  const thick = jab ? SLASH.thrust : (weapon.reach * SLASH.thick) / ART_SCALE + SLASH.thickHeavy * heavy(weapon);
  const life = weapon.swingTime * SLASH.life + SLASH.linger;
  if (s.windingUp) {
    if (picture) return;
    const raised = 1 + time / weapon.windup;
    if (jab) drawThrust(angle, 0, weapon.reach * 0.35, thick * raised, weapon.colour);
    else drawCrescent(angle, swingWay(s), -radians(weapon.arc) / 2 - radians(SWING.raise) * raised, -radians(weapon.arc) / 2, weapon.reach, thick * 0.6 * raised, weapon.colour);
    return;
  }
  if (time >= life) return;
  // full until the blade's round, then thinning out to a line as its tail follows on
  const t = time / life;
  const left = 1 - easeOut((t - 0.35) / 0.65) * 0.95;
  const tail = SLASH.chase * easeInOut(constrain((t - 0.15) / 0.85, 0, 1));
  if (jab) {
    drawThrust(angle, s.tip * (0.3 + 0.7 * tail), s.tip, thick * left, weapon.colour);
    return;
  }
  const way = swingWay(s);
  const half = radians(weapon.arc) / 2;
  // round to the weapon's point, which the wrists bring through after the hands
  const pose = swingPose(s, picture?.length);
  const long = picture?.length ?? weapon.reach;
  const tipX = Math.cos(pose.hand) * pose.hold + Math.cos(pose.angle) * long;
  const tipY = Math.sin(pose.hand) * pose.hold + Math.sin(pose.angle) * long;
  const head = Math.min(half, way * angleDifference(Math.atan2(tipY, tipX), angle));
  drawCrescent(angle, way, -half + 2 * half * tail, head, weapon.reach, thick * left, weapon.colour, left);
}

// a curved stroke round 0, 0 from tail to head (radians from angle, going way), its outside edge at
// reach px, up to thick art px, coming to a point at its tail. blunt is how wide its head is (0 to 1):
// as wide as the blade dragging it while that's moving, then closing to a point as it dies down
function drawCrescent(angle, way, tail, head, reach, thick, colour, blunt = 0) {
  const long = head - tail;
  const r = reach / ART_SCALE - 0.5;
  // too small to be anything but a speck
  if (long * r < 9 || thick < 1) return;
  // how thick it is u of the way along
  const shape = (u) => (u < 0.75 ? Math.sin((Math.PI / 2) * (u / 0.75)) : 1 - (1 - 0.7 * blunt) * ((u - 0.75) / 0.25) ** 2);
  fillStroke([-r, -r, r, r], colour, (x, y) => {
    const out = Math.hypot(x, y);
    const deep = r - out;
    if (deep < 0 || deep > thick) return 0;
    // the whole way round can be past half a turn from the middle
    const u = (way * angleDifference(Math.atan2(y, x), angle) - tail) / long;
    return strokeTone(u, deep, thick * shape(u));
  });
}

// a pointed stroke along angle from tail to head px out, up to thick art px wide
function drawThrust(angle, tail, head, thick, colour) {
  const long = (head - tail) / ART_SCALE;
  if (long < 7 || thick < 1) return;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const ends = [tail / ART_SCALE, head / ART_SCALE];
  const xs = ends.map((d) => d * cos);
  const ys = ends.map((d) => d * sin);
  fillStroke([Math.min(...xs) - thick, Math.min(...ys) - thick, Math.max(...xs) + thick, Math.max(...ys) + thick], colour, (x, y) => {
    const u = (x * cos + y * sin - tail / ART_SCALE) / long;
    return strokeTone(u, Math.abs(y * cos - x * sin) * 2, u < 0 || u > 1 ? 0 : thick * Math.sin(Math.PI * u ** 1.2));
  });
}

// 0 for nothing, 1 for a stroke's hard edge and 2 for its soft inside, u along it (0 the tail, 1 the
// head) and deep art px in from the edge, where it's here art px thick
function strokeTone(u, deep, here) {
  if (u < 0 || u > 1) return 0;
  const strokes = SLASH.strokes;
  if (u < strokes[Math.min(strokes.length - 1, Math.floor(deep))]) return 0;
  if (deep > here) return 0;
  return deep < Math.max(1, here * 0.35) ? 1 : 2;
}

// fills the art px in a box (left, top, right, bottom) by toneAt(x, y) (strokeTone()), a run along each
// row at a time
function fillStroke(box, colour, toneAt) {
  const ctx = drawingContext;
  const runs = [null, new Path2D(), new Path2D()];
  const [left, top, right, bottom] = [Math.floor(box[0]), Math.floor(box[1]), Math.ceil(box[2]), Math.ceil(box[3])];
  for (let y = top; y <= bottom; y++) {
    let tone = 0;
    let from = 0;
    for (let x = left; x <= right + 1; x++) {
      const next = x > right ? 0 : toneAt(x, y);
      if (next === tone) continue;
      if (tone) runs[tone].rect(from * ART_SCALE, y * ART_SCALE, (x - from) * ART_SCALE, ART_SCALE);
      tone = next;
      from = x;
    }
  }
  ctx.save();
  ctx.fillStyle = colour;
  ctx.fill(runs[1]);
  ctx.globalAlpha *= SLASH.soft;
  ctx.fill(runs[2]);
  ctx.restore();
}

// ---------- the weapon's picture ----------

// an item type's picture in the hand: { px (its colours, a number each, 0 see-through), w, h, gripX,
// gripY (where the hands are), lean (the way it's drawn pointing, radians), length (px), turned }, or
// null for none, or while it loads
const HELD_PICTURES = new Map();

function heldPicture(type) {
  const art = getArt(type?.heldImage ?? type?.image, 'item', type?.name);
  if (!artLoaded(art)) return null;
  if (HELD_PICTURES.has(art)) return HELD_PICTURES.get(art);
  const { w, h } = frameSize(art);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(artStill(art).canvas, 0, 0, w, h);
  const px = new Uint32Array(ctx.getImageData(0, 0, w, h).data.buffer);
  // icons are drawn corner to corner, pointing up and right
  const picture = type.heldImage
    ? { px, w, h, gripX: 0, gripY: h / 2, lean: 0, length: w * ART_SCALE }
    : { px, w, h, gripX: 2, gripY: h - 2, lean: -Math.PI / 4, length: Math.hypot(w - 3, h - 3) * ART_SCALE };
  picture.turned = new Map();
  HELD_PICTURES.set(art, picture);
  return picture;
}

// a heldPicture() turned to angle (one of SWING.turns), flipped over or not, as { canvas, reach } with
// the hands on its middle px. each px is whatever most of it lands on, so thin blades stay whole at any
// angle. made once each
function turnedPicture(picture, angle, flip) {
  const turn = ((Math.round((angle / TWO_PI) * SWING.turns) % SWING.turns) + SWING.turns) % SWING.turns;
  const key = flip ? -1 - turn : turn;
  const made = picture.turned.get(key);
  if (made) return made;
  const { px, w, h, gripX, gripY, lean, length } = picture;
  const a = (turn / SWING.turns) * TWO_PI;
  const [cos, sin, leanCos, leanSin] = [Math.cos(a), Math.sin(a), Math.cos(lean), Math.sin(lean)];
  const reach = Math.ceil(length / ART_SCALE) + h;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = reach * 2 + 1;
  const ctx = canvas.getContext('2d');
  const data = ctx.createImageData(canvas.width, canvas.height);
  const out = new Uint32Array(data.data.buffer);
  const votes = new Map();
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) {
      // nowhere near it
      if (Math.abs(y * cos - x * sin) > h || x * cos + y * sin < -4) continue;
      votes.clear();
      for (let i = 0; i < 9; i++) {
        const sx = x + (i % 3) / 3 - 1 / 3;
        const sy = y + Math.floor(i / 3) / 3 - 1 / 3;
        // along the weapon and across it, then where that is in its picture
        const u = sx * cos + sy * sin;
        const v = (sy * cos - sx * sin) * (flip ? -1 : 1);
        const col = Math.floor(gripX + u * leanCos - v * leanSin);
        const row = Math.floor(gripY + u * leanSin + v * leanCos);
        const colour = col >= 0 && col < w && row >= 0 && row < h ? px[row * w + col] : 0;
        votes.set(colour, (votes.get(colour) ?? 0) + 1);
      }
      if ((votes.get(0) ?? 0) > 4) continue;
      votes.delete(0);
      const most = [...votes].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
      out[(y + reach) * canvas.width + x + reach] = most;
    }
  }
  ctx.putImageData(data, 0, 0);
  const sprite = { canvas, reach };
  picture.turned.set(key, sprite);
  return sprite;
}
