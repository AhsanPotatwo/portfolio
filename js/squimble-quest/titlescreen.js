// the title screen: the logo, three buttons, and a few squimbles pottering about in a field. it's a screen of
// its own, only pictures (assets/squimble-quest/title/) and the player's own look for the squimbles, and the
// game isn't running or drawn while it's up. Play shuts the screen down to a squimble's face and then to
// black, and the game opens out from the player's head.
//
// the buttons' words are pictures too, in the logo's letters, since live text is blurry that close to pixel
// art. a new button needs a word-<name>.png (dark on clear, 14 art px tall, its capitals the top 10).
//
// sketch.js opens it once the maps are in, and while it's active draws frame() here instead of the game. the
// mouse works it, or left and right and Enter. to start straight in the game (while working on it), set
// TITLE.show to false, or press B or ` on it, which go to the game with the editor or dev mode open

const TITLE = {
  show: true,
  // all in art px (ART_SCALE), from the top left of a 480 x 270 screen
  logo: [73, 18],
  clouds: [{ picture: 'cloud-big', y: 66, x: 40, speed: 3 }, { picture: 'cloud-small', y: 84, x: 388, speed: 2 }],
  trees: [['tree-small', 380, 124], ['tree-big', 4, 108]],
  // the squimbles: how many, the field their feet stay in, how far apart they stop, how fast they walk (art
  // px a second, and its frames a second), and the seconds they stand about for, from and to
  squimbles: 4,
  field: { left: 128, right: 368, top: 194, bottom: 225 },
  apart: 36,
  speed: 26,
  fps: 4,
  rest: [1, 5],
  shadow: '#4f8a38',
  // the buttons: their word's picture, left edge and width. the last's on its own till the game's clicked
  buttonTop: 231,
  buttonHeight: 26,
  buttons: [
    { word: 'play', x: 100, w: 88, pick: () => TitleScreen.play() },
    { word: 'settings', x: 196, w: 88, pick: () => PauseMenu.open() },
    { word: 'exit', x: 292, w: 88, pick: () => document.exitFullscreen?.() },
  ],
  click: { word: 'click-to-play', x: 188, w: 104 },
  // how tall a word's capitals are, which is what's put in the middle of a button
  capitals: 10,
  // leaving it (seconds): the screen shuts to a face, which looks at you, then shuts to black. after a moment
  // of that the game opens to the player's head, stays there, and opens the rest of the way
  shut: 0.8,
  stare: 0.5,
  blink: 0.15,
  black: 0.3,
  open: 0.7,
  // how big each of the face's px is when it's shut to, in game px
  facePx: 14,
  dark: '#1c120b',
};

// a squimble's head from the front, an art px a letter, from its sheet's row 2 down: # is the hole the
// screen shuts to, and o its eyes and mouth, which are dark too on the way out of the title screen
const TITLE_HEAD = [
  '...##.##########.##...',
  '...################...',
  '.####################.',
  '.####################.',
  '.####################.',
  '.####################.',
  '.######o######o######.',
  '..##################..',
  '.####################.',
  '.#########oo#########.',
  '.#######oo##oo#######.',
  '..##################..',
  '...################...',
];

function titleArt(name) {
  return getArt(`assets/squimble-quest/title/${name}.png`, 'title screen', name); // art.js
}

// a picture with its top left at x, y art px
function drawTitleArt(art, x, y) {
  if (!artLoaded(art)) return;
  const { w, h } = frameSize(art);
  drawArt(art, (x + w / 2) * ART_SCALE, (y + h) * ART_SCALE);
}

// a key in the ui's colours (uilook.js), yellow when it's picked, with its word's picture on
class TitleButton extends Button {
  constructor(settings) {
    const { x, w, pick } = settings;
    super({ x: x * ART_SCALE, y: TITLE.buttonTop * ART_SCALE, w: w * ART_SCALE, h: TITLE.buttonHeight * ART_SCALE, onClick: pick });
    this.word = settings.word;
    this.picked = false;
  }

  click() {
    uiSound('ui-click'); // sound.js
    super.click();
  }

  draw() {
    const c = uiLook();
    const top = drawRaisedKey(this.x, this.y, this.w, this.h, this.picked ? c.accent : c.key, this.picked ? c.accentEdge : c.keyEdge, this.picked ? c.accentLight : '#ffffff', this.pressed && this.hovered);
    const art = titleArt(`word-${this.word}`);
    if (!artLoaded(art)) return;
    // the key's face is two ui px shorter than the button, for its edge
    const face = this.h / ART_SCALE - 2;
    drawTitleArt(art, this.x / ART_SCALE + (this.w / ART_SCALE - frameSize(art).w) / 2, top / ART_SCALE + (face - TITLE.capitals) / 2);
  }
}

const TitleScreen = {
  active: false,
  time: 0,
  // the buttons, the one that's there till the game's clicked, and which is picked and under the mouse
  buttons: [],
  clickMe: null,
  at: 0,
  under: -1,
  // the squimbles, each { x, y (its feet, art px), facing, to (where it's walking, or null), walked (seconds),
  // rest (seconds till it's off again) }
  squimbles: [],
  // seconds since Play was picked, and since the game started till the hole's open, or null
  leaving: null,
  opening: null,

  // its pictures, from setup() (sketch.js)
  loadArt() {
    const words = [...TITLE.buttons, TITLE.click].map(({ word }) => `word-${word}`);
    for (const name of ['back', 'front', 'logo', ...TITLE.trees.map(([picture]) => picture), ...TITLE.clouds.map((c) => c.picture), ...words]) titleArt(name);
  },

  // from loadGame() (sketch.js), once everything's loaded
  open() {
    if (!TITLE.show) return;
    this.active = true;
    // the game's ui is put away, so none of it shows or can be clicked under this
    this.gameUi = UI.elements;
    UI.elements = [];
    const { left, right } = TITLE.field;
    for (let i = 0; i < TITLE.squimbles; i++) {
      const c = { x: 0, y: 0, facing: { x: 0, y: 1 }, to: null, walked: 0, rest: randomBetween(0, TITLE.rest[1]) };
      // spread along the field to start with
      Object.assign(c, this.spot(), { x: lerp(left, right, (i + randomBetween(0.2, 0.8)) / TITLE.squimbles) });
      this.squimbles.push(c);
    }
    this.buttons = TITLE.buttons.map((settings) => UI.add(new TitleButton(settings)));
    this.clickMe = UI.add(new TitleButton(TITLE.click));
    this.clickMe.picked = true;
  },

  // every frame instead of the game's (draw() in sketch.js)
  frame(dt) {
    if (PauseMenu.active) FormBox.update();
    else this.update(dt);
    // just gone into the game, which draws from the next frame
    if (!this.active) return background(TITLE.dark);
    this.draw();
    UI.draw();
    if (Input.focused) drawCrosshair(Input.mouse, Input.mouseHeld('left'), UI.hovered !== null); // hud.js
    this.drawHole(dt);
  },

  update(dt) {
    this.time += dt;
    const here = Input.focused;
    for (const b of this.buttons) b.visible = here;
    this.clickMe.visible = !here;

    for (const c of this.squimbles) this.walk(c, dt);

    if (this.leaving !== null) {
      this.leaving += dt;
      if (this.leaving > TITLE.shut + TITLE.stare + TITLE.blink) this.start();
    } else if (here) this.menu();
  },

  menu() {
    // only as the mouse gets to one, so leaving it there doesn't fight the keys
    const under = this.buttons.findIndex((b) => b.hovered);
    if (under >= 0 && under !== this.under) this.move(under);
    this.under = under;
    const step = (Input.wasPressed('right') ? 1 : 0) - (Input.wasPressed('left') ? 1 : 0);
    if (step) this.move((this.at + step + this.buttons.length) % this.buttons.length);
    this.buttons.forEach((b, i) => { b.picked = i === this.at; });
    if (Input.wasPressed('confirm') || Input.wasPressed('interact')) this.buttons[this.at].click();
  },

  move(i) {
    if (i === this.at) return;
    this.at = i;
    uiSound('ui-tick');
  },

  // somewhere in the field
  spot() {
    const { left, right, top, bottom } = TITLE.field;
    return { x: randomBetween(left, right), y: randomBetween(top, bottom) };
  },

  // squimble c stands about, then goes somewhere nobody else is or is going, then stands about
  walk(c, dt) {
    if (!c.to) {
      c.rest -= dt;
      if (c.rest > 0) return;
      const to = this.spot();
      // taken, so it has another think next frame
      if (this.squimbles.some((o) => o !== c && Math.abs((o.to ?? o).x - to.x) < TITLE.apart)) return;
      c.to = to;
      c.walked = 0;
    }
    c.walked += dt;
    const dx = c.to.x - c.x;
    const dy = c.to.y - c.y;
    const far = Math.hypot(dx, dy);
    const step = TITLE.speed * dt;
    c.facing = Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) || 1 };
    if (far > step) {
      c.x += (dx / far) * step;
      c.y += (dy / far) * step;
      return;
    }
    Object.assign(c, c.to, { to: null, rest: randomBetween(...TITLE.rest) });
    // mostly turns round to you, sometimes carries on looking where it was going
    if (randomBetween(0, 1) < 0.7) c.facing = { x: 0, y: 1 };
  },

  play() {
    if (this.leaving !== null) return;
    this.leaving = 0;
    uiSound('ui-respawn');
  },

  // into the game, which has been waiting on its first map
  start() {
    this.active = false;
    this.leaving = null;
    this.opening = 0;
    UI.elements = this.gameUi;
    // "Full screen. Press F to leave" hasn't been seen yet (drawMessage() in hud.js)
    if (hudMessage) hudMessage.until = millis() + MESSAGE_TIME * 1000;
  },

  // B and ` go straight to the game for whoever can use them (sketch.js)
  skip() {
    if (!this.active || PauseMenu.active) return;
    if (!(Input.wasPressed('editor') && player.can('build')) && !(Input.wasPressed('devMode') && player.can('dev'))) return;
    this.start();
    this.opening = null;
  },

  // ---------- drawing ----------

  draw() {
    drawTitleArt(titleArt('back'), 0, 0);
    for (const { picture, x, y, speed } of TITLE.clouds) {
      // off one side and back on the other
      const w = 100;
      drawTitleArt(titleArt(picture), Math.floor(((x + w + this.time * speed) % (GAME_W / ART_SCALE + w)) - w), y);
    }
    drawTitleArt(titleArt('front'), 0, 0);
    for (const [picture, x, y] of TITLE.trees) drawTitleArt(titleArt(picture), x, y);
    for (const c of [...this.squimbles].sort((a, b) => a.y - b.y)) this.drawSquimble(c);
    drawTitleArt(titleArt('logo'), ...TITLE.logo);
  },

  // one of them the player's size, in the player's look, with its shade on the grass
  drawSquimble(c) {
    const x = Math.round(c.x) * ART_SCALE;
    const feet = Math.round(c.y) * ART_SCALE;
    noStroke();
    fill(TITLE.shadow);
    for (const [row, wide] of [[-2, 18], [-1, 24], [0, 24], [1, 18]]) rect(x - wide, feet + row * ART_SCALE, wide * ART_SCALE, ART_SCALE);
    const settings = { ...PLAYER, walkImage: { ...PLAYER.walkImage, fps: TITLE.fps } };
    drawCharacter(settings, x, feet - PLAYER.height / 2, { facing: c.facing, state: c.to ? 'walk' : 'idle', time: c.walked }); // character.js
  },

  // the screen shutting to a face (in the middle of it), or the game opening from the player's head (sketch.js)
  drawHole(dt) {
    const { shut, stare, blink, black, open, facePx } = TITLE;
    // from one size to another by the same share every moment, so it doesn't rush at the end
    const between = (a, b, t) => a * (b / a) ** easeInOut(constrain(t, 0, 1));
    if (this.leaving !== null) {
      const t = this.leaving;
      // from so close up that its eyes are just off the sides of the screen
      const px = t < shut + stare ? between(GAME_W / 6, facePx, t / shut) : facePx * Math.max(0, 1 - (t - shut - stare) / blink);
      this.drawHead(GAME_W / 2, GAME_H / 2, px, true);
    } else if (this.opening !== null) {
      // a slow frame doesn't skip any of it
      this.opening += Math.min(dt, 1 / 30);
      const t = this.opening - black;
      if (t >= blink + stare + open) {
        this.opening = null;
        return;
      }
      // 1 px for 1 of its px fits it round the real head, whose middle's 23.5 art px up from its feet
      const px = t < blink ? ART_SCALE * Math.max(0, t / blink) : between(ART_SCALE, GAME_W / 8, (t - blink - stare) / open);
      this.drawHead(
        Math.round(player.x - gameCamera.x) + GAME_W / 2,
        Math.round(player.y + player.h / 2 - gameCamera.y) + GAME_H / 2 - 23.5 * ART_SCALE, px, false);
    }
  },

  // dark all over but for TITLE_HEAD, its middle at x, y and px game px to each of its art px, with its face
  // dark too or not
  drawHead(x, y, px, face) {
    noStroke();
    fill(TITLE.dark);
    // on the art grid, so there's never a line of light between two rows (onArtGrid() in art.js)
    const across = (i) => constrain(onArtGrid(x + (i - TITLE_HEAD[0].length / 2) * px), 0, GAME_W);
    const down = (i) => constrain(onArtGrid(y + (i - TITLE_HEAD.length / 2) * px), 0, GAME_H);
    rect(0, 0, GAME_W, down(0));
    rect(0, down(TITLE_HEAD.length), GAME_W, GAME_H - down(TITLE_HEAD.length));
    TITLE_HEAD.forEach((row, i) => {
      const h = down(i + 1) - down(i);
      if (h <= 0) return;
      for (const { 0: dark, index } of row.matchAll(face ? /[.o]+/g : /[.]+/g)) {
        // the ones at the ends go on to the edge of the screen
        const left = index === 0 ? 0 : across(index);
        const right = index + dark.length === row.length ? GAME_W : across(index + dark.length);
        if (right > left) rect(left, down(i), right - left, h);
      }
    });
  },
};
