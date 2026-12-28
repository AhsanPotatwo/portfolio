// how a two handed weapon that can be held back (charged in weapons.js) is swung: like a baseball bat, from photos
// of batters. swings.js asks here instead of using its own sweep, and poses.js for the body and arms
//
//   stance   feet apart and side on to whoever they're facing, so their chest is turned away and only their head
//            looks at them. hands together by the back shoulder, elbows bent, the bat up behind their head
//   coil     held back, the hands go further back and the bat tips over, waggling till it's charged
//   drop     the hands come through in front of the chest first, the bat falling level behind them
//   hit      arms out straight, the bat level, the chest coming round to face what it hits
//   wrap     it carries on round over their front shoulder, and stays there a moment
//   back     over their head to the stance, for the next one
//
// every swing goes the same way round, the way a batter's does: right handed, or left handed facing left, so
// their chest is always towards you side on. swept() (weapons.js) goes by off, so hits land as the bat gets there

const BATTING = {
  // degrees round from the aim it starts and ends, past half way either side
  from: -150,
  to: 165,
  // how many swingTimes the whole way round takes, and how slowly it gets going (1 is flat out)
  time: 1.9,
  heave: 1.3,
  // seconds it takes to bring back, done this long before the next swing can start
  back: 0.13,
  ready: 0.08,
  // held back: degrees and times a second it waggles, and art px and degrees further back fully charged
  waggle: 5,
  waggles: 2.2,
  coil: 1.5,
  tip: 10,
  // degrees round it's come out of the stance by, and starts wrapping round from. the chest turns at chest
  loose: -75,
  wraps: 60,
  chest: [-60, 80],
  // where the paws are along the handle, bottom and top, art px, and the furthest a paw gets from its shoulder: as
  // long as their own arms, so they never stretch
  grips: [1.5, 6],
  arm: 9.5,
  // art px lower their arms start than usual, so there's some chest between them and their chin
  shoulder: 1.5,
  // how much shorter it looks pointing straight at you, so it's level at chest height and not down at the ground
  level: 0.45,
  // art px they lean at whoever it is in the stance, hitting and wrapped, and how far their knees bend
  lean: [-1, 2, 1],
  crouch: 1,
};

// each way they can be seen. facing left is the side one flipped. hands are the bottom of the handle, art px from their
// middle, and turn the way the bat points on the screen, degrees clockwise from the right. long is how much of its
// length shows. chest is which row of the armless sheet their body is (0 front, 1 left, 2 right, 3 back) in the stance,
// hitting and wrapped, over the same half way back to the stance, and top which shoulder (0 or 1) the top paw is on in each
const BATTING_VIEWS = {
  side: {
    chest: [0, 2, 2], over: 0, top: [0, 0, 0],
    stance: { hand: [-6, 3.5], turn: -118, long: 0.92 },
    drop: [-3, 0.5], hit: [7, 1.5], through: [7, 1],
    wrap: { hand: [6, 1], turn: 182, long: 0.85, behind: true },
  },
  front: {
    chest: [1, 0, 2], over: 0, top: [1, 0, 0],
    stance: { hand: [-7, 4], turn: -108, long: 0.9 },
    drop: [-5, 1], hit: [0, 1], through: [5, 2],
    wrap: { hand: [6, 3], turn: -62, long: 0.85, behind: true },
  },
  back: {
    chest: [2, 3, 3], over: 3, top: [0, 0, 0],
    stance: { hand: [7, 4], turn: -72, long: 0.85 },
    drop: [5, 1], hit: [0, -3], through: [-5, -1],
    wrap: { hand: [-8, -5], turn: 33, long: 0.8, behind: false },
  },
};

// is swing s one of these?
function batted(s) {
  return s instanceof MeleeSwing && !(s instanceof Jab || s instanceof Slam) && s.item?.hands === 2 && !!s.weapon.charged;
}

// is it swung to the right of whoever's swinging it, true, or the left? facing left they're left handed
function battedBackhand(owner) {
  return !(owner.facing.x < 0);
}

// sweepPose() of one (swings.js), as if it was level all the way round
function batSweep(s, length) {
  const { weapon, time } = s;
  const t = constrain(time / (weapon.swingTime * BATTING.time), 0, 1);
  const off = swingWay(s) * radians(lerp(BATTING.from, BATTING.to, easeOut(t ** BATTING.heave)));
  const aim = toFloor(s.angle);
  const stretch = constrain(weapon.reach - length - SWING.hold, 0, SWING.stretch);
  const out = Math.sin(Math.PI * constrain(time / weapon.swingTime, 0, 1));
  return { off, angle: aim + off, hand: aim + off * SWING.wrist, hold: SWING.hold + stretch * out };
}

// where swing s's bat and body are, with its bat length px long: hand (the end of its handle, art px from their
// middle, not rounded), along and grips like weaponAt()'s, behind, chest (the row of the armless sheet), top (the
// shoulder the top paw's on) and lean (art px). pose is its heldPose() so far, kept out of walls
function battingAt(s, length, pose) {
  const { owner, weapon, time } = s;
  const { x: fx, y: fy } = owner.facing;
  const view = BATTING_VIEWS[fx ? 'side' : fy < 0 ? 'back' : 'front'];
  const flip = fx < 0 ? -1 : 1;
  const long = length / ART_SCALE;
  const off = (swingWay(s) * pose.off * 180) / Math.PI;
  const aim = { x: Math.cos(s.angle), y: Math.sin(s.angle) * SWING.flat };
  const at = (p) => ({ x: p[0] * flip, y: p[1] });
  const between = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
  const turned = (deg) => (flip < 0 ? Math.PI - radians(deg) : radians(deg));
  const towards = (from, to, t) => from + angleDifference(to, from) * t;

  // the stance, and how far it's coiled back out of it
  const coil = s.windingUp || s.charging ? (s.charging && s.charge > 0 ? 0.4 + 0.6 * s.power : 0.4 * easeOut(1 + time / weapon.windup)) : 0.4 + 0.6 * s.power;
  const waggle = s.charging ? Math.sin(s.charge * BATTING.waggles * TWO_PI) * BATTING.waggle * (1 - s.power) : 0;
  const stance = (coil) => ({
    hand: between(at(view.stance.hand), { x: view.stance.hand[0] * flip - aim.x * BATTING.coil, y: view.stance.hand[1] - aim.y * BATTING.coil }, coil),
    angle: turned(view.stance.turn - (fx || fy > 0 ? 1 : -1) * BATTING.tip * coil + waggle),
    long: view.stance.long,
  });
  const wrap = { hand: at(view.wrap.hand), angle: turned(view.wrap.turn), long: view.wrap.long };

  let now;
  let part;
  let behind = pose.behind;
  let lean;
  // the way back to the stance, once it's all the way round
  const back = s.windingUp ? 1 : easeInOut(constrain((time - (weapon.cooldown - BATTING.ready - BATTING.back)) / BATTING.back, 0, 1));
  if (s.windingUp) {
    now = stance(coil);
    part = 0;
    behind = false;
    lean = BATTING.lean[0] * (0.5 + coil);
  } else if (back > 0) {
    const to = stance(0);
    now = { hand: between(wrap.hand, to.hand, back), angle: towards(wrap.angle, to.angle, back), long: lerp(wrap.long, to.long, back) };
    // down past their chin
    now.hand.y += 3 * Math.sin(Math.PI * back);
    part = back < 0.2 ? 2 : back < 0.7 ? 3 : 0;
    // behind their head till it's past it, never across their face
    behind = back < 0.9 && view.wrap.behind;
    lean = lerp(BATTING.lean[2], BATTING.lean[0] * 0.5, back);
  } else {
    // level, the way it's pointing on the floor
    const flat = seen(s, pose.angle);
    const level = { x: flat.x * pose.flat, y: flat.y * pose.flat * (flat.y > 0 ? lerp(1, BATTING.level, Math.sin(pose.angle) ** 2) : 1) - tippedUp(pose.flat) };
    const hands = [[BATTING.from, stance(coil).hand], [-90, at(view.drop)], [0, at(view.hit)], [BATTING.wraps, at(view.through)], [BATTING.to, wrap.hand]];
    const n = Math.max(1, hands.findIndex(([deg]) => off <= deg));
    const hand = between(hands[n - 1][1], hands[n][1], (off - hands[n - 1][0]) / (hands[n][0] - hands[n - 1][0]));
    // up and down with the aim, side on, and pulled in from a wall
    const out = Math.max(0, Math.cos(radians(off)));
    if (fx) hand.y += Math.sin(s.angle) * 3 * out;
    const tucked = (swingPose(s, length).hold - pose.hold) / ART_SCALE;
    hand.x -= aim.x * tucked * out;
    hand.y -= aim.y * tucked * out;
    now = { hand, angle: Math.atan2(level.y, level.x), long: Math.max(0.42, Math.hypot(level.x, level.y)) };
    const from = stance(coil);
    const raised = easeInOut(constrain((BATTING.loose - off) / (BATTING.loose - BATTING.from), 0, 1));
    const round = easeInOut(constrain((off - BATTING.wraps) / (BATTING.to - BATTING.wraps), 0, 1));
    const [end, t] = raised > 0 ? [from, raised] : [wrap, round];
    now.angle = towards(now.angle, end.angle, t);
    now.long = lerp(now.long, end.long, t);
    part = off < BATTING.chest[0] ? 0 : off < BATTING.chest[1] ? 1 : 2;
    if (raised > 0) behind = false;
    else if (round > 0.5) behind = view.wrap.behind;
    lean = off < 0 ? lerp(BATTING.lean[0], BATTING.lean[1], easeInOut(1 - off / BATTING.from)) : lerp(BATTING.lean[1], BATTING.lean[2], off / BATTING.to);
  }
  const chest = [...view.chest, view.over][part];
  const along = { x: Math.cos(now.angle) * now.long, y: Math.sin(now.angle) * now.long };
  // over their shoulder it's stood up straighter next to a wall
  if (part !== 1) {
    const room = (roomAt(s, along.x < 0 ? Math.PI : 0) - ROOM.bladeGap) / ART_SCALE;
    const most = Math.max(0, (room - Math.abs(now.hand.x)) / long);
    if (Math.abs(along.x) > most) {
      along.x = Math.sign(along.x) * most;
      along.y = -Math.sqrt(Math.max(0, now.long ** 2 - most ** 2));
    }
  }
  const top = flip < 0 && chest === 0 ? 1 - (view.top[part] ?? 0) : view.top[part];
  const shift = { x: aim.x * lean, y: aim.y * lean + (part === 1 ? 0 : BATTING.crouch) };
  const grips = top ? BATTING.grips : [BATTING.grips[1], BATTING.grips[0]];
  return { ...now, along, grips, behind, chest: flip < 0 && chest ? 3 - chest : chest, lean: shift };
}

// that brought in to where its owner's arms get to, part being their armless sheet's (poses.js)
function battingInReach(bat, part) {
  const hand = { ...bat.hand };
  const shoulders = part.shoulders[bat.chest];
  const top = PLAYER.height / 2 / ART_SCALE - part.shoulderHeight + BATTING.shoulder;
  // out of sight in front of them
  for (let i = 0; bat.chest !== 3 && i < 8; i++) {
    for (const [n, d] of bat.grips.entries()) {
      const x = hand.x + bat.along.x * d - shoulders[n];
      const y = hand.y + bat.along.y * d - top;
      const over = 1 - BATTING.arm / Math.max(BATTING.arm, Math.hypot(x, y));
      hand.x -= x * over;
      hand.y -= y * over;
    }
  }
  return { x: hand.x + bat.lean.x, y: hand.y + bat.lean.y };
}
