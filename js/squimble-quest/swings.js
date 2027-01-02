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
// it's worked out smoothly, which is what hits go by, but drawn a few held drawings at a time like the
// walk is (BEAT and drawnSwing()).
//
// a sweep goes round its owner level with the floor, at the height of their hands, and the game's seen
// from in front and a bit above. so it's a circle on the floor and an oval on the screen (SWING.flat),
// the far side of it behind their body and the near side in front, and a blade looks shorter pointing
// away or towards you. everything about a sweep (its arc, where its blade is, who it reaches) is worked
// out on the floor, and only flattened, and leant a bit (SWING.lean), to be drawn (seen()). a jab goes straight at the mouse, on the screen.
//
// a slam (Slam) goes up over the shoulder and down on the ground instead: slamPose(), and drawSlam() for what
// it leaves in the air and along the ground.
//
// someone with arms (poses.js) holds it in their paws, and weaponAt() keeps those where arms go: in front
// of their chest, clear of their face, and over their shoulder for a big one.
//
// nothing goes into a wall. swingRoom() is how much floor there is all round the owner before one, and
// near one the weapon's held closer, turned along it or tipped up in front of it (heldPose()), and the
// slash goes up with it. a wall they're stood behind hides it like it hides them (hideBehindWalls()).
// that's only how it looks: who it hits through what is MeleeSwing.clearTo() (weapons.js)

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
  // seconds one that's held back flashes for once it's fully charged
  flash: 0.1,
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
  // EXPERIMENT(attack-poses): take out chest to side
  // someone with arms (poses.js): how much of the way up their paws go, raised in front of them, px they
  // hold it out side on, and px out to their side a spear's held
  chest: 0.3,
  clear: 18,
  // the angle up (radians) one in a single paw starts being held back from, and the one that one in both
  // goes back over their shoulder past
  upright: 0.87,
  over: 1.83,
  side: 12,
  // how many angles a weapon's picture is turned to
  turns: 128,
  // near a wall: the closest to the middle the hands pull a sweep in, the most degrees it's turned to lie
  // along the wall before it's tipped up, and the px the hands go up as it is, so it goes over their head
  tuck: 4,
  along: 45,
  lift: 20,
};

// a slam (slamPose()), in degrees up from level unless said
const SLAMMING = {
  // how far back over the shoulder it's heaved, and how much further it sags at the top before it drops
  raised: 124,
  sag: 20,
  // how far out to their side it is up there, in parts of its length: aimed up or down the screen, and side on
  // (away from you, behind their head)
  aside: 0.8,
  asideFlat: 0.16,
  // px up from their middle their hands are held out as it lands, so it comes down at a slant onto its end
  lift: 7,
  // how high it bounces off the ground, and how quickly that dies down (seconds)
  bounce: 11,
  settles: 0.09,
  // how far down the picture a px of height is, next to one along the floor
  up: Math.sqrt(1 - SWING.flat ** 2),
  // its smear: seconds it lasts after landing, how much of the weapon it's as wide as, and art px wide
  // seen end on
  linger: 0.13,
  wide: 0.62,
  thick: 5,
  // the strokes along the ground: seconds they last, and how far out they get in parts of its impact
  life: 0.26,
  out: [0.55, 1.15],
};

// how much room there is to swing (swingRoom()): looked at in this many directions, every step px out,
// stopping gap px short of a wall, or bladeGap for the weapon, which has some width. it opens back up
// past a wall's end by at most ease of itself a radian, so the blade and slash swing out round a corner
// rather than jumping. with a wall as close as tight[0] the slash goes up in front of it with the weapon,
// from tight[1] it stays level and only flattens along it
const ROOM = { turns: 128, step: 1, gap: 1, bladeGap: 3, ease: 1.5, tight: [16, 30] };

// the slash: how thick it is in parts of the weapon's reach, art px thicker for a hit as hard as heavy() 1,
// how many swingTimes it lasts plus seconds, how much of the way to its head its tail gets by then, how see-through its soft inside is (0 to 1), and how far
// short its tail stops in each px of its thickness from the outside in (parts of its length), so it
// trails off in strokes like a dry brush. a jab's is thrust art px thick
const SLASH = { thick: 0.28, thickHeavy: 2.5, thrust: 6, life: 1.3, linger: 0.09, chase: 0.6, soft: 0.4, strokes: [0, 0.05, 0.16, 0.1, 0.26, 0.2, 0.34, 0.24, 0.4, 0.3, 0.44] };

// 0 to 1.5, how hard a hit is by its knockback
function heavy(weapon) {
  // it's its weight that does it, not how far it knocks things
  if (weapon.attack === 'slam' || weapon.attack === 'leap') return 1.5;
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

// ---------- the beat ----------

// how many drawings a second everything someone does with their hands is drawn in, so it moves like their
// walk does (8 a second, walkImage in config.js). slow is anything that takes its time: a windup, a bow being
// drawn, a weapon settling. quick is the blow itself, twice that so it still snaps. what's only aiming at the mouse, or
// going across the ground, isn't on it
const BEAT = { slow: 8, quick: 16 };

// `time` into something that takes `over` seconds, as the middle of the drawing that's up then: a whole number
// of them, all as long as each other, so none's only there for a blink
function onBeat(time, over, beat) {
  const each = over / Math.max(1, Math.round(over * beat));
  return (Math.floor(time / each) + 0.5) * each;
}

// swing s as it's drawn now: the same swing, held on its last drawing. Character.swinging() gives this to
// everything that draws, and nothing that hits goes by it
function drawnSwing(s) {
  if (!s) return null;
  // kept on s itself, where a change of reach clears it
  swingRoom(s);
  const { weapon } = s;
  const drawn = (s.drawn ??= Object.create(s));
  drawn.time = drawnTime(s);
  drawn.charge = s.charging && s.charge > 0 && s.charge < weapon.chargeTime ? Math.min(weapon.chargeTime, onBeat(s.charge, weapon.chargeTime, BEAT.slow)) : s.charge;
  drawn.away = s.away > 0 ? SWING.away / 2 : 0;
  // a jab's slash goes out with its point
  if (s instanceof Jab && s.hit.size === 0) drawn.tip = Math.min(s.wall, weapon.reach * easeOut(drawn.time / (weapon.swingTime * JAB.extend)));
  return drawn;
}

function drawnTime(s) {
  const { time, struckAt } = s;
  const { windup, swingTime } = s.weapon;
  if (time < 0) return onBeat(time + windup, windup, BEAT.slow) - windup;
  let at = time < swingTime ? onBeat(time, swingTime, BEAT.quick) : swingTime + onBeat(time - swingTime, 1, BEAT.slow);
  // never on the ground before it's landed
  if (s instanceof Slam && !s.landed) at = Math.min(at, s.drop * 0.999);
  // one facing you starts on a drawing of it raised, or you'd never see where it came from
  if (s.from === null && time < 1 / BEAT.quick && cutsDown(s)) at = 0;
  // hitting something is a drawing of its own, so the hit stop holds the weapon in it
  return Math.max(at, struckAt);
}

// ---------- the floor and the screen ----------

// a direction on the screen as the one it is on the floor (radians)
function toFloor(angle) {
  return Math.atan2(Math.sin(angle) / SWING.flat, Math.cos(angle));
}

// how far sweep s leans: px up the screen for each px right
function swingLean(s) {
  if (s instanceof Slam) return 0;
  return SWING.lean * Math.sin(s.angle) * (cutsDown(s) ? -1 : 1);
}

// EXPERIMENT(attack-poses): take this out, and everything that asks it
// is s a sweep with something in one paw, its owner facing you? those are cut down across them from beside
// their head and back up (heldFacingYou() in poses.js). a pan's still swung flat
function cutsDown(s, facing = s.owner.facing) {
  return !(s instanceof Jab || s instanceof Slam || batted(s)) && !!s.item && s.item.hands !== 2 && !(s.weapon.parry > 0) && facing.x === 0 && facing.y > 0 && hasPaws(s.owner);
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
  // heaved up off the ground again
  if (s instanceof Slam) return last instanceof Slam ? swingPose(last, heldPicture(last.item)?.length ?? 0).tilt : null;
  const { angle } = swingPose(last);
  if (!(s instanceof Jab)) return angleDifference(last instanceof Jab ? toFloor(angle) : angle, toFloor(s.angle));
  const at = seen(last, angle);
  return angleDifference(Math.atan2(at.y, at.x), s.angle);
}

// px down the screen from its owner's feet that swing s gets: what's nearer than that is behind it
// (sketch.js), so you see it go through whoever it hits. no further than what stops it, which is in front
function swingDepth(s) {
  if (s instanceof Jab) return Math.max(0, Math.sin(s.angle)) * Math.min(s.weapon.reach, roomAt(s, s.angle));
  if (s instanceof Slam) return Math.max(0, Math.sin(toFloor(s.angle))) * (s.outTo() + TILE / 4) * SWING.flat;
  const room = swingRoom(s);
  const down = room ? Math.max(...room.map((r, i) => r * Math.sin((i / ROOM.turns) * TWO_PI))) : s.weapon.reach;
  return down * SWING.flat;
}

// ---------- walls ----------

// how far out from swing s's owner the floor goes before a wall, up to its reach, in ROOM.turns
// directions (from the right, clockwise, on the floor for a sweep), or null with nothing in the way.
// kept till they move
function swingRoom(s) {
  const { owner, weapon } = s;
  if (s.room?.x !== owner.x || s.room.y !== owner.y) s.room = { x: owner.x, y: owner.y, far: findRoom(owner, weapon.reach, s instanceof Jab ? 1 : SWING.flat) };
  return s.room.far;
}

function findRoom(owner, reach, flat) {
  const far = clearFloor(owner, reach, flat, Array.from({ length: ROOM.turns }, (_, i) => (i / ROOM.turns) * TWO_PI));
  if (far.every((out) => out === reach)) return null;
  // twice round each way, so it doesn't matter where it starts
  const grow = Math.exp((ROOM.ease * TWO_PI) / ROOM.turns);
  for (const way of [1, -1]) {
    for (let n = 0; n < ROOM.turns * 2; n++) {
      const i = (((n * way) % ROOM.turns) + ROOM.turns) % ROOM.turns;
      far[i] = Math.min(far[i], far[(i - way + ROOM.turns) % ROOM.turns] * grow);
    }
  }
  return far;
}

// px of floor from owner's feet before a wall along each of angles (radians), up to reach. from up on a cliff it's open
// out over the drop, and from below the cliff's a wall (Arrow.wall() in weapons.js)
function clearFloor(owner, reach, flat, angles) {
  const { map, x } = owner;
  if (!map) return angles.map(() => reach);
  const y = owner.y + feetBelowCentre(owner.settings); // character.js
  const solid = tallThings(map, x, y, reach);
  const level = Object.create(Arrow.prototype, { from: { value: Arrow.prototype.levelAt(map, x, y) } });
  const stops = (px, py) => level.ground(map, px, py) || solid.some((b) => px >= b.x0 && px < b.x1 && py >= b.y0 && py < b.y1);
  // mostly there's nothing near, so look at each tile round them first
  let near = solid.length > 0;
  for (let py = y - reach; !near && py < y + reach + TILE; py += TILE) {
    for (let px = x - reach; !near && px < x + reach + TILE; px += TILE) near = stops(px, py);
  }
  if (!near) return angles.map(() => reach);
  return angles.map((a) => {
    let out = 0;
    while (out < reach && !stops(x + Math.cos(a) * (out + ROOM.step), y + Math.sin(a) * flat * (out + ROOM.step))) out += ROOM.step;
    return out < reach ? Math.max(ROOM.step, out - ROOM.gap) : reach;
  });
}

// the tiles of the solid objects within reach px of world x, y that stand taller than the hands
// (buildings, crates, not a table), as boxes. not posts (a hitbox smaller than their tiles, objects.js)
function tallThings(map, x, y, reach) {
  return (map.objects ?? []).filter((obj) => {
    const type = OBJECT_TYPES[obj.type];
    if (!type?.solid || type.hitbox?.[0] < type.width * TILE || type.hitbox?.[1] < type.height * TILE) return false;
    if (obj.col * TILE > x + reach || (obj.col + type.width) * TILE < x - reach || obj.row * TILE > y + reach || (obj.row + type.height) * TILE < y - reach) return false;
    const tall = artDrawnSize(getArt(type.image, 'object', type.name))?.h ?? 0;
    return tall - (type.shadowDepth || type.height * TILE) > feetBelowCentre(PLAYER);
  }).map((obj) => {
    const type = OBJECT_TYPES[obj.type];
    return { x0: obj.col * TILE, y0: obj.row * TILE, x1: (obj.col + type.width) * TILE, y1: (obj.row + type.height) * TILE };
  });
}

// swingRoom() along angle (radians), px, or no limit
function roomAt(s, angle) {
  const room = swingRoom(s);
  if (!room) return Infinity;
  const at = (((angle / TWO_PI) % 1) + 1) * ROOM.turns;
  const i = Math.floor(at);
  return lerp(room[i % ROOM.turns], room[(i + 1) % ROOM.turns], at - i);
}

// how far up the screen a weapon's point goes past the hands, in parts of its length, with only flat (0
// to 1) of it along the floor. eased, so it starts to tip gently
function tippedUp(flat) {
  return (1 - flat ** 2) * Math.sqrt(1 - SWING.flat ** 2);
}

// and px the hands go up with it
function handsUp(flat) {
  return SWING.lift * (1 - flat ** 2);
}

// swingPose() with the weapon, length px long, kept out of walls: its hands come in, then it's turned to
// lie along the wall, then tipped up. flat is how much of its length is still along the floor, 1 not
// tipped at all, and behind whether it goes behind the body
function heldPose(s, length) {
  const pose = keptOutOfWalls(s, length);
  if (batted(s)) {
    pose.bat = battingAt(s, length, pose); // batting.js
    pose.behind = pose.bat.behind;
  }
  return pose;
}

function keptOutOfWalls(s, length) {
  const pose = swingPose(s, length);
  if (s instanceof Slam) return pose;
  pose.flat = 1;
  pose.down = 0;
  pose.behind = Math.sin(pose.angle) < -0.4;
  // EXPERIMENT(attack-poses): take out the next line
  // with arms, it's round in front of them however far round they swing with their back to you
  if (!(s instanceof Jab) && s.owner.facing.x === 0 && s.owner.facing.y < 0 && hasPaws(s.owner)) pose.behind = true;
  if (!swingRoom(s)) return pose;
  const jab = s instanceof Jab;
  // a jab with no room to go out still draws back and taps the wall
  const gap = ROOM.bladeGap + (jab ? (SWING.pull / 2) * (1 - pose.out) : 0);
  const most = (angle) => roomAt(s, angle) - gap;
  // a jab's goes back through the hands, but not into a wall behind, nor so far down past the feet
  // going up the screen: it's held upright there
  const back = length * (1 - 0.65 * Math.max(0, -Math.sin(pose.hand)));
  const least = jab ? -Math.min(back, Math.max(0, most(pose.hand + Math.PI))) : SWING.tuck;
  const fits = (turn = 0) => {
    const x = Math.cos(pose.hand) * pose.hold + Math.cos(pose.angle + turn) * length * pose.flat;
    const y = Math.sin(pose.hand) * pose.hold + Math.sin(pose.angle + turn) * length * pose.flat;
    return Math.hypot(x, y) <= most(Math.atan2(y, x));
  };
  if (jab) pose.hold = Math.max(pose.hold, least);
  while (pose.hold > least && !fits()) pose.hold = Math.max(least, pose.hold - 1);
  const turns = [0];
  if (!jab) for (let deg = 5; deg <= SWING.along; deg += 5) turns.push(radians(deg), -radians(deg));
  let turn = turns.find(fits);
  while (turn === undefined && pose.flat > 0) {
    pose.flat -= 1 / 16;
    turn = turns.find(fits);
  }
  pose.angle += turn ?? 0;
  // EXPERIMENT(attack-poses): take out the next line
  // tipped right up it goes behind their head, not across their face
  if (hasPaws(s.owner) && (pose.flat < 0.7 || pulledThrough(s, pose))) pose.behind = true;
  // the floor under its point, px down the screen from its owner's feet
  pose.down = (Math.sin(pose.hand) * pose.hold + Math.sin(pose.angle) * length * pose.flat) * (jab ? 1 : SWING.flat);
  return pose;
}

// the walls' fronts (TileMap.wallsInFront()) within r px of owner that hide what stands down px down the
// screen from their feet
function wallsHiding(owner, r, down) {
  const { map, x, y } = owner;
  return map?.wallsInFront?.({ x0: x - r, y0: y - r, x1: x + r, y1: y + r }, y + feetBelowCentre(owner.settings) + down) ?? [];
}

// from here to pop(), nothing's drawn where a wall's in front of it, for what's in owner's hands, r px
// round them: a wall they're stood behind, or down px from their feet if that's further back. it's up at
// hand height, so it shows over a wall's front from that far up its foot
function hideBehindWalls(owner, r, down = 0) {
  const { x, y } = owner;
  const up = feetBelowCentre(owner.settings);
  const walls = wallsHiding(owner, r, Math.min(0, down)).filter((w) => w.y0 < w.foot - up);
  if (!walls.length) return;
  const shown = new Path2D();
  shown.rect(x - r * 2, y - r * 2, r * 4, r * 4);
  for (const w of walls) {
    const box = snapBox(w.x0, w.y0, w.x1 - w.x0, Math.min(w.y1, w.foot - up) - w.y0); // art.js
    shown.rect(box.x, box.y, box.w, box.h);
  }
  drawingContext.clip(shown, 'evenodd');
}

// ---------- where the weapon is ----------

// where swing s has the weapon now: angle the way it points (radians, on the floor for a sweep), hand the
// way out to the hands and hold how far (px), and alpha, 1 down to 0 as it's put away. a jab's out
// is how far through its thrust it is, 0 to 1. a sweep's off is how far round from its aim the blade is. length is how long the weapon is, px
function swingPose(s, length = 0) {
  if (s instanceof Slam) return slamPose(s, length);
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
  if (batted(s)) return batSweep(s, length); // batting.js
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
  if (s.windingUp) return { angle, hand: angle, hold: ready - SWING.pull * easeOut(round), out: 0 };
  // stopped by what it hit, the point stays there
  const stopped = s.hit.size > 0 || s.wall < Infinity;
  const furthest = stopped ? Math.min(out, s.tip + JAB.width - length) : out;
  const from = weapon.windup > 0 ? pulled : ready;
  const gone = easeOut(time / (weapon.swingTime * JAB.extend));
  const thrust = Math.min(furthest, from + (out - from) * gone);
  // then drawn back in, a little too far and out again
  const back = whip((time - weapon.swingTime) / (weapon.swingTime * SWING.settle), SWING.carry);
  return { angle, hand: angle, hold: time <= weapon.swingTime ? thrust : thrust + (ready - thrust) * back, out: time <= weapon.swingTime ? gone : 1 - back };
}

// ---------- slams ----------

// px along the floor from its owner that slam s comes down: short of its reach by its impact, or of a wall, or on the
// brink of a cliff, since there's no ground to hit past it
function slamOut(s) {
  const { owner, weapon } = s;
  const aim = toFloor(s.angle);
  const out = Math.min(weapon.reach - weapon.impact, roomAt(s, aim) - ROOM.bladeGap);
  const feet = owner.y + feetBelowCentre(owner.settings); // character.js
  const brink = owner.map && typeof Cliffs !== 'undefined' ? Cliffs.brink(owner.map, owner.x, feet, Math.cos(aim), Math.sin(aim) * SWING.flat, out + ROOM.bladeGap) : Infinity;
  return Math.max(0, Math.min(out, brink - ROOM.bladeGap));
}

// swingPose() and heldPose() of a slam: tilt is how far up from level it's pointing (radians, past a quarter turn is
// back over the shoulder), rise how much of its length is up, and flat how much is along the floor
function slamPose(s, length) {
  const { owner, weapon, time } = s;
  const aim = toFloor(s.angle);
  const away = constrain((s.away ?? 0) / SWING.away, 0, 1);
  // as far as the ground, or up against a wall there's no room to come down in front of
  const long = Math.max(1, length);
  const room = (angle) => constrain((roomAt(s, angle) - ROOM.bladeGap - SWING.hold) / long, 0, 1);
  let land = -Math.asin(constrain((feetBelowCentre(owner.settings) + SLAMMING.lift) / SLAMMING.up / long, 0, 0.8));
  const ahead = room(aim);
  if (Math.cos(land) > ahead) land = Math.acos(ahead);
  // and no further back than a wall behind lets it
  const back = Math.PI / 2 + Math.asin(room(aim + Math.PI));
  const raised = Math.min(radians(SLAMMING.raised), back);
  const top = Math.min(raised + radians(SLAMMING.sag), back);
  let tilt;
  if (s.windingUp) {
    // slow to get moving, up, and then its weight takes it over a bit further
    const t = 1 + time / weapon.windup;
    tilt = lerp(s.from ?? land, raised, easeInOut(Math.min(1, t / 0.7))) + (top - raised) * easeInOut(constrain((t - 0.6) / 0.4, 0, 1));
  } else if (time < s.drop) {
    // falling, so it's quickest as it lands
    tilt = lerp(weapon.windup > 0 ? top : raised, land, (time / s.drop) ** 2);
  } else {
    const since = (time - s.drop) / SLAMMING.settles;
    tilt = land + radians(SLAMMING.bounce) * Math.abs(Math.sin(since * 1.6)) * Math.exp(-since);
  }
  // out to their side the further up it is, clear of their head, so it comes down in one curve across them
  const up = constrain((tilt - land) / (top - land || 1), 0, 1);
  const side = SLAMMING.aside * Math.abs(Math.sin(aim)) - SLAMMING.asideFlat * Math.cos(aim);
  const aside = Math.sign(side) * Math.min(Math.abs(side) * up, room(aim + (Math.sign(side) * Math.PI) / 2));
  const size = Math.hypot(1, aside);
  const fore = Math.cos(tilt) / size;
  let flat = Math.hypot(fore, aside / size);
  let rise = Math.sin(tilt) / size;
  const angle = aim + Math.atan2(aside / size, fore);
  const hold = Math.min(SWING.hold * (1 - away) * (1 - 0.4 * up), Math.max(0, roomAt(s, aim) - ROOM.bladeGap));
  // stood up straighter wherever a wall's still in the way of any of it
  if (swingRoom(s)) {
    const fits = (part) => {
      const x = Math.cos(aim) * hold + Math.cos(angle) * flat * length * part;
      const y = Math.sin(aim) * hold + Math.sin(angle) * flat * length * part;
      return Math.hypot(x, y) <= Math.max(hold, roomAt(s, Math.atan2(y, x)) - ROOM.bladeGap);
    };
    while (flat > 0 && ![0.25, 0.5, 0.75, 1].every(fits)) {
      flat = Math.max(0, flat - 1 / 16);
      rise = Math.sqrt(1 - flat ** 2);
    }
  }
  return {
    tilt, rise, flat, angle, hold, hand: aim, alpha: 1 - away, lift: SLAMMING.lift * (1 - up),
    // behind them on the far side of them, or up behind their head
    behind: Math.sin(aim) < -0.4 || (owner.facing.x === 0 && owner.facing.y < 0) || tilt > 1.1,
    down: (Math.sin(aim) * hold + Math.max(0, Math.sin(angle) * flat) * length) * SWING.flat,
  };
}

// what a slam does to the ground at angle (radians, on the floor): a few bits of a ring being pushed out, each its own
// length, distance and time, bunched up ahead of it and mostly missing, so it's never a whole circle. each
// is { a (its middle), long (radians), out (px it gets to), thick (art px), late (seconds), bend }
function slamStrokes(angle, impact) {
  let a = angle - randomBetween(1.5, 2.1);
  const strokes = [];
  while (a < angle + 2) {
    const ahead = Math.cos(a - angle);
    const long = randomBetween(0.3, 0.75);
    strokes.push({
      a: a + long / 2, long, thick: randomBetween(2, 3.4) + Math.max(0, ahead) * 1.8, late: randomBetween(0, 0.05),
      out: impact * randomBetween(...SLAMMING.out) * (0.85 + 0.15 * ahead), bend: randomBetween(-0.22, 0.22),
    });
    a += long + randomBetween(0.25, 0.95);
  }
  return strokes;
}

// dust, and bits of whatever ground it hit, thrown out of slam s in a few uneven spurts, mostly on past it
function slamDebris(s, map) {
  const { owner, landed, weapon } = s;
  if (owner.inPreview) return;
  const tile = map.footing(map.colAt(landed.x), map.rowAt(landed.y));
  // water has its own splashes
  if (!tile || tile.sink || tile.solid) return;
  const angle = toFloor(s.angle);
  // darker than its top, since it's from under it
  const rgb = hexToRgb(tile.colour).map((v) => v * 0.66);
  // no dust off wet ground (rain.js)
  const wet = typeof Rain !== 'undefined' && Rain.damp > 0.5;
  let round = randomBetween(-0.5, 0.5);
  for (const turn of [0, 1.1, -1.2, 2.3]) {
    const a = angle + turn + round;
    const out = weapon.impact * randomBetween(0.1, 0.4);
    const at = [landed.x + Math.cos(a) * out, landed.y + Math.sin(a) * out * SWING.flat];
    if (!wet) Particles.burst(SLAM.dust, ...at, { angle: a });
    if (turn < 2) Particles.burst(SLAM.bits, ...at, { angle: a, rgb });
    round = randomBetween(-0.4, 0.4);
  }
}

// the marks a slam's shockwave (shock) pushes out along the ground from x, y: broken bits all the way round, since it
// comes at you whichever side you're on, but uneven, so it's churned up ground and not a drawn circle. each is { a (its
// middle), long (radians), lag (px behind the front of it), thick (art px), stop (px out there's a wall) }
function shockStrokes(x, y, map) {
  const strokes = [];
  for (let a = randomBetween(0, 0.4); a < TWO_PI; ) {
    const long = randomBetween(0.14, 0.42);
    const middle = a + long / 2;
    let stop = 0;
    while (stop < 400 && !map.isSolid(map.colAt(x + Math.cos(middle) * stop), map.rowAt(y + Math.sin(middle) * stop * SWING.flat))) stop += 8;
    strokes.push({ a: middle, long, lag: randomBetween(0, SHOCK.width * 0.7), thick: randomBetween(2.4, 4.6), stop });
    a += long + randomBetween(0.14, 0.5);
  }
  return strokes;
}

// dirt jumping up where slam s's shockwave has got to since it was `from` px out
function shockDebris(s, map, from) {
  const { owner, landed } = s;
  // every so many px, so it's the same at any frame rate
  if (owner.inPreview || Math.floor(from / 20) === Math.floor(landed.out / 20)) return;
  const wet = typeof Rain !== 'undefined' && Rain.damp > 0.5;
  const turn = randomBetween(0, TWO_PI);
  for (let i = 0; i < 7; i++) {
    const a = turn + (i / 7) * TWO_PI + randomBetween(-0.3, 0.3);
    const [x, y] = [landed.x + Math.cos(a) * landed.out, landed.y + Math.sin(a) * landed.out * SWING.flat];
    const tile = map.get(map.colAt(x), map.rowAt(y));
    if (!tile || tile.sink || tile.solid || !map.clearLine(landed.x, landed.y, x, y)) continue;
    if (i % 2 || wet) Particles.burst(SLAM.bits, x, y, { angle: a, rgb: hexToRgb(tile.colour).map((v) => v * 0.66) });
    else Particles.burst(SLAM.dust, x, y, { angle: a });
  }
}

// the shadow under someone air px up, smaller the higher they are. world positions
function drawAirShadow(who, air) {
  const wide = (who.w * (0.95 - 0.35 * Math.min(1, air / LEAP.height))) / 2;
  const at = snapBox(Math.round(who.x), Math.round(who.y + feetBelowCentre(who.settings)), 0, 0); // art.js
  drawingContext.fillStyle = 'rgba(0, 0, 0, 0.34)';
  const rows = Math.round((wide * 0.42) / ART_SCALE);
  for (let y = -rows; y <= rows; y++) {
    const half = Math.round((wide * Math.sqrt(1 - (y / (rows + 0.5)) ** 2)) / ART_SCALE) * ART_SCALE;
    drawingContext.fillRect(at.x - half, at.y + y * ART_SCALE, half * 2, ART_SCALE);
  }
}

// slam s on the floor, under everyone: its shockwave, and the shadow under one that's leapt. world positions
function drawShock(s) {
  const { owner, landed, weapon } = s;
  if (s.air > 0) drawAirShadow(owner, s.air);
  if (!landed?.wave.length || landed.out >= weapon.shock) return;
  const gone = (landed.out - weapon.impact) / (weapon.shock - weapon.impact);
  const r = weapon.shock / ART_SCALE + 2;
  const at = snapBox(Math.round(landed.x), Math.round(landed.y), 0, 0);
  push();
  translate(at.x, at.y);
  stampStroke([-r, -r, r, r], weapon.colour, (put) => {
    for (const { a, long, lag, thick, stop } of landed.wave) {
      const out = landed.out - lag;
      if (out > stop) continue;
      const far = out / ART_SCALE;
      const steps = Math.ceil(long * far * 2);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const here = thick * (1 - 0.6 * gone) * Math.sin(Math.PI * u);
        const angle = a + (u - 0.5) * long;
        const wobble = far * (1 + 0.03 * Math.sin(u * 9 + a * 7));
        for (let deep = 0; deep <= here; deep += 0.5) put(Math.cos(angle) * (wobble - deep), Math.sin(angle) * (wobble - deep) * SWING.flat, deep < 1 ? 1 : 2);
      }
    }
  });
  pop();
}

// the smear of slam s coming down, over what its weapon's end has just been through, then the strokes along
// the ground. behind is which side of its owner to draw
function drawSlam(s, picture, behind) {
  const { weapon, time, landed, owner } = s;
  if (s.windingUp) return;
  const since = time - s.drop;
  if (picture && since < SLAMMING.linger) drawSmash(s, picture, behind, Math.min(1, time / s.drop), constrain(since / SLAMMING.linger, 0, 1));
  if (!landed || since > SLAMMING.life + 0.05) return;
  const cx = (landed.x - owner.x) / ART_SCALE;
  const cy = (landed.y - owner.y) / ART_SCALE;
  if ((landed.y < owner.y + feetBelowCentre(owner.settings) - 4) !== behind) return;
  const r = (weapon.impact * 1.5) / ART_SCALE;
  stampStroke([cx - r, cy - r, cx + r, cy + r], weapon.colour, (put) => {
    for (const stroke of landed.strokes) {
      const t = (since - stroke.late) / SLAMMING.life;
      if (t <= 0 || t >= 1) continue;
      const out = (stroke.out / ART_SCALE) * (0.35 + 0.65 * easeOut(t));
      const thick = stroke.thick * (1 - t * t);
      // it closes up from its ends as it slows
      const long = stroke.long * (1 - 0.6 * t * t);
      const steps = Math.ceil(long * out * 3);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const a = stroke.a + (u - 0.5) * long;
        const here = thick * Math.sin(Math.PI * u);
        const far = out * (1 + stroke.bend * (u - 0.5) + 0.05 * Math.sin(u * 7 + stroke.a * 9));
        for (let deep = 0; deep <= here; deep += 0.5) put(cx + Math.cos(a) * (far - deep), cy + Math.sin(a) * (far - deep) * SWING.flat, deep < 1 ? 1 : 2);
      }
    }
  });
}

// that smear, from where the weapon was let drop to t of the way down (0 to 1), its tail catching up as it's
// gone (0 to 1). it goes by where the weapon was drawn at each moment (weaponAt()), so it's always on it
function drawSmash(s, picture, behind, t, gone) {
  const from = lerp(0.12, 0.95, easeInOut(gone));
  if (t - from < 0.05) return;
  const long = picture.length / ART_SCALE;
  const spots = Array.from({ length: 13 }, (_, i) => {
    // evenly along the way it goes round, not in time
    const pose = Object.assign(Object.create(s), { time: s.drop * Math.sqrt(lerp(from * from, t * t, i / 12)) * 0.9999 });
    return weaponAt(pose, picture);
  });
  // across it on the floor, for its width seen from the front
  const aim = toFloor(s.angle);
  const across = { x: -Math.sin(aim), y: Math.cos(aim) * SWING.flat };
  const r = long * 2 + SWING.lift;
  stampStroke([-r, -r, r, r], s.weapon.colour, (put) => {
    // close enough together that no px are missed, however far it went between two of them
    const tip = ({ hand, along }) => ({ x: hand.x + along.x * long, y: hand.y + along.y * long });
    const steps = [];
    for (let n = 0; n < 12; n++) {
      if (spots[n].pose.behind !== behind) continue;
      const [from, to] = [tip(spots[n]), tip(spots[n + 1])];
      const count = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 1.6) + 1;
      for (let i = 0; i < count; i++) steps.push([n, i / count]);
    }
    for (const [n, k] of steps) {
      const [a, b, u] = [spots[n], spots[n + 1], (n + k) / 12];
      const hand = { x: lerp(a.hand.x, b.hand.x, k), y: lerp(a.hand.y, b.hand.y, k) };
      const along = { x: lerp(a.along.x, b.along.x, k), y: lerp(a.along.y, b.along.y, k) };
      const shape = Math.sin((Math.PI / 2) * Math.min(1, u / 0.8)) * (1 - 0.8 * gone);
      // seen end on there's only its edge
      const flat = Math.abs(Math.cos(aim));
      const side = (SLAMMING.thick / 2) * (1 - flat) * shape;
      const here = long * SLAMMING.wide * shape * (0.35 + 0.65 * flat);
      for (let v = -side; v <= side; v += 0.5) {
        for (let deep = 0; deep <= here; deep += 0.5) {
          const tone = strokeTone(u, Math.max(deep * flat, Math.abs(v) * 2), Math.max(here * flat, side * 2));
          if (tone) put(hand.x + along.x * (long - deep) + across.x * v, hand.y + along.y * (long - deep) + across.y * v, tone);
        }
      }
    }
  });
}

// a stroke put down a px at a time: stamp is given put(x, y, tone), art px and strokeTone()'s tones, hard going over
// soft, all inside box (left, top, right, bottom)
function stampStroke(box, colour, stamp) {
  const [left, top, right, bottom] = [Math.floor(box[0]), Math.floor(box[1]), Math.ceil(box[2]), Math.ceil(box[3])];
  const wide = right - left + 1;
  const tones = new Uint8Array(wide * (bottom - top + 1));
  stamp((x, y, tone) => {
    const col = Math.floor(x) - left;
    const at = (Math.floor(y) - top) * wide + col;
    if (col >= 0 && col < wide && at >= 0 && at < tones.length && (!tones[at] || tone < tones[at])) tones[at] = tone;
  });
  fillStroke([left, top, right, bottom], colour, (x, y) => (x < left || x > right ? 0 : tones[(y - top) * wide + x - left]));
}

// moves a finished swing on (Character.follow): settling, turning with the aim, and put away once the
// combo's run out. gives back false once it's gone. only for drawing
function followThrough(s, dt) {
  const { owner, weapon } = s;
  if (owner.dead || owner.roll || owner.charge !== null || owner.currentWeapon() !== owner.comboWeapon) return false;
  s.time += dt;
  s.angle += angleDifference(owner.aimAngle, s.angle) * (1 - Math.exp(-SWING.turn * dt));
  if (batted(s)) s.backhand = battedBackhand(owner);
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
  const pose = heldPose(s, picture?.length ?? 0);
  const isBehind = pose.behind;
  const r = s.weapon.reach + TILE;
  // on the same px as its owner's picture (drawArt() in art.js), so it never slips about in their paws
  const at = snapBox(Math.round(owner.x), Math.round(owner.y), 0, 0);
  if (!(s instanceof Jab) || isBehind === behind) {
    push();
    hideBehindWalls(owner, r);
    translate(at.x, at.y);
    if (s instanceof Slam) drawSlam(s, picture, behind);
    else drawSlash(s, picture, behind, pose);
    pop();
  }
  // EXPERIMENT(attack-poses): take out tucked and cutOff
  // a spear pointed at you goes back past their side, so that end of it's behind them, and one pointed away
  // would poke out under their feet
  const tucked = picture ? tuckedAbove(s, picture, pose) : null;
  const cutOff = s instanceof Jab && s.item.hands === 2 && hasPaws(owner) && owner.facing.x === 0 && owner.facing.y < 0;
  if (picture && (isBehind === behind || tucked !== null)) {
    push();
    hideBehindWalls(owner, r, pose.down);
    translate(at.x, at.y);
    if (tucked !== null || cutOff) {
      drawingContext.beginPath();
      drawingContext.rect(-r * 2, behind ? (tucked ?? 0) - r * 4 : tucked, r * 4, r * 4);
      drawingContext.clip();
    }
    putWeapon(s, picture, pose);
    pop();
  }
}

// swing s's weapon where it is, from its owner's middle
function putWeapon(s, picture, pose) {
  const { hand, along } = weaponAt(s, picture, pose);
  if (s.weapon.parry > 0 && s.owner.heatFor > 0) picture = hotPicture(picture, s.owner.heat); // pan.js
  if (s.charging && s.charge >= s.weapon.chargeTime && s.charge < s.weapon.chargeTime + SWING.flash) picture = whitePicture(picture);
  drawGunSprite(turnedPicture(picture, Math.atan2(along.y, along.x), s.backhand, Math.hypot(along.x, along.y)), hand.x, hand.y); // guns.js
}

// a heldPicture() all in white, for the flash when a swing's fully charged
function whitePicture(picture) {
  picture.white ??= { ...picture, px: picture.px.map((px) => (px ? 0xffffffff : 0)), turned: new Map() };
  return picture.white;
}

// only that, in world positions, for its shadow (Character.drawWeapon())
function drawSwungWeapon(s) {
  const picture = heldPicture(s.item);
  if (!picture) return;
  const at = snapBox(Math.round(s.owner.x), Math.round(s.owner.y), 0, 0);
  translate(at.x, at.y);
  putWeapon(s, picture, heldPose(s, picture.length));
}

// where swing s's weapon is drawn: hand, the end of its handle in whole art px from its owner's middle,
// along, which way it points on the screen and how long it looks (1 is its whole length), and grips, how far
// along it each paw is, art px. the paws holding it go by this too (poses.js)
function weaponAt(s, picture, pose = heldPose(s, picture.length)) {
  if (pose.bat) {
    const { bat } = pose;
    const at = hasPaws(s.owner) ? battingInReach(bat, armlessSheet(s.owner).part) : bat.hand; // batting.js
    return { pose, along: bat.along, grips: bat.grips, hand: { x: Math.round(at.x), y: Math.round(at.y) } };
  }
  const hand = seen(s, pose.hand);
  const points = seen(s, pose.angle);
  const slam = s instanceof Slam;
  const along = { x: points.x * pose.flat, y: points.y * pose.flat - (slam ? pose.rise * SLAMMING.up : tippedUp(pose.flat)) };
  // pointing nearly straight at you there'd be nothing to see
  if (Math.hypot(along.x, along.y) < 0.5) along.y = (along.y > 0 ? 1 : -1) * Math.sqrt(0.25 - along.x ** 2);
  const at = { x: hand.x * pose.hold, y: hand.y * pose.hold - (slam ? pose.lift : s instanceof Jab ? 0 : handsUp(pose.flat)) };
  // EXPERIMENT(attack-poses): take out grips and this whole if
  let grips = [];
  if (hasPaws(s.owner)) {
    // raised, it's still held in front of their chest and not their face
    if (!(s instanceof Jab) && !slam && pose.flat === 1) {
      const { facing } = s.owner;
      if (facing.y >= 0 || facing.x !== 0) at.y = Math.max(at.y, at.y * SWING.chest);
      if (facing.x !== 0) {
        // side on, straight up it'd be hidden behind their head (clearOfHead())
        const long = Math.hypot(along.x, along.y);
        const up = clearOfHead(Math.atan2(-along.y, along.x * facing.x), s.item.hands);
        along.x = Math.cos(up) * long * facing.x;
        along.y = -Math.sin(up) * long;
        // and far enough out to clear their nose, if there's the room
        const raised = Math.sin(pose.hand) < 0;
        const out = raised ? constrain((SWING.over + 0.2 - up) / 0.4, 0, 1) : Math.abs(Math.cos(pose.hand));
        const was = at.x * facing.x;
        const fits = (x) => {
          const tip = { x: (x + Math.cos(up) * long * picture.length) * facing.x, y: Math.sin(pose.hand) * pose.hold + Math.sin(pose.angle) * picture.length };
          return Math.hypot(tip.x, tip.y) <= roomAt(s, Math.atan2(tip.y, tip.x)) - ROOM.bladeGap;
        };
        if (was > 0 || (raised && s.item.hands !== 2)) {
          let x = Math.max(was, SWING.clear * out);
          while (x > was && !fits(x)) x--;
          at.x = x * facing.x;
        }
      }
    }
    // with a wall right in front of them one in a single paw would be pulled back through them, so it's
    // tipped up in front of it instead
    if (pulledThrough(s, pose)) {
      const flat = constrain((pose.hold + SWING.tuck + picture.length) / picture.length, 0.3, 1);
      along.x = points.x * flat;
      along.y = points.y * flat - tippedUp(flat);
      at.x = -hand.x * SWING.tuck;
      at.y = -hand.y * SWING.tuck - handsUp(flat);
    }
    // a spear's down by their side till it's thrust out
    if (s instanceof Jab && s.item.hands === 2) {
      const side = SWING.side * (1 - constrain(pose.out, 0, 1)) * Math.abs(Math.sin(pose.angle));
      at.x -= Math.sin(pose.angle) * side;
      at.y += Math.cos(pose.angle) * side;
    }
    // and no further out than their arms go
    const near = swungFacingYou(s, pose) ? heldFacingYou(s, pose) : inReach(s, { x: at.x / ART_SCALE, y: at.y / ART_SCALE }, along, picture.length / ART_SCALE); // poses.js
    grips = near.grips;
    Object.assign(along, near.along);
    Object.assign(at, { x: near.hand.x * ART_SCALE, y: near.hand.y * ART_SCALE });
  }
  return { pose, along, grips, hand: { x: Math.round(at.x / ART_SCALE), y: Math.round(at.y / ART_SCALE) } };
}

// EXPERIMENT(attack-poses): everything from here down to tuckedAbove() is only for arms, so take it all out
//
// a weapon's angle up from the way its owner's facing (radians, side on), kept from behind their head. in
// one paw it stays up in front of their nose. in both it goes back over their shoulder, quickly past
// SWING.over
function clearOfHead(up, hands) {
  if (hands !== 2) return up > SWING.upright ? SWING.upright + (up - SWING.upright) * 0.2 : up;
  const off = up - SWING.over;
  const wide = 0.75;
  return Math.abs(off) < wide ? SWING.over + Math.sign(off) * wide * Math.abs(off / wide) ** 0.25 : up;
}

// is there so little room in front of jab s that a weapon in one paw would go back through its owner?
function pulledThrough(s, pose) {
  return s instanceof Jab && s.item?.hands !== 2 && pose.hold < -SWING.tuck;
}

// does who have arms to hold things with (poses.js)?
function hasPaws(who) {
  return typeof armlessSheet !== 'undefined' && armlessSheet(who) !== null;
}

// px down the screen from its owner's middle that swing s's weapon stops being behind them and starts being
// in front, raised over their shoulder or a jab's by their side facing down, or null if it's all one
// or the other
function tuckedAbove(s, picture, pose) {
  const { owner } = s;
  if (!hasPaws(owner)) return null;
  const away = owner.facing.x === 0 && owner.facing.y < 0;
  // held up over a shoulder, it's in front of their chest and then behind their head
  if (!(s instanceof Jab) || s.item.hands !== 2) return pose.behind && !away ? -POSE.throat * ART_SCALE : null; // poses.js
  const { hand, along, grips } = weaponAt(s, picture, pose);
  // side on and pointed down, the end of a spear goes up past the back of their head
  if (owner.facing.x !== 0) return !pose.behind && along.y > 0.2 ? -POSE.throat * ART_SCALE : null;
  // and pointed away from you, all of it's in front of them
  return away ? null : Math.round(hand.y + along.y * grips[0]) * ART_SCALE;
}

// the slash, from its owner's middle at 0, 0: its swingImage (art.js), or a curved stroke out at the
// swing's reach, or a pointed one along a jab. hard along the outside in the weapon's colour, soft
// inside. winding up with nothing to hold, a sliver of it shows what's coming. behind is which side of its
// owner of a sweep's to draw, and pose its heldPose(). a swingImage isn't kept out of walls beside it
function drawSlash(s, picture, behind, pose) {
  const { weapon, time, angle } = s;
  if (weapon.slash === false) return;
  const jab = s instanceof Jab;
  if (!s.windingUp && time < weapon.swingTime && !(behind && !jab) && drawArt(getArt(weapon.swingImage, 'weapon', 'swingImage'), 0, 0, { anchor: 'start', angle, time, flipY: s.backhand && !jab })) return;
  if (weapon.swingImage && !s.windingUp) return;
  const thick = jab ? SLASH.thrust : (weapon.reach * SLASH.thick) / ART_SCALE + SLASH.thickHeavy * heavy(weapon);
  const life = weapon.swingTime * SLASH.life + SLASH.linger;
  if (s.windingUp) {
    if (picture) return;
    const raised = 1 + time / weapon.windup;
    if (jab) drawThrust(angle, 0, weapon.reach * 0.35, thick * raised, weapon.colour);
    else drawCrescent(s, behind, toFloor(angle), swingWay(s), -radians(weapon.arc) / 2 - radians(SWING.raise) * raised, -radians(weapon.arc) / 2, weapon.reach, thick * 0.6 * raised, weapon.colour);
    return;
  }
  if (time >= life) return;
  // full until the blade's round, then thinning out to a line as its tail follows on
  const t = time / life;
  const left = 1 - easeOut((t - 0.35) / 0.65) * 0.95;
  const tail = SLASH.chase * easeInOut(constrain((t - 0.15) / 0.85, 0, 1));
  if (jab) {
    const tip = Math.min(s.tip, roomAt(s, angle));
    drawThrust(angle, tip * (0.3 + 0.7 * tail), tip, thick * left, weapon.colour);
    return;
  }
  const way = swingWay(s);
  const half = radians(weapon.arc) / 2;
  // round to the weapon's point, which the wrists bring through after the hands
  const long = picture?.length ?? weapon.reach;
  const tipX = Math.cos(pose.hand) * pose.hold + Math.cos(pose.angle) * long * pose.flat;
  const tipY = Math.sin(pose.hand) * pose.hold + Math.sin(pose.angle) * long * pose.flat;
  const aim = toFloor(angle);
  const head = Math.min(half, way * angleDifference(Math.atan2(tipY, tipX), aim));
  drawCrescent(s, behind, aim, way, -half + 2 * half * tail, head, weapon.reach, thick * left, weapon.colour, left, long);
}

// swing s's curved stroke on the floor round 0, 0, leaning (swingLean()), the far half of it (behind) or
// the near half, from tail to head (radians from angle, going way), its outside edge at
// reach px, up to thick art px, coming to a point at its tail. blunt is how wide its head is (0 to 1):
// as wide as the blade dragging it while that's moving, then closing to a point as it dies down. near a
// wall it flattens along it, or right up against one goes up in front of it like its weapon, length px
// long, does (heldPose())
function drawCrescent(s, behind, angle, way, tail, head, reach, thick, colour, blunt = 0, length = reach) {
  const long = head - tail;
  const lean = swingLean(s);
  const r = reach / ART_SCALE - 0.5;
  // too small to be anything but a speck
  if (long * r < 9 || thick < 1) return;
  // how thick it is u of the way along
  const shape = (u) => (u < 0.75 ? Math.sin((Math.PI / 2) * (u / 0.75)) : 1 - (1 - 0.7 * blunt) * ((u - 0.75) / 0.25) ** 2);
  const tall = r * Math.hypot(SWING.flat, lean);
  if (swingRoom(s)) {
    // each bit of it put where it goes, since what's on a px can't be worked back from there. hard goes
    // over soft
    const half = Math.ceil(r + (length + SWING.lift) / ART_SCALE) + 1;
    const wide = half * 2 + 1;
    const tones = new Uint8Array(wide * wide);
    const steps = Math.ceil(long * r * 3);
    // how much it goes up, by the closest wall all round the arc so it doesn't change as it's drawn
    const arc = radians(s.weapon.arc) / 2;
    let closest = Infinity;
    for (let off = -arc; off <= arc; off += 0.1) closest = Math.min(closest, roomAt(s, angle + off));
    const lifted = 1 - easeInOut(constrain((closest - ROOM.tight[0]) / (ROOM.tight[1] - ROOM.tight[0]), 0, 1));
    // how flat the weapon would be there, evened out over the angles round it so it's one smooth curve
    const flatAt = (a) => {
      let sum = 0;
      for (let off = -4; off <= 4; off++) sum += constrain((roomAt(s, a + off * 0.12) - SWING.tuck) / length, 0, 1);
      return 1 - (1 - sum / 9) * lifted;
    };
    // the far side can go round behind a wall they're in front of (drawSwing() hides it behind the rest)
    const { x: ox, y: oy, settings } = s.owner;
    const feet = oy + feetBelowCentre(settings);
    const walls = behind ? wallsHiding(s.owner, reach + TILE * 2, -reach).filter((w) => w.foot <= feet) : [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const a = angle + way * (tail + long * u);
      if (Math.sin(a) < 0 !== behind) continue;
      const out = Math.min(r, roomAt(s, a) / ART_SCALE);
      const flat = flatAt(a);
      const up = (tippedUp(flat) * length) / ART_SCALE;
      const here = thick * shape(u);
      // seen edge on it'd be a line, so it's kept half as wide as it is level
      const inwards = Math.max(0.5, out / r);
      for (let deep = 0; deep <= Math.min(here, r); deep += 0.5) {
        const tone = strokeTone(u, deep, here);
        const x = Math.cos(a) * (out - deep * inwards);
        const y = Math.sin(a) * (out - deep * inwards) * SWING.flat - x * lean - up * (1 - deep / r) - handsUp(flat) / ART_SCALE;
        const [wx, wy, foot] = [ox + x * ART_SCALE, oy + y * ART_SCALE, feet + Math.sin(a) * out * SWING.flat * ART_SCALE];
        if (walls.some((w) => w.foot > foot + 1 && wx >= w.x0 && wx < w.x1 && wy >= w.y0 && wy < w.y1)) continue;
        const at = (Math.floor(y) + half) * wide + Math.floor(x) + half;
        if (tone && (!tones[at] || tone < tones[at])) tones[at] = tone;
      }
    }
    fillStroke([-half, -half, half - 1, half - 1], colour, (x, y) => tones[(y + half) * wide + x + half]);
    return;
  }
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
  // the middle of its handle, which a blade on one side leaves off the picture's
  const handle = Array.from({ length: h }, (_, y) => y).filter((y) => px[y * w]);
  const gripY = handle.length ? (handle[0] + handle.at(-1) + 1) / 2 : h / 2;
  // icons are drawn corner to corner, pointing up and right
  const picture = type.heldImage
    ? { px, w, h, gripX: 0, gripY, lean: 0, length: w * ART_SCALE }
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
