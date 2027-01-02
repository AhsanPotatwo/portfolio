// anything that walks, has health and fights. the player (player.js), enemies (enemy.js) and npcs
// (npc.js) are all built on this, so they all walk, bump into things, get hurt and attack the same way.
//
// every frame a character gets given controls:
//   { move: { x, y }, aim: { x, y } or null, attack: true or false }
//   move    which way to walk, x and y each -1, 0 or 1 (like Input.direction()). ais scale them to walk
//           slower or run
//   aim     a world position to face, or null to keep facing the same way
//   attack  swing or shoot its weapon (if it's ready, or within COMBAT.attackBuffer of being ready)
//   charge  optional, attack is being held down, for weapons that draw before shooting (a bow with a
//           chargeTime, updateCharge()). leaving it out and just attacking lets go once it's fully drawn
//   roll    optional, dodge roll (startRoll()) as soon as it can (canRoll())
// the player's come from the keyboard and mouse (sketch.js) and enemies' come from their ai
// (enemies.js), so enemies can do anything the player can.
//
// the settings come from PLAYER (config.js), ENEMY_TYPES (enemies.js) or NPC_TYPES (npcs.js):
//   width, height, feetWidth, feetHeight, speed, maxHealth, weapon (enemies),
//   colour, outline, hurtColour, hurtFlashTime, healthBarColour, ai (enemies and npcs),
//   hitParticles, deathParticles (optional)
//
// world (for update() and ais) is { map, players, enemies, npcs, characters, arrows }, where characters
// is all of them in one list and arrows the ones in the air (sketch.js makes it, weapons.js has
// Arrow). players is a list so there can be more than one, so
// find them with nearestPlayer() and never assume there's only one

// how much of its way a roll's gone by `seconds` in, 0 to 1: the area under its speed (ROLL in config.js)
function rollGone(seconds) {
  const { start, rise, ease, end } = ROLL;
  const area = (t) => {
    const rising = Math.min(t, rise);
    const easing = Math.max(0, t - ease) / (1 - ease);
    return t - (1 - start) * (rising - rising ** 2 / (2 * rise)) - ((1 - end) * (1 - ease) * easing ** 3) / 3;
  };
  return area(Math.min(1, seconds / ROLL.time)) / area(1);
}

// controls for doing nothing (no ai, or it's waiting for something)
const STAND_STILL = { move: { x: 0, y: 0 }, aim: null, attack: false };

// the player in world.players that's closest to `from` (anything with an x and y), or null if there
// aren't any
function nearestPlayer(world, from) {
  let nearest = null;
  let nearestDistance = Infinity;
  for (const player of world.players) {
    const distance = Math.hypot(player.x - from.x, player.y - from.y);
    if (distance < nearestDistance) {
      nearest = player;
      nearestDistance = distance;
    }
  }
  return nearest;
}

// how far it is from a character's middle down to the middle of its feet. settings is PLAYER or an
// enemy or npc type
function feetBelowCentre(settings) {
  return settings.height / 2 - settings.feetHeight / 2;
}

// where a character's middle is when it's standing with its feet in the middle of a tile. used to
// place enemies, npcs and the player's spawn
function standingOnTile(settings, col, row) {
  return { x: (col + 0.5) * TILE, y: (row + 0.5) * TILE - feetBelowCentre(settings) };
}

class Character {
  constructor(x, y, settings) {
    this.settings = settings;

    // its middle, in world positions (camera.js)
    this.x = x;
    this.y = y;
    this.w = settings.width;
    this.h = settings.height;
    this.speed = settings.speed;
    // px/s. only really matters on slippery tiles, where it keeps you sliding (walk())
    this.velocity = { x: 0, y: 0 };
    // whether it's walking now, for its animation (walk())
    this.walking = false;
    // px/s it's being shoved on top of walking, by knockback, lunges and recoil (pushTowards()). it
    // slows to a stop (COMBAT.pushFade) or stops at whatever it hits
    this.pushVelocity = { x: 0, y: 0 };
    // a shove that takes over walking is going (pushTowards(), pushedHard())
    this.pushLocked = false;
    // seconds into its walk animation (walkedFor()), and which time a foot's come down in it that was
    this.walkTime = 0;
    this.landed = 0;
    // which foot stepped last (1 its right, -1 its left), px walked since then, and that step's sound
    // (footstep())
    this.stepSide = 1;
    this.stepDistance = Infinity;
    this.lastStep = null;

    this.maxHealth = settings.maxHealth;
    this.health = this.maxHealth;
    // counts down after getting hit, and it flashes while this is above 0
    this.hurtTimer = 0;
    // died for good. dead enemies get removed (the player lies there until the death screen's Respawn,
    // deathscreen.js)
    this.dead = false;
    // the particle effects (PARTICLE_EFFECTS names, particles.js) that burst out when a swing hits it
    // and when it dies, or null for none. an enemy spawn can pick its own (spawnCharacters(), sketch.js)
    this.hitParticles = settings.hitParticles ?? null;
    this.deathParticles = settings.deathParticles ?? null;

    // the tile under its feet (its tiles.js settings) and that tile's column and row. null until the
    // first update
    this.tile = null;
    this.tileCol = null;
    this.tileRow = null;
    // how far it's sunk into a liquid (a tile with sink, tiles.js), as a part of its height, easing
    // towards the tile's. the liquid it's in, or was last in while it's still coming out, and the
    // seconds until it next ripples (checkTile()). only for drawing and effects
    this.sink = 0;
    // was it in the air off a roll last frame? (checkTile())
    this.jumping = false;
    this.liquid = null;
    // steps left that leave some of it behind, if it was oily (footprints.js)
    this.oily = 0;
    // and the liquid it was
    this.oilyIn = null;
    // seconds till the next heart off it while something heals it (soothe()), and which side it goes
    this.heartIn = 0;
    this.heartSide = 1;
    this.rippleIn = 0;
    // on fire: { effect, left, damage, tick, field (its own sheet of fire) } (Burning in fire.js), or null
    this.burning = null;

    // the exact way it's facing in radians (0 is right, PI/2 is down), for things that need to be
    // precise like which way to swing
    this.aimAngle = Math.PI / 2;
    // the closest of 8 directions to aimAngle, x and y from -1 to 1, for 8 way things like sprites.
    // both start off facing down
    this.facing = { x: 0, y: 1 };
    // last frame's facing, and whether standing still turns it to the aim (turn())
    this.shownFacing = this.facing;
    this.standingFacesAim = true;

    // the swing that's happening, or null
    this.swing = null;
    // the last swing, over but with its weapon still held out (followThrough() in swings.js), or null.
    // only for drawing
    this.follow = null;
    // seconds until it can attack again
    this.attackCooldown = 0;
    // seconds an attack it asked for is still waiting to happen (COMBAT.attackBuffer)
    this.attackBuffer = 0;
    // flips every swing so they go back and forth
    this.backhand = false;
    // its weapon's combo (weapons.js): the hit it's on (from 0), the weapon that's for, and the seconds
    // left to attack again before it starts over
    this.comboStep = 0;
    this.comboWeapon = null;
    this.comboLeft = 0;
    // seconds it's been drawing a shot (updateCharge()) and the weapon it's drawing, or null
    this.charge = null;
    this.chargeWeapon = null;
    // its weapon's drawSound playing while it draws (Sound.play()'s voice), or null
    this.drawVoice = null;
    // the dodge roll that's happening (startRoll()), or null: { angle, time (seconds since it started), from
    // (where, { x, y }), strike (attack out of it), clean (it's dodged something), trail (where it's been) }.
    // seconds until it can roll again, and seconds a roll it asked for is still waiting (like attackBuffer)
    this.roll = null;
    this.rollCooldown = 0;
    this.rollBuffer = 0;
    // how many rolls it's got breath for (breathe()), seconds it's still in a fight for, and seconds since it
    // tried to roll without any, counting down
    this.breath = ROLL.breaths;
    this.fighting = 0;
    this.winded = 0;
    // after a roll, seconds: its speed's still running on (walk()), it's getting up in its picture, an attack
    // still counts as out of it, and its next hit's a counter for dodging something (dodged())
    this.gliding = 0;
    this.gettingUp = 0;
    this.fromRoll = 0;
    this.counter = 0;

    // getting hit (hitWith() in weapons.js). frozen: seconds it stands still mid-hit (the hit stop).
    // stagger: seconds it can't walk or attack
    this.frozen = 0;
    this.stagger = 0;
    // knocked flying, and not down again yet (fling() in weapons.js), or null
    this.flung = null;
    // on the way down off a cliff (goOver() in cliffs.js), or null, and is it jumping off the next one it comes to
    // (controls.hop, hopDown())?
    this.fall = null;
    // seconds it's been walking over nothing, and where it last had solid ground under it, { map, x, y } (pits.js)
    this.overPit = 0;
    this.stoodAt = null;
    this.hops = false;
    // is its attack button down (controls.charge)? keeps a swing held back (MeleeSwing.holdBack())
    this.holding = false;
    // seconds it's dazed for, and till it can be again (daze() in weapons.js)
    this.dazed = 0;
    this.dazeRest = 0;
    // seconds it can't be hit again after a hit, blinking (its hitInvincible), and seconds it's drawn
    // squashed (COMBAT.squashTime)
    this.invincible = 0;
    this.squash = 0;
    // hurt by something that isn't an attack (HARM in config.js): damage by the second that hasn't come off yet,
    // its kind, whether there was more this frame, and seconds till it can come off again (smart()). then the kind
    // that last hurt it and how long its glow has left, and seconds till it can say ouch again (harm())
    this.sore = { damage: 0, kind: null, more: false };
    this.soreIn = 0;
    this.harmed = null;
    this.glowFor = 0;
    this.ouchIn = 0;
    // how charged up its next held back swing starts, 0 to 1, for sending people flying into each other, and seconds
    // that lasts (crashInto() in weapons.js)
    this.warmth = this.warmFor = 0;
    // how hot its frying pan is from sending shots back, and seconds till it's cooled down (pan.js)
    this.heat = this.heatFor = 0;
    // world px its camera looks ahead while it's lining one up, and seconds till it stops (MeleeSwing.holdBack())
    this.lead = { x: 0, y: 0 };
    this.leadFor = 0;
    // seconds it can't be hit for some other reason than a hit, blinking but without the red glow
    // round the screen that a hit gives (drawHurtFlash() in hud.js goes by invincible). just
    // respawned, for now (Player.respawn())
    this.safe = 0;
    // where the light trail of lost health on its health bar has drained down to (drawHealthBar())
    this.trailHealth = this.maxHealth;
    // set on the weapon editor's preview characters, which make no damage numbers, and sounds only
    // while they're audible (WeaponPreview, weaponeditor.js)
    this.inPreview = false;
    // the camera (camera.js) that shakes when it hits something or gets hit, or null. only this
    // computer's player has one (sketch.js), and the weapon editor's preview has its own
    this.camera = null;
    // new combat state that shouldn't carry over needs resetting in two places too: Player.placeAt()
    // (respawning, warps) and WeaponPreview.start() (each go of the editor's preview, weaponeditor.js)
  }

  // ---------- every frame ----------

  // controls and world are explained at the top of this file. dt is the seconds since last frame.
  // the order matters:
  //   1. an attack click is remembered (attackBuffer) before anything can skip it
  //   2. frozen (the hit stop, freeze()) skips everything else, timers too, so it all picks up where
  //      it left off, and knockback from the hit starts once the freeze is over
  //   3. staggered or being shoved hard (pushedHard()) means no walking. a stagger also cancels a swing
  //      that's still winding up or a roll, and stops attacking
  //   4. a roll starts if one's been asked for and it can (canRoll()), and moves it along (rollOn()). an
  //      attack during it waits for the end of it
  //   5. walking, including any shove (walk(), pushVelocity). not while rolling
  //   6. attacking: a bow with a chargeTime draws and lets go (updateCharge()), anything else attacks
  //      straight away if one's been asked for (attack(), which handles combos). not while rolling
  //   7. the swing in progress hits things (MeleeSwing.update() in weapons.js, which calls hitWith())
  //   8. tile damage, then every timer counts down
  // everything combat keeps is per character (nothing pauses the world), so it's multiplayer-safe
  update(controls, dt, world) {
    // for drawing what's in its hands clear of the walls (swings.js)
    this.map = world.map;
    // remembered first, so a click during a hit stop or just before the weapon's ready still counts
    if (controls.attack) this.attackBuffer = COMBAT.attackBuffer;
    this.holding = Boolean(controls.charge);
    this.hops = Boolean(controls.hop);
    if (controls.roll) {
      this.rollBuffer = ROLL.buffer;
      if (this.breath < 1) this.outOfBreath();
    }
    if (controls.attack && this.roll) this.roll.strike = true;
    if (this.frozen > 0) {
      this.frozen -= dt;
      return;
    }

    const staggered = this.stagger > 0 || this.flung !== null;
    // getting hit while winding up a heavy swing stops it (MeleeSwing in weapons.js), and getting hit
    // once a roll's invincible bit is over stops the roll
    if (staggered && this.swing?.windingUp) this.swing = null;
    if (staggered) this.roll = null;
    if (this.rollBuffer > 0 && this.canRoll(staggered)) this.startRoll(controls.move);
    // before walk(), which keeps the head on the map, and only walks what's left of a frame it lands in
    const falling = this.fall !== null;
    const walkFor = this.roll && !falling ? this.rollOn(controls.move, dt, world) : dt;
    const move = staggered || falling || this.roll || this.pushedHard() ? STAND_STILL.move : controls.move;
    if (falling) fallOn(this, dt, world); // cliffs.js
    else if (!this.fall) this.walk(move, walkFor, world);
    if (this.flung && !falling && !this.fall) flyOn(this, dt, world); // weapons.js
    if (!this.fall && !this.roll && typeof Pits !== 'undefined') Pits.check(this, world.map, dt); // pits.js
    // it died landing
    if (this.dead) return;
    this.aimAt(controls.aim);
    this.turn(move);
    const weapon = this.currentWeapon();
    if (chargesUp(weapon)) {
      this.updateCharge(controls, weapon, staggered || this.roll !== null || this.fall !== null, dt, world);
    } else {
      this.stopDrawing();
      // changing weapon puts down a swing that's being held back
      if (this.swing?.charging && weapon !== this.comboWeapon) this.swing = null;
      // holding attack counts till it's ready, for one that can be held back
      const wants = this.attackBuffer > 0 || (holdsBack(weapon) && this.holding);
      if (!staggered && !this.roll && !this.fall && !this.swing?.charging && wants) this.attack(world);
    }

    if (this.swing) {
      this.swing.update(dt, this.targets(world), world.map, world);
      this.follow = null;
      if (this.swing.finished) {
        this.follow = this.swing;
        this.swing = null;
      }
    } else if (this.follow && !followThrough(this.follow, dt)) {
      this.follow = null;
    }

    if (!this.fall) this.checkTile(world.map, dt);
    this.smart();
    // wading into a liquid washes paintballs' paint off (guns.js)
    if (this.paint && this.sink > 0.25) this.paint = null;
    // the trail waits for the hurt flash, then drains down. healing tops it straight up
    if (this.hurtTimer === 0) this.trailHealth = Math.max(this.health, this.trailHealth - this.maxHealth * COMBAT.healthDrain * dt);
    this.trailHealth = Math.max(this.trailHealth, this.health);
    for (const timer of ['hurtTimer', 'attackCooldown', 'attackBuffer', 'comboLeft', 'stagger', 'dazed', 'dazeRest', 'rollCooldown', 'rollBuffer', 'gliding', 'gettingUp', 'fromRoll', 'counter', 'fighting', 'winded', 'invincible', 'safe', 'squash', 'soreIn', 'glowFor', 'ouchIn', 'warmFor', 'heatFor', 'leadFor']) {
      // a roll asked for mid-swing waits for the end of it
      if (this.swing && timer === 'rollBuffer') continue;
      this[timer] = Math.max(0, this[timer] - dt);
    }
    this.breathe(dt, world);
  }

  // who its attacks can hurt. the player and enemies replace this with their own
  targets(world) {
    return [];
  }

  // the controls from its ai this frame (enemies.js / npcs.js), or STAND_STILL if it doesn't have
  // one. not used for the player
  think(world, dt) {
    return this.ai ? this.ai(this, world, dt) : STAND_STILL;
  }

  // ---------- moving ----------

  // changes where it is but not which way it's facing, so it can walk one way and aim another. walls
  // and other characters stop it
  walk(dir, dt, world) {
    const map = world.map;
    let dx = dir.x;
    let dy = dir.y;

    // going diagonally would be about 1.41x faster, so scale it down by 1/sqrt(2)
    if (dx !== 0 && dy !== 0) {
      dx *= Math.SQRT1_2;
      dy *= Math.SQRT1_2;
    }

    // the tile's speed (sand slows you down), the weapon in hand's carrySpeed (a heavy axe slows you),
    // and slower while drawing a shot (chargeSlow, weapons.js)
    const tile = this.tile;
    const carry = this.currentWeapon()?.carrySpeed ?? 1;
    const gait = this.gait();
    const speed = this.speed * gait * (tile ? tile.speed : 1) * carry * (this.charge !== null ? this.chargeWeapon.chargeSlow : this.swing?.charging ? this.swing.weapon.chargeSlow : 1);

    // the velocity it wants plus any push from the tile (pushSpeed is in tiles)
    const push = PUSH_DIRECTIONS[tile?.pushDirection];
    const pushSpeed = push ? tile.pushSpeed * TILE : 0;
    // changes straight away, except on slippery tiles where it only turns slowly from its old
    // velocity, which is what makes it slide (SLIPPERY_GRIP in tiles.js), and running on out of a roll
    const grip = Math.min(tile?.slippery ? SLIPPERY_GRIP * (1 - tile.slippery) : Infinity, this.gliding > 0 ? ROLL.glideGrip : Infinity);
    this.velocity.x = approach(this.velocity.x, dx * speed + (push ? push.x * pushSpeed : 0), grip, dt);
    this.velocity.y = approach(this.velocity.y, dy * speed + (push ? push.y * pushSpeed : 0), grip, dt);

    const step = { dx: this.velocity.x * dt, dy: this.velocity.y * dt };
    // it'll slide into a pit but not walk into one, unless it's you (pits.js)
    const { dx: stepX, dy: stepY } = typeof Pits === 'undefined' || this.camera || push || tile?.slippery ? step : Pits.keepOff(this, map, step.dx, step.dy);
    const moved = this.moveBy(world, stepX, stepY);
    // bumping into something stops you sliding that way
    if (dt > 0) {
      this.velocity.x = moved.x / dt;
      this.velocity.y = moved.y / dt;
    }
    // walking for its animation (artState()): trying to go somewhere and getting there, or running on
    // out of a roll. sliding on ice, or a walkway or current carrying it, while it isn't trying to go
    // anywhere is standing still
    this.walking = dx || dy ? Math.hypot(moved.x, moved.y) > 5 * dt : this.gliding > 0 && !push && !tile?.slippery && Math.hypot(this.velocity.x, this.velocity.y) > 5;
    // its legs go as fast as the ground goes by, so they're slower on sand. they start on the second
    // frame, a foot already up, so the first step comes quickly. walking into a wall is silent, and so
    // are sliding and being pushed while standing still
    if (this.walking) {
      const walked = Math.hypot(moved.x, moved.y);
      if (!this.walkTime) this.walkTime = 1 / this.walkArt().fps;
      this.walkTime += Math.min(dt, walked / (this.speed * gait));
      this.footstep(map, walked);
    } else {
      this.walkTime = this.landed = 0;
      this.stepDistance = Infinity;
    }

    // being shoved (pushTowards()) goes on top, slowing down, and bumping into something stops it
    // that way too
    const shove = this.pushVelocity;
    if (shove.x || shove.y) {
      const want = { x: shove.x * dt, y: shove.y * dt };
      // your own lunge stops at the edge of a pit. enemies lunge right in (pits.js)
      const go = typeof Pits !== 'undefined' && this.camera && !this.pushLocked && !this.flung ? Pits.keepOff(this, map, want.x, want.y) : { dx: want.x, dy: want.y };
      const pushed = this.moveBy(world, go.dx, go.dy);
      // off a cliff, as fast as it was going (fallOn())
      if (this.fall) return;
      // nothing slows it in the air
      const fade = this.flung && (this.flung.up > 0 || !this.flung.down) ? 0 : COMBAT.pushFade;
      let stopped = 0;
      for (const axis of ['x', 'y']) {
        if (pushed[axis] !== want[axis]) stopped = Math.max(stopped, Math.abs(shove[axis]));
        shove[axis] = pushed[axis] === want[axis] ? approach(shove[axis], 0, fade, dt) : 0;
      }
      if (this.flung && stopped) smackWall(this, stopped); // weapons.js
      if (Math.hypot(shove.x, shove.y) < 5) shove.x = shove.y = 0;
    }

    // the feet stop at the edge of the map, but the head could still poke off the top, so stop that
    // too. skipped on maps shorter than the character, because there it would push the feet off the
    // bottom
    const edges = map.bounds();
    const headLimit = edges.top + this.h / 2;
    if (edges.bottom - edges.top >= this.h && this.y < headLimit) this.y = headLimit;
  }

  // how fast it's going for this bit of its walk, times its speed (gait in enemies.js)
  gait() {
    const { gait } = this.settings;
    return gait ? gait[Math.floor(this.walkTime * this.walkArt().fps) % gait.length] : 1;
  }

  // moves it by dx, dy px as far as it can go, and gives back how far it went. x and then y, so it
  // slides along things it hits at an angle. for each one the map stops the feet at walls
  // (tilemap.js), and then other characters' feet can cut it shorter
  moveBy(world, dx, dy) {
    const wanted = { x: dx, y: dy };
    const feet = this.feetBox();
    const x = this.stopAtOthers(world, feet, 'x', world.map.moveAlongX(feet, dx));
    // walking straight into the edge of a post steps round it instead of stopping dead (slipRound())
    if (dy === 0) dy = this.slipRound(world, feet, 'x', dx, x);
    feet.x += x;
    const y = this.stopAtOthers(world, feet, 'y', world.map.moveAlongY(feet, dy));
    let slid = 0;
    // (or near enough: someone chasing hardly ever goes dead straight)
    if (Math.abs(dx) < Math.abs(dy) / 2) {
      const slip = this.slipRound(world, feet, 'y', dy, y);
      if (slip) slid = this.stopAtOthers(world, feet, 'x', world.map.moveAlongX(feet, slip));
    }
    // steps keep it off their sides (cliffs.js)
    if (typeof Cliffs !== 'undefined') {
      feet.x += slid;
      feet.y += y;
      const off = Cliffs.keepOff(world.map, feet, x, y);
      if (off) slid += this.stopAtOthers(world, feet, 'x', off);
    }
    this.x += x + slid;
    this.y += y;
    // stopped at the edge of a cliff it's going too fast to stop at
    if (typeof Cliffs !== 'undefined' && (this.roll || this.flung || this.hops || this.pushedHard())) {
      const cut = { x: Math.abs(wanted.x - x) > 0.01 ? wanted.x : 0, y: Math.abs(wanted.y - y) > 0.01 ? wanted.y : 0 };
      if (cut.x || cut.y) goOver(this, world, wanted.x, wanted.y) || goOver(this, world, cut.x, cut.y); // cliffs.js
    }
    return { x: x + slid, y };
  }

  // a post (TileMap.posts, the foot of a lamp post) that stopped a straight walk along axis: if the
  // feet only catch its edge, by up to SLIP_ROUND px (config.js), the px to step sideways round its
  // near side, no more than the walk lost. 0 if it wasn't a post or it's too square on
  slipRound(world, feet, axis, wanted, got) {
    const lost = Math.abs(wanted - got);
    if (lost < 0.01) return 0;
    const side = axis === 'x' ? 'y' : 'x';
    const size = side === 'x' ? 'w' : 'h';
    const moved = { ...feet, [axis]: feet[axis] + wanted };
    const posts = world.map.posts ?? [];
    for (const post of typeof Cliffs === 'undefined' ? posts : [...posts, ...Cliffs.rails(world.map)]) {
      if (!boxesOverlap(moved, post)) continue;
      // px to clear it going up or left, and going down or right
      const low = feet[side] + feet[size] - post[side];
      const high = post[side] + post[size] - feet[side];
      const step = Math.min(low, high);
      // (nobody's square on to the end of some steps' side, it's that thin)
      if (step > SLIP_ROUND && (axis === 'x' || !post.rail)) return 0;
      return (low < high ? -1 : 1) * Math.min(step, lost);
    }
    return 0;
  }

  // each time its walk animation puts a foot down, plays a step from the tile it's on (stepSounds and the
  // rest in tiles.js) at its feet, unless it's hardly moved since the last (FOOTSTEPS, config.js).
  // one of the tile's sounds at random, never the
  // last one again if there's a choice. other people's are quieter (othersVolume), and ones too far
  // away to hear don't play at all, so a crowd of enemies doesn't pile up sounds. doppler's off, or
  // your own steps would bend as you walk away from them. soft ground (prints) keeps a footprint too,
  // and any ground does from oily feet
  footstep(map, walked) {
    this.stepDistance += walked;
    // a sheet's frames are both feet down, one up, both down, the other up
    const { fps, frames } = this.walkArt();
    const landed = Math.floor((this.walkTime * fps) / (frames / 2));
    if (landed === this.landed) return;
    this.landed = landed;
    // the first up is its left, but its right facing right, whichever's nearer you
    const first = this.facing.x > 0 ? 1 : -1;
    const side = landed % 2 ? first : -first;
    if (this.stepDistance < (side === this.stepSide ? FOOTSTEPS.sameFoot : FOOTSTEPS.closest)) return;
    this.stepDistance = 0;
    const tile = this.tile;
    // the editor's weapon preview walks too (weaponeditor.js)
    if (!tile || this.inPreview) return;
    this.stepSide = side;
    if (tile.prints > 0 || this.oily > 0) Footprints.step(this, map, this.stepSide); // footprints.js
    if (typeof Goo !== 'undefined') Goo.tread(this, map); // goo.js
    this.kickUp(tile.stepParticles);
    const sounds = this.settings.stepSounds ?? tile.stepSounds;
    if (!sounds?.length) return;
    const choices = sounds.length > 1 ? sounds.filter((name) => name !== this.lastStep) : sounds;
    const name = choices[Math.floor(Math.random() * choices.length)];
    this.lastStep = name;
    const sound = SOUNDS[name]; // sound.js
    const volume = tile.stepVolume * (this.camera ? 1 : this.passes() ? FOOTSTEPS.crowdVolume : FOOTSTEPS.othersVolume);
    const feet = this.feetBox();
    const at = { x: feet.x + feet.w / 2, y: feet.y + feet.h / 2, map };
    const range = tile.stepRange || sound?.range;
    if (!sound || volume <= 0 || Sound.volumeAt(at, range) === 0) return;
    const vary = tile.stepPitchVariety;
    playSound(sound, at, null, { rate: tile.stepPitch * randomBetween(1 - vary, 1 + vary), volume: volume * randomBetween(FOOTSTEPS.softest, 1), range, doppler: 0 });
  }

  // bursts a step's particle effects (a tile's stepParticles) out behind the foot that's just come down. none
  // off wet ground, like rollDust()
  kickUp(effects) {
    const speed = Math.hypot(this.velocity.x, this.velocity.y);
    if (!effects?.length || !speed || (typeof Rain !== 'undefined' && Rain.damp > 0.5)) return;
    const dir = { x: this.velocity.x / speed, y: this.velocity.y / speed };
    const feet = this.feetBox();
    // the outside of that foot, and half out to its side, half back the way it came
    const side = { x: -dir.y * this.stepSide, y: dir.x * this.stepSide };
    const x = this.x + side.x * feet.w * 0.4 - dir.x * feet.w * 0.35;
    const y = feet.y + feet.h + side.y * feet.w * 0.15;
    const angle = Math.atan2(side.y * 0.5 - dir.y, side.x - dir.x);
    for (const name of effects) Particles.burst(name, x, y, { angle });
  }

  // shoves it speed px/s towards angle (radians), on top of anything already shoving it. knockback,
  // lunges and recoil all use this. takeOver (knockback and recoil) means it can't walk until the shove
  // has slowed to COMBAT.pushLockEnd, so walking against it doesn't cut it short (pushedHard()).
  // something with no speed is fixed to its spot (a trainer dummy), so its own swings don't move it either
  pushTowards(angle, speed, takeOver = false) {
    if (this.settings.speed === 0) return;
    this.pushVelocity.x += Math.cos(angle) * speed;
    this.pushVelocity.y += Math.sin(angle) * speed;
    if (takeOver && speed > 0) this.pushLocked = true;
  }

  // is a takeOver shove (pushTowards()) still going strong enough to stop it walking?
  pushedHard() {
    if (this.pushLocked && Math.hypot(this.pushVelocity.x, this.pushVelocity.y) < COMBAT.pushLockEnd) this.pushLocked = false;
    return this.pushLocked;
  }

  // ---------- dodge rolling ----------

  // not without the breath, mid-swing (a windup or the end of one's fine, it gives that up), staggered, being
  // shoved hard or already rolling. a press that can't roll yet is remembered (rollBuffer)
  canRoll(staggered) {
    const swinging = this.swing && !this.swing.windingUp && this.swing.time < this.swing.weapon.swingTime * ROLL.swingOut;
    return !this.roll && !this.fall && this.breath >= 1 && !swinging && !staggered && this.rollCooldown === 0 && !this.pushedHard();
  }

  // a roll (ROLL in config.js) the way it's walking, or the way it's facing if it's standing still
  startRoll(move) {
    const angle = move.x || move.y ? Math.atan2(move.y, move.x) : this.aimAngle;
    this.roll = { angle, time: 0, from: { x: this.x, y: this.y }, strike: false, clean: false, trail: [] };
    this.rollCooldown = ROLL.cooldown * this.rollWait();
    this.breath -= 1;
    this.rollBuffer = 0;
    this.gliding = this.gettingUp = this.fromRoll = 0;
    this.swing = null;
    this.rollSound(ROLL.sound);
    // kicked up behind it
    this.rollDust(angle + Math.PI);
  }

  // moves it along its roll until ROLL.time is up, or it's attacked out of it. it's a jump, over whatever's
  // on the ground (checkTile()), so it's only shorter setting off from the same tiles and
  // with the same weapons walking is slower with (walk()). it bends round towards move, the way it's being steered.
  // gives back how much of dt walk() still has to do, all of it until the frame it lands in
  rollOn(move, dt, world) {
    const { time } = this.roll;
    if (move.x || move.y) {
      const off = Math.atan2(move.y, move.x) - this.roll.angle;
      const most = ROLL.steer * dt;
      this.roll.angle += constrain(Math.atan2(Math.sin(off), Math.cos(off)), -most, most);
    }
    const { angle } = this.roll;
    const far = ROLL.distance * (this.tile ? this.tile.speed : 1) * (this.currentWeapon()?.carrySpeed ?? 1);
    const step = far * (rollGone(time + dt) - rollGone(time));
    this.roll.trail.push({ x: this.x, y: this.y, time });
    this.moveBy(world, Math.cos(angle) * step, Math.sin(angle) * step);
    // rolled off a cliff, it's a jump now
    if (this.fall) return 0;
    this.roll.time += dt;
    const over = this.roll.time - ROLL.time;
    const under = world.map.footing(...this.tileUnder(world.map));
    // an attack doesn't drop it short onto something that hurts, or into a pit
    const clear = !(under?.damagePerStep || under?.damagePerSecond || under?.pit);
    if (over < 0 && !(this.roll.strike && this.roll.time >= ROLL.attackFrom && clear)) return dt;
    // what it's landed on, for its dust
    this.tile = under;
    // how fast it's going, from the last hundredth of a second of it
    const now = Math.min(this.roll.time, ROLL.time);
    this.endRoll((far * (rollGone(now) - rollGone(now - 0.01))) / 0.01);
    return over > 1e-6 ? over : 0;
  }

  // back on its feet, its weapon ready whatever it was doing before. speed is how fast it was going, px/s,
  // which runs on into walking (walk())
  endRoll(speed) {
    const { angle, strike } = this.roll;
    this.roll = null;
    this.velocity = { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed };
    this.gliding = ROLL.glide;
    this.gettingUp = ROLL.getUp;
    this.fromRoll = ROLL.attackWindow;
    this.attackCooldown = 0;
    if (strike) this.attackBuffer = COMBAT.attackBuffer;
    this.rollDust(angle);
    this.rollSound(ROLL.landSound);
  }

  // an attack just went through it while nothing could hit it (dodging()): it gets the breath it took back, can
  // roll again straight away, and its next hit's a counter (attack()). once a roll
  dodged() {
    if (this.roll.clean) return;
    this.roll.clean = true;
    this.rollCooldown = 0;
    this.gainBreath(1);
    this.fighting = ROLL.fightTime;
    this.counter = ROLL.counterTime;
    this.rollSound(ROLL.dodgeSound);
    if (!this.inPreview) DamageNumbers.say(this, 'Dodged', DAMAGE_NUMBER.size, ROLL.counterColour); // weapons.js
  }

  // someone rolled through its attack (missed() in weapons.js)
  stumbles() {
    this.stagger = Math.max(this.stagger, ROLL.stumble * (this.settings.staggerTaken ?? 1));
    this.freeze(ROLL.dodgeStop);
  }

  // how high off the ground it is, px (Leap and fling() in weapons.js, goOver() in cliffs.js), less than 0 down a pit (pits.js)
  get air() {
    return this.fall?.up ?? this.flung?.up ?? this.swing?.air ?? 0;
  }

  // is it in the bit of a roll where attacks go through it?
  dodging() {
    return !this.dead && this.roll !== null && !this.fall && this.roll.time < ROLL.invincible;
  }

  // how much of the usual wait for another roll, and for its breath, it has in what it's wearing (the quick charm)
  rollWait() {
    return this.worn().reduce((wait, type) => wait * (type.roll ?? 1), 1);
  }

  gainBreath(rolls) {
    this.breath = Math.min(ROLL.breaths, this.breath + rolls);
  }

  // an enemy's just come after it (sensePlayer(), enemies.js). a new fight starts with all its breath, however much
  // it's been rolling about
  noticed() {
    if (this.fighting === 0) this.breath = ROLL.breaths;
  }

  // gets its breath back by itself, once it's done rolling: slowly in a fight, where hurting things is what
  // fills it (hitWith(), weapons.js), and hardly at all out of one, so rolling's no way to travel
  breathe(dt, world) {
    if (this.breath >= ROLL.breaths || this.roll || this.rollCooldown > 0) return;
    const hunted = world.characters.some((c) => c.chasing === this && !c.dead && Math.hypot(c.x - this.x, c.y - this.y) < ROLL.fightRange);
    if (hunted) this.fighting = Math.max(this.fighting, 0.5);
    this.gainBreath(dt / ((this.fighting > 0 ? ROLL.breathTime : ROLL.idleBreathTime) * this.rollWait()));
  }

  // tried to roll without the breath for it: what's left of it shakes (drawBreath())
  outOfBreath() {
    if (this.winded > 0) return;
    this.winded = ROLL.winded;
    this.rollSound(ROLL.windedSound);
  }

  // is it a ball, or getting up from one? its hands are full either way, so nothing's drawn in them
  rolling() {
    return this.roll !== null || this.gettingUp > 0;
  }

  // on dry land only, water has its own splashes
  rollDust(angle, effect = ROLL.dust) {
    // none off wet ground (rain.js)
    if (typeof Rain !== 'undefined' && Rain.damp > 0.5) return;
    if (!this.inPreview && !this.tile?.sink) Particles.burst(effect, this.x, this.y + this.h / 2, { angle });
  }

  rollSound([name, rate, volume]) {
    weaponSound(this, name, { soundPitch: rate, soundVolume: volume, soundWobble: 0.05 }); // weapons.js
  }

  // can attacks hit it? not once it's dead, in the invincible start of a roll (ROLL.invincible), or
  // just after a hit (its hitInvincible) or a respawn (safe), or up in the air. swings and arrows check this (weapons.js)
  hittable() {
    return !this.dead && !this.fall?.pit && ((this.flung !== null && !this.fall) || this.air <= LEAP.over) && this.invincible === 0 && this.safe === 0 && !this.dodging();
  }

  // cuts down amount (movement along 'x' or 'y') so the feet stop right up against any living
  // character's feet. only feet bump, so bodies can overlap (one standing in front of another). it
  // loops world.characters directly since every character does this every frame. nobody pushes
  // anyone, so enemies blocking each other stay stuck until one moves. the pathfinders notice that and
  // give way (checkStuck() in pathfinding.js)
  stopAtOthers(world, feet, axis, amount) {
    if (amount === 0) return 0;
    const size = axis === 'x' ? 'w' : 'h';
    const side = axis === 'x' ? 'y' : 'x';
    const across = axis === 'x' ? 'h' : 'w';
    // a hair smaller all round, since rounding can stop them a billionth of a px inside something, which
    // counted as already overlapping it and let them walk right through
    const hair = 0.01;
    const body = { x: feet.x + hair, y: feet.y + hair, w: feet.w - hair * 2, h: feet.h - hair * 2 };
    const stopAt = (theirs, still = false) => {
      // not in its way, wherever it goes. first and quickest, since a map can have hundreds of fences and posts
      if (theirs[side] >= body[side] + body[across] || theirs[side] + theirs[across] <= body[side]) return;
      // already overlapping (like if one got teleported onto the other, or a car drove into it): let
      // them walk apart instead of both getting stuck
      // (out of one that stays where it is, or rolling, only the way that's nearer: never on through it)
      if (boxesOverlap(body, theirs)) {
        const deeper = theirs[axis] + theirs[size] / 2 - (body[axis] + body[size] / 2);
        if (still && deeper * amount > 0) amount = 0;
        return;
      }
      // everywhere it goes on the way, so a roll on a slow frame can't skip over someone
      const swept = { ...body, [axis]: body[axis] + Math.min(0, amount), [size]: body[size] + Math.abs(amount) };
      if (!boxesOverlap(swept, theirs)) return;
      // put our front edge on their near edge
      amount = amount > 0
        ? theirs[axis] - (feet[axis] + feet[size])
        : (theirs[axis] + theirs[size]) - feet[axis];
    };
    // nobody bumps into townsfolk (passes, npcs.js), and a leap goes over whoever it's fighting. a roll doesn't.
    // someone flying knocks into people instead (flyOn() in weapons.js)
    const through = this.flung ? world.characters : this.air > 0 ? this.targets(world) : [];
    for (const other of this.passes() ? [] : world.characters) {
      if (other !== this && !other.dead && !other.fall?.pit && !other.passes() && !through.includes(other)) stopAt(other.feetBox(), this.roll !== null);
    }
    // and solid things moving round the map, like cars (TileMap.movingSolids())
    for (const box of world.map.movingSolids?.() ?? []) stopAt(box);
    // and the feet of posts (TileMap.posts)
    for (const box of world.map.posts ?? []) {
      const was = amount;
      stopAt(box, true);
      if (box.tree && amount !== was && !this.inPreview) Plants.bump(box.tree, this, world.map); // plants.js
    }
    if (typeof Cliffs !== 'undefined') for (const box of [...Cliffs.rims(world.map), ...Cliffs.rails(world.map)]) stopAt(box, true); // cliffs.js
    return amount;
  }

  // the part that bumps into things, which is just the feet at the bottom of the body. that way the
  // head can overlap a wall above it (which looks right for top down) and the player, who's about 2
  // tiles tall, fits through 1 tile gaps
  feetBox() {
    const w = this.settings.feetWidth;
    const h = this.settings.feetHeight;
    return {
      x: this.x - w / 2,
      y: this.y + this.h / 2 - h,
      w,
      h,
    };
  }

  // its hitbox, what attacks hit: its width x height, or only ROLL.height as tall while rolling, still
  // standing on its feet. what's drawn doesn't change it (drawBody())
  bodyBox() {
    const h = this.roll ? this.h * ROLL.height : this.h;
    return { x: this.x - this.w / 2, y: this.y + this.h / 2 - h, w: this.w, h };
  }

  placeFeetOnTile(col, row) {
    const centre = standingOnTile(this.settings, col, row);
    this.x = centre.x;
    this.y = centre.y;
  }

  // the col and row of the tile under the middle of the feet
  tileUnder(map) {
    const feet = this.feetBox();
    return [map.colAt(feet.x + feet.w / 2), map.rowAt(feet.y + feet.h / 2)];
  }

  // keeps track of the tile under the middle of the feet and applies its damage or healing
  // (damagePerStep, damagePerSecond, healPerSecond in tiles.js). it's the same for everyone, so lava
  // hurts enemies too. then sinks it into a liquid it's in (inLiquid()). none of it while rolling, which
  // jumps over it all, till it lands
  checkTile(map, dt) {
    const landed = this.jumping && !this.roll;
    this.jumping = this.roll !== null;
    if (this.jumping) {
      this.sink = approach(this.sink, 0, LIQUID.riseSpeed, dt); // utils.js
      if (typeof Burning !== 'undefined') Burning.check(this, map, dt);
      return;
    }
    const [col, row] = this.tileUnder(map);

    // just stepped onto a new tile, or come down on one
    const was = this.tile;
    if (landed || col !== this.tileCol || row !== this.tileRow) {
      this.tileCol = col;
      this.tileRow = row;
      this.tile = map.footing(col, row);
      if (this.tile?.damagePerStep) this.harm(this.tile.damagePerStep, 'stab');
    }

    if (this.tile?.damagePerSecond) this.sear(this.tile.damagePerSecond * dt, this.tile.hot ? 'heat' : 'stab');
    if (this.tile?.healPerSecond) this.soothe(this.tile.healPerSecond, dt);
    // elixir on the floor sticks to feet like the pool's does (elixirgun.js, footprints.js)
    else if (typeof ElixirTrail !== 'undefined' && ElixirTrail.under(this, map)) {
      this.soothe(ELIXIR_TRAIL.heals, dt);
      this.oily = FILMS.steps;
      this.oilyIn = TILE_TYPES.elixir;
    } else if (this.tile?.sink && typeof Blooms !== 'undefined' && Blooms.at(this.x, this.y + this.h / 2)) this.soothe(ELIXIR_TRAIL.heals, dt);
    this.inLiquid(was, map, dt, landed);
    // catching fire, and burning (fire.js)
    if (typeof Burning !== 'undefined') Burning.check(this, map, dt);
  }

  // sinking into liquids and coming out (sink, LIQUID in config.js): a splash on stepping in from
  // anything else (warping in too) or landing in it, a wake behind it while it moves (wakes.js) and ripples while it
  // stands. one that starts in a liquid (its first update, so spawning there) is already in, without
  // a splash. only for show, so the rules never read it
  inLiquid(was, map, dt, landed) {
    const tile = this.tile;
    if (tile?.sink) {
      this.liquid = tile;
      // oily ones stick to its feet, and the rest wash that off (footprints.js)
      this.oily = tile.sheen > 0 && typeof Footprints !== 'undefined' ? FILMS.steps : 0;
      this.oilyIn = tile;
    }
    const depth = this.depthAt(map);
    if (was === null) this.sink = depth;
    // coming out's quicker, so stepping out fast doesn't leave it sunk into the shore for a moment
    this.sink = approach(this.sink, depth, depth < this.sink ? LIQUID.riseSpeed : LIQUID.sinkSpeed, dt); // utils.js
    if (!tile?.sink) return;
    const feet = this.y + this.h / 2;
    // was is last frame's tile, so wading from one tile of water to the next isn't stepping in
    if (was !== null && (landed || tile !== was)) {
      // just in front of the feet, so the drops are drawn over the body
      for (const effect of tile.splashParticles ?? []) Particles.burst(effect, this.x, feet + 1); // particles.js
      const sounds = tile.splashSounds ?? [];
      const sound = SOUNDS[sounds[Math.floor(randomBetween(0, sounds.length))]]; // sound.js
      if (sound) playSound(sound, { x: this.x, y: feet, map }, null, { rate: randomBetween(0.92, 1.08), doppler: 0 });
      this.rippleIn = 0;
    }
    // making a wake, that's instead, and one comes just after stopping, like the wake catching up.
    // moving without one (a liquid with no wake, or barely in at the shore) they come more often
    // only liquids have a surface for a wake (mud doesn't)
    const waking = tile.liquid ? Wakes.follow(this, tile, this.sink / tile.sink, dt) : 0;
    const moving = Math.hypot(this.velocity.x, this.velocity.y) > 5;
    if (moving && waking > 0.3) this.rippleIn = LIQUID.rippleStopping;
    else this.rippleIn -= dt * (moving ? LIQUID.rippleMoving : 1);
    if (this.rippleIn > 0) return;
    this.rippleIn = LIQUID.rippleEvery * randomBetween(0.8, 1.2);
    // on the floor, which is the surface, so they're drawn under everyone
    for (const effect of tile.rippleParticles ?? []) Particles.burst(effect, this.x, feet);
  }

  // how far it should be sunk in where it's standing, as a part of its height. its tile's sink, but
  // shallower near the shore, like a beach: nothing until its whole width is in, then deeper to the
  // full sink LIQUID.shore px from every edge (zelda's shallow water round deep water, but smooth).
  // the part under is drawn below its feet (drawInLiquid()), over what's in front of it, so it's also
  // never deeper than the liquid goes down the screen from them, or near the bottom shore it would
  // look sunk into the ground. I first went by the tile under the feet alone, which did exactly that
  // coming in from the bottom or a corner, and cut the body off over the sand coming in from the side
  depthAt(map) {
    const sink = this.tile?.sink;
    if (!sink) return 0;
    const full = sink * this.h;
    const cap = Math.max(full, LIQUID.shore);
    const feet = this.y + this.h / 2;
    const half = this.w / 2;
    // its width, every half tile and both edges, so no column it stands over is missed
    const across = [this.x + half];
    for (let x = this.x - half; x < this.x + half; x += TILE / 2) across.push(x);
    const down = Math.min(...across.map((x) => liquidRun(map, x, feet, 0, 1, cap)));
    const up = Math.min(...across.map((x) => liquidRun(map, x, feet, 0, -1, cap)));
    const sides = Math.min(liquidRun(map, this.x - half, feet, -1, 0, cap), liquidRun(map, this.x + half, feet, 1, 0, cap));
    return Math.min(full * Math.min(1, Math.min(down, up, sides) / LIQUID.shore), down) / this.h;
  }

  // ---------- aiming and attacking ----------

  // face towards a point. null keeps facing the same way
  aimAt(point) {
    if (!point) return;

    const dx = point.x - this.x;
    const dy = point.y - this.y;
    // how far off, for a throw (junk.js)
    this.aimDistance = Math.hypot(dx, dy);

    // too close, the angle would flick all over the place
    if (Math.hypot(dx, dy) < AIM.deadzone) return;

    this.aimAngle = Math.atan2(dy, dx);
    this.facing = directionFromAngle(this.aimAngle);
  }

  // which way its picture faces, after aimAt(): where it's aiming while it fights (swinging, drawing a
  // bow, or still in its weapon's cooldown and combo window, so it doesn't flick round between hits),
  // otherwise the way it's walking, so it never walks backwards. standing still it faces its aim,
  // apart from the player, who stays facing the last way they went (standingFacesAim, player.js). with a gun
  // or a flashlight in its paws (poses.js) it always faces where that points, or it'd be holding it out behind its back
  turn(move) {
    // EXPERIMENT(attack-poses): take out the hasPaws() bit
    const fighting = ((this.heldGun() || (typeof HeldLights !== 'undefined' && HeldLights.aims(this))) && hasPaws(this)) || this.swing || this.charge !== null || this.attackBuffer > 0 || this.comboLeft > 0;
    if (this.roll) this.facing = directionFromAngle(this.roll.angle);
    else if (!fighting && (move.x || move.y)) this.facing = directionFromAngle(Math.atan2(move.y, move.x));
    else if (!fighting && !this.standingFacesAim) this.facing = this.shownFacing;
    this.shownFacing = this.facing;
  }

  // the weapon it's using right now (its settings, makeWeapon() in weapons.js), or null. an enemy's is
  // in its file, and the player replaces this to use whatever item it's holding (player.js)
  currentWeapon() {
    return this.settings.weapon ?? null;
  }

  // swings or shoots towards where it's aiming (its weapon's attack, WEAPON_ATTACKS in weapons.js), if
  // it has a weapon and it's ready. a weapon with a combo does its next hit, or starts over if it
  // waited too long or changed weapon. just out of a roll it's the weapon's rollHit and then the rest of the
  // combo, and after dodging something it's a counter (ROLL in config.js). power is how far drawn a shot was (chargePower() in
  // weapons.js), 1 for full, and stray radians a tired arm pulls it off the aim (aimStray())
  attack(world, power = 1, stray = 0) {
    const weapon = this.currentWeapon();
    if (!weapon || this.attackCooldown > 0) return;
    // a click on an empty gun clicks once and is used up
    if (!this.loaded()) {
      this.attackBuffer = 0;
      this.outOfAmmo();
      return;
    }
    this.spendShot();
    const rolled = this.fromRoll > 0;
    if (weapon !== this.comboWeapon || this.comboLeft <= 0 || rolled) this.comboStep = 0;
    const base = poweredHit(comboHit(weapon, this.comboStep), power); // weapons.js
    let hit = wieldedHit(rolled ? { ...base, ...weapon.rollHit } : base, this.settings, rolled || this.comboStep > 0);
    if (rolled && this.counter > 0) hit.lunge *= ROLL.counterLunge;
    // and turning back on whoever it rolled past, it isn't still sliding away from them
    if (rolled && this.counter > 0) this.gliding = 0;
    if (this.counter > 0) hit = { ...hit, damage: hit.damage * ROLL.counter, stagger: hit.stagger * ROLL.counter, colour: ROLL.counterColour, counter: true };
    this.fromRoll = this.gettingUp = this.counter = 0;
    this.comboWeapon = weapon;
    this.comboStep++;
    this.comboLeft = hit.cooldown + weapon.comboWindow;
    this.attackCooldown = hit.cooldown;
    this.attackBuffer = 0;
    WEAPON_ATTACKS[hit.attack].start(this, hit, world, power, stray);
    // half charged already out of a roll, like a bow
    if (rolled && this.swing?.charging) this.swing.charge = weapon.chargeTime * ROLL.drawn;
  }

  // drawing a weapon that charges up (chargesUp() in weapons.js): it starts drawing once it's ready
  // and attack is held, walks slower while drawing (walk()), and shoots when let go, harder the longer
  // it was drawn. the player holds the mouse (controls.charge); ais leave that out and keep attacking,
  // so they let go once it's fully drawn. held past its holdTime the arm tires and the shot goes where
  // the shaking bow points (aimStray()). getting staggered or changing weapon loses the shot. its
  // drawSound plays from the start of the draw until it shoots or loses it
  updateCharge(controls, weapon, staggered, dt, world) {
    if (staggered || (this.charge !== null && this.chargeWeapon !== weapon)) {
      if (throwsJunk(this.chargeWeapon)) fumble(this, world); // junk.js
      this.stopDrawing();
      return;
    }
    const holding = controls.charge ?? (controls.attack && (this.charge ?? 0) < weapon.chargeTime);
    if (holding && this.charge !== null) {
      this.charge += dt;
    } else if (holding && this.attackCooldown === 0 && !this.loaded()) {
      // an empty bow can't be drawn. once a click, not every frame it's held
      if (controls.attack) this.outOfAmmo();
    } else if (holding && this.attackCooldown === 0) {
      // half drawn already out of a roll (ROLL in config.js)
      this.charge = this.fromRoll > 0 ? weapon.chargeTime * ROLL.drawn : 0;
      this.fromRoll = this.gettingUp = 0;
      this.chargeWeapon = weapon;
      this.drawVoice = weaponSound(this, weapon.drawSound, weapon); // weapons.js
    } else if (!holding && this.charge !== null) {
      this.attack(world, chargePower(weapon, this.charge), aimStray(weapon, this.charge));
      this.stopDrawing();
    }
  }

  // has its weapon got a shot in it? only the player's guns and bows need loading (ammo in items.js,
  // player.js). everyone else's never run out
  loaded() {
    return true;
  }

  // uses up the shot it's firing (loaded())
  spendShot() {}

  // what happens when it tries to fire an empty weapon
  outOfAmmo() {}

  // not drawing a shot any more (charge), and its drawSound is cut off
  stopDrawing() {
    this.charge = null;
    if (this.drawVoice) Sound.stop(this.drawVoice); // sound.js
    this.drawVoice = null;
  }

  // puts down whatever it's drawing or holding back, without shooting or swinging it
  loseCharge() {
    this.stopDrawing();
    if (this.swing?.charging) this.swing = null;
  }

  // the item types it's wearing (their wear setting, items.js), drawn on its body. the player and
  // enemies replace this with their own
  worn() {
    return [];
  }

  // the item type in its hand (items.js), or null. only drawn while it's attacking with it (swings.js), or
  // if it's a gun or a light (heldlights.js), and its light always shines (lighting.js).
  // a kind's own weapon (like the grunt's claws) isn't an item
  heldItem() {
    return null;
  }

  // does nobody bump into it? (npcs.js)
  passes() {
    return Boolean(this.settings.passes);
  }

  // ---------- health ----------

  // can nothing at all hurt it? the player's cheats count too (player.js)
  unhurtable() {
    return this.dead;
  }

  // hurt by something that isn't an attack, kind is a HARM.kinds name (config.js). all the show of it's here,
  // and the damage goes last, like hitWith() (weapons.js)
  harm(damage, kind) {
    if (this.unhurtable()) return;
    const how = HARM.kinds[kind];
    if (!this.inPreview) DamageNumbers.add(this, damage, Boolean(this.camera), false, how.number); // weapons.js
    if (how.bleeds) this.burstParticles(this.hitParticles);
    for (const effect of how.particles) this.burstParticles(effect);
    if (this.settings.squashes !== false) this.squash = COMBAT.squashTime;
    this.freeze(how.stop);
    if (how.shake) this.camera?.shake(...how.shake);
    weaponSound(this, how.sound, how);
    if (this.camera && this.ouchIn === 0) {
      weaponSound(this, this.settings.hurtSound);
      this.ouchIn = how.ouch;
    }
    this.harmed = how;
    this.glowFor = how.glow.time;
    this.hurt(damage);
  }

  // damage by the second, a frame's worth: it adds up till smart() takes it off
  sear(damage, kind) {
    this.sore.damage += damage;
    this.sore.kind = kind;
    this.sore.more = true;
  }

  // takes off what's added up, in whole numbers a beat apart (HARM), and whatever's left once it stops, so it
  // comes to exactly the same in the end
  smart() {
    const { damage, kind, more } = this.sore;
    this.sore.more = false;
    if (damage === 0 || (more && (damage < HARM.least || this.soreIn > 0))) return;
    const off = more ? Math.floor(damage) : damage;
    this.sore.damage = damage - off;
    this.soreIn = HARM.beat;
    // too little left over to make a show of
    if (off < 1) this.hurt(off);
    else this.harm(off, kind);
  }

  // anything can call this. only the health: attacks go through hitWith() (weapons.js) and the rest harm()
  hurt(amount) {
    if (this.unhurtable()) return;
    this.health -= amount;
    this.hurtTimer = this.settings.hurtFlashTime;
    if (this.health <= 0) {
      this.health = 0;
      // still flying, it dies when it lands (flyOn() in weapons.js)
      if (!this.flung) this.die();
    }
  }

  // the hit stop: stands still for `seconds` after hitting or being hit (a weapon's hitStop, weapons.js)
  //
  // multiplayer: this is the pause you feel when you hit something. it only freezes the two characters
  // involved, never the world, so it's fine for everyone else. the trouble is lag: whoever runs the
  // rules decides the hit, so by the time your computer hears about it you've already walked on, and
  // the freeze would snap you back. the usual fix is to guess the hit on your own computer straight
  // away (and freeze there), then correct if the server disagrees. getting hit by an enemy is the same
  // the other way round. either way, keep the freezes short (COMBAT.killHitStop, config.js, is the
  // longest)
  freeze(seconds) {
    this.frozen = Math.max(this.frozen, seconds);
  }

  // heals up to max health. anything can call this: tiles, potions...
  heal(amount) {
    if (this.dead) return;
    this.health = Math.min(this.maxHealth, this.health + amount);
  }

  // heals it a bit at a time, `rate` a second for dt of them (elixir), a small heart coming off it now and then, either side
  // in turn, while there's anything to heal
  soothe(rate, dt) {
    if (!(rate > 0) || this.dead || this.health >= this.maxHealth) return;
    this.heal(rate * dt);
    this.heartIn -= dt;
    if (this.heartIn > 0 || this.roll || this.inPreview || typeof Particles === 'undefined') return;
    this.heartIn = HEAL.soak; // config.js
    this.heartSide *= -1;
    // from just in front of the feet, so they rise over the body and not behind
    const down = feetBelowCentre(this.settings) + 24;
    Particles.burst('healing-small', this.x + this.heartSide * 27, this.y + down, { height: down + 6, along: this.velocity });
  }

  // runs at 0 health. the player and enemies replace this with their own
  die() {
    this.dead = true;
  }

  // a particle effect (a PARTICLE_EFFECTS name or null, particles.js) bursting out of the middle of
  // its body, fanned out towards angle (radians), or all round if that's left out. the picture and
  // bits shapes use its picture if the effect hasn't got one
  burstParticles(effect, angle) {
    if (!effect) return;
    const down = feetBelowCentre(this.settings);
    Particles.burst(effect, this.x, this.y + down, { height: this.drawnUp(), angle, img: this.settings.img });
  }

  // ---------- drawing ----------

  // world positions (inside camera.begin/end). npcs have their own (npc.js). the game draws health
  // bars later instead (healthBar false, sketch.js), over the light, fog and glowing paint
  draw(healthBar = true) {
    this.drawBehind();
    this.drawBody();
    // health bar once it's been hurt
    if (healthBar && this.trailHealth < this.maxHealth) this.drawHealthBar();
    this.drawHeld();
  }

  // the swing it's doing, or the last one while its weapon's still out, as it's drawn (drawnSwing() in
  // swings.js), or null. only for drawing
  swinging() {
    return drawnSwing(this.swing ?? this.follow);
  }

  // what's in its hands that the body's in front of, before drawBody(): a weapon swung up the screen, and
  // the far side of a slash
  drawBehind() {
    this.drawSmear();
    const swing = this.swinging();
    const bow = this.bowBehind();
    if (bow) this.drawBowHeld(bow);
    if (!swing) return;
    push();
    translate(0, this.sunkBy(this.h));
    swing.draw(true);
    pop();
  }

  // the swing (swings.js) and the bow it's drawing (weapons.js). they go down with the body in a liquid,
  // so they stay in its hands. only how they look: what they hit doesn't change
  drawHeld() {
    push();
    translate(0, this.sunkBy(this.h));
    this.swinging()?.draw();
    pop();
    const bow = this.bowHeld();
    if (bow && !this.bowBehind()) this.drawBowHeld(bow);
    const gun = this.heldGun();
    if (gun && !gunBehind(this)) this.drawGunHeld(gun);
    const light = this.heldLight();
    if (light && !light.behind) this.drawLightHeld(light);
    this.drawJunkHeld();
    this.drawPawsOver();
  }

  // only the weapon or light in its hands, with no slash or paws, for its shadow (Lighting.things()). a
  // gun or light held behind it is drawn with its body already (drawBody())
  drawWeapon() {
    const swing = this.swinging();
    const bow = this.bowHeld();
    const gun = this.heldGun();
    const light = this.heldLight();
    if (swing) {
      push();
      translate(0, this.sunkBy(this.h));
      drawSwungWeapon(swing); // swings.js
      pop();
    }
    if (bow) this.drawBowHeld(bow);
    if (gun && !gunBehind(this)) this.drawGunHeld(gun);
    if (light && !light.behind) this.drawLightHeld(light);
    this.drawJunkHeld();
  }

  // the junk it's holding over its head to throw (junk.js)
  drawJunkHeld() {
    if (this.charge === null || !throwsJunk(this.chargeWeapon)) return;
    push();
    translate(0, this.sunkBy(this.h));
    drawHeldJunk(this);
    pop();
  }

  // how far from its middle that can reach, px, or 0 with nothing out
  weaponReach() {
    if (this.dead) return 0;
    const out = this.swinging()?.weapon.reach ?? 0;
    return out || (this.charge !== null && throwsJunk(this.chargeWeapon)) || this.bowHeld() || this.heldGun() || this.heldLight() ? out + TILE * 2 : 0;
  }

  // the bow in its hands (bowOut() in poses.js), or null, and the same only when it's aimed up the screen,
  // behind them like a gun is
  // EXPERIMENT(attack-poses): take out the bowOut() line, and bowBehind() and what uses it
  bowHeld() {
    if (throwsJunk(this.charge === null ? this.currentWeapon() : this.chargeWeapon)) return null; // junk.js
    if (typeof bowOut !== 'undefined') return bowOut(this);
    return this.charge === null ? null : { weapon: this.chargeWeapon, seconds: this.charge, since: null };
  }

  bowBehind() {
    return ATTACK_POSES && Math.sin(this.aimAngle) < -0.4 ? this.bowHeld() : null;
  }

  drawBowHeld(bow) {
    push();
    translate(0, this.sunkBy(this.h));
    hideBehindWalls(this, TILE * 2); // swings.js
    drawDrawnBow(this, bow);
    pop();
  }

  // its paws and arms again, over what they're holding (poses.js). drawBody() draws them too, so they're lit
  // and shadowed with the rest of it
  // EXPERIMENT(attack-poses): take it out, and its call in drawHeld()
  drawPawsOver() {
    const { h, bottom, squash } = this.bodyShape();
    const posed = typeof posedPicture !== 'undefined' ? posedPicture(this, squash) : null;
    if (!posed) return;
    push();
    translate(0, this.sunkBy(h));
    hideBehindWalls(this, TILE * 2); // swings.js
    this.blink();
    drawPose(posed.over, this.x, bottom);
    pop();
  }

  // the gun it's holding (isGun() in guns.js), always drawn in its hands, or null. not once it's dead
  heldGun() {
    const weapon = this.dead || this.rolling() || this.flung || this.fall ? null : this.currentWeapon();
    return typeof isGun !== 'undefined' && isGun(weapon) ? weapon : null;
  }

  // the gun in its hands, going down with it in a liquid like a swing
  drawGunHeld(gun) {
    push();
    translate(0, this.sunkBy(this.h));
    hideBehindWalls(this, TILE * 2); // swings.js
    drawGun(this, gun); // guns.js
    pop();
  }

  // the flashlight, torch or lantern it's holding up (HeldLights.at() in heldlights.js), or null
  heldLight() {
    return typeof HeldLights !== 'undefined' ? HeldLights.at(this) : null;
  }

  // that in its hand, like a gun. rolling, it still shines but its paws are tucked away
  drawLightHeld(light) {
    if (this.rolling()) return;
    push();
    translate(0, this.sunkBy(this.h));
    hideBehindWalls(this, TILE * 2); // swings.js
    HeldLights.draw(this, light);
    pop();
  }

  // px it's drawn lower than where it stands, sunk into a liquid and bobbing (drawInLiquid()), with
  // its body h px tall. under half a pixel in is out, so coming out ends cleanly
  sunkBy(h) {
    const sunk = this.sink * h;
    return sunk >= 0.5 ? sunk + liquidBob() : 0;
  }

  // how high over the floor at its feet something on its body or in its hands is drawn now, px: up on dry land (its
  // middle if that's left out), lower in a liquid. under 0 is below the surface. whatever comes off them starts from
  // here (shots, flashes, particles), never from feetBelowCentre() alone, or in a liquid it comes out over their head
  drawnUp(up = feetBelowCentre(this.settings)) {
    return up - this.sunkBy(this.h);
  }

  // what its picture shows now (CHARACTER_STATES) and how many seconds it's been doing it, for its
  // animation: dead, rolling, hurt, attacking (swinging, or drawing a bow), walking or standing.
  // another swing starts the attack over. only for drawing, so it goes by the page's clock
  artState() {
    // one with its own picture for the attack it's doing doesn't drop its arms for being hit
    const blow = this.swing instanceof Leap ? 'leap' : this.swing instanceof Slam ? 'slam' : 'attack';
    const own = this.swing && blowFrames(this.settings, blow) > 0;
    const throwing = throwFrame(this); // junk.js
    const state = this.dead ? 'death' : this.rolling() ? 'roll' : this.hurtTimer > 0 && !own ? 'hurt' : own ? blow : this.swing || this.charge !== null || throwing !== null ? 'attack' : this.walking ? 'walk' : 'idle';
    const now = millis() / 1000;
    if (state !== this.shown?.state || (state === 'attack' && this.swing !== this.shown.swing)) this.shown = { state, swing: this.swing, since: now };
    // on the roll's own clock, so it's a ball for just as long as it's rolling
    if (state === 'roll') return { state, time: this.roll?.time ?? ROLL.time + ROLL.getUp - this.gettingUp };
    if (own && state === blow) return { state, time: blowTime(this.swing, characterArt(this.settings, blow)) };
    if (throwing !== null && state === 'attack') {
      const art = characterArt(this.settings, state);
      if (art?.frames === THROW_POSE.frames) return { state, time: (throwing + 0.5) / art.fps };
    }
    return { state, time: state === 'walk' ? this.walkedFor() : now - this.shown.since };
  }

  // seconds it's been walking, slower on slow ground (walk()). it carries on whatever else it does on the
  // way, so its legs don't miss a step
  walkedFor() {
    return this.walkTime;
  }

  // the picture its steps are timed by, or the player's without one
  walkArt() {
    return this.settings.walkImage?.fps ? this.settings.walkImage : PLAYER.walkImage;
  }

  // the health bar over its head, in healthBarColour, with the health it just lost as a light trail
  // that drains away (trailHealth). UI_ART's healthBar and healthFill (config.js) replace the dark
  // back and the colour. it goes down with the head in a liquid (drawInLiquid())
  drawHealthBar() {
    // all in whole art px (onArtGrid() in art.js), and some left for as long as there's any
    const px = ART_SCALE;
    const w = onArtGrid(this.w + 8);
    const x = onArtGrid(this.x - w / 2);
    const y = onArtGrid(this.y - this.h / 2 + this.sink * this.h - this.air) - 10;
    const part = (health) => (health > 0 ? Math.max(px, onArtGrid(w * (health / this.maxHealth))) : 0);
    noStroke();
    if (!drawArtBox(uiArt('healthBar'), x - px, y - px, w + px * 2, px * 4)) { // art.js
      fill(0, 0, 0, 160);
      rect(x, y - px, w, px * 4);
      rect(x - px, y, px, px * 2);
      rect(x + w, y, px, px * 2);
    }
    fill(255, 255, 255, 200);
    rect(x, y, part(this.trailHealth), px * 2);
    const left = part(this.health);
    if (!drawArtBox(uiArt('healthFill'), x, y, left, px * 2)) {
      fill(this.settings.healthBarColour);
      rect(x, y, left, px * 2);
    }
  }

  // the rolls it's got breath for, over its health bar, so you needn't look away from a fight to see them
  // only while it matters: in a fight, or just rolled, and not once they're all back
  drawBreath() {
    if (this.breath >= ROLL.breaths || !(this.roll || this.rollCooldown > 0 || this.fighting > 0 || this.winded > 0)) return;
    const [w, h, gap] = [10, 4, 2];
    const shake = this.winded > 0 ? Math.round(Math.sin(this.winded * 60) * 2) : 0;
    const across = ROLL.breaths * (w + gap) - gap;
    const left = onArtGrid(this.x - across / 2 + shake);
    const y = onArtGrid(this.y - this.h / 2 + this.sink * this.h - this.air) - 20;
    noStroke();
    fill(0, 0, 0, 160);
    rect(left - ART_SCALE, y - ART_SCALE, across + ART_SCALE * 2, h + ART_SCALE * 2);
    for (let i = 0; i < ROLL.breaths; i++) {
      const x = left + i * (w + gap);
      const full = constrain(this.breath - i, 0, 1);
      fill(full === 1 ? uiLook().accent : 'rgba(255, 255, 255, 0.55)');
      rect(x, y, onArtGrid(w * full), h);
    }
  }

  // how far it's wound up a swing that's held back (MeleeSwing.holdBack()), under its feet: white filling up, then a
  // flash and your accent colour once waiting any longer does nothing. a click doesn't show it. before that, the head
  // start it's got (warmth), going faint as it runs out
  drawWindup() {
    if (this.currentWeapon()?.parry > 0) return drawParryBar(this); // pan.js
    const s = this.swing;
    const charging = s?.charging && s.charge >= 0.05;
    if (!charging && !(this.warmFor > 0 && holdsBack(this.currentWeapon()))) return;
    const power = charging ? s.power : this.warmth;
    const full = charging ? s.charge - s.weapon.chargeTime : -1;
    const flash = full >= 0 && full < SWING.flash;
    this.drawFeetBar(power, flash ? 255 : full >= 0 ? uiLook().accent : 'rgba(255, 255, 255, 0.55)', flash ? 2 : 0, charging ? 1 : Math.min(1, this.warmFor));
  }

  // a little bar under its feet, `part` of it full (0 to 1), grown px bigger all round
  drawFeetBar(part, colour, grown = 0, alpha = 1) {
    const [w, h] = [40, 4];
    const x = onArtGrid(this.x) - w / 2;
    const y = onArtGrid(this.y + this.h / 2) + 10;
    const edge = ART_SCALE + grown;
    push();
    drawingContext.globalAlpha *= alpha;
    noStroke();
    fill(0, 0, 0, 160);
    rect(x - edge, y - edge, w + edge * 2, h + edge * 2);
    fill(colour);
    rect(x - grown, y - grown, onArtGrid(w * part) + grown * 2, h + grown * 2);
    pop();
  }

  // the body, what it's wearing and which way it's facing, in world positions (inside camera.begin/end).
  //
  // shortcut: the placeholder rectangle is its hitbox (bodyBox()), so you see exactly what attacks hit,
  // squashed while rolling (one with a look rolls up instead, lookRollArt() in looks.js). a picture is drawn at its own size instead (drawCharacter()), so with one
  // you can't see the hitbox. dev mode's Character hitboxes tick shows it (drawHitboxes())
  //
  // just hit, it's squashed wide and short on its feet (COMBAT.squash), and while it can't be hit
  // again (invincible, or safe) it blinks see-through
  drawBody() {
    const { w, h, bottom, squash } = this.bodyShape();
    const { state, time } = this.artState();
    // dead with no deathImage, it's gone (drawCharacter()), and so's its ring in a liquid
    if (state === 'death' && !characterArt(this.settings, 'death')) return;
    // with its paws on what it's holding. EXPERIMENT(attack-poses): take it out, and posed below
    const turn = this.spun();
    const posed = typeof posedPicture !== 'undefined' && !turn ? posedPicture(this, squash) : null;
    const plain = () => drawCharacter(this.settings, this.x, bottom - h / 2, { w, h, facing: this.facing, hurt: this.hurtTimer > 0, worn: this.worn(), state, time, posed: posed?.body, turn });
    // with the paint paintballs have left on it (guns.js)
    const draw = this.paint ? () => drawPainted(this, plain, this.paintedLook(bottom, squash, state, time, posed, turn)) : plain;
    const lit = () => this.drawWarmth(draw, bottom);
    push();
    this.blink();
    // a gun aimed up the screen is behind them (drawHeld() draws it in front otherwise)
    const gun = this.heldGun();
    if (gun && gunBehind(this)) this.drawGunHeld(gun);
    const light = this.heldLight();
    if (light?.behind) this.drawLightHeld(light);
    // worldMap is the game's (sketch.js), fine for drawing since that's only ever this computer's
    const down = this.sunkBy(h);
    if (down) drawInLiquid(this.liquid, this.x, bottom, w, this.sink * h, down, lit, worldMap);
    else lit();
    pop();
  }

  // the player's lights up after a potion (player.js)
  drawWarmth(draw) {
    draw();
  }

  // what drawPainted() (guns.js) needs to know about how it's drawn now
  paintedLook(feet, { cols, rows }, state, time, posed, turn) {
    const art = characterArt(this.settings, state);
    const at = (art) => (art?.img ? `${pictureId(art.img)}.${artLoaded(art) ? artFrame(art, time) : 'loading'}` : `${this.settings.colour} ${this.hurtTimer > 0}`);
    const worn = this.worn().map((type) => `${type.name} ${at(getArt(type.wornImage, 'item', type.name))}`);
    const look = [posed ? pictureId(posed.body) : at(art), this.facing.x, this.facing.y, cols, rows, turn, worn].join(' ');
    return { look, x: this.x, feet, odd: !posed && artLoaded(art) && (frameSize(art).w + cols) % 2 !== 0 };
  }

  // the blur of a roll's smeared back over where it's just been (roll.trail), fading as it lands
  drawSmear() {
    if (!this.roll || !this.settings.hasLook || !lookRollArt(this.settings.look) || this.sunkBy(this.h)) return;
    const { trail, time } = this.roll;
    const { count, gap, alpha } = ROLL.smear;
    // not while it's still crouching into it, which would only double its face
    if (time < gap * 2) return;
    const { w, h, bottom } = this.bodyShape();
    push();
    const solid = drawingContext.globalAlpha * alpha * (1 - (time / ROLL.time) ** 3);
    for (let i = count; i > 0; i--) {
      const at = trail.findLast((spot) => spot.time <= time - i * gap);
      if (!at) continue;
      drawingContext.globalAlpha = solid * (1 - (i - 1) / count);
      drawCharacter(this.settings, at.x, bottom - h / 2 + at.y - this.y, { w, h, facing: this.facing, state: 'roll', time });
    }
    pop();
  }

  // how it's drawn now, squashed by a hit, a roll or winding up: w and h, its feet (bottom), and
  // how many art px wider and shorter that is (squash). always whole ones, so its px stay one size and on the grid
  // (squashedFrame() in art.js)
  bodyShape() {
    const body = this.bodyBox();
    // its roll's drawn that low already
    const tall = this.roll && this.settings.hasLook && lookRollArt(this.settings.look) ? this.h : body.h;
    const by = this.flung && !this.flung.down ? flungSquash(this.flung) : COMBAT.squash * (this.squash / COMBAT.squashTime) + this.coiled(); // weapons.js
    // an even number of columns, half each side
    const cols = 2 * Math.round((this.w * by) / ART_SCALE / 2);
    const rows = Math.round((this.h - tall * (1 - by)) / ART_SCALE);
    return { w: this.w + cols * ART_SCALE, h: this.h - rows * ART_SCALE, bottom: body.y + body.h - this.air, squash: { cols, rows } };
  }

  // which way round it is, head over heels through the air (fling() in weapons.js), 0 to FRAME_TURNS (art.js). 0 is upright
  spun() {
    const turn = Math.round((this.flung ?? this.fall)?.turned * FRAME_TURNS) % FRAME_TURNS || 0;
    return turn < 0 ? turn + FRAME_TURNS : turn;
  }

  // how squashed an enemy with a tell (enemies.js) is, crouching down over its windup and springing up out of
  // it into the blow
  coiled() {
    const s = this.settings.tell ? this.swing : null;
    if (!s) return 0;
    // one whose picture crouches by itself (blowFrames()) only needs a bit more
    const by = ['attack', 'slam', 'leap'].includes(this.shown?.state) && blowFrames(this.settings, this.shown.state) ? 0.3 : 1;
    return by * (s.windingUp ? COMBAT.coil * easeOut(1 + s.time / s.weapon.windup) : -COMBAT.coil * 0.6 * (1 - s.time / s.weapon.swingTime)); // swings.js
  }

  // see-through every other moment while it can't be hit. inside a push()
  blink() {
    const blinking = Math.max(this.invincible, this.safe);
    if (blinking > 0 && Math.floor(blinking * 12) % 2 === 0) drawingContext.globalAlpha *= 0.35;
  }

  // where drawBody() puts its picture's top left, world px (drawArt() in art.js rounds the same way),
  // or null with no picture. the light map lines its light up with it (Lighting.things())
  pictureCorner() {
    const art = characterArt(this.settings, this.shown?.state ?? 'idle');
    if (!artLoaded(art)) return null;
    const { bottom, squash } = this.bodyShape();
    const frame = frameSize(art);
    return { x: Math.round(this.x) + Math.round((-(frame.w + squash.cols) * art.scale) / 2), y: Math.round(bottom) + Math.round(-(frame.h - squash.rows) * art.scale) };
  }

  // how far from its middle (x, y) drawing it can reach, world px: its picture or body, its swing or
  // bow being drawn (a tile), and a tile spare for squashing, sinking and bobbing. the game draws only
  // the ones this near the screen (sketch.js)
  drawnReach() {
    const size = characterDrawnSize(this.settings);
    const held = Math.max(this.swinging()?.weapon.reach ?? 0, this.charge !== null || this.heldGun() || this.heldLight() ? TILE : 0);
    return Math.max(this.w, this.h, size?.w ?? 0, size?.h ?? 0) + held + TILE;
  }
}

// dev mode's red box round each one's hitbox (bodyBox()), a screen px wide at any zoom
function drawHitboxes(characters, camera) {
  noFill();
  stroke(255, 40, 40);
  strokeWeight(1 / camera.zoom);
  for (const c of characters) {
    if (c.dead) continue;
    const box = c.bodyBox();
    rect(box.x, box.y, box.w, box.h);
  }
  noStroke();
}

// what a character's picture shows (Character.artState()), and the picture setting for each
// (PLAYER, ENEMY_DEFAULTS, NPC_DEFAULTS). any that's null uses image, apart from death
const CHARACTER_STATES = {
  idle: 'image',
  walk: 'walkImage',
  attack: 'attackImage',
  slam: 'slamImage',
  leap: 'leapImage',
  hurt: 'hurtImage',
  roll: 'rollImage',
  death: 'deathImage',
};

// the picture (art.js) for a character doing `state`, or null for none. one with a look (looks.js)
// uses that instead, played at its own picture's speed for `state` (lookArt()), and has none dead
function characterArt(settings, state) {
  const setting = settings[CHARACTER_STATES[state]] ?? (state === 'death' ? null : settings.image);
  if (settings.hasLook) return state === 'death' ? null : (state === 'roll' && lookRollArt(settings.look)) || lookArt(settings.look, setting);
  return getArt(setting, 'character', settings.name);
}

// an attack's sheet (attackImage, slamImage, leapImage) with 8 frames goes by the attack instead of the clock, so it always
// lands on the right one: 4 winding up, 2 coming down (or in the air) and 2 on the ground, or 4 winding up and 4 for a
// swing's sweep. with 16, the second 8 are its backhand. how many it has, or 0 if it isn't one of those
function blowFrames(settings, state) {
  if (settings.hasLook || !settings[CHARACTER_STATES[state]]) return 0;
  const frames = characterArt(settings, state)?.frames;
  return frames === 8 || frames === 16 ? frames : 0;
}

// how many seconds into sheet `art` swing s is
function blowTime(s, art) {
  const { windup, swingTime } = s.weapon;
  const drop = s instanceof Slam ? s.drop : swingTime;
  const part = (from, over, frames) => Math.min(frames - 1, Math.floor(((s.time - from) / over) * frames));
  let frame = s.windingUp ? part(-windup, windup, 4) : 4 + part(0, drop, s instanceof Slam ? 2 : 4);
  if (s.landed) frame = 6 + part(s.landed.time, (swingTime - drop) * 1.4, 2);
  if (art.frames === 16 && s.backhand) frame += 8;
  return (frame + 0.5) / art.fps;
}

// its picture's size standing still in game px ({ w, h }), or null for none or not loaded yet
function characterDrawnSize(settings) {
  return artDrawnSize(characterArt(settings, 'idle'));
}

// where each wear place (WEAR_PLACES in items.js) goes on the placeholder body, as the top and bottom
// of a band across it, in parts of its height from the top. accessories go down its side instead
const WORN_BANDS = {
  head: [0, 0.26],
  body: [0.3, 0.62],
  legs: [0.62, 0.86],
  feet: [0.86, 1],
};

// a character's body (its picture, or a placeholder rectangle) with what it's wearing on top. the
// placeholder also gets a dot towards whichever of the 8 directions it's facing, to show which sprite
// it would use. settings is PLAYER or an enemy or npc type, and x, y its middle. Character.drawBody()
// draws it on the map, and the inventory and the editor's enemy and npc boxes draw big ones
// (CharacterPreview, inventory.js).
//   facing  { x, y } each -1 to 1 (Character.facing), normally down
//   hurt    flash its hurtColour
//   worn    item types it's wearing (Character.worn())
//   w, h    its size, normally its width and height (a roll squashes it, Character.drawBody())
//   state   what it's doing, a CHARACTER_STATES name, and time the seconds it's been doing it, which
//           pick its picture and frame (characterArt()). dead with no deathImage draws nothing
//   posed   its posedPicture() (poses.js) to draw instead of its picture, or null
//   turn    which way round it is (Character.spun()), about its body's middle
//
// pictures go on at their own size with their bottom middle on the body's, squashed like the body
// when w and h are, so art can be any size. worn things with a wornImage go on top the same way, in
// the same frame and direction, so a sheet drawn to match the body's lines up (a paper doll)
function drawCharacter(settings, x, y, { facing = { x: 0, y: 1 }, hurt = false, worn = [], w = settings.width, h = settings.height, state = 'idle', time = 0, posed = null, turn = 0 } = {}) {
  // top left, rounded to whole pixels so the edges are sharp
  const left = Math.round(x - w / 2);
  const top = Math.round(y - h / 2);
  const bottom = y + h / 2;
  const squash = { cols: Math.round((w - settings.width) / ART_SCALE), rows: Math.round((settings.height - h) / ART_SCALE), turn, middle: Math.round(h / 2 / ART_SCALE) };
  const art = characterArt(settings, state);
  if (state === 'death' && !art) return;

  // EXPERIMENT(attack-poses): take out posed, so it's always drawArt()
  const pictured = posed ? drawPose(posed, x, bottom) : drawArt(art, x, bottom, { time, facing, squash }); // poses.js, art.js
  if (!pictured) {
    stroke(settings.outline);
    strokeWeight(2);
    fill(hurt ? settings.hurtColour : settings.colour);
    push();
    translate(Math.round(x), Math.round(y));
    if (turn) rotate((turn / FRAME_TURNS) * TWO_PI);
    rect(left - Math.round(x), top - Math.round(y), w, h);
    pop();
  }

  // worn things: their wornImage over the body, or on the placeholder a band in their colour (or their
  // icon stretched over the band), accessories as gems down the side. a picture with nothing for it
  // shows nothing, since a band would look wrong over real art
  let accessories = 0;
  for (const type of worn) {
    if (drawArt(getArt(type.wornImage, 'item', type.name), x, bottom, { time, facing, squash })) continue;
    if (pictured) continue;
    stroke(0, 0, 0, 90);
    strokeWeight(1);
    fill(type.fill);
    const band = WORN_BANDS[type.wear];
    if (band) {
      const bandTop = top + Math.round(band[0] * h);
      const bandH = Math.round((band[1] - band[0]) * h);
      if (type.img) image(type.img, left - 1, bandTop, w + 2, bandH);
      else rect(left - 1, bandTop, w + 2, bandH, 2);
    } else {
      // accessories: little gems down its right side, from the waist
      circle(left + w, top + Math.round(h * 0.45) + accessories * 7, 6);
      accessories++;
    }
  }
  // the facing dot is only for the placeholder, a picture would show which way it's facing itself
  if (pictured) return;
  noStroke();
  fill(settings.outline);
  circle(Math.round(x + facing.x * w * 0.3), Math.round(y + facing.y * h * 0.3), 8);
}

// ---------- in a liquid ----------

// px from x, y (world px) along dx, dy (one of them 1 or -1) to the edge of the liquid it's in, up to
// cap. 0 if x, y isn't in a liquid (Character.depthAt())
function liquidRun(map, x, y, dx, dy, cap) {
  let col = map.colAt(x);
  let row = map.rowAt(y);
  if (!map.get(col, row)?.sink) return 0;
  // to the far side of this tile, then a tile at a time
  let run = dx > 0 ? (col + 1) * TILE - x : dx < 0 ? x - col * TILE : dy > 0 ? (row + 1) * TILE - y : y - row * TILE;
  while (run < cap) {
    col += dx;
    row += dy;
    if (!map.get(col, row)?.sink) break;
    run += TILE;
  }
  return Math.min(run, cap);
}

// how far the surface bobs up and down now (LIQUID.bob), the same for everyone
function liquidBob() {
  return Math.sin((millis() / 1000) * Math.PI * 2 * LIQUID.bobSpeed) * LIQUID.bob;
}

// a character sunk `sunk` px into a liquid (a tile with sink, tiles.js), its feet's middle at x,
// surface and its body w px wide. draw() draws the character standing there. like swimming and wading
// in most top down games, the tiles are the surface, so it's drawn lower (down px, Character.sunkBy(),
// bobbing), and cut off where it meets the surface at its feet: a ring round the body (a circle seen
// at the game's angle), so the cut dips in the middle, along the front of the ring. the ring's only
// over the map's liquid tiles, so it never hangs round them on the shore. in order:
//   1. the back of the ring, behind the body
//   2. the part under, seen through the liquid (clarity) in strips that wobble sideways, squashed a
//      bit shorter (LIQUID.refract, config.js), and only over the map's liquid tiles so it never
//      shows through the shore. being see-through, the liquid's own colour behind it tints it
//   3. the part above, cut off along the front of the ring
//   4. the front of the ring, then a glowing liquid's light on whoever's in it
// it's all clipping on the canvas, so it works on any picture or
// the placeholder. push() and pop() round each clip, since they also put p5's colours back. clipTo is
// which tiles its ring and the part under stop at (TileMap.clipToLiquid()): the ones you sink into, or
// 'liquid' for something floating (a dropped item, inventory.js)
function drawInLiquid(liquid, x, surface, w, sunk, down, draw, map, clipTo = 'sink') {
  const ctx = drawingContext;
  const now = millis() / 1000;
  const rx = (w * LIQUID.ringWidth) / 2;
  const ry = rx * LIQUID.ringSquash;
  // px, past anything a character draws
  const far = 500;
  // everything above the surface (to = surface - far) or under it (to = surface + far)
  const clipAt = (to) => {
    ctx.beginPath();
    ctx.moveTo(x - far, surface);
    // through the bottom of the ring
    ctx.ellipse(x, surface, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(x + far, surface);
    ctx.lineTo(x + far, to);
    ctx.lineTo(x - far, to);
    ctx.clip();
  };
  const palette = Surface.palette(liquid); // surface.js
  const [r, g, b] = hexToRgb(liquid.surfaceColour); // particles.js
  // the ring fades out over the last few px of coming out, rather than vanishing
  const showing = Math.min(1, sunk / 6);
  // a picture px at a time in the liquid's own colours (Surface.arc()), like its wake
  const ring = (from, to, tone) => {
    push();
    map.clipToLiquid({ left: x - rx - 2, right: x + rx + 2, top: surface - ry - 2, bottom: surface + ry + 2 }, clipTo); // tilemap.js
    ctx.globalAlpha *= showing;
    ctx.fillStyle = palette.css[tone];
    Surface.arc(x, surface, rx, ry, from, to);
    pop();
  };

  ring(Math.PI, Math.PI * 2, 'mid');
  if (liquid.clarity > 0) {
    push();
    map.clipToLiquid({ left: x - w, right: x + w, top: surface, bottom: surface + sunk }, clipTo);
    clipAt(surface + far);
    ctx.globalAlpha *= liquid.clarity;
    drawWobbling(surface, sunk, down, draw);
    pop();
  }
  push();
  clipAt(surface - far);
  translate(0, down);
  draw();
  pop();
  ring(0, Math.PI, 'foam');

  if (!liquid.glow) return;
  push();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(x, surface);
  ctx.scale(rx * 1.1, rx * 0.9);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.25 * showing})`);
  light.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  pop();
}

// draw() seen through a liquid from surface down sunk px, all of it drawn down px lower: in strips
// LIQUID.strip px tall that wobble sideways, the wave moving down from the surface, squashed a bit
// shorter (LIQUID.refract). for what's under (drawInLiquid(), and sunk items in inventory.js), inside
// whatever clip they're in
function drawWobbling(surface, sunk, down, draw) {
  const ctx = drawingContext;
  const now = millis() / 1000;
  for (let top = surface; top < surface + sunk; top += LIQUID.strip) {
    push();
    ctx.beginPath();
    ctx.rect(-1e5, top, 2e5, LIQUID.strip);
    ctx.clip();
    // whole picture px, so the art stays on its grid
    translate(Math.round((Math.sin(now * 4 - (top - surface) * 0.5) * LIQUID.wobble) / ART_SCALE) * ART_SCALE, surface);
    scale(1, LIQUID.refract);
    translate(0, down - surface);
    draw();
    pop();
  }
}

// ---------- remains ----------

// what's left of an enemy that died for good, playing its deathImage where it fell (Enemy.die(),
// enemy.js), then fading. only for show, like particles: sketch.js sorts them in with the characters,
// moves them on, and forgets them on changing map. after the animation (one that doesn't loop) they
// stay `linger` seconds, then fade over `fade`
const REMAINS = { linger: 4, fade: 1 };

const Remains = {
  // each { art, x, bottom, facing, age }
  list: [],

  add(character) {
    const art = characterArt(character.settings, 'death');
    if (art) this.list.push({ art, x: character.x, bottom: character.y + character.h / 2, facing: { ...character.facing }, age: 0 });
  },

  update(dt) {
    for (const r of this.list) r.age += dt;
    this.list = this.list.filter((r) => r.age < this.lasts(r));
  },

  lasts(r) {
    return (r.art.loop ? 0 : artLength(r.art)) + REMAINS.linger + REMAINS.fade;
  },

  draw(r) {
    push();
    drawingContext.globalAlpha *= Math.min(1, (this.lasts(r) - r.age) / REMAINS.fade);
    drawArt(r.art, r.x, r.bottom, { time: r.age, facing: r.facing });
    pop();
  },

  clear() {
    this.list = [];
  },
};
