// talking to npcs: who's close enough, and the text box.
// pressing E near an npc opens a box along the bottom with their portrait, their name, and their first
// line (npcs.js) typing itself out. E (or clicking the box) finishes the line, then goes to the next
// one, and closes after the last. the world keeps going while it's open, and walking away ends it.
// an npc with a voice (its own picked in the editor, or its kind's from its npc file, a name in VOICES)
// says each line with it as it types (renderSpeech() in sound.js), at that voice's talk speed, and
// finishing a line early cuts the voice off. the voice is looked up by name every line, so changing
// it in the sound editor changes every npc that uses it

// how close in px your feet have to be to theirs
const TALK_RANGE = 56;

// letters per second, for npcs without a voice. ones with a voice type at its Talk speed
const DIALOGUE_TYPE_SPEED = 45;

// the camera glides in so you're both in shot (focusOn() in camera.js)
const DIALOGUE_CAMERA = {
  // multiplies the current zoom (1.35 is 35% closer)
  zoom: 1.35,
  // how many seconds it takes to glide in and out
  inTime: 0.6,
  outTime: 0.5,
};

// text box layout, in screen pixels
const DIALOGUE_BOX = {
  margin: 16,
  height: 130,
  portraitSize: 98,
  // how much of their height the portrait shows without portrait art, from their head down (0.6 is
  // the top 60%)
  bust: 0.6,
};

const Dialogue = {
  active: false,
  // who's talking, and which line they're on
  npc: null,
  line: 0,
  // how many letters are showing so far (goes up in update())
  shown: 0,
  // the DialogueBox ui element (made in init())
  box: null,
  // the npc's voice saying the current line (Sound.play()'s), or null
  voice: null,
  // the game camera (passed in to open())
  camera: null,

  // called once from setup()
  init() {
    const { margin, height } = DIALOGUE_BOX;
    this.box = UI.add(new DialogueBox({
      x: margin,
      y: GAME_H - height - margin,
      w: GAME_W - margin * 2,
      h: height,
      visible: false,
    }));
  },

  // the closest npc within TALK_RANGE (or its own talkRange), or null. one you can talk to from further off wins over one
  // you can't, so it's whoever keeps a stall and not the customer stood next to you. not with nothing to say, up on a stage, or through a wall on map (clearLine() in tilemap.js)
  npcInRange(player, npcs, map) {
    let closest = null;
    let best = Infinity;
    const feet = (c) => c.y + feetBelowCentre(c.settings); // character.js
    for (const npc of npcs) {
      const distance = Math.hypot(npc.x - player.x, (npc.y + npc.h / 2) - (player.y + player.h / 2));
      const range = npc.type?.talkRange ?? TALK_RANGE;
      if (distance <= range && distance - range < best && npc.lines().length && !Townsfolk.onStage(npc, map) && map.clearLine(player.x, feet(player), npc.x, feet(npc))) {
        closest = npc;
        best = distance - range;
      }
    }
    return closest;
  },

  open(npc, player, camera) {
    this.active = true;
    this.npc = npc;
    // kept, in case it's time for them to be somewhere else half way through
    this.lines = npc.lines();
    this.line = 0;
    // for their portrait's animation (DialogueBox)
    this.openedAt = millis();
    this.startLine();
    this.box.visible = true;
    // they turn to face you
    // multiplayer: the npc is shared, so this turns it for everyone, and to whoever spoke to it last.
    // the rest of talking is this computer's own
    npc.aimAt({ x: player.x, y: player.y });
    // the box goes where the hotbar is (inventory.js)
    Hotbar.show(false);

    // glide to halfway between you both
    this.camera = camera;
    camera.focusOn(
      (player.x + npc.x) / 2,
      (player.y + npc.y) / 2,
      camera.targetZoom * DIALOGUE_CAMERA.zoom,
      DIALOGUE_CAMERA.inTime
    );
  },

  close() {
    Sound.stop(this.voice);
    this.voice = null;
    this.active = false;
    this.npc = null;
    this.box.visible = false;
    Hotbar.show(true);
    // glide back to following you around
    if (this.camera) this.camera.release(DIALOGUE_CAMERA.outTime);
  },

  currentLine() {
    return this.lines[this.line] ?? '';
  },

  // starts typing out the current line, and the npc's voice saying it (a voice that isn't in VOICES
  // is just silent, like a sound block's missing sound)
  startLine() {
    this.shown = 0;
    Sound.stop(this.voice);
    this.voice = playSound(VOICES[this.npc.voice], null, 'dialogue', { say: this.currentLine() });
  },

  // letters a second: the voice's talk speed, so the words match what it's saying
  typeSpeed() {
    return VOICES[this.npc.voice]?.talkSpeed ?? DIALOGUE_TYPE_SPEED;
  },

  // E or a click: finish typing the line, or go to the next line, or close if that was the last
  advance() {
    uiSound('ui-click', { volume: 0.7 }); // sound.js
    const text = this.currentLine();
    if (this.shown < text.length) {
      this.shown = text.length;
      Sound.stop(this.voice);
      return;
    }
    this.line++;
    if (this.line >= this.lines.length) this.close();
    else this.startLine();
  },

  // every frame while it's open, after everyone has moved. the world doesn't pause, so the conversation
  // ends if either of you gets out of range (walking off, getting pushed, respawning, the npc's ai)
  update(player, map, dt) {
    if (this.npcInRange(player, [this.npc], map) !== this.npc) return this.close();
    this.shown = Math.min(this.currentLine().length, this.shown + this.typeSpeed() * dt);
    if (Input.wasPressed('interact')) this.advance();
  },
};

// it's a ui element so clicks on it don't reach the game. clicking it moves the conversation on like E
class DialogueBox extends UIElement {
  update(hovered) {
    super.update(hovered);
    if (this.visible && hovered && Input.buttonsPressed.has('left')) Dialogue.advance();
  }

  draw() {
    const npc = Dialogue.npc;
    if (!npc) return;
    const pad = 16;
    const size = DIALOGUE_BOX.portraitSize;

    const c = uiLook(); // uilook.js
    // UI_ART.dialogue (config.js, art.js), or the drawn box (uilook.js)
    const art = drawArtBox(uiArt('dialogue'), this.x, this.y, this.w, this.h);
    if (!art) drawLookBox(this.x, this.y, this.w, this.h);

    // their portrait (playing from when the box opened, if it's a sheet), or a bust of their sprite,
    // sunk into the box
    const px = this.x + pad;
    const py = Math.round(this.y + (this.h - size) / 2);
    if (!art) drawWell(px - UI_PX * 2, py - UI_PX * 2, size + UI_PX * 4, size + UI_PX * 4);
    const portrait = getArt(npc.type.portrait, 'npc', npc.type.name);
    if (!drawArtBox(portrait, px, py, size, size, (millis() - Dialogue.openedAt) / 1000)) this.drawBust(npc, px, py, size);

    // their name and the line (wrapped) next to the portrait. with the folder style the name's on a
    // tab sticking up from the box
    const textX = px + size + pad + 4;
    const textW = this.x + this.w - textX - pad;
    const line = Dialogue.currentLine();
    const onTab = !art && uiStyle() === 'folder';
    noStroke();
    if (onTab) {
      setText(FOLDER_TAB_TEXT);
      drawFolderTab(textX - 12, this.y, Math.round(textWidth(npc.label) / UI_PX) * UI_PX + 28, npc.label, true);
    } else {
      fill(c.accent);
      setText(17, BOLD, LEFT, TOP);
      text(npc.label, textX, this.y + pad);
    }
    const lineTop = this.y + pad + (onTab ? 0 : 28);
    fill(c.text);
    setText(16, NORMAL, LEFT, TOP);
    text(line.slice(0, Math.floor(Dialogue.shown)), textX, lineTop, textW, this.y + this.h - pad - lineTop);

    // a hint about which key to press once the line's finished: the key, then next or close
    if (Dialogue.shown >= line.length) {
      const last = Dialogue.line >= Dialogue.lines.length - 1;
      const words = last ? 'close' : 'next';
      setText(13, BOLD, LEFT, CENTER);
      const wordsX = this.x + this.w - pad - 4 - textWidth(words);
      const middleY = this.y + this.h - 24;
      fill(c.dimText);
      text(words, wordsX, middleY);
      drawKeyCap(wordsX - 30, middleY - 12, 22, keyName(KEYS.interact[0])); // uilook.js, debug.js
    }
  }

  // without portrait art, a bust of them: their own picture (look, clothes and idle animation, or the
  // placeholder body) facing you, zoomed in whole steps so the top of them fills the square, cut off
  // at its edges
  drawBust(npc, x, y, size) {
    const settings = npc.settings;
    const drawn = characterDrawnSize(settings); // character.js
    const tall = Math.max(settings.height, drawn?.h ?? 0);
    const wide = Math.max(settings.width, drawn?.w ?? 0);
    const zoom = Math.max(1, Math.floor(Math.min(size / (tall * DIALOGUE_BOX.bust), size / wide)));
    push();
    // push() saves the canvas, so pop() takes the clip off
    drawingContext.beginPath();
    drawingContext.rect(x, y, size, size);
    drawingContext.clip();
    // their top a little below the square's, so there's room over their head
    translate(Math.round(x + size / 2), y + 6);
    scale(zoom);
    drawCharacter(settings, 0, tall - settings.height / 2, { worn: npc.worn(), time: (millis() - Dialogue.openedAt) / 1000 });
    pop();
  }
}
