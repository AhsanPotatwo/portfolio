// the title screen: a child's bedroom ceiling at night, seen from the bed, with the logo, three buttons and glow in the dark
// stars. it's a screen of its own, only pictures (assets/squimble-quest/title/), and the game isn't
// running or drawn while it's up. Play shuts the screen down to a squimble's face and then to black, and the
// game opens out from the player's head. the pause menu's Main menu is the same backwards.
//
// the stars work like the real ones: the light's just gone out when it opens, so they start bright and fade to
// a faint glow. the mouse is where a child in the bed, just below the screen, points a torch, and whatever it shines
// on glows again for a while (shine(), drawLight()).
//
// the buttons are pictures with their words on, in the logo's family of letters (Jersey 10), since live text is
// blurry that close to pixel art. a new one needs a button-<name>.png: two frames, plain and then picked
//
// under the ceiling there's the rest of the room (room.png), for the character creator, which isn't made yet: the
// Test button looks down it to whoever's asleep in the bed, all under the covers, and then their dream comes
// out in a thought bubble. it's what the creator goes in. Test again looks back up. TITLE.bed has its settings, and
// TitleScreen.lookDown() and drawBed() do it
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
  // the room the back picture's drawn as, for the torch: the point everything goes off to (art px) and how strong the
  // perspective is, then how far off the far wall is, and the side ones from the middle. the ceiling's 1 above your
  // eyes, and the rest is measured in that. the same as in the pictures' generator
  room: { x: 240, y: 668, lens: 640, far: 640 / 436, side: 0.5 },
  // the child's torch: how wide its beam opens (across from its middle for each 1 along), and where it's held, up and
  // into the room, and how much of the way it's moved across to what it's pointed at. then how far behind the mouse the
  // hand is, and how long it takes to come on (seconds)
  torch: 0.165,
  hand: [0.55, 1.15],
  reach: 0.3,
  lag: 0.07,
  warmUp: 0.12,
  // the light's colour where it's faintest and where it's brightest, how much of it comes back off the ceiling, and how
  // many times brighter it makes the red, green and blue that's there already. less blue, or it looks cold
  dim: [168, 84, 196],
  bulb: [255, 202, 112],
  glare: 0.54,
  paint: [0.9, 0.65, 0.05],
  // how bright the beam is next to the spot, by the glass and where it gets there
  beam: [0.62, 0.3],
  // how many tones it's painted in, woven into each other like the sky's
  tones: 8,
  // the buttons, one under another down the middle. the last's on its own till the game's clicked
  buttonHeight: 24,
  buttons: [
    { name: 'play', y: 112, w: 108, pick: () => TitleScreen.play() },
    { name: 'settings', y: 142, w: 108, pick: () => PauseMenu.open() },
    { name: 'exit', y: 172, w: 108, pick: () => document.exitFullscreen?.() },
  ],
  click: { name: 'click-to-play', y: 128, w: 130 },
  // looks down at the bed, and back up. in the top corner, and stays there
  test: { name: 'test', x: 430, y: 6, w: 44 },
  // the rest of the room, all in art px from the top of the ceiling, so with 270 more than on the screen
  bed: {
    // where room.png goes, how far down it looks, and how long that takes, down and back up (seconds)
    top: 270,
    down: 350,
    lookDown: 1.8,
    lookUp: 1.2,
    // how many drawings a second everything in it's held for, the same as walking (BEAT in swings.js)
    beat: 8,
    // the covers going up and down: a breath in, one out, and the rest before the next (seconds)
    sleeper: { x: 156, y: 466, frames: 6 },
    breath: [1.5, 1.9, 0.9],
    // two little puffs once it's stopped, then the bubble, popping out as quick as an attack (16 drawings a second).
    // it's grown at `grown`, and after that swells with their breathing
    trail: { x: 128, y: 452, frames: 3, from: 0.1, each: 1 / 16 },
    dream: { x: 84, y: 354, frames: 10, grown: 7, from: 0.3, each: 1 / 16 },
    // something under the bed looks out now and then: which picture (open, half shut, shut) from when, over and
    // over. null is nothing there
    eyes: { x: 296, y: 578, frames: 3, every: 13, looks: [[0, null], [5, 2], [5.25, 1], [5.5, 0], [7.5, 2], [7.75, 0], [9.5, 1], [9.75, 2], [10, null]] },
  },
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

// which px go to the next tone up first, 4 x 4 over and over: the weave the sky's painted with
const TITLE_WEAVE = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

function titleArt(name, frames = 1) {
  const image = `assets/squimble-quest/title/${name}.png`;
  return getArt(frames > 1 ? { image, frames } : image, 'title screen', name); // art.js
}

// what each tone of the torch's light does to a colour: [tone][red, green or blue][how much there was, 0 to 255]
function torchShades() {
  const { dim, bulb, glare, paint, tones } = TITLE;
  return Array.from({ length: tones + 1 }, (_, tone) => paint.map((more, k) => {
    const t = tone / tones;
    const own = (dim[k] + (bulb[k] - dim[k]) * t) * glare;
    // the brighter it was already, the less it changes, so the milky way and the window don't go white
    return Uint8ClampedArray.from({ length: 256 }, (_, v) => v + (v * more + own) * t * (1 - v / 255));
  }));
}

// where on the ceiling or the walls an art px of the screen is: [across, up, into the room]
function titleSpot(x, y) {
  const { room } = TITLE;
  const across = (x - room.x) / room.lens;
  const up = (room.y - y) / room.lens;
  const t = Math.min(1 / up, room.far, room.side / Math.abs(across));
  return [across * t, up * t, t];
}

// and back: the art px of a place in the room
function titlePx([across, up, into]) {
  const { room } = TITLE;
  return [room.x + across / into * room.lens, room.y - up / into * room.lens];
}

// the torch pointed at an art px: where it's held, which way it points (1 long), and its beam's outline on the screen,
// as where that starts and the two places its sides touch the edge of the spot. with the box round the spot, too
function aimTorch(x, y) {
  const { hand, reach, torch, room } = TITLE;
  const at = titleSpot(x, y);
  const from = [at[0] * reach, ...hand];
  const far = Math.hypot(...at.map((v, k) => v - from[k]));
  const way = at.map((v, k) => (v - from[k]) / far);
  // two ways square to it, to go round the edge of the beam with
  const flat = Math.hypot(way[0], way[1]);
  const a = [way[1] / flat, -way[0] / flat, 0];
  const b = [a[1] * way[2], -a[0] * way[2], a[0] * way[1] - a[1] * way[0]];
  const start = titlePx(from);
  const edge = Array.from({ length: 64 }, (_, i) => {
    const [c, s] = [Math.cos(i * Math.PI / 32) * torch, Math.sin(i * Math.PI / 32) * torch];
    const ray = way.map((v, k) => v + a[k] * c + b[k] * s);
    // on to the first of the ceiling and the walls it gets to
    const t = Math.min(...[(1 - from[1]) / ray[1], (room.far - from[2]) / ray[2], (Math.sign(ray[0]) * room.side - from[0]) / ray[0]].filter((v) => v > 0));
    return titlePx(from.map((v, k) => v + ray[k] * t));
  });
  // how far round from the middle each is, seen from the start
  const round = edge.map((p) => {
    const [ax, ay, bx, by] = [x - start[0], y - start[1], p[0] - start[0], p[1] - start[1]];
    return Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
  });
  const sides = [Math.min(...round), Math.max(...round)].map((v) => edge[round.indexOf(v)]);
  const [xs, ys] = [0, 1].map((k) => edge.map((p) => p[k]));
  // a px more each way, as it's only so many places round the edge
  return { from, way, start, sides, left: Math.min(...xs) - 1, right: Math.max(...xs) + 1, top: Math.min(...ys) - 1, bottom: Math.max(...ys) + 1 };
}

// how far out in its spot an art px is, squared: 0 in the middle, 1 at the edge
function outInSpot({ from, way }, x, y) {
  const at = titleSpot(x, y);
  const i = at[0] - from[0];
  const j = at[1] - from[1];
  const k = at[2] - from[2];
  const along = i * way[0] + j * way[1] + k * way[2];
  return along > 0 ? ((i * i + j * j + k * k) / (along * along) - 1) / TITLE.torch ** 2 : Infinity;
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
  constructor({ name, y, w, x = Math.floor(GAME_W / ART_SCALE / 2 - w / 2), pick }) {
    super({ x: x * ART_SCALE, y: y * ART_SCALE, w: w * ART_SCALE, h: TITLE.buttonHeight * ART_SCALE, onClick: pick });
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
    // the menu's goes up with the ceiling
    const up = TitleScreen.buttons.includes(this) ? TitleScreen.down() : 0;
    drawTitleArt(TITLE_ART.get(`button-${this.name}`), this.x / ART_SCALE - TITLE.buttonRoom, this.y / ART_SCALE - TITLE.buttonRoom + down - up, this.picked ? 1 : 0);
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
  // the torch's spot, which follows the mouse: its middle (art px) and how far on it is, 0 to 1. then its picture
  // (drawLight()), what it does to colours (torchShades()), and where it was last drawn
  light: { x: 0, y: 0, on: 0 },
  lit: null,
  shades: null,
  litFor: '',
  // the Test button, if it's looking at the bed (or on its way), how much of the way down it is, 0 to 1, how long
  // it's been all the way down, and how long they've been asleep (seconds)
  test: null,
  toBed: false,
  looked: 0,
  dreaming: 0,
  asleep: 0,
  // seconds since Play was picked, and since the game started till the hole's open, or null
  leaving: null,
  opening: null,
  // and coming back, the same two backwards: since the game started shutting, and since this started opening
  closing: null,
  arriving: null,
  // what to do once it's shut, and if it's in a hurry (shut())
  shutThen: null,
  brisk: false,

  // its pictures, and the fall's (falling.js), from setup() (sketch.js)
  loadArt() {
    for (const name of ['back', 'logo', ...FALL.skies.map((sky) => sky.name)]) titleArt(name);
    for (const [name] of TITLE.stars) TITLE_ART.set(name, titleArt(name, TITLE.starFrames));
    for (const { name } of [...TITLE.buttons, TITLE.click, TITLE.test]) TITLE_ART.set(`button-${name}`, titleArt(`button-${name}`, 2));
    const { sleeper, trail, dream, eyes } = TITLE.bed;
    titleArt('room');
    for (const [name, { frames }] of Object.entries({ sleeper, 'dream-trail': trail, dream, eyes })) TITLE_ART.set(name, titleArt(name, frames));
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
    this.test = UI.add(new TitleButton({ ...TITLE.test, pick: () => { this.toBed = !this.toBed; } }));
    this.toBed = false;
    this.looked = this.dreaming = this.asleep = 0;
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

  // the game shuts to the player's head, with its sounds fading, then `then`. it's paused, unless that's to go
  // somewhere new (Falling.leaving). brisk doesn't stop to look at you, or wait in the dark (falling.js)
  shut(then, brisk = false) {
    // the first of it's off the edges of the screen, so it'd look like nothing's happening
    this.closing = brisk ? TITLE.open * 0.25 : 0;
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
    for (const b of [...this.buttons, this.clickMe, this.test]) b.interactive = this.arriving === null;
    this.test.visible = here && this.leaving === null;
    this.test.picked = this.test.hovered || this.toBed;
    this.lookDown(dt);
    const up = !this.toBed && !this.looked;
    if (!up) for (const b of this.buttons) b.interactive = false;

    this.shine(dt);

    if (this.leaving !== null) {
      this.leaving += dt;
      if (this.leaving > TITLE.shut + TITLE.stare + TITLE.blink) this.start();
    } else if (here && this.arriving === null && up) this.menu();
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

  // down to the bed, or back up. the dream goes back in first
  lookDown(dt) {
    const { lookDown, lookUp, dream } = TITLE.bed;
    this.asleep += dt;
    if (this.toBed) {
      this.looked = Math.min(1, this.looked + dt / lookDown);
      if (this.looked === 1) this.dreaming += dt;
    } else if (this.dreaming) {
      this.dreaming = Math.max(0, Math.min(this.dreaming, dream.from + dream.grown * dream.each) - dt * 2);
    } else this.looked = Math.max(0, this.looked - dt / lookUp);
  },

  // how far down the room it's looking, in art px. slow to start and to stop, and even between
  down() {
    const t = this.looked;
    return t * t * (3 - 2 * t) * TITLE.bed.down;
  },

  // the torch swings after the mouse, and the stars fade, but for the ones in its light
  shine(dt) {
    const { lag, warmUp, fade, fill } = TITLE;
    const { light } = this;
    const { x, y } = Input.mouse;
    // they're asleep, not pointing it about
    const inside = Input.mouse.inside && !this.toBed && !this.looked;
    if (inside) {
      // it comes on already pointed there
      const share = light.on ? 1 - Math.exp(-dt / lag) : 1;
      light.x += (x / ART_SCALE - light.x) * share;
      light.y += (y / ART_SCALE - light.y) * share;
    }
    light.on = constrain(light.on + (inside ? dt : -dt) / warmUp, 0, 1);
    const aim = inside && aimTorch(light.x, light.y);
    for (const s of this.stars) {
      if (aim && outInSpot(aim, s.x, s.y) < 1) s.lit = Math.min(1, s.lit + dt / fill);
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
    const down = this.down();
    push();
    translate(0, -down * ART_SCALE);
    if (down < TITLE.bed.top) {
      drawTitleArt(titleArt('back'), 0, 0);
      this.drawLight();
      for (const s of this.stars) drawTitleStar(s.name, s.x, s.y, s.lit);
      drawTitleArt(titleArt('logo'), ...TITLE.logo);
    }
    if (down) this.drawBed();
    pop();
  },

  // the room under the ceiling, and whoever's asleep in it
  drawBed() {
    const { top, beat, breath: [breatheIn, out, rest], sleeper, trail, dream, eyes } = TITLE.bed;
    const put = (name, { x, y }, frame) => drawTitleArt(TITLE_ART.get(name), x, y, frame);
    drawTitleArt(titleArt('room'), 0, top);
    // held drawings, like everything else that moves
    const now = Math.floor(this.asleep * beat) / beat;
    const t = now % (breatheIn + out + rest);
    const full = t < breatheIn ? easeInOut(t / breatheIn) : easeInOut(Math.max(0, 1 - (t - breatheIn) / out));
    put('sleeper', sleeper, Math.round(full * (sleeper.frames - 1)));
    const look = eyes.looks.findLast(([from]) => now % eyes.every >= from)[1];
    if (look !== null) put('eyes', eyes, look);
    // which drawing each has got to
    const got = ({ from, each }) => Math.floor((this.dreaming - from) / each);
    if (got(trail) >= 0) put('dream-trail', trail, Math.min(got(trail), trail.frames - 1));
    const grown = got(dream);
    if (grown >= 0) put('dream', dream, grown <= dream.grown ? grown : dream.grown + Math.round(full * (dream.frames - 1 - dream.grown)));
  },

  // the torch's beam, up from under the bottom of the screen, and its spot. it's the room's own px painted again
  // brighter, so what's lit is the paint and not a haze over it
  drawLight() {
    const { tones, beam: [near, end] } = TITLE;
    const back = titleArt('back');
    const { light } = this;
    if (!light.on || !artLoaded(back)) return;
    const { px, w, h } = partPx(back.img); // looks.js
    // kept off the graphics card, as it's written px by px
    this.lit ??= Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
    const [x, y] = [Math.round(light.x), Math.round(light.y)];
    const key = `${x} ${y} ${light.on}`;
    if (key !== this.litFor) {
      this.litFor = key;
      const shades = this.shades ??= torchShades();
      const image = new ImageData(w, h);
      const out = new Uint32Array(image.data.buffer);
      const aim = aimTorch(x, y);
      // the beam's a triangle: a px in it is some of the way along one side and some of the way along the other
      const [startX, startY] = aim.start;
      const [[ax, ay], [bx, by]] = aim.sides.map((p) => [p[0] - startX, p[1] - startY]);
      const size = ax * by - ay * bx;
      const { left, right, top, bottom } = aim;
      const to = Math.min(w, Math.max(right, startX));
      for (let j = Math.max(0, Math.floor(top)); j < h; j++) {
        for (let i = Math.max(0, Math.floor(Math.min(left, startX))); i < to; i++) {
          const dx = i - startX;
          const dy = j - startY;
          const one = (dx * by - dy * bx) / size;
          const other = (ax * dy - ay * dx) / size;
          const along = one + other;
          const inBeam = one > 0 && other > 0 && along < 1;
          const middle = i >= left && i <= right && j <= bottom ? outInSpot(aim, i, j) : Infinity;
          if (middle >= 1 && !inBeam) continue;
          const weave = TITLE_WEAVE[(j % 4) * 4 + (i % 4)];
          // the spot's even for a while, and goes quickly at its edge
          const spot = middle < 1 ? Math.min(1, (1 - middle) * 1.45) : 0;
          // the beam thins out as it widens, is soft at its sides, and goes into the spot
          const beam = inBeam ? Math.min(1, Math.min(one, other) / along * 4) * (near + (end - near) * along) : 0;
          const tone = Math.floor(Math.max(spot, beam) * light.on * tones + weave);
          if (!tone) continue;
          const c = px[j * w + i];
          const shade = shades[tone];
          out[j * w + i] = 0xff000000 | shade[2][c >>> 16 & 255] << 16 | shade[1][c >>> 8 & 255] << 8 | shade[0][c & 255];
        }
      }
      this.lit.putImageData(image, 0, 0);
    }
    const box = snapBox(0, 0, w * ART_SCALE, h * ART_SCALE); // art.js
    drawingContext.drawImage(this.lit.canvas, box.x, box.y, box.w, box.h);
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
