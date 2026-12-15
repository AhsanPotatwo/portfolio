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
//             knocks back (heavy()), the further. one paw, or both for an item with hands 2 (the axe)
//   jab       pulled in, then thrown forward behind the point, its shoulder turning into it. a long one
//             (the spear) is in both paws, the front one letting the shaft slide through it
//   shoot     the bow's raised and pushed out with one arm while the other draws the string in under the
//             chin, its elbow back in line with the arrow. letting go, that paw flies back
//   a gun     held out, kicked back by every shot. both paws on one with a fore (GUN_LOOKS)
// walking, it's the walk's legs under the same body. stood still its feet go apart (the sheet's last frame)

const POSE = {
  // the made picture's size in art px, and how far down it their feet are. the same odds and ends of 4
  // px off the middle as the squimble's own picture, so the light map lines up with both
  w: 62,
  h: 60,
  feet: 50,
  // art px: an arm's thickness (half of it) at the shoulder, elbow and wrist, its paw's, and how long its
  // two halves are. it stretches a bit past that rather than letting go
  shoulder: 2.3,
  elbow: 1.9,
  wrist: 1.8,
  paw: 2.5,
  bone: 5.2,
  // how wide the shading down its body side is, and on the far arm side on, which is darker
  shade: 1.3,
  shadeFar: 2.6,
  // how far up from the feet the body starts leaning, and where it's leant all the way (its head)
  hips: 8,
  head: 19,
  // and where its face starts
  chin: 19,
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

// the bits of a character's sheet for this, or null if it hasn't got arms to pose
function armlessSheet(c) {
  return ATTACK_POSES && c.settings.hasLook && typeof lookSheet !== 'undefined' ? lookSheet(c.settings.look, true) : null; // looks.js
}

// the bow c is drawing, or still holding out after a shot: { weapon, seconds (drawn for), since (the
// shot, seconds), from (how long that was drawn for) }, or null
function bowOut(c) {
  if (c.charge !== null) return { weapon: c.chargeWeapon, seconds: c.charge, since: null };
  const weapon = c.currentWeapon();
  if (!armlessSheet(c) || c.dead || c.roll || !chargesUp(weapon) || c.shotAt === undefined) return null;
  const since = (millis() - c.shotAt) / 1000;
  return since < POSE.loosed ? { weapon, seconds: 0, since, from: c.shotFrom ?? 0 } : null;
}

// ---------- where everything goes ----------

// how c is stood now, or null with nothing in its hands: { row, frame (of the armless sheet), lean: { x,
// y } (art px, y down), turn (how far its main shoulder's come forward), paws: [main, other] }. each paw
// is { x, y, r } in art px from its middle (r its size), or null to let it hang. the main paw's the right
// one, or whichever's nearer side on
function bodyPose(c) {
  const sheet = armlessSheet(c);
  if (!sheet || c.dead) return null;
  const s = c.swinging();
  const gun = c.heldGun();
  const bow = s || gun ? null : bowOut(c);
  const pose = s?.item ? swingBody(c, s) : gun ? gunBody(c, gun) : bow ? bowBody(c, bow) : null;
  if (!pose) return null;
  const row = artRow({ directions: 4 }, c.facing); // art.js
  // the walk carries on under it
  const frame = c.walking ? artFrame({ ...c.settings.walkImage, loop: true }, c.walkedFor()) : pose.wide ? sheet.frames - 1 : 0;
  return { sheet, row, frame, turn: 0, ...pose };
}

// swinging or jabbing with the weapon at weaponAt() (swings.js)
function swingBody(c, s) {
  const picture = heldPicture(s.item);
  if (!picture) return null;
  const { weapon, time } = s;
  const jab = s instanceof Jab;
  const { hand, along, pose } = weaponAt(s, picture);
  const aim = { x: Math.cos(s.angle), y: Math.sin(s.angle) * SWING.flat };
  const far = POSE.lean + POSE.leanHeavy * heavy(weapon);
  // -1 leant right back to 1 thrown right forward
  const back = weapon.windup > 0 ? POSE.back : POSE.back / 2;
  const into = easeOut(time / (weapon.swingTime * 0.6));
  const after = easeInOut(constrain((time - weapon.swingTime) / (weapon.swingTime * SWING.settle), 0, 1));
  const push = s.windingUp ? -back * easeOut(1 + time / weapon.windup) : lerp(lerp(-back, 1, into), POSE.held, after);
  const out = pose.alpha;
  const lean = { x: aim.x * push * far, y: aim.y * push * far };
  // round with the blade
  if (!jab) {
    const round = seen(s, pose.hand);
    lean.x += (round.x - aim.x) * far * 0.6;
    lean.y += (round.y - aim.y) * far * 0.6;
  }
  // down into a big one
  if (far > 2 && !s.windingUp) lean.y += 1 - after;
  lean.x *= out;
  lean.y *= out;
  // along the handle, art px from its end
  const on = (d) => ({ x: hand.x + along.x * d, y: hand.y + along.y * d, r: POSE.paw });
  const both = s.item.hands === 2;
  const [main, other] = both && jab ? jabGrips(s, hand, along) : [2, 7];
  const paws = [on(main), both ? on(other) : null];
  return { lean, turn: push * out, paws, wide: !s.windingUp, out, besideThem: jab && both };
}

// how far along a spear from its end both paws are: it's held near the middle and shoved through them as
// it goes out, so they're at its end once it's all the way, and neither's ever further back than an arm
// bends, or up by their face
function jabGrips(s, hand, along) {
  const end = hand.x * along.x + hand.y * along.y;
  const least = -3 + 7 * Math.max(0, Math.sin(s.angle));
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
  const on = (out) => ({ x: aim.x * out, y: aim.y * out - lift, r: POSE.paw - 0.5 });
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
  const kick = GUNS[weapon.attack].kick * 0.7 * Math.max(0, 1 - since / POSE.recoil);
  const paws = [{ x, y, r: POSE.paw - 0.4 }, null];
  if (fore) {
    const v = fore[1] * (flip ? -1 : 1);
    paws[1] = { x: x + fore[0] * Math.cos(angle) - v * Math.sin(angle), y: y + fore[0] * Math.sin(angle) + v * Math.cos(angle), r: POSE.paw - 0.4 };
  }
  return { lean: { x: -Math.cos(angle) * kick, y: -Math.sin(angle) * kick * SWING.flat }, paws, wide: since < POSE.braced };
}

// ---------- drawing ----------

// c's body in its pose, { body, over } canvases, or null for its normal picture. over is just its arms
// that go in front of what it's holding. stretch is how much its picture's squashed, { sx, sy }, which
// the paws make up for, since what they hold isn't
function posedPicture(c, { sx = 1, sy = 1 } = {}) {
  const pose = bodyPose(c);
  if (!pose) return null;
  const { sheet, row, frame, paws, turn } = pose;
  const { part } = sheet;
  const lean = { x: Math.round(pose.lean.x), y: constrain(Math.round(pose.lean.y), -2, 3) };
  const bob = part.bob[frame] ?? 0;
  const middle = c.h / 2 / ART_SCALE;
  const swivel = { x: Math.cos(c.aimAngle), y: Math.sin(c.aimAngle) };
  const sideOn = row === 1 || row === 2;
  const facingUp = row === 3;
  const arms = paws.map((paw, i) => {
    // up the screen, they're holding it in front of them, so it's behind their back
    const across = part.shoulders[row][i];
    const x = pose.bow && !sideOn ? Math.abs(across) * pose.bow.side * (i ? -1 : 1) : across;
    const up = part.shoulderHeight;
    const at = leant(lean, up + bob);
    // the main shoulder comes round into a blow, and the other goes back
    const round = sideOn ? swivel.x * turn * (i ? -1 : 2.5) : 0;
    const shoulder = { x: x + at.x + round, y: -up - bob + at.y };
    // hanging by its side, out of the way behind it side on, swung back a bit by the blow
    const hang = { x: shoulder.x + (sideOn ? -swivel.x * (i ? 0 : 2.5) : Math.sign(x) * 2.5) - swivel.x * turn * 2, y: shoulder.y + 6.5 - Math.abs(turn), r: POSE.paw };
    let hand = hang;
    if (paw) {
      hand = { x: paw.x / sx, y: (paw.y - middle) / sy, r: paw.r };
      // let go of as it's put away
      // up the screen it's hidden behind their head, not poking out over the top
      if (facingUp) hand.y = Math.max(hand.y, -up - 8);
      const out = paw.out ?? pose.out ?? 1;
      if (out < 1) hand = { x: lerp(hang.x, hand.x, out), y: lerp(hang.y, hand.y, out), r: hand.r };
    }
    const behind = sideOn ? i === 1 : facingUp && (!paw || !pose.besideThem || hand.y < -middle + 1);
    // the way its elbow goes: down, and out from the body to the front and back
    const elbow = sideOn ? { x: 0, y: 1 } : { x: Math.sign(x), y: 1 };
    // holding something in front of them with their back to you, only their elbows show
    let joint = paw && facingUp && behind ? { x: shoulder.x + Math.sign(x) * 2, y: shoulder.y + 4.5, t: 1 } : null;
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
    return { shoulder, hand, behind, dark: sideOn && behind, apart: pose.bow && sideOn && (pose.bow.aim.y > -0.2 || pose.bow.tense > 0.4), elbow, joint, inward, hanging: !paw, pawOver: pose.bow, under: pose.bow && row === 0 && i === 1 };
  });
  const whole = (v) => Math.round(v * 2) / 2;
  const key = [row, frame, lean.x, lean.y, ...arms.flatMap((a) => [whole(a.shoulder.x), whole(a.shoulder.y), whole(a.hand.x), whole(a.hand.y), a.hand.r, a.behind, ...(a.joint ? [whole(a.joint.x), whole(a.joint.y), whole(a.joint.t * 4)] : [])])].join();
  return cached(sheet.poses, key, () => makePose(sheet, row, frame, lean, bob, arms)); // looks.js
}

// how far a leaning body's moved `up` art px above its feet: nothing up to its hips, all of it by its head
function leant(lean, up) {
  const t = constrain((up - POSE.hips) / (POSE.head - POSE.hips), 0, 1);
  return { x: Math.round(lean.x * t), y: up > POSE.hips ? lean.y : 0 };
}

function makePose(sheet, row, frame, lean, bob, arms) {
  const { w, h, feet } = POSE;
  const { px, fw, fh, colours } = sheet;
  const body = new Uint32Array(w * h);
  const over = new Uint32Array(w * h);
  const left = (w - fw) / 2;
  const draw = (a, on, under, only) => drawArm(a, on, under, colours, only);
  for (const a of arms) if (a.behind) draw(a, body, null);
  // the legs stay put and the rest moves over them. going down, the rows at its hips go under the ones
  // above, and going up they're drawn again to fill the gap
  const alone = new Uint32Array(w * h);
  for (let y = feet - fh - 3; y < feet; y++) {
    const up = feet - 1 - y;
    const hips = POSE.hips + bob;
    const from = up <= hips ? up : Math.max(hips, up + lean.y);
    if (from >= fh) continue;
    const dx = leant({ x: lean.x, y: 0 }, up - bob).x;
    for (let x = 0; x < fw; x++) {
      const colour = px[((row + 1) * fh - 1 - from) * sheet.img.width + frame * fw + x];
      if (colour) body[y * w + left + x + dx] = alone[y * w + left + x + dx] = colour;
    }
  }
  for (const a of arms) {
    if (a.behind) continue;
    draw(a, body, alone);
    // a bow pointed at you is in front of the paw that's round it
    if (!a.hanging && !a.under) draw(a, over, alone, a.pawOver);
  }
  // the head's over any arm in front of the chest, so none's ever drawn across the face, but not over a paw
  // held up by the chin. one held higher is reaching out past the head, behind it
  const chin = feet - POSE.chin - bob + lean.y;
  const nearPaw = (x, y) => arms.some((a) => !a.behind && a.hand.y > -POSE.chin - bob + 2 && Math.hypot(x + 0.5 - a.hand.x - w / 2, y + 0.5 - a.hand.y - feet) < a.hand.r + 1);
  for (let i = 0; i < chin * w; i++) {
    if (!alone[i] || row === 3 || nearPaw(i % w, Math.floor(i / w))) continue;
    body[i] = alone[i];
    over[i] = 0;
  }
  return { body: poseCanvas(body, w, h), over: poseCanvas(over, w, h) };
}

function poseCanvas(px, w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(px.buffer), w, h), 0, 0);
  return canvas;
}

// an arm (posedPicture()) onto px `on`, joined onto the body (under, its px, or null for one behind it).
// pawOnly leaves out the rest of it, and apart keeps the line along under it where it joins
function drawArm({ shoulder, hand, elbow, joint, inward, dark, hanging, apart }, on, under, { skin, shading, outline }, pawOnly = false) {
  const { w, h, feet, bone } = POSE;
  const [sx, sy, hx, hy] = [shoulder.x + w / 2, shoulder.y + feet, hand.x + w / 2, hand.y + feet];
  const long = Math.hypot(hx - sx, hy - sy) || 0.01;
  const [ux, uy] = [(hx - sx) / long, (hy - sy) / long];
  // bent whichever way puts the elbow nearer where it should go. a paw right by its shoulder would fold it
  // out into a point, so it bends less then, and one hanging is nearly straight
  const half = Math.min(bone, long / 2 + 1.4);
  const bend = Math.sqrt(Math.max(0, half ** 2 - (long / 2) ** 2)) * (hanging ? 0.35 : 1);
  const side = ux * elbow.y - uy * elbow.x >= 0 ? 1 : -1;
  let ex = (sx + hx) / 2 - uy * bend * side;
  let ey = (sy + hy) / 2 + ux * bend * side;
  // or held where joint says, as much as its t
  if (joint) [ex, ey] = [lerp(ex, joint.x + w / 2, joint.t), lerp(ey, joint.y + feet, joint.t)];
  // thinner the further it's stretched
  const thin = constrain((long - bone * 2) / 12, 0, 0.35);
  // how far px x, y is inside the arm, or the paw
  const along = (x, y, ax, ay, bx, by, ra, rb) => {
    const [dx, dy] = [bx - ax, by - ay];
    const t = constrain(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return ra + (rb - ra) * t - thin - Math.hypot(x - ax - dx * t, y - ay - dy * t);
  };
  const inPaw = (x, y) => hand.r - Math.hypot(x - hx, y - hy);
  const inside = (x, y) => Math.max(along(x, y, sx, sy, ex, ey, POSE.shoulder, POSE.elbow), along(x, y, ex, ey, hx, hy, POSE.elbow, POSE.wrist), inPaw(x, y)) >= 0;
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
      if (pawOnly && inPaw(x + 0.5, y + 0.5) < -1) continue;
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
function drawPose(canvas, x, bottom, { sx = 1, sy = 1 } = {}) {
  const k = ART_SCALE;
  const box = snapBox(Math.round(x) - (POSE.w / 2) * k * sx, Math.round(bottom) - POSE.feet * k * sy, POSE.w * k * sx, POSE.h * k * sy);
  const ctx = drawingContext;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, box.x, box.y, box.w, box.h);
  ctx.imageSmoothingEnabled = smooth;
  return true;
}
