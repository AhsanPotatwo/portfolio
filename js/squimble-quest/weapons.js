// weapons and their attacks. the player uses them through the item they're holding (items.js) and
// enemies through their weapon setting (enemies.js), like the grunt's claws.
//
// ============================== how to make a weapon ==============================
//
// a weapon is part of whatever has it, so it goes in that thing's file as "weapon": an item's (like
// items/axe.json) or an enemy's (like the grunt's claws in enemies/grunt.json):
//   "weapon": { "damage": 35, "reach": 68, "arc": 160, "swingTime": 0.25, "cooldown": 0.65 }
// every weapon can be changed in the map editor's Weapons tab (weaponeditor.js): Edit or right click
// an item's for its Weapon, Hit, Feel and Sound tabs, or click an enemy's own (the ones with a badge). the
// inspector's Export downloads the changed item and enemy files.
//
// a gun is "attack": "laser", "gun", "paintball" or "water" (guns.js), one shot a click (water a
// stream while held):
//   "weapon": { "attack": "gun", "damage": 20, "reach": 380, "arrowSpeed": 1100, "spread": 7, "recoil": 90 }
//
// a bow is the same with "attack": "shoot", and its reach is how far the arrow flies. with a
// chargeTime you hold attack to draw it and let go to shoot, harder the longer it's drawn:
//   "weapon": { "attack": "shoot", "damage": 25, "reach": 420, "arrowSpeed": 620, "chargeTime": 0.8 }
//
// a spear is "attack": "jab": a straight thrust out to its reach that stops at the first thing it hits
// (Jab), so it reaches far but hits one at a time:
//   "weapon": { "attack": "jab", "damage": 22, "reach": 110, "swingTime": 0.16, "cooldown": 0.5 }
// a club is "attack": "slam": heaved up and brought down on the ground in front (Slam), hitting everything
// round where it lands at once:
//   "weapon": { "attack": "slam", "damage": 24, "tipDamage": 2.5, "reach": 82, "impact": 38, "windup": 0.36, "daze": 2.5 }
// a swing with a chargeTime can be held back (holdsBack()): a click swings like any other, and holding attack keeps it
// raised, working its way up to its `charged` settings. the baseball bat's knock whoever they hit flying into others (crash):
//   "weapon": { "damage": 16, "windup": 0.08, "chargeTime": 0.9, "charged": { "damage": 44, "knockback": 900, "crash": 26 } }
// a swing with a parry (the frying pan, pan.js) hits whatever's shot at it where it's aimed for the first parry seconds, and is
// ready again straight away if it does, so give it a long cooldown:
//   "weapon": { "damage": 24, "windup": 0.14, "cooldown": 1.1, "parry": 0.42, "parryPower": 2.5 }
// "attack": "leap" is one that jumps at whoever it's aimed at and comes down on them (Leap). either can have a shock,
// a wave along the ground from where it lands:
//   "weapon": { "attack": "leap", "damage": 36, "reach": 250, "impact": 56, "shock": 140, "windup": 0.5, "swingTime": 1.25 }
//
// settings (any that are missing come from WEAPON_DEFAULTS):
//   attack      how it attacks, a WEAPON_ATTACKS name: "swing" (a MeleeSwing), "jab" (a Jab),
//               "slam" (a Slam), "leap" (a Leap), "shoot" (an Arrow) or "throw" (a Thrown, junk.js)
//   damage      damage to each thing it hits
//   tipDamage   damage is multiplied by this when a jab's point lands in the outer JAB.tip of its reach, so a
//               spear hits hardest kept at arm's length, and for the one thing a slam lands square on
//               (SLAM.square). 1 is the same anywhere
//   reach       a swing or jab: how many px from the middle of whoever's attacking. an arrow: how many
//               px it flies before it drops to the ground. a swing goes round level with the floor, so on
//               the screen it's shorter up and down (SWING.flat in swings.js)
//   arc         how wide the swing is in degrees on the floor, 360 is all the way round (swings only)
//   impact      slams only: how many px round where it lands gets hit. it lands this far short of its reach,
//               so reach is still the furthest it hits
//   shock       slams only: how many px from where it lands its shockwave runs out to, hitting whoever it gets to for
//               SHOCK.hurts of its damage unless they roll through it. it only runs while the slam lasts, so give it the
//               swingTime. 0 has none
//   swingTime   how many seconds the swing lasts. anything in the arc gets hit once, as the blade reaches
//               it. a jab's point gets all the way out in the first JAB.extend of it and is held there
//               for the rest. a slam lands SLAM.drop of the way through it and rests on the ground after
//   cooldown    seconds from the start of one attack to the next
//   nearest     throws only: px, the shortest it can throw. it goes over the head of anyone much nearer
//   arrowSpeed  how fast its arrows fly in px/s (shooting and throwing only)
//   colour      colour of the slash, or an arrow's head (its feathers are ARROW.fletch)
//   windup      seconds a swing is held back before it sweeps, the weapon raised and glowing, so heavy
//               hits feel heavy and you can see them coming (swings and jabs)
//   knockback   px/s it shoves whatever it hits away (slowing at COMBAT.pushFade, config.js, so it
//               slides about knockback / 8 px). it can't walk against it until it's slowed down
//               (Character.pushedHard())
//   stagger     seconds whatever it hits can't walk or attack afterwards
//   daze        seconds whatever it hits is dazed (DAZE): a stagger that poise doesn't stop, and everything
//               hurts them more till it's over. a slam only dazes the closest thing to where it lands
//   poise       while its windup's going, hits that stagger for this many seconds or less don't stagger
//               the wielder at all, so the windup isn't lost (hitWith()). a heavy axe swings through a
//               crowd's little hits; something that staggers for longer still stops it
//   crash       more than 0 and its knockback sends them flying where it's aimed (fling()): they and anyone they fly into
//               both take this much, and that one's knocked flying a bit too, or they take it off a wall. too heavy to be moved
//               much (knockbackTaken) and they only get shoved
//   lunge       px/s the attacker steps forwards with each attack, so swings carry you in
//   recoil      px/s the attacker is shoved back when a swing lands (once per swing, however many it
//               hits), like the sword's last stab bouncing you off, or each time a gun goes off. it
//               takes over walking like knockback does
//   shake       px the screen shakes when the player lands a hit or gets hit with it. so an enemy's
//               weapon sets how hard you get shaken
//   shakeTime   seconds the shake takes to settle
//   hitStop     seconds both sides freeze when it lands, which is most of what makes a hit feel heavy
//               (arrows don't freeze whoever shot them)
//   combo       a list of hits, each the settings that are different from the ones above, or null
//               for every attack the same. attacking again soon enough does the next hit, and after
//               the last it starts over. the last is usually the big one, with a longer cooldown:
//                 "combo": [{}, {}, { "damage": 30, "knockback": 560, "cooldown": 0.6 }]
//   rollHit     the settings that are different for an attack out of a dodge roll (Character.attack(), ROLL in
//               config.js), like a combo's hit, or null for its normal first hit. the combo carries on after:
//                 "rollHit": { "damage": 22, "lunge": 240 }
//   comboWindow seconds after an attack's cooldown that attacking still carries on the combo
//   chargeTime  seconds of holding attack to fully draw a shot, then letting go shoots
//               (Character.updateCharge()). 0 shoots straight away on click. getting staggered while
//               drawing loses the shot. for a swing, how long it's held back to be fully charged, once its windup's over
//   charged     swings with a chargeTime only: the settings that are different fully charged, like a combo's hit.
//               numbers go from the normal hit's up to these as it charges, anything else changes half way (chargedHit())
//   parry       swings only: seconds after clicking that it hits back anything shot at you (Parry in pan.js), up to its
//               windup and swingTime. 0 can't
//   parryPower  what it sends back does its damage times this
//   minPower    how strong a shot let go straight away is, from 0 to 1 of a full draw. damage, reach
//               (how far it flies), arrowSpeed and knockback all scale with it (chargePower())
//   chargeSlow  how fast you walk while drawing or holding a swing back, 1 is normal speed
//   pierce      shooting only: how many things a fully drawn arrow flies on through after the first (a
//               weaker one stops at the first)
//   spread      guns only: degrees either side of the aim each shot can go at random
//   heal        spraying elixir only: health a second whoever's in the stream gets (elixirgun.js)
//   holdTime    shooting only: seconds a full draw can be held steady. after that the arm tires and the
//               bow shakes, so let go while it's still
//   tiredAim    how many degrees the bow can shake off the aim, reached a second past holdTime. the shot
//               goes the way it's pointing when it's let go (aimStray()). 0 never shakes
//   carrySpeed  how fast you walk while holding it, 1 is normal speed (a heavy axe slows you down)
//   attackSound the sound (a sound file's name, sounds/) when it swings, jabs or shoots, or null for none
//   drawSound   shooting with a chargeTime only: the sound while it's drawn back, or null. it's cut off
//               when it shoots or the shot's lost (Character.stopDrawing()), so a long hold that
//               outlasts the sound just goes quiet. a swing held back plays it once, when it's fully charged
//   hitSound    the sound when it hits something, or null
//   landSound   slams only: the sound when it hits the ground, or null
//   killSound   the sound when it kills something, or null for its hitSound
//   soundVolume how loud all its sounds are, 1 is as loud as the sound files
//   soundPitch  how high all its sounds are, 1 is the sound files' own pitch, 2 an octave up
//   soundWobble how much higher or lower each play is at random, 0.09 is up to 9% either way, so the
//               same sound over and over doesn't get samey. 0 is exactly the same every time
//   soundWeight how much deeper heavier hits sound (more knockback, like a combo's big last hit), 0 for
//               all the same. a weak bow shot twangs higher by this much too (heaviness())
//   hitHeard    how loud your own hits are at least, 0 to 1, however far away they land, so you hear a
//               bow shot land across the map. only for this computer's player (weaponSound())
//   slash       false doesn't draw one, for a swing its owner's own picture shows (attackImage)
//   swingImage  a swing's or jab's picture (art.js) instead of the drawn slash, with its left middle on
//               the attacker, drawn pointing right and turned to the aim, flipped for every other
//               swing (backhand). a sheet plays over the swing from when it sweeps, so make frames /
//               fps about its swingTime. the weapon itself is the item's heldImage (items.js), drawn
//               over it
//   arrowImage  a shooting weapon's arrow picture, drawn pointing right with its right middle on the
//               arrow's tip, turned the way it flies. a sheet loops while it flies (a spinning axe)
//
// the item's own image is its icon (items.js): what's in the hotbar
//
// the editor's Sound tab changes these, and the preview plays them while it's open. the sounds
// themselves change in the map editor's Sounds tab
//
// every setting from damage to hitStop (and windup) can be different for each hit of a combo (HIT_SETTINGS in
// weaponeditor.js). the rest are for the whole weapon
//
// a new kind of attack (a spell, a boomerang, a thrown spear) is a class next to MeleeSwing, Jab and
// Arrow, and a WEAPON_ATTACKS line whose start() makes it. a melee one can extend MeleeSwing and
// replace hitTargets(), like Jab does, with how it moves in swings.js. one that flies off on its own like Arrow needs an
// update(dt, world) that gives back false once it's done, and a draw(). everything it hits should go
// through hitWith(), so knockback, stagger, sounds and the rest come for free
//
// where each setting does its thing, to change how one works:
//   Character.attack()    (character.js) the next combo hit (comboHit()), a charged shot's power
//                         (poweredHit()), the wielder's damageScale and attackSpeed (wieldedHit()),
//                         cooldown, comboWindow, and lunge for shots
//   Character.updateCharge()  chargeTime, minPower, and holdTime and tiredAim (aimStray()).
//                         Character.walk(): carrySpeed and chargeSlow
//   MeleeSwing            chargeTime and charged (holdBack()), windup, swingTime, arc and reach (not through walls, clearTo()), lunge when
//                         the sweep starts, recoil on the first thing it hits, the swinger's hit stop
//   Jab                   a MeleeSwing whose reach is a straight line that stops at the first hit
//                         (hitTargets()), tipDamage, and JAB for its point's width, how fast it goes
//                         out and where its tip starts
//   Slam                  a MeleeSwing that hits once, as it lands: impact, landSound, tipDamage for what it lands
//                         square on, daze for the closest thing it hits, and SLAM for how fast it comes down and what it does to the ground
//   Leap                  a Slam that jumps to where it lands, and LEAP for how high
//   Arrow                 arrowSpeed, reach (how far it flies, dropping at the end), pierce
//   hitWith()             everything that happens to what's hit: knockback (times its knockbackTaken),
//                         stagger (times its staggerTaken, or none for a windup's poise), daze, hit stop,
//                         damage, screen shake, and the squash, damage number and sound (COMBAT in
//                         config.js has their settings)
//   drawing               swings.js (bolder the more knockback), drawDrawnBow()
//
// ====================================================================================

// every setting's normal value, which a file can leave out. the order here is the order files list
// them in when exported (typeToData() in utils.js), so new ones go next to their friends
const WEAPON_DEFAULTS = {
  attack: 'swing',
  damage: 10,
  tipDamage: 1,
  reach: 56,
  arc: 120,
  impact: 34,
  shock: 0,
  swingTime: 0.15,
  cooldown: 0.3,
  nearest: 0,
  arrowSpeed: 500,
  colour: '#ffffff',
  windup: 0,
  knockback: 120,
  stagger: 0.1,
  daze: 0,
  poise: 0,
  crash: 0,
  lunge: 0,
  recoil: 0,
  shake: 3,
  shakeTime: 0.3,
  hitStop: 0.02,
  combo: null,
  rollHit: null,
  comboWindow: 0.3,
  chargeTime: 0,
  charged: null,
  parry: 0,
  parryPower: 2,
  minPower: 0.3,
  chargeSlow: 0.5,
  pierce: 0,
  spread: 0,
  heal: 0,
  holdTime: 0.5,
  tiredAim: 0,
  carrySpeed: 1,
  attackSound: 'swing',
  drawSound: null,
  hitSound: 'thwack',
  landSound: null,
  killSound: 'kill',
  soundVolume: 1,
  soundPitch: 1,
  soundWobble: 0.09,
  soundWeight: 1,
  hitHeard: 0.5,
  slash: true,
  swingImage: null,
  arrowImage: null,
};

// each way a weapon can attack (its attack setting):
//   label   the words the item editor shows for it
//   ranged  it sends something off on its own (an Arrow) rather than reaching from whoever holds it.
//           enemies stand still to use it and shoot from ENEMY_SHOT_RANGE of its reach (enemies.js),
//           it can draw back first (chargeTime, chargesUp()), and the editor calls its reach Range
//   start   (owner, hit, world, power, stray) starts one attack, from Character.attack() (character.js).
//           hit is this hit's settings (combos, charging and the wielder already worked in), power how
//           far a shot was drawn (chargePower(), 1 for full), stray radians a tired arm pulls a shot
//           off the aim (aimStray()). a swing or jab goes in owner.swing, which
//           updates and draws itself until it's finished; anything that outlives the attack (arrows)
//           goes in world.arrows
const WEAPON_ATTACKS = {
  swing: {
    label: 'swing',
    start: (owner, hit) => {
      owner.swing = new (hit.parry > 0 ? Parry : MeleeSwing)(owner, hit, owner.aimAngle, owner.backhand); // pan.js
      // so they go back and forth
      owner.backhand = !owner.backhand;
    },
  },
  jab: {
    label: 'jab (one target)',
    // a straight thrust that stops at the first thing it hits (Jab). it lunges once its windup's over,
    // like a swing (MeleeSwing.update())
    start: (owner, hit) => {
      owner.swing = new Jab(owner, hit, owner.aimAngle);
      owner.backhand = !owner.backhand;
    },
  },
  slam: {
    label: 'slam the ground',
    start: (owner, hit) => {
      owner.swing = new Slam(owner, hit, owner.aimAngle);
    },
  },
  leap: {
    label: 'leap and slam',
    start: (owner, hit) => {
      owner.swing = new Leap(owner, hit, owner.aimAngle);
    },
  },
  shoot: {
    label: 'shoot arrows',
    ranged: true,
    start: (owner, hit, world, power, stray = 0) => {
      owner.pushTowards(owner.aimAngle, hit.lunge);
      // a weaker shot twangs higher
      weaponSound(owner, hit.attackSound, hit, heaviness(hit, power));
      world.arrows.push(new Arrow(owner, hit, owner.aimAngle + stray));
      // for how it's held just after (bowOut() in poses.js). EXPERIMENT(attack-poses): take it out
      owner.shotAt = millis();
      owner.shotFrom = owner.charge ?? 0;
    },
  },
  throw: {
    label: 'throw junk',
    ranged: true,
    start: (owner, hit, world) => throwJunk(owner, hit, world), // junk.js
  },
  // guns (GUNS in guns.js): a click fires one shot, off the aim by up to its spread, that leaves a mark
  // on what stops it. notes are lines on the item card
  ...Object.fromEntries([
    ['laser', 'fire laser bolts', 'Burns marks, never knocks back'],
    ['gun', 'fire bullets', 'Leaves bullet holes'],
    ['paintball', 'fire paintballs', 'Splats paint on everything'],
    ['water', 'spray water', 'Puts out fires, washes paint off'],
    ['elixir', 'spray elixir', 'Heals anyone it touches, enemies too', 'Stand where it lands to heal yourself'],
  ].map(([kind, label, ...notes]) => [kind, { label, notes, ranged: true, start: (owner, hit, world, power, stray = 0) => fireGun(owner, hit, world, stray, kind) }])),
};

// does it send something flying (ranged in WEAPON_ATTACKS), like a bow? false for no weapon
function isRanged(weapon) {
  return WEAPON_ATTACKS[weapon?.attack]?.ranged ?? false;
}

// a weapon's settings from a file with the defaults filled in, or null for no weapon. owner is who it
// belongs to, for the warnings (withDefaults() in utils.js)
function makeWeapon(settings, owner) {
  if (settings === null || settings === undefined) return null;
  if (typeof settings !== 'object' || Array.isArray(settings)) {
    console.warn(`The weapon on ${owner} should be { } with its settings in (see weapons.js), so it can't attack`);
    return null;
  }
  const { name, ...weapon } = withDefaults(WEAPON_DEFAULTS, 'weapon', owner, settings);
  if (!WEAPON_ATTACKS[weapon.attack]) {
    console.warn(`The weapon on ${owner} has an attack "${weapon.attack}" that isn't in WEAPON_ATTACKS (weapons.js), so it swings`);
    weapon.attack = WEAPON_DEFAULTS.attack;
  }
  if (weapon.combo !== null && (!Array.isArray(weapon.combo) || weapon.combo.length === 0)) {
    console.warn(`The weapon on ${owner} has a combo that isn't a list of hits [{ }, { }] (weapons.js), so it has no combo`);
    weapon.combo = null;
  }
  // warns about typos in each hit (utils.js), and an attack that doesn't exist, which would leave that
  // hit with nothing to do
  [...(weapon.combo ?? []), weapon.rollHit ?? {}, weapon.charged ?? {}].forEach((hit) => {
    withDefaults(WEAPON_DEFAULTS, 'weapon', `${owner}'s combo, rollHit or charged`, hit);
    if (hit.attack !== undefined && !WEAPON_ATTACKS[hit.attack]) {
      console.warn(`A hit in the combo or rollHit of the weapon on ${owner} has an attack "${hit.attack}" that isn't in WEAPON_ATTACKS (weapons.js), so it attacks like the rest`);
      delete hit.attack;
    }
  });
  return weapon;
}

// the settings for hit number `step` (from 0) of a weapon's combo, or the weapon itself if it hasn't
// got one. Character.attack() (character.js) keeps count
function comboHit(weapon, step) {
  return weapon.combo ? { ...weapon, ...weapon.combo[step % weapon.combo.length] } : weapon;
}

// what the item card says about a weapon (itemFacts() in items.js, drawItemCard() in inventory.js): rows of [name, value]
// for its numbers, then notes, a line each, for whatever sets it apart. a combo's hits each count, and
// reach is in tiles
function weaponFacts(weapon) {
  const hits = Array.from({ length: weapon.combo?.length ?? 1 }, (_, i) => comboHit(weapon, i));
  const most = (key) => Math.max(...hits.map((hit) => hit[key]));
  const tiles = (px) => +(px / TILE).toFixed(1);
  const slower = (speed) => `${Math.round((1 - speed) * 100)}% slower`;
  const ranged = isRanged(weapon);
  const rows = [];
  const notes = [];

  const damage = hits.map((hit) => hit.damage);
  const held = holdsBack(weapon) ? chargedHit(weapon, 1) : null;
  if (weapon.heal > 0) rows.push(['Heals', `${weapon.heal} a second`]);
  if (chargesUp(weapon)) rows.push(['Damage', `${Math.round(weapon.damage * weapon.minPower)} to ${weapon.damage}`]);
  else if (held) rows.push(['Damage', `${weapon.damage}, ${held.damage} charged`]);
  else if (weapon.attack === 'jab' && weapon.tipDamage > 1) rows.push(['Damage', `${weapon.damage}, ${Math.round(weapon.damage * weapon.tipDamage)} at the tip`]);
  else if (weapon.attack === 'slam' && weapon.tipDamage > 1) rows.push(['Damage', `${weapon.damage}, ${Math.round(weapon.damage * weapon.tipDamage)} square on`]);
  else if (!(weapon.heal > 0) || weapon.damage > 0) rows.push(['Damage', damage.join(' / ')]);
  if (chargesUp(weapon)) rows.push(['Draw', `${weapon.chargeTime}s`]);
  else rows.push(['Speed', `${+(hits.length / hits.reduce((sum, hit) => sum + hit.cooldown, 0)).toFixed(1)} a second`]);
  const near = Math.min(...hits.map((hit) => tiles(hit.reach)));
  const far = tiles(most('reach'));
  rows.push([ranged ? 'Range' : 'Reach', near === far ? `${far} tiles` : `${near} to ${far} tiles`]);

  if (hits.length > 1) notes.push(damage.at(-1) > damage[0] ? `${hits.length} hit combo, last hit hardest` : `${hits.length} hit combo`);
  if (held) notes.push(`Hold for ${weapon.chargeTime}s to charge it up`);
  if (held?.crash > 0) notes.push('Charged, it knocks them flying where you aim', `${held.crash} more to both if they hit someone, or to them off a wall`, 'Each one they hit readies your next charge');
  if (held && weapon.chargeSlow < 1) notes.push(`Walk ${slower(weapon.chargeSlow)} while charging`);
  if (weapon.parry > 0) notes.push('Swing just as a shot reaches you to hit it where you aim', 'Ready again straight away if you do', 'Each one heats the pan for a harder hit');
  if (weapon.attack === 'jab') notes.push('Hits one thing at a time');
  if (weapon.attack === 'slam') notes.push('Hits everything round where it lands');
  if (weapon.daze > 0) notes.push(weapon.attack === 'slam' ? 'Dazes the closest thing it hits' : 'Dazes what it hits', `Dazed enemies take ${Math.round((DAZE.hurt - 1) * 100)}% more from any weapon`);
  if (!ranged && weapon.attack !== 'slam' && most('arc') >= 150) notes.push('Wide swings catch crowds');
  if (!ranged && most('windup') === 0 && weapon.carrySpeed >= 1) notes.push('No wind-up, full walking speed');
  if (most('windup') >= 0.1) notes.push('Winds up before it hits');
  if (weapon.poise > 0) notes.push("Light hits can't interrupt it");
  if (!ranged && most('lunge') > 0) notes.push('Attacks step you forward');
  notes.push(...(WEAPON_ATTACKS[weapon.attack].notes ?? []));
  if (weapon.spread > 0) notes.push(`Shots stray up to ${weapon.spread}°`);
  if (ranged && weapon.pierce > 0) notes.push(`A full draw pierces ${weapon.pierce} enemies`);
  if (chargesUp(weapon) && weapon.tiredAim > 0) notes.push(`Steady for ${weapon.holdTime}s, then shakes`);
  if (chargesUp(weapon) && weapon.chargeSlow < 1) notes.push(`Walk ${slower(weapon.chargeSlow)} while drawing`);
  if (weapon.carrySpeed < 1) notes.push(`Walk ${slower(weapon.carrySpeed)} holding it`);
  return { rows, notes };
}

// does it draw before shooting (a bow with a chargeTime)?
function chargesUp(weapon) {
  return isRanged(weapon) && weapon.chargeTime > 0;
}

// is it a swing that can be held back and charged (a bat with a chargeTime)?
function holdsBack(weapon) {
  return weapon?.attack === 'swing' && weapon.chargeTime > 0;
}

// a swing's settings held back to `power`, 0 (not at all) to 1 (fully charged). a counter's (ROLL in config.js) harder
// however long it's held
function chargedHit(hit, power) {
  const now = { ...hit };
  for (const [key, full] of Object.entries(hit.charged ?? {})) {
    if (typeof full !== 'number') now[key] = power >= 0.5 ? full : hit[key];
    else now[key] += ((key === 'damage' && hit.counter ? full * ROLL.counter : full) - hit[key]) * power;
  }
  return { ...now, damage: Math.round(now.damage), crash: Math.round(now.crash) };
}

// how strong a shot drawn for `seconds` is: its minPower straight away, up to 1 at its chargeTime
function chargePower(weapon, seconds) {
  return weapon.minPower + (1 - weapon.minPower) * Math.min(1, seconds / weapon.chargeTime);
}

// a hit's settings (comboHit()) for a shot at `power` (chargePower()). only a full draw pierces
function poweredHit(hit, power) {
  if (power >= 1) return hit;
  return { ...hit, damage: Math.round(hit.damage * power), reach: hit.reach * power, arrowSpeed: hit.arrowSpeed * power, knockback: hit.knockback * power, pierce: 0 };
}

// how tired the arm is after drawing for `seconds`: 0 until a full draw's been held its holdTime, up
// to 1 a second after that
function tiredness(weapon, seconds) {
  return Math.min(1, Math.max(0, seconds - weapon.chargeTime - weapon.holdTime));
}

// radians a bow drawn for `seconds` is shaking off the aim, up to its tiredAim. a jerky wander rather
// than a sway: a new lean every AIM_SHAKE.every seconds, eased into. the same for the same seconds, so
// where the drawn bow points (drawDrawnBow()) is where the shot goes
const AIM_SHAKE = { every: 0.07 };

function aimStray(weapon, seconds) {
  const tired = tiredness(weapon, seconds);
  if (tired <= 0 || weapon.tiredAim <= 0) return 0;
  const at = seconds / AIM_SHAKE.every;
  const i = Math.floor(at);
  const lean = (n) => arrowHash(n, 7) * 2 - 1;
  const t = at - i;
  const wander = lean(i) + (lean(i + 1) - lean(i)) * t * t * (3 - 2 * t);
  return ((weapon.tiredAim * Math.PI) / 180) * tired * wander;
}

// a hit's settings for whoever's using it: an enemy's damageScale, attackSpeed and tell (enemies.js). the
// player has none of them, so it's the same hit. following on from another hit or a roll (next) you've been
// warned already, so it's half the tell. a longer windup makes the next attack wait for this one to be over
// (a sword's combo used to start each swing again before it landed)
function wieldedHit(hit, settings, next = false) {
  const damage = settings.damageScale ?? 1;
  const rate = settings.attackSpeed ?? 1;
  const windup = Math.max(hit.windup, (settings.tell ?? 0) * (next ? 0.5 : 1));
  if (damage === 1 && rate === 1 && windup === hit.windup) return hit;
  const over = isRanged(hit) ? 0 : windup + hit.swingTime;
  return { ...hit, damage: hit.damage * damage, cooldown: Math.max(hit.cooldown / rate, over), windup };
}

// a bow being drawn, in picture px (art px, ART_SCALE world px each): from the shooter's shoulders out to
// its grip, half its length, how far its tips bend back at rest and fully drawn, and how far back from
// the grip the string comes at full draw, to under their chin. it's held shoulder px above their middle,
// and the more it points down the screen the nearer everything is to flat times as far out. facing you it's
// front times, wide is half its length (it's nearer you) and it's tilted like archers do, cant px down for
// every px across. facing away it's high px further, over their head.
// it starts low px lower and near px closer in and takes raise seconds to come up, then after a shot jumps
// kick px forward, the string shaking, and goes back there (POSE.loosed, poses.js). wood, back (its outside),
// string and twine (round the grip, light and dark) are its colours (the arrow's head is the weapon's colour).
// leaf is the one still growing on its upper limb, [px out from the limb, px along it, colour] each
const DRAWN_BOW = {
  grip: 12, half: 7, bend: 1.5, bent: 4, pull: 10,
  shoulder: 2.5, flat: 0.8, front: 0.55, wide: 10, cant: 0.35, high: 4,
  low: 5, near: 3, raise: 0.22, kick: 1.5,
  wood: '#a0764c', back: '#583b29', string: '#e2d0a0', twine: ['#e2d0a0', '#ab8f60'],
  leaf: [[2, 0, '#7c5638'], [3, 0, '#4f7a38'], [3, 1, '#74a544'], [4, 0, '#74a544'], [4, 1, '#a5cb5c']],
};

// a shot being drawn (bow is bowOut()'s, poses.js): the bow in the shooter's hands, a picture px at a time
// like its arrows. the limbs bend and the string and arrow come back until it's fully drawn, where it holds still, and once the
// arm tires (holdTime) it shakes off the aim, pointing where the shot would go (aimStray()). enemies
// show it too, so you can see an archer getting ready. just after a shot it has no arrow on it. world
// positions (inside camera.begin/end)
function drawDrawnBow(owner, bow) {
  const { angle, grip, nock, tips, lift, half, cant, side: upper = -1 } = drawnBowAt(owner, bow);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // world px of a point u picture px along the aim and v across it, on the same px as its owner's picture
  const at = (u, v) => [(cos * u - sin * v) * ART_SCALE, (sin * u + cos * v) * ART_SCALE];
  // each picture px once, the limbs over the string where they meet
  const px = new Map();
  const put = (u, v, colour) => {
    const [x, y] = at(u, v);
    px.set(`${Math.round(x / ART_SCALE)},${Math.round(y / ART_SCALE)}`, colour);
  };
  for (let s = 0; s <= 1; s += 0.05) {
    for (const side of [-1, 1]) put(nock + (tips - nock + side * half * cant) * s, side * half * s, DRAWN_BOW.string);
  }
  // how far out a limb is, v along it
  const limb = (v) => grip - (grip - tips) * (v / half) ** 2 + v * cant;
  for (const [out, along, colour] of DRAWN_BOW.leaf) put(limb(upper * half * 0.6) + out, upper * (half * 0.6 + along), colour);
  // two px thick like its icon and darker on the outside, thinning to one at the tips
  for (const [out, colour] of [[1, DRAWN_BOW.back], [0, DRAWN_BOW.wood]]) {
    for (let v = -half; v <= half; v += 0.25) if (!out || Math.abs(v) < half * 0.75) put(limb(v) + out, v, Math.abs(v) <= 1.5 ? DRAWN_BOW.twine[out] : colour);
  }
  const ctx = drawingContext;
  push();
  translate(Math.round(owner.x), Math.round(owner.y) - Math.round(lift) * ART_SCALE);
  for (const [key, colour] of px) {
    const [ax, ay] = key.split(',');
    ctx.fillStyle = colour;
    ctx.fillRect(ax * ART_SCALE, ay * ART_SCALE, ART_SCALE, ART_SCALE);
  }
  if (bow.since === null) drawArrowSprite(angle, bow.weapon.colour, ...at(nock + ARROW.length / ART_SCALE, 0));
  pop();
}

// where a bow that's out (bowOut() in poses.js) is: the angle it points, how far from its owner's middle its
// grip, its tips and the string's middle (nock) are, and how far up it's held (lift), in art px. also 0 to 1,
// how far drawn it is (or was for its last shot), raised, and put away since, and how far out the string was
// when it was let go (anchor), half its length, its tilt (cant), and which side the paw on the string's on
// EXPERIMENT(attack-poses): take out everything about raising it and after a shot (it's only `seconds`
// then), and shoulder, flat, front and high, here and in drawDrawnBow() and DRAWN_BOW
function drawnBowAt(owner, { weapon, seconds, since = null, from = 0 }) {
  const B = DRAWN_BOW;
  // the pull starts as it comes up and slows into the chin
  const pulled = (s) => (1 - Math.cos(Math.PI * Math.min(1, s / weapon.chargeTime))) / 2;
  const drawn = pulled(since === null ? seconds : from);
  const bent = since === null ? drawn : 0;
  const angle = owner.aimAngle + (since === null ? aimStray(weapon, seconds) : 0);
  if (!ATTACK_POSES) return { angle, half: B.half, cant: 0, lift: 0, grip: B.grip, tips: B.grip - B.bend - (B.bent - B.bend) * bent, nock: B.grip - B.bend - (B.pull - B.bend) * bent };
  // still held up for the first half of it, then down to where the next draw starts
  const away = since === null ? 0 : easeInOut(Math.min(1, Math.max(0, since / POSE.loosed - 0.4) / 0.6));
  const raised = since === null ? easeOut(seconds / B.raise) : easeOut(from / B.raise) * (1 - away);
  const kicked = since === null ? 0 : Math.max(0, 1 - since / 0.12);
  const { x, y } = owner.facing;
  const front = x === 0 && y > 0;
  const k = front ? B.front : 1 - (1 - B.flat) * Math.max(0, Math.sin(angle));
  const up = x === 0 && y < 0 ? B.high : 0;
  // the paw on the string's on the side they're aiming away from, so their arms never cross. straight up or
  // down, it stays on whichever it was
  if (Math.abs(Math.cos(angle)) > 0.15) owner.stringSide = Math.cos(angle) > 0 ? -1 : 1;
  const side = owner.stringSide ?? -1;
  const bend = front ? 1 : k;
  const grip = (B.grip - B.near * (1 - raised) + B.kick * kicked * drawn) * k + up;
  return {
    angle, drawn, raised, away, side,
    half: front ? B.wide : B.half,
    // the end by the elbow that's up is the low one. less when it's already turned that way by the aim
    cant: front ? -side * Math.max(0.1, B.cant - 0.7 * Math.abs(Math.cos(angle))) : 0,
    lift: B.shoulder - B.low * (front ? 0.2 : 1) * (1 - raised),
    grip,
    anchor: (B.grip - B.bend - (B.pull - B.bend) * drawn) * k + up,
    tips: grip - (B.bend + (B.bent - B.bend) * bent) * bend,
    nock: grip - (B.bend + (B.pull - B.bend) * bent + Math.cos(since * 90) * 1.5 * kicked * drawn) * k,
  };
}

// everything a hit does, for swings and arrows alike: damage, the target's particles flying the way it
// was hit (angle, radians), knockback the same way, stagger, the hit stop on the target, and the
// screen shake if either side has a camera (only this computer's player does, Character.camera, so
// it's multiplayer-safe). weapon is the hit's settings (comboHit()). the damage goes after those, so
// what dying does always comes last. then the bits that are just for show:
// the squash, the target's hitInvincible blink (PLAYER in config.js), a damage number, the sound, and a
// bigger shake for a kill
//
// multiplayer: this does the rules (knockback, stagger, the hit stop, damage) and the show (particles,
// numbers, shake, sounds) together. with a server, it would decide the hit and do the rules, and send
// "x hit y" to everyone, whose computers would do only the show. so a split into two functions here,
// with the show half reading target.camera like it already does to tell if the hit was on you
function hitWith(attacker, target, weapon, angle) {
  // a laser burns the wound shut and paint isn't blood (guns.js)
  if (weapon.bleeds !== false) target.burstParticles(target.hitParticles, angle); // particles.js
  // an enemy can take more or less of these (knockbackTaken and staggerTaken, enemies.js). the dummy
  // takes no knockback
  if (!weapon.lobbed) target.pushTowards(angle, weapon.knockback * (target.settings.knockbackTaken ?? 1), true);
  // a windup with poise shrugs off hits that stagger for no longer than it (the axe through a crowd)
  const stagger = weapon.stagger * (target.settings.staggerTaken ?? 1);
  if (!(target.swing?.windingUp && stagger <= target.swing.weapon.poise)) target.stagger = Math.max(target.stagger, stagger);
  // the hit that dazes them isn't one of the ones that hurts more for it
  const dazed = target.dazed > 0;
  const damage = weapon.damage * (dazed ? DAZE.hurt : 1);
  if (weapon.daze > 0) daze(target, weapon.daze);
  target.freeze(weapon.hitStop);
  attacker.fighting = target.fighting = ROLL.fightTime;
  // before the damage, so it pops up from where the hit landed whatever dying does
  if (!target.inPreview) DamageNumbers.add(target, damage, Boolean(target.camera), weapon.counter || dazed);
  target.struck?.(attacker);
  const health = target.health;
  target.hurt(damage);
  // the dummy refills instead of dying (ENEMY_DEATHS in enemies.js), so it's never a kill. one that's flying dies
  // when it lands (fling())
  const kill = target.dead || target.health <= 0;
  // hurting things gets breath back for rolling (ROLL in config.js). a car's no character, so it has none
  attacker.gainBreath?.(Math.min(health, damage) / ROLL.breathDamage + (kill ? ROLL.killBreath : 0));
  if (target.settings.squashes !== false) target.squash = COMBAT.squashTime;
  target.invincible = target.settings.hitInvincible ?? 0;
  (attacker.camera ?? target.camera)?.shake(weapon.shake + (kill ? COMBAT.killShake : 0), weapon.shakeTime);
  // heard across the map if this computer's player landed it (hitHeard)
  const heard = attacker.camera ? weapon.hitHeard : 0;
  weaponSound(target, (kill && weapon.killSound) || weapon.hitSound, weapon, heaviness(weapon), heard);
  // the player's own ouch (PLAYER in config.js)
  if (target.camera) weaponSound(target, target.settings.hurtSound);
}

// being knocked flying (crash in WEAPON_DEFAULTS), px, px/s and seconds. it's a lob: up and over at one speed, then a
// bounce and a slide. force is the knockback that sent them. least: the force it takes, or they're only shoved. far: how
// many px they go for each of it, and lift: how fast it sends them up. hop and skids: how much of the force and the speed
// is left in the bounce. wall: how fast they have to be going to be hurt by one, or to hurt someone. lands: they're back in
// control once they're down and this slow. near: how close they have to come to someone to hit them, and splash: how
// close to where a `big` one comes down. passes: how much of the force who they hit goes on with, and keeps: how much
// speed they've got left. grows: how much more each one after the first hurts. heavy: a knockbackTaken they bounce
// off instead. bounce: how much of their speed they come off that or a wall with. warms: how charged up everyone
// they hit leaves the next swing, to warmest at most, for `warm` seconds. nudge: the most a swing's aim is put right
// by, radians, to send them into someone up to `nearly` radians off it (nudged()). lead: how many px ahead the view
// looks while one's charged up, and leadTime: seconds it does after.
// then how it looks. spin: the force that turns them head over heels once by the time they're down. squeeze: how much
// thinner a knock squashes them along the way they're going, and they wobble back out of it, `wobble` radians a second,
// `settle` how fast that dies down. trail: seconds between puffs of dust off them. thud: the sound, pitch and volume of
// landing, and shake its px and seconds. kick: how far the view's knocked the way they went. rises: how much higher the
// sound of each one they hit is than the last
const FLING = {
  least: 300, far: 0.4, lift: 0.47, gravity: 1400, hop: 0.15, skids: 0.45, wall: 160, lands: 90,
  near: 11, splash: 60, big: 900, passes: 0.75, keeps: 0.7, grows: 0.2, heavy: 0.5, bounce: 0.22, stagger: 0.5, hitStop: 0.07,
  warms: 0.25, warmest: 0.75, warm: 4, nudge: 0.1, nearly: 0.3, lead: 120, leadTime: 0.8,
  spin: 450, squeeze: 0.3, wobble: 26, settle: 6, trail: 0.035, thud: ['club-slam', 1.6, 0.35], shake: [3, 0.15], kick: 9, rises: 0.12,
};

// how weapon would lob target: { force, rise, time, far, speed }, or null if it'd only shove them
function lobOf(target, weapon) {
  const force = weapon.knockback * (target.settings.knockbackTaken ?? 1);
  if (!(weapon.crash > 0) || target.settings.speed === 0 || force < FLING.least) return null;
  const rise = force * FLING.lift;
  const time = (2 * rise) / FLING.gravity;
  const far = force * FLING.far;
  return { force, rise, time, far, speed: far / time };
}

// target's about to be knocked flying towards angle by weapon. gives back the weapon for hitWith(), `lobbed` if it's
// taken care of the knocking. hit is the Set of everyone this blow's hurt so far, and nobody's hurt by the same one
// twice, however they all bounce about. it doesn't die till it's landed (Character.hurt()), so one that's been killed
// still flies into its friends
function fling(target, attacker, weapon, angle, hit) {
  const lob = lobOf(target, weapon);
  if (!lob) return weapon;
  // whatever it was doing doesn't bend the way it goes
  target.pushVelocity = { x: Math.cos(angle) * lob.speed, y: Math.sin(angle) * lob.speed };
  target.pushLocked = true;
  target.swing = target.follow = null;
  // turned: how many times it's gone round so far, and turns how many it'll have been when it lands, clockwise going
  // right. since: seconds since the last knock, and puff till the next bit of dust. hurt: has it had its own crash.
  // one hit again in the air carries on
  const { up = 0, turned = 0 } = target.flung ?? {};
  const turns = Math.round(turned) + Math.max(1, Math.round(lob.force / FLING.spin)) * (Math.cos(angle) < 0 ? -1 : 1);
  target.flung = { attacker, weapon, angle, hit, force: lob.force, up, rise: lob.rise, smacked: false, hurt: false, down: false, turned, turns, since: 0, puff: 0 };
  target.rollDust(angle + Math.PI);
  target.cry?.('launch'); // enemy.js
  return { ...weapon, lobbed: true };
}

// which way swing s sends target: where it's aimed. one that's off to the side curls in, to land where it would have
// from straight ahead
function lobAngle(s, target, targets, map) {
  const { owner, weapon, angle } = s;
  const x = target.x - owner.x;
  const y = target.y - owner.y;
  if (!(weapon.crash > 0)) return Math.atan2(y, x);
  const out = Math.hypot(x, y) + weapon.knockback * FLING.far;
  return nudged(Math.atan2(Math.sin(angle) * out - y, Math.cos(angle) * out - x), s, target, targets, map);
}

// angle, put right by a little if that sends target closer to someone it could hit: whoever's most in the way. only as
// it's batted: in the air nobody steers, so where they go is down to the aim
function nudged(angle, s, target, targets, map) {
  const down = target.y + feetBelowCentre(target.settings); // character.js
  const far = s.weapon.knockback * FLING.far;
  let off = FLING.nearly;
  for (const t of targets) {
    if (t === target || s.hit.has(t) || !t.hittable()) continue;
    const feet = t.y + feetBelowCentre(t.settings);
    const turn = Math.atan2(feet - down, t.x - target.x) - angle;
    const by = Math.atan2(Math.sin(turn), Math.cos(turn));
    if (Math.abs(by) < Math.abs(off) && Math.hypot(t.x - target.x, feet - down) < far && map.clearLine(target.x, down, t.x, feet)) off = by;
  }
  return off === FLING.nearly ? angle : angle + constrain(off, -FLING.nudge, FLING.nudge);
}

// a feetBox() with the room FLING.near gives it
function roundFeet({ x, y, w, h }) {
  return { x: x - FLING.near, y: y - FLING.near, w: w + FLING.near * 2, h: h + FLING.near * 2 };
}

// how far round them someone sent flying that hard hits when they come down, px, and is t's feet in that?
function splashSize(force) {
  return FLING.splash * Math.min(1, force / FLING.big);
}

function inSplash(t, x, y, size) {
  const feet = t.feetBox();
  const offX = Math.max(feet.x - x, 0, x - feet.x - feet.w);
  const offY = Math.max(feet.y - y, 0, y - feet.y - feet.h);
  return Math.hypot(offX, offY / SWING.flat) <= size;
}

// how squashed someone flying is, like COMBAT.squash: thin going sideways and short going up or down the screen
function flungSquash({ angle, since }) {
  return (Math.abs(Math.cos(angle)) > 0.7 ? -1 : 1) * FLING.squeeze * Math.cos(since * FLING.wobble) * Math.exp(-since * FLING.settle);
}

// turns someone flying round by however much gets them upright again just as they land, in `left` seconds, with dust off
// the back of them
function tumble(who, dt, left) {
  const f = who.flung;
  f.turned += (f.turns - f.turned) * (f.down ? 1 : Math.min(1, dt / Math.max(left, dt)));
  f.since += dt;
  f.puff -= dt;
  if (f.down || f.puff > 0) return;
  f.puff = FLING.trail;
  // a bit further up the screen so it's behind them
  if (!who.inPreview) Particles.burst('fling-trail', who.x - Math.cos(f.angle) * who.w / 2, who.y + who.h / 2 - 4, { height: who.h / 2 + f.up });
}

// moves someone flying up and down, into whoever's in the way, and lands them. walk() moves them along (character.js),
// or over a cliff fallOn() does it all (cliffs.js)
function flyOn(who, dt, world) {
  const f = who.flung;
  tumble(who, dt, (f.rise + Math.sqrt(f.rise ** 2 + 2 * FLING.gravity * f.up)) / FLING.gravity);
  f.rise -= FLING.gravity * dt;
  f.up = Math.max(0, f.up + f.rise * dt);
  // down a pit, which Character.update() does next (pits.js)
  const feet = who.feetBox();
  if (f.up === 0 && typeof Pits !== 'undefined' && Pits.over(world.map, feet.x + feet.w / 2, feet.y + feet.h / 2)) return;
  if (f.up === 0 && !f.down) touchDown(who, world);
  else if (f.up === 0 && f.hopping) {
    f.hopping = false;
    who.rollDust(f.angle);
  }
  const reach = roundFeet(who.feetBox());
  for (const other of f.attacker.targets(world)) {
    if (Math.hypot(who.pushVelocity.x, who.pushVelocity.y) < FLING.wall) break;
    if (other !== who && !f.hit.has(other) && other.hittable() && boxesOverlap(reach, other.feetBox())) crashInto(who, other);
  }
  if (f.up > 0 || Math.hypot(who.pushVelocity.x, who.pushVelocity.y) > FLING.lands) return;
  who.flung = null;
  who.rollDust(f.angle);
  if (who.health <= 0) who.die();
}

// back on the floor, knocking over whoever it comes down on, then it bounces and slides on a bit
function touchDown(who, world) {
  const f = who.flung;
  f.down = true;
  f.turned = f.turns;
  who.squash = COMBAT.squashTime;
  who.rollDust(undefined, 'slam-dust');
  who.rollSound(FLING.thud);
  f.attacker.camera?.shake(...FLING.shake);
  const feet = who.feetBox();
  const size = splashSize(f.force);
  for (const other of f.smacked ? [] : f.attacker.targets(world)) {
    if (other !== who && !f.hit.has(other) && other.hittable() && inSplash(other, feet.x + feet.w / 2, feet.y + feet.h / 2, size)) crashInto(who, other);
  }
  f.hopping = !f.smacked;
  if (f.hopping) f.rise = f.force * FLING.hop;
  who.pushVelocity.x *= FLING.skids;
  who.pushVelocity.y *= FLING.skids;
}

// what flying into something does: the crash, and nothing else the swing had
function crashHit(weapon, knockback) {
  return { ...weapon, lobbed: false, damage: weapon.crash, knockback, stagger: FLING.stagger, daze: 0, hitStop: FLING.hitStop, shake: weapon.shake / 2, hitSound: WEAPON_DEFAULTS.hitSound };
}

// it hurts them both, and more the more there've been. that's what the bat's for: it warms up the next swing too
// (MeleeSwing.holdBack())
function crashInto(who, other) {
  const f = who.flung;
  const push = who.pushVelocity;
  const speed = Math.hypot(push.x, push.y) || 1;
  // half the way it was going, half the way it caught them, like a ball
  const apart = Math.hypot(other.x - who.x, other.y - who.y) || 1;
  const angle = Math.atan2(push.y / speed + (other.y - who.y) / apart, push.x / speed + (other.x - who.x) / apart);
  const hit = crashHit(f.weapon, f.force * FLING.passes);
  f.hit.add(other);
  // everyone in it so far, who was batted too
  const count = f.hit.size;
  hit.damage = Math.round(hit.damage * (1 + FLING.grows * Math.max(0, count - 2)));
  hit.soundPitch *= 1 + FLING.rises * (count - 2);
  hitWith(f.attacker, other, fling(other, f.attacker, hit, angle, f.hit), angle);
  if (!f.hurt) {
    f.hurt = true;
    hitWith(f.attacker, who, { ...hit, knockback: 0, hitSound: null, killSound: null }, angle + Math.PI);
  }
  who.freeze(FLING.hitStop);
  f.since = 0;
  f.force *= FLING.keeps;
  const { attacker } = f;
  attacker.warmth = Math.min(FLING.warmest, FLING.warms * (count - 1));
  attacker.warmFor = FLING.warm;
  if (attacker.camera && !who.inPreview) DamageNumbers.say({ x: other.x, y: other.y - 32, h: other.h }, count > 3 ? 'Home run!' : `x${count}`, DAMAGE_NUMBER.bigSize, DAZE.colour);
  const left = other.settings.speed === 0 || (other.settings.knockbackTaken ?? 1) < FLING.heavy ? -FLING.bounce : FLING.keeps;
  push.x *= left;
  push.y *= left;
}

// a wall stopped them going at speed px/s
function smackWall(who, speed) {
  const f = who.flung;
  if (f.smacked || speed < FLING.wall) return;
  f.smacked = true;
  f.rise = Math.min(f.rise, 0);
  // it stops them going round too, so they drop off it the short way up
  f.turns = Math.round(f.turned);
  f.since = 0;
  who.rollDust(f.angle + Math.PI);
  who.pushVelocity = { x: 0, y: 0 };
  const hit = crashHit(f.weapon, speed * FLING.bounce);
  // it's only hurt the once, by this or by someone
  if (f.hurt) hit.damage = 0;
  f.hurt = true;
  // hitWith() takes its knockbackTaken off this
  hitWith(f.attacker, who, hit, f.angle + Math.PI);
}

// being dazed, by a heavy hit (daze in WEAPON_DEFAULTS). `least`: seconds it lasts at the shortest, however little
// staggerTaken a big enemy has. rest: seconds after it before they can be dazed again, so nobody's kept in it.
// hurt: how many times the damage they take during it. the rest is the stars going round their head (drawDazed()):
// how many, their colours, how fast they go round (radians a second) and how long they take to fade
const DAZE = { least: 1.2, rest: 2, hurt: 1.5, stars: 3, colour: '#ffd84a', shade: '#b9852a', spin: 5, fade: 0.2 };

// dazes target for that many seconds (times its staggerTaken, and one that can't be staggered can't be dazed)
function daze(target, seconds) {
  const taken = target.settings.staggerTaken ?? 1;
  if (target.dazeRest > 0 || taken === 0) return;
  target.dazed = Math.max(DAZE.least, seconds * taken);
  target.dazeRest = target.dazed + DAZE.rest;
  target.stagger = Math.max(target.stagger, target.dazed);
}

// a dazed character's stars, going round its head in world positions (inside camera.begin/end). the ones at the
// back are behind the head. five points, in the art's 2 px pixels
const DAZE_STAR = ['..#..', '#####', '.###.', '#...#'];
function drawDazed(who) {
  if (!(who.dazed > 0)) return;
  const alpha = Math.min(1, who.dazed / DAZE.fade);
  const px = (n) => Math.round(n / 2) * 2;
  const top = who.y - who.h / 2 + who.sink * who.h + 8;
  noStroke();
  for (let i = 0; i < DAZE.stars; i++) {
    const turn = who.dazed * DAZE.spin + (i * TWO_PI) / DAZE.stars;
    const side = Math.cos(turn);
    if (Math.sin(turn) < 0 && Math.abs(side) < 0.8) continue;
    const x = px(who.x + side * (who.w / 2 + 5)) - 5;
    const y = px(top + Math.sin(turn) * 6 + Math.sin(turn * 2 + i) * 2) - 4;
    const paint = (colour, down) => {
      const c = color(colour);
      c.setAlpha(255 * alpha);
      fill(c);
      DAZE_STAR.forEach((line, row) => [...line].forEach((on, col) => { if (on === '#') rect(x + col * 2, y + row * 2 + down, 2, 2); }));
    };
    paint(DAZE.shade, 2);
    paint(DAZE.colour, 0);
  }
}

// how deep a hit sounds: lower the more knockback it has, so a combo's big last hit thuds, by the
// weapon's soundWeight. 1 for a weight of 0. power is how far a shot was drawn (chargePower()), and a
// weak one twangs higher. never below 0.1, where a big weight would stop it playing
function heaviness(weapon, power = 1) {
  return Math.max(0.1, 1 + weapon.soundWeight * (0.1 - Math.min(weapon.knockback / 1000, 0.4) + 0.3 * (1 - power)));
}

// the same sound again within `together` ms gets quieter each time, or a swing through a crowd adds up to one huge hit
const SAME_SOUND = { together: 60, name: null, at: 0, count: 0 };

// plays the sound called `name` (a sound file, or null for none) from where `who` is, with the weapon's
// soundVolume, soundPitch and soundWobble (weapon null for none of them), at `rate` times its speed
// (heaviness()), and never quieter than minVolume (0 to 1) however far away. the weapon editor's
// preview characters only play while its Sound tab is open (WeaponPreview's audible), at full volume.
// gives back the voice (for Sound.stop()), or null if nothing played
function weaponSound(who, name, weapon = null, rate = 1, minVolume = 0) {
  if (!name || (who.inPreview && !who.audible)) return null;
  const wobble = weapon?.soundWobble ?? 0;
  const again = SAME_SOUND.name === name && millis() - SAME_SOUND.at < SAME_SOUND.together;
  if (!again) Object.assign(SAME_SOUND, { name, at: millis(), count: 0 });
  SAME_SOUND.count++;
  // worldMap is the game's (sketch.js)
  // multiplayer: assumes whoever made the sound is on this computer's map. with rooms, characters would
  // need to know their own map (who.map) for this
  return playSound(name, who.inPreview ? null : { x: who.x, y: who.y, map: worldMap }, null, { // sound.js
    rate: rate * (weapon?.soundPitch ?? 1) * randomBetween(1 - wobble, 1 + wobble),
    volume: (weapon?.soundVolume ?? 1) / SAME_SOUND.count ** 2,
    minVolume,
  });
}

// ---------- damage numbers ----------

// how each hit's damage pops up from what it hit (DamageNumbers). in px, px/s and seconds: it jumps up
// at rise, falls back with gravity and fades out over time. size is how big a number is, or bigSize
// for a hit of big or more damage, both small since a crowd throws up a lot of them. the player's are in
// playerColour, so you can tell they're yours
const DAMAGE_NUMBER = { time: 0.75, rise: 150, gravity: 380, spread: 40, size: 10, bigSize: 15, big: 9, colour: '#ffffff', playerColour: '#ff6b6b', outline: '#1a1a1a' };

// the damage numbers flying, for everyone's hits. hitWith() adds them, sketch.js moves and draws them
// on top of everything and forgets them on changing map
const DamageNumbers = {
  // each { x, y, vx, vy, age, text, size, colour }, x and y in world px
  list: [],

  // amount is the hit's damage, mine is whether it hit this computer's player, and counter whether it's a
  // hit back after a dodge (Character.dodged()). colour's for mine, if not playerColour (HARM in config.js)
  add(target, amount, mine, counter = false, colour = DAMAGE_NUMBER.playerColour) {
    const shown = Math.round(amount);
    if (shown <= 0) return;
    const size = shown < DAMAGE_NUMBER.big ? DAMAGE_NUMBER.size : DAMAGE_NUMBER.bigSize;
    this.say(target, String(shown), size, mine ? colour : counter ? ROLL.counterColour : DAMAGE_NUMBER.colour);
  },

  // words popping up off someone the same way
  say(target, words, size, colour) {
    // turned off in the pause menu (GAME_SETTINGS in config.js)
    if (!GAME_SETTINGS.damageNumbers) return;
    this.list.push({
      x: target.x, y: target.y - target.h / 2,
      vx: randomBetween(-DAMAGE_NUMBER.spread, DAMAGE_NUMBER.spread), vy: -DAMAGE_NUMBER.rise,
      age: 0, text: words, size, colour,
    });
  },

  update(dt) {
    for (const n of this.list) {
      n.age += dt;
      n.vy += DAMAGE_NUMBER.gravity * dt;
      n.x += n.vx * dt;
      n.y += n.vy * dt;
    }
    this.list = this.list.filter((n) => n.age < DAMAGE_NUMBER.time);
  },

  // world positions (inside camera.begin/end). each pops in bigger, then shrinks back and fades
  draw() {
    for (const n of this.list) {
      const t = n.age / DAMAGE_NUMBER.time;
      const bigger = 1 + 0.5 * Math.max(0, 1 - t * 8);
      const alpha = 255 * Math.min(1, 3 * (1 - t));
      setText(14); // comes out as 15, the smallest it goes (utils.js)
      const outline = color(DAMAGE_NUMBER.outline);
      const c = color(n.colour);
      outline.setAlpha(alpha);
      c.setAlpha(alpha);
      stroke(outline);
      strokeWeight(3);
      fill(c);
      // scaled rather than a bigger text size, since those only go in steps
      push();
      translate(n.x, n.y);
      scale(bigger * n.size / 15);
      text(n.text, 0, 0);
      pop();
    }
  },

  clear() {
    this.list = [];
  },
};

// ---------- a melee swing ----------

// one swing. it hits anything in an arc centred on where the owner was aiming when they swung, and
// each thing only once. Character.attack() (character.js) makes it, updates it and draws it
class MeleeSwing {
  // owner: whoever's swinging. weapon: its settings (makeWeapon()). angle: in radians. backhand: swing the
  // other way, so swings go back and forth
  constructor(owner, weapon, angle, backhand) {
    this.owner = owner;
    this.weapon = weapon;
    this.angle = angle;
    this.backhand = backhand;
    // seconds since it started sweeping, below 0 while it's still winding up (its windup)
    this.time = -weapon.windup;
    // everything it's already hit
    this.hit = new Set();
    // the time it last hit something, or the ground, for how it's drawn (drawnSwing() in swings.js)
    this.struckAt = 0;
    // for how it moves (swings.js): the item it's swung with, or null for claws and the like, and how far
    // round from angle the last attack left the weapon, or null if it wasn't out
    this.item = owner.heldItem();
    this.from = swingFrom(this, owner.follow);
    // is attack still held, keeping it back (holdBack()), and seconds it has been since its windup
    this.charging = holdsBack(weapon) && owner.holding;
    this.charge = 0;
    if (batted(this)) this.backhand = battedBackhand(owner); // batting.js
    // EXPERIMENT(attack-poses): take out the next line
    // facing you, the first one comes from the side the arm it's in is on, not from across them
    if (cutsDown(this, directionFromAngle(angle))) this.backhand = !backhand; // swings.js
  }

  // 0 to 1, how charged up it is, or was when it was let go
  get power() {
    return Math.min(1, this.charge / (this.weapon.chargeTime || 1));
  }

  // held at the top of its windup for as long as attack is, still following the aim. a quick click's let go before
  // it gets there, so that's just a normal swing. gives back false once it's let go
  holdBack(dt) {
    const { owner, weapon } = this;
    if (owner.holding) {
      this.angle = owner.aimAngle;
      this.time += dt;
      if (this.time < 0) return true;
      this.time = -1e-6;
      if (batted(this)) this.backhand = battedBackhand(owner);
      const before = this.charge;
      // whoever the last one sent flying into others (crashInto())
      if (owner.warmFor > 0) this.charge = Math.max(before, owner.warmth * weapon.chargeTime);
      owner.warmFor = 0;
      this.charge += dt;
      // looks where it's going to send them (Camera.lead)
      if (weapon.charged?.crash > 0) {
        owner.lead = { x: Math.cos(this.angle) * this.power * FLING.lead, y: Math.sin(this.angle) * this.power * FLING.lead };
        owner.leadFor = FLING.leadTime;
      }
      if (before < weapon.chargeTime && this.charge >= weapon.chargeTime) weaponSound(owner, weapon.drawSound, weapon);
      return true;
    }
    this.charging = false;
    if (this.charge === 0) return false;
    this.weapon = chargedHit(weapon, this.power);
    // worked out again for its new reach (swingRoom() in swings.js)
    this.room = null;
    // from now, not from when it was raised
    owner.attackCooldown = this.weapon.cooldown;
    owner.comboLeft = this.weapon.cooldown + this.weapon.comboWindow;
    return false;
  }

  get finished() {
    return this.time >= this.weapon.swingTime;
  }

  // still winding up, so it hasn't hit anything yet. a stagger cancels it then (Character.update())
  get windingUp() {
    return this.time < 0;
  }

  // targets: who it's allowed to hurt (enemies for the player's swing, the player for an enemy's).
  // map: whose walls it can't hit through (tilemap.js)
  update(dt, targets, map) {
    if (this.charging && this.holdBack(dt)) return;
    const before = this.time;
    this.time += dt;
    if (this.windingUp) return;
    // the lunge and the whoosh go with the sweep, not the windup
    if (before <= 0) {
      this.owner.pushTowards(this.angle, this.weapon.lunge);
      weaponSound(this.owner, this.weapon.attackSound, this.weapon, heaviness(this.weapon));
    }
    this.hitTargets(targets, map);
  }

  // hits everything in the arc it hasn't hit yet, as the blade gets round to it (swept()), but not
  // through walls. a Jab does its own. one rolling through it, or out of where it would have hit them, has
  // dodged it for good
  hitTargets(targets, map) {
    const lands = (target) => this.reaches(target) && this.swept(target) && this.clearTo(target, map);
    for (const target of targets) {
      const dodging = target.dodging();
      if (!(dodging || target.hittable()) || this.hit.has(target)) continue;
      // them, stood where they started rolling
      if (!lands(target) && !(dodging && lands(Object.assign(Object.create(target), target.roll.from)))) continue;
      if (dodging) this.missed(target);
      // knocked away from whoever hit it, or where they're aiming if that sends it flying
      else this.strike(target, lobAngle(this, target, targets, map));
    }
  }

  // target rolled through it, so it can't hit them any more and its owner stumbles
  missed(target) {
    this.hit.add(target);
    target.dodged();
    this.owner.stumbles();
  }

  // hits one target, knocking it towards angle (radians). the swinger stops for the hit too, which is
  // what makes it feel like it connected (longer for a kill, COMBAT.killHitStop), and bounces back off
  // the first thing it hits
  //
  // multiplayer: the swinger's freeze here is the hit stop you feel when you hit an enemy, see
  // Character.freeze() (character.js) for why it's awkward with lag
  strike(target, angle, weapon = this.weapon) {
    this.hit.add(target);
    this.struckAt = this.time;
    const hit = fling(target, this.owner, weapon, angle, this.hit);
    hitWith(this.owner, target, hit, angle);
    if (hit.lobbed) this.owner.camera?.kick(angle, FLING.kick * this.power);
    this.owner.freeze(target.dead || target.health <= 0 ? Math.max(weapon.hitStop, COMBAT.killHitStop) : weapon.hitStop);
    if (this.hit.size === 1) this.owner.pushTowards(angle + Math.PI, this.weapon.recoil, true);
  }

  // is any part of the target's body inside the swing?
  reaches(target) {
    const ox = this.owner.x;
    const oy = this.owner.y;
    const body = target.bodyBox();

    // the closest point of their body. if that's out of reach then all of it is
    const nearX = constrain(ox, body.x, body.x + body.w);
    const nearY = constrain(oy, body.y, body.y + body.h);
    // on the floor, where a swing's a circle. it's an oval on the screen (SWING.flat in swings.js)
    const distance = Math.hypot(nearX - ox, (nearY - oy) / SWING.flat);
    if (distance > this.weapon.reach) return false;
    // right on top of the owner always hits
    if (distance < 1) return true;

    // is it in the arc? checks the closest point and the middle, so a big body that's only partly
    // in the arc still counts
    return this.inArc(nearX, nearY) || this.inArc(body.x + body.w / 2, body.y + body.h / 2);
  }

  // has the blade got round to it? a moment after the sweep starts, so the hit stop holds it in what it
  // hit, not still raised. it's been all the way round well before the swing's over
  swept(target) {
    const way = swingWay(this); // swings.js
    const half = radians(this.weapon.arc) / 2;
    return way * swingPose(this).off >= Math.min(way * this.round(target.x, target.y), half) - 0.1;
  }

  // no wall between the owner's feet and the target's: the same walls that stop arrows (clearLine() in
  // tilemap.js), so not deep water. feet, not middles, since a head pokes up over the wall behind it
  clearTo(target, map) {
    const feet = (c) => c.y + feetBelowCentre(c.settings); // character.js
    return map.clearLine(this.owner.x, feet(this.owner), target.x, feet(target));
  }

  inArc(x, y) {
    return Math.abs(this.round(x, y)) <= radians(this.weapon.arc) / 2;
  }

  // how far round from the aim a point on the screen is, radians on the floor (toFloor() in swings.js)
  round(x, y) {
    return angleDifference(toFloor(Math.atan2(y - this.owner.y, x - this.owner.x)), toFloor(this.angle));
  }

  // the weapon and its slash (swings.js). behind draws only a weapon that's behind its owner
  draw(behind = false) {
    drawSwing(this, behind);
  }
}

// ---------- a slam ----------

// how a slam comes down: the part of its swingTime the drop takes (it's lying on the ground for the rest), how
// much of its hit's shake and hit stop landing on nothing has, and the particle effects it throws up
// (particles.js): dust, and bits in the ground's own colour. square: how many px from where it lands is right under
// it, for tipDamage. squareStop: times the hit stop for that one
const SLAM = { drop: 0.36, shake: 0.55, stop: 0.6, square: 10, squareStop: 1.6, dust: 'slam-dust', bits: 'slam-bits' };

// its shockwave (shock): px/s it runs out at, how many px of ground it's shaking at once, how much of the slam's damage
// and knockback it does, and how many px away you still feel an enemy's slam land
const SHOCK = { speed: 330, width: 18, hurts: 0.5, felt: 420 };

// one slam from a "slam" weapon, like the wooden club: heaved up over the shoulder and dropped on the ground in
// front, where everything within its impact is hit in the same moment and knocked away from it. nothing's
// hit before it lands, so it's dodged by not being there. windup, lunge and a stagger cancelling it
// work like a swing's (MeleeSwing), and arc does nothing. how it moves is slamPose() in swings.js
class Slam extends MeleeSwing {
  constructor(owner, weapon, angle) {
    // the picture's flipped aiming left, so it's lit from above both ways
    super(owner, weapon, angle, Math.cos(angle) < 0);
    // where and when it hit the ground, { x, y (world px), time, strokes (slamStrokes() in swings.js), out (px its
    // shockwave's got to), wave (shockStrokes()) }, or null while it's still up
    this.landed = null;
  }

  // seconds from the start of the drop till it lands
  get drop() {
    return this.weapon.swingTime * SLAM.drop;
  }

  hitTargets(targets, map) {
    if (this.landed) return this.shockwave(targets, map);
    if (this.time < this.drop) return;
    this.land(targets, map);
    const { weapon } = this;
    const lands = (target) => this.reaches(target) && this.clearTo(target, map);
    // the closest gets the worst of it: dazed, and hit harder if it came down right on top of them
    const [closest] = targets.filter((t) => !t.dodging() && t.hittable() && lands(t)).sort((a, b) => this.offBy(a) - this.offBy(b) || this.offBy(a, true) - this.offBy(b, true));
    for (const target of targets) {
      const dodging = target.dodging();
      if (!(dodging || target.hittable())) continue;
      if (!lands(target) && !(dodging && lands(Object.assign(Object.create(target), target.roll.from)))) continue;
      if (dodging) this.missed(target);
      else if (target !== closest) this.strike(target, this.awayFrom(target), { ...weapon, daze: 0 });
      else if (this.offBy(target) <= SLAM.square) this.strike(target, this.awayFrom(target), { ...weapon, damage: weapon.damage * weapon.tipDamage, hitStop: weapon.hitStop * SLAM.squareStop });
      else this.strike(target, this.awayFrom(target));
    }
  }

  // on along the ground from there, hitting whoever it gets to. rolling through it dodges it, like anything else
  shockwave(targets, map) {
    const { weapon, landed } = this;
    const from = landed.out;
    if (from >= weapon.shock) return;
    landed.out = Math.min(weapon.shock, weapon.impact + (this.time - landed.time) * SHOCK.speed);
    shockDebris(this, map, from); // swings.js
    for (const target of targets) {
      if (this.hit.has(target) || !(target.dodging() || target.hittable())) continue;
      const off = this.offBy(target);
      if (off > landed.out || off < from - SHOCK.width || !this.clearTo(target, map)) continue;
      if (target.dodging()) this.missed(target);
      else this.strike(target, this.awayFrom(target), { ...weapon, damage: weapon.damage * SHOCK.hurts, knockback: weapon.knockback * SHOCK.hurts, daze: 0 });
    }
  }

  // px along the floor from its owner that it comes down
  outTo() {
    return slamOut(this); // swings.js
  }

  // hitting the ground, whoever's there or not
  land(targets, map) {
    const { owner, weapon } = this;
    const out = this.outTo();
    const angle = toFloor(this.angle);
    const x = owner.x + Math.cos(angle) * out;
    const y = owner.y + feetBelowCentre(owner.settings) + Math.sin(angle) * out * SWING.flat; // character.js
    this.landed = { x, y, time: this.time, strokes: slamStrokes(angle, weapon.impact), out: weapon.impact, wave: weapon.shock > 0 ? shockStrokes(x, y, map) : [] };
    this.struckAt = this.time;
    owner.freeze(weapon.hitStop * SLAM.stop);
    owner.camera?.shake(weapon.shake * SLAM.shake, weapon.shakeTime);
    // you feel a big one land near you
    if (weapon.shock > 0) for (const t of targets) t.camera?.shake(weapon.shake * SLAM.shake * Math.max(0, 1 - Math.hypot(t.x - x, t.y - y) / SHOCK.felt), weapon.shakeTime);
    if (owner.settings.squashes !== false) owner.squash = COMBAT.squashTime;
    weaponSound(owner, weapon.landSound, weapon, heaviness(weapon));
    slamDebris(this, map); // swings.js
  }

  // the way it knocks target: away from where it landed, or the way it was aimed if it landed on them
  awayFrom(target) {
    const dx = target.x - this.landed.x;
    const dy = target.y + feetBelowCentre(target.settings) - this.landed.y;
    return Math.hypot(dx, dy) < 10 ? this.angle : Math.atan2(dy, dx);
  }

  // how many px on the floor from where it landed to the ground target's stood on, or to the middle of that
  offBy(target, middle = false) {
    const body = target.bodyBox();
    const deep = Math.min(body.h, target.settings.feetHeight ?? body.h);
    const x = middle ? body.x + body.w / 2 : constrain(this.landed.x, body.x, body.x + body.w);
    const y = middle ? body.y + body.h - deep / 2 : constrain(this.landed.y, body.y + body.h - deep, body.y + body.h);
    return Math.hypot(x - this.landed.x, (y - this.landed.y) / SWING.flat);
  }

  reaches(target) {
    return this.offBy(target) <= this.weapon.impact;
  }

  // is a spot on the floor in it? fire and plants go by this too
  inArc(x, y) {
    return this.landed !== null && Math.hypot(x - this.landed.x, (y - this.landed.y) / SWING.flat) <= this.weapon.impact;
  }

  // what's on the ground under everyone, in world positions (swings.js)
  drawFloor() {
    drawShock(this);
  }
}

// how high a leap goes, px, and how far up nothing on the ground can hit it
const LEAP = { height: 74, over: 14 };

// a slam that jumps: it crouches for its windup, then flies to whoever's nearest where it's aimed (as they were when it
// took off, so keep moving) and comes down on them. it's up for the drop part of its swingTime
class Leap extends Slam {
  constructor(owner, weapon, angle) {
    super(owner, weapon, angle);
    // px it's jumping, { x, y }, once it's off the ground
    this.jump = null;
  }

  // how high up it is now, px (Character.air)
  get air() {
    const t = this.time / this.drop;
    return t > 0 && t < 1 ? LEAP.height * 4 * t * (1 - t) : 0;
  }

  update(dt, targets, map, world) {
    const now = this.time + dt;
    if (now > 0 && !this.landed) {
      this.jump ??= this.jumpTo(targets);
      const part = Math.min(dt, now, this.drop - this.time) / this.drop;
      this.owner.moveBy(world, this.jump.x * part, this.jump.y * part);
    }
    super.update(dt, targets, map, world);
  }

  jumpTo(targets) {
    const { owner, weapon } = this;
    const most = weapon.reach - weapon.impact;
    const feet = (c) => c.y + feetBelowCentre(c.settings); // character.js
    const spots = targets.filter((t) => !t.dead && Math.abs(this.round(t.x, t.y)) < 1).map((t) => ({ x: t.x - owner.x, y: feet(t) - feet(owner) }));
    const far = ({ x, y }) => Math.hypot(x, y / SWING.flat);
    const [spot] = spots.sort((a, b) => far(a) - far(b));
    if (!spot) return { x: Math.cos(toFloor(this.angle)) * most, y: Math.sin(toFloor(this.angle)) * most * SWING.flat };
    const part = Math.min(1, most / (far(spot) || 1));
    return { x: spot.x * part, y: spot.y * part };
  }

  // on its own feet
  outTo() {
    return 0;
  }
}

// ---------- a jab ----------

// in px unless said: width is how wide a jab's point is (it hits a body this close to its tip), and
// checkEvery the most the point moves between hit checks (less than a body's width, so it can't skip
// through someone). extend is the part of its swingTime the point takes to get all the way out, quick
// and then slowing, then it's held there for the rest. tip is the outer part of its reach where its tipDamage counts
const JAB = { width: 10, checkEvery: 6, extend: 0.5, tip: 0.3 };

// one jab from a "jab" weapon, like the spear: its point goes straight out from the owner's middle
// towards where they aimed, out to its reach, and stops at the first body it touches, hitting whatever's
// touching the point right then. so it hits one thing (or a few stood right on top of each other) and
// never anything behind that, and it has to be aimed, which is the price of its long reach. something
// walking onto the held point still gets hit. windup, lunge, recoil, hit stop and a stagger cancelling it
// work like a swing's (MeleeSwing), and arc does nothing. Character.attack() (character.js) makes it
class Jab extends MeleeSwing {
  constructor(owner, weapon, angle) {
    super(owner, weapon, angle, false);
    // px from the owner's middle out to the point
    this.tip = 0;
    // px out to the wall it stopped at
    this.wall = Infinity;
  }

  // moves the point out, checking every JAB.checkEvery px and at least once a frame, and stops at the
  // first thing it touches, or at a wall (where it stays), and never hits anyone behind one (clearTo())
  hitTargets(targets, map) {
    if (this.hit.size > 0) return;
    const out = Math.min(this.wall, this.weapon.reach * easeOut(this.time / (this.weapon.swingTime * JAB.extend))); // swings.js
    const r = JAB.width / 2;
    const down = feetBelowCentre(this.owner.settings); // character.js
    do {
      const next = Math.min(out, this.tip + JAB.checkEvery);
      const x = this.owner.x + Math.cos(this.angle) * next;
      const y = this.owner.y + Math.sin(this.angle) * next;
      // the floor under the point, along from the owner's feet like an arrow's
      if (!map.clearLine(this.owner.x, this.owner.y + down, x, y + down)) {
        this.wall = this.tip;
        return;
      }
      this.tip = next;
      const touching = (b) => x > b.x - r && x < b.x + b.w + r && y > b.y - r && y < b.y + b.h + r;
      const dodger = targets.find((target) => target.dodging() && touching(target.bodyBox()) && this.clearTo(target, map));
      if (dodger) {
        this.missed(dodger);
        return;
      }
      const struck = targets.filter((target) => target.hittable() && touching(target.bodyBox()) && this.clearTo(target, map));
      if (struck.length > 0) {
        // knocked the way it was jabbed, harder at the tip (tipDamage)
        const tipped = next >= this.weapon.reach * (1 - JAB.tip);
        const weapon = tipped ? { ...this.weapon, damage: this.weapon.damage * this.weapon.tipDamage } : this.weapon;
        for (const target of struck) this.strike(target, this.angle, weapon);
        return;
      }
    } while (this.tip < out);
  }
}

// ---------- an arrow ----------

const ARROW = {
  // px: how long an arrow looks, and the most it moves between hit checks (less than a body's width,
  // so a fast arrow on a slow frame can't skip through someone)
  length: 18,
  checkEvery: 8,
  // seconds it stays stuck in a wall or the ground before it's gone, breaking up over the last third
  stickTime: 1.5,
  // its wood and feathers (its head is its weapon's colour), and how many angles it's drawn at
  // (arrowPixels())
  shaft: '#8b5a2b',
  fletch: '#d0564a',
  turns: 64,
  // ---------- in liquids (liquid, tiles.js) ----------
  // landing in one it splashes (Surface.plop() in surface.js), then sinks out of sight: seconds it
  // takes and px it goes down the screen as it does, seen through the liquid as much as its See
  // through (clarity) and wobbling a picture px
  sinkTime: 1.2,
  sinkDepth: 8,
  // flying this many px or less over a liquid it skims it, a ring every skimEvery px
  skim: 5,
  skimEvery: 26,
  // its reflection over a liquid, how much of the arrow's colour (the rest the liquid's)
  reflection: 0.45,
  // shot by someone standing in a liquid: it flies from just over the surface, at least lowest px up,
  // and for its first wetFor seconds drips the liquid's Drips (dripParticles) every dripEvery
  lowest: 6,
  wetFor: 0.35,
  dripEvery: 0.08,
};

// one arrow from a "shoot" weapon. it flies from the owner's middle towards where they were aiming,
// hits the first target it touches (and flies on through its pierce more, if fully drawn), and stops at walls (tiles that block sight, so it flies over deep water
// like enemies see over it) and solid objects (blocked()). it drops as it nears its reach and lands there. top down like particles
// (particles.js): x, y is its spot on the floor and height is how far above that it is, so it's drawn
// height px up the screen with its shadow on the floor. Character.attack() (character.js) makes it,
// and sketch.js keeps every arrow in the air in its arrows list, updates them and draws them
//
// it's its weapon's arrowImage (art.js), or drawn a picture px at a time without one (arrowPixels()).
// over a liquid it's mirrored in it, landing in one it splashes and sinks, low over one it skims it,
// and shot by someone standing in one it flies low and dripping (ARROW)
class Arrow {
  // owner: whoever shot it. weapon: its settings (makeWeapon()). angle: which way, in radians
  constructor(owner, weapon, angle) {
    this.owner = owner;
    this.weapon = weapon;
    this.angle = angle;
    const down = feetBelowCentre(owner.settings); // character.js
    this.x = owner.x;
    this.y = owner.y + down;
    this.startHeight = down;
    // px flown so far, and who it's gone through (its weapon's pierce)
    this.travelled = 0;
    this.pierced = new Set();
    // seconds it's been stuck in something, or null while it's flying
    this.stuck = null;
    // { liquid, time } once it's landed in a liquid and is sinking, or null
    this.sinking = null;
    // shot from a liquid: from just over the surface where they're sunk in, dripping it as it goes,
    // and a ring at their feet from the bow's kick
    const wading = owner.sink > 0.05 && owner.liquid?.liquid ? owner.liquid : null;
    this.wet = wading;
    this.wetFor = ARROW.wetFor;
    this.dripIn = 0;
    this.skimAt = ARROW.skimEvery;
    if (owner.sunkBy(owner.h)) this.startHeight = Math.max(ARROW.lowest, owner.drawnUp()); // character.js
    if (wading) {
      if (typeof Surface !== 'undefined') Surface.ringAt(wading, owner.x, this.y, owner.w * 0.8); // surface.js
    }
    this.height = this.startHeight;
    // the bottom of whoever shot it, where their shadow starts (shadowSpot())
    this.footY = owner.y + owner.h / 2;
    this.seed = Math.floor(Math.random() * 1e6);
    // caught fire going through one: { effect, state } (fire.js), or null
    this.burning = null;
    // sent back by a frying pan (pan.js), who to, or null, whether it's nearly there, and seconds it's still stopped on it
    this.batted = false;
    this.home = null;
    this.arriving = false;
    // how it's getting round to the front of them (carryRound())
    this.carried = null;
    this.heldFor = 0;
    // its spot's gone over the top edge of a wall it's flying down the screen into (blocked())
    this.over = false;
  }

  // false once it's gone. world is what characters know (top of character.js)
  update(dt, world) {
    if (this.heldFor > 0) {
      this.heldFor -= dt;
      carryRound(this, dt); // pan.js
      return true;
    }
    if (this.sinking) {
      this.sinking.time += dt;
      return this.sinking.time < ARROW.sinkTime;
    }
    if (this.stuck !== null) {
      this.stuck += dt;
      return this.stuck < ARROW.stickTime;
    }
    const map = world.map;
    // how high the ground it was shot from is, px
    this.from ??= this.levelAt(map, this.x, this.y);
    this.dripping(dt);
    let left = Math.min(this.weapon.arrowSpeed * dt, this.weapon.reach - this.travelled);
    // after them till it's nearly there, so it doesn't turn back if it misses
    if (this.home && !this.home.dead && !this.arriving) {
      const [x, y] = [this.home.x - this.x, this.home.y + feetBelowCentre(this.home.settings) - this.y];
      this.angle = Math.atan2(y, x);
      this.arriving = Math.hypot(x, y) < left + TILE;
    }
    const cos = Math.cos(this.angle);
    const sin = Math.sin(this.angle);
    // its spot going over a wall's top edge into it, flying down the screen (blocked())
    const overAt = (y) => this.over || (sin > 0 && map.rowAt(y) > map.rowAt(this.y) && !this.ground(map, this.x, this.y) && this.ground(map, this.x, y));
    while (left > 0) {
      const step = Math.min(left, ARROW.checkEvery);
      left -= step;
      const x = this.x + cos * step;
      const y = this.y + sin * step;
      const tile = map.get(map.colAt(x), map.rowAt(y));
      if (this.blocked(map, x, y, overAt(y))) {
        // on up to it a px at a time, so it sticks in it rather than up to a step short
        let near = 0;
        while (near + 1 < step && !this.blocked(map, this.x + cos * (near + 1), this.y + sin * (near + 1), overAt(this.y + sin * (near + 1)))) near++;
        this.over = overAt(this.y + sin * near) && this.ground(map, this.x + cos * near, this.y + sin * near);
        this.x += cos * near;
        this.y += sin * near;
        this.travelled += near;
        this.stick(map);
        return true;
      }
      this.over = overAt(y) && this.ground(map, x, y);
      this.x = x;
      this.y = y;
      this.travelled += step;
      this.height = this.startHeight * this.fall(this.travelled / this.weapon.reach);
      this.skimming(tile, step);
      const catcher = this.targets(world).find((t) => t.swing?.catches?.(this));
      if (catcher) {
        catcher.swing.sendBack(this, world); // pan.js
        return true;
      }
      // rolled through, it flies on past them for good
      const dodger = this.targets(world).find((t) => t.dodging() && !this.pierced.has(t) && this.touches(t));
      if (dodger) {
        this.pierced.add(dodger);
        dodger.dodged();
      }
      const target = this.targets(world).find((t) => t.hittable() && !this.pierced.has(t) && this.touches(t));
      if (target) {
        const on = this.goesThrough(target);
        this.strike(target);
        this.pierced.add(target);
        if (!on) return false;
      }
    }
    if (this.travelled >= this.weapon.reach) this.land(map);
    return true;
  }

  // how high the ground is at world x, y, px (cliffs.js)
  levelAt(map, x, y) {
    return typeof Cliffs === 'undefined' || !map.forFrame ? 0 : Cliffs.level(map, x, y);
  }

  // does it fly on once it's hit target? a full draw goes through its pierce of them first, and one that's been sent back
  // to someone stops at them
  goesThrough(target) {
    return target !== this.home && this.pierced.size < this.weapon.pierce;
  }

  // owner's sent it back the way of angle (Parry in pan.js), after home if there's anyone, so it's their shot now, setting
  // off again from out px in front of them
  sentBack(owner, angle, out, weapon, home) {
    const down = feetBelowCentre(owner.settings);
    Object.assign(this, {
      owner, angle, weapon, home, arriving: false, batted: true, travelled: 0, pierced: new Set(), from: undefined, over: false, wet: null,
      x: owner.x + Math.cos(angle) * out, y: owner.y + down + Math.sin(angle) * out,
      height: down, startHeight: down, footY: owner.y + owner.h / 2,
    });
  }

  // how high it still is t of the way to its reach (0 to 1), from 1 at the start: level for most of the
  // way, then down onto the floor right at its reach. a gun's shots fall their own way (guns.js)
  fall(t) {
    return 1 - t ** 4;
  }

  // who it can hit: whoever its owner can
  targets(world) {
    return this.owner.targets(world);
  }

  // hits target, knocked on the way the arrow was going. one that caught fire going through a fire
  // sets them alight (fire.js)
  strike(target) {
    hitWith(this.owner, target, this.weapon, this.angle);
    const fire = this.burning?.effect;
    if (fire) Burning.setAlight(target, fire, fire.alightFor, fire.burnDamage);
  }

  // stopped by a wall or a solid object (blocked()), it sticks in it
  stick() {
    this.stuck = 0;
  }

  // does something stop it with its spot at world x, y? solid objects (buildings, lamp posts, stalls, not a low campfire),
  // which you can see past but not shoot through, stop its spot: they're drawn up from their base, so the
  // tip's on them. so do walls (wall()), but one whose top edge its spot has just gone over (over) only
  // once the tip you see, height px up the screen, gets to the wall's top. that's drawn on the wall's
  // tiles, so till then the arrow's still flying over the floor in front of it. flying up into a wall's
  // face or along into its side, its spot meeting the wall is the tip meeting the face height px up it.
  // its spot's on the floor, so it flies on behind a raised wall (openGround() in tilemap.js) till it
  // meets what the wall stands on
  blocked(map, x, y, over = false) {
    if (map.stopsShots?.(map.colAt(x), map.rowAt(y))) return true;
    if (!this.ground(map, x, y)) return false;
    return !over || this.wall(map, x, y - this.height);
  }

  // is there a wall drawn at world x, y? empty and off-map tiles are, same as clearLine() in tilemap.js
  wall(map, x, y) {
    const tile = map.get(map.colAt(x), map.rowAt(y));
    // from up on a cliff it flies out over it
    if (tile?.cliff && this.from >= 0 && Cliffs.passes(map, map.colAt(x), map.rowAt(y), this.from)) return false; // cliffs.js
    if (!tile) return !map.openAir?.(map.colAt(x), map.rowAt(y));
    return tile.solid && !tile.seeThrough;
  }

  // is there a wall on the floor at world x, y: one drawn there, but not a raised wall's open floor?
  ground(map, x, y) {
    return this.wall(map, x, y) && !map.openGround?.(map.colAt(x), map.rowAt(y));
  }

  // come down at the end of its flight: stuck in the ground, or into a liquid with a splash
  land(map) {
    const liquid = map.get(map.colAt(this.x), map.rowAt(this.y));
    if (!liquid?.liquid) {
      // gone straight away down a pit (pits.js)
      this.stuck = liquid?.pit ? ARROW.stickTime : 0;
      return;
    }
    this.sinking = { liquid, time: 0 };
    if (typeof Surface !== 'undefined') Surface.plop(liquid, this.x, this.y, ARROW.length / 2, map); // surface.js
  }

  // low over a liquid (tile, under it now; null off the map), a ring every so often as it touches, step px further on
  skimming(tile, step) {
    if (!tile?.liquid || this.height > ARROW.skim || typeof Surface === 'undefined') return;
    this.skimAt -= step;
    if (this.skimAt > 0) return;
    this.skimAt = ARROW.skimEvery;
    Surface.ringAt(tile, this.x, this.y, ARROW.length / 3);
  }

  // shot from a liquid, its Drips fall off it for a moment
  dripping(dt) {
    if (!this.wet || this.wetFor <= 0) return;
    this.wetFor -= dt;
    this.dripIn -= dt;
    if (this.dripIn > 0) return;
    this.dripIn = ARROW.dripEvery;
    // from its middle, not its tip
    const x = this.x - Math.cos(this.angle) * ARROW.length * 0.5;
    const y = this.y - Math.sin(this.angle) * ARROW.length * 0.5;
    for (const effect of this.wet.dripParticles ?? []) Particles.burst(effect, x, y, { height: this.height }); // particles.js
  }

  // is its tip inside the target's body? the tip is height px up the screen from its floor spot,
  // which is where it's drawn
  touches(target) {
    const body = target.bodyBox();
    const tipY = this.y - this.height;
    return this.x >= body.x && this.x < body.x + body.w && tipY >= body.y && tipY < body.y + body.h;
  }

  // world positions (inside camera.begin/end). its flames if it's caught fire are the map's fire's (fire.js)
  draw() {
    this.drawShot();
  }

  // its shadow is a line on the floor under it, and over a liquid it's mirrored in it too
  drawShot() {
    if (this.sinking) {
      this.drawSinking();
      return;
    }
    const tipX = this.x;
    const tipY = this.y - this.height;
    // stuck, it breaks up over the last third of its time
    const gone = this.stuck === null ? 0 : Math.max(0, 1 - 3 * (1 - this.stuck / ARROW.stickTime));
    push();
    // over a wall's top its spot's under the wall, so no shadow or reflection
    if (this.height > 1 && !this.over) {
      this.drawReflection();
      if (!this.lit()) drawArrowShadow(this);
    }
    // its picture, tip on the tip, looping from when it was first drawn
    this.firstDrawn ??= millis();
    const art = getArt(this.weapon.arrowImage, 'weapon', 'arrowImage');
    if (art) {
      drawingContext.globalAlpha *= 1 - gone;
      drawArt(art, tipX, tipY, { anchor: 'end', angle: this.angle, time: (millis() - this.firstDrawn) / 1000 });
      pop();
      return;
    }
    if (gone > 0) {
      const colours = { head: this.weapon.colour, fletch: ARROW.fletch, shaft: ARROW.shaft };
      fillArrow(this.angle, tipX, tipY, (part, i) => (arrowHash(i, this.seed) < gone ? null : colours[part]));
    } else {
      // whole, it's the same px every time it points this way
      drawArrowSprite(this.angle, this.weapon.colour, tipX, tipY);
    }
    pop();
  }

  // is its shadow laid with everything else's (Lighting.layShots()), away from the sun and lamps like its
  // shooter's? not with the lighting off, or in the weapon editor's preview
  lit() {
    return typeof Lighting !== 'undefined' && Lighting.casting && !this.owner.inPreview;
  }

  // the lines that shadow's made of, as layShots() takes. none on the floor, or over a wall's top
  shadowLines() {
    if (this.sinking || this.height <= 1 || this.over) return [];
    const back = this.shadowSpot(this.x - Math.cos(this.angle) * ARROW.length, this.y - Math.sin(this.angle) * ARROW.length);
    return [{ from: back, to: this.shadowSpot(this.x, this.y), thick: ART_SCALE, owner: this }];
  }

  // px of its way it's still in what shot it (a gun's barrel, guns.js)
  barrel() {
    return 0;
  }

  // where its shadow's cast from for a spot on the floor under it: { x, y, h (px up) }. its shooter's shadow
  // is their picture stood up from their feet, weapon and all, so it starts as part of that and comes to its
  // own spot by the end of its way, a straight line between. where it's seen (y - h) is the same throughout
  shadowSpot(x, y, h = this.height) {
    const out = this.barrel();
    const flown = Math.max(0, this.travelled - out);
    // how far its spot was from their feet as it came out, less the further it's flown. down the screen it's
    // sooner its own, or it'd be hidden under the shot all the way
    const off = this.footY - (this.y - Math.sin(this.angle) * flown);
    const t = (flown / Math.max(1, this.weapon.reach - out)) * (off < 0 ? 4 : 1);
    const up = Math.max(0, h + off * Math.max(0, 1 - t));
    return { x, y: y - h + up, h: up };
  }

  // its parts' colours as [r, g, b]: the head its weapon's colour, the shaft and feathers ARROW's
  rgb() {
    return { head: hexToRgb(this.weapon.colour), fletch: hexToRgb(ARROW.fletch), shaft: hexToRgb(ARROW.shaft) }; // particles.js
  }

  // in a liquid below it, the same arrow mirrored height px under its spot on the floor (a level
  // arrow's reflection is just moved down), in its colours mixed into the liquid's, only where the
  // liquid shows
  drawReflection() {
    if (typeof Surface === 'undefined' || this.weapon.arrowImage) return;
    // nowhere near any liquid on screen (Surface.under() would say no to every px)
    const reach = ARROW.length / ART_SCALE + 2;
    const tx = Math.round(this.x / ART_SCALE);
    const ty = Math.round((this.y + this.height) / ART_SCALE);
    if (!Surface.showing || tx + reach < Surface.ox || tx - reach >= Surface.ox + Surface.w || ty + reach < Surface.oy || ty - reach >= Surface.oy + Surface.h) return;
    const rgb = this.rgb();
    fillArrow(this.angle, this.x, this.y + this.height, (part, i, ax, ay) => {
      const liquid = Surface.under(ax, ay); // surface.js
      if (!liquid) return null;
      return 'rgb(' + mixRgb(Surface.palette(liquid).base, rgb[part], ARROW.reflection).map(Math.round).join(', ') + ')';
    });
  }

  // sinking (ARROW): going down and fading into the liquid's colour, wobbling, breaking up as it goes,
  // only where the liquid shows
  drawSinking() {
    if (typeof Surface === 'undefined' || this.weapon.arrowImage) return;
    const { liquid, time } = this.sinking;
    const t = time / ARROW.sinkTime;
    const seen = Math.min(1, liquid.clarity * 1.6) * (1 - t);
    if (seen <= 0) return;
    const base = Surface.palette(liquid).base;
    const rgb = this.rgb();
    const wobble = Math.round(Math.sin(millis() / 250 + this.seed)) * ART_SCALE;
    fillArrow(this.angle, this.x + wobble, this.y + t * ARROW.sinkDepth, (part, i, ax, ay) => {
      if (arrowHash(i, this.seed) < t * 0.8 || !Surface.under(ax, ay)) return null;
      return 'rgb(' + mixRgb(base, rgb[part], seen).map(Math.round).join(', ') + ')';
    });
  }
}

// ---------- an arrow, a picture px at a time ----------

// the art px of an arrow pointing at angle (radians) from its tip at 0, 0, each { dx, dy, part }:
// part is 'head', 'shaft' or 'fletch'. its shaft is a px thick and always one unbroken line, the head a
// point with a barb either side just behind it, and the feathers one either side at the back. worked
// out once for each of ARROW.turns angles
function arrowPixels(angle) {
  const turn = ((Math.round((angle / (Math.PI * 2)) * ARROW.turns) % ARROW.turns) + ARROW.turns) % ARROW.turns;
  ARROW_PIXELS[turn] ??= makeArrowPixels((turn / ARROW.turns) * Math.PI * 2);
  return ARROW_PIXELS[turn];
}

const ARROW_PIXELS = [];

function makeArrowPixels(angle) {
  const length = ARROW.length / ART_SCALE; // config.js
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  // which part wins a px two want
  const rank = { shaft: 0, fletch: 1, head: 2 };
  const px = new Map();
  const put = (dx, dy, part) => {
    const key = dx * 1000 + dy;
    if (!px.has(key) || rank[part] > rank[px.get(key).part]) px.set(key, { dx, dy, part });
  };
  // a px along back from the tip and across to one side
  const at = (along, across) => [Math.round(-cos * along - sin * across), Math.round(-sin * along + cos * across)];
  const [tx, ty] = at(length, 0);
  const steps = Math.max(Math.abs(tx), Math.abs(ty));
  for (let i = 0; i <= steps; i++) put(Math.round(tx * (1 - i / steps)), Math.round(ty * (1 - i / steps)), i >= steps - 1 ? 'head' : 'shaft');
  for (const side of [-1.2, 1.2]) {
    put(...at(1.4, side), 'head');
    put(...at(length, side), 'fletch');
    put(...at(length - 1, side), 'fletch');
  }
  return [...px.values()];
}

// fills an arrow pointing at angle with its tip at x, y (world px) on the art's grid. colour(part, i,
// ax, ay) gives each px's css colour (ax, ay its picture px from the world's 0, 0, i which px it is), or
// null to leave it out
function fillArrow(angle, x, y, colour) {
  const ctx = drawingContext;
  const tx = Math.round(x / ART_SCALE);
  const ty = Math.round(y / ART_SCALE);
  arrowPixels(angle).forEach(({ dx, dy, part }, i) => {
    const css = colour(part, i, tx + dx, ty + dy);
    if (!css) return;
    ctx.fillStyle = css;
    ctx.fillRect((tx + dx) * ART_SCALE, (ty + dy) * ART_SCALE, ART_SCALE, ART_SCALE);
  });
}

// a whole arrow pointing at angle with its tip at x, y, like fillArrow() in its own colours (head is
// its weapon's), from a little picture of it made once for each way it points and colour
const ARROW_SPRITES = new Map();

function drawArrowSprite(angle, head, x, y) {
  const turn = ((Math.round((angle / (Math.PI * 2)) * ARROW.turns) % ARROW.turns) + ARROW.turns) % ARROW.turns;
  const key = turn + head;
  let sprite = ARROW_SPRITES.get(key);
  if (!sprite) {
    const px = arrowPixels(angle);
    const left = Math.min(...px.map((p) => p.dx));
    const top = Math.min(...px.map((p) => p.dy));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(...px.map((p) => p.dx)) - left + 1;
    canvas.height = Math.max(...px.map((p) => p.dy)) - top + 1;
    const ctx = canvas.getContext('2d');
    const colours = { head, fletch: ARROW.fletch, shaft: ARROW.shaft };
    for (const { dx, dy, part } of px) {
      ctx.fillStyle = colours[part];
      ctx.fillRect(dx - left, dy - top, 1, 1);
    }
    sprite = { canvas, left, top };
    ARROW_SPRITES.set(key, sprite);
  }
  const ctx = drawingContext;
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  const { canvas, left, top } = sprite;
  ctx.drawImage(canvas, (Math.round(x / ART_SCALE) + left) * ART_SCALE, (Math.round(y / ART_SCALE) + top) * ART_SCALE, canvas.width * ART_SCALE, canvas.height * ART_SCALE);
  ctx.imageSmoothingEnabled = smooth;
}

// the same number from 0 to 1 for the same px i of the same arrow (seed), for breaking up
function arrowHash(i, seed) {
  let h = Math.imul(i + 1, 2654435761) ^ Math.imul(seed, 40503);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// ---------- an arrow's plain shadow ----------
//
// for when there's no lighting to lay it a real one (Arrow.lit()): the lighting off, or a preview
//
// it's a dash on the floor under the middle of the arrow, a picture px thick. the arrow is drawn
// height px up the screen from the floor, so a shadow the same shape as the arrow lines up end to end
// with it when it flies up or down the screen, and looks like one long arrow. so the dash keeps its
// full length across the screen but is squashed up and down (upDown), which also flattens it for
// diagonal shots
const ARROW_SHADOW = {
  // 0 to 255
  alpha: 60,
  // how much of its up and down length it keeps. 1 is the same shape as the arrow
  upDown: 0.25,
};

function drawArrowShadow(arrow) {
  const cos = Math.cos(arrow.angle);
  const sin = Math.sin(arrow.angle);
  const half = ARROW.length / 2;
  // under the middle of the arrow, not its tip
  const x = arrow.x - cos * half;
  const y = arrow.y - sin * half;
  const ax1 = Math.round((x - cos * half) / ART_SCALE);
  const ay1 = Math.round((y - sin * half * ARROW_SHADOW.upDown) / ART_SCALE);
  const ax2 = Math.round((x + cos * half) / ART_SCALE);
  const ay2 = Math.round((y + sin * half * ARROW_SHADOW.upDown) / ART_SCALE);
  const steps = Math.max(Math.abs(ax2 - ax1), Math.abs(ay2 - ay1), 1);
  const ctx = drawingContext;
  ctx.fillStyle = 'rgba(0, 0, 0, ' + ARROW_SHADOW.alpha / 255 + ')';
  // one fill: its px never overlap (each step is a px further along the longer way)
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const ax = Math.round(ax1 + ((ax2 - ax1) * i) / steps);
    const ay = Math.round(ay1 + ((ay2 - ay1) * i) / steps);
    ctx.rect(ax * ART_SCALE, ay * ART_SCALE, ART_SCALE, ART_SCALE);
  }
  ctx.fill();
}

// a weapon in a few words, like "15 damage, shoots 420 px", for the editor (editor.js)
function weaponSummary(weapon) {
  if (!weapon) return 'no weapon';
  return `${Math.round(weapon.damage)} damage, ${isRanged(weapon) ? 'shoots' : 'reaches'} ${weapon.reach} px`;
}
