// the title screen: a child's bedroom ceiling at night, seen from the bed, with the logo, three buttons and glow in the dark
// stars. it's a screen of its own, only pictures (assets/squimble-quest/title/), and the game isn't
// running or drawn while it's up. Play shuts the screen down to a squimble's face and then to black, and the
// game opens out from the player's head. the pause menu's Main menu is the same backwards.
//
// the stars work like the real ones: the light's just gone out when it opens, so they start bright and fade to
// a faint glow. the mouse is a torch, and whatever it shines on glows again for a while.
//
// the buttons are pictures with their words on, in the logo's family of letters (Jersey 10), since live text is
// blurry that close to pixel art. a new one needs a button-<name>.png: two frames, plain and then picked
//
// sketch.js opens it once the maps are in, and while it's active draws frame() here instead of the game. the
// mouse works it, or up and down and Enter. to start straight in the game (while working on it), set
// TITLE.show to false, or press B or ` on it, which go to the game with the editor or dev mode open

const TITLE = {
  show: true,
  // all in art px (ART_SCALE), from the top left of a 480 x 270 screen
  logo: [67, 24],
  // what's stuck on the ceiling: a picture and its middle. the first seven are the big dipper.
  // each is drawn as it looks flat on the ceiling just there, so one that's moved more than a little needs drawing again
  stars: [
    ['dipper-1', 16, 98], ['dipper-2', 45, 100], ['dipper-3', 68, 112], ['dipper-4', 90, 127], ['dipper-5', 98, 155], ['dipper-6', 130, 160], ['dipper-7', 132, 129],
    ['moon', 412, 122], ['saturn', 66, 198], ['star-1', 374, 200], ['star-2', 430, 194], ['star-3', 30, 146], ['star-4', 28, 28], ['star-5', 346, 104], ['star-6', 352, 156], ['star-7', 462, 160], ['star-8', 140, 206], ['star-9', 450, 40],
    ['dot-big', 60, 58], ['dot-big', 392, 14], ['dot', 130, 14], ['dot', 268, 12], ['dot-far', 116, 98], ['dot-far', 460, 80], ['dot-far', 340, 182], ['dot-far', 112, 220], ['dot-far', 326, 218], ['dot-far', 12, 172],
  ],
  // each has this many pictures, from faded to fully lit. how lit they settle at (0 to 1, from and to), how
  // long the glow takes to mostly go, and how long in the light fills it back up (seconds)
  starFrames: 6,
  faint: [0.3, 0.55],
  fade: 7,
  fill: 0.3,
  // how far the mouse's torch reaches
  torch: 40,
  // the buttons, one under another down the middle. the last's on its own till the game's clicked
  buttonHeight: 24,
  buttons: [
    { name: 'play', y: 112, w: 108, pick: () => TitleScreen.play() },
    { name: 'settings', y: 142, w: 108, pick: () => PauseMenu.open() },
    { name: 'exit', y: 172, w: 108, pick: () => document.exitFullscreen?.() },
  ],
  click: { name: 'click-to-play', y: 128, w: 130 },
  // the room round one in its picture, for its shade
  buttonRoom: 2,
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

function titleArt(name, frames = 1) {
  const image = `assets/squimble-quest/title/${name}.png`;
  return getArt(frames > 1 ? { image, frames } : image, 'title screen', name); // art.js
}

// a picture with its top left at x, y art px
function drawTitleArt(art, x, y, frame = 0) {
  if (!artLoaded(art)) return;
  const { w, h } = frameSize(art);
  drawArt(art, (x + w / 2) * ART_SCALE, (y + h) * ART_SCALE, { frame });
}

// one with its middle there instead, on a whole art px
function drawTitleStar(name, x, y, lit) {
  const art = TITLE_ART.get(name);
  if (!artLoaded(art)) return;
  const { w, h } = frameSize(art);
  drawTitleArt(art, Math.round(x - w / 2), Math.round(y - h / 2), Math.round(lit * (TITLE.starFrames - 1)));
}

// the ones with frames, by name, since getArt() looks those up by their setting
const TITLE_ART = new Map();

// one of the buttons, which turns gold when it's picked
class TitleButton extends Button {
  constructor({ name, y, w, pick }) {
    super({ x: Math.floor(GAME_W / ART_SCALE / 2 - w / 2) * ART_SCALE, y: y * ART_SCALE, w: w * ART_SCALE, h: TITLE.buttonHeight * ART_SCALE, onClick: pick });
    this.name = name;
    this.picked = false;
  }

  click() {
    uiSound('ui-click'); // sound.js
    super.click();
  }

  draw() {
    // pushed in a px while it's held
    const down = this.pressed && this.hovered ? 1 : 0;
    drawingContext.globalAlpha = TitleScreen.buttonsIn();
    drawTitleArt(TITLE_ART.get(`button-${this.name}`), this.x / ART_SCALE - TITLE.buttonRoom, this.y / ART_SCALE - TITLE.buttonRoom + down, this.picked ? 1 : 0);
    drawingContext.globalAlpha = 1;
  }
}

const TitleScreen = {
  active: false,
  // the buttons, the one that's there till the game's clicked, and which is picked and under the mouse
  buttons: [],
  clickMe: null,
  at: 0,
  under: -1,
  // what's stuck on the ceiling, each { name, x, y (its middle, art px), faint, lit (0 to 1) }
  stars: [],
  // seconds since Play was picked, and since the game started till the hole's open, or null
  leaving: null,
  opening: null,
  // and coming back, the same two backwards: since the game started shutting, and since this started opening
  closing: null,
  arriving: null,
  // what to do once it's shut, and if it's in a hurry (shut())
  shutThen: null,
  brisk: false,

  // its pictures, from setup() (sketch.js)
  loadArt() {
    for (const name of ['back', 'logo', 'torch']) titleArt(name);
    for (const [name] of TITLE.stars) TITLE_ART.set(name, titleArt(name, TITLE.starFrames));
    for (const { name } of [...TITLE.buttons, TITLE.click]) TITLE_ART.set(`button-${name}`, titleArt(`button-${name}`, 2));
  },

  // from loadGame() (sketch.js), once everything's loaded, and once the game's shut (drawHole())
  open() {
    this.active = true;
    this.at = 0;
    this.under = -1;
    // the game's ui is put away, so none of it shows or can be clicked under this
    this.gameUi = UI.elements;
    UI.elements = [];
    this.stars = TITLE.stars.map(([name, x, y]) => ({ name, x, y, faint: randomBetween(...TITLE.faint), lit: 1 }));
    this.buttons = TITLE.buttons.map((settings) => UI.add(new TitleButton(settings)));
    this.buttons[0].picked = true;
    this.clickMe = UI.add(new TitleButton(TITLE.click));
    this.clickMe.picked = true;
  },

  // the pause menu's Main menu
  comeBack() {
    this.shut(this.toTitle);
    uiSound('ui-respawn');
  },

  toTitle() {
    TitleScreen.open();
    TitleScreen.arriving = 0;
    setPace(false); // sketch.js
  },

  // the game shuts to the player's head, paused, with its sounds fading, then `then`. brisk doesn't stop to look at
  // you, or wait in the dark (falling.js)
  shut(then, brisk = false) {
    this.closing = 0;
    this.opening = null;
    this.shutThen = then;
    this.brisk = brisk;
  },

  // how much the buttons are there, 0 to 1: they fade in once the face it opens from is nearly off them
  buttonsIn() {
    return this.arriving === null ? 1 : constrain((this.arriving - TITLE.blink - TITLE.stare) / TITLE.shut * 2 - 1, 0, 1);
  },

  // every frame instead of the game's (draw() in sketch.js)
  frame(dt) {
    Music.update(''); // the game's fades out, and carries on where it was after
    if (PauseMenu.active) FormBox.update();
    else this.update(dt);
    // just gone into the game, which draws from the next frame
    if (!this.active) return background(TITLE.dark);
    this.draw();
    UI.draw();
    if (Input.focused && this.leaving === null && this.arriving === null) drawCrosshair(Input.mouse, Input.mouseHeld('left'), UI.hovered !== null); // hud.js
    this.drawHole(dt);
  },

  update(dt) {
    const here = Input.focused;
    // nothing but the sky behind the face it shuts to
    for (const b of this.buttons) b.visible = here && this.leaving === null;
    this.clickMe.visible = !here;
    for (const b of [...this.buttons, this.clickMe]) b.interactive = this.arriving === null;

    this.shine(dt);

    if (this.leaving !== null) {
      this.leaving += dt;
      if (this.leaving > TITLE.shut + TITLE.stare + TITLE.blink) this.start();
    } else if (here && this.arriving === null) this.menu();
  },

  menu() {
    // only as the mouse gets to one, so leaving it there doesn't fight the keys
    const under = this.buttons.findIndex((b) => b.hovered);
    if (under >= 0 && under !== this.under) this.move(under);
    this.under = under;
    const step = (Input.wasPressed('down') ? 1 : 0) - (Input.wasPressed('up') ? 1 : 0);
    if (step) this.move((this.at + step + this.buttons.length) % this.buttons.length);
    this.buttons.forEach((b, i) => { b.picked = i === this.at; });
    if (Input.wasPressed('confirm') || Input.wasPressed('interact')) this.buttons[this.at].click();
  },

  move(i) {
    if (i === this.at) return;
    this.at = i;
    uiSound('ui-tick');
  },

  // the stars fade, but for the ones in the torch's light
  shine(dt) {
    const { torch, fade, fill } = TITLE;
    const { x, y, inside } = Input.mouse;
    for (const s of this.stars) {
      if (inside && Math.hypot(x / ART_SCALE - s.x, y / ART_SCALE - s.y) < torch) s.lit = Math.min(1, s.lit + dt / fill);
      else s.lit = s.faint + (s.lit - s.faint) * Math.exp(-dt / fade);
    }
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
    this.arriving = null;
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
    const { x, y, inside } = Input.mouse;
    const torch = titleArt('torch');
    if (inside && artLoaded(torch)) drawTitleArt(torch, Math.round(x / ART_SCALE) - frameSize(torch).w / 2, Math.round(y / ART_SCALE) - frameSize(torch).h / 2);
    for (const s of this.stars) drawTitleStar(s.name, s.x, s.y, s.lit);
    drawTitleArt(titleArt('logo'), ...TITLE.logo);
  },

  // the screen shutting to a face (in the middle of it), or the game opening from the player's head (sketch.js),
  // or either backwards
  drawHole(dt) {
    const { shut, stare, blink, black, open, facePx } = TITLE;
    // from one size to another by the same share every moment, so it doesn't rush at the end
    const between = (a, b, t) => a * (b / a) ** easeInOut(constrain(t, 0, 1));
    // a slow frame doesn't skip any of it
    const step = Math.min(dt, 1 / 30);
    if (this.leaving !== null || this.arriving !== null) {
      if (this.arriving !== null) this.arriving += step;
      const t = this.leaving ?? shut + stare + blink - this.arriving;
      if (t <= 0 && this.arriving !== null) {
        this.arriving = null;
        return;
      }
      // from so close up that its eyes are just off the sides of the screen
      const px = t < shut + stare ? between(GAME_W / 6, facePx, t / shut) : facePx * Math.max(0, 1 - (t - shut - stare) / blink);
      this.drawHead(GAME_W / 2, GAME_H / 2, px, true);
    } else if (this.opening !== null || this.closing !== null) {
      if (this.opening !== null) this.opening += step;
      else this.closing += step;
      if (this.closing !== null && this.brisk && this.closing > open) this.closing = Math.max(this.closing, open + stare);
      const whole = black + blink + stare + open;
      const t = (this.opening ?? whole - this.closing) - black;
      if (t >= blink + stare + open) {
        this.opening = null;
        return;
      }
      // 1 px for 1 of its px fits it round the real head, whose middle's 23.5 art px up from its feet
      const px = t < blink ? ART_SCALE * Math.max(0, t / blink) : between(ART_SCALE, GAME_W / 8, (t - blink - stare) / open);
      this.drawHead(
        Math.round(player.x - gameCamera.x) + GAME_W / 2,
        Math.round(player.y + player.h / 2 - gameCamera.y) + GAME_H / 2 - 23.5 * ART_SCALE, px, false);
      if (this.closing === null) return;
      Sound.loops = Math.max(0, 1 - this.closing / (whole - black));
      if (this.closing < whole - (this.brisk ? black : 0)) return;
      Sound.stopAll();
      Sound.loops = 1;
      this.closing = null;
      this.shutThen();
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
