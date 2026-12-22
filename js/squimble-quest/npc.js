// a friendly character. the stuff it shares with everyone else is in Character (character.js), and
// its kind (name, dialogue, ai...) is its file in npcs/ (npcs.js). this file just skips the health bar and adds the
// "press E" prompt (drawKeyPrompt(), which warps use too). Character's targets() is empty, so an npc
// attacking wouldn't hurt anyone
class Npc extends Character {
  // type: an NPC_TYPES name. col, row: its tile. voice: a voice's name (VOICES in sound.js) to talk
  // with instead of its kind's own (picked by right clicking it in the editor). look: what it looks
  // like instead of its kind's (looks.js, also picked in the editor), or undefined for its kind's
  constructor(type, col, row, voice, look) {
    super(0, 0, withLook(NPC_TYPES[type], look));
    this.type = NPC_TYPES[type];
    // what it talks with in dialogue.js, or null for silent
    this.voice = voice ?? this.type.voice;
    // the ai function it uses (ENEMY_AIS in enemies.js), or null. Character's think() runs it
    this.ai = ENEMY_AIS[this.type.ai] ?? null;
    this.placeFeetOnTile(col, row);
    this.x += this.type.stands?.[0] ?? 0;
    this.y += this.type.stands?.[1] ?? 0;
    // what it's up to, if it's one of the townsfolk (townsfolk.js)
    this.folk = null;
    // the id of the spawn it was made from (spawnCharacters() in sketch.js sets it, takeId() in
    // tilemap.js), for a save game
    this.spawnId = null;
  }

  update(dt, world) {
    super.update(this.think(world, dt), dt, world);
  }

  think(world, dt) {
    return this.type.does ? Townsfolk.think(this, world, dt) : super.think(world, dt);
  }

  // with what it's holding for what it's doing (townsfolk.js), so that's lit and casts a shadow with it
  drawBody() {
    if (this.folk) Townsfolk.draw(this, () => super.drawBody());
    else super.drawBody();
  }

  // townsfolk on their way somewhere follow a route that's already clear (Townsfolk.route()). bumping into things as well,
  // keeping to the right of it wedged them on the corners of stalls
  moveBy(world, dx, dy) {
    if (!this.folk?.free) return super.moveBy(world, dx, dy);
    this.x += dx;
    this.y += dy;
    return { x: dx, y: dy };
  }

  // without asking its picture, so a whole market's clothes aren't made the moment you arrive
  drawnReach() {
    return this.type.does ? TILE * 4 : super.drawnReach();
  }

  // townsfolk's paws are already drawn over what's in them
  drawPawsOver() {
    if (!this.folk) super.drawPawsOver();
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
  let left = Math.round(x - size / 2);
  const top = Math.round(bottom) - size - UI_PX * 2;
  const words = keyName(KEYS.interact[0]); // debug.js
  // in a box with the key in it
  if (label) {
    setText(13);
    const pad = 4;
    const w = Math.ceil(textWidth(label)) + size + pad * 3;
    left = Math.round(x - w / 2) + pad;
    drawLookBox(left - pad, top - pad, w, size + UI_PX * 2 + pad * 2, false); // uilook.js
    fill(uiLook().text);
    setText(13, NORMAL, LEFT, CENTER);
    text(label, left + size + pad, top + size / 2 + 1);
  }
  if (drawArtBox(uiArt('keyPrompt'), left, top, size, size)) {
    noStroke();
    fill(uiLook().keyText);
    setText(13);
    text(words, left + size / 2, top + size / 2 + 1);
  } else drawKeyCap(left, top, size, words); // uilook.js
}
