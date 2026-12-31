// the enemy catalogue: every kind of enemy and how it behaves. each kind is a file in
// assets/squimble-quest/enemies/, like enemies/grunt.json, listed in enemies/index.json
// (datafiles.js), and the behaviour they can pick from (ais, what happens when they die) is code in
// here. works like objects.js. you place them in the editor's Enemies tab. each one appears at its spawn the first time you visit a map, and then
// the map remembers it as you left it (defeated ones stay gone, hurt ones stay hurt) until you reload
// or open the editor (loadMap(), sketch.js).
//
// ============================== how to make an enemy ==============================
//
// make a file named after it in enemies/ (copying one that's close is easiest), with only the
// settings that are different from ENEMY_DEFAULTS, and add its name to enemies/index.json.
// enemies/slime.json could be:
//   { "width": 30, "height": 24, "maxHealth": 40, "speed": 70, "colour": "#6cc56b", "ai": "smart" }
//
//   width, height          its hitbox in px, what attacks hit. a sprite can be any size over it
//   feetWidth, feetHeight  the bit at the bottom that bumps into walls
//   printSize              how big its footprints are, times the squimble's, or null to go by feetWidth
//                          (footprints.js). 0 leaves none
//   oozes                  how much goo it leaves on the floor wherever it goes, and bleeds and dies into (goo.js). 0
//                          none, 1 plenty
//   gait                   how fast each frame of its walkImage goes, times its speed, for one that hauls itself along
//                          instead of walking evenly, like [0.3, 1.5, 2.1, 1.3, 0.5, 0.3]. about 1 on average. null is even
//   stepSounds             what it sounds like moving, instead of the floor's footsteps, or null
//   shadowImage            its shadow is normally its picture stood on edge, which is right for anyone upright. one that
//                          lies along the floor needs its real shape: a sheet of it seen from straight above, cut across
//                          every shadowEvery art px up. a row for each frame of its image, walkImage, attackImage,
//                          hurtImage and deathImage (the ones it has), and across it all the cuts facing down, then left,
//                          right and up, so frames is 4 times the cuts. each cut's bottom edge is its feet line
//   shadowTall             with a shadowImage, how high off the floor it gets, px (its picture's height counts its length too)
//   shadowBack             and how far back from its feet line it goes, px, facing [down, left, right, up]
//   speed                  walking speed in px/s
//   maxHealth              how much damage it takes to beat it
//   weapon                 its weapon's settings, like the grunt's claws (weapons.js), or null if it
//                          doesn't attack. each spawn can hold an item instead (a sword, a bow...),
//                          and what it wears, both picked by right clicking it in the editor
//   moves                  other attacks it picks from as well as its weapon, for a boss (pickMove() in tactics.js), each
//                          { "from": 120, "to": 230, "below": 0.5, "weapon": { ... } }: how far off you are for it, px,
//                          the health it has to be under, in parts of its most (1, any), and a whole weapon of its own
//   colour, outline        placeholder colours
//   hurtColour             the flash when it gets hit
//   healthBarColour        the bar over its head, shown once it's hurt
//   title                  its name, shown over that bar, for a boss. null is none
//   image                  its picture standing still (art.js: a file, or a sheet of frames and
//                          directions), instead of the placeholder. drawn at its own size on its feet
//   walkImage, attackImage, hurtImage, rollImage  what it shows while doing that, each falling back
//                          to image (characterArt() in character.js)
//   slamImage, leapImage   the same for its slams and leaps, if they're not its attackImage. 8 frames goes by the
//                          attack (blowFrames() in character.js)
//   deathImage             plays where it fell when it dies for good, then fades (Remains,
//                          character.js). null leaves nothing but its deathParticles
//   ai                     how it behaves: an ENEMY_AIS name, like "smart" (see below). null just
//                          stands still. each spawn can pick a different one (right click it in
//                          the editor)
//   damageScale            its weapon's damage is multiplied by this (Character.attack())
//   attackSpeed            how much quicker it attacks again: its weapon's cooldown is divided by this
//   tell                   seconds it winds up for before every swing or jab, at least, so you can see it
//                          coming and roll through it (wieldedHit() in weapons.js)
//   knockbackTaken         how much of a hit's knockback it takes, 0 never moves (the dummy), 2 flies
//                          twice as far (hitWith() in weapons.js)
//   staggerTaken           the same for how long hits stagger it
//   squashes               whether a hit squashes it for a moment (COMBAT.squash), false for hard things like a dummy
//   sightRange             how many px away it can see you from, if there's no wall in the way
//                          (sensePlayer() below). world px, so it's the same on any screen size. less behind its back
//                          (15 tiles is half the design screen's width)
//   hearing                how many px away it hears you from. walls muffle it (SENSES.wall)
//   chaseRange             once it's after you, how far away it can still see you, if that's further than
//                          its sightRange
//   memory                 seconds it goes on looking for you without seeing or hearing you
//   alertRange             allies within this many px get told when it spots you, and half as far again when
//                          it's hit
//   skill                  0 to 1, how well it fights: aiming ahead of you, dodging and how quickly it
//                          comes back for more (tactics.js)
//   rolls                  whether it dodge rolls (canDodge() in tactics.js). one that doesn't only ever walks
//   attackRange            how close it has to be to swing (or its weapon's reach, if that's further).
//                          a bow shoots from further away by itself (canAttack() below)
// each spawn can change any of the ENEMY_SPAWN_STATS ones (right click it in the editor, Stats and
// Behaviour tabs), which Enemy (enemy.js) lays over its kind's
//   sound                  a sound's name (SOUNDS, sounds/) it loops wherever it goes while you're
//                          in range, like a buzzing wasp or a rumbling machine. it gets the doppler
//                          effect as it moves (sound.js). each spawn can pick its own (right click it
//                          in the editor). null is silent
//   cries                  the noises it makes itself, { hurt, launch, angry, idle }, each a list of sounds' names it
//                          picks from: being hit, being batted through the air, now and then while it's after you
//                          and now and then when it isn't (Enemy.cry() and CRIES in enemy.js). null is silent
//   followsThroughWarps    whether it follows you through warps that let enemies through (a warp's
//                          enemies box). each spawn can change it (right click it in the editor)
//   doorOpenTime           seconds it takes to open an E warp (a door) when following you through
//                          one, like it's pressing E. null means it can't open doors, so it gets
//                          left behind at E warps but still follows through step ones
//                          (canFollow() in warps.js)
//   onDeath                what happens at 0 health: an ENEMY_DEATHS name, like "refill" for the
//                          dummy. if it's still on 0 afterwards it's gone for good. null just dies
//   meter                  shows the damage it's taking a second over its head, for a dummy to try weapons
//                          on (Enemy.drawMeter())
//   dubloons               how many it drops when it dies for good. each spawn can have its own
//   hitParticles           the particle effect (PARTICLE_EFFECTS, particles/) that bursts out when a
//                          swing hits it, flying away from the swing. null is none
//   deathParticles         the one that bursts out when it dies for good. each spawn can pick its own
//                          of both (right click it in the editor, which can also edit them)
//
// ---------- ai ----------
//
// it runs every frame and gives back the same controls the player gets from the keyboard and mouse
// (top of character.js):
//   ai: (enemy, world, dt) => ({ move: { x, y }, aim: { x, y }, attack: true or false }),
// world is { map, players, enemies, npcs, characters }. use sensePlayer() below to find who to go
// for, so every ai notices you and loses you the same way. return STAND_STILL to do nothing.
// chasePlayer below is a full example, and a new way of fighting is a STYLES line in tactics.js. write new
// ones next to it, and add them to ENEMY_AIS with a
// name, which is what enemy files and the editor pick them by. walls, bumping into things, damage, tiles and swings already
// work, the ai just has to decide what to do
//
// ====================================================================================

const ENEMY_DEFAULTS = {
  width: 28,
  height: 56,
  feetWidth: 24,
  feetHeight: 14,
  printSize: null,
  oozes: 0,
  gait: null,
  stepSounds: null,
  shadowImage: null,
  shadowEvery: 4,
  shadowTall: null,
  shadowBack: [0, 0, 0, 0],
  speed: 100,
  maxHealth: 50,
  weapon: null,
  moves: null,
  colour: '#c0392b',
  outline: '#5e1c1c',
  hurtColour: '#ffffff',
  hurtFlashTime: 0.15,
  healthBarColour: '#e05050',
  title: null,
  image: null,
  walkImage: null,
  attackImage: null,
  slamImage: null,
  leapImage: null,
  hurtImage: null,
  rollImage: null,
  deathImage: null,
  ai: null,
  damageScale: 1,
  attackSpeed: 1,
  tell: 0.32,
  knockbackTaken: 1,
  staggerTaken: 1,
  squashes: true,
  sightRange: 15 * TILE,
  hearing: 5 * TILE,
  chaseRange: 15 * TILE,
  memory: 8,
  alertRange: 8 * TILE,
  attackRange: 44,
  skill: 0.6,
  rolls: true,
  sound: null,
  cries: null,
  followsThroughWarps: true,
  doorOpenTime: 1,
  onDeath: null,
  meter: false,
  dubloons: 2,
  hitParticles: 'blood',
  deathParticles: 'blood-burst',
};

// one of an enemy's moves
const MOVE_DEFAULTS = { from: 0, to: 200, below: 1, weapon: null };

// filled in from the enemy files (bottom of this file)
const ENEMY_TYPES = {};

// the settings each spawn can have its own of, saved in the map as its stats (only the ones that are
// different from its kind's, mapfile.js), with their sliders in the editor's enemy box (editEnemy() in
// editor.js): the tab, words, range and tip. a new one is a line here (and an ENEMY_DEFAULTS one, read
// through enemy.type like the rest)
const ENEMY_SPAWN_STATS = [
  { key: 'maxHealth', tab: 'Stats', label: 'Health', min: 1, max: 1000, unit: 'hp', tip: 'How much damage it takes to beat it' },
  { key: 'speed', tab: 'Stats', label: 'Speed', min: 0, max: 400, step: 5, unit: 'px/s', tip: "How fast it walks. The player's is 170" },
  { key: 'damageScale', tab: 'Stats', label: 'Damage', min: 0, max: 5, step: 0.05, unit: '×', tip: "Its weapon's damage is multiplied by this" },
  { key: 'attackSpeed', tab: 'Stats', label: 'Attack rate', min: 0.25, max: 4, step: 0.05, unit: '×', tip: 'How much quicker it attacks again after each attack' },
  { key: 'knockbackTaken', tab: 'Stats', label: 'Knockback', min: 0, max: 3, step: 0.05, unit: '×', tip: 'How much knockback it takes. 0 never moves, 2 flies twice as far' },
  { key: 'staggerTaken', tab: 'Stats', label: 'Stagger', min: 0, max: 3, step: 0.05, unit: '×', tip: "How long hits stop it walking and attacking. 0 can't be stopped" },
  { key: 'dubloons', tab: 'Stats', label: 'Dubloons', min: 0, max: 50, step: 1, unit: '', tip: 'How many it drops when you beat it' },
  { key: 'skill', tab: 'Behaviour', label: 'Skill', min: 0, max: 1, step: 0.05, unit: '', tip: 'How well it fights: aiming ahead of you, dodging and not hanging about' },
  { key: 'sightRange', tab: 'Behaviour', label: 'Sight', min: 0, max: 1500, step: 10, unit: 'px', tip: "How far it sees you from when there's no wall in the way, about half that behind it. A tile's 32" },
  { key: 'hearing', tab: 'Behaviour', label: 'Hearing', min: 0, max: 600, step: 8, unit: 'px', tip: 'How far it hears you walking. Walls muffle it. Guns and rolling are louder, standing still is quieter' },
  { key: 'chaseRange', tab: 'Behaviour', label: 'Chase range', min: 0, max: 2000, step: 10, unit: 'px', tip: "Once it's after you, how far away it can still see you" },
  { key: 'memory', tab: 'Behaviour', label: 'Memory', min: 0, max: 30, step: 0.5, unit: 's', tip: 'How long it looks for you once it has lost you' },
  { key: 'alertRange', tab: 'Behaviour', label: 'Alerts', min: 0, max: 1000, step: 8, unit: 'px', tip: 'Allies this close get told when it spots you, less far through walls, and half as far again when you hit it' },
  { key: 'attackRange', tab: 'Behaviour', label: 'Attack range', min: 0, max: 300, step: 2, unit: 'px', tip: "How close it gets before swinging, or its weapon's reach if that's further. Bows shoot from further" },
];

// defineType() is in utils.js. an ai or onDeath that doesn't exist just leaves it out, with a warning
function defineEnemy(name, settings) {
  defineType(ENEMY_TYPES, ENEMY_DEFAULTS, 'enemy', name, settings);
  const type = ENEMY_TYPES[name];
  type.ai = checkAi(type.ai, `the enemy "${name}"`);
  if (type.onDeath !== null && !ENEMY_DEATHS[type.onDeath]) {
    console.warn(`The enemy "${name}" has an onDeath "${type.onDeath}" that isn't in ENEMY_DEATHS (enemies.js), so it just dies`);
    type.onDeath = null;
  }
  type.weapon = makeWeapon(type.weapon, `the enemy "${name}"`); // weapons.js
  type.moves = type.moves?.map((move) => {
    const { name: owner, ...settings } = withDefaults(MOVE_DEFAULTS, 'move', `one of ${name}'s`, move); // utils.js
    return { ...settings, weapon: makeWeapon(settings.weapon, owner) };
  }).filter((move) => move.weapon) ?? null;
}

// an ai name from a file if it's in ENEMY_AIS, otherwise null (with a warning). npcs use it too
function checkAi(ai, owner) {
  if (ai === null || ai in ENEMY_AIS) return ai;
  console.warn(`${owner} has an ai "${ai}" that isn't in ENEMY_AIS (enemies.js), so it stands still`);
  return null;
}

// ---------- senses ----------
// works out who an enemy goes for. every ai shares this so they all notice you and lose you the same
// way. how the pathfinders then actually get to you is in pathfinding.js (its header explains the
// whole thing), and what they do once they're there is tactics.js.
//
//   seeing    within sightRange with no wall in between (clearLine() in tilemap.js. seeThrough tiles like
//             deep water don't block it, and objects never do), to any of your body, so half of you round a corner
//             counts. outside its view that shrinks, down to SENSES.behind of it right behind, so you can come up behind one. ones fixed to their spot see all round. it takes it a moment to be sure
//             (enemy.sure goes up to 1), longer the further you are, and it turns to look first
//   hearing   within its hearing with no wall in between, and it knows straight away. less if you stand still, and
//             more for rolling, swinging and guns (loudness()). a noise from outside its hearing makes it curious,
//             and so does one through a wall, which only carries SENSES.wall as far: it can't tell it's you
//   curious   it goes to have a look (enemy.curious, whereNext() in tactics.js). from a loud noise, an arrow
//             landing by it or going past, a friend it can see in a fight, or being on fire
//   being hit always tells it, wherever it came from (Enemy.struck(), hitWith() in weapons.js), and it shouts
//             further than usual, even as it dies
//   alerting  the moment it notices someone, any allies within its alertRange that aren't already
//             after someone get told too, the furthest last (enemy.alarm), SENSES.wall as far through walls. this only happens
//             when it notices you itself, so it doesn't chain right across the whole map
//   tracking  once it's after you it sees all round, and out to its chaseRange if that's further. for
//             SENSES.grace seconds after losing sight it still knows where you've got to, so ducking round a corner
//             doesn't shake it off. after that it only has where it last knew you were (enemy.known) and goes
//             and searches round there
//   losing    it gives up after its memory (seconds) without seeing or hearing you. the pathfinders then walk
//             home, and direct ones just stand where they are
// the ranges and memory are its kind's settings (ENEMY_DEFAULTS above), and each spawn can change them
// all of this is stored on the enemy (set up in enemy.js). chasing (the player) and unseen (seconds) also get read
// by Warps.sendFollowers() (warps.js, which decides who follows you through a warp), crowdCosts() in pathfinding.js
// (a direct chaser is guessed to be heading for who it's chasing) and the dev mode label.
// limits: how dark it is where you are makes no difference, and a wall muffles the same however thick it is

const SENSES = {
  // degrees either side of the way it's facing that it sees properly, and how much of its sight it has right behind it
  view: 80,
  behind: 0.55,
  // seconds to be sure of you right by it and at the edge of its sight, how sure it is before it turns to look,
  // and how much of that it loses a second with nothing there
  notice: [0.08, 0.7],
  look: 0.35,
  forget: 0.4,
  // how much of its hearing, and of a friend's shout, gets through a wall
  wall: 0.5,
  // times its hearing: standing still, and doing any of these (an attack is by its weapon's, weapons.js)
  still: 0.6,
  roll: 1.5,
  loud: { swing: 1.4, jab: 1.3, shoot: 1.4, water: 1.2, paintball: 1.8, laser: 2.5, gun: 3 },
  // px from it an arrow has to come, and seconds it stays curious, after stopping a moment
  arrow: 2 * TILE,
  curious: 6,
  pause: 0.45,
  // seconds friends take to hear about you, right by it and at the end of its alertRange, and how much further than
  // that it shouts when it's hit
  tell: [0.1, 0.5],
  shout: 1.5,
  grace: 1.2,
};

// the player it's after (enemy.chasing), or null. see "senses" above. call it once per frame for
// each enemy, since it uses dt
function sensePlayer(enemy, world, dt) {
  const by = enemy.struckBy;
  enemy.struckBy = null;
  if (by && world.players.includes(by)) {
    spotted(enemy, by);
    raiseAlarm(enemy, by, world, SENSES.shout);
  }
  if (enemy.dead) return null;
  if (enemy.alarm) {
    enemy.alarm.in -= dt;
    if (enemy.alarm.in <= 0) {
      if (!enemy.chasing && world.players.includes(enemy.alarm.player)) spotted(enemy, enemy.alarm.player);
      enemy.alarm = null;
    }
  }
  // a player it's only just noticed (or one nearer than who it's after) takes over, and the allies get alerted
  const near = nearestPlayer(world, enemy); // character.js
  if (near && near !== enemy.chasing && notices(enemy, near, world, dt)) {
    spotted(enemy, near);
    raiseAlarm(enemy, near, world);
  }
  // if they've gone from this map (they left, or they aren't a player here) then forget them
  const target = enemy.chasing;
  if (!target || !world.players.includes(target)) {
    enemy.chasing = enemy.known = null;
    return null;
  }
  // it's only just followed them onto this map
  if (enemy.known.map !== world.map) enemy.unseen = 0;
  const away = distanceTo(enemy, target);
  const seen = carries(enemy, target, enemy.type.hearing * Math.max(1, loudness(target)), world.map) || (away <= Math.max(enemy.type.sightRange, enemy.type.chaseRange) && inSight(enemy, target, world.map));
  enemy.unseen = seen ? 0 : enemy.unseen + dt;
  if (enemy.unseen < SENSES.grace) rememberWhere(enemy, target, world.map);
  if (enemy.unseen > enemy.type.memory) enemy.chasing = enemy.known = null;
  return enemy.chasing;
}

// it's after player from now on
function spotted(enemy, player) {
  if (enemy.chasing !== player) {
    enemy.chasing = player;
    player.noticed();
    if (!enemy.dead) enemy.exclaim('!');
  }
  rememberWhere(enemy, player, enemy.map ?? null);
  enemy.unseen = enemy.sure = 0;
  enemy.curious = enemy.alarm = null;
}

// tells allies about player, within `times` its alertRange. the nearest hear first
function raiseAlarm(enemy, player, world, times = 1) {
  const range = enemy.type.alertRange * times;
  for (const ally of world.enemies) {
    if (ally === enemy || ally.chasing || ally.alarm || ally.dead || !ally.ai) continue;
    const away = distanceTo(enemy, ally);
    if (carries(enemy, ally, range, world.map)) ally.alarm = { player, in: SENSES.tell[0] + (SENSES.tell[1] - SENSES.tell[0]) * (away / range) * randomBetween(0.7, 1.3) };
  }
}

// has it just made its mind up that it's noticed player, who it isn't after yet? also what makes it curious
function notices(enemy, player, world, dt) {
  const away = distanceTo(enemy, player);
  const loud = loudness(player);
  if (away <= enemy.type.hearing * Math.min(1, loud) && inSight(enemy, player, world.map)) return true;
  const round = Math.abs(angleDifference(Math.atan2(player.y - enemy.y, player.x - enemy.x), enemy.aimAngle)); // utils.js
  const view = (SENSES.view * Math.PI) / 180;
  const outside = enemy.speed === 0 ? 0 : Math.max(0, round - view) / (Math.PI - view);
  const range = enemy.type.sightRange * (1 - (1 - SENSES.behind) * outside);
  if (away <= range && inSight(enemy, player, world.map)) {
    enemy.sure += dt / (SENSES.notice[0] + (SENSES.notice[1] - SENSES.notice[0]) * (away / range));
    if (enemy.sure >= 1) return true;
    if (enemy.sure > SENSES.look) getCurious(enemy, player.x, feetY(player), false);
    return false;
  }
  enemy.sure = Math.max(0, enemy.sure - SENSES.forget * dt);
  if (carries(enemy, player, enemy.type.hearing * loud, world.map) || (enemy.burning && away <= enemy.type.sightRange)) getCurious(enemy, player.x, feetY(player));
  if (enemy.curious?.walk) return false;
  for (const shot of world.arrows ?? []) {
    if (!world.players.includes(shot.owner) || Math.hypot(shot.x - enemy.x, shot.y - feetY(enemy)) > SENSES.arrow) continue;
    // where it came from
    getCurious(enemy, shot.x - Math.cos(shot.angle) * shot.travelled, shot.y - Math.sin(shot.angle) * shot.travelled);
    return false;
  }
  const fighting = world.enemies.find((ally) => ally !== enemy && ally.chasing && ally.fighting > 0 && distanceTo(enemy, ally) <= enemy.type.sightRange && inSight(enemy, ally, world.map));
  if (fighting) getCurious(enemy, fighting.x, feetY(fighting));
  return false;
}

// something at x, y on the floor is worth a look, and a walk over there unless it's only turning its head
function getCurious(enemy, x, y, walk = true) {
  const was = enemy.curious;
  if (was?.walk && !walk) return;
  if (walk && !was?.walk) enemy.exclaim('?');
  enemy.curious = { x, y, walk, time: walk ? SENSES.curious : 1, pause: was?.walk ? was.pause : SENSES.pause };
}

// where it last knew player was, and the way they were going (radians, null standing still)
function rememberWhere(enemy, player, map) {
  const { x, y } = player.velocity;
  enemy.known = { map, x: player.x, y: feetY(player), heading: Math.hypot(x, y) > 20 ? Math.atan2(y, x) : null };
}

// how much further than usual player can be heard from, from what they're up to (SENSES)
function loudness(player) {
  const { x, y } = player.velocity;
  let loud = Math.hypot(x, y) > 5 ? 1 : SENSES.still;
  if (player.roll) loud = SENSES.roll;
  // till its combo would start over is about how long an attack rings in their ears
  if (player.comboLeft > 0) loud = Math.max(loud, SENSES.loud[player.comboWeapon?.attack] ?? 1);
  return loud;
}

const feetY = (c) => c.y + feetBelowCentre(c.settings); // character.js

function distanceTo(a, b) {
  return Math.hypot(b.x - a.x, feetY(b) - feetY(a));
}

// can a see any of b: its middle, or either side of it
function inSight(a, b, map) {
  const side = b.settings.feetWidth * 0.4;
  return [0, -side, side].some((x) => map.clearLine(a.x, feetY(a), b.x + x, feetY(b)));
}

// does a sound that goes `range` px in the open get from one to the other?
function carries(a, b, range, map) {
  const away = distanceTo(a, b);
  return away <= range * SENSES.wall || (away <= range && inSight(a, b, map));
}

// ---------- attacking ----------

// how much of a bow's reach an enemy shoots from. its arrows drop near the end of their reach, so not
// all of it
const ENEMY_SHOT_RANGE = 0.85;

// can it hit the player from where it is, with what it's holding (Enemy.currentWeapon(), enemy.js)?
// a swing reaches attackRange, or further if its weapon does (an axe it's been given in the editor). a
// shot reaches ENEMY_SHOT_RANGE of its arrows' reach. either only with no wall in the way (clearLine() in
// tilemap.js), since walls stop arrows and swings (MeleeSwing.clearTo(), weapons.js), and a shot only
// with no solid object in the way either, since those stop arrows too. every ai uses
// this, and stands still to shoot (isShooting()), so an enemy given a bow keeps its distance while it
// has a clear shot and walks closer when it doesn't
function canAttack(enemy, world, player) {
  const weapon = enemy.currentWeapon();
  if (!weapon) return false;
  const distance = Math.hypot(player.x - enemy.x, player.y - enemy.y);
  const range = isRanged(weapon) ? weapon.reach * ENEMY_SHOT_RANGE : Math.max(enemy.type.attackRange, weapon.reach);
  const from = enemy.y + feetBelowCentre(enemy.settings); // character.js
  const to = player.y + feetBelowCentre(player.settings);
  return distance < range && world.map.clearLine(enemy.x, from, player.x, to, isRanged(weapon));
}

// is it holding something that shoots? then it stands still while it can attack
function isShooting(enemy) {
  return isRanged(enemy.currentWeapon()); // weapons.js
}

// ---------- ais ----------

// heads straight for the player it's after (sensePlayer()) and attacks once it can (canAttack()), which
// for a bow means stopping where it is. it just slides along walls with no pathfinding, so it gets
// stuck behind them. this was the first ai I made, and it's kept as "direct"
function chasePlayer(enemy, world, dt) {
  const player = sensePlayer(enemy, world, dt);
  if (!player) return STAND_STILL;
  const attack = canAttack(enemy, world, player);

  return {
    move: attack && isShooting(enemy) ? STAND_STILL.move : towards(player.x - enemy.x, player.y - enemy.y),
    aim: { x: player.x, y: player.y },
    attack,
  };
}

// stands still and turns a quarter every 1.6 s (down, left, up, right), to show off a sheet's directions
function spin(c, world, dt) {
  c.spinTime = (c.spinTime ?? 0) + dt;
  const angle = Math.PI / 2 * (1 + Math.floor(c.spinTime / 1.6));
  return { ...STAND_STILL, aim: { x: c.x + Math.cos(angle) * TILE, y: c.y + Math.sin(angle) * TILE } };
}

// walks up and down, PACE tiles either way from where it started, for something moving to aim at
const PACE = 3;
function pace(c) {
  c.paceFrom ??= c.y;
  c.paceWay ??= 1;
  if ((c.y - c.paceFrom) * c.paceWay >= PACE * TILE) c.paceWay *= -1;
  return { ...STAND_STILL, move: { x: 0, y: c.paceWay } };
}

// the ais an enemy file or a spawn can pick by name. a spawn's (right click an enemy in the editor) gets
// saved as its "ai" in the map file and read back by addSpawn() in tilemap.js and Enemy's constructor. the pathfinders
// (pathfinding.js) go round walls, weigh up getting hurt against taking longer, and work round each
// other. the number is how cautious it is: how many seconds of detour it thinks 1 hp is worth. they fight in
// the style that suits their weapon (STYLES in tactics.js), and the ones named after a style always use it.
// map and enemy files store these names, so renaming one breaks the ones using it (they go back to
// their kind's ai or stand still, with a console warning). aiName() finds the name for an ai function
const ENEMY_AIS = {
  smart: pathfinder(0.15),   // like a player would: avoids harm unless the way round is much longer
  careful: pathfinder(0.5),  // goes a long way round rather than get hurt
  reckless: pathfinder(0.03), // takes damage whenever it's quicker (but won't walk to its death)
  brawler: pathfinder(0.15, { style: 'brawler' }),
  duelist: pathfinder(0.15, { style: 'duelist' }),
  lancer: pathfinder(0.15, { style: 'lancer' }),
  crusher: pathfinder(0.08, { style: 'crusher' }),
  swarmer: pathfinder(0.15, { style: 'swarmer' }),
  crawler: pathfinder(0.08, { style: 'crawler' }),
  archer: pathfinder(0.3, { style: 'archer' }),
  gunner: pathfinder(0.3, { style: 'gunner' }),
  coward: pathfinder(0.5, { style: 'coward' }), // fetches its friends, and only fights when it's cornered
  guard: pathfinder(0.15, { leash: 7 }), // never goes more than this many tiles from its post
  direct: chasePlayer,       // the first one: straight at you, gets stuck behind walls
  still: null,
  spin,                      // turns on the spot, for looking at a sheet's directions
  pace,                      // up and down, a moving target
};

// what can happen at 0 health, by name (an enemy's onDeath). each one gets the enemy, and if it's
// still on 0 health afterwards it's gone for good. dropping loot or splitting in two would go here
const ENEMY_DEATHS = {
  // fills straight back up, for something to practise on
  refill: (enemy) => { enemy.health = enemy.maxHealth; },
};

// the ENEMY_AIS name of an ai function, for the editor and dev mode
function aiName(ai) {
  return Object.keys(ENEMY_AIS).find((name) => ENEMY_AIS[name] === ai) ?? 'custom';
}

// which way to walk to cover dx, dy, as -1, 0 or 1 each. it's 0 within 4px, otherwise it flickers
// back and forth once it's level
function towards(dx, dy) {
  return { x: Math.abs(dx) > 4 ? Math.sign(dx) : 0, y: Math.abs(dy) > 4 ? Math.sign(dy) : 0 };
}

// ---------- the enemy files ----------

// every kind of enemy loads once at the start, before the maps, since maps check their enemies exist
// (datafiles.js). the grunt (the basic one, it chases you round walls) and the dummy (something to
// practise on, it fills back up at 0 health) are in there. only their weapons can be changed in the
// editor so far (weaponeditor.js), and the Weapons tab's Export saves them
DataFiles.register('enemy', {
  define: defineEnemy,
  // colours and pictures (utils.js)
  loaded: () => prepareArt(ENEMY_TYPES, 'enemy'),
  names: () => Object.keys(ENEMY_TYPES),
  // only the settings that aren't normal, weapon too (typeToData() in utils.js)
  toData: (name) => {
    const type = ENEMY_TYPES[name];
    const data = typeToData(type, ENEMY_DEFAULTS);
    if (data.weapon) data.weapon = typeToData(type.weapon, WEAPON_DEFAULTS);
    if (data.moves) data.moves = type.moves.map((move) => ({ ...typeToData(move, MOVE_DEFAULTS), weapon: typeToData(move.weapon, WEAPON_DEFAULTS) }));
    return data;
  },
});
