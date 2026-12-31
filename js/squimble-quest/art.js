// pictures for everything: characters, objects, items, weapons' effects and the ui all use this one
// format, loaded and drawn here. everything works without them (drawn shapes and colours), so art can be
// added one thing at a time, and a picture that's missing or broken just leaves the shape (the editor's
// Map > Art report and the console say why).
//
// ============================== how to give something a picture ==============================
//
// a picture setting (like an enemy's "image", or UI_ART.slot in config.js) is either a file, as a path
// from the site's root:
//   "image": "assets/squimble-quest/enemies/grunt.png"
// or a sheet of frames, a grid with a frame per column and a direction per row:
//   "walkImage": { "image": "assets/squimble-quest/enemies/grunt-walk.png", "frames": 6, "fps": 10, "directions": 4 }
//
//   image       the file
//   frames      how many pictures across, played left to right (1)
//   fps         frames a second (8)
//   loop        start again after the last frame (true), or stay on it (false: attacks, dying)
//   directions  how many rows: 1 (the same whichever way it faces), 4 (down, left, right, up) or 8
//               (down, down left, left, up left, up, up right, right, down right)
//   mirror      with 1 direction, drawn flipped when it faces left, so draw it facing right (false)
//   scale       how many game px each picture px is (ART_SCALE in config.js, 2: the art is 16 px a
//               tile)
//   edge        for ui boxes: px round the edge that keep their size while the middle stretches, so
//               one picture fits any size of box (a nine slice). 0 stretches the whole picture
//
// pictures are drawn at their own size (times scale), never stretched to a hitbox or a tile, with:
//   characters, objects, worn things, remains  their bottom middle on the feet (or the object's base)
//   weapons being swung (heldImage)            their left middle in the hands, pointing right, any edge
//                                              down, turned with the swing (swings.js)
//   swings and jabs (swingImage)               their left middle on the attacker, pointing right, turned
//                                              to the aim (and flipped for backhand swings)
//   arrows (arrowImage)                        their middle on the arrow, pointing right, turned to its
//                                              flight
//   the crosshair, icons                       their middle on the spot
// the one exception is tiles, which have their own textures (tiles.js) and always fill their tile.
//
// every setting that takes a picture is listed in PICTURE_SETTINGS below, and each kind's guide (atop
// enemies.js, items.js, objects.js...) says which it has. tests/catalogue-check.js checks the files
// are there and the sheets make sense.
//
// =============================================================================================

// what a picture setting's sheet settings are when they're left out (see above)
const PICTURE_DEFAULTS = { image: null, frames: 1, fps: 8, loop: true, directions: 1, mirror: false, scale: null, edge: 0 };

// every setting name that holds a picture, in any kind of data (PLAYER and RARITIES too).
// prepareArt() (utils.js) starts loading these when a kind loads, and catalogue-check.js checks them
const PICTURE_SETTINGS = [
  // characters (PLAYER, enemies, npcs): standing still, then what it's doing (characterArt(), character.js)
  'image', 'walkImage', 'attackImage', 'slamImage', 'leapImage', 'hurtImage', 'rollImage', 'deathImage',
  // npcs' face in the talking box (dialogue.js)
  'portrait',
  // an object with storage while it's open (objects.js), an item worn on a character (items.js)
  'openImage', 'wornImage',
  // a stall that's shut (routines.js)
  'closedImage',
  // an object in wet ground (rain.js)
  'wetImage',
  // an item in the hands of whoever's swinging it (swings.js), and money on the ground (inventory.js) or what's
  // fallen round an object's foot (objects.js)
  'heldImage', 'groundImage', 'shadowImage',
  // where light from each side misses an object's picture (objects.js)
  'shadeImage',
  // what stands on an object's roofs, for their shadows (objects.js)
  'roofImage',
  // a weapon's sweep or thrust, and its arrows (weapons.js)
  'swingImage', 'arrowImage',
  // an object's parts that glow in the dark (lighting.js)
  'glowImage',
  // the strip of words that goes round one (wordring.js)
  'ringImage',
];

// what's wrong with a picture setting, as a sentence, or null if nothing is. getArt() warns with it and
// tests/catalogue-check.js fails on it
function pictureProblem(setting) {
  if (setting === null || setting === undefined || typeof setting === 'string') return null;
  if (typeof setting !== 'object' || Array.isArray(setting)) return 'should be a file name or { "image": ... } (art.js)';
  if (typeof setting.image !== 'string') return 'needs an "image", the file';
  const unknown = Object.keys(setting).find((key) => !(key in PICTURE_DEFAULTS));
  if (unknown) return `has a setting "${unknown}" that pictures don't have (art.js)`;
  for (const key of ['frames', 'directions']) {
    if (setting[key] !== undefined && !(Number.isInteger(setting[key]) && setting[key] > 0)) return `has ${key} ${setting[key]}, which should be a whole number above 0`;
  }
  if (setting.directions !== undefined && ![1, 4, 8].includes(setting.directions)) return `has ${setting.directions} directions, which should be 1, 4 or 8`;
  return null;
}

// how many picture files have been asked for and how many are in (or failed), and what's waiting for the
// rest (picturesLoaded()). queue is the ones not started yet: past about 1500 downloads at once Chrome turns
// some away, so only this many (most) go at a time
const PICTURES = { asked: 0, done: 0, waiting: [], queue: [], going: 0, most: 100 };

// a picture file as a p5 image, 1 x 1 until it's in, then onLoad(img), or onFail(). every picture in the
// game's folders comes through here instead of p5's loadImage(), which downloads each file twice (once to
// see if it's a gif)
function loadPicture(path, onLoad, onFail) {
  const img = createImage(1, 1);
  const file = new Image();
  PICTURES.asked++;
  const done = () => {
    PICTURES.done++;
    PICTURES.going--;
    startPictures();
    if (PICTURES.done === PICTURES.asked) PICTURES.waiting.splice(0).forEach((resolve) => resolve());
  };
  // it's done even if what's made from it goes wrong, or picturesLoaded() would wait for ever
  file.onload = () => {
    try {
      img.width = img.canvas.width = file.width;
      img.height = img.canvas.height = file.height;
      img.drawingContext.drawImage(file, 0, 0);
      img.setModified(true);
      // to paint it again from (mapcolours.js)
      img.file = file;
      repaintIfWiped(img);
      onLoad?.(img);
    } finally {
      done();
    }
  };
  file.onerror = () => {
    try {
      onFail?.();
    } finally {
      done();
    }
  };
  PICTURES.queue.push(() => (file.src = path));
  startPictures();
  return img;
}

function startPictures() {
  while (PICTURES.going < PICTURES.most && PICTURES.queue.length) {
    PICTURES.going++;
    PICTURES.queue.shift()();
  }
}

// ---------- when the graphics card resets ----------
//
// it crashing, its driver updating or the computer sleeping can wipe every canvas there is, then the browser
// says 'contextrestored' on each. p5 keeps pictures on canvases, so without this everything but plain shapes
// is gone till the page is reloaded. pictures from files are painted again, then whatever's been made out of
// them is let go (remakePictures()), so it's made again the way it was the first time

// paints p5 image img again if its canvas is wiped. it needs a file, or a cutFrom (cutDualTileset() in dualgrid.js)
function repaintIfWiped(img) {
  img.canvas.addEventListener?.('contextrestored', () => {
    MapColours.repaint(img); // mapcolours.js
    // once they're all back, or things would be made from ones that are still blank
    clearTimeout(PICTURES.remaking);
    PICTURES.remaking = setTimeout(remakePictures, 100);
  });
}

// lets go of every canvas kept from frame to frame. anything new that keeps one goes in here too, unless it's
// from lightGraphics() and checks its size (lighting.js)
function remakePictures() {
  for (const art of ART_CACHE.values()) if (art) art.still = null;
  squashedPictures = new WeakMap();
  for (const made of [
    LOOK_IMAGES, SPOILT_ART, HELD_PICTURES, GUN_SPRITES, ARROW_SPRITES, JUNK_PICTURES, HeldLights.hung, WordRings.made, folkFaces, critterPictures, PAINTED, PLAIN_PX,
    AtmosphereTextures, AtmosphereEdges, AtmosphereMasks, LIGHT_GOBOS, TileCache.chunks,
  ]) made.clear();
  LOOKS_FOUND = new WeakMap();
  outlinedSheets = new WeakMap();
  flippedPictures = new WeakMap();
  tilePatches = new WeakMap();
  sharpPictures = new WeakMap();
  fadedPictures = new WeakMap();
  Plants.stills = new WeakMap();
  Plants.drawnAt = -1;
  Mist.slots = [];
  GroundShade.shades = new WeakMap();
  GroundShade.chunks.clear();
  GroundShade.from = null;
  Cliffs.made = null;
  LilyPads.forgetColours();
  Surface.shoreKey = null;
  Surface.mirrorAtlas = null;
  Rain.mirrorAtlas = Rain.key = null;
  Rain.glows = new WeakMap();
  Rain.seenKept = new WeakMap();
  Rain.bow = Rain.warmedArt = null;
  Rain.hurry = true;
  Lighting.canvases = null;
  Lighting.solid = null;
  Lighting.roofs = new WeakMap();
  Lighting.parts = new WeakMap();
  Lighting.views?.clear();
  if (ColourPicker.current) ColourPicker.current.squareFor = null;
  // the game's own canvas forgets its settings as well as what's on it
  noSmooth();
  p5.instance._renderer._applyDefaults();
  // it might not be drawing by itself (setPace() in sketch.js)
  if (!isLooping()) redraw();
}

// a promise for when every picture asked for so far is in or has failed
function picturesLoaded() {
  return new Promise((resolve) => {
    if (PICTURES.done === PICTURES.asked) resolve();
    else PICTURES.waiting.push(resolve);
  });
}

// loaded pictures by setting (as text), so the same picture is only loaded once however many things use
// it. mapcheck.js's Art report looks through it for sheets that don't divide up
const ART_CACHE = new Map();
// the same by the setting itself, since making its text for every thing drawn every frame adds up
const ART_BY_SETTING = new WeakMap();

// the loaded picture for a setting: { img, frames, fps, loop, directions, mirror, scale, edge, kind,
// name } with img a p5 image (1 x 1 until it's loaded, null if it failed), or null for no picture.
// loads it the first time it's asked for. kind and name say whose it is, for the warnings and the Art
// report (the first thing to ask for it)
function getArt(setting, kind = 'picture', name = '') {
  if (!setting) return null;
  let art = typeof setting === 'object' ? ART_BY_SETTING.get(setting) : undefined;
  if (art === undefined) {
    art = findArt(setting, kind, name);
    if (typeof setting === 'object') ART_BY_SETTING.set(setting, art);
  }
  // an object's is in the map's colours (mapcolours.js)
  if (kind === 'object') MapColours.dressArt(art);
  return art;
}

function findArt(setting, kind, name) {
  const key = typeof setting === 'string' ? setting : JSON.stringify(setting);
  if (ART_CACHE.has(key)) return ART_CACHE.get(key);
  const problem = pictureProblem(setting);
  if (problem) {
    console.warn(`The ${kind} "${name}" has a picture that ${problem}, so it's drawn without it`);
    ART_CACHE.set(key, null);
    return null;
  }
  const art = { ...PICTURE_DEFAULTS, ...(typeof setting === 'string' ? { image: setting } : setting), still: null, kind, name };
  art.scale ??= ART_SCALE; // config.js
  art.img = loadPicture(art.image, undefined, () => {
    artProblem(kind, name, art.image, "couldn't load, so it's drawn without it"); // utils.js
    art.img = null;
  });
  ART_CACHE.set(key, art);
  return art;
}

// its size on screen in game px (one frame, times its scale), or null until it's loaded
function artDrawnSize(art) {
  if (!artLoaded(art)) return null;
  const { w, h } = frameSize(art);
  return { w: w * art.scale, h: h * art.scale };
}

// has it loaded? (p5 gives back a 1 x 1 picture until then)
function artLoaded(art) {
  return Boolean(art?.img && art.img.width > 1);
}

// one frame's size in picture px
function frameSize(art) {
  return { w: art.img.width / art.frames, h: art.img.height / art.directions };
}

// which frame `seconds` in, and which row for a { x, y } facing (Character.facing)
function artFrame(art, seconds) {
  const frame = Math.floor(Math.max(0, seconds) * art.fps);
  return art.loop ? frame % art.frames : Math.min(art.frames - 1, frame);
}

function artRow(art, facing) {
  if (art.directions === 1 || !facing) return 0;
  if (art.directions === 4) {
    // diagonals use left and right
    if (facing.x !== 0) return facing.x < 0 ? 1 : 2;
    return facing.y < 0 ? 3 : 0;
  }
  // 8: clockwise from down
  const eighth = Math.round(Math.atan2(facing.y, facing.x) / (Math.PI / 4));
  return (((eighth - 2) % 8) + 8) % 8;
}

// how long a sheet that doesn't loop takes to play, in seconds (0 for a single picture)
function artLength(art) {
  return art && art.frames > 1 ? art.frames / art.fps : 0;
}

// a world position rounded onto the art grid (ART_SCALE px, config.js), which the tiles and the light
// map's pixels (lighting.js) are on. carried objects (cars) are drawn here, or on an odd px their art
// pixels straddle two light pixels and their glowing paint shows half pixels. characters aren't, so
// they move a px at a time: the light map lines their light up with them instead (Lighting.things())
function onArtGrid(v) {
  return Math.round(v / ART_SCALE) * ART_SCALE;
}

// draws a picture at x, y. gives back false if there's no picture or it failed, so the caller can draw
// its shape instead (one that's still loading counts as drawn, so shapes don't flash up first).
//   anchor  where x, y is on the picture: 'bottom' (bottom middle), 'centre', 'start' (left middle) or
//           'end' (right middle, an arrow's tip)
//   time    seconds into its animation
//   facing  { x, y } for the row (artRow())
//   angle   radians to turn it by, round x, y
//   squash  { cols, rows } art px wider and shorter it is (squashedFrame()), or null. it's never scaled, so
//           its px are all the same size. for things standing on their bottom middle, not turned by angle, but
//           it can have a turn (0 to FRAME_TURNS) round the spot `middle` art px up from there (turnedFrame())
//   flipY   drawn upside down, for backhand swings
//   frame   this frame instead of time's (a turning object's, objectTurn() in lightkinds.js)
function drawArt(art, x, y, { anchor = 'bottom', time = 0, facing = null, angle = 0, squash = null, flipY = false, frame = null } = {}) {
  if (!art?.img) return false;
  if (!artLoaded(art)) return true;
  const { w: fw, h: fh } = frameSize(art);
  const w = fw * art.scale;
  const h = fh * art.scale;
  const left = anchor === 'start' ? 0 : anchor === 'end' ? -w : -w / 2;
  const top = anchor === 'bottom' ? -h : -h / 2;
  const flipX = art.mirror && art.directions === 1 && facing?.x < 0;
  if (squash?.cols || squash?.rows || squash?.turn) return drawSquashed(art, x, y, artRow(art, facing), frame ?? artFrame(art, time), squash, flipX);
  const fx = (frame ?? artFrame(art, time)) * fw;
  const fy = artRow(art, facing) * fh;
  // turned: round x, y, which can't line up with the real px anyway
  if (angle) {
    push();
    translate(Math.round(x), Math.round(y));
    rotate(angle);
    if (flipX || flipY) scale(flipX ? -1 : 1, flipY ? -1 : 1);
    image(art.img, Math.round(left), Math.round(top), Math.round(w), Math.round(h), fx, fy, fw, fh);
    pop();
    return true;
  }
  // the box it covers in whole game px (p5's image() takes a size of 0 as the picture's own), with
  // its edges on whole real px (snapBox()). a game px is 1.5 real px when the canvas is drawn at 1.5
  // (fitResolution() in sketch.js), and half a real px off splits art px unevenly
  const dw = Math.round(w) || art.img.width;
  const dh = Math.round(h) || art.img.height;
  const flipLeft = flipX ? -Math.round(left) - dw : Math.round(left);
  const flipTop = flipY ? -Math.round(top) - dh : Math.round(top);
  const box = snapBox(Math.round(x) + flipLeft, Math.round(y) + flipTop, dw, dh);
  // not flipped (most things, every frame), straight onto the canvas: p5's push(), translate() and
  // image() cost more than the drawing. tinted or erasing (the editor's ghosts) goes through p5, which
  // does those
  const r = typeof p5 !== 'undefined' ? p5.instance?._renderer : null;
  if (!flipX && !flipY && r && !r._tint && !r._isErasing && r._imageMode === CORNER && art.img.canvas) {
    const canvas = art.img.canvas;
    const s = canvas.width / art.img.width;
    drawingContext.drawImage(canvas, s * fx, s * fy, s * fw, s * fh, box.x, box.y, box.w, box.h);
    return true;
  }
  push();
  translate(box.x + (flipX ? box.w : 0), box.y + (flipY ? box.h : 0));
  if (flipX || flipY) scale(flipX ? -1 : 1, flipY ? -1 : 1);
  image(art.img, 0, 0, box.w, box.h, fx, fy, fw, fh);
  pop();
  return true;
}

// drawArt() `zoom` times as big, its anchor still at x, y (the art guide, the crosshair's size setting)
function drawArtZoomed(art, x, y, zoom, options) {
  push();
  translate(x, y);
  scale(zoom);
  const drawn = drawArt(art, 0, 0, options);
  pop();
  return drawn;
}

// a number for a picture, always the same one, to tell which it is in the name something's kept under
const PICTURE_IDS = new WeakMap();
let picturesNamed = 0;

function pictureId(img) {
  if (!PICTURE_IDS.has(img)) PICTURE_IDS.set(img, ++picturesNamed);
  return PICTURE_IDS.get(img);
}

// ---------- squashing ----------
//
// a hit squashes whoever it lands on (Character.bodyShape()). scaling them would make some of their px bigger than
// others, so it's done how you'd draw it: whole rows of px come out and whole columns go in, where the picture's
// plainest, so faces and outlines aren't cut into. the squimble's roll does the same with rows picked by hand (cuts in
// looks.js)

// squashed frames by p5 image, each a map from "row frame cols rows flipped" to a canvas
let squashedPictures = new WeakMap();

// a frame with its bottom middle at x, y, squashed, then turned. canvases are kept, there are only a few steps of each frame
function drawSquashed(art, x, y, row, frame, { cols, rows, turn = 0, middle = 0 }, flipX) {
  if (!squashedPictures.has(art.img)) squashedPictures.set(art.img, new Map());
  const canvas = cached(squashedPictures.get(art.img), `${row} ${frame} ${cols} ${rows} ${flipX} ${turn} ${middle}`, () => { // looks.js
    const { w, h } = frameSize(art);
    const { px, w: wide } = partPx(art.img);
    const colour = (i, j) => px[(row * h + j) * wide + frame * w + i];
    const { xs, ys } = squashedFrame(colour, w, h, cols, rows);
    if (flipX) xs.reverse();
    const out = new Uint32Array(xs.length * ys.length);
    ys.forEach((j, to) => xs.forEach((i, at) => { out[to * xs.length + at] = colour(i, j); }));
    if (turn) return turnedFrame(out, xs.length, ys.length, middle, turn);
    return poseCanvas(out, xs.length, ys.length); // poses.js
  });
  const w = canvas.width * art.scale;
  const h = canvas.height * art.scale;
  const up = turn ? h / 2 + middle * art.scale : h;
  const box = snapBox(Math.round(x) + Math.round(-w / 2), Math.round(y) + Math.round(-up), w, h);
  drawingContext.drawImage(canvas, box.x, box.y, box.w, box.h);
  return true;
}

// how many ways round a frame can be turned
const FRAME_TURNS = 16;

// w x h px turned clockwise round the spot `middle` px up from their bottom middle, on a canvas with that in its middle.
// drawn again on the grid at each turn, every px whatever most of it lands on, like a swung weapon (turnedPicture() in
// swings.js)
function turnedFrame(px, w, h, middle, turn) {
  const a = (turn / FRAME_TURNS) * TWO_PI;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const reach = Math.ceil(Math.hypot(w / 2, Math.max(middle, h - middle)));
  // odd if w is, so it's still on the same grid
  const wide = reach * 2 + (w % 2);
  const out = new Uint32Array(wide * reach * 2);
  const votes = new Map();
  for (let i = 0; i < out.length; i++) {
    votes.clear();
    let most = 0;
    for (let k = 0; k < 9; k++) {
      const x = (i % wide) + ((k % 3) + 0.5) / 3 - wide / 2;
      const y = Math.floor(i / wide) + (Math.floor(k / 3) + 0.5) / 3 - reach;
      const col = Math.floor(w / 2 + x * cos + y * sin);
      const row = Math.floor(h - middle + y * cos - x * sin);
      const colour = col >= 0 && col < w && row >= 0 && row < h ? px[row * w + col] : 0;
      const count = (votes.get(colour) ?? 0) + 1;
      votes.set(colour, count);
      if (count > most) [most, out[i]] = [count, colour];
    }
  }
  return poseCanvas(out, wide, reach * 2);
}

// which column and row of a w x h frame each column and row of it squashed is: { xs, ys }. cols go in and rows come
// out, or the other way round below 0. colour(x, y) is 0 where there's nothing. columns go in pairs, one each side of
// the middle, so it stays where it is
function squashedFrame(colour, w, h, cols, rows) {
  const side = Math.round(cols / 2);
  const half = Math.floor(w / 2);
  const across = (from, to) => resized(from, to, side, h, colour);
  const ys = resized(0, h, -rows, w, (y, x) => colour(x, y));
  return { xs: [...across(0, half), ...(w % 2 ? [half] : []), ...across(w - half, w)], ys };
}

// the lines from `from` up to `to`, each n px long, with `more` of them doubled, or taken out below 0: whichever
// changes the picture least (lineCosts()), one at a time, so it doesn't jump about as it eases off
function resized(from, to, more, n, colour) {
  const lines = Array.from({ length: to - from }, (_, i) => from + i);
  const doubled = new Set();
  for (let left = Math.abs(more); left > 0; left--) {
    const costs = lineCosts(lines, n, colour).map((cost, i) => (doubled.has(lines[i]) ? Infinity : cost));
    const least = Math.min(...costs);
    if (least === Infinity) break;
    const best = costs.indexOf(least);
    if (more > 0) doubled.add(lines[best]);
    lines.splice(best, 1, ...(more > 0 ? [lines[best], lines[best]] : []));
  }
  return lines;
}

// how much it'd show if each line was doubled or gone: a lot where its px are part of something thin across the lines, next
// to nothing in the middle of something long, and most in a spot with the same colour both sides, like an eye.
// Infinity for an empty line, as that does nothing
function lineCosts(lines, n, colour) {
  const costs = lines.map(() => Infinity);
  for (let k = 0; k < n; k++) {
    let before = null;
    for (let from = 0, to; from < lines.length; from = to) {
      const own = colour(lines[from], k);
      to = from + 1;
      while (to < lines.length && colour(lines[to], k) === own) to++;
      const spot = from > 0 && to < lines.length && colour(lines[to], k) === before;
      before = own;
      if (!own) continue;
      const cost = (spot ? 4 : 1) / (to - from) ** 2;
      for (let i = from; i < to; i++) costs[i] = costs[i] === Infinity ? cost : costs[i] + cost;
    }
  }
  return costs;
}

// x, y, w, h with its edges moved to the nearest whole real px of what's being drawn into, through
// the canvas's own transform (the camera, its zoom and pixelDensity() are all in it). left as it is
// when that's turned, or there's no canvas (the tests)
function snapBox(x, y, w, h) {
  const m = typeof drawingContext === 'undefined' ? null : drawingContext.getTransform?.();
  if (!m || m.b || m.c) return { x, y, w, h };
  const sx = (v) => (Math.round(v * m.a + m.e) - m.e) / m.a;
  const sy = (v) => (Math.round(v * m.d + m.f) - m.f) / m.d;
  const left = sx(x);
  const top = sy(y);
  return { x: left, y: top, w: sx(x + w) - left, h: sy(y + h) - top };
}

// the first frame (facing down) as its own p5 image, for things that show a still: icons, the editor's
// palette, particles cut from a picture. the whole picture for a single one. null until it's loaded
function artStill(art) {
  if (!artLoaded(art)) return art?.img ?? null;
  if (art.frames === 1 && art.directions === 1) return art.img;
  if (!art.still) {
    const { w, h } = frameSize(art);
    art.still = art.img.get(0, 0, w, h);
  }
  return art.still;
}

// a picture stretched over a box (ui: slots, panels, buttons), keeping its edge px round the outside
// their own size (times its scale) so the corners don't stretch. gives back false if there's no
// picture, like drawArt()
function drawArtBox(art, x, y, w, h, time = 0) {
  if (!art?.img) return false;
  if (!artLoaded(art)) return true;
  const { w: fw, h: fh } = frameSize(art);
  const sx = artFrame(art, time) * fw;
  const e = Math.min(art.edge, fw / 2, fh / 2);
  if (e <= 0) {
    image(art.img, x, y, w, h, sx, 0, fw, fh);
    return true;
  }
  // the edge in game px, never more than half the box
  const d = Math.min(e * art.scale, w / 2, h / 2);
  const xs = [x, x + d, x + w - d, x + w];
  const ys = [y, y + d, y + h - d, y + h];
  const us = [sx, sx + e, sx + fw - e, sx + fw];
  const vs = [0, e, fh - e, fh];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      const dw = xs[i + 1] - xs[i];
      const dh = ys[j + 1] - ys[j];
      if (dw > 0 && dh > 0) image(art.img, xs[i], ys[j], dw, dh, us[i], vs[j], us[i + 1] - us[i], vs[j + 1] - vs[j]);
    }
  }
  return true;
}

// a UI_ART picture (config.js) by name, like uiArt('slot'), or null. wearIcons are uiArt('wearIcons', 'head')
function uiArt(name, part) {
  const setting = part === undefined ? UI_ART[name] : UI_ART[name]?.[part];
  return getArt(setting, 'ui', part === undefined ? name : `${name}.${part}`);
}

// starts loading every UI_ART and button style picture, from setup() (sketch.js), which waits for them
function loadUiArt() {
  for (const [name, setting] of Object.entries(UI_ART)) {
    if (setting && typeof setting === 'object' && !('image' in setting)) {
      for (const part of Object.keys(setting)) uiArt(name, part);
    } else {
      uiArt(name);
    }
  }
  for (const [name, style] of Object.entries(BUTTON_STYLES)) {
    for (const key of ['art', 'hoverArt', 'pressedArt']) getArt(style[key], 'button style', `${name} ${key}`);
  }
}
