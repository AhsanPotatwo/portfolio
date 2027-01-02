// EXPERIMENT(attack-poses): a first go at attack animations that might be replaced. ATTACK_POSES in
// config.js turns it all off. to take it out for good, delete this file, its <script> in squimble-quest.html,
// tests/poses-check.js and parts/squimble-final-armless.png, then search for EXPERIMENT(attack-poses): each
// one says what to do there. json can't have comments, so also "armless" in parts/squimble-final-body.json,
// and "hands" in items/axe.json and items/spear.json. to only change how it looks, it's all in here (POSE,
// and a function for each way of attacking) apart from where weapons are held, weaponAt() in swings.js
//
// how a character with arms holds and uses what's in its hands: its paws on the weapon, its body leaning
// into the blow, its feet apart. swings.js moves the weapon itself (and drawDrawnBow() in weapons.js and
// drawGun() in guns.js), and this works everything else out from where that is, on the same clock, so the
// paws never leave the handle and a hit stop holds all of it still.
//
// the body comes from a sheet with its arms taken off (a part's "armless", looks.js) and the arms are
// drawn on it an art px at a time, in the part's own colours: shoulder to elbow to paw, bending where
// they have to. anyone whose look has no armless sheet, or with nothing in their hands, is drawn the way
// they always were.
//
// each way of attacking moves the body its own way, so a new weapon gets one without drawing anything:
//   swing     leans back over its windup, then follows the blade round and into the hit. the harder it
//             knocks back (heavy()), the further. one paw, or both for an item with hands 2 (the axe).
//             facing you, one paw cuts down across them from beside their head and back up (FACING_YOU), and
//             both hold the handle paws apart
//   jab       pulled in, then thrown forward behind the point, its shoulder turning into it. a long one
//             (the spear) is in both paws, the front one letting the shaft slide through it
//   shoot     the bow's raised and pushed out with one arm while the other draws the string in under the
//             chin, its elbow back in line with the arrow. letting go, that paw flies back
//   a gun     held out, kicked back by every shot. both paws on one with a fore (GUN_LOOKS)
//   a light   a flashlight pointed like a gun, a torch held up or a lantern hung out to one side
//             (heldlights.js. taking this out, it stays, just with no paw on it)
// walking, it's the walk's legs under the same body. stood still its feet go apart (the sheet's last frame)

const POSE = {
  // the made picture's size in art px, and how far down it their feet are. the same odds and ends of 4
  // px off the middle as the squimble's own picture, so the light map lines up with both
  w: 62,
  h: 60,
  feet: 50,
  // art px, all off the arms in the squimble's own sheet: half an arm's thickness at the shoulder, elbow and
  // wrist, how long its two halves are, and how far its paw's middle can get from its shoulder, to the front
  // and back (where an arm held out is coming at you, so it looks shorter) and side on. a weapon's brought in
  // to where they can hold it (inReach())
  shoulder: 2,
  elbow: 1.9,
  wrist: 1.7,
  bone: 4.6,
  reach: 8,
  reachSide: 11,
  // how high a paw can be in front of them, art px down from its shoulder, so it's under their chin. side on
  // it can be higher the further it's past their chest
  under: 3,
  // and how much longer a weapon can look to still get to where it's hitting from there
  longer: 1.2,
  // facing you with one swung in both paws: how far down from their shoulders and out to its side it's held,
  // how far along it that is, and how far either side of there their paws are
  low: 5,
  swung: 4.5,
  // a torch held up beside them, facing you or away: where its elbow is from the shoulder, out to its side and down
  raised: [4.5, 4.5],
  grip: 7,
  // and a club's, held by the end so none of it's up by their mouth when it's on the ground
  gripEnd: 3,
  apart: 4,
  // how wide the shading down its body side is, and on the far arm side on, which is darker
  shade: 1.3,
  shadeFar: 2.6,
  // how far up from the feet the body starts leaning, and where it's leant all the way (its head)
  hips: 8,
  head: 19,
  // and where its face starts, and side on, where its jaw's lower
  chin: 19,
  jaw: 17,
  // art px up from its middle that's the top of its chest
  throat: 4,
  // art px it leans: for the lightest hit, and on top of that for one as hard as heavy() 1
  lean: 1.3,
  leanHeavy: 1.5,
  // how much of its lean it winds up back by, and how much it stays leaning while the weapon's held out
  back: 0.8,
  held: 0.3,
  // seconds an empty bow's still held out after a shot, and a gun's kick takes to leave the body
  loosed: 0.32,
  recoil: 0.16,
  // seconds its feet stay apart after a shot
  braced: 0.5,
};

// one in a single paw, facing you: where the paw is, art px from the middle of their shoulders, the degrees
// round the blade points (90 is down the screen, 180 left) and how long it looks. a sweep goes from high, beside
// their head, through the way it's aimed, to low across them, or back. a jab goes from ready by their side to out
const FACING_YOU = {
  high: { x: -12, y: 2.5, turn: 238, long: 1 },
  through: { x: -2, y: 6, long: 0.9 },
  low: { x: 3, y: 6.5, turn: 30, long: 1 },
  ready: { x: -9.5, y: 5.5, turn: 130, long: 0.85 },
  out: { x: 0, y: 5.5, long: 1.15 },
  // where it's let down to as it's put away
  down: { x: -8, y: 7, turn: 130, long: 0.85 },
  // and how far over the paw goes for one aimed off to a side
  aside: 4,
};

// a paw the way the squimble's are drawn, wider than its arm and flat at the end with two lines between its
// toes, pointing down. s is paw and # a line. it's only ever turned a quarter or half way round, since on a
// slant it's a pointy wedge, and an arm on a slant just looks bent at the wrist
const PAW = ['.sss.', 'sssss', 'sssss', 'sssss', 's#s#s'];

// what's on px x, y (from its middle) of a paw on the end of an arm going dx, dy: s, #, or . for nothing
function pawPx(dx, dy, x, y) {
  const [across, along] = Math.abs(dx) > Math.abs(dy) ? [y, x * Math.sign(dx)] : [x, y * (Math.sign(dy) || 1)];
  return PAW[along + 2]?.[across + 2] ?? '.';
}

// the bits of a character's sheet for this, or null if it hasn't got arms to pose
function armlessSheet(c) {
  return ATTACK_POSES && c.settings.hasLook && typeof lookSheet !== 'undefined' ? lookSheet(c.settings.look, true) : null; // looks.js
}

// the bow c is drawing, or still holding out after a shot: { weapon, seconds (drawn for), since (the
// shot, seconds), from (how long that was drawn for) }, or null. its pull and its kick are on the beat (BEAT in
// swings.js), but once it's drawn its aim shakes smoothly, since that's where it'd go
function bowOut(c) {
  if (c.charge !== null) {
    const { chargeTime } = c.chargeWeapon;
    return { weapon: c.chargeWeapon, seconds: c.charge < chargeTime ? onBeat(c.charge, chargeTime, BEAT.slow) : c.charge, since: null };
  }
  const weapon = c.currentWeapon();
  if (!armlessSheet(c) || c.dead || c.roll || !chargesUp(weapon) || c.shotAt === undefined) return null;
  const since = (millis() - c.shotAt) / 1000;
  return since < POSE.loosed ? { weapon, seconds: 0, since: onBeat(since, POSE.loosed, BEAT.quick), from: c.shotFrom ?? 0 } : null;
}

// ---------- where everything goes ----------

// how c is stood now, or null with nothing in its hands: { row, frame (of the armless sheet), lean: { x,
// y } (art px, y down), turn (how far its main shoulder's come forward), paws: [main, other] }. each paw
// is { x, y } in art px from its middle, or null to let it hang. the main paw's the right
// one, or whichever's nearer side on
function bodyPose(c) {
  const sheet = armlessSheet(c);
  if (!sheet || c.dead || c.rolling()) return null;
  const s = c.swinging();
  const gun = c.heldGun();
  const bow = s || gun ? null : bowOut(c);
  const pose = s?.item ? swingBody(c, s) : gun ? gunBody(c, gun) : bow ? bowBody(c, bow) : lightBody(c) ?? (typeof folkBody !== 'undefined' ? folkBody(c) : null); // townsfolk.js
  if (!pose) return null;
  const row = artRow({ directions: 4 }, c.facing); // art.js
  // the walk carries on under it
  const frame = c.walking ? walkFrame(c) : pose.wide ? sheet.frames - 1 : 0;
  return { sheet, row, frame, turn: 0, ...pose };
}

function walkFrame(c) {
  return artFrame({ ...c.settings.walkImage, loop: true }, c.walkedFor());
}

// swinging or jabbing with the weapon at weaponAt() (swings.js)
function swingBody(c, s) {
  const picture = heldPicture(s.item);
  if (!picture) return null;
  const { weapon, time } = s;
  const jab = s instanceof Jab;
  const { hand, along, pose, grips } = weaponAt(s, picture);
  const paws = grips.map((d) => ({ x: hand.x + along.x * d, y: hand.y + along.y * d }));
  if (pose.bat) {
    // batting.js
    const { lean, chest } = pose.bat;
    return { lean, paws, wide: true, out: pose.alpha, chest: pose.alpha < 0.4 ? undefined : chest, bat: true };
  }
  const aim = { x: Math.cos(s.angle), y: Math.sin(s.angle) * SWING.flat };
  const far = POSE.lean + POSE.leanHeavy * heavy(weapon);
  // -1 leant right back to 1 thrown right forward
  const back = weapon.windup > 0 ? POSE.back : POSE.back / 2;
  const slam = s instanceof Slam;
  const into = slam ? constrain(time / s.drop, 0, 1) ** 2 : easeOut(time / (weapon.swingTime * 0.6));
  const after = easeInOut(constrain((time - weapon.swingTime) / (weapon.swingTime * SWING.settle), 0, 1));
  const push = s.windingUp ? -back * easeOut(1 + time / weapon.windup) : lerp(lerp(-back, 1, into), POSE.held, after);
  const out = pose.alpha;
  const lean = { x: aim.x * push * far, y: aim.y * push * far };
  // round with the blade
  if (!jab && !slam) {
    const round = seen(s, pose.hand);
    lean.x += (round.x - aim.x) * far * 0.6;
    lean.y += (round.y - aim.y) * far * 0.6;
  }
  // down into a big one
  if (far > 2 && !s.windingUp) lean.y += 1 - after;
  // not so far towards you that its chin's down on its paws
  if (facingYou(c)) lean.y = Math.min(lean.y, 1.4);
  lean.x *= out;
  lean.y *= out;
  return { lean, turn: push * out, paws: [paws[0], paws[1] ?? null], wide: !s.windingUp, out: swungFacingYou(s, pose) ? 1 : out, pawTo: pawPoints(c, s, along) };
}

function facingYou(c) {
  return c.facing.x === 0 && c.facing.y > 0;
}

// the way c's paws point on swing s's weapon, or null for the way their arms go: along it in one, and round the
// handle of one swung in both, facing you
function pawPoints(c, s, along) {
  // one held up beside their head is in a fist held out to that side
  if (cutsDown(s) && along.y < 0) return { x: -1, y: 0 };
  // one on a slant comes out between its toes, not its side, and it never points up at their chin
  if (s.item.hands !== 2) return (facingYou(c) || stabsDown(s)) && along.y > -Math.abs(along.x) ? { x: along.x, y: along.y * 1.5 } : null;
  return facingYou(c) && !(s instanceof Jab) ? { x: 0, y: 1 } : null;
}

// how far along swing s's weapon from its end each paw on it is, art px
function swingGrips(s, hand, along) {
  if (s.item.hands !== 2) return [2];
  const [main, other] = s instanceof Jab ? jabGrips(s, hand, along) : [1, 8];
  // a spear pointed at you only has room for one paw round the other
  return [main, facingYou(s.owner) ? main : other];
}

// swing s's weapon, length art px long, brought in to where its owner's arms can hold it: { hand, along, grips }
// like weaponAt()'s (swings.js), but not rounded. its point stays where it was as far as it can, since that's
// where it's hitting. not with their back to you, where the paws are out of sight in front of them
function inReach(s, hand, along, length) {
  const { part } = armlessSheet(s.owner);
  const row = artRow({ directions: 4 }, s.owner.facing);
  // where the paws are on it doesn't change as it's moved, or they'd slide off it
  const grips = swingGrips(s, hand, along);
  if (row === 3) return { hand, along, grips };
  const most = row === 0 ? POSE.reach : POSE.reachSide;
  const top = s.owner.h / 2 / ART_SCALE - part.shoulderHeight;
  const tip = { x: hand.x + along.x * length, y: hand.y + along.y * length };
  if (s.item.hands !== 2 && (row === 0 || stabsDown(s))) return armBehind({ x: part.shoulders[row][0], y: top }, most, tip, along, length);
  if (row === 0 && !(s instanceof Jab)) return bothHands(part, top, tip, along, length, s instanceof Slam ? POSE.gripEnd : POSE.grip);
  hand = { ...hand };
  // down till neither paw's up by their mouth
  const lower = (along) => {
    for (const d of grips) {
      const high = row === 0 ? 0 : 1.2 * Math.max(0, Math.abs(hand.x + along.x * d) - 9);
      hand.y += Math.max(0, top + POSE.under - high - hand.y - along.y * d);
    }
  };
  // pulled in by one paw and then the other till it's near enough right for both
  for (let i = 0; i < 6; i++) {
    for (const [n, d] of grips.entries()) {
      const x = hand.x + along.x * d - part.shoulders[row][n];
      const y = hand.y + along.y * d - top;
      const over = 1 - most / Math.max(most, Math.hypot(x, y));
      hand.x -= x * over;
      hand.y -= y * over;
    }
    lower(along);
    // a thrust up past their face starts out past their nose
    if (row !== 0 && s instanceof Jab && s.item.hands !== 2) hand.x = Math.max(hand.x * s.owner.facing.x, 18 * Math.min(0.5, -along.y)) * s.owner.facing.x;
  }
  const to = { x: (tip.x - hand.x) / length, y: (tip.y - hand.y) / length };
  const long = Math.hypot(to.x, to.y);
  const k = Math.min(1, (Math.max(1, Math.hypot(along.x, along.y)) * POSE.longer) / long);
  const points = { x: to.x * k, y: to.y * k };
  lower(points);
  return { hand, along: points, grips };
}

// is swing s one of FACING_YOU's? not a jab with a wall right in front of it, which is tipped up
function swungFacingYou(s, pose) {
  return cutsDown(s) || (s instanceof Jab && s.item.hands !== 2 && facingYou(s.owner) && !pulledThrough(s, pose)); // swings.js
}

// inReach() for one of those. it's still in the paw as it's put away
function heldFacingYou(s, pose) {
  const aimed = (at) => ({ ...at, x: at.x + Math.cos(s.angle) * FACING_YOU.aside, turn: degrees(s.angle) });
  // how far off the aim it is: a sweep's high at 1 and low at -1. a jab's in line nearly as soon as it goes
  const off = s instanceof Jab ? (1 - constrain(pose.out, 0, 1)) ** 2 : constrain(pose.off / (radians(s.weapon.arc) / 2), -1, 1);
  const from = aimed(s instanceof Jab ? FACING_YOU.out : FACING_YOU.through);
  const to = s instanceof Jab ? FACING_YOU.ready : off > 0 ? FACING_YOU.high : FACING_YOU.low;
  const between = (key) => lerp(FACING_YOU.down[key], lerp(from[key], to[key], Math.abs(off)), pose.alpha);
  const turn = radians(between('turn'));
  const long = between('long');
  // tipped up in front of a wall, like any other
  const along = { x: Math.cos(turn) * long * pose.flat, y: Math.sin(turn) * long * pose.flat - tippedUp(pose.flat) };
  // up and down with their shoulders as they walk
  const { part } = armlessSheet(s.owner);
  const top = s.owner.h / 2 / ART_SCALE - part.shoulderHeight - (s.owner.walking ? part.bob[walkFrame(s.owner)] : 0);
  return heldAt({ x: between('x'), y: top + between('y') }, 2, [2], along, Math.hypot(along.x, along.y));
}

// is swing s a stab down the screen?
function stabsDown(s) {
  return s instanceof Jab && Math.sin(s.angle) > 0;
}

// inReach() for any other weapon in one paw, facing you or stabbing down: their arm's straight out behind it, going
// from their shoulder (from) towards its tip, as far as reach. with the arm across it instead, it comes out of
// the bottom of their paw and looks held backwards, like a dagger
function armBehind(from, reach, tip, along, length) {
  const far = Math.hypot(tip.x - from.x, tip.y - from.y) || 1;
  // bent while it's pulled in
  const out = constrain(far + 2 - length * Math.hypot(along.x, along.y), reach * 0.75, reach);
  const paw = { x: from.x + ((tip.x - from.x) / far) * out, y: Math.max(from.y + POSE.under, from.y + ((tip.y - from.y) / far) * out) };
  const to = { x: tip.x - paw.x, y: tip.y - paw.y };
  const long = Math.hypot(to.x, to.y) || 1;
  return heldAt(paw, 2, [2], to, Math.min(long / (length - 2), Math.max(1, Math.hypot(along.x, along.y)) * POSE.longer));
}

// and for one swung in both: out in front of their belly on the side it's gone to, the paws apart on its handle
// with the end of it showing. pointing at you they slide together, so neither arm ever crosses the other
function bothHands(part, top, tip, along, length, grip) {
  const size = Math.hypot(along.x, along.y) || 1;
  // all the way out to its side by the time it's halfway round there
  const side = constrain((along.x / size) * 1.5, -1, 1);
  const middle = { x: side * POSE.swung, y: top + POSE.low };
  const apart = POSE.apart * side;
  const far = ((tip.x - middle.x) * along.x + (tip.y - middle.y) * along.y) / size;
  const held = heldAt(middle, grip, [grip - apart, grip + apart], along, constrain(far / (length - grip), size, size * POSE.longer));
  // raised, it's lower down so the top paw's still under their chin
  held.hand.y += Math.max(0, POSE.under - POSE.low + Math.abs(apart * held.along.y));
  // and no further over than the arm across them goes
  const long = POSE.bone * 2 + 1;
  for (const [n, d] of held.grips.entries()) {
    const x = held.hand.x + held.along.x * d - part.shoulders[0][n];
    const y = held.hand.y + held.along.y * d - top;
    held.hand.x -= x * (1 - long / Math.max(long, Math.hypot(x, y)));
  }
  return held;
}

// a weapon held d art px along it at `at`, pointing along `to` and looking long times its length
function heldAt(at, d, grips, to, long) {
  const k = long / (Math.hypot(to.x, to.y) || 1);
  const along = { x: to.x * k, y: to.y * k };
  return { hand: { x: at.x - along.x * d, y: at.y - along.y * d }, along, grips };
}

// how far along a spear from its end both paws are: it's held near the middle and shoved through them as
// it goes out, so they're at its end once it's all the way, and neither's ever further back than an arm
// bends, or up by their face
function jabGrips(s, hand, along) {
  const end = hand.x * along.x + hand.y * along.y;
  const least = -3 + 3 * Math.max(0, Math.sin(s.angle));
  const main = end + 2 > least ? end + 2 : Math.max(least - 4, least + (end + 2 - least) * 0.3);
  return [main - end, constrain(14, main + 4, main + 10) - end];
}

// with a bow out (bowOut()), the way an archer does it: the bow comes up and is pushed out as the string's
// pulled in under the chin, the elbow going out behind in line with the arrow. let go, that paw carries on
// back past the shoulder while the bow stays up for a moment, then both come down
function bowBody(c, bow) {
  const { angle, grip, nock, lift, drawn, raised, away, anchor, side } = drawnBowAt(c, bow); // weapons.js
  const aim = { x: Math.cos(angle), y: Math.sin(angle) };
  const loosed = bow.since !== null;
  // back from where the string was let go
  const string = loosed ? anchor - 4 * drawn * easeOut(bow.since / 0.12) : nock;
  const on = (out) => ({ x: aim.x * out, y: aim.y * out - lift });
  const tense = drawn * (1 - away);
  return {
    // pulled upright, its shoulder going back with the string
    lean: { x: -aim.x * 1.2 * tense, y: 0 },
    turn: -0.8 * tense,
    paws: [{ ...on(string), out: loosed ? 1 - away : 1 }, on(grip - 1)],
    wide: true,
    bow: { side, aim, tense, raised },
  };
}

// holding a gun out, jolted back for a moment by each shot
function gunBody(c, weapon) {
  const { x, y, angle, flip, fore } = gunAt(c, weapon); // guns.js
  const since = c.shotAt === undefined ? Infinity : (millis() - c.shotAt) / 1000;
  const kick = GUNS[weapon.attack].kick * 0.7 * Math.max(0, 1 - Math.floor(since * BEAT.quick) / BEAT.quick / POSE.recoil); // swings.js
  const paws = [{ x, y }, null];
  const front = facingYou(c);
  if (fore) {
    // facing you, both are on its handle
    const u = front ? 0 : fore[0];
    const v = front ? 0 : fore[1] * (flip ? -1 : 1);
    paws[1] = { x: x + u * Math.cos(angle) - v * Math.sin(angle), y: y + u * Math.sin(angle) + v * Math.cos(angle) };
  }
  // in whichever paw's on its handle's side
  if (front && flip) paws.reverse();
  return { lean: { x: -Math.cos(angle) * kick, y: -Math.sin(angle) * kick * SWING.flat }, paws, wide: since < POSE.braced };
}

// holding up a light (heldlights.js), the main paw on it and the other hanging
function lightBody(c) {
  const light = c.heldLight();
  return light && { lean: { x: 0, y: 0 }, paws: [{ x: light.x, y: light.y }, null], aside: light.aside, raised: !light.look.aims && !light.look.hangs && !c.facing.x };
}

// ---------- drawing ----------

// c's body in its pose, { body, over } canvases, or null for its normal picture. over is just its arms
// that go in front of what it's holding. squash is how its picture's squashed (squashedFrame() in art.js).
// the arms go on after, so they're as thick as ever and the paws stay on what they hold, which isn't squashed
function posedPicture(c, { cols, rows } = { cols: 0, rows: 0 }) {
  const pose = bodyPose(c);
  if (!pose) return null;
  const { sheet, row: head, frame, paws, turn } = pose;
  // a batter's chest isn't the way they're looking (batting.js)
  const row = pose.chest ?? head;
  const { part, fw, fh } = sheet;
  const lines = squashedBody(sheet, head, frame, cols, rows);
  const lean = { x: Math.round(pose.lean.x), y: constrain(Math.round(pose.lean.y), -2, 3) };
  const bob = part.bob[frame] ?? 0;
  const middle = c.h / 2 / ART_SCALE;
  const swivel = { x: Math.cos(c.aimAngle), y: Math.sin(c.aimAngle) };
  const sideOn = row === 1 || row === 2;
  const facingUp = row === 3;
  const arms = paws.map((paw, i) => {
    // up the screen, they're holding it in front of them, so it's behind their back
    const across = movedTo(lines.xs, fw / 2 + part.shoulders[row][i]) - lines.xs.length / 2;
    const x = pose.bow && !sideOn ? Math.abs(across) * pose.bow.side * (i ? -1 : 1) : across;
    const at = leant(lean, part.shoulderHeight + bob);
    const up = lines.ys.length - movedTo(lines.ys, fh - part.shoulderHeight - bob) - bob;
    // the main shoulder comes round into a blow, and the other goes back
    const round = sideOn ? swivel.x * turn * (i ? -1 : 2.5) : 0;
    const shoulder = { x: x + at.x + round, y: -up - bob + at.y + (pose.bat ? BATTING.shoulder : 0) };
    // hanging by its side, out of the way behind it side on, swung back a bit by the blow
    const hang = { x: shoulder.x + (sideOn ? -swivel.x * (i ? 0 : 2.5) : Math.sign(x)) - swivel.x * turn * 2, y: shoulder.y + 6.5 - Math.abs(turn) };
    let hand = hang;
    const out = paw?.out ?? pose.out ?? 1;
    // nothing in it, or nearly put away: it's the sheet's own arm
    const hanging = !paw || out < 0.4;
    if (!hanging) {
      hand = { x: paw.x, y: paw.y - middle };
      // up the screen it's hidden behind their head, not poking out over the top
      if (facingUp) hand.y = Math.max(hand.y, -up - 8);
      // let go of as it's put away
      if (out < 1) hand = { x: lerp(hang.x, hand.x, out), y: lerp(hang.y, hand.y, out) };
    }
    const behind = sideOn ? i === 1 : facingUp;
    // the way its elbow goes: down, and out from the body to the front and back
    const elbow = sideOn ? { x: 0, y: 1 } : { x: Math.sign(x), y: 1 };
    // holding something in front of them with their back to you, only their elbows show
    let joint = !hanging && facingUp && behind ? { x: shoulder.x + Math.sign(x) * 2, y: shoulder.y + 4.5, t: 1 } : null;
    // a torch is held up in a bent arm, the elbow down by their side and the paw pointing up round its handle. straight out
    // to the side, it looked stuck on the end of a stick
    const raised = pose.raised && !hanging;
    if (raised) joint = { x: shoulder.x + Math.sign(x) * POSE.raised[0], y: shoulder.y + POSE.raised[1], t: 1 };
    // drawing a bow, it goes out behind them as the string comes in, in line with the arrow. to the front and
    // back that's out to the side
    if (pose.bow && facingUp && i === 1) joint = { x: joint.x + Math.sign(x) * pose.bow.raised, y: joint.y - 3.5 * pose.bow.raised, t: 1 };
    if (pose.bow && i === 0) {
      const { aim, tense } = pose.bow;
      const back = sideOn ? { x: -aim.x * POSE.bone * 0.8, y: -aim.y * POSE.bone * 0.4 - 0.5 } : { x: Math.sign(x) * (POSE.bone - 0.5), y: 0.5 };
      const from = joint ?? { x: shoulder.x, y: shoulder.y, t: 0 };
      joint = { x: lerp(from.x, shoulder.x + back.x, from.t ? tense : 1), y: lerp(from.y, shoulder.y + back.y, from.t ? tense : 1), t: from.t || tense };
    }
    // the side of it that's in shade, as the sheet's own arms are: the one by its body, or its front side on
    const inward = sideOn ? (row === 2 ? 1 : -1) : -Math.sign(x);
    return { bat: pose.bat, shoulder, hand, behind, dark: sideOn && behind, apart: pose.bow && sideOn && (pose.bow.aim.y > -0.2 || pose.bow.tense > 0.4), elbow, joint, inward, hanging, level: row === 0 && !pose.bow && !pose.bat && !raised, pawTo: raised ? { x: 0, y: -1 } : facingUp ? null : pose.pawTo, stub: facingUp && behind && !hanging && !pose.bow && !pose.aside, pawOver: pose.bow || raised, under: pose.bow && row === 0 && i === 1 };
  });
  const whole = (v) => Math.round(v * 2) / 2;
  const key = [!!pose.sat, head, row, frame, cols, rows, lean.x, lean.y, ...arms.flatMap((a) => [whole(a.shoulder.x), whole(a.shoulder.y), whole(a.hand.x), whole(a.hand.y), a.behind, a.hanging, a.stub, ...(a.joint ? [whole(a.joint.x), whole(a.joint.y), whole(a.joint.t * 4)] : []), ...(a.pawTo ? [Math.abs(a.pawTo.x) > Math.abs(a.pawTo.y), a.pawTo.x > 0, a.pawTo.y > 0] : [])])].join();
  return cached(sheet.poses, key, () => makePose(sheet, head, row, frame, lines, lean, bob, arms, pose.sat), c.folk ? 80 : 200); // looks.js. fewer for a crowd, as they add up
}

// how far a leaning body's moved `up` art px above its feet: nothing up to its hips, all of it by its head
function leant(lean, up) {
  const t = constrain((up - POSE.hips) / (POSE.head - POSE.hips), 0, 1);
  return { x: Math.round(lean.x * t), y: up > POSE.hips ? lean.y : 0 };
}

// which columns and rows of the armless sheet's frame its body's made of, { xs, ys }, squashed or not
function squashedBody(sheet, row, frame, cols, rows) {
  const { px, fw, fh, img } = sheet;
  return cached(sheet.poses, `lines ${row} ${frame} ${cols} ${rows}`, () => squashedFrame((x, y) => px[(row * fh + y) * img.width + frame * fw + x], fw, fh, cols, rows));
}

// where a spot `at` art px along a frame has got to with it squashed, lines being its xs or ys
function movedTo(lines, at) {
  return lines.filter((line) => line < at).length + at - Math.ceil(at);
}

// head and row are the sheet's rows for its head and everything under it
function makePose(sheet, head, row, frame, { xs, ys }, lean, bob, arms, sat = false) {
  const { w, h, feet } = POSE;
  const { px, fw, fh, colours } = sheet;
  const body = new Uint32Array(w * h);
  const over = new Uint32Array(w * h);
  const left = (w - xs.length) / 2;
  // how high something is squashed, art px above its feet
  const high = (up) => ys.length - movedTo(ys, fh - up);
  const draw = (a, on, under, only) => drawArm(a, on, under, colours, only);
  const own = arms.map((a, i) => (a.hanging || a.stub) && ownArm(sheet, row, frame, i, a.stub));
  for (const a of arms) if (a.behind && !a.hanging && !a.stub) draw(a, body, null);
  // the legs stay put and the rest moves over them. going down, the rows at its hips go under the ones
  // above, and going up they're drawn again to fill the gap
  const alone = new Uint32Array(w * h);
  const neck = fh - (head === 0 || head === 3 ? POSE.chin : POSE.jaw) - bob;
  for (let y = feet - ys.length - 3; y < feet; y++) {
    const up = feet - 1 - y;
    const hips = high(POSE.hips + bob);
    const from = up <= hips ? up : Math.max(hips, up + lean.y);
    if (from >= ys.length) continue;
    const line = ys[ys.length - 1 - from];
    const dx = leant({ x: lean.x, y: 0 }, fh - 1 - line + up - from - bob).x;
    const across = ((line < neck ? head : row) * fh + line) * sheet.img.width + frame * fw;
    // a side on body's jaw would show under a head that isn't
    const jaw = head !== row && (head === 0 || head === 3) && line >= neck && line < fh - POSE.jaw + 2 - bob;
    const edge = (x) => !px[across + x - 1] || !px[across + x + 1];
    for (let x = 0; x < xs.length; x++) {
      const at = line * fw + xs[x];
      let colour = (own[0] && own[0][at]) || (own[1] && own[1][at]) || px[across + xs[x]];
      if (jaw && colour && !edge(xs[x])) colour = colours.skin;
      if (colour) body[y * w + left + x + dx] = alone[y * w + left + x + dx] = colour;
      // sat side on, the near arm's in front of its legs (townsfolk.js)
      if (sat && own[0]?.[at]) over[y * w + left + x + dx] = own[0][at];
    }
  }
  for (const a of arms) {
    if (a.behind || a.hanging) continue;
    draw(a, body, alone);
    // a bow pointed at you is in front of the paw that's round it
    if (!a.under) draw(a, over, alone, a.pawOver);
  }
  const chin = feet - Math.round(high((head === 0 ? POSE.chin : POSE.jaw) + bob)) + lean.y;
  // a batter's arms leave only slivers of their belly showing
  const waist = w * (feet - POSE.hips);
  if (arms[0].bat && body.subarray(0, waist).filter((colour, i) => colour === colours.belly && i > w * chin).length < 20) {
    for (let i = w * chin; i < waist; i++) if (body[i] === colours.belly) body[i] = colours.skin;
  }
  // an arm across their belly leaves nothing of it showing underneath but a speck, so there's none
  if (row === 0) {
    for (let i = w; i < w * h; i++) if (body[i] === colours.belly && body[i - w] !== colours.belly && alone[i - w] === colours.belly) body[i] = colours.skin;
  }
  // the head's over any arm in front of the chest, so none's ever drawn across the face, but not over a paw
  // held up by the chin. one held higher is reaching out past the head, behind it
  const paws = arms.filter((a) => !a.behind && a.hand.y > 2 - high(POSE.chin + bob));
  const nearPaw = (x, y) => paws.some((a) => Math.hypot(x + 0.5 - a.hand.x - w / 2, y + 0.5 - a.hand.y - feet) < 3.5);
  for (let i = 0; head !== 3 && i < chin * w; i++) {
    if (!alone[i] || (paws.length && nearPaw(i % w, Math.floor(i / w)))) continue;
    body[i] = alone[i];
    over[i] = 0;
  }
  // but one thrown straight up side on is nearer than its head (fallingPose() in falling.js)
  for (const a of arms) if (a.overHead) draw(a, body, alone);
  return { body: poseCanvas(body, w, h), over: poseCanvas(over, w, h) };
}

// arm i (0 the main one) of a frame as it is in the sheet with its arms on, for one with nothing in it: what's
// different there from the sheet without on that arm's side, a frame of px that's 0 everywhere else. side on,
// the far one's just its paw poking out past their belly in the dark, and null with their feet apart, where it
// and the leg behind it are one big blob. stub is only as far as its elbow, for one held out in front of them
// with their back to you
function ownArm(sheet, row, frame, i, stub) {
  if ((row === 1 || row === 2) && i === 1 && frame === sheet.full.frames) return null;
  return cached(sheet.poses, `arm ${row} ${frame} ${i} ${stub}`, () => {
    const { full, px, fw, fh, img, part, colours } = sheet;
    const arm = new Uint32Array(fw * fh);
    const w = full.img.width / full.frames;
    const left = (fw - w) / 2;
    // the one with its feet apart is stood like the first
    const f = frame < full.frames ? frame : 0;
    const elbow = Math.floor(fh - part.shoulderHeight - part.bob[f] + POSE.bone) - 1;
    for (let y = 0; y < fh; y++) {
      for (let x = 0; x < w; x++) {
        const colour = full.px[(row * fh + y) * full.img.width + f * w + x];
        const to = x + left;
        if (colour === px[(row * fh + y) * img.width + f * fw + to]) continue;
        if (to < fw / 2 !== part.shoulders[row][i] < 0) continue;
        if (stub && y > elbow) continue;
        // rounded off at the elbow
        arm[y * fw + to] = !stub || y < elbow ? colour : colour && colour !== colours.outline ? colours.outline : 0;
      }
    }
    return arm;
  });
}

function poseCanvas(px, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0);
  return canvas;
}

// an arm (posedPicture()) onto px `on`, joined onto the body (under, its px, or null for one behind it).
// pawOnly leaves out the rest of it, pawTo is the way its paw points if that's not the way
// its arm goes, and apart keeps the line along under it where it joins
function drawArm({ shoulder, hand, elbow, joint, inward, dark, apart, level, pawTo }, on, under, { skin, shading, outline }, pawOnly = false) {
  const { w, h, feet, bone } = POSE;
  const [sx, sy, hx, hy] = [shoulder.x + w / 2, shoulder.y + feet, hand.x + w / 2, hand.y + feet];
  const long = Math.hypot(hx - sx, hy - sy) || 0.01;
  const [ux, uy] = [(hx - sx) / long, (hy - sy) / long];
  // bent whichever way puts the elbow nearer where it should go. a paw right by its shoulder would fold it
  // out into a point, so it bends less then
  const half = Math.min(bone, long / 2 + 1.4);
  const bend = Math.sqrt(Math.max(0, half ** 2 - (long / 2) ** 2));
  const side = ux * elbow.y - uy * elbow.x >= 0 ? 1 : -1;
  let ex = (sx + hx) / 2 - uy * bend * side;
  let ey = (sy + hy) / 2 + ux * bend * side;
  // or held where joint says, as much as its t
  if (joint) [ex, ey] = [lerp(ex, joint.x + w / 2, joint.t), lerp(ey, joint.y + feet, joint.t)];
  // facing you, its paw never points up at their chin
  if (level) ey = Math.min(ey, hy);
  // thinner the further it's stretched
  const thin = constrain((long - bone * 2) / 12, 0, 0.35);
  // how far px x, y is inside the arm, or the paw
  const along = (x, y, ax, ay, bx, by, ra, rb) => {
    const [dx, dy] = [bx - ax, by - ay];
    const t = constrain(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return ra + (rb - ra) * t - thin - Math.hypot(x - ax - dx * t, y - ay - dy * t);
  };
  const points = pawTo ?? { x: hx - ex, y: hy - ey };
  const paw = (x, y) => pawPx(points.x, points.y, Math.floor(x) - Math.floor(hx), Math.floor(y) - Math.floor(hy));
  const inPaw = (x, y) => paw(x, y) !== '.';
  const inside = (x, y) => Math.max(along(x, y, sx, sy, ex, ey, POSE.shoulder, POSE.elbow), along(x, y, ex, ey, hx, hy, POSE.elbow, POSE.wrist)) >= 0 || inPaw(x, y);
  // the way each half's shaded side faces, as far as its shading's wide: whichever of its sides is more
  // underneath, or towards the body for one hanging down
  const shadeOf = (ax, ay, bx, by) => {
    const l = Math.hypot(bx - ax, by - ay) || 1;
    const [nx, ny] = [(ay - by) / l, (bx - ax) / l];
    const k = (nx * inward * 0.6 + ny >= 0 ? 1 : -1) * (dark ? POSE.shadeFar : POSE.shade);
    return [nx * k, ny * k];
  };
  const upper = shadeOf(sx, sy, ex, ey);
  const fore = shadeOf(ex, ey, hx, hy);
  const shaded = (x, y) => {
    const [dx, dy] = along(x, y, sx, sy, ex, ey, 0, 0) > along(x, y, ex, ey, hx, hy, 0, 0) ? upper : fore;
    return !inside(x + dx, y + dy);
  };
  const x0 = Math.max(1, Math.floor(Math.min(sx, ex, hx) - 5));
  const x1 = Math.min(w - 2, Math.ceil(Math.max(sx, ex, hx) + 5));
  const y0 = Math.max(1, Math.floor(Math.min(sy, ey, hy) - 5));
  const y1 = Math.min(h - 2, Math.ceil(Math.max(sy, ey, hy) + 5));
  const mask = new Uint8Array(w * h);
  const joins = (x, y, r) => under?.[y * w + x] && !(apart && y > sy + 1) && Math.hypot(x + 0.5 - sx, y + 0.5 - sy) < POSE.shoulder + r;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inside(x + 0.5, y + 0.5)) mask[y * w + x] = 1;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      if (pawOnly && ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inPaw(x + dx, y + dy))) continue;
      if (mask[i] && paw(x, y) === '#') {
        on[i] = outline;
        continue;
      }
      if (mask[i]) {
        on[i] = shaded(x + 0.5, y + 0.5) && !joins(x, y, 1.6) ? shading : skin;
        continue;
      }
      if (!(mask[i - 1] || mask[i + 1] || mask[i - w] || mask[i + w])) continue;
      // no line across where it joins the body
      if (joins(x, y, 1.6)) continue;
      on[i] = outline;
    }
  }
}

// a posedPicture()'s canvas with its feet's middle at world x, bottom, like drawArt() (art.js) would
function drawPose(canvas, x, bottom) {
  const k = ART_SCALE;
  const box = snapBox(Math.round(x) - (POSE.w / 2) * k, Math.round(bottom) - POSE.feet * k, POSE.w * k, POSE.h * k);
  const ctx = drawingContext;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, box.x, box.y, box.w, box.h);
  ctx.imageSmoothingEnabled = smooth;
  return true;
}
