// an enemy. the stuff it shares with everyone else is in Character (character.js), and its kind
// (size, health, ai...) is in enemies.js. this file has who it can hit, dying, and following you
// through warps

// a meter's (enemies.js) damage counts as one go until nothing's hit it for METER.quiet seconds. a rate
// needs at least METER.least seconds of it to mean anything
const METER = { quiet: 2, least: 0.3, size: 14, colour: '#8ff0f7' };

// its cries (enemies.js). most: how many of each are heard at once, however many of them there are. rest: seconds
// before one that's been hit yelps again. mutter: seconds between one's angry or idle noises, which pass `riled`
// times as fast while it's after you, and gap: how long it and its friends keep quiet after one. pitch: how much higher
// or lower each one's voice is than the next one's, and wobble the same for every cry. wail: how
// loud one flying off stays at least, 0 to 1, or it'd fade away as it went
const CRIES = { most: { hurt: 2, launch: 2, angry: 1, idle: 1 }, rest: [0.7, 1.4], mutter: [8, 18], riled: 1.6, gap: [5, 11], pitch: [0.9, 1.14], wobble: 0.05, wail: 0.75 };
// the takes that have just been used, a list of them => the last half as many as it has
const lastCries = new Map();

class Enemy extends Character {
  // type: an ENEMY_TYPES name. col, row: its tile. ai: the ENEMY_AIS name its spawn picked
  // (enemies.js), or undefined to use its kind's own. follows: whether its spawn picked to follow you
  // through warps, or undefined for its kind's followsThroughWarps. stats: its spawn's own
  // ENEMY_SPAWN_STATS (enemies.js) like { maxHealth: 120 }, or undefined
  constructor(type, col, row, ai, follows, stats) {
    // its kind with the spawn's stats laid over, so everything reading enemy.type (health, speed, senses)
    // gets them. the weapon is the same object, so editing the kind's weapon still changes it
    const settings = stats ? { ...ENEMY_TYPES[type], ...stats } : ENEMY_TYPES[type];
    super(0, 0, settings);
    this.type = settings;
    // the ai function this one uses (ENEMY_AIS), from its spawn's pick or its kind's. Character's think()
    // runs it
    this.ai = ENEMY_AIS[ai ?? this.type.ai] ?? null;
    // read by canFollow() (warps.js)
    this.followsThroughWarps = follows ?? this.type.followsThroughWarps;
    // the player it's after, and the seconds since it last saw or heard them (sensePlayer() in
    // enemies.js). every ai sets these, and Warps.sendFollowers() (warps.js) and the pathfinders read them
    this.chasing = null;
    this.unseen = 0;
    // the rest of its senses (enemies.js). known: where it last knew they were ({ map, x, y, heading }). sure: how
    // sure it is it's seen someone, 0 to 1. curious: something it's having a look at ({ x, y, walk, time, pause }).
    // alarm: an ally's told it about a player ({ player, in: seconds till it's heard }). struckBy: who's just hit it
    this.known = null;
    this.sure = 0;
    this.curious = null;
    this.alarm = null;
    this.struckBy = null;
    // how its fight's going (mindOf() in tactics.js), made when it needs one
    this.mind = null;
    // these are for the pathfinders (the header of pathfinding.js explains each one). plan is its
    // current route (planPath()) or null, and other enemies read it to guess where it's going. home is
    // the tile it started on so it can go back ({ map, col, row }, set the first time it thinks).
    // stuck is for being stuck and giving way (checkStuck()). they all start empty, so a fresh enemy
    // (spawnCharacters() in sketch.js) doesn't remember anything from the last one
    this.plan = null;
    this.home = null;
    this.stuck = null;
    this.placeFeetOnTile(col, row);
    // { warp, time, along } while it's following the player through a warp, where time is the seconds until
    // it comes out (Warps.sendFollowers() in warps.js). null otherwise
    this.following = null;
    // what it's wearing: item names by EQUIPMENT_SLOTS key (inventory.js), picked for its spawn in the
    // editor (spawnCharacters() in sketch.js sets it). only for show for now, armour doesn't do
    // anything yet
    this.wears = {};
    // what it's holding, picked for its spawn in the editor (spawnCharacters() sets it): an item's name
    // (items.js), null for empty hands, or undefined for its kind's own weapon (like the grunt's claws)
    this.holds = undefined;
    // the id of the spawn it was made from (spawnCharacters() sets it, takeId() in tilemap.js), so a
    // save game can say it's been defeated. it keeps it following you to another map
    this.spawnId = null;
    // what its meter's counted this go: { damage, hits, first (the first hit's damage), time (seconds
    // since that hit), last (when the latest landed) }, or null
    this.tally = null;
    // the cry it's making ({ kind, voice (Sound.play()'s) }) or null, seconds till it can yelp or mutter again, how
    // long it's keeping quiet as a friend's just muttered, and how high its voice is, picked the first time it's heard (cry())
    this.crying = null;
    this.yelpIn = 0;
    this.mutterIn = this.type.cries ? randomBetween(0, CRIES.mutter[1]) : 0;
    this.hush = 0;
    this.throat = null;
  }

  worn() {
    return Object.values(this.wears).map((name) => ITEM_TYPES[name]).filter(Boolean);
  }

  // the held item's weapon, or its kind's own if it isn't holding anything picked, or the move it's picked to do
  // instead (pickMove() in tactics.js). an item that's missing or isn't a weapon means it can't attack
  currentWeapon() {
    if (this.holds === undefined) return (this.mind?.turn && this.mind.move?.weapon) || this.type.weapon;
    return ITEM_TYPES[this.holds]?.weapon ?? null;
  }

  heldItem() {
    return ITEM_TYPES[this.holds] ?? null;
  }

  update(dt, world) {
    if (this.tally) this.tally.time += dt;
    // the ai decides what to do, unless it's following someone through a warp
    const controls = this.following ? this.followThroughWarp(dt) : this.think(world, dt);
    super.update(controls, dt, world);
    if (this.type.cries) this.updateCries(dt, world);
    if (this.type.oozes) Goo.ooze(this, this.type.oozes, dt, world.map); // goo.js
  }

  // makes one of its cries, over whatever it was saying. gives back whether it did: not if it's too far away to
  // hear, or enough of them are at it already
  cry(kind) {
    const takes = this.type.cries?.[kind];
    if (!takes?.length || this.inPreview) return false;
    const enemy = this;
    const at = { get x() { return enemy.x; }, get y() { return enemy.y; }, map: worldMap };
    const key = `cry ${kind}`;
    if (Sound.volumeAt(at, SOUNDS[takes[0]]?.range ?? 0) === 0 || Sound.voices.filter((v) => v.key === key && !v.ended).length >= CRIES.most[kind]) return false;
    const last = lastCries.get(takes) ?? [];
    const fresh = takes.filter((name) => !last.includes(name));
    const take = fresh[Math.floor(Math.random() * fresh.length)];
    lastCries.set(takes, [...last, take].slice(-Math.floor(takes.length / 2) || takes.length));
    this.throat ??= randomBetween(...CRIES.pitch);
    if (this.crying) Sound.stop(this.crying.voice);
    const voice = playSound(take, at, key, { rate: this.throat * randomBetween(1 - CRIES.wobble, 1 + CRIES.wobble), minVolume: kind === 'launch' ? CRIES.wail : 0 }); // sound.js
    this.crying = voice && { kind, voice };
    return true;
  }

  // the landing cuts off its wail, and it mutters to itself
  updateCries(dt, world) {
    this.yelpIn -= dt;
    this.hush -= dt;
    if (this.crying?.kind === 'launch' && !this.fall && (!this.flung || this.flung.down)) {
      Sound.stop(this.crying.voice);
      this.crying = null;
    }
    this.mutterIn -= dt * (this.chasing ? CRIES.riled : 1);
    if (this.mutterIn > 0 || this.hush > 0 || this.dead || this.flung || this.fall || this.stagger > 0) return;
    this.mutterIn = randomBetween(...CRIES.mutter);
    if (!this.cry(this.chasing ? 'angry' : 'idle')) return;
    for (const ally of world.enemies) ally.hush = randomBetween(...CRIES.gap);
  }

  // walks to the warp and comes out when the time's up (Warps.comeOut() in warps.js). the time is how
  // long the walk should take, so one that's stuck behind a wall still gets through, same as one
  // following you to another map
  followThroughWarp(dt) {
    this.following.time -= dt;
    if (this.following.time <= 0) {
      Warps.comeOut(this);
      return STAND_STILL;
    }
    const feetY = this.y + feetBelowCentre(this.settings);
    const { x, y } = nearestOnWarp(this.following.warp, this.x, feetY); // warps.js
    return { move: towards(x - this.x, y - feetY), aim: { x, y }, attack: false };
  }

  // hit by attacker (hitWith() in weapons.js). it always notices (sensePlayer() in enemies.js)
  struck(attacker) {
    this.struckBy = attacker;
    if (this.type.oozes && !this.inPreview) Goo.splash(worldMap, this.x, this.y + this.h / 4, Math.atan2(this.y - attacker.y, this.x - attacker.x));
    // still wailing through the air, unless that was a wall
    if (this.flung ? !this.flung.smacked : this.yelpIn > 0) return;
    if (this.cry('hurt')) this.yelpIn = randomBetween(...CRIES.rest);
  }

  // a mark popping up over its head: ! when it's noticed you, ? when it's curious or it's lost you
  exclaim(mark) {
    if (mark === '!' && this.type.cries) this.mutterIn = Math.min(this.mutterIn, randomBetween(0.1, 0.4));
    if (!this.inPreview) DamageNumbers.say(this, mark, DAMAGE_NUMBER.bigSize, mark === '!' ? '#ffcf3f' : '#ffffff'); // weapons.js
  }

  // you've rolled through its attack, so it's careful with the next one (tactics.js)
  stumbles() {
    super.stumbles();
    if (this.mind) this.mind.fooled = 2;
  }

  // rolling through yours gets it away, but it doesn't hit back any harder for it like you do
  dodged() {
    super.dodged();
    this.counter = 0;
  }

  hurt(amount) {
    if (this.type.meter) {
      if (!this.tally || this.tally.time - this.tally.last > METER.quiet) this.tally = { damage: 0, hits: 0, first: amount, time: 0, last: 0 };
      const t = this.tally;
      t.damage += amount;
      t.hits++;
      t.last = t.time;
    }
    super.hurt(amount);
  }

  // what's written over its head, sharper than the world's art: a boss's name while its health bar's showing, and its
  // meter
  drawWords() {
    this.drawMeter();
    if (!this.type.title || this.dead || this.trailHealth >= this.maxHealth) return;
    stroke(DAMAGE_NUMBER.outline);
    strokeWeight(3);
    fill(255);
    setText(METER.size); // utils.js
    text(this.type.title, this.x, this.y - this.h / 2 + this.sink * this.h - this.air - 24);
    noStroke();
  }

  // damage a second this go, or null before there's enough to tell. the first hit starts the clock, so
  // it isn't counted: hits land at the ends of the gaps being timed
  damageRate() {
    const t = this.tally;
    return t && t.last >= METER.least ? (t.damage - t.first) / t.last : null;
  }

  // over its head, the last go staying up till the next. world positions
  drawMeter() {
    if (!this.tally) return;
    const { damage, hits } = this.tally;
    const rate = this.damageRate();
    const top = this.y - this.h / 2 - 22;
    stroke(DAMAGE_NUMBER.outline);
    strokeWeight(3);
    fill(METER.colour);
    setText(METER.size); // utils.js
    if (rate !== null) text(`${Math.round(rate)}/s`, this.x, top - 20);
    text(`${Math.round(damage)} in ${hits}`, this.x, top);
  }

  targets(world) {
    return world.players;
  }

  // runs its onDeath first (ENEMY_DEATHS in enemies.js), and if it's still on 0 health after that it's
  // gone for good, spilling its dubloons (inventory.js), bursting its deathParticles (particles.js) and leaving its deathImage playing where
  // it fell, if it has one (Remains in character.js)
  die() {
    if (this.type.onDeath) ENEMY_DEATHS[this.type.onDeath](this);
    if (this.health > 0) return;
    this.dead = true;
    const down = feetBelowCentre(this.settings);
    // down a pit there's nothing left to see, only its dubloons coming back up (pits.js)
    if (this.fall?.pit) {
      if (this.struckBy?.camera) this.struckBy.gainBreath(ROLL.killBreath);
      for (let i = 0; i < (this.type.dubloons ?? 0); i++) Pits.owe(this.fall.map, createItem('dubloon'), this.x, this.y + down, i);
      return;
    }
    this.burstParticles(this.deathParticles);
    if (this.type.oozes) Goo.burst(worldMap, this.x, this.y + this.h / 2 - 8, this.w * 1.1, this.type.oozes);
    Drops.spill(worldMap, this.x, this.y + down, down, this.type.dubloons);
    Remains.add(this);
  }
}
