// the player (just a rectangle until there's a sprite). the stuff it shares with everyone else is in
// Character (character.js). this file has its inventory, who it can hit, and dying and respawning
class Player extends Character {
  constructor(x, y) {
    // PLAYER is in config.js
    super(x, y, PLAYER);
    // the mouse is always somewhere, so standing still keeps facing the last way walked (turn())
    this.standingFacesAim = false;

    // the hotbar, the bag, then what you're wearing (inventory.js). empty until giveStartingItems()
    this.inventory = new Inventory(HOTBAR_SIZE + BAG_SIZE, EQUIPMENT_SLOTS);
    // the money it's got, how much of it is from this go (the hud's "+10"), seconds since it last got some (the
    // hud shows it for a bit after), and how far through the jig it is (DUBLOONS in inventory.js)
    this.dubloons = 0;
    this.dubloonGain = 0;
    this.sinceDubloon = Infinity;
    this.dubloonNote = 0;
    // what they've just picked up, for the hud's tags (noticePickup())
    this.pickups = [];
    // seconds till the next heart off them in a healing tile (HEAL.soak), and which side it goes
    this.heartIn = 0;
    this.heartSide = 1;
    // seconds since they drank a potion (HEAL in config.js), and the health the hud's vial shows, which fills up
    // to what they've really got
    this.sinceDrink = Infinity;
    this.healthShown = this.maxHealth;
    // [col, row] of the tile under the feet the last time step triggers checked (Warps.checkStep() in
    // warps.js), so step warps and step sound blocks only go off when you step onto them. it's on the
    // player so each player's steps are tracked separately
    this.stepTile = null;
    // the last console they used, { map, x, y }, where dying brings them back on that map (restartFights()
    // in sketch.js), or null
    this.checkpoint = null;
    // what they're allowed to do, a ROLES name (config.js)
    this.role = PLAYER_ROLE;
  }

  // whether their role lets them use `power`: 'dev' (dev mode) or 'build' (the map editor)
  can(power) {
    return ROLES[this.role]?.includes(power) ?? false;
  }

  // gives PLAYER.startingItems, starting from slot 1. runs once the item files have loaded (sketch.js)
  giveStartingItems() {
    for (const name of PLAYER.startingItems) this.inventory.add(createItem(name));
  }

  // got n dubloons at once (picked one up, or out of a chest)
  takeDubloons(n) {
    const { streak, tune } = DUBLOONS;
    this.dubloonNote = this.sinceDubloon < streak ? (this.dubloonNote + 1) % tune.length : 0;
    this.dubloonGain = (this.sinceDubloon < HUD.dubloons.gain ? this.dubloonGain : 0) + n;
    this.sinceDubloon = 0;
    this.dubloons += n;
    uiSound('dubloon', { rate: 2 ** (tune[this.dubloonNote] / 12), vary: 0 }); // sound.js
  }

  // picked item up off the ground: a tag on the hud says so (HUD.pickups in config.js). more of the same
  // adds to the tag that's already up. since is how long it's been there, row its place down the stack
  noticePickup(item) {
    const { most, slide } = HUD.pickups;
    const count = item.count ?? 1;
    const same = this.pickups.find((had) => had.type === item.type);
    if (same) {
      same.count += count;
      // stays its full time again, from however far in it is
      same.since = slide * pickupOut(same); // hud.js
      same.lit = 0;
      return;
    }
    if (this.pickups.length >= most) {
      this.pickups.splice(this.pickups.reduce((old, { since }, i, all) => (since > all[old].since ? i : old), 0), 1);
    }
    // the first free row, so the others don't move
    let row = 0;
    while (this.pickups.some((had) => had.row === row)) row++;
    this.pickups.push({ type: item.type, count, since: 0, lit: 0, row });
  }

  // the held item's weapon, or null for empty hands or an item that isn't a weapon
  currentWeapon() {
    const item = this.inventory.held();
    return item?.type.weapon ?? null;
  }

  // the held gun or bow needs a shot loaded (ammo in items.js). Character.attack() asks. dev mode's
  // Infinite ammo (debug.js) never runs out
  loaded() {
    const item = this.inventory.held();
    return !item?.type.ammo || item.loaded?.count > 0 || this.endlessAmmo();
  }

  // a click with a potion held drinks it instead
  attack(world, ...shot) {
    if (this.inventory.held()?.type.heal) this.drink();
    else super.attack(world, ...shot);
  }

  update(input, dt, world) {
    super.update(input, dt, world);
    this.healthShown = Math.min(this.health, this.healthShown + this.maxHealth * HEAL.fill * dt);
    const before = this.sinceDrink;
    this.sinceDrink += dt;
    const now = (at) => before < at && this.sinceDrink >= at;
    if (now(HEAL.chime)) uiSound('heal'); // sound.js
    // from just in front of the feet, so they rise over the body and not behind
    const down = feetBelowCentre(this.settings) + 24;
    for (const { at, x, up, small } of HEAL.hearts) {
      if (now(at)) Particles.burst(small ? 'healing-small' : 'healing', this.x + x, this.y + down, { height: this.drawnUp(down + up), along: this.velocity }); // particles.js
    }
    // and a small one now and then, either side in turn, while a tile heals them (elixir)
    this.heartIn -= dt;
    if (!this.tile?.healPerSecond || this.roll || this.dead || this.health >= this.maxHealth || this.heartIn > 0) return;
    this.heartIn = HEAL.soak;
    this.heartSide *= -1;
    Particles.burst('healing-small', this.x + this.heartSide * 27, this.y + down, { height: down + 6, along: this.velocity });
  }

  // uses up one of the held potion for its health (heal in items.js). not at full health, so none get wasted
  drink() {
    if (this.attackCooldown > 0) return;
    this.attackBuffer = 0;
    if (this.health >= this.maxHealth) {
      uiSound('ui-deny'); // sound.js
      showMessage("You're already at full health"); // hud.js
      return;
    }
    const item = this.inventory.held();
    const before = this.health;
    this.heal(item.type.heal);
    this.attackCooldown = PLAYER.drinkTime;
    item.count--;
    if (!item.count) this.inventory.take(this.inventory.selected);
    uiSound('drink');
    this.sinceDrink = 0; // the rest's in update()
    DamageNumbers.say(this, `+${Math.ceil(this.health - before)}`, DAMAGE_NUMBER.bigSize, PLAYER.healthBarColour); // weapons.js
  }

  // one of dev mode's cheats (DEV_CHEATS in debug.js)
  cheating(name) {
    return typeof Debug !== 'undefined' && Debug.cheating(name);
  }

  breathe(dt, world) {
    if (this.cheating('infiniteRoll')) this.breath = ROLL.breaths;
    super.breathe(dt, world);
  }

  // nothing does on the way somewhere new either (falling.js), or in the speed test (speed.js)
  unhurtable() {
    return super.unhurtable() || this.cheating('unhurt') || Boolean(Falling.leaving) || (typeof Speed !== 'undefined' && Speed.testing !== null);
  }

  endlessAmmo() {
    return this.cheating('infiniteAmmo');
  }

  // a gun fires again as soon as it can while the mouse is held (sketch.js), as long as it's got a shot
  firesHeld() {
    return Boolean(this.heldGun()) && this.loaded();
  }

  spendShot() {
    const item = this.inventory.held();
    if (!item?.type.ammo || this.endlessAmmo()) return;
    item.loaded.count--;
    if (item.loaded.count <= 0) item.loaded = null;
  }

  // a click and a reminder of how to load it
  outOfAmmo() {
    const item = this.inventory.held();
    uiSound('ui-click'); // sound.js
    showMessage(`The ${item.type.label.toLowerCase()} is empty. Drop ${ITEM_TYPES[item.type.ammo]?.label.toLowerCase()} on it in the inventory`); // hud.js
  }

  // an enemy rolling through your swing doesn't trip you up like you do them. losing hold of the controls for
  // it would only be annoying
  stumbles() {}

  targets(world) {
    return world.enemies;
  }

  // what's in the equipment slots (inventory.js)
  worn() {
    return this.inventory.worn();
  }

  heldItem() {
    return this.inventory.held()?.type ?? null;
  }

  // dead is set, and they stay where they fell until the death screen's Respawn (deathscreen.js, which lists
  // everything that's different while dead). anything else dying should do (dropping items, losing money) goes here
  die() {
    super.die();
    // a potion stops working, or its light would stay on
    this.sinceDrink = Infinity;
  }

  // back to full health somewhere safe, from the death screen (deathscreen.js).
  //
  // shortcut: I haven't decided where you should respawn yet (README.md known issues). for now it's
  // the current map's spawn, or where you last used one of its consoles (restartFights() in sketch.js).
  // it's all in this function, so this is the only thing that needs to change. the options:
  //   - the current map's spawn (what it does now). dying in the hut puts you in the hut
  //   - always the start of the game: loadMap(START_MAP) (maps.js) instead of the lines below.
  //     loadMap() (sketch.js) places the player and calls Warps.arrived() by itself
  //   - the last warp you came in through (how it used to work): loadMap() would have to save it.
  //     going in and out of a building moved your respawn to its door, which felt like a bug
  //   - checkpoints (a bed, a campfire): a new trigger (copy warps.js) that saves its map and spot
  //     when you touch it. respawn with loadMap(map) and then placeAt()
  // anything that moves the player without walking has to call Warps.arrived() afterwards, so a
  // 'step' warp where they land doesn't go off (warps.js)
  respawn() {
    this.dead = false;
    this.health = this.maxHealth;
    this.trailHealth = this.healthShown = this.maxHealth;
    // a fresh start: nothing from the fight that killed them carries on (placeAt() does the shoves)
    this.swing = null;
    this.follow = null;
    this.stopDrawing();
    this.frozen = 0;
    this.hurtTimer = 0;
    this.invincible = 0;
    this.sore.damage = 0;
    this.glowFor = 0;
    // a moment nothing can hit them, so they aren't killed again straight away (PLAYER in config.js)
    this.safe = PLAYER.respawnSafeTime;
    this.attackBuffer = 0;
    this.rollBuffer = 0;
    this.rollCooldown = 0;
    this.counter = 0;
    this.comboStep = 0;
    // here and not in placeAt(), or every warp would give you your rolls back
    this.breath = ROLL.breaths;
    this.fighting = 0;
    // worldMap is the game's (sketch.js)
    // multiplayer: that's this computer's map, not necessarily the one this player died on. it'd want
    // the player's own room's spawn (and respawning on another map moves just them, see loadMap())
    const at = this.checkpoint?.map === worldMap ? this.checkpoint : worldMap.spawn;
    this.placeAt(at.x, at.y);
    Warps.arrived(this, worldMap);
  }

  // a teleporter takes them apart, and only draws what's still in one piece (teleport.js), and the magic
  // door stretches them (magicdoor.js)
  drawBehind() {
    MagicDoor.cut(this, () => Teleport.cut(this, () => super.drawBehind()));
  }

  drawBody() {
    MagicDoor.cut(this, () => Teleport.cut(this, () => super.drawBody()), true);
  }

  // ducking as a potion goes down, and springing back up (HEAL.gulp)
  coiled() {
    const { at, by, spring, dies } = HEAL.gulp;
    const t = this.sinceDrink - at.findLast((swallow) => swallow <= this.sinceDrink);
    return super.coiled() + (t < 1 ? by * Math.sin(t * spring) * Math.exp(-t * dies) : 0);
  }

  // the light a potion gives off as it works (HEAL.light), for LIGHT_SOURCES in lightkinds.js
  healLights() {
    const { colour, strength, radius, height, rise, stay, fall } = HEAL.light;
    const t = this.sinceDrink;
    const level = strength * Math.min(1, t / rise, (rise + stay + fall - t) / fall);
    if (!(level > 0)) return [];
    const down = feetBelowCentre(this.settings);
    return [{ x: this.x, y: this.y + down, z: height, rgb: hexToRgb(colour).map((v) => (v / 255) * level), flicker: 1, radius, length: 0, angle: 0, cone: null, aim: 0, shadows: false, owner: null, glow: 0, glowSize: 0 }];
  }

  // draw() draws the body, with a potion's warmth going up through it if they've just had one (HEAL.warmth)
  drawWarmth(draw, bottom) {
    draw();
    const { at, time, tall, colour } = HEAL.warmth;
    const t = (this.sinceDrink - at) / time;
    if (!(t > 0 && t < 1)) return;
    // the body by itself at an art px to a px, so the light only lands on it
    const reach = TILE * 2 / ART_SCALE;
    const size = reach * 2;
    if (!Player.warm) {
      Player.warm = createGraphics(size, size);
      Player.warm.pixelDensity(1);
      Player.warm.noSmooth();
    }
    const left = Math.round(this.x / ART_SCALE) * ART_SCALE - TILE * 2;
    const top = Math.round(bottom / ART_SCALE) * ART_SCALE - TILE * 3;
    const g = Player.warm.drawingContext;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, size, size);
    g.setTransform(1 / ART_SCALE, 0, 0, 1 / ART_SCALE, -left / ART_SCALE, -top / ART_SCALE);
    drawingInto(Player.warm, draw); // lighting.js
    g.setTransform(1, 0, 0, 1, 0, 0);
    // the band, fainter along its edges, and nothing of the body outside it
    g.globalCompositeOperation = 'source-in';
    const feet = (TILE * 3) / ART_SCALE;
    const body = this.h / ART_SCALE + tall * 2;
    const y = Math.round(feet + tall - t * body);
    const band = g.createLinearGradient(0, y - tall, 0, y + tall);
    for (const [stop, solid] of [[0, 0], [0.2, 0], [0.2, 0.4], [0.4, 0.4], [0.4, 1], [0.6, 1], [0.6, 0.5], [0.8, 0.5], [0.8, 0.25], [1, 0.25], [1, 0]]) {
      band.addColorStop(stop, rgbText(hexToRgb(colour).map((v) => v / 255), solid));
    }
    g.fillStyle = band;
    g.fillRect(0, 0, size, size);
    const blend = drawingContext.globalCompositeOperation;
    drawingContext.globalCompositeOperation = 'color-dodge';
    drawingContext.drawImage(Player.warm.canvas, left, top, size * ART_SCALE, size * ART_SCALE);
    drawingContext.globalCompositeOperation = blend;
  }

  drawHeld() {
    MagicDoor.cut(this, () => Teleport.cut(this, () => super.drawHeld()));
  }

  drawWeapon() {
    MagicDoor.cut(this, () => Teleport.cut(this, () => super.drawWeapon()));
  }

  // nothing can while they're in pieces, or on the way somewhere new
  hittable() {
    return !Falling.leaving && !Teleport.busy() && !MagicDoor.busy() && super.hittable();
  }

  // dead, they disappear, or play their deathImage (PLAYER in config.js) where they died: drawBody()
  // shows it, a sheet that doesn't loop staying on its last frame (art.js). no health bar or swing
  draw(healthBar = true) {
    if (this.dead) this.drawBody();
    else super.draw(healthBar);
  }

  // jumps to a spot when starting on a map or arriving through a warp (loadMap() in sketch.js)
  placeAt(x, y) {
    this.x = x;
    this.y = y;
    // the knockback that killed you (or anything else shoving you) doesn't carry on after
    this.pushVelocity = { x: 0, y: 0 };
    this.pushLocked = false;
    this.stagger = this.dazed = this.dazeRest = 0;
    this.roll = this.flung = this.fall = this.stoodAt = null;
    this.overPit = 0;
    this.warmFor = this.heatFor = this.leadFor = 0;
    this.gliding = 0;
    this.winded = 0;
    this.gettingUp = 0;
    this.squash = 0;
    this.oily = 0;
    // forget the tile from the last map, so this one counts as just stepped on
    this.tile = null;
    this.tileCol = null;
    this.tileRow = null;
  }
}

// ---------- its look ----------

// where this browser keeps the look picked with dev mode's Player look
const PLAYER_LOOK_STORAGE_KEY = 'sq-player-look';

// PLAYER.look (config.js, looks.js) from this browser if one's been picked, then gives PLAYER its
// picture from it (setup() in sketch.js)
function loadPlayerLook() {
  try {
    PLAYER.look = JSON.parse(localStorage.getItem(PLAYER_LOOK_STORAGE_KEY)) ?? PLAYER.look;
  } catch (e) {}
  giveLooks({ player: PLAYER });
}

// dev mode's Player look: the NPC box's Look and Colours tabs (lookFields()) for the player, with a
// preview. saving changes PLAYER.look, which the player's picture reads (giveLooks())
function editPlayerLook() {
  const look = lookFields(PLAYER.look ?? {});
  FormBox.open({
    title: 'Player look',
    hint: 'Kept in this browser. Empty colours follow the main one',
    confirmLabel: 'Save',
    side: (x, y, w, h) => [new CharacterPreview({ x, y, w, h, look: () => ({ settings: withLook(PLAYER, look.read()) }) })], // inventory.js
    minRows: 6,
    tabs: look.tabs,
    onConfirm: () => {
      PLAYER.look = look.read();
      try {
        localStorage.setItem(PLAYER_LOOK_STORAGE_KEY, JSON.stringify(PLAYER.look));
      } catch (e) {}
    },
  });
}
