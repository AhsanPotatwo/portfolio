// plants you can walk through: grass, flowers, ferns and shrubs. they're objects (objects.js) with a
// "plant" setting instead of a picture, so they're placed, painted, erased and saved like any other.
//
// a plant is drawn from stems (a blade of grass, a flower, a frond, a clump of a shrub's leaves), and
// every stem is a springy thing of its own: how far its tip leans over the floor each way (bx, by) and
// how fast that's changing. everything that happens to it just pushes on that:
//   wind      gusts roll across the map (windAt()), and grass they've caught shows its paler side, so
//             you can see them go. stronger in bad weather, hardly any indoors
//   people    walking through parts it round their legs, and it stays pressed down behind them for a
//             bit, getting back up slowly
//   swings    cut what the blade goes through as it gets there (a spear only what's at its point) and
//             blow about what's just past it. the cut tops fly off, and it grows back
//   shots     drag what they fly past along with them. a bullet low enough clips the tips, a laser
//             singes them, paint sticks to them, and water knocks them down but makes them grow
//   fire      dry ones (fuel in objects.js, like wheat) catch off anything burning on them and burn from the
//             top down into the map's fire (fire.js), lighting the ground under them. green ones don't
//             catch, and only burn when the ground they're on does (planks, or wheat on the same tile)
//
// ---------- how they're drawn ----------
// a px at a time on the art's grid, into one picture a frame for all the ones on screen. they're cut
// into bands going down the screen, at the feet of everyone and everything standing in them
// (cutsIn()), and each band is sorted in with the characters (things()), so you stand in a patch with
// some of it behind you and some over your legs.
//
// the drawing's done on another of the computer's cores when it has one spare: this file runs there too, as a
// worker (PlantWorker, and the end of the file), and is sent the stems and sends a picture back. it shows a
// frame later than it would have. without one, it's drawn here a bit at a time (drawFloor())
//
// ============================== how to make a plant ==============================
//
// an object file (objects.js) with "standing": true and the "plant" settings that are different from
// PLANT_DEFAULTS. objects/tall-grass.json is one. sizes are in art px (a tile is 16)

const PLANT_DEFAULTS = {
  // how its stems are laid out: "blades" (tufts all over the tile), "flowers" (a few thin ones), "fern"
  // (fronds fanning out from the middle) or "shrub" (clumps of leaves in a dome)
  grows: 'blades',
  // true for dead ones, that no birds, butterflies or crickets come to (critters.js)
  dead: false,
  // how many tufts and blades in each (or flowers, one to a tuft), and the shortest and tallest they are
  count: 6,
  tuft: 1,
  height: [9, 14],
  // px wide at the foot. they're always 1 at the tip
  thick: 2,
  // how stiff it is. 2 swings twice as fast and bends half as far in the wind
  stiff: 1,
  // dark at the foot to light at the tip
  colours: ['#3d6b2a', '#4c8234', '#5e9a40', '#82bf5f'],
  // what's on the end of each stem, picked between (PLANT_HEADS below), and their colours: a list of
  // four (light, main, shade, middle) for each colour they come in. a head with none uses colours. null in
  // heads is a bare one, so only some have it
  heads: null,
  headColours: null,
  // hits it takes to cut a stem, and seconds before a cut one starts growing back. 0 can't be cut
  tough: 1,
  regrow: 25,
  // particle effects (particles.js), in the colour of what they came off: bits of cut stem, what comes
  // off its head, and what blows off it when it's knocked (once, till it's grown again), or null
  cutParticles: 'cut-grass',
  headParticles: null,
  puffParticles: null,
  // the sound of walking through it and of cutting it, or null
  rustle: null,
  cutSound: 'grass-cut',
};

// the object box's Plant tab (objecteditor.js), a line each like LIGHT_SETTINGS: from reads its value off a
// plant's settings, and into puts it back
const plantSetting = (key, line) => ({ ...line, key, from: (P) => P[key], into: (P, value) => { P[key] = value; } });
const plantListSetting = (key, i, line) => ({ ...line, key: `${key}${i}`, from: (P) => P[key][i], into: (P, value) => { P[key] = P[key].map((v, k) => (k === i ? value : v)); } });
const PLANT_SETTINGS = [
  plantListSetting('height', 0, { label: 'Shortest', normal: 9, min: 2, max: 30, unit: 'px', tip: 'The shortest its stems are, in picture px (a tile is 16)' }),
  plantListSetting('height', 1, { label: 'Tallest', normal: 14, min: 2, max: 30, unit: 'px', tip: 'The tallest its stems are. A squimble is about 32. This alone sizes a fern or a shrub' }),
  plantSetting('count', { label: 'How many', normal: 6, min: 1, max: 20, tip: 'Tufts of grass or flowers on a tile. A fern or a shrub always has the same' }),
  plantSetting('tuft', { label: 'Blades each', normal: 1, min: 1, max: 7, tip: 'Blades of grass fanning out of each tuft' }),
  plantSetting('stiff', { label: 'Stiffness', normal: 1, min: 0.3, max: 4, step: 0.1, unit: ' x', tip: 'Stiffer ones bend less in the wind and spring back quicker' }),
  plantSetting('tough', { label: 'Toughness', normal: 1, min: 0, max: 10, unit: ' hits', tip: "Hits to cut through a stem. 0 can't be cut" }),
  plantSetting('regrow', { label: 'Grows back', normal: 25, min: 1, max: 300, unit: 's', tip: 'How long after being cut it starts growing again' }),
  ...['Foot', 'Dark', 'Light', 'Tips'].map((label, i) => plantListSetting('colours', i, { label, normal: '#5e9a40', colour: true, tip: "Its stems' colours, dark at the foot to light at the tip" })),
];

// what can be on the end of a stem, a picture px at a time: 1 to 4 are its colours (headColours, or the
// plant's own colours, darkest first), '.' is nothing. its bottom middle goes on the stem's tip. ears go
// down the stem instead, every other px either side, over this much of it
const PLANT_HEADS = {
  daisy: { rows: ['.111.', '14441', '12421', '.222.', '..3..'] },
  poppy: { rows: ['.111.', '12221', '22422', '.333.'] },
  dandelion: { rows: ['.11.', '1221', '.33.'] },
  clock: { rows: ['.111.', '11211', '12321', '.121.'] },
  cattail: { rows: ['.4.', '.12', '.12', '.12', '.13', '.4.'] },
  ear: { along: 0.42 },
  spike: { along: 0.5 },
  clump: { rows: ['..444...', '.443443.', '43334333', '33333332', '.3323322', '..22.22.'] },
  leaves: { rows: ['.44..44.', '44434433', '33343332', '23332322', '.22.222.'] },
  sprig: { rows: ['..44..', '.4433.', '433332', '.3322.', '..2...'] },
};

const PLANTS = {
  // the least art px down the screen a band of them is, so a crowd doesn't cut them into slivers
  band: 4,
  // times a second they're moved by the wind and drawn again, and drawn with lots of them (tiles) on screen.
  // the frames between put the same picture down, so a faster screen doesn't cost more
  steps: 30,
  draws: 60,
  lots: 220,
  drawsLots: 30,
  // how tall the floor looks next to how wide, for stems leaning up and down the screen
  flat: 0.6,
  // a stem's springiness: how fast one 1 art px tall would swing (taller is slower, by the square root,
  // like a real one), and how quickly it stops. held is how much stiffer it is with someone's legs
  // against it, which is what makes it keep up with them
  swing: 36,
  settle: 4.5,
  held: 5,
  // the furthest over it goes (1 is flat on the floor)
  most: 0.96,
  // the wind: art px a second gusts go along, how big they are across and down (smaller is bigger), how
  // far they lean a stem, the lean it has between them, how much each stem flutters by itself and how
  // fast (radians a second), and how strong one is before the paler side shows
  gustSpeed: 46,
  gustAcross: 0.0105,
  gustDown: 0.017,
  gust: 0.3,
  breeze: 0.05,
  flutter: 0.16,
  flutters: 3.6,
  pale: 0.5,
  // trees: how fast they rock (radians a second), how solid one you're behind is, and px in from its edge
  // it takes to get there
  rock: 1.9,
  // how many leans a sheet of them has (bunting). trees: times a second each is blown about (as often
  // as the screen while it's shaking), how far a gust leans one's top and how far leaves are blown about on it (art
  // px), and how much of the way up it they start
  leans: 7,
  blows: 20,
  lean: 3.4,
  leaves: 1.3,
  leavesFrom: 0.28,
  // how far one hit or bumped into shakes (art px), how fast (radians a second), how quickly it settles, how many
  // leaves come off, and seconds before a bump shakes it again
  shake: 3,
  shakes: 17,
  settle: 3.2,
  shakenOff: 5,
  bumpEvery: 0.9,
  seeThrough: 0.3,
  seeThroughOver: 40,
  // the leaves only open up round you: px from your middle to where they're whole again, and how much of that is
  // all as open as it gets
  opening: 92,
  open: 0.45,
  // people: how far past their feet (art px) they part it, how much of their speed (px/s) drags it along
  // with them, how quickly stems are trodden down, how far over that is, and seconds they take to get back up
  part: 10,
  drag: 0.0035,
  treads: 14,
  trodden: 0.85,
  rise: 5,
  // how much darker trodden stems are, in colours
  hollow: 1.6,
  // px walked through it between rustles
  rustleEvery: 30,
  // swings: how far down from the middle of whoever's swinging to their feet the blade is, how far past
  // its reach it blows them about, how hard (a second), how tall the stubble is (art px) and how near
  // the line of a jab it has to be to be cut and to be knocked aside
  swingLow: 0.5,
  breath: 1.45,
  // and the same past a slam's impact
  slamBreath: 1.7,
  blow: 14,
  stubble: [2, 4],
  jabCuts: 2.5,
  jabParts: 9,
  // shots: how near their line they drag it, how hard, how far over it they still do (art px)
  shotNear: 7,
  shotPull: 16,
  shotOver: 14,
  // art px round where paint lands that it gets on stems, and water lands that it knocks them down
  paint: 7,
  splash: 7,
  // seconds a cut or burnt stem takes to grow back once it starts, and what water knocks off the wait
  grow: 6,
  watered: 0.5,
  // fire: seconds a stem burns, plus this for each px it's tall, and how hot it feeds the fire
  // (its chance a step of an ember too)
  burn: 0.5,
  embers: 0.008,
  burnTall: 0.05,
  heat: 0.7,
  char: ['#2b221e', '#3a302a', '#4d433c', '#5d5249'],
  // how solid the shade on the floor under it is (0 to 255), and the dark floor under thick grass, which
  // is any this tall (art px)
  // blades of grass take their light from this much of how high up they are: a field of it is the ground to what
  // stands in it, and as high as it is, someone's shadow was hardly longer than their feet
  sunk: 0.5,
  shade: 38,
  floor: 190,
  thickFrom: 8,
};

// a shrub's clumps, [across, down, up] art px from the back left of its tile: where each one's foot is
// and how high it sits. back to front, the same either side
const SHRUB_CLUMPS = [
  [8, 4, 12], [4, 5, 10], [12, 5, 10], [8, 6, 9],
  [1, 7, 7], [15, 7, 7], [5, 8, 8], [11, 8, 8],
  [8, 9, 6], [2, 10, 6], [14, 10, 6], [5, 11, 5], [11, 11, 5],
  [1, 12, 3], [15, 12, 3], [8, 13, 4], [4, 13, 1], [12, 13, 1], [8, 14, 1],
];

// a fern's fronds, [lean across, lean down, length, tone]: back ones first and darker, the same either side
const FERN_FRONDS = [
  [-0.32, -0.45, 14, -0.4], [0.32, -0.45, 14, -0.4],
  [-0.72, -0.2, 17, 0.3], [0.72, -0.2, 17, 0.3],
  [-0.9, 0.2, 14, 0.7], [0.9, 0.2, 14, 0.7],
  [-0.5, 0.6, 12, 1.3], [0.5, 0.6, 12, 1.3],
];

// each head's px as [across, down, its number - 1] in a row, wide and high, and which each is by its place
// in PLANT_HEADS (a stem's headAt)
const HEAD_NAMES = Object.keys(PLANT_HEADS);
const HEAD_SHAPES = HEAD_NAMES.map((name) => {
  const { along = 0, rows = [] } = PLANT_HEADS[name];
  const dots = rows.flatMap((row, y) => [...row].flatMap((d, x) => (d === '.' ? [] : [x, y, d - 1])));
  return { along, dots: Int8Array.from(dots), wide: rows[0]?.length ?? 0, high: rows.length };
});

// a stem's numbers, in the order they're in its bed's one array (numbers, STEM_SIZE for each stem). there
// are thousands of stems, all moved and drawn many times a second, and going through one array is several
// times quicker than going round thousands of objects. everything else uses them as a stem's own
// (stem.bx), which reads and writes that array (Stem)
const STEM_NUMBERS = [
  // its foot (art px) and height
  'x', 'y', 'h',
  // how far it leans by itself, how far it leans now and how fast that's changing, and how much it's been
  // trodden over (0 to 1) and which way
  'nx', 'ny', 'bx', 'by', 'vx', 'vy', 'trod', 'lx', 'ly',
  // how much of it's there, how strong the wind on it is, its own flutter, burning seconds left and whether it's burnt
  'len', 'pale', 'seed', 'fire', 'burnt',
  // its tone, how dark its foot is and how much lighter its tip, its tip singed, paint (0 for none), its head
  // (HEAD_NAMES, -1 for none), its colour, and if it's lost it
  'tone', 'foot', 'tip', 'singed', 'paint', 'headAt', 'headColour', 'bare',
  // seconds till it grows, hits it's taken, when it can shed anything again and how long it burns for
  'wait', 'hits', 'hushed', 'burnsFor',
];
const STEM_SIZE = STEM_NUMBERS.length;
const [
  STEM_X, STEM_Y, STEM_H, STEM_NX, STEM_NY, STEM_BX, STEM_BY, STEM_VX, STEM_VY, STEM_TROD, STEM_LX, STEM_LY,
  STEM_LEN, STEM_PALE, STEM_SEED, STEM_FIRE, STEM_BURNT, STEM_TONE, STEM_FOOT, STEM_TIP, STEM_SINGED, STEM_PAINT, STEM_HEAD, STEM_HEAD_COLOUR, STEM_BARE,
] = STEM_NUMBERS.keys();

class Stem {
  constructor(numbers, at, start) {
    this.numbers = numbers;
    this.at = at;
    // the last swing at it, and what set it alight
    this.swing = null;
    this.effect = null;
    Object.assign(this, start);
  }

  get head() {
    return HEAD_NAMES[this.headAt] ?? null;
  }
}
for (const [i, name] of STEM_NUMBERS.entries()) {
  const yesNo = ['burnt', 'singed', 'bare'].includes(name);
  Object.defineProperty(Stem.prototype, name, {
    get() { return yesNo ? this.numbers[this.at + i] === 1 : this.numbers[this.at + i]; },
    set(v) { this.numbers[this.at + i] = v; },
  });
}

// nobody's near most beds, and a step or a redraw a hair early still counts, so a 60 hz screen's frames
// (never exactly 1/60 s) don't miss every other one
const NOBODY = [];
const PLANT_SLACK = 0.004;

// the w x h px at x0 along a sheet of px (from, wide px across) into to, blown about by sway (Plants.swayOf()): each
// px is the one that far over, whole px only. it's every px of every tree on screen many times a second, so it's kept plain
let BLOWN = [];
function blowPx(from, wide, x0, w, h, sway, to) {
  const { time: t, phase, much } = sway;
  const size = PLANTS.leaves * much;
  // two waves across the leaves and one up and down them. sin(a + b) from tables by column
  if (!(BLOWN[0]?.length >= w)) BLOWN = Array.from({ length: 6 }, () => new Float32Array(w));
  const [as, ac, bs, bc, cs, cc] = BLOWN;
  for (let x = 0; x < w; x++) {
    const across = x - w / 2;
    const a = across * 0.17 - t * 2.9 + phase;
    const b = across * 0.39 + t * 4.1 + phase;
    const c = across * 0.14 + t * 2.3 + phase;
    as[x] = Math.sin(a) * size;
    ac[x] = Math.cos(a) * size;
    bs[x] = Math.sin(b) * size * 0.45;
    bc[x] = Math.cos(b) * size * 0.45;
    cs[x] = Math.sin(c) * size * 0.8;
    cc[x] = Math.cos(c) * size * 0.8;
  }
  to.fill(0);
  for (let y = 0; y < h; y++) {
    const z = h - y - 0.5;
    const over = Plants.leanAt(sway, z / h);
    const row = y * w;
    const k = Math.max(0, Math.min(1, (z / h - PLANTS.leavesFrom) / 0.22));
    if (k === 0) {
      // the trunk only leans
      const by = Math.round(over);
      const start = y * wide + x0;
      for (let x = Math.max(0, by), end = Math.min(w, w + by); x < end; x++) to[row + x] = from[start + x - by];
      continue;
    }
    const [as1, ac1] = [Math.cos(z * 0.1) * k, Math.sin(z * 0.1) * k];
    const [bs1, bc1] = [Math.cos(z * 0.31) * k, -Math.sin(z * 0.31) * k];
    const [cs1, cc1] = [Math.cos(z * 0.19) * k, -Math.sin(z * 0.19) * k];
    // (| 0 rounds towards 0, so they're kept above it)
    const left = 64.5 - over;
    const top = y + 64.5;
    // two px at a time, and not the empty ones either side
    let x = 0;
    let end = w;
    const from0 = y * wide + x0;
    const spare = PLANTS.leaves * 3;
    while (x < w && !from[from0 + x]) x++;
    while (end > x && !from[from0 + end - 1]) end--;
    x = Math.max(0, Math.floor(x + over - spare));
    end = Math.min(w - 1, Math.ceil(end + over + spare));
    for (; x < end; x += 2) {
      const sx = ((x + left - as[x] * as1 - ac[x] * ac1 - bs[x] * bs1 - bc[x] * bc1) | 0) - 64;
      if (sx < 0 || sx > w - 2) continue;
      const sy = ((top - cs[x] * cs1 - cc[x] * cc1) | 0) - 64;
      if (sy < 0 || sy >= h) continue;
      const at = sy * wide + x0 + sx;
      to[row + x] = from[at];
      to[row + x + 1] = from[at + 1];
    }
  }
}

const Plants = {
  // seconds they've been going, while the game does
  clock: 0,
  // each placed plant's stems, by its object (makeBed()), and the ones on screen this frame
  beds: new WeakMap(),
  shown: [],
  // the map's plants, back to front, and which sides of each have more of it (makeBed()): { map, objects,
  // length, plants, beside }
  index: null,
  // where everything that pushes them was last frame: characters { x, y, walked }, shots { x, y, h }
  was: new WeakMap(),
  wasEditing: false,
  // the picture that's showing, and the canvas it's on when it was drawn here (showPicture())
  picture: null,
  canvas: null,
  // how far up its plant each of its px is, for the light on it (lightplants.js), a byte each: 0 for none, 1 and up
  // for art px over its stem's foot, and SHRUB_UP and up over the front of a shrub's tile. glcanvas.js draws from it
  ups: { width: 0, height: 0, bytes: null, alpha: true, stamp: 0, from: 0, to: 0 },
  spareUps: null,
  bands: [],
  // the shade's part of it, when it was last drawn (clock) and the view it was drawn for
  floor: null,
  drawnAt: -1,
  drawnFor: null,
  // the next one while it's being drawn, a bit each frame (startPicture()), or null
  next: null,

  // every frame the game runs, the editor too (sketch.js), after the characters, arrows and fire
  update(dt, map, view) {
    this.clock += dt;
    // the editor shows the design, so everything's grown back
    if (Editor.active !== this.wasEditing) this.beds = new WeakMap();
    this.wasEditing = Editor.active;
    this.find(map, view);
    if (!this.shown.length) return;
    const wind = this.windOn(map);
    const people = [player, ...enemies, ...npcs].map((c) => this.walker(c, dt)); // sketch.js
    // a busy place has most of its people off the screen
    const about = people.filter((p) => (p.x + p.r) * ART_SCALE > view.left - TILE && (p.x - p.r) * ART_SCALE < view.right + TILE && (p.y + p.r) * ART_SCALE > view.top - TILE && (p.y - p.r) * ART_SCALE < view.bottom + TILE * 2);
    for (const bed of this.shown) {
      let near = NOBODY;
      for (const p of about) {
        if (p.x + p.r > bed.x0 && p.x - p.r < bed.x1 && p.y + p.r > bed.y0 && p.y - p.r < bed.y1) near = near === NOBODY ? [p] : [...near, p];
      }
      // only the wind on it: a few times a second will do, each at its own turn so they're not all in the
      // same frame
      bed.owed = Math.min(MAX_DT, bed.owed + dt);
      const tick = Math.floor((this.clock + PLANT_SLACK) * PLANTS.steps + bed.turn);
      if (near === NOBODY && tick === bed.tick) continue;
      bed.tick = tick;
      this.moveBed(bed, bed.owed, wind, near);
      bed.owed = 0;
    }
    for (const p of people) {
      this.rustle(p, map);
      if (p.c.swing) this.swung(p.c, map);
    }
    for (const a of arrows) this.shot(a); // sketch.js
    this.hitTrees(people, map);
    this.burn(dt, map);
  },

  // ---------- which ones are on screen ----------

  // puts the plants on screen in shown, back to front, making their stems the first time. which kinds
  // are side by side matters (makeBed()), so a patch that's been added to is made again
  find(map, view) {
    const list = map.objects;
    if (this.index?.map !== map || this.index.objects !== list || this.index.length !== list.length || this.index.changes !== Editor.changes) {
      const plants = list.filter((obj) => OBJECT_TYPES[obj.type].plant).sort((a, b) => a.row - b.row || a.col - b.col);
      const kinds = new Map();
      for (const obj of plants) {
        if (!kinds.has(obj.type)) kinds.set(obj.type, new Set());
        kinds.get(obj.type).add(obj.row * 4096 + obj.col);
      }
      const beside = plants.map(({ type, col, row }) => [[0, -1], [1, 0], [0, 1], [-1, 0]].reduce((sides, [dx, dy], i) => sides | (kinds.get(type).has((row + dy) * 4096 + col + dx) ? 1 << i : 0), 0));
      // what you've just planted shows straight away
      if (this.index?.map !== map || Editor.active) this.drawnAt = -1;
      this.index = { map, changes: Editor.changes, objects: list, length: list.length, plants, beside };
    }
    this.shown = [];
    const { plants } = this.index;
    for (let i = 0; i < plants.length; i++) {
      const obj = plants[i];
      const x = obj.col * TILE;
      const y = obj.row * TILE;
      if (y > view.bottom + TILE * 2) break;
      if (x > view.right + TILE || x < view.left - TILE * 2 || y < view.top - TILE * 2) continue;
      const type = OBJECT_TYPES[obj.type];
      const beside = this.index.beside[i];
      let bed = this.beds.get(obj);
      if (!bed || bed.type !== type || bed.beside !== beside || bed.col !== obj.col || bed.row !== obj.row) {
        bed = this.makeBed(type, obj.col, obj.row, beside);
        this.beds.set(obj, bed);
      }
      this.shown.push(bed);
    }
  },

  // a plant's stems on its tile: { type, plant, col, row, beside, stems (back to front), numbers (theirs, STEM_NUMBERS), tall (its
  // tallest, with its head), x0, y0, x1, y1 (art px round their feet), seen }. always the same for the
  // same tile. beside is which sides have more of it (1 up, 2 right, 4 down, 8 left): blades get shorter
  // and thin out towards a side that hasn't, so a patch is a soft shape instead of a row of squares
  makeBed(type, col, row, beside) {
    const P = type.plant;
    const n = TILE / ART_SCALE;
    const left = col * n;
    const top = row * n;
    const roll = (i, k) => surfaceHash(col * 1024 + i, row, 300 + k); // surface.js
    // what each starts as, if it isn't 0 (STEM_NUMBERS)
    const stems = [];
    const colours = P.headColours ?? [null];
    const add = (i, x, y, h, more = {}) => {
      const head = P.heads?.[Math.floor(roll(i, 5) * P.heads.length)] ?? null;
      stems.push({
        x: Math.round(left + x), y: Math.round(top + y), h, len: 1,
        seed: Math.floor(roll(i, 6) * 1000), headAt: head ? HEAD_NAMES.indexOf(head) : -1, headColour: Math.floor(roll(i, 7) * colours.length),
        ...more,
      });
    };
    const [low, high] = P.height;
    if (P.grows === 'shrub') {
      const tall = high / 14;
      SHRUB_CLUMPS.forEach(([x, y, up], i) => add(i, x, y, Math.max(1, Math.round(up * tall)), { tone: up > 6 ? 0.2 : up > 3 ? -0.2 : -0.8 }));
    } else if (P.grows === 'fern') {
      const k = high / 14;
      FERN_FRONDS.forEach(([nx, ny, length, tone], i) => add(i, 8 + nx * 2, 10 + ny * 3, Math.round(length * k), { nx, ny, bx: nx, by: ny, tone }));
    } else {
      // tufts spread evenly with a bit of wander: as square a grid of them as fits, every other row half
      // along
      const rows = Math.max(1, Math.round(Math.sqrt(P.count)));
      const across = P.count / rows;
      for (let i = 0; i < P.count; i++) {
        const r = Math.floor(i / across);
        const x = ((((i - r * across + (r % 2 ? 0.75 : 0.25)) / across) * n + (roll(i, 1) - 0.5) * (n / across) * 0.7) + n) % n;
        const y = ((r + 0.5 + (roll(i, 2) - 0.5) * 1.1) / rows) * n;
        // how far in from the edge of the patch it is, 0 at it to 1 half a tile in
        let edge = 1;
        for (const [side, d] of [[1, y], [2, n - x], [4, n - y], [8, x]]) if (!(beside & side)) edge *= Math.min(1, (d + 1) / (n * 0.5));
        if (P.grows === 'blades' && roll(i, 3) > 0.45 + edge) continue;
        // taller, darker and leaning one way or the other in drifts across the patch, not one by one
        const gx = left + x;
        const gy = top + y;
        const drift = fireNoise(gx * 0.09, gy * 0.11, 81); // fire.js
        const tone = (fireNoise(gx * 0.05, gy * 0.07, 82) - 0.5) * 1.6;
        const way = (fireNoise(gx * 0.06, gy * 0.08, 83) - 0.5) * 0.9;
        // a tuft's blades fan out from one spot, the middle ones tallest
        for (let k = 0; k < P.tuft; k++) {
          const fan = P.tuft > 1 ? (k / (P.tuft - 1)) * 2 - 1 : 0;
          const j = i * 16 + k;
          const h = (low + (high - low) * (drift * 0.7 + roll(j, 4) * 0.3)) * (1 - 0.35 * fan * fan) * (P.grows === 'blades' ? 0.6 + 0.4 * edge : 1);
          const lean = way + fan * 0.42 + (roll(j, 8) - 0.5) * 0.15;
          add(j, x + fan * (P.tuft - 1) * 0.8, y + (k % 2 ? 0 : 1), Math.max(2, Math.round(h)), { nx: lean, bx: lean, tone, foot: edge < 1 ? 0 : 0.6, tip: P.tuft > 1 && k === P.tuft >> 1 ? 0.8 : 0 });
        }
      }
    }
    stems.sort((a, b) => a.y - b.y || a.x - b.x);
    // room for a head on the end, or leaves
    const tall = Math.max(2, ...stems.map((s) => s.h)) + (P.grows === 'blades' ? 2 : 6);
    const numbers = new Float64Array(stems.length * STEM_SIZE);
    return { type, plant: P, col, row, beside, stems: stems.map((start, i) => new Stem(numbers, i * STEM_SIZE, start)), numbers, tall, x0: left, y0: top, x1: left + n, y1: top + n, colours: this.coloursOf(type), seen: this.clock, owed: 0, tick: -1, turn: roll(0, 9) };
  },

  // a kind's colours as px numbers, worked out once: { stem, floor (the dark
  // under thick ones), char, heads: [each colour's four] }. the
  // object box makes a new type when it changes one, so they're kept by type
  colourCache: new WeakMap(),
  coloursOf(type) {
    let c = this.colourCache.get(type);
    if (!c) {
      const P = type.plant;
      // in the map's colours (mapcolours.js)
      const px = (list) => Int32Array.from(list, (colour) => plantPx(MapColours.hex(colour)));
      const stem = px(P.colours);
      this.colourCache.set(type, c = { stem, floor: (stem[0] & 0xffffff) | (PLANTS.floor << 24), char: Int32Array.from(PLANTS.char, plantPx), heads: (P.headColours ?? [P.colours]).map(px) });
    }
    return c;
  },

  // the map's colours have changed (MapColours.wear()). on the same map what's growing comes up again in
  // the new ones. otherwise each map's plants keep the colours they grew in, and how they were left
  forgetColours(sameMap) {
    this.colourCache = new WeakMap();
    this.stills = new WeakMap();
    if (sameMap) this.beds = new WeakMap();
  },

  // ---------- what moves them ----------

  // how hard it's blowing on map, 1 is a nice day
  windOn(map) {
    if (!PLACES[placeOf(map)].weather) return 0.12; // worlds.js
    const world = worldOf(map);
    const weather = world.weather?.length ? world.weatherAmount / 100 : 0;
    return 1 + Math.min(1, weather) * 0.7;
  },

  // how strong the gust is at art px x, y now, 0 to 1: patches of noise going across the map
  windAt(x, y) {
    const n = fireNoise((x - this.clock * PLANTS.gustSpeed) * PLANTS.gustAcross, y * PLANTS.gustDown + this.clock * 0.05, 91) * 0.8 +
      fireNoise((x - this.clock * PLANTS.gustSpeed * 1.5) * PLANTS.gustAcross * 3, y * PLANTS.gustDown * 2, 92) * 0.2;
    const t = Math.max(0, Math.min(1, (n - 0.42) / 0.36));
    return t * t * (3 - 2 * t);
  },

  // ---------- trees ----------

  // trees that have been shaken lately: { at (the clock then), power (0 to 1) } by object
  shaken: new WeakMap(),

  // which frame of a sheet of leans (tree in objects.js) shows for one standing at world px x, y on map: over
  // with the gust that's on it, and rocking about that, more the harder it blows
  swayFrame(x, y, art, map) {
    const wind = this.windOn(map);
    const g = this.windAt(x / ART_SCALE, y / ART_SCALE);
    const rock = Math.sin(this.clock * PLANTS.rock + x * 0.013 + y * 0.007) * (0.35 + g);
    return Math.max(0, Math.min(art.frames - 1, Math.round(1 + (g * (art.frames - 3) + rock) * wind)));
  },

  // how tree obj on map is blown now: { tick (changes when it does), lean (art px its top's over by), whip (how far
  // its top trails behind that), phase, much (how hard its leaves are blown about, 0 to about 1) }. in the same gusts
  // as the grass. never all of them on the same frame
  sways: new WeakMap(),
  swayOf(obj, map) {
    const turn = (tileHash(obj.col, obj.row) % 97) / 97; // tiles.js
    const hit = this.shaken.get(obj);
    const since = hit ? this.clock - hit.at : 0;
    const often = hit && since < 1.5 ? PLANTS.draws : PLANTS.blows;
    const tick = Math.floor(this.clock * often * Graphics.now.plants + turn); // graphics.js
    const kept = this.sways.get(obj);
    if (kept?.tick === tick) return kept;
    const type = OBJECT_TYPES[obj.type];
    const x = ((obj.col + type.width / 2) * TILE) / ART_SCALE;
    const y = ((obj.row + type.height) * TILE) / ART_SCALE;
    const wind = this.windOn(map);
    const g = this.windAt(x, y);
    const phase = x * 0.026 + y * 0.014;
    const shake = hit ? Math.sin(since * PLANTS.shakes) * Math.exp(-since * PLANTS.settle) * hit.power * PLANTS.shake : 0;
    const sway = {
      tick,
      lean: (g * PLANTS.lean + Math.sin(this.clock * PLANTS.rock + phase) * (0.35 + g) * 0.8) * wind + shake,
      whip: 0.7 * (0.3 + g) * wind,
      phase,
      much: Math.min(1.4, (0.35 + 0.65 * g) * wind + (hit ? Math.exp(-since * PLANTS.settle) * hit.power : 0)),
      time: this.clock,
    };
    this.sways.set(obj, sway);
    return sway;
  },

  // art px a tree blown like that (swayOf()) is over by, this much of its height up (0 to 1): the trunk bends more
  // the further up, and the top comes along after it
  leanAt(sway, up) {
    return sway.lean * up * Math.sqrt(up) + Math.sin(sway.time * 2.7 + sway.phase - up * 2.2) * sway.whip * up;
  },

  // tree obj's picture (art) as it's blown now: art again, with only the one frame, its own px moved over by whole px.
  // the trunk leans (leanAt()) and its leaves ripple with waves going across them, like the
  // grass it's stood in. a sheet of leans (swayFrame()) stays as it is
  swayed(obj, art, map) {
    if (!artLoaded(art) || art.frames === PLANTS.leans) return art;
    const sway = this.swayOf(obj, map);
    let mine = this.blown.get(art);
    if (!mine) this.blown.set(art, (mine = new WeakMap()));
    let kept = mine.get(obj);
    const { w, h } = frameSize(art);
    if (!kept) {
      const canvas = document.createElement('canvas');
      Object.assign(canvas, { width: w, height: h, stamp: 0 });
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      const data = ctx.createImageData(w, h);
      kept = { ctx, data, to: new Uint32Array(data.data.buffer), art: { ...art, frames: 1, img: { canvas, width: w, height: h } } };
      mine.set(obj, kept);
    }
    const from = this.pxOf(art);
    if (kept.tick !== sway.tick || kept.from !== from) {
      blowPx(from, art.img.width, (tileHash(obj.col, obj.row) % art.frames) * w, w, h, sway, kept.to);
      kept.ctx.putImageData(kept.data, 0, 0);
      kept.art.img.canvas.stamp++; // (glcanvas.js)
      kept.tick = sway.tick;
      kept.from = from;
    }
    return kept.art;
  },
  blown: new WeakMap(),

  // all of a sheet's px, one number each, in the colours it's in (mapcolours.js)
  pxOf(art) {
    const stamp = art.img.canvas.stamp ?? 0;
    let kept = this.sheets.get(art);
    if (kept?.stamp !== stamp) {
      const { width, height } = art.img;
      const data = copyCanvas(MapColours.painted(art.img)).getContext('2d').getImageData(0, 0, width, height).data;
      this.sheets.set(art, (kept = { stamp, px: new Uint32Array(data.buffer) }));
    }
    return kept.px;
  },
  sheets: new WeakMap(),

  // something hit tree obj on map this hard (0 to 1): it rocks and settles, and drops some leaves. what hangs in
  // it (tree-lanterns, on the same tile) goes with it
  shake(obj, power, map) {
    for (const o of map.builtObjects()) if (o.col === obj.col && o.row === obj.row && OBJECT_TYPES[o.type].tree) this.shaken.set(o, { at: this.clock, power });
    const type = OBJECT_TYPES[obj.type];
    const x = (obj.col + type.width / 2) * TILE;
    const y = (obj.row + type.height) * TILE;
    playSound('grass-rustle', { x, y, map }, null, { volume: 0.35 + power * 0.5, rate: randomBetween(0.6, 0.75), doppler: 0 });
    if (type.particles) for (let i = Math.round(PLANTS.shakenOff * power); i > 0; i--) for (const effect of type.particles) Particles.burst(effect, x, y + type.particleY);
  },

  // character c walked or rolled into tree obj's trunk. only a run or a roll shakes it, and not again and again
  // while they push on it
  bump(obj, c, map) {
    const hit = this.shaken.get(obj);
    const last = hit?.pushed ?? -Infinity;
    if (hit) hit.pushed = this.clock;
    if (this.clock - last < PLANTS.bumpEvery || (hit && this.clock - hit.at < PLANTS.bumpEvery)) return;
    this.shake(obj, c.roll ? 1 : 0.4, map);
    this.shaken.get(obj).pushed = this.clock;
  },

  // weapons on trunks: a swing or jab that reaches one, once each, and an arrow or shot stuck in one
  hitTrees(people, map) {
    for (const post of map.posts ?? []) {
      if (!post.tree) continue;
      const x = post.x + post.w / 2;
      const y = post.y + post.h / 2;
      for (const { c } of people) {
        const s = c.swing;
        if (!s || s.windingUp || s.landed === null || !(s.weapon.reach > 0) || this.shaken.get(post.tree)?.swing === s) continue;
        const dx = x - c.x;
        const dy = y - (c.y + feetBelowCentre(c.settings)); // character.js
        if (Math.hypot(dx, dy / SWING.flat) > s.weapon.reach + post.w / 2) continue;
        if (Math.abs(angleDifference(Math.atan2(dy, dx), s.angle)) > Math.max(radians(s.weapon.arc ?? 0) / 2, 0.35)) continue;
        this.shake(post.tree, 0.8, map);
        this.shaken.get(post.tree).swing = s;
      }
      for (const a of arrows) {
        if (a.stuck === null || a.stuck === undefined || a.shook) continue;
        if (Math.abs(a.x - x) > post.w / 2 + TILE || Math.abs(a.y - y) > TILE) continue;
        a.shook = true;
        this.shake(post.tree, 0.5, map);
      }
    }
  },

  // how solid to draw object obj: 1, but less for a tree the further in behind it you (the player) are
  treeAlpha(obj, map, you) {
    const type = OBJECT_TYPES[obj.type];
    const foot = (obj.row + type.height) * TILE;
    const feet = you.y + you.h / 2;
    if (!type.tree || feet >= foot) return 1;
    const box = map.objectBox(obj); // tilemap.js
    const inside = Math.min(you.x - box.x0, box.x1 - you.x, feet - box.y0) / PLANTS.seeThroughOver;
    return 1 - Math.max(0, Math.min(1, inside)) * (1 - PLANTS.seeThrough);
  },

  // the opening in tree obj's leaves while you (the player) are behind it: { x, y (world px), r, much (0 to 1, how
  // see-through its middle is) }, or null
  treeOpening(obj, map, you) {
    const much = 1 - this.treeAlpha(obj, map, you);
    return much > 0.01 ? { x: you.x, y: you.y, r: PLANTS.opening, much } : null;
  },

  // rubs an opening (treeOpening()) out of ctx, where its middle is at x, y and a world px is this many px
  rubOut(ctx, opening, x, y, scale) {
    const r = opening.r * scale;
    const fade = ctx.createRadialGradient(x, y, 0, x, y, r);
    fade.addColorStop(0, `rgba(0, 0, 0, ${opening.much})`);
    fade.addColorStop(PLANTS.open, `rgba(0, 0, 0, ${opening.much})`);
    fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fade;
  },

  // draws tree obj on map with an opening in it, by way of a canvas its picture's size, so each art px is as
  // see-through all over
  scratch: null,
  drawOpened(obj, map, opening) {
    const type = OBJECT_TYPES[obj.type];
    const art = this.swayed(obj, getArt(type.image, 'object', type.name), map);
    if (!artLoaded(art)) return map.drawObject(obj, gameCamera.view());
    const { w, h } = frameSize(art);
    const canvas = (this.scratch ??= document.createElement('canvas'));
    if (canvas.width < w) canvas.width = w;
    if (canvas.height < h) canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const from = art.img.canvas;
    const s = from.width / art.img.width;
    ctx.drawImage(from, s * objectFrame(obj, art, map) * w, 0, s * w, s * h, 0, 0, w, h); // tilemap.js
    const left = onArtGrid((obj.col + type.width / 2) * TILE) - Math.round((w * art.scale) / 2);
    const top = onArtGrid((obj.row + type.height) * TILE) - h * art.scale;
    this.rubOut(ctx, opening, (opening.x - left) / art.scale, (opening.y - top) / art.scale, 1 / art.scale);
    ctx.fillRect(0, 0, w, h);
    const at = snapBox(left, top, w * art.scale, h * art.scale); // art.js
    drawingContext.drawImage(canvas, 0, 0, w, h, at.x, at.y, at.w, at.h);
    if (obj.marks) drawObjectMarks(obj); // guns.js
    ElixirTrail.drawOn(obj); // elixirgun.js
  },

  // someone as what pushes stems aside: { c, x, y (feet, art px), r (how far round), vx, vy (px/s),
  // walked (px since they last rustled) }, going by how far they really moved
  walker(c, dt) {
    const y = c.y + c.h / 2 - 3;
    const was = this.was.get(c) ?? { x: c.x, y, walked: 0 };
    let dx = c.x - was.x;
    let dy = y - was.y;
    // a warp or a respawn isn't a walk
    if (Math.hypot(dx, dy) > TILE * 2) dx = dy = 0;
    const p = {
      c, x: c.x / ART_SCALE, y: y / ART_SCALE, r: c.settings.feetWidth / 2 / ART_SCALE + PLANTS.part,
      vx: dt > 0 ? dx / dt : 0, vy: dt > 0 ? dy / dt : 0, walked: was.walked + Math.hypot(dx, dy), speed: 0,
    };
    p.speed = Math.hypot(p.vx, p.vy);
    this.was.set(c, { x: c.x, y, walked: p.walked });
    return p;
  },

  // a frame of one plant's stems: each is pulled to where it wants to be (its own lean, the wind, where
  // it's been trodden, or aside if there are legs in the way) like a spring
  moveBed(bed, dt, wind, people) {
    const P = bed.plant;
    const n = TILE / ART_SCALE;
    // the gust at each end of the tile, the stems between are in between
    const g0 = this.windAt(bed.x0, bed.y0 + n / 2);
    const g1 = this.windAt(bed.x1, bed.y0 + n / 2);
    // any time it was off screen still counts for growing
    const away = Math.max(dt, this.clock - bed.seen);
    bed.seen = this.clock;
    const { most, trodden, breeze, gust } = PLANTS;
    const rise = dt / PLANTS.rise;
    const stiff = PLANTS.swing * PLANTS.swing * P.stiff;
    const settle = PLANTS.settle * Math.sqrt(P.stiff);
    const windy = wind / P.stiff;
    const time = this.clock * PLANTS.flutters;
    const flutters = 0.3 * PLANTS.flutter;
    const f = bed.numbers;
    for (let at = 0; at < f.length; at += STEM_SIZE) {
      if (f[at + STEM_LEN] < 1 && !(f[at + STEM_FIRE] > 0)) this.grow(bed.stems[at / STEM_SIZE], away);
      const g = g0 + (g1 - g0) * Math.max(0, Math.min(1, (f[at + STEM_X] - bed.x0) / n));
      f[at + STEM_PALE] = g * wind;
      const tall = Math.max(5, f[at + STEM_H]);
      const soft = windy * Math.min(1, tall / 12);
      const seed = f[at + STEM_SEED];
      const flutter = Math.sin(time * (0.8 + (seed % 10) * 0.04) + seed) * flutters * (0.3 + g);
      // slow to start getting back up, then quicker
      const trod = f[at + STEM_TROD];
      const down = trod * (2 - trod) * trodden;
      let wx = f[at + STEM_NX] * (1 - down) + f[at + STEM_LX] * down + (breeze + gust * g + flutter) * soft;
      let wy = f[at + STEM_NY] * (1 - down) + f[at + STEM_LY] * down;
      let k = stiff / tall;
      let c = settle;
      for (let i = 0; i < people.length; i++) {
        const p = people[i];
        const dx = f[at + STEM_X] - p.x;
        // the feet's shape on the floor, wider than it's deep
        const dy = (f[at + STEM_Y] - p.y) * 1.25;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d >= p.r) continue;
        const near = 1 - d / p.r;
        // away from their feet, and along with them
        const push = Math.min(1, 0.45 + near * 0.9);
        const ax = (d > 0.5 ? dx / d : Math.sign(seed - 500)) * push + p.vx * PLANTS.drag * near;
        const ay = (d > 0.5 ? dy / d : 0) * push * 0.9 + p.vy * PLANTS.drag * near;
        wx += (ax - wx) * Math.min(1, near * 1.5);
        wy += (ay - wy) * Math.min(1, near * 1.5);
        k *= 1 + PLANTS.held * near;
        c += 14 * near;
        if (near > 0.25 && p.speed > 20) {
          // laid over the way they were first pushed, partly the way whoever did it was going. without
          // sticking to that they'd be pushed back up again as they went past
          if (f[at + STEM_TROD] < 0.3) {
            const lx = ax + p.vx / p.speed;
            const ly = ay + p.vy / p.speed;
            const l = Math.hypot(lx, ly) || 1;
            f[at + STEM_LX] = lx / l;
            f[at + STEM_LY] = ly / l;
          }
          // a shrub's too springy to stay down
          if (P.grows !== 'shrub') f[at + STEM_TROD] = Math.min(1, f[at + STEM_TROD] + dt * PLANTS.treads * near);
          this.knock(bed.stems[at / STEM_SIZE], bed, 1);
        }
      }
      f[at + STEM_TROD] = Math.max(0, f[at + STEM_TROD] - rise);
      let vx = f[at + STEM_VX];
      let vy = f[at + STEM_VY];
      vx += (k * (wx - f[at + STEM_BX]) - c * vx) * dt;
      vy += (k * (wy - f[at + STEM_BY]) - c * vy) * dt;
      let bx = f[at + STEM_BX] + vx * dt;
      let by = f[at + STEM_BY] + vy * dt;
      const over = Math.sqrt(bx * bx + by * by);
      if (over > most) {
        // against the floor, it stops
        bx *= most / over;
        by *= most / over;
        vx *= 0.5;
        vy *= 0.5;
      }
      f[at + STEM_VX] = vx;
      f[at + STEM_VY] = vy;
      f[at + STEM_BX] = bx;
      f[at + STEM_BY] = by;
    }
  },

  // growing back after being cut or burnt, dt on
  grow(s, dt) {
    if (s.wait > 0) {
      s.wait -= dt;
      if (s.wait > 0) return;
      dt = -s.wait;
      s.wait = 0;
    }
    if (s.burnt) {
      s.burnt = false;
      s.len = 0;
    }
    s.paint = 0;
    s.singed = false;
    s.hits = 0;
    s.len = Math.min(1, s.len + dt / PLANTS.grow);
    if (s.len === 1) s.bare = false;
  },

  // knocked hard enough (a speed of 1 is being walked into) for what's on it to blow off: a dandelion
  // clock's seeds, a few of a shrub's leaves
  knock(s, bed, hard) {
    const P = bed.plant;
    if (!P.puffParticles || s.bare || s.len < 1 || s.hushed > this.clock) return;
    // a shrub has plenty of leaves, so it's a few now and then instead of all it's got
    const shrub = P.grows === 'shrub';
    s.hushed = this.clock + 1;
    if (Math.random() > hard * (shrub ? 0.12 : 0.8)) return;
    s.bare = !shrub;
    const tip = this.tipOf(s);
    Particles.burst(P.puffParticles, tip.x, tip.y, { height: tip.up, rgb: this.rgbOf(bed, s, !shrub) }); // particles.js
  },

  // where a stem's tip is: { x, y (the floor under it), up }, world px
  tipOf(s) {
    const h = s.h * s.len;
    return { x: (s.x + s.bx * h) * ART_SCALE, y: s.y * ART_SCALE, up: Math.max(2, h * (1 - 0.5 * (s.bx * s.bx + s.by * s.by)) * ART_SCALE) };
  },

  // the colour of a stem (or its head) as [r, g, b], for particles off it
  rgbOf(bed, s, head = false) {
    const P = bed.plant;
    const list = head && P.headColours ? P.headColours[s.headColour] : P.colours;
    return hexToRgb(MapColours.hex(list[head ? 1 : 3]));
  },

  // someone brushing through: its sound every so often, quieter for anyone else and when they creep
  rustle(p, map) {
    if (p.walked < PLANTS.rustleEvery) return;
    const was = this.was.get(p.c);
    was.walked = PLANTS.rustleEvery;
    const bed = this.shown.find((b) => b.plant.rustle && p.x >= b.x0 && p.x < b.x1 && p.y >= b.y0 && p.y < b.y1 && b.stems.some((s) => s.len > 0.6));
    if (!bed) return;
    was.walked = 0;
    const volume = Math.min(1, p.speed / 160) * (p.c.camera ? 1 : FOOTSTEPS.othersVolume);
    playSound(bed.plant.rustle, { x: p.c.x, y: p.y * ART_SCALE, map }, null, { volume, rate: randomBetween(0.85, 1.15), doppler: 0 });
  },

  // ---------- cutting ----------

  // a swing going through them (MeleeSwing and Jab in weapons.js): each stem in its arc is cut as the
  // blade gets round to it, like whoever it hits, and the ones past its reach are blown about
  swung(c, map) {
    const s = c.swing;
    if (s.windingUp || !(s.weapon.reach > 0)) return;
    if (s instanceof Slam) {
      this.slammed(s, map);
      return;
    }
    const jab = s instanceof Jab;
    const down = feetBelowCentre(c.settings); // character.js
    const ox = c.x;
    const oy = c.y + down * PLANTS.swingLow;
    const reach = s.weapon.reach;
    const far = reach * PLANTS.breath;
    const half = radians(s.weapon.arc) / 2;
    const way = jab ? 1 : swingWay(s); // swings.js
    const off = jab ? 0 : swingPose(s).off;
    let cut = false;
    for (const bed of this.shown) {
      const mx = (bed.x0 + bed.x1) / 2 * ART_SCALE;
      const my = (bed.y0 + bed.y1) / 2 * ART_SCALE;
      if (Math.hypot(mx - ox, my - oy) > far + TILE) continue;
      // not through a wall, worked out once a swing
      if (!map.clearLine(c.x, c.y + down, mx, my)) continue;
      for (const stem of bed.stems) {
        if (stem.swing === s) continue;
        const dx = stem.x * ART_SCALE - ox;
        const dy = (stem.y - stem.h * 0.35) * ART_SCALE - oy;
        if (jab) {
          const along = dx * Math.cos(s.angle) + dy * Math.sin(s.angle);
          const aside = -dx * Math.sin(s.angle) + dy * Math.cos(s.angle);
          if (along < 0 || along > s.tip || Math.abs(aside) > PLANTS.jabParts * ART_SCALE) continue;
          stem.swing = s;
          const near = 1 - Math.abs(aside) / (PLANTS.jabParts * ART_SCALE);
          const side = Math.sign(aside) || 1;
          this.shove(stem, Math.cos(s.angle) * 0.7 - Math.sin(s.angle) * side, Math.sin(s.angle) * 0.7 + Math.cos(s.angle) * side, PLANTS.blow * near);
          if (Math.abs(aside) <= PLANTS.jabCuts * ART_SCALE) cut = this.cut(stem, bed, s.angle) || cut;
          else this.knock(stem, bed, 1);
          continue;
        }
        const out = Math.hypot(dx, dy / SWING.flat);
        if (out > far) continue;
        const round = angleDifference(toFloor(Math.atan2(dy, dx)), toFloor(s.angle));
        if (Math.abs(round) > half || way * off < way * round - 0.1) continue;
        stem.swing = s;
        // round the way it's going and a bit outwards
        const a = Math.atan2(dy, dx);
        const sweep = out <= reach ? 1 : 1 - (out - reach) / (far - reach);
        this.shove(stem, -Math.sin(a) * way + Math.cos(a) * 0.4, Math.cos(a) * way + Math.sin(a) * 0.4, PLANTS.blow * sweep);
        if (out <= reach) cut = this.cut(stem, bed, a + (way * Math.PI) / 3) || cut;
        else this.knock(stem, bed, sweep);
      }
    }
    if (cut && !this.was.get(s)) {
      this.was.set(s, true);
      const sound = this.shown.find((b) => b.plant.cutSound && b.stems.some((stem) => stem.swing === s))?.plant.cutSound;
      if (sound && !c.inPreview) playSound(sound, { x: c.x, y: c.y, map }, null, { rate: randomBetween(0.9, 1.1), volume: c.camera ? 1 : FOOTSTEPS.othersVolume });
    }
  },

  // a slam landing (Slam in weapons.js), once each: what's under it's flattened for a while, and what's round it is
  // blown outwards, less the further off it is
  slammed(s, map) {
    if (!s.landed) return;
    const { x, y } = s.landed;
    const far = s.weapon.impact * PLANTS.slamBreath;
    for (const bed of this.shown) {
      const mx = (bed.x0 + bed.x1) / 2 * ART_SCALE;
      const my = (bed.y0 + bed.y1) / 2 * ART_SCALE;
      if (Math.hypot(mx - x, my - y) > far + TILE || !map.clearLine(x, y, mx, my)) continue;
      for (const stem of bed.stems) {
        if (stem.swing === s) continue;
        const dx = stem.x * ART_SCALE - x;
        const dy = stem.y * ART_SCALE - y;
        // ragged round its edge
        const off = Math.hypot(dx, dy / SWING.flat) * (0.8 + 0.4 * surfaceHash(stem.seed, stem.x, 31)); // surface.js
        if (off > far) continue;
        stem.swing = s;
        const long = Math.hypot(dx, dy) || 1;
        const near = 1 - off / far;
        this.shove(stem, dx / long, dy / long, PLANTS.blow * 1.4 * near);
        if (off < s.weapon.impact * 0.6 && bed.plant.grows !== 'shrub') Object.assign(stem, { lx: dx / long, ly: dy / long, trod: 1 });
        this.knock(stem, bed, near);
      }
    }
  },

  // sets a stem moving towards x, y (about 1 long) at speed a second
  shove(s, x, y, speed) {
    s.vx += x * speed;
    s.vy += y * speed;
  },

  // one hit on a stem, flying off towards angle. true if it did anything
  cut(s, bed, angle) {
    const P = bed.plant;
    const tall = s.h * s.len;
    const [low, high] = PLANTS.stubble;
    const stub = low + (high - low) * surfaceHash(s.seed, s.x, 95);
    if (!P.tough || s.fire > 0 || s.burnt || tall <= stub + 1) return false;
    s.hits++;
    const tip = this.tipOf(s);
    const headed = s.head && s.len > 0.85;
    if (P.headParticles && headed && !s.bare) Particles.burst(P.headParticles, tip.x, tip.y, { height: tip.up, angle, rgb: this.rgbOf(bed, s, true) });
    if (P.cutParticles && (s.hits >= P.tough || Math.random() < 0.5)) Particles.burst(P.cutParticles, tip.x, tip.y, { height: tip.up * 0.7, angle, rgb: this.rgbOf(bed, s) });
    if (s.hits < P.tough) return true;
    s.len = P.grows === 'shrub' ? 0 : Math.min(s.len, stub / s.h);
    s.wait = P.regrow * randomBetween(0.8, 1.2);
    return true;
  },

  // ---------- shots ----------

  // an arrow or a gun's shot (weapons.js, guns.js) flying over them since last frame
  shot(a) {
    if (a.stuck !== null || a.sinking || a.done) return;
    const x = a.x / ART_SCALE;
    const y = a.y / ART_SCALE;
    const h = a.height / ART_SCALE;
    // a new one's come all the way from whoever shot it
    const from = this.was.get(a) ?? { x: x - (Math.cos(a.angle) * a.travelled) / ART_SCALE, y: y - (Math.sin(a.angle) * a.travelled) / ART_SCALE };
    this.was.set(a, { x, y });
    const long = Math.hypot(x - from.x, y - from.y);
    if (long < 0.01) return;
    const cos = (x - from.x) / long;
    const sin = (y - from.y) / long;
    const r = PLANTS.shotNear;
    const x0 = Math.min(x, from.x) - r;
    const x1 = Math.max(x, from.x) + r;
    const y0 = Math.min(y, from.y) - r;
    const y1 = Math.max(y, from.y) + r;
    const kind = a.kind ?? 'arrow';
    for (const bed of this.shown) {
      if (bed.x1 < x0 || bed.x0 > x1 || bed.y1 < y0 || bed.y0 > y1) continue;
      for (const s of bed.stems) {
        const dx = s.x - from.x;
        const dy = s.y - from.y;
        const along = dx * cos + dy * sin;
        const aside = -dx * sin + dy * cos;
        if (along < 0 || along > long || Math.abs(aside) > r) continue;
        // how far over its top the shot is
        const tall = s.h * s.len;
        const over = h - tall;
        const felt = (1 - Math.abs(aside) / r) * (1 - Math.max(0, over) / PLANTS.shotOver) * (kind === 'water' ? 0.25 : 1);
        if (felt <= 0) continue;
        const side = Math.sign(aside) || 1;
        this.shove(s, cos - sin * side * 0.6, sin + cos * side * 0.6, PLANTS.shotPull * felt);
        this.knock(s, bed, felt);
        // through the stem itself
        if (over > 1 || Math.abs(aside) > 1.5 || s.fire > 0 || s.burnt) continue;
        if (kind === 'laser') this.singe(s, bed, h);
        else if (kind === 'gun' || kind === 'arrow') this.clip(s, bed, h, a.angle);
      }
    }
  },

  // a bullet or arrow through a stem h art px up takes the top off it there
  clip(s, bed, h, angle) {
    const at = Math.max(PLANTS.stubble[0] + 2, h) / s.h;
    if (!bed.plant.tough || bed.plant.grows === 'shrub' || at >= s.len) return;
    const tip = this.tipOf(s);
    const P = bed.plant;
    if (s.head && s.len > 0.85 && P.headParticles) Particles.burst(P.headParticles, tip.x, tip.y, { height: tip.up, angle, rgb: this.rgbOf(bed, s, true) });
    if (P.cutParticles) Particles.burst(P.cutParticles, tip.x, tip.y, { height: tip.up, angle, rgb: this.rgbOf(bed, s) });
    s.len = at;
    s.wait = P.regrow;
  },

  // a laser through one burns its top off, and leaves the end black and smoking
  singe(s, bed, h) {
    const at = Math.max(PLANTS.stubble[0] + 1, h) / s.h;
    if (!bed.plant.tough || at >= s.len) return;
    const tip = this.tipOf(s);
    Particles.burst(Math.random() < 0.5 ? 'burn-smoke' : 'embers', tip.x, tip.y, { height: tip.up });
    if (bed.plant.grows !== 'shrub') s.len = at;
    s.singed = true;
    s.wait = bed.plant.regrow;
    if (s.len === 1) s.len = 0.99;
  },

  // something landing at world px x, y: what does what to the stems round it
  //   paint  (a paintball, rgb) gets on their tops till they've grown out
  //   water  knocks them down, puts them out and has cut ones grow back sooner
  landed(kind, x, y, rgb = null) {
    const r = kind === 'paint' ? PLANTS.paint : PLANTS.splash;
    const ax = x / ART_SCALE;
    const ay = y / ART_SCALE;
    for (const bed of this.shown) {
      if (bed.x1 < ax - r || bed.x0 > ax + r || bed.y1 < ay - r || bed.y0 > ay + r) continue;
      for (const s of bed.stems) {
        const dx = s.x - ax;
        const dy = s.y - ay;
        const d = Math.hypot(dx, dy * 1.4);
        if (d > r) continue;
        const near = 1 - d / r;
        this.shove(s, d > 0.5 ? dx / d : 0, d > 0.5 ? dy / d : 1, (kind === 'paint' ? 16 : 2.5) * near);
        if (kind === 'paint') {
          if (surfaceHash(s.seed, Math.round(ax), 96) < 0.35 + near) s.paint = plantPx(rgb);
          continue;
        }
        s.paint = 0;
        if (s.fire > 0) this.burntOut(s, bed);
        s.wait = Math.max(0, s.wait - PLANTS.watered);
      }
    }
  },

  // ---------- burning ----------

  // the fire's steps (FIRE.steps a second, fire.js): stems catch off burning ground, or dry ones off
  // any hot bit of the map's fire at their feet, burn down feeding it, and are left as stubs till the ground's grown back
  // half a step after the fire's own, so they're not both in the same frame. a tile with nothing burning on it or near its
  // feet is passed over whole
  step: 0,
  burn(dt, map) {
    const field = Particles.fireField;
    const ground = Fires.ground.get(map);
    const step = Math.floor(Fires.clock * FIRE.steps + 0.5);
    const due = Math.min(3, step - this.step);
    this.step = step;
    if (!field || (!ground?.tiles.size && !field.blocks.size)) return;
    for (let i = 0; i < due; i++) {
      for (const bed of this.shown) {
        const key = FireField.key(bed.col, bed.row);
        if (!bed.alight && !ground?.tiles.get(key)?.burning && !field.blocks.has(key)) continue;
        bed.alight = false;
        for (const s of bed.stems) {
          this.burnStem(s, bed, map, field);
          if (s.fire > 0) bed.alight = true;
        }
      }
    }
  },

  burnStem(s, bed, map, field) {
    const x = (s.x + 0.5) * ART_SCALE;
    const y = (s.y + 0.5) * ART_SCALE;
    if (!(s.fire > 0)) {
      if (s.burnt || s.len < 0.12) return;
      let e = Fires.burningAt(map, x, y);
      if (!e) {
        if (!bed.type.fuel) return;
        const cell = field.cellAt(s.x, s.y);
        if (!cell || cell.heat < FIRE.bands[1] || cell.up > 3) return;
        e = Fires.effects[cell.fire];
      }
      s.fire = s.burnsFor = (PLANTS.burn + s.h * PLANTS.burnTall) * randomBetween(0.7, 1.4);
      s.effect = e;
      if (e.spreads) Fires.catchGround(map, x, y, e);
      return;
    }
    s.fire -= 1 / FIRE.steps;
    if (s.fire <= 0) return this.burntOut(s, bed);
    // from the top down
    s.len = Math.min(s.len, 0.15 + 0.85 * (s.fire / s.burnsFor));
    const tall = s.h * s.len;
    const f = Fires.numberOf(s.effect);
    for (let up = tall; up > 0; up -= 4) field.feed((s.x + s.bx * up * (up / s.h)) * ART_SCALE, y - up * ART_SCALE, 1, PLANTS.heat, f, y, false);
    field.glowAt(x, y, (PLANTS.heat * tall) / 4, f);
    if (Math.random() < PLANTS.embers * (Fires.ground.get(map)?.sparse ?? 1)) Particles.burst('embers', x, y, { height: tall * ART_SCALE });
  },

  burntOut(s, bed) {
    s.fire = 0;
    s.burnt = true;
    s.len = Math.min(s.len, (1 + (s.seed % 3)) / s.h);
    s.wait = Math.max(bed.plant.regrow, FIRE.scorched) * randomBetween(0.9, 1.3);
  },

  // ---------- drawing ----------

  // the rows (art px, from the top) to cut the plants between y0 and y1 into bands at: the feet of
  // everything standing that's sorted in with them, and the foot of each wall they could be behind
  cutsIn(map, view, y0, y1) {
    const rows = [];
    const at = (y) => {
      const row = Math.ceil(y / ART_SCALE);
      if (row > y0 && row < y1) rows.push(row);
    };
    const near = (x) => x > view.left - TILE * 2 && x < view.right + TILE * 2;
    for (const c of [player, ...enemies, ...npcs]) if (near(c.x)) at(c.y + c.h / 2);
    for (const obj of map.standingObjects()) if (map.objectOnScreen(obj, view)) at((obj.row + OBJECT_TYPES[obj.type].height) * TILE);
    for (const d of map.drops) if (near(d.x)) at(Drops.where(d).y); // inventory.js
    for (const r of Remains.list) if (near(r.x)) at(r.bottom);
    if (map.hasFronts()) for (let row = map.rowAt(view.top); row <= map.rowAt(view.bottom); row++) {
      for (let col = map.colAt(view.left); col <= map.colAt(view.right); col++) {
        const foot = map.frontFoot(col, row); // tilemap.js
        if (foot !== null) at(foot);
      }
    }
    // of any too close together the lowest is kept: losing that one would put a whole band behind what
    // it's in front of, where losing the others only does it to the few px between them
    rows.sort((p, q) => q - p);
    let last = Infinity;
    return [y0, ...rows.filter((row) => last - row >= PLANTS.band && (last = row)).reverse()];
  },

  // draws the ones on screen into the bands' picture and their shade on the floor (sketch.js, before
  // anything standing). each band is a strip as wide as they are, stacked down the one picture, with
  // the shade in the first strip
  drawFloor(view, map) {
    // drawn so many times a second, and the same picture put down again in between while the next is
    // drawn a bit at a time, so no one frame has all of it to do
    const often = (this.shown.length > PLANTS.lots ? PLANTS.drawsLots : PLANTS.draws) * Graphics.now.plants; // graphics.js
    const since = this.clock - this.drawnAt;
    // the picture goes a tile past the screen (find()), so walking along the next one's always soon enough
    const was = this.drawnFor;
    const still = this.drawnAt >= 0 && this.bands.length &&
      ['left', 'right', 'top', 'bottom'].every((side) => Math.abs(view[side] - was[side]) < TILE * 0.75);
    if (!still || !this.shown.length) {
      this.drawnAt = this.clock;
      this.bands = [];
      this.next = null;
      if (!this.shown.length) return;
      this.startPicture(view, map);
      this.drawBeds(Infinity);
      this.showPicture();
    } else if (PlantWorker.start()) {
      if (!this.next && (since + PLANT_SLACK) * often >= 1) {
        this.drawnAt = this.clock;
        this.startPicture(view, map, true);
      }
    } else {
      // as far through it as the time till it's wanted
      const due = since * often + PLANT_SLACK * often;
      if (!this.next && due > 0) this.startPicture(view, map);
      if (due >= 1) {
        this.drawBeds(Infinity);
        this.showPicture();
        this.drawnAt = this.clock;
      } else if (this.next) this.drawBeds(Math.floor(this.next.shown.length * due));
    }
    this.stamp(this.floor.x, this.floor.y, this.floor.w, this.floor.h, 0);
  },

  // lays out a picture of the ones on screen now (this.next), with nothing but the dark floor in it yet. away
  // is if the worker's to draw it
  startPicture(view, map, away = false) {
    const n = TILE / ART_SCALE;
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const bed of this.shown) {
      x0 = Math.min(x0, bed.x0);
      x1 = Math.max(x1, bed.x1);
      y0 = Math.min(y0, bed.y0);
      y1 = Math.max(y1, bed.y1);
    }
    // stems lean out past their tiles, and a little down over the floor in front
    x0 -= n + 4;
    x1 += n + 4;
    const below = 8;
    const w = x1 - x0;
    const floorH = y1 - y0 + 4;
    const cuts = this.cutsIn(map, view, y0, y1 + 2);
    let h = floorH;
    // which band each row of stems goes in
    const bandOf = new Uint16Array(floorH);
    const bands = cuts.map((top, i) => {
      const end = cuts[i + 1] ?? y0 + floorH;
      bandOf.fill(i, top - y0, end - y0);
      return { y: top * ART_SCALE, end: end * ART_SCALE, x: x0, from: top, to: end, tall: 0, w };
    });
    // each as tall as the tallest plant in it, and none for the ones with nothing in
    for (const bed of this.shown) {
      for (let i = bandOf[bed.y0 - y0]; i <= bandOf[Math.min(floorH - 1, bed.y1 + 1 - y0)]; i++) bands[i].tall = Math.max(bands[i].tall, bed.tall);
    }
    for (const band of bands) {
      Object.assign(band, { top: band.from - band.tall, h: band.tall ? band.tall + band.to - band.from + below : 0, sy: h });
      h += band.h;
    }
    this.next = { x0, y0, w, h, floorH, bands, bandOf, shown: this.shown, view: { ...view }, done: 0 };
    if (away) return PlantWorker.send(this.next);
    this.img = plantImage(this.img, w, h);
    drawPlantFloor(this.next, this.img, this.takeUps());
  },

  // the last picture's ups, to write the next one's over
  takeUps() {
    const ups = this.spareUps;
    this.spareUps = null;
    return ups;
  },

  // draws the next picture's plants up to number `to`
  drawBeds(to) {
    drawPlantBeds(this.next, to);
  },

  // the next picture's the one that shows now
  // (the worker's { picture, ups, stride }, or with no picture the one drawn here)
  showPicture({ picture, ups, stride } = this.next) {
    const { x0, y0, w, h, floorH, bands, view } = this.next;
    this.spareUps = this.ups.bytes;
    Object.assign(this.ups, { width: stride, height: ups.length / stride, bytes: ups, stamp: this.ups.stamp + 1, from: 0, to: h });
    this.next = null;
    this.drawnFor = view;
    if (!picture) {
      this.canvas ??= document.createElement('canvas');
      if (this.canvas.width < w || this.canvas.height < h) {
        this.canvas.width = this.img.width;
        this.canvas.height = this.img.height;
      }
      this.canvas.getContext('2d').putImageData(this.img, 0, 0, 0, 0, w, h);
    }
    // the worker's last one, which the browser would keep a while
    this.picture?.close?.();
    this.picture = picture ?? this.canvas;
    this.bands = bands;
    this.floor = { x: x0, y: y0, w, h: floorH };
  },

  // the bands as things to sort in with everyone (sketch.js), each { y, draw() }, with the walls in
  // front of them drawn back over (tilemap.js). a band goes by its top, so whatever's flying about in
  // the middle of one (cut grass, flames) is over it
  things(map) {
    return this.bands.filter((b) => b.h).map((b) => ({ y: b.y, draw: () => {
      this.stamp(b.x, b.top, b.w, b.h, b.sy);
      map.drawWallsOver({ x0: b.x * ART_SCALE, y0: b.top * ART_SCALE, x1: (b.x + b.w) * ART_SCALE, y1: b.end }, b.end - 1);
    } }));
  },

  // the box a bed's drawn in, for its light (things() in lightthings.js): the middle of its foot and its size, world px
  reach: (bed) => ({ x: ((bed.x0 + bed.x1) / 2) * ART_SCALE, y: (Math.max(...bed.stems.map((s) => s.y)) + 1) * ART_SCALE, w: (bed.x1 - bed.x0 + 12) * ART_SCALE, h: (bed.y1 - bed.y0 + bed.tall) * ART_SCALE }),

  // how much of a bed hasn't been cut or burnt down, 0 to 1
  grown({ numbers }) {
    let all = 0;
    for (let at = STEM_LEN; at < numbers.length; at += STEM_SIZE) all += numbers[at];
    return (all * STEM_SIZE) / numbers.length;
  },

  // just the part of the picture that bed's in, where it is in the world
  drawBed(bed) {
    const x0 = Math.max(this.floor.x, bed.x0 - 6);
    const x1 = Math.min(this.floor.x + this.floor.w, bed.x1 + 6);
    for (const b of this.bands) {
      if (!b.h || b.from > bed.y1 || b.to <= bed.y0) continue;
      const y0 = Math.max(b.top, bed.y0 - bed.tall);
      const y1 = Math.min(b.top + b.h, bed.y1 + 2);
      if (x1 > x0 && y1 > y0) this.stamp(x0, y0, x1 - x0, y1 - y0, b.sy + y0 - b.top, x0 - b.x);
    }
  },

  // part of the picture (from its row sy, and column sx) onto the world at art px x, y
  stamp(x, y, w, h, sy, sx = 0) {
    const ctx = drawingContext;
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = false;
    const box = snapBox(x * ART_SCALE, y * ART_SCALE, w * ART_SCALE, h * ART_SCALE); // art.js
    ctx.drawImage(this.picture, sx, sy, w, h, box.x, box.y, box.w, box.h);
    ctx.imageSmoothingEnabled = smooth;
  },

  // a still of one kind on its own, standing straight, as a p5 image with the middle of its base at its
  // bottom middle: the editor's palette and ghost, the object box, pictures of maps
  stills: new WeakMap(),
  still(type) {
    let img = this.stills.get(type);
    if (img) return img;
    const n = TILE / ART_SCALE;
    const bed = this.makeBed(type, 0, 0, type.plant.grows === 'blades' ? 10 : 0);
    const w = n + 12;
    const h = n + bed.tall;
    img = createImage(w, h);
    const ctx = img.drawingContext;
    const data = ctx.createImageData(w, h);
    Object.assign(PLANT_PEN, { px: new Int32Array(data.data.buffer), ups: new Uint8Array(w * h), stride: w, x0: -6, y0: -bed.tall, at: 0, w, h });
    for (const s of bed.stems) drawStem(bed, s.at);
    ctx.putImageData(data, 0, 0);
    img.setModified(true);
    this.stills.set(type, img);
    return img;
  },

  // the still with the middle of its base at world px x, y
  drawStill(type, x, y) {
    const img = this.still(type);
    image(img, x - (img.width * ART_SCALE) / 2, y - img.height * ART_SCALE, img.width * ART_SCALE, img.height * ART_SCALE);
    return true;
  },
};

// an ImageData at least w x h: img, or a new one if that's too small. rows of fours, which is how its ups go to the
// graphics card
function plantImage(img, w, h) {
  w = Math.ceil(w / 4) * 4;
  return img && img.width >= w && img.height >= h ? img : new ImageData(Math.max(w, img?.width ?? 0), Math.max(h, img?.height ?? 0));
}

// the first part of drawing `next` (startPicture()) into img: the dark floor under thick grass. ups is an old
// Plants.ups' bytes to use again, if they're the right size
function drawPlantFloor(next, img, ups) {
  const { x0, y0, h, shown } = next;
  const stride = img.width;
  const px = new Int32Array(img.data.buffer);
  if (ups?.length !== px.length) ups = new Uint8Array(px.length);
  Object.assign(next, { px, ups, stride });
  px.fill(0, 0, h * stride);
  ups.fill(0, 0, h * stride);
  // thick grass with more all round it is dark right across under it, a run of them along a row at once
  const deep = (bed) => bed?.beside === 15 && bed.plant.grows === 'blades' && bed.plant.height[0] >= PLANTS.thickFrom;
  for (let i = 0; i < shown.length; i++) {
    const bed = shown[i];
    if (!deep(bed)) continue;
    let end = bed;
    for (let after = shown[i + 1]; deep(after) && after.colours === bed.colours && after.y0 === bed.y0 && after.x0 === end.x1; after = shown[i + 1]) {
      end = after;
      i++;
    }
    for (let y = bed.y0 - y0; y < bed.y1 - y0; y++) px.fill(bed.colours.floor, y * stride + bed.x0 - x0, y * stride + end.x1 - x0);
  }
}

// and the rest: its plants up to number `to`
function drawPlantBeds(next, to) {
  const { x0, y0, w, floorH, bands, bandOf, shown, px, ups, stride } = next;
  const shade = PLANTS.shade << 24;
  const pen = PLANT_PEN;
  Object.assign(pen, { px, ups, stride, x0, w });
  const upTo = Math.min(to, shown.length);
  for (; next.done < upTo; next.done++) {
    const bed = shown[next.done];
    const { colours, numbers: f } = bed;
    const { grows } = bed.plant;
    // the worker has every bed's numbers in one array, its own from `from`
    const from = bed.from ?? 0;
    const end = from + (bed.size ?? f.length);
    for (let at = from; at < end; at += STEM_SIZE) {
      const footX = f[at + STEM_X] - x0;
      const footY = f[at + STEM_Y] - y0;
      const band = bands[bandOf[Math.max(0, Math.min(floorH - 1, footY))]];
      pen.y0 = band.top;
      pen.at = band.sy * stride;
      pen.h = band.h;
      drawStem(bed, at);
      // the floor round its foot: a px of shade for a flower or a tuft, and dark under anything thick, so
      // it shows where it's parted or trodden down
      const high = f[at + STEM_H];
      const len = f[at + STEM_LEN];
      const thick = grows === 'shrub' ? 4 : grows === 'blades' && high >= PLANTS.thickFrom ? 1 : 0;
      if (high * len < 3 && !thick) continue;
      // mown, the floor's lighter than under standing grass, and burnt it's charred
      const mown = thick === 1 && len < 0.5 && !(f[at + STEM_FIRE] > 0);
      // under thick grass all round, it's dark already
      if (thick === 1 && bed.beside === 15 && !mown) continue;
      const tone = mown ? (f[at + STEM_BURNT] ? colours.char[1] : colours.stem[2]) : thick === 1 ? colours.floor : shade;
      for (let dy = thick ? -1 : 0; dy <= (thick ? 1 : 0); dy++) {
        const y = footY + 1 + dy;
        if (y < 0 || y >= floorH) continue;
        const wide = (mown ? 3 : thick) - Math.abs(dy);
        const last = y * stride + footX + wide + 1;
        for (let i = y * stride + footX - wide; i <= last; i++) {
          if (px[i] === 0 || mown || (tone !== shade && px[i] >>> 24 !== 255)) px[i] = tone;
        }
      }
    }
  }
}

// '#rrggbb' or [r, g, b] as a px of a picture's data (the bytes go red first, so the number's backwards)
function plantPx(colour) {
  const [r, g, b] = typeof colour === 'string' ? hexToRgb(colour) : colour; // particles.js
  return ((255 << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
}

// where stems are drawn (drawStem()): px of a picture stride wide, into a strip of it that starts at px
// number at, w x h with its top left at art px x0, y0. one for all of them, as there are thousands a frame. ups
// (Plants.ups) counts up from `up` at row foot
const PLANT_PEN = { px: null, ups: null, stride: 0, at: 0, x0: 0, y0: 0, w: 0, h: 0, foot: 0, up: 1 };
const SHRUB_UP = 128;
// how far up from the bottom of its tile a shrub's front is
const SHRUB_FRONT = 2;

function plantDot(x, y, c) {
  const pen = PLANT_PEN;
  if (x < 0 || x >= pen.w || y < 0 || y >= pen.h) return;
  const i = pen.at + y * pen.stride + x;
  pen.px[i] = c;
  pen.ups[i] = pen.up + Math.max(0, pen.foot - y);
}

// one stem (the one at `at` in its bed's numbers), into PLANT_PEN. it curves over more the further up it is,
// and what leans towards you comes down the screen
function drawStem(bed, at) {
  const f = bed.numbers;
  const P = bed.plant;
  const high = f[at + STEM_H];
  const len = f[at + STEM_LEN];
  const tall = high * len;
  if (tall < 0.5) return;
  const { colours } = bed;
  const shrub = P.grows === 'shrub';
  const fern = P.grows === 'fern';
  const upEach = P.grows === 'blades' ? PLANTS.sunk : 1;
  const bx = f[at + STEM_BX];
  const by = f[at + STEM_BY];
  const seed = f[at + STEM_SEED];
  const burnt = f[at + STEM_BURNT] === 1;
  const paint = f[at + STEM_PAINT];
  const over = Math.min(1, bx * bx + by * by);
  const { px, ups, stride, at: start, w, h } = PLANT_PEN;
  const rx = f[at + STEM_X] - PLANT_PEN.x0;
  const ry = f[at + STEM_Y] - PLANT_PEN.y0;
  // a shrub's one solid thing, standing on the front of its tile
  PLANT_PEN.foot = shrub ? bed.y1 - SHRUB_FRONT - PLANT_PEN.y0 : ry;
  PLANT_PEN.up = shrub ? SHRUB_UP : 1;
  // short stems still show being pushed (a shrub's low clumps)
  const lever = shrub ? Math.max(8, high) : high;
  const acrossBy = bx * lever;
  const downBy = by * lever * PLANTS.flat;
  // how much lower it is for leaning. a frond's tip hangs down
  const hang = (fern ? 0.8 : 0.45) * over * high;
  const ramp = burnt || f[at + STEM_FIRE] > 0 ? colours.char : colours.stem;
  const last = ramp.length - 1;
  // the paler side of it in a gust, and darker down in the hollow where it's trodden over
  const trod = f[at + STEM_TROD];
  const lit = f[at + STEM_TONE] + (trod > 0.25 ? -PLANTS.hollow * trod : f[at + STEM_PALE] > PLANTS.pale && !shrub ? 0.9 : 0);
  const headAt = f[at + STEM_HEAD];
  const head = headAt >= 0 && len > 0.85 && !burnt && !f[at + STEM_BARE] ? HEAD_SHAPES[headAt] : null;
  const ear = head?.along ? colours.heads[f[at + STEM_HEAD_COLOUR]] : null;
  let x = rx + Math.round(acrossBy);
  let y = ry + Math.round(downBy - high + hang);
  if (!shrub) {
    const steps = Math.max(2, Math.ceil(tall * (1 + over * 0.5)));
    // its colours from the bottom up: dark at the foot (less so with more grass in front), one flat
    // tone up it and a light tip, so a patch is a calm mass with the tips standing out of it, not
    // specks. cut short, it's the pale inside of it at the top and light all the way down
    const stub = len < 0.5 && !burnt;
    const body = ramp[Math.max(0, Math.min(last, Math.floor(stub ? 1.6 : 1.5 + lit * 0.6)))];
    const tip = ramp[Math.max(0, Math.min(last, Math.floor(2.5 + f[at + STEM_TIP] + lit)))];
    const foot = stub ? body : ramp[Math.floor(f[at + STEM_FOOT])];
    const footTo = 1 + (seed % 4);
    const singed = f[at + STEM_SINGED] === 1;
    const thick = P.thick > 1;
    const each = len / steps;
    let wasX = rx;
    for (let i = 0; i <= steps; i++) {
      const t = i * each;
      const tt = t * t;
      x = Math.floor(rx + acrossBy * tt + 0.5);
      y = Math.floor(ry + downBy * tt - high * t + hang * tt * t + 0.5);
      let c = stub ? (i === steps ? ramp[last] : body) : t * high < footTo ? foot : t < 0.72 ? body : tip;
      if (paint && t > len * 0.55) c = paint;
      if (singed && i >= steps - 1) c = colours.char[0];
      // the same as plantDot(), in here since it's most of what drawing a field of grass takes
      const row = y >= 0 && y < h ? start + y * stride : -1;
      const up = y < ry ? 1 + (ry - y) * upEach : 1;
      // a blade's wider at the foot, and a steep bit doesn't leave gaps
      if (row >= 0) {
        if (((thick && t < 0.6) || wasX - x > 1) && x + 1 >= 0 && x + 1 < w) {
          px[row + x + 1] = c;
          ups[row + x + 1] = up;
        }
        if (x - wasX > 1 && x >= 1 && x <= w) {
          px[row + x - 1] = c;
          ups[row + x - 1] = up;
        }
      }
      wasX = x;
      if (fern && i > 1) {
        // leaflets down both sides, long and short in turn, shorter towards the tip. up and down on one
        // lying over, side to side on one standing up
        const long = Math.round(2.4 * (1 - t) ** 0.7) - (i % 2);
        const leaf = ramp[Math.max(0, Math.min(last, Math.floor((t < 0.72 ? 1.5 + lit * 0.6 : 2.5 + lit) - 1)))];
        const flat = (bx > 0.5 || bx < -0.5) && t > 0.3;
        for (let k = 1; k <= long; k++) {
          plantDot(flat ? x : x + k, flat ? y + k : y, leaf);
          plantDot(flat ? x : x - k, flat ? y - k : y, leaf);
        }
      }
      if (row >= 0 && x >= 0 && x < w) {
        px[row + x] = c;
        ups[row + x] = up;
      }
      if (ear && t > 1 - head.along) {
        const k = i % 2;
        plantDot(x - k, y, ear[k ? 0 : 1]);
        plantDot(x + 1 - k, y, ear[k ? 1 : 2]);
      }
    }
  }
  if (!head?.high) return;
  const own = P.headColours && !shrub ? colours.heads[f[at + STEM_HEAD_COLOUR]] : ramp;
  const most = own.length - 1;
  const left = x - (head.wide >> 1);
  const top = y - head.high + 1;
  const tone = shrub ? Math.round(lit * 0.9) : 0;
  const { dots } = head;
  for (let i = 0; i < dots.length; i += 3) {
    const r = dots[i + 1];
    plantDot(left + dots[i], top + r, paint && r < 3 ? paint : own[Math.max(0, Math.min(most, dots[i + 2] + tone))]);
  }
  // two berries or blossoms a clump, on every other one
  if (shrub && P.headColours && seed % 2 && !burnt) {
    const [light, main, dark] = colours.heads[f[at + STEM_HEAD_COLOUR]];
    for (const [bx, by] of [[2, 2], [5, 3]]) {
      plantDot(left + bx, top + by, light);
      plantDot(left + bx + 1, top + by, main);
      plantDot(left + bx, top + by + 1, main);
      plantDot(left + bx + 1, top + by + 1, dark);
    }
  }
}

// ---------- on another core ----------

// where this file is, for the worker to run it too
const PLANTS_FILE = typeof document === 'undefined' ? null : document.currentScript?.src;

// the game's side of it
const PlantWorker = {
  // the worker, or null if there isn't one (not started yet, or it can't be used), and if it's up and running
  worker: null,
  tried: false,
  ready: false,
  // each kind's colours it knows, by number (Plants.coloursOf() makes new ones when they change)
  kinds: new WeakMap(),
  known: 0,
  // the last picture's number, and the array the stems went over in, back to be used again
  sent: 0,
  spare: null,

  // starts it the first time. true once pictures can be sent
  start() {
    if (this.tried) return this.ready;
    this.tried = true;
    if (!PLANTS_FILE || typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || navigator.hardwareConcurrency < 2) return false;
    try {
      this.worker = new Worker(PLANTS_FILE);
    } catch (e) {
      return false; // the page was opened straight from a folder
    }
    this.worker.onerror = () => this.stop();
    this.worker.onmessage = ({ data }) => {
      if (data.ready) this.ready = true;
      else this.got(data);
    };
    return false;
  },

  // it's broken, so they're drawn here from now on
  stop() {
    this.worker.terminate();
    this.ready = false;
    Plants.next = null;
  },

  // has it draw picture `next` (Plants.startPicture())
  send(next) {
    const { shown, bands, bandOf, x0, y0, w, h, floorH } = next;
    next.number = ++this.sent;
    const kinds = [];
    const size = shown.reduce((sum, bed) => sum + bed.numbers.length, 0);
    const numbers = this.spare?.length >= size ? this.spare : new Float64Array(Math.ceil(size * 1.2));
    this.spare = null;
    // six numbers a bed: its kind, how many numbers its stems have, its box and what's beside it
    const beds = new Int32Array(shown.length * 6);
    let from = 0;
    shown.forEach((bed, i) => {
      let kind = this.kinds.get(bed.colours);
      if (kind === undefined) {
        this.kinds.set(bed.colours, kind = this.known++);
        const { grows, height, thick, headColours } = bed.plant;
        kinds.push({ kind, colours: bed.colours, plant: { grows, height, thick, headColours } });
      }
      beds.set([kind, bed.numbers.length, bed.x0, bed.y0, bed.x1, bed.beside], i * 6);
      numbers.set(bed.numbers, from);
      from += bed.numbers.length;
    });
    const spareUps = Plants.takeUps();
    this.worker.postMessage({ number: next.number, x0, y0, w, h, floorH, bandOf, bands: bands.map(({ top, sy, h }) => ({ top, sy, h })), kinds, beds, numbers, spareUps }, [numbers.buffer, beds.buffer, ...(spareUps ? [spareUps.buffer] : [])]);
  },

  // a picture's back. one that's not wanted any more (the map changed) is thrown away
  got({ number, picture, ups, stride, numbers }) {
    this.spare = numbers;
    if (Plants.next?.number === number) Plants.showPicture({ picture, ups, stride });
    else picture.close();
  },
};

// and the worker's
if (typeof importScripts === 'function') {
  const kinds = [];
  let img = null;
  let canvas = null;
  onmessage = ({ data }) => {
    for (const { kind, colours, plant } of data.kinds) kinds[kind] = { colours, plant };
    const { w, h, beds, numbers } = data;
    const shown = [];
    let from = 0;
    for (let i = 0; i < beds.length; i += 6) {
      const [kind, size, x0, y0, x1, beside] = beds.subarray(i, i + 6);
      shown.push({ ...kinds[kind], numbers, from, size, x0, y0, x1, y1: y0 + x1 - x0, beside });
      from += size;
    }
    const next = { ...data, shown, done: 0 };
    img = plantImage(img, w, h);
    drawPlantFloor(next, img, data.spareUps);
    drawPlantBeds(next, Infinity);
    if (canvas?.width !== img.width || canvas.height !== img.height) canvas = new OffscreenCanvas(img.width, img.height);
    canvas.getContext('2d').putImageData(img, 0, 0, 0, 0, w, h);
    const picture = canvas.transferToImageBitmap();
    const { ups, stride } = next;
    postMessage({ number: data.number, picture, ups, stride, numbers }, [picture, ups.buffer, numbers.buffer]);
  };
  postMessage({ ready: true });
}
