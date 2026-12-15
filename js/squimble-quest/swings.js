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
//
// a sweep goes round its owner level with the floor, at the height of their hands, and the game's seen
// from in front and a bit above. so it's a circle on the floor and an oval on the screen (SWING.flat),
// the far side of it behind their body and the near side in front, and a blade looks shorter pointing
// away or towards you. everything about a sweep (its arc, where its blade is, who it reaches) is worked
// out on the floor, and only flattened, and leant a bit (SWING.lean), to be drawn (seen()). a jab goes straight at the mouse, on the screen.

// in px, seconds or parts unless said
const SWING = {
  // how tall a sweep's circle on the floor looks next to how wide
  flat: 0.7,
  // how far it leans, swung towards or away from you: px up at the side it starts from and down at the
  // other for each px out, so it cuts down across them and the next one comes back up. none to the sides
  lean: 0.25,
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

// ---------- the floor and the screen ----------

// a direction on the screen as the one it is on the floor (radians)
function toFloor(angle) {
  return Math.atan2(Math.sin(angle) / SWING.flat, Math.cos(angle));
}

// how far sweep s leans: px up the screen for each px right
function swingLean(s) {
  return SWING.lean * Math.sin(s.angle);
}

// where a px along angle (radians, on the floor for a sweep) from swing s's owner is on the screen,
// { x, y }
function seen(s, angle) {
  const x = Math.cos(angle);
  const y = Math.sin(angle);
  return s instanceof Jab ? { x, y } : { x, y: y * SWING.flat - x * swingLean(s) };
}

// how far round from swing s's aim the last one (its owner's follow) left the weapon, or null if it
// wasn't out
function swingFrom(s, last) {
  if (!last) return null;
  const { angle } = swingPose(last);
  if (!(s instanceof Jab)) return angleDifference(last instanceof Jab ? toFloor(angle) : angle, toFloor(s.angle));
  const at = seen(last, angle);
  return angleDifference(Math.atan2(at.y, at.x), s.angle);
}

// px down the screen from its owner's feet that swing s gets: what's nearer than that is behind it
// (sketch.js), so you see it go through whoever it hits
function swingDepth(s) {
  return s instanceof Jab ? Math.max(0, Math.sin(s.angle)) * s.weapon.reach : s.weapon.reach * SWING.flat;
}

// ---------- where the weapon is ----------

// where swing s has the weapon now: angle the way it points (radians, on the floor for a sweep), hand the
// way out to the hands and hold how far (px), and alpha. a sweep's off is how far round from its aim the
// blade is. length is how long the weapon is, px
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
  const aim = toFloor(s.angle);
  const way = swingWay(s);
  const half = radians(weapon.arc) / 2;
  const raised = -way * (half + radians(SWING.raise));
  // from where the last attack left it, if that's behind the start of this one
  const cocked = half + radians(SWING.cock);
  const last = s.from === null ? cocked : -way * s.from;
  if (s.windingUp) {
    const t = easeOut(1 + time / weapon.windup);
    const from = s.from ?? -way * half;
    const off = from + (raised - from) * t;
    return { off, angle: aim + off, hand: aim + off * SWING.wrist, hold: SWING.hold - 3 * t };
  }
  const start = weapon.windup > 0 ? raised : -way * (last > half * 0.6 ? Math.min(last, half + 1) : cocked);
  const off = start + (way * half - start) * whip(time / (weapon.swingTime * SWING.settle), SWING.carry + SWING.carryHeavy * heavy(weapon));
  const stretch = constrain(weapon.reach - length - SWING.hold, 0, SWING.stretch);
  const out = Math.sin(Math.PI * constrain(time / weapon.swingTime, 0, 1));
  return { off, angle: aim + off, hand: aim + off * SWING.wrist, hold: SWING.hold + stretch * out };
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
// (Character.drawBehind()): a weapon pointing up the screen, the far side of a sweep's slash, and a
// jab's slash if it's going that way. otherwise it's everything else. world positions (inside camera.begin/end)
function drawSwing(s, behind = false) {
  const { owner } = s;
  const picture = heldPicture(s.item);
  const pose = swingPose(s, picture?.length);
  const isBehind = Math.sin(pose.angle) < -0.4;
  // whole real px (art.js), and everything on art px from there, so it moves with its owner
  const at = snapBox(owner.x, owner.y, 0, 0);
  push();
  translate(at.x, at.y);
  if (!(s instanceof Jab) || isBehind === behind) drawSlash(s, picture, behind);
  if (picture && isBehind === behind) {
    drawingContext.globalAlpha *= pose.alpha;
    const hand = seen(s, pose.hand);
    const point = seen(s, pose.angle);
    const turned = turnedPicture(picture, Math.atan2(point.y, point.x), s.backhand, Math.hypot(point.x, point.y));
    drawGunSprite(turned, Math.round((hand.x * pose.hold) / ART_SCALE), Math.round((hand.y * pose.hold) / ART_SCALE)); // guns.js
  }
  pop();
}

// the slash, from its owner's middle at 0, 0: its swingImage (art.js), or a curved stroke out at the
// swing's reach, or a pointed one along a jab. hard along the outside in the weapon's colour, soft
// inside. winding up with nothing to hold, a sliver of it shows what's coming. behind is which side of its
// owner of a sweep's to draw
function drawSlash(s, picture, behind) {
  const { weapon, time, angle } = s;
  const jab = s instanceof Jab;
  if (!s.windingUp && time < weapon.swingTime && !(behind && !jab) && drawArt(getArt(weapon.swingImage, 'weapon', 'swingImage'), 0, 0, { anchor: 'start', angle, time, flipY: s.backhand && !jab })) return;
  if (weapon.swingImage && !s.windingUp) return;
  const thick = jab ? SLASH.thrust : (weapon.reach * SLASH.thick) / ART_SCALE + SLASH.thickHeavy * heavy(weapon);
  const life = weapon.swingTime * SLASH.life + SLASH.linger;
  if (s.windingUp) {
    if (picture) return;
    const raised = 1 + time / weapon.windup;
    if (jab) drawThrust(angle, 0, weapon.reach * 0.35, thick * raised, weapon.colour);
    else drawCrescent(behind, swingLean(s), toFloor(angle), swingWay(s), -radians(weapon.arc) / 2 - radians(SWING.raise) * raised, -radians(weapon.arc) / 2, weapon.reach, thick * 0.6 * raised, weapon.colour);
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
  const aim = toFloor(angle);
  const head = Math.min(half, way * angleDifference(Math.atan2(tipY, tipX), aim));
  drawCrescent(behind, swingLean(s), aim, way, -half + 2 * half * tail, head, weapon.reach, thick * left, weapon.colour, left);
}

// a curved stroke on the floor round 0, 0, leaning by lean (swingLean()), the far half of it (behind) or
// the near half, from tail to head (radians from angle, going way), its outside edge at
// reach px, up to thick art px, coming to a point at its tail. blunt is how wide its head is (0 to 1):
// as wide as the blade dragging it while that's moving, then closing to a point as it dies down
function drawCrescent(behind, lean, angle, way, tail, head, reach, thick, colour, blunt = 0) {
  const long = head - tail;
  const r = reach / ART_SCALE - 0.5;
  // too small to be anything but a speck
  if (long * r < 9 || thick < 1) return;
  // how thick it is u of the way along
  const shape = (u) => (u < 0.75 ? Math.sin((Math.PI / 2) * (u / 0.75)) : 1 - (1 - 0.7 * blunt) * ((u - 0.75) / 0.25) ** 2);
  const tall = r * Math.hypot(SWING.flat, lean);
  fillStroke([-r, -tall, r, tall], colour, (x, y) => {
    // where this px is on the floor (seen() backwards)
    const down = (y + x * lean) / SWING.flat;
    if (down < 0 !== behind) return 0;
    const out = Math.hypot(x, down);
    const deep = r - out;
    if (deep < 0 || deep > thick * 2) return 0;
    // the whole way round can be past half a turn from the middle
    const u = (way * angleDifference(Math.atan2(down, x), angle) - tail) / long;
    // how much floor a px covers going in from the edge here, more in front and behind than at the sides.
    // thinner than that there'd be gaps, and it's kept a bit thicker there, since a blade isn't flat
    const px = Math.hypot(x + (down * lean) / SWING.flat, down / SWING.flat) / out;
    return strokeTone(u, deep, Math.max(px, thick * shape(u) * px), px);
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
// head) and deep art px in from the edge, where it's here art px thick. px is the thinnest its edge can be
function strokeTone(u, deep, here, px = 1) {
  if (u < 0 || u > 1) return 0;
  const strokes = SLASH.strokes;
  if (u < strokes[Math.min(strokes.length - 1, Math.floor(deep / px))]) return 0;
  if (deep > here) return 0;
  return deep < Math.max(px, here * 0.35) ? 1 : 2;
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

// a heldPicture() turned to angle on the screen (one of SWING.turns), flipped over or not and long times
// its own length (less than 1 pointing away or towards you, seen()), as { canvas, reach } with
// the hands on its middle px. each px is whatever most of it lands on, so thin blades stay whole at any
// angle. made once each
function turnedPicture(picture, angle, flip, long) {
  long = Math.round(long * 16) / 16;
  const turn = ((Math.round((angle / TWO_PI) * SWING.turns) % SWING.turns) + SWING.turns) % SWING.turns;
  const key = `${turn} ${flip} ${long}`;
  const made = picture.turned.get(key);
  if (made) return made;
  const { px, w, h, gripX, gripY, lean, length } = picture;
  const a = (turn / SWING.turns) * TWO_PI;
  const [cos, sin, leanCos, leanSin] = [Math.cos(a), Math.sin(a), Math.cos(lean), Math.sin(lean)];
  const reach = Math.ceil((length * long) / ART_SCALE) + h;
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
        const u = (sx * cos + sy * sin) / long;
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
