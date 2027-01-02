// ================================ how enemies fight ================================
//
// what an enemy does once it's after you and near enough to fight (fight()), and what it gets up to when it
// isn't (whereNext()): looking for you, checking out a noise, or pottering about at home. getting to you round
// walls is pathfinding.js, whose huntAlongPath() runs all of this, and noticing you is "senses" in enemies.js.
//
// ---------- styles ----------
//
// everyone fights in one of the STYLES below, picked by the weapon in its hands (styleFor()), so giving a grunt
// a spear in the editor makes it fight like a spearman. an ai can also force one (ENEMY_AIS in enemies.js).
//   brawler   claws and anything plain: circles, comes in for a swing or two, steps back out
//   duelist   a sword: strafes just out of your reach, does its combo, rolls away from yours and out of trouble
//   lancer    a spear: keeps you at the end of its point, gives ground when you come in, jabs you as you do
//   crusher   an axe or anything heavy: walks you down and swings where you're about to be. never dodges, but
//             learns: roll through its swing and it holds the next one back a moment and follows it up. keep away
//             from it for long and it charges
//   swarmer   the sqwomp: comes in for a bite and scatters, braver the more of them there are
//   archer    a bow: keeps its distance, leads its shots, moves after each one, and rolls off if you get close
//   gunner    a gun: the same from nearer, in bursts, always on the move
//   lobber    throws things (junk.js): slow, stays well back and stands still to throw. close up it can only back away,
//             still throwing over your head
//   coward    runs to fetch the nearest friends that haven't noticed you, and only fights when it's cornered
//
// ---------- turns ----------
//
// a crowd all swinging at once is unfair and looks like a scrum, so they take turns (turnFree()): only TURNS of
// them attack someone at a time, and the rest circle round to a side nobody's on. a turn is a few blows (blows),
// then a breather (rest). openings cut the wait short (isOpen()): missing a swing, drawing a bow, being out of
// breath or turning your back on them. nothing's kept about turns but each one's own mind.turn
//
// ---------- walking ----------
//
// close up they don't follow routes, they pick whichever of the 8 ways a player could walk is nearest to where
// they want to go and has safe floor (steer()). so a fight never pushes them into lava or a wall.
//
// skill (enemies.js, 0 to 1) is how well any of them does it: how far ahead they aim, how often they dodge and
// how long they wait between goes. it's the one to change to make an enemy easier or harder

// distances in px, times in seconds. [least, most] are picked between at random each time
//   engage     how near you have to be for it to stop following its route and fight, in tiles (melee)
//   ring       how far outside its own reach (or yours, if that's longer) it waits for its turn
//   strafe     how much of its waiting is going round you, 0 to 1. pace is how fast, 1 is its walking speed
//   rush       the same for coming in to attack
//   stalk      how fast it keeps coming while it winds up, so it starts from further out than it can reach
//   blows      attacks a turn. rest: between turns. back: how long it backs off after one
//   dodge      how likely it is to dodge something it's seen coming, times its skill. it needs the breath to roll
//   rollIn     how likely it is to start its turn by rolling at you
//   keep       it gives ground when you're inside this much of its reach
//   charge     seconds of not getting to you before it runs at you
//   cost       how much of a turn it takes up (TURNS)
//   near, far  shooters only: it stays between these much of its weapon's reach away
const STYLES = {
  brawler: { engage: 7, ring: 40, strafe: 0.7, pace: 0.7, rush: 1.05, stalk: 1.3, blows: [1, 2], rest: [0.4, 1], back: [0.2, 0.5], dodge: 0.2, cost: 1 },
  duelist: { engage: 7, ring: 26, strafe: 1, pace: 0.9, rush: 1.15, stalk: 1.2, blows: [2, 3], rest: [0.25, 0.7], back: [0.25, 0.5], dodge: 0.8, rollIn: 0.35, cost: 1 },
  lancer: { engage: 7, ring: 14, strafe: 0.6, pace: 0.8, rush: 1, stalk: 0.4, blows: [1, 2], rest: [0.3, 0.7], back: [0.2, 0.4], dodge: 0.4, keep: 0.6, cost: 1 },
  crusher: { engage: 7, ring: 24, strafe: 0.3, pace: 0.75, rush: 1.15, stalk: 0.9, blows: [1, 2], rest: [0.4, 0.9], back: [0, 0], dodge: 0, charge: 1.6, cost: 1 },
  swarmer: { engage: 7, ring: 60, strafe: 1, pace: 1, rush: 1.3, stalk: 1.3, blows: [1, 1], rest: [0.3, 1.1], back: [0.35, 0.7], dodge: 0.15, cost: 0.5 },
  crawler: { engage: 7, ring: 6, strafe: 0.1, pace: 0.9, rush: 1.3, stalk: 0.4, blows: [1, 1], rest: [0.3, 0.9], back: [0, 0], dodge: 0, cost: 1 },
  archer: { near: 0.4, far: 0.8, strafe: 0.8, pace: 0.8, blows: [1, 2], rest: [0.2, 0.6], dodge: 0.6, cost: 1 },
  gunner: { near: 0.35, far: 0.75, strafe: 1, pace: 0.9, blows: [2, 4], rest: [0.5, 1.1], dodge: 0.5, cost: 1 },
  lobber: { near: 0.5, far: 0.8, strafe: 0.35, pace: 0.7, blows: [1, 1], rest: [0.6, 1.5], dodge: 0, cost: 1 },
  coward: { engage: 7, ring: 170, strafe: 0.4, pace: 1, rush: 1, stalk: 0.8, blows: [1, 1], rest: [1, 2], back: [0.5, 1], dodge: 0.4, cost: 1, flees: true },
};

// how many can attack someone at a time, close up and shooting, by their style's cost. and seconds a turn lasts
// if it can't land anything
const TURNS = { melee: 2, ranged: 2, time: 2.6 };

// steer(): how near friends get before they spread out, px, how far ahead it checks the floor, and how much
// it'd rather carry on the way it's going, so it doesn't jitter between two
const STEER = { apart: 46, ahead: 14, keepGoing: 0.18 };
const CHARGE_PACE = 1.7;

// what it does with nobody to fight. look: seconds between looking somewhere else. stroll: how likely it is to
// wander off each time, and how many tiles from home. the paces are out of its walking speed. a search checks a spot
// every wait seconds, up to `around` tiles from where it last knew you were
const CALM = { look: [1.4, 4], stroll: 0.3, strollTiles: 2, strollPace: 0.45, homePace: 0.8, curiousPace: 0.7, searchPace: 0.85, wait: [0.4, 1], around: 5 };

const WAYS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([x, y]) => ({ x, y, angle: Math.atan2(y, x) }));

const pick = ([least, most]) => randomBetween(least, most); // utils.js

// everything it's keeping in mind, on enemy.mind:
//   side      which way round it's strafing, 1 or -1, for sideFor more seconds
//   turn      it's its turn to attack, for turnLeft more seconds and `blows` more attacks. rest is until it can
//             ask for another, back is how much longer it's backing off
//   lead      how far ahead of you it's aiming, 1 is exactly where you'll be. new each blow
//   fooled    how many of its attacks you've rolled through lately (Enemy.stumbles()), and wait, how much longer
//             it's holding the next one back for it
//   away      seconds it's been wanting to get at you and couldn't, for charging
//   judged    the swing or arrow it's already decided whether to dodge, and wary, seconds till it thinks about
//             dodging again
//   roll      { x, y, strike } the way it's rolling, and whether to come out of it swinging
//   way       the last way it walked (steer())
//   move      which of its moves (enemies.js) it's doing this turn, null for its weapon. last is the one before, and
//             done the ones it's ever done (pickMove())
//   look, gaze, stroll, search   for whereNext()
function mindOf(enemy) {
  return enemy.mind ??= { style: null, side: Math.random() < 0.5 ? 1 : -1, sideFor: 0, turn: false, turnLeft: 0, blows: 0, rest: randomBetween(0, 0.4), back: 0, lead: 1, fooled: 0, wait: 0, away: 0, judged: null, wary: 0, roll: null, way: null, move: null, last: undefined, done: new Set(), cooldown: 0, wasHurt: false, look: 0, gaze: enemy.aimAngle, stroll: null, search: null, friend: null };
}

// the style that suits a weapon (weapons.js), a STYLES name
function styleFor(weapon) {
  if (isRanged(weapon)) return { shoot: 'archer', throw: 'lobber' }[weapon.attack] ?? 'gunner';
  if (weapon?.attack === 'jab') return 'lancer';
  if (weapon?.poise > 0) return 'crusher';
  return weapon?.combo ? 'duelist' : 'brawler';
}

// ---------- fighting ----------

// the controls for fighting player, or null when it should follow a route to them instead: too far, no safe
// floor between them, or no clear shot. style is a STYLES name, or null for its weapon's
function fight(enemy, world, dt, player, style) {
  const weapon = enemy.currentWeapon();
  const mind = mindOf(enemy);
  if (!weapon) return null;
  mind.style = style ?? styleFor(weapon);
  // a shooting coward still runs, and a brawler that's been given a bow shoots it
  const s = STYLES[mind.style].flees || isRanged(weapon) === (STYLES[mind.style].near !== undefined) ? STYLES[mind.style] : STYLES[styleFor(weapon)];
  const to = { x: player.x - enemy.x, y: player.y - enemy.y };
  const distance = Math.hypot(to.x, to.y) || 1;
  const near = { to: { x: to.x / distance, y: to.y / distance }, distance };
  thinkAhead(enemy, world, dt, player, s, near);

  if (enemy.roll) return { move: mind.roll ?? STAND_STILL.move, aim: { x: player.x, y: player.y }, attack: Boolean(mind.roll?.strike) };
  mind.roll = null;
  if (s.flees && fetchHelp(enemy, world, player, distance)) return null;

  const ranged = isRanged(weapon);
  if (ranged ? !canAttack(enemy, world, player) : distance > s.engage * TILE || !openFloor(world.map, enemy, player)) {
    mind.turn = false;
    enemy.stopDrawing();
    return null;
  }
  const dodge = evade(enemy, world, player, s, near);
  if (dodge) {
    mind.roll = dodge;
    return { move: dodge, aim: { x: player.x, y: player.y }, attack: false, roll: true };
  }
  return ranged ? shootOut(enemy, world, dt, player, weapon, s, near) : scrap(enemy, world, dt, player, enemy.currentWeapon(), s, near);
}

// the timers, whose turn it is, and which way round to go
function thinkAhead(enemy, world, dt, player, s, near) {
  const mind = enemy.mind;
  const skill = enemy.type.skill;
  // it's just attacked if its cooldown's gone up
  if (enemy.attackCooldown > mind.cooldown) {
    mind.blows--;
    mind.lead = randomBetween(skill * 0.5, Math.min(1.15, skill * 1.5));
    mind.wait = mind.fooled > 0 ? randomBetween(0.1, 0.4) : 0;
    mind.away = 0;
    // a long combo gets to finish
    if (enemy.type.moves) mind.turnLeft = TURNS.time;
    mind.last = mind.move;
    mind.done.add(mind.move);
  }
  mind.cooldown = enemy.attackCooldown;
  for (const timer of ['back', 'wary', 'sideFor']) mind[timer] = Math.max(0, mind[timer] - dt);
  // braver with friends about, and quicker with an opening or when you're nearly beaten
  const friends = s === STYLES.swarmer ? world.enemies.filter((ally) => ally !== enemy && ally.chasing === player && !ally.dead).length : 3;
  const eager = (0.5 + skill) * (isOpen(player, enemy, near) ? 3 : 1) * (player.health < player.maxHealth * 0.3 ? 1.4 : 1) * Math.min(1.5, 0.55 + friends * 0.15);
  mind.rest -= dt * eager;
  if (mind.turn) {
    mind.turnLeft -= dt;
    if (!enemy.swing && enemy.charge === null && (mind.blows <= 0 || mind.turnLeft <= 0)) endTurn(enemy, s, mind.blows <= 0);
  } else if (mind.rest <= 0 && turnFree(enemy, world, player, s, near.distance)) {
    takeTurn(enemy, s, near.distance);
  }
  if (mind.sideFor === 0) {
    mind.side = freeSide(enemy, world, player) ?? (Math.random() < 0.6 ? mind.side : -mind.side);
    mind.sideFor = randomBetween(0.7, 2);
  }
}

function takeTurn(enemy, s, distance) {
  const mind = enemy.mind;
  mind.turn = true;
  mind.turnLeft = TURNS.time;
  // rolled through last time, so it follows this one up
  mind.blows = Math.round(pick(s.blows)) + (mind.fooled > 0 ? 1 : 0);
  mind.back = 0;
  pickMove(enemy, distance);
}

// what one with moves (enemies.js) does this turn: any that suits how far off you are, or its weapon if you're near,
// but never the same twice running, so there's no one rhythm to learn. one it's only now hurt enough for comes first,
// so you see it change. a turn's all of that one's combo
function pickMove(enemy, distance) {
  const mind = enemy.mind;
  const { moves, weapon } = enemy.type;
  if (!moves || enemy.holds !== undefined) return;
  const ready = moves.filter((m) => m !== mind.last && distance >= m.from && distance <= m.to && enemy.health <= m.below * enemy.maxHealth);
  const fresh = ready.find((m) => m.below < 1 && !mind.done.has(m));
  if (mind.last !== null && distance < weapon.reach + 40) ready.push(null);
  mind.move = fresh ?? ready[Math.floor(Math.random() * ready.length)] ?? null;
  mind.blows = (mind.move?.weapon ?? weapon).combo?.length ?? 1;
}

function endTurn(enemy, s, landed) {
  const mind = enemy.mind;
  mind.turn = false;
  // one that's down to its last moves doesn't hang about
  const angry = enemy.type.moves?.some((m) => m.below < 1 && enemy.health <= m.below * enemy.maxHealth);
  mind.rest = landed ? pick(s.rest) * (angry ? 0.5 : 1) : 0.3;
  mind.back = landed && s.back ? pick(s.back) : 0;
  mind.fooled = Math.max(0, mind.fooled - 1);
}

// is there room for it to attack player now (TURNS)? whoever's nearest and ready goes first, so one at the back
// of a corridor doesn't take the turn of the one in front
function turnFree(enemy, world, player, s, distance) {
  const ranged = isRanged(enemy.currentWeapon());
  let taken = s.cost;
  for (const ally of world.enemies) {
    if (ally === enemy || ally.dead || ally.chasing !== player || !ally.mind?.style || isRanged(ally.currentWeapon()) !== ranged) continue;
    if (ally.mind.turn) taken += STYLES[ally.mind.style].cost;
    else if (!ranged && ally.mind.rest <= 0 && Math.hypot(ally.x - player.x, ally.y - player.y) < distance - 24) return false;
  }
  return taken <= TURNS[ranged ? 'ranged' : 'melee'];
}

// the way round player that leads away from the friend that's nearest it that way, or null if nobody is
function freeSide(enemy, world, player) {
  const mine = Math.atan2(enemy.y - player.y, enemy.x - player.x);
  let nearest = Math.PI / 2;
  let side = null;
  for (const ally of world.enemies) {
    if (ally === enemy || ally.dead || ally.chasing !== player) continue;
    const off = angleDifference(Math.atan2(ally.y - player.y, ally.x - player.x), mine); // utils.js
    if (Math.abs(off) >= nearest) continue;
    nearest = Math.abs(off);
    side = off > 0 ? 1 : -1;
  }
  return side;
}

// has player left themselves open to it?
function isOpen(player, enemy, near) {
  const facing = Math.cos(player.aimAngle) * -near.to.x + Math.sin(player.aimAngle) * -near.to.y;
  return player.stagger > 0 || player.winded > 0 || player.charge !== null || player.swing?.charging || (player.attackCooldown > 0.25 && !isRanged(player.currentWeapon())) || facing < -0.35;
}

// close up with a melee weapon: circling, coming in, attacking and getting out again
function scrap(enemy, world, dt, player, weapon, s, near) {
  const mind = enemy.mind;
  const { to, distance } = near;
  const next = nextBlow(enemy, weapon);
  const target = ahead(player, next.landsIn * mind.lead);
  const gap = bodyGap(enemy, target, weapon.attack !== 'jab' && next.hit.attack !== 'jab');
  // most of the way out its shockwave gets, too
  const furthest = Math.max(next.hit.reach, (next.hit.reach - next.hit.impact + next.hit.shock) * 0.85);
  const reach = furthest * 0.92 + (next.hit.lunge / COMBAT.pushFade) * 0.6;
  // as far as it'll have come by the time it lands
  const inReach = gap < reach + enemy.speed * s.stalk * next.hit.windup * 0.8;
  const theirs = player.currentWeapon();
  const theirReach = theirs && !isRanged(theirs) ? theirs.reach : 0;

  // you're coming at it, so it doesn't stand there waiting for its turn. a spear's always ready for you
  if (!mind.turn && !s.flees && enemy.attackCooldown === 0 && inReach && closing(player, near) > 60 && (s.keep || mind.rest < 0.6)) takeTurn(enemy, s, distance);
  // or it's cornered
  if (s.flees && distance < 60 && !mind.turn && mind.rest < 0.5) takeTurn(enemy, s, distance);

  // the way it's going, at what pace: towards (out from you is below 0) and round
  let towards = 0;
  let round = 0;
  let pace = s.pace;
  let attack = false;
  if (enemy.swing) {
    // coming in as it winds up, but not on top of you
    towards = gap > reach * 0.5 ? 1 : 0;
    // (crouched to jump, it stays put)
    pace = enemy.swing.windingUp && !(enemy.swing instanceof Leap) ? s.stalk : 0;
    attack = mind.turn && mind.blows > 0 && inReach && enemy.attackCooldown < 0.1;
  } else if (mind.turn) {
    if (inReach) mind.wait -= dt;
    else mind.away += dt;
    attack = inReach && mind.wait <= 0 && enemy.attackCooldown === 0;
    // you've got out of the way of what it was going to do, so it does something about that instead
    if (!inReach && mind.away > 0.3 && enemy.attackCooldown === 0) pickMove(enemy, distance);
    towards = gap > reach * 0.75 ? 1 : s.keep && gap < reach * s.keep ? -1 : 0;
    round = inReach ? 0.5 : s.strafe * 0.5;
    pace = s.charge && mind.away > s.charge ? CHARGE_PACE : s.rush;
    // weaving in on someone who's shooting
    if (isRanged(theirs) && distance > 90) round = Math.sin((mind.turnLeft + mind.side) * 7) * 0.9;
    // or rolling at them
    if (s.rollIn && distance > 120 && distance < 240 && mind.away < 0.1 && canDodge(enemy) && Math.random() < s.rollIn * enemy.type.skill * dt * 20) {
      const way = steer(enemy, world, to.x, to.y, 1, ROLL.distance);
      if (way.x || way.y) {
        mind.roll = { ...way, strike: true };
        return { move: way, aim: target, attack: false, roll: true };
      }
    }
  } else if (mind.back > 0) {
    towards = -1;
    round = 0.6;
    pace = 1;
  } else {
    // waiting its turn, just out of your reach
    const nerve = enemy.health < enemy.maxHealth * 0.3 ? 30 : 0;
    const off = distance - (Math.max(next.hit.reach, theirReach) + s.ring + nerve);
    towards = Math.max(-1, Math.min(1, off / 40));
    round = s.strafe * (1 - Math.abs(towards) * 0.6);
    pace = Math.abs(towards) > 0.8 ? 1 : s.pace;
    if (Math.abs(off) < 12 && s.strafe < 0.5 && mind.sideFor < 0.5) round = 0;
    // someone it can't get to is worth running at, for the ones that charge
    if (s.charge && off > 40) mind.away += dt;
  }
  attack &&= safeBlow(enemy, world.map, target, s.stalk);
  return { move: goRound(enemy, world, near, towards, round, pace), aim: { x: target.x, y: target.y }, attack };
}

// with something that shoots: keeping its distance, leading its shots, and moving between them
function shootOut(enemy, world, dt, player, weapon, s, near) {
  const mind = enemy.mind;
  const { distance } = near;
  const least = weapon.reach * (s.near ?? 0.6);
  const most = weapon.reach * (s.far ?? 0.9);
  const target = ahead(player, (distance / Math.max(weapon.arrowSpeed, 1)) * mind.lead);

  const rushed = distance < least * 0.6;
  let towards = distance < least ? -1 : distance > most ? 1 : 0;
  // backing off all the time gets it nowhere, so when it's ready to shoot it stands its ground
  if (rushed && mind.turn && enemy.attackCooldown === 0) towards = -0.4;
  const round = towards < 0 ? 0.7 : s.strafe;
  const controls = {
    move: goRound(enemy, world, near, towards, round, towards < 0 ? 1 : s.pace),
    aim: target,
    attack: mind.turn && mind.blows > 0 && enemy.attackCooldown === 0,
  };
  // holds a full draw a moment, or lets go early if you're nearly on it
  if (chargesUp(weapon)) {
    const drawn = enemy.charge ?? 0;
    const full = weapon.chargeTime + (1 - enemy.type.skill) * 0.4;
    controls.charge = (enemy.charge !== null || controls.attack) && drawn < (rushed ? full * 0.5 : full);
  }
  return controls;
}

// its next attack (Character.attack()), and how long till it lands: { hit, landsIn }
function nextBlow(enemy, weapon) {
  const step = enemy.comboLeft > 0 && enemy.comboWeapon === weapon ? enemy.comboStep : 0;
  const hit = wieldedHit(comboHit(weapon, step), enemy.settings, step > 0); // weapons.js
  return { hit, landsIn: hit.windup + hit.swingTime * ({ jab: JAB.extend * 0.6, slam: SLAM.drop, leap: SLAM.drop }[hit.attack] ?? 0.4) };
}

// a copy of player where they'll be in `seconds` if they keep walking
function ahead(player, seconds) {
  const moving = player.roll ? 0 : seconds;
  return Object.assign(Object.create(player), { x: player.x + player.velocity.x * moving, y: player.y + player.velocity.y * moving });
}

// px from its middle to the nearest bit of target's body, the way swings and jabs measure it (reaches() in
// weapons.js). a swing's shorter up and down the screen
function bodyGap(from, target, swing) {
  const body = target.bodyBox();
  const x = Math.max(body.x, Math.min(from.x, body.x + body.w)) - from.x;
  const y = Math.max(body.y, Math.min(from.y, body.y + body.h)) - from.y;
  return Math.hypot(x, swing ? y / SWING.flat : y);
}

// px/s player's coming towards it
function closing(player, near) {
  return -(player.velocity.x * near.to.x + player.velocity.y * near.to.y);
}

// ---------- dodging ----------

function canDodge(enemy) {
  return enemy.type.rolls && enemy.speed > 0 && enemy.canRoll(enemy.stagger > 0) && enemy.frozen <= 0;
}

// the way to roll, { x, y }, if something's coming and it's quick enough to do something about it. it makes up its
// mind once for each swing and shot
function evade(enemy, world, player, s, near) {
  const mind = enemy.mind;
  const recovered = mind.wasHurt && enemy.stagger === 0;
  mind.wasHurt = enemy.stagger > 0;
  if (!s.dodge || !canDodge(enemy)) return null;
  const chance = s.dodge * enemy.type.skill;
  const tries = (thing, odds) => {
    if (thing && mind.judged === thing) return false;
    mind.judged = thing;
    return Math.random() < odds;
  };
  const sideways = (x, y, back) => {
    const way = steer(enemy, world, -y * mind.side + x * back, x * mind.side + y * back, 1, ROLL.distance);
    return way.x || way.y ? way : null;
  };

  // a shot that's going to hit it, once it's been in the air long enough to see
  for (const shot of world.arrows) {
    if (shot.owner !== player || shot.stuck !== null || shot.sinking) continue;
    const x = enemy.x - shot.x;
    const y = enemy.y + feetBelowCentre(enemy.settings) - shot.y;
    const along = x * Math.cos(shot.angle) + y * Math.sin(shot.angle);
    const wide = Math.abs(y * Math.cos(shot.angle) - x * Math.sin(shot.angle));
    if (along < 0 || along / shot.weapon.arrowSpeed > 0.28 || wide > enemy.w * 0.8 || shot.travelled < 60) continue;
    if (tries(shot, chance)) return sideways(Math.cos(shot.angle), Math.sin(shot.angle), 0);
  }
  const weapon = player.currentWeapon();
  if (!weapon || isRanged(weapon)) return null;
  const reachesIt = bodyGap(player, enemy, weapon.attack !== 'jab') < weapon.reach + 16;
  // a heavy swing winding up
  if (player.swing?.windingUp && reachesIt && tries(player.swing, chance)) return sideways(-near.to.x, -near.to.y, 0.6);
  // out of the way as soon as it can move again, before the next one
  if (recovered && reachesIt && Math.random() < chance) return sideways(-near.to.x, -near.to.y, 1);
  // you're in reach, ready and facing it, so something's coming
  const facing = Math.cos(player.aimAngle) * -near.to.x + Math.sin(player.aimAngle) * -near.to.y;
  if (mind.wary > 0 || mind.turn || !reachesIt || facing < 0.6 || player.attackCooldown > 0.1) return null;
  mind.wary = 0.7;
  return Math.random() < chance * 0.5 ? sideways(-near.to.x, -near.to.y, 0.8) : null;
}

// ---------- walking ----------

// walks towards (1) or away from (-1) who it's fighting, and round them on its side. turns round if it can't
function goRound(enemy, world, near, towards, round, pace) {
  const mind = enemy.mind;
  if (!towards && !round) return STAND_STILL.move;
  const x = near.to.x * towards - near.to.y * round * mind.side;
  const y = near.to.y * towards + near.to.x * round * mind.side;
  const move = steer(enemy, world, x, y, pace);
  // something's in the way, so go round the other way
  if (round && mind.sideFor > 0.1 && (move.x * x + move.y * y) / (Math.hypot(move.x, move.y) * Math.hypot(x, y) || 1) < 0.5) {
    mind.side *= -1;
    mind.sideFor = Math.max(mind.sideFor, 0.6);
  }
  return move;
}

// the way to walk (controls.move) that's nearest to x, y out of the 8 there are, keeping off friends, walls and
// anything that hurts more than what it's on. standing still if none are any use. pace is 1 for its full speed, and
// far how many px it's about to go without being able to stop (a roll)
function steer(enemy, world, x, y, pace, far = 0) {
  const mind = enemy.mind;
  for (const ally of world.enemies) {
    if (ally === enemy || ally.dead) continue;
    const dx = enemy.x - ally.x;
    const dy = enemy.y - ally.y;
    const d = Math.hypot(dx, dy);
    if (d >= STEER.apart || d === 0) continue;
    x += (dx / d) * (1 - d / STEER.apart) * 1.4;
    y += (dy / d) * (1 - d / STEER.apart) * 1.4;
  }
  if (pace <= 0 || Math.hypot(x, y) < 0.1) return STAND_STILL.move;
  const angle = Math.atan2(y, x);
  let best = null;
  let most = 0.05;
  for (const way of WAYS) {
    const score = Math.cos(way.angle - angle) + (way === mind.way ? STEER.keepGoing : 0);
    if (score <= most || !safeStep(enemy, world.map, way) || harmAhead(enemy, world.map, way.angle, far)) continue;
    best = way;
    most = score;
  }
  mind.way = best;
  return best ? { x: best.x * pace, y: best.y * pace } : STAND_STILL.move;
}

// is there floor for its feet a bit further that way, no worse to stand on than where it is?
function safeStep(enemy, map, way) {
  // going diagonally, not round the corner of anything either
  if (way.x && way.y && !(safeStep(enemy, map, { x: way.x, y: 0 }) && safeStep(enemy, map, { x: 0, y: way.y }))) return false;
  const feet = enemy.feetBox();
  const x = feet.x + way.x * STEER.ahead;
  const y = feet.y + way.y * STEER.ahead;
  const harm = tileHarm(enemy.tile); // pathfinding.js
  if (stepSides(map).some((rail) => boxesOverlap({ ...feet, x, y }, rail))) return false;
  for (const cy of [y + 1, y + feet.h - 1]) {
    for (const cx of [x + 1, x + feet.w / 2, x + feet.w - 1]) {
      const [col, row] = [map.colAt(cx), map.rowAt(cy)];
      if (map.isSolid(col, row) || tileHarm(map.footing(col, row)) > harm) return false;
    }
  }
  return true;
}

// can it swing at target without the lunge carrying it into something that hurts, or bouncing back off them? stalk is
// how fast it comes in as it winds up
function safeBlow(enemy, map, target, stalk = 0) {
  const { hit } = nextBlow(enemy, enemy.currentWeapon());
  const angle = Math.atan2(target.y - enemy.y, target.x - enemy.x);
  const lunge = hit.attack === 'leap' ? Math.hypot(target.x - enemy.x, target.y - enemy.y) : hit.lunge / COMBAT.pushFade + enemy.speed * stalk * hit.windup;
  // it only thinks about a pit as far as its target, so one behind you is how to get rid of it: roll out of the way
  const reach = Math.hypot(target.x - enemy.x, target.y - enemy.y) - TILE / 2;
  return !harmAhead(enemy, map, angle, lunge, reach) && !(hit.recoil && harmAhead(enemy, map, angle + Math.PI, hit.recoil / COMBAT.pushFade));
}

// is there anything that hurts more than what it's on within px of its feet that way? not past a wall, nor a pit further
// than pitPx
function harmAhead(enemy, map, angle, px, pitPx = Infinity) {
  const y = feetY(enemy); // enemies.js
  const harm = tileHarm(enemy.tile);
  // small steps, or a lunge cuts the corner of a tile between two of them
  for (let far = 2; px > 0 && far < px + TILE / 2; far += 2) {
    const [col, row] = [map.colAt(enemy.x + Math.cos(angle) * far), map.rowAt(y + Math.sin(angle) * far)];
    if (map.isSolid(col, row)) return false;
    const tile = map.footing(col, row);
    if (tileHarm(tile) > harm && !(tile.pit && far > pitPx)) return true;
  }
  return false;
}

// could it walk straight to player without a wall or anything that hurts in between? their own tile doesn't count,
// so it'll fight someone stood in lava from the edge. never from somewhere that hurts, so it finds its way out first
function openFloor(map, enemy, player) {
  if (enemy.tile?.damagePerSecond) return false;
  const from = { x: enemy.x, y: enemy.y + feetBelowCentre(enemy.settings) };
  const to = { x: player.x, y: player.y + feetBelowCentre(player.settings) };
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  const steps = Math.ceil(length / (TILE / 2));
  // both edges of its feet, so it doesn't walk into the corner of a wall
  const half = enemy.settings.feetWidth / 2 - 2;
  const side = { x: (-(to.y - from.y) / (length || 1)) * half, y: ((to.x - from.x) / (length || 1)) * half };
  for (let i = 1; i < steps; i++) {
    const x = from.x + ((to.x - from.x) * i) / steps;
    const y = from.y + ((to.y - from.y) * i) / steps;
    if (map.colAt(x) === map.colAt(to.x) && map.rowAt(y) === map.rowAt(to.y)) break;
    for (const off of [-1, 1]) {
      const [col, row] = [map.colAt(x + side.x * off), map.rowAt(y + side.y * off)];
      if (map.isSolid(col, row) || tileHarm(map.footing(col, row)) > 0) return false;
    }
  }
  // nor over the side of some steps: they're thinner than that
  for (const rail of stepSides(map)) {
    for (let far = 0; far < length; far += rail.w / 2) {
      const [x, y] = [from.x + ((to.x - from.x) * far) / length, from.y + ((to.y - from.y) * far) / length];
      if (x + half > rail.x && x - half < rail.x + rail.w && y > rail.y && y < rail.y + rail.h) return false;
    }
  }
  return true;
}

// ---------- fetching help ----------

// is there a friend who hasn't noticed player yet to run and tell? leaves them in mind.friend for the route there
// (huntAlongPath()), and tells them and everyone round them once it's close
function fetchHelp(enemy, world, player, distance) {
  const mind = enemy.mind;
  const far = (ally) => Math.hypot(ally.x - enemy.x, ally.y - enemy.y);
  const friends = world.enemies.filter((ally) => ally !== enemy && !ally.dead && !ally.chasing && !ally.alarm && ally.ai && ally.speed > 0 && far(ally) < 25 * TILE);
  mind.friend = distance < 44 ? null : friends.sort((a, b) => far(a) - far(b))[0] ?? null;
  if (mind.friend && far(mind.friend) < 3 * TILE) {
    raiseAlarm(enemy, player, world, 1); // enemies.js
    mind.friend = null;
  }
  return mind.friend !== null;
}

// ---------- when there's nobody to fight ----------

// where to walk with nobody in sight: { goal: [col, row] or null to stay put, aim, pace }. here is the spot it's on
// (pathfinding.js) and size how big its spots are. in order: somewhere to look for who it's lost, whatever it
// heard, and home, where it looks about and wanders a little
function whereNext(enemy, world, dt, here, size) {
  const map = world.map;
  const mind = mindOf(enemy);
  const at = (goal) => goal !== null && goal[0] === here[0] && goal[1] === here[1];
  const spotAt = (x, y) => nearestSpot(map, size, [[map.colAt(x), map.rowAt(y)]], x, y);
  // it's as near as it can get
  const stopped = enemy.plan !== null && !enemy.plan.reached && enemy.plan.path.length === 0;
  mind.turn = false;
  mind.roll = null;
  mind.look -= dt;
  const glance = mind.look <= 0;
  if (glance) {
    mind.look = pick(CALM.look);
    mind.gaze = enemy.aimAngle + randomBetween(-1.9, 1.9);
  }
  const gaze = { x: enemy.x + Math.cos(mind.gaze) * TILE * 2, y: enemy.y + Math.sin(mind.gaze) * TILE * 2 };

  if (enemy.chasing && enemy.known) {
    const search = mind.search ??= { goal: spotAt(enemy.known.x, enemy.known.y), wait: pick(CALM.wait), time: 0 };
    search.time += dt;
    if (at(search.goal) || !search.goal || stopped || search.time > 5) {
      search.wait -= dt;
      mind.look -= dt * 3;
      if (search.wait <= 0) mind.search = { goal: lookAround(enemy, map, size), wait: pick(CALM.wait), time: 0 };
      return { goal: at(search.goal) ? search.goal : null, aim: gaze, pace: 1 };
    }
    return { goal: search.goal, aim: null, pace: CALM.searchPace };
  }
  mind.search = null;

  const curious = enemy.curious;
  if (curious) {
    curious.time -= dt;
    curious.pause -= dt;
    const goal = curious.walk && enemy.speed > 0 ? spotAt(curious.x, curious.y) : null;
    const there = !goal || at(goal) || stopped;
    if (curious.time <= 0) enemy.curious = null;
    if (there && curious.walk) return { goal: null, aim: gaze, pace: 1 };
    return { goal: curious.pause > 0 ? null : goal, aim: { x: curious.x, y: curious.y - feetBelowCentre(enemy.settings) }, pace: CALM.curiousPace };
  }

  const home = enemy.home.map === map ? [enemy.home.col, enemy.home.row] : null;
  const away = home ? Math.max(Math.abs(here[0] - home[0]), Math.abs(here[1] - home[1])) : 0;
  if (glance && home && away <= CALM.strollTiles && enemy.speed > 0) {
    mind.stroll = null;
    if (Math.random() < CALM.stroll) {
      const spot = [home[0] + Math.round(randomBetween(-CALM.strollTiles, CALM.strollTiles)), home[1] + Math.round(randomBetween(-CALM.strollTiles, CALM.strollTiles))];
      if (standable(map, spot, size) && sees(map, size, here, spot)) mind.stroll = spot;
    }
  }
  if (away > CALM.strollTiles) mind.stroll = null;
  const staying = away <= CALM.strollTiles && !mind.stroll;
  return { goal: staying ? null : mind.stroll ?? home, aim: gaze, pace: mind.stroll ? CALM.strollPace : CALM.homePace };
}

function standable(map, [col, row], size) {
  const tile = spotTile(map, col, row, size); // pathfinding.js
  return tile !== null && tile !== undefined && tileHarm(tile) === 0;
}

function sees(map, size, a, b) {
  return map.clearLine(...spotCentre(...a, size), ...spotCentre(...b, size));
}

// somewhere near where it last knew you were, the way you were going if it can, or null
function lookAround(enemy, map, size) {
  const { x, y, heading } = enemy.known;
  const from = nearestSpot(map, size, [[map.colAt(x), map.rowAt(y)]], x, y);
  if (!from) return null;
  for (let i = 0; i < 10; i++) {
    const angle = heading === null || i > 5 ? randomBetween(-Math.PI, Math.PI) : heading + randomBetween(-1, 1);
    const far = randomBetween(2, CALM.around);
    const spot = [from[0] + Math.round(Math.cos(angle) * far), from[1] + Math.round(Math.sin(angle) * far)];
    if (standable(map, spot, size) && sees(map, size, from, spot)) return spot;
  }
  return null;
}
