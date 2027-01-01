// a friendly character. the stuff it shares with everyone else is in Character (character.js), and
// its kind (name, dialogue, ai...) is its file in npcs/ (npcs.js). this file just skips the health bar and adds the
// "press E" prompt (drawKeyPrompt(), which warps use too). Character's targets() is empty, so an npc
// attacking wouldn't hurt anyone
class Npc extends Character {
  // type: an NPC_TYPES name. col, row: its tile. voice: a voice's name (VOICES in sound.js) to talk
  // with instead of its kind's own (picked by right clicking it in the editor). look: what it looks
  // like instead of its kind's (looks.js, also picked in the editor), or undefined for its kind's. own: the rest
  // of what this one has of its own on the map (NPC_OWN in npcs.js)
  constructor(type, col, row, voice, look, own = {}) {
    super(0, 0, withLook(NPC_TYPES[type], look));
    this.type = NPC_TYPES[type];
    // what it talks with in dialogue.js, or null for silent
    this.voice = voice ?? this.type.voice;
    // the ai function it uses (ENEMY_AIS in enemies.js), or null. Character's think() runs it
    this.ai = ENEMY_AIS[this.type.ai] ?? null;
    this.placeFeetOnTile(col, row);
    this.x += this.type.stands?.[0] ?? 0;
    this.y += this.type.stands?.[1] ?? 0;
    // what it's called and says, its own or its kind's (lines()), its day (routines.js), and how fast it gets about
    this.label = own.name ?? this.type.label;
    this.dialogue = own.dialogue ?? this.type.dialogue;
    this.mutters = own.mutters ?? this.type.mutters;
    this.chats = own.chats ?? this.type.chats;
    this.lantern = own.lantern ?? this.type.lantern;
    this.pace = own.pace ?? 1;
    this.day = own.day ?? null;
    // where it was put (its feet), what it's up to if it's one of the townsfolk (townsfolk.js), and whether it's gone indoors
    this.home = { x: this.x, y: this.y + this.h / 2 };
    this.folk = null;
    this.indoors = false;
    // the id of the spawn it was made from (spawnCharacters() in sketch.js sets it, takeId() in
    // tilemap.js), for a save game
    this.spawnId = null;
  }

  update(dt, world) {
    super.update(this.think(world, dt), dt, world);
  }

  think(world, dt) {
    return Townsfolk.busy(this) ? Townsfolk.think(this, world, dt) : super.think(world, dt);
  }

  // what it says if you talk to it now: for where it is in its day, or its usual
  lines() {
    const { stop, heading } = this.folk ?? {};
    return (heading ? stop.going : stop?.says) ?? this.dialogue;
  }

  // and what it says to itself (chatter.js)
  murmurs() {
    const { stop, heading } = this.folk ?? {};
    // on their way, just what's short enough to float over them
    if (heading && stop.going) return stop.going.filter((line) => line.length <= CHATTER.long);
    return (heading ? null : stop?.mutters) ?? this.mutters;
  }

  // nor into anyone with a day to be getting on with
  passes() {
    return Boolean(this.day) || super.passes();
  }

  // a lantern, out after dark (Townsfolk.think())
  heldItem() {
    return this.folk?.lantern ? ITEM_TYPES.lantern ?? null : null;
  }

  // with what it's holding for what it's doing (townsfolk.js), so that's lit and casts a shadow with it
  drawBody() {
    if (this.folk) Townsfolk.draw(this, () => super.drawBody());
    else super.drawBody();
  }

  // townsfolk follow a route that's already clear (Townsfolk.route()), so all this does is stop them stepping into
  // something keeping to the right of it, going round you or playing tag. they can always get out of what they're in (a seat)
  moveBy(world, dx, dy) {
    if (!this.folk?.free) return super.moveBy(world, dx, dy);
    const { into } = this.folk;
    this.folk.into = false;
    const open = (x, y) => !Townsfolk.blocked(world.map, this.x + x, this.y + this.h / 2 + y);
    if (!into && !open(dx, dy) && open(0, 0)) [dx, dy] = open(dx, 0) ? [dx, 0] : open(0, dy) ? [0, dy] : [0, 0];
    this.x += dx;
    this.y += dy;
    return { x: dx, y: dy };
  }

  // without asking its picture, so a whole market's clothes aren't made the moment you arrive
  drawnReach() {
    return Townsfolk.busy(this) ? TILE * 4 : super.drawnReach();
  }

  // townsfolk's paws are already drawn over what's in them, except a lantern
  drawPawsOver() {
    if (!this.folk?.pose) super.drawPawsOver();
  }

  // just the body: no health bar or swing. the E over it when you can talk is drawn with the other
  // prompts (interact.js), so it's never behind someone or under the fog
  draw() {
    this.drawBody();
  }
}

// a little key over something you can press E on (INTERACTABLES, interact.js), showing the interact
// key's letter (it can be changed in the pause menu). x is its middle and bottom is its bottom edge,
// in world positions. UI_ART.keyPrompt (config.js, art.js) is the key, with the letter on top, or
// it's drawKeyCap() in the ui's look. words after the key say what it does, if it isn't plain
function drawKeyPrompt(x, bottom, label = '') {
  const size = 22;
  let left = onArtGrid(x - size / 2); // art.js
  const top = onArtGrid(bottom) - size - UI_PX * 2;
  const words = keyName(KEYS.interact[0]); // debug.js
  // in a box with the key in it
  if (label) {
    setText(13);
    const pad = 4;
    const w = Math.ceil(textWidth(label) / 2) * 2 + size + pad * 5;
    left = onArtGrid(x - w / 2) + pad;
    drawLookBox(left - pad, top - pad, w, size + UI_PX * 2 + pad * 2, false); // uilook.js
    fill(uiLook().text);
    setText(13, NORMAL, LEFT, CENTER);
    text(label, left + size + pad * 2, top + size / 2 + 1);
  }
  if (drawArtBox(uiArt('keyPrompt'), left, top, size, size)) {
    noStroke();
    fill(uiLook().keyText);
    setText(13);
    text(words, left + size / 2, top + size / 2 + 1);
  } else drawKeyCap(left, top, size, words); // uilook.js
}
