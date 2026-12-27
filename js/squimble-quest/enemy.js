// an enemy. the stuff it shares with everyone else is in Character (character.js), and its kind
// (size, health, ai...) is in enemies.js. this file has who it can hit, dying, and following you
// through warps

// a meter's (enemies.js) damage counts as one go until nothing's hit it for METER.quiet seconds. a rate
// needs at least METER.least seconds of it to mean anything
const METER = { quiet: 2, least: 0.3, size: 15, colour: '#8ff0f7' };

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
  }

  // a mark popping up over its head: ! when it's noticed you, ? when it's curious or it's lost you
  exclaim(mark) {
    if (!this.inPreview) DamageNumbers.say(this, mark, 20, mark === '!' ? '#ffcf3f' : '#ffffff'); // weapons.js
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

  // a boss's has its name over it
  drawHealthBar() {
    super.drawHealthBar();
    if (!this.type.title) return;
    stroke(DAMAGE_NUMBER.outline);
    strokeWeight(3);
    fill(255);
    setText(METER.size); // utils.js
    text(this.type.title, this.x, this.y - this.h / 2 + this.sink * this.h - this.air - 20);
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
    if (rate !== null) text(`${Math.round(rate)}/s`, this.x, top - 16);
    setText(METER.size - 3);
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
    this.burstParticles(this.deathParticles);
    const down = feetBelowCentre(this.settings);
    Drops.spill(worldMap, this.x, this.y + down, down, this.type.dubloons);
    Remains.add(this);
  }
}
